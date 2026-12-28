// Things that grow and drift: props, clouds, volcanoes, moons.
import { TAU, N, SUN, TREES, clamp, wrap, smooth, lerp } from '../config.js';
import { col, DA, dent, paint, pour, knock, carve } from './terrain.js';
import { sizeT } from './flight.js';

const TREE = new Set(TREES);
const GAP = { tree_round: 8, tree_pine: 7, tree_tall: 8, tree_maple: 8, tree_palm: 8, tree_snow: 8, world_tree: 20, bush: 7, grass: 3.5, reed: 3.5, flower_a: 3.5, flower_b: 3.5, flower_c: 3.5, mushroom: 4.5, coral_a: 6, coral_b: 6, kelp: 4.5, crystal_a: 7, crystal_b: 6, pebble: 5, cactus: 8, cabin: 17, lighthouse: 14 };
const LAND = new Set(['geode', 'meadow', 'maple', 'snow', 'star']);
const SEA = new Set(['coral_a', 'coral_b', 'kelp']);
const WET_OK = { reed: 2.2, lighthouse: 3, volcano_glow: 99 };
const SOFT = { grass: 2.2, reed: 2, flower_a: 1.9, flower_b: 1.9, flower_c: 1.9, kelp: 2.2, tree_tall: 1.15, tree_palm: 1.3, world_tree: 0.6, crystal_a: 0.12, crystal_b: 0.12, pebble: 0.15, cabin: 0.3, cabin_lit: 0.3, lighthouse: 0.3, cactus: 0.5, coral_a: 0.4, coral_b: 0.4, volcano_glow: 0 };
const SINK = { world_tree: 3, cabin: 1.4, cabin_lit: 1.4, lighthouse: 2, crystal_a: 1.8, crystal_b: 1.5, pebble: 1 };
const MAXP = 150;
const HOUSE = new Set(['cabin', 'lighthouse']), FLOWERS = ['flower_a', 'flower_b', 'flower_c'];
const BIG = { world_tree: 0.82, lighthouse: 0.86, tree_tall: 0.88, tree_palm: 0.94, volcano_glow: 0.8, grass: 0.92 };
const grown = (R) => lerp(0.98, 1.5, sizeT(R)); // props are drawn bigger as the world grows, and keep up with it
export const isTree = (s) => TREE.has(s);
export const night = (world, localA) => smooth(0.05, -0.45, Math.cos(localA + world.planet.spin - SUN));

export function sprout(world, sprite, a, size = 1, delay = 0, force = false) {
  a = wrap(a); const p = world.planet, R = p.R, g = GAP[sprite] || 5, tr = TREE.has(sprite);
  const rnd = world._rnd, home = HOUSE.has(sprite), layer = home || sprite === 'world_tree' ? 0 : tr ? (size > 1.12 || rnd() < 0.55 ? 0 : 1) : rnd() < 0.68 ? 1 : 0;
  // two planes: neighbours keep their distance within a plane and overlap freely across planes, which reads as depth
  if (force !== 2) for (const q of world.props) { if (q.sprite === 'cabin_lit' || q.sprite === 'volcano_glow') continue; const d = Math.abs(wrap(q.a - a)) * R; if (d > 60) continue; const h = GAP[q.sprite] || 5, qt = TREE.has(q.sprite), qh = HOUSE.has(q.sprite), flat = q.layer === layer;
    const k = home && qh ? 0.46 : home || qh ? (tr || qt ? 0.36 : flat ? 0.3 : 0) : tr && qt ? (flat ? 0.42 : 0.2) : tr || qt ? (flat ? 0.2 : 0) : flat ? 0.42 : 0.14; if (d < (g + h) * k * grown(R) * (force ? 0.5 : 1)) return null; }
  if (world.props.length >= MAXP) { // the garden is full: a small old thing makes room for a grander one
    if (!tr && !home && !force) return null; const k = world.props.findIndex((q) => (q.sprite === 'grass' || q.sprite === 'pebble' || q.sprite === 'reed') && !q._die); if (k < 0) return null; world.props[k]._die = true; }
  const i = col(a), wet = p.water[i], ok = SEA.has(sprite) ? wet > 1.8 : wet < (WET_OK[sprite] ?? 0.5); if (!ok && !force) return null;
  const s0 = size * (0.88 + rnd() * 0.24) * (BIG[sprite] || 1), s = s0 * grown(R);
  const q = { id: world._id++, sprite, a, size: s, grow: 0, lean: 0, flip: rnd() < 0.5, sink: (SINK[sprite] ?? 0.8) * s, layer, glow: 0, _s0: s0, _gv: 0, _lv: 0, _delay: delay, _ph: rnd() * TAU, _soft: SOFT[sprite] ?? 1, _die: false, _said: false };
  world.props.push(q); return q;
}

export function scatter(world, list, a, arc, n, delay = 0.25, size = 1) {
  // nearest first: plants come up in a wave that travels outward from a
  let made = 0; for (let k = 0; k < n * 3 && made < n; k++) { const o = (world._rnd() + world._rnd() - 1) * arc, s = list[(world._rnd() * list.length) | 0]; if (sprout(world, s, a + o / world.planet.R, TREE.has(s) ? size * treeSize(world) : size, delay + Math.abs(o) / WAVE + world._rnd() * 0.06)) made++; }
  return made;
}

const WAVE = 88; // units per second along the ground
const treeSize = (world) => { const r = world._rnd(); return r < 0.2 + 0.16 * world.growth ? 1.24 + world._rnd() * 0.36 : r < 0.56 ? 0.7 + world._rnd() * 0.16 : 0.92 + world._rnd() * 0.24; };
/** A bump that runs both ways round the planet and makes every plant it passes jump. */
export function wave(world, a, amp, reach = 70, speed = WAVE) { if (world._waves.length < 8) world._waves.push({ a, r: 0, amp, reach, speed }); }
function stepWaves(world, dt) {
  const R = world.planet.R, L = world._waves; for (let k = L.length - 1; k >= 0; k--) { const w = L[k], r1 = w.r + w.speed * dt, f = w.amp * (1 - 0.6 * w.r / w.reach);
    for (const q of world.props) { const o = wrap(q.a - w.a) * R, d = Math.abs(o); if (d >= w.r && d < r1 && q._delay <= 0) { q._gv += f; q._lv += Math.sign(o) * f * 0.35 * Math.max(0.2, Math.min(1.2, q._soft)); } }
    w.r = r1; if (r1 > w.reach || r1 > Math.PI * R) L.splice(k, 1); }
}
export const propSize = grown;
export function stepProps(world, dt) {
  const p = world.planet, R = p.R, up = grown(R), wind = Math.sin(world.t * 0.7) * 0.5 + Math.sin(world.t * 1.9 + 1) * 0.25, props = world.props; stepWaves(world, dt);
  for (let k = props.length - 1; k >= 0; k--) {
    const q = props[k]; if (q._delay > 0) { q._delay -= dt; continue; }
    if (!q._said) { q._said = true; if (q.sprite !== 'cabin_lit' && q.sprite !== 'volcano_glow') { q._gv = 5.5; const w = q.a + p.spin, r = p.ground[col(q.a)]; world._emit('sprout', { x: Math.cos(w) * r, y: Math.sin(w) * r, sprite: q.sprite }); } }
    const want = q._s0 * up; q.size += (want - q.size) * Math.min(1, dt * 0.6); q.sink = ((SINK[q.sprite] ?? 0.8) + (q.layer ? 1.1 : 0)) * q.size; const i = col(q.a), l = (i + N - 3) % N, r = (i + 3) % N, v = p._dv[i];
    q._gv += ((q._die ? -0.05 : 1) - q.grow) * 95 * dt - q._gv * 6.4 * dt - v * 0.075 * dt * 2; q.grow = clamp(q.grow + q._gv * dt, 0, 1.6);
    const slope = (p.disp[r] - p.disp[l]) / (6 * DA * R), big = q.sprite === 'world_tree' ? 40 : 75;
    const tgt = q._soft * (0.045 * Math.sin(world.t * 1.6 + q._ph) + 0.05 * wind) - slope * 0.5;
    q._lv += ((tgt - q.lean) * big - 4.6 * q._lv) * dt - (p._dv[r] - p._dv[l]) / (6 * DA * R) * 3.2 * dt * q._soft; q.lean = clamp(q.lean + q._lv * dt, -0.9, 0.9);
    if (q.sprite === 'cabin' || q.sprite === 'cabin_lit' || q.sprite === 'lighthouse') q.glow = night(world, q.a);
    else if (q.sprite === 'volcano_glow') q.glow = q._vol ? q._vol.glow : 0.4;
    const wet = p.water[i];
    if (SEA.has(q.sprite) ? wet < 0.8 : wet > (WET_OK[q.sprite] ?? 1.6)) { q._bad = (q._bad || 0) + dt; if (q._bad > 2.5) q._die = true; } else q._bad = 0;
    if (TREE.has(q.sprite) || q.sprite === 'bush') { if (p.heat[i] > 0.85) q._die = true; }
    if (q._die && q.grow < 0.03) props.splice(k, 1);
  }
}

/** Slow gardening: land and sea fill themselves in, clustering into groves, a village and reefs. */
export function garden(world, at) {
  const p = world.planet, rnd = world._rnd, m = world._m, R = p.R; let a = at ?? rnd() * TAU;
  if (at === undefined && rnd() < 0.35 && m.treeA !== null) a = m.treeA + (rnd() + rnd() - 1) * 26 / R; // groves grow at their edges
  else if (at === undefined) { let best = -1; for (let k = 0; k < 5; k++) { const b = rnd() * TAU, j = col(b); if (p.water[j] > 0.1 || p.green[j] + p.snow[j] < 0.45) continue; let d = 99; for (const q of world.props) d = Math.min(d, Math.abs(wrap(q.a - b)) * R); if (d > best) { best = d; a = b; } } if (best < 4 && rnd() < 0.5) a = rnd() * TAU; } // bare land first
  const i = col(a), g = p.green[i], wet = p.water[i], sn = p.snow[i], h = p.heat[i], near = m.shoreD(i) * DA * R, land = m.greenDeg / 360 * TAU * R, sea = m.waterDeg / 360 * TAU * R, up = grown(R);
  if (wet > 2) { if (m.sea * 8 * up > sea || world.growth < 0.12) return null; return sprout(world, rnd() < 0.55 ? 'kelp' : m.reefs > 0 || world.growth > 0.5 ? (rnd() < 0.5 ? 'coral_a' : 'coral_b') : 'kelp', a, 0.8 + rnd() * 0.45); }
  if (wet > 0.1) return near < 7 && rnd() < 0.35 ? sprout(world, 'reed', a, 0.8 + rnd() * 0.5) : null;
  const homes = world.growth < 0.3 ? 0 : world.growth < 0.48 ? 1 : world.growth < 0.66 ? 2 : world.growth < 0.84 ? 3 : 4;
  if (m.cabins < homes && rnd() < 0.3) { const c = cabin(world, m.cabins ? m.villageA + (rnd() - 0.5) * 120 / R : a, 0.8 + rnd() * 0.28); if (c) return c; }
  if (near < 6 && rnd() < 0.1) return sprout(world, 'reed', a);
  if (sn > 0.45) return m.trees * 5.5 * up < land + 40 ? sprout(world, 'tree_snow', a, treeSize(world)) : null;
  if (g > 0.45) {
    const r = rnd(); if (m.trees * 4.4 * up < land && r < 0.56) { let kind = near < 10 && rnd() < 0.6 ? 'tree_palm' : p.ground[i] > R * 1.025 ? 'tree_pine' : null, bd = 26; if (!kind) for (const q of world.props) if (TREE.has(q.sprite) && q.sprite !== 'world_tree' && q.sprite !== 'tree_snow') { const d = Math.abs(wrap(q.a - a)) * R; if (d < bd && rnd() < 0.75) { bd = d; kind = q.sprite; } }
      return sprout(world, kind || (rnd() < 0.36 ? 'tree_tall' : rnd() < 0.4 ? 'tree_pine' : 'tree_round'), a, treeSize(world)); }
    return r < 0.64 ? sprout(world, 'bush', a, 0.75 + rnd() * 0.5) : r < 0.82 ? sprout(world, FLOWERS[(Math.floor(a * 3) + (rnd() < 0.25 ? 1 : 0) + 30) % 3], a, 0.85 + rnd() * 0.4) : r < 0.88 || p._rain[i] > 0.1 ? sprout(world, 'mushroom', a, 0.8 + rnd() * 0.5) : sprout(world, 'grass', a);
  }
  if (g < 0.15 && rnd() < 0.2) return sprout(world, h > 0.25 && rnd() < 0.5 ? 'cactus' : 'pebble', a, 0.9);
  return null;
}
export function cabin(world, a, size = 1) { const c = sprout(world, 'cabin', a, size); if (!c) return null; const l = sprout(world, 'cabin_lit', a, 1, 0, true); if (l) { l._gv = 0; l._s0 = c._s0; l.size = c.size; l.flip = c.flip; l.layer = c.layer; l.sink = c.sink; l._ph = c._ph; } return c; }

/* ---------- clouds ---------- */
export function addCloud(world, a /*world angle*/, size, wet, dark = 0) {
  const cs = world.clouds; if (cs.length >= 7) { const c = cs.reduce((m, q) => (Math.abs(wrap(q.a - a)) < Math.abs(wrap(m.a - a)) ? q : m)); c.wet += wet; c._full = Math.max(c._full, c.wet); c._size = Math.min(1.7, c._size + size * 0.25); c._pv += 3; c._go = Math.min(c._go, 1.5); return c; }
  const c = { id: world._id++, a: wrap(a), alt: 10, size, rain: 0, puff: 0.1, dark, seed: world._rnd(), wet, _full: Math.max(1, wet), _size: size, _pv: 5, _alt: 26 + world._rnd() * 13, _v: (world._rnd() < 0.5 ? -1 : 1) * (0.03 + world._rnd() * 0.05), _go: 1.2 + world._rnd() * 2, _th: 5, _age: 0 };
  cs.push(c); return c;
}
export function stepClouds(world, dt) {
  const p = world.planet, cs = world.clouds;
  for (let k = cs.length - 1; k >= 0; k--) {
    const c = cs[k]; c._age += dt; c.a = wrap(c.a + c._v * dt); c.alt += (c._alt * lerp(0.75, 1.1, sizeT(p.R)) - c.alt) * Math.min(1, dt * 1.6);
    const l = wrap(c.a - p.spin), i = col(l);
    c._pv += ((1 + 0.03 * Math.sin(world.t * 1.3 + c.seed * 9)) - c.puff) * 70 * dt - 6 * c._pv * dt; c.puff = Math.max(0.02, c.puff + c._pv * dt); c.size += (c._size - c.size) * Math.min(1, dt * 2);
    c._go -= dt; const raining = c._raining;
    if (!raining && c._go < 0 && c.wet > 4) c._raining = true;
    if (raining && c.wet < 0.5) { c._raining = false; c._fed = false; c._go = 9 + world._rnd() * 8; if (c._raining === false && c._soul !== true && cs.length > 4) c._fade = true; }
    c.rain += ((c._raining ? 1 : 0) - c.rain) * Math.min(1, dt * 1.6); c.dark += ((c._raining ? (c._storm ? 1 : 0.55) : 0.05) - c.dark) * Math.min(1, dt);
    if (c.rain > 0.2) {
      const d = Math.min(c.wet, c._full * dt / 9); c.wet -= d; const s = 9 * c.size / p.R;
      const o = (world._rnd() + world._rnd() - 1) * s * 1.3; p._vol[col(l + o)] += d;
      for (let j = -6; j <= 6; j++) { const x = (i + Math.round(j * s / 6 / DA) + N) % N; p._rain[x] = Math.min(1, p._rain[x] + dt * 0.8); p.heat[x] = Math.max(0, p.heat[x] - dt * 0.05); }
      world._rained = world.t; c._grow = (c._grow ?? 0.2) - dt; if (c._grow < 0) { c._grow = 0.42; if (!c._fed) { c._fed = true; wave(world, l, 1.6, 40); } if (p.water[i] < 0.5) paint(world, 'green', l, 12, 0.35, 0.8); garden(world, l + (world._rnd() - 0.5) * 34 / p.R); }

      if (c._storm) { c._th -= dt; if (c._th < 0) { c._th = 4 + world._rnd() * 6; const r = p.R + c.alt; world._emit('thunder', { x: Math.cos(c.a) * r, y: Math.sin(c.a) * r }); c._pv += 2.5; } }
    } else if (!c._raining && c.wet < c._full * 0.9 && p.water[i] > 2.5) { // drinks from the sea as it passes
      const d = Math.min(p._vol[i] * 0.1, c._full * dt / 14); p._vol[i] -= d; c.wet += d; }
    if (c._fade) { c._size = 0.05; if (c.size < 0.12) { p._soak += c.wet; cs.splice(k, 1); } }
  }
  // clouds give each other room
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) { const d = wrap(cs[j].a - cs[i].a), n = 0.42; if (Math.abs(d) < n) { const f = (d < 0 ? -1 : 1) * (n - Math.abs(d)) * dt * 0.35; cs[i].a = wrap(cs[i].a - f); cs[j].a = wrap(cs[j].a + f); } }
}

/* ---------- volcanoes ---------- */
export function addVolcano(world, a, tier) {
  const p = world.planet, near = world.volcanoes.find((v) => Math.abs(wrap(v.a - a)) * p.R < 24);
  if (near) { near.next = 0.8; near.power += 0.3; return near; }
  const v = { a: wrap(a), t: 0, next: 2.4, power: tier >= 4 ? 1.3 : 1, glow: 0, _rise: 1.2 };
  world.volcanoes.push(v); for (const q of world.props) if (Math.abs(wrap(q.a - a)) * p.R < 13) q._die = true;
  const g = sprout(world, 'volcano_glow', a, 1, 0.9, true); if (g) { g._vol = v; g.layer = 0; g.flip = false; } return v;
}
export function stepVolcanoes(world, dt) {
  const p = world.planet;
  for (const v of world.volcanoes) {
    v.t += dt; const i = col(v.a), h = p.ground[i];
    if (v._rise > 0) { v._rise -= dt; // raise a proper cone and set it firm
      const s = (4 + p.R * 0.06) / p.R, span = Math.ceil(2.6 * s / DA); for (let k = -span; k <= span; k++) { const j = (i + k + N) % N, d = Math.abs(k * DA / s); p._hard[j] = Math.max(p._hard[j], clamp(1.5 - d * 0.6)); p.ground[j] += dt / 1.2 * v.power * p.R / 92 * (15 * Math.max(0, 1 - d / 2.3) - 6 * Math.exp(-((d / 0.42) ** 2))); p._mob[j] *= 0.9; } }
    p.heat[i] = Math.max(p.heat[i], 0.9); v.glow += (0.55 + 0.12 * Math.sin(world.t * 2.1) - v.glow) * Math.min(1, dt * 1.2);
    v.next -= dt; if (v.next < 0 && v._rise <= 0) {
      v.next = 16 + world._rnd() * 16; v.glow = 1.3; const w = v.a + p.spin; dent(p, v.a, 2.6 * v.power); paint(world, 'heat', v.a, 13, 0.7, 0.8);
      world._emit('eruption', { x: Math.cos(w) * h, y: Math.sin(w) * h }); addCloud(world, w, 0.7, 0, 0.5); world._mood('ooh', 1.4);
    }
  }
}

/* ---------- moons ---------- */
export function addMoon(world, x, y, kind, r) {
  const m = { a: Math.atan2(y, x), dist: Math.hypot(x, y), r, kind, seed: world._rnd(), rabbit: false, _w: 0.32, _age: 0, _puff: 0 };
  if (world.moons.length >= 3) { const o = world.moons[(world._rnd() * 3) | 0]; o.r = Math.min(15, o.r + 1); return o; }
  world.moons.push(m); return m;
}
export function stepMoons(world, dt) {
  const p = world.planet, L = world.moons;
  for (let i = 0; i < L.length; i++) { const m = L[i]; m._age += dt; const to = Math.min(p.R + lerp(52, 84, sizeT(p.R)) + (i % 2) * 6, world.bounds.hw - m.r - 9); m.dist += (to - m.dist) * Math.min(1, dt * 0.7);
    let w = 0.27; for (let j = 0; j < L.length; j++) if (j !== i) { const d = wrap(m.a - L[j].a); if (Math.abs(d) < TAU / L.length * 0.85) w += Math.sign(d || 1) * 0.12; } m._w += (w - m._w) * dt; m.a = wrap(m.a + m._w * dt); }
}

/* ---------- what a landing does to the place ---------- */
const ashore = (p, a, reach) => { const c = col(a); for (let k = 0; k * DA * p.R < reach; k++) for (const i of [(c + k) % N, (c - k + N) % N]) if (p.water[i] < 0.45) return wrap((i + 0.5) * DA + (i === c ? 0 : (k && i === (c + k) % N ? 1 : -1) * 7 / p.R)); return a; };
export function effects(world, o, la, wet) {
  const p = world.planet, T = o.tier, laps = o.laps, f = 1 + 0.18 * Math.min(4, laps), arc = o._rt * 1.5 + 3, wa = la + p.spin, em = (n, d) => world._emit(n, d), big = 0.7 + 0.35 * T;
  if (wet && LAND.has(o.kind)) la = ashore(p, la, 90); // things that need soil take root on the nearest shore
  wave(world, la, 1.8 + 0.8 * T, 46 + 22 * T);
  if (world._mass < 1800 && !world._opened) { world._opened = true; paint(world, 'green', la, arc * 1.1, 1, 0.9); scatter(world, ['flower_a', 'grass', 'flower_c', 'pebble'], la, arc * 1.5, 7, 0.28, 1.05); } // the very first landing always leaves a little garden
  switch (o.kind) {
    case 'clay': paint(world, 'heat', la, arc, -0.3); knockLater(world, () => dent(p, la, -(3 + 1.6 * T), 0.8), 0.24); scatter(world, p.green[col(la)] > 0.4 ? ['grass', 'flower_b', 'bush'] : ['pebble', 'grass'], la, arc * 1.5, 1 + T, 0.45); break;
    case 'ice': carve(p, la, arc, (0.8 + 0.6 * T) * p.R / 60); paint(world, 'heat', la, arc * 1.4, -0.8); rush(world, la, T); if (p.ground[col(la)] > p.R * 1.03 && !wet || world._sky.cold) paint(world, 'snow', la, arc * 1.1, 0.8, 1.2); break;
    case 'ember':
      if (wet) { em('steam', { x: o.x, y: o.y }); addCloud(world, wa, 0.75 + 0.15 * T, drink(p, la, 60 * T)); paint(world, 'heat', la, arc * 1.6, 0.8, 1.2); }
      else if (T >= 3) { addVolcano(world, la, T); paint(world, 'heat', la, 16, 1); }
      else { paint(world, 'heat', la, arc * 1.3, 0.9 * f); paint(world, 'snow', la, arc * 1.6, -1); paint(world, 'green', la, arc * 0.7, -0.5); em('steam', { x: o.x, y: o.y }); } break;
    case 'seed': {
      const g = arc * (1.8 + 0.25 * T) * f; paint(world, 'green', la, g, 1, 1.3); paint(world, 'heat', la, arc, -0.5);
      if (T >= 3 && !wet) sprout(world, 'world_tree', la, T >= 4 ? 1.25 : 1, 0.35, true);
      const cold = p.snow[col(la)] > 0.4; scatter(world, wet ? ['reed', 'kelp', 'tree_palm'] : cold ? ['tree_snow', 'tree_pine'] : ['tree_round', 'tree_pine', 'tree_tall', 'tree_round'], la, g * 0.95, 4 + 2 * T + Math.min(3, laps), 0.22, big > 1.4 ? 1.15 : 1);
      scatter(world, wet ? ['reed', 'grass'] : ['grass', 'bush', 'bush', ...FLOWERS], la, g * 1.1, 7 + 2 * T, 0.28); break; }
    case 'cloud': addCloud(world, wa - 0.15, 0.85 + 0.17 * T, o._cloudWater || 0, 0.4)._storm = T >= 2; if (T >= 2) addCloud(world, wa + 0.3, 0.8, 0); paint(world, 'green', la, arc * 1.5, 0.35, 2); break;
    case 'geode': scatter(world, ['crystal_a', 'crystal_b'], la, arc * 1.2, 4 + 2 * T, 0.2, big); paint(world, 'heat', la, arc, 0.25); break;
    case 'meadow': paint(world, 'green', la, arc * 2.2 * f, 1, 1.2); scatter(world, ['flower_a', 'flower_b', 'flower_c'], la, arc * 2.2, 12 + 3 * T, 0.18, 1.15); scatter(world, ['mushroom', 'bush', 'grass', 'tree_round'], la, arc * 2, 6, 0.3); break;
    case 'reef': carve(p, la, arc, (1.4 + 0.5 * T) * p.R / 60); knockLater(world, () => scatter(world, ['coral_a', 'coral_b', 'kelp', 'coral_a'], deepest(p, la, arc * 2), arc * 2, 8 + 3 * T, 0, 1), 0.6); break;
    case 'maple': paint(world, 'green', la, arc * 1.6 * f, 1, 1.2); sprout(world, 'tree_maple', la - 6 / p.R, 1, 0.2, true); sprout(world, 'tree_maple', la + 7 / p.R, 1, 0.3, true); scatter(world, ['tree_maple'], la, arc * 2, 4 + 2 * T + Math.min(3, laps), 0.24); scatter(world, ['mushroom', 'bush', 'bush', 'grass'], la, arc * 2, 6, 0.3); break;
    case 'snow': { const s = arc * 0.8 / p.R; for (let i = 0; i < N; i++) { const d = Math.abs(wrap(i * DA - la)) / s; if (d < 2) p._hard[i] = Math.max(p._hard[i], 0.75 * (1 - d / 2)); } carve(p, la, arc * 0.7, -p.R * (0.035 + 0.012 * T)); } paint(world, 'snow', la, arc * 1.9 * f, 1, 1.1); paint(world, 'heat', la, arc * 2, -1); scatter(world, ['tree_snow'], la, arc * 1.9, 5 + 2 * T, 0.28); break;
    case 'star': paint(world, 'green', la, arc * 1.8, 0.9, 1.2); scatter(world, ['flower_c', 'flower_a', 'crystal_b', 'mushroom', 'flower_b', 'tree_round'], la, arc * 2, 9 + 3 * T, 0.18, 1.1); break;
  }
}
// poured water runs away both ways round the planet, splashing as it goes
function rush(world, la, T) {
  const p = world.planet; for (const t of [0.12, 0.26, 0.4]) knockLater(world, () => knock(p, la, 150 + 60 * T, 13 + 5 * T), t);
  for (let k = 1; k <= 3; k++) knockLater(world, () => { for (const s of [-1, 1]) { const i = col(la + s * (10 + 20 * k) / p.R); if (p.water[i] > 0.7) { const a = (i + 0.5) * DA + p.spin, r = p.ground[i] + p.water[i]; world._emit('splash', { x: Math.cos(a) * r, y: Math.sin(a) * r, size: 0.75 - 0.15 * k }); } } }, 0.12 + 0.2 * k);
}
function drink(p, a, want) { let got = 0; const c = col(a); for (let k = -20; k <= 20; k++) { const i = (c + k + N) % N, d = Math.min(p._vol[i] * 0.35, want / 41); p._vol[i] -= d; got += d; } return got; }
function deepest(p, a, arc) { const c = col(a), s = Math.ceil(arc / p.R / DA); let b = c, m = -1; for (let k = -s; k <= s; k += 2) { const i = (c + k + N * 4) % N; if (p.water[i] > m) { m = p.water[i]; b = i; } } return b * DA; }
export function knockLater(world, fn, t) { world._later.push({ t, fn }); }
export { knock, dent, pour };
