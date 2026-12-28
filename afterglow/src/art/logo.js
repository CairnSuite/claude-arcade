// "afterglow" as one unbroken line of light. export LOGO {width, height, path:[{x,z}], loops:[[i,j]], strokes:[path], weight, start, end}.
// Coordinates are centred on (0,0); x right, z down, x-height = 1 unit. weight = drawn line width that suits the lettering.
// There is no lifted pen anywhere: the f bar runs on to become the t bar, bowls are entered on their left shoulder and left on the right,
// and every turn is a smooth curve, so a small car can really drive it. (strokes is there for renderers that expect a list.)
const SLANT = 0.3;
// letters: [advance, [[x, y, tag?]...]] upright, y up, baseline 0. Tags mark where a counter opens "(n" and closes ")n".
const A = [
  // a: lead-in, once round the bowl, then over the same shoulder and straight down the stem
  [1.62, [[-1.25, 0.24], [-0.8, 0.02], [-0.3, 0.14], [0.0, 0.52, '(0'], [0.17, 0.87], [0.48, 1.02], [0.8, 0.88], [0.93, 0.5], [0.77, 0.12], [0.45, -0.02], [0.13, 0.14], [0.0, 0.52, ')0'], [0.17, 0.87], [0.48, 1.02], [0.8, 0.88], [0.93, 0.52], [0.95, 0.2], [1.13, -0.01], [1.4, 0.14]]],
  // f: tall loop, long stem, right hand tail loop, hook back through the stem as the bar
  [0.98, [[0.06, 0.62, '[1'], [0.4, 1.4], [0.5, 2.08], [0.3, 2.42], [0.05, 2.12], [0.0, 1.3, ']1'], [0.0, 0.5], [0.0, -0.4, '[2'], [0.03, -1.02], [0.25, -1.3], [0.48, -1.0], [0.36, -0.46], [0.02, 0.04, ']2'], [-0.13, 0.4], [-0.07, 0.72], [0.22, 0.87]]],
  // t: the bar runs through, curls up and comes back down as the stem
  [0.9, [[0.0, 0.88, '[3'], [0.27, 0.99], [0.37, 1.36], [0.24, 1.74], [0.05, 1.56], [0.0, 1.05, ']3'], [0.0, 0.42], [0.1, 0.06], [0.34, 0.0]]],
  // e
  [1.02, [[0.0, 0.26, '[4'], [0.46, 0.5], [0.68, 0.82], [0.44, 1.03], [0.11, 0.84], [0.0, 0.44, ']4'], [0.13, 0.07], [0.44, -0.02]]],
  // r
  [1.16, [[0.0, 0.4], [0.28, 0.86], [0.27, 1.17], [0.07, 1.18], [0.09, 0.93], [0.4, 0.88], [0.66, 0.86], [0.73, 0.58], [0.72, 0.26], [0.84, 0.02], [1.04, 0.08]]],
  // g
  [1.55, [[0.0, 0.52, '(5'], [0.17, 0.87], [0.48, 1.02], [0.8, 0.88], [0.93, 0.5], [0.77, 0.12], [0.45, -0.02], [0.13, 0.14], [0.0, 0.52, ')5'], [0.17, 0.87], [0.48, 1.02], [0.8, 0.88], [0.93, 0.5], [0.95, 0.1], [0.95, -0.5, '[6'], [0.88, -1.04], [0.58, -1.3], [0.28, -1.04], [0.46, -0.56], [0.95, -0.14, ']6']]],
  // l
  [0.6, [[0.06, 0.62, '[7'], [0.4, 1.4], [0.5, 2.08], [0.3, 2.42], [0.05, 2.12], [0.0, 1.3, ']7'], [0.0, 0.5], [0.1, 0.07], [0.32, 0.04]]],
  // o
  [1.3, [[0.0, 0.52, '(8'], [0.17, 0.87], [0.48, 1.02], [0.8, 0.88], [0.94, 0.5], [0.78, 0.12], [0.46, -0.02], [0.13, 0.14], [0.0, 0.52, ')8'], [0.17, 0.87], [0.48, 1.02], [0.86, 0.93]]],
  // w and a parting flick
  [2, [[0.0, 0.9], [0.17, 0.62], [0.15, 0.28], [0.4, -0.01], [0.74, 0.18], [0.92, 0.62], [1.05, 0.8], [1.08, 0.6], [1.05, 0.26], [1.3, -0.01], [1.66, 0.22], [1.84, 0.72], [1.78, 1.12], [1.54, 1.12], [1.58, 0.86], [1.96, 0.8], [2.62, 1.06]]],
];
const build = () => {
  const P = [], tag = {}; let cx = 0;
  for (const [adv, pts] of A) { for (const [x, y, t] of pts) { if (t) tag[t] = P.length; P.push([cx + x + y * SLANT, y]); } cx += adv; }
  // C2 cubic spline through every point, centripetal spacing
  const n = P.length, T = [0]; for (let i = 1; i < n; i++) T.push(T[i - 1] + Math.pow(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), 0.62));
  const second = k => { const a = [0], b = [1], c = [0], d = [0]; for (let i = 1; i < n - 1; i++) { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i]; a.push(h0); b.push(2 * (h0 + h1)); c.push(h1); d.push(6 * ((P[i + 1][k] - P[i][k]) / h1 - (P[i][k] - P[i - 1][k]) / h0)); } a.push(0); b.push(1); c.push(0); d.push(0); for (let i = 1; i < n; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; d[i] -= m * d[i - 1]; } const M = new Array(n); M[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) M[i] = (d[i] - c[i] * M[i + 1]) / b[i]; return M; };
  const M = [second(0), second(1)], fine = [], at = [];
  for (let i = 0; i < n - 1; i++) { at.push(fine.length); const h = T[i + 1] - T[i]; for (let s = 0; s < 40; s++) { const u = s / 40 * h, v = h - u, q = k => M[k][i] * v * v * v / (6 * h) + M[k][i + 1] * u * u * u / (6 * h) + (P[i][k] / h - M[k][i] * h / 6) * v + (P[i + 1][k] / h - M[k][i + 1] * h / 6) * u; fine.push([q(0), q(1)]); } }
  at.push(fine.length); fine.push(P[n - 1]);
  // even spacing, then a light gaussian so curvature flows like a brush, then even spacing again
  const even = (src, step) => { const L = [0]; for (let i = 1; i < src.length; i++) L.push(L[i - 1] + Math.hypot(src[i][0] - src[i - 1][0], src[i][1] - src[i - 1][1])); const N = Math.round(L[L.length - 1] / step), o = [], map = []; let j = 0; for (let i = 0; i <= N; i++) { const s = L[L.length - 1] * i / N; while (j < L.length - 2 && L[j + 1] < s) j++; const u = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]); o.push([src[j][0] + (src[j + 1][0] - src[j][0]) * u, src[j][1] + (src[j + 1][1] - src[j][1]) * u]); } return { o, L, N }; };
  const E = even(fine, 0.03), idx = i => Math.round(E.L[at[i]] / E.L[E.L.length - 1] * E.N), g = E.o, m = g.length, R = 9, out = [];
  for (let i = 0; i < m; i++) { let x = 0, y = 0, w = 0; const r = Math.min(R, i, m - 1 - i); for (let k = -r; k <= r; k++) { const e = Math.exp(-k * k / 26); x += g[i + k][0] * e; y += g[i + k][1] * e; w += e; } out.push([x / w, y / w]); }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of out) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const path = out.map(([x, y]) => ({ x: x - (x0 + x1) / 2, z: (y0 + y1) / 2 - y })), loops = [];
  // a counter runs from its opening tag to the point where the line first comes back to itself
  for (let k = 0; k < 9; k++) {
    if (tag['(' + k] !== undefined) { loops.push([idx(tag['(' + k]), idx(tag[')' + k])]); continue; }
    const a = idx(tag['[' + k]), b = idx(tag[']' + k]); let bd = 1e9, bi = a, bj = b; for (let i = Math.max(0, a - 45); i <= a + 45; i++) for (let j = Math.max(b - 45, i + 30); j <= Math.min(m - 1, b + 45); j++) { const d = Math.hypot(path[i].x - path[j].x, path[i].z - path[j].z) + 0.0006 * (Math.abs(i - a) + Math.abs(j - b)); if (d < bd) { bd = d; bi = i; bj = j; } } loops.push([bi, bj]);
  }
  return { width: x1 - x0, height: y1 - y0, path, loops, strokes: [path], weight: 0.17, xHeight: 1, baseline: (y0 + y1) / 2 };
};
export const LOGO = build();
