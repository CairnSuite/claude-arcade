// AFTERGLOW lots: six nights composed by hand. export LOTS.
// Tuple helpers below keep the tables readable. Types are PROPS keys. Fronts face +z at h = 0; vehicles, cat and arrows face +x at h = 0.
// Backdrop buildings and "edge_*" furniture stand outside the half extents with r 0. Their emissive wants the lot's overall glow as wake.
// decals: every one has {kind,x,z,h} plus: bays {n,bw,l,head}, arrow {l,w}, text {text,size}, crossing {w,l}, manhole {r}, circle {r,lw,fill}, line {pts:[[x,z]..] or l, lw, dash}; colour {color:[r,g,b] linear, a}.
// tools/check-lots.mjs enforces the driving clearances.
// Per-lot play fields, read by src/sim (any lot may use any of them):
//   toys: any of ['projector', 'horses', 'fog', 'vents', 'snowballs'], the special toys of this lot
//     projector: nothing else needed (looks best with heart 'screen').   fog: nothing else needed.
//     horses: the lot's sleepers of type 'horse' (aim for 3) run loose; their x,z,h is where they go home. herd:[x,z] is where they start (optional).
//     vents: vents:[[x,z],..], 3 to 5 flat grates, radius 2, no solid within about 3.5 and 4 from the edge.
//     snowballs: toys of type 'snowball' in props (aim for 3, on open ground); surface is slippery when weather.kind is 'snow'.
//   skill: the third stamp: 'perfect' | 'eight' | 'great' | 'chain' | 'broom' (needs brooms > 0) | 'wakeAll' | 'scene' (projector) | 'horse' (horses) | 'vent' (vents) | 'snowman' (snowballs)
//   bouquet: fireflies to gather in one loop for the second stamp (5 to 8).   swift: seconds, the time to beat.   pace: multiplies the light each bloom gives (1).   A prop with lit:true starts awake.
const { PI, sin, cos } = Math, UP = -PI / 2, DOWN = PI / 2, LEFT = PI;
const R = { lamp: 0.4, vending: 0.95, phonebooth: 0.95, ticketbooth: 1.15, lanterns: 0.4, carts: 1.15, kiosk: 1.15, scooter: 1.05, coveredcar: 1.35, horse: 1.05, buoy: 0.9, telescope: 0.7, snowman: 0.95, mailbox: 0.65, gaspump: 0.75, dumpster: 1.45, bench: 0.85, bollard: 0.36, speaker: 0.28, tent: 3.4, stall: 1.95, container: 2.7, container2: 2.7, boat: 2.4, pots: 0.95, skylight: 1.85, vent: 0.6, acunit: 1.3, watertank: 1.9, antenna: 0.3, laundry: 0.3, chimney: 0.95, fir: 1.25, firTall: 1.6, firSmall: 0.75, sled: 0.6, logs: 1.1 };
const WAKE = { lanterns: 4, coveredcar: 2.4, carts: 2, horse: 1.8, ticketbooth: 1.8 };
const Z = (type, x, z, h = 0) => ({ type, x, z, h, sleeper: true, r: R[type], wakeR: WAKE[type] || 1.5 });   // sleeper
const D = (type, x, z, h = 0) => ({ type, x, z, h, sleeper: false, r: R[type] ?? 0, wakeR: 0 });               // solid scenery
const B = (type, x, z, h = 0) => ({ type, x, z, h, sleeper: false, r: 0, wakeR: 0 });                          // backdrop
const toys = (type, ...at) => at.map(([x, z, h = (x * 1.7 + z) % 6.28]) => ({ type, x, z, h, sleeper: false, r: 0, wakeR: 0 }));
const pud = (...a) => a.map(([x, z, r]) => ({ x, z, r }));
const CREAM = [0.62, 0.58, 0.48], YEL = [0.62, 0.38, 0.06], SKID = [0.004, 0.004, 0.005];
const ln = (pts, lw = 0.16, color = CREAM, a = 0.75, dash) => ({ kind: 'line', x: 0, z: 0, h: 0, pts, lw, color, a, ...(dash ? { dash } : {}) });
const arcPts = (cx, cz, r, a0, a1, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [cx + cos(a) * r, cz + sin(a) * r]; });
const skid = (cx, cz, r, a0, a1) => [ln(arcPts(cx, cz, r, a0, a1), 0.22, SKID, 0.5), ln(arcPts(cx, cz, r + 1, a0 + 0.06, a1 - 0.05), 0.2, SKID, 0.42)];
const star = (cx, cz, r1, r2, n, lw, color, a, rot = UP) => ln(Array.from({ length: n * 2 + 1 }, (_, k) => { const b = rot + k * PI / n, r = k % 2 ? r2 : r1; return [cx + cos(b) * r, cz + sin(b) * r]; }), lw, color, a);
const bays = (x, z, h, n, o = {}) => ({ kind: 'bays', x, z, h, n, bw: 3.1, l: 5.4, lw: 0.15, color: CREAM, a: 0.7, ...o });
const arrow = (x, z, h, o = {}) => ({ kind: 'arrow', x, z, h, l: 3.6, w: 1.2, color: CREAM, a: 0.62, ...o });
const text = (t, x, z, size = 2, h = 0, o = {}) => ({ kind: 'text', text: t, x, z, h, size, color: CREAM, a: 0.6, ...o });
const circle = (x, z, r, o = {}) => ({ kind: 'circle', x, z, h: 0, r, lw: 0.18, color: CREAM, a: 0.6, ...o });
const manhole = (x, z) => ({ kind: 'manhole', x, z, h: 0, r: 0.75 });
const hop = (x, z, h) => { const o = [], s = 1.25, c = cos(h), n = sin(h), at = (u, v) => [x + u * c - v * n, z + u * n + v * c]; let u = 0; for (const two of [0, 0, 1, 0, 1, 0]) { for (const v of two ? [-s / 2, s / 2] : [0]) o.push(ln([[u, v - s / 2], [u + s, v - s / 2], [u + s, v + s / 2], [u, v + s / 2], [u, v - s / 2]].map(q => at(...q)), 0.1, [0.6, 0.45, 0.4], 0.6)); u += s; } o.push(ln(arcPts(...at(u, 0), s, h - PI / 2, h + PI / 2, 12), 0.1, [0.6, 0.45, 0.4], 0.6)); return o; };

export const LOTS = [
  { // A shop on the edge of town, half past two. The very first lamp stands just off the car's nose.
    id: 'corner', swift: 70, name: 'Corner Store', half: [32, 30], skill: 'perfect', bouquet: 5, weather: { kind: 'rain', amount: 0.6, fog: 0.22, wind: [0.6, 0.15] },
    pal: { sky0: [0.003, 0.009, 0.013], sky1: [0.03, 0.036, 0.034], fog: [0.013, 0.022, 0.025], ambient: [0.02, 0.031, 0.036], asphalt: [0.038, 0.043, 0.046], puddle: 0.42,
      trail: [[0.578, 0.005, 0.027], [1, 0.068, 0.019], [1, 0.376, 0.027], [1, 0.855, 0.552]], flowers: [[0.807, 0.056, 0.159], [0.075, 0.33, 0.13], [1, 0.658, 0.063], [1, 0.922, 0.776]] },
    heart: { type: 'sign', x: 6, z: -11, h: 0, r: 1.6 }, spawn: { x: -11, z: 11, h: -0.08 }, brooms: 0, motes: 24, skyline: 'town',
    cat: { x: 25.5, z: 23.5, h: 2.5, name: 'Marmalade', coat: 'ginger' },
    props: [
      B('edge_corner', 0, 0), { ...B('store', -11, -34.6), lit: true }, D('gaspump', 15.5, -28.5), D('gaspump', 20, -28.5), D('dumpster', -30, -28, 0.1), D('bench', -30.6, 14, DOWN),
      { ...D('lamp', -15.5, 7.4, 0.5), lit: true }, Z('lamp', 0, 7.4, 0.5), Z('lamp', -23, -12, 0.3), Z('lamp', 25, 3, PI - 0.4), Z('vending', -8, -24), Z('phonebooth', 24, -16, -0.35), Z('carts', -14, 23, -0.25), Z('scooter', 11, 21, -0.7), Z('mailbox', -25, 3.5, 0.4),
      ...toys('cone', [-3.4, -14], [-4.6, -12.4], [-3, -11.2]), ...toys('crate', [-12.4, -25.6, 0.3], [-13.6, -25, 0.8]), ...toys('trashcan', [-17.6, -27.4], [28.6, -8]), ...toys('cart', [-20.5, 13, 0.7], [15, 9, 2.2]), ...toys('ball', [14, -20.5]),
    ],
    decals: [bays(-6.5, 25.4, 0, 9, { head: false }), bays(27.5, -4, DOWN, 3), bays(27.5, 11, DOWN, 3), { kind: 'crossing', x: -8.9, z: -27, h: 0, w: 6, l: 3.6, color: CREAM, a: 0.7 }, arrow(-14, -17.5, 0), arrow(-24, 13.5, UP), arrow(19, 14.5, LEFT), text('SLOW', -16, 2.4, 2.4, 0), text('EXIT', 27.4, 21, 1.9, 0),
      circle(6, -11, 2.6, { color: YEL, lw: 0.3, a: 0.7 }), circle(6, -11, 3.3, { color: YEL, lw: 0.12, a: 0.5 }), ln([[-31, -20.6], [31, -20.6]], 0.14, CREAM, 0.4, [1.6, 1.8]), ln([[-31, 17.6], [18, 17.6]], 0.14, CREAM, 0.4, [1.6, 1.8]), ln([[13, -29.4], [23, -29.4], [23, -24.6], [13, -24.6], [13, -29.4]], 0.2, YEL, 0.6), manhole(9, 2.5), manhole(-17, -7), ...skid(14, 3, 7, 1.9, 4.1), ...skid(-9, -4, 6, -0.6, 1.2)],
    puddles: pud([-6, 14.5, 2.6], [-3.4, 15.6, 1.7], [12.5, -5, 3.1], [15, -3.2, 2.2], [-17.5, -18.5, 2.8], [-15, -19.6, 1.8], [20, 25, 2.5], [-27, 21, 2.4], [25, -23.5, 2]),
  },
  { // Rows of parking sweep round the screen like ripples.
    id: 'drivein', swift: 68, name: 'The Drive-In', half: [40, 34], toys: ['projector'], skill: 'scene', bouquet: 6, weather: { kind: 'rain', amount: 0.34, fog: 0.18, wind: [0.25, 0.1] },
    pal: { sky0: [0.004, 0.006, 0.017], sky1: [0.042, 0.03, 0.034], fog: [0.019, 0.019, 0.03], ambient: [0.024, 0.026, 0.042], asphalt: [0.046, 0.043, 0.043], puddle: 0.34,
      trail: [[0.005, 0.195, 0.042], [0.2, 0.5, 0.016], [0.76, 0.8, 0.035], [0.922, 1, 0.631]], flowers: [[0.434, 0.042, 0.262], [1, 0.195, 0.1], [1, 0.584, 0.074], [1, 0.896, 0.672]] },
    heart: { type: 'screen', x: 0, z: -21, h: 0, r: 4.6 }, spawn: { x: -9, z: 13, h: -0.5 }, brooms: 0, motes: 32, skyline: 'field',
    cat: { x: 33.5, z: -26.5, h: 2.7, name: 'Popcorn', coat: 'calico' },
    props: [
      B('edge_drivein', 0, 0), B('snackbar', -25, -38.6), B('treeTall', 24, -39), B('tree', 28, -40.5), B('treeTall', 33, -39.4), B('tree', -37, -39), B('treeTall', -44, -22), B('tree', 45, -12),
      Z('coveredcar', 15.5, 4.5, UP - 0.42), Z('scooter', -21, 1, UP + 0.6), Z('lamp', -31, -19, 0.4), Z('lamp', 22, -19, PI - 0.4), Z('phonebooth', -34, 9, 0.45), Z('kiosk', -20.5, 23, 0.25), Z('ticketbooth', 30.5, 24, -0.4), Z('lanterns', 6, 25, 0.06),
      D('speaker', 0, -1.4), D('speaker', -11.6, -5.2, 0.55), D('speaker', 11.4, -5.4, -0.55), D('speaker', 27, -3.4, -0.9), D('speaker', -10.5, 8.4, 0.35), D('speaker', 6.8, 11.6, -0.2),
      ...toys('cone', [23, 27], [24, 25], [24.6, 22.8]), ...toys('trashcan', [-25.6, 26.5], [-14, -28]), ...toys('ball', [-3.5, 19.5], [-28.4, -7]), ...toys('crate', [-17, 27.5], [-15.9, 27, 0.9]), ...toys('cart', [35, 6, 1.2]),
    ],
    decals: [...[15.5, 20.5, 27, 32, 38.5, 43.5].map((r, i) => ln(arcPts(0, -21, r, 0.34 + (i > 3 ? 0.2 : 0), PI - 0.34 - (i > 3 ? 0.2 : 0)), i % 2 ? 0.14 : 0.2, i % 2 ? CREAM : YEL, 0.55)),
      ...[[15.5, 20.5, 9], [27, 32, 14], [38.5, 43.5, 15]].flatMap(([a, b, n], j) => Array.from({ length: n + 1 }, (_, k) => { const lo = 0.4 + (j > 1 ? 0.2 : 0), t = lo + (PI - 2 * lo) * k / n; return ln([[cos(t) * a, -21 + sin(t) * a], [cos(t) * b, -21 + sin(t) * b]], 0.12, CREAM, 0.42); })),
      arrow(35, 14, UP), arrow(-35.5, -4, DOWN), arrow(-30, 28, 0), text('IN', 35, 19.5, 2.4), text('SNACKS', -26.5, -28, 1.9), manhole(-4, -8), manhole(20, 14), ...skid(-24, 13, 6.5, 2.4, 4.6)],
    puddles: pud([-3, 5, 2.4], [-0.8, 6, 1.8], [22, -9, 2.6], [-27, -26, 2.9], [-24.4, -25, 1.9], [27, 12.5, 2.3], [-9.5, 28.5, 2.4], [36, -14, 2.1]),
  },
  { // Three horses that got off the carousel, and a street sweeper who never went home.
    id: 'fair', swift: 78, name: 'Fairground', half: [40, 36], toys: ['horses'], herd: [5, 9], skill: 'horse', bouquet: 7, weather: { kind: 'rain', amount: 0.55, fog: 0.2, wind: [-0.5, 0.2] },
    pal: { sky0: [0.007, 0.006, 0.013], sky1: [0.05, 0.029, 0.027], fog: [0.024, 0.018, 0.024], ambient: [0.03, 0.026, 0.036], asphalt: [0.047, 0.04, 0.041], puddle: 0.4,
      trail: [[0.451, 0.006, 0.078], [1, 0.078, 0.258], [1, 0.361, 0.195], [1, 0.855, 0.73]], flowers: [[0.539, 0.038, 0.028], [0.014, 0.451, 0.381], [1, 0.624, 0.042], [1, 0.965, 0.807]] },
    heart: { type: 'ferris', x: -9, z: -20, h: 0, r: 4.6 }, spawn: { x: -13, z: 14, h: -0.35 }, brooms: 1, motes: 32, skyline: 'fair',
    cat: { x: -33.5, z: -28.5, h: 0.5, name: 'Nickel', coat: 'grey' },
    props: [
      B('edge_fair', 0, 0), B('tent', -30, -42.5), B('tent', 13, -42), B('stall', 23.5, -39.6), B('stall', 30, -39.6), B('stall', -19, -39.8),
      Z('horse', 13.5, -7.5, 2.62), Z('horse', 26, -1.5, 4.3), Z('horse', 14.6, 6.3, 0.52), Z('ticketbooth', 1.5, 25, 0.1), Z('kiosk', -31, 4, 0.5), Z('lanterns', -21, 24, -0.25), Z('lamp', 28.5, -22, PI - 0.7), Z('lamp', 32, 22, PI + 0.2), Z('lamp', -29, -13, 0.4),
      D('bench', 38.6, 8, UP), D('stall', 18, 31.4, PI),
      ...toys('ball', [4, 14], [6.2, 16.4], [-22, -8], [31, 13]), ...toys('crate', [22.8, 28, 0.2], [13, 28.4, 0.7]), ...toys('trashcan', [-35, 13], [8, -29]), ...toys('cone', [-3, -29.5], [-1, -30], [1, -29.6]), ...toys('crate', [-26, 30.5, 0.5]),
    ],
    decals: [circle(18, -1, 13.5, { lw: 0.3, color: YEL, a: 0.5 }), circle(18, -1, 4.6, { lw: 0.2, color: YEL, a: 0.6 }), star(18, -1, 13.2, 4.8, 8, 0.16, CREAM, 0.5), star(-9, -20, 10.4, 7.6, 12, 0.18, [0.55, 0.2, 0.14], 0.6), circle(-9, -20, 10.9, { lw: 0.2, color: CREAM, a: 0.45 }),
      ...hop(-22, 11, 0.4), text('FUN', 1, 32.2, 3, 0), arrow(-4, 29, 0), arrow(8, 25, LEFT), ln(arcPts(0, 70, 62, -2.05, -1.1), 0.16, CREAM, 0.42, [1.4, 1.6]), ln(arcPts(0, 70, 57, -2.05, -1.1), 0.16, CREAM, 0.42, [1.4, 1.6]), manhole(2, 5), manhole(-20, -2), ...skid(-6, 6, 6, 2.6, 4.9)],
    puddles: pud([1, -8, 2.8], [3.2, -9.6, 2], [-15, 5, 2.3], [31, -11, 2.7], [22, 16.5, 2.6], [24.6, 18, 1.8], [-34, 30, 2.6], [-8, 31, 2.3], [35, 32, 2.2], [-26, -22, 2]),
  },
  { // Everything here is waiting for a tide. Wide mirrors on the quay.
    id: 'harbour', swift: 78, name: 'Harbour', half: [42, 34], toys: ['fog'], skill: 'great', bouquet: 7, weather: { kind: 'rain', amount: 0.95, fog: 0.62, wind: [1.1, 0.35] },
    pal: { sky0: [0.003, 0.009, 0.015], sky1: [0.02, 0.036, 0.042], fog: [0.017, 0.032, 0.038], ambient: [0.019, 0.034, 0.043], asphalt: [0.036, 0.044, 0.05], puddle: 0.66,
      trail: [[0.003, 0.156, 0.156], [0.01, 0.479, 0.352], [0.212, 0.871, 0.631], [0.823, 1, 0.922]], flowers: [[0.745, 0.06, 0.024], [1, 0.342, 0.025], [1, 0.745, 0.133], [0.905, 0.965, 1]] },
    heart: { type: 'lighthouse', x: 20, z: -18, h: 0, r: 3.1 }, spawn: { x: -6, z: 13, h: -0.25 }, brooms: 0, motes: 30, skyline: 'sea',
    cat: { x: -13, z: -27.5, h: 0.9, name: 'Kipper', coat: 'tux' },
    props: [
      B('edge_harbour', 0, 0), B('shed', -24, -38.6), B('pots', -16.5, -36.6, 0.3), D('boat', -4, -23, 0.12), D('container', -38.7, 13, DOWN), D('container2', -38.7, 18.9, DOWN), D('container2', -30.5, 30.4), D('pots', -21, -29.8, 0.4), D('bollard', 36, -10), D('bollard', 36, 12),
      Z('buoy', -29, -20, 0.4), Z('buoy', -17, -9), Z('buoy', 5, 1.5), Z('lamp', -26, 4, 0.5), Z('lamp', 24, 2, PI - 0.5), Z('telescope', 35.5, 1, -0.5), Z('kiosk', -15, 24, 0.2), Z('lanterns', 9, 24.5, -0.12), Z('mailbox', 31, 23, -0.5),
      ...toys('crate', [-32, 22.4, 0.3], [-31, 21.4, 0.9], [-32.6, 8.6, 0.1], [3.4, -26.5, 0.5]), ...toys('trashcan', [-19.4, 27.4]), ...toys('cone', [-38, -8], [-38.4, -6], [14, 31]), ...toys('ball', [16, 9], [-8, -14]), ...toys('cart', [-23, 18, 2.4]),
    ],
    decals: [ln([[-41, -29.6], [38, -29.6], [38, 33]], 0.42, YEL, 0.6), ln([[-41, -28.8], [37.2, -28.8], [37.2, 33]], 0.12, YEL, 0.45), ln([[-33, -32], [-33, 32]], 0.14, CREAM, 0.4, [2, 2]), ln([[-3, 33], [-3, 17], [14, 17]], 0.14, CREAM, 0.36, [2, 2]), text('NO 4', -26, 14.5, 3, 0), text('KEEP CLEAR', 20, -5.4, 1.7, 0, { color: YEL }), circle(20, -18, 6.4, { color: YEL, lw: 0.26, a: 0.55 }), circle(20, -18, 7.1, { color: YEL, lw: 0.1, a: 0.5 }), arrow(-28, -8, DOWN), arrow(26, 29, 0),
      ln([[-36, -26], [-12, -26], [-12, -31]], 0.16, CREAM, 0.4), manhole(-9, 3), manhole(29, 13), ...skid(-20, 14, 6, -0.4, 1.8), ...skid(12, 12, 7, 3.4, 5.2)],
    puddles: pud([-3, -6.5, 5.2], [2, -9, 3.4], [-22.5, -2.5, 3.2], [16.5, 14, 4.6], [21, 16.5, 3.4], [-25, 24.5, 3.6], [30.5, -23.5, 3.2], [-34, -13, 3], [33, 30, 2.6], [-5.5, 28, 3], [33.5, 8, 2.2]),
  },
  { // Above the noise. A balloon asleep on its pad between the water tank and the washing.
    id: 'rooftop', swift: 72, name: 'Rooftop', half: [36, 34], toys: ['vents'], vents: [[-6.5, 5.5], [20, 13], [-20, -14.5], [21, -16.5], [-19, 17.5]], skill: 'vent', bouquet: 8, pace: 0.75, weather: { kind: 'rain', amount: 0.24, fog: 0.3, wind: [0.9, -0.2] },
    pal: { sky0: [0.007, 0.007, 0.018], sky1: [0.075, 0.041, 0.028], fog: [0.029, 0.023, 0.03], ambient: [0.032, 0.029, 0.044], asphalt: [0.043, 0.042, 0.05], puddle: 0.38,
      trail: [[0.033, 0.065, 0.745], [0.078, 0.205, 1], [0.332, 0.527, 1], [0.871, 0.913, 1]], flowers: [[0.694, 0.037, 0.147], [1, 0.254, 0.045], [1, 0.687, 0.147], [1, 0.939, 0.823]] },
    heart: { type: 'balloon', x: 3, z: -9, h: 0, r: 2.1 }, spawn: { x: -12, z: 11, h: -0.2 }, brooms: 2, motes: 32, skyline: 'city',
    cat: { x: -29, z: 27.5, h: -0.6, name: 'Soot', coat: 'soot' },
    props: [
      B('edge_rooftop', 0, 0), D('watertank', 30.6, -28.6), D('skylight', -13, -28, 0), D('skylight', 21, 28.6, 0), D('acunit', -34, -16, DOWN), D('acunit', -34, -13, DOWN), D('vent', -21, -30.4), D('vent', 32.6, 8), D('chimney', 34.4, 13.5, DOWN), D('antenna', 32, -20),
      { ...B('laundry', -24.5, 31.5, 0) },
      Z('ticketbooth', 14.6, 3.5, -0.3), Z('telescope', -28, -25.6, UP), Z('telescope', 27, -9, -0.3), Z('lanterns', -20, -4, 0.35), Z('lanterns', 5.5, 24, -0.1), Z('lamp', 16, -24, PI - 0.5), Z('vending', -27, 9, 0.5), Z('kiosk', -11, 23.4, 0.15), Z('scooter', 27, 19.6, 2.3),
      ...toys('crate', [-30, -8.8, 0.2], [-16.5, -23.6, 0.6], [14, 28.4, 0.9]), ...toys('ball', [-2, 8], [22, -3]), ...toys('trashcan', [-6.5, 27.4], [28.8, 25.6]), ...toys('cone', [9, -20], [-4, -20.6], [-6.4, 0.4]),
    ],
    decals: [circle(3, -9, 9.6, { lw: 0.36, color: YEL, a: 0.6 }), circle(3, -9, 8.8, { lw: 0.12, color: YEL, a: 0.5 }), circle(3, -9, 3.6, { lw: 0.24, color: CREAM, a: 0.6 }), ...[0, 1, 2, 3].map(k => arrow(3 + cos(k * PI / 2 + PI / 4) * 6.3, -9 + sin(k * PI / 2 + PI / 4) * 6.3, k * PI / 2 + PI / 4 + PI, { l: 2.6, w: 1.1, color: YEL })), text('UP', 3, 3.4, 3, 0),
      ln([[-35, 15.6], [35, 15.6]], 0.1, [0.16, 0.16, 0.18], 0.55), ln([[-35, -19], [35, -19]], 0.1, [0.16, 0.16, 0.18], 0.55), ln([[-12, -33], [-12, 33]], 0.1, [0.16, 0.16, 0.18], 0.55), ln([[21, -33], [21, 33]], 0.1, [0.16, 0.16, 0.18], 0.55), ln([[-34, 32], [34, 32], [34, -32], [-34, -32], [-34, 32]], 0.16, YEL, 0.45, [1, 1]), ...hop(-3, 16.5, 0.15), manhole(-18, 17), ...skid(-13, -14, 5.5, 0.2, 2.2)],
    puddles: pud([-5, 14, 2.6], [-2.8, 13, 1.8], [16, -13, 2.8], [-22, -17.5, 2.9], [-20, -16, 2], [22, 9.5, 2.5], [-29.5, 18.5, 2.3], [8, 30.6, 2.2], [24, -25, 2]),
  },
  { // First tyre tracks of the year.
    id: 'snow', swift: 74, name: 'First Snow', half: [40, 38], toys: ['snowballs'], skill: 'snowman', bouquet: 8, pace: 1.35, weather: { kind: 'snow', amount: 0.7, fog: 0.26, wind: [0.35, 0.12] },
    pal: { sky0: [0.005, 0.01, 0.02], sky1: [0.036, 0.044, 0.058], fog: [0.026, 0.035, 0.05], ambient: [0.034, 0.045, 0.066], asphalt: [0.05, 0.055, 0.066], puddle: 0.18,
      trail: [[0.392, 0.13, 0.012], [0.807, 0.392, 0.014], [1, 0.745, 0.195], [1, 0.982, 0.888]], flowers: [[0.539, 0.014, 0.042], [0.027, 0.342, 0.105], [0.275, 0.651, 1], [1, 1, 1]] },
    heart: { type: 'pine', x: 2, z: -14, h: 0, r: 2.4 }, spawn: { x: -10, z: 14, h: -0.3 }, brooms: 0, motes: 30, skyline: 'forest',
    cat: { x: 32, z: -30.5, h: 2.4, name: 'Mittens', coat: 'siamese' },
    props: [
      B('edge_snow', 0, 0), B('cabin', -20, -43.5), B('firTall', -34, -43), B('fir', -30, -45), B('firTall', 4, -45), B('fir', 9, -43.5), B('firTall', 15, -44.5), B('firTall', 28, -44), B('fir', 34, -43), B('firTall', -45, -20), B('firTall', 45, -26), B('fir', 45, -8),
      D('fir', -37.9, -35.9), D('firSmall', -35.3, -36.9), D('fir', 38, 35.8), D('firSmall', 35.4, 36.9), D('firTall', -36, 34), D('logs', -29.5, -32.4, 0.1), D('sled', -8.6, -33.6, 0.5), D('bench', 38.7, 10, UP),
      Z('snowman', -20, -18, 0.35), Z('snowman', 20.5, 17, -0.4), Z('snowman', 12.2, 21.4, 0.3), Z('lamp', 0, 7, 0.4), Z('lamp', -31, 0, 0.3), Z('lamp', 28, -8, PI - 0.3), Z('mailbox', -22, 12, 0.5), Z('lanterns', -12, 27.4, 0.14), Z('kiosk', 21, -26, -0.35),
      ...toys('snowball', [-3.5, 13], [14.5, 3], [-13, -8]), ...toys('crate', [25.4, -30.6, 0.4], [26.6, -30, 0.1]), ...toys('cone', [-31, 14], [-32, 16]), ...toys('trashcan', [-15.6, -33]), ...toys('cart', [32, 24, 2.6]),
    ],
    decals: [circle(2, -14, 9.4, { lw: 0.2, color: CREAM, a: 0.35 }), arrow(-26, -8, UP), text('SLOW', 27, 4.5, 2.2), ln([[-39, 19.6], [39, 19.6]], 0.14, CREAM, 0.35, [1.8, 2]), manhole(9, -1), manhole(-14, 3), ...skid(8, 10, 6, 2.8, 4.8)],
    puddles: pud([-9, -4, 3.4], [-6, -5.4, 2.4], [30, -18, 2.6], [-28, 25, 3], [31, 28, 2.2]),
  },
];
