import { clamp, clamp01, damp, easeInOut, lerp, smooth, spring } from '../sim/math.js';
const RAD = Math.PI / 180;
// A pose is where the camera looks, from how far, and how steeply. yaw 0 looks toward -z.
export const pose = (o = {}) => Object.assign({ x: 0, y: 0, z: 0, pitch: 55, yaw: 0, dist: 40, fov: 36, roll: 0, sy: 0 }, o);
export const mixPose = (a, b, t, o) => { for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'fov', 'roll', 'sy']) o[k] = lerp(a[k], b[k], t); o.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)); return o; };
// Distance at which `w` x `h` units (across the view, up the view) both fit.
export function fit(w, h, fov, aspect) { const t = Math.tan(fov * RAD / 2); return Math.max(w / 2 / (t * aspect), h / 2 / t); }

export class Rig {
  constructor() { this.aspect = 1; this.cur = pose(); this.from = pose(); this.blend = 1; this.blendT = 1; this.p = { x: 0, vx: 0, z: 0, vz: 0, lx: 0, lvx: 0, lz: 0, lvz: 0, span: 1, vspan: 0, hx: 0, vhx: 0 }; this.punch = 0; this.punchV = 0; this.shake = 0; this.t = 0; this.gx = this.gz = this.g = this.gA = this.gT = this.zoom = this.zoomTo = 0; this.calm = false; this.want = pose(); }
  resize(w, h) { this.w = w; this.h = h; this.aspect = w / h; }
  cut(x, z) { this.g = this.gT = this.zoom = 0; const p = this.p; p.x = x; p.z = z; p.vx = p.vz = p.lx = p.lz = p.lvx = p.lvz = 0; p.span = 1; p.vspan = 0; p.hx = p.vhx = 0; }
  // Start easing from wherever the camera is now.
  ease(sec) { Object.assign(this.from, this.cur); this.blend = 0; this.blendT = sec; }
  kick(v) { if (!this.calm) this.punchV += v; else this.punchV += v * 0.35; }
  jolt(v) { this.shake = Math.min(1, this.shake + (this.calm ? v * 0.2 : v)); }
  // A gentle lean of the picture toward something worth seeing, then back. zoom above 0 comes closer, below 0 pulls away.
  look(x, z, amount, sec, zoom = 0) { if (this.calm) return; this.gx = x; this.gz = z; this.gA = amount; this.gT = sec; this.zoomTo = zoom; }
  // Follow the car. Everything the camera wants is computed from the car and lot, then smoothed with springs that never overshoot.
  play(car, x, z, W, dt) {
    const p = this.p, a = this.aspect, port = a < 1, fov = port ? lerp(43, 36, smooth(0.45, 1, a)) : 36;
    const v = clamp01(car.speed / 17), base = port ? lerp(25.5, 28.5, smooth(0.45, 1, a)) : lerp(28.5, 29.5, smooth(1, 2, a)), small = Math.min(this.w, this.h) < 430 && !port ? 0.86 : 1;
    const H = W.heart, hd = Math.hypot(H.x - x, H.z - z), near = (W.heartReady ? smooth(20, 9, hd) : smooth(13, 6, hd) * 0.45);
    spring(p, 'lx', 'lvx', clamp(car.vx * 0.4, port ? -3.4 : -6, port ? 3.4 : 6), 2.6, dt); spring(p, 'lz', 'lvz', clamp(car.vz * 0.4, -5.5, 5.5), 2.6, dt);
    spring(p, 'span', 'vspan', 1 + v * v * 0.13 + near * 0.16 + (W.heartWoken ? 0.1 : 0), 1.8, dt); spring(p, 'hx', 'vhx', near * 0.3, 1.8, dt);
    this.gT -= dt; const on = this.gT > 0; this.g += ((on ? this.gA : 0) - this.g) * damp(2.8, dt); this.zoom += ((on ? this.zoomTo : 0) - this.zoom) * damp(2.8, dt);
    const span = base * small * p.span * (1 - this.zoom), need = port ? span / a : span, up = need / Math.sin(55 * RAD); // ground seen top to bottom
    let tx = x + p.lx, tz = z + p.lz; tx = lerp(tx, (tx + H.x) / 2, p.hx); tz = lerp(tz, (tz + H.z) / 2, p.hx); tx = lerp(tx, this.gx, this.g); tz = lerp(tz, this.gz, this.g); if (port) tz += up * 0.055; // lift the car clear of the thumb
    const wide = port ? span : span * a, mx = Math.max(0, W.hx + 3 - wide * 0.5 * 0.9), mz0 = Math.max(0, W.hz + 4 - up * 0.5), mz1 = Math.max(0, W.hz + (port ? 9 : 2) - up * 0.42);
    tx = softClamp(tx, -mx, mx, 3); tz = softClamp(tz, -mz0, mz1, 3); tx = clamp(tx, x - wide * 0.3, x + wide * 0.3); tz = clamp(tz, z - up * (port ? 0.1 : 0.24), z + up * (port ? 0.2 : 0.2)); // the car always stays clear of the HUD, the thumb and the edges
    spring(p, 'x', 'vx', tx, 9, dt); spring(p, 'z', 'vz', tz, 9, dt);
    const w = this.want; w.x = p.x; w.y = 0; w.z = p.z; w.yaw = 0; w.pitch = 55; w.fov = fov; w.roll = 0; w.sy = 0; w.dist = need / 2 / Math.tan(fov * RAD / 2); this.set(w, dt); return w;
  }
  set(w, dt) {
    this.t += dt; if (this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.blendT); mixPose(this.from, w, easeInOut(this.blend), this.cur); } else Object.assign(this.cur, w);
    const s = Math.min(dt, 0.033); this.punchV += (-this.punch * 130 - this.punchV * 13) * s; this.punch += this.punchV * s; this.shake *= Math.exp(-5.5 * dt);
  }
  // Write to the renderer's camera.
  out(cam) {
    const c = this.cur, p = c.pitch * RAD, d = c.dist * (1 - clamp(this.punch, -0.2, 0.2)), s = this.shake * this.shake * d * 0.008, t = this.t * 31, sx = (Math.sin(t) + Math.sin(t * 1.73 + 1)) * s, sy = (Math.sin(t * 1.21 + 2) + Math.sin(t * 1.91)) * s;
    const up = c.sy * d * Math.tan(c.fov * RAD / 2), cy = Math.cos(c.yaw), syw = Math.sin(c.yaw), ox = 0, oz = -Math.sin(p) * up, oy = Math.cos(p) * up; // sy shifts the picture up the frame
    cam.tx = c.x + sx + ox + syw * oz; cam.ty = c.y + sy + oy; cam.tz = c.z + cy * oz; cam.x = cam.tx + syw * Math.cos(p) * d; cam.y = Math.max(0.35, cam.ty + Math.sin(p) * d); cam.z = cam.tz + cy * Math.cos(p) * d; cam.fov = c.fov; cam.roll = c.roll + sx * 0.002; return cam;
  }
  // World point to css pixels, using the same numbers the renderer gets.
  project(cam, x, y, z, o) {
    let fx = cam.tx - cam.x, fy = cam.ty - cam.y, fz = cam.tz - cam.z; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l; let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = dx * fx + dy * fy + dz * fz, k = 1 / Math.tan(cam.fov * RAD / 2), q = Math.max(0.01, d); o.d = d; o.x = this.w * (0.5 + 0.5 * k / this.aspect * (dx * rx + dz * rz) / q); o.y = this.h * (0.5 - 0.5 * k * (dx * ux + dy * uy + dz * uz) / q); return o;
  }
}
function softClamp(v, a, b, k) { if (a > b) return (a + b) / 2; if (v < a) return a - k * (1 - Math.exp((v - a) / k)); if (v > b) return b + k * (1 - Math.exp((b - v) / k)); return v; }
