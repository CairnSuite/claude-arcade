// The plow: drives by "go that way", works the snow, and throws its load.
// Heading h: forward = (sin h, 0, -cos h). All motion runs at a fixed 1/120 s step.
import { clamp, damp, lerp, smoothstep, spring, wrapAngle } from './util.js';

const STEP = 1 / 120, BODY = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
export const GRAVITY = 12.5;

export class Plow {
  /** vehicle = makeVehicle(...): {group, blade, wheels[], beacon, headlights[], exhaust, spec} */
  constructor(vehicle, level, snow, hooks) {
    this.v = vehicle; this.spec = vehicle.spec; this.level = level; this.snow = snow; this.hooks = hooks;
    this.group = vehicle.group; this.bladeRest = vehicle.blade ? vehicle.blade.position.y : 0; this.bladeRot = vehicle.blade ? vehicle.blade.rotation.x : 0;
    this.blade = { x: 0, z: 0, h: 0 }; this.bladeWas = { x: 0, z: 0, h: 0 };
    this.capacity = 0.95 * this.spec.bladeW; // m3 of packed snow a full blade carries
    this.pitch = { x: 0, v: 0 }; this.roll = { x: 0, v: 0 }; this.ride = { x: 0, v: 0 };
    this.summit = null; this.flow = 0;
    this.place(level.spawn.x, level.spawn.z, level.spawn.h);
  }
  place(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.vx = this.vz = 0; this.w = 0; this.speed = 0; this.slip = 0;
    this.lift = 0; this.angle = 0; this.rev = false; this.turnSign = 0; this.heaveT = -1; this.cool = 0; this.load = 0; this.loadN = 0;
    this.moved = this.fresh = this.resistance = 0; this.throttle = 0; this.strain = 0; this.acc = 0; this.wheel = 0; this.beaconA = 0; this.steer = 0;
    this.surface = 1; this.chute = 1; this.chuteA = 0.9; this.hopper = 0; this.bumpCool = 0; this.travel = 0; this.jam = 0; this.fold = 0; this.pinch = false; this.ghosts = new Set(); this.x0 = x; this.z0 = z; this.gx = this.gz = 0;
    this.poseBlade(this.blade); this.poseBlade(this.bladeWas);
  }
  /** Working blade width right now: wide blades fold their wings in to pass a narrow driveway. */
  get bladeW() { const w = this.spec.bladeW; return lerp(w, Math.min(w, 3), this.fold); }
  get speedN() { return clamp(Math.abs(this.speed) / this.spec.maxSpeed); }
  get canHeave() { return this.heaveT < 0 && this.cool <= 0 && this.loadN > 0.16; }
  poseBlade(p) { // the working face sits a hand ahead of the steel so snow never pokes through it
   
    const d = this.spec.len / 2 + 0.56; p.x = this.x + Math.sin(this.h) * d; p.z = this.z - Math.cos(this.h) * d; p.h = this.h + this.angle;
  }
  heave() { if (this.heaveT < 0 && this.cool <= 0) { this.heaveT = 0; return true; } return false; }

  /** cmd: {active, x, z, mag} with (x,z) a world direction. */
  update(dt, cmd) {
    this.acc += dt; let n = 0; this.moved = this.fresh = 0;
    while (this.acc >= STEP && n++ < 6) { this.acc -= STEP; this.step(STEP, cmd); }
    if (n >= 6) this.acc = 0;
    const o = this.snow.outMoved; this.load = o.load || 0; this.loadN = clamp(this.load / this.capacity, 0, 1.3); this.resistance = o.resistance || 0;
    if (this.spec.blower) this.blow(dt);
    this.snow.relax(3); this.snow.unstamp();
    this.animate(dt, cmd);
  }

  step(dt, cmd) {
    const sp = this.spec, s = Math.sin(this.h), c = Math.cos(this.h);
    let u = this.vx * s - this.vz * c, side = this.vx * c + this.vz * s; // forward and sideways speed
    const u0 = u; let goal = 0, wGoal = 0; const mag = cmd.active ? clamp(cmd.mag) : 0;
    if (mag > 0.05) {
      const diff = wrapAngle(Math.atan2(cmd.x, -cmd.z) - this.h), ad = Math.abs(diff);
      // asked to go behind: back up while swinging round, then drive off
      if (!this.rev && ad > 2.0) { this.rev = true; this.turnSign = Math.sign(diff) || 1; } else if (this.rev && ad < 1.15) this.rev = false;
      const heavy = 1 / (1 + this.resistance * 0.075 / sp.power);
      const roll = 0.42 + 0.58 * clamp(Math.abs(u) / 2.2);
      if (this.rev) { goal = -sp.maxSpeed * 0.62 * mag; wGoal = this.turnSign * sp.turn * 1.12 * roll; }
      else {
        const drag = 1 / (1 + this.resistance * 0.095 / sp.power), wallOfSnow = 1 - 0.8 * smoothstep(0.95, 2.3, this.snow.outMoved.ahead || 0);
        goal = sp.maxSpeed * mag * (1 + this.flow * 0.14) * drag * wallOfSnow * (0.42 + 0.58 * Math.cos(Math.min(ad, 1.5)));
        wGoal = clamp(diff * 5.5, -1, 1) * sp.turn * roll * heavy;
      }
    } else if (Math.abs(u) < 0.5) this.rev = false;
    if (this.heaveT >= 0 && this.heaveT < 0.09) goal *= 0.55;
    this.throttle = mag; this.w = damp(this.w, wGoal, 13, dt); this.h = wrapAngle(this.h + this.w * dt);
    const ice = this.surface === 3, pull = mag > 0.05 ? sp.accel * (Math.sign(goal) !== Math.sign(u) && Math.abs(u) > 0.4 ? 2.1 : 1) : sp.accel * 0.72;
    u += clamp(goal - u, -pull * dt * (ice ? 0.55 : 1), pull * dt * (ice ? 0.55 : 1));
    side *= Math.exp(-(ice ? 1.7 : 8.5) * dt); this.slip = side;
    const s1 = Math.sin(this.h), c1 = Math.cos(this.h);
    this.vx = s1 * u + c1 * side; this.vz = -c1 * u + s1 * side;
    this.pinch = false; this.x += this.vx * dt; this.z += this.vz * dt; this.collide();
    this.fold = clamp(this.fold + (this.pinch ? 5 : -0.9) * dt);
    const e = Math.min(1, dt * 5); this.gx += ((this.x - this.x0) / dt - this.gx) * e; this.gz += ((this.z - this.z0) / dt - this.gz) * e; this.x0 = this.x; this.z0 = this.z; // ground speed really made
    this.jam = mag > 0.2 && Math.hypot(this.gx, this.gz) < 0.6 ? this.jam + dt : Math.max(0, this.jam - dt * 1.5);
    this.speed = this.vx * s1 - this.vz * c1; this.travel += this.speed * dt; this.accel = (u - u0) / dt;

    // blade: rises when backing up, angles into turns so snow rolls off the outside
    const reversing = this.speed < -0.25; this.angle = damp(this.angle, reversing ? 0 : clamp(-this.w * 0.17 * clamp(this.speed / 2), -0.42, 0.42), 7, dt);
    let lift = reversing ? 1 : 0;
    if (this.heaveT >= 0) {
      const was = this.heaveT; this.heaveT += dt;
      if (was < 0.09 && this.heaveT >= 0.09) this.release();
      lift = this.heaveT < 0.09 ? 0 : this.heaveT < 0.22 ? 1.45 : 0;
      if (this.heaveT > 0.42) { this.heaveT = -1; this.cool = 0.12; }
    } else this.cool -= dt;
    this.lift = damp(this.lift, lift, lift > this.lift ? 42 : 17, dt);
    this.bumpCool -= dt;

    this.bladeWas.x = this.blade.x; this.bladeWas.z = this.blade.z; this.bladeWas.h = this.blade.h; this.poseBlade(this.blade);
    this.snow.unstamp(); const o = this.snow.plowStep(this, dt); this.moved += o.moved; this.fresh += o.fresh;
  }

  /* ---------- heave ---------- */
  release() {
    const b = this.blade, vol = this.snow.takeLoad(this, this.capacity * 1.5), n = clamp(vol / this.capacity, 0, 1.4);
    let dir = this.h, dist = 4.1 + 2.7 * clamp(this.speed / this.spec.maxSpeed) + 0.9 * Math.min(1, n), aim = 0, top = 0;
    const S = this.summit; // gentle help toward the hill when roughly facing it
    if (S) {
      const dx = S.x - b.x, dz = S.z - b.z, d = Math.hypot(dx, dz), off = Math.abs(wrapAngle(Math.atan2(dx, -dz) - this.h));
      aim = smoothstep(0.75, 0.25, off) * smoothstep(12.5, 8.5, d) * smoothstep(0.8, 1.8, d);
      dir += wrapAngle(Math.atan2(dx, -dz) - dir) * 0.88 * aim; dist = lerp(dist, clamp(d, 1.2, 9.5), 0.9 * aim); top = S.h * aim;
    }
    this.pitch.v -= 1.6 + n; this.ride.v += 0.8; const k = 0.35 * n; this.vx -= Math.sin(this.h) * k; this.vz += Math.cos(this.h) * k;
    this.hooks.heave({ x: b.x, z: b.z, h: this.h, dir, dist, vol, n, aim, top, half: this.bladeW / 2, vx: this.vx, vz: this.vz });
  }
  /** Snow blower: swallows what the intake collects and throws it in a steady arc off the road. */
  blow(dt) {
    if (this.lift < 0.4) this.hopper += this.snow.takeLoad(this, 7 * dt, 0.8);
    const side = (k) => { // how much street would be hit on that side
      const a = this.h + k * 0.95; let n = 0;
      for (let d = 4.5; d < 9; d += 1.5) { const i = this.snow.idx(this.x + Math.sin(a) * d, this.z - Math.cos(a) * d); if (i < 0 || this.level.road[i] || this.level.solid[i]) n++; }
      return n;
    };
    if (this.hopper > 0.03) {
      const l = side(-1), r = side(1); if ((this.chute > 0 ? r - l : l - r) > 1) this.chute = -this.chute;
      let a = this.chute * 0.95, dist = 6.8; const S = this.summit;
      if (S) { const dx = S.x - this.x, dz = S.z - this.z, d = Math.hypot(dx, dz); const to = wrapAngle(Math.atan2(dx, -dz) - this.h); if (d < 11 && d > 2 && Math.abs(to) < 0.8) { a = to + (Math.random() - 0.5) * 0.3; dist = d * (0.86 + Math.random() * 0.28); } } // nose toward the hill and the chute finds it, loosely
      this.chuteA += wrapAngle(a - this.chuteA) * Math.min(1, dt * 7);
      const vol = Math.min(this.hopper, 5.5 * dt + this.hopper * 0.12); this.hopper -= vol;
      this.hooks.blow({ x: this.x, z: this.z, dir: this.h + this.chuteA, dist, vol, top: S ? S.h : 0 });
    }
  }

  /* ---------- soft collisions: five circles against circles and boxes ---------- */
  collide() {
    const sp = this.spec, s = Math.sin(this.h), c = Math.cos(this.h), bw = this.bladeW / 2, r = Math.min(0.4, bw * 0.4), f = sp.len / 2 + 0.05;
    const set = (i, along, side, rad) => { const b = BODY[i]; b[0] = along; b[1] = side; b[2] = rad; };
    const w = sp.wid / 2; set(0, f, -(bw - r), r); set(1, f, bw - r, r); set(2, f * 0.45, 0, w); set(3, -f * 0.1, 0, w); set(4, -(sp.len / 2 - w), 0, w);
    const L = this.level, lim = (L.bounds ? L.bounds.half : L.size / 2 - 1.5);
    const reach = sp.len / 2 + bw + 0.6; let hit = null, power = 0, hx = 0, hz = 0;
    const touch = (px, pz, nx, nz, pen, col, edge = 0) => {
      if (edge) this.pinch = true;
      this.x += nx * pen; this.z += nz * pen;
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) { const e = 1.12; this.vx -= nx * vn * e; this.vz -= nz * vn * e; if (-vn > power) { power = -vn; hit = col; hx = nx; hz = nz; } }
      if (edge && nx * s - nz * c < -0.5) { const k = -Math.sign(edge) * (Math.min(pen, 0.05) * 0.9 + 0.006); this.x += c * k; this.z += s * k; } // one blade tip caught: slip sideways round the corner
      const ax = px - this.x, az = pz - this.z; if (this.jam < 0.6) this.h += clamp((ax * nz - az * nx) * pen * 0.5, -0.03, 0.03); // turn along the obstacle
    };
    const test = (col, x, z, rad, box, rot, hw, hd) => {
      for (let i = 0; i < 5; i++) {
        const b = BODY[i], px = this.x + s * b[0] + c * b[1], pz = this.z - c * b[0] + s * b[1]; let dx = px - x, dz = pz - z;
        if (!box) {
          const d = Math.hypot(dx, dz), pen = rad + b[2] - d; if (pen > 0) touch(px, pz, d > 1e-4 ? dx / d : 1, d > 1e-4 ? dz / d : 0, Math.min(pen, 0.25), col, i < 2 ? b[1] : 0);
        } else { // rot matches three's rotation.y
          const cr = Math.cos(rot), sr = Math.sin(rot), lx = dx * cr - dz * sr, lz = dx * sr + dz * cr;
          let qx = clamp(lx, -hw, hw), qz = clamp(lz, -hd, hd), nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz), pen;
          if (d < 1e-5) { const ex = hw - Math.abs(lx), ez = hd - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; pen = ex + b[2]; } else { nx = 0; nz = Math.sign(lz) || 1; pen = ez + b[2]; } } else { nx /= d; nz /= d; pen = b[2] - d; }
          if (pen > 0) touch(px, pz, nx * cr + nz * sr, -nx * sr + nz * cr, Math.min(pen, 0.25), col, i < 2 ? b[1] : 0);
        }
      }
    };
    for (const col of L.colliders) {
      const ext = col.shape === 'box' ? Math.hypot(col.hw, col.hd) : col.r, dx = col.x - this.x, dz = col.z - this.z, m = ext + reach; if (dx * dx + dz * dz > m * m) continue;
      // wedged against something small (a lamp, a hydrant): after a moment the plow squeezes past it
      const box = col.shape === 'box', small = ext < 1.3;
      if (small && this.ghosts.has(col)) { if (dx * dx + dz * dz > (reach - 0.5) ** 2) this.ghosts.delete(col); continue; }
      if (small && this.jam > 0.45) { for (let i = 0; i < 5; i++) { const b = BODY[i]; if (Math.hypot(this.x + s * b[0] + c * b[1] - col.x, this.z - c * b[0] + s * b[1] - col.z) < ext + b[2] + 0.05) { this.ghosts.add(col); this.jam = 0.38; if (col.obj?.bump) this.hooks.bump(col, 0.25, col.x, col.z); break; } } if (this.ghosts.has(col)) continue; }
      test(col, col.x, col.z, col.r, box, col.rot || 0, col.hw, col.hd);
    }
    const t = L.train; if (t && t.active) test(t, t.x, t.z, 0, true, -t.heading, t.wid / 2 + 0.2, t.len / 2 + 0.2);
    for (const [v, nx, nz] of [[this.x - lim, -1, 0], [-this.x - lim, 1, 0], [this.z - lim, 0, -1], [-this.z - lim, 0, 1]]) if (v > 0) touch(this.x - nx, this.z - nz, nx, nz, Math.min(v, 0.3), null);
    if (hit && power > 1.1 && this.bumpCool <= 0) {
      this.bumpCool = 0.45; this.roll.v += (hx * c + hz * s) * power * 0.5; this.pitch.v += (hx * s - hz * c) * power * 0.4;
      this.hooks.bump(hit, clamp(power / 6), this.x - hx * 1.2, this.z - hz * 1.2);
    }
  }

  /* ---------- looks: suspension, blade, wheels ---------- */
  animate(dt, cmd) {
    const sp = this.spec, g = this.group, L = this.level, i = this.snow.idx(this.x, this.z); this.surface = i >= 0 ? L.surface[i] : 0;
    const carve = clamp(this.moved / Math.max(dt, 1e-3) / 6), t = (this.time = (this.time || 0) + dt);
    this.carve = damp(this.carve || 0, carve, 10, dt); this.strain = damp(this.strain, clamp(this.resistance / this.capacity * 0.7) * this.throttle, 5, dt);
    const h = this.snow.heightAt(this.x, this.z), rough = this.speedN * (L.surface[i] === 2 ? 0.02 : 0.008);
    const pre = this.heaveT >= 0 && this.heaveT < 0.09 ? 1 : 0;
    spring(this.ride, Math.min(h, 0.22) + Math.sin(this.travel * 7) * rough - pre * 0.07, 190, 15, dt);
    spring(this.pitch, clamp((this.accel || 0) * 0.006, -0.07, 0.07) - this.loadN * 0.02 - pre * 0.07, 150, 11, dt);
    spring(this.roll, clamp(this.w * this.speed * 0.011, -0.09, 0.09), 130, 10, dt);
    const buzz = (0.35 + this.throttle * 0.5 + this.strain) * 0.0035;
    g.position.set(this.x, this.ride.x + Math.sin(t * 61) * buzz, this.z);
    g.rotation.order = 'YXZ'; g.rotation.set(this.pitch.x, -this.h, this.roll.x + Math.sin(t * 47) * buzz * 0.7);
    if (this.v.blade) {
      const shud = this.carve * this.speedN * 0.012, b = this.v.blade; b.rotation.y = -this.angle; b.rotation.x = this.bladeRot + this.lift * 0.42 + Math.sin(t * 83) * shud;
      b.scale.x = this.bladeW / sp.bladeW;
      b.position.y = this.bladeRest + this.lift * 0.62 * sp.bladeH + Math.sin(t * 71) * shud * 0.6 - this.ride.x * (1 - Math.min(1, this.lift));
    }
    this.steer = damp(this.steer, clamp(this.w * (this.speed < -0.2 ? -0.35 : 0.35), -0.55, 0.55), 12, dt);
    for (const w of this.v.wheels || []) { const r = w.userData.r || w.r || 0.34, o = w.isObject3D ? w : w.obj; if (!o) continue; o.rotation.order = 'YXZ'; o.rotation.x -= this.speed * dt / r; if (o.position.z < 0 && !w.userData?.fixed) o.rotation.y = -this.steer; }
    this.beaconA += dt * 4.1;
  }
}
