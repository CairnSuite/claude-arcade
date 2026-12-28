// Nod: a sleepy little ball. Reads the sim, decides how he feels, and hands the renderer a pose.
import { qmul, qslerp, qbasis } from './gl.js';

export const OUTFITS = ['plain', 'stripes', 'polka dots', 'moon and stars', 'tartan', 'strawberries', 'waves', 'bee', 'clouds', 'patchwork', 'snowflake', 'golden', 'first star', 'moonlight', 'milky way', 'lavender', 'fireflies', 'northern lights', 'night owl', 'full moon'].map((name) => ({ name }));   // the last eight are dream caps, earned by nights
const damp = (r, dt) => 1 - Math.exp(-r * dt), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Nod {
  constructor() {
    this.q = [0, 0, 0, 1]; this.eyes = 1; this.look = [0, 0]; this.mood = 'calm'; this.squash = 0; this.axis = [0, 1, 0]; this.outfit = 0; this.finger = null;
    this.smile = 0.3; this.squint = 0; this.blush = 0.5; this.sleep = 0; this.tuck = 0; this.x = 0; this.y = 0; this.z = 0;
    this._prev = [0, 0, 0, 1]; this._d = [0, 0, 0, 1]; this._t = [0, 0, 0, 1]; this._o = [0, 0, 0, 1];
    this.sv = 0; this.idle = 0; this.blinkAt = 2; this.blink = 0; this.time = 0; this.ouch = 0; this.joy = 0; this.fresh = true; this.wob = 0; this.sink = 1; this.cap = [0, 1, 0]; this.tip = [0, 1, 0]; this.tv = [0, 0, 0]; this.open = 1; this.lx = 0; this.ly = 0;
  }
  reset(sim) { this.fresh = true; this.idle = 0; this.sleep = 0; this.tuck = 0; this.squash = 0; this.sv = 0; this.ouch = 0; this.joy = 0; this.open = 0.05; this.blinkAt = this.time + 2.5; this.cap[0] = 0; this.cap[1] = 1; this.cap[2] = 0; this.snapTip = true; if (sim) { this.x = sim.ball.x; this.y = sim.ball.y; this.z = sim.ball.z; } }
  event(e) {
    const p = e.power ?? 0.5;
    switch (e.type) {
      case 'land': this.axis[0] = 0; this.axis[1] = 1; this.axis[2] = 0; this.sv += 3 + p * 9; if (p > 0.25) this.ouch = 0.16 + p * 0.25; break;
      case 'tok': this._hit = 5 + p * 8; this.ouch = 0.25 + p * 0.3; break;
      case 'boing': this._hit = 9; this.joy = Math.max(this.joy, 0.9); break;
      case 'splash': this.ouch = 0.8; break;
      case 'puff': this.joy = Math.max(this.joy, 1.1); break;
      case 'press': case 'release': this.idle = Math.min(this.idle, 3); break;
      case 'happy': this.joy = 2.2; this.sv += 6; this.axis[0] = 0; this.axis[1] = 1; this.axis[2] = 0; this.idle = 0; break;
      case 'home': this.joy = 1.6; this.idle = 0; break;
    }
  }
  _nightcap(b, R, fx, fz, go, dt) { // the cap keeps its seat while he rolls; its tail is a weight on a soft spring
    const q = this.q, vx = -0.2, vy = 0.84, vz = -0.42, tx = 2 * (q[1] * vz - q[2] * vy), ty = 2 * (q[2] * vx - q[0] * vz), tz = 2 * (q[0] * vy - q[1] * vx), a = this.cap, T = this.tip, V = this.tv, r = 0.3;
    let x = vx + q[3] * tx + q[1] * tz - q[2] * ty, y = vy + q[3] * ty + q[2] * tx - q[0] * tz, z = vz + q[3] * tz + q[0] * ty - q[1] * tx; const up = Math.max(go, y < -0.25 ? 1 : 0), sp = Math.hypot(b.vx, b.vz) + 0.001, lag = Math.min(0.5, sp * 0.09);
    x += (-b.vx / sp * lag + fx * 0.4 - x) * up; y += (0.88 - y) * up; z += (-b.vz / sp * lag + fz * 0.4 - z) * up;
    const k = this.snapTip ? 1 : damp(11, dt); a[0] += (x - a[0]) * k; a[1] += (y - a[1]) * k; a[2] += (z - a[2]) * k; let l = 1 / Math.hypot(a[0], a[1], a[2]); a[0] *= l; a[1] *= l; a[2] *= l;
    const gx = this.x + r * (a[0] * 1.24 - R[0] * 0.78), gy = this.y + r * (a[1] * 1.24 - 0.12), gz = this.z + r * (a[2] * 1.24 - R[2] * 0.78);
    if (this.snapTip || Math.hypot(T[0] - gx, T[1] - gy, T[2] - gz) > 2) { T[0] = gx; T[1] = gy; T[2] = gz; V[0] = V[1] = V[2] = 0; this.snapTip = false; }
    const h = Math.min(dt, 0.033) / 2; for (let i = 0; i < 2; i++) { V[0] += ((gx - T[0]) * 230 - V[0] * 9) * h; V[1] += ((gy - T[1]) * 230 - V[1] * 9 - 3) * h; V[2] += ((gz - T[2]) * 230 - V[2] * 9) * h; T[0] += V[0] * h; T[1] += V[1] * h; T[2] += V[2] * h; }
    let dx = T[0] - this.x, dy = T[1] - this.y, dz = T[2] - this.z; l = Math.hypot(dx, dy, dz) || 1; const m = clamp(l, r * 1.24, r * 2.05); if (m !== l) { const f = m / l; T[0] = this.x + dx * f; T[1] = this.y + dy * f; T[2] = this.z + dz * f; }
  }
  update(sim, cam, dt) {
    const b = sim.ball, q = this.q; this.time += dt; if (dt <= 0) return;
    const c = sim.course?.def?.cup, sp = b.speed ?? Math.hypot(b.vx, b.vy, b.vz), home = b.state === 'home' || b.state === 'sink';
    this.x = b.x; this.y = b.y; this.z = b.z;
    // follow the ball's own rotation, then right himself as he slows down
    const p = this._prev, d = this._d;
    if (this.fresh) { p[0] = b.q[0]; p[1] = b.q[1]; p[2] = b.q[2]; p[3] = b.q[3]; }
    this._o[0] = -p[0]; this._o[1] = -p[1]; this._o[2] = -p[2]; this._o[3] = p[3]; qmul(d, b.q, this._o); qmul(this._t, d, q); q[0] = this._t[0]; q[1] = this._t[1]; q[2] = this._t[2]; q[3] = this._t[3];
    p[0] = b.q[0]; p[1] = b.q[1]; p[2] = b.q[2]; p[3] = b.q[3];

    const moving = sp > 0.22 || b.state === 'air'; if (moving) this.idle = 0; else this.idle += dt;
    if (this.finger) this.idle = Math.min(this.idle, 2);
    const near = c && Math.abs(c[1]) < 16 ? Math.hypot(c[0] - b.x, c[1] - b.z) : 99;
    // where to look: the finger, else the cup when close, else now and then around the lawn
    const R = cam.right, yaw = cam.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let tx = 0, ty = 0, g = this.finger; if (!g && near < 2.6 && near > 0.5) g = this._cup ||= { x: 0, z: 0 }, g.x = c[0], g.z = c[1];
    if (g) { const dx = g.x - b.x, dz = g.z - b.z, l = Math.hypot(dx, dz) + 0.6; tx = (dx * R[0] + dz * R[2]) / l; ty = (dx * fx + dz * fz) / l; }
    else if (!home) { const k = Math.floor(this.time / 2.7), r = Math.sin(k * 91.7) * 0.5, s = Math.sin(k * 37.3) * 0.3; tx = r; ty = s; }
    const ld = damp(7, dt); this.lx += (tx - this.lx) * ld; this.ly += (ty - this.ly) * ld; this.look[0] = this.lx; this.look[1] = this.ly;

    const slow = clamp(1 - sp / 0.7, 0, 1), rate = b.state === 'air' ? 0 : home ? 5 : slow * slow * 4.2;
    if (rate > 0 || this.fresh) {
      const nod = this.sleep * 0.28 + 0.03 * Math.sin(this.time * 1.7), az = yaw + this.lx * 0.55, el = 0.78 + this.ly * 0.34 - nod * 0.6 + (home ? 0.32 : 0), roll = this.sleep * (home ? 0.16 : 0.3) + 0.05 * Math.sin(this.time * 0.9) * (1 - this.sleep);
      const ce = Math.cos(el), zx = Math.sin(az) * ce, zy = Math.sin(el), zz = Math.cos(az) * ce;       // face direction
      let xx = Math.cos(az), xy = 0, xz = -Math.sin(az), yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx; const cr = Math.cos(roll), sr = Math.sin(roll);
      const ax = xx * cr + yx * sr, ay = xy * cr + yy * sr, axz = xz * cr + yz * sr; yx = yx * cr - xx * sr; yy = yy * cr - xy * sr; yz = yz * cr - xz * sr;
      qbasis(this._t, ax, ay, axz, yx, yy, yz, zx, zy, zz); qslerp(q, q, this._t, this.fresh ? 1 : damp(rate, dt));
    }
    this.fresh = false; this.sink += ((b.grounded || b.state === 'rest' ? 1 : home || b.state === 'air' || b.state === 'wet' ? 0 : 1) - (this.sink ?? 1)) * damp(12, dt); // he sits a little way down in the grass

    // bed: he comes to rest with his head on the pillow
    if (home && c) { const y = sim.heightAt(c[0], c[1]) + 0.09, k = this.tuck; this.y = Math.max(b.y, y - 0.13) * (1 - k) + y * k; this.x = b.x + (c[0] + fx * 0.13 - b.x) * k; this.z = b.z + (c[1] + fz * 0.13 - b.z) * k; }
    this._nightcap(b, R, fx, fz, clamp(sp / 0.8, 0, 1), dt);

    // feelings
    this.ouch = Math.max(0, this.ouch - dt); this.joy = Math.max(0, this.joy - dt);
    const sleepy = home ? 1 : clamp((this.idle - 7) / 5, 0, 1); this.sleep += (sleepy - this.sleep) * damp(home ? 1.6 : sleepy > this.sleep ? 0.9 : 7, dt); this.tuck += ((home ? 1 : 0) - this.tuck) * damp(2.4, dt);
    const glad = this.joy > 0 || (near < 2.2 && near > 0.4 && !home);
    this.mood = this.ouch > 0 ? 'ouch' : home ? 'home' : this.sleep > 0.8 ? 'asleep' : glad ? 'delighted' : sp > 5 ? 'whee' : this.sleep > 0.25 ? 'drowsy' : 'calm';
    if (this.time > this.blinkAt) { this.blink = 1; this.blinkAt = this.time + 2.2 + Math.abs(Math.sin(this.time * 7.7)) * 3; if (Math.sin(this.time * 13) > 0.55) this.blinkAt = this.time + 0.28; }
    this.blink = Math.max(0, this.blink - dt * 7);
    const want = this.mood === 'whee' || glad ? 1.08 : 0.89 - this.sleep * 0.89; this.open += (want - this.open) * damp(this.sleep > 0.3 ? 3 : 8, dt); this.eyes = clamp(this.open * (1 - Math.sin(Math.min(1, this.blink) * Math.PI)), 0, 1.1);
    this.squint += ((this.ouch > 0 ? 1 : 0) - this.squint) * damp(26, dt);
    this.smile += ((this.ouch > 0 ? -0.5 : glad || home ? 1 : this.mood === 'whee' ? 0.8 : 0.35) - this.smile) * damp(9, dt);
    this.blush += ((glad || home ? 1 : 0.55) - this.blush) * damp(4, dt);

    // squash and stretch: one damped spring along one axis
    if (this._hit) { const l = Math.hypot(b.vx, b.vz) || 1; this.axis[0] = b.vx / l; this.axis[1] = 0; this.axis[2] = b.vz / l; this.sv += this._hit; this._hit = 0; }
    this.sv += (-this.squash * 420 - this.sv * 15) * dt; this.squash = clamp(this.squash + this.sv * dt, -0.3, 0.42);
    if (Math.abs(this.squash) < 0.02 && Math.abs(this.sv) < 0.4) {
      if (sp > 2.5) { const l = 1 / sp; this.axis[0] = b.vx * l; this.axis[1] = b.vy * l; this.axis[2] = b.vz * l; this.squash += (-clamp((sp - 2.5) * 0.012, 0, 0.1) - this.squash) * damp(8, dt); }
      else { this.axis[0] = 0; this.axis[1] = 1; this.axis[2] = 0; this.squash += (0.025 + 0.022 * Math.sin(this.time * (this.sleep > 0.5 ? 1.7 : 2.6)) - this.squash) * damp(5, dt); }
    }
  }
}
