// Turns a night's plan (levels.js) into a town: fields for the snow, homes, props, lamps, and the land around it.
import * as THREE from 'three';
import { Geo, Sleeper } from './geo.js';
import { clamp, lerp, smoothstep, mulberry32, fbm2, noise2, TAU } from './util.js';
import { makeHouse, makeLandmark, HOME_KINDS } from './houses.js';
import { PropField, propInfo, makeTrain, makeCrossing, garland } from './props.js';
import { makeItem, makePerson } from './folk.js';
import { paintGround } from './ground.js';

const CELL = 0.2, PI = Math.PI, CLEAR = 1.25; // CLEAR: elbow room the truck needs from anything it can bump
export const SURF = { grass: 0, asphalt: 1, cobble: 2, ice: 3, wood: 4 };

/* ---------- streets ---------- */
/** Smooth curve through the points, resampled about every half metre. */
export function smoothPath(pts, closed, sharp) {
  const L = pts.length, raw = [], at = i => pts[closed ? (i + L * 2) % L : clamp(i, 0, L - 1)];
  if (sharp) raw.push(...pts, ...(closed ? [pts[0]] : [])); else {
    for (let i = 0; i < (closed ? L : L - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let k = 0; k < 14; k++) { const t = k / 14, u = t * t, v = u * t; raw.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * v))); } }
    raw.push(closed ? raw[0] : pts[L - 1]);
  }
  let len = 0; const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const n = Math.max(2, Math.round(len / .5)), out = []; let j = 0;
  for (let i = 0; i <= n; i++) { const d = i / n * len; while (j < cum.length - 2 && cum[j + 1] < d) j++; const t = (d - cum[j]) / (cum[j + 1] - cum[j] || 1); out.push([lerp(raw[j][0], raw[j + 1][0], t), lerp(raw[j][1], raw[j + 1][1], t)]); }
  return { pts: out, len, closed: !!closed };
}
/** position and heading at 0..1 along a street */
export function along(road, t) {
  const P = road.pts, n = P.length - 1, f = clamp(t) * n, i = Math.min(f | 0, n - 1), a = P[i], b = P[i + 1], k = f - i, p = P[Math.max(i - 1, 0)], q = P[Math.min(i + 2, n)];
  return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), h: Math.atan2(q[0] - p[0], -(q[1] - p[1])) };
}
/** Distance in metres to the nearest marked cell (two-pass chamfer). */
function distanceTo(src, N, test = v => v) {
  const d = new Float32Array(N * N), B = 1e6, D = Math.SQRT2; for (let i = 0; i < d.length; i++) d[i] = test(src[i]) ? 0 : B;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * N + i; let v = d[a]; if (i) v = Math.min(v, d[a - 1] + 1); if (j) { v = Math.min(v, d[a - N] + 1); if (i) v = Math.min(v, d[a - N - 1] + D); if (i < N - 1) v = Math.min(v, d[a - N + 1] + D); } d[a] = v; }
  for (let j = N - 1; j >= 0; j--) for (let i = N - 1; i >= 0; i--) { const a = j * N + i; let v = d[a]; if (i < N - 1) v = Math.min(v, d[a + 1] + 1); if (j < N - 1) { v = Math.min(v, d[a + N] + 1); if (i) v = Math.min(v, d[a + N - 1] + D); if (i < N - 1) v = Math.min(v, d[a + N + 1] + D); } d[a] = v; }
  for (let i = 0; i < d.length; i++) d[i] *= CELL; return d;
}

/* ---------- the plan: everything about a town except its looks ---------- */
class Plan {
  constructor(def) {
    this.def = def; const size = this.size = def.size, N = this.N = Math.round(size / CELL); this.half = size / 2; this.rng = mulberry32(def.seed || 1);
    this.road = new Uint8Array(N * N); this.surface = new Uint8Array(N * N); this.solid = new Uint8Array(N * N); this.section = new Uint8Array(N * N).fill(255); this.owner = new Uint8Array(N * N).fill(255); this.colliders = []; this.areaAt = new Uint8Array(N * N); this.overlap = this.clash = 0; this.lastObj = null; this.bound = this.half - 2.4;
    const own = [...(def.homes || []), ...(def.landmarks || [])].filter(o => o.with == null); this.ownId = k => own.findIndex(o => o.k === k || o.label === k);
    this.streets = (def.streets || []).map(s => ({ w: 6, surface: 'asphalt', ...s, ...smoothPath(s.pts, s.closed, s.sharp) })); this.areas = def.areas || [];
    for (const s of this.streets) for (const p of s.pts) this.disc(p[0], p[1], s.w / 2, a => { if (!this.road[a]) { this.road[a] = 1; this.surface[a] = SURF[s.surface]; } });
    for (const a of this.areas) this.shape(a, i => { if (a.off) { this.road[i] = 0; this.surface[i] = SURF[a.surface] ?? 0; return; } this.areaAt[i] = 1; if (a.must !== false) this.road[i] = 1; this.surface[i] = SURF[a.surface]; if (a.own) this.owner[i] = this.ownId(a.own); });
  }
  idx(x, z) { const i = Math.floor((x + this.half) / CELL), j = Math.floor((z + this.half) / CELL); return i < 0 || j < 0 || i >= this.N || j >= this.N ? -1 : j * this.N + i; }
  cell(a) { return [(a % this.N + .5) * CELL - this.half, ((a / this.N | 0) + .5) * CELL - this.half]; }
  distance(mask) { return distanceTo(mask, this.N); }
  disc(x, z, r, fn) { const N = this.N, h = this.half, i0 = Math.max(0, Math.floor((x - r + h) / CELL)), i1 = Math.min(N - 1, Math.floor((x + r + h) / CELL)), j0 = Math.max(0, Math.floor((z - r + h) / CELL)), j1 = Math.min(N - 1, Math.floor((z + r + h) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (i + .5) * CELL - h - x, dz = (j + .5) * CELL - h - z; if (dx * dx + dz * dz <= r * r) fn(j * N + i); } }
  /** circle {x,z,r}, ellipse {x,z,rx,rz} or rounded box {x,z,hw,hd,rot,round}; wobble makes ponds natural */
  shape(s, fn, grow = 0) {
    const R = s.r || Math.max(s.rx || 0, s.rz || 0) || Math.hypot(s.hw, s.hd), c = Math.cos(s.rot || 0), n = Math.sin(s.rot || 0);
    this.disc(s.x, s.z, R * 1.2 + grow, a => { const [x, z] = this.cell(a), dx = x - s.x, dz = z - s.z, lx = dx * c + dz * n, lz = -dx * n + dz * c; if (insideShape(s, lx, lz, grow)) fn(a); });
  }
  /** centre and heading for a building whose front is `front` metres ahead of its origin */
  site(o, front) { if (o.on == null) return { x: o.x, z: o.z, rot: (o.rot || 0) * PI / 180 }; const s = this.streets.find(q => q.id === o.on) || this.streets[o.on], p = along(s, o.at), side = o.side || 1, n = p.h + side * PI / 2, d = s.w / 2 + (o.set ?? 2.1) + front; return { x: p.x + Math.sin(n) * d, z: p.z - Math.cos(n) * d, rot: n + PI }; }
  hillSite(h) { if (!h || h.on == null) return h || null; const s = this.streets.find(q => q.id === h.on), p = along(s, h.at), n = p.h + (h.side || 1) * PI / 2, d = s.w / 2 + .9 + h.r; return { x: p.x + Math.sin(n) * d, z: p.z - Math.cos(n) * d, r: h.r, target: h.target }; }
  foot(f, x, z, rot, obj, kind) {
    const c = Math.cos(rot), s = Math.sin(rot), wx = x + (f.x || 0) * c - (f.z || 0) * s, wz = z + (f.x || 0) * s + (f.z || 0) * c;
    const fill = a => { if (this.solid[a] && this.lastObj !== obj) this.clash++; this.solid[a] = 1; if (this.road[a]) { if (this.areaAt[a]) { this.road[a] = 0; } else this.overlap++; } };
    if (f.r) { this.disc(wx, wz, f.r, fill); this.colliders.push({ shape: 'circle', x: wx, z: wz, r: f.r + .05, kind, obj }); this.lastObj = obj; return; }
    this.disc(wx, wz, Math.hypot(f.hw, f.hd), a => { const [px, pz] = this.cell(a), dx = px - wx, dz = pz - wz; if (Math.abs(dx * c + dz * s) <= f.hw && Math.abs(-dx * s + dz * c) <= f.hd) fill(a); });
    this.colliders.push({ shape: 'box', x: wx, z: wz, hw: f.hw + .05, hd: f.hd + .05, rot: -rot, kind, obj }); this.lastObj = obj;
  }
  /** Cuts the streets into stretches a plow finishes in one go: slices straight across a street, wedges of a square or pond.
   *  Each stretch belongs to a home; the first home gets just the one ahead of the plow, so a door opens early. */
  share(homes, spawn) {
    const N = this.N, n2 = N * N, road = this.road, patch = this.patch = new Uint8Array(n2).fill(255), low = new Float32Array(n2).fill(1e9), long = this.def.stretch || 14; let count = 0;
    for (const s of this.streets) { const n = Math.max(1, Math.round(s.len / long)), m = s.pts.length - 1, two = s.drive || s.w < 5 ? 1 : 2; let cut = 0, whole = -1; // on the street the plow starts from, a stretch begins just ahead of the blade
      if (s.id === this.def.spawn?.on) { let b = 0, l = 1e9; s.pts.forEach(([x, z], k) => { const d = Math.hypot(x - spawn.x, z - spawn.z); if (d < l) { l = d; b = k; } }); cut = ((b / m + (this.def.spawn.flip ? -1 : 1) * 3 / s.len) * n % 1 + 1) % 1; whole = Math.floor((b / m + (this.def.spawn.flip ? -1 : 1) * 5.5 / s.len) * n - cut + 1); if (s.closed) whole = (whole + n) % n; }
      s.pts.forEach(([x, z], k) => { let slice = Math.floor(k / m * n - cut + 1); if (s.closed) slice %= n; const h = along(s, k / m).h; this.disc(x, z, s.w / 2, a => { if (!road[a] || this.areaAt[a]) return; const [px, pz] = this.cell(a), d = (px - x) ** 2 + (pz - z) ** 2; if (d < low[a]) { low[a] = d; patch[a] = count + slice * two + (two > 1 && slice !== whole && (px - x) * Math.cos(h) + (pz - z) * Math.sin(h) > 0 ? 1 : 0); } }); }); count += (n + 2) * two; } // each side of a street is its own stretch, so one good pass lights the lamps along it; the first is a whole one
    for (const A of this.areas) { if (A.off) continue; // a few rounds of k-means give even wedges round whatever stands in the middle
      const cells = []; this.shape(A, a => { if (road[a] && this.areaAt[a] && patch[a] === 255) cells.push(a); }); if (!cells.length) continue; const k = Math.max(1, Math.round(cells.length * CELL * CELL / 50)), c = Array.from({ length: k }, (_, i) => { const q = (i + .5) / k * TAU, r = A.r || A.rx || A.hw, r2 = A.r || A.rz || A.hd; return [A.x + Math.cos(q) * r * .6, A.z + Math.sin(q) * r2 * .6]; });
      for (let it = 0; it < 7; it++) { const sum = c.map(() => [0, 0, 0]); for (const a of cells) { const [x, z] = this.cell(a); let b = 0, l = 1e9; c.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d < l) { l = d; b = i; } }); patch[a] = count + b; sum[b][0] += x; sum[b][1] += z; sum[b][2]++; } sum.forEach((q, i) => { if (q[2]) c[i] = [q[0] / q[2], q[1] / q[2]]; }); } count += k; }
    // slivers join the neighbour they share the longest edge with
    const size = new Int32Array(count), edge = () => { const E = Array.from({ length: count }, () => new Map()); for (let a = 0; a < n2; a++) { const p = patch[a]; if (p === 255) continue; for (const d of [1, N]) { const q = patch[a + d]; if (q !== undefined && q !== 255 && q !== p) { E[p].set(q, (E[p].get(q) || 0) + 1); E[q].set(p, (E[q].get(p) || 0) + 1); } } } return E; };
    for (let guard = 0; guard < 40; guard++) { size.fill(0); for (let a = 0; a < n2; a++) if (patch[a] !== 255) size[patch[a]]++; const E = edge(); let small = -1; for (let i = 0; i < count; i++) if (size[i] && size[i] < 500 && E[i].size && (small < 0 || size[i] < size[small])) small = i; if (small < 0) break; const to = [...E[small]].sort((a, b) => b[1] - a[1])[0][0]; for (let a = 0; a < n2; a++) if (patch[a] === small) patch[a] = to; }
    const map = new Int16Array(count).fill(-1), P = this.patches = []; for (let a = 0; a < n2; a++) { const p = patch[a]; if (p === 255) { road[a] = 0; continue; } if (map[p] < 0) { map[p] = P.length; P.push({ id: P.length, home: -1, cells: 0, cx: 0, cz: 0, lights: [], first: false, wide: 0 }); } const q = P[patch[a] = map[p]], [x, z] = this.cell(a); q.cells++; q.wide += this.areaAt[a]; q.cx += x; q.cz += z; } for (const q of P) { q.cx /= q.cells; q.cz /= q.cells; q.wide = q.wide > q.cells / 2; }
    count = P.length; const E = edge(), area = homes.map(() => 0), seat = homes.map(() => null), give = (q, id) => { q.home = id; area[id] += q.cells; seat[id] ||= q; };
    homes.forEach((h, id) => { if (this.owner.includes(id)) for (const q of P) { let n = 0; for (let a = 0; a < n2; a++) if (patch[a] === q.id && this.owner[a] === id) n++; if (n > q.cells * .5) give(q, id); } });
    const near = (x, z, free) => { let b = null, l = 1e9; for (let a = 0; a < n2; a++) if (patch[a] !== 255 && (!free || P[patch[a]].home < 0)) { const [cx, cz] = this.cell(a), d = (cx - x) ** 2 + (cz - z) ** 2; if (d < l) { l = d; b = P[patch[a]]; } } return b; };
    // the first home: whichever door the plow meets first gets the stretch right ahead of it, and no other
    let first = -1, l = 1e9; homes.forEach((h, id) => { if (seat[id]) return; const dx = h.door.x - spawn.x, dz = h.door.z - spawn.z, d = Math.hypot(dx, dz), ahead = (dx * Math.sin(spawn.h) - dz * Math.cos(spawn.h)) / (d || 1), v = d * (2.4 - 1.4 * ahead); if (v < l) { l = v; first = id; } });
    const here = near(spawn.x + Math.sin(spawn.h) * 5.5, spawn.z - Math.cos(spawn.h) * 5.5, true); if (here && first >= 0) give(here, first); this.first = first;
    homes.forEach((h, id) => { if (!seat[id]) { const q = near(h.door.x, h.door.z, true); if (q) give(q, id); } });
    while (true) { let b = null, bh = -1, bv = 1e9; for (const q of P) if (q.home < 0) for (const n of E[q.id].keys()) { const id = P[n].home; if (id < 0 || id === first) continue; const v = area[id] + Math.hypot(q.cx - seat[id].cx, q.cz - seat[id].cz) * 60; if (v < bv) { bv = v; b = q; bh = id; } } if (!b) break; give(b, bh); }
    for (const q of P) if (q.home < 0) { let b = 0, l2 = 1e9; homes.forEach((h, id) => { const d = Math.hypot(h.x - q.cx, h.z - q.cz) + (id === first ? 99 : 0); if (d < l2) { l2 = d; b = id; } }); give(q, b); }
    for (const q of P) q.first = q.home === first;
    for (let a = 0; a < n2; a++) this.section[a] = patch[a] === 255 ? 255 : P[patch[a]].home;
  }
  /** Where the truck's centre can get to, starting from the spawn. */
  reach(spawn) {
    const N = this.N, block = new Uint8Array(N * N), lim = this.bound; for (const c of this.colliders) { const r = c.shape === 'box' ? Math.hypot(c.hw, c.hd) + CLEAR : c.r + CLEAR, cr = Math.cos(c.rot || 0), sr = Math.sin(c.rot || 0); this.disc(c.x, c.z, r, a => { if (c.shape === 'circle') { block[a] = 1; return; } const [x, z] = this.cell(a), dx = x - c.x, dz = z - c.z, lx = dx * cr - dz * sr, lz = dx * sr + dz * cr; if (Math.hypot(Math.max(0, Math.abs(lx) - c.hw), Math.max(0, Math.abs(lz) - c.hd)) < CLEAR) block[a] = 1; }); }
    const seen = new Uint8Array(N * N), s = this.idx(spawn.x, spawn.z); let q = [s]; seen[s] = 1; while (q.length) { const nx = []; for (const a of q) for (const d of [1, -1, N, -N]) { const b = a + d; if (b < 0 || b >= N * N || seen[b] || block[b]) continue; const [x, z] = this.cell(b); if (Math.abs(x) > lim || Math.abs(z) > lim) continue; seen[b] = 1; nx.push(b); } q = nx; }
    return seen;
  }
}
export function insideShape(s, lx, lz, grow = 0) {
  if (s.r) return Math.hypot(lx, lz) <= s.r + grow; if (s.rx) { const a = Math.atan2(lz / s.rz, lx / s.rx), w = 1 + (s.wobble || 0) * (Math.sin(a * 3 + 1) * .6 + Math.sin(a * 5 + 2.4) * .4); return Math.hypot(lx / (s.rx * w + grow), lz / (s.rz * w + grow)) <= 1; }
  const r = s.round ?? 1.2, qx = Math.abs(lx) - (s.hw + grow - r), qz = Math.abs(lz) - (s.hd + grow - r); return Math.min(Math.max(qx, qz), 0) + Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) <= r;
}

/** How much of the truck a building stands in front of as the night begins, 0..1, seen from where the camera hangs. */
const SEEN = new THREE.Vector3(Math.sin(31 * PI / 180) * Math.cos(49 * PI / 180), Math.sin(49 * PI / 180), Math.cos(31 * PI / 180) * Math.cos(49 * PI / 180));
function hidden(L) {
  const { x, z, h } = L.spawn, s = Math.sin(h), c = Math.cos(h), ray = new THREE.Raycaster(), from = new THREE.Vector3(), walls = L.houses.map(q => q.mesh); let n = 0; L.group.updateMatrixWorld(true);
  for (const a of [-1.6, 0, 1.6]) for (const b of [-.8, .8]) for (const y of [.5, 1.4]) { ray.set(from.set(x + s * a + c * b, y, z - c * a + s * b), SEEN); if (ray.intersectObjects(walls, false).length) n++; }
  return n / 12;
}
/** Lists everything wrong with a level; an empty list means every street, item and hill can be played. */
export function checkLevel(L) {
  const bad = []; if (!L.reachMap) return bad; if (hidden(L) > .3) bad.push('the plow starts behind a building');
  const { N, road, solid, section, reachMap: R, plan: P } = L; const near = new Float32Array(distanceTo(R, N)); let lost = 0; const blocked = P.overlap;
  for (let i = 0; i < N * N; i++) if (road[i]) { if (near[i] > 1.5) lost++; if (section[i] === 255) bad.push('road cell without a home'), i = N * N; }
  if (blocked > 6) bad.push(`${blocked} street cells inside buildings`); if (P.clash > 3) bad.push('buildings overlap'); if (lost > 12) bad.push(`${lost} street cells out of reach`);
  for (const s of L.sections) if (s.cells < 200) bad.push(`section ${s.id} ${s.label} has ${s.cells} cells`);
  if (L.def.streets?.length && L.hill) { const i = P.idx(L.hill.x, L.hill.z); if (near[i] > 1) bad.push('hill lot out of reach'); let r = 0, c = 0; P.disc(L.hill.x, L.hill.z, L.hill.r, a => { r += road[a]; c += solid[a]; }); if (r) bad.push(`hill overlaps ${r} street cells`); if (c) bad.push('hill overlaps a building'); if (P.rd[i] - L.hill.r > 2.6) bad.push('hill lot is far from the street'); }
  for (const it of L.items) if (near[P.idx(it.x, it.z)] > .9 || road[P.idx(it.x, it.z)]) bad.push(`item ${it.kind} out of reach`);
  for (const c of L.colliders) if (c.kind !== 'house' && c.kind !== 'edge') { const i = P.idx(c.x, c.z); if (i >= 0 && road[i]) bad.push(`${c.kind} stands on the street`); } if (L.items.length < (L.def.items?.length || 0)) bad.push('an item found no place');
  return bad;
}

/* ---------- the town ---------- */
export function buildLevel(def, R) {
  const P = new Plan(def), { N, size, half, rng, road, solid, surface } = P, group = new THREE.Group(), mat = R.makeMaterial({}), D = def.depth ?? .45, hill = P.hillSite(def.hill);
  const houses = [], specs = [...(def.homes || []), ...(def.landmarks || [])];
  specs.forEach((o, i) => {
    const r = mulberry32((def.seed || 1) * 131 + i * 17 + 5), h = o.k ? makeLandmark(o.k, r, R, mat) : makeHouse(o.v ?? HOME_KINDS[(i * 3 + (def.seed || 0)) % HOME_KINDS.length], r, R, o.pal ?? i + (def.seed || 0), mat), front = -Math.min(...h.b.foot.map(f => (f.z || 0) - (f.hd || f.r))), s = P.site(o, front);
    h.place(s.x, s.z, s.rot); h.sectionId = i; h.label = o.label || (o.k ? { bakery: 'Bakery', fountain: 'Fountain', clocktower: 'Clock Tower', lighthouse: 'Lighthouse', station: 'Station', gazebo: 'Gazebo', school: 'School', greenhouse: 'Greenhouse' }[o.k] : `No. ${i + 1}`); h.lone = o.with != null; h.withId = o.with;
    for (const f of h.b.foot) P.foot(f, s.x, s.z, s.rot, h, 'house'); group.add(h.group); houses.push(h);
  });
  const sp = def.spawn?.on != null ? along(P.streets.find(s => s.id === def.spawn.on) || P.streets[def.spawn.on], def.spawn.at) : def.spawn, spawn = { x: sp.x, z: sp.z, h: def.spawn.flip ? sp.h + PI : def.spawn.h ?? sp.h };
  const owners = houses.filter(h => !h.lone); owners.forEach((h, i) => { h.sectionId = i; }); if (def.streets?.length) P.share(owners, spawn); P.rd = distanceTo(road, N); const sd = distanceTo(solid, N), rd = P.rd;
  for (const h of houses) if (h.lone) { const f = typeof h.withId === 'number' ? houses[h.withId] : houses.find(q => q.kind === h.withId); (f.friends ||= []).push(h); } // some buildings wake with a neighbour
  const sections = (def.streets?.length ? owners : []).map((h, id) => ({ id, label: h.label, cells: 0, cx: 0, cz: 0, house: h, patches: (P.patches || []).filter(q => q.home === id).map(q => q.id) })); for (let i = 0; i < N * N; i++) { const s = sections[P.section[i]]; if (s) { const [x, z] = P.cell(i); s.cells++; s.cx += x; s.cz += z; } } for (const s of sections) { s.cx /= s.cells || 1; s.cz /= s.cells || 1; }

  /* --- props --- */
  const field = new PropField(mat), taken = [], lamps = [], stakes = [], extra = new Geo(), track = def.track;
  const ok = (x, z, r, need = .6) => { const i = P.idx(x, z); if (i < 0 || rd[i] < need || sd[i] < r + .3) return false; if (hill && Math.hypot(x - hill.x, z - hill.z) < hill.r + r + .5) return false; if (Math.hypot(x - spawn.x, z - spawn.z) < 3) return false; if (track && Math.abs(z - track.z) < 2.4 + r) return false; for (const t of taken) if (Math.hypot(t.x - x, t.z - z) < t.r + r) return false; for (const h of houses) if (Math.hypot(h.door.x - x, h.door.z - z) < 1.3 + r) return false; return true; };
  const put = (kind, x, z, h = 0, s = 1, pad = .5, solidIt = true) => { const it = field.add(kind, x, z, h, s), r = propInfo(kind).r; if (r && solidIt) P.colliders.push(Array.isArray(r) ? { shape: 'box', x, z, hw: r[0] * s, hd: r[1] * s, rot: -h, kind, obj: it } : { shape: 'circle', x, z, r: r * s, kind, obj: it }); taken.push({ x, z, r: (Array.isArray(r) ? Math.max(...r) * .8 : r || .2) * s + pad }); return it; };
  const lampAt = (kind, x, z, h, k = 1) => { const [lx, ly, lz, rad, I] = propInfo(kind).light, c = Math.cos(h), s = Math.sin(h); const it = put(kind, x, z, h, 1, .7), L = { x: x + lx * c - lz * s, z: z + lx * s + lz * c, h: ly, color: def.lampColor || '#ffb35c', radius: rad, intensity: 0, full: I * k, street: true }; it.lamp = L; L.prop = it; lamps.push(L); };
  for (const p of def.props || []) put(p.k, p.x, p.z, (p.rot || 0) * PI / 180, p.s || 1, p.pad ?? .4, p.solid !== false);
  // paths from door to street stay free of clutter
  const walks = houses.filter(h => h.b.doors.length).map(h => { let b = null, low = 1e9; const f = [Math.sin(h.rot), -Math.cos(h.rot)]; for (let d = 0; d < 9; d += .2) { const x = h.door.x + f[0] * d, z = h.door.z + f[1] * d, i = P.idx(x, z); if (i >= 0 && road[i]) { b = [x, z]; low = d; break; } } return b && { a: [h.door.x - f[0] * .4, h.door.z - f[1] * .4], b, len: low, h: h.rot, kind: h.kind }; }).filter(Boolean);
  for (const w of walks) for (let d = 0; d <= w.len; d += .7) taken.push({ x: lerp(w.a[0], w.b[0], d / (w.len || 1)), z: lerp(w.a[1], w.b[1], d / (w.len || 1)), r: .6 });

  const style = def.lamp || 'lampA'; for (const p of def.lamps || []) lampAt(p.k || style, p.x, p.z, (p.rot || 0) * PI / 180, p.i);
  if (def.lampEvery !== 0) for (const s of P.streets) { const n = Math.max(1, Math.round(s.len / (def.lampEvery || 11.5))); for (let i = 0; i < n; i++) for (let side = i % 2 ? 1 : -1, tries = 0; tries < 6; tries++) { const p = along(s, (i + .5 + (tries >> 1) * .16) / n), q = side * (tries & 1 ? -1 : 1), a = p.h + q * PI / 2, d = s.w / 2 + .75, x = p.x + Math.sin(a) * d, z = p.z - Math.cos(a) * d; if (ok(x, z, .4, .5) && !lamps.some(l => Math.hypot(l.x - x, l.z - z) < 7)) { lampAt(style, x, z, a + PI); break; } } }
  // bright stakes show the street's edge under the snow
  if (def.stakes !== false) for (const s of P.streets) for (let d = 1.5; d < s.len; d += 4.2) for (const q of [-1, 1]) { const p = along(s, d / s.len), a = p.h + q * PI / 2, r = s.w / 2 + .34, x = p.x + Math.sin(a) * r, z = p.z - Math.cos(a) * r, i = P.idx(x, z); if (i < 0 || rd[i] < .15 || sd[i] < .4 || (hill && Math.hypot(x - hill.x, z - hill.z) < hill.r + .3) || (track && Math.abs(z - track.z) < 2.6) || taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r)) continue; stakes.push(field.add('stake', x, z, rng() * 6, D > .8 ? 1.35 : 1)); }
  if (hill) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = hill.x + Math.cos(a) * (hill.r + .3), z = hill.z + Math.sin(a) * (hill.r + .3), j = P.idx(x, z); if (j >= 0 && rd[j] > 1.6 && sd[j] > .5) stakes.push(field.add('stake', x, z, 0, 1.2)); }

  /* --- lost things --- */
  const behind = (x, z) => { for (let d = 1; d < 6; d += .7) { const i = P.idx(x + .515 * d, z + .857 * d); if (i >= 0 && sd[i] < .4) return true; } return false; }; // a glint must never hide behind a building
  const items = []; (def.items || []).forEach((o, k) => {
    const kind = o.kind || o; let x = o.x, z = o.z; if (x == null) { let best = -1; for (let t = 0; t < 900; t++) { const px = (rng() - .5) * (size - 11), pz = (rng() - .5) * (size - 11), i = P.idx(px, pz); if (rd[i] < 1.7 || rd[i] > 6.5 || !ok(px, pz, .9, 1.5) || behind(px, pz)) continue; let q = Math.min(...items.map(it => Math.hypot(it.x - px, it.z - pz)), 40) - Math.abs(rd[i] - 3) * 1.5 + Math.min(Math.hypot(px - spawn.x, pz - spawn.z), 20) * .3; if (q > best) { best = q; x = px; z = pz; } } }
    if (x == null) return; const mesh = makeItem(kind, R, mat); mesh.position.set(x, .03, z); mesh.rotation.set(0, rng() * 6.28, .16); group.add(mesh); items.push({ id: k, kind, x, z, mesh }); taken.push({ x, z, r: 1.7 });
  });

  /* --- furniture and trees, by simple rules --- */
  const beside = (kind, n, off, turn = PI, need = .45) => { for (let k = 0, t = 0; k < n && t < 60; t++) { const s = P.streets[rng() * P.streets.length | 0]; if (!s) return; const p = along(s, rng()), a = p.h + (rng() < .5 ? 1 : -1) * PI / 2, d = s.w / 2 + off, x = p.x + Math.sin(a) * d, z = p.z - Math.cos(a) * d; if (ok(x, z, .6, need)) { put(kind, x, z, a + turn, 1, .8); k++; } } };
  const F = { bench: 2, bin: 1, hydrant: 1, letterbox: 1, signpost: 1, snowman: 1, logs: 1, crate: 0, barrel: 0, rock: 2, ...def.dress }; beside('bench', F.bench, 1.1); beside('bin', F.bin, .95); beside('hydrant', F.hydrant, .7); beside('letterbox', F.letterbox, .8); beside('signpost', F.signpost, .95, 0);
  for (const h of houses) { if (h.b.doors.length === 0 || h.kind === 'station') continue; const k = rng(), kind = k < .3 ? 'picket' : k < .45 ? 'hedge' : k < .55 ? 'rail' : null; if (!kind) continue; const c = Math.cos(h.rot), s = Math.sin(h.rot), fz = -Math.min(...h.b.foot.map(f => (f.z || 0) - (f.hd || f.r))) + 1.35; for (const sd2 of [-1, 1]) for (let i = 0; i < 1 + (rng() < .5); i++) { const lx = sd2 * (2.9 + i * 2.02), x = h.x + lx * c + fz * s, z = h.z + lx * s - fz * c; if (ok(x, z, .7, .55)) put(kind, x, z, h.rot, 1, .1); } }
  const scatter = (kinds, n, r, need, pad, smin, smax, zone) => { for (let k = 0, t = 0; k < n && t < n * 14; t++) { const x = (rng() - .5) * (size - 1), z = (rng() - .5) * (size - 1), e = half - Math.max(Math.abs(x), Math.abs(z)), i = P.idx(x, z); if (zone && !zone(e, x, z, i)) continue; const s = lerp(smin, smax, rng()); if (!ok(x, z, r * s, need)) continue; put(kinds[rng() * kinds.length | 0], x, z, rng() * TAU, s, pad); k++; } };
  scatter(['snowman'], F.snowman, .5, 1.4, 1.2, .95, 1.1, (e, x, z, i) => e > 6 && rd[i] < 5); scatter(['logs'], F.logs, .8, 1.4, 1, 1, 1, (e, x, z, i) => sd[i] < 2.4 && rd[i] > 2); scatter(['rock'], F.rock, .6, 1.5, 1.2, .7, 1.3); scatter(['crate', 'barrel'], F.crate + F.barrel, .4, 1.1, .5, .9, 1.1);
  const T = def.trees || {}, dry = z => !(def.sea && z < 4), sea = def.sea ? x => x > -half + 7.5 : () => true;
  scatter(T.kinds || ['pineA', 'pineB', 'pineC', 'pineS', 'bareA'], T.inner ?? 16, .5, 1.5, 1.25, .75, 1.1, (e, x) => e > 5 && sea(x)); // south yards stay low so the street is never hidden
  scatter(T.edge || ['pineA', 'pineB', 'pineC', 'pineA'], Math.round(size * (T.rim ?? 1.15)), .55, 1.6, .62, .8, 1.25, (e, x) => e < 4.6 && e > .4 && sea(x));

  /* --- what is special about this night --- */
  for (const g of def.garlands || []) { const [x1, z1, x2, z2, kind = 'flags', y = 3.2] = g; for (const [x, z] of [[x1, z1], [x2, z2]]) { extra.ink('#6b4a3c').at([x, 0, z], () => extra.cyl(.07, .055, y + .15, 6, .01)); extra.ink('#f0b94a').at([x, y + .2, z], () => extra.ball(.09, 6, 4)); P.colliders.push({ shape: 'circle', x, z, r: .14, kind: 'pole', obj: null }); } garland(extra, [x1, y, z1], [x2, y, z2], kind, .5); if (kind === 'bulbs') lamps.push({ x: (x1 + x2) / 2, z: (z1 + z2) / 2, h: 2.6, color: '#ffbe78', radius: Math.hypot(x2 - x1, z2 - z1) * .55 + 1.5, intensity: 0, full: .5, strung: true }); }
  let train = null, gates = []; if (track) {
    const t = makeTrain(R, mat); t.group.visible = false; t.group.rotation.y = -PI / 2; group.add(t.group); train = { active: false, x: -999, z: track.z, len: t.len, wid: t.wid, heading: PI / 2, group: t.group, next: track.first ?? 32, every: track.every ?? 58, speed: 15, k: 0, warn: 0 };
    for (const c of track.crossings) for (const q of [-1, 1]) { const x = c.x - q * (c.w / 2 + 1.35), z = track.z + q * 2.25; extra.push(x, 0, z, q > 0 ? 0 : PI); const g = makeCrossing(extra, mat); extra.pop(); g.group.position.set(x, 0, z); g.group.rotation.y = q > 0 ? 0 : PI; g.set(0); group.add(g.group); gates.push(g); P.colliders.push({ shape: 'circle', x, z, r: .25, kind: 'gate', obj: null }); taken.push({ x, z, r: 1 }); }
  }
  const light = houses.find(h => h.kind === 'lighthouse'), beam = light ? { x: light.x, z: light.z, angle: 0, intensity: .85 } : null; if (def.sea) shoreline(extra, field, P, rng);
  let dressing = null; if (extra.count) { const m = new THREE.Mesh(extra.build(), mat); m.castShadow = m.receiveShadow = true; m.userData.own = true; group.add(m); dressing = new Sleeper(m.geometry); } const land = surroundings(def, P, D, mat, R, rng); group.add(land.grp); group.add(field.build());

  /* --- snow --- */
  const off = distanceTo(road, N, v => !v), rdIn = a => off[a];
  const h0 = new Float32Array(N * N), W = def.drift ?? 1, sx = def.seed || 1; for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) {
    const x = (k + .5) * CELL - half, z = (j + .5) * CELL - half, e = half - Math.max(Math.abs(x), Math.abs(z)); let h = D * (.78 + .44 * fbm2(x * .13 + sx * 3, z * .13 + 9, 3)) + (noise2(x * .55 + sx, z * .4) - .5) * .07 * Math.sqrt(D * 2);
    if (road[i]) h = h * .88 - .012; else if (rd[i] < .9) h += .05 * Math.sin(rd[i] / .9 * PI) + D * .06; // the ploughman remembers the kerb: a faint trough
    const wd = sd[i]; if (wd < 2.2 && !road[i]) { const lee = .6 + .55 * noise2(x * .5 + 40, z * .5); h += D * W * .55 * lee * Math.exp(-wd * 1.3); } if (solid[i]) h = D;
    if (hill) { const q = Math.hypot(x - hill.x, z - hill.z) / hill.r; if (q < 1.15) h *= lerp(.55, 1, smoothstep(.7, 1.15, q)); } if (e < 3) h = lerp(D, h, smoothstep(0, 3, e)); h0[i] = Math.max(.05, h);
  }
  for (const it of items) P.disc(it.x, it.z, 1.5, a => { const [x, z] = P.cell(a), q = Math.hypot(x - it.x, z - it.z); h0[a] = Math.max(h0[a], lerp(.82, h0[a], smoothstep(.35, 1.5, q))); });
  if (def.streets?.length) P.disc(spawn.x, spawn.z, 2.6, a => { const [x, z] = P.cell(a), q = Math.hypot(x - spawn.x, z - spawn.z); h0[a] *= lerp(.12, 1, smoothstep(1.3, 2.6, q)); }); if (def.streets?.length) P.disc(spawn.x, spawn.z, 6, a => { if (!road[a] || rdIn(a) < .55) return; const [x, z] = P.cell(a), f = (x - spawn.x) * Math.sin(spawn.h) - (z - spawn.z) * Math.cos(spawn.h); h0[a] = lerp(.012 + .03 * noise2(x * 2, z * 2), h0[a], smoothstep(1.6, 2.5, f)); }); /* the way in is already open */ if (def.sculpt) def.sculpt(h0, P, D, spawn);
  for (const h of houses) for (const l of h.lamps) lamps.push(l);

  // colour comes home by home: every prop and lamp answers to the closest house of its section
  for (const h of houses) h.near = []; const wakers = owners.length ? owners : houses; for (const L of field.lists.values()) for (const it of L) { let best = null, low = 1e9; const i = P.idx(it.x, it.z); if (it.lamp && sections.length) { let q = -1, l2 = 1e9; P.disc(it.x, it.z, 3, a => { if (road[a]) { const [x, z] = P.cell(a), d = (x - it.x) ** 2 + (z - it.z) ** 2; if (d < l2) { l2 = d; q = P.patch[a]; } } }); if (P.patches[q]) { best = sections[P.patches[q].home].house; P.patches[q].lights.push(it); } } if (!best) for (const h of wakers) { const d = (h.x - it.x) ** 2 + (h.z - it.z) ** 2; if (d < low) { low = d; best = h; } } if (best) best.near.push({ it, d: Math.hypot(best.x - it.x, best.z - it.z) }); }
  if (def.dimLamps) for (const L of lamps) if (L.street) { L.intensity = L.full * def.dimLamps; const m = field.lists.get(L.prop.kind).mesh.instanceColor; m.array[L.prop.i * 3] = def.dimLamps * .8; }
  if (def.firstLamp) { const L = lamps.filter(l => l.street).sort((a, b) => Math.hypot(a.x - spawn.x, a.z - spawn.z) - Math.hypot(b.x - spawn.x, b.z - spawn.z))[0]; if (L) { L.intensity = L.full; L.prop.k = 1; const m = field.lists.get(L.prop.kind).mesh.instanceColor; m.array[L.prop.i * 3] = 1; } }

  const level = {
    id: def.id, name: def.name, def, size, N, h0, solid, road, section: P.section, patch: P.patch || P.section, patches: P.patches || [], surface, sections, colliders: P.colliders, lamps, hill, items, spawn, group, houses, roads: P.streets, areas: P.areas, walks, plan: P, field, dressing, cabins: land.cabins, far: land.far, critters: [], nightLength: def.nightLength || 200, snowfall: def.snowfall ?? .3, bounds: { half: P.bound }, view: def.view || null, train, beam, clock: 120, time: 0,
    roadArea: road.reduce((a, b) => a + b, 0) * CELL * CELL, reachMap: def.streets?.length ? P.reach(spawn) : null, groundCanvas: null,
    update(dt, t, ctx) { update(level, dt, t, ctx, gates, stakes); },
    dispose() { for (const h of houses) h.dispose(); field.dispose(); group.traverse(o => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); },
  };
  if (def.critters !== false) for (const kind of def.critters || ['fox', 'cat']) level.critters.push(new Critter(kind, level, R, mat, rng));
  if (def.reroll && checkLevel(level).length) { level.dispose(); return buildLevel(def.reroll(), R); }
  level.groundCanvas = paintGround(level, def, rng); return level;
}

/* ---------- moving things ---------- */
function update(L, dt, t, ctx, gates, stakes) {
  L.time += dt; if (!L.day) L.clock = 120 + 270 * Math.min(1, L.time / L.nightLength); const p = ctx.plow, S = ctx.snow; for (const h of L.houses) { h.update(dt, t, ctx); if (h.awake && !h.roused) { h.roused = true; rouse(L, h); } } L.field.update(dt); dress(L, dt); for (const c of L.critters) c.update(dt, t, ctx);
  if (p) for (const s of stakes) { const dx = s.x - p.x, dz = s.z - p.z; if (dx * dx + dz * dz < 3.4 && s.wob < .02 && Math.abs(p.speed) > .6) { L.field.bump(s, .9, { plow: p }); s.wob = .42; } }
  if (L.beam) { L.beam.angle += dt * .42; const h = L.houses.find(q => q.kind === 'lighthouse'); L.beam.intensity = (h.awake ? 1.15 : .7) * (1 - smoothstep(.55, .8, ctx.R.env.dawn)); }
  const T = L.train; if (T) runTrain(L, T, dt, t, ctx, gates, S);
}
/** The warm ring runs out from a waking house; things take their colour as it passes. */
function rouse(L, h) { for (const { it, d } of h.near || []) { const u = clamp((d - 3) / 14); L.field.rouse(it, it.lamp ? .75 + d * .03 : .3 + 1.1 * (1 - Math.cbrt(1 - u)) + (d > 17 ? (d - 17) * .04 : 0)); } }
function dress(L, dt) { const n = L.houses.length || 1, a = L.houses.reduce((s, h) => s + (h.awake ? 1 : 0), 0) / n, k = L.dressK = clamp((L.dressK || 0) + dt * (a >= .5 ? .8 : 0)); if (L.dressing) L.dressing.flood(k); if (L.farK !== k) L.far.flood(L.farK = k); if (L.cabins) L.cabins.material.uniforms.uWake.value = clamp((L.dressC = (L.dressC || 0) + (a - (L.dressC || 0)) * Math.min(1, dt)) * .9); for (const l of L.lamps) if (l.strung && l.intensity !== l.full * k) { l.intensity = l.full * k; if (l.handle) l.handle.intensity = l.intensity; } }
function runTrain(L, T, dt, t, ctx, gates, S) {
  const far = L.size / 2 + 34; if (!T.active) { T.next -= dt; if (T.next < 5 && !T.warned) { T.warned = true; ctx.audio?.play('trainHorn', { gain: .8 }); } if (T.next <= 0) { T.active = true; T.nose = -far; T.group.visible = true; ctx.audio?.play('trainPass', { gain: 1 }); } }
  const down = T.warned ? 1 : 0; if (T.k !== down) { T.k = clamp(T.k + Math.sign(down - T.k) * dt * .8); const e = T.k * T.k * (3 - 2 * T.k); for (const g of gates) g.set(e); } T.warn = T.warned ? T.warn + dt : 0; for (const g of gates) g.flash(T.warn);
  if (!T.active) return; const was = T.nose; T.nose += T.speed * dt; T.x = T.nose - T.len / 2; T.group.position.set(T.nose, Math.sin(t * 23) * .012, T.z);
  const r = Math.random; if (Math.abs(T.nose) < L.size / 2) { // the snow on the line goes up in two great wings
    for (let x = Math.floor(was / .2) * .2 + .2; x <= T.nose; x += .2) for (const q of [-1, 1]) { let v = 0; for (let k = 0; k < 6; k++) { const i = S.idx(x, T.z + q * (.1 + k * .2)); if (i < 0) continue; const d = Math.max(0, S.h[i] - .05); S.h[i] -= d; v += d * .04; S.touch(i); } if (v > .004) S.add(x + r() * 1.2, T.z + q * (2.1 + r() * 1.5), v, .7); if (v > .02) for (let k = 0; k < 3; k++) ctx.fx.powder(x + r() * .4, .4 + r() * .5, T.z + q * 1.1, 6 + r() * 4, 3 + r() * 4.5, q * (3.5 + r() * 4.5), .7 + r() * .6, .8 + r() * .6); }
    if (r() < dt * 40) ctx.fx.powder(T.nose - .2, .5, T.z + (r() - .5) * 2, 9, 2 + r() * 3, (r() - .5) * 5, .8, .8);
  }
  for (let k = 0; k < 1 + (r() < .5); k++) ctx.fx.smoke(T.nose - .8, 3.7, T.z + (r() - .5) * .2, .5 + r() * .4, 2.4); if (r() < dt * 22) ctx.fx.powder(T.nose - r() * T.len, .3, T.z + (r() < .5 ? -1.3 : 1.3), 3, .8, 0, .5, .7);
  if (T.nose - T.len > far) { T.active = false; T.group.visible = false; T.x = -999; T.warned = false; T.next = T.every; }
}
/** A fox or a cat on its own business. Leaves small prints; trots off when the plow comes. */
class Critter {
  constructor(kind, L, R, mat, rng) { this.L = L; this.rng = rng; this.kind = kind; this.m = makePerson(kind, R, mat); this.m.scale.setScalar(1.25); L.group.add(this.m); this.wait = rng() * 3; this.hop = 0; this.step = 0; this.speed = 0; const s = this.spot(0, 0, 60) || { x: 0, z: 0 }; this.x = s.x; this.z = s.z; this.h = rng() * 6; this.goal = null; this.y = 0; }
  free(x, z) { const P = this.L.plan, i = P.idx(x, z); return i >= 0 && !this.L.solid[i] && Math.abs(x) < P.bound - 1 && Math.abs(z) < P.bound - 1; }
  spot(x, z, r) { for (let i = 0; i < 24; i++) { const a = this.rng() * TAU, d = (.3 + .7 * this.rng()) * r, px = clamp(x + Math.cos(a) * d, -this.L.plan.bound + 2, this.L.plan.bound - 2), pz = clamp(z + Math.sin(a) * d, -this.L.plan.bound + 2, this.L.plan.bound - 2); let clear = this.free(px, pz); for (let k = 1; k < 8 && clear && r < 40; k++) clear = this.free(lerp(x, px, k / 8), lerp(z, pz, k / 8)); if (clear) return { x: px, z: pz }; } return null; }
  update(dt, t, { snow: S, plow: p, fx }) {
    const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz), scared = d < 5.5; if (scared && !this.flee) { this.flee = true; let best = null, q = 0; for (let i = 0; i < 8; i++) { const s = this.spot(this.x, this.z, 10); if (s) { const k = Math.hypot(s.x - p.x, s.z - p.z); if (k > q) { q = k; best = s; } } } this.goal = best; this.wait = 0; } if (d > 9) this.flee = false;
    let v = 0; if (this.goal) { const gx = this.goal.x - this.x, gz = this.goal.z - this.z, l = Math.hypot(gx, gz); if (l < .3) { this.goal = null; this.wait = 1.5 + this.rng() * 5; } else { const want = Math.atan2(gx, -gz); let a = want - this.h; a = Math.atan2(Math.sin(a), Math.cos(a)); this.h += clamp(a, -dt * 7, dt * 7); v = (this.flee ? 4.6 : 1.25) * (Math.abs(a) < 1 ? 1 : .3); } } else if ((this.wait -= dt) < 0) this.goal = this.spot(this.x, this.z, 9);
    this.speed += (v - this.speed) * Math.min(1, dt * 8); const nx = this.x + Math.sin(this.h) * this.speed * dt, nz = this.z - Math.cos(this.h) * this.speed * dt; if (this.free(nx, nz)) { this.x = nx; this.z = nz; } else this.goal = null;
    const g = S.heightAt(this.x, this.z); this.y += (g - .06 - this.y) * Math.min(1, dt * 14); this.hop += this.speed * dt * (this.flee ? 2.6 : 5.5); const b = Math.abs(Math.sin(this.hop)) * Math.min(this.speed, 4) * (this.flee ? .075 : .03); this.m.position.set(this.x, Math.max(this.y, g - .12) + b, this.z); this.m.rotation.set(Math.cos(this.hop * 2) * Math.min(this.speed, 4) * .035, -this.h, 0, 'YXZ'); if (this.speed < .1) this.m.rotation.z = Math.sin(t * .8 + this.wait) * .03;
    this.step -= this.speed * dt; if (this.step < 0 && this.speed > .3) { this.step = .3; this.side = -(this.side || 1); const i = S.idx(this.x + Math.cos(this.h) * this.side * .11, this.z + Math.sin(this.h) * this.side * .11); if (i >= 0 && S.h[i] > .16 && !this.L.road[i]) { S.h[i] -= .055; S.touch(i, 1); } if (this.flee && S.h[i] > .1) fx.powder(this.x, g + .05, this.z, 0, .6, 0, .22, .5); }
  }
}

/* ---------- the land beyond ---------- */
function surroundings(def, P, D, mat, R, rng) {
  const H = P.half, g = new Geo(), n = 30, out = [0, .8, 2.4, 5, 9, 14, 21, 30, 44], per = [], S = def.seed || 1, track = def.track; for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) { const u = i / n * 2 - 1; per.push(s === 0 ? [u, -1] : s === 1 ? [1, u] : s === 2 ? [-u, 1] : [-1, -u]); } per.push(per[0]);
  const y = (x, z) => { const ex = Math.max(Math.abs(x) - H, 0), ez = Math.max(Math.abs(z) - H, 0), e = Math.hypot(ex, ez), north = clamp(-z / H * .6 + .45, .12, 1); let h = D + smoothstep(0, 26, e) * (3.2 + 6.5 * fbm2(x * .045 + S, z * .045, 3)) * north + noise2(x * .22 + S, z * .22) * .5 * smoothstep(1, 6, e); if (track) h = lerp(Math.min(h, D + .15), h, smoothstep(3, 9, Math.abs(z - track.z))); return h; };
  const seaSide = (x) => def.sea && x < -H + .01, pt = (k, j) => { const [a, b] = per[k], m = Math.max(Math.abs(a), Math.abs(b)); const x = a * H + a / Math.hypot(a, b) * out[j], z = b * H + b / Math.hypot(a, b) * out[j]; const w = seaSide(x) || (def.sea && a < -.98); return [x, w ? (out[j] < .5 ? D * .6 : lerp(-.1, -.7, smoothstep(0, 5, out[j]))) : y(x, z), z]; };
  g.ink('#edf4ff').patch((k, j) => pt(k, j), per.map((_, i) => i), out.map((_, i) => i), 1); if (def.sea) sea(g, H); const m = new THREE.Mesh(g.build(), mat); m.receiveShadow = true; m.userData.noShadow = true; m.userData.own = true; const grp = new THREE.Group(); grp.add(m);
  const F = new PropField(mat), count = Math.round(P.size * 1.6); for (let i = 0, t = 0; i < count && t < count * 5; t++) { const s = rng() * 4 | 0, u = (rng() * 2 - 1) * (H + 22), e = 1.2 + rng() ** 1.5 * 30, [x, z] = s === 0 ? [u, -H - e] : s === 1 ? [H + e, u] : s === 2 ? [u, H + e] : [-H - e, u]; if (Math.max(Math.abs(x), Math.abs(z)) < H + 1) continue; if (def.sea && x < -H - .5) continue; if (track && Math.abs(z - track.z) < 4.2) continue; F.add('farPine', x, z, rng() * TAU, .85 + rng() * .8 + e * .012, y(x, z) - .75); i++; } grp.add(F.build());
  const c = new Geo(); for (let i = 0; i < 7; i++) { const a = (i + .3 + rng() * .4) / 7 * 5.2 - 2.6, d = H * 1.12 + 7 + rng() * 15, x = Math.sin(a) * d * 1.1, z = -Math.cos(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < H + 4 || (def.sea && x < -H) || z > H * .7 || (track && Math.abs(z - track.z) < 5)) continue; c.push(x, y(x, z) - .1, z, PI - a + PI + (rng() - .5) * .6, 0, 0, 1.05); const w = ['#5c6694', '#667099', '#525c8a'][i % 3]; c.ink(w).prism([[-1.5, 0], [1.5, 0], [1.5, 1.6], [0, 3], [-1.5, 1.6]], 3, .04); c.ink('#e6eeff').prism([[-1.95, 1.3], [0, 3.05], [1.95, 1.3], [2, 1.62], [0, 3.5], [-2, 1.62]], 3.6, .12); c.ink('#ffc163', 1.9); for (const z2 of [-1.52, 1.52]) c.at([.55, .7, z2], () => c.box(.5, .6, .04, 0)).at([-.6, .7, z2], () => c.box(.5, .6, .04, 0)); c.pop(); }
  let cabins = null; if (c.count) { const q = cabins = new THREE.Mesh(c.build(), R.makeMaterial({ own: true })); q.userData.noShadow = true; q.userData.own = true; grp.add(q); } return { grp, cabins, far: F };
}
function sea(g, H) { // slate water with a few pale floes
  g.ink('#2c4470', .1); const X = [-H - 90, -H - 45, -H - 20, -H - 8, -H + .2], Z = [-H - 60, -H, 0, H, H + 40]; g.patch((x, z) => [x, -.18, z], X, Z, -1); let s = 5; const r = () => (s = (s * 73 + 41) % 997) / 997; for (let i = 0; i < 26; i++) { const x = -H - 2 - r() * 26, z = (r() - .5) * H * 2.3, q = .5 + r() * 1.7; g.ink('#dbe7ff').at([x, -.2, z, r() * 6, 0, 0, q, 1, q * (.6 + r() * .4)], () => g.cyl(1, .92, .2, 6, .05)); g.ink('#8fb4e8', .12).at([x, -.19, z, 0, 0, 0, q * 1.35, 1, q * 1.1], () => g.cyl(1, 1, .03, 7, 0)); }
}
function shoreline(g, field, P, rng) { // rocks, a small jetty and boats on the left edge
  const H = P.half; for (let z = -H + 2; z < H - 1; z += 1.5 + rng() * 1.3) { if (Math.abs(z - 6) < 2) continue; const s = .8 + rng() * .9, x = -H + .8 + rng() * 1.3; field.add('rock', x, z, rng() * 6, s); P.colliders.push({ shape: 'circle', x, z, r: .6 * s, kind: 'edge', obj: null }); }
  g.ink('#8a6a52'); for (let i = 0; i < 15; i++) g.at([-H + 2.2 - i * .56, .38, 6, 0, 0, 0], () => g.box(.5, .1, 2, .02)); g.ink('#5f473a'); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.at([-H + 1.6 - i * 1.8, -.8, 6 + s * .95], () => g.cyl(.12, .1, 1.9, 6, .02)); g.ink('#e6eeff').at([-H - 1.6, .47, 6], () => g.pillow(7.6, .22, 1.8)); field.add('boat', -H - 3.4, 8.4, 1.45, 1, -.3); field.add('boat', -H + 3.6, 11.5, 2.3); P.colliders.push({ shape: 'circle', x: -H + 3.6, z: 11.5, r: 1.1, kind: 'edge', obj: null });
}
