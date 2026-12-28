// AFTERGLOW Tonight's Lot: one fresh lot per calendar date, the same for everyone, made on the device from the date alone.
//   tonight('2026-12-25') -> { key, name, lot, season, toys:[ids], goals:[{label,kind,n} x3], cat:{name,coat,id,look} }     keyFor(date) -> 'YYYY-MM-DD' (local)     season(key)
// lot has the LOTS shape of lots.js, toy fields included. goals are in stamp order: the cat, the fireflies, the skill.
// How a night is made: season (seasons.js) + weekday rhythm -> theme, palette, weather, toys. A LAYOUT then draws the ground (paint, heart, spawn, empty space) and offers
// places that sit on its own markings. Only places that keep every clearance rule are used, so lots are composed first and drivable always.
// To add a theme or palette, add a line to THEMES or PALETTES and run  node tools/check-daily.mjs  (adding one changes future picks AND old ones, so prefer events in seasons.js).
// Importing this file also adds the nightly cats' coats to COATS.
import { MONTHS, EVENTS } from './seasons.js';
import { COATS } from './props.js';
import { rng, noise, mixc, smooth, hex } from './meshkit.js';
const { PI, sin, cos, abs, min, max, hypot, floor, round } = Math, TAU = PI * 2, UP = -PI / 2, DOWN = PI / 2;
const r1 = v => round(v * 10) / 10, r2 = v => round(v * 100) / 100;

// ---------------------------------------------------------------- palettes: trail cool to hot, flowers dark to light
export const PALETTES = [
  ['ember', 'red', 'b3261e ff5a1f ffb03a fff0cc', '7a45c8 3fb8a8 ffcf5a fff4e0'],
  ['peach soda', 'orange', 'c2334d ff7461 ffb98e fff0e0', '1f6f9a 6fc48a ffd36e fffaec'],
  ['lagoon', 'teal', '0a6c8f 16a7c9 7fe0ea ecfdff', 'c8325a ff9152 ffdf7a fff6ea'],
  ['absinthe', 'green', '3f7d12 86c01e d6ee4a faffd8', '6f38b8 ff7f8f ffc65c fff3dc'],
  ['violet hour', 'violet', '6a2fc8 a05cf5 cfa6ff f6ecff', 'b82f52 43b98a ffd05a fffbe8'],
  ['orchid', 'pink', '9a1f8f e04fc4 ffa0dc fff0fa', '2a62c0 35c0a0 ffd766 fff8f0'],
  ['rose gold', 'pink', 'a8394a e87a6a f7bd94 fff3e6', '4555c0 5fb6a0 ffd68a fffaf0'],
  ['swimming pool', 'blue', '0d5fb8 1f9bf0 7ad4ff ecfaff', 'd03f6a ffa03c ffe27a fffdf4'],
  ['mint tea', 'green', '0f7f5c 2fc08a 9aeec0 f0fff6', 'b0327a ff8a5c ffd25a fff6e0'],
  ['marigold', 'gold', 'b0480c f58a12 ffcb3f fff6cf', '3a4fc4 e06a9c ffc0a4 fffaf0'],
  ['cherryade', 'red', 'b80f55 ff3f7f ff9fb0 ffeff0', '1f7f6e 6fb83a ffd94f fffbe6'],
  ['glacier', 'pale', '2f6f9a 5fb0d8 b0e2f0 f6feff', 'b8323f f08a4a ffd98a ffffff'],
  ['old film', 'pale', '8a5a2c c9924f ecc98a fff8e6', 'a8324a 4f9a8a f0b85a fff6e2'],
  ['acid rain', 'green', '1f8a2f 5fd03a c4f55a f6ffdc', 'c02c80 ff8f3a ffe04f ffffe8'],
  ['twilight plum', 'violet', '7a2a7a c04f9a f59ab0 ffeee6', '2f6fa8 5fbf9a ffc95a fff4dc'],
  ['electric', 'blue', '4a3ce8 5f8cff 8fd8ff f0fdff', 'd82f70 ff8a2f ffdc4f fffbe0'],
  ['kingfisher', 'teal', '0b6f86 1fb0b8 ffc07a fff4e0', 'b82c46 f5803f ffd35f fffbea'],
  ['flamingo', 'pink', 'c43a5f ff7a8a ffc0a8 fff4ea', '1f7a80 58b84a ffd040 fff8dc'],
  ['candle', 'gold', '9a4a12 dd8a2a ffd27a fffae8', 'a82c38 4a8fd0 f5b5c0 ffffff'],
  ['northern lights', 'teal', '157a52 35bc8c b8dcff f8f8ff', '7a3ac8 ff6f9a ffc58a fff6f0'],
  ['blueberry', 'violet', '3f44c8 7a72f0 c0b4ff f8f4ff', 'c83c50 f0a030 ffe08a fffdf0'],
  ['blood orange', 'orange', 'a81c1c f0502a ff9f5a ffeed8', '3568c0 7fc06a ffe070 fffae0'],
  ['paper moon', 'pale', '6a6a9a a0a0c8 d8d0e0 fffcf4', 'a83a68 e08a50 f8d080 fffaf0'],
  ['honeycomb', 'gold', 'a0600a d89a10 ffdc50 fffbe0', '8a3aa0 4fb0a0 ffb8a0 fff8f0'],
].map(([name, mood, t, f]) => ({ name, mood, trail: t.split(' ').map(c => hex('#' + c).map(v => r2(v * 10) / 10)), flowers: f.split(' ').map(c => hex('#' + c).map(v => r2(v * 10) / 10)) }));
// skies, linear light: sky top, horizon, fog, ambient, asphalt
const SKY = {
  ink: [[0.003, 0.009, 0.013], [0.03, 0.036, 0.034], [0.013, 0.022, 0.025], [0.02, 0.031, 0.036], [0.038, 0.043, 0.046]],
  plum: [[0.007, 0.006, 0.013], [0.05, 0.029, 0.034], [0.024, 0.018, 0.026], [0.03, 0.026, 0.038], [0.046, 0.04, 0.043]],
  tide: [[0.003, 0.009, 0.015], [0.02, 0.036, 0.042], [0.017, 0.032, 0.038], [0.019, 0.034, 0.043], [0.036, 0.044, 0.05]],
  city: [[0.007, 0.007, 0.018], [0.075, 0.041, 0.028], [0.029, 0.023, 0.03], [0.032, 0.029, 0.044], [0.043, 0.042, 0.05]],
  field: [[0.004, 0.006, 0.017], [0.042, 0.03, 0.034], [0.019, 0.019, 0.03], [0.024, 0.026, 0.042], [0.046, 0.043, 0.043]],
  moon: [[0.006, 0.01, 0.022], [0.03, 0.04, 0.06], [0.018, 0.026, 0.04], [0.028, 0.036, 0.054], [0.044, 0.047, 0.055]],
  snow: [[0.005, 0.01, 0.02], [0.036, 0.044, 0.058], [0.026, 0.035, 0.05], [0.034, 0.045, 0.066], [0.05, 0.055, 0.066]],
  dusk: [[0.014, 0.012, 0.034], [0.13, 0.058, 0.05], [0.04, 0.028, 0.038], [0.042, 0.034, 0.05], [0.05, 0.044, 0.05]],
};
const WEATHER = {
  clear: { kind: 'rain', amount: 0.05, fog: 0.16, puddle: 0.3, n: 3, say: ['dry for once', 'clear night', 'not a cloud'] },
  drizzle: { kind: 'rain', amount: 0.32, fog: 0.2, puddle: 0.38, n: 4, say: ['a bit of drizzle', 'spitting', 'just stopped raining'] },
  rain: { kind: 'rain', amount: 0.62, fog: 0.24, puddle: 0.46, n: 5, say: ['steady rain', 'rain on the roof', 'wipers on'] },
  downpour: { kind: 'rain', amount: 0.98, fog: 0.34, puddle: 0.66, n: 6, say: ['coming down in sheets', 'proper downpour', 'forgot an umbrella'] },
  mist: { kind: 'rain', amount: 0.16, fog: 0.52, puddle: 0.42, n: 4, say: ['a little misty', 'low cloud', 'soft at the edges'] },
  snow: { kind: 'snow', amount: 0.6, fog: 0.26, puddle: 0.18, n: 3, say: ['light snow', 'snow settling', 'quiet snow'] },
  blizzard: { kind: 'snow', amount: 0.95, fog: 0.38, puddle: 0.12, n: 2, say: ['heavy snow', 'roads closed'] },
};

// ---------------------------------------------------------------- themes
// edge picks the fence and the size. s: booths and machines, small: little things, car: things in a bay, side: solid scenery against the fence, back: buildings behind it.
const EDGE = { corner: [32, 30], drivein: [40, 34], fair: [40, 36], harbour: [42, 34], rooftop: [36, 34], snow: [40, 38] };
const TH = (id, name, tags, edge, sky, hearts, words, back, s, small, car, side, toys, lay) => ({ id, name, tags: tags.split(' '), edge, sky, hearts: hearts.split(' '), words, back: back.split(' '), s: s.split(' '), small: small.split(' '), car: car.split(' '), side: side.split(' '), toys: toys.split(' '), lay: lay.split(' ') });
export const THEMES = [
  TH('laundromat', 'Laundromat', 'town cosy', 'corner', 'town', 'sign balloon', ['WASH', 'FOLD'], 'store', 'vending vending phonebooth', 'mailbox scooter', 'carts coveredcar', 'bench dumpster', 'cart trashcan', 'rows ell court'),
  TH('bowling', 'Bowling Alley', 'sport town', 'drivein', 'town', 'sign screen', ['LANES', '300'], 'store snackbar', 'vending kiosk phonebooth', 'scooter mailbox', 'coveredcar coveredcar', 'dumpster bench', 'ball trashcan', 'avenue rows ripple'),
  TH('garden', 'Garden Centre', 'green cosy', 'drivein', 'field', 'pine balloon', ['PLANTS', 'SEEDS'], 'shed tree treeTall', 'kiosk ticketbooth', 'mailbox telescope', 'carts carts', 'pots tree bench', 'cart crate', 'court islands crescent'),
  TH('ferry', 'Ferry Queue', 'sea road', 'harbour', 'sea', 'lighthouse', ['LANE 1', 'LANE 2', 'WAIT'], 'shed pots', 'ticketbooth kiosk', 'buoy telescope', 'coveredcar scooter', 'container bollard bench', 'cone crate', 'pier avenue rows'),
  TH('motel', 'One Star Motel', 'road cosy', 'corner', 'field', 'sign screen', ['VACANCY', 'OFFICE'], 'store cabin', 'vending phonebooth', 'mailbox scooter', 'coveredcar coveredcar', 'bench dumpster', 'ball trashcan', 'ell rows court'),
  TH('school', 'School Run', 'sport town', 'drivein', 'town', 'balloon sign', ['SLOW', 'SCHOOL'], 'store tree tree', 'kiosk phonebooth', 'mailbox scooter', 'scooter carts', 'bench tree', 'ball ball', 'playground avenue islands'),
  TH('market', "Farmers' Market", 'food green', 'fair', 'field', 'balloon sign', ['EGGS', 'HONEY'], 'stall stall stall', 'kiosk ticketbooth', 'mailbox scooter', 'carts carts', 'stall bench pots', 'crate crate', 'avenue islands court chequer'),
  TH('carwash', 'Car Wash', 'road town', 'corner', 'town', 'sign lighthouse', ['ENTER', 'WAX'], 'store', 'vending kiosk', 'mailbox telescope', 'coveredcar scooter', 'gaspump dumpster', 'cone trashcan', 'pier ell diagonal'),
  TH('rink', 'Roller Rink', 'sport fair', 'fair', 'fair', 'ferris screen', ['SKATE', 'SLOW'], 'tent snackbar', 'ticketbooth kiosk vending', 'scooter telescope', 'scooter carts', 'bench speaker', 'ball trashcan', 'ring islands spiral'),
  TH('library', 'Late Return Library', 'town cosy', 'corner', 'city', 'sign pine', ['QUIET', 'RETURNS'], 'store tree tree', 'phonebooth kiosk', 'mailbox mailbox', 'scooter carts', 'bench tree', 'cart crate', 'court crescent rows'),
  TH('postoffice', 'Post Office Yard', 'town', 'drivein', 'town', 'sign pine', ['PARCELS', 'MAIL'], 'shed store', 'kiosk phonebooth', 'mailbox mailbox', 'scooter coveredcar', 'container dumpster', 'crate crate', 'rows diagonal ell chequer'),
  TH('lido', 'The Lido', 'sea sport', 'harbour', 'sea', 'lighthouse balloon', ['DEEP END', '2 M'], 'snackbar shed', 'ticketbooth kiosk vending', 'buoy buoy', 'scooter carts', 'bench bollard', 'ball ball', 'pool ring court'),
  TH('platform', 'Platform Two', 'road town', 'rooftop', 'city', 'sign screen', ['MIND GAP', 'WAY OUT'], 'none', 'ticketbooth vending phonebooth', 'mailbox telescope', 'carts scooter', 'bench acunit', 'trashcan cart', 'pier avenue'),
  TH('observatory', 'Observatory', 'roof green', 'rooftop', 'forest', 'balloon lighthouse', ['LOOK UP', 'NORTH'], 'none', 'kiosk ticketbooth', 'telescope telescope', 'scooter carts', 'skylight antenna', 'crate cone', 'spiral ring crescent ripple'),
  TH('allotment', 'Allotments', 'green cosy', 'drivein', 'field', 'pine balloon', ['PLOT 9', 'BEANS'], 'shed tree shed', 'kiosk vending', 'mailbox telescope', 'carts carts', 'pots logs tree', 'crate cart', 'chequer court rows'),
  TH('lastpump', 'Last Pump for 90 Miles', 'road', 'corner', 'field', 'sign balloon', ['DIESEL', 'AIR'], 'store', 'vending phonebooth', 'mailbox scooter', 'coveredcar scooter', 'gaspump gaspump dumpster', 'cone trashcan', 'islands diagonal ell'),
  TH('icecream', 'Ice Cream Stand', 'food sea', 'harbour', 'sea', 'balloon lighthouse', ['99', 'CONES'], 'snackbar stall', 'kiosk ticketbooth vending', 'telescope buoy', 'scooter scooter', 'bench stall', 'cone ball', 'crescent ripple islands pool'),
  TH('records', 'Record Shop', 'town cosy', 'corner', 'city', 'sign screen', ['45', '33'], 'store', 'vending phonebooth', 'mailbox scooter', 'scooter coveredcar', 'speaker bench', 'crate crate', 'spiral ring diagonal ring'),
  TH('taxi', 'Taxi Rank', 'road town', 'rooftop', 'city', 'sign balloon', ['TAXI', 'NEXT'], 'none', 'phonebooth kiosk vending', 'mailbox scooter', 'coveredcar coveredcar', 'bench acunit', 'cone trashcan', 'avenue diagonal pier chequer'),
  TH('minigolf', 'Mini Golf', 'sport green', 'fair', 'fair', 'lighthouse balloon', ['PAR 3', 'HOLE 7'], 'stall tent', 'ticketbooth kiosk', 'telescope mailbox', 'scooter carts', 'bench tree', 'ball ball', 'islands crescent spiral playground'),
  TH('bakery', 'Four AM Bakery', 'food cosy', 'corner', 'town', 'sign balloon', ['BREAD', 'HOT'], 'store', 'vending kiosk', 'mailbox scooter', 'scooter carts', 'dumpster bench', 'crate cart', 'ell court rows'),
  TH('fishmarket', 'Fish Market', 'sea food', 'harbour', 'sea', 'lighthouse sign', ['ICE', 'LOT 12'], 'shed pots pots', 'kiosk ticketbooth', 'buoy buoy', 'carts scooter', 'container boat pots', 'crate crate', 'pier rows avenue'),
  TH('boatyard', 'Boatyard', 'sea', 'harbour', 'sea', 'lighthouse', ['SLIP 3', 'DRY'], 'shed boat', 'kiosk vending', 'buoy telescope', 'coveredcar carts', 'boat container2 pots', 'crate cone', 'diagonal pier crescent'),
  TH('campsite', 'Campsite', 'green', 'snow', 'forest', 'pine balloon', ['PITCH 4', 'SHHH'], 'treeTall cabin treeTall', 'kiosk vending', 'mailbox telescope', 'coveredcar scooter', 'logs tree tent', 'ball crate', 'ring crescent islands playground'),
  TH('sledhill', 'Sledging Hill', 'snowy sport', 'snow', 'forest', 'pine', ['SLOW', 'AGAIN'], 'firTall cabin firTall', 'kiosk ticketbooth', 'snowman snowman', 'carts scooter', 'fir sled logs', 'crate cone', 'spiral diagonal ripple'),
  TH('treefarm', 'Tree Farm', 'snowy green', 'snow', 'forest', 'pine', ['PINES', '6 FT'], 'fir firTall fir', 'kiosk ticketbooth', 'snowman mailbox', 'carts coveredcar', 'fir firSmall logs', 'crate cart', 'chequer rows avenue'),
  TH('nightmuseum', 'Museum Car Park', 'town cosy', 'rooftop', 'city', 'balloon screen', ['STAFF', 'EXIT'], 'none', 'ticketbooth kiosk phonebooth', 'telescope mailbox', 'coveredcar carts', 'skylight bench', 'crate trashcan', 'court ring avenue'),
  TH('busdepot', 'Bus Depot', 'road town', 'harbour', 'city', 'sign screen', ['BAY 6', 'BAY 7'], 'shed shed', 'vending ticketbooth phonebooth', 'mailbox scooter', 'coveredcar carts', 'container dumpster', 'cone trashcan', 'diagonal rows avenue'),
  TH('bandstand', 'Bandstand', 'green fair', 'fair', 'fair', 'balloon ferris', ['ENCORE', 'SING'], 'tree tent tree', 'ticketbooth kiosk', 'mailbox telescope', 'scooter carts', 'bench tree', 'ball crate', 'ripple ring crescent playground'),
  TH('roofgarden', 'Roof Garden', 'roof green', 'rooftop', 'city', 'balloon pine', ['WATER ME', 'UP'], 'none', 'kiosk ticketbooth', 'telescope telescope', 'carts carts', 'pots skylight watertank', 'crate ball', 'chequer court islands pool'),
  TH('hotelroof', 'Hotel Roof', 'roof', 'rooftop', 'city', 'sign balloon', ['HOTEL', 'POOL'], 'none', 'vending phonebooth ticketbooth', 'telescope mailbox', 'carts scooter', 'acunit chimney watertank', 'trashcan crate', 'pool ell crescent'),
  TH('winterfair', 'Fair in its Winter Coat', 'fair snowy', 'fair', 'fair', 'ferris', ['CLOSED', 'BACK SOON'], 'tent stall tent', 'ticketbooth kiosk', 'snowman mailbox', 'carts coveredcar', 'stall bench', 'ball crate', 'ring spiral ripple'),
  TH('antiques', 'Antiques Barn', 'cosy road', 'drivein', 'field', 'sign screen', ['OLD', 'OLDER'], 'shed treeTall', 'phonebooth vending', 'mailbox telescope', 'coveredcar carts', 'logs bench dumpster', 'crate cart', 'crescent ell court'),
  TH('villagehall', 'Village Hall', 'cosy green', 'corner', 'forest', 'pine sign', ['BINGO', 'TEA'], 'cabin tree', 'kiosk phonebooth', 'mailbox scooter', 'scooter carts', 'bench tree', 'crate ball', 'court ell islands playground'),
  TH('caravans', 'Caravan Park', 'sea green', 'harbour', 'field', 'lighthouse balloon', ['PLOT 22', '5 MPH'], 'shed tree', 'kiosk vending phonebooth', 'mailbox buoy', 'coveredcar coveredcar', 'bench bollard', 'ball trashcan', 'diagonal chequer ell pool'),
  TH('noodles', 'Noodle Stand', 'food town', 'rooftop', 'city', 'sign balloon', ['HOT', 'SPICY'], 'none', 'kiosk vending ticketbooth', 'scooter mailbox', 'scooter scooter', 'acunit bench', 'crate trashcan', 'islands court crescent'),
];

// ---------------------------------------------------------------- the nightly cats. look: [pattern, main, second, third, eyes, collar]
export const CATS = `Biscotti|tabby|c98a4a|8a4f22|f4e2c0|9be04a|2f8a86
Pickle|tabby|7f8a5a|4c5636|dfe0c4|ffc23a|c23a4a
Domino|patch|f3ede0|24252c|24252c|8fe06a|c23a2e
Clementine|plain|e8863a|d67228|ffe0b4|6fc0ff|4a6ad0
Inkwell|plain|2b2f48|262a40|3a3f5c|ffd04a|d9a441
Waffles|tortie|c9782e|3a2c28|e8b060|9be04a|2f8a86
Mr. Tibbs|tux|23242b|f2ede2||ffc23a|c23a2e
Duchess|point|6a4a5a|f2e6dc||7fc8ff|a84f9a
Gravy|plain|6b4630|5f3d2a|8a6040|ffb02e|3f9a7a
Pebble|tabby|a7a9a6|6d7274|eceae2|8fe06a|d8a83a
Nutmeg|tortie|8a4a26|2f2522|d08a4a|ffb21e|4a8a5a
Sprocket|patch|e9e2d2|8a8f98|d47a2c|6fe0c0|4a6ad0
Olive|plain|4b4a42|42413a|5e5c50|b8e04a|7fa03a
Tofu|plain|f3ecdd|ece3d0|ffffff|8fd0ff|c23a4a
Pretzel|van|f4eadb|a9622e||ffc23a|2f8a86
Moth|point|8a8078|ece6da||ffb02e|6a5ac0
Gumdrop|patch|f1e8d8|e39a6a|9aa0a8|8fe06a|e06a9c
Captain|tux|30343e|f4efe4||6fc0ff|2f5fa8
Dumpling|van|fbf5ea|44424a||9be04a|d8503a
Juniper|tabby|8b8e80|52584c|e6e4d6|c8e85a|3a7a5a
Rusty|tabby|b85a26|7a3214|e8b88a|ffd04a|5a6a7a
Velcro|tortie|4a4648|26242a|c07038|ffb21e|c8408a
Peaches|patch|fbeedd|f0a870|e58a5a|7fc8ff|f0807a
Static|tabby|c9ccd2|8c92a0|ffffff|6fe0c0|e8b83a
Banjo|tux|7a4a2a|f6ecda||9be04a|c23a2e
Figaro|van|eee8dc|2a2a32||ffc23a|3a8a8a
Custard|plain|f0d08a|e8c274|fff2d0|ffa03a|7a5ac0
Smudge|patch|8d929c|e8e6e0|565b68|ffd04a|d86a3a
Truffle|point|3a2822|b89478||ffb02e|c8a040
Bramble|tortie|3a2f34|7a3a2e|b86a3a|b8e04a|8a3a6a
Sixpence|plain|8a93a6|7d879c|a6aec0|ffb21e|d8d8e0
Noodle|tabby|eec98a|cf9a50|fff4dc|8fe06a|d8403a
Hopscotch|patch|f5efe4|c8622a|38343a|9be04a|2f7ac0
Lady Marmite|plain|3a201a|331b16|5a342a|ffc23a|f0d060
Gizmo|van|f6efe2|8d93a0||6fe0c0|6a4ac0
Turnip|tux|8c8794|f8f4ec||ffb02e|9a4a9a
Comma|patch|fcf8f0|1f2026|fcf8f0|7fc8ff|e0a030
Rhubarb|tortie|c8584a|7a3a3a|e8a090|9be04a|5a9a4a
Lantern|tabby|f0a03a|b8641a|ffe8b0|ffe04a|b82c2c
Professor|point|5a5e6a|e6e6e4||ffd04a|3a4a7a
Wednesday|tux|1e1f2a|dcdce4||b89aff|6a3a9a`.split('\n').map(l => { const [name, kind, a, b, c, eye, collar] = l.split('|'), id = name.toLowerCase().replace(/[^a-z]/g, ''); return { id, name, coat: 'n-' + id, look: { kind, a: '#' + a, b: '#' + b, c: '#' + (c || b), eye: '#' + eye, collar: '#' + collar } }; });
const stripe = (x, y, z, f, w) => sin(x * f + noise(x * 5, y * 5, z * 5) * 3) > w;
const FUR = {
  plain: l => (x, y, z, p) => p === 'body' && x > 0.3 && y < 0.2 ? l.c : noise(x * 7, y * 7, z * 7) > 0.55 ? l.b : l.a,
  tabby: l => (x, y, z, p) => (p === 'head' && x > 0.15 && y < 0.09) || (p === 'body' && x > 0.31 && y < 0.28) ? l.c : stripe(x, y, z, p === 'head' ? 34 : 25, 0.32) ? l.b : l.a,
  patch: (l, s) => (x, y, z, p) => { const n = noise(x * 3.3 + s, y * 2.4 + (p === 'head' ? 7.3 : 1), z * 3.3 + 2); return p === 'tail' ? (x < 0.12 ? l.b : l.c) : n > 0.6 ? l.b : n < 0.37 ? l.c : l.a; },
  tortie: (l, s) => (x, y, z, p) => { const n = noise(x * 8 + s, y * 8, z * 8 + (p === 'head' ? 3 : 0)); return n > 0.58 ? l.c : n > 0.42 ? l.a : l.b; },
  tux: l => (x, y, z, p) => (p === 'head' && x > 0.12 && y < 0.09 + (0.12 - abs(z)) * 0.6 && abs(z) < 0.13) || (p === 'body' && ((x > 0.32 && abs(z) < 0.17) || (y < 0.13 && x > 0.2))) || (p === 'tail' && x > 0.33) ? l.b : l.a,
  van: l => (x, y, z, p) => p === 'tail' || p === 'ear' || (p === 'head' && y > 0.17 && x < 0.16) ? l.b : l.a,
  point: l => (x, y, z, p) => p === 'ear' || p === 'tail' ? l.a : p === 'head' ? mixc(l.a, l.b, smooth(0.1, 0.24, hypot(x - 0.24, (y - 0.06) * 1.1, z * 0.9))) : mixc(l.a, l.b, smooth(0.05, 0.14, y + (x > 0.3 ? 0 : 0.12))),
};
CATS.forEach((c, i) => { COATS[c.coat] = { eye: c.look.eye, collar: c.look.collar, f: FUR[c.look.kind](c.look, i * 1.7) }; });

// ---------------------------------------------------------------- paint
const CREAM = [0.62, 0.58, 0.48], YEL = [0.62, 0.38, 0.06], SKID = [0.004, 0.004, 0.005], SEAM = [0.16, 0.16, 0.18];
const ln = (pts, lw = 0.16, color = CREAM, a = 0.6, dash) => ({ kind: 'line', x: 0, z: 0, h: 0, pts, lw, color, a, ...(dash ? { dash } : {}) });
const arcp = (cx, cz, r, a0, a1, n = max(10, round(abs(a1 - a0) * r / 1.1))) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [cx + cos(a) * r, cz + sin(a) * r]; });
const circle = (x, z, r, o = {}) => ({ kind: 'circle', x, z, h: 0, r, lw: 0.18, color: CREAM, a: 0.55, ...o });
const bays = (x, z, h, n, o = {}) => ({ kind: 'bays', x, z, h, n, bw: 3.1, l: 5.4, lw: 0.15, color: CREAM, a: 0.66, head: true, ...o });
const arrow = (x, z, h, o = {}) => ({ kind: 'arrow', x, z, h, l: 3.6, w: 1.2, color: CREAM, a: 0.6, ...o });
const crossing = (x, z, h, w = 6, l = 3.6) => ({ kind: 'crossing', x, z, h, w, l, color: CREAM, a: 0.66 });
const manhole = (x, z) => ({ kind: 'manhole', x, z, h: 0, r: 0.75 });
const starp = (cx, cz, ra, rb, n, rot = UP) => Array.from({ length: n * 2 + 1 }, (_, k) => { const b = rot + k * PI / n, r = k % 2 ? rb : ra; return [cx + cos(b) * r, cz + sin(b) * r]; });
const rectp = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
const skid = (cx, cz, r, a0, a1) => [ln(arcp(cx, cz, r, a0, a1), 0.22, SKID, 0.5), ln(arcp(cx, cz, r + 1, a0 + 0.06, a1 - 0.05), 0.2, SKID, 0.42)];
const hop = (x, z, h) => { const o = [], s = 1.25, c = cos(h), n = sin(h), K = [0.6, 0.45, 0.4], at = (u, v) => [x + u * c - v * n, z + u * n + v * c]; let u = 0; for (const two of [0, 0, 1, 0, 1, 0]) { for (const v of two ? [-s / 2, s / 2] : [0]) o.push(ln([[u, v - s / 2], [u + s, v - s / 2], [u + s, v + s / 2], [u, v + s / 2], [u, v - s / 2]].map(q => at(...q)), 0.1, K, 0.6)); u += s; } o.push(ln(arcp(...at(u, 0), s, h - PI / 2, h + PI / 2, 12), 0.1, K, 0.6)); return o; };

// ---------------------------------------------------------------- layouts
// Each gets half sizes a, c, a random source R and a variant bit, and returns places in order of importance:
//   heart [x,z]   spawn [x,z,h]   cats [[x,z]..] first that fits   at [[tag,x,z,h]..] tags: light wide(lantern string) s small car horse
//   paint []   words [[x,z,size,h]..]   wet [[x,z,r]..]   play [[x,z]..] where loose things go   plain:true when the heart needs no extra rings
const L = {
  rows(a, c) { // two back-to-back rows of parking, the heart alone in the open half
    const n = floor(a * 0.9 / 3.1), w = n * 3.1, x = a * 0.36, z = c * 0.16, k = floor(n / 2);
    return { heart: [-a * 0.42, -c * 0.24], spawn: [-a * 0.66, c * 0.52, 0], cats: [[a - 7, -c + 7], [a - 6.5, c - 6]],
      at: [['light', x - w / 2, z], ['light', x + w / 2, z, PI], ['car', x + (k - (n - 1) / 2) * 3.1, z + 2.7, UP], ['wide', x, -c + 8.5, 0], ['s', a * 0.8, -c * 0.38, -0.3], ['s', -a * 0.02, -c * 0.6, 0.2], ['small', -a + 6.5, c * 0.12, 0.4], ['s', -a * 0.6, c - 5.6, 0.1], ['small', a * 0.2, c - 5.4, -0.2], ['light', -a + 6, -c + 6, 0.6], ['s', a * 0.82, c * 0.6, -0.3]],
      paint: [bays(x, z - 2.7, PI, n), bays(x, z + 2.7, 0, n), bays(x, -c + 2.9, 0, n), arrow(-a * 0.02, c * 0.52, 0), arrow(a * 0.62, c * 0.52, 0), arrow(a * 0.2, -c * 0.3, PI), ln([[-a + 1, c * 0.72], [a - 1, c * 0.72]], 0.14, CREAM, 0.36, [1.6, 1.8]), manhole(-a * 0.1, -c * 0.02)],
      words: [[-a * 0.42, c * 0.14, 2.6, 0]], wet: [[-a * 0.14, c * 0.34, 2.8], [-a * 0.06, c * 0.4, 1.9], [a * 0.5, -c * 0.34, 3], [-a * 0.72, -c * 0.62, 2.6], [a * 0.7, c * 0.5, 2.4], [-a * 0.3, c * 0.8, 2]], play: [[a * 0.1, -c * 0.4], [-a * 0.7, c * 0.28], [a * 0.5, c * 0.6]] };
  },
  ring(a, c, R, v) { // everything on one circle, like numbers on a clock
    const r = min(a, c) - 7.2, ri = r - 4.4, n = v ? 8 : 6, o = v ? PI / 8 : 0, T = ['light', 's', 'light', 'small', 'light', 's', 'light', 'car'];
    return { heart: [0, 0], spawn: [cos(PI / n + o) * -r * 0.72, sin(PI / n + o) * r * 0.72, -0.1 - (v ? 0 : 0.12)], cats: [[a - 5.4, -c + 5.4], [-a + 5.4, -c + 5.4]], spin: true,
      at: Array.from({ length: n }, (_, k) => { const t = o + k * TAU / n + (v ? 0 : PI / 6); return [T[k], cos(t) * r, sin(t) * r, T[k] === 'light' ? t + PI : 0.12 * cos(t)]; }),
      paint: [circle(0, 0, r, { lw: 0.3, color: YEL, a: 0.5 }), circle(0, 0, ri, { lw: 0.16 }), ...Array.from({ length: 48 }, (_, k) => { const t = k * TAU / 48, q = k % 4 ? 0.8 : 2; return ln([[cos(t) * ri, sin(t) * ri], [cos(t) * (ri - q), sin(t) * (ri - q)]], 0.13, CREAM, 0.45); }), ...[0, 1, 2, 3].map(k => arrow(cos(k * PI / 2 + PI / 4) * (r - 2.2), sin(k * PI / 2 + PI / 4) * (r - 2.2), k * PI / 2 + PI * 0.75))],
      words: [[0, r * 0.52, 2.4, 0]], wet: [[-r * 0.42, -r * 0.36, 2.8], [-r * 0.32, -r * 0.46, 1.8], [r * 0.5, r * 0.22, 2.6], [a - 6, c - 6, 3], [-a + 5.5, c - 5.5, 2.4], [r * 0.2, -r * 0.6, 1.8]], play: [[r * 0.5, -r * 0.3], [-r * 0.55, r * 0.05], [a - 4, c * 0.2]] };
  },
  diagonal(a, c) { // slanted bays marching corner to corner, open water either side
    const h = -Math.atan2(c, a) * 0.92, C = cos(h), S = sin(h), n = floor(hypot(a, c) * 1.15 / 3.1), w = n * 3.1, at = (u, q) => [u * C - q * S, u * S + q * C + c * 0.06];
    return { heart: [-a * 0.42, -c * 0.4], spawn: [-a * 0.2, c * 0.68, h * 0.55], cats: [[a - 6, c - 6], [-a + 6, c - 7]],
      at: [['light', ...at(-w / 2, 0), h], ['light', ...at(w / 2, 0), h + PI], ['light', ...at(0, 0), h - PI / 2], ['car', ...at(-w * 0.26, 2.75), h + PI / 2], ['s', ...at(w * 0.26, 11), -0.2], ['s', a * 0.22, -c + 6.4, 0.1], ['small', ...at(w * 0.27, -2.9), h], ['small', -a + 6, -c * 0.02, 0.3], ['wide', a * 0.42, c - 6.2, 0], ['s', -a * 0.62, c - 6, 0.2], ['light', a - 6, c * 0.18, PI]],
      paint: [bays(...at(0, -2.7), h + PI, n), bays(...at(0, 2.7), h, n), ln([at(-w / 2 - 2, 7.6), at(w / 2, 7.6)], 0.16, CREAM, 0.4, [1.6, 1.8]), ln([at(-w / 2 + 6, -7.6), at(w / 2 + 2, -7.6)], 0.16, CREAM, 0.4, [1.6, 1.8]), arrow(...at(-w * 0.1, 10), h), arrow(...at(w * 0.16, -10.4), h + PI), arrow(...at(w * 0.3, 7.6 + 2.6), h), manhole(...at(-w * 0.2, 12.4))],
      words: [[a * 0.62, c * 0.44, 2.6, 0]], wet: [[...at(w * 0.06, 12), 3.4], [...at(w * 0.13, 13.6), 2.2], [...at(w * 0.05, -12), 3], [-a * 0.8, c * 0.3, 2.4], [a * 0.76, -c * 0.1, 2.2], [a * 0.75, c * 0.7, 2.4]], play: [[a * 0.1, c * 0.56], [a * 0.02, -c * 0.62], [a * 0.7, -c * 0.72]] };
  },
  court(a, c) { // a paved square, a thing at each corner, one gate at the front
    const w = a * 0.62, d = c * 0.6, g = [];
    for (let k = 1; k < 6; k++) g.push(ln([[-w + k * w / 3, -d], [-w + k * w / 3, d]], 0.09, CREAM, 0.26)); for (let k = 1; k < 6; k++) g.push(ln([[-w, -d + k * d / 3], [w, -d + k * d / 3]], 0.09, CREAM, 0.26));
    return { heart: [0, -c * 0.12], spawn: [-a * 0.36, c * 0.8, 0], cats: [[a - 5.6, -c + 5.6], [-a + 5.6, -c + 5.6]],
      at: [['light', -w, -d, PI / 4], ['light', w, -d, PI * 0.75], ['light', -w, d, -PI / 4], ['light', w, d, -PI * 0.75], ['s', -w, 0, 0.15], ['s', w, 0, -0.15], ['wide', 0, -c + 6.4, 0], ['small', -a + 6, c - 6, 0.3], ['car', a - 7, c - 6, PI], ['small', 0, d, 0]],
      paint: [ln(rectp(0, 0, w * 2, d * 2), 0.34, YEL, 0.5), ln(rectp(0, 0, w * 2 - 1.5, d * 2 - 1.5), 0.12, CREAM, 0.5), ...g, crossing(0, d + 2.4, 0, 7, 3), arrow(a * 0.3, c * 0.8, 0), arrow(a - 4, 0, UP), arrow(-a + 4, 0, DOWN)],
      words: [[0, d * 0.56, 2.6, 0]], wet: [[-w * 0.62, d * 0.55, 2.7], [-w * 0.48, d * 0.7, 1.8], [w * 0.62, -d * 0.55, 2.7], [w * 0.5, -d * 0.7, 1.8], [a * 0.82, c * 0.42, 2.4], [-a * 0.82, -c * 0.4, 2.4]], play: [[w * 0.55, d * 0.55], [-w * 0.55, -d * 0.5], [-a + 4, c * 0.4]] };
  },
  islands(a, c) { // two round islands and the road that loops them
    const x = a * 0.46, r = min(9.6, c * 0.34), z = -c * 0.08, q = r + 5.4;
    return { heart: [-x, z], spawn: [-a * 0.06, c * 0.8, -0.12], cats: [[a - 5.6, -c + 5.6], [-a + 5.6, c - 5.6]],
      at: [['s', x, z, 0], ['light', x + cos(0.52) * r, z + sin(0.52) * r, 0.52 + PI], ['light', x - cos(0.52) * r, z + sin(0.52) * r, -0.52], ['small', x, z - r, 0], ['light', 0, -c + 6, PI / 2], ['s', -a + 6.5, -c + 6.4, 0.3], ['wide', x, c - 6.4, 0], ['small', -x, c * 0.7, 0.1], ['s', 0, c * 0.36, 0], ['light', -a + 6, c * 0.52, -0.4], ['car', a - 6.5, c * 0.5, UP]],
      paint: [circle(x, z, r, { lw: 0.3, color: YEL }), circle(x, z, r - 1.1, { lw: 0.12 }), circle(-x, z, r, { lw: 0.3, color: YEL }), circle(-x, z, r - 1.1, { lw: 0.12 }), ln(arcp(x, z, q, -2.2, 2.2), 0.16, CREAM, 0.42, [1.5, 1.7]), ln(arcp(-x, z, q, PI - 2.2, PI + 2.2), 0.16, CREAM, 0.42, [1.5, 1.7]), ln([[-x + cos(-2.2 + PI) * -q * -1, z - sin(2.2) * q], [x - cos(PI - 2.2) * q, z + sin(2.2) * q]], 0.16, CREAM, 0.42, [1.5, 1.7]), ln([[-x + cos(PI - 2.2) * q, z + sin(2.2) * q], [x - cos(PI - 2.2) * q, z - sin(2.2) * q]], 0.16, CREAM, 0.42, [1.5, 1.7]), arrow(x + q, z, UP), arrow(-x - q, z, UP), crossing(a * 0.06, c - 2.6, 0, 9, 3)],
      words: [[x, z + r * 0.62, 2, 0]], wet: [[x * 0.3, c * 0.56, 2.8], [x * 0.46, c * 0.66, 1.9], [-x * 0.2, -c * 0.52, 2.5], [a - 5, -c * 0.62, 2.4], [-a + 5, c * 0.24, 2.2], [x * 1.4, c * 0.34, 2]], play: [[0, z], [x * 1.5, -c * 0.66], [-x * 0.6, c * 0.6]] };
  },
  pier(a, c) { // one long boardwalk with the heart at its end
    const z = -c * 0.1, d = min(11, c * 0.34), x0 = -a + 3, x1 = a * 0.5, n = floor((x1 - x0) / 2.2), P = [];
    for (let k = 1; k < n; k++) P.push(ln([[x0 + k * (x1 - x0) / n, z - d], [x0 + k * (x1 - x0) / n, z + d]], 0.08, CREAM, 0.2));
    return { heart: [a * 0.5, z], spawn: [-a + 8, z, 0], cats: [[a - 6, c - 6], [a - 6, -c + 6], [-a + 6, c - 6]],
      at: [['light', -a * 0.62, z - d, PI / 2], ['light', -a * 0.62, z + d, -PI / 2], ['s', -a * 0.32, z - d, 0], ['s', -a * 0.32, z + d, 0], ['light', -a * 0.02, z - d, PI / 2], ['light', -a * 0.02, z + d, -PI / 2], ['wide', -a * 0.5, c - 5.6, 0], ['small', a * 0.2, c - 6, -0.2], ['small', a - 6, z + d + 4, -0.3], ['car', -a + 7, -c + 5.5, 0], ['s', a * 0.2, -c + 5.5, 0]],
      paint: [...P, ln([[x0, z - d], [x1, z - d]], 0.36, YEL, 0.55), ln([[x0, z + d], [x1, z + d]], 0.36, YEL, 0.55), ln(arcp(a * 0.5, z, d, -PI / 2, PI / 2), 0.36, YEL, 0.55), ln(arcp(a * 0.5, z, d - 0.9, -PI / 2, PI / 2), 0.12, CREAM, 0.5), arrow(-a * 0.16, z, 0), arrow(-a * 0.76, c - 3.2, 0), arrow(a * 0.52, c - 4, 0)],
      words: [[-a * 0.17, z + d + 5.4, 2.8, 0]], wet: [[-a * 0.8, c * 0.62, 3.6], [-a * 0.68, c * 0.7, 2.4], [a * 0.72, c * 0.72, 3.2], [a * 0.6, -c * 0.76, 2.8], [-a * 0.42, -c * 0.76, 2.8], [a * 0.02, c * 0.7, 2.2]], play: [[-a * 0.46, z + 4], [a * 0.04, z - 5], [a * 0.44, c * 0.62]], plain: true };
  },
  ell(a, c) { // parking down one side and along the front, a big empty square left for dancing
    const n = floor((a * 2 - 14) / 3.1), m = floor((c * 2 - 20) / 3.1), x = a * 0.12, z = -c * 0.12, q = min(a, c) * 0.62;
    return { heart: [a * 0.42, -c * 0.4], spawn: [-a * 0.36, c * 0.38, -0.12], cats: [[-a + 11, -c + 6], [a - 6, c - 11]],
      at: [['light', -a + 7.4, -c * 0.02, 0], ['light', -a * 0.02, c - 7.4, -PI / 2], ['light', -a + 7.4, c - 7.4, -PI / 4], ['s', -a + 7, -c * 0.42, 0.3], ['s', a * 0.42, c - 7.2, -0.2], ['wide', -a * 0.3, -c + 6.4, 0], ['light', a - 6, -c * 0.02, PI], ['small', a - 6, c * 0.4, -0.4], ['small', a - 6, -c + 6, -0.3], ['car', -a * 0.42, c - 5.6, UP], ['s', -a * 0.1, -c * 0.5, 0.2]],
      paint: [bays(3, c - 2.9, PI, n), bays(-a + 2.9, -2, UP, m), ln(rectp(x, c * 0.12, q * 1.5, q * 1.1), 0.12, CREAM, 0.3, [2, 2]), ln([[-a + 7.4, -c + 3], [-a + 7.4, c - 7.4], [a - 3, c - 7.4]], 0.24, YEL, 0.5), arrow(-a * 0.56, -c * 0.3, UP), arrow(a * 0.2, c * 0.58, 0), arrow(a * 0.72, c * 0.58, 0), manhole(a * 0.7, c * 0.2)],
      words: [[x, c * 0.12, 3.2, 0]], wet: [[a * 0.08, -c * 0.12, 3.4], [a * 0.2, -c * 0.04, 2.2], [-a * 0.5, -c * 0.6, 2.4], [a * 0.72, c * 0.42, 2.4], [-a * 0.6, c * 0.5, 2.2], [a * 0.8, -c * 0.7, 2.2]], play: [[a * 0.36, c * 0.3], [-a * 0.34, -c * 0.34], [a * 0.72, -c * 0.02]] };
  },
  ripple(a, c) { // rows curve round the heart like rings in a puddle
    const z = -c * 0.5, R0 = [c * 0.5, c * 0.68, c * 0.96, c * 1.12, c * 1.36], A = (r, t) => [cos(t) * r, z + sin(t) * r], P = [];
    R0.forEach((r, i) => { const e = i > 3 ? 0.42 : i > 1 ? 0.34 : 0.2; P.push(ln(arcp(0, z, r, e, PI - e), i % 2 ? 0.14 : 0.22, i % 2 ? CREAM : YEL, 0.52)); });
    for (const [i, n] of [[0, 9], [2, 14]]) for (let k = 0; k <= n; k++) { const e = i ? 0.36 : 0.22, t = e + (PI - 2 * e) * k / n; P.push(ln([A(R0[i], t), A(R0[i + 1], t)], 0.12, CREAM, 0.42)); }
    return { heart: [0, z], spawn: [-a * 0.44, c * 0.24, -0.1 + 0.35], cats: [[a - 5.6, -c + 5.6], [-a + 5.6, -c + 5.6]],
      at: [['light', ...A(R0[2], PI / 2), -PI / 2], ['light', ...A(R0[2] - 1, 0.42), PI], ['light', ...A(R0[2] - 1, PI - 0.42), 0], ['car', ...A((R0[2] + R0[3]) / 2, PI / 2 - 0.5), PI / 2 - 0.5], ['s', a * 0.7, c * 0.66, -0.4], ['s', -a * 0.7, c * 0.66, 0.4], ['wide', 0, c - 5.6, 0], ['small', a - 6, -c * 0.32, -0.4], ['small', -a + 6, -c * 0.32, 0.4], ['s', a * 0.42, -c + 6, -0.2]],
      paint: [...P, arrow(a - 4.6, c * 0.2, UP), arrow(-a + 4.6, c * 0.2, DOWN), manhole(0, c * 0.02)],
      words: [[a * 0.66, c * 0.9, 2, 0]], wet: [[...A(c * 0.82, PI * 0.62), 2.6], [...A(c * 0.86, PI * 0.56), 1.8], [...A(c * 0.82, 0.7), 2.4], [-a * 0.8, -c * 0.62, 2.8], [a * 0.82, c * 0.4, 2.2], [-a * 0.36, c * 0.84, 2.2]], play: [[a * 0.3, c * 0.02], [-a * 0.3, c * 0.72], [a * 0.8, -c * 0.6]], plain: true };
  },
  avenue(a, c) { // a wide street straight up to the heart, lamps in pairs
    const w = 9.5, z = -c * 0.42;
    return { heart: [0, z], spawn: [0, c * 0.84, -PI / 2], cats: [[a - 6, c - 6], [-a + 6, -c + 6], [-a + 6, c - 6]],
      at: [['light', -w, c * 0.56, 0], ['light', w, c * 0.56, PI], ['light', -w, c * 0.12, 0], ['light', w, c * 0.12, PI], ['s', -a * 0.64, -c * 0.1, 0.2], ['s', a * 0.64, -c * 0.1, -0.2], ['car', a * 0.66, c * 0.36, PI], ['small', -a * 0.66, c * 0.36, 0.2], ['wide', -a * 0.62, -c + 6, 0], ['small', a * 0.62, -c + 6, 0]],
      paint: [ln([[-w, c - 1], [-w, z + 5]], 0.22, YEL, 0.55), ln([[w, c - 1], [w, z + 5]], 0.22, YEL, 0.55), ln([[0, c * 0.44], [0, z + 12]], 0.2, CREAM, 0.5, [2, 2]), ln(arcp(0, z, hypot(w, 5), Math.atan2(5, -w), TAU + Math.atan2(5, w)), 0.22, YEL, 0.55), crossing(0, c * 0.32, 0, w * 2 - 1, 3.4), bays(a * 0.66, c * 0.36, UP, floor(c * 0.8 / 3.1), { l: 6 }), bays(-a * 0.66, c * 0.36, DOWN, floor(c * 0.8 / 3.1), { l: 6 }), arrow(4.6, c * 0.72, UP), arrow(-4.6, c * 0.72, DOWN)],
      words: [[-4.7, c * 0.02, 1.9, 0], [4.7, c * 0.02, 1.9, 0]], wet: [[-a * 0.36, -c * 0.02, 2.6], [-a * 0.42, c * 0.08, 1.8], [a * 0.38, -c * 0.44, 2.8], [4, c * 0.52, 2.2], [-a * 0.8, -c * 0.4, 2.6], [a * 0.4, c * 0.8, 2.2]], play: [[a * 0.4, c * 0.1], [-a * 0.4, c * 0.66], [a * 0.36, -c * 0.66]], plain: true };
  },
  crescent(a, c) { // a half moon of small lights leaning toward one big one
    const x = a * 0.34, z = -c * 0.04, r = min(a * 0.86, c * 0.78), T = ['light', 's', 'light', 'small', 'light', 's', 'light'], A = (q, t) => [x + cos(t) * q, z + sin(t) * q];
    return { heart: [x, z], spawn: [-a * 0.26, c * 0.28, -0.75], cats: [[a - 5.6, -c + 5.6], [a - 5.6, c - 5.6], [-a + 5.6, c - 5.6]],
      at: [...T.map((g, k) => { const t = PI / 2 + 0.12 + k * (PI - 0.24) / 6; return [g, ...A(r, t), g === 'light' ? t + PI : 0.1]; }), ['wide', a * 0.44, c - 5.8, 0], ['car', a - 6, -c * 0.02, UP], ['small', -a + 6, -c + 6, 0.4]],
      paint: [ln(arcp(x, z, r, PI / 2, PI * 1.5), 0.3, YEL, 0.52), ln(arcp(x, z, r - 1, PI / 2 + 0.03, PI * 1.5 - 0.03), 0.12, CREAM, 0.5), ln(arcp(x - r * 0.42, z, r * 1.085, 1.18 + PI * 0, 1.18, 1), 0.1, CREAM, 0), ...Array.from({ length: 13 }, (_, k) => { const t = PI / 2 + 0.12 + k * (PI - 0.24) / 12; return ln([A(r - 1.6, t), A(r - (k % 2 ? 3 : 5.4), t)], 0.13, CREAM, 0.45); }), arrow(a - 4, c * 0.5, UP), arrow(...A(r * 0.62, PI), PI / 2)],
      words: [[-a * 0.7, c * 0.76, 2.4, 0]], wet: [[...A(r * 0.6, PI * 0.8), 3], [...A(r * 0.52, PI * 0.88), 2], [...A(r * 0.6, PI * 1.3), 2.6], [a * 0.8, c * 0.44, 2.4], [-a * 0.82, c * 0.4, 2.4], [a * 0.72, -c * 0.62, 2.2]], play: [[...A(r * 0.62, PI * 1.12)], [a * 0.72, c * 0.24], [a * 0.1, c * 0.78]] };
  },
  playground(a, c) { // ball court on one side, hopscotch and a big star on the other
    const x = a * 0.42, w = a * 0.86, d = c * 1.08, z = c * 0.1;
    return { heart: [-a * 0.44, -c * 0.24], spawn: [x - w * 0.3, z + d * 0.3, -0.5], cats: [[-a + 6, c - 6], [a - 5.6, -c + 5.6]],
      at: [['light', x - w / 2, z - d / 2, PI / 4], ['light', x + w / 2, z - d / 2, PI * 0.75], ['light', x + w / 2, z + d / 2, -PI * 0.75], ['light', x - w / 2, z + d / 2, -PI / 4], ['s', -a + 6.6, c * 0.18, 0.4], ['s', x, -c + 6, 0], ['small', -a * 0.44, c * 0.44, 0], ['wide', -a * 0.5, c - 5.6, 0], ['small', -a + 6, -c + 6, 0.4], ['car', x, c - 5.4, 0], ['s', x, z - d * 0.5, 0]],
      paint: [ln(rectp(x, z, w, d), 0.24, CREAM, 0.6), ln([[x - w / 2, z], [x + w / 2, z]], 0.16, CREAM, 0.55), circle(x, z, 4.4), ln(arcp(x, z - d / 2, 6, 0, PI), 0.16, CREAM, 0.55), ln(arcp(x, z + d / 2, 6, PI, TAU), 0.16, CREAM, 0.55), ln(starp(-a * 0.44, -c * 0.24, 9.4, 6.4, 10), 0.2, YEL, 0.55), ...hop(-a * 0.78, c * 0.6, -0.06), ...hop(-a * 0.3, c * 0.24, PI / 2 + 0.05), arrow(-a * 0.16, -c * 0.72, PI)],
      words: [[-a * 0.44, c * 0.08 + 4.2, 2.6, 0]], wet: [[x + w * 0.24, z - d * 0.2, 3], [x + w * 0.34, z - d * 0.12, 1.9], [x - w * 0.22, z + d * 0.08, 2.4], [-a * 0.8, -c * 0.62, 2.6], [-a * 0.1, c * 0.86, 2], [a * 0.84, -c * 0.66, 2]], play: [[x, z - 2], [x + w * 0.2, z + d * 0.2], [-a * 0.7, c * 0.36]], plain: true };
  },
  chequer(a, c) { // garden plots: a tidy grid with one square given to the heart
    const nx = 4, nz = 3, w = (a * 2 - 9) / nx, d = (c * 2 - 9) / nz, X = i => (i - (nx - 1) / 2) * w, Z = j => (j - (nz - 1) / 2) * d, P = [], gx = i => (i - nx / 2) * w, gz = j => (j - nz / 2) * d;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { P.push(ln(rectp(X(i), Z(j), w - 2.6, d - 2.6), 0.2, (i + j) % 2 ? YEL : CREAM, 0.46)); if ((i + j) % 2) for (let k = 1; k < 5; k++) P.push(ln([[X(i) - w / 2 + 2.6, Z(j) - d / 2 + 1.3 + k * (d - 2.6) / 5], [X(i) + w / 2 - 2.6, Z(j) - d / 2 + 1.3 + k * (d - 2.6) / 5]], 0.12, CREAM, 0.3)); }
    return { heart: [X(1), Z(1)], spawn: [gx(0) + 6, gz(2), 0], cats: [[X(3), Z(0)], [X(3), Z(2)], [X(0), Z(0)]],
      at: [['light', gx(3), gz(1), PI / 4], ['light', gx(3), gz(2), -PI / 4], ['s', X(3), Z(1), -0.2], ['s', X(2), Z(0), 0], ['small', X(0), Z(0), 0.2], ['light', gx(1), gz(1), PI * 0.75], ['car', X(2), Z(2), PI / 2], ['small', X(0), Z(2), 0.2], ['wide', X(1) + w / 2, c - 6, 0], ['s', X(3), Z(2), 0], ['light', X(1), Z(0), PI / 2]],
      paint: [...P, arrow(gx(2), gz(2), 0), arrow(gx(2), gz(1), PI)], words: [[X(2), Z(1), 2.4, 0]],
      wet: [[gx(2), gz(1) + 2, 2.6], [gx(2) + 2.4, gz(1), 1.8], [gx(1), gz(2) + 3, 2.4], [X(3) + 3, gz(2), 2.4], [X(0) - 2, gz(1), 2.2], [X(2), Z(0) + 5, 2]], play: [[X(2), Z(1) + 4], [X(0), Z(1)], [X(3), gz(1)]], plain: true };
  },
  spiral(a, c) { // one line winding in, with a light every so often along it
    const R0 = min(a, c) - 6.4, turns = 1.9, f = t => 5.5 + (R0 - 5.5) * t, A = t => { const g = -PI * 0.75 + (1 - t) * turns * TAU, k = 1 + (a / c - 1) * 0.75 * t; return [cos(g) * f(t) * k, sin(g) * f(t)]; }, pt = (q, o = 0) => Array.from({ length: 121 }, (_, k) => A(q + (1 - q) * k / 120).map((v, i) => v * (1 + o))), T = ['light', 's', 'light', 'small', 'light', 's', 'light', 'car', 'light'];
    return { heart: [0, 0], spawn: [-R0 * 0.62, c * 0.62, -0.05], cats: [[a - 5.4, -c + 5.4], [a - 5.4, c - 5.4], [-a + 5.4, c - 5.4]], spin: true,
      at: [...T.map((g, k) => { const p = A(1 - k * 0.079); return [g, ...p, g === 'light' ? Math.atan2(-p[1], -p[0]) : 0.1]; }), ['wide', 0, c - 5.7, 0]],
      paint: [ln(pt(0), 0.36, YEL, 0.52), ln(pt(0.1, 0.05), 0.12, CREAM, 0.42)], words: [[a * 0.74, c * 0.84, 2.2, 0]],
      wet: [[-a * 0.84, c * 0.1, 2.6], [-a * 0.76, c * 0.2, 1.8], [a * 0.3, c * 0.34, 2.6], [-a * 0.3, -c * 0.32, 2.6], [a * 0.82, -c * 0.3, 2.4], [a * 0.2, -c * 0.78, 2]], play: [[a * 0.34, -c * 0.1], [-a * 0.36, c * 0.1], [a * 0.8, c * 0.3]], plain: true };
  },
  pool(a, c) { // lane lines of an empty pool, deck chairs of light round the edge
    const w = a * 1.02, d = c * 0.98, x = -a * 0.2, z = c * 0.12, P = []; for (let k = 1; k < 6; k++) P.push(ln([[x - w / 2 + 2.4, z - d / 2 + k * d / 6], [x + w / 2 - 2.4, z - d / 2 + k * d / 6]], 0.16, [0.2, 0.42, 0.55], 0.5, [1.8, 1.2]));
    return { heart: [a * 0.62, -c * 0.34], spawn: [x - w * 0.36, z + d / 12 * 3, 0], cats: [[a - 5.6, c - 5.6], [-a + 5.6, -c + 5.6]],
      at: [['light', x - w / 2, z - d / 2, PI / 4], ['light', x - w / 2, z + d / 2, -PI / 4], ['light', x + w / 2, z + d / 2, -PI * 0.75], ['s', x + w / 2, z, -0.2], ['s', x, -c + 6, 0], ['light', x + w / 2 - 1, z - d / 2, PI * 0.75], ['small', x - w / 2, z, 0.2], ['wide', x, c - 5.6, 0], ['small', a * 0.62, c * 0.3, -0.3], ['car', a - 6.4, c * 0.02, UP], ['s', x, z - d / 2, 0]],
      paint: [ln(rectp(x, z, w, d), 0.42, [0.2, 0.42, 0.55], 0.6), ln(rectp(x, z, w + 1.6, d + 1.6), 0.12, CREAM, 0.5), ...P, arrow(a * 0.62, c * 0.62, UP), circle(a * 0.62, -c * 0.34, 7.4, { color: YEL, lw: 0.26 })],
      words: [[x + w * 0.22, z - d / 12, 2.2, 0], [x - w * 0.24, z - d / 12 * 3, 2.2, 0]], wet: [[x - w * 0.16, z + 1, 5], [x + w * 0.08, z + 3, 3.6], [x + w * 0.3, z - 3, 2.8], [a * 0.74, c * 0.5, 2.4], [-a * 0.8, -c * 0.68, 2.2], [a * 0.3, -c * 0.8, 2.2]], play: [[x, z - 3], [x + w * 0.3, z + 4], [a * 0.7, c * 0.1]], plain: true };
  },
};
export const LAYOUTS = Object.keys(L);

// ---------------------------------------------------------------- solid things and their room
const RAD = { lamp: 0.4, vending: 0.95, phonebooth: 0.95, ticketbooth: 1.15, lanterns: 0.4, carts: 1.15, kiosk: 1.15, scooter: 1.05, coveredcar: 1.35, horse: 1.05, buoy: 0.9, telescope: 0.7, snowman: 0.95, mailbox: 0.65, gaspump: 0.75, dumpster: 1.45, bench: 0.85, bollard: 0.36, speaker: 0.28, tent: 3.4, stall: 1.95, container: 2.7, container2: 2.7, boat: 2.4, pots: 0.95, skylight: 1.85, vent: 0.6, acunit: 1.3, watertank: 1.9, antenna: 0.3, chimney: 0.95, fir: 1.25, firTall: 1.6, firSmall: 0.75, tree: 1.3, treeTall: 1.66, sled: 0.6, logs: 1.1 };
const WAKE = { lanterns: 4, coveredcar: 2.4, carts: 2, horse: 1.8, ticketbooth: 1.8 }, HEART_R = { sign: 1.6, screen: 4.6, ferris: 4.6, lighthouse: 3.1, balloon: 2.1, pine: 2.4 };
const FACES_X = { scooter: 1, coveredcar: 1, horse: 1, carts: 1, lamp: 1, boat: 1 }; // fronts of everything else face the camera
const posts = p => p.type === 'lanterns' ? [-3.4, 3.4].map(s => ({ x: p.x + cos(p.h) * s, z: p.z + sin(p.h) * s, r: 0.35 })) : [p];
const seg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return hypot(px - ax - dx * t, pz - az - dz * t); };
class Room {
  constructor(hx, hz, heart, spawn) { this.hx = hx; this.hz = hz; this.H = heart; this.S = spawn; this.end = [spawn.x + cos(spawn.h) * 14, spawn.z + sin(spawn.h) * 14]; this.solids = [{ ...heart, heart: 1 }]; this.sleep = []; this.need = max(9, heart.r + 5) + 0.05; this.keep = []; }
  wall(x, z) { return min(this.hx - abs(x), this.hz - abs(z)); }
  free(x, z) { let m = 99; for (const s of this.solids) m = min(m, hypot(x - s.x, z - s.z) - s.r); return m; }
  lane(x, z) { return seg(x, z, this.S.x, this.S.z, ...this.end); }
  fits(p) {
    const parts = posts(p); if (p.sleeper && (this.wall(p.x, p.z) < 5.05 || this.free(p.x, p.z) < 5.05)) return false;
    for (const q of parts) {
      const w = this.wall(q.x, q.z) - q.r; if (w < -0.6 || (w > 1.15 && w < 2.45)) return false; if (this.lane(q.x, q.z) - q.r < 2.5 || hypot(q.x - this.S.x, q.z - this.S.z) - q.r < 3.2) return false;
      if (hypot(q.x - this.H.x, q.z - this.H.z) - q.r < this.need) return false;
      for (const s of this.solids) { const g = hypot(s.x - q.x, s.z - q.z) - s.r - q.r; if (g < 0.02 || (g > 1.15 && g < 2.45)) return false; }
      for (const s of this.sleep) if (hypot(s.x - q.x, s.z - q.z) - q.r < 5.05) return false;
      for (const k of this.keep) if (hypot(k.x - q.x, k.z - q.z) - q.r < k.r) return false;
    } return true;
  }
  add(p) { if (!this.fits(p)) return false; for (const q of posts(p)) this.solids.push({ x: q.x, z: q.z, r: q.r }); if (p.sleeper) this.sleep.push(p); return true; }
}

// ---------------------------------------------------------------- the calendar: which theme, palette and cat on which day
const pad = n => String(n).padStart(2, '0');
export const keyFor = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = key => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const keyOf = n => new Date(n * 864e5).toISOString().slice(0, 10);
const hash = (n, s) => (Math.imul(n + 1013, 2654435761) ^ Math.imul(s + 7, 1597334677)) | 0;
const pick = (R, list, w) => { let t = 0; const ws = list.map((x, i) => (t += max(0, w(x, i)), t)); if (t <= 0) return list[floor(R() * list.length)]; const u = R() * t; return list[ws.findIndex(v => u < v)]; };
const pickKey = (R, o) => pick(R, Object.keys(o), k => o[k]);
/** season('2026-12-25') -> { id, name, touch, weather, palettes, themes, toys, say?, event:bool } */
export function season(key) {
  const m = MONTHS[+key.slice(5, 7) - 1], md = key.slice(5), e = EVENTS.find(e => e.from <= e.to ? md >= e.from && md <= e.to : md >= e.from || md <= e.to);
  return { say: null, ...m, ...e, weather: e?.weather || m.weather, palettes: e?.palettes || m.palettes, themes: { ...m.themes, ...e?.themes }, toys: e?.toys || m.toys, touch: e?.touch || m.touch, event: !!e };
}
// Monday and Tuesday quick, Saturday big, Sunday strange.
const WEEK = [{ id: 'strange', k: 1, n: 8 }, { id: 'quick', k: 0.9, n: 6 }, { id: 'quick', k: 0.95, n: 6 }, { id: 'steady', k: 1, n: 7 }, { id: 'quiet', k: 1, n: 7 }, { id: 'lively', k: 1.02, n: 8 }, { id: 'big', k: 1.08, n: 9 }];
const TWIST = ['two toys', 'tiny', 'all fog', 'giant fireflies', 'sweepers', 'spiral'], SMALL = { corner: 3, rooftop: 2 }, BIG = { harbour: 3, snow: 3, fair: 2, drivein: 2 };
const memo = new Map(), EPOCH = 20454; // 2026-01-01
function plan(n) { // walks forward from a fixed day, so "not the same as last week" holds and every phone agrees
  if (memo.has(n)) return memo.get(n); const from = n >= EPOCH ? EPOCH : EPOCH - Math.ceil((EPOCH - n) / 400) * 400; let i = n; while (i > from && !memo.has(i - 1)) i--;
  for (; i <= n; i++) {
    const R = rng(hash(i, 1)), dow = (i + 4) % 7, S = season(keyOf(i)), past = []; for (let k = 1; k <= 9 && i - k >= from; k++) past.push(memo.get(i - k));
    const size = WEEK[dow].id, old = past.map(p => p.theme.id), oldP = past.slice(0, 7).map(p => p.pal.name), oldL = past.slice(0, 3).map(p => p.lay);
    const theme = pick(R, THEMES, t => old.includes(t.id) ? 0 : (1 + (S.themes[t.id] || 0) * 2 + max(...t.tags.map(g => S.themes[g] || 0))) * (size === 'quick' ? SMALL[t.edge] || 0.4 : size === 'big' ? BIG[t.edge] || 0.15 : 1));
    const pal = pick(R, PALETTES, p => oldP.includes(p.name) || p.mood === past[0]?.pal.mood ? 0 : 0.35 + (S.palettes[p.mood] || 0)), twist = size === 'strange' ? TWIST[(floor((i + 4) / 7) * 5 + 1) % TWIST.length] : null;
    const lay = twist === 'spiral' ? 'spiral' : pick(R, LAYOUTS, l => oldL.includes(l) || (l === 'spiral' && dow === 6) ? 0 : theme.lay.includes(l) ? (l === 'court' ? 3 : 6) : theme.tags.includes('sea') && l === 'pool' ? 1 : 0.05);
    const seen = past.slice(0, 2).map(p => p.toy), toy = pick(R, Object.keys(S.toys), t => seen[0] === t ? 0 : S.toys[t] * (seen[1] === t && t !== 'none' ? 0.3 : 1));
    memo.set(i, { theme, pal, lay, twist, dow, toy, prev: past[0]?.lay });
  } return memo.get(n);
}
const catOf = n => { const N = CATS.length, b = floor(n / N), R = rng(hash(b, 5)), o = CATS.map((_, i) => i); for (let i = N - 1; i > 0; i--) { const j = floor(R() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return CATS[o[((n % N) + N) % N]]; };

// ---------------------------------------------------------------- one lot
const LABEL = { perfect: 'Perfect circle', eight: 'Figure eight', broom: 'Tame Broom', great: 'Great bloom', chain: 'Chain of five', wakeAll: 'Wake everything', scene: 'Three big scenes', horse: 'Bring the horses home', vent: 'Ride every vent', snowman: 'Build a snowman' };
const SKILL = { projector: 'scene', horses: 'horse', vents: 'vent', snowballs: 'snowman', fog: 'great' };
const back = { store: 4.6, snackbar: 4.6, shed: 4.6, cabin: 5.6, tent: 6.4, stall: 3.8, tree: 5.4, treeTall: 6, fir: 6, firTall: 6.6, boat: 5, pots: 2.8 };
const wide = { store: 9, snackbar: 7, shed: 7, cabin: 7, tent: 6, stall: 4 };

// Vents go down in a figure the eye can find: a square, an arrowhead or an even line. ok(x, z) says where one may stand.
function airs(R, hx, hz, n, ok) {
  const nx = floor(hx / 2), nz = floor(hz / 2), W = nx * 2 + 1, g = new Uint8Array(W * (nz * 2 + 1)), at = (i, j) => abs(i) <= nx && abs(j) <= nz && g[(j + nz) * W + i + nx], sets = []; for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) g[(j + nz) * W + i + nx] = ok(i * 2, j * 2) ? 1 : 0;
  if (n > 3) for (let i = 4; i <= nx; i++) for (let j = -nz; j <= nz; j++) if (at(i, j) && at(-i, j)) for (let q = j + 6; q <= nz; q++) if (at(i, q) && at(-i, q)) sets.push([[-i, j], [i, j], [i, q], [-i, q]]);
  if (n > 4 && sets.length) for (let k = 0; k < 24; k++) { const o = sets[floor(R() * sets.length)], i = o[1][0], ys = []; for (let y = -nz; y <= nz; y++) if (at(0, y) && min(hypot(i, y - o[0][1]), hypot(i, y - o[2][1])) >= 4.6) ys.push(y); if (ys.length) return [...o, [0, ys[floor(R() * ys.length)]]].map(([a, b]) => [a * 2, b * 2]); }
  if (!sets.length) for (let i = 5; i <= nx; i++) for (let j = -nz; j <= nz; j++) if (at(i, j) && at(-i, j)) for (let y = -nz; y <= nz; y++) if (at(0, y) && y !== j && hypot(i, y - j) >= 5) sets.push([[-i, j], [0, y], [i, j]]);
  if (sets.length < 6) for (let st = 5; st < 9; st++) for (const m of [4, 3]) for (let i = -nx; i <= nx; i++) for (let j = -nz; j <= nz; j++) for (const [u, v] of [[1, 0], [0, 1]]) { const o = []; for (let q = 0; q < m && at(i + u * st * q, j + v * st * q); q++) o.push([i + u * st * q, j + v * st * q]); if (o.length === m) sets.push(o); }
  return sets.length ? sets[floor(R() * sets.length)].map(([i, j]) => [i * 2, j * 2]) : null;
}
function build(key, P, attempt) {
  const n = dayOf(key), R = rng(hash(n, 11 + attempt * 97)), S = season(key), { theme: T, twist, dow } = P, W = WEEK[dow], lay = attempt < 16 ? P.lay : ['ring', 'court', 'rows', 'crescent'].filter(l => l !== P.prev)[attempt % 3];
  const k = twist === 'tiny' ? 0.84 : W.k, [ex, ez] = EDGE[T.edge], hx = r1(ex * k), hz = r1(ez * k), m = R() < 0.5 ? -1 : 1;
  let wk = pickKey(R, S.weather); let toys = P.toy === 'none' ? [] : [P.toy];
  if (twist === 'two toys') { toys = [toys[0] || 'vents']; toys.push(pick(R, ['projector', 'vents', 'horses', 'snowballs'], t => toys.includes(t) ? 0 : t === 'snowballs' ? (S.toys.snowballs || 0) : 2)); }
  if (twist === 'all fog') { toys = ['fog']; wk = 'mist'; } if (twist === 'tiny') toys = R() < 0.5 ? ['vents'] : []; if (twist === 'giant fireflies' || twist === 'sweepers') toys = []; if (twist === 'giant fireflies') wk = pick(R, ['clear', 'drizzle'], () => 1);
  if (toys.includes('snowballs') && !toys.includes('fog') && WEATHER[wk].kind !== 'snow') wk = 'snow';
  const w = WEATHER[wk], snow = w.kind === 'snow', hearts = T.hearts.filter(t => k > 0.9 || HEART_R[t] < 3.2), ht = toys.includes('projector') && T.hearts.includes('screen') ? 'screen' : pick(R, hearts.length ? hearts : ['sign'], t => t === 'sign' ? 0.9 : 1);
  const G = L[lay](hx, hz, R, R() < 0.5), X = x => r2(x * m), dir = h => m < 0 ? PI - h : h, front = h => m * h, hd = (type, h = 0) => r2(FACES_X[type] ? dir(h) : front(h));
  const hr = HEART_R[ht], hn = max(9, hr + 5) + 0.1, heart = { type: ht, x: X(max(-hx + hn, min(hx - hn, G.heart[0]))), z: r2(max(-hz + hn, min(hz - hn, G.heart[1]))), h: 0, r: hr }, spawn = { x: X(G.spawn[0]), z: r2(G.spawn[1]), h: r2(dir(G.spawn[2])) };
  if (spawn.h > PI) spawn.h = r2(spawn.h - TAU); const M = new Room(hx, hz, heart, spawn); if (M.lane(heart.x, heart.z) - hr < 2.4 || M.wall(...M.end) < 4.2) return null;
  // the cat gets the quietest corner the layout offers
  const cats = [...G.cats, [-hx + 6, hz - 6], [hx - 6, -hz + 6], [hx - 6, hz - 6], [-hx + 6, -hz + 6]].map(([x, z]) => [X(x), r2(z)]).filter(([x, z]) => M.wall(x, z) >= 4.4 && M.free(x, z) >= 4.4 && hypot(x - spawn.x, z - spawn.z) > 18.5); if (!cats.length) return null;
  const C = catOf(n), cat = { x: cats[0][0], z: cats[0][1], h: r2(Math.atan2(-cats[0][1], -cats[0][0])), name: C.name, coat: C.coat }; M.keep.push({ x: cat.x, z: cat.z, r: 4.4 });
  // sleepers, in the layout's order of importance
  const props = [], cyc = { s: 0, small: 0, car: 0 }, o0 = floor(R() * 3), put = (type, x, z, h, sleeper) => { const p = { type, x, z, h, sleeper, r: RAD[type], wakeR: sleeper ? WAKE[type] || 1.5 : 0 }; if (!M.add(p)) return null; props.push(p); return p; };
  let horses = toys.includes('horses') ? 3 : 0, lanterns = S.touch === 'lanterns' ? 2 : 0; const want = twist === 'tiny' ? 5 : W.n;
  const lights = G.at.filter(q => q[0] === 'light'), order = horses ? [...lights.slice(0, 2), ...G.at.filter(q => q[0] !== 'light' && q[0] !== 'wide'), ...lights.slice(2), ...G.at.filter(q => q[0] === 'wide')] : G.at; // three horses need three stalls
  for (const [tag, x, z, h] of order) {
    if (M.sleep.length >= want) break; let type;
    if (horses && tag !== 'light' && tag !== 'wide') type = 'horse'; else if (tag === 'wide' || (lanterns && tag === 's')) type = 'lanterns'; else if (tag === 'light') type = 'lamp'; else type = T[tag][(cyc[tag] + o0) % T[tag].length];
    if (type === 'snowman' && !snow) type = 'mailbox'; const px = X(x), pz = r2(z), turn = type === 'horse' ? r2(dir(h || 0) + 0.4) : type === 'lanterns' ? 0 : hd(type, h);
    if (put(type, px, pz, turn, true)) { if (type === 'horse') horses--; else if (cyc[tag] != null) cyc[tag]++; if (type === 'lanterns') lanterns--; }
  }
  if (horses) { for (const p of props) if (horses && p.type !== 'lamp' && p.type !== 'horse' && p.type !== 'lanterns') { p.type = 'horse'; p.r = RAD.horse; p.wakeR = WAKE.horse; horses--; } if (horses) return null; }
  if (M.sleep.length < min(want, 5) + (attempt < 6 && want > 6 ? 1 : 0)) return null;
  // vents: far from each other and from everything solid
  let vents = null; if (toys.includes('vents')) {
    vents = airs(R, hx, hz, k < 0.92 ? 3 : dow === 6 ? 5 : 4, (x, z) => M.wall(x, z) >= 5.4 && M.free(x, z) > 3.8 && M.lane(x, z) > 3.4 && hypot(x - cat.x, z - cat.z) > 4.6 && !props.some(p => p.type === 'lanterns' && hypot(p.x - x, p.z - z) < 6.5)); if (!vents) return null; for (const [x, z] of vents) M.keep.push({ x, z, r: 3.7 });
  }
  // scenery stands with its back to the fence, in ones and twos, never on the empty side
  const side = (type, u, e) => { const r = RAD[type], g = r + 0.45; return e === 0 ? put(type, r2(u * hx), r2(-hz + g), 0, false) : e === 1 ? put(type, r2(hx - g), r2(u * hz), r2(FACES_X[type] ? DOWN : UP), false) : put(type, r2(-hx + g), r2(u * hz), DOWN, false); };
  const f = R() < 0.5 ? -1 : 1; let solids = 0; [[0, -0.62 * f, 0], [0, 0.34 * f, 1], [f > 0 ? 1 : 2, 0.24, 2], [f > 0 ? 2 : 1, -0.5, 1], [0, 0.86 * f, 0]].forEach(([e, u, i]) => { if (solids > (hx > 34 ? 3 : 2)) return; const type = T.side[(i + o0) % T.side.length], big = RAD[type] > 2.2; if (side(type, u, e)) { solids++; if (!big) { const step = (RAD[type] * 2 + 0.5) / (e ? hz : hx); if (R() < 0.55) side(type, u + (u > 0 ? -step : step), e); } } });
  // backdrop: the main building faces the heart, the rest keep an even beat
  const B = (type, x, z, o) => ({ type, x: r2(x), z: r2(z), h: 0, sleeper: false, r: 0, wakeR: 0, ...o }), scene = [B('edge_' + T.edge, 0, 0, k === 1 ? {} : { scale: k })];
  if (T.back[0] !== 'none') { const b = T.back, x0 = heart.x * -0.55, main = b[0]; scene.push(B(main, x0, -hz - back[main])); const gap = (wide[main] || 3) + 6; b.slice(1).forEach((t, i) => { const s = i % 2 ? -1 : 1, x = x0 + s * (gap + (wide[t] || 2) + floor(i / 2) * 10) * (x0 > 0 ? -1 : 1); if (abs(x) < hx + 4) scene.push(B(t, x, -hz - back[t])); });
    if (T.tags.includes('green') || T.tags.includes('snowy') || T.sky === 'field' || T.sky === 'forest') { const [t1, t2] = snow || T.edge === 'snow' ? ['fir', 'firTall'] : ['tree', 'treeTall']; for (const s of [-1, 1]) { scene.push(B(t2, s * (hx - 3), -hz - 6.2), B(t1, s * (hx - 7.4), -hz - 5.6)); scene.push(B(t2, s * (hx + 5.4), -hz * 0.55), B(t1, s * (hx + 5), -hz * 0.3)); } } }
  if (snow) for (const p of [...props, ...scene]) { if (p.type === 'tree') p.type = 'fir'; else if (p.type === 'treeTall') p.type = 'firTall'; }
  // loose things: a neat line, a pair, a stack beside whatever they belong to
  const loose = [], drop = (type, x, z, h) => { const p = { type, x: r2(x), z: r2(z), h: r2(h ?? (x * 1.7 + z) % TAU), sleeper: false, r: 0, wakeR: 0 }; if (M.wall(p.x, p.z) < 1.2 || M.free(p.x, p.z) < 0.9 || hypot(p.x - spawn.x, p.z - spawn.z) < 3.4 || hypot(p.x - cat.x, p.z - cat.z) < 1.6 || loose.some(q => hypot(q.x - p.x, q.z - p.z) < 1.05) || vents?.some(v => hypot(v[0] - p.x, v[1] - p.z) < 3)) return false; loose.push(p); return true; };
  if (toys.includes('snowballs')) { for (const [x, z] of G.play) drop('snowball', X(x), z); for (const [x, z] of [[0.3, 0.3], [-0.3, -0.5], [0.6, -0.2], [-0.6, 0.4]]) if (loose.length < 3) drop('snowball', X(x * hx), z * hz); if (loose.length < 3) return null; }
  const [ta, tb] = T.toys, host = props.filter(p => p.type !== 'lamp' && p.type !== 'lanterns' && p.type !== 'horse'), maxT = 11;
  G.play.forEach(([x, z], i) => { const px = X(x), t = i ? tb : ta; if (toys.includes('snowballs') && i !== 1) return; if (t === 'cone' || i === 2) for (let j = -1; j < 2; j++) drop('cone', px + j * 1.6, z + (i === 2 ? j * 0.5 : 0)); else { drop(t, px, z); drop(t, px + 1.5 * m, z + 1); } });
  host.forEach((p, i) => { if (loose.length >= maxT) return; const s = p.x > 0 ? -1 : 1; if (p.sleeper) { if (i % 2) drop('trashcan', p.x + s * (p.r + 1.15), p.z - 0.5); else { drop(ta === 'cone' ? 'crate' : ta, p.x + s * (p.r + 1.3), p.z + 0.2, 0.3); drop('crate', p.x + s * (p.r + 1.5), p.z + 1.4, 0.9); } } });
  for (const [x, z] of [[-0.9, 0.9], [0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]]) if (loose.length < 7) { drop('crate', x * hx, z * hz, 0.3); drop(tb, x * hx - Math.sign(x) * 1.5, z * hz + 0.3); } if (loose.length < 6) return null;
  // paint
  const flip = d => d.pts ? { ...d, pts: d.pts.map(([x, z]) => [r2(x * m), r2(z)]) } : { ...d, x: r2(d.x * m), z: r2(d.z), h: r2(d.kind === 'arrow' ? dir(d.h) : front(d.h)) };
  const clip = d => { if (!d.pts || d.pts.every(([x, z]) => M.wall(x, z) > 0.5)) return [d]; const o = []; let run = []; for (const q of d.pts) { if (M.wall(...q) > 0.7) run.push(q); else { if (run.length > 1) o.push(run); run = []; } } if (run.length > 1) o.push(run); return o.map(pts => ({ ...d, pts })); };
  const decals = G.paint.map(flip).flatMap(clip).filter(d => d.a !== 0 && (d.kind !== 'arrow' || (M.free(d.x, d.z) > 2.2 && !vents?.some(v => hypot(v[0] - d.x, v[1] - d.z) < 4.2)))), rs = hr + 1.1, seal = floor(R() * 4);
  if (!G.plain) { if (seal === 0) decals.push(circle(heart.x, heart.z, rs, { color: YEL, lw: 0.3, a: 0.65 }), circle(heart.x, heart.z, rs + 0.8, { color: YEL, lw: 0.12, a: 0.5 })); else if (seal === 1) decals.push(ln(starp(heart.x, heart.z, rs + 3.4, rs + 1.2, 12).map(q => q.map(r2)), 0.18, YEL, 0.55), circle(heart.x, heart.z, rs + 3.8, { lw: 0.14, a: 0.45 })); else if (seal === 2) decals.push(circle(heart.x, heart.z, rs + 2.6, { color: YEL, lw: 0.26 }), ...[0, 1, 2, 3].map(q => arrow(r2(heart.x + cos(q * PI / 2 + PI / 4) * (rs + 1.1)), r2(heart.z + sin(q * PI / 2 + PI / 4) * (rs + 1.1)), r2(q * PI / 2 + PI * 1.25), { l: 1.9, w: 0.9, color: YEL }))); else decals.push(ln(rectp(heart.x, heart.z, rs * 2 + 2, rs * 2 + 2).map(q => q.map(r2)), 0.24, YEL, 0.6), ln(rectp(heart.x, heart.z, rs * 2 + 3.4, rs * 2 + 3.4).map(q => q.map(r2)), 0.1, YEL, 0.5)); }
  else decals.push(circle(heart.x, heart.z, rs, { color: YEL, lw: 0.22, a: 0.6 }));
  const words = S.touch === 'year' ? [S.id === 'lastnight' ? String(+key.slice(0, 4) + 1) : key.slice(0, 4)] : T.words, w0 = lay === 'avenue' ? 0 : floor(R() * words.length); (lay === 'avenue' ? [...G.words].sort((p, q) => X(p[0]) - X(q[0])) : G.words).forEach(([x, z, size], i) => { const text = words[(w0 + i) % words.length], half = text.length * size * 0.3 + 0.6, cx = max(-hx + half + 1, min(hx - half - 1, X(x))); if (M.free(cx, z) > 2.1 && !vents?.some(v => abs(v[1] - z) < 4.2 && abs(v[0] - cx) < half + 3)) decals.push({ kind: 'text', text, x: r2(cx), z: r2(z), h: 0, size: text.length > 6 ? r2(size * 0.8) : size, color: CREAM, a: 0.6 }); });
  if (vents) for (const [x, z] of vents) decals.push(circle(x, z, 2.7, { color: YEL, lw: 0.2, a: 0.55 }));
  for (const p of props) if (p.type === 'gaspump' || p.type === 'container' || p.type === 'container2') decals.push(ln(rectp(p.x, p.z, p.r * 2 + 1.6, min(p.r * 2 + 1.2, 6)).map(([x, z]) => [r2(max(-hx + 0.5, min(hx - 0.5, x))), r2(max(-hz + 0.5, min(hz - 0.5, z)))]), 0.16, YEL, 0.45));
  if (T.edge === 'rooftop') for (const u of [-0.5, 0.5]) decals.unshift(ln([[-hx + 1, r2(u * hz)], [hx - 1, r2(u * hz)]], 0.1, SEAM, 0.5), ln([[r2(u * hx), -hz + 1], [r2(u * hx), hz - 1]], 0.1, SEAM, 0.5));
  if (T.edge === 'harbour') decals.unshift(ln([[-hx + 1, r2(-hz + 1.4)], [hx - 1.4, r2(-hz + 1.4)], [r2(hx - 1.4), hz - 1]], 0.3, YEL, 0.5));
  { const [x, z] = G.play[1], a0 = r2(R() * TAU); decals.push(...skid(X(x), z, 5.6, a0, a0 + 2.1).map(d => ({ ...d, pts: d.pts.map(q => q.map(r2)) })).filter(d => d.pts.every(q => M.wall(...q) > 0.6))); }
  // drifts of leaves or petals gather in two corners and thin out, the way wind leaves them
  if (S.touch === 'leaves' || S.touch === 'blossom') { const K = S.touch === 'leaves' ? [[0.5, 0.13, 0.02], [0.62, 0.28, 0.03], [0.34, 0.06, 0.02]] : [[0.8, 0.36, 0.42], [0.9, 0.6, 0.62], [0.72, 0.24, 0.32]]; for (const [sx, sz, cnt] of [[m, -1, 46], [-m, 1, 34]]) for (let i = 0; i < cnt; i++) { const u = R() ** 2 * hx * 0.9, v = R() ** 2.4 * 7, sw = R() < 0.6; const x = sx * (hx - 0.8 - (sw ? u : v)), z = sz * (hz - 0.8 - (sw ? v : u * 0.8)); decals.push({ kind: 'circle', fill: true, x: r2(x), z: r2(z), h: 0, r: r2(0.12 + R() * 0.12), color: K[i % 3], a: 0.7 }); } }
  // water: pairs that overlap, so they read as one natural pool
  const nw = min(G.wet.length, w.n + (S.touch === 'mirrors' ? 2 : 0)), grow = (w.n > 5 ? 1.35 : 1) * (S.touch === 'mirrors' ? 1.2 : 1), puddles = G.wet.slice(0, nw).map(([x, z, r]) => ({ x: X(x), z: r2(z), r: r2(r * grow) })).filter(p => M.wall(p.x, p.z) > p.r * 0.7);
  // light and air
  const sk = [...SKY[snow ? 'snow' : S.touch === 'dusk' ? 'dusk' : S.touch === 'stars' ? 'moon' : { town: 'ink', field: 'field', fair: 'plum', sea: 'tide', city: 'city', forest: 'moon' }[T.sky]]], pal = { sky0: [...sk[0]], sky1: [...sk[1]], fog: [...sk[2]], ambient: [...sk[3]], asphalt: [...sk[4]], puddle: min(0.7, r2(w.puddle + (S.touch === 'mirrors' ? 0.12 : 0))), trail: P.pal.trail.map(c => [...c]), flowers: P.pal.flowers.map(c => [...c]) };
  const giant = twist === 'giant fireflies', motes = giant ? 72 : round((22 + hx * hz / 140) * (S.touch === 'fireflies' ? 1.5 : 1) * (twist === 'tiny' ? 0.8 : 1)), brooms = twist === 'sweepers' ? 4 : dow === 5 || (dow === 6 && R() < 0.5) ? 1 + (R() < 0.35) : R() < 0.12 ? 1 : 0;
  const skills = twist === 'sweepers' ? ['broom'] : toys[0] === 'fog' ? ['great', 'chain', 'perfect', 'eight'] : toys.length ? [SKILL[toys[0]]] : ['perfect', 'eight', 'chain', 'great', 'wakeAll', ...(brooms ? ['broom'] : [])], skill = skills[floor(R() * skills.length)], bouquet = giant ? 8 : max(5, min(8, round(motes / 5.5) + (W.id === 'quick' ? -1 : 0)));
  const ang = R() * TAU, wind = [r2(cos(ang) * (w.amount * 0.9 + 0.1)), r2(sin(ang) * (w.amount * 0.35 + 0.05))], swift = round((44 + hx * hz * 0.018 + (toys.length ? 6 : 0)) / 2) * 2;
  const lot = { id: 'daily', swift, name: T.name, half: [hx, hz], toys, skill, bouquet, weather: { kind: w.kind, amount: w.amount, fog: twist === 'all fog' ? 0.66 : w.fog, wind }, pal, heart, spawn, brooms, motes, skyline: T.sky, cat, props: [...scene, ...props, ...loose], decals, puddles };
  if (vents) lot.vents = vents; if (toys.includes('horses')) lot.herd = [r2(M.end[0]), r2(M.end[1])];
  const say = { 'two toys': null, tiny: 'the small one', 'all fog': 'all fog', 'giant fireflies': 'fireflies everywhere', sweepers: 'sweepers on strike', spiral: 'round and round' }[twist] || (S.say && [].concat(S.say)[n % [].concat(S.say).length]) || w.say[floor(R() * w.say.length)];
  return { key, name: `${T.name}, ${say}`, lot, season: { id: S.id, name: S.name, touch: S.touch, event: S.event, weather: wk }, toys: [...toys], goals: [{ label: 'Find the cat', kind: 'cat', n: 1 }, { label: `Bouquet of ${bouquet}`, kind: 'bouquet', n: bouquet }, { label: LABEL[skill], kind: skill, n: { scene: 3, horse: 3, chain: 5, vent: vents?.length, wakeAll: M.sleep.length }[skill] || 1 }], cat: { name: C.name, coat: C.coat, id: C.id, look: { ...C.look } }, theme: T.id, palette: P.pal.name, layout: lay, twist, day: W.id };
}
/** The whole night for a date key. Same key, same night, on every device. Returns a fresh object each time. */
export function tonight(key) { const P = plan(dayOf(key)); for (let i = 0; i < 40; i++) { const o = build(key, P, i); if (o) { o.tries = i; return o; } } throw new Error('no lot for ' + key); }
