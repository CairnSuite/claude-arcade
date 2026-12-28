// CPU side of a bloom: turns any drawn loop into a small field the shader can grow petals from.
// 64x64 texels: rg = cos,sin of the PHASE of the nearest outline point (arc length 0..1, crossing point = 0),
// b = signed distance to the outline in world units (+ inside), a = ribbon heat at that nearest point.
// Where opposite sides of the loop disagree about "nearest", length(rg) drops: that is the medial axis, the lit spine of a leaf.
export const N = 64, M = 96;
const U = new Float32Array(N * N), V = new Float32Array(N * N), D = new Float32Array(N * N), H = new Float32Array(N * N), T = new Float32Array(N * N), IN = new Uint8Array(N * N);
const out = new Float32Array(N * N * 4);

export function resample(poly, ox, oz, heats, heat = 0.4) {
  let n = poly.length >> 1;
  if (n > 2 && Math.hypot(poly[0] - poly[2 * n - 2], poly[1] - poly[2 * n - 1]) < 1e-3) n--;
  let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += poly[2 * i] * poly[2 * j + 1] - poly[2 * j] * poly[2 * i + 1]; }
  const rev = area < 0, P = i => { i = ((i % n) + n) % n; return rev ? n - 1 - i : i; };
  let st = 0, bd = 1e9; if (ox !== undefined && ox === ox) for (let i = 0; i < n; i++) { const d = Math.hypot(poly[2 * P(i)] - ox, poly[2 * P(i) + 1] - oz); if (d < bd) { bd = d; st = i; } }
  let len = 0; const cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const a = P(st + i), b = P(st + i + 1); len += Math.hypot(poly[2 * b] - poly[2 * a], poly[2 * b + 1] - poly[2 * a + 1]); cum[i + 1] = len; }
  let q = new Float32Array(M * 2), k = 0; const H = new Float32Array(M), hs = heats && heats.length >= n;
  for (let i = 0; i < M; i++) {
    const s = len * i / M; while (k < n - 1 && cum[k + 1] < s) k++;
    const f = (s - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]), a = P(st + k), b = P(st + k + 1);
    H[i] = hs ? Math.min(1, Math.max(0, heats[a] + (heats[b] - heats[a]) * f)) : heat;
    q[2 * i] = poly[2 * a] + (poly[2 * b] - poly[2 * a]) * f; q[2 * i + 1] = poly[2 * a + 1] + (poly[2 * b + 1] - poly[2 * a + 1]) * f;
  }
  for (let pass = 0; pass < 2; pass++) { // a wobbly hand still draws a smooth flower
    const t = new Float32Array(M * 2);
    for (let i = 0; i < M; i++) { const a = (i + M - 1) % M, b = (i + 1) % M; t[2 * i] = (q[2 * a] + 2 * q[2 * i] + q[2 * b]) / 4; t[2 * i + 1] = (q[2 * a + 1] + 2 * q[2 * i + 1] + q[2 * b + 1]) / 4; }
    q = t;
  }
  let per = 0; for (let i = 0; i < M; i++) { const b = (i + 1) % M; per += Math.hypot(q[2 * b] - q[2 * i], q[2 * b + 1] - q[2 * i + 1]); }
  return { pts: q, heats: H, len: per, area: Math.abs(area) / 2 };
}

export function solve(q, heats, margin) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < M; i++) { const x = q[2 * i], z = q[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  x0 -= margin; z0 -= margin; x1 += margin; z1 += margin;
  const ex = (x1 - x0) / N, ez = (z1 - z0) / N; let dmax = 0, pi = 0, pj = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + (i + 0.5) * ex, z = z0 + (j + 0.5) * ez; let best = 1e9, bs = 0, inside = 0;
    let ax = q[2 * M - 2], az = q[2 * M - 1];
    for (let k = 0; k < M; k++) {
      const bx = q[2 * k], bz = q[2 * k + 1], dx = bx - ax, dz = bz - az, px = x - ax, pz = z - az;
      let t = (px * dx + pz * dz) / (dx * dx + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = px - dx * t, qz = pz - dz * t, d = qx * qx + qz * qz; if (d < best) { best = d; bs = k - 1 + t; }
      if ((az > z) !== (bz > z) && x < dx * (z - az) / dz + ax) inside ^= 1;
      ax = bx; az = bz;
    }
    const o = j * N + i, d = Math.sqrt(best); IN[o] = inside; D[o] = inside ? d : -d; if (inside && d > dmax) { dmax = d; pi = i; pj = j; }
    const an = bs / M * Math.PI * 2; U[o] = Math.cos(an); V[o] = Math.sin(an); const k0 = (Math.floor(bs) + M) % M, f = bs - Math.floor(bs); H[o] = heats[k0] * (1 - f) + heats[(k0 + 1) % M] * f;
  }
  // pole: deepest point, refined between texels
  const at = (i, j) => D[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))], c = at(pi, pj), qf = (a, b) => { const k = a - 2 * c + b; return k < -1e-6 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - b) / k)) : 0; };
  const pole = [x0 + (pi + 0.5 + qf(at(pi - 1, pj), at(pi + 1, pj))) * ex, z0 + (pj + 0.5 + qf(at(pi, pj - 1), at(pi, pj + 1))) * ez];
  // soften the ridge so spines and echo rings are drawn with a brush, never with texels; near the line nothing moves
  const deep = 0.36 * dmax; for (let pass = 0; pass < 3; pass++) for (const F of [U, V, D, H]) {
    T.set(F); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = j * N + i; if (!IN[o]) continue; const k = Math.min(1, Math.max(0, (D[o] - deep) / (0.2 * dmax + 1e-6))); if (k <= 0) continue; const m = (T[o] * 4 + (T[o - 1] + T[o + 1] + T[o - N] + T[o + N]) * 2 + T[o - N - 1] + T[o - N + 1] + T[o + N - 1] + T[o + N + 1]) / 16; F[o] = T[o] + (m - T[o]) * k; } }
  for (let o = 0; o < N * N; o++) { out[4 * o] = U[o]; out[4 * o + 1] = V[o]; out[4 * o + 2] = D[o]; out[4 * o + 3] = H[o]; }
  return { data: out, x0, z0, ex, ez, dmax: Math.max(dmax, 0.2), pole, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
}
// bilinear lookup in the last solved loop: cos, sin, distance
const tmp = [0, 0, 0];
export function sampleLoop(s, x, z) {
  let fx = (x - s.x0) / s.ex - 0.5, fz = (z - s.z0) / s.ez - 0.5; const i = Math.max(0, Math.min(N - 2, Math.floor(fx))), j = Math.max(0, Math.min(N - 2, Math.floor(fz))); fx -= i; fz -= j;
  const o = j * N + i, a = (1 - fx) * (1 - fz), b = fx * (1 - fz), c = (1 - fx) * fz, d = fx * fz;
  tmp[0] = U[o] * a + U[o + 1] * b + U[o + N] * c + U[o + N + 1] * d; tmp[1] = V[o] * a + V[o + 1] * b + V[o + N] * c + V[o + N + 1] * d; tmp[2] = D[o] * a + D[o + 1] * b + D[o + N] * c + D[o + N + 1] * d;
  return tmp;
}
