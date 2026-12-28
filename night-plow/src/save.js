// Player progress in localStorage. Works in memory when storage is blocked.
const KEY = 'nightplow.v1';
export const STAMPS = ['streets', 'hill', 'items'];
// Stamps needed before each night and vehicle opens. A def's own `need` wins.
const NIGHT_NEED = [0, 1, 2, 3, 5, 7, 9, 12];
const VEHICLE_NEED = { pip: 0, marigold: 3, comet: 7, whirligig: 12, dipper: 17, bigdipper: 17 };

const blank = () => ({ stamps: {}, best: {}, postcards: {}, vehicle: 'pip', muted: false, seenHints: {}, gold: {}, total: 0, days: {}, paints: [], paint: 'factory', opts: { left: false, calm: false, buzz: true } });
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

export function load() {
  const s = blank();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (isObj(raw)) for (const k in raw) if (!(k in s) || (isObj(s[k]) ? isObj(raw[k]) : typeof raw[k] === typeof s[k] && Array.isArray(raw[k]) === Array.isArray(s[k]))) s[k] = k === 'opts' ? { ...s.opts, ...raw.opts } : raw[k];
  } catch { /* blocked or damaged: start fresh */ }
  return s;
}

export function store(save) {
  // When the quota is full, let go of pictures one at a time and keep the progress.
  const slim = { ...save, postcards: { ...save.postcards }, days: { ...save.days } };
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(slim)); return true; }
    catch {
      const k = Object.keys(slim.postcards)[0];
      if (!k) { const d = Object.keys(slim.days).sort().filter((x) => slim.days[x].p); if (!d.length) return false; for (const x of d.slice(0, 30)) slim.days[x] = { ...slim.days[x], p: '' }; continue; } // then the oldest album pictures; their stamps stay
      delete slim.postcards[k];
    }
  }
}

// Every date's snowfall shares one slot, so daily pictures never pile up.
export const slotOf = id => /^(daily|tonight)/i.test(id) ? 'daily' : /^snow-?day/i.test(id) ? 'snowday' : String(id);
const isExtra = id => /^(daily|tonight|snow-?day)/i.test(id);

export const stampCount = save => Object.entries(save.stamps)
  .reduce((n, [id, s]) => n + (isExtra(id) ? 0 : STAMPS.filter(k => s?.[k]).length), 0);
export const nightNeed = (def, i) => def?.need ?? NIGHT_NEED[i] ?? 0;
export const nightOpen = (save, def, i) => stampCount(save) >= nightNeed(def, i);
export const vehicleNeed = v => v.need ?? VEHICLE_NEED[String(v.id).toLowerCase().replace(/[^a-z]/g, '')] ?? 0;
export const vehicleOpen = (save, v) => stampCount(save) >= vehicleNeed(v);

// Tonight's Snowfall, night by night. Everything only ever goes up, so playing again never costs a stamp.
const bits = (o, keys) => keys.reduce((n, k, i) => n | (o?.[k] ? 1 << i : 0), 0);
export const nightsIn = (save, month) => Object.keys(save.days).filter((d) => +d.slice(5, 7) === month + 1 && save.days[d].n).length;
export function recordDay(save, date, r, thumb = '', paintOf = null, goal = 10) {
  const was = save.days[date] || {}, own = r.awake && r.awake === r.total;
  save.days[date] = { n: 1, s: (was.s || 0) | bits(r.stamps, STAMPS), g: (was.g || 0) | bits(r.gold, ['time', 'hill', 'clean']), h: +Math.max(was.h || 0, r.hillH || 0).toFixed(2), t: own && r.time ? +Math.min(was.t || Infinity, r.time).toFixed(1) : was.t || 0, p: thumb || was.p || '' };
  const id = paintOf?.(+date.slice(5, 7) - 1), won = id && !save.paints.includes(id) && nightsIn(save, +date.slice(5, 7) - 1) >= goal ? id : null; // nights of the same month in any year count together
  if (won) save.paints.push(won); store(save); return won;
}

// The night to offer on the title: first open one with no Streets stamp, else first unfinished, else the last.
export function nextNight(save, nights) {
  const open = nights.map((d, i) => i).filter(i => nightOpen(save, nights[i], i));
  const st = i => save.stamps[slotOf(nights[i].id)] || {};
  return open.find(i => !st(i).streets) ?? open.find(i => STAMPS.some(k => !st(i)[k])) ?? open.at(-1) ?? 0;
}

// Folds a finished night into the save. Returns what is new so the result screen can show it.
export function recordResult(save, r, nights = [], vehicles = []) {
  const id = slotOf(r.id), before = stampCount(save);
  const had = save.stamps[id] || {}, fresh = STAMPS.filter(k => r.stamps?.[k] && !had[k]);
  save.stamps[id] = Object.fromEntries(STAMPS.map(k => [k, !!(had[k] || r.stamps?.[k])]));
  const b = save.best[id] || {};
  save.best[id] = {
    hill: Math.max(b.hill || 0, r.hillH || 0),
    time: r.time ? Math.min(b.time || Infinity, r.time) : b.time || 0,
    open: r.time ? Math.min(b.open || Infinity, r.time) : b.open || 0, // seconds until every street was open
    ...(r.awake && r.awake === r.total ? { bumps: Math.min(b.bumps ?? Infinity, r.bumps ?? Infinity) } : b.bumps != null ? { bumps: b.bumps } : {}),
    snow: Math.max(b.snow || 0, r.tonnes || 0),
    line: r.line || b.line || '', date: r.date || b.date || '', ...(r.day ? { day: r.day } : {}),
  };
  if (r.gold) { const g = save.gold[id] || {}; save.gold[id] = { time: !!(g.time || r.gold.time), hill: !!(g.hill || r.gold.hill), clean: !!(g.clean || r.gold.clean) }; }
  if (r.image) save.postcards[id] = r.keepsake || r.image; // the kept copy is smaller than the one you can save
  save.total = stampCount(save);
  store(save);
  const opened = (need) => need > before && need <= save.total;
  return {
    fresh,
    unlocks: [
      ...nights.filter((d, i) => opened(nightNeed(d, i))).map(d => ({ type: 'night', id: d.id, name: d.name })),
      ...vehicles.filter(v => opened(vehicleNeed(v))).map(v => ({ type: 'vehicle', id: v.id, name: v.name })),
    ],
  };
}
