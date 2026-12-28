import { clamp, clamp01, damp, lerp, smooth, wrap, TAU } from '../sim/math.js';
import { PROPS, animatePart } from '../art/props.js';
import * as ART from '../art/props.js';
import { TOYS, animateToy } from '../art/toys.js';
// Turns the world into the snapshot the renderer draws. Everything is pooled; nothing is allocated per frame.
const MAX_LIGHTS = 24;
const newItem = () => ({ mesh: null, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, sy: 1, wake: 0, glow: 1, tint: null, visible: true });
const newLight = () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, radius: 1 });

export class Scene {
  constructor() {
    this.S = {
      time: 0, cam: { x: 0, y: 30, z: 30, tx: 0, ty: 0, tz: 0, fov: 36, roll: 0 }, items: [], nItems: 0, lights: Array.from({ length: MAX_LIGHTS }, newLight), nLights: 0,
      headlight: { x: 0, z: 0, h: 0, on: 0 }, beam: { x: 0, y: 0, z: 0, angle: 0, on: 0 }, trail: null, motes: { n: 0, x: new Float32Array(1), y: new Float32Array(1), z: new Float32Array(1), glow: new Float32Array(1), hue: new Float32Array(1) },
      weather: { rain: 0, snow: 0, freeze: 0, fog: 0, wind: [0, 0], lightning: 0 }, carPush: { x: 0, z: 0, vx: 0, vz: 0, r: 1.6 }, garden: 0.45, exposure: 1, flash: 0, fade: 1, sat: 1, vignette: 1, focus: 0, screenLight: 0, dawn: 0, wilt: 0, bright: 1, mist: 0, mistGlow: Array.from({ length: 16 }, () => ({ x: 0, z: 0, r: 3 })), nMistGlow: 0, spot: { x: 0, z: 0, r: 6, on: 0 },
    };
    this.tmp = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, s: 1, sy: 1, visible: true, glow: 1 }; this.flashes = Array.from({ length: 6 }, () => ({ x: 0, z: 0, r: 0, g: 0, b: 0, t: 0, dur: 1, radius: 10, y: 1.5 })); this.fi = 0; this.wheel = 0;
  }
  begin(time) { this.S.nItems = 0; this.S.nLights = 0; this.S.time = time; this.S.beam.on = 0; this.S.spot.on = 0; this.S.mist = 0; this.S.nMistGlow = 0; }
  item() { const S = this.S; let i = S.items[S.nItems]; if (!i) i = S.items[S.nItems] = newItem(); S.nItems++; i.yaw = i.pitch = i.roll = i.y = 0; i.s = i.sy = i.glow = 1; i.wake = 0; i.tint = null; i.visible = true; return i; }
  light(x, y, z, r, g, b, radius) { const S = this.S; if (S.nLights >= MAX_LIGHTS || r + g + b < 0.01) return; const l = S.lights[S.nLights++]; l.x = x; l.y = y; l.z = z; l.r = r; l.g = g; l.b = b; l.radius = radius; }
  flash(x, z, c, k, radius, dur = 1.1) { const f = this.flashes[this.fi++ % this.flashes.length]; f.x = x; f.z = z; f.r = c[0] * k; f.g = c[1] * k; f.b = c[2] * k; f.t = 0; f.dur = dur; f.radius = radius; }
  // A model made of parts, standing at (x,y,z).
  prop(def, x, y, z, yaw, t, wake, o) {
    if (!def) return; const c = Math.cos(yaw), s = Math.sin(yaw), pop = o?.pop || 0, k = pop ? 1 + Math.sin(pop * Math.PI * 3) * pop * 0.16 : 1, wob = o?.bonk ? Math.sin(o.bonk * 34) * o.bonk * 0.1 : 0, scale = o?.scale || 1, P = this.tmp;
    for (let i = 0; i < def.parts.length; i++) {
      const p = def.parts[i]; P.x = P.y = P.z = P.yaw = P.pitch = P.roll = 0; P.s = P.sy = P.glow = 1; P.visible = true; if (p.anim) animatePart(p.anim, p, t, wake, P); if (P.visible === false) continue;
      const ox = (p.offset[0] + P.x) * scale, oy = (p.offset[1] + P.y) * scale, oz = (p.offset[2] + P.z) * scale, it = this.item(); it.mesh = p.mesh; it.x = x + ox * c - oz * s - wob * oy * s; it.z = z + ox * s + oz * c + wob * oy * c; it.y = y + oy * k; it.yaw = yaw + P.yaw; it.pitch = P.pitch + (o?.pitch || 0); it.roll = P.roll + wob + (o?.roll || 0); it.s = P.s * scale; it.sy = P.sy * k; it.wake = wake; it.glow = P.glow * (1 + pop * 1.6) * (o?.glow ?? 1); it.tint = o?.tint || null;
    }
  }
  // The round-two toys (src/art/toys.js): k is how far through its big moment a toy is. light: strength of its lamp, 0 for none.
  toy(type, x, y, z, yaw, t, wake, k, s = 1, light = 0) {
    const def = TOYS[type]; if (!def) return; const c = Math.cos(yaw), n = Math.sin(yaw), P = this.tmp; let glow = 0; for (let i = 0; i < def.parts.length; i++) {
      const p = def.parts[i]; animateToy(p.anim, p, t, wake, k, P); glow = Math.max(glow, P.glow); if (P.visible === false) continue; const ox = (p.offset[0] + P.x) * s, oy = (p.offset[1] + P.y) * s, oz = (p.offset[2] + P.z) * s, it = this.item();
      it.mesh = p.mesh; it.x = x + ox * c - oz * n; it.y = y + oy; it.z = z + ox * n + oz * c; it.yaw = yaw + P.yaw; it.pitch = P.pitch; it.roll = P.roll; it.s = P.s * s; it.sy = P.sy; it.wake = wake; it.glow = P.glow;
    } const l = def.light; if (l && light > 0) { const q = light * Math.min(2, glow), o = l.x || 0; this.light(x + o * c, y + l.y * s, z + o * n, l.r * q, l.g * q, l.b * q, l.radius); }
  }
  propLight(def, x, z, yaw, wake, boost = 1) { const l = def?.light; if (!l || wake < 0.02) return; const k = wake * boost, ox = l.x ?? (def === PROPS.lamp ? 1.15 : 0), oz = l.z || 0, c = Math.cos(yaw), s = Math.sin(yaw); this.light(x + ox * c - oz * s, l.y, z + ox * s + oz * c, l.r * k, l.g * k, l.b * k, l.radius); }
  car(def, c, a, o = {}) { // c: sim car (or any {x,z,h,...}), a: interpolation 0..1
    const x = lerp(c.px, c.x, a), z = lerp(c.pz, c.z, a), y = lerp(c.py || 0, c.y || 0, a), h = c.ph + wrap(c.h - c.ph) * a, roll = lerp(c.proll || 0, c.roll || 0, a), pitch = lerp(c.ppitch || 0, c.pitch || 0, a), C = Math.cos(h), N = Math.sin(h);
    const b = this.item(); b.mesh = def.body; b.x = x; b.z = z; b.y = y + Math.abs(roll) * 0.12 + 0.01; b.yaw = h; b.pitch = pitch; b.roll = roll; b.wake = o.wake ?? clamp01(0.5 + (c.brake || 0) + (c.drift || 0) * 0.5); b.tint = o.tint || null; b.sy = o.sy || 1;
    const w = def.wheels; for (let i = 0; i < w.length; i++) { const q = w[i], it = this.item(); it.mesh = def.wheel; it.x = x + q[0] * C - q[2] * N; it.z = z + q[0] * N + q[2] * C; it.y = y * 0.85 + q[1] * (o.sy || 1); it.yaw = h + (i < 2 ? (c.steer || 0) * 0.5 : 0); it.pitch = -(c.spin || 0) % TAU; it.tint = o.tint || null; }
    this.cx = x; this.cz = z; this.cy = y; this.ch = h; this.croll = roll; this.cpitch = pitch;
    const H = this.S.headlight; H.x = x + C * 0.9; H.z = z + N * 0.9; H.h = h; H.on = o.head ?? 1; const p = this.S.carPush; p.x = x; p.z = z; p.vx = c.vx || 0; p.vz = c.vz || 0; p.r = o.wake2 ?? 1.7;
  }
  catDef(k, pose) { if (ART.catDef) return ART.catDef(k.coat, pose); return PROPS['cat_' + pose] || PROPS.cat; }
  cat(k, carDef, t) {
    const roof = carDef.seat ? carDef.seat : [0, carDef.roof || 1.1, 0], C = Math.cos(this.ch), N = Math.sin(this.ch), r = this.croll;
    const sx = this.cx + roof[0] * C - (roof[2] - Math.sin(r) * -roof[1]) * N * 1, sz = this.cz + roof[0] * N + (roof[2] - Math.sin(r) * -roof[1]) * C, sy = this.cy + roof[1] + roof[0] * this.cpitch;
    if (k.state === 0 || k.t < 0) { this.prop(this.catDef(k, 'loaf'), k.x, 0, k.z, k.h, t, 0, { scale: 1 + Math.sin(t * 1.7) * 0.015 }); return; }
    if (k.state === 1) { const u = clamp01(k.t / 0.7), e = u * u * (3 - 2 * u); this.prop(this.catDef(k, 'sit'), lerp(k.x, sx, e), lerp(0, sy, e) + Math.sin(u * Math.PI) * 2.4, lerp(k.z, sz, e), k.h + wrap(this.ch - k.h) * e, t, 1, { pitch: Math.cos(u * Math.PI) * 0.5 }); return; }
    const land = Math.exp(-k.t * 6) * Math.sin(k.t * 26) * 0.18; this.prop(this.catDef(k, 'sit'), sx, sy, sz, this.ch, t, 1, { roll: r + k.lean, pitch: this.cpitch * 0.7 + land, scale: 1 });
  }
  world(W, a, t, carDef, o = {}) {
    const S = this.S, L = W.lot;
    o = this.opt || (this.opt = { wake2: 1.7 }); o.wake2 = 1.8 + 1.7 * smooth(0.12, 0.55, W.cover.share); // the fuller the lot, the wider the path the car parts, so car and tail stay readable
    this.car(carDef, W.car, a, o);
    const H = W.heart, stir = H.wake > 0 ? H.wake : Math.max(clamp01((W.heartReady ? 0.16 + 0.1 * Math.sin(t * 2.6) + 0.06 * Math.sin(t * 11) : 0) + H.stir * 0.22 * (0.6 + 0.4 * Math.sin(t * 31))), W.fun.projector && H.type === 'screen' ? 0.62 * smooth(0, 0.5, W.fun.projector.show) : 0);
    const hd = PROPS[H.type]; this.prop(hd, H.x, 0, H.z, H.h, t, stir, H); this.propLight(hd, H.x, H.z, H.h, stir);
    const town = 0.16 + 0.5 * W.shownGlow + 0.34 * H.wake; // buildings brighten with the night
    for (let i = 0; i < W.props.length; i++) { const p = W.props[i]; if (p.run) { this.toy('horse', p.x, p.bob, p.z, p.h, p.stride, 1, p.caught, 1.15, 0.6); continue; } if (p.built) { this.toy('snowpal', p.x, 0, p.z, p.h, t, 1, clamp01(p.age / 2.6), p.scale, clamp01(p.age - 1.8)); continue; } const d = PROPS[p.type], w = p.sleeper ? p.wake : p.src.lit ? 1 : town, f = p.sleeper && p.wake < 1 && p.wake > 0 ? (Math.sin(p.wake * 60) > -0.3 ? 1 : 0.25) : 1, e = w * f; this.prop(d, p.x, 0, p.z, p.h, t + i * 1.7, e, p); this.near(p, d, e * (p.sleeper || p.src.lit ? 1 : 0.7)); }
    for (let i = 0; i < W.toys.length; i++) {
      const q = W.toys[i], d = PROPS[q.type]; if (!d) continue; const x = lerp(q.px, q.x, a), z = lerp(q.pz, q.z, a), y = lerp(q.py, q.y, a);
      if (q.type === 'snowball') { const it = this.item(), p = TOYS.snowball.parts[0]; animateToy(p.anim, p, t, 1, 0, this.tmp); it.mesh = p.mesh; it.x = x; it.z = z; it.y = y + q.r; it.yaw = q.dir; it.pitch = -q.roll; it.s = q.r; it.wake = q.r > 0.92 ? 1 : 0.4; it.glow = this.tmp.glow; }
      else if (q.k.roll) { const it = this.item(); it.mesh = d.parts[0].mesh; const r = q.k.r, off = d.parts[0].offset; it.yaw = q.dir; it.pitch = -q.roll; if (off[1] > 0.1 || d.centred) { it.x = x; it.y = y + off[1]; it.z = z; } else { const sp = Math.sin(q.roll), cp = Math.cos(q.roll); it.x = x - Math.cos(q.dir) * sp * r; it.z = z - Math.sin(q.dir) * sp * r; it.y = y + r - cp * r; } }
      else if (q.k.tip && q.tip > 0.001) { const b = q.k.base, s = Math.sin(q.tip), c = Math.cos(q.tip), px = b - b * c; this.prop(d, x + Math.cos(q.dir) * px, y + b * s, z + Math.sin(q.dir) * px, q.dir, t, 0, { pitch: -q.tip }); }
      else this.prop(d, x, y, z, q.k.tip ? q.dir : q.h, t, 0);
    }
    for (let i = 0; i < W.brooms.length; i++) { const b = W.brooms[i], x = lerp(b.px, b.x, a), z = lerp(b.pz, b.z, a), h = b.ph + wrap(b.h - b.ph) * a; this.prop(PROPS.broom, x, Math.abs(Math.sin(t * 9 + i)) * 0.03 * (b.love > 0 ? 3 : 1), z, h, t + i, b.love > 0 ? 1 : 0.35, { roll: Math.sin(t * 7 + i) * 0.03, pitch: b.dizzy > 0 ? Math.sin(t * 20) * 0.08 : 0 }); if (b.love > 0) this.light(x, 0.9, z, 1.6, 0.7, 0.9, 6); }
    if (W.cat) this.cat(W.cat, carDef, t);
    this.commonLights(); S.trail = W.trail; const m = W.motes; S.motes = m;
    if (H.type === 'lighthouse') { const B = S.beam, l = hd?.light; B.x = H.x; B.z = H.z; B.y = hd?.beamY || 12; B.angle = this.beamAngle(hd, t, H.wake) + H.h; B.on = smooth(0.35, 1, H.wake); }
    S.screenLight = H.type === 'screen' ? H.wake : 0; const F = W.fun;
    if (F.projector) {
      const P = F.projector, q = S.spot, bz = W.hz + 3.4, ang = Math.atan2(P.z - bz, P.x), k = P.show > 0 ? clamp01((4.5 - P.show) / 1.2) % 1 : 0; q.x = P.x; q.z = P.z; q.r = P.r; q.on = W.heartWoken ? 0 : P.on; const ground = L.skyline !== 'city' && L.skyline !== 'sea'; q.sx = ground ? Math.cos(ang) * 1.2 : undefined; q.sy = ground ? 4.4 : undefined; q.sz = ground ? bz + Math.sin(ang) * 1.2 : undefined; // no ground past the edge of a roof or a quay
      if (ground) this.toy('projector', 0, 0, bz, Math.PI, t, 1, k, 1, 0.8); if (ground) this.toy('projhead', 0, 0, bz, ang, t, q.on, k, 1, q.on); if (H.type === 'screen') S.screenLight = Math.max(S.screenLight, smooth(0, 0.5, P.show) * (0.85 + 0.1 * Math.sin(t * 23)));
      if (ground) for (let i = 0; i < 6; i++) { const x = (i < 3 ? -26 + i * 8 : 10 + (i - 3) * 8), u = P.n >= 3 ? clamp01((P.sinceThree - i * 0.12) / 1.8) : 0; this.toy('flashcar', x, 0, W.hz + 3.2, -Math.PI / 2, t, 1, u, 1, u > 0 ? 1.4 : 0); }
    }
    if (F.vents) for (const v of F.vents.v) this.toy('vent', v.x, 0, v.z, 0, t + v.x, 1, v.pop > 0 ? 1 - v.pop : 0, 1.12, (v.ridden ? 1 : 0.7 + 0.3 * Math.sin(t * 2.4 + v.x)) + v.pop * 1.5);
    if (F.fog) {
      S.mist = F.fog.mist * (1 - H.wake); let n = 0; const put = (x, z, r) => { if (n < S.mistGlow.length) { const g = S.mistGlow[n++]; g.x = x; g.z = z; g.r = r; } }; for (const s of W.sleepers) if (!s.woken) put(s.x, s.z, 3.4); if (W.cat && W.cat.state === 0) put(W.cat.x, W.cat.z, 2.6);
      for (const l of F.fog.lamps) { this.toy('foglamp', l.x, 0, l.z, l.h, t + l.x, l.found ? clamp01(l.age * 2) : 0, l.found ? clamp01(l.age / 1.5) : 0, 1, l.found ? 1 : 0); if (!l.found) put(l.x, l.z, 2.4); } S.nMistGlow = n;
    }
  }
  beamAngle(def, t, wake) { const p = def?.parts.find(q => q.anim === 'lens'); if (!p) return t * 0.7; const P = this.tmp; animatePart('lens', p, t, wake, P); return P.yaw; }
  // Keep lamps closest to the picture when there are more lights than slots.
  near(p, d, w) { const c = this.S.cam; if (Math.abs(p.x - c.tx) > 44 || Math.abs(p.z - c.tz) > 60) return; this.propLight(d, p.x, p.z, p.h, w, 1 + (p.pop || 0) * 1.5); }
  commonLights() {
    const N = this.S.nLights; if (N >= MAX_LIGHTS - 3) this.S.nLights = MAX_LIGHTS - 3; const C = Math.cos(this.ch), Z = Math.sin(this.ch); this.light(this.cx - C * 1.5, 0.5, this.cz - Z * 1.5, 1.3, 0.16, 0.08, 4.5);
    for (const f of this.flashes) if (f.t < f.dur) { const k = 1 - f.t / f.dur, q = k * k; this.light(f.x, f.y, f.z, f.r * q, f.g * q, f.b * q, f.radius); }
  }
  tick(dt) { for (const f of this.flashes) f.t += dt; }
}
