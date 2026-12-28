// Pocket Planet: every tunable and table in one place. No imports, no DOM.
export const TAU = Math.PI * 2;
export const SUN = -2.36;
export const N = 512;
export const STEP = 1 / 120;
export const SAVE_KEY = 'pocketplanet.v1';

export const ELEMENTS = ['clay', 'ice', 'ember', 'seed'];
export const COMPOUNDS = ['cloud', 'geode', 'meadow', 'reef', 'maple', 'snow'];
export const KINDS = [...ELEMENTS, ...COMPOUNDS, 'star'];
export const TIER_R = [0, 11, 15, 20, 27];

// unordered pairs of plain elements
export const RECIPES = { 'ember+ice': 'cloud', 'clay+ember': 'geode', 'clay+seed': 'meadow', 'ice+seed': 'reef', 'ember+seed': 'maple', 'clay+ice': 'snow' };
export const recipe = (a, b) => RECIPES[a < b ? a + '+' + b : b + '+' + a];

// what share of a rock's mass becomes ground (g) or water (w), and how it colours the clay
export const MATTER = {
  clay:  { g: 1.0, w: 0.0, pig: { clay: 1 } },
  ice:   { g: 0.88, w: 0.12, pig: { ice: 1 } },
  ember: { g: 1.0, w: 0.0, pig: { ember: 1 } },
  seed:  { g: 1.0, w: 0.0, pig: { seed: 1 } },
  cloud: { g: 0.88, w: 0.12, pig: { ice: 0.6, ember: 0.4 } },
  geode: { g: 1.0, w: 0.0, pig: { clay: 0.5, ember: 0.5 } },
  meadow:{ g: 1.0, w: 0.0, pig: { clay: 0.5, seed: 0.5 } },
  reef:  { g: 0.88, w: 0.12, pig: { ice: 0.5, seed: 0.5 } },
  maple: { g: 1.0, w: 0.0, pig: { ember: 0.5, seed: 0.5 } },
  snow:  { g: 0.85, w: 0.15, pig: { clay: 0.5, ice: 0.5 } },
  star:  { g: 0.9, w: 0.1, pig: { clay: 0.25, ice: 0.25, ember: 0.25, seed: 0.25 } },
};

export const NAMES = { clay: 'Clay', ice: 'Ice', ember: 'Ember', seed: 'Seed', cloud: 'Cloud', geode: 'Geode', meadow: 'Meadow', reef: 'Reef', maple: 'Maple', snow: 'Snow', star: 'Star' };

export const PLANET = { R0: 26, R1: 93, matter: 1.62 /* rock area -> planet area */ };
export const STAGES = [0, 0.15, 0.35, 0.6, 0.85];
export const STAGE_NAMES = ['Crumb', 'Pebble', 'Moonlet', 'Little World', 'Big World'];
export const OPENING = ['clay', 'ice', 'seed', 'seed', 'ice', 'ember']; // the first planet's first flicks: land, an ocean, green

export const FLIGHT = {
  maxPull: 130,            // css px (times the screen fit) for full power
  vc0: 188, vc1: 262,      // circular speed, crumb -> full grown
  vMin: 0.42, vMax: 2.05,  // launch speed at power 0 / 1, in circular speeds
  assistR: 3.0, assistT: 2.2,   // per second: radial calming, speed matching
  lapsSmall: 2.4, lapsBig: 2.15, // laps a small rock makes from the top of the orbit band, crumb and full grown
  tierLift: 0.8,           // bigger rocks lose height more slowly
  wallK: 60, wallDamp: 13,
  reach: 3.6, pull: 2100, merge: 0.8, // rock-to-rock attraction
  maxRocks: 8, reload: 0.35, moonLaps: 5, ufoLaps: 6,
};

// How each sky plays: grav = pull (1 is home), wind = a steady sideways drift that turns slowly, bounce = how springy, laps = how long rocks stay up, hoops = how they hang.
export const SKIES = [
  { id: 0, name: 'Midnight Wool',  spin: 0.05, bounce: 1.0,  bag: {}, star: 0, grav: 1, wind: 0, laps: 1, hoops: 'ring', guests: ['sheep', 'fish', 'crab', 'bird', 'gnome', 'boat', 'fireflies', 'moth', 'snail'] },
  { id: 1, name: 'Plum Corduroy',  spin: 0.42, bounce: 1.0,  bag: { seed: 1.2 }, star: 0, grav: 1, wind: 0, laps: 1, hoops: 'carousel', guests: ['hedgehog', 'owl', 'fox', 'balloon', 'sheep', 'gnome', 'fish'] },
  { id: 2, name: 'Pine Tweed',     spin: 0.05, bounce: 1.0,  bag: { seed: 1.2, ice: 1.1 }, star: 0, grav: 0.8, wind: 0, laps: 1, moon: true, hoops: 'moon', guests: ['moose', 'otter', 'giraffe', 'rabbit', 'bird', 'boat', 'fireflies'] },
  { id: 3, name: 'Rust Flannel',   spin: 0.06, bounce: 1.45, bag: { ember: 1.5 }, star: 0, grav: 1.14, wind: 0, laps: 0.95, hoops: 'bounce', skip: true, guests: ['camel', 'phoenix', 'dragon', 'capybara', 'crab', 'gnome', 'sheep'] },
  { id: 4, name: 'Snow Quilt',     spin: 0.04, bounce: 0.8,  bag: { ice: 1.5 }, star: 0, grav: 1, wind: 26, laps: 1, cold: true, hoops: 'gust', guests: ['polarbear', 'narwhal', 'penguin', 'whale', 'lighthouse', 'fish', 'boat', 'bird'] },
  { id: 5, name: 'Ink Velvet',     spin: 0.06, bounce: 1.0,  bag: { seed: 1.15, ice: 1.15 }, star: 0.065, grav: 0.66, wind: 0, laps: 1.05, hoops: 'stars', guests: ['cat', 'octopus', 'turtle', 'ufo', 'fireflies', 'fish', 'crab'] },
];
// From planet seven on, every planet is a cloth with a twist. One line each: whatever is written here is laid over the sky above.
// bag = more of a rock, moons = how many hang there already, hoopR = hoop size, hoopN = at least this many at once, gold = how often one is gold, pests = how often the moth calls.
export const TWISTS = [
  { id: 'twomoons',  name: 'Two Moons',      moons: 2 },
  { id: 'bighoops',  name: 'Giant Hoops',    hoopR: 1.4 },
  { id: 'breeze',    name: 'Strong Wind',    wind: 34 },
  { id: 'seeds',     name: 'Seed Shower',    bag: { seed: 1.9 } },
  { id: 'feather',   name: 'Light as Down',  grav: 0.68, laps: 1.2 },
  { id: 'whirligig', name: 'Whirligig',      spin: 0.55 },
  { id: 'springy',   name: 'Springy Ground', bounce: 1.5, skip: true },
  { id: 'stars',     name: 'Star Shower',    star: 0.12 },
  { id: 'garland',   name: 'Hoop Garland',   hoopN: 3 },
  { id: 'needle',    name: 'Needle Eyes',    hoopR: 0.84, gold: 0.7 },
  { id: 'longway',   name: 'The Long Way',   laps: 1.5 },
  { id: 'firstsnow', name: 'First Snow',     cold: true, bag: { ice: 1.4 } },
  { id: 'warm',      name: 'Warm Pockets',   bag: { ember: 1.8 } },
  { id: 'gold',      name: 'Gold Thread',    gold: 0.85 },
  { id: 'heavy',     name: 'Heavy Wool',     grav: 1.3 },
  { id: 'rainy',     name: 'Rainy Season',   bag: { ice: 1.9 } },
  { id: 'carousel',  name: 'Carousel',       hoops: 'carousel', hoopN: 2 },
  { id: 'moths',     name: 'Moth Season',    pests: 0.4 },
];
/** The twist for the n-th planet (0 is the first): none for six, then every pairing of cloth and twist before one repeats. */
export const twistFor = (n) => { if (n < 6) return null; const T = TWISTS.length; return TWISTS[(n * 7 + Math.floor((n - 6) / T)) % T]; };
export const twistBy = (id) => TWISTS.find((t) => t.id === id) || null;
export const skyWith = (sky, twist) => (twist ? { ...SKIES[sky], ...twist, id: sky, name: SKIES[sky].name, bag: { ...SKIES[sky].bag, ...twist.bag } } : SKIES[sky]);
// Clay to choose from. sRGB 0..1.
export const TINTS = [
  { name: 'Peach',  body: [0.969, 0.694, 0.537], shade: [0.812, 0.420, 0.400], blush: [0.941, 0.447, 0.478] },
  { name: 'Butter', body: [0.984, 0.851, 0.565], shade: [0.863, 0.576, 0.318], blush: [0.949, 0.529, 0.420] },
  { name: 'Mint',   body: [0.702, 0.878, 0.745], shade: [0.373, 0.612, 0.569], blush: [0.937, 0.545, 0.541] },
  { name: 'Sky',    body: [0.639, 0.824, 0.925], shade: [0.365, 0.518, 0.753], blush: [0.937, 0.545, 0.620] },
  { name: 'Lilac',  body: [0.824, 0.733, 0.925], shade: [0.549, 0.435, 0.733], blush: [0.937, 0.502, 0.639] },
  { name: 'Cocoa',  body: [0.718, 0.525, 0.424], shade: [0.439, 0.278, 0.267], blush: [0.894, 0.431, 0.400] },
];
const letters = (s) => { try { return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment); } catch { return [...s]; } };
/** A typed name: any language, joiners kept (Persian, family emoji), nothing invisible on its own, 14 letters at most. */
export const cleanName = (s) => { const t = String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e<>]/g, '').replace(/\s+/g, ' ').trim(); return /[^\s\u200c\u200d\ufe0f]/.test(t) ? letters(t).slice(0, 14).join('').slice(0, 60).trim() : ''; };

// The collection. `sprite` is the atlas frame used for the portrait.
export const RESIDENTS = [
  { type: 'sheep',      sprite: 'sheep',      name: 'Sheep',      hint: 'Loves a long green hill' },
  { type: 'fish',       sprite: 'fish',       name: 'Fish',       hint: 'Needs a pond to call home' },
  { type: 'crab',       sprite: 'crab',       name: 'Crab',       hint: 'Likes a sandy shore' },
  { type: 'bird',       sprite: 'bird',       name: 'Bird',       hint: 'Follows the trees' },
  { type: 'gnome',      sprite: 'gnome',      name: 'Gnome',      hint: 'Mushrooms after rain' },
  { type: 'boat',       sprite: 'boat',       name: 'Little Boat', hint: 'Wants a real sea' },
  { type: 'whale',      sprite: 'whale',      name: 'Whale',      hint: 'Only the biggest ocean will do' },
  { type: 'penguin',    sprite: 'penguin',    name: 'Penguin',    hint: 'Snow right by the water' },
  { type: 'fox',        sprite: 'fox',        name: 'Fox',        hint: 'Naps under red maples' },
  { type: 'capybara',   sprite: 'capybara',   name: 'Capybara',   hint: 'Dreams of a hot spring' },
  { type: 'turtle',     sprite: 'turtle',     name: 'Turtle',     hint: 'Comes for the coral' },
  { type: 'giraffe',    sprite: 'giraffe',    name: 'Giraffe',    hint: 'The taller the trees, the better' },
  { type: 'dragon',     sprite: 'dragon',     name: 'Dragon',     hint: 'Keeps its toes in a volcano' },
  { type: 'fireflies',  sprite: 'firefly',    name: 'Fireflies',  hint: 'A forest after dark' },
  { type: 'lighthouse', sprite: 'lighthouse', name: 'Lighthouse', hint: 'A long shore on a grown world' },
  { type: 'balloon',    sprite: 'balloon',    name: 'Balloon',    hint: 'A cabin and a cloudy sky' },
  { type: 'rabbit',     sprite: 'rabbit',     name: 'Moon Rabbit', hint: 'Lives on a moon' },
  { type: 'ufo',        sprite: 'ufo',        name: 'Visitor',    hint: 'Something is counting laps' },
  { type: 'moth',       sprite: 'moth',       name: 'Moth',       hint: 'A lit window at night' },
  { type: 'snail',      sprite: 'snail',      name: 'Snail',      hint: 'Tea in a meadow' },
  { type: 'hedgehog',   sprite: 'hedgehog',   name: 'Hedgehog',   hint: 'Bushes and flowers' },
  { type: 'owl',        sprite: 'owl',        name: 'Owl',        hint: 'Eight trees and some quiet' },
  { type: 'moose',      sprite: 'moose',      name: 'Moose',      hint: 'Among the pines' },
  { type: 'otter',      sprite: 'otter',      name: 'Otter',      hint: 'A sea with kelp in it' },
  { type: 'camel',      sprite: 'camel',      name: 'Camel',      hint: 'Warm, bare and peaceful' },
  { type: 'phoenix',    sprite: 'phoenix',    name: 'Phoenix',    hint: 'Lots and lots of heat' },
  { type: 'polarbear',  sprite: 'polarbear',  name: 'Polar Bear', hint: 'Snow as far as you can see' },
  { type: 'narwhal',    sprite: 'narwhal',    name: 'Narwhal',    hint: 'Cold sea beside the snow' },
  { type: 'cat',        sprite: 'cat',        name: 'Space Cat',  hint: 'Follows the stars down' },
  { type: 'octopus',    sprite: 'octopus',    name: 'Octopus',    hint: 'A reef in a big sea' },
];
export const RESIDENT = Object.fromEntries(RESIDENTS.map((r) => [r.type, r]));

export const TREES = ['tree_round', 'tree_pine', 'tree_tall', 'tree_maple', 'tree_palm', 'tree_snow', 'world_tree'];

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrap = (a) => { a %= TAU; return a < -Math.PI ? a + TAU : a > Math.PI ? a - TAU : a; }; // -PI..PI
export const rngFrom = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const A = ['Pip', 'Mo', 'Bun', 'Tum', 'Dum', 'Pud', 'Wob', 'Nub', 'Loo', 'Bim', 'Fig', 'Mal', 'Tof', 'Pom', 'Gub', 'Hum', 'Olly', 'Mim', 'Bod', 'Cro', 'Tup', 'Plu', 'Sno', 'Dap'];
const B = ['pin', 'ble', 'bo', 'dle', 'kin', 'pet', 'ling', 'mo', 'by', 'fy', 'lo', 'ton', 'wick', 'poon', 'ster', 'dy', 'let', 'nut'];
const C = ['Minor', 'the Round', 'Pebbleton', 'the Snug', 'Major', 'of Lint', 'Button', 'the Soft', 'Dumpling', 'the Second', 'Crumb', 'Pudding', 'the Gentle', 'Biscuit', 'of the Left Pocket'];
export function makeName(rnd = Math.random) {
  const p = (l) => l[(rnd() * l.length) | 0];
  const n = p(A) + p(B);
  return rnd() < 0.42 ? n + ' ' + p(C) : n;
}
