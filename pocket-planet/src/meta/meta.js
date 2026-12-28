// What keeps going between planets: the quilt, the morning post, coats and seasons.
// Pure logic. No DOM, no storage, no clock of its own: load(), save(state) and now() are handed in.
import { LETTERS, STORIES, ERRANDS, SEASONS, FRIEND_TYPES } from './letters.js';

export const COATS = [
  { id: 0, name: 'Everyday' },
  { id: 1, name: 'Winter wool',  from: 2,  odds: .10 },
  { id: 2, name: 'Midnight',     from: 4,  odds: .04 },
  { id: 3, name: 'Sunday best',  from: 8,  odds: .018 },
  { id: 4, name: 'Gold thread',  from: 14, odds: .006 },
];
export const BORDER_EVERY = 7, MEDALLION_EVERY = 30;
const KINDS = ['clay', 'ice', 'ember', 'seed', 'cloud', 'geode', 'meadow', 'reef', 'maple', 'snow', 'star'];
export const BADGES = ['hoop', 'friend', 'moon', 'smoosh', 'spot', 'pest', 'wish', 'laps', 'grow', 'other'];
const LETTER_REST = 120, QUILT_REST = 8, LINES = Object.keys(LETTERS);

/* ---------- small helpers ---------- */
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const int = (x, d, lo, hi) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d);
const TYPES = new Set(FRIEND_TYPES), typeOf = (t) => (t === 'firefly' ? 'fireflies' : t);
export function dice(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.codePointAt(0)) >>> 0; return h; };
/** The calendar day where the player is, as a whole number. Daylight saving and time zones only ever move it by one. */
export function dayOf(ms) { const d = new Date(ms); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
export const dateOf = (day) => { const d = new Date(day * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const DAY0 = 18262, DAY9 = 60000; // 2020 to 2134: anything outside is a broken clock

export function seasonOn(day) {
  const { m, d } = dateOf(day), n = m * 100 + d; let out = null;
  for (const s of SEASONS) { const a = Math.round(s.from * 100), b = Math.round(s.to * 100); if (a <= b ? n >= a && n <= b : n >= a || n <= b) out = s; }
  return out;
}

/* ---------- the saved shape ----------
   { v, seed, day, n, cur:[letterId, planet, opened, have, claimed], read:{letterId: day}, met:{type:1}, coats:{type: bits}, owed:[gift], errands, posts, keys:[], q:[[sky,twist,tint,motif,badges,name,day], ...] } */
const blank = () => ({ v: 1, seed: 0, day: 0, n: 0, cur: null, read: {}, last: [], met: {}, coats: {}, owed: [], errands: 0, posts: 0, lastQ: 0, keys: [], q: [] });
const cutName = (s) => [...String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 40).join('');
function cleanPatch(p) {
  if (!Array.isArray(p)) return null; const [sky, twist, tint, motif, badges, name, day] = p;
  return [int(sky, 0, 0, 99), typeof twist === 'string' ? twist.slice(0, 16) : 0, int(tint, 0, 0, 11), typeof motif === 'string' && /^\w{1,24}$/.test(motif) ? motif : 'tree_round', typeof badges === 'string' ? badges.replace(/\D/g, '').slice(0, 6) : '', cutName(name) || 'Planet', int(day, 0, 0, DAY9)];
}
/** Any input, however damaged, becomes a usable state. What can be kept is kept. */
export function repair(raw) {
  if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = null; } }
  const s = blank(); if (!obj(raw)) return s;
  s.seed = int(raw.seed, 0, 0, 4294967295); s.day = int(raw.day, 0, 0, DAY9);
  for (const k of ['n', 'errands', 'posts', 'lastQ']) s[k] = int(raw[k], 0, 0, 1e7);
  if (obj(raw.read)) for (const id in raw.read) if (Object.hasOwn(LETTERS, id) && Number.isFinite(raw.read[id])) s.read[id] = int(raw.read[id], 0, 0, DAY9);
  if (Array.isArray(raw.last)) s.last = raw.last.filter((t) => TYPES.has(t)).slice(-6);
  if (obj(raw.met)) for (const t in raw.met) if (TYPES.has(t)) s.met[t] = 1;
  if (obj(raw.coats)) for (const t in raw.coats) if (TYPES.has(t)) { const b = int(raw.coats[t], 0, 0, 31); if (b) s.coats[t] = b; }
  if (Array.isArray(raw.owed)) s.owed = raw.owed.filter((k) => KINDS.includes(k)).slice(0, 5);
  if (Array.isArray(raw.keys)) s.keys = raw.keys.filter((k) => Number.isFinite(k)).slice(-12);
  if (Array.isArray(raw.q)) s.q = raw.q.map(cleanPatch).filter(Boolean);
  const c = raw.cur; if (Array.isArray(c) && typeof c[0] === 'string' && Object.hasOwn(LETTERS, c[0])) s.cur = [c[0], cutName(c[1]), c[2] ? 1 : 0, int(c[3], 0, 0, 999), c[4] ? 1 : 0];
  if (s.cur && LETTERS[s.cur[0]].kind === 'quilt' && !s.cur[1]) s.cur = null;
  return s;
}

/** createMeta({ load, save, now, met }): met is optional, a function giving the friend types the player already knows. */
export function createMeta({ load, save, now, met } = {}) {
  let raw = null; try { raw = load?.(); } catch { /* start fresh */ }
  const S = repair(raw); let dirty = false;
  if (!S.seed) { S.seed = (hash(clock()) ^ 0x5bd1e995) >>> 0 || 1; }
  const keep = () => { dirty = false; try { save?.(S); return true; } catch { return false; } };
  function clock() { let t = NaN; try { t = +(now ? now() : Date.now()); } catch { /* no clock */ } return t; }
  /** Today's day number. With a broken clock, the last day we were sure of. */
  function today() { const t = clock(), d = Number.isFinite(t) ? dayOf(t) : NaN; return d >= DAY0 && d <= DAY9 ? d : S.day || DAY0; }
  function meet() { try { for (const t0 of met?.() || []) { const t = typeOf(t0); if (TYPES.has(t) && !S.met[t]) { S.met[t] = 1; dirty = true; } } } catch { /* later */ } }

  /* ---------- the post ---------- */
  const left = (t) => { for (let i = 1; i <= STORIES[t].length; i++) if (!(`${t}.${i}` in S.read)) return i; return 0; };
  const rested = (id, day) => !(id in S.read) || day - S.read[id] >= LETTER_REST;
  function choose(day) {
    const r = dice(S.seed + day * 131), known = FRIEND_TYPES.filter((t) => S.met[t]); if (!known.length) return null;
    const pick = (a) => a[Math.floor(r() * a.length)], fresh = (l) => !S.last.slice(-2).includes(l.from), ok = (l) => S.met[l.from] && (!l.with || S.met[l.with]);
    const all = LINES.map((id) => LETTERS[id]), se = seasonOn(day);
    // 1. the season's own letters, now and then while it lasts, surely before it ends
    if (se) { const a = all.filter((l) => l.season === se.id && ok(l) && rested(l.id, day)); if (a.length && (r() < .4 || seasonOn(day + 2)?.id !== se.id)) return [pick(a.filter(fresh)) || pick(a)]; }
    // 2. every week or two, a letter about one of your own planets
    if (S.q.length >= 4 && S.n - S.lastQ >= QUILT_REST && r() < .45) {
      const a = all.filter((l) => l.kind === 'quilt' && ok(l) && fresh(l) && rested(l.id, day)); if (a.length) return [pick(a), pick(S.q.slice(0, -1))[5]];
    }
    const pairs = all.filter((l) => l.kind === 'pair' && ok(l) && !(l.id in S.read) && [l.from, l.with].every((t) => left(t) !== 1)), open = known.filter(left);
    // 3. two friends together, once you've heard from both
    if (pairs.length && (!open.length || r() < .16)) return [pick(pairs.filter(fresh)) || pick(pairs)];
    // 4. the next part of somebody's story. Threads already started come first, so a story never goes cold
    if (open.length) {
      let best = null, top = -1; const begun = open.filter((t) => left(t) > 1).length;
      for (const t of open) { const i = S.last.lastIndexOf(t), gap = i < 0 ? 7 : S.last.length - i, w = (gap <= 2 ? .02 : gap) * (left(t) > 1 ? 1 + left(t) * .5 : begun >= 5 ? .35 : 1.6) * (.35 + r()); if (w > top) { top = w; best = t; } }
      return [LETTERS[`${best}.${left(best)}`]];
    }
    // 5. all read: the ones you haven't seen for longest, then a short note
    const old = all.filter((l) => l.kind !== 'season' && l.kind !== 'quilt' && l.kind !== 'note' && ok(l) && rested(l.id, day)).sort((a, b) => S.read[a.id] - S.read[b.id]).slice(0, 6);
    if (old.length) return [pick(old.filter(fresh)) || pick(old)];
    const notes = all.filter((l) => l.kind === 'note' && ok(l)).sort((a, b) => (S.read[a.id] || 0) - (S.read[b.id] || 0)).slice(0, 3);
    if (notes.length) return [pick(notes)];
    return [all.filter((l) => l.kind === 'story' && ok(l)).sort((a, b) => S.read[a.id] - S.read[b.id])[0]];
  }
  const done = () => !!S.cur && S.cur[3] >= ERRANDS[LETTERS[S.cur[0]].errand][2];
  /** Moves the calendar on. A letter you haven't opened simply waits; a finished errand's rock is never lost. */
  function turn() {
    meet(); const d = today();
    if (S.day > d + 1) { // the clock was ahead and has been put right: don't make anyone wait for that date to come round again
      S.day = d; for (const id in S.read) if (S.read[id] > d) S.read[id] = d; dirty = true;
    }
    if (S.cur && !S.cur[2]) { if (d > S.day) { S.day = d; dirty = true; } return; }
    if (S.cur && d <= S.day) return;
    if (S.cur && S.cur[3] > 0 && !done() && d - S.day === 1 && new Date(clock()).getHours() < 4) return; // still playing past midnight
    const c = choose(d); if (!c || !c[0]) return;
    if (done() && !S.cur[4]) { S.owed.push(LETTERS[S.cur[0]].gift); S.owed = S.owed.slice(-5); }
    S.cur = [c[0].id, c[1] || '', 0, 0, 0]; S.day = d; dirty = true;
  }
  function post() {
    turn(); if (dirty) keep(); if (!S.cur) return null;
    const [id, planet, opened, have, claimed] = S.cur, l = LETTERS[id], [label, , need] = ERRANDS[l.errand];
    return { id, from: l.from, with: l.with, kind: l.kind, part: l.part, season: l.season, planet, text: l.text.replaceAll('{planet}', planet), again: !opened && id in S.read,
      errand: { id: l.errand, label, need, have: Math.min(have, need), done: have >= need }, gift: l.gift, opened: !!opened, claimed: !!claimed };
  }
  function openPost() {
    turn(); if (!S.cur) return null;
    if (!S.cur[2]) { const l = LETTERS[S.cur[0]]; S.cur[2] = 1; S.n++; S.read[l.id] = S.day; S.last = [...S.last, l.from].slice(-6); if (l.kind === 'quilt') S.lastQ = S.n; S.posts++; keep(); }
    return post();
  }
  /** The gift rock for a finished errand, once. Rocks earned on an earlier day come first. null when there's nothing to give. */
  function claimErrand() {
    turn(); if (S.owed.length) { const g = S.owed.shift(); keep(); return g; }
    if (!S.cur || !S.cur[2] || S.cur[4] || !done()) return null; S.cur[4] = 1; S.errands++; keep(); return LETTERS[S.cur[0]].gift;
  }
  /** Feed it bus events. Returns true at the moment today's errand is finished. */
  function progress(event, data) {
    const d = data || {}; if (event === 'resident') { const t = typeOf(d.type); if (TYPES.has(t) && !S.met[t]) { S.met[t] = 1; dirty = true; } }
    let fin = false;
    if (S.cur && S.cur[2] && !done()) { const e = ERRANDS[LETTERS[S.cur[0]].errand]; let hit = e[1] === event; if (hit && e[3]) { try { hit = !!e[3](d); } catch { hit = false; } } if (hit) { S.cur[3]++; dirty = true; fin = done(); } }
    if (fin || (dirty && event === 'resident')) keep(); return fin;
  }

  /* ---------- the quilt ---------- */
  const thaw = (p) => ({ sky: p[0], twist: p[1] || null, tint: p[2], motif: p[3], badges: [...p[4]].map((c) => BADGES[+c]), name: p[5], date: p[6] * 864e5, day: p[6] });
  const badgeOf = (g) => { const s = `${g?.id ?? g} ${g?.label ?? ''}`.toLowerCase(), M = [/hoop|thread/, /friend|guest|resident|welcome/, /moon/, /chain|smoosh/, /spot|cross/, /pest|moth|bop/, /wish/, /lap|round/, /grow|tree|flower|green/]; const i = M.findIndex((m) => m.test(s)); return i < 0 ? 9 : i; };
  const RARE = ['ufo', 'dragon', 'whale', 'phoenix', 'cat', 'narwhal', 'octopus', 'rabbit', 'lighthouse', 'moose', 'polarbear', 'owl', 'camel', 'balloon', 'capybara', 'hedgehog', 'fox', 'otter', 'penguin', 'turtle', 'giraffe', 'moth', 'fireflies', 'snail', 'boat', 'gnome', 'bird', 'crab', 'fish', 'sheep'];
  const GROWN = ['flower_a', 'tree_round', 'mushroom', 'tree_pine', 'flower_b', 'tree_maple', 'coral_a', 'cabin', 'flower_c'];
  /** The best moment of a planet, as a picture. Recent patches are avoided, so neighbours differ. */
  function motifFor(p) {
    const list = [...(p.residents || [])].map(typeOf).filter((t) => TYPES.has(t)), firsts = new Set([...(p.firsts || p.newResidents || [])].map(typeOf)), near = new Set(S.q.slice(-9).map((q) => q[3])), c = [];
    for (const t of list) c.push([(RARE.length - RARE.indexOf(t)) + (firsts.has(t) ? 40 : 0), t === 'fireflies' ? 'firefly' : t]);
    if ((p.moons?.length ?? p.moons) > 0) c.push([24, 'icon_moon']); if (p.bestLaps >= 5) c.push([16, 'icon_laps']);
    for (const m of p.compounds || []) c.push([6, 'icon_' + m]);
    const r = dice(hash(p.name) + (p.wonder | 0)); c.push([3, GROWN[Math.floor(r() * GROWN.length)]]);
    for (const q of c) q[0] = (q[0] + r() * 9) * (near.has(q[1]) ? .12 : 1); return c.sort((a, b) => b[0] - a[0])[0][1];
  }
  /** A finished planet (Sim.summary, or a saved planet) as a patch. */
  function patchFor(p = {}) {
    p = p || {}; const tw = p.twist?.id ?? p.twist, b = (p.badges || (p.goals || []).filter((g) => (Array.isArray(g) ? g[2] : g?.done))).map((g) => badgeOf(Array.isArray(g) ? g[0] : g)).join('').slice(0, 6);
    const f = thaw(cleanPatch([p.sky, typeof tw === 'string' ? tw : 0, p.tint, p.motif || motifFor(p), b, p.name, today()])); f.key = hash(`${p.seed ?? ''}|${p.name}|${p.sky}|${Math.round(p.wonder || 0)}`); return f;
  }
  /** Sews it in. The same planet is never sewn twice in a row of tries. -> { patch, index, border, medallion, fresh } */
  function addPatch(p) {
    const at = S.keys.indexOf(p.key); if (p.key && at >= 0) return { patch: p, index: S.q.length - 1, fresh: false, border: false, medallion: false };
    S.q.push(cleanPatch([p.sky, p.twist || 0, p.tint, p.motif, (p.badges || []).map((b) => Math.max(0, BADGES.indexOf(b))).join(''), p.name, p.day ?? today()])); if (p.key) S.keys = [...S.keys, p.key].slice(-12);
    keep(); const n = S.q.length; return { patch: thaw(S.q[n - 1]), index: n - 1, fresh: true, border: n % BORDER_EVERY === 0, medallion: n % MEDALLION_EVERY === 0 };
  }

  /* ---------- coats ---------- */
  /** visits = how many times this friend has come, this time included. The rare ones get a little likelier the longer they stay away. */
  function coatFor(type, visits = 1, rnd = Math.random) {
    const r = typeof rnd === 'function' ? rnd() : +rnd, have = S.coats[typeOf(type)] || 0, winter = ['mittens', 'tinsel', 'newthread'].includes(seasonOn(today())?.id); let a = 0;
    for (let i = 4; i > 0; i--) { const c = COATS[i]; if (visits < c.from) continue; a += c.odds * (have >> i & 1 ? 1 : 1 + visits / 90) * (i === 1 && winter ? 1.8 : 1); if (r < a) return i; } return 0;
  }
  /** -> true the first time this friend is seen in this coat. */
  function seeCoat(type, coat = 0) { const t = typeOf(type); if (!TYPES.has(t) || !(coat >= 0 && coat <= 4)) return false; const b = S.coats[t] || 0, n = b | 1 << coat; if (n === b) return false; S.coats[t] = n; keep(); return true; }
  const coats = (type) => { const b = S.coats[typeOf(type)] || 0; return new Set([0, 1, 2, 3, 4].filter((i) => b >> i & 1)); };

  function stats() {
    const n = S.q.length, ids = Object.keys(S.read), st = ids.filter((id) => LETTERS[id].kind === 'story').length; let c = 0; for (const t in S.coats) c += coats(t).size;
    return { patches: n, toBorder: BORDER_EVERY - n % BORDER_EVERY, toMedallion: MEDALLION_EVERY - n % MEDALLION_EVERY, borders: Math.floor(n / BORDER_EVERY), medallions: Math.floor(n / MEDALLION_EVERY), posts: S.posts, storyLetters: st, storyTotal: FRIEND_TYPES.length * 4, lettersRead: ids.length, lettersTotal: LINES.length, errands: S.errands, coats: c, coatsTotal: FRIEND_TYPES.length * 5, met: Object.keys(S.met).length, owed: S.owed.length };
  }
  /** Letters already read, newest first, for re-reading. */
  const letters = () => Object.keys(S.read).map((id) => ({ ...LETTERS[id], day: S.read[id] })).filter((l) => l.kind !== 'quilt' && l.kind !== 'note').sort((a, b) => b.day - a.day);
  return { today, post, openPost, claimErrand, progress, patchFor, addPatch, quilt: () => S.q.map(thaw), coatFor, seeCoat, coats, season: () => seasonOn(today()), stats, letters, flush: () => { if (dirty) keep(); }, state: () => S };
}
