// Pure JS sound material, made once while the page is idle. No AudioContext needed here.
// Every entry is { ch:[Float32Array, ...], sr }. Loops are seamless. Levels are normalised so mixer gains mean something.
export const SR = 44100;
const TAU = Math.PI * 2;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function fit(ch, rms, peak = 0.95) {
  let e = 0, m = 0, n = 0;
  for (const c of ch) {
    let dc = 0; for (let i = 0; i < c.length; i++) dc += c[i];
    dc /= c.length;
    for (let i = 0; i < c.length; i++) { const v = c[i] -= dc; e += v * v; const a = v < 0 ? -v : v; if (a > m) m = a; }
    n += c.length;
  }
  const g = Math.min(rms / Math.sqrt(e / n || 1), peak / (m || 1));
  for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= g;
  return ch;
}
// One-shots: normalise to peak and guarantee both ends sit at zero.
function shot(ch, peak = 0.9, fade = 200) {
  for (const c of ch) { let dc = 0; for (let i = 0; i < c.length; i++) dc += c[i]; dc /= c.length; for (let i = 0; i < c.length; i++) c[i] -= dc; }
  let m = 0;
  for (const c of ch) for (let i = 0; i < c.length; i++) m = Math.max(m, Math.abs(c[i]));
  const g = peak / (m || 1);
  for (const c of ch) {
    for (let i = 0; i < c.length; i++) c[i] *= g;
    for (let i = 0; i < fade; i++) c[c.length - 1 - i] *= i / fade;
    for (let i = 0; i < 12; i++) c[i] *= i / 12;
  }
  return ch;
}
// Render n+x samples with gen(), then fold the overhang into the head so the loop has no seam.
function loop(n, gen, x = 4096) {
  const raw = new Float32Array(n + x); gen(raw);
  const out = raw.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
  return out;
}
const pinkInto = r => a => {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = -8000; i < a.length; i++) {
    const w = r() * 2 - 1;
    b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
    b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
    if (i >= 0) a[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362;
    b6 = w * .115926;
  }
};
// A tiny resonant impact: a noise puff exciting a two-pole. Wraps, so it can live in a loop.
function tick(L, R, at, f, t60, amp, pan, puff, r) {
  const N = L.length, len = Math.min(N - 1, (t60 * SR) | 0), w = TAU * f / SR, q = Math.exp(-6.9 / (t60 * SR));
  const a1 = 2 * q * Math.cos(w), a2 = -q * q, m = Math.max(2, (puff * SR) | 0), nrm = amp * Math.sqrt(1 - q) * 3 / Math.sqrt(m / 40);
  const p = (pan + 1) * Math.PI / 4, gl = Math.cos(p) * nrm, gr = Math.sin(p) * nrm;
  let y1 = 0, y2 = 0, i = ((at % N) + N) % N | 0;
  for (let n = 0; n < len; n++) {
    const x = n < m ? (r() * 2 - 1) * (1 - n / m) : 0, y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y;
    L[i] += y * gl; if (R) R[i] += y * gr;
    if (++i === N) i = 0;
  }
}
// Soft-edged noise grain, for leaves, bristles and snow. tilt 0 = dark, 1 = airy.
function grain(L, R, at, dur, amp, pan, tilt, r) {
  const N = L.length, len = (dur * SR) | 0, p = (pan + 1) * Math.PI / 4, gl = Math.cos(p) * amp, gr = Math.sin(p) * amp, k = .12 + .7 * tilt;
  let lp = 0, lp2 = 0, i = at % N | 0;
  for (let n = 0; n < len; n++) {
    const w = r() * 2 - 1; lp += (w - lp) * k; lp2 += (lp - lp2) * k * .25;
    const s = Math.sin(Math.PI * n / len), v = (lp - lp2) * s * s;
    L[i] += v * gl; R[i] += v * gr; if (++i === N) i = 0;
  }
}
// Decaying sine partial with soft attack and optional rise, by phase accumulation.
function ping(L, R, at, f, a, t60, amp, pan, rise = 0) {
  const N = L.length, len = Math.min(N - at, ((a + t60) * SR) | 0), p = (pan + 1) * Math.PI / 4, gl = Math.cos(p), gr = Math.sin(p), A = Math.max(1, a * SR), d = Math.exp(-6.9 / (t60 * SR));
  let ph = 0, e = amp;
  if (!rise) { // cheap recursive oscillator for the thousands of plain partials
    const w = TAU * f / SR, cw = 2 * Math.cos(w); let s1 = -Math.sin(w), s2 = -Math.sin(2 * w);
    for (let n = 0; n < len; n++) { const s = cw * s1 - s2; s2 = s1; s1 = s; e *= d; const v = s * e * (n < A ? .5 - .5 * Math.cos(Math.PI * n / A) : 1); L[at + n] += v * gl; if (R) R[at + n] += v * gr; }
    return;
  }
  for (let n = 0; n < len; n++) {
    ph += TAU * f * (1 + rise * n / len) / SR; e *= d;
    const v = Math.sin(ph) * e * (n < A ? .5 - .5 * Math.cos(Math.PI * n / A) : 1);
    L[at + n] += v * gl; if (R) R[at + n] += v * gr;
  }
}
const stereo = n => [new Float32Array(n), new Float32Array(n)];

function engine(r, load) {
  const pulses = 64, base = 32, n = Math.round(pulses / base * SR), a = new Float32Array(n);
  for (let k = 0; k < pulses; k++) {
    const twin = k & 1, at = Math.round((k + (r() - .5) * .05 + (twin ? .07 : 0)) * SR / base), amp = (twin ? .78 : 1) * (.88 + r() * .24);
    const parts = load ? [[104, .03, .75], [236, .022, .9], [505, .014, .55], [980, .009, .42], [1650, .006, .26]] : [[92, .034, .8], [188, .024, .75], [395, .014, .42], [760, .008, .18]];
    for (const [f, t, g] of parts) {
      const len = (t * 2 * SR) | 0, w = TAU * f * (twin ? 1.06 : 1) / SR;
      for (let i = 0; i < len; i++) { const e = Math.exp(-4.6 * i / (t * SR)) * Math.min(1, i / 40); a[(at + i + n) % n] += Math.sin(w * i) * e * g * amp; }
    }
    tick(a, null, at, load ? 1400 : 700, .012, load ? .5 : .22, -1, .005, r);
  }
  const drive = load ? 1.5 : .8;
  for (let i = 0; i < n; i++) a[i] = Math.tanh(a[i] * drive);
  return fit([a], .16);
}
// Additive pad layer. Every rate is a whole number of cycles per loop, so it loops perfectly.
function* pad(r, partials, sec, sr) {
  const n = sec * sr, ch = stereo(n);
  for (const [f0, g] of partials) for (let v = 0; v < 2; v++) for (let c = 0; c < 2; c++) {
    const f = Math.round((f0 * (1 + (v ? .0016 : -.0012))) * sec + c * (v ? 1 : 0)) / sec, w = TAU * f / sr, m = TAU * (1 + (r() * 3 | 0)) / n, mp = r() * TAU;
    const cw = 2 * Math.cos(w); let p0 = r() * TAU, s1 = Math.sin(p0 - w), s2 = Math.sin(p0 - 2 * w); const o = ch[c], cm = 2 * Math.cos(m); let m1 = Math.sin(mp - m), m2 = Math.sin(mp - 2 * m);
    for (let i = 0; i < n; i++) { const s = cw * s1 - s2, l = cm * m1 - m2; s2 = s1; s1 = s; m2 = m1; m1 = l; o[i] += s * g * (.62 + .38 * l); }
    if (c) yield;
  }
  return fit(ch, .16);
}

// Yields after each item so the work can be spread over idle time.
export function* bake(r, B) {
  const put = (k, ch, sr = SR) => { B[k] = { ch, sr }; };
  put('pink', fit([loop(6 * SR, pinkInto(r)), loop(6 * SR, pinkInto(r))], .16)); yield;
  { const w = a => { for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; }; put('white', fit([loop(3 * SR, w), loop(3 * SR, w)], .2)); } yield;

  // Rain on asphalt, two densities.
  for (const [name, sec, rate] of [['patterLight', 5, 95], ['patterHeavy', 4, 720]]) {
    const ch = stereo(sec * SR), N = sec * SR;
    for (let k = 0; k < rate * sec; k++) { const z = r(); tick(ch[0], ch[1], r() * N, 1500 + 7600 * r() * r() + 1100 * z, .004 + .011 * r(), .12 + .88 * z ** 5, r() * 1.9 - .95, .0008 + .0025 * r(), r); if (k % 900 === 899) yield; }
    put(name, fit(ch, name === 'patterLight' ? .035 : .07)); yield;
  }
  { // Rain on the little car's tin roof and nearby awnings.
    const ch = stereo(5 * SR), N = 5 * SR;
    for (let k = 0; k < 5 * 34; k++) { const z = r(), at = r() * N, p = r() * 1.2 - .6, a = .15 + .85 * z ** 3, f = 380 + 640 * r(); tick(ch[0], ch[1], at, f, .035 + .04 * r(), a, p, .002, r); tick(ch[0], ch[1], at, f * 2.76, .02, a * .35, p, .001, r); }
    put('roof', fit(ch, .05));
  } yield;
  { // Drift: noise with an irregular silky flutter, so it tears a little without squealing.
    const n = 4 * SR, ch = [0, 1].map(() => loop(n, a => { let m = 0, m2 = 0, s = 0; for (let i = 0; i < a.length; i++) { m += (r() * 2 - 1 - m) * .012; m2 += (r() * 2 - 1 - m2) * .0016; const e = .42 + 3.4 * Math.abs(m) + 9 * Math.abs(m2); s += ((r() * 2 - 1) - s) * .75; a[i] = s * e; } }));
    put('silk', fit(ch, .16));
  } yield;
  { // Water thrown from tyres: rushing sheet, droplets, a little gurgle.
    const N = 4 * SR, ch = [0, 1].map(() => loop(N, a => { let m = 0, s = 0, h = 0; for (let i = 0; i < a.length; i++) { m += (r() * 2 - 1 - m) * .004; const w = r() * 2 - 1; s += (w - s) * .35; h += (s - h) * .03; a[i] = (s - h) * (.3 + 9 * Math.abs(m)) * .22; } }));
    for (let k = 0; k < 4 * 210; k++) tick(ch[0], ch[1], r() * N, 1100 + 3600 * r(), .008 + .012 * r(), .1 + .5 * r() ** 3, r() * 1.6 - .8, .0015, r);
    for (let k = 0; k < 4 * 26; k++) { const l = 1200; ping(ch[0], ch[1], (r() * (N - 4000)) | 0, 320 + 700 * r(), .003, .03 + .03 * r(), .16, r() * 1.4 - .7, .7); }
    put('spray', fit(ch, .13));
  } yield;
  { const N = 4 * SR, ch = stereo(N); // Leaves and petals.
    for (let k = 0; k < 4 * 150; k++) grain(ch[0], ch[1], r() * N, .008 + .034 * r(), .15 + .85 * r() ** 3, r() * 1.6 - .8, .55 + .45 * r(), r);
    put('rustle', fit(ch, .09)); } yield;
  { const N = 4 * SR, ch = stereo(N); // Packed snow under rubber: short dry creaks and crumbs.
    for (let k = 0; k < 4 * 170; k++) { const z = r(); tick(ch[0], ch[1], r() * N, 420 + 1500 * r(), .01 + .018 * r(), .1 + .9 * z ** 3, r() * 1.2 - .6, .004 + .006 * r(), r); }
    for (let k = 0; k < 4 * 60; k++) grain(ch[0], ch[1], r() * N, .02 + .04 * r(), .8, r() - .5, .3, r);
    put('crunch', fit(ch, .09)); } yield;
  put('engSoft', engine(r, false)); yield;
  put('engLoad', engine(r, true)); yield;
  put('padLow', yield* pad(r, [[73.4, 1], [110.1, .55], [146.8, .5], [220.2, .22]], 9, 11025), 11025); yield;
  put('padMid', yield* pad(r, [[220.2, .7], [293.6, .8], [330.3, .45], [440.4, .4], [587.2, .16]], 9, 11025), 11025); yield;
  put('padAir', yield* pad(r, [[660.6, .6], [880.8, .5], [1174.4, .35], [1321.2, .22], [1761.6, .14]], 7, 22050), 22050); yield;

  // Drips: rising bubbles in puddles, dull taps on concrete.
  for (let k = 0; k < 10; k++) {
    const a = new Float32Array(.24 * SR | 0), f = 760 + 1900 * r();
    if (k < 7) { ping(a, null, 60, f, .0012, .07 + .09 * r(), 1, -1, .25 + .5 * r()); ping(a, null, (.03 + .045 * r()) * SR | 0, f * (1.25 + .7 * r()), .001, .05 + .04 * r(), .28, -1, .5); tick(a, null, 20, 4200, .005, .35, -1, .001, r); }
    else { tick(a, null, 20, 900 + 900 * r(), .022, 1, -1, .002, r); tick(a, null, 20, 330 + 160 * r(), .04, .7, -1, .002, r); tick(a, null, 20, 4600, .006, .4, -1, .001, r); }
    put('drip' + k, shot([a], .8));
  } yield;
  // Glass blossoms: dozens of small inharmonic pings opening over about a second.
  for (let k = 0; k < 2; k++) {
    const N = 2.9 * SR | 0, ch = stereo(N);
    for (let j = 0; j < 40; j++) {
      const t = .02 + .95 * r() ** 1.5, f = 1350 * 2 ** (2.25 * r()), a = .004 + .035 * r(), d = Math.min(2.7 - t, (.5 + 1.5 * r()) * (1800 / (f + 700) + .35)), g = (.3 + .7 * r()) * (1500 / (f + 900)) ** .6, p = (r() * 2 - 1) * Math.min(1, .3 + t); if (j % 8 === 7) yield;
      ping(ch[0], ch[1], t * SR | 0, f, a, d, g, p); ping(ch[0], ch[1], t * SR | 0, f * 1.0035, a, d * .9, g * .6, -p);
      if (f * 2.32 < 11000) ping(ch[0], ch[1], t * SR | 0, f * 2.32, a * .5, d * .4, g * .3, p);
    }
    put('glass' + k, shot(ch, .8, 2000)); yield;
  }
  { const g = B.glass0.ch; put('glassRev', shot(g.map(c => c.slice(0, 1.7 * SR | 0).reverse()), .8, 150)); }
  for (let k = 0; k < 4; k++) { // Single tiny glass or ice ticks.
    const a = new Float32Array(.5 * SR | 0), f = 2500 + 2300 * r();
    ping(a, null, 10, f, .0015, .3, 1, -1); ping(a, null, 10, f * 2.32, .001, .13, .4, -1); ping(a, null, 10, f * 1.007, .002, .26, .5, -1);
    put('ting' + k, shot([a], .7, 900));
  }
  for (let k = 0; k < 4; k++) { // Small metal clicks.
    const a = new Float32Array(.07 * SR | 0), z = .85 + .3 * r();
    for (const [f, t, g] of [[1850, .016, 1], [3300, .011, .9], [5400, .007, .7], [820, .02, .5]]) tick(a, null, 12, f * z * (.95 + .1 * r()), t, g, -1, .0009, r);
    put('click' + k, shot([a]));
  }
  for (let k = 0; k < 2; k++) { // Heavier clacks: latches, mirrors, relays.
    const a = new Float32Array(.16 * SR | 0), z = .9 + .2 * r();
    for (const [f, t, g] of [[240, .07, 1.3], [640, .045, 1], [1320, .03, .9], [2500, .018, .7], [4300, .009, .5]]) tick(a, null, 12, f * z, t, g, -1, .0018, r);
    put('clack' + k, shot([a]));
  } yield;
  { // Purr: breathing in and out, a throaty flutter near 25 Hz.
    const sr = 22050, N = 3 * sr, a = new Float32Array(N); let t = .03, lp = 0;
    while (t < 2.92) {
      const inh = t < 1.3, u = inh ? t / 1.3 : (t - 1.42) / 1.5, br = u < 0 ? 0 : Math.sin(Math.PI * Math.min(1, u)) ** .6 * (inh ? .62 : 1), f = inh ? 27.5 : 24, at = t * sr | 0;
      if (br > .02) for (const [w, d, g] of [[inh ? 142 : 126, .02, .75], [310, .016, 1], [560, .011, .75], [1050, .007, .4]]) for (let i = 0, l = d * 1.6 * sr | 0, ph = r() * .5; i < l && at + i < N; i++) a[at + i] += Math.sin(TAU * w * i / sr + ph) * Math.exp(-4.6 * i / (d * sr)) * Math.min(1, i / 20) * g * br * (.8 + .4 * r());
      t += (1 + (r() - .5) * .08) / f;
    }
    for (let i = 0; i < N; i++) { const u = i / N, b = Math.abs(Math.sin(Math.PI * Math.min(1, u / .45))) * .5 + Math.abs(Math.sin(Math.PI * Math.max(0, (u - .47) / .53))) ; lp += ((r() * 2 - 1) - lp) * .22; a[i] += lp * b * .22; }
    put('purr', shot([a], .85, 400), sr);
  } yield;
  { const N = 2.7 * SR | 0, ch = stereo(N); // Two crickets who are not quite in time.
    for (const [f, p, t0, per, g] of [[4350, -.55, .03, .56, 1], [4780, .6, .2, .67, .55]]) for (let t = t0; t < 2.45; t += per * (.95 + .1 * r())) for (let j = 0; j < 4; j++) {
      const at = (t + j * .026) * SR | 0, len = .019 * SR | 0, q = (p + 1) * Math.PI / 4, amp = g * (j ? 1 : .6);
      for (let i = 0; i < len && at + i < N; i++) { const v = Math.sin(TAU * f * (1 - .012 * i / len) * i / SR) * Math.sin(Math.PI * i / len) ** 1.5 * amp; ch[0][at + i] += v * Math.cos(q); ch[1][at + i] += v * Math.sin(q); }
    }
    put('crickets', shot(ch, .8, 400)); }
}

// Wet lot at night: a few wall slaps, then a dark diffuse tail. Must match the context's own rate.
export function impulse(r, sr, sec = 1.9) {
  const n = sec * sr | 0, ch = stereo(n), pre = .011 * sr | 0;
  for (let c = 0; c < 2; c++) {
    const o = ch[c]; let lp = 0, hp = 0;
    for (let i = pre; i < n; i++) { const t = i / sr, k = .08 + .6 * Math.exp(-t * 3.2); lp += ((r() * 2 - 1) - lp) * k; hp += (lp - hp) * .02; o[i] = (lp - hp) * Math.exp(-t * 3.7) * Math.min(1, (i - pre) / (.03 * sr)) * (1 - i / n); }
    for (const t of [.019, .031, .047, .068, .094]) { const at = (t * (c ? 1.07 : .96)) * sr | 0; for (let i = 0; i < 60; i++) o[at + i] += (r() * 2 - 1) * (1 - i / 60) * .5 * (1 - t * 6); }
  }
  return ch;
}
