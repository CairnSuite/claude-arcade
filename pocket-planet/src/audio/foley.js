// The foley table. Every effect is fn(k, t, out, o) -> end time and works on any BaseAudioContext.
// k = { c: context, tex(name) -> AudioBuffer, r: random 0..1, end: latest moment any node is still sounding }
import { clamp, lerp } from './textures.js';
import { say } from './voice.js';

const vary = (k, v, by = 0.06) => v * (1 + (k.r() * 2 - 1) * by);
const between = (k, a, b) => a + (b - a) * k.r();

/** Envelope with a soft start and a natural tail. Returns when it is silent. */
function env(k, p, t, g, a, h, d) {
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a); p.setValueAtTime(g, t + a + h);
  p.setTargetAtTime(0, t + a + h, d / 4); const end = t + a + h + d * 2.1; if (!(k.end > end)) k.end = end; return end;
}
/** Body sound: a gliding soft oscillator. */
export function tone(k, t, out, { f, to = f, glide = 0.06, g = 0.5, a = 0.003, h = 0, d = 0.1, type = 'sine', lp = 0, by = 0.05 }) {
  const c = k.c, o = c.createOscillator(), e = c.createGain(), v = vary(k, 1, by); o.type = type;
  o.frequency.setValueAtTime(f * v, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to * v), t + glide);
  const end = env(k, e.gain, t, g, a, h, d); let n = o;
  if (lp) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = lp; q.Q.value = 0.4; o.connect(q); n = q; }
  n.connect(e); e.connect(out); o.start(t); o.stop(end); return end;
}
/** Material sound: a random slice of a texture, filtered and shaped. bp/lp/hp may be [from, to, time]. */
export function mat(k, t, out, { n, rate = 1, to = 0, g = 0.5, a = 0.004, h = 0, d = 0.12, bp, q = 1, lp, hp, at = -1, by = 0.06 }) {
  const c = k.c, buf = k.tex(n), s = c.createBufferSource(), e = c.createGain(); s.buffer = buf; s.loop = true;
  s.playbackRate.setValueAtTime(vary(k, rate, by), t);
  const end = env(k, e.gain, t, g, a, h, d); if (to) s.playbackRate.linearRampToValueAtTime(to, t + a + h + d);
  let node = s;
  for (const [type, v, Q] of [['bandpass', bp, q], ['highpass', hp, 0.5], ['lowpass', lp, 0.5]]) if (v) {
    const b = c.createBiquadFilter(); b.type = type; b.Q.value = Q;
    if (Array.isArray(v)) { b.frequency.setValueAtTime(v[0], t); for (let i = 1; i < v.length; i += 2) b.frequency.exponentialRampToValueAtTime(v[i], t + v[i + 1]); } else b.frequency.value = v;
    node.connect(b); node = b;
  }
  node.connect(e); e.connect(out); s.start(t, at < 0 ? k.r() * (buf.duration - 0.01) : at); s.stop(end); return end;
}
/** Rounded pop, like a finger in a cheek. */
export const pop = (k, t, out, f, g = 0.4, d = 0.045) => {
  tone(k, t, out, { f: f * 2, to: f * 3.4, glide: d * 0.7, g: g * 0.16, a: 0.002, d: d * 0.6 });
  return tone(k, t, out, { f, to: f * 1.75, glide: d * 0.8, g, a: 0.0025, d });
};
const bub = (k, t, out, f, g, d = 0.06) => tone(k, t, out, { f, to: f * 1.55, glide: d, g, a: 0.004, d, by: 0.1 });
/** A glass bead dropped in felt: a click with a hint of body, too short to have a note. */
const bead = (k, t, out, f, g) => { tone(k, t, out, { f: f * 1.12, g: g * 1.1, a: 0.002, d: 0.03, glide: 0.035, to: f * 0.86 }); tone(k, t, out, { f: f * 2.43, to: f * 2.1, g: g * 0.25, a: 0.0015, d: 0.014 }); return mat(k, t, out, { n: 'crumbs', bp: f * 1.3, q: 0.8, g: g * 2.4, a: 0.001, d: 0.022 }); };
const scatter = (k, t, n, span, bias, fn) => { let e = t; for (let i = 0; i < n; i++) e = Math.max(e, fn(t + span * Math.pow((i + k.r()) / n, bias), i)); return e; };
/** Impact body. The 2nd partial and the skin of noise carry it on phone speakers. */
function thud(k, t, out, f, g, d = 0.11) {
  tone(k, t, out, { f: f * 2.6, to: f * 1.15, glide: d * 0.4, g: g * 0.8, a: 0.004, d });
  tone(k, t, out, { f: f * 6.4, to: Math.max(330, f * 3.6), glide: d * 0.5, g: g * 0.62, d: d * 0.7, a: 0.003, type: 'triangle', lp: 1700 });
  return mat(k, t, out, { n: 'pink', lp: [1500, 420, 0.05], hp: 160, g: g * 0.75, a: 0.0025, d: d * 0.4 });
}
const size = (o) => clamp(((o.tier || 1) - 1) / 3); // 0 small .. 1 giant

/* ---------- landings, by material ---------- */
const LAND = {
  clay(k, t, out, o, s, p) {
    thud(k, t, out, lerp(98, 58, s), 0.75, lerp(0.1, 0.19, s));
    mat(k, t + 0.012, out, { n: 'goo', rate: lerp(1.05, 0.68, s), lp: [2100, 620, 0.16], hp: 200, g: 0.7 + 0.6 * p, a: 0.008, h: 0.02, d: lerp(0.13, 0.24, s) });
    return bub(k, t + between(k, 0.085, 0.13), out, lerp(400, 255, s), 0.34, 0.07);
  },
  ice(k, t, out, o, s) {
    const f = lerp(1, 0.68, s);
    for (const [x, g, d] of [[1130, 0.17, 0.07], [1710, 0.12, 0.045], [2480, 0.07, 0.03]]) tone(k, t + k.r() * 0.006, out, { f: x * f, to: x * f * 0.97, g, d, a: 0.0015 });
    scatter(k, t, 4, 0.06, 1.4, (u, i) => mat(k, u, out, { n: 'crumbs', rate: 1.9 * f, bp: 2700 * f, q: 0.6, g: 1.5 - i * 0.28, a: 0.0015, d: 0.028 }));
    thud(k, t, out, lerp(120, 78, s), 0.4, 0.09);
    return splash(k, t + 0.03, out, { size: 0.25 + s * 0.5, g: o.onWater ? 0.35 : 0.6 });
  },
  ember(k, t, out, o, s) {
    thud(k, t, out, lerp(104, 62, s), 0.6, lerp(0.1, 0.17, s));
    mat(k, t + 0.01, out, { n: 'pink', bp: [2100, 1050, 0.5], q: 0.7, g: o.onWater ? 0.5 : 0.26, a: 0.025, d: lerp(0.42, 0.8, s) });
    mat(k, t + 0.02, out, { n: 'fizz', lp: 3200, rate: 0.8, g: 0.24, a: 0.03, d: lerp(0.4, 0.7, s) });
    return mat(k, t + 0.03, out, { n: 'crackle', lp: 3200, rate: lerp(1.1, 0.8, s), g: 1.1, a: 0.01, h: 0.12, d: lerp(0.45, 0.8, s) });
  },
  seed(k, t, out, o, s) {
    thud(k, t, out, lerp(125, 80, s), 0.36, 0.08);
    mat(k, t, out, { n: 'leaf', rate: lerp(0.95, 0.7, s), lp: 4300, g: 0.6, a: 0.012, d: 0.12 });
    mat(k, t + 0.1, out, { n: 'leaf', rate: lerp(0.8, 0.6, s), lp: 3600, g: 0.42, a: 0.04, d: lerp(0.18, 0.34, s) });
    return pop(k, t + between(k, 0.12, 0.17), out, lerp(330, 230, s), 0.2, 0.05);
  },
  cloud(k, t, out, o, s) {
    mat(k, t, out, { n: 'pink', lp: [420, 1300, 0.07, 380, 0.4], hp: 130, g: 0.85, a: 0.035, d: 0.34 });
    mat(k, t + 0.02, out, { n: 'fiber', lp: 1500, g: 0.3, a: 0.05, d: 0.25 });
    return scatter(k, t + 0.16, 5, 0.4, 1, (u) => bub(k, u, out, between(k, 600, 1050), 0.07, 0.03));
  },
  geode(k, t, out, o, s) {
    thud(k, t, out, lerp(112, 66, s), 0.6, 0.12); mat(k, t + 0.02, out, { n: 'crumbs', rate: 0.9, lp: 2600, g: 0.7, d: 0.22 });
    return scatter(k, t + 0.035, 5 + 3 * s, 0.26, 1.3, (u, i) => bead(k, u, out, between(k, 780, 1900) * lerp(1, 0.8, s), 0.19 - i * 0.012));
  },
  meadow(k, t, out, o, s) {
    thud(k, t, out, 112, 0.36, 0.09); mat(k, t, out, { n: 'leaf', rate: 0.75, lp: 3300, g: 0.5, a: 0.02, d: 0.26 });
    return scatter(k, t + 0.06, 6, 0.32, 1, (u) => pop(k, u, out, between(k, 270, 480), 0.17, 0.035));
  },
  reef(k, t, out, o, s) {
    thud(k, t, out, 98, 0.36, 0.1); mat(k, t + 0.01, out, { n: 'goo', rate: 1.1, lp: 1500, g: 0.4, a: 0.02, d: 0.3 });
    mat(k, t + 0.05, out, { n: 'fizz', rate: 0.65, lp: 2300, g: 0.22, a: 0.06, d: 0.4 });
    return scatter(k, t + 0.05, 7, 0.42, 0.9, (u) => bub(k, u, out, between(k, 260, 760), 0.2, 0.05));
  },
  maple(k, t, out, o, s) {
    thud(k, t, out, 98, 0.42, 0.1); mat(k, t, out, { n: 'crackle', rate: 1.3, bp: 1500, q: 0.6, g: 1.4, a: 0.004, h: 0.05, d: 0.2 });
    return mat(k, t + 0.02, out, { n: 'leaf', rate: 0.55, lp: 2700, g: 0.55, a: 0.02, d: 0.34 });
  },
  snow(k, t, out, o, s) {
    // packed snow: a dense crunch that squeaks shut
    mat(k, t, out, { n: 'pink', lp: [700, 300, 0.15], hp: 140, g: 0.5, a: 0.012, d: 0.15 });
    mat(k, t + 0.01, out, { n: 'creak', rate: 2.2, to: 1.6, bp: 1250, q: 0.8, g: 0.7, a: 0.02, h: 0.05, d: 0.1 });
    return mat(k, t + 0.01, out, { n: 'crumbs', rate: 1.7, bp: [2300, 1200, 0.16], q: 0.6, g: 1.1, a: 0.02, h: 0.06, d: 0.13 });
  },
  star(k, t, out, o, s) {
    thud(k, t, out, 105, 0.4, 0.12); mat(k, t, out, { n: 'fiber', lp: 2400, g: 0.3, a: 0.06, d: 0.4 });
    return scatter(k, t + 0.02, 11, 0.6, 1.2, (u, i) => bead(k, u, out, between(k, 700, 2100), 0.15 - i * 0.007));
  },
};
function splash(k, t, out, o = {}) {
  const s = clamp(o.size ?? 0.4), g = o.g ?? 1;
  mat(k, t, out, { n: 'pink', bp: [650, lerp(1700, 1150, s), 0.05, 560, 0.35], q: 0.7, g: 0.62 * g, a: 0.009, d: lerp(0.15, 0.4, s) });
  mat(k, t + 0.05, out, { n: 'fizz', rate: lerp(0.85, 0.6, s), lp: 2900, g: 0.32 * g, a: 0.05, d: lerp(0.22, 0.6, s) });
  mat(k, t + 0.02, out, { n: 'goo', rate: 1.25, lp: 1300, hp: 200, g: 0.4 * g, a: 0.015, d: lerp(0.14, 0.32, s) });
  return scatter(k, t + 0.04, 3 + s * 6, lerp(0.16, 0.5, s), 1, (u) => bub(k, u, out, between(k, 340, 900) * lerp(1, 0.75, s), 0.2 * g, 0.05));
}

export const FX = {
  land: (k, t, out, o) => (LAND[o.kind] || LAND.clay)(k, t, out, o, size(o), o.power ?? 0.5),
  crumbs: (k, t, out, o) => mat(k, t, out, { n: 'crumbs', rate: between(k, 0.85, 1.2), lp: 2400, g: 0.7, a: 0.02, h: 0.05, d: 0.28 + 0.2 * size(o) }),
  thwip(k, t, out, o) {
    const p = o.power ?? 0.6;
    mat(k, t, out, { n: 'fiber', bp: [2300, 700, 0.06], q: 0.9, g: 0.85, a: 0.002, d: 0.06 });
    tone(k, t, out, { f: lerp(430, 560, p), to: 210, glide: 0.075, g: 0.5, d: 0.1, type: 'triangle', lp: 1300 });
    tone(k, t + 0.02, out, { f: 330, to: 270, glide: 0.14, g: 0.2, d: 0.14, type: 'triangle', lp: 1200 });
    return mat(k, t + 0.012, out, { n: 'pink', bp: [520, lerp(900, 1350, p), 0.08, 460, 0.32], q: 0.9, g: 0.5 + 0.4 * p, a: 0.05, d: 0.26 });
  },
  lap(k, t, out, o) {
    const n = clamp((o.n || 1), 1, 7), len = 0.13 + 0.035 * n, r = 0.8 + 0.05 * n;
    mat(k, t, out, { n: 'zip', at: 0, rate: r, to: r * 1.5, lp: 2400 + 200 * n, g: 0.6, a: len * 0.6, h: len * 0.2, d: 0.06 });
    if (n > 1) mat(k, t + 0.012, out, { n: 'zip', at: 0.02, rate: r * 0.56, to: r * 0.86, lp: 1900, g: 0.24 + 0.05 * n, a: len * 0.7, h: len * 0.15, d: 0.08 });
    if (n > 2) mat(k, t, out, { n: 'pink', bp: [380, 900, len], q: 1.6, g: 0.1 * (n - 1), a: len * 0.8, d: 0.16 });
    let e = pop(k, t + len, out, 235 + 16 * n, 0.24, 0.05);
    for (let i = 1; i < Math.min(n, 5); i++) e = bead(k, t + len + i * between(k, 0.028, 0.045), out, between(k, 640, 1200), 0.1);
    return e;
  },
  smoosh(k, t, out, o) {
    const s = size(o), c = clamp(((o.chain || 1) - 1) / 4), f = lerp(1.18, 0.6, s) * (1 + 0.14 * c), L = lerp(0.1, 0.2, s);
    // squeeze: the film closes, then sucks open
    mat(k, t, out, { n: 'goo', rate: 1.15 * f, to: 0.8 * f, bp: [420 * f, 1650 * f * (1 + 0.5 * c), L, 560 * f, L * 2.4], q: 1.5, g: 1.5, a: 0.02, h: L, d: L * 1.4 });
    mat(k, t, out, { n: 'goo', rate: 0.66 * f, lp: 800, g: 0.5, a: 0.015, h: L * 0.8, d: L * 1.6 });
    mat(k, t, out, { n: 'creak', rate: 1.7 * f, to: 2.4 * f, bp: 900 * f, q: 1.2, g: 0.28, a: 0.03, d: L });
    thud(k, t + L * 0.85, out, 88 * f, 0.42, lerp(0.09, 0.17, s));
    pop(k, t + L, out, 225 * f, 0.62, lerp(0.06, 0.1, s));
    if (c > 0) scatter(k, t + L + 0.03, 2 + c * 7, 0.22, 1, (u) => pop(k, u, out, between(k, 400, 760) * (1 + c * 0.25), 0.15, 0.03));
    return scatter(k, t + L + 0.04, 3 + s * 4, 0.12 + 0.14 * s, 1, (u) => bub(k, u, out, between(k, 280, 620) * f, 0.18, 0.045));
  },
  splash,
  steam(k, t, out) {
    mat(k, t, out, { n: 'pink', bp: [1250, 2100, 0.12, 850, 0.9], q: 0.6, g: 0.5, a: 0.07, h: 0.08, d: 0.6 });
    mat(k, t + 0.02, out, { n: 'fizz', rate: 0.7, lp: 2400, g: 0.16, a: 0.08, d: 0.5 });
    return mat(k, t, out, { n: 'pink', lp: 460, hp: 140, g: 0.3, a: 0.05, d: 0.35 });
  },
  thunder(k, t, out) {
    // a storm the size of a teacup
    const e = scatter(k, t, 4, 0.55, 1.2, (u, i) => { mat(k, u, out, { n: 'brown', rate: 1.5, lp: [900, 260, 0.2], hp: 90, g: 0.7 - i * 0.13, a: 0.018, d: 0.3 }); return mat(k, u, out, { n: 'goo', rate: 0.42, bp: 560, q: 0.6, g: 0.95 - i * 0.16, a: 0.02, d: 0.22 }); });
    tone(k, t, out, { f: 230, to: 120, glide: 0.3, g: 0.22, a: 0.012, d: 0.4, type: 'triangle', lp: 700 }); return e;
  },
  eruption(k, t, out) {
    mat(k, t, out, { n: 'brown', rate: 1.3, lp: [260, 800, 0.22, 260, 1.1], hp: 80, g: 0.75, a: 0.12, h: 0.2, d: 0.8 });
    tone(k, t + 0.12, out, { f: 95, to: 215, glide: 0.13, g: 0.6, a: 0.03, d: 0.2 }); tone(k, t + 0.12, out, { f: 190, to: 450, glide: 0.13, g: 0.2, a: 0.03, d: 0.16 });
    mat(k, t + 0.1, out, { n: 'goo', rate: 0.6, lp: 1300, g: 0.8, a: 0.06, h: 0.3, d: 0.6 });
    mat(k, t + 0.25, out, { n: 'crackle', lp: 2800, rate: 0.85, g: 0.9, a: 0.08, h: 0.2, d: 0.7 });
    return scatter(k, t + 0.22, 8, 0.85, 1, (u) => pop(k, u, out, between(k, 130, 300), 0.36, 0.07));
  },
  sprout(k, t, out) {
    const f = between(k, 300, 520); mat(k, t, out, { n: 'leaf', rate: 0.8, lp: 3200, g: 0.28, a: 0.006, d: 0.06 });
    return pop(k, t + 0.01, out, f, 0.5, 0.042);
  },
  poke(k, t, out) {
    mat(k, t, out, { n: 'goo', rate: 1.2, bp: [500, 1200, 0.07, 600, 0.2], q: 1.2, g: 0.7, a: 0.01, h: 0.03, d: 0.1 });
    tone(k, t, out, { f: 420, to: 260, glide: 0.05, g: 0.36, a: 0.005, d: 0.09 });
    return tone(k, t + 0.07, out, { f: 270, to: 440, glide: 0.09, g: 0.34, a: 0.02, d: 0.13, type: 'triangle', lp: 1200 });
  },
  tap(k, t, out) { mat(k, t, out, { n: 'fiber', lp: 2100, g: 0.9, a: 0.003, d: 0.035 }); return tone(k, t, out, { f: 520, to: 310, glide: 0.03, g: 0.34, a: 0.003, d: 0.05, type: 'triangle', lp: 1300 }); },
  swap(k, t, out) { mat(k, t, out, { n: 'fiber', bp: [700, 1500, 0.09], q: 0.7, g: 0.6, a: 0.03, d: 0.07 }); FX.tap(k, t, out); return pop(k, t + 0.09, out, 260, 0.3, 0.04); },
  open(k, t, out) { mat(k, t, out, { n: 'fiber', bp: [600, 1700, 0.2], q: 0.6, g: 0.8, a: 0.07, h: 0.03, d: 0.16 }); return tone(k, t + 0.17, out, { f: 430, to: 270, glide: 0.05, g: 0.24, a: 0.006, d: 0.08, type: 'triangle', lp: 900 }); },
  close(k, t, out) { mat(k, t, out, { n: 'fiber', bp: [1600, 550, 0.17], q: 0.6, g: 0.8, a: 0.04, h: 0.02, d: 0.13 }); return tone(k, t + 0.12, out, { f: 390, to: 220, glide: 0.06, g: 0.3, a: 0.006, d: 0.09, type: 'triangle', lp: 900 }); },
  tuck(k, t, out) {
    // slides in, settles, the flap is patted down and the button closes
    mat(k, t, out, { n: 'fiber', bp: [650, 1500, 0.35], q: 0.5, g: 0.8, a: 0.16, h: 0.05, d: 0.22 });
    mat(k, t + 0.4, out, { n: 'fiber', rate: 0.78, bp: [1400, 520, 0.4], q: 0.5, g: 0.8, a: 0.12, h: 0.06, d: 0.26 });
    mat(k, t + 0.3, out, { n: 'creak', rate: 0.9, to: 0.7, lp: 1100, g: 0.16, a: 0.15, d: 0.3 });
    thud(k, t + 0.86, out, 92, 0.45, 0.12); thud(k, t + 1.08, out, 100, 0.32, 0.1);
    mat(k, t + 0.86, out, { n: 'fiber', rate: 0.8, lp: 1500, g: 0.4, a: 0.01, d: 0.14 });
    return pop(k, t + 1.34, out, 280, 0.34, 0.035);
  },
  stage(k, t, out) {
    mat(k, t, out, { n: 'pink', bp: [260, 1150, 0.62, 420, 1.5], q: 0.8, g: 0.6, a: 0.5, h: 0.06, d: 0.8 });
    warm(k, t, out, 0.34, 0.6, 1.0);
    mat(k, t + 0.1, out, { n: 'leaf', rate: 0.6, lp: 2600, g: 0.24, a: 0.45, d: 0.6 });
    scatter(k, t + 0.1, 13, 0.62, 0.6, (u, i) => pop(k, u, out, 170 + i * 12 + 130 * k.r(), 0.16 + i * 0.012, 0.045));
    thud(k, t + 0.62, out, 72, 0.6, 0.2);
    return scatter(k, t + 0.66, 7, 0.7, 1.2, (u) => bead(k, u, out, between(k, 620, 1500), 0.09));
  },
  fullGrown(k, t, out) {
    mat(k, t, out, { n: 'pink', bp: [240, 1300, 1.05, 480, 2.6], q: 0.7, g: 0.62, a: 0.95, h: 0.1, d: 1.7 });
    warm(k, t, out, 0.42, 1.05, 2.4);
    scatter(k, t + 0.15, 16, 0.9, 0.55, (u, i) => pop(k, u, out, between(k, 170, 330), 0.1 + i * 0.012, 0.05));
    thud(k, t + 1.05, out, 62, 0.8, 0.26); mat(k, t + 1.05, out, { n: 'goo', rate: 0.7, lp: 1300, g: 0.6, a: 0.02, d: 0.4 });
    scatter(k, t + 1.1, 30, 2.3, 1.35, (u) => pop(k, u, out, between(k, 210, 620), between(k, 0.16, 0.38), between(k, 0.035, 0.07)));
    mat(k, t + 1.15, out, { n: 'crumbs', rate: 1.25, lp: 2700, g: 0.4, a: 0.1, h: 0.7, d: 1.6 });
    return scatter(k, t + 1.2, 12, 2.4, 1, (u) => bead(k, u, out, between(k, 700, 1800), 0.09));
  },
  wish(k, t, out) {
    mat(k, t, out, { n: 'pink', lp: [350, 1200, 0.16], hp: 200, g: 0.3, a: 0.09, d: 0.14 });
    bub(k, t + 0.02, out, 360, 0.2, 0.05); bub(k, t + 0.1, out, 430, 0.24, 0.06); return pop(k, t + 0.2, out, 360, 0.42, 0.065);
  },
  wishGranted(k, t, out) {
    pop(k, t, out, 360, 0.6, 0.06); mat(k, t, out, { n: 'pink', lp: [1600, 420, 0.3], hp: 200, g: 0.42, a: 0.012, d: 0.3 });
    warm(k, t + 0.03, out, 0.2, 0.16, 0.6);
    scatter(k, t + 0.05, 6, 0.3, 1, (u) => pop(k, u, out, between(k, 300, 620), 0.24, 0.04));
    return scatter(k, t + 0.08, 9, 0.62, 1.2, (u) => bead(k, u, out, between(k, 720, 1900), 0.13));
  },
  moon(k, t, out) {
    tone(k, t, out, { f: 98, to: 147, glide: 0.8, g: 0.2, a: 0.12, h: 0.3, d: 0.9 }); tone(k, t, out, { f: 294, to: 441, glide: 0.8, g: 0.09, a: 0.16, h: 0.25, d: 0.8, type: 'triangle', lp: 1100 }); warm(k, t, out, 0.24, 0.3, 1.0);
    mat(k, t, out, { n: 'zip', at: 0, rate: 0.6, to: 1.1, lp: 2100, g: 0.7, a: 0.35, h: 0.1, d: 0.2 });
    thud(k, t + 0.5, out, 70, 0.55, 0.22); return mat(k, t + 0.1, out, { n: 'pink', bp: [320, 950, 0.5, 380, 1.4], q: 0.9, g: 0.8, a: 0.35, d: 0.8 });
  },
  compound: (k, t, out) => { mat(k, t, out, { n: 'fiber', lp: 2200, g: 0.2, a: 0.05, d: 0.25 }); return scatter(k, t + 0.04, 7, 0.42, 1.1, (u) => bead(k, u, out, between(k, 680, 1700), 0.15)); },
  unfold(k, t, out) { FX.open(k, t, out); mat(k, t + 0.2, out, { n: 'fiber', rate: 0.8, bp: [1300, 600, 0.3], q: 0.5, g: 0.6, a: 0.09, d: 0.25 }); return pop(k, t + 0.5, out, 230, 0.4, 0.06); },
  whale(k, t, out, o) {
    const c = k.c, e = c.createGain(), end = env(k, e.gain, t, 0.5, 0.5, 0.7, 1.1), a = vary(k, 1, 0.12); e.connect(out);
    for (const [m, g] of [[1, 0.6], [2, 0.42], [3, 0.18], [4, 0.07]]) {
      const s = c.createOscillator(), q = c.createGain(); q.gain.value = g; const f = s.frequency;
      f.setValueAtTime(150 * m * a, t); f.exponentialRampToValueAtTime(265 * m * a, t + 0.8); f.exponentialRampToValueAtTime(235 * m * a, t + 1.25); f.exponentialRampToValueAtTime(128 * m * a, t + 2.6);
      s.connect(q); q.connect(e); s.start(t); s.stop(end);
    } return end;
  },
  bird(k, t, out, o) {
    // small throats: quick soft slides with a flutter, never a held note
    const sp = o.sp ?? k.r(), n = 2 + (k.r() * 3 | 0), base = lerp(1750, 2500, sp); let e = t, u = t;
    for (let i = 0; i < n; i++) {
      const f = base * between(k, 0.88, 1.15), up = k.r() < 0.5, d = between(k, 0.035, 0.08), c = k.c, s = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain();
      s.frequency.setValueAtTime(f * (up ? 0.8 : 1.22), u); s.frequency.exponentialRampToValueAtTime(f * (up ? 1.18 : 0.8), u + d * 1.5);
      v.frequency.value = between(k, 32, 52); vg.gain.value = f * 0.045; v.connect(vg); vg.connect(s.frequency);
      e = env(k, g.gain, u, 0.3, d * 0.4, d * 0.2, d); s.connect(g); g.connect(out); s.start(u); v.start(u); s.stop(e); v.stop(e);
      mat(k, u, out, { n: 'pink', bp: f, q: 3, g: 0.05, a: d * 0.4, d }); u += between(k, 0.09, 0.19);
    } return e;
  },
  resident: (k, t, out, o) => (WHO[o.type] || WHO.gnome)(k, t, out, o),
  voice: (k, t, out, o) => say(k, t, out, o.say || 'mm', o),
};
/** Warm breath: air blown across soft tubes, with a hint of body. Static, so it reads as glow. */
function warm(k, t, out, g, a, d) {
  let e = t; for (const [f, q, v] of [[147, 14, 1.6], [220, 18, 1.8], [331, 20, 1.7], [442, 22, 1.2], [662, 24, 0.7]]) e = mat(k, t, out, { n: 'pink', bp: f, q, g: g * v * 2.4, a, h: 0.05, d, by: 0.01 });
  for (const f of [147, 220.6, 330]) tone(k, t, out, { f, g: g * 0.11, a, h: 0.05, d, type: 'triangle', lp: 800, by: 0.006 });
  return e;
}
/** One stitch: the needle pops the cloth, then the thread runs through. */
function stitch(k, t, out, g = 1, len = 0.1) {
  mat(k, t, out, { n: 'crumbs', bp: 1500, q: 0.8, g: 0.9 * g, a: 0.0015, d: 0.02 }); tone(k, t, out, { f: 390, to: 260, glide: 0.03, g: 0.24 * g, a: 0.003, d: 0.045 });
  return mat(k, t + 0.03, out, { n: 'zip', at: 0.02, rate: 0.95, to: 1.5, lp: 2500, g: 0.42 * g, a: len * 0.6, h: len * 0.2, d: 0.05 });
}
Object.assign(FX, {
  hoop(k, t, out, o) {
    // a skin of cloth in a wooden ring: pop, then the thread follows through
    const s = clamp(((o.streak || 1) - 1) / 6), taut = 1 + 0.16 * s, len = 0.12 + 0.12 * s;
    for (const [m, g, d] of [[1, 0.6, 0.09], [1.59, 0.3, 0.06], [2.3, 0.16, 0.04]]) tone(k, t, out, { f: 330 * m * taut, to: 235 * m * taut, glide: 0.05, g, a: 0.003, d });
    mat(k, t, out, { n: 'fiber', bp: [1900, 800, 0.06], q: 0.7, g: 1, a: 0.002, d: 0.05 }); thud(k, t, out, 96, 0.3, 0.09);
    mat(k, t + 0.045, out, { n: 'zip', at: 0, rate: 0.85 * taut, to: 1.45 * taut, lp: 2500, g: 0.6, a: len * 0.6, h: len * 0.2, d: 0.07 });
    if (s > 0) { mat(k, t + 0.06, out, { n: 'zip', at: 0.03, rate: 0.5 * taut, to: 0.85, lp: 1800, g: 0.3 + 0.3 * s, a: len * 0.7, h: len * 0.2, d: 0.09 }); mat(k, t + 0.03, out, { n: 'pink', bp: [420, 1000, len], q: 1, g: 0.45 * s, a: len, d: 0.2 }); }
    scatter(k, t + 0.05 + len, 1 + s * 6, 0.05 + 0.2 * s, 1, (u) => pop(k, u, out, between(k, 270, 460), 0.2, 0.04));
    if (o.gold) { warm(k, t + 0.04, out, 0.22, 0.14, 0.55); scatter(k, t + 0.07, 9, 0.5, 1.2, (u) => bead(k, u, out, between(k, 720, 1700), 0.16)); }
  },
  streakEnd(k, t, out) {
    // the thread goes slack and settles on the felt
    mat(k, t, out, { n: 'fiber', rate: 1, to: 0.6, bp: [950, 380, 0.42], q: 0.7, g: 0.8, a: 0.07, h: 0.08, d: 0.3 }); mat(k, t, out, { n: 'creak', rate: 1, to: 0.55, lp: 1000, g: 0.22, a: 0.06, h: 0.05, d: 0.28 });
    tone(k, t + 0.02, out, { f: 390, to: 235, glide: 0.36, g: 0.16, a: 0.06, h: 0.08, d: 0.26, type: 'triangle', lp: 900 }); thud(k, t + 0.4, out, 92, 0.24, 0.1);
  },
  spot(k, t, out, o) {
    // ripe and wet, then everything opens at once
    mat(k, t, out, { n: 'goo', rate: 0.95, bp: [420, 1500, 0.16, 600, 0.5], q: 1.1, g: 1.5, a: 0.02, h: 0.12, d: 0.3 }); thud(k, t, out, 76, 0.55, 0.16); pop(k, t + 0.13, out, 235, 0.55, 0.085);
    mat(k, t + 0.12, out, { n: 'leaf', rate: 0.65, lp: 2900, g: 0.4, a: 0.12, d: 0.45 }); mat(k, t + 0.1, out, { n: 'pink', bp: [360, 1100, 0.3, 480, 0.9], q: 0.8, g: 0.5, a: 0.2, d: 0.5 }); warm(k, t + 0.1, out, 0.24, 0.22, 0.6);
    scatter(k, t + 0.16, 12, 0.55, 1.1, (u, i) => pop(k, u, out, between(k, 230, 390) + i * 9, 0.3 - i * 0.012, 0.05)); scatter(k, t + 0.2, 6, 0.5, 1, (u) => bub(k, u, out, between(k, 320, 720), 0.18, 0.05));
  },
  bop(k, t, out) {
    thud(k, t, out, 112, 0.7, 0.1); tone(k, t, out, { f: 460, to: 270, glide: 0.05, g: 0.4, a: 0.004, d: 0.1 }); mat(k, t, out, { n: 'pink', lp: [1100, 380, 0.1], hp: 170, g: 0.7, a: 0.006, d: 0.12 });
    tone(k, t + 0.09, out, { f: 300, to: 420, glide: 0.07, g: 0.2, a: 0.015, d: 0.1, type: 'triangle', lp: 1100 }); say(k, t + 0.055, out, 'yip', { f0: 600, tract: 1.45, soft: 0.42 });
    mat(k, t + 0.12, out, { n: 'flutter', rate: 1.25, lp: 1800, g: 0.45, a: 0.04, h: 0.06, d: 0.25 });
  },
  goal(k, t, out) {
    let u = t; for (let i = 0; i < 5; i++) { stitch(k, u, out, 0.8 + 0.06 * i, 0.09); u += 0.165 - i * 0.012; }
    thud(k, u + 0.02, out, 88, 0.5, 0.13); mat(k, u + 0.02, out, { n: 'fiber', lp: 1500, g: 0.45, a: 0.01, d: 0.14 });
    warm(k, u - 0.1, out, 0.36, 0.3, 0.9); mat(k, u - 0.15, out, { n: 'pink', bp: [300, 1050, 0.38, 420, 1.2], q: 0.8, g: 0.5, a: 0.32, d: 0.7 }); scatter(k, u + 0.08, 8, 0.6, 1.1, (v) => pop(k, v, out, between(k, 240, 480), 0.2, 0.05));
  },
  knead(k, t, out, o) {
    const b = o.big ? 1 : 0, f = lerp(1.15, 0.85, b), h = 0.02 + 0.1 * b;
    mat(k, t, out, { n: 'goo', rate: 0.95 * f, bp: [480, 1050 * f, h + 0.05, 520, h * 2 + 0.12], q: 0.9, g: 1.1, a: 0.012 + 0.03 * b, h, d: 0.08 + 0.12 * b });
    tone(k, t, out, { f: 330 * f, to: 215 * f, glide: 0.05, g: 0.3, a: 0.006, d: 0.07 + 0.05 * b }); if (b) { mat(k, t + 0.03, out, { n: 'creak', rate: 1.2, to: 0.9, lp: 1100, g: 0.2, a: 0.06, d: 0.16 }); bub(k, t + 0.2, out, 310, 0.3, 0.06); }
  },
  camera(k, t, out) {
    // flap up, button through its hole, flap down
    mat(k, t, out, { n: 'fiber', bp: [700, 1900, 0.07], q: 0.6, g: 1, a: 0.03, d: 0.05 }); thud(k, t + 0.1, out, 128, 0.4, 0.06); pop(k, t + 0.1, out, 390, 0.4, 0.03); mat(k, t + 0.1, out, { n: 'crumbs', bp: 1700, q: 0.8, g: 1.5, a: 0.0015, d: 0.025 });
    mat(k, t + 0.19, out, { n: 'fiber', bp: [1700, 600, 0.08], q: 0.6, g: 1, a: 0.02, d: 0.07 }); thud(k, t + 0.26, out, 104, 0.45, 0.08); mat(k, t + 0.26, out, { n: 'crumbs', bp: 1150, q: 0.8, g: 1.1, a: 0.002, d: 0.025 });
  },
});
const blub = (k, t, out, n = 4, f = 420) => scatter(k, t, n, 0.09 * n, 1, (u) => bub(k, u, out, f * between(k, 0.75, 1.4), 0.32, 0.055));
/** A hello from each resident. */
const WHO = {
  sheep: (k, t, out) => say(k, t, out, 'baa', { f0: 330, tract: 1.05 }),
  fish: (k, t, out) => blub(k, t, out, 5, 520),
  crab: (k, t, out) => scatter(k, t, 6, 0.36, 1, (u) => { mat(k, u, out, { n: 'crumbs', bp: 1300, q: 1, g: 0.9, a: 0.0015, d: 0.03 }); return tone(k, u, out, { f: 560, to: 420, glide: 0.02, g: 0.25, a: 0.002, d: 0.03 }); }),
  bird: (k, t, out) => FX.bird(k, t, out, {}),
  gnome: (k, t, out) => say(k, t, out, 'hup', { f0: 290, tract: 1.05 }),
  boat: (k, t, out) => { mat(k, t, out, { n: 'creak', rate: 0.62, to: 0.8, lp: 1300, g: 0.6, a: 0.12, h: 0.12, d: 0.2 }); thud(k, t + 0.36, out, 118, 0.45, 0.08); return splash(k, t + 0.42, out, { size: 0.15, g: 0.45 }); },
  whale: (k, t, out) => FX.whale(k, t, out, {}),
  penguin: (k, t, out) => { say(k, t, out, 'hup', { f0: 390, tract: 1.2, trem: 26 }); return say(k, t + 0.27, out, 'hup', { f0: 430, tract: 1.2, trem: 26 }); },
  fox: (k, t, out) => { say(k, t, out, 'yip', { f0: 440, tract: 1.15 }); return say(k, t + 0.22, out, 'yip', { f0: 480, tract: 1.15 }); },
  capybara: (k, t, out) => { say(k, t, out, 'mm', { f0: 275, tract: 1.1 }); return blub(k, t + 0.35, out, 3, 300); },
  turtle: (k, t, out) => { blub(k, t, out, 3, 330); return say(k, t + 0.3, out, 'mm', { f0: 300, tract: 1.15 }); },
  giraffe: (k, t, out) => { mat(k, t, out, { n: 'leaf', rate: 0.6, lp: 2600, g: 0.5, a: 0.04, d: 0.2 }); return say(k, t + 0.2, out, 'mm', { f0: 285, tract: 1.05 }); },
  dragon: (k, t, out) => { say(k, t, out, 'hup', { f0: 230, tract: 0.95, trem: 32 }); mat(k, t + 0.22, out, { n: 'crackle', lp: 2800, g: 0.9, a: 0.02, d: 0.35 }); return mat(k, t + 0.2, out, { n: 'pink', bp: [800, 1500, 0.12, 700, 0.5], q: 0.7, g: 0.5, a: 0.05, d: 0.35 }); },
  fireflies: (k, t, out) => scatter(k, t, 9, 0.75, 1, (u) => bead(k, u, out, between(k, 900, 1800), 0.16)),
  lighthouse: (k, t, out) => { tone(k, t, out, { f: 196, to: 188, glide: 0.8, g: 0.2, a: 0.12, h: 0.4, d: 0.4, type: 'triangle', lp: 700 }); return tone(k, t, out, { f: 294, to: 282, glide: 0.8, g: 0.3, a: 0.14, h: 0.4, d: 0.4, type: 'sawtooth', lp: 620 }); },
  balloon: (k, t, out) => { mat(k, t, out, { n: 'pink', bp: [420, 1000, 0.25, 420, 0.8], q: 0.7, g: 0.8, a: 0.15, h: 0.15, d: 0.35 }); return mat(k, t + 0.5, out, { n: 'creak', rate: 1, lp: 1200, g: 0.3, a: 0.05, d: 0.2 }); },
  rabbit: (k, t, out) => { thud(k, t, out, 118, 0.55, 0.07); thud(k, t + 0.14, out, 126, 0.55, 0.07); thud(k, t + 0.36, out, 112, 0.6, 0.08); return say(k, t + 0.5, out, 'yip', { f0: 520, tract: 1.35, soft: 0.5 }); },
  moth: (k, t, out) => { mat(k, t, out, { n: 'flutter', lp: 2100, g: 0.9, a: 0.05, h: 0.2, d: 0.2 }); say(k, t + 0.32, out, 'mm', { f0: 440, tract: 1.3, soft: 0.7 }); },
  snail: (k, t, out) => { mat(k, t, out, { n: 'goo', rate: 0.8, to: 1.1, lp: 1300, g: 0.7, a: 0.12, h: 0.12, d: 0.2 }); for (const [u, f] of [[0.34, 1180], [0.43, 960]]) { bead(k, t + u, out, f, 0.4); mat(k, t + u, out, { n: 'crumbs', bp: 1500, q: 0.8, g: 0.8, a: 0.0015, d: 0.03 }); } mat(k, t + 0.5, out, { n: 'pink', bp: [900, 1500, 0.1, 800, 0.3], q: 0.8, g: 0.4, a: 0.05, d: 0.2 }); },
  hedgehog: (k, t, out) => { for (const u of [0, 0.13, 0.25]) mat(k, t + u, out, { n: 'pink', bp: [950, 1500, 0.06], q: 1.4, g: 0.8, a: 0.03, d: 0.04 }); mat(k, t + 0.4, out, { n: 'crumbs', rate: 1.3, lp: 2600, g: 0.8, a: 0.03, h: 0.06, d: 0.16 }); say(k, t + 0.42, out, 'mm', { f0: 390, tract: 1.3, soft: 0.6 }); },
  owl: (k, t, out) => say(k, t, out, 'hoo', { f0: 330, tract: 1.05 }),
  moose: (k, t, out) => { say(k, t, out, 'moo', { f0: 225, tract: 0.98 }); scatter(k, t + 0.35, 5, 0.4, 1, (u) => bead(k, u, out, between(k, 900, 1600), 0.09)); },
  otter: (k, t, out) => { for (const [u, f] of [[0, 500], [0.15, 560], [0.29, 520]]) say(k, t + u, out, 'yip', { f0: f, tract: 1.3 }); splash(k, t + 0.42, out, { size: 0.12, g: 0.5 }); },
  camel: (k, t, out) => { say(k, t, out, 'moo', { f0: 215, tract: 1, trem: 15 }); mat(k, t + 0.7, out, { n: 'nibble', rate: 0.7, lp: 1600, g: 0.5, a: 0.03, h: 0.2, d: 0.12 }); },
  phoenix: (k, t, out) => { say(k, t, out, 'yip', { f0: 590, tract: 1.4 }); say(k, t + 0.17, out, 'yip', { f0: 650, tract: 1.4 }); mat(k, t + 0.2, out, { n: 'crackle', lp: 2700, g: 0.8, a: 0.03, h: 0.08, d: 0.3 }); mat(k, t + 0.2, out, { n: 'pink', bp: [600, 1200, 0.1, 600, 0.4], q: 0.8, g: 0.3, a: 0.05, d: 0.25 }); },
  polarbear: (k, t, out) => { mat(k, t, out, { n: 'goo', rate: 1.2, to: 1.6, bp: [600, 1300, 0.2], q: 1.2, g: 0.5, a: 0.12, d: 0.08 }); say(k, t + 0.3, out, 'yum', { f0: 235, tract: 1 }); thud(k, t + 0.86, out, 125, 0.3, 0.06); },
  narwhal: (k, t, out) => { for (const [m, g] of [[1, 0.34], [2, 0.14], [3, 0.05]]) { tone(k, t, out, { f: 300 * m, to: 470 * m, glide: 0.4, g, a: 0.12, h: 0.24, d: 0.22, by: 0 }); tone(k, t + 0.42, out, { f: 470 * m, to: 350 * m, glide: 0.35, g: g * 0.8, a: 0.1, h: 0.12, d: 0.25, by: 0 }); } blub(k, t + 0.7, out, 3, 480); },
  cat: (k, t, out) => { const q = k.c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 1700; q.connect(out); say(k, t, q, 'meow', { f0: 400, tract: 1.25 }); mat(k, t + 0.6, q, { n: 'creak', rate: 0.42, lp: 620, g: 0.5, a: 0.1, h: 0.2, d: 0.25, by: 0.02 }); },
  octopus: (k, t, out) => { blub(k, t, out, 4, 400); scatter(k, t + 0.1, 5, 0.5, 1, (u) => { mat(k, u, out, { n: 'crumbs', bp: 1300, q: 0.8, g: 1, a: 0.0015, d: 0.03 }); return bead(k, u, out, between(k, 620, 980), 0.2); }); for (const u of [0.42, 0.54]) pop(k, t + u, out, between(k, 260, 360), 0.32, 0.05); },
  ufo(k, t, out) {
    const c = k.c, v = c.createOscillator(), vg = c.createGain(), s = c.createOscillator(), e = c.createGain(), q = c.createBiquadFilter(); q.frequency.value = 900; q.Q.value = 0.5; s.type = 'triangle';
    v.frequency.setValueAtTime(5, t); v.frequency.linearRampToValueAtTime(9, t + 1); vg.gain.value = 55; v.connect(vg); vg.connect(s.frequency);
    s.frequency.setValueAtTime(260, t); s.frequency.exponentialRampToValueAtTime(420, t + 1.1); const end = env(k, e.gain, t, 0.4, 0.15, 0.5, 0.4);
    s.connect(q); q.connect(e); e.connect(out); s.start(t); v.start(t); s.stop(end); v.stop(end); mat(k, t, out, { n: 'fiber', lp: 1500, g: 0.2, a: 0.2, h: 0.3, d: 0.4 }); return end;
  },
};
export const RESIDENTS = Object.keys(WHO), KINDS = Object.keys(LAND);
