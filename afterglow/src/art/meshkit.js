// AFTERGLOW mesh kit. Everything is geometry made in code.
// Shapes are plain {p:[x,y,z...], i:[...]} soups. Mesh.add() welds them, fixes winding, works out area-weighted
// normals with a crease angle (so small bevels shade like soft moulded toys), colours them and appends.
// Colours: hex strings (sRGB) or linear [r,g,b], or a function (x,y,z,nx,ny,nz) -> linear [r,g,b] in shape space.
// Materials: 0 matte, 1 glossy, 2 screen, 3 always-on emissive.

const { sin, cos, PI, sqrt, abs, max, min, hypot, floor, round: rnd } = Math;
export const TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const toLin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const hexCache = new Map();
export const hex = s => {
  if (typeof s !== 'string') return s;
  let c = hexCache.get(s);
  if (!c) { const n = parseInt(s.slice(1), 16); c = [toLin((n >> 16) / 255), toLin(((n >> 8) & 255) / 255), toLin((n & 255) / 255)]; hexCache.set(s, c); }
  return c;
};
export const mixc = (a, b, t) => { a = hex(a); b = hex(b); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
export const rng = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y, z) => {
  const X = floor(x), Y = floor(y), Z = floor(z); x -= X; y -= Y; z -= Z;
  const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y), w = z * z * (3 - 2 * z);
  const f = (i, j) => lerp(h3(X, Y + i, Z + j), h3(X + 1, Y + i, Z + j), u);
  return lerp(lerp(f(0, 0), f(1, 0), v), lerp(f(0, 1), f(1, 1), v), w);
};
/** Dull, rusty paint: colour function. amt 0..1 */
export const rusty = (c, amt = 0.4, scale = 3, seed = 0, rust = '#6a3a22') => {
  const a = hex(c), b = hex(rust);
  return (x, y, z) => { const n = noise(x * scale + seed, y * scale * 0.6, z * scale + 9) * 0.65 + noise(x * scale * 2.7, y * scale * 2.1 + seed, z * scale * 2.7) * 0.35; return mixc(a, b, smooth(0.72 - amt * 0.35, 0.86 - amt * 0.2, n) * 0.85); };
};
/** Vertical gradient colour function. */
export const grad = (c0, c1, y0, y1) => (x, y) => mixc(c0, c1, smooth(y0, y1, y));

// ---------- matrices (3x4 row major) ----------
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
/** at, rot [rx,ry,rz] applied x then z then y, scale number or [x,y,z] */
export const trs = (at = [0, 0, 0], rot = [0, 0, 0], s = 1) => {
  const [a, b, c] = rot, S = typeof s === 'number' ? [s, s, s] : s;
  const Rx = [1, 0, 0, 0, 0, cos(a), -sin(a), 0, 0, sin(a), cos(a), 0], Rz = [cos(c), -sin(c), 0, 0, sin(c), cos(c), 0, 0, 0, 0, 1, 0], Ry = [cos(b), 0, sin(b), 0, 0, 1, 0, 0, -sin(b), 0, cos(b), 0];
  const m = mul(Ry, mul(Rz, mul(Rx, [S[0], 0, 0, 0, 0, S[1], 0, 0, 0, 0, S[2], 0])));
  m[3] = at[0]; m[7] = at[1]; m[11] = at[2]; return m;
};
export const xform = (g, m) => { const p = g.p, o = new Array(p.length); for (let k = 0; k < p.length; k += 3) for (let r = 0; r < 3; r++) o[k + r] = m[r * 4] * p[k] + m[r * 4 + 1] * p[k + 1] + m[r * 4 + 2] * p[k + 2] + m[r * 4 + 3]; return { ...g, p: o }; };
/** Bend a shape: fn(x,y,z) -> [x,y,z] */
export const deform = (g, fn) => { const p = g.p, o = new Array(p.length); for (let k = 0; k < p.length; k += 3) { const q = fn(p[k], p[k + 1], p[k + 2]); o[k] = q[0]; o[k + 1] = q[1]; o[k + 2] = q[2]; } return { ...g, p: o }; };
export const join = (...gs) => { const p = [], i = []; for (const g of gs) { const b = p.length / 3; for (const v of g.p) p.push(v); for (const v of g.i) i.push(v + b); } return { p, i }; };
const weldGeom = g => {
  const map = new Map(), p = [], re = [], i = [];
  for (let k = 0; k < g.p.length; k += 3) { const key = rnd(g.p[k] * 2e4) + ',' + rnd(g.p[k + 1] * 2e4) + ',' + rnd(g.p[k + 2] * 2e4); let v = map.get(key); if (v === undefined) { v = p.length / 3; map.set(key, v); p.push(g.p[k], g.p[k + 1], g.p[k + 2]); } re.push(v); }
  for (let t = 0; t < g.i.length; t += 3) { const a = re[g.i[t]], b = re[g.i[t + 1]], c = re[g.i[t + 2]]; if (a !== b && b !== c && a !== c) i.push(a, b, c); }
  return { p, i };
};
/** Split every edge longer than L (conforming), for vertex colour detail or bending. */
export const subdivide = (g, L, rounds = 4) => {
  g = weldGeom(g); let p = g.p, idx = g.i;
  for (let k = 0; k < rounds; k++) {
    const mids = new Map(), out = []; let any = false;
    const mid = (a, b) => {
      if (hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]) <= L) return -1;
      const key = a < b ? a * 1e6 + b : b * 1e6 + a; let m = mids.get(key);
      if (m === undefined) { m = p.length / 3; p.push((p[a * 3] + p[b * 3]) / 2, (p[a * 3 + 1] + p[b * 3 + 1]) / 2, (p[a * 3 + 2] + p[b * 3 + 2]) / 2); mids.set(key, m); any = true; } return m;
    };
    for (let t = 0; t < idx.length; t += 3) {
      let a = idx[t], b = idx[t + 1], c = idx[t + 2], ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!n) out.push(a, b, c);
      else if (n === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else { while (n === 1 ? ab < 0 : ca >= 0) { [a, b, c] = [b, c, a]; [ab, bc, ca] = [bc, ca, ab]; } n === 1 ? out.push(a, ab, c, ab, b, c) : out.push(ab, b, bc, a, ab, bc, a, bc, c); }
    }
    idx = out; if (!any) break;
  }
  return { p, i: idx };
};

// ---------- shapes (all closed volumes) ----------
/** Rounded box centred on the origin. seg 1 = chamfer (44 tris), 2 = 92, 3 = 156 */
export const box = (w, h, d, r = 0.06, seg = 1) => {
  r = min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4); const H = [w / 2 - r, h / 2 - r, d / 2 - r], p = [], idx = [], V = new Map();
  const v = (s, q) => { const k = s.join() + '|' + q.join(); let n = V.get(k); if (n === undefined) { const l = hypot(...q); n = p.length / 3; V.set(k, n); for (let a = 0; a < 3; a++) p.push(s[a] * (H[a] + r * q[a] / l)); } return n; };
  const S = [-1, 1], quad = (a, b, c, e) => idx.push(a, b, c, a, c, e);
  for (const x of S) for (const y of S) for (const z of S) for (let i = 0; i < seg; i++) for (let j = 0; j < seg - i; j++) {
    const k = seg - i - j, s = [x, y, z]; idx.push(v(s, [i, j, k]), v(s, [i + 1, j, k - 1]), v(s, [i, j + 1, k - 1]));
    if (k > 1) idx.push(v(s, [i + 1, j, k - 1]), v(s, [i + 1, j + 1, k - 2]), v(s, [i, j + 1, k - 1]));
  }
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3, mk = (sa, sb, sc) => { const s = []; s[a] = sa; s[b] = sb; s[c] = sc; return s; }, q = (B, C, A) => { const o = []; o[a] = A; o[b] = B; o[c] = C; return o; };
    for (const sb of S) for (const sc of S) for (let k = 0; k < seg; k++) quad(v(mk(-1, sb, sc), q(k, seg - k, 0)), v(mk(1, sb, sc), q(k, seg - k, 0)), v(mk(1, sb, sc), q(k + 1, seg - k - 1, 0)), v(mk(-1, sb, sc), q(k + 1, seg - k - 1, 0)));
    for (const sa of S) quad(v(mk(sa, -1, -1), q(0, 0, seg)), v(mk(sa, 1, -1), q(0, 0, seg)), v(mk(sa, 1, 1), q(0, 0, seg)), v(mk(sa, -1, 1), q(0, 0, seg)));
  }
  for (let t = 0; t < idx.length; t += 3) { // convex: point every face outwards
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    if ((uy * vz - uz * vy) * (p[a] + p[b] + p[c]) + (uz * vx - ux * vz) * (p[a + 1] + p[b + 1] + p[c + 1]) + (ux * vy - uy * vx) * (p[a + 2] + p[b + 2] + p[c + 2]) < 0) { const k = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = k; }
  }
  return { p, i: idx };
};
/** rows of rings -> closed skin, fan caps at both ends. rings: [[x,y,z],...] of equal length */
export const skin = (rings, caps = true, loop = false) => {
  const n = rings[0].length, p = [], i = [], R = rings.length; for (const r of rings) for (const q of r) p.push(q[0], q[1], q[2]);
  for (let a = 0; a < (loop ? R : R - 1); a++) for (let k = 0; k < n; k++) { const b = (a + 1) % R, k1 = (k + 1) % n; i.push(a * n + k, b * n + k, b * n + k1, a * n + k, b * n + k1, a * n + k1); }
  if (caps && !loop) for (const [a, f] of [[0, 1], [R - 1, 0]]) { const c = p.length / 3; let x = 0, y = 0, z = 0; for (const q of rings[a]) { x += q[0]; y += q[1]; z += q[2]; } p.push(x / n, y / n, z / n); for (let k = 0; k < n; k++) { const u = a * n + k, v = a * n + (k + 1) % n; f ? i.push(c, u, v) : i.push(c, v, u); } }
  return { p, i };
};
/** profile [[r,y],...] spun round y. sq>0 squares it off */
export const lathe = (prof, seg = 16, sq = 0) => skin(prof.map(([r, y]) => Array.from({ length: seg }, (_, k) => { const a = (k + 0.5) / seg * TAU; const q = sq ? 1 / (abs(cos(a)) ** (2 + sq) + abs(sin(a)) ** (2 + sq)) ** (1 / (2 + sq)) : 1; return [r * cos(a) * q, y, r * sin(a) * q]; })));
/** cylinder, base at y=0, bevelled; r1 = top radius */
export const cyl = (r, h, seg = 14, b = 0.02, r1 = r) => { b = min(b, h / 2.01, r * 0.9, r1 * 0.9); return lathe(b > 0 ? [[r - b, 0], [r, b], [r1, h - b], [r1 - b, h]] : [[r, 0], [r1, h]], seg); };
/** sphere, or the slice between heights y0..y1 (-1..1) */
export const ball = (r = 1, seg = 12, rows = 8, y0 = -1, y1 = 1) => { const o = [], a0 = Math.asin(y0), a1 = Math.asin(y1); for (let k = 0; k <= rows; k++) { const a = lerp(a0, a1, k / rows); o.push([max(cos(a) * r, 1e-7), sin(a) * r]); } return lathe(o, seg); };
export const ring = (R, r, seg = 20, side = 8, sy = 1) => skin(Array.from({ length: seg }, (_, k) => { const a = -k / seg * TAU; return Array.from({ length: side }, (_, j) => { const b = j / side * TAU + PI / side, q = R + r * cos(b); return [q * cos(a), r * sin(b) * sy, q * sin(a)]; }); }), false, true);
/** Tube along points. r = number or fn(t 0..1). dome = softly rounded ends. */
export const tube = (pts, r = 0.05, side = 6, { closed = false, dome = true } = {}) => {
  const n = pts.length, rad = typeof r === 'function' ? r : () => r, rings = []; let N = null, P0 = null;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], nm = a => { const l = hypot(...a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const put = (c, T, R, off = 0) => { const B = crs(T, N); rings.push(Array.from({ length: side }, (_, j) => { const a = j / side * TAU, x = cos(a) * R, y = sin(a) * R; return [c[0] + N[0] * x + B[0] * y + T[0] * off, c[1] + N[1] * x + B[1] * y + T[1] * off, c[2] + N[2] * x + B[2] * y + T[2] * off]; })); };
  for (let k = 0; k < n; k++) {
    const a = pts[closed ? (k + n - 1) % n : max(k - 1, 0)], b = pts[closed ? (k + 1) % n : min(k + 1, n - 1)]; let ta = nm(sub(pts[k], a)), tb = nm(sub(b, pts[k])); if (!closed && k === 0) ta = tb; if (!closed && k === n - 1) tb = ta;
    let T = nm([ta[0] + tb[0], ta[1] + tb[1], ta[2] + tb[2]]); if (!T[0] && !T[1] && !T[2]) T = ta;
    if (!N) { const u = abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; N = nm(crs(crs(T, u), T)); } else { const ax = crs(P0, T), co = dt(P0, T), q = co > -0.999 ? dt(ax, N) / (1 + co) : 0, w = crs(ax, N); N = nm([N[0] * co + w[0] + ax[0] * q, N[1] * co + w[1] + ax[1] * q, N[2] * co + w[2] + ax[2] * q]); } P0 = T;
    const R = rad(n > 1 ? k / (n - 1) : 0), ends = !closed && dome, mit = min(1.35, 1 / max(0.3, sqrt(max(0, (1 + dt(ta, tb)) / 2))));
    if (ends && k === 0) { put(pts[k], T, R * 0.5, -R * 0.8); put(pts[k], T, R * 0.87, -R * 0.45); }
    put(pts[k], T, R * mit);
    if (ends && k === n - 1) { put(pts[k], T, R * 0.87, R * 0.45); put(pts[k], T, R * 0.5, R * 0.8); }
  }
  return skin(rings, !closed, closed);
};
/** Smooth curve through points (Catmull-Rom), any dimension. */
export const curve = (pts, per = 6, closed = false) => {
  const o = [], n = pts.length, D = pts[0].length, g = k => pts[closed ? (k + n) % n : clamp(k, 0, n - 1)];
  for (let k = 0; k < (closed ? n : n - 1); k++) for (let s = 0; s < per; s++) { const t = s / per, a = g(k - 1), b = g(k), c = g(k + 1), d = g(k + 2), q = []; for (let j = 0; j < D; j++) q.push(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)); o.push(q); }
  if (!closed) o.push(pts[n - 1].slice()); return o;
};
/** Round the corners of a 2D polygon. Points [x,y] or [x,y,r]. */
export const rounded = (pts, r = 0.1, seg = 3) => {
  const o = [], n = pts.length;
  for (let k = 0; k < n; k++) {
    const [x, y, q = r] = pts[k], a = pts[(k + n - 1) % n], b = pts[(k + 1) % n]; let ax = a[0] - x, ay = a[1] - y, bx = b[0] - x, by = b[1] - y; const la = hypot(ax, ay), lb = hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    if (q <= 0) { o.push([x, y]); continue; }
    const half = Math.acos(clamp(ax * bx + ay * by, -1, 1)) / 2, d = min(q / Math.tan(half), la * 0.48, lb * 0.48);
    for (let s = 0; s <= seg; s++) { const t = s / seg, u = (1 - t) * (1 - t), w = t * t; o.push([x + d * (ax * u + bx * w), y + d * (ay * u + by * w)]); }
  }
  return o;
};
export const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({ length: n + 1 }, (_, k) => { const a = lerp(a0, a1, k / n); return [cx + cos(a) * r, cy + sin(a) * r]; });
const area2 = q => { let s = 0; for (let k = 0; k < q.length; k++) { const a = q[k], b = q[(k + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const earclip = q => {
  const id = q.map((_, k) => k), o = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0;
  while (id.length > 3 && guard++ < 9999) {
    let best = -1, bq = -1; const n = id.length;
    for (let k = 0; k < n; k++) {
      const a = q[id[(k + n - 1) % n]], b = q[id[k]], c = q[id[(k + 1) % n]], A = cr(a, b, c); if (A <= 1e-12) continue; let ok = true;
      for (let j = 0; j < n && ok; j++) { const d = q[id[j]]; if (d === a || d === b || d === c) continue; if (cr(a, b, d) >= 0 && cr(b, c, d) >= 0 && cr(c, a, d) >= 0) ok = false; }
      if (!ok) continue; const e = max(hypot(a[0] - c[0], a[1] - c[1]), hypot(a[0] - b[0], a[1] - b[1]), hypot(b[0] - c[0], b[1] - c[1])), Q = A / (e * e); if (Q > bq) { bq = Q; best = k; }
    }
    if (best < 0) best = max(0, id.findIndex((_, k) => abs(cr(q[id[(k + n - 1) % n]], q[id[k]], q[id[(k + 1) % n]])) <= 1e-12));
    o.push(id[(best + n - 1) % n], id[best], id[(best + 1) % n]); id.splice(best, 1);
  }
  if (id.length === 3) o.push(...id); return o;
};
/** Extrude a 2D outline (x,y) along z, centred, with a rounded bevel b. */
export const extrude = (pts, d, b = 0.04, seg = 1) => {
  let q = pts.filter((a, k) => { const c = pts[(k + 1) % pts.length]; return hypot(a[0] - c[0], a[1] - c[1]) > 1e-4; }); if (area2(q) < 0) q = q.slice().reverse(); const n = q.length; b = min(b, d / 2 - 1e-4);
  const off = q.map((c, k) => { const a = q[(k + n - 1) % n], e = q[(k + 1) % n]; let ux = c[0] - a[0], uy = c[1] - a[1], vx = e[0] - c[0], vy = e[1] - c[1]; const lu = hypot(ux, uy), lv = hypot(vx, vy); const nx = -uy / lu - vy / lv, ny = ux / lu + vx / lv, l2 = nx * nx + ny * ny, k2 = 2 / max(l2, 0.5); return [nx * k2, ny * k2]; });
  const rings = [], layer = (ins, z) => rings.push(q.map((c, k) => [c[0] + off[k][0] * ins, c[1] + off[k][1] * ins, z]));
  if (b > 0) { for (let k = seg; k >= 0; k--) { const a = k / seg * PI / 2; layer(b * (1 - cos(a)), -(d / 2 - b + b * sin(a))); } for (let k = 0; k <= seg; k++) { const a = k / seg * PI / 2; layer(b * (1 - cos(a)), d / 2 - b + b * sin(a)); } } else { layer(0, -d / 2); layer(0, d / 2); }
  const g = skin(rings, false), R = rings.length, tri = earclip(rings[0]), o = (R - 1) * n;
  for (let t = 0; t < g.i.length; t += 3) { const k = g.i[t + 1]; g.i[t + 1] = g.i[t + 2]; g.i[t + 2] = k; } // sides face out for a ccw outline
  for (let t = 0; t < tri.length; t += 3) { g.i.push(tri[t + 2], tri[t + 1], tri[t], tri[t] + o, tri[t + 1] + o, tri[t + 2] + o); }
  return g;
};
/** Stack of rounded plan rectangles up y: levels {y,x0,x1,z,r}. top/bot = rounding radius of the lid and floor. */
export const stack = (levels, { top = 0, bot = 0, seg = 3, cs = 3 } = {}) => {
  const L = levels.map(l => ({ r: 0.1, ...l }));
  const round = (l, R, dir) => { const o = []; for (let k = 1; k <= cs; k++) { const a = k / cs * PI / 2, e = R * (1 - cos(a)); o.push({ y: l.y + dir * R * sin(a), x0: l.x0 + e, x1: l.x1 - e, z: l.z - e, r: max(l.r - e * 0.6, 0.015) }); } return o; };
  const all = [...(bot ? round(L[0], bot, -1).reverse() : []), ...L, ...(top ? round(L[L.length - 1], top, 1) : [])];
  return skin(all.map(({ y, x0, x1, z, r }) => { const o = []; r = min(r, (x1 - x0) / 2 - 1e-3, z - 1e-3); for (const [cx, cz, a0] of [[x1 - r, z - r, 0], [x0 + r, z - r, 1], [x0 + r, -z + r, 2], [x1 - r, -z + r, 3]]) for (let k = 0; k <= seg; k++) { const a = (a0 + k / seg) * PI / 2; o.push([cx + cos(a) * r, y, cz + sin(a) * r]); } return o; }));
};
/** Smooth organic solids: surface nets over a distance function. */
export const blob = (sdf, lo, hi, cell) => {
  const N = [0, 1, 2].map(a => Math.ceil((hi[a] - lo[a]) / cell) + 1), [X, Y, Z] = N, f = new Float32Array(X * Y * Z), at = (x, y, z) => x + X * (y + Y * z);
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) f[at(x, y, z)] = sdf(lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell);
  const id = new Int32Array(X * Y * Z).fill(-1), p = [], i = [], e = cell * 0.2;
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    let sx = 0, sy = 0, sz = 0, n = 0, m = 0; const o = at(x, y, z), F = [f[o], f[o + 1], f[o + X], f[o + X + 1], f[o + X * Y], f[o + X * Y + 1], f[o + X * Y + X], f[o + X * Y + X + 1]];
    for (let k = 0; k < 8; k++) if (F[k] < 0) m++; if (!m || m === 8) continue;
    for (let a = 0; a < 8; a++) for (let q = 1; q < 8; q <<= 1) { if (a & q) continue; const b = a | q; if ((F[a] < 0) === (F[b] < 0)) continue; const t = F[a] / (F[a] - F[b]); sx += (a & 1) + (q === 1 ? t : 0); sy += ((a >> 1) & 1) + (q === 2 ? t : 0); sz += (a >> 2) + (q === 4 ? t : 0); n++; }
    let px = lo[0] + (x + sx / n) * cell, py = lo[1] + (y + sy / n) * cell, pz = lo[2] + (z + sz / n) * cell;
    for (let k = 0; k < 2; k++) { const d = sdf(px, py, pz), gx = sdf(px + e, py, pz) - sdf(px - e, py, pz), gy = sdf(px, py + e, pz) - sdf(px, py - e, pz), gz = sdf(px, py, pz + e) - sdf(px, py, pz - e), l = hypot(gx, gy, gz) || 1, q = clamp(d, -cell * 0.4, cell * 0.4); px -= gx / l * q; py -= gy / l * q; pz -= gz / l * q; }
    id[o] = p.length / 3; p.push(px, py, pz);
  }
  const U = [[0, 1, 0], [0, 0, 1], [1, 0, 0]], W = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    const a = f[at(x, y, z)] < 0; for (let ax = 0; ax < 3; ax++) {
      if (a === f[at(x + (ax === 0), y + (ax === 1), z + (ax === 2))] < 0) continue;
      const u = U[ax], v = W[ax]; if (x - u[0] - v[0] < 0 || y - u[1] - v[1] < 0 || z - u[2] - v[2] < 0) continue;
      const g = (s, t) => id[at(x - u[0] * s - v[0] * t, y - u[1] * s - v[1] * t, z - u[2] * s - v[2] * t)], q = [g(1, 1), g(0, 1), g(0, 0), g(1, 0)]; if (!a) q.reverse(); i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  return { p, i };
};
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const sdEll = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const k0 = hypot(x / rx, y / ry, z / rz), k1 = hypot(x / rx / rx, y / ry / ry, z / rz / rz); return k1 < 1e-9 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
export const sdCap = (x, y, z, a, b, r, r2 = r) => { const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], wx = x - a[0], wy = y - a[1], wz = z - a[2], t = clamp((vx * wx + vy * wy + vz * wz) / (vx * vx + vy * vy + vz * vz)); return hypot(wx - vx * t, wy - vy * t, wz - vz * t) - lerp(r, r2, t); };

// ---------- stroke lettering (unit cap height) ----------
const A_ = (cx, cy, rx, ry, a, b, n = 8) => Array.from({ length: n + 1 }, (_, k) => { const t = lerp(a, b, k / n) * PI; return [cx + cos(t) * rx, cy + sin(t) * ry]; });
const FONT = {
  A: [0.66, [[0, 0], [0.33, 1], [0.66, 0]], [[0.12, 0.34], [0.54, 0.34]]], C: [0.62, A_(0.34, 0.5, 0.34, 0.5, 0.28, 1.72, 10)], D: [0.62, [[0, 0], [0, 1], [0.22, 1], ...A_(0.24, 0.5, 0.38, 0.5, 0.45, -0.45, 8), [0.22, 0], [0, 0]]],
  E: [0.5, [[0.5, 1], [0, 1], [0, 0], [0.5, 0]], [[0, 0.52], [0.42, 0.52]]], F: [0.5, [[0.5, 1], [0, 1], [0, 0]], [[0, 0.52], [0.42, 0.52]]], B: [0.55, [[0, 0], [0, 1], [0.26, 1], ...A_(0.27, 0.76, 0.24, 0.24, 0.4, -0.4, 5), [0.26, 0.52], [0, 0.52]], [[0.26, 0.52], ...A_(0.27, 0.26, 0.28, 0.26, 0.4, -0.4, 5), [0.26, 0], [0, 0]]], G: [0.68, [...A_(0.34, 0.5, 0.34, 0.5, 0.28, 1.8, 10), [0.66, 0.2], [0.66, 0.46], [0.4, 0.46]]], H: [0.6, [[0, 0], [0, 1]], [[0.6, 0], [0.6, 1]], [[0, 0.5], [0.6, 0.5]]], I: [0.02, [[0, 0], [0, 1]]],
  K: [0.55, [[0, 0], [0, 1]], [[0.52, 1], [0, 0.42]], [[0.18, 0.6], [0.55, 0]]], L: [0.46, [[0, 1], [0, 0], [0.46, 0]]], M: [0.74, [[0, 0], [0.04, 1], [0.37, 0.35], [0.7, 1], [0.74, 0]]], N: [0.6, [[0, 0], [0, 1], [0.6, 0], [0.6, 1]]],
  O: [0.7, A_(0.35, 0.5, 0.35, 0.5, 0.5, 2.5, 16)], P: [0.55, [[0, 0], [0, 1], [0.28, 1], ...A_(0.29, 0.74, 0.27, 0.26, 0.4, -0.4, 6), [0.28, 0.48], [0, 0.48]]], R: [0.58, [[0, 0], [0, 1], [0.28, 1], ...A_(0.29, 0.74, 0.27, 0.26, 0.4, -0.4, 6), [0.28, 0.48], [0, 0.48]], [[0.26, 0.48], [0.58, 0]]],
  S: [0.54, [...A_(0.27, 0.74, 0.25, 0.26, 0.2, 1.4, 6), ...A_(0.27, 0.25, 0.27, 0.26, 0.42, -0.85, 7)]], T: [0.6, [[0, 1], [0.6, 1]], [[0.3, 1], [0.3, 0]]], U: [0.6, [[0, 1], ...A_(0.3, 0.3, 0.3, 0.3, 1, 2, 8), [0.6, 1]]], V: [0.62, [[0, 1], [0.31, 0], [0.62, 1]]],
  W: [0.9, [[0, 1], [0.2, 0], [0.45, 0.8], [0.7, 0], [0.9, 1]]], Y: [0.6, [[0, 1], [0.3, 0.48], [0.6, 1]], [[0.3, 0.48], [0.3, 0]]], '-': [0.3, [[0, 0.5], [0.3, 0.5]]], ' ': [0.3],
};
/** -> [{ch, strokes:[[[x,y]...]...]}], centred on x, cap height h */
export const strokeText = (txt, h = 1, gap = 0.2) => { let x = 0; const o = []; for (const ch of txt) { const [w, ...s] = FONT[ch] || FONT[' ']; o.push({ ch, strokes: s.map(l => l.map(([a, b]) => [(a + x) * h, b * h])) }); x += w + gap; } const c = (x - gap) * h / 2; for (const l of o) for (const s of l.strokes) for (const q of s) q[0] -= c; return o; };

// ---------- mesh builder ----------
export class Mesh {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.em = []; this.mat = []; this.uvs = null; this.idx = []; this.M = ID; this.st = []; }
  push(at, rot, s) { this.st.push(this.M); this.M = mul(this.M, trs(at, rot, s)); return this; }
  pop() { this.M = this.st.pop(); return this; }
  in(at, rot, s, fn) { this.push(at, rot, s); fn(this); return this.pop(); }
  /** run fn twice, once mirrored in z */
  both(fn) { fn(this, 1); this.push([0, 0, 0], [0, 0, 0], [1, 1, -1]); fn(this, -1); return this.pop(); }
  /** add(shape, colour, {at,rot,s, em,mat, crease (deg), split (max edge length), crisp}). A colour fn may return [r,g,b,em]; crisp colours whole faces for hard stripes. */
  add(g, c, { at, rot, s, em = 0, mat = 0, crease = 38, split = 0, crisp = false } = {}) {
    if (split) g = subdivide(g, split);
    const fn = typeof c === 'function' ? c : null, C = fn ? null : hex(c), local = weldGeom(g), src = local.p;
    const M = at || rot || s ? mul(this.M, trs(at, rot, s)) : this.M, p = xform(local, M).p, i = local.i, T = i.length / 3;
    let vol = 0; const ox = p[0], oy = p[1], oz = p[2]; for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, d = i[t + 2] * 3, bx = p[b] - ox, by = p[b + 1] - oy, bz = p[b + 2] - oz, dx = p[d] - ox, dy = p[d + 1] - oy, dz = p[d + 2] - oz; vol += (p[a] - ox) * (by * dz - bz * dy) + (p[a + 1] - oy) * (bz * dx - bx * dz) + (p[a + 2] - oz) * (bx * dy - by * dx); }
    if (vol < 0) for (let t = 0; t < i.length; t += 3) { const k = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = k; }
    const fnm = new Float64Array(T * 3), far = new Float64Array(T), adj = Array.from({ length: p.length / 3 }, () => []);
    for (let t = 0; t < T; t++) { const a = i[t * 3] * 3, b = i[t * 3 + 1] * 3, d = i[t * 3 + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hypot(x, y, z); far[t] = l; if (l > 1e-12) { fnm[t * 3] = x / l; fnm[t * 3 + 1] = y / l; fnm[t * 3 + 2] = z / l; } adj[i[t * 3]].push(t); adj[i[t * 3 + 1]].push(t); adj[i[t * 3 + 2]].push(t); }
    const cc = cos(crease * PI / 180), cache = new Map();
    for (let t = 0; t < T; t++) {
      if (far[t] <= 1e-12) continue; const nx = fnm[t * 3], ny = fnm[t * 3 + 1], nz = fnm[t * 3 + 2]; let F = null, fk = '';
      if (crisp) { const a = i[t * 3] * 3, b = i[t * 3 + 1] * 3, d = i[t * 3 + 2] * 3; F = hex(fn((src[a] + src[b] + src[d]) / 3, (src[a + 1] + src[b + 1] + src[d + 1]) / 3, (src[a + 2] + src[b + 2] + src[d + 2]) / 3, nx, ny, nz)); fk = '|' + F.map(v => rnd(v * 500)); }
      for (let k = 0; k < 3; k++) {
        const v = i[t * 3 + k]; let x = 0, y = 0, z = 0;
        for (const f of adj[v]) if (fnm[f * 3] * nx + fnm[f * 3 + 1] * ny + fnm[f * 3 + 2] * nz >= cc) { x += fnm[f * 3] * far[f]; y += fnm[f * 3 + 1] * far[f]; z += fnm[f * 3 + 2] * far[f]; }
        let l = hypot(x, y, z); if (l < 1e-12) { x = nx; y = ny; z = nz; l = 1; } x /= l; y /= l; z /= l;
        const key = v + '|' + rnd(x * 60) + '|' + rnd(y * 60) + '|' + rnd(z * 60) + fk; let id = cache.get(key);
        if (id === undefined) { id = this.em.length; cache.set(key, id); this.pos.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); this.nrm.push(x, y, z); const q = F || (fn ? hex(fn(src[v * 3], src[v * 3 + 1], src[v * 3 + 2], x, y, z)) : C); this.col.push(q[0], q[1], q[2]); this.em.push(q.length > 3 ? q[3] : em); this.mat.push(mat); }
        this.idx.push(id);
      }
    }
    return this;
  }
  /** flat quad with uv for the drive-in screen; four corners ccw from bottom left; u0..u1 for strips */
  screen(a, b, c, d, col, em = 1, mat = 2, u0 = 0, u1 = 1) {
    const n0 = this.em.length, U = [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = hypot(...n), cl = hex(col); this.uvs = this.uvs || new Map();
    [a, b, c, d].forEach((q, k) => { this.pos.push(...q); this.nrm.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(...cl); this.em.push(em); this.mat.push(mat); this.uvs.set(n0 + k, U[k]); }); this.idx.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3); return this;
  }
  build() {
    const n = this.em.length, uv = new Float32Array(n * 2); if (this.uvs) for (const [k, [a, b]] of this.uvs) { uv[k * 2] = a; uv[k * 2 + 1] = b; }
    return { pos: new Float32Array(this.pos), nrm: new Float32Array(this.nrm), col: new Float32Array(this.col), em: new Float32Array(this.em), mat: new Float32Array(this.mat), uv, idx: n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx) };
  }
}
/** make(fn) -> meshData : one-liner builder */
export const make = fn => { const m = new Mesh(); fn(m); return m.build(); };
/** Object whose heavy values are built on first use, then kept. */
export const lazy = (defs, o = {}) => { for (const k in defs) Object.defineProperty(o, k, { enumerable: true, configurable: true, get() { const v = defs[k](); Object.defineProperty(o, k, { value: v, enumerable: true }); return v; } }); return o; };
