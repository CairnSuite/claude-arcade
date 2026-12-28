// Plays whole planets in node and prints the tuning numbers.  node dev/sim-play.mjs [runs] [policy|all] [sky]
import { fork } from 'node:child_process';
import { createWorld, step, flick, swapNext, launchSpeed, viewFor, applyView, waterTotal, summary } from '../src/sim/world.js';
import { flyFree, mix, vCirc } from '../src/sim/flight.js';
import { pose } from '../src/sim/play.js';
import { TAU, TIER_R, rngFrom, RESIDENTS, MATTER, PLANET } from '../src/config.js';
import { bus } from '../src/bus.js';

export function play(policy, seed, sky = 0, { first = sky === 0, maxT = 1500, seen, visits, twist } = {}) {
  const w = createWorld({ sky, seed, first, seen, visits, twist }), r = rngFrom(seed ^ 0x5bd1), st = { policy, seed, laps: [], smoosh: 0, delight: [], landT: [], resT: [], nan: 0, stuck: 0, waterErr: 0, compounds: 0, moons: 0, wishes: 0, kinds: {}, early: 0, sky, hoops: 0, spots: 0, bops: 0, fresh: 0, maxStep: 0 };
  const off = [], on = (n, f) => off.push(bus.on(n, f)), joy = () => st.delight.push(w.t);
  let poured = 0, last = 0, pend = 0;
  on('land', (e) => { st.laps.push(e.laps); st.landT.push(w.t); st.kinds[e.kind] = (st.kinds[e.kind] || 0) + 1; if (e.laps >= 2) joy(); });
  on('smoosh', () => { st.smoosh++; joy(); }); on('compound', () => { st.compounds++; }); on('hoop', () => { st.hoops++; joy(); }); on('spot', () => { st.spots++; joy(); }); on('bop', () => { st.bops++; joy(); }); on('resident', (e) => { st.fresh += e.first ? 1 : 0; st.resT.push([+w.t.toFixed(1), e.type, +w.growth.toFixed(2)]); joy(); });
  on('wishGranted', () => { st.wishes++; joy(); }); on('stage', joy); on('moon', () => { st.moons++; joy(); }); on('eruption', joy); on('gift', () => { st.gifts = (st.gifts || 0) + 1; joy(); });
  const wait0 = { random: [3.2, 5.5], semi: [3, 5], skilled: [2.0, 2.4], same: [2.6, 1] }[policy]; let next = 1; const age = new Map();
  let waterIn = 0; const w0 = waterTotal(w); let expect = w0;
  const V = (a, p) => { const v = launchSpeed(w, p); return [Math.cos(a) * v, Math.sin(a) * v]; };
  while (w.phase !== 'finale' && w.t < maxT) {
    applyView(w, viewFor(w.planet.R));
    if (w.t >= next && w.hand.reload >= 1) {
      let a, p; const fl = w.rocks.filter((o) => o.state === 'fly');
      if (policy === 'random') { a = -Math.PI / 2 + (r() + r() - 1) * 1.5; p = r(); next = w.t + wait0[0] + r() * wait0[1]; if (r() < 0.3) next += 3; }
      else if (policy === 'same') { a = -Math.PI / 2 + 0.42 + (r() - 0.5) * 0.04; p = 0.45 + (r() - 0.5) * 0.04; next = w.t + wait0[0] + r() * wait0[1]; }
      else if (policy === 'semi') { const s = r() < 0.75 ? 1 : -1; a = -Math.PI / 2 + s * (0.45 + (r() + r() - 1) * 0.3); p = 0.5 + (r() + r() - 1) * 0.3; next = w.t + wait0[0] + r() * wait0[1]; }
      else { const c = think(w, fl, r); if (!c) { next = w.t + 0.4; } else { a = c.a + (r() + r() - 1) * 0.05; p = c.p + (r() + r() - 1) * 0.05; if (c.swap) { swapNext(w); w.hand.reload = 1; } next = w.t + wait0[0] + r() * wait0[1]; } }
      if (a !== undefined) flick(w, ...V(a, p));
    }
    step(w); last++; if (w.flicks === 15 && w._e15 === undefined) w._e15 = w.residents.size; if (w.flicks > 10 && w.growth < 1) { w._on = (w._on || 0) + (w.hoops.some((h) => h.state === 'open') || w.spot || w.pest ? 1 : 0); w._al = (w._al || 0) + 1; } if (w._h1 === undefined && w.hoops.length) w._h1 = w.flicks;
    if (last % 60 === 0) { const ps = w.planet; if (!Number.isFinite(ps.R + ps.disp[7] + ps._vol[99] + w.wonder)) { st.nan++; break; }
      for (const o of w.rocks) { if (!Number.isFinite(o.x + o.y)) st.nan++; const k = (age.get(o.id) || 0) + 0.5; age.set(o.id, k); if (k === 45) st.stuck++; } }
  }
  st.early = w._e15; st.h1 = w._h1; st.offer = w._on / w._al; st.streak = w.bestStreak; st.goals = w.goals.filter((g) => g.done).length; st.goalList = w.goals.map((g) => g.have + '/' + g.need);
  for (let i = 0; i < 240; i++) step(w);
  // water: compare with what the landed rocks brought
  st.time = w.t; st.flicks = w.flicks; st.wonder = w.wonder; st.residents = w.residents.size; st.res = [...w.residents]; st.best = w.bestLaps; st.chain = w.bestChain; st.done = w.phase === 'finale'; st.R = w.planet.R; st.waterDeg = w._m.waterDeg; st.sea = w._m.water.deg; st.greenDeg = w._m.greenDeg; st.props = w.props.length; st.relief = Math.max(...w.planet.ground) - Math.min(...w.planet.ground);
  const t0 = waterTotal(w); for (let i = 0; i < 1200; i++) step(w); st.waterErr = Math.abs(waterTotal(w) - t0) / Math.max(1, t0); st.water = t0;
  for (const f of off) f(); return st;
}
// a patient player: tries a fan of shots in their head, likes meeting a rock that is already up there
function think(w, fl, r) {
  const wish = w.wish && !w.wish.granted ? w.wish.kind : ''; let best = null, bs = 0; const mine = [w.hand.kind, w.hand.next], v = vCirc(w);
  const open = w.hoops.filter((h) => h.state === 'open').map((h) => ({ ...h, x: h.x, y: h.y }));
  if (fl.length >= 3) return null; if (!open.length && w.moons.length < 3 && fl.some((o) => o.tier >= 3 && Math.hypot(o.x, o.y) > w.planet.R + o.r + 6)) return null; // let a big one go for the moon
  const targets = fl.filter((o) => o.age > 0.3).map((o) => { const g = { x: o.x, y: o.y, vx: o.vx, vy: o.vy, r: o.r, tier: o.tier, age: o.age, _in: 0 }, path = []; for (let i = 0; i < 330; i++) { let down = false; for (let k = 0; k < 1; k++) down = flyFree(w, g, 1 / 100); path.push(g.x, g.y); if (down) break; } return { o, path }; });
  if (targets.length === 0 && fl.length && !open.length) return null;
  for (const s of [1, -1]) for (let ai = 0; ai < 9; ai++) for (const p of open.length ? [0.22, 0.34, 0.46, 0.58, 0.72, 0.86] : [0.25, 0.42, 0.6, 0.8]) {
    const a = -Math.PI / 2 + s * (0.1 + ai * 0.1), sp = launchSpeed(w, p), g = { x: w.hand.x, y: w.hand.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 11, tier: 1, age: 0, _in: 0 };
    let score = 0, meet = null, sw = 0, pa = Math.PI / 2, thr = 0, hit = 0;
    for (let i = 0; i < (targets.length ? 330 : 560); i++) {
      if (open.length && i % 2 === 0) for (let q = 0; q < open.length; q++) if (!(hit >> q & 1)) { const h = open[q]; h.t = w.hoops.find((e) => e.id === h.id).t + i / 100; pose(h, w); const x = g.x - h.x, y = g.y - h.y, d = Math.hypot(x, y); if (d < h.r * 0.5) { hit |= 1 << q; thr += 1.2 - d / h.r; } }
      const down = flyFree(w, g, 1 / 100); const na = Math.atan2(g.y, g.x); let d = na - pa; if (d > 3) d -= TAU; if (d < -3) d += TAU; sw += d; pa = na;
      for (const t of targets) if (i * 2 < t.path.length) { const q = Math.hypot(t.path[i * 2] - g.x, t.path[i * 2 + 1] - g.y); if (q < (t.o.r + 11) * 1.05 && !meet) meet = { t, i }; }
      if (down || meet) break; }
    if (meet) { for (const swap of [0, 1]) { const m = mix({ kind: mine[swap], tier: 1 }, meet.t.o); let sc = 60 + 25 * m.tier + 12 * meet.t.o.laps - meet.i * 0.06; if (wish && (m.kind === wish || wish === 'smoosh' || (wish === 'big' && m.tier > 1))) sc += 60; sc += thr * 130; if (sc > bs) { bs = sc; best = { a, p, swap }; } } }
    else if (!targets.length || thr) { score = Math.min(5, Math.abs(sw) / TAU) * 10 + thr * 130; if (score > bs) { bs = score; best = { a, p, swap: 0 }; } } }
  return best;
}

const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, (f * s.length) | 0)] : NaN; };
const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
export function report(name, S) {
  const laps = S.flatMap((s) => s.laps), h = [0, 1, 2, 3, 4, 5, 6].map((n) => Math.round(laps.filter((l) => (n === 6 ? l >= 6 : l === n)).length / laps.length * 100));
  const gaps = S.flatMap((s) => s.delight.map((t, i) => t - (i ? s.delight[i - 1] : 0)));
  const f = (g, d = 0) => `${avg(S.map(g)).toFixed(d)} (${q(S.map(g), 0).toFixed(d)}..${q(S.map(g), 0.999).toFixed(d)})`;
  console.log(`\n== ${name}: ${S.length} planets, finished ${S.filter((s) => s.done).length}`);
  console.log(` flicks ${f((s) => s.flicks)}   minutes ${f((s) => s.time / 60, 1)}   wonder ${f((s) => s.wonder)}`);
  console.log(` laps % 0/1/2/3/4/5/6+  ${h.join('/')}   best lap ${f((s) => s.best)}   smooshes ${f((s) => s.smoosh)}  chain ${f((s) => s.chain)}  compounds ${f((s) => s.compounds)}  moons ${f((s) => s.moons, 1)}  wishes ${f((s) => s.wishes, 1)}  gifts ${f((s) => s.gifts || 0, 1)}`);
  console.log(` residents ${f((s) => s.residents)}   first landing ${f((s) => s.landT[0], 1)}s   4th ${f((s) => s.landT[3], 1)}s   first resident ${f((s) => s.resT[0]?.[0] ?? 999, 1)}s`);
  console.log(` hoops ${f((s) => s.hoops)}  best streak ${f((s) => s.streak)}  spots ${f((s) => s.spots, 1)}  bops ${f((s) => s.bops, 1)}  goals ${f((s) => s.goals, 1)}   ${S.slice(0, 6).map((s) => s.sky + ':' + s.goalList.join(' ')).join('  ')}`);
  console.log(` delight gap: mean ${avg(gaps).toFixed(1)}s  p90 ${q(gaps, 0.9).toFixed(1)}s  max ${q(gaps, 0.999).toFixed(1)}s`);
  console.log(` end: R ${f((s) => s.R)}  water deg ${f((s) => s.waterDeg)}  sea ${f((s) => s.sea)}  green deg ${f((s) => s.greenDeg)}  relief ${f((s) => s.relief)}  props ${f((s) => s.props)}`);
  console.log(` NaN ${S.reduce((n, s) => n + s.nan, 0)}  stuck ${S.reduce((n, s) => n + s.stuck, 0)}  water drift ${(Math.max(...S.map((s) => s.waterErr)) * 100).toFixed(4)}%`);
  const c = {}; for (const s of S) for (const t of s.res) c[t] = (c[t] || 0) + 1; console.log(' who:', RESIDENTS.map((t) => `${t.type} ${Math.round((c[t.type] || 0) / S.length * 100)}`).join('  '));
}
/** One player, six skies in a row: who is new on each planet. */
export function campaign(policy, seed) { const seen = new Set(), visits = {}, rows = []; for (let k = 0; k < 6; k++) { const s = play(policy, seed + k * 977, k, { first: k === 0, seen, visits }); rows.push([s.residents, s.fresh, s.flicks, s.wonder]); } return { rows, met: seen.size, missing: RESIDENTS.filter((r) => !seen.has(r.type)).map((r) => r.type) }; }
if (process.argv[2] === 'campaign') { for (let i = 0; i < (+process.argv[4] || 2); i++) { const c = campaign(process.argv[3] || 'semi', 40 + i * 5003); console.log(`${process.argv[3]}: met ${c.met} of 30, friends/new/flicks/wonder ${c.rows.map((r) => r.join('/')).join('  ')}  missing: ${c.missing.join(' ')}`); } }
else if (process.argv[2] === '--child') { process.on('message', (j) => { process.send(play(...j)); }); }
else if (import.meta.url === `file://${process.argv[1]}`) {
  const runs = +process.argv[2] || 8, pol = process.argv[3] || 'all', sky = process.argv[4] === undefined ? 0 : +process.argv[4], list = pol === 'all' ? ['random', 'semi', 'same', 'skilled'] : [pol], jobs = [];
  for (const p of list) for (let i = 0; i < runs; i++) jobs.push([p, 100 + i * 7919, sky < 0 ? i % 6 : sky]);
  const out = {}, W = Math.min(3, jobs.length); let k = 0, done = 0;
  for (let i = 0; i < W; i++) { const c = fork(process.argv[1], ['--child']); const go = () => (k < jobs.length ? c.send(jobs[k++]) : c.kill()); c.on('message', (s) => { (out[s.policy] ||= []).push(s); done++; go(); if (done === jobs.length) { for (const p of list) report(p, out[p]); if (out.same && out.skilled) console.log(`skilled / same-throw wonder: ${(avg(out.skilled.map((s) => s.wonder)) / avg(out.same.map((s) => s.wonder))).toFixed(2)}x`); if (out.random && out.skilled) console.log(`\nskilled / random wonder: ${(avg(out.skilled.map((s) => s.wonder)) / avg(out.random.map((s) => s.wonder))).toFixed(2)}x`); } }); go(); }
}
