import { T } from './tune.js';
import { cross, distSeg, cleanLoop, signedArea } from './geom.js';
import { clamp01 } from './math.js';
export const TRAIL_MAX = 320;
const F = ['x', 'z', 'w', 'heat', 'a', 'birth', 's'];
// Light trail, oldest first. Points sit T.trailStep apart; the newest point rides on the car's tail.
export class Trail {
  constructor(max = TRAIL_MAX, step = T.trailStep) {
    this.max = max; this.step = step; this.len = T.trailLen; this.easy = 0; // easy 0..1: extra forgiveness for first loops
    for (const k of F) this[k] = new (k === 's' || k === 'birth' ? Float64Array : Float32Array)(max);
    this.hx = this.hz = NaN; this.clear();
  }
  clear() { this.n = 0; this.cand = -1; this.candD = 9; }
  drop(k) { if (k <= 0) return; if (k >= this.n) { this.clear(); return; } for (const f of F) this[f].copyWithin(0, k, this.n); this.n -= k; if (this.cand >= 0) { this.cand -= k; if (this.cand < 0) { this.cand = -1; this.candD = 9; } } }
  put(i, x, z, w, heat, t) { this.x[i] = x; this.z[i] = z; this.w[i] = w; this.heat[i] = heat; this.birth[i] = t; }
  // Called every step with the tail position. Lays points, trims old length, fades the old end.
  emit(x, z, w, heat, t) {
    if (this.n < 2) { for (let k = this.n; k < 2; k++) { this.put(k, x, z, w, heat, t); this.s[k] = 0; this.a[k] = 1; } this.n = 2; return; }
    let n = this.n; const l = n - 2, d = Math.hypot(x - this.x[l], z - this.z[l]);
    this.put(n - 1, x, z, w, heat, t); this.s[n - 1] = this.s[l] + d;
    if (d >= this.step) { if (n >= this.max) { this.drop(1); n = this.n; } this.put(n, x, z, w, heat, t); this.s[n] = this.s[n - 1]; this.n = n + 1; }
    const end = this.s[this.n - 1]; let k = 0; while (k < this.n - 2 && end - this.s[k] > this.len) k++; if (k) this.drop(k);
    for (let i = 0; i < this.n; i++) this.a[i] = 1;
    const s0 = this.s[0], full = clamp01((end - s0 - this.len * 0.7) / (this.len * 0.3)); // fade only bites once the tail is long
    if (full > 0) for (let i = 0; i < this.n; i++) { const f = (this.s[i] - s0) / T.trailFade; if (f >= 1) break; this.a[i] = 1 - full * (1 - clamp01(f)); }
  }
  loopFrom(i, u, hx, hz) { // points i+1..end, then the head
    const p = [this.x[i] + (this.x[i + 1] - this.x[i]) * u, this.z[i] + (this.z[i + 1] - this.z[i]) * u];
    for (let k = i + 1; k < this.n; k++) p.push(this.x[k], this.z[k]);
    p.push(hx, hz); return p;
  }
  // Head = car centre. Returns a cleaned loop or null.
  check(hx, hz, dirx, dirz, speed) {
    const px = this.hx, pz = this.hz; this.hx = hx; this.hz = hz;
    if (this.n < 8 || px !== px) return null;
    const m = this.n - 1, tx = this.x[m], tz = this.z[m], end = this.s[m] + Math.hypot(hx - tx, hz - tz), lim = end - T.minArc;
    if (this.s[0] > lim) return null;
    const touch = T.touch + T.easyTouch * this.easy, pad = touch + 0.1;
    const x0 = Math.min(hx, tx) - pad, x1 = Math.max(hx, tx) + pad, z0 = Math.min(hz, tz) - pad, z1 = Math.max(hz, tz) + pad;
    let best = 9, bi = -1;
    for (let i = this.n - 3; i >= 0; i--) {
      if (this.s[i + 1] > lim) continue;
      const ax = this.x[i], az = this.z[i], bx = this.x[i + 1], bz = this.z[i + 1];
      if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (az < z0 && bz < z0) || (az > z1 && bz > z1)) continue;
      const t = cross(ax, az, bx, bz, tx, tz, hx, hz);
      if (t >= 0) { const L = this.accept(this.loopFrom(i, t, hx, hz), 0.05, 'cross', i, ax + (bx - ax) * t, az + (bz - az) * t); if (L) return L; }
      const d = distSeg(hx, hz, ax, az, bx, bz); if (d < best) { best = d; bi = i; }
    }
    // Near touch: wait for the closest moment, so a true crossing always wins.
    if (best < touch && best <= this.candD) { this.candD = best; this.cand = bi; }
    else if (this.cand >= 0 && (best >= touch || best > this.candD + 0.04)) {
      const i = this.cand; this.cand = -1; this.candD = 9;
      if (i < this.n - 2) { const L = this.accept(this.loopFrom(i, 0.5, hx, hz), 0.22, 'near', i, this.x[i], this.z[i]); if (L) return L; }
    }
    // Aimed at the end of the tail across a short gap.
    if (speed > 3 && end - this.s[0] > 14 - 3 * this.easy) {
      const gx = this.x[0] - hx, gz = this.z[0] - hz, g = Math.hypot(gx, gz);
      if (g < T.gap + T.easyGap * this.easy && g > 0.01 && (gx * dirx + gz * dirz) / g > T.aim - 0.25 * Math.min(1.6, this.easy)) return this.accept(this.loopFrom(0, 0, hx, hz), 0.4 - 0.12 * Math.min(1.6, this.easy), 'gap', 0, this.x[0], this.z[0]);
    }
    return null;
  }
  accept(raw, minCirc, how, from, ox, oz) {
    if (Math.abs(signedArea(raw)) < T.minArea * 0.6) return null;
    const L = cleanLoop(raw); if (!L || L.area < T.minArea - 2 * Math.min(1, this.easy) || L.circ < minCirc) return null;
    // Every outline point remembers how hot the line was where it was drawn.
    const m = L.poly.length / 2, hs = L.heats = new Float32Array(m); let h = 0;
    for (let k = 0; k < m; k++) { const x = L.poly[k * 2], z = L.poly[k * 2 + 1]; let b = 1e9, bi = from; for (let i = from; i < this.n; i++) { const dx = this.x[i] - x, dz = this.z[i] - z, d = dx * dx + dz * dz; if (d < b) { b = d; bi = i; } } hs[k] = this.heat[bi]; }
    for (let k = 0; k < m; k++) h += hs[k] = (hs[k] + (hs[(k + 1) % m] + hs[(k + m - 1) % m]) * 0.5) / 2;
    L.heat = h / m; L.how = how; L.ox = ox; L.oz = oz; return L;
  }
}
