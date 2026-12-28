// Sewn goal badges, the quiet strip that tracks them in play, and the postcard.
import { reach, canvas, felt, running, inset, cutCircle, cutRect, drawText, stitch, satin, ropeText, light, C, hash, TAU } from './craft.js';
import { h, skin, icon, letters, calm, say, SPRING } from './parts.js';

const COLS = ['#b8554a', '#3b7f86', '#6d8f4a', '#c98a3a', '#7a5486', '#4a6f94'];
const what = (g) => { const s = (g.id + ' ' + g.label).toLowerCase(); for (const [re, k] of [[/hoop|thread/, 'hoop'], [/moth|bop|pest/, 'pest'], [/chain|smoosh/, 'smoosh'], [/moon/, 'moon'], [/wish/, 'heart'], [/spot|cross|mark|bloom/, 'spot'], [/lap|round/, 'laps'], [/ocean|sea|water/, 'ice'], [/tree|forest|green|garden/, 'seed'], [/volcano|heat|ember/, 'ember'], [/snow/, 'snow'], [/cloud|rain/, 'cloud'], [/geode|crystal/, 'geode'], [/meadow|flower/, 'meadow'], [/reef|coral/, 'reef'], [/maple|autumn/, 'maple'], [/friend|visitor|guest|meet/, 'friend'], [/big|tier|giant/, 'big']]) if (re.test(s)) return k; return 'star'; };
/** A round patch for one goal, centred on x,y. Not done yet: a faint outline. */
export function drawBadge(c, g, x, y, r) {
  const done = !!g.done, p = cutCircle(x, y, r, hash(String(g.id)) % 40, .5), col = COLS[hash(String(g.id) + g.label) % COLS.length], k = what(g), s = r * 1.12;
  if (done) { felt(c, p, col, { lift: .4, seed: 7, fuzz: r > 14 ? 1 : 0 }); running(c, inset(p, r * .17), { color: light(col, .72), w: Math.max(1, r * .075), len: r * .24, gap: r * .16 }); }
  else running(c, p, { color: '#9a7c58', w: Math.max(1, r * .07), len: r * .24, gap: r * .19, sh: 0, alpha: .75 });
  c.save(); if (!done) c.globalAlpha = .58;
  if (k === 'friend') { c.fillStyle = C.cream; c.beginPath(); c.arc(x, y, r * .5, 0, TAU); c.fill(); c.fillStyle = '#3a2320'; for (const q of [-1, 1]) { c.beginPath(); c.arc(x + q * r * .18, y - r * .04, r * .07, 0, TAU); c.fill(); } c.strokeStyle = '#3a2320'; c.lineWidth = r * .07; c.beginPath(); c.arc(x, y + r * .08, r * .14, .2, Math.PI - .2); c.stroke(); }
  else icon(c, { heart: 'heart', pest: 'icon_bop' }[k] || 'icon_' + k, x, y, s);
  c.restore();
}

/** The strip: three small stitched rounds. A tap opens the list. */
export function createGoals(root) {
  const box = h('div', 'pp-goals'), pill = h('button', 'pp-btn pp-goalpill'), card = h('div', 'pp-goalcard'); pill.type = 'button'; box.append(card, pill); box.hidden = true; card.hidden = true;
  let list = [], key = '', open = false, t = 0;
  const repaint = skin(pill, (c, w, H) => { const p = cutRect(0, 0, w, H, H / 2.2, 11, .7); felt(c, p, '#2f4a5b', { lift: .6, seed: 11 }); list.slice(0, 3).forEach((g, i) => { const x = w / 2 + (i - (Math.min(3, list.length) - 1) / 2) * 19, y = H / 2, f = g.done ? 1 : Math.min(1, (g.have || 0) / (g.need || 1)), q = cutCircle(x, y, 6, 3, .1); q.push(q[0], q[1]); if (g.done) { const d = cutCircle(x, y, 7, 4, .2); felt(c, d, C.butter, { lift: .25, fuzz: 0 }); stitch(c, x - 3, y + .4, x - .8, y + 2.8, 1.8, '#7a4420', 0); stitch(c, x - .8, y + 2.8, x + 3.4, y - 2.6, 1.8, '#7a4420', 0); } else { running(c, q, { closed: false, color: '#7f9ba3', w: 1.7, len: 3, gap: 1.8, sh: 0 }); if (f > 0) running(c, q, { closed: false, color: C.butter, w: 2.6, len: 3.4, gap: 1.4, to: f, sh: 0 }); } }); });
  const fill = () => {
    card.textContent = ''; for (const g of list) { const cv = h('canvas'), c = canvas(38, 38, cv, reach(.4)); drawBadge(c, g, 19, 18, 15); const row = h('div', 'pp-goal' + (g.done ? ' done' : ''), cv, h('b', '', g.label), h('span', '', g.done ? 'Done' : `${Math.min(g.have || 0, g.need)} of ${g.need}`)); card.append(row); }
    skin(card, (c, w, H) => { const p = cutRect(0, 0, w, H, 18, 12, 1); felt(c, p, C.page, { lift: 1, seed: 12 }); running(c, inset(p, 5.5), { color: C.persimmon, w: 1.7, len: 6, gap: 4.4 }); }, reach(1));
  };
  function set(v) { if (open === v) return; open = v; t = 6; pill.setAttribute('aria-expanded', String(v)); if (v) { fill(); card.hidden = false; card.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(.5,.3) rotate(-4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: SPRING }); } else card.animate([{ opacity: 1 }, { opacity: 0, transform: calm() ? 'none' : 'scale(.8)' }], { duration: 160 }).finished.finally(() => { if (!open) card.hidden = true; }); }
  pill.addEventListener('click', (e) => { say('press'); if (e.detail) pill.blur(); set(!open); });
  const update = (w, dt, away) => {
    const l = Array.isArray(w.goals) ? w.goals : null, show = !!l?.length && w.phase === 'play' && !away; if (box.hidden === show) { box.hidden = !show; if (!show) set(false); } if (!show) return;
    let k = ''; for (const g of l) k += g.id + '|' + g.have + '|' + g.done + ';'; if (k !== key) { key = k; list = l; repaint(); pill.setAttribute('aria-label', 'Goals. ' + l.map((g) => `${g.label}, ${g.done ? 'done' : (g.have || 0) + ' of ' + g.need}`).join('. ')); if (open) fill(); }
    if (open && (t -= dt) < 0) set(false);
  };
  const cheer = () => { if (!calm()) pill.animate([{ transform: 'none' }, { transform: 'scale(1.3,.8) rotate(-4deg)' }, { transform: 'scale(.9,1.2) rotate(4deg)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' }); };
  root.append(box); return { update, cheer, close: () => set(false) };
}

/** Live planet picture in, finished postcard out: name in yarn, stitched felt border. */
export function composePostcard(pic, name) {
  const W = 1080, H = 1350, k = 2.4, el = document.createElement('canvas'); el.width = W; el.height = H; const c = el.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(pic, 0, 0, W, H); c.setTransform(k, 0, 0, k, 0, 0); const w = W / k, hh = H / k, b = 19;
  const shade = c.createLinearGradient(0, hh - 170, 0, hh); shade.addColorStop(0, 'rgba(8,13,20,0)'); shade.addColorStop(1, 'rgba(8,13,20,.5)'); c.fillStyle = shade; c.fillRect(0, hh - 170, w, 170);
  const f = document.createElement('canvas'); f.width = W; f.height = H; const d = f.getContext('2d'); d.setTransform(k, 0, 0, k, 0, 0); felt(d, cutRect(-14, -14, w + 28, hh + 28, 4, 5, 1), C.page, { lift: 0, seed: 5 }); d.globalCompositeOperation = 'destination-out'; const hole = cutRect(b, b, w - b * 2, hh - b * 2, 15, 8, 1.2); d.beginPath(); for (let i = 0; i < hole.length; i += 2) d.lineTo(hole[i], hole[i + 1]); d.closePath(); d.fill(); d.globalCompositeOperation = 'source-over';
  c.save(); c.shadowColor = 'rgba(3,7,12,.55)'; c.shadowBlur = 20; c.shadowOffsetX = 5; c.shadowOffsetY = 12; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(f, 0, 0); c.restore(); running(c, cutRect(b / 2, b / 2, w - b, hh - b, 16, 8, .8), { color: C.persimmon, w: 2.8, len: 10, gap: 6.4 });
  let size = 46; const probe = document.createElement('canvas').getContext('2d'), n = name || 'Pocket Planet', wide = drawText(probe, n, 0, 0, { size, shadow: 0 }) * 1.06; if (wide > w - 96) size *= (w - 96) / wide; ropeText(c, n, w / 2, hh - 52, size, C.cream);
  if (name) drawText(c, 'Pocket Planet', w / 2, b + 27, { size: 11.5, w: 2.4, align: 'center', color: C.cream, shadow: 1 });
  return el;
}
