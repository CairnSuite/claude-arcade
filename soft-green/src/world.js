// Shared world: grid constants, hole definition format, and the compiler that turns a definition into fields.
export const W = 20, L = 32, CELL = 0.125;
export const NX = W / CELL + 1, NZ = L / CELL + 1, N = NX * NZ;
export const X0 = -W / 2, Z0 = -L / 2;
export const BALL_R = 0.3, CUP_R = 0.46, WATER_Y = -0.3;
export const MATS = ['moss', 'clover', 'wheat', 'satin'];
// moss: holds its shape for ages. clover: tight and springy, throws Nod. wheat: tall and slow. satin: brushed flat, almost no friction.

/* Hole definition (every list is optional except tee, cup, paths)
{
  name, par, tee:[x,z], cup:[x,z],
  paths:  [ [[x,z,halfWidth], ...], ... ]        fairway = smooth union of tapered capsules
  bumps:  [ [x,z,r,h], ... ]                     round hills (h<0 = hollow)
  ridges: [ [x1,z1,x2,z2,width,h], ... ]
  tilt:   [sx,sz]                                overall slope, height per unit
  ponds:  [ [[x,z,r], ...], ... ]                water = smooth union of tapered capsules (one point = round pond)
  patches:[ {m:'moss', p:[[x,z,r], ...]}, ... ]
  stones: [ [x,z,r], ... ]   shrooms:[ [x,z,r], ... ] (bumpers)
  puffs:  [ [x,z], [x,z], [x,z] ]
  burrows:[ [x1,z1,x2,z2], ... ]                 in at 1, out at 2
  breath: [ [x,z,r,h,period,phase], ... ]        something asleep under the blanket: hills that rise and fall
  snails: [ {p:[[x,z],...], speed}, ... ]
  words:  [ {text,x,z,size}, ... ]               mown into the lawn
  slopes: true                                   where the lawn tips the stripes stop, and arrows mown into it point downhill
  hop:    { from, to, say }                      the ghost finger also draws the jump, from this z to that one, until the hole is first finished
  runup:  n                                      after a splash on the tee side, he goes back to a spot at least this far from the water
}*/

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const t = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - t * t * k * 0.25; };

export function capsule(x, z, a, b) { // signed distance to a tapered capsule
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - mix(a[2], b[2], t);
}
export function blobSDF(x, z, pts, k = 0.8) {
  if (pts.length === 1) return Math.hypot(x - pts[0][0], z - pts[0][1]) - pts[0][2];
  let d = 1e3;
  for (let i = 1; i < pts.length; i++) d = smin(d, capsule(x, z, pts[i - 1], pts[i]), k);
  return d;
}
export function noise2(x, z) { // smooth value noise, about -1..1
  const h = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), u = smooth(0, 1, x - i), v = smooth(0, 1, z - j);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v) * 2 - 1;
}

export function compile(def) {
  const base = new Float32Array(N), fair = new Float32Array(N), water = new Float32Array(N), mat = new Float32Array(N * 4);
  const seed = (def.cup[0] * 3.7 + def.cup[1] * 1.3 + def.tee[0]) * 5.1;
  const ponds = def.ponds || [], tilt = def.tilt || [0, 0];
  let minX = 9, maxX = -9, minZ = 15, maxZ = -15;
  for (const p of def.paths) for (const [x, z, r] of p) {
    minX = Math.min(minX, x - r); maxX = Math.max(maxX, x + r); minZ = Math.min(minZ, z - r); maxZ = Math.max(maxZ, z + r);
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL, n = j * NX + i;
    let f = 1e3; for (const p of def.paths) f = smin(f, blobSDF(x, z, p), 1.0);
    let w = 1e3; for (const p of ponds) w = smin(w, blobSDF(x, z, p), 0.6);
    fair[n] = clamp(f, -8, 8); water[n] = clamp(w, -8, 8);
    let y = x * tilt[0] + z * tilt[1];
    for (const [bx, bz, r, h] of def.bumps || []) { const d2 = ((x - bx) ** 2 + (z - bz) ** 2) / (r * r); if (d2 < 9) y += h * Math.exp(-d2 * 1.6); }
    for (const [x1, z1, x2, z2, rw, h] of def.ridges || []) { const d = Math.max(0, capsule(x, z, [x1, z1, 0], [x2, z2, 0])); y += h * Math.exp(-(d * d) / (rw * rw) * 1.6); }
    y += noise2(x * 0.45 + seed, z * 0.45) * 0.035;                                  // the lawn is never perfectly flat
    const out = Math.max(0, f);                                                      // pillowy banks hold Nod in
    y += 1.15 * smooth(-0.1, 2.4, out) + 0.22 * out * smooth(0.6, 3, out) * 0.5 + noise2(x * 0.5 - seed, z * 0.5 + 9) * 0.3 * smooth(1, 4, out);
    if (w < 0.7) y = mix(y, WATER_Y - 0.55, 1 - smooth(-0.55, 0.45, w));              // banks shelve into the pond
    const flat = 1 - smooth(CUP_R, 1.5, Math.hypot(x - def.cup[0], z - def.cup[1]));  // calm collar round the cup
    base[n] = y - flat * 0.05;
    for (const p of def.patches || []) {
      const e = 1 - smooth(-0.18, 0.18, blobSDF(x, z, p.p)), k = MATS.indexOf(p.m);
      mat[n * 4 + k] = Math.max(mat[n * 4 + k], e);
    }
  }
  return { def, base, fair, water, mat, hasWater: ponds.length > 0, bounds: { minX, maxX, minZ, maxZ } };
}

export function sample(f, x, z) { // bilinear, clamped
  const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((z - Z0) / CELL, 0, NZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * NX + i;
  return (f[n] * (1 - a) + f[n + 1] * a) * (1 - b) + (f[n + NX] * (1 - a) + f[n + NX + 1] * a) * b;
}
