// Small DOM helpers: felt skins behind elements, squishy buttons, portraits.
import { bus } from '../bus.js';
import { comfort } from './comfort.js';
import { layout } from './letters.js';
import { reach, canvas, felt, running, inset, cutRect, cutCircle, drawText, textCanvas, dark, light, C, hash } from './craft.js';

export function h(tag, cls, ...kids) { const e = document.createElement(tag); if (cls) e.className = cls; for (const k of kids) if (k != null) e.append(k); return e; }
export const say = (name, extra) => bus.emit('ui', { name, ...extra });
export const calm = () => comfort.calm;
export const SPRING = 'cubic-bezier(.3,1.7,.5,1)', OUT = 'cubic-bezier(.2,.8,.3,1)';
const PAD = reach(.9);

// A felt skin that redraws itself when its element changes size. draw(ctx, w, h) paints in element coordinates.
const ro = new ResizeObserver((es) => { for (const e of es) e.target._skin?.(); });
export function skin(el, draw, PADDING = PAD) {
  const PAD = PADDING;
  const cv = h('canvas', 'pp-skin'); cv.setAttribute('aria-hidden', 'true'); el.prepend(cv); let W = 0, H = 0;
  const paint = (force) => { const w = el.offsetWidth, hh = el.offsetHeight; if (!w || (!force && w === W && hh === H)) return; W = w; H = hh; const c = canvas(w + PAD * 2, hh + PAD * 2, cv); cv.style.left = cv.style.top = -PAD + 'px'; c.translate(PAD, PAD); draw(c, w, hh); };
  el._skin = paint; ro.observe(el); return () => paint(true);
}
export const patch = (color, { r = 16, thread = C.cream, inn = 6, seed = 3, lift = .8, w = 2, len = 6.5, gap = 4.4, wob = .9, alpha = 1 } = {}) => (c, W, H) => {
  const p = cutRect(0, 0, W, H, r, seed, wob); felt(c, p, color, { lift, seed }); if (thread) running(c, inset(p, inn), { color: thread, w, len, gap, seed, alpha });
};

export function button(label, cls, draw, onTap, { sound = 'press', text = false } = {}) {
  const b = h('button', 'pp-btn ' + (cls || '')); b.type = 'button'; if (!text) b.setAttribute('aria-label', label); b.repaint = skin(b, draw);
  b.addEventListener('click', (e) => { if (sound) say(sound); if (e.detail) b.blur(); if (!calm()) b.animate([{ transform: 'scale(1.09,.9)' }, { transform: 'scale(.95,1.06)', offset: .4 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); onTap(e); });
  return b;
}
// Main button: persimmon felt with embroidered words.
export function wordButton(words, onTap, { color = C.persimmon, thread = C.cream, size = 19, quiet = false, sound = 'press' } = {}) {
  const b = button(words, quiet ? 'pp-word quiet' : 'pp-word', (c, w, hh) => {
    if (!quiet) patch(color, { r: hh / 2.3, thread: light(color, .62), inn: 6, seed: hash(words) % 90, lift: .9 })(c, w, hh);
    drawText(c, words, w / 2, hh / 2 + size * .5, { size, color: quiet ? color : thread, align: 'center', shadow: quiet ? .5 : .8 });
  }, onTap, { sound }); b.style.minWidth = Math.ceil(layout(words, size).width + (quiet ? 24 : 56)) + 'px'; return b;
}
export function letters(str, opt = {}, tag = 'span') { const e = h(tag, 'pp-letters'); e.set = (s, o = {}) => { e.textContent = ''; const c = textCanvas(s, { ...opt, ...o }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', s); e.append(c); }; e.set(str); return e; }

// ---- icons ----
let art = null, wait = [];
export function setArt(fn) { if (fn) { art = fn; const w = wait; wait = []; w.forEach((f) => f()); } }
export const whenArt = (f) => (art ? f() : wait.push(f));
export function icon(c, name, x, y, size, frame) {
  if (art) { try { art(c, name, x, y, size, frame); return; } catch (e) { console.warn('icon', name, e.message); } }
  const col = [C.moss, C.sea, C.clay, C.butter, C.blush, C.ice][hash(name) % 6], r = size * .4; // stand-in clay lump
  c.save(); c.fillStyle = dark(col, .25); c.beginPath(); c.ellipse(x, y + r * .1, r, r * .92, 0, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.ellipse(x - r * .06, y, r * .92, r * .84, 0, 0, 7); c.fill();
  c.fillStyle = '#2a1d1a'; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * .32, y - r * .05, r * .09, 0, 7); c.fill(); } c.restore();
}
// Round merit badge with a portrait.
export function badge(f, size, { thread = C.cream, lift = .5, coat = 0 } = {}) {
  const el = h('span', 'pp-badge'); el.style.width = el.style.height = size + 'px';
  el.repaint = skin(el, (c, w) => { const p = cutCircle(w / 2, w / 2, w / 2 - 1, hash(f.type) % 50, .7); felt(c, p, f.bg, { lift, seed: hash(f.type) % 50 }); running(c, inset(p, Math.max(3, w * .065)), { color: thread, w: Math.max(1.3, w * .024), len: Math.max(3.4, w * .07), gap: Math.max(2.4, w * .045) }); icon(c, f.sprite, w / 2, w / 2, w * .66, coat ? { frame: 0, coat } : 0); });
  if (!art) whenArt(el.repaint); return el;
}
