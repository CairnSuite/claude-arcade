import { toDataURL } from './native.js';
// AFTERGLOW save data. Never throws: private mode, full disks and hand-edited storage all fall back to memory.
//
//   import {load, store, addPhoto, setStamps, stampTotal, putPrint, getPrint, makeThumb, reset} from './save.js'
//   const s = load()                    // live object, same reference every call; mutate it, then store()
//   s = { v, photos:[{id,night,thumb,date,stats,stamps}], stamps:{[nightId]:[b,b,b]}, unlocked:1..6 (nights open), best:{score,time},
//         car:'pip', muted:false, settings:{vibration:true, calm:<prefers-reduced-motion>}, seen:{} }
//   store()                             // writes; returns false if the browser refused (game carries on)
//   await addPhoto({blob, night:'corner', nightIndex:0, stats, stamps:[b,b,b]}) -> photo   // thumb + full print + opens the next night + store()
//       stamps are the ones earned in THIS photo; the album prints exactly those
//   setStamps('corner',[true,false,true]) -> [isNew,isNew,isNew]     // merges, never un-stamps
//   stampTotal() -> 0..18
//   s.runs[nightId] = {best: seconds}   written by the game
//   saveRun(obj) -> bool   loadRun() -> obj|null   clearRun()     // the night in progress, its own key. Include {night, name, glow} at the top
//       level so the title can show it. Typed arrays are fine (stored rounded to 2 decimals, they come back as plain arrays). Over 150 KB is refused.
//   await saveDaily({key:'2026-12-25', name, blob, stats, stamps:[b,b,b], goals:[labels or {label,kind}], cat:{name,coat}}) -> {isBest}
//       one call when a daily lot is finished: tiny calendar thumb, album print, and the cat goes in the cat book when stamps[0] is earned.
//       Keeps the best print for a date (more stamps, then more flowers). Do not call addPhoto as well.
//   meetCat({name, coat, look, where}) -> isNew      calMonth('2026-12') -> {'25':{t,n,s}}      litIn('2026') -> nights lit
//   settings: {vibration, calm, bright:0|1|2, showClock}
const KEY = 'afterglow.v1', SHOTS = 'afterglow.photos.v1', RUN = 'afterglow.run.v1', RUN_MAX = 150 * 1024;
const MAX_PHOTOS = 60;
// Thumbnails have their own key and a budget that fits the tightest phones (about 2.5 M characters in all). New ones are sharp enough to be the
// print itself when IndexedDB is missing. When space runs short the oldest lose quality first; a photo is only let go when nothing else is left.
const TIERS = [[760, .8], [440, .72], [260, .6]], BUDGET = 1.9e6;
let mem = null;

const calmDefault = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const fresh = () => ({ v: 1, photos: [], stamps: {}, unlocked: 1, best: { score: 0, time: 0 }, car: 'pip', muted: false, runs: {}, cats: {}, settings: { vibration: true, calm: calmDefault(), bright: 1, showClock: false }, seen: {} });
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);

function clean(raw) {
  const s = fresh();
  if (!isObj(raw)) return s;
  if (Array.isArray(raw.photos)) s.photos = raw.photos.filter(p => isObj(p) && p.night != null).slice(-MAX_PHOTOS)
    .map((p, i) => ({ ...p, id: String(p.id ?? `p${i}`), thumb: typeof p.thumb === 'string' ? p.thumb : '', date: Number(p.date) || Date.now(), stats: isObj(p.stats) ? p.stats : {}, stamps: Array.isArray(p.stamps) ? [0, 1, 2].map(k => !!p.stamps[k]) : undefined }));
  if (isObj(raw.stamps)) for (const k in raw.stamps) if (Array.isArray(raw.stamps[k])) s.stamps[k] = [0, 1, 2].map(i => !!raw.stamps[k][i]);
  s.unlocked = Math.min(6, Math.max(1, Number(raw.unlocked) | 0));
  if (isObj(raw.best)) s.best = { score: Number(raw.best.score) || 0, time: Number(raw.best.time) || 0 };
  if (typeof raw.car === 'string') s.car = raw.car;
  s.muted = !!raw.muted;
  if (isObj(raw.settings)) Object.assign(s.settings, raw.settings);
  s.settings.bright = [0, 1, 2].includes(s.settings.bright) ? s.settings.bright : 1;
  if (isObj(raw.runs)) for (const k in raw.runs) { const b = Number(raw.runs[k]?.best); if (b > 0) s.runs[k] = { best: b }; }
  if (isObj(raw.cats)) for (const k in raw.cats) if (isObj(raw.cats[k]) && raw.cats[k].name) s.cats[k] = raw.cats[k];
  if (isObj(raw.seen)) s.seen = { ...raw.seen };
  return s;
}

export function load() {
  if (mem) return mem;
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* blocked or corrupt */ }
  try { const p = JSON.parse(localStorage.getItem(SHOTS)); if (Array.isArray(p)) raw = { ...(isObj(raw) ? raw : {}), photos: p }; } catch { /* same */ }
  return mem = clean(raw);
}

const full = e => !!e && /quota/i.test(`${e.name} ${e.message}`);
export function store() {                                       // small and quick: everything but the pictures
  try { localStorage.setItem(KEY, JSON.stringify({ ...load(), photos: undefined })); return true; } catch { return false; }
}
const putShots = () => { try { localStorage.setItem(SHOTS, JSON.stringify(load().photos)); return true; } catch (e) { return full(e) ? null : false; } };
async function storePhotos(room = Math.max(.8e6, Math.min(BUDGET, 2.4e6 - calSize()))) {
  const s = load(), size = () => s.photos.reduce((n, p) => n + p.thumb.length + 300, 0); store();
  for (let cap = room, tries = 0; tries < 8; tries++, cap = Math.min(cap, size()) * .75) {
    for (let t = 1; t < TIERS.length; t++) for (let i = 0; i < s.photos.length - 1 && size() > cap; i++) { const p = s.photos[i]; if ((p.q || 0) >= t || !p.thumb) continue; const small = await shrink(p.thumb, ...TIERS[t]); if (small && small.length < p.thumb.length) p.thumb = small; p.q = t; }
    while (size() > cap && s.photos.length > 1) { const last = new Map(); s.photos.forEach((p, i) => last.set(p.night, i)); let i = s.photos.findIndex((p, k) => last.get(p.night) !== k); if (i < 0) i = 0; dropPrint(s.photos[i].id); s.photos.splice(i, 1); }
    const ok = putShots(); if (ok !== null) return ok;
  }
  return false;
}

// ---- the night in progress. Kept in memory too, so "Keep going" works for this visit even when storage is blocked.
let run;
const plain = (k, v) => ArrayBuffer.isView(v) ? Array.from(v, n => Math.round(n * 100) / 100) : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v;
export function saveRun(obj) {
  try {
    const t = JSON.stringify(obj, plain); if (!t || t.length > RUN_MAX) return false;
    run = JSON.parse(t);
    localStorage.setItem(RUN, t); return true;
  } catch { /* storage refused, or not serialisable */ }
  return false;
}
export function loadRun() {
  if (run === undefined) try { const r = JSON.parse(localStorage.getItem(RUN)); run = isObj(r) ? r : null; } catch { run = null; }
  return run;
}
export function clearRun() { run = null; try { localStorage.removeItem(RUN); } catch { /* fine */ } }
export function reset() { mem = fresh(); clearRun(); months.clear(); try { localStorage.removeItem(KEY); localStorage.removeItem(SHOTS); Object.keys(localStorage).filter(k => k.startsWith(CAL)).forEach(k => localStorage.removeItem(k)); } catch { /* fine */ } return mem; }

export function setStamps(night, got) {
  const s = load(), old = s.stamps[night] || [false, false, false];
  const isNew = [0, 1, 2].map(i => !!got[i] && !old[i]);
  s.stamps[night] = [0, 1, 2].map(i => !!(got[i] || old[i]));
  store();
  return isNew;
}
export function stampTotal() { let n = 0; const st = load().stamps; for (const k in st) for (const b of st[k]) if (b) n++; return n; }

async function shrink(src, max, q) {
  try {
    const im = new Image(); im.src = src; await im.decode();
    const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); const d = c.toDataURL('image/jpeg', q); return d.length > 100 ? d : '';
  } catch { return ''; }
}
export async function makeThumb(blob, max = TIERS[0][0], q = TIERS[0][1]) {
  let url = ''; try { url = URL.createObjectURL(blob); } catch { /* try the long way */ }
  const t = (url && await shrink(url, max, q)) || await shrink(await toDataURL(blob).catch(() => ''), max, q); if (url) URL.revokeObjectURL(url); return t;
}

// ---- the year. One small key per month, read when looked at, never throws.
const CAL = 'afterglow.cal.', months = new Map();
export function calMonth(ym) {
  if (!months.has(ym)) { let r = null; try { r = JSON.parse(localStorage.getItem(CAL + ym)); } catch { /* blocked or corrupt */ } months.set(ym, isObj(r) ? r : {}); }
  return months.get(ym);
}
export function litIn(year) { let n = 0; for (let m = 1; m <= 12; m++) n += Object.keys(calMonth(`${year}-${String(m).padStart(2, '0')}`)).length; return n; }
function calSize() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(CAL)) n += localStorage.getItem(k).length; } } catch { /* none */ } return n; }
export async function saveDaily({ key, name, blob, stats = {}, stamps = [], goals, cat }) {
  try {
    stamps = [0, 1, 2].map(i => !!stamps[i]); if (cat?.name && stamps[0]) meetCat({ name: cat.name, coat: cat.coat, look: cat.look, where: name });
    const ym = key.slice(0, 7), d = key.slice(8), m = calMonth(ym), old = m[d], score = stamps.filter(Boolean).length * 1e5 + (stats.flowers || 0); if (old && (old.v || 0) >= score) return { isBest: false };
    const t = blob ? await makeThumb(blob, 96, .62) : ''; m[d] = { t, n: name, s: stamps, v: score };
    const put = () => { try { localStorage.setItem(CAL + ym, JSON.stringify(m)); return true; } catch (e) { return !full(e); } };
    if (!put()) { await storePhotos(.7e6); put(); }
    await addPhoto({ blob, night: 'daily', stats, stamps, daily: key, name, goals: goals?.map(g => typeof g === 'string' ? g : { label: g.label, kind: g.kind }) }); return { isBest: true };
  } catch { return { isBest: false }; }
}
export function meetCat({ name, coat, look, where = '' }) { const c = load().cats; if (!name || c[name]) return false; c[name] = { name, coat, look, where, at: Date.now() }; store(); return true; }

export async function addPhoto({ blob, night, nightIndex, stats = {}, stamps, daily, name, goals }) {
  const s = load(); stamps = stamps && [...stamps];      // copied now, the caller may reuse its array
  const photo = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), night, thumb: blob ? await makeThumb(blob) : '', date: Date.now(), stats, ...(stamps && { stamps: [0, 1, 2].map(i => !!stamps[i]) }) };
  if (daily) { Object.assign(photo, { daily, name, goals }); for (let i = s.photos.length; i--;) if (s.photos[i].daily === daily) { dropPrint(s.photos[i].id); s.photos.splice(i, 1); } }
  s.photos.push(photo);
  while (s.photos.length > MAX_PHOTOS) dropPrint(s.photos.shift().id);
  if (nightIndex != null) s.unlocked = Math.min(6, Math.max(s.unlocked, nightIndex + 2));
  if (stamps && !daily) setStamps(night, stamps);
  if (blob) putPrint(photo.id, blob);
  await storePhotos();
  return photo;
}

// Full-size prints live in IndexedDB; the album falls back to the thumbnail when one is not there.
let dbp = null;
const db = () => dbp ||= new Promise(res => {
  setTimeout(() => res(null), 1500);                  // some web views never answer
  try {
    const q = indexedDB.open('afterglow', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('prints');
    q.onsuccess = () => res(q.result); q.onerror = q.onblocked = () => res(null);
  } catch { res(null); }
});
const tx = async (mode, fn) => {
  const d = await db(); if (!d) return null;
  return new Promise(res => { try { const t = d.transaction('prints', mode), r = fn(t.objectStore('prints')); r.onsuccess = () => res(r.result ?? null); r.onerror = e => { e.preventDefault(); res(null); }; t.onabort = () => res(null); } catch { res(null); } });
};
const recent = new Map();                                      // the last few full pictures, for when there is no database
export const putPrint = (id, blob) => { recent.set(id, blob); if (recent.size > 5) recent.delete(recent.keys().next().value); return tx('readwrite', s => s.put(blob, id)); };
export const getPrint = async id => recent.get(id) || await tx('readonly', s => s.get(id));
export const dropPrint = id => tx('readwrite', s => s.delete(id));
