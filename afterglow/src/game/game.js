import { clamp, clamp01, damp, lerp, smooth, wrap, easeOut } from '../sim/math.js';
import { World, DT } from '../sim/world.js';
import { T } from '../sim/tune.js';
import { newCmd } from '../sim/car.js';
import { Bot, Scribble } from '../sim/bot.js';
import { LOTS } from '../art/lots.js';
import { tonight, keyFor } from '../art/daily.js';
import { CARS } from '../art/cars.js';
import { PROPS } from '../art/props.js';
import { load, store, setStamps, stampTotal, addPhoto, saveRun, loadRun, clearRun, saveDaily } from '../save.js';
import { Input } from './input.js';
import { Rig, pose } from './camera.js';
import { Scene } from './scene.js';
import { Title, titleLot, GARAGE } from './title.js';
import { Finale } from './finale.js';
import { makeDot } from './dot.js';
import * as GFX from '../gfx/renderer.js';
const POP = GFX.POP ?? 0.62; // seconds from the line snapping shut to the bloom bursting open

const WORDS = ['Oh, nice', 'Pretty', 'There it is', 'Lovely', 'Keep that one', 'Warm', 'Good one', 'Look at that'];
const COUNT = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = n => COUNT[n] || String(n);
const LABEL = { perfect: 'Perfect circle', eight: 'Figure eight', broom: 'Tame Broom', great: 'Great bloom', chain: 'Chain of five', wakeAll: 'Wake everything', scene: 'Three big scenes', horse: 'Horses home', vent: 'Ride every vent', snowman: 'Build a snowman' };
const HEART = { sign: 'the sign', screen: 'the big screen', ferris: 'the Ferris wheel', lighthouse: 'the lighthouse', balloon: 'the balloon', pine: 'the pine tree' };
const kindOf = s => s === 'wakeAll' ? 'wake' : s;
const lin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2), C = { pool: lin('#fff0c8'), pink: lin('#ff5a8a'), amber: lin('#ffd24d'), mint: lin('#8fe8c0'), breath: lin('#ffb060'), sky: lin('#9cbfff'), ice: lin('#d6e1f1'), hat: lin('#ffd866'), candle: lin('#ffc27a'), tear: lin('#9fd8cc') };
const thin = L => { const n = L.poly.length / 2, k = Math.max(1, Math.ceil(n / 48)), poly = [], heats = []; for (let i = 0; i < n; i += k) { poly.push(Math.round(L.poly[2 * i] * 100) / 100, Math.round(L.poly[2 * i + 1] * 100) / 100); heats.push(Math.round((L.heats ? L.heats[i] : L.heat) * 100) / 100); } return { poly, heats }; };
const SKY = ['sky0', 'sky1', 'fog', 'ambient'], SUNRISE = { sky0: [0.075, 0.07, 0.13], sky1: [0.62, 0.24, 0.12], fog: [0.2, 0.095, 0.075], ambient: [0.1, 0.075, 0.08] };
export const goalsFor = lot => ['Find the cat', `Bouquet of ${lot.bouquet || 6}`, LABEL[lot.skill] || LABEL.perfect];

export class Game {
  constructor({ canvas, renderer, audio, makeUI }) {
    this.canvas = canvas; this.r = renderer; this.A = audio; this.save = load(); this.scene = new Scene(); this.S = this.scene.S; this.rig = new Rig(); this.errors = [];
    this.POP = POP; this.state = 'boot'; this.clock = 0; this.slow = 1; this.slowHold = 0; this.acc = 0; this.alpha = 0; this.garden = 0.45; this.gold = [1, 0.62, 0.22]; this.fadeTo = 0; this.fadeV = 3; this.queue = []; this.ghost = 0; this.cmd = newCmd(); this.last = 0; this.calm = !!this.save.settings.calm; if (this.save.settings.still === undefined) this.save.settings.still = this.calm; /* older saves had one switch for both */ this.rig.calm = !!this.save.settings.still; this.botOn = false; this.camPose = pose(); this.P = { x: 0, y: 0, d: 0 }; this.mk = Array.from({ length: 4 }, () => ({ x: 0, y: 0, angle: 0, kind: 'lamp', on: false })); this.hudData = { glow: 0, heart: false, chain: 0, chainT: 0, score: 0, clock: 0, mode: 'night', bouquet: 0, stamps: [false, false, false] };
    this.audioIn = { speed: 0, throttle: 0, slip: 0, heat: 0, onWater: 0, onFlowers: 0, rain: 0, snow: 0, glow: 0, wind: 0, slowmo: 0, x: 0, engine: 0 }; this.night = 0; this.mode = 'night'; this.dot = makeDot();
    this.setCar(this.save.car); this.hover = this.carDef;
    this.input = new Input(canvas, { active: () => this.state === 'play' || this.state === 'loading', press: k => this.press(k), gesture: () => this.A.unlock(), pause: () => this.pause(), carScreen: o => this.rig.project(this.S.cam, this.scene.cx, 0.4, this.scene.cz, o) });
    this.ui = makeUI({
      play: i => this.play(i), dawn: () => this.play(this.dawnNight(), 'dawn'), pause: () => this.pause(), resume: () => this.resume(), quit: () => this.toTitle(), retry: () => this.play(this.mode === 'daily' ? this.day.key : this.night, this.mode), daily: key => this.play(key || keyFor(), 'daily'), next: () => this.play(Math.min(LOTS.length - 1, this.night + 1)), resumeRun: () => { const r = this.run(); if (r) this.play(r.key || r.night, r.key ? 'daily' : 'night', r); else this.play(this.night); },
      car: id => this.setCar(id), carHover: id => this.garageCar(id), mute: b => this.A.setMuted(b), setting: (k, v) => { if (k === 'calm') { this.calm = v; this.r.calm = v; } if (k === 'still') this.rig.calm = v; if (k === 'bright') this.S.bright = v; }, gesture: () => this.A.unlock(), sfx: (n, o) => this.A.play(n, o), screen: n => this.screen(n),
    });
    this.ui.setModel?.({ nights: LOTS.map((l, i) => Object.assign(Object.create(l), { id: l.id, name: l.name, heart: l.heart, goals: goalsFor(l) })), cars: CARS, daily: { tonight, keyFor } });
    this.A.setMuted(!!this.save.muted); this.title = new Title(this); this.tLot = titleLot(LOTS[0]);
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 120)); visualViewport?.addEventListener('resize', () => this.resize());
    this.S.bright = this.save.settings.bright ?? 1; addEventListener('pagehide', () => this.keep(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.keep(true); if (this.state === 'play') this.pause(); this.A.suspend(); this.last = 0; } else { this.A.resume(); this.last = 0; } }); this.resize();
  }
  get fresh() { return !this.save.photos.length && !this.save.seen.played; }
  dawnNight() { const n = Math.max(1, Math.min(LOTS.length, this.save.unlocked)); this.dawnI = ((this.dawnI ?? -1) + 1) % n; return this.save.photos.length ? this.dawnI : 0; }
  setCar(id) { this.carDef = CARS.find(c => c.id === id) || CARS[0]; }
  resize() { const w = innerWidth, h = innerHeight; if (w === this.w && h === this.h && devicePixelRatio === this.dpr) return; this.w = w; this.h = h; this.dpr = devicePixelRatio; this.r.resize(w, h, this.dpr); this.rig.resize(w, h); if (this.state === 'title' && Math.abs(Math.log(this.rig.aspect / this.title.asp)) > 0.12) { this.loadLot(this.tLot); this.title.reset(this.rig.aspect); this.title.hurry(); } } // turned the phone: write the word again for the new shape
  buzz(p) { this.ui.buzz?.(p); }
  pan(x) { return clamp((x - this.S.cam.tx) / 16, -1, 1); }
  flower(i) { const f = this.lot?.pal?.flowers; return f ? f[i % f.length] : this.gold; }
  after(sec, f) { this.queue.push({ t: sec, f }); }
  loadLot(lot) { this.lot = lot; this.r.loadLot(lot); const w = this.S.weather; w.rain = lot.weather.kind === 'snow' ? 0 : lot.weather.amount; w.snow = lot.weather.kind === 'snow' ? lot.weather.amount : 0; w.fog = lot.weather.fog; w.wind[0] = lot.weather.wind[0]; w.wind[1] = lot.weather.wind[1]; w.freeze = 0; w.lightning = 0; this.S.garden = this.garden; this.S.flash = 0; this.S.dawn = 0; this.S.wilt = 0; this.S.sat = 1; this.S.exposure = 1; this.S.screenLight = 0; this.S.focus = 0; for (const f of this.scene.flashes) f.t = 9; this.queue.length = 0; this.slow = 1; this.slowHold = 0; this.acc = 0; }
  // ---------------------------------------------------------------- the night in progress, kept so it can be picked up any time
  run() { const r = loadRun(); return r && r.v === 2 && (r.key ? /^\d{4}-\d\d-\d\d$/.test(r.key) : LOTS[r.night]) && Array.isArray(r.blooms) && r.blooms.length && r.w ? r : null; }
  resumeInfo() { const r = this.run(); return r ? { ...(r.key ? { key: r.key } : { night: r.night }), name: r.name || LOTS[r.night]?.name, glow: r.w.glow } : null; }
  keep(now) {
    const W = this.W; if (!W || this.mode === 'dawn' || W.heartWoken || !this.log.length || (this.state !== 'play' && this.state !== 'paused')) return; if (!now && (!this.dirty || this.clock - this.keptAt < 2)) return;
    this.dirty = false; this.keptAt = this.clock; const make = () => saveRun({ v: 2, ...(this.mode === 'daily' ? { key: this.day.key } : { night: this.night }), name: this.lot.name, glow: W.glow, car: this.carDef.id, had: this.had, total: this.total0, w: W.save(), blooms: this.log }); let ok = make(); while (!ok && this.log.length > 40) { this.log.splice(0, 10); ok = make(); }
  }
  // Black, change the set, light again.
  cutTo(f, out = 0.22) { this.pending = { t: this.S.fade > 0.95 ? 0 : out, f }; this.fadeTo = 1; this.fadeV = 1 / Math.max(0.05, out); }

  // ---------------------------------------------------------------- title and menus
  toTitle(quiet = false) {
    this.keep(true); this.state = 'leaving'; this.ui.hint(null); this.ui.markers([]); this.ui.stick({ on: false }); this.A.duck(0); if (!quiet) this.ui.show('none');
    this.cutTo(() => { this.W = null; this.fin = null; this.loadLot(this.tLot); this.title.reset(this.rig.aspect); this.titleT = 0; this.state = 'title'; this.menu = 'title'; this.gk = 0; this.garageH = 0; if (this.seenTitle) { this.title.hurry(); this.ui.show('title', { resume: this.resumeInfo() }); } else { this.ui.show('none'); this.seenTitle = false; } this.fadeTo = 0; this.fadeV = this.seenTitle ? 1.1 : 0.7; });
  }
  press() {
    // a brand new player can press anywhere to begin, once the buttons are on screen. Everyone else uses the buttons.
    if (this.state === 'title' && this.menu === 'title' && this.fresh && this.ui.titleReady()) this.play(0);
    else if (this.state === 'finale' && this.save.seen.finale && this.fin && this.fin.t > 0.5) this.fin.skip();
  }
  screen(n) { this.menu = n; if (n === 'garage') { this.garageDrop = 0; } }
  garageCar(id) { const c = CARS.find(x => x.id === id); if (!c || (this.hover === c && this.menu === 'garage')) return; this.hover = c; this.garageDrop = 0; this.menu = this.menu === 'garage' ? 'garage' : this.menu; }

  // ---------------------------------------------------------------- a night
  play(i, mode = 'night', run = null) {
    if (this.state === 'loading') return; if (!run) clearRun(); this.day = mode === 'daily' ? tonight(String(i)) : null; this.night = this.day ? 0 : clamp(i | 0, 0, LOTS.length - 1); this.mode = mode; const first = this.state === 'title' || this.state === 'boot'; this.state = 'loading'; this.lifting = first; this.A.duck(0); this.ui.show('hud'); this.ui.setNight?.(this.day || this.night); this.ui.hint(null); this.ui.markers([]);
    let lot = this.day ? this.day.lot : LOTS[this.night]; if (mode === 'dawn') { const p = { ...lot.pal }; for (const k of SKY) p[k] = [...p[k]]; lot = { ...lot, pal: p, night: lot.pal }; } this.W = null; this.fin = null; this.cutTo(() => {
      this.loadLot(lot); const teach = this.night === 0 && mode === 'night' && !this.save.seen.taught; this.W = new World(lot, { handling: this.carDef.handling, mode, night: this.night, seed: (Date.now() & 0xffff) + 1, easy: teach || this.save.photos.length < 1 }); this.seenTitle = true;
      this.log = []; this.dirty = false; this.keptAt = 0; this.toyRing = null; this.toySeen = false; this.total0 = run ? run.total | 0 : stampTotal(); this.had = run?.had || [0, 1, 2].map(k => mode !== 'daily' && !!(this.save.stamps[lot.id] || [])[k]);
      if (run) { this.W.load(run.w, run.blooms.map(b => b.poly)); for (const b of run.blooms) { this.log.push(b); this.r.addBloom(b, { instant: true }); } this.toySeen = true; }
      this.teach = teach && !run ? 'steer' : null; this.teachD = 0; this.teachT = 0; this.hintNow = null; this.idle = 0; this.dawnK = 0; const c = this.W.car; this.rig.cut(c.x, c.z); this.rig.play(c, c.x, c.z, this.W, 0.001); const f = this.rig.cur; f.pitch = 11; f.dist *= 0.42; f.y = 2.5; f.yaw = 0.16; this.rig.ease(1.7); this.lifting = false; this.state = 'play'; this.fadeTo = 0; this.fadeV = 2.6; if (!this.save.seen.played) { this.save.seen.played = true; store(); }
      if (this.botOn) this.bot = this.makeBot(); this.A.play('gust', { power: 0.25 });
    }, first ? 0.28 : 0.22);
  }
  pause() { if (this.state !== 'play') return; this.keep(true); this.state = 'paused'; this.input.release(); this.ui.stick(this.input.stick); this.A.duck(1); this.ui.show('pause', { name: this.lot.name, night: this.night, mode: this.mode, ...(this.day ? { daily: true } : {}) }); }
  resume() { if (this.state !== 'paused') return; this.state = 'play'; this.A.duck(0); this.ui.show('hud'); this.last = 0; }
  finale() { this.fin = new Finale(this); this.state = 'finale'; this.from = Object.assign(pose(), this.rig.cur); this.input.release(); this.ui.stick(this.input.stick); this.ui.hint(null); this.ui.markers([]); this.ui.show('none'); }
  dawnOver() { this.fin = new Finale(this, true); this.state = 'finale'; this.from = Object.assign(pose(), this.rig.cur); this.input.release(); this.ui.stick(this.input.stick); this.ui.hint(null); this.ui.markers([]); this.ui.show('none'); this.A.play('dawn'); }
  photoTaken(blob, dawn) {
    const W = this.W, s = W.stats, stats = { flowers: s.flowers, loops: s.loops, bouquet: s.bouquet, time: Math.floor(s.time) }; this.save.seen.finale = true; if (!dawn && this.night === 0) this.save.seen.taught = true;
    if (dawn) { const best = this.save.best.score || 0, isBest = W.score > best; if (isBest) this.save.best = { score: W.score, time: Math.floor(s.time) }; store(); this.shot = { score: W.score, best: Math.max(best, W.score), isBest, stats, blob }; blob.then(b => b && addPhoto({ blob: b, night: this.lot.id, stats: { ...stats, score: W.score, dawn: true } })); return; }
    if (W.sleepers.length && W.skill === 'wakeAll' && W.sleepers.every(q => q.woken) && !this.fin.waves.length) W.stamps[2] = true;
    if (this.day) {
      const D = this.day, got = W.stamps.map(Boolean); clearRun(); this.shot = { daily: D.key, blob, name: D.name, stats, stamps: D.goals.map((g, k) => ({ label: g.label, kind: g.kind, got: got[k], isNew: got[k] })), unlock: null, isLast: false, ...this.timed(s.time) }; store();
      blob.then(b => b && saveDaily({ key: D.key, name: D.name, blob: b, stats, stamps: got, goals: D.goals, cat: D.cat })); return;
    }
    const earned = W.stamps.map(Boolean), before = this.total0, isNew = earned.map((e, k) => e && !this.had[k]), g = goalsFor(this.lot), kinds = ['cat', 'bouquet', kindOf(W.skill)]; setStamps(this.lot.id, earned); clearRun(); const total = stampTotal(), car = CARS.filter(c => c.unlock > before && c.unlock <= total).pop() || null;
    this.shot = { blob, name: this.lot.name, night: this.night, stats, stamps: g.map((label, k) => ({ label, got: earned[k], isNew: isNew[k], kind: kinds[k] })), unlock: car, isLast: this.night === LOTS.length - 1, ...this.timed(s.time) };
    this.save.unlocked = Math.min(LOTS.length, Math.max(this.save.unlocked, this.night + 2)); store(); blob.then(b => b && addPhoto({ blob: b, night: this.lot.id, nightIndex: this.night, stats, stamps: earned }));
  }
  timed(t) { const R = this.save.runs || (this.save.runs = {}), id = this.day ? this.day.key : this.lot.id, old = R[id]?.best || 0, time = Math.floor(t * 10) / 10, newBest = !old || time < old; if (newBest) R[id] = { ...R[id], best: time }; return { time, best: newBest ? time : old, swift: this.lot.swift || 0, newBest: newBest && !!old }; }
  photoShown(dawn) { this.state = 'photo'; this.photoAt = this.clock; if (dawn) this.ui.show('dawnOver', this.shot); else this.ui.photo(this.shot); }

  // ---------------------------------------------------------------- what the world just did
  events() {
    const W = this.W, A = this.A, r = this.r, n = W.events.length; for (let i = 0; i < n; i++) {
      const e = W.events[i], pan = this.pan(e.x ?? 0); switch (e.type) {
        case 'bloom': this.bloomed(e); break;
        case 'catch': { A.play('catch', { n: e.n, pan, power: clamp01(0.4 + e.n / 12) }); r.burst('spark', e.x, e.y, e.z, { n: 7 + e.n, color: this.gold, speed: 2.5 + e.n * 0.25, size: 0.8 }); if (e.n === e.of && e.of >= 3) { const big = e.of >= W.bouquetGoal; if (big) { A.play('bouquet', { power: clamp01(e.of / 12), n: e.of, pan }); r.shockwave(e.x, e.z, { color: this.gold, speed: 12, strength: 0.5 }); this.scene.flash(e.x, e.z, this.gold, 3, 14); } this.word(`${count(e.of)} fireflies`, e.x, e.z, 'bouquet'); } break; }
        case 'wake': { const l = PROPS[e.kind]?.light; A.play(e.kind === 'lamp' || e.kind === 'lanterns' ? 'lamp' : 'wake', { pan, power: 0.7 }); r.burst('spark', e.x, 2, e.z, { n: 14, color: l ? [l.r, l.g, l.b] : this.gold, speed: 4, size: 0.8 }); r.shockwave(e.x, e.z, { color: l ? [l.r, l.g, l.b] : this.gold, speed: 9, strength: 0.35 }); if (this.teach === 'circle') this.taught(); break; }
        case 'catOn': A.play('meow', { pan }); this.word(W.cat.name ? `${W.cat.name} hops on` : 'A cat hops on', e.x, e.z, 'cat'); r.burst('heart', e.x, 2.2, e.z, { n: 7, color: [1, 0.35, 0.4], speed: 2 }); break;
        case 'purr': A.play('purr', { power: 0.6 }); break;
        case 'broomLove': A.play('broomHappy', { pan }); r.burst('heart', e.x, 1.4, e.z, { n: 12, color: [1, 0.35, 0.4], speed: 3 }); this.word('Broom is in love', e.x, e.z, 'cat'); if (!this.save.seen.broom) { this.save.seen.broom = true; store(); } break;
        case 'broomSwish': A.play('broomSwish', { pan, power: 0.5 }); r.burst('dust', e.x, 0.3, e.z, { n: 5, speed: 1.5 }); break;
        case 'broomPaint': r.addFlowers([e.x + 0.45, e.z + 0.2, e.x - 0.4, e.z - 0.3], this.carDef.species, (W.stats.flowers >> 1) & 3, 0); break;
        case 'near': A.play('near-miss', { pan, power: e.power }); break;
        case 'kerb': A.play('bump', { pan, power: e.power }); this.rig.jolt(0.1 + e.power * 0.35); r.burst('splash', e.x, 0.2, e.z, { n: 6 + e.power * 10 | 0, speed: 3 }); if (e.power > 0.4) this.buzz(12); break;
        case 'bump': case 'land': A.play('bump', { pan, power: e.power * 0.6 }); break;
        case 'bonk': A.play('bonk', { pan, power: e.power }); this.rig.jolt(0.12 + e.power * 0.4); r.burst('spark', e.x, 0.8, e.z, { n: 4 + e.power * 10 | 0, color: this.gold, speed: 4, size: 0.7 }); this.buzz(14); break;
        case 'toy': A.play(e.kind === 'cone' ? 'cone' : 'bonk', { pan, power: e.power * 0.8 }); break;
        case 'splash': A.play('splash', { pan, power: e.power }); r.burst('splash', e.x, 0.1, e.z, { n: 10 + e.power * 18 | 0, speed: 3 + e.power * 4, dir: [W.car.vx * 0.3, 2, W.car.vz * 0.3] }); break;
        // the toys
        case 'scene': A.play('chain', { n: 4 + e.n, power: 0.9, pan }); A.play('neon', { power: 0.6 }); this.rig.look(W.heart.x, W.heart.z, 0.16, 1.5); this.after(POP, () => { this.ease(0.4, 0.2); r.shockwave(e.x, e.z, { color: C.pool, speed: 22, strength: 1 }); r.burst('glass', e.x, 1, e.z, { n: 12, color: C.pool, speed: 5 }); r.burst('spark', e.x, 1.5, e.z, { n: 28, color: C.pool, speed: 7 }); this.scene.flash(e.x, e.z, C.pool, 4, 18, 1.6); this.word(e.n === 3 ? 'What a picture' : `Scene ${count(e.n).toLowerCase() || 'one'}`, e.x, e.z, 'perfect'); }); this.after(1.3, () => A.play('shutter', { power: 0.5 })); break;
        case 'spotOn': A.play('lamp', { pan, power: 0.35 }); break;
        case 'headlights': for (let k = 0; k < 6; k++) this.after(0.5 + k * 0.12, () => A.play('bonk', { power: 0.25, pan: (k - 2.5) / 3 })); this.after(2.2, () => A.play('bouquet', { n: 7, power: 0.8 })); break;
        case 'horse': this.rig.look(e.x, e.z, 0.18, 1.7, 0.06); this.after(POP, () => { this.ease(0.4, 0.22); A.play('chain', { n: 2 + e.n * 2, power: 0.9, pan }); r.shockwave(e.x, e.z, { color: C.pink, speed: 14, strength: 0.9 }); r.burst('heart', e.x, 2.4, e.z, { n: 6, color: C.pink, speed: 3 }); r.burst('spark', e.x, 1.8, e.z, { n: 18, color: [C.pink, C.amber, C.mint][e.n % 3], speed: 6 }); this.scene.flash(e.x, e.z, C.pink, 2.4, 11, 1.2); if (e.last) this.word(e.n >= W.fun.horses.h.length ? 'All the horses are home' : 'Off home it goes', e.x, e.z, 'perfect'); }); break;
        case 'horseLand': A.play('bump', { pan, power: 0.7 }); r.burst('dust', e.x, 0.3, e.z, { n: 8, speed: 3 }); this.rig.jolt(0.16); this.buzz(14); break;
        case 'horseHome': A.play('wake', { pan, power: 0.6 }); r.shockwave(e.x, e.z, { color: this.gold, speed: 9, strength: 0.5 }); r.burst('spark', e.x, 1.5, e.z, { n: 12, color: this.gold, speed: 4 }); break;
        case 'puff': r.burst('dust', e.x, 0.4, e.z, { n: 5, speed: 2.6, dir: [0, 4, 0] }); break;
        case 'whoosh': A.play('gust', { pan, power: 1 }); r.burst('dust', e.x, 0.3, e.z, { n: 14, speed: 5, dir: [0, 5, 0] }); r.burst('ember', e.x, 0.5, e.z, { n: 12, color: C.breath, speed: 5, dir: [0, 6, 0] }); this.rig.look(e.x, e.z, 0, 0.9, -0.1); this.buzz([10, 30, 10]); break;
        case 'apex': this.ease(0.6, 0.18); break;
        case 'airland': { A.play('splash', { pan, power: 0.9 }); A.play('bloom', { pan, power: 0.45, n: 1 }); A.play('catch', { n: e.n * 2, pan, power: 0.7 }); const q = []; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; q.push(e.x + Math.cos(a) * e.r, e.z + Math.sin(a) * e.r); } r.addFlowers(q, this.carDef.species, e.n, 0.04); r.shockwave(e.x, e.z, { color: C.sky, speed: 16, strength: 0.9 }); r.burst('petal', e.x, 0.5, e.z, { n: 20, color: this.flower(e.n), speed: 6 }); this.scene.flash(e.x, e.z, this.flower(e.n), 2.6, 11, 1.2); this.rig.jolt(0.3); this.rig.kick(0.45); this.buzz(24); break; }
        case 'bigball': A.play('cone', { pan, power: 0.6 }); A.play('catch', { n: 5, pan, power: 0.6 }); r.burst('snow', e.x, 1.2, e.z, { n: 10, speed: 4 }); r.burst('spark', e.x, 1.4, e.z, { n: 12, color: C.ice, speed: 4 }); break;
        case 'snowman': this.rig.look(e.x, e.z, 0.22, 3.4, 0.09); this.after(POP, () => { this.ease(0.5, 0.25); r.burst('snow', e.x, 0.6, e.z, { n: 18, speed: 5 }); }); break;
        case 'pal': if (e.part === 'hat') { A.play('bonk', { pan, power: 0.4 }); A.play('heartReady', { pan, power: 0.6 }); this.after(0.12, () => A.play('broomHappy', { pan })); r.burst('spark', e.x, 2.6 * e.s, e.z, { n: 20, color: C.hat, speed: 5 }); r.shockwave(e.x, e.z, { color: C.hat, speed: 12, strength: 0.8 }); this.scene.flash(e.x, e.z, C.hat, 2.6, 11, 1.4); this.word('Hello, snowman', e.x, e.z, 'perfect'); this.buzz(20); } else if (e.part === 'arms') A.play('cone', { pan, power: 0.5 }); else { A.play('bump', { pan, power: 0.6 }); r.burst('snow', e.x, 1.5 * e.s, e.z, { n: 10, speed: 3.5 }); } break;
        case 'foglamp': this.after(POP, () => { A.play('lamp', { pan, power: 0.8 }); A.play('catch', { n: e.n + 1, pan, power: 0.6 }); r.shockwave(e.x, e.z, { color: this.gold, speed: 9, strength: 0.4 }); this.after(0.2, () => { r.burst('ember', e.x, 1.4, e.z, { n: 14, color: C.candle, speed: 3, dir: [0, 3, 0] }); r.burst('smoke', e.x, 0.8, e.z, { n: 6, color: C.tear, speed: 2 }); }); }); break;
        case 'reveal': this.after(POP + 0.25, () => { A.play('catch', { n: 3, pan, power: 0.45 }); r.burst('spark', e.x, 1.6, e.z, { n: 10, color: this.gold, speed: 3 }); }); break;
        case 'heartReady': A.play('heartReady'); r.shockwave(e.x, e.z, { color: this.gold, speed: 14, strength: 0.7 }); this.rig.kick(0.25); this.buzz([15, 50, 15]); if (this.teach || !this.save.seen.heart) this.teach = 'heart'; break;
        case 'heartStir': A.play('neon', { pan, power: 0.35 }); break;
        case 'heartPulse': A.play('heartReady'); r.shockwave(e.x, e.z, { color: this.gold, speed: 20, strength: 1.2 }); this.word('Night holds on', e.x, e.z, 'perfect'); break;
        case 'heartWake': this.save.seen.heart = true; this.after(0.05, () => this.finale()); break;
        case 'stamp': if (this.mode === 'night') { setStamps(this.lot.id, W.stamps); this.dirty = true; } A.play('stamp', { n: e.i, power: 0.5 }); this.after(0.9, () => { const g = this.day ? this.day.goals[e.i].label : goalsFor(this.lot)[e.i]; if (this.mode !== 'dawn' && e.i !== 0) this.ui.toast({ 'Tame Broom': 'Broom tamed', 'Wake everything': 'Everything awake' }[g] || g, { kind: 'stamp' }); }); break;
        case 'dawnOver': this.dawnOver(); break;
      }
    } W.events.length = 0;
  }
  // A breath of slow motion that lets go by itself.
  ease(speed, hold) { if (this.state !== 'play' || this.W.heartWoken) return; this.slow = Math.min(this.slow, speed); this.slowHold = Math.max(this.slowHold, hold); }
  word(text, x, z, kind) { if (this.fast) return; const p = this.rig.project(this.S.cam, x, 1.5, z, this.P); this.wordN = this.clock - (this.wordT ?? -9) < 0.35 ? (this.wordN || 0) + 1 : 0; this.wordT = this.clock; this.ui.toast(text, { x: p.x, y: p.y - 34 + this.wordN * 40, kind }); }
  bloomed(e) {
    const { L } = e, r = this.r, A = this.A, pan = this.pan(L.cx), W = this.W, c = this.flower(W.stats.loops), gold = e.perfect;
    // Snap now, burst at the pop. Slow motion has let go by then, so the wheel never feels held.
    A.play('close', { pan, power: e.power }); if (!W.heartWoken) { this.slow = 0.12; this.slowHold = 0.09 + e.power * 0.05; } this.rig.kick(0.3 + e.power * 0.35); this.buzz(12);
    const b = { poly: L.poly, heats: L.heats, cx: L.cx, cz: L.cz, area: this.mode === 'dawn' ? L.area * lerp(0.8, 0.28, smooth(0.15, 0.6, W.cover.share)) : L.area, radius: L.radius, heat: L.heat, seed: (W.stats.loops * 0.6180339 + W.night * 0.37) % 1 + 0.01, species: this.carDef.species, ox: L.ox, oz: L.oz, gold, power: e.power }; const pair = r.addBloom(b); if (this.mode !== 'dawn') { this.log.push({ ...b, ...thin(L), ...(pair >= 0 ? { pair } : {}) }); this.dirty = true; }
    this.after(POP, () => {
      A.play('bloom', { pan, power: e.power, n: e.chain }); this.rig.kick(0.4 + e.power * 1.1); this.rig.jolt(0.08 + e.power * 0.3); this.buzz(Math.round(16 + e.power * 26)); this.scene.flash(L.cx, L.cz, gold ? this.gold : c, 1.5 + e.power * 2.4, 8 + L.radius * 1.6, 1.3);
      r.shockwave(L.cx, L.cz, { color: gold ? this.gold : c, speed: 10 + L.radius * 0.7, strength: 0.25 + e.power * 0.6 }); r.burst('petal', L.cx, 0.6, L.cz, { n: 8 + e.power * 16 | 0, color: c, speed: 5 });
      if (gold) { A.play('perfect', { pan }); r.burst('spark', L.cx, 1, L.cz, { n: 40, color: this.gold, speed: 7 }); } if (e.eight) A.play('eight', { pan }); if (e.chain >= 3) A.play('chain', { n: e.chain, power: clamp01(e.chain / 8), pan });
    });
    const w = e.eight ? ['Figure eight', 'perfect'] : e.perfect ? ['Perfect circle', 'perfect'] : e.great ? ['Great bloom', 'perfect'] : e.chain >= 3 ? [`${count(e.chain)} in a row`, 'chain'] : this.mode !== 'dawn' && (e.first || W.stats.loops < 4 || W.stats.loops % 3 === 0) && e.caught < 3 ? [WORDS[(W.stats.loops + this.night * 3) % WORDS.length], 'bloom'] : null;
    if (w) this.after(POP, () => this.word(w[0], L.cx, L.cz, w[1])); if (this.mode === 'dawn' && e.time >= 1) this.after(POP + 0.2, () => this.word(`+${e.time.toFixed(0)}s`, L.cx, L.cz + 2.5, 'chain'));
    if (this.teach === 'steer') { this.teach = 'circle'; this.teachT = 0; }
  }
  taught() { if (this.teach !== 'heart') this.teach = null; this.save.seen.taught = true; store(); }

  // ---------------------------------------------------------------- frame
  // Quiet screens draw at about half rate; nothing is drawn faster than 60 a second.
  get resting() { return this.S.fade < 0.02 && !this.pending && (this.state === 'paused' || (this.state === 'photo' && this.clock > (this.photoAt || 0) + 2) || (this.state === 'title' && this.title.done && this.menu !== 'garage' && this.gk === 0 && this.menu !== 'title')); }
  frame(now) {
    const gap = this.resting ? 1000 / 30 : 1000 / 60; if (now < (this.due || 0) - 3) return; this.due = Math.max((this.due || 0) + gap, now - gap);
    const dt = this.last ? clamp((now - this.last) / 1000, 0, 0.05) : 1 / 60; this.last = now; if (document.hidden) return; this.resize(); this.advance(dt); this.draw(dt);
  }
  advance(dt) {
    const S = this.S, g = this; if (this.pending) { this.pending.t -= dt; if (this.pending.t <= 0 && S.fade > 0.97) { const f = this.pending.f; this.pending = null; f(); } }
    if (this.state !== 'finale') { const d = this.fadeTo - S.fade, m = this.fadeV * dt; S.fade += clamp(d, -m, m); } S.flash = Math.max(0, S.flash - dt * (S.flash > 0.5 ? 2.2 : 1.6)); this.scene.tick(dt);
    if (this.state === 'paused') return; this.clock += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) { const f = this.queue[i].f; this.queue.splice(i, 1); f(); }
    if (this.state === 'title' || this.lifting) { this.stepTitle(dt); return; } const W = this.W; if (!W) return;
    // slow motion lets go in a curve
    if (this.slowHold > 0) this.slowHold -= dt; else this.slow += (1 - this.slow) * damp(5.5, dt); if (this.slow > 0.985) this.slow = 1;
    const live = this.state === 'play', cmd = live ? this.input.read(dt) : this.cmd; if (!live) { cmd.mag = 0; cmd.gas = cmd.steer = 0; cmd.mode = 'dir'; cmd.hand = false; }
    let scale = this.slow; if (this.fin) scale = this.fin.dawn ? 0.4 : lerp(0.12, 0.6, smooth(0.6, 3, this.fin.t));
    this.acc = Math.min(this.acc + dt * scale, 0.12); while (this.acc >= DT) { this.acc -= DT; if (live && this.bot) this.bot.drive(W, DT, cmd); W.step(DT, cmd); if (W.events.length) { this.events(); if (this.state !== 'play' && live) break; } } this.alpha = this.acc / DT;
    if (this.fin) this.fin.step(dt); else { const day = this.mode === 'dawn' ? smooth(45, 0, W.clock) : 0; this.dawnK += (day - this.dawnK) * damp(1.2, dt); S.dawn = this.dawnK; if (this.lot.night) { S.wilt = 34; this.warm(this.dawnK); } S.garden = this.garden + 0.12 * W.shownGlow; const w = S.weather, up = W.fun.vents?.air ? 0.3 : 0; w.freeze += (up - w.freeze) * damp(6, dt); }
    if (live) this.lead(dt);
  }
  // the buttons come first; the word writes itself behind them
  stepTitle(dt) {
    const t = this.title; if (this.lifting) t.lift += dt / 0.5; let left = dt; while (left > 1e-6) { const d = Math.min(left, 1 / 60); t.step(d); left -= d; }
    this.titleT = (this.titleT || 0) + dt; if (!this.seenTitle && this.titleT > 0.35) { this.seenTitle = true; this.ui.show('title', { resume: this.resumeInfo() }); }
    this.gk = clamp01((this.gk || 0) + (this.menu === 'garage' ? dt : -dt) / 1.3); this.garageH = (this.garageH || 0) + dt * 0.35; this.garageDrop = (this.garageDrop || 0) + dt;
  }
  // Till Dawn: the sky the renderer reads every frame drifts from the lot's night toward sunrise.
  warm(k) { const p = this.lot.pal, n = this.lot.night, q = k * k * (3 - 2 * k); for (const c of SKY) for (let i = 0; i < 3; i++) p[c][i] = lerp(n[c][i], SUNRISE[c][i], q); }
  // Hints, markers and the ghost ring.
  lead(dt) {
    const W = this.W, c = W.car, ui = this.ui; this.teachT += dt; this.teachD += c.speed * dt; let want = null;
    if (this.teach === 'steer') { want = this.teachT > 0.6 ? 'steer' : null; if (this.teachD > 16) { this.teach = 'circle'; this.teachT = 0; } }
    if (this.teach === 'circle') want = this.teachT > 0.4 ? 'circle' : 'steer';
    if (this.teach === 'heart' && W.heartReady) want = 'heart';
    if (!want && W.brooms.length && !this.save.seen.broom && W.time > 14 && W.time < 60 && W.brooms.some(b => b.love <= 0 && Math.hypot(b.x - c.x, b.z - c.z) < 14)) want = 'broom';
    if (want !== this.hintNow) { this.hintNow = want; ui.hint(want, want === 'heart' ? { name: HEART[W.heart.type] || 'the light' } : undefined); } this.keep(false);
    this.toyRing = !W.heartReady && !this.teach && W.time > 2.5 ? W.fun.target() : null; if (this.toyRing && !this.toySeen) { const p = this.rig.project(this.S.cam, this.toyRing.x, 0.5, this.toyRing.z, this.P); if (p.x > 30 && p.x < this.w - 30 && p.y > 110 && p.y < this.h - 60) { this.toySeen = true; this.A.play('catch', { n: 2, power: 0.5, pan: this.pan(this.toyRing.x) }); this.r.shockwave(this.toyRing.x, this.toyRing.z, { color: this.gold, speed: 10, strength: 0.6 }); this.scene.flash(this.toyRing.x, this.toyRing.z, this.gold, 2.4, 11, 1.6); } }
    let tgt = null; if (this.teach === 'circle') { // the words say lamp, so the ring stays on a lamp, and only moves when another is clearly better
      let bd = 1e9; const score = s => { const p = this.rig.project(this.S.cam, s.x, 1, s.z, this.P), on = p.x > 20 && p.x < this.w - 20 && p.y > 110 && p.y < this.h - 20; return Math.hypot(s.x - c.x, s.z - c.z) + (on ? 0 : 16) + (s.type === 'lamp' ? 0 : 500) - (s === this.ghostAt ? 9 : 0); };
      for (const s of W.sleepers) if (!s.woken && s.delay < 0) { const d = score(s); if (d < bd) { bd = d; tgt = s; } } } else if (W.heartReady) tgt = W.heart; else tgt = this.toyRing;
    if (tgt && tgt !== this.ghostAt) { this.ghostAt = tgt; } this.ghost += ((tgt ? 1 : 0) - this.ghost) * damp(4, dt);
    // edge pointers: heart first, then sleepers, and a hint of where the cat is
    const M = this.mk; let k = 0; const put = (x, z, kind) => { const p = this.rig.project(this.S.cam, x, 1, z, this.P), m = M[k++], pad = 30, top = 112; m.kind = kind; const off = p.x < 8 || p.x > this.w - 8 || p.y < 70 || p.y > this.h - 8; m.on = off; if (off) { const cx = this.w / 2, cy = (this.h + top) / 2, dx = p.x - cx, dy = p.y - cy, q = Math.min((this.w / 2 - pad) / Math.max(1, Math.abs(dx)), ((this.h - top) / 2 - pad) / Math.max(1, Math.abs(dy))); m.x = cx + dx * q; m.y = cy + dy * q; m.angle = Math.atan2(dy, dx); } };
    if (W.heartReady) put(W.heart.x, W.heart.z, 'heart'); else { let a = null, ad = 1e9; for (const s of W.sleepers) if (!s.woken && s.delay < 0) { const d = Math.hypot(s.x - c.x, s.z - c.z); if (d < ad) { ad = d; a = s; } } if (a && this.sinceMark !== 0) put(a.x, a.z, 'lamp'); if (W.cat && W.cat.state === 0 && W.time > 35 && Math.sin(W.time * 0.9) > 0.2) put(W.cat.x + Math.sin(W.time * 0.3) * 5, W.cat.z + Math.cos(W.time * 0.23) * 5, 'cat'); }
    for (; k < M.length; k++) M[k].on = false; if (!this.fast) { ui.markers(M); ui.stick(this.input.stick); const h = this.hudData; h.glow = this.mode === 'dawn' ? W.shownGlow : W.shownGlow; h.heart = W.heartReady; h.chain = W.chain; h.chainT = W.chain ? 1 - clamp01(W.sinceBloom / T.chainT) : 0; h.score = W.score; h.dawn = this.mode === 'dawn'; h.clock = h.dawn ? W.clock : W.stats.time; h.mode = h.dawn ? 'dawn' : 'night'; h.bouquet = 0; h.stamps = W.stamps; ui.hud(h); }
  }
  build(dt) {
    const S = this.S, sc = this.scene, t = this.clock; sc.begin(t);
    if (this.state === 'title' || !this.W) { this.buildTitle(dt); return; }
    const W = this.W, c = W.car, x = lerp(c.px, c.x, this.alpha), z = lerp(c.pz, c.z, this.alpha);
    if (this.fin) { const p = this.fin.pose(this.rig, this.from); this.rig.set(p, dt); } else if (this.state === 'play') this.rig.play(c, x, z, W, dt); this.rig.out(S.cam); sc.world(W, this.alpha, t, this.carDef);
    if (this.ghost > 0.02 && this.ghostAt && !this.fin) { const o = this.ghostAt, R = o === W.heart ? o.r + 3.2 : o.puff !== undefined ? 2.9 : 4.6, n = o === W.heart ? 34 : 24; for (let i = 0; i < n; i++) { const a = i / n * 6.2832 - t * 0.25, it = sc.item(), k = 0.5 + 0.5 * Math.cos(a - t * 2.6); it.mesh = this.dot; it.x = o.x + Math.cos(a) * R; it.z = o.z + Math.sin(a) * R; it.y = 0.05; it.yaw = a + Math.PI / 2; it.s = this.ghost * (0.75 + k * k * 0.55); it.wake = 1; it.glow = 0.5 + 2.4 * k * k * k; } }
    S.focus = this.fin && !this.fin.dawn ? 0.35 * smooth(0.4, 2, this.fin.t) * (1 - smooth(6.7, 8, this.fin.t)) : 0;
  }
  buildTitle(dt) {
    const S = this.S, sc = this.scene, t = this.title, G = GARAGE, a = this.gk ? smooth(0, 1, this.gk) : 0; if (this.state === 'title' || this.lifting) { t.pose(this.rig, dt, this.camPose); if (a > 0) { this.gp = this.gp || pose(); this.gm = this.gm || pose(); t.garagePose(this.rig, this.clock, this.gp); this.rig.set(mix(this.camPose, this.gp, a, this.gm), dt); } else this.rig.set(this.camPose, dt); this.rig.out(S.cam); }
    sc.car(this.carDef, t.car, 1, { head: 1 - a }); S.trail = t.trail; S.motes = this.titleMotes || (this.titleMotes = makeMotes()); driftMotes(S.motes, this.clock);
    sc.prop(PROPS.lamp, G.x - 2.6, 0, G.z - 1.6, 0.55, this.clock, 1); sc.propLight(PROPS.lamp, G.x - 2.6, G.z - 1.6, 0.55, 1, 1.5);
    if (a > 0.01) { const d = this.hover || this.carDef, locked = stampTotalCached(this) < d.unlock, q = clamp01(this.garageDrop / 0.42), y = (1 - q * q) * 2.2 + (q >= 1 ? Math.abs(Math.sin((this.garageDrop - 0.42) * 14)) * 0.12 * Math.exp(-(this.garageDrop - 0.42) * 6) : 0); if (q >= 1 && !this.landed) { this.landed = true; this.A.play('splash', { power: 0.35 }); this.r.burst('splash', G.x, 0.1, G.z, { n: 14, speed: 3 }); } if (q < 1) this.landed = false; const g = this.gc || (this.gc = { x: 0, z: 0, px: 0, pz: 0, y: 0, py: 0, h: 0, ph: 0, roll: 0, proll: 0, pitch: 0, ppitch: 0, spin: 0, steer: 0, brake: 0.4, vx: 0, vz: 0 }); g.x = g.px = G.x; g.z = g.pz = G.z; g.y = g.py = y; g.h = g.ph = this.garageH; const hx = sc.cx, hz = sc.cz, hh = sc.ch; sc.car(d, g, 1, { head: locked ? 0 : a, wake: locked ? 0 : 0.8, tint: locked ? this.dark || (this.dark = [0.05, 0.055, 0.07]) : null }); if (a < 0.5) { sc.cx = hx; sc.cz = hz; sc.ch = hh; } }
    sc.commonLights(); S.screenLight = 0; S.garden = lerp(0.62, 0.4, a); S.focus = lerp(lerp(0.75, 0.12, t.show), 0.4, a);
  }
  draw(dt) { this.build(dt); this.sound(dt); this.r.render(this.S, dt); }
  sound(dt) {
    const a = this.audioIn, W = this.W, S = this.S; a.rain = S.weather.rain * (1 - S.weather.freeze); a.snow = S.weather.snow; a.slowmo = this.fin ? smooth(0, 0.6, this.fin.t) * (1 - smooth(1, 3, this.fin.t)) : 1 - this.slow; a.wind = clamp01(Math.hypot(S.weather.wind[0], S.weather.wind[1]) * 0.5 + S.weather.fog * 0.2);
    if (W && (this.state === 'play' || this.state === 'finale')) { const c = W.car; a.speed = clamp01(c.speed / 17); a.throttle = clamp01(c.gas); a.slip = c.drift; a.heat = W.heat; a.onWater = W.onWater; a.onFlowers = W.onFlowers; a.glow = W.heartWoken ? 1 : W.shownGlow; a.x = this.pan(c.x); a.engine = this.state === 'play' ? 1 : 0.2; }
    else { const c = this.title.car, on = this.state === 'title' && this.menu !== 'garage' && this.gk < 0.5; a.speed = on ? clamp01(c.speed / 17) : 0; a.throttle = on && !this.title.done ? 0.5 : 0; a.slip = 0; a.heat = 0; a.onWater = a.onFlowers = 0; a.glow = 0.3; a.x = 0; a.engine = 0; }
    this.A.update(a, dt);
  }
  makeBot() { return this.botOn === 'scribble' ? new Scribble(this.night + 1) : new Bot(this.night + 1); }
  // ---------------------------------------------------------------- test hooks
  hooks() {
    const g = this; return {
      game: g, errors: g.errors,
      state: () => { const W = g.W; return { state: g.state, screen: g.ui.screen, menu: g.menu, night: g.night, mode: g.mode, titleDone: g.title.done, fade: g.S.fade, ...(W ? { time: +W.time.toFixed(2), glow: +W.glow.toFixed(3), heartReady: W.heartReady, heartWoken: W.heartWoken, loops: W.stats.loops, first: W.firstBloom, bouquet: W.stats.bouquet, score: W.score, clock: +W.clock.toFixed(1), stamps: [...W.stamps], x: +W.car.x.toFixed(2), z: +W.car.z.toFixed(2), h: +W.car.h.toFixed(2), speed: +W.car.speed.toFixed(2), drift: +W.car.drift.toFixed(2), chain: W.chain, trail: W.trail.n, fin: g.fin ? +g.fin.t.toFixed(2) : null, teach: g.teach, sleepers: W.sleepers.filter(s => s.woken).length + '/' + W.sleepers.length } : {}) }; },
      start: (n = 0, mode = 'night') => { g.seenTitle = true; if (n === 'daily') g.play(mode === 'night' ? keyFor() : mode, 'daily'); else g.play(n, mode); },
      // Runs the real frame logic without waiting for the clock; the renderer catches up in coarse steps so blooms still bake.
      step: (sec, stop) => { g.fast = true; let t = 0, k = 0; const f = 1 / 60; try { while (t < sec) { g.advance(f); g.rig.p && g.build(f); t += f; if (++k % 8 === 0) { g.sound(8 * f); g.r.render(g.S, 8 * f); } if (g.state === 'photo' || (stop && stop(g))) break; } } finally { g.fast = false; g.last = 0; } return t; },
      setInput: c => { g.input.override = c; }, autopilot: on => { g.botOn = on; g.bot = on && g.W ? g.makeBot() : null; }, giveGlow: (v = 1) => { if (g.W) g.W.glow = Math.min(1, g.W.glow + v); }, finale: () => { if (g.W && g.state === 'play') { g.W.heartReady = g.W.heartWoken = g.W.frozen = true; g.finale(); } },
    };
  }
}
function mix(a, b, t, o) { for (const k of ['x', 'y', 'z', 'pitch', 'yaw', 'fov', 'roll', 'sy']) o[k] = lerp(a[k], b[k], t); o.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), t)); return o; }
function stampTotalCached(g) { if (g.stN === undefined || g.clock - g.stT > 0.5) { g.stN = stampTotal(); g.stT = g.clock; } return g.stN; }
function makeMotes() { const n = 22, m = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), glow: new Float32Array(n), hue: new Float32Array(n), s: new Float32Array(n) }; for (let i = 0; i < n; i++) { m.s[i] = i * 2.399; m.hue[i] = (i * 0.618) % 1; } return m; }
function driftMotes(m, t) { for (let i = 0; i < m.n; i++) { const s = m.s[i], g = i > 15; const cx = g ? GARAGE.x + Math.cos(s) * 2.6 : Math.cos(s) * (6 + i * 0.95), cz = g ? GARAGE.z + Math.sin(s) * 2 : Math.sin(s * 1.7) * 8; m.x[i] = cx + Math.sin(t * 0.31 + s) * 1.4; m.z[i] = cz + Math.cos(t * 0.27 + s * 2) * 1.2; m.y[i] = 1.1 + Math.sin(t * 0.6 + s * 3) * 0.5; m.glow[i] = 0.45 + 0.45 * Math.sin(t * 1.1 + s * 5); } }
