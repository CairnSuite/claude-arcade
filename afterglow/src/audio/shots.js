// One-shots. Each recipe gets a Voice `v` and { p: power 0..1, n, r: random(), amb } and builds a short-lived node group.
// Times are seconds from the start of the voice. Every source is stopped and the group disconnects itself once all have ended.
const ok = x => Number.isFinite(x) ? x : 0;
const FLOOR = 1e-4;

// Linear breakpoints [t, v, t, v, ...]
export function lin(p, t, a) { p.setValueAtTime(ok(a[1]), t + a[0]); for (let i = 2; i < a.length; i += 2) p.linearRampToValueAtTime(ok(a[i + 1]), t + a[i]); }
// Exponential breakpoints, for pitch and cutoff
export function geo(p, t, a) { p.setValueAtTime(Math.max(FLOOR, ok(a[1])), t + a[0]); for (let i = 2; i < a.length; i += 2) p.exponentialRampToValueAtTime(Math.max(FLOOR, ok(a[i + 1])), t + a[i]); }
// Struck envelope: attack a, then d seconds to -60 dB, then exactly zero
export function hit(p, t, g, a, d) {
  g = Math.max(FLOOR * 10, ok(g)); p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a);
  p.exponentialRampToValueAtTime(g * .001, t + a + d); p.linearRampToValueAtTime(0, t + a + d + .006);
}

export class Voice {
  constructor(A, name, t, { pan = 0, gain = 1, send = .15, bus }) {
    const c = this.c = A.ctx; this.A = A; this.name = name; this.t = t; this.nodes = []; this.live = 0; this.dead = false; this.mul = A.rateMul; this.srcs = [];
    this.out = this.add(c.createGain()); this.out.gain.value = gain;
    this.pan = this.add(A._pan(pan)); this.out.connect(this.pan); this.pan.connect(bus);
    if (send > 0) { const s = this.add(c.createGain()); s.gain.value = send; this.pan.connect(s); s.connect(A.g.verb); }
    this.done = () => { if (--this.live <= 0) this.free(); };
  }
  add(n) { this.nodes.push(n); return n; }
  _src(s, at, dur) { s.onended = this.done; this.live++; this.srcs.push(s); s.start(this.t + at, ...(s._off != null ? [s._off] : [])); s.stop(this.t + at + dur + .02); return s; }
  gain(v = 1, dest = this.out) { const g = this.add(this.c.createGain()); g.gain.value = v; g.connect(dest); return g; }
  panner(x, dest = this.out) { const p = this.add(this.A._pan(x)); p.connect(dest); return p; }
  filt(type, f, q = .7, dest = this.out) { const b = this.add(this.c.createBiquadFilter()); b.type = type; b.frequency.value = Math.min(ok(f), this.c.sampleRate * .45); b.Q.value = q; b.connect(dest); return b; }
  // returns { f, a } = frequency and amplitude params; caller shapes a
  osc(type, f, at, dur, dest = this.out) {
    const o = this.add(this.c.createOscillator()), g = this.add(this.c.createGain()); o.type = type; o.frequency.setValueAtTime(ok(f), 0); g.gain.setValueAtTime(0, 0);
    this.A.g.bend.connect(o.detune); o.connect(g); g.connect(dest); this._src(o, at, dur); return { o, f: o.frequency, a: g.gain, t: this.t + at };
  }
  buf(name, at, dur, { rate = 1, dest = this.out, loop = false, off } = {}) {
    const b = this.A._buf(name), s = this.add(this.c.createBufferSource()), g = this.add(this.c.createGain());
    s.buffer = b; s.loop = loop; const q = rate * this.mul; s.playbackRate.setValueAtTime(q, 0); g.gain.setValueAtTime(0, 0);
    if (loop) s._off = (off ?? this.A.r()) * b.duration; else dur = Math.min(dur, b.duration / q);
    s.connect(g); g.connect(dest); this._src(s, at, dur); return { s, a: g.gain, rate: s.playbackRate, t: this.t + at, dur, q };
  }
  // strike a baked sample
  tap(name, at, g, { rate = 1, dest } = {}) { const b = this.buf(name, at, 9, { rate, dest }); b.a.setValueAtTime(g, 0); return b; }
  tone(type, f0, f1, tf, at, g, a, d, dest) { const o = this.osc(type, f0, at, a + d + .006, dest); geo(o.f, o.t, [0, f0, tf, f1]); hit(o.a, o.t, g, a, d); return o; }
  puff(at, g, a, d, dest, name = 'white') { const b = this.buf(name, at, a + d + .006, { dest, loop: true }); hit(b.a, b.t, g, a, d); return b; }
  // steal: short fade, then stop everything
  kill() { if (this.dead) return; const t = this.c.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .008); for (const s of this.srcs) try { s.stop(t + .06); } catch {} this.dying = true; }
  free() { if (this.dead) return; this.dead = true; try { for (const s of this.srcs) s.onended = null; for (const n of this.nodes) n.disconnect(); } catch {} this.A._freed(this); this.nodes.length = this.srcs.length = 0; }
}

const click = r => 'click' + (r() * 4 | 0), clack = r => 'clack' + (r() * 2 | 0), ting = r => 'ting' + (r() * 4 | 0), drip = r => 'drip' + (r() * 7 | 0);
const v1 = (r, k = .06) => 1 + (r() * 2 - 1) * k;

function glass(v, r, at, g, bright, dur = 2.6) {
  const lp = v.filt('lowpass', 1500, .5); geo(lp.frequency, v.t + at, [0, 1400, .25, 2600 + 8000 * bright, 1.3, 4200 + 5000 * bright, dur, 2200]);
  const b = v.buf('glass' + (r() * 2 | 0), at, dur, { rate: v1(r, .09), dest: lp }), e = b.dur; lin(b.a, b.t, [0, g, e * .6, g, e, 0]);
}
function thump(v, r, at, p, g) {
  const k = v1(r, .05), d = .5 + .75 * p;
  v.tone('sine', 132 * k, (55 - 9 * p) * k, .18, at, g * .8, .005, d);
  v.tone('triangle', 300 * k, 118 * k, .14, at, g * .5, .004, d * .55); // the part a phone speaker can carry
  const lp = v.filt('lowpass', 700, .6); geo(lp.frequency, v.t + at, [0, 1500, .12, 380, .6, 120]);
  v.puff(at, g * 1.7, .012, .45 + .35 * p, lp, 'pink');
}
// Noise band that travels. path = [t,f,...], amp = [t,g,...], pan = [t,x,...]
function whoosh(v, r, at, { path, amp, pan, q = 1.2, src = 'pink', rate = 1 }) {
  const dur = amp[amp.length - 2], pn = v.panner(0), bp = v.filt('bandpass', path[1], q, pn);
  geo(bp.frequency, v.t + at, path); if (pan && pn.pan) lin(pn.pan, v.t + at, pan);
  const b = v.buf(src, at, dur, { dest: bp, loop: true, rate }); lin(b.a, b.t, amp);
}
function buzz(v, at, dur, amp, f, hz = 120) { // mains buzz with a bright gas edge
  const bp = v.filt('bandpass', f, 1.1), lo = v.filt('lowpass', 500, .7), o = v.osc('sawtooth', hz, at, dur, bp), l = v.osc('square', hz, at, dur, lo);
  lin(o.a, o.t, amp); lin(l.a, l.t, amp.map((x, i) => i & 1 ? x * .12 : x));
}

// gain in dB (measured balance), send = reverb, cap = max copies at once, gap = min seconds between starts
export const SHOTS = {
  'near-miss': { db: -9.8, send: .12, cap: 2, gap: .12, f(v, { p, r }) {
    const d = r() < .5 ? 1 : -1, s = v1(r, .1); whoosh(v, r, 0, { path: [0, 700 * s, .13, 2600 * s, .42, 500 * s], amp: [0, 0, .12, .5 + .5 * p, .2, .35, .42, 0], pan: [0, -.6 * d, .42, .6 * d], q: 1.4, src: 'silk' });
    v.tone('sine', 210 * s, 120 * s, .25, .03, .12, .06, .25);
  } },
  close: { db: -8.5, send: .22, cap: 3, gap: .06, f(v, { p, r }) {
    const s = v1(r), d = r() < .5 ? 1 : -1, T = .34 + .24 * p, k = .62 + .62 * p;
    v.tap(click(r), 0, .7 * k, { rate: 1.1 * s }); v.tap(clack(r), .004, .4 * k, { rate: 1.35 * s });
    v.tone('triangle', 2100 * s, 520 * s, .018, 0, .4 * k, .001, .06); v.tone('sine', 210 * s, 92 * s, .06, .002, .4 * k, .002, .16);
    // the outline races once round your head
    whoosh(v, r, .02, { path: [0, 700, T * .8, 5600 * s, T, 7400 * s], amp: [0, 0, .03, .28 * k, T * .75, k, T, 0], pan: [0, 0, T * .25, .85 * d, T * .6, -.85 * d, T, 0], q: 2.6, src: 'silk' });
    v.tap(ting(r), T * .9, .22 + .1 * p, { rate: 1.15 * s });
  } },
  bloom: { db: -16.1, send: .3, cap: 4, gap: .05, dip: .35, f(v, { p, r }) {
    thump(v, r, 0, p, .5 + .5 * p);
    glass(v, r, .05, .3 + .5 * p, p, 1.5 + 1.3 * p);
    if (p > .55) glass(v, r, .2, .35 * p, p, 2.6);
    whoosh(v, r, .02, { path: [0, 500, .5 + .4 * p, 3800 + 3000 * p], amp: [0, 0, .12, .16 + .16 * p, .55 + .6 * p, 0], pan: [0, 0, .5, r() * 1.2 - .6], q: .8 });
  } },
  catch: { db: -13.1, send: .14, cap: 7, gap: .045, f(v, { p, n, r }) {
    const k = 1 + 1.75 * (1 - Math.exp(-n / 13)), f = 560 * k * v1(r, .025);
    v.tone('sine', f, f * 1.75, .055, 0, .7, .0025, .13); v.tone('sine', f * 2.02, f * 3.3, .04, .002, .2, .002, .07);
    v.tap(click(r), 0, .12, { rate: 1.6 }); v.tap(ting(r), .028, .1 + .05 * p, { rate: .8 + .28 * k * v1(r) });
  } },
  bouquet: { db: -15.7, send: .3, cap: 2, gap: .2, dip: .2, f(v, { p, n, r }) {
    const m = 5 + Math.round(9 * (n ? Math.min(1, n / 20) : p)); let t = 0; p = Math.max(p, Math.min(1, n / 25));
    for (let i = 0; i < m; i++) { const u = i / m, f = 620 * (1 + 1.3 * u) * v1(r, .12), pn = v.panner((r() * 2 - 1) * (1 - u * .7)); v.tone('sine', f, f * 1.6, .05, t, .3 + .3 * u, .003, .11, pn); t += .075 * (1 - .72 * u) * v1(r, .2); }
    thump(v, r, t, p * .4, .42); glass(v, r, t, .4 + .3 * p, .8, 2.3);
    const b = v.buf('rustle', t, .7, { loop: true, rate: 1.1 }); lin(b.a, b.t, [0, 0, .04, .9, .7, 0]);
  } },
  wake: { db: -14, send: .25, cap: 4, gap: .05, f(v, { p, r }) {
    const s = v1(r); v.tap(clack(r), 0, .4, { rate: 1.15 * s });
    const lp = v.filt('lowpass', 300, 1.5); geo(lp.frequency, v.t, [0, 220, .4, 1900 + 900 * p, 1.2, 260]);
    for (const [f, g] of [[98, .2], [98.9, .18], [196.6, .2]]) { const o = v.osc('sawtooth', f * s, .02, 1.3, lp); geo(o.f, o.t, [0, f * s * .72, .32, f * s]); lin(o.a, o.t, [0, 0, .3, g, .6, g * .6, 1.3, 0]); }
    whoosh(v, r, .02, { path: [0, 400, .4, 3200], amp: [0, 0, .32, .3, .75, 0], q: .9 });
    for (let i = 0; i < 3; i++) v.tap(ting(r), .27 + .13 * i + .05 * r(), .13, { rate: .8 + .5 * r(), dest: v.panner(r() * 1.4 - .7) });
  } },
  lamp: { db: -8.7, send: .2, cap: 5, gap: .05, f(v, { r }) {
    const s = v1(r); v.tap(clack(r), 0, .55, { rate: 1.3 * s }); v.tap(ting(r), .05, .28, { rate: .75 * s });
    buzz(v, .03, 1.15, [0, 0, .015, .24, .06, .03, .1, .26, .16, .07, .4, .14, 1.15, 0], 1500 * s);
    const lp = v.filt('lowpass', 900, .6), b = v.buf('pink', .05, .9, { dest: lp, loop: true }); lin(b.a, b.t, [0, 0, .12, .28, .9, 0]);
  } },
  neon: { db: -13.3, send: .22, cap: 2, gap: .2, f(v, { p, r }) {
    v.tap(clack(r), 0, .7, { rate: .85 }); let t = .05, a = [0, 0]; const N = 5 + (r() * 3 | 0);
    for (let i = 0; i < N; i++) { const on = .018 + .05 * r(), off = .025 + .1 * r() * (1 - i / N), g = .25 + .4 * r(); a.push(t, 0, t + .003, g, t + on, g * .8, t + on + .004, 0); v.tap(ting(r), t, .1 * g, { rate: 1.4 }); t += on + off + .008; }
    const L = t; a.push(L, 0, L + .006, .75, L + .09, .42, L + .55, .26, L + 1.35, 0); buzz(v, 0, L + 1.35, a, 2300 * v1(r));
    v.tap('clack0', L, .95, { rate: .72 * v1(r, .04) }); v.tone('sine', 120, 58, .1, L, .6, .003, .3);
    glass(v, r, L + .03, .18 + .1 * p, .7, 1.7);
  } },
  heartReady: { db: -14.6, send: .35, cap: 1, gap: 1, f(v, { r }) {
    for (const t of [0, 1.05]) { for (const [d, g] of [[0, .9], [.24, .62]]) { v.tone('sine', 104, 52, .12, t + d, g * .55, .012, .4); v.tone('triangle', 230, 124, .1, t + d, g * .5, .01, .26); } }
    whoosh(v, r, 0, { path: [0, 260, 1.9, 2600, 2.6, 900], amp: [0, 0, 1.7, .3, 2.6, 0], pan: [0, -.5, 2.6, .5], q: 1 });
    const g = v.buf('glassRev', .1, 1.7, { rate: 1.05 }); lin(g.a, g.t, [0, 0, .9, .16, g.dur - .1, .34, g.dur, 0]); glass(v, r, 1.62, .26, .7, 1.4);
  } },
  heartWake: { db: -18.2, send: .4, cap: 1, gap: 1, dip: .6, hold: 4.4, f(v, { p, r }) { // peaks at 3.3 s
    const P = 3.3, E = 5.6, lp = v.filt('lowpass', 250, .9); geo(lp.frequency, v.t, [0, 220, P * .7, 1100, P, 6500, P + .8, 3600, E, 320]);
    const hs = [1, 1.5, 2, 3, 4, 4.5, 6, 8, 9];
    hs.forEach((h, i) => { const f = 73.4 * h, t0 = i * .26, g = .3 / (1 + i * .22); for (const d of i < 6 ? [-1, 1] : [0]) { const o = v.osc(i < 5 ? 'sawtooth' : 'triangle', f, t0, E - t0, lp), T = P - t0; geo(o.f, o.t, [0, f * (.94 + .01 * i), T, f * (1 + d * .0022)]); lin(o.a, o.t, [0, 0, T * .5, g * .07, T * .85, g * .3, T, g * .85, T + .7, g * .5, E - t0, 0]); } });
    const sub = v.osc('sine', 40, 0, P + .05); geo(sub.f, sub.t, [0, 34, P, 66]); lin(sub.a, sub.t, [0, 0, 1.6, .06, P - .3, .2, P - .02, .12, P + .05, 0]);
    whoosh(v, r, 0, { path: [0, 240, P, 5200, P + 1.2, 900], amp: [0, 0, 1.8, .16, P - .5, .5, P - .04, 1.1, P + .2, .5, P + 1.9, 0], pan: [0, 0, 1, -.6, 1.9, .7, 2.7, -.7, P, 0], q: .9 });
    const g0 = v.buf('glassRev', P - 1.7, 1.75); lin(g0.a, g0.t, [0, 0, 1.6, .55, g0.dur, 0]);
    let a = [0, 0], t = .12; for (let i = 0; i < 6; i++) { const on = .02 + .05 * r(), g = .1 + .15 * r(); a.push(t, 0, t + .004, g, t + on, g * .7, t + on + .005, 0); t += on + .05 + .16 * r(); } a.push(t, 0, t + .02, .08, P, .13, P + 1, 0); buzz(v, 0, P + 1, a, 2100);
    // bulbs catching, faster and faster
    for (let i = 0, q = .35; i < 34 && q < P; i++) { const u = q / P, pn = v.panner(r() * 1.8 - .9); v.tap(i & 1 ? click(r) : ting(r), q, .07 + .16 * u, { rate: .75 + .7 * u * v1(r, .2), dest: pn }); q += (.24 - .2 * u) * v1(r, .25); }
    thump(v, r, P, 1, 1); v.tone('sine', 74, 38, .5, P, .4, .01, 1.5); glass(v, r, P + .02, .8, 1, 2.9); glass(v, r, P + .22, .55, .9, 2.8);
    const sp = v.filt('highpass', 2200, .5); v.puff(P, .5, .008, 1.3, sp);
  } },
  shutter: { db: -11.4, send: .16, cap: 1, gap: .3, dry: true, f(v, { r }) {
    const s = v1(r, .04), hp = v.filt('highpass', 140, .7), T = .115;
    v.tap(click(r), 0, .3, { rate: 1.2 * s, dest: hp }); // button
    v.tap('clack0', .022, .95, { rate: 1.12 * s, dest: hp }); v.tone('sine', 190, 95, .03, .022, .5, .001, .06); // mirror up
    v.tap(click(r), .05, .75, { rate: 1.45 * s, dest: hp }); // first curtain
    const w = v.filt('bandpass', 3800, 2, hp); v.puff(.052, .3, .002, .05, w);
    v.tap(click(r), T, .8, { rate: 1.3 * s, dest: hp }); v.tap('clack1', T + .014, .85, { rate: 1.0 * s, dest: hp }); v.tone('sine', 165, 80, .035, T + .014, .5, .001, .08); // second curtain, mirror down
    // thumb lever: ratchet teeth over a dry gear scrape, then the stop
    let t = .36; const N = 15, t0 = t; for (let i = 0; i < N; i++) { const u = i / N; v.tap(click(r), t, (.2 + .17 * Math.sin(Math.PI * u)) * v1(r, .2), { rate: (1.05 + .3 * u) * v1(r, .04), dest: hp }); t += (.036 - .013 * Math.sin(Math.PI * u)) * v1(r, .1); }
    const g = v.filt('bandpass', 1500, 1.6, hp); geo(g.frequency, v.t + t0, [0, 900, t - t0, 2400]); const z = v.buf('silk', t0 - .02, t - t0 + .04, { dest: g, loop: true }); lin(z.a, z.t, [0, 0, .08, .4, t - t0 - .03, .32, t - t0 + .04, 0]);
    v.tap('clack0', t + .012, .5, { rate: 1.5 * s, dest: hp }); v.tap(click(r), t + .15, .22, { rate: .95, dest: hp }); // lever springs home
  } },
  develop: { db: -15.4, send: .22, cap: 1, gap: .4, f(v, { r }) {
    const m = v.filt('bandpass', 900, 1.1), D = 1.05; // small motor pushes the print out
    for (const [f, g] of [[172, .1], [346, .08]]) { const o = v.osc('sawtooth', f, .03, D, m); geo(o.f, o.t, [0, f * .6, .09, f, D - .12, f * 1.02, D, f * .7]); lin(o.a, o.t, [0, 0, .06, g, D - .1, g, D, 0]); }
    v.tap(click(r), .02, .35); const hp = v.filt('bandpass', 4200, .8), b = v.buf('rustle', .1, D, { dest: hp, loop: true, rate: .8 }); lin(b.a, b.t, [0, 0, .15, .55, D - .1, .45, D, 0]);
    v.tap('clack1', D + .05, .4, { rate: 1.5 }); const pf = v.filt('bandpass', 2300, .8); v.puff(D + .05, .3, .003, .09, pf);
    glass(v, r, D + .1, .34, .5, 2.2);
  } },
  stamp: { db: -12.5, send: .12, cap: 3, gap: .08, f(v, { r }) {
    const s = v1(r); v.tone('sine', 190 * s, 78 * s, .07, 0, .7, .002, .18); v.tone('triangle', 460 * s, 230 * s, .03, 0, .55, .001, .08); v.tap('clack1', 0, .55, { rate: .62 * s });
    const bp = v.filt('bandpass', 1500, .7); v.puff(0, 1.5, .001, .07, bp); const hp = v.filt('highpass', 2600, .7); v.puff(.105, .4, .004, .045, hp); v.tap(click(r), .11, .1, { rate: .8 });
  } },
  unlock: { db: -15.1, send: .28, cap: 1, gap: .3, dip: .3, f(v, { r }) { // latch, roller door, headlight glint
    v.tap('clack1', 0, .8, { rate: .9 }); v.tap('clack0', .11, .7, { rate: 1.1 }); let t = .22; for (let i = 0; i < 16; i++) { v.tap(i & 1 ? 'clack0' : click(r), t, .16 + .1 * r(), { rate: (.8 + .03 * i) * v1(r) }); t += .034 - .0008 * i; }
    whoosh(v, r, .2, { path: [0, 260, .5, 1700, .8, 700], amp: [0, 0, .1, .4, .48, .5, .8, 0], q: .8, src: 'silk' }); v.tap('clack1', t + .02, .8, { rate: .7 }); v.tone('sine', 110, 52, .1, t + .02, .7, .003, .35); glass(v, r, t + .05, .55, 1, 2.6);
  } },
  bonk: { db: -13.6, send: .14, cap: 3, gap: .07, f(v, { p, r }) {
    const s = v1(r, .09), g = .45 + .55 * p; v.tone('sine', 250 * s, 120 * s, .06, 0, g * .75, .002, .2 + .1 * p);
    for (const [f, a, d] of [[455, .42, .17], [742, .3, .13], [1180, .2, .09]]) v.tone('sine', f * s, f * s * .97, .1, 0, g * a, .0015, d); const bp = v.filt('bandpass', 900, .8); v.puff(0, g * .8, .001, .05, bp);
  } },
  cone: { db: -15.5, send: .15, cap: 4, gap: .05, f(v, { p, r }) {
    const s = v1(r, .1); let t = 0; [1, .34, .15].forEach((g, i) => { g *= .5 + .5 * p; const k = s * (1 + .07 * i);
      v.tone('sine', 395 * k, 298 * k, .035, t, g, .0015, .15); v.tone('sine', 655 * k, 560 * k, .03, t, g * .42, .0012, .085); v.tone('triangle', 1010 * k, 930 * k, .03, t, g * .16, .001, .045);
      const bp = v.filt('bandpass', 760 * k, 3); v.puff(t, g * 1.1, .001, .035, bp); t += (.17 - .055 * i) * v1(r, .12); });
  } },
  splash: { db: -14.8, send: .2, cap: 3, gap: .1, f(v, { p, r }) {
    const lp = v.filt('lowpass', 5000, .5); geo(lp.frequency, v.t, [0, 1500, .05, 6500, .55 + .2 * p, 700]); const b = v.buf('spray', 0, .7 + .2 * p, { dest: lp, loop: true, rate: .95 * v1(r) }); lin(b.a, b.t, [0, 0, .018, 1.6 + 1.2 * p, .14, 1, .7 + .2 * p, 0]);
    v.tone('sine', 150, 330 * v1(r), .1, .01, .4 + .3 * p, .01, .13); const m = 5 + (6 * p | 0); for (let i = 0; i < m; i++) v.tap(drip(r), .12 + .6 * r() ** 1.3, .1 + .22 * r(), { rate: .8 + .7 * r(), dest: v.panner(r() * 1.6 - .8) });
  } },
  bump: { db: -12.6, send: .08, cap: 3, gap: .08, f(v, { p, r }) {
    const s = v1(r, .1), g = .5 + .5 * p; v.tone('sine', 165 * s, 78 * s, .06, 0, g * .75, .003, .15); v.tone('triangle', 350 * s, 205 * s, .045, 0, g * .8, .002, .1); v.tap(clack(r), .012, .12 + .14 * p, { rate: .8 * s }); v.tap(click(r), .055 + .02 * r(), .05 + .06 * p, { rate: .8 }); // springs and a loose hubcap
  } },
  meow: { db: -21.8, send: .2, cap: 2, gap: .25, f(v, { p, r }) {
    const k = v1(r, .09), D = (.5 + .22 * r()) * (.9 + .25 * p), up = r() < .4 ? 1.12 : .72, F = 640 * k; // sometimes it is a question
    const mouth = v.filt('lowpass', 900, .6); geo(mouth.frequency, v.t, [0, 620, .07, 900, D * .35, 7200, D * .7, 3400, D, 900]);
    const src = v.add(v.c.createGain());
    const f1g = v.gain(.42, mouth), f1 = v.filt('bandpass', 700, 3, f1g), f2g = v.gain(1.5, mouth), f2 = v.filt('bandpass', 1800, 5, f2g), f3g = v.gain(1.1, mouth), f3 = v.filt('bandpass', 3700, 6, f3g), ch = v.gain(.05, mouth);
    for (const x of [f1, f2, f3, ch]) src.connect(x);
    geo(f1.frequency, v.t, [0, 420, D * .3, 1020, D * .65, 880, D, 520]); geo(f2.frequency, v.t, [0, 1300, D * .28, 2450, D * .65, 1550, D, 1050]);
    const pitch = [0, F * .8, D * .16, F * 1.06, D * .42, F * 1.2, D * .75, F * 1.02, D, F * up], amp = [0, 0, .035, .3, D * .3, 1, D * .7, .75, D, 0];
    const o = v.osc('sawtooth', F, 0, D, src); geo(o.f, o.t, pitch); lin(o.a, o.t, amp); const o2 = v.osc('triangle', F, 0, D, src); geo(o2.f, o2.t, pitch.map((x, i) => i & 1 ? x * 1.004 : x)); lin(o2.a, o2.t, amp.map((x, i) => i & 1 ? x * .3 : x));
    const vib = v.osc('sine', 6.5 + r(), 0, D, o.o.detune); lin(vib.a, vib.t, [0, 0, D * .4, 8, D, 38]); const br = v.buf('white', 0, D, { dest: src, loop: true }); lin(br.a, br.t, amp.map((x, i) => i & 1 ? x * .16 : x));
  } },
  purr: { db: -13.4, send: .05, cap: 1, gap: 1.2, f(v, { p, r }) {
    const b = v.buf('purr', 0, 3.2, { rate: v1(r, .06) }); lin(b.a, b.t, [0, 0, .08, .7 + .3 * p, b.dur - .15, .7 + .3 * p, b.dur, 0]);
  } },
  broomHappy: { db: -21.5, send: .2, cap: 1, gap: .3, f(v, { r }) { // a trill, a wobble, a delighted whistle up
    const s = v1(r, .08), lp = v.filt('lowpass', 3600, .8); let t = 0;
    for (const [a, b, d, wob] of [[620, 940, .13, 34], [760, 700, .1, 0], [820, 1720, .24, 26]]) { const o = v.osc('triangle', a * s, t, d, lp); geo(o.f, o.t, [0, a * s, d * .7, b * s, d, b * s * .94]); lin(o.a, o.t, [0, 0, .015, .55, d * .7, .5, d, 0]); if (wob) { const w = v.osc('sine', wob, t, d, o.o.detune); lin(w.a, w.t, [0, 90, d, 160]); } t += d + .045 * v1(r, .3); }
    for (const q of [0, .11, .22]) { const g = v.filt('bandpass', 3400, .9), b = v.buf('rustle', .08 + q, .12, { dest: g, loop: true, rate: 1.3 }); lin(b.a, b.t, [0, 0, .04, .8, .12, 0]); }
  } },
  broomSwish: { db: -12.3, send: .08, cap: 2, gap: .15, f(v, { p, r }) {
    const s = v1(r, .1); for (const [t, d, f] of [[0, .2, 3300], [.17, .26, 2500]]) { const bp = v.filt('bandpass', f * s, .9), b = v.buf('rustle', t, d, { dest: bp, loop: true, rate: 1.25 }); geo(bp.frequency, b.t, [0, f * s * .7, d * .5, f * s * 1.25, d, f * s * .7]); lin(b.a, b.t, [0, 0, d * .4, .8 + .4 * p, d, 0]); const w = v.buf('white', t, d, { dest: bp, loop: true }); lin(w.a, w.t, [0, 0, d * .45, .14, d, 0]); }
  } },
  perfect: { db: -19.7, send: .4, cap: 1, gap: .3, dip: .25, f(v, { r }) { // wet finger on a wine glass, one full turn
    const f = 1046 * v1(r, .05), D = 2.4, pn = v.panner(0); if (pn.pan) lin(pn.pan, v.t, [0, 0, .28, .8, .84, -.8, 1.2, 0]);
    for (const [k, g, d] of [[1, .5, D], [1.0028, .4, D * .95], [2.32, .12, D * .6], [4.25, .045, D * .35]]) { const o = v.osc('sine', f * k, 0, d + .3, pn); lin(o.a, o.t, [0, 0, .1, g * .5, .34, g]); o.a.exponentialRampToValueAtTime(g * .001, o.t + d + .28); o.a.linearRampToValueAtTime(0, o.t + d + .3); }
    whoosh(v, r, 0, { path: [0, 2400, .6, 6400, 1.1, 3000], amp: [0, 0, .3, .24, 1.1, 0], pan: [0, 0, .28, .8, .84, -.8, 1.1, 0], q: 3, src: 'silk' }); v.tap(ting(r), .02, .3); glass(v, r, .3, .32, 1, 2.6);
  } },
  eight: { db: -13.8, send: .28, cap: 1, gap: .3, dip: .2, f(v, { r }) { // two strands cross and lock
    for (const d of [1, -1]) whoosh(v, r, d > 0 ? 0 : .06, { path: [0, 600, .3, 3000 + 700 * d, .62, 1100, .9, 5200], amp: [0, 0, .25, .6, .45, .32, .75, .6, .95, 0], pan: [0, -.9 * d, .45, .9 * d, .9, -.9 * d], q: 2.4, src: 'silk', rate: 1 + .12 * d });
    v.tap(clack(r), .3, .5, { rate: 1.5, dest: v.panner(-.5) }); v.tap(clack(r), .74, .7, { rate: 1.3, dest: v.panner(.5) }); v.tone('sine', 150, 70, .08, .74, .6, .003, .25); glass(v, r, .76, .42, .9, 2.1);
  } },
  chain: { db: -10.6, send: .22, cap: 3, gap: .08, f(v, { n, r }) {
    const k = (1 + .5 * (1 - Math.exp(-n / 5))) * v1(r, .03); v.tap(clack(r), 0, .55, { rate: 1.25 * k }); v.tap(click(r), .055, .6, { rate: 1.05 * k }); v.tap(clack(r), .095, .7, { rate: 1.5 * k });
    whoosh(v, r, .03, { path: [0, 900 * k, .3, 5200 * k], amp: [0, 0, .2, .6, .36, 0], q: 2.2, src: 'silk' }); v.tone('sine', 130 * k, 72 * k, .07, .095, .5, .003, .2); v.tap(ting(r), .16, .3, { rate: .8 * k }); v.tap(ting(r), .23, .24, { rate: 1.1 * k });
  } },
  ui: { db: -12.9, send: .03, cap: 3, gap: .03, ui: true, f(v, { r }) { const s = v1(r, .04); v.tone('sine', 1150 * s, 760 * s, .02, 0, .5, .001, .045); v.tap(click(r), 0, .3, { rate: 1.15 * s }); } },
  uiBack: { db: -14.6, send: .03, cap: 3, gap: .03, ui: true, f(v, { r }) { const s = v1(r, .04); v.tone('sine', 700 * s, 400 * s, .035, 0, .55, .0015, .065); v.tap(click(r), 0, .22, { rate: .8 * s }); } },
  thunder: { db: -12.6, send: .3, cap: 2, gap: 1, f(v, { p, r }) {
    const D = 4.2 + 1.8 * r(), L = .35 + 1.05 * p, lp = v.filt('lowpass', 300, .5), hp = v.filt('highpass', 38, .7, lp); geo(lp.frequency, v.t, [0, 420 + 900 * p, .5, 380 + 260 * p, D, 110]);
    const pts = [0, 0, .1 - .07 * p, .55 + .4 * p]; let t = .3; while (t < D - .8) { const e = (1 - t / D) ** 1.3; pts.push(t, .25 * e + .08, t + .12 + .14 * r(), (.45 + .55 * r()) * e); t += .38 + .5 * r(); } pts.push(D, 0);
    for (const [nm, g, rate] of [['pink', 1.3, .6], ['silk', .5, .33]]) { const b = v.buf(nm, 0, D, { dest: hp, loop: true, rate }); lin(b.a, b.t, pts.map((x, i) => i & 1 ? x * g * L : x)); }
    if (p > .5) { const c = v.filt('bandpass', 1500, .6); v.puff(.01, (p - .4) * .9, .004, .35, c); }
  } },
  freeze: { db: -15.1, send: .35, cap: 1, gap: .4, dip: .7, hold: .9, f(v, { p, r }) { // everything drawn inward, then held
    const T = .95; whoosh(v, r, 0, { path: [0, 380, T * .8, 3600, T, 6800], amp: [0, 0, T * .5, .16, T * .92, .9, T, 0], pan: [0, .8, T * .5, -.5, T, 0], q: .8 }); whoosh(v, r, 0, { path: [0, 600, T, 2600], amp: [0, 0, T * .92, .5, T, 0], pan: [0, -.8, T * .5, .5, T, 0], q: 2.5, src: 'silk' });
    const g = v.buf('glassRev', 0, T, { rate: 1.72 }); lin(g.a, g.t, [0, 0, g.dur * .9, .6, g.dur, 0]); const o = v.osc('sine', 55, 0, T + .02); geo(o.f, o.t, [0, 48, T, 150]); lin(o.a, o.t, [0, 0, T * .9, .1, T + .02, 0]);
    for (let i = 0; i < 4; i++) v.tap(ting(r), T + .01 + .09 * i * v1(r, .4), .34 - .06 * i, { rate: 1.05 + .45 * r(), dest: v.panner(r() * 1.6 - .8) }); v.tone('sine', 120, 58, .3, T, .16, .01, .6);
  } },
  dawn: { db: -18, send: .4, cap: 1, gap: 1, f(v, { r }) { // the air warms and a few birds notice
    const D = 5, lp = v.filt('lowpass', 300, .5); geo(lp.frequency, v.t, [0, 250, 2.6, 2400, D, 700]); for (const [nm, g] of [['padLow', .3], ['padMid', .9], ['padAir', .6]]) { const b = v.buf(nm, 0, D, { dest: lp, loop: true }); lin(b.a, b.t, [0, 0, 2.4, g, 3.2, g * .8, D, 0]); }
    whoosh(v, r, 0, { path: [0, 500, 2.4, 2600, D, 1200], amp: [0, 0, 2.3, .16, D, 0], pan: [0, -.4, D, .4], q: .6 });
    for (const [t0, f0, pn, g] of [[1.1, 3100, -.7, .1], [1.9, 3900, .6, .07], [2.7, 2800, -.25, .09], [3.3, 4200, .8, .06]]) { const pp = v.panner(pn), m = 2 + (r() * 3 | 0); let t = t0 + .3 * r(); for (let i = 0; i < m; i++) { const d = .06 + .07 * r(), f = f0 * v1(r, .09), o = v.osc('sine', f, t, d, pp), up = r() < .5; geo(o.f, o.t, [0, f * (up ? .8 : 1.15), d * .5, f * 1.1, d, f * (up ? 1.2 : .82)]); lin(o.a, o.t, [0, 0, d * .3, g, d * .7, g * .7, d, 0]); t += d + .03 + .06 * r(); } }
  } },
  gust: { db: -13.7, send: .15, cap: 2, gap: .5, f(v, { p, r }) {
    const D = 2.3 + .6 * r(), d = r() < .5 ? 1 : -1; whoosh(v, r, 0, { path: [0, 260, D * .4, 780 + 420 * p, D, 280], amp: [0, 0, D * .38, .7 + .4 * p, D * .55, .5, D, 0], pan: [0, -.7 * d, D, .7 * d], q: 1.1 }); whoosh(v, r, .1, { path: [0, 700, D * .4, 1700 + 500 * p, D - .1, 800], amp: [0, 0, D * .36, .1 + .08 * p, D - .1, 0], pan: [0, -.5 * d, D - .1, .8 * d], q: 7 });
    const hp = v.filt('highpass', 1800, .6), b = v.buf('rustle', D * .15, D * .7, { dest: hp, loop: true, rate: .9 }); lin(b.a, b.t, [0, 0, D * .25, .22, D * .7, 0]);
  } },
  crickets: { db: -24.7, send: .12, cap: 2, gap: .8, f(v, { r }) { const b = v.buf('crickets', 0, 3, { rate: v1(r, .05) }); lin(b.a, b.t, [0, 0, .01, .8, b.dur - .05, .8, b.dur, 0]); } },
  // internal: a car far away on a wet road
  _pass: { db: -14, send: .3, cap: 1, gap: 4, amb: true, f(v, { r }) { const D = 6 + 3 * r(), d = r() < .5 ? 1 : -1; whoosh(v, r, 0, { path: [0, 420, D * .5, 1050, D, 330], amp: [0, 0, D * .25, .12, D * .5, .6, D * .72, .14, D, 0], pan: [0, -.9 * d, D, .9 * d], q: .6 }); } },
};
