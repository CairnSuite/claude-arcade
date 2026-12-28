// A single-stroke alphabet drawn for this game. Units: baseline 0, x-height -10, cap -15, y grows down.
// Commands: M x y, L x y, Q, C, and E cx cy rx ry a0 a1 (ellipse arc in degrees, y down).
const G = {
  a: [11, 'E 5 -5 4.8 5 0 -360|M 9.8 -10 L 9.8 -1.8 Q 9.9 0 11.4 -.1'],
  b: [10, 'M .2 -15.5 L .2 -.2|E 5 -5 4.8 5 180 540'],
  c: [8.6, 'E 5 -5 4.8 5 -48 -312'],
  d: [10, 'E 5 -5 4.8 5 0 -360|M 9.8 -15.5 L 9.8 -.2'],
  e: [9.8, 'M .4 -4.9 L 9.6 -4.9 E 5 -5 4.7 5 0 -308'],
  f: [6.4, 'M 7.2 -14.6 C 4.6 -16.4 2.8 -14.6 2.8 -11.8 L 2.8 0|M 0 -9.6 L 6.2 -9.6'],
  g: [10, 'E 5 -5 4.8 5 0 -360|M 9.8 -10 L 9.8 .8 C 9.8 6.4 2.8 6.6 .8 3.8'],
  h: [9.2, 'M .2 -15.5 L .2 0|M .2 -5 E 4.6 -5.6 4.4 4.4 180 360 L 9 0'],
  i: [.4, 'M .2 -10 L .2 0|M .2 -14.4 L .2 -14.3'],
  j: [2.4, 'M 2.2 -10 L 2.2 1.8 C 2.2 5 .2 5.6 -1.6 5|M 2.2 -14.4 L 2.2 -14.3'],
  k: [8.4, 'M .2 -15.5 L .2 0|M 7.6 -10 L .8 -4.2|M 3.2 -5.9 L 8.2 0'],
  l: [2.4, 'M .2 -15.5 L .2 -2.6 Q .3 -.1 2.6 -.1'],
  m: [14.4, 'M .2 -10 L .2 0|M .2 -5 E 3.7 -6.4 3.5 3.6 180 360 L 7.2 0|M 7.2 -5 E 10.7 -6.4 3.5 3.6 180 360 L 14.2 0'],
  n: [9.2, 'M .2 -10 L .2 0|M .2 -5 E 4.6 -5.6 4.4 4.4 180 360 L 9 0'],
  o: [10, 'E 5 -5 4.8 5 -90 -450'],
  p: [10, 'M .2 -10 L .2 5.6|E 5 -5 4.8 5 180 540'],
  q: [10, 'E 5 -5 4.8 5 0 -360|M 9.8 -10 L 9.8 5.6'],
  r: [6.4, 'M .2 -10 L .2 0|M .2 -4.6 E 4.8 -5.2 4.6 4.8 180 296'],
  s: [8, 'M 7.4 -8.2 C 6 -10.8 .8 -10.8 .7 -7.4 C .7 -4.2 7.8 -5.8 7.7 -2.5 C 7.6 .9 1.6 .7 .3 -1.8'],
  t: [6.4, 'M 2.8 -14.4 L 2.8 -3 C 2.8 -.4 4.6 .2 6.4 -.5|M 0 -9.8 L 6.2 -9.8'],
  u: [9.2, 'M .2 -10 L .2 -4.4 E 4.6 -4.4 4.4 4.4 180 0 L 9 -10|M 9 -10 L 9 0'],
  v: [8.8, 'M .2 -10 L 4.4 -.2 L 8.6 -10'],
  w: [13.4, 'M .2 -10 L 3.5 -.3 L 6.7 -8.8 L 9.9 -.3 L 13.2 -10'],
  x: [8.2, 'M .4 -10 L 7.8 0|M 7.8 -10 L .4 0'],
  y: [9, 'M .2 -10 L 4.6 -.6|M 8.8 -10 L 4 2.4 C 3 5 1.6 5.4 -.2 5'],
  z: [7.8, 'M .4 -9.8 L 7.4 -9.8 L .4 -.2 L 7.6 -.2'],
  A: [12, 'M 0 0 L 5.9 -15 L 11.8 0|M 2.2 -5 L 9.6 -5'],
  B: [10, 'M .2 -15 L .2 0|M .2 -15 L 4.6 -15 E 4.6 -11.6 4 3.5 -90 90 L .2 -8.1|M 4.6 -8.1 L 5 -8.1 E 5 -4 4.8 4.1 -90 90 L .2 .1'],
  C: [11.8, 'E 7.2 -7.5 7 7.5 -50 -310'],
  D: [12, 'M .2 -15 L .2 0 L 4.4 0 E 4.4 -7.5 7.4 7.5 90 -90 L .2 -15'],
  E: [8.6, 'M 8.4 -15 L .2 -15 L .2 0 L 8.6 0|M .2 -7.7 L 7.2 -7.7'],
  F: [8, 'M 8.2 -15 L .2 -15 L .2 0|M .2 -7.5 L 7 -7.5'],
  G: [12.6, 'E 7.2 -7.5 7 7.5 -48 -360 L 8 -7.3'],
  H: [11, 'M .2 -15 L .2 0|M 10.8 -15 L 10.8 0|M .2 -7.7 L 10.8 -7.7'],
  I: [.4, 'M .2 -15 L .2 0'],
  J: [7.6, 'M 7.4 -15 L 7.4 -4 C 7.4 1.4 1 1.4 .2 -2.8'],
  K: [10, 'M .2 -15 L .2 0|M 9 -15 L .6 -6.4|M 3.4 -9.2 L 9.8 0'],
  L: [8, 'M .2 -15 L .2 0 L 8 0'],
  M: [14, 'M .2 0 L .8 -15 L 7 -4.4 L 13.2 -15 L 13.8 0'],
  N: [11, 'M .2 0 L .2 -15 L 10.8 0 L 10.8 -15'],
  O: [14.4, 'E 7.2 -7.5 7 7.5 -90 -450'],
  P: [10, 'M .2 0 L .2 -15 L 5 -15 E 5 -10.7 4.8 4.3 -90 90 L .2 -6.4'],
  Q: [14.4, 'E 7.2 -7.5 7 7.5 -90 -450|M 9 -4 L 14 .8'],
  R: [10.4, 'M .2 0 L .2 -15 L 5 -15 E 5 -10.9 4.7 4.1 -90 90 L .2 -6.8|M 4.8 -6.8 L 10 0'],
  S: [10.4, 'M 9.6 -12.4 C 7.8 -16.4 .6 -16 .6 -11.4 C .6 -6.4 10.2 -9 10.1 -4 C 10 1.4 1.8 1.2 .2 -2.8'],
  T: [11, 'M 0 -15 L 11 -15|M 5.5 -15 L 5.5 0'],
  U: [11, 'M .2 -15 L .2 -5.4 E 5.5 -5.3 5.3 5.4 180 0 L 10.8 -15'],
  V: [11.4, 'M .2 -15 L 5.7 -.2 L 11.2 -15'],
  W: [16.6, 'M .2 -15 L 4.2 -.3 L 8.3 -12.6 L 12.4 -.3 L 16.4 -15'],
  X: [10.6, 'M .3 -15 L 10.3 0|M 10.3 -15 L .3 0'],
  Y: [10.8, 'M .2 -15 L 5.4 -7 L 10.6 -15|M 5.4 -7 L 5.4 0'],
  Z: [10, 'M .3 -14.9 L 9.6 -14.9 L .3 -.1 L 10 -.1'],
  0: [10.6, 'E 5.3 -7.5 5.1 7.5 -90 -450'],
  1: [5, 'M .4 -11.8 L 4.2 -15 L 4.2 0'],
  2: [9.6, 'M .6 -11.2 C 1 -16.4 9 -16.2 8.9 -10.8 C 8.8 -7 3.4 -4.4 .4 -.1 L 9.4 -.1'],
  3: [9.6, 'M .8 -12.6 C 2.4 -16.2 8.8 -15.8 8.7 -11.4 C 8.6 -8.6 6.4 -8 4 -8 C 6.6 -8 9.4 -7 9.3 -3.9 C 9.2 1 1.8 1.2 .3 -2.6'],
  4: [10.4, 'M 7.4 0 L 7.4 -15 L .3 -4.4 L 10.4 -4.4'],
  5: [9.6, 'M 8.6 -15 L 2 -15 L 1.2 -8.4 C 3.6 -10.6 9.4 -10 9.3 -4.8 C 9.2 .8 2 1.2 .3 -2.4'],
  6: [10, 'M 8 -14.6 C 4 -13.4 .4 -9.6 .4 -5 E 5.2 -4.8 4.8 4.8 180 -180'],
  7: [9, 'M .3 -14.9 L 8.8 -14.9 L 3.2 0'],
  8: [9.8, 'E 4.9 -11.3 3.9 3.7 90 -270|E 4.9 -3.9 4.7 4 -90 270'],
  9: [10, 'E 4.8 -10.2 4.6 4.8 0 -360 C 9.4 -4.4 6 -1.4 2.2 -.2'],
  '×': [7, 'M .4 -8.4 L 6.6 -2|M 6.6 -8.4 L .4 -2'], '+': [8, 'M 4 -9 L 4 -1.4|M .2 -5.2 L 7.8 -5.2'],
  '-': [6, 'M .4 -5.4 L 5.6 -5.4'], '!': [.6, 'M .3 -15 L .3 -4.6|M .3 -.2 L .3 -.1'], '.': [.6, 'M .3 -.2 L .3 -.1'],
  "'": [.6, 'M .4 -15 L .2 -11.8'], '’': [.6, 'M .4 -15 L .2 -11.8'], ',': [1, 'M .7 -.2 L 0 2.6'],
  '?': [8.4, 'M .4 -11.8 C 1 -16 8 -16 8 -11.4 C 8 -8 4.2 -8.4 4.2 -4.6|M 4.2 -.2 L 4.2 -.1'],
  '%': [12, 'E 2.6 -12 2.4 2.8 0 360|E 9.4 -3 2.4 2.8 0 360|M 9.8 -15 L 2.2 0'], '/': [6, 'M 6 -16 L 0 1'],
};
const sampled = new Map();

// Turn a path string into evenly walkable polylines: [[x,y,x,y,...], ...]
export function samplePath(str, step = .55) {
  const out = [];
  for (const part of str.split('|')) {
    const tk = part.trim().split(/[\s,]+/); const p = []; let i = 0, cmd = '', x = 0, y = 0;
    const n = () => parseFloat(tk[i++]);
    const push = (a, b) => { const l = p.length; if (l && Math.abs(p[l - 2] - a) + Math.abs(p[l - 1] - b) < 1e-4) return; p.push(a, b); x = a; y = b; };
    const line = (a, b) => { const x0 = x, y0 = y, k = Math.max(1, Math.ceil(Math.hypot(a - x0, b - y0) / step)); for (let j = 1; j <= k; j++) push(x0 + (a - x0) * j / k, y0 + (b - y0) * j / k); };
    while (i < tk.length) {
      if (/[A-Z]/i.test(tk[i])) cmd = tk[i++];
      if (cmd === 'M') { push(n(), n()); cmd = 'L'; }
      else if (cmd === 'L') line(n(), n());
      else if (cmd === 'Q' || cmd === 'C') {
        const x0 = x, y0 = y; let x1 = n(), y1 = n(), x2 = n(), y2 = n(), x3 = x2, y3 = y2;
        if (cmd === 'C') { x3 = n(); y3 = n(); } else { x2 = x1 + (x3 - x1) / 3; y2 = y1 + (y3 - y1) / 3; x1 = x0 + (x1 - x0) * 2 / 3; y1 = y0 + (y1 - y0) * 2 / 3; }
        const len = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2), k = Math.max(4, Math.ceil(len / step));
        for (let j = 1; j <= k; j++) { const t = j / k, u = 1 - t; push(u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3); }
      } else if (cmd === 'E') {
        const cx = n(), cy = n(), rx = n(), ry = n(), a0 = n() * Math.PI / 180, a1 = n() * Math.PI / 180;
        const k = Math.max(6, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) / step));
        for (let j = 0; j <= k; j++) { const a = a0 + (a1 - a0) * j / k; push(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); }
      } else break;
    }
    if (p.length) out.push(p);
  }
  return out;
}
const glyph = (ch) => { let g = sampled.get(ch); if (!g) { const d = G[ch] || G[ch.toLowerCase()] || G['-']; g = { w: d[0], lines: samplePath(d[1]) }; sampled.set(ch, g); } return g; };

// size = cap height in px. Returns polylines in px with the baseline at y = 0.
// Names can be typed in any language: whatever this alphabet cannot sew is set in the rounded system face.
export const canSew = (str) => { for (const c of str) if (c !== ' ' && !G[c]) return false; return true; };
export const inkFont = (size) => `700 ${(size * 1.38).toFixed(1)}px ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui, sans-serif`;
let ruler = null;
export function layout(str, size, gap = 4.6) {
  if (!canSew(str)) { ruler ||= document.createElement('canvas').getContext('2d'); ruler.font = inkFont(size); return { lines: [], width: ruler.measureText(str).width, ink: true }; }
  const k = size / 15, lines = []; let x = 0;
  for (const ch of str) {
    if (ch === ' ') { x += 7.2; continue; }
    const g = glyph(ch);
    for (const l of g.lines) { const q = new Array(l.length); for (let i = 0; i < l.length; i += 2) { q[i] = (l[i] + x) * k; q[i + 1] = l[i + 1] * k; } lines.push(q); }
    x += g.w + gap;
  }
  return { lines, width: Math.max(0, x - gap) * k };
}
