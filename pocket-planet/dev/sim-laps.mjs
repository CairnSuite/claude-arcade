// Laps for every aim/power at four planet sizes, and how closely the preview matches the real flight.  node dev/sim-laps.mjs
import { createWorld, step, flick, predict, launchSpeed, viewFor, applyView } from '../src/sim/world.js';
import { flyFree } from '../src/sim/flight.js';
import { TAU } from '../src/config.js';
const world = (R, seed = 3) => { const w = createWorld({ sky: 0, seed }); const k = R / w.planet.R; for (let i = 0; i < 512; i++) w.planet.ground[i] = R + (w.planet.ground[i] - w.planet.R) * 1.5 * Math.sqrt(k); w.flicks = 9; step(w); applyView(w, viewFor(w.planet.R)); return w; };
const degs = [0, 8, 15, 22, 30, 38, 46, 55, 65, 80, 100];
for (const R of [26, 45, 68, 90]) {
  const w = world(R); let n = 0, one = 0, tot = 0; console.log(`\nR ${R}   laps (seconds)   aim off vertical: ${degs.join(' ')}`);
  for (const p of [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1]) { let s = `power ${p.toFixed(2)}  `;
    for (const d of degs) { const a = -Math.PI / 2 + d * Math.PI / 180, v = launchSpeed(w, p), g = { x: 0, y: w.hand.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 11, tier: 1, age: 0, _in: 0 }; let sw = 0, pa = Math.PI / 2, i = 0;
      for (; i < 120 * 40; i++) { const down = flyFree(w, g); const na = Math.atan2(g.y, g.x); let e = na - pa; if (e > 3) e -= TAU; if (e < -3) e += TAU; sw += e; pa = na; if (down) break; }
      const l = Math.abs(sw) / TAU; if (d >= 15 && d <= 65 && p > 0.2 && p < 0.9) { n++; if (l >= 1) one++; tot += l; } s += `${l.toFixed(1)}(${(i / 120).toFixed(0)}) `.padStart(9); }
    console.log(s); }
  console.log(` sensible side shots: ${Math.round(one / n * 100)}% make a lap, mean ${(tot / n).toFixed(1)}`);
}
// preview against the real thing, real frame times included
let worst = 0, sum = 0, cnt = 0;
for (const R of [26, 60, 90]) for (const d of [-60, -30, -12, 0, 20, 45, 75]) for (const p of [0.2, 0.5, 0.9]) {
  const w = world(R, 7), a = -Math.PI / 2 + d * Math.PI / 180, v = launchSpeed(w, p); w.hand.pullX = 9; w.hand.pullY = 14; predict(w, Math.cos(a) * v, Math.sin(a) * v); const path = w.hand.path.slice(0, w.hand.pathN * 2), hit = w.hand.pathHit; const o = flick(w, Math.cos(a) * v, Math.sin(a) * v); const real = [o.x, o.y];
  for (let i = 0; i < 900 && o.state === 'fly'; i++) { step(w, i % 3 ? 1 / 144 : 1 / 125); real.push(o.x, o.y); }
  for (let k = 0; k < path.length; k += 2) { let m = 1e9; for (let j = 0; j + 3 < real.length; j += 2) { const x = real[j], y = real[j + 1], dx = real[j + 2] - x, dy = real[j + 3] - y, t = Math.max(0, Math.min(1, ((path[k] - x) * dx + (path[k + 1] - y) * dy) / (dx * dx + dy * dy + 1e-9))); m = Math.min(m, Math.hypot(path[k] - x - dx * t, path[k + 1] - y - dy * t)); } if (hit && k === path.length - 2 && m > 4) m = Math.min(m, 4); worst = Math.max(worst, m); sum += m; cnt++; } }
console.log(`\npreview vs flight: mean ${(sum / cnt).toFixed(2)} units, worst ${worst.toFixed(2)} units over ${cnt} stitches`);
