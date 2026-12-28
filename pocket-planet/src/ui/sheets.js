import { cleanName } from '../config.js';
// Album, pocket shelf and the finale tag.
import { reach, canvas, felt, running, inset, cutRect, cutCircle, drawText, outline, stitch, trace, satin, dark, light, mix, C, hash, rng } from './craft.js';
import { samplePath, layout } from './letters.js';
import { comfort } from './comfort.js';
import { h, skin, patch, button, wordButton, letters, icon, whenArt, badge, say, calm, SPRING, OUT } from './parts.js';
import { FRIENDS, MIXES, BY, homes, heard, logOf } from './content.js';
import { drawBadge } from './goals.js';
import { COATS } from '../art/coats.js';
import { shell } from '../shell.js';
import { miniCanvas, bodyColor } from './mini.js';
import * as CFG from '../config.js';
const { makeName } = CFG, SKIES = CFG.SKIES || [];
// the six clays, until the game brings its own
const CLAYS = [['Peach', '#dc9c78'], ['Butter', '#ecc56f'], ['Mint', '#93bf9a'], ['Sky', '#8fb7cf'], ['Lilac', '#b49ac6'], ['Cocoa', '#8f6450']];
const tints = () => { const T = CFG.TINTS; return Array.isArray(T) && T.length ? T.map((t) => [t.name, '#' + t.body.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('')]) : CLAYS; };
const CLOTH = [['#23515c', '#3f7a80'], ['#6d3a50', '#a4657a'], ['#2f6a55', '#5a9474'], ['#874130', '#ad6146'], ['#4f7186', '#789fb2'], ['#213160', '#4a62a0']]; // each sky's wool
// a snip of the next planet's sky
function swatch(c, w, H, id) {
  const [a, b] = CLOTH[id % 6], p = cutRect(1, 1, w - 2, H - 2, 6, 4, .5); felt(c, p, a, { lift: .5, seed: 4 }); c.save(); trace(c, p); c.clip(); c.strokeStyle = b; c.globalAlpha = .6; c.lineWidth = 2; c.beginPath();
  if (id === 1) for (let x = 3; x < w; x += 6) { c.moveTo(x, 0); c.lineTo(x, H); } else if (id === 2) for (let y = -2; y < H; y += 6) for (let x = 0; x < w; x += 10) { c.moveTo(x, y); c.lineTo(x + 5, y + 5); c.lineTo(x + 10, y); } else if (id === 3) { c.lineWidth = 7; c.globalAlpha = .38; for (const v of [.3, .78]) { c.moveTo(w * v, 0); c.lineTo(w * v, H); c.moveTo(0, H * v); c.lineTo(w, H * v); } } else if (id === 4) for (let v = -H; v < w + H; v += 14) { c.moveTo(v, 0); c.lineTo(v + H, H); c.moveTo(v, 0); c.lineTo(v - H, H); }
  c.stroke(); c.restore(); running(c, inset(p, 4), { color: C.cream, w: 1.5, len: 4.6, gap: 3.4 });
}

const LINING = '#4b3140', TAG = '#ead6ac';
// paints heavier canvases a couple per frame so opening a sheet stays smooth
let jobs = [], running_ = false;
const later = (f) => { jobs.push(f); if (!running_) { running_ = true; const go = () => { const t = performance.now(); while (jobs.length && performance.now() - t < 7) jobs.shift()(); jobs.length ? requestAnimationFrame(go) : (running_ = false); }; requestAnimationFrame(go); } };

export function createSheets(root, ctx) {
  let cur = null;
  const has = (set, t) => { if (!set) return false; if (set instanceof Set) return set.has(t); if (Array.isArray(set)) return set.includes(t); return !!set[t]; };
  const found = (seen, f) => { if (!seen) return false; const a = f.mix ? seen.compounds : seen.residents; return has(a, f.type) || has(seen, f.type) || (f.type === 'fireflies' && has(a, 'firefly')); };

  function sheet(kind, label, body, paint, onClose) {
    close(true);
    const back = document.activeElement, scrim = h('div', 'pp-scrim'), el = h('section', 'pp-sheet pp-' + kind), grab = h('header', 'pp-grab'), handle = h('span', 'pp-handle'), title = letters(label, { size: 21, color: C.cream, shadow: .8 }, 'h2'), scroll = h('div', 'pp-scroll');
    const x = button('Close', 'pp-x', (c, w) => { const p = cutCircle(w / 2, w / 2, w / 2 - 3, 6); felt(c, p, kind === 'album' ? C.rose : '#6d4a5c', { lift: .5 }); stitch(c, w * .36, w * .36, w * .64, w * .64, 3.4, C.cream); stitch(c, w * .64, w * .36, w * .36, w * .64, 3.4, C.cream); }, () => close(), { sound: null });
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label); el.tabIndex = -1;
    grab.append(handle, title, x); scroll.append(body); el.append(grab, scroll); scrim.append(el); root.append(scrim); skin(el, paint, reach(1.4));
    const me = cur = { kind, el, scrim, back, onClose, body, scroll }; say('open', { sheet: kind }); ctx.changed?.();
    const phone = scrim.offsetWidth < 720, from = phone ? 'translateY(105%)' : 'translateY(46px) rotate(-1.2deg) scale(.94)';
    scrim.animate([{ backgroundColor: 'rgba(8,13,19,0)' }, { backgroundColor: 'rgba(8,13,19,.62)' }], { duration: 220, fill: 'forwards' });
    el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: from, opacity: phone ? 1 : 0 }, { transform: 'none', opacity: 1 }], { duration: phone ? 340 : 300, easing: phone ? 'cubic-bezier(.2,1.12,.4,1)' : 'cubic-bezier(.25,1.4,.5,1)' }); me.phone = phone;
    el.focus({ preventScroll: true });
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) { e.preventDefault(); close(); } });
    // drag the top edge down to put it away
    let y0 = null, dy = 0, t0 = 0;
    grab.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; t0 = e.timeStamp; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = e.clientY - y0; const d = dy > 0 ? dy : dy * .15; el.style.transform = `translateY(${d}px)`; });
    const up = (e) => { if (y0 === null) return; y0 = null; const v = dy / Math.max(1, e.timeStamp - t0); if (dy > 120 || (dy > 24 && v > .5)) close(); else { const a = el.animate([{ transform: el.style.transform || 'none' }, { transform: 'none' }], { duration: 260, easing: SPRING }); el.style.transform = ''; a.play(); } };
    grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') { const f = [...el.querySelectorAll('button:not([disabled])')].filter((b) => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden'); if (!f.length) return; const a = document.activeElement, i = f.indexOf(a); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
    });
    return me;
  }
  function close(now) {
    const s = cur; if (!s) return false; cur = null; s.onClose?.();
    if (!now) say('closed', { sheet: s.kind }); ctx.changed?.();
    s.scrim.style.pointerEvents = 'none'; if (now) { s.scrim.remove(); return true; }
    if (s.back?.isConnected && s.back !== document.body && s.back.matches?.(':focus-visible, button')) s.back.focus({ preventScroll: true }); else document.activeElement?.blur?.();
    const t = s.el.style.transform || 'translateY(0)';
    s.scrim.animate([{ backgroundColor: 'rgba(8,13,19,.62)' }, { backgroundColor: 'rgba(8,13,19,0)' }], { duration: 220, fill: 'forwards' });
    s.el.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: t, opacity: 1 }, { transform: s.phone ? 'translateY(105%)' : 'translateY(30px) scale(.95)', opacity: s.phone ? 1 : 0 }], { duration: 220, easing: 'cubic-bezier(.5,0,.8,.5)', fill: 'forwards' }).finished.finally(() => s.scrim.remove());
    return true;
  }

  // ---- album ----
  function album(seen, fresh = new Set(), { log = {}, skies = new Set([0]), badges = [] } = {}) {
    jobs = [];
    const pages = h('div', 'pp-pages'), strip = h('div', 'pp-strip'); strip.setAttribute('aria-live', 'polite'); let on = null;
    const hush = () => { strip.classList.remove('on'); on = null; };
    // the five coats a friend may turn up in; tap one to see it worn
    const rail = (f, el) => {
      const have = ctx.coats(f.type), row = h('div', 'pp-coats'), name = h('span', '', COATS[el._look()].name), all = COATS.map((k, i) => {
        const got = !i || have.has(i), b = button(got ? k.name : 'A coat still to find', 'pp-coat', (c, w) => { const m = w / 2, p = cutCircle(m, m, 17, i + 3, .5), worn = el._look() === i;
          if (got) { felt(c, p, f.bg, { lift: .4, seed: i + 3 }); running(c, inset(p, 2.8), { color: worn ? C.butter : light(f.bg, .5), w: worn ? 2.2 : 1.2, len: 4, gap: 2.8 }); icon(c, f.sprite, m, m, 24, { frame: 0, coat: i }); }
          else { c.fillStyle = 'rgba(20,8,14,.22)'; trace(c, p); c.fill(); running(c, p, { color: '#b98a94', w: 1.5, len: 4, gap: 3.4 }); } }, () => { el._look(i); name.textContent = k.name; const o = strip.querySelector('.pp-badge'), n = badge(f, 54, { coat: i }); o.replaceWith(n); if (!calm()) n.animate([{ transform: 'scale(.7,1.1)' }, { transform: 'scale(1.1,.94)', offset: .5 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); all.forEach((x, j) => { x.repaint(); x.setAttribute('aria-pressed', String(i === j)); }); });
        b.disabled = !got; b.setAttribute('aria-pressed', String(el._look() === i)); return b; });
      row.append(...all, name); row.addEventListener('click', (e) => e.stopPropagation()); return row;
    };
    const tell = (f, el) => {
      if (on === f) { hush(); return; }
      const lines = heard(log, f.type), list = h('div', 'pp-lines', ...lines.map((l) => h('p', '', l))), t = h('div', 'pp-strip-t', letters(f.name, { size: 14, color: C.cream }), list); strip.textContent = ''; strip.append(badge(f, 54, { coat: el._look?.() }), t); if (ctx.coats && !f.mix) strip.append(rail(f, el)); skin(strip, patch('#5d3342', { r: 18, thread: C.butter, seed: 8 }));
      strip.classList.add('on'); list.scrollTop = 0; if (!calm()) { strip.animate([{ transform: 'translate(-50%,24px) scale(.94)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], { duration: 280, easing: SPRING }); el.querySelector('.pp-shot').animate([{ transform: 'none' }, { transform: 'translateY(-9px) scale(.96,1.06)' }, { transform: 'translateY(0) scale(1.07,.92)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' }); }
      say('friend', { type: f.type }); on = f;
    };
    const cell = (f) => {
      const ok = found(seen, f), shot = h('span', 'pp-shot'), S = 80, cv = h('canvas'); shot.append(cv); canvas(S, S, cv, reach(.45));
      const e = h(ok ? 'button' : 'div', 'pp-cell' + (ok ? '' : ' lost'), shot);
      let look = 0; e._look = (i) => { if (i !== undefined) { look = i; draw(); } return look; };
      const draw = () => { const c = canvas(S, S, cv, reach(.45));
        if (ok) { const p = f.mix ? cutCircle(S / 2, S / 2, S / 2 - 7, hash(f.type) % 40) : cutRect(6, 6, S - 13, S - 13, 15, hash(f.type) % 40, .9); felt(c, p, f.bg, { lift: .45, seed: hash(f.type) % 40 }); running(c, inset(p, 4.5), { color: light(f.bg, .6), w: 1.5, len: 5, gap: 3.6 }); icon(c, f.sprite, S / 2, S / 2, S * .6, look ? { frame: 0, coat: look } : 0); }
        else { for (const l of outline((x, a, b, s) => icon(x, f.sprite, a, b, s), S * .84)) { const q = l.map((v) => v + S / 2); c.fillStyle = 'rgba(122,88,58,.07)'; trace(c, q); c.fill(); running(c, q, { color: '#b79a72', w: 1.5, len: 4.2, gap: 3.4, sh: .25 }); } } };
      later(() => whenArt(draw)); if (!ctx.hasArt()) draw();
      if (ok) {
        const met = f.mix ? 0 : Math.max(1, logOf(log, f.type).met | 0); e.type = 'button'; e.setAttribute('aria-label', `${f.name}. ${f.line}`); e.append(letters(f.name, { size: f.name.length > 11 ? 9.6 : 10.8, w: f.name.length > 11 ? 2 : 2.3, color: C.ink, shadow: 0 })); if (met > 1) e.append(h('span', 'pp-met', met === 2 ? 'met twice' : `met ${met} times`));
        shot.style.rotate = ((hash(f.type) % 9) - 4) * .8 + 'deg'; e.addEventListener('click', () => tell(f, e)); if (fresh.has(f.type)) shot.append(h('i', 'pp-knot'));
      } else e.append(h('p', '', f.clue));
      return e;
    };
    const count = (list) => list.filter((f) => found(seen, f)).length, grid = (l) => h('div', 'pp-grid', ...l.map(cell));
    const head = (t, note, id) => { const e = h('div', 'pp-head'); if (id !== undefined) { const cv = h('canvas', 'pp-cloth'); swatch(canvas(34, 30, cv, reach(.5)), 34, 30, id); e.append(cv); } e.append(letters(t, { size: 14, color: '#3b6b46', shadow: .3 }, 'h3'), h('span', '', note)); return e; };
    const parts = homes(SKIES).map((l, i) => { const list = l.map((t) => BY[t]), been = skies.has(i) || list.some((f) => found(seen, f)); return h('div', 'pp-sky' + (been ? '' : ' far'), head(SKIES[i]?.name || 'Sky ' + (i + 1), been ? `${count(list)} of ${list.length}` : 'Not visited yet', i), grid(list)); });
    const sewn = h('div', 'pp-sewn', ...badges.map((g) => { const cv = h('canvas'); cv.setAttribute('aria-hidden', 'true'); later(() => whenArt(() => drawBadge(canvas(54, 54, cv, reach(.4)), { ...g, done: true }, 27, 26, 22))); canvas(54, 54, cv, reach(.4)); return h('div', 'pp-sewnone', cv, h('p', '', g.label + (g.n > 1 ? ` ×${g.n}` : ''))); }));
    const mixes = h('div', 'pp-sky', head('Mixtures', `${count(MIXES)} of ${MIXES.length}`), grid(MIXES)), badged = badges.length ? h('div', 'pp-sky', head('Badges', badges.length === 1 ? '1 sewn' : badges.length + ' sewn'), sewn) : null, wide = root.clientWidth >= 720;
    if (wide) pages.append(h('div', 'pp-page', ...parts.slice(0, 3), mixes), h('div', 'pp-page', ...parts.slice(3), badged || '')); else pages.append(h('div', 'pp-page', ...parts, mixes, badged || ''));
    const s = sheet('album', 'Scrapbook', pages, (c, w, H) => {
      const cover = cutRect(0, 0, w, H, 26, 4, 1.4); felt(c, cover, '#7d3f45', { lift: 1.4, seed: 4 }); running(c, inset(cover, 6), { color: C.butter, w: 2, len: 7, gap: 5 });
      const two = wide && w >= 680, y = 60, ph = H - y - 13;
      for (let i = 0; i < (two ? 2 : 1); i++) { const pw = two ? w / 2 - 17 : w - 26, x = 13 + i * (pw + 8), p = cutRect(x, y, pw, ph, 14, 11 + i, 1); felt(c, p, C.page, { lift: .4, seed: 5 + i, edge: .2 }); }
      if (two) for (let i = 0; i < 6; i++) { const yy = y + ph * (i + .5) / 6; stitch(c, w / 2 - 9, yy - 7, w / 2 + 9, yy - 7, 3, C.butter); stitch(c, w / 2 - 9, yy + 7, w / 2 + 9, yy + 7, 3, C.butter); }
    });
    s.el.append(strip); s.scroll.addEventListener('scroll', () => { if (on) hush(); }, { passive: true }); strip.addEventListener('click', hush); return s;
  }

  // ---- pocket ----
  function pocket(planets, { muted, bests, onTuck, onMute, onHowto, onQuilt, onReset, onVisit }) {
    jobs = [];
    const list = planets || [], box = h('div', 'pp-shelves'), vw = root.clientWidth, inner = Math.min(vw, 760) - 52, cols = Math.max(3, Math.floor(inner / 112)), rows = Math.max(root.clientHeight < 480 ? 1 : list.length || root.clientHeight < 740 ? 2 : 3, Math.ceil(list.length / cols)), size = Math.min(104, inner / cols - 12);
    const shelf = (c, w, H) => { const p = cutRect(0, H - 44, w, 40, 9, 7, .8); felt(c, p, '#8a5a43', { lift: .8, seed: 7 }); running(c, inset(p, 5), { color: '#d8a878', w: 1.7, len: 6, gap: 4.4 }); };
    for (let r = 0; r < rows; r++) {
      const row = h('div', 'pp-shelf'); row.style.gridTemplateColumns = `repeat(${cols},1fr)`; row.style.setProperty('--s', size + 'px');
      for (let k = 0; k < cols; k++) {
        const i = r * cols + k, idx = list.length - 1 - i, p = list[idx];
        if (!p) { if (!list.length) row.append(h('div', 'pp-ghost')); continue; }
        const b = h('button', 'pp-world'), art = h('span', 'pp-worldart'); b.type = 'button'; b.setAttribute('aria-label', `Visit ${p.name || 'planet'}`); b.append(art, h('span', 'pp-name', p.name || 'Little one'));
        later(() => whenArt(() => { art.textContent = ''; if (p.pic) { const im = new Image(); im.alt = ''; im.className = 'pp-photo'; im.onerror = () => { art.textContent = ''; art.append(miniCanvas(p, size)); }; im.src = p.pic; art.append(im); } else art.append(miniCanvas(p, size)); if (!calm()) art.animate([{ transform: 'translateY(6px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: SPRING }); }));
        b.addEventListener('click', () => { close(); onVisit(idx, p); }); row.append(b);
      }
      skin(row, shelf); box.append(row);
    }
    if (!list.length) { box.classList.add('empty'); const m = h('div', 'pp-empty', letters('Room for a planet', { size: 21, color: C.cream }), wordButton('Keep growing', () => close(), { size: 17, sound: null })); box.append(m); }
    const foot = h('div', 'pp-foot'); let mute = muted;
    const flip = (words, isOn, tap) => { // a felt switch with a button for a knob
      const b = button(words, 'pp-toggle', (c, w, H) => { const mute = !isOn(); patch(mute ? '#5d4152' : C.pine, { r: H / 2.2, thread: light(mute ? '#5d4152' : C.pine, .5), inn: 5 })(c, w, H); const kx = mute ? H * .5 : w - H * .5, k = cutCircle(kx, H / 2, H * .3, 5, .5); felt(c, k, mute ? '#a98d99' : C.cream, { lift: .4 }); c.fillStyle = 'rgba(70,50,42,.55)'; for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { c.beginPath(); c.arc(kx + a * 2.6, H / 2 + b * 2.6, 1.3, 0, 7); c.fill(); } }, () => { tap(); b.repaint(); b.setAttribute('aria-checked', String(isOn())); });
      b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(isOn())); return h('label', '', b, h('span', '', words));
    };
    const base = () => {
      foot.textContent = ''; foot.append(flip('Sound', () => !mute, () => { mute = onMute(); }), comfort.canBuzz ? flip('Buzz', () => comfort.buzz, () => { comfort.set({ buzz: !comfort.buzz }); if (comfort.buzz) shell.buzz('soft'); }) : '', flip('Calmer motion', () => comfort.calm, () => comfort.set({ calm: !comfort.calm })), h('i', 'pp-break'), wordButton('Start over', ask, { quiet: true, size: 13, color: C.cream }));
    };
    const ask = () => { foot.textContent = ''; const no = wordButton('Keep them', base, { size: 14, color: C.pine }); foot.append(h('p', '', 'This unpicks every planet and forgets every friend.'), holdButton('Hold to unpick', 1200, () => { close(); onReset(); }), no); no.focus({ preventScroll: true }); foot.scrollIntoView({ block: 'end' }); }; // the safe button lands where the finger already is
    base(); const best = h('div', 'pp-bests'), stat = (v, l) => v > 0 && best.append(h('div', 'pp-stat', letters(Math.round(v).toLocaleString('en-US'), { size: 17, color: C.butter }), h('span', '', l))); if (bests) { stat(bests.laps, 'best laps'); stat(bests.chain, 'best chain'); stat(bests.wonder, 'most wonder'); }
    // felt labels that lead somewhere else
    const label = (words, col, art, go) => { const b = button(words, 'pp-lead', (c, w, H) => { patch(col, { r: 15, thread: light(col, .5), inn: 5, seed: words.length })(c, w, H); art(c, 30, H / 2); drawText(c, words, 51, H / 2 + 5.6, { size: Math.min(14, 14 * (w - 64) / layout(words, 14).width), w: 2.6 }); }, go, { sound: null }); b.style.flexGrow = words.length + 6; return b; };
    const quilted = (c, x, y) => { for (const [a, b, k] of [[-1, -1, C.persimmon], [1, -1, C.butter], [-1, 1, C.sea], [1, 1, C.moss]]) felt(c, cutRect(x + a * 7 - 6.5, y + b * 7 - 6.5, 13, 13, 2.5, 4 + a + b, .3), k, { lift: .2, fuzz: .4 }); running(c, [x, y - 13, x, y + 13], { closed: false, color: C.cream, w: 1.6, len: 3.6, gap: 2.4 }); running(c, [x - 13, y, x + 13, y], { closed: false, color: C.cream, w: 1.6, len: 3.6, gap: 2.4 }); };
    const leads = h('div', 'pp-leads', onQuilt ? label('My quilt', '#7d3f45', quilted, onQuilt) : null, label('How it works', '#3f6675', (c, x, y) => { felt(c, cutCircle(x, y, 13, 5, .5), C.butter, { lift: .35, seed: 5 }); drawText(c, '?', x, y + 6, { size: 15, w: 2.8, align: 'center', color: '#7a4a24', shadow: 0 }); }, onHowto));
    const body = h('div', 'pp-pocketbody', onTuck ? h('div', 'pp-tuckrow', wordButton('Tuck this one in', () => { close(); onTuck(); }, { size: 17, sound: null })) : null, box, best.childElementCount ? best : null, leads, foot);
    return sheet('pocket', 'In my pocket', body, (c, w, H) => {
      const p = cutRect(0, 0, w, H, 28, 9, 1.4); felt(c, p, LINING, { lift: 1.4, seed: 9 });
      c.save(); trace(c, p); c.clip(); c.globalAlpha = .13; c.fillStyle = '#2a1722'; for (let x = 8; x < w; x += 26) c.fillRect(x, 0, 9, H); c.restore(); running(c, inset(p, 8), { color: '#c99a7c', w: 2, len: 7, gap: 5 });
    });
  }

  function cameraButton(onTap) {
    return button('Save a picture', 'pp-camera', (c, w, H) => { const b = cutRect(3, 11, w - 6, H - 17, 10, 6, .7), t = cutRect(w * .33, 5, w * .34, 12, 4, 3, .3); felt(c, t, '#2f5f68', { lift: .3, fuzz: .5 }); felt(c, b, '#3f7f88', { lift: .7, seed: 6 }); running(c, inset(b, 4.2), { color: '#bfe0dc', w: 1.4, len: 4.6, gap: 3.6 }); const x = w / 2, y = H / 2 + 3; felt(c, cutCircle(x, y, 11, 4, .4), C.cream, { lift: .3, fuzz: .5 }); felt(c, cutCircle(x, y, 7, 5, .3), '#21404c', { lift: 0, fuzz: 0 }); stitch(c, x - 3, y - 2.6, x - 1.2, y - 3.6, 1.8, '#cfe8ea', 0); }, onTap, { sound: null });
  }

  // Erasing takes a steady finger: a thread sews its way round the button, and letting go undoes it.
  function holdButton(words, ms, done) {
    let f = 0, on = false, raf = 0, last = 0, over = false;
    const b = button(words, 'pp-word pp-hold', (c, w, H) => { const p = cutRect(0, 0, w, H, H / 2.3, 8, .9); felt(c, p, '#7d3f45', { lift: .9, seed: 8 }); const q = inset(p, 6); running(c, q, { color: '#b0787a', w: 1.6, len: 6, gap: 4.4 }); if (f > 0) running(c, q, { color: C.butter, w: 3.2, len: 9, gap: 1.6, to: Math.min(1, f) }); drawText(c, words, w / 2, H / 2 + 6.5, { size: 13, align: 'center' }); }, () => {}, { sound: null });
    const go = (t) => { const dt = Math.min(50, t - last); last = t; f = on ? f + dt / ms : Math.max(0, f - dt / 260); b.repaint(); if (f >= 1 && !over) { over = true; on = false; done(); return; } raf = on || f > 0 ? requestAnimationFrame(go) : 0; };
    const set = (v) => { if (over || on === v) return; on = v; if (!raf) { last = performance.now(); raf = requestAnimationFrame(go); } };
    b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch {} set(true); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(n, () => set(false));
    b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(true); } }); b.addEventListener('keyup', () => set(false)); b.style.minWidth = Math.ceil(layout(words, 13).width) + 44 + 'px'; return b;
  }

  // ---- finale ----
  function finale(sum, { onTuck, onKeep, onTint, onName, onPhoto, tint = 0, goals = [] }) {
    close(true); const wrap = h('div', 'pp-finale'), tag = h('section', 'pp-tag'); tag.setAttribute('role', 'dialog'); tag.setAttribute('aria-label', 'Full grown'); tag.tabIndex = -1;
    let name = sum.name || makeName(); const nm = letters(name, { size: 24, color: '#ad4a3c', shadow: .4 }, 'h2');
    const setName = () => { const room = tag.clientWidth - 48 - 54, k = name.length > 13 ? 19 : 25; nm.set(name, { size: k }); const c = nm.firstChild; if (c.cssW > room) nm.set(name, { size: Math.max(11, k * room / c.cssW) }); };
    const reroll = button('Another name', 'pp-reroll', (c, w) => { const p = cutCircle(w / 2, w / 2, w / 2 - 3, 12); felt(c, p, C.pine, { lift: .5 }); const r = w * .2; for (const a of [0, Math.PI]) { const l = []; for (let i = 0; i <= 12; i++) { const t = a + .35 + i / 12 * 2.25; l.push(w / 2 + Math.cos(t) * r, w / 2 + Math.sin(t) * r); } satin(c, [l], 3, C.cream, { shadow: .6 }); const e = a + .35 + 2.25, X = w / 2 + Math.cos(e) * r, Y = w / 2 + Math.sin(e) * r; satin(c, [[X + Math.cos(e) * 5 + Math.sin(e) * 4.5, Y + Math.sin(e) * 5 - Math.cos(e) * 4.5, X, Y, X - Math.cos(e) * 5 + Math.sin(e) * 4.5, Y - Math.sin(e) * 5 - Math.cos(e) * 4.5]], 3, C.cream, { shadow: 0 }); } },
      () => { name = makeName(); setName(); onName?.(name, false); if (!calm()) nm.animate([{ transform: 'scale(.8,1.15) rotate(-2deg)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: SPRING }); }, { sound: 'reroll' });
    // tap the name to write your own. The field sits near the top of the glass, so a phone keyboard never pushes the page about.
    const nameBtn = h('button', 'pp-btn pp-namebtn', nm); nameBtn.type = 'button'; nameBtn.setAttribute('aria-label', 'Write your own name');
    let desk = null; const write = () => {
      if (desk) return; say('press'); const f = h('input'), ok = wordButton('Done', () => finish(true), { size: 14, sound: null }), box = h('div', 'pp-nameform', f, ok), back = h('div', 'pp-namedesk', box); desk = back; f.type = 'text'; f.maxLength = 14; f.value = [...name].length > 14 ? '' : name; f.placeholder = 'Name'; f.setAttribute('aria-label', 'Planet name'); f.autocomplete = 'off'; f.autocapitalize = 'words'; f.spellcheck = false; f.enterKeyHint = 'done'; f.setAttribute('autocorrect', 'off');
      skin(box, (c, w, H) => { const p = cutRect(0, 0, w, H, 20, 15, 1); felt(c, p, TAG, { lift: 1.2, seed: 15 }); running(c, inset(p, 6), { color: C.persimmon, w: 1.9, len: 7, gap: 4.6 }); }, reach(1.2)); root.append(back); root.classList.add('writing');
      let shut = false; const finish = (save) => { if (shut) return; shut = true; const v = cleanName(f.value); if (save && v && v !== name) { name = v; setName(); onName?.(v, true); if (!calm()) nm.animate([{ transform: 'scale(.8,1.15)' }, { transform: 'none' }], { duration: 300, easing: SPRING }); } f.blur(); back.remove(); desk = null; root.classList.remove('writing'); scrollTo(0, 0); tag.focus({ preventScroll: true }); };
      let typed = f.value.length; f.addEventListener('input', () => { if (f.value.length > typed) say('type'); typed = f.value.length; });
      f.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.preventDefault(); finish(false); } });
      back.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === back) { e.preventDefault(); finish(true); } }); back._finish = finish; f.focus({ preventScroll: true }); f.select();
    }; nameBtn.addEventListener('click', write);
    const clays = tints(); let picked = Math.max(0, tint | 0); const lumps = clays.map(([label, col], i) => { const b = button(label, 'pp-clay', (c, w) => { const m = w / 2; if (picked === i) { const q = cutCircle(m, m, 19, 5, .3); running(c, q, { color: '#7a4a34', w: 2, len: 5, gap: 3.4, sh: .3 }); } const p = cutCircle(m, m, 13.5, i + 3, 1); c.save(); c.shadowColor = 'rgba(60,34,16,.45)'; c.shadowBlur = 10; c.shadowOffsetX = 3; c.shadowOffsetY = 6; c.fillStyle = col; trace(c, p); c.fill(); c.restore(); const g = c.createRadialGradient(m - 5, m - 6, 2, m, m, 16); g.addColorStop(0, light(col, .34)); g.addColorStop(.5, col); g.addColorStop(1, dark(col, .42)); c.fillStyle = g; trace(c, p); c.fill(); }, () => { const was = picked; picked = i; lumps[was]?.repaint(); b.repaint(); lumps.forEach((l, k) => l.setAttribute('aria-pressed', String(k === i))); onTint?.(i); }); b.setAttribute('aria-pressed', String(picked === i)); return b; });
    const camera = onPhoto ? cameraButton(() => onPhoto(name)) : null, sewn = goals.length ? h('div', 'pp-tagbadges', ...goals.slice(0, 3).map((g) => { const cv = h('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', g.label + (g.done ? ', done' : ', not this time')); whenArt(() => drawBadge(canvas(46, 46, cv, reach(.4)), g, 23, 22, 19)); return cv; })) : null;
    const stat = (v, l) => h('div', 'pp-stat', letters(String(v), { size: 24, color: '#3b6b46', shadow: .4 }), h('span', '', l)), laps = sum.bestLaps || 0;
    const res = [...(sum.residents || [])].map((t) => BY[t]).filter(Boolean), small = res.length > 12 || root.clientHeight < 480 ? 32 : res.length > 6 ? 38 : 46, crew = h('div', 'pp-crew', ...res.map((f) => { const b = badge(f, small, { lift: .3 }); b.setAttribute('role', 'img'); b.setAttribute('aria-label', f.name); return b; }));
    const left = sum.left | 0, cloth = h('canvas'); if (sum.next) swatch(canvas(46, 40, cloth, reach(.5)), 46, 40, sum.next.id); const next = sum.next ? h('div', 'pp-next', cloth, h('div', '', h('b', '', 'Next, ' + sum.next.name), left > 0 ? h('span', '', left + (left > 1 ? ' friends' : ' friend') + ' still to meet') : null)) : null;
    const go = wordButton('Tuck it in', () => end(() => onTuck(name)), { size: 21, sound: 'tuck' }), keep = wordButton('Keep playing', () => end(onKeep), { quiet: true, size: 14, color: '#65462a', sound: 'close' });
    tag.append(h('div', 'pp-tagbody', h('div', 'pp-nm', nameBtn, reroll), h('div', 'pp-clays', ...lumps), h('div', 'pp-stats', stat(Math.round(sum.wonder || 0).toLocaleString('en-US'), 'wonder'), stat(laps, laps === 1 ? 'best lap' : 'best laps')), sewn, crew, next), h('div', 'pp-tagrow', camera, go), keep); wrap.append(tag); root.append(wrap); setName(); let nmW = tag.clientWidth; const refit = new ResizeObserver(() => { if (tag.clientWidth && tag.clientWidth !== nmW) { nmW = tag.clientWidth; setName(); } }); refit.observe(tag);
    skin(tag, (c, w, H) => {
      const q = [], cut = 40, raw = cutRect(0, 0, w, H, 20, 21, 1.1); for (let i = 0; i < raw.length; i += 2) { let [x, y] = [raw[i], raw[i + 1]]; const l = cut - (x + y), r = cut - (w - x + y); if (l > 0) { x += l / 2; y += l / 2; } if (r > 0) { x -= r / 2; y += r / 2; } q.push(x, y); }
      felt(c, q, TAG, { lift: 1.3, seed: 21 }); running(c, inset(q, 8), { color: C.persimmon, w: 2.2, len: 8, gap: 5 });
      const x = w / 2, y = 21, ring = cutCircle(x, y, 13, 3, .5); felt(c, ring, C.rose, { lift: .25 }); running(c, inset(ring, 3.4), { color: C.cream, w: 1.5, len: 4, gap: 3 }); c.fillStyle = '#121c25'; c.beginPath(); c.arc(x, y, 5.4, 0, 7); c.fill();
    }, reach(1.3));
    const string = h('canvas', 'pp-string'), sc = canvas(120, 120, string); satin(sc, [samplePath('M 56 110 C 42 92 52 64 78 60 C 98 58 92 80 78 88 C 70 94 64 102 63 110')[0]], 3.8, C.cream, { shadow: .8 }); tag.append(string);
    cur = { kind: 'finale', el: tag, scrim: wrap, finale: true }; if (!sum.name) onName?.(name, false); // the name on the tag is the planet's name from the start ctx.changed?.(); say('open', { sheet: 'finale' });
    tag.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(70vh) rotate(9deg)' }, { transform: 'translateY(-10px) rotate(-3deg)', offset: .55 }, { transform: 'translateY(2px) rotate(1.4deg)', offset: .78 }, { transform: 'none' }], { duration: 780, easing: 'ease-out' });
    if (!calm()) [...crew.children].forEach((b, i) => b.animate([{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'none' }], { duration: 320, delay: 420 + i * 45, easing: SPRING, fill: 'backwards' }));
    setTimeout(() => tag.isConnected && tag.focus({ preventScroll: true }), 50);
    function end(fn) { if (cur?.el !== tag) return; cur = null; ctx.changed?.(); wrap.style.pointerEvents = 'none'; tag.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-2deg)', offset: .3 }, { transform: 'translateY(90vh) rotate(7deg)' }], { duration: 360, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => { refit.disconnect(); wrap.remove(); }); fn?.(); }
    cur.keep = () => end(onKeep); return cur;
  }

  addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (!cur || ctx.over?.() || (e.key === ' ' || e.key === 'Enter') && e.target.classList?.contains('pp-hold')) return; if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cur.finale ? cur.keep() : close(); } else if (e.key !== 'Tab') { if (root.contains(document.activeElement)) e.stopImmediatePropagation(); if (/^Arrow|^Page/.test(e.key) && cur.scroll) cur.scroll.scrollBy({ top: { ArrowUp: -90, ArrowDown: 90, PageUp: -400, PageDown: 400 }[e.key] || 0, behavior: 'smooth' }); } }, true);
  return { album, pocket, finale, close, cameraButton, get insets() { const f = cur?.finale; if (!f) return null; const side = root.classList.contains('side'); return side ? { right: root.clientWidth - cur.el.offsetLeft, bottom: 0 } : { right: 0, bottom: cur.el.offsetHeight + 16 }; }, get open() { return cur?.kind || null; } };
}
