// Pocket Planet renderer: wool, thread, clay, resin and cotton, back to front.
import { clayNoise, target, compiled, TAU, SUN, clamp, lerp, smooth, hex } from './gl.js';
import { THEMES, KIND, KIND_COL } from './theme.js';
import { Threads } from './threads.js';
import { Sprites, M } from './sprites.js';
import { Fabric } from './fabric.js';
import { Clay } from './clay.js';
import { Face } from './face.js';
import { Pocket } from './pocket.js';
import { Fx } from './fx.js';
import { ANIMS } from '../art/anims.js';
import { TINTS } from '../config.js';
import { calm } from '../calm.js';
import { COATS, HEAD } from '../art/coats.js';

const N = 512, WARM = hex('#ffc36b'), HOT = hex('#ff7a35'), FLY = hex('#ffe08a'), RAIN = hex('#a9d6dd');
const YARN = ['#e2694f', '#f0a04b', '#f5d06c', '#8dbb67', '#58aeb0', '#b98a9e'].map(hex), AUR = ['#8ff0c4', '#6fd6d6', '#f2b8c0'].map(hex);
const SEA = new Set(['coral_a', 'coral_b', 'kelp', 'fish']), SPROUT = new Set(['seed', 'meadow']);
const night = (a) => smooth(0.15, -0.75, Math.cos(a - SUN));
const BIG = 1.16, mod = (i) => i & (N - 1);

export function createRenderer(canvas, atlas) {
  const thr = new Threads(), spr = new Sprites(), fab = new Fabric(), clay = new Clay(), face = new Face(), pocket = new Pocket(), fx = new Fx();
  spr.atlas = atlas;
  let gl = null, ready = false, W = 1, H = 1, dpr = 1, sky = -1, theme = THEMES[0], dirty = true, time = 0, draws = 0;
  const view = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, w: 1, h: 1, px: 1, dpr: 1 }, flat = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, w: 1, h: 1, px: 1, dpr: 1 };
  const sand = new Float32Array(N), P = new Float32Array(600), trails = new Map();
  const st = { lip: 0, bow: 0, bowA: 0, aur: 0, aurA: 0, hand: '', pop: 1, nextPop: 1, next: '', kick: 0, kv: 0, hint: 0, bite: 0 };
  const boxes = []; for (let i = 0; i < 24; i++) boxes.push({ x0: 0, y0: 0, x1: 0, y1: 0, m: [], pl: false, on: false });
  // the clay colour the player chose, eased when it changes and laid over the sky's palette
  const hue = { body: [0, 0, 0], bodyAlt: [0, 0, 0], blush: [0, 0, 0] }, BLUSHK = [0.99, 0.80, 0.90], hoops = new Map(); let look = null, lastWorld = null, fresh = true;
  function dye(p, k) { const t = TINTS[p.tint] || TINTS[0], lift = t.body[0] + t.body[1] + t.body[2] < 1.8 ? 1.12 : 1; if (!look || look.of !== theme) { look = Object.create(theme); look.of = theme; look.body = hue.body; look.bodyAlt = hue.bodyAlt; look.blush = hue.blush; } for (let i = 0; i < 3; i++) { hue.body[i] += (Math.min(1, t.body[i] * lift) - hue.body[i]) * k; hue.bodyAlt[i] += (t.shade[i] - hue.bodyAlt[i]) * k; hue.blush[i] += (t.blush[i] * BLUSHK[i] - hue.blush[i]) * k; } }
  // a new planet starts with an empty sky: nothing sewn for the last one may linger
  function reset() { st.bow = st.aur = st.lip = st.kick = st.kv = st.hint = 0; st.hand = ''; st.nextPop = 1; st.tucked = false; trails.clear(); hoops.clear(); fx.clear(); face.reset(); fresh = true; }
  let quiet = false, drift = 0; const still = new Float32Array(N); // calmer motion: a slower clock for the sky and a smaller jelly
  const lay = { cx: 0, top: 0, hw: 0, nx: 0, ny: 0, nr: 0 };

  function init() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindVertexArray(null);
    const noise = clayNoise(gl); spr.tex = null; thr.init(gl); spr.init(gl, noise); fab.init(gl, noise); clay.init(gl, noise); face.init(gl, noise); pocket.init(gl, noise);
    dirty = true; ready = true;
  }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; });
  canvas.addEventListener('webglcontextrestored', () => { init(); });
  init();

  function setSky(i) { reset(); lastWorld = null; i = ((i % 6) + 6) % 6; if (i !== sky) { sky = i; theme = THEMES[i]; dirty = true; } }
  function resize(w, h, d) { d = Math.min(d || 1, 2); W = w; H = h; dpr = d; const cw = Math.max(1, Math.round(w * d)), ch = Math.max(1, Math.round(h * d)); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } dirty = true; }

  const surf = (p, i) => p.ground[i] + p.water[i] + p.disp[i];
  const top = (p, wa) => { let u = (wa - p.spin) / TAU; u = (u - Math.floor(u)) * N; const i = u | 0, f = u - i; return surf(p, mod(i)) * (1 - f) + surf(p, mod(i + 1)) * f; };

  // beaches: low ground within reach of the sea
  function beaches(p) {
    const w = p.water, g = p.ground, du = p.R * TAU / N, fall = Math.exp(-du / 7); let s = 0, lv = 0;
    for (let k = 0; k < N * 2; k++) { const i = mod(k), wet = clamp((w[i] - 0.25) / 1.2); if (wet >= s * fall) { s = wet; lv = g[i] + w[i]; } else s *= fall; if (k >= N) sand[i] = s * smooth(8, 2, g[i] - lv); }
    s = 0; for (let k = N * 2; k > 0; k--) { const i = mod(k), wet = clamp((w[i] - 0.25) / 1.2); if (wet >= s * fall) { s = wet; lv = g[i] + w[i]; } else s *= fall; if (k <= N) { const v = Math.max(sand[i], s * smooth(8, 2, g[i] - lv)); sand[i] = smooth(0.12, 0.62, v) * (1 - 0.85 * p.snow[i]); } }
  }

  const arcLine = (r, a0, a1, wob = 0, ph = 0) => { const n = clamp(Math.ceil(Math.abs(a1 - a0) / 0.07) + 1, 3, 120); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / (n - 1), q = r + (wob ? Math.sin(a * 23 + ph) * wob : 0); P[i * 2] = Math.cos(a) * q; P[i * 2 + 1] = Math.sin(a) * q; } return n; };
  const LS = { dash: 0, gap: 0, phase: 0, a0: 1, a1: 1, w0: 1, w1: 1, mode: 0, ox: 0, oy: 0 };
  let rich = 0; const BR = [0, 0, 0]; // the last stretch: threads catch the light and the sky fills with gold
  function sew(n, c, hw, dash, gap, phase, a0, a1, w0 = 1, w1 = 1, sh = 0.5, lift = 1) {
    if (rich > 0.01) { for (let i = 0; i < 3; i++) BR[i] = Math.min(1, c[i] * (1 + 0.22 * rich) + 0.05 * rich); c = BR; hw *= 1 + 0.18 * rich; }
    LS.dash = dash; LS.gap = gap; LS.phase = phase; LS.w0 = w0; LS.w1 = w1;
    if (sh > 0) { LS.mode = 1; LS.a0 = a0 * sh; LS.a1 = a1 * sh; LS.ox = hw * 0.8 * lift; LS.oy = hw * 1.15 * lift; thr.line(P, n, theme.shadow, hw * 1.9, LS); }
    LS.mode = 0; LS.a0 = a0; LS.a1 = a1; LS.ox = LS.oy = 0; thr.line(P, n, c, hw, LS);
  }

  // a big rock on its third lap starts to dream of being a moon: a stitched crescent that fills in by lap five
  function moonThread(o) {
    const d = Math.hypot(o.x, o.y) || 1, a = Math.atan2(o.y, o.x), v = Math.hypot(o.vx, o.vy) || 1, s = Math.max(9, o.r * 0.7), k = o.r * BIG * 1.42 + s + 3, cx = o.x - o.vx / v * k + o.x / d * s * 0.5, cy = o.y - o.vy / v * k + o.y / d * s * 0.5, f = clamp((o.laps - 3 + o.lapFrac) / 2), hw = Math.max(0.8, view.px * 1.6); let n = 0;
    const put = (x, y) => { const c = Math.cos(a + 0.5), q = Math.sin(a + 0.5); P[n * 2] = cx + (c * x - q * y) * s; P[n * 2 + 1] = cy + (q * x + c * y) * s; n++; };
    for (let i = 0; i <= 18; i++) { const b = 0.75 + (TAU - 1.5) * i / 18; put(Math.cos(b), Math.sin(b)); } for (let i = 1; i <= 12; i++) { const b = TAU - 1.13 - (TAU - 2.26) * i / 12; put(0.305 + Math.cos(b) * 0.754, Math.sin(b) * 0.754); }
    sew(n, BUTTER, hw, 3.6, 2.4, 0, 0.42, 0.42, 1, 1, 0.4); const m = Math.max(2, Math.round(n * f)); sew(m, BUTTER, hw * 1.7, 0, 0, 0, 1, 1, 1, 1, 0.5);
    for (let j = 1; j < 4 && f > 0; j++) { const q = 1 - j * 0.075, x = -j * 0.055; n = 0; for (let i = 0; i <= 18; i++) { const b = 1 + j * 0.16 + (TAU - 2 - j * 0.32) * i / 18; put(x + Math.cos(b) * q, Math.sin(b) * q); } sew(Math.max(2, Math.round(n * f)), BUTTER, s * 0.06, 0, 0, 0, 0.75, 0.75, 1, 1, 0); }
  }
  function backThreads(world) {
    const p = world.planet, rocks = world.rocks; let ring = 0;
    for (let k = 0; k < rocks.length; k++) {
      const o = rocks[k], t = o.trail, m = Math.min(t.length >> 1, 130); if (m < 2) continue;
      let s = trails.get(o.id); if (!s) { s = { x: o.x, y: o.y, len: 0, seen: 0 }; trails.set(o.id, s); }
      s.len += Math.hypot(o.x - s.x, o.y - s.y); s.x = o.x; s.y = o.y; s.seen = time;
      let n = 0, L = 0, lx = 0, ly = 0;
      for (let i = 0; i <= m; i++) {
        const x = i < m ? t[i * 2] : o.x, y = i < m ? t[i * 2 + 1] : o.y, a = i ? i - 1 : 0, b = Math.min(m - 1, i + 1); let tx = t[b * 2] - t[a * 2], ty = t[b * 2 + 1] - t[a * 2 + 1]; const l = Math.hypot(tx, ty) || 1;
        const q = 1 - i / m, w = q * q * q * 7 * Math.sin(i * 0.62 + time * 2.6 + o.seed * 9) + q * q * 1.6 * Math.sin(i * 0.95 - time * 3.1);
        if (n) L += Math.hypot(x - lx, y - ly); lx = x; ly = y; P[n * 2] = x - ty / l * w; P[n * 2 + 1] = y + tx / l * w; n++;
      }
      const c = KIND_COL[KIND[o.kind] || 0], mix = 0.28, cc = TMP; for (let i = 0; i < 3; i++) cc[i] = lerp(theme.thread[i], c[i], mix);
      const al = o.state === 'fly' ? 1 : 1 - (o.sink || 0); sew(n, cc, Math.max(0.95, view.px * 1.7) * (1 + 0.12 * o.tier), 6.4, 3.4, s.len - L, 0, 0.95 * al, 0.45, 1, 0.55);
    }
    for (let k = 0; k < rocks.length; k++) { const o = rocks[k]; if (o.state !== 'fly' || (!o.laps && o.lapFrac < 0.08)) continue; const r = o.r * BIG * 1.42, dir = Math.sign(o.x * o.vy - o.y * o.vx) || 1, a1 = Math.atan2(o.y, o.x), a0 = o.laps ? a1 - TAU * dir : a1 - dir * o.lapFrac * TAU, n = clamp(Math.ceil(Math.abs(a1 - a0) / 0.2) + 1, 3, 40); for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / (n - 1); P[i * 2] = o.x + Math.cos(a) * r; P[i * 2 + 1] = o.y + Math.sin(a) * r; } const per = TAU * r / Math.round(TAU * r / 6.4); sew(n, BUTTER, Math.max(0.8, view.px * 1.5), per * 0.64, per * 0.36, 0, o.laps ? 0.95 : 0.35, 0.95, 1, 1, 0.5); if (o.laps >= 3 && o.laps < 5 && o.tier >= 3) moonThread(o); }
    if (trails.size > 24) for (const [id, s] of trails) if (time - s.seen > 1) trails.delete(id);
    // laps get sewn round the planet
    let mx = 0; for (let i = 0; i < N; i += 8) mx = Math.max(mx, surf(p, i));
    for (let k = 0; k < rocks.length; k++) {
      const o = rocks[k]; if (o.state !== 'fly' || (!o.laps && o.lapFrac < 0.06)) continue; const dir = Math.sign(o.x * o.vy - o.y * o.vx) || 1, a = Math.atan2(o.y, o.x), c = KIND_COL[KIND[o.kind] || 0]; for (let i = 0; i < 3; i++) TMP[i] = lerp(theme.thread[i], c[i], 0.25);
      const full = Math.min(o.laps, 5), hw = Math.max(0.75, view.px * 1.4);
      for (let i = 0; i < full && ring < 9; i++, ring++) { const r = mx + 6 + ring * 3.4, per = TAU * r / Math.round(TAU * r / 8.4), n = arcLine(r, 0, TAU); sew(n, TMP, hw, per * 0.64, per * 0.36, time * 5 * dir, 0.68, 0.68, 1, 1, 0.5); }
      if (o.lapFrac > 0.03 && ring < 9) { const r = mx + 6 + ring * 3.4, a0 = a - dir * o.lapFrac * TAU, n = arcLine(r, a0, a); sew(n, TMP, hw, 5.4, 3, 0, 0.25, 0.85, 1, 1, 0.45); ring++; }
    }
  }

  function skyThreads(world, dt) {
    const p = world.planet; let best = null, bv = 0.12;
    for (let i = 0; i < world.clouds.length; i++) { const c = world.clouds[i], v = c.rain * smooth(-0.1, 0.5, Math.cos(c.a - SUN)); if (v > bv) { bv = v; best = c; } }
    if (best && st.bow < 0.02) st.bowA = best.a + (((best.seed * 7) | 0) % 2 ? 1 : -1) * 0.42;
    st.bow = clamp(st.bow + (best && Math.abs(Math.sin((best.a - st.bowA) / 2)) < 0.42 ? dt * 0.55 : -dt * 0.4));
    if (st.bow > 0.12) {
      const e = smooth(0, 1, st.bow), rr = p.R * 0.46 + 17, ca = Math.cos(st.bowA), sa = Math.sin(st.bowA), base = top(p, st.bowA) - 7;
      for (let k = 0; k < 6; k++) {
        const r = rr - k * 2.5, m = 40, leg = p.R - Math.sqrt(Math.max(0, p.R * p.R - r * r)) + 12, tot = leg * 2 + Math.PI * r; for (let i = 0; i < m; i++) { const d = tot * e * i / (m - 1), q = d < leg ? Math.PI : d > tot - leg ? 0 : Math.PI - (d - leg) / r, lx = Math.cos(q) * r, lu = Math.sin(q) * r * 0.94 + base + (d < leg ? d - leg : d > tot - leg ? tot - leg - d : 0); const fr = i > m - 4 && e < 0.98 && e > 0.3 ? Math.sin(time * 5 + k * 2) * (i - m + 4) * 0.5 : 0; P[i * 2] = ca * lu - sa * (lx + fr); P[i * 2 + 1] = sa * lu + ca * (lx + fr); }
        sew(m, YARN[k], 1.42, 0, 0, k * 3, 0.95 * Math.min(1, e * 3), 0.95 * Math.min(1, e * 3), 1, 1, k === 5 || k === 0 ? 0.4 : 0.18);
      }
    }
    let sx = 0, sy = 0, sw = 0; for (let i = 0; i < N; i += 4) { const a = p.spin + i / N * TAU, v = p.snow[i] * night(a); sx += Math.cos(a) * v; sy += Math.sin(a) * v; sw += v; }
    const want = smooth(5, 16, sw), wa = Math.atan2(sy, sx); if (st.aur < 0.02) st.aurA = wa; else st.aurA += Math.atan2(Math.sin(wa - st.aurA), Math.cos(wa - st.aurA)) * Math.min(1, dt * 0.6); st.aur += (want - st.aur) * Math.min(1, dt * 0.8);
    if (st.aur > 0.02) for (let k = 0; k < 3; k++) {
      const m = 46, span = 0.62 - k * 0.09, c = AUR[k]; for (let i = 0; i < m; i++) { const f = i / (m - 1) * 2 - 1, a = st.aurA + f * span + (k - 1) * 0.10, r = p.R + 30 + k * 10 + 5 * Math.sin(f * 5 + drift * 0.5 + k * 2) + 2.5 * Math.sin(f * 11 - drift * 0.7 + k); P[i * 2] = Math.cos(a) * r; P[i * 2 + 1] = Math.sin(a) * r; }
      LS.dash = LS.gap = 0; LS.phase = k * 40; LS.mode = 3; LS.ox = LS.oy = 0; LS.w0 = LS.w1 = 1; const h = 9 - k; LS.a0 = LS.a1 = st.aur * 0.9; const n0 = thr.n; thr.line(P, m, c, h, LS); fadeEnds(n0, m);
    }
  }
  const fadeEnds = (n0, m) => { const d = thr.d; for (let v = n0; v < thr.n; v++) { const f = (v - n0) / (thr.n - n0) * 2 - 1; d[v * 14 + 13] *= smooth(1, 0.45, Math.abs(f)); } };

  function shadows(world) {
    const R = world.planet.R; const off = 5 + R * 0.05;
    if (rich > 0.01) { // gold gathers round a planet that is nearly there
      spr.shape(M.glow, 0, 0, R * 4.6, R * 4.6, 0, WARM, 0.40 * rich * (1 + 0.12 * Math.sin(time * 1.7)), 0, 0, 1);
      for (let i = 0; i < 22; i++) { const j = i * 2.39996, on = clamp(rich * 24 - i), tw = 0.5 + 0.5 * Math.sin(drift * (1.3 + (i % 5) * 0.23) + i * 1.9), r = R + 34 + (i * 37 % 60), a = j + drift * 0.035, z = (10 + (i % 3) * 4) * (0.55 + 0.6 * tw) * on; if (on > 0) spr.shape(M.sparkle, Math.cos(a) * r, Math.sin(a) * r, z, z, i + drift * 0.3, i % 4 ? BUTTER : theme.thread, 0.35 + 0.6 * tw); }
    }
    for (let i = 0; i < world.rocks.length; i++) { const o = world.rocks[i]; if (o.state !== 'fly') continue; const d = o.r * 2.75; spr.shape(M.shadow, o.x + off + o.r * 0.3, o.y + off * 1.3 + o.r * 0.35, d, d, 0, theme.shadow, 0.78, 0.18); if (o.kind === 'ember') spr.shape(M.glow, o.x, o.y, o.r * 6, o.r * 6, 0, HOT, 0.42, 0, 0, 1); else if (o.kind === 'star') spr.shape(M.glow, o.x, o.y, o.r * 6.2, o.r * 6.2, 0, WARM, 0.36, 0, 0, 1); }
    for (let i = 0; i < world.moons.length; i++) { const m = world.moons[i], d = m.r * 2.8; spr.shape(M.shadow, Math.cos(m.a) * m.dist + off + m.r * 0.4, Math.sin(m.a) * m.dist + off * 1.4 + m.r * 0.4, d, d, 0, theme.shadow, 0.8, 0.18); }
    for (let i = 0; i < world.clouds.length; i++) { const c = world.clouds[i], r = R + c.alt, w = 40 * c.size * c.puff; spr.shape(M.shadow, Math.cos(c.a) * r + off * 1.3, Math.sin(c.a) * r + off * 2, w, w * 0.62, c.a + Math.PI / 2, theme.shadow, 0.6 * Math.min(1, c.size * 2), 0.05); }
  }

  function placeProp(world, q) {
    const p = world.planet, a = p.spin + q.a, i = mod(Math.round(q.a / TAU * N)), gr = p.ground[i] + p.disp[i] - q.sink; if (q.grow < 0.02) return;
    const x = Math.cos(a) * gr, y = Math.sin(a) * gr, rot = a + Math.PI / 2 + q.lean, nt = night(a), v = Math.abs(Math.floor(q.a * 977)), n = q.sprite; let s = q.size * q.grow;
    if (n === 'cabin_lit') { if (q.glow > 0.02) { spr.tex2(n, v, x, y, s, rot, q.flip, 1, 1, 1, q.glow, 0, 0.35, 0); const h = 5.5 * s; spr.shape(M.glow, x + Math.cos(a) * h, y + Math.sin(a) * h, 34 * s, 28 * s, 0, WARM, 0.34 * q.glow, 0, 0, 1); } return; }
    if (n === 'volcano_glow') { const g = q.glow; spr.tex2(n, 0, x, y, s, rot, false, 1, 1, 1, clamp(g), 0, 0.4, 0); spr.shape(M.glow, x + Math.cos(a) * 5, y + Math.sin(a) * 5, 52 * s, 52 * s, 0, HOT, 0.32 * g, 0, 0, 1); return; }
    const sea = SEA.has(n) && p.water[i] > 1; if (SEA.has(n) && spr.atlas) { const f = spr.atlas.frames[n]; if (f) s = Math.min(s, Math.max(0.25 * s, (p.water[i] * 1.04 + q.sink) / (f[0].uh * f[0].ay))); } const d = lerp(1.03, 0.96, nt);
    if (sea) spr.tex2(n, v, x, y, s, rot, q.flip, 0.80, 0.98, 0.98, 0.9, nt, 0); else spr.tex2(n, v, x, y, s, rot, q.flip, d, d, d, 1, nt * 0.92, 0);
    if (n === 'lighthouse' && q.glow > 0.02) {
      spr.tex2('lighthouse_lit', 0, x, y, s, rot, q.flip, 1, 1, 1, q.glow, 0, 0.3, 0); const f = spr.atlas && spr.atlas.frames.lighthouse, h = (f ? f[0].uh * f[0].ay * 0.80 : 22) * s, bx = x + Math.cos(a + q.lean) * h, by = y + Math.sin(a + q.lean) * h, sw = Math.sin(drift * 0.8) * 1.0;
      spr.shape(M.glow, bx, by, 30 * s, 30 * s, 0, WARM, 0.55 * q.glow, 0, 0, 1);
      for (let k = 0; k < 2; k++) { const b = a + Math.PI / 2 + sw + k * Math.PI, L = 62; spr.shape(M.glow, bx + Math.cos(b) * L * 0.42, by + Math.sin(b) * L * 0.42, L * 1.25, 13, b, WARM, 0.36 * q.glow, 0, 0, 1); }
    }
    if ((n === 'crystal_a' || n === 'crystal_b') && nt > 0.3) spr.shape(M.glow, x + Math.cos(a) * 4 * s, y + Math.sin(a) * 4 * s, 20 * s, 20 * s, 0, YARN[5], 0.22 * nt, 0, 0, 1);
    if (n === 'mushroom' && nt > 0.3) spr.shape(M.glow, x + Math.cos(a) * 3 * s, y + Math.sin(a) * 3 * s, 13 * s, 13 * s, 0, AUR[0], 0.18 * nt, 0, 0, 1);
  }
  function rabbits(world) { for (const m of world.moons) if (m.rabbit) { const r = m.dist + m.r * 0.93, a = m.a; spr.tex2('rabbit', ANIMS.rabbit ? ANIMS.rabbit.idle[Math.floor(time * 5) % ANIMS.rabbit.idle.length] : 0, Math.cos(a) * r, Math.sin(a) * r, 0.85, a + Math.PI / 2, false, 1, 1, 1, 1, night(a) * 0.8, 0); } }
  // another coat of wool and a small hat, for friends who have been round before
  function dress(c, f, x, y, s, rot, nt, al) {
    const k = typeof c.coat === 'number' ? c.coat : COATS.findIndex((q) => q.id === c.coat), C = COATS[k]; if (!C || !C.mix || !spr.has(c.type)) return; spr.coat(k);
    const hs = HEAD[c.type], h = hs && hs[Math.abs(f | 0) % hs.length]; if (!h || !C.acc) return; const flip = c.dir < 0, lx = (flip ? -h.x : h.x) * s, ly = h.y * s, ca = Math.cos(rot), sa = Math.sin(rot);
    spr.tex2(C.acc, 0, x + ca * lx - sa * ly, y + sa * lx + ca * ly, h.s * s, rot + (flip ? -h.rot : h.rot), flip, 1, 1, 1, al, nt, 0);
  }
  function placeCritter(world, c) {
    if (c.scale < 0.02) return; const p = world.planet, a = p.spin + c.a, r = top(p, a) + c.alt, x = Math.cos(a) * r, y = Math.sin(a) * r, nt = night(a), t = time + c.id * 1.37, A = ANIMS[c.type]; let f = c.frame;
    if (A) { const seq = c.sleep ? A.sleep : c.type === 'whale' ? A.idle : c.frame > 0 ? A.move : A.idle; f = c.sleep || c.type === 'whale' || c.frame === 0 ? seq[Math.floor(t * A.fps) % seq.length] : seq[c.frame % seq.length]; }
    const rot = a + Math.PI / 2 + c.lean, s = c.type === 'fish' ? c.scale * clamp(p.water[mod(Math.round(c.a / TAU * N))] / 9, 0.55, 1) : c.scale;
    if (c.type === 'firefly') { const b = nt * (0.55 + 0.45 * Math.sin(t * 3.1)); spr.tex2('firefly', f, x, y, s, rot, c.dir < 0, 1, 1, 1, 1, nt * 0.3, 0); if (c.coat) dress(c, f, x, y, s, rot, nt * 0.3, 1); spr.shape(M.glow, x, y, 19 * s, 19 * s, 0, FLY, 0.85 * b * s, 0, 0, 1); return; }
    const under = c.type === 'fish' && c.alt < 0; spr.tex2(c.type, f, x, y, s, rot, c.dir < 0, under ? 0.82 : 1, under ? 0.96 : 1, under ? 0.96 : 1, under ? 0.92 : 1, nt * (c.type === 'ufo' ? 0.3 : 0.88), 0);
    if (c.coat) dress(c, f, x, y, s, rot, nt * (c.type === 'ufo' ? 0.3 : 0.88), under ? 0.92 : 1);
    if (c.type === 'ufo') spr.shape(M.glow, x, y, 40, 26, a + Math.PI / 2, AUR[0], 0.25 + 0.1 * Math.sin(t * 6), 0, 0, 1);
    if (c.type === 'balloon' && nt > 0.1) spr.shape(M.glow, x + Math.cos(a) * 10, y + Math.sin(a) * 10, 34, 34, 0, WARM, 0.5 * nt, 0, 0, 1);
  }
  const BACKC = new Set(['whale', 'boat', 'bird', 'balloon', 'ufo', 'otter', 'narwhal', 'octopus', 'cat']);

  /* ---------- things to aim at ---------- */
  const WOOD = hex('#d9a066'), GILT = hex('#f7c04a'), LINEN = hex('#fdf1da'), POLE = hex('#c08a5a');
  // the far half of each hoop and its cloth go behind the rocks, the near half in front, so a throw really passes through
  function hoopSet(world, dt, front) {
    const H = world.hoops; if (!H) return;
    for (let i = 0; i < H.length; i++) {
      const h = H[i]; let s = hoops.get(h.id); if (!s) { s = { in: 0, tear: 0, out: 0, seen: 0 }; hoops.set(h.id, s); }
      if (!front) { s.seen = time; s.in = Math.min(1, s.in + dt * 2.6); if (h.state === 'threaded') s.tear = Math.min(1, s.tear + dt * 3.4); if (h.state !== 'open') s.out = clamp((h.t - (h.state === 'threaded' ? 0.30 : 0)) / 0.38); }
      const e = 1 - s.in, pop = (1 - e * e * e * Math.cos(e * 7)) * (1 + 0.16 * Math.sin(Math.min(1, s.tear * 1.4) * Math.PI)) * (1 - s.out * s.out), r = h.r * pop; if (r < 1) continue;
      const w = r * 2 * (0.50 + 0.28), q = r * 2.56, gold = h.gold ? 1 : 0, a = 1 - s.out * 0.6, seed = (h.id % 13) * 0.17, c = gold ? GILT : WOOD;
      if (!front) {
        const o = 5 + world.planet.R * 0.05; spr.shape(M.shadow, h.x + o, h.y + o * 1.3, w * 1.1, q * 1.08, h.a, theme.shadow, 0.62 * a, 0.3);
        if (gold) spr.shape(M.glow, h.x, h.y, r * 4.2, r * 4.2, 0, WARM, 0.34 + 0.08 * Math.sin(drift * 4), 0, 0, 1);
        spr.shape(M.cloth, h.x, h.y, w, q, h.a, LINEN, 0.96, s.tear, seed, 0, gold ? -1 : 0); spr.shape(M.hoop, h.x, h.y, w, q, h.a, c, a, 0, seed);
      } else {
        spr.shape(M.hoop, h.x, h.y, w, q, h.a, c, a, 1, seed);
        if (gold) { const b = time * 1.3 + h.id, z = r * (0.34 + 0.30 * Math.max(0, Math.sin(drift * 3.3))), x = Math.cos(b) * r * 0.4, y = Math.sin(b) * r, ca = Math.cos(h.a), sa = Math.sin(h.a); spr.shape(M.sparkle, h.x + ca * x - sa * y, h.y + sa * x + ca * y, z, z, 0.3, LINEN, 1); }
      }
    }
    if (hoops.size > 16) for (const [id, s] of hoops) if (time - s.seen > 1) hoops.delete(id);
  }
  // a cross stitch on the clay and a felt flag in the colour of the rock it wants
  function spotFlag(world) {
    const p = world.planet, q = world.spot, a = p.spin + q.a, i0 = 1 - clamp(q.t / 0.4), pop = 1 - i0 * i0 * i0 * Math.cos(i0 * 7), g = top(p, a), c = KIND_COL[KIND[q.kind] ?? 0], ca = Math.cos(a), sa = Math.sin(a), u = clamp(p.R / 60, 0.8, 1.15) * pop; if (u < 0.05) return;
    const H = 25 * u, bx = ca * g, by = sa * g, side = sa < 0.3 ? 1 : -1, tx = bx + ca * H, ty = by + sa * H, ux = -sa * side, uy = ca * side, L = 19 * u;
    spr.shape(M.glow, bx, by, 46 * u, 46 * u, 0, c, 0.30 + 0.10 * Math.sin(time * 3.4), 0, 0, 1);
    spr.shape(M.stem, bx + ca * H * 0.44, by + sa * H * 0.44, 2.1 * u, H * 1.12, a + Math.PI / 2, POLE, 1);
    spr.shape(M.crumb, tx, ty, 3.6 * u, 3.6 * u, 0, LINEN, 1, 0.3);
    spr.shape(M.flag, tx + ux * L * 0.52 - ca * 5.6 * u, ty + uy * L * 0.52 - sa * 5.6 * u, L, 13 * u, Math.atan2(uy, ux), c, 1, time * 5);
  }
  function spotX(world) {
    const p = world.planet, q = world.spot, a = p.spin + q.a, k = clamp(q.t / 0.4), c = KIND_COL[KIND[q.kind] ?? 0], s = clamp(p.R / 60, 0.8, 1.15) * 6.6 * (1 + 0.07 * Math.sin(time * 3.4)), g = top(p, a) - s * 1.9, x = Math.cos(a) * g, y = Math.sin(a) * g;
    let n = 0; for (let i = 0; i <= 12; i++) { const b = a - q.half + 2 * q.half * i / 12, r = top(p, b) - 2.2; P[n * 2] = Math.cos(b) * r; P[n * 2 + 1] = Math.sin(b) * r; n++; } sew(n, theme.thread, 0.95, 4, 2.6, 0, k, k, 1, 1, 0.5);
    for (let j = 0; j < 2; j++) for (let m = 0; m < 2; m++) { const b = a + Math.PI / 4 + j * Math.PI / 2, dx = Math.cos(b) * s * k, dy = Math.sin(b) * s * k; P[0] = x - dx; P[1] = y - dy; P[2] = x + dx; P[3] = y + dy; if (m) sew(2, c, 1.0, 0, 0, 0, 1, 1, 1, 1, 0); else sew(2, LINEN, 1.75, 0, 0, 0, 1, 1, 1, 1, 0.3, 0.6); }
  }
  function pest(world) {
    const m = world.pest; if (!m || !spr.has('pest')) return; const A = ANIMS.pest, bop = m.state === 'bopped', a = Math.atan2(m.y, m.x), seq = bop ? A.bopped : m.state === 'nibble' ? A.nibble : A.idle, f = seq[(m.frame || 0) % seq.length], s = 1.6 * (bop ? 1 - smooth(0.55, 0.9, m.t) : 1);
    spr.shape(M.shadow, m.x + 5, m.y + 7, 20, 16, 0, theme.shadow, bop ? 0.3 : 0.5, 0.05); spr.tex2('pest', f, m.x, m.y, s, a + Math.PI / 2 + (bop ? m.t * 11 : m.state === 'nibble' ? 0.10 * Math.sin(m.t * 16) : 0.14 * Math.sin(m.t * 3)), (m.dir || 1) < 0, 1, 1, 1, 1, 0.12, 0);
    if (m.state === 'nibble' && time - st.bite > 0.28) { st.bite = time; fx.nibble(m.x, m.y, 2); }
  }

  const PUFFS = [[-11, 1.5, 0.52, 0], [11, 1.8, 0.50, 1], [-6, -4.6, 0.56, 2], [6.5, -4.2, 0.54, 0], [0, -7.2, 0.52, 1], [0, 1.8, 0.66, 2], [-3.5, -1.5, 0.55, 0]], CN = ['cotton_a', 'cotton_b', 'cotton_c'];
  function clouds(world) {
    const p = world.planet;
    for (let i = 0; i < world.clouds.length; i++) {
      const c = world.clouds[i], r = p.R + c.alt, ca = Math.cos(c.a), sa = Math.sin(c.a), x = ca * r, y = sa * r, s = c.size * c.puff, nt = night(c.a), dk = c.dark, al = clamp(c.size * 3), rot = c.a + Math.PI / 2;
      for (let k = 0; k < 7; k++) {
        const q = PUFFS[k], h = Math.sin(c.seed * 97 + k * 12.9898) * 43758.5453, j = h - Math.floor(h), w = 1 + 0.035 * Math.sin(time * 1.1 + k * 1.9 + c.seed * 9), lx = (q[0] + (j - 0.5) * 4) * s, ly = (q[1] + (j - 0.5) * 2) * s, px = x - sa * lx - ca * ly, py = y + ca * lx - sa * ly;
        const low = smooth(-7, 2.5, q[1]), g = 1 - dk * (0.12 + 0.34 * low) - 0.05 * low, b = g + dk * 0.05; spr.tex2(CN[(q[3] + ((c.seed * 9) | 0)) % 3], 0, px, py, s * q[2] * (0.86 + 0.3 * j) * w * 1.12, rot + (j - 0.5) * 0.5, j > 0.5, g, g * 1.005, b, al, nt * 0.85, 0, 0.10);
      }
    }
  }
  function rain(world) {
    const p = world.planet, c4 = theme.id === 4 ? theme.deep : RAIN;
    for (let i = 0; i < world.clouds.length; i++) {
      const c = world.clouds[i]; if (c.rain < 0.05) continue; const r = p.R + c.alt - 3, n = Math.round(13 * Math.min(1.5, c.size));
      for (let k = 0; k < n; k++) {
        const h = Math.sin(c.seed * 57 + k * 78.233) * 43758.5453, j = h - Math.floor(h), lane = ((k + 0.5) / n - 0.5) * 27 * c.size + (j - 0.5) * 2, a = c.a + lane / p.R * 0.92, bot = top(p, a), fall = r - bot; if (fall < 3) continue;
        const f = (time * 46 / Math.max(fall, 14) * (0.85 + 0.3 * j) + j * 7) % 1, r0 = r - f * fall, r1 = Math.max(bot, r0 - 6.5), ca = Math.cos(a), sa = Math.sin(a); if (r0 - r1 < 1.2) continue;
        P[0] = ca * r0; P[1] = sa * r0; P[2] = ca * r1; P[3] = sa * r1; const al = c.rain * smooth(0, 0.15, f); sew(2, c4, Math.max(0.55, view.px * 1.1), 0, 0, 0, al * 0.9, al * 0.9, 1, 1, 0);
      }
    }
  }

  function aim(world) {
    const h = world.hand; if (!h.visible || !h.aiming || h.pathN < 2 || h.power < 0.02) return; const n = Math.min(h.pathN, 90, h.path.length >> 1), vis = smooth(0.02, 0.12, h.power);
    P.set(h.path.length > n * 2 ? h.path.subarray(0, n * 2) : h.path); const hw = Math.max(1.25, 2.0 / view.a0);
    sew(n, theme.thread, hw, 10 / view.a0, 5.6 / view.a0, -time * 16 / view.a0, vis, h.pathHit ? 0.8 * vis : 0.15 * vis, 1.05, 0.78, 0.7, 1.4);
    if (h.pathHit) { const x = P[n * 2 - 2], y = P[n * 2 - 1], a = Math.atan2(y, x), s = 5.2 / view.a0 * (1 + 0.08 * Math.sin(time * 6)); for (let k = 0; k < 2; k++) { const b = a + Math.PI / 4 + k * Math.PI / 2, dx = Math.cos(b) * s, dy = Math.sin(b) * s; P[0] = x - dx; P[1] = y - dy; P[2] = x + dx; P[3] = y + dy; sew(2, theme.thread, hw * 1.05, s * 2, 0.01, 0, vis, vis, 1, 1, 0.7, 1.4); } }
  }

  // group rocks and planet into boxes that never overlap, so no pixel is shaded twice
  function clayBoxes(world, alpha) {
    const p = world.planet; let nb = 0; const B = boxes[nb++]; let mx = 0; for (let i = 0; i < N; i += 4) mx = Math.max(mx, surf(p, i)); mx += 7; B.x0 = B.y0 = -mx; B.x1 = B.y1 = mx; B.m.length = 0; B.pl = true; B.on = true;
    for (let i = 0; i < world.rocks.length + world.moons.length && nb < 24; i++) { const moon = i >= world.rocks.length, o = moon ? world.moons[i - world.rocks.length] : world.rocks[i], x = moon ? Math.cos(o.a) * o.dist : o.x, y = moon ? Math.sin(o.a) * o.dist : o.y, r = o.r * 1.95 + 2, b = boxes[nb++]; b.x0 = x - r; b.x1 = x + r; b.y0 = y - r; b.y1 = y + r; b.m.length = 0; b.m.push(o); b.pl = false; b.on = true; }
    for (let again = true; again;) { again = false; for (let i = 0; i < nb; i++) if (boxes[i].on) for (let j = i + 1; j < nb; j++) { const a = boxes[i], b = boxes[j]; if (!b.on || a.x0 > b.x1 || b.x0 > a.x1 || a.y0 > b.y1 || b.y0 > a.y1) continue; a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1); for (const o of b.m) a.m.push(o); b.on = false; again = true; } }
    return nb;
  }
    // which way up a rock flies: flames stream behind, pods and peaks stand away from the ground, the rest tumble
  const UP = new Set(['seed', 'cloud', 'reef', 'snow']);
  const facing = (o) => o.kind === 'ember' ? Math.atan2(-o.vy, -o.vx) + Math.PI / 2 : UP.has(o.kind) ? Math.atan2(o.y, o.x) + Math.PI / 2 + 0.16 * Math.sin(time * 3 + o.seed * 9) : o.seed * TAU + time * (0.8 + o.seed * 0.5) * (o.seed > 0.5 ? 1 : -1);
  function putRock(o, alpha) {
    if (o.dist !== undefined) { clay.blob(Math.cos(o.a) * o.dist, Math.sin(o.a) * o.dist, o.r, KIND[o.kind] ?? 0, 0, 0, 0, o.seed, UP.has(o.kind) || o.kind === 'ember' || o.rabbit ? o.a + Math.PI / 2 : o.seed * TAU + time * 0.12, 0, 100); return; }
    const sink = o.state === 'sink' ? clamp(o.sink || 0) : 0, k = 1 - smooth(0.25, 1, sink) * 0.92; clay.blob(o.x + (o.state === 'fly' ? o.vx * alpha / 120 : 0), o.y + (o.state === 'fly' ? o.vy * alpha / 120 : 0), o.r * BIG * k, KIND[o.kind] ?? 0, o.sqA, clamp(quiet ? o.squash * 0.5 : o.squash, -0.65, 0.65), (o.charge || 0) * (1 - sink), o.seed, o.state === 'fly' ? (o._face = facing(o)) : o._face ?? 0, sink, Math.min(o.laps || 0, 19));
  }
  function sprouts(world) { for (const o of world.rocks) if (SPROUT.has(o.kind) && o.kind === 'seed') leafy(o.x, o.y, BIG * o.r * (o.state === 'sink' ? 1 - clamp(o.sink) : 1), Math.atan2(o.y, o.x) + 0.16 * Math.sin(time * 3 + o.seed * 9), o.id, 1 + o.squash * 0.3); }
  // two leaves on a stem, growing out of a mossy seed
  function leafy(x, y, r, dir, id, st_) {
    if (r < 1) return; const sw = Math.sin(time * 5 + id) * 0.10, d = dir + sw, bx = x + Math.cos(dir) * r * 0.90, by = y + Math.sin(dir) * r * 0.90, L = r * 0.36 * st_, tx = bx + Math.cos(d) * L, ty = by + Math.sin(d) * L;
    spr.shape(M.stem, (bx + tx) / 2, (by + ty) / 2, r * 0.17, L * 1.1, d + Math.PI / 2, LEAF2, 1); const l = r * 0.92;
    for (let k = 0; k < 2; k++) { const a = d + (k ? 0.92 : -0.98) + sw * (k ? 1 : -1), s = k ? 1 : 0.84; spr.shape(M.leaf, tx + Math.cos(a) * l * 0.46 * s, ty + Math.sin(a) * l * 0.46 * s, l * s, l * 0.66 * s, a, k ? LEAF : LEAF2, 1); }
  }

  function layout(world, cam) {
    const h = world.hand, hx = view.a * h.x + view.b * h.y + view.tx, hy = view.c * h.x + view.d * h.y + view.ty, fit = Math.min(W / 390, H / 800); lay.fit = fit; lay.cx = W / 2; lay.hw = clamp(W * 0.23, 78 * Math.min(fit, 1.15), 104 * fit); lay.h = Math.min(86 * fit, H * 0.12); lay.top = H - lay.h; lay.ax = hx; lay.ay = hy; lay.nr = 15 * fit; lay.tuckY = view.ty; lay.nx = lay.cx + lay.hw * 0.58; lay.ny = lay.top + 1 * fit;
  }

  function render(world, cam, dt, alpha = 0) {
    quiet = calm(); if (!quiet) return paintAll(world, cam, dt, alpha);
    const p = world.planet, jelly = p.disp; for (let i = 0; i < N; i++) still[i] = jelly[i] * 0.4;
    p.disp = still; try { paintAll(world, cam, dt, alpha); } finally { p.disp = jelly; }
  }
  function paintAll(world, cam, dt, alpha) {
    if (!ready || gl.isContextLost()) return; if (sky < 0 || world.sky !== undefined && world.sky !== sky) setSky(world.sky || 0);
    dt = clamp(dt || 0, 0, 0.1); time += dt; drift += dt * (quiet ? 0.3 : 1); draws = 0; const p = world.planet, R = p.R; if (world !== lastWorld) { if (lastWorld) reset(); lastWorld = world; } dye(p, fresh ? 1 : 1 - Math.exp(-dt * 7)); fresh = false;
    if (dirty) { fab.bake(sky, theme, W, H, Math.max(dpr, Math.min(globalThis.devicePixelRatio || 1, 2)), thr, spr); dirty = false; }
    const co = Math.cos(cam.roll || 0) * cam.scale, si = Math.sin(cam.roll || 0) * cam.scale; view.a = co; view.b = -si; view.c = si; view.d = co; view.a0 = cam.scale;
    const ay = cam.cy !== undefined ? cam.cy * H : H / 2; view.tx = W / 2 - (co * cam.x - si * cam.y) + (cam.shakeX || 0); view.ty = ay - (si * cam.x + co * cam.y) + (cam.shakeY || 0); view.w = flat.w = W; view.h = flat.h = H; view.px = 1 / (cam.scale * dpr); view.dpr = flat.dpr = dpr; flat.px = 1 / dpr;
    rich = world.phase === 'visit' || world.phase === 'title' ? 0 : smooth(0.85, 0.99, world.growth || 0); fx.update(dt, world); beaches(p); clay.planetData(p, sand); layout(world, cam);

    // build
    thr.begin(view.px); spr.begin(); backThreads(world); skyThreads(world, dt); const t1 = thr.n; rain(world); const t2 = thr.n; aim(world); const t3 = thr.n; if (world.spot) spotX(world); const t4 = thr.n;
    shadows(world); const s1 = spr.n; for (const c of world.critters) if (BACKC.has(c.type) || (!c.layer && c.type !== 'fish')) placeCritter(world, c); for (const q of world.props) if (!q.layer && !SEA.has(q.sprite)) placeProp(world, q); sprouts(world); hoopSet(world, dt, false); const s2 = spr.n;
    for (const q of world.props) if (SEA.has(q.sprite)) placeProp(world, q); for (const q of world.props) if (q.layer && !SEA.has(q.sprite)) placeProp(world, q); for (const c of world.critters) if (c.type === 'fish' || (c.layer && !BACKC.has(c.type))) placeCritter(world, c);
    rabbits(world); const s3 = spr.n;
    if (world.spot) spotFlag(world); clouds(world); hoopSet(world, 0, true); pest(world); fx.emit(spr); const s4 = spr.n;

    // the hand
    const h = world.hand, h1 = hand(world, dt), held = h.visible && !world._tucking;
    thr.upload(); spr.upload();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    fab.draw(view, cam, clay.pt, look, R, p.spin, 1);
    const tuck = world._tucking || (cam.cy !== undefined && cam.cy * H + cam.scale * R > lay.top - 30); if (h.visible || tuck) { pocket.draw(false, flat, theme, lay.cx, lay.top, lay.hw, h1.lip); spr.draw(h1.s5, h1.s5b, flat); thr.draw(h1.tb, h1.tb2, flat, time); spr.draw(s4, h1.s5, flat); if (held) clayFlat(world, false, h1); if (!tuck) pocket.draw(true, flat, theme, lay.cx, lay.top, lay.hw, h1.lip); }
    spr.draw(0, s1, view); thr.draw(0, t1, view, time); spr.draw(s1, s2, view);
    const nb = clayBoxes(world, alpha); clay.begin(view, time, look, p);
    for (let i = nb - 1; i >= 0; i--) { const b = boxes[i]; if (!b.on) continue; clay.clear(); for (const o of b.m) putRock(o, alpha); clay.draw(b.x0, b.y0, b.x1, b.y1, R, p.spin, b.pl ? 1 : 0, p.swirl || 0); draws++; }
    face.draw(view, p, look, time, dt);
    spr.draw(s2, s3, view); thr.draw(t1, t2, view, time); thr.draw(t3, t4, view, time); spr.draw(s3, s4, view); thr.draw(t2, t3, view, time);
    if (tuck) pocket.draw(true, flat, theme, lay.cx, lay.top, lay.hw, h1.lip);
    if (held && h1.out > 0) { spr.draw(h1.s5b, h1.s6, flat); clayFlat(world, true, h1); thr.draw(h1.tm, thr.n, flat, time); }
    draws += 11;
  }

  const HS = { lip: 0, out: 0, x: 0, y: 0, r: 0, sq: 0, sa: 0, s5: 0, s5b: 0, s6: 0, tb: 0, tb2: 0, tm: 0, pin: 0, nx: 0, ny: 0, nr: 0, rot: 0, beat: 0 };
  function hand(world, dt) {
    const h = world.hand, q = HS, pull = Math.hypot(h.pullX, h.pullY), k = 1 - Math.exp(-dt * 16), out = h.aiming && pull > 2 ? 1 : 0;
    if (h.kind + h.next !== st.hand) { if (st.hand) st.nextPop = 0; st.hand = h.kind + h.next; } st.nextPop = Math.min(1, st.nextPop + dt * 3.2); st.lip += (out - st.lip) * k; st.kv += ((h.reload < 0.25 ? 0.6 : 0) - st.kick) * 300 * dt - st.kv * 14 * dt; st.kick += st.kv * dt;
    const sc = view.a0, rel = clamp(h.reload), sp = 1 + 0.16 * Math.sin(rel * Math.PI) - 0.0, r0 = 11 * sc, rr = Math.max(r0, 19 * lay.fit), rest = lay.top - rr * 0.34 + (1 - smooth(0, 1, rel)) * rr * 1.7, bob = Math.sin(time * 1.9) * 1.1;
    const px = lay.ax + (view.a * h.pullX + view.b * h.pullY), py = lay.ay + (view.c * h.pullX + view.d * h.pullY); q.out = out; q.lip = st.lip * 7 * lay.fit + st.kick * 3; q.x = lerp(lay.ax, px, st.lip) + (out ? 0 : 0); q.y = lerp(rest + bob, py, out ? Math.max(st.lip, 0.35) : st.lip * 0.6); q.r = lerp(rr, r0 * 1.12, st.lip) * sp * (rel > 0.02 ? 1 : 0.001);
    st.hint += ((h.hint ? 1 : 0) - st.hint) * Math.min(1, dt * 5); const beat = st.hint * (0.5 + 0.5 * Math.sin(time * 6)); q.r *= 1 + 0.085 * beat; q.beat = beat;
    q.sa = pull > 1 ? Math.atan2(view.c * h.pullX + view.d * h.pullY, view.a * h.pullX + view.b * h.pullY) : -Math.PI / 2; q.sq = out ? (h.power || 0) * 0.42 * st.lip + 0.03 * Math.sin(time * 26) * (h.power || 0) : 0.05 * Math.sin(time * 1.9) + st.kick * 0.2; q.rot = 0.35 + (out ? pull * 0.004 : 0);
    const np = st.nextPop, ne = np < 1 ? 1 - Math.pow(1 - np, 3) * Math.cos(np * 9) : 1; q.nx = lay.nx; q.nr = lay.nr; q.ny = lay.ny + (1 - ne) * lay.nr * 1.7 + Math.sin(time * 1.6 + 1) * 0.8;
    if (world._tucking) { if (!st.tucked && lay.tuckY > lay.top - 6) { st.tucked = true; st.kv += 16; } } else st.tucked = false;
    if (h.visible && !world._tucking) {
      if (h.next === 'ember' || h.next === 'star') spr.shape(M.glow, q.nx, q.ny, q.nr * 4, q.nr * 4, 0, h.next === 'star' ? WARM : HOT, 0.2, 0, 0, 1);
      if (h.next === 'seed') leafy(q.nx, q.ny, q.nr, -Math.PI / 2 + 0.12, 3, 1); if (!out && q.beat > 0.02) spr.shape(M.glow, q.x, q.y, q.r * 5, q.r * 5, 0, BUTTER, 0.42 * q.beat, 0, 0, 1); if (!out && h.kind === 'seed') leafy(q.x, q.y, q.r, -Math.PI / 2, 5, 1); if (!out && (h.kind === 'ember' || h.kind === 'star')) spr.shape(M.glow, q.x, q.y, q.r * 4.6, q.r * 4.6, 0, h.kind === 'star' ? WARM : HOT, 0.26, 0, 0, 1);
    } q.s5 = spr.n; q.tb = thr.n;
    if (h.visible) { // two buttons sewn on the wool, with a loop of yarn slung between them
      const c = theme.button, bs = 7.2 * lay.fit * (1 + 0.10 * st.lip); q.pin = 47 * lay.fit; for (let e = -1; e < 2; e += 2) spr.shape(M.shadow, lay.ax + e * q.pin + 2.5, lay.ay + 4, bs * 3, bs * 3, 0, theme.shadow, 0.75, 0.2);
      for (let e = -1; e < 2; e += 2) spr.shape(M.button, lay.ax + e * q.pin, lay.ay, bs * 2, bs * 2, 0.5 + e * 0.4 + st.lip * e * 0.5, c, 1);
      if (!out) { const px0 = thr.px; thr.px = flat.px; let n = 0; const sag = (world._tucking ? rest + bob : q.y) + q.r * 0.75 - lay.ay + st.kick * 26; for (let i = 0; i <= 26; i++) { const f = i / 26 * 2 - 1; P[n * 2] = lay.ax + f * q.pin; P[n * 2 + 1] = lay.ay + sag * (1 - Math.pow(Math.abs(f), 2.2)); n++; } flatSew(n, theme.stitch, 2.1 * lay.fit); thr.px = px0; }
    } q.s5b = spr.n; q.tb2 = thr.n;
    if (out) {
      spr.shape(M.shadow, q.x + 7, q.y + 11, q.r * 2.9, q.r * 2.9, 0, theme.shadow, 0.75, 0.18); if (h.kind === 'seed') leafy(q.x, q.y, q.r, q.sa + Math.PI, 5, 1);
      if (h.kind === 'ember' || h.kind === 'star') spr.shape(M.glow, q.x, q.y, q.r * 4.6, q.r * 4.6, 0, h.kind === 'star' ? WARM : HOT, 0.26, 0, 0, 1);
    } q.s6 = spr.n; q.tm = thr.n;
    if (out) { // the pull band: stretchy yarn from two pins, round the back of the rock
      const pins = q.pin, ux = Math.cos(q.sa), uy = Math.sin(q.sa), tight = clamp(h.power), hw = 2.5 * lay.fit * (1 - 0.40 * tight), bk = q.r * (1 + q.sq * 0.3) * 0.98, side = (-uy) >= 0 ? 1 : -1, Y = lay.ay; const px0 = thr.px; thr.px = flat.px;
      for (let e = 0; e < 2; e++) { const s = e ? 1 : -1, X = lay.ax + s * pins; let n = 0; const vib = (1 - tight) * 2.5 * Math.sin(time * 9 + e); const ex = q.x + (-uy) * s * side * bk, ey = q.y + ux * s * side * bk;
        for (let i = 0; i <= 14; i++) { const f = i / 14; P[n * 2] = lerp(X, ex, f) + Math.sin(f * Math.PI) * vib * 0.4; P[n * 2 + 1] = lerp(Y, ey, f) + Math.sin(f * Math.PI) * (vib + (1 - tight) * 5); n++; }
        for (let i = 1; i <= 7; i++) { const b = i / 7 * Math.PI / 2, c = Math.cos(b), d = Math.sin(b); P[n * 2] = q.x + (-uy * s * side * c + ux * d) * bk * 1.02; P[n * 2 + 1] = q.y + (ux * s * side * c + uy * d) * bk * 1.02; n++; }
        flatSew(n, theme.stitch, hw); }
      thr.px = px0;
    }
    return q;
  }
  function flatSew(n, c, hw) { LS.dash = LS.gap = LS.phase = 0; LS.w0 = LS.w1 = 1; LS.mode = 1; LS.a0 = LS.a1 = 0.55; LS.ox = hw * 0.9; LS.oy = hw * 1.5; thr.line(P, n, theme.shadow, hw * 1.7, LS); LS.mode = 0; LS.a0 = LS.a1 = 1; LS.ox = LS.oy = 0; thr.line(P, n, c, hw, LS); }
  function clayFlat(world, out, q) {
    const h = world.hand; clay.begin(flat, time, theme, null);
    if (!out) { clay.clear(); clay.blob(q.nx, q.ny, q.nr, KIND[h.next] ?? 0, 0, 0.03 * Math.sin(time * 1.6), 0, 0.37, 0, 0, 100); const r = q.nr * 1.7; clay.draw(q.nx - r, q.ny - r, q.nx + r, q.ny + r, 1, 0, 0, 0); }
    if (out !== !!q.out || q.r < 1) return; clay.clear(); clay.blob(q.x, q.y, q.r, KIND[h.kind] ?? 0, q.sa, q.sq, 0, 0.61, h.kind === 'ember' || h.kind === 'seed' ? (out ? q.sa + (h.kind === 'ember' ? 0 : Math.PI) + Math.PI / 2 : 0) : UP.has(h.kind) || !out ? 0 : q.rot, 0, 100); const r = q.r * 2; clay.draw(q.x - r, q.y - r, q.x + r, q.y + r, 1, 0, 0, 0);
  }

  /* ---------- pictures for the shelf and the wish cloud: the real thing, drawn off screen on nothing ---------- */
  function offscreen(w, h, draw, soft) {
    if (!ready || gl.isContextLost()) return null; const t = target(gl, w, h), px = new Uint8Array(w * h * 4), was = rich; let pbo = null; rich = 0;
    const open = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); };
    try { draw(open); if (soft) { pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); } else gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); } finally { rich = was; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex); }
    if (!soft) return paint(px, w, h);
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); // never wait for the card: pick the pixels up a few frames later
    return new Promise((ok) => { let n = 0; const look = () => { if (gl.isContextLost()) return ok(null); const s = gl.clientWaitSync(sync, 0, 0); if (s === gl.TIMEOUT_EXPIRED && ++n < 120) return void setTimeout(look, 16); gl.deleteSync(sync); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(pbo); ok(paint(px, w, h)); }; setTimeout(look, 16); });
  }
  function paint(px, w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = ((h - 1 - j) * w + i) * 4, o = (j * w + i) * 4, a = Math.max(px[s + 3], Math.min(255, Math.max(px[s], px[s + 1], px[s + 2]))); if (!a) continue; d[o] = px[s] * 255 / a; d[o + 1] = px[s + 1] * 255 / a; d[o + 2] = px[s + 2] * 255 / a; d[o + 3] = a; }
    x.putImageData(im, 0, 0); return c;
  }
  /** The planet as it looks right now, trees and friends included, on a clear ground. */
  async function portrait(world, size = 176) {
    if (!look || world !== lastWorld) dye(world.planet, 1);
    const p = world.planet, R = p.R; let half = R * 1.1; for (const q of world.props) if (q.sprite !== 'cabin_lit' && q.sprite !== 'volcano_glow') half = Math.max(half, p.ground[mod(Math.round(q.a / TAU * N))] + 23 * q.size); half = Math.min(half, R * 1.42); const s = size * 2, k = s / 2 / half, keep = { ...view };
    Object.assign(view, { a: k, b: 0, c: 0, d: k, a0: k, tx: s / 2, ty: s / 2, w: s, h: s, px: 1 / k, dpr: 1 });
    let job; try {
      job = offscreen(s, s, (open) => {
        beaches(p); clay.planetData(p, sand); thr.begin(view.px); spr.begin(); for (const c of world.critters) if (BACKC.has(c.type) && c.alt < 12) placeCritter(world, c); for (const q of world.props) if (!q.layer && !SEA.has(q.sprite)) placeProp(world, q); const s1 = spr.n;
        for (const q of world.props) if (SEA.has(q.sprite)) placeProp(world, q); for (const q of world.props) if (q.layer && !SEA.has(q.sprite)) placeProp(world, q); for (const c of world.critters) if (c.type === 'fish' || (c.layer && !BACKC.has(c.type))) placeCritter(world, c); thr.upload(); spr.upload();
        open(); spr.draw(0, s1, view); clay.begin(view, time, look, p); clay.clear(); clay.draw(-half, -half, half, half, R, p.spin, 1, p.swirl || 0); face.draw(view, p, look, time, 0); spr.draw(s1, spr.n, view);
      }, true);
    } finally { Object.assign(view, keep); }
    const big = await job; if (!big) return null; const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, size, size); return c;
  }
  /** The live planet on its own cloth, large, with nothing of the game's controls: { w, h } in pixels, returns a canvas. */
  function postcard(world, { w = 1080, h = 1350 } = {}) {
    if (!ready || gl.isContextLost()) return null; const p = world.planet, R = p.R, keep = { ...view }, d = Math.min(3, Math.max(1, w / 430)), vw = w / d, vh = h / d, live = world === lastWorld, was = { ...st }, hold = look && { b: hue.body.slice(), a: hue.bodyAlt.slice(), l: hue.blush.slice() }, sky0 = sky, th0 = theme, s0 = (((world.sky ?? sky) % 6) + 6) % 6;
    let out = null; try {
      sky = s0; theme = THEMES[s0]; dye(p, 1); if (!live) { st.bow = st.aur = 0; }
      let ext = R + 14; for (const q of world.props) ext = Math.max(ext, p.ground[mod(Math.round(q.a / TAU * N))] + 24 * q.size); for (const c of world.clouds) ext = Math.max(ext, R + c.alt + 6); ext = Math.min(ext, R * 1.55);
      const k = Math.min(vw * 0.46, vh * 0.40) / ext, cy = vh * 0.445; Object.assign(view, { a: k, b: 0, c: 0, d: k, a0: k, tx: vw / 2, ty: cy, w: vw, h: vh, px: 1 / (k * d), dpr: d });
      // moons swing in close enough to be in the picture
      const moons = world.moons.map((m) => { const mx = (vw * 0.5) / k - m.r * 1.35, my0 = cy / k - m.r * 1.35, my1 = (vh * 0.80 - cy) / k, c = Math.abs(Math.cos(m.a)) + 1e-4, s = Math.sin(m.a); return { ...m, dist: Math.max(R + m.r * 1.5, Math.min(m.dist, mx / c, (s < 0 ? my0 : my1) / (Math.abs(s) + 1e-4))) }; }), scene = { ...world, rocks: [], moons, hoops: [], spot: null, pest: null };
      out = offscreen(w, h, (open) => {
        fab.bake(s0, theme, vw, vh, d, thr, spr); beaches(p); clay.planetData(p, sand); thr.begin(view.px); spr.begin(); if (!live) { skyThreads(scene, 9); thr.begin(view.px); } skyThreads(scene, 0); const t1 = thr.n; rain(scene); const t2 = thr.n;
        shadows(scene); const a1 = spr.n; for (const c of world.critters) if (BACKC.has(c.type) || (!c.layer && c.type !== 'fish')) placeCritter(world, c); for (const q of world.props) if (!q.layer && !SEA.has(q.sprite)) placeProp(world, q); const a2 = spr.n;
        for (const q of world.props) if (SEA.has(q.sprite)) placeProp(world, q); for (const q of world.props) if (q.layer && !SEA.has(q.sprite)) placeProp(world, q); for (const c of world.critters) if (c.type === 'fish' || (c.layer && !BACKC.has(c.type))) placeCritter(world, c); rabbits(scene); const a3 = spr.n; clouds(scene); thr.upload(); spr.upload();
        open(); fab.draw(view, { x: 0, y: 0, scale: k, cy: cy / vh, shakeX: 0, shakeY: 0, roll: 0 }, clay.pt, look, R, p.spin, 1); spr.draw(0, a1, view); thr.draw(0, t1, view, time); spr.draw(a1, a2, view);
        const nb = clayBoxes(scene, 0); clay.begin(view, time, look, p); for (let i = nb - 1; i >= 0; i--) { const b = boxes[i]; if (!b.on) continue; clay.clear(); for (const o of b.m) putRock(o, 0); clay.draw(b.x0, b.y0, b.x1, b.y1, R, p.spin, b.pl ? 1 : 0, p.swirl || 0); }
        face.draw(view, p, look, time, 0); spr.draw(a2, a3, view); thr.draw(t1, t2, view, time); spr.draw(a3, spr.n, view);
        gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); // a photograph has no see-through parts
      });
    } finally { Object.assign(view, keep); Object.assign(st, was); sky = sky0; theme = th0; dirty = true; look = null; if (hold) for (let i = 0; i < 3; i++) { hue.body[i] = hold.b[i]; hue.bodyAlt[i] = hold.a[i]; hue.blush[i] = hold.l[i]; } }
    return out;
  }
  /** Every kind of rock as it looks in the hand: { clay: canvas, ice: canvas, ... } */
  async function rockPictures(cell = 104) {
    const kinds = Object.keys(KIND), cols = 4, w = cols * cell, h = Math.ceil(kinds.length / cols) * cell, v = { a: 1, b: 0, c: 0, d: 1, a0: 1, tx: 0, ty: 0, w, h, px: 1, dpr: 1 }, r = cell * 0.27, at = (i) => [(i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.54) * cell];
    const sheet = await offscreen(w, h, (open) => {
      thr.begin(1); spr.begin(); kinds.forEach((n, i) => { const [x, y] = at(i); if (n === 'seed') leafy(x, y, r, -Math.PI / 2, 5, 1); }); spr.upload(); open(); spr.draw(0, spr.n, v);
      clay.begin(v, 0, theme, null); kinds.forEach((n, i) => { const [x, y] = at(i); clay.clear(); clay.blob(x, y, r, KIND[n], 0, 0, 0, 0.61, 0, 0, 100); const b = cell * 0.5; clay.draw(x - b, y - b, x + b, y + b, 1, 0, 0, 0); });
    }, true); if (!sheet) return null;
    return Object.fromEntries(kinds.map((n, i) => { const c = document.createElement('canvas'); c.width = c.height = cell; c.getContext('2d').drawImage(sheet, -(i % cols) * cell, -Math.floor(i / cols) * cell); return [n, c]; }));
  }
  /** True once every shader has finished compiling, so the first frame does not have to wait for them. */
  const settled = () => compiled(gl);

  const BUTTER = hex('#f6c65b'), TMP = [0, 0, 0], LEAF = hex('#c8ee6c'), LEAF2 = hex('#86c65a');
  return { resize, render, portrait, postcard, rockPictures, settled, fx, setSky, setAtlas: (a) => spr.setAtlas(a), info: () => ({ draws, sprites: spr.n, threads: thr.n, particles: fx.live, pocket: { x: lay.cx, top: lay.top, halfW: lay.hw, height: lay.h }, next: { x: lay.nx, y: lay.ny, r: lay.nr + 12 }, theme }) };
}
