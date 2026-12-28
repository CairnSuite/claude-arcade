// Printed matter: postage, postmarks, rubber stamps and the saved postcard.
// Each piece is drawn once on a small canvas and reused on screen and in the saved picture.
import { ICON, SCENES } from './art.js';
import { penDraw } from './pen.js';

export const PAPER = '#f5f0e3', INK = '#1b2150';
const FONT = 'Overpass, sans-serif', S = 2;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const memo = new Map();
const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
// An on-screen copy of a cached drawing.
export const print = (src, cls) => { const c = cv(src.width, src.height); c.className = cls; c.getContext('2d').drawImage(src, 0, 0); return c; };

// Speckled wear for rubber ink: soft blotches plus fine grain, cut out of the print.
const wear = () => once('wear', () => {
  const n = 256, c = cv(n, n), g = c.getContext('2d'), im = g.createImageData(n, n);
  let s = 9; const rnd = () => ((s = s * 16807 % 2147483647) / 2147483647);
  const G = 24, grid = Array.from({ length: G * G }, rnd), at = (x, y) => grid[(y % G) * G + x % G];
  const soft = (x, y) => { const i = x | 0, j = y | 0, u = x - i, v = y - j; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = soft(x * G / n, y * G / n) * .7 + soft(x * G / n * 2.9 + 5, y * G / n * 2.9) * .3, k = rnd();
    im.data[(y * n + x) * 4 + 3] = 255 * Math.min(1, Math.max(0, (v - .6) * 2.6) + (k > .93 ? .55 : k * .16));
  }
  g.putImageData(im, 0, 0); return c;
});
const age = (g, c, seed) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.createPattern(wear(), 'repeat'); g.translate(-seed * 37 % 200, -seed * 61 % 200); g.fillRect(0, 0, c.width + 400, c.height + 400); g.restore(); };

function arcText(g, text, r, mid, size, flip = false, space = 1.6) {
  g.font = `800 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = [...text].map(c => g.measureText(c).width + space), total = w.reduce((a, b) => a + b, 0);
  let a = mid - (flip ? -1 : 1) * total / r / 2;
  [...text].forEach((c, i) => {
    const h = w[i] / r / 2 * (flip ? -1 : 1); a += h;
    g.save(); g.rotate(a); g.translate(0, flip ? r : -r); g.fillText(c, 0, 0); g.restore(); a += h;
  });
}

// Icon paths carry .l (stroke) or .f (fill); replay them on a canvas.
function drawIcon(g, name, x, y, size, width = 2.4) {
  g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24);
  g.lineWidth = width; g.lineCap = g.lineJoin = 'round';
  for (const [, k, d] of ICON[name].matchAll(/class="([lf])" d="([^"]+)"/g)) k === 'l' ? g.stroke(new Path2D(d)) : g.fill(new Path2D(d));
  g.restore();
}

export const postage = i => once('p' + i, () => {
  const w = 100, h = 116, c = cv(w * S, h * S), g = c.getContext('2d'), sc = SCENES[i] || SCENES[8]; g.scale(S, S);
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out';
  const hole = (x, y) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); };
  for (let k = 0; k <= 10; k++) { hole(k * w / 10, 0); hole(k * w / 10, h); }
  for (let k = 0; k <= 12; k++) { hole(0, k * h / 12); hole(w, k * h / 12); }
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = sc.ink; g.fillRect(8, 8, w - 16, h - 16);
  g.save(); g.beginPath(); g.rect(8, 8, w - 16, h - 16); g.clip();
  const [x, y, zw] = sc.zoom, k = (w - 16) / zw; g.translate(8 - x * k, 14 - y * k); g.scale(k, k);
  g.strokeStyle = '#fff4dc'; g.lineWidth = 1.25; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(sc.d)); g.restore();
  g.fillStyle = sc.ink; g.fillRect(8, h - 30, w - 16, 22);
  g.fillStyle = '#fff4dc'; g.textBaseline = 'alphabetic'; g.font = `900 21px ${FONT}`;
  if (i < 8) g.fillText(i + 1, 13, h - 12); else drawIcon(g, i === 8 ? 'nights' : 'sled', 21, h - 19, 16);
  g.font = `800 8px ${FONT}`; g.textAlign = 'right'; g.fillText('NIGHT PLOW', w - 13, h - 13);
  return c;
});

export const postmark = (name, date) => once('m' + name + date, () => {
  const c = cv(230 * S, 120 * S), g = c.getContext('2d'); g.scale(S, S);
  g.strokeStyle = g.fillStyle = INK; g.lineWidth = 2.2; g.lineCap = 'round';
  g.beginPath();
  for (let k = 0; k < 5; k++) for (let x = 0; x <= 122; x += 3) g[x ? 'lineTo' : 'moveTo'](106 + x, 33 + k * 13 + Math.sin(x / 9.5 + .4) * 4);
  g.stroke();
  g.translate(58, 60); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  for (const [r, w] of [[52, 2.4], [32, 1.4]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  const up = name.toUpperCase();
  arcText(g, up, 41.5, 0, up.length > 14 ? 10.5 : 12.5); arcText(g, 'BY MORNING', 41.5, 0, 9, true);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const [a, b] = (date || 'DEC 24').toUpperCase().split(' ');
  g.font = `800 13px ${FONT}`; g.fillText(a, 0, -10); g.font = `900 23px ${FONT}`; g.fillText(b, 0, 9);
  age(g, c, name.length);
  return c;
});

const RUBBER = { streets: ['#1f4fa3', 'STREETS', 'road'], hill: ['#c23a22', 'HILL', 'hill'], items: ['#1d7a4f', 'FOUND', 'mitten'] };
export const RUBBER_TILT = { streets: -9, hill: 6, items: -4 };
export const rubber = kind => once('r' + kind, () => {
  const [ink, word, icon] = RUBBER[kind], c = cv(140 * S, 140 * S), g = c.getContext('2d');
  g.scale(S, S); g.translate(70, 70); g.strokeStyle = g.fillStyle = ink; g.lineJoin = 'round';
  if (kind === 'streets') {
    for (const [r, w] of [[64, 6], [42, 2.5]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    arcText(g, word, 52.5, 0, 15, false, 3); arcText(g, 'ALL OPEN', 52.5, 0, 12, true, 2.5); drawIcon(g, icon, 0, 0, 54, 3);
  } else if (kind === 'hill') {
    g.lineWidth = 6; g.beginPath(); for (let k = 0; k < 8; k++) g.lineTo(Math.cos(k * Math.PI / 4 + Math.PI / 8) * 68, Math.sin(k * Math.PI / 4 + Math.PI / 8) * 68); g.closePath(); g.stroke();
    drawIcon(g, icon, 0, -14, 72, 2.6); g.font = `900 27px ${FONT}`; g.textAlign = 'center'; g.fillText(word, 0, 47);
  } else {
    g.lineWidth = 6; g.beginPath(); g.roundRect(-60, -64, 120, 128, 20); g.stroke();
    drawIcon(g, icon, 0, -16, 74, 2.6); g.font = `900 25px ${FONT}`; g.textAlign = 'center'; g.fillText(word, 0, 49);
  }
  age(g, c, word.length * 5);
  return c;
});

const image = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

// The finished postcard as a canvas, matching the one on screen.
export async function composeCard({ index, name, image: src, line, stamps, date }) {
  await document.fonts?.load(`900 20px Overpass`).catch(() => {});
  const W = 1500, pad = 48, pw = W - pad * 2, ph = pw * 2 / 3, H = Math.round(pad + ph + 262), c = cv(W, H), g = c.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const im = src && await image(src);
  if (im) { const k = Math.max(pw / im.width, ph / im.height), w = pw / k, h = ph / k; g.drawImage(im, (im.width - w) / 2, (im.height - h) / 2, w, h, pad, pad, pw, ph); }
  const place = (d, x, y, w, deg, alpha = 1) => { g.save(); g.globalAlpha = alpha; g.translate(x + w / 2, y + w * d.height / d.width / 2); g.rotate(deg * Math.PI / 180); g.drawImage(d, -w / 2, -w * d.height / d.width / 2, w, w * d.height / d.width); g.restore(); };
  g.shadowColor = 'rgba(20,20,50,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3; place(postage(index), W - pad - 232, pad + 24, 200, 2); g.shadowColor = 'transparent';
  place(postmark(name, date), W - pad - 470, pad + 62, 400, -7, .85);
  g.fillStyle = INK; g.font = `900 40px ${FONT}`; g.fillText(name.toUpperCase(), pad + 6, H - 46);
  g.strokeStyle = '#2a3a8c'; if (line) penDraw(g, line, pad, pad + ph + 26, 2.72, 330);
  ['streets', 'hill', 'items'].forEach((k, i) => stamps?.[k] && place(rubber(k), W - pad - 3 * 172 + i * 172 + 4, pad + ph + 42, 164, RUBBER_TILT[k], .94));
  return c;
}
