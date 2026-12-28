// A bot that plays Soft Green with touches a thumb could make. No cheating: it only ever calls grab, move and release.
//   node tools/solve.mjs            every hole
//   node tools/solve.mjs 3,7-9      some holes
// flags: --fast  --workers=3 (default)  --budget=40 (stop handing out holes after 40s; run again to carry on)  --cache=dir  --fresh
// --exact plays in the very same cloth as the game (3x slower; the default forgets ripples far from Nod)
// Finished holes are cached by definition and physics, so only what changed is played again.
// min    fewest touches the search found           par ok   min <= par
// typ    average touches of a clumsy player who picks a decent shot, then fumbles it a little
// steady how often each touch of the best line still works when repeated with shaky hands (worst touch of the line)
// puffs  which can be collected on the way         all      touches for a run that takes all three
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile, sample, clamp, NX, NZ, X0, Z0, CELL } from '../src/world.js';
import { Sim } from '../src/sim.js';

const F = 1 / 60, STEP = 2, GX = (NX - 1) / STEP + 1, GZ = (NZ - 1) / STEP + 1, GC = CELL * STEP;
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = R => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());

// ---- walking distance to a point over the grass: round ponds and stones, dear in the rough, cheap through burrows
export function field(course, tx, tz) {
  const { def } = course, cost = new Float32Array(GX * GZ), D = new Float64Array(GX * GZ).fill(1e6);
  for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) {
    const x = X0 + i * GC, z = Z0 + j * GC, f = sample(course.fair, x, z), w = sample(course.water, x, z); let c = 1;
    if (f > -0.15) c += Math.max(0, f + 0.15) * 9; if (w < 0.5) c += (0.5 - Math.max(w, -1)) * (w < 0.1 ? 4.5 : 3);
    for (const s of [...(def.stones || []), ...(def.shrooms || [])]) if (Math.hypot(x - s[0], z - s[1]) < s[2] + 0.32) c += 8;
    c += 1.2 * sample2(course.mat, 2, x, z); cost[j * GX + i] = c;
  }
  const heap = [], push = (d, n) => { let i = heap.length; heap.push([d, n]); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  const cell = (x, z) => clamp(Math.round((z - Z0) / GC), 0, GZ - 1) * GX + clamp(Math.round((x - X0) / GC), 0, GX - 1);
  const holes = (def.burrows || []).map(b => [cell(b[2], b[3]), cell(b[0], b[1])]);
  const s = cell(tx, tz); D[s] = 0; push(0, s);
  while (heap.length) {
    const [d, n] = pop(); if (d > D[n]) continue; const i = n % GX, j = (n / GX) | 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= GX || z >= GZ) continue; const m = z * GX + x, e = d + Math.hypot(a, b) * GC * (cost[n] + cost[m]) * 0.5; if (e < D[m]) { D[m] = e; push(e, m); } }
    for (const [out, inn] of holes) if (Math.abs((out % GX) - i) + Math.abs(((out / GX) | 0) - j) <= 1 && d + 1 < D[inn]) { D[inn] = d + 1; push(d + 1, inn); }
  }
  return D;
}
function sample2(mat, k, x, z) { const i = clamp(Math.round((x - X0) / CELL), 0, NX - 1), j = clamp(Math.round((z - Z0) / CELL), 0, NZ - 1); return mat[(j * NX + i) * 4 + k]; }
const at = (D, x, z) => { const u = clamp((x - X0) / GC, 0, GX - 1.001), v = clamp((z - Z0) / GC, 0, GZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * GX + i; return (D[n] * (1 - a) + D[n + 1] * a) * (1 - b) + (D[n + GX] * (1 - a) + D[n + GX + 1] * a) * b; };
function walk(D, x, z, out) { // points down the valley at rising distances
  out.length = 0; let l = 0, i = clamp(Math.round((x - X0) / GC), 1, GX - 2), j = clamp(Math.round((z - Z0) / GC), 1, GZ - 2);
  for (let k = 0; k < 90; k++) {
    let bi = 0, bj = 0, best = D[j * GX + i];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const d = D[(j + b) * GX + i + a]; if (d < best) { best = d; bi = a; bj = b; } }
    if (!bi && !bj) break; i = clamp(i + bi, 1, GX - 2); j = clamp(j + bj, 1, GZ - 2); l += Math.hypot(bi, bj) * GC; out.push([X0 + i * GC, Z0 + j * GC, l]);
    if (l > 11) break;
  }
  return out;
}

// ---- save and restore a moment
function snap(s) {
  const b = s.cb, w = b.i1 - b.i0 + 1; let c = null, cv = null;
  if (!b.empty) { c = []; cv = []; for (let j = b.j0; j <= b.j1; j++) { c.push(s.c.slice(j * NX + b.i0, j * NX + b.i0 + w)); cv.push(s.cv.slice(j * NX + b.i0, j * NX + b.i0 + w)); } }
  return { ball: { ...s.ball, q: [...s.ball.q] }, time: s.time, tick: s.tick, acc: s.acc, safe: [s.safeX, s.safeZ], digT: s.digT, stillT: s.stillT, rough: s.roughT, spin: [s.wx, s.wy, s.wz], box: [b.i0, b.i1, b.j0, b.j1], c, cv, puffs: s.puffs.map(p => p.taken) };
}
function restore(s, k) {
  s.reset(); Object.assign(s.ball, k.ball); s.ball.q = [...k.ball.q]; s.time = k.time; s.tick = k.tick; s.acc = k.acc; [s.safeX, s.safeZ] = k.safe; s.digT = k.digT; s.stillT = k.stillT; s.roughT = k.rough; [s.wx, s.wy, s.wz] = k.spin;
  if (k.c) { const [i0, i1, j0, j1] = k.box; s.cb.add(i0, i1, j0, j1); for (let j = j0; j <= j1; j++) { s.c.set(k.c[j - j0], j * NX + i0); s.cv.set(k.cv[j - j0], j * NX + i0); } }
  s.breathe(); s.glide(); k.puffs.forEach((t, i) => { s.puffs[i].taken = t; });
}

// ---- one human touch: { wait, ox, oz (where on the lawn, relative to Nod), ang, len, T, hold }
export function touch(s, a) {
  const b = s.ball; let wet = 0;
  for (let t = 0; t < a.wait; t += F) s.step(F);
  const x = b.x + a.ox, z = b.z + a.oz, dx = Math.cos(a.ang), dz = Math.sin(a.ang), n = Math.max(1, Math.round(a.T / F));
  s.grab(1, x, z); s.step(F);
  if (a.len > 0) for (let i = 1; i <= n; i++) { const u = i / n, e = 0.5 * u + 0.5 * u * u * (3 - 2 * u); s.move(1, x + dx * a.len * e, z + dz * a.len * e); s.step(F); }
  for (let t = 0; t < a.hold; t += F) s.step(F);
  s.release(1);
  let t = 0, calm = 0;
  while (t < 9) {
    s.step(F); t += F; for (const e of s.events) if (e.type === 'splash' || e.type === 'back') wet++; s.events.length = 0;
    if (b.state === 'home' || b.state === 'sink') return { home: true, wet, t };
    if (b.state === 'rest') { calm += F; if (t > 0.3 && (s.cb.empty || calm > 0.3)) break; } else calm = 0;
  }
  return { home: false, wet, t };
}
export const shaky = (a, R, k = 1) => ({ ...a, ox: a.ox + gauss(R) * 0.1 * k, oz: a.oz + gauss(R) * 0.1 * k, ang: a.ang + gauss(R) * 0.05 * k, len: Math.min(3.3, a.len * (1 + gauss(R) * 0.05 * k)), T: Math.max(0.08, a.T * (1 + gauss(R) * 0.1 * k)), hold: a.hold * (1 + gauss(R) * 0.08 * k), wait: a.wait + (a.wait ? Math.abs(gauss(R)) * 0.06 * k : 0) });

const tmp = [];
function bold(s, D, q) { // the obvious big pulls, straight down the way home: if one of these goes in, the lawn is too easy
  const b = s.ball, way = walk(D, b.x, b.z, []), p = way[Math.min(way.length - 1, 20 + 12 * (q >> 1))] || [b.x, b.z - 1], g = Math.atan2(p[1] - b.z, p[0] - b.x);
  return { wait: 0, ox: -0.2 * Math.cos(g), oz: -0.2 * Math.sin(g), ang: g, len: q & 1 ? 2.3 : 3, T: 0.2, hold: 0 };
}
function idea(s, D, R, timing) { // something a person might try from here
  const b = s.ball, way = walk(D, b.x, b.z, tmp), r = R(), wait = timing && R() < 0.75 ? R() * 3 : 0;
  const pick = m => { for (const p of way) if (p[2] >= m) return p; return way[way.length - 1]; };
  if (!way.length || r < 0.12) { const g = R() * 6.2832; return { wait, ox: (R() - 0.5) * 1.2, oz: (R() - 0.5) * 1.2, ang: g, len: 0.3 + R() * 2.9, T: 0.12 + R() * 0.38, hold: 0 }; }
  if (r < 0.24) { const p = pick(1.4), g = Math.atan2(p[1] - b.z, p[0] - b.x) + gauss(R) * 0.12, d = 0.5 + R() * 0.9; return { wait, ox: Math.cos(g) * d, oz: Math.sin(g) * d, ang: g, len: 0, T: 0.02, hold: 0.15 + R() * 0.9 }; }
  const p = pick(R() < 0.35 ? 0.6 + R() * 2 : 1.5 + R() * 9), d = Math.hypot(p[0] - b.x, p[1] - b.z), g = Math.atan2(p[1] - b.z, p[0] - b.x) + gauss(R) * (r < 0.5 ? 0.22 : 0.07);
  const len = clamp((0.12 + d / 2.95) * (0.8 + R() * 0.55), 0.3, 3.2), back = R() < 0.35 ? -0.4 - R() * 0.6 : (R() - 0.4) * 0.9;
  return { wait, ox: Math.cos(g) * back + gauss(R) * 0.12, oz: Math.sin(g) * back + gauss(R) * 0.12, ang: g, len, T: 0.12 + R() * 0.3, hold: 0 };
}

export function solve(def, opt) {
  const course = compile(def), s = new Sim(course, opt.tune); s.lite = opt.quick ? 2 : !opt.exact;
  const D = field(course, def.cup[0], def.cup[1]), P = (def.puffs || []).map(p => field(course, p[0], p[1])), R = rng(opt.seed || 7), timing = !!(def.breath || def.snails);
  const full = at(D, def.tee[0], def.tee[1]); let shots = 0;
  const tour = (x, z, taken) => { // shortest way round the remaining puffs, then home
    let best = 1e9; const left = P.map((_, i) => i).filter(i => !taken[i]);
    const go = (px, pz, cost, l) => { if (!l.length) { best = Math.min(best, cost + at(D, px, pz)); return; } for (const i of l) go(def.puffs[i][0], def.puffs[i][1], cost + at(P[i], px, pz) + 0.8, l.filter(q => q !== i)); };
    go(x, z, 0, left); return best;
  };
  const search = (K, B, depth, all, picky) => {   // picky: give up at once if a first touch goes in
    s.reset(); for (let i = 0; i < 6; i++) s.step(F);
    let beam = [{ k: snap(s), line: [], d: 0 }], seen = [false, false, false], first = Infinity;
    for (let g = 1; g <= depth; g++) {
      const next = [], wins = [];
      for (const n of beam) for (let q = 0; q < Math.ceil(K / Math.sqrt(beam.length)); q++) {
        restore(s, n.k); let T = D;
        if (all) { const left = [0, 1, 2].filter(i => P[i] && !s.puffs[i].taken); if (left.length) { let bi = left[0], bv = 1e9; for (const i of left) { const v = at(P[i], s.ball.x, s.ball.z) + 0.8 + tour(def.puffs[i][0], def.puffs[i][1], s.puffs.map((p, j) => p.taken || i === j)); if (v < bv) { bv = v; bi = i; } } T = P[R() < 0.85 ? bi : left[(R() * left.length) | 0]]; } }
        const a = picky && g === 1 && q < 6 ? bold(s, T, q) : idea(s, T, R, timing), r = touch(s, a); shots++;
        const tk = s.puffs.map(p => p.taken), line = [...n.line, a];
        if (r.home) { first = Math.min(first, g); if (picky && g === 1) return { min: Infinity, first, wins, seen }; if (!all || tk.every(Boolean)) { wins.push({ line, tk }); tk.forEach((t, i) => { if (t) seen[i] = true; }); if (picky) return { min: g, first, wins, seen }; } continue; }
        const d = (all ? tour(s.ball.x, s.ball.z, tk) : at(D, s.ball.x, s.ball.z)) + r.wet * 0.7; tk.forEach((t, i) => { if (t && !all) seen[i] = true; });
        next.push({ d, x: s.ball.x, z: s.ball.z, k: null, line, snap: snap(s) });
      }
      if (wins.length) return { min: g, first, wins, seen };
      next.sort((a, b) => a.d - b.d); beam = [];
      for (const n of next) { if (beam.length >= B) break; if (beam.some(m => Math.hypot(m.x - n.x, m.z - n.z) < 0.35 && Math.abs(m.d - n.d) < 0.6)) continue; n.k = n.snap; beam.push(n); }
      if (!beam.length) break;
    }
    return { min: Infinity, first, wins: [], seen, left: beam[0] && { d: beam[0].d, x: beam[0].x, z: beam[0].z } };
  };
  if (opt.quick) { // for tools/nights.mjs: is it beatable, not in one, with every puff in one go
    const a = search(24, 3, 6, true, true); return { ok: a.min < 7 && a.first > 1, min: a.first, all: a.min, shots };
  }
  const q = opt.fast ? 0.5 : 1, res = search(70 * q, 9, 9, false);
  // shaky repeats of the best lines
  let steady = 0, line = null;
  for (const w of res.wins.slice(0, opt.fast ? 2 : 5)) {
    s.reset(); for (let i = 0; i < 6; i++) s.step(F); let worst = 1; const M = opt.fast ? 5 : 10;
    for (let i = 0; i < w.line.length; i++) {
      const k = snap(s); touch(s, w.line[i]); const gx = s.ball.x, gz = s.ball.z, last = i === w.line.length - 1, end = snap(s); let ok = 0;
      for (let m = 0; m < M; m++) { restore(s, k); const r = touch(s, shaky(w.line[i], R)); shots++; if (last ? r.home : r.home || (Math.hypot(s.ball.x - gx, s.ball.z - gz) < 1.1 && !r.wet)) ok++; }
      worst = Math.min(worst, ok / M); restore(s, end);
    }
    if (!line || worst > steady) { steady = worst; line = w.line; }
  }
  // the clumsy player: looks at a handful of ideas, plays the best looking one with shaky hands
  const runs = opt.fast ? 3 : 5, counts = [];
  for (let g = 0; g < runs; g++) {
    s.reset(); for (let i = 0; i < 6; i++) s.step(F); let n = 0;
    while (n < 14) {
      const k = snap(s); let best = null, bd = 1e9;
      for (let i = 0; i < 7; i++) { restore(s, k); const a = idea(s, D, R, timing), r = touch(s, a); shots++; const d = r.home ? -5 : at(D, s.ball.x, s.ball.z) + r.wet * 3; if (d < bd) { bd = d; best = a; } if (r.home) break; }
      restore(s, k); n++; if (touch(s, shaky(best, R, 1.3)).home) break;
    }
    counts.push(n);
  }
  const typ = counts.reduce((a, b) => a + b, 0) / counts.length;
  const all = P.length === 3 ? search(80 * q, 8, 12, true) : { min: Infinity };
  return { name: def.name, par: def.par, min: res.min, typ: +typ.toFixed(1), counts, steady: +steady.toFixed(2), seen: res.seen, all: all.min, allLeft: all.left, left: res.left, full: +full.toFixed(1), shots, line };
}

const HERE = fileURLToPath(import.meta.url), src = f => readFileSync(new URL('../src/' + f, import.meta.url));
if (!isMainThread && !workerData?.nights) {
  const { HOLES } = await import('../src/levels.js');
  parentPort.on('message', i => { const t = process.threadCpuUsage(); let r; try { r = solve(HOLES[i], workerData); } catch (e) { r = { name: HOLES[i]?.name, error: String(e.stack || e) }; } const c = process.threadCpuUsage(t); parentPort.postMessage({ i, r, cpu: (c.user + c.system) / 1e6 }); });
} else if (isMainThread && process.argv[1] === HERE) {
  const { HOLES } = await import('../src/levels.js');
  const args = process.argv.slice(2), flag = n => { const a = args.find(a => a.split('=')[0] === '--' + n); return a && (a.split('=')[1] ?? true); }, spec = args.find(a => !a.startsWith('--'));
  const list = spec ? spec.split(',').flatMap(p => { const [a, b] = p.split('-').map(Number); return Array.from({ length: (b || a) - a + 1 }, (_, k) => a + k - 1); }) : HOLES.map((_, i) => i);
  const opt = { fast: !!flag('fast'), seed: +(flag('seed') || 7), ...(flag('exact') ? { exact: true } : {}) }, budget = +(flag('budget') || 1e9) * 1000, t0 = Date.now(), done = [];
  const dir = flag('cache') || join(tmpdir(), 'soft-green-solve'); mkdirSync(dir, { recursive: true });
  const key = i => join(dir, createHash('sha1').update(JSON.stringify([{ ...HOLES[i], name: 0, par: 0 }, opt])).update(src('sim.js')).update(src('world.js')).digest('hex').slice(0, 16) + '.json');
  const row = ({ i, r, cpu, old }) => r.error ? `${i + 1} ${r.name} ERROR ${r.error}` : `${String(i + 1).padStart(2)} ${r.name.padEnd(24)} par ${r.par}  min ${r.min ?? '-'}  typ ${String(r.typ).padEnd(4)} [${r.counts}]  steady ${r.steady.toFixed(2)}  puffs ${r.seen.map(v => (v ? 'y' : '.')).join('')}  all ${r.all ?? '-'}  way ${r.full}  ${old ? 'cached' : cpu.toFixed(0) + 's'}${!(r.min <= r.par) || r.min === null ? '  OVER PAR' : ''}${!r.all ? '  PUFFS? ' + JSON.stringify(r.allLeft) : ''}${r.left ? '  STUCK ' + JSON.stringify(r.left) : ''}`;
  const tidy = r => { if (r.min === Infinity) r.min = null; if (r.all === Infinity) r.all = null; return r; }, land = d => { Object.assign(d.r, { name: HOLES[d.i].name, par: HOLES[d.i].par }); done.push(d); console.log(row(d)); };
  const todo = list.filter(i => { const f = key(i); if (flag('fresh') || !existsSync(f)) return true; land({ i, old: true, r: JSON.parse(readFileSync(f)) }); return false; });
  const end = () => { const bad = done.filter(d => d.r.error || !d.r.min || d.r.min > d.r.par || !d.r.all); console.log(`${done.length} done, ${todo.length} still to run${todo.length ? ': ' + todo.map(i => i + 1) : ''}. ${bad.length ? 'to look at: ' + bad.map(d => d.i + 1).sort((a, b) => a - b) : 'nothing wrong in these'}`); };
  let live = Math.min(todo.length, +(flag('workers') || 3)); if (!live) end();
  for (let k = live; k > 0; k--) {
    const w = new Worker(HERE, { workerData: opt }), next = () => { if (todo.length && Date.now() - t0 < budget) w.postMessage(todo.shift()); else { w.terminate(); if (!--live) end(); } };
    w.on('message', m => { tidy(m.r); if (!m.r.error) writeFileSync(key(m.i), JSON.stringify(m.r)); land(m); next(); }); next();
  }
}
