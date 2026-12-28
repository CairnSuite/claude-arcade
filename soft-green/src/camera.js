// The camera: a slow, friendly eye over the lawn. Portrait looks down -z; wide screens turn a quarter so the hole runs left to right.
import { perspective, mul, mat4 } from './gl.js';
import { clamp, mix } from './world.js';

const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10), D = Math.PI / 180;
const P = { x: 0, y: 1, z: 2, dist: 3, pitch: 4, yaw: 5, fov: 6 };
const pose = () => new Float64Array(7);

export class Camera {
  constructor() {
    this.view = mat4(); this.proj = mat4(); this.vp = mat4();
    this.eye = new Float32Array(3); this.right = new Float32Array(3); this.up = new Float32Array(3); this.fwd = new Float32Array(3);
    this.cur = pose(); this.from = pose(); this.to = pose(); this.fit = pose(); this.tmp = pose();
    this.name = 'play'; this.t = 1; this.dur = 1; this.hold = 0; this.time = 0; this.trauma = 0; this.leanX = 0; this.leanZ = 0;
    this.vw = 390; this.vh = 844; this.key = ''; this.points = []; this.titlePoints = []; this.sharp = new Float32Array([0, 1]); // top and bottom of the sharp band, 0..1 down the screen
    this.course = null; this.sim = null; this.still = false; this._pick = { x: 0, z: 0 }; this._ball = { x: 0, y: 0, z: 0 };
    this.cur[P.dist] = 40; this.cur[P.pitch] = 60 * D; this.cur[P.fov] = 30 * D;
  }
  setCourse(course, sim) {
    this.course = course; this.sim = sim || null; this.key = ''; this.points.length = 0; this.leanX = this.leanZ = 0;
    const y = (x, z) => (sim ? sim.heightAt(x, z) : 0);
    for (const p of course.def.paths) for (const [x, z, r] of p) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, X = x + Math.cos(a) * (r + 0.3), Z = z + Math.sin(a) * (r + 0.3); this.points.push(X, clamp(y(X, Z), -0.4, 0.9), Z); }
  }
  /** 'wake' | 'play' | 'home' | 'title' */
  shot(name, ball) {
    if (ball) { this._ball.x = ball.x; this._ball.y = ball.y; this._ball.z = ball.z; }
    if (name === 'play' && this.name === 'wake' && this.t < 1) return;   // already on the way
    const first = this.key === '' || this.name === 'title' || name === 'title';
    this.from.set(this.cur); this.name = name; this.t = 0; this.hold = 0;
    this.dur = name === 'wake' ? 1.7 : name === 'home' ? 1.5 : name === 'title' ? 0.001 : first ? 0.001 : 1.1;
    if (name === 'wake') { this.hold = 0.22; this.key = ''; this.snap = true; }
  }
  shake(p = 0.2) { if (this.calm) return; this.trauma = Math.min(0.6, this.trauma + p); }

  _solve(o, pts, insets, pitch, fov) { // find the pose whose view of pts exactly fills the free part of the screen
    const { vw, vh } = this; let x = 0, z = 0, dist = 40; const yaw = vw > vh ? Math.PI / 2 : 0;
    const pad = this.name === 'title' ? vw * 0.065 : 0, L = (insets?.left || 0) + pad, R = vw - (insets?.right || 0) - pad, T = insets?.top || 0, B = vh - (insets?.bottom || 0);
    o[P.pitch] = pitch; o[P.yaw] = yaw; o[P.fov] = fov; o[P.y] = 0;
    for (let it = 0; it < 14; it++) {
      o[P.x] = x; o[P.z] = z; o[P.dist] = dist; this._matrices(o);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < pts.length; i += 3) { const q = this.project(pts[i], pts[i + 1], pts[i + 2]); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const k = 2 * dist * Math.tan(fov / 2) / vh, dx = ((x0 + x1) / 2 - (L + R) / 2) * k, dy = ((y0 + y1) / 2 - (T + B) / 2) * k / Math.sin(pitch);
      x += this.right[0] * dx + Math.sin(yaw) * dy; z += this.right[2] * dx + Math.cos(yaw) * dy;
      dist *= mix(1, Math.max((x1 - x0) / (R - L), (y1 - y0) / (B - T)), 0.9); dist = clamp(dist, 8, 140);
    }
    o[P.x] = x; o[P.z] = z; o[P.dist] = dist; return o;
  }
  _target(o, ball) {
    o.set(this.fit);
    const wide = this.vw > this.vh;
    if (this.name === 'home') {
      const c = this.course.def.cup, far = (wide ? 2.2 : 2.65) / Math.tan(o[P.fov] / 2), yw = o[P.yaw], aside = wide ? clamp((336 / this.vw - 0.25) * 9, 0, 1.4) : 0;   // on a sideways phone the card takes the right of the screen
      o[P.x] = c[0] + Math.sin(yw) * (wide ? 0.25 : 0.62) + Math.cos(yw) * aside; o[P.z] = c[1] + Math.cos(yw) * (wide ? 0.25 : 0.62) - Math.sin(yw) * aside; o[P.y] = (this.sim ? this.sim.heightAt(c[0] + 0.8, c[1]) : 0) + 0.25; o[P.dist] = far; o[P.pitch] = 47 * D; o[P.yaw] += 0.05 * Math.sin(this.time * 0.2);
    } else if (this.name === 'title') {
      const t = this.time; o[P.dist] *= 0.97 + 0.02 * Math.sin(t * 0.13); o[P.yaw] += 0.035 * Math.sin(t * 0.11); o[P.pitch] += 0.02 * Math.sin(t * 0.09 + 1); o[P.x] += 0.12 * Math.sin(t * 0.17); o[P.z] += 0.12 * Math.cos(t * 0.14);
    } else { o[P.x] += this.leanX; o[P.z] += this.leanZ; }
    return o;
  }
  _close(o, b) { o.set(this.fit); o[P.x] = b.x; o[P.y] = b.y; o[P.z] = b.z; o[P.dist] = (this.vw > this.vh ? 1.9 : 2.5) / Math.tan(o[P.fov] / 2); o[P.pitch] = 44 * D; o[P.yaw] += 0.16; }

  update(dt, ball, aspect, insets) {
    const w = globalThis.innerWidth || 390, h = globalThis.innerHeight || 844;
    this.vw = w; this.vh = aspect ? w / aspect : h; this.time += dt; const b = ball || this._ball;
    const wide = this.vw > this.vh, fov = wide ? 2 * Math.atan(Math.tan(19 * D) / Math.min(this.vw / this.vh, 1.9)) : 32 * D;
    const wb = this.name === 'title' ? this.course?.wordBox : null;
    const key = `${this.vw | 0},${this.vh | 0},${insets?.top | 0},${insets?.right | 0},${insets?.bottom | 0},${insets?.left | 0},${this.name === 'title'},${wb ? wb.length : 0}`;
    if (key !== this.key && this.course) {
      this.key = key; let pts = this.points;
      if (wb && wb.length) { pts = this.titlePoints; pts.length = 0; for (const v of wb) pts.push(v); if (Math.abs(b.x) < 20) pts.push(b.x - 0.5, 0, b.z + 0.5, b.x + 0.5, 0, b.z + 0.5); }
      this._solve(this.fit, pts, insets, 60 * D, fov);
      if (this.snap) { this._close(this.from, b); this.snap = false; }
      else if (this.t >= 1) { this.cur.set(this.fit); }
    }
    const lx = clamp((b.x - this.fit[P.x]) * 0.05, -0.35, 0.35), lz = clamp((b.z - this.fit[P.z]) * 0.05, -0.45, 0.45), k = 1 - Math.exp(-dt * 1.4);
    this.leanX += (lx - this.leanX) * k; this.leanZ += (lz - this.leanZ) * k;
    if (this.hold > 0) { this.hold -= dt; this.cur.set(this.from); }
    else {
      this.t = Math.min(1, this.t + dt / this.dur); this._target(this.to, b);
      const e = ease(this.t), c = this.cur, a = this.from, o = this.to;
      for (let i = 0; i < 7; i++) c[i] = i === P.dist ? Math.exp(mix(Math.log(Math.max(1, a[i])), Math.log(o[i]), e)) : mix(a[i], o[i], e);
    }
    const c = this.tmp; c.set(this.cur);
    if (!this.still) { const s = this.time; c[P.yaw] += 0.0045 * Math.sin(s * 0.31) + 0.002 * Math.sin(s * 0.73 + 2); c[P.pitch] += 0.004 * Math.sin(s * 0.27 + 1.3); }
    if (this.trauma > 0) { const q = this.trauma * this.trauma, s = this.time * 34, m = c[P.dist]; c[P.x] += q * m * 0.012 * Math.sin(s); c[P.z] += q * m * 0.012 * Math.sin(s * 1.31 + 1); c[P.yaw] += q * 0.02 * Math.sin(s * 0.83 + 4); this.trauma = Math.max(0, this.trauma - dt * 1.1); }
    this._matrices(c);
    // what must stay sharp under the tilt-shift
    let y0, y1; const f = this.fit;
    if (this.name === 'home' || (this.name === 'wake' && this.t < 0.02)) { y0 = 0.3; y1 = 0.72; }
    else { const L = this.name === 'title' && this.titlePoints.length ? this.titlePoints : this.points; y0 = 1; y1 = 0; for (let i = 0; i < L.length; i += 3) { const q = this.project(L[i], L[i + 1], L[i + 2])[1] / this.vh; if (q < y0) y0 = q; if (q > y1) y1 = q; } y0 = clamp(y0, 0.04, 0.4); y1 = clamp(y1, 0.6, 0.97); if (this.name === 'title') { y0 = Math.min(y0, 0.08); y1 = Math.max(y1, 0.86); } }
    const s = 1 - Math.exp(-dt * 5); this.sharp[0] += (y0 - this.sharp[0]) * s; this.sharp[1] += (y1 - this.sharp[1]) * s;
  }

  _matrices(c) {
    const sp = Math.sin(c[P.pitch]), cp = Math.cos(c[P.pitch]), sy = Math.sin(c[P.yaw]), cy = Math.cos(c[P.yaw]), d = c[P.dist], R = this.right, U = this.up, F = this.fwd, E = this.eye, V = this.view;
    R[0] = cy; R[1] = 0; R[2] = -sy; F[0] = -sy * cp; F[1] = -sp; F[2] = -cy * cp; U[0] = -sy * sp; U[1] = cp; U[2] = -cy * sp;
    E[0] = c[P.x] - F[0] * d; E[1] = c[P.y] - F[1] * d; E[2] = c[P.z] - F[2] * d;
    for (let i = 0; i < 3; i++) { V[i * 4] = R[i]; V[i * 4 + 1] = U[i]; V[i * 4 + 2] = -F[i]; V[i * 4 + 3] = 0; }
    V[12] = -(R[0] * E[0] + R[1] * E[1] + R[2] * E[2]); V[13] = -(U[0] * E[0] + U[1] * E[1] + U[2] * E[2]); V[14] = F[0] * E[0] + F[1] * E[1] + F[2] * E[2]; V[15] = 1;
    this.fov = c[P.fov]; this.dist = d; this.yaw = c[P.yaw]; this.pitch = c[P.pitch];
    perspective(this.proj, this.fov, this.vw / this.vh, Math.max(0.5, d * 0.12), d * 3 + 60); mul(this.vp, this.proj, V);
  }
  /** World point to css pixels. The returned array is reused. */
  project(x, y, z) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1e-6, o = (this._px ||= [0, 0]);
    o[0] = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.vw; o[1] = (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.vh; return o;
  }
  /** Css pixels to the point on the deformed lawn under them. The returned object is reused. */
  pick(px, py, sim) {
    const t = Math.tan(this.fov / 2), nx = (px / this.vw * 2 - 1) * t * this.vw / this.vh, ny = (1 - py / this.vh * 2) * t, R = this.right, U = this.up, F = this.fwd, E = this.eye;
    const dx = F[0] + R[0] * nx + U[0] * ny, dy = F[1] + R[1] * nx + U[1] * ny, dz = F[2] + R[2] * nx + U[2] * ny;
    if (dy > -0.02) return null;
    const lift = 0.08, H = (s) => E[1] + dy * s - (sim ? sim.heightAt(E[0] + dx * s, E[2] + dz * s) : 0) - lift;
    let a = Math.max(0, (E[1] - 3.2) / -dy), b = (E[1] + 2.5) / -dy; const n = 36, st = (b - a) / n; let s = a;
    for (let i = 0; i < n; i++) { s = a + st; if (H(s) < 0) { b = s; break; } a = s; }
    for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (H(m) < 0) b = m; else a = m; }
    this._pick.x = E[0] + dx * b; this._pick.z = E[2] + dz * b; return this._pick;
  }
}
