// Fills the calendar of dreams: grows lawns, plays them with the bot from solve.mjs, keeps the good ones, writes src/nights.js.
//   node tools/nights.mjs --nights=548 --workers=3 --budget=600 --log=file     (seconds; run it again with the same log to carry on; --budget=0 only writes)
//   node tools/nights.mjs --mirrors=12 --log=file                              plays a few finished lawns mirrored, and says how many still pass
// Kept only if the bot gets home, needs two touches or more, and can take all three puffs in one go. Neighbouring nights never share a shape, a main idea or a twist.
// A row that is already in nights.js is never changed: new nights go on the end.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, appendFileSync, existsSync, renameSync } from 'node:fs';
import { sound, gist, rng } from '../src/grow.js';
import { TWISTS, lawn, mirror, dayNumber, weekday, nameOf } from '../src/dream.js';
import { solve } from './solve.mjs';
import { compile, sample } from '../src/world.js';
import { Sim } from '../src/sim.js';

const START = '2026-12-25', HERE = fileURLToPath(import.meta.url), D0 = dayNumber(START);
// Left alone he stays put: on the tee through a couple of breaths, and near any water when something breathes or the lawn leans.
function calm(def, tune) {
  const course = compile(def), s = new Sim(course, tune), b = s.ball, moves = def.breath || def.tilt, wait = t => { for (; t > 0; t -= 1 / 60) { s.step(1 / 60); if (b.state === 'wet' || b.state === 'tunnel' || b.state === 'sink') return false; } return true; }; s.lite = 2; s.nap = false;   // the nap keeps him still in the game; here we want a lawn that would not need it
  if (!wait(moves ? 9 : 2) || Math.hypot(b.x - def.tee[0], b.z - def.tee[1]) > 0.45) return false;
  if (course.hasWater && moves) { const R = rng(11); let n = 0; for (let k = 0; k < 500 && n < 6; k++) { const x = -4.5 + 9 * R(), z = -10 + 20 * R(), w = sample(course.water, x, z); if (w < 0.56 || w > 1 || sample(course.fair, x, z) > -0.3) continue; n++; s.reset(); s.place(x, z, 0.9); s.nap = false; if (!wait(6)) return false; } }
  return true;
}
const par = r => Math.max(3, Math.min(r.all, r.min + 1)), fits = r => r.ok && r.all < 7 && par(r) <= 5 && (r.i > 0 || (r.all <= 3 && r.seed !== 2));   // bedtime holes: par 3 to 5, and an easy one to begin with

if (!isMainThread) {
  parentPort.on('message', ({ i, seed, day, twist, flip, again }) => {
    const t = process.threadCpuUsage(); let r; try { let def = lawn(seed, day, TWISTS[twist].id); if (flip) def = mirror(def); const T = TWISTS[twist].tune || undefined; r = !sound(def) ? { ok: false, why: 'layout' } : !calm(def, T) ? { ok: false, why: 'restless' } : again ? { ok: true, min: again.min, all: again.all } : solve(def, { quick: true, tune: T, seed: 7 }); } catch (e) { r = { ok: false, why: String(e) }; }
    const c = process.threadCpuUsage(t); parentPort.postMessage({ v: 2, i, seed, day, twist, ...(flip ? { flip } : {}), ...r, cpu: +((c.user + c.system) / 1e6).toFixed(1) });
  });
} else {
  const flag = (n, d) => { const a = process.argv.find(a => a.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : d; }, total = +flag('nights', 548), budget = +flag('budget', 600) * 1000, log = flag('log', fileURLToPath(new URL('./nights.log', import.meta.url))), mirrors = +flag('mirrors', 0), t0 = Date.now(), out = fileURLToPath(new URL('../src/nights.js', import.meta.url));
  // the plan: which shape, idea and twist each night wants, so that neighbours always differ. It does not depend on how many nights are asked for.
  const plan = [], R = rng(20261225); let ps = '', pi = '', pt = -1, seed = 1;
  for (let i = 0; i < total; i++) { const day = weekday(D0 + i); let g; do { g = gist(++seed, day); } while (g.shape === ps || g.idea === pi); let tw; do { tw = R() < (day < 1 ? 0.6 : 0.15) ? 0 : 1 + ((R() * (TWISTS.length - 1)) | 0); } while (tw === pt); ps = g.shape; pi = g.idea; pt = tw; plan.push({ i, day, twist: tw, g, seed, tries: 0 }); }
  { const p = plan[0]; p.twist = 1; p.seed = 7000; for (;;) { p.g = gist(++p.seed, p.day); if (p.g.shape === 'bend' && p.g.idea === 'stream' && !p.g.side) break; } p.only = true; }   // the very first night: one trickle, one trampoline, half the gravity
  const won = new Map(), old = new Map(), seen = new Set(); let played = 0, last = Date.now();
  if (existsSync(log)) for (const l of readFileSync(log, 'utf8').split('\n')) if (l) { let r; try { r = JSON.parse(l); } catch { continue; } if (r.flip) continue; seen.add(r.i + ':' + r.seed); if (plan[r.i]) plan[r.i].tries++; if (plan[r.i]?.twist !== r.twist) continue; if (!r.ok) { if (won.get(r.i)?.seed === r.seed) won.delete(r.i); if (old.get(r.i)?.seed === r.seed) old.delete(r.i); } else if (fits(r)) { if (r.v) { won.set(r.i, r); old.delete(r.i); } else if (!won.has(r.i)) old.set(r.i, r); } }
  const next = p => { // another seed for the same wish; after six tries any idea its neighbours do not have will do
    let s = p.seed + p.tries * 100003; const near = [plan[p.i - 1], plan[p.i + 1]].filter(Boolean).map(q => q.g), like = g => (p.tries < 6 || p.only ? g.shape === p.g.shape && g.idea === p.g.idea && (!p.only || !g.side) : near.every(q => q.shape !== g.shape && q.idea !== g.idea));
    if (p.tries) while (!like(gist(s, p.day)) || seen.has(p.i + ':' + s)) s++; if (p.tries >= 6) p.g = gist(s, p.day); return s;
  };
  const write = () => { // the unbroken run of finished nights from the first one on
    const old = (readFileSync(out, 'utf8').match(/^(?:export const NIGHTS = \[)?"\d+\|.*"/gm) || []).map(l => l.slice(l.indexOf('"') + 1, l.lastIndexOf('"'))), rows = flag('fresh') ? [] : old, names = new Set(rows.map(r => r.split('|')[3]));
    for (let i = rows.length; won.has(i); i++) { const r = won.get(i), g = gist(r.seed, r.day); let k = r.seed, name; do { name = nameOf(g, k++); } while (names.has(name) && k < r.seed + 400); names.add(name); rows.push([r.seed, r.twist, par(r), name].join('|')); }
    if (rows.length) { writeFileSync(out + '.tmp', `// written by tools/nights.mjs. One row a night: seed|twist|par|name. Add to the end, never change a row.\nexport const START = '${START}';\nexport const NIGHTS = [\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n];\n`); renameSync(out + '.tmp', out); } last = Date.now(); return rows.length;
  };
  const busy = new Set(), todo = mirrors ? [...won.values()].filter((_, k) => k % Math.max(1, Math.floor(won.size / mirrors)) === 0).slice(0, mirrors) : null; let good = 0;
  const take = () => { if (todo) { const r = todo.shift(); return r && { i: r.i, seed: r.seed, day: r.day, twist: r.twist, flip: 1 }; } if (Date.now() - t0 >= budget) return null; const p = plan.find(p => !won.has(p.i) && !busy.has(p.i)), o = p && old.get(p.i); if (o) { old.delete(p.i); return { i: o.i, seed: o.seed, day: o.day, twist: o.twist, again: { min: o.min, all: o.all } }; } return p && { i: p.i, seed: next(p), day: p.day, twist: p.twist }; };
  const end = () => { if (todo) console.log(`mirrored: ${good} of ${played} pass`); else console.log(`${write()} nights in the calendar, ${won.size} of ${total} found, ${played} lawns played, ${((Date.now() - t0) / 1000).toFixed(0)}s`); process.exit(0); };
  let live = budget || todo ? +flag('workers', 3) : 0; if (!live) end();
  for (let k = live; k > 0; k--) {
    const w = new Worker(HERE, { workerData: { nights: true } }), go = () => { const p = take(); if (!p) { w.terminate(); if (!--live) end(); return; } busy.add(p.i); w.postMessage(p); };
    w.on('message', r => { played++; busy.delete(r.i); appendFileSync(log, JSON.stringify(r) + '\n'); if (todo) good += r.ok ? 1 : 0; else { seen.add(r.i + ':' + r.seed); plan[r.i].tries++; if (fits(r)) won.set(r.i, r); if (r.ok && Date.now() - last > 45000) write(); } go(); }); go();
  }
}
