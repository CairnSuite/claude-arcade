// Grows a lawn from a number. Same seed and day, same lawn, for ever. A family of shapes, one main idea, at most one side idea.
//   grow(seed, day)  day 0 monday (easy) .. 6 sunday (the showpiece)   -> a hole definition in the format of world.js
import { compile, sample, clamp, mix, blobSDF } from './world.js';

export const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r2 = v => Math.round(v * 20) / 20;                                                        // tidy numbers: a twentieth of a unit
const hyp = Math.hypot;

export const SHAPES = ['bend', 'fork', 'rooms', 'islands', 'ring', 'steps', 'bowl', 'pads', 'meadow', 'hook'];
export const IDEAS = ['stream', 'satin', 'wheat', 'mushrooms', 'breath', 'snails', 'moss', 'stones', 'lumps', 'ponds'];
const EASY = ['bend', 'bowl', 'rooms', 'meadow', 'hook'], GRAND = ['islands', 'ring', 'fork', 'pads', 'steps', 'rooms'];
const FITS = { // which ideas sit well on which shape
  bend: ['stream', 'satin', 'wheat', 'mushrooms', 'breath', 'snails', 'stones'], fork: ['stream', 'satin', 'mushrooms', 'breath', 'snails', 'wheat'], rooms: ['mushrooms', 'breath', 'moss', 'stones', 'lumps', 'snails', 'ponds'],
  islands: ['mushrooms', 'moss', 'stones', 'breath', 'satin', 'snails'], ring: ['satin', 'mushrooms', 'breath', 'snails', 'stream'], steps: ['mushrooms', 'stones', 'satin', 'snails', 'lumps'], bowl: ['mushrooms', 'stones', 'ponds', 'breath', 'moss'],
  pads: ['breath', 'mushrooms', 'stones'], meadow: ['lumps', 'wheat', 'mushrooms', 'ponds', 'snails', 'breath', 'stones'], hook: ['stream', 'satin', 'mushrooms', 'stones', 'breath', 'wheat', 'snails'],
};

function line(pts) { // walk a centre line by fraction: place, direction, half width
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = d[d.length - 1];
  return { len, at(t) { const s = clamp(t, 0, 1) * len; let i = 1; while (i < d.length - 1 && d[i] < s) i++; const a = pts[i - 1], b = pts[i], l = d[i] - d[i - 1] || 1, u = (s - d[i - 1]) / l; return { x: mix(a[0], b[0], u), z: mix(a[1], b[1], u), w: mix(a[2], b[2], u), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, i, u }; } };
}

const begin = (seed, day) => {
  const R = rng(Math.imul(seed + 17, 2654435761) ^ (day * 7919)), pick = l => l[(R() * l.length) | 0], shape = pick(day < 2 ? EASY : day > 4 ? GRAND : SHAPES), idea = pick(FITS[shape]);
  return { R, pick, shape, idea, side: day > 1 && R() < 0.35 + day / 12 ? pick(FITS[shape].filter(i => i !== idea)) : null };
};
export const gist = (seed, day = 3) => { const { shape, idea, side } = begin(seed, day); return { shape, idea, side }; };   // what it will be, without growing it
export function grow(seed, day = 3) {
  const { R, pick, shape, idea, side } = begin(seed, day), ra = (a, b) => a + (b - a) * R(), hard = day / 6;
  const big = day === 6 ? 1 : day > 3 ? 0.8 : 0.45 + 0.1 * day, top = mix(6, 8.6, big * ra(0.8, 1)), bot = -mix(5, 8.2, big * ra(0.8, 1)), sg = R() < 0.5 ? 1 : -1;
  const def = { paths: [], bumps: [], ridges: [], ponds: [], patches: [], stones: [], shrooms: [], burrows: [], breath: [], snails: [], puffs: [] };
  let spine = [], extra = [];                                                                    // spine: where the features go

  if (shape === 'bend') { // a lazy river of lawn
    const n = day < 2 ? 3 : day < 5 ? 4 : 5, w = mix(2.1, 1.75, hard), k = n === 3 ? ra(1.8, 2.5) : ra(2, 2.6);
    for (let i = 0; i < n; i++) spine.push([sg * (i % 2 ? -1 : 1) * k * ra(0.85, 1.1), mix(top, bot, i / (n - 1)), w * ra(0.95, 1.12)]);
    def.paths.push(spine);
  } else if (shape === 'hook') { // down one side, across, and back up a little
    const w = mix(2, 1.7, hard), x = ra(2.2, 2.7); spine = [[sg * x, top, w], [sg * x * 0.95, mix(top, bot, 0.62), w], [-sg * x * 0.4, bot, w * 1.05], [-sg * x, mix(top, bot, ra(0.6, 0.72)), w * 1.1]]; def.paths.push(spine);
  } else if (shape === 'fork') { // two ways round: a wide slow one and a narrow quick one
    const m = (top + bot) / 2, x = ra(2.5, 2.9); spine = [[0, top, 2.1], [sg * x, m + ra(2, 2.8), 1.55], [sg * x, m - ra(2, 2.8), 1.55], [0, bot, 2.3]];
    extra = [[0, top, 2.1], [-sg * x, m + ra(1.5, 3), 1.6], [-sg * (x + 0.1), m - ra(1.5, 3), 1.6], [0, bot, 2.3]]; def.paths.push(spine, extra);
  } else if (shape === 'rooms') { // round rooms with doorways
    const n = day < 3 ? 2 : 3, x = n === 2 ? ra(0.4, 1.6) : ra(1, 1.7), rad = n === 2 ? ra(2.7, 3.1) : ra(2.2, 2.5);
    for (let i = 0; i < n; i++) { const q = [sg * (i % 2 ? -1 : 1) * x, mix(top - 1, bot + 1, i / (n - 1)), rad]; spine.push(q); def.paths.push([q]); }
    for (let i = 1; i < n; i++) def.paths.push([[spine[i - 1][0], spine[i - 1][1], 1.15], [spine[i][0], spine[i][1], 1.15]]);
  } else if (shape === 'islands') { // lawns with nothing between them but a tunnel
    const n = day < 6 ? 2 : 3, zs = n === 2 ? [mix(top, bot, 0.14), mix(top, bot, 0.86)] : [top - 0.6, (top + bot) / 2, bot + 0.6], rad = n === 2 ? 2.2 : 1.75, x = ra(1.2, 1.7), prev = [];
    for (let i = 0; i < n; i++) { const s = sg * (i % 2 ? -1 : 1), a = [s * x, zs[i] + 0.4, rad], b = [-s * x, zs[i] - 0.4, rad]; def.paths.push([a, b]); prev.push([a, b]); spine.push(a, b); }
    for (let i = 1; i < n; i++) { const [, b] = prev[i - 1], [a, c] = prev[i]; const ex = c[0] - a[0], ez = c[1] - a[1], l = hyp(ex, ez); def.burrows.push([r2(b[0] + Math.sign(b[0]) * 0.3), r2(b[1] - 0.2), r2(a[0] + Math.sign(a[0]) * 0.4), r2(a[1] + 0.3), r2(ex / l), r2(ez / l)]); }
  } else if (shape === 'ring') { // round a lake, either way
    const m = (top + bot) / 2, h = Math.min(4.6, (top - bot) / 2 - 1.6), x = 2.75, w = 1.6; spine = [[0, m + h, w + 0.2], [sg * x, m + h * 0.45, w], [sg * x, m - h * 0.45, w], [0, m - h, w + 0.25]];
    extra = [[0, m + h, w + 0.2], [-sg * x, m + h * 0.45, w], [-sg * x, m - h * 0.45, w], [0, m - h, w + 0.25]]; def.paths.push(spine, extra, [[0, m + h, 1.9], [0, m + h + 1, 1.8]], [[0, m - h, 1.9], [0, m - h - 0.9, 1.9]]);
    def.ponds.push([[0, m + h * 0.32, r2(ra(0.95, 1.2))], [0, m - h * 0.32, r2(ra(0.95, 1.2))]]); spine = [[0, m + h + 0.9, w], ...spine, [0, m - h - 0.8, w]];
  } else if (shape === 'steps') { // big soft stairs
    const x = ra(0.4, 1.5), w = ra(2.5, 3), n = day > 3 ? 3 : 2; spine = [[sg * x, top, w], [-sg * x, (top + bot) / 2, w * 1.05], [sg * x, bot, w * 1.05]]; def.paths.push(spine);
    for (let i = 0; i < n; i++) { const z = mix(top, bot, i / n) + 0.6; def.ridges.push([-4.6, r2(z + 1.4), 4.6, r2(z + 1.4), r2(ra(1.5, 1.9)), r2(ra(0.5, 0.7) * (1 - i * 0.2))]); }
  } else if (shape === 'bowl') { // a stem and a great round basin
    const rad = ra(3.6, 4.2), zb = bot + rad - 1.4; spine = [[sg * ra(0, 2.2), top, 1.9], [sg * ra(-0.4, 0.8), mix(top, zb, 0.55), 1.7], [0, zb, rad]]; def.paths.push([spine[0], spine[1], [0, zb, 1.7]], [[0, zb, rad]]); def.bumps.push([0, r2(zb), r2(rad * 0.9), -r2(ra(0.35, 0.6))]);
  } else if (shape === 'pads') { // stepping stones for a giant, a trickle between each
    const n = day < 6 ? 3 : 4; for (let i = 0; i < n; i++) spine.push([sg * (i % 2 ? -1 : 1) * ra(0.5, 1.2), mix(top, bot, i / (n - 1)), n === 4 ? 2.2 : 2.5]); def.paths.push(spine.map(p => [p[0], p[1], p[2]]));
  } else { // meadow: one wide field
    spine = [[sg * ra(0.8, 1.6), top, 2.8], [0, (top + bot) / 2, ra(3.7, 4.3)], [-sg * ra(0.8, 1.6), bot, 3]]; def.paths.push(spine);
  }

  const L = line(spine), first = spine[0], last = spine[spine.length - 1], used = [];
  def.tee = [r2(first[0]), r2(first[1])]; def.cup = shape === 'bowl' ? [r2(ra(-1.4, 1.4)), r2(last[1] - ra(0.6, 1.6))] : [r2(last[0]), r2(last[1])];
  const edge = (x, z) => { let d = 9; for (const p of def.paths) d = Math.min(d, blobSDF(x, z, p)); return d; };   // under 0 on the lawn
  const free = (x, z, r) => hyp(x - def.tee[0], z - def.tee[1]) > r + 1.7 && hyp(x - def.cup[0], z - def.cup[1]) > r + 1.35 && def.burrows.every(b => hyp(x - b[0], z - b[1]) > r + 1 && hyp(x - b[2], z - b[3]) > r + 1.1) && used.every(u => hyp(x - u[0], z - u[1]) > r + u[2] + 0.5);
  const spot = (r, a = 0.2, b = 0.85, off = 0) => { for (let k = 0; k < 24; k++) { const p = L.at(ra(a, b)); p.w = Math.min(p.w, -edge(p.x, p.z)); if (p.w < Math.max(1.05, r)) continue; const o = off * (R() < 0.5 ? -1 : 1) * p.w, x = p.x - p.dz * o, z = p.z + p.dx * o; if (free(x, z, r)) { used.push([x, z, r]); return { ...p, x, z, cx: p.x, cz: p.z }; } } return null; };
  const wide = shape === 'meadow' || shape === 'bowl' || shape === 'rooms' || shape === 'steps';

  const stream = t => { // clover on the near bank, water, and a landing
    const p = L.at(t); p.w = Math.min(p.w, -edge(p.x, p.z)); if (p.w < 0.9) return false; const nx = -p.dz, nz = p.dx, W = Math.min(p.w + 1.6, 4.4), c = 1.35, cw = Math.max(0.3, p.w - 0.7); if (!free(p.x, p.z, 0.4) || hyp(p.x - p.dx * c - def.tee[0], p.z - p.dz * c - def.tee[1]) < 2.4 || hyp(p.x - def.cup[0], p.z - def.cup[1]) < 2.6) return false;
    def.ponds.push([[r2(p.x - nx * W), r2(p.z - nz * W), 0.42], [r2(p.x + nx * W), r2(p.z + nz * W), 0.42]]); const cx = p.x - p.dx * c, cz = p.z - p.dz * c; def.patches.push({ m: 'clover', p: [[r2(cx - nx * cw), r2(cz - nz * cw), 0.8], [r2(cx + nx * cw), r2(cz + nz * cw), 0.8]] }); used.push([p.x - p.dx * 0.7, p.z - p.dz * 0.7, 1.7]); return true;
  };
  if (shape === 'pads') for (let i = 1; i < spine.length; i++) { const D = i / (spine.length - 1); stream(D - 0.5 / (spine.length - 1)); }

  const dress = (what, main) => {
    if (what === 'stream') { for (let k = 0; k < 14; k++) if (stream(ra(0.3, 0.75))) break; }
    else if (what === 'satin' || what === 'wheat') { const n = main ? 2 : 1; for (let k = 0; k < n; k++) { const wh = what === 'wheat', p = spot(wh ? 1 : 1.3, 0.2, 0.8, wh ? 0.45 : 0); if (!p) continue; const l = wh ? 0.8 : 1.4, a = Math.min(1.6, p.w * (wh ? 0.6 : 0.9)); def.patches.push({ m: what, p: [[r2(p.x - p.dx * l), r2(p.z - p.dz * l), r2(a)], [r2(p.x + p.dx * l), r2(p.z + p.dz * l), r2(a)]] }); } }
    else if (what === 'mushrooms') { const n = main ? (wide ? 3 : 2) + (day > 4 ? 1 : 0) : 1; for (let k = 0; k < n; k++) { const p = spot(0.55, 0.22, 0.95, wide ? ra(0.15, 0.7) : ra(0.75, 1)); if (p) def.shrooms.push([r2(p.x), r2(p.z), r2(ra(0.45, 0.58))]); } }
    else if (what === 'stones') { const n = main ? 3 : 2; for (let k = 0; k < n; k++) { const p = spot(0.5, 0.25, 0.85, wide ? ra(0, 0.6) : ra(0.55, 0.9)); if (p) def.stones.push([r2(p.x), r2(p.z), r2(ra(0.42, 0.6))]); } }
    else if (what === 'breath') { const n = main ? (L.len > 13 ? 2 : 1) : 1; for (let k = 0; k < n; k++) { const p = spot(1.2, 0.25, 0.8); if (p) def.breath.push([r2(p.x), r2(p.z), r2(clamp(p.w * 0.85, 1.4, 2.4)), r2(ra(0.6, 0.95)), r2(ra(4, 6)), r2(R())]); } }
    else if (what === 'snails') { const n = main ? 2 : 1; for (let k = 0; k < n; k++) { const p = spot(0.8, 0.25, 0.85); if (p) { const s = p.w * 0.72, nx = -p.dz, nz = p.dx, a = [r2(p.x - nx * s), r2(p.z - nz * s)], b = [r2(p.x + nx * s), r2(p.z + nz * s)]; def.snails.push({ p: k % 2 ? [b, a] : [a, b], speed: r2(ra(0.6, 1)) }); } } }
    else if (what === 'moss') { const r = 2.1; def.patches.push({ m: 'moss', p: [[def.cup[0], def.cup[1], r]] }); if (main && shape !== 'bowl') def.bumps.push([def.cup[0], def.cup[1], 2.1, 0.3]); }
    else if (what === 'lumps') { const n = main ? 4 : 2; for (let k = 0; k < n; k++) { const p = spot(1, 0.2, 0.85, ra(0, 0.7)); if (p) def.bumps.push([r2(p.x), r2(p.z), r2(ra(1.3, 1.7)), r2(ra(0.45, 0.7))]); } }
    else if (what === 'ponds') { const n = main ? 2 : 1; for (let k = 0; k < n; k++) { const p = spot(1, 0.35, 0.85, ra(0.45, 0.75)); if (p) def.ponds.push([[r2(p.x), r2(p.z), r2(ra(0.6, 0.85))]]); } }
  };
  dress(idea, true); if (side) dress(side, false);
  if (shape !== 'steps' && shape !== 'bowl' && R() < 0.45) def.bumps.push([def.tee[0], r2(def.tee[1] + 0.4), 2.6, r2(ra(0.25, 0.6))]);   // off a step
  if (shape === 'steps') def.tilt = [0, 0.02];

  // puffs: on the outside of bends, behind things, past water. The first is on the way, the others are asking for trouble.
  const C = compile({ ...def, puffs: [] }), okp = (x, z) => sample(C.fair, x, z) < -0.38 && (!C.hasWater || sample(C.water, x, z) > 0.55) && Math.abs(x) < 4.4 && hyp(x - def.tee[0], z - def.tee[1]) > 1.6 && hyp(x - def.cup[0], z - def.cup[1]) > 0.95
    && [...def.stones, ...def.shrooms].every(o => hyp(x - o[0], z - o[1]) > o[2] + 0.5) && def.burrows.every(b => hyp(x - b[0], z - b[1]) > 0.8 && hyp(x - b[2], z - b[3]) > 0.7) && def.puffs.every(p => hyp(x - p[0], z - p[1]) > 2.3);
  const L2 = extra.length ? line(extra) : L, zones = [[0.18, 0.45], [0.45, 0.75], [0.78, 1.02]];
  zones.forEach(([a, b], k) => { let best = null; for (let q = 0; q < 50; q++) { const p = (k === 1 ? L2 : L).at(ra(a, b)), o = ra(-1, 1) * Math.max(0, p.w - 0.45), f = k === 2 ? ra(-1, 1.4) : 0, x = r2(p.x - p.dz * o + p.dx * f), z = r2(p.z + p.dx * o + p.dz * f); if (!okp(x, z)) continue;
    let v = R() * 0.5 + Math.abs(o) / p.w * (0.3 + hard * 0.7); for (const s of [...def.stones, ...def.shrooms]) if (hyp(x - s[0], z - s[1]) < 1.5) v += 0.35; if (C.hasWater && sample(C.water, x, z) < 1.1) v += 0.3; for (const s of def.breath) if (hyp(x - s[0], z - s[1]) < 0.8) v += 0.4; if (!best || v > best.v) best = { v, x, z }; } if (best) def.puffs.push([best.x, best.z]); });
  for (const k of Object.keys(def)) if (Array.isArray(def[k]) && !def[k].length) delete def[k];
  def.paths = def.paths.map(p => p.map(q => q.map(r2))); def.par = 3; def.name = ''; Object.defineProperty(def, 'made', { value: { shape, idea, side }, enumerable: false });
  return def;
}
// Is it a proper lawn? Inside the bed, three puffs, and nothing in the way of the start or the end.
export function sound(def) {
  if ((def.puffs || []).length !== 3 || hyp(def.tee[0] - def.cup[0], def.tee[1] - def.cup[1]) < 5) return false;
  for (const p of def.paths) for (const [x, z, w] of p) if (Math.abs(x) + w > 4.95 || Math.abs(z) + w > 10.9) return false;
  for (const [x, z, r] of def.breath || []) if (hyp(x - def.tee[0], z - def.tee[1]) < r * 1.35 + 0.7) return false;                // nothing breathes under the tee...
  const C = compile(def); if (C.hasWater && (def.breath || []).some(([x, z, r]) => sample(C.water, x, z) < r * 0.8 + 0.9)) return false;   // ...or beside water
  return !(C.hasWater && (sample(C.water, ...def.tee) < 0.9 || sample(C.water, ...def.cup) < 0.8)) && sample(C.fair, ...def.tee) < -0.9 && sample(C.fair, ...def.cup) < -0.8;
}
