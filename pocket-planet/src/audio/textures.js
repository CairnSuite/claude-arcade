// Close-miked material textures, computed once in plain JS and then played as cheap buffers.
// Everything wraps round its own end, so every texture loops without a seam.
export const TAU = Math.PI * 2;
const SR = 32000;
export const lerp = (a, b, x) => a + (b - a) * x;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const logr = (rnd, a, b) => a * Math.pow(b / a, rnd());

/** One bubble: a decaying sine whose pitch rises as it nears the surface. */
function bubble(b, at, f, amp, dec, rise) {
  const n = b.length, s = Math.floor(at * n), len = Math.min(n, (dec * 7 * SR) | 0), atk = Math.min(len >> 2, 60), k = Math.exp(-1 / (dec * SR));
  const top = dec * 1.4 * SR; let e = amp, ph = 0;
  for (let i = 0; i < len; i++) {
    ph += TAU * f * (1 + rise * Math.min(i, top) / SR) / SR;
    b[(s + i) % n] += e * Math.sin(ph) * (i < atk ? 0.5 - 0.5 * Math.cos(Math.PI * i / atk) : 1); e *= k;
  }
}
/** One tick: a tiny noise burst ringing a damped resonator (grit, fibre, bark, ice). */
function tick(b, at, f, amp, dec, rnd, burst = 0.0012) {
  const n = b.length, s = Math.floor(at * n), nb = Math.max(4, (burst * SR) | 0), len = Math.min(n, nb + ((dec * 7 * SR) | 0));
  const r = Math.exp(-1 / (dec * SR)), c = 2 * r * Math.cos(TAU * f / SR), r2 = r * r, g = amp * (1 - r) * 3;
  let y1 = 0, y2 = 0;
  for (let i = 0; i < len; i++) {
    const x = i < nb ? (rnd() * 2 - 1) * (0.5 - 0.5 * Math.cos(TAU * (i + 0.5) / nb)) : 0;
    const y = x * g + c * y1 - r2 * y2; y2 = y1; y1 = y; b[(s + i) % n] += y;
  }
}
/** Seamless noise: colour 0 white, 1 pink, 2 brown. */
function noise(n, rnd, colour) {
  const x = 3200, src = new Float32Array(n + x), out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = -4000; i < n + x; i++) {
    const w = rnd() * 2 - 1; let v = w;
    if (colour === 1) { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; v = b0 + b1 + b2 + w * 0.1848; }
    else if (colour === 2) { br = br * 0.992 + w * 0.1; v = br; }
    if (i >= 0) src[i] = v;
  }
  for (let i = 0; i < n; i++) { if (i < x) { const a = i / x * Math.PI / 2; out[i] = src[i] * Math.sin(a) + src[n + i] * Math.cos(a); } else out[i] = src[i]; }
  return out;
}
/** Slow random curve 0..1 that wraps, `rate` bends per second. */
function wander(n, rate, rnd) {
  const m = Math.max(3, Math.round(n / SR * rate)), p = Array.from({ length: m }, rnd);
  return (i) => { const u = i / n * m, k = Math.floor(u), f = u - k, s = f * f * (3 - 2 * f); return p[k % m] * (1 - s) + p[(k + 1) % m] * s; };
}
/** Two passes so the filter state wraps with the loop. */
function filt(b, lp, hp) {
  const a = lp ? 1 - Math.exp(-TAU * lp / SR) : 1, h = hp ? 1 - Math.exp(-TAU * hp / SR) : 0; let l = 0, l2 = 0, z = 0;
  const n = b.length, out = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) { l += (b[i] - l) * a; l2 += (l - l2) * a; z += (l2 - z) * h; out[i] = l2 - z; }
  return out;
}

const make = {
  pink: (r) => noise(4 * SR, r, 1),
  brown: (r) => noise(4 * SR, r, 2),
  // wet clay and slime: crowded low bubbles inside a smacking film
  goo(r) {
    const n = 2.4 * SR, w = wander(n, 26, r), p = filt(noise(n, r, 1), 1500, 180), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { const e = w(i); b[i] = p[i] * e * e * e * 0.55; }
    for (let i = 0; i < 230; i++) bubble(b, r(), logr(r, 170, 1150), 0.25 + 0.75 * r() * r(), 0.007 + 0.02 * r(), 5 + 16 * r());
    return b;
  },
  fizz(r) {
    const n = 2 * SR, b = filt(noise(n, r, 1), 4200, 900); for (let i = 0; i < n; i++) b[i] *= 0.16;
    for (let i = 0; i < 1100; i++) bubble(b, r(), logr(r, 1000, 3900), 0.5 * r() * r(), 0.0016 + 0.004 * r(), 6);
    return b;
  },
  crackle(r) {
    const n = 2.6 * SR, b = new Float32Array(n);
    for (let c = 0; c < 54; c++) { const at = r(), m = 1 + (r() * 5 | 0); for (let i = 0; i < m; i++) tick(b, (at + r() * 0.02) % 1, logr(r, 480, 2500), Math.pow(r(), 2.2), 0.0015 + 0.005 * r(), r); }
    return b;
  },
  crumbs(r) {
    const n = 1.6 * SR, b = new Float32Array(n);
    for (let i = 0; i < 300; i++) tick(b, r(), logr(r, 420, 1700), 0.3 + 0.7 * Math.pow(r(), 2), 0.002 + 0.005 * r(), r, 0.002);
    return b;
  },
  leaf(r) {
    const n = 2.5 * SR, b = new Float32Array(n), w = wander(n, 9, r);
    for (let i = 0; i < 2100; i++) { const at = r(); tick(b, at, logr(r, 1300, 4600), (0.15 + 0.85 * w(at * n)) * (0.2 + r() * r()), 0.0006 + 0.0016 * r(), r); }
    return filt(b, 6500, 300);
  },
  fiber(r) {
    const n = 2.4 * SR, p = filt(noise(n, r, 1), 3000, 420), w = wander(n, 70, r), w2 = wander(n, 7, r), b = new Float32Array(n);
    for (let i = 0; i < n; i++) { const e = w(i); b[i] = p[i] * (0.25 + e * e) * (0.5 + 0.5 * w2(i)); }
    for (let i = 0; i < 300; i++) tick(b, r(), logr(r, 700, 2400), 0.8 * r() * r(), 0.001 + 0.002 * r(), r);
    return b;
  },
  // yarn under load: it sticks, slips, sticks, slips
  creak(r) {
    const n = 2.4 * SR, b = noise(n, r, 1), w = wander(n, 60, r), w1 = wander(n, 3, r), w2 = wander(n, 11, r); const f = filt(b, 2600, 500);
    for (let i = 0; i < n; i++) { const e = w(i); f[i] *= 0.10 * e * e; }
    let t = 0; while (t < 2.38) {
      const at = t / 2.4, i = at * n, a = 0.25 + 0.75 * w2(i) * w2(i);
      tick(f, at, 430 * (1 + 0.1 * w1(i)), a, 0.006, r, 0.003); tick(f, at, 830 * (1 + 0.12 * w1(i)), a * 0.55, 0.004, r, 0.002); tick(f, at, 1500, a * 0.22, 0.002, r);
      t += (0.0125 + 0.011 * w1(i)) * (0.85 + 0.3 * r());
    }
    return f;
  },
  // a thread drawn through cloth, stitch by stitch
  zip(r) {
    const n = 0.8 * SR, p = filt(noise(n, r, 1), 3400, 700), b = new Float32Array(n); let t = 0.004, k = 0;
    while (t < 0.78) { tick(b, t / 0.8, 1250 + 260 * (k % 2) + 200 * r(), 0.7 + 0.3 * r(), 0.0032, r, 0.0035); tick(b, t / 0.8 + 0.003, 2500 + 300 * r(), 0.25, 0.0016, r, 0.002); t += 0.0135 * (0.93 + 0.14 * r()); k++; }
    for (let i = 0; i < n; i++) b[i] += p[i] * 0.05;
    return b;
  },
  rain(r) {
    const n = 3 * SR, b = filt(noise(n, r, 1), 3600, 700); for (let i = 0; i < n; i++) b[i] *= 0.05;
    for (let i = 0; i < 900; i++) tick(b, r(), logr(r, 900, 3400), 0.1 + Math.pow(r(), 4), 0.0008 + 0.002 * r(), r, 0.002);
    for (let i = 0; i < 38; i++) bubble(b, r(), logr(r, 620, 1700), 0.1 * r(), 0.006 + 0.01 * r(), 9);
    return b;
  },
  // felt wings beating, loosely and a little unevenly
  flutter(r) {
    const n = 2.4 * SR, p = filt(noise(n, r, 1), 1900, 260), b = new Float32Array(n), w = wander(n, 5, r); let t = 0;
    while (t < 2.36) { const L = 0.026 + 0.008 * r(), s = (t * SR) | 0, m = (L * SR) | 0, a = 0.35 + 0.65 * w(s); for (let i = 0; i < m; i++) { const e = Math.sin(Math.PI * i / m); b[(s + i) % n] += p[(s + i) % n] * a * e * e; } t += 0.041 + 0.012 * r(); }
    return b;
  },
  // tiny teeth in wool: little runs of soft crunches with pauses to chew
  nibble(r) {
    const n = 2.6 * SR, b = new Float32Array(n);
    for (let t = 0.02; t < 2.3; t += 0.3 + 0.16 * r()) for (let j = 0, m = 3 + (r() * 3 | 0); j < m && t < 2.4; j++) { for (let i = 0; i < 7; i++) tick(b, (t + 0.02 * r()) / 2.6, logr(r, 620, 2100), 0.4 + 0.6 * r(), 0.0025 + 0.003 * r(), r, 0.002); t += 0.085 + 0.02 * r(); }
    return b;
  },
  cricket(r) {
    const n = 5 * SR, b = new Float32Array(n);
    for (const [f, a, off, gap] of [[2950, 1, 0, 0.83], [3280, 0.5, 0.37, 1.25]]) for (let t = off; t < 4.8; t += gap) {
      const m = 3 + (r() * 2 | 0), aa = a * (0.7 + 0.3 * r());
      for (let j = 0; j < m; j++) { const s = ((t + j * 0.034) * SR) | 0, L = 0.024 * SR | 0; for (let i = 0; i < L; i++) { const e = Math.sin(Math.PI * i / L); b[(s + i) % n] += aa * e * e * Math.sin(TAU * f * i / SR) * (0.8 + 0.2 * r()); } }
    }
    return b;
  },
};
/** In the order they are likely to be needed. */
export const TEXTURES = ['fiber', 'pink', 'goo', 'creak', 'crumbs', 'crackle', 'fizz', 'leaf', 'zip', 'brown', 'flutter', 'nibble', 'rain', 'cricket'];
const RMS = { crackle: 0.09, crumbs: 0.11, rain: 0.1, cricket: 0.1 };
/** Raw samples of one texture, evened out so no single grain jumps from the crowd. */
export function textureData(name, rnd) {
  const d = make[name](rnd), n = d.length; let m = 0, s = 0, pk = 0;
  for (let i = 0; i < n; i++) m += d[i]; m /= n; for (let i = 0; i < n; i++) { d[i] -= m; s += d[i] * d[i]; }
  const k = 1 / (4.5 * Math.sqrt(s / n)); s = 0; for (let i = 0; i < n; i++) { const v = d[i] / (1 + Math.abs(d[i]) * k); d[i] = v; s += v * v; if (v > pk) pk = v; else if (-v > pk) pk = -v; }
  const g = Math.min((RMS[name] || 0.16) / Math.sqrt(s / n), 1.2 / pk); for (let i = 0; i < n; i++) d[i] *= g; return d;
}
export function toBuffer(ctx, chans, sr = SR) { const b = ctx.createBuffer(chans.length, chans[0].length, sr); chans.forEach((d, i) => b.getChannelData(i).set(d)); return b; }
export const buildTexture = (ctx, name, rnd) => toBuffer(ctx, [textureData(name, rnd)]);
/** A small room full of soft things: a few early taps, then a short dark tail. */
export function roomData(sr, rnd) {
  const n = (0.85 * sr) | 0, out = [];
  for (let c = 0; c < 2; c++) {
    const d = out[c] = new Float32Array(n); let l = 0, z = 0, k = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; if (!(i & 63)) k = 1 - Math.exp(-TAU * (400 + 4200 * Math.exp(-t * 9)) / sr);
      l += ((rnd() * 2 - 1) - l) * k; z += (l - z) * 0.02;
      d[i] = (l - z) * Math.exp(-t * 7.5) * Math.min(1, t / 0.012) * (1 - i / n);
    }
    for (let j = 0; j < 7; j++) { const at = ((0.004 + 0.034 * rnd()) * sr) | 0, a = 0.5 * (1 - j * 0.1) * (rnd() < 0.5 ? -1 : 1); for (let i = 0; i < 24; i++) d[at + i] += a * Math.sin(Math.PI * i / 24) * 0.3; }
  }
  return out;
}
