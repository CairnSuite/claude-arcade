// The snow: a mass-conserving heightfield on 0.2 m cells.
// Height moves between cells in three ways only: the blade sweeps it forward, slopes steeper than
// the angle of repose slump, and flying clods add what they carry. Nothing is faked.
import { clamp, hash2, noise2, smoothstep } from './util.js';

export const CELL = 0.2;
export const CELL_AREA = CELL * CELL;
const TILE = 16;             // slumping, uploads and counting all work on 16 x 16 cell tiles
const PACK = 0.56;           // fresh fluffy snow packs to this share of its volume when it is moved
const REST = 1.15;           // slope that broken snow holds
const FRESH_REST = 2.7;      // undisturbed snow is cohesive and keeps a crisp cut edge
const CLEAR = 0.15;          // a street cell counts as clear below this depth: tyre-packed snow is good enough
const RES = 0.012;           // film the blade leaves behind

// float -> half float for heights 0..64, by table on the float's top bits
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const toHalf = (v) => {
  if (v < 6.2e-5) return 0;
  f32[0] = v; const b = u32[0];
  return (((b >>> 23) - 112) << 10) | ((b >>> 13) & 1023);
};

export class Snow {
  /** @param {{size:number, solid:Uint8Array, h:Float32Array, road?:Uint8Array, section?:Uint8Array, sections?:number, edge?:number}} o */
  constructor({ size, solid, h, road, section, sections = 0, edge = 0.6 }) {
    const N = this.N = Math.round(size / CELL), n2 = N * N;
    this.size = size; this.half = size / 2;
    this.h = h; this.solid = solid;
    this.broken = new Float32Array(n2);          // share of the cell's snow that has been moved: packed, counts as load
    this.skin = new Float32Array(n2);            // how churned the surface is: look and cohesion
    this.wall = Uint8Array.from(solid);           // 1 = solid; the blade and truck stamp 2 while they stand there
    this.rough = new Float32Array(n2);           // per-cell variation in repose, so piles look natural
    this.tex = new Uint16Array(n2 * 2);          // half floats for the GPU: height, skin
    this.f16 = typeof Float16Array === 'undefined' ? null : new Float16Array(this.tex.buffer); // the browser's own conversion, where there is one
    for (let j = 0, i = 0; j < N; j++) for (let k = 0; k < N; k++, i++) this.rough[i] = CELL * (0.94 + 0.12 * hash2(k, j)) * (0.8 + 0.4 * noise2(k * 0.23, j * 0.23));
    const T = this.T = Math.ceil(N / TILE), t2 = T * T;
    this.awake = new Uint8Array(t2);             // frames a tile keeps slumping
    this.dirty = new Uint8Array(t2); this.dirtyCount = 0;
    this.busy = new Uint8Array(t2);              // 1 = worked or carved: the mesh needs full detail here
    this.stamped = new Int32Array(1200); this.stampN = 0;
    this.cap = 0.95; this.over = 0; this.lean = 0; this.hill = null;                            // {x,z,r}: packed snow there holds a steeper slope
    this.load = 0; this.moved = 0; this.phase = 0;
    this.outMoved = { moved: 0, fresh: 0, load: 0, resistance: 0 };
    // incremental "how much street is still covered" per section, recounted per dirty tile
    this.road = road; this.section = section; this.sections = sections;
    if (road && sections) {
      this.left = new Int32Array(sections); this.total = new Int32Array(sections);
      this.tileLeft = new Uint16Array(t2 * sections); this.done = new Uint8Array(sections);
      // the foot of a snow bank may lean over the kerb: only cells `edge` metres inside the street have to be bare
      const must = this.must = new Uint8Array(n2), k = Math.round(edge / CELL);
      for (let j = k; j < N - k; j++) for (let i = k; i < N - k; i++) { const a = j * N + i; if (road[a] && road[a - k] && road[a + k] && road[a - k * N] && road[a + k * N] && road[a - 2 * N - 2] && road[a + 2 * N + 2] && road[a - 2 * N + 2] && road[a + 2 * N - 2]) must[a] = 1; }
      for (let i = 0; i < n2; i++) if (must[i] && section[i] < sections) this.total[section[i]]++;
    }
    for (let t = 0; t < t2; t++) this.syncTile(t);
    this.clearDirty();
  }

  idx(x, z) {
    const i = ((x + this.half) / CELL) | 0, j = ((z + this.half) / CELL) | 0;
    return x < -this.half || z < -this.half || i >= this.N || j >= this.N ? -1 : j * this.N + i;
  }
  heightAt(x, z) {
    const N = this.N, gx = clamp((x + this.half) / CELL - 0.5, 0, N - 1.001), gz = clamp((z + this.half) / CELL - 0.5, 0, N - 1.001);
    const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, a = j * N + i, h = this.h;
    return (h[a] * (1 - u) + h[a + 1] * u) * (1 - v) + (h[a + N] * (1 - u) + h[a + N + 1] * u) * v;
  }
  touch(i, frames = 14) {
    const N = this.N, t = (((i / N) | 0) >> 4) * this.T + ((i % N) >> 4);
    if (!this.dirty[t]) { this.dirty[t] = 1; this.dirtyCount++; }
    if (this.awake[t] < frames) this.awake[t] = frames;
  }
  /** Wakes slumping around a point. */
  activate(x, z, r = 1) {
    const s = TILE * CELL, T = this.T, c = (v) => clamp(Math.floor((v + this.half) / s), 0, T - 1);
    for (let j = c(z - r); j <= c(z + r); j++) for (let i = c(x - r); i <= c(x + r); i++) if (this.awake[j * T + i] < 10) this.awake[j * T + i] = 10;
  }

  /** Adds volume (m3) as a soft mound. Solid cells hand their share to the open ones. */
  add(x, z, volume, radius = 0.4) {
    const N = this.N, r = Math.max(radius, CELL), R = Math.ceil(r / CELL) + 1;
    const gx = (x + this.half) / CELL - 0.5, gz = (z + this.half) / CELL - 0.5, ci = Math.round(gx), cj = Math.round(gz);
    let sum = 0;
    for (let pass = 0; pass < 2; pass++) {
      if (pass && sum <= 0) return this.addNearby(x, z, volume);
      const k = pass ? volume / (sum * CELL_AREA) : 0;
      for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
        const a = j * N + i; if (this.wall[a] & 1) continue;
        const d2 = ((i - gx) ** 2 + (j - gz) ** 2) * CELL_AREA / (r * r); if (d2 >= 1) continue;
        const w = (1 - d2) * (1 - d2);
        if (!pass) sum += w; else { this.pour(a, w * k, 14); this.touch(a); }
      }
    }
    return volume;
  }
  /** Pours height m of moved snow onto cell a. */
  pour(a, m, rough) { const h = this.h[a]; this.broken[a] = (this.broken[a] * h + m) / (h + m + 1e-9); this.h[a] = h + m; const S = this.skin; S[a] += (1 - S[a]) * Math.min(1, m * rough); }
  addNearby(x, z, volume) { // landed inside a wall: look outward for open ground
    for (let r = 0.4; r < 6; r += 0.4) for (let a = 0; a < 12; a++) {
      const i = this.idx(x + Math.sin(a * 0.5236) * r, z + Math.cos(a * 0.5236) * r);
      if (i >= 0 && !(this.wall[i] & 1)) { this.pour(i, volume / CELL_AREA, 9); this.touch(i, 30); return volume; }
    }
    return 0;
  }

  /* ---------- the blade ----------
     pose: {x, z, h} of the blade's centre and facing; was: the pose one step earlier. half: half width.
     Each cell knows which share of it lies behind the blade face. When that share grows by the step,
     the same share of its snow moves ahead of the face. That is exact, so the pile rides smoothly. */
  sweep(pose, was, half, lift, out) {
    const N = this.N, H = this.h, B = this.broken, W = this.wall;
    const s1 = Math.sin(pose.h), c1 = Math.cos(pose.h), s0 = Math.sin(was.h), c0 = Math.cos(was.h);
    const reach = half + 0.8, i0 = Math.max(1, ((pose.x - reach + this.half) / CELL) | 0), i1 = Math.min(N - 2, ((pose.x + reach + this.half) / CELL) | 0);
    const j0 = Math.max(1, ((pose.z - reach + this.half) / CELL) | 0), j1 = Math.min(N - 2, ((pose.z + reach + this.half) / CELL) | 0);
    const floor = RES + lift * 0.9;
    let moved = 0, fresh = 0;
    for (let j = j0; j <= j1; j++) {
      const wz = (j + 0.5) * CELL - this.half;
      for (let i = i0; i <= i1; i++) {
        const wx = (i + 0.5) * CELL - this.half, dx = wx - pose.x, dz = wz - pose.z;
        const f1 = dx * s1 - dz * c1; if (f1 > 0.1 || f1 < -0.62) continue;
        const side = dx * c1 + dz * s1, cov = clamp((half - Math.abs(side)) / CELL + 0.5); if (cov <= 0.02) continue; // edge cells are partly under the blade
        const a = j * N + i; if (W[a] & 1) continue;
        const lo = floor * (0.5 + 1.2 * this.rough[a] / CELL * 0.5), h = H[a]; if (h <= lo) continue;
        const f0 = (wx - was.x) * s0 - (wz - was.z) * c0;
        const k1 = clamp(0.5 - f1 / CELL), k0 = clamp(0.5 - f0 / CELL);
        const share = k0 > 0.97 ? (cov > 0.98 ? 1 : 0) : (k1 - k0) * cov / (1 - k0 * cov); if (share <= 0) continue;
        let m = (h - lo) * share; H[a] = h - m; this.touch(a);
        const b = B[a]; fresh += m * (1 - b); m *= PACK + (1 - PACK) * b; this.skin[a] = 1; moved += m;
        if (this.over > 0) { // more than the blade can hold: the surplus rolls off the ends into berms
          const out = side + this.lean * half > 0 ? 1 : -1, q = m * this.over; m -= q;
          this.pushTo(wx + c1 * (out * (half + 0.5) - side), wz + s1 * (out * (half + 0.5) - side), 0.05 - f1, out, half, s1, c1, q, a, 1);
        }
        this.pushTo(wx, wz, 0.16 - f1, side, half, s1, c1, m, a, 0);
      }
    }
    out.moved += moved * CELL_AREA; out.fresh += fresh * CELL_AREA;
  }
  /** Drops height m just ahead of the blade face, splitting it between the four nearest cells. */
  pushTo(wx, wz, ahead, side, half, s, c, m, from, berm) {
    const N = this.N, H = this.h, W = this.wall;
    for (let tries = 0; tries < 9; tries++) {
      const gx = clamp((wx + s * ahead + this.half) / CELL - 0.5, 0, N - 2), gz = clamp((wz - c * ahead + this.half) / CELL - 0.5, 0, N - 2);
      const i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, a = j * N + i;
      if (!berm && H[a] > this.cap && tries < 6) { ahead += 0.2; continue; } // a full blade grows its pile forward, so it never buries the cab
      const w0 = W[a] & 1 ? 0 : (1 - u) * (1 - v), w1 = W[a + 1] & 1 ? 0 : u * (1 - v), w2 = W[a + N] & 1 ? 0 : (1 - u) * v, w3 = W[a + N + 1] & 1 ? 0 : u * v;
      const sum = w0 + w1 + w2 + w3;
      if (sum > 0.12) {
        const k = m / sum;
        if (w0) this.pour(a, w0 * k, 9);
        if (w1) this.pour(a + 1, w1 * k, 9);
        if (w2) this.pour(a + N, w2 * k, 9);
        if (w3) this.pour(a + N + 1, w3 * k, 9);
        this.touch(a); this.touch(a + N + 1); return;
      }
      // a wall ahead: slide the snow outward along the blade, then settle for right here
      const d = side >= 0 ? 0.24 : -0.24; wx += c * d; wz += s * d; ahead = Math.min(ahead, tries > 5 ? 0.05 : 0.3);
    }
    this.pour(from, m, 9);
  }

  /** The truck's body never stands in deep snow: what is above the axle line is shoved to the nearer side. */
  shove(x, z, h, len, wid, out) {
    const N = this.N, H = this.h, B = this.broken, s = Math.sin(h), c = Math.cos(h), hl = len / 2, hw = wid / 2, R = Math.hypot(hl, hw) + CELL;
    const i0 = Math.max(1, ((x - R + this.half) / CELL) | 0), i1 = Math.min(N - 2, ((x + R + this.half) / CELL) | 0), j0 = Math.max(1, ((z - R + this.half) / CELL) | 0), j1 = Math.min(N - 2, ((z + R + this.half) / CELL) | 0);
    let sum = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const a = j * N + i; if (this.wall[a] & 1) continue;
      const wx = (i + 0.5) * CELL - this.half, wz = (j + 0.5) * CELL - this.half, dx = wx - x, dz = wz - z;
      const f = dx * s - dz * c, r = dx * c + dz * s; if (f > hl || f < -hl || r > hw || r < -hw) continue;
      const keep = 0.09 + 0.05 * Math.abs(r) / hw; // tyres pack a track, the belly brushes the middle
      const over = H[a] - keep; if (over <= 0.004) continue;
      const m = over * 0.35; H[a] -= m; const b = B[a]; this.skin[a] = 1; const vol = m * (PACK + (1 - PACK) * b); sum += vol; this.touch(a);
      const d = (r >= 0 ? hw - r : -hw - r) + (r >= 0 ? 0.18 : -0.18), t = this.idx(wx + c * d, wz + s * d);
      if (t >= 0 && !(this.wall[t] & 1)) { this.pour(t, vol, 20); this.touch(t); } else this.pour(a, vol, 20);
    }
    out.moved += sum * CELL_AREA * 0.3; return sum * CELL_AREA;
  }

  /** Marks the cells under the blade and truck as walls so nothing slumps back through them. */
  stamp(x, z, h, f0, f1, half) {
    const N = this.N, W = this.wall, s = Math.sin(h), c = Math.cos(h), R = Math.max(Math.abs(f0), Math.abs(f1)) + half + CELL;
    const i0 = Math.max(1, ((x - R + this.half) / CELL) | 0), i1 = Math.min(N - 2, ((x + R + this.half) / CELL) | 0), j0 = Math.max(1, ((z - R + this.half) / CELL) | 0), j1 = Math.min(N - 2, ((z + R + this.half) / CELL) | 0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * CELL - this.half - x, dz = (j + 0.5) * CELL - this.half - z, f = dx * s - dz * c, r = dx * c + dz * s;
      if (f < f0 || f > f1 || r > half || r < -half) continue;
      const a = j * N + i; if (!(W[a] & 2) && this.stampN < this.stamped.length) { W[a] |= 2; this.stamped[this.stampN++] = a; }
    }
  }
  unstamp() { for (let k = 0; k < this.stampN; k++) this.wall[this.stamped[k]] &= 1; this.stampN = 0; }

  /** One frame of the plow working the snow. Expects plow.blade {x,z,h}, plow.bladeWas, plow.lift, plow.spec. */
  plowStep(plow, dt) {
    const o = this.outMoved, sp = plow.spec, half = plow.bladeW / 2 + 0.08; this.cap = sp.bladeH * 1.05;
    this.over = 0.85 * smoothstep(0.8, 1.25, (o.load || 0) / plow.capacity); this.lean = clamp(-plow.angle * 4, -1.2, 1.2); o.moved = o.fresh = 0;
    const lift = plow.heaveT >= 0 ? 0 : plow.lift; // a heave flicks the load without leaving a strip behind
    if (lift < 0.6) this.sweep(plow.blade, plow.bladeWas, half, lift, o);
    const back = sp.len * 0.5 - 0.1;
    this.shove(plow.x, plow.z, plow.h, sp.len, sp.wid + 0.1, o);
    if (lift < 0.45) this.stamp(plow.blade.x, plow.blade.z, plow.blade.h, -0.6, 0, half);
    this.stamp(plow.x, plow.z, plow.h, -back, back, sp.wid / 2);
    this.measure(plow, o);
    return o;
  }
  /** Volume of broken snow resting against the blade, and how hard it is to push. */
  measure(plow, o) {
    const N = this.N, H = this.h, b = plow.blade, s = Math.sin(b.h), c = Math.cos(b.h), half = plow.bladeW / 2 + 0.1, D = 1.7, R = half + D;
    const cx = b.x, cz = b.z, i0 = Math.max(0, ((cx - R + this.half) / CELL) | 0), i1 = Math.min(N - 1, ((cx + R + this.half) / CELL) | 0), j0 = Math.max(0, ((cz - R + this.half) / CELL) | 0), j1 = Math.min(N - 1, ((cz + R + this.half) / CELL) | 0);
    let load = 0, ahead = 0, n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + 0.5) * CELL - this.half - cx, dz = (j + 0.5) * CELL - this.half - cz, f = dx * s - dz * c, r = dx * c + dz * s;
      if (f < -0.1 || f > D || r > half || r < -half) continue;
      const a = j * N + i, h = H[a]; if (this.wall[a] & 1) continue;
      load += Math.min(h, 1.7) * this.broken[a] * (1 - 0.35 * f / D); if (f > 1.1) { ahead += h; n++; }
    }
    o.load = load * CELL_AREA; o.ahead = n ? ahead / n : 0; o.resistance = o.load + o.ahead * 0.8;
  }

  /** Lifts the load off the ground for a heave. Returns its volume (m3). `sample(x,z)` sees where it came from. */
  takeLoad(plow, max = 9, depth = 1.7) {
    const N = this.N, H = this.h, b = plow.blade, s = Math.sin(b.h), c = Math.cos(b.h), half = plow.bladeW / 2 + 0.25, R = half + depth;
    const i0 = Math.max(0, ((b.x - R + this.half) / CELL) | 0), i1 = Math.min(N - 1, ((b.x + R + this.half) / CELL) | 0), j0 = Math.max(0, ((b.z - R + this.half) / CELL) | 0), j1 = Math.min(N - 1, ((b.z + R + this.half) / CELL) | 0);
    let vol = 0;
    for (let ring = 0; ring < 4 && vol < max; ring++) { // nearest the blade first
      const lo = -0.2 + ring * depth / 4, hi = lo + depth / 4 + (ring === 3 ? 0.2 : 0);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * CELL - this.half - b.x, dz = (j + 0.5) * CELL - this.half - b.z, f = dx * s - dz * c, r = dx * c + dz * s;
        if (f < lo || f >= hi || r > half || r < -half) continue;
        const a = j * N + i; if (this.wall[a] & 1) continue;
        const keep = 0.03, m = (H[a] - keep) * this.broken[a] * (1 - 0.12 * ring); if (m <= 0) continue;
        H[a] -= m; vol += m * CELL_AREA; this.touch(a);
      }
    }
    return vol;
  }

  /** Slumping. Only awake tiles run; a tile that stops moving falls asleep. */
  relax(iterations = 3) {
    const T = this.T, t2 = T * T, A = this.awake; let active = 0;
    for (let it = 0; it < iterations; it++) {
      const rev = (this.phase++ & 1) === 1;
      for (let q = 0; q < t2; q++) {
        const t = rev ? t2 - 1 - q : q; if (!A[t]) continue;
        if (!it) { A[t]--; active++; }
        this.relaxTile(t, (this.phase >> 1) & 1);
      }
    }
    return active;
  }
  relaxTile(t, flip) {
    const N = this.N, H = this.h, W = this.wall, B = this.broken, K = this.skin, Q = this.rough, T = this.T;
    const x0 = (t % T) * TILE, y0 = ((t / T) | 0) * TILE, x1 = Math.min(x0 + TILE, N - 1), y1 = Math.min(y0 + TILE, N - 1);
    const hill = this.hill, inHill = hill && Math.abs((x0 + 8) * CELL - this.half - hill.x) < hill.r + 1.6 && Math.abs((y0 + 8) * CELL - this.half - hill.z) < hill.r + 1.6;
    const rest = inHill ? REST * 1.4 : REST;
    let most = 0;
    for (let y = y0; y < y1; y++) for (let k = x0; k < x1; k++) {
      const x = flip ? x1 - 1 - (k - x0) : k, a = y * N + x; if (W[a]) continue;
      const ha = H[a];
      // four links per cell cover all eight neighbours: right, down, and both diagonals
      for (let e = 0; e < 4; e++) {
        const b = e === 0 ? a + 1 : e === 1 ? a + N : e === 2 ? a + N + 1 : x > 0 ? a + N - 1 : a + N;
        if (W[b]) continue;
        const d = H[a] - H[b], hi = d > 0 ? a : b;
        if (d < 0.12 && d > -0.12) continue;
        if (e > 1 && (W[e === 2 ? a + 1 : a - 1] || W[a + N])) continue; // no squeezing through corners
        const lim = Q[hi] * (rest + (FRESH_REST - REST) * (1 - K[hi])) * (e > 1 ? 1.414 : 1), ex = (d > 0 ? d : -d) - lim;
        if (ex <= 0.002) continue;
        const m = ex * (e > 1 ? 0.16 : 0.24), lo = d > 0 ? b : a;
        B[lo] = (B[lo] * H[lo] + B[hi] * m) / (H[lo] + m); H[hi] -= m; H[lo] += m; if (m > most) most = m;
        const f = Math.min(1, m * 7); K[lo] += (1 - K[lo]) * f; K[hi] += (1 - K[hi]) * f * 0.6;
      }
      if (H[a] !== ha) { if (x === x0 && x0 > 0) this.nudge(t - 1); if (y === y0 && y0 > 0) this.nudge(t - T); }
    }
    if (most > 0.0025) {
      this.awake[t] = Math.max(this.awake[t], 6);
      if (!this.dirty[t]) { this.dirty[t] = 1; this.dirtyCount++; }
      // links reach one cell into the right and lower tiles
      const cx = t % T, cy = (t / T) | 0;
      if (cx < T - 1) this.nudge(t + 1); if (cy < T - 1) this.nudge(t + T); if (cx < T - 1 && cy < T - 1) this.nudge(t + T + 1); if (cx > 0 && cy < T - 1) this.nudge(t + T - 1);
    }
  }
  nudge(t) { if (this.awake[t] < 3) this.awake[t] = 3; if (!this.dirty[t]) { this.dirty[t] = 1; this.dirtyCount++; } }

  /** Falling snow: refills a few rows per call up to `depth` metres. */
  snowfall(rate, dt, depth = 0.35) {
    const N = this.N, rows = 6, cycle = N / rows * dt;
    for (let r = 0; r < rows; r++) {
      this.fallRow = ((this.fallRow || 0) + 1) % N; const j = this.fallRow;
      for (let i = 0, a = j * N; i < N; i++, a++) {
        if (this.solid[a]) continue; const must = this.must && this.must[a], top = !must ? depth : this.done[this.section[a]] ? 0.15 : this.h[a] < CLEAR ? 0.08 : depth; // a street already opened whitens again, and never closes
        if (this.h[a] >= top) continue; const m = Math.min(rate * cycle, top - this.h[a]); this.h[a] += m; if (this.skin[a] > 0) this.skin[a] = Math.max(0, this.skin[a] - m * 9); this.broken[a] *= 1 - m / (this.h[a] + 1e-6);
      }
      for (let i = 0, t = (j >> 4) * this.T; i < this.T; i++, t++) if (!this.dirty[t]) { this.dirty[t] = 1; this.dirtyCount++; }
    }
  }

  /** Cells of a section still holding snow, nearest to (x,z) first; used for the melt sweep. */
  leftovers(id, x, z) {
    const N = this.N, list = [];
    for (let a = 0; a < N * N; a++) if (this.section[a] === id && this.road[a] && this.h[a] > 0.02) list.push(a);
    const d = (a) => ((a % N + 0.5) * CELL - this.half - x) ** 2 + (((a / N) | 0) * CELL - this.half - z) ** 2;
    return list.map((a) => [d(a), a]).sort((p, q) => p[0] - q[0]);
  }
  meltCell(a, k = 1) { if (this.h[a] > 0.004) { this.h[a] *= 1 - k; this.touch(a, 2); } }
  /** Melts a whole section at once. */
  melt(id) { for (const [, a] of this.leftovers(id, 0, 0)) this.meltCell(a, 0.97); }

  /* ---------- tiles: GPU copy and street counting ---------- */
  syncTile(t) {
    const N = this.N, T = this.T, H = this.h, B = this.skin, X = this.tex, F = this.f16;
    const x0 = (t % T) * TILE, y0 = ((t / T) | 0) * TILE, x1 = Math.min(x0 + TILE, N), y1 = Math.min(y0 + TILE, N);
    // the GPU gets a light 3x3 blur, one cell past the tile, so cell steps never show
    const M = N - 1;
    for (let y = Math.max(0, y0 - 1), ye = Math.min(N, y1 + 1); y < ye; y++) {
      const r = y * N, u = y > 0 ? r - N : r, d = y < M ? r + N : r;
      for (let x = Math.max(0, x0 - 1), xe = Math.min(N, x1 + 1); x < xe; x++) {
        const l = x > 0 ? x - 1 : x, n = x < M ? x + 1 : x;
        const y0 = (H[r + x] * 8 + (H[r + l] + H[r + n] + H[u + x] + H[d + x]) * 2 + H[u + l] + H[u + n] + H[d + l] + H[d + n]) * 0.05, s0 = (B[r + x] * 4 + B[r + l] + B[r + n] + B[u + x] + B[d + x]) * 0.125, o = (r + x) * 2;
        if (F) { F[o] = y0; F[o + 1] = s0; } else { X[o] = toHalf(y0); X[o + 1] = toHalf(s0); }
      }
    }
    let busy = 0;
    for (let y = y0; y < y1 && !busy; y++) for (let a = y * N + x0, e = Math.min(y * N + x1, y * N + M); a < e; a++) if (B[a] > 0.1 || Math.abs(H[a] - H[a + 1]) > 0.1 || (y < M && Math.abs(H[a] - H[a + N]) > 0.1)) { busy = 1; break; }
    this.busy[t] = busy;
    if (this.left) {
      const S = this.sections, o = t * S, C = this.tileLeft, L = this.left, R = this.must, G = this.section;
      for (let s = 0; s < S; s++) { L[s] -= C[o + s]; C[o + s] = 0; }
      for (let y = y0; y < y1; y++) for (let a = y * N + x0, e = y * N + x1; a < e; a++) if (R[a] && H[a] > CLEAR && G[a] < S) C[o + G[a]]++;
      for (let s = 0; s < S; s++) L[s] += C[o + s];
    }
  }
  /** Visits changed regions as cell rectangles (runs of tiles merged per row) and marks them clean. */
  eachDirty(fn) {
    const T = this.T, D = this.dirty, N = this.N;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      if (!D[j * T + i]) continue;
      let e = i; while (e < T && D[j * T + e]) { this.syncTile(j * T + e); D[j * T + e] = 0; e++; }
      const x = Math.max(0, i * TILE - 1), y = Math.max(0, j * TILE - 1); fn(x, y, Math.min(e * TILE + 1, N) - x, Math.min((j + 1) * TILE + 1, N) - y); i = e;
    }
    this.dirtyCount = 0;
  }
  clearDirty() { this.dirty.fill(0); this.dirtyCount = 0; }
  /** Share of a section's street that is clear, 0..1. */
  cleared(id) { return this.total[id] ? 1 - this.left[id] / this.total[id] : 1; }

  /** Highest point within r of (x,z), written to out {x,z,h}. */
  summit(x, z, r, out) {
    const N = this.N, R = Math.ceil(r / CELL), ci = Math.round((x + this.half) / CELL), cj = Math.round((z + this.half) / CELL); let best = -1, at = 0;
    for (let j = Math.max(0, cj - R); j <= Math.min(N - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(N - 1, ci + R); i++) {
      const a = j * N + i; if (this.h[a] > best && !(this.solid[a]) && (i - ci) ** 2 + (j - cj) ** 2 <= R * R) { best = this.h[a]; at = a; }
    }
    out.h = Math.max(0, best); out.x = (at % N + 0.5) * CELL - this.half; out.z = (((at / N) | 0) + 0.5) * CELL - this.half; return out;
  }
  volume() { let s = 0; for (let i = 0; i < this.h.length; i++) s += this.h[i]; return s * CELL_AREA; }
}
