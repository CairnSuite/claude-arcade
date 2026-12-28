// The heart of Soft Green: a plush blanket, the fingers in it, and Nod rolling about on top.
// Pure and deterministic. Cloth runs at 120Hz, the ball at 240Hz. Nothing allocates inside step().
import { W, L, CELL, NX, NZ, N, X0, Z0, BALL_R, CUP_R, WATER_Y, clamp, mix, smooth, sample } from './world.js';

export const TUNE = {
  g: 16,                 // gravity
  roll: 0.95,            // rolling drag, per second: distance is close to launch speed / roll
  hold: 0.72,            // constant rolling friction (accel). With g and the 5/7 below: rests on slopes under ~0.06
  flatRoll: 0.56, flatHold: 1.2,   // on the level and uphill: less drag at speed, more at a crawl. Same distance, and he stops dawdling. Downhill keeps the two above
  slack: 3.0,            // how far the grass lets itself be pulled
  carry: 3.7,            // how hard gripped cloth takes Nod with it
  tension: 36, spring: 42, damp: 3.8, visc: 0.34,
  pressR: 1.65, press1: 0.35, press2: 0.8, lip: 0.07,
  fold: 0.9, foldAt: 1.05, foldW: 0.62,
  tow: 2.1, reel: 3, haul: 7,                    // Nod lagging behind a pull: top speed he is reeled in at (per unit pulled), speed per unit of lag, and how eagerly
  call: 13,              // how briskly a press on the bed fetches him
  hop: 2.1, foldHop: 3.7, cloverHop: 8.2, spring1: 5.8, spring2: 5.6,   // the hop clover gives a passing ball, and the least speed it sends him on with
};

const DENT = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const DT = 1 / 240, IN = 5 / 7, EPS = 1.2e-3, ICELL = 1 / CELL;
const GN = 512, GMAX = 6, GT = new Float32Array(GN + 2);                 // exp(-u) lookup: the cloth asks for a lot of gaussians
for (let i = 0; i <= GN; i++) GT[i] = Math.exp(-(i / GN) * GMAX) * (1 - i / GN);
const gs = u => (u >= GMAX ? 0 : GT[(u * (GN / GMAX)) | 0]);
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

class Box { // inclusive active cell bounds
  constructor() { this.clear(); }
  clear() { this.i0 = NX; this.i1 = -1; this.j0 = NZ; this.j1 = -1; }
  get empty() { return this.i1 < this.i0; }
  add(i0, i1, j0, j1) {
    if (i0 < this.i0) this.i0 = Math.max(1, i0); if (i1 > this.i1) this.i1 = Math.min(NX - 2, i1);
    if (j0 < this.j0) this.j0 = Math.max(1, j0); if (j1 > this.j1) this.j1 = Math.min(NZ - 2, j1);
  }
}

export class Sim {
  constructor(course, tune) {                                              // tune: a few TUNE values bent for one lawn
    this.T = tune ? { ...TUNE, ...tune } : TUNE;
    this.course = course; const def = this.def = course.def;
    this.c = new Float32Array(N); this.cv = new Float32Array(N);         // the cloth itself
    this.breaths = def.breath || [];
    if (this.breaths.length) { this.h = new Float32Array(N); this.hv = new Float32Array(N); } // cloth + breathing hills
    else { this.h = this.c; this.hv = this.cv; }
    this.ux = new Float32Array(N); this.uz = new Float32Array(N); this.uvx = new Float32Array(N); this.uvz = new Float32Array(N);
    this.bx = new Float32Array(N); this.bz = new Float32Array(N); this.pr = new Float32Array(N);
    this.kt = new Float32Array(N); this.ks = new Float32Array(N); this.kd = new Float32Array(N); this.kv = new Float32Array(N);
    this.wet = new Float32Array(N);                                      // how much a finger can hold here (0 in the pond)
    this.cb = new Box(); this.ub = new Box(); this.bb = new Box(); this.brb = new Box();
    this.colE = new Uint8Array(NX);
    this.m = [0, 0, 0, 0]; this.s = new Float64Array(8);
    this.grabs = new Map(); this.act = []; this.events = [];
    this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1], r: BALL_R, grounded: true, state: 'rest', speed: 0 };
    this.stones = def.stones || []; this.shrooms = def.shrooms || []; this.burrows = def.burrows || [];
    this.snails = (def.snails || []).map(s => {
      let len = 0; const d = [0]; for (let i = 1; i < s.p.length; i++) d.push(len += Math.hypot(s.p[i][0] - s.p[i - 1][0], s.p[i][1] - s.p[i - 1][1]));
      return { p: s.p, d, len, speed: s.speed || 0.6, r: s.r || 0.45 };
    });
    const T = this.T, mat = course.mat, wt = course.water;
    for (let n = 0; n < N; n++) {
      const mo = mat[n * 4], cl = mat[n * 4 + 1], wh = mat[n * 4 + 2], sa = mat[n * 4 + 3];
      let t = T.tension, s = T.spring, d = T.damp, v = T.visc;
      t = mix(t, 58, cl); s = mix(s, 150, cl); d = mix(d, 2.6, cl); v = mix(v, 0.2, cl);
      d = mix(d, 8, wh); d = mix(d, 6.5, sa);
      t = mix(t, 1.0, mo); s = mix(s, 3.4, mo); d = mix(d, 62, mo); v = mix(v, 0.1, mo);
      const dry = smooth(-0.15, 0.5, wt[n]);
      s = mix(260, s, dry); d = mix(34, d, dry);
      const C = 1 / 120; this.kt[n] = t * ICELL * ICELL * C; this.ks[n] = this.kt[n] * 4 + s * C; this.kd[n] = 1 / (1 + d * C); this.kv[n] = v * ICELL * ICELL * C; this.wet[n] = dry; // folded up for the 120Hz loop
    }
    for (const [x, z, r] of this.breaths) { const R = r * 2, b = this.brb; b.add(((x - R - X0) * ICELL) | 0, ((x + R - X0) * ICELL + 1) | 0, ((z - R - Z0) * ICELL) | 0, ((z + R - Z0) * ICELL + 1) | 0); }
    this.brW = this.breaths.map(([x, z, r]) => { const w = new Float32Array(N); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const dx = X0 + i * CELL - x, dz = Z0 + j * CELL - z, u = (dx * dx + dz * dz) / (r * r) * 1.6; if (u < 6) w[j * NX + i] = Math.exp(-u) * (1 - u / 6); } return w; });
    this.brA = new Float64Array(this.breaths.length); this.brV = new Float64Array(this.breaths.length);
    this.puffs = (def.puffs || []).map(([x, z]) => ({ x, z, taken: false }));
    this.movers = this.snails.map(s => ({ x: s.p[0][0], z: s.p[0][1], dir: 0, dx: 0, dz: 1, vx: 0, vz: 0, r: s.r }));
    this.mossy = (def.patches || []).some(p => p.m === 'moss');
    this.lite = false;                                                   // headless bots skip the purely visual fields (2: and forget ripples sooner)
    this.reset();
  }

  reset() {
    for (const a of [this.c, this.cv, this.h, this.hv, this.ux, this.uz, this.uvx, this.uvz, this.bx, this.bz, this.pr]) a.fill(0);
    this.cb.clear(); this.ub.clear(); this.bb.clear();
    this.li0 = NX; this.li1 = 0; this.lj0 = NZ; this.lj1 = 0;
    this.grabs.clear(); this.act.length = 0; this.events.length = 0;
    this.time = 0; this.acc = 0; this.tick = 0; this.strokes = 0; this.decayRow = 0; this.trailHot = 0;
    for (const p of this.puffs) p.taken = false;
    this.breathe(); this.glide();
    this.safeX = this.def.tee[0]; this.safeZ = this.def.tee[1];
    this.gx = 0; this.gz = 0; this.guide = 0;       // the way the last pull went, and how much it still steers Nod
    this.wx = 0; this.wy = 0; this.wz = 0;          // spin
    this.stateT = 0; this.stillT = 0; this.airT = 0; this.roughT = 0; this.digT = 0; this.drop = 0; this.tokT = 0; this.pinT = 0; this.springT = 0; this.pinX = 0; this.pinZ = 0;
    this.bedT = 0; this.bedK = 0;                   // a press on the bed calls him in, and he keeps coming for a moment after
    this.hole = null; this.hx = 0; this.hz = 0; this.hdx = 0; this.hdz = 0; this.hv0 = 0;
    const b = this.ball; b.q[0] = b.q[1] = b.q[2] = 0; b.q[3] = 1;
    this.place(this.safeX, this.safeZ, 0); this.nap = true;
  }
  place(x, z, up) {
    const b = this.ball; b.x = x; b.z = z; b.vx = b.vy = b.vz = 0; b.y = this.heightAt(x, z) + b.r + up; b.speed = 0;
    b.grounded = !up; b.state = up ? 'air' : 'rest'; this.stateT = 0; this.airT = 0; this.roughT = 0; this.stillT = 0; this.drop = 0; this.wx = this.wy = this.wz = 0;
  }
  ev(type, x, y, z, power = 1, i = 0) { if (this.events.length < 256) this.events.push({ type, x, y, z, power: clamp(power, 0, 1), i }); }

  heightAt(x, z) { return sample(this.course.base, x, z) + sample(this.h, x, z); }
  normalAt(x, z, out) {
    const e = 0.125, hx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e), hz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e), k = 1 / Math.hypot(hx, 1, hz);
    out[0] = -hx * k; out[1] = k; out[2] = -hz * k; return out;
  }

  // ---- fingers
  grab(id, x, z) {
    if (this.grabs.has(id)) this.release(id);
    const g = { ax: x, az: z, x, z, tx: x, tz: z, px: x, pz: z, vx: 0, vz: 0, ex: 0, ez: 0, d: 0, tension: 0, t: 0, end: 0, slip: false, fx: 0, fz: 1, fs: 1, bed: false };
    this.grabs.set(id, g); this.act.push(g); this.strokes++;
    const c = this.def.cup, b = this.ball; this.bedT = 0; this.bedK = 0; this.nap = false;
    g.bed = Math.hypot(x - c[0], z - c[1]) < 1 && Math.hypot(b.x - c[0], b.z - c[1]) < 3.4 && this.clearTo(c[0], c[1]);
    this.ev('press', x, this.heightAt(x, z), z, 0.5); return g;
  }
  clearTo(x, z) { // nothing between Nod and there but lawn
    const b = this.ball, C = this.course, dx = x - b.x, dz = z - b.z, l = Math.hypot(dx, dz), n = Math.ceil(l / 0.2) || 1, y0 = sample(C.base, b.x, b.z);
    for (let i = 1; i <= n; i++) {
      const px = b.x + dx * i / n, pz = b.z + dz * i / n; if (sample(C.fair, px, pz) > 0.3 || sample(C.base, px, pz) > y0 + 0.8 || (C.hasWater && sample(C.water, px, pz) < 0.2)) return false;
      for (const o of this.stones) if (Math.hypot(o[0] - px, o[1] - pz) < o[2] + 0.26) return false;
      for (const o of this.shrooms) if (Math.hypot(o[0] - px, o[1] - pz) < o[2] + 0.26) return false;
      for (const o of this.burrows) if (Math.hypot(o[0] - px, o[1] - pz) < 0.5) return false;
    }
    return true;
  }
  move(id, x, z) {
    const g = this.grabs.get(id); if (!g || !(Math.abs(x) < 1e4 && Math.abs(z) < 1e4)) return;
    const dx = x - g.ax, dz = z - g.az, d = Math.hypot(dx, dz), S = this.T.slack;
    if (d <= S) { g.tx = x; g.tz = z; return; }
    g.tx = g.ax + dx / d * S; g.tz = g.az + dz / d * S;                  // past the slack the grass slides out of the fingers
    g.slip = true; g.end = 0.03; this.grabs.delete(id);
  }
  release(id) { const g = this.grabs.get(id); if (!g) return; g.end = 0.02; this.grabs.delete(id); }

  brush(x, z, dx, dz) { // a hovering mouse: strokes the blades, the cloth barely quivers, Nod sleeps on
    const l = Math.hypot(dx, dz); if (!(l > 1e-4) || !(Math.abs(x) < W / 2) || !(Math.abs(z) < L / 2)) return;
    this.comb(x, z, dx / l * 0.7, dz / l * 0.7, 0.6, Math.min(0.4, l * 1.6), 0.15);
    const b = this.ball, away = smooth(0.7, 1.4, Math.hypot(x - b.x, z - b.z)); if (away > 0) this.thump(x, z, Math.min(0.4, l * 3) * away, 0.6);
  }

  letGo(g) { // spring back; the fold keeps some of its forward run
    const f = (g.slip ? 0.95 : 0.4) * Math.min(1, g.d), s = Math.sqrt(this.T.tension) * ICELL * 0.5, c = this.c, cv = this.cv, w = this.wet, mat = this.course.mat;
    const o = (1 - Math.min(1, g.d)) * 0.6;           // a plain press lets go all round, as a ring
    {
      const R = 3.4, i0 = clamp(((g.x - R - X0) * ICELL) | 0, 1, NX - 2), i1 = clamp(((g.x + R - X0) * ICELL) | 0, 1, NX - 2), j0 = clamp(((g.z - R - Z0) * ICELL) | 0, 1, NZ - 2), j1 = clamp(((g.z + R - Z0) * ICELL) | 0, 1, NZ - 2);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const n = j * NX + i, x = X0 + i * CELL - g.x, z = Z0 + j * CELL - g.z, k = o / (Math.hypot(x, z) + 0.3);
        cv[n] -= s * w[n] * (1 - mat[n * 4]) * ((c[n + 1] - c[n - 1]) * (g.ex * f + x * k) + (c[n + NX] - c[n - NX]) * (g.ez * f + z * k));
      }
    }
    this.ev(g.slip ? 'slip' : 'release', g.x, this.heightAt(g.x, g.z), g.z, g.slip ? 1 : Math.max(g.tension, Math.min(0.6, g.t)));
  }

  fingers(dt) { // 240Hz: ease each finger toward where the hand says it is, so motion between frames is smooth
    for (let k = this.act.length - 1; k >= 0; k--) {
      const g = this.act[k], a = 1 - Math.exp(-dt * 95), ox = g.x, oz = g.z;
      g.t += dt; g.x += (g.tx - g.x) * a; g.z += (g.tz - g.z) * a;
      g.vx = (g.x - ox) / dt; g.vz = (g.z - oz) / dt;
      const dx = g.x - g.ax, dz = g.z - g.az; g.d = Math.hypot(dx, dz); g.tension = Math.min(1, g.d / this.T.slack);
      if (g.d > 0.04) {
        const m = 1 - Math.exp(-dt * 60), ex = dx / g.d, ez = dz / g.d; if (!g.ex && !g.ez) { g.ex = ex; g.ez = ez; }
        g.ex += (ex - g.ex) * m; g.ez += (ez - g.ez) * m; const l = Math.hypot(g.ex, g.ez) || 1; g.ex /= l; g.ez /= l;
      }
      if (g.end > 0) { g.end -= dt; if (g.end <= 0) { this.letGo(g); this.act.splice(k, 1); } }
    }
  }

  // The shape a finger wants: a dimple, a fold bunched up ahead of a pull, a stretched trough behind it.
  press(g, dt) {
    const T = this.T, a = g.tension;
    const depth = (T.press1 * ease(g.t / 0.09) + (T.press2 - T.press1) * ease((g.t - 0.05) / 0.45)) * (1 - 0.35 * a), lip = T.lip * ease(g.t / 0.2) * (1 - a);
    const amp = T.fold * Math.pow(a, 0.8), trough = 0.26 * a, ex = g.ex, ez = g.ez;
    // a press out of his reach sags toward him: the dimple becomes a long scoop, shallower the further it has to go
    const B = this.ball, bx = B.x - g.x, bz = B.z - g.z, bd = Math.hypot(bx, bz); let fs = 1;
    if (bd > 0.95) { g.fx = bx / bd; g.fz = bz / bd; fs = mix(1, 0.95 / bd, (1 - smooth(3.3, 3.8, bd)) * (1 - smooth(0.1, 0.5, g.d))); }
    g.fs += (fs - g.fs) * (1 - Math.exp(-dt * 30)); const fk = g.fs * g.fs - 1, fx = g.fx, fz = g.fz, R = fk < -0.02 ? 3.1 + 2 * (1 - g.fs) : 3.1;
    const i0 = clamp(((g.x - R - X0) * ICELL) | 0, 1, NX - 2), i1 = clamp(((g.x + R - X0) * ICELL) | 0, 1, NX - 2), j0 = clamp(((g.z - R - Z0) * ICELL) | 0, 1, NZ - 2), j1 = clamp(((g.z + R - Z0) * ICELL) | 0, 1, NZ - 2);
    this.cb.add(i0, i1, j0, j1);
    const iR = 1 / (T.pressR * T.pressR), iF = 1 / (T.foldW * T.foldW), c = this.c, cv = this.cv, wet = this.wet, K = 4200 * dt, D = 125 * dt;
    for (let j = j0; j <= j1; j++) {
      const z = Z0 + j * CELL - g.z;
      for (let i = i0; i <= i1; i++) {
        const x = X0 + i * CELL - g.x, sc = x * fx + z * fz, r2 = x * x + z * z + (sc > 0 ? sc * sc * fk : 0); if (r2 > 9.6) continue;
        const n = j * NX + i, s = x * ex + z * ez, q = z * ex - x * ez, q2 = q * q;
        const p = Math.max(0, 1 - r2 * iR), dim = p * p;
        let t = -depth * dim, w = gs(r2 * 0.42);
        if (lip > 0.002) { const r = Math.sqrt(r2) - 1.95; t += lip * gs(r * r * 7); }
        if (a > 0.01) {
          const f = s - T.foldAt + 0.1 * q2, fold = gs(f * f * iF + q2 * 0.36), b = s + 1.1, back = gs(b * b * 0.7 + q2 * 0.6);
          t += amp * fold * (1 - 0.75 * dim) - trough * back; w = Math.max(w, 0.9 * fold, 0.5 * back * a);
        }
        w *= wet[n];
        cv[n] = (cv[n] + K * w * (t - c[n])) / (1 + D * w);
      }
    }
  }

  cloth(dt) { // damped membrane over the active box; the box follows the energy
    const b = this.cb; if (b.empty) return; if (this.lite && !this.act.length) this.fence();
    const { c, cv, kt, ks, kd, kv, colE } = this, eps = this.lite ? EPS * this.lite * 5 : EPS, veps = eps * 10;
    const i0 = Math.max(1, b.i0 - 2), i1 = Math.min(NX - 2, b.i1 + 2), j0 = Math.max(1, b.j0 - 2), j1 = Math.min(NZ - 2, b.j1 + 2);
    colE.fill(0, i0, i1 + 1);
    let nj0 = NZ, nj1 = -1;
    for (let j = j0; j <= j1 + 1; j++) {
      if (j <= j1) { // speeds of this row...
        let o = cv[j * NX + i0 - 1];
        for (let n = j * NX + i0, e = j * NX + i1; n <= e; n++) {
          const h = c[n], v = cv[n], r = cv[n + 1];
          cv[n] = (v + kt[n] * (c[n - 1] + c[n + 1] + c[n - NX] + c[n + NX]) - ks[n] * h + kv[n] * (o + r + cv[n - NX] + cv[n + NX] - 4 * v)) * kd[n];
          o = v;
        }
      }
      if (j === j0) continue;
      const J = (j - 1) * NX; let hot = 0;  // ...then the row above it can move
      for (let i = i0, n = J + i0; i <= i1; i++, n++) {
        const v = cv[n], h = c[n] + v * dt; c[n] = h;
        if (h > eps || h < -eps || v > veps || v < -veps) { hot = 1; colE[i] = 1; }
      }
      if (hot) { if (j - 1 < nj0) nj0 = j - 1; nj1 = j - 1; } else { c.fill(0, J + i0, J + i1 + 1); cv.fill(0, J + i0, J + i1 + 1); }
    }
    if (nj1 < 0) { b.clear(); return; }
    let ni0 = i0, ni1 = i1; while (ni0 < i1 && !colE[ni0]) ni0++; while (ni1 > ni0 && !colE[ni1]) ni1--;
    for (let j = nj0; j <= nj1; j++) { const o = j * NX; for (let i = i0; i < ni0; i++) c[o + i] = cv[o + i] = 0; for (let i = ni1 + 1; i <= i1; i++) c[o + i] = cv[o + i] = 0; }
    b.i0 = ni0; b.i1 = ni1; b.j0 = nj0; b.j1 = nj1;
  }

  fence() { // bots only: forget ripples that have run well clear of Nod
    const b = this.cb, B = this.ball, r = this.lite > 1 ? 18 : 27, ci = ((B.x - X0) * ICELL) | 0, cj = ((B.z - Z0) * ICELL) | 0, i0 = Math.max(b.i0, ci - r), i1 = Math.min(b.i1, ci + r), j0 = Math.max(b.j0, cj - r), j1 = Math.min(b.j1, cj + r);
    if (this.mossy || (i0 === b.i0 && i1 === b.i1 && j0 === b.j0 && j1 === b.j1)) return;
    for (let j = b.j0; j <= b.j1; j++) { const o = j * NX, out = j < j0 || j > j1 || i0 > i1; if (out) { this.c.fill(0, o + b.i0, o + b.i1 + 1); this.cv.fill(0, o + b.i0, o + b.i1 + 1); continue; } for (let i = b.i0; i < i0; i++) this.c[o + i] = this.cv[o + i] = 0; for (let i = i1 + 1; i <= b.i1; i++) this.c[o + i] = this.cv[o + i] = 0; }
    if (i0 > i1 || j0 > j1) b.clear(); else { b.i0 = i0; b.i1 = i1; b.j0 = j0; b.j1 = j1; }
  }

  slide(dt) { // sideways slide of the cloth, 60Hz. Visual: the ball reads the fingers directly.
    const { ux, uz, uvx, uvz, act } = this, b = this.ub, mat = this.course.mat;
    for (let k = 0; k < act.length; k++) {
      const g = act[k]; if (g.d < 0.01) continue;
      const Rf = 2, Rb = Math.max(2, 1.15 * g.d), R = Math.max(Rf, Rb) * 1.6;   // longer behind: the cloth stretches there and never folds through itself
      const dx = g.x - g.ax, dz = g.z - g.az, a = 1 - Math.exp(-dt * 42);
      const i0 = clamp(((g.x - R - X0) * ICELL) | 0, 1, NX - 2), i1 = clamp(((g.x + R - X0) * ICELL) | 0, 1, NX - 2), j0 = clamp(((g.z - R - Z0) * ICELL) | 0, 1, NZ - 2), j1 = clamp(((g.z + R - Z0) * ICELL) | 0, 1, NZ - 2);
      b.add(i0, i1, j0, j1);
      const iF = 1 / (Rf * Rf), iB = 1 / (Rb * Rb);
      for (let j = j0; j <= j1; j++) { const z = Z0 + j * CELL - g.z; for (let i = i0; i <= i1; i++) {
        const x = X0 + i * CELL - g.x, s = x * g.ex + z * g.ez, q = z * g.ex - x * g.ez, f = gs(s * s * (s > 0 ? iF : iB) + q * q * 0.3); if (f < 0.002) continue;
        const n = j * NX + i, m = a * Math.min(1, f * 3);
        const nx = ux[n] + (dx * f - ux[n]) * m, nz = uz[n] + (dz * f - uz[n]) * m;
        uvx[n] = (nx - ux[n]) / dt * 0.3; uvz[n] = (nz - uz[n]) / dt * 0.3; ux[n] = nx; uz[n] = nz;
      } }
    }
    if (b.empty) return;
    const hold = act.length > 0; let hot = 0;
    for (let j = b.j0; j <= b.j1; j++) for (let i = b.i0, n = j * NX + i; i <= b.i1; i++, n++) {
      if (ux[n] === 0 && uz[n] === 0) continue;
      const mo = mat[n * 4], cl = mat[n * 4 + 1], K = (mo > 0 ? 110 * (1 - mo) + 1.2 * mo : 110) * (1 + cl) * dt, D = 1 / (1 + (mo > 0 ? 10 + 14 * mo : 10 - 5 * cl) * dt);
      uvx[n] = (uvx[n] - K * ux[n]) * D; uvz[n] = (uvz[n] - K * uz[n]) * D; ux[n] += uvx[n] * dt; uz[n] += uvz[n] * dt;
      if (Math.abs(ux[n]) + Math.abs(uz[n]) + 0.05 * (Math.abs(uvx[n]) + Math.abs(uvz[n])) > 1e-3) hot = 1; else ux[n] = uz[n] = uvx[n] = uvz[n] = 0;
    }
    if (!hot && !hold) b.clear();
  }

  comb(x, z, dx, dz, r, k, flat) { // brush the blades over along a direction
    const i0 = clamp(((x - r - X0) * ICELL + 1) | 0, 1, NX - 2), i1 = clamp(((x + r - X0) * ICELL) | 0, 1, NX - 2), j0 = clamp(((z - r - Z0) * ICELL + 1) | 0, 1, NZ - 2), j1 = clamp(((z + r - Z0) * ICELL) | 0, 1, NZ - 2), ir = 1 / (r * r);
    this.bb.add(i0, i1, j0, j1);
    const { bx, bz, pr } = this;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X0 + i * CELL - x, pz = Z0 + j * CELL - z, u = 1 - (px * px + pz * pz) * ir; if (u <= 0) continue;
      const n = j * NX + i, a = Math.min(1, k * u * 1.6); bx[n] += (dx - bx[n]) * a; bz[n] += (dz - bz[n]) * a;
      const f = flat * Math.min(1, u * 1.8); if (f > pr[n]) pr[n] += (f - pr[n]) * 0.35;
    }
  }
  trails(dt) { // 60Hz
    for (let k = 0; k < this.act.length; k++) {
      const g = this.act[k], mx = g.x - g.px, mz = g.z - g.pz, l = Math.hypot(mx, mz);
      if (l > 0.004) {
        const st = Math.min(4, Math.ceil(l / 0.35)); for (let i = 1; i <= st; i++) this.comb(g.px + mx * i / st, g.pz + mz * i / st, mx / l * 0.95, mz / l * 0.95, 0.95, Math.min(0.8, l * 3.2 / st), 0.75);
      } else this.comb(g.x, g.z, 0, 0, 0.6, 0, 0.8);
      g.px = g.x; g.pz = g.z;
    }
    const b = this.ball, v = Math.hypot(b.vx, b.vz);
    if (b.grounded && v > 0.12 && b.state === 'roll') this.comb(b.x, b.z, b.vx / v, b.vz / v, 0.38, Math.min(0.85, v * dt * 9), 0.9);
    else if (b.state === 'rest' && this.tick % 32 === 0) this.comb(b.x, b.z, 0, 0, 0.34, 0, 0.9);
    const B = this.bb; if (B.empty) return;
    const { bx, bz, pr } = this, kb = Math.exp(-dt * 8 / 11), kp = Math.exp(-dt * 8 / 4.5);   // an eighth of the rows each frame
    this.decayRow = (this.decayRow + 1) & 7; if (this.decayRow === 0) this.trailHot = 0;
    for (let j = B.j0 + this.decayRow; j <= B.j1; j += 8) for (let n = j * NX + B.i0, e = j * NX + B.i1; n <= e; n++) {
      if (bx[n] === 0 && bz[n] === 0 && pr[n] === 0) continue;
      bx[n] *= kb; bz[n] *= kb; pr[n] *= kp;
      if (Math.abs(bx[n]) + Math.abs(bz[n]) + pr[n] < 0.004) bx[n] = bz[n] = pr[n] = 0; else this.trailHot = 1;
    }
    if (this.decayRow === 7 && !this.trailHot) B.clear();
  }

  breathe() { // h = cloth + sleeping hills
    if (!this.breaths.length) return;
    for (let k = 0; k < this.breaths.length; k++) { const [, , , h, T, ph = 0] = this.breaths[k], a = 2 * Math.PI * (this.time / T + ph); this.brA[k] = h * (0.5 - 0.5 * Math.cos(a)); this.brV[k] = h * Math.PI / T * Math.sin(a); }
    const { h, hv, c, cv, brb: R, cb: B, brA, brV, brW } = this;
    // the last composed box is rewritten too, since the cloth box shrinks
    const i0 = Math.min(R.i0, B.i0, this.li0), i1 = Math.max(R.i1, B.i1, this.li1), j0 = Math.min(R.j0, B.j0, this.lj0), j1 = Math.max(R.j1, B.j1, this.lj1);
    for (let j = j0; j <= j1; j++) for (let n = j * NX + i0, e = j * NX + i1; n <= e; n++) {
      let a = c[n], v = cv[n]; for (let k = 0; k < brA.length; k++) { const w = brW[k][n]; if (w) { a += w * brA[k]; v += w * brV[k]; } } h[n] = a; hv[n] = v;
    }
    this.li0 = B.i0; this.li1 = B.i1; this.lj0 = B.j0; this.lj1 = B.j1;
  }
  glide() { // snails: there and back, easing at the ends
    for (let k = 0; k < this.snails.length; k++) {
      const s = this.snails[k], m = this.movers[k], T = s.len / s.speed, ph = (this.time / T) % 2, f = ph < 1 ? ph : 2 - ph, sg = ph < 1 ? 1 : -1;
      const d = (f - 0.75 * Math.sin(2 * Math.PI * f) / (2 * Math.PI)) * s.len, de = (1 - 0.75 * Math.cos(2 * Math.PI * f)) * s.speed * sg;
      let i = 1; while (i < s.d.length - 1 && s.d[i] < d) i++;
      const a = s.p[i - 1], b = s.p[i], l = s.d[i] - s.d[i - 1] || 1, u = clamp((d - s.d[i - 1]) / l, 0, 1), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
      m.x = mix(a[0], b[0], u); m.z = mix(a[1], b[1], u); m.vx = dx * de; m.vz = dz * de;
      const r = this.time ? 0.03 : 1; m.dx += (dx * sg - m.dx) * r; m.dz += (dz * sg - m.dz) * r; m.dir = Math.atan2(m.dx, m.dz);
    }
  }

  step(dt) {
    this.acc = Math.min(this.acc + (dt > 0 ? dt : 0), 0.1);
    while (this.acc >= DT - 1e-9) {
      this.acc -= DT; this.time += DT; this.tick++;
      if (this.act.length) this.fingers(DT);
      if (this.tick & 1) {
        for (let k = 0; k < this.act.length; k++) this.press(this.act[k], DT * 2);
        this.cloth(DT * 2);
        if (this.breaths.length) this.breathe();
        if (this.snails.length) this.glide();
      }
      if ((this.tick & 3) === 0 && !this.lite) { this.slide(DT * 4); this.trails(DT * 4); }
      this.nod(DT);
    }
  }

  surf(x, z) { // everything Nod needs to know about the ground: solid slope, cloth slope, height, rise speed
    const s = this.s, base = this.course.base, u = clamp((x - X0) * ICELL, 1, NX - 2.001), v = clamp((z - Z0) * ICELL, 1, NZ - 2.001), i = u | 0, j = v | 0, a = u - i, b = v - j, n = j * NX + i;
    const A = (1 - a) * (1 - b), B = a * (1 - b), C = (1 - a) * b, D = a * b, n1 = n + 1, n2 = n + NX, n3 = n2 + 1, c = this.c, h = this.h, k = 0.5 * ICELL;
    s[0] = A * (base[n] + h[n]) + B * (base[n1] + h[n1]) + C * (base[n2] + h[n2]) + D * (base[n3] + h[n3]);
    s[1] = k * (A * (base[n + 1] - base[n - 1]) + B * (base[n1 + 1] - base[n]) + C * (base[n2 + 1] - base[n2 - 1]) + D * (base[n3 + 1] - base[n2]));
    s[2] = k * (A * (base[n2] - base[n - NX]) + B * (base[n3] - base[n1 - NX]) + C * (base[n2 + NX] - base[n]) + D * (base[n3 + NX] - base[n1]));
    s[3] = k * (A * (c[n + 1] - c[n - 1]) + B * (c[n1 + 1] - c[n]) + C * (c[n2 + 1] - c[n2 - 1]) + D * (c[n3 + 1] - c[n2]));
    s[4] = k * (A * (c[n2] - c[n - NX]) + B * (c[n3] - c[n1 - NX]) + C * (c[n2 + NX] - c[n]) + D * (c[n3 + NX] - c[n1]));
    s[5] = A * this.cv[n] + B * this.cv[n1] + C * this.cv[n2] + D * this.cv[n3];
    s[6] = 0;
    if (h !== c) { // breathing hills count as solid ground that happens to move
      s[1] += k * (A * (h[n + 1] - h[n - 1]) + B * (h[n1 + 1] - h[n]) + C * (h[n2 + 1] - h[n2 - 1]) + D * (h[n3 + 1] - h[n2])) - s[3];
      s[2] += k * (A * (h[n2] - h[n - NX]) + B * (h[n3] - h[n1 - NX]) + C * (h[n2 + NX] - h[n]) + D * (h[n3 + NX] - h[n1])) - s[4];
      s[6] = A * this.hv[n] + B * this.hv[n1] + C * this.hv[n2] + D * this.hv[n3] - s[5];
    }
    const m = this.m, mt = this.course.mat; for (let q = 0; q < 4; q++) m[q] = A * mt[n * 4 + q] + B * mt[n1 * 4 + q] + C * mt[n2 * 4 + q] + D * mt[n3 * 4 + q];
  }

  thump(x, z, v, r = 0.95) { // a landing pushes the blanket down and sends a ripple out
    const i0 = clamp(((x - r - X0) * ICELL) | 0, 1, NX - 2), i1 = clamp(((x + r - X0) * ICELL) | 0, 1, NX - 2), j0 = clamp(((z - r - Z0) * ICELL) | 0, 1, NZ - 2), j1 = clamp(((z + r - Z0) * ICELL) | 0, 1, NZ - 2);
    this.cb.add(i0, i1, j0, j1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = X0 + i * CELL - x, dz = Z0 + j * CELL - z, u = 1 - (dx * dx + dz * dz) / (r * r); if (u > 0) this.cv[j * NX + i] -= v * u * u; }
  }
  back() { this.place(this.safeX, this.safeZ, 0.9); this.ev('back', this.safeX, this.ball.y, this.safeZ, 0.5); this.guide = 0; this.digT = 0.5; this.nap = true; }   // and there he stays until somebody touches the lawn

  remember(x, z) { // where a splash will put him back. Clover beside water is no place to start again from: walk away from the water until there is room for a run at it
    const C = this.course, w = C.water, at = (X, Z) => C.mat[(clamp(Math.round((Z - Z0) * ICELL), 0, NZ - 1) * NX + clamp(Math.round((X - X0) * ICELL), 0, NX - 1)) * 4 + 1] > 0.05;
    if (C.hasWater && sample(w, x, z) < 2.4) {
      let X = x, Z = z, on = at(x, z), room = 0;
      for (let k = 0; k < 40; k++) {
        const gx = sample(w, X + 0.2, Z) - sample(w, X - 0.2, Z), gz = sample(w, X, Z + 0.2) - sample(w, X, Z - 0.2), l = Math.hypot(gx, gz); if (l < 1e-4) break;
        X += gx / l * 0.1; Z += gz / l * 0.1; if (at(X, Z)) { on = true; room = 0; } else room += 0.1;
        if (!on && k > 14) break;                                           // no clover this way: he is fine where he is
        if (sample(C.fair, X, Z) > -0.35) return;                             // ran out of lawn, so the spot before this one stands
        if (on && room > 0.75) { if ([...this.stones, ...this.shrooms].some(o => Math.hypot(X - o[0], Z - o[1]) < o[2] + 0.5)) return; x = X; z = Z; break; }
      }
    }
    this.safeX = x; this.safeZ = z;
  }
  // ---- putting a hole down and picking it up again: everything that matters, small enough to store ----
  keep() {
    const b = this.ball, r = v => +v.toFixed(3), o = { x: r(b.x), z: r(b.z), s: [r(this.safeX), r(this.safeZ)], t: r(this.time), p: this.puffs.map(p => +p.taken) };
    if (b.state === 'wet') { o.x = o.s[0]; o.z = o.s[1]; } else if (b.state === 'tunnel' && this.hole) { o.x = r(this.hole[2]); o.z = r(this.hole[3]); } else if (b.state === 'sink') { o.x = r(this.def.cup[0]); o.z = r(this.def.cup[1]); o.in = 1; }
    else if (b.state !== 'rest') o.v = [r(b.y), r(b.vx), r(b.vy), r(b.vz), +!b.grounded];
    if (this.mossy) { let s = ''; for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) { const n = j * NX + i; if (this.course.mat[n * 4] > 0.5) s += DENT[clamp(Math.round((this.c[n] + 0.95) * 50), 0, 63)]; } if (/[^v-x]/.test(s)) o.m = s; }
    return o;
  }
  pick(o) {
    this.time = o.t; for (let k = 0; k < this.puffs.length; k++) this.puffs[k].taken = !!o.p[k];
    if (this.mossy && o.m) {
      const c = this.c, mat = this.course.mat; let k = 0; for (let j = 0; j < NZ; j += 2) for (let i = 0; i < NX; i += 2) { const n = j * NX + i; if (mat[n * 4] > 0.5) { const v = DENT.indexOf(o.m[k++]); if (v >= 0) c[n] = v / 50 - 0.95; this.cb.add(i - 2, i + 2, j - 2, j + 2); } }
      for (let j = 0; j < NZ; j += 2) for (let i = 1; i < NX - 1; i += 2) c[j * NX + i] = (c[j * NX + i - 1] + c[j * NX + i + 1]) / 2;
      for (let j = 1; j < NZ - 1; j += 2) for (let i = 0; i < NX; i++) c[j * NX + i] = (c[(j - 1) * NX + i] + c[(j + 1) * NX + i]) / 2;
    }
    this.breathe(); this.glide(); this.safeX = o.s[0]; this.safeZ = o.s[1]; this.place(o.x, o.z, 0); const b = this.ball; this.nap = !o.v && !o.in;
    if (o.v) { b.y = Math.max(b.y, o.v[0]); b.vx = o.v[1]; b.vy = o.v[2]; b.vz = o.v[3]; b.speed = Math.hypot(b.vx, b.vz); b.grounded = !o.v[4]; b.state = o.v[4] ? 'air' : 'roll'; }
  }
  nod(dt) {
    const b = this.ball, T = this.T, def = this.def; this.stateT += dt; if (this.tokT > 0) this.tokT -= dt; if (this.digT > 0) this.digT -= dt;
    if (b.state === 'home') return;
    if (b.state === 'sink') {
      const k = 1 - Math.exp(-dt * 14), yt = sample(this.course.base, def.cup[0], def.cup[1]) - 0.62;
      b.vx = (def.cup[0] - b.x) * 9; b.vz = (def.cup[1] - b.z) * 9; b.x += (def.cup[0] - b.x) * k; b.z += (def.cup[1] - b.z) * k;
      b.vy -= T.g * dt; b.y += b.vy * dt; if (b.y < yt) { b.y = yt; b.vy = b.vy < -1.2 ? -b.vy * 0.28 : 0; }
      this.spin(dt); b.speed = Math.hypot(b.vx, b.vz);
      if (this.stateT > 0.65) { b.state = 'home'; b.vx = b.vy = b.vz = b.speed = 0; this.ev('home', b.x, b.y, b.z, 1); }
      return;
    }
    if (b.state === 'wet') {
      b.vx *= 1 - 5 * dt; b.vz *= 1 - 5 * dt; b.x += b.vx * dt; b.z += b.vz * dt;
      const yt = WATER_Y - 0.02 + 0.05 * Math.sin(this.stateT * 9) - 0.5 * smooth(0.45, 0.9, this.stateT); b.vy += ((yt - b.y) * 70 - b.vy * 7) * dt; b.y += b.vy * dt; b.speed = Math.hypot(b.vx, b.vz);
      if (this.stateT > 0.9) this.back(); return;
    }
    if (b.state === 'tunnel') {
      const o = this.hole, u = ease(this.stateT / 0.7); b.x = mix(this.hx, o[2], u); b.z = mix(this.hz, o[3], u); b.y = this.heightAt(b.x, b.z) - 0.6; b.speed = 0;
      if (this.stateT >= 0.7) {
        const own = o.length > 5, a = own ? Math.hypot(o[4], o[5]) || 1 : 1, dx = own ? o[4] / a : this.hdx, dz = own ? o[5] / a : this.hdz, v = clamp(this.hv0 * 0.7, 2.2, 4.2);
        b.x = o[2]; b.z = o[3]; b.y = this.heightAt(b.x, b.z) + b.r * 0.6; b.vx = dx * v; b.vz = dz * v; b.vy = 2.6; b.state = 'air'; b.grounded = false; this.stateT = 0; this.airT = 0; this.digT = 0.7; this.ev('tunnel', b.x, b.y, b.z, 0.7, 1);
      }
      return;
    }
    // asleep on a still blanket: nothing to do
    if (b.state === 'rest' && !this.act.length && !this.breaths.length && !this.snails.length && this.cb.empty) return;

    this.surf(b.x, b.z);
    const s = this.s, m = this.m, clover = m[1], off = b.r * Math.min(1.25, Math.sqrt(1 + (s[1] + s[3]) ** 2 + (s[2] + s[4]) ** 2));
    let gap = b.y - s[0] - off;

    // --- fingers: gripped cloth carries him
    let cvx = 0, cvz = 0, grip = 0, fast = 0, tow = 0, tx = 0, tz = 0, bed = 0;
    for (let k = 0; k < this.act.length; k++) {
      const g = this.act[k], dx = g.x - g.ax, dz = g.z - g.az, l2 = dx * dx + dz * dz, t = l2 > 1e-6 ? clamp(((b.x - g.ax) * dx + (b.z - g.az) * dz) / l2, 0, 1) : 0;
      const dist = Math.hypot(b.x - g.ax - dx * t, b.z - g.az - dz * t), w = (1 - smooth(1.5, 2.6, dist)) * (1 - smooth(0.25, 0.8, gap));
      if (w <= 0) continue;
      const sp = Math.hypot(g.vx, g.vz); if (w > grip) grip = w; cvx += g.vx * w; cvz += g.vz * w;
      if (g.d > 0.05) { fast = Math.max(fast, w * smooth(0.3, 4, sp)); const u = w * smooth(0.05, 0.3, g.d); if (u > this.guide) this.guide = u; this.gx = g.ex; this.gz = g.ez; }
      if (g.d > 0.15) { const lag = (g.x - b.x) * g.ex + (g.z - b.z) * g.ez; if (lag > 0.15) { const u = Math.min(T.tow * g.d, sp + T.reel * lag); if (u > tow) { tow = u; tx = g.ex; tz = g.ez; } } }   // left behind: the cloth reels him in
    }
    for (let k = 0; k < this.act.length; k++) { const g = this.act[k]; if (!g.bed) continue; if (g.d > 0.45) { g.bed = false; this.bedT = 0; continue; } bed = Math.max(bed, ease(g.t / 0.16) * (1 - smooth(0.15, 0.45, g.d))); this.bedT = Math.min(1.1, 0.12 + g.t * 2.2); }
    if (this.bedT > 0) { if (!bed) { this.bedT -= dt; bed = ease(this.bedT / 0.3); } }
    if (grip === 0) this.guide *= Math.exp(-dt * 3.2);
    const near = b.grounded || gap < 0.3;

    // --- slopes. Cloth slope is steered by the pull so Nod goes where the finger went.
    let cx = s[3], cz = s[4]; const G = this.guide;
    if (G > 0.01) {
      const al = cx * this.gx + cz * this.gz, la = cz * this.gx - cx * this.gz, run = b.vx * this.gx + b.vz * this.gz, q = G * smooth(0.8, 3.5, Math.max(run, fast * 6));
      const al2 = al > 0 ? al * (1 - 0.82 * q) : al * (1 - 0.25 * q), la2 = la * (1 - 0.86 * G);
      cx = al2 * this.gx - la2 * this.gz; cz = al2 * this.gz + la2 * this.gx;
    }
    const sx = s[1] + cx, sz = s[2] + cz, sl2 = sx * sx + sz * sz;

    // --- vertical: rides the surface, leaves it when it drops away or throws him
    const cap = mix(mix(T.hop, T.foldHop, G * smooth(0.5, 2.5, Math.hypot(b.vx, b.vz))), T.cloverHop, clover);
    const lift = Math.min(s[5] * mix(1, 1.25, clover) + s[3] * b.vx + s[4] * b.vz, cap), vs = s[1] * b.vx + s[2] * b.vz + s[6] + lift;
    const hv2 = b.vx * b.vx + b.vz * b.vz, snug = gap > 0 && gap < 0.3 && b.vy < 0.3 && hv2 < 4 && s[5] < -0.4 ? 3 : 1;       // sinking cloth takes him down with it
    let push = 0; b.vy -= T.g * snug * dt; b.y += b.vy * dt; gap = b.y - s[0] - off - vs * dt;
    if (gap <= 0) {
      const hit = vs - b.vy, solid = clamp(s[1] * b.vx + s[2] * b.vz + s[6] - b.vy, 0, hit > 0 ? hit : 0); b.y = s[0] + off + vs * dt;   // the lawn itself is firm, the cloth gives
      if (hit <= 0) { /* the ground is dropping away faster than he is */ }
      else if (!b.grounded) {
        const e = mix(0.2, 0.56, clover) * (1 - 0.8 * m[2]), up = hit * e > 0.55 + clover * 0.5;
        if (this.airT > 0.07 && hit > 1.1) { this.ev('land', b.x, b.y, b.z, hit / 9); this.thump(b.x, b.z, Math.min(5, hit * 0.42) * (1 - clover * 0.8)); }
        push = Math.max(Math.min(hit, 2.4), solid); b.vy += hit * (up ? 1 + e : 1) / (1 + sl2);
        if (up) { const k = push * (1 + e) * IN / (1 + sl2); b.vx -= sx * k; b.vz -= sz * k; push = 0; } else b.grounded = true;
      } else { b.vy = vs; push = Math.max(Math.min(hit, T.g * dt * (clover > 0.3 ? 5 : 3)), solid); }
      if (hit > 0) this.airT = 0;
    } else if (gap > 0.02 || b.vy - vs > 0.9) { b.grounded = false; if (gap > 0.09) this.airT += dt; if (b.vy > cap + 6) b.vy = cap + 6; }
    else if (b.grounded) { push = T.g * dt * 0.7; if (gap > 0.004) b.y -= Math.min(gap, 0.6 * dt); }

    // --- clover is a trampoline: roll onto it at a trot, with nobody holding on, and up he goes
    if (this.springT > 0) this.springT -= dt;
    else if (clover > 0.5 && gap < 0.03 && grip < 0.3 && this.digT <= 0) {
      const hs = Math.hypot(b.vx, b.vz), up = T.spring1;
      if (hs > 1.2 && b.vy < up) { const k = Math.max(1.06, Math.min(T.spring2 / hs, 2.6)); b.vx *= k; b.vz *= k; b.vy = up; b.grounded = false; this.springT = 0.2; this.thump(b.x, b.z, 3.5, 0.8); this.ev('land', b.x, b.y, b.z, 0.55); }
    }

    const gr = b.grounded, fair = sample(this.course.fair, b.x, b.z);
    if (push > 0) { const k = push * IN / (1 + sl2); b.vx -= sx * k; b.vz -= sz * k; }

    // --- carried by the cloth
    if (grip > 0 && near) {
      const rx = cvx - b.vx, rz = cvz - b.vz, cs = Math.hypot(cvx, cvz), ahead = cs > 0.3 ? (rx * cvx + rz * cvz) / cs : -1;
      const k = (ahead > 0 ? T.carry : T.carry * 0.35) * grip * mix(1, 0.75, m[2]) * mix(1, 0.8, m[3]), a = 1 - Math.exp(-k * dt);
      b.vx += rx * a; b.vz += rz * a;
      if (tow > 0) { const run = b.vx * tx + b.vz * tz, f = (tow - run) * (1 - Math.exp(-dt * T.haul * grip)); if (f > 0) { b.vx += tx * f; b.vz += tz * f; } }
    }
    if (bed > 0 && near) { // called to bed: he comes at a pace that will just carry him in
      const ex = def.cup[0] - b.x, ez = def.cup[1] - b.z, d = Math.hypot(ex, ez);
      if (d < 3.7 && d > 0.05) { const v = Math.min(4.4, 1.3 + 1.05 * d), ax = ex / d * v - b.vx, az = ez / d * v - b.vz, l = Math.hypot(ax, az), f = Math.min(1, T.call * bed * dt / (l + 1e-6)); b.vx += ax * f; b.vz += az * f; }
    }

    // --- cup, rough, drag
    const dcx = def.cup[0] - b.x, dcz = def.cup[1] - b.z, dc = Math.hypot(dcx, dcz), hs = Math.hypot(b.vx, b.vz);
    if (dc < CUP_R + 0.02 && b.y - b.r < sample(this.course.base, b.x, b.z) + 0.32) {
      this.drop += (gr ? 1 : 0.7) * dt; const need = 0.122 + 0.05 * (dc / CUP_R), pull = 7 * dt;
      b.vx += dcx / (dc + 0.05) * pull; b.vz += dcz / (dc + 0.05) * pull;
      if (this.drop > need || hs < 2.2) { b.state = 'sink'; b.grounded = false; b.vy = Math.min(b.vy, -0.5); this.stateT = 0; this.drop = 0; this.ev('sink', def.cup[0], b.y, def.cup[1], clamp(hs / 6, 0.15, 1)); return; }
    } else {
      if (this.drop > 0.045 && gr) { // too fast: rattles the far lip
        const u = clamp(this.drop / 0.12, 0, 1); b.vx *= 1 - 0.3 * u; b.vz *= 1 - 0.3 * u; b.vx += dcx / dc * 0.8 * u; b.vz += dcz / dc * 0.8 * u;
        b.vy = Math.max(b.vy, 0) + 1.2 + 1.3 * u; b.grounded = false; this.ev('tok', b.x, b.y, b.z, 0.25, -1);
      }
      this.drop = 0;
      if (dc < 1.15 && gr && hs < 4.5) { const f = 3.4 * (1 - dc / 1.15) ** 0.7 * (1 - hs / 4.5) * dt; b.vx += dcx / dc * f; b.vz += dcz / dc * f; }
    }
    const rough = smooth(0, 1.1, fair);
    if (rough > 0 && gr) { // the banks lean him home
      const e = 0.2, F = this.course.fair, fx = sample(F, b.x + e, b.z) - sample(F, b.x - e, b.z), fz = sample(F, b.x, b.z + e) - sample(F, b.x, b.z - e), l = Math.hypot(fx, fz);
      if (l > 1e-4) { const f = 3.2 * smooth(0.15, 0.9, fair) * dt; b.vx -= fx / l * f; b.vz -= fz / l * f; }
    }
    if (gr) {
      const pace = Math.hypot(b.vx, b.vz), down = pace > 1e-3 ? -(sx * b.vx + sz * b.vz) / pace : 0, level = pace > 1e-3 ? 1 - smooth(0.01, 0.09, down) : 0, tip = 1 - 0.4 * smooth(0.05, 0.1, down) * (1 - smooth(0.5, 1.4, pace));   // tip: once he starts down a gentle slope he gets on with it
      const slip = m[3], rl = mix(mix(mix(T.roll, T.flatRoll, level), 3.4, m[2]), 0.26, slip) * (1 + 0.3 * m[0]) + 2.6 * rough + 1.8 * grip * (1 - fast) * (1 - bed), hd = mix(mix(T.hold * tip + T.flatHold * level * (1 - grip) * smooth(0.05, 0.6, pace), 1.7, m[2]), 0.3 + 0.4 * level * (1 - grip) * smooth(0.02, 0.2, pace) * (1 - smooth(0.5, 1.2, pace)), slip);
      const rx = b.vx - cvx, rz = b.vz - cvz, v = Math.hypot(rx, rz), steep = Math.sqrt(sl2) * T.g * IN;
      if (v > 1e-6) { const dv = Math.min(v, v * rl * dt + hd * dt); b.vx -= rx / v * dv; b.vz -= rz / v * dv; }
      const still = Math.hypot(b.vx, b.vz), quiet = Math.abs(s[5]) < 0.25 && Math.abs(s[6]) < 0.6;
      if (still < 0.1 && steep < hd * 1.12 + 0.02 && quiet && cvx * cvx + cvz * cvz < 0.01) { this.stillT += dt; if (this.stillT > 0.06) { b.vx = b.vz = 0; } } else this.stillT = 0;
      // wedged against something, or creeping too slowly to matter: call it a night
      if (grip > 0 || !quiet || (b.x - this.pinX) ** 2 + (b.z - this.pinZ) ** 2 > 0.01) { this.pinX = b.x; this.pinZ = b.z; this.pinT = 0; } else if ((this.pinT += dt) > 0.7) { b.vx = b.vz = 0; this.stillT = 1; }
    } else { const k = 1 - 0.45 * dt; b.vx *= k; b.vz *= k; this.stillT = 0; }
    const sp = Math.hypot(b.vx, b.vz); if (sp > 16) { b.vx *= 16 / sp; b.vz *= 16 / sp; }

    // --- move and bump into things
    b.x += b.vx * dt; b.z += b.vz * dt;
    for (let k = 0; k < this.stones.length; k++) this.bump(this.stones[k][0], this.stones[k][1], this.stones[k][2], 0, 0, 0, k);
    for (let k = 0; k < this.shrooms.length; k++) this.bump(this.shrooms[k][0], this.shrooms[k][1], this.shrooms[k][2], 0, 0, 1, k);
    for (let k = 0; k < this.movers.length; k++) { const o = this.movers[k]; this.bump(o.x, o.z, o.r, o.vx, o.vz, 2, k); }
    for (let k = 0; k < this.puffs.length; k++) { const p = this.puffs[k]; if (!p.taken && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 0.55 * 0.55 && b.y - s[0] < 1.5) { p.taken = true; this.ev('puff', p.x, s[0] + 0.4, p.z, clamp(sp / 6, 0.2, 1), k); } }
    if (this.digT <= 0 && gr && sp < 10.5) for (let k = 0; k < this.burrows.length; k++) {
      const o = this.burrows[k], dx = o[0] - b.x, dz = o[1] - b.z, d = Math.hypot(dx, dz);
      if (d < 0.48) { const v = Math.max(sp, 1e-3); this.hdx = sp > 0.2 ? b.vx / v : 0; this.hdz = sp > 0.2 ? b.vz / v : -1; this.hv0 = sp; this.hx = b.x; this.hz = b.z; this.hole = o; b.state = 'tunnel'; b.vx = b.vy = b.vz = 0; b.grounded = false; this.stateT = 0; this.stillT = 0; this.guide = 0; this.ev('tunnel', o[0], s[0], o[1], 0.7, 0); return; }
      if (d < 1 && sp < 5) { const f = 3 * (1 - d) * dt; b.vx += dx / d * f; b.vz += dz / d * f; }
    }
    if (this.course.hasWater && b.y - b.r * 0.5 < WATER_Y && sample(this.course.water, b.x, b.z) < 0.02) {
      this.ev('splash', b.x, WATER_Y, b.z, clamp(sp / 9, 0.3, 1)); b.state = 'wet'; b.grounded = false; this.stateT = 0; this.stillT = 0; this.guide = 0; b.vx *= 0.4; b.vz *= 0.4; b.vy = Math.max(b.vy * 0.3, -1.5); return;
    }
    if (fair > 0.9 && sp < 1.2) { this.roughT += dt; if (this.roughT > 1.6) { this.back(); return; } } else if (fair < 0.6) this.roughT = 0;
    if (Math.abs(b.x) > W / 2 - 0.6 || Math.abs(b.z) > L / 2 - 0.6 || !(b.y > -9 && b.y < 30)) { this.back(); return; }

    this.spin(dt, cvx, cvz);
    b.speed = Math.hypot(b.vx, b.vz, gr ? 0 : b.vy);
    const was = b.state;
    if (this.nap && b.grounded) { b.vx = b.vz = 0; this.stillT = 1; }
    b.state = !b.grounded && this.airT > 0.05 ? 'air' : (this.stillT > 0.06 ? 'rest' : (was === 'rest' && sp < 0.03 && b.grounded ? 'rest' : 'roll'));
    if (b.state === 'rest' && was !== 'rest') {
      this.stateT = 0; if (fair < 0.35 && (!this.course.hasWater || sample(this.course.water, b.x, b.z) > (def.runup && b.z > 0 ? def.runup : 0.55))) this.remember(b.x, b.z);
      this.ev('rest', b.x, b.y, b.z, 0.3);
    }
  }

  bump(x, z, r, vx, vz, kind, i) { // 0 stone, 1 mushroom, 2 snail
    const b = this.ball, dx = b.x - x, dz = b.z - z, R = r + b.r * 0.92, d2 = dx * dx + dz * dz; if (d2 >= R * R) return;
    if (kind === 2) this.nap = false;   // a snail may still nudge him along
    if (b.y - b.r * 0.6 > sample(this.course.base, x, z) + (kind === 1 ? r * 1.15 + 0.2 : r * 0.95)) return;   // sails over
    const d = Math.sqrt(d2) || 1e-3, nx = dx / d, nz = dz / d, vn = (b.vx - vx) * nx + (b.vz - vz) * nz;
    b.x = x + nx * R; b.z = z + nz * R; if (vn >= 0) return;
    if (kind === 1) {
      const out = Math.max(5.2, -vn * 1.05 + 1.2); b.vx += nx * (out - vn); b.vz += nz * (out - vn); if (b.grounded) { b.vy = 1.7; b.grounded = false; }
      this.guide = 0; this.ev('boing', x + nx * r, b.y, z + nz * r, out / 9, i);
    } else {
      const e = kind === 2 ? 0.35 : 0.48; b.vx -= nx * vn * (1 + e); b.vz -= nz * vn * (1 + e); this.guide *= 0.4;
      if (vn < -0.35 && this.tokT <= 0) { this.tokT = 0.08; this.ev('tok', x + nx * r, b.y, z + nz * r, -vn / 8, i); }
    }
  }

  spin(dt, cvx = 0, cvz = 0) {
    const b = this.ball, q = b.q;
    if (b.grounded || b.state === 'sink') { const k = b.state === 'sink' ? 1 : 1 - Math.exp(-dt * 40); this.wx += ((b.vz - cvz) / b.r - this.wx) * k; this.wz += (-(b.vx - cvx) / b.r - this.wz) * k; this.wy *= 1 - 3 * dt; }
    const x = this.wx * dt * 0.5, y = this.wy * dt * 0.5, z = this.wz * dt * 0.5, a = q[0], c = q[1], d = q[2], w = q[3];
    if (x === 0 && y === 0 && z === 0) return;
    q[0] = a + x * w + y * d - z * c; q[1] = c + y * w + z * a - x * d; q[2] = d + z * w + x * c - y * a; q[3] = w - x * a - y * c - z * d;
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
  }
}
