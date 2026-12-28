// Tonight's dream: one lawn a night, the same for everybody on that date. The lawns are grown from numbers (grow.js);
// tools/nights.mjs played every one listed in nights.js and kept those a bot could finish, never in one touch, with all three puffs in a single go.
import { grow, gist, rng } from './grow.js';
import { compile, sample } from './world.js';
import { START, NIGHTS } from './nights.js';

const r2 = v => Math.round(v * 20) / 20, H = Math.hypot;
function spots(def, R, n, room) { // open lawn with nothing on it yet
  const C = compile(def), out = [], bad = [[...def.tee, 1.7], [...def.cup, 1.4], ...def.puffs.map(p => [...p, 0.5]), ...(def.stones || []), ...(def.shrooms || []), ...(def.burrows || []).flatMap(b => [[b[0], b[1], 0.9], [b[2], b[3], 1]]), ...(def.breath || []).map(b => [b[0], b[1], b[2] * 0.5])];
  for (let k = 0; k < 400 && out.length < n; k++) { const x = r2(-4 + 8 * R()), z = r2(-9 + 18 * R()); if (sample(C.fair, x, z) > -room - 0.2 || (C.hasWater && sample(C.water, x, z) < room + 0.6) || bad.some(b => H(x - b[0], z - b[1]) < b[2] + room + 0.25) || out.some(o => H(x - o[0], z - o[1]) < 2.6)) continue; out.push([x, z]); }
  return out;
}
// name and lines are what the player reads; tune bends the physics; dress changes the lawn itself
export const TWISTS = [
  { id: 'still', name: 'a still night', line: 'nothing strange tonight, as far as we know', lines: ['nothing strange tonight, as far as we know', 'just grass, and the sound of it', 'an ordinary lawn, wide awake'], tune: null },
  { id: 'moon', name: 'moon bounce', line: 'everything weighs a little less', lines: ['everything weighs a little less', 'gravity has gone to bed early', 'what goes up takes its time'], tune: { g: 10 } },
  { id: 'bouncy', name: 'bouncy lawn', line: 'somebody planted trampolines', lines: ['somebody planted trampolines', 'the clover is feeling springy', 'no jumping on the bed, except here'], tune: null, dress: (d, R) => { d.patches = [...(d.patches || []), ...spots(d, R, 3, 0.55).map(([x, z]) => ({ m: 'clover', p: [[x, z, 0.8]] }))]; } },
  { id: 'slippery', name: 'slippery sheets', line: 'fresh satin, wall to wall', lines: ['fresh satin, wall to wall', 'socks on, hold tight', 'he may not stop where you think'], tune: null, dress: d => { d.patches = [...(d.patches || []).filter(p => p.m === 'clover' || p.m === 'moss'), ...d.paths.map(p => ({ m: 'satin', p: p.map(q => [q[0], q[1], r2(q[2] + 0.3)]) }))]; } },
  { id: 'party', name: 'mushroom party', line: 'they all came, and brought friends', lines: ['they all came, and brought friends', 'mind the hats', 'everyone here is a pillow'], tune: null, dress: (d, R) => { d.shrooms = [...(d.shrooms || []), ...spots(d, R, 3, 0.6).map(([x, z], i) => [x, z, i ? 0.5 : 0.65])]; } },
  { id: 'windy', name: 'windy tilt', line: 'the whole bed is leaning a bit', lines: ['the whole bed is leaning a bit', 'someone is hogging the blanket', 'everything drifts to one side'], tune: null, dress: (d, R) => { d.tilt = [(R() < 0.5 ? -1 : 1) * 0.045, d.tilt?.[1] || 0]; } },
  { id: 'breathing', name: 'everything breathes', line: 'in, and out, and in', lines: ['in, and out, and in', 'the lawn is fast asleep', 'wait for the hill to yawn'], tune: null, dress: (d, R) => { d.breath = [...(d.breath || []), ...spots(d, R, 3, 0.7).map(([x, z]) => [x, z, 1.4, r2(0.45 + 0.35 * R()), r2(4 + 2 * R()), r2(R())])]; } },
  { id: 'stretchy', name: 'stretchy blanket', line: 'the lawn has a lot more give', lines: ['the lawn has a lot more give', 'pull further, sleep deeper', 'somebody loosened the corners'], tune: { slack: 3.8 } },
];
const TW = Object.fromEntries(TWISTS.map(t => [t.id, t]));

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
export function dayNumber(key) { // days since 1970, by arithmetic
  let [y, m, d] = String(key).split('-').map(Number); if (!(y > 0 && m > 0 && d > 0)) return 0; y -= m <= 2 ? 1 : 0; const e = Math.floor(y / 400), q = y - e * 400, p = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return e * 146097 + q * 365 + Math.floor(q / 4) - Math.floor(q / 100) + p - 719468;
}
export const weekday = n => (((n + 3) % 7) + 7) % 7;                                             // 0 monday .. 6 sunday

export function mirror(d) { // the same lawn seen from the other side of the bed
  const X = l => l?.map(a => [-a[0], ...a.slice(1)]), o = { ...d, tee: [-d.tee[0], d.tee[1]], cup: [-d.cup[0], d.cup[1]], paths: d.paths.map(X) };
  for (const k of ['bumps', 'stones', 'shrooms', 'puffs', 'breath']) if (d[k]) o[k] = X(d[k]);
  if (d.ponds) o.ponds = d.ponds.map(X); if (d.patches) o.patches = d.patches.map(p => ({ ...p, p: X(p.p) })); if (d.snails) o.snails = d.snails.map(s => ({ ...s, p: X(s.p) })); if (d.tilt) o.tilt = [-d.tilt[0], d.tilt[1]];
  if (d.ridges) o.ridges = d.ridges.map(([a, b, c, e, ...r]) => [-a, b, -c, e, ...r]); if (d.burrows) o.burrows = d.burrows.map(([a, b, c, e, f, g]) => (f === undefined ? [-a, b, -c, e] : [-a, b, -c, e, -f, g]));
  return o;
}
export function lawn(seed, day, twist) { // the hole itself, twist and all
  const d = grow(seed, day), T = TW[twist] || TWISTS[0]; if (T.dress) T.dress(d, rng(seed * 31 + 5)); return d;
}

// ---- names. Every noun is a place and every pattern takes any place; a star marks the indoor ones, which stay out of the rain.
const NOUNS = {
  bend: ['river bend', 'winding lane', 'garden path', 'slow river'], hook: ['crooked lane', 'last corner', 'back gate', 'long way round'], fork: ['crossroads', 'forked road', 'signpost', 'old junction'], rooms: ['*spare room', '*long hallway', '*guest house', '*quiet rooms'], islands: ['far island', 'secret tunnel', 'rabbit hole', 'other garden'],
  ring: ['round lake', 'castle moat', 'carousel', 'boating pond'], steps: ['big stairs', 'terrace', 'garden steps', 'hillside'], bowl: ['hollow', '*washbasin', 'amphitheatre', 'valley'], pads: ['stepping stones', 'ferry crossing', 'canals', 'river crossing'], meadow: ['back field', 'meadow', 'picnic spot', 'village green'],
  stream: ['brook', 'little stream', 'footbridge', 'trickle'], satin: ['*linen cupboard', '*laundry room', '*dressing room', '*ballroom'], wheat: ['wheat field', 'tall grass', 'haystack', 'barn door'], mushrooms: ['mushroom ring', 'toadstools', '*pillow fort', 'puffball patch'], breath: ['snoring hill', 'sleeping giant', 'drowsy hills', 'dragon\'s back'],
  snails: ['snail crossing', 'slow parade', 'night bus stop', 'snail races'], moss: ['mossy step', 'mossy bank', 'old wall', 'fern corner'], stones: ['rock garden', 'pebble beach', 'garden wall', 'stone circle'], lumps: ['foothills', 'molehills', '*blanket box', 'bumpy lane'], ponds: ['duck pond', 'puddles', 'water garden', 'lily pond'],
};
const FORMS = ['the {}', 'the {} at midnight', 'back to the {}', 'past the {}', 'the {} again', 'meet me at the {}', 'dreaming of the {}', 'the {} by moonlight', 'goodnight to the {}', 'the way to the {}', 'left at the {}', 'last one to the {}', 'somewhere near the {}', 'straight on past the {}', 'quietly past the {}', 'once more to the {}', 'the {} after rain', 'the {} under the stars', 'fog at the {}', 'down by the {}'], DRY = 16;
export function nameOf(made, k) { const l = [...NOUNS[made.shape], ...NOUNS[made.idea], ...(made.side ? NOUNS[made.side] : [])], R = rng(k * 7 + 3), n = l[(R() * l.length) | 0], indoors = n[0] === '*'; return FORMS[(R() * (indoors ? DRY : FORMS.length)) | 0].replace('{}', indoors ? n.slice(1) : n); }
const DATES = { // nights that everybody has
  '12-31': ['the last night of the year', 'one more, then we count down'], '01-01': ['a brand new lawn', 'nobody has stepped on this year yet'], '02-29': ['the spare day', 'this lawn only exists every four years'], '03-20': ['even steven', 'the day and the night are the same size'], '04-01': ['perfectly normal lawn', 'nothing to see here, honestly'],
  '06-21': ['the longest evening', 'the sun does not want to go to bed either'], '06-24': ['midsummer', 'stay up a little, everyone is'], '09-22': ['half and half', 'as much night as there was day'], '10-31': ['something in the grass', 'it is only a snail. probably'], '12-21': ['the longest night', 'plenty of time, take it slowly'],
};

const ROWS = NIGHTS.map((s, i) => { if (!s) return null; const [seed, twist, par, name] = s.split('|'); return { i, seed: +seed, twist: TWISTS[+twist].id, par: +par, name, day: weekday(dayNumber(START) + i) }; }), GOOD = ROWS.slice(0, 548).filter(Boolean);   // spare lawns come from the first 548, so they stay the same when more nights are added
export const nightsReady = GOOD.length;

// In the calendar a night is its own row, and rows are only ever added at the end. Past the end the calendar comes round again a whole number of weeks later,
// just as they were. Extra dreams walk through the same lawns by a stride and skip tonight's. Only lawns the bot has played are ever used.
export function dreamFor(key, n = 0) {
  const i = dayNumber(key) - dayNumber(START), N = GOOD.length; let row = n ? null : ROWS[i]; const flip = false;
  if (!row && !n) { const P = N < 7 ? N : N - (N % 7); row = GOOD[((i % P) + P) % P]; }
  else if (!row) {
    const own = dreamFor(key), pool = GOOD.filter(r => N < 2 || r.seed !== own.seed || r.day !== own.day), M = pool.length, gcd = (a, b) => (b ? gcd(b, a % b) : a); let step = Math.max(1, Math.floor(M * 0.382)); while (gcd(step, M) > 1) step++;
    row = pool[(hash(key) % M + n * step) % M];
  }
  const T = TW[row.twist], h = hash(key + '#' + n), special = n ? null : DATES[String(key).slice(5)], name = special ? special[0] : flip ? nameOf(gist(row.seed, row.day), row.seed + 500) : row.name, line = special ? special[1] : T.lines[h % T.lines.length], plain = lawn(row.seed, row.day, row.twist), def = flip ? mirror(plain) : plain;
  def.name = name; def.par = row.par;
  return { key, n, hole: h % 27, seed: row.seed, day: row.day, flip, twist: T.id, name, line, par: row.par, def, t: 0.62 + 0.38 * (((h >>> 8) % 100) / 99), tune: T.tune || undefined };
}
export { gist };
