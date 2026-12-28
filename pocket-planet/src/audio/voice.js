// The planet's voice: a soft throat (rounded harmonics plus breath) through three moving formants.
// No words. Each phrase is drawn fresh, so it never says the same thing twice.
const V = { m: [330, 900, 2100, 0.6], u: [360, 820, 2250, 0.9], o: [480, 880, 2400, 1], a: [760, 1220, 2600, 1], e: [560, 1650, 2500, 1], i: [330, 2050, 2800, 0.85] };
// syllable: d seconds, p pitch points [at 0..1, ratio], v vowel points, g loudness, b breath
const PHRASE = {
  mm: (r) => [{ d: 0.26 + 0.12 * r(), p: [[0, 1], [0.5, 1.07], [1, 0.94]], v: [[0, 'm'], [1, 'm']], g: 0.9 }],
  huh: (r) => [{ d: 0.3 + 0.08 * r(), p: [[0, 0.92], [0.35, 0.9], [1, 1.34 + 0.12 * r()]], v: [[0, 'm'], [0.6, 'm'], [1, 'u']], g: 0.9 }],
  ooh: (r) => [{ d: 0.42 + 0.16 * r(), p: [[0, 0.95], [0.35, 1.28 + 0.1 * r()], [1, 0.98]], v: [[0, 'u'], [0.4, 'o'], [1, 'u']], b: 0.14 }],
  oop: (r) => [{ d: 0.13, p: [[0, 0.95], [1, 1.45 + 0.15 * r()]], v: [[0, 'o'], [1, 'u']], b: 0.12 }],
  yum: (r) => [{ d: 0.46 + 0.1 * r(), p: [[0, 0.98], [0.3, 1.08], [0.52, 1.26], [1, 0.86]], v: [[0, 'm'], [0.26, 'm'], [0.36, 'i'], [0.54, 'a'], [0.72, 'o'], [0.86, 'm'], [1, 'm']] }],
  nom: (r) => Array.from({ length: 2 + (r() * 2 | 0) }, (_, i) => ({ gap: 0.04, d: 0.13, p: [[0, 1.05 - i * 0.05], [1, 0.92]], v: [[0, 'm'], [0.4, 'a'], [0.8, 'm'], [1, 'm']], g: 0.95 - i * 0.12 })),
  giggle(r) { const n = 3 + (r() * 3 | 0), v = r() < 0.5 ? 'e' : 'i', top = 1.12 + 0.14 * r(); return Array.from({ length: n }, (_, i) => ({ gap: 0.042 + 0.022 * r(), d: 0.082 + 0.025 * r(), p: [[0, (top - i * 0.055) * 1.07], [0.35, (top - i * 0.055) * 1.16], [1, (top - i * 0.055) * 0.9]], v: [[0, v], [1, i === n - 1 ? 'u' : v]], g: 0.95 - i * 0.12, b: 0.32 })); },
  yay: (r) => [{ d: 0.5 + 0.1 * r(), p: [[0, 0.95], [0.3, 1.24], [0.6, 1.44], [1, 1.1]], v: [[0, 'u'], [0.25, 'i'], [0.5, 'e'], [1, 'i']], b: 0.12 }],
  yawn: (r) => [{ d: 1.15 + 0.3 * r(), p: [[0, 0.86], [0.38, 1.3], [0.7, 1.02], [1, 0.68]], v: [[0, 'u'], [0.35, 'a'], [0.7, 'o'], [1, 'm']], b: 0.5, g: 0.85, soft: 1 }],
  aww: (r) => [{ d: 0.52, p: [[0, 1.12], [0.3, 1.05], [1, 0.76]], v: [[0, 'a'], [0.5, 'o'], [1, 'u']], b: 0.2, g: 0.8 }],
  dizzy: (r) => [{ d: 0.85, p: [[0, 1], [0.18, 1.2], [0.36, 0.96], [0.54, 1.18], [0.72, 0.92], [0.88, 1.06], [1, 0.84]], v: [[0, 'u'], [0.2, 'o'], [0.4, 'u'], [0.6, 'o'], [0.8, 'u'], [1, 'm']], b: 0.15 }],
  hum: (r) => { const a = 0.92 + 0.16 * r(); return [{ d: 0.42 + 0.2 * r(), p: [[0, a], [0.5, a * 1.12], [1, a * 1.03]], v: [[0, 'm'], [1, 'm']], g: 0.7, soft: 1 }, { gap: 0.05, d: 0.36 + 0.3 * r(), p: [[0, a * 0.98], [0.4, a * 0.9], [1, a * 0.82]], v: [[0, 'm'], [0.5, 'u'], [1, 'm']], g: 0.6, soft: 1 }]; },
  snooze: (r) => [{ d: 1.0, p: [[0, 0.6], [1, 0.68]], v: [[0, 'u'], [1, 'o']], g: 0.1, b: 7, soft: 1 }, { gap: 0.18, d: 1.25, p: [[0, 0.7], [1, 0.58]], v: [[0, 'o'], [0.5, 'u'], [1, 'm']], g: 0.16, b: 4, soft: 1 }],
  baa: (r) => [{ d: 0.62 + 0.2 * r(), p: [[0, 1], [0.3, 1.05], [1, 0.9]], v: [[0, 'm'], [0.12, 'e'], [0.7, 'a'], [1, 'e']], trem: 8.5, b: 0.1 }],
  hoo: (r) => [{ d: 0.15, p: [[0, 0.98], [0.5, 1.06], [1, 0.97]], v: [[0, 'u'], [1, 'u']], b: 0.35, g: 0.8 }, { gap: 0.07, d: 0.38 + 0.1 * r(), p: [[0, 1], [0.3, 1.1], [1, 0.88]], v: [[0, 'u'], [0.4, 'o'], [1, 'u']], b: 0.35 }],
  moo: (r) => [{ d: 0.66 + 0.16 * r(), p: [[0, 0.9], [0.4, 1.1], [1, 0.84]], v: [[0, 'm'], [0.22, 'm'], [0.45, 'o'], [1, 'u']], b: 0.14 }],
  meow: (r) => [{ d: 0.5 + 0.12 * r(), p: [[0, 0.9], [0.35, 1.3 + 0.1 * r()], [1, 0.92]], v: [[0, 'm'], [0.14, 'i'], [0.45, 'a'], [0.8, 'o'], [1, 'u']], b: 0.1 }],
  hup: (r) => [{ d: 0.15 + 0.04 * r(), p: [[0, 1.05], [0.4, 1.2], [1, 0.85]], v: [[0, 'a'], [1, 'o']], b: 0.2 }],
  yip: (r) => [{ d: 0.11, p: [[0, 0.9], [0.5, 1.35], [1, 1.05]], v: [[0, 'i'], [0.5, 'a'], [1, 'e']], b: 0.15 }],
};
export const PHRASES = Object.keys(PHRASE);
const waves = new WeakMap();
function throat(c) {
  let w = waves.get(c); if (w) return w;
  const n = 20, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) im[i] = Math.pow(i, -1.45) * Math.exp(-i / 11);
  w = c.createPeriodicWave(re, im); waves.set(c, w); return w;
}
/** o: { grown 0..1, f0, tract, trem, soft } */
export function say(k, t0, out, name, o = {}) {
  const c = k.c, r = k.r, syl = (PHRASE[name] || PHRASE.mm)(r), grown = o.grown ?? 0.3;
  const f0 = (o.f0 || 415 - 120 * grown) * (0.95 + 0.1 * r()), tract = (o.tract || 1.3 - 0.17 * grown) * (0.98 + 0.04 * r());
  const osc = c.createOscillator(), air = c.createBufferSource(), airG = c.createGain(), src = c.createGain(), e = c.createGain(), lp = c.createBiquadFilter();
  osc.setPeriodicWave(throat(c)); air.buffer = k.tex('pink'); air.loop = true; airG.gain.value = 0;
  osc.connect(src); air.connect(airG); airG.connect(src); lp.type = 'lowpass'; lp.frequency.value = 3300; lp.Q.value = 0.3; e.gain.value = 0;
  const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5 + r() * 1.6; vg.gain.value = 16; vib.connect(vg); vg.connect(osc.detune);
  const shake = c.createBufferSource(), sg = c.createGain(); shake.buffer = k.tex('brown'); shake.loop = true; shake.playbackRate.value = 0.03; sg.gain.value = 90; shake.connect(sg); sg.connect(osc.detune);
  const fm = [0, 1, 2].map((i) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = 'bandpass'; b.Q.value = [3.2, 5.5, 7][i]; g.gain.value = [1, 0.5, 0.2][i]; src.connect(b); b.connect(g); g.connect(e); return b.frequency; });
  const chest = c.createBiquadFilter(), cg = c.createGain(); chest.type = 'lowpass'; chest.frequency.value = f0 * 1.5; chest.Q.value = 0.3; cg.gain.value = 0.3; osc.connect(chest); chest.connect(cg); cg.connect(e);
  let last = e; const trem = o.trem || syl[0].trem;
  if (trem) { const a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); a.gain.value = 0.68; l.frequency.value = trem; lg.gain.value = 0.3; l.connect(lg); lg.connect(a.gain); l.start(t0); e.connect(a); last = a; k._l = l; }
  last.connect(lp); lp.connect(out);
  let t = t0 + 0.004, first = true;
  for (const s of syl) {
    t += s.gap || 0; const d = s.d, g = (s.g ?? 1) * (o.soft ?? 1) * 0.5, a = Math.min(s.soft ? 0.3 * d : 0.028, d * 0.35), rel = s.soft ? 0.4 * d : Math.min(0.09, d * 0.5);
    let pu = 0, pp = s.p[0][1]; // pitch eases between its points, the way a throat does
    for (const [u, p] of s.p) { if (u === 0) osc.frequency[first ? 'setValueAtTime' : 'linearRampToValueAtTime'](f0 * p, t); else for (let i = 1; i < 6; i++) { const x = i / 5; osc.frequency.linearRampToValueAtTime(f0 * (pp + (p - pp) * x * x * (3 - 2 * x)), t + (pu + (u - pu) * x) * d); } pu = u; pp = p; }
    let peak = 1;
    for (const [u, v] of s.v) { const w = V[v]; peak = Math.min(peak, w[3] + 0.25); for (let i = 0; i < 3; i++) fm[i][first && u === 0 ? 'setValueAtTime' : 'linearRampToValueAtTime'](w[i] * tract, t + u * d); }
    const air0 = (s.b || 0.05); airG.gain.setValueAtTime(0, t); airG.gain.linearRampToValueAtTime(air0 * 1.5, t + a * 0.6); airG.gain.linearRampToValueAtTime(air0 * 0.6, t + a * 1.8); airG.gain.linearRampToValueAtTime(air0 * 0.9, t + d);
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g * peak, t + a); e.gain.linearRampToValueAtTime(g * 0.8 * peak, t + d - rel); e.gain.linearRampToValueAtTime(g * 0.2 * peak, t + d - rel * 0.35); e.gain.linearRampToValueAtTime(0, t + d + 0.012);
    t += d + 0.014; first = false;
  }
  const end = t + 0.02; if (!(k.end > end)) k.end = end; for (const n of [osc, air, vib, shake]) { n.start(t0); n.stop(end); }
  if (trem) { k._l.stop(end); k._l = null; }
  return end;
}
