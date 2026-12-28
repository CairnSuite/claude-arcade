// "How it works": a little stitched sampler book with moving pictures.
// createHowto({ atlasIcon }) -> { el, open(page?), close(), isOpen, page }. Append el once, anywhere; styles live in howto.css.
import { canvas, felt, running, inset, cutRect, cutCircle, drawText, textCanvas, stitch, trace, outline, mix, dark, light, dpr, C, TAU, rng, hash } from './craft.js';
import { h, skin, icon as lump, say, calm } from './parts.js';
import { comfort } from './comfort.js';
import * as CFG from '../config.js';

const { sin, cos, PI, min, max, abs, floor } = Math;
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), seg = (t, a, b) => cl((t - a) / (b - a)), lerp = (a, b, k) => a + (b - a) * k;
const io = (k) => k * k * (3 - 2 * k), out = (k) => 1 - (1 - k) ** 3, pop = (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);
const LEAF = C.page, BOARD = '#3b5a50', TAG = '#e2cfa8';
const CLAYS = (CFG.TINTS || []).map((t) => ['body', 'shade'].map((k) => '#' + t[k].map((v) => Math.round(min(1, v) * 255).toString(16).padStart(2, '0')).join('')));
if (!CLAYS.length) CLAYS.push(['#f7b189', '#cf6b66'], ['#fbd990', '#dc9351'], ['#b3e0be', '#5f9c91']);

// ---- pictures cut once, then only moved -------------------------------------------------
let art = null; const pics = new Map(); let queue = [];
const scratch = () => { const c = document.createElement('canvas'); c.width = c.height = 24; return c.getContext('2d', { willReadFrequently: true }); }; let probe = null;
const blank = (cv) => { probe ||= scratch(); probe.clearRect(0, 0, 24, 24); probe.drawImage(cv, 0, 0, 24, 24); const d = probe.getImageData(0, 0, 24, 24).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) return false; return true; };
// a picture of w x h units, painted at the resolution of the screen when its turn comes
function made(key, w, H, paint, res = 2) { let p = pics.get(key); if (!p) { pics.set(key, p = { cv: null, w, h: H, go() { const k = dpr() * res, cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(H * k); const c = cv.getContext('2d'); c.lineCap = c.lineJoin = 'round'; c.setTransform(k, 0, 0, k, w / 2 * k, H / 2 * k); try { paint(c); } catch (e) { console.warn('howto', key, e.message); } p.cv = cv; } }); queue.push(p); } return p; }
const BACKUP = { icon_hoop: (c) => { for (const [w, k] of [[7, '#8a5c34'], [4.6, '#d9a566']]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.stroke(); } },
  icon_spot: (c) => cross(c, 0, 0, 15, 6, C.cream), icon_badge: (c) => { const p = cutCircle(0, 0, 22, 4); felt(c, p, C.butter, { lift: .2 }); running(c, inset(p, 5), { color: C.rose, w: 2 }); } };
const spr = (name, f = 0) => made(name + '|' + f, 60, 60, (c) => {
  const cv = c.canvas; let ok = false; if (art) try { art(c, name, 0, 0, 58, f); ok = !blank(cv); } catch { /* the stand-in below */ }
  if (!ok) (BACKUP[name] || ((x) => lump(x, name, 0, 0, 54, f)))(c);
}, 1.7);
function put(c, p, x, y, size, { r = 0, sx = 1, sy = 1, a = 1 } = {}) { if (typeof p === 'string') p = spr(p); if (!p.cv || size <= 0 || a <= 0) return; const k = size / max(p.w, p.h); c.save(); c.globalAlpha *= a; c.translate(x, y); if (r) c.rotate(r); c.scale(k * sx, k * sy); c.drawImage(p.cv, -p.w / 2, -p.h / 2, p.w, p.h); c.restore(); }
// stands on its feet: y is the ground
const stand = (c, p, x, y, size, o = {}) => put(c, p, x, y - size / 2 * (o.sy ?? 1), size, o);
function cross(c, x, y, r, w = 3, col = C.cream) { stitch(c, x - r, y + r, x + r, y - r, w, col); stitch(c, x - r, y - r, x + r, y + r, w, col); }

// a round clay world with a face, green shoulders and a pool. r = 50 units
const ball = (tint = 0, sleepy = false, bare = false, plain = false) => made(`ball${tint}${sleepy}${bare}${plain}`, 140, 140, (c) => {
  const [body, shade] = CLAYS[tint % CLAYS.length], p = cutCircle(0, 0, 50, 7 + tint, 1.3), d = c.getTransform().a;
  c.save(); c.shadowColor = 'rgba(3,7,12,.55)'; c.shadowBlur = 11 * d; c.shadowOffsetX = 4 * d; c.shadowOffsetY = 8 * d; c.fillStyle = body; trace(c, p); c.fill(); c.restore();
  c.save(); trace(c, p); c.clip(); const g = c.createRadialGradient(-17, -20, 4, -5, -5, 60); g.addColorStop(0, light(body, .3)); g.addColorStop(.4, body); g.addColorStop(1, shade); c.fillStyle = g; c.fillRect(-60, -60, 120, 120);
  if (!bare) { c.lineCap = 'round'; for (const [col, w] of [[C.pine, 15], [C.moss, 10]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(0, 0, 50, PI * 1.02, PI * 1.93); c.stroke(); }
    c.fillStyle = C.seaDeep; c.beginPath(); c.ellipse(44, 26, 24, 17, -1.05, 0, TAU); c.fill(); c.fillStyle = C.sea; c.beginPath(); c.ellipse(46, 25, 22, 15, -1.05, 0, TAU); c.fill(); c.strokeStyle = '#cdeeea'; c.lineWidth = 1.8; c.beginPath(); c.arc(40, 27, 13, 2.2, 3.7); c.stroke(); }
  const n = c.createRadialGradient(-20, -22, 30, -6, -8, 70); n.addColorStop(0, 'rgba(30,20,44,0)'); n.addColorStop(1, 'rgba(30,20,44,.42)'); c.fillStyle = n; c.fillRect(-60, -60, 120, 120); c.restore();
  if (plain) return;
  c.fillStyle = 'rgba(226,96,96,.4)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 20 - 3, 9, 6, 3.8, 0, 0, TAU); c.fill(); }
  c.fillStyle = c.strokeStyle = '#3a2320'; c.lineWidth = 2.5; for (const s of [-1, 1]) { c.beginPath(); if (sleepy) { c.arc(s * 12 - 3, -2, 5, .3, PI - .3); c.stroke(); } else { c.arc(s * 12 - 3, 0, 3.4, 0, TAU); c.fill(); } }
  c.beginPath(); c.arc(-3, 5, 3.6, .2, PI - .2); c.stroke();
}, 1.7);
// props: [sprite, angle, size, grown 0..1]; angle 0 is the top
const WOODS = [['tree_round', -.62, 20], ['bush', -.2, 11], ['tree_pine', .3, 21], ['cabin', .95, 15], ['tree_tall', -1.25, 19]];
function globe(c, x, y, r, { props = WOODS, rot = 0, tint, sleepy, bare, squash = 0, grown = 1 } = {}) {
  c.save(); c.translate(x, y + r * squash * .5); c.scale(r / 50 * (1 + squash * .6), r / 50 * (1 - squash));
  for (const [s, a, z, k = 1] of props) { const g = pop(k * grown); if (g <= 0) continue; c.save(); c.rotate(a + rot); stand(c, s, 0, -47, z * 1.15, { sx: g, sy: g }); c.restore(); }
  put(c, ball(tint, sleepy, bare, r > 60), 0, 0, 140); c.restore(); // up close it is only a hill
}
// a felt fingertip, pressing at (x, y)
const mitt = () => made('mitt', 60, 84, (c) => { c.rotate(-.34); c.translate(2, 2); const p = cutRect(-11, -34, 22, 80, 11, 5, .7); felt(c, p, '#e9b79a', { lift: .8, seed: 5 }); running(c, inset(p, 3.6), { color: '#fff3dc', w: 1.3, len: 4, gap: 3 }); c.fillStyle = 'rgba(255,240,224,.75)'; c.beginPath(); c.ellipse(0, -22, 5.4, 7, 0, 0, TAU); c.fill(); });
function finger(c, x, y, down = 1, a = 1) { if (a <= 0) return; if (down > .5) { c.strokeStyle = C.cream; c.globalAlpha = .55 * a; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 9 + 3 * down, 0, TAU); c.stroke(); c.globalAlpha = 1; } const k = 1.18 - .18 * down; put(c, mitt(), x + 16 * k, y + 28 * k + (1 - down) * 7, 66 * k, { a }); }
function yarn(c, x0, y0, x1, y1, w = 4) {
  const l = Math.hypot(x1 - x0, y1 - y0); if (l < 2) return; for (const [W, col, o] of [[w + 1, 'rgba(6,8,14,.4)', 2], [w, dark(C.persimmon, .3), 0], [w * .62, C.persimmon, -.5]]) { c.strokeStyle = col; c.lineWidth = W; c.beginPath(); c.moveTo(x0, y0 + o); c.lineTo(x1, y1 + o); c.stroke(); }
  c.strokeStyle = '#ffd9ae'; c.lineWidth = .9; c.beginPath(); const ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (let s = 3; s < l - 2; s += 4.5) { const x = x0 + ux * s, y = y0 + uy * s; c.moveTo(x - uy * w * .4, y + ux * w * .4); c.lineTo(x + ux * 2.4 + uy * w * .4, y + uy * 2.4 - ux * w * .4); } c.stroke();
}
// stitches along f(k) -> [x, y] between k = a and b
function sew(c, f, a, b, n, { w = 2.2, color = C.cream, fill = .58, alpha = 1 } = {}) { c.save(); c.globalAlpha *= alpha; for (let i = 0; i < n; i++) { const k = (i + .1) / n, e = (i + .1 + fill) / n; if (k < a || k > b) continue; const p = f(k), q = f(min(e, 1)); stitch(c, p[0], p[1], q[0], q[1], w, color, .7); } c.restore(); }
function burst(c, x, y, k, { n = 9, r = 26, seed = 3, cols = [C.butter, C.cream, C.blush] } = {}) { if (k <= 0 || k >= 1) return; const q = rng(seed); c.save(); c.globalAlpha *= 1 - k * k; for (let i = 0; i < n; i++) { const a = (i + q() * .7) / n * TAU, d = r * (.35 + out(k) * (.6 + q() * .5)), l = 4 * (1 - k); stitch(c, x + cos(a) * d, y + sin(a) * d, x + cos(a) * (d + l + 1), y + sin(a) * (d + l + 1), 2, cols[i % cols.length], .6); } c.restore(); }
const hop = (k, height) => -4 * height * k * (1 - k);
const swatchOf = ['#1c2f3c', '#5b3148', '#28503f', '#75382a', '#4c6d80', '#1d2850'];
function weave(c, id, w, H) { // each cloth has its own pattern as well as its colour
  c.strokeStyle = light(swatchOf[id], .3); c.globalAlpha = .4; c.lineWidth = 1.6; c.beginPath();
  if (id === 1) for (let x = -w; x < w; x += 7) { c.moveTo(x, -H); c.lineTo(x, H); } else if (id === 2) for (let y = -H; y < H; y += 8) for (let x = -w; x < w; x += 12) { c.moveTo(x, y); c.lineTo(x + 6, y + 6); c.lineTo(x + 12, y); } else if (id === 3) { c.lineWidth = 8; c.globalAlpha = .26; for (let v = -w; v < w; v += 26) { c.moveTo(v, -H); c.lineTo(v, H); c.moveTo(-w, v); c.lineTo(w, v); } } else if (id === 4) for (let v = -w * 2; v < w * 2; v += 20) { c.moveTo(v - H, -H); c.lineTo(v + H, H); c.moveTo(v + H, -H); c.lineTo(v - H, H); }
  c.stroke(); c.globalAlpha = 1; if (id === 0 || id === 5) { const q = rng(id + 2); for (let i = 0; i < 9; i++) cross(c, (q() - .5) * w * 1.7, (q() - .5) * H * 1.7, id ? 3.4 : 2, 1.4, id ? C.butter : C.cream); }
}

// ---- the moving pictures: [w, h] is the room each one needs, s the length of its loop, still the pose it rests in ---------
const S = {};
// 1 throwing
const TH = { x: 104, y: 68, r: 27, sx: 158, sy: 128 };
const lap = (k) => { const a0 = Math.atan2(TH.sy - TH.y, TH.sx - TH.x), a = a0 - k * TAU * 1.42, d0 = Math.hypot(TH.sx - TH.x, TH.sy - TH.y), R = 51, d = k < .2 ? lerp(d0, R, out(k / .2)) : k < .74 ? R : lerp(R, TH.r + 3, ((k - .74) / .26) ** 1.5); return [TH.x + cos(a) * d * 1.18, TH.y + sin(a) * d]; };
S.pull = { box: [214, 170], s: 6.4, still: 1.7, draw(c, t) {
  const pull = io(seg(t, .5, 1.5)), go = seg(t, 2, 4.6), end = seg(t, 4.6, 5.1), p0 = lap(0), p1 = lap(.02), l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / l, uy = (p1[1] - p0[1]) / l, D = 27 * pull;
  const wob = end > 0 && t < 5.8 ? sin((t - 4.6) * 17) * .13 * (1 - seg(t, 4.6, 5.8)) : 0;
  globe(c, TH.x, TH.y, TH.r + 1.6 * io(end), { squash: wob, props: [...WOODS, ['flower_a', -.95, 13, end]] });
  if (t < 4.6) sew(c, lap, go > 0 ? go : 0, go > 0 ? 1 : pull * .75, 46, { alpha: 1 - seg(t, 4.2, 4.6) });
  if (go <= 0) { const x = TH.sx - ux * D, y = TH.sy - uy * D; if (pull > 0) { yarn(c, TH.sx, TH.sy, x, y); cross(c, TH.sx, TH.sy, 2.4, 1.8); } put(c, 'icon_clay', x, y, 23 * pop(seg(t, 0, .35))); finger(c, x, y, seg(t, .3, .5), seg(t, .2, .45)); }
  else { if (go < 1) { const p = lap(go); put(c, 'icon_clay', p[0], p[1], 23, { r: go * 14 }); } finger(c, TH.sx - ux * 27, TH.sy - uy * 27, 1 - seg(t, 2, 2.2), 1 - seg(t, 2.1, 2.5)); }
  const e = lap(1); burst(c, e[0], e[1], seg(t, 4.6, 5.2), { r: 20 });
} };
S.swipe = { box: [112, 84], s: 2.6, still: .95, draw(c, t) {
  const k = io(seg(t, .5, .95)), fly = out(seg(t, .85, 1.7)); for (let i = 0; i < 5; i++) if (k * 5 > i) stitch(c, 40 + i * 5, 66 - i * 8, 42.5 + i * 5, 62 - i * 8, 2.2, C.cream);
  const x = 38 + 26 * k + 40 * fly, y = 68 - 38 * k - 52 * fly; put(c, 'icon_ice', x, y, 20 * pop(seg(t, 0, .3)), { a: 1 - seg(fly, .7, 1) }); finger(c, 38 + 26 * k, 70 - 38 * k, 1 - seg(t, .9, 1.05), seg(t, .1, .35) - seg(t, 1.1, 1.5));
} };
S.swap = { box: [112, 84], s: 3.2, still: .8, draw(c, t) {
  const k = io(seg(t, 1, 1.4)), k2 = io(seg(t, 2.5, 2.9)), m = k - k2, tap = seg(t, .6, .8) - seg(t, .95, 1.15) + seg(t, 2.1, 2.3) - seg(t, 2.45, 2.65), a = m * PI;
  const p = cutRect(8, 60, 74, 34, 14, 4, .6); c.save(); c.globalAlpha = .9; c.fillStyle = '#b5573d'; trace(c, p); c.fill(); running(c, inset(p, 4), { color: '#ffd9ae', w: 1.4, len: 4, gap: 3 }); c.restore();
  const X = (q) => 60 + cos(PI + q) * 25, Y = (q) => 47 + sin(PI + q) * 20, z = (q) => 24 + cos(q) * 7;
  put(c, 'icon_ember', X(a), Y(a), z(a)); put(c, 'icon_seed', X(a + PI), Y(a + PI), z(a + PI)); finger(c, 85, 47, tap, .9);
} };
S.spin = { box: [112, 84], s: 4, still: .9, draw(c, t) { const k = io(seg(t, .5, 1.7)), rot = (k * 1.5 + out(seg(t, 1.7, 3.6)) * .9) - 2.4 * io(seg(t, 3.7, 4)) ; globe(c, 55, 50, 23, { rot: t > 3.7 ? 2.4 + io(seg(t, 3.7, 4)) * (TAU - 2.4) : rot }); finger(c, lerp(38, 78, k), 58 - sin(k * PI) * 6, 1 - seg(t, 1.7, 1.9), seg(t, .1, .4) - seg(t, 1.9, 2.3)); } };
// 2 what rocks do
const grow = (rock, props, extra) => ({ box: [112, 84], s: 3.4, still: 2.4, draw(c, t) {
  const f = seg(t, .3, .95), e = seg(t, .95, 1.7), away = 1 - seg(t, 3.15, 3.4), g = e * away, w = t > .95 && t < 1.9 ? sin((t - .95) * 16) * .05 * (1 - seg(t, .95, 1.9)) : 0;
  extra?.(c, g, t, 0); globe(c, 56, 122, 68, { bare: true, squash: w, props: props.map((p, i) => [p[0], p[1], p[2], seg(g, i * .12, .6 + i * .12)]) }); extra?.(c, g, t, 1);
  if (f < 1) put(c, rock, lerp(20, 56, f), lerp(8, 50, f * f), 25 * pop(seg(t, 0, .25)), { r: f * 3 }); burst(c, 56, 52, seg(t, .95, 1.5), { r: 22 }); if (t > 1) put(c, rock, 15, 16, 19 * pop(seg(t, 1, 1.4)), { a: .95 * away });
} });
S.clay = grow('icon_clay', [], (c, g, t, on) => { if (on || g <= 0) return; const k = pop(g), [b, s] = CLAYS[0]; const p = [20, 74, 32, 60 - 14 * k, 48, 60 - 28 * k, 66, 60 - 26 * k, 80, 60 - 12 * k, 94, 74, 56, 90]; c.save(); trace(c, p); const q = c.createLinearGradient(30, 24, 84, 76); q.addColorStop(0, light(b, .3)); q.addColorStop(.5, b); q.addColorStop(1, s); c.fillStyle = q; c.fill(); c.restore(); });
S.ice = grow('icon_ice', [], (c, g, t, on) => { if (!on || g <= 0) return; const k = pop(g), l = sin(t * 3) * .8; c.save(); c.translate(56, 60); c.scale(k, k); c.fillStyle = '#b06f58'; c.beginPath(); c.ellipse(0, 5, 39, 14.5, 0, 0, TAU); c.fill(); c.fillStyle = C.seaDeep; c.beginPath(); c.ellipse(0, 7, 36, 15, 0, 0, TAU); c.fill(); c.fillStyle = C.sea; c.beginPath(); c.ellipse(0, 5 + l * .4, 34, 12.5, 0, 0, TAU); c.fill(); c.strokeStyle = '#d8f3ef'; c.lineWidth = 1.8; c.beginPath(); for (const [x, y] of [[-20, 3], [-2, 9], [14, 2]]) { c.moveTo(x - 6 + l, y); c.quadraticCurveTo(x + l, y - 4, x + 6 + l, y); } c.stroke(); put(c, 'fish', -4 + sin(t * 2) * 5, 4 + hop(seg(t, 1.8, 2.5), 17), 17 * seg(t, 1.8, 1.95), { r: lerp(-.5, .5, seg(t, 1.8, 2.5)), a: 1 - seg(t, 2.45, 2.5) * .75 }); c.restore(); });
S.ember = grow('icon_ember', [['cactus', -.42, 17], ['cactus', .42, 15]], (c, g, t, on) => { if (!on || g <= 0) return; c.save(); c.globalAlpha = g; const q = c.createRadialGradient(56, 62, 2, 56, 62, 26); q.addColorStop(0, '#ffd27a'); q.addColorStop(.5, 'rgba(239,125,79,.85)'); q.addColorStop(1, 'rgba(201,75,50,0)'); c.fillStyle = q; c.beginPath(); c.ellipse(56, 63, 28, 11, 0, 0, TAU); c.fill(); for (let i = 0; i < 3; i++) { const x = 40 + i * 16, u = (t * .8 + i * .33) % 1; c.globalAlpha = g * (1 - u); c.strokeStyle = '#ffd9ae'; c.lineWidth = 2; c.beginPath(); for (let j = 0; j <= 8; j++) { const y = 52 - u * 16 - j * 1.8, X = x + sin(j * .9 + t * 3) * 2.4; c[j ? 'lineTo' : 'moveTo'](X, y); } c.stroke(); } c.restore(); });
S.seed = grow('icon_seed', [['tree_round', -.3, 23], ['flower_a', -.04, 12], ['tree_pine', .22, 24], ['bush', .45, 12]]);
S.star = { box: [112, 84], s: 3.4, still: 2.3, draw(c, t) { const f = io(seg(t, .5, 1.1)), g = pop(seg(t, 1.1, 1.6)), away = 1 - seg(t, 3.15, 3.4), b = t < 1.1 ? 20 : 20 + 30 * g; if (t < 1.1) put(c, 'icon_star', lerp(20, 50, f), 42, 27 * pop(seg(t, 0, .3)), { r: sin(t * 5) * .2 }); put(c, 'icon_seed', lerp(88, 58, f), 42, b * pop(seg(t, 0, .3)), { a: away }); burst(c, 58, 42, seg(t, 1.1, 1.8), { r: 38, n: 12 }); if (t > 1.1) put(c, 'icon_star', 15, 16, 19 * pop(seg(t, 1.2, 1.6)), { a: away }); } };
// 3 mixtures
const meet = (a, b, n, big) => ({ box: [112, 72], s: 3.6, still: 2.4, draw(c, t) {
  const f = seg(t, .3, 1.3), g = pop(seg(t, 1.3, 1.75)), away = 1 - seg(t, 3.35, 3.6), th = PI * .9 * io(f), d = 40 * (1 - f * f); c.save(); c.globalAlpha = away;
  if (f < 1) { for (const s of [0, PI]) sew(c, (k) => { const D = 40 * (1 - k * k), A = PI * .9 * io(k) + s; return [56 + cos(A) * D, 36 + sin(A) * D * .6]; }, 0, f, 9, { w: 1.8, alpha: .8 }); put(c, a, 56 + cos(th) * d, 36 + sin(th) * d * .6, 25); put(c, b, 56 - cos(th) * d, 36 - sin(th) * d * .6, 25); }
  else put(c, n, 56, 36, (big ? 48 : 44) * g, { r: sin(t * 4) * .05 }); c.restore(); burst(c, 56, 36, seg(t, 1.3, 1.95), { r: 34, n: 12 }); } });
S.meet = meet('icon_ice', 'icon_ember', 'icon_cloud'); S.same = meet('icon_seed', 'icon_seed', 'icon_seed', true);
const sum = (a, b, n, i) => ({ box: [126, 52], s: 4.2, still: 2, draw(c, t) { const u = (t + 4.2 - i * .35) % 4.2, j = (at) => -abs(sin(seg(u, at, at + .45) * PI)) * 5, g = 1 + .18 * sin(seg(u, .9, 1.5) * PI);
  put(c, a, 18, 27 + j(0), 31); put(c, b, 60, 27 + j(.35), 31); stitch(c, 35.5, 27, 42.5, 27, 2.8, C.cream); stitch(c, 39, 23.5, 39, 30.5, 2.8, C.cream); for (const y of [24, 30]) stitch(c, 77, y, 84, y, 2.8, C.cream); put(c, n, 106, 26, 36 * g); } });
[['cloud', 'ice', 'ember'], ['geode', 'clay', 'ember'], ['meadow', 'clay', 'seed'], ['reef', 'ice', 'seed'], ['maple', 'ember', 'seed'], ['snow', 'clay', 'ice']].forEach(([n, a, b], i) => { S[n] = sum('icon_' + a, 'icon_' + b, 'icon_' + n, i); });
// 4 laps
S.laps = { box: [200, 150], s: 8, still: 4.7, draw(c, t) {
  const n = seg(t, .4, 5.2) * 3, land = seg(t, 5.2, 5.7), away = 1 - seg(t, 7.6, 8), R = 56, a = -PI / 2 + n * TAU, fall = io(land), rr = lerp(R, 30, fall), X = 94, Y = 76;
  for (let i = 0; i < 3; i++) { const q = cl(n - i); if (q > 0) sew(c, (k) => { const A = -PI / 2 + k * TAU, r = R + (i - 1) * 6.5; return [X + cos(A) * r, Y + sin(A) * r]; }, 0, q, 34, { w: 2, color: [C.cream, C.butter, C.persimmon][i], alpha: 1 - land }); }
  const bloom = seg(t, 5.7, 7) * away, P = [['tree_round', -.2, 21], ['flower_a', .12, 13], ['tree_pine', .4, 22], ['flower_b', .72, 13], ['tree_tall', -.55, 22], ['flower_c', -.88, 13], ['tree_round', 1.05, 19], ['bush', -1.2, 12], ['flower_a', 1.35, 13], ['tree_pine', -1.55, 20]];
  globe(c, X, Y, 29, { squash: t > 5.7 && t < 6.7 ? sin((t - 5.7) * 15) * .12 * (1 - seg(t, 5.7, 6.7)) : 0, props: P.map((p, i) => [...p, seg(bloom, i * .07, .35 + i * .07)]) });
  if (land < 1) put(c, 'icon_seed', X + cos(a) * rr, Y + sin(a) * rr, 21 * pop(seg(t, 0, .35)), { r: n * 3 }); burst(c, X, Y - 32, seg(t, 5.7, 6.4), { r: 30, n: 13 });
  for (let i = 0; i < 3; i++) { const on = n >= i + 1, q = cutCircle(178, 46 + i * 28, 9.5, 3 + i, .4); c.save(); c.globalAlpha = on ? away : .4; c.fillStyle = on ? [C.cream, C.butter, C.persimmon][i] : '#0d1820'; trace(c, q); c.fill(); if (on) drawText(c, String(i + 1), 178, 46 + i * 28 + 5, { size: 10, color: C.ink, align: 'center', shadow: 0 }); c.restore(); }
} };
S.moon = { box: [168, 100], s: 7, still: 5.6, draw(c, t) {
  const n = seg(t, .3, 4.3) * 5, m = seg(t, 4.4, 5), a = -PI / 2 + (t < 4.3 ? n : 5 + (t - 4.3) * .16) * TAU, X = 78, Y = 50, x = X + cos(a) * 56, y = Y + sin(a) * 32, back = sin(a) < 0;
  sew(c, (k) => [X + cos(k * TAU) * 56, Y + sin(k * TAU) * 32], 0, 1, 34, { w: 1.8, alpha: .35 + .5 * cl(n / 5) }); const rock = () => { if (m < 1) put(c, 'icon_big', x, y, 27 * pop(seg(t, 0, .3)), { a: 1 - m }); if (m > 0) put(c, 'icon_moon', x, y, 29 * pop(m)); };
  if (back) rock(); globe(c, X, Y, 21); if (!back) rock(); burst(c, x, y, seg(t, 4.4, 5.1), { r: 22 });
  for (let i = 0; i < 5; i++) stitch(c, 150, 18 + i * 8, 162, 18 + i * 8, 3, n >= i + 1 ? C.butter : '#40566a');
} };
// 5 hoops, X spots and the moth
S.hoop = { box: [124, 88], s: 3.6, still: 1.25, draw(c, t) {
  const k = seg(t, .3, 1.5), hit = seg(t, .82, 1.5), k2 = seg(t, 1.9, 3.1), x = lerp(8, 122, t < 1.9 ? k : k2), y = 60 + hop(t < 1.9 ? k : k2, 26), ring = (front, z) => { c.strokeStyle = '#7c4f2b'; c.lineWidth = 6; const A = front ? 0 : PI, q = [58, 36]; for (const [w, col] of [[6, '#7c4f2b'], [3.8, '#dba968']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.ellipse(q[0], q[1], 9 * z, 24 * z, .12, A - PI / 2, A + PI / 2); c.stroke(); } if (!front) { c.fillStyle = C.butter; c.fillRect(q[0] - 3, q[1] - 24 * z - 7, 6, 6); } };
  const z = 1 + .16 * sin(seg(t, .88, 1.3) * PI) + .22 * sin(seg(t, 2.48, 2.9) * PI); ring(false, z); sew(c, (q) => [lerp(8, 122, q), 60 + hop(q, 26)], 0, t < 1.9 ? k : k2, 14, { w: 1.8, alpha: .7 }); put(c, 'icon_clay', x, y, 19, { a: 1 - (t < 1.9 ? seg(k, .88, 1) : seg(k2, .88, 1)), r: x * .1 }); ring(true, z);
  burst(c, 58, 36, hit, { r: 26 }); burst(c, 58, 36, seg(t, 2.48, 3.2), { r: 34, n: 14 }); const num = (s, at, X) => { const q = seg(t, at, at + .3) - seg(t, 3.4, 3.6); if (q > 0) { c.save(); c.translate(X, 80); c.scale(pop(q), pop(q)); drawText(c, s, 0, 0, { size: 12, color: C.butter, align: 'center' }); c.restore(); } }; num('1', .95, 48); num('2', 2.55, 70);
} };
S.spot = { box: [124, 88], s: 3.6, still: .9, draw(c, t) {
  const f = seg(t, .6, 1.3), g = seg(t, 1.3, 2.1) * (1 - seg(t, 3.3, 3.6)); globe(c, 62, 128, 72, { squash: t > 1.3 ? sin((t - 1.3) * 16) * .04 * (1 - seg(t, 1.3, 2.2)) : 0, props: [['tree_pine', -.36, 21, seg(g, .1, .7)], ['tree_round', -.12, 24, seg(g, 0, .6)], ['flower_a', .08, 13, seg(g, .2, .8)], ['tree_tall', .28, 23, seg(g, .3, 1)]] });
  const s = (1 - seg(t, 1.3, 1.5)) * pop(seg(t, 0, .4)); if (s > 0) { c.save(); c.translate(62, 65); c.scale(s, s); cross(c, 0, 0, 7.5, 3.6); c.restore(); const q = cutCircle(98, 22, 14, 5, .5); c.fillStyle = C.cream; c.globalAlpha = s; trace(c, q); c.fill(); c.globalAlpha = 1; put(c, 'icon_seed', 98, 22, 20 * s); }
  if (f < 1) put(c, 'icon_seed', lerp(12, 62, f), lerp(20, 60, f * f), 21 * pop(seg(t, .1, .4)), { r: f * 3 }); burst(c, 62, 58, seg(t, 1.3, 2), { r: 30, n: 13 });
} };
S.moth = { box: [124, 88], s: 4.2, still: 1.5, draw(c, t) {
  const nib = t > 1 && t < 2.1, hit = t >= 2.1, k = seg(t, 2.1, 3.1), f = seg(t, 1.6, 2.1); globe(c, 62, 128, 72, { props: [['tree_round', -.14, 25], ['bush', .3, 14]] });
  const x = hit ? 82 + k * 46 : lerp(116, 80, out(seg(t, .1, 1))), y = hit ? 46 - sin(k * PI) * 32 - k * 6 : lerp(8, 47, out(seg(t, .1, 1))) + (nib ? sin(t * 26) * 1.2 : sin(t * 8) * 3), fr = hit ? 3 : nib ? 2 : floor(t * 11) % 2; put(c, spr('pest', fr), x, y, 27, { r: k * 9, sx: -1, a: 1 - seg(k, .8, 1) });
  if (f > 0 && t < 2.6) { const b = seg(t, 2.1, 2.6); put(c, 'icon_clay', lerp(10, 72, f) - b * 26, lerp(12, 42, f) + hop(b, 14) + b * 30, 19, { a: 1 - seg(b, .7, 1), r: f * 5 }); } burst(c, 78, 44, seg(t, 2.1, 2.7), { r: 22 }); } };
// 6 friends
S.movein = { box: [220, 130], s: 6, still: 3.4, draw(c, t) {
  const g = seg(t, .2, 1.4), away = 1 - seg(t, 5.6, 6), k = seg(t, 1.8, 3), A = lerp(-.62, .02, k), hopK = (k * 4) % 1, w = t > 3.1 ? abs(sin((t - 3.1) * 7)) * 5 * (1 - seg(t, 3.1, 4.4)) : 0;
  globe(c, 110, 196, 128, { props: [['bush', -.42, 8, g], ['grass', -.17, 6, g], ['flower_a', .13, 7, seg(g, .2, 1)], ['tree_round', .27, 15, seg(g, .3, 1)], ['tree_tall', .44, 16, seg(g, .4, 1)]] });
  c.save(); c.translate(110, 196); c.rotate(lerp(-.72, -.03, k)); const y = -127 + (k > 0 && k < 1 ? hop(hopK, 10) : -w); stand(c, spr('sheep', k > 0 && k < 1 ? 1 : t > 4.4 && t < 4.6 ? 2 : 0), 0, y + 3, 42, { a: away }); c.restore(); burst(c, 106, 38, seg(t, 3, 3.7), { r: 32, n: 12 }); if (t > 3.2) put(c, 'heart', 130, 34 - out(seg(t, 3.2, 4.4)) * 15, 17 * pop(seg(t, 3.2, 3.6)), { a: 1 - seg(t, 4.2, 4.8) });
} };
const ghost = (n, col) => made('ghost' + n, 60, 60, (c) => { for (const l of outline((x, a, b, s) => (art ? art(x, n, a, b, s, 0) : lump(x, n, a, b, s)), 58)) { c.fillStyle = 'rgba(122,88,58,.12)'; trace(c, l); c.fill(); running(c, l, { color: col, w: 1.8, len: 4.6, gap: 3.4, sh: .2 }); } }, 1.5);
const card = (key, w, H, col, thread) => made('card' + key, w + 24, H + 24, (c) => { const p = cutRect(-w / 2, -H / 2, w, H, 8, hash(key) % 40, .7); felt(c, p, col, { lift: .5, seed: 6 }); running(c, inset(p, 4), { color: thread, w: 1.5, len: 4.4, gap: 3.2 }); });
const lines = (c, x, y, w, n, gap = 7, col = '#8a6d50') => { for (let i = 0; i < n; i++) { const W = i === n - 1 ? w * .6 : w; for (let s = 0; s < W - 3; s += 8) stitch(c, x + s, y + i * gap, x + min(s + 5, W), y + i * gap, 1.8, col, .2); } };
S.riddle = { box: [112, 84], s: 4, still: 1, draw(c, t) { const k = seg(t, 1.7, 2.2), sx = abs(cos(k * PI)); put(c, card('rid', 62, 72, C.page, C.rose), 56, 42, 86, { sx: max(.04, sx) }); if (k < .5) { put(c, ghost('snail', '#a27f58'), 56, 34, 36, { sx }); lines(c, 40, 58, 32, 2, 6); } else { put(c, 'snail', 56, 38, 42, { sx }); if (k >= 1) burst(c, 56, 40, seg(t, 2.2, 2.9), { r: 36, n: 12 }); } } };
S.chat = { box: [112, 84], s: 3.6, still: 1.7, draw(c, t) { const tap = seg(t, .4, .6) - seg(t, .8, 1), b = pop(seg(t, .95, 1.3)) * (1 - seg(t, 3.2, 3.5)), j = abs(sin(seg(t, .8, 1.5) * PI * 2)) * 7; globe(c, 40, 150, 78, { props: [['flower_b', -.32, 12]] }); stand(c, spr('hedgehog', t > 1.4 && t < 1.6 ? 2 : 0), 38, 76 - j, 34, { sy: 1 - .15 * tap }); finger(c, 47, 62, tap, seg(t, .1, .4) - seg(t, 1, 1.4)); if (b > 0) { c.save(); c.translate(56, 40); c.scale(b, b); put(c, card('say', 52, 30, C.cream, C.rose), 25, -18, 76); c.fillStyle = C.cream; c.beginPath(); c.moveTo(6, -5); c.lineTo(18, -5); c.lineTo(2, 7); c.fill(); lines(c, 8, -21, 34, 2, 7); c.restore(); } } };
const coat = (n, k) => made('coat' + n + k, 60, 60, (c) => { if (art) try { art(c, n, 0, 0, 56, { frame: 0, coat: k }); return; } catch { /* the stand-in below */ } lump(c, n, 0, 0, 52); }, 1.7);
S.coats = { box: [112, 84], s: 6.4, still: 2, draw(c, t) { const i = floor(t / 1.6), u = (t % 1.6) / 1.6, k = min(seg(u, 0, .14), 1 - seg(u, .86, 1)); globe(c, 56, 156, 82, { props: [['bush', -.36, 11], ['flower_c', .34, 12]] }); stand(c, coat('fox', [0, 1, 2, 3][i]), 56, 79, 48, { sx: max(.05, io(k)) }); if (i) burst(c, 56, 52, seg(u, .1, .5), { r: 32, n: 11 }); } };
// 7 wishes and goals
S.wish = { box: [220, 150], s: 6.4, still: 1.5, draw(c, t) {
  const cloud = pop(seg(t, .2, .7)) * (1 - seg(t, 2.95, 3.2)), f = seg(t, 1.9, 2.9), j = t > 2.9 ? abs(sin((t - 2.9) * 7)) * 7 * (1 - seg(t, 2.9, 4.2)) : 0, st = seg(t, 3.3, 3.9); globe(c, 84, 92 - j, 35, { squash: t > 2.9 ? sin((t - 2.9) * 14) * .1 * (1 - seg(t, 2.9, 4.2)) : 0 });
  if (cloud > 0) { for (const [x, y, z] of [[118, 58, 9], [130, 47, 14]]) put(c, 'cotton_b', x, y, z * cloud); put(c, 'cotton_a', 164, 34 + sin(t * 2), 82 * cloud); put(c, 'icon_ember', 164, 33 + sin(t * 2), 27 * cloud, { r: sin(t * 3) * .08 }); }
  if (f > 0 && f < 1) { const p = (k) => [lerp(206, 116, k), 126 + hop(k, 26) - k * 24]; sew(c, p, 0, f, 13, { alpha: .8 }); const q = p(f); put(c, 'icon_ember', q[0], q[1], 24, { r: f * 5 }); } burst(c, 114, 100, seg(t, 2.9, 3.5), { r: 24 });
  if (st > 0) { const o = 1 - seg(t, 6, 6.4), y = lerp(80, 48, out(st)); burst(c, 160, y, seg(t, 3.6, 4.4), { r: 40, n: 14 }); put(c, 'icon_star', lerp(110, 160, out(st)), y + sin(t * 3) * 2, 46 * pop(st) * o, { r: sin(t * 2.4) * .14 }); }
} };
const round = (n, on) => made('goal' + n + on, 60, 60, (c) => { const p = cutCircle(0, 0, 25, hash(n) % 30, .7); felt(c, p, on ? C.butter : '#2f4a5b', { lift: .45, seed: 4 }); if (on) running(c, inset(p, 4.4), { color: C.rose, w: 2, len: 5, gap: 3.6 }); if (art) try { art(c, n, 0, 0, 30, 0); } catch { lump(c, n, 0, 0, 28); } }, 1.7);
S.goals = { box: [168, 88], s: 6, still: 3.5, draw(c, t) { ['icon_hoop', 'icon_smoosh', 'icon_moon'].forEach((n, i) => { const x = 30 + i * 54, a = .3 + i * 1.3, k = seg(t, a, a + 1), d = seg(t, a + 1, a + 1.4), away = 1 - seg(t, 5.7, 6); put(c, round(n, 0), x, 42, 50); sew(c, (q) => [x + cos(q * TAU - PI / 2) * 24.5, 42 + sin(q * TAU - PI / 2) * 24.5], 0, k * away, 14, { w: 2.4, color: C.butter }); if (d > 0) { put(c, round(n, 1), x, 42, 54 * pop(d), { a: away, r: (1 - d) * -.5 }); burst(c, x, 42, seg(t, a + 1.1, a + 1.8), { r: 28, n: 12 }); c.save(); c.globalAlpha = away * d; stitch(c, x + 11, 68, x + 16, 74, 3.4, C.cream); stitch(c, x + 16, 74, x + 25, 61, 3.4, C.cream); c.restore(); } }); } };
// 8 full grown
S.name = { box: [220, 150], s: 6.6, still: 5, draw(c, t) {
  const i = t < 1.4 ? 0 : t < 2.6 ? 2 : 3, w = max(...[1.4, 2.6].map((a) => (t > a ? sin((t - a) * 15) * .1 * (1 - seg(t, a, a + 1)) : 0))); globe(c, 74, 78, 40, { tint: i, squash: w }); for (const a of [1.4, 2.6]) burst(c, 74, 78, seg(t, a, a + .7), { r: 52, n: 15 });
  [0, 2, 3].forEach((n, q) => { const x = 150 + q * 25, on = n === i; const [b, s] = CLAYS[n % CLAYS.length]; c.fillStyle = s; c.beginPath(); c.arc(x + .8, 104, on ? 10.5 : 8.5, 0, TAU); c.fill(); c.fillStyle = b; c.beginPath(); c.arc(x, 102.6, on ? 10 : 8, 0, TAU); c.fill(); if (on) { c.strokeStyle = C.cream; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.arc(x, 103, 14, 0, TAU); c.stroke(); c.setLineDash([]); } });
  put(c, card('tag', 84, 38, TAG, C.persimmon), 172, 52, 108, { r: -.04 }); const s = 'Pippin'.slice(0, floor(seg(t, 3.2, 4.8) * 6.01)); c.save(); c.translate(172, 52); c.rotate(-.04); if (s) drawText(c, s, -31, 7, { size: 15, color: C.ink, shadow: .1 }); c.restore();
  const fx = t < 1.2 ? 175 : 200; finger(c, fx, 106, max(seg(t, 1.1, 1.3) - seg(t, 1.5, 1.7), seg(t, 2.3, 2.5) - seg(t, 2.7, 2.9)), seg(t, .7, 1) - seg(t, 2.9, 3.2)); } };
const pouch = (front) => made('pouch' + front, 110, 80, (c) => { const p = front ? cutRect(-44, -20, 88, 54, 16, 9, .8) : cutRect(-44, -30, 88, 60, 14, 8, .8); felt(c, p, front ? '#b5573d' : '#6d2f28', { lift: front ? .7 : .4, seed: 9 }); if (front) { running(c, inset(p, 5), { color: '#ffd9ae', w: 1.8, len: 5.4, gap: 4 }); } });
S.pocket = { box: [112, 84], s: 4.6, still: 3, draw(c, t) { const k = io(seg(t, .5, 1.5)) - io(seg(t, 3.9, 4.5)); put(c, pouch(0), 56, 54, 100); globe(c, 56, lerp(24, 43, k) + sin(t * 2) * .8, 20, { sleepy: k > .6, squash: .04 * sin(t * 2.2), props: WOODS.slice(0, 4) }); put(c, pouch(1), 56, 56, 100); if (k > .9) for (let i = 0; i < 2; i++) { const u = (t * .5 + i * .5) % 1; c.save(); c.globalAlpha = sin(u * PI) * k; drawText(c, 'z', 82 + u * 9, 30 - u * 22, { size: 8 + u * 5, color: C.cream }); c.restore(); } } };
const square = (i) => made('sq' + i, 40, 40, (c) => { const p = cutRect(-14, -14, 28, 28, 3, i + 2, .5); felt(c, p, light(swatchOf[i % 6], .18), { lift: .25, seed: i + 2, fuzz: .5 }); c.save(); trace(c, p); c.clip(); weave(c, i % 6, 14, 14); c.restore(); running(c, inset(p, 2.8), { color: C.cream, w: 1.2, len: 3.4, gap: 2.6 }); if (art) try { art(c, ['icon_planet', 'icon_moon', 'sheep', 'tree_maple', 'icon_snow', 'icon_star', 'icon_meadow', 'icon_hoop'][i % 8], 0, 0, 17, 0); } catch { /* plain cloth is fine */ } });
S.quilt = { box: [112, 84], s: 4, still: 3, draw(c, t) { const k = out(seg(t, .6, 1.4)), sewn = seg(t, 1.5, 2.6); for (let i = 0; i < 8; i++) { const x = 17 + (i % 4) * 26, y = 29 + floor(i / 4) * 26; if (i < 7) put(c, square(i), x, y, 38); else { put(c, square(i), lerp(116, x, k), lerp(-14, y, k), 38 * lerp(1.7, 1, k), { r: (1 - k) * .7, a: 1 - seg(t, 3.8, 4) }); sew(c, (q) => { const e = q * 4, s = floor(e), f = e - s, r = 13.4; return [[x - r + f * 2 * r, y - r], [x + r, y - r + f * 2 * r], [x + r - f * 2 * r, y + r], [x - r, y + r - f * 2 * r]][min(3, s)]; }, 0, sewn * (t < 3.8 ? 1 : 0), 16, { w: 2, color: C.butter }); } } burst(c, 95, 55, seg(t, 2.6, 3.2), { r: 22 }); } };
S.photo = { box: [112, 84], s: 4, still: 2.6, draw(c, t) { const k = out(seg(t, 1, 1.7)) - io(seg(t, 3.6, 4)), snap = seg(t, .7, 1); put(c, 'icon_camera', 30, 46, 42 * (1 + .1 * sin(snap * PI))); if (k > 0) { c.save(); c.translate(lerp(38, 78, k), 42); c.rotate(.09 * k); c.scale(max(.05, k), max(.05, k)); put(c, card('photo', 48, 60, C.page, C.persimmon), 0, 0, 84); c.fillStyle = swatchOf[0]; c.fillRect(-17, -23, 34, 36); globe(c, 0, -3, 10.5); lines(c, -11, 21, 23, 1); c.restore(); } if (snap > 0 && snap < 1) { c.fillStyle = `rgba(255,248,226,${sin(snap * PI) * .55})`; c.beginPath(); c.arc(33, 47, 40 * snap, 0, TAU); c.fill(); } } };
// 9 every day
S.post = { box: [124, 88], s: 5, still: 3, draw(c, t) { const o = io(seg(t, .9, 1.4)) - io(seg(t, 4.4, 4.8)), up = io(seg(t, 1.3, 2)) - io(seg(t, 4, 4.5)), y = 58 + sin(t * 2) * .8, flap = (k) => { c.save(); c.translate(62, y - 19); c.scale(1, k); c.fillStyle = k < 0 ? '#a9563f' : '#d9785a'; c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(-4, 25, 0, 25); c.quadraticCurveTo(4, 25, 34, 0); c.closePath(); c.fill(); c.strokeStyle = '#ffe2bd'; c.lineWidth = 1.5; c.setLineDash([4.4, 3.4]); c.beginPath(); c.moveTo(-28, 2); c.lineTo(0, 21); c.lineTo(28, 2); c.stroke(); c.setLineDash([]); c.restore(); };
  put(c, card('envb', 72, 42, '#a9563f', '#a9563f'), 62, y, 96); if (o > .5) flap(1 - 2 * o); if (up > 0) { c.save(); c.beginPath(); c.rect(0, -20, 124, y + 14 + 20); c.clip(); const Y = y - 4 - up * 27; put(c, card('let', 56, 44, '#fbf1da', C.sea), 62, Y, 80); lines(c, 42, Y - 11, 26, 3, 7); put(c, 'bird', 78, Y - 1, 18); c.restore(); } put(c, card('env', 72, 38, '#c9695b', '#ffe2bd'), 62, y + 3, 96); if (o <= .5) { flap(1 - 2 * o); put(c, 'heart', 62, y + 4, 15 * (1 - 2 * o)); } } };
S.seasons = { box: [124, 88], s: 8, still: 4.8, draw(c, t) { const i = floor(t / 2) % 4, u = (t % 2) / 2, k = pop(seg(u, 0, .22)) * (1 - seg(u, .92, 1)), T = ['tree_round', 'tree_tall', 'tree_maple', 'tree_snow'][i], fall = ['flower_a', null, 'icon_maple', 'knot'][i]; globe(c, 62, 134, 72, { bare: i === 3, props: [[T, -.27, 25, k], [T, .22, 22, k], [i === 3 ? 'pebble' : i === 0 ? 'flower_a' : i === 2 ? 'mushroom' : 'flower_b', 0, 13, k]] });
  if (fall) for (let j = 0; j < 7; j++) { const q = (u * 1.1 + j * .37) % 1; put(c, fall, 10 + j * 17 + sin(q * 7 + j) * 5, -4 + q * 70, i === 3 ? 7 : 9, { r: q * 5 + j, a: sin(q * PI) * (1 - seg(u, .85, 1)) }); } else { put(c, 'balloon', 98, 30 + sin(t * 2) * 3, 30 * k); } } };
const bolt = (i) => made('bolt' + i, 150, 110, (c) => { const p = cutRect(-62, -44, 124, 88, 10, i + 5, 1); felt(c, p, light(swatchOf[i], .1), { lift: .5, seed: i + 5 }); c.save(); trace(c, p); c.clip(); weave(c, i, 64, 46); c.restore(); running(c, inset(p, 5), { color: C.cream, w: 1.6, len: 5, gap: 3.6 }); });
S.cloths = { box: [124, 88], s: 9.6, still: 1, draw(c, t) { const i = floor(t / 1.6) % 6, k = out(seg(t % 1.6, 1.1, 1.6)); put(c, bolt(i), 62, 44, 128); if (k > 0) put(c, bolt((i + 1) % 6), 62 + (1 - k) * 120, 44, 128, { r: (1 - k) * .2 }); globe(c, 62, 48 - abs(sin(k * PI)) * 8, 19); } };
// 10 comfort
S.sound = { box: [124, 88], s: 4, still: 1, draw(c, t) { const off = t > 1.5 && t < 3.5, k = seg(t, 1.5, 1.8) - seg(t, 3.5, 3.8), tap = seg(t, 1.2, 1.45) - seg(t, 1.55, 1.75) + seg(t, 3.2, 3.45) - seg(t, 3.55, 3.75), p = cutCircle(60, 42, 29, 6, .8); c.save(); c.translate(60, 42); c.scale(1 - .08 * tap, 1 - .08 * tap); c.translate(-60, -42); put(c, made('btn', 76, 76, (x) => { const q = cutCircle(0, 0, 29, 6, .8); felt(x, q, '#3c6a72', { lift: .7, seed: 6 }); running(x, inset(q, 4.4), { color: C.cream, w: 1.6, len: 5, gap: 3.6 }); }), 60, 42, 76);
  c.fillStyle = C.cream; c.beginPath(); c.moveTo(44, 37); c.lineTo(50, 37); c.lineTo(58, 30); c.lineTo(58, 54); c.lineTo(50, 47); c.lineTo(44, 47); c.closePath(); c.fill(); c.strokeStyle = C.cream; c.lineWidth = 2.8; c.globalAlpha = 1 - k; for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(59, 42, 8 + i * 6.5 + sin(t * 9) * .7, -.8, .8); c.stroke(); } c.globalAlpha = k; if (k > 0) { stitch(c, 64, 36, 75, 48, 3.2, C.blush); stitch(c, 75, 36, 64, 48, 3.2, C.blush); } c.restore(); finger(c, 74, 56, tap, .92 * (seg(t, .7, 1) - seg(t, 2, 2.3) + seg(t, 2.8, 3.1) - seg(t, 3.8, 4))); } };
S.calmer = { box: [124, 88], s: 6, still: 4, draw(c, t) { const big = 1 - io(seg(t, 2.4, 3)) + io(seg(t, 5.6, 6)), w = sin(t * 9) * .13 * big + sin(t * 2) * .012; globe(c, 62, 48, 23, { squash: w }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const x = 62 + s * (36 + i * 8), a = big * (i ? .85 : 1) + (i ? 0 : .3); if (a <= .02) continue; c.save(); c.globalAlpha = min(1, a); c.strokeStyle = C.cream; c.lineWidth = 2.4; c.beginPath(); c.arc(x - s * 20, 48, 22, s > 0 ? -.45 : PI - .45, s > 0 ? .45 : PI + .45); c.stroke(); c.restore(); } } };
S.saved = { box: [124, 88], s: 4.4, still: 3, draw(c, t) { const k = seg(t, .5, 1.8), P = (q) => (q < .33 ? [lerp(74, 84, q / .33), lerp(46, 58, q / .33)] : [lerp(84, 106, (q - .33) / .67), lerp(58, 28, (q - .33) / .67)]); globe(c, 38, 46, 21, { sleepy: t > 2.2 }); sew(c, P, 0, k * (t < 4.1 ? 1 : 0), 7, { w: 4.4, color: C.butter }); if (k > 0 && k < 1) { const p = P(k); c.strokeStyle = '#e8edf0'; c.lineWidth = 2; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[0] + 13, p[1] - 15); c.stroke(); } burst(c, 90, 44, seg(t, 1.8, 2.5), { r: 30, n: 12 }); } };

// ---- the pages --------------------------------------------------------------------------
const KEYS = [['Arrows', 'aim'], ['Space', 'throw'], ['S', 'swap'], ['A', 'scrapbook'], ['M', 'sound'], ['Esc', 'close']];
const PAGES = [
  { t: 'Throwing', i: 'icon_clay', kind: 'hero', list: [['pull', 'Pull back, then let go.'], ['swipe', 'A quick swipe up throws too.'], ['swap', 'Tap the small rock to swap.'], ['spin', 'Drag the planet to spin it.']] },
  { t: 'The rocks', i: 'icon_seed', list: [['clay', 'Clay piles up into land.'], ['ice', 'Ice melts into sea.'], ['ember', 'Ember keeps the ground warm.'], ['seed', 'Seeds turn it green.'], ['star', 'A gold star makes any rock much bigger.']] },
  { t: 'Mixtures', i: 'icon_smoosh', kind: 'grid', list: [['meet', 'Rocks mix in the air.'], ['same', 'Two alike grow bigger.'], ['cloud', 'Rain cloud'], ['geode', 'Crystals'], ['meadow', 'Meadow'], ['reef', 'Coral reef'], ['maple', 'Maple grove'], ['snow', 'Snowy peak']] },
  { t: 'Laps', i: 'icon_laps', kind: 'hero', list: [['laps', 'Every lap makes a bigger bloom.'], ['moon', 'Five laps turn a big rock into a moon.']] },
  { t: 'Good aim', i: 'icon_hoop', list: [['hoop', 'Thread a hoop, then another, and the bonus grows.'], ['spot', 'The X blooms for the rock it asks for.'], ['moth', 'Bop the moth before it nibbles the leaves.']] },
  { t: 'Friends', i: 'sheep', kind: 'hero', list: [['movein', 'Friends move in when a place suits them.'], ['riddle', 'Scrapbook riddles are clues.'], ['chat', 'Tap a friend for a chat.'], ['coats', 'Look out for rarer coats.']] },
  { t: 'Wishes', i: 'icon_star', kind: 'hero', list: [['wish', 'Grant the wish in the cloud for a gold star.'], ['goals', 'Each planet has three goals, and each one earns a badge.']] },
  { t: 'Full grown', i: 'icon_planet', kind: 'hero', list: [['name', 'Give your planet a name and a colour.'], ['pocket', 'It naps in your pocket. Visit any time.'], ['quilt', 'Each one sews a patch in your quilt.'], ['photo', 'Take its picture to keep or send.']] },
  { t: 'Every day', i: 'bird', list: [['post', 'Morning brings a letter, and it waits for you.'], ['seasons', 'The seasons come and go here too.'], ['cloths', 'Every new planet gets a new cloth.']] },
  { t: 'Comfort', i: 'heart', list: [['sound', 'Tap the speaker for quiet.'], ['calmer', comfort.canBuzz ? 'Buzz and calmer motion are switches in your pocket.' : 'Calmer motion is a switch in your pocket.'], ['saved', 'It saves by itself. Leave any time.']], keys: true },
];

export function createHowto({ atlasIcon } = {}) {
  art = atlasIcon || art; if (!art) import('../art/atlas.js').then((m) => { art = m.drawIcon; pics.clear(); queue = []; still = true; if (open_) show(); }).catch(() => {});
  let cur = 0, open_ = false, raf = 0, T = 0, last = 0, still = true, back = null, x = 0, anim = null, built = false, wide = false, W = 0, H = 0, keyboard = matchMedia('(any-hover: hover) and (any-pointer: fine)').matches, nudged = false, busy = 0;
  const el = h('div', 'ht'), veil = h('div', 'ht-veil'), sheet = h('section', 'ht-sheet'), top = h('h2', 'ht-top'), shut = h('button', 'ht-x'), book = h('div', 'ht-book'), view = h('div', 'ht-view'), track = h('div', 'ht-track'), tabs = h('div', 'ht-tabs');
  el.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'How it works'); sheet.tabIndex = -1; shut.type = 'button'; shut.setAttribute('aria-label', 'Close'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Pages');
  view.append(track); book.append(view); sheet.append(top, book, tabs, shut); el.append(veil, sheet); const pages = [], tabEls = [];

  function build() {
    built = true; top.setAttribute('aria-label', 'How it works'); const tc = textCanvas('How it works', { size: 20, color: C.cream, shadow: .8 }); tc.setAttribute('aria-hidden', 'true'); top.append(tc);
    skin(sheet, (c, w, hh) => { const p = cutRect(0, 0, w, hh + (w < 600 ? 30 : 0), 24, 14, 1.2); felt(c, p, BOARD, { lift: 1, seed: 14 }); running(c, inset(p, 6.5), { color: light(BOARD, .5), w: 2, len: 7, gap: 5, alpha: .8 }); });
    skin(shut, (c, w) => { const p = cutCircle(w / 2, w / 2, w / 2 - 3, 6); felt(c, p, C.rose, { lift: .5 }); stitch(c, w * .36, w * .36, w * .64, w * .64, 3.4, C.cream); stitch(c, w * .64, w * .36, w * .36, w * .64, 3.4, C.cream); });
    // a few leaves lying under the open one
    skin(book, (c, w, hh) => { for (const [d, col] of [[5, mix(LEAF, '#7a5a3a', .28)], [2.5, mix(LEAF, '#7a5a3a', .14)]]) felt(c, cutRect(d, d, w, hh, 13, 20 + d, .8), col, { lift: d > 3 ? .7 : .1, fuzz: 0 }); const p = cutRect(0, 0, w, hh, 13, 4, .9); felt(c, p, LEAF, { lift: .15, seed: 4 }); running(c, inset(p, 5), { color: C.persimmon, w: 1.9, len: 6.4, gap: 4.6 }); });
    PAGES.forEach((P, i) => {
      const page = h('div', 'ht-page'), n = P.list.length - 1, kind = P.kind === 'hero' ? `ht-hero n${n}` : P.kind === 'grid' ? 'ht-grid' : n < 3 ? 'ht-rows few' : 'ht-rows', set = h('div', 'ht-set ' + kind), head = h('h3'); page.id = 'ht-page-' + i; page.setAttribute('role', 'tabpanel'); page.setAttribute('aria-labelledby', 'ht-tab-' + i); page.style.left = i * 100 + '%';
      head.setAttribute('aria-label', P.t); const hc = textCanvas(P.t, { size: 17, color: '#9c4636', shadow: .25 }); hc.setAttribute('aria-hidden', 'true'); head.append(hc);
      const figs = P.list.map(([id, words], j) => { const pic = h('div', 'ht-pic'), cv = h('canvas'); cv.setAttribute('aria-hidden', 'true'); pic.append(cv); const f = h('figure', P.kind === 'hero' && !j ? 'hero' : '', pic, h('figcaption', '', words)); set.append(f); return { id, pic, cv, c: null, w: 0, h: 0, bg: null, s: S[id], seed: i * 9 + j }; });
      let keys = null; if (P.keys) { keys = h('div', 'ht-keys', ...KEYS.flatMap(([k, v]) => [h('b', '', k), h('span', '', v)])); set.append(keys); }
      page.append(head, set); track.append(page); pages.push({ el: page, figs, keys, W: 0, H: 0 });
      const b = h('button', 'ht-tab'); b.type = 'button'; b.id = 'ht-tab-' + i; b.setAttribute('role', 'tab'); b.setAttribute('aria-label', P.t); b.setAttribute('aria-controls', page.id); const cv = h('canvas'); cv.setAttribute('aria-hidden', 'true'); b.append(cv); tabs.append(b); tabEls.push({ b, cv, key: '' });
      b.addEventListener('click', () => { say('press'); go(i); });
    });
  }
  function paintTab(i) { // a felt tag hanging on a loop of thread; the open page's tag is linen and hangs lower
    const { cv, b, key } = tabEls[i], on = i === cur, k = on + '|' + !!art; if (key === k) return; tabEls[i].key = k; const c = canvas(46, 54, cv), p = cutRect(4, 8, 38, on ? 41 : 36, 11, i + 3, .7), col = on ? LEAF : ['#7d4650', '#4b7048', '#a35a3c', '#3c6a72', '#7a5a3a'][i % 5];
    felt(c, p, col, { lift: on ? .5 : .3, seed: i + 3 }); running(c, inset(p, 3.6), { color: on ? C.persimmon : light(col, .55), w: 1.3, len: 4, gap: 3 }); c.strokeStyle = C.cream; c.lineWidth = 2; c.beginPath(); c.moveTo(20, 12); c.bezierCurveTo(16, 0, 30, 0, 26, 12); c.stroke();
    put(c, P_(PAGES[i].i), 23, on ? 28.5 : 26.5, 24); if (on) stitch(c, 17, 44.5, 29, 44.5, 2, C.persimmon, .3); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
  }
  const P_ = (n) => { const p = spr(n); if (!p.cv) { p.go(); const q = queue.indexOf(p); if (q >= 0) queue.splice(q, 1); } return p; };

  // ---- one frame of the open page ----
  function backdrop(f) { const cv = document.createElement('canvas'), c = canvas(f.w, f.h, cv), col = ['#24394a', '#4a3347', '#2c4a42', '#2a4552'][f.seed % 4], p = cutRect(3, 2, f.w - 7, f.h - 8, 14, f.seed + 2, .8), q = rng(f.seed + 5); felt(c, p, col, { lift: .3, seed: f.seed + 2 }); running(c, inset(p, 4.5), { color: light(col, .5), w: 1.5, len: 5, gap: 4, alpha: .75 });
    for (let i = 0, n = min(14, f.w * f.h / 2600); i < n; i++) { const X = 14 + q() * (f.w - 32), Y = 13 + q() * (f.h - 34), k = q(); c.globalAlpha = .5; if (k < .5) cross(c, X, Y, 1.7, 1.2); else { c.fillStyle = k < .8 ? C.cream : C.butter; c.beginPath(); c.arc(X, Y, 1.2, 0, TAU); c.fill(); } } c.globalAlpha = 1;
    f.clip = inset(p, 2); f.bg = cv; }
  function fit() { // sizes for the current page
    const p = pages[cur]; for (const f of p.figs) { const w = f.pic.clientWidth, hh = f.pic.clientHeight; if (!w || !hh || (w === f.w && hh === f.h && f.c)) continue; f.w = w; f.h = hh; f.c = canvas(w, hh, f.cv); backdrop(f); still = true; }
  }
  function paint(quiet) {
    const p = pages[cur]; for (const f of p.figs) { if (!f.c) continue; const { c, s, w, h: hh } = f, k = min((w - 18) / s.box[0], (hh - 16) / s.box[1]); if (k <= 0) continue; c.clearRect(0, 0, w, hh); c.drawImage(f.bg, 0, 0, w, hh);
      c.save(); trace(c, f.clip); c.clip(); c.translate(w / 2 - .5 - s.box[0] * k / 2, hh / 2 - 2 - s.box[1] * k / 2); c.scale(k, k); s.draw(c, quiet ? s.still : T % s.s); c.restore(); }
  }
  function frame(now) {
    if (!open_) return; raf = requestAnimationFrame(frame); if (document.hidden) { last = now; return; } const dt = now - last; if (dt < 31) return; last = now - min(dt % 33.3, 8);
    const quiet = calm(); if (!drag.on || quiet) T += min(dt, 80) / 1000; if (quiet && !still && !queue.length) return;
    still = false; paint(quiet); if (queue.length) { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 9) queue.shift().go(); still = true; } // cut the next few pictures
  }
  const size = () => { if (!open_) return; W = view.clientWidth; H = view.clientHeight; const w = W > H * 1.12; if (w !== wide || !view.dataset.ok) { wide = w; view.dataset.ok = 1; view.classList.toggle('wide', w); } view.classList.toggle('tall', !w && H > 560); moveTo(-cur * W); fit(); still = true; centre(false); };
  new ResizeObserver(size).observe(view);

  // ---- turning pages ----
  const moveTo = (v) => { x = v; track.style.transform = `translate3d(${v}px,0,0)`; };
  function centre(smooth = true) { const b = tabEls[cur]?.b; if (b) tabs.scrollTo({ left: b.offsetLeft - (tabs.clientWidth - b.offsetWidth) / 2, behavior: smooth && !calm() ? 'smooth' : 'auto' }); }
  function show() { pages.forEach((p, i) => { p.el.classList.toggle('near', abs(i - cur) < 2); p.el.toggleAttribute('inert', i !== cur); }); for (let i = 0; i < PAGES.length; i++) paintTab(i); }
  function go(i, { quick = false } = {}) {
    i = max(0, min(PAGES.length - 1, i)); const from = cur, x0 = x, far = abs(i - from); cur = i; anim?.cancel(); anim = null; if (i !== from) T = 0; show(); if (far > 1) pages[from].el.classList.remove('near'); fit(); paint(calm()); centre(!quick); const to = -i * W;
    const start = far > 1 ? to + Math.sign(i - from) * W * .35 : x0; moveTo(to); if (quick || start === to) return;
    anim = track.animate(calm() || far > 1 ? [{ opacity: 0, transform: calm() ? `translate3d(${to}px,0,0)` : `translate3d(${start}px,0,0)` }, { opacity: 1, transform: `translate3d(${to}px,0,0)` }] : [{ transform: `translate3d(${start}px,0,0)` }, { transform: `translate3d(${to}px,0,0)` }], { duration: calm() ? 120 : 280, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }
  const drag = { on: false, axis: '', id: 0, x: 0, y: 0, t: 0, dx: 0, dy: 0, x0: 0 };
  sheet.addEventListener('pointerdown', (e) => { if (drag.on || e.button > 0 || e.target.closest('button, .ht-tabs')) return; Object.assign(drag, { on: true, axis: '', id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, dy: 0, x0: x }); try { sheet.setPointerCapture(e.pointerId); } catch { /* gone already */ } });
  sheet.addEventListener('pointermove', (e) => { if (!drag.on || e.pointerId !== drag.id) return; drag.dx = e.clientX - drag.x; drag.dy = e.clientY - drag.y; if (!drag.axis) { if (Math.hypot(drag.dx, drag.dy) < 8) return; drag.axis = abs(drag.dx) > abs(drag.dy) ? 'x' : 'y'; anim?.cancel(); }
    if (drag.axis === 'x') { const end = (cur === 0 && drag.dx > 0) || (cur === PAGES.length - 1 && drag.dx < 0); moveTo(-cur * W + drag.dx * (end ? .25 : 1)); } else sheet.style.transform = `translateY(${drag.dy > 0 ? drag.dy : drag.dy * .12}px)`; });
  const up = (e) => { if (!drag.on || e.pointerId !== drag.id) return; drag.on = false; const dt = max(1, e.timeStamp - drag.t), lost = e.type === 'pointercancel';
    if (drag.axis === 'x') { const v = drag.dx / dt, turn = !lost && (abs(drag.dx) > W * .28 || (abs(drag.dx) > 22 && abs(v) > .35)); go(cur - (turn ? Math.sign(drag.dx) : 0)); }
    else if (drag.axis === 'y') { if (!lost && (drag.dy > 120 || (drag.dy > 30 && drag.dy / dt > .5))) close(); else { const t = sheet.style.transform; sheet.style.transform = ''; sheet.animate([{ transform: t || 'none' }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.3,1.5,.5,1)' }); } } };
  sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up); veil.addEventListener('click', () => close()); shut.addEventListener('click', () => close());
  for (const n of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'wheel']) el.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
  let wheelT = 0; sheet.addEventListener('wheel', (e) => { const d = abs(e.deltaX) > abs(e.deltaY) ? e.deltaX : 0; if (abs(d) < 18 || e.timeStamp - wheelT < 480 || e.target.closest('.ht-tabs')) return; wheelT = e.timeStamp; go(cur + Math.sign(d)); }, { passive: true });
  // While the book is open the game never hears a key.
  function onKey(e) {
    if (!open_ || e.metaKey || e.ctrlKey || e.altKey) return; e.stopPropagation(); const k = e.key; if (!keyboard && k !== 'Escape') { keyboard = true; keysShown(); }
    if (k === 'Escape') { e.preventDefault(); close(); return; } const to = k === 'ArrowRight' || k === 'PageDown' ? cur + 1 : k === 'ArrowLeft' || k === 'PageUp' ? cur - 1 : k === 'Home' ? 0 : k === 'End' ? PAGES.length - 1 : null;
    if (to !== null) { e.preventDefault(); const f = tabEls.some((q) => q.b === document.activeElement); go(to); if (f) tabEls[cur].b.focus({ preventScroll: true }); return; }
    if (k === 'Tab') { e.preventDefault(); const f = [tabEls[cur].b, shut], i = f.indexOf(document.activeElement); f[i < 0 ? (e.shiftKey ? 1 : 0) : 1 - i].focus({ preventScroll: true }); return; }
    if ((k === ' ' || k === 'Enter') && !sheet.contains(document.activeElement)) e.preventDefault();
  }
  const keysShown = () => { for (const p of pages) if (p.keys) { p.keys.hidden = !keyboard; } if (open_) requestAnimationFrame(() => { fit(); still = true; }); };

  function open(page) {
    if (!built) build(); const i = Number.isFinite(page) ? max(0, min(PAGES.length - 1, page | 0)) : cur; if (open_) { go(i); return; }
    open_ = true; busy++; back = document.activeElement; el.hidden = false; sheet.getAnimations().forEach((a) => a.cancel()); veil.getAnimations().forEach((a) => a.cancel()); el.style.pointerEvents = ''; sheet.style.transform = ''; keysShown(); cur = i; T = 0; size(); go(i, { quick: true }); addEventListener('keydown', onKey, true); say('open', { sheet: 'howto' }); sheet.focus({ preventScroll: true });
    veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 }); sheet.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(105%)' }, { transform: 'none' }], { duration: calm() ? 140 : 340, easing: 'cubic-bezier(.2,1.1,.4,1)' });
    if (!nudged && !calm() && i === 0) { nudged = true; const id = busy; setTimeout(() => { if (open_ && id === busy && cur === 0 && !drag.on && !anim) anim = track.animate([{ transform: 'translate3d(0,0,0)' }, { transform: 'translate3d(-34px,0,0)', offset: .45, easing: 'ease-in-out' }, { transform: 'translate3d(0,0,0)' }], { duration: 760, easing: 'ease-out' }); }, 1100); } // a hint that pages turn
    cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!open_) return false; open_ = false; const id = ++busy; drag.on = false; cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true); say('closed', { sheet: 'howto' }); el.style.pointerEvents = 'none';
    if (back?.isConnected && back !== document.body) back.focus?.({ preventScroll: true }); else document.activeElement?.blur?.(); back = null;
    const from = sheet.style.transform || 'none', o = { duration: calm() ? 120 : 220, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' }; veil.animate([{ opacity: 1 }, { opacity: 0 }], o);
    sheet.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: from === 'none' ? 'translateY(0)' : from }, { transform: 'translateY(105%)' }], o).finished.catch(() => {}).then(() => { if (id !== busy) return; el.hidden = true; pics.clear(); queue = []; for (const p of pages) for (const f of p.figs) { f.c = f.bg = null; f.w = f.h = 0; f.cv.width = f.cv.height = 0; } }); // hand the memory back
    return true;
  }
  return { el, open, close, get isOpen() { return open_; }, get page() { return cur; }, pages: PAGES.length };
}
