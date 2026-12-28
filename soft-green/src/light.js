// The light of the day: seven painted moments, blended over the 27 holes.
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h, k = 1) => [lin(parseInt(h.slice(1, 3), 16) / 255) * k, lin(parseInt(h.slice(3, 5), 16) / 255) * k, lin(parseInt(h.slice(5, 7), 16) / 255) * k];
// az: where the sun stands on screen, degrees clockwise from straight up; el: height in degrees
const KEYS = [
  { t: 0, // pale misty dawn
    az: -62, el: 25, sun: hex('#ffe0d2', 2.35), sky: hex('#b7c4e2', 1.0), bounce: hex('#9fb8a8', 0.34), shade: hex('#7288ae'), shadow: 0.62,
    tip: hex('#93ba92'), root: hex('#36614e'), rough: hex('#73a588'), roughRoot: hex('#32604f'), dry: hex('#d8cba4'),
    fog: hex('#ffdcd0', 1.75), fogAmt: 0.5, trans: 0.9, cloud: 0.25, night: 0, lamp: 0.55, fly: 0, mote: 0.6, wind: 0.5, exposure: 1.0, bloom: 0.55, vig: 0.24, sat: 1.04, con: 1.0,
    lift: hex('#4a4a68', 0.2), gain: [1.03, 1.0, 0.97], water: hex('#7ba4bc'), waterSky: hex('#f4d9d6'),
    ui: { ink: '#33463a', paper: '#f1ecdc', accent: '#d98a63', theme: '#b9c2a4' } },
  { t: 0.15, // fresh morning
    az: -58, el: 36, sun: hex('#fff0cc', 2.75), sky: hex('#a4c8e4', 0.85), bounce: hex('#8fae55', 0.34), shade: hex('#4a7a92'), shadow: 0.66,
    tip: hex('#8db25f'), root: hex('#285a34'), rough: hex('#74a454'), roughRoot: hex('#28573a'), dry: hex('#d9c981'),
    fog: hex('#f2f4e4', 1.5), fogAmt: 0.12, trans: 0.9, cloud: 0.35, night: 0, lamp: 0.35, fly: 0, mote: 0.75, wind: 0.7, exposure: 1.0, bloom: 0.4, vig: 0.24, sat: 1.0, con: 1.03,
    lift: hex('#1f3a4a', 0.13), gain: [1.0, 1.0, 0.98], water: hex('#3f8f95'), waterSky: hex('#d3ecee'),
    ui: { ink: '#25452e', paper: '#f5f0dd', accent: '#e07a5a', theme: '#9db866' } },
  { t: 0.4, // noon, clouds drifting over
    az: -44, el: 47, sun: hex('#fff6e2', 3.0), sky: hex('#9cc4ea', 0.9), bounce: hex('#93ab58', 0.36), shade: hex('#2f5d80'), shadow: 0.66,
    tip: hex('#95ab55'), root: hex('#28502a'), rough: hex('#74a24f'), roughRoot: hex('#285636'), dry: hex('#e2cc82'),
    fog: hex('#eef5f2', 1.4), fogAmt: 0.05, trans: 0.75, cloud: 0.85, night: 0, lamp: 0.3, fly: 0, mote: 0.4, wind: 1.0, exposure: 0.95, bloom: 0.35, vig: 0.24, sat: 1.0, con: 1.04,
    lift: hex('#1d3850', 0.12), gain: [1.0, 1.0, 1.0], water: hex('#2f8797'), waterSky: hex('#cfe9f5'),
    ui: { ink: '#24432f', paper: '#f7f2df', accent: '#dc6f52', theme: '#9fb35f' } },
  { t: 0.6, // golden hour
    az: 52, el: 26, sun: hex('#ffd092', 3.05), sky: hex('#b3b4d8', 0.84), bounce: hex('#b8a868', 0.36), shade: hex('#5870a0'), shadow: 0.7,
    tip: hex('#a3b660'), root: hex('#3e5c30'), rough: hex('#87a354'), roughRoot: hex('#385733'), dry: hex('#f2bd62'),
    fog: hex('#ffe0a8', 1.6), fogAmt: 0.16, trans: 1.35, cloud: 0.3, night: 0, lamp: 0.6, fly: 0, mote: 1.0, wind: 0.7, exposure: 0.98, bloom: 0.6, vig: 0.26, sat: 1.0, con: 1.05,
    lift: hex('#3a2f55', 0.16), gain: [1.05, 1.0, 0.9], water: hex('#5f9aa4'), waterSky: hex('#ffdfae'),
    ui: { ink: '#4a3a22', paper: '#fbefd3', accent: '#cf6440', theme: '#c0a657' } },
  { t: 0.75, // rose dusk
    az: 62, el: 21, sun: hex('#ffdacb', 2.3), sky: hex('#a9b8e8', 1.05), bounce: hex('#9a90b8', 0.34), shade: hex('#6a74bc'), shadow: 0.66,
    tip: hex('#7cb893'), root: hex('#285a50'), rough: hex('#5fa283'), roughRoot: hex('#27584f'), dry: hex('#d9b9b0'),
    fog: hex('#d4bdea', 1.4), fogAmt: 0.3, trans: 1.2, cloud: 0.25, night: 0.12, lamp: 1.0, fly: 0.12, mote: 0.5, wind: 0.5, exposure: 1.02, bloom: 0.65, vig: 0.28, sat: 1.0, con: 1.03,
    lift: hex('#3c3460', 0.2), gain: [1.03, 0.98, 1.0], water: hex('#8a7a9e'), waterSky: hex('#fbbcc6'),
    ui: { ink: '#46324a', paper: '#f9e6da', accent: '#c65a5e', theme: '#b59a86' } },
  { t: 0.88, // violet blue hour
    az: 50, el: 27, sun: hex('#cbbcf6', 1.75), sky: hex('#7f8fcc', 0.95), bounce: hex('#6a6c9a', 0.3), shade: hex('#474a9c'), shadow: 0.6,
    tip: hex('#74b096'), root: hex('#22504c'), rough: hex('#5c9684'), roughRoot: hex('#235049'), dry: hex('#b9a5a8'),
    fog: hex('#a3a0da', 1.2), fogAmt: 0.2, trans: 0.8, cloud: 0.2, night: 0.6, lamp: 1.7, fly: 0.65, mote: 0.15, wind: 0.4, exposure: 1.1, bloom: 0.8, vig: 0.3, sat: 1.02, con: 1.04,
    lift: hex('#2c2c66', 0.26), gain: [0.98, 0.98, 1.05], water: hex('#465a86'), waterSky: hex('#b4aede'),
    ui: { ink: '#2b2a52', paper: '#e9e4f3', accent: '#e8a867', theme: '#6d74a0' } },
  { t: 1, // moonlit night
    az: -38, el: 38, sun: hex('#b4ceff', 1.4), sky: hex('#4f73b2', 0.9), bounce: hex('#31507a', 0.2), shade: hex('#1d2f68'), shadow: 0.68,
    tip: hex('#7fae8e'), root: hex('#163a3a'), rough: hex('#5f9486'), roughRoot: hex('#17403f'), dry: hex('#9aa6b4'),
    fog: hex('#4a68a8'), fogAmt: 0.16, trans: 0.7, cloud: 0.3, night: 1, lamp: 2.3, fly: 1, mote: 0, wind: 0.4, exposure: 1.16, bloom: 0.95, vig: 0.34, sat: 1.0, con: 1.06,
    lift: hex('#142250', 0.26), gain: [0.95, 1.0, 1.06], water: hex('#24486a'), waterSky: hex('#92b4e6'),
    ui: { ink: '#1a2744', paper: '#e4e8f0', accent: '#f0b265', theme: '#3a5670' } },
];
// tonight's dream: one more painted moment, outside the day. Peach moonlight, lavender air, mint fairway on a lilac bank.
const DREAM = { t: 0, az: -48, el: 31, sun: hex('#ffdcc8', 2.15), sky: hex('#a596ea', 1.05), bounce: hex('#b48ccc', 0.3), shade: hex('#5b49b0'), shadow: 0.64,
  tip: hex('#9fdcc2'), root: hex('#2b5a66'), rough: hex('#8f93dc'), roughRoot: hex('#34357f'), dry: hex('#f0b4d2'),
  fog: hex('#ffc6d6', 1.5), fogAmt: 0.3, trans: 1.25, cloud: 0.3, night: 0.3, lamp: 1.6, fly: 0, mote: 0, wind: 0.45, exposure: 1.08, bloom: 1.0, vig: 0.3, sat: 1.06, con: 1.03,
  lift: hex('#3a2a70', 0.26), gain: [1.03, 0.98, 1.05], water: hex('#4a3f8e'), waterSky: hex('#ffc9b8'),
  ui: { ink: '#3a2f5e', paper: '#f4eaf3', accent: '#e8936f', theme: '#8f83c6' } };
// the dream turns with the year: the same moonlit island, tinted by the month
const SEASONS = { winter: { n: 1, sun: hex('#e8e6ff', 1.9), tip: hex('#bfdde4'), rough: hex('#a3aee6'), dry: hex('#e9e6f6'), fog: hex('#e4e4ff', 1.35), sat: 1.02, exposure: 0.95, bloom: 0.55, waterSky: hex('#dfe2ff') },
  spring: { n: 2, tip: hex('#a6e2c0'), dry: hex('#ffb4d6'), fog: hex('#ffc2dc', 1.5) },
  summer: { n: 3, sun: hex('#ffd2a6', 2.2), tip: hex('#a9dcae'), fog: hex('#ffc49c', 1.5), fogAmt: 0.36, fly: 0.85, waterSky: hex('#ffcf9e') },
  autumn: { n: 4, sun: hex('#ffd4b0', 2.15), tip: hex('#b9d6a6'), rough: hex('#9c7cc8'), dry: hex('#f2a25e'), fog: hex('#ffbfa6', 1.5), fogAmt: 0.33 } };
const VEC = ['sun', 'sky', 'bounce', 'shade', 'tip', 'root', 'rough', 'roughRoot', 'dry', 'fog', 'lift', 'gain', 'water', 'waterSky'];
const NUM = ['el', 'shadow', 'fogAmt', 'trans', 'cloud', 'night', 'lamp', 'fly', 'mote', 'wind', 'exposure', 'bloom', 'vig', 'sat', 'con'];
const css = (a, b, f) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - f) + parseInt(b.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('');

/** Everything the scene needs to know about the light at t (0 dawn .. 1 night). Colours are linear rgb. */
export function lightAt(t, dream = false, season = null) {
  t = Math.min(1, Math.max(0, t));
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  let a = KEYS[i], b = KEYS[i + 1], f = (t - a.t) / (b.t - a.t); const o = { t, dream: dream ? 1 : 0 }; const se = dream && SEASONS[season]; o.season = se ? se.n : 0; if (dream) { a = b = se ? { ...DREAM, ...se } : DREAM; f = 0; }
  for (const k of VEC) o[k] = [0, 1, 2].map((c) => a[k][c] + (b[k][c] - a[k][c]) * f);
  for (const k of NUM) o[k] = a[k] + (b[k] - a[k]) * f;
  // the sun crosses overhead: blend the two directions so it never swings round behind the viewer
  const d = (k) => { const e = k.el * Math.PI / 180, z = k.az * Math.PI / 180; return [Math.sin(z) * Math.cos(e), Math.sin(e), Math.cos(z) * Math.cos(e)]; };
  const A = d(a), B = d(b), v = [0, 1, 2].map((c) => A[c] + (B[c] - A[c]) * f), h = Math.hypot(v[0], v[2]) || 1, e = o.el * Math.PI / 180;
  o.sunScreen = [v[0] / h * Math.cos(e), Math.sin(e), v[2] / h * Math.cos(e)];   // right, up, away from the viewer
  o.ui = {}; for (const k in a.ui) o.ui[k] = css(a.ui[k], b.ui[k], f);
  return o;
}
export function blendLight(o, a, b, f) { // no allocation: o must come from lightAt
  for (const k of VEC) for (let c = 0; c < 3; c++) o[k][c] = a[k][c] + (b[k][c] - a[k][c]) * f;
  for (const k of NUM) o[k] = a[k] + (b[k] - a[k]) * f; o.dream = (a.dream || 0) + ((b.dream || 0) - (a.dream || 0)) * f;
  let l = 0; for (let c = 0; c < 3; c++) { o.sunScreen[c] = a.sunScreen[c] + (b.sunScreen[c] - a.sunScreen[c]) * f; l += o.sunScreen[c] ** 2; }
  l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 3; c++) o.sunScreen[c] *= l;
  return o;
}
