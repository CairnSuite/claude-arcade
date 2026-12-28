// Progress, kept in localStorage. Every read is checked and every write may fail quietly (private mode, full disk, odd data).
const GO = 'soft-green-go';                                                          // the hole he is in the middle of, kept apart because it is written often
const KEY = 'soft-green', SPARE = 'soft-green-spare', VERSION = 1, COUNT = 27, MAX_TOUCHES = 9999;
const NEEDS = [0, 4, 9, 15, 21, 28, 35, 43, 51, 60, 70, 81];                    // petals for each pair of pyjamas
const CAPS = [1, 3, 7, 14, 30, 90, 180, 365];                                     // nights finished for each dream cap, outfits 12 on
export const outfitCost = (i) => NEEDS[i] ?? Infinity;
export const capNights = (i) => CAPS[i - NEEDS.length] ?? Infinity;
export const unlockedOutfits = (petals, nights = 0) => [...NEEDS.flatMap((n, i) => (petals >= n ? [i] : [])), ...CAPS.flatMap((n, i) => (nights >= n ? [NEEDS.length + i] : []))];
export const nextCap = (nights) => { const i = CAPS.findIndex((n) => nights < n); return i < 0 ? null : { index: NEEDS.length + i, nights: CAPS[i], left: CAPS[i] - nights }; };
// The next hole opens when you finish the one before it, and there is always one more beyond that.
export function unlockedHoles(progress) { let far = -1; progress.forEach((p, i) => { if (p) far = i; }); return Math.min(progress.length, far + 3); }

// Tonight's dream is kept by date, 'YYYY-MM-DD', and every night is kept for good. On disk a night is one number: best * 8, plus a bit each for the par petal, the puff petal and gold.
const night = (k) => (typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k) && Number.isFinite(Date.parse(k)) && new Date(Date.parse(k)).toISOString().slice(0, 10) === k ? k : null);
const eve = (k) => { try { return new Date(Date.parse(k) - 864e5).toISOString().slice(0, 10); } catch { return null; } };
const pack = (x) => x.best * 8 + (x.petals[1] ? 1 : 0) + (x.petals[2] ? 2 : 0) + (x.gold ? 4 : 0);
function unpack(x) {
  if (Number.isInteger(x) && x >= 8 && x >> 3 <= MAX_TOUCHES) return { best: x >> 3, petals: [true, !!(x & 1), !!(x & 2)], gold: !!(x & 4) };
  const best = whole(x?.best, 1, MAX_TOUCHES, 0); return best ? { best, petals: [0, 1, 2].map((i) => i === 0 || x.petals?.[i] === true), gold: x.gold === true } : null;
}
const EASE = { buzz: true, calm: false, left: false, big: false };                // the comfort sheet, as it comes
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e6);
const half = (g) => (g && nums([g.x, g.z, g.t], 3) && Math.abs(g.x) < 10 && Math.abs(g.z) < 16 && nums(g.s, 2) && Array.isArray(g.p) && (!g.v || nums(g.v, 5)) && whole(g.h, 0, COUNT - 1, -1) >= 0 && whole(g.n, 0, MAX_TOUCHES, -1) >= 0 && typeof g.sig === 'string' && (g.m === undefined || typeof g.m === 'string') && (g.k === undefined || (night(g.k) && whole(g.b, 0, 1e6, -1) >= 0)) ? g : null);
const whole = (v, lo, hi, or) => (Number.isInteger(v) && v >= lo && v <= hi ? v : or);
function clean(raw) {                                                            // trust nothing that comes off the disk
  const d = raw && typeof raw === 'object' && raw.v === VERSION ? raw : {}, holes = Array.isArray(d.holes) ? d.holes : [];
  const dreams = {}; for (const [k, x] of Object.entries(d.dreams && typeof d.dreams === 'object' ? d.dreams : {})) { const n = night(k) && unpack(x); if (n) dreams[k] = n; }
  const comfort = { ...EASE }; for (const k in EASE) if (typeof d.comfort?.[k] === 'boolean') comfort[k] = d.comfort[k];
  return {
    v: VERSION, outfit: whole(d.outfit, 0, NEEDS.length + CAPS.length - 1, 0), muted: d.muted === true, last: whole(d.last, 0, COUNT - 1, 0),
    rounds: whole(d.rounds, 0, 1e9, 0), touches: whole(d.touches, 0, 1e9, 0),
    dreams, comfort,
    holes: Array.from({ length: COUNT }, (_, i) => {
      const h = holes[i], best = whole(h?.best, 1, MAX_TOUCHES, 0);
      return best ? { best, petals: [0, 1, 2].map((k) => k === 0 || h.petals?.[k] === true), sewn: h.sewn === true } : null;
    }),
  };
}

export class Save {
  static current = null;                                                         // the quilt asks this which patches still need sewing on
  constructor(store) {
    try { this.store = store || window.localStorage; } catch { this.store = null; }
    const read = (key) => { try { const d = JSON.parse(this.store?.getItem(key)); return d && typeof d === 'object' && d.v === VERSION && Array.isArray(d.holes) ? d : null; } catch { return null; } };
    const main = read(KEY), spare = main ? null : read(SPARE); this.d = clean(main || spare); if (spare) this.write();        // lost or torn: mend it from the safety copy
    if (!unlockedOutfits(this.petals(), this.nightCount).includes(this.d.outfit)) this.d.outfit = 0;
    Save.current = this;
  }
  write() {                                                                       // the save, then its safety copy; either one is enough
    let ok = false, s; try { s = JSON.stringify({ ...this.d, dreams: Object.fromEntries(Object.entries(this.d.dreams).map(([k, x]) => [k, pack(x)])) }); } catch { return false; }
    for (const key of [KEY, SPARE]) try { this.store?.setItem(key, s); ok = !!this.store; } catch {} return ok;
  }

  get outfit() { return this.d.outfit; }
  setOutfit(i) { this.d.outfit = whole(i, 0, NEEDS.length + CAPS.length - 1, 0); this.write(); }
  get muted() { return this.d.muted; }
  setMuted(b) { this.d.muted = !!b; this.write(); }
  get last() { return this.d.last; }
  setLast(i) { this.d.last = whole(i, 0, COUNT - 1, 0); this.write(); }

  finish(hole, touches, petals) {                                                // returns true when this is a new best
    const old = this.d.holes[hole], t = Math.min(MAX_TOUCHES, Math.max(1, Math.round(touches) || 1)), better = !old || t < old.best;
    this.d.holes[hole] = { best: better ? t : old.best, petals: [0, 1, 2].map((k) => k === 0 || !!petals?.[k] || !!old?.petals[k]), sewn: !!old?.sewn };
    this.d.rounds++; this.d.touches += t; this.write(); return better;
  }
  gold(hole, par) { const h = this.d.holes[hole]; return !!h && h.best < par; }       // home in fewer touches than par
  golds(pars) { return this.d.holes.reduce((n, _, i) => n + (this.gold(i, pars?.[i]) ? 1 : 0), 0); }

  finishDream(key, hole, touches, petals, gold = false) {                          // best: true when this beats an earlier go at the same night
    if (!(key = night(key))) return { best: false, streak: 0 };
    const D = this.d.dreams, old = D[key], t = Math.min(MAX_TOUCHES, Math.max(1, Math.round(touches) || 1));
    D[key] = { best: old ? Math.min(old.best, t) : t, petals: [0, 1, 2].map((k) => k === 0 || !!petals?.[k] || !!old?.petals[k]), gold: !!gold || !!old?.gold };
    this.write(); return { best: !!old && t < old.best, streak: this.streak(key) };
  }
  dream(key) { const x = Object.hasOwn(this.d.dreams, key) ? this.d.dreams[key] : null; return x ? { best: x.best, petals: [...x.petals], gold: x.gold } : null; }
  nights() { return Object.fromEntries(Object.entries(this.d.dreams).map(([k, x]) => [k, { best: x.best, petals: [...x.petals], gold: x.gold }])); }
  get nightCount() { return Object.keys(this.d.dreams).length; }
  get dreamsDone() { return this.nightCount; }
  streak(todayKey) { let k = night(todayKey), n = 0; const D = this.d.dreams; if (!k) return 0; if (!D[k]) k = eve(k); while (k && D[k]) { n++; k = eve(k); } return n; }   // still alive until tonight is over

  get comfort() { return { ...this.d.comfort }; }
  setComfort(name, on) { if (Object.hasOwn(EASE, name)) { this.d.comfort[name] = !!on; this.write(); } return this.comfort; }

  progress() { return this.d.holes.map((h) => (h ? { best: h.best, petals: [...h.petals] } : null)); }
  petals() { let n = 0; for (const h of this.d.holes) if (h) for (const p of h.petals) n += p ? 1 : 0; return n; }
  get totals() { const done = this.d.holes.filter(Boolean); return { done: done.length, petals: this.petals(), best: done.reduce((s, h) => s + h.best, 0), rounds: this.d.rounds, touches: this.d.touches }; }
  // One main hole and one dream can be half played at a time: m and d. Anything odd is treated as nothing.
  go(slot) {
    if (!this.goes) { let g = null; try { g = JSON.parse(this.store?.getItem(GO)); } catch {} this.goes = g && typeof g === 'object' ? { m: half(g.m), d: half(g.d) } : { m: null, d: null }; }
    return this.goes[slot] || null;
  }
  setGo(slot, g) { if (!g && !this.go(slot)) return; this.go(slot); this.goes[slot] = g; try { this.store?.setItem(GO, JSON.stringify(this.goes)); } catch {} }
  resumeHole() {                                                                 // where play picks up: the last hole, or the next one still unfinished
    const now = this.go('m'); if (now) return now.h;
    const h = this.d.holes, from = this.d.last; for (let k = 0; k < COUNT; k++) { const i = (from + k) % COUNT; if (!h[i]) return i; }
    for (let k = 1; k <= COUNT; k++) { const i = (from + k) % COUNT; if (!h[i].petals.every(Boolean)) return i; } return (from + 1) % COUNT;   // all home: the next one with a petal left, else round again
  }
  unsewn() { return this.d.holes.flatMap((h, i) => (h && !h.sewn ? [i] : [])); }  // finished, but its patch has not been seen on the quilt yet
  markSewn(list) { for (const i of list) if (this.d.holes[i]) this.d.holes[i].sewn = true; this.write(); }
  reset() { this.setGo('m', null); this.setGo('d', null); this.d = clean(null); this.write(); }
}
