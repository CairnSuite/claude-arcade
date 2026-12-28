// The album: a printed calendar, one page a month. Every past night can be driven whenever you like.
import { ICON } from './art.js';

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const INKS = ['#a8452a', '#a83a5e', '#2f6d9c', '#6146a0', '#7a5038', '#3b4a9e', '#236f6b', '#3d7a5c', '#8a6412', '#2f5aa8', '#92294c', '#1f6b48'];
const STAMPS = [['s', 1, 'Streets'], ['h', 2, 'Hill'], ['f', 4, 'Found']], GOLDS = 3;
const two = n => String(n).padStart(2, '0'), iso = (y, m, d) => `${y}-${two(m + 1)}-${two(d)}`, daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const parts = s => { const [y, m, d] = s.split('-').map(Number); return { y, m: m - 1, d }; };
const bits = n => (n & 1) + (n >> 1 & 1) + (n >> 2 & 1), mmss = s => { s = Math.round(s); return `${s / 60 | 0}:${two(s % 60)}`; };
const hex = h => /^#[0-9a-f]{6}$/i.test(h || '') ? h : null, plain = v => String(v ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const lum = h => [1, 3, 5].reduce((n, i, k) => n + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [.2126, .7152, .0722][k], 0);
const mark = (k, on) => `<svg class="am ${k}${on ? ' on' : ''}" viewBox="0 0 12 12" aria-hidden="true">${{ s: '<circle cx="6" cy="6" r="4.6"/>', h: '<path d="M6 1 11.2 10.6H.8z"/>', f: '<rect x="1.6" y="1.6" width="8.8" height="8.8" rx="1.6"/>' }[k]}</svg>`;
/** A small truck printed in a paint. */
const truck = p => { const [a, b] = p?.swatch || ['#ff5a3c', '#fff0d8'], c = p?.dark || '#c93c2c', e = p?.blade || '#ffc93c'; return `<svg class="atruck" viewBox="0 0 72 44" aria-hidden="true"><g stroke="#171a3a" stroke-width="2" stroke-linejoin="round"><path fill="${b}" d="M30 6h20l3 14H28z"/><path fill="#ffd98a" d="M33.5 10h13l1.6 8H32.4z"/><path fill="${a}" d="M15 19h52v15H13z"/><path fill="${c}" d="M52 14h15v8H52z"/><path fill="${e}" d="M10 13c-6 7-6 17-1 24l-6 1C-1 29 0 19 5 11z"/><circle cx="24" cy="35" r="7" fill="#23232e"/><circle cx="56" cy="35" r="7" fill="#23232e"/><circle cx="24" cy="35" r="2.6" fill="${b}"/><circle cx="56" cy="35" r="2.6" fill="${b}"/><circle cx="17" cy="24" r="3" fill="#fff1cf"/></g></svg>`; };

export function albumNode({ el, btn, close, save = {}, today, play, paints = [], months = [], goal = 10, first = '2026-01-01', date }) {
  const days = save.days || {}, now = parts(today), start = parts(first), ok = d => d >= first && d <= today;
  let sel = date && ok(date) ? date : today, { y, m } = parts(sel), swiped = -1e4;

  const node = el('<div class="scr album"><h1 class="blade atitle"><small>Album</small>Tonight</h1><div class="abook"></div><div class="adesk"><div class="ainfo" aria-live="polite"></div></div></div>');
  const book = node.querySelector('.abook'), info = node.querySelector('.ainfo');
  const back = btn('plate white icon aback', '', 'back', close, { aria: 'Back', sound: 'uiBack' });
  const go = btn('plate go wide', 'Play', '', () => play(sel), { build: true });
  node.prepend(back); node.querySelector('.adesk').append(go);
  node.primary = go; // for show(..., { primary })

  const at = (yy, mm) => yy * 12 + mm, canPrev = () => at(y, m) > at(start.y, start.m), canNext = () => at(y, m) < at(now.y, now.m);

  function page(dir = 0) {
    const M = months[m] || {}, ink = hex(M.ink) || INKS[m], paint = paints.find(p => p.id === M.paint) || paints.find(p => p.from === m);
    const n = daysIn(y, m), lead = new Date(y, m, 1).getDay(), played = Array.from({ length: n }, (_, i) => iso(y, m, i + 1)).filter(d => days[d]).length;
    const done = played >= goal || !!(paint && save.paints?.includes(paint.id)), name = M.name && M.name !== NAMES[m] ? M.name + (m >= 4 && m <= 9 ? ', down south' : '') : ''; // May to October the truck is in the southern mountains, where it is winter
    const sheet = el(`<section class="asheet${dir ? dir > 0 ? ' fromr' : ' froml' : ''}" style="--ink2:${ink};--on:${lum(ink) > .3 ? '#171a3a' : '#fff6e2'};--rows:${Math.ceil((lead + n) / 7)}">
      <header class="ahead"><i data-p></i><h2><b>${NAMES[m]} <span>${y}</span></b>${name ? `<em>${plain(name)}</em>` : ''}</h2><i data-n></i></header>
      <div class="aweek" aria-hidden="true">${[...'SMTWTFS'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="agrid" role="group" aria-label="${NAMES[m]} ${y}"></div>
      <footer class="afoot${done ? ' done' : ''}">${truck(paint)}<div class="aprog"><b>${played < goal ? `${played} of ${goal} nights` : `${played} nights`}</b>${paint ? `<span>${plain(paint.name)} paint</span>` : ''}</div>${done ? '<strong class="aearned">Earned</strong>' : `<div class="apips" aria-hidden="true">${Array.from({ length: goal }, (_, i) => `<i${i < played ? ' class="on"' : ''}></i>`).join('')}</div>`}</footer></section>`);
    const prev = btn('aturn', '', 'left', () => turn(-1), { aria: 'Previous month', quick: true }), next = btn('aturn anext', '', 'left', () => turn(1), { aria: 'Next month', quick: true });
    prev.disabled = !canPrev(); next.disabled = !canNext(); sheet.querySelector('[data-p]').replaceWith(prev); sheet.querySelector('[data-n]').replaceWith(next);
    const grid = sheet.querySelector('.agrid');
    for (let d = 1; d <= n; d++) {
      const id = iso(y, m, d), r = days[id], open = ok(id), label = `${NAMES[m]} ${d}${id === today ? ', today' : ''}${r ? `, played, ${bits(r.s | 0)} of 3 stamps${r.g ? `, ${bits(r.g | 0)} gold` : ''}` : ''}`;
      const b = btn(`aday${r ? ' got' : ''}${id === today ? ' now' : ''}${open ? '' : ' off'}`, '', '', () => pick(id), { aria: label, quick: true });
      b.dataset.d = id; b.disabled = !open; b.tabIndex = -1; if (d === 1) b.style.gridColumnStart = lead + 1;
      if (r) {
        const pic = el('<span class="apic"></span>');
        if (r.p) { const i = new Image(); i.alt = ''; i.draggable = false; i.decoding = 'async'; i.src = r.p; i.onerror = () => i.replaceWith(el(ICON.nights)); pic.append(i); } else pic.append(el(ICON.nights));
        b.append(pic, el(`<span class="amarks">${STAMPS.map(([k, v]) => mark(k, r.s & v)).join('')}</span>`)); if (r.g) b.append(el(`<span class="agold">${ICON.star}</span>`));
      }
      b.append(el(`<span class="anum">${d}</span>`)); if (id === today && !r) b.append(el('<span class="atoday">Today</span>'));
      grid.append(b);
    }
    book.replaceChildren(sheet);
  }

  function pick(id, focus) {
    if (performance.now() - swiped < 350) return;
    sel = id; const r = days[id], p = parts(id), when = new Date(p.y, p.m, p.d).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
    for (const b of book.querySelectorAll('.aday')) { const on = b.dataset.d === id; b.classList.toggle('sel', on); b.tabIndex = on ? 0 : -1; b.setAttribute('aria-pressed', on); if (on && focus) b.focus({ preventScroll: true }); }
    const facts = r ? [r.h > 0 ? `<span><small>Best hill</small><b>${(+r.h).toFixed(1)} m</b></span>` : '', r.t > 0 ? `<span><small>Time</small><b>${mmss(r.t)}</b></span>` : '',
      r.s ? `<span class="agot">${STAMPS.filter(s => r.s & s[1]).map(s => `<i>${mark(s[0], 1)}${s[2]}</i>`).join('')}</span>` : ''].join('') : '<span><b>Fresh snow</b></span>';
    const stars = r?.g ? `<span class="astars" role="img" aria-label="${bits(r.g)} of ${GOLDS} gold">${Array.from({ length: GOLDS }, (_, i) => ICON.star.replace('class="i ', `class="i ${i < bits(r.g) ? 'on ' : ''}`)).join('')}</span>` : '';
    info.innerHTML = `<h3>${id === today ? 'Tonight' : when}${stars}</h3><div class="afacts">${facts}</div>`;
    go.querySelector('span').textContent = r ? 'Play again' : 'Play'; go.setAttribute('aria-label', `${r ? 'Play again' : 'Play'}, ${when}`);
  }

  // Which night a fresh page offers: tonight, or the latest one still waiting.
  const offer = () => { if (y === now.y && m === now.m) return today; const all = Array.from({ length: daysIn(y, m) }, (_, i) => iso(y, m, i + 1)).filter(ok); return all.filter(d => !days[d]).at(-1) || all.at(-1); };
  function turn(dir, id, focus) {
    if (dir < 0 ? !canPrev() : !canNext()) return;
    const act = document.activeElement, arrow = act?.classList.contains('aturn'), inside = !arrow && book.contains(act); swiped = -1e4;
    const k = at(y, m) + dir; y = k / 12 | 0; m = k % 12; page(dir); pick(id || offer(), focus || inside);
    if (arrow) { const [p, q] = book.querySelectorAll('.aturn'), a = dir < 0 ? p : q; (a.disabled ? dir < 0 ? q : p : a).focus({ preventScroll: true }); }
  }

  // Swipe turns the page. The press that ends a swipe never picks a day.
  let from = null;
  book.addEventListener('pointerdown', e => { from = e.isPrimary ? [e.clientX, e.clientY] : null; });
  node.addEventListener('pointerup', e => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = null; if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { turn(dx < 0 ? 1 : -1); swiped = performance.now(); } });
  node.addEventListener('pointercancel', () => { from = null; });

  node.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], flip = { PageUp: -1, PageDown: 1 }[e.key];
    if (flip) { e.preventDefault(); e.stopPropagation(); turn(flip); return; }
    if (!step || !e.target.closest?.('.agrid')) return;
    const p = parts(sel), t = new Date(p.y, p.m, p.d + step), id = iso(t.getFullYear(), t.getMonth(), t.getDate());
    if (!ok(id)) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); go.focus({ preventScroll: true }); } return; }
    e.preventDefault(); e.stopPropagation(); swiped = -1e4; const q = parts(id), d = at(q.y, q.m) - at(y, m); if (d) turn(Math.sign(d), id, true); else pick(id, true);
  });

  // Moving the keyboard focus onto a day selects it.
  book.addEventListener('focusin', e => { const d = e.target.dataset?.d; if (d && d !== sel && node.closest('[data-kbd]')) pick(d); });

  page(); pick(sel);
  return node;
}
