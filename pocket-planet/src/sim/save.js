// The pocket on disk. Reading checks every field and drops only what is broken; writing never lets go of a planet.
import { TAU, N, SKIES, ELEMENTS, COMPOUNDS, KINDS, RESIDENTS, PLANET, TINTS, twistBy, clamp, wrap } from '../config.js';

const P = 128, SP = ['tree_round', 'tree_pine', 'tree_tall', 'tree_maple', 'tree_palm', 'tree_snow', 'world_tree', 'bush', 'grass', 'reed', 'flower_a', 'flower_b', 'flower_c', 'mushroom', 'coral_a', 'coral_b', 'kelp', 'crystal_a', 'crystal_b', 'pebble', 'cactus', 'cabin', 'lighthouse']; // small saves store the index: only ever add to the end
const PROP = new Set(SP), MIX = new Set(COMPOUNDS), WHO = new Set(RESIDENTS.map((r) => r.type)), CRIT = new Set([...WHO, 'firefly']); CRIT.delete('fireflies'); CRIT.delete('lighthouse'); CRIT.delete('rabbit');
const enc = (u) => { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
const dec = (s) => { try { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; } catch { return null; } };
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const ZERO = enc(new Uint8Array(P));

export const blank = () => ({ v: 1, current: null, planets: [], seen: { residents: [], compounds: [], visits: {}, goals: [] }, tint: 0, meta: null, bests: { laps: 0, wonder: 0, chain: 0 }, mute: false, sky: 0 });

/* ---------- small planets: about a third of the size, same land, sea, plants and friends ---------- */
export function slim(s) {
  if (s.k) return s; const g = dec(s.ground), v = dec(s.vol), a = new Uint8Array(P * 2), b = new Uint8Array(P * 2);
  for (const [u, o] of [[g, a], [v, b]]) for (let i = 0; i < P; i++) { let t = 0; for (let j = 0; j < 4; j++) t += u[8 * i + 2 * j] | (u[8 * i + 2 * j + 1] << 8); t = Math.round(t / 4); o[2 * i] = t & 255; o[2 * i + 1] = t >> 8; }
  const list = s.props.filter((q) => PROP.has(q[0])), pr = new Uint8Array(list.length * 5);
  list.forEach(([n, x, z, f, l], i) => { const t = Math.round((wrap(x) + Math.PI) / TAU * 65535); pr[5 * i] = SP.indexOf(n); pr[5 * i + 1] = t & 255; pr[5 * i + 2] = t >> 8; pr[5 * i + 3] = clamp(Math.round(z * 80), 1, 255); pr[5 * i + 4] = (f ? 1 : 0) | (l ? 2 : 0); });
  const { hard, clouds, hand, bag, hoops, spot, ...rest } = s; return { ...rest, k: 1, ground: enc(a), vol: enc(b), props: enc(pr) };
}
export function full(s) {
  if (!s.k) return s; const { k, ...rest } = s, out = { ...rest, hard: ZERO, clouds: [], bag: [] };
  for (const n of ['ground', 'vol']) { const u = dec(s[n]), o = new Uint8Array(N * 2), at = (i) => { i = (i + P) % P; return u[2 * i] | (u[2 * i + 1] << 8); }; for (let i = 0; i < N; i++) { const x = (i - 1.5) / 4, j = Math.floor(x), f = x - j, t = Math.round(at(j) * (1 - f) + at(j + 1) * f); o[2 * i] = t & 255; o[2 * i + 1] = t >> 8; } out[n] = enc(o); }
  const u = dec(s.props); out.props = []; for (let i = 0; i + 4 < u.length; i += 5) if (SP[u[i]]) out.props.push([SP[u[i]], (u[i + 1] | (u[i + 2] << 8)) / 65535 * TAU - Math.PI, u[i + 3] / 80, u[i + 4] & 1, u[i + 4] >> 1 & 1]);
  return out;
}

/* ---------- reading ---------- */
/** A planet with every field made safe, or null if its land is beyond saving. note() is called for each repair. */
export function checkPlanet(s, note = () => {}) {
  if (!obj(s) || s.v !== 1) return null; const small = s.k === 1, bytes = (small ? P : N) * 2, g = typeof s.ground === 'string' && dec(s.ground), v = typeof s.vol === 'string' && dec(s.vol);
  if (!g || g.length !== bytes) return null; let sum = 0; const n = bytes / 2; for (let i = 0; i < n; i++) { const r = (g[2 * i] | (g[2 * i + 1] << 8)) / 256; if (r < 6 || r > 220) return null; sum += r; } const R = sum / n;
  const num = (x, d, lo, hi) => { if (x === undefined) return d; if (typeof x !== 'number' || !Number.isFinite(x)) { note(); return d; } if (x < lo || x > hi) { note(); return clamp(x, lo, hi); } return x; };
  const list = (x, ok) => { if (x === undefined) return []; if (!Array.isArray(x)) { note(); return []; } const y = x.filter(ok); if (y.length !== x.length) note(); return y; };
  const F = Number.isFinite, skin = (x) => { const u = typeof x === 'string' && dec(x); if (u && u.length === P) return x; if (x !== undefined) note(); return ZERO; };
  const o = { ...s, sky: Math.round(num(s.sky, 0, 0, SKIES.length - 1)), seed: num(s.seed, 1, -4294967296, 4294967296), name: typeof s.name === 'string' ? s.name.slice(0, 40) : (s.name === undefined || note(), ''), spin: num(s.spin, 0, -1e4, 1e4), swirl: num(s.swirl, 0, -1e6, 1e6), soak: num(s.soak, 0, 0, 1e6) };
  for (const k of ['stars', 't', 'wonder', 'flicks', 'bestLaps', 'bestChain', 'smooshes', 'wishes', 'wishN', 'again']) o[k] = num(s[k], 0, 0, 1e9);
  o.growth = num(s.growth, clamp((R * R - PLANET.R0 ** 2) / (PLANET.R1 ** 2 - PLANET.R0 ** 2)), 0, 1);
  if (!v || v.length !== bytes) { note(); o.vol = enc(new Uint8Array(bytes)); }
  if (!Array.isArray(s.fed) || s.fed.length !== ELEMENTS.length || !s.fed.every((x) => F(x) && x >= 0) || !(s.fed.reduce((a, b) => a + b, 0) > 0)) { note(); o.fed = ELEMENTS.map(() => 1); }
  for (const k of ['green', 'snow', 'heat']) o[k] = skin(s[k]); if (!small) o.hard = skin(s.hard);
  o.tint = Math.round(num(s.tint, 0, 0, TINTS.length - 1)); o.streak = num(s.streak, 0, 0, 1e6); o.bestStreak = num(s.bestStreak, 0, 0, 1e6); // new since the first version: quietly absent from older planets
  if (o.twist !== undefined && !twistBy(o.twist)) delete o.twist;
  o.goals = list(s.goals, (q) => Array.isArray(q) && typeof q[0] === 'string' && F(q[1])); o.hoops = list(s.hoops, (q) => Array.isArray(q) && q.length >= 9 && q.every(F)); if (s.spot !== undefined && !(Array.isArray(s.spot) && F(s.spot[0]) && KINDS.includes(s.spot[1]))) { note(); delete o.spot; }
  if (small) { const u = typeof s.props === 'string' && dec(s.props); if (!u) { note(); o.props = ''; } } else o.props = list(s.props, (q) => Array.isArray(q) && PROP.has(q[0]) && F(q[1]) && F(q[2]) && q[2] > 0 && q[2] < 9);
  o.critters = list(s.critters, (c) => Array.isArray(c) && CRIT.has(c[0]) && F(c[1]));
  o.moons = list(s.moons, (m) => Array.isArray(m) && F(m[0]) && F(m[1]) && F(m[2]) && KINDS.includes(m[3]) && F(m[4])); o.volcanoes = list(s.volcanoes, (q) => Array.isArray(q) && F(q[0]) && F(q[1]));
  if (!small) { o.clouds = list(s.clouds, (c) => Array.isArray(c) && F(c[0]) && F(c[1]) && F(c[2])); o.bag = list(s.bag, (k) => KINDS.includes(k)); if (s.hand !== undefined && !(Array.isArray(s.hand) && KINDS.includes(s.hand[0]) && KINDS.includes(s.hand[1]))) { note(); delete o.hand; } }
  if (s.pic !== undefined && !(typeof s.pic === 'string' && s.pic.length < 60000 && /^data:image\/(webp|png);base64,[A-Za-z0-9+/=]+$/.test(s.pic))) { note(); delete o.pic; }
  o.residents = list(s.residents, (t) => WHO.has(t)); o.compounds = list(s.compounds, (t) => MIX.has(t)); return o;
}
/** -> { save, bad } where bad says the raw text was not fully usable and deserves a backup copy. Planets that cannot be read are carried along in save.odd. */
export function readSave(raw) {
  const save = blank(); if (raw === null || raw === undefined) return { save, bad: false }; let s, bad = 0; const note = () => { bad++; };
  try { s = JSON.parse(raw); } catch { return { save, bad: true }; } if (!obj(s) || s.v !== 1) return { save, bad: true };
  const odd = Array.isArray(s.odd) ? s.odd.slice() : [], take = (p) => { let c = null; try { c = checkPlanet(p, note); } catch {} if (!c) { note(); if (p !== null && p !== undefined) odd.push(p); } return c; };
  if (Array.isArray(s.planets)) for (const p of s.planets) { const c = take(p); if (c) save.planets.push(c); } else if (s.planets !== undefined) { note(); if (s.planets !== null) odd.push(s.planets); }
  if (s.current !== null && s.current !== undefined) save.current = take(s.current);
  const names = (x, set) => { if (x === undefined) return []; if (!Array.isArray(x)) { note(); return []; } const y = x.filter((t) => set.has(t)); if (y.length !== x.length) note(); return y; };
  if (obj(s.seen)) { save.seen = { ...save.seen, residents: names(s.seen.residents, WHO), compounds: names(s.seen.compounds, MIX) }; // counts and badges are extras: anything odd is dropped
    if (obj(s.seen.visits)) for (const t in s.seen.visits) if (WHO.has(t) && s.seen.visits[t] > 0 && Number.isFinite(s.seen.visits[t])) save.seen.visits[t] = Math.floor(s.seen.visits[t]); if (Array.isArray(s.seen.goals)) save.seen.goals = s.seen.goals.filter((g) => typeof g === 'string' && g.length < 40).slice(0, 200); } else if (s.seen !== undefined) note();
  if (obj(s.bests)) for (const k of ['laps', 'wonder', 'chain']) { const x = s.bests[k]; if (Number.isFinite(x) && x >= 0) save.bests[k] = x; else if (x !== undefined) note(); } else if (s.bests !== undefined) note();
  for (const p of [...save.planets, save.current]) if (p) { for (const t of p.residents) if (!save.seen.residents.includes(t)) save.seen.residents.push(t); for (const t of p.compounds) if (!save.seen.compounds.includes(t)) save.seen.compounds.push(t); save.bests.laps = Math.max(save.bests.laps, p.bestLaps); save.bests.wonder = Math.max(save.bests.wonder, p.wonder); }
  for (const t of save.seen.residents) save.seen.visits[t] ||= Math.max(1, save.planets.filter((p) => p.residents.includes(t)).length); if (Number.isInteger(s.tint) && TINTS[s.tint]) save.tint = s.tint; if (obj(s.meta)) save.meta = s.meta; save.mute = s.mute === true; if (Number.isInteger(s.sky) && s.sky >= 0 && s.sky < SKIES.length) save.sky = s.sky; else if (s.sky !== undefined) note();
  if (odd.length) save.odd = odd; return { save, bad: bad > 0 };
}
/** Keep the raw text under its own key: the first copy ever made is never touched, the second slot holds the latest. True if a copy exists afterwards. */
export function backup(store, key, raw) {
  try { const a = `${key}.backup1`, b = `${key}.backup2`, first = store.get(a); if (first === raw || store.get(b) === raw) return true; return store.set(first === null ? a : b, raw); } catch {} return false;
}
export function forget(store, key) { store.remove(key); for (let i = 1; i < 50; i++) store.remove(`${key}.backup${i}`); }

/* ---------- writing ---------- */
const text = new WeakMap(), str = (p) => { let t = text.get(p); if (!t) text.set(p, t = JSON.stringify(p)); return t; }; // tucked planets never change, so they are only spelled out once
const spell = (save) => { const { planets, ...rest } = save; return `${JSON.stringify(rest).slice(0, -1)},"planets":[${planets.map(str).join(',')}]}`; };
const PICS = 900000, plain = ({ pic, ...p }) => p;
/** Writes everything or nothing. If there is no room, planets are stored small, oldest first; none is ever removed. */
export function writeSave(store, key, save) {
  let room = PICS; for (let i = save.planets.length - 1; i >= 0; i--) { const p = save.planets[i]; if (p.pic && (room -= p.pic.length) < 0) save.planets[i] = plain(p); } // pictures have a budget, newest first
  for (;;) {
    if (store.set(key, spell(save))) return true;
    if (!store.works) return false; let n = 0; for (let i = 0; i < save.planets.length && n < 12; i++) if (save.planets[i].pic) { save.planets[i] = plain(save.planets[i]); n++; } if (n) continue; // a picture can be drawn again, a planet cannot
    for (let i = 0; i < save.planets.length && n < 12; i++) if (!save.planets[i].k) { save.planets[i] = slim(save.planets[i]); n++; } if (!n) return false;
  }
}
