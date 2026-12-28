// Rocks in flight: gravity, friendly orbits, laps, smooshing. The aim preview runs the very same code.
import { FLIGHT as F, PLANET, TIER_R, COMPOUNDS, MATTER, TAU, clamp, lerp, smooth, wrap, recipe, STEP } from '../config.js';
import { col } from './terrain.js';

export const sizeT = (R) => clamp((R - PLANET.R0) / (PLANET.R1 - PLANET.R0));
export const vCirc = (world) => lerp(F.vc0, F.vc1, sizeT(world.planet.R)) * Math.sqrt(world._sky.grav || 1);
/** The breeze right now, sideways: -1..1 times the sky's strength. */
export const windAt = (world, t = world.t) => (world._sky.wind || 0) * Math.sin(t * 0.21 + 1.2);
/** Launch speed for power 0..1 */
export const launchSpeed = (world, power) => vCirc(world) * lerp(F.vMin, F.vMax, Math.pow(clamp(power), 0.9));

const env = { vc: 0, hw: 0, top: 0, bot: 0, R: 0, ease: 1, laps: 2.5, wind: 0, skip: false, moons: null, mt: 0 };
function setEnv(world) {
  const b = world.bounds; env.vc = vCirc(world); env.R = world.planet.R; env.hw = b.hw; env.top = b.top; env.bot = b.bottom;
  const early = world._first && world.flicks < 4; env.ease = early ? 1.6 : 1; env.laps = lerp(F.lapsSmall, F.lapsBig, sizeT(env.R)) * (early ? 0.72 : 1) * (world._sky.laps || 1);
  env.wind = windAt(world); env.skip = !!world._sky.skip; env.moons = (world._sky.moon || world._sky.moons) && world.moons.length ? world.moons : null; env.mt = 0; return env;
}
/** Advance one body {x,y,vx,vy,r,tier,age}. Drift, kick, drift. */
function fly(o, dt) {
  const h = dt * 0.5; o.x += o.vx * h; o.y += o.vy * h;
  const r = Math.max(8, Math.hypot(o.x, o.y)), nx = o.x / r, ny = o.y / r, tx = -ny, ty = nx, vc = env.vc;
  let vr = o.vx * nx + o.vy * ny, vt = o.vx * tx + o.vy * ty;
  const lo = env.R + o.r, hi = Math.max(lo + 24, Math.min(env.hw, env.R + 125) - o.r * 0.66), room = hi - lo;
  vr -= vc * vc / r * dt;
  const sp = Math.hypot(vr, vt) + 1e-6;
  const band = 1 - smooth(hi, hi + Math.max(room * 0.6, 46), r), tan = smooth(0.24 / env.ease, 0.66 / env.ease, Math.abs(vt) / sp), as = band * tan * smooth(0, 0.12, o.age);
  if (as > 0) {
    vr *= Math.exp(-F.assistR * env.ease * as * dt * (vr < 0 && r < lo + room * 0.45 ? 1.5 : 1));
    const cz = room * 0.6 + 12, hgt = r - lo; if (vr < -0.12 * vc && hgt < cz) vr *= Math.exp(-11 * as * (1 - Math.max(0, hgt) / cz) * dt); // a soft cushion turns a near miss into an orbit
    const s = Math.sign(vt); vt += (s * vc - vt) * (1 - Math.exp(-F.assistT * as * dt));
    // the slow spiral in: a fixed share of the band per lap, whatever the planet's size
    const T = TAU * r / vc, lift = 1 / (1 + F.tierLift * (o.tier - 1)), tired = 1 + Math.max(0, o.age - 12 - 9 * o.tier) * 0.25;
    o._in = room / (env.laps * T) * lift * tired * band * tan;
  } else o._in = 0;
  // thicker air close to the ground, for a decisive plop
  if (env.wind) { const k = env.wind * smooth(4, 26, r - lo) * dt; vr += k * nx; vt += k * tx; }
  if (env.moons) for (const m of env.moons) { const a = m.a + m._w * env.mt, mx = Math.cos(a) * m.dist - o.x, my = Math.sin(a) * m.dist - o.y, d = Math.hypot(mx, my) + 1e-6; if (d < 46) { const k = vc * vc / r * 0.3 * (1 - d / 46) * dt / d; vr += (mx * nx + my * ny) * k; vt += (mx * tx + my * ty) * k; } }
  const alt = r - lo, th = Math.min(9, room * 0.16); if (alt < th) { const k = (1 - Math.max(0, alt) / th); vt *= Math.exp(-1.5 * k * dt); vr -= 170 * k * dt; }
  if (r > hi) vr *= Math.exp(-0.5 * dt * (vr > 0 ? 1 : 0));
  o.vx = vr * nx + vt * tx; o.vy = vr * ny + vt * ty;
  if (o._in) { o.x -= nx * o._in * dt; o.y -= ny * o._in * dt; }
  const wx = env.hw - o.r * 0.55, ox = Math.abs(o.x) - wx;
  if (ox > 0) { const s = Math.sign(o.x); o.vx = (o.vx - s * F.wallK * ox * dt) * Math.exp(-F.wallDamp * Math.min(1, ox / 12) * dt); }
  const ot = -(env.top - o.r * 0.55) - o.y; if (ot > 0) { o.vy = (o.vy + F.wallK * ot * dt) * Math.exp(-F.wallDamp * Math.min(1, ot / 12) * dt); }
  const ob = o.y - env.bot; if (ob > 0) { o.vy -= F.wallK * ob * dt; if (o.vy > 0) o.vy *= Math.exp(-F.wallDamp * dt); }
  o.x += o.vx * h; o.y += o.vy * h; o.age += dt;
}
const top = (p, spin, a) => { const i = col(a - spin); return p.ground[i] + p.water[i]; };
const touches = (p, spin, o) => { const d = o.x * o.x + o.y * o.y, m = p._max + o.r; if (d > m * m) return false; return Math.sqrt(d) - o.r * 0.62 < top(p, spin, Math.atan2(o.y, o.x)); };

/** 0 still up, 1 down, 2 sprang off the ground (springy skies: once per rock). */
function meets(p, spin, o) {
  if (!touches(p, spin, o)) return 0; if (!env.skip) return 1; if (o._skip) return o.age - o._skip > 0.25 ? 1 : 0;
  const r = Math.hypot(o.x, o.y) || 1, nx = o.x / r, ny = o.y / r, vr = o.vx * nx + o.vy * ny, vt = (o.vy * nx - o.vx * ny) * 0.94, up = env.vc * 0.46 + Math.max(0, -vr) * 0.3;
  o.vx = nx * up - ny * vt; o.vy = ny * up + nx * vt; o._skip = o.age + 1e-6; return 2;
}
const ghost = { x: 0, y: 0, vx: 0, vy: 0, r: 11, tier: 1, age: 0, _in: 0 };
/** How far ahead the dotted line looks, in radians round the planet: all of it while learning, then less and less. */
const sight = (world) => TAU * (world._first ? (world.growth < 0.5 ? 9 : lerp(1.5, 0.85, (world.growth - 0.5) * 2)) : [0.62, 0.85, 0.78, 0.72, 0.66, 0.6][world.sky]);
/** Fly a throw from the hand in imagination. Writes x, y, vx, vy, laps every few steps; returns how many. */
export function trace(world, a, power, out, laps = 1.2) {
  const h = world.hand, p = world.planet, v = launchSpeed(world, power), max = (out.length / 5) | 0; setEnv(world); const g = { x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: TIER_R[1], tier: 1, age: 0, _in: 0, _skip: 0 };
  let n = 0, sw = 0, pa = Math.atan2(g.y, g.x), spin = p.spin; for (let k = 0; k < 1500 && n < max; k++) {
    env.wind = windAt(world, world.t + k * STEP); env.mt = k * STEP; fly(g, STEP); spin += p.spinVel * STEP; const na = Math.atan2(g.y, g.x); sw += wrap(na - pa); pa = na; if (meets(p, spin, g) === 1 || Math.abs(sw) > laps * TAU) break;
    if (k % 5 === 0) { const j = n * 5; out[j] = g.x; out[j + 1] = g.y; out[j + 2] = g.vx; out[j + 3] = g.vy; out[j + 4] = Math.abs(sw) / TAU; n++; } }
  return n;
}
export function predict(world, vx, vy) {
  const h = world.hand, p = world.planet, out = h.path, max = out.length >> 1; setEnv(world);
  ghost.x = h.x + h.pullX; ghost.y = h.y + h.pullY; ghost.vx = vx; ghost.vy = vy; ghost.r = TIER_R[1]; ghost.tier = 1; ghost.age = 0; ghost._in = 0; ghost._skip = 0;
  let sweep = 0, pa = Math.atan2(ghost.y, ghost.x); const see = sight(world);
  const gap = Math.max(4.2, h.y / 38); let n = 0, acc = gap, hit = false, spin = p.spin, lx = ghost.x, ly = ghost.y;
  for (let k = 0; k < 720 && n < max; k++) {
    env.wind = windAt(world, world.t + k * STEP); env.mt = k * STEP; fly(ghost, STEP); spin += p.spinVel * STEP; const na = Math.atan2(ghost.y, ghost.x); sweep += wrap(na - pa); pa = na; if (Math.abs(sweep) > see) break;
    acc += Math.hypot(ghost.x - lx, ghost.y - ly); lx = ghost.x; ly = ghost.y;
    if (acc >= gap) { acc -= gap; out[n * 2] = ghost.x; out[n * 2 + 1] = ghost.y; n++; }
    if (meets(p, spin, ghost) === 1) { hit = true; if (n < max) { out[n * 2] = ghost.x; out[n * 2 + 1] = ghost.y; n++; } break; }
  }
  h.pathN = n; h.pathHit = hit; return n;
}

export function makeRock(world, kind, tier, x, y, vx, vy) {
  const r = TIER_R[tier];
  return { id: world._id++, kind, tier, r, x, y, vx, vy, squash: 0, sqA: Math.atan2(vy, vx), laps: 0, lapFrac: 0, charge: 0, state: 'fly', sink: 0, trail: [x, y],
    seed: world._rnd(), age: 0, mass: Math.PI * r * r, _sq: 0, _sv: 0, _rt: r, _rv: 0, _sw: 0, _pa: Math.atan2(y, x), _ooh: false };
}
export function mix(a, b) {
  const t = Math.max(a.tier, b.tier), cap = (n) => Math.min(4, n);
  if (a.kind === 'star' || b.kind === 'star') { if (a.kind === b.kind) return { kind: 'star', tier: cap(t + 1) }; const o = a.kind === 'star' ? b : a; return { kind: o.kind, tier: cap(o.tier + 2) }; }
  if (a.kind === b.kind) return { kind: a.kind, tier: cap(t + 1) };
  const ca = COMPOUNDS.includes(a.kind), cb = COMPOUNDS.includes(b.kind);
  if (ca || cb) return { kind: ca && cb ? (a.tier >= b.tier ? a.kind : b.kind) : ca ? a.kind : b.kind, tier: cap(t + 1) };
  return { kind: recipe(a.kind, b.kind), tier: t };
}

export function stepRocks(world, dt, on) {
  const p = world.planet, rs = world.rocks; let mx = 0; for (let i = 0; i < p.ground.length; i++) { const v = p.ground[i] + p.water[i]; if (v > mx) mx = v; } p._max = mx;
  setEnv(world);
  // friends attract
  for (let i = 0; i < rs.length; i++) { const a = rs[i]; if (a.state !== 'fly') continue;
    for (let j = i + 1; j < rs.length; j++) { const b = rs[j]; if (b.state !== 'fly') continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) + 1e-6, sum = a.r + b.r;
      if (d < sum * F.merge) { on.smoosh(a, b); return stepRocks(world, dt, on); }
      const reach = sum * F.reach; if (d < reach) {
        const f = F.pull * (1 - d / reach) * dt, m = a.mass + b.mass, ka = f * b.mass / m * 1.4, kb = f * a.mass / m * 1.4, ux = dx / d, uy = dy / d;
        a.vx += ux * ka; a.vy += uy * ka; b.vx -= ux * kb; b.vy -= uy * kb;
        // and match pace, so they settle together
        const c = 1 - Math.exp(-2.6 * (1 - d / reach) * dt), wx = (b.vx - a.vx) * c, wy = (b.vy - a.vy) * c, k = b.mass / m; a.vx += wx * k; a.vy += wy * k; b.vx -= wx * (1 - k); b.vy -= wy * (1 - k);
      } } }
  for (let i = rs.length - 1; i >= 0; i--) { const o = rs[i];
    if (o.state === 'fly') {
      fly(o, dt);
      const a = Math.atan2(o.y, o.x); o._sw += wrap(a - o._pa); o._pa = a;
      const L = Math.abs(o._sw) / TAU, n = Math.floor(L); o.lapFrac = L - n;
      if (n > o.laps) { o.laps = n; on.lap(o); if (o.state !== 'fly') continue; }
      const m = meets(p, p.spin, o); if (m === 1) on.land(o, a); else if (m === 2) on.skip(o, a);
    } else on.sinking(o, dt);
    // squash and stretch
    const sp = Math.hypot(o.vx, o.vy), tgt = o.state === 'fly' ? clamp(sp / env.vc * 0.1 - 0.02, 0, 0.2) : 0;
    o._sv += ((tgt - o._sq) * 420 - 13 * o._sv) * dt; o._sq += o._sv * dt; o.squash = clamp(o._sq, -0.6, 0.6);
    if (o.state === 'fly' && Math.abs(o._sq - tgt) < 0.12) o.sqA += wrap(Math.atan2(o.vy, o.vx) - o.sqA) * Math.min(1, dt * 14);
    o._rv += ((o._rt - o.r) * 520 - 17 * o._rv) * dt; o.r += o._rv * dt;
    o.charge += (clamp(o.laps / 4) - o.charge) * Math.min(1, dt * 5);
    const t = o.trail, gap = 5; if (o.state === 'fly' && Math.hypot(o.x - t[t.length - 2], o.y - t[t.length - 1]) > gap) { t.push(o.x, o.y); if (t.length > 128) t.splice(0, 2); }
    else if (o.state !== 'fly' && t.length > 2) t.splice(0, 2);
  }
}
export { MATTER };
/** For bots and tests: advance a loose body the way the game would, and tell when it touches down. */
export function flyFree(world, o, dt = STEP) { setEnv(world); fly(o, dt); return meets(world.planet, world.planet.spin, o) === 1; }
