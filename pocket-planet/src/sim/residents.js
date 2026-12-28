// Who lives here: what the place offers, who moves in, and what they get up to.
import { N, TAU, TREES, clamp, wrap, smooth } from '../config.js';
import { col, DA } from './terrain.js';
import { night, sprout, cabin, isTree } from './life.js';

/* ---------- reading the place ---------- */
const run = (test) => { // longest arc where test(i) holds: {deg, mid (rad)}
  let best = 0, bs = 0, cur = 0, st = 0; for (let k = 0; k < 2 * N; k++) { if (test(k % N)) { if (!cur) st = k; cur++; if (cur > best && cur <= N) { best = cur; bs = st; } } else cur = 0; }
  return { deg: best / N * 360, mid: ((bs + best / 2) % N) * DA };
};
const shoreDist = new Float32Array(N);
export function survey(world) {
  const p = world.planet, w = p.water, m = world._m || (world._m = { shoreD: (i) => shoreDist[i] });
  let d = 1e4; const wet = (i) => w[i] > 0.9;
  for (let k = 0; k < 2 * N; k++) { const i = k % N, j = (i + 1) % N; d = wet(i) !== wet(j) ? 0 : d + 1; if (k < N) shoreDist[i] = d; else shoreDist[i] = Math.min(shoreDist[i], d); }
  d = 1e4; for (let k = 2 * N - 1; k >= 0; k--) { const i = k % N, j = (i + 1) % N; d = wet(i) !== wet(j) ? 0 : d + 1; if (d < shoreDist[i]) shoreDist[i] = d; }
  m.green = run((i) => w[i] < 0.5 && p.green[i] > 0.4); m.water = run(wet); let g = 0, wt = 0, shores = 0; for (let i = 0; i < N; i++) { if (p.green[i] > 0.45 && w[i] < 0.5) g++; if (wet(i)) wt++; if (wet(i) !== wet((i + 1) % N)) shores++; }
  m.greenDeg = g / N * 360; m.waterDeg = wt / N * 360; m.shores = shores;
  m.trees = m.maples = m.tall = m.coral = m.mush = m.cabins = m.sea = m.reefs = 0; m.villageA = m.mapleA = m.tallA = m.coralA = m.mushA = m.cabinA = m.treeA = m.nightTree = m.bushA = m.pineA = null; let nt = 0; m.bushes = m.pines = m.kelp = m.cactus = 0; m.snow = run((i) => p.snow[i] > 0.4 && w[i] < 1); m.hot = run((i) => p.heat[i] > 0.4 && w[i] < 1);
  for (const q of world.props) { if (q.grow < 0.5 || q._die) continue; const s = q.sprite;
    if (isTree(s)) { m.trees++; if (world._rnd() < 1 / m.trees) m.treeA = q.a; if (night(world, q.a) > 0.6) { nt++; if (world._rnd() < 1 / nt) m.nightTree = q.a; } if (s === 'tree_pine' || s === 'tree_snow') { m.pines++; m.pineA = q.a; } if (s === 'tree_maple') { m.maples++; m.mapleA = q.a; } if (s === 'tree_tall' || s === 'world_tree' || s === 'tree_palm') { m.tall += s === 'world_tree' ? 3 : 1; if (s !== 'tree_palm' || m.tallA === null) m.tallA = q.a; } }
    else if (s[0] === 'c' && s[1] === 'o') { m.coral++; m.coralA = q.a; m.sea++; } else if (s === 'kelp' || s === 'reed') { m.kelp++; if (s === 'kelp') m.sea++; } else if (s === 'bush' || s === 'flower_a' || s === 'flower_b' || s === 'flower_c') { m.bushes += s === 'bush' ? 1 : 0.5; if (s === 'bush' || m.bushA === null) m.bushA = q.a; } else if (s === 'cactus') m.cactus++; else if (s === 'mushroom') { m.mush++; m.mushA = q.a; } else if (s === 'cabin') { m.cabins++; if (m.villageA === null) m.villageA = q.a; m.cabinA = q.a; } }
  m.reefs = m.coral; return m;
}
const find = (world, test) => { const s = (world._rnd() * N) | 0; for (let k = 0; k < N; k += 3) { const i = (s + k) % N; if (test(i)) return (i + 0.5) * DA; } return null; };

// growth gate, and where they turn up (null = not yet)
const ARRIVE = {
  sheep: [0, (w, m, k) => (m.green.deg >= 25 * k ? m.green.mid : null)],
  fish: [0, (w, m, k) => (m.water.deg >= 20 * k ? m.water.mid : null)],
  crab: [0.16, (w, m) => { const p = w.planet; return m.shores ? find(w, (i) => m.shoreD(i) < 5 && p.water[i] < 0.6 && p.green[i] < 0.55 && p.snow[i] < 0.3) : null; }],
  bird: [0.1, (w, m, k) => (m.trees >= 6 * k ? m.treeA : null)],
  gnome: [0.1, (w, m, k) => (m.mush >= 1 && (k < 1 || w.t - w._rained < 25) ? m.mushA : k < 0.3 ? m.bushA : null)],
  boat: [0.24, (w, m, k) => (m.water.deg >= 54 * Math.max(k, 0.55) ? m.water.mid : null)],
  whale: [0.55, (w, m, k) => (m.water.deg >= 80 * k ? m.water.mid : null)],
  penguin: [0.28, (w, m) => { const p = w.planet; return m.shores ? find(w, (i) => p.snow[i] > 0.4 && p.water[i] < 0.6 && m.shoreD(i) * DA * p.R < 26) : null; }],
  fox: [0.12, (w, m, k) => (m.maples >= (k < 0.8 ? 1 : 2) ? m.mapleA : null)],
  capybara: [0.36, (w, m) => { const p = w.planet; return m.shores ? find(w, (i) => p.heat[i] > 0.32 && p.water[i] < 2 && m.shoreD(i) * DA * p.R < 16) : null; }],
  turtle: [0.1, (w, m) => (m.coral >= (w.compounds.has('reef') ? 3 : 8) ? m.coralA : null)],
  giraffe: [0.44, (w, m) => (m.tall >= 4 ? m.tallA : null)],
  dragon: [0, (w) => { const v = w.volcanoes.find((q) => q.t > 5); return v ? v.a : null; }],
  fireflies: [0.5, (w, m, k) => (m.trees >= 12 * k ? m.nightTree : null)],
  lighthouse: [0.5, (w, m) => { const p = w.planet; return m.water.deg >= 45 ? find(w, (i) => m.shoreD(i) * DA * p.R < 7 && p.water[i] < 0.4 && p.heat[i] < 0.6) : null; }],
  balloon: [0.38, (w, m) => (m.cabins >= 1 && w.clouds.length >= 2 ? m.cabinA : null)],
  rabbit: [0, (w) => (w.moons.some((q) => q._age > 4) ? 0 : null)],
  ufo: [0, (w) => (w._sixLaps ? w._rnd() * TAU : null)],
  snail: [0.2, (w, m, k) => (m.greenDeg >= 60 * k ? m.green.mid : null)],
  moth: [0.4, (w, m) => (m.cabins >= 1 ? m.cabinA : null)],
  hedgehog: [0.14, (w, m, k) => (m.bushes >= 6 * k ? m.bushA : null)],
  owl: [0.3, (w, m, k) => (m.trees >= 8 * k ? m.nightTree ?? m.treeA : null)],
  moose: [0.24, (w, m, k) => (m.pines >= 4 * k ? m.pineA : null)],
  otter: [0.18, (w, m, k) => (m.water.deg >= 34 * k && m.kelp >= 2 * k ? m.water.mid : null)],
  camel: [0.2, (w, m) => { const p = w.planet; return m.cactus || w.growth > 0.3 ? find(w, (i) => p.water[i] < 0.3 && p.green[i] < 0.45 && p.snow[i] < 0.2 && p.heat[i] > (w.growth > 0.6 ? 0.12 : 0.25)) : null; }],
  phoenix: [0.32, (w, m, k) => { const v = w.volcanoes.find((q) => q.t > 12); return v ? v.a + 0.3 : m.hot.deg >= 34 * k ? m.hot.mid : null; }],
  polarbear: [0.25, (w, m, k) => (m.snow.deg >= 44 * k ? m.snow.mid : null)],
  narwhal: [0.4, (w, m, k) => { const p = w.planet; if (m.water.deg < 40 * k) return null; const h = m.water.deg / 720 * TAU, e = [m.water.mid + h, m.water.mid - h]; return e.some((a) => { for (let j = -34; j < 35; j += 3) if (p.snow[(col(a) + j + N) % N] > 0.35) return true; return false; }) ? m.water.mid : null; }],
  cat: [0.12, (w) => (w._starsUsed >= 3 ? w._rnd() * TAU : null)],
  octopus: [0.3, (w, m, k) => (m.water.deg >= 60 * k && (m.coral >= 3 || w.compounds.has('reef')) ? m.water.mid : null)],
};
export function arrivals(world) {
  world._arrive -= 1; if (world._arrive > 0) return;
  // only this sky's guests; somebody never met before goes first, and late in the day they are easier to please
  const lag = world.flicks / 4.2 - world.residents.size, m = world._m, k = Math.min(1 - 0.5 * smooth(0.55, 0.95, world.growth), lag > 1.6 ? 0.25 : lag > 0.7 ? 0.5 : 1), gate = lag > 1.6 ? 0.3 : lag > 0.7 ? 0.6 : 1; // about one friend every four throws: early ones wait a moment, late ones are easier to please
  if (lag < -1.2 && world.residents.size > 1) return; let pick = null, pa = 0, n = 0, fresh = false;
  for (const type of world._sky.guests) { const nu = !world.seen.has(type); if (world.residents.has(type) || world.growth < ARRIVE[type][0] * gate || (fresh && !nu)) continue; const a = ARRIVE[type][1](world, m, nu ? k : 1); if (a === null || a === undefined) continue; if (nu && !fresh) { fresh = true; n = 0; } n++; if (world._rnd() < 1 / n) { pick = type; pa = a; } }
  if (pick) moveIn(world, pick, pa);
}
export function moveIn(world, type, a) {
  const p = world.planet; world.residents.add(type); world._arrive = 5 + world._rnd() * 3;
  const first = !world.seen.has(type), visits = world.visits[type] = (world.visits[type] || 0) + 1; world.seen.add(type); if (first) world._firsts.push(type);
  const c0 = type === 'rabbit' || type === 'lighthouse' ? 0 : world._coatFor?.(type, visits) | 0; // tonight's coat, the same for the whole family
  let w = a + p.spin, r = p.R + 10;
  if (type === 'rabbit') { const m = world.moons.find((q) => !q.rabbit); if (m) { m.rabbit = true; w = m.a; r = m.dist; m._puff = 1; } }
  else if (type === 'lighthouse') sprout(world, 'lighthouse', a, 1, 0, true);
  else { const n = { sheep: 3, fish: 3, bird: 3, fireflies: 7, penguin: 2, crab: 1 }[type] || 1; for (let k = 0; k < n; k++) addCritter(world, type === 'fireflies' ? 'firefly' : type, a + (k ? (world._rnd() - 0.5) * 22 / p.R : 0), k * 0.35).coat = c0; const c = world.critters[world.critters.length - n]; r = p.ground[col(a)] + p.water[col(a)] + Math.max(0, c.alt); }
  world._emit('resident', { type, x: Math.cos(w) * r, y: Math.sin(w) * r, first, visits, coat: c0 }); world._gain(40, w, r + 8, ''); world._mood('joy', 1.8);
}

/* ---------- behaviour ---------- */
const AIR = { bird: 32, balloon: 46, ufo: 50, firefly: 11, moth: 13, owl: 15, cat: 60 }, FLOAT = new Set(['boat', 'otter', 'narwhal', 'octopus']); // floaters sit on the waterline
export function addCritter(world, type, a, delay = 0) {
  const r = world._rnd, c = { id: world._id++, type, a: wrap(a), alt: AIR[type] ?? (type === 'ufo' ? 90 : 0), dir: r() < 0.5 ? -1 : 1, frame: 0, scale: 0, lean: 0, sleep: false, coat: 0, layer: ['bird', 'balloon', 'ufo', 'firefly', 'fish', 'whale', 'cat'].includes(type) || FLOAT.has(type) ? 0 : 1,
    _sv: 0, _va: 0, _v: 0, _to: 0, _act: 'idle', _t: 0.4 + r(), _ph: r() * TAU, _d: delay, _fv: 0, _own: r(), _big: 0.88 + r() * 0.2, _air: false };
  if (type === 'ufo') c.alt = 95; if (type === 'balloon') c.alt = 14; if (type === 'firefly') c.layer = 1;
  if (type === 'whale') { c.alt = -12; c._t = 3; } if (type === 'fish') { c.alt = -4; c._t = 2 + r() * 4; }
  world.critters.push(c); return c;
}
const WALK = { // speed (units/s), hop height speed, frames per second, habitat score 0..1
  sheep: { v: 5, hop: 17, fps: 6, ok: (p, i) => p.water[i] < 0.6 && p.green[i] > 0.25 },
  crab: { v: 9, hop: 10, fps: 10, ok: (p, i, m) => p.water[i] < 1.6 && m.shoreD(i) * DA * p.R < 13 },
  gnome: { v: 5, hop: 13, fps: 6, ok: (p, i) => p.water[i] < 0.5 },
  penguin: { v: 6, hop: 14, fps: 7, ok: (p, i, m) => (p.snow[i] > 0.25 && p.water[i] < 1.4) || (p.water[i] > 0.1 && m.shoreD(i) * DA * p.R < 12) },
  fox: { v: 12, hop: 20, fps: 9, ok: (p, i) => p.water[i] < 0.6 && p.heat[i] < 0.7 },
  capybara: { v: 2.6, hop: 8, fps: 4, ok: (p, i, m) => p.water[i] < 2.6 && m.shoreD(i) * DA * p.R < 18 },
  turtle: { v: 3, hop: 5, fps: 3, ok: (p, i, m) => p.water[i] < 5 && m.shoreD(i) * DA * p.R < 24 },
  giraffe: { v: 4.5, hop: 9, fps: 4, ok: (p, i) => p.water[i] < 0.8 && p.heat[i] < 0.7 },
  dragon: { v: 5, hop: 18, fps: 6, ok: (p, i) => p.water[i] < 1 },
  phoenix: { v: 6, hop: 21, fps: 8, ok: (p, i) => p.water[i] < 0.8 },
  snail: { v: 1.3, hop: 3, fps: 2, ok: (p, i) => p.water[i] < 0.5 },
  hedgehog: { v: 8, hop: 13, fps: 9, ok: (p, i) => p.water[i] < 0.5 && p.heat[i] < 0.8 },
  moose: { v: 5, hop: 10, fps: 5, ok: (p, i) => p.water[i] < 1.2 && p.heat[i] < 0.7 },
  camel: { v: 3.8, hop: 9, fps: 4, ok: (p, i) => p.water[i] < 0.5 && p.snow[i] < 0.4 },
  polarbear: { v: 4.6, hop: 10, fps: 5, ok: (p, i) => p.water[i] < 1.4 && p.snow[i] > 0.12 },
};
const GRAV = 74, FLOAT_V = { boat: 5, otter: 2.6, narwhal: 6.5, octopus: 3.2 };
export function hello(world, c) {
  c._sv += 5; const W = WALK[c.type], wet = world.planet.water[col(c.a)];
  if (W && !c._fly) { c._wake = 4; c.sleep = false; c._act = 'idle'; c._t = 1.6; if (!c._air) { c._air = true; c._va = 24 + W.hop * 0.5; } }
  else if (c.type === 'fish' && !c._air && wet > 1.5) { c._t = 7; c._air = true; c._va = 36; splash(world, c.a, 0.4); } else if (c.type === 'whale' && !c._air && wet > 2) c._t = 0.1; else if (c.type === 'bird') c._scare = 1.2; else if (c.type === 'balloon') c.alt += 3; else if (c.type === 'owl' || c.type === 'moth') c._scare = 1; else if (FLOAT.has(c.type)) c._la = (c._la || 0) + 5 * c.dir; else if (c.type === 'ufo' || c.type === 'cat') c._t = 0.3;
}
export function stepCritters(world, dt) {
  const p = world.planet, m = world._m, L = world.critters, rnd = world._rnd, R = p.R, up = 1 + 0.36 * clamp((R - 28) / 60);
  let lead = null;
  for (let k = L.length - 1; k >= 0; k--) {
    const c = L[k]; if (c._d > 0) { c._d -= dt; continue; }
    c._sv += ((c._big * up * (c._hide ? 0 : 1) - c.scale) * 130 - 9 * c._sv) * dt; c.scale = Math.max(0, c.scale + c._sv * dt); c._t -= dt; c._fv += dt;
    const i = col(c.a), i0 = (i + N - 4) % N, i1 = (i + 4) % N, surf = (j) => p.ground[j] + p.water[j] + p.disp[j], slope = Math.atan2(surf(i1) - surf(i0), 8 * DA * R), nite = night(world, c.a), wet = p.water[i], jolt = p._dv[i];
    const W = WALK[c.type];
    if (W && !c._fly) {
      const ok = W.ok(p, i, m), lost = !ok; c.sleep = nite > 0.75 && !c._air && ok && c._act !== 'walk' && (c._wake || 0) <= 0; if (c._wake > 0) c._wake -= dt;
      if (jolt > 34 + c._own * 25 && !c._air) { c._va = clamp(jolt * 0.55, 14, 46) * (0.8 + c._own * 0.4); c._air = true; c._wake = 3; if (c.sleep) c.sleep = false; }
      if (c._t < 0) {
        const q = rnd(); if (c._act === 'walk' || nite > 0.75) { c._act = 'idle'; c._t = 1 + rnd() * 3.5; } else { c._act = q < 0.72 ? 'walk' : 'hop'; c._t = 1 + rnd() * 2.6; if (rnd() < 0.45) c.dir *= -1; if (c._act === 'hop' && !c._air) { c._va = W.hop * (0.8 + rnd() * 0.5); c._air = true; } }
        if ((c.type === 'dragon' || c.type === 'phoenix') && q > 0.72 && world.growth > 0.1) { c._fly = 7 + rnd() * 5; c._va = 20; }
      }
      let v = c._act === 'walk' && !c.sleep ? W.v * c.dir : 0;
      if (lost) { if (!(c._look > 0)) { c._look = 1.6; let bd = 1e9, bs = 0; for (let j = 6; j < N / 2; j += 6) { if (W.ok(p, (i + j) % N, m) && j < bd) { bd = j; bs = 1; } if (W.ok(p, (i - j + N) % N, m) && j < bd) { bd = j; bs = -1; } } if (bs) c.dir = bs; } c._look -= dt; v = W.v * 1.5 * c.dir; }
      else if (v && !W.ok(p, col(c.a + c.dir * 5 / R), m)) { c.dir *= -1; v = 0; c._t = Math.min(c._t, 0.8); }
      c._v += (v - c._v) * Math.min(1, dt * 7); c.a = wrap(c.a + c._v * dt / R);
      const floor = wet > 1.2 ? -Math.min(wet, c.type === 'giraffe' ? 7 : 2.4) + 0.4 * Math.sin(world.t * 2.4 + c._ph) : 0;
      if (c._air) { c._va -= GRAV * dt; c.alt += c._va * dt; if (c.alt <= floor && c._va < 0) { if (c._va < -26) { c._va *= -0.28; c._sv -= 1.4; } else { c._air = false; c._va = 0; c._sv -= 0.8; } c.alt = floor; } }
      else { c.alt += (floor - c.alt) * Math.min(1, dt * 9); if (c._act === 'walk' && c.type !== 'crab' && c.type !== 'turtle' && c.type !== 'snail' && Math.abs(c._v) > 2) c.alt = floor + Math.abs(Math.sin(c._fv * W.fps * 0.9)) * 0.7; if (c.type === 'sheep' && c._act === 'walk' && !c._air && rnd() < dt * 0.5) { c._va = 13; c._air = true; } }
      const slide = (c.type === 'penguin' || c.type === 'polarbear') && Math.abs(c._v) > 3 && p.snow[i] > 0.5 ? 0.22 * c.dir : 0;
      c.lean += (slope * 0.75 + slide + (c._air ? -c.dir * clamp(c._va * 0.006, -0.25, 0.25) : 0) - c.lean) * Math.min(1, dt * 10);
      c.frame = Math.abs(c._v) > 1 || c._air ? Math.floor(c._fv * W.fps) : 0; continue;
    }
    if (c._fly > 0) { c._fly -= dt; const lift = c._fly > 1.6 ? 30 + 7 * Math.sin(world.t * 1.7) : 0; c.alt += (lift - c.alt) * Math.min(1, dt * 1.7); c.a = wrap(c.a + c.dir * 26 * dt / R); c.frame = Math.floor(c._fv * 8); c.lean += (0.15 * Math.cos(world.t * 1.7) * -c.dir - c.lean) * Math.min(1, dt * 4); if (c._fly <= 0) { c._fly = 0; c.alt = Math.max(0, c.alt); c._air = true; c._va = 0; c._act = 'idle'; } continue; }
    const deep = (a) => p.water[col(a)];
    switch (c.type) {
      case 'fish': {
        const swim = clamp(wet * 0.45, 1.2, 7); if (!c._air) {
          if (wet < 1) { c.a = wrap(c.a + toSea(p, i) * 14 * dt / R); c.alt += (-0.5 - c.alt) * dt * 4; if (m.waterDeg < 4) c._hide = true; }
          else { c._hide = false; if (deep(c.a + c.dir * 8 / R) < 1.5) c.dir *= -1; c._v += (c.dir * (7 + 4 * Math.sin(world.t + c._ph)) - c._v) * Math.min(1, dt * 3); c.a = wrap(c.a + c._v * dt / R); c.alt += (-swim + Math.sin(world.t * 1.6 + c._ph) * swim * 0.3 - c.alt) * Math.min(1, dt * 3); c.lean = 0.12 * Math.sin(world.t * 3 + c._ph) + slope * 0.4; }
          c.sleep = false; if ((c._t < 0 && nite < 0.7 && wet > 2.5) || (jolt > 45 && wet > 2)) { c._t = 6 + rnd() * 12; c._air = true; c._va = 30 + rnd() * 10; splash(world, c.a, 0.4); }
        } else { c._va -= GRAV * dt; c.alt += c._va * dt; c.a = wrap(c.a + c.dir * 11 * dt / R); c.lean = -c.dir * clamp(c._va * 0.03, -1, 1); if (c._va < 0 && c.alt < 0) { c._air = false; splash(world, c.a, 0.5); } }
        c.frame = Math.floor(c._fv * (c._air ? 12 : 6)); break; }
      case 'whale': {
        if (!c._air) { if (deep(c.a + c.dir * 24 / R) < 3) { if (!(c._turn > 0)) { c.dir *= -1; c._turn = 2; } } c._turn -= dt; const sea = wet > 3; c._v += (c.dir * (sea ? 6 : 12) - c._v) * dt * 2; c.a = wrap(c.a + (sea ? c._v : toSea(p, i) * 12) * dt / R); const d = nite > 0.7 ? -4 : -7; c.sleep = nite > 0.7 && sea; c.alt += (d + 1.6 * Math.sin(world.t * 0.8 + c._ph) - c.alt) * Math.min(1, dt * 1.6); c.lean = slope * 0.6 + 0.05 * Math.sin(world.t * 0.9);
          if (c._t < 0.7 && c._t > 0) c.alt -= dt * 10; if (c._t < 0) { if (nite > 0.7 || !sea) c._t = 4; else { c._t = 13 + rnd() * 9; c._air = true; c._va = 47; splash(world, c.a, 1.1); } } }
        else { c._va -= GRAV * 0.72 * dt; c.alt += c._va * dt; c.a = wrap(c.a + c.dir * 13 * dt / R); c.lean = -c.dir * clamp(c._va * 0.017, -0.75, 0.75); if (c._va < 0 && c.alt < -4) { c._air = false; splash(world, c.a, 2); world._knock(c.a, 60, 10); } }
        c.frame = Math.floor(c._fv * 3); break; }
      case 'moth': { // circles the nearest lit window, and rests on the roof by day
        const home = m.cabinA ?? c._home ?? c.a; c._home = home; const lit = nite > 0.3, reach = lit ? 13 : 3; c._scare = Math.max(0, (c._scare || 0) - dt); const to = home + Math.sin(world.t * (lit ? 0.9 : 0.25) + c._ph) * reach / R, d = wrap(to - c.a);
        c._v += (clamp(d * R * 2, -16, 16) - c._v) * Math.min(1, dt * 3); c.a = wrap(c.a + c._v * dt / R); c.alt += ((lit ? 14 + 4 * Math.sin(world.t * 1.7 + c._ph) : 10.5) + c._scare * 9 - c.alt) * Math.min(1, dt * 2.5); if (Math.abs(c._v) > 2) c.dir = Math.sign(c._v); c.sleep = !lit && c._scare <= 0; c.lean += (c._v * 0.012 - c.lean) * Math.min(1, dt * 5); c.frame = c.sleep ? 0 : Math.floor(c._fv * 9); break; }
      case 'owl': { // dozes in a tree by day, glides from tree to tree by night
        const awake = nite > 0.35, tree = m.nightTree ?? m.treeA ?? c.a; c._scare = Math.max(0, (c._scare || 0) - dt); if (c._t < 0) { c._t = 7 + rnd() * 8; c._to = tree + (awake ? (rnd() - 0.5) * 44 / R : 0); } if (c._to === 0) c._to = c.a; const d = wrap(c._to - c.a) * R, fly = Math.abs(d) > 2.5 || c._scare > 0;
        c._v += (clamp(d * 1.4, -22, 22) - c._v) * Math.min(1, dt * 2); c.a = wrap(c.a + c._v * dt / R); c.alt += ((fly ? 25 : 14.5) + c._scare * 8 - c.alt) * Math.min(1, dt * 1.8); if (Math.abs(c._v) > 3) c.dir = Math.sign(c._v); c.sleep = !awake && !fly; c.lean += ((fly ? c._v * 0.01 : 0.04 * Math.sin(world.t * 0.8)) - c.lean) * Math.min(1, dt * 4); c.frame = fly ? Math.floor(c._fv * 7) : 0; break; }
      case 'otter': case 'narwhal': case 'octopus':
      case 'boat': {
        if (deep(c.a + c.dir * 15 / R) < 2) { if (!(c._turn > 0)) { c._turn = 3; c.dir *= -1; } } c._turn -= dt; const go = wet > 1.4 ? (nite > 0.8 ? 1.5 : FLOAT_V[c.type]) * c.dir : toSea(p, i) * 8; c._v += (go - c._v) * dt * 1.2; c.a = wrap(c.a + c._v * dt / R);
        const surge = clamp(jolt * 0.1, -2, 2); c.alt += (0.35 * Math.sin(world.t * 1.9 + c._ph) + surge - c.alt) * Math.min(1, dt * 7); c._la = (c._la || 0) + ((slope * 1.25 + 0.05 * Math.sin(world.t * 1.5 + c._ph) - c.lean) * 40 - 4 * (c._la || 0)) * dt; c.lean = clamp(c.lean + c._la * dt, -0.8, 0.8); c.frame = Math.floor(c._fv * 2.5); c.sleep = nite > 0.85; break; }
      case 'bird': {
        const roost = nite > 0.7 && m.trees > 0; if (!lead) lead = c; const flock = lead !== c ? wrap(lead.a - c._own * lead.dir * 26 / R - c.a) : 0; if (lead === c && c._t < 0) { c._t = 5 + rnd() * 9; if (rnd() < 0.4) c.dir *= -1; } if (lead !== c) c.dir = lead.dir;
        const v = roost ? 0 : c.dir * 21 + clamp(flock * R * 0.8, -16, 16); c._v += (v - c._v) * dt * 1.6; c.a = wrap(c.a + c._v * dt / R); const up = roost ? 14 + c._own * 5 : 31 + c._own * 9 + 4 * Math.sin(world.t * 0.9 + c._ph); if (jolt > 40) c._scare = 1.2; c._scare = Math.max(0, (c._scare || 0) - dt);
        c.alt += (up + c._scare * 12 - c.alt) * Math.min(1, dt * 1.5); c.sleep = roost && Math.abs(c._v) < 2; c.lean = -c.dir * 0.12 * Math.cos(world.t * 0.9 + c._ph); c.frame = c.sleep ? 0 : Math.floor(c._fv * (7 + c._scare * 6) + c._own * 3); break; }
      case 'firefly': {
        const home = m.nightTree; if (home !== null && home !== undefined && !(Math.abs(wrap(c._home - c.a)) < 3 && night(world, c._home ?? 0) > 0.4)) c._home = home + (c._own - 0.5) * 26 / R; if (c._home === undefined) c._home = c.a; const d = wrap(c._home - c.a); c.a = wrap(c.a + (clamp(d * R, -14, 14) + 6 * Math.sin(world.t * 0.9 + c._ph)) * dt / R); c.alt += (8 + c._own * 12 + 4 * Math.sin(world.t * 1.3 + c._ph * 2) - c.alt) * dt * 2;
        c._hide = nite < 0.35; c.frame = Math.floor(c._fv * 3 + c._ph); break; }
      case 'balloon': { c._v += (c.dir * 5 - c._v) * dt; c.a = wrap(c.a + c._v * dt / R); if (c._t < 0) { c._t = 16 + rnd() * 20; if (rnd() < 0.3) c.dir *= -1; } c.alt += (43 + 5 * Math.sin(world.t * 0.4 + c._ph) - c.alt) * dt * 0.7; c.lean = 0.09 * Math.sin(world.t * 0.9 + c._ph); c.frame = Math.floor(c._fv * 2); c.sleep = false; break; }
      case 'cat':
      case 'ufo': { if (c._t < 0) { c._t = 3 + rnd() * 5; c._to = c.a + (rnd() - 0.5) * 3; c._hov = 34 + rnd() * 24; } const d = wrap(c._to - c.a), v = clamp(d * R * 3, -150, 150); c._v += (v - c._v) * Math.min(1, dt * 5); c.a = wrap(c.a + c._v * dt / R); c.alt += ((c._hov || 46) + 2 * Math.sin(world.t * 2.2) - c.alt) * dt * 2.2; c.lean += (clamp(c._v * 0.006, -0.5, 0.5) + 0.06 * Math.sin(world.t * 3) - c.lean) * Math.min(1, dt * 7); if (Math.abs(c._v) > 4) c.dir = Math.sign(c._v); c.frame = Math.floor(c._fv * 6); break; }
    }
  }
}
function toSea(p, i) { for (let j = 4; j < N / 2; j += 4) { if (p.water[(i + j) % N] > 2) return 1; if (p.water[(i - j + N) % N] > 2) return -1; } return 1; }
function splash(world, a, size) { const p = world.planet, i = col(a), r = p.ground[i] + p.water[i], w = a + p.spin; world._emit('splash', { x: Math.cos(w) * r, y: Math.sin(w) * r, size }); if (size > 0.4) world._knock(a, 14 * size, 5); }
export { TREES, smooth, cabin };
