// Polygon helpers. Polygons are flat [x,z,x,z,...], implicitly closed.
export function signedArea(p) {
  let a = 0; const n = p.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return a / 2;
}
export function perimeter(p) {
  let s = 0; const n = p.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) s += Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1]);
  return s;
}
export function centroid(p) {
  let a = 0, cx = 0, cz = 0; const n = p.length, ox = p[0], oz = p[1];
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const x0 = p[j] - ox, z0 = p[j + 1] - oz, x1 = p[i] - ox, z1 = p[i + 1] - oz, c = x0 * z1 - x1 * z0;
    a += c; cx += (x0 + x1) * c; cz += (z0 + z1) * c;
  }
  if (Math.abs(a) < 1e-6) return [ox, oz];
  return [ox + cx / (3 * a), oz + cz / (3 * a)];
}
export function inside(p, x, z) {
  let c = false; const n = p.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const zi = p[i + 1], zj = p[j + 1];
    if ((zi > z) !== (zj > z) && x < (p[j] - p[i]) * (z - zi) / (zj - zi) + p[i]) c = !c;
  }
  return c;
}
export function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l > 1e-9 ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function distPoly(p, x, z) {
  let d = 1e9; const n = p.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) d = Math.min(d, distSeg(x, z, p[j], p[j + 1], p[i], p[i + 1]));
  return d;
}
// Returns t along ab at the crossing with cd, or -1.
export function cross(ax, az, bx, bz, cx, cz, dx, dz) {
  const rx = bx - ax, rz = bz - az, sx = dx - cx, sz = dz - cz, d = rx * sz - rz * sx;
  if (d > -1e-9 && d < 1e-9) return -1;
  const t = ((cx - ax) * sz - (cz - az) * sx) / d, u = ((cx - ax) * rz - (cz - az) * rx) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1;
}
// Cut away the smaller lobe at every self-crossing until the outline is simple.
export function simplify(p) {
  let guard = 24;
  outer: while (guard-- > 0) {
    const n = p.length / 2; if (n < 4) return p;
    for (let i = 0; i < n - 2; i++) for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const a = i * 2, b = ((i + 1) % n) * 2, c = j * 2, d = ((j + 1) % n) * 2;
      const t = cross(p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1], p[d], p[d + 1]);
      if (t < 0) continue;
      const x = p[a] + (p[b] - p[a]) * t, z = p[a + 1] + (p[b + 1] - p[a + 1]) * t;
      const inner = [x, z, ...p.slice(b, c + 2)], outerP = [...p.slice(0, a + 2), x, z, ...(d ? p.slice(d) : [])];
      p = Math.abs(signedArea(inner)) > Math.abs(signedArea(outerP)) ? inner : outerP;
      continue outer;
    }
    return p;
  }
  return p;
}
export function resample(p, count) {
  const n = p.length, L = perimeter(p), step = L / count, out = new Array(count * 2);
  let ax = p[0], az = p[1], acc = 0, k = 0;
  for (let e = 0; e < n / 2 && k < count; e++) {
    const i = ((e + 1) % (n / 2)) * 2, bx = p[i], bz = p[i + 1], l = Math.hypot(bx - ax, bz - az);
    while (k < count && acc + l >= k * step - 1e-9) {
      const t = l > 1e-9 ? (k * step - acc) / l : 0;
      out[k * 2] = ax + (bx - ax) * t; out[k * 2 + 1] = az + (bz - az) * t; k++;
    }
    acc += l; ax = bx; az = bz;
  }
  while (k < count) { out[k * 2] = p[0]; out[k * 2 + 1] = p[1]; k++; }
  return out;
}
// Taubin smoothing: rounds corners and the closing seam without shrinking the shape.
export function soften(p, rounds) {
  const n = p.length, q = new Array(n);
  for (let r = 0; r < rounds * 2; r++) {
    const k = r & 1 ? -0.52 : 0.5;
    for (let i = 0; i < n; i += 2) {
      const a = (i + n - 2) % n, b = (i + 2) % n;
      q[i] = p[i] + k * ((p[a] + p[b]) / 2 - p[i]); q[i + 1] = p[i + 1] + k * ((p[a + 1] + p[b + 1]) / 2 - p[i + 1]);
    }
    for (let i = 0; i < n; i++) p[i] = q[i];
  }
  return p;
}
// Raw trail loop -> clean outline (positive signed area) plus everything scoring needs.
export function cleanLoop(raw) {
  let p = [raw[0], raw[1]];
  for (let i = 2; i < raw.length; i += 2) if (Math.hypot(raw[i] - p[p.length - 2], raw[i + 1] - p[p.length - 1]) > 0.05) p.push(raw[i], raw[i + 1]);
  if (p.length < 8) return null;
  p = simplify(p); if (p.length < 8) return null;
  const L0 = perimeter(p), count = Math.max(24, Math.min(112, Math.round(L0 / 0.5)));
  p = soften(resample(p, count), 5);
  let area = signedArea(p); const winding = area > 0 ? 1 : -1;
  if (area < 0) { const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q; area = -area; }
  const L = perimeter(p), [cx, cz] = centroid(p);
  let r0 = 1e9, r1 = 0, rs = 0; for (let i = 0; i < p.length; i += 2) { const d = Math.hypot(p[i] - cx, p[i + 1] - cz); r0 = Math.min(r0, d); r1 = Math.max(r1, d); rs += d; }
  return { poly: new Float32Array(p), area, length: L, cx, cz, winding, circ: 4 * Math.PI * area / (L * L), round: r0 / r1, radius: Math.sqrt(area / Math.PI), rMean: rs / count, rMin: r0, rMax: r1 };
}
