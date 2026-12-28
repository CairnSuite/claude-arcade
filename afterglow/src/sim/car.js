import { clamp, clamp01, lerp, smooth, wrap, damp } from './math.js';
import { T } from './tune.js';
// cmd: {mode:'dir', ang, mag} points somewhere on screen; {mode:'rel', steer, gas} drives like a car. hand = handbrake.
export const newCmd = () => ({ mode: 'dir', ang: 0, mag: 0, steer: 0, gas: 0, hand: false });

export class Car {
  constructor(handling) {
    this.hd = Object.assign({ speed: 1, grip: 1, turn: 1, accel: 1 }, handling);
    this.surface = 1; this.boost = 0; this.reset(0, 0, 0);
  }
  reset(x, z, h) {
    this.x = this.px = x; this.z = this.pz = z; this.h = this.ph = h; this.y = this.py = 0; this.vx = this.vz = this.vy = 0; this.w = 0;
    this.speed = this.vf = this.vl = this.slip = 0; this.slide = 0; this.steer = 0; this.gas = 0; this.brake = 0;
    this.roll = this.rollV = this.pitch = this.pitchV = 0; this.proll = this.ppitch = 0; this.spin = 0; this.side = 0; this.drift = 0; this.landed = 0; this.latA = 0; this.rev = 0; this.blocked = 0; this.float = 0;
  }
  hop(v) { if (this.y < 0.02) this.vy = Math.max(this.vy, v); }
  step(dt, cmd) {
    const hd = this.hd; this.px = this.x; this.pz = this.z; this.ph = this.h; this.py = this.y; this.proll = this.roll; this.ppitch = this.pitch;
    let c = Math.cos(this.h), s = Math.sin(this.h);
    let vf = this.vx * c + this.vz * s, vl = -this.vx * s + this.vz * c;
    const sp0 = Math.hypot(vf, vl);
    // intent
    let steer = 0, gas = 0, brake = 0;
    if (cmd.mode === 'dir') {
      if (cmd.mag > 0.02) {
        let d = wrap(cmd.ang - this.h);
        if (Math.abs(d) > 2.5 && this.side && Math.sign(d) !== this.side) d = this.side * Math.PI; // commit to one way round
        else this.side = Math.sign(d) || 1;
        steer = clamp(d * 2.1 - this.w * 0.1, -1, 1);
        gas = lerp(0.3, 1, clamp01(cmd.mag));
      } else this.side = 0;
    } else {
      steer = clamp(cmd.steer, -1, 1); gas = cmd.gas;
      if (gas === 0 && Math.abs(steer) > 0.05) gas = 0.62;
      if (gas < 0) { if (vf > 1) { brake = -gas; gas = 0; } else steer = -steer; }
    }
    if (cmd.hand && vf > 3) brake = Math.max(brake, 0.16);
    this.steer += (steer - this.steer) * damp(14, dt);
    this.gas = gas; this.brake = brake;
    // yaw follows the wheel, always bounded, so it cannot spin out
    const free = this.blocked > 0 && sp0 < 5 && cmd.mode === 'dir' && cmd.mag > 0.02; if (this.blocked > 0) this.blocked -= dt; // nose against something: pivot on the spot and lean toward the thumb
    const ref = Math.max(sp0, free ? 14 : gas > 0 ? 3.2 : 0);
    const cap = T.yawMax * hd.turn;
    let wt = this.steer * Math.min(ref / T.radius * hd.turn, cap) * (cmd.hand ? 1.4 : 1);
    if (cmd.mode === 'rel' && gas < 0 && vf < 1) wt = this.steer * Math.min(sp0 / 3.6, 1.8);
    const sl = Math.atan2(vl, Math.max(Math.abs(vf), 0.6));
    if (Math.abs(sl) > 0.72 && Math.sign(sl) === -Math.sign(wt)) wt *= 1 - 0.75 * smooth(0.72, 1.15, Math.abs(sl));
    this.w += (wt - this.w) * damp(T.yawResp, dt);
    this.h = wrap(this.h + this.w * dt); if (Math.abs(this.h - this.ph) > 3) this.ph += this.h > this.ph ? Math.PI * 2 : -Math.PI * 2;
    // sliding: quick to let go, slow to bite
    const want = clamp01(smooth(0.16, 0.42, Math.abs(sl)) + smooth(0.55, 0.95, Math.abs(this.steer)) * 0.8 + (cmd.hand ? 1 : 0)) * smooth(3.5, 7.5, sp0);
    this.slide += (want - this.slide) * damp(want > this.slide ? 11 : 3.6, dt);
    let grip = lerp(T.gripHi, T.gripLo, this.slide) * hd.grip * this.surface * (cmd.hand ? 0.72 : 1);
    grip += smooth(0.8, 1.2, Math.abs(sl)) * 5;
    c = Math.cos(this.h); s = Math.sin(this.h); vf = this.vx * c + this.vz * s; vl = -this.vx * s + this.vz * c;
    const l2 = vl * Math.exp(-grip * dt), back = (vl * vl - l2 * l2) * T.carry;
    this.latA = (l2 - vl) / dt; vl = l2;
    const vmax = T.vmax * hd.speed * (1 + 0.07 * this.boost), a0 = vf;
    if (vf > 0.5) vf = Math.sqrt(vf * vf + back);
    if (gas > 0) { const top = vmax * lerp(0.52, 1, gas); if (sp0 < top) vf += T.accel * hd.accel * gas * (1 - (sp0 / top) ** 2) * dt + (sp0 < 5 ? 5 * dt : 0); else vf -= (sp0 - top) * 1.6 * dt; }
    else if (gas < 0) { if (vf > -T.reverse) vf += gas * 14 * dt; }
    else vf -= vf * T.roll * dt;
    if (brake > 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), T.brake * brake * dt);
    if (sp0 < 0.12 && gas === 0) { vf = 0; vl = 0; }
    this.vx = vf * c - vl * s; this.vz = vf * s + vl * c;
    if (free) { this.vx += Math.cos(cmd.ang) * 30 * dt; this.vz += Math.sin(cmd.ang) * 30 * dt; vf = this.vx * c + this.vz * s; vl = -this.vx * s + this.vz * c; }
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.vf = vf; this.vl = vl; this.speed = Math.hypot(vf, vl); this.slip = Math.atan2(vl, Math.max(Math.abs(vf), 0.6)); this.rev = vf < -0.5 ? 1 : 0;
    this.drift = this.slide * smooth(0.12, 0.4, Math.abs(this.slip)) * smooth(3, 7, this.speed);
    this.spin += vf * dt / 0.3;
    // body: roll away from the turn, squat on power, dive on brakes
    const longA = (vf - a0) / dt;
    const rt = clamp(this.latA * -0.0052, -0.24, 0.24), pt = clamp(longA * 0.0042, -0.09, 0.11);
    this.rollV += ((rt - this.roll) * 170 - this.rollV * 15) * dt; this.roll += this.rollV * dt;
    this.pitchV += ((pt - this.pitch) * 150 - this.pitchV * 14) * dt; this.pitch += this.pitchV * dt;
    this.landed = 0;
    if (this.y > 0 || this.vy > 0) {
      this.vy -= (this.float ? 11 : 26) * dt; this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; const v = -this.vy; this.landed = v; this.pitchV -= v * 0.35; this.vy = v > 2.6 ? v * 0.28 : 0; }
    }
  }
  // Push out of something along normal n (pointing at the car). Keeps most speed, turns the nose along the surface.
  bounce(nx, nz, depth, rest) {
    this.x += nx * depth; this.z += nz * depth;
    this.blocked = 0.3; const vn = this.vx * nx + this.vz * nz; if (vn >= 0) return 0;
    const before = this.speed;
    this.vx -= nx * vn * (1 + rest); this.vz -= nz * vn * (1 + rest);
    let tx = -nz, tz = nx; const c = Math.cos(this.h), s = Math.sin(this.h);
    let along = this.vx * tx + this.vz * tz; if (Math.abs(along) < 0.4) along = c * tx + s * tz || 1;
    if (along < 0) { tx = -tx; tz = -tz; }
    const keep = Math.max(before * 0.62, Math.min(before, 4)), now = Math.hypot(this.vx, this.vz); // never a dead stop
    if (now < keep) { this.vx += tx * (keep - now); this.vz += tz * (keep - now); }
    this.speed = Math.hypot(this.vx, this.vz);
    const into = -(c * nx + s * nz);
    if (into > 0 && this.vf > -0.5 && before > 3) { const goal = Math.atan2(tz + nz * 0.25, tx + nx * 0.25), d = wrap(goal - this.h); this.h = wrap(this.h + clamp(d, -1, 1) * Math.min(0.09, 0.02 - vn * 0.01)); this.w += clamp(d, -1, 1) * Math.min(2.2, -vn * 0.25); }
    return -vn;
  }
}
