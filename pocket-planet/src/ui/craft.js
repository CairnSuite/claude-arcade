// Felt, thread, cotton and satin lettering, drawn into small 2D canvases once and then only moved around.
import { layout, inkFont } from './letters.js';
export const TAU = Math.PI * 2;
export const C = { wool: '#16242f', deep: '#0d1820', cream: '#f6e7cb', persimmon: '#ef7d4f', butter: '#f4c361', moss: '#7fa65a', pine: '#4c7a4f',
  sea: '#3fa7a6', seaDeep: '#1f6f7d', ice: '#bfe3e4', clay: '#d99a78', blush: '#e9836f', rose: '#c9695b', slate: '#2b4252', plum: '#5b3a4b', ink: '#46322a', page: '#ecdcbc' };
export const dpr = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
export function rng(seed = 1) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 100000; };
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function mix(a, b, t) { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
const deepen = (c) => '#' + rgb(c).map((v) => Math.round(v * (v / 255) ** .9 * .34).toString(16).padStart(2, '0')).join(''); // richer shadow of the same dye
export const dark = (c, t) => mix(c, deepen(c), t), light = (c, t) => mix(c, '#fffaf0', t);

// How far a soft shadow reaches past its shape: 1.5 x blur + offset. Canvases keep at least this much clear, or their edge cuts the shadow into a square.
export const reach = (lift) => Math.ceil(22.5 * lift) + 2, COTTON = 26;
/** pad = clear margin on every side; the element is pulled back by the same amount, so drawing and layout coordinates do not change. */
export function canvas(w, h, el = document.createElement('canvas'), pad = 0) {
  const d = dpr(); el.width = Math.ceil((w + pad * 2) * d); el.height = Math.ceil((h + pad * 2) * d); el.style.width = w + pad * 2 + 'px'; el.style.height = h + pad * 2 + 'px'; if (pad) el.style.margin = -pad + 'px';
  const ctx = el.getContext('2d'); ctx.setTransform(d, 0, 0, d, pad * d, pad * d); ctx.lineCap = ctx.lineJoin = 'round'; return ctx;
}

// ---- felt -----------------------------------------------------------------
const tiles = new Map();
export function feltTile(color) {
  let t = tiles.get(color); if (t) return t;
  const S = 320, r = rng(hash(color)); t = document.createElement('canvas'); t.width = t.height = S; const c = t.getContext('2d');
  c.fillStyle = color; c.fillRect(0, 0, S, S); c.lineCap = 'round';
  const lay = (n, style, w, len) => {
    c.strokeStyle = style; c.lineWidth = w; c.beginPath();
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, a = r() * TAU, l = len * (.5 + r()), b = (r() - .5) * l * 1.8, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
      for (let ox = -S; ox <= S; ox += S) for (let oy = -S; oy <= S; oy += S) {
        const X = x + ox, Y = y + oy; if (X < -40 || Y < -40 || X > S + 40 || Y > S + 40) continue;
        c.moveTo(X, Y); c.quadraticCurveTo(X + dx / 2 - dy / l * b, Y + dy / 2 + dx / l * b, X + dx, Y + dy);
      }
    }
    c.stroke();
  };
  c.globalAlpha = .09; lay(260, dark(color, .6), 5, 22); lay(260, light(color, .4), 5, 22);
  c.globalAlpha = .11; lay(2600, dark(color, .7), .9, 9); lay(2600, light(color, .55), .9, 9);
  c.globalAlpha = .2; lay(420, dark(color, .6), .8, 13); lay(420, light(color, .6), .8, 13);
  tiles.set(color, t); return t;
}
export function feltPattern(ctx, color) { const p = ctx.createPattern(feltTile(color), 'repeat'); p.setTransform?.(new DOMMatrix([.5, 0, 0, .5, 0, 0])); return p; }

// Hand-cut outlines are point lists [x,y,...], closed.
export function cutRect(x, y, w, h, r, seed = 1, wob = 1) {
  const p = [], q = rng(seed), f1 = q() * TAU, f2 = q() * TAU, f3 = q() * TAU; r = Math.min(r, w / 2, h / 2);
  const add = (a, b, nx, ny) => { const o = wob * (Math.sin(a * .043 + b * .031 + f1) * .6 + Math.sin(a * .017 - b * .052 + f2) * .7 + Math.sin((a + b) * .11 + f3) * .22); p.push(a + nx * o, b + ny * o); };
  const side = (x0, y0, x1, y1, nx, ny) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6)); for (let i = 0; i < n; i++) add(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, nx, ny); };
  const corner = (cx, cy, a0) => { const n = Math.max(3, Math.round(r / 3)); for (let i = 0; i < n; i++) { const a = a0 + Math.PI / 2 * i / n; add(cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)); } };
  side(x + r, y, x + w - r, y, 0, -1); corner(x + w - r, y + r, -Math.PI / 2); side(x + w, y + r, x + w, y + h - r, 1, 0); corner(x + w - r, y + h - r, 0);
  side(x + w - r, y + h, x + r, y + h, 0, 1); corner(x + r, y + h - r, Math.PI / 2); side(x, y + h - r, x, y + r, -1, 0); corner(x + r, y + r, Math.PI);
  return p;
}
export function cutCircle(cx, cy, r, seed = 1, wob = .8) {
  const p = [], q = rng(seed), a1 = q() * TAU, a2 = q() * TAU, n = Math.max(20, Math.round(r * 1.1));
  for (let i = 0; i < n; i++) { const a = i / n * TAU, o = r + wob * (Math.sin(a * 3 + a1) * .6 + Math.sin(a * 5 + a2) * .4); p.push(cx + Math.cos(a) * o, cy + Math.sin(a) * o); }
  return p;
}
export function trace(ctx, p, close = true) {
  const n = p.length; ctx.beginPath();
  if (!close) { ctx.moveTo(p[0], p[1]); for (let i = 2; i < n; i += 2) ctx.lineTo(p[i], p[i + 1]); if (n === 2) ctx.lineTo(p[0] + .01, p[1]); return; }
  ctx.moveTo((p[n - 2] + p[0]) / 2, (p[n - 1] + p[1]) / 2);
  for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[j]) / 2, (p[i + 1] + p[j + 1]) / 2); }
  ctx.closePath();
}
// A cut piece of felt lying on the wool. lift = how high it sits (shadow size).
export function felt(ctx, p, color, { lift = 1, seed = 3, fuzz = 1, edge = .3 } = {}) {
  const r = rng(seed);
  if (lift > 0) {
    ctx.save(); ctx.fillStyle = dark(color, .4); const d = ctx.getTransform().a;
    ctx.shadowColor = 'rgba(3,7,12,.5)'; ctx.shadowBlur = 11 * lift * d; ctx.shadowOffsetX = 2.5 * lift * d; ctx.shadowOffsetY = 6 * lift * d; trace(ctx, p); ctx.fill();
    ctx.shadowColor = 'rgba(3,7,12,.45)'; ctx.shadowBlur = 2.5 * d; ctx.shadowOffsetX = .8 * d; ctx.shadowOffsetY = 1.6 * d; ctx.fill(); ctx.restore();
  }
  if (fuzz) { // loose hairs at the cut edge
    ctx.strokeStyle = color; ctx.lineWidth = .6; ctx.globalAlpha = .6; ctx.beginPath(); const n = p.length;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy) || 1, k = Math.ceil(l * .55 * fuzz);
      for (let m = 0; m < k; m++) { const t = r(), x = p[i] + dx * t, y = p[i + 1] + dy * t, o = .4 + r() * r() * 2.6, s = (r() - .5) * 5; ctx.moveTo(x - dy / l * 1.5, y + dx / l * 1.5); ctx.lineTo(x + dy / l * o + dx / l * s, y - dx / l * o + dy / l * s); }
    }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.save(); trace(ctx, p); ctx.fillStyle = feltPattern(ctx, color); ctx.fill(); ctx.restore();
  ctx.save(); trace(ctx, p); ctx.clip(); ctx.globalCompositeOperation = 'multiply'; ctx.strokeStyle = dark(color, .35); ctx.globalAlpha = edge; ctx.lineWidth = 3.4; trace(ctx, p); ctx.stroke(); ctx.restore();
}

// ---- thread ---------------------------------------------------------------
export function inset(p, d) { // moves a closed clockwise outline inwards
  const n = p.length, o = new Array(n);
  for (let i = 0; i < n; i += 2) { const a = (i - 4 + n) % n, b = (i + 4) % n; const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], l = Math.hypot(dx, dy) || 1; o[i] = p[i] - dy / l * d; o[i + 1] = p[i + 1] + dx / l * d; }
  return o;
}
export function walk(p, closed) {
  const q = closed ? [...p, p[0], p[1]] : p, L = [0]; for (let i = 2; i < q.length; i += 2) L.push(L[L.length - 1] + Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]));
  const len = L[L.length - 1]; let k = 0;
  return { len, at(s, out) { s = Math.max(0, Math.min(len, s)); if (L[k] > s) k = 0; while (k < L.length - 2 && L[k + 1] < s) k++; const t = (s - L[k]) / ((L[k + 1] - L[k]) || 1), i = k * 2; const dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1], l = Math.hypot(dx, dy) || 1; out.x = q[i] + dx * t; out.y = q[i + 1] + dy * t; out.nx = -dy / l; out.ny = dx / l; return out; } };
}
const A = {}, B = {};
export function stitch(ctx, x0, y0, x1, y1, w, color, sh = 1) {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, s = nx * -.6 + ny * -.8 > 0 ? 1 : -1;
  ctx.lineCap = 'round';
  if (sh) { ctx.strokeStyle = `rgba(6,8,14,${.42 * sh})`; ctx.lineWidth = w * 1.05; ctx.beginPath(); ctx.moveTo(x0 + .5, y0 + w * .45); ctx.lineTo(x1 + .5, y1 + w * .45); ctx.stroke(); }
  ctx.strokeStyle = dark(color, .2); ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w * .68; const o = w * .13 * s; ctx.beginPath(); ctx.moveTo(x0 + nx * o, y0 + ny * o); ctx.lineTo(x1 + nx * o, y1 + ny * o); ctx.stroke();
}
export function running(ctx, p, { closed = true, color = C.cream, w = 2.2, len = 7, gap = 4.6, seed = 5, alpha = 1, sh = 1, from = 0, to = 1 } = {}) {
  const k = walk(p, closed), r = rng(seed), n = Math.max(1, Math.round((k.len + (closed ? 0 : gap)) / (len + gap))), u = (k.len + (closed ? 0 : gap)) / n, L = u - gap; ctx.save(); ctx.globalAlpha = alpha;
  for (let i = Math.floor(from * n); i < Math.round(to * n); i++) { const j = (r() - .5) * w * .35, j2 = (r() - .5) * w * .35; k.at(i * u + w * .3, A); k.at(i * u + L - w * .3, B); stitch(ctx, A.x + A.nx * j, A.y + A.ny * j, B.x + B.nx * j2, B.y + B.ny * j2, w, color, sh); }
  ctx.restore(); return n;
}

// Satin stitch: a padded thread stroke with fine threads laid across it.
export function satin(ctx, lines, w, color, { shadow = 1, seed = 9 } = {}) {
  const r = rng(seed), all = (fn) => { for (const l of lines) { trace(ctx, l, false); fn(); } };
  ctx.lineCap = ctx.lineJoin = 'round';
  if (shadow) { ctx.save(); ctx.translate(w * .14, w * .3); ctx.strokeStyle = `rgba(6,8,14,${.42 * shadow})`; ctx.lineWidth = w * 1.12; all(() => ctx.stroke()); ctx.restore(); }
  ctx.strokeStyle = dark(color, .3); ctx.lineWidth = w; all(() => ctx.stroke());
  ctx.strokeStyle = color; ctx.lineWidth = w * .86; ctx.save(); ctx.translate(-w * .04, -w * .05); all(() => ctx.stroke()); ctx.restore();
  const step = Math.max(.8, w * .15), h = w * .47, sets = [[dark(color, .42), .5], [light(color, .55), .6], [dark(color, .2), .5]];
  ctx.lineCap = 'butt';
  for (let s = 0; s < 3; s++) {
    ctx.strokeStyle = sets[s][0]; ctx.globalAlpha = sets[s][1]; ctx.lineWidth = step * (s === 1 ? .55 : .42); ctx.beginPath();
    for (const l of lines) { const k = walk(l, false); if (k.len < w * .5) continue; for (let d = step * s / 3; d < k.len; d += step * (s === 2 ? 2 : 1)) { k.at(d, A); const tx = A.ny * h * .32, ty = -A.nx * h * .32, q = h * (.86 + r() * .16); ctx.moveTo(A.x + A.nx * q + tx, A.y + A.ny * q + ty); ctx.lineTo(A.x - A.nx * q - tx, A.y - A.ny * q - ty); } }
    ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'round';
}
// Lettering on a contour-cut felt backing, or straight onto whatever is below (back = null).
export function drawText(ctx, str, x, y, { size = 20, color = C.cream, w = size * .2, back = null, pad = size * .3, align = 'left', shadow = 1, lift = .5 } = {}) {
  const t = layout(str, size); ctx.save(); ctx.translate(align === 'center' ? x - t.width / 2 : align === 'right' ? x - t.width : x, y);
  if (t.ink) {
    const d = ctx.getTransform().a; ctx.font = inkFont(size); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    if (back) { ctx.save(); ctx.shadowColor = 'rgba(3,7,12,.55)'; ctx.shadowBlur = 9 * lift * d; ctx.shadowOffsetY = 5 * lift * d; ctx.strokeStyle = back; ctx.lineWidth = w + pad * 2; ctx.strokeText(str, 0, 0); ctx.restore(); }
    if (shadow) { ctx.fillStyle = `rgba(6,8,14,${.42 * shadow})`; ctx.fillText(str, w * .2, w * .4); } ctx.fillStyle = color; ctx.fillText(str, 0, 0); ctx.restore(); return t.width;
  }
  if (back) {
    const d = ctx.getTransform().a; ctx.save(); ctx.lineWidth = w + pad * 2; ctx.strokeStyle = back; ctx.shadowColor = 'rgba(3,7,12,.55)'; ctx.shadowBlur = 9 * lift * d; ctx.shadowOffsetX = 2 * lift * d; ctx.shadowOffsetY = 5 * lift * d;
    ctx.beginPath(); for (const l of t.lines) { ctx.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]); } ctx.stroke(); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = feltPattern(ctx, back); ctx.stroke(); ctx.restore();
  }
  satin(ctx, t.lines, w, color, { shadow, seed: hash(str) }); ctx.restore(); return t.width;
}
export function textCanvas(str, o = {}, el) {
  const size = o.size || 20, w = o.w || size * .2, m = Math.ceil(w / 2 + (o.back ? (o.pad ?? size * .3) + Math.ceil(19 * (o.lift ?? .5)) + 2 : 2)), t = layout(str, size), W = Math.ceil(t.width + m * 2), H = Math.ceil(size * 1.42 + m * 2);
  const c = canvas(W, H, el); drawText(c, str, m, m + size * 1.03, o); c.canvas.cssW = W; c.canvas.cssH = H; return c.canvas;
}

// ---- cotton ---------------------------------------------------------------
export function cotton(ctx, blobs, seed = 4, tone = '#fbf5ea') {
  const r = rng(seed), d = ctx.getTransform().a, sh = mix(tone, '#7f93a3', .42);
  ctx.save(); ctx.shadowColor = 'rgba(3,7,12,.42)'; ctx.shadowBlur = 12 * d; ctx.shadowOffsetX = 3 * d; ctx.shadowOffsetY = 7 * d; ctx.fillStyle = sh; ctx.beginPath(); for (const [x, y, R] of blobs) { ctx.moveTo(x + R, y); ctx.arc(x, y, R, 0, TAU); } ctx.fill(); ctx.restore();
  for (const [x, y, R] of blobs) { const g = ctx.createRadialGradient(x - R * .35, y - R * .45, R * .1, x, y, R * 1.02); g.addColorStop(0, tone); g.addColorStop(.62, tone); g.addColorStop(1, mix(tone, sh, .55)); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); }
  for (const [x, y, R] of blobs) { // soften the seams between puffs
    const g = ctx.createRadialGradient(x - R * .1, y - R * .16, 0, x - R * .1, y - R * .16, R * .86); g.addColorStop(0, tone); g.addColorStop(.6, tone + 'cc'); g.addColorStop(1, tone + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
  }
  ctx.lineWidth = .55; for (let s = 0; s < 2; s++) { ctx.strokeStyle = s ? '#fffdf8' : mix(tone, '#8295a4', .5); ctx.globalAlpha = s ? .5 : .16; ctx.beginPath();
    for (const [x, y, R] of blobs) for (let i = 0; i < R * 2.2; i++) { const a = r() * TAU, q = R * (s ? .8 + r() * .22 : r() * .9), X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q, l = 2 + r() * 4, b = a + 1.2 + (r() - .5) * 1.2; ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + Math.cos(b) * l, Y + Math.sin(b) * l, X + Math.cos(b + .5) * l * 1.6, Y + Math.sin(b + .5) * l * 1.6); } ctx.stroke(); }
  ctx.globalAlpha = 1;
}

// ---- stitched silhouettes: trace the alpha of any drawing and sew around it -----
export function outline(draw, size, grow = 1.5) {
  const S = 96, m = 10, el = document.createElement('canvas'); el.width = el.height = S; const c = el.getContext('2d', { willReadFrequently: true }); draw(c, S / 2, S / 2, S - m * 2);
  const px = c.getImageData(0, 0, S, S).data, on = new Uint8Array(S * S), g = Math.round(grow);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (px[(y * S + x) * 4 + 3] > 90) for (let j = -g; j <= g; j++) for (let i = -g; i <= g; i++) if (i * i + j * j <= g * g + 1) { const X = x + i, Y = y + j; if (X > 0 && Y > 0 && X < S - 1 && Y < S - 1) on[Y * S + X] = 1; }
  const seen = new Uint8Array(S * S), loops = [], D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) { // Moore neighbour tracing of each outer edge
    if (!on[y * S + x] || on[y * S + x - 1] || seen[y * S + x]) continue;
    const p = []; let cx = x, cy = y, dir = 6, guard = 0;
    do { p.push(cx, cy); seen[cy * S + cx] = 1; let k = 0; for (; k < 8; k++) { const d = (dir + k) % 8, nx = cx + D[d][0], ny = cy + D[d][1]; if (on[ny * S + nx]) { cx = nx; cy = ny; dir = (d + 6) % 8; break; } } if (k === 8) break; } while ((cx !== x || cy !== y) && ++guard < 2000);
    if (p.length > 60) loops.push(p);
  }
  return loops.map((p) => { const n = p.length / 2, o = []; for (let i = 0; i < n; i += 2) { let a = 0, b = 0; for (let j = -3; j <= 3; j++) { const q = ((i + j + n) % n) * 2; a += p[q]; b += p[q + 1]; } o.push((a / 7 - S / 2) * size / S, (b / 7 - S / 2) * size / S); } return o; });
}

// Twisted yarn laid into letters, like the wordmark.
export function ropeText(ctx, str, cx, y, size, color = C.cream) {
  const t = layout(str, size, 5.6), W = size * .2, H = W * .47; ctx.save(); ctx.translate(cx - t.width / 2, y); if (t.ink) { drawText(ctx, str, 0, 0, { size, color, back: C.rose }); ctx.restore(); return; }
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const l of t.lines) {
    const line = (c, w, o, dx, dy) => { ctx.save(); ctx.translate(dx, dy); ctx.globalAlpha = o; ctx.strokeStyle = c; ctx.lineWidth = w; trace(ctx, l, false); ctx.stroke(); ctx.restore(); }, u = W / 18;
    line('#04080d', W + 9 * u, .13, 4 * u, 9 * u); line('#04080d', W + 4 * u, .2, 3 * u, 7 * u); line('#04080d', W + u, .3, 1.5 * u, 4 * u); line(dark(color, .34), W, 1, 0, 0); line(dark(color, .1), W * .86, 1, -.8 * u, -u); line(color, W * .6, 1, -1.8 * u, -2.2 * u);
    const k = walk(l, false); ctx.lineWidth = 1.8 * u; ctx.strokeStyle = dark(color, .52); ctx.globalAlpha = .7; ctx.beginPath();
    for (let s = W * .16; s < k.len - 1; s += W * .42) { k.at(s - W * .2, A); const x0 = A.x + A.nx * H, y0 = A.y + A.ny * H; k.at(s + W * .06, A); const mx = A.x, my = A.y; k.at(s + W * .36, A); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, A.x - A.nx * H, A.y - A.ny * H); } ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}
