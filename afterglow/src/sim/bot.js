import { clamp, wrap, TAU, rng } from './math.js';
// Drives through the same command the thumb produces: a direction and how far it is pushed. Sees only what a player sees.
export class Bot {
  constructor(seed = 1, { calm = 0.86, wobble = 0.1, react = 0.6 } = {}) { this.R = rng(seed + 99); this.plan = null; this.t = 0; this.wait = 0; this.calm = calm; this.wobble = wobble; this.react = react; this.loops = 0; this.n = 0; }
  clearRing(W, x, z, r) {
    if (Math.abs(x) + r > W.hx - 1.3 || Math.abs(z) + r > W.hz - 1.3) return -1; let m = 9;
    for (const s of W.solids) m = Math.min(m, Math.abs(Math.hypot(s.x - x, s.z - z) - r) - s.r); return m;
  }
  choose(W) {
    const c = W.car, opts = []; let best = null, bs = -1e9;
    if (W.heartReady && !W.heartWoken) opts.push([W.heart.x, W.heart.z, 100, W.heart.r + 2.6]);
    else {
      for (const s of W.sleepers) if (!s.woken && s.delay < 0) opts.push([s.x, s.z, 3.2, 4.6]);
      const F = W.fun; if (F?.projector && F.projector.on > 0.5) opts.push([F.projector.x, F.projector.z, 4, 5.6]); if (F?.snowballs) for (const o of F.snowballs.balls) if (o.r > 0.92) opts.push([o.x, o.z, 4, 5]); if (F?.fog) for (const l of F.fog.lamps) if (!l.found) opts.push([l.x, l.z, 2.4, 5]);
      if (W.cat && W.cat.state === 0 && W.time > 25) opts.push([W.cat.x, W.cat.z, 3, 4.6]);
      W.motes.flocks.forEach((f, k) => { let n = 0; for (let i = 0; i < W.motes.n; i++) if (W.motes.fl[i] === k && W.motes.st[i] === 0) n++; if (n) opts.push([f.x, f.z, n * 0.9, 5.6]); });
      for (const b of W.brooms) if (b.love <= 0) opts.push([b.x, b.z, W.time > 30 ? 3 : 1, 5.2]);
      for (let k = 0; k < 10; k++) opts.push([(this.R() * 2 - 1) * (W.hx - 7), (this.R() * 2 - 1) * (W.hz - 7), 1.4, 5.4]);
    }
    for (const [tx, tz, v, r0] of opts) for (let k = 0; k < 9; k++) {
      const a = this.R() * TAU, o = k ? 0.6 + this.R() * 2.4 : 0, r = clamp(r0 + (k ? this.R() * 2.6 : 0), 4.4, 9), x = tx + Math.cos(a) * Math.min(o, r - 2.4), z = tz + Math.sin(a) * Math.min(o, r - 2.4), m = this.clearRing(W, x, z, r);
      if (m < (v > 50 ? 0.9 : 1.15)) continue;
      let f = 0; for (let q = 0; q < 8; q++) f += 1 - W.cover.at(x + Math.cos(q * 0.785) * r * 0.6, z + Math.sin(q * 0.785) * r * 0.6);
      const d = Math.hypot(x - c.x, z - c.z), sc = v + f * 0.32 - d * 0.075 + Math.min(m, 2) * 0.3 - r * 0.1; if (sc > bs) { bs = sc; best = { x, z, r }; }
    }
    if (!best && W.heartReady) { const H = W.heart; for (let k = 0; k < 40; k++) { const a = this.R() * TAU, r = 4.8 + this.R(), d = H.r + r + 0.9, x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; if (this.clearRing(W, x, z, r) > 0.5) { best = { x, z, r }; break; } } }
    if (best) { const side = (best.x - c.x) * Math.sin(c.h) - (best.z - c.z) * Math.cos(c.h) > 0 ? -1 : 1; best.dir = side; best.t = 0; }
    return best;
  }
  drive(W, dt, cmd) {
    const c = W.car; this.t += dt; cmd.mode = 'dir'; cmd.hand = false; cmd.steer = cmd.gas = 0;
    if (W.stats.loops !== this.loops) { this.loops = W.stats.loops; this.plan = null; this.wait = this.react * (0.5 + this.R()); }
    if (this.wait > 0) { this.wait -= dt; cmd.mag = 0.7; cmd.ang = this.avoid(W, Math.atan2(c.vz, c.vx)); return; }
    if (this.plan && (this.plan.t += dt) > 9) this.plan = null;
    if (!this.plan) this.plan = this.choose(W); const p = this.plan; if (!p) { cmd.mag = 0.7; cmd.ang = this.avoid(W, c.h + 0.3); return; }
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 0.01, to = Math.atan2(dz, dx); let want, orbit = d < p.r + 1.6;
    if (!orbit) { want = to - p.dir * Math.asin(clamp(p.r / d, 0, 1)); want = this.avoid(W, want); }
    else want = to - p.dir * (Math.PI / 2 - clamp((d - p.r) * 0.5, -0.9, 0.9));
    if (orbit) want += p.dir * 0.5 * Math.min(1.1, 4.8 / p.r); // look a little way round the ring
    const vel = Math.atan2(c.vz, c.vx), slip = c.speed > 3 ? wrap(c.h - vel) : 0;
    cmd.ang = want + slip * (orbit ? 0.9 : 0.3) + Math.sin(this.t * 2.3) * this.wobble + Math.sin(this.t * 5.1) * this.wobble * 0.5; cmd.mag = orbit ? this.calm * Math.min(1, 0.45 + p.r * 0.075) : 1;
  }
  avoid(W, a) {
    const c = W.car; let push = 0; const ca = Math.cos(a), sa = Math.sin(a), look = 3 + c.speed * 0.45;
    for (const s of W.solids) { const dx = s.x - c.x, dz = s.z - c.z, f = dx * ca + dz * sa, l = -dx * sa + dz * ca, R = s.r + 1.5; if (f > 0 && f < look + s.r && Math.abs(l) < R) push += (l > 0 ? -1 : 1) * (1 - Math.abs(l) / R * 0.4) * (1 - f / (look + s.r)) * 1.3; }
    const ex = c.x + ca * look, ez = c.z + sa * look; if (Math.abs(ex) > W.hx - 2 || Math.abs(ez) > W.hz - 2) push += clamp(wrap(Math.atan2(-c.z, -c.x) - a), -1, 1) * 0.8;
    return a + clamp(push, -1.2, 1.2);
  }
}
// A small child with a thumb: smears round the glass, changes its mind, lets go, starts again. Moves a real thumb over a real
// floating stick (same rules as game/input.js), at the same pace as the touch test in tools/play-input.mjs.
export class Scribble {
  constructor(seed = 1, w = 390, h = 844) { const R = this.R = rng(seed * 31 + 5); this.w = w; this.h = h; this.reach = clamp(Math.min(w, h) * 0.135, 44, 72); this.t = 0; this.next = 0; this.tick = 0; this.off = 0; this.a = R() * TAU; this.spin = 0; this.x = w * (0.3 + R() * 0.4); this.y = h * (0.45 + R() * 0.3); this.press(); }
  press() { this.sx = this.x; this.sy = this.y; this.dx = this.dy = 0; }
  drive(W, dt, cmd) {
    const R = this.R; this.t += dt; cmd.mode = 'dir'; cmd.hand = false;
    if (this.off > 0) { this.off -= dt; cmd.mag = 0; if (this.off <= 0) { this.x = this.w * (0.2 + R() * 0.6); this.y = this.h * (0.35 + R() * 0.5); this.press(); } return; }
    if (this.t > this.next) { this.next = this.t + 0.25 + R() * 1.1; this.spin = R() < 0.4 ? 0 : (R() - 0.5) * 14; if (!this.spin) this.a += (R() - 0.5) * 5; if (R() < 0.12) { this.off = 0.2 + R() * 0.3; cmd.mag = 0; return; } }
    if ((this.tick -= dt) <= 0) {
      this.tick += 0.033; this.a += this.spin * 0.033; this.x += Math.cos(this.a) * 14; this.y += Math.sin(this.a) * 14;
      if (this.x < 12 || this.x > this.w - 12 || this.y < 90 || this.y > this.h - 12) { this.x = clamp(this.x, 12, this.w - 12); this.y = clamp(this.y, 90, this.h - 12); this.a = Math.atan2(this.h * 0.6 - this.y, this.w / 2 - this.x) + (R() - 0.5); }
      let dx = this.x - this.sx, dy = this.y - this.sy; const d = Math.hypot(dx, dy); if (d > this.reach) { const k = (d - this.reach) / d; this.sx += dx * k; this.sy += dy * k; dx -= dx * k; dy -= dy * k; } this.dx = dx; this.dy = dy;
    }
    const d = Math.hypot(this.dx, this.dy) / this.reach; cmd.ang = Math.atan2(this.dy, this.dx); cmd.mag = d > 0.09 ? clamp((d - 0.09) / 0.71, 0, 1) : 0;
  }
}
