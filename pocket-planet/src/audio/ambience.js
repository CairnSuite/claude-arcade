// The planet's own weather and wildlife, heard from just above it. Layers start only when needed,
// cross-fade over seconds, and stop their nodes again when they have been silent for a while.
import { TAU, clamp } from './textures.js';
const SUN = -2.36;

/** Read the world into a few 0..1 levels. `L` is reused so nothing is allocated. */
export function readWorld(w, L) {
  const p = w.planet, N = p.N || p.water.length; let wet = 0, dayG = 0, nightG = 0, hot = 0, snow = 0, n = 0;
  for (let i = 0; i < N; i += 8) {
    n++; const sun = Math.cos(p.spin + i / N * TAU - SUN), dry = p.water[i] < 0.6;
    if (!dry) wet++; else { const g = p.green[i]; if (sun > 0) dayG += g; else nightG += g; snow += p.snow[i]; }
    if (p.heat[i] > 0.35) hot += p.heat[i];
  }
  let rain = 0, trees = 0, volcano = 0;
  for (const c of w.clouds || []) rain += c.rain * c.size / (c.size > 4 ? 40 : 1);
  for (const q of w.props || []) { const s = q.sprite; if (s.startsWith('tree') || s === 'world_tree') trees++; else if (s.startsWith('volcano')) volcano++; }
  const grow = clamp(w.growth || 0);
  L.sea = clamp(wet / n * 1.7) * (0.45 + 0.55 * grow); L.leaves = clamp((dayG + nightG) / n * 1.1 + trees * 0.035) * (0.4 + 0.6 * grow);
  L.birds = clamp(dayG / n * 3) * clamp(trees / 5 + 0.1); L.crickets = clamp(nightG / n * 3) * clamp(grow * 2.4);
  L.rain = clamp(rain * 0.6); L.rumble = clamp(volcano * 0.55 + hot / n * 1.6) * clamp(grow * 2 + 0.2); L.wind = clamp(grow * 0.75 + snow / n * 0.8); L.bed = 0.5 + 0.5 * grow;
  return L;
}
export const silence = () => ({ bed: 0, wind: 0, sea: 0, leaves: 0, birds: 0, crickets: 0, rain: 0, rumble: 0 });

export function createAmbience(c, k, out) {
  const loop = (n, rate, off) => { const s = c.createBufferSource(); s.buffer = k.tex(n); s.loop = true; s.playbackRate.value = rate; s._off = off ?? k.r() * 1.5; return s; };
  const fil = (type, f, q = 0.5) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
  const lfo = (f, depth, ...to) => { const o = c.createOscillator(), g = gain(depth); o.frequency.value = f * (0.9 + 0.2 * k.r()); o.connect(g); to.forEach((x) => g.connect(x)); return o; };
  const chain = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
  const pan = (x) => { if (!c.createStereoPanner) return gain(1); const p = c.createStereoPanner(); p.pan.value = x; return p; };
  const MAKE = {
    bed(o) { // breath in soft tubes over wool: a glow with no pulse
      const a = loop('pink', 0.8), src = [a]; const g0 = gain(0.42); chain(a, fil('lowpass', 520), g0, o);
      for (const [f, q, v, l] of [[110, 9, 1.5, 0.05], [165, 11, 1.4, 0.071], [220, 13, 1.2, 0.043], [330, 15, 0.8, 0.062]]) { const s = loop('pink', 0.9 + k.r() * 0.2), g = gain(v); chain(s, fil('bandpass', f, q), g, o); src.push(s, lfo(l, v * 0.45, g.gain)); }
      return src;
    },
    wind(o) { const s = loop('pink', 0.9), b = fil('bandpass', 430, 0.9), g = gain(0.6); chain(s, b, g, o); return [s, lfo(0.083, 170, b.frequency), lfo(0.061, 0.34, g.gain)]; },
    sea(o) { // two washes out of step, each brightening as it breaks
      const src = []; for (const [x, f, off] of [[-0.35, 0.115, 0], [0.35, 0.087, 1.9]]) {
        const s = loop('pink', 0.95, off), b = fil('lowpass', 780, 0.3), g = gain(0.5), z = loop('fizz', 0.55), zg = gain(0.09); const p = pan(x);
        chain(s, b, fil('highpass', 150), g, p, o); chain(z, fil('lowpass', 2300), zg, p); const l = lfo(f, 1, zg.gain); l.disconnect(); const g1 = gain(430), g2 = gain(0.36), g3 = gain(0.08);
        l.connect(g1); g1.connect(b.frequency); l.connect(g2); g2.connect(g.gain); l.connect(g3); g3.connect(zg.gain); src.push(s, z, l);
      } return src;
    },
    leaves(o) { const src = []; for (const [x, r, f] of [[-0.4, 0.72, 0.097], [0.4, 0.62, 0.071]]) { const s = loop('leaf', r), g = gain(0.5); chain(s, fil('lowpass', 3000), g, pan(x), o); src.push(s, lfo(f, 0.4, g.gain)); } return src; },
    crickets(o) { const s = loop('cricket', 0.92); chain(s, fil('lowpass', 3300, 0.4), pan(0.45), o); const s2 = loop('cricket', 0.84, 2.6), g = gain(0.4); chain(s2, fil('lowpass', 3000, 0.4), g, pan(0.1), o); return [s, s2]; },
    rain(o) { const src = []; for (const [x, r] of [[-0.5, 0.8], [0.5, 0.71]]) { const s = loop('rain', r); chain(s, fil('lowpass', 3600), pan(x), o); src.push(s); } return src; },
    rumble(o) { const s = loop('brown', 1.1), g = gain(0.8), m = loop('goo', 0.38), mg = gain(0.3); chain(s, fil('lowpass', 210), g, o); chain(m, fil('bandpass', 380, 0.8), mg, o); return [s, m, lfo(0.19, 0.3, g.gain), lfo(0.27, 0.2, mg.gain)]; },
  };
  const MIX = { bed: 0.1, wind: 0.1, sea: 0.22, leaves: 0.14, crickets: 0.03, rain: 0.19, rumble: 0.16 };
  const live = {};
  return {
    live,
    /** Aim every layer at its level; call a few times a second. */
    set(L, tc = 2.4) {
      const t = c.currentTime; let all = 0; for (const n in MIX) if (n !== 'bed') all += L[n] || 0;
      const room = 1 / Math.sqrt(1 + 0.3 * all); // a busy planet stays as gentle as a quiet one
      for (const n in MIX) {
        let l = live[n]; const v = (L[n] || 0) * room;
        if (!l) { if (v < 0.02) continue; const g = gain(0); g.connect(out); const src = MAKE[n](g); for (const s of src) s._off === undefined ? s.start(t) : s.start(t, s._off); l = live[n] = { g, src, v: 0, quiet: 0 }; }
        if (Math.abs(v - l.v) > 0.004) { l.v = v; l.g.gain.setTargetAtTime(v * MIX[n], t, tc); l.quiet = t; }
        if (v < 0.02 && t - l.quiet > tc * 8) { for (const s of l.src) s.stop(); l.g.disconnect(); delete live[n]; }
      }
    },
  };
}
