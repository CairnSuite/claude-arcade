// The nights, as data. Metres, x right, z toward the camera. Homes sit on a street: `at` 0..1 along it, `side` 1 right / -1 left.
import { hashString, mulberry32, noise2, TAU } from './util.js';
import { smoothPath, along } from './level.js';
import { MONTHS, monthIndex } from './season.js';

const oval = (x, z, rx, rz, n = 10, a0 = 0, wob = () => 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU, k = 1 + wob(i); return [x + Math.sin(a) * rx * k, z - Math.cos(a) * rz * k]; });

export const NIGHTS = [
  { // one lane that swings left and right and ends at the hill
    id: 'maple-lane', name: 'Maple Lane', n: 1, seed: 11, size: 56, depth: .42, easy: .06, nightLength: 90, snowfall: .25, wind: .3, lamp: 'lampA',
    streets: [{ id: 'lane', w: 6, pts: [[-3, 19.5], [-5.5, 11], [1.5, 4.5], [7.5, -2.5], [3.5, -10.5], [-5, -14]] }],
    homes: [{ v: 'cottage', pal: 3, on: 'lane', at: .24, side: -1 }, { v: 'tall', pal: 1, on: 'lane', at: .4, side: 1 }, { v: 'saltbox', pal: 0, on: 'lane', at: .69, side: -1, set: 2.6 }, { v: 'gambrel', pal: 4, on: 'lane', at: .87, side: 1 }],
    firstLamp: true, hill: { x: -14.4, z: -14.8, r: 5.2, target: 1.8 }, items: ['mitten', 'gnome', 'duck'], spawn: { on: 'lane', at: .05 }, art: { chalk: [['sun', .62, -1.2], ['cat', .36, 1.3]], hop: [['lane', .2]] }, trees: { inner: 15 }, critters: ['fox'],
  },
  { // cobbled square with a mosaic under the snow
    id: 'bakers-corner', name: "Baker's Corner", n: 2, seed: 22, size: 60, depth: .46, easy: .06, nightLength: 125, snowfall: .3, wind: .35, lamp: 'lampC',
    streets: [{ id: 'loop', w: 5.8, pts: [[-6, 5], [-13, 5.6], [-17.4, -1], [-15.8, -10.6], [-7, -16.2], [6, -16.2], [15.2, -11.4], [16, -2.5], [8, 3.5]] }, { id: 'south', w: 5.8, pts: [[2, 9], [4, 16], [6.5, 21]] }],
    areas: [{ shape: 'rect', x: 1, z: 4.5, hw: 8.6, hd: 7, round: 3, surface: 'cobble', own: 'fountain', mosaic: true }],
    homes: [{ v: 'tall', pal: 6, on: 'loop', at: .22, side: -1 }, { v: 'turret', pal: 7, on: 'loop', at: .49, side: -1 }, { v: 'duplex', pal: 2, on: 'loop', at: .74, side: -1 }, { v: 'bungalow', pal: 0, on: 'south', at: .5, side: -1 }],
    landmarks: [{ k: 'bakery', x: 1, z: -7, rot: 180 }, { k: 'fountain', x: 1, z: 4.5 }], hill: { on: 'south', at: .72, side: 1, r: 5.6, target: 2.2 }, items: ['trumpet', 'teddy', 'boot'], spawn: { on: 'south', at: .9, flip: true },
    garlands: [[-7.6, -2.2, 9.6, -2.2, 'flags', 3.6]], art: { cross: [['loop', .08], ['south', .12]], paint: [['loop', .4, 'bike']] }, trees: { inner: 14 }, dress: { bench: 3 },
  },
  { // a ring of homes round a frozen pond
    id: 'pond-street', name: 'Pond Street', n: 3, seed: 33, size: 64, depth: .46, nightLength: 135, snowfall: .35, wind: .3, lamp: 'lampB',
    streets: [{ id: 'ring', w: 5.6, closed: true, pts: oval(-1, -2, 16.4, 13.4, 10, .1, i => [.02, -.05, .04, .06, -.03, .02, -.05, .05, .03, -.04][i]) }, { id: 'ramp', w: 5, pts: [[-1, 11], [-1, 5]] }],
    areas: [{ shape: 'pond', x: -1, z: 0, rx: 8.8, rz: 5.9, wobble: .08, surface: 'ice', own: 'gazebo', pond: true }],
    homes: [{ v: 'aframe', pal: 5, on: 'ring', at: .02, side: -1 }, { v: 'cottage', pal: 1, on: 'ring', at: .18, side: -1 }, { v: 'saltbox', pal: 2, on: 'ring', at: .39, side: -1 }, { v: 'bungalow', pal: 3, on: 'ring', at: .69, side: -1 }, { v: 'gambrel', pal: 4, on: 'ring', at: .86, side: -1 }],
    landmarks: [{ k: 'gazebo', x: -1, z: -9.4 }], hill: { on: 'ring', at: .555, side: -1, r: 5.8, target: 2.2 }, items: ['sled', 'lantern', 'duck'], spawn: { on: 'ring', at: .6, flip: true },
    art: { fish: true, chalk: [['whale', .3, 1]] }, trees: { inner: 16, kinds: ['pineA', 'pineC', 'bareA', 'bareB', 'pineS'] }, critters: ['fox', 'cat'],
  },
  { // coast road, and a beam that sweeps the snow
    id: 'lantern-point', name: 'Lantern Point', n: 4, seed: 44, size: 68, depth: .52, nightLength: 145, snowfall: .45, wind: .8, drift: 1.7, lamp: 'lampA', lampColor: '#ffc07a', sea: true,
    streets: [{ id: 'coast', w: 5.8, closed: true, pts: [[6, 21], [-9, 20], [-19.5, 12], [-20.5, 0], [-15, -11], [-3, -15], [9, -13.5], [14.5, -4], [9.5, 5], [13, 14]] }],
    homes: [{ v: 'aframe', pal: 6, on: 'coast', at: .5, side: -1 }, { v: 'bungalow', pal: 5, on: 'coast', at: .69, side: -1 }, { v: 'tall', pal: 0, on: 'coast', at: .83, side: -1 }, { v: 'cottage', pal: 2, x: -10, z: 2.6, rot: -86 }, { v: 'saltbox', pal: 1, on: 'coast', at: .06, side: -1, set: 2 }],
    landmarks: [{ k: 'lighthouse', x: -21.5, z: -20, rot: 150 }], hill: { on: 'coast', at: .92, side: -1, r: 6, target: 2.4 }, items: ['lantern', 'boot', 'umbrella'], spawn: { on: 'coast', at: .97 },
    art: { paint: [['coast', .33, 'whale'], ['coast', .62, 'anchor']], cross: [['coast', .47]] }, trees: { inner: 13, kinds: ['pineC', 'pineS', 'pineB', 'bareB'] }, dress: { barrel: 3, crate: 3, rock: 5 },
  },
  { // the railway crosses town, on time
    id: 'the-415', name: 'The 4:15', n: 5, seed: 55, size: 72, depth: .5, nightLength: 170, snowfall: .35, wind: .45, lamp: 'lampC',
    streets: [{ id: 'loop', w: 5.8, closed: true, pts: [[-9, 20], [7, 21], [18, 16], [18.5, 5], [15, -3], [18.5, -11], [14, -20.5], [0, -21.5], [-14, -20.5], [-19, -11.5], [-15, -3], [-18.5, 5], [-19, 15]] }],
    track: { z: -3, first: 26, every: 55, crossings: [{ x: 15, w: 5.8 }, { x: -15, w: 5.8 }] },
    homes: [{ v: 'gambrel', pal: 4, on: 'loop', at: .03, side: 1 }, { v: 'turret', pal: 6, x: -.5, z: 9.2, rot: 180 }, { v: 'tall', pal: 1, on: 'loop', at: .24, side: 1 }, { v: 'duplex', pal: 3, on: 'loop', at: .485, side: 1, set: 1.7 }, { v: 'cottage', pal: 2, on: 'loop', at: .66, side: 1 }, { v: 'bungalow', pal: 5, on: 'loop', at: .875, side: 1 }],
    landmarks: [{ k: 'station', x: 0, z: -10.6, rot: 180 }], hill: { on: 'loop', at: .165, side: 1, r: 6, target: 2.6 }, items: ['train', 'trumpet', 'umbrella'], spawn: { on: 'loop', at: .985 },
    art: { cross: [['loop', .52]], paint: [['loop', .1, 'bike'], ['loop', .8, 'arrow']] }, trees: { inner: 14 }, dress: { bench: 3, crate: 2 },
  },
  { // parked cars asleep in the drifts, chalk drawings waiting under the street
    id: 'cul-de-sac', name: 'Juniper Close', n: 6, seed: 66, size: 66, depth: .55, nightLength: 185, snowfall: .35, wind: .3, lamp: 'lampB',
    streets: [{ id: 'close', w: 6, pts: [[4, 23], [3, 14], [-2, 7], [-1, -2]] }, { id: 'spur', w: 5.8, pts: [[-2, 7], [-9, 8], [-15, 5]] }, { id: 'd1', w: 3.6, sharp: true, drive: true, pts: [[6.4, -13.2], [12.8, -15]] }, { id: 'd2', w: 3.6, sharp: true, drive: true, pts: [[-8, -13], [-14.5, -13.8]] }, { id: 'd3', w: 3.6, sharp: true, drive: true, pts: [[1.4, 10.2], [9, 9.6]] }],
    areas: [{ shape: 'circle', x: -1, z: -10, r: 9.2, surface: 'asphalt', kerb: true }, { shape: 'circle', x: -1, z: -10, r: 2.9, surface: 'grass', off: true, island: true }, { shape: 'circle', x: -16.5, z: 4.6, r: 6, surface: 'asphalt', kerb: true }],
    homes: [{ v: 'saltbox', pal: 3, x: -1.2, z: -24.6, rot: 180 }, { v: 'gambrel', pal: 4, x: 13, z: -7.4, rot: -96 }, { v: 'cottage', pal: 6, x: -15.4, z: -7.2, rot: 100 }, { v: 'bungalow', pal: 2, x: 12.4, z: 4.4, rot: -88 }, { v: 'aframe', pal: 1, x: -26.2, z: 4, rot: 92 }, { v: 'turret', pal: 7, x: -10.2, z: 16.2, rot: 0 }],
    landmarks: [{ k: 'school', x: 16.5, z: -21.5, rot: 200, with: 0 }], hill: { on: 'close', at: .12, side: 1, r: 6, target: 2.7 }, items: ['teddy', 'sled', 'drum'], spawn: { on: 'close', at: .06 },
    props: [{ k: 'snowman', x: -1, z: -10, s: 1.35 }, { k: 'carA', x: 17.2, z: -15.9, rot: 76 }, { k: 'carB', x: -19, z: -14.4, rot: 95 }, { k: 'carC', x: 13.4, z: 9.4, rot: 94 }, { k: 'carB', x: 6.6, z: 3.6, rot: 8 }, { k: 'carC', x: -7, z: 13, rot: 92 }, { k: 'carA', x: -21.4, z: 11.4, rot: 40 }],
    art: { chalk: [['dino', 'at', 4.6, -13], ['rocket', 'at', -6.6, -6.4], ['sun', 'at', -17, 2.6], ['whale', 'at', -15.6, 7], ['cat', 'at', 1.6, -3.8], ['heart', 'at', -4.6, -15.6], ['house', 'at', 4.6, -6.4]], hop: [['close', .42]] }, trees: { inner: 12 }, dress: { snowman: 4, bin: 3, hydrant: 2, letterbox: 2 },
  },
  { // hard snow and wind; streets fill up again
    id: 'clock-tower', name: 'Clock Tower', n: 7, seed: 77, size: 72, depth: .55, nightLength: 200, snowfall: 1, wind: 1, drift: 1.8, lamp: 'lampA',
    streets: [{ id: 'ring', w: 5.5, closed: true, pts: oval(0, -1, 18.8, 14.8, 12, .05, i => [.0, .03, -.02, .05, 0, .03, -.03, .04, 0, .03, -.03, .02][i]) }, { id: 'south', w: 5.4, pts: [[0, 13.5], [0, 7]] }, { id: 'west', w: 5.4, pts: [[-18.8, 0], [-7, 1]] }, { id: 'east', w: 5.4, pts: [[7, 1], [18.8, 0]] }],
    areas: [{ shape: 'circle', x: 0, z: 1, r: 7.6, surface: 'cobble', own: 'clocktower', mosaic: 'star' }],
    homes: [{ v: 'tall', pal: 2, on: 'ring', at: .03, side: -1 }, { v: 'bungalow', pal: 6, on: 'ring', at: .16, side: -1 }, { v: 'duplex', pal: 0, on: 'ring', at: .3, side: -1 }, { v: 'gambrel', pal: 4, on: 'ring', at: .43, side: -1, set: 2.6 }, { v: 'cottage', pal: 5, on: 'ring', at: .7, side: -1 }, { v: 'turret', pal: 1, on: 'ring', at: .87, side: -1 }],
    landmarks: [{ k: 'clocktower', x: 0, z: -1.6, rot: 180 }], hill: { on: 'ring', at: .6, side: -1, r: 6.4, target: 2.8 }, items: ['globe', 'mitten', 'lantern'], spawn: { on: 'ring', at: .57, flip: true },
    garlands: [[-8.6, 8, 8.6, 8, 'bulbs', 4]], art: { cross: [['south', .6], ['west', .82], ['east', .18]] }, trees: { inner: 13 }, dress: { bench: 4 },
  },
  { // everything, under more than a metre of it
    id: 'the-big-one', name: 'The Big One', n: 8, seed: 88, size: 88, stretch: 15, depth: .9, nightLength: 270, snowfall: .55, wind: .6, drift: .8, lamp: 'lampC',
    streets: [{ id: 'ring', w: 5.8, closed: true, pts: [[0, 23], [13, 22.6], [24.5, 16], [27, 3], [23.5, -11], [13.5, -19.5], [0, -21.5], [-13.5, -19.5], [-24, -11.5], [-27, 2], [-24.5, 15.5], [-12.5, 22.6]] }, { id: 'high', w: 5.6, pts: [[-26.6, 2], [-17, 0], [-7, 2.4], [7, 2.4], [17, 0], [26.8, 2]] }],
    areas: [{ shape: 'circle', x: 0, z: 2.4, r: 7, surface: 'cobble', own: 'clocktower', mosaic: 'star' }],
    homes: [{ v: 'tall', pal: 1, on: 'ring', at: .19, side: 1 }, { v: 'gambrel', pal: 4, on: 'ring', at: .315, side: 1 }, { v: 'turret', pal: 7, on: 'ring', at: .43, side: 1 }, { v: 'aframe', pal: 5, on: 'ring', at: .565, side: 1 }, { v: 'duplex', pal: 3, on: 'ring', at: .69, side: 1 }, { v: 'cottage', pal: 2, on: 'ring', at: .82, side: 1 }, { v: 'bungalow', pal: 6, x: 11.4, z: 12.6, rot: 178 }, { v: 'saltbox', pal: 0, x: -12, z: 12.4, rot: 182 }],
    landmarks: [{ k: 'fountain', x: 0, z: 2.4, with: 'clocktower' }, { k: 'school', x: -13, z: -9.2, rot: 180 }, { k: 'clocktower', x: 0, z: -11.4, rot: 180 }, { k: 'bakery', x: 12.4, z: -8.2, rot: 180 }], hill: { on: 'ring', at: .025, side: 1, r: 6.8, target: 3.5 }, items: ['globe', 'trumpet', 'train'], spawn: { on: 'ring', at: .955 },
    garlands: [[-7.4, -5.4, 7.4, -5.4, 'bulbs', 4.2], [-7.6, 9.9, 7.6, 9.9, 'flags', 4]], art: { cross: [['high', .26], ['high', .74], ['ring', .06]], chalk: [['dino', .4, 1], ['rocket', .74, -1]], paint: [['ring', .15, 'bike']] }, trees: { inner: 24 }, dress: { bench: 5, bin: 3, hydrant: 2, letterbox: 2, snowman: 3 },
  },
];

/** No clock, a bit of everything. */
export const SNOW_DAY = {
  id: 'snow-day', name: 'Snow Day', seed: 303, size: 76, depth: .7, nightLength: 1e6, snowfall: .5, wind: .35, lamp: 'lampB', dawn: .3,
  streets: [{ id: 'eight', w: 6, closed: true, pts: [[0, 1], [9, 9], [20, 8], [24, -3], [18, -13], [8, -10], [0, 1], [-8, 11], [-19, 12], [-25, 2], [-20, -11], [-8, -10]] }, { id: 'ramp', w: 4.8, pts: [[15.4, 1], [15.4, 8]] }],
  areas: [{ shape: 'pond', x: 15.4, z: -2.2, rx: 5, rz: 4.8, wobble: .08, surface: 'ice', own: 'gazebo', pond: true }],
  homes: [{ v: 'aframe', pal: 1, on: 'eight', at: .17, side: 1 }, { v: 'gambrel', pal: 4, on: 'eight', at: .335, side: 1 }, { v: 'cottage', pal: 2, on: 'eight', at: .74, side: -1 }, { v: 'tall', pal: 6, on: 'eight', at: .87, side: -1 }, { v: 'saltbox', pal: 0, x: -15.6, z: 0, rot: 180 }],
  landmarks: [{ k: 'gazebo', x: 31, z: 3 }], hill: { x: -12.5, z: 24, r: 7.5, target: 5 }, items: ['sled', 'duck', 'globe'], spawn: { on: 'eight', at: .52 }, art: { chalk: [['dino', .3, 1], ['sun', .7, -1]], fish: true }, trees: { inner: 20 }, dress: { snowman: 4 },
};

/* ---------- title: NIGHT PLOW ploughed through a snowfield, the truck still at the end of the W ---------- */
function carve(h0, P, D) {
  const N = P.N, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), cell = N / P.size; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
  const line = (s, x0, x1, base, H, gap) => { g.font = '800 100px Overpass, "Arial Black", sans-serif'; const w = [...s].map(q => g.measureText(q).width), k = (x1 - x0 - gap * (s.length - 1)) / w.reduce((a, b) => a + b, 0); let x = x0; [...s].forEach((q, i) => { g.save(); g.translate(N / 2 + x * cell, N / 2 + base * cell); g.scale(k * cell, H / 71 * cell); g.fillText(q, 0, 0); g.restore(); x += w[i] * k + gap; }); };
  line('NIGHT', -11.6, 11.7, -.8, 7, 1.15); line('PLOW', -11.4, 11.9, 9.2, 7, 1.25); g.fillRect(N / 2 - 10.55 * cell, N / 2 + 8.6 * cell, 1.6 * cell, 40 * cell); // the way in, down from the P
  const a = g.getImageData(0, 0, N, N).data, cut = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) cut[i] = a[i * 4 + 3] > 110 ? 1 : 0; const thin = P.distance(cut); for (let i = 0; i < N * N; i++) if (thin[i] < .25) cut[i] = 1; const d = P.distance(cut); // one cell bolder
  for (let i = 0; i < N * N; i++) { const [x, z] = P.cell(i), n = noise2(x * 1.7 + 5, z * 1.7), m = noise2(x * .7, z * .7 + 30); if (cut[i]) { P.surface[i] = 1; P.road[i] = 1; h0[i] = m > .74 ? .035 * n : .004; } else if (d[i] < 2.4) { const q = d[i]; h0[i] = Math.max(.1, Math.min(h0[i], D * 1.05) + .5 * (.45 + 1.1 * n) * Math.exp(-(((q - .55) / .5) ** 2)) ); h0[i] = Math.min(h0[i], .08 + q * 1.9); } }
}
export const TITLE = {
  id: 'title', name: 'Night Plow', seed: 909, size: 68, depth: .55, nightLength: 1e6, snowfall: .35, wind: .3, streets: [], stakes: false, lampEvery: 0, lamp: 'lampA', dimLamps: .3, asphalt: true,
  homes: [{ v: 'cottage', pal: 3, x: -13, z: -18, rot: 172 }, { v: 'turret', pal: 6, x: -2.6, z: -20, rot: 182 }, { v: 'tall', pal: 1, x: 7, z: -19.4, rot: 180 }, { v: 'gambrel', pal: 4, x: 16, z: -17.6, rot: 192 }], lamps: [{ x: -14.4, z: -6 }, { x: 14.6, z: -9.4 }, { x: 15, z: 11.6 }],
  props: [{ k: 'pineA', x: -8, z: -12.6 }, { k: 'pineS', x: 2.4, z: -12.4 }, { k: 'pineB', x: 11.6, z: -13 }, { k: 'pineC', x: -16.4, z: 1 }, { k: 'pineS', x: 16.4, z: 2.4 }, { k: 'pineA', x: -14.6, z: 14.6 }, { k: 'pineB', x: 8.4, z: 15.4 }, { k: 'pineS', x: -4, z: 14 }, { k: 'pineC', x: 15.8, z: 18 }, { k: 'snowman', x: 13.4, z: 14.6, rot: 200 }],
  hill: null, items: [], spawn: { x: 11.5, z: 1.5, h: .16 }, view: { x: .1, z: 4.4, yaw: 0, pitch: 58 * Math.PI / 180, w: 27, h: 32, word: { x: .4, z: .8, w: 26.4, h: 16.6 }, moon: [.5, .7, .5] }, dress: { bench: 0, bin: 0, hydrant: 0, letterbox: 0, signpost: 0, snowman: 0, logs: 0, rock: 0 }, trees: { inner: 0, rim: 2 }, sculpt: carve, critters: ['fox'],
  /** The letters need the sign face: wait for this before building the title. */
  ready: () => document.fonts?.load ? document.fonts.load('800 64px Overpass', 'NIGHT PLOW').catch(() => {}) : Promise.resolve(),
};

/* ---------- tonight's snowfall: a new town every day ---------- */
const A = ['Alder', 'Birch', 'Candle', 'Copper', 'Finch', 'Hazel', 'Kettle', 'Larch', 'Marble', 'Otter', 'Pepper', 'Quill', 'Rowan', 'Saddle', 'Thistle', 'Willow', 'Wren', 'Clover', 'Bramble', 'Lantern', 'Badger', 'Button', 'Cobble', 'Ember', 'Fern', 'Heron', 'Juniper', 'Mitten', 'Nettle', 'Plum', 'Robin', 'Sparrow', 'Tansy', 'Walnut'], B = ['Row', 'Lane', 'Hill', 'Street', 'Corner', 'Bend', 'Close', 'Green', 'Rise', 'Yard', 'Way', 'Hollow', 'Mews', 'Court'];
const LOST = ['mitten', 'sled', 'gnome', 'teddy', 'boot', 'trumpet', 'lantern', 'train', 'duck', 'umbrella', 'drum', 'globe'], LOTS = { bakery: 4.4, school: 5.3, fountain: 2.6, clocktower: 4.6, gazebo: 2.8, greenhouse: 3.9, lighthouse: 5.6, station: 5.9 };
/** The shapes a town can take. S is half its width, r a seeded random, jog(v) a small nudge. Each returns streets, areas and landmarks; homes, hill and cars find their own places after. */
const ringOf = (S, r) => { const rx = S - 15.6 - r() * 1.5, rz = S - 18 - r() * 1.5, wob = Array.from({ length: 10 }, () => (r() - .5) * .11); return { rx, rz, ring: { id: 'ring', w: 5.8, closed: true, pts: oval(0, -2, rx, rz, 10, r() * .5, i => wob[i]) } }; };
const LAYOUTS = {
  pond(S, r, pick, M) { const { rx, rz, ring } = ringOf(S, r), k = pick(M.pondside || ['gazebo', 'greenhouse']), px = rx * .47, pz = rz * .4, q = k === 'gazebo' ? 2.6 : 3.3, P = smoothPath(ring.pts, true).pts; let best = null, low = -9; // the pavilion stands on the bank wherever the street leaves it most room
    for (let i = 0; i < 28; i++) { const t = i / 28 * TAU, s = Math.sin(t), c = -Math.cos(t), e = 1 / Math.hypot(s / px, c / pz) + q - .5, x = s * e, z = -1.6 + c * e; if (c > .5 && Math.abs(x) < q + 4) continue; const d = Math.min(...P.map(p => Math.hypot(p[0] - x, p[1] - z))) - 2.9 - q + r() * .3; if (d > low) { low = d; best = [x, z]; } }
    if (low < .3) return null; return { on: 'ring', streets: [ring, { id: 'ramp', w: 5, pts: [[0, 1], [0, rz - 2]] }], areas: [{ shape: 'pond', x: 0, z: -1.6, rx: px, rz: pz, wobble: .08, surface: 'ice', own: k, pond: true }], landmarks: [{ k, x: best[0], z: best[1], rot: 180 }] }; },
  square(S, r, pick, M) { const { rx, rz, ring } = ringOf(S, r), k = pick(M.landmarks); return { on: 'ring', streets: [ring, { id: 'south', w: 5.4, pts: [[0, 4], [0, rz - 2]] }, { id: 'west', w: 5.4, pts: [[-5, -1], [-rx, -1.6]] }], areas: [{ shape: 'circle', x: 0, z: -1, r: 7, surface: 'cobble', own: k, mosaic: pick([true, 'star']) }], landmarks: [{ k, x: 0, z: k === 'fountain' ? -1 : -3.4, rot: 180 }] }; },
  cross(S, r, pick) { const { rx, rz, ring } = ringOf(S, r); return { on: 'ring', streets: [ring, { id: 'cross', w: 5.8, pts: [[-rx, -2], [-rx * .4, 1.5 - r() * 3], [rx * .4, -5 + r() * 3], [rx, -2]] }], landmarks: [{ k: pick(['bakery', 'school']), x: 0, z: -rz * .52 - 3, rot: 180 }] }; },
  coast(S, r, pick, M, jog) { const k = S / 34; return { on: 'coast', sea: true, still: true, paint: ['whale', 'anchor'], streets: [{ id: 'coast', w: 5.8, closed: true, pts: [[6, 21], [-9, 20], [-19.5, 12], [-20.5, 0], [-15, -11], [-3, -15], [9, -13.5], [14.5, -4], [9.5, 5], [13, 14]].map(([x, z]) => [x * k + jog(1.6), z * k + jog(1.6)]) }], landmarks: [{ k: 'lighthouse', x: -S + 12.5, z: -S + 14, rot: 150 }] }; },
  rail(S, r, pick, M, jog) { const k = S / 36, x = 15 * k + .35, z = -3; return { on: 'loop', paint: ['bike', 'arrow'], streets: [{ id: 'loop', w: 5.8, closed: true, pts: [[-9, 20], [7, 21], [18, 16], [17.4, 5], [15, -3], [17.4, -11], [14, -20.5], [0, -21.5], [-14, -20.5], [-17.4, -11], [-15, -3], [-17.4, 5], [-18, 15]].map(([a, b]) => Math.abs(b) < 12 ? [a * k, b] : [a * k + jog(1.6), b * k + jog(1.6)]) }], track: { z, first: 24 + r() * 8, every: 50 + r() * 10, crossings: [{ x, w: 5.8 }, { x: -x, w: 5.8 }] }, landmarks: [{ k: 'station', x: jog(4), z: z - 7.6, rot: 180 }] }; },
  close(S, r, pick, M, jog) { const e = jog(2), f = jog(2); return { on: 'close', open: .07, cars: 4, paint: ['bike'], props: [{ k: 'snowman', x: -1, z: -10 + e, s: 1.35 }], streets: [{ id: 'close', w: 6, pts: [[4 + f, S - 9], [3 + f, 14], [-1.5, 7], [-1, -2 + e]] }, { id: 'spur', w: 5.8, pts: [[-1.5, 7], [-8, 8], [-14, 5]] }, { id: 'bend', w: 5.8, pts: [[-1, -10 + e], [9, -12 + e], [16.5, -8]] }], areas: [{ shape: 'circle', x: -1, z: -10 + e, r: 9.2, surface: 'asphalt', kerb: true }, { shape: 'circle', x: -1, z: -10 + e, r: 2.9, surface: 'grass', off: true, island: true }, { shape: 'circle', x: -16.5, z: 4.6, r: 6, surface: 'asphalt', kerb: true }, { shape: 'circle', x: 18, z: -6, r: 5.6, surface: 'asphalt', kerb: true }], landmarks: [] }; },
  twin(S, r, pick, M, jog) { const k = S / 37.5; return { on: 'eight', streets: [{ id: 'eight', w: 5.8, closed: true, pts: [[0, 1], [9, 9], [20, 8], [24, -3], [18, -13], [8, -10], [0, 1], [-8, 11], [-19, 12], [-25, 2], [-20, -11], [-8, -10]].map(([x, z]) => x ? [x * k * .93 + jog(1.2), z * k + jog(1.2)] : [x, z]) }], landmarks: [{ k: pick(['gazebo', 'greenhouse']), x: 14.4 * k, z: -1.6, rot: 180 }] }; },
  lane(S, r, pick, M, jog) { return { on: 'lane', open: .045, streets: [{ id: 'lane', w: 6, pts: [[-S + 13, S - 12], [2, S - 13], [S - 16, S - 16], [S - 14, 6], [4, 1.5], [-S + 18, 1], [-S + 14, -11], [-7, -S + 20], [S - 16, -S + 19]].map(([x, z]) => [x + jog(1.8), z + jog(1.8)]) }], landmarks: [{ k: pick(['school', 'bakery']), on: 'lane' }] }; },
};
export const LAYOUT_NAMES = Object.keys(LAYOUTS);
/** Seeded by a date string and dressed by its month (season.js). buildLevel checks the result and calls reroll() if any rule fails, so the town is always playable. */
export function makeDaily(date, attempt = 0) {
  let def = null; for (let k = attempt; !def && k < attempt + 60; k++) { def = plot(date, k); if (def) def.reroll = k < 40 ? () => makeDaily(date, k + 1) : null; }
  return def || plot(date, 0, true); // sixty misses in a row has never happened; the plain crossroads always has room
}
/** The town's name on its own, for lists. */
export const dailyName = (date, day = mulberry32(hashString('day' + date))) => { const a = A[day() * A.length | 0]; return `${a} ${B[day() * B.length | 0]}`; };
function plot(date, attempt, sure) {
  const month = monthIndex(date), M = MONTHS[month], seed = hashString('snow' + date + (attempt || '')), r = mulberry32(seed), day = mulberry32(hashString('day' + date)), pick = (a, q = r) => a[q() * a.length | 0], between = ([a, b]) => a + r() * (b - a), jog = v => (r() - .5) * v;
  const name = dailyName(date, day), bag = Object.entries(M.layouts).flatMap(([k, n]) => Array(n).fill(k)), layout = sure ? 'cross' : pick(bag, day), items = LOST.map(k => [day() - (M.items.includes(k) ? .45 : 0), k]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(q => q[1]); // name, shape and lost things depend on the date alone, so a reroll never changes them
  const size = (layout === 'rail' || layout === 'twin' ? 72 : 68) + (r() * 2 | 0) * 4, S = size / 2, T = LAYOUTS[layout](S, r, pick, M, jog); if (!T) return null; const flip = !T.still && r() < .5 ? -1 : 1, turn = o => ({ ...o, ...(o.x != null && { x: o.x * flip }), ...(o.rot != null && { rot: o.rot * flip }) });
  const streets = T.streets.map(s => ({ ...s, pts: s.pts.map(([x, z]) => [x * flip, z]) })), areas = (T.areas || []).map(turn), props = (T.props || []).map(turn), track = T.track, kinds = ['saltbox', 'tall', 'aframe', 'cottage', 'bungalow', 'duplex', 'gambrel', 'turret'].map(k => [r(), k]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
  // every place beside a street, and how much room there is round it
  const roads = streets.map(s => ({ ...s, ...smoothPath(s.pts, s.closed, s.sharp) })), lots = [], span = a => a.r || Math.max(a.rx, a.rz) * 1.06, main = roads.find(s => s.id === T.on);
  const room = (x, z) => { let d = 99; for (const s of roads) for (const p of s.pts) d = Math.min(d, Math.hypot(p[0] - x, p[1] - z) - s.w / 2); for (const a of areas) if (!a.off) d = Math.min(d, Math.hypot(a.x - x, a.z - z) - span(a)); return d; };
  const clear = (x, z, q, edge = .6) => Math.max(Math.abs(x), Math.abs(z)) < S - q - edge && (!T.sea || x > -S + q + 5) && (!track || Math.abs(z - track.z) > q + 2.2) && lots.every(o => Math.hypot(o.x - x, o.z - z) > o.r + q);
  const beside = (off, q, keep, from = roads) => { const out = []; for (const s of from) for (let i = 0; i < s.pts.length - 1; i += 2) { const at = i / (s.pts.length - 1), p = along(s, at); for (const side of [-1, 1]) { const n = p.h + side * Math.PI / 2, d = s.w / 2 + off, x = p.x + Math.sin(n) * d, z = p.z - Math.cos(n) * d; if (clear(x, z, q, keep.edge) && room(x, z) > keep.road) out.push({ on: s.id, at, side, x, z, h: p.h }); } } return out; };
  const landmarks = []; for (const o of T.landmarks) { const l = turn(o), q = LOTS[l.k]; if (l.on) { const c = pick(beside(2.1 + 3, q, { road: 3.6 })); if (!c) return null; l.at = c.at; l.side = c.side; l.x = c.x; l.z = c.z; } lots.push({ x: l.x, z: l.k === 'station' ? l.z + 1.3 : l.z, r: q }); landmarks.push(l.on ? { k: l.k, on: l.on, at: l.at, side: l.side } : l); }
  // the hill first, it needs the most room; the plow starts a little way off, facing it
  const R0 = 5.7, start = T.open ? along(main, T.open) : null; let H = beside(.9 + R0, R0, { road: R0 + .25, edge: -.1 }, [main]); if (start) H = H.filter(c => { const d = Math.hypot(c.x - start.x, c.z - start.z); return d > 9 && d < 30; }); if (!H.length) return null;
  const h = pick(H), way = r() < .5 ? -1 : 1, spawn = T.open ? { on: T.on, at: T.open } : { on: T.on, at: (h.at + way * 10 / main.len + 1) % 1, flip: way > 0 }, sp = along(main, spawn.at); lots.push({ x: h.x, z: h.z, r: R0 + .4 });
  // homes spread out as far from each other as the streets allow; round a turning circle they face its middle
  const spots = beside(2.1 + 3, 4.1, { road: 3.5, edge: .4 }, roads.filter(s => s.w > 5)); for (const a of areas) if (a.kerb && !a.off) for (let i = 0; i < 24; i++) { const n = i / 24 * TAU, d = a.r + 5.1, x = a.x + Math.sin(n) * d, z = a.z - Math.cos(n) * d; if (clear(x, z, 4.1, .4) && room(x, z) > 3.5) spots.push({ x, z, rot: n * 180 / Math.PI + 180 }); }
  const homes = [], sat = [], want = 6; while (homes.length < want) { let best = null, low = 8.4; for (const c of spots) { if (Math.hypot(c.x - sp.x, c.z - sp.z) < 7) continue; const d = Math.min(30, ...sat.map(o => Math.hypot(o.x - c.x, o.z - c.z))); if (d < 8.4) continue; const v = d + r() * 5; if (v > low) { low = v; best = c; } } if (!best) break; sat.push(best); const i = homes.length, o = { v: kinds[i], pal: M.pal[(i + seed) % M.pal.length] }; homes.push(best.on ? { ...o, on: best.on, at: best.at, side: best.side } : { ...o, x: best.x, z: best.z, rot: best.rot }); }
  if (homes.length < 5 && !sure) return null; for (const c of sat) lots.push({ x: c.x, z: c.z, r: 4.3 });
  for (let i = 0, n = (M.cars || 0) + (T.cars || 0); i < n; i++) { const c = pick(beside(1.35, 1.9, { road: 1.2 }).filter(c => Math.hypot(c.x - sp.x, c.z - sp.z) > 7)); if (!c) break; props.push({ k: pick(['carA', 'carB', 'carC']), x: c.x, z: c.z, rot: c.h * 180 / Math.PI + jog(14) }); lots.push({ x: c.x, z: c.z, r: 3 }); }
  const garlands = []; if (M.garland) for (let i = 0, t = 0; i < M.garland[1] && t < 40; t++) { const s = pick(roads.filter(q => q.w > 5)), p = along(s, r()), d = s.w / 2 + .75, ends = [-1, 1].map(q => [p.x + Math.cos(p.h) * d * q, p.z + Math.sin(p.h) * d * q]); if (Math.hypot(p.x - sp.x, p.z - sp.z) < 6 || ends.some(([x, z]) => !clear(x, z, .5) || room(x, z) < .6)) continue; garlands.push([...ends[0], ...ends[1], M.garland[0], 4]); for (const [x, z] of ends) lots.push({ x, z, r: 1.5 }); lots.push({ x: p.x, z: p.z, r: 5 }); i++; }
  const depth = between(M.depth), len = roads.reduce((n, s) => n + s.len, 0) + areas.reduce((n, a) => n + (a.off ? -1 : 1) * Math.PI * (a.r || a.rx) * (a.r || a.rz) / 5.8, 0), target = Math.round((1.9 + depth * 1.4) * 10) / 10, art = { chalk: Array.from({ length: 2 + (M.chalkMore || 0) }, (_, i, n = 2 + (M.chalkMore || 0)) => [pick(M.chalk), (i + .2 + r() * .6) / n, i % 2 ? -1 : 1]), fish: true, cross: [[T.on, r()]], hop: Array.from({ length: M.hop || 0 }, () => [T.on, r()]), paint: (T.paint || []).map(k => [T.on, r(), k]) };
  const def = { id: 'daily', name, date, month, layout, seed: seed % 9973 + 1, size, depth, nightLength: 165, snowfall: pick(M.fall), wind: between(M.wind), drift: between(M.drift), lamp: pick(M.lamps), lampColor: M.lampColor, mood: M.mood, streets, areas, landmarks, homes, props, garlands, items, art, trees: { inner: 14, ...M.trees }, dress: M.dress, critters: M.critters, spawn, hill: { on: h.on, at: h.at, side: h.side, r: R0, target } };
  if (T.sea) def.sea = true; if (track) def.track = track; if (M.lampEvery) def.lampEvery = M.lampEvery; if (M.moon) def.view = { moon: M.moon }; def.gold = goldFor(len, depth, homes.length, target); return def;
}
/** Gold goals from the size of the job, on the same scale as the measured nights in gold.js. */
const goldFor = (len, depth, homes, target) => ({ time: Math.round(Math.min(140, (.52 * len + 6 * (homes - 4)) * (1 + .6 * (depth - .42)) + 6)), hill: Math.round(target * 13.5) / 10, clean: 3 });
