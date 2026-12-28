// AFTERGLOW seasons: the year as a table. Read by src/art/daily.js, which builds Tonight's Lot from it. Data only, no code to change here.
//
// HOW TO ADD AN EVENT (two minutes)
//   1. Copy a line in EVENTS, give it an id, dates as 'MM-DD' (from and to are both included, and may run over new year).
//   2. Fill in only what should change. Everything left out comes from the month. Weights are plain numbers: 0 = never, 1 = sometimes, 5 = a lot.
//        say      the words after the place name, "Laundromat, lantern night". A list takes turns, one per date; null in a list lets the weather speak that night.
//        weather  clear drizzle rain downpour mist snow blizzard
//        palettes red orange gold green teal blue violet pink pale
//        themes   any theme id or tag from daily.js (town road roof sea fair green cosy sport snowy food)
//        toys     none projector horses fog vents snowballs
//        touch    one gentle extra: lanterns blossom leaves dusk stars fireflies mirrors frost year
//   3. Run: node tools/check-daily.mjs      The first matching event wins, so put short events above long ones.
//   Changing a date that has already passed redraws that old night, so add events for the future only.
//   Example:  { id: 'picnic', name: 'Midsummer picnic', from: '06-20', to: '06-22', say: 'picnic night', themes: { green: 5, food: 3 }, touch: 'fireflies' },

export const MONTHS = [
  { id: 'jan', name: 'Deep winter', weather: { clear: 2, drizzle: 1, rain: 2, mist: 2, snow: 5, blizzard: 1 }, palettes: { blue: 3, pale: 3, gold: 2, violet: 2 }, themes: { snowy: 4, cosy: 3 }, toys: { snowballs: 3, projector: 2, vents: 2, fog: 1, horses: 1, none: 1 }, touch: 'frost' },
  { id: 'feb', name: 'Late winter', weather: { clear: 2, drizzle: 2, rain: 3, mist: 2, snow: 3 }, palettes: { pink: 3, red: 2, violet: 2, pale: 2 }, themes: { cosy: 4, snowy: 2 }, toys: { snowballs: 2, projector: 2, fog: 1, vents: 2, horses: 1, none: 1 }, touch: 'stars' },
  { id: 'mar', name: 'First thaw', weather: { clear: 1, drizzle: 4, rain: 4, mist: 2, downpour: 1 }, palettes: { green: 3, teal: 2, pale: 2, pink: 1 }, themes: { town: 2, green: 2 }, toys: { fog: 2, projector: 1, vents: 2, horses: 1, none: 1 }, touch: 'mirrors' },
  { id: 'apr', name: 'Blossom', weather: { clear: 2, drizzle: 4, rain: 3, mist: 1 }, palettes: { pink: 5, green: 2, pale: 2 }, themes: { green: 4, town: 1 }, toys: { horses: 2, vents: 1, projector: 1, fog: 1, none: 1 }, touch: 'blossom' },
  { id: 'may', name: 'Warm rain', weather: { clear: 3, drizzle: 4, rain: 3 }, palettes: { green: 3, pink: 2, gold: 2, teal: 2 }, themes: { green: 3, sport: 2, food: 2 }, toys: { horses: 2, vents: 2, projector: 1, none: 1 }, touch: 'fireflies' },
  { id: 'jun', name: 'Long dusk', weather: { clear: 5, drizzle: 3, rain: 1, mist: 1 }, palettes: { orange: 3, gold: 3, pink: 2, violet: 2 }, themes: { sea: 3, food: 2, road: 1 }, toys: { projector: 3, vents: 2, horses: 2, none: 1 }, touch: 'dusk' },
  { id: 'jul', name: 'High summer', weather: { clear: 5, drizzle: 2, downpour: 2 }, palettes: { blue: 3, orange: 3, teal: 3 }, themes: { sea: 4, sport: 2, fair: 2 }, toys: { horses: 3, projector: 2, vents: 2, none: 1 }, touch: 'dusk' },
  { id: 'aug', name: 'Warm nights', weather: { clear: 4, drizzle: 2, downpour: 2, mist: 1 }, palettes: { gold: 3, teal: 2, red: 2, orange: 2 }, themes: { fair: 4, sea: 2, road: 2 }, toys: { horses: 3, projector: 2, vents: 1, none: 1 }, touch: 'fireflies' },
  { id: 'sep', name: 'Back to it', weather: { clear: 2, drizzle: 4, rain: 3, mist: 2 }, palettes: { gold: 3, teal: 2, blue: 2, orange: 1 }, themes: { town: 3, sport: 1 }, toys: { projector: 2, vents: 2, fog: 2, none: 1 }, touch: 'mirrors' },
  { id: 'oct', name: 'Falling leaves', weather: { clear: 2, drizzle: 3, rain: 3, mist: 4 }, palettes: { orange: 4, red: 3, gold: 2, violet: 2 }, themes: { green: 3, road: 2 }, toys: { fog: 3, horses: 1, projector: 1, none: 1 }, touch: 'leaves' },
  { id: 'nov', name: 'Dark early', weather: { drizzle: 3, rain: 4, downpour: 2, mist: 3 }, palettes: { red: 2, violet: 3, blue: 2, gold: 2 }, themes: { cosy: 4, town: 2 }, toys: { fog: 3, projector: 2, vents: 1, none: 1 }, touch: 'lanterns' },
  { id: 'dec', name: 'First snow', weather: { clear: 2, drizzle: 1, rain: 2, snow: 6 }, palettes: { gold: 3, red: 2, pale: 3, green: 2 }, themes: { snowy: 4, cosy: 3 }, toys: { snowballs: 3, projector: 2, vents: 1, horses: 1, none: 1 }, touch: 'frost' },
];

export const EVENTS = [
  { id: 'lastnight', name: 'Last night of the year', from: '12-31', to: '12-31', say: 'last night of the year', weather: { clear: 4, snow: 3 }, palettes: { gold: 5 }, themes: { roof: 4, fair: 3, town: 2 }, toys: { projector: 3, vents: 3 }, touch: 'year' },
  { id: 'newyear', name: 'New year', from: '01-01', to: '01-02', say: ['nobody up yet', 'a clean sheet'], weather: { clear: 3, snow: 4 }, palettes: { pale: 4, gold: 3 }, toys: { snowballs: 3, vents: 2, projector: 1 }, touch: 'year' },
  { id: 'firstsnow', name: 'First snow', from: '12-01', to: '12-03', say: 'first snow', weather: { snow: 1 }, palettes: { pale: 4, blue: 3 }, themes: { snowy: 5 }, toys: { snowballs: 1 }, touch: 'frost' },
  { id: 'longestnight', name: 'The longest night', from: '12-20', to: '12-22', say: 'the longest night', weather: { clear: 2, snow: 4 }, palettes: { violet: 3, blue: 3 }, touch: 'stars' },
  { id: 'midwinter', name: 'Midwinter lanterns', from: '12-23', to: '12-27', say: ['lantern light', 'everyone indoors', 'snow and lanterns'], weather: { snow: 1 }, palettes: { gold: 4, red: 3, green: 3 }, themes: { snowy: 4, cosy: 4 }, touch: 'lanterns' },
  { id: 'lanternweek', name: 'Lantern week', from: '02-12', to: '02-18', say: ['lantern week', null, 'lanterns out', 'every lantern lit'], palettes: { red: 4, gold: 4, pink: 2 }, themes: { food: 3, town: 2 }, touch: 'lanterns' },
  { id: 'blossom', name: 'Blossom week', from: '04-01', to: '04-10', say: ['blossom down', null, 'petals everywhere', null, 'pink puddles'], palettes: { pink: 6, pale: 2 }, themes: { green: 5 }, touch: 'blossom' },
  { id: 'midsummer', name: 'Longest day', from: '06-19', to: '06-23', say: ['still light at ten', 'the longest dusk'], weather: { clear: 1 }, palettes: { orange: 4, pink: 3, violet: 2 }, touch: 'dusk' },
  { id: 'shootingstars', name: 'Shooting stars', from: '08-11', to: '08-13', say: 'shooting stars', weather: { clear: 1 }, palettes: { blue: 3, violet: 4 }, themes: { roof: 4, green: 2 }, touch: 'stars' },
  { id: 'harvestmoon', name: 'Harvest moon', from: '09-20', to: '09-26', say: ['harvest moon', null, 'big low moon'], weather: { clear: 3, mist: 2 }, palettes: { gold: 5, orange: 3 }, themes: { green: 4, food: 3 }, touch: 'stars' },
  { id: 'leaves', name: 'Leaf fall', from: '10-15', to: '11-05', say: ['leaves coming down', null, 'leaves in the gutters', null, 'knee deep in leaves', null, null], palettes: { orange: 5, red: 3 }, themes: { green: 4 }, touch: 'leaves' },
];
