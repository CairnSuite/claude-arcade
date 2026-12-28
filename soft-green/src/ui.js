// The interface: felt, linen, buttons and thread, laid over the lawn. Styles live in ui.css, the lettering in type.js.
import { lettering, glyphPath, wrap } from './type.js';
import { blobSDF, smin, noise2, clamp, mix, smooth } from './world.js';
import { HOLES } from './levels.js';
import { Save, outfitCost, capNights, nextCap, unlockedHoles } from './save.js';
import { inApp, exitApp } from './native.js';
import { OUTFITS } from './nod.js';

const COUNT = 27, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
const still = matchMedia('(prefers-reduced-motion: reduce)'), html = document.documentElement, has = (c) => html.classList.contains(c);
const calm = { get matches() { return still.matches || has('calm'); } };             // the phone's own setting, or the comfort sheet's
const larger = (s) => (has('big') ? s * (s < 16 ? 1.24 : 1.1) : s);
const T = (text, o = {}) => lettering(text, o.fix ? o : { ...o, size: larger(o.size ?? 24) });   // fix: this one already fills its place
const SPRING = CSS.supports('transition-timing-function', 'linear(0, 1)')
  ? 'linear(0, .042 4%, .152 8%, .488 17%, .79 26%, .984 35%, 1.066 43%, 1.082 50%, 1.05 62%, 1.012 74%, .996 86%, 1)' : 'cubic-bezier(.3, 1.35, .5, 1)';
const SETTLE = 'cubic-bezier(.22, .8, .3, 1)';
export const PETALS = ['#df7d63', '#e0ad45', '#9b8cc9'];                          // home, par, puffs
const THINGS = ['home', 'par', 'puffs'];

// ---------- little helpers ----------
const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
const el = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const k in at) { if (k === 'class') e.className = at[k]; else if (k.startsWith('on')) e[k] = at[k]; else if (at[k] != null) e.setAttribute(k, at[k]); } e.append(...kids.filter((k) => k != null)); return e; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const blend = (a, b, t) => hex(rgb(a).map((v, i) => mix(v, rgb(b)[i], t)));
const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const dice = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dprNow = () => Math.min(2, window.devicePixelRatio || 1);
const say = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
let uid = 0;

function animate(e, frames, { ms = 520, delay = 0, ease = SPRING, keep = false } = {}) {
  if (calm.matches) { frames = [{ opacity: frames[0].opacity ?? 1 }, { opacity: frames.at(-1).opacity ?? 1 }]; ms = Math.min(ms, 160); ease = 'linear'; }
  return e.animate(frames, { duration: ms, delay, easing: ease, fill: keep ? 'both' : 'backwards' });
}
const REST = { opacity: 1, transform: 'none' };
const enter = (e, from, opt) => animate(e, [{ opacity: 0, transform: from }, { opacity: 1, offset: 0.35 }, REST], opt);
function leave(e, to, ms = 260) { if (!e) return; e.inert = true; e.style.pointerEvents = 'none'; const a = animate(e, [REST, { opacity: 0, transform: to }], { ms, ease: 'cubic-bezier(.5, 0, .8, .5)', keep: true }); a.finished.then(() => e.remove(), () => e.remove()); }

// ---------- cloth ----------
const TEX = {};                                                                     // the two weaves, kept for painting on canvas too
function feltTexture() {                                                            // short wool fibres, works over any colour
  const c = el('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), R = dice(7); g.lineCap = 'round';
  for (let i = 0; i < 3400; i++) {
    const x = R() * 256, y = R() * 256, a = R() * 6.3, l = 5 + R() * 11, b = a + (R() - 0.5) * 1.6; g.lineWidth = 0.7 + R() * 0.9; g.strokeStyle = R() < 0.55 ? `rgba(20,16,30,${0.025 + R() * 0.05})` : `rgba(255,250,235,${0.05 + R() * 0.09})`;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { if (x + ox < -20 || x + ox > 276 || y + oy < -20 || y + oy > 276) continue; g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(b) * l, y + oy + Math.sin(b) * l); g.stroke(); }
  }
  TEX.felt = c; return c.toDataURL();
}
function weaveTexture() {                                                           // plain-woven linen with slubs
  const n = 192, c = el('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), R = dice(21), warp = Array.from({ length: n / 3 }, R), weft = Array.from({ length: n / 3 }, R);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (x / 3) | 0, j = (y / 3) | 0, over = (i + j) & 1, k = over ? warp[i] : weft[j], u = over ? x % 3 : y % 3, v = (u === 1 ? 0.55 : -0.35) + (k - 0.5) * 1.1 + (R() - 0.5) * 0.5, p = (y * n + x) * 4, s = v > 0 ? 255 : 30;
    im.data[p] = s; im.data[p + 1] = v > 0 ? 250 : 24; im.data[p + 2] = v > 0 ? 238 : 40; im.data[p + 3] = Math.min(60, Math.abs(v) * 34);
  }
  g.putImageData(im, 0, 0); TEX.weave = c; return c.toDataURL();
}
function rim(w, h, r) {                                                             // walk round a rounded rectangle, clockwise from the top left straight
  r = Math.min(r, w / 2, h / 2); const a = w - 2 * r, b = h - 2 * r, q = r * Math.PI / 2, len = 2 * (a + b) + 4 * q;
  const corner = (cx, cy, s, st) => { const t = st + s / r; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.cos(t), Math.sin(t)]; };
  return { len, at(s) {
    s = ((s % len) + len) % len; if (s < a) return [r + s, 0, 0, -1]; s -= a; if (s < q) return corner(w - r, r, s, -Math.PI / 2); s -= q;
    if (s < b) return [w, r + s, 1, 0]; s -= b; if (s < q) return corner(w - r, h - r, s, 0); s -= q;
    if (s < a) return [w - r - s, h, 0, 1]; s -= a; if (s < q) return corner(r, h - r, s, Math.PI / 2); s -= q;
    if (s < b) return [0, h - r - s, -1, 0]; return corner(r, r, s - b, Math.PI);
  } };
}
const n1 = (v) => +v.toFixed(1);
function cutShape(w, h, r, R, pinked) {                                             // scissors: a slightly wandering edge, or pinking shears
  const p = rim(w, h, r), pts = [];
  if (pinked) { const n = Math.round(p.len / 5.4) * 2; for (let i = 0; i < n; i++) { const [x, y, nx, ny] = p.at(i / n * p.len), d = i & 1 ? 0.4 : -2.3; pts.push(`${n1(x + nx * d)} ${n1(y + ny * d)}`); } return 'M' + pts.join('L') + 'Z'; }
  const n = Math.max(12, Math.round(p.len / 15)); for (let i = 0; i < n; i++) { const [x, y, nx, ny] = p.at((i + R() * 0.4) / n * p.len), d = (R() - 0.5) * 1.7; pts.push([x + nx * d, y + ny * d]); }
  let d = ''; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; d += i ? `Q${n1(a[0])} ${n1(a[1])} ${n1(m[0])} ${n1(m[1])}` : `M${n1(m[0])} ${n1(m[1])}`; } const a = pts[0], b = pts[1];
  return d + `Q${n1(a[0])} ${n1(a[1])} ${n1((a[0] + b[0]) / 2)} ${n1((a[1] + b[1]) / 2)}Z`;
}
function stitches(w, h, r, inset, R, step = 11.5, fill = 0.56) {                     // running stitch, hand spaced
  const p = rim(w - inset * 2, h - inset * 2, Math.max(2, r - inset)), n = Math.max(4, Math.round(p.len / step)), s = p.len / n; let d = '';
  for (let i = 0; i < n; i++) { const a = p.at(i * s + (R() - 0.5)), b = p.at(i * s + s * fill + (R() - 0.5)), j = (R() - 0.5) * 0.9, k = (R() - 0.5) * 0.9; d += `M${n1(a[0] + inset + a[2] * j)} ${n1(a[1] + inset + a[3] * j)}L${n1(b[0] + inset + b[2] * k)} ${n1(b[1] + inset + b[3] * k)}`; }
  return d;
}
const watcher = new ResizeObserver((list) => { for (const e of list) e.target._felt?.(); });
/** Puts a cut piece of cloth behind an element. edge: 'cut' | 'pinked'. The piece re-cuts itself when the element changes size. */
function cloth(host, { r = 20, inset = 7, edge = 'cut', seed = ++uid * 97, stitch = true, tone = 'paper', tex = 'felt', gold = false } = {}) {
  const back = svg('svg', { class: 'cloth ' + tone, 'aria-hidden': 'true' }), side = svg('path', { class: 'cloth-side' }), face = svg('path', { class: 'cloth-face' }), grain = svg('path', { fill: `url(#sg-${tex})` }), dip = svg('path', { class: 'dip' }), sew = svg('path', { class: 'sew' });
  back.append(side, face, grain); if (stitch) back.append(dip, sew); host.prepend(back);
  let track, gilt; if (gold) { const id = 'sg-gilt-' + ++uid; track = svg('path', { class: 'gilt-track', pathLength: 100 }); gilt = svg('path', { class: 'sew gilt', mask: `url(#${id})` }); back.append(svg('mask', { id, maskUnits: 'userSpaceOnUse', x: -20, y: -20, width: 2000, height: 2000 }, track), gilt); } host.classList.add('has-cloth');
  let lw = 0, lh = 0; host._felt = () => {
    const w = host.offsetWidth, h = host.offsetHeight; if (!w || (w === lw && h === lh)) return; lw = w; lh = h;
    const R = dice(seed), d = cutShape(w, h, r, R, edge === 'pinked'); for (const p of [side, face, grain]) p.setAttribute('d', d);
    if (stitch) { const s = stitches(w, h, r, inset, R); dip.setAttribute('d', s); sew.setAttribute('d', s); if (gold) { gilt.setAttribute('d', s); const p = rim(w - inset * 2, h - inset * 2, Math.max(2, r - inset)); let t = ''; for (let i = 0; i <= 80; i++) { const q = p.at(i / 80 * p.len); t += `${i ? 'L' : 'M'}${n1(q[0] + inset)} ${n1(q[1] + inset)}`; } track.setAttribute('d', t); } }
  };
  watcher.observe(host); return host;
}

// ---------- buttons: every icon is the thread that holds the button on ----------
const ICONS = {                                                                     // [thread, holes]
  play: ['M40 30 L40 70 L73 50 Z', [[40, 30], [40, 70], [73, 50]]],
  pause: ['M40 35 L40 65 M60 35 L60 65', [[40, 35], [40, 65], [60, 35], [60, 65]]],
  close: ['M38 38 L62 62 M62 38 L38 62', [[38, 38], [62, 62], [62, 38], [38, 62]]],
  next: ['M28 50 L70 50 M54 34 L71 50 L54 66', [[28, 50], [54, 34], [71, 50], [54, 66]]],
  again: ['M65.5 37 C58 28.5 43 27.5 34.5 37 C25.5 47 28.5 63 41 69 C53.5 74.5 68.5 67 71 53.5 M67.5 25.5 L66 38 L53.5 37.5', [[67.5, 25.5], [53.5, 37.5], [71, 53.5]]],
  quilt: ['M30 30 L70 30 L70 70 L30 70 Z M50 30 L50 70 M30 50 L70 50', [[30, 30], [50, 30], [70, 30], [30, 50], [50, 50], [70, 50], [30, 70], [50, 70], [70, 70]]],
  pyjamas: ['M41 31 L28.5 37 L24 51 L33.5 54 L33.5 70 L66.5 70 L66.5 54 L76 51 L71.5 37 L59 31 C57 40 43 40 41 31 Z', [[50, 48], [50, 59]]],
  sound: ['M29 42 L38 42 L51 31 L51 69 L38 58 L29 58 Z M60 42 C63.5 46.5 63.5 53.5 60 58 M68 34.5 C75.5 43.5 75.5 56.5 68 65.5', [[60, 42], [60, 58], [68, 34.5], [68, 65.5]]],
  mute: ['M29 42 L38 42 L51 31 L51 69 L38 58 L29 58 Z M61 43 L74 57 M74 43 L61 57', [[61, 43], [74, 57], [74, 43], [61, 57]]],
  house: ['M27 51 L50 29 L73 51 M34 46 L34 70 L66 70 L66 46 M45 70 L45 57 L55 57 L55 70', [[27, 51], [50, 29], [73, 51]]],
  door: ['M24 70 L33 70 L33 28 L66 28 L66 70 L76 70 M33 28 L53 36 L53 78 L33 70', [[33, 28], [66, 28], [24, 70], [76, 70], [46, 57]]],
  picture: ['M27 32 L73 32 L73 68 L27 68 Z M32 63 L44 48 L53 58 L59 52 L68 63', [[27, 32], [73, 32], [73, 68], [27, 68], [60, 42]]],
  ask: ['M37 40 C37 25 63 25 63 40 C63 49 50 48 50 59 M50 70 L50 71', [[37, 40], [50, 59]]],
  sliders: ['M27 38 L49 38 M65 38 L73 38 M65 38 A8 8 0 1 0 49 38 A8 8 0 1 0 65 38 M27 62 L35 62 M51 62 L73 62 M51 62 A8 8 0 1 0 35 62 A8 8 0 1 0 51 62', [[27, 38], [73, 38], [27, 62], [73, 62]]],
  book: ['M50 37 C44 30 35 29 27 32 L27 67 C35 64 44 65 50 71 C56 65 65 64 73 67 L73 32 C65 29 56 30 50 37 Z M50 37 L50 71', [[50, 37], [27, 32], [73, 32], [50, 71]]],
  prev: ['M58 32 L40 50 L58 68', [[58, 32], [40, 50], [58, 68]]],
  after: ['M42 32 L60 50 L42 68', [[42, 32], [60, 50], [42, 68]]],
  moon: ['M57 27 C42 27 29 38 29 52 C29 65 40 74 53 74 C63 74 71 68 74 60 C60 64 48 55 48 43 C48 36 52 30 57 27 Z', [[57, 27], [74, 60]]],
};
function thread(name, cls = '') {
  const [d, holes] = ICONS[name], g = svg('g', { class: 'icon ' + cls });
  for (const [x, y] of holes) g.append(svg('circle', { class: 'hole', cx: x, cy: y, r: 5 }));
  g.append(svg('path', { class: 'icon-dip', d }), svg('path', { class: 'icon-thread', d, pathLength: 100 }), svg('path', { class: 'icon-ply', d }));
  return g;
}
const icon = (name, size = 26) => svg('svg', { class: 'glyph', width: size, height: size, viewBox: '20 20 60 60', 'aria-hidden': 'true' }, thread(name, 'bare'));
function button(name, label, onclick, { size = 46, tone = 'paper' } = {}) {
  const s = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
    svg('ellipse', { class: 'btn-side', cx: 50, cy: 54, rx: 46, ry: 45.4 }),
    svg('g', { class: 'btn-top' }, svg('circle', { class: 'btn-face', cx: 50, cy: 50, r: 46 }), svg('circle', { class: 'btn-dish', cx: 50, cy: 50, r: 35.5 }), svg('circle', { class: 'btn-groove', cx: 50, cy: 50, r: 35.5 }), svg('circle', { cx: 50, cy: 50, r: 46, fill: 'url(#sg-felt-big)' }), thread(name)));
  const b = el('button', { class: 'btn ' + tone, type: 'button', 'aria-label': label, onclick }, s); b.style.setProperty('--s', size + 'px'); return b;
}
function strip(label, onclick, { icon: ic, tone = 'paper', size = 18, side = 'right', r = 24, aria, weight = 560, stitch = true } = {}) {   // a wide felt button with lettering
  const t = T(label, { size, weight, label: '', fix: true }), kids = ic ? (side === 'left' ? [icon(ic, size * 1.5), t] : [t, icon(ic, size * 1.5)]) : [t];
  return cloth(el('button', { class: 'strip ' + tone + ' ' + side, type: 'button', 'aria-label': aria || label, onclick }, ...kids), { r, inset: 6.5, tone, stitch });
}
const tag = (kid, opt = {}) => cloth(el('span', { class: 'tag' }, kid), { r: 5, edge: 'pinked', stitch: false, tone: 'linen', tex: 'weave', ...opt });

// ---------- the flower: one petal each for home, par and puffs ----------
const PETAL = 'M0 -4 C-15 -13 -20 -34 -9.5 -45 C-6 -48.8 -2.8 -46.8 0 -43.6 C2.8 -46.8 6 -48.8 9.5 -45 C20 -34 15 -13 0 -4 Z';
function flower(size, got, { shut = false, bare = true } = {}) {
  const s = svg('svg', { class: 'flower' + (shut ? ' shut' : ''), width: size, height: size, viewBox: '-52 -56 104 104', 'aria-hidden': 'true' });
  if (bare) for (const a of [60, 180, 300]) s.append(svg('path', { class: 'sepal', d: 'M0 -4 C-7 -12 -7 -25 0 -35 C7 -25 7 -12 0 -4 Z', transform: `rotate(${a})` }));
  [0, 1, 2].forEach((k) => {
    const g = svg('g', { transform: `rotate(${k * 120})` });
    if (bare) g.append(svg('path', { class: 'petal-ghost', d: PETAL }));
    if (got[k]) g.append(svg('g', { class: 'petal', 'data-k': k }, svg('path', { d: PETAL, fill: PETALS[k] }), svg('path', { d: PETAL, fill: 'url(#sg-felt)' }), svg('path', { class: 'petal-vein', d: 'M0 -12 L0 -33 M-3.4 -15 L-7.4 -31 M3.4 -15 L7.4 -31' })));
    s.append(g);
  });
  if (bare || got.some(Boolean)) s.append(svg('circle', { class: 'eye', r: 7.5 }), svg('path', { class: 'eye-knot', d: 'M-3 -1.5 L2.6 2.2 M-1.6 3 L2.6 -2.8' }));
  return s;
}

// ---------- touches, sewn against par ----------
function tally(par, tall = 22) {
  const h = 22, f = tall / h * (has('big') ? 1.36 : 1);
  const box = el('span', { class: 'tally' }); let n = -1;
  const set = (k, quiet) => {
    if (k === n) return; const grew = k > n && !quiet; n = k; box.replaceChildren();
    if (k > Math.max(9, par + 5)) { const t = T(String(k), { fix: true, size: h * f * 0.8, weight: 640, label: '' }); t.classList.add('over'); box.append(t, icon('close', h * f * 0.9)); if (grew) bump(t); return; }
    const slots = Math.max(par, k), x = (i) => 6 + i * 10.5 + (i >= par ? 6 : 0), W = x(slots - 1) + 7, s = svg('svg', { width: W * f, height: h * f, viewBox: `0 0 ${W} ${h}` });
    for (let i = 0; i < slots; i++) {
      const a = [x(i) + 1.7, 3.4], b = [x(i) - 1.7, h - 3.4], late = i >= par, g = svg('g', { class: late ? 'late' : '' }), d = `M${a.join(' ')} L${b.join(' ')}`;
      if (i >= k) g.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: 0.56 }));   // one lighter stitch for each touch still in par
      if (i < k) { const p = svg('path', { class: 'pip', d, pathLength: 100 }); g.append(p, svg('path', { class: 'pip-ply', d })); if (grew && i === k - 1) { g.classList.add('new'); } }
      s.append(g);
    }
    box.append(s); if (grew && k) bump(box);
  };
  const bump = (e) => animate(e, [{ transform: 'scale(1)' }, { transform: 'scale(1.16) rotate(-2deg)', offset: 0.25 }, { transform: 'none' }], { ms: 420 });
  set(0, true); return { box, set, get n() { return n; } };
}

// ---------- the patches ----------
const DAY = [ // t, rough cloth, fairway cloth, thread
  [0, '#9db29c', '#d5deb2', '#fffaf0'], [0.14, '#86a968', '#c3d58a', '#fffbe9'], [0.38, '#6f9b52', '#c2cd6b', '#fffbe6'], [0.58, '#b0903f', '#e4cd72', '#fff6dc'],
  [0.74, '#b17b78', '#dcbf8c', '#fff0e2'], [0.87, '#6b6899', '#a3aea6', '#f1eaff'], [1, '#304a72', '#6f9a97', '#dfeaff']];
const LINEN = '#e8dfca';
export function dayCloth(t) { let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return { rough: blend(a[1], b[1], f), fair: blend(a[2], b[2], f), thread: blend(a[3], b[3], f) }; }

function contours(f, W, H, level, s) {                                              // marching squares, linked into long lines so stitches flow
  const pts = new Map(), link = new Map(), join = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (link.get(p) || link.set(p, []).get(p)).push(q); };
  const cut = (id, x0, y0, a, x1, y1, b) => { if (!pts.has(id)) { const t = (level - a) / (b - a); pts.set(id, [(x0 + (x1 - x0) * t) * s, (y0 + (y1 - y0) * t) * s]); } return id; };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const n = j * W + i, a = f[n], b = f[n + 1], c = f[n + W + 1], d = f[n + W], e = [];
    if (a < level !== b < level) e.push(cut(n * 2, i, j, a, i + 1, j, b));
    if (b < level !== c < level) e.push(cut((n + 1) * 2 + 1, i + 1, j, b, i + 1, j + 1, c));
    if (d < level !== c < level) e.push(cut((n + W) * 2, i, j + 1, d, i + 1, j + 1, c));
    if (a < level !== d < level) e.push(cut(n * 2 + 1, i, j, a, i, j + 1, d));
    if (e.length === 2) join(e[0], e[1]); else if (e.length === 4) { join(e[0], e[1]); join(e[2], e[3]); }
  }
  const lines = [], used = new Set(), walk = (p) => { const l = []; while (p != null && !used.has(p)) { used.add(p); l.push(pts.get(p)); p = link.get(p).find((q) => !used.has(q)); } return l; };
  for (const [p, q] of link) if (q.length === 1 && !used.has(p)) lines.push([walk(p), false]);
  for (const p of link.keys()) if (!used.has(p)) lines.push([walk(p), true]);
  return lines.filter(([l]) => l.length > 3);
}
/** Draws hole i as a quilt patch. state: done | open | locked. rot turns the hole on its side. */
export function drawPatch(canvas, i, { w, h, dpr = dprNow(), state = 'done', rot = false, seam = true, number = true, gold = false } = {}) {
  const def = HOLES[i], W = Math.round(w * dpr), H = Math.round(h * dpr), R = dice(i * 131 + 5), col = dayCloth(i / (COUNT - 1)), done = state === 'done' && def;
  canvas.width = W; canvas.height = H; const g = canvas.getContext('2d'), im = g.createImageData(W, H), px = im.data;
  // the view: fit the hole's own outline, never blowing a short one up too far
  let x0 = -3, x1 = 3, z0 = -6, z1 = 6; if (def) { x0 = z0 = 99; x1 = z1 = -99; for (const p of def.paths) for (const [x, z, r] of p) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); } }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = Math.max(x1 - x0 + 2.4, 8), sz = Math.max(z1 - z0 + 2.6, 15), S = rot ? Math.min(w / sz, h / sx) : Math.min(w / sx, h / sz);
  const world = (u, v) => (rot ? [cx + (v - h / 2) / S, cz - (u - w / 2) / S] : [cx + (u - w / 2) / S, cz + (v - h / 2) / S]);
  const at = (x, z) => (rot ? [w / 2 - (z - cz) * S, h / 2 + (x - cx) * S] : [w / 2 + (x - cx) * S, h / 2 + (z - cz) * S]);
  // the number and the flower each take a corner the hole leaves empty
  const free = (u, v) => { if (!def) return 9; const [x, z] = world(u, v); let f = 99; for (const p of def.paths) f = Math.min(f, blobSDF(x, z, p)); return f * S; }, spot = { bl: free(15, h - 15), br: free(w - 15, h - 15), tr: free(w - 21, 21), tl: free(21, 21) };
  const nook = state === 'locked' || spot.bl > 9 || spot.bl >= spot.br ? 'bl' : 'br'; canvas.dataset.bloom = ['tr', 'tl', 'br', 'bl'].filter((k) => k !== nook).sort((a, b) => Math.min(spot[b], 17) - Math.min(spot[a], 17))[0];
  // coarse distance fields
  const step = 3, GW = Math.ceil(w / step) + 2, GH = Math.ceil(h / step) + 2, F = new Float32Array(GW * GH), P = new Float32Array(GW * GH), kinds = {};
  if (def && state !== 'locked') for (let b = 0; b < GH; b++) for (let a = 0; a < GW; a++) {
    const [x, z] = world(a * step, b * step), n = b * GW + a; let f = 99; for (const p of def.paths) f = smin(f, blobSDF(x, z, p), 1); F[n] = f;
    let q = 99; if (done) for (const p of def.ponds || []) q = smin(q, blobSDF(x, z, p), 0.6); P[n] = q;
    if (done) for (const p of def.patches || []) { const m = (kinds[p.m] ||= new Float32Array(GW * GH).fill(99)); m[n] = Math.min(m[n], blobSDF(x, z, p.p)); }
  }
  const mats = Object.entries(kinds), look = { moss: [blend(col.fair, '#3f6b3c', 0.62), 0], clover: [blend(col.fair, '#57a06a', 0.55), 0], wheat: [blend(col.fair, '#d99a2b', 0.66), 0], satin: [blend(col.fair, '#fdf3ee', 0.66), 0] };
  const cRough = rgb(done ? col.rough : LINEN), cFair = rgb(done ? col.fair : LINEN), cDeep = rgb(blend(done ? col.fair : LINEN, col.rough, done ? 0.2 : 0)), cPond = rgb(blend(blend('#6fb0b5', '#4a63a8', smooth(0.55, 1, i / 26)), col.rough, 0.12));
  const print = i % 4, hgt = new Float32Array(W * H), tone = new Uint8Array(W * H), EDGE = seam ? 8 : 5;
  const read = (f, u, v) => { const a = u / step, b = v / step, p = a | 0, q = b | 0, s = a - p, t = b - q, n = q * GW + p; return (f[n] * (1 - s) + f[n + 1] * s) * (1 - t) + (f[n + GW] * (1 - s) + f[n + GW + 1] * s) * t; };
  const puff = (d, gap) => { const f = d / gap - Math.floor(d / gap), k = 2 * f - 1; return Math.sqrt(Math.max(0, 1 - k * k * k * k)); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {                          // pass one: which cloth, and how high the wadding pushes it
    const u = x / dpr, v = y / dpr, n = y * W + x, e = Math.min(u, v, w - u, h - v); let k = 0, z = Math.sqrt(1 - (1 - Math.min(1, e / EDGE)) ** 2) * 3.2;
    if (done) {
      const f = read(F, u, v), q = read(P, u, v);
      if (q < 0) { k = 2; z += puff(-q + 0.0, 1.1) * 0.8 - 1.2 * smooth(0, -0.25, q); } else if (f < 0) { k = 1; z += 1.1 * smooth(0, -0.16, f) + puff(-f - 0.5 < 0 ? 0.45 : -f - 0.5, 1.7) * 1.5; for (let m = 0; m < mats.length; m++) if (read(mats[m][1], u, v) < 0) { k = 3 + m; z += 0.6; } } else z += puff(f, 1.25) * 2.1;
    } else z += 0.35 * noise2(u * 0.05 + i, v * 0.05);
    hgt[n] = z; tone[n] = k;
  }
  const matCol = mats.map(([m]) => rgb(look[m][0]));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {                          // pass two: light from the top left, weave, prints
    const n = y * W + x, k = tone[n], u = x / dpr, v = y / dpr, l = hgt[y * W + Math.max(0, x - 1)], r = hgt[y * W + Math.min(W - 1, x + 1)], t = hgt[Math.max(0, y - 1) * W + x], b = hgt[Math.min(H - 1, y + 1) * W + x];
    let s = 1 + ((r - l) * 0.62 + (b - t) * 0.78) * dpr * 0.085, c = k === 0 ? cRough : k === 1 ? cFair : k === 2 ? cPond : matCol[k - 3];
    s = s < 0.6 ? 0.6 : s > 1.17 ? 1.17 : s;
    const wx = u * 0.8 | 0, wy = v * 0.8 | 0; s += ((wx + wy) & 1 ? 0.018 : -0.018) * (k === 2 ? 0.3 : 1) + (R() - 0.5) * 0.05;
    if (done && k === 0) { const a = u + v * (print === 3 ? 0 : 1), q = u - v; if (print === 0) { const m = ((a % 11) + 11) % 11 - 5.5, o = ((q % 11) + 11) % 11 - 5.5; if (m * m + o * o < 2.4) s += 0.11; } else if (print === 1) { if ((u / 5 | 0) & 1) s -= 0.035; if ((v / 5 | 0) & 1) s -= 0.035; } else if (print === 2) { const m = ((a % 14) + 14) % 14 - 7, o = ((q % 14) + 14) % 14 - 7; if (Math.abs(m) + Math.abs(o) < 2.3 && Math.abs(Math.abs(m) - Math.abs(o)) > 0.5) s -= 0.12; } else if (u % 6 < 1.2) s += 0.07; }
    if (k === 1 && (((rot ? u : v) / (S * 1.5)) & 1)) c = cDeep;
    const p = n * 4; px[p] = c[0] * s; px[p + 1] = c[1] * s; px[p + 2] = c[2] * (s * 0.92 + 0.08); px[p + 3] = 255;
  }
  g.putImageData(im, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineCap = g.lineJoin = 'round';
  const line = (l, shut) => { g.beginPath(); l.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); if (shut) g.closePath(); };
  const sew = (draw, colour, { wide = 1.25, on = 3, off = 3.6, dark = 0.3 } = {}) => { g.setLineDash([on, off]); draw(); g.save(); g.translate(0.25, 0.8); g.strokeStyle = `rgba(24,22,40,${dark})`; g.lineWidth = wide + 0.5; g.stroke(); g.restore(); g.strokeStyle = colour; g.lineWidth = wide; g.stroke(); g.setLineDash([]); };
  if (state === 'open' && def) for (const [l, shut] of contours(F, GW, GH, 0, step)) sew(() => line(l, shut), '#8a7f6a', { wide: 1.3, on: 5, off: 5.4, dark: 0.1 });
  if (done) {
    for (const lv of [1.25, 2.5, 3.75]) for (const [l, shut] of contours(F, GW, GH, lv, step)) sew(() => line(l, shut), blend(col.rough, col.thread, 0.62), { wide: 0.95, on: 2.3, off: 3.2, dark: 0.2 });
    for (const [l, shut] of contours(F, GW, GH, -0.3, step)) sew(() => line(l, shut), col.thread, { wide: 1.25 });
    const spots = (p, gap, fn) => { let a = 99, b = -99, c = 99, d = -99; for (const [x, z, r] of p) { a = Math.min(a, x - r); b = Math.max(b, x + r); c = Math.min(c, z - r); d = Math.max(d, z + r); } let odd = 0; for (let z = c; z < d; z += gap * 0.86, odd ^= 1) for (let x = a + (odd ? gap / 2 : 0); x < b; x += gap) { const jx = x + (R() - 0.5) * gap * 0.25, jz = z + (R() - 0.5) * gap * 0.25; let f = 99; for (const q of def.paths) f = smin(f, blobSDF(jx, jz, q), 1); if (blobSDF(jx, jz, p) < -0.18 && f < -0.15) fn(...at(jx, jz)); } };
    for (const m of def.patches || []) {
      const c = look[m.m][0], lo = blend(c, '#1f3a26', 0.3), hi = blend(c, '#fffbe6', 0.5);
      if (m.m === 'moss') spots(m.p, 0.62, (x, y) => { g.fillStyle = lo; g.beginPath(); g.arc(x, y + 0.5, 1.5, 0, 7); g.fill(); g.fillStyle = hi; g.beginPath(); g.arc(x, y, 1.1, 0, 7); g.fill(); });
      else if (m.m === 'clover') spots(m.p, 0.85, (x, y) => { g.fillStyle = hi; for (const a of [0, 2.1, 4.2]) { g.beginPath(); g.arc(x + Math.sin(a) * 1.35, y - Math.cos(a) * 1.35, 1.05, 0, 7); g.fill(); } });
      else if (m.m === 'wheat') spots(m.p, 0.7, (x, y) => { g.strokeStyle = blend(c, '#7a4b12', 0.45); g.lineWidth = 1; g.beginPath(); g.moveTo(x - 1.7, y - 2); g.lineTo(x, y + 0.6); g.lineTo(x + 1.7, y - 2); g.moveTo(x, y + 0.6); g.lineTo(x, y + 2.8); g.stroke(); });
      else spots(m.p, 0.6, (x, y) => { g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x - 1.9, y + 1.5); g.lineTo(x + 1.9, y - 1.5); g.stroke(); });
    }
    for (const [l, shut] of contours(P, GW, GH, -0.02, step)) sew(() => line(l, shut), blend('#e9f6f3', col.thread, 0.4), { wide: 1.1, on: 2.2, off: 2.8 });
    for (const p of def.ponds || []) spots(p, 1.05, (x, y) => { g.strokeStyle = 'rgba(240,252,255,.62)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 3, y); g.quadraticCurveTo(x - 1.5, y - 1.9, x, y); g.quadraticCurveTo(x + 1.5, y + 1.7, x + 3, y); g.stroke(); });
    for (const [x, z, r, up] of [...(def.bumps || []), ...(def.breath || [])]) { const [a, b] = at(x, z), q = r * S * 0.42, shade = blend(col.fair, up > 0 ? col.thread : '#28304a', 0.55); for (const k of [1, 0.5]) sew(() => { g.beginPath(); g.arc(a, b, Math.max(2, q * k), 0, 7); }, shade, { wide: 0.9, on: 1.8, off: 2.8, dark: 0.12 }); }
    for (const [ax, az, bx, bz] of def.ridges || []) sew(() => line([at(ax, az), at(bx, bz)]), blend(col.fair, col.thread, 0.7), { wide: 1, on: 2, off: 2.8, dark: 0.18 });
    const blob = (x, y, r, c) => { g.fillStyle = 'rgba(24,22,40,.3)'; g.beginPath(); g.arc(x + 0.5, y + 1.3, r, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    for (const [ax, az, bx, bz] of def.burrows || []) { const a = at(ax, az), b = at(bx, bz); sew(() => { g.beginPath(); g.moveTo(...a); g.quadraticCurveTo((a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.16, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.16, ...b); }, '#5d4434', { wide: 1.1, on: 1.4, off: 3.2, dark: 0 }); for (const p of [a, b]) { blob(p[0], p[1], Math.max(3.2, 0.5 * S), '#a5805c'); g.fillStyle = '#3d2c28'; g.beginPath(); g.arc(p[0], p[1], Math.max(2.1, 0.33 * S), 0, 7); g.fill(); } }
    for (const [x, z, r] of def.stones || []) { const [a, b] = at(x, z), q = Math.max(2.6, r * S); blob(a, b, q, blend('#b9b6ae', col.rough, 0.15)); sew(() => { g.beginPath(); g.arc(a, b, q * 0.62, 0.4, 5.2); }, '#efece4', { wide: 0.9, on: 1.8, off: 2, dark: 0.12 }); }
    for (const [x, z, r] of def.shrooms || []) { const [a, b] = at(x, z), q = Math.max(3.2, r * S * 1.15); blob(a, b, q, '#c95746'); g.fillStyle = '#fff3e2'; for (const k of [0.3, 2.4, 4.5]) { g.beginPath(); g.arc(a + Math.cos(k) * q * 0.55, b + Math.sin(k) * q * 0.55, q * 0.19, 0, 7); g.fill(); } }
    for (const s of def.snails || []) { sew(() => line(s.p.map((p) => at(p[0], p[1]))), blend(col.fair, '#8a5a4a', 0.5), { wide: 0.8, on: 1.2, off: 3, dark: 0 }); const [a, b] = at(s.p[0][0], s.p[0][1]); blob(a, b, 3, '#a8705a'); g.strokeStyle = '#ffe9d2'; g.lineWidth = 0.8; g.beginPath(); g.arc(a, b, 1.5, 0.5, 5.4); g.stroke(); }
    for (const [x, z] of def.puffs || []) { const [a, b] = at(x, z); g.strokeStyle = '#fffdf4'; g.lineWidth = 0.9; g.beginPath(); for (let k = 0; k < 7; k++) { const q = k / 7 * 6.283; g.moveTo(a + Math.cos(q) * 1.1, b + Math.sin(q) * 1.1); g.lineTo(a + Math.cos(q) * 3.1, b + Math.sin(q) * 3.1); } g.stroke(); }
    const [tx, ty] = at(...def.tee); blob(tx, ty, 2.9, '#fff4df'); g.strokeStyle = '#4a4038'; g.lineWidth = 0.7; g.beginPath(); g.arc(tx - 1.1, ty - 0.2, 0.7, 0.2, 2.9); g.moveTo(tx + 1.8, ty); g.arc(tx + 1.1, ty - 0.2, 0.7, 0.2, 2.9); g.stroke();
    const [ax, ay] = at(...def.cup); g.fillStyle = '#33283a'; g.beginPath(); g.ellipse(ax, ay, 3.6, 2.7, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(24,22,40,.3)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(ax + 0.6, ay + 0.6); g.lineTo(ax + 0.6, ay - 14); g.stroke(); g.strokeStyle = '#fff6e4'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax, ay - 15); g.stroke(); g.fillStyle = '#d9604a'; g.beginPath(); g.moveTo(ax + 0.3, ay - 15.6); g.quadraticCurveTo(ax + 5, ay - 15.6, ax + 9.4, ay - 12); g.quadraticCurveTo(ax + 5, ay - 10.4, ax + 0.3, ay - 8.6); g.closePath(); g.fill();
  }
  if (seam && done && gold) {                                                        // finished under par: a satin hem, whipped down with gold
    const edge = rim(w - 7, h - 7, 4), n = Math.round(edge.len / 4.6); g.lineWidth = 5.6; g.strokeStyle = 'rgba(40,22,24,.42)'; g.beginPath(); g.roundRect(4.1, 4.4, w - 8.2, h - 8.2, 3.4); g.stroke(); g.lineWidth = 4.6; g.strokeStyle = '#dc9a1f'; g.beginPath(); g.roundRect(3.5, 3.5, w - 7, h - 7, 4); g.stroke();
    g.lineWidth = 1.5; g.strokeStyle = '#ffe28c'; g.beginPath(); for (let k = 0; k < n; k++) { const a = edge.at((k - 0.28) / n * edge.len), b = edge.at((k + 0.28) / n * edge.len); g.moveTo(a[0] + 3.5 - a[2] * 1.7, a[1] + 3.5 - a[3] * 1.7); g.lineTo(b[0] + 3.5 + b[2] * 1.7, b[1] + 3.5 + b[3] * 1.7); } g.stroke();
  } else if (seam && done) sew(() => { g.beginPath(); g.roundRect(4.2, 4.2, w - 8.4, h - 8.4, 3); }, col.thread, { wide: 1.3, on: 3.4, off: 4 });
  if (number) { const p = glyphPath(String(i + 1), { size: 10.5, weight: 620 }); g.save(); g.translate(nook === 'bl' ? 10 : w - 10 - p.width, h - 9.5); g.lineWidth = p.strokeWidth; if (done) { g.save(); g.translate(0.3, 0.9); g.strokeStyle = 'rgba(24,22,40,.35)'; g.stroke(p.path); g.restore(); } g.strokeStyle = done ? col.thread : state === 'open' ? '#7a705c' : '#b9ae96'; g.stroke(p.path); g.restore(); }
}

// ---------- Nod in his pyjamas ----------
const NODS = {                                                                      // base colour, then the print on a 256 square that wraps the front of him
  0: ['#d9c39c'], 1: ['#fbf1dc', (g) => { const c = ['#e0604a', '#f0b13f', '#3f94a0']; for (let k = 0; k < 7; k++) { g.fillStyle = c[k % 3]; g.fillRect(0, k * 41 - 6, 256, 29); } }],
  2: ['#cb6d68', (g) => { g.fillStyle = '#f6e9d2'; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(i * 42 + (j & 1 ? 21 : 0), j * 37, 10, 0, 7); g.fill(); } }],
  3: ['#3d4c80', (g, R) => { g.fillStyle = '#f7dc8d'; const moon = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0.7, 5.2); g.arc(x + r * 0.55, y - r * 0.1, r * 0.78, 4.7, 1.2, true); g.fill(); }; moon(84, 178, 30); moon(176, 92, 26); for (let k = 0; k < 24; k++) star(g, R() * 256, R() * 256, 5 + R() * 5); }],
  4: ['#b3443f', (g) => { for (const [c, a, s] of [['#2c5b4e', 20, 26], ['#2c5b4e', 84, 26], ['#f3da91', 62, 5], ['#f3da91', 7, 5]]) { g.globalAlpha = 0.72; g.fillStyle = c; for (let k = a - 128; k < 256; k += 128) { g.fillRect(k, 0, s, 256); g.fillRect(0, k, 256, s); } } g.globalAlpha = 1; }],
  5: ['#f7e4da', (g) => { for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const x = i * 58 + (j & 1 ? 29 : 0) - 10, y = j * 50 - 6; g.fillStyle = '#d8504c'; g.beginPath(); g.moveTo(x, y + 17); g.bezierCurveTo(x - 20, y + 2, x - 13, y - 11, x, y - 8); g.bezierCurveTo(x + 13, y - 11, x + 20, y + 2, x, y + 17); g.fill(); g.fillStyle = '#5f9a56'; for (const a of [-0.9, 0, 0.9]) { g.beginPath(); g.ellipse(x + a * 6, y - 10, 3, 6, a, 0, 7); g.fill(); } g.fillStyle = '#fff0cf'; for (const [a, b] of [[-5, 0], [4, 2], [0, 8]]) g.fillRect(x + a, y + b, 2.4, 3.4); } }],
  6: ['#7cb8bf', (g) => { const c = ['#4b8ea6', '#7cb8bf', '#c3ddd6']; for (let k = 0; k < 10; k++) { const y0 = k * 30 - 20, path = () => { g.beginPath(); for (let x = -4; x <= 260; x += 4) g.lineTo(x, y0 + Math.sin(x / 13) * 7); }; path(); g.lineTo(260, y0 + 40); g.lineTo(-4, y0 + 40); g.fillStyle = c[k % 3]; g.fill(); path(); g.lineWidth = 4.5; g.strokeStyle = '#f2f5ea'; g.stroke(); } }],
  7: ['#f3c759', (g) => { g.fillStyle = '#4b3a34'; for (const y of [26, 96, 166, 236]) { g.beginPath(); g.roundRect(-10, y, 276, 27, 10); g.fill(); } }],
  8: ['#95bcdc', (g) => { g.fillStyle = '#fffdf6'; for (const [x, y, s] of [[50, 50, 1], [168, 34, 0.8], [118, 112, 1.1], [222, 116, 0.9], [36, 158, 0.9], [160, 196, 1.1], [60, 232, 0.8], [240, 218, 0.8]]) for (const [a, b, r] of [[-18, 4, 12], [0, -5, 17], [18, 3, 13], [6, 8, 12]]) { g.beginPath(); g.arc(x + a * s, y + b * s, r * s, 0, 7); g.fill(); } }],
  9: ['#e9d9bb', (g) => { const c = ['#d98467', '#8fb07a', '#e0b456', '#7f9fc0', '#c98aa0', '#efe2c4']; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = i * 52 - 2, y = j * 52 - 2; g.fillStyle = c[(i * 2 + j * 3 + (i * j)) % 6]; g.fillRect(x, y, 52, 52); g.strokeStyle = 'rgba(255,250,235,.85)'; g.lineWidth = 2.6; g.setLineDash([7, 6]); g.strokeRect(x + 5, y + 5, 42, 42); } }],
  10: ['#6489b4', (g) => { g.strokeStyle = '#f6fbff'; g.lineCap = 'round'; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = i * 64 + (j & 1 ? 32 : 0), y = j * 56 + 12; g.lineWidth = 3.6; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, X = Math.sin(a), Y = Math.cos(a); g.beginPath(); g.moveTo(x, y); g.lineTo(x + X * 20, y + Y * 20); for (const s of [-1, 1]) { g.moveTo(x + X * 12, y + Y * 12); g.lineTo(x + X * 17 + Y * s * 6, y + Y * 17 - X * s * 6); } g.stroke(); } } }],
  11: ['#e6b354', (g, R) => { g.lineWidth = 2; for (let k = 0; k < 160; k++) { g.strokeStyle = R() < 0.5 ? 'rgba(255,240,180,.55)' : 'rgba(150,95,20,.28)'; const x = R() * 256, y = R() * 256; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y + (R() - 0.5) * 5); g.stroke(); } g.fillStyle = '#fff3c4'; for (const [x, y] of [[80, 70], [176, 60], [128, 150], [60, 190], [200, 190]]) star(g, x, y, 13); }],
  // the dream caps
  12: ['#3a3c80', (g, R) => { const b = g.createLinearGradient(0, 40, 0, 236); b.addColorStop(0, '#3a3c80'); b.addColorStop(0.5, '#a5587f'); b.addColorStop(1, '#f0a06a'); g.fillStyle = b; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff3cf'; star(g, 150, 116, 30); for (const [x, y, r] of [[70, 80, 9], [206, 66, 10], [96, 160, 10], [218, 160, 9], [36, 190, 8], [104, 40, 8]]) star(g, x, y, r); }],
  13: ['#a5b1e2', (g) => { g.fillStyle = '#fffaeb'; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 76 + (j & 1 ? 38 : 0) - 4, y = j * 66 + 26; g.save(); g.translate(x, y); g.rotate(-0.4); g.beginPath(); g.arc(0, 0, 23, 0.95, 5.33); g.quadraticCurveTo(-8, 0, 13.4, 18.7); g.fill(); g.restore(); } }],
  14: ['#241a4c', (g, R) => { g.save(); g.translate(128, 128); g.rotate(-0.62); for (const [c, h] of [['rgba(126,96,196,.75)', 58], ['rgba(190,140,216,.75)', 36], ['rgba(246,206,226,.8)', 15]]) { g.fillStyle = c; g.beginPath(); g.moveTo(-200, -h); for (let x = -200; x <= 200; x += 10) g.lineTo(x, -h * (0.8 + 0.35 * Math.sin(x / 21))); for (let x = 200; x >= -200; x -= 10) g.lineTo(x, h * (0.8 + 0.35 * Math.sin(x / 17 + 2))); g.fill(); } g.restore(); g.fillStyle = '#fffaf0'; for (let k = 0; k < 90; k++) { g.beginPath(); g.arc(R() * 256, R() * 256, 1.6 + R() * 2.8, 0, 7); g.fill(); } }],
  15: ['#cbb8ea', (g) => { g.lineCap = 'round'; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = i * 58 + (j & 1 ? 29 : 0), y = j * 58 + 4; g.save(); g.translate(x, y); g.rotate(i % 2 ? 0.25 : -0.2); g.strokeStyle = '#5b8a5c'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, 26); g.lineTo(0, -4); g.stroke(); g.fillStyle = '#7450b2'; for (const [a, b] of [[0, -18], [-5, -10], [5, -10], [-5.6, -1], [5.6, -1]]) { g.beginPath(); g.ellipse(a, b, 5, 6, 0, 0, 7); g.fill(); } g.restore(); } }],
  16: ['#1f4a3c', (g, R) => { g.strokeStyle = 'rgba(90,150,98,.5)'; g.lineWidth = 4; for (let k = 0; k < 26; k++) { const x = k * 10 + R() * 6; g.beginPath(); g.moveTo(x, 256); g.quadraticCurveTo(x + 4, 226, x + (R() - 0.5) * 26, 186 + R() * 30); g.stroke(); } for (const [x, y, r] of [[60, 70, 1], [128, 118, 1.25], [204, 84, 1], [82, 164, 1], [178, 176, 1.1], [144, 48, 0.8], [228, 150, 0.8], [30, 122, 0.8]]) { const b = g.createRadialGradient(x, y, 0, x, y, 27 * r); b.addColorStop(0, '#fffbd0'); b.addColorStop(0.24, '#ffe978'); b.addColorStop(0.36, 'rgba(240,222,90,.5)'); b.addColorStop(1, 'rgba(240,222,90,0)'); g.fillStyle = b; g.beginPath(); g.arc(x, y, 27 * r, 0, 7); g.fill(); } }],
  17: ['#202c60', (g, R) => { for (let x = 0; x < 256; x += 3) { const w = 0.5 + 0.5 * Math.sin(x / 19 + Math.sin(x / 31) * 1.4), top = 36 + 26 * Math.sin(x / 27), b = g.createLinearGradient(0, top, 0, top + 176); b.addColorStop(0, 'rgba(216,110,196,0)'); b.addColorStop(0.24, `rgba(216,110,196,${0.75 * w})`); b.addColorStop(0.55, `rgba(96,232,176,${0.35 + 0.6 * w})`); b.addColorStop(1, 'rgba(96,232,176,0)'); g.fillStyle = b; g.fillRect(x, top, 3, 176); } g.fillStyle = '#fff'; for (let k = 0; k < 22; k++) { g.beginPath(); g.arc(R() * 256, R() * 256, 2.4, 0, 7); g.fill(); } }],
  18: ['#7a5740', (g) => { for (let j = 8; j >= 0; j--) for (let i = -1; i < 7; i++) { const x = i * 46 + (j & 1 ? 23 : 0), y = j * 31; g.fillStyle = (i * 5 + j * 3) % 4 < 2 ? '#a57a55' : '#7d5a42'; g.beginPath(); g.moveTo(x - 23, y - 26); g.lineTo(x - 23, y + 4); g.bezierCurveTo(x - 20, y + 26, x + 20, y + 26, x + 23, y + 4); g.lineTo(x + 23, y - 26); g.fill(); g.strokeStyle = '#f2ddb6'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 23, y + 4); g.bezierCurveTo(x - 20, y + 26, x + 20, y + 26, x + 23, y + 4); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y + 12); g.stroke(); } }],
  19: ['#e9edfa', (g) => { for (const [x, y, r] of [[88, 84, 27], [176, 118, 34], [98, 172, 20], [208, 56, 17], [36, 132, 16], [150, 200, 15], [132, 56, 10], [236, 176, 18], [130, 136, 8]]) { g.fillStyle = '#a7b1d3'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = '#c6cee8'; g.beginPath(); g.arc(x + r * 0.16, y + r * 0.2, r * 0.78, 0, 7); g.fill(); } }],
};
function star(g, x, y, r) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, q = k & 1 ? r * 0.45 : r; g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); g.fill(); }
/** Nod as he looks on the lawn: a felt ball under a nightcap cut from the pyjama cloth. */
export function drawNod(canvas, size, outfit, { asleep = true, dpr = dprNow() } = {}) {
  const n = Math.round(size * dpr); canvas.width = canvas.height = n; canvas.style.width = canvas.style.height = size + 'px';
  const tile = el('canvas'); tile.width = tile.height = 256; const q = tile.getContext('2d'), [base, print] = NODS[outfit] || NODS[0]; q.fillStyle = base; q.fillRect(0, 0, 256, 256); print?.(q, dice(outfit + 3));
  const g = canvas.getContext('2d'), im = g.createImageData(n, n), R = dice(9), cx = n * 0.51, cy = n * 0.615, r = n * 0.335, skin = rgb('#fbecd0'), shade = rgb('#c9a68c');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fuzz = (R() - 0.5) * 0.05, u = (x + 0.5 - cx) / r, v = (y + 0.5 - cy) / r, d = Math.hypot(u, v) + fuzz * 0.6; if (d > 1.04) continue;
    const z = Math.sqrt(Math.max(0, 1 - Math.min(1, u * u + v * v))), l = smooth(-0.45, 0.8, -u * 0.45 - v * 0.5 + z * 0.7) + fuzz, p = (y * n + x) * 4;
    for (let k = 0; k < 3; k++) im.data[p + k] = mix(shade[k], skin[k], l); im.data[p + 3] = 255 * clamp((1 - d) * r * 0.7 + 0.5, 0, 1);
  }
  g.putImageData(im, 0, 0); g.setTransform(n / 100, 0, 0, n / 100, 0, 0); g.lineCap = g.lineJoin = 'round';
  for (const x of [32, 70]) { const b = g.createRadialGradient(x, 72, 0, x, 72, 7); b.addColorStop(0, 'rgba(238,112,90,.55)'); b.addColorStop(1, 'rgba(238,112,90,0)'); g.fillStyle = b; g.fillRect(x - 8, 64, 16, 16); }
  g.strokeStyle = g.fillStyle = '#40322e'; g.lineWidth = 2.6; for (const x of [40.5, 61.5]) { g.beginPath(); if (asleep) { g.arc(x, 63, 4.7, 0.4, Math.PI - 0.4); g.stroke(); } else { g.ellipse(x, 65, 3.7, 4.8, 0, 0, 7); g.fill(); } }
  g.lineWidth = 2; g.beginPath(); g.arc(51, 71.4, 2.7, 0.4, Math.PI - 0.4); g.stroke();
  const cap = new Path2D('M18.5 48 C22 36 30 27 36.5 20.5 C30 19 25 22 21.5 28.5 L14.5 22.5 C22 7 41 1 54 8.5 C69 17.5 79 33 83.5 47 Q51 57.5 18.5 48 Z');
  g.fillStyle = 'rgba(90,60,50,.2)'; g.save(); g.beginPath(); g.arc(51, 61.5, 33, 0, 7); g.clip(); g.beginPath(); g.ellipse(51, 51, 34, 8.4, 0, 0, 7); g.fill(); g.restore();                    // the cap's shadow on his forehead
  g.save(); g.clip(cap); g.imageSmoothingQuality = 'high'; g.translate(51, 30); g.rotate(-0.1); g.drawImage(tile, -44, -36, 88, 88); g.restore(); g.save(); g.clip(cap);
  const s1 = g.createLinearGradient(28, 12, 80, 50); s1.addColorStop(0, 'rgba(255,248,228,.2)'); s1.addColorStop(0.45, 'rgba(60,34,50,0)'); s1.addColorStop(1, 'rgba(50,28,54,.42)'); g.fillStyle = s1; g.fillRect(0, 0, 100, 60);
  const s2 = g.createLinearGradient(30, 26, 42, 12); s2.addColorStop(0, 'rgba(50,28,54,.34)'); s2.addColorStop(1, 'rgba(50,28,54,0)'); g.fillStyle = s2; g.beginPath(); g.moveTo(12, 24); g.quadraticCurveTo(26, 9, 47, 15); g.quadraticCurveTo(39, 16.5, 36.5, 20.5); g.quadraticCurveTo(28, 19, 21.5, 28.5); g.fill(); g.restore();   // the underside of the tip, where it folds over
  g.strokeStyle = 'rgba(80,56,48,.28)'; g.lineWidth = 8.4; g.beginPath(); g.moveTo(18, 49.4); g.quadraticCurveTo(51, 59.6, 84, 48.4); g.stroke(); g.strokeStyle = outfit > 11 ? '#e3e9fa' : '#f7eedd'; g.lineWidth = 7.6; g.beginPath(); g.moveTo(18, 48); g.quadraticCurveTo(51, 58, 84, 47); g.stroke();
  g.strokeStyle = 'rgba(120,92,76,.3)'; g.lineCap = 'butt'; g.setLineDash([0.9, 2]); g.beginPath(); g.moveTo(16, 47.4); g.quadraticCurveTo(51, 58, 86, 46.4); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(80,56,60,.3)'; g.beginPath(); g.arc(16.6, 28.4, 7.8, 0, 7); g.fill(); g.fillStyle = outfit === 16 ? '#fff0a0' : '#fffaf0'; g.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU, q = 7.4 + (k % 2) * 0.8; g.lineTo(16 + Math.cos(a) * q, 26.8 + Math.sin(a) * q); } g.fill(); return canvas;
}

// ---------- what gets said ----------
const LINES = {
  ace: ['one touch. nod barely noticed.', 'in one. the lawn did most of it, you say.', 'one touch. nod slept the whole way.', 'in one. somebody wake the badgers.'],
  under: ['under par. nod is quietly impressed.', 'tidy. even the grass looks rested.', 'under par, and so gently.', 'fewer touches than advertised.', 'smooth as a warm pillow.'],
  par: ['par. just as the blanket intended.', 'par, and nobody woke up.', 'on the nose. nod has a small one.', 'just so.', 'par. a very good place to be.'],
  over: ['home is home.', 'the scenic route. nod likes scenery.', "the bed's still warm.", 'a few extra strokes. the lawn enjoyed them.', 'got there. nod only counts sheep.', 'a proper wander, then bed.'],
  far: ['nod has met the whole lawn now.', 'the long way home. good legs, nod.', 'a grand tour. then bed.', 'every blade has been thanked.'],
  full: ['all three petals. the whole flower.', 'the full flower. nod is beaming, asleep.', 'nothing left behind but footprints.'],
};
const said = {};
function verdict(touches, par, petals) {
  const kind = touches === 1 && par > 1 ? 'ace' : petals.every(Boolean) && Math.random() < 0.5 ? 'full' : touches < par ? 'under' : touches === par ? 'par' : touches > par + 4 ? 'far' : 'over';
  const list = LINES[kind]; let k; do k = Math.random() * list.length | 0; while (list.length > 1 && k === said[kind]); said[kind] = k; return list[k];
}

// ---------- the interface itself ----------
export class UI {
  constructor(root, handlers = {}) {
    this.root = root; this.h = handlers; this.base = null; this.baseName = ''; this.stack = []; this.muted = false; this.timers = new Set(); this.opened = 0;
    root.classList.add('sg'); this.under = el('div', { class: 'under' }); this.over = el('div', { class: 'over' }); this.live = el('div', { class: 'live', role: 'status', 'aria-live': 'polite' });
    const felt = feltTexture(), weave = weaveTexture(), tile = (id, src, n) => svg('pattern', { id, width: n, height: n, patternUnits: 'userSpaceOnUse' }, svg('image', { href: src, width: n, height: n }));
    root.append(svg('svg', { class: 'defs', width: 0, height: 0, 'aria-hidden': 'true' }, svg('defs', {}, tile('sg-felt', felt, 128), tile('sg-felt-big', felt, 190), tile('sg-weave', weave, 96))), this.under, this.over, this.live);
    document.documentElement.style.setProperty('--weave', `url(${weave})`); document.documentElement.style.setProperty('--felt', `url(${felt})`);
    addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow')) html.classList.add('keys'); this.key(e); }, true); addEventListener('pointerdown', () => html.classList.remove('keys'), true);   // focus rings are for keyboards
    root.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && e.detail > 0 && this.baseName === 'hud' && !this.stack.length) b.blur(); });
    addEventListener('resize', () => { clearTimeout(this.rz); this.rz = setTimeout(() => this.relayout(), 160); });
    this.setTheme({ ink: '#33463a', paper: '#f1ecdc', accent: '#d98a63', theme: '#b9c2a4' }); this.applyComfort(Save.current?.comfort);
  }
  get busy() { return this.stack.length > 0 || this.baseName === 'result'; }
  get screen() { return this.stack.at(-1)?.name || this.baseName; }
  /** Pixels hidden behind the card, if the camera wants to keep clear of it. */
  get insets() { const o = { top: 0, right: 0, bottom: 0, left: 0 }, c = this.baseName === 'result' && this.base?.querySelector('.card'); if (c) { const r = c.getBoundingClientRect(); if (innerWidth > innerHeight) o.right = innerWidth - r.left; else o.bottom = innerHeight - r.top; } return o; }
  sound(kind) { this.h.onUiSound?.(kind); }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  hush() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); }
  tap(fn, kind = 'tap') { return () => { this.sound(kind); fn?.(); }; }

  setTheme({ ink = '#33463a', paper = '#f1ecdc', accent = '#d98a63', theme } = {}) {
    for (let k = 0; k < 8 && contrast(ink, paper) < 7; k++) ink = blend(ink, lum(paper) > 0.3 ? '#101420' : '#fffdf5', 0.2);
    let deep = accent; for (let k = 0; k < 10 && contrast(deep, paper) < 3.2; k++) deep = blend(deep, ink, 0.12);
    const cream = '#fffaf0', dark = blend(ink, '#1a1420', 0.45); if (contrast(cream, accent) > 2.45) for (let k = 0; k < 9 && contrast(cream, accent) < 3.4; k++) accent = blend(accent, '#8a2f2a', 0.07);
    const on = contrast(cream, accent) >= 3.3 ? cream : dark, night = 1 - smooth(0.1, 0.45, theme ? lum(theme) : 0.5);
    const v = { ink, paper, accent, 'accent-deep': deep, 'on-accent': on, 'ink-soft': blend(ink, paper, 0.3), 'ink-faint': blend(ink, paper, 0.62), 'paper-side': blend(paper, ink, 0.24), 'paper-dish': blend(paper, ink, 0.055), 'accent-side': blend(accent, ink, 0.42), 'accent-dish': blend(accent, ink, 0.09), linen: blend(blend(paper, '#e9dfc8', 0.45), ink, 0.02), 'linen-side': blend(blend(paper, '#e9dfc8', 0.45), ink, 0.26), veil: blend(blend(paper, '#e6dcc4', 0.35), theme || paper, 0.12 + night * 0.42) };
    const s = document.documentElement.style; for (const k in v) s.setProperty('--' + k, v[k]); this.theme = v;
  }

  // ----- screens -----
  swap(name, node) {                                                                // change what sits directly over the lawn
    this.hush(); const old = this.base, was = this.baseName; this.base = node; this.baseName = name; this.opened = performance.now(); if (this.stack.length) this.clear();
    if (old) { if (was === 'result') leave(old, wide() ? 'translateX(60px)' : 'translateY(70px)', 240); else leave(old, 'translateY(0)', 200); }
    if (node) this.under.append(node); this.under.inert = false;
  }
  open(name, node, { onClose, from = 'translateY(26px)' } = {}) {                    // lay a sheet on top
    this.live.textContent = ''; this.coach(null); const back = document.activeElement; const s = { name, node, onClose, back }; const below = this.stack.at(-1);
    if (below) { below.node.inert = true; below.node.classList.add('tucked'); } this.under.inert = true; this.stack.push(s); this.over.append(node); this.opened = performance.now();
    if (!node.classList.contains('cover')) animate(node, [{ opacity: 0 }, { opacity: 1 }], { ms: 200, ease: 'linear' }); const p = node.querySelector('.panel') || (node.classList.contains('cover') ? node : null); if (p) enter(p, from, { ms: 560 });
    (node.querySelector('[data-first]') || node.querySelector('button'))?.focus({ preventScroll: true }); this.sound('open'); return s;
  }
  close(tell = true) {
    const s = this.stack.pop(); if (!s) return; s.stop?.(); s.node.inert = true; const p = s.node.querySelector('.panel'); if (p) animate(p, [REST, { opacity: 0, transform: 'translateY(22px)' }], { ms: 220, ease: 'ease-in', keep: true }); leave(s.node, 'none', 240);
    const below = this.stack.at(-1); if (below) { below.node.inert = false; below.node.classList.remove('tucked'); } else this.under.inert = false;
    if (tell) { this.sound('close'); if (s.back?.isConnected) s.back.focus({ preventScroll: true }); if (!below) (s.onClose || this.h.onClose)?.(); }
  }
  clear() { while (this.stack.length) this.close(false); }

  title({ resumeHole = 0, petals = 0, muted, dream } = {}) {
    if (muted != null) this.muted = muted; const land = wide(), low = innerHeight < 480, started = petals > 0 || resumeHole > 0;
    const spot = (cls, btn, word, d) => { const t = tag(T(word, { size: low ? 12 : 14, weight: 560, label: '' })), e = el('div', { class: 'spot ' + cls }, btn, t); enter(btn, 'translateY(30px) scale(.7)', { delay: d, ms: 700 }); enter(t, 'translateY(-14px) scaleY(.4)', { delay: d + 260 }); return e; };
    const node = el('div', { class: 'title' + (land ? ' land' : '') + (low ? ' low' : '') },
      el('div', { class: 'corner' }, button('ask', 'how to play', this.tap(() => this.h.onHowTo?.()), { size: 48 }), button('sliders', 'comfort', this.tap(() => this.toComfort()), { size: 48 }), inApp() ? button('door', 'leave the game', this.tap(() => exitApp(), 'close'), { size: 44 }) : null), dream ? this.dreamPatch(dream, low) : null,
      el('nav', { class: 'spots', 'aria-label': 'soft green' },
        spot('side', button('quilt', 'quilt', this.tap(() => this.h.onQuilt?.()), { size: low ? 54 : 66 }), 'quilt', 420),
        spot('main', button('play', started ? `play, hole ${resumeHole + 1}` : 'play', this.tap(() => this.h.onPlay?.(), 'sew'), { size: low ? 84 : 112, tone: 'accent' }), started ? `hole ${resumeHole + 1}` : 'play', 280),
        spot('side', button('pyjamas', `pyjamas, ${say(petals, 'petal')}`, this.tap(() => this.h.onWardrobe?.()), { size: low ? 54 : 66 }), 'pyjamas', 480)));
    enter(node.querySelector('.corner'), 'translateY(-30px)', { delay: 620 }); this.again = () => this.title({ resumeHole, petals, dream }); this.swap('title', node);
    const d = node.querySelector('.dream'); if (d) { enter(d.querySelector('.dream-moon'), 'translateY(-70px) rotate(-30deg)', { delay: 640, ms: 800 }); enter(d.querySelector('.dream-tag'), 'translateX(-46px) scaleX(.5)', { delay: 1000, ms: 620 }); }
  }
  dreamPatch({ name = '', line = '', done = false, streak = 0 } = {}, low) {          // a little stuffed moon: awake while the dream is waiting, asleep once it is done
    const small = low || innerHeight < 700, left = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sl')) || 0, room = Math.max(92, Math.min(innerWidth - 118 - (small ? 112 : 124) - left * 2, 230)), fit = (t, s, weight) => { while (s > 11.5 && wrap(t, { size: s, weight, width: room }).length > 1) s -= 0.5; return s; }, large = has('big'), top = done ? name : large ? 'tonight' : "tonight's dream", under = done ? (streak > 1 ? `${streak} nights running` : 'dreamt') : name;
    const moon = 'M58 21 C39 21 24 34.5 24 52 C24 68.5 37 80 53 80 C66 80 76 72 79 61.5 C64 66 47.5 57 47.5 41 C47.5 32.5 51.5 25.5 58 21 Z';
    const s = svg('svg', { class: 'dream-moon', viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('ellipse', { class: 'dream-side', cx: 50, cy: 53.6, rx: 47, ry: 46 }), svg('circle', { class: 'dream-night', cx: 50, cy: 50, r: 47 }), svg('circle', { cx: 50, cy: 50, r: 47, fill: 'url(#sg-felt-big)' }), svg('circle', { class: 'dream-sew' + (done ? ' done' : ''), cx: 50, cy: 50, r: 41 }),
      svg('path', { class: 'dream-shade', d: moon }), svg('path', { class: 'dream-pillow', d: moon }), svg('path', { d: moon, fill: 'url(#sg-felt-big)' }), svg('path', { class: 'dream-face', d: 'M0 0' }), svg('path', { class: 'dream-stars', d: 'M68 27 L68 35 M64 31 L72 31 M73.5 44 L73.5 49 M71 46.5 L76 46.5' }));
    s.querySelector('.dream-face').setAttribute('d', done ? 'M31.5 54 Q34.8 57.6 38 54.4 M43.5 64.5 Q47 68 50.4 64.6 M38 66.4 Q39.6 69 42 68.4' : 'M35 53.6 L35.2 56 M46.8 63.4 L47 65.8 M37.4 65.4 Q39 68.4 42 67.6');
    const brief = innerHeight < 700 && !wide(), one = T(brief && !done ? top : under, { fix: true, size: large ? (brief && !done ? 19 : small ? 14.5 : 15.6) : fit(brief && !done ? top : under, small ? 14 : 16, 600), weight: 600, label: '', width: room, leading: 1.4 });   // a short phone has room for one line above the lettering
    const words = el('span', { class: 'dream-words' }, brief ? null : T(top, { fix: true, size: large ? 15.5 : fit(top, 12.5, 540), weight: 540, label: '', width: room }), el('span', { class: 'dream-name' }, one, done ? svg('svg', { class: 'dream-tick', width: 17, height: 15, viewBox: '0 0 17 15' }, svg('path', { d: 'M2 8 L6.4 12.4 L15 2.6' })) : null));
    if (!done && !brief) words.firstChild.classList.add('soft');
    const shelf = button('book', 'the dream book', this.tap(() => this.toBook()), { size: 44 }); enter(shelf, 'translateY(-40px) scale(.6)', { delay: 1150, ms: 620 });
    return el('div', { class: 'dreams' + (small ? ' small' : '') + (brief ? ' brief' : '') + (large ? ' large' : '') }, el('button', { class: 'dream' + (small ? ' small' : ''), type: 'button', 'aria-label': `tonight's dream, ${name}${done ? `, done${streak > 1 ? `, ${streak} nights running` : ''}` : line ? `, ${line}` : ''}`, onclick: this.tap(() => this.h.onDream?.(), 'sew') }, s, cloth(el('span', { class: 'dream-tag' }, words), { r: 6, edge: 'pinked', stitch: false, tone: 'linen', tex: 'weave' })), shelf);
  }
  toBook() { const s = Save.current, k = new Date(), today = `${k.getFullYear()}-${String(k.getMonth() + 1).padStart(2, '0')}-${String(k.getDate()).padStart(2, '0')}`; if (this.h.onBook) this.h.onBook(); else this.book({ today, nights: s?.nights() }); }
  toComfort() { const s = Save.current; if (this.h.onComfort) this.h.onComfort(); else this.comfort({ comfort: s?.comfort, onChange: (n, b) => s?.setComfort(n, b) }); }
  row(word, ic, fn, o) { return strip(word, fn, { icon: ic, side: 'left', size: has('big') ? 18.5 : 17, r: 20, stitch: false, ...o }); }
  soundRow(o) { const r = this.row(this.muted ? 'sound off' : 'sound on', this.muted ? 'mute' : 'sound', () => this.toggleMute(), o); r.dataset.sound = 'row'; r.dataset.size = o?.size || (has('big') ? 18.5 : 17); return r; }

  hud({ hole = 0, name = '', par = 3, quiet = false, muted, dream = false } = {}) {
    if (muted != null) this.muted = muted; document.activeElement?.blur?.();
    const count = tally(par), holder = cloth(el('div', { class: 'count', role: 'img' }, count.box), { r: 13, inset: 5, stitch: false });
    const node = el('div', { class: 'hud' }, holder,
      el('div', { class: 'tools' }, this.soundButton(46), button('again', 'start this hole again', this.tap(() => this.h.onRestart?.())), button('pause', 'pause', this.tap(() => this.h.onPause?.()))));
    const keep = this.baseName === 'hud'; this.count = { ...count, holder, par, set: count.set }; this.swap('hud', node); this.setTouches(0);
    if (!keep) { enter(holder, 'translateY(-60px) rotate(-6deg)', { delay: quiet ? 0 : 500, ms: 700 }); [...node.querySelectorAll('.tools > *')].forEach((b, k) => enter(b, 'translateY(-60px)', { delay: (quiet ? 0 : 560) + k * 60, ms: 700 })); }
    this.live.textContent = `${dream ? "tonight's dream" : `hole ${hole + 1}`}, ${name}, par ${par}`; if (!quiet) this.nameLabel(hole, name, par, dream);
  }
  nameLabel(hole, name, par, dream) {
    const room = Math.min(innerWidth - 60, 460), num = dream ? icon('moon', 40) : T(String(hole + 1), { size: 34, weight: 600, label: '', stitched: true }), words = T(name, { size: 19, weight: 580, label: '', width: room - 110 }), sub = T(`par ${par}`, { size: 13, weight: 520, label: '' }); sub.classList.add('soft');
    const l = cloth(el('div', { class: 'name', 'aria-hidden': 'true' }, el('span', { class: 'name-num' }, num), el('span', { class: 'name-words' }, words, sub)), { r: 7, edge: 'pinked', inset: 8, tone: 'linen', tex: 'weave' }); this.base.append(l);
    animate(l, [{ opacity: 0, transform: 'translate(-50%, -46px) rotate(-5deg)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'translate(-50%, 0) rotate(-1.2deg)' }], { delay: 420, ms: 760 });
    this.label = l; this.later(1900, () => this.dropLabel());
  }
  dropLabel() { const l = this.label; this.label = null; if (l?.isConnected) leave(l, 'translate(-50%, -80px) rotate(3deg)', 460); }
  setTouches(n) { if (n) this.dropLabel(); const c = this.count; if (!c || this.baseName !== 'hud') return; c.at = n; c.set(n); c.holder.classList.toggle('past', n > c.par); c.holder.setAttribute('aria-label', `${say(n, 'touch', 'touches')}, par ${c.par}`); }

  result({ hole = 0, name = '', touches = 1, par = 3, puffs = 0, petals = [true, false, false], isBest = false, newOutfit = null, last = false, gold = false, dream } = {}) {
    const land = wide(), W = land ? Math.min(336, innerWidth * 0.42) : Math.min(innerWidth - 24, 430), low = land && innerHeight < 480, f = flower(low ? 92 : 108, petals, { shut: true }), line = verdict(touches, par, petals), room = W - (land ? 44 : 166), big = low ? 17 : 19, title = wrap(name, { size: larger(big), weight: 600, width: room }).length > 1 ? big - 2 : big, put = (t, o) => T(t, { label: '', align: land ? 'center' : 'left', width: room, ...o });
    const count = tally(par, 18); count.set(touches, true); if (touches > par) count.box.classList.add('past');
    const seeds = el('span', { class: 'seeds' }); for (let k = 0; k < 3; k++) seeds.append(seed(k < puffs));
    const facts = el('div', { class: 'facts', 'aria-hidden': 'true' }, ...[icon('house', 26), count.box, seeds].map((e, k) => { const d = el('span', { class: 'fact' }, e); d.style.setProperty('--petal', PETALS[k]); return d; }));
    const go = (this.go = () => dream ? this.h.onDreamOn?.() : this.h.onNext?.()), next = strip(dream ? 'dream on' : last ? 'tuck in' : 'next', this.tap(go, 'sew'), { tone: 'accent', icon: dream && W < 310 ? null : 'next', size: dream ? Math.min(20, (W - (land ? 44 : 40) - 150) / (W < 310 ? 6.2 : 8.3)) : 20, aria: dream ? 'dream on, another dream' : last ? 'tuck in' : 'next hole' }); next.dataset.first = '';
    const card = cloth(el('section', { class: 'card', 'aria-label': `${name}, ${say(touches, 'touch', 'touches')}, par ${par}, ${say(petals.filter(Boolean).length, 'petal')}` },
      el('div', { class: 'card-top' }, f, el('div', { class: 'card-words' }, put(name, { size: title, weight: 600 }), put(line, { size: 14.5, weight: 490, leading: 1.55 }))), facts,
      el('div', { class: 'card-row' }, button('again', 'play this hole again', this.tap(() => this.h.onAgain?.()), { size: 52 }), dream ? button('moon', 'good night, back to the title', this.tap(() => this.h.onTitle?.()), { size: 52 }) : button('quilt', 'quilt', this.tap(() => this.h.onQuilt?.()), { size: 52 }), next)), { r: 26, inset: 8, gold });
    const steps = [], step = (at, fn) => { const s = { fn }; steps.push(s); this.later(at, () => { if (!s.done) { s.done = true; fn(); } }); };    // everything the card does on arrival, so a tap can hurry it along
    const pair = dream?.streak > 1 && !dream.extra && (gold || isBest || dream.best === true), badge = (words, cls, tone, delay, turn) => { const b = tag(T(words, { size: pair ? 12.2 : larger(13), fix: true, weight: 600, label: words }), { tone }); b.classList.add(...cls.split(' ')); card.append(b); animate(b, [{ opacity: 0, transform: `scale(1.7) rotate(${turn * 2 + 1}deg)` }, { opacity: 1, transform: `rotate(${turn}deg)` }], { delay, ms: 420, keep: true }); };
    if (gold) { badge(isBest || dream?.best === true ? 'a new best' : 'gold thread', 'best gilded', 'accent', 1750, 4); f.classList.add('gilded'); f.prepend(svg('circle', { class: 'halo', r: 51, pathLength: 100 })); step(1650, () => { this.sound('unlock'); this.glint(f); }); }
    else if (isBest || dream?.best === true) badge('a new best', 'best', 'accent', 1150, 4);
    if (dream?.streak > 1 && !dream.extra) badge(`${dream.streak} nights running`, 'best nights', 'linen', 1300, -3);
    const post = button('picture', 'save a postcard', this.tap(() => this.h.onPicture?.()), { size: 50 }); post.classList.add('post'); card.append(post); enter(post, 'scale(.4) rotate(-30deg)', { delay: 480, ms: 520 });
    if (dream) { const b = button('book', 'the dream book', this.tap(() => this.toBook()), { size: 50 }); b.classList.add('post', 'shelf'); card.append(b); enter(b, 'scale(.4) rotate(-30deg)', { delay: 540, ms: 520 }); }
    const node = el('div', { class: 'result' + (land ? ' land' : '') + (low ? ' low' : '') }, card); card.style.width = W + 'px';
    if (newOutfit) {
      const k = newOutfit.index ?? 0, c = drawNod(el('canvas'), 44, k), s = cloth(el('button', { class: 'gift', type: 'button', 'aria-label': `new pyjamas, ${newOutfit.name}`, onclick: this.tap(() => this.h.onWardrobe?.()) }, c, el('span', { class: 'gift-words' }, T('new pyjamas', { size: 12, weight: 520, label: '' }), T(newOutfit.name, { size: 16, weight: 600, label: '' }))), { r: 20, inset: 6, tone: 'linen', tex: 'weave' });
      node.prepend(s); animate(s, [{ opacity: 0, transform: 'translateY(46px)' }, { opacity: 1, offset: 0.4 }, REST], { delay: 1300, ms: 620 }); step(1300, () => this.sound('unlock'));
    }
    this.coach(null); const live = `${name}. ${line}`; this.swap('result', node); this.live.textContent = live;
    enter(card, land ? 'translateX(90px) rotate(2deg)' : 'translateY(120px) rotate(-1.4deg)', { ms: 580 }); this.sound('open'); next.focus({ preventScroll: true });
    [0, 1, 2].forEach((k) => { if (!petals[k]) return; step(320 + k * 270, () => { f.querySelector(`[data-k="${k}"]`).classList.add('open'); facts.children[k].classList.add('lit'); this.sound('petal'); }); });
    const T0 = performance.now(), hurry = () => {                                     // a tap anywhere: straight to the finished card
      if (performance.now() - T0 < 120) return; removeEventListener('pointerdown', hurry, true); if (this.base !== node) return; const loud = this.sound; let one = false;
      this.sound = (k) => { if (!one) { one = true; loud.call(this, k); } }; try { for (const s of steps) if (!s.done) { s.done = true; s.fn(); } } finally { delete this.sound; }
      for (const a of node.getAnimations({ subtree: true })) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) try { a.finish(); } catch {}
    }; addEventListener('pointerdown', hurry, true); this.later(3200, () => removeEventListener('pointerdown', hurry, true));
  }
  glint(f) {                                                                        // a few gold stitches fly out from the flower, once
    if (calm.matches) return; const g = svg('g', { class: 'glints' }); f.append(g);
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU + 0.2, r = 58 + (k % 3) * 9, p = svg('path', { d: k % 2 ? 'M-4.5 0 L4.5 0' : 'M-4 0 L4 0 M0 -4 L0 4' }); g.append(p); p.animate([{ transform: `rotate(${a}rad) translate(34px) scale(.2)`, opacity: 0 }, { transform: `rotate(${a}rad) translate(${r}px) scale(1.25)`, opacity: 1, offset: 0.45 }, { transform: `rotate(${a}rad) translate(${r + 13}px) scale(.3)`, opacity: 0 }], { duration: 820, delay: (k % 3) * 60, easing: SETTLE, fill: 'both' }); }
    setTimeout(() => g.remove(), 1100);
  }

  pause({ hole = 0, name = '', dream = false } = {}) {
    if (this.screen === 'pause') return; const done = this.tap(() => { this.close(false); this.sound('close'); this.h.onResume?.(); }), one = has('big') && innerWidth < 480, flat = innerHeight < 480, row = (w, ic, fn, o) => this.row(w, ic, fn, { size: one ? 18.5 : has('big') && !flat ? 16 : innerWidth < 380 ? 13.4 : 14.5, ...o });
    const go = row('resume', 'play', done, { tone: 'accent', stitch: true, size: 18 }); go.dataset.first = '';
    const p = cloth(el('section', { class: 'panel pause rows' + (inApp() ? ' app' : '') + (one ? ' one' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'paused' }, el('header', { class: 'pause-head' }, dream ? icon('moon', 34) : T(String(hole + 1), { size: 30, weight: 600, label: '', stitched: true }), T(name || 'paused', { size: 18, weight: 580, width: 210 })),
      el('div', { class: 'pause-rows' }, go, row('start again', 'again', this.tap(() => { this.clear(); this.h.onRestart?.(); })), row('quilt', 'quilt', this.tap(() => this.h.onQuilt?.())), row('how to play', 'ask', this.tap(() => this.h.onHowTo?.())), row('comfort', 'sliders', this.tap(() => this.toComfort())), this.soundRow({ size: one ? 18.5 : has('big') && !flat ? 16 : innerWidth < 380 ? 13.4 : 14.5 }), row('title', 'house', this.tap(() => this.h.onTitle?.())), inApp() ? row('leave', 'door', this.tap(() => exitApp(), 'close'), { aria: 'leave the game' }) : null)), { r: 28, inset: 9 });
    const node = el('div', { class: 'sheet' }, el('div', { class: 'scrim', onclick: done }), p), s = this.open('pause', node); s.onClose = () => this.h.onResume?.();
  }

  wardrobe({ outfits = [], unlocked = [0], current = 0, petals = 0, onPick } = {}) {
    const mine = typeof unlocked === 'number' ? (i) => i < unlocked : typeof unlocked[0] === 'boolean' ? (i) => unlocked[i] : (i) => unlocked.includes(i) || (i > 11 && (Save.current?.nightCount ?? 0) >= capNights(i)), low = innerHeight < 480, land = wide(), size0 = low ? 66 : land && innerWidth > 1000 ? 104 : Math.min(92, (innerWidth - 84) / 3 - 10), grid = el('div', { class: 'nods', role: 'group', 'aria-label': 'pyjamas' }), caps = el('div', { class: 'nods caps', role: 'group', 'aria-label': 'dream caps' }), slept = Save.current?.nightCount ?? 0, all = [];
    outfits.forEach((o, i) => {
      const name = o.name || o, on = mine(i), cap = i > 11, need = cap ? capNights(i) : o.petals ?? outfitCost(i), size = cap && land ? (low ? 60 : 80) : size0; let face;
      if (on) face = drawNod(el('canvas'), size, i, { asleep: true }); else { face = el('span', { class: 'nod-locked' + (cap ? ' night' : '') }, cap ? icon('moon', size * 0.36) : flower(size * 0.32, [true, true, true], { bare: false }), T(String(need), { size: size * 0.2, weight: 600, label: '' })); face.style.width = face.style.height = size * 0.88 + 'px'; face.style.margin = size * 0.06 + 'px'; const hint = drawNod(el('canvas'), size * 0.88, i, { asleep: true }); hint.style.cssText += ';position:absolute;left:0;top:0;opacity:.3;pointer-events:none'; face.style.position = 'relative'; face.prepend(hint); }
      const words = T(on ? name : cap ? (need === 1 ? 'night' : 'nights') : ' ', { fix: true, size: (low ? (cap ? 10 : 11) : innerWidth < 400 ? 11.2 : 12) * (has('big') && !low ? 1.1 : 1), weight: 560, label: '', align: 'center', leading: 1.45, width: cap && land ? size + (low ? 8 : 14) : Math.max(size + 22, 96) }), b = el('button', { class: 'nod' + (on ? '' : ' locked'), type: 'button', 'aria-label': on ? name : `${name}, needs ${say(need, cap ? 'night' : 'petal')}` }, svg('svg', { class: 'nod-ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' }, svg('circle', { class: 'nod-seat', cx: 50, cy: 50, r: 49.5 }), svg('circle', { class: 'nod-sew', cx: 50, cy: 50, r: 49.5, pathLength: 96 })), face, words); b.style.setProperty('--n', size + 'px');
      b.onclick = () => { if (!on) { this.sound('tap'); animate(face, [{ transform: 'none' }, { transform: 'translateX(-4px) rotate(-4deg)', offset: 0.25 }, { transform: 'translateX(4px) rotate(4deg)', offset: 0.6 }, { transform: 'none' }], { ms: 340 }); const left = need - (cap ? slept : petals); this.toast(cap ? `finish ${left} more ${left === 1 ? 'dream' : 'dreams'} for ${name}` : `${left} more ${left === 1 ? 'petal' : 'petals'} for ${name}`); return; } this.sound('sew'); mark(i); animate(face, [{ transform: 'none' }, { transform: 'scale(1.1, .88) translateY(5px)', offset: 0.22 }, { transform: 'scale(.94, 1.08) translateY(-9px)', offset: 0.5 }, { transform: 'none' }], { ms: 620 }); (onPick || this.h.onOutfit)?.(i); };
      all.push(b); (cap ? caps : grid).append(b); enter(b, 'translateY(24px) scale(.8)', { delay: 120 + Math.min(i, 12) * 32, ms: 600 });
    });
    const mark = (k) => all.forEach((b, i) => { b.classList.toggle('on', i === k); b.setAttribute('aria-pressed', i === k); }); mark(current); if (all[current]) all[current].dataset.first = '';
    const p = cloth(el('section', { class: 'panel wardrobe' + (land ? ' land' : '') + (low ? ' low' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'pyjamas' }, el('header', {}, T('pyjamas', { size: low ? 19 : 24, weight: 600 }), this.purse(petals), button('close', 'close', () => this.close())), el('div', { class: 'nods-roll' }, grid, caps.children.length ? el('h2', { class: 'caps-head' }, icon('moon', 24), T('dream caps', { size: low ? 15 : 18, weight: 600 })) : null, caps.children.length ? caps : null)), { r: 30, inset: 9 });
    const s = this.open('wardrobe', el('div', { class: 'sheet' }, el('div', { class: 'scrim', onclick: () => this.close() }), p)); this.keys(all, () => (land ? 6 : 3)); if (current > 11) all[current]?.scrollIntoView({ block: 'center' }); return s;
  }
  purse(n) { const e = el('span', { class: 'purse', role: 'img', 'aria-label': say(n, 'petal') }, flower(26, [true, true, true], { bare: false }), T(String(n), { size: 18, weight: 600, label: '' })); return e; }

  // ----- comfort -----
  applyComfort(c) {
    const was = has('big'); for (const k of ['calm', 'left', 'big']) html.classList.toggle(k, !!c?.[k]);
    if (was !== has('big') && this.baseName === 'hud' && this.count) { const c = this.count, t = tally(c.par); c.holder.replaceChild(t.box, c.box); t.set(c.at || 0, true); this.count = { ...c, box: t.box, set: t.set }; }   // the counter on the lawn behind the sheet grows too
  }
  /** The postcard he just made, held up for a moment so it is plain that the button worked. words: what became of it. */
  postcard(url, words) {
    this.card?.remove(); const shot = url ? el('img', { src: url, alt: 'your postcard' }) : null, t = tag(T(words, { fix: true, size: Math.min(larger(15), (innerWidth - 60) / words.length / 0.72), weight: 600, label: '' }), { r: 6 }), c = (this.card = el('button', { class: 'sent' + (url ? '' : ' bare'), type: 'button', 'aria-label': `${words}. put it away` }, shot, t));
    const away = () => { if (this.card === c) this.card = null; if (c.isConnected) leave(c, 'translate(-50%, -40px)', 240); }; c.onclick = away; this.base.append(c); this.live.textContent = words;
    animate(c, [{ opacity: 0, transform: 'translate(-50%, 60px) scale(.7) rotate(5deg)' }, { opacity: 1, transform: 'translate(-50%, 0) rotate(-2deg)' }], { ms: 460, keep: true }); this.later(4200, away);
  }
  setComfort(c) { this.applyComfort(c); }
  /** onChange(name, on): 'sound' | 'buzz' | 'calm' | 'left' | 'big'. Sound also goes through h.onMute, as it does everywhere else. */
  comfort({ comfort = {}, muted, onChange, onClose } = {}) {
    if (this.screen === 'comfort') return; if (muted != null) this.muted = muted; const now = { buzz: true, calm: false, left: false, big: false, ...comfort, sound: !this.muted }, rows = el('div', { class: 'switches' }), flat = innerHeight < 480, room = flat ? (Math.min(680, innerWidth - 28) - 53) / 2 : Math.min(370, innerWidth - 28) - 40; let s, fresh = false;
    const draw = () => rows.replaceChildren(...[['sound', 'sound'], ['buzz', 'touch buzz'], ['calm', 'gentle motion'], ['left', 'buttons on the left'], ['big', 'bigger words']].map(([k, words]) => {
      const b = cloth(el('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': now[k], 'aria-label': words }, T(words, { size: Math.min(has('big') ? 18 : 16, (room - 102) / 12.9), fix: true, weight: 560, label: '' }), svg('svg', { class: 'toggle', width: 62, height: 36, viewBox: '0 0 62 36', 'aria-hidden': 'true' }, svg('rect', { class: 'track', x: 2, y: 5, width: 58, height: 26, rx: 13 }), svg('rect', { class: 'track-sew', x: 6, y: 9, width: 50, height: 18, rx: 9 }), svg('g', { class: 'knob' }, svg('circle', { class: 'knob-side', cx: 17, cy: 19.6, r: 14.6 }), svg('circle', { class: 'knob-face', cx: 17, cy: 18, r: 14.6 }), svg('circle', { cx: 17, cy: 18, r: 14.6, fill: 'url(#sg-felt)' }), svg('path', { class: 'knob-sew off', d: 'M12.6 13.6 L21.4 22.4 M21.4 13.6 L12.6 22.4' }), svg('path', { class: 'knob-sew on', d: 'M10.8 18.6 L15.2 23 L23.4 13.2' })))), { r: 18, stitch: false });
      b.dataset.k = k; b.onclick = () => { now[k] = !now[k]; b.setAttribute('aria-checked', now[k]); if (k === 'sound') this.toggleMute(!now[k]); else this.sound('tap'); this.applyComfort(now); onChange?.(k, now[k]); if (k === 'big') { draw(); rows.querySelector('[data-k=big]').focus({ preventScroll: true }); fresh = !fresh; } };
      return b;
    })); draw();
    const p = cloth(el('section', { class: 'panel comfort', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'comfort' }, el('header', { class: 'pause-head' }, icon('sliders', 32), T('comfort', { size: 23, weight: 600 }), button('close', 'close', () => this.close())), rows), { r: 28, inset: 9 });
    s = this.open('comfort', el('div', { class: 'sheet' }, el('div', { class: 'scrim', onclick: () => this.close() }), p)); s.onClose = () => { if (fresh && this.baseName === 'title') this.again?.(); (onClose || this.h.onClose)?.(); }; return s;
  }

  // ----- the dream book -----
  /** today: 'YYYY-MM-DD'. nights: save.nights(). A month to a page, back to the first one. */
  book({ today, nights = Save.current?.nights() || {}, count = Object.keys(nights).length, streak = 0, onPick, onClose } = {}) {
    if (this.screen === 'book') this.close(false); const FIRST = '2026-12', cut = (k) => k.slice(0, 7).split('-').map(Number), pad = (n) => String(n).padStart(2, '0'), last = today.slice(0, 7) < FIRST ? FIRST : today.slice(0, 7); let page = last, cells = [], sheet = null;
    const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], turn = (d) => { const [y, m] = cut(page), t = y * 12 + m - 1 + d, k = `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; return k < FIRST || k > last ? null : k; };
    const pick = (key, b) => { if (this.picking) return; this.picking = true; this.sound('tap'); b.classList.add('picked'); setTimeout(() => { this.picking = false; if (this.screen === 'book') (onPick || this.h.onNight)?.(key); }, 200); }; this.picking = false;
    const title = el('span', { class: 'month' }), back = button('prev', 'the month before', () => go(-1), { size: 46 }), on = button('after', 'the month after', () => go(1), { size: 46 }), leafs = el('div', { class: 'leafs' });
    const go = (d) => { const k = turn(d); if (!k) return; page = k; this.sound('sew'); draw(d); };
    const NIGHTS = ['#3b487f', '#4a4283', '#2f5277', '#554579', '#35466b'], STAR = 'M24 7.5 L28.6 17.6 L39.6 18.8 L31.4 26.2 L33.7 37 L24 31.5 L14.3 37 L16.6 26.2 L8.4 18.8 L19.4 17.6 Z', MOON = 'M27 8 C16 8 9.5 15.6 9.5 24.4 C9.5 33.4 16.8 40 25.4 40 C32 40 37.4 36 39.2 30 C31.4 32.2 22 27.2 22 18.4 C22 13.8 24 10.4 27 8 Z';
    const patch = (key, day) => {
      const n = nights[key], state = n ? 'done' : key === today ? 'tonight' : key < today ? 'open' : 'ahead', R = dice(day * 37 + cut(key)[1] * 11 + cut(key)[0]), shape = R() < 0.42 ? MOON : STAR, tilt = shape === STAR ? (R() - 0.5) * 24 : (R() - 0.5) * 12, s = svg('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true' });
      s.append(svg('rect', { class: 'np-side', x: 1, y: 2.6, width: 46, height: 45, rx: 6 }), svg('rect', { class: 'np-face', x: 1, y: 1, width: 46, height: 45, rx: 6, ...(n ? { style: `fill:${NIGHTS[R() * NIGHTS.length | 0]}` } : {}) }), svg('rect', { x: 1, y: 1, width: 46, height: 45, rx: 6, fill: `url(#sg-${n ? 'felt' : 'weave'})` }));
      if (n?.gold) s.append(svg('rect', { class: 'np-satin', x: 3, y: 3, width: 42, height: 41, rx: 4.5 }), svg('rect', { class: 'np-whip', x: 3, y: 3, width: 42, height: 41, rx: 4.5 })); else if (state !== 'ahead') s.append(svg('rect', { class: 'np-sew', x: 4.6, y: 4.4, width: 38.8, height: 38, rx: 3.6 }));
      if (n) s.append(svg('g', { transform: `rotate(${n1(tilt)} 24 24)` }, svg('path', { class: 'np-dip', d: shape }), svg('path', { class: 'np-star' + (n.gold ? ' gold' : ''), d: shape }), svg('path', { d: shape, fill: 'url(#sg-felt)' })));
      else if (state === 'tonight') s.append(svg('path', { class: 'np-dip', d: MOON }), svg('path', { class: 'np-star', d: MOON }), svg('path', { d: MOON, fill: 'url(#sg-felt)' }), svg('path', { class: 'np-face-line', d: 'M14.2 24.4 L14.4 26 M20.6 29.6 L20.8 31.2 M15.6 31 Q16.8 33 18.6 32.4' }));
      const say1 = `${day} ${MONTHS[cut(key)[1] - 1]}, ${n ? `dreamt in ${n.best}${n.gold ? ', gold thread' : ''}` : state === 'tonight' ? 'tonight' : state === 'open' ? 'still here to dream' : 'not yet'}`, b = el('button', { class: `np ${state}${key === today ? ' today' : ''}`, type: 'button', 'aria-label': say1 }, s);
      if (!n && state !== 'tonight') b.append(T(String(day), { size: 14, weight: 580, label: '' })); if (state === 'ahead') b.setAttribute('aria-disabled', 'true'); else b.onclick = () => pick(key, b); if (key === today) b.dataset.first = ''; return b;
    };
    const draw = (dir) => {
      const [y, m] = cut(page), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m, 0)).getUTCDate(), old = sheet; sheet = el('div', { class: 'leaf', role: 'group', 'aria-label': `${MONTHS[m - 1]} ${y}` });
      for (const w of 'mtwtfss') sheet.append(el('span', { class: 'dow', 'aria-hidden': 'true' }, T(w, { size: 13, weight: 560, label: '' }))); cells = []; for (let d = 1; d <= days; d++) { const b = patch(`${page}-${pad(d)}`, d); if (d === 1) b.style.gridColumnStart = lead + 1; cells.push(b); sheet.append(b); }
      title.replaceChildren(T(`${MONTHS[m - 1]} ${y}`, { size: innerHeight < 520 ? 16.5 : 19, fix: true, weight: 600 })); for (const [b, d] of [[back, -1], [on, 1]]) { const none = !turn(d); b.disabled = none; b.classList.toggle('spent', none); }
      this.keys(cells, () => 7); if (old) { leave(old, `translateX(${dir * -60}px)`, 200); old.classList.add('gone'); } leafs.append(sheet); if (dir) enter(sheet, `translateX(${dir * 90}px) rotate(${dir * 1.5}deg)`, { ms: 460 }); this.live.textContent = `${MONTHS[m - 1]} ${y}`;
    }; draw(0);
    const next = nextCap(count), foot = el('div', { class: 'book-foot' }); if (next) foot.append(drawNod(el('canvas'), 76, next.index), el('span', { class: 'book-next' }, T(this.capName(next.index), { size: 17, weight: 600, label: '' }), T(next.left === 1 ? 'one more night' : `${next.left} more nights`, { size: 14, weight: 520, label: '' }))); else foot.append(drawNod(el('canvas'), 76, 19), el('span', { class: 'book-next' }, T('every cap is yours', { size: 17, weight: 600, label: '' })));
    foot.setAttribute('role', 'img'); foot.setAttribute('aria-label', next ? `${this.capName(next.index)}, ${say(next.left, 'more night', 'more nights')}` : 'every cap is yours');
    const sum = el('span', { class: 'book-sum' }, count ? T(say(count, 'night'), { size: 15, weight: 560 }) : null, streak > 1 ? T(`${streak} running`, { size: 15, weight: 520 }) : null), shut = button('close', 'close', () => this.close(), { size: 48 }); shut.classList.add('quilt-close');
    const node = el('div', { class: 'cover book', role: 'dialog', 'aria-modal': 'true', 'aria-label': `the dream book, ${say(count, 'night')}` }, el('div', { class: 'book-roll' }, el('div', { class: 'book-in' }, el('header', { class: 'book-head' }, T('the dream book', { size: 25, weight: 600, stitched: true }), sum), el('div', { class: 'book-page' }, el('div', { class: 'book-turn' }, back, title, on), leafs), foot)), shut);
    let sx = null, sy = 0; leafs.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; }); node.addEventListener('pointerup', (e) => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) { this.picking = true; setTimeout(() => (this.picking = false), 60); go(dx < 0 ? 1 : -1); } });
    const s = this.open('book', node, { from: 'translateY(9%) scale(1.02)' }); s.onClose = onClose || null; return s;
  }
  capName(i) { return CAP_NAMES[i - 12] || 'a new cap'; }

  // ----- the quilt -----
  quilt({ progress = [], current = 0, onPick, justSewn = null, onDone = null, golds } = {}) {
    if (this.screen === 'quilt') this.close(false);
    const list = Array.from({ length: COUNT }, (_, i) => progress[i] || null), far = unlockedHoles(list), save = Save.current, isGold = (i) => !!list[i] && list[i].best < (HOLES[i]?.par ?? 0), late = (save?.unsewn?.() || []).filter((i) => list[i]), fresh = justSewn != null ? [...late.filter((i) => i !== justSewn), justSewn] : late, done = list.filter(Boolean).length, sum = list.reduce((s, p) => s + (p ? p.petals.filter(Boolean).length : 0), 0);
    const node = el('div', { class: 'cover quilt', role: 'dialog', 'aria-modal': 'true', 'aria-label': `the quilt, ${done} of ${COUNT} patches` }), roll = el('div', { class: 'quilt-roll' }), cloth0 = el('div', { class: 'quilt-cloth' }), cells = [];
    const pick = (i, b) => { if (this.picking) return; this.picking = true; this.sound('tap'); b.classList.add('picked'); this.later(230, () => { this.picking = false; if (this.screen === 'quilt') (onPick || this.h.onPick)?.(i); }); };
    const head = el('header', { class: 'quilt-head' }, el('span', { class: 'quilt-name' }, T('the quilt', { size: 26, weight: 600, stitched: true })), el('span', { class: 'quilt-sum' }, T(`${done} of ${COUNT}`, { size: 14, weight: 540, label: '' }), this.purse(sum), (golds ??= list.filter((_, i) => isGold(i)).length) ? el('span', { class: 'purse', role: 'img', 'aria-label': say(golds, 'gold hem') }, svg('svg', { class: 'hem-mark', width: 21, height: 21, viewBox: '0 0 21 21' }, svg('rect', { x: 3, y: 3, width: 15, height: 15, rx: 2.5 }), svg('rect', { x: 3, y: 3, width: 15, height: 15, rx: 2.5 })), T(String(golds), { size: 18, weight: 600, label: '' })) : null));
    cloth0.append(head);
    ['morning', 'afternoon', 'evening'].forEach((word, k) => {
      const nine = el('section', { class: 'nine n' + k, 'aria-label': word }, el('h2', {}, T(word, { size: 17, weight: 580 }))), grid = el('div', { class: 'patches' });
      for (let i = k * 9; i < k * 9 + 9; i++) {
        const p = list[i], state = p ? 'done' : i < far ? 'open' : 'locked', name = HOLES[i]?.name || '', b = el('button', { class: `patch ${state}`, type: 'button', 'aria-label': `hole ${i + 1}, ${state === 'locked' ? 'locked' : `${name}, par ${HOLES[i]?.par}${p ? `, best ${p.best}${isGold(i) ? ', gold thread' : ''}, ${say(p.petals.filter(Boolean).length, 'petal')}` : ''}`}` }, el('canvas'));
        b.style.setProperty('--tilt', ((dice(i + 50)() - 0.5) * 1.1).toFixed(2) + 'deg');
        if (p) { const f = flower(27, p.petals, { bare: false }); b.append(f); } if (i === current && state !== 'locked') { b.classList.add('here'); b.append(svg('svg', { class: 'here-ring', 'aria-hidden': 'true' }, svg('rect', { x: 0, y: 0, width: '100%', height: '100%', rx: 7 }))); }
        if (state !== 'locked') { const t = tag(T(name, { size: 12, weight: 580, label: '' })); t.classList.add('patch-tag'); b.append(t); b.onclick = () => pick(i, b); } else { b.setAttribute('aria-disabled', 'true'); b.onclick = () => animate(b, [{ transform: 'none' }, { transform: 'scale(.97) rotate(.8deg)', offset: 0.4 }, { transform: 'none' }], { ms: 320 }); }
        if (i === current) b.dataset.first = ''; grid.append(b); cells.push({ b, i, state, canvas: b.firstChild, gold: isGold(i) });
      }
      const seams = svg('svg', { class: 'seams', 'aria-hidden': 'true' }, svg('path', { class: 'dip' }), svg('path', { class: 'sew' })); grid.prepend(seams); nine.append(grid); cloth0.append(nine);
    });
    cloth0.append(el('div', { class: 'quilt-hem' })); roll.append(cloth0); node.append(roll);
    if (!onDone) { const c = button('close', 'close', () => this.close(), { size: 50 }); c.classList.add('quilt-close'); node.append(c); }
    this.picking = false; const s = this.open('quilt', node, { from: 'translateY(9%) scale(1.02)' }); s.stop = () => { s.dead = true; };
    s.fit = () => {                                                                 // size the patches to the screen, then paint them a few at a time
      const W = roll.clientWidth, H = roll.clientHeight, low = H < 480, land = W > H * 1.05; node.classList.toggle('land', land); node.classList.toggle('low', low); const cs = getComputedStyle(cloth0), pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight); let w, h;
      if (land) { const gap = low ? 7 : 11, side = low ? 34 : 46; w = Math.min(154, Math.floor((W - pad - side - gap * 8 - (low ? 20 : 44)) / 9)); const headH = head.offsetHeight + (low ? 36 : 84); h = clamp(Math.floor((H - headH) / 3), Math.round(w * 0.98), Math.round(w * 1.62)); } else { const gap = 10; w = Math.min(176, Math.floor((W - pad - 24 - gap * 2) / 3)); h = Math.round(w * 1.34); }
      node.style.setProperty('--pw', w + 'px'); node.style.setProperty('--ph', h + 'px'); s.w = w; s.h = h;
      const gap = land ? (low ? 7 : 11) : 10, cols = land ? 9 : 3, rows = 9 / cols, gw = cols * (w + gap) - gap, gh = rows * (h + gap) - gap; let d = ''; for (let c = 0; c <= cols; c++) d += `M${n1(c * (w + gap) - gap / 2)} ${-gap / 2}V${gh + gap / 2}`; for (let c = 0; c <= rows; c++) d += `M${-gap / 2} ${n1(c * (h + gap) - gap / 2)}H${gw + gap / 2}`; for (const p of node.querySelectorAll('.seams path')) p.setAttribute('d', d);
      const order = [...cells].sort((a, b) => Math.abs(a.i - current) - Math.abs(b.i - current)); let k = 0; const job = (s.job = {});
      const paint = () => { if (s.dead || s.job !== job) return; const t = performance.now(); while (k < order.length && performance.now() - t < 9) { const c = order[k++]; drawPatch(c.canvas, c.i, { w, h, state: c.waiting ? 'open' : c.state, gold: c.gold }); c.b.dataset.bloom = c.canvas.dataset.bloom || 'tr'; if (!c.canvas.classList.contains('ready')) c.canvas.classList.add('ready'); } if (k < order.length) requestAnimationFrame(paint); }; paint();
    };
    for (const i of fresh) { const c = cells[i]; if (c) { c.waiting = true; c.b.classList.add('waiting'); } }
    s.fit(); const focus = cells[justSewn ?? fresh.at(-1) ?? current]; if (focus) { const r = focus.b.getBoundingClientRect(), q = roll.getBoundingClientRect(); roll.scrollTop += r.top - q.top - (q.height - r.height) / 2; }
    this.keys(cells.map((c) => c.b), () => (node.classList.contains('land') ? 9 : 3));
    if (fresh.length) this.sewAll(s, cells, fresh, () => { save?.markSewn?.(fresh); if (!onDone || s.dead) return; const n = strip('next', this.tap(() => onDone(), 'sew'), { tone: 'accent', icon: 'next', size: 20, aria: 'next hole' }); n.classList.add('quilt-next'); node.append(n); enter(n, 'translate(-50%, 70px)', { ms: 700 }); n.animate([{ transform: 'translate(-50%, 70px)' }, { transform: 'translate(-50%, 0)' }], { duration: 700, easing: SPRING, fill: 'backwards' }); n.focus({ preventScroll: true }); });
    else if (onDone) onDone();
  }
  async sewAll(s, cells, fresh, then) {
    const rest = (ms) => new Promise((r) => setTimeout(r, ms)); await rest(650);
    for (const i of fresh.slice(0, -1)) { if (s.dead) return; this.sewOn(s, cells[i], true); await rest(calm.matches ? 60 : 190); }
    if (!s.dead) await this.sewOn(s, cells[fresh.at(-1)], false); if (!s.dead) then();
  }
  async sewOn(s, c, quick) {                                                        // the patch floats down, a needle runs round it, the wadding puffs up
    const { w, h } = s, { b, canvas, i, gold } = c, yarn = gold ? '#f0b53a' : dayCloth(i / 26).thread, done = () => { c.waiting = false; b.classList.remove('waiting'); };
    if (calm.matches) { done(); drawPatch(canvas, i, { w, h, gold }); this.sound('sew'); return; }
    const fly = el('canvas', { class: 'fly' }); drawPatch(fly, i, { w, h, seam: false }); b.classList.add('sewing'); b.append(fly);
    await fly.animate([{ opacity: 0, transform: 'translate(12px, 90px) rotate(-13deg) scale(1.5)' }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'rotate(-1.6deg) scale(1.03)' }], { duration: quick ? 460 : 820, easing: SETTLE, fill: 'both' }).finished; if (s.dead) return;
    this.sound('sew');
    if (!quick) {
      const p = rim(w - 8.4, h - 8.4, 3), n = Math.round(p.len / 7.4), over = svg('svg', { class: 'needlework', viewBox: `0 0 ${w} ${h}` }), dip = svg('path', { class: 'dip' }), sew = svg('path', { class: 'sew', style: `stroke:${yarn}` }), tail = svg('path', { class: 'tail', stroke: yarn }), needle = svg('g', { class: 'needle' }, svg('path', { d: 'M0 0 L25 -1.7 C29.5 -1.8 29.5 1.8 25 1.7 Z' }), svg('path', { class: 'needle-eye', d: 'M20.5 0 L25.5 0' }));
      over.append(dip, sew, tail, needle); b.append(over); const at = (d) => { const q = p.at(d); return [q[0] + 4.2, q[1] + 4.2, Math.atan2(q[2], -q[3])]; }, T0 = performance.now(), D = 2300; let heard = 0;
      await new Promise((ok) => { const tick = (now) => {
        if (s.dead) return ok(); const f = clamp((now - T0) / D, 0, 1), e = f < 0.5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f), k = e * n, m = Math.floor(k), u = k - m; let d = ''; for (let j = 0; j < m; j++) { const a = at(j / n * p.len), z = at((j + 0.48) / n * p.len); d += `M${n1(a[0])} ${n1(a[1])}L${n1(z[0])} ${n1(z[1])}`; }
        dip.setAttribute('d', d); sew.setAttribute('d', d); const tip = at((m + u) / n * p.len), hop = Math.sin(u * Math.PI) * 5, last = at(Math.max(0, m - 0.5) / n * p.len), nx = Math.sin(tip[2]), ny = -Math.cos(tip[2]), X = tip[0] + nx * hop, Y = tip[1] + ny * hop, a = tip[2] + Math.PI + (0.5 - u) * 0.5, ex = X + Math.cos(a) * 31, ey = Y + Math.sin(a) * 31;
        needle.setAttribute('transform', `translate(${n1(X)} ${n1(Y)}) rotate(${n1(a * 57.3)}) scale(1.35)`); tail.setAttribute('d', `M${n1(last[0])} ${n1(last[1])}Q${n1((last[0] + ex) / 2 + nx * 14)} ${n1((last[1] + ey) / 2 + ny * 14)} ${n1(ex)} ${n1(ey)}`);
        if (f * 5 > heard + 1 && heard < 4) { heard++; this.sound('sew'); } if (f < 1) requestAnimationFrame(tick); else ok();
      }; requestAnimationFrame(tick); }); if (s.dead) return;
      const off = needle.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); tail.remove(); await off.finished; over.remove();
    }
    if (s.dead) return; done(); drawPatch(canvas, i, { w: s.w, h: s.h, gold }); fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => fly.remove());
    const petals = [...b.querySelectorAll('.petal')]; petals.forEach((e, k) => { e.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 480, delay: 160 + k * (quick ? 60 : 190), easing: SPRING, fill: 'backwards' }); if (!quick) setTimeout(() => !s.dead && this.sound('petal'), 160 + k * 190); });
    await b.animate([{ transform: 'rotate(-1.6deg) scale(1.03)' }, { transform: 'scale(.955)', offset: 0.28 }, { transform: 'none' }], { duration: quick ? 420 : 680, easing: SETTLE }).finished; b.classList.remove('sewing'); if (!quick) await new Promise((r) => setTimeout(r, 420));
  }

  finale({ progress = [], petals = 0 } = {}) {
    const land = wide(), low = innerHeight < 480, W = innerWidth, H = innerHeight, list = Array.from({ length: COUNT }, (_, i) => progress[i] || null), cols = land ? 9 : 3, bw = land ? Math.min(W * (low ? 0.5 : 0.62), 860) : Math.min(W - 56, 420), pw = Math.floor((bw - 20) / cols), ph = Math.max(20, Math.floor(Math.min(land ? pw * 1.35 : pw * 0.5, (H * (land ? 0.5 : 0.46)) / (27 / cols)))), size = low ? 108 : land ? 168 : 150;
    const nod = drawNod(el('canvas', { class: 'bed-nod' }), size, Save.current?.outfit ?? 0, { asleep: true }), grid = el('div', { class: 'bed-patches' }); list.forEach((_, i) => { const c = el('canvas'); drawPatch(c, i, { w: pw, h: ph, rot: !land, number: false, gold: !!list[i] && list[i].best < HOLES[i].par }); c.style.width = pw + 'px'; c.style.height = ph + 'px'; grid.append(c); });
    grid.style.gridTemplateColumns = `repeat(${cols}, ${pw}px)`; const quilt = el('div', { class: 'bed-quilt' }, el('div', { class: 'bed-fold' }), grid), bed = el('div', { class: 'bed', 'aria-hidden': 'true' }, el('div', { class: 'bed-pillow' }), nod, quilt); bed.style.width = pw * cols + 20 + 'px';
    const room = land && low ? W * 0.36 : Math.min(W - 48, 560), a = T('twenty-seven patches, one sleepy ball.', { size: low ? 17 : 22, weight: 560, align: 'center', width: room }), z = T('sleep well, nod.', { size: low ? 14 : 17, weight: 500, align: 'center' }), all = petals >= COUNT * 3 ? this.purse(petals) : null, row = el('div', { class: 'finale-row' }, button('quilt', 'quilt', this.tap(() => this.h.onQuilt?.()), { size: 56 }), strip('good night', this.tap(() => this.h.onTitle?.()), { tone: 'accent', size: 18, aria: 'good night, back to the title' })); row.lastChild.dataset.first = '';
    const node = el('div', { class: 'cover finale' + (land ? ' land' : '') + (low ? ' low' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'all twenty-seven holes are home' }, el('div', { class: 'flies', 'aria-hidden': 'true' }, ...Array.from({ length: 16 }, (_, k) => { const R = dice(k * 77 + 3), f = el('i'); f.style.cssText = `left:${n1(R() * 100)}%;top:${n1(R() * 100)}%;animation-delay:${n1(-R() * 9)}s;animation-duration:${n1(5 + R() * 6)}s`; return f; })), bed, el('div', { class: 'finale-words' }, a, z, all, row));
    const s = this.open('finale', node, { from: 'none' }); s.onClose = () => this.h.onTitle?.(); animate(nod, [{ opacity: 0, transform: 'translate(-50%, -70px)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'translate(-50%, 0)' }], { delay: 300, ms: 900 }); animate(quilt, [{ transform: 'translateY(120%) rotate(2deg)' }, { transform: 'none' }], { delay: 1000, ms: 1300, ease: SETTLE }); [a, z, row].forEach((e, k) => enter(e, 'translateY(20px)', { delay: 2100 + k * 450, ms: 700 })); this.later(1100, () => this.sound('close')); this.later(2300, () => this.sound('unlock'));
  }

  // ----- small things -----
  toast(text, ms = 2600) {
    if (this.note) leave(this.note, 'translate(-50%, -16px)', 180); const n = (this.note = cloth(el('div', { class: 'toast', role: 'status' }, T(text, { size: 14.5, weight: 540, align: 'center', width: Math.min(innerWidth - 80, 380) })), { r: 16, inset: 6, tone: 'linen', tex: 'weave' })); this.root.append(n);
    animate(n, [{ opacity: 0, transform: 'translate(-50%, -34px)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'translate(-50%, 0)' }], { ms: 620 }); setTimeout(() => { if (this.note === n) this.note = null; leave(n, 'translate(-50%, -30px)', 320); }, ms);
  }
  coach(kind, { x = 0, y = 0, dx = 0, dy = 0, hop = null, say = '' } = {}) {
    if (this.guide) { const g = this.guide; this.guide = null; g.animate([{ opacity: getComputedStyle(g).opacity }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.then(() => g.remove()); } if (!kind) return;
    const L = Math.hypot(dx, dy), pull = (kind === 'pull' || kind === 'back') && L > 1, ring = (c) => svg('circle', { class: 'ring ' + c, r: 34, pathLength: 88 });
    const s = svg('svg', { width: 1, height: 1, class: 'coach-art' }, ring('r1'), ring('r2')); if (pull) s.append(svg('path', { class: 'trail', d: `M0 0 L${n1(dx)} ${n1(dy)}`, pathLength: 100 }), svg('path', { class: 'trail-sew', d: `M0 0 L${n1(dx)} ${n1(dy)}` }));
    if (hop) { const d = 'M' + hop.map((p) => p.map(n1).join(' ')).join(' L'), [a, z] = [hop[0], hop.at(-1)], spot = (p, c) => svg('ellipse', { class: 'hop-spot ' + c, cx: n1(p[0]), cy: n1(p[1]), rx: 21, ry: 13 }); s.append(spot(a, 'up'), spot(z, 'down'), svg('path', { class: 'hop-back', d }), svg('path', { class: 'hop-sew', d }), svg('circle', { class: 'hop-ball', r: 9, style: `offset-path:path("${d}")` })); }
    s.append(svg('g', { class: 'finger' }, svg('g', { transform: 'rotate(-24)' }, svg('path', { class: 'finger-body', d: 'M-17 4 C-17 -8 -10 -16 0 -16 C10 -16 17 -8 17 4 L20 92 L-20 92 Z', fill: 'url(#sg-finger)' }), svg('path', { class: 'finger-line', d: 'M-18.6 58 L-17 4 C-17 -8 -10 -16 0 -16 C10 -16 17 -8 17 4 L18.6 58', stroke: 'url(#sg-finger-line)' }), svg('path', { class: 'finger-nail', d: 'M-8.6 3 C-9 -5.4 -5.4 -10.6 0 -10.6 C5.4 -10.6 9 -5.4 8.6 3 C5 6 -5 6 -8.6 3 Z' }))));
    const fade = (id, a, b) => svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 0, y2: 90 }, svg('stop', { offset: '.2', class: a }), svg('stop', { offset: '.95', class: b })); s.prepend(svg('defs', {}, fade('sg-finger', 'fa', 'fb'), fade('sg-finger-line', 'la', 'lb')));
    const g = (this.guide = el('div', { class: 'coach ' + (pull ? 'pull' : 'press'), 'aria-hidden': 'true' }, s)); g.style.cssText = `left:${x}px;top:${y}px;--dx:${n1(dx)}px;--dy:${n1(dy)}px`; this.under.append(g);
    if (hop && say) { const t = tag(T(say, { size: 15, weight: 580, label: '' }), { r: 6 }), w = () => t.offsetWidth / 2 + 14; t.classList.add('coach-word'); g.append(t); const m = hop[0], side = x + m[0] + 60 + w() * 2 < innerWidth ? 1 : -1; t.style.left = clamp(x + m[0] + side * (34 + w()), w(), innerWidth - w()) - x + 'px'; t.style.top = m[1] + 20 + 'px'; this.live.textContent = say; }
    if (kind === 'back') { const t = tag(T('pull him along', { size: 15, weight: 580, label: '' }), { r: 6 }); t.classList.add('coach-word'); g.append(t); const w = t.offsetWidth / 2 + 16, up = y + Math.min(0, dy) - 62; t.style.left = clamp(x + dx / 2, w, innerWidth - w) - x + 'px'; t.style.top = (up > 130 ? up : Math.min(innerHeight - 60, y + Math.max(0, dy) + 104)) - y + 'px'; this.live.textContent = 'pull him along'; }
  }
  soundButton(size) { const b = button(this.muted ? 'mute' : 'sound', 'sound', () => this.toggleMute(), { size }); b.dataset.sound = 'btn'; b.setAttribute('aria-pressed', !this.muted); return b; }
  toggleMute(to = !this.muted) {
    this.muted = !!to; const name = this.muted ? 'mute' : 'sound';
    for (const b of this.root.querySelectorAll('[data-sound]')) { if (b.dataset.sound === 'btn') { b.setAttribute('aria-pressed', !this.muted); b.querySelector('.icon').replaceWith(thread(name, 'fresh')); } else { const w = this.muted ? 'sound off' : 'sound on'; b.setAttribute('aria-label', w); b.querySelector('.glyph').replaceWith(icon(name, 25)); b.querySelector('.lt').replaceWith(T(w, { size: +b.dataset.size || 17, fix: true, weight: 560, label: '' })); } }
    this.h.onMute?.(this.muted); if (!this.muted) this.sound('tap'); return this.muted;
  }
  keys(all, cols) { all.forEach((b, i) => { b.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols(), ArrowDown: cols() }[e.key], to = d && all[i + d]; if (!to) return; e.preventDefault(); to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' }); }; }); }
  key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(), eat = () => { e.preventDefault(); e.stopImmediatePropagation(); }, s = this.stack.at(-1), young = performance.now() - this.opened < 320, onButton = this.root.contains(document.activeElement) && document.activeElement?.tagName === 'BUTTON';
    if (s) { if (k === 'escape' || (k === 'p' && s.name === 'pause')) { eat(); if (e.repeat || (s.name === 'quilt' && !s.node.querySelector('.quilt-close'))) return; this.close(); } else if (k === 'tab') this.ring(e, s.node); return; }
    if (this.baseName === 'result') { if (k === 'r') { eat(); if (!e.repeat && !young) { this.sound('tap'); this.h.onAgain?.(); } } else if ((k === 'enter' || k === ' ')) { if (e.repeat || young) eat(); else if (!onButton) { eat(); this.sound('sew'); this.go?.(); } } return; }
    if (this.baseName === 'title' && (k === 'enter' || k === ' ') && !onButton && !e.repeat) { eat(); this.sound('sew'); this.h.onPlay?.(); }
  }
  ring(e, node) { const all = [...node.querySelectorAll('button:not([disabled])')].filter((b) => b.offsetParent !== null), i = all.indexOf(document.activeElement), last = all.length - 1; if (!all.length) return; if (i < 0 || (e.shiftKey && i === 0)) { e.preventDefault(); all[e.shiftKey ? last : 0].focus(); } else if (!e.shiftKey && i === last) { e.preventDefault(); all[0].focus(); } }
  relayout() { const q = this.stack.find((s) => s.name === 'quilt'); q?.fit?.(); if (this.baseName === 'title') { const st = [...this.stack]; if (!st.length) this.again?.(); } else if (this.baseName === 'result') { const c = this.base.querySelector('.card'), l = wide(); this.base.classList.toggle('land', l); this.base.classList.toggle('low', l && innerHeight < 480); c.style.width = (l ? Math.min(336, innerWidth * 0.42) : Math.min(innerWidth - 24, 430)) + 'px'; } }
}
const wide = () => innerWidth > innerHeight;
const CAP_NAMES = OUTFITS.slice(12).map((o) => o.name);
/** A postcard of the lawn, 1080 x 1350. scene: canvas or image. focus: where the eye should land in it, 0 to 1 each way. */
export function drawPostcard(scene, { title = '', line = '', petals = [true, false, false], gold = false, dream = false, outfit = Save.current?.outfit ?? 0, focus = [0.5, 0.5] } = {}) {
  const W = 1080, H = 1350, c = el('canvas'), g = c.getContext('2d'), R = dice(77), INK = '#3a3f4a', SOFT = '#7b7568', GOLD = '#d39a26'; c.width = W; c.height = H; if (!TEX.felt) feltTexture(); if (!TEX.weave) weaveTexture(); g.imageSmoothingQuality = 'high'; g.lineCap = g.lineJoin = 'round';
  const fill = (path, colour, tex, k) => { g.fillStyle = colour; g.fill(path); if (!tex) return; const p = g.createPattern(TEX[tex], 'repeat'); p.setTransform(new DOMMatrix().scale(k)); g.fillStyle = p; g.fill(path); };
  const shade = (path, colour, blur, dy) => { g.save(); g.shadowColor = colour; g.shadowBlur = blur; g.shadowOffsetY = dy; g.fillStyle = '#000'; g.fill(path); g.restore(); };
  const shape = (x, y, w, h, r, pinked, k = 1) => { const p = new Path2D(); p.addPath(new Path2D(cutShape(w / k, h / k, r / k, R, pinked)), new DOMMatrix([k, 0, 0, k, x, y])); return p; };
  const sew = (x, y, w, h, r, colour, wide, step = 26) => { const p = new Path2D(), k = step / 11.5; p.addPath(new Path2D(stitches(w / k, h / k, r / k, 0, R)), new DOMMatrix([k, 0, 0, k, x, y])); g.save(); g.translate(0, wide * 0.42); g.strokeStyle = 'rgba(50,34,40,.26)'; g.lineWidth = wide + 1.6; g.stroke(p); g.restore(); g.strokeStyle = colour; g.lineWidth = wide; g.stroke(p); };
  const write = (text, x, y, o, colour, dip = 0) => { const p = glyphPath(text, o); g.save(); g.translate(x, y); g.lineWidth = p.strokeWidth; if (dip) { g.save(); g.translate(0, dip); g.strokeStyle = 'rgba(50,34,40,.2)'; g.stroke(p.path); g.restore(); } g.strokeStyle = colour; g.stroke(p.path); g.restore(); return p.width; };
  // the felt behind takes its colour from the light in the picture
  const sw = scene?.videoWidth || scene?.naturalWidth || scene?.width || 0, sh = scene?.videoHeight || scene?.naturalHeight || scene?.height || 0; let mood = '#8fa07a';
  if (sw && sh) try { const q = el('canvas'); q.width = q.height = 8; const z = q.getContext('2d', { willReadFrequently: true }); z.imageSmoothingQuality = 'high'; z.drawImage(scene, 0, 0, 8, 8); const d = z.getImageData(0, 0, 8, 8).data, s = [0, 0, 0]; for (let i = 0; i < 256; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 64; mood = hex(s); } catch {}
  const back = dream ? '#2f3a68' : blend(mood, '#40364a', 0.16), all = new Path2D(); all.rect(0, 0, W, H); fill(all, back, 'felt', 2.6);
  const v = g.createRadialGradient(W / 2, H * 0.45, 400, W / 2, H / 2, 900); v.addColorStop(0, 'rgba(255,248,226,.12)'); v.addColorStop(1, 'rgba(24,18,44,.3)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  // the linen card
  const card = shape(48, 48, W - 96, H - 96, 26, true, 3.2); shade(card, 'rgba(22,16,38,.5)', 44, 18); fill(card, '#f3ead6', 'weave', 1.5); sew(72, 72, W - 144, H - 144, 18, gold ? GOLD : '#c08a68', gold ? 7 : 5);
  // the picture, let into the linen
  const px = 104, py = 104, pw = W - 208, ph = 830, hole = new Path2D(); hole.roundRect(px, py, pw, ph, 16); g.save(); g.clip(hole); g.fillStyle = mood; g.fillRect(px, py, pw, ph);
  if (sw && sh) { const k = Math.max(pw / sw, ph / sh), w = pw / k, h = ph / k, x = clamp(sw * focus[0] - w / 2, 0, sw - w), y = clamp(sh * focus[1] - h / 2, 0, sh - h); try { g.drawImage(scene, x, y, w, h, px, py, pw, ph); } catch {} }
  g.shadowColor = 'rgba(30,20,40,.55)'; g.shadowBlur = 22; g.shadowOffsetY = 7; g.lineWidth = 12; g.strokeStyle = '#d9cdb4'; g.beginPath(); g.roundRect(px - 6, py - 6, pw + 12, ph + 12, 20); g.stroke(); g.restore(); sew(px + 15, py + 15, pw - 30, ph - 30, 8, 'rgba(255,250,236,.9)', 4.4, 24);
  // the stamp, with him on it
  g.save(); g.translate(W - 168, 176); g.rotate(0.075); const st = shape(-84, -98, 168, 196, 5, true, 2.6); shade(st, 'rgba(22,16,38,.45)', 16, 7); fill(st, '#fbf5e6', 'weave', 1.1); const win = new Path2D(); win.roundRect(-65, -79, 130, 158, 6); fill(win, dream ? '#3f4c82' : blend(blend(mood, '#fff3d6', 0.42), '#9fc1b4', 0.25), 'felt', 1); g.drawImage(drawNod(el('canvas'), 126, outfit, { asleep: true, dpr: 2 }), -63, -58, 126, 126); g.restore();
  // the flower
  g.save(); g.translate(192, 1106); g.scale(1.62, 1.62); if (gold) { g.strokeStyle = GOLD; g.lineWidth = 2.6; g.setLineDash([6, 6.2]); g.beginPath(); g.arc(0, 0, 55, 0, 7); g.stroke(); g.setLineDash([]); }
  const petal = new Path2D(PETAL), sepal = new Path2D('M0 -4 C-7 -12 -7 -25 0 -35 C7 -25 7 -12 0 -4 Z'); g.fillStyle = '#7f9b62'; for (const a of [1, 3, 5]) { g.save(); g.rotate(a * Math.PI / 3); g.fill(sepal); g.restore(); }
  for (let k = 0; k < 3; k++) { g.save(); g.rotate(k * TAU / 3); if (petals[k]) { g.save(); g.shadowColor = 'rgba(40,24,40,.4)'; g.shadowBlur = 7; g.shadowOffsetY = 4; g.fillStyle = PETALS[k]; g.fill(petal); g.restore(); fill(petal, PETALS[k], 'felt', 0.5); g.strokeStyle = 'rgba(255,250,238,.8)'; g.lineWidth = 1.8; g.setLineDash([3.4, 3.6]); g.stroke(new Path2D('M0 -12 L0 -33 M-3.4 -15 L-7.4 -31 M3.4 -15 L7.4 -31')); } else { g.fillStyle = '#e8dcc2'; g.fill(petal); g.strokeStyle = '#b3a88d'; g.lineWidth = 1.6; g.setLineDash([3.6, 4.4]); g.stroke(petal); } g.restore(); }
  g.fillStyle = '#f3dd9c'; g.beginPath(); g.arc(0, 0, 7.5, 0, 7); g.fill(); g.strokeStyle = '#a87a34'; g.lineWidth = 1.6; g.stroke(new Path2D('M-3 -1.5 L2.6 2.2 M-1.6 3 L2.6 -2.8')); g.restore();
  // the words
  const x = 316, room = W - x - 112; let size = 58; while (size > 38 && wrap(title, { size, weight: 610, width: room }).length > 1) size -= 4; const rows = wrap(title, { size, weight: 610, width: room }).slice(0, 2); let small = 31; while (small > 24 && wrap(line, { size: small, weight: 500, width: room }).length > 2) small -= 2; const notes = line ? wrap(line, { size: small, weight: 500, width: room }).slice(0, 3) : [];
  const tall = rows.length * size * 1.3 + notes.length * small * 1.5; let y = 1106 - tall / 2 + size * 0.86; for (const r of rows) { write(r, x, y, { size, weight: 610 }, INK, 3); y += size * 1.3; } y += small * 0.1 - (size - small) * 0.2; for (const r of notes) { write(r, x, y, { size: small, weight: 500 }, SOFT); y += small * 1.5; }
  // the maker's mark
  const mk = { size: 25, weight: 580 }, mw = glyphPath('soft green', mk).width; write('soft green', W - 116 - mw, H - 112, mk, '#7f9b62'); if (dream) { g.save(); g.translate(112, H - 146); g.scale(0.78, 0.78); g.translate(-24, -24); g.strokeStyle = '#6a72a8'; g.lineWidth = 6; g.stroke(new Path2D(ICONS.moon[0])); g.restore(); write("tonight's dream", 162, H - 112, mk, '#6a72a8'); }
  return c;
}
function seed(got) { const s = svg('svg', { class: 'seed' + (got ? ' got' : ''), width: 20, height: 20, viewBox: '-10 -10 20 20' }); let d = ''; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; d += `M${n1(Math.cos(a) * 2.4)} ${n1(Math.sin(a) * 2.4)}L${n1(Math.cos(a) * 7.4)} ${n1(Math.sin(a) * 7.4)}`; } s.append(svg('path', { d }), svg('circle', { r: 1.6 })); return s; }
