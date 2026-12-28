import { clamp, clamp01, damp, lerp, smooth, wrap, TAU } from './math.js';
import { T } from './tune.js';
import { inside } from './geom.js';

export const MOTE_MAX = 96;
// Fireflies in small flocks. state: 0 free, 1 gathered (spiralling into the bloom), 2 away.
export class Motes {
  constructor(count, W) {
    this.W = W; this.n = Math.min(MOTE_MAX, count | 0);
    for (const k of ['x', 'y', 'z', 'vx', 'vz', 'glow', 'hue', 'ph', 't', 'cx', 'cz', 'a0', 'r0']) this[k] = new Float32Array(MOTE_MAX);
    this.st = new Uint8Array(MOTE_MAX); this.fl = new Uint8Array(MOTE_MAX); this.ord = new Uint8Array(MOTE_MAX); this.tot = new Uint8Array(MOTE_MAX);
    const R = W.rand; this.flocks = []; let left = this.n, i = 0;
    while (left > 0) {
      let k = Math.min(left, 3 + Math.floor(R() * 4)); if (left - k < 3 && left > k) k = Math.min(left, 7);
      const p = W.freeSpot(3.5, 9), f = { x: p.x, z: p.z, tx: p.x, tz: p.z, t: 2 + R() * 5, n: k, ph: R() * TAU }; this.flocks.push(f);
      for (let j = 0; j < k; j++, i++) { this.fl[i] = this.flocks.length - 1; this.spawn(i, f, true); }
      left -= k;
    }
  }
  spawn(i, f, first) {
    const R = this.W.rand, a = R() * TAU, r = 0.6 + R() * 1.8; this.x[i] = f.x + Math.cos(a) * r; this.z[i] = f.z + Math.sin(a) * r; this.y[i] = 0.7 + R() * 0.9; this.vx[i] = this.vz[i] = 0;
    this.ph[i] = R() * TAU; this.hue[i] = R(); this.st[i] = 0; this.glow[i] = first ? 0.6 : 0; this.t[i] = 0;
  }
  step(dt, t) {
    const W = this.W, R = W.rand, car = W.car;
    for (const f of this.flocks) {
      f.t -= dt; if (f.t <= 0) {
        f.t = 5 + R() * 7; let lamp = null, bd = 18; // drift toward a lit lamp when one is near
        for (const s of W.sleepers) if (s.wake > 0.8 && s.cosy) { const d = Math.hypot(s.x - f.x, s.z - f.z) + R() * 8; if (d < bd) { bd = d; lamp = s; } }
        if (lamp) { const a = R() * TAU; f.tx = lamp.x + Math.cos(a) * 1.6; f.tz = lamp.z + Math.sin(a) * 1.6; }
        else { const a = R() * TAU, r = 4 + R() * 7; f.tx = clamp(f.x + Math.cos(a) * r, -W.hx + 5, W.hx - 5); f.tz = clamp(f.z + Math.sin(a) * r, -W.hz + 5, W.hz - 5); }
      }
      const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz) || 1, v = Math.min(1.1, d * 0.4); f.x += dx / d * v * dt; f.z += dz / d * v * dt;
      const cx = f.x - car.x, cz = f.z - car.z, cd = Math.hypot(cx, cz); // the whole flock leans away from a car on top of it
      if (cd < 3 && cd > 0.01) { f.x += cx / cd * (3 - cd) * 1.1 * dt; f.z += cz / cd * (3 - cd) * 1.1 * dt; }
      f.x = clamp(f.x, -W.hx + 3.5, W.hx - 3.5); f.z = clamp(f.z, -W.hz + 3.5, W.hz - 3.5);
    }
    for (let i = 0; i < this.n; i++) {
      const st = this.st[i], f = this.flocks[this.fl[i]];
      if (st === 0) {
        const w = this.ph[i] + t * (0.5 + this.hue[i] * 0.5), gx = f.x + Math.cos(w) * (0.7 + this.hue[i]) + Math.sin(t * 0.7 + this.ph[i] * 3) * 0.5, gz = f.z + Math.sin(w * 1.13) * (0.7 + this.hue[i]);
        let ax = (gx - this.x[i]) * 2.2, az = (gz - this.z[i]) * 2.2; const dx = this.x[i] - car.x, dz = this.z[i] - car.z, d = Math.hypot(dx, dz);
        if (d < 3.2 && d > 0.01) { const k = (1 - d / 3.2) * (10 + Math.min(car.speed, 14) * 1.2); ax += dx / d * k; az += dz / d * k; }
        this.vx[i] += (ax - this.vx[i] * 2.4) * dt; this.vz[i] += (az - this.vz[i] * 2.4) * dt; this.x[i] += this.vx[i] * dt; this.z[i] += this.vz[i] * dt;
        this.x[i] = clamp(this.x[i], -W.hx + 1, W.hx - 1); this.z[i] = clamp(this.z[i], -W.hz + 1, W.hz - 1);
        this.y[i] += (1.05 + Math.sin(t * 0.9 + this.ph[i]) * 0.4 + (d < 3 ? 0.7 : 0) - this.y[i]) * damp(2.4, dt);
        const blink = 0.55 + 0.45 * Math.sin(t * (1.1 + this.hue[i] * 0.8) + this.ph[i] * 2); this.glow[i] += ((0.35 + 0.75 * blink) - this.glow[i]) * damp(3, dt);
      } else if (st === 1) {
        this.t[i] += dt; const D = 0.62, u = this.t[i] / D; if (u < 0) { this.glow[i] += (1.6 - this.glow[i]) * damp(8, dt); this.y[i] += dt * 0.8; continue; }
        if (u >= 1) {
          this.st[i] = 2; this.t[i] = 7 + R() * 6; this.glow[i] = 0; this.vx[i] = this.vz[i] = 0;
          W.emit({ type: 'catch', n: this.ord[i] + 1, of: this.tot[i], x: this.cx[i], y: 2.6, z: this.cz[i] }); continue;
        }
        const e = u * u * (3 - 2 * u), a = this.a0[i] + e * 4.6 * W.lastWind, r = this.r0[i] * (1 - e); this.x[i] = this.cx[i] + Math.cos(a) * r; this.z[i] = this.cz[i] + Math.sin(a) * r; this.y[i] = lerp(1.2, 2.6, e) + Math.sin(e * Math.PI) * 0.9; this.glow[i] = 1.6 + e * 1.6;
      } else { this.t[i] -= dt; if (this.t[i] <= 0) { if (Math.hypot(f.x - car.x, f.z - car.z) < 11) { const p = W.freeSpot(3.5, 14); f.x = f.tx = p.x; f.z = f.tz = p.z; } this.spawn(i, f, false); } }
    }
  }
  gather(L) { // returns how many were inside
    const hit = []; for (let i = 0; i < this.n; i++) if (this.st[i] === 0 && inside(L.poly, this.x[i], this.z[i])) hit.push(i);
    hit.sort((a, b) => Math.hypot(this.x[a] - L.cx, this.z[a] - L.cz) - Math.hypot(this.x[b] - L.cx, this.z[b] - L.cz));
    hit.forEach((i, k) => { this.st[i] = 1; this.ord[i] = k; this.tot[i] = hit.length; this.t[i] = -T.pop - k * 0.085; this.cx[i] = L.cx; this.cz[i] = L.cz; this.a0[i] = Math.atan2(this.z[i] - L.cz, this.x[i] - L.cx); this.r0[i] = Math.hypot(this.x[i] - L.cx, this.z[i] - L.cz); });
    return hit.length;
  }
  get free() { let c = 0; for (let i = 0; i < this.n; i++) if (this.st[i] === 0) c++; return c; }
}

// Little street sweeper. Tidies the old end of your tail until you circle it, then paints for you.
export class Broom {
  constructor(W, i) { const p = W.freeSpot(3, 14); Object.assign(this, { W, x: p.x, z: p.z, px: p.x, pz: p.z, h: W.rand() * TAU, ph: 0, v: 0, love: 0, rest: 4 + i * 5, cool: 0, tx: p.x, tz: p.z, t: 0, drop: 0, wob: 0, r: 0.75, dizzy: 0, spin: 0 }); this.ph = this.h; }
  step(dt, time) {
    const W = this.W, car = W.car, tr = W.trail; this.px = this.x; this.pz = this.z; this.ph = this.h;
    if (this.cool > 0) this.cool -= dt; if (this.rest > 0) this.rest -= dt; if (this.dizzy > 0) this.dizzy -= dt; this.t -= dt;
    let sp = 2.6;
    if (this.love > 0) {
      this.love -= dt; if (this.love <= 0) { this.rest = 10; W.emit({ type: 'broomDone', x: this.x, z: this.z }); }
      const a = time * 1.5, R = 4.2 + Math.sin(time * 0.7) * 1.4; this.tx = car.x + Math.cos(a) * R; this.tz = car.z + Math.sin(a) * R; sp = clamp(Math.hypot(this.tx - this.x, this.tz - this.z) * 1.8, 2, 10.5);
      this.drop -= dt; if (this.drop <= 0) { this.drop = 0.3; W.broomPaint(this); }
    } else if (this.rest <= 0 && tr.n > 40 && this.dizzy <= 0) {
      const end = tr.s[tr.n - 1]; let bi = -1, bd = 24; for (let i = 0; i < tr.n; i += 4) { if (end - tr.s[i] < 16) break; const d = Math.hypot(tr.x[i] - this.x, tr.z[i] - this.z) + (tr.s[i] - tr.s[0]) * 0.15; if (d < bd) { bd = d; bi = i; } }
      if (bi >= 0) {
        this.tx = tr.x[bi]; this.tz = tr.z[bi]; sp = 4.3;
        let cut = 0; for (let i = 0; i < tr.n; i++) { if (end - tr.s[i] < 12) break; if (Math.hypot(tr.x[i] - this.x, tr.z[i] - this.z) < 1) cut = i + 1; }
        if (cut) { tr.drop(cut); if (this.cool <= 0) { this.cool = 0.7; W.emit({ type: 'broomSwish', x: this.x, z: this.z }); } }
      } else this.wander();
    } else this.wander();
    if (this.dizzy > 0) { sp = 0; this.h += dt * 9 * clamp01(this.dizzy); }
    const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz); if (d < 0.5) sp *= d * 2;
    if (d > 0.05 && this.dizzy <= 0) this.h += wrap(Math.atan2(dz, dx) - this.h) * damp(this.love > 0 ? 7 : 3.4, dt);
    this.v += (sp - this.v) * damp(5, dt); this.x += Math.cos(this.h) * this.v * dt; this.z += Math.sin(this.h) * this.v * dt; this.spin += (3 + this.v * 2) * dt;
    this.x = clamp(this.x, -W.hx + 1.2, W.hx - 1.2); this.z = clamp(this.z, -W.hz + 1.2, W.hz - 1.2);
    for (const s of W.solids) { const ox = this.x - s.x, oz = this.z - s.z, R = this.r + s.r, q = Math.hypot(ox, oz); if (q < R && q > 0.01) { this.x = s.x + ox / q * R; this.z = s.z + oz / q * R; const side = ox * Math.sin(this.h) - oz * Math.cos(this.h) > 0 ? -1 : 1; this.h += side * 2.4 * dt; } }
  }
  wander() { if (this.t <= 0 || Math.hypot(this.tx - this.x, this.tz - this.z) < 0.8) { const p = this.W.freeSpot(1.5, 0); this.tx = p.x; this.tz = p.z; this.t = 9; } }
}
