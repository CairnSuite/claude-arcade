// Pocket Planet: loop, camera, feel and glue.
import { bus } from './bus.js';
import { SAVE_KEY, STEP, SKIES, RESIDENTS, twistFor, clamp, lerp, makeName } from './config.js';
import * as Sim from './sim/world.js';
import { createInput } from './input.js';
import { blank, readSave, writeSave, backup, forget } from './sim/save.js';
import { createPace } from './quality.js';
import { createMeta } from './meta/meta.js';
import { shell } from './shell.js';

const canvas = document.getElementById('gl'), root = document.getElementById('ui'), safe = document.getElementById('safe'), q = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)'), calm = { get matches() { return still.matches || document.documentElement.dataset.calm === 'on'; } }; // the phone's setting or the game's own

/* ---------- saves ---------- */
const disk = shell.store, raw = disk.get(SAVE_KEY);
let { save, bad } = readSave(raw), unsafe = bad && !backup(disk, SAVE_KEY, raw) && !save.planets.length && !save.current, told = false; // unsafe: the only copy of an unreadable save is still in place, so leave it there
const seen = new Set(save.seen.residents), mixes = new Set(save.seen.compounds); let thumbs = null, wiped = false, stale = false, poked = false, mine = raw; // mine: the save as this window last read or wrote it. stale: another window saved since, so its save wins and ours must not overwrite it
addEventListener('storage', (e) => { if (e.key === SAVE_KEY || e.key === null) poked = true; }); // only a hint: a reload also hears the old page's own last save, so compare what is really there
const outdated = () => { if (poked) { poked = false; stale ||= disk.get(SAVE_KEY) !== mine; } return stale; };
const freshen = () => { if (!document.hidden && outdated()) location.reload(); }; addEventListener('focus', freshen); addEventListener('pointerdown', freshen, true); document.addEventListener('visibilitychange', freshen);
function store() {
  if (wiped || outdated()) return; const w = home || world; save.current = w._tucking ? null : Sim.serialize(w); save.seen = { residents: [...seen], compounds: [...mixes], visits: save.seen.visits, goals: save.seen.goals };
  save.bests.laps = Math.max(save.bests.laps, w.bestLaps); save.bests.wonder = Math.max(save.bests.wonder, w.wonder); save.bests.chain = Math.max(save.bests.chain, w.bestChain);
  const ok = !unsafe && writeSave(disk, SAVE_KEY, save); if (ok) { mine = disk.get(SAVE_KEY); told = false; ui?.notice(null); } else if (!told && ui) { told = true; ui.notice({ name: 'Not saved', line: disk.works ? 'This browser is out of room. Keep this page open to keep your newest planets.' : 'This browser is blocking storage. Your planets last while this page is open.' }); }
}

/* ---------- the world, and the one waiting at home while visiting ---------- */
// the quilt, the post and the coats: kept inside the same save, mended by meta itself
const newMeta = () => createMeta({ load: () => save.meta, save: (s) => { save.meta = s; saveT = Math.min(saveT, 0.4); }, now: () => Date.now(), met: () => seen });
let metaNow = null; const meta = new Proxy({}, { get: (_, k) => metaNow?.[k] }); // one handle for everybody, even after a fresh start
const make = (o) => Sim.createWorld({ twist: twistFor(save.planets.length), coatFor: (t, n) => metaNow?.coatFor(t, n) ?? 0, seen, seenCompounds: mixes, visits: save.seen.visits, tint: save.tint, teach: save.bests.chain < 3, bestLaps: save.bests.laps, ...o });
let world, home = null, visiting = -1;
try { world = make({ sky: save.current?.sky ?? save.sky, seed: save.current?.seed, save: save.current, first: !save.planets.length && !save.current }); if (!Number.isFinite(world.planet.R + world.planet._vol[0] + world.growth)) throw 0; } catch { world = make({ sky: save.sky, first: !save.planets.length }); }

/* ---------- camera ---------- */
const camera = { x: 0, y: 0, scale: 1, cy: 0.41, shakeX: 0, shakeY: 0, roll: 0 };
const cam = { zoom: 1, zv: 0, punch: 0, pv: 0, sx: 0, sy: 0, vx: 0, vy: 0, rv: 0, tuck: 0, tuckT: -1, enter: 1, extra: 1, fs: 1, fx: 0, fy: 0.41 };
let W = innerWidth, H = innerHeight, sT = 0, sB = 0, view = null, handPx = 0;
const calmK = () => (calm.matches ? 0 : 1);
const project = (x, y, out = { x: 0, y: 0 }) => { const c = Math.cos(camera.roll) * camera.scale, s = Math.sin(camera.roll) * camera.scale, dx = x - camera.x, dy = y - camera.y; out.x = W / 2 + c * dx - s * dy + camera.shakeX; out.y = camera.cy * H + s * dx + c * dy + camera.shakeY; return out; };
const toWorld = (px, py, out) => { const c = Math.cos(camera.roll) / camera.scale, s = Math.sin(camera.roll) / camera.scale, dx = px - W / 2 - camera.shakeX, dy = py - camera.cy * H - camera.shakeY; out.x = camera.x + c * dx + s * dy; out.y = camera.y - s * dx + c * dy; return out; };
function kick(x, y, amt) { const l = Math.hypot(x, y) || 1; cam.vx += x / l * amt * calmK(); cam.vy += y / l * amt * calmK(); }
function stepCamera(dt) {
  view = Sim.viewFor(world.planet.R, W, H, sT, sB); const ph = world.phase, big = H / W > 1.2 ? 1 : 0.94;
  cam.extra += ((ph === 'title' ? 1.06 : 1) * big - cam.extra) * (1 - Math.exp(-dt * 2.2));
  const to = view.scale * cam.extra; const soft = calm.matches; if (soft) cam.punch = cam.pv = cam.sx = cam.sy = cam.vx = cam.vy = 0; cam.zv += ((to - cam.zoom) * (soft ? 4 : 9) - (soft ? 4 : 6) * cam.zv) * dt; cam.zoom += cam.zv * dt;
  cam.pv += (-cam.punch * 330 - 15 * cam.pv) * dt; cam.punch += cam.pv * dt;
  cam.vx += (-cam.sx * 620 - 19 * cam.vx) * dt; cam.sx += cam.vx * dt; cam.vy += (-cam.sy * 620 - 19 * cam.vy) * dt; cam.sy += cam.vy * dt;
  let lx = 0, ly = 0, n = 0; for (const o of world.rocks) if (o.state === 'fly') { const k = Math.min(1, o.age * 2); lx += o.x * k; ly += o.y * k; n++; } if (n) { lx = lx / n * 0.075; ly = ly / n * 0.055; } if (world.hand.aiming) { lx = ly = 0; }
  const e = 1 - Math.exp(-dt * 2.6); camera.x += (clamp(lx, -14, 14) - camera.x) * e; camera.y += (clamp(ly, -12, 12) - camera.y) * e;
  const ins = ph === 'finale' && !world._tucking && ui?.insets, f0 = view.fit; let fs = 1, fx = 0, fy = view.cy; // the finale card and the wordmark: fit the planet into what is left
  if (ins) { const freeH = Math.max(H * 0.2, H - (ins.bottom || 0) - sT - 8 * f0), freeW = Math.max(W * 0.2, W - (ins.right || 0) - 16), R = world.planet.R, up = R + 54, need = (up + R + 15) * cam.zoom; fs = Math.min(1, freeH / need, freeW / ((R + 27) * 2 * cam.zoom)); fx = -(ins.right || 0) / 2; fy = (sT + 6 * f0 + (freeH - need * fs) / 2 + up * cam.zoom * fs) / H; } // trees, clouds and a rainbow need more room above than below
  const tb = ph === 'title' && ui?.titleBox; // the wordmark never sits on anybody's trees
  if (tb) { const R = world.planet.R, need = (R + (R > 34 ? 36 : 9)) * cam.zoom, low = handPx - 34 * f0; if (tb.aside) { const free = W - tb.right - 12; fs = Math.min(1, free / 2 / need); fx = Math.max(0, tb.right + 6 + need * fs - W / 2, Math.min(W * 0.1, free / 2 - need * fs)); } else { fs = Math.min(1, (low - tb.bottom) / 2 / need); fy = Math.max(view.cy, (tb.bottom + need * fs) / H); } }
  const fe = 1 - Math.exp(-dt * 4.5); cam.fs += (fs - cam.fs) * fe; cam.fx += (fx - cam.fx) * fe; cam.fy += (fy - cam.fy) * fe;
  let scale = cam.zoom * cam.fs * (1 + cam.punch), cy = cam.fy;
  if (cam.tuckT >= 0) { // up a little, then down into the pocket
    const t = cam.tuckT, up = t < 0.32 ? Math.sin(t / 0.32 * Math.PI / 2) : 1, f = clamp((t - 0.28) / 0.58), land = Math.max(0, t - 0.86); scale *= lerp(1 + 0.08 * up, 0.16, Math.pow(f, 2.3)) * (1 - 0.12 * Math.sin(land * 22) * Math.exp(-land * 9)); cy = lerp(cam.fy - 0.035 * up, (H - 77 * view.fit) / H, f * f) + 0.012 * Math.sin(Math.min(land * 14, Math.PI)) * -1; }
  else if (cam.enter < 1) { const t = cam.enter, k = soft ? 1 - (1 - t) ** 3 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 9.5); scale *= Math.max(0.03, k); cy = lerp((H - 80 * view.fit) / H, view.cy, 1 - Math.pow(1 - clamp(t * 1.5), 3)); }
  camera.scale = Math.max(0.02, scale); camera.cy = cy; camera.shakeX = cam.sx + cam.fx; camera.shakeY = cam.sy; camera.roll = 0;
  // the rest of the game is laid out around the hand, which stays put on the glass
  handPx = view.handY * view.scale + view.cy * H; if (cam.tuckT < 0) Sim.applyView(world, view); const h = world.hand; h.x = camera.x - cam.fx / camera.scale; h.y = (handPx - camera.cy * H) / camera.scale + camera.y;
}
const smoothstep = (t) => t * t * (3 - 2 * t);

/* ---------- time: hit-stop, slow motion ---------- */
let freeze = 0, slow = 0, slowTo = 1, coolT = 0;
const stopFor = (ms) => { if (coolT > 0 && ms < 60) return; freeze = Math.max(freeze, ms / 1000 * (calm.matches ? 0.3 : 1)); coolT = 0.22; };
const slowFor = (s, k) => { if (calm.matches) return; slow = Math.max(slow, s); slowTo = Math.min(slowTo, k); };
const buzz = (kind) => { if (navigator.userActivation?.hasBeenActive ?? true) shell.buzz(kind); };
let notch = 0; bus.on('pull', (e) => { const k = Math.floor(e.power * 9); if (k !== notch) { notch = k; if (k > 0) buzz('tick'); } }); bus.on('lap', (e) => buzz(e.n >= 3 ? 'thump' : 'soft')); bus.on('hoop', (e) => { cam.pv += 0.25 + 0.05 * Math.min(e.streak, 6); buzz(e.gold || e.streak >= 4 ? 'big' : 'thump'); }); bus.on('spot', () => { cam.pv += 0.5; buzz('big'); }); bus.on('bop', () => buzz('thump')); bus.on('goal', (e) => { save.seen.goals = [...new Set([...(save.seen.goals || []), e.goal.id])]; buzz('joy'); });
bus.on('flick', (e) => { cam.pv -= 0.35 * (0.4 + e.power) * calmK(); kick(0, 1, 30 + 50 * e.power); buzz('soft'); });
bus.on('land', (e) => { const p = 0.5 + e.power * 0.5; stopFor([0, 30, 40, 58, 70][e.tier]); if (e.tier >= 3) slowFor(0.34, 0.38); cam.pv += [0, 0.55, 0.8, 1.25, 1.7][e.tier] * p * calmK(); kick(-e.x, -e.y, [0, 60, 90, 140, 190][e.tier] * p); buzz(e.tier >= 3 ? 'big' : e.tier === 2 || e.power > 0.8 ? 'thump' : 'soft'); });
bus.on('smoosh', (e) => { stopFor(26 + 11 * e.tier); if (e.tier >= 3 || e.chain >= 3) slowFor(0.28, 0.42); cam.pv += 0.3 + 0.16 * e.tier; kick(e.x, e.y, 34 + 14 * e.tier); buzz(e.tier >= 3 || e.chain >= 3 ? 'big' : 'thump'); });
for (const n of ['poke', 'chat', 'resident', 'land', 'lap', 'smoosh', 'hoop', 'moon', 'sprout', 'compound']) bus.on(n, (e) => { if (n === 'resident' && e) e.newCoat = !!e.coat && !!metaNow?.seeCoat(e.type, e.coat) || (!e.coat && (metaNow?.seeCoat(e.type, 0), false)); if (metaNow?.progress(n, e)) bus.emit('errand', { errand: meta.post()?.errand }); });
bus.on('eruption', (e) => { kick(-e.x, -e.y, 90); cam.pv += 0.5; }); bus.on('moon', () => { slowFor(0.6, 0.35); cam.pv += 0.7; }); bus.on('stage', () => { cam.pv -= 0.7 * calmK(); slowFor(0.45, 0.5); }); bus.on('poke', () => { cam.pv += 0.14; });
bus.on('wishGranted', () => slowFor(0.22, 0.5));
bus.on('fullGrown', () => { slowFor(1.1, 0.35); cam.pv -= 1.1 * calmK(); store(); finaleT = 2.6; });
let finaleT = -1; // counts down to the finale card, then waits for any open sheet to be put away
function stepFinale(dt) { if (finaleT < 0 || home) return; if (world.phase !== 'finale' || world._tucking) { finaleT = -1; return; } finaleT = Math.max(0, finaleT - dt); if (finaleT > 0 || ui?.open) return; finaleT = -1; if (ui) ui.showFinale({ ...Sim.summary(world), next: { ...SKIES[(world.sky + 1) % SKIES.length], twist: twistFor(save.planets.length + 1)?.name || null }, left: RESIDENTS.length - seen.size }); else actions.tuck(makeName()); }
let picture = null; // a small photo of the sleeping planet for the shelf
function takePicture() { const { i, w } = picture; picture = null; const s = save.planets[i]; if (!s || w !== world || !renderer?.portrait) return; renderer.portrait(world, 176).then(async (c) => { let d = await dataUrl(c, 'image/webp', 0.82); if (d && !d.startsWith('data:image/webp')) { const k = document.createElement('canvas'); k.width = k.height = 112; k.getContext('2d').drawImage(c, 0, 0, 112, 112); d = await dataUrl(k, 'image/png'); } if (d && d.length < 60000 && save.planets[i] === s) { save.planets[i] = { ...s, pic: d }; thumbs = null; store(); } }).catch((e) => console.info('no picture: ' + e)); }
const dataUrl = (c, type, q) => new Promise((ok) => { if (!c) return ok(null); c.toBlob((b) => { if (!b) return ok(null); const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(b); }, type, q); });

/* ---------- the flow ---------- */
let renderer = null, ui = null, audio = null, input = null, fade = 0, saveT = 5, last = 0, acc = 0, running = true;
function swapWorld(w) { world = w; input?.cancel(); renderer?.setSky(w.sky); view = Sim.viewFor(w.planet.R, W, H, sT, sB); cam.zoom = view.scale * cam.extra; cam.zv = 0; cam.enter = 0; cam.tuckT = -1; cam.fs = 1; cam.fx = 0; cam.fy = view.cy; picture = null; camera.x = camera.y = 0; slow = freeze = 0; window.__pp && (window.__pp.world = w); }
const actions = {
  start() { Sim.start(world); },
  swap() { return input?.swap(); },
  mute(on) { save.mute = !!on; audio?.setMuted(save.mute); bus.emit('mute', { on: save.mute }); store(); },
  tuck(name) {
    if (world.phase !== 'finale' || world._tucking) return; world.name = String(name || world.name || makeName()).slice(0, 40); world._tucking = true; world.hand.reload = 0; save.planets.push(Sim.serialize(world)); thumbs = null; bus.emit('patch', meta.addPatch(meta.patchFor(Sim.summary(world))));
    save.sky = (world.sky + 1) % SKIES.length; store(); cam.tuckT = 0; world.planet.face._until = 0; Sim.setMood(world, 'sleep', 9, true); bus.emit('tuck', {}); picture = { i: save.planets.length - 1, w: world };
  },
  /** The rock from a finished errand goes straight into the pocket. -> its kind, or null */
  claimGift() { const w = home || world, k = w._tucking ? null : meta.claimErrand(); if (k) { Sim.queueRock(w, k); store(); } return k; },
  again() { if (Sim.askAgain(world)) { input?.cancel(); finaleT = 0.45; } },
  newPlanet() { next(); },
  setTint(i) { if (!Sim.setTint(world, i)) return false; save.tint = i; relabel({ tint: i }); return true; },
  setName(s, typed = true) { const name = typed ? Sim.setName(world, s) : (world.name = String(s || world.name).slice(0, 40)); relabel({ name }); return name; },
  /** A tall picture of the planet on screen, ready for lettering. -> Promise<canvas | null> */
  async postcard(size = { w: 1080, h: 1350 }) { try { return renderer?.postcard ? await renderer.postcard(world, size) : null; } catch (e) { console.info('no postcard: ' + e); return null; } },
  visit(i) { const s = save.planets[i]; if (!s || cam.tuckT >= 0 || world._tucking) return; store(); const from = home || world; const w = make({ sky: s.sky, seed: s.seed, save: s }); w.phase = 'visit'; w._awake = true; w.name = s.name; w.planet.face.mood = 'calm'; w.hand.visible = false; home = from; visiting = i; ui?.hideTitle(); swapWorld(w); },
  resume() { if (home) { const w = home; home = null; if (w.phase === 'title') Sim.start(w); swapWorld(w); if (w.phase === 'finale') finaleT = 0.5; } else { Sim.keepPlaying(world); store(); } },
  sheet() { input?.cancel(); },
  leave() { if (world.phase !== 'title' || home || save.current) store(); }, // the app is about to close this page
  resetAll() { save = blank(); metaNow = newMeta(); seen.clear(); mixes.clear(); thumbs = null; home = null; unsafe = false; forget(disk, SAVE_KEY); audio?.setMuted(false); bus.emit('mute', { on: false }); swapWorld(make({ sky: 0, first: true })); bus.emit('newPlanet', { sky: 0 }); ui?.close?.(); ui?.showTitle(); store(); },
};
const relabel = (o) => { if (world.phase === 'visit' && save.planets[visiting]) { save.planets[visiting] = { ...save.planets[visiting], ...o }; thumbs = null; } store(); }; // a pocketed planet keeps its new colour or name too
function next() { const w = make({ sky: save.sky }); w.phase = 'play'; w._idle = 0; home = null; swapWorld(w); setTimeout(() => world === w && Sim.wake(w), 900); bus.emit('newPlanet', { sky: w.sky, twist: w.twist?.name || null }); store(); }

/* ---------- quality ---------- */
const setScale = (q) => renderer?.resize(W, H, Math.min(devicePixelRatio || 1, 2) * q), pace = createPace(setScale);
function resize() {
  W = innerWidth; H = innerHeight; const cs = getComputedStyle(safe); sT = parseFloat(cs.paddingTop) || 0; sB = parseFloat(cs.paddingBottom) || 0;
  setScale(pace.quality); if (dbg) { dbg.canvas.width = W; dbg.canvas.height = H; } input?.cancel();
}

/* ---------- the loop ---------- */
function advance(dt) { // whole and part steps: motion always lands exactly on the frame, never slower than 1/120
  const n = Math.max(1, Math.ceil(dt / STEP - 1e-3)), h = dt / n; for (let i = 0; i < n; i++) Sim.step(world, h);
}
let raf = 0; const run = (on) => { running = on; cancelAnimationFrame(raf); if (on) { last = performance.now(); raf = requestAnimationFrame(frame); } };
function frame(now) {
  if (!running) return; raf = requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (raw <= 0) return; pace.step(raw); const dt = Math.min(raw, 1 / 20);
  coolT -= dt; let ts = 1; if (freeze > 0) { freeze -= dt; ts = 0.03; } else if (slow > 0) { slow -= dt; ts = lerp(1, slowTo, clamp(slow / 0.16)); if (slow <= 0) slowTo = 1; } world.timeScale = ts;
  if (picture && cam.tuckT > 0.24) takePicture(); if (cam.tuckT >= 0) { cam.tuckT += dt; if (cam.tuckT > 1.75) { cam.tuckT = -1; next(); } } if (cam.enter < 1) cam.enter = Math.min(1, cam.enter + dt * 1.05);
  stepFinale(dt); stepCamera(dt); input.update(dt); if (dt * ts > 0) advance(dt * ts);
  if (renderer) renderer.render(world, camera, dt, 0); if (dbg) drawDebug(dbg); ui?.update(world, dt); audio?.update(world, dt);
  saveT -= dt; if (saveT < 0 && world.phase !== 'title' && !input.busy) { saveT = 6; store(); }
}
// out of sight, or behind the app this page lives in: the game and its sound rest together, and wake together
let resting = false; function rest(on) { if (on === resting) return; resting = on; bus.emit('rest', { on }); if (on) { input?.cancel(); actions.leave(); } if (window.__pp.ready) run(!on); }
document.addEventListener('visibilitychange', () => rest(document.hidden)); addEventListener('pagehide', () => rest(true)); addEventListener('pageshow', () => rest(document.hidden));
if (shell.native) { addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) rest(true); }, 120)); addEventListener('focus', () => rest(document.hidden)); } for (const e of ['pointerdown', 'touchstart']) addEventListener(e, () => rest(false), { capture: true, passive: true }); // a touch always wakes it
if (window.ResizeObserver) new ResizeObserver(() => { const cs = getComputedStyle(safe); if (window.__pp.ready && ((parseFloat(cs.paddingTop) || 0) !== sT || (parseFloat(cs.paddingBottom) || 0) !== sB)) dispatchEvent(new Event('resize')); }).observe(safe, { box: 'border-box' }); // a WebView can learn its safe areas late
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 120)); visualViewport?.addEventListener('resize', resize);

/* ---------- plain view for tuning: ?debug ---------- */
let dbg = null;
function drawDebug(c) {
  const p = world.planet, N = p.N; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#16242f'; c.fillRect(0, 0, W, H); const s = camera.scale; c.setTransform(s, 0, 0, s, W / 2 - s * camera.x + camera.shakeX, camera.cy * H - s * camera.y + camera.shakeY);
  const ring = (f, col) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= N; i++) { const a = p.spin + i / N * Math.PI * 2, r = f(i % N); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); };
  ring((i) => p.ground[i] + p.water[i] + p.disp[i], '#3fa7a6'); ring((i) => p.ground[i] + p.disp[i], '#d99a78');
  for (let i = 0; i < N; i += 2) { const a = p.spin + i / N * Math.PI * 2, r = p.ground[i] + p.disp[i]; for (const [f, col] of [[p.green, '#7fa65a'], [p.snow, '#fff'], [p.heat, '#ef5d2f']]) if (f[i] > 0.1) { c.globalAlpha = f[i]; c.fillStyle = col; c.beginPath(); c.arc(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2), 1.6, 0, 7); c.fill(); } } c.globalAlpha = 1;
  const COL = { clay: '#d99a78', ice: '#bfe3e4', ember: '#ef7d4f', seed: '#7fa65a', cloud: '#fff', geode: '#b98ad0', meadow: '#f3a6c0', reef: '#4fb3a6', maple: '#c9552b', snow: '#eef', star: '#f4c361' };
  c.font = '6px system-ui'; c.textAlign = 'center'; const at = (la, h, t, lean = 0) => { const a = la + p.spin, r = Sim.surfaceAt(world, a) + h; c.save(); c.translate(Math.cos(a) * r, Math.sin(a) * r); c.rotate(a + Math.PI / 2 + lean); c.fillText(t, 0, 0); c.restore(); };
  c.fillStyle = '#cfe8b0'; for (const o of world.props) { c.globalAlpha = Math.min(1, o.grow); at(o.a, 1, o.sprite.replace('tree_', 'T').slice(0, 5), o.lean); } c.fillStyle = '#ffd98a'; c.globalAlpha = 1; for (const o of world.critters) at(o.a, o.alt + 4, o.type.slice(0, 6) + (o.sleep ? ' z' : ''), o.lean);
  for (const o of world.clouds) { const r = p.R + o.alt; c.fillStyle = o.rain > 0.3 ? '#9ab' : '#eee'; c.beginPath(); c.arc(Math.cos(o.a) * r, Math.sin(o.a) * r, 9 * o.size * o.puff, 0, 7); c.fill(); }
  for (const o of world.moons) { c.fillStyle = COL[o.kind]; c.beginPath(); c.arc(Math.cos(o.a) * o.dist, Math.sin(o.a) * o.dist, o.r, 0, 7); c.fill(); }
  for (const o of world.rocks) { c.fillStyle = COL[o.kind]; c.save(); c.translate(o.x, o.y); c.rotate(o.sqA); c.scale(1 + o.squash, 1 - o.squash * 0.7); c.beginPath(); c.arc(0, 0, o.r, 0, 7); c.fill(); c.restore(); c.fillStyle = '#000'; c.fillText(o.laps, o.x, o.y + 2); }
  const h = world.hand; if (h.visible) { c.fillStyle = COL[h.kind]; c.beginPath(); c.arc(h.x + h.pullX, h.y + h.pullY, 11 * h.reload, 0, 7); c.fill(); c.fillStyle = COL[h.next]; c.beginPath(); c.arc(h.x + 30, h.y + 14, 6, 0, 7); c.fill(); c.fillStyle = '#f6e7cb'; if (h.aiming) for (let i = 0; i < h.pathN; i += 2) c.fillRect(h.path[i * 2] - 1, h.path[i * 2 + 1] - 1, 2, 2); }
  c.setTransform(1, 0, 0, 1, 12, 70); c.fillStyle = '#f6e7cb'; c.textAlign = 'left'; c.font = '12px system-ui'; const f = p.face; [`${world.phase} growth ${world.growth.toFixed(2)} wonder ${world.wonder} flicks ${world.flicks}`, `mood ${f.mood} wish ${world.wish?.kind || ''} ${[...world.residents].join(' ')}`].forEach((t, i) => c.fillText(t, 0, i * 15));
}

metaNow = newMeta(); if (save.planets.length && !meta.quilt().length) for (const p of save.planets) meta.addPatch(meta.patchFor(p)); // planets from before the quilt get their patches too

/* ---------- pull everything together ---------- */
const load = async (path) => { try { return await import(path); } catch (e) { console.info('waiting for ' + path + ': ' + (e.message || e)); return null; } };
const WOOL = ['#1c4350', '#573044', '#275847', '#6d3528', '#436275', '#1b2850']; // each sky's wool, before the wool itself is drawn
const breathe = () => new Promise((ok) => { let hit = false; const go = () => { if (!hit) { hit = true; ok(); } }; requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 60); }); // lets the page paint; the timer covers hidden tabs
async function boot() {
  if (q.has('debug')) { const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;pointer-events:none'; canvas.after(c); dbg = c.getContext('2d'); }
  document.documentElement.style.backgroundColor = document.body.style.backgroundColor = WOOL[world.sky] || WOOL[0];
  const soon = [load('./art/atlas.js'), load('./gfx/renderer.js'), load('./audio/audio.js')], uim = await load('./ui/ui.js'); let art = null, drawn = null;
  resize(); view = Sim.viewFor(world.planet.R, W, H, sT, sB); cam.zoom = view.scale * 1.06; cam.extra = 1.06;
  const S = {}, nextAt = () => { const n = renderer?.info().next; return n && n.x ? n : null; };
  if (uim) try { ui = uim.createUI({ root, atlasIcon: null, actions, meta, shell, project: (x, y) => project(x, y, S), nextPos: nextAt, getSeen: () => ({ residents: seen, compounds: mixes, visits: save.seen.visits, goals: save.seen.goals }), getPlanets: () => (thumbs ||= save.planets.map(Sim.thumb)), getBests: () => { const w = home || world, b = save.bests; return { laps: Math.max(b.laps, w.bestLaps), wonder: Math.max(b.wonder, w.wonder), chain: Math.max(b.chain, w.bestChain) }; }, isBack: () => !!(save.planets.length || save.current && save.current.flicks), muted: save.mute }); ui.showTitle(); } catch (e) { console.info('no ui: ' + (e.stack || e)); }
  await breathe(); // wool colour and title are on the glass before anything heavy starts
  const [atlasMod, gfx, snd] = await Promise.all(soon); art = atlasMod;
  if (snd) try { audio = snd.createAudio(); audio.setMuted(save.mute); audio.open(); await breathe(); audio.build(); await breathe(); } catch (e) { console.info('no audio: ' + e); }
  const ppu = clamp(Math.ceil(view.fit * 1.3 * Math.min(devicePixelRatio || 1, 2)), 2, 4);
  if (gfx && !dbg) try { drawn = art ? await art.buildAtlasSoft(ppu, breathe) : null; await breathe(); renderer = gfx.createRenderer(canvas, drawn); renderer.setSky(world.sky); setScale(1); for (let i = 0; i < 120 && !renderer.settled(); i++) await breathe(); renderer.render(world, camera, 0, 0); await breathe(); renderer.rockPictures().then((r) => r && ui?.setRocks(r), () => {}); } catch (e) { console.info('no renderer: ' + (e.stack || e)); if (/WebGL2/.test(e.message)) { const s = document.getElementById('sorry'); s.textContent = 'This browser cannot draw the planet. Try a newer one.'; s.hidden = false; } }
  input = createInput(canvas, { world: () => world, toWorld, scale: () => camera.scale, fit: () => view.fit, screen: (x, y) => project(x, y), next: nextAt, tapUI: (x, y) => !!ui?.tapAt(x, y), begin: () => (ui ? ui.hideTitle() : Sim.start(world)), unlock: () => audio?.unlock(), blocked: () => !!ui?.open || cam.tuckT >= 0,
    mute: () => (ui?.toggleMute ? ui.toggleMute() : actions.mute(!save.mute)), album: () => world._tucking || (ui?.toggleAlbum ? ui.toggleAlbum() : ui?.openAlbum?.({ residents: seen, compounds: mixes })), close: () => ui?.close?.(), swapped: () => ui?.swapUsed?.() });
  addEventListener('pointerdown', () => audio?.unlock(), { capture: true, passive: true });
  stepCamera(1 / 60); Sim.step(world, STEP); Object.assign(window.__pp, { renderer, ui, audio, input }); if (q.has('play')) { Sim.start(world); ui?.hideTitle(); }
  renderer?.render(world, camera, 1 / 60, 0); canvas.classList.add('on'); window.__pp.ready = true; if (!document.hidden && !resting) run(true);
}

/* ---------- for testing from the console ---------- */
window.__pp = {
  world, camera, renderer, ui, audio, bus, Sim, actions, meta, get save() { return save; }, get quality() { return pace.quality; }, ready: false,
  pause(b = true) { run(!b); }, tick(dt = 1 / 60) { stepFinale(dt); stepCamera(dt); input.update(dt); advance(dt); renderer?.render(world, camera, dt, 0); ui?.update(world, dt); },
  fast(s = 5, quiet = true) { world._quiet = quiet; for (let i = 0; i < s * 120; i++) { if (i % 30 === 0) Sim.applyView(world, Sim.viewFor(world.planet.R, W, H, sT, sB)); Sim.step(world, STEP); } world._quiet = false; return world.growth; },
  give(kind = 'star', tier = 1) { return Sim.give(world, kind, tier); },
  /** a believable quick play-through up to this growth */
  grow(to = 1) { Sim.start(world); world._quiet = true; let t = 0; while (world.growth < Math.min(to, 0.999) && world.phase === 'play' && t < 90000) { if (t % 260 === 0) { const a = -Math.PI / 2 + (Math.random() < 0.7 ? 1 : -1) * (0.3 + Math.random() * 0.45), v = Sim.launchSpeed(world, 0.3 + Math.random() * 0.4); world.hand.reload = 1; Sim.applyView(world, Sim.viewFor(world.planet.R, W, H, sT, sB)); Sim.flick(world, Math.cos(a) * v, Math.sin(a) * v); } Sim.step(world, STEP); t++; } for (let i = 0; i < 4000 && world.phase === 'play'; i++) Sim.step(world, STEP); world._quiet = false; if (world.phase === 'finale') bus.emit('fullGrown', {}); if (view) { cam.zoom = Sim.viewFor(world.planet.R, W, H, sT, sB).scale; } return world.growth; },
  setStage(i) { return this.grow([0, 0.16, 0.36, 0.61, 0.86, 1][i]); }, move(type, angle = Math.random() * 6.28) { return Sim.moveIn(world, type, angle); }, load(s) { const w = make({ sky: s.sky, seed: s.seed, save: s }); w.phase = 'play'; w._awake = true; swapWorld(w); cam.enter = 1; ui?.hideTitle(); }, mood(m, s = 3) { Sim.setMood(world, m, s, true); }, sky(i) { swapWorld(make({ sky: i })); Sim.start(world); return i; },
};
boot();
