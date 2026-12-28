// Pocket Planet sprite atlas. buildAtlas(pxPerUnit) packs every sprite; drawIcon draws one crisply at any size.
import { Sculpt, E, L, noise } from './clay.js';
import { PROPS } from './props.js';
import { CRITTERS } from './critters.js';
import { FRIENDS } from './friends.js';
import { HATS } from './hats.js';
import { COATS, HEAD, recolour } from './coats.js';
import { ICONS, planet } from './icons.js';

// name -> { b:[x0,y0,x1,y1] drawing bounds in units around the anchor (0,0), n frames, d(g, frame) }
export const SPRITES = { ...PROPS, ...CRITTERS, ...FRIENDS, ...HATS, ...ICONS };

export function renderSprite(name, frame, s, coat = 0) {
  const sp = SPRITES[name], C = COATS[coat] || COATS[0], h = C.acc && HEAD[name] && HEAD[name][frame % sp.n]; let [x0, y0, x1, y1] = sp.b;
  if (h) { const r = 5.4 * h.s; x0 = Math.min(x0, h.x - r); y0 = Math.min(y0, h.y - r); x1 = Math.max(x1, h.x + r); y1 = Math.max(y1, h.y + r * 0.7); }
  const ox = Math.ceil(-x0 * s) + 2, oy = Math.ceil(-y0 * s) + 2, g = new Sculpt(ox + Math.ceil(x1 * s) + 2, oy + Math.ceil(y1 * s) + 2, s, ox, oy);
  sp.d(g, frame % sp.n);
  if (C.mix) { const b = g.buf, o = [0, 0, 0]; for (let i = 0; i < b.length; i += 4) { const a = b[i + 3]; if (a <= 0.002) continue; const k = 255 * a; recolour(b[i] / k, b[i + 1] / k, b[i + 2] / k, C, o); b[i] = o[0] * k; b[i + 1] = o[1] * k; b[i + 2] = o[2] * k; } }
  if (h) { g.push().move(h.x, h.y).turn(h.rot).size(h.s); SPRITES[C.acc].d(g, 0); g.pop(); }
  return g;
}

export function buildAtlas(pxPerUnit = 4) { const g = steps(pxPerUnit); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same atlas in short slices, so the page can paint and answer in between. rest() resolves when it is time to go on. */
export async function buildAtlasSoft(pxPerUnit, rest, slice = 11) { const g = steps(pxPerUnit); for (let t = performance.now(); ;) { const r = g.next(); if (r.done) return r.value; if (performance.now() - t > slice) { await rest(); t = performance.now(); } } }
function* steps(pxPerUnit) {
  const items = [], s = pxPerUnit, PAD = 3, frames = {};
  for (const name in SPRITES) for (let f = 0; f < SPRITES[name].n; f++) {
    const g = renderSprite(name, f, s), b = g.bounds(); if (!b) continue;
    items.push({ name, f, g, b, w: b.w + PAD * 2, h: b.h + PAD * 2 }); yield;
  }
  items.sort((a, b) => b.h - a.h || b.w - a.w);
  let area = 0, mw = 0; for (const i of items) { area += i.w * i.h; mw = Math.max(mw, i.w); }
  let W = 256; while (W < mw || W * W < area * 1.08) W *= 2;
  W = Math.min(W, 4096);
  let x = 0, y = 0, row = 0;
  for (const i of items) { if (x + i.w > W) { x = 0; y += row; row = 0; } i.x = x; i.y = y; x += i.w; row = Math.max(row, i.h); }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = Math.min(4096, Math.ceil((y + row) / 4) * 4);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  for (const { name, f, g, b, x, y } of items) {
    g.blit(ctx, x + PAD, y + PAD, b.x, b.y, b.w, b.h);
    // one spare transparent pixel on each side keeps the edges soft under bilinear sampling
    const w = b.w + 2, h = b.h + 2;
    (frames[name] ||= [])[f] = { x: x + PAD - 1, y: y + PAD - 1, w, h, uw: w / s, uh: h / s, ax: (g.ox - b.x + 1) / w, ay: (g.oy - b.y + 1) / h }; yield;
  }
  return { canvas, frames };
}

// ---------- crisp drawing for UI ----------
const dims = new Map(), cache = new Map();
function dim(name, f, coat) { // trimmed box in units, measured once at low resolution
  const k = `${name}|${f}|${coat}`; let d = dims.get(k); if (d) return d;
  const g = renderSprite(name, f, 8, coat), b = g.bounds(0.06) || { x: 0, y: 0, w: 1, h: 1 };
  dims.set(k, d = { x: (b.x - g.ox) / 8, y: (b.y - g.oy) / 8, w: b.w / 8, h: b.h / 8 }); return d;
}
export const spriteNames = () => Object.keys(SPRITES);
export const frameCount = (name) => SPRITES[name]?.n || 0;
// The last argument is a frame number, or { frame, coat } with coat 0..4 from coats.js.
// Fits the sprite inside a size x size box centred on (cx, cy), in the context's current units.
export function drawIcon(ctx, name, cx, cy, size, opt = 0) {
  if (!SPRITES[name]) return;
  const o = typeof opt === 'number' ? { frame: opt } : opt || {}, frame = (o.frame || 0) % SPRITES[name].n, coat = HEAD[name] ? o.coat || 0 : 0;
  const d = dim(name, frame, coat), m = ctx.getTransform(), k = Math.hypot(m.a, m.b) || 1, u = size / Math.max(d.w, d.h), s = Math.min(u * k, 40);
  const key = `${name}|${frame}|${coat}|${s.toFixed(2)}`; let c = cache.get(key);
  if (!c) {
    const g = renderSprite(name, frame, s, coat); c = document.createElement('canvas'); c.width = g.w; c.height = g.h; g.blit(c.getContext('2d'), 0, 0); c.ox = g.ox; c.oy = g.oy; c.s = s;
    if (cache.size > 160) cache.delete(cache.keys().next().value); cache.set(key, c);
  }
  const q = u / c.s, X = cx - (d.x + d.w / 2) * u, Y = cy - (d.y + d.h / 2) * u;
  ctx.drawImage(c, X - c.ox * q, Y - c.oy * q, c.width * q, c.height * q);
}

// App icon: the clay planet on midnight wool, full bleed. zoom < 1 leaves the maskable safe zone.
export function drawAppIcon(ctx, size, zoom = 1) {
  const im = ctx.createImageData(size, size), d = im.data, q = 512 / size;
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const X = x * q, Y = y * q, warp = noise(X / 23, Y / 23) * 5, tw = Math.sin((X + Y * 0.5 + warp) * 0.62) * 0.5 + Math.sin((X * 0.5 - Y + warp) * 0.62) * 0.5;
    const fz = noise(X / 2.6, Y / 9) + noise(X / 9 + 40, Y / 2.6) - 1, r = Math.hypot(X - 190, Y - 150) / 480, l = 1.32 - r * 0.72 + tw * 0.055 + fz * 0.13 + (noise(X / 60, Y / 60) - 0.5) * 0.12;
    d[i] = 28 * l; d[i + 1] = 47 * l; d[i + 2] = 62 * l; d[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  const s = size / 20.6 * zoom, g = new Sculpt(size, size, s, size * 0.47, size / 2 + s * 1.7);
  // drop shadow on the wool
  ctx.save(); ctx.shadowColor = 'rgba(4,9,14,.75)'; ctx.shadowBlur = s * 1.7; ctx.shadowOffsetX = size * 2 + s * 0.8; ctx.shadowOffsetY = s * 1.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(size * 0.47 - size * 2, size / 2 + s * 1.7, s * 6.1, 0, 7); ctx.fill(); ctx.restore();
  planet(g);
  for (const [x, y, r] of [[-7, -7.8, 0.5], [8.2, 3.9, 0.42], [-7.8, 5.9, 0.42]]) g.part(L([[x - r, y], [x + r, y]], 0.13), '#f6e7cb').part(L([[x, y - r], [x, y + r]], 0.13), '#f6e7cb');
  g.part(E(4.2, -9.2, 0.26), '#ef9a72').part(E(-8, -1.2, 0.26), '#f4c361');
  g.push().move(6.9, -6.3).turn(0.18).size(0.36); ICONS.icon_star.d(g); g.pop();
  const c = document.createElement('canvas'); c.width = c.height = size; g.blit(c.getContext('2d'), 0, 0); ctx.drawImage(c, 0, 0);
}
