// Tiny modelling kit: soft low-poly solids with vertex colours, a glow channel and named vertex ranges.
import * as THREE from 'three';
import { clamp, lerp as mix, smoothstep as smooth } from './util.js';

const cache = new Map();
/** hex string -> linear [r,g,b] */
export function lin(hex) {
  let c = cache.get(hex);
  if (!c) { const k = new THREE.Color(hex); cache.set(hex, c = [k.r, k.g, k.b]); }
  return c;
}
export { mix, clamp, smooth };
export function mixHex(a, b, k) {
  const A = lin(a), B = lin(b);
  return '#' + new THREE.Color(mix(A[0], B[0], k), mix(A[1], B[1], k), mix(A[2], B[2], k)).getHexString();
}

const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _t = new THREE.Vector3(), _mm = new THREE.Matrix4();
export function trs(m, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return m.compose(_t.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
}

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.g = [];
    this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.st = [];
    this.col = [1, 1, 1]; this.gl = this.base = 0; this.parts = {}; this.shade = null;
  }
  get count() { return this.p.length / 3; }
  ink(hex, glow = 0) { this.col = lin(hex); this.gl = Math.max(glow, this.base); return this; }
  push(...a) {
    this.st.push(this.m.clone()); this.m.multiply(trs(_mm, ...a)); this.nm.getNormalMatrix(this.m); return this;
  }
  pop() { this.m = this.st.pop(); this.nm.getNormalMatrix(this.m); return this; }
  /** run fn inside a transform: at([x,y,z,ry,rx,rz,sx,sy,sz], fn) */
  at(a, fn) { this.push(...a); fn(this); return this.pop(); }
  part(name, fn) { const a = this.count; fn(this); return this.parts[name] = { a, n: this.count - a }; }

  /** One triangle. Winding is fixed up so it agrees with the supplied normals. */
  tri(a, na, b, nb, c, nc) {
    const e = this.m.elements, f = this.nm.elements, P = [], M = [];
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) {
      P.push([e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12], e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13], e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14]]);
      const x = f[0] * n[0] + f[3] * n[1] + f[6] * n[2], y = f[1] * n[0] + f[4] * n[1] + f[7] * n[2], z = f[2] * n[0] + f[5] * n[1] + f[8] * n[2];
      const l = Math.hypot(x, y, z) || 1; M.push([x / l, y / l, z / l]);
    }
    const [A, B, C] = P, ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (gx * gx + gy * gy + gz * gz < 1e-14) return;
    const d = gx * (M[0][0] + M[1][0] + M[2][0]) + gy * (M[0][1] + M[1][1] + M[2][1]) + gz * (M[0][2] + M[1][2] + M[2][2]);
    for (const i of d >= 0 ? [0, 1, 2] : [0, 2, 1]) {
      const v = P[i], k = this.shade ? this.shade(v[0], v[1], v[2]) : 1;
      this.p.push(v[0], v[1], v[2]); this.n.push(M[i][0], M[i][1], M[i][2]);
      this.c.push(this.col[0] * k, this.col[1] * k, this.col[2] * k); this.g.push(this.gl);
    }
  }
  quad(a, na, b, nb, c, nc, d, nd) { this.tri(a, na, b, nb, c, nc); this.tri(a, na, c, nc, d, nd); }
  /** flat face from 3 or 4 points; `out` hints which way it faces */
  face(pts, out) {
    const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (out && n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = n.map(q => -q);
    for (let i = 1; i < pts.length - 1; i++) this.tri(a, n, pts[i], n, pts[i + 1], n);
  }

  /** Soft-edged box standing on y=0. */
  box(w, h, d, b = 0.04) {
    const H = [w / 2, h / 2, d / 2]; b = Math.min(b, H[0] * .95, H[1] * .95, H[2] * .95);
    const P = (s, a) => [0, 1, 2].map(i => s[i] * (i === a || !b ? H[i] : H[i] - b) + (i === 1 ? H[1] : 0));
    const N = (s, a) => [0, 1, 2].map(i => i === a ? s[i] : 0);
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const sa of [-1, 1]) {
        const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const s = []; s[a] = sa; s[u] = x; s[v] = y; return s; });
        this.quad(...q.flatMap(s => [P(s, a), N(s, a)]));
        if (b) for (const su of [-1, 1]) {
          const s0 = [], s1 = []; s0[a] = s1[a] = sa; s0[u] = s1[u] = su; s0[v] = -1; s1[v] = 1;
          this.quad(P(s0, a), N(s0, a), P(s1, a), N(s1, a), P(s1, u), N(s1, u), P(s0, u), N(s0, u));
        }
      }
    }
    if (b) for (let i = 0; i < 8; i++) {
      const s = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      this.tri(P(s, 0), N(s, 0), P(s, 1), N(s, 1), P(s, 2), N(s, 2));
    }
    return this;
  }

  /** Extrude an xy outline along z (centred). Neighbouring edges closer than `sm` degrees shade smoothly. */
  prism(poly, d, b = 0.04, sm = 35) {
    let area = 0; const L = poly.length;
    for (let i = 0; i < L; i++) { const a = poly[i], q = poly[(i + 1) % L]; area += a[0] * q[1] - q[0] * a[1]; }
    if (area < 0) poly = poly.slice().reverse();
    const en = poly.map((a, i) => { const q = poly[(i + 1) % L], l = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1; return [(q[1] - a[1]) / l, -(q[0] - a[0]) / l]; });
    const cs = Math.cos(sm * Math.PI / 180), z1 = d / 2 - b, ins = [];
    const vn = (i, e) => { const o = e === i ? (i + L - 1) % L : i, A = en[e], B = en[o]; return A[0] * B[0] + A[1] * B[1] > cs ? [A[0] + B[0], A[1] + B[1], 0] : [A[0], A[1], 0]; };
    for (let i = 0; i < L; i++) {
      const A = en[(i + L - 1) % L], B = en[i], k = 1 + A[0] * B[0] + A[1] * B[1], f = Math.min(1 / Math.max(k, .15), 3) * b;
      ins.push([poly[i][0] - (A[0] + B[0]) * f, poly[i][1] - (A[1] + B[1]) * f]);
    }
    for (let i = 0; i < L; i++) {
      const j = (i + 1) % L, a = poly[i], q = poly[j], na = vn(i, i), nb = vn(j, i);
      this.quad([a[0], a[1], -z1], na, [q[0], q[1], -z1], nb, [q[0], q[1], z1], nb, [a[0], a[1], z1], na);
      if (b) for (const s of [-1, 1]) this.quad([a[0], a[1], s * z1], na, [q[0], q[1], s * z1], nb, [ins[j][0], ins[j][1], s * d / 2], [0, 0, s], [ins[i][0], ins[i][1], s * d / 2], [0, 0, s]);
    }
    const cap = THREE.ShapeUtils.triangulateShape(ins.map(q => new THREE.Vector2(q[0], q[1])), []);
    for (const t of cap) for (const s of [-1, 1]) { const n = [0, 0, s], v = t.map(i => [ins[i][0], ins[i][1], s * d / 2]); this.tri(v[0], n, v[1], n, v[2], n); }
    return this;
  }

  /** Spin a [r,y] profile round y. */
  lathe(pr, seg = 12, sm = 50, a0 = 0, a1 = Math.PI * 2) {
    const L = pr.length, en = [], cs = Math.cos(sm * Math.PI / 180);
    for (let i = 0; i < L - 1; i++) { const dx = pr[i + 1][0] - pr[i][0], dy = pr[i + 1][1] - pr[i][1], l = Math.hypot(dx, dy) || 1; en.push([dy / l, -dx / l]); }
    const vn = (i, e) => { const o = e === i ? i - 1 : i, A = en[e], B = en[o]; return B && A[0] * B[0] + A[1] * B[1] > cs ? [A[0] + B[0], A[1] + B[1]] : A; };
    for (let k = 0; k < seg; k++) {
      const t0 = mix(a0, a1, k / seg), t1 = mix(a0, a1, (k + 1) / seg), c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
      for (let i = 0; i < L - 1; i++) {
        const [r0, y0] = pr[i], [r1, y1] = pr[i + 1], n0 = vn(i, i), n1 = vn(i + 1, i);
        this.quad([r0 * c0, y0, r0 * s0], [n0[0] * c0, n0[1], n0[0] * s0], [r1 * c0, y1, r1 * s0], [n1[0] * c0, n1[1], n1[0] * s0],
          [r1 * c1, y1, r1 * s1], [n1[0] * c1, n1[1], n1[0] * s1], [r0 * c1, y0, r0 * s1], [n0[0] * c1, n0[1], n0[0] * s1]);
      }
    }
    return this;
  }
  cyl(r0, r1, h, seg = 10, b = 0.03) {
    b = Math.min(b, h * .45, Math.max(r0, r1) * .8);
    const pr = [[0, 0], [Math.max(r0 - b, 0), 0], [r0, b], [r1, h - b], [Math.max(r1 - b, 0), h], [0, h]];
    return this.lathe(pr, seg, 50);
  }
  ball(r, seg = 10, rings = 6, ysq = 1) {
    const pr = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + Math.PI * i / rings; pr.push([Math.cos(a) * r, Math.sin(a) * r * ysq]); }
    return this.lathe(pr, seg, 180);
  }
  /** half ball sitting on y=0 */
  dome(r, h = r, seg = 10, rings = 4) {
    const pr = []; for (let i = 0; i <= rings; i++) { const a = Math.PI / 2 * i / rings; pr.push([Math.cos(a) * r, Math.sin(a) * h]); }
    return this.lathe(pr, seg, 180);
  }
  capsule(r, h, seg = 8, rings = 3) {
    const pr = [];
    for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / rings; pr.push([Math.cos(a) * r, r + Math.sin(a) * r]); }
    for (let i = 0; i <= rings; i++) { const a = Math.PI / 2 * i / rings; pr.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); }
    return this.lathe(pr, seg, 180);
  }
  /** round pipe along points; r may be a function of 0..1 */
  tube(pts, r, seg = 6, closed = false) {
    const L = pts.length, V = pts.map(p => new THREE.Vector3(...p)), rf = typeof r === 'function' ? r : () => r, rings = [];
    let up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < L; i++) {
      const a = V[closed ? (i + L - 1) % L : Math.max(i - 1, 0)], b = V[closed ? (i + 1) % L : Math.min(i + 1, L - 1)];
      const t = b.clone().sub(a).normalize(); if (Math.abs(t.dot(up)) > .97) up = Math.abs(t.x) < .8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      const x = up.clone().cross(t).normalize(), y = t.clone().cross(x); up = y; const R = rf(i / (L - 1 || 1)), ring = [];
      for (let k = 0; k < seg; k++) { const q = k / seg * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); ring.push([[V[i].x + n.x * R, V[i].y + n.y * R, V[i].z + n.z * R], [n.x, n.y, n.z]]); }
      rings.push(ring);
    }
    for (let i = 0; i < (closed ? L : L - 1); i++) for (let k = 0; k < seg; k++) {
      const A = rings[i], B = rings[(i + 1) % L], j = (k + 1) % seg; this.quad(...A[k], ...A[j], ...B[j], ...B[k]);
    }
    if (!closed) for (const [i, o] of [[0, 1], [L - 1, L - 2]]) {
      const n = V[i].clone().sub(V[o]).toArray(); for (let k = 1; k < seg - 1; k++) this.tri(rings[i][0][0], n, rings[i][k][0], n, rings[i][k + 1][0], n);
    }
    return this;
  }
  /** Smooth surface patch f(u,v)->[x,y,z] over given sample lists. `s` flips the normal. */
  patch(f, U, V, s = 1) {
    const P = U.map(u => V.map(v => f(u, v))), N = P.map((r, i) => r.map((_, j) => {
      const a = P[Math.max(i - 1, 0)][j], b = P[Math.min(i + 1, U.length - 1)][j], c = P[i][Math.max(j - 1, 0)], d = P[i][Math.min(j + 1, V.length - 1)];
      const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      const n = [(x[1] * y[2] - x[2] * y[1]) * s, (x[2] * y[0] - x[0] * y[2]) * s, (x[0] * y[1] - x[1] * y[0]) * s], l = Math.hypot(...n) || 1; return n.map(q => q / l);
    }));
    for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++)
      this.quad(P[i][j], N[i][j], P[i + 1][j], N[i + 1][j], P[i + 1][j + 1], N[i + 1][j + 1], P[i][j + 1], N[i][j + 1]);
    return this;
  }
  /** soft cushion: rounded square in plan, domed on top, standing on y=0 */
  pillow(w, h, d, n = 5) {
    const U = [-1, -.96, -.82, -.45, 0, .45, .82, .96, 1];
    return this.patch((u, v) => [w / 2 * u * Math.sqrt(1 - v * v * .16), h * Math.pow((1 - Math.abs(u) ** n) * (1 - Math.abs(v) ** n), .42), d / 2 * v * Math.sqrt(1 - u * u * .16)], U, U, -1);
  }
  /** Bring in another Geo through the current transform. */
  add(o) {
    const e = this.m.elements, f = this.nm.elements;
    for (let i = 0; i < o.p.length; i += 3) {
      const x = o.p[i], y = o.p[i + 1], z = o.p[i + 2], a = o.n[i], b = o.n[i + 1], c = o.n[i + 2];
      this.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const X = f[0] * a + f[3] * b + f[6] * c, Y = f[1] * a + f[4] * b + f[7] * c, Z = f[2] * a + f[5] * b + f[8] * c, l = Math.hypot(X, Y, Z) || 1;
      this.n.push(X / l, Y / l, Z / l); this.c.push(o.c[i], o.c[i + 1], o.c[i + 2]); this.g.push(o.g[i / 3]);
    }
    return this;
  }
  build() {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    b.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    b.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    b.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1));
    b.computeBoundingSphere(); b.userData.parts = this.parts;
    return b;
  }
}

/** Round the corners of an outline. r: number or per-corner list. */
export function roundPoly(pts, r, seg = 3) {
  const out = [], L = pts.length;
  pts.forEach((p, i) => {
    let R = Array.isArray(r) ? r[i] : r; if (!R) { out.push(p); return; }
    const a = pts[(i + L - 1) % L], b = pts[(i + 1) % L], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    R = Math.min(R, la * .48, lb * .48);
    const A = [p[0] + (a[0] - p[0]) / la * R, p[1] + (a[1] - p[1]) / la * R], B = [p[0] + (b[0] - p[0]) / lb * R, p[1] + (b[1] - p[1]) / lb * R];
    for (let k = 0; k <= seg; k++) { const t = k / seg, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  });
  return out;
}

/** Moves and repaints named vertex ranges of a built geometry on the CPU (doors, windows, sliding roof snow). */
export class Parts {
  constructor(geometry) {
    this.g = geometry; this.parts = geometry.userData.parts;
    this.p0 = geometry.attributes.position.array.slice(); this.n0 = geometry.attributes.normal.array.slice(); this.c0 = geometry.attributes.color.array.slice();
  }
  move(part, m) {
    const { a, n } = part, e = m.elements, P = this.g.attributes.position, N = this.g.attributes.normal, p = P.array, q = N.array, p0 = this.p0, n0 = this.n0;
    for (let i = a * 3, end = (a + n) * 3; i < end; i += 3) {
      const x = p0[i], y = p0[i + 1], z = p0[i + 2], u = n0[i], v = n0[i + 1], w = n0[i + 2];
      p[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      q[i] = e[0] * u + e[4] * v + e[8] * w; q[i + 1] = e[1] * u + e[5] * v + e[9] * w; q[i + 2] = e[2] * u + e[6] * v + e[10] * w;
    }
    this.touch(P, a, n); this.touch(N, a, n);
  }
  /** colour = own colour * lerp(off, on, k), glow = gl */
  paint(part, off, on, k, gl) {
    const C = this.g.attributes.color, G = this.g.attributes.glow, c = C.array, c0 = this.c0;
    const r = mix(off[0], on[0], k), g = mix(off[1], on[1], k), b = mix(off[2], on[2], k);
    for (let i = part.a; i < part.a + part.n; i++) { c[i * 3] = c0[i * 3] * r; c[i * 3 + 1] = c0[i * 3 + 1] * g; c[i * 3 + 2] = c0[i * 3 + 2] * b; G.array[i] = gl; }
    this.touch(C, part.a, part.n); this.touch(G, part.a, part.n);
  }
  touch(attr, a, n) { attr.addUpdateRange(a * attr.itemSize, n * attr.itemSize); attr.needsUpdate = true; }
}

const SLEEP = [.091, .117, .275];
/** Asleep, everything but snow belongs to one blue family. flood(0..1) pours the true colours back in. */
export class Sleeper {
  /** skip: vertex ranges that are painted by someone else; keep: glow stays on while asleep */
  constructor(geometry, skip = [], keep = false) {
    this.g = geometry; const C = geometry.attributes.color, G = geometry.attributes.glow, n = C.count, c = this.on = C.array.slice(); this.glow = G.array.slice(); this.keep = keep; this.off = new Float32Array(n * 3); const hold = new Uint8Array(n);
    for (const p of skip) hold.fill(1, p.a, p.a + p.n); this.ranges = []; for (let i = 0, a = -1; i <= n; i++) { const f = i < n && !hold[i]; if (f && a < 0) a = i; if (!f && a >= 0) { this.ranges.push([a, i]); a = -1; } }
    for (let i = 0; i < n; i++) { const r = c[i * 3], g = c[i * 3 + 1], b = c[i * 3 + 2], snow = b > .5 && b > r * 1.05, k = .42 + Math.sqrt(.3 * r + .59 * g + .11 * b); for (let q = 0; q < 3; q++) this.off[i * 3 + q] = snow ? c[i * 3 + q] : SLEEP[q] * k; }
    this.k = -1; this.flood(0);
  }
  flood(k) {
    if (k === this.k) return; this.k = k; const C = this.g.attributes.color, G = this.g.attributes.glow, c = C.array, g = G.array, a = this.off, b = this.on, w = this.keep ? 1 : k;
    for (const [i0, i1] of this.ranges) { for (let i = i0 * 3; i < i1 * 3; i++) c[i] = a[i] + (b[i] - a[i]) * k; for (let i = i0; i < i1; i++) g[i] = this.glow[i] * w; }
    C.addUpdateRange(0, c.length); G.addUpdateRange(0, g.length); C.needsUpdate = G.needsUpdate = true;
  }
}
