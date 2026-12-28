// The quilt (one patch for every finished planet) and the morning post (envelope, letter, errand).
// createQuilt({ meta, shell, atlasIcon }) and createPost({ meta, shell, atlasIcon, nameOf, onGift }) each give an `el` to put inside the UI root.
import { canvas, felt, feltPattern, running, inset, cutRect, cutCircle, drawText, ropeText, stitch, trace, dark, light, mix, C, hash, rng, TAU } from './craft.js';
import { h, skin, patch as feltPatch, button, wordButton, letters, icon as artIcon, whenArt, say, calm, SPRING, OUT } from './parts.js';
import { BY } from './content.js';
import { TINTS } from '../config.js';
import { fill } from '../meta/letters.js';
import { BORDER_EVERY, MEDALLION_EVERY, dateOf } from '../meta/meta.js';

const CLOTH = [['#23515c', '#4a868b'], ['#6d3a50', '#a9687e'], ['#2f6a55', '#6a9f7e'], ['#8c4330', '#c07a57'], ['#5b8199', '#a3c1cd'], ['#2a3568', '#5a70ae']];
const THREAD = ['#f4c361', '#f3b9a0', '#f6e7cb', '#f4c361', '#fbf5ea', '#bfe3e4'], BLOOM = ['#e9836f', '#f4c361', '#b49ac6', '#ef7d4f', '#8fb7cf', '#c9695b'];
const hexOf = (t) => '#' + t.body.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join(''), CLAY = TINTS.map(hexOf);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dayText = (day) => { const { y, m, d } = dateOf(day); return `${d} ${MONTHS[m - 1]} ${y}`; };
const U = 100, EDGE = 60; // one patch, and the border round the outside, in quilt units

/* ---------- where patch number i lives: a square spiral, so nothing already sewn ever moves ---------- */
export function cellOf(i) {
  if (i === 0) return [0, 0]; const k = Math.ceil((Math.sqrt(i + 1) - 1) / 2), s = 2 * k, j = i - (s - 1) ** 2, side = Math.floor(j / s), o = j % s;
  return side === 0 ? [k, k - 1 - o] : side === 1 ? [k - 1 - o, -k] : side === 2 ? [-k, -k + 1 + o] : [-k + 1 + o, k];
}

/* ---------- cloth ---------- */
function weave(c, sky, col, seed) { // each sky's own cloth, over 100 x 100
  const r = rng(seed); c.strokeStyle = c.fillStyle = col; c.lineCap = 'round'; c.beginPath();
  if (sky === 0) { c.lineWidth = 2.1; for (let y = 2; y < 104; y += 7) for (let x = 0; x < 104; x += 8) { c.moveTo(x, y); c.lineTo(x + 4, y + 4.4); c.lineTo(x + 8, y); } c.stroke(); }
  else if (sky === 1) { c.lineWidth = 3.4; for (let x = 4; x < 100; x += 8) { c.moveTo(x, 0); c.lineTo(x, 100); } c.stroke(); }
  else if (sky === 2) { c.lineWidth = 2; for (let x = 0; x < 100; x += 12) for (let y = -8; y < 104; y += 5) { const f = (x / 12) & 1; c.moveTo(x + 1, y + (f ? 8 : 0)); c.lineTo(x + 11, y + (f ? 0 : 8)); } c.stroke(); }
  else if (sky === 3) { c.globalAlpha *= .55; for (let q = 6; q < 100; q += 26) { c.fillRect(q, 0, 11, 100); c.fillRect(0, q, 100, 11); } c.lineWidth = 1.4; for (let q = 23; q < 100; q += 26) { c.moveTo(q, 0); c.lineTo(q, 100); c.moveTo(0, q); c.lineTo(100, q); } c.stroke(); }
  else if (sky === 4) { c.lineWidth = 1.7; c.setLineDash([5, 3.6]); for (let q = -100; q < 200; q += 20) { c.moveTo(q, 0); c.lineTo(q + 100, 100); c.moveTo(q, 0); c.lineTo(q - 100, 100); } c.stroke(); c.setLineDash([]); }
  else { for (let i = 0; i < 26; i++) { const x = r() * 100, y = r() * 100, q = 1 + r() * 1.7; c.moveTo(x + q, y); c.arc(x, y, q, 0, TAU); } c.fill(); }
}
function print(c, kind, col, seed) { // cotton prints
  c.fillStyle = c.strokeStyle = col; c.beginPath();
  if (kind === 0) { for (let y = 5, n = 0; y < 104; y += 11, n++) for (let x = n & 1 ? 5 : 11; x < 104; x += 12) { c.moveTo(x + 2.3, y); c.arc(x, y, 2.3, 0, TAU); } c.fill(); }
  else if (kind === 1) { c.globalAlpha *= .42; for (let q = 0; q < 100; q += 14) { c.fillRect(q, 0, 7, 100); c.fillRect(0, q, 100, 7); } }
  else { const r = rng(seed); for (let y = 8, n = 0; y < 104; y += 18, n++) for (let x = n & 1 ? 8 : 18; x < 104; x += 20) { const a = r() * TAU; for (let i = 0; i < 5; i++) { const X = x + Math.cos(a + i * 1.257) * 3.1, Y = y + Math.sin(a + i * 1.257) * 3.1; c.moveTo(X + 2, Y); c.arc(X, Y, 2, 0, TAU); } } c.fill(); }
}
function scallop(x, y, r, n, d, seed) { const p = [], N = n * 8, a0 = rng(seed)() * .3; for (let i = 0; i < N; i++) { const a = i / N * TAU + a0, q = r + d * Math.abs(Math.cos(a * n / 2)) - d; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } return p; }
function sewButton(c, x, y, r, col) {
  c.fillStyle = 'rgba(6,8,14,.4)'; c.beginPath(); c.arc(x + r * .14, y + r * .3, r * 1.04, 0, TAU); c.fill(); c.fillStyle = dark(col, .3); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x - r * .04, y - r * .06, r * .9, 0, TAU); c.fill();
  c.strokeStyle = dark(col, .28); c.lineWidth = r * .14; c.beginPath(); c.arc(x, y, r * .62, 0, TAU); c.stroke(); c.strokeStyle = light(col, .6); c.lineWidth = r * .12; c.beginPath(); c.arc(x, y, r * .8, 3.5, 4.9); c.stroke(); stitch(c, x - r * .24, y - r * .24, x + r * .24, y + r * .24, r * .2, C.cream, .6); stitch(c, x + r * .24, y - r * .24, x - r * .24, y + r * .24, r * .2, C.cream, .6);
}
const BTN = { hoop: '#f4c361', friend: '#e9836f', moon: '#bfe3e4', smoosh: '#d99a78', spot: '#ef7d4f', pest: '#b49ac6', wish: '#c9695b', laps: '#3fa7a6', grow: '#7fa65a', other: '#f6e7cb' };

/** One patch in 100 x 100 units. fine = false leaves out threads nobody could see. */
function paintPatch(c, p, i, icon, fine) {
  const sky = p.sky % 6, k = hash(p.name + i), [a, b] = CLOTH[sky], style = [0, 1, 2, 0, 1][(i + (k % 2)) % 5], base = style === 0 ? a : style === 1 ? b : mix(b, '#fbf3e2', .8), clay = CLAY[p.tint % CLAY.length], th = THREAD[sky];
  c.save(); c.beginPath(); c.rect(0, 0, U, U); c.clip(); c.fillStyle = base; c.fillRect(0, 0, U, U); if (style < 2) { c.fillStyle = feltPattern(c, base); c.fillRect(0, 0, U, U); }
  c.save(); c.globalAlpha = style === 2 ? .75 : .5; if (style === 2) print(c, k % 3, b, k); else weave(c, sky, style ? light(b, .3) : mix(a, b, .62), k); c.restore();
  if (p.twist) { c.fillStyle = BLOOM[hash(p.twist) % 6]; c.beginPath(); c.moveTo(0, 0); c.lineTo(31, 0); c.lineTo(0, 31); c.fill(); if (fine) running(c, [30, 4, 4, 30], { closed: false, color: C.cream, w: 1.5, len: 4, gap: 3 }); }
  const shape = [cutCircle(50, 50, 33, k % 40, 1), scallop(50, 50, 37, 9, 5, k), cutRect(18, 18, 64, 64, 15, k % 40, 1.4), scallop(50, 50, 38, 6, 7, k)][(k >> 3) % 4], under = light(clay, .16);
  felt(c, shape, under, { lift: fine ? .55 : .4, seed: k % 60, fuzz: fine ? .8 : 0 }); if (fine) running(c, inset(shape, 4.2), { color: mix(under, '#8a4632', .55), w: 1.5, len: 4.6, gap: 3.4, seed: k % 50 });
  c.save(); c.globalAlpha = .22; c.fillStyle = '#2a1420'; c.beginPath(); c.ellipse(52, 72, 17, 4, 0, 0, TAU); c.fill(); c.restore(); icon(c, p.motif, 50, 49, 47);
  p.badges.slice(0, 3).forEach((g, j) => sewButton(c, j === 1 ? 14 : 86, j === 2 ? 14 : 86, 7, BTN[g] || BTN.other));
  // the soft swell of wadding between the seams
  const G = (x0, y0, x1, y1, col, o) => { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, `rgba(${col},${o})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, U, U); };
  G(0, U, 0, 82, '14,8,20', .42); G(U, 0, 84, 0, '14,8,20', .34); G(0, 0, 0, 13, '14,8,20', .2); G(0, 0, 13, 0, '14,8,20', .16); c.save(); c.globalCompositeOperation = 'soft-light'; const g = c.createRadialGradient(34, 28, 4, 42, 38, 66); g.addColorStop(0, 'rgba(255,248,230,.6)'); g.addColorStop(1, 'rgba(255,248,230,0)'); c.fillStyle = g; c.fillRect(0, 0, U, U); c.restore();
  if (fine) running(c, cutRect(5.5, 5.5, 89, 89, 5, k % 30, .5), { color: th, w: 1.8, len: 5.4, gap: 4, seed: k % 90 });
  c.restore();
}
/** Every 30th patch: a big star medallion, laid over the seams round it. */
function paintMedal(c, p, i, icon, fine) {
  const k = hash(p.name + i), [a, b] = CLOTH[p.sky % 6], star = []; for (let j = 0; j < 32; j++) { const q = j / 32 * TAU - Math.PI / 2, r = j % 4 === 0 ? 76 : j % 4 === 2 ? 55 : 64; star.push(50 + Math.cos(q) * r, 50 + Math.sin(q) * r); }
  felt(c, star, '#f4c361', { lift: .9, seed: 7, fuzz: fine ? .8 : 0 }); if (fine) running(c, inset(star, 5), { color: '#b9502b', w: 1.9, len: 5.4, gap: 4 });
  const q = scallop(50, 50, 52, 12, 5, k); felt(c, q, a, { lift: .5, seed: 9, fuzz: fine ? .8 : 0 }); c.save(); trace(c, q); c.clip(); c.globalAlpha = .5; weave(c, p.sky % 6, mix(a, b, .6), k); c.restore();
  const r = cutCircle(50, 50, 36, k % 40, 1); felt(c, r, light(CLAY[p.tint % CLAY.length], .16), { lift: .5, seed: 4, fuzz: fine ? .8 : 0 }); if (fine) running(c, inset(r, 4), { color: '#b9502b', w: 1.6, len: 5, gap: 3.6 }); icon(c, p.motif, 50, 49, 54);
}
function paintBloom(c, n) { // 60 x 60, a felt flower for the border
  const col = BLOOM[n % 6], r = rng(n + 3), petals = 5 + n % 3, a0 = r() * TAU;
  for (let i = 0; i < petals; i++) { const a = a0 + i / petals * TAU; felt(c, cutCircle(30 + Math.cos(a) * 12.5, 30 + Math.sin(a) * 12.5, 9.6, n + i, .7), i & 1 ? col : light(col, .13), { lift: .28, seed: n + i, fuzz: .5 }); }
  felt(c, cutCircle(30, 30, 7.4, n, .4), n % 6 === 1 ? '#c9695b' : '#f4c361', { lift: .25, seed: 3, fuzz: .5 }); for (let i = 0; i < 5; i++) { const a = i * 1.257 + a0; stitch(c, 30 + Math.cos(a) * 2, 30 + Math.sin(a) * 2, 30 + Math.cos(a) * 4.6, 30 + Math.sin(a) * 4.6, 1.3, C.cream, .4); }
}
const cv = (px) => { const e = document.createElement('canvas'); e.width = e.height = px; const c = e.getContext('2d'); c.lineCap = c.lineJoin = 'round'; return c; };

/* ---------- drawing the whole thing ---------- */
function createPainter(icon) {
  const cache = new Map(), blooms = new Map(); let spent = 0;
  const STEPS = [44, 96, 200, 380], bucket = (px) => STEPS.find((s) => s >= px * .92) || 380;
  function tile(p, i, px, now) { // the best picture we have; paints a better one when there is time
    const s = bucket(px), key = i + '|' + s, hit = cache.get(key); if (hit && hit.p === p.key) { cache.delete(key); cache.set(key, hit); return hit; }
    if (!now && spent > 8) { for (const q of [96, 44, 200, 380]) { const e = cache.get(i + '|' + q); if (e && e.p === p.key) return e; } return null; }
    const t = performance.now(), medal = (i + 1) % MEDALLION_EVERY === 0, c = cv(s), fine = s > 60; c.scale(s / U, s / U); paintPatch(c, p, i, icon, fine); const e = { p: p.key, c: c.canvas, m: null };
    if (medal) { const z = cv(Math.ceil(s * 1.7)); z.scale(s / U, s / U); z.translate(35, 35); paintMedal(z, p, i, icon, fine); e.m = z.canvas; }
    cache.set(key, e); let area = 0; for (const [k] of cache) area += (+k.split('|')[1]) ** 2; for (const [k] of cache) { if (area < 9e6) break; if (k !== key) { area -= (+k.split('|')[1]) ** 2; cache.delete(k); } }
    spent += performance.now() - t; return e;
  }
  const bloom = (n, px) => { const s = px > 80 ? 160 : px > 30 ? 80 : 32, k = n % 12 + '|' + s; let e = blooms.get(k); if (!e) { const c = cv(s); c.scale(s / 60, s / 60); paintBloom(c, n % 12); blooms.set(k, e = c.canvas); } return e; };
  /** quilt space -> ctx via z (pixels per unit, css) and ox, oy; d = device pixels per css pixel. Returns true when every patch was drawn at full quality. */
  function draw(c, list, box, z, ox, oy, W, H, d, now, skip = -1) {
    spent = 0; let full = true; const [x0, y0, x1, y1] = box, X = (u) => ox + u * z, Y = (u) => oy + u * z, w = (x1 - x0) * z, hh = (y1 - y0) * z, E = EDGE * z;
    // cream border, bound in persimmon, lying on the wool
    c.save(); c.shadowColor = 'rgba(3,5,10,.55)'; c.shadowBlur = Math.min(46, 30 * z + 8) * d; c.shadowOffsetY = Math.min(20, 14 * z + 3) * d; c.fillStyle = '#a8472a'; c.beginPath(); c.roundRect(X(x0) - E, Y(y0) - E, w + 2 * E, hh + 2 * E, 14 * z); c.fill(); c.restore();
    c.save(); c.beginPath(); c.roundRect(X(x0) - E, Y(y0) - E, w + 2 * E, hh + 2 * E, 14 * z); c.fillStyle = feltPattern(c, '#cf6440'); c.fill(); c.beginPath(); c.roundRect(X(x0) - E + 8 * z, Y(y0) - E + 8 * z, w + 2 * E - 16 * z, hh + 2 * E - 16 * z, 8 * z); c.fillStyle = '#f0e0c0'; c.fill(); c.fillStyle = feltPattern(c, '#f0e0c0'); c.fill(); c.restore();
    const rect = (o, col, lw, dash, off) => { c.strokeStyle = col; c.lineWidth = lw * z; c.setLineDash(dash.map((v) => v * z)); c.strokeRect(X(x0) - o * z, Y(y0) - o * z + off * z, w + 2 * o * z, hh + 2 * o * z); c.setLineDash([]); };
    if (z * d > .35) { rect(56, 'rgba(60,20,10,.45)', 2, [6, 5], .9); rect(56, '#f9d9a8', 1.8, [6, 5], 0); rect(5, 'rgba(80,50,20,.35)', 1.6, [5, 4.4], .8); rect(5, '#b98a5c', 1.5, [5, 4.4], 0); }
    // the vine: a bud for each patch since the last flower, a flower for every seventh
    const per = 2 * (x1 - x0 + y1 - y0) + 8 * 29, n = list.length + (skip >= 0 ? -1 : 0), open = Math.floor(n / BORDER_EVERY), slots = Math.max(open + 1, Math.round(per / 118)), at = (s) => { // along the middle of the border, corners cut round
        s = ((s % per) + per) % per; const L = x1 - x0 + 58, M = y1 - y0 + 58, side = s < L ? 0 : s < L + M ? 1 : s < 2 * L + M ? 2 : 3, len = side & 1 ? M : L, e = s - [0, L, L + M, 2 * L + M][side], v = Math.max(15, Math.min(len - 15, e)), wob = Math.sin(s / per * TAU * Math.round(per / 118)) * 8 * Math.min(1, Math.min(e, len - e) / 50);
        return side === 0 ? [x0 - 29 + v, y0 - 29 + wob] : side === 1 ? [x1 + 29 - wob, y0 - 29 + v] : side === 2 ? [x1 + 29 - v, y1 + 29 - wob] : [x0 - 29 + wob, y1 + 29 - v]; };
    c.lineJoin = 'round'; for (const [col, lw, o] of [['rgba(50,40,20,.3)', 4.4, 1.6], ['#5f8a4c', 3.6, 0], ['#a3c47e', 1.1, -.7]]) { c.strokeStyle = col; c.lineWidth = lw * z; c.beginPath(); for (let s = 0; s <= per; s += 10) { const q = at(s); c.lineTo(X(q[0]), Y(q[1] + o)); } c.closePath(); c.stroke(); }
    const see = (q, r) => X(q[0]) > -r && Y(q[1]) > -r && X(q[0]) < W + r && Y(q[1]) < H + r;
    for (let s = 14, j = 0; s < per; s += 29.5, j++) { const q = at(s); if (!see(q, 20 * z)) continue; const a = (j & 1 ? 1 : -1) * .9 + (s > (x1 - x0) + 58 && s < (x1 - x0) + (y1 - y0) + 116 || s > per - (y1 - y0) - 58 ? 1.57 : 0); c.save(); c.translate(X(q[0]), Y(q[1])); c.rotate(a); c.fillStyle = j % 3 ? '#7fa65a' : '#4c7a4f'; c.beginPath(); c.ellipse(9 * z, 0, 8.4 * z, 4.2 * z, 0, 0, TAU); c.fill(); if (z > .5) { c.strokeStyle = 'rgba(246,231,203,.55)'; c.lineWidth = 1.1 * z; c.beginPath(); c.moveTo(3 * z, 0); c.lineTo(14 * z, 0); c.stroke(); } c.restore(); }
    const step = Math.max(1, Math.floor(slots * .382)), g = (a, b) => (b ? g(b, a % b) : a); let hop = step; while (g(hop, slots) > 1) hop++; // flowers open all round, never in a queue
    for (let j = 0; j < Math.min(open, slots); j++) { const q = at((j * hop % slots + .5) * per / slots); if (see(q, 40 * z)) c.drawImage(bloom(j * 7 + (j >> 2), 60 * z * d), X(q[0] - 27), Y(q[1] - 27), 54 * z, 54 * z); }
    if (open < slots) { const q = at((open * hop % slots + .5) * per / slots), b = n % BORDER_EVERY; for (let j = 0; j < b; j++) { const a = j * 2.4, r = b > 1 ? 7.4 : 0, x = X(q[0] + Math.cos(a) * r), y = Y(q[1] + Math.sin(a) * r); c.fillStyle = 'rgba(50,30,20,.3)'; c.beginPath(); c.arc(x + z, y + 1.6 * z, 4.6 * z, 0, TAU); c.fill(); c.fillStyle = BLOOM[open % 6]; c.beginPath(); c.arc(x, y, 4.4 * z, 0, TAU); c.fill(); } }
    // muslin where the next patches will go
    c.fillStyle = '#dcc69c'; c.fillRect(X(x0), Y(y0), w, hh); c.fillStyle = feltPattern(c, '#dcc69c'); c.fillRect(X(x0), Y(y0), w, hh);
    const cols = (x1 - x0) / U, rows = (y1 - y0) / U; if (list.length < cols * rows || skip >= 0) { c.strokeStyle = 'rgba(120,86,50,.5)'; c.lineWidth = 1.6 * z; c.setLineDash([6 * z, 6 * z]); for (let i = list.length + (skip >= 0 ? -1 : 0), e = 0; e < cols * rows && i < list.length + 4 * cols + 4; i++) { const [gx, gy] = cellOf(i); if (gx * U < x0 || gy * U < y0 || gx * U >= x1 || gy * U >= y1) continue; e++; c.strokeRect(X(gx * U + 8), Y(gy * U + 8), 84 * z, 84 * z); } c.setLineDash([]); }
    const px = U * z * d, medals = [];
    for (let i = 0; i < list.length; i++) {
      if (i === skip) continue; const p = list[i], x = X(p.x), y = Y(p.y), s = U * z; if (x > W || y > H || x + s < 0 || y + s < 0) { if (!((i + 1) % MEDALLION_EVERY === 0 && x < W + s && y < H + s && x > -2 * s && y > -2 * s)) continue; }
      const t = tile(p, i, px, now); if (!t) { full = false; c.fillStyle = CLOTH[p.sky % 6][i & 1]; c.fillRect(x, y, s + .5, s + .5); continue; } if (!now && !cache.has(i + '|' + bucket(px))) full = false;
      c.drawImage(t.c, x, y, s + .4, s + .4); if (t.m) medals.push(t.m, x - .35 * s, y - .35 * s, t.m.width / t.c.width * s);
    }
    for (let i = 0; i < medals.length; i += 4) c.drawImage(medals[i], medals[i + 1], medals[i + 2], medals[i + 3], medals[i + 3]);
    return full;
  }
  return { draw, tile, clear: () => cache.clear() };
}
const placed = (q) => q.map((p, i) => { const [x, y] = cellOf(i); return { ...p, x: x * U, y: y * U, key: p.name + p.sky + p.tint + p.motif }; });
const boxOf = (l, min = 1) => { const b = [0, 0, U, U]; for (const p of l) { b[0] = Math.min(b[0], p.x); b[1] = Math.min(b[1], p.y); b[2] = Math.max(b[2], p.x + U); b[3] = Math.max(b[3], p.y + U); } return b; };
const iconFrom = (f) => (f ? (c, n, x, y, s, fr) => { try { f(c, n, x, y, s, fr); } catch { artIcon(c, n, x, y, s, fr); } } : artIcon);

export function createQuilt({ meta, shell, atlasIcon } = {}) {
  const icon = iconFrom(atlasIcon), paint = createPainter(icon), el = h('section', 'qp-quilt'), view = h('canvas', 'qp-view'), tag = h('div', 'qp-tag'), foot = h('p', 'qp-foot'), title = letters('My quilt', { size: 23, color: C.cream, shadow: .8 }, 'h2');
  el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'My quilt'); view.setAttribute('role', 'img'); tag.setAttribute('aria-live', 'polite');
  const shut = button('Close', 'qp-x', (c, w) => { const p = cutCircle(w / 2, w / 2, w / 2 - 3, 6); felt(c, p, C.rose, { lift: .5 }); stitch(c, w * .36, w * .36, w * .64, w * .64, 3.4, C.cream); stitch(c, w * .64, w * .36, w * .36, w * .64, 3.4, C.cream); }, () => close());
  const share = wordButton('Save a picture', () => { share.disabled = true; requestAnimationFrame(async () => { try { await shell?.savePicture?.('my-quilt.png', picture(1080, 1350).toDataURL('image/png')); } finally { share.disabled = false; } }); }, { size: 17 });
  const back = wordButton('Make a planet', () => close(), { size: 18 }), empty = h('div', 'qp-empty', h('p', '', 'Your first finished planet is sewn on here.'), back), bar = h('div', 'qp-bar', foot, share); el.append(view, title, shut, bar, empty, tag);
  skin(tag, (c, w, H) => { const p = cutRect(0, 0, w, H, 13, 5, .8); felt(c, p, C.page, { lift: .9, seed: 5 }); running(c, inset(p, 5), { color: C.persimmon, w: 1.6, len: 5, gap: 4 }); });
  let list = [], box = [0, 0, U, U], z = 1, cx = 0, cy = 0, zMin = .1, W = 0, H = 0, D = 1, raf = 0, on = false, sel = -1, vx = 0, vy = 0, tw = null, drop = null, opener = null, ctx = null;
  const top = 66, low = 126, zMax = () => Math.max(2.1, zMin);
  function size() { W = el.clientWidth; H = el.clientHeight; if (!W) return; ctx = canvas(W, H, view); D = ctx.getTransform().a; const w = box[2] - box[0] + 2 * EDGE, hh = box[3] - box[1] + 2 * EDGE; zMin = Math.min((W - 30) / w, (H - top - low - 14) / hh, 2); }
  const fit = () => { z = zMin; cx = (box[0] + box[2]) / 2; cy = (box[1] + box[3]) / 2; };
  const midY = () => top + (H - top - low) / 2, ox = () => W / 2 - cx * z, oy = () => midY() - cy * z;
  function hold() { z = Math.min(zMax(), Math.max(zMin * .85, z)); const m = EDGE, hw = W / 2 / z, hv = (H - top - low) / 2 / z, lim = (v, a, b, q) => (b - a < 2 * q ? (a + b) / 2 : Math.min(b - q, Math.max(a + q, v))); cx = lim(cx, box[0] - m - 20, box[2] + m + 20, hw); cy = lim(cy, box[1] - m - 20, box[3] + m + 20, hv); }
  const wake = () => { if (!raf && on) raf = requestAnimationFrame(frame); };
  function frame(t) {
    raf = 0; if (!on || !ctx) return; let again = false;
    if (tw) { const k = Math.min(1, (t - tw.t) / tw.ms), e = 1 - (1 - k) ** 3; z = tw.z0 * (tw.z1 / tw.z0) ** e; cx = tw.x0 + (tw.x1 - tw.x0) * e; cy = tw.y0 + (tw.y1 - tw.y0) * e; if (k >= 1) tw = null; else again = true; }
    else if (!touches.size && (Math.abs(vx) > .05 || Math.abs(vy) > .05)) { cx -= vx / z; cy -= vy / z; vx *= .92; vy *= .92; hold(); again = true; }
    ctx.clearRect(0, 0, W, H); let skip = -1; if (drop) { const k = (t - drop.t) / 620; if (k < 1) { skip = list.length - 1; again = true; } else { drop = null; say('sewn'); shell?.buzz?.('soft'); } }
    if (!paint.draw(ctx, list, box, z, ox(), oy(), W, H, D, false, skip)) again = true;
    if (skip >= 0) { const k = Math.max(0, (t - drop.t) / 620), p = list[skip], q = paint.tile(p, skip, U * z * D, true), e = k < .7 ? 1 - (k / .7) ** 2 : -.05 * Math.sin((k - .7) / .3 * Math.PI), s = U * z * (1 + e * .5), X = ox() + (p.x + 50) * z, Y = oy() + (p.y + 50) * z - e * 90; ctx.save(); ctx.globalAlpha = Math.min(1, k * 5); ctx.translate(X, Y); ctx.rotate(e * .16); ctx.shadowColor = 'rgba(3,5,10,.5)'; ctx.shadowBlur = 26 * Math.max(0, e) * D; ctx.shadowOffsetY = 40 * Math.max(0, e) * D; ctx.drawImage(q.c, -s / 2, -s / 2, s, s); ctx.shadowColor = 'transparent'; if (q.m) ctx.drawImage(q.m, -s * .85, -s * .85, s * 1.7, s * 1.7); ctx.restore(); }
    if (sel >= 0) { const p = list[sel], q = 3 * z, x = ox() + p.x * z, y = oy() + p.y * z; ctx.strokeStyle = 'rgba(20,8,10,.5)'; ctx.lineWidth = 5; ctx.setLineDash([9, 6]); ctx.strokeRect(x - q, y - q + 1.5, U * z + 2 * q, U * z + 2 * q); ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3.4; ctx.strokeRect(x - q, y - q, U * z + 2 * q, U * z + 2 * q); ctx.setLineDash([]); label(); }
    if (again) wake();
  }
  function label() { const p = list[sel]; if (!p) return; const w = tag.offsetWidth, hh = tag.offsetHeight, x = Math.max(12, Math.min(W - w - 12, ox() + (p.x + 50) * z - w / 2)); let y = oy() + p.y * z - hh - 14; if (y < top - 4) y = oy() + (p.y + U) * z + 14; tag.style.transform = `translate(${x}px, ${Math.max(top - 6, Math.min(H - low - hh, y))}px)`; }
  function select(i) { if (i === sel) i = -1; sel = i; tag.classList.toggle('on', i >= 0); if (i >= 0) { const p = list[i]; tag.replaceChildren(tag.firstChild, h('b', '', p.name), h('span', '', dayText(p.day))); say('press'); requestAnimationFrame(label); } wake(); }
  const glide = (z1, x1, y1, ms = 340) => { const a = [z, cx, cy]; z = z1; cx = x1; cy = y1; hold(); tw = { t: performance.now(), ms: calm() ? 1 : ms, z0: a[0], x0: a[1], y0: a[2], z1: z, x1: cx, y1: cy }; [z, cx, cy] = a; vx = vy = 0; wake(); };
  const cellAt = (x, y) => { const u = Math.floor((x - ox()) / z / U) * U, v = Math.floor((y - oy()) / z / U) * U; return list.findIndex((p) => p.x === u && p.y === v); };
  const zoomAt = (k, x, y) => { const u = (x - ox()) / z, v = (y - oy()) / z; z = Math.min(zMax(), Math.max(zMin * .85, z * k)); cx = u - (x - W / 2) / z; cy = v - (y - midY()) / z; hold(); wake(); };
  // one finger pans, two pinch, a tap reads, a double tap goes in or out
  const touches = new Map(); let moved = 0, gap = 0, lastTap = 0, lastXY = [0, 0];
  const pos = (e) => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  view.addEventListener('pointerdown', (e) => { view.setPointerCapture?.(e.pointerId); if (!touches.size) moved = 0; touches.set(e.pointerId, pos(e)); vx = vy = 0; tw = null; if (touches.size === 2) { const [a, b] = [...touches.values()]; gap = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; } });
  view.addEventListener('pointermove', (e) => {
    const o = touches.get(e.pointerId); if (!o) return; const p = pos(e), dx = p[0] - o[0], dy = p[1] - o[1]; touches.set(e.pointerId, p); moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return;
    if (touches.size === 1) { cx -= dx / z; cy -= dy / z; vx = vx * .4 + dx * .6; vy = vy * .4 + dy * .6; hold(); } else if (touches.size === 2) { const [a, b] = [...touches.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); cx -= dx / 2 / z; cy -= dy / 2 / z; if (gap) zoomAt(g / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = g; } wake();
  });
  const up = (e) => {
    const p = touches.get(e.pointerId); if (!p) return; touches.delete(e.pointerId); if (touches.size) return; if (z < zMin) glide(zMin, cx, cy, 200); if (moved >= 7 || e.type === 'pointercancel') { wake(); return; } vx = vy = 0;
    if (e.timeStamp - lastTap < 300 && Math.hypot(p[0] - lastXY[0], p[1] - lastXY[1]) < 30) { lastTap = 0; const u = (p[0] - ox()) / z, v = (p[1] - oy()) / z; if (z < zMin * 1.6 && zMin < 1.2) glide(Math.max(1.15, zMin * 2), u, v); else glide(zMin, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2); return; }
    lastTap = e.timeStamp; lastXY = p; select(cellAt(...p));
  };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); tw = null; const p = pos(e); if (e.ctrlKey || !e.deltaX) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0022)), ...p); else { cx += e.deltaX / z; cy += e.deltaY / z; hold(); wake(); } }, { passive: false });
  el.addEventListener('keydown', (e) => {
    e.stopPropagation(); const A = { ArrowLeft: [-U, 0], ArrowRight: [U, 0], ArrowUp: [0, -U], ArrowDown: [0, U] }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === '+' || e.key === '=') zoomAt(1.25, W / 2, midY()); else if (e.key === '-') zoomAt(.8, W / 2, midY());
    else if (A && list.length) { e.preventDefault(); if (sel < 0) { select(list.length - 1); return; } const p = list[sel], i = list.findIndex((q) => q.x === p.x + A[0] && q.y === p.y + A[1]); if (i >= 0) { select(i); const q = list[i]; if (z > zMin * 1.05) glide(z, q.x + 50, q.y + 50, 200); } }
    else if (e.key === 'Tab') { const f = [...el.querySelectorAll('button')].filter((b) => b.offsetWidth && !b.disabled), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  });
  new ResizeObserver(() => { if (!on) return; const was = z <= zMin * 1.02; size(); if (was) fit(); hold(); wake(); }).observe(el);
  whenArt(() => { paint.clear(); wake(); });
  /** open() shows it all; open({ sew: true }) drops the newest patch into place first. */
  function open({ sew = false } = {}) {
    if (on) return; opener = document.activeElement; list = placed(meta.quilt()); box = boxOf(list); on = true; el.hidden = false; sel = -1; tag.classList.remove('on'); el.classList.toggle('bare', !list.length);
    const s = meta.stats(); foot.textContent = !list.length ? '' : `${s.patches} ${s.patches === 1 ? 'planet' : 'planets'} so far. ` + (s.toMedallion < s.toBorder ? `A gold star in ${s.toMedallion}.` : s.toBorder === 1 ? 'The next one opens a flower.' : `Next flower in ${s.toBorder}.`); view.setAttribute('aria-label', `A quilt with ${s.patches} patches. Arrow keys read them.`);
    size(); fit(); if (sew && list.length && !calm()) { const p = list[list.length - 1], z0 = Math.min(1.5, Math.max(zMin, .9)); z = z0; cx = p.x + 50; cy = p.y + 50; hold(); drop = { t: performance.now() + 260 }; setTimeout(() => { if (on && !touches.size && sel < 0) glide(zMin, (box[0] + box[2]) / 2, (box[1] + box[3]) / 2, 900); }, 1500); }
    if (!calm()) el.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: OUT }); say('open', { sheet: 'quilt' }); el.focus({ preventScroll: true }); wake();
  }
  function close() {
    if (!on) return; on = false; cancelAnimationFrame(raf); raf = 0; touches.clear(); drop = tw = null; say('closed', { sheet: 'quilt' }); const end = () => { if (!on) { el.hidden = true; paint.clear(); } };
    if (calm()) end(); else el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(26px)' }], { duration: 200, easing: 'ease-in' }).finished.then(end, end); if (opener?.isConnected) opener.focus?.({ preventScroll: true }); api.onClose?.();
  }
  /** The shareable picture: the whole quilt, with its title sewn below. */
  function picture(w = 1080, H1 = 1350) {
    const e = document.createElement('canvas'); e.width = w; e.height = H1; const c = e.getContext('2d'), k = Math.min(w, H1) / 1080, l = placed(meta.quilt()), b = boxOf(l), bw = b[2] - b[0] + 2 * EDGE, bh = b[3] - b[1] + 2 * EDGE, foot1 = 190 * k; c.lineCap = c.lineJoin = 'round';
    c.save(); c.scale(2 * k, 2 * k); c.fillStyle = feltPattern(c, '#2c2536'); c.fillRect(0, 0, w, H1); c.restore(); const g = c.createRadialGradient(w * .4, H1 * .36, 0, w * .5, H1 * .5, H1 * .75); g.addColorStop(0, 'rgba(255,226,190,.16)'); g.addColorStop(1, 'rgba(8,4,14,.42)'); c.fillStyle = g; c.fillRect(0, 0, w, H1);
    const q = Math.min((w - 96 * k) / bw, (H1 - foot1 - 84 * k) / bh, 5 * k), mid = 48 * k + (H1 - foot1 - 60 * k) / 2; paint.draw(c, l, b, q, w / 2 - (b[0] + b[2]) / 2 * q, mid - (b[1] + b[3]) / 2 * q, w, H1, 1, true);
    ropeText(c, 'My quilt', w / 2, H1 - 104 * k, 58 * k, C.cream); const n = l.length; drawText(c, `Pocket Planet, ${n} ${n === 1 ? 'planet' : 'planets'}`, w / 2, H1 - 46 * k, { size: 25 * k, color: '#e9c9a0', align: 'center' }); paint.clear(); return e;
  }
  const api = { el, open, close, picture, get isOpen() { return on; }, onClose: null, _view: () => ({ z, zMin, W, H, x: (i) => ox() + (list[i].x + 50) * z, y: (i) => oy() + (list[i].y + 50) * z }) }; return api;
}

/* ---------- the morning post ---------- */
const dense = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, n = Math.max(1, Math.round(Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]) / 5)); for (let k = 0; k < n; k++) o.push(p[i] + (p[j] - p[i]) * k / n, p[i + 1] + (p[j + 1] - p[i + 1]) * k / n); } return o; };
const PAPER = '#f7ecd4', KRAFT = '#dfb98a', aRock = (k) => `${/^[ie]/.test(k) ? 'an' : 'a'} ${k} rock`;
function envelope(c, w, H, col, open = 0, front = true) { // drawn in place; the flap swings from down (0) to up (1)
  const p = cutRect(0, H * .24, w, H * .76, 7, 4, .7); if (front !== 'face') { felt(c, p, dark(KRAFT, .22), { lift: .9, seed: 4 }); }
  const flap = (k) => { const y = H * .25, t = y + H * .47 * k, q = [w * .015, y, w * .985, y, w * .56, t, w * .5, t + H * .02 * Math.sign(k), w * .44, t]; if (k < 0) { q.reverse(); for (let i = 0; i < q.length; i += 2) [q[i], q[i + 1]] = [q[i + 1], q[i]]; } felt(c, dense(q), k > 0 ? light(KRAFT, .12) : dark(KRAFT, .14), { lift: .35, seed: 8, fuzz: .5 }); };
  if (open > .5 && front !== 'face') flap(1 - 2 * open);
  if (front) { const b = [0, H * .3, w * .5, H * .68, w, H * .3, w, H, 0, H]; c.save(); trace(c, p); c.clip(); felt(c, dense(b), KRAFT, { lift: .3, seed: 6, fuzz: .5 }); c.restore(); running(c, [w * .06, H * .93, w * .94, H * .93], { closed: false, color: C.persimmon, w: 1.7, len: 6, gap: 4.6 }); if (open <= .5) { flap(1 - 2 * open); if (open < .1) { const s = cutCircle(w / 2, H * .7, H * .135, 5, .6); felt(c, s, col, { lift: .5, seed: 5 }); running(c, inset(s, H * .032), { color: C.cream, w: 1.3, len: 3.4, gap: 2.6 }); } } }
}
/** `chip` is the little envelope for the play screen (place it by the pocket). `el` is the reading layer. nameOf(type) and bgOf(type) default to the friends in content.js.
 *  claim() hands over a finished errand's rock and returns its kind (pass actions.claimGift in the game). */
export function createPost({ meta, shell, atlasIcon, nameOf = (t) => BY[t]?.name, bgOf = (t) => BY[t]?.bg || C.sea, onGift, claim = () => meta.claimErrand() } = {}) {
  const icon = iconFrom(atlasIcon), el = h('section', 'qp-post'); el.hidden = true; el.tabIndex = -1; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'A letter');
  let cur = null, on = false, busy = false, opener = null; const spriteOf = (t) => BY[t]?.sprite || (t === 'fireflies' ? 'firefly' : t);
  const chip = button('A letter is waiting', 'qp-chip', (c, w, H) => { const p = meta.post(); envelope(c, w, H, p ? bgOf(p.from) : C.rose); if (p?.opened) { const q = cutCircle(w - 6, 9, 10, 3, .4); felt(c, q, p.errand.done && !p.claimed ? C.butter : C.moss, { lift: .4 }); if (p.errand.done && !p.claimed) icon(c, 'icon_' + p.gift, w - 6, 9, 15); } }, () => open(), { sound: 'press' }); let was = '';
  /** Call when a day may have turned, or after progress(). The envelope hides once its errand is finished and the rock taken. */
  function refresh() {
    const p = meta.post(), key = p ? `${p.id}${p.opened}${p.errand.done}${p.claimed}` : ''; chip.hidden = !p || (p.opened && p.claimed); if (key === was) return; const fresh = p && !p.opened && was !== key; was = key; chip.classList.toggle('new', !!p && (!p.opened || (p.errand.done && !p.claimed)));
    chip.setAttribute('aria-label', !p ? '' : p.opened ? (p.errand.done ? 'Your errand is done. Collect the rock.' : `Letter from ${nameOf(p.from)}. ${p.errand.label}`) : `A letter from ${nameOf(p.from)}`); if (!chip.hidden) { chip.repaint(); if (fresh && !calm()) chip.animate([{ transform: 'translateY(70px) rotate(9deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: SPRING }); }
  }
  function sheet(p) {
    const paper = h('article', 'qp-paper'), who = nameOf(p.from) || 'A friend', words = h('p', 'qp-words', fill(p.text, nameOf, p.planet)), sign = letters(who, { size: 19, color: '#8f4a34', shadow: .25 }), face = h('span', 'qp-face'), ready = p.errand.done && !p.claimed;
    skin(face, (c, w) => { const q = cutCircle(w / 2, w / 2, w / 2 - 2, hash(p.from) % 50, .7); felt(c, q, bgOf(p.from), { lift: .4, seed: 6 }); running(c, inset(q, 4.6), { color: C.cream, w: 1.6, len: 4.6, gap: 3.4 }); icon(c, spriteOf(p.from), w / 2, w / 2, w * .66); if (p.with) { const r = cutCircle(w - 9, w - 9, 14, 4, .5); felt(c, r, bgOf(p.with), { lift: .4 }); icon(c, spriteOf(p.with), w - 9, w - 9, 19); } });
    const rock = h('canvas'), rc = canvas(50, 50, rock); felt(rc, cutCircle(25, 25, 22, 8, .7), '#3b5262', { lift: .3 }); icon(rc, 'icon_' + p.gift, 25, 25, 32); const errand = h('div', 'qp-errand' + (p.errand.done ? ' done' : ''), rock, h('div', '', h('b', '', p.errand.done ? (p.claimed ? 'All done' : 'You did it') : p.errand.label), h('span', '', p.claimed ? `The ${p.gift} rock is yours` : p.errand.done ? `One ${p.gift} rock, with thanks` : p.errand.have ? `${p.errand.have} of ${p.errand.need} so far, for ${aRock(p.gift)}` : `For ${aRock(p.gift)}`)));
    skin(errand, (c, w, H) => { const q = cutRect(0, 0, w, H, 13, 7, .8); felt(c, q, '#ecd6ab', { lift: .25, seed: 9 }); running(c, inset(q, 4.5), { color: '#b98a5c', w: 1.3, len: 4.6, gap: 3.8 }); });
    const ok = wordButton(ready ? 'Take the rock' : 'Put away', () => { if (ready) { const g = claim(); if (g) { shell?.buzz?.('joy'); onGift?.(g, p); } } close(); }, { size: 18 });
    skin(paper, (c, w, H) => {
      const q = cutRect(0, 0, w, H, 6, 12, 1.1); felt(c, q, PAPER, { lift: 1.2, seed: 12, fuzz: .5, edge: .2 }); c.save(); trace(c, q); c.clip(); for (const f of [1 / 3, 2 / 3]) { const y = H * f, g = c.createLinearGradient(0, y - 12, 0, y + 12); g.addColorStop(0, 'rgba(120,80,40,0)'); g.addColorStop(.48, 'rgba(120,80,40,.13)'); g.addColorStop(.52, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, y - 12, w, 24); } c.restore();
      const s = meta.season(); running(c, inset(q, 8), { color: p.kind === 'season' && s ? s.thread : mix(bgOf(p.from), '#c9a26a', .35), w: 1.7, len: 6.4, gap: 4.6 }); if (p.kind === 'season' && s) { icon(c, s.dressing, w - 34, 36, 30); }
    });
    paper.append(h('header', '', face, h('div', '', h('small', '', p.kind === 'story' ? `Letter ${p.part + 1} of 4` : p.kind === 'season' ? meta.season()?.name || 'In season' : p.kind === 'quilt' ? 'About a planet of yours' : p.with ? 'News of two friends' : 'A quick note'), sign)), words, errand, ok); return { paper, ok, words, errand };
  }
  const wait = (a) => a.finished.catch(() => {});
  async function open() {
    if (on || busy) return; let p = meta.post(); if (!p) return; opener = document.activeElement; const sealed = !p.opened; p = meta.openPost(); on = busy = true; el.hidden = false; el.textContent = ''; const s = sheet(p); cur = s; el.append(s.paper); for (let i = meta.stats().owed; i > 0; i--) { const g = claim(); if (g) onGift?.(g, p); } // rocks earned on an earlier day come with the new letter
    el.setAttribute('aria-label', `A letter from ${nameOf(p.from)}`); say('open', { sheet: 'letter' });
    el.animate([{ backgroundColor: 'rgba(10,10,18,0)' }, { backgroundColor: 'rgba(10,10,18,.6)' }], { duration: 260, fill: 'forwards' }); el.focus({ preventScroll: true });
    if (calm()) s.paper.animate([{ opacity: 0 }, { opacity: 1 }], 200);
    else if (!sealed) await wait(s.paper.animate([{ transform: 'translateY(60px) rotate(-1.6deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: SPRING }));
    else {
      s.paper.style.visibility = 'hidden'; const w = 236, H = 190, box = h('div', 'qp-env'), a = h('canvas'), f = h('canvas'), fold = h('div', 'qp-fold'), col = bgOf(p.from), draw = (k) => { const m = canvas(w + 40, H + 60, a); m.translate(20, 44); envelope(m, w, H, col, k, false); const n = canvas(w + 40, H + 60, f); n.translate(20, 44); if (k <= .5) { envelope(n, w, H, col, k, true); } else envelope(n, w, H, col, k, 'face'); };
      skin(fold, (c, W1, H1) => { felt(c, cutRect(0, 0, W1, H1, 4, 9, .8), PAPER, { lift: .4, seed: 12, fuzz: .5 }); }); draw(0); box.append(a, fold, f); el.append(box); const c0 = chip.getBoundingClientRect(), b0 = box.getBoundingClientRect(), dx = c0.width ? c0.left + c0.width / 2 - b0.left - b0.width / 2 : 0, dy = c0.width ? c0.top + c0.height / 2 - b0.top - b0.height / 2 : 300;
      await wait(box.animate([{ transform: `translate(${dx}px,${dy}px) scale(.26) rotate(-7deg)` }, { transform: 'translate(0,-8px) scale(1.04) rotate(2deg)', offset: .72 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.3,1)' })); if (!on) return;
      await new Promise((r) => { const t0 = performance.now(), go = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 260)); draw(k * k * (3 - 2 * k)); k < 1 && on ? requestAnimationFrame(go) : r(); }; requestAnimationFrame(go); }); if (!on) return; shell?.buzz?.('soft');
      await wait(fold.animate([{ transform: 'none' }, { transform: 'translateY(-118px)' }], { duration: 330, easing: 'cubic-bezier(.3,1.1,.5,1)', fill: 'forwards' })); if (!on) return;
      const r = s.paper.getBoundingClientRect(), e = fold.getBoundingClientRect(); s.paper.style.visibility = ''; fold.style.visibility = 'hidden'; box.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(150px) rotate(4deg)', opacity: 0 }], { duration: 300, easing: 'ease-in', fill: 'forwards' });
      const kids = [...s.paper.children].filter((x) => !x.classList.contains('pp-skin')); kids.forEach((k, i) => k.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: 210 + i * 75, fill: 'backwards', easing: OUT }));
      await wait(s.paper.animate([{ transform: `translate(${e.left + e.width / 2 - r.left - r.width / 2}px,${e.top + e.height / 2 - r.top - r.height / 2}px) scale(${e.width / r.width},${e.height / r.height}) perspective(900px) rotateX(0)` }, { transform: `translate(0,-4px) scale(.97,.62) perspective(900px) rotateX(-16deg)`, offset: .45 }, { transform: 'scale(1.005,1.03) perspective(900px) rotateX(4deg)', offset: .8 }, { transform: 'none' }], { duration: 560, easing: 'ease-out' })); box.remove();
    }
    busy = false; refresh();
  }
  function close() {
    if (!on) return; on = false; busy = true; say('closed', { sheet: 'letter' }); const end = () => { el.hidden = true; el.textContent = ''; el.getAnimations().forEach((a) => a.cancel()); busy = false; refresh(); }; el.animate([{ backgroundColor: 'rgba(10,10,18,.6)' }, { backgroundColor: 'rgba(10,10,18,0)' }], { duration: 230, fill: 'forwards' }); el.querySelector('.qp-env')?.remove();
    const c0 = chip.getBoundingClientRect(), r = cur.paper.getBoundingClientRect(), to = c0.width ? `translate(${c0.left + c0.width / 2 - r.left - r.width / 2}px,${c0.top + c0.height / 2 - r.top - r.height / 2}px)` : 'translateY(70vh)'; const a = cur.paper.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'scale(.96,.36)', opacity: 1, offset: .42 }, { transform: `${to} scale(.18,.08)`, opacity: .2 }], { duration: calm() ? 150 : 360, easing: 'ease-in', fill: 'forwards' }); a.finished.then(end, end); if (opener?.isConnected) opener.focus?.({ preventScroll: true }); api.onClose?.();
  }
  el.addEventListener('click', (e) => { if (e.target === el && !busy) close(); });
  el.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'Tab') { e.preventDefault(); cur?.ok.focus(); } else if (e.key === 'Enter' && document.activeElement === el) cur?.ok.click(); });
  whenArt(() => { was = ''; refresh(); }); refresh(); const api = { el, chip, open, close, refresh, onClose: null, get isOpen() { return on; } }; return api;
}
