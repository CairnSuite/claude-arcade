// Geometry made from scratch: blades, flowers, stones, mushrooms, the bed, the pennant.
import { noise2 } from './world.js';

export function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const TILE_BLADES = 1500;
/** One square unit of lawn. Blades are ordered so that any prefix is itself evenly spread, which makes density a dial. */
export function bladeTile() {
  const n = TILE_BLADES, r = rng(7), px = new Float32Array(n), pz = new Float32Array(n), G = 32, head = new Int16Array(G * G).fill(-1), next = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let bx = 0, bz = 0, bd = -1; const reach = Math.ceil(G * 0.8 / Math.sqrt(i + 1));
    for (let k = 0; k < 5; k++) {
      const x = r(), z = r(), ci = (x * G) | 0, cj = (z * G) | 0; let d = 9;
      const test = (j) => { let dx = Math.abs(px[j] - x), dz = Math.abs(pz[j] - z); if (dx > 0.5) dx = 1 - dx; if (dz > 0.5) dz = 1 - dz; const q = dx * dx + dz * dz; if (q < d) d = q; };
      if (i < 90) for (let j = 0; j < i; j++) test(j);
      else for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) for (let j = head[((cj + b + G) % G) * G + ((ci + a + G) % G)]; j >= 0; j = next[j]) test(j);
      if (d > bd) { bd = d; bx = x; bz = z; }
    }
    px[i] = bx; pz[i] = bz; const c = ((bz * G) | 0) * G + ((bx * G) | 0); next[i] = head[c]; head[c] = i;
  }
  const v = new Uint16Array(n * 5 * 6), ix = new Uint16Array(n * 9), u = (x) => Math.min(65535, Math.max(0, Math.round(x * 65535)));
  for (let i = 0; i < n; i++) {
    const r1 = r(), r2 = r();
    for (let k = 0; k < 5; k++) { const t = k < 2 ? 0 : k < 4 ? 0.5 : 1, s = k & 1, o = (i * 5 + k) * 6; v[o] = u(px[i]); v[o + 1] = u(pz[i]); v[o + 2] = u(r1); v[o + 3] = u(r2); v[o + 4] = u(i / n); v[o + 5] = u((t * 0.8 + 0.1) * 0.5 + s * 0.5); }
    const b = i * 5; ix.set([b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4], i * 9);
  }
  return { v, ix };
}
export function groundGrid() { // fine where Nod plays, coarse where the meadow runs on
  const axis = (inner, step, outer) => { const a = []; for (let v = -inner; v <= inner + 1e-6; v += step) a.push(v); let s = step, v = inner; const tail = []; while (v < outer) { s *= 1.35; v += s; tail.push(v); } return [...tail.map((t) => -t).reverse(), ...a, ...tail]; };
  const X = axis(10.4, 0.16, 46), Z = axis(16, 0.16, 56), v = new Float32Array(X.length * Z.length * 2), ix = new Uint32Array((X.length - 1) * (Z.length - 1) * 6); let k = 0;
  Z.forEach((z, j) => X.forEach((x, i) => { v[(j * X.length + i) * 2] = x; v[(j * X.length + i) * 2 + 1] = z; }));
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < X.length - 1; i++) { const a = j * X.length + i, b = a + X.length; ix[k++] = a; ix[k++] = b; ix[k++] = a + 1; ix[k++] = a + 1; ix[k++] = b; ix[k++] = b + 1; }
  return { v, ix };
}

class Mesh { // position 3, second attribute 3, uv 2
  constructor() { this.v = []; this.i = []; }
  p(x, y, z, a, b, c, u = 0, w = 0) { this.v.push(x, y, z, a, b, c, u, w); return this.v.length / 8 - 1; }
  t(...a) { this.i.push(...a); return this; }
  out() { return { v: new Float32Array(this.v), ix: new Uint16Array(this.i) }; }
}
// ---- decor: second attribute = (up the stem, part, shade) ----
function stem(m, w = 0.012, seg = 2) { let a = [m.p(-w, 0, 0, 0, 0, 0.5), m.p(w, 0, 0, 0, 0, 0.5)]; for (let i = 1; i <= seg; i++) { const t = i / seg, b = [m.p(-w * 0.8, 0, 0, t, 0, 0.6 + 0.4 * t), m.p(w * 0.8, 0, 0, t, 0, 0.6 + 0.4 * t)]; m.t(a[0], a[1], b[0], b[0], a[1], b[1]); a = b; } }
function petals(m, n, r, wide, cup, y = 0, turn = 0, part = 1, sh = 1) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + turn, c = Math.cos(a), s = Math.sin(a), P = (d, w, h, q) => m.p(c * d - s * w, y + h, s * d + c * w, 1, part, q * sh);
    const o = P(r * 0.1, 0, 0, 0.62), l = P(r * 0.58, -wide, cup * 0.45, 0.94), t = P(r * 0.58, wide, cup * 0.45, 0.94), l2 = P(r * 0.9, -wide * 0.72, cup * 0.9, 1.05), r2 = P(r * 0.9, wide * 0.72, cup * 0.9, 1.05), e = P(r * 1.02, 0, cup, 1.1);
    m.t(o, l, t, l, l2, t, t, l2, r2, l2, e, r2);
  }
}
function heart(m, r, h, n = 7, part = 2) { const c = m.p(0, h, 0, 1, part, 1.15); const ring = []; for (let k = 0; k < n; k++) { const a = (k / n) * 6.283; ring.push(m.p(Math.cos(a) * r, h * 0.35, Math.sin(a) * r, 1, part, 0.8)); } for (let k = 0; k < n; k++) m.t(c, ring[k], ring[(k + 1) % n]); }
export function decorMeshes() {
  const D = {}; let m;
  m = new Mesh(); stem(m); petals(m, 9, 1, 0.2, 0.06); heart(m, 0.33, 0.2); D.daisy = m.out();
  m = new Mesh(); stem(m); petals(m, 5, 1, 0.5, 0.42); heart(m, 0.24, 0.16, 6); D.round = m.out();
  m = new Mesh(); stem(m, 0.014); for (let i = 0; i < 9; i++) petals(m, 3, 0.62 - i * 0.045, 0.24, 0.16, i * 0.3 - 0.9, i * 1.1, 1, 0.78 + i * 0.05); D.spike = m.out();
  m = new Mesh(); stem(m, 0.009, 3); { // a grass gone to seed: a soft tapering plume
    for (let i = 0; i < 9; i++) { const y = i * 0.32, r = 0.34 * Math.sin(Math.PI * (0.18 + 0.78 * (i / 9))), a = i * 2.4, c = Math.cos(a), s = Math.sin(a); const o = m.p(0, y, 0, 1, 1, 0.78), p = m.p(c * r, y + 0.26, s * r, 1, 1, 0.95), q = m.p(c * r * 0.5 - s * 0.1, y + 0.6, s * r * 0.5 + c * 0.1, 1, 1, 1.12), w = m.p(-s * 0.1, y + 0.3, c * 0.1, 1, 1, 0.9); m.t(o, p, w, w, p, q); } } D.plume = m.out();
  m = new Mesh(); stem(m, 0.011, 3); // wheat: paired grains and long whiskers
  for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) { const y = i * 0.36, a = k * 2.094 + i * 1.05, c = Math.cos(a), s = Math.sin(a), g = 0.24 * (1 - Math.max(0, i - 4) * 0.17); const o = m.p(0, y, 0, 1, 1, 0.66), l = m.p(c * g - s * 0.12, y + 0.24, s * g + c * 0.12, 1, 1, 0.98), r = m.p(c * g + s * 0.12, y + 0.24, s * g - c * 0.12, 1, 1, 0.86), e = m.p(c * g * 0.8, y + 0.56, s * g * 0.8, 1, 1, 1.18); m.t(o, l, r, l, e, r); if (k < 2) { const w = m.p(c * 0.5, y + 1.7, s * 0.5, 1, 2, 1.1), w1 = m.p(c * g * 0.8 + 0.022, y + 0.5, s * g * 0.8, 1, 2, 0.95); m.t(e, w1, w); } } D.wheat = m.out();
  m = new Mesh(); stem(m, 0.012, 1); for (let k = 0; k < 3; k++) { // three round leaflets, notched, each with its pale chevron
    const a = k * 2.0944 + 0.5, c = Math.cos(a), s = Math.sin(a), P = (d, w, h, part, q) => m.p(c * d - s * w, h, s * d + c * w, 1, part, q); const o = P(0.04, 0, 0, 1, 0.5), rim = []; const pts = [[0.3, -0.26, 0.06], [0.62, -0.44, 0.11], [0.92, -0.36, 0.1], [1.04, -0.17, 0.06], [0.95, 0, 0.0], [1.04, 0.17, 0.06], [0.92, 0.36, 0.1], [0.62, 0.44, 0.11], [0.3, 0.26, 0.06]];
    for (const [d, w, h] of pts) rim.push(P(d, w, h, 1, 0.92 + h * 2.4)); const mid = P(0.6, 0, -0.03, 1, 0.74); m.t(o, rim[0], mid, o, mid, rim[8]); for (let i = 0; i < 8; i++) m.t(mid, rim[i], rim[i + 1]);
    const A = [P(0.4, -0.3, 0.1, 2, 1), P(0.52, -0.31, 0.115, 2, 1), P(0.72, 0, 0.03, 2, 1.1), P(0.62, 0, 0.025, 2, 1.1), P(0.52, 0.31, 0.115, 2, 1), P(0.4, 0.3, 0.1, 2, 1)]; m.t(A[0], A[1], A[2], A[0], A[2], A[3], A[3], A[2], A[4], A[3], A[4], A[5]); } D.clover = m.out();
  m = new Mesh(); stem(m, 0.012, 2); for (let i = 0; i < 34; i++) { const y = 1 - (i + 0.5) / 34 * 1.7, r = Math.sqrt(1 - y * y), a = i * 2.39996, c = Math.cos(a) * r, s = Math.sin(a) * r, q = 0.72 + 0.4 * (y * 0.5 + 0.5), pt = y < -0.05 ? 2 : 1; const w = 0.17, o = m.p(c * 0.55, y * 0.55, s * 0.55, 1, pt, q * 0.7), tx = -s / (r || 1) * w, tz = c / (r || 1) * w; const l = m.p(c * 0.9 + tx, y * 0.9 + 0.02, s * 0.9 + tz, 1, pt, q), l2 = m.p(c * 0.9 - tx, y * 0.9 + 0.02, s * 0.9 - tz, 1, pt, q), e = m.p(c * 1.08, y * 1.08 + 0.12, s * 1.08, 1, pt, q * 1.12); m.t(o, l, l2, l, e, l2); } D.pom = m.out();
  return D;
}

// ---- solids: second attribute = normal ----
function lathe(profile, seg = 28, { closed = false } = {}) {
  const m = new Mesh(), n = profile.length;
  for (let i = 0; i < n; i++) { const a = profile[Math.max(0, i - 1)], b = profile[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let k = 0; k <= seg; k++) { const t = (k / seg) * 6.28318, c = Math.cos(t), s = Math.sin(t); m.p(profile[i][0] * c, profile[i][1], profile[i][0] * s, (dy / l) * c, -dx / l, (dy / l) * s, k / seg, profile[i][2] ?? i / (n - 1)); } }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; m.t(a, b, a + 1, a + 1, b, b + 1); } return m;
}
export function sphere(seg = 40, rings = 28) { const pr = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * Math.PI; pr.push([Math.cos(a), Math.sin(a)]); } return lathe(pr, seg).out(); }
const curve = (pts, per = 5) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3))); } } o.push(pts.at(-1)); return o; };
function rough(mesh, amt, seed) { // displace along the normal and recompute normals numerically
  const v = mesh.v, n = v.length / 8, f = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; return l * (1 + amt * (noise2(x * 1.3 + seed, z * 1.3 + y * 1.1) + 0.45 * noise2(x * 2.9 - y * 2.1 + seed * 2, z * 2.9 + y * 1.7))); };
  for (let i = 0; i < n; i++) { const o = i * 8; let x = v[o], y = v[o + 1], z = v[o + 2]; const r = f(x, y, z), l = Math.hypot(x, y, z) || 1; v[o] = x / l * r; v[o + 1] = y / l * r; v[o + 2] = z / l * r; }
  const N = new Float32Array(n * 3); for (let i = 0; i < mesh.i.length; i += 3) { const [a, b, c] = [mesh.i[i] * 8, mesh.i[i + 1] * 8, mesh.i[i + 2] * 8], ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; for (const q of [a, b, c]) { const k = q / 8 * 3; N[k] += nx; N[k + 1] += ny; N[k + 2] += nz; } }
  const key = new Map(), kf = (o) => (Math.round(v[o] * 2e3) + 4000) * 6.4e7 + (Math.round(v[o + 1] * 2e3) + 4000) * 8e3 + Math.round(v[o + 2] * 2e3) + 4000; for (let i = 0; i < n; i++) { const o = i * 8, k = kf(o); const e = key.get(k) || [0, 0, 0]; e[0] += N[i * 3]; e[1] += N[i * 3 + 1]; e[2] += N[i * 3 + 2]; key.set(k, e); }
  for (let i = 0; i < n; i++) { const o = i * 8, e = key.get(kf(o)); let l = Math.hypot(...e) || 1; if (e[0] * v[o] + e[1] * v[o + 1] + e[2] * v[o + 2] < 0) l = -l; v[o + 3] = e[0] / l; v[o + 4] = e[1] / l; v[o + 5] = e[2] / l; }
  return mesh;
}
const ball = (seg, rings) => { const pr = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * Math.PI; pr.push([Math.cos(a), Math.sin(a)]); } return lathe(pr, seg); };
function add(m, o, f) { const b = m.v.length / 8; for (let i = 0; i < o.v.length; i += 8) { const r = f(o.v.slice(i, i + 8)); m.v.push(...r); } for (const i of o.i) m.i.push(i + b); return m; }
const place = (sx, sy, sz, x, y, z) => (q) => [q[0] * sx + x, q[1] * sy + y, q[2] * sz + z, q[3] / sx, q[4] / sy, q[5] / sz, q[6], q[7]];
export function propMeshes() {
  const P = {}, torus = (R, r, seg, n, sy = 1) => lathe(Array.from({ length: n + 1 }, (_, i) => { const a = -(i / n) * 6.28318; return [R + Math.cos(a) * r, Math.sin(a) * r * sy]; }), seg);
  for (let i = 0; i < 3; i++) { const s = ball(26, 18); for (let k = 0; k < s.v.length; k += 8) { const y = s.v[k + 1]; s.v[k + 1] = Math.sign(y) * Math.pow(Math.abs(y), 0.9) * (0.78 - i * 0.04); } P['stone' + i] = rough(s, 0.13, i * 5.3 + 2).out(); }
  P.cap = lathe(curve([[0.12, -0.05], [0.55, -0.03], [0.93, -0.06], [1.03, 0.04], [0.93, 0.32], [0.62, 0.6], [0.28, 0.72], [0.0, 0.745]], 5).map((p, i) => [p[0], p[1], i < 11 ? -1 : 1]), 40).out();
  P.stalk = lathe(curve([[0.0, -0.2], [0.5, -0.12], [0.46, 0.12], [0.34, 0.45], [0.33, 0.8], [0.42, 1.02]], 4), 22).out();
  P.pole = lathe([[0.02, -0.3], [0.02, 1], [0.0195, 1.0]], 10).out(); P.knob = ball(14, 10).out();
  { const m = new Mesh(), nx = 16, ny = 4; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const u = i / nx, w = j / ny; m.p(u, (w - 0.5) * (1 - u * 0.94), 0, 0, 0, 1, u, w); } for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = i * (ny + 1) + j, b = a + ny + 1; m.t(a, b, a + 1, a + 1, b, b + 1); } P.flag = m.out(); }
  P.hole = lathe(curve([[1.0, 0.0], [0.97, -0.18], [1.02, -0.6], [1.08, -1.05], [0.9, -1.28], [0.4, -1.32], [0, -1.32]], 4).reverse(), 40).out();
  P.rim = torus(1, 0.085, 48, 12, 0.8).out(); P.pillow = (() => { const s = ball(26, 14); for (let k = 0; k < s.v.length; k += 8) { const x = s.v[k], y = s.v[k + 1], z = s.v[k + 2], q = Math.pow(Math.pow(Math.abs(x), 3.2) + Math.pow(Math.abs(z), 3.2) || 1, 1 / 3.2), r = Math.hypot(x, z) || 1, w = r / q; s.v[k] = x * w; s.v[k + 2] = z * w * 0.72; s.v[k + 1] = y * 0.34 * (1 - 0.25 * q * q); } return s.out(); })();
  { const pr = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * 1.5; pr.push([Math.cos(a), Math.sin(a) * 1]); } P.quilt = lathe(pr, 30).out(); }
  { const m = new Mesh(), n = 30, c = m.p(0, 0.02, 0, 0, 1, 0); let prev = -1; for (let i = 0; i <= n; i++) { const a = 0.22 + (i / n) * (6.283 - 0.44), r = 1 + 0.03 * Math.sin(a * 7), q = m.p(Math.cos(a) * r, 0.05, Math.sin(a) * r, Math.cos(a) * -0.25, 1, Math.sin(a) * -0.25); if (prev >= 0) m.t(c, prev, q); prev = q; } P.pad = m.out(); }
  { const m = new Mesh(); for (let L = 0; L < 3; L++) for (let k = 0; k < 8 - L; k++) { const a = (k / (8 - L)) * 6.283 + L * 0.4, c = Math.cos(a), s = Math.sin(a), r = 1 - L * 0.24, h = 0.25 + L * 0.3, w = 0.24; const p = (d, q, y) => m.p(c * d - s * q, y, s * d + c * q, -c * 0.4, 0.9, -s * 0.4, L / 2, d); const o = p(0.08, 0, 0), l = p(r * 0.6, -w, h * 0.45), t = p(r * 0.6, w, h * 0.45), e = p(r, 0, h); m.t(o, l, t, l, e, t); } P.lily = m.out(); }
  { const m = new Mesh(); add(m, ball(24, 16), place(1, 1, 0.62, 0, 0, 0)); P.shell = m.out(); }
  { const m = new Mesh(), pr = [], b = ball(18, 12); for (let k = 0; k < b.v.length; k += 8) { let x = b.v[k], y = b.v[k + 1], z = b.v[k + 2]; const t = x * 0.5 + 0.5, w = 0.55 + 0.45 * Math.sin(Math.min(1, t * 1.1) * Math.PI * 0.8); b.v[k] = x * 1.5 + 0.1; b.v[k + 1] = (y < 0 ? y * 0.12 : y * 0.34) * w + Math.pow(Math.max(0, x), 3) * 0.42; b.v[k + 2] = z * 0.42 * w; } add(m, b, (q) => q);
    for (const s of [-1, 1]) { add(m, lathe([[0.045, 0], [0.035, 0.42]], 7), (q) => { const y = q[1]; return [q[0] + 1.42 + y * 0.35, q[1] + 0.52, q[2] + s * (0.12 + y * 0.3), q[3], q[4], q[5], 0, 0]; }); add(m, ball(8, 6), place(0.075, 0.075, 0.075, 1.42 + 0.15, 0.96, s * 0.25)); } P.slug = m.out(); }
  { const m = new Mesh(); for (const s of [-1, 1]) { const a = m.p(0, 0, -0.8, 0, 1, 0), b = m.p(s, 0, -0.8, 0, 1, 0), c = m.p(0, 0, 0.8, 0, 1, 0), d = m.p(s, 0, 0.8, 0, 1, 0); m.t(a, b, c, c, b, d); } P.wings = m.out(); }
  { const m = new Mesh(), nx = 34, ny = 30; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) m.p(i / nx * 2 - 1, j / ny * 1.36, 0, 0, 1, 0); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; m.t(a, b, a + 1, a + 1, b, b + 1); } P.cover = m.out(); }
  { const m = new Mesh(), nt = 46, nf = 36; const rows = []; for (let i = 0; i <= 14; i++) rows.push(-1 + i / 14 * 0.99999); rows.push(0); for (let i = 1; i <= nt; i++) rows.push(i / nt); rows.forEach((t) => { for (let k = 0; k <= nf; k++) m.p(t, k / nf * 6.28318, 0, 0, 1, 0); }); for (let i = 0; i < rows.length - 1; i++) { if (i === 14) continue; for (let k = 0; k < nf; k++) { const a = i * (nf + 1) + k, b = a + nf + 1; m.t(a, b, a + 1, a + 1, b, b + 1); } } P.cap2 = m.out(); }
  { const m = new Mesh(); for (const [x, y, z, r] of [[0, 0.42, 0, 0.62], [0.52, 0.26, 0.16, 0.42], [-0.5, 0.24, 0.2, 0.4], [0.05, 0.24, 0.5, 0.42]]) add(m, ball(22, 16), place(r, r, r, x, y, z)); P.bush = m.out(); }
  { const m = new Mesh(), n = 36, c = m.p(0, 0, 0.05, 0, 0, 1, 0.5, 0.5); let prev = -1; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.283, q = m.p(Math.cos(a), Math.sin(a), 0, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1, Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5); if (prev >= 0) m.t(c, prev, q); prev = q; } P.door = m.out(); }
  { const m = torus(1, 0.12, 40, 10); for (let k = 0; k < m.v.length; k += 8) { const y = m.v[k + 1], z = m.v[k + 2], ny = m.v[k + 4], nz = m.v[k + 5]; m.v[k + 1] = z; m.v[k + 2] = y; m.v[k + 4] = nz; m.v[k + 5] = ny; } P.frame = m.out(); }
  return P;
}
export function puffMesh(n = 150) { // direction + random, corner + part
  const v = [], ix = [], q = (d, w, x, y, k) => { v.push(...d, w, x, y, k, 0); return v.length / 8 - 1; }, r = rng(11);
  for (const [k, h] of [[2, 1], [3, 1]]) { const c = k === 2 ? [[-1, 0], [1, 0], [-1, 1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]], b = c.map(([x, y]) => q([0, 1, 0], 0, x, y, k)); ix.push(b[0], b[1], b[2], b[2], b[1], b[3]); }
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.9, s = Math.sqrt(1 - y * y), a = i * 2.39996, d = [Math.cos(a) * s, y, Math.sin(a) * s], w = r(); let b = [[-1, 0], [1, 0], [-1, 1], [1, 1]].map(([x, z]) => q(d, w, x, z, 0)); ix.push(b[0], b[1], b[2], b[2], b[1], b[3]); b = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => q(d, w, x, z, 1)); ix.push(b[0], b[1], b[2], b[2], b[1], b[3]); }
  return { v: new Float32Array(v), ix: new Uint16Array(ix) };
}
/** Tiling noise: r slow clouds, g the same elsewhere, b fine grain, a felt. */
export function noiseTile(size = 256) {
  const o = new Uint8Array(size * size * 4), r = rng(3), sum = new Float32Array(size * size);
  const add = (n, amp) => { // one octave of value noise on an n by n lattice
    const lat = new Float32Array(n * n); for (let i = 0; i < lat.length; i++) lat[i] = r(); const I = new Int32Array(size), F = new Float32Array(size);
    for (let x = 0; x < size; x++) { const u = (x / size) * n, i = u | 0, f = u - i; I[x] = i; F[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < size; y++) { const j = I[y] * n, j1 = ((I[y] + 1) % n) * n, t = F[y]; for (let x = 0; x < size; x++) { const i = I[x], i1 = (i + 1) % n, f = F[x], a = lat[j + i], b = lat[j1 + i]; const p = a + (lat[j + i1] - a) * f, q = b + (lat[j1 + i1] - b) * f; sum[y * size + x] += (p + (q - p) * t) * amp; } }
  };
  [[[4, 0.48], [8, 0.27], [16, 0.16], [32, 0.09]], [[5, 0.48], [10, 0.27], [20, 0.16], [40, 0.09]], [[24, 0.5], [48, 0.3], [96, 0.2]], [[128, 0.55]]].forEach((oct, c) => { sum.fill(0); for (const [n, a] of oct) add(n, a); for (let i = 0; i < sum.length; i++) o[i * 4 + c] = (c === 3 ? sum[i] + 0.45 * r() : sum[i]) * 255; });
  return o;
}

export function threadMesh(n, seg = 7) { const v = [], ix = []; for (let i = 0; i <= n; i++) for (let k = 0; k <= seg; k++) v.push(i / n, k / seg * 6.28318); for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } return { v: new Float32Array(v), ix: new Uint16Array(ix) }; }
/** Follow the line where field f equals level, and cut it into dashes: [x0, z0, x1, z1, ...] */
export function hem(f, level, NX, NZ, X0, Z0, C, skip, period = 0.5, on = 0.6) {
  const pt = new Map(), link = new Map(), cross = (n, m, id, vert) => { if (!pt.has(id)) { const t = (level - f[n]) / (f[m] - f[n]), i = n % NX, j = (n / NX) | 0; pt.set(id, [X0 + (i + (vert ? 0 : t)) * C, Z0 + (j + (vert ? t : 0)) * C]); } return id; }, join = (a, b) => { (link.get(a) || link.set(a, []).get(a)).push(b); (link.get(b) || link.set(b, []).get(b)).push(a); };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const n = j * NX + i, a = f[n] > level, b = f[n + 1] > level, c = f[n + NX + 1] > level, d = f[n + NX] > level, e = []; if (a !== b) e.push(cross(n, n + 1, n * 2)); if (b !== c) e.push(cross(n + 1, n + 1 + NX, (n + 1) * 2 + 1, 1)); if (d !== c) e.push(cross(n + NX, n + NX + 1, (n + NX) * 2)); if (a !== d) e.push(cross(n, n + NX, n * 2 + 1, 1)); for (let k = 0; k + 1 < e.length; k += 2) join(e[k], e[k + 1]); }
  const seen = new Set(), out = [];
  const starts = [...link.keys()].sort((a, b) => link.get(a).length - link.get(b).length);
  for (const s of starts) { if (seen.has(s)) continue; const line = [pt.get(s)]; seen.add(s); let cur = s, closed = false; for (;;) { const nx = link.get(cur).find((k) => !seen.has(k)); if (nx === undefined) { closed = link.get(cur).includes(s) && line.length > 4; break; } seen.add(nx); line.push(pt.get(nx)); cur = nx; }
    if (line.length < 8) continue; if (closed) line.push(line[0]); let len = 0; const L = [0]; for (let i = 1; i < line.length; i++) L.push(len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const n = Math.max(2, Math.round(len / period)), st = len / n; let k = 0; const at = (d) => { d = Math.min(d, len); while (k > 0 && L[k] > d) k--; while (k < L.length - 2 && L[k + 1] < d) k++; const t = (d - L[k]) / (L[k + 1] - L[k] || 1); return [line[k][0] + (line[k + 1][0] - line[k][0]) * t, line[k][1] + (line[k + 1][1] - line[k][1]) * t]; };
    for (let i = 0; i < n; i++) { const a = at(i * st), b = at(i * st + st * on); if (!skip((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) out.push(a[0], a[1], b[0], b[1]); } }
  return new Float32Array(out);
}
