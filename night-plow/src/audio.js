// Night Plow sound. Everything is synthesised; there are no audio files.
//   makeBuffers()          raw noise and grain textures, plain JS, built once
//   buildCore(ctx, bufs)   the whole graph on any BaseAudioContext (live or offline)
//   createAudio()          lifecycle wrapper used by the game: unlock, mute, suspend, no-ops
const SR = 32000;               // texture sample rate; the night is muffled so 16 kHz of band is plenty
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => (v > a ? (v < b ? v : b) : a);   // NaN and undefined fall to a
const mix = (a, b, k) => a + (b - a) * k;

/* ---------- textures: all written modulo their length, so every loop is seamless ---------- */

// one noise grain: random signal through a state-variable band-pass with a soft pluck envelope
function grain(out, pos, len, fc, q, amp) {
  const n = out.length, f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6.5) / SR), d = 1 / q, up = Math.max(8, len * 0.16);
  let lo = 0, bp = 0, i = pos | 0;
  for (let k = 0; k < len; k++) {
    lo += f * bp;
    bp += f * ((Math.random() * 2 - 1) - lo - d * bp);
    const e = k < up ? k / up : 1 - (k - up) / (len - up);
    out[i++ % n] += bp * e * e * amp;
  }
}
// one damped mode
function ping(out, pos, f, decay, amp) {
  const n = out.length, len = Math.min(n, decay * 6 * SR | 0), w = TAU * f / SR, c = Math.exp(-1 / (decay * SR));
  let e = amp, i = pos | 0;
  for (let k = 0; k < len; k++, e *= c) out[i++ % n] += Math.sin(w * k) * e * Math.min(1, k / 12);
}
function level(a, rms) {        // remove DC, set RMS, round off rare peaks
  let m = 0, s = 0;
  for (const v of a) m += v;
  m /= a.length;
  for (const v of a) s += (v - m) * (v - m);
  const k = rms / Math.sqrt(s / a.length);
  for (let i = 0; i < a.length; i++) a[i] = 0.95 * Math.tanh((a[i] - m) * k / 0.95);
  return a;
}
const secs = s => new Float32Array(s * SR | 0);

const TEXTURES = {
  white() { const a = secs(2.3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; return level(a, 0.25); },
  // soft low noise, roughly -5 dB per octave, end crossfaded into the start
  soft() {
    const a = secs(5.3), x = SR * 0.3 | 0, out = secs(5);
    let l1 = 0, l2 = 0, l3 = 0;
    for (let i = 0; i < a.length; i++) {
      const w = Math.random() * 2 - 1;
      l1 += (w - l1) * 0.006; l2 += (w - l2) * 0.05; l3 += (w - l3) * 0.35;
      a[i] = l1 * 5 + l2 * 1.5 + l3 * 0.35;
    }
    for (let i = 0; i < out.length; i++) {
      const k = Math.min(1, i / x);
      out[i] = a[i] * Math.sqrt(k) + (i < x ? a[out.length + i] * Math.sqrt(1 - k) : 0);
    }
    return level(out, 0.2);
  },
  // fresh snow giving way: clusters of bonds breaking, each with a small low push under it
  crump() {
    const a = secs(5.7);
    for (let t = 0; t < 5.7; t += rnd(0.07, 0.25)) {
      const w = rnd(0.045, 0.12), big = rnd(0.3, 1) ** 1.3, c = rnd(500, 1150);
      grain(a, t * SR, w * SR * 1.5 | 0, rnd(110, 210), 1.1, big * 1.5);
      for (let k = 0; k < 34; k++) {
        const u = (Math.random() + Math.random()) / 2;
        grain(a, (t + u * w) * SR, rnd(0.003, 0.016) * SR | 0, c * rnd(0.6, 3.1), rnd(1.2, 4), big * rnd(0.25, 1));
      }
    }
    for (let k = 0; k < 420; k++) grain(a, Math.random() * a.length, rnd(0.002, 0.009) * SR | 0, rnd(700, 3600), 2, rnd(0.1, 0.5));
    return level(a, 0.16);
  },
  // powder sliding over powder: very many very small dry grains
  sift() {
    const a = secs(4.3);
    for (let k = 0; k < 6500; k++) grain(a, Math.random() * a.length, rnd(0.001, 0.006) * SR | 0, rnd(1800, 4800), 1.4, Math.random() ** 2);
    return level(a, 0.15);
  },
  // clods dropping: separate soft pats
  patter() {
    const a = secs(3.1);
    for (let k = 0; k < 120; k++) {
      const p = Math.random() * a.length, s = Math.random() ** 1.6;
      grain(a, p, rnd(0.012, 0.035) * SR | 0, mix(1500, 260, s) * rnd(0.8, 1.25), 1.5, 0.35 + s);
      grain(a, p, rnd(0.003, 0.008) * SR | 0, rnd(1400, 3200), 1.5, 0.3);
    }
    return level(a, 0.12);
  },
  // steel edge on road: noise through a few wide plate modes that come and go
  steel() {
    const a = secs(4.7);
    for (let k = 0; k < 420; k++) {
      const f = [430, 910, 1370, 2150, 3100][Math.random() * 5 | 0];
      grain(a, Math.random() * a.length, rnd(0.03, 0.13) * SR | 0, f * rnd(0.96, 1.04), rnd(3, 9), rnd(0.2, 1) * (600 / (f + 500)));
    }
    return level(a, 0.16);
  },
  // steel hopping over stone setts, 24 a second with human-scale jitter
  rattle() {
    const a = secs(3);
    for (let k = 0; k < 72; k++) {
      const p = (k + rnd(-0.22, 0.22) + 1) / 24 * SR, s = rnd(0.4, 1);
      grain(a, p, 0.014 * SR | 0, rnd(500, 900), 1.6, s * 1.4);
      ping(a, p, 640 * rnd(0.97, 1.03), 0.009, s * 0.5);
      ping(a, p, 1490 * rnd(0.97, 1.03), 0.006, s * 0.3);
      ping(a, p, 210, 0.012, s * 0.7);
    }
    return level(a, 0.14);
  },
  // light on ice crystals: tiny high pings, sparse
  glitter() {
    const a = secs(3.7);
    for (let k = 0; k < 330; k++) ping(a, Math.random() * a.length, rnd(2600, 7800), rnd(0.002, 0.016), Math.random() ** 2);
    return level(a, 0.09);
  },
};
export const TEXTURE_NAMES = Object.keys(TEXTURES);
export function makeBuffers(into = {}) { for (const k of TEXTURE_NAMES) into[k] ||= TEXTURES[k](); return into; }

/* ---------- one-shots ----------
   v.n = filtered noise or texture, v.s = oscillator. Times in seconds from the start.
   d length, a attack, g level, f frequency (number, [from,to], or [[t,hz],...]), e envelope points [[t,0..1],...]
   p is power 0..1. All frequencies of one hit share a small random pitch factor. */
const RECIPES = {
  heave(v, p) {
    v.n({ d: 0.035, a: 0.001, g: 0.5, ty: 'bandpass', f: 1900, q: 1.2 });                       // valve snap
    v.s({ ty: 'triangle', d: 0.09, a: 0.002, g: 0.34, f: [330, 150] });
    v.n({ at: 0.015, d: 0.2, a: 0.012, g: 0.16, ty: 'highpass', f: [2400, 4200] });             // ram hiss
    v.n({ b: 'soft', at: 0.03, d: 0.62, g: 1.7 * mix(0.6, 1, p), ty: 'bandpass', q: 0.9, f: [[0, 220], [0.24, 1150], [0.62, 380]], e: [[0, 0], [0.2, 1], [0.32, 0.7], [0.62, 0]] });
    v.n({ b: 'crump', at: 0.04, d: 0.5, g: 0.95 * p, ty: 'lowpass', f: [1100, 3000], e: [[0, 0], [0.13, 1], [0.28, 0.45], [0.5, 0]] });
    v.s({ at: 0.03, d: 0.42, a: 0.05, g: 0.42 * mix(0.5, 1, p), f: [124, 56] });                // weight leaving the blade
  },
  land(v, p) {
    const w = mix(0.4, 1, p), low = mix(1.25, 0.9, p);
    v.s({ d: 0.5, a: 0.007, g: 0.7 * w, f: [[0, 132 * low], [0.09, 74 * low], [0.5, 40 * low]] });
    v.n({ b: 'soft', d: 0.42, a: 0.01, g: 2 * w, ty: 'lowpass', f: [900, 150], q: 0.6 });     // pillow
    v.n({ b: 'crump', d: 0.34, a: 0.008, g: 1.25 * w, ty: 'lowpass', f: [2300, 480] });         // crust
    v.n({ b: 'sift', at: 0.03, d: 0.55, a: 0.07, g: 0.26 * w, ty: 'lowpass', f: [4200, 1500] });
    v.n({ b: 'patter', at: 0.13, d: mix(0.6, 1.35, p), a: 0.05, g: 0.95 * w, ty: 'lowpass', f: [2600, 900] });
  },
  bump(v, p) {
    v.s({ d: 0.18, a: 0.003, g: 0.7, f: [165, 84] });
    v.n({ b: 'soft', d: 0.13, a: 0.003, g: 1.1, ty: 'lowpass', f: [1500, 260] });
    v.s({ d: 0.22, a: 0.002, g: 0.07, f: 337 }); v.s({ d: 0.16, a: 0.002, g: 0.045, f: 571 }); // wobbling panel
    v.n({ b: 'patter', at: 0.07, d: 0.5, a: 0.03, g: 0.5 * p + 0.15, ty: 'lowpass', f: 1800 });
  },
  wakeShiver(v) {
    const e = [[0, 0]], k = [[0, 0]], pan = [], n = 12;
    let t = 0.02;
    for (let i = 0; i < n; i++) {                                 // quick in the middle, tired at the end
      const u = i / (n - 1), w = 1 / mix(11, 18.5, Math.sin(Math.PI * Math.min(1, u * 1.25 + 0.1)) ** 2), s = (0.35 + 0.65 * Math.sin(Math.PI * (0.18 + u * 0.8))) * rnd(0.85, 1);
      e.push([t + w * 0.3, s], [t + w * 0.92, s * 0.1]); k.push([t + w * 0.1, s], [t + w * 0.55, 0]);
      pan.push([t + w * 0.3, i % 2 ? 0.32 : -0.32]); t += w;
    }
    e.push([t + 0.05, 0]);
    v.sway(pan);
    v.n({ b: 'crump', d: t + 0.06, g: 1.15, ty: 'bandpass', q: 0.55, f: [[0, 700], [t * 0.5, 1250], [t, 800]], e, r: 1.25 });
    v.n({ b: 'sift', d: t + 0.06, g: 0.42, ty: 'lowpass', f: 4200, e });
    v.n({ b: 'rattle', d: t + 0.02, g: 0.5, ty: 'lowpass', f: 1100, e: k, r: 0.8 });           // shutters knocking
    v.s({ d: t, g: 0.2, f: 128, e: k });
    v.n({ b: 'patter', at: t * 0.6, d: 0.6, a: 0.1, g: 0.32, ty: 'lowpass', f: 2200 });
  },
  roofSlide(v, p) {
    const T = rnd(0.52, 0.64);
    v.n({ b: 'sift', d: T + 0.08, g: 0.6, ty: 'bandpass', q: 0.6, f: [1200, 2600], e: [[0, 0], [0.08, 0.3], [T, 1], [T + 0.08, 0]], r: 0.8 });
    v.n({ b: 'soft', d: T + 0.05, g: 0.6, ty: 'bandpass', q: 0.8, f: [240, 520], e: [[0, 0], [T * 0.9, 1], [T + 0.05, 0]] });
    const at = T + 0.1, w = mix(0.6, 1, p);                       // flump
    v.s({ at, d: 0.34, a: 0.008, g: 0.66 * w, f: [118, 52] });
    v.n({ b: 'soft', at, d: 0.32, a: 0.01, g: 1.35 * w, ty: 'lowpass', f: [520, 130] });
    v.n({ b: 'crump', at, d: 0.3, a: 0.01, g: 1.2 * w, ty: 'lowpass', f: [2200, 600] });
    v.n({ b: 'patter', at: at + 0.1, d: 0.7, a: 0.05, g: 0.5 * w, ty: 'lowpass', f: 1900 });
  },
  wakeClick(v) {
    const tick = (at, g, f) => { v.n({ at, d: 0.014, a: 0.0006, g, ty: 'bandpass', f: f * 1.7, q: 1 }); v.s({ at, d: 0.03, a: 0.0008, g: g * 0.55, f }); };
    tick(0, 0.75, 1150); tick(0.028, 0.35, 820);
    v.s({ at: 0.028, d: 0.05, a: 0.002, g: 0.2, f: 240 });        // switch box
    v.s({ at: 0.11, d: 0.05, a: 0.0008, g: 0.1, f: 4300 });       // filament
    v.s({ at: 0.13, d: 0.024, a: 0.0008, g: 0.05, f: 5650 });
    for (const [f, g] of [[120, 0.05], [240.6, 0.035], [360.9, 0.018]]) v.s({ at: 0.1, d: 0.95, g, f, e: [[0, 0], [0.16, 1], [0.4, 0.6], [0.95, 0]] });
  },
  itemGlint(v) {
    v.n({ b: 'glitter', d: 0.4, g: 0.75, a: 0.05, ty: 'highpass', f: 2500 });
    v.s({ at: rnd(0, 0.05), d: 0.22, a: 0.002, g: 0.05, f: rnd(3300, 4100) });
  },
  itemFound(v) {
    v.n({ b: 'sift', d: 0.24, a: 0.03, g: 0.65, ty: 'lowpass', f: [2000, 4600] });              // brushed clean
    v.n({ b: 'soft', at: 0.1, d: 0.07, a: 0.002, g: 0.6, ty: 'lowpass', f: 700 });
    for (const [f, d, g] of [[523, 0.16, 0.36], [1378, 0.1, 0.16], [2490, 0.06, 0.08]]) v.s({ at: 0.1, d, a: 0.0015, g, f });   // small hollow toy
    for (const [f, d, g] of [[1046, 1.0, 0.13], [1049.5, 1.0, 0.09], [2893, 0.6, 0.035], [5120, 0.3, 0.014]]) v.s({ at: 0.15, d, a: 0.006, g, f });
    v.n({ b: 'glitter', at: 0.14, d: 0.9, a: 0.05, g: 0.5, ty: 'highpass', f: 2200 });
  },
  melt(v) {
    const s = rnd(-1, 1) > 0 ? 1 : -1;
    v.sway([[0, -0.45 * s], [0.9, 0.45 * s]]);
    v.n({ b: 'glitter', d: 1.1, g: 1.35, ty: 'highpass', f: [1800, 3800], e: [[0, 0], [0.22, 1], [0.5, 0.65], [1.1, 0]] });
    v.n({ b: 'glitter', d: 0.8, g: 0.8, ty: 'highpass', f: 3000, r: 1.5, e: [[0, 0], [0.35, 1], [0.8, 0]] });
    v.n({ b: 'sift', d: 0.9, g: 0.35, ty: 'bandpass', q: 0.6, f: [2200, 5200], e: [[0, 0], [0.18, 1], [0.9, 0]] });
  },
  uiTap(v) {                                                      // knuckle on a sign plate
    v.n({ b: 'soft', d: 0.03, a: 0.001, g: 0.55, ty: 'lowpass', f: 1500 });
    for (const [f, d, g] of [[196, 0.07, 0.36], [742, 0.075, 0.16], [1210, 0.05, 0.08], [2070, 0.03, 0.04]]) v.s({ d, a: 0.0015, g, f });
  },
  uiBack(v) {
    v.n({ b: 'soft', d: 0.04, a: 0.0015, g: 0.5, ty: 'lowpass', f: 900 });
    for (const [f, d, g] of [[148, 0.09, 0.4], [511, 0.08, 0.14], [838, 0.05, 0.06]]) v.s({ d, a: 0.002, g, f });
  },
  stamp(v, p) {
    const w = mix(0.7, 1, p);
    v.s({ d: 0.2, a: 0.002, g: 0.9 * w, f: [[0, 178], [0.05, 92], [0.2, 58]] });
    v.n({ d: 0.03, a: 0.0008, g: 0.75 * w, ty: 'lowpass', f: [2800, 900] });                    // rubber slap
    v.n({ b: 'soft', d: 0.12, a: 0.002, g: 1.0 * w, ty: 'lowpass', f: [900, 220] });
    v.s({ d: 0.13, a: 0.002, g: 0.2, f: 247 });                                                  // table
    v.n({ b: 'sift', at: 0.17, d: 0.06, a: 0.02, g: 0.2, ty: 'bandpass', f: [900, 2300], q: 1.5 }); // peel off the card
  },
  shutter(v) {
    const clack = (at, g, f) => {
      v.n({ at, d: 0.022, a: 0.0006, g, ty: 'bandpass', f: f * 2.1, q: 0.9 });
      v.s({ at, d: 0.035, a: 0.001, g: g * 0.6, f }); v.s({ at, d: 0.05, a: 0.0015, g: g * 0.6, f: f * 0.31 });
    };
    clack(0, 0.6, 980); clack(0.034, 0.3, 1420);
    v.n({ at: 0.04, d: 0.07, a: 0.02, g: 0.1, ty: 'bandpass', f: [2600, 4200], q: 2.5 });       // curtain
    clack(0.112, 0.75, 860); clack(0.14, 0.22, 1250);
  },
  flagUp(v) {
    const e = [[0, 0]], f = [[0, 0]];
    for (let i = 0; i < 9; i++) e.push([0.03 + i * 0.045, 0.25 + i * 0.07], [0.05 + i * 0.045, 0.05]);
    e.push([0.46, 0]);
    for (let i = 0; i < 5; i++) f.push([0.05 + i * 0.105, 1 - i * 0.18], [0.1 + i * 0.105, 0.15]);
    f.push([0.62, 0]);
    v.n({ d: 0.46, g: 0.2, ty: 'bandpass', f: [900, 1700], q: 4, e });                           // line through a pulley
    v.n({ d: 0.03, at: 0.47, a: 0.001, g: 0.4, ty: 'bandpass', f: 1300, q: 1 });
    v.n({ b: 'soft', at: 0.47, d: 0.62, g: 1.5, ty: 'bandpass', f: [900, 480], q: 0.7, e: f });  // cloth
  },
  honkSoft(v) {
    const two = Math.random() < 0.5, e = two ? [[0, 0], [0.02, 1], [0.1, 0.9], [0.14, 0], [0.2, 0], [0.22, 1], [0.36, 0.85], [0.44, 0]] : [[0, 0], [0.02, 1], [0.24, 0.85], [0.33, 0]];
    for (const f of [415, 523]) v.s({ ty: 'sawtooth', d: e[e.length - 1][0], g: 0.2, f, e, lp: 1250 });
    v.n({ b: 'soft', d: 0.3, g: 0.15, ty: 'bandpass', f: 900, e: [[0, 0], [0.02, 1], [0.3, 0]] });
  },
  trainPass(v, p) {
    const T = 7, m = 3.3, s = v.x > 0 ? 1 : -1, w = mix(0.7, 1, p);
    const rate = [[0, 1.09], [m - 0.7, 1.08], [m + 0.7, 0.91], [T, 0.9]];
    v.sway([[0, -0.8 * s], [m - 0.8, -0.55 * s], [m + 0.8, 0.55 * s], [T, 0.8 * s]]);
    const swell = [[0, 0], [1.4, 0.1], [m - 0.5, 0.75], [m, 1], [m + 0.7, 0.75], [T - 1.3, 0.1], [T, 0]];
    v.n({ b: 'soft', d: T, g: 1.1 * w, ty: 'bandpass', q: 0.5, f: [[0, 150], [m, 420], [T, 140]], e: swell, r: rate });
    v.n({ b: 'steel', d: T, g: 0.4 * w, ty: 'lowpass', f: [[0, 500], [m, 2600], [T, 420]], e: swell, r: rate });
    const k = [[0, 0]];                                           // ta-tum, ta-tum over the joints
    for (let t = 0.3; t < T - 0.7; t += t < m ? 0.5 : 0.59) for (const [o, g] of [[0, 1], [0.1, 0.8]]) {
      const a = Math.exp(-(((t + o - m) / 1.55) ** 2)) * g * rnd(0.85, 1);
      k.push([t + o, 0], [t + o + 0.008, a], [t + o + 0.08, a * 0.12]);
    }
    k.push([T, 0]);
    v.n({ b: 'rattle', d: T, g: 1.4 * w, ty: 'lowpass', f: [[0, 600], [m, 3000], [T, 500]], e: k, r: rate });
    v.s({ d: T, g: 0.25 * w, f: [[0, 92], [m - 0.5, 91], [m + 0.6, 76], [T, 75]], e: k });
    v.n({ b: 'sift', at: m - 0.9, d: 2.6, g: 0.5 * w, ty: 'lowpass', f: 4000, e: [[0, 0], [0.8, 1], [1.2, 0.8], [2.6, 0]] }); // plume
  },
  trainHorn(v) {
    const e = [[0, 0], [0.12, 0.9], [0.5, 1], [0.72, 0.8], [0.95, 0], [1.2, 0], [1.34, 1], [2.3, 0.85], [2.9, 0]];
    for (const f of [277, 329, 415]) v.s({ ty: 'sawtooth', d: 2.9, g: 0.12, f: [[0, f * 0.985], [0.2, f], [2.2, f], [2.9, f * 0.97]], e, lp: 820 });
    v.n({ b: 'soft', d: 2.9, g: 0.12, ty: 'bandpass', f: 600, e });
  },
  owl(v) {
    let at = 0;
    for (const [d, gap, g, f] of [[0.24, 0.32, 0.6, 352], [0.13, 0.05, 0.7, 366], [0.15, 0.24, 0.75, 362], [0.5, 0, 1, 348]]) {
      const e = [[0, 0], [0.05, 0.8], [d * 0.6, 1], [d, 0]], b = [[0, f * 0.93], [d * 0.3, f], [d, f * 0.92]];
      v.s({ at, d, g: 0.3 * g, f: b, e }); v.s({ at, d, g: 0.03 * g, f: b.map(([t, h]) => [t, h * 2]), e });
      v.n({ b: 'soft', at, d, g: 0.12 * g, ty: 'bandpass', f: 420, q: 3, e });
      at += d + gap;
    }
  },
  dogFar(v) {
    let at = 0;
    for (let i = 0, n = 2 + (Math.random() * 2 | 0); i < n; i++) {
      const d = rnd(0.12, 0.17), f = rnd(270, 310), e = [[0, 0], [0.012, 1], [d * 0.5, 0.6], [d, 0]], b = [[0, f], [0.03, f * 1.55], [d, f * 0.8]];
      v.s({ ty: 'sawtooth', at, d, g: 0.3, f: b, e, lp: 1050 });
      v.n({ b: 'soft', at, d, g: 0.9, ty: 'bandpass', f: [950, 600], q: 1.4, e });
      at += d + rnd(0.13, 0.3);
    }
  },
  doorOpen(v) {
    v.n({ d: 0.018, a: 0.0008, g: 0.5, ty: 'bandpass', f: 1500, q: 1 }); v.s({ d: 0.05, a: 0.001, g: 0.25, f: 410 });
    v.s({ ty: 'sawtooth', at: 0.09, d: 0.36, g: 0.16, f: [[0, 58], [0.16, 96], [0.36, 70]], e: [[0, 0], [0.06, 0.8], [0.2, 1], [0.36, 0]], bp: 940 }); // hinge
    v.n({ b: 'soft', at: 0.08, d: 0.6, g: 0.55, ty: 'bandpass', f: [260, 420], q: 0.7, e: [[0, 0], [0.25, 1], [0.6, 0]] }); // warm air
    v.s({ at: 0.5, d: 0.12, a: 0.004, g: 0.25, f: [130, 88] });
  },
  sledWhee(v) {
    const d = rnd(0.85, 1.1), f = rnd(430, 520), e = [[0, 0], [0.07, 0.8], [d * 0.55, 1], [d, 0]], b = [[0, f * 0.8]];
    for (let i = 1; i < 10; i++) b.push([d * i / 9, f * (0.8 + 0.62 * Math.sin(Math.PI * (i / 9) ** 0.8)) * (i % 2 ? 1.02 : 0.98)]);
    for (const [bp, g, q] of [[560, 0.2, 2], [2350, 0.22, 5], [3100, 0.1, 6]]) v.s({ ty: 'sawtooth', d, g, f: b, e, bp, q });
    v.n({ b: 'sift', d: d + 0.5, g: 0.36, ty: 'lowpass', f: [3600, 1500], e: [[0, 0], [d * 0.5, 1], [d + 0.5, 0]] });
    v.n({ b: 'soft', d: d + 0.5, g: 0.35, ty: 'bandpass', f: [300, 620], e: [[0, 0], [d * 0.6, 1], [d + 0.5, 0]] });
  },
  birds(v) {
    const kind = Math.random() * 3 | 0, n = [2, 5, 3][kind] + (Math.random() * 2 | 0), f = rnd(2700, 3900);
    let at = 0;
    for (let i = 0; i < n; i++) {
      const d = [0.13, 0.055, 0.09][kind] * rnd(0.85, 1.2), h = f * rnd(0.95, 1.05);
      const b = [[[0, h * 1.18], [d, h * 0.86]], [[0, h * 0.9], [d * 0.5, h * 1.22], [d, h]], [[0, h * 0.82], [d * 0.7, h * 1.12], [d, h * 1.05]]][kind];
      const g = 0.16 * (1 - i / n * 0.4), e = [[0, 0], [d * 0.25, 1], [d * 0.7, 0.7], [d, 0]];
      v.s({ at, d, g, f: b, e }); v.s({ at, d, g: g * 0.12, f: b.map(([t, x]) => [t, x * 2]), e });
      at += d + [0.09, 0.035, 0.12][kind] * rnd(0.8, 1.3);
    }
  },
  bellFar(v) {
    for (const [r, g, d] of [[0.5, 0.2, 4.2], [1, 0.22, 3.4], [1.19, 0.12, 2.6], [1.5, 0.07, 2], [2.01, 0.1, 1.5], [2.74, 0.04, 0.9]]) v.s({ d, a: 0.012, g, f: 311 * r });
    v.n({ b: 'soft', d: 0.08, a: 0.004, g: 0.25, ty: 'bandpass', f: 700 });
  },
  engineStart(v) {
    const c = [[0, 0]];
    for (let i = 0; i < 6; i++) c.push([0.03 + i * 0.12, 1], [0.105 + i * 0.12, 0.25]);
    c.push([0.78, 0]);
    v.s({ ty: 'sawtooth', d: 0.78, g: 0.3, f: [[0, 74], [0.1, 96], [0.7, 104]], e: c, lp: 640 });  // starter
    v.s({ ty: 'triangle', d: 0.78, g: 0.05, f: [[0, 520], [0.15, 690], [0.7, 730]], e: c });
    v.n({ b: 'rattle', d: 0.78, g: 0.35, ty: 'lowpass', f: 1500, e: c });
    const k = [[0, 0]];                                            // coughs, catches, settles
    let t = 0.74;
    for (let i = 0; i < 17; i++) { const g = i < 2 ? 0.7 : 1 - i / 21; k.push([t, 0], [t + 0.008, g], [t + 0.034, g * 0.15]); t += i < 2 ? 0.1 : mix(0.026, 0.044, i / 16) + 0.012; }
    k.push([t + 0.03, 0]);
    v.s({ ty: 'triangle', d: t + 0.03, g: 0.65, f: [[0, 92], [t, 84]], e: k });
    v.n({ b: 'soft', d: t + 0.03, g: 1.6, ty: 'lowpass', f: 850, e: k });
  },
  letSunUp(v) {
    const T = 7.5;
    v.n({ b: 'soft', d: T, g: 1.3, ty: 'bandpass', q: 0.5, f: [[0, 180], [4.2, 1500], [T, 2600]], e: [[0, 0], [1.4, 0.18], [3.9, 1], [5, 0.72], [T, 0]] });
    v.n({ b: 'sift', at: 1, d: T - 1, g: 0.3, ty: 'highpass', f: [1500, 3600], e: [[0, 0], [3.1, 1], [T - 1, 0]] });
    // one harmonic spectrum opening from the bottom up: light, with nothing that reads as a tune
    [[1, 0.17], [2, 0.12], [3, 0.075], [4, 0.05], [6, 0.03], [8, 0.02], [12, 0.01]].forEach(([h, g], i) => {
      for (const c of [-1, 1]) v.s({ at: i * 0.35, d: T - i * 0.35, g: g * 0.6, f: 110 * h + c * (0.22 + 0.12 * i), e: [[0, 0], [1.2, 0.2], [3.5 - i * 0.12, 1], [T - i * 0.35, 0]] });
    });
    v.n({ b: 'glitter', at: 2.6, d: T - 2.6, g: 0.4, ty: 'highpass', f: 2600, e: [[0, 0], [1.5, 1], [T - 2.6, 0]] });
  },
};
export const SHOTS = Object.keys(RECIPES);

// vol: trim, rev: reverb send, max: voices, gap: least seconds between starts, duck: how far the continuous layers dip and for how long
const MIX = {
  heave: { vol: 1, rev: 0.16, max: 2, gap: 0.12, duck: [0.62, 0.3], big: 1 }, land: { vol: 1, rev: 0.22, max: 3, gap: 0.07, duck: [0.5, 0.3], big: 1 },
  bump: { vol: 0.65, max: 2, gap: 0.12 }, wakeShiver: { vol: 1.45, max: 3, gap: 0.1, duck: [0.6, 0.6], big: 1 }, wakeClick: { vol: 1, max: 3, gap: 0.08, duck: [0.7, 0.35] },
  roofSlide: { vol: 1, max: 3, gap: 0.12, duck: [0.65, 0.8], big: 1 }, itemGlint: { vol: 0.8, max: 2, gap: 0.25 }, itemFound: { vol: 1.2, rev: 0.3, max: 2, gap: 0.15, duck: [0.55, 0.5], big: 1 },
  melt: { vol: 0.48, rev: 0.25, max: 2, gap: 0.12, duck: [0.75, 0.5] }, uiTap: { vol: 0.7, rev: 0.05, max: 2, gap: 0.04 }, uiBack: { vol: 0.7, rev: 0.05, max: 2, gap: 0.04 },
  stamp: { vol: 1, rev: 0.1, max: 3, gap: 0.08, duck: [0.5, 0.25], big: 1 }, shutter: { vol: 0.9, rev: 0.1, max: 1, gap: 0.2, duck: [0.45, 0.35], big: 1 }, flagUp: { vol: 0.8, max: 1, gap: 0.3 },
  honkSoft: { vol: 0.6, max: 2, gap: 0.2 }, trainPass: { vol: 1, rev: 0.15, max: 1, gap: 3, duck: [0.6, 4.5], big: 1 }, trainHorn: { vol: 0.5, rev: 0.7, max: 1, gap: 2 },
  owl: { vol: 0.22, rev: 0.7, max: 1, gap: 1.5 }, dogFar: { vol: 0.35, rev: 0.7, max: 1, gap: 1 }, doorOpen: { vol: 0.7, max: 2, gap: 0.12 }, sledWhee: { vol: 0.75, rev: 0.3, max: 2, gap: 0.2 },
  birds: { vol: 0.38, rev: 0.45, max: 3, gap: 0.15 }, bellFar: { vol: 0.32, rev: 0.7, max: 2, gap: 0.8 }, engineStart: { vol: 0.6, max: 1, gap: 0.5 }, letSunUp: { vol: 0.9, rev: 0.4, max: 1, gap: 3, duck: [0.55, 4], big: 1 },
};
const MAX_VOICES = 12;

/* ---------- the graph ---------- */
export function buildCore(ctx, raw) {
  const rate = ctx.sampleRate, bufs = {};
  for (const k of TEXTURE_NAMES) { const b = ctx.createBuffer(1, raw[k].length, SR); b.copyToChannel(raw[k], 0); bufs[k] = b; }

  const gain = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const panner = x => { if (!ctx.createStereoPanner) return gain(1); const p = ctx.createStereoPanner(); p.pan.value = x; return p; };
  const shaper = fn => { const w = ctx.createWaveShaper(), c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = fn(i / 1024 - 1); w.curve = c; return w; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const loop = (name, r = 1) => { const s = ctx.createBufferSource(); s.buffer = bufs[name]; s.loop = true; s.playbackRate.value = r; s.start(0, Math.random() * s.buffer.duration); return s; };
  const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  // continuous parameters only ever use setTargetAtTime, so they can never step; tiny changes are skipped
  const param = p => { let last = p.value; return (v, tau, t) => { if (Math.abs(v - last) > 0.004 * Math.abs(last) + 1e-5) { last = v; p.setTargetAtTime(v, t, tau); } }; };

  // master: hush shelf > rumble filter > gentle compressor > limiter > rounded ceiling
  const pre = gain(1), hush = filt('highshelf', 5200), comp = ctx.createDynamicsCompressor(), lim = ctx.createDynamicsCompressor(), out = gain(1);
  hush.gain.value = -5;
  const cset = (c, th, kn, ra, at, re) => { c.threshold.value = th; c.knee.value = kn; c.ratio.value = ra; c.attack.value = at; c.release.value = re; };
  cset(comp, -20, 14, 2.2, 0.012, 0.22); cset(lim, -5, 2, 18, 0.002, 0.12);
  chain(pre, hush, filt('highpass', 32), comp, gain(0.78), lim, gain(0.82), shaper(x => { const a = Math.abs(x); return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.22 * Math.tanh((a - 0.7) / 0.22)); }), out);
  const fx = gain(1), duck = gain(1), drive = gain(0), bed = gain(1);
  fx.connect(pre); duck.connect(pre); chain(drive, gain(0.46), duck); chain(bed, gain(0.45), duck);   // the trims set effects 6 to 10 dB above the layers

  // short snowy reverb: dense, dark, gone in under a second; the tail loses its top first
  const rev = ctx.createConvolver(), ir = ctx.createBuffer(2, rate * 0.95 | 0, rate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let l = 0, m = 0;
    for (let i = 0; i < d.length; i++) { const t = i / rate; l += (Math.random() * 2 - 1 - l) * mix(0.45, 0.05, Math.min(1, t / 0.5)); d[i] = l * Math.exp(-t * 6.2) * Math.min(1, t / 0.012) * (1 - i / d.length); m += d[i]; }
    m /= d.length; for (let i = 0; i < d.length; i++) d[i] -= m * (1 - i / d.length) * 2 * Math.min(1, i / (rate * 0.012));
  }
  rev.buffer = ir; chain(rev, filt('highpass', 160), gain(1.5), pre);
  const driveSend = gain(0.05); chain(drive, driveSend, rev);

  /* engine: a narrow pulse per firing rings fixed exhaust and body resonances; the same pulse opens a noise knock */
  const fire = osc('sawtooth', 24), limp = osc('triangle', 6), pulse = shaper(x => ((x + 1) / 2) ** 9);
  fire.connect(pulse);
  const grit = gain(1.5), engLP = filt('lowpass', 700), engG = gain(0), knock = gain(0), knockG = gain(0);
  for (const [f, q, g] of [[84, 1.1, 0.55], [178, 1.6, 0.85], [390, 1.8, 0.95], [820, 1.4, 0.5]]) chain(pulse, filt('bandpass', f, q), gain(g), grit);
  chain(grit, shaper(x => Math.tanh(2.2 * x + 0.25) - Math.tanh(0.25)), engLP, engG, drive);
  const uneven = gain(0); chain(limp, uneven); uneven.connect(engG.gain);
  chain(loop('white'), filt('bandpass', 1500, 0.8), knock, knockG, drive); pulse.connect(knock.gain);

  /* snow: two decorrelated crump beds left and right, powder hiss, a deep push, plus live chunks thrown on top */
  const snowLP = filt('lowpass', 1500, 0.5), snowG = gain(0), siftLP = filt('lowpass', 5000, 0.5), siftG = gain(0), pushLP = filt('bandpass', 170, 0.6), pushG = gain(0);
  const cr = [loop('crump', 0.94), loop('crump', 1.03)];
  chain(cr[0], panner(-0.55), snowLP); chain(cr[1], panner(0.55), snowLP); chain(snowLP, snowG, drive);
  const si = [loop('sift', 0.9), loop('sift', 1.07)];
  chain(si[0], panner(-0.7), siftLP); chain(si[1], panner(0.7), siftLP); chain(siftLP, siftG, drive);
  const deep = loop('crump', 0.42); chain(deep, pushLP, pushG, drive);
  const chunkLP = filt('lowpass', 2600, 0.5), lanes = [-0.6, -0.2, 0.2, 0.6].map(x => { const p = panner(x); p.connect(chunkLP); return p; }); chunkLP.connect(drive);

  /* blade on the ground, by surface: grass, asphalt, cobble, ice, wood */
  const steel = loop('steel'), rattle = loop('rattle'), white = loop('white', 0.97), hush2 = loop('soft', 1.1);
  const surfG = [0, 0, 0, 0, 0].map(() => gain(0));
  surfG.forEach(g => g.connect(drive));
  chain(hush2, filt('bandpass', 420, 0.6), surfG[0]);
  chain(steel, filt('lowpass', 2600, 0.6), surfG[1]);
  chain(rattle, filt('lowpass', 2300, 0.6), surfG[2]); chain(steel, filt('bandpass', 900, 0.7), gain(0.3), surfG[2]);
  chain(white, filt('bandpass', 6100, 2.2), gain(0.8), surfG[3]); chain(steel, filt('bandpass', 3150, 9), gain(0.6), surfG[3]);
  chain(rattle, filt('lowpass', 420, 1.4), gain(1.3), surfG[4]); chain(hush2, filt('bandpass', 240, 1), gain(0.6), surfG[4]);
  const tyreF = filt('bandpass', 380, 0.7), tyreG = gain(0); chain(loop('soft', 1.3), tyreF, tyreG, drive);

  /* reversing beeper, heard from inside a warm cab */
  const beepG = gain(0); chain(osc('triangle', 930), filt('lowpass', 1000, 0.6), beepG, drive);

  /* air */
  const wsrc = loop('soft', 0.8), windF = filt('bandpass', 300, 0.9), windG = gain(0), howlF = filt('bandpass', 700, 7), howlG = gain(0), windP = panner(0);
  chain(wsrc, windF, windG, windP, bed); chain(wsrc, howlF, howlG, windP);
  const nightG = gain(0); chain(loop('soft', 0.6), filt('bandpass', 210, 0.4), nightG, bed);
  // town: furnaces, kettles and people two walls away
  const townG = gain(0), murmur = gain(0); townG.connect(bed);
  chain(osc('sine', 98), gain(0.05), townG); chain(osc('sine', 98.6), gain(0.05), townG); chain(osc('sine', 196.9), gain(0.022), townG);
  chain(loop('soft', 0.9), filt('bandpass', 330, 1.6), murmur, townG);
  const dawnG = gain(0); chain(loop('soft', 1.6), filt('bandpass', 1500, 0.4), dawnG, bed);

  const P = {
    drive: param(drive.gain), fire: param(fire.frequency), limp: param(limp.frequency), grit: param(grit.gain), engLP: param(engLP.frequency), eng: param(engG.gain), uneven: param(uneven.gain), knock: param(knockG.gain),
    snow: param(snowG.gain), snowLP: param(snowLP.frequency), sift: param(siftG.gain), siftLP: param(siftLP.frequency), push: param(pushG.gain), pushLP: param(pushLP.frequency), cr0: param(cr[0].playbackRate), cr1: param(cr[1].playbackRate), deep: param(deep.playbackRate),
    surf: surfG.map(g => param(g.gain)), rattle: param(rattle.playbackRate), steel: param(steel.playbackRate), tyre: param(tyreG.gain), tyreF: param(tyreF.frequency),
    wind: param(windG.gain), windF: param(windF.frequency), howl: param(howlG.gain), howlF: param(howlF.frequency), night: param(nightG.gain), town: param(townG.gain), murmur: param(murmur.gain), dawn: param(dawnG.gain), hush: param(hush.gain),
  };
  if (windP.pan) P.windP = param(windP.pan);

  let clock = rnd(0, 500), acc = 1, rev01 = 0, flutter = 0, nextBeep = 0, chunkDue = 0, nextBird = 2, syll = 0;

  function chunk(t, k, load) {                                    // a single clod breaking off the roll
    const s = ctx.createBufferSource(), g = gain(0), d = rnd(0.035, 0.1);
    s.buffer = bufs.crump; s.playbackRate.value = rnd(0.7, 1.35) - load * 0.15;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rnd(0.15, 0.6) * k, t + 0.006); g.gain.setTargetAtTime(0, t + 0.006, d / 6);
    chain(s, g, lanes[Math.random() * 4 | 0]); s.start(t, Math.random() * 5.5); s.stop(t + d + 0.02);
    s.onended = () => g.disconnect();
  }

  function update(dt, s) {
    acc += dt; if (acc < 1 / 32) return;
    const step = Math.min(acc, 0.1), t = ctx.currentTime; acc = 0; clock += step;
    const sp = clamp(s.speed), th = clamp(Math.abs(s.throttle || 0)), ld = clamp(s.load), sf = clamp(s.snowFlow), sc = clamp(s.scrape), fl = clamp(s.flow), wi = clamp(s.wind), dn = clamp(s.dawn), aw = clamp(s.windowsAwake);
    P.drive(1, 0.25, t);

    // engine: revs follow with a little inertia; load drags the pitch down and pushes the grit up
    rev01 += (clamp(0.22 * th + 0.62 * sp + 0.1 * fl) - rev01) * (1 - Math.exp(-step / 0.28));
    flutter += (rnd(-1, 1) - flutter) * 0.25;
    const strain = ld * (0.35 + 0.65 * th), hz = (23 + 31 * rev01) * (1 - 0.24 * strain) * (1 + flutter * (0.022 + 0.02 * strain));
    P.fire(hz, 0.05, t); P.limp(hz / 4, 0.05, t);
    P.eng(0.12 + 0.07 * rev01 + 0.1 * strain, 0.09, t); P.uneven(0.03 + 0.03 * strain, 0.1, t);
    P.grit(1.1 + 0.5 * rev01 + 2.4 * strain, 0.1, t); P.engLP(620 + 520 * rev01 + 900 * strain, 0.1, t);
    P.knock(0.16 + 0.08 * rev01 + 0.2 * strain, 0.1, t);

    // snow: body follows flow and load, brightness follows speed and the flow streak
    const body = sf ** 0.65, full = body * (0.6 + 0.4 * ld);
    P.snow(0.86 * full, sf > 0.02 ? 0.05 : 0.11, t); P.snowLP(900 + 1700 * body + 900 * fl + 500 * sp, 0.09, t);
    P.sift(0.2 * body * (0.35 + 0.65 * sp) * (1 + 0.5 * fl), 0.08, t); P.siftLP(3000 + 2600 * sp + 1500 * fl, 0.12, t);
    P.push(0.95 * body * (0.25 + 0.75 * ld), 0.1, t); P.pushLP(230 - 60 * ld, 0.15, t);
    const cr0 = 0.8 + 0.3 * sp - 0.12 * ld; P.cr0(cr0, 0.12, t); P.cr1(cr0 * 1.09, 0.12, t); P.deep(0.36 + 0.14 * sp, 0.2, t);
    chunkDue += step * body * (4 + 9 * sp + 4 * fl);
    for (let n = 0; chunkDue >= 1 && n < 3; n++, chunkDue--) chunk(t + 0.01 + Math.random() * step, full, ld);
    if (chunkDue > 1) chunkDue = 1;

    // blade: grass, asphalt, cobble, ice, wood
    const surf = s.surface | 0, bl = sc * clamp(sp * 2.2) * (0.55 + 0.45 * sp) * (1 - 0.35 * body);
    for (let i = 0; i < 5; i++) P.surf[i](i === surf ? bl * [0.42, 0.3, 0.42, 0.36, 0.4][i] : 0, 0.05, t);
    P.rattle(0.55 + 0.75 * sp, 0.1, t); P.steel(0.78 + 0.34 * sp, 0.15, t);
    P.tyre(0.34 * sp * (1 - 0.4 * body), 0.1, t); P.tyreF(260 + 420 * sp, 0.12, t);

    if (s.reversing) {
      if (nextBeep < t) nextBeep = t + 0.06;
      if (nextBeep < t + 0.12) { const g = beepG.gain; g.setTargetAtTime(0.1, nextBeep, 0.012); g.setTargetAtTime(0, nextBeep + 0.3, 0.028); nextBeep += 0.78; }
    }

    // wind: three slow swells that never line up
    const q = Math.sin(clock * 0.37) * 0.5 + Math.sin(clock * 0.149 + 2) * 0.35 + Math.sin(clock * 0.83 + 4) * 0.15, gust = clamp(0.5 + 0.62 * q) ** 1.6;
    P.wind((0.05 + 0.5 * wi) * (0.35 + 0.95 * gust) * (1 - 0.5 * dn), 0.4, t); P.windF(210 + 260 * gust + 180 * wi, 0.4, t);
    P.howl(0.55 * wi * wi * gust * gust, 0.5, t); P.howlF(480 + 360 * gust, 0.6, t);
    P.windP?.(0.4 * Math.sin(clock * 0.21), 0.5, t);
    P.night(0.13 * (1 - 0.6 * dn), 0.6, t);
    P.town(0.5 * aw, 0.8, t);
    if ((syll -= step) < 0) { syll = rnd(0.12, 0.5); P.murmur(rnd(0.05, 0.4), 0.09, t); }
    P.dawn(0.15 * dn, 0.8, t); P.hush(-5 + 4 * dn, 0.8, t);
    if (dn > 0.12 && (nextBird -= step) < 0) { nextBird = rnd(0.5, 1.6) * mix(4.2, 1, dn); play('birds', { x: rnd(-0.85, 0.85), gain: rnd(0.25, 0.8) * (0.4 + 0.6 * dn) }); }
  }

  /* one-shot voices */
  const voices = [];
  const auto = (p, t, spec, d, k) => {                            // frequency or rate: number, [from,to] or points
    if (typeof spec === 'number') { p.value = spec * k; return; }
    const pts = typeof spec[0] === 'number' ? [[0, spec[0]], [d, spec[1]]] : spec;
    pts.forEach(([x, y], i) => i ? p.exponentialRampToValueAtTime(y * k, t + x) : p.setValueAtTime(y * k, t + x));
  };
  function stopVoice(v, t) { v.g.gain.setTargetAtTime(0, t, 0.018); for (const s of v.src) try { s.stop(t + 0.13); } catch { /* already over */ } v.end = t; }

  function play(name, o = {}) {
    const make = RECIPES[name], m = MIX[name]; if (!make) return;
    const now = o.at ?? ctx.currentTime, t0 = now + 0.004;
    for (let i = voices.length; i--;) if (voices[i].end <= now) voices.splice(i, 1);
    const same = voices.filter(v => v.name === name), last = same[same.length - 1];
    if (last && now - last.t < m.gap) return;
    if (same.length >= m.max) stopVoice(same[0], now);
    if (voices.length >= MAX_VOICES) { const small = voices.find(v => !MIX[v.name].big && v.end > now); if (small) stopVoice(small, now); else if (!m.big) return; }
    // quick repeats step back a little each time so a run of them stays soft
    let crowd = 0; for (const v of voices) if (v.end > now && now - v.t < 0.6) crowd += v.name === name ? 1 : 0.35;
    const k = rnd(0.94, 1.06), x = clamp(o.x ?? 0, -1, 1), g = gain(m.vol * clamp(o.gain ?? 1, 0, 2) * rnd(0.92, 1.04) / (1 + 0.38 * crowd));
    const pan = panner(clamp(x * 0.8 + rnd(-0.06, 0.06), -1, 1)), send = gain(m.rev ?? 0.18);
    chain(g, pan, fx); chain(pan, send, rev);
    const v = { name, t: now, end: now, g, src: [], x: o.x ?? rnd(-1, 1) };
    let tail = null;
    const hook = (src, at, d, o2, node) => {                      // envelope, connect, schedule
      const e = gain(0), p = e.gain;
      p.setValueAtTime(0, at);
      if (o2.e) for (const [tt, y] of o2.e) p.linearRampToValueAtTime(y * o2.g, at + tt);
      else { const a = Math.max(o2.a ?? 0.004, 0.0006); p.linearRampToValueAtTime(o2.g, at + a); p.setTargetAtTime(0, at + a, (d - a) / 6.5); }
      chain(node, e, g); src.stop(at + d + 0.005); v.src.push(src);
      if (at + d > v.end) { v.end = at + d; tail = src; }
    };
    make({
      x: v.x,
      sway(pts) { if (pan.pan) pts.forEach(([tt, y], i) => pan.pan[i ? 'linearRampToValueAtTime' : 'setValueAtTime'](clamp(x * 0.6 + y, -1, 1), t0 + (i ? tt : 0))); },
      n({ b = 'white', at = 0, d, ty = 'lowpass', f, q = 0.7, r = 1, ...e }) {
        const s = ctx.createBufferSource(), fl = filt(ty, 1000, q), t = t0 + at;
        s.buffer = bufs[b]; s.loop = true; auto(s.playbackRate, t, r, d, k); auto(fl.frequency, t, f, d, k);
        s.connect(fl); s.start(t, Math.random() * s.buffer.duration); hook(s, t, d, e, fl);
      },
      s({ ty = 'sine', at = 0, d, f, lp, bp, q = 2, ...e }) {
        const s = ctx.createOscillator(), t = t0 + at; s.type = ty; auto(s.frequency, t, f, d, k);
        s.start(t); hook(s, t, d, e, lp || bp ? chain(s, filt(lp ? 'lowpass' : 'bandpass', lp || bp, lp ? 0.6 : q)) : s);
      },
    }, clamp(o.power ?? 0.75));
    tail.onended = () => { g.disconnect(); pan.disconnect(); send.disconnect(); };
    voices.push(v);
    if (m.duck) { const p = duck.gain, depth = mix(1, m.duck[0], clamp(o.gain ?? 1)); p.cancelScheduledValues(now); p.setTargetAtTime(depth, now, 0.03); p.setTargetAtTime(1, now + m.duck[1], 0.35); }
  }

  return { out, update, play, idle: () => P.drive(0, 0.2, ctx.currentTime), get voices() { return voices.filter(v => v.end > ctx.currentTime).length; } };
}

/* ---------- lifecycle ---------- */
export function createAudio() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, raw = {};
  let ctx = null, core = null, fade = null, dead = !AC, muted = false, unlocked = false, sleepTimer = 0, lastUpdate = 0, pending = [];
  const safe = fn => (...a) => { if (dead) return; try { return fn(...a); } catch { /* sound is never worth a crash */ } };
  const hidden = () => typeof document !== 'undefined' && document.hidden;
  const running = () => core && ctx.state === 'running';

  // textures are made one per idle moment before the first tap, so unlocking is instant
  const todo = [...TEXTURE_NAMES];
  const bake = () => { if (dead || core || !todo.length) return; const k = todo.shift(); raw[k] ||= TEXTURES[k](); setTimeout(bake, 30); };
  if (!dead) setTimeout(bake, 200);

  const sync = safe(() => {                                       // one place decides whether we should be sounding
    if (!core) return;
    clearTimeout(sleepTimer);
    const t = ctx.currentTime, on = unlocked && !muted && !hidden();
    if (on) {
      if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});   // covers 'suspended' and iOS 'interrupted'
      fade.gain.cancelScheduledValues(t); fade.gain.setTargetAtTime(1, t, 0.06);
    } else {
      pending.length = 0;
      fade.gain.cancelScheduledValues(t); fade.gain.setTargetAtTime(0, t, hidden() ? 0.015 : 0.035);
      sleepTimer = setTimeout(safe(() => { if (ctx.state === 'running') ctx.suspend()?.catch?.(() => {}); }), hidden() ? 90 : 320);
    }
  });

  function build() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch { /* older Safari */ }
    ctx = new AC({ latencyHint: 'interactive' });
    core = buildCore(ctx, makeBuffers(raw));
    fade = ctx.createGain(); fade.gain.value = 0;
    core.out.connect(fade); fade.connect(ctx.destination);
    for (const k of TEXTURE_NAMES) delete raw[k];                 // the context has its own copy now
    ctx.onstatechange = safe(() => {
      if (ctx.state !== 'running') return;
      const now = performance.now(); for (const p of pending) if (now - p.t < 350) core.play(p.name, p.o); pending.length = 0;
    });
    document.addEventListener('visibilitychange', sync);
    globalThis.addEventListener('pageshow', sync);
    // after a phone call or Siri, only a fresh touch may restart sound
    for (const e of ['pointerdown', 'touchend', 'keydown']) globalThis.addEventListener(e, () => { if (ctx.state !== 'running') sync(); }, { passive: true, capture: true });
    // if the game stops updating (paused, menu) the machine fades away and the night stays
    setInterval(safe(() => { if (running() && performance.now() - lastUpdate > 500) core.idle(); }), 400);
  }

  return {
    unlock: safe(() => {
      if (!core) { try { build(); } catch { dead = true; return; } }
      unlocked = true; sync();
    }),
    get muted() { return muted; },
    set muted(m) { muted = !!m; sync(); },
    get running() { return !!running(); },
    get voices() { return core ? core.voices : 0; },
    get tap() { return fade; },                                   // for the dev page meter
    update: safe((dt, state) => { if (running() && !muted) { lastUpdate = performance.now(); core.update(dt, state || {}); } }),
    play: safe((name, o) => {
      if (muted || hidden() || !unlocked) return;
      if (running()) core.play(name, o); else if (pending.length < 3) pending.push({ name, o, t: performance.now() });
    }),
  };
}
