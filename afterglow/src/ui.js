// AFTERGLOW interface.  import {UI} from './ui.js'; const ui = new UI(document.getElementById('ui'), handlers)
//
// Extras on top of the basic interface (all optional):
//
// DATA. The UI reads photos, stamps, unlocked nights, best, car, muted and settings from save.js by itself every time a screen opens,
//   and writes muted, settings and car back itself. Give it the real names once and it needs nothing else:
//       ui.setModel({nights: LOTS, cars: CARS})        // any field may also be passed in show(screen, data)
//   night.goals = ['Found the cat','Bouquet of 8','Perfect circle']   three stamp labels per night (sensible defaults built in).
//   Until then the names, unlocks and flowers from the design doc are used.
//
// NAVIGATION. Menus move between title, nights, garage, album and settings by themselves and tell you with
//       handlers.screen(name)                          // point the camera at the right thing; calling ui.show(name) again is harmless
//   play, dawn, resume, retry, next and quit do NOT change the screen: call ui.show('hud'), ui.show('title') ... when you are ready.
//   On the title a tap anywhere that is not a button also plays. A brand new player sees only the big button.
//   Garage: handlers.carHover(id) when a car comes into view (locked ones too), handlers.car(id) straight after if it is unlocked.
//
// KEYS. The UI owns Escape and P (pause, resume, back) and M (mute) and calls stopImmediatePropagation on what it uses. WASD, arrows and
//   Space are left alone while the screen is 'hud', so main.js should not listen for Escape, P or M.
//
// EXTRA HANDLERS   sfx(name, {n,power})  'ui' 'uiBack' 'shutter' 'develop' 'stamp' 'unlock'  -> forward to Audio.play
// SETTINGS KEYS    handlers.setting('vibration', bool), handlers.setting('calm', bool). Sound goes through handlers.mute(bool).
// hud()            clock: seconds or a ready string. bouquet: fireflies riding with you. mode 'dawn' shows score and clock.
// markers()        angle in radians, same sense as heading (0 = right, grows clockwise). Pass [] to clear. kinds: lamp (default) cat heart broom.
// hud lanterns     glow 0..1 fills eight lanterns; heart:true lights the big one. No extra calls needed.
// photo()          stamps[i].got should mean earned in THIS photo; pass the same three to addPhoto({stamps}) so the album prints match.
//                  With none earned the print has a plain foot. blob may be a Promise. date (ms) optional. Also sfx 'develop' then one 'stamp' per ink stamp. stamps[i].kind optional
//                  (cat bouquet perfect eight great chain broom wake), otherwise read from the label.
// stats.dawn       true on a saved photo files it in the album as Till Dawn and never counts it as a finished night.
// dawnOver data    {score, best, isBest, stats:{flowers,loops,bouquet,time}, blob?}
// ROUND TWO
//   ui.show('title', {resume:{night, name, glow}|null})   the big button becomes "Keep going" and calls handlers.resumeRun(). Pass it each time.
//   ui.toast(text, {x,y,kind})   places itself. Praise that lands within 0.4 s becomes one group of lines; 'stamp' and 'cat' are paper slips that
//                  queue. One group and one slip at most. Give the loop's own position; do not offset for stacking.
//   ui.hint(kind, {name})        'heart' says "Circle " + name, so pass "the sign". Without a name it uses the current night's own.
//   ui.hud({... clock, showClock, dawn})   nights: clock = seconds driven, shown only with showClock (or the setting if you leave it out).
//                  dawn:true is the same as mode:'dawn'. The chain bar exists in Till Dawn only.
//   ui.photo({... time, best, swift, newBest})            seconds
//   night.swift (seconds) and night.toy ({name, icon}) in setModel; toys have built-in defaults. Best times come from save.js runs[night].best
//   handlers.setting('bright', 0|1|2) and setting('showClock', bool).  The UI also calls handlers.pause() when the page is hidden during play.
// TONIGHT'S LOT  ui.setModel({daily:{tonight, keyFor, CATS}}) (the functions from art/daily.js) plus handlers.daily(key) switch on the title card, the year
//   page and, once all six nights have a print, the big button. The UI calls setNight(tonight(key)) before handlers.daily(key).
//   ui.setNight(index | {name, heart, goals:[label | {label,kind}]})      for a resumed daily run pass resume:{key, name, glow}
//   ui.photo({daily:key, name, stats, stamps, ...}): the print carries the lot's name and the date; the main button is Done -> handlers.quit().
//   Then save.js saveDaily({...}) once. ui.show('pause', {daily:true}) shows the daily goals (automatic after setNight).
//   screen('year') and screen('cats') are new names in handlers.screen.
// ui.screen, ui.input ('touch' | 'keys' | 'mouse'), ui.buzz(ms or pattern) (respects the vibration setting)
import { icon, stampMark, stampURL, stampKind, flowerSVG, carSVG, heartSVG, waxRing } from './ui/icons.js';
import { composePrint, savePrint, canShare, printAspect, photoFoot, didIt, LAY, STAMP } from './ui/print.js';
import { load, store, getPrint, calMonth } from './save.js';
import { HowTo } from './ui/howto.js';
import { Year, longDate, shortDate } from './ui/year.js';
import { isApp, exit, canVibrate, vibrate, onHide } from './native.js';

const TOYS = { corner: { name: 'Loops', icon: 'loop' }, drivein: { name: 'Projector', icon: 'spot' }, fair: { name: 'Runaway horses', icon: 'horse' }, harbour: { name: 'Fog', icon: 'fog' }, rooftop: { name: 'Air vents', icon: 'vent' }, snow: { name: 'Snowballs', icon: 'snowball' } };
const HEART_NAME = { sign: 'the sign', screen: 'the big screen', ferris: 'the Ferris wheel', lighthouse: 'the lighthouse', balloon: 'the balloon', pine: 'the pine tree' };
const NIGHTS = [
  ['corner', 'Corner Store', 'sign', 'Perfect circle'], ['drivein', 'The Drive-In', 'screen', 'Three big scenes'], ['fair', 'Fairground', 'ferris', 'Bring the horses home'],
  ['harbour', 'Harbour', 'lighthouse', 'Great bloom'], ['rooftop', 'Rooftop', 'balloon', 'Ride every vent'], ['snow', 'First Snow', 'pine', 'Build a snowman'],
].map(([id, name, heart, skill]) => ({ id, name, heart, toy: TOYS[id], goals: ['Find the cat', 'Firefly bouquet', skill] }));
const CARS = [['pip', 'Pip', 0, 'daisy'], ['loaf', 'Loaf', 2, 'tulip'], ['scoop', 'Scoop', 5, 'dandelion puff'], ['wedge', 'Wedge', 8, 'star lily'], ['biscuit', 'Biscuit', 12, 'poppy'], ['comet', 'Comet', 16, 'fern-spark']]
  .map(([id, name, unlock, species]) => ({ id, name, unlock, species }));
const FLOWER_NAME = { 'dandelion puff': 'Dandelion', dandelion: 'Dandelion', 'fern-spark': 'Fern spark', fern: 'Fern spark', 'star lily': 'Star lily', lily: 'Star lily' };
const HINT = { steer: ['Drag to drive', 'Drive with these'], circle: ['Circle the lamp', 'Circle the lamp'], broom: ['Circle the sweeper', 'Circle the sweeper'] };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = n => Math.round(Number(n) || 0).toLocaleString('en-US');
const mmss = t => typeof t === 'string' ? t : `${Math.floor(Math.max(0, t || 0) / 60)}:${String(Math.floor(Math.max(0, t || 0) % 60)).padStart(2, '0')}`;
const day = t => new Date(t).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const SPRING = 'linear(0,.34 7%,.83 15%,1.09 24%,1.12 30%,1.03 42%,.98 55%,1)';

export class UI {
  constructor(root, handlers = {}, { persist = true } = {}) {
    this.root = root; this.h = handlers; this.persist = persist; this.screen = 'none';
    this.m = { nights: NIGHTS, cars: CARS, photos: [], stamps: {}, unlocked: 1, best: { score: 0 }, runs: {}, car: 'pip', muted: false, settings: { vibration: true, calm: false } };
    this.input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    root.classList.add('ag');
    root.classList.toggle('app', isApp()); this.S = {}; this._switches = []; this._back = 'title'; this._t0 = 0;
    root.append(this.shade = el('div', 'shade'));
    this._buildHud(); this._buildOverlay();
    this._sync(); this._listen(); this._paintSwitches();
    root.dataset.screen = 'none';
  }

  /* ================= data ================= */
  setModel(d) { if (d.daily) { this.daily = d.daily; this._tn = {}; } this._over = { ...this._over, ...d }; this._sync(); }
  _sync(d) {
    if (this.persist) { const s = load(), m = this.m; m.photos = s.photos; m.stamps = s.stamps; m.unlocked = s.unlocked; m.best = s.best; m.car = s.car; m.muted = s.muted; m.settings = s.settings; m.runs = s.runs; }
    for (const src of [this._over, d]) if (src) for (const k of ['nights', 'cars', 'photos', 'stamps', 'unlocked', 'best', 'runs', 'cats', 'car', 'muted', 'settings']) if (src[k] != null) {
      this.m[k] = k === 'nights' ? src.nights.map((n, i) => ({ id: n.id, name: n.name, heart: n.heart?.type || n.heart || NIGHTS[i]?.heart, cat: n.cat, swift: n.swift || 0, toy: n.toy || TOYS[n.id] || TOYS.corner, ...this._goalSet(n.goals || n.stampLabels || NIGHTS[i]?.goals || NIGHTS[0].goals) }))
        : k === 'car' ? (src.car.id || src.car) : k === 'best' && typeof src.best === 'number' ? { score: src.best } : src[k];
      if (this.persist && k !== 'nights' && k !== 'cars' && src === this._over) delete this._over[k];
    }
    this._paintSwitches();
    this.root.classList.toggle('calm', this._still());
  }
  _goalSet(g) { return { goals: g.map(x => x?.label ?? x), kinds: g.map((x, k) => x?.kind || stampKind(k, x?.label ?? x)) }; }
  _kind(n, k) { return n.kinds?.[k] || stampKind(k, n.goals[k]); }
  _cur() { return this._lot || this.m.nights[this._playing ?? this._nextNight()]; }
  _night(v) { const n = this.m.nights; if (v && typeof v === 'object') v = v.id; const i = typeof v === 'number' ? v : n.findIndex(x => x.id === v || x.name === v); return clamp(i, 0, n.length - 1); }
  _stampsOf(i) { const s = this.m.stamps, a = Array.isArray(s) ? s[i] : s[this.m.nights[i].id]; return a || [false, false, false]; }
  _total() { let n = 0; for (let i = 0; i < this.m.nights.length; i++) for (const b of this._stampsOf(i)) if (b) n++; return n; }
  _lastPhoto(i) { const p = this.m.photos; for (let k = p.length - 1; k >= 0; k--) if (!p[k].stats?.dawn && !p[k].daily && this._night(p[k].night) === i) return p[k]; return null; }
  _best(i) { return this.m.runs?.[this.m.nights[i].id]?.best || 0; }
  _nightLine(i, time, swift) { return `Night ${i + 1}${time ? `, ${swift && time <= swift ? 'swift ' : ''}${mmss(time)}` : ''}`; }
  _nextNight() { const n = this.m.nights.length; for (let i = 0; i < Math.min(n, this.m.unlocked); i++) if (!this._lastPhoto(i)) return i; return Math.min(n, this.m.unlocked) - 1; }

  /* ================= pieces ================= */
  _btn(cls, html, on, { label, snd = 'ui' } = {}) {
    const b = el('button', 'b ' + cls, html); b.type = 'button'; if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', e => { if (b.getAttribute('aria-disabled') === 'true') { this._nudge(b); return; } if (snd) this.sfx(snd); this.buzz(8); on(e); if (this.screen === 'hud') b.blur(); });
    return b;
  }
  _nudge(b) { b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], 220); }
  _head(title, onBack) {
    const h = el('header', 'head'); h.append(this._btn('round', icon('back'), onBack, { label: 'Back', snd: 'uiBack' }), el('h1', '', title)); return h;
  }
  _goals(i, got, isNew) { const n = typeof i === 'number' ? this.m.nights[i] : i; return n.goals.map((g, k) => `<li class="${got[k] ? 'got' : ''}">${stampMark(k, this._kind(n, k), got[k])}<span>${esc(g)}</span>${isNew?.[k] ? '<em>New</em>' : ''}</li>`).join(''); }
  _switch(name, ico, get, set) {
    const b = this._btn('switch', `${icon(ico)}<span>${name}</span><i class="sw"><u></u></i>`, () => { set(!get()); this._paintSwitches(); });
    b.setAttribute('role', 'switch'); this._switches.push(() => { b.setAttribute('aria-checked', get()); if (ico === 'sound') b.firstChild.outerHTML = icon(get() ? 'sound' : 'muted'); }); return b;
  }
  _steps() {
    const d = el('div', 'switch steps', `${icon('bright')}<span>Brightness</span>`), g = el('div', 'seg'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Brightness');
    const bs = ['Low', 'Normal', 'High'].map((n, i) => { const b = this._btn('step s' + i, '<i></i>', () => { this._set('bright', i); this._paintSwitches(); }, { label: n }); b.setAttribute('role', 'radio'); g.append(b); return b; });
    this._switches.push(() => { const v = this.m.settings.bright ?? 1; bs.forEach((b, i) => { b.setAttribute('aria-checked', i === v); b.classList.toggle('full', i <= v); }); }); d.append(g); return d;
  }
  _switchSet(all) {
    const d = el('div', 'switches');
    d.append(this._switch('Sound', 'sound', () => !this.m.muted, v => this._mute(!v)), this._steps()); if (!all) return d;
    if (canVibrate()) d.append(this._switch('Vibration', 'buzz', () => this.m.settings.vibration !== false, v => this._set('vibration', v)));
    d.append(this._switch('Calmer flashes', 'calm', () => !!this.m.settings.calm, v => this._set('calm', v)), this._switch('Calmer motion', 'still', () => this._motionOff(), v => this._set('still', v)), this._switch('Show clock', 'clock', () => !!this.m.settings.showClock, v => this._set('showClock', v)));
    return d;
  }
  _exitBtn(cls = 'quiet') { return this._btn(cls + ' exit', `${icon('exit')}<span>Exit</span>`, () => exit(), { snd: 'uiBack' }); }
  _paintSwitches() { for (const f of this._switches) f(); for (const b of this._mutes || []) if (b.dataset.m !== String(!!this.m.muted)) { b.dataset.m = !!this.m.muted; b.innerHTML = icon(this.m.muted ? 'muted' : 'sound'); b.setAttribute('aria-label', this.m.muted ? 'Sound on' : 'Sound off'); } }
  _muteBtn() { const b = this._btn('round', '', () => this._mute(!this.m.muted)); (this._mutes ||= []).push(b); return b; }
  _mute(v) { this.m.muted = v; if (this.persist) { load().muted = v; store(); } this._paintSwitches(); this.h.mute?.(v); }
  _set(k, v) { this.m.settings[k] = v; if (this.persist) { load().settings[k] = v; store(); } this.root.classList.toggle('calm', this._still()); this.h.setting?.(k, v); if (k === 'vibration' && v) this.buzz(20); }
  sfx(n, o) { this.h.sfx?.(n, o); }
  buzz(p) { if (this.m.settings.vibration !== false) vibrate(p); }

  /* ================= screens ================= */
  _go(name, data) { this.show(name, data); this.h.screen?.(name); }
  show(name, data) {
    if (name === 'photo' && data) { this.photo(data); return; }
    this._sync(data);
    const again = this.screen === name;
    if (!again) {
      if (this.screen === 'photo') this._photoToken = 0;
      const old = this.S[this.screen]; if (old) { old.classList.remove('on'); old.inert = true; }
      this._prev = this.screen; this.screen = name; this.root.dataset.screen = name; this._t0 = performance.now();
    }
    if (name === 'none') return;
    const make = { title: this._title, nights: this._nights, garage: this._garage, album: this._album, pause: this._pause, photo: this._photoScr, dawnOver: this._dawn, settings: this._settings, year: this._year, cats: this._cats }[name];
    let s = this.S[name];
    if (!s) { if (!make) return; s = this.S[name] = el('section', 'scr s-' + name); s.inert = true; this.root.append(s); make.call(this, s); this._paintSwitches(); void s.offsetWidth; }
    this['_fill_' + name]?.(s, data || {}, again);
    s.inert = false; s.classList.add('on');
    if (name === 'hud') { if (!again) { this._resetHud(); document.activeElement?.blur?.(); } }
    else if (!again && this.input === 'keys') (s.querySelector('[data-first]') || s.querySelector('[data-primary]'))?.focus({ preventScroll: true });
    else if (!again) document.activeElement?.blur?.();
  }

  _title(s) {
    const mk = (ico, label, on) => this._btn('deck-b', `${icon(ico)}<span>${label}</span>`, on);
    const play = this._shutter = this._btn('shutter', `<i class="halo"></i><i class="rim"></i><i class="cap">${icon('play')}</i>`, () => this._start(), { snd: 'shutter' }); play.dataset.primary = '';
    const top = el('div', 'corners'); const right = el('div'); right.append(this._btn('quiet how', `${icon('loop')}<span>How to play</span>`, () => this._howTo()), this._muteBtn(), this._btn('round', icon('gear'), () => this._go('settings'), { label: 'Settings' })); const left = el('div'); if (isApp()) left.append(this._exitBtn()); top.append(left, right);
    this._tName = el('p', 'tname');
    const deck = this._deck = el('nav', 'deck');
    deck.append(mk('nights', 'Nights', () => this._go('nights')), mk('garage', 'Garage', () => this._go('garage')), play, mk('album', 'Album', () => this._go('album')), mk('dawn', 'Till Dawn', () => this.h.dawn?.()));
    this._tCard = this._btn('tonight', '', () => this._playDaily(this._dayKey()), { snd: 'shutter' }); s.append(top, this._tCard, this._tName, deck);
  }
  _fill_title(s, d) {
    this._back = 'title'; this._fromPause = false; if ('resume' in d) this._resume = d.resume;
    const r = this._resume && this.h.resumeRun ? this._resume : null, i = r && r.night != null ? this._night(r.night) : this._nextNight(), fresh = !r && !this.m.photos.length && this.m.unlocked < 2 && !this._total();
    this._deck.classList.toggle('fresh', fresh); this._lead = false; this._keep = !!r; const name = r?.name || this.m.nights[i].name, lit = r ? Math.round(clamp(r.glow || 0, 0, 1) * 8) : 0;
    this._tName.innerHTML = r ? `<small>Keep going</small><b>${esc(name)}</b><span class="dots" role="img" aria-label="${lit} of 8 lanterns lit">${Array.from({ length: 8 }, (_, k) => `<i class="${k < lit ? 'on' : ''}"></i>`).join('')}</span>` : `<small>Night ${i + 1}</small><b>${esc(name)}</b>`;
    const can = this._canDaily(), key = can && this._dayKey(), t = can && this._tonight(key), lead = this._lead = !!t && !r && this._allDone(), got = t && calMonth(key.slice(0, 7))[key.slice(8)];
    this._tCard.hidden = !t || lead; if (t && !lead) this._tCard.innerHTML = `<span class="tcal">${got?.t ? `<img alt="" src="${esc(got.t)}">` : `<b>${Number(key.slice(8))}</b>`}</span><span><small>Tonight's Lot</small><b>${esc(t.name)}</b></span>${got ? icon('check') : icon('next')}`;
    if (lead) { this._tName.innerHTML = `<small>Tonight's Lot</small><b>${esc(t.name)}</b>`; this._shutter.setAttribute('aria-label', `Play Tonight's Lot, ${t.name}`); return; }
    this._shutter.setAttribute('aria-label', r ? `Keep going, ${name}` : `Play ${name}`);
  }
  titleReady() { return this.screen === 'title' && performance.now() - this._t0 > 600; }
  _start() { if (this._keep) { const r = this._resume; this.setNight(r.key ? this._tonight(r.key) || 0 : r.night ?? 0); this.h.resumeRun(); } else if (this._lead) this._playDaily(this._dayKey()); else this._play(this._nextNight()); }
  _play(i) { this.setNight(i); this.h.play?.(i); }

  _settings(s) {
    const p = el('div', 'panel scrolls'); p.append(this._switchSet(true));
    s.append(this._head('Settings', () => this._setBack()), p); p.querySelector('button').dataset.first = '';
  }
  _leaveTo(n) { this._go(n); }
  // Settings opened from pause go back to pause, and the game never hears about it.
  _setBack() { if (this._fromPause) { this._fromPause = false; this.show('pause', this._pData); } else this._leaveTo('title'); }

  /* ---- nights: one strip of film, the next night ringed in wax pencil */
  _nights(s) {
    this._strip = el('div', 'strip'); this._strip.tabIndex = -1;
    const wrap = el('div', 'film'); wrap.append(this._strip);
    this._nGoals = el('ul', 'goals'); this._nTime = el('p', 'times'); this._nNote = el('p', 'note');
    this._nGo = this._btn('main', `${icon('play')}<span>Drive</span>`, () => this._play(this._ni), { snd: 'shutter' }); this._nGo.dataset.primary = ''; this._nGo.dataset.first = '';
    const pv = this._nPrev = this._btn('round big side l', icon('prev'), () => this._toNight(this._ni - 1), { label: 'Night before' }), nx = this._nNext = this._btn('round big side r', icon('next'), () => this._toNight(this._ni + 1), { label: 'Night after' });
    const foot = el('div', 'nfoot'); const mid = el('div', 'nmid'); mid.append(this._nGoals, this._nTime, this._nNote); foot.append(pv, mid, this._nGo, nx);
    s.append(this._head('Nights', () => this._leaveTo('title')), wrap, foot);
    let q = 0; this._strip.addEventListener('scroll', () => { q ||= requestAnimationFrame(() => { q = 0; this._stripScroll(); }); }, { passive: true });
  }
  _fill_nights(s, d, again) {
    const next = this._nextNight(), n = this.m.nights, t = this._strip; t.textContent = '';
    this._frames = n.map((o, i) => {
      const ph = this._lastPhoto(i), open = i < this.m.unlocked, st = ph ? 'done' : open ? 'open' : 'shut';
      const b = this._btn('frame ' + st, `<span class="neg">${ph?.thumb ? `<img alt="" src="${ph.thumb}" draggable="false">` : heartSVG(o.heart)}</span>${i === next && !ph ? waxRing() : ''}<span class="edge"><b>${esc(o.name)}</b><i>${i + 1}</i></span><span class="toy">${icon(o.toy.icon)}${esc(o.toy.name)}</span>`,
        () => this._ni === i ? (open ? this._play(i) : this._nudge(b)) : this._toNight(i), { label: `Night ${i + 1}, ${o.name}${ph ? '' : open ? ', new' : ', locked'}`, snd: null });
      t.append(b); return b;
    });
    if (!again) { this._ni = -1; const at = d.at != null ? this._night(d.at) : next; const go = () => { this._toNight(at, true); this._stripScroll(true); }; go(); requestAnimationFrame(go); }
    else { const k = this._ni; this._ni = -1; this._toNight(k, true); this._stripScroll(true); }
  }
  _toNight(i, now) { i = clamp(i, 0, this._frames.length - 1); const f = this._frames[i], t = this._strip; t.scrollTo({ left: f.offsetLeft + f.offsetWidth / 2 - t.clientWidth / 2, behavior: now || this.reduce.matches ? 'instant' : 'smooth' }); }
  _stripScroll() {
    const t = this._strip, c = t.scrollLeft + t.clientWidth / 2; let best = 0, bd = 1e9;
    for (let i = 0; i < this._frames.length; i++) {
      const f = this._frames[i], d = (f.offsetLeft + f.offsetWidth / 2 - c) / f.offsetWidth, a = Math.min(1, Math.abs(d));
      f.style.transform = `scale(${(1 - a * .13).toFixed(3)})`; f.style.opacity = (1 - a * .38).toFixed(3);
      if (Math.abs(d) < bd) { bd = Math.abs(d); best = i; }
    }
    if (best === this._ni) return;
    if (this._ni >= 0) this.buzz(6);
    this._ni = best; const open = best < this.m.unlocked;
    this._frames.forEach((f, i) => { f.classList.toggle('at', i === best); f.tabIndex = -1; });
    this._nGoals.innerHTML = this._goals(best, this._stampsOf(best)); this._nGoals.hidden = !open; const bt = this._best(best), sw = this.m.nights[best].swift; this._nTime.hidden = !open || !(bt || sw); this._nTime.innerHTML = (bt ? `<span>${icon(sw && bt <= sw ? 'check' : 'clock')}Best <b>${mmss(bt)}</b></span>` : '') + (sw ? `<span>Swift <b>${mmss(sw)}</b></span>` : '');
    this._nNote.hidden = open; this._nNote.innerHTML = open ? '' : `${icon('lock')}<span>Opens after ${esc(this.m.nights[best - 1]?.name)}</span>`;
    this._nGo.setAttribute('aria-disabled', !open); this._nPrev.disabled = best === 0; this._nNext.disabled = best === this._frames.length - 1;
  }

  /* ---- garage: pick a car by its flower */
  _garage(s) {
    this._gName = el('h2', 'gname'); this._gFlower = el('p', 'gflower'); this._gBars = el('div', 'gbars'); this._gLock = el('p', 'note');
    this._gRow = el('div', 'grow'); this._gCount = el('p', 'gcount');
    const step = d => this._toCar((this._gi + d + this.m.cars.length) % this.m.cars.length);
    this._gStep = step;
    const id = el('div', 'gid'); id.append(this._gName, this._gFlower);
    const foot = el('div', 'gfoot'); foot.append(id, this._gLock, this._gBars, this._gRow);
    const head = this._head('Garage', () => this._leaveTo('title')); head.append(this._gCount);
    s.append(head, this._btn('round big side l', icon('prev'), () => step(-1), { label: 'Previous car' }), this._btn('round big side r', icon('next'), () => step(1), { label: 'Next car' }), foot);
  }
  _fill_garage(s, d, again) {
    if (again && !d.cars && !d.car && this._gRow.childElementCount) return;
    const total = this._total(); this._gCount.innerHTML = `${stampMark(0, 'great', true)}<b>${total}</b><span>${total === 1 ? 'stamp' : 'stamps'}</span>`;
    this._gRow.textContent = '';
    this._gB = this.m.cars.map((c, i) => { const open = total >= c.unlock; const b = this._btn('pick' + (open ? '' : ' shut'), flowerSVG(c.species) + waxRing(), () => this._toCar(i), { label: `${c.name}${open ? '' : ', locked'}` }); this._gRow.append(b); return b; });
    this._gi = -1; this._toCar(Math.max(0, this.m.cars.findIndex(c => c.id === (d.at || this.m.car))), true);
  }
  _toCar(i, first) {
    if (i === this._gi) return; const dir = Math.sign(i - this._gi) || 1; this._gi = i;
    const c = this.m.cars[i], total = this._total(), open = total >= c.unlock;
    this._gName.textContent = c.name; const fn = String(c.species); this._gFlower.innerHTML = flowerSVG(fn) + `<span>${esc(FLOWER_NAME[fn] || fn[0].toUpperCase() + fn.slice(1))}</span>`;
    this._gLock.hidden = open; this._gBars.hidden = !open || !c.handling;
    this._gLock.innerHTML = open ? '' : `${icon('lock')}<span>${c.unlock} stamps, you have ${total}</span>`;
    if (c.handling) this._gBars.innerHTML = ['speed', 'grip', 'turn'].map(k => { const v = this.m.cars.map(x => x.handling?.[k] || 0), lo = Math.min(...v), hi = Math.max(...v), n = hi > lo ? 3 + Math.round(6 * (c.handling[k] - lo) / (hi - lo)) : 6; return `<div><span>${k[0].toUpperCase() + k.slice(1)}</span><i>${'<u class="f"></u>'.repeat(n)}${'<u></u>'.repeat(9 - n)}</i></div>`; }).join('');
    this._gB.forEach((b, k) => { b.classList.toggle('at', k === i); b.setAttribute('aria-pressed', k === i); });
    if (!first && !this._still()) for (const e of [this._gName, this._gFlower]) e.animate([{ transform: `translateX(${dir * 34}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: SPRING });
    this.h.carHover?.(c.id);
    if (open && c.id !== this.m.car) { this.m.car = c.id; if (this.persist) { load().car = c.id; store(); } this.h.car?.(c.id); }
  }
  _motionOff() { return !!(this.m.settings.still ?? this.m.settings.calm); } // saves from before this setting: calm used to mean both
  _still() { return this.reduce.matches || this._motionOff(); }

  /* ---- album: a loose pile of prints. Flick through, tap to turn one over. */
  _album(s) {
    this._aPile = el('div', 'pile'); this._aCap = el('p', 'acap'); this._aEmpty = el('div', 'ghost');
    this._aEmpty.innerHTML = `<div class="gprints"><i></i><i></i><i></i></div><div class="gmsg"><b>No prints yet</b></div>`;
    const go = this._btn('main', `${icon('play')}<span>Take one tonight</span>`, () => this._play(this._nextNight()), { snd: 'shutter' }); this._aEmpty.lastChild.append(go);
    this._aPrev = this._btn('round big side l', icon('prev'), () => this._flick(1), { label: 'Newer print' }); this._aNext = this._btn('round big side r', icon('next'), () => this._flick(-1), { label: 'Older print' });
    this._aSave = this._btn('quiet', '', () => this._saveCard()); this._aTurn = this._btn('quiet', `${icon('turn')}<span>Turn over</span>`, () => this._turn());
    const row = this._aRow = el('div', 'row'); row.append(this._aTurn, this._aSave);
    s.append(this._head('Album', () => this._leaveTo('title')), this._tabs('album'), this._aPile, this._aEmpty, this._aPrev, this._aNext, this._aCap, row);
    this._pile();
  }
  _fill_album(s, d) {
    const ph = this.m.photos; this._cards?.forEach(c => { if (c.url) URL.revokeObjectURL(c.url); }); this._aPile.textContent = '';
    s.classList.toggle('empty', !ph.length); this._aSave.innerHTML = `${icon(canShare() ? 'share' : 'save')}<span>Save</span>`;
    this._cards = [...ph].reverse().map((p, i) => ({ p, i, ni: this._night(p.night), tilt: [-2.2, 1.7, -.8, 2.6, -1.5, .9][i % 6], ratio: 1.2, tall: !p.stats?.dawn && !!p.stamps?.some(Boolean) }));
    this._pos = clamp(d.at || 0, 0, Math.max(0, ph.length - 1)); this._cardAt = -1; this._layPile();
  }
  _card(c) {
    if (c.el) return; const st = c.p.stats || {}, dawn = !!st.dawn, n = dawn ? { name: 'Till Dawn', goals: [] } : c.p.daily ? { name: c.p.name || "Tonight's Lot", ...this._goalSet(c.p.goals || ['Find the cat', 'Bouquet', 'Perfect circle']) } : this.m.nights[c.ni]; c.name = c.p.daily ? `${n.name}, ${longDate(c.p.daily)}` : n.name;
    c.el = el('div', 'card', `<div class="flip"><span class="quick"><img alt="" draggable="false" src="${esc(c.p.thumb)}"></span><img class="face savable" alt="${esc(n.name)}, ${day(c.p.date)}" draggable="false"><div class="back"><h3>${esc(n.name)}</h3><p>${day(c.p.date)}</p><dl>${this._statCells(st)}</dl></div></div>`);
    this._aPile.append(c.el); const im = c.el.querySelector('.face');
    (async () => {
      const full = this.persist ? await getPrint(c.p.id) : null, got = dawn ? [] : (c.p.stamps || []).map((g, k) => g && { slot: k, kind: this._kind(n, k), label: didIt(n.goals[k]) }).filter(Boolean);
      const r = await composePrint(c.how = { blob: full, src: c.p.full || c.p.thumb, name: n.name, night: dawn ? (st.score ? `${num(st.score)} points` : '') : c.p.daily ? shortDate(c.p.daily) : this._nightLine(c.ni, st.time, this.m.nights[c.ni].swift), date: c.p.date, stamps: got, width: 1100 });
      c.blob = r.blob; c.ratio = r.ratio; c.tall = r.tall; c.url = URL.createObjectURL(r.blob); im.src = c.url; try { await im.decode(); } catch { /* shown when ready */ } this._size(c); c.el.classList.add('ok');
    })();
    this._size(c);
  }
  _size(c) { const b = this._aPile, W = Math.min(b.clientWidth * .88, 620, (b.clientHeight - 16) / printAspect(c.ratio, c.tall)); c.w = W; const q = c.el.querySelector('.quick'), m = LAY.side * W; q.style.inset = `${m}px ${m}px auto`; q.style.height = (W - m * 2) / c.ratio + 'px'; c.el.style.width = W + 'px'; c.el.style.height = W * printAspect(c.ratio, c.tall) + 'px'; }
  _layPile() {
    if (!this._cards) return; const n = this._cards.length;
    for (const c of this._cards) {
      const d = c.i - this._pos, a = Math.abs(d); if (a > 3.4) { if (c.el) c.el.style.visibility = 'hidden'; continue; } if (a < 2.6) this._card(c); if (!c.el) continue;
      // older prints sit under the pile and peek out to the right; the ones already seen slide away to the left
      const w = c.w, x = d >= 0 ? w * (.16 * d) / (1 + d * .25) : d * (w * 1.06 + 40), r = c.tilt + (d >= 0 ? d * 2.6 : d * 7), k = d >= 0 ? 1 - Math.min(.16, d * .06) : 1;
      c.el.style.transform = `translate(-50%,-50%) translate3d(${x.toFixed(1)}px,${(d > 0 ? d * -3 : 0).toFixed(1)}px,0) rotate(${r.toFixed(2)}deg) scale(${k.toFixed(3)})`;
      c.el.style.zIndex = 100 - c.i; c.el.style.visibility = d < -1.3 ? 'hidden' : '';
    }
    const at = clamp(Math.round(this._pos), 0, Math.max(0, n - 1));
    if (at !== this._cardAt && n) {
      this._cards[this._cardAt]?.el?.classList.remove('turned', 'at'); this._cardAt = at; this._cards[at].el?.classList.add('at');
      this._aCap.innerHTML = `<b>${n - at}</b> of ${n}`; this._aPrev.disabled = at === 0; this._aNext.disabled = at === n - 1;
    }
  }
  _flick(d) { this._settle(clamp(Math.round(this._pos) - d, 0, this._cards.length - 1)); }
  _settle(to, v = 0) {
    cancelAnimationFrame(this._raf); if (this._still()) { this._pos = to; this._layPile(); return; }
    let last = performance.now(); const f = now => { const dt = Math.min(.032, (now - last) / 1000); last = now; v += ((to - this._pos) * 190 - v * 22) * dt; this._pos += v * dt; if (Math.abs(v) < .01 && Math.abs(to - this._pos) < .001) { this._pos = to; this._layPile(); return; } this._layPile(); this._raf = requestAnimationFrame(f); };
    this._raf = requestAnimationFrame(f);
  }
  _pile() {
    const p = this._aPile; let id = null, x0, y0, p0, lx, lt, v, moved;
    p.addEventListener('pointerdown', e => { if (id != null || !this._cards.length) return; id = e.pointerId; x0 = lx = e.clientX; y0 = e.clientY; p0 = this._pos; lt = e.timeStamp; v = 0; moved = false; });
    addEventListener('pointermove', e => {
      if (e.pointerId !== id) return; const dx = e.clientX - x0; if (!moved && Math.abs(dx) < 7) return; if (!moved) { moved = true; cancelAnimationFrame(this._raf); }
      const w = p.clientWidth * .7; let q = p0 - dx / w; const n = this._cards.length - 1; if (q < 0) q *= .3; if (q > n) q = n + (q - n) * .3;
      const dt = Math.max(1, e.timeStamp - lt); v = v * .6 + (-(e.clientX - lx) / w / dt * 1000) * .4; lx = e.clientX; lt = e.timeStamp; this._pos = q; this._layPile();
    });
    const up = e => { if (e.pointerId !== id) return; id = null; if (moved) this._settle(clamp(Math.round(this._pos + v * .16), 0, this._cards.length - 1), v); else if (e.type === 'pointerup' && this.screen === 'album' && e.timeStamp - lt < 600 && Math.abs(e.clientY - y0) < 10 && e.target.closest('.card')) this._turn(); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  _turn() { const c = this._cards[this._cardAt]; if (!c?.el) return; c.el.classList.toggle('turned'); this.sfx('ui'); }
  async _saveCard() { const c = this._cards[this._cardAt]; if (!c?.blob) return; const best = c.how.blob ? (await composePrint({ ...c.how, width: 1800 })).blob : c.blob; this._saved(this._aSave, await savePrint(best || c.blob, c.name)); }
  _saved(b, how) { if (how === 'cancelled') return; const s = b.innerHTML; b.innerHTML = `${icon('check')}<span>Saved</span>`; clearTimeout(b._t); b._t = setTimeout(() => { b.innerHTML = b._h || s; }, 1800); b._h ||= s; }
  _statCells(st, T) {
    const c = []; const add = (v, one, many) => c.push(`<div><dt>${v}</dt><dd>${Number(v.replace(/\D/g, '')) === 1 ? one : many}</dd></div>`);
    if (st.flowers != null) add(num(st.flowers), 'flower', 'flowers'); if (st.loops != null) add(num(st.loops), 'loop', 'loops'); if (st.bouquet) add(num(st.bouquet), 'firefly', 'fireflies'); if (st.time != null) c.push(`<div><dt>${mmss(st.time)}</dt><dd>${!T ? 'exposure' : T.newBest ? '<em>New best</em>' : T.swift && T.time <= T.swift ? '<em>Swift</em>' : T.best && T.best < T.time ? `best ${mmss(T.best)}` : 'exposure'}</dd></div>`);
    return c.join('');
  }

  /* ---- pause */
  _howTo() {
    this.howto ||= new HowTo(this.root, { onClose: () => this.h.sfx?.('uiBack'), lots: this.m.nights });
    Object.assign(this.howto.o, { input: this.input, reduced: this._still(), calm: !!this.m.settings.calm, lots: this.m.nights }); this.howto.open();
  }
  _pause(s) {
    this._pName = el('h1', 'pname'); this._pGoals = el('ul', 'goals list');
    const res = this._btn('main', `${icon('play')}<span>Keep driving</span>`, () => this.h.resume?.()); res.dataset.primary = ''; res.dataset.first = '';
    const row = el('div', 'row'); row.append(this._btn('quiet stack', `${icon('retry')}<span>Start over</span>`, () => this.h.retry?.()), this._btn('quiet stack', `${icon('gear')}<span>Settings</span>`, () => { this._fromPause = true; this.show('settings'); }), this._btn('quiet stack', `${icon('nights')}<span>Menu</span>`, () => this.h.quit?.(), { snd: 'uiBack' })); if (isApp()) row.append(this._exitBtn('quiet stack'));
    const a = el('div', 'pa'), b = el('div', 'pb'); a.append(this._pName, this._pGoals); const how = this._btn('quiet how', `${icon('loop')}<span>How to play</span>`, () => this._howTo()); a.append(how); b.append(this._switchSet(), res, row);
    const w = el('div', 'pwrap scrolls'); w.append(a, b); s.append(w);
  }
  _fill_pause(s, d) {
    this._pData = d;
    const dawn = d.mode === 'dawn' || (d.mode == null && this._hMode === 'dawn'); const i = this._night(d.night ?? this._playing ?? this._nextNight());
    this._pName.textContent = dawn ? 'Till Dawn' : this._lot?.name || this.m.nights[i].name; this._pGoals.hidden = dawn; if (this._lot && !dawn) { this._pGoals.innerHTML = this._goals(this._lot, d.stamps || this._hs.map(b => b === true)); return; } if (!dawn) this._pGoals.innerHTML = this._goals(i, d.stamps || this._hs.map((b, k) => b === true || this._stampsOf(i)[k]));
  }

  /* ---- the finished print */
  _photoScr(s) {
    s.innerHTML = '<div class="stage"><div class="inst"><div class="shake"><img class="savable" alt="" draggable="false"><div class="emul"><i class="e1"></i><i class="e2"></i><i class="e3"></i></div><div class="inks"></div></div></div></div><div class="data"><dl class="strip-data"></dl><div class="newcar"></div><div class="acts"></div></div>';
    const q = x => s.querySelector(x); this._ph = { stage: q('.stage'), inst: q('.inst'), shake: q('.shake'), img: q('img'), emul: q('.emul'), inks: q('.inks'), stats: q('.strip-data'), car: q('.newcar'), acts: q('.acts') };
    const go = this._phNext = this._btn('main', '', () => { if (this._ph.daily) this.h.quit?.(); else if (this._ph.last) this.h.dawn?.(); else { this.setNight(this._ph.ni + 1); this.h.next?.(); } }); go.dataset.primary = ''; go.dataset.first = '';
    const save = this._phSave = this._btn('quiet', '', async () => { const p = this._ph; if (p.blob) this._saved(save, await savePrint(p.blob, p.name)); });
    const row = el('div', 'row'); row.append(save, this._btn('quiet', `${icon('retry')}<span>Again</span>`, () => this.h.retry?.()), this._btn('quiet', `${icon('leave')}<span>Leave</span>`, () => this.h.quit?.(), { snd: 'uiBack' }));
    this._ph.acts.append(go, row);
    s.addEventListener('pointerdown', e => { if (!e.target.closest('button') && !e.target.closest('img')) this._phSkip?.(); });
  }
  async photo(d) {
    const tk = this._photoToken = {}; this.show('photo'); const p = this._ph, scr = this.S.photo, alive = () => this._photoToken === tk;
    const ni = this._night(d.night), n = this.m.nights[ni], name = d.name || n.name; const st = (d.stamps || []).map((x, k) => ({ slot: k, ...x, kind: x.kind || stampKind(k, x.label), label: didIt(x.label) }));
    let skip = false; const skipP = new Promise(r => { this._phSkip = () => { skip = true; scr.classList.add('fast'); r(); }; }); const pause = ms => skip ? Promise.resolve() : Promise.race([wait(ms), skipP]);
    scr.classList.remove('fast', 'out', 'dev', 'told', 'done', 'carin', 'slots'); p.img.removeAttribute('src'); p.img.alt = `${name}, tonight's print`; p.inks.textContent = ''; p.inks.classList.remove('pressed'); p.car.textContent = ''; p.blob = null; p.last = !!d.isLast; p.daily = d.daily || ''; p.name = name; p.ni = ni;
    this._phNext.innerHTML = d.daily ? `${icon('check')}<span>Done</span>` : d.isLast ? `${icon('dawn')}<span>Till Dawn</span>` : `${icon('play')}<span>Next night</span>`;
    this._phSave.innerHTML = this._phSave._h = `${icon(canShare() ? 'share' : 'save')}<span>Save</span>`;
    const T = { time: d.time ?? d.stats?.time, best: d.best || 0, swift: d.swift || n.swift || 0, newBest: !!d.newBest };
    p.stats.innerHTML = this._statCells({ ...d.stats, time: T.time }, T);
    const blob = await d.blob; if (!alive()) return;
    const base = { blob, src: d.src, name, night: d.daily ? shortDate(d.daily) : d.night == null ? '' : this._nightLine(ni, T.time, T.swift), date: d.date || Date.now() };
    const got = st.filter(x => x.got), first = await composePrint({ ...base, tall: got.length > 0 }); if (!alive()) return;
    p.ratio = first.ratio; p.tall = first.tall; this._sizePrint(); const u1 = URL.createObjectURL(first.blob); p.img.src = u1; p.blob = first.blob; try { await p.img.decode(); } catch { /* fine */ } if (!alive()) return;
    const inked = got.length ? composePrint({ ...base, stamps: got }) : Promise.resolve(first);
    this._sizePrint(); scr.classList.add('out'); this.sfx('develop'); await pause(1150); if (!alive()) return;
    scr.classList.add('dev', 'told'); await pause(2300);
    // Stamps live on the print and nowhere else. Places still empty tonight stay as a faint outline with their name.
    const at = {}, A = printAspect(p.ratio, p.tall), foot = photoFoot(p.ratio);
    if (got.length) for (const x of st) {
      const L = STAMP[x.slot], w = el('div', 'slot' + (x.got ? '' : ' open'), `<img class="ink" alt="" draggable="false" src="${stampURL(x.slot, x.kind)}"><span>${esc(x.label)}</span>${x.got && x.isNew ? '<em>New</em>' : ''}`);
      w.style.cssText = `left:${(L.x - .15) * 100}%;top:${(foot + LAY.stamp + L.dy) / A * 100}%`; w.style.setProperty('--r', L.r + 'deg'); w.style.setProperty('--s', L.s); w.style.setProperty('--ly', LAY.label - LAY.stamp - L.dy); at[x.slot] = w; p.inks.append(w);
    }
    this._sizePrint(); await Promise.all([...p.inks.querySelectorAll('img')].map(i => i.decode().catch(() => {}))); if (!alive()) return; scr.classList.add('slots');
    for (const x of got) {
      at[x.slot].classList.add('hit'); if (!skip) await pause(95); if (!alive()) return;
      this.sfx('stamp', { n: x.slot, power: x.isNew ? 1 : .6 }); this.buzz(22);
      if (!skip && !this.root.classList.contains('calm')) p.shake.animate([{ transform: 'translateY(0) rotate(0)' }, { transform: `translateY(5px) rotate(${[.7, -.5, .6][x.slot]}deg)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
      await pause(430); if (!alive()) return;
    }
    const fin = await inked; if (!alive()) return; const u2 = URL.createObjectURL(fin.blob), pre = new Image(); pre.src = u2; try { await pre.decode(); } catch { /* fine */ } if (!alive()) return;
    p.img.src = u2; p.blob = fin.blob; try { await p.img.decode(); } catch { /* fine */ } if (!alive()) return; p.inks.classList.add('pressed'); URL.revokeObjectURL(u1); if (p.url && p.url !== u2) URL.revokeObjectURL(p.url); p.url = u2;
    scr.classList.add('done');
    if (d.unlock) {
      await pause(350); if (!alive()) return; const c = typeof d.unlock === 'string' ? this.m.cars.find(x => x.id === d.unlock) || { id: d.unlock, name: d.unlock, species: 'daisy' } : d.unlock;
      const b = this._btn('keys', `<span class="kpic">${flowerSVG(c.species, 'f1')}${flowerSVG(c.species, 'f2')}${flowerSVG(c.species, 'f3')}${carSVG(c.id)}</span><span class="kt"><small>New car</small><b>${esc(c.name)}</b></span><span class="kgo">Drive it</span>`, () => {
        this.m.car = c.id; if (this.persist) { load().car = c.id; store(); } this.h.car?.(c.id); b.classList.add('taken'); b.querySelector('small').textContent = 'Picked for your next drive'; b.lastChild.innerHTML = icon('check'); b.setAttribute('aria-label', `${c.name} is picked for your next drive`);
        const nx = this._phNext.querySelector('span'); if (nx && !d.daily) nx.textContent = `${d.isLast ? 'Till Dawn' : 'Next night'} in ${c.name}`; }, { label: `New car, ${c.name}. Drive it next` });
      p.car.append(b); void b.offsetWidth; scr.classList.add('carin'); this._sizePrint(true); this.sfx('unlock');
    }
  }
  _sizePrint(glide) {
    const p = this._ph; if (!p?.ratio || this.screen !== 'photo') return; const A = printAspect(p.ratio, p.tall), old = p.w;
    const W = Math.floor(Math.min(p.stage.clientWidth, (p.stage.clientHeight - 10) / A, 640)); p.w = W; p.inst.style.width = W + 'px'; p.inst.style.height = Math.round(W * A) + 'px'; p.inks.style.setProperty('--w', W + 'px');
    const m = LAY.side * 100; p.emul.style.cssText = `left:${m}%;right:${m}%;top:${m / A}%;height:${(1 - LAY.side * 2) / p.ratio / A * 100}%`;
    if (glide && old && old !== W && !this._still()) p.shake.animate([{ transform: `scale(${old / W})` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.3,.9,.3,1)' });
  }

  /* ---- the sun came up */
  _dawn(s) {
    s.innerHTML = '<div class="dprint"></div><div class="dtext"><p class="dl">Sunrise</p><p class="dscore"><b></b></p><p class="dbest"></p><dl class="strip-data"></dl></div>';
    const a = this._btn('main', `${icon('retry')}<span>Again</span>`, () => this.h.retry?.()); a.dataset.primary = ''; a.dataset.first = '';
    const r = el('div', 'row'); this._dSave = this._btn('quiet', `${icon(canShare() ? 'share' : 'save')}<span>Save print</span>`, async () => { if (this._dBlob) this._saved(this._dSave, await savePrint(this._dBlob, 'Till Dawn')); });
    r.append(this._dSave, this._btn('quiet', `${icon('leave')}<span>Leave</span>`, () => this.h.quit?.(), { snd: 'uiBack' })); const x = el('div', 'acts'); x.append(a, r); s.lastChild.append(x);
  }
  async _fill_dawnOver(s, d) {
    const q = x => s.querySelector(x), best = Math.max(typeof d.best === 'number' ? d.best : this.m.best.score || 0, d.score || 0), is = d.isBest ?? (d.score > 0 && d.score >= best);
    q('.dscore b').textContent = num(d.score); q('.dscore').querySelector('.wax')?.remove(); if (is) q('.dscore').insertAdjacentHTML('beforeend', waxRing());
    q('.dbest').textContent = is ? 'New best' : `Best ${num(best)}`; q('.strip-data').innerHTML = this._statCells(d.stats || {});
    const box = q('.dprint'); box.textContent = ''; this._dBlob = null; this._dSave.hidden = !d.blob; s.classList.toggle('pic', !!d.blob); if (!d.blob) return;
    const r = await composePrint({ blob: await d.blob, name: 'Till Dawn', night: `${num(d.score)} points`, width: 1200 }); this._dBlob = r.blob;
    const im = el('img', 'savable'); im.alt = "Tonight's print"; im.draggable = false; if (this._dUrl) URL.revokeObjectURL(this._dUrl); im.src = this._dUrl = URL.createObjectURL(r.blob); box.append(im);
  }

  /* ================= in play ================= */
  _buildHud() {
    const s = this.S.hud = el('section', 'scr s-hud'); s.inert = true; this.root.append(s);
    const top = el('div', 'htop'), info = el('div', 'hinfo', `<span class="st">${'<span></span>'.repeat(3)}</span><span class="dn"><b class="sc"></b><b class="ck"></b></span><span class="bq">${icon('firefly')}<b></b></span>`);
    // Eight paper lanterns on a sagging string, then the big one for the heart. Hollow = dark, filling = nearly, solid = lit.
    const hang = t => `left:${(t * 100).toFixed(2)}%;--q:${(4 * t * (1 - t)).toFixed(3)}`, ribs = '<svg viewBox="0 0 28 34" aria-hidden="true"><path class="cap" d="M10 3.4h8M10 30.6h8"/><path class="rib" d="M4.4 10.4Q14 13 23.6 10.4M2.6 17Q14 20 25.4 17M4.4 23.6Q14 26.4 23.6 23.6"/><rect class="rim" x="2" y="4.4" width="24" height="25.2" rx="11.5" ry="12"/></svg>';
    const line = el('div', 'lanterns', `<svg class="cord" viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0Q50 2 100 0"/></svg>${Array.from({ length: 8 }, (_, i) => `<span class="ln l${i}" style="${hang(.055 + i * .1065)}"><i><u></u></i>${ribs}</span>`).join('')}<span class="hl" style="${hang(.93)}"><svg class="rays" viewBox="0 0 64 64" aria-hidden="true"><path d="${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r = q => `${(32 + Math.cos(a) * q).toFixed(1)} ${(32 + Math.sin(a) * q).toFixed(1)}`; return `M${r(25.5)}L${r(30)}`; }).join('')}"/></svg><i></i>${icon('heart')}</span>`);
    line.setAttribute('role', 'img'); line.setAttribute('aria-label', 'Glow');
    const ch = el('div', 'ch', '<b></b><i><u></u></i>');
    top.append(this._btn('round', icon('pause'), () => this.h.pause?.(), { label: 'Pause' }), info, this._muteBtn(), line, ch); s.append(top);
    const q = x => top.querySelector(x); this._H = { top, line, ln: [...line.querySelectorAll('.ln')], fill: [...line.querySelectorAll('.ln u')], bq: q('.bq'), bqN: q('.bq b'), st: [...info.querySelectorAll('.st>span')], ch, chN: q('.ch b'), chT: q('.ch u'), sc: q('.sc'), ck: q('.ck'), row: info };
    this._hs = [null, null, null]; this._c = { glow: -1, lit: -1, heart: null, chain: -1, chainT: -1, bouquet: -1, mode: null, score: -1, clock: null };
  }
  _resetHud() { const c = this._c; c.lit = c.glow = c.chain = c.chainT = c.bouquet = c.score = -1; c.heart = c.mode = c.clock = null; this._hs[0] = this._hs[1] = this._hs[2] = null; this._gl?.cancel(); this._gl = null; this._H.ch.classList.remove('on'); this._clearWords(); this._measure(); }
  // Called every frame. Compares numbers, touches the DOM only when something a person could see has changed, and allocates only then.
  hud(h) {
    const c = this._c, H = this._H;
    let v = h.glow; v = v > 1 ? 1 : v > 0 ? v : 0;
    if (Math.abs(v - c.glow) > .0015 || (v !== c.glow && (v === 0 || v === 1))) {
      c.glow = v; const x = v * 8 + 1e-6; let k = c.lit;
      if (k < 0 || x >= k + 1 || x < k - .06) {                                   // a lantern lights or goes out (a little slack so it never flickers)
        const first = k < 0; k = x | 0; for (let i = 0; i < 8; i++) { const on = i < k, was = !first && i < c.lit; if (on === was && !first) { if (i > k) H.fill[i].style.transform = 'translate3d(0,100%,0)'; continue; } const e = H.ln[i]; e.classList.toggle('lit', on); e.classList.toggle('pop', on && !first); if (on && !first) e.style.animationDelay = (i - c.lit) * 90 + 'ms'; H.fill[i].style.transform = on ? 'none' : 'translate3d(0,100%,0)'; }
        c.lit = k;
      }
      if (k < 8) { const p = x - k; H.fill[k].style.transform = `translate3d(0,${((1 - (p > 0 ? p : 0) * .86) * 100).toFixed(1)}%,0)`; }
    }
    if (h.heart !== c.heart) { c.heart = h.heart; H.line.classList.toggle('ready', !!h.heart); }
    const dawn = h.dawn === true || h.mode === 'dawn', clk = !dawn && (h.showClock ?? this.m.settings.showClock) === true, md = dawn ? 'dawn' : clk ? 'clock' : 'night';
    if (md !== c.mode) { c.mode = md; this._hMode = dawn ? 'dawn' : 'night'; c.clock = null; H.top.classList.toggle('dawn', dawn); H.top.classList.toggle('clk', clk); this._band = 0; }
    v = h.chain | 0; if (v !== c.chain) { const up = v > c.chain && c.chain >= 0; c.chain = v; H.ch.classList.toggle('on', v > 1); if (v > 1) { H.chN.textContent = '\u00d7' + v; if (up) this._pop(H.chN); if (!dawn) this._glow(H.ch); } }
    if (dawn && c.chain > 1) { v = h.chainT || 0; if (Math.abs(v - c.chainT) > .012) { c.chainT = v; H.chT.style.transform = `scaleX(${v.toFixed(3)})`; } }
    v = h.bouquet | 0; if (v !== c.bouquet) { const up = v > c.bouquet && c.bouquet >= 0; c.bouquet = v; H.bq.classList.toggle('on', v > 0); if (v > 0) { H.bqN.textContent = v; if (up) this._pop(H.bqN); } }
    if (clk) { v = Math.floor(h.clock || 0); if (v !== c.clock) { c.clock = v; H.ck.textContent = mmss(v); H.ck.classList.remove('low'); } }
    if (dawn) {
      v = Math.round(h.score || 0); if (v !== c.score) { c.score = v; H.sc.textContent = num(v); }
      v = typeof h.clock === 'number' ? Math.ceil(h.clock) : h.clock; if (v !== c.clock) { c.clock = v; H.ck.textContent = mmss(v); H.ck.classList.toggle('low', typeof v === 'number' && v <= 10); }
    } else if (h.stamps) for (let k = 0; k < 3; k++) {
      const g = !!h.stamps[k]; if (g !== this._hs[k]) { const had = this._hs[k]; this._hs[k] = g; H.st[k].innerHTML = stampMark(k, this._kind(this._cur(), k), g); if (g && had === false) this._pop(H.st[k], 1.9); }
    }
  }
  // Which night's stamp shapes to show in play (also set for you when the UI starts a night).
  setNight(i) { this._lot = i && typeof i === 'object' && i.goals ? { name: i.name, heart: i.heart?.type || i.lot?.heart?.type || i.heart, ...this._goalSet(i.goals) } : null; if (!this._lot) this._playing = this._night(i); this._hs[0] = this._hs[1] = this._hs[2] = null; }
  // On nights the number just glows and fades; nothing drains.
  _glow(e) { this._gl?.cancel(); this._gl = e.animate([{ opacity: 0 }, { opacity: 1, offset: .08 }, { opacity: 1, offset: .55 }, { opacity: 0 }], { duration: 2600, easing: 'ease-out', fill: 'both' }); }
  _pop(e, k = 1.45) { if (!this._still()) e.animate([{ transform: `scale(${k})` }, { transform: 'scale(1)' }], { duration: 460, easing: SPRING }); }

  _buildOverlay() {
    const o = this.over = el('div', 'over'); this.root.append(o); this._mk = []; this._slips = [];
    this._words = [0, 1].map(i => { const e = el('div', 'toast', '<div></div>'); o.append(e); return { e, slip: !!i, live: false, anims: [], lines: [], box: { l: 0, r: 0, t: 0, b: 0 }, x: 0, y: 0, at: 0, t: 0 }; });
    let d = ''; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r = i % 12 === 0 ? 50 : i % 4 === 0 ? 54 : 57; d += `M${(66 + Math.cos(a) * r).toFixed(1)} ${(66 + Math.sin(a) * r).toFixed(1)}L${(66 + Math.cos(a) * 62).toFixed(1)} ${(66 + Math.sin(a) * 62).toFixed(1)}`; }
    this._st = el('div', 'stick', `<svg viewBox="0 0 132 132" aria-hidden="true"><path d="${d}"/></svg><u></u><i></i>`); o.append(this._st); this._sk = { on: false, x: -1, y: -1, dx: 9, dy: 9 };
    this._hint = el('div', 'hint'); this._hint.setAttribute('role', 'status'); o.append(this._hint);
  }
  stick(k) {
    const c = this._sk, e = this._st; if (!!k.on !== c.on) {
      c.on = !!k.on; e.classList.toggle('on', c.on); clearTimeout(this._upT);
      if (c.on) this._hintUp(true); else this._upT = setTimeout(() => this._hintUp(false), 900); // a thumb that lifts for a moment moves nothing
    } if (!c.on) return;
    if (Math.abs(k.x - c.x) > .4 || Math.abs(k.y - c.y) > .4) { c.x = k.x; c.y = k.y; e.style.transform = `translate3d(${k.x.toFixed(1)}px,${k.y.toFixed(1)}px,0)`; }
    if (Math.abs(k.dx - c.dx) > .4 || Math.abs(k.dy - c.dy) > .4) { c.dx = k.dx; c.dy = k.dy; let x = k.dx, y = k.dy; const l = Math.hypot(x, y); if (l > 50) { x *= 50 / l; y *= 50 / l; } e.lastChild.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; e.children[1].style.transform = `rotate(${Math.atan2(y, x).toFixed(3)}rad)`; e.children[1].style.opacity = l > 8 ? 1 : 0; }
  }
  // ---- where words go. Everything that can carry a message is a measured box: the readouts own a band at the top, the hint its own box, and
  // edge markers theirs. One group of praise and one paper slip at most; each takes the free spot nearest to where it wants to be.
  _measure() { const t = this._H.top, e = this._hint; this._vw = innerWidth; this._vh = innerHeight; this._band = Math.max(60, t.offsetTop + t.offsetHeight + 8); this._hb = this._hk ? { l: this._vw / 2 - e.offsetWidth / 2 - 10, r: this._vw / 2 + e.offsetWidth / 2 + 10, t: e.offsetTop - 12, b: e.classList.contains('up') ? e.offsetTop + e.offsetHeight + 10 : this._vh } : null; }
  _clearWords() { for (const w of this._words) this._endWord(w); this._slips.length = 0; clearTimeout(this._slipT); }
  _endWord(w) { w.live = false; w.e.style.visibility = 'hidden'; for (const a of w.anims) a.cancel(); w.anims.length = 0; clearTimeout(w.t); }
  _hits(l, t, r, b, x) { return !!x && l < x.r && r > x.l && t < x.b && b > x.t; }
  _free(l, t, r, b, self) {
    if (l < 8 || r > this._vw - 8 || t < this._band || b > this._vh - 8 || this._hits(l, t, r, b, this._hb)) return false;
    for (const w of this._words) if (w !== self && w.live && this._hits(l, t, r, b, w.box)) return false;
    for (const m of this._mk) if (m.on && m.seen && this._hits(l, t, r, b, m.box)) return false;
    return true;
  }
  _spot(w, h, x, y, self) {
    const X = [x, 8 + w / 2, this._vw - 8 - w / 2], Y = [y, this._band + h / 2, this._vh - 8 - h / 2], obs = [this._hb];
    for (const o of this._words) if (o !== self && o.live) obs.push(o.box);
    for (const m of this._mk) if (m.on && m.seen) obs.push(m.box);
    for (const o of obs) if (o) { X.push(o.l - w / 2 - 1, o.r + w / 2 + 1); Y.push(o.t - h / 2 - 1, o.b + h / 2 + 1); }
    let best = null, bd = 1e12;
    for (const cy of Y) for (const cx of X) { const d = (cx - x) ** 2 + (cy - y) ** 2 * 1.4; if (d < bd && this._free(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, self)) { bd = d; best = [cx, cy]; } }
    return best;
  }
  _place(w) {                                     // measures the real text, with room for its own rise and overshoot
    const W = w.e.offsetWidth * 1.07 + 10, H = w.e.offsetHeight * 1.07 + 24, p = this._spot(W, H, clamp(w.x, W / 2 + 8, this._vw - W / 2 - 8), w.y, w); if (!p) return false;
    const b = w.box; b.l = p[0] - W / 2; b.r = p[0] + W / 2; b.t = p[1] - H / 2; b.b = p[1] + H / 2; w.e.style.left = p[0] + 'px'; w.e.style.top = p[1] + 'px'; return true;
  }
  _reflow() { for (const w of this._words) if (w.live && !this._place(w)) this._endWord(w); }
  _say(w, dur) {
    for (const a of w.anims) a.cancel(); w.anims.length = 0; clearTimeout(w.t); w.live = false; if (!this._place(w)) { this._endWord(w); return false; }
    w.live = true; w.e.style.visibility = 'visible'; const still = this._still(), mid = 'translate(-50%,-50%)';
    w.anims.push(w.e.animate(still ? [{ opacity: 0, transform: mid }, { opacity: 1, transform: mid, offset: .1 }, { opacity: 1, transform: mid, offset: .82 }, { opacity: 0, transform: mid }] : [{ opacity: 0, transform: mid + ' translateY(9px)' }, { opacity: 1, transform: mid + ' translateY(0)', offset: .1 }, { opacity: 1, transform: mid + ' translateY(-4px)', offset: .78 }, { opacity: 0, transform: mid + ' translateY(-9px)' }], { duration: dur, easing: 'ease-out', fill: 'both' }));
    if (!still && !w.grow) w.anims.push(w.e.firstChild.animate([{ transform: 'scale(.72)' }, { transform: 'none' }], { duration: 420, easing: SPRING }));
    w.t = setTimeout(() => { this._endWord(w); if (w.slip) this._nextSlip(); }, dur); this._markAgain(); return true;
  }
  toast(text, o = {}) {
    if (this.screen !== 'hud') return; if (!this._band || this._vw !== innerWidth || this._vh !== innerHeight) this._measure();
    const now = performance.now(), kind = o.kind || 'bloom', [w, slip] = this._words, x = o.x ?? this._vw / 2, y = o.y ?? Math.max(this._band + 50, this._vh * .3); text = String(text);
    if (kind === 'stamp' || kind === 'cat') { if (this._slips.length > 2) this._slips.shift(); this._slips.push({ text, x, y, kind, at: now }); if (!slip.live) this._nextSlip(); return; }
    const join = w.live && now - w.at < 400; if (join && (w.lines.length > 2 || w.lines.some(l => l[0] === text))) return;
    if (!join) { w.lines = []; w.at = now; w.x = x; w.y = y; }
    const rank = { perfect: 0, bouquet: 1, chain: 2, bloom: 3 }; w.lines.push([text, kind]); w.lines.sort((a, b) => (rank[a[1]] ?? 3) - (rank[b[1]] ?? 3));
    w.e.innerHTML = `<div>${w.lines.map(([t, k], i) => `<span class="k-${i ? 'more' : esc(k)}">${esc(t)}</span>`).join('')}</div>`; w.grow = join; this._say(w, 1500 + w.lines.length * 350);
  }
  _nextSlip() {
    const slip = this._words[1]; clearTimeout(this._slipT); let q; while ((q = this._slips[0]) && performance.now() - q.at > 5000) this._slips.shift(); if (!q || this.screen !== 'hud') return;
    slip.x = q.x; slip.y = q.y; slip.e.innerHTML = `<div><span class="k-${esc(q.kind)}">${esc(q.text)}</span></div>`; if (this._say(slip, 1750)) this._slips.shift(); else this._slipT = setTimeout(() => this._nextSlip(), 300);
  }
  _markAgain() { for (const m of this._mk) if (m.on) this._setMark(m, m.wx, m.wy); }
  _boxAt(k) { return k === 0 ? this._hb : this._words[k - 1].live ? this._words[k - 1].box : null; }
  // A marker steps aside from the hint and from words; if there is no room beside them it waits.
  _setMark(c, wx, wy) {
    c.wx = wx; c.wy = wy; let x = wx; const y = wy; let ok = true;
    for (let k = 0; k < 3; k++) { const o = this._boxAt(k); if (this._hits(x - 41, y - 41, x + 41, y + 41, o)) x = x < (o.l + o.r) / 2 ? o.l - 42 : o.r + 42; }
    if (x < 41 || x > this._vw - 41) ok = false; else for (let k = 0; k < 3; k++) if (this._hits(x - 41, y - 41, x + 41, y + 41, this._boxAt(k))) ok = false;
    if (ok !== c.seen) { c.seen = ok; c.e.classList.toggle('aside', !ok); } if (!ok) return;
    if (Math.abs(x - c.x) > .4 || Math.abs(y - c.y) > .4) { c.x = x; c.y = y; c.box.l = x - 41; c.box.r = x + 41; c.box.t = y - 41; c.box.b = y + 41; c.e.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; }
  }
  markers(list) {
    const M = this._mk, n = list ? list.length : 0; if (!this._band || this._vw !== innerWidth || this._vh !== innerHeight) this._measure();
    while (M.length < n) { const e = el('div', 'mk', '<i><svg viewBox="0 0 24 24"><path d="M9 5.5 16 12l-7 6.5"/></svg></i><b></b>'); this.over.append(e); M.push({ e, a: e.firstChild, g: e.lastChild, x: -1, y: -1, wx: 0, wy: 0, box: { l: 0, r: 0, t: 0, b: 0 }, seen: true, ang: 9e9, kind: null, on: false }); }
    for (let i = 0; i < M.length; i++) {
      const c = M[i], k = i < n ? list[i] : null, on = !!k && k.on !== false; if (on !== c.on) { c.on = on; c.e.classList.toggle('on', on); } if (!on) continue;
      if (k.kind !== c.kind) { c.kind = k.kind; c.e.dataset.kind = k.kind; c.g.innerHTML = icon(k.kind === 'cat' ? 'cat' : k.kind === 'heart' ? 'heart' : k.kind === 'broom' ? 'broom' : 'lamp'); }
      this._setMark(c, clamp(k.x, 46, this._vw - 46), clamp(k.y, this._band + 42, this._vh - 46));
      if (Math.abs(k.angle - c.ang) > .02) { c.ang = k.angle; c.a.style.transform = `rotate(${k.angle.toFixed(3)}rad)`; }
    }
  }
  hint(kind, o) {
    this._hk = kind || null; this._ho = o; const e = this._hint; clearTimeout(this._ht);
    if (!kind) { e.classList.remove('on'); this._ht = setTimeout(() => { this._hb = null; this._markAgain(); }, 320); return; } // its place stays taken until it has faded
    const touch = this.input === 'touch', name = o?.name || HEART_NAME[this._cur().heart] || 'the light', key = kind + touch + name; if (e.dataset.k !== key) {
      e.dataset.k = key;
      const thumb = '<div class="g-thumb"><svg viewBox="0 0 132 132"><path d="M66 7a59 59 0 1 1-.1 0" /></svg><div class="arm"><i></i></div></div>';
      const k = (c, d) => `<i class="${c}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></i>`;
      const keys = `<div class="g-keys">${k('u', 'm6 14 6-6 6 6')}${k('l', 'm14 6-6 6 6 6')}${k('d', 'm6 10 6 6 6-6')}${k('r', 'm10 6 6 6-6 6')}</div>`;
      const mid = kind === 'heart' ? icon('heart') : kind === 'broom' ? icon('broom') : icon('lamp');
      const loop = `<div class="g-loop"><div class="flat"><div class="comet"></div><div class="arm"><i class="car"></i></div></div><div class="target">${mid}</div><div class="pet">${Array.from({ length: 10 }, (_, i) => `<i style="--a:${i * 36}deg"></i>`).join('')}</div></div>`;
      e.className = 'hint cut h-' + kind; e.innerHTML = `<div class="g">${touch ? thumb : keys}${kind === 'steer' ? '' : loop}</div><p>${kind === 'heart' ? `Circle ${esc(name)}` : HINT[kind]?.[touch ? 0 : 1] || ''}</p>`; void e.offsetWidth;
    }
    this._hintLay();
  }
  _hintUp(up) { if (this._up === up) return; this._up = up; if (this._hk) this._hintLay(); }
  // The prompt has two homes: above the thumb's half of the screen while driving, low when the thumb is off. It never travels between them, and it
  // never lands on praise: its place is claimed at once, so new words go elsewhere, and it appears when the words already there have gone.
  _hintLay() {
    const e = this._hint, up = !!this._up; clearTimeout(this._ht); if (!this._hk) return;
    if (e.classList.contains('up') !== up) { e.classList.add('cut'); e.classList.remove('on'); e.classList.toggle('up', up); }
    this._measure(); if (up) { e.style.setProperty('--top', this._band + 10 + 'px'); this._measure(); }
    const b = this._hb; if (this._words.some(w => w.live && this._hits(b.l, b.t, b.r, b.b, w.box))) { e.classList.add('cut'); e.classList.remove('on'); this._ht = setTimeout(() => this._hintLay(), 100); return; }
    void e.offsetWidth; e.classList.remove('cut'); e.classList.add('on'); this._markAgain();
  }

  /* ================= input ================= */
  _seen(kind) { if (kind !== this.input) { this.input = kind; this.root.dataset.input = kind; if (this._hk) this.hint(this._hk, this._ho); } }
  _listen() {
    this.root.dataset.input = this.input; const D = document, opt = { passive: false };
    const gesture = () => this.h.gesture?.();
    let down = null; const release = () => { if (down) { down.classList.remove('down'); down = null; } };
    addEventListener('pointerdown', e => {
      this._seen(e.pointerType === 'touch' ? 'touch' : 'mouse'); gesture(); release(); const b = e.target.closest?.('.b'); if (b && this.root.contains(b)) { down = b; b.classList.add('down'); }
      this._tapAt = this.howto?.isOpen || this.screen === 'title' || (b && this.screen !== 'year') ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
    }, true);
    addEventListener('pointerup', e => {
      release(); gesture(); const t = this._tapAt; this._tapAt = null;
      if (t && this.screen === 'year' && Math.abs(e.clientX - t.x) > 50 && Math.abs(e.clientX - t.x) > Math.abs(e.clientY - t.y) * 1.4) this._toMonth(e.clientX < t.x ? 1 : -1);
      if (t && this.screen === 'garage' && Math.abs(e.clientX - t.x) > 44 && Math.abs(e.clientX - t.x) > Math.abs(e.clientY - t.y) * 1.3) { this.sfx('ui'); this._gStep(e.clientX < t.x ? 1 : -1); }
    }, true);
    addEventListener('pointercancel', release, true); addEventListener('blur', release);
    addEventListener('keydown', e => this._key(e, gesture), true);
    D.addEventListener('touchmove', e => { if (!e.target.closest?.('.scrolls,.strip')) e.preventDefault(); }, opt);
    for (const n of ['gesturestart', 'gesturechange', 'dblclick']) D.addEventListener(n, e => e.preventDefault(), opt);
    D.addEventListener('contextmenu', e => { if (!e.target.closest?.('img.savable')) e.preventDefault(); });
    D.addEventListener('dragstart', e => e.preventDefault());
    onHide(() => { if (this.screen === 'hud') this.h.pause?.(); });
    const re = () => { if (this.screen === 'hud') { this._measure(); this._reflow(); this._markAgain(); } if (this.screen === 'photo') this._sizePrint(); if (this.screen === 'album' && this._cards) { for (const c of this._cards) if (c.el) this._size(c); this._layPile(); } if (this.screen === 'nights') { this._toNight(this._ni, true); this._stripScroll(); } };
    addEventListener('resize', re); this.reduce.addEventListener?.('change', () => this._sync());
  }
  _key(e, gesture) {
    if (this.howto?.isOpen) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.code, s = this.screen; this._seen('keys'); gesture();
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (k === 'KeyM' && !e.repeat) { eat(); this._mute(!this.m.muted); return; }
    if (k === 'Escape' || k === 'KeyP') {
      if (e.repeat) return eat();
      if (s === 'hud') { eat(); this.sfx('ui'); this.h.pause?.(); } else if (s === 'pause') { eat(); this.sfx('ui'); this.h.resume?.(); }
      else if (k === 'Escape' && ['nights', 'garage', 'album', 'settings', 'year', 'cats'].includes(s)) { eat(); this.sfx('uiBack'); if (s === 'settings') this._setBack(); else this._leaveTo('title'); }
      else if (k === 'Escape' && s === 'photo') { eat(); this._phSkip?.(); }
      return;
    }
    if (s === 'hud' || s === 'none') return;
    const scr = this.S[s], act = document.activeElement, inside = act && act !== document.body && scr?.contains(act);
    if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') {
      eat(); if (e.repeat) return; const b = inside && act.closest('button') || (s === 'photo' && !scr.classList.contains('told') ? null : scr?.querySelector('[data-primary]'));
      if (b) { b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90); b.click(); } else this._phSkip?.(); return;
    }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[k]; if (!dir) return; eat();
    if (dir[0] && s === 'nights') return void this._toNight(this._ni + dir[0]);
    if (dir[0] && s === 'garage' && !e.repeat) { this.sfx('ui'); return void this._gStep(dir[0]); }
    if (dir[0] && s === 'album' && this._cards.length) return void this._flick(-dir[0]);
    this._move(scr, inside ? act : null, dir);
  }
  _move(scr, from, [dx, dy]) {
    const all = [...scr.querySelectorAll('button')].filter(b => !b.disabled && b.tabIndex >= 0 && b.offsetParent && getComputedStyle(b).visibility !== 'hidden');
    if (!from) { from = scr.querySelector('[data-primary]'); if (!from || !from.offsetParent) from = all[0]; if (!from) return; }
    const c = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = c(from); let best = null, bs = 1e9;
    for (const b of all) { if (b === from) continue; const [u, v] = c(b), a = (u - x) * dx + (v - y) * dy, o = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (a < 6) continue; const sc = a + o * 2.2; if (sc < bs) { bs = sc; best = b; } }
    (best || from).focus();
  }
}
Object.assign(UI.prototype, Year);
