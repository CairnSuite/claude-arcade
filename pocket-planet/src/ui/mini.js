// A tucked-away planet as a little clay miniature, drawn from its saved ground, water, green and pigment.
import { canvas, mix, dark, light, C, rng, TAU } from './craft.js';
import { icon } from './parts.js';
const PIG = { clay: C.clay, ice: '#a9c9c6', ember: '#b8563f', seed: '#93a86a' };
const BODY = ['#f7b189', '#fbc492', '#f8a684', '#fdd3a0', '#fbb39c', '#fcb878']; // the clay of each sky, as in gfx/theme.js
const at = (a, i, n) => (a && a.length ? a[Math.floor(i / n * a.length) % a.length] : 0);
const bytes = (a, k = 1) => (a instanceof Uint8Array || a instanceof Uint8ClampedArray ? Array.from(a, (v) => v / 255 * k) : a);

export function bodyColor(p, sky = 0) { let c = BODY[sky % 6]; const g = p.pigment || {}; for (const k in PIG) c = mix(c, PIG[k], Math.min(.5, (g[k] || 0) * .45)); return c; }
export function drawMini(ctx, save, cx, cy, size, { asleep = true, shadow = true } = {}) {
  const p = save.planet || save, sky = save.sky ?? p.sky ?? 0, N = 160, spin = p.spin || 0, ground = p.ground?.length ? p.ground : [60], water = p.water, green = bytes(p.green), snow = bytes(p.snow);
  let mx = 1; const gr = [], wr = []; for (let i = 0; i < N; i++) { gr[i] = at(ground, i, N); wr[i] = at(water, i, N); mx = Math.max(mx, gr[i] + wr[i]); }
  const k = size / 2 / (mx * 1.08), col = bodyColor(p, sky), R = size / 2, r = rng(Math.round((save.wonder || 7) + mx * 10));
  const ang = (i) => spin + i / N * TAU, ring = (f) => { ctx.beginPath(); for (let i = 0; i <= N; i++) { const a = ang(i), q = f(i % N) * k; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); };
  ctx.save(); ctx.translate(cx, cy); ctx.lineCap = ctx.lineJoin = 'round'; const d = ctx.getTransform().a;
  if (shadow) { ctx.save(); ctx.shadowColor = 'rgba(4,6,10,.5)'; ctx.shadowBlur = R * .22 * d; ctx.shadowOffsetX = R * .07 * d; ctx.shadowOffsetY = R * .13 * d; ctx.fillStyle = col; ring((i) => gr[i] + wr[i] * .9); ctx.fill(); ctx.restore(); }
  const G = ctx.createRadialGradient(0, 0, R * .5, 0, 0, R); G.addColorStop(0, C.seaDeep); G.addColorStop(1, C.sea); ctx.fillStyle = G; ring((i) => (wr[i] > .4 ? gr[i] + wr[i] : gr[i] - 2)); ctx.fill();
  ctx.save(); ring((i) => gr[i]); ctx.fillStyle = col; ctx.fill(); ctx.clip();
  for (let i = 0; i < 9; i++) { const a = r() * TAU, q = R * (.2 + r() * .7), g = Object.keys(PIG)[(r() * 4) | 0]; ctx.strokeStyle = mix(col, PIG[g], .55); ctx.globalAlpha = .35 * Math.min(1, .3 + ((p.pigment || {})[g] || 0) * 2); ctx.lineWidth = R * (.05 + r() * .09); ctx.beginPath(); ctx.arc(0, 0, q, a, a + .5 + r() * 1.3); ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.restore();
  const band = (arr, c, w, min) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); let on = false; for (let i = 0; i <= N; i++) { const j = i % N; if (at(arr, j, N) > min && wr[j] < 1.2) { const a = ang(i), q = gr[j] * k - w * .28; ctx[on ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); on = true; } else on = false; } ctx.stroke(); };
  if (green) { band(green, C.pine, R * .13, .3); band(green, C.moss, R * .085, .3); } if (snow) band(snow, '#f3f1ea', R * .1, .35);
  const props = save.props || p.props; if (props?.length) { ctx.save(); const list = props.length > 26 ? props.filter((_, i) => i % Math.ceil(props.length / 26) === 0) : props;
    for (const q of list) { const s = q.sprite || q.s; if (!s || /glow|lit|grass/.test(s)) continue; const a = spin + (q.a ?? 0), i = Math.floor((((q.a ?? 0) / TAU) % 1 + 1) % 1 * N), u = R * .2 * Math.min(1.5, q.size || 1); ctx.save(); ctx.translate(Math.cos(a) * gr[i] * k, Math.sin(a) * gr[i] * k); ctx.rotate(a + Math.PI / 2); icon(ctx, s, 0, -u * .42, u); ctx.restore(); } ctx.restore(); }
  // soft light from the upper left, night at the lower right
  ctx.globalCompositeOperation = 'source-atop'; const S = ctx.createRadialGradient(-R * .4, -R * .45, R * .15, -R * .1, -R * .1, R * 1.25); S.addColorStop(0, 'rgba(255,240,214,.3)'); S.addColorStop(.42, 'rgba(255,240,214,0)'); S.addColorStop(.62, 'rgba(24,20,44,.05)'); S.addColorStop(1, 'rgba(20,18,42,.62)');
  ctx.globalCompositeOperation = 'source-over'; ctx.save(); ring((i) => gr[i] + Math.max(0, wr[i])); ctx.clip(); ctx.fillStyle = S; ctx.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4); ctx.restore();
  // face
  const e = R * .24, y = R * .02; ctx.fillStyle = C.blush; ctx.globalAlpha = .42; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * R * .4, y + R * .17, R * .11, R * .07, 0, 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
  ctx.strokeStyle = ctx.fillStyle = '#3a2320'; ctx.lineWidth = Math.max(1.4, R * .05);
  for (const s of [-1, 1]) { ctx.beginPath(); if (asleep) { ctx.arc(s * e, y - R * .04, R * .1, .25, Math.PI - .25); ctx.stroke(); } else { ctx.arc(s * e, y, R * .06, 0, TAU); ctx.fill(); } }
  ctx.beginPath(); ctx.arc(0, y + R * .1, R * .065, .15, Math.PI - .15); ctx.stroke(); ctx.restore();
}
export function miniCanvas(save, size) { const c = canvas(size, size, undefined, Math.ceil(size * .14)); drawMini(c, save, size / 2, size / 2, size * .84); return c.canvas; }
