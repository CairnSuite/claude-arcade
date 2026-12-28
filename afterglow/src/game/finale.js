import { clamp01, easeInOut, easeOut, lerp, smooth } from '../sim/math.js';
import { pose, mixPose, fit } from './camera.js';
// Heart loop -> slow, the rain hangs -> the heart wakes -> a wave wakes the lot -> crane up -> shutter.
const FREEZE = 0, WAKE = 0.95, PEAK = WAKE + 3.3, CRANE = 6.7, TOP = 9.4, SHUT = 9.75, END = 10.7;
// Where the camera kneels for each heart: how far, how high it looks, how wide the thing is.
const HERO = {
  sign: { y: 4.6, w: 9, h: 13, pitch: 6, yaw: 0.35 }, screen: { y: 5, w: 20, h: 14, pitch: 7, yaw: 0.16 }, ferris: { y: 7, w: 18, h: 19, pitch: 5, yaw: 0.42 }, lighthouse: { y: 7, w: 12, h: 18, pitch: 5, yaw: -0.3 }, balloon: { y: 6, w: 14, h: 17, pitch: 8, yaw: 0.3, lift: 5 }, pine: { y: 6, w: 12, h: 17, pitch: 6, yaw: -0.25 },
};
export class Finale {
  constructor(g, dawn = false) { this.g = g; this.t = dawn ? CRANE - 0.2 : 0; this.dawn = dawn; this.done = {}; this.wave = 0; this.o = pose(); this.a = pose(); this.b = pose(); this.over = false; const H = g.W.heart; this.waves = g.W.sleepers.filter(s => !s.woken).map(s => ({ s, d: Math.hypot(s.x - H.x, s.z - H.z) })); }
  once(k, at, f) { if (!this.done[k] && this.t >= at) { this.done[k] = true; f(); } }
  skip() { if (this.t < CRANE) this.t = CRANE; else if (this.t < TOP) this.t = TOP; }
  step(dt) {
    const g = this.g, W = g.W, H = W.heart, r = g.r, S = g.S, A = g.A; this.t += dt; const t = this.t;
    if (!this.dawn) {
      this.once('freeze', FREEZE, () => { A.play('freeze'); });
      this.once('wake', WAKE, () => { A.play('heartWake'); r.shockwave(H.x, H.z, { color: g.gold, speed: 9, strength: 0.5 }); g.buzz([18, 60, 26]); });
      this.once('peak', PEAK, () => { r.shockwave(H.x, H.z, { color: g.gold, speed: 21, strength: 1.4 }); if (!g.calm) S.flash = 0.32; g.scene.flash(H.x, H.z, g.gold, 5, 40, 2.2); g.rig.jolt(0.5); g.buzz([40, 30, 60]); r.burst('spark', H.x, 5, H.z, { n: 60, color: g.gold, speed: 9, size: 1.2 }); r.burst('petal', H.x, 6, H.z, { n: 50, color: g.flower(1), speed: 7, size: 1.2 }); this.flowers(); });
      S.weather.freeze = smooth(0, 0.9, t); H.wake = Math.max(H.wake, clamp01((t - WAKE) / 4));
      if (t > PEAK) { this.wave = (t - PEAK) * 21; for (const w of this.waves) if (!w.on && this.wave > w.d) { w.on = true; w.s.woken = true; w.s.pop = 1; A.play('wake', { pan: g.pan(w.s.x), power: 0.5 }); } }
      S.garden = lerp(g.garden, 1, smooth(PEAK - 0.2, PEAK + 2.4, t));
    } else S.garden = lerp(g.garden, 1, smooth(CRANE - 0.2, TOP, t));
    this.once('crane', CRANE, () => A.play('gust', { power: 0.5 }));
    this.once('shutter', SHUT, () => { A.play('shutter', { power: 1 }); S.flash = g.calm ? 0.35 : 1; g.buzz(35); this.blob = r.photo(1600).catch(() => null); g.photoTaken(this.blob, this.dawn); });
    if (t > SHUT) S.fade = smooth(SHUT + 0.35, END - 0.1, t); if (t >= END && !this.over) { this.over = true; g.photoShown(this.dawn); }
  }
  flowers() { const W = this.g.W, H = W.heart; for (let ring = 0; ring < 4; ring++) { const p = [], n = 14 + ring * 8, R = 4 + ring * 3.6; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + ring, x = H.x + Math.cos(a) * R, z = H.z + Math.sin(a) * R; if (Math.abs(x) < W.hx - 1 && Math.abs(z) < W.hz - 1) p.push(x, z); } this.g.r.addFlowers(p, this.g.carDef.species, ring, ring * 0.18); } }
  pose(rig, from) {
    const g = this.g, W = g.W, H = W.heart, asp = rig.aspect, h = HERO[H.type] || HERO.sign, t = this.t, a = this.a, b = this.b, T = b;
    const push = smooth(0, CRANE, t); a.x = H.x; a.z = H.z; a.y = h.y + (h.lift || 0) * smooth(PEAK, CRANE, t) * 0.6; a.pitch = h.pitch + 2 * (1 - push); a.yaw = h.yaw * (H.x > W.hx * 0.45 ? 1 : H.x < -W.hx * 0.45 ? -1 : 1) * lerp(1.25, 0.8, push); a.fov = 38; a.dist = fit(h.w, h.h, 38, asp) * lerp(1.1, 0.96, push); a.sy = -0.06; a.roll = 0;
    T.x = 0; T.z = 0; T.y = 0; T.pitch = 88.5; T.yaw = 0; T.fov = 36; T.sy = 0; T.roll = 0; T.dist = fit(W.hx * 2 + 5, W.hz * 2 + 5, 36, asp);
    const u = smooth(0, 2.4, t), v = easeInOut(clamp01((t - CRANE) / (TOP - CRANE)));
    if (this.dawn || t > CRANE) return mixPose(this.dawn ? from : a, T, v, this.o); return mixPose(from, a, easeInOut(u), this.o);
  }
}
