// All the sound in Soft Green, made on the spot: cloth, grass, wind and small creatures. No samples, no music.
import { X0, Z0, CELL, NX, NZ, clamp, mix, smooth } from './world.js';

const TAU = Math.PI * 2;
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// how each surface sounds under a rolling ball: [grain level, grain pitch, grain rate, brush level, brush pitch, body level]
const ROLL = { grass: [0.5, 2300, 1, 0.34, 1150, 0.5], moss: [0.16, 1100, 0.7, 0.42, 620, 0.62], clover: [0.8, 2900, 1.25, 0.2, 1500, 0.42], wheat: [0.95, 3300, 0.82, 0.5, 2300, 0.22], satin: [0.03, 2000, 0.9, 0.44, 2500, 0.26] };
const SURFACE = ['moss', 'clover', 'wheat', 'satin'];
// loudness of each sound, matched by ear and by meter (loudest 50 ms): shots about -16 dB, the interface -22, Nod -19
const LEVEL = { press: 1.17, release: 0.66, slip: 1.35, land: 1.18, tok: 2.30, boing: 0.89, puff: 1.30, splash: 1.11, back: 0.85, tunnel: 0.71, sink: 1.31, home: 0.96, bloom: 0.66, 'ui-tap': 1.74, 'ui-sew': 1.51, 'ui-petal': 1.44, 'ui-open': 0.67, 'ui-close': 0.59, 'ui-unlock': 1.07, 'nod-wake': 0.43, 'nod-whee': 0.86, 'nod-oof': 1.51, 'nod-yawn': 1.03, 'nod-happy': 0.92, 'nod-sigh': 1 };
const bell = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));

export class Sound {
  /** Pass a context (an OfflineAudioContext, say) to render without a page; otherwise unlock() makes one on the first touch. */
  constructor({ ctx = null, seed = 0 } = {}) {
    this.R = dice(seed || (Date.now() & 0xffffff)); this.muted = false; this.ctx = null; this.last = {}; this.clock = {}; this.tick = 0; this.tens = 0; this.gustPhase = this.R() * 100; this.offline = !!ctx; this.lv = 1;
    if (ctx) this.build(ctx);
    else if (typeof document !== 'undefined') {
      const wake = () => { if (this.ctx) this.wake(); };
      for (const t of ['pointerdown', 'pointerup', 'touchend', 'keydown']) addEventListener(t, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) { this.away = true; this.ctx.suspend?.().catch(() => {}); } else { this.away = false; this.wake(); } });
      addEventListener('pageshow', wake);
    }
  }
  unlock() {                                                                        // call from a real touch or key press
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}
      try { this.build(new AC({ latencyHint: 'interactive' })); } catch { return; }
      const b = this.ctx.createBufferSource(); b.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate); b.connect(this.ctx.destination); b.start();   // iOS wants to hear something first
    }
    this.wake();
  }
  wake() { const c = this.ctx; if (!c || this.offline || this.muted || this.away || c.state === 'running' || c.state === 'closed') return; c.resume().catch(() => {}); }   // 'suspended' or iOS 'interrupted'
  get live() { return !!this.ctx && !this.muted && (this.offline || this.ctx.state === 'running'); }
  setMuted(b) {
    this.muted = !!b; const c = this.ctx; if (!c) return; clearTimeout(this.sleepy);
    this.out.gain.cancelScheduledValues(c.currentTime); this.out.gain.setTargetAtTime(b ? 0 : 1, c.currentTime, 0.05);
    if (b) { if (!this.offline) this.sleepy = setTimeout(() => this.muted && c.suspend().catch(() => {}), 400); } else this.wake();
  }

  // ---------- the desk ----------
  build(ctx) {
    this.ctx = ctx; const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; }, f = (type, freq, q = 0.7, gain = 0) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = freq; n.Q.value = q; n.gain.value = gain; return n; };
    this.mk = { g, f };
    this.out = g(this.muted ? 0 : 1); const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -13; limit.knee.value = 9; limit.ratio.value = 9; limit.attack.value = 0.004; limit.release.value = 0.18;
    const clip = ctx.createWaveShaper(), curve = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.22 * Math.tanh((a - 0.7) / 0.22)); } clip.curve = curve;   // a last soft ceiling at about -0.7 dB
    const rumble = f('highpass', 95), warm = f('peaking', 240, 0.7, 1.6), air = f('highshelf', 6200, 0.7, -3.5);
    this.master = g(0.5); this.master.connect(rumble).connect(warm).connect(air).connect(limit).connect(clip).connect(this.out).connect(ctx.destination);
    this.fx = g(1); this.fx.connect(this.master); this.wet = g(0.5); const rev = ctx.createConvolver(); rev.normalize = false; rev.buffer = this.outdoors(); this.wet.connect(rev).connect(this.master);
    this.amb = g(1); this.breath = f('lowpass', 14000, 0.5); this.amb.connect(this.breath).connect(this.master); this.ambWet = g(0.6); this.ambWet.connect(this.wet);
    this.noise = { white: this.fill(2, () => { const R = this.R; return () => R() * 2 - 1; }), pink: this.fill(5, pinkish), brown: this.fill(5, brownish), grass: this.grains(3.2, 760, 0.0022, 0.009), creak: this.creaks(4.7) };
    // the roll: grains for blades, a brush for cloth, a low body so it lives on a phone speaker
    const loop = (buffer, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate; s.start(0, this.R() * buffer.duration); return s; };
    const chain = (src, ...nodes) => { nodes.reduce((a, b) => (a.connect(b), b), src); return nodes.at(-1); };
    const r = (this.roll = { grain: loop(this.noise.grass), grainF: f('bandpass', 2300, 0.8), grainG: g(0), brush: loop(this.noise.pink), brushF: f('bandpass', 1100, 0.6), brushG: g(0), body: loop(this.noise.brown), bodyF: f('bandpass', 210, 0.8), bodyG: g(0) });
    chain(r.grain, r.grainF, r.grainG, this.fx); chain(r.brush, r.brushF, r.brushG, this.fx); chain(r.body, r.bodyF, r.bodyG, this.fx);
    const p = (this.pull = { creak: loop(this.noise.creak), creakF: f('lowpass', 1500, 0.8), creakG: g(0), strain: loop(this.noise.pink, 0.8), strainF: f('bandpass', 300, 2.2), strainG: g(0), hush: loop(this.noise.brown), hushF: f('lowpass', 330, 0.6), hushG: g(0) });
    chain(p.creak, p.creakF, p.creakG, this.fx); chain(p.strain, p.strainF, p.strainG, this.fx); chain(p.hush, p.hushF, p.hushG, this.fx);
    const a = (this.air = { wind: loop(this.noise.pink, 0.7), windF: f('lowpass', 420, 0.6), windG: g(0), leaf: loop(this.noise.pink, 1.1), leafF: f('bandpass', 1700, 0.5), leafG: g(0), cricket: loop(this.crickets()), cricketG: g(0), lap: loop(this.noise.brown, 1.3), lapF: f('bandpass', 420, 0.7), lapG: g(0) });
    chain(a.wind, a.windF, a.windG, this.amb); chain(a.leaf, a.leafF, a.leafG, this.amb); chain(a.cricket, a.cricketG, this.amb); a.cricketG.connect(this.ambWet); chain(a.lap, a.lapF, a.lapG, this.amb);
    ctx.onstatechange = () => { if (ctx.state === 'interrupted') this.cut = true; };
  }
  fill(secs, make) {                                                                // a loopable mono buffer with a crossfaded join
    const n = secs * this.ctx.sampleRate | 0, x = 4096, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0), next = make(this.R), raw = new Float32Array(n + x); let peak = 0;
    for (let i = 0; i < n + x; i++) raw[i] = next(); for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * Math.sqrt(i / x) + raw[n + i] * Math.sqrt(1 - i / x) : raw[i];
    let sum = 0; for (let i = 0; i < n; i++) sum += d[i] * d[i]; const k = 0.25 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) { d[i] *= k; peak = Math.max(peak, Math.abs(d[i])); } return b;
  }
  grains(secs, rate, short, long) {                                                 // blades of grass brushing past, thousands of tiny ticks
    const sr = this.ctx.sampleRate, n = secs * sr | 0, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0), R = this.R; let sum = 0;
    for (let k = 0; k < secs * rate; k++) { const at = R() * n | 0, len = mix(short, long, R() * R()) * sr | 0, amp = 0.25 + R() ** 3, f = (1200 + R() * 3800) / sr * TAU, ph = R() * TAU; for (let i = 0; i < len; i++) { const e = (1 - i / len) ** 2 * Math.min(1, i / 14); d[(at + i) % n] += (Math.sin(ph + f * i) * 0.6 + (R() * 2 - 1) * 0.7) * e * amp; } }
    for (let i = 0; i < n; i++) sum += d[i] * d[i]; const k = 0.2 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= k; return b;
  }
  creaks(secs) {                                                                    // threads catching and letting go
    const sr = this.ctx.sampleRate, n = secs * sr | 0, b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0), R = this.R; let at = 0, sum = 0;
    while (at < n) { const calm = Math.sin(at / n * TAU * 3) * 0.5 + 0.5, amp = (0.25 + R() * 0.75) * (0.35 + calm * 0.65), f1 = (300 + R() * 130) / sr * TAU, f2 = (640 + R() * 240) / sr * TAU, len = sr * 0.034 | 0; for (let i = 0; i < len; i++) { const e = Math.exp(-i / (sr * 0.0075)) * Math.min(1, i / 40); d[(at + i) % n] += (Math.sin(f1 * i) * 0.7 + Math.sin(f2 * i) * 0.35 + (R() - 0.5) * 0.7) * e * amp; } at += (0.012 + R() * R() * 0.07) * sr | 0; }
    for (let i = 0; i < n; i++) sum += d[i] * d[i]; const k = 0.16 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) d[i] *= k; return b;
  }
  crickets() {                                                                      // five of them, near and far, each on his own clock
    const sr = this.ctx.sampleRate, secs = 9, n = secs * sr, b = this.ctx.createBuffer(2, n, sr), L = b.getChannelData(0), Rt = b.getChannelData(1), R = this.R;
    for (const [f, per, pulses, amp, pan] of [[4150, 0.62, 3, 0.055, 0.25], [4480, 0.75, 4, 0.04, 0.8], [3920, 0.9, 3, 0.03, 0.55], [4700, 0.5, 2, 0.018, 0.1], [4300, 1.125, 5, 0.022, 0.9]]) {
      const turns = Math.round(secs / per); for (let c = 0; c < turns; c++) { if (R() < 0.12) continue; const at = (c * secs / turns + R() * 0.02) * sr; for (let p = 0; p < pulses; p++) { const s = at + p * 0.034 * sr | 0, len = 0.022 * sr | 0, w = f * (1 + (R() - 0.5) * 0.006) / sr * TAU, v = amp * (0.7 + p * 0.12); for (let i = 0; i < len; i++) { const e = Math.sin(Math.PI * i / len) ** 2 * v * Math.sin(w * i), k = (s + i) % n; L[k] += e * Math.cos(pan * 1.57); Rt[k] += e * Math.sin(pan * 1.57); } } }
    }
    return b;
  }
  outdoors() {                                                                      // a garden: a few soft returns off hedges, then not much
    const sr = this.ctx.sampleRate, n = sr * 1.15 | 0, b = this.ctx.createBuffer(2, n, sr), R = this.R;
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let low = 0; for (let k = 0; k < 16; k++) { const at = (0.011 + R() ** 1.4 * 0.19) * sr | 0, a = 0.2 * Math.exp(-at / sr * 9) * (R() < 0.5 ? -1 : 1); for (let i = 0; i < 90; i++) d[at + i] += a * Math.sin(Math.PI * i / 90) * 0.3; }
      for (let i = 0; i < n; i++) { const t = i / sr; low += ((R() * 2 - 1) - low) * mix(0.42, 0.07, Math.min(1, t * 1.6)); d[i] += low * Math.exp(-t * 6.2) * Math.min(1, t * 60) * 0.075; } }
    return b;
  }

  // ---------- two building blocks: a tone that bends, and a breath of noise that moves ----------
  dest(pan = 0, wet = 0.25, bus = this.fx) {
    const { ctx } = this, g = ctx.createGain(); g.gain.value = this.lv; let n = g; if (pan && ctx.createStereoPanner) { n = ctx.createStereoPanner(); n.pan.value = clamp(pan, -0.8, 0.8); g.connect(n); } n.connect(bus);
    if (wet) { const w = ctx.createGain(); w.gain.value = wet; n.connect(w).connect(this.wet); } return g;
  }
  env(param, t, peak, attack, dur, hold = 0) {                                       // soft on, natural fall, always lands on silence; only ramps, so every browser agrees
    attack = Math.max(0.0025, attack); peak = Math.max(1e-5, peak); const top = t + attack, end = Math.max(top + hold + 0.012, t + dur); param.setValueAtTime(0, t); param.linearRampToValueAtTime(peak, top); if (hold) param.setValueAtTime(peak, top + hold);
    const mid = top + hold + (end - top - hold) * 0.62; param.exponentialRampToValueAtTime(peak * 0.13, mid); param.exponentialRampToValueAtTime(peak * 0.006, end); param.linearRampToValueAtTime(0, end + 0.03);
  }
  tone(to, t, f, dur, gain, { type = 'sine', attack = 0.004, bend = dur * 0.6, hold = 0 } = {}) {      // f: one pitch, or a list to glide through over `bend`
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), list = [].concat(f); o.type = type; o.frequency.setValueAtTime(list[0], t); for (let i = 1; i < list.length; i++) o.frequency.exponentialRampToValueAtTime(list[i], t + bend * i / (list.length - 1));
    this.env(g.gain, t, gain * 0.55, attack, dur, hold); o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.08); return o;
  }
  puffOf(to, t, buf, f, dur, gain, { type = 'bandpass', q = 0.8, attack = 0.008, rate = 1, hold = 0, bend = dur } = {}) {
    const s = this.ctx.createBufferSource(), k = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), list = [].concat(f), b = this.noise[buf]; s.buffer = b; s.loop = true; s.playbackRate.value = rate; k.type = type; k.Q.value = q;
    k.frequency.setValueAtTime(list[0], t); for (let i = 1; i < list.length; i++) k.frequency.exponentialRampToValueAtTime(list[i], t + bend * i / (list.length - 1)); this.env(g.gain, t, gain * 2.3, attack, dur, hold); s.connect(k).connect(g).connect(to); s.start(t, this.R() * (b.duration - 0.1)); s.stop(t + dur + 0.08); return g;
  }
  knock(to, t, modes, gain, decay) { for (const [f, a, d = 1] of modes) this.tone(to, t, [f * 1.012, f], decay * d, gain * a, { attack: 0.0025, bend: 0.02 }); }
  vary(v, by = 0.1) { return v * (1 + (this.R() * 2 - 1) * by); }
  ok(key, gap) { if (!this.live) return false; const t = this.ctx.currentTime; if (this.last[key] != null && t - this.last[key] < gap) return false; this.last[key] = t; return true; }

  // ---------- things that happen ----------
  event(e, course) {
    const type = e.type, p = clamp(e.power ?? 0.6, 0, 1); if (type === 'rest' || !this.ok(type, type === 'land' || type === 'tok' ? 0.05 : 0.025)) return;
    this.lv = LEVEL[type] ?? 1; const t = this.ctx.currentTime + 0.003, v = (n, by) => this.vary(n, by), R = this.R, land = typeof innerWidth !== 'undefined' && innerWidth > innerHeight, pan = clamp(land ? -(e.z || 0) / 16 : (e.x || 0) / 9, -0.55, 0.55), on = (w = 0.25) => this.dest(pan, w), under = course?.mat ? this.under(course, e.x || 0, e.z || 0) : 'grass';
    switch (type) {
      case 'press': { const o = on(0.2), k = v(1, 0.11);                             // a finger into a pillow
        this.tone(o, t, [325 * k, 190 * k, 152 * k], 0.3, 0.5, { attack: 0.012, bend: 0.2 }); this.tone(o, t, [520 * k, 290 * k], 0.15, 0.12, { type: 'triangle', attack: 0.01 });
        this.puffOf(o, t, 'pink', [1000 * k, 260], v(0.26), 0.62, { type: 'lowpass', q: 0.5, attack: 0.016 }); this.puffOf(o, t + 0.012, 'grass', v(under === 'moss' ? 1100 : 2100), 0.15, under === 'satin' ? 0.05 : 0.17, { attack: 0.012 }); break; }
      case 'release': { const o = on(0.3), k = v(1, 0.08);                           // cloth let go, then the lawn blooms back up
        this.puffOf(o, t, 'pink', [520 * k, 2100 * k, 760], 0.17 + p * 0.1, 0.34 + p * 0.5, { q: 1.1, attack: 0.022 }); this.puffOf(o, t + 0.075 + p * 0.03, 'pink', [900, 340], 0.16, 0.16 + p * 0.3, { attack: 0.02 });
        this.tone(o, t + 0.01, [158 * k, 262 * k, 205 * k], 0.24 + p * 0.3, 0.1 + p * 0.42, { attack: 0.022 }); this.puffOf(o, t + 0.05, 'grass', [1500, 2900], 0.3 + p * 0.3, 0.05 + p * 0.14, { attack: 0.06 }); break; }
      case 'slip': { const o = on(0.35), k = v(1);                                   // the grass gets away
        this.puffOf(o, t, 'pink', [700 * k, 2600 * k], 0.08, 0.5, { q: 1.3, attack: 0.03, hold: 0.02 }); this.puffOf(o, t + 0.062, 'white', [2300 * k, 1100], 0.05, 0.5, { q: 0.7, attack: 0.0025 }); this.tone(o, t + 0.062, [400 * k, 205 * k], 0.14, 0.42, { attack: 0.003, bend: 0.06 });
        this.puffOf(o, t + 0.08, 'pink', [1500, 420], 0.34, 0.34, { attack: 0.02 }); this.puffOf(o, t + 0.09, 'grass', [2600, 1500], 0.4, 0.16, { attack: 0.03 }); break; }
      case 'land': { if (p < 0.04) break; const o = on(0.2), k = v(1), s = under === 'moss' ? 0.75 : 1; this.tone(o, t, [320 * k * s, 180 * k * s], 0.13 + p * 0.12, 0.12 + p * 0.46, { attack: 0.005, bend: 0.1 }); this.puffOf(o, t, 'pink', [900 * s, 300], 0.1 + p * 0.1, 0.12 + p * 0.42, { type: 'lowpass', attack: 0.006 }); this.puffOf(o, t + 0.01, 'grass', under === 'wheat' ? 3200 : 2100, 0.13 + p * 0.14, (under === 'satin' ? 0.03 : 0.06) + p * 0.14, { attack: 0.01 }); break; }
      case 'tok': { const o = on(0.42), k = v(1, 0.07), a = 0.14 + p * 0.36; this.knock(o, t, [[610 * k, 0.85], [1130 * k, 0.62, 0.8], [1890 * k, 0.36, 0.55], [2870 * k, 0.15, 0.4]], a, 0.105); this.tone(o, t, [290 * k, 215 * k], 0.09, a * 0.8, { attack: 0.003 }); this.puffOf(o, t, 'white', 2100, 0.022, a * 0.5, { q: 0.6, attack: 0.0025 }); break; }
      case 'boing': { const o = on(0.3), k = v(1, 0.1), w = this.ctx.createOscillator(), wg = this.ctx.createGain(); this.tone(o, t, [300 * k, 170 * k], 0.09, 0.3, { bend: 0.05 });          // a fat rubbery cap
        const a = this.tone(o, t + 0.02, [165 * k, 390 * k, 290 * k], 0.62, 0.42, { attack: 0.012, bend: 0.2 }), b = this.tone(o, t + 0.02, [330 * k, 780 * k, 580 * k], 0.36, 0.11, { type: 'triangle', attack: 0.012, bend: 0.2 });
        w.frequency.setValueAtTime(17, t); w.frequency.linearRampToValueAtTime(11, t + 0.6); wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(300, t + 0.09); wg.gain.setTargetAtTime(0, t + 0.1, 0.14); w.connect(wg); wg.connect(a.detune); wg.connect(b.detune); w.start(t); w.stop(t + 0.75); this.puffOf(o, t, 'pink', [700, 1500], 0.12, 0.2, { attack: 0.006 }); break; }
      case 'puff': { const o = on(0.55); this.tone(o, t, [v(250), 400], 0.1, 0.2, { attack: 0.008 }); this.puffOf(o, t, 'pink', [900, 3000, 4200], 0.62, 0.42, { q: 0.6, attack: 0.03 }); this.puffOf(o, t + 0.03, 'grass', [3000, 4800], 0.5, 0.14, { attack: 0.05 });   // seeds away
        for (let i = 0; i < 9; i++) { const f = 2300 + R() * 3300; this.tone(o, t + 0.05 + R() * 0.48, [f, f * (0.94 + R() * 0.1)], 0.07 + R() * 0.09, 0.012 + R() * 0.017, { attack: 0.005 }); } break; }
      case 'splash': { const o = on(0.4), k = v(1); this.tone(o, t, [420 * k, 220 * k], 0.11, 0.42, { attack: 0.004, bend: 0.06 }); this.tone(o, t + 0.055, [260 * k, 820 * k], 0.12, 0.4, { attack: 0.01, bend: 0.1 }); this.puffOf(o, t, 'pink', [2400, 620], 0.42, 0.26 + p * 0.3, { type: 'lowpass', attack: 0.008 }); this.puffOf(o, t + 0.12, 'pink', [900, 380], 0.6, 0.2, { attack: 0.08 });
        for (let i = 0; i < 6; i++) { const f = 560 + R() * 900; this.tone(o, t + 0.2 + i * 0.075 + R() * 0.07, [f, f * 1.55], 0.06, 0.13 * (1 - i / 8), { attack: 0.004, bend: 0.045 }); } break; }
      case 'back': { const o = on(0.35); this.puffOf(o, t, 'pink', [380, 1300], 0.3, 0.26, { attack: 0.16 }); this.tone(o, t + 0.24, [300, 175], 0.2, 0.36, { attack: 0.01 }); this.puffOf(o, t + 0.24, 'pink', [800, 260], 0.2, 0.34, { type: 'lowpass', attack: 0.01 }); break; }
      case 'tunnel': { const o = on(0.6); for (const [f, a] of [[215, 1], [430, 0.7], [660, 0.42], [1080, 0.16]]) this.puffOf(o, t, 'pink', [f * 0.8, f * 1.28, f * 0.86], 1.0, 0.95 * a, { q: 7, attack: 0.14 }); for (let i = 0; i < 5; i++) this.knock(o, t + 0.1 + i * 0.13 + R() * 0.05, [[v(270, 0.12), 1], [v(530, 0.12), 0.35]], 0.13, 0.08); this.puffOf(o, t, 'pink', [1200, 300], 0.18, 0.34, { type: 'lowpass', attack: 0.01 }); break; }
      case 'sink': { const o = on(0.4); let at = t, gap = 0.128 + R() * 0.02, a = 0.42;                                                     // round the cup and down: tok, tok, tok-tok-tok
        for (let i = 0; i < 9; i++) { const k = v(1, 0.05) * (1 + i * 0.006); this.knock(o, at, [[372 * k, 1], [742 * k, 0.62, 0.8], [1290 * k, 0.32, 0.55], [2160 * k, 0.1, 0.4]], a, 0.12 - i * 0.004); this.puffOf(o, at, 'white', 1500, 0.018, a * 0.35, { attack: 0.0025, q: 0.6 }); at += gap; gap *= 0.75 + R() * 0.05; a *= 0.79; } this.tone(o, at + 0.02, [250, 172], 0.18, 0.24, { attack: 0.012 }); this.puffOf(o, t, 'brown', [420, 260], 0.7, 0.16, { q: 2, attack: 0.03 }); break; }
      case 'home': { const o = on(0.4); this.puffOf(o, t, 'creak', [900, 1250], 0.2, 0.22, { q: 1.5, attack: 0.05, rate: 1.7 });                // the smallest door in the world
        this.knock(o, t + 0.24, [[430, 0.9], [880, 0.5, 0.6], [1650, 0.18, 0.4]], 0.4, 0.085); this.tone(o, t + 0.24, [290, 185], 0.14, 0.4, { attack: 0.004 }); this.knock(o, t + 0.335, [[1240, 0.6, 0.5], [2050, 0.25, 0.4]], 0.17, 0.05); this.puffOf(o, t + 0.36, 'pink', [290, 430, 260], 1.9, 0.3, { q: 0.6, attack: 0.5 }); this.voice('sigh', t + 0.6); break; }
      case 'bloom': { const o = this.dest(0, 0.5); this.puffOf(o, t, 'grass', [1100, 2500, 3500, 2200], 1.55, 0.36, { q: 0.55, attack: 0.55, bend: 1.4 }); this.puffOf(o, t, 'pink', [300, 760, 420], 1.6, 0.42, { q: 0.7, attack: 0.5, bend: 1.4 });           // a ring of flowers opening outwards
        for (let i = 0; i < 34; i++) { const u = (i + R()) / 34, f = 380 + R() * 700, q = this.dest((R() - 0.5) * 1.1 * u, 0.4); this.tone(q, t + 0.08 + u * 1.3, [f * 0.72, f], 0.05, (0.035 + R() * 0.05) * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.2)), { attack: 0.006, bend: 0.03 }); } break; }
    }
  }
  under(course, x, z) { const n = (clamp(Math.round((z - Z0) / CELL), 0, NZ - 1) * NX + clamp(Math.round((x - X0) / CELL), 0, NX - 1)) * 4; for (let k = 0; k < 4; k++) if (course.mat[n + k] > 0.5) return SURFACE[k]; return 'grass'; }

  ui(kind) {
    if (!this.ok('ui-' + kind, 0.04)) return; this.lv = LEVEL['ui-' + kind] ?? 1; const t = this.ctx.currentTime + 0.003, o = this.dest(0, 0.12), k = this.vary(1, 0.06), R = this.R;
    switch (kind) {
      case 'tap': this.tone(o, t, [290 * k, 185 * k], 0.085, 0.36, { attack: 0.004, bend: 0.04 }); this.puffOf(o, t, 'pink', [1300, 500], 0.06, 0.32, { type: 'lowpass', attack: 0.003 }); break;
      case 'sew': this.knock(o, t, [[520 * k, 1], [1480 * k, 0.3, 0.5]], 0.17, 0.045); this.puffOf(o, t, 'white', 2600, 0.014, 0.12, { attack: 0.0025 }); this.puffOf(o, t + 0.045, 'grass', [1100 * k, 2700 * k], 0.25, 0.3, { q: 2, attack: 0.07 }); this.puffOf(o, t + 0.05, 'pink', [600 * k, 1500 * k], 0.24, 0.3, { q: 2.4, attack: 0.08 }); this.tone(o, t + 0.27, [240 * k, 170], 0.07, 0.2); break;
      case 'petal': this.tone(o, t, [230 * k, 400 * k], 0.13, 0.34, { attack: 0.012, bend: 0.07 }); this.puffOf(o, t, 'pink', [700, 2000], 0.2, 0.3, { attack: 0.022 }); this.puffOf(o, t + 0.03, 'grass', 3000, 0.16, 0.08, { attack: 0.03 }); break;
      case 'open': this.puffOf(o, t, 'pink', [340, 1500 * k, 700], 0.36, 0.48, { attack: 0.09 }); this.tone(o, t + 0.03, [190, 285], 0.24, 0.2, { attack: 0.05 }); this.puffOf(o, t + 0.2, 'pink', [800, 300], 0.13, 0.22, { type: 'lowpass', attack: 0.012 }); break;
      case 'close': this.puffOf(o, t, 'pink', [1350 * k, 380], 0.22, 0.42, { attack: 0.03 }); this.tone(o, t + 0.13, [300, 185], 0.14, 0.34, { attack: 0.008 }); this.puffOf(o, t + 0.13, 'pink', [620, 240], 0.13, 0.3, { type: 'lowpass', attack: 0.008 }); break;
      case 'unlock': [0, 0.11, 0.21].forEach((d, i) => { this.tone(o, t + d, [this.vary(270), this.vary(190)], 0.08, 0.32, { attack: 0.003, bend: 0.035 }); this.knock(o, t + d, [[this.vary(1150), 0.5]], 0.13, 0.04); }); this.puffOf(o, t + 0.28, 'pink', [420, 2100, 900], 0.55, 0.5, { attack: 0.13 }); this.puffOf(o, t + 0.34, 'grass', [2200, 4200], 0.6, 0.14, { attack: 0.14 }); for (let i = 0; i < 8; i++) this.tone(o, t + 0.42 + R() * 0.45, 2200 + R() * 2800, 0.09, 0.012, { attack: 0.006 }); break;
    }
  }

  // ---------- Nod ----------
  nod(kind) { if (this.ok('nod', 0.18)) this.voice(kind, this.ctx.currentTime + 0.01); }
  voice(kind, t) {                                                                  // a tiny throat: buzz and breath through two moving vowels
    const V = { // [seconds, pitches, first formants, second formants, level, breath, attack]
      wake: [0.46, [300, 330, 455], [300, 330, 420], [900, 1000, 1500], 0.5, 0.25, 0.07], whee: [0.62, [430, 760, 820, 640], [480, 760, 800, 640], [1500, 2300, 2400, 1900], 0.42, 0.3, 0.05],
      oof: [0.2, [390, 235], [560, 330], [950, 720], 0.6, 0.7, 0.012], yawn: [1.35, [290, 400, 480, 300, 205], [420, 820, 860, 560, 320], [1000, 1350, 1300, 1000, 760], 0.42, 1.0, 0.24],
      happy: [0.52, [355, 430, 375, 470, 400], [310, 340, 300, 360, 310], [950, 1200, 950, 1300, 950], 0.46, 0.18, 0.05], sigh: [1.05, [345, 330, 270, 195], [520, 660, 520, 330], [1050, 1150, 950, 760], 0.34, 1.25, 0.16],
    }[kind]; if (!V || !this.live) return;
    this.lv = LEVEL['nod-' + kind] ?? 1; const [dur, pitch, f1, f2, level, breath, attack] = V, { ctx } = this, k = this.vary(1, 0.07), o = this.dest(0, 0.3), src = ctx.createOscillator(), src2 = ctx.createOscillator(), amp = ctx.createGain(), wob = ctx.createOscillator(), wobG = ctx.createGain();
    const glide = (param, list, s = 1) => { param.setValueAtTime(list[0] * s, t); list.slice(1).forEach((v, i) => param.linearRampToValueAtTime(v * s, t + dur * (i + 1) / (list.length - 1))); };
    src.type = 'sawtooth'; src2.type = 'triangle'; glide(src.frequency, pitch, k); glide(src2.frequency, pitch, k); wob.frequency.value = 6.3; wobG.gain.value = 16; wob.connect(wobG); wobG.connect(src.detune); wobG.connect(src2.detune);
    const mm = kind === 'happy' ? [0, 1, 0.22, 1, 0] : null; if (mm) { amp.gain.setValueAtTime(0, t); mm.slice(1).forEach((v, i) => amp.gain.linearRampToValueAtTime(v * level, t + dur * [0.14, 0.42, 0.6, 1][i])); } else this.env(amp.gain, t, level, attack, dur, dur * 0.35);
    const air = ctx.createBufferSource(), airG = ctx.createGain(), sawG = ctx.createGain(), triG = ctx.createGain(); air.buffer = this.noise.pink; air.loop = true; airG.gain.value = breath * 0.75; sawG.gain.value = 0.26; triG.gain.value = 0.2; src.connect(sawG); src2.connect(triG).connect(amp); air.connect(airG);
    for (const [list, q, g] of [[f1, 5, 1], [f2, 8, 0.42]]) { const b = ctx.createBiquadFilter(), bg = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; glide(b.frequency, list); bg.gain.value = g * 1.9; sawG.connect(b); airG.connect(b); b.connect(bg).connect(amp); }
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3300; amp.connect(soft).connect(o); const end = t + dur + 0.12; for (const n of [src, src2, wob, air]) { n.start(t); n.stop(end); }
  }

  // ---------- every frame ----------
  update({ speed = 0, grounded = true, mat = -1, tension = 0, holding = false, t = 0, water = false, dt = 1 / 60 } = {}) {
    if (!this.live) return; this.tick += dt; if (this.tick < 0.03) return; const d = Math.min(0.2, this.tick), now = this.ctx.currentTime, set = (param, v, k) => { if (param._v === undefined || Math.abs(param._v - v) > Math.max(1e-4, Math.abs(v) * 0.01)) { param.setTargetAtTime(v, now, k); param._v = v; } }; this.tick = 0;
    const m = ROLL[SURFACE[typeof mat === 'string' ? SURFACE.indexOf(mat) : mat] || (typeof mat === 'string' && ROLL[mat] ? mat : 'grass')] || ROLL.grass, v = clamp(speed / 7, 0, 1), on = grounded ? v ** 0.9 : 0, r = this.roll, k = grounded ? 0.05 : 0.025;
    set(r.grainG.gain, on * m[0] * 0.42, k); set(r.grainF.frequency, m[1] * (0.7 + v * 0.65), 0.06); set(r.grain.playbackRate, m[2] * (0.45 + v * 0.95), 0.06); set(r.brushG.gain, on * m[3] * 0.62, k); set(r.brushF.frequency, m[4] * (0.65 + v * 0.8), 0.06); set(r.bodyG.gain, on * m[5] * 0.62, k); set(r.bodyF.frequency, 165 + v * 130, 0.08);
    const rate = Math.abs(tension - this.tens) / d; this.tens = tension; this.stir = mix(this.stir || 0, clamp(rate * 0.9, 0, 1), rate > (this.stir || 0) ? 0.6 : 0.12); const p = this.pull, x = tension ** 1.5;
    set(p.creakG.gain, x * (0.07 + this.stir * 0.75), 0.05); set(p.creak.playbackRate, 0.72 + tension * 0.75, 0.08); set(p.creakF.frequency, 900 + tension * 1500, 0.08); set(p.strainG.gain, x * (0.16 + this.stir * 0.5), 0.07); set(p.strainF.frequency, 240 + tension * 480, 0.08); set(p.hushG.gain, holding ? 0.085 : 0, holding ? 0.18 : 0.12); set(this.breath.frequency, holding ? 2600 : 14000, holding ? 0.25 : 0.5);
    this.ambience(d, t, water, set);
  }
  ambience(d, t, water, set) {
    this.lv = 1;
    this.gustPhase += d; const g = this.gustPhase, a = this.air, gust = clamp(0.42 + 0.34 * Math.sin(g * 0.31) + 0.24 * Math.sin(g * 0.173 + 2) + 0.16 * Math.sin(g * 0.83 + 1), 0, 1), day = 1 - smooth(0.72, 1, t);
    set(a.windG.gain, 0.042 + gust * gust * 0.14 * (0.6 + 0.4 * day), 0.35); set(a.windF.frequency, 300 + gust * 380, 0.4); set(a.leafG.gain, 0.006 + gust ** 3 * 0.055, 0.3); set(a.cricketG.gain, smooth(0.66, 0.98, t) * 0.95, 0.8);
    const lap = water ? clamp(0.5 + 0.5 * Math.sin(g * 1.25 + Math.sin(g * 0.41) * 2), 0, 1) ** 2 : 0; set(a.lapG.gain, water ? 0.03 + lap * 0.13 : 0, 0.18); set(a.lapF.frequency, 330 + lap * 330, 0.2);
    const wait = (key, rate, lo, hi, fn) => { if (rate <= 0.02) { this.clock[key] = undefined; return; } this.clock[key] ??= this.R() * hi * 0.6 + 0.4; this.clock[key] -= d * rate; if (this.clock[key] <= 0) { this.clock[key] = mix(lo, hi, this.R()); fn(); } };
    wait('bird', 1 - smooth(0.2, 0.62, t), 1.4, 6.5, () => this.bird()); wait('dove', bell(t, -0.1, 0.05, 0.45, 0.7), 14, 34, () => this.dove()); wait('bee', bell(t, 0.12, 0.3, 0.55, 0.68), 7, 19, () => this.bee()); wait('hopper', bell(t, 0.25, 0.4, 0.62, 0.76), 3, 10, () => this.hopper());
    wait('swift', bell(t, 0.52, 0.63, 0.76, 0.86), 5, 14, () => this.swift()); wait('owl', smooth(0.8, 0.92, t), 16, 38, () => this.owl()); wait('drip', water ? 1 : 0, 1.2, 5.5, () => { const o = this.dest((this.R() - 0.5) * 0.9, 0.5, this.amb), f = this.vary(520, 0.35), n = this.ctx.currentTime + 0.01; this.tone(o, n, [f, f * 1.5], 0.07, 0.05, { bend: 0.05 }); if (this.R() < 0.5) this.tone(o, n + 0.11, [f * 1.2, f * 1.8], 0.05, 0.03, { bend: 0.04 }); });
  }
  far(level, wet = 0.9) { const g = this.dest((this.R() - 0.5) * 1.5, wet, this.amb); g.gain.value = level * 3.4; return g; }
  bird() {                                                                          // no tune, just someone small being busy in a hedge
    const R = this.R, o = this.far(mix(0.35, 1, R())), kind = R(), base = 2500 + R() * 1500; let t = this.ctx.currentTime + 0.02;
    if (kind < 0.4) { const n = 2 + R() * 4 | 0, up = R() < 0.5; for (let i = 0; i < n; i++) { this.tone(o, t, up ? [base, base * 1.24, base * 1.1] : [base * 1.32, base * 0.94], 0.075, 0.042, { attack: 0.012, bend: 0.06 }); t += 0.13 + R() * 0.05; } }
    else if (kind < 0.75) { const n = 5 + R() * 7 | 0; for (let i = 0; i < n; i++) { const f = base * (0.85 + R() * 0.5), l = 0.03 + R() * 0.075; this.tone(o, t, [f, f * (0.82 + R() * 0.42)], l, 0.02 + R() * 0.022, { attack: 0.01, bend: l }); t += l + 0.012 + R() * 0.06; } }
    else { const w = this.ctx.createOscillator(), wg = this.ctx.createGain(), a = this.tone(o, t, [base * 0.9, base * 1.02, base * 0.86], 0.44, 0.032, { attack: 0.06, bend: 0.4 }); w.frequency.value = 26 + R() * 12; wg.gain.value = 170; w.connect(wg).connect(a.detune); w.start(t); w.stop(t + 0.55); }
  }
  dove() { const o = this.far(1, 1); let t = this.ctx.currentTime + 0.02; for (const [l, f, a] of [[0.2, 415, 0.5], [0.46, 455, 1], [0.34, 420, 0.8], [0.22, 412, 0.5], [0.24, 405, 0.4]]) { this.tone(o, t, [f * 0.93, f, f * 0.95], l, 0.02 * a, { attack: 0.05, bend: l, hold: l * 0.3 }); this.puffOf(o, t, 'pink', f * 1.05, l, 0.014 * a, { q: 5, attack: 0.05 }); t += l + 0.07; } }
  bee() {                                                                           // wanders past one ear and out of the other
    const { ctx, R } = this, t = ctx.currentTime + 0.02, dur = 3.4 + R() * 3, a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain(), side = R() < 0.5 ? -1 : 1, base = 178 + R() * 40; a.type = 'sawtooth'; b.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 780; f.Q.value = 0.8;
    for (const [o, k] of [[a, 1], [b, 1.013]]) { o.frequency.setValueAtTime(base * k * 1.05, t); for (let i = 1; i <= 9; i++) o.frequency.linearRampToValueAtTime(base * k * (1.05 - i * 0.012 + (R() - 0.5) * 0.07), t + dur * i / 9); o.connect(f); o.start(t); o.stop(t + dur + 0.05); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.008, t + dur * 0.25); g.gain.linearRampToValueAtTime(0.055, t + dur * 0.52); g.gain.linearRampToValueAtTime(0.007, t + dur * 0.78); g.gain.linearRampToValueAtTime(0, t + dur); if (p.pan) { p.pan.setValueAtTime(-0.75 * side, t); p.pan.linearRampToValueAtTime(0.75 * side, t + dur); } f.connect(g).connect(p).connect(this.amb);
  }
  hopper() { const o = this.far(0.8, 0.5), R = this.R, t = this.ctx.currentTime + 0.02, n = 8 + R() * 14 | 0; for (let i = 0; i < n; i++) this.puffOf(o, t + i * 0.052, 'white', 5200, 0.032, 0.085 * Math.sin(Math.PI * (i + 1) / (n + 1)), { q: 4, attack: 0.008 }); }
  swift() { const R = this.R, o = this.far(0.7, 1.3); let t = this.ctx.currentTime + 0.02; for (let i = 0, n = 1 + R() * 3 | 0; i < n; i++) { const f = 4300 + R() * 700, l = 0.34 + R() * 0.3, a = this.tone(o, t, [f * 0.93, f * 1.05, f * 0.88], l, 0.034, { attack: l * 0.4, bend: l }), w = this.ctx.createOscillator(), wg = this.ctx.createGain(); w.frequency.value = 58; wg.gain.value = 90; w.connect(wg).connect(a.detune); w.start(t); w.stop(t + l + 0.1); t += l * 0.6 + R() * 0.3; } }
  owl() { const o = this.far(1, 1.5), k = this.vary(1, 0.05); let t = this.ctx.currentTime + 0.02; for (const [gap, l, a] of [[0, 0.42, 0.8], [0.95, 0.16, 0.45], [0.24, 0.16, 0.5], [0.26, 0.72, 1]]) { t += gap; this.tone(o, t, [335 * k, 372 * k, 340 * k], l, 0.02 * a, { attack: 0.06, bend: l, hold: l * 0.35 }); this.puffOf(o, t, 'pink', 365 * k, l, 0.014 * a, { q: 6, attack: 0.07 }); } }
}
function pinkish(R) { let a = 0, b = 0, c = 0; return () => { const w = R() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; return a + b + c + w * 0.1848; }; }
function brownish(R) { let a = 0; return () => (a = a * 0.985 + (R() * 2 - 1) * 0.1); }
