// Soft Green: game flow, input and the frame loop.
import { compile, clamp, mix, sample, MATS, X0, Z0, CELL, NX } from './world.js';
import { HOLES } from './levels.js';
import { Sim } from './sim.js';
import { Renderer } from './render.js';
import { Camera } from './camera.js';
import { lightAt } from './light.js';
import { Nod, OUTFITS } from './nod.js';
import { Sound } from './audio.js';
import * as uix from './ui.js';
import { Save, unlockedOutfits } from './save.js';
import { dreamFor } from './dream.js';
import { inApp, savePicture } from './native.js';
import { howTo } from './howto.js';

const canvas = document.getElementById('c');
const REACH = 3.4;            // only a touch this close to Nod can be a stroke, and only once he has moved because of it
const BUDGE = 0.1;            // how far he must move before it counts
const TITLE = {
  name: 'soft green', par: 0, tee: [0, 3.4], cup: [0, -30],
  paths: [[[-5, 0, 6], [5, 0, 6]], [[0, -9, 5], [0, 9, 5]]], bumps: [[-3.4, 6.4, 2.6, 0.45], [3.8, -7.5, 3, 0.5], [3.2, 7.6, 2, -0.3]],
};

const save = new Save();
const sound = new Sound();
const renderer = new Renderer(canvas);
const camera = new Camera();
const nod = new Nod();
const cache = new Map();
const courseFor = (i) => { if (!cache.has(i)) { if (cache.size > 4) cache.delete(cache.keys().next().value); cache.set(i, compile(i < 0 ? TITLE : HOLES[i])); } return cache.get(i); };
const lightFor = (i) => i / (HOLES.length - 1);
const PARAMS = new URLSearchParams(location.search);

const G = { mode: 'title', hole: -1, sim: null, course: null, t: 0.6, touches: 0, slow: 1, slowT: 0, wait: 0, then: null, menu: false, idle: 0, best: null, def: null, dream: null, seen: [], oops: 0 };
const pars = HOLES.map((h) => h.par);
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const pointers = new Map();     // pointerId -> {px,py,x,z,counted}

const ui = new uix.UI(document.getElementById('ui'), {
  onPlay: () => { sound.unlock(); play(save.resumeHole()); },
  onNext: () => (G.hole + 1 < HOLES.length ? play(G.hole + 1) : finale()),
  onAgain: () => again(), onRestart: () => again(), onDream: () => { sound.unlock(); dream(); }, onDreamOn: () => dream((G.dream?.n || 0) + 1), onPicture: () => picture(),
  onHowTo: () => { G.menu = true; howTo(ui, { inApp: inApp(), onClose: () => { if (G.mode === 'title') G.menu = false; } }); },
  onBook: () => book(), onComfort: () => { G.menu = true; ui.comfort({ comfort: save.comfort, muted: save.muted, onChange: comfort, onClose: () => { if (G.mode === 'title') G.menu = false; } }); },
  onPause: () => { G.menu = true; dropAll(); G.coaching = false; ui.pause({ hole: G.hole, name: G.def?.name, dream: !!G.dream }); }, onResume: () => { G.menu = false; },
  onQuilt: () => quilt(), onPick: (i) => play(i),
  onWardrobe: () => { G.menu = true; wardrobe(); },
  onOutfit: (i) => { save.setOutfit(i); nod.outfit = i; nod.event({ type: 'happy' }); sound.nod('happy'); },
  onMute: (b) => { sound.setMuted(b); save.setMuted(b); },
  onTitle: () => title(), onClose: () => { G.menu = false; },
  onUiSound: (k) => sound.ui(k),
});

// the dream book: every night since the first, still open to play
const book = () => { G.menu = true; dropAll(); ui.book({ today: today(), nights: save.nights(), count: save.nightCount, streak: save.streak(today()), onPick: (k) => dream(0, k), onClose: () => { if (G.mode === 'title') G.menu = false; } }); };
function comfort(name, on) { if (name === 'sound') { sound.setMuted(!on); save.setMuted(!on); } else save.setComfort(name, on); ease(); if (name === 'buzz' && on) buzz(18); }
function ease() { const c = save.comfort || {}; renderer.calm = !!c.calm || matchMedia('(prefers-reduced-motion: reduce)').matches; camera.calm = renderer.calm; ui.setComfort?.(c); }
const owned = () => unlockedOutfits(save.petals(), save.nightCount || 0);
const wardrobe = () => ui.wardrobe({ outfits: OUTFITS, unlocked: owned(), current: save.outfit, petals: save.petals(), nights: save.nightCount || 0, onPick: (i) => { save.setOutfit(i); nod.outfit = i; nod.event({ type: 'happy' }); sound.nod('happy'); } });
const quilt = (extra = {}) => { G.menu = true; dropAll(); ui.quilt({ progress: save.progress(), current: Math.max(0, G.hole), onPick: (i) => play(i), golds: save.golds?.(pars), ...extra }); };
const finale = () => { G.menu = true; ui.finale({ progress: save.progress(), petals: save.petals() }); };

function dropAll() { for (const id of [...pointers.keys()]) G.sim?.release(id); pointers.clear(); G.seen.length = 0; key.down = false; }
function after(s, fn) { G.wait = s; G.then = fn; }

// ---------- put the game down mid hole and pick it up in the same place ----------
const mark = (def) => [def.par, ...def.tee, ...def.cup].join();                 // if a hole is ever redrawn, an old half-played one is let go
let kept = '';
function keep() {
  if (G.hole < 0 || !G.sim || G.done || !(G.touches || G.taken)) return;
  const D = G.dream, o = { ...G.sim.keep(), h: G.hole, n: G.touches, sig: mark(G.def) }; if (D) { o.k = D.key; o.b = D.n; }
  save.setGo(D ? 'd' : 'm', o);
}
function keepUp() { // only when something has changed
  const b = G.sim.ball, k = `${b.x.toFixed(2)} ${b.z.toFixed(2)} ${b.state} ${G.touches} ${G.taken} ${G.sim.act.length}`; if (k !== kept) { kept = k; keep(); }
}
function half(i, D) { const g = save.go(D ? 'd' : 'm'), def = D ? D.def : HOLES[i]; return g && g.h === i && g.sig === mark(def) && (!D || (g.k === D.key && g.b === D.n)) ? g : null; }

function load(i, opt) {
  keep(); const go = opt?.go;
  const D = (G.dream = opt?.dream || null); G.def = D ? D.def : i < 0 ? TITLE : HOLES[i];
  dropAll(); ui.coach(null); G.coaching = false; key.show(false);
  G.then = null; G.hole = i; G.course = D ? (D.course ||= compile(D.def)) : courseFor(i); G.sim = new Sim(G.course, D?.tune); G.touches = 0; G.menu = false; G.idle = 0; G.slow = 1; G.sunk = false; G.done = false; G.taken = 0; G.oops = 0; G.aim = 0; kept = '';
  if (go) { G.sim.pick(go); G.touches = go.n; G.taken = G.sim.puffs.filter((p) => p.taken).length; }
  G.t = D ? D.t : i < 0 ? titleLight() : lightFor(i);
  dress(); renderer.setPath?.(null, 0);
  const L = lightAt(G.t, !!D, D ? season(D.key) : undefined); ui.setTheme(L.ui);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', L.ui.theme || L.ui.paper);
  nod.reset(G.sim); nod.outfit = save.outfit;
  camera.setCourse(G.course, G.sim); resize();
  if (!opt?.quick) camera.shot(i < 0 ? 'title' : 'wake', G.sim.ball); else camera.shot('play', G.sim.ball);
}
const season = (k) => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][+k.slice(5, 7) - 1];
const dress = () => renderer.setCourse(G.course, G.dream ? { t: G.t, words: G.def.words || [], hole: null, dream: true, season: season(G.dream.key) } : G.hole < 0 ? { t: G.t, words: titleWords(), hole: null } : { t: G.t, words: G.def.words || [], hole: G.hole + 1 });
const titleLight = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 5 || h > 21.5 ? 1 : h < 8 ? 0.08 : h < 11 ? 0.2 : h < 15 ? 0.42 : h < 18 ? 0.6 : h < 20 ? 0.75 : 0.88; };
const titleWords = () => innerWidth > innerHeight ? [{ text: 'soft green', x: -1.6, z: 0, size: 3 }] : [{ text: 'soft', x: 0, z: -4.4, size: 3.1 }, { text: 'green', x: 0, z: -1.2, size: 3.1 }];

function title() { veil(front); }
function front() {
  G.mode = 'title'; load(-1); const k = today(), had = save.dream?.(k), b = bonus(), d = b ? dreamFor(b.k, b.b) : dreamFor(k);
  ui.title({ resumeHole: save.resumeHole(), petals: save.petals(), muted: save.muted, dream: { name: d.name, line: d.line, done: !!had && !b, best: had?.best, streak: save.streak?.(k) } });
}
// night one is the same for everyone that day and is kept; after that he can dream on for as long as you like
// a bonus dream left half played is offered again on the title, once tonight's own is done
const bonus = () => { const g = save.go('d'); return g && g.b > 0 && save.dream?.(today()) ? g : null; };
function dream(n = 0, night = null) {
  if (!n && !night && G.mode === 'title') { const b = bonus(); if (b) { n = b.b; night = b.k; } }
  const k = night || (n && G.dream ? G.dream.key : today()), d = dreamFor(k, n); d.n = n; veil(() => start(d.hole, false, d)); }
const again = () => (G.dream ? start(G.dream.hole, true, G.dream) : play(G.hole, true));
function play(i, quick) {
  i = clamp(i, 0, HOLES.length - 1);
  if (quick && G.hole === i && !G.dream) { start(i, true); return; }
  veil(() => start(i, false));
}
function start(i, quick, D) {
  G.mode = 'play'; if (quick) { G.done = true; save.setGo(D ? 'd' : 'm', null); } load(i, { quick, dream: D, go: quick ? null : half(i, D) }); if (!D) save.setLast(i);
  ui.hud({ hole: i, name: D ? D.name : G.def.name, par: D ? D.par : G.def.par, quiet: quick, muted: save.muted, dream: !!D }); ui.setTouches(G.touches); if (D && !quick) sound.nod('sleepy');
  woke = performance.now(); G.intro = quick ? 0.15 : 0.95; if (!quick && !D) sound.nod('wake');
  if (D) return;
  const warm = () => { if (i + 1 < HOLES.length) courseFor(i + 1); };
  window.requestIdleCallback ? requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500);
}

// a sheet of linen drifts across between holes
const sheet = document.createElement('div'); sheet.className = 'veil'; document.body.append(sheet);
let veiling = false;
function veil(fn) {
  if (veiling) return; veiling = true; sheet.classList.add('on'); sound.ui('sew');
  setTimeout(() => { fn(); requestAnimationFrame(() => requestAnimationFrame(() => { sheet.classList.remove('on'); veiling = false; })); }, 330);
}

// ---------- touch ----------
const near = (x, z, r) => Math.hypot(x - G.sim.ball.x, z - G.sim.ball.z) < r;
function count(p) { if (p.counted || G.mode !== 'play' || G.sunk) return; p.counted = true; G.touches++; ui.setTouches(G.touches); G.idle = 0; ui.coach(null); }
function onMoss(x, z) { return G.course.mat[(clamp(Math.round((z - Z0) / CELL), 0, 256) * NX + clamp(Math.round((x - X0) / CELL), 0, 160)) * 4] > 0.5; }
function down(id, px, py) {
  sound.unlock();
  if (G.sunk && G.then && !G.menu && G.wait < 1) { G.wait = 0; return; }        // in a hurry? a tap brings the card at once
  if (G.menu || veiling || G.sunk || !G.sim || pointers.size >= 3) return;
  if (G.intro > 0.05) G.intro = 0.05;
  const w = camera.pick(px, py, G.sim); if (!w) return;
  const p = { px, py, lx: px, ly: py, x: w.x, z: w.z, ax: w.x, az: w.z, counted: false, held: true, late: 0 }, b = G.sim.ball; pointers.set(id, p);
  G.sim.grab(id, w.x, w.z); p.bx = b.x; p.bz = b.z; p.close = near(w.x, w.z, REACH); G.seen.push(p);
  if ((b.state !== 'rest' && near(w.x, w.z, 2.2)) || (onMoss(w.x, w.z) && near(w.x, w.z, 6))) count(p);   // a hand laid on him mid roll counts, and so does moss, which keeps the dent
}
function move(id, px, py) { const p = pointers.get(id); if (!p) return; p.px = px; p.py = py; }
function up(id) {
  const p = pointers.get(id); if (!p) return; flushPointer(id); pointers.delete(id); G.sim.release(id); p.held = false;
  const dx = p.x - p.ax, dz = p.z - p.az, cx = G.def.cup[0] - p.bx, cz = G.def.cup[1] - p.bz, l = Math.hypot(dx, dz) * Math.hypot(cx, cz);
  if (G.hole < 4 && !G.dream && p.close && Math.hypot(dx, dz) > 0.7 && (dx * cx + dz * cz) / l < -0.7 && !save.progress()[G.hole]?.best) G.oops = 1;   // he pulled back, as if on a catapult: show him the other way
}
// A stroke is a touch that moves Nod. Pressing where he cannot feel it costs nothing.
function strokes(dt) {
  const b = G.sim.ball;
  for (let k = G.seen.length - 1; k >= 0; k--) {
    const p = G.seen[k]; if (!p.held) p.late += dt;
    if (!p.counted && p.close && Math.hypot(b.x - p.bx, b.z - p.bz) > BUDGE) count(p);
    if (p.counted || (p.late > 0.7 && b.state === 'rest') || p.late > 4) G.seen.splice(k, 1);
  }
}
const bare = { heightAt: (x, z) => sample(G.course.base, x, z) };   // drags are measured on the lawn as it was made: a still finger stays still while the cloth sinks and the camera drifts
function flushPointer(id) {
  const p = pointers.get(id);
  if (p.px !== p.lx || p.py !== p.ly) {
    let w = camera.pick(p.lx, p.ly, bare); const x = w?.x, z = w?.z; w = camera.pick(p.px, p.py, bare); if (!w || x === undefined) return;
    p.lx = p.px; p.ly = p.py; p.x += w.x - x; p.z += w.z - z; G.sim.move(id, p.x, p.z);
  }
  if (!p.close && near(p.x, p.z, 2.2)) p.close = true;
}
canvas.addEventListener('pointerdown', (e) => { if (e.button) return; try { canvas.setPointerCapture(e.pointerId); } catch {} key.show(false); down(e.pointerId, e.clientX, e.clientY); });
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) { move(e.pointerId, e.clientX, e.clientY); return; }
  if (e.pointerType === 'mouse' && G.sim?.brush && !G.menu) hover(e.clientX, e.clientY);
});
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, (e) => up(e.pointerId));
for (const t of ['pointerup', 'touchend']) addEventListener(t, () => sound.unlock(), { passive: true });   // phones only trust a finger that has lifted
addEventListener('pagehide', () => { keep(); dropAll(); last = 0; });
for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (e.target === canvas) e.preventDefault(); }, { passive: false });
let hx = null, hz = null;
function hover(px, py) { const w = camera.pick(px, py, G.sim); if (!w) return; if (hx !== null) { const dx = w.x - hx, dz = w.z - hz; if (Math.hypot(dx, dz) < 3) G.sim.brush(w.x, w.z, dx, dz); } hx = w.x; hz = w.z; }

// ---------- keyboard: a paw you steer with arrows or wasd; hold space to press, steer while holding to pull ----------
const key = { x: 0, y: 0, down: false, on: false, held: new Set(), el: document.createElement('div'), show(b) { this.on = b; this.el.classList.toggle('on', b); } };
key.el.className = 'paw'; document.body.append(key.el);
const DIRS = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase(); if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'm') { sound.unlock(); ui.toggleMute(); return; }
  if (G.menu || G.mode !== 'play' || ui.busy) return;
  if (k === 'escape' || k === 'p') { e.preventDefault(); ui.h.onPause(); return; }
  if (k === 'r') { again(); return; }
  if (DIRS[k]) { e.preventDefault(); if (!key.on) placePaw(); key.held.add(k); }
  if (k === ' ' && !e.repeat && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); if (!key.on) placePaw(); key.down = true; down('paw', key.x, key.y); }
});
addEventListener('keyup', (e) => { const k = e.key.toLowerCase(); key.held.delete(k); if (k === ' ' && key.down) { key.down = false; up('paw'); } });
function placePaw() { const b = G.sim.ball, p = camera.project(b.x, b.y, b.z); key.x = p[0]; key.y = p[1]; key.show(true); }
function stepPaw(dt) {
  if (!key.on || !key.held.size) return;
  let x = 0, y = 0; for (const k of key.held) { x += DIRS[k][0]; y += DIRS[k][1]; }
  const l = Math.hypot(x, y) || 1, s = (key.down ? 420 : 340) * dt;
  key.x = clamp(key.x + x / l * s, 0, innerWidth); key.y = clamp(key.y + y / l * s, 0, innerHeight);
  if (key.down) move('paw', key.x, key.y);
}
addEventListener('blur', () => { dropAll(); key.held.clear(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { keep(); dropAll(); } last = 0; });

// ---------- what happens ----------
const buzz = (n) => { if (save.comfort?.buzz !== false && navigator.userActivation?.hasBeenActive) try { navigator.vibrate?.(n); } catch {} };
function handle(e) {
  sound.event(e, G.course); nod.event(e);
  const p = e.power ?? 0.5;
  switch (e.type) {
    case 'press': renderer.burst('clip', e.x, e.y, e.z, 0.25); buzz(6); break;
    case 'slip': renderer.burst('clip', e.x, e.y, e.z, 1); buzz(14); camera.shake(0.12); break;
    case 'release': if (p > 0.35) renderer.burst('clip', e.x, e.y, e.z, p * 0.7); break;
    case 'land': if (p > 0.15) { renderer.burst('dust', e.x, e.y, e.z, p); camera.shake(p * 0.18); } break;
    case 'tok': renderer.burst('dust', e.x, e.y, e.z, p * 0.6); camera.shake(p * 0.25); buzz(10); break;
    case 'boing': renderer.burst('spore', e.x, e.y, e.z, 0.6 + p * 0.4); camera.shake(0.15); buzz(12); break;
    case 'puff': renderer.burst('seeds', e.x, e.y, e.z, 1); G.taken++; hush(0.45, 0.16); buzz(8); if (G.taken === 3) sound.nod('whee'); break;
    case 'splash': renderer.burst('splash', e.x, e.y, e.z, p); camera.shake(0.2); buzz([10, 40, 10]); break;
    case 'back': renderer.burst('dust', e.x, e.y, e.z, 0.4); break;
    case 'sink': if (G.mode === 'play') { G.sunk = true; dropAll(); hush(0.35, 0.5); camera.shot('home', G.sim.ball); buzz([8, 60, 8, 40, 8]); } break;
    case 'home': if (G.mode === 'play') home(); break;
  }
}
function hush(scale, secs) { G.slow = scale; G.slowT = secs; }
function home() {
  G.done = true; save.setGo(G.dream ? 'd' : 'm', null);
  const c = G.def.cup; G.touches = Math.max(1, G.touches); renderer.setPath?.(null, 0); renderer.bloom(c[0], c[1]); renderer.burst('petals', c[0], G.sim.heightAt(c[0], c[1]) + 0.3, c[1], 1); sound.event({ type: 'bloom' }, G.course); sound.nod('happy');
  const under = G.touches < (G.dream ? G.dream.par : G.def.par); if (under) renderer.celebrate?.(c[0], c[1]);
  if (G.dream) { const D = G.dream, wore = owned(), petals = [true, G.touches <= D.par, G.taken >= 3], had = D.n ? { best: D.best } : save.dream?.(D.key), r = D.n ? { best: !D.best || G.touches < D.best } : save.finishDream(D.key, D.hole, G.touches, petals, under); if (r.best) D.best = G.touches; G.card = { title: D.name, petals, gold: under };
    after(1.1, () => ui.result({ hole: D.hole, name: D.name, touches: G.touches, par: D.par, puffs: G.taken, petals, isBest: r.best && !!had?.best, gold: under, dream: { streak: r.streak, best: D.n ? D.best : save.dream?.(D.key)?.best, extra: !!D.n }, newOutfit: prize(wore), last: false })); return; }
  const before = owned(), par = HOLES[G.hole].par, first = !save.progress()[G.hole]?.best;
  const petals = [true, G.touches <= par, G.taken >= 3], isBest = save.finish(G.hole, G.touches, petals), now = owned();
  const fresh = now.find((o) => !before.includes(o)), lastHole = G.hole === HOLES.length - 1;
  G.card = { title: G.def.name, petals, gold: under };
  const card = () => ui.result({ gold: under, hole: G.hole, name: HOLES[G.hole].name, touches: G.touches, par, puffs: G.taken, petals, isBest: isBest && !first, newOutfit: fresh == null ? null : { index: fresh, ...OUTFITS[fresh] }, last: lastHole });
  after(1.1, () => (first && (G.hole + 1) % 9 === 0 && !lastHole ? quilt({ justSewn: G.hole, onDone: () => play(G.hole + 1) }) : card()));
}

const prize = (had) => { const i = owned().find((o) => !had.includes(o)); return i == null ? null : { index: i, ...OUTFITS[i] }; };

// a postcard of the lawn exactly as it looks now
function picture() {
  try {
    renderer.frame(G.sim, camera, nod, 0); const n = G.touches, c = G.card || { title: G.def.name, petals: [true, false, false] };
    const url = uix.drawPostcard(canvas, { ...c, line: n === 1 ? 'one touch' : `${n} touches`, dream: !!G.dream }).toDataURL('image/png');
    ui.postcard(url, 'postcard made'); sound.ui('sew');
    savePicture(`soft-green-${(c.title || 'lawn').replace(/[^a-z0-9]+/gi, '-')}.png`, url).then((how) => { const say = { saved: 'look in downloads', shared: 'postcard shared', failed: 'that did not save, try again' }[how]; if (say && G.mode === 'play' && G.sunk) ui.postcard(url, say); });
  } catch (e) { console.warn('postcard', e); ui.postcard(null, 'no postcard this time, try again'); }
}

// where Nod would roll if you let go now: his speed, run forward over the lawn as it was made
const track = Array.from({ length: 24 }, () => [0, 0]), shown = [];
function aim(dt) {
  if (!renderer.setPath) return; const s = G.sim, b = s.ball, p = pointers.values().next().value; shown.length = 0;
  const live = G.mode === 'play' && p && !G.sunk && !G.menu && b.speed > 0.35 && (b.state === 'roll' || b.state === 'rest');
  if (live) {
    let x = b.x, z = b.z, vx = b.vx * 1.1, vz = b.vz * 1.1, gone = 0, far = 0, i = 0; const C = G.course, B = C.base, e = 0.15, h = 1 / 40, S = G.def.stones || [];
    for (let k = 0; k < 120 && i < 24 && far < 8; k++) {                                   // checked against real rolls: close on open lawn, and it ends where luck begins
      const v = Math.hypot(vx, vz); if (v < 0.15) break;
      const gx = (sample(B, x + e, z) - sample(B, x - e, z)) / (2 * e), gz = (sample(B, x, z + e) - sample(B, x, z - e)) / (2 * e), f = gx * vx + gz * vz > -0.02 * v ? 0.56 + 1.2 / v : 0.95 + 0.72 / v;
      vx += (-11.4 * gx - vx * f) * h; vz += (-11.4 * gz - vz * f) * h; x += vx * h; z += vz * h; gone += v * h; far += v * h;
      if (gone > 0.38) { gone = 0; track[i][0] = x; track[i][1] = z; shown.push(track[i++]); }
      if (sample(C.water, x, z) < 0 || sample(C.fair, x, z) > 0.35 || Math.hypot(x - G.def.cup[0], z - G.def.cup[1]) < 0.35 || S.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] + 0.3)) break;
      if (G.course.mat[(clamp(Math.round((z - Z0) / CELL), 0, 256) * NX + clamp(Math.round((x - X0) / CELL), 0, 160)) * 4 + 1] > 0.5) break;   // clover: anybody's guess after that
    }
  }
  G.aim += ((live && shown.length > 1 ? 1 : 0) - G.aim) * Math.min(1, dt * 14);
  if (shown.length > 1) renderer.setPath(shown, G.aim); else if (G.aim < 0.02) renderer.setPath(null, 0); else renderer.setPath(undefined, G.aim);
}

// the jump, drawn in stitches: where he leaves the clover, how high he goes and where he comes down
function hopArt(b, sx, sy) {
  const H = G.def.hop; if (!H || b.z < H.from - 1.2) return null; const y0 = G.sim.heightAt(b.x, H.from), y1 = G.sim.heightAt(b.x, H.to), hop = [];
  for (let k = 0; k <= 16; k++) { const f = k / 16, q = camera.project(b.x, mix(y0, y1, f) + 1.7 * 4 * f * (1 - f), mix(H.from, H.to, f)); hop.push([q[0] - sx, q[1] - sy]); }
  const [a, z] = [hop[0], hop[16]], l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, up = Math.min(54, l * 0.34); hop.forEach((p, k) => { const f = 4 * k / 16 * (1 - k / 16) * up / l; p[0] += (z[1] - a[1]) * f; p[1] -= Math.abs(z[0] - a[0]) * f; });   // seen from above a jump is a straight line, so bow it like a drawing would
  return { hop, say: H.say };
}

// the first holes teach with a ghost fingertip, and only if you hesitate
function coach(dt) {
  if (G.mode !== 'play' || G.menu || G.sunk || G.intro > 0 || camera.t < 1) return;   // never point at the lawn while the view is still moving
  if (pointers.size || G.sim.ball.state !== 'rest') { G.idle = 0; return; }
  G.idle += dt;
  const fresh = !G.dream && G.hole <= 1 && !save.progress()[G.hole]?.best, delay = G.oops === 1 ? 0.15 : fresh ? (G.touches ? 2.5 : 0.5) : 14;
  if (G.idle < delay || G.coaching) return;
  const b = G.sim.ball, path = G.def.cup;
  let dx = path[0] - b.x, dz = path[1] - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  if (G.oops === 1) { G.oops = 2; const q = camera.project(b.x + dx * 1.9, b.y, b.z + dz * 1.9), o = camera.project(b.x, b.y, b.z); ui.coach('back', { x: o[0], y: o[1], dx: q[0] - o[0], dy: q[1] - o[1] }); }
  else if (G.hole === 0 || (fresh && l < 1.6)) { const f = Math.min(1.15, l), q = camera.project(b.x + dx * f, b.y, b.z + dz * f); ui.coach('press', { x: q[0], y: q[1], dx: 0, dy: 0 }); }
  else if (fresh) { const f = Math.min(2.3, l * 0.6), [sx, sy] = camera.project(b.x - dx * 0.2, b.y, b.z - dz * 0.2), q = camera.project(b.x + dx * f, b.y, b.z + dz * f); ui.coach('pull', { x: sx, y: sy, dx: q[0] - sx, dy: q[1] - sy, ...hopArt(b, sx, sy) }); }
  else return;
  G.coaching = true;
}

// ---------- frame ----------
const insets = { top: 0, right: 0, bottom: 0, left: 0 };
let vw = 0, vh = 0, wide = null;
const probe = document.createElement('i'); probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)'; document.body.append(probe);
function resize() {
  vw = innerWidth; vh = innerHeight; renderer.resize();
  const land = vw > vh; insets.top = land ? 56 : 78; insets.bottom = land ? 40 : 40; insets.left = insets.right = land ? 28 : 6;
  if (G.mode === 'title') insets.bottom = land ? 40 : 230, insets.left = land ? 60 : 6;
  const pad = getComputedStyle(probe); insets.top += parseFloat(pad.paddingTop) || 0; insets.bottom += (parseFloat(pad.paddingBottom) || 0) * 0.6; insets.left += parseFloat(pad.paddingLeft) || 0; insets.right += parseFloat(pad.paddingRight) || 0;   // notches and home bars
  if (wide !== null && wide !== land && G.course) dress();
  wide = land; if (G.coaching) { ui.coach(null); G.coaching = false; }   // it points somewhere else now
}
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 250));

let last = 0, woke = 0, odd = false;
for (const t of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'wheel', 'resize']) addEventListener(t, () => { woke = performance.now(); }, { passive: true, capture: true });
const roll = { speed: 0, grounded: true, mat: 0, tension: 0, holding: false, t: 0, water: false, dt: 0 };
function frame(now) {
  requestAnimationFrame(frame); if (document.hidden) { last = 0; return; }
  // easy on the battery: with nobody touching and Nod asleep, every other frame is plenty
  const doze = now - woke > 5000 && !pointers.size && !key.held.size && !G.then && !(G.slowT > 0) && !(G.intro > 0) && (G.sim.ball.state === 'rest' || G.sim.ball.state === 'home');
  if (doze && (odd = !odd)) return;
  const real = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
  if (G.slowT > 0) { G.slowT -= real; if (G.slowT <= 0) G.slow = 1; }
  const eased = (G.ease = (G.ease ?? 1) + (G.slow - (G.ease ?? 1)) * Math.min(1, real * 18)), dt = real * eased, sim = G.sim;
  if (G.intro > 0) { G.intro -= real; if (G.intro <= 0) camera.shot('play', sim.ball); }
  stepPaw(real);
  for (const id of pointers.keys()) { if (!sim.grabs.has(id)) pointers.delete(id); else flushPointer(id); }
  const paused = G.menu && G.mode === 'play' && !G.sunk; if (!paused) sim.step(dt);
  if (!paused && G.mode === 'play') { strokes(dt); if ((G.tick = (G.tick || 0) + real) > 0.35) { G.tick = 0; keepUp(); } }
  for (const e of sim.events) handle(e);
  sim.events.length = 0;
  if (!pointers.size && G.coaching && (G.sim.ball.state !== 'rest')) G.coaching = false;
  if (pointers.size) G.coaching = false;
  coach(real);
  if (G.then && !G.menu) { G.wait -= real; if (G.wait <= 0) { const f = G.then; G.then = null; f(); } }
  let tension = 0; for (const g of sim.grabs.values()) { if (g.tension > tension) tension = g.tension; }
  const first = pointers.values().next().value, b = sim.ball;
  nod.finger = first || null; nod.update(sim, camera, dt);
  aim(real); camera.update(real, b, vw / vh, insets);
  if (doze) { renderer.settle = Math.max(renderer.settle, 3); renderer.lastNow = performance.now() - 16.6; }   // resting on purpose, so the picture quality should not read it as a slow phone
  renderer.frame(sim, camera, nod, dt);
  const n = (clamp(Math.round((b.z - Z0) / CELL), 0, 256) * NX + clamp(Math.round((b.x - X0) / CELL), 0, 160)) * 4;
  roll.mat = -1; for (let k = 0; k < MATS.length; k++) if (G.course.mat[n + k] > 0.5) roll.mat = k;
  roll.speed = paused ? 0 : b.speed; roll.grounded = b.grounded && b.state !== 'tunnel'; roll.tension = tension; roll.holding = sim.grabs.size > 0; roll.t = G.t; roll.water = G.course.hasWater; roll.dt = real;
  sound.update(roll);
  if (key.on) key.el.style.transform = `translate(${key.x}px,${key.y}px) scale(${key.down ? 0.8 : 1})`;
}

sound.setMuted(save.muted); ease();
if (PARAMS.has('hole')) { start(clamp(+PARAMS.get('hole') - 1, 0, 26), false); } else front();
if (PARAMS.has('debug')) window.__sg = { dream, dreamFor, G, camera, renderer, save, play, title, sound, ui, nod, HOLES };
requestAnimationFrame(frame);
