import { clamp, clamp01, damp, lerp, smooth, wrap, TAU } from './math.js';
import { T } from './tune.js';
import { inside, distPoly } from './geom.js';
// One toy per night. A lot can carry several. Each has step(dt), bloom(L, gain) -> extra glow, target() -> {x,z,r} worth ringing with dots, save(), load(d).
const BUILD = [[0.95, 'body'], [1.45, 'arms'], [1.5, 'head'], [2.25, 'hat']]; // when each piece of a snowman lands
const near = (L, x, z, m) => inside(L.poly, x, z) || distPoly(L.poly, x, z) < m;
export const BIG = 0.92; // a snowball this wide is ready to stand up

// Drive-In: a pool of light from the projector wanders the lot. Bloom it and the screen plays.
class Projector {
  constructor(W) { this.W = W; this.kind = 'scene'; this.x = W.car.x + 11; this.z = W.car.z - 5; this.r = 6; this.on = 0; this.hold = 1.2; this.vx = this.vz = 0; this.n = 0; this.show = 0; this.sinceThree = 0; this.moved = false; this.pick(); this.ring = { x: this.x, z: this.z, r: 6 }; }
  pick() { const W = this.W; let b = null, bs = -1e9; for (let i = 0; i < 6; i++) { const p = W.freeSpot(5, 0), s = -Math.abs(Math.hypot(p.x - this.x, p.z - this.z) - 14) - W.cover.at(p.x, p.z) * 5; if (s > bs) { bs = s; b = p; } } this.tx = clamp(b.x, -W.hx + 7, W.hx - 7); this.tz = clamp(b.z, -W.hz + 7, W.hz - 7); this.t = 9; }
  jump() { const W = this.W; let b = null, bs = -1e9; for (let i = 0; i < 10; i++) { const p = W.freeSpot(5, 12), d = Math.hypot(p.x - W.car.x, p.z - W.car.z), s = -Math.abs(d - 18) - W.cover.at(p.x, p.z) * 8; if (s > bs) { bs = s; b = p; } } this.x = clamp(b.x, -W.hx + 7, W.hx - 7); this.z = clamp(b.z, -W.hz + 7, W.hz - 7); this.vx = this.vz = 0; this.pick(); W.emit({ type: 'spotOn', x: this.x, z: this.z }); }
  step(dt) {
    const W = this.W; if (this.hold > 0) { this.hold -= dt; this.on += (0 - this.on) * damp(9, dt); if (this.hold <= 0) { if (this.moved) this.jump(); this.moved = false; } }
    else {
      this.on += (1 - this.on) * damp(5, dt); this.t -= dt; const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz) || 1, cd = Math.hypot(W.car.x - this.x, W.car.z - this.z), v = Math.min(2.3, d) * lerp(0.25, 1, smooth(5, 13, cd)); // waits for you when you come close
      this.vx += (dx / d * v - this.vx) * damp(1.6, dt); this.vz += (dz / d * v - this.vz) * damp(1.6, dt); this.x += this.vx * dt; this.z += this.vz * dt; if (d < 1 || this.t <= 0) this.pick();
    }
    if (this.show > 0) this.show -= dt; if (this.n >= 3) this.sinceThree += dt; this.ring.x = this.x; this.ring.z = this.z;
  }
  bloom(L, gain) {
    if (this.hold > 0 || !near(L, this.x, this.z, 0.5)) return 0; const W = this.W; this.n++; this.show = 4.5; this.hold = 1.5; this.moved = true; W.heart.stir = 1; W.emit({ type: 'scene', x: this.x, z: this.z, n: this.n });
    if (this.n === 3) { W.skillDone('scene'); W.emit({ type: 'headlights', x: 0, z: 30 }); } return Math.min(0.13, Math.max(gain * 2, 0.045));
  }
  target() { return this.n < 1 && this.on > 0.5 ? this.ring : null; }
  save() { return this.n; }
  load(n) { this.n = n | 0; this.sinceThree = 9; }
}

// Fairground: the carousel horses are out. They gallop in a line and slow down to look at you.
class Horses {
  constructor(W) {
    this.W = W; this.kind = 'horse'; this.h = W.sleepers.filter(s => s.type === 'horse'); this.a = 0.3; this.v = 3.2; { const p = W.lot.herd ? { x: W.lot.herd[0], z: W.lot.herd[1] } : W.freeSpot(5, 12); this.lead = { x: clamp(p.x, -W.hx + 10, W.hx - 6), z: clamp(p.z, -W.hz + 6, W.hz - 6) }; } this.path = []; this.tx = 12; this.tz = 12; this.t = 6; this.gait = 0; this.ring = { x: 0, z: 0, r: 5 };
    this.h.forEach((s, k) => { s.run = true; s.home = { x: s.x, z: s.z, h: s.h }; s.x = this.lead.x - k * 3; s.z = this.lead.z; s.h = 0; s.bob = 0; s.back = -0.5; s.from = null; s.caught = 0; s.stride = k * 0.37; }); for (let k = 0; k <= 90; k++) this.path.push([this.lead.x - k * 0.15, this.lead.z]);
  }
  step(dt) {
    const W = this.W, L = this.lead, out = this.h.filter(s => !s.woken && s.delay < 0); this.gait += dt;
    for (const s of this.h) if (s.woken && s.run) this.goHome(s, dt);
    if (!out.length) return; const cd = Math.hypot(W.car.x - out[0].x, W.car.z - out[0].z); this.v += (lerp(1.7, 4.6, smooth(6, 17, cd)) - this.v) * damp(2, dt); this.t -= dt;
    if (this.t <= 0 || Math.hypot(this.tx - L.x, this.tz - L.z) < 3) { const p = W.freeSpot(3.5, 0); this.tx = clamp(p.x, -W.hx + 7, W.hx - 7); this.tz = clamp(p.z, -W.hz + 7, W.hz - 7); this.t = 9; }
    let want = Math.atan2(this.tz - L.z, this.tx - L.x); const c = Math.cos(this.a), n = Math.sin(this.a); for (const s of W.solids) { const dx = s.x - L.x, dz = s.z - L.z, f = dx * c + dz * n, q = -dx * n + dz * c; if (f > -1 && f < 6 + s.r && Math.abs(q) < s.r + 1.8) want += (q > 0 ? -1 : 1) * 1.5 * (1 - f / (7 + s.r)); }
    this.a = wrap(this.a + clamp(wrap(want - this.a), -1, 1) * 1.5 * dt); L.x += Math.cos(this.a) * this.v * dt; L.z += Math.sin(this.a) * this.v * dt;
    for (const s of W.solids) { const dx = L.x - s.x, dz = L.z - s.z, d = Math.hypot(dx, dz), R = s.r + 1; if (d < R && d > 0.01) { L.x = s.x + dx / d * R; L.z = s.z + dz / d * R; } } L.x = clamp(L.x, -W.hx + 3, W.hx - 3); L.z = clamp(L.z, -W.hz + 3, W.hz - 3);
    const P = this.path; if (Math.hypot(L.x - P[0][0], L.z - P[0][1]) > 0.15) { P.unshift([L.x, L.z]); if (P.length > 90) P.pop(); }
    out.forEach((s, k) => { const p = P[Math.min(P.length - 1, k * 20)], e = damp(k ? 7 : 20, dt), dx = p[0] - s.x, dz = p[1] - s.z; s.x += dx * e; s.z += dz * e; if (Math.hypot(dx, dz) > 0.03) s.h += wrap(Math.atan2(dz, dx) - s.h) * damp(6, dt); s.stride += this.v * dt / 1.4; });
  }
  goHome(s, dt) {
    s.back = Math.min(1, s.back + dt / 2.4); { const was = s.caught; s.caught = clamp01((s.back + 0.5) * 2); if (was < 0.5 && s.caught >= 0.5 && s.back < 0.1) this.W.emit({ type: 'horseLand', x: s.x, z: s.z }); } if (s.back <= 0) return; if (!s.from) s.from = { x: s.x, z: s.z }; s.caught = 0; s.stride += dt * 6; const u = smooth(0, 1, s.back), o = s.home; s.x = lerp(s.from.x, o.x, u); s.z = lerp(s.from.z, o.z, u);
    s.h += wrap((s.back < 0.85 ? Math.atan2(o.z - s.from.z, o.x - s.from.x) : o.h) - s.h) * damp(9, dt); s.bob = Math.sin(u * Math.PI) * 1.6;
    if (s.back >= 1 && Math.hypot(this.W.car.x - o.x, this.W.car.z - o.z) > 3.4) { this.settle(s); this.W.emit({ type: 'horseHome', x: s.x, z: s.z }); }
  }
  settle(s) { s.run = false; s.x = s.home.x; s.z = s.home.z; s.h = s.home.h; s.bob = 0; this.W.solids.push(s); }
  bloom() { let g = 0; const now = this.h.filter(s => s.delay >= 0 && !s.said); now.forEach((s, k) => { s.said = true; g += 0.03; this.W.emit({ type: 'horse', x: s.x, z: s.z, n: this.h.filter(q => q.said).length, last: k === now.length - 1 }); }); if (this.h.length && this.h.every(s => s.said)) this.W.skillDone('horse'); return g; }
  target() { const a = this.h.filter(s => s.run && !s.woken && s.delay < 0); if (a.length < this.h.length || !a.length) return null; const m = a[1] || a[0]; this.ring.x = m.x; this.ring.z = m.z; return this.ring; }
  save() { return 0; }
  load() { for (const s of this.h) if (s.woken) { s.said = true; this.settle(s); } }
}

// Rooftop: warm air vents you can ride. Coming down splashes a ring of flowers.
class Vents {
  constructor(W) { this.W = W; this.kind = 'vent'; this.v = (W.lot.vents || []).map(([x, z]) => ({ x, z, r: 1.9, cool: 0, ridden: false, puff: W.rand() * 3, pop: 0 })); this.air = null; this.last = null; }
  step(dt) {
    const W = this.W, c = W.car; for (const v of this.v) {
      if (v.cool > 0) v.cool -= dt; if (v.pop > 0) v.pop = Math.max(0, v.pop - dt * 1.3); v.puff -= dt; if (v.puff <= 0) { v.puff = 2.2 + W.rand() * 1.5; W.emit({ type: 'puff', x: v.x, z: v.z }); }
      if (v.cool <= 0 && c.y < 0.3 && c.speed > 2.5 && Math.hypot(c.x - v.x, c.z - v.z) < v.r + 0.2) { v.cool = 1.6; v.pop = 1; c.vy = 7.6; c.float = 1; this.air = v; this.top = false; c.pitchV += 1.1; W.emit({ type: 'whoosh', x: v.x, z: v.z, first: !v.ridden }); }
    }
    if (this.air && c.landed) this.down(this.air); else if (this.air && c.vy < 0 && !this.top) { this.top = true; W.emit({ type: 'apex', x: c.x, z: c.z }); }
  }
  down(v) {
    const W = this.W, c = W.car, R = 3.4, poly = []; this.air = null; c.float = 0; c.vy = 0; for (let i = 0; i < 16; i++) poly.push(c.x + Math.cos(i / 16 * TAU) * R, c.z + Math.sin(i / 16 * TAU) * R);
    const { fresh } = W.cover.paint(poly, 0.7); if (!W.heartReady) W.glow = Math.min(1, W.glow + (v.ridden ? 0.001 : 0.012) + 0.00015 * fresh); if (W.mode === 'dawn' && !W.over) { W.score += 40; W.clock = Math.min(T.dawnMax, W.clock + (v.ridden ? 0.5 : 2)); }
    v.ridden = true; W.stats.flowers += 14; const n = this.v.filter(q => q.ridden).length; W.emit({ type: 'airland', x: c.x, z: c.z, n, r: 2.9 }); if (n === this.v.length) W.skillDone('vent');
  }
  bloom() { return 0; }
  target() { if (this.v.some(v => v.ridden)) return null; let b = null, bd = 1e9; for (const v of this.v) { const d = Math.hypot(v.x - this.W.car.x, v.z - this.W.car.z) - (v === this.last ? 6 : 0); if (d < bd) { bd = d; b = v; } } this.last = b; return b; }
  save() { return this.v.map(v => +v.ridden); }
  load(d) { if (Array.isArray(d)) d.forEach((r, i) => { if (this.v[i]) this.v[i].ridden = !!r; }); }
}

// First Snow: nudge a snowball and it grows. Circle a big one and it stands up as a snowman.
class Snow {
  constructor(W) { this.W = W; this.kind = 'snowman'; this.men = []; this.balls = W.toys.filter(o => o.type === 'snowball'); this.wait = 0; this.ring = { x: 0, z: 0, r: 5 }; }
  step(dt) {
    for (const o of this.balls) {
      const v = Math.hypot(o.vx, o.vz), was = o.r; if (o.grow > 0) { const g = Math.min(o.grow, dt * 0.9); o.grow -= g; this.size(o, o.r + g); }
      if (v > 0.4 && o.y < 0.2) this.size(o, o.r + v * dt * 0.03 * Math.max(0, 1.6 - o.r)); if (was < BIG && o.r >= BIG) this.W.emit({ type: 'bigball', x: o.x, z: o.z });
    }
    this.ages(dt); if (this.balls.length < 3 && this.men.length < 5) { this.wait += dt; if (this.wait > 7) { this.wait = 0; const p = this.W.freeSpot(3, 12); this.balls.push(this.W.addToy('snowball', p.x, p.z)); this.W.emit({ type: 'puff', x: p.x, z: p.z }); } }
  }
  ages(dt) { for (const p of this.men) { const was = p.age; p.age += dt; for (const [at, part] of BUILD) if (was < at && p.age >= at) this.W.emit({ type: 'pal', part, x: p.x, z: p.z, s: p.scale }); } }
  size(o, r) { o.r = Math.min(1.45, r); o.k.mass = 0.3 + o.r * 0.42; o.k.fr = 0.55 + o.r * 0.35; }
  bloom(L) {
    let g = 0; const W = this.W; for (const o of [...this.balls]) if (near(L, o.x, o.z, 0.3)) {
      if (o.r < BIG) { o.grow = (o.grow || 0) + 0.3; continue; }
      this.balls.splice(this.balls.indexOf(o), 1); W.toys.splice(W.toys.indexOf(o), 1); this.man(o.x, o.z, Math.min(1.2, 0.62 + o.r * 0.4), 0); g += 0.09; W.skillDone('snowman'); W.emit({ type: 'snowman', x: o.x, z: o.z, n: this.men.length });
    } return g;
  }
  man(x, z, scale, wake) { const p = { type: 'snowman', x, z, h: 0, r: 0.95 * scale, scale, sleeper: false, built: true, age: wake ? 9 : -T.pop, wake, woken: true, delay: -1, pop: 1, bonk: 0, near: true, src: {} }; this.W.props.push(p); this.W.solids.push(p); this.men.push(p); return p; }
  target() { if (this.men.length) return null; for (const o of this.balls) if (o.r >= BIG) { this.ring.x = o.x; this.ring.z = o.z; return this.ring; } return null; }
  save() { const q = v => Math.round(v * 100) / 100; return { b: this.balls.map(o => [q(o.x), q(o.z), q(o.r)]), m: this.men.map(p => [q(p.x), q(p.z), q(p.scale)]) }; }
  load(d) { if (!d || !d.b) return; for (const o of this.balls) this.W.toys.splice(this.W.toys.indexOf(o), 1); this.balls = d.b.map(([x, z, r]) => { const o = this.W.addToy('snowball', x, z); this.size(o, r); return o; }); for (const [x, z, s] of d.m || []) this.man(x, z, s, 1); }
}

// Harbour: low fog. Blooms burn it off and show what was hiding.
class Fog {
  constructor(W) { this.W = W; this.kind = 'fog'; this.mist = 1; this.shown = new Set(); this.lamps = []; for (let i = 0; i < 5; i++) { let p; for (let k = 0; k < 12; k++) { p = W.freeSpot(3.2, 9); if (!this.lamps.some(l => Math.hypot(l.x - p.x, l.z - p.z) < 13)) break; } this.lamps.push({ x: p.x, z: p.z, h: i * 1.3, found: false, age: 0 }); } }
  step(dt) { for (const l of this.lamps) if (l.found) l.age += dt; const W = this.W, want = W.heartWoken ? 0 : W.mode === 'dawn' ? 0.5 : 1 - 0.55 * smooth(0.1, 0.6, W.cover.share); this.mist += (want - this.mist) * damp(0.8, dt); }
  bloom(L, gain) { const W = this.W; for (const s of W.sleepers) if (!s.woken && s.delay < 0 && !this.shown.has(s) && distPoly(L.poly, s.x, s.z) < 6) { this.shown.add(s); W.emit({ type: 'reveal', x: s.x, z: s.z }); } let g = gain * 0.12; for (const l of this.lamps) if (!l.found && near(L, l.x, l.z, 0.5)) { l.found = true; l.age = -T.pop; g += 0.022; W.emit({ type: 'foglamp', x: l.x, z: l.z, n: this.lamps.filter(q => q.found).length }); } return g; }
  target() { return null; }
  save() { return this.lamps.map(l => [Math.round(l.x * 100) / 100, Math.round(l.z * 100) / 100, +l.found]); }
  load(d) { if (Array.isArray(d) && d.length) this.lamps = d.map(([x, z, f], i) => ({ x, z, h: i * 1.3, found: !!f, age: 9 })); }
}
const KINDS = { projector: Projector, horses: Horses, fog: Fog, vents: Vents, snowballs: Snow };
// Everything special about a lot, from lot.toys = [ids].
export class Fun {
  constructor(W) { this.list = []; for (const id of W.lot.toys || []) if (KINDS[id]) this.list.push(this[id] = new KINDS[id](W)); }
  step(dt) { for (const f of this.list) f.step(dt); }
  bloom(L, gain) { let g = 0; for (const f of this.list) g += f.bloom(L, gain); return g; }
  target() { for (const f of this.list) { const t = f.target(); if (t) return t; } return null; }
  save() { return this.list.map(f => f.save()); }
  load(d) { this.list.forEach((f, i) => f.load(d?.[i])); }
}
