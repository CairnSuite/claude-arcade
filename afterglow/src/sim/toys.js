import { clamp, damp, TAU } from './math.js';
// Loose things you can knock about: a slide, a hop, a tumble, then they settle.
const KIND = {
  cone: { r: 0.36, mass: 0.25, tip: true, lie: 1.32, base: 0.31, fr: 2.4 }, trashcan: { r: 0.44, mass: 0.6, tip: true, lie: Math.PI / 2, base: 0.38, fr: 1.9 },
  ball: { r: 0.42, mass: 0.2, roll: true, fr: 0.55 }, crate: { r: 0.5, mass: 0.7, fr: 3.4 }, snowball: { r: 0.62, mass: 0.5, roll: true, fr: 0.7, own: true }, cart: { r: 0.58, mass: 0.55, fr: 0.9, wheels: true },
};
export const isToy = t => t in KIND;
export function makeToy(p) {
  let k = KIND[p.type]; if (k.own) k = { ...k }; return { type: p.type, k, x: p.x, z: p.z, y: 0, px: p.x, pz: p.z, py: 0, h: p.h || 0, vx: 0, vz: 0, vy: 0, tip: 0, tipV: 0, dir: p.h || 0, wh: 0, roll: 0, r: k.r, moving: false, cool: 0, hits: 0 };
}
export function kickToy(o, nx, nz, sp, side) {
  const k = o.k, v = sp * (1.15 - k.mass * 0.45);
  o.vx += nx * v; o.vz += nz * v; o.vy = Math.max(o.vy, Math.min(k.own ? 2.2 : 6.5, sp * Math.max(0, 0.42 - k.mass * 0.22))); o.wh += side * Math.min(9, sp * 0.8); o.moving = true; o.hits++;
  if (k.tip && sp > 2.2) { if (Math.abs(o.tip) < 0.3) o.dir = Math.atan2(nz, nx); o.tipV += Math.min(11, sp * 0.85); }
}
export function stepToys(W, dt) {
  const { toys, hx, hz, solids } = W;
  for (let i = 0; i < toys.length; i++) {
    const o = toys[i], k = o.k; o.px = o.x; o.pz = o.z; o.py = o.y; if (o.cool > 0) o.cool -= dt;
    if (!o.moving) continue;
    o.vy -= 24 * dt; o.y += o.vy * dt; let ground = false;
    if (o.y <= 0) { o.y = 0; ground = true; if (o.vy < -2.2) { o.vy *= k.roll ? -0.62 : -0.34; if (o.tip < 0.2) o.wh *= 0.6; } else o.vy = 0; }
    if (ground) { const f = Math.exp(-(k.fr * (o.tip > 0.8 ? 0.6 : 1)) * dt); o.vx *= f; o.vz *= f; o.wh *= Math.exp(-3 * dt); const v = Math.hypot(o.vx, o.vz), stop = 0.9 * dt; if (v > stop) { o.vx -= o.vx / v * stop; o.vz -= o.vz / v * stop; } else o.vx = o.vz = 0; }
    o.x += o.vx * dt; o.z += o.vz * dt; o.h += o.wh * dt;
    const v = Math.hypot(o.vx, o.vz);
    if (k.roll) { o.roll = (o.roll + v / o.r * dt) % TAU; if (v > 0.3) o.dir = Math.atan2(o.vz, o.vx); }
    if (k.tip) {
      const g = o.tip > 0.62 ? 1 : -1; o.tipV += g * 22 * dt; o.tip += o.tipV * dt;
      if (o.tip >= k.lie) { o.tip = k.lie; o.tipV = o.tipV > 2 ? -o.tipV * 0.3 : 0; }
      if (o.tip <= 0) { o.tip = 0; o.tipV = o.tipV < -1.2 ? -o.tipV * 0.35 : 0; }
      if (o.tip > 1 && v > 0.4) o.dir += clamp(Math.sin(Math.atan2(o.vz, o.vx) - o.dir), -1, 1) * dt * 2;
    }
    const mx = hx - o.r - 0.1, mz = hz - o.r - 0.1;
    if (Math.abs(o.x) > mx) { o.x = Math.sign(o.x) * mx; o.vx *= -0.5; } if (Math.abs(o.z) > mz) { o.z = Math.sign(o.z) * mz; o.vz *= -0.5; }
    for (let j = 0; j < solids.length; j++) { const s = solids[j], dx = o.x - s.x, dz = o.z - s.z, R = o.r + s.r, d2 = dx * dx + dz * dz; if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, vn = o.vx * nx + o.vz * nz; o.x = s.x + nx * R; o.z = s.z + nz * R; if (vn < 0) { o.vx -= nx * vn * 1.5; o.vz -= nz * vn * 1.5; } } }
    for (let j = 0; j < toys.length; j++) if (j !== i) { const b = toys[j], dx = b.x - o.x, dz = b.z - o.z, R = o.r + b.r, d2 = dx * dx + dz * dz; if (d2 < R * R && d2 > 1e-6 && Math.abs(o.y - b.y) < 0.8) { const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, rel = (o.vx - b.vx) * nx + (o.vz - b.vz) * nz; o.x -= nx * (R - d) * 0.5; o.z -= nz * (R - d) * 0.5; b.x += nx * (R - d) * 0.5; b.z += nz * (R - d) * 0.5; if (rel > 0.6) { o.vx -= nx * rel * 0.6; o.vz -= nz * rel * 0.6; kickToy(b, nx, nz, rel * 0.7, 0); } } }
    if (ground && v < 0.02 && Math.abs(o.wh) < 0.05 && o.y === 0 && (o.tip === 0 || o.tip === k.lie) && Math.abs(o.tipV) < 0.5) { o.moving = false; o.vx = o.vz = o.wh = o.vy = o.tipV = 0; }
  }
}
// A bloom underneath makes toys hop, and fallen ones stand back up.
export function delightToy(o, power) { o.vy = Math.max(o.vy, 4 + power * 3); o.wh += (o.hits & 1 ? 1 : -1) * 4; if (o.tip > 0.6) o.tipV = -9.5; o.moving = true; }
