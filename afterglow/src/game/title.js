import { clamp, clamp01, damp, easeInOut, lerp, smooth, spring, wrap } from '../sim/math.js';
import { Trail } from '../sim/trail.js';
import { cleanLoop } from '../sim/geom.js';
import { pose, mixPose, fit } from './camera.js';
import { LOGO } from '../art/logo.js';
// The word is laid out flat on the glass, then dropped onto the wet ground through the title camera, so it reads as clean script from
// there and stretches away like road paint from anywhere else. The garage lamp stands in the same lot, beyond the word.
export const GARAGE = { x: -17, z: -33 };
const RAD = Math.PI / 180;
// low camera, horizon in the upper third. u is half the word's width and v its centre, both in screen units (-1..1).
const WIDE = { fov: 44, pitch: 16, eye: 9, z: 38, u: 0.63, v: 0.1 }, TALL = { fov: 60, pitch: 22, eye: 12.5, z: 46, u: 0.86, v: 0.21 };
export function titleLot(base) {
  return { id: 'title', name: 'Afterglow', half: [36, 46], weather: { kind: 'rain', amount: 0.5, fog: 0.34, wind: [0.5, 0.1] }, pal: base.pal, heart: { type: base.heart.type, x: 0, z: -400, r: 0 }, props: [], decals: [], puddles: [{ x: GARAGE.x + 0.6, z: GARAGE.z + 0.9, r: 4.4 }, { x: 13, z: 13, r: 4 }, { x: -13, z: 18, r: 3.6 }, { x: 5, z: -21, r: 5 }, { x: 22, z: -12, r: 4.5 }, { x: 0, z: 25, r: 3 }], cat: base.cat, spawn: { x: 0, z: 0, h: 0 }, brooms: 0, motes: 0, skyline: base.skyline || 'town' };
}
export class Title {
  constructor(game) {
    this.g = game; const P = this.path = LOGO.path; this.n = P.length; for (const k of ['X', 'Z', 'L', 'W']) this[k] = new Float32Array(this.n);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    this.box = { mx: (x0 + x1) / 2, mz: (z0 + z1) / 2, w: x1 - x0 }; this.loops = (LOGO.loops || []).filter(l => l[0] >= 0 && l[1] > l[0]).map(([a, b]) => ({ a, b, done: false })).sort((p, q) => p.b - q.b);
    this.car = { x: 0, z: 0, px: 0, pz: 0, y: 0, py: 0, h: 0, ph: 0, roll: 0, proll: 0, pitch: 0, ppitch: 0, vx: 0, vz: 0, speed: 0, spin: 0, steer: 0, brake: 0, drift: 0 };
    this.cam = { x: 0, vx: 0, z: 0, vz: 0 }; this.A = pose(); this.B = pose(); this.lift = 0; this.reset(game.rig.aspect || 1.6);
  }
  // Glass to ground: where the view ray through screen point (u, v) meets y = 0.
  ground(u, v, o) { const c = this.view, t = Math.tan(c.fov * RAD / 2), p = c.pitch * RAD, fy = -Math.sin(p) + Math.cos(p) * v * t, fz = -Math.cos(p) - Math.sin(p) * v * t, k = c.eye / Math.max(0.02, -fy); o[0] = u * t * this.asp * k; o[1] = c.z + fz * k; return o; }
  glass(x, z, o) { const c = this.view, t = Math.tan(c.fov * RAD / 2), p = c.pitch * RAD, dz = z - c.z, d = c.eye * Math.sin(p) - dz * Math.cos(p); o[0] = x / (d * t * this.asp); o[1] = (-c.eye * Math.cos(p) - dz * Math.sin(p)) / (d * t); return o; }
  reset(aspect) {
    this.asp = aspect; const q = smooth(0.7, 1.25, aspect), v = this.view = {}; for (const k in WIDE) v[k] = lerp(TALL[k], WIDE[k], q);
    const b = this.box, k = v.u * 2 / b.w, o = [0, 0], P = this.path, n = this.n; let s = 0, world = 0;
    for (let i = 0; i < n; i++) { this.ground((P[i].x - b.mx) * k, v.v - (P[i].z - b.mz) * k * aspect, o); this.X[i] = o[0]; this.Z[i] = o[1]; if (i) { s += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); world += Math.hypot(this.X[i] - this.X[i - 1], this.Z[i] - this.Z[i - 1]); } this.L[i] = s; }
    // Ribbon width per point, so the stroke keeps an even weight on the glass whichever way it runs.
    const want = (LOGO.weight || 0.15) * 0.5 * k, e = [0, 0], f = [0, 0], raw = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), c = Math.min(n - 1, i + 2), dx = this.X[c] - this.X[a], dz = this.Z[c] - this.Z[a], l = Math.hypot(dx, dz) || 1, m = 0.05; this.glass(this.X[i], this.Z[i], o); this.glass(this.X[i] - dz / l * m, this.Z[i] + dx / l * m, e); this.glass(this.X[i] + dx / l * m, this.Z[i] + dz / l * m, f); const tx = f[0] - o[0], ty = (f[1] - o[1]) / aspect, nx = e[0] - o[0], ny = (e[1] - o[1]) / aspect, tl = Math.hypot(tx, ty) || 1; raw[i] = clamp(want / (Math.abs(nx * ty - ny * tx) / tl / m + 1e-5), 0.12, 1.5); }
    for (let i = 0; i < n; i++) { let w = 0, c = 0; for (let j = Math.max(0, i - 9); j <= Math.min(n - 1, i + 9); j++) { w += raw[j]; c++; } this.W[i] = w / c; }
    this.total = s; this.trail = new Trail(1000, Math.max(0.1, world / 950)); this.trail.len = 1e9;
    this.s = 0; this.i = 0; this.v = 0; this.t = 0; this.done = false; this.after = 0; this.rush = 1; this.lift = 0; for (const l of this.loops) l.done = false;
    const c = this.car; c.x = c.px = this.X[0]; c.z = c.pz = this.Z[0]; c.h = c.ph = Math.atan2(this.Z[4] - this.Z[0], this.X[4] - this.X[0]); c.roll = c.proll = c.steer = c.speed = c.brake = 0; this.cam.x = c.x; this.cam.z = c.z; this.cam.vx = this.cam.vz = 0; this.show = 0;
  }
  hurry() { if (!this.done) this.rush = 14; }
  step(dt) {
    this.t += dt; const c = this.car, G = this.g; c.px = c.x; c.pz = c.z; c.ph = c.h; c.proll = c.roll;
    if (!this.done) {
      const want = this.total / 5 * (0.5 + 0.7 * smooth(0, 1.4, this.t)) * this.rush; this.v += (want - this.v) * damp(5, dt); let left = this.v * dt; const X = this.X, Z = this.Z, n = this.n, d0 = this.total / 2600; c.speed = 0;
      while (left > 0 && this.s < this.total) {
        const d = Math.min(d0, left); left -= d; this.s = Math.min(this.total, this.s + d); while (this.i < n - 2 && this.L[this.i + 1] < this.s) this.i++; const i = this.i, u = clamp01((this.s - this.L[i]) / Math.max(1e-6, this.L[i + 1] - this.L[i])), k = clamp01(this.s / this.total);
        c.x = lerp(X[i], X[i + 1], u); c.z = lerp(Z[i], Z[i + 1], u); c.h += wrap(Math.atan2(Z[Math.min(n - 1, i + 4)] - Z[Math.max(0, i - 3)], X[Math.min(n - 1, i + 4)] - X[Math.max(0, i - 3)]) - c.h) * 0.3; this.trail.emit(c.x, c.z, this.W[i], 0.16 + 0.72 * k, G.clock + this.s * 1e-4);
        for (const l of this.loops) if (!l.done && i >= l.b) { l.done = true; this.bloom(l, k); }
      }
      c.speed = Math.min(20, Math.hypot(c.x - c.px, c.z - c.pz) / dt); if (this.s >= this.total - 1e-4) { this.done = true; c.speed = 9; }
    } else { this.after += dt; c.speed = Math.max(0, c.speed - dt * 7); c.x += Math.cos(c.h) * c.speed * dt; c.z += Math.sin(c.h) * c.speed * dt; c.brake = c.speed > 0.2 ? 1 : 0; }
    const w = wrap(c.h - c.ph) / dt; c.steer += (clamp(w * 0.2, -1, 1) - c.steer) * damp(9, dt); c.roll += (clamp(-w * 0.02, -0.18, 0.18) - c.roll) * damp(9, dt); c.vx = Math.cos(c.h) * c.speed; c.vz = Math.sin(c.h) * c.speed; c.spin += c.speed * dt / 0.3; this.show = this.done ? 1 : clamp01(this.s / this.total);
  }
  bloom(l, k) {
    const raw = []; for (let i = l.a; i <= l.b; i++) raw.push(this.X[i], this.Z[i]); const L = cleanLoop(raw); if (!L) return; const G = this.g, m = L.poly.length / 2;
    G.r.addBloom({ poly: L.poly, heats: new Float32Array(m).fill(0.16 + 0.72 * k), cx: L.cx, cz: L.cz, area: L.area, radius: L.radius, heat: 0.16 + 0.72 * k, seed: l.a * 0.37 + 1, species: G.carDef.species, ox: this.X[l.b], oz: this.Z[l.b], gold: false, power: 0.45 });
    if (this.rush < 2) G.after(G.POP, () => G.A.play('bloom', { power: 0.3, pan: clamp(L.cx / 24, -1, 1) }));
  }
  // Opens behind the bumper, falls back to the camera the word was drawn for, then breathes.
  pose(rig, dt, o) {
    const c = this.car, v = this.view, A = this.A, B = this.B, D = 26, p = v.pitch * RAD, u = this.rush > 1 || this.done ? 1 : easeInOut(clamp01((this.t - 0.5) / 2.3)); this.u = Math.max(u, (this.u || 0) * (this.t > 0.1 ? 1 : 0)); spring(this.cam, 'x', 'vx', c.x, 6, dt); spring(this.cam, 'z', 'vz', c.z, 6, dt);
    A.x = this.cam.x + 1.2; A.z = this.cam.z; A.y = 0.9; A.pitch = 9; A.yaw = -0.5; A.dist = 11; A.fov = 42; const s = Math.sin(this.after * 0.17) * smooth(0, 3, this.after);
    B.x = s * 0.5; B.y = v.eye - Math.sin(p) * D; B.z = v.z - Math.cos(p) * D; B.pitch = v.pitch; B.yaw = s * -0.004; B.dist = D; B.fov = v.fov; mixPose(A, B, this.u, o);
    if (this.lift > 0) { const q = easeInOut(clamp01(this.lift)); o.pitch = lerp(o.pitch, 48, q); o.y = lerp(o.y, 0, q); o.dist *= 1 + q * 0.5; } return o; // the crane starts to rise as the picture dips to black
  }
  garagePose(rig, t, o) { const a = rig.aspect, port = a < 1; o.x = GARAGE.x; o.y = 0.75; o.z = GARAGE.z; o.pitch = 13; o.yaw = 0.3 + Math.sin(t * 0.16) * 0.05; o.fov = 32; o.dist = fit(port ? 4.6 : 9.4, port ? 8 : 5.6, 32, a); o.roll = 0; o.sy = port ? -0.12 : -0.14; return o; }
}
