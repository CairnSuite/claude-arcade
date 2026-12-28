import { clamp, clamp01, damp, lerp, rng, smooth, wrap, TAU } from './math.js';
import { T } from './tune.js';
import { Car } from './car.js';
import { Trail } from './trail.js';
import { Coverage } from './coverage.js';
import { inside, distPoly } from './geom.js';
import { isToy, makeToy, kickToy, stepToys, delightToy } from './toys.js';
import { Motes, Broom } from './critters.js';
import { Fun } from './fun.js';

export const DT = 1 / 120;
const COSY = { lamp: 1, lanterns: 1, kiosk: 1, vending: 1, snowman: 1, mailbox: 1, ticketbooth: 1 };

// One night, no graphics. step(DT, cmd) then drain events[].
export class World {
  constructor(lot, { handling, mode = 'night', night = 0, seed = 7, easy = 0 } = {}) {
    this.lot = lot; this.mode = mode; this.night = night; this.rand = rng(seed * 7919 + night * 131 + 17); this.hx = lot.half[0]; this.hz = lot.half[1];
    this.events = []; this.time = 0; this.car = new Car(handling); if (lot.weather.kind === 'snow') this.car.surface = 0.74;
    this.car.reset(lot.spawn.x, lot.spawn.z, lot.spawn.h || 0);
    this.trail = new Trail(); this.easyLeft = easy ? T.easyLoops : 0; this.trail.easy = easy ? 1 : 0; this.heat = 0;
    this.sleepers = []; this.solids = []; this.toys = []; this.props = [];
    for (const p of lot.props) {
      if (isToy(p.type) && !p.sleeper) { this.toys.push(makeToy(p)); continue; }
      const o = { type: p.type, x: p.x, z: p.z, h: p.h || 0, r: p.r || 0, wakeR: p.wakeR || 0, sleeper: !!p.sleeper, wake: p.sleeper ? 0 : 1, woken: !p.sleeper, delay: -1, pop: 0, bonk: 0, cosy: !!COSY[p.type], src: p, near: false, scale: p.scale || 1 };
      this.props.push(o); if (p.sleeper) this.sleepers.push(o); if (p.type === 'lanterns') for (const q of [-3.4, 3.4]) this.solids.push({ type: p.type, x: p.x + Math.cos(o.h) * q, z: p.z + Math.sin(o.h) * q, r: 0.35, bonk: 0, near: false });
      else if (o.r > 0 && !(p.type === 'horse' && p.sleeper && lot.toys?.includes('horses'))) this.solids.push(o); // those horses are loose, see fun.js
    }
    const h = lot.heart; this.heart = { type: h.type, x: h.x, z: h.z, h: h.h || 0, r: h.r, wake: 0, stir: 0, bonk: 0, heart: true }; if (h.r > 0) this.solids.push(this.heart); this.fillGaps();
    this.cover = new Coverage(this.hx, this.hz); this.puddles = lot.puddles || []; this.bumps = (lot.decals || []).filter(d => d.kind === 'manhole' && Number.isFinite(d.x));
    this.motes = new Motes(lot.motes || 0, this); this.brooms = []; for (let i = 0; i < (lot.brooms || 0); i++) this.brooms.push(new Broom(this, i));
    this.cat = lot.cat ? { x: lot.cat.x, z: lot.cat.z, h: lot.cat.h || 0, name: lot.cat.name, coat: lot.cat.coat, state: 0, t: 0, lean: 0, leanV: 0, purr: 0 } : null;
    this.glow = 0; this.shownGlow = 0; this.heartReady = false; this.heartWoken = false; this.chain = 0; this.sinceBloom = 99; this.lastWind = 1; this.lastBloomT = -99; this.score = 0; this.best = 0;
    this.stats = { flowers: 0, loops: 0, bouquet: 0, time: 0, motes: 0, great: 0, perfect: 0, chain: 0 }; this.stamps = [false, false, false]; this.bouquetGoal = lot.bouquet || 6; this.skill = lot.skill || 'perfect';
    this.clock = T.dawnStart; this.push = 0; this.over = false; this.onWater = 0; this.onFlowers = 0; this.nearCool = 0; this.hitCool = 0; this.touching = { x: 0, z: 0, t: 0, s: null }; this.stuck = 0;
    this.fun = new Fun(this); this.goalArea = 4 * this.hx * this.hz * T.paintShare; this.freshSum = 0; this.frozen = false; this.firstBloom = -1;
  }
  emit(e) { this.events.push(e); }
  skillDone(k) { if (k === this.skill) this.stamp(2); }
  addToy(type, x, z) { const o = makeToy({ type, x, z }); this.toys.push(o); return o; }
  // The night so far, small enough to keep. Paint is rebuilt from the blooms, which the game stores next to this.
  save() { const q = v => Math.round(v * 1000) / 1000, c = this.car; return { time: q(this.time), glow: q(this.glow), score: this.score, stats: { ...this.stats }, stamps: this.stamps.map(Boolean), woken: this.sleepers.map(s => +(s.woken || s.delay >= 0)), cat: this.cat ? +(this.cat.state > 0) : 0, car: [q(c.x), q(c.z), q(c.h)], easy: this.easyLeft, first: q(this.firstBloom), fun: this.fun.save() }; }
  load(d, polys) {
    for (const p of polys) this.cover.paint(p); this.time = +d.time || 0; this.glow = this.shownGlow = clamp01(+d.glow || 0); this.score = d.score | 0; Object.assign(this.stats, d.stats); this.stamps = [0, 1, 2].map(i => !!d.stamps?.[i]); this.firstBloom = d.first ?? -1; this.easyLeft = d.easy | 0; this.trail.easy = this.easyLeft / T.easyLoops;
    this.sleepers.forEach((s, i) => { if (d.woken?.[i]) { s.woken = true; s.wake = 1; s.delay = -1; } }); if (d.cat && this.cat) { this.cat.state = 2; this.cat.t = 5; } this.fun.load(d.fun); const [x, z, h] = d.car || []; if (Number.isFinite(x + z + h)) this.car.reset(x, z, h);
  }
  // An open patch of ground, at least `far` from the car.
  freeSpot(clear, far) {
    let best = null, bs = -1e9; const R = this.rand;
    for (let k = 0; k < 14; k++) {
      const x = (R() * 2 - 1) * (this.hx - 4), z = (R() * 2 - 1) * (this.hz - 4); let m = 99;
      for (const s of this.solids) m = Math.min(m, Math.hypot(x - s.x, z - s.z) - s.r); const d = Math.hypot(x - this.car.x, z - this.car.z);
      if (m > clear && d > far) return { x, z }; const sc = Math.min(m - clear, 0) + Math.min(d - far, 0) * 0.5; if (sc > bs) { bs = sc; best = { x, z }; }
    }
    return best;
  }
  step(dt, cmd) {
    const c = this.car; this.time += dt; if (!this.heartWoken) this.stats.time += dt; this.sinceBloom += dt;
    c.boost += ((this.onFlowers > 0.3 ? 1 : 0) - c.boost) * damp(4, dt);
    c.step(dt, this.alongKerb(cmd)); this.collide(dt);
    if (c.landed > 1.6) this.emit({ type: 'land', x: c.x, z: c.z, power: clamp01(c.landed / 7) });
    // what the wheels are on
    let wet = 0; for (const p of this.puddles) { const dx = c.x - p.x, dz = c.z - p.z; if (dx * dx + dz * dz < p.r * p.r * 0.8) { wet = 1; if (p !== this.inPuddle) { this.inPuddle = p; if (c.speed > 5) this.emit({ type: 'splash', x: c.x, z: c.z, power: clamp01(c.speed / 17) }); } break; } } if (!wet) this.inPuddle = null;
    this.onWater += (wet - this.onWater) * damp(10, dt); this.onFlowers += ((this.cover.at(c.x, c.z) > 0.3 ? 1 : 0) - this.onFlowers) * damp(8, dt);
    for (const b of this.bumps) { const on = Math.hypot(c.x - b.x, c.z - b.z) < 0.7; if (on && !b.on && c.speed > 6) { c.hop(1.7); this.emit({ type: 'bump', x: c.x, z: c.z, power: 0.25 }); } b.on = on; }
    // heat and trail. The tail runs longer once the heart stirs, so wide loops round it are easy.
    this.trail.len += ((this.heartReady ? 84 : T.trailLen) - this.trail.len) * damp(1.5, dt);
    this.heat = clamp01(this.heat + (c.drift > 0.45 ? T.heatUp * c.drift : -T.heatDown) * dt);
    const ch = Math.cos(c.h), sh = Math.sin(c.h), sp = smooth(0.3, 5, c.speed);
    const w = (lerp(0.11, 0.2, sp) + c.drift * lerp(0.14, 0.3, this.heat)) * (0.35 + 0.65 * sp), heat = clamp01(this.heat * (0.8 + 0.2 * c.drift));
    if (c.speed > 0.25 || this.trail.n) this.trail.emit(c.x - ch * T.tail, c.z - sh * T.tail, w, heat, this.time);
    if (!this.frozen) { const sv = Math.max(c.speed, 0.01), L = this.trail.check(c.x, c.z, c.vx / sv, c.vz / sv, c.speed); if (L) this.bloom(L); }
    if (this.easyLeft === T.easyLoops) { if (c.speed > 2) this.rolling = (this.rolling || 0) + dt; this.trail.easy = 1 + clamp((this.rolling || 0) / 2 - 0.4, 0, 2.6); } // the very first loop gets easier the longer it takes
    if (this.chain && this.sinceBloom > T.chainT) this.chain = 0;
    this.motes.step(dt, this.time); for (const b of this.brooms) b.step(dt, this.time); stepToys(this, dt); this.fun.step(dt);
    for (const s of this.props) {
      if (s.delay >= 0) { s.delay -= dt; if (s.delay < 0) { s.woken = true; s.pop = 1; this.emit({ type: 'wake', kind: s.type, x: s.x, z: s.z, left: this.sleepers.filter(q => !q.woken && q.delay < 0).length }); } }
      if (s.woken && s.wake < 1) s.wake = Math.min(1, s.wake + dt * 1.3); if (s.pop > 0) s.pop = Math.max(0, s.pop - dt * 1.7); if (s.bonk > 0) s.bonk = Math.max(0, s.bonk - dt * 2.4);
    }
    for (const s of this.solids) if (s.bonk > 0 && !s.src && !s.heart) s.bonk = Math.max(0, s.bonk - dt * 2.4);
    const H = this.heart; if (H.bonk > 0) H.bonk = Math.max(0, H.bonk - dt * 2.4); if (H.stir > 0) H.stir = Math.max(0, H.stir - dt * 0.7);
    this.stepCat(dt);
    if (this.mode === 'dawn' && !this.over) {
      this.clock -= dt * (1 + Math.min(0.9, this.stats.time / 260)); this.fadeT = (this.fadeT || 0) + dt; if (this.fadeT > 1) { this.fadeT = 0; this.cover.fade(0.982); }
      if (this.clock <= 0) { this.clock = 0; this.over = this.frozen = true; this.emit({ type: 'dawnOver' }); }
    }
    this.shownGlow += (this.glow - this.shownGlow) * damp(3.2, dt);
    if (!this.heartReady && !this.heartWoken && this.glow >= 1) { this.heartReady = true; this.emit({ type: 'heartReady', x: H.x, z: H.z }); }
  }
  // Distance past the drivable edge (a rounded rectangle, so corners guide the car round) and the way back in.
  kerb(x, z) {
    const K = this._k || (this._k = { d: 0, nx: 0, nz: 0 }), rc = 5, ax = Math.abs(x) - (this.hx - 0.95 - rc), az = Math.abs(z) - (this.hz - 0.95 - rc), sx = x < 0 ? 1 : -1, sz = z < 0 ? 1 : -1;
    if (ax > 0 && az > 0) { const l = Math.hypot(ax, az) || 1; K.d = l - rc; K.nx = sx * ax / l; K.nz = sz * az / l; } else if (ax > az) { K.d = ax - rc; K.nx = sx; K.nz = 0; } else { K.d = az - rc; K.nx = 0; K.nz = sz; }
    return K;
  }
  touch(s, nx, nz) { const N = this.touching; N.x = nx; N.z = nz; N.t = 0.4; }
  // Gaps too narrow to drive through are closed off, so two props side by side slide like one and nothing can wedge the car.
  fillGaps() {
    const S = this.solids, n = S.length, add = (a, bx, bz, br, d) => { for (let q = 0.45; q < d; q += 0.45) { const t = q / d; S.push({ type: a.type, x: a.x + (bx - a.x) * t, z: a.z + (bz - a.z) * t, r: lerp(a.r, br, t) * 0.98, bonk: 0, near: true, fill: true }); } };
    for (let i = 0; i < n; i++) { const a = S[i]; for (let j = i + 1; j < n; j++) { const b = S[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (d - a.r - b.r < 1.7) add(a, b.x, b.z, b.r, d); }
      const ex = this.hx - Math.abs(a.x), ez = this.hz - Math.abs(a.z); if (ex - a.r < 1.9) add(a, Math.sign(a.x) * this.hx, a.z, a.r, ex); if (ez - a.r < 1.9) add(a, a.x, Math.sign(a.z) * this.hz, a.r, ez); }
  }
  // Pointing into the kerb or a prop means "go round it", so the car keeps flowing. Remembers which way round.
  alongKerb(cmd, dt = DT) {
    const c = this.car, N = this.touching; if (N.t > 0) N.t -= dt; if (cmd.mode !== 'dir' || cmd.mag < 0.02) { this.kerbSide = 0; return cmd; }
    const K = this.kerb(c.x, c.z); let nx = K.nx, nz = K.nz, need = 0.2; if (K.d < -1.1) { if (N.t <= 0) { this.kerbSide = 0; return cmd; } nx = N.x; nz = N.z; need = 0.55; } else if (N.t > 0) { nx += N.x; nz += N.z; const l = Math.hypot(nx, nz); if (l > 0.3) { nx /= l; nz /= l; } else { nx = N.x; nz = N.z; } }
    const ax = Math.cos(cmd.ang), az = Math.sin(cmd.ang), into = -(ax * nx + az * nz); if (into < need) return cmd; const o = this._c || (this._c = { mode: 'dir', ang: 0, mag: 0, steer: 0, gas: 0, hand: false });
    const tx = -nz, tz = nx, v = c.vx * tx + c.vz * tz; if (!this.kerbSide || Math.abs(v) > 3) this.kerbSide = Math.abs(v) > 1 ? Math.sign(v) : Math.sign(ax * tx + az * tz) || 1;
    o.mag = cmd.mag; o.hand = cmd.hand; o.ang = Math.atan2(tz * this.kerbSide + nz * 0.25, tx * this.kerbSide + nx * 0.25); return o;
  }
  collide(dt) {
    const c = this.car, mx = this.hx - 0.95, mz = this.hz - 0.95; if (this.hitCool > 0) this.hitCool -= dt; if (this.nearCool > 0) this.nearCool -= dt;
    const K = this.kerb(c.x, c.z);
    if (K.d > 0) { const hit = c.bounce(K.nx, K.nz, K.d, 0.32); if (hit > 2.2 && this.hitCool <= 0) { this.hitCool = 0.25; c.hop(Math.min(3.2, 1 + hit * 0.16)); this.emit({ type: 'kerb', x: c.x - K.nx, z: c.z - K.nz, power: clamp01(hit / 14) }); } }
    const ch = Math.cos(c.h), sh = Math.sin(c.h);
    for (const s of this.solids) {
      const far = Math.hypot(c.x - s.x, c.z - s.z) - s.r; if (far > 3) { s.near = !!s.fill; continue; }
      for (let e = -0.5; e < 1; e++) {
        const dx = c.x + ch * e - s.x, dz = c.z + sh * e - s.z, R = s.r + 0.64, d = Math.hypot(dx, dz); if (d >= R) continue;
        const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0, v = c.bounce(nx, nz, R - d, 0.34); this.touch(s, nx, nz);
        if (v > 1.8 && this.hitCool <= 0) { this.hitCool = 0.22; s.bonk = clamp01(0.35 + v / 14); s.near = true; if (v > 5) c.hop(1.4); this.emit({ type: 'bonk', kind: s.type, x: s.x + nx * s.r, z: s.z + nz * s.r, power: clamp01(v / 14), heart: !!s.heart }); }
      }
      if (far < 1.45 && c.speed > 9 && !s.near && this.nearCool <= 0 && s.bonk <= 0) { s.near = true; this.nearCool = 0.6; this.emit({ type: 'near', x: s.x, z: s.z, power: clamp01(c.speed / 17) }); }
    }
    for (const o of this.toys) {
      if (Math.abs(o.x - c.x) > 2.4 || Math.abs(o.z - c.z) > 2.4 || o.y > 1.1) continue;
      for (let e = -0.55; e < 1; e += 1.1) {
        const dx = o.x - c.x - ch * e, dz = o.z - c.z - sh * e, R = o.r + 0.6, d = Math.hypot(dx, dz); if (d >= R) continue; const nx = d > 0.01 ? dx / d : ch, nz = d > 0.01 ? dz / d : sh;
        o.x += nx * (R - d); o.z += nz * (R - d); const v = (c.vx - o.vx) * nx + (c.vz - o.vz) * nz; if (v <= 0.2) continue;
        kickToy(o, nx, nz, v, nx * sh - nz * ch > 0 ? -1 : 1); c.vx -= nx * v * 0.09 * o.k.mass * 2; c.vz -= nz * v * 0.09 * o.k.mass * 2;
        if (o.cool <= 0 && v > 1) { o.cool = 0.3; this.emit({ type: 'toy', kind: o.type, x: o.x, z: o.z, power: clamp01(v / 13) }); }
      }
    }
    for (const b of this.brooms) { const dx = c.x - b.x, dz = c.z - b.z, d = Math.hypot(dx, dz), R = b.r + 0.75; if (d < R && d > 0.01) { const v = c.bounce(dx / d, dz / d, (R - d) * 0.5, 0.2); b.x -= dx / d * (R - d) * 0.5; b.z -= dz / d * (R - d) * 0.5; if (v > 3 && b.love <= 0 && b.dizzy <= 0) { b.dizzy = 1.6; this.emit({ type: 'bonk', kind: 'broom', x: b.x, z: b.z, power: clamp01(v / 14) }); } } }
    c.x = clamp(c.x, -mx, mx); c.z = clamp(c.z, -mz, mz);
  }
  bloom(L) {
    const dawn = this.mode === 'dawn', S = this.stats, gap = this.time - this.lastBloomT, wind = L.winding, { fresh, total } = this.cover.paint(L.poly);
    const isEight = this.lastWindRaw && wind === -this.lastWindRaw && gap < T.eightT && Math.hypot(L.ox - this.lastOx, L.oz - this.lastOz) < 7;
    this.lastWind = this.lastWindRaw = wind; this.lastBloomT = this.time; this.lastOx = L.ox; this.lastOz = L.oz;
    this.chain = this.sinceBloom < T.chainT ? this.chain + 1 : 1; this.sinceBloom = 0; S.loops++; S.chain = Math.max(S.chain, this.chain);
    const newness = total ? fresh / total : 0, perfect = L.circ > T.perfect && L.round > 0.76 && L.radius > 2.4 && newness > 0.3, great = L.area >= T.great;
    if (this.firstBloom < 0) this.firstBloom = this.time;
    if (perfect) S.perfect++; if (great) S.great++;
    const skill = 1 + L.heat * 0.18 + (perfect ? 0.25 : 0) + (isEight ? 0.25 : 0) + (great ? 0.12 : 0) + Math.min(0.24, (this.chain - 1) * 0.04);
    let gain = T.paintGoal * (fresh + (total - fresh) * T.repaint) / this.goalArea * skill; gain = Math.max(gain, 0.004 + 0.008 * newness); this.freshSum += fresh;
    // who was inside
    const woke = []; for (const s of this.sleepers) if (!s.woken && s.delay < 0 && (inside(L.poly, s.x, s.z) || distPoly(L.poly, s.x, s.z) < 0.7)) woke.push(s);
    woke.sort((a, b) => Math.hypot(a.x - L.ox, a.z - L.oz) - Math.hypot(b.x - L.ox, b.z - L.oz)); woke.forEach((s, k) => { s.delay = T.pop + 0.04 + k * 0.15; gain += T.sleeperGlow; });
    const caught = this.motes.gather(L); gain += caught * T.moteGlow * (1 + caught * 0.05); S.motes += caught; S.bouquet = Math.max(S.bouquet, caught);
    let cat = false; if (this.cat && this.cat.state === 0 && (inside(L.poly, this.cat.x, this.cat.z) || distPoly(L.poly, this.cat.x, this.cat.z) < 0.8)) { this.cat.state = 1; this.cat.t = -T.pop; cat = true; gain += T.catGlow; }
    let broom = null; for (const b of this.brooms) if (inside(L.poly, b.x, b.z)) { if (b.love <= 0) broom = b; b.love = 20; b.dizzy = 0; }
    for (const o of this.toys) if (inside(L.poly, o.x, o.z)) delightToy(o, clamp01(L.area / 160));
    gain += this.fun.bloom(L, gain);
    const H = this.heart, heart = inside(L.poly, H.x, H.z) || (this.heartReady && L.area > 30 && distPoly(L.poly, H.x, H.z) < H.r + 1.5); // brushing past it counts once it is stirring
    gain *= this.lot.pace || 1; if (!this.heartReady) this.glow = Math.min(1, this.glow + gain);
    const base = L.area * (0.4 + 0.6 * newness) * skill + caught * 25 + woke.length * 40 + (cat ? 60 : 0), pts = Math.round(base * (1 + (this.chain - 1) * 0.1)); this.score += pts;
    let time = 0; if (dawn) { this.push++; time = (0.9 + 8.5 * Math.min(2.2, fresh / 100) * skill + caught * 0.5 + woke.length * 1.2) / (1 + this.push * 0.038); this.clock = Math.min(T.dawnMax, this.clock + time); }
    const flowers = Math.round(Math.min(110, 6 + L.area * 0.42)); S.flowers += flowers;
    this.emit({ type: 'bloom', L, power: clamp01(0.25 + L.area / 210 + L.heat * 0.2), perfect, great, eight: isEight, chain: this.chain, caught, bouquet: caught >= this.bouquetGoal, woke: woke.length, cat, broom, heart, fresh: newness, gain, pts, time, first: S.loops === 1, flowers });
    if (cat) this.stamp(0); if (caught >= this.bouquetGoal) this.stamp(1);
    const k = this.skill; if ((k === 'perfect' && perfect) || (k === 'great' && great) || (k === 'eight' && isEight) || (k === 'broom' && broom) || (k === 'chain' && this.chain >= 5) || (k === 'wakeAll' && this.sleepers.length && this.sleepers.every(s => s.woken || s.delay >= 0)) || (k === 'broom' && broom) || (k === 'eight' && isEight) || (k === 'chain' && this.chain >= 5) || (k === 'wakeAll' && this.sleepers.length && this.sleepers.every(s => s.woken || s.delay >= 0))) this.stamp(2);
    if (broom) this.emit({ type: 'broomLove', x: broom.x, z: broom.z });
    if (heart && this.heartReady && !this.heartWoken) {
      if (dawn) { this.heartReady = false; this.glow = 0; this.clock = Math.min(T.dawnMax, this.clock + 18); this.score += 600; H.stir = 1; this.emit({ type: 'heartPulse', x: H.x, z: H.z }); }
      else { this.heartWoken = true; this.frozen = true; this.emit({ type: 'heartWake', x: H.x, z: H.z, L }); }
    } else if (heart) { H.stir = Math.max(H.stir, 0.55); this.emit({ type: 'heartStir', x: H.x, z: H.z }); }
    this.trail.clear(); this.trail.hx = NaN; if (this.easyLeft > 0) { this.easyLeft--; this.trail.easy = this.easyLeft / T.easyLoops; }
  }
  stamp(i) { if (this.stamps[i]) return; this.stamps[i] = true; this.emit({ type: 'stamp', i }); }
  broomPaint(b) { const { fresh } = this.cover.paint([b.x - 1, b.z - 1, b.x + 1, b.z - 1, b.x + 1, b.z + 1, b.x - 1, b.z + 1], 0.6); if (!this.heartReady) this.glow = Math.min(1, this.glow + fresh * 0.0004); this.stats.flowers += 2; this.emit({ type: 'broomPaint', x: b.x, z: b.z, fresh }); }
  stepCat(dt) {
    const k = this.cat; if (!k) return; const c = this.car;
    if (k.state === 1) { k.t += dt; if (k.t >= 0.7) { k.state = 2; k.t = 0; this.emit({ type: 'catOn', x: c.x, z: c.z }); } }
    else if (k.state === 2) { k.t += dt; const want = clamp(-c.w * c.speed * 0.011, -0.42, 0.42); k.leanV += ((want - k.lean) * 90 - k.leanV * 11) * dt; k.lean += k.leanV * dt; k.purr -= dt; if (k.purr <= 0 && c.speed < 14) { k.purr = 14 + this.rand() * 14; if (k.t > 3) this.emit({ type: 'purr' }); } }
  }
}
