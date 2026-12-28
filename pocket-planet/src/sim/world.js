// Pocket Planet simulation: one world object, stepped at 1/120 s. Pure logic, no DOM.
import { full } from './save.js';
import { bus } from '../bus.js';
import { N, TAU, STEP, ELEMENTS, COMPOUNDS, KINDS, MATTER, PLANET, STAGES, FLIGHT as F, TIER_R, SKIES, TINTS, OPENING, cleanName, skyWith, twistBy, clamp, lerp, smooth, wrap, rngFrom, makeName } from '../config.js';
import { makeTerrain, stepTerrain, depthFromVol, meanR, pour, dent, knock, col, DA, waterTotal } from './terrain.js';
import { stepRocks, makeRock, mix, predict, vCirc, launchSpeed } from './flight.js';
import { propSize, stepProps, stepClouds, stepVolcanoes, stepMoons, garden, effects, addMoon, addCloud, addVolcano, sprout, night, wave } from './life.js';
import { survey, arrivals, stepCritters, addCritter, moveIn, hello } from './residents.js';
import { setMood, stepFace, stepWish, tryWish, PAIR } from './mood.js';
import { viewFor, applyView } from './view.js';
import { stepPlay, setGoals, heard, thrown, merged, landed, packPlay, openPlay, clearPlay } from './play.js';
import { windAt } from './flight.js';
export { predict, launchSpeed, vCirc, waterTotal, viewFor, applyView, night, STEP };

const FULL = Math.PI * (PLANET.R1 ** 2 - PLANET.R0 ** 2);
const DELIGHT = new Set(['smoosh', 'resident', 'wishGranted', 'stage', 'moon', 'eruption']);
const F32 = () => new Float32Array(N);

export function createWorld({ sky = 0, seed = (Math.random() * 2 ** 31) | 0, save = null, seen = null, seenCompounds = null, visits = null, tint = 0, twist = null, coatFor = null, first = false, teach = first, bestLaps = 0 } = {}) {
  sky = ((sky % SKIES.length) + SKIES.length) % SKIES.length; const rnd = rngFrom(seed), tw = twistBy(save ? save.twist : twist?.id ?? twist);
  const world = {
    t: 0, timeScale: 1, sky, phase: 'title', wonder: 0, growth: 0, stage: 0, flicks: 0, bestLaps: 0, chain: 0, bestChain: 0, smooshes: 0, wishesGranted: 0, name: '',
    planet: { N, R: PLANET.R0, ground: F32(), water: F32(), green: F32(), snow: F32(), heat: F32(), disp: F32(), spin: rnd() * TAU, spinVel: skyWith(sky, tw).spin, swirl: 0, tint: TINTS[tint] ? tint : 0, pigment: { clay: 1, ice: 0, ember: 0, seed: 0 },
      face: { mood: 'sleep', lookX: 0, lookY: 0, blink: 1, mouth: 0, blush: 0.4, scale: 1, _until: 0, _next: null, _nextS: 0, _mv: 0, _scv: 0 }, _rain: F32() },
    rocks: [], hand: { x: 0, y: 178, kind: 'clay', next: 'ice', reload: 1, pullX: 0, pullY: 0, power: 0, aiming: false, path: new Float32Array(180), pathN: 0, pathHit: false, visible: true },
    props: [], critters: [], clouds: [], moons: [], volcanoes: [], wish: null, residents: new Set(), bounds: { hw: 105, top: 150, bottom: 260 },
    seen: seen || new Set(), seenCompounds: seenCompounds || new Set(), compounds: new Set(),
    hoops: [], spot: null, pest: null, streak: 0, bestStreak: 0, wind: 0, goals: [], visits: visits || {},
    twist: tw && { id: tw.id, name: tw.name }, _coatFor: coatFor, _sky: skyWith(sky, tw), _rnd: rnd, _seed: seed, _id: 1, _first: first, _later: [], _waves: [], _opened: false, _bag: [], _stars: 0, _wishIn: 1.5, _wishes: 0, _lastWish: '', _idle: 0, _awake: false, _mass: 0, _fed: { clay: 0.6, ice: 0, ember: 0, seed: 0 },
    _arrive: 6, _rained: -99, _sixLaps: false, _starsUsed: 0, _firsts: [], _chainT: 0, _tick: 0, _gardenT: 2, _last: '', _quiet: false, _again: 0, _lull: 0, _giftIn: 0, _tucking: false,
  };
  world._teach = teach; world._best = bestLaps; world._emit = (n, d) => { if (DELIGHT.has(n)) world._lull = 0; if (!world._quiet) bus.emit(n, d); heard(world, n, d); };
  world._mood = (m, s, f) => setMood(world, m, s, f);
  world._knock = (a, pow, arc) => knock(world.planet, a, pow, arc);
  world._calm = () => !world.rocks.some((r) => r.state === 'fly');
  world._gain = (amount, wa, r, label) => { amount = Math.round(amount); world.wonder += amount; world._emit('score', { x: Math.cos(wa) * r, y: Math.sin(wa) * r, amount, label }); };
  makeTerrain(world.planet, rnd); world.planet.R = meanR(world.planet); applyView(world, viewFor(world.planet.R));
  setGoals(world); if (save) { deserialize(world, save); return world; }
  if (first) world._bag = OPENING.slice().reverse(); else { const f = rnd() < 0.5 ? ['clay', 'ice'] : ['ice', 'seed']; fillBag(world); world._bag.push(f[1], f[0]); }
  world.hand.kind = draw(world); world.hand.next = draw(world);
  for (let i = world._sky.moons || (world._sky.moon ? 1 : 0); i > 0; i--) addMoon(world, i === 1 ? 60 : -60, i === 1 ? -60 : 60, i === 1 ? 'geode' : 'clay', i === 1 ? 9 : 7);
  if (world._sky.cold) for (let i = 0; i < N; i++) world.planet.snow[i] = clamp(0.5 + 0.5 * Math.cos(i * DA * 2 + 1));
  survey(world); return world;
}

/* ---------- the pocket ---------- */
const WANT = { clay: 0.29, ice: 0.27, seed: 0.25, ember: 0.19 };
function fillBag(world) {
  const r = world._rnd, sk = world._sky.bag, bag = ['clay', 'ice', 'seed', 'ember', 'clay', 'ice', 'seed']; let tot = 0; for (const e of ELEMENTS) tot += world._fed[e];
  for (let k = 0; k < 3; k++) { let best = 'clay', bw = -1; for (const e of ELEMENTS) { let w = (WANT[e] * (sk[e] || 1) - (tot ? world._fed[e] / tot : 0) + 0.25) * (0.5 + r()); const q = world.wish; if (q && !q.granted && (q.kind === e || PAIR[q.kind]?.includes(e))) w *= 1.7; if (w > bw) { bw = w; best = e; } } bag.push(best); }
  for (let i = bag.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; }
  world._bag.unshift(...bag);
}
function draw(world) {
  if (world._stars > 0) { world._stars--; return 'star'; }
  if (world._sky.star && world.flicks > 3 && world._rnd() < world._sky.star) return 'star';
  if (world._bag.length < 2) fillBag(world);
  let k = world._bag.pop(); if (k === world._last && k === world._last2 && world._bag.length > 1) { const o = world._bag.pop(); world._bag.push(k); k = o; }
  world._last2 = world._last; world._last = k; return k;
}
export function swapNext(world) { const h = world.hand; if (h.reload < 0.4 || !h.visible) return false; const k = h.kind; h.kind = h.next; h.next = k; h.reload = Math.min(h.reload, 0.55); return true; }

/** A rock from the post: it is next out of the pocket, and nothing already there is lost. */
export function queueRock(world, kind) { const h = world.hand; if (!KINDS.includes(kind)) return false; if (KINDS.includes(h.next)) world._bag.push(h.next); h.next = kind; return true; }

export function wake(world) { if (!world._awake) { world._awake = true; if (world.planet.face.mood === 'sleep') { world.planet.face._until = 0; setMood(world, 'ooh', 0.9, true); } } else if (world.planet.face.mood === 'sleep') setMood(world, 'ooh', 0.6, true); world._idle = 0; }
export function start(world) { if (world.phase === 'title') world.phase = 'play'; wake(world); }

export function flick(world, vx, vy, power) {
  const h = world.hand; if (!h.visible || h.reload < 1 || world.phase === 'finale' || world.phase === 'visit') return null;
  let n = 0; for (const o of world.rocks) if (o.state === 'fly') n++; if (n >= F.maxRocks) return null;
  start(world); const o = makeRock(world, h.kind, 1, h.x + h.pullX, h.y + h.pullY, vx, vy); o._sq = 0.42; world.rocks.push(o); world.flicks++;
  const pw = power ?? clamp((Math.hypot(vx, vy) / vCirc(world) - F.vMin) / (F.vMax - F.vMin)); world._emit('flick', { x: o.x, y: o.y, power: pw, kind: h.kind }); thrown(world, o, vx, vy, pw);
  h.kind = h.next; h.next = draw(world); h.reload = 0; h.pullX = h.pullY = h.power = 0; h.aiming = false; h.pathN = 0; return o;
}
/** Put a rock straight into the sky (dev, gifts). */
export function give(world, kind, tier = 1, x, y, vx, vy) { const R = world.planet.R, a = world._rnd() * TAU, r = R + 45, v = vCirc(world); const o = makeRock(world, kind, tier, x ?? Math.cos(a) * r, y ?? Math.sin(a) * r, vx ?? -Math.sin(a) * v, vy ?? Math.cos(a) * v); world.rocks.push(o); return o; }

/* ---------- flight events ---------- */
const on = {
  smoosh(a, b) {}, lap(o) {}, land(o, a) {}, sinking(o, dt) {}, skip(o, a) {},
};
let W = null; // the world being stepped
on.smoosh = (a, b) => {
  const world = W, big = b.mass > a.mass || (b.mass === a.mass && b.laps > a.laps) ? b : a, sm = big === a ? b : a, m = a.mass + b.mass, res = mix(a, b), vc = vCirc(world);
  const x = (a.x * a.mass + b.x * b.mass) / m, y = (a.y * a.mass + b.y * b.mass) / m; let vx = (a.vx * a.mass + b.vx * b.mass) / m, vy = (a.vy * a.mass + b.vy * b.mass) / m;
  const ka = a.kind, kb = b.kind, lead = a.laps * TAU + Math.abs(a._sw) > b.laps * TAU + Math.abs(b._sw) ? a : b, sw = Math.abs(lead._sw);
  // the merged rock gets a second wind: pace back towards orbit speed and a little lift
  const r = Math.hypot(x, y) || 1, nx = x / r, ny = y / r, vt = -vx * ny + vy * nx, s = Math.sign(vt || lead._sw || 1), room = world.bounds.hw - world.planet.R; let vr = vx * nx + vy * ny;
  const t2 = lerp(vt, s * vc, 0.75); vr = vr * 0.3 + vc * (0.32 + 0.06 * res.tier) * clamp((world.bounds.hw - 14 - r) / (room * 0.6)); vx = nx * vr - ny * t2; vy = ny * vr + nx * t2;
  const hx = b.x - a.x, hy = b.y - a.y;
  Object.assign(big, { kind: res.kind, tier: res.tier, _rt: TIER_R[res.tier], mass: m, x, y, vx, vy, laps: lead.laps, _sw: s * sw, _pa: Math.atan2(y, x), sqA: Math.atan2(hy, hx), age: Math.min(big.age, 5) });
  big._sq = -0.42; big._sv = 5; big._rv += 60; big.charge = Math.max(a.charge, b.charge); merged(big, a, b); world.rocks.splice(world.rocks.indexOf(sm), 1);
  if (ka === 'star' || kb === 'star') world._starsUsed++; world.chain++; world._chainT = 5; world.bestChain = Math.max(world.bestChain, world.chain); world.smooshes++;
  world._emit('smoosh', { x, y, a: ka, b: kb, kind: res.kind, tier: res.tier, chain: world.chain });
  const easy = !!(a.kind === 'star' || b.kind === 'star' || big._gift || (sm._gift && !big._gift && big.tier < 3)); big._gift = easy; world._gain((easy ? 9 : 38) * res.tier * Math.min(world.chain, 6) * (1 + 0.5 * lead.laps), Math.atan2(y, x), r + 8, world.chain > 1 ? 'Chain ' + world.chain : ''); setMood(world, 'ooh', 0.8);
  if (COMPOUNDS.includes(res.kind) && res.kind !== ka && res.kind !== kb) { const f = !world.seenCompounds.has(res.kind); world.seenCompounds.add(res.kind); const n = !world.compounds.has(res.kind); world.compounds.add(res.kind); if (n) world._gain(40, Math.atan2(y, x), r + 20, ''); world._emit('compound', { kind: res.kind, first: f }); }
  tryWish(world, 'smoosh', x, y);
};
/** When things go quiet a little gold star wanders into orbit: a gift, and an easy first smoosh. */
function gift(world) {
  const p = world.planet, a = -Math.PI / 2 + (world._rnd() - 0.5) * 1.6, v = vCirc(world), s = world._rnd() < 0.7 ? 1 : -1, r = Math.min(world.bounds.hw - 13, p.R + 46), x = Math.cos(a) * r, y = Math.sin(a) * r;
  const o = makeRock(world, 'star', 1, x, y, -Math.sin(a) * v * s, Math.cos(a) * v * s); o.r = 0.6; o._rv = 30; o.mass *= 0.5; o._gift = true; world.rocks.push(o); world._emit('gift', { x, y }); setMood(world, 'ooh', 0.9); world._lull = 0; world._giftIn = world.growth > 0.85 ? 7 : 40;
}
on.lap = (o) => {
  const world = W, a = Math.atan2(o.y, o.x), r = Math.hypot(o.x, o.y); world.bestLaps = Math.max(world.bestLaps, o.laps); o._sv += 4;
  world._emit('lap', { rock: o, n: o.laps, x: o.x, y: o.y }); world._gain((o._gift ? 1.5 : 5) * o.laps * o.tier, a, r + 12, ''); if (o.laps >= 2) tryWish(world, 'laps2', o.x, o.y);
  if (o.laps >= F.ufoLaps) world._sixLaps = true;
  if (o.laps >= F.moonLaps && o.tier >= 3) { o.state = 'gone'; world.rocks.splice(world.rocks.indexOf(o), 1); addMoon(world, o.x, o.y, o.kind, 6 + o.tier * 1.6); const nth = world._moonN = (world._moonN || 0) + 1; feed(world, o, nth > 1 ? 0.9 : 0.6); world._emit('moon', { x: o.x, y: o.y }); world._gain(o._gift ? 60 : 300 / nth, a, r, 'Moon'); setMood(world, 'joy', 2.4); }
};
function feed(world, o, k = 1) { // mass onto the planet's books: growth, pigment, marbling
  const p = world.planet, A = o.mass * PLANET.matter * k * (1 + 0.35 * smooth(0.85, 0.95, world.growth)) * (world._mass >= FULL ? 0.3 : 1) * (world._first && world.flicks <= 4 ? 1.35 : 1) * (world._mass === 0 ? 1.5 : 1) * (1 + 0.05 * Math.min(o.laps, 4)), pig = MATTER[o.kind].pig; world._mass += A;
  let s = 0; for (const e in pig) world._fed[e] += pig[e] * o.mass / 380; for (const e of ELEMENTS) s += world._fed[e]; for (const e of ELEMENTS) p.pigment[e] = world._fed[e] / s; p.swirl += 0.35 + 0.1 * o.tier; return A;
}
on.land = (o, a) => {
  const world = W, p = world.planet, la = wrap(a - p.spin), i = col(la), r = Math.hypot(o.x, o.y), nx = o.x / r, ny = o.y / r, vr = -(o.vx * nx + o.vy * ny), vt = -o.vx * ny + o.vy * nx, vc = vCirc(world);
  const power = clamp(Math.hypot(vr, vt * 0.35) / vc / 1.4, 0.15, 1.2), wet = p.water[i] > 1.4, m = MATTER[o.kind], A = feed(world, o), secs = 0.26 + 0.05 * o.tier, arc = o._rt * 1.15 + 3;
  o.state = 'sink'; o.sink = 0; o._la = la; o._secs = secs; o._r0 = r - p.disp[i]; o._d = o._rt * 1.35; o.vx *= 0.1; o.vy *= 0.1; o.sqA = a; o._sq = -0.25 - 0.25 * power; o._sv = -3;
  const W0 = A * m.w * lerp(1.2, 1, clamp((p.R - 28) / 40)); pour(world, 'g', A * m.g, la, arc, secs * 1.25, o.kind === 'clay' ? 0.42 : 0.6); if (m.w) { if (o.kind === 'cloud') o._cloudWater = W0; else pour(world, 'w', W0, la, arc * 0.7, secs * 1.3); }
  dent(p, la, Math.min(p.R * 0.17, o._rt * 0.36) * (0.55 + 0.7 * power)); const hit = knock(p, la, 90 * power * (0.6 + 0.2 * o.tier), o._rt * 0.8 + 2);
  p.spinVel = clamp(p.spinVel + clamp(vt / p.R, -4, 4) * 0.05 * o.tier * (40 / (p.R + 15)), -7, 7);
  for (const q of world.props) { const d = Math.abs(wrap(q.a - la)) * p.R; if (d < o._rt * 0.75) { q._gv -= 9; if (d < o._rt * 0.4 && (q.sprite === 'grass' || q.sprite === 'pebble' || q.sprite === 'reed' || o.tier > 2 && q._soft > 0.9)) q._die = true; } else if (d < o._rt * 2.4) q._lv += Math.sign(wrap(q.a - la)) * 5 * power * (1 - d / (o._rt * 2.4)) * Math.max(0.2, q._soft); }
  world._emit('land', { x: nx * r, y: ny * r, angle: a, kind: o.kind, tier: o.tier, laps: o.laps, power, onWater: wet }); if (wet || hit > 60 && p.water[i] > 0.8) world._emit('splash', { x: nx * (r - o.r * 0.5), y: ny * (r - o.r * 0.5), size: 0.8 + 0.5 * o.tier });
  effects(world, o, la, wet);
  if (o.kind === 'star') world._starsUsed++; landed(world, o, la);
  const base = [0, 8, 20, 40, 72][o.tier] * (o.kind === 'star' || COMPOUNDS.includes(o.kind) ? 1.5 : 1); world._gain(base * (1 + o.laps + 2 * (o._hoops || 0)) * (o._gift ? 0.4 : 1), a, r + 10, o.laps ? o.laps + (o.laps > 1 ? ' laps x' : ' lap x') + (o.laps + 1) : '');
  if (!o._gift && o.laps > world._best) { if (o.laps >= 2) world._later.push({ t: 0.55, fn: () => world._emit('score', { x: nx * (r + 16), y: ny * (r + 16), amount: 0, label: 'New best' }) }); world._best = o.laps; }
  setMood(world, 'squish', 0.24, true); p.face._next = o.laps >= 3 || o.tier >= 3 ? 'joy' : 'yum'; p.face._nextS = 0.9;
  tryWish(world, o.kind, o.x, o.y); if (o.tier >= 2) tryWish(world, 'big', o.x, o.y);
};
/** Springy ground: the first touch sends a rock back up. */
on.skip = (o, a) => { const p = W.planet, la = wrap(a - p.spin); o._sq = -0.4; o._sv = 6; knock(p, la, 70, o._rt * 0.8 + 2); dent(p, la, 3, 1); wave(W, la, 2.2, 40); W._emit('bounce', { x: o.x, y: o.y, tier: o.tier, kind: o.kind }); };
on.sinking = (o, dt) => {
  const p = W.planet; o.sink += dt / o._secs; const e = o.sink * o.sink * (3 - 2 * o.sink), a = o._la + p.spin, r = o._r0 + p.disp[col(o._la)] - o._d * e; o.x = Math.cos(a) * r; o.y = Math.sin(a) * r; o.sqA = a;
  if (o.sink >= 1) { o.sink = 1; W.rocks.splice(W.rocks.indexOf(o), 1); }
};

/* ---------- hands on the planet ---------- */
export function poke(world, x, y) {
  const p = world.planet, wa = Math.atan2(y, x), la = wrap(wa - p.spin), d = Math.min(1, Math.hypot(x, y) / p.R); wake(world);
  dent(p, la, (2.2 + p.R * 0.035) * (0.4 + 0.6 * d), 0.8); p._va[5] += 26; p._vb[6] += 20; knock(p, la, 26, 7); p.face.blush = 1;
  for (const q of world.props) if (Math.abs(wrap(q.a - la)) * p.R < 12) { q._gv -= 4; q._lv += (world._rnd() - 0.5) * 7; }
  world._emit('poke', { x, y }); const now = world.t; world._pokes = now - (world._pokeT || -9) < 1.2 ? (world._pokes || 0) + 1 : 1; world._pokeT = now; setMood(world, 'joy', 0.8 + Math.min(1, world._pokes * 0.2)); world._emit('giggle', { x: 0, y: 0, n: world._pokes });
}
export function spinDrag(world, dA, dt) { const p = world.planet; world._turned = (world._turned || 0) + Math.abs(dA); p.spin = wrap(p.spin + dA); p._held = 0.05; const v = clamp(dA / Math.max(dt, 1e-3), -14, 14); p.spinVel += (v - p.spinVel) * Math.min(1, dt * 22); if (world.phase !== 'title') world._idle = 0; }

export function press(world, x, y) { const p = world.planet; dent(p, wrap(Math.atan2(y, x) - p.spin), 1.1 + p.R * 0.012, 0.25); world._pressed = true; }
/** Say hello to whoever is near this spot: they hop and answer. Returns their type, or null. */
export function greet(world, x, y, reach) {
  const p = world.planet; let best = null, bd = reach, bt = null; const near = (px, py, who, t) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = who; bt = t; } };
  for (const c of world.critters) { if (c._d > 0 || c._hide || c.scale < 0.3) continue; const a = c.a + p.spin, i = col(c.a), r = p.ground[i] + p.water[i] + p.disp[i] + c.alt + (c.type === 'fish' || c.type === 'firefly' ? 0 : c.type === 'balloon' ? 16 : 6) * c.scale; near(Math.cos(a) * r, Math.sin(a) * r, c, c.type === 'firefly' ? 'fireflies' : c.type); }
  for (const m of world.moons) if (m.rabbit) near(Math.cos(m.a) * (m.dist + 4), Math.sin(m.a) * (m.dist + 4), m, 'rabbit');
  for (const q of world.props) if (q.sprite === 'lighthouse') { const a = q.a + p.spin, r = p.ground[col(q.a)] + 14; near(Math.cos(a) * r, Math.sin(a) * r, q, 'lighthouse'); }
  if (!best) return null; world._idle = 0; if (bt === 'lighthouse') { best._gv -= 5; best._lv += 3; } else if (bt === 'rabbit') best._puff = 1; else hello(world, best);
  setMood(world, 'joy', 0.9); world._emit('ui', { name: 'friend', type: bt, x, y }); world._emit('chat', { type: bt, x, y, with: beside(world, bt, wrap(Math.atan2(y, x) - p.spin)) }); return bt;
}
/** The nearest other friend on this planet, for a line about the two of them. */
function beside(world, type, a) {
  let best, bd = 9; for (const c of world.critters) { const t = c.type === 'firefly' ? 'fireflies' : c.type, d = Math.abs(wrap(c.a - a)); if (t !== type && !c._hide && d < bd) { bd = d; best = t; } } return best;
}
/** Stop the planet under a resting finger. */
export function hold(world) { const p = world.planet; p._held = 0.05; p.spinVel *= 0.86; }
/** "Keep playing": the full-grown planet stays out until it is tucked in from the pocket. */
export function keepPlaying(world) { if (world.phase !== 'finale') return; world.phase = 'play'; world._again = 1e9; world.hand.reload = 0; }
/** A full-grown planet that stayed out can be put to bed whenever its owner likes. */
export const ripe = (world) => world.phase === 'play' && world.growth >= 1 && world._again > world.flicks;
export function askAgain(world) { if (!ripe(world)) return false; world.phase = 'finale'; world.wish = null; world.hand.visible = world.hand.aiming = false; setMood(world, 'joy', 3, true); clearPlay(world); return true; }
/* ---------- the clockwork ---------- */
export function step(world, dt = STEP) {
  W = world; world.t += dt; const p = world.planet, h = world.hand, live = world.phase !== 'visit';
  for (let k = world._later.length - 1; k >= 0; k--) { const l = world._later[k]; l.t -= dt; if (l.t <= 0) { world._later.splice(k, 1); l.fn(); } }
  h.visible = world.phase === 'title' || world.phase === 'play' || !!world._tucking; h.reload = Math.min(1, h.reload + dt / F.reload);
  h.hint = false; if (world._teach && world.smooshes < 3 && world.phase === 'play' && !h.aiming && h.reload >= 1) for (const o of world.rocks) if (o.state === 'fly' && o.kind === h.kind && !o._gift && o.age > 0.5 && (o.laps || o.lapFrac > 0.15)) h.hint = true;
  if (p._held > 0) p._held -= dt; else { p.spin = wrap(p.spin + p.spinVel * dt); const s = world._sky.spin * (p.spinVel < 0 && Math.abs(p.spinVel) > 0.02 ? -1 : 1); p.spinVel += (s - p.spinVel) * (1 - Math.exp(-dt * (Math.abs(p.spinVel) > 1 ? 0.75 : 0.45))); }
  stepRocks(world, dt, on); stepTerrain(world, dt); stepProps(world, dt); stepClouds(world, dt); stepVolcanoes(world, dt); stepMoons(world, dt); stepCritters(world, dt); stepFace(world, dt);
  if (world._chainT > 0 && (world._chainT -= dt) <= 0) world.chain = 0;
  if (live) stepWish(world, dt); stepPlay(world, dt); world.wind = windAt(world);
  world._lull += dt; world._giftIn -= dt; if (world.phase === 'play' && world._lull > (world.growth > 0.85 ? 2.5 : 10) && world._giftIn < 0 && world.flicks >= 4 && world.growth < 1 && world._idle < 20 && world.rocks.length < 3) gift(world);
  world._gardenT -= dt; if (world._gardenT < 0) { world._gardenT = world.growth > 0.85 && world.growth < 1 ? 0.16 : world.props.length > 120 ? 1 : 0.42; for (let k = 0; k < 6; k++) if (garden(world)) break; }
  if (((world._tick += dt) >= 1)) { world._tick -= 1; survey(world); if (world.phase === 'play' && world.growth < 1) arrivals(world); }
  const g = clamp(world._mass / FULL); world.growth += (g - world.growth) * Math.min(1, dt * 4); if (g >= 1 && world.growth > 0.998) world.growth = 1;
  while (world.stage < 4 && world.growth >= STAGES[world.stage + 1]) { world.stage++; stageUp(world); }
  if (world.phase === 'play' && world.growth >= 1 && world.rocks.length === 0 && world.flicks >= world._again) { world.phase = 'finale'; world.wish = null; h.visible = false; world._emit('fullGrown', {}); setMood(world, 'joy', 4, true); p._breathV += 14; }
}
/** A moment: the planet swells, beams, and everything on it jumps. */
function stageUp(world) {
  const p = world.planet; world._emit('stage', { stage: world.stage, x: 0, y: 0, r: p.R }); setMood(world, 'joy', 1.9, true); p.face._next = null; p.face.blush = 1; p._breathV += 26 + p.R * 0.35;
  const a = -Math.PI / 2 - p.spin; wave(world, a, 6, 400, Math.PI * p.R / 0.55); world._later.push({ t: 0.6, fn: () => wave(world, a + Math.PI, 4, 400, Math.PI * p.R / 0.5) });
  for (const c of world.critters) if (c.type !== 'whale' && c.type !== 'fish') world._later.push({ t: 0.08 + Math.abs(wrap(c.a - a)) * 0.17, fn: () => hello(world, c) });
}
/** New clay, same friend: a happy wobble. */
export function setTint(world, i) { if (!TINTS[i]) return false; const p = world.planet; if (p.tint !== i) { p.tint = i; world._emit('tint', { tint: i }); } p._breathV += 12; p._va[5] += 22; p._vb[6] += 16; p.face.blush = 1; setMood(world, 'joy', 1.2, true); return true; }
export function setName(world, s) { const n = cleanName(s); if (n) world.name = n; return world.name; }
export function groundAt(world, wa) { const p = world.planet, i = col(wa - p.spin); return p.ground[i] + p.disp[i]; }
export function surfaceAt(world, wa) { const p = world.planet, i = col(wa - p.spin); return p.ground[i] + p.water[i] + p.disp[i]; }
export function summary(world) { return { name: world.name || (world.name = makeName()), wonder: world.wonder, flicks: world.flicks, bestLaps: world.bestLaps, bestChain: world.bestChain, smooshes: world.smooshes, wishes: world.wishesGranted, moons: world.moons.length, streak: world.bestStreak, goals: world.goals.map((g) => ({ ...g })), tint: world.planet.tint, twist: world.twist, seed: world._seed, firsts: [...world._firsts], residents: [...world.residents], compounds: [...world.compounds], sky: world.sky, time: world.t, reroll: () => (world.name = makeName()) }; }

/* ---------- saving ---------- */
const enc = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const pack16 = (a, k) => { const u = new Uint8Array(N * 2); for (let i = 0; i < N; i++) { const v = clamp(Math.round(a[i] * k), 0, 65535); u[2 * i] = v & 255; u[2 * i + 1] = v >> 8; } return enc(u); };
const open16 = (s, k, a) => { const u = dec(s); for (let i = 0; i < N; i++) a[i] = (u[2 * i] | (u[2 * i + 1] << 8)) / k; };
const pack8 = (a) => { const u = new Uint8Array(N / 4); for (let i = 0; i < N / 4; i++) u[i] = Math.round(clamp((a[4 * i] + a[4 * i + 2]) / 2) * 255); return enc(u); };
const open8 = (s, a) => { const u = dec(s), n = u.length; for (let i = 0; i < N; i++) { const x = (i - 1) / 4, k = Math.floor(x), f = x - k; a[i] = (u[(k + n) % n] * (1 - f) + u[(k + 1) % n] * f) / 255; } };
const n2 = (v) => Math.round(v * 100) / 100, n3 = (v) => Math.round(v * 1000) / 1000;
export function serialize(world) {
  const p = world.planet; let water = p._vol; // anything mid-air or still pouring is counted as landed
  const extra = p._soak + p._pending.reduce((s, m) => s + (m.type === 'w' ? m.left : 0), 0); let left = 0; for (const o of world.rocks) if (o.state === 'fly') left += o.mass * PLANET.matter;
  return { v: 1, sky: world.sky, seed: world._seed, name: world.name, t: Math.round(world.t), wonder: world.wonder, growth: n3(clamp((world._mass + left) / FULL)), flicks: world.flicks, bestLaps: world.bestLaps, bestChain: world.bestChain, smooshes: world.smooshes, wishes: world.wishesGranted, wishN: world._wishes, stars: world._starsUsed, again: world._again, first: world._first ? 1 : 0, six: world._sixLaps ? 1 : 0, tint: world.planet.tint, ...(world.twist ? { twist: world.twist.id } : {}), ...packPlay(world),
    spin: n3(p.spin), swirl: n2(p.swirl), fed: ELEMENTS.map((e) => n2(world._fed[e])), ground: pack16(p.ground, 256), vol: pack16(water, 1024), soak: n2(extra), green: pack8(p.green), snow: pack8(p.snow), heat: pack8(p.heat), hard: pack8(p._hard),
    props: world.props.filter((q) => !q._die && q.sprite !== 'cabin_lit' && q.sprite !== 'volcano_glow').map((q) => [q.sprite, n3(q.a), n2(q.size), q.flip ? 1 : 0, q.layer]), critters: world.critters.map((c) => (c.coat ? [c.type, n3(c.a), c.coat] : [c.type, n3(c.a)])), clouds: world.clouds.filter((c) => !c._fade).map((c) => [n2(c.a), n2(c._size), n2(c.wet), c._storm ? 1 : 0]),
    moons: world.moons.map((m) => [n2(m.a), n2(m.dist), n2(m.r), m.kind, n3(m.seed), m.rabbit ? 1 : 0]), volcanoes: world.volcanoes.map((v) => [n3(v.a), n2(v.power)]), residents: [...world.residents], compounds: [...world.compounds], hand: [world.hand.kind, world.hand.next], bag: world._bag.slice(-8) };
}
/** A light, plain-array version of a save, for drawing thumbnails. */
export function thumb(s) {
  s = full(s); const g = new Float32Array(N), v = new Float64Array(N), gr = new Float32Array(N), sn = new Float32Array(N), P = 128; open16(s.ground, 256, g); open16(s.vol, 1024, v); open8(s.green, gr); open8(s.snow, sn); let sum = 0; for (const f of s.fed) sum += f;
  const ds = (a) => Array.from({ length: P }, (_, i) => a[i * 4]), water = Array.from({ length: P }, (_, i) => Math.sqrt(g[i * 4] ** 2 + 2 * v[i * 4] / DA) - g[i * 4]);
  return { pic: s.pic, name: s.name, tint: s.tint || 0, twist: twistBy(s.twist)?.name || null, goals: (s.goals || []).filter((g) => g[2]).map((g) => g[0]), sky: s.sky, wonder: s.wonder, bestLaps: s.bestLaps, residents: s.residents, compounds: s.compounds, spin: s.spin, ground: ds(g), water, green: ds(gr), snow: ds(sn), pigment: Object.fromEntries(ELEMENTS.map((e, i) => [e, s.fed[i] / sum])), props: s.props.map(([sprite, a, size]) => ({ sprite, a, size })) };
}
export function deserialize(world, s) {
  if (!s || s.v !== 1) return world; s = full(s); const p = world.planet;
  Object.assign(world, { name: s.name || '', t: s.t || 0, wonder: s.wonder | 0, growth: s.growth, flicks: s.flicks | 0, bestLaps: s.bestLaps | 0, bestChain: s.bestChain | 0, smooshes: s.smooshes | 0, wishesGranted: s.wishes | 0, _wishes: s.wishN | 0, _again: s.again | 0, _first: !!s.first, _sixLaps: !!s.six, _starsUsed: s.stars | 0, _mass: s.growth * FULL, _opened: true });
  world.stage = 0; while (world.stage < 4 && world.growth >= STAGES[world.stage + 1]) world.stage++;
  p.tint = TINTS[s.tint] ? s.tint : 0; p.spin = s.spin; p.swirl = s.swirl; let sum = 0; ELEMENTS.forEach((e, i) => { world._fed[e] = s.fed[i]; sum += s.fed[i]; }); for (const e of ELEMENTS) p.pigment[e] = world._fed[e] / sum;
  open16(s.ground, 256, p.ground); open16(s.vol, 1024, p._vol); p._soak = s.soak || 0; open8(s.green, p.green); open8(s.snow, p.snow); open8(s.heat, p.heat); open8(s.hard, p._hard); p.R = meanR(p); depthFromVol(p);
  world.props.length = world.critters.length = world.clouds.length = world.moons.length = 0; const grown = (q, z) => { if (!q) return; q.size = z; q._s0 = z / propSize(p.R); q.grow = 1; q._gv = 0; q._delay = 0; q._said = true; };
  for (const [sp, a, z, fl, l] of s.props) { const q = sprout(world, sp, a, 1, 0, 2); if (!q) continue; grown(q, z); q.flip = !!fl; q.layer = l; if (sp === 'cabin') { const c = sprout(world, 'cabin_lit', a, 1, 0, true); if (c) { grown(c, z); c.flip = q.flip; c.layer = l; c.sink = q.sink; c._ph = q._ph; } } }
  for (const [a, pw] of s.volcanoes) { const v = { a, t: 60, next: 8 + world._rnd() * 14, power: pw, glow: 0.5, _rise: 0 }; world.volcanoes.push(v); const g = sprout(world, 'volcano_glow', a, 1, 0, true); if (g) { grown(g, g.size); g._vol = v; g.layer = 0; } }
  for (const [t, a, coat] of s.critters) { const c = addCritter(world, t, a); c.coat = coat >= 1 && coat <= 4 ? coat | 0 : 0; c.scale = c._big; } for (const [a, z, w, st] of s.clouds) { const c = addCloud(world, a, z, w); c.size = z; c.puff = 1; c.alt = c._alt; c._storm = !!st; }
  for (const [a, d, r, k, sd, rb] of s.moons) world.moons.push({ a, dist: d, r, kind: k, seed: sd, rabbit: !!rb, _w: 0.3, _age: 9, _puff: 0 });
  world.residents = new Set(s.residents); world.compounds = new Set(s.compounds); if (s.hand && KINDS.includes(s.hand[0])) { world.hand.kind = s.hand[0]; world.hand.next = s.hand[1]; } world._bag = s.bag || []; applyView(world, viewFor(p.R)); survey(world); openPlay(world, s); return world;
}
export { moveIn, addMoon, addCloud, addVolcano, setMood };
