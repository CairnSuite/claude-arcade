// AFTERGLOW sound. Everything is synthesised; see src/audio/bake.js (raw material) and src/audio/shots.js (one-shots).
//
//   const A = new Audio()            starts baking noise and textures in idle time; makes no AudioContext yet
//   A.unlock()                       call from any gesture, as often as you like
//   A.setMuted(b), A.muted           fades, then lets the context sleep. Works before unlock too
//   A.suspend() / A.resume()         for the game's own reasons. Hidden tabs, iOS interruptions and stalls are handled here
//   A.duck(0..1)                     pause muffle. ui and uiBack stay clear of it
//   A.update({...}, dt)              every frame. Omitted inputs keep their last value; bad numbers are ignored
//   A.play(name, {pan,power,n})      unknown names and calls before unlock do nothing
//
// Extras beyond the contract, all optional:
//   update({engine:0..1})            engine and tyre presence, default 1. Send 0 on title, garage and photo screens
//   A.setVolume(0..1)                master level
//   A.ready                          true once unlocked and running
//   Audio.SOUNDS                     list of play() names
//   Audio.HEART_PEAK                 3.3, seconds into 'heartWake' where the big bloom lands
//   Audio.FREEZE_HOLD                0.95, seconds into 'freeze' where the inhale stops
//   new Audio({playback:true})       iPhone only: keep sounding with the silent switch on. Default respects the switch
//   new Audio({context, seed, debug})  render on an OfflineAudioContext for tests
//
// Chain: world -> slowmo lowpass -> |                                   ui -> |
//        one-shots, reverb ------> mix -> duck lowpass -> duck gain ------> glue -> limiter -> soft clip -> fade -> out
import { bake, impulse, rng } from './audio/bake.js';
import { SHOTS, Voice } from './audio/shots.js';

const MASTER = 1, WORLD = .16; // overall level, and ambience + car against the one-shots
const MAX_VOICES = 20, STEP = 0.028, noop = () => {};
const db = x => 10 ** (x / 20);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const now = () => performance.now();
const INPUTS = { speed: 0, throttle: 0, slip: 0, heat: 0, onWater: 0, onFlowers: 0, rain: 0, snow: 0, glow: 0, wind: 0, slowmo: 0, x: 0, engine: 1 };
const KEYS = Object.keys(INPUTS);

// A param that only talks to the audio thread when its target really moved.
class Glide {
  constructor(p, v, eps, tau) { this.p = p; this.v = v; this.eps = eps; this.tau = tau; p.value = v; }
  to(v, t, tau = this.tau) {
    if (!(v - v === 0)) return;
    const d = Math.abs(v - this.v); if (d === 0 || (d < this.eps * Math.max(Math.abs(v), Math.abs(this.v)) && v !== 0)) return;
    this.v = v; this.p.setTargetAtTime(v, t, tau);
  }
}
// A looping texture that only runs while it can be heard.
class Loop {
  constructor(A, name, dest, rate = 1, tau = .06) { this.A = A; this.name = name; this.base = this.rate = this.sent = rate; this.g = A.ctx.createGain(); this.g.connect(dest); this.vol = new Glide(this.g.gain, 0, .03, tau); this.src = null; this.off = 0; }
  set(v, rate, t, tau) {
    if (!(v - v === 0) || !(rate - rate === 0)) return;
    if (v < 2e-4) v = 0;
    if (v > 0) {
      this.off = 0;
      if (!this.src) { const s = this.src = this.A.ctx.createBufferSource(); s.buffer = this.A._buf(this.name); s.loop = true; s.playbackRate.value = this.sent = rate; s.connect(this.g); s.start(t, this.A.r() * s.buffer.duration); }
    } else if (this.src) { if (!this.off) this.off = t + 2.5; else if (t > this.off) { this.src.stop(); this.src.disconnect(); this.src = null; this.off = 0; } }
    if (this.src && Math.abs(rate - this.sent) > .004 * this.sent) { this.sent = rate; this.src.playbackRate.setTargetAtTime(rate, t, .05); }
    this.vol.to(v, t, tau);
  }
}

export class Audio {
  constructor(opts = {}) {
    this.opts = opts; this.muted = false; this.ctx = null; this.g = null; this.lastError = null; this.voices = [];
    this.r = rng(opts.seed ?? (Math.random() * 2 ** 32)); this.rateMul = 1;
    this.in = { ...INPUTS }; this.acc = 1; this.vol = 1; this.duckAmt = 0; this.last = {}; this.offline = !!opts.context;
    this.paused = false; this.hidden = typeof document !== 'undefined' && document.hidden; this.kickAt = -1e9; this.ran = false; this.stallT = -1; this.stallAt = 0; this.timer = 0;
    this.car = { gear: 0, shift: 0, rpm: 0, load: 0 }; this.windA = .5; this.windB = .5; this.dripT = 0; this.gutter = .4; this.sparkT = .5; this.farT = 25 + 20 * this.r(); this.passT = 9 + 12 * this.r();
    this.raw = {}; this.bufs = {}; this.job = bake(rng((opts.seed ?? 7) + 1), this.raw);
    if (!this.offline && typeof window !== 'undefined') {
      this._bakeSoon();
    }
  }
  // Bakes in small slices so the title screen never hitches. Hurries once someone has tapped.
  _bakeSoon() {
    const job = this.job, step = d => {
      if (this.job !== job) return; const t = now(), room = this.ctx ? 9 : d && d.timeRemaining ? Math.min(12, d.timeRemaining() - 3) : 3;
      try { do if (job.next().done) { this.job = null; if (this.ctx) { this._build(); this._sync(); } return; } while (now() - t < room); } catch (e) { this.job = null; this._oops(e); return; }
      next();
    }, next = () => this.ctx || !window.requestIdleCallback ? setTimeout(step, this.ctx ? 0 : 24) : window.requestIdleCallback(step, { timeout: 500 });
    next();
  }
  get ready() { return !!this.g && (this.offline || this.ctx.state === 'running'); }

  // ---------- lifecycle
  unlock() {
    try {
      if (this.ctx && this.ctx.state === 'closed') { this.ctx = this.g = null; this.bufs = {}; this.voices.length = 0; this.live = 0; this.job = bake(rng(8), this.raw = {}); this._bakeSoon(); }
      if (!this.ctx) {
        const C = this.opts.context ? null : window.AudioContext || window.webkitAudioContext;
        if (!C && !this.opts.context) return;
        try { if (navigator.audioSession) navigator.audioSession.type = this.opts.playback ? 'playback' : 'ambient'; } catch {}
        this.ctx = this.opts.context || new C({ latencyHint: 'interactive' });
        if (this.offline || !this.job) this._build(); // otherwise the bake finishes first, a moment from now
        if (!this.offline) this._listen();
      }
      if (!this.offline) this._sync();
    } catch (e) { this._oops(e); }
  }
  setMuted(b) { this.muted = !!b; this._sync(); }
  suspend() { this.paused = true; this._sync(); }
  resume() { this.paused = false; this._sync(); }
  setVolume(v) { if (Number.isFinite(v)) { this.vol = clamp(v, 0, 1); this._sync(); } }
  duck(a) { if (!Number.isFinite(a)) return; this.duckAmt = clamp(a, 0, 1); if (this.g) this._tone(this.ctx.currentTime); }

  _wanted() { return !this.muted && !this.paused && !this.hidden; }
  _sync() {
    const c = this.ctx, g = this.g; if (!c || c.state === 'closed') return;
    clearTimeout(this.timer);
    try {
      if (this._wanted()) {
        if (!this.offline && c.state !== 'running') { this.kickAt = now(); const p = c.resume(); if (p && p.catch) p.catch(noop); }
        g?.out.gain.setTargetAtTime(this.vol, c.currentTime, .035);
      } else {
        g?.out.gain.setTargetAtTime(0, c.currentTime, .016); for (const v of this.voices) v.kill();
        // asleep once silent, so a muted game costs nothing
        if (!this.offline) this.timer = setTimeout(() => { if (!this._wanted() && c.state === 'running') { const p = c.suspend(); if (p && p.catch) p.catch(noop); } }, 220);
      }
    } catch (e) { this._oops(e); }
  }
  _listen() {
    this.ctx.addEventListener?.('statechange', () => { const s = this.ctx.state; if (this._wanted() && s !== 'running' && s !== 'closed' && now() - this.kickAt > 600) this._sync(); });
    if (this.heard) return; this.heard = true;
    // iOS only honours the end of a touch, and may need a fresh gesture after a call or a trip to another app
    const poke = () => { if (this.ctx && this.ctx.state !== 'running' && this._wanted()) this._sync(); }, o = { capture: true, passive: true };
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, poke, o);
    const vis = h => { this.hidden = h; this._sync(); };
    document.addEventListener('visibilitychange', () => vis(document.hidden));
    window.addEventListener('pagehide', () => vis(true)); window.addEventListener('pageshow', () => vis(document.hidden));
  }
  // iOS can come back claiming to run while its clock stands still
  _watch() {
    const c = this.ctx, w = now(), t = c.currentTime;
    if (t !== this.stallT || c.state !== 'running' || !this._wanted()) { this.stallT = t; this.stallAt = w; return; }
    if (w - this.stallAt > 1500) { this.stallAt = w + 2500; try { const p = c.suspend(); if (p) p.then(() => this._sync(), noop); } catch {} }
  }
  _oops(e) { this.lastError = e; if (this.opts.debug) throw e; }

  // ---------- graph
  _pan(x) { const c = this.ctx; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp(+x || 0, -1, 1); return p; } return c.createGain(); }
  _buf(k) {
    let b = this.bufs[k]; if (b) return b;
    const m = this.raw[k]; b = this.ctx.createBuffer(m.ch.length, m.ch[0].length, m.sr); m.ch.forEach((d, i) => b.getChannelData(i).set(d)); this.raw[k] = null; return this.bufs[k] = b;
  }
  _build() {
    while (this.job && !this.job.next().done); this.job = null;
    const c = this.ctx, g = {}, G = (v, d) => { const n = c.createGain(); n.gain.value = v; if (d) n.connect(d); return n; };
    const F = (type, f, q, d) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(f, c.sampleRate * .45); n.Q.value = q; if (d) n.connect(d); return n; };
    const comp = (th, ratio, knee, a, r, d) => { const n = c.createDynamicsCompressor(); n.threshold.value = th; n.ratio.value = ratio; n.knee.value = knee; n.attack.value = a; n.release.value = r; n.connect(d); return n; };
    g.out = G(0, c.destination); if (this.offline) g.out.gain.value = 1;
    const clip = c.createWaveShaper(), curve = new Float32Array(2049); // straight to 0.8, then folds softly toward 0.97; spans +-2
    for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .8 ? a : .8 + .17 * Math.tanh((a - .8) / .17)); }
    clip.curve = curve; clip.connect(g.out);
    const lim = comp(-5, 20, 0, .001, .11, G(.5, clip));
    const glue = comp(-22, 2.4, 14, .014, .24, G(MASTER, lim)), rumble = F('highpass', 34, .6, glue); // nothing below what speakers can use
    g.ui = G(1, glue); g.duck = G(1, rumble); g.duckLP = F('lowpass', 20000, .5, g.duck); g.mix = G(1, g.duckLP);
    g.fx = G(1, g.mix); g.dip = G(1, g.mix); g.slowLP = F('lowpass', 20000, .5, g.dip); g.world = G(WORLD, g.slowLP);
    const conv = c.createConvolver(), ir = impulse(rng(99), c.sampleRate), ib = c.createBuffer(2, ir[0].length, c.sampleRate); ir.forEach((d, i) => ib.getChannelData(i).set(d));
    conv.buffer = ib; conv.connect(g.verbOut = G(1.1, g.mix)); g.verb = F('highpass', 160, .5, conv);
    g.bend = c.createConstantSource ? c.createConstantSource() : null;
    if (g.bend) { g.bend.offset.value = 0; g.bend.start(); } else g.bend = Object.assign(G(0), { offset: G(0).gain });

    const send = (from, v) => from.connect(G(v, g.verb));
    // ambience
    const L = (n, d, r, tau) => new Loop(this, n, d, r, tau), W = g.world, S = .5;
    g.far = L('pink', F('highpass', 240, .5, g.farLP = F('lowpass', 1700, .4, W)), .92, S);
    g.patA = L('patterLight', W, 1, S); g.patB = L('patterHeavy', W, 1, S); g.patC = L('patterHeavy', g.patLP = F('lowpass', 2400, .4, W), .71, S);
    g.roof = L('roof', W, 1, S); g.city = L('pink', F('lowpass', 300, .5, W), .6, 1.2);
    g.hush = L('pink', g.hushLP = F('lowpass', 620, .4, W), .6, S);
    g.wind = L('pink', g.windBP = F('bandpass', 420, .8, W), .8, .4); g.whis = L('pink', g.whisBP = F('bandpass', 980, 9, W), 1, .6);
    const pads = g.padLP = F('lowpass', 420, .4, W); g.p1 = L('padLow', pads, 1, 1.1); g.p2 = L('padMid', pads, 1, 1.4); g.p3 = L('padAir', pads, 1, 1.6);
    // car, panned gently by screen position
    g.carPan = this._pan(0); g.carPan.connect(W); const R = g.car = G(1, g.carPan); send(g.carPan, .035);
    g.engLP = F('lowpass', 1200, .7, F('highpass', 72, .6, R)); g.e1 = L('engSoft', g.engLP, .5); g.e2 = L('engLoad', g.engLP, .5);
    g.hiss = L('white', g.hissBP = F('bandpass', 2600, .55, R)); g.road = L('pink', F('lowpass', 420, .5, R), .8);
    g.silk = L('silk', g.silkA = F('bandpass', 1000, 1.5, R)); g.tear = L('silk', g.silkB = F('bandpass', 3200, 1.9, R), 1.21);
    g.spray = L('spray', g.sprayLP = F('lowpass', 5000, .4, R)); g.rust = L('rustle', F('bandpass', 3400, .45, R)); g.crun = L('crunch', g.crunLP = F('lowpass', 2600, .5, R));
    const f = (n, e = .03, tau = .08) => new Glide(n.frequency, n.frequency.value, e, tau);
    g.gl = { duckLP: f(g.duckLP, .01, .06), duck: new Glide(g.duck.gain, 1, .005, .06), slowLP: f(g.slowLP, .01, .1), bend: new Glide(g.bend.offset, 0, .01, .1), pan: new Glide(g.carPan.pan || G(0).gain, 0, .04, .09), farLP: f(g.farLP, .03, .5), patLP: f(g.patLP, .03, .5), hush: f(g.hushLP, .03, .9), wind: f(g.windBP, .02, .45), whis: f(g.whisBP, .02, .6), pad: f(g.padLP, .02, .9), eng: f(g.engLP), hiss: f(g.hissBP), silkA: f(g.silkA), silkB: f(g.silkB), spray: f(g.sprayLP), crun: f(g.crunLP) };
    // fixed places in the lot where water falls: [pan, level, reverb]
    g.lanes = [[-.85, .5, .5], [.7, .6, .4], [-.4, .9, .22], [.3, .8, .25], [.95, .4, .6], [-.1, 1, .15], [.5, .45, .6]].map(([x, v, s]) => { const p = this._pan(x), n = G(v, p); p.connect(W); send(p, s); return n; });
    this.g = g; this.live = 0; this._dripEnd = e => { this.live--; const s = e.target; s.disconnect(); s._g && s._g.disconnect(); s._g = null; };
    this._tone(c.currentTime);
  }
  _tone(t) {
    const g = this.g.gl, d = this.duckAmt, s = this.in.slowmo;
    g.duckLP.to(20000 * .021 ** d, t); g.duck.to(1 - .45 * d, t); g.slowLP.to(20000 * .055 ** s, t); g.bend.to(-950 * s, t); this.rateMul = 2 ** (-950 * s / 1200);
  }

  // ---------- every frame
  update(s, dt) {
    const I = this.in;
    if (s) for (let i = 0; i < KEYS.length; i++) { const k = KEYS[i], v = s[k]; if (typeof v === 'number' && v - v === 0) I[k] = clamp(v, k === 'x' ? -1 : 0, 1); }
    if (!this.g) return;
    if (!this.offline) { this._watch(); if (this.ctx.state !== 'running') { if (this.ran && this._wanted() && now() - this.kickAt > 2000) this._sync(); return; } this.ran = true; }
    this.acc += dt - dt === 0 ? clamp(dt, 0, .25) : 1 / 60;
    if (this.acc < STEP) return;
    const h = Math.min(this.acc, .1); this.acc = 0;
    try { this._control(this.ctx.currentTime, h); } catch (e) { this._oops(e); }
  }
  _control(t, h) {
    const g = this.g, L = g.gl, I = this.in, C = this.car, r = this.r, { speed, throttle, slip, heat, onWater, onFlowers, rain, snow, glow, wind, slowmo, engine: E } = I;
    this._tone(t); const m = this.rateMul, hang = 1 - .82 * slowmo;

    // rain: far bed, near patter that thickens, wet low patter, tin roof
    g.far.set(.3 * rain ** .8 * (1 - .4 * slowmo), .92 * m, t); L.farLP.to(1100 + 2400 * rain, t);
    g.patA.set(.62 * Math.min(1, rain * 2.2) * (1 - .35 * rain) * hang, m, t);
    g.patB.set(.34 * rain ** 1.6 * hang, m, t); g.patC.set(.3 * rain * rain * hang, .71 * m, t); L.patLP.to(1700 + 1500 * rain, t);
    g.roof.set(.42 * rain * hang * (.35 + .65 * E) * (1 - .55 * speed), m, t);
    // air
    this.windA = clamp(this.windA + (r() - .5) * 1.5 * Math.sqrt(h) - (this.windA - .5) * h * .5, 0, 1); this.windB = clamp(this.windB + (r() - .5) * 1.1 * Math.sqrt(h) - (this.windB - .4) * h * .4, 0, 1);
    g.city.set(.1 * (1 - .3 * snow), .6 * m, t); g.hush.set(.2 * snow * (.75 + .5 * this.windA), .6 * m, t); L.hush.to(480 + 380 * this.windA, t);
    g.wind.set(wind * (.12 + .75 * this.windA * this.windA), .8 * m, t); L.wind.to(250 + 620 * this.windA * (.4 + .6 * wind), t);
    g.whis.set(wind * wind * this.windB * this.windB * .5, m, t); L.whis.to(640 + 620 * this.windB, t);
    // warmth
    g.p1.set(.07 + .1 * glow, m, t); g.p2.set(.24 * clamp((glow - .08) / .8, 0, 1) ** 1.2, m, t); g.p3.set(.13 * clamp((glow - .4) / .6, 0, 1) ** 1.4, m, t); L.pad.to(360 + 2900 * glow ** 1.5, t);

    // engine: four short gears, a breath of slack on each change, revs that flare when the tail is out
    if (C.gear < 3 && speed > GEARS[C.gear + 1]) { C.gear++; C.shift = .17; } else if (C.gear > 0 && speed < GEARS[C.gear] - .07) { C.gear--; C.shift = .07; }
    const lo = GEARS[C.gear] * .5, want = clamp((speed - lo) / (GEARS[C.gear + 1] - lo), 0, 1) * .82 + .13 * throttle + .2 * slip * throttle; C.shift -= h;
    C.rpm += (want - C.rpm) * (1 - Math.exp(-h / (want > C.rpm ? .1 : .15))); C.load += ((C.shift > 0 ? .05 : clamp(throttle * (.75 - .2 * speed) + .3 * slip, 0, 1)) - C.load) * (1 - Math.exp(-h / .06));
    const rate = (.5 + 1.35 * C.rpm) * (1 + .03 * (this.windB - .5)) * m;
    g.e1.set(E * .34 * (1 - .6 * C.load) * (1 - .25 * C.rpm), rate, t); g.e2.set(E * .36 * C.load * (.65 + .35 * C.rpm), rate, t); L.eng.to(650 + 800 * C.rpm + 1700 * C.load, t);
    // tyres
    const wet = Math.max(rain > 0 ? .35 + .65 * rain : 0, onWater) * (1 - .7 * snow), roll = E * speed ** 1.35, slide = E * slip ** 1.25 * Math.min(1, .25 + speed) * (1 - .45 * snow);
    g.hiss.set(roll * (.03 + .24 * wet) * (1 + .5 * slip), m, t); L.hiss.to(1700 + 2600 * speed + 900 * heat, t); g.road.set(roll * .16, .8 * m, t);
    g.silk.set(slide * .85, (.85 + .3 * heat) * m, t); L.silkA.to(620 + 520 * speed + 1250 * heat, t);
    g.tear.set(slide * (.24 + .5 * heat), (1.05 + .4 * heat) * m, t); L.silkB.to(2300 + 900 * speed + 3600 * heat, t);
    g.spray.set(E * onWater * Math.min(1, speed * 1.5) * (.55 + .4 * slip), (.8 + .3 * speed) * m, t); L.spray.to(1800 + 4800 * speed, t);
    g.rust.set(E * onFlowers * Math.min(1, speed * 1.8) * .62, (.75 + .4 * speed) * m, t);
    g.crun.set(E * snow * Math.min(1, speed * 1.4) * (.5 + .5 * slip), (.7 + .5 * speed) * m, t); L.crun.to(1500 + 2200 * speed + 1200 * slip, t);
    L.pan.to(I.x * .55, t);

    // single drops, each from its own place
    if (rain > .02 && hang > .3) {
      const every = 1 / (1.5 + 8 * rain); let guard = 4;
      for (this.dripT -= h * hang; this.dripT <= 0 && guard--; this.dripT -= Math.log(1 - .98 * r()) * every) { const z = r(), dull = r() < .3; this._drop(DRIPS[dull ? 7 + (r() * 3 | 0) : r() * 7 | 0], r() * 6 | 0, (.05 + .3 * z * z * z) * (.6 + .4 * rain), .75 + .7 * r(), t + r() * h); }
      if ((this.gutter -= h * hang) < 0) { this.gutter = .62 + .5 * r(); this._drop(DRIPS[r() * 3 | 0], 6, .13 + .07 * r(), .7 + .08 * r(), t + r() * h); }
    }
    if (snow > .02 && (this.sparkT -= h * hang * snow) < 0) { this.sparkT = .12 - Math.log(1 - .98 * r()) * .42; this._drop(TINGS[r() * 4 | 0], r() * 7 | 0, .02 + .05 * r() * r(), 1.3 + 1.1 * r(), t + r() * h); }
    if (rain > .55 && (this.farT -= h) < 0) { this.farT = 45 + 70 * r(); this.play('thunder', { power: .1 + .25 * r(), pan: r() * 1.4 - .7, gain: .5 }); }
    if ((this.passT -= h) < 0) { this.passT = 22 + 34 * r(); this.play('_pass'); }
  }
  _drop(name, lane, gain, rate, t) {
    if (this.live > 11) return; const c = this.ctx, s = c.createBufferSource(), n = s._g = c.createGain();
    s.buffer = this._buf(name); s.playbackRate.value = rate * this.rateMul; n.gain.value = gain; s.connect(n); n.connect(this.g.lanes[lane]); s.onended = this._dripEnd; this.live++; s.start(t);
  }

  // ---------- one-shots
  play(name, o) {
    const g = this.g, S = Object.prototype.hasOwnProperty.call(SHOTS, name) ? SHOTS[name] : null; if (!g || !S) return;
    const c = this.ctx; if (!this.offline && (!this._wanted() || (c.state !== 'running' && now() - this.kickAt > 500))) return;
    let v = null;
    try {
      const num = (x, d) => typeof x === 'number' && x - x === 0 ? x : d, t0 = c.currentTime + .004, last = this.last[name] ?? -9; let t = t0;
      if (t < last + S.gap) { if (name !== 'catch' || last + S.gap - t0 > .28) return; t = last + S.gap; } // a handful of fireflies becomes a run of pops
      let same = 0, all = 0, oldSame = null, old = null;
      for (const x of this.voices) if (!x.dying) { all++; old ||= x; if (x.name === name) { same++; oldSame ||= x; } }
      if (same >= S.cap) oldSame.kill(); else if (all >= MAX_VOICES) old.kill();
      const p = clamp(num(o?.power, .6), 0, 1); this.last[name] = t;
      v = new Voice(this, name, t, { pan: clamp(num(o?.pan, 0), -1, 1) * .8, gain: db(S.db) * clamp(num(o?.gain, 1), 0, 2), send: S.send, bus: S.ui ? g.ui : S.amb ? g.world : g.fx });
      this.voices.push(v); S.f(v, { p, n: clamp(num(o?.n, 0), 0, 999), r: this.r });
      if (S.dip) { const d = g.dip.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - S.dip * (.45 + .55 * p), t, .06); d.setTargetAtTime(1, t + (S.hold ?? .25 + .35 * p), .5); }
    } catch (e) { if (v) { for (const s of v.srcs) try { s.stop(); } catch {} v.free(); } this._oops(e); }
  }
  _freed(v) { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); }
}
const GEARS = [0, .2, .44, .7, 1.02], DRIPS = Array.from({ length: 10 }, (_, i) => 'drip' + i), TINGS = Array.from({ length: 4 }, (_, i) => 'ting' + i);
Audio.SOUNDS = Object.keys(SHOTS).filter(k => k[0] !== '_'); Audio.HEART_PEAK = 3.3; Audio.FREEZE_HOLD = .95;
