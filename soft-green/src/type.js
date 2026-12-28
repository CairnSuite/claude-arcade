// "nap": the Soft Green typeface. One thread, lowercase, drawn as centre lines and stroked with a round cap.
// Skeleton units, y up: baseline 0, x-height 66, numerals 88, ascender 100, descender -31. Rounds overshoot by about 1.
// `size` is the inked height from baseline to ascender in px (cap size), so size 13 really is 13px tall.
// Path language: M L C Z as in SVG, plus  E cx cy rx ry a0 a1  (a slightly squared ellipse arc, degrees, anticlockwise if a1 > a0)
// and  D x y  (a dot, a touch heavier than the thread).

const SQ = 0.585;                                                   // 0.552 is a true circle; a little more gives the tufted, cushiony bowl
const BOWL = 'E 26 33 26 34.2';
const TAIL = (x) => `M${x} 66 L${x} 13 C${x} 4 ${x + 4.5} -0.8 ${x + 12} 1.6`;   // the loose thread end on a d u
const HOOK = (x) => `M${x} 66 L${x} -5 C${x} -23 ${x - 10} -31.5 ${x - 25} -31.5 C${x - 35} -31.5 ${x - 43} -28 ${x - 48} -22`;
const ARCH = (x, w) => `M${x} 34 C${x} 55 ${x + w * 0.21} 67.2 ${x + w * 0.53} 67.2 C${x + w * 0.85} 67.2 ${x + w} 56 ${x + w} 41 L${x + w} 0`;

// glyph: [path, x of the leftmost line, x of the rightmost line, left side, right side]   sides: s straight, r round, d diagonal, o open, t tail
const G = {
  a: [`${BOWL} 0 360 Z ${TAIL(52)}`, 0, 63, 'r', 't'],
  b: [`M0 100 L0 33 ${BOWL} 180 540`, 0, 52, 's', 'r'],
  c: [`${BOWL} 47 314`, 0, 46, 'r', 'o'],
  d: [`${BOWL} 0 360 Z M52 100 L52 13 C52 4 56 -0.6 62.5 1`, 0, 62, 'r', 't'],
  e: [`M0.4 28.4 L51.4 39.6 ${BOWL} 11 318`, 0, 51, 'r', 'o'],
  f: ['M37 96.5 C31 101.5 14 102.5 14 81 L14 0 M0 63 L32 63', 0, 35, 'o', 'f'],
  g: [`${BOWL} 0 360 Z ${HOOK(52)}`, 0, 52, 'r', 's'],
  h: [`M0 100 L0 0 ${ARCH(0, 47)}`, 0, 47, 's', 's'],
  i: ['M0 66 L0 0 D0 91', 0, 0, 's', 's'],
  j: ['M0 66 L0 -13 C0 -26 -7 -32 -18 -29.5 D0 91', -8, 0, 'o', 's'],
  k: ['M0 100 L0 0 M42 66 C38 48 22 35.5 0 32.5 M15 36.4 C31 35 41 20 45 0', 0, 44, 's', 'd'],
  l: ['M0 100 L0 15 C0 4 5 -0.8 14 1', 0, 13, 's', 't'],
  m: [`M0 66 L0 0 ${ARCH(0, 39)} ${ARCH(39, 39)}`, 0, 78, 's', 's'],
  n: [`M0 66 L0 0 ${ARCH(0, 47)}`, 0, 47, 's', 's'],
  o: [`${BOWL} 90 450 Z`, 0, 52, 'r', 'r'],
  p: [`M0 66 L0 -31 M0 33 ${BOWL} 180 540`, 0, 52, 's', 'r'],
  q: [`${BOWL} 0 360 Z M52 66 L52 -20 C52 -28 56 -32 63 -30.5`, 0, 58, 'r', 's'],
  r: ['M0 66 L0 0 M0 32 C0 54 10 67.2 24 67.2 C28.5 67.2 32 66 35 63.4', 0, 34, 's', 'f'],
  s: ['M42 55.5 C38.5 63 31.5 67.2 22.5 67.2 C10.5 67.2 3 60.5 3 50.8 C3 39 14 36.6 23 34 C33.5 31 44.5 28.5 44.5 17 C44.5 6 35 -1.2 23 -1.2 C12 -1.2 4 3.6 0 12', 0, 44, 'r', 'r'],
  t: ['M12 88 L12 18 C12 3 20 -3 33.5 1.6 M-2 63 L30 63', 0, 32, 'o', 't'],
  u: [`M0 66 L0 26 C0 9 8.5 -1.2 22.5 -1.2 C37 -1.2 47 10 47 27 ${TAIL(47)}`, 0, 58, 's', 't'],
  v: ['M0 66 L19.5 5.5 C21.6 -1 26.4 -1 28.5 5.5 L48 66', 0, 48, 'd', 'd'],
  w: ['M0 66 L15.5 5.5 C17.2 -1 22.4 -1 24.2 5.5 L35 43 C36.4 47.5 41.6 47.5 43 43 L53.8 5.5 C55.6 -1 60.8 -1 62.5 5.5 L78 66', 0, 78, 'd', 'd'],
  x: ['M2 66 C12 60 34 7 44 0 M43 66 C33 59 12 6 1 0', 1, 44, 'd', 'd'],
  y: [`M0 66 L0 29 C0 12 8.5 1.8 22.5 1.8 C37 1.8 47 12 47 29 ${HOOK(47)}`, 0, 47, 's', 's'],
  z: ['M2.5 66 L37 66 C41.5 66 42.5 63 40 59.5 L3.5 6.5 C1 3 2 0 6.5 0 L43 0', 1, 43, 'd', 'd'],
  0: ['E 26 44 26 45.2 90 450 Z', 0, 52, 'r', 'r'],
  1: ['M0 69 C9 73 16 79.5 19 88 L19 0', 2, 19, 'o', 's'],
  2: ['M3 67 C4 81 13 89.2 26 89.2 C39.5 89.2 48 80.5 48 67.5 C48 47 25 30 5.5 6.8 C2.5 3 3.4 0 8 0 L50 0', 2, 49, 'r', 'd'],
  3: ['M4 77 C8.5 85 16 89.2 25 89.2 C37 89.2 45.5 81.5 45.5 70 C45.5 57.5 36.5 49 21 48.6 C38 48.6 49.5 40 49.5 24.5 C49.5 9 38.5 -1.2 24 -1.2 C12.5 -1.2 4 4 0 13.5', 0, 49, 'o', 'r'],
  4: ['M28 88 C23.5 67 15.5 47 4 31.5 C1.4 28 2.6 25 7 25 L54 25 M38 51 L38 0', 2, 53, 'd', 'o'],
  5: ['M45 88 L14 88 C11 88 9.6 86.6 9.3 83.6 L6 49.5 C11.5 54.6 18.5 57.2 26 57.2 C40.5 57.2 50.5 45.6 50.5 28.4 C50.5 10.5 39.5 -1.2 24.5 -1.2 C13 -1.2 4.6 3.8 0 12.6', 0, 50, 'o', 'r'],
  6: ['M41 88 C17 79 0 57 0 28 E 26 27.6 26 28.8 180 540', 0, 52, 'r', 'r'],
  7: ['M2 88 L42 88 C47 88 48.6 85 46.2 81 C31 56 21.5 30 19 0', 2, 47, 'o', 'd'],
  8: ['M25 48 C12.5 51.8 5 58.6 5 69 C5 81 13 89.2 25 89.2 C37 89.2 45 81 45 69 C45 58.6 37.5 51.8 25 48 C10 43.4 0 35.6 0 23 C0 8.4 10 -1.2 25 -1.2 C40 -1.2 50 8.4 50 23 C50 35.6 40 43.4 25 48 Z', 0, 50, 'r', 'r'],
  9: ['M11 0 C35 9 52 31 52 60 E 26 60.4 26 28.8 0 360', 0, 52, 'r', 'r'],
  '.': ['D0 1.6', 0, 0, 'p', 'p'],
  ',': ['M2 3 C3 -6 0 -13 -5 -17', 0, 2, 'p', 'p'],
  '!': ['M0 98 L0 31 D0 1.6', 0, 0, 's', 's'],
  '?': ['M1 81 C4 93 12 99.2 23 99.2 C35.5 99.2 44 91 44 79 C44 60 22 58.5 22 33 D22 1.6', 1, 44, 'o', 'o'],
  "'": ['M1 100 C1 92 0 86 -2 80', -1, 1, 'p', 'p'],
  '-': ['M0 33 L25 33', 0, 25, 'o', 'o'],
  '+': ['M0 38 L42 38 M21 59 L21 17', 0, 42, 'o', 'o'],
  '/': ['M0 -9 L36 100', 2, 34, 'd', 'd'],
  ':': ['D0 1.6 D0 52', 0, 0, 'p', 'p'],
  '&': ['M54 0 C36 20 22 42 13.5 58 C3 78 12 89.2 24 89.2 C35.5 89.2 41.5 80 38 69.5 C33 54.5 0 49 0 21.5 C0 7.5 9.5 -1.2 22 -1.2 C39 -1.2 50.5 14 53 37', 0, 53, 'r', 'd'],
};
const SIDE = { s: 12.5, r: 8, d: 4, o: 6, t: 4, f: 1.5, p: 9 };          // air outside the ink on each kind of side
const SPACE = 33;

// kerning by shape class, then by exact pair
const LEFTK = { r: 'r', f: 'f', t: 't', l: 't', v: 'v', w: 'v', y: 'y', k: 'k', x: 'k', z: 'k', c: 'c', e: 'c', o: 'o', b: 'o', p: 'o', a: 't', d: 't', u: 't', 7: '7' };
const RIGHTK = { a: 'o', c: 'o', d: 'o', e: 'o', g: 'o', o: 'o', q: 'o', s: 's', v: 'v', w: 'v', y: 'y', x: 'v', t: 't', f: 't', j: 'j', '.': '.', ',': '.' };
const KERN = {
  'r.': -13, 'ro': -3.5, 'rs': -1.5, 'rv': 4, 'rt': 4, 'ry': 3, 'f.': -9, 'fo': -5, 'fs': -4, 'ft': 1.5, 'fv': 1, 'to': -2.5, 'tv': -1, 'tt': 1.5, 'ty': 1,
  'v.': -12, 'vo': -3.5, 'vs': -2.5, 'vv': 3, 'ko': -5, 'ks': -2.5, 'kt': -1, 'co': -1.5, 'cv': -1, 'ct': -1, 'ov': -2.5, 'oo': 0.6, 'ot': -1.5, 'o.': -3, 't.': -2, '7.': -14, 'yj': 6, 'tj': 4,
};
const PAIR = { 'rr': 1, 'ff': -1, 'ft': -13, 'll': 1.5, '74': -9, '11': 4, '1.': -2, "'s": -3, "n't": 0, "t'": -2, 'gy': 2, 'gj': 6, 'ra': -3.5, 'la': -1, 'qu': -4, '/2': -4, ' t': -3, ' j': 4 };

const lerp = (a, b, t) => a + (b - a) * t, clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const quad = [[1, 0, 1, SQ, SQ, 1, 0, 1], [0, 1, -SQ, 1, -1, SQ, -1, 0], [-1, 0, -1, -SQ, -SQ, -1, 0, -1], [0, -1, SQ, -1, 1, -SQ, 1, 0]];
function cutBezier(b, t0, t1) {                                       // the part of a cubic between two parameters
  const at = (u, v, w, k) => {
    const a = lerp(b[k], b[2 + k], u), c = lerp(b[2 + k], b[4 + k], u), d = lerp(b[4 + k], b[6 + k], u); return lerp(lerp(a, c, v), lerp(c, d, v), w); };
  const o = []; for (const [u, v, w] of [[t0, t0, t0], [t0, t0, t1], [t0, t1, t1], [t1, t1, t1]]) o.push(at(u, v, w, 0), at(u, v, w, 1)); return o;
}
function arc(cx, cy, rx, ry, a0, a1) {                                // squared ellipse arc as cubics, always anticlockwise
  const out = [];
  const tFor = (b, ang) => { let lo = 0, hi = 1; const base = Math.atan2(b[1], b[0]); for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, p = cutBezier(b, m, m); let d = Math.atan2(p[1], p[0]) - base; if (d < -1e-6) d += Math.PI * 2; if (d < ang) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (let q = Math.floor(a0 / 90); q * 90 < a1 - 1e-6; q++) {
    const s = Math.max(a0, q * 90) - q * 90, e = Math.min(a1, q * 90 + 90) - q * 90, b = quad[((q % 4) + 4) % 4];
    const c = cutBezier(b, s < 1e-6 ? 0 : tFor(b, s * Math.PI / 180), e > 90 - 1e-6 ? 1 : tFor(b, e * Math.PI / 180));
    out.push(c.map((v, i) => (i % 2 ? cy + v * ry : cx + v * rx)));
  }
  return out;
}
const cache = {};
function parse(ch) {                                                  // glyph to a flat list of absolute M L C Z D commands
  if (cache[ch]) return cache[ch];
  const out = [], tok = G[ch][0].match(/[MLCZED]|-?[\d.]+/g); let i = 0, pen = null; const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    const c = tok[i++];
    if (c === 'Z') { out.push(['Z']); pen = null; } else if (c === 'E') {
      const segs = arc(num(), num(), num(), num(), num(), num());
      if (!pen) out.push(['M', segs[0][0], segs[0][1]]); else if (Math.hypot(pen[0] - segs[0][0], pen[1] - segs[0][1]) > 0.4) out.push(['L', segs[0][0], segs[0][1]]);
      for (const s of segs) out.push(['C', ...s.slice(2)]); pen = segs.at(-1).slice(6);
    } else { const n = c === 'C' ? 6 : 2, a = [c]; for (let k = 0; k < n; k++) a.push(num()); out.push(a); pen = c === 'D' ? null : a.slice(-2); }
  }
  return (cache[ch] = out);
}

export const CHARS = Object.keys(G);
const strokeUnits = (weight, small) => (5 + weight * 0.0142) * (1 + 0.1 * small);     // 300: 9.3  500: 12.1  700: 14.9

// Lays out one line. Returns {d, width, strokeWidth, ascent, descent, places} in px, baseline at y 0.
export function layout(text, { size = 24, align = 'left', weight = 500, track = 0 } = {}) {
  text = String(text).toLowerCase().replace(/[\u2018\u2019]/g, "'");
  const small = clamp01((26 - size) / 14), big = clamp01((size - 40) / 60);            // optical size
  const w = strokeUnits(weight, small) * (1 - 0.08 * big), s = size / 100, body = (100 - w) / 100, xh = 1 + 0.045 * small;
  const air = 1 + 0.32 * small - 0.12 * big, tr = track + 0.8 * small;
  const Y = (y) => { const u = y <= 0 ? y : y <= 66 ? y * xh : lerp(66 * xh, 100, (y - 66) / 34); return -(w / 2 + u * body) * s; };
  const f = (v) => +v.toFixed(2), run = [], places = []; let x = 0, prev = '', first = true;
  for (const raw of text) {
    const ch = G[raw] ? raw : ' ', k = PAIR[prev + ch] ?? KERN[(LEFTK[prev] || prev) + (RIGHTK[ch] || ch)] ?? 0;
    if (ch === ' ') { x += SPACE * (1 + 0.12 * small) + k; prev = ch; places.push(x * s); continue; }
    const g = G[ch]; x += k + (first ? 0 : SIDE[g[3]] * air) + w / 2 - g[1];
    places.push((x + g[1]) * s); run.push([ch, x]);
    x += g[2] + SIDE[g[4]] * air + w / 2 + tr; prev = ch; first = false;
  }
  if (G[prev]) x -= SIDE[G[prev][4]] * air + tr;
  const width = Math.max(0, x * s), dx = align === 'center' ? -width / 2 : align === 'right' ? -width : 0; let d = '';
  for (const [ch, gx] of run) for (const c of parse(ch)) {
    if (c[0] === 'Z') d += 'Z';
    else if (c[0] === 'D') { const r = f(w * 0.17 * s); d += `M${f((gx + c[1]) * s + dx - r)} ${f(Y(c[2]))}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`; }
    else { d += c[0]; for (let i = 1; i < c.length; i += 2) d += `${f((gx + c[i]) * s + dx)} ${f(Y(c[i + 1]))} `; }
  }
  return { d, width, strokeWidth: w * s, ascent: size, descent: (31 * body) * s, places };
}
// For canvas and the lawn. Baseline at y 0, x from 0 (left), centred on 0 (center) or ending at 0 (right).
export function glyphPath(text, opt = {}) { const l = layout(text, opt); return { path: new Path2D(l.d), ...l }; }

const NS = 'http://www.w3.org/2000/svg';
const node = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
export function wrap(text, { size = 24, weight = 500, width = Infinity } = {}) {          // balanced line breaks
  const words = String(text).split(' ');
  const run = (max) => { const lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && layout(t, { size, weight }).width > max) { lines.push(cur); cur = w; } else cur = t; } lines.push(cur); return lines; };
  const lines = run(width); if (lines.length < 2 || !isFinite(width)) return lines;
  let lo = width * 0.4, hi = width; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (run(m).length <= lines.length) hi = m; else lo = m; } return run(hi);
}
// Lettering for the DOM: stroke is currentColor. width wraps it, stitched adds the satin-stitch thread grain.
export function lettering(text, { size = 24, weight = 500, align = 'left', width = Infinity, leading = 1.62, stitched = false, label = text, track = 0 } = {}) {
  const lines = wrap(text, { size, weight, width }).map((t) => layout(t, { size, weight, track }));
  const W = Math.ceil(Math.max(1, ...lines.map((l) => l.width)) * 100) / 100, asc = Math.ceil(size * 1.02), H = Math.ceil(asc + (lines.length - 1) * size * leading + lines[0].descent + 0.5);
  const svg = node('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, fill: 'none', class: 'lt', focusable: 'false' });
  if (label) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label); } else svg.setAttribute('aria-hidden', 'true');
  const g = node('g', { stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  lines.forEach((l, i) => {
    const x = align === 'center' ? (W - l.width) / 2 : align === 'right' ? W - l.width : 0, at = { d: l.d, transform: `translate(${+x.toFixed(2)} ${+(asc + i * size * leading).toFixed(2)})` };
    g.append(node('path', { ...at, 'stroke-width': l.strokeWidth.toFixed(2) }));
    if (stitched) g.append(node('path', { ...at, class: 'lt-thread', stroke: 'var(--thread-shade, rgba(0,0,0,.2))', 'stroke-width': (l.strokeWidth * 0.98).toFixed(2), 'stroke-linecap': 'butt', 'stroke-dasharray': `${Math.max(0.55, size * 0.014).toFixed(2)} ${Math.max(0.9, size * 0.026).toFixed(2)}` }));
  });
  svg.append(g); return svg;
}
