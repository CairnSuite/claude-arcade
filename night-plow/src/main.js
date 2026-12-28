// The game: loop, states, camera, street tracking, the hill, lost things and the walk to sunrise.
import * as THREE from 'three';
import { createRenderer } from './render.js';
import { Snow, CELL } from './snow.js';
import { Plow } from './plow.js';
import { Fx } from './fx.js';
import { createInput } from './input.js';
import { createBot } from './bot.js';
import { createAudio } from './audio.js';
import { createUI } from './ui.js';
import { buildLevel } from './level.js';
import { NIGHTS, SNOW_DAY, TITLE, makeDaily } from './levels.js';
import { makeFlag, makeVehicle, VEHICLES } from './models.js';
import { playDawn } from './dawn.js';
import { goldOf } from './gold.js';
import { captureBefore } from './before.js';
import { dropTrip, keepTrip, readTrip, squeeze, unsqueeze } from './trip.js';
import { inApp } from './app.js';
import { clamp, damp, ease, lerp, smoothstep } from './util.js';

const START = 120, SUNRISE = 390, NEED = 0.86, YAW = 31 * Math.PI / 180, PITCH = 49 * Math.PI / 180;
const Q = new URLSearchParams(location.search), canvas = document.getElementById('game'), root = document.getElementById('ui');

const game = {
  state: 'boot', level: null, snow: null, plow: null, R: null, fx: null, audio: null,
  t: 0, clock: START, time: 0, flow: 0, awake: 0, percent: 0, hillH: 0, tonnes: 0, items: [], index: 0, mode: 'night', def: null, bot: false, speed: Number(Q.get('speed')) || 1,
};
let R, fx, U, input, bot, flag, dawnShow = null, image = null, lastStart = null, wakes = [], melts = [], ctx = {}, garage = null;
const audio = createAudio(), summit = { x: 0, z: 0, h: 0 }, cam = { x: 0, z: 0, d: 40, yaw: YAW, pitch: PITCH, lift: 0 }, v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const pan = (x) => clamp((x - cam.x) / 16, -1, 1), sound = (name, x, o) => audio.play(name, { pan: x == null ? 0 : pan(x), ...o });

/* ---------- levels ---------- */
function unload() {
  if (!game.level) return;
  R.scene.remove(game.plow.group); if (flag.parent) flag.parent.remove(flag);
  game.level.dispose(); R.clearLevel(); game.level = game.snow = game.plow = null; wakes = []; melts = []; dawnShow = null;
}
const vehicles = new Map();
function vehicle(id) { // built once, kept for the session
  const known = VEHICLES.find((v) => v.id === id) ? id : VEHICLES[0].id;
  const paint = U.save.paint || 'factory', key = `${known} ${paint}`;
  if (!vehicles.has(key)) vehicles.set(key, makeVehicle(known, R, R.makeMaterial({ noCut: true, soft: 0.25, lift: 0.13 }), paint));
  return vehicles.get(key);
}
function mount(id) {
  const old = game.plow, L = game.level; if (old) R.scene.remove(old.group);
  const v = vehicle(id), p = new Plow(v, L, game.snow, { heave: onHeave, bump: onBump, blow: (e) => fx.stream(e) });
  if (old) p.place(old.x, old.z, old.h);
  R.scene.add(v.group); fx.setVehicle(v); game.plow = p; ctx.plow = p; p.summit = L.hill ? { x: L.hill.x, z: L.hill.z, h: 0 } : null; return p;
}
function load(def, index, mode) {
  unload(); game.def = def; game.index = index; game.mode = mode; lastStart = [def, index, mode];
  const L = game.level = buildLevel(def, R); game.h0 = L.h0.slice(); const S = game.snow = new Snow({ size: L.size, solid: L.solid, h: L.h0, road: L.road, section: L.patch, sections: L.patches.length, edge: def.depth > 0.8 ? 1 : 0.6 });
  S.hill = L.hill || null; L.index = index; R.setLevel(L, S, L.groundCanvas); for (const l of L.lamps) l.handle = R.lamps.add(l);
  fx.reset(S); ctx = { fx, audio, snow: S, R, level: L, plow: null }; mount(U.save.vehicle);
  Object.assign(game, { clock: START, time: 0, flow: 0, awake: 0, percent: 0, hillH: 0, tonnes: 0, early: false, late: false, help: 0, leaving: 0, own: 0, hillBest: 0, hillWon: false, bumps: 0, openedAt: 0 }); knock = newsT = coach = 0; keepT = 20; game.tries = 0;
  game.gold = goldOf(def.id) || def.gold || null; game.items = L.items.map((it) => ({ ...it, found: false, pop: 0 })); summit.h = 0; flag.visible = false; if (L.hill) R.scene.add(flag); image = null;
  game.sections = L.sections.map((s) => ({ ...s, awake: false })); game.patches = L.patches.map((q) => ({ ...q, done: false, soft: 0 })); game.patchesDone = game.dumps = 0; idle = 0; R.env.snowfall = L.snowfall; R.env.wind = def.wind ?? 0.45; R.setDawn(def.dawn || 0); R.setMoon(L.view?.moon);
  cam.x = game.plow.x; cam.z = game.plow.z; cam.yaw = YAW; cam.pitch = PITCH; cam.d = playDistance(); cam.lift = 0; R.camera.clearViewOffset(); input.release(); acc = 0;
  R.fade = 0; game.fade = 0; count();
}
function start(def, index, mode) {
  dropTrip(); U.hideAll(); load(def, index, mode); game.state = 'playing'; input.enabled = true; garage = null; sound('engineStart'); U.showSign(game.level);
}
const startNight = (i) => start(NIGHTS[i], i, 'night');

/* ---------- a night kept safe: a reload or a phone call comes back to the same snow ---------- */
let keepT = 20;
function keep() {
  if ((game.state !== 'playing' && game.state !== 'paused' && game.state !== 'dawn') || game.time < 5 || game.bot) return; const p = game.plow, r2 = (v) => Math.round(v * 100) / 100;
  keepTrip({ v: 1, dawn: game.state === 'dawn', tries: game.tries, seed: game.level.def.seed, id: game.def.id, name: game.def.name, index: game.index, mode: game.mode, date: game.mode === 'daily' ? game.def.date : '', vehicle: p.spec.id, x: r2(p.x), z: r2(p.z), h: r2(p.h), clock: r2(game.clock), time: r2(game.time), tonnes: r2(game.tonnes), late: !!game.late, own: game.own,
    bumps: game.bumps, openedAt: r2(game.openedAt), hillBest: r2(game.hillBest), hillWon: game.hillWon, done: game.patches.filter((q) => q.done).map((q) => q.id), items: game.items.map((i) => (i.found ? 1 : 0)), awake: game.awake, total: game.sections.length, snow: squeeze(game.snow.h, game.h0) });
}
const tripDef = (t) => (t.mode === 'snowday' ? SNOW_DAY : t.mode === 'daily' ? (/^\d{4}-\d\d-\d\d$/.test(t.date) ? makeDaily(t.date) : null) : NIGHTS[t.index]?.id === t.id ? NIGHTS[t.index] : null);
function savedTrip() { // anything odd in it and the night simply starts fresh
  const t = readTrip(), ok = t && ['x', 'z', 'h', 'clock', 'time', 'tonnes', 'own', 'bumps', 'openedAt', 'hillBest', 'awake', 'total'].every((k) => Number.isFinite(t[k])) && Array.isArray(t.done) && Array.isArray(t.items) && typeof t.name === 'string';
  if (ok && tripDef(t)) return t; if (t) dropTrip(); return null;
}
function goOn() {
  const t = savedTrip(); if (!t) { title(); return; }
  U.hideAll(); load(tripDef(t), t.index, t.mode); const S = game.snow, p = game.plow, L = game.level;
  if (t.seed != null && t.seed !== L.def.seed) { dropTrip(); start(tripDef(t), t.index, t.mode); return; } // that date's town has been laid out again since
  try { unsqueeze(t.snow, S.h, S.broken, S.skin); } catch (e) { dropTrip(); start(tripDef(t), t.index, t.mode); return; }
  if (t.vehicle && p.spec.id !== t.vehicle && VEHICLES.some((v) => v.id === t.vehicle)) mount(t.vehicle);
  if (S.idx(t.x, t.z) >= 0) game.plow.place(t.x, t.z, t.h);
  for (const id of t.done) { const q = game.patches.find((k) => k.id === id); if (!q) continue; q.done = true; S.done[id] = 1; game.patchesDone++; q.lights.forEach((it) => L.field.rouse(it, 0.1)); }
  for (const s of game.sections) if (s.patches.every((i) => game.patches[i].done)) { s.awake = true; game.awake++; wakes.push({ s, t: 0.3 + game.awake * 0.15 }); }
  for (let i = 0; i < S.dirty.length; i++) S.dirty[i] = 1; S.dirtyCount = 1; game.items.forEach((it, i) => { if (t.items[i]) { it.found = true; it.pop = 9; it.mesh.visible = false; } });
  Object.assign(game, { clock: t.clock, time: t.time, tonnes: t.tonnes, late: t.late, own: t.own, bumps: t.bumps, openedAt: t.openedAt, hillBest: t.hillBest, hillWon: t.hillWon }); L.time = t.mode === 'snowday' ? 0 : t.time;
  cam.x = game.plow.x; cam.z = game.plow.z; count(); garage = null;
  if (t.dawn) { morning(t); return; }
  game.state = 'playing'; input.enabled = true; sound('engineStart'); U.showSign(L);
}
/** The night was already over when the game closed: the homes light up unseen, the sun is already up, and the postcard is still to be taken. */
function morning(t) {
  game.state = 'paused'; game.tries = (t.tries | 0) + 1; if (t.mode !== 'snowday') R.setDawn(0.5 * clamp((t.clock - START) / (SUNRISE - START)) ** 1.7);
  for (let i = 0; i < 60; i++) tick(1 / 30);
  camera(1 / 60); U.uncover(); sunUp(); dawnShow.skip();
}
async function title(show = true) {
  await TITLE.ready?.();
  if (game.state !== 'title') load(TITLE, -1, 'title');
  if (garage) game.plow.place(TITLE.spawn.x, TITLE.spawn.z, TITLE.spawn.h);
  game.state = 'title'; input.enabled = true; garage = null; R.camera.clearViewOffset(); if (show) U.showTitle(U.save, NIGHTS, savedTrip());
}

/* ---------- streets and homes ----------
   A street is cut into stretches. Finish one and its lamp flicks on; finish all of a home's and the home wakes. */
let idle = 0; // seconds since the last fresh street
function count() {
  let left = 0, all = 0; const S = game.snow;
  for (const q of game.patches) { const n = S.total[q.id]; all += n; if (!q.done) left += S.left[q.id]; }
  game.percent = all ? 1 - left / all : 1;
}
function streets(dt) {
  const S = game.snow, was = game.percent, easy = game.def.easy || 0;
  if (game.time > 4) for (const q of game.patches) { // nothing opens before the first real shove
    if (q.done) continue; const c = S.total[q.id] ? S.cleared(q.id) : 1; if (game.plow.speedN > 0.1 && c > (q.first ? 0.3 : q.wide ? 0.5 : 0.6)) q.soft += dt; // mostly open: the town forgives a little more each second, so nobody hunts for crumbs
    const need = NEED - easy - (q.first ? 0.36 : 0); if (c >= need - Math.min((q.wide ? 0.24 : 0.13) + easy, q.soft * (q.wide ? 0.02 : 0.013)) - Math.max(0, q.soft - 25) * 0.004) open(q); // squares and ponds have no kerb to push against, so they forgive most
  }
  count(); idle = game.percent > was + 1e-5 ? 0 : idle + dt;
}
/** A stretch is open: its crumbs melt in a glittering sweep, its lamp flicks on, and maybe that was the home's last one. */
function open(q) {
  q.done = true; game.snow.done[q.id] = 1; game.patchesDone++; const p = game.plow, list = game.snow.leftovers(q.id, p.x, p.z), s = game.sections[q.home], last = s.patches.every((i) => game.patches[i].done);
  melts.push({ list, at: 0, t: 0, from: list.length ? Math.sqrt(list[0][0]) : 0, again: [] }); sound('melt', q.cx, { gain: last ? 1 : 0.6 });
  q.lights.forEach((it, i) => { game.level.field.rouse(it, 0.3 + i * 0.16); }); if (q.lights.length && !last) R.warmRing(q.lights[0].x, q.lights[0].z, 0.35), sound('wakeClick', q.lights[0].x, { gain: 0.55 });
  if (last && !s.awake) { s.awake = true; game.awake++; if (!game.late) { game.own++; if (game.own === game.sections.length) { game.openedAt = game.time; newsT = 1.3; } } keepT = Math.min(keepT, 1); wakes.push({ s, t: 0.55 }); } else if (!last && s.house.blink) s.house.blink(ctx);
}
function wake(s) { for (const i of s.patches) if (!game.patches[i].done) open(game.patches[i]); }
function runMelts(dt) {
  const S = game.snow, p = game.plow, N = S.N;
  for (const m of melts) {
    m.t += dt; const r = m.from + m.t * 26, r2 = r * r;
    while (m.at < m.list.length && m.list[m.at][0] < r2) {
      const a = m.list[m.at++][1], x = (a % N + 0.5) * CELL - S.half, z = (((a / N) | 0) + 0.5) * CELL - S.half;
      if (!m.all && S.broken[a] > 0.5 && S.h[a] > 0.2 && Math.hypot(x - p.blade.x, z - p.blade.z) < 2.6) { m.again.push([0, a]); continue; } // leave the plow its load
      if (fx.rnd() < 0.10) fx.glint(x, S.h[a] + 0.1, z, 0.35 + fx.rnd() * 0.65, 0.25 + fx.rnd() * 0.3); if (fx.rnd() < 0.04) fx.powder(x, 0.2, z, 0, 0.9, 0, 0.35, 0.8);
      S.meltCell(a, 1);
    }
  }
  for (const m of melts) if (m.at >= m.list.length && m.again.length && !m.second) { m.wait = (m.wait || 0) + dt; if (m.wait > 1.4) Object.assign(m, { list: m.again, again: [], at: 0, t: 0, from: 0, second: true }); }
  melts = melts.filter((m) => m.at < m.list.length || (m.again.length && !m.second));
  for (const w of wakes) if ((w.t -= dt) <= 0 && !w.done) { w.done = true; const h = w.s.house; if (h && !h.awake) h.wake(ctx) }
  wakes = wakes.filter((w) => !w.done);
}
/** Dawn came first: the neighbours open what is left, street by street. */
function neighbours(dt) {
  game.help = (game.help || 0) - dt; if (game.help > 0) return;
  const s = game.sections.find((q) => !q.awake); if (s) { wake(s); game.help = 0.5; } else if (!melts.length && !wakes.length && (game.leaving -= dt) <= -0.9) sunUp();
}

/* ---------- plow events ---------- */
function onHeave(e) {
  if (e.vol > 0.06) { fx.clods(e); fx.shake(0.10 + e.n * 0.34); sound('heave', e.x, { power: clamp(e.n) }); if (input.touch) buzz(8 + e.n * 14); } else { fx.poof(e.x, 0.3, e.z, 0.3); sound('heave', e.x, { power: 0.08, gain: 0.5 }); }
}
const buzz = (ms) => { if (U.save.opts.buzz && (inApp() || navigator.userActivation?.hasBeenActive)) navigator.vibrate?.(ms); };
let landAcc = 0, landX = 0, tagT = 0;
function onLand(c) { landAcc += c.vol * (0.4 + c.power); landX = c.x; fx.shake(Math.min(0.22, c.vol * c.power * 0.9)); const H = game.level.hill; if (H && Math.hypot(c.x - H.x, c.z - H.z) < H.r + 0.5) { if (tagT < 2 && c.power > 0.3) game.dumps++; tagT = 3; } }
let knock = 0, newsT = 0;
/** All streets open: say so once, with whatever is still worth playing for tonight. */
function allOpen(dt) {
  if (newsT <= 0 || (newsT -= dt) > 0) return; const G = game.gold, H = game.level.hill, fast = G && game.openedAt <= G.time, best = Math.max(game.hillBest, game.hillH);
  U.toast(fast ? 'Gold time' : 'Streets all open', fast ? 'star' : 'road', H && !game.hillWon ? `Now the sled hill, ${H.target.toFixed(1)} m` : H && G && best < G.hill - 0.05 ? `Gold hill is ${G.hill.toFixed(1)} m` : '', 3600); if (fast) sound('itemFound');
}
function onBump(col, power, x, z) {
  if (power > 0.4 && game.state === 'playing' && game.time - knock > 1) { knock = game.time; game.bumps++; }
  game.flow *= 0.35; sound('bump', x, { power }); fx.poof(x, 0.5, z, 0.3 + power * 0.5); fx.shake(0.08 + power * 0.18); buzz(10);
  if (col) { const o = col.obj; if (o && o.bump) o.bump(power, ctx); }
  let near = null, low = 15 * 15; for (const h of game.level.houses) { const d = (h.x - x) ** 2 + (h.z - z) ** 2; if (!h.awake && d < low) { low = d; near = h; } } if (near && near.blink) near.blink(ctx);
}

/* ---------- lost things and the hill ---------- */
function lostThings(dt) {
  const p = game.plow, S = game.snow;
  for (const it of game.items) {
    if (it.found) { // hop out, turn once, shrink away
      if (it.pop < 1.5) { it.pop += dt; const k = it.pop; it.mesh.position.y = it.y0 + ease(clamp(k / 0.5)) * 1.9; it.mesh.rotation.y += dt * (3 + k * 5); it.mesh.scale.setScalar(it.s0 * (1 + 0.5 * smoothstep(0, 0.3, k)) * (1 - smoothstep(1.05, 1.5, k)) + 1e-4); if (fx.rnd() < dt * 14) fx.glint(it.x + (fx.rnd() - 0.5), it.mesh.position.y + fx.rnd() * 0.6, it.z + (fx.rnd() - 0.5), 1); if (k >= 1.5) it.mesh.visible = false; }
      continue;
    }
    const d = Math.hypot(it.x - p.x, it.z - p.z), h = S.heightAt(it.x, it.z);
    if ((h < 0.13 && d < 6) || Math.hypot(it.x - p.blade.x, it.z - p.blade.z) < 1.3) { it.found = true; it.y0 = it.mesh.position.y; it.s0 = it.mesh.scale.x; it.mesh.visible = true; sound('itemFound', it.x); for (let i = 0; i < 9; i++) fx.glint(it.x + (fx.rnd() - 0.5) * 1.4, 0.5 + fx.rnd(), it.z + (fx.rnd() - 0.5) * 1.4, fx.rnd()); }
    else { it.tick = (it.tick ?? fx.rnd() * 2) - dt; if (it.tick < 0) { const near = clamp(1.4 - d / 24); it.tick = lerp(1.9, 0.55, near) * (0.7 + fx.rnd() * 0.6); fx.glint(it.x + (fx.rnd() - 0.5) * 0.6, h + 0.12 + fx.rnd() * 0.3, it.z + (fx.rnd() - 0.5) * 0.6, 0.8, 0.7 + 0.35 * near); // quicker and brighter as the plow comes near
      if (d < 13) sound('itemGlint', it.x, { gain: 1 - d / 13 }); } }
  }
}
let slow = 0;
function hill(dt) {
  const H = game.level.hill; if (!H) return;
  if ((slow -= dt) < 0) { slow = 0.2; game.snow.summit(H.x, H.z, H.r, summit); }
  const p = game.plow, h = summit.h > 0.62 ? summit.h : 0; game.hillH = Math.max(0, damp(game.hillH, h, 6, dt)); if (!h && game.hillH < 0.05) game.hillH = 0;
  p.summit.h = summit.h > 0.7 ? summit.h : 0; const k = p.summit.h ? 1 : 0; p.summit.x = lerp(H.x, summit.x, k * 0.6); p.summit.z = lerp(H.z, summit.z, k * 0.6);
  if (!flag.visible && game.state !== 'dawn' && game.state !== 'result') { flag.visible = true; flag.position.set(H.x, Math.max(0.2, summit.h) - 0.32, H.z); } // it stands in the lot from the start: that is where the snow goes
  if (game.state === 'playing' && game.hillH > game.hillBest) { // the tallest it ever stood is what counts
    game.hillBest = game.hillH; if (!game.hillWon && game.hillBest >= H.target - 0.05) { game.hillWon = true; tagT = 5; sound('flagUp', H.x); buzz(24); R.warmRing(summit.x, summit.z, 0.8); for (let i = 0; i < 24; i++) fx.glint(summit.x + (fx.rnd() - 0.5) * 3, summit.h + fx.rnd() * 1.6, summit.z + (fx.rnd() - 0.5) * 3, fx.rnd()); U.toast('Hill goal reached', 'hill'); }
  }
  if (flag.visible) { flag.position.set(damp(flag.position.x, h ? summit.x : H.x, 5, dt), damp(flag.position.y, Math.max(0.2, summit.h) - 0.32, 7, dt), damp(flag.position.z, h ? summit.z : H.z, 5, dt)); flag.update(game.t, R.env.wind); }
}

/* ---------- pointer to the closest leftover street ---------- */
let pointAt = null, pointTick = 0, pulseT = 0, coach = 0;
const toScreen = (x, y, z) => { v1.set(x, y, z).project(R.camera); return [(v1.x * 0.5 + 0.5) * innerWidth, (0.5 - v1.y * 0.5) * innerHeight]; };
/** Shows a place: a sign bobbing over it when it is in view, an arrow at the edge of the glass when it is not. */
function show(x, z, up, o) {
  const w = innerWidth, h = innerHeight, [sx, sy] = toScreen(x, up, z);
  if (sx > 26 && sx < w - 26 && sy > 150 && sy < h - 40) { U.pointer(null); U.spot(sx, sy, o); return; }
  U.spot(null); const cx = w / 2, cy = h / 2, dx = sx - cx, dy = sy - cy, k = Math.min((cx - 38) / Math.abs(dx || 1), (cy - (dy < 0 ? 108 : 60)) / Math.abs(dy || 1)); U.pointer(Math.atan2(dy, dx), cx + dx * k, cy + dy * k, o);
}
function pointer(dt) {
  const S = game.snow, H = game.level.hill, p = game.plow; let left = 0; for (const q of game.patches) if (!q.done) left++;
  if (game.state !== 'playing') { U.pointer(null); U.spot(null); return; }
  // once, on the first nights: what the flag is for
  if (H && !game.hillWon && !game.late && coach === 0 && (U.save.seenHints.hill || 0) < 2 && game.awake >= 1 && left) { coach = 9; U.save.seenHints.hill = (U.save.seenHints.hill || 0) + 1; U.toast('Pile snow at the flag', 'hill', 'Kids sled on it at sunrise', 6500); }
  if (coach > 0) { coach -= dt; if (coach <= 0 || game.hillH > 0.9) coach = -1; else { show(H.x, H.z, 2.6, { kind: 'hill' }); return; } }
  if (!left) { // every street is open: the hill is what is left to play with
    U.spot(null); if (!H || game.hillWon || Math.hypot(H.x - p.x, H.z - p.z) < H.r + 6) U.pointer(null); else show(H.x, H.z, 2.6, { kind: 'hill' }); return;
  }
  if (left > 3 && game.percent < 0.7 && idle < 6) { U.pointer(null); U.spot(null); return; }
  if ((pointTick -= dt) < 0) {
    pointTick = 0.4; let low = 1e9, best = null; const T = S.T, n = S.sections; // the fullest nearby tile, and it keeps its choice so the sign does not hop about
    for (let t = 0; t < T * T; t++) { let c = 0; for (let s = 0; s < n; s++) if (!game.patches[s].done) c += S.tileLeft[t * n + s]; if (c < 5) continue; const x = ((t % T) + 0.5) * 3.2 - S.half, z = (((t / T) | 0) + 0.5) * 3.2 - S.half, d = Math.hypot(x - p.x, z - p.z) - Math.min(c, 120) * 0.03 - (pointAt && pointAt[2] === t ? 4 : 0); if (d < low) { low = d; best = [x, z, t]; } }
    pointAt = best;
  }
  if (!pointAt) { U.pointer(null); U.spot(null); return; }
  if ((left <= 2 || idle > 5) && (pulseT -= dt) < 0) { pulseT = 1.7; R.warmRing(pointAt[0], pointAt[1], 0.3); }
  show(pointAt[0], pointAt[1], 0.8, { kind: 'street', left, near: Math.hypot(pointAt[0] - p.x, pointAt[1] - p.z) < 3.4 });
}

/** The height rides on the summit flag: shown near the hill, and for a few seconds after a load lands there. */
function hillTag(dt) {
  const H = game.level.hill, p = game.plow; tagT -= dt; if (!H || game.state !== 'playing' || !flag.visible || (tagT <= 0 && Math.hypot(H.x - p.x, H.z - p.z) > H.r + 9)) { U.hillTag(null); return; }
  v1.set(flag.position.x, flag.position.y + 2.2, flag.position.z).project(R.camera); const x = (v1.x * 0.5 + 0.5) * innerWidth, y = (0.5 - v1.y * 0.5) * innerHeight; if (x < 10 || x > innerWidth - 10 || y < 90 || y > innerHeight - 20) U.hillTag(null); else U.hillTag(x, y, game.hillH, H.target, game.hillBest, game.gold?.hill);
}

/* ---------- sunrise ---------- */
function letSunUp() { if (game.state === 'playing') { game.early = true; sound('letSunUp'); sunUp(); } }
function sunUp() {
  game.state = 'dawn'; keep(); flag.visible = !!game.level.hill && summit.h > 0.9; sweep(); input.release(); input.enabled = false; U.hideAll(); U.pointer(null); U.spot(null); U.hillTag(null); image = null; game.asked = false; dawnShow = playDawn(game);
}
/** Last pass before anyone steps outside: whatever fell back on an open street melts away, so "all open" is true. */
function sweep() {
  const S = game.snow, N = S.N, p = game.plow, list = []; for (let a = 0; a < N * N; a++) if (S.road[a] && S.h[a] > 0.02 && game.patches[S.section[a]]?.done) list.push([((a % N + 0.5) * CELL - S.half - p.x) ** 2 + (((a / N | 0) + 0.5) * CELL - S.half - p.z) ** 2, a]);
  if (list.length) { list.sort((q, w) => q[0] - w[0]); melts.push({ list, at: 0, t: 0, from: 0, again: [], all: true }); }
}
/** Press or timeout: grab the frame, then hand it to the result screen. The town keeps living behind it. */
function takePostcard() {
  if (game.state !== 'dawn' || image) return;
  dawnShow.take(); dawnShow.frame(PHOTO[0] / PHOTO[1]); fx.flakes.visible = R.env.snowfall > 0.005; image = R.capture(...PHOTO); game.keepsake = R.capture(720, 480, 0.8); game.thumb = game.mode === 'daily' ? R.capture(132, 88, 0.72) : ''; dawnShow.frame(); game.before = captureBefore(game, dawnShow, ...PHOTO); finish();
}
function finish() {
  const L = game.level, D = game.def, all = game.sections.length;
  const own = game.late ? game.own : game.awake, hill = Math.max(game.hillBest, game.hillH), G = game.gold || {};
  const r = { level: L, id: D.id, day: game.mode === 'daily' ? D.date : '', thumb: game.thumb, keepsake: game.keepsake, index: game.index, name: D.name, image, hillH: hill, hillTarget: L.hill ? L.hill.target : 0, awake: own, total: all, helped: all > own ? all - own : 0, time: game.openedAt, bumps: game.bumps, tonnes: game.tonnes, goals: G,
    gold: { time: !!G.time && game.openedAt > 0 && game.openedAt <= G.time, hill: !!G.hill && hill >= G.hill - 0.05, clean: G.clean != null && own === all && game.bumps <= G.clean },
    stamps: { streets: !game.late && own === all, hill: !!L.hill && hill >= L.hill.target - 0.05, items: game.items.length > 0 && game.items.every((i) => i.found) } };
  dropTrip();
  r.before = game.before || null; game.before = null; game.state = 'result'; game.result = r; U.showResult(r);
}

/* ---------- one step of the world ---------- */
let owl = 9;
const patchOpen = (i) => i === 255 || game.patches[i].done;
function tick(dt) {
  const L = game.level, p = game.plow, S = game.snow, playing = game.state === 'playing', live = playing || game.state === 'title'; game.t += dt;
  const cmd = live ? (game.bot ? bot.update(dt, { level: L, plow: p, snow: S, open: patchOpen, done: game.awake === game.sections.length, items: game.items, hillH: game.hillH }) : input.cmd) : IDLE;
  p.flow = game.flow; p.update(dt, cmd); fx.work(p, dt);
  const fresh = p.fresh / dt; game.tonnes += p.fresh * 0.25; // light powder, about 250 kg per cubic metre
  const bend = Math.abs(p.w), curve = smoothstep(0.25, 0.7, bend) * (1 - smoothstep(1.5, 2.2, bend)) * smoothstep(0.35, 0.6, p.speedN); // a clean, held curve builds flow twice as fast as a straight
  game.flow = clamp(game.flow + dt * (fresh > 0.8 && p.speedN > 0.3 ? 0.12 + 0.14 * curve : p.carve > 0.1 ? 0 : -0.16));
  if (L.snowfall > 0.6 && playing) S.snowfall((L.snowfall - 0.6) * 0.0016, dt, 0.3);
  L.update(dt, game.t, ctx); fx.update(dt); runMelts(dt); hill(dt); if (playing) lostThings(dt), allOpen(dt);
  if (landAcc > 0.05) { sound('land', landX, { power: clamp(landAcc) }); landAcc = 0; } else landAcc = 0;
  if (playing) {
    game.time += dt; streets(dt); if ((keepT -= dt) < 0) { keepT = 20; keep(); }
    if (game.mode !== 'snowday') {
      game.clock = Math.min(SUNRISE, game.clock + dt * (SUNRISE - START) / L.nightLength); const k = (game.clock - START) / (SUNRISE - START); R.setDawn(0.5 * k ** 1.7);
      if (game.clock >= SUNRISE) { if (game.awake < game.sections.length) game.late = true; neighbours(dt); }
    }
    if ((owl -= dt) < 0) { owl = 16 + fx.rnd() * 22; const n = R.env.dawn < 0.25 ? ['owl', 'dogFar', 'owl', 'bellFar'] : ['dogFar', 'bellFar']; audio.play(n[(fx.rnd() * n.length) | 0], { pan: fx.rnd() * 2 - 1, gain: 0.7 }); }
  } 
}
const PHOTO = [960, 640], IDLE = { active: false, x: 0, z: 0, mag: 0 };

/* ---------- camera ---------- */
const playDistance = () => { const a = innerWidth / innerHeight; return Math.max(43, 20.5 / (2 * Math.tan(14 * Math.PI / 180) * a)); };
function camera(dt) {
  const p = game.plow, C = R.camera, L = game.level; if (dawnShow) return; // the sunrise scene flies its own camera
  if (garage) { showroom(dt); return; }
  if (game.state === 'title' && L.view) { const V = L.view, T = 2 * Math.tan(14 * Math.PI / 180), a = innerWidth / innerHeight; cam.x = V.x; cam.z = V.z; cam.yaw = V.yaw ?? YAW; cam.pitch = V.pitch ?? 1; cam.d = Math.max((V.w || 19) / (T * a), (V.h || 19) * Math.sin(cam.pitch) / T); const G = U.gap();
    if (G && V.word) { // a phone held sideways: the word sits in the room the signs leave, whole
      const W = V.word, w = innerWidth, h = innerHeight, per = Math.min(h / (T * cam.d), G.w / W.w, G.h / W.h), half = W.w * per / 2; cam.d = h / (T * per);
      place(C, W.x, 0, W.z, cam.d, cam.yaw, cam.pitch, fx.shakeAmt); C.setViewOffset(w, h, w / 2 - clamp(w / 2, G.x + half, G.x + G.w - half), h / 2 - (G.y + G.h / 2), w, h); return;
    }
    if (C.view?.enabled) C.clearViewOffset(); place(C, V.x, 0, V.z, cam.d, cam.yaw, cam.pitch, fx.shakeAmt); return; }
  const tall = innerHeight > innerWidth, far = playDistance();
  let d = (window.__np.zoom || 1) * far * (1 + 0.05 * p.speedN + 0.09 * game.flow), tx = p.x + p.vx * 0.62, tz = p.z + p.vz * 0.62;
  if (tall) { tx -= Math.sin(YAW) * 1.6; tz -= Math.cos(YAW) * 1.6; } // thumb room: the plow sits a little low
  const lim = L.size / 2 - 7; tx = clamp(tx, -lim, lim); tz = clamp(tz, -lim, lim);
  cam.x = damp(cam.x, tx, 2.6, dt); cam.z = damp(cam.z, tz, 2.6, dt); cam.d = damp(cam.d, d, 1.4, dt); cam.yaw = damp(cam.yaw, YAW, 3, dt); cam.pitch = damp(cam.pitch, PITCH, 3, dt);
  place(C, cam.x, 0.5, cam.z, cam.d, cam.yaw, cam.pitch, fx.shakeAmt);
}
function place(C, x, y, z, d, yaw, pitch, shake = 0) {
  const s = U.save.opts.calm ? 0 : shake * shake * 0.9, t = game.t * 34, c = Math.cos(pitch) * d;
  C.position.set(x + Math.sin(yaw) * c + Math.sin(t) * s, y + Math.sin(pitch) * d + Math.sin(t * 1.31 + 1) * s, z + Math.cos(yaw) * c + Math.sin(t * 0.87 + 2) * s); C.lookAt(x + Math.sin(t * 1.1) * s * 0.6, y, z + Math.cos(t * 0.9) * s * 0.6);
}
function showroom(dt) { // garage: the chosen plow turns slowly inside the bay the UI leaves open
  const p = game.plow, b = garage.rect, w = innerWidth, h = innerHeight, size = p.spec.len + 2.2; garage.a += dt * 0.35;
  const d = size / (2 * Math.tan(14 * Math.PI / 180)) * Math.max(h / (b.h * 0.92), (size + 0.6) / size * h / (b.w * 0.92));
  cam.d = damp(cam.d, d, 6, dt); place(R.camera, p.x + Math.sin(p.h) * 0.4, 0.7, p.z - Math.cos(p.h) * 0.4, cam.d, p.h + Math.PI + 0.55 + Math.sin(garage.a) * 0.35, 0.46);
  R.camera.setViewOffset(w, h, w / 2 - (b.x + b.w / 2), h / 2 - (b.y + b.h / 2), w, h); cam.x = p.x; cam.z = p.z;
}

/** Garage stand: the most open patch of the title field, swept into a neat round pad. */
function stand() {
  const L = game.level, S = game.snow, p = game.plow; let best = -1, bx = 0, bz = 0; const lim = (L.bounds ? L.bounds.half : L.size / 2) - 5;
  for (let z = -lim; z <= lim; z += 1.5) for (let x = -lim; x <= lim; x += 1.5) {
    let d = 7; for (const c of L.colliders) d = Math.min(d, Math.hypot(c.x - x, c.z - z) - (c.r || Math.hypot(c.hw, c.hd)));
    for (let a = 0; a < 12 && d > best; a++) for (let r = 1; r < 7; r += 1.5) { const i = S.idx(x + Math.sin(a * 0.52) * r, z + Math.cos(a * 0.52) * r); if (i < 0 || L.surface[i] === 1) d = Math.min(d, r); }
    if (d > best) { best = d; bx = x; bz = z; }
  }
  for (let j = 0; j < S.N; j++) for (let i = 0; i < S.N; i++) { const x = (i + 0.5) * CELL - S.half, z = (j + 0.5) * CELL - S.half, d = Math.hypot(x - bx, z - bz); if (d < 5) { const a = j * S.N + i; S.h[a] *= 0.06 + 0.94 * smoothstep(2.9, 4.8, d); S.touch(a, 1); } }
  // face the plow so the camera has the longest clear view: nothing tall between them, and never out in the forest
  let far = -1, look = 0;
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a); let d = 24; const half = lim + 3;
    for (let r = 3; r < d; r += 1) { const x = bx + sx * r, z = bz + sz * r; if (Math.abs(x) > half || Math.abs(z) > half) { d = r; break; } for (const c of L.colliders) if (Math.hypot(c.x - x, c.z - z) < (c.r || Math.hypot(c.hw, c.hd)) + 2 + r * 0.12) { d = r; break; } }
    if (d > far) { far = d; look = a; }
  }
  p.place(bx, bz, look - Math.PI - 0.55);
}

/* ---------- lights that ride on the plow ---------- */
function lights() {
  const p = game.plow, u = R.uniforms, m = p.group.matrixWorld; p.group.updateMatrixWorld(true);
  const night = 1 - smoothstep(0.45, 0.75, R.env.dawn), s = Math.sin(p.h), c = Math.cos(p.h);
  p.v.headlights.forEach((l, i) => { if (i < 2) u.uHeadP.value[i].copy(l).applyMatrix4(m); }); if (p.v.headlights.length < 2) u.uHeadP.value[1].copy(u.uHeadP.value[0]);
  u.uHeadD.value.set(s, -0.15, -c).normalize(); u.uHeadC.value.set(1, 0.84, 0.60).multiplyScalar(2.0 * night);
  v2.copy(p.v.beacon).applyMatrix4(m); u.uBeacon.value.set(v2.x, v2.y, v2.z, 1.1 * night); u.uBeaconD.value.set(Math.sin(p.beaconA), -Math.cos(p.beaconA));
  u.uPlow.value.set(p.x, 0.9, p.z); u.uCut.value = game.state === 'dawn' || garage ? 0 : 1; fx.shafts(p, night, R.env.snowfall);
}

/* ---------- loop ---------- */
let last = 0, acc = 0, simMs = 0, frames = 0;
let rest = 0;
function frame(now) {
  requestAnimationFrame(frame); const lazy = game.state === 'paused' ? 6 : (game.state === 'title' && !garage && !input.cmd.active && now - woke > 20000) || game.state === 'result' && now - woke > 20000 ? 2 : 1; if (++rest % lazy) return; // easy on the battery while nobody is driving
  const real = Math.min(0.1, (now - last) / 1000 || 0.016); last = now; const dt = Math.min(1 / 30, real); if (!game.level) return;
  const run = game.state !== 'paused', t0 = performance.now(); input.yaw = cam.yaw; input.update(dt);
  if (run) for (let i = 0; i < game.speed; i++) { if (!game.level) break; tick(dt); if (i < game.speed - 1) game.snow.eachDirty(NOOP); }
  simMs += (performance.now() - t0 - simMs) * 0.05; frames++;
  if (dawnShow) dawnShow.update(dt);
  camera(run ? dt : 0); lights();
  game.fade = Math.min(1, game.fade + real * 1.9); R.fade = ease(game.fade);
  R.render(real);
  v1.set(game.plow.x, 0.6, game.plow.z).project(R.camera); input.plowScreen.x = (v1.x * 0.5 + 0.5) * innerWidth; input.plowScreen.y = (0.5 - v1.y * 0.5) * innerHeight;
  hud(); sing(dt); if (run) { pointer(dt); hillTag(dt); }
  if (game.state === 'dawn') { if (dawnShow.ready && !game.asked) { game.asked = true; U.showDawn({ name: game.def.name }); } if (dawnShow.capture && !image) takePostcard(); }
}
const NOOP = () => {};
let woke = 0; for (const e of ['pointerdown', 'keydown', 'pointermove']) addEventListener(e, () => { woke = performance.now(); }, { capture: true, passive: true });
const H = {};
function hud() {
  if (game.state !== 'playing') return; const p = game.plow, L = game.level;
  H.clockMinutes = game.mode === 'snowday' ? null : game.clock; H.dawn = R.env.dawn; H.awake = game.awake; H.total = game.sections.length; H.percent = game.percent; H.hillH = game.hillH; H.hillTarget = L.hill ? L.hill.target : 0; H.hillWon = game.hillWon;
  H.items = game.items; H.itemsTotal = game.items.length; H.load = clamp(p.loadN); H.canHeave = p.canHeave; H.allAwake = game.awake === game.sections.length && !melts.length; H.touch = input.touch; U.hud(H);
}
const A = {};
function sing(dt) {
  const p = game.plow, on = game.state === 'playing' || game.state === 'title'; A.speed = on ? p.speedN : 0; A.throttle = on ? p.throttle : 0; A.load = clamp(p.loadN); A.snowFlow = on ? clamp(p.carve * 1.2) : 0;
  A.scrape = on && p.lift < 0.3 ? p.speedN * (1 - 0.6 * clamp(p.carve)) : 0; A.surface = p.surface; A.reversing = p.speed < -0.4; A.flow = game.flow; A.wind = R.env.wind * (0.6 + 0.4 * R.env.snowfall); A.dawn = R.env.dawn; A.windowsAwake = game.sections.length ? game.awake / game.sections.length : 0;
  if (game.state !== 'paused') audio.update(dt, A);
}

/* ---------- menus ---------- */
function pause() { if (game.state === 'playing') { keep(); game.state = 'paused'; input.release(); input.enabled = false; U.showPause(); } }
function resume() { if (game.state === 'paused') { game.state = 'playing'; input.enabled = true; last = performance.now(); } }
const handlers = {
  sound: (name, o) => audio.play(name, o), onStart: startNight, onDaily: (date) => start(makeDaily(typeof date === 'string' ? date : dateString()), -1, 'daily'), onSnowDay: () => start(SNOW_DAY, -1, 'snowday'),
  onPause: pause, onResume: resume, onGoOn: goOn, onRestart: () => { const [d, i, m] = lastStart; start(d, i, m); }, onHome: () => title(), onNext: () => startNight(Math.min(NIGHTS.length - 1, game.index + 1)),
  onNights: async () => { await title(false); U.showNights(U.save, NIGHTS); }, onGarage: async () => { await title(false); U.showGarage(U.save, VEHICLES); },
  onAlbum: async () => { await title(false); U.showAlbum(U.save); },
  onGaragePreview: (id, rect) => { if (!garage) { garage = { a: 0, rect }; input.enabled = false; input.release(); stand(); cam.d = 26; } garage.rect = rect; if (game.plow.spec.id !== id) mount(id); },
  onVehicle: (id) => { if (game.plow) mount(id); }, onPaint: (id) => { if (game.plow) mount(game.plow.spec.id); }, onMute: (m) => { audio.muted = m; }, onLetSunUp: letSunUp, onTakePostcard: takePostcard, onGesture: () => audio.unlock(), onHeave: heave,
};
const dateString = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function heave() { if (game.state === 'playing' || game.state === 'title') game.plow.heave(); }

async function boot() {
  U = createUI(root, handlers);
  try { R = game.R = createRenderer(canvas); } catch (e) { console.error(e); U.fail(); return; }
  game.audio = audio; audio.muted = Q.get('mute') === '1' || U.save.muted; fx = game.fx = new Fx(R); fx.onLand = onLand; flag = makeFlag(R); bot = createBot(); game.bot = Q.get('bot') === '1';
  input = createInput(canvas, { heave: () => { if (game.state === 'dawn') return; heave(); }, wake: () => { audio.unlock(); if (game.state === 'dawn' && dawnShow && !dawnShow.ready && dawnShow.t > 1) dawnShow.skip(); }, pause: () => (game.state === 'paused' ? null : pause()), mute: () => U.toggleMute() });
  addEventListener('pointerdown', () => audio.unlock(), { capture: true }); addEventListener('keydown', () => audio.unlock(), { capture: true });
  addEventListener('resize', () => R.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game.state === 'dawn') keep(); pause(); } }); addEventListener('pagehide', keep);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); game.state = 'paused'; input.release(); input.enabled = false; U.fail('Reload to keep going'); });
  const n = Number(Q.get('night')); if (n >= 1 && n <= NIGHTS.length) startNight(n - 1); else if (Q.get('night') === 'daily') handlers.onDaily(); else if (Q.get('night') === 'trip') goOn(); else if (Q.get('night') === 'snowday') handlers.onSnowDay();
  else { const t = savedTrip(); if (t?.dawn && (t.tries | 0) < 2) goOn(); else await title(); } // closed on the morning: back to the morning. If that has failed twice, the title offers it instead
  requestAnimationFrame(frame);
}

window.__np = {
  game, get level() { return game.level; }, get snow() { return game.snow; }, get plow() { return game.plow; }, get R() { return R; }, get fx() { return fx; }, get input() { return input; }, ui: () => U,
  goto: (i) => startNight(i), daily: (d) => handlers.onDaily(d), keep, goOn, trip: savedTrip, botRef: () => bot, profile: (k) => bot.profile(k), play: start, bot: (on = true) => { game.bot = on; }, warp: (m) => { game.clock = m; },
  wakeAll: () => { for (const s of game.sections) if (!s.awake) wake(s); }, dawn: () => { if (game.state === 'playing') sunUp(); },
  /** Runs the world n frames without drawing, for fast tests. */
  skip: (n, dt = 1 / 60) => { for (let i = 0; i < n && game.level; i++) { tick(dt); game.snow.eachDirty(NOOP); } for (let t = 0; t < game.snow.dirty.length; t++) game.snow.dirty[t] = 1; game.snow.dirtyCount = 1; },
  stats: () => ({ state: game.state, sim: +simMs.toFixed(3), clock: game.clock, percent: game.percent, awake: game.awake, total: game.sections?.length, hill: game.hillH, load: game.plow?.load, tonnes: game.tonnes, frames, ...R.stats() }),
};
boot();
