// The album's other two pages: the year as contact sheets, and the cat book. Mixed into UI (src/ui.js).
import { icon, waxRing } from './icons.js';
import { load, calMonth, litIn } from '../save.js';

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = n => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const shortDate = key => { const [y, m, d] = String(key).split('-').map(Number); return `${d} ${MONTH[m - 1].slice(0, 3)} ${y}`; };
export const longDate = key => { const [y, m, d] = String(key).split('-').map(Number); return `${d} ${MONTH[m - 1]} ${y}`; };
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- cat portraits: one head, six coats (and a plain one for anything new)
const HEAD = 'M22 62C17 50 19 38 21 30L24 12 41 24C47 22 53 22 59 24L76 12 79 30C81 38 83 50 78 62 73 76 62 82 50 82S27 76 22 62Z';
const COAT = {
  ginger: { a: '#dd8430', eye: '#9be04a', p: '<g stroke="#a94f17" stroke-width="5"><path d="M50 22v13M40 24l2 10M60 24l-2 10M19 48l12 3M18 60l12-1M81 48l-12 3M82 60l-12-1"/></g><ellipse cx="50" cy="68" rx="17" ry="13" fill="#f3dcb4"/>' },
  calico: { a: '#f1e8d8', eye: '#ffc23a', p: '<path d="M18 8h30c2 14-2 30-14 34S16 40 18 8Z" fill="#33302f"/><path d="M58 8h24v44c-10 4-20-2-22-14Z" fill="#d47a2c"/>' },
  grey: { a: '#949ba5', eye: '#ffb02e', p: '<g stroke="#59606b" stroke-width="5"><path d="M50 22v13M40 24l2 10M60 24l-2 10M19 48l12 3M81 48l-12 3"/></g><ellipse cx="50" cy="68" rx="17" ry="13" fill="#e2e0d8"/>' },
  tux: { a: '#2b2d35', eye: '#8fe06a', p: '<path d="M50 40c4 12 16 16 18 28 0 10-8 16-18 16s-18-6-18-16c2-12 14-16 18-28Z" fill="#efeae0"/>' },
  soot: { a: '#35333f', eye: '#ffb21e', p: '' },
  siamese: { a: '#eee0c8', eye: '#6fc0ff', p: '<path d="M20 8h22L30 34H16ZM80 8H58l12 26h14Z" fill="#54392c"/><ellipse cx="50" cy="60" rx="21" ry="20" fill="#54392c" opacity=".88"/>' },
};
// A look from art/daily.js: {kind, a main, b second, c third, eye}
const FROM = {
  plain: () => '', tabby: l => `<g stroke="${l.b}" stroke-width="5"><path d="M50 22v13M40 24l2 10M60 24l-2 10M19 48l12 3M18 60l12-1M81 48l-12 3M82 60l-12-1"/></g><ellipse cx="50" cy="68" rx="17" ry="13" fill="${l.c}"/>`,
  patch: l => `<path d="M18 8h30c2 14-2 30-14 34S16 40 18 8Z" fill="${l.b}"/><path d="M58 8h24v44c-10 4-20-2-22-14Z" fill="${l.c}"/>`,
  tortie: l => `<path d="M50 8H16v44c14 6 20-4 34 2 8-14-4-28 0-46Z" fill="${l.b}"/><path d="M62 30l20-6v30l-16 4ZM36 66l16 2 4 16H36ZM28 28l10 4-4 10-10-2Z" fill="${l.c}"/>`,
  tux: l => `<path d="M50 40c4 12 16 16 18 28 0 10-8 16-18 16s-18-6-18-16c2-12 14-16 18-28Z" fill="${l.b}"/>`,
  van: l => `<path d="M16 8h28c2 12 0 22-6 30-8 4-18 2-22-4ZM84 8H56c-2 12 0 22 6 30 8 4 18 2 22-4Z" fill="${l.b}"/>`,
  point: l => `<path d="M20 8h22L30 34H16ZM80 8H58l12 26h14Z" fill="${l.a}"/><ellipse cx="50" cy="60" rx="21" ry="20" fill="${l.a}" opacity=".88"/>`,
};
const fromLook = l => l && FROM[l.kind] ? { a: l.kind === 'point' ? l.b : l.a, eye: l.eye, p: FROM[l.kind](l) } : null;
const dim = h => { const n = parseInt(String(h).replace('#', ''), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) < 90; };
let uid = 0;
export const catSVG = (coat, look) => {
  const c = fromLook(look) || COAT[coat], id = 'cat' + ++uid;
  if (coat === null) return `<svg viewBox="0 0 100 94" aria-hidden="true"><path d="${HEAD}" fill="none" stroke="currentColor" stroke-width="3" opacity=".55"/><path d="M34 52q5 5 10 0M56 52q5 5 10 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity=".55"/></svg>`;
  const k = c || COAT.grey;
  return `<svg viewBox="0 0 100 94" fill="none" stroke-linecap="round" aria-hidden="true"><clipPath id="${id}"><path d="${HEAD}"/></clipPath><path d="${HEAD}" fill="${k.a}"/><g clip-path="url(#${id})">${k.p}</g><path d="M27 19l3 13 8-7ZM73 19l-3 13-8-7Z" fill="#e79a90" opacity=".8"/><ellipse cx="38" cy="51" rx="6.5" ry="7.5" fill="${k.eye}"/><ellipse cx="62" cy="51" rx="6.5" ry="7.5" fill="${k.eye}"/><ellipse cx="38" cy="51" rx="2.3" ry="6" fill="#0b0a0c"/><ellipse cx="62" cy="51" rx="2.3" ry="6" fill="#0b0a0c"/><path d="M46.5 62h7L50 66Z" fill="#e98f88"/><path d="M50 66q-5 6-9 2M50 66q5 6 9 2" stroke="${coat === 'soot' || coat === 'siamese' || (look && dim(look.kind === 'tux' ? look.b : look.a)) ? '#c9bfb0' : '#3a2420'}" stroke-width="2"/><path d="M30 63 13 60M30 67l-16 3M70 63l17-3M70 67l16 3" stroke="#f4eee2" stroke-width="1.5" opacity=".8"/></svg>`;
};

export const Year = {
  _tabs(on) {
    const n = el('nav', 'tabs');
    for (const [id, ico, label] of [['album', 'album', 'Prints'], ['year', 'nights', 'Year'], ['cats', 'cat', 'Cats']]) { const b = this._btn('tab' + (id === on ? ' at' : ''), `${icon(ico)}<span>${label}</span>`, () => { if (id !== this.screen) this._go(id); }); if (id === on) b.setAttribute('aria-current', 'page'); n.append(b); }
    return n;
  },
  _dayKey() { try { return this.daily?.keyFor ? this.daily.keyFor(new Date()) : dateKey(); } catch { return dateKey(); } },
  _tonight(key = this._dayKey()) { this._tn ||= {}; if (!(key in this._tn)) { let t = null; try { t = this.daily?.tonight?.(key) || null; } catch { /* a plain card */ } this._tn[key] = t; } return this._tn[key]; },
  _playDaily(key) { const t = this._tonight(key); if (t) this.setNight(t); this.h.daily?.(key); },
  _canDaily() { return !!this.h.daily && !!this.daily?.tonight && (this.m.unlocked > 1 || this.m.photos.length > 0); },
  _allDone() { return this.m.nights.every((_, i) => this._lastPhoto(i)); },

  _year(s) {
    this._yHead = this._head('Year', () => this._leaveTo('title')); this._yCount = el('p', 'gcount'); this._yHead.append(this._yCount);
    this._yName = el('h2', 'yname'); this._ySheet = el('div', 'sheet'); this._yInfo = el('div', 'yinfo');
    this._yPrev = this._btn('round', icon('prev'), () => this._toMonth(-1), { label: 'Month before' }); this._yNext = this._btn('round', icon('next'), () => this._toMonth(1), { label: 'Month after' });
    const nav = el('div', 'ynav'); nav.append(this._yPrev, this._yName, this._yNext);
    this._yText = el('p', 'ytext'); this._yGo = this._btn('main', '', () => this._playDaily(this._yKey), { snd: 'shutter' }); this._yGo.dataset.primary = ''; this._yInfo.append(this._yText, this._yGo);
    const body = el('div', 'ybody'); body.append(nav, this._ySheet); s.append(this._yHead, this._tabs('year'), body, this._yInfo);
  },
  _fill_year(s, d, again) { if (again) return; this._today = this._dayKey(); this._yKey = this._today; this._ym = this._today.slice(0, 7); const y = this._today.slice(0, 4), n = litIn(y); this._yHead.querySelector('h1').textContent = y; this._yCount.innerHTML = `<b>${n}</b><span>${n === 1 ? 'night lit' : 'nights lit'}</span>`; this._month(); },
  _toMonth(d) { let [y, m] = this._ym.split('-').map(Number); m += d; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } const k = `${y}-${two(m)}`; if (k > this._today.slice(0, 7) || y < 2026) return; this._ym = k; this._yHead.querySelector('h1').textContent = y; const n = litIn(String(y)); this._yCount.firstChild.textContent = n; this._month(); if (!this._still()) this._ySheet.animate([{ transform: `translateX(${d * 30}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'ease-out' }); },
  _month() {
    const [y, m] = this._ym.split('-').map(Number), days = new Date(y, m, 0).getDate(), done = calMonth(this._ym); this._yName.textContent = MONTH[m - 1]; this._ySheet.textContent = '';
    this._yNext.disabled = this._ym >= this._today.slice(0, 7); this._yPrev.disabled = this._ym <= '2026-01';
    this._yCells = []; for (let i = 1; i <= days; i++) {
      const key = `${this._ym}-${two(i)}`, r = done[two(i)], later = key > this._today;
      const b = this._btn('cell' + (r ? ' lit' : '') + (later ? ' later' : ''), `<span class="shot">${r?.t ? `<img alt="" src="${esc(r.t)}" draggable="false">` : ''}</span><b>${i}</b>${waxRing()}`, () => this._pick(key), { label: `${longDate(key)}${r ? `, ${r.n}` : later ? ', not yet' : ''}` }); if (later) b.disabled = true; b.dataset.k = key; this._ySheet.append(b); this._yCells.push(b);
    }
    this._pick(this._yKey.startsWith(this._ym) ? this._yKey : this._yCells.filter(b => !b.disabled).at(-1).dataset.k);
  },
  _pick(key) {
    this._yKey = key; for (const b of this._yCells) b.classList.toggle('at', b.dataset.k === key);
    const r = calMonth(key.slice(0, 7))[key.slice(8)], t = this._tonight(key); this._yText.innerHTML = `<b>${esc(r?.n || t?.name || 'Quiet lot')}</b><span>${key === this._today ? 'Tonight' : longDate(key)}</span>`;
    this._yGo.innerHTML = `${icon('play')}<span>${r ? 'Drive again' : 'Drive'}</span>`; this._yGo.hidden = !this._canDaily();
  },

  _cats(s) { const h = this._head('Cats', () => this._leaveTo('title')); this._cCount = el('p', 'gcount'); h.append(this._cCount); this._cGrid = el('div', 'catgrid scrolls'); s.append(h, this._tabs('cats'), this._cGrid); },
  _fill_cats() {
    const met = new Map(); this.m.nights.forEach((n, i) => { if (n.cat && this._stampsOf(i)[0]) met.set(n.cat.name, { ...n.cat, where: n.name }); });
    for (const c of Object.values((this.persist ? load().cats : this.m.cats) || {})) if (c?.name && !met.has(c.name)) met.set(c.name, c);
    const look = c => c.look || this.daily?.CATS?.find(x => x.name === c.name)?.look, shy = this.m.nights.filter((n, i) => n.cat && !this._stampsOf(i)[0]); this._cCount.innerHTML = `<b>${met.size}</b><span>met</span>`;
    this._cGrid.innerHTML = [...met.values()].map(c => `<figure>${catSVG(c.coat || 'grey', look(c))}<figcaption><b>${esc(c.name)}</b>${esc(c.where || '')}</figcaption></figure>`).join('') + shy.map(n => `<figure class="shy">${catSVG(null)}<figcaption><b>Asleep</b>${esc(n.name)}</figcaption></figure>`).join('');
  },
};
