// Pooled craft particles, driven by bus events.
import { bus } from '../bus.js';
import { calm } from '../calm.js';
import { M } from './sprites.js';
import { KIND, KIND_COL } from './theme.js';
import { TAU, clamp, hex } from './gl.js';
const CAP = 460, C = 14; // x y vx vy life max size rot vr r g b seed grav
const WATER = hex('#7fd0c8'), FOAM = hex('#eef6f0'), CREAM = hex('#fff1d2'), GOLD = hex('#f4c361'), PINK = hex('#ee7f78'), HOT = hex('#ff9a3c'), LAVA = hex('#e8532a'), SOIL = hex('#9c6a4a');
const WOOL = hex('#cdb7a8'), GREENS = hex('#8ec25e');
const FELT = ['#ef7d4f', '#f4c361', '#7fa65a', '#3fa7a6', '#e9836f', '#f6e7cb'].map(hex);
export class Fx {
  constructor() {
    this.d = new Float32Array(CAP * C); this.m = new Uint8Array(CAP); this.head = 0; this.live = 0; this.shake = 0; this.S = 1; this.off = [];
    const on = (n, f) => this.off.push(bus.on(n, (e) => f(e || {})));
    on('land', (e) => this.land(e)); on('smoosh', (e) => this.smoosh(e)); on('splash', (e) => this.splash(e.x, e.y, e.size || 1)); on('steam', (e) => this.steam(e.x, e.y, 7));
    on('lap', (e) => { this.ring(e.x, e.y, 16, CREAM, 0.45); this.knots(e.x, e.y, 5 + Math.min(4, e.n || 1), 46, CREAM); });
    on('compound', (e) => { }); on('sprout', (e) => this.knots(e.x, e.y, 2, 16, hex('#cfe39a'), 0.6));
    on('resident', (e) => { this.ring(e.x, e.y, 20, CREAM, 0.6); this.knots(e.x, e.y, 9, 50, GOLD); }); on('wishGranted', (e) => { this.hearts(e.x, e.y, 7); this.knots(e.x, e.y, 10, 70, GOLD); });
    on('moon', (e) => { this.ring(e.x, e.y, 34, GOLD, 0.8); this.knots(e.x, e.y, 14, 80, CREAM); }); on('poke', (e) => { this.ring(e.x, e.y, 13, CREAM, 0.35); this.hearts(e.x, e.y, 2); });
    on('flick', (e) => this.flick(e)); on('eruption', (e) => this.eruption(e.x, e.y)); on('fullGrown', () => this.confetti(130)); on('stage', (e) => { const R = e.r || 60; this.ring(0, 0, R * 1.5, CREAM, 0.9); this.ring(0, 0, R * 1.9, GOLD, 1.15); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; this.knots(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, 2, 46, i & 1 ? GOLD : CREAM); } this.confetti(30); });
    on('newPlanet', () => this.clear());
    on('hoop', (e) => this.hoop(e)); on('spot', (e) => this.bloom(e)); on('bop', (e) => this.bop(e.x, e.y)); on('nibble', (e) => this.nibble(e.x, e.y, 7)); on('goal', () => { const R = this.R || 80; this.ring(0, 0, R * 1.45, GOLD, 0.9); this.confetti(26); });
  }
  clear() { this.d.fill(0); this.live = 0; }
  // short ends of snapped thread
  snips(x, y, n, sp, c, dir, spread = Math.PI) { for (let i = 0; i < n; i++) { const a = dir + (Math.random() - 0.5) * 2 * spread, v = sp * (0.4 + 0.8 * Math.random()); this.add(M.stem, x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 8, Math.cos(a) * v, Math.sin(a) * v, 0.5 + Math.random() * 0.45, 3.6 + Math.random() * 3, c, 0, undefined, (Math.random() - 0.5) * 16); } }
  hoop(e) { const n = Math.min(e.streak || 1, 8), c = e.gold ? GOLD : CREAM; this.snips(e.x, e.y, 12, 120, c, 0); this.snips(e.x, e.y, 6, 95, e.gold ? CREAM : PINK, 0); this.ring(e.x, e.y, 18 + n * 1.6, c, 0.5); this.knots(e.x, e.y, 3 + n + (e.gold ? 8 : 0), 70 + n * 6, GOLD, 0.8); }
  bloom(e) { const c = KIND_COL[KIND[e.kind] ?? 0], a = Math.atan2(e.y, e.x); this.ring(e.x, e.y, 26, c, 0.6); this.ring(e.x, e.y, 40, CREAM, 0.85); for (let i = 0; i < 18; i++) { const b = a + (Math.random() - 0.5) * 2.4, v = 60 + Math.random() * 90, q = [c, PINK, CREAM, GOLD][i % 4]; this.add(M.leaf, e.x, e.y, Math.cos(b) * v, Math.sin(b) * v, 1.0 + Math.random() * 0.8, 6 + Math.random() * 4, q, 60, b, (Math.random() - 0.5) * 7); } this.knots(e.x, e.y, 10, 90, GOLD, 0.95); this.hearts(e.x, e.y, 3); }
  bop(x, y) { this.ring(x, y, 17, CREAM, 0.42); this.burst(M.crumb, x, y, 14, 100, 0.9, 3.4, WOOL, 60, Math.PI); this.snips(x, y, 6, 90, CREAM, 0); this.knots(x, y, 6, 74, GOLD, 0.7); }
  nibble(x, y, n) { this.burst(M.crumb, x, y, n, 34, 0.7, 2.1, GREENS, 120, 1.2); }
  dispose() { for (const f of this.off) f(); this.off.length = 0; }
  add(mode, x, y, vx, vy, max, size, c, grav = 0, rot = Math.random() * TAU, vr = 0) {
    if (!(x === x && y === y)) return; // unknown position
    if (calm() && mode !== M.ring && mode !== M.heart) { if (mode === M.glow || Math.random() < 0.6) return; vx *= 0.55; vy *= 0.55; vr *= 0.4; } // calmer motion: fewer, slower, and nothing that flashes
    const i = this.head; this.head = (i + 1) % CAP; const o = i * C, d = this.d; this.m[i] = mode;
    d[o] = x; d[o + 1] = y; d[o + 2] = vx; d[o + 3] = vy; d[o + 4] = max; d[o + 5] = max; d[o + 6] = size; d[o + 7] = rot; d[o + 8] = vr; d[o + 9] = c[0]; d[o + 10] = c[1]; d[o + 11] = c[2]; d[o + 12] = Math.random(); d[o + 13] = grav;
  }
  burst(mode, x, y, n, sp, max, size, c, grav, spread = Math.PI, dir = Math.atan2(y, x)) {
    for (let i = 0; i < n; i++) { const a = dir + (Math.random() - 0.5) * 2 * spread, v = sp * (0.35 + 0.75 * Math.random()), k = 0.9 + Math.random() * 0.2; this.add(mode, x, y, Math.cos(a) * v, Math.sin(a) * v, max * (0.6 + Math.random() * 0.6), size * (0.55 + Math.random() * 0.75), [c[0] * k, c[1] * k, c[2] * k], grav, undefined, (Math.random() - 0.5) * 9); }
  }
  ring(x, y, size, c, max = 0.5) { this.add(M.ring, x, y, 0, 0, max, size, c, 0, 0); }
  knots(x, y, n, sp, c, max = 0.8) { this.burst(M.sparkle, x, y, n, sp, max, 3.9, c, 0, Math.PI); }
  hearts(x, y, n) { const a = Math.atan2(y, x); for (let i = 0; i < n; i++) this.add(M.heart, x + (Math.random() - 0.5) * 20, y + (Math.random() - 0.5) * 12, Math.cos(a) * 14 + (Math.random() - 0.5) * 44, Math.sin(a) * 10 - 22 - Math.random() * 20, 1.1 + Math.random() * 0.5, 4.6 + Math.random() * 2.8, PINK, 0, (Math.random() - 0.5) * 0.5, 0); }
  steam(x, y, n) { const a = Math.atan2(y, x); for (let i = 0; i < n; i++) { const b = a + (Math.random() - 0.5) * 1.5, v = 16 + Math.random() * 26; this.add(M.cotton, x + (Math.random() - 0.5) * 10, y + (Math.random() - 0.5) * 10, Math.cos(b) * v, Math.sin(b) * v, 0.8 + Math.random() * 0.7, 6 + Math.random() * 5.5, FOAM, 0, undefined, (Math.random() - 0.5) * 0.8); } }
  splash(x, y, s) { s = clamp(s, 0.3, 3); this.burst(M.drop, x, y, Math.round(7 + 7 * s), 62 + 38 * s, 1.3, 2.5 + 0.6 * s, WATER, 190, 0.85); this.burst(M.crumb, x, y, Math.round(4 * s), 44 + 20 * s, 0.7, 1.7, FOAM, 170, 1.2); this.ring(x, y, 12 + 8 * s, FOAM, 0.5); }
  land(e) {
    const c = KIND_COL[KIND[e.kind] ?? 0], p = clamp(e.power ?? 0.6, 0.2, 1.4), t = e.tier || 1;
    if (e.onWater) this.splash(e.x, e.y, 0.7 + t * 0.4); else { this.burst(M.crumb, e.x, e.y, Math.round(6 + t * 4 * p), 58 + 44 * p, 1.2, 3.1 + t * 0.55, c, 210, 1.15); this.burst(M.crumb, e.x, e.y, 5 + t, 46 + 30 * p, 1.0, 2.4, SOIL, 210, 1.3); }
    this.ring(e.x, e.y, 14 + t * 7, CREAM, 0.5);
    if (e.kind === 'ice') this.knots(e.x, e.y, 4, 40, hex('#dff3f0'), 0.7); if (e.kind === 'star') this.knots(e.x, e.y, 14, 90, GOLD, 1); if (e.kind === 'ember') this.burst(M.glow, e.x, e.y, 5, 40, 0.7, 13, HOT, 90, 1.2);
    if (e.laps) this.knots(e.x, e.y, 3 + e.laps * 2, 60 + e.laps * 9, CREAM, 0.9);
  }
  smoosh(e) { const c = KIND_COL[KIND[e.kind] ?? 0], t = e.tier || 1; this.ring(e.x, e.y, 16 + t * 7, CREAM, 0.45); this.burst(M.crumb, e.x, e.y, 9 + t * 2, 74, 0.7, 3.2, c, 40, Math.PI); this.knots(e.x, e.y, 5 + (e.chain || 0) * 3, 66, e.a === e.b ? CREAM : GOLD, 0.75); if (e.kind === 'cloud') this.steam(e.x, e.y, 6); }
  flick(e) { this.ring(e.x, e.y, 12, CREAM, 0.3); this.burst(M.crumb, e.x, e.y, 4, 38, 0.5, 2.2, KIND_COL[KIND[e.kind] ?? 0], 0, Math.PI); }
  eruption(x, y) { this.burst(M.crumb, x, y, 16, 120, 1.6, 4.2, LAVA, 200, 0.42); this.burst(M.glow, x, y, 9, 110, 1.3, 15, HOT, 190, 0.4); this.steam(x, y, 6); this.ring(x, y, 24, HOT, 0.6); }
  confetti(n) { const R = this.R || 80; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 190, r = R * (0.85 + Math.random() * 0.3); this.add(M.scrap, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * v, Math.sin(a) * v - 60, 2.4 + Math.random() * 2.2, 3.6 + Math.random() * 3.2, FELT[i % 6], -1, undefined, (Math.random() - 0.5) * 8); } }
  update(dt, world) {
    const d = this.d, R = this.R = world.planet.R, P = world.planet; let live = 0;
    for (let i = 0; i < CAP; i++) {
      const o = i * C; if (d[o + 4] <= 0) continue; live++; d[o + 4] -= dt; const g = d[o + 13]; const x = d[o], y = d[o + 1], r = Math.hypot(x, y) || 1;
      if (g > 0) { d[o + 2] -= x / r * g * dt; d[o + 3] -= y / r * g * dt; } else if (g < 0) { d[o + 3] += 58 * dt; d[o + 2] += Math.sin(d[o + 4] * 5 + d[o + 12] * 9) * 40 * dt; }
      const dr = Math.exp(-dt * (g > 0 ? 0.5 : g < 0 ? 1.5 : this.m[i] === M.sparkle ? 4.2 : 1.7)); d[o + 2] *= dr; d[o + 3] *= dr; d[o] += d[o + 2] * dt; d[o + 1] += d[o + 3] * dt; d[o + 7] += d[o + 8] * dt;
      if (g > 0 && this.m[i] !== M.glow && d[o + 2] * x + d[o + 3] * y < 0) { let k = Math.round((Math.atan2(y, x) - P.spin) / TAU * 512) & 511; const top = P.ground[k] + P.water[k] + P.disp[k]; if (r < top + 0.5) { d[o + 2] = d[o + 3] = 0; d[o + 13] = 0; d[o + 8] = 0; d[o + 4] = Math.min(d[o + 4], 0.16); d[o + 5] = Math.max(d[o + 5], 0.4); } }
    }
    this.live = live;
  }
  emit(spr) {
    if (!this.live) return; const d = this.d;
    for (let i = 0; i < CAP; i++) {
      const o = i * C, life = d[o + 4]; if (life <= 0) continue; const m = this.m[i], k = 1 - life / d[o + 5], c = COL; c[0] = d[o + 9]; c[1] = d[o + 10]; c[2] = d[o + 11]; const x = d[o], y = d[o + 1], s = d[o + 6], sd = d[o + 12];
      const out = clamp(life / 0.18), pop = Math.min(1, k * 7);
      if (m === M.crumb) spr.shape(m, x, y, s * 1.45 * out, s * 1.45 * out, d[o + 7], c, 1, sd);
      else if (m === M.drop) { const v = Math.hypot(d[o + 2], d[o + 3]); spr.shape(m, x, y, s * 1.7 * out, s * 1.7 * out * (1 + Math.min(0.7, v * 0.005)), Math.atan2(d[o + 3], d[o + 2]) - Math.PI / 2, c, 0.95, sd); }
      else if (m === M.ring) { const e = 1 - Math.pow(1 - k, 2.4), z = s * (0.5 + 1.0 * e); spr.shape(m, x, y, z * 2, z * 2, sd * 6 + k * 0.5, c, clamp((1 - k) * 2.2) * 0.9, clamp(1.15 / z, 0.02, 0.12) * (1 - k * 0.45), Math.max(8, Math.round(z * 0.75))); }
      else if (m === M.cotton) { const z = s * (0.7 + 0.75 * k) * Math.min(1, k * 5 + 0.3) * (k > 0.6 ? 1 - (k - 0.6) * 1.6 : 1); spr.shape(m, x, y, z * 2, z * 2, d[o + 7], c, clamp((1 - k) * 2.4), sd); }
      else if (m === M.sparkle) { const z = s * Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI) * 1.7; if (z > 0.1) spr.shape(m, x, y, z * 2, z * 2, d[o + 7] * 0.4, c, 1); }
      else if (m === M.scrap) { const fl = Math.cos(d[o + 7] * 1.3 + sd * 9); spr.shape(m, x, y, s * 2, s * 2 * (0.25 + 0.75 * Math.abs(fl)), d[o + 7], c, clamp(life / 0.5), sd, 0.4 + 0.6 * Math.abs(fl)); }
      else if (m === M.heart) { const z = s * (pop < 1 ? pop * 1.15 : 1 + 0.15 * Math.max(0, 1 - k * 4)); spr.shape(m, x + Math.sin(k * 9 + sd * 6) * 2.5, y, z * 2, z * 2, d[o + 7] + Math.sin(k * 8 + sd * 9) * 0.2, c, clamp(life / 0.3)); }
      else if (m === M.stem) spr.shape(m, x, y, s * 0.30 * out, s * 1.5 * out, d[o + 7], c, clamp(life / 0.2));
      else if (m === M.leaf) spr.shape(m, x, y, s * 1.7 * out, s * 1.05 * out, d[o + 7], c, 1);
      else if (m === M.glow) spr.shape(m, x, y, s * 2 * out, s * 2 * out, 0, c, 0.8 * (1 - k), 0, 0, 1);
    }
  }
}
const COL = [0, 0, 0];
