// AFTERGLOW, How to play. A contact sheet of living frames: every idea is one small animated scene with a few words.
//   import {HowTo} from './ui/howto.js'
//   const h = new HowTo(rootEl, {onClose, lots, input:'touch'|'mouse'|'keys', reduced:bool}); h.open(page?); h.close(); h.isOpen
// page: a frame id ('drive', 'circle', 'cat' ...) or index opens that frame large. Self-styled (ht- classes), builds its DOM on
// open and removes everything on close. Scenes are drawn on canvas in a 100 x 75 space with the game's own icons, stamps and paper.
import { icon, carSVG, flowerSVG, stampSVG } from './icons.js';

const TAU = Math.PI * 2;
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sm = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const PAPER = '#f4eee2', INK = '#080c0f', AMBER = '#ffb84d', WAX = '#ff6b47', GOLD = '#ffc766';
const PETAL = ['#ff6f61', '#ffb12e', '#ff9fc4', '#f6efe0', '#7df0c4', '#ff5a3c'], BASE = ['#ff6f61', '#ffb12e', '#ff9fc4', '#7df0c4', '#ff5a3c'];
const SERIF = '"Iowan Old Style","Palatino Nova",Palatino,"Palatino Linotype","Book Antiqua",Georgia,"Noto Serif",serif';

/* ---------- pictures made from the game's own SVG strings ---------- */
const PICS = new Map(); let onPic = null;
function pic(key, make) {
  let im = PICS.get(key);
  if (!im) { im = new Image(); im.onload = () => { im.ok = true; onPic && onPic(); }; im.src = 'data:image/svg+xml,' + encodeURIComponent(make()); PICS.set(key, im); }
  return im.ok ? im : null;
}
const fix = (s, c, w = 96, h = 96) => s.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" `).replaceAll('currentColor', c).replaceAll('var(--ink)', INK);
function ico(g, name, x, y, s, c = PAPER) { const im = pic('i' + name + c, () => fix(icon(name), c)); if (im) g.drawImage(im, x - s / 2, y - s / 2, s, s); }
function carPic(g, id, x, y, w) { const im = pic('c' + id, () => fix(carSVG(id), '#000', 240, 132)); if (im) g.drawImage(im, x - w / 2, y - w * .275, w, w * .55); }
function flowerPic(g, sp, x, y, s) { const im = pic('f' + sp, () => fix(flowerSVG(sp), '#000', 128, 128)); if (im) g.drawImage(im, x - s / 2, y - s / 2, s, s); }
function stampPic(g, slot, kind, x, y, s, rot = 0, a = 1) { const im = pic('s' + slot + kind, () => stampSVG(slot, kind)); if (!im || a <= 0) return; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha *= a; g.drawImage(im, -s / 2, -s / 2, s, s); g.restore(); }

/* ---------- drawing kit ---------- */
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function disc(g, x, y, r, c) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function ring(g, x, y, r, c, w = .5) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
function glow(g, x, y, r, c, a = 1) { if (a <= 0 || r <= 0) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.globalAlpha *= a; g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.restore(); }
function ground(g, t, o = {}) {
  const q = g.createLinearGradient(0, 0, 0, 75); q.addColorStop(0, o.snow ? '#1c2830' : '#0e161b'); q.addColorStop(1, o.snow ? '#2c3a44' : '#19252b'); g.fillStyle = q; g.fillRect(0, 0, 100, 75);
  if (!o.bare) { g.strokeStyle = 'rgba(244,238,226,.1)'; g.lineWidth = .7; g.beginPath(); for (let x = 9; x < 100; x += 16.4) { g.moveTo(x, 0); g.lineTo(x, 8); g.moveTo(x, 67); g.lineTo(x, 75); } g.stroke(); }
  g.lineWidth = .3; g.strokeStyle = 'rgba(190,215,230,.2)'; g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath();
  for (let i = 0; i < 16; i++) {
    const x = rnd(i) * 110 - 5, y = ((rnd(i + 40) + t * (o.snow ? .12 : .8) * (.7 + rnd(i + 9) * .6)) % 1) * 85 - 5;
    if (o.snow) { const sx = x + Math.sin(t + i) * 1.5; g.moveTo(sx + .5, y); g.arc(sx, y, .5, 0, TAU); } else { g.moveTo(x, y); g.lineTo(x - 1.2, y + 4.5); }
  }
  o.snow ? g.fill() : g.stroke();
}
function lamp(g, x, y, on) { if (on > 0) glow(g, x, y, 13, AMBER, .6 * on); disc(g, x, y, 1.3, on > .5 ? '#ffe9ad' : '#3a444a'); ring(g, x, y, 2.1, 'rgba(244,238,226,.4)', .5); }
function zz(g, x, y, t, a = 1) { if (a <= 0) return; g.save(); g.globalAlpha *= a; g.strokeStyle = '#c2c1b8'; g.lineWidth = .65; g.lineJoin = g.lineCap = 'round'; for (let i = 0; i < 2; i++) { const s = 1.7 + i * .9, px = x + i * 3 + Math.sin(t * 2 + i) * .4, py = y - i * 3.6; g.beginPath(); g.moveTo(px, py); g.lineTo(px + s, py); g.lineTo(px, py + s); g.lineTo(px + s, py + s); g.stroke(); } g.restore(); }
function heart(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y + s * .9); g.bezierCurveTo(x - s * 1.4, y - s * .1, x - s * .6, y - s * 1.1, x, y - s * .35); g.bezierCurveTo(x + s * .6, y - s * 1.1, x + s * 1.4, y - s * .1, x, y + s * .9); g.fill(); }
// The ribbon: two tail-light hairlines when cool, fusing into one white-cored band when hot. The oldest part breaks into dashes.
function ribbon(g, pts, heat = 0, fade = 0, wd = 1) {
  const n = pts.length; if (n < 2) return; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (let i = 1; i < n; i++) {
    const f = i / (n - 1), h = typeof heat === 'function' ? heat(f, i) : heat, a = pts[i - 1], b = pts[i]; let al = 1;
    if (fade) { const age = 1 - f; if (age > fade) al = (i % 3 ? 1 : 0) * cl(1 - (age - fade) / (1 - fade) * .85); }
    if (al <= 0) continue;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, o = (1 - h) * .95 * wd, nx = -dy / l * o, ny = dx / l * o;
    const s = (ox, oy) => { g.beginPath(); g.moveTo(a[0] + ox, a[1] + oy); g.lineTo(b[0] + ox, b[1] + oy); g.stroke(); };
    g.globalAlpha = al * .3; g.strokeStyle = `rgb(255,${Math.round(60 + 80 * h)},40)`; g.lineWidth = (2.6 + h * 2.6) * wd; s(0, 0);
    g.globalAlpha = al; g.strokeStyle = `rgb(255,${Math.round(78 + 106 * h)},${Math.round(46 + 31 * h)})`; g.lineWidth = (.55 + h * .9) * wd; s(nx, ny); s(-nx, -ny);
    const core = sm(.5, .9, h); if (core > 0) { g.globalAlpha = al * core; g.strokeStyle = '#fff6dc'; g.lineWidth = .85 * wd; s(0, 0); }
  }
  g.restore();
}
function car(g, x, y, a, s = 1, o = {}) {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  const q = g.createLinearGradient(3, 0, 17, 0); q.addColorStop(0, 'rgba(255,233,173,.34)'); q.addColorStop(1, 'rgba(255,233,173,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = q; g.beginPath(); g.moveTo(3.4, -1.4); g.lineTo(17, -6); g.lineTo(17, 6); g.lineTo(3.4, 1.4); g.fill(); g.globalCompositeOperation = 'source-over';
  if (!o.air) { g.fillStyle = 'rgba(0,0,0,.45)'; rr(g, -4.2, -1.8, 8.6, 4.8, 1.7); g.fill(); }
  g.fillStyle = '#e53d27'; rr(g, -4.2, -2.4, 8.4, 4.8, 1.8); g.fill();
  g.fillStyle = '#1c3038'; rr(g, -2.2, -1.85, 4.2, 3.7, 1); g.fill();
  g.fillStyle = '#ff6b47'; rr(g, -1.5, -1.45, 2.3, 2.9, .7); g.fill();
  g.fillStyle = '#ffe9ad'; g.fillRect(3.5, -2, .7, 1.2); g.fillRect(3.5, .8, .7, 1.2);
  g.fillStyle = '#ffd0c4'; g.fillRect(-4.3, -2, .6, 1.2); g.fillRect(-4.3, .8, .6, 1.2);
  g.restore(); glow(g, x - Math.cos(a) * 4.4 * s, y - Math.sin(a) * 4.4 * s, 3.4 * s, '#ff3b24', .8);
}
function flower(g, x, y, s, c, ctr = '#ffb12e') {
  if (s <= .06) return; g.fillStyle = c; g.beginPath();
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + x, px = x + Math.cos(a) * s * .55, py = y + Math.sin(a) * s * .55; g.moveTo(px + s * .45, py); g.arc(px, py, s * .45, 0, TAU); }
  g.fill(); disc(g, x, y, s * .3, ctr);
}
const circlePoly = (cx, cy, rx, ry = rx, n = 48) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * rx, cy + Math.sin(i / n * TAU) * ry]);
// A settled loop: darker floor, light inside, petals rooted on the line, flowers out from the pole, one ring breathing out.
function bloom(g, poly, k, o = {}) {
  if (k <= 0) return; const n = poly.length, seed = o.seed || 1, cols = o.gold ? [GOLD, '#ffb12e', '#fff0c4'] : PETAL, base = o.gold ? '#ffb12e' : BASE[seed % 5];
  let cx = 0, cy = 0, R = 0; for (const p of poly) { cx += p[0]; cy += p[1]; } cx /= n; cy /= n; for (const p of poly) R = Math.max(R, Math.hypot(p[0] - cx, p[1] - cy));
  const path = s => { g.beginPath(); poly.forEach((p, i) => { const x = cx + (p[0] - cx) * s, y = cy + (p[1] - cy) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); };
  g.save(); g.globalAlpha *= cl(k * 2); path(1); g.fillStyle = 'rgba(3,6,8,.4)'; g.fill();
  const q = g.createRadialGradient(cx, cy, 0, cx, cy, R); q.addColorStop(0, '#fff3d0'); q.addColorStop(.5, base); q.addColorStop(1, base);
  g.globalCompositeOperation = 'lighter'; g.save(); g.globalAlpha *= .34 * k; g.fillStyle = q; g.fill(); g.restore();
  g.strokeStyle = base; g.lineWidth = .9; g.lineJoin = 'round'; g.stroke();
  const e = o.pop; if (e > 0 && e < 1) { path(1 + .5 * e); g.save(); g.globalAlpha *= 1 - e; g.lineWidth = 1.6 * (1 - e) + .3; g.strokeStyle = '#fff3d0'; g.stroke(); g.restore(); }
  g.globalCompositeOperation = 'source-over';
  const step = Math.max(1, Math.round(n / (R * 2.6)));
  for (let i = 0; i < n; i += step) { const p = poly[i], dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1, kk = sm(0, 1, k * 1.7 - i / n * .7); if (kk <= 0) continue; g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(dy, dx)); g.fillStyle = cols[(i / step | 0) % cols.length]; g.beginPath(); g.ellipse(1.2 * kk, 0, 1.5 * kk, .75 * kk, 0, 0, TAU); g.fill(); g.restore(); }
  const m = Math.min(22, Math.round(R * R / 11));
  for (let j = 0; j < m; j++) { const p = poly[Math.floor(rnd(seed * 9 + j) * n)], d = Math.sqrt(rnd(seed * 5 + j + 60)) * .8, kk = sm(0, 1, k * 1.9 - d * .9); flower(g, cx + (p[0] - cx) * d, cy + (p[1] - cy) * d, (1.5 + rnd(j + seed) * 1.3) * kk, cols[(j + seed) % cols.length], o.gold ? '#fff0c4' : '#ffb12e'); }
  if (o.gold) { const kk = sm(.3, 1, k); g.fillStyle = GOLD; for (let i = 0; i < 8; i++) { g.save(); g.translate(cx, cy); g.rotate(i / 8 * TAU); g.beginPath(); g.ellipse(3.2 * kk, 0, 2.6 * kk, 1.1 * kk, 0, 0, TAU); g.fill(); g.restore(); } disc(g, cx, cy, 1.5 * kk, '#fff6dc'); }
  g.restore();
}
function walk(pts, s) {
  let d = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d + l >= s || i === pts.length - 1) { const f = l ? cl((s - d) / l) : 0; return { x: mix(a[0], b[0], f), y: mix(a[1], b[1], f), a: Math.atan2(b[1] - a[1], b[0] - a[0]), i }; } d += l; }
  return { x: pts[0][0], y: pts[0][1], a: 0, i: 1 };
}
const plen = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
const upTo = (pts, w) => { const r = pts.slice(0, w.i); r.push([w.x, w.y]); return r; };
// One lap around something: the car circles, crosses its own trail, drives on. k is how far the bloom has grown.
function lap(t, o = {}) {
  const { cx = 50, cy = 38, rx = 17, ry = rx, T = 3, a0 = 2.2, t0 = 0, turns = 1.1, out = 30, dir = 1 } = o, N = 56, n = Math.round(N * turns), pts = [], poly = [];
  for (let i = 0; i <= n; i++) { const a = a0 + dir * i / N * TAU, p = [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; pts.push(p); if (i < N) poly.push(p); }
  const a1 = a0 + dir * n / N * TAU, tx = -Math.sin(a1) * rx * dir, ty = Math.cos(a1) * ry * dir, tl = Math.hypot(tx, ty), e = pts[n], loopLen = plen(pts);
  for (let i = 1; i <= 10; i++) pts.push([e[0] + tx / tl * out * i / 10, e[1] + ty / tl * out * i / 10]);
  const w = walk(pts, cl((t - t0) * loopLen / T, 0, loopLen + out)), tc = t0 + T / turns;
  return { poly, trail: upTo(pts, w), x: w.x, y: w.y, a: w.a, k: sm(tc, tc + 1.1, t), pop: (t - tc - .25) / .9, tc };
}
const drawLap = (g, L, heat = .3) => { ribbon(g, L.trail, heat, .6); car(g, L.x, L.y, L.a); };
function lanterns(g, x0, x1, y, level, hl = 0, s = 1) {
  g.save(); g.strokeStyle = 'rgba(244,238,226,.5)'; g.lineWidth = .3; g.beginPath(); g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y + 5 * s, x1, y); g.stroke();
  const cols = ['#ff7d45', '#ff7d45', '#ff9640', '#ff9640', '#ffae48', '#ffae48', GOLD, GOLD], at = f => [mix(x0, x1, f), y + 2 * f * (1 - f) * 5 * s];
  for (let i = 0; i < 8; i++) {
    const [x, cy] = at((i + .6) / 9.6), ly = cy + 3.5 * s, fill = cl(level - i), w = 2.5 * s, h = 3.1 * s;
    if (fill > 0) glow(g, x, ly, 6.5 * s, cols[i], .55 * fill);
    g.beginPath(); g.ellipse(x, ly, w, h, 0, 0, TAU); g.fillStyle = 'rgba(8,12,15,.75)'; g.fill();
    if (fill > 0) { g.save(); g.clip(); g.fillStyle = cols[i]; g.fillRect(x - w, ly + h - 2 * h * fill, 2 * w, 2 * h * fill); if (fill >= 1) { g.fillStyle = 'rgba(255,246,220,.6)'; g.beginPath(); g.ellipse(x, ly + .3, w * .5, h * .55, 0, 0, TAU); g.fill(); } g.restore(); }
    g.strokeStyle = fill >= 1 ? cols[i] : 'rgba(244,238,226,.75)'; g.lineWidth = .45 * s; g.beginPath(); g.ellipse(x, ly, w, h, 0, 0, TAU); g.stroke();
  }
  const [hx, hy0] = at(.935), hy = hy0 + 4.4 * s; if (hl > 0) glow(g, hx, hy, 11 * s, GOLD, .6 * hl);
  disc(g, hx, hy, 4.1 * s, hl > 0 ? `rgba(255,199,102,${.3 + .6 * hl})` : 'rgba(8,12,15,.75)'); ring(g, hx, hy, 4.1 * s, hl > 0 ? GOLD : 'rgba(244,238,226,.75)', .5 * s); ring(g, hx, hy, 5.3 * s, hl > 0 ? GOLD : 'rgba(244,238,226,.4)', .25 * s);
  ico(g, 'heart', hx, hy, 5.6 * s, hl > .5 ? '#5c2206' : PAPER); g.restore();
  return at;
}
function miniLot(g, x, y, w, h, seed = 1, lit = 1) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#0a0f12'; g.fillRect(x, y, w, h); g.globalAlpha *= lit;
  for (let i = 0; i < 6; i++) {
    const bx = x + w * (.14 + .72 * rnd(seed * 7 + i)), by = y + h * (.18 + .64 * rnd(seed * 3 + i + 20)), r = w * (.09 + .09 * rnd(seed + i * 5)), c = PETAL[(i + seed) % 6];
    glow(g, bx, by, r * 1.7, c, .7); ring(g, bx, by, r, c, w * .012);
    for (let j = 0; j < 5; j++) flower(g, bx + (rnd(i * 9 + j + seed) - .5) * r * 1.3, by + (rnd(i * 5 + j + 3) - .5) * r * 1.3, w * .024, PETAL[(i + j) % 6]);
  }
  g.restore();
}
const STAMP = [{ x: .19, s: .158, r: -8 }, { x: .5, s: .164, r: 5 }, { x: .81, s: .16, r: -4 }], KINDS = ['cat', 'bouquet', 'perfect'];
// The instant print, same proportions as the real one (print.js LAY).
function print(g, x, y, w, rot, o = {}) {
  const side = .052 * w, pw = w - 2 * side, ph = pw / 1.2, H = side + ph + (o.tall ? .365 : .2) * w, end = side + ph;
  g.save(); g.translate(x, y); g.rotate(rot); g.translate(-w / 2, o.top ? 0 : -H / 2);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(.8, 1.2, w, H); g.fillStyle = '#efe8da'; g.fillRect(0, 0, w, H); miniLot(g, side, side, pw, ph, o.seed || 1, o.lit ?? 1);
  g.fillStyle = '#ff9a40'; for (let i = 0; i < 6; i++) g.fillRect(side + pw - w * .06 - i * w * .03 - (i >> 1) * w * .018, end - w * .065, w * .017, w * .034);
  if (o.name) { g.fillStyle = '#1b2023'; g.font = `italic 600 ${w * .072}px ${SERIF}`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillText(o.name, side + w * .008, end + w * .087); }
  (o.stamps || []).forEach((k, i) => { const p = STAMP[i]; stampPic(g, i, KINDS[i], p.x * w, end + .213 * w, p.s * w * (1 + (1 - k) * .9), p.r * Math.PI / 180, k); });
  g.restore();
}
function finger(g, x, y, a = 1, press = 1) { if (a <= 0) return; g.save(); g.globalAlpha *= a; ring(g, x, y, 4.6 + (1 - press) * 3, 'rgba(244,238,226,.8)', .6); disc(g, x, y, 3 * press, 'rgba(244,238,226,.85)'); g.restore(); }
function keycap(g, x, y, w, h, on, glyph) {
  rr(g, x - w / 2, y - h / 2, w, h, 1.6); g.fillStyle = on ? AMBER : 'rgba(244,238,226,.14)'; g.fill(); g.strokeStyle = on ? AMBER : 'rgba(244,238,226,.6)'; g.lineWidth = .45; g.stroke();
  if (glyph != null) { g.save(); g.translate(x, y); g.rotate(glyph); g.fillStyle = on ? INK : PAPER; g.beginPath(); g.moveTo(2, 0); g.lineTo(-1.3, -2); g.lineTo(-1.3, 2); g.closePath(); g.fill(); g.restore(); }
}
function mouse(g, x, y, right, on) {
  rr(g, x - 5, y - 7.5, 10, 15, 4.6); g.fillStyle = 'rgba(8,12,15,.7)'; g.fill(); g.strokeStyle = PAPER; g.lineWidth = .55; g.stroke();
  if (on) { g.save(); rr(g, x - 5, y - 7.5, 10, 15, 4.6); g.clip(); g.fillStyle = AMBER; g.fillRect(right ? x : x - 5, y - 7.5, 5, 6.5); g.restore(); }
  g.beginPath(); g.moveTo(x - 5, y - 1); g.lineTo(x + 5, y - 1); g.moveTo(x, y - 7.5); g.lineTo(x, y - 1); g.stroke();
}
function pointer(g, x, y) { g.save(); g.translate(x, y); g.fillStyle = PAPER; g.strokeStyle = INK; g.lineWidth = .5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 7); g.lineTo(1.9, 5.3); g.lineTo(3.2, 8.2); g.lineTo(4.5, 7.6); g.lineTo(3.2, 4.8); g.lineTo(5.6, 4.8); g.closePath(); g.fill(); g.stroke(); g.restore(); }
function snowman(g, x, y, k, t) {
  if (k <= 0) return; g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 7, 7, 2, 0, 0, TAU); g.fill();
  disc(g, 0, 1.5, 6, '#f2f6f8'); disc(g, 0, -6.6, 4.2, '#f2f6f8'); g.fillStyle = '#1b2023'; g.fillRect(-3.8, -10.6, 7.6, 1); g.fillRect(-2.5, -14.2, 5, 3.8);
  disc(g, -1.4, -7.2, .55, '#1b2023'); disc(g, 1.4, -7.2, .55, '#1b2023'); g.fillStyle = WAX; g.beginPath(); g.moveTo(0, -6.2); g.lineTo(2.6, -5.5); g.lineTo(0, -5); g.fill(); disc(g, 0, .4, .5, '#1b2023'); disc(g, 0, 3, .5, '#1b2023');
  const w = .9 + .5 * Math.sin(t * 7); g.strokeStyle = '#8a6240'; g.lineWidth = .8; g.lineCap = 'round'; g.beginPath(); g.moveTo(-5, 0); g.lineTo(-10, -3); g.moveTo(5, 0); g.lineTo(5 + 6.5 * Math.cos(w), -6.5 * Math.sin(w)); g.stroke(); g.restore();
}
function shutter(g, x, y, r, press = 1) { glow(g, x, y, r * 2.4, AMBER, .5); disc(g, x, y, r * press, AMBER); ring(g, x, y, r * 1.24, AMBER, r * .09); g.fillStyle = INK; g.beginPath(); g.moveTo(x + r * .46 * press, y); g.lineTo(x - r * .26 * press, y - r * .42 * press); g.lineTo(x - r * .26 * press, y + r * .42 * press); g.closePath(); g.fill(); }
function thumb(g, x, y, w, h, seed, lit) {
  if (lit > 0) { g.save(); g.globalAlpha *= lit; g.fillStyle = '#efe8da'; g.fillRect(x - .6, y - .6, w + 1.2, h + 2.2); g.fillStyle = '#0a0f12'; g.fillRect(x, y, w, h); for (let i = 0; i < 3; i++) disc(g, x + w * (.2 + .6 * rnd(seed * 3 + i)), y + h * (.25 + .5 * rnd(seed * 7 + i)), w * .15, PETAL[(seed + i) % 6]); g.restore(); }
  if (lit < 1) { g.save(); g.globalAlpha *= 1 - lit; g.strokeStyle = 'rgba(244,238,226,.42)'; g.lineWidth = .35; g.strokeRect(x, y, w, h); g.restore(); }
}

/* ---------- the frames ---------- */
const SECTIONS = ['Basics', 'Tricks', 'Friends', 'Nights'], HEADS = ['Basics', 'Tricks', 'Friends and toys', 'Nights and keepsakes'];
const HEARTS = ['sign', 'big screen', 'Ferris wheel', 'lighthouse', 'balloon', 'pine tree'];
const SC = [];
const add = (id, sec, title, line, P, still, draw, more) => SC.push({ id, sec, title, line, P, still, draw, more });
const by = (touch, mouseT, keys) => i => i === 'keys' ? keys : i === 'mouse' ? mouseT : touch;

add('drive', 0, 'Drive', by('Touch anywhere and drag. Either thumb works.', 'Hold the mouse button. The car chases the pointer.', 'Steer with the arrow keys or W A S D.'), 8, 2.3, (g, t, o) => {
  ground(g, t); const at = u => [50 + 31 * Math.sin(u), 31 + 14 * Math.sin(2 * u + .5)], u = t / 8 * TAU, pts = [];
  for (let i = 44; i >= 0; i--) pts.push(at(u - i * .035));
  ribbon(g, pts, .15, .5); const p = at(u), q = at(u + .02), a = Math.atan2(q[1] - p[1], q[0] - p[0]); car(g, p[0], p[1], a);
  if (o.input === 'keys') { const q2 = at(u + .08), a2 = Math.atan2(q2[1] - q[1], q2[0] - q[0]), d = Math.atan2(Math.sin(a2 - a), Math.cos(a2 - a)); keycap(g, 50, 55, 9, 8, true, -Math.PI / 2); keycap(g, 40, 64.5, 9, 8, d < -.004, Math.PI); keycap(g, 50, 64.5, 9, 8, false, Math.PI / 2); keycap(g, 60, 64.5, 9, 8, d > .004, 0); }
  else if (o.input === 'mouse') { const m = at(u + .5); g.save(); g.setLineDash([1, 1.6]); g.strokeStyle = 'rgba(244,238,226,.4)'; g.lineWidth = .4; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(m[0], m[1]); g.stroke(); g.restore(); ring(g, m[0], m[1], 2.8, AMBER, .6); pointer(g, m[0], m[1]); mouse(g, 88, 62, false, true); }
  else { const tt = t % 4, left = t < 4, al = sm(0, .4, tt) * (1 - sm(3.6, 4, tt)), bx = left ? 22 : 78, by2 = 59, kx = bx + Math.cos(a) * 4.4, ky = by2 + Math.sin(a) * 4.4;
    g.save(); g.globalAlpha = al; g.lineCap = 'round'; g.strokeStyle = 'rgba(244,238,226,.2)'; g.lineWidth = 9.5; g.beginPath(); g.moveTo(kx, ky + 2); g.lineTo(bx + (left ? -9 : 9), 84); g.stroke(); ring(g, bx, by2, 7.4, 'rgba(244,238,226,.55)', .5); disc(g, kx, ky, 3.3, 'rgba(244,238,226,.92)'); g.restore(); }
}, by('Mouse: hold the button and the car chases the pointer. Keys: arrows or W A S D.', 'Keys: arrows or W A S D. Pause with Esc or P, sound with M.', 'Mouse: hold the button and point. Pause with Esc or P, sound with M.'));

add('circle', 0, 'Circle to wake', 'Cross your own trail. Everything inside wakes, and flowers grow.', 7, 4.7, (g, t) => {
  ground(g, t); const L = lap(t, { t0: .3, T: 3 }); bloom(g, L.poly, L.k, { seed: 2, pop: L.pop });
  lamp(g, 46, 35, L.k); lamp(g, 57, 44, sm(.25, 1, L.k)); zz(g, 48, 30, t, 1 - L.k * 3); zz(g, 59, 39, t + 1, 1 - L.k * 3); drawLap(g, L);
});

add('lanterns', 0, 'Lanterns', 'Eight lanterns fill as the lot wakes up.', 7, 5.6, (g, t) => {
  ground(g, t); const B = [[22, 52, .5], [50, 57, 2.1], [78, 52, 3.7]]; let level = 0; for (const b of B) level += 8 / 3 * sm(b[2] + .5, b[2] + 1.5, t);
  B.forEach((b, i) => { const k = sm(b[2], b[2] + .9, t); bloom(g, circlePoly(b[0], b[1], 10, 9), k, { seed: i + 1, pop: (t - b[2] - .2) / .9 }); lamp(g, b[0], b[1], k); });
  const at = lanterns(g, 10, 90, 7, level, 0, 1.35);
  B.forEach((b, i) => { for (let j = 0; j < 3; j++) { const f = (t - b[2] - .35 - j * .18) / .8; if (f <= 0 || f >= 1) continue; const q = at((i * 2.67 + j + .6) / 9.6), e = f * f * (3 - 2 * f); glow(g, mix(b[0], q[0], e), mix(b[1], q[1] + 4, e) - Math.sin(f * Math.PI) * 6, 3, GOLD, 1); } });
});

add('heart', 0, 'Circle the heart', 'All eight lit? Circle the heart of the lot to end the night.', 7.5, 5, (g, t, o) => {
  ground(g, t); const L = lap(t, { cx: 50, cy: 45, rx: 23, ry: 17, T: 3.2, t0: .4, a0: 2.4 }); lanterns(g, 14, 86, 4, 8, .7 + .3 * Math.sin(t * 4), 1.05);
  bloom(g, L.poly, L.k, { gold: true, pop: L.pop }); const k = L.k;
  if (k > 0 && k < 1 && !o.reduced) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = GOLD; g.lineWidth = .7; g.globalAlpha = 1 - k; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.beginPath(); g.moveTo(50 + Math.cos(a) * 12, 43 + Math.sin(a) * 9); g.lineTo(50 + Math.cos(a) * (14 + 30 * k), 43 + Math.sin(a) * (11 + 24 * k)); g.stroke(); } g.restore(); }
  glow(g, 50, 43, 16, AMBER, .25 + .2 * Math.sin(t * 4) + .5 * k); if (k < .2) ring(g, 50, 43, 11.5 + Math.sin(t * 4), 'rgba(255,184,77,.6)', .5);
  rr(g, 40, 37, 20, 12, 2); g.fillStyle = k > .5 ? GOLD : '#22303a'; g.fill(); g.strokeStyle = GOLD; g.lineWidth = .6; g.stroke(); ico(g, 'heart', 50, 43, 9.5, k > .5 ? '#5c2206' : GOLD); drawLap(g, L);
}, (i, lots) => `Each night has its own: the ${HEARTS.slice(0, 5).join(', the ')} and the ${HEARTS[5]}.`);

add('photo', 0, 'The photo', 'The shutter clicks and the night becomes a print.', 7, 5.2, (g, t, o) => {
  const A = sm(1.7, 2.6, t); g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75);
  if (A < 1) { miniLot(g, 0, 0, 100, 75, 3, 1); g.strokeStyle = PAPER; g.lineWidth = .8; g.beginPath(); for (const [x, y, sx, sy] of [[7, 7, 1, 1], [93, 7, -1, 1], [7, 68, 1, -1], [93, 68, -1, -1]]) { g.moveTo(x + 7 * sx, y); g.lineTo(x, y); g.lineTo(x, y + 7 * sy); } g.stroke(); ring(g, 50, 37.5, mix(34, 12, sm(.5, 1.5, t)), 'rgba(244,238,226,.7)', .6); }
  if (A > 0) { g.fillStyle = `rgba(11,17,20,${A})`; g.fillRect(0, 0, 100, 75); print(g, 50, mix(46, 38, A), mix(100, 55, A), mix(0, -.06, A), { seed: 3, name: 'Corner Store', tall: true, stamps: [sm(3.1, 3.3, t), sm(3.7, 3.9, t), sm(4.3, 4.5, t)] }); }
  const fl = o.reduced ? 0 : cl(1 - Math.abs(t - 1.65) / .22); if (fl > 0) { g.fillStyle = `rgba(255,255,255,${fl * (o.calm ? .3 : .85)})`; g.fillRect(0, 0, 100, 75); }
}, 'Keep it in your album, save it or share it.');

add('handbrake', 1, 'Handbrake', by('Tap a second finger to slide the back out.', 'Right mouse button slides the back out.', 'Space or Shift slides the back out.'), 5.5, 2.6, (g, t, o) => {
  ground(g, t); const pts = []; for (let i = 0; i <= 20; i++) pts.push([4 + 56 * i / 20, 46]); for (let i = 1; i <= 14; i++) { const a = Math.PI / 2 - i / 14 * Math.PI; pts.push([60 + Math.cos(a) * 8, 38 + Math.sin(a) * 8]); } for (let i = 1; i <= 20; i++) pts.push([60 - 58 * i / 20, 30]);
  const w = walk(pts, cl(t / 4.2) * plen(pts)), on = w.i > 19 && w.i < 37, slip = sm(19, 24, w.i) * (1 - sm(34, 42, w.i));
  ribbon(g, upTo(pts, w), (f, i) => sm(19, 25, i) * (1 - sm(40, 54, i)), .7, 1.2); car(g, w.x, w.y, w.a - slip * .7);
  if (o.input === 'keys') { keycap(g, 50, 64, 34, 8, on); }
  else if (o.input === 'mouse') mouse(g, 50, 61, true, on);
  else { finger(g, 22, 62, 1, 1); finger(g, 78, 62, on ? 1 : .35, on ? 1 : .55); }
}, by('Mouse: right button. Keys: Space or Shift.', 'Keys: Space or Shift. Touch: tap a second finger.', 'Mouse: right button. Touch: tap a second finger.'));

add('heat', 1, 'Drift heat', 'Drift and two thin lines melt into one white-hot band.', 6, 4.4, (g, t) => {
  ground(g, t); const pts = []; for (let i = 0; i <= 70; i++) { const x = 4 + 92 * i / 70; pts.push([x, 38 + 17 * Math.sin(x / 100 * TAU * 1.25)]); }
  const f = cl(t / 5), w = walk(pts, f * plen(pts)), h = i => sm(8, 52, i); ribbon(g, upTo(pts, w), (ff, i) => h(i), 0, 1.9);
  car(g, w.x, w.y, w.a - .5 * h(w.i) * Math.cos(w.x / 100 * TAU * 1.25 + 1.2), 1.15);
});

add('fireflies', 1, 'Fireflies', 'Gather many in one loop for a bouquet.', 8, 5.6, (g, t) => {
  ground(g, t); const L = lap(t, { cx: 50, cy: 38, rx: 31, ry: 21, T: 3.8, t0: .3, a0: 2.6 }); bloom(g, L.poly, L.k, { seed: 4, pop: L.pop });
  const F = [[32, 30], [44, 46], [52, 28], [63, 42], [70, 30], [40, 36], [58, 50]], k = sm(.1, .8, L.k);
  F.forEach((p, i) => { const a = i / F.length * TAU, x = mix(p[0] + Math.sin(t * 1.7 + i * 2) * 1.6, 50 + Math.cos(a) * 5.4, k), y = mix(p[1] + Math.cos(t * 1.3 + i) * 1.6, 38 + Math.sin(a) * 5.4, k), b = sm(.6, 1, L.k);
    if (b > 0) flower(g, x, y, 3.4 * b, PETAL[i % 6]); glow(g, x, y, 3.6, '#e9ff9a', (.75 + .25 * Math.sin(t * 6 + i * 1.7)) * (1 - b * .6)); disc(g, x, y, .6 * (1 - b), '#fbffd9'); });
  if (L.k > .6) flower(g, 50, 38, 4.2 * sm(.6, 1, L.k), '#f6efe0'); drawLap(g, L);
}, 'Go wide. Fireflies are worth more together.');

add('perfect', 1, 'Perfect circle', 'A truly round loop blooms gold.', 7, 4.8, (g, t) => {
  ground(g, t); const L = lap(t, { cx: 50, cy: 38, rx: 19, T: 3, t0: .3 }); g.save(); g.setLineDash([.8, 2.2]); ring(g, 50, 38, 19, `rgba(255,199,102,${.5 * (1 - L.k)})`, .45); g.restore();
  bloom(g, L.poly, L.k, { gold: true, pop: L.pop }); drawLap(g, L, .55);
});

add('eight', 1, 'Figure eight', 'Draw an 8 in one sweep.', 7, 4.9, (g, t) => {
  ground(g, t); const at = u => [50 + 30 * Math.sin(u), 38 + 16 * Math.sin(2 * u)], U = cl(t - .3, 0, 4.6) / 4 * TAU, lobe = (a, b) => Array.from({ length: 40 }, (_, i) => at(mix(a, b, i / 40)));
  bloom(g, lobe(0, Math.PI), sm(2.3, 3.3, t), { seed: 5, pop: (t - 2.5) / .9 }); bloom(g, lobe(Math.PI, TAU), sm(4.3, 5.3, t), { seed: 2, pop: (t - 4.5) / .9 });
  const pts = []; for (let u = 0; u < U; u += .07) pts.push(at(u)); pts.push(at(U)); ribbon(g, pts, .45, .75); const p = at(U), q = at(U + .02); car(g, p[0], p[1], Math.atan2(q[1] - p[1], q[0] - p[0]));
});

add('chain', 1, 'Chain', 'Close loop after loop. Three in a row, four, five.', 7, 5.4, (g, t) => {
  ground(g, t); const C = [22, 50, 78], pts = [[6, 52]], r = 10; for (const cx of C) { for (let i = 0; i <= 30; i++) { const a = Math.PI / 2 - i / 30 * TAU; pts.push([cx + Math.cos(a) * r, 42 + Math.sin(a) * r]); } } pts.push([98, 52]);
  const total = plen(pts), w = walk(pts, cl((t - .2) / 4.6) * total); let n = 0;
  C.forEach((cx, i) => { const tc = .2 + 4.6 * (i * 31 + 33) / 96, k = sm(tc, tc + .9, t); if (k > .1) n = i + 1; bloom(g, circlePoly(cx, 42, r), k, { seed: i + 3, pop: (t - tc - .2) / .8 }); });
  ribbon(g, upTo(pts, w), .5, .8); car(g, w.x, w.y, w.a);
  for (let i = 0; i < 3; i++) { const on = i < n; if (on) glow(g, 43 + i * 7, 12, 8, GOLD, .5); ring(g, 43 + i * 7, 12, 5, on ? GOLD : 'rgba(244,238,226,.3)', on ? 1.2 : .6); }
}, 'The number glows, then fades.');

add('cat', 2, 'The cat', 'One sleeps in every lot. Circle it and it rides on your roof.', 7.5, 6, (g, t) => {
  ground(g, t); const L = lap(t, { cx: 48, cy: 39, rx: 16, T: 3, t0: .3, out: 16, a0: 3.4 }); bloom(g, L.poly, L.k, { seed: 3, pop: L.pop });
  g.fillStyle = '#2b3942'; rr(g, 42.5, 35, 11, 8, 1.2); g.fill(); g.strokeStyle = 'rgba(244,238,226,.28)'; g.lineWidth = .4; g.stroke(); g.beginPath(); g.moveTo(46.2, 35); g.lineTo(46.2, 43); g.moveTo(49.8, 35); g.lineTo(49.8, 43); g.stroke(); const j = sm(.45, 1, L.k), x = mix(48, L.x, j), y = mix(38.5, L.y, j) - Math.sin(j * Math.PI) * 9;
  drawLap(g, L); zz(g, 52, 31, t, 1 - L.k * 3); if (j > 0) glow(g, x, y, 7, AMBER, .5 * j); ico(g, 'cat', x, y, mix(10, 7.4, j), L.k > .3 ? AMBER : '#aeb0a9');
}, 'Find the cat on every night for a stamp.');

add('broom', 2, 'Broom', 'The little sweeper tidies your trail. Circle it and it plants flowers for you.', 9, 7.6, (g, t) => {
  ground(g, t); const bx = t < 2.4 ? mix(10, 50, t / 2.4) : mix(50, 88, sm(5.6, 8, t)), old = []; for (let x = bx; x <= 96; x += 2) old.push([x, 40 + 2.5 * Math.sin(x * .16)]);
  const L = lap(t, { cx: 50, cy: 40, rx: 17, ry: 14, T: 2.6, t0: 2.2, a0: 2 }); bloom(g, L.poly, L.k, { seed: 1, pop: L.pop }); if (L.k < .05) ribbon(g, old.reverse(), .1, .1);
  const love = L.k; for (let x = 54; x < bx - 3; x += 5.5) flower(g, x, 40 + 2.5 * Math.sin(x * .3), 2.6 * sm(0, 4, bx - 3 - x), PETAL[(x | 0) % 6]);
  if (t > 2.2) drawLap(g, L); const y = 40 + (t < 2.4 || t > 5.6 ? Math.sin(t * 14) * .3 : 0); if (love > 0) glow(g, bx, y, 9, AMBER, .5 * love);
  ico(g, 'broom', bx, y, 11, love > .5 ? AMBER : PAPER); for (let i = 0; i < 2; i++) { const f = (t - L.tc - .5 - i * .5) / 1.4; if (f > 0 && f < 1) { g.save(); g.globalAlpha = 1 - f; heart(g, bx + (i ? 4 : -3), y - 7 - f * 8, 1.9, WAX); g.restore(); } }
});

add('projector', 2, 'Projector', 'Drive-In. Loop the pool of light to make a scene.', 8, 5.2, (g, t, o) => {
  ground(g, t); const L = lap(t, { cx: 50, cy: 47, rx: 25, ry: 17, T: 3.4, t0: .4, a0: 2.3 }), k = L.k, gone = sm(L.tc + 1.6, L.tc + 2.2, t), px = mix(50 + 8 * Math.sin(t * .9), 82, gone), py = mix(47 + 3 * Math.cos(t * .7), 62, gone);
  rr(g, 30, 3, 40, 15, 1); g.fillStyle = '#1a242a'; g.fill(); if (k > 0) { g.save(); g.globalAlpha = k; g.fillStyle = '#e4ecff'; g.fill(); glow(g, 50, 10, 30, '#b9ccff', .5); g.restore(); ring(g, 50, 10.5, 4.6 * k, WAX, 1); ring(g, 43, 10.5, 2.4 * k, AMBER, .8); ring(g, 58, 10.5, 3 * k, '#ff9fc4', .8); }
  g.strokeStyle = 'rgba(244,238,226,.5)'; g.lineWidth = .5; g.stroke();
  bloom(g, L.poly, k, { seed: 4, pop: L.pop }); if (!o.reduced) for (let i = 1; i < 3; i++) { const e = L.pop - i * .25; if (e > 0 && e < 1) { g.save(); g.globalAlpha = 1 - e; g.strokeStyle = '#fff3d0'; g.lineWidth = .8; g.beginPath(); g.ellipse(50, 47, 25 * (1 + e * .6), 17 * (1 + e * .6), 0, 0, TAU); g.stroke(); g.restore(); } }
  g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(210,225,255,.07)'; g.beginPath(); g.moveTo(1, 1); g.lineTo(px - 11, py); g.lineTo(px + 11, py); g.closePath(); g.fill(); g.restore();
  g.save(); g.translate(px, py); g.scale(1, .62); glow(g, 0, 0, 13, '#dfe9ff', .75); g.restore(); drawLap(g, L);
}, 'Three scenes and the parked cars flash their headlights.');

add('horses', 2, 'Runaway horses', 'Fairground. Circle them on the move to bring them home.', 8.5, 6.6, (g, t) => {
  ground(g, t); const L = lap(t, { cx: 37, cy: 46, rx: 24, ry: 14, T: 2.9, t0: .4, a0: 2.2 }), home = sm(L.tc + .7, L.tc + 2.6, t), lit = L.k;
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? WAX : PAPER; g.globalAlpha = .22 + .6 * home; g.beginPath(); g.moveTo(82, 20); g.arc(82, 20, 11, i / 12 * TAU + t * .4 * home, (i + 1) / 12 * TAU + t * .4 * home); g.fill(); } g.globalAlpha = 1; if (home > 0) glow(g, 82, 20, 20, AMBER, .5 * home); disc(g, 82, 20, 1.6, GOLD);
  bloom(g, L.poly, L.k, { seed: 2, pop: L.pop });
  for (let i = 0; i < 3; i++) { const hx = 18 + 6.2 * Math.min(t, L.tc + .7) + i * 9, hy = 46 + Math.sin(t * 9 + i * 2) * 1.1, a = t * .4 + i * TAU / 3, x = mix(hx, 82 + Math.cos(a) * 8, home), y = mix(hy, 20 + Math.sin(a) * 8, home);
    if (home < 1) { g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(x - 9, 0, x, 0); q.addColorStop(0, 'rgba(255,159,196,0)'); q.addColorStop(1, 'rgba(255,159,196,.7)'); g.strokeStyle = q; g.lineWidth = 1.1; g.lineCap = 'round'; g.globalAlpha = 1 - home; g.beginPath(); g.moveTo(x - 9, y + 2); g.lineTo(x - 2, y + 2); g.stroke(); g.restore(); }
    ico(g, 'horse', x, y, 9.5, lit > .4 ? GOLD : '#ffd7e6'); }
  drawLap(g, L);
});

add('fog', 2, 'Fog', 'Harbour. Blooms burn the fog away for good.', 7.5, 5.2, (g, t) => {
  ground(g, t); const L = lap(t, { cx: 50, cy: 39, rx: 19, ry: 17, T: 3.1, t0: .4 }); bloom(g, L.poly, L.k, { seed: 5, pop: L.pop }); lamp(g, 45, 36, L.k); ico(g, 'cat', 56, 43, 8, L.k > .4 ? AMBER : '#6d7377');
  glow(g, 56, 43, 9, AMBER, (.3 + .12 * Math.sin(t * 3)) * (1 - L.k)); glow(g, 45, 36, 8, AMBER, .22 * (1 - L.k));
  for (let i = 0; i < 44; i++) { const x = rnd(i + 3) * 104 - 2 + Math.sin(t * .35 + i) * 2.5, y = rnd(i + 77) * 78 - 2, d = Math.hypot(x - 50, y - 39), near = 1 - sm(20, 36, d), a = .15 * (1 - L.k * near); if (a > .004) glow(g, x, y, 11 + rnd(i) * 7, '#c9d6de', a * 1.5); }
  drawLap(g, L);
}, 'A faint glow in the fog is a clue.');

add('vents', 2, 'Vents', 'Rooftop. Drive over a vent and fly. Landing splashes light and flowers.', 5.6, 3.6, (g, t) => {
  ground(g, t, { bare: true }); const x = 4 + t * 23, jf = cl((x - 38) / 28), up = x > 38 && x < 66 ? Math.sin(jf * Math.PI) : 0, e = (x - 66) / 26;
  disc(g, 38, 42, 7.5, '#141d22'); ring(g, 38, 42, 7.5, 'rgba(244,238,226,.6)', .6); g.strokeStyle = 'rgba(244,238,226,.35)'; g.lineWidth = .5; g.beginPath(); for (let i = -2; i <= 2; i++) { const hw = Math.sqrt(49 - i * i * 6.2); g.moveTo(38 - hw, 42 + i * 2.5); g.lineTo(38 + hw, 42 + i * 2.5); } g.stroke();
  for (let i = 0; i < 3; i++) { const f = (t * 1.2 + i / 3) % 1; ring(g, 38, 42, 2 + f * 7, `rgba(190,225,240,${.4 * (1 - f)})`, .4); }
  if (e > 0) { const k = cl(e); if (k < 1) ring(g, 66, 42, 3 + 15 * k, `rgba(255,243,208,${1 - k})`, 1.2 * (1 - k) + .2); glow(g, 66, 42, 14, AMBER, .5 * (1 - k * .5)); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; flower(g, 66 + Math.cos(a) * 9, 42 + Math.sin(a) * 7, 2.5 * sm(0, .6, k - i * .02), PETAL[i % 6]); } }
  const pts = []; for (let px = 4; px <= Math.min(x, 100); px += 2) pts.push([px, 42]); pts.push([Math.min(x, 100), 42]); ribbon(g, pts, .35, .7);
  if (up > 0) { g.fillStyle = `rgba(0,0,0,${.4 - up * .2})`; g.beginPath(); g.ellipse(x, 43, 4.4 - up, 2.4 - up * .6, 0, 0, TAU); g.fill(); }
  car(g, x, 42 - up * 9, -up * .12 * Math.cos(jf * Math.PI), 1 + up * .7, { air: up > 0 });
}, 'Your trail survives the jump.');

add('snowballs', 2, 'Snowballs', 'First Snow. Nudge one and it grows. Circle a big one.', 8.5, 6.6, (g, t) => {
  ground(g, t, { snow: true }); const L = lap(t, { cx: 60, cy: 41, rx: 16, ry: 14, T: 2.8, t0: 2.1, a0: Math.PI }), roll = sm(1, 2.1, t), bx = mix(34, 60, roll), br = mix(2.2, 6, roll);
  g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineCap = 'round'; g.lineWidth = br * 1.2; g.beginPath(); g.moveTo(34, 41); g.lineTo(bx, 41); g.stroke(); bloom(g, L.poly, L.k, { seed: 3, pop: L.pop });
  if (L.k < .5) { disc(g, bx, 41, br, '#eef3f6'); g.strokeStyle = '#b9c7cf'; g.lineWidth = .4; g.beginPath(); g.arc(bx, 41, br * .6, roll * 9, roll * 9 + 1.6); g.stroke(); }
  snowman(g, 60, 41, sm(.4, .9, L.k) * (1 + .12 * Math.sin(cl(L.k * 2) * Math.PI)), t);
  if (t < 2.1) { const cx = Math.min(8 + 34 * t / 2.1, 44), pts = []; for (let x = 2; x <= cx; x += 2) pts.push([x, 41]); pts.push([cx, 41]); ribbon(g, pts, .2, .7); car(g, cx, 41, 0); } else drawLap(g, L);
}, 'It becomes a snowman that waves.');

add('stamps', 3, 'Stamps', 'Three on every night: the cat, a bouquet and one trick.', 5.5, 4.6, (g, t) => {
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75); const k = [0, 1, 2].map(i => sm(.6 + i * 1.1, .85 + i * 1.1, t));
  g.save(); g.translate(50, -27); g.rotate(-.02); print(g, 0, 0, 86, 0, { seed: 2, name: 'Corner Store', tall: true, stamps: k, top: true }); g.restore();
}, 'A stamp is saved the moment you earn it.');

const CARS = [['pip', 0, 'daisy'], ['loaf', 2, 'tulip'], ['scoop', 5, 'dandelion'], ['wedge', 8, 'lily'], ['biscuit', 12, 'poppy'], ['comet', 16, 'fern']];
add('cars', 3, 'New cars', 'Stamps open new cars at 2, 5, 8, 12 and 16. Each plants its own flower.', 8, 7, (g, t) => {
  ground(g, 0, { bare: true }); const n = cl(t / 6) * 16.5;
  for (let i = 0; i < 16; i++) { const x = 12 + i * 5.07, on = i < Math.floor(n), mark = [2, 5, 8, 12, 16].includes(i + 1); if (on) glow(g, x, 8, 4, AMBER, .5); disc(g, x, 8, mark ? 1.9 : 1.2, on ? AMBER : 'rgba(244,238,226,.25)'); if (mark) ring(g, x, 8, 3, on ? AMBER : 'rgba(244,238,226,.5)', .4); }
  CARS.forEach(([id, need, sp], i) => { const x = 19 + (i % 3) * 31, y = 31 + (i / 3 | 0) * 25, open = n >= need, k = need ? sm(need, need + .9, n) : 1;
    if (open) { glow(g, x, y + 2, 16, AMBER, .28 * k); flowerPic(g, sp, x + 11, y - 8, 9 * k); }
    g.save(); g.globalAlpha = open ? 1 : .3; if (!open) g.filter = 'brightness(0) invert(.5)'; carPic(g, id, x, y - (1 - k) * 3 * Math.sin(k * Math.PI), 23); g.restore(); if (!open) ico(g, 'lock', x, y, 7, PAPER); });
}, 'Pip, Loaf, Scoop, Wedge, Biscuit and Comet. The garage shows how close you are.');

add('tonight', 3, 'Tonight\u2019s Lot', 'A fresh lot every day, the same for everyone.', 6, 1.2, (g, t) => {
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75); const d = Math.floor(t / 2), f = t / 2 - d, day = 24 + d, flip = sm(0, .22, f);
  g.fillStyle = '#efe8da'; g.fillRect(49, 10, 44, 51); miniLot(g, 51.3, 12.3, 39.4, 33, day, 1); if (flip < 1) { g.save(); g.globalAlpha = 1 - flip; miniLot(g, 51.3, 12.3, 39.4, 33, day - 1, 1); g.restore(); }
  stampPic(g, 0, 'cat', 60, 53.5, 9, -.14, sm(.5, .7, f)); stampPic(g, 1, 'bouquet', 71, 53.5, 9, .09, sm(.8, 1, f)); g.save(); g.translate(25, 37); g.fillStyle = 'rgba(0,0,0,.4)'; rr(g, -15, -17, 32, 38, 3); g.fill();
  g.scale(1, mix(.1, 1, flip)); rr(g, -16, -19, 32, 38, 3); g.fillStyle = '#efe8da'; g.fill(); g.fillStyle = WAX; g.fillRect(-16, -16, 32, 7); disc(g, -8, -18.5, 1.3, '#1b2023'); disc(g, 8, -18.5, 1.3, '#1b2023');
  g.fillStyle = '#1b2023'; g.font = `italic 600 21px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(day), 0, 5); g.restore();
}, 'Opens once the first night is finished.');

add('calendar', 3, 'A year of nights', 'Missed nights stay open. Nothing is ever lost.', 7, 5.6, (g, t) => {
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75); const picks = [[9, 1.2], [17, 3.4]];
  for (let i = 0; i < 35; i++) { const x = 7.6 + (i % 7) * 12.4, y = 7 + (i / 7 | 0) * 12.6; if (i > 25) { disc(g, x + 5, y + 4.5, .7, 'rgba(244,238,226,.25)'); continue; }
    const pk = picks.find(p => p[0] === i), lit = pk ? sm(pk[1] + .7, pk[1] + 1.1, t) : rnd(i + 5) > .42 || i === 25 ? 1 : 0; thumb(g, x, y, 10, 8, i + 1, lit); if (i === 25) ring(g, x + 5, y + 4.6, 8, AMBER, .6);
    if (pk && lit > 0 && lit < 1) glow(g, x + 5, y + 4, 12, AMBER, 1 - lit); }
  let fx = 60, fy = 80, pr = 1; for (const [i, at] of picks) { const x = 12.6 + (i % 7) * 12.4, y = 12 + (i / 7 | 0) * 12.6, k = sm(at - .8, at + .3, t); fx = mix(fx, x, k); fy = mix(fy, y, k); if (Math.abs(t - at - .6) < .16) pr = .7; }
  finger(g, fx, fy + 2, sm(.2, .6, t) * (1 - sm(5.4, 6, t)), pr);
}, 'The calendar lives in your album. Open any past night whenever you like.');

add('dawn', 3, 'Till Dawn', 'Endless. Every bloom holds back the sunrise.', 7, 3.6, (g, t) => {
  ground(g, t); const A = lap(t, { cx: 31, cy: 48, rx: 12, T: 2, t0: .3, out: 12 }), B = lap(t, { cx: 69, cy: 48, rx: 12, T: 2, t0: 3.3, a0: 1 }), lv = cl(.3 + .13 * t - .42 * sm(A.tc, A.tc + .6, t) - .42 * sm(B.tc, B.tc + .6, t));
  const q = g.createLinearGradient(0, 0, 0, 16 + 56 * lv); q.addColorStop(0, `rgba(255,170,110,${.5 + .4 * lv})`); q.addColorStop(.4, `rgba(255,120,110,${.3 * lv + .12})`); q.addColorStop(1, 'rgba(255,150,120,0)'); g.fillStyle = q; g.fillRect(0, 0, 100, 75);
  glow(g, 50, -4 + lv * 10, 18 + lv * 14, '#ffd9a0', .8); ico(g, 'dawn', 50, 7 + lv * 6, 11, '#fff0c4');
  bloom(g, A.poly, A.k, { seed: 1, pop: A.pop }); bloom(g, B.poly, B.k, { seed: 4, pop: B.pop }); if (t < 3.3) drawLap(g, A, .5); else { ribbon(g, A.trail, .5, .2); drawLap(g, B, .5); }
}, 'Chase your best score.');

const COATS = [['#e08a3c', INK], ['#f0d9b5', '#8a4a1c'], ['#8e979c', INK], ['#f4eee2', INK], ['#4a4f54', PAPER], ['#e9dcc3', '#5a4030']];
add('album', 3, 'Album and cat book', 'Every print you take and every cat you meet.', 6.5, 5.4, (g, t) => {
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75);
  [[24, 34, -.2, 1], [40, 36, .12, 2], [31, 42, -.04, 4]].forEach(([x, y, r, s], i) => { const k = sm(.2 + i * .55, .8 + i * .55, t); if (k > 0) print(g, x, y + (1 - k) * 60, 31, r * k, { seed: s }); });
  COATS.forEach(([c, ink], i) => { const k = sm(2 + i * .35, 2.3 + i * .35, t), x = 70 + (i % 2) * 17, y = 15 + (i / 2 | 0) * 22.5; if (k <= 0) return; disc(g, x, y, 7.4 * k, c); ring(g, x, y, 7.4 * k, 'rgba(244,238,226,.8)', .5); ico(g, 'cat', x, y + .4, 10 * k, ink); });
}, 'Six cats on the journey, and a new named cat with every nightly lot.');

add('resume', 3, 'Come back later', 'Leave any time. Your night waits right where you left it.', 7.5, 6.6, (g, t) => {
  ground(g, t); bloom(g, circlePoly(30, 46, 13, 11), 1, { seed: 2 }); bloom(g, circlePoly(66, 40, 11), 1, { seed: 5 }); lamp(g, 30, 46, 1); lanterns(g, 14, 86, 5, 4.4, 0, 1.1);
  const back = sm(5.2, 5.6, t), cx = 50 + back * (t - 5.2) * 9; ribbon(g, [[36, 62], [42, 61.5], [50, 62], [cx, 62]], .2, 0); car(g, cx, 62, 0);
  const dark = sm(1.6, 2.2, t) * (1 - back); if (dark > 0) { g.fillStyle = `rgba(5,8,10,${dark * .93})`; g.fillRect(0, 0, 100, 75); }
  const moon = sm(2.1, 2.5, t) * (1 - sm(3.5, 3.8, t)); if (moon > 0) { g.save(); g.globalAlpha = moon; ico(g, 'nights', 50, 37, 22, PAPER); zz(g, 62, 26, t, 1); g.restore(); }
  const sh = sm(3.8, 4.1, t) * (1 - sm(5.1, 5.4, t)); if (sh > 0) { g.save(); g.globalAlpha = sh; const press = Math.abs(t - 4.85) < .15 ? .9 : 1; shutter(g, 50, 37, 11, press); g.restore(); finger(g, mix(70, 53, sm(4.1, 4.7, t)), mix(70, 42, sm(4.1, 4.7, t)), sh, press); }
}, 'The title shows Keep going. Stamps are saved as you earn them.');

add('comfort', 3, 'Settings', 'Brightness, calmer flashes, calmer motion, vibration, clock and sound.', 4.2, 3.2, (g, t) => {
  g.fillStyle = '#0b1114'; g.fillRect(0, 0, 100, 75); const b = Math.floor(t / 1.4) % 3;
  ['bright', 'calm', 'buzz', 'clock', 'sound'].forEach((n, i) => { const y = 10.5 + i * 13.5; ico(g, n, 11, y, 9, PAPER);
    if (!i) { for (let j = 0; j < 3; j++) { disc(g, 24 + j * 7.5, y, 2.6, j <= b ? AMBER : 'rgba(244,238,226,.16)'); ring(g, 24 + j * 7.5, y, 2.6, j <= b ? AMBER : 'rgba(244,238,226,.6)', .4); } return; }
    const ph = (t + i * .8) % 4.2, k = sm(.2, .5, ph) * (1 - sm(3, 3.3, ph)); rr(g, 21.5, y - 3.4, 15, 6.8, 3.4); g.fillStyle = `rgba(255,184,77,${.12 + .88 * k})`; g.fill(); g.strokeStyle = k > .5 ? AMBER : 'rgba(244,238,226,.6)'; g.lineWidth = .4; g.stroke(); disc(g, mix(25, 33, k), y, 2.5, k > .5 ? INK : PAPER); });
  g.fillStyle = '#efe8da'; g.fillRect(48, 9.5, 46, 56); miniLot(g, 50.4, 12, 41.2, 51, 6, [.38, .68, 1][b]);
}, 'Three brightness steps for bright places. Everything plays one-handed, muted or with reduced motion.');

/* ---------- styles ---------- */
const CSS = `
.ht-root{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:#080c0f;color:#f4eee2;pointer-events:auto;font:17px/1.3 var(--face,"Avenir Next",Avenir,"Segoe UI",Roboto,"Helvetica Neue",sans-serif);padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) 0 env(safe-area-inset-left,0px);-webkit-user-select:none;user-select:none;outline:none;animation:ht-fade .22s ease both}
.ht-root *{box-sizing:border-box;margin:0;padding:0}
.ht-root [hidden]{display:none!important}
.ht-still,.ht-still *{animation:none!important;transition:none!important;scroll-behavior:auto!important}
@keyframes ht-fade{from{opacity:0}to{opacity:1}}
.ht-main{flex:1;min-height:0;display:flex;flex-direction:column;width:100%;max-width:1240px;margin:0 auto}
.ht-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:10px 14px 10px}
.ht-h{flex:1;font:italic 600 27px/1.1 var(--serif,"Iowan Old Style",Palatino,Georgia,serif);padding-left:2px;white-space:nowrap}
.ht-btn{appearance:none;-webkit-appearance:none;border:0;background:#131a1e;color:inherit;font:inherit;cursor:pointer;touch-action:manipulation;width:50px;height:50px;border-radius:50%;display:grid;place-items:center;flex:none;transition:transform .12s ease}
.ht-btn:active{transform:scale(.92)}
.ht-btn svg{width:26px;height:26px;display:block}
.ht-btn:disabled{opacity:.3;cursor:default}
.ht-root button:focus{outline:none}
.ht-root button:focus-visible{outline:3px solid #ffb84d;outline-offset:3px}
.ht-tabs{order:3;flex:1 0 100%;display:flex;gap:6px}
.ht-tab{appearance:none;-webkit-appearance:none;border:0;flex:1;min-width:0;min-height:44px;border-radius:22px;background:#131a1e;color:#f4eee2;font:600 16px/1 var(--face,"Avenir Next",Avenir,"Segoe UI",Roboto,sans-serif);cursor:pointer;touch-action:manipulation;transition:background .2s ease,color .2s ease}
.ht-tab[aria-current=true]{background:#f4eee2;color:#080c0f}
.ht-sheet::-webkit-scrollbar{display:none}.ht-sheet{scrollbar-width:none;flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:0 14px calc(28px + env(safe-area-inset-bottom,0px));scroll-behavior:smooth;outline:none}
.ht-sh{font:600 16px/1 var(--narrow,"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif);letter-spacing:.1em;text-transform:uppercase;color:#c9c8bf;padding:16px 2px 10px}
.ht-sec:first-child .ht-sh{padding-top:4px}
.ht-grid{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}
.ht-big{grid-template-columns:minmax(0,1fr)}
.ht-card{appearance:none;-webkit-appearance:none;border:0;display:flex;flex-direction:column;text-align:left;background:#131a1e;color:inherit;font:inherit;border-radius:14px;overflow:hidden;cursor:pointer;touch-action:manipulation;transition:transform .12s ease}
.ht-card:active{transform:scale(.98)}
.ht-card:focus-visible{outline-offset:2px}
.ht-card canvas,.ht-stage canvas{display:block;width:100%;aspect-ratio:4/3;background:#0e161b}
.ht-cap{display:block;padding:9px 11px 12px}
.ht-t{display:block;font-weight:700;font-size:17px;line-height:1.2}
.ht-l{display:block;font-size:16px;line-height:1.3;color:#dcd9cf;margin-top:3px;font-weight:400}
.ht-big .ht-t{font:italic 600 22px/1.15 var(--serif,"Iowan Old Style",Palatino,Georgia,serif)}
.ht-view{position:absolute;inset:0;background:#080c0f;display:grid;grid-template-rows:auto auto auto minmax(0,1fr);gap:6px;padding:calc(10px + env(safe-area-inset-top,0px)) calc(14px + env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) calc(14px + env(safe-area-inset-left,0px));overflow:hidden}
.ht-vtop{display:flex;align-items:center;justify-content:space-between;gap:10px}
.ht-n{font:600 16px/1 var(--narrow,"Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif);letter-spacing:.08em;color:#c9c8bf;font-variant-numeric:tabular-nums}
.ht-stage{display:grid;place-items:center;min-height:0;touch-action:none;cursor:pointer}
.ht-stage canvas{width:min(100%,(100vh - 330px)*4/3);width:min(100%,(100dvh - 330px)*4/3);max-width:860px;border-radius:16px}
.ht-go{animation:ht-go .22s ease both}
@keyframes ht-go{from{opacity:.2;transform:translateX(var(--ht-d,10px))}to{opacity:1;transform:none}}
.ht-vcap{min-height:0;text-align:center;padding:6px 4px 0;max-width:640px;width:100%;margin:0 auto}
.ht-vt{font:italic 600 27px/1.12 var(--serif,"Iowan Old Style",Palatino,Georgia,serif)}
.ht-vl{font-size:18px;line-height:1.3;margin-top:6px}
.ht-vm{font-size:16px;line-height:1.3;color:#c9c8bf;margin-top:6px}
.ht-vnav{display:flex;justify-content:center;gap:22px;align-self:start;margin-top:14px}
.ht-vnav .ht-btn{width:56px;height:56px}
@media (min-width:600px){.ht-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.ht-big{grid-template-columns:repeat(3,minmax(0,1fr))}.ht-head,.ht-sheet{padding-left:22px;padding-right:22px}}
@media (min-width:600px) and (max-width:999px) and (min-height:561px){.ht-big{grid-template-columns:repeat(6,minmax(0,1fr))}.ht-big .ht-card{grid-column:span 2}.ht-big .ht-card:nth-child(n+4){grid-column:span 3}}
@media (min-width:1000px){.ht-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.ht-big{grid-template-columns:repeat(5,minmax(0,1fr))}.ht-tabs{order:0;flex:0 1 460px}.ht-big .ht-t{font-size:20px}}
@media (orientation:landscape) and (max-height:560px){
.ht-head{flex-wrap:nowrap;padding-top:8px;padding-bottom:8px}.ht-h{flex:0 1 auto;font-size:23px}.ht-tabs{order:0;flex:1 1 auto}
.ht-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.ht-big{grid-template-columns:repeat(5,minmax(0,1fr))}.ht-big .ht-t{font-size:19px}
.ht-view{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) minmax(0,1fr);column-gap:18px}
.ht-vtop{grid-column:1/-1}.ht-stage{grid-row:2/4}.ht-stage canvas{width:min(100%,(100vh - 96px)*4/3);width:min(100%,(100dvh - 96px)*4/3)}
.ht-vcap{text-align:left;align-self:end;padding:0}.ht-vt{font-size:24px}.ht-vl{font-size:17px}.ht-vnav{justify-content:flex-start}.ht-vnav .ht-btn{width:50px;height:50px}}
@media (max-height:600px) and (orientation:portrait){.ht-stage canvas{width:min(100%,(100vh - 300px)*4/3);width:min(100%,(100dvh - 300px)*4/3)}.ht-vt{font-size:23px}.ht-vl{font-size:17px}}
`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class HowTo {
  constructor(root, o = {}) { this.root = root; this.o = o; this.isOpen = false; this._tick = this._tick.bind(this); this._key = this._key.bind(this); }
  get frames() { return SC.map(s => s.id); }
  _txt(s, k) { const v = s[k]; return typeof v === 'function' ? v(this.env.input, this.o.lots) : v || ''; }
  open(page) {
    if (this.isOpen) { if (page != null) this._show(this._idx(page)); return; }
    const o = this.o, mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.env = { input: ['touch', 'mouse', 'keys'].includes(o.input) ? o.input : 'touch', reduced: o.reduced ?? !!(mq && mq.matches), calm: !!o.calm };
    this._prev = document.activeElement; this.isOpen = true; this._cur = -1; this._vis = new Set(); this._last = 0;
    const el = this.el = document.createElement('div'); el.className = 'ht-root' + (this.env.reduced ? ' ht-still' : ''); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'How to play'); el.tabIndex = -1;
    const card = (s, i) => `<button type="button" class="ht-card" data-i="${i}"><canvas width="8" height="6" aria-hidden="true"></canvas><span class="ht-cap"><span class="ht-t">${esc(s.title)}</span><span class="ht-l">${esc(this._txt(s, 'line'))}</span></span></button>`;
    el.innerHTML = `<style>${CSS}</style><div class="ht-main"><div class="ht-head"><h2 class="ht-h">How to play</h2><nav class="ht-tabs" aria-label="Jump to">${SECTIONS.map((n, i) => `<button type="button" class="ht-tab" data-s="${i}">${n}</button>`).join('')}</nav><button type="button" class="ht-btn ht-x" aria-label="Close how to play">${icon('close')}</button></div>`
      + `<div class="ht-sheet" tabindex="-1">${SECTIONS.map((n, k) => `<section class="ht-sec" aria-labelledby="ht-s${k}"><h3 class="ht-sh" id="ht-s${k}">${HEADS[k]}</h3><div class="ht-grid${k ? '' : ' ht-big'}">${SC.map((s, i) => s.sec === k ? card(s, i) : '').join('')}</div></section>`).join('')}</div></div>`
      + `<div class="ht-view" hidden><div class="ht-vtop"><button type="button" class="ht-btn ht-back" aria-label="Back to all frames">${icon('back')}</button><span class="ht-n"></span><button type="button" class="ht-btn ht-x" aria-label="Close how to play">${icon('close')}</button></div>`
      + `<div class="ht-stage"><canvas width="8" height="6" role="img"></canvas></div><div class="ht-vcap" aria-live="polite"><h3 class="ht-vt"></h3><p class="ht-vl"></p><p class="ht-vm"></p></div>`
      + `<div class="ht-vnav"><button type="button" class="ht-btn ht-prev" aria-label="Previous frame">${icon('prev')}</button><button type="button" class="ht-btn ht-next" aria-label="Next frame">${icon('next')}</button></div></div>`;
    this.root.append(el);
    const $ = q => el.querySelector(q); this.main = $('.ht-main'); this.sheet = $('.ht-sheet'); this.view = $('.ht-view'); this.vc = $('.ht-stage canvas'); this.cards = [...el.querySelectorAll('.ht-card')]; this.tabs = [...el.querySelectorAll('.ht-tab')]; this.secs = [...el.querySelectorAll('.ht-sec')];
    this.cards.sort((a, b) => a.dataset.i - b.dataset.i);
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      if (b.classList.contains('ht-x')) this.close(); else if (b.classList.contains('ht-card')) this._show(+b.dataset.i);
      else if (b.classList.contains('ht-tab')) { const s = this.secs[+b.dataset.s]; this.sheet.scrollTo({ top: s.offsetTop - this.sheet.offsetTop, behavior: this.env.reduced ? 'auto' : 'smooth' }); const c = s.querySelector('.ht-card'); if (c) c.focus({ preventScroll: true }); }
      else if (b.classList.contains('ht-back')) this._hide(); else if (b.classList.contains('ht-prev')) this._step(-1); else if (b.classList.contains('ht-next')) this._step(1);
    });
    const st = $('.ht-stage'); let down = null;
    st.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    st.addEventListener('pointerup', e => { if (!down || down.id !== e.pointerId) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null; if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.2) this._step(dx < 0 ? 1 : -1); else if (Math.hypot(dx, dy) < 12) { const r = st.getBoundingClientRect(); this._step(e.clientX < r.left + r.width * .33 ? -1 : 1); } });
    st.addEventListener('pointercancel', () => { down = null; });
    this.sheet.addEventListener('scroll', this._onScroll = () => { const y = this.sheet.scrollTop + this.sheet.clientHeight * .3, end = this.sheet.scrollTop + this.sheet.clientHeight >= this.sheet.scrollHeight - 4; let k = 0; this.secs.forEach((s, i) => { if (s.offsetTop - this.sheet.offsetTop <= y) k = i; }); if (end) k = this.secs.length - 1; this.tabs.forEach((b, i) => b.setAttribute('aria-current', i === k)); }, { passive: true });
    this._onScroll();
    for (const n of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'wheel', 'contextmenu']) el.addEventListener(n, e => e.stopPropagation());
    addEventListener('keydown', this._key, true);
    this._io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) { const i = +e.target.dataset.i; e.isIntersecting ? this._vis.add(i) : this._vis.delete(i); if (e.isIntersecting && this.env.reduced) this._draw(e.target.firstChild, SC[i], SC[i].still); } }, { root: this.sheet, rootMargin: '30px' }) : null;
    this.cards.forEach((c, i) => this._io ? this._io.observe(c) : this._vis.add(i));
    this._ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this._stills()) : null; if (this._ro) this._ro.observe(el);
    onPic = () => { this._picT = this._picT || setTimeout(() => { this._picT = 0; this._stills(); }, 60); };
    this._vis2 = () => { this._last = 0; }; document.addEventListener('visibilitychange', this._vis2);
    for (const s of SC) { try { const c = document.createElement('canvas'); c.width = 8; c.height = 6; s.draw(c.getContext('2d'), s.still, this.env); } catch { /* warms the picture cache */ } }
    if (!this.env.reduced) this._raf = requestAnimationFrame(this._tick);
    if (page != null) this._show(this._idx(page)); else (el.querySelector('.ht-card') || el).focus({ preventScroll: true });
    this._stills();
  }
  close() {
    if (!this.isOpen) return; this.isOpen = false; cancelAnimationFrame(this._raf); clearTimeout(this._picT); this._picT = 0; removeEventListener('keydown', this._key, true); document.removeEventListener('visibilitychange', this._vis2);
    this._io && this._io.disconnect(); this._ro && this._ro.disconnect(); onPic = null; for (const c of this.el.querySelectorAll('canvas')) c.width = c.height = 0;
    this.el.remove(); PICS.clear(); this.el = this.main = this.sheet = this.view = this.vc = this._io = this._ro = null; this.cards = this.tabs = this.secs = []; this._vis.clear();
    const p = this._prev; this._prev = null; if (p && p.isConnected && p.focus) try { p.focus({ preventScroll: true }); } catch { /* gone */ }
    this.o.onClose && this.o.onClose();
  }
  _idx(p) { const i = typeof p === 'number' ? p : SC.findIndex(s => s.id === p); return cl(i < 0 ? 0 : i | 0, 0, SC.length - 1); }
  _draw(c, s, t) {
    if (!c || !c.isConnected) return; const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(c.clientWidth * dpr); if (w < 8) return;
    if (c.width !== w) { c.width = w; c.height = Math.round(w * .75); }
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#19252b'; g.fillRect(0, 0, c.width, c.height); /* whole pixels first: the scene can end a fraction short */ g.setTransform(w / 100, 0, 0, w / 100, 0, 0); g.save(); try { s.draw(g, t, this.env); } catch { /* one bad frame never stops the sheet */ } g.restore();
  }
  _stills() { if (!this.isOpen || !this.env.reduced) return; if (this._cur >= 0) this._draw(this.vc, SC[this._cur], SC[this._cur].still); else for (const i of this._vis) this._draw(this.cards[i].firstChild, SC[i], SC[i].still); }
  _tick(now) {
    if (!this.isOpen) return; this._raf = requestAnimationFrame(this._tick); if (document.hidden) return;
    if (this._cur >= 0) { const s = SC[this._cur]; if (!this._t0) this._t0 = now; this._draw(this.vc, s, ((now - this._t0) / 1000) % s.P); return; }
    if (now - this._last < 30) return; this._last = now; for (const i of this._vis) this._draw(this.cards[i].firstChild, SC[i], (now / 1000) % SC[i].P);
  }
  _show(i, dir = 0) {
    const s = SC[i], first = this._cur < 0; this._cur = i; this._t0 = 0; this.view.hidden = false; this.main.inert = true; this.main.setAttribute('aria-hidden', 'true');
    const line = this._txt(s, 'line'), more = this._txt(s, 'more'), q = c => this.view.querySelector(c);
    q('.ht-vt').textContent = s.title; q('.ht-vl').textContent = line; q('.ht-vm').textContent = more; q('.ht-vm').hidden = !more; q('.ht-n').textContent = `${i + 1} / ${SC.length}`;
    this.vc.setAttribute('aria-label', `Moving picture: ${s.title}`); q('.ht-prev').disabled = i === 0; q('.ht-next').disabled = i === SC.length - 1;
    if (!this.env.reduced && dir) { this.vc.style.setProperty('--ht-d', dir * 12 + 'px'); this.vc.classList.remove('ht-go'); void this.vc.offsetWidth; this.vc.classList.add('ht-go'); }
    if (first || document.activeElement?.disabled || !this.view.contains(document.activeElement)) (i === SC.length - 1 ? q('.ht-prev') : q('.ht-next')).focus({ preventScroll: true });
    const g = this.vc.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.vc.width, this.vc.height); if (this.env.reduced) this._draw(this.vc, s, s.still);
  }
  _step(d) { const i = this._cur + d; if (this._cur < 0 || i < 0 || i >= SC.length) return; this._show(i, d); }
  _hide() { const i = this._cur; if (i < 0) return; this._cur = -1; this.view.hidden = true; this.main.inert = false; this.main.removeAttribute('aria-hidden'); const c = this.cards[i]; if (c) { c.scrollIntoView({ block: 'nearest' }); c.focus({ preventScroll: true }); } this._last = 0; this._stills(); }
  _key(e) {
    if (!this.isOpen) return; e.stopPropagation(); if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, viewing = this._cur >= 0, eat = () => e.preventDefault();
    if (k === 'Escape') { eat(); viewing ? this._hide() : this.close(); return; }
    if (k === 'Tab') { const scope = viewing ? this.view : this.main, f = [...scope.querySelectorAll('button:not(:disabled)')], a = document.activeElement, at = f.indexOf(a); if (!f.length) return; if (at < 0 || (e.shiftKey && at === 0) || (!e.shiftKey && at === f.length - 1)) { eat(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; }
    if (viewing) { if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') { eat(); this._step(1); } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { eat(); this._step(-1); } else if (k === 'Home') { eat(); this._show(0, -1); } else if (k === 'End') { eat(); this._show(SC.length - 1, 1); } return; }
    const a = document.activeElement, i = this.cards.indexOf(a); if (i < 0) { if (k.startsWith('Arrow') && !(a && a.classList.contains('ht-tab'))) { eat(); this.cards[0].focus(); } else if (a && a.classList.contains('ht-tab') && (k === 'ArrowRight' || k === 'ArrowLeft')) { eat(); const t = this.tabs[cl(this.tabs.indexOf(a) + (k === 'ArrowRight' ? 1 : -1), 0, this.tabs.length - 1)]; t.focus(); } return; }
    let j = -1; if (k === 'ArrowRight') j = i + 1; else if (k === 'ArrowLeft') j = i - 1; else if (k === 'Home') j = 0; else if (k === 'End') j = this.cards.length - 1;
    else if (k === 'ArrowDown' || k === 'ArrowUp') { const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, down = k === 'ArrowDown'; let best = 1e9; this.cards.forEach((c, n) => { const q = c.getBoundingClientRect(), dy = down ? q.top - r.top : r.top - q.top; if (dy < 4) return; const sc = dy * 3 + Math.abs(q.left + q.width / 2 - cx); if (sc < best) { best = sc; j = n; } }); }
    else return;
    eat(); if (j >= 0 && j < this.cards.length) { this.cards[j].focus({ preventScroll: true }); this.cards[j].scrollIntoView({ block: 'nearest' }); }
  }
}
