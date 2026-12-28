// Reasons to aim: hoops hung on real orbits, stitched spots, one naughty moth, and three goals for every planet.
import { ELEMENTS, TAU, clamp, lerp, wrap } from '../config.js';
import { trace, sizeT, vCirc } from './flight.js';
import { col, paint } from './terrain.js';
import { scatter, wave } from './life.js';
import { setMood, PAIR } from './mood.js';

/* ---------- goals: three for every sky, easy to proud ---------- */
const G = (id, key, need, label) => ({ id, key, need, label });
const GOALS = [
  [G('hoops3', 'hoop', 3, 'Thread 3 hoops'), G('chain3', 'chain', 3, 'A 3 chain'), G('friends7', 'friends', 7, 'Meet 7 friends')],
  [G('hoops8', 'hoop', 8, 'Thread 8 hoops'), G('spots2', 'spot', 2, 'Hit 2 stitched spots'), G('laps3', 'laps', 3, 'Fly 3 laps')],
  [G('moon1', 'moon', 1, 'Hang a new moon'), G('streak4', 'streak', 4, '4 hoops in a row'), G('wishes5', 'wish', 5, 'Grant 5 wishes')],
  [G('bops2', 'bop', 2, 'Bop 2 moths'), G('double1', 'double', 1, '2 hoops in one throw'), G('chain5', 'chain', 5, 'A 5 chain')],
  [G('spots4', 'spot', 4, 'Hit 4 stitched spots'), G('streak6', 'streak', 6, '6 hoops in a row'), G('hoops15', 'hoop', 15, 'Thread 15 hoops')],
  [G('gold2', 'gold', 2, 'Thread 2 gold hoops'), G('triple1', 'triple', 1, '3 hoops in one throw'), G('streak9', 'streak', 9, '9 hoops in a row')],
];
export const ALL_GOALS = GOALS.flat();
const BEST = new Set(['chain', 'friends', 'laps', 'streak']); // these keep the best, the others count up
export function setGoals(world, saved = []) {
  world.goals = GOALS[world.sky].map((g) => { const s = saved.find((q) => q[0] === g.id), have = clamp(s ? s[1] : 0, 0, g.need); return { ...g, have, done: have >= g.need }; });
}
function note(world, key, n = 1) {
  for (const g of world.goals) if (g.key === key && !g.done) {
    const have = Math.min(g.need, BEST.has(key) ? Math.max(g.have, n) : g.have + n); if (have === g.have) continue; g.have = have;
    if (have >= g.need) { g.done = true; world._emit('goal', { goal: g }); world._gain(200, -Math.PI / 2, world.planet.R + 30, ''); setMood(world, 'joy', 2); }
  }
}
/** Listens to everything the planet announces. */
export function heard(world, n, d) {
  if (n === 'smoosh') note(world, 'chain', d.chain); else if (n === 'lap') note(world, 'laps', d.n); else if (n === 'moon') note(world, 'moon'); else if (n === 'wishGranted') note(world, 'wish'); else if (n === 'resident') note(world, 'friends', world.residents.size);
}

/* ---------- hoops ---------- */
const HOOP = 46, START = [[5, 9, 15], [2, 5, 9]], path = new Float32Array(5 * 260), old = new Float32Array(5 * 260); // from which flick each game joins in: first planet, later ones
const joins = (world, i) => world.flicks >= START[world._first ? 0 : 1][i];
const HANG = { // how a sky's hoops move: angle sway, its pace, steady drift, bob, its pace
  ring: [0, 0, 0, 1.6, 1.5], carousel: [0.3, 0.55, 0, 1, 1], moon: [0, 0, 0.2, 2, 1.1], bounce: [0, 0, 0, 8, 2.3], gust: [0.13, 0.9, 0, 3.5, 1.4], stars: [0, 0, 0.03, 1, 1.7],
};
/** Where a hoop is at its own time h.t. */
export function pose(h, world) {
  const k = h._k, th = h._th + k[0] * Math.sin(h.t * k[1]) + k[2] * h.t * h._s, d = Math.max(world.planet.R + h.r * 0.8, h._d + k[3] * Math.sin(h.t * k[4])); const lim = world.bounds.hw - h.r * 0.85; h.x = clamp(Math.cos(th) * d, -lim, lim); h.y = Math.sin(th) * d; h.a = wrap(th + h._off);
}
/** Hang one to three hoops along a throw that really works, well away from where the last throw went.
 *  The very first one is a gift: big, and right on the path the player has just thrown. */
function hang(world) {
  const p = world.planet, b = world.bounds, rnd = world._rnd, sk = world._sky, z = sizeT(p.R), easy = world._first && !world._hung, later = world.sky || !world._first, big = easy ? 25 : lerp(world._first ? 19 : 17.5, 14.5, z) * (sk.hoopR || 1);
  const want = easy ? 1 : sk.hoopN ? sk.hoopN : sk.hoops === 'stars' ? (rnd() < 0.6 ? 3 : 2) : rnd() < (later ? 0.5 : world.growth > 0.55 ? 0.35 : 0) ? 2 : 1, oldN = world._lastA === undefined ? 0 : trace(world, world._lastA, world._lastP, old, 2.6);
  const still = easy || (world._first && world._hung < 3), kind = still ? HANG.ring : HANG[sk.hoops] || HANG.ring; let best = null, bs = -1e9;
  for (let k = 0; k < 12; k++) {
    const s = easy ? 1 : rnd() < 0.5 ? 1 : -1, own = easy && k < 2 && world._lastA !== undefined, a = own ? world._lastA : -Math.PI / 2 + s * (easy ? 0.42 : 0.16 + rnd() * 0.72), pw = own ? world._lastP : easy ? 0.42 : 0.2 + rnd() * 0.62, n = trace(world, a, pw, path, 1.25), got = [];
    let at = easy ? (k ? 0.2 : 0.32) : 0.2 + rnd() * 0.35, far = 1e9; const gap = 0.2 + rnd() * 0.16;
    for (let i = 0; i < n && got.length < want; i++) {
      const j = i * 5, x = path[j], y = path[j + 1], r = Math.hypot(x, y), wa = Math.atan2(-y, x); if (path[j + 4] < at) continue;
      if (Math.abs(x) > b.hw - big * 0.75 || y < -(b.top - big * 0.8) || r < p.R + big * 0.85 || (y > 0 && r > p.R + 95) || (wa > 0.15 && wa < 1.32 + kind[0] * 0.5 && r > p.R + 6)) continue; // the last one keeps the wish bubble clear
      let near = 60; for (let q = 0; q < oldN; q++) near = Math.min(near, Math.hypot(old[q * 5] - x, old[q * 5 + 1] - y)); far = Math.min(far, near);
      got.push([Math.atan2(y, x), r, Math.atan2(path[j + 3], path[j + 2]), s]); at = path[j + 4] + gap;
    }
    if (!got.length) continue; const sc = Math.min(far, 34) + got.length * 7 + rnd() * 6; if (sc > bs) { bs = sc; best = got; } if (easy) break;
  }
  if (!best) { world._hoopIn = 1; return; }
  best.forEach(([th, d, dir, s], i) => { const h = { id: world._id++, x: 0, y: 0, r: big, a: 0, state: 'open', t: 0, gold: world.streak >= (sk.gold ? 1 : 3) && i === best.length - 1 && rnd() < (sk.gold || 0.45), _th: th, _d: d, _off: wrap(dir - th), _s: s, _k: kind }; pose(h, world); world.hoops.push(h); });
  if (!world._hung) world._emit('intro', { kind: 'hoop' }); world._hung = (world._hung || 0) + 1; world._tries = 0;
}
const drop = (h, state) => { if (h.state === 'open') { h.state = state; h.t = 0; } };
function thread(world, h, o) {
  drop(h, 'threaded'); o._hoops = (o._hoops || 0) + 1; world.streak++; world.bestStreak = Math.max(world.bestStreak, world.streak); o._sv += 6; o.charge = Math.min(1, o.charge + 0.35);
  world._gain(HOOP * (1 + 0.5 * Math.min(world.streak - 1, 9)) * (1 + 0.5 * (o._hoops - 1)) * (h.gold ? 2 : 1), Math.atan2(h.y, h.x), Math.hypot(h.x, h.y) + 10, world.streak > 1 ? world.streak + ' in a row' : 'Hoop');
  world._emit('hoop', { x: h.x, y: h.y, streak: world.streak, gold: h.gold }); setMood(world, h.gold || o._hoops > 1 ? 'joy' : 'ooh', 0.9);
  note(world, 'hoop'); note(world, 'streak', world.streak); if (h.gold) note(world, 'gold'); if (o._hoops >= 2 && !o._dbl) { o._dbl = true; note(world, 'double'); } if (o._hoops >= 3 && !o._trp) { o._trp = true; note(world, 'triple'); } // smooshed rocks add their hoops together, so a count can be skipped
}

/* ---------- a stitched spot that wants one thing ---------- */
function stitch(world) {
  const h = world.hand, p = world.planet, rnd = world._rnd, can = [h.next, h.kind, ...world._bag.slice(-2)].filter((k) => ELEMENTS.includes(k)), kind = can[(rnd() * can.length) | 0] || 'seed';
  world.spot = { a: wrap((world._lastLand ?? rnd() * TAU) + (rnd() < 0.5 ? 1 : -1) * (0.9 + rnd() * 1.9)), half: clamp(17 / p.R, 0.19, 0.42), kind, t: 0 }; world._spotN = 0;
  if (!world._spots) world._emit('intro', { kind: 'spot' }); world._spots = (world._spots || 0) + 1;
}
const suits = (kind, want) => kind === want || kind === 'star' || !!PAIR[kind]?.includes(want);
function bloom(world, a, o) {
  const p = world.planet, wet = p.water[col(a)] > 1.6; wave(world, a, 6.5, 200); p._breathV += 14; if (!wet) paint(world, 'green', a, 24, 1, 0.9);
  scatter(world, wet ? ['coral_a', 'coral_b', 'kelp', 'reed'] : ['flower_a', 'flower_b', 'flower_c', 'mushroom', 'bush', 'tree_round'], a, 30, 15, 0.15, 1.2);
  const w = a + p.spin, r = p.R + 6; world._gain(110 * (1 + 0.2 * Math.min(world.streak, 8)) * Math.sqrt(o.tier), w, r + 14, 'Bloom'); world._emit('spot', { x: Math.cos(w) * r, y: Math.sin(w) * r, kind: world.spot.kind }); world.spot = null; world._spotIn = 7 + world._rnd() * 6; note(world, 'spot'); setMood(world, 'joy', 1.6);
}

/* ---------- the clothes moth ---------- */
const LUNCH = new Set(['grass', 'bush', 'reed', 'flower_a', 'flower_b', 'flower_c', 'mushroom', 'tree_round']);
const tasty = (world) => { const L = world.props.filter((q) => LUNCH.has(q.sprite) && !q._die && q.grow > 0.6); return L.length > 8 ? L[(world._rnd() * L.length) | 0] : null; };
function visit(world) {
  const q = tasty(world); if (!q) { world._pestIn = 5; return; } const p = world.planet, w = q.a + p.spin, r = p.R + 90;
  world.pest = { x: Math.cos(w) * r, y: Math.sin(w) * r, a: q.a, state: 'flutter', t: 0, frame: 0, dir: 1, _q: q, _ate: 0, _h: 90 }; if (!world._pests) world._emit('intro', { kind: 'pest' }); world._pests = (world._pests || 0) + 1;
}
function stepPest(world, dt) {
  const m = world.pest, p = world.planet; m.t += dt; m.frame = Math.floor(m.t * (m.state === 'nibble' ? 5 : 11));
  if (m.state === 'bopped') { m._vy += 330 * dt; m.x += m._vx * dt; m.y += m._vy * dt; if (m.t > 0.9) { world.pest = null; world._pestIn = (26 + world._rnd() * 16) * (world._sky.pests || 1); } return; }
  const i = col(m.a), top = p.ground[i] + p.water[i] + p.disp[i], sway = m.state === 'nibble' ? 0 : 1;
  if (m._bye) { m._h += 46 * dt; if (m._h > 110) { world.pest = null; world._pestIn = (30 + world._rnd() * 16) * (world._sky.pests || 1); return; } }
  else if (m.state === 'flutter') { m._h += (5 - m._h) * Math.min(1, dt * 1.1); if (m._h < 8) { m.state = 'nibble'; m.t = 0; } }
  else if (m.t > 4.5) { // a mouthful, then on to the next plant; after three it has had enough
    m.t = 0; if (world.props.includes(m._q)) { m._q._die = true; const w = m.a + p.spin; world._emit('nibble', { x: Math.cos(w) * (top + 4), y: Math.sin(w) * (top + 4) }); }
    m._ate++; const q = m._ate < 3 && tasty(world); m.state = 'flutter'; if (q) { m._q = q; m._h = 18; m._to = q.a; } else { m._bye = true; setMood(world, 'sad', 1.3); }
  }
  if (m._to !== undefined) { const d = wrap(m._to - m.a), s = clamp(d * 2.2, -1.1, 1.1); m.a = wrap(m.a + s * dt); m.dir = Math.sign(s) || 1; if (Math.abs(d) < 0.05) m._to = undefined; else if (m.state === 'flutter') m._h = Math.max(m._h, 14); }
  const w = m.a + p.spin + sway * 0.05 * Math.sin(m.t * 3.1), r = top + m._h + sway * 3 * Math.sin(m.t * 5.3) + (sway ? 0 : 0.8 * Math.abs(Math.sin(m.t * 9))); m.x = Math.cos(w) * r; m.y = Math.sin(w) * r;
}
function bop(world, vx) {
  const m = world.pest; m.state = 'bopped'; m.t = 0; m._vx = clamp(vx * 0.35, -90, 90); m._vy = -110;
  world._gain(120 * (1 + 0.15 * Math.min(world.streak, 8)), Math.atan2(m.y, m.x), Math.hypot(m.x, m.y) + 12, 'Bop'); world._emit('bop', { x: m.x, y: m.y }); note(world, 'bop'); setMood(world, 'joy', 1.2);
}

/* ---------- hooks ---------- */
export function thrown(world, o, vx, vy, power) { o._thrown = true; o._hoops = 0; o._saw = world.hoops.some((h) => h.state === 'open'); world._lastA = Math.atan2(vy, vx); world._lastP = power; }
export function merged(big, a, b) { const n = (a._hoops || 0) + (b._hoops || 0), t = !!(a._thrown || b._thrown), s = !!(a._saw || b._saw); big._thrown = t; big._saw = s; big._hoops = n; }
export function landed(world, o, la) {
  world._lastLand = la; const open = world.hoops.filter((h) => h.state === 'open');
  if (o._thrown) {
    if (o._hoops) { if (!world.rocks.some((q) => q !== o && q.state === 'fly' && q._thrown)) for (const h of open) drop(h, 'gone'); }
    else if (open.length && o._saw) { if (world.streak > 1) world._emit('streakEnd', { n: world.streak }); world.streak = 0; if (++world._tries >= 5) for (const h of open) drop(h, 'gone'); }
  }
  const s = world.spot; if (s) { const arc = Math.abs(wrap(la - s.a)); if (arc < s.half + (o._rt * 0.3) / world.planet.R && suits(o.kind, s.kind)) bloom(world, s.a, o); else if (++world._spotN > 9) { world.spot = null; world._spotIn = 8; } }
  const m = world.pest; if (m && m.state !== 'bopped' && Math.abs(wrap(la - m.a)) * world.planet.R < o._rt + 12 && m._h < 26) bop(world, o.vx);
}
export function clearPlay(world) { world.hoops.length = 0; world.spot = null; world.pest = null; }
export function stepPlay(world, dt) {
  if (world.phase !== 'play') { if (world.hoops.length || world.spot || world.pest) clearPlay(world); return; }
  const H = world.hoops, aiming = world.hand.aiming;
  for (let i = H.length - 1; i >= 0; i--) {
    const h = H[i]; h.t += dt; if (h.state !== 'open') { if (h.t > 0.7) H.splice(i, 1); continue; } pose(h, world);
    const cx = Math.cos(h.a), cy = Math.sin(h.a), tol = h.r * 0.67; for (const o of world.rocks) { if (o.state !== 'fly' || o._gift) continue; const x = o.x - h.x, y = o.y - h.y; if (Math.abs(x * cx + y * cy) < 3.2 && Math.abs(y * cx - x * cy) < tol) { thread(world, h, o); break; } }
  }
  if (!H.length) { world._hoopIn = (world._hoopIn ?? 0.6) - dt; if (world._hoopIn <= 0 && joins(world, 0) && !aiming) { world._hoopIn = 0.5; hang(world); } }
  if (world.spot) world.spot.t += dt; else if (joins(world, 1)) { world._spotIn = (world._spotIn ?? 1) - dt; if (world._spotIn <= 0 && !aiming) stitch(world); }
  if (world.pest) { stepPest(world, dt); const m = world.pest; if (m && m.state !== 'bopped') for (const o of world.rocks) if (o.state === 'fly' && Math.hypot(o.x - m.x, o.y - m.y) < o.r + 8) { bop(world, o.vx); break; } }
  else if (joins(world, 2) && world.growth < 1) { world._pestIn = (world._pestIn ?? 2) - dt; if (world._pestIn <= 0) visit(world); }
}

/* ---------- saving ---------- */
const n3 = (v) => Math.round(v * 1000) / 1000;
export function packPlay(world) {
  const s = { goals: world.goals.map((g) => [g.id, g.have, g.done ? 1 : 0]), streak: world.streak, bestStreak: world.bestStreak }; if (world.phase === 'finale') return s;
  const H = world.hoops.filter((h) => h.state === 'open'); if (H.length) s.hoops = H.map((h) => [h._th, h._d, h.r, h._off, h._s, h.t % 1000, h.gold ? 1 : 0, h._k === HANG.ring ? 0 : 1, world._hung || 1].map(n3));
  if (world.spot) s.spot = [n3(world.spot.a), world.spot.kind]; return s;
}
export function openPlay(world, s) {
  setGoals(world, s.goals); world.streak = s.streak | 0; world.bestStreak = s.bestStreak | 0;
  for (const [th, d, r, off, sd, t, gold, moves, hung] of s.hoops || []) { const h = { id: world._id++, x: 0, y: 0, r: clamp(r, 10, 30), a: 0, state: 'open', t, gold: !!gold, _th: th, _d: d, _off: off, _s: sd, _k: moves ? HANG[world._sky.hoops] || HANG.ring : HANG.ring }; world._hung = hung; world._tries = 0; pose(h, world); world.hoops.push(h); }
  if (s.spot) { world.spot = { a: s.spot[0], half: clamp(17 / world.planet.R, 0.19, 0.42), kind: s.spot[1], t: 1 }; world._spotN = 0; world._spots = 1; }
}
