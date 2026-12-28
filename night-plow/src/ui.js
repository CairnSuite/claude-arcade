// Interface for Night Plow. Everything is a thing the driver would see: signs, plates, a dash clock, postcards.
import { ICON, itemIcon, sceneSVG, SCENES } from './art.js';
import { penSVG, pickLine } from './pen.js';
import { postage, postmark, rubber, print, composeCard, RUBBER_TILT } from './card.js';
import { load, store, slotOf, STAMPS, stampCount, nightNeed, nightOpen, vehicleNeed, vehicleOpen, nextNight, recordResult, recordDay } from './save.js';
import { guideNode } from './guide.js';
import { albumNode } from './album.js';
import { optionsNode } from './options.js';
import { PAINTS } from './paint.js';
import { MONTHS, GOAL, FIRST } from './season.js';
import { goldCount, goldOf, GOLDS } from './gold.js';
import { inApp, leaveApp, savePicture, startOver } from './app.js';

const GARAGE = [
  { id: 'pip', name: 'Pip', bladeW: 2.2, maxSpeed: 9, power: 1 }, { id: 'marigold', name: 'Marigold', bladeW: 3.2, maxSpeed: 7, power: 1.6 },
  { id: 'comet', name: 'Comet', bladeW: 1.5, maxSpeed: 12, power: .8 }, { id: 'whirligig', name: 'Whirligig', bladeW: 2.4, maxSpeed: 7.5, power: 1.3 },
  { id: 'bigdipper', name: 'Big Dipper', bladeW: 4.4, maxSpeed: 8, power: 2.2 },
];
const DAILY = 8, SNOWDAY = 9;
const quietly = matchMedia('(prefers-reduced-motion: reduce)');
let calm = false; // the player's own switch
const reduced = { get matches() { return calm || quietly.matches; } };
const coarse = matchMedia('(pointer: coarse)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const wait = ms => new Promise(r => setTimeout(r, reduced.matches ? Math.min(ms, 60) : ms));
const mmss = s => `${s / 60 | 0}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const clock = m => `${(m / 60 | 0) % 12 || 12}:${String(m % 60 | 0).padStart(2, '0')}`;
const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayName = iso => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase() : today();
const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
const goalOf = d => d?.hill?.target ?? d?.hillTarget ?? d?.target ?? 3;

export function createUI(root, handlers = {}) {
  const call = (name, ...a) => handlers[name]?.(...a);
  const sound = (name, o) => call('sound', name, o);
  let save = load(), nights = null, vehicles = GARAGE;
  let screen = null, view = null, back = null, primary = null, lifted = null, run = 0;

  const hudEl = el('<div class="hud" hidden></div>'), over = el('<div class="over"></div>'), screens = el('<div class="screens"></div>');
  const boot = root.querySelector('.boot'); // the loading sign from index.html stays until there is something to show
  root.replaceChildren(hudEl, over, screens, ...(boot ? [boot] : []));
  const ready = () => { const b = root.querySelector('.boot:not(.out)'); if (b) { b.classList.add('out'); setTimeout(() => b.remove(), 240); } };
  const buzz = ms => { if (save.opts.buzz && (inApp() || navigator.userActivation?.hasBeenActive)) navigator.vibrate?.(ms); };
  // A screen ignores presses for its first moment, so a double tap never presses whatever lands under the finger.
  let openAt = 0;
  const early = () => performance.now() < openAt;
  screens.addEventListener('click', e => { if (early() && e.isTrusted) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ---------- plumbing ----------
  // Building a town can hold the page for a moment on a slow phone: let the press show first, then turn the dots if it takes long.
  const building = (b, fn) => { b.classList.add('busy'); b.append(el('<i class="dots"><i></i><i></i><i></i></i>')); requestAnimationFrame(() => setTimeout(() => { fn(b); b.classList.remove('busy'); b.querySelector('.dots')?.remove(); })); };
  const btn = (cls, text, icon, fn, o = {}) => {
    const b = el(`<button type="button" class="${cls}" ${o.aria ? `aria-label="${esc(o.aria)}"` : ''}>${icon ? ICON[icon] : ''}${text ? `<span>${esc(text)}</span>` : ''}</button>`);
    let last = -1e4;
    b.addEventListener('click', () => { const t = performance.now(); if (!o.quick && t - last < 400) return; last = t; sound(o.sound || 'uiTap'); buzz(6); if (o.build) building(b, fn); else fn(b); });
    return b;
  };
  const fill = (node, map) => { for (const k in map) node.querySelector(`[data-${k}]`).replaceWith(...[map[k]].flat()); return node; };

  function show(name, node, o = {}) {
    if (screen === 'fail') return;
    drop(); run++; ready(); openAt = performance.now() + (o.guard ?? 240);
    screen = name; view = node; back = o.back || null; primary = o.primary || null;
    root.dataset.screen = name;
    if (name !== 'pause') hudEl.hidden = true;
    if (name !== 'pause') clearOver();
    screens.append(node);
    if (primary && name !== 'title') primary.focus({ preventScroll: true });
  }
  function drop() {
    lifted = null;
    if (view) { const v = view; v.classList.add('out'); v.inert = true; setTimeout(() => v.remove(), reduced.matches ? 0 : 240); }
    screen = view = back = primary = null; delete root.dataset.screen;
  }
  // Sideways on a phone the title's signs sit over the plowed word, so the camera asks what room is left. null: plenty.
  let gapAt = '', gapBox = null;
  function gap() {
    if (innerHeight > 480 || innerWidth < innerHeight) return null; const at = `${innerWidth} ${innerHeight}`;
    if (screen === 'title' && gapAt !== at) {
      const help = view.querySelector('.help'), mast = view.querySelector('.mast'), exit = view.querySelector('.exit'), x = help.offsetLeft + help.offsetWidth + 6, r = (exit ? exit.offsetLeft : innerWidth) - 6;
      gapAt = at; gapBox = { x, y: 6, w: r - x, h: mast.offsetTop - 10 };
    }
    return gapAt === at ? gapBox : null;
  }
  const clearOver = () => { over.replaceChildren(); pointerEl = tagEl = spotEl = null; };

  async function levelList() {
    if (!nights) try { nights = (await import('./levels.js')).NIGHTS; } catch { nights = []; }
    return nights;
  }
  const goNights = () => handlers.onNights ? call('onNights') : U.showNights();
  let cameFrom = ''; // the night just played, so the album opens on its page
  const goAlbum = () => handlers.onAlbum ? call('onAlbum') : U.showAlbum();
  const applyOpts = () => { calm = !!save.opts.calm; for (const [k, v] of [['left', save.opts.left], ['calm', save.opts.calm]]) if (v) root.dataset[k] = ''; else delete root.dataset[k]; };
  applyOpts();
  // The handbook and the settings open from the title or from a paused night, and go back to where they were called.
  const homeward = from => () => { if (from === 'pause') { screen = null; U.showPause(); } else call('onHome'); };
  const goGuide = () => { const from = screen, leave = homeward(from); show('guide', guideNode({ el, btn, close: leave, touch: coarse.matches || inApp(), vehicles, buzz }), { back: () => { sound('uiBack'); leave(); } }); };
  const goOptions = () => { const from = screen, leave = homeward(from), node = optionsNode({ el, btn, close: leave, save, icons: ICON, muteBtn: () => U.toggleMute(), change: () => { applyOpts(); store(save); buzz(8); } }); show('options', node, { back: () => { sound('uiBack'); leave(); }, primary: node.first }); };
  const goGarage = () => handlers.onGarage ? call('onGarage') : U.showGarage();

  function muteBtn(cls, words) {
    const b = btn(cls, words ? 'Sound' : '', 'sound', () => U.toggleMute(), { quick: true });
    b.dataset.mute = ''; paintMute(b); return b;
  }
  function paintMute(b) {
    b.querySelector('.i').outerHTML = save.muted ? ICON.mute : ICON.sound;
    const s = b.querySelector('span'); if (s) s.textContent = save.muted ? 'Sound off' : 'Sound on';
    b.setAttribute('aria-label', save.muted ? 'Sound off' : 'Sound on'); b.setAttribute('aria-pressed', String(!save.muted));
  }

  // ---------- postcards ----------
  // Every town of the year shares one postcard slot, so tonight's card goes by the album's page for tonight.
  function tonight() {
    const iso = isoToday(), d = save.days[iso], b = save.best.daily, own = b && (b.day ? b.day === iso : b.date === today()); if (!d) return { stamps: {}, gold: {}, best: null, img: '' };
    const on = (n, keys) => Object.fromEntries(keys.map((k, i) => [k, !!(n >> i & 1)]));
    return { stamps: on(d.s, STAMPS), gold: on(d.g, GOLDS), best: { hill: d.h, open: d.t, line: own ? b.line : '', date: today() }, img: own && save.postcards.daily || d.p || '' };
  }
  function card(i, def, o = {}) {
    const id = slotOf(def.id), T = i === DAILY && !o.mail ? tonight() : null, best = T ? T.best : save.best[id], got = o.stamps || (T ? T.stamps : save.stamps[id]) || {}, img = o.image || (T ? T.img : save.postcards[id]);
    const need = !o.mail && i < 8 && !nightOpen(save, def, i) ? nightNeed(def, i) : 0; // a card you just earned is never locked
    const node = el(`<div class="card ${need ? 'locked' : img ? 'sent' : 'blank'}" style="--ink:${(SCENES[i] || SCENES[8]).ink}">
      <div class="paper"><div class="photo">${img ? `<img alt="" src="${img}" draggable="false">` : sceneSVG(i)}</div><i data-mail></i>
      <div class="foot"><div class="say"><div class="line"></div><b>${esc(def.name)}</b></div><div class="marks"></div></div></div></div>`);
    fill(node, { mail: need ? el(`<div class="need">${ICON.stamp}<b>${need}</b></div>`) : img || o.mail ? [print(postage(i), 'postage'), print(postmark(def.name, best?.date || o.date), 'postmark')] : el('<div class="postbox"></div>') });
    if (i !== SNOWDAY && !need) for (const k of STAMPS) {
      const m = el(`<div class="mark" data-k="${k}" style="--r:${RUBBER_TILT[k]}deg">${ICON[{ streets: 'road', hill: 'hill', items: 'mitten' }[k]]}</div>`);
      if (got[k] && !o.unstamped) m.append(print(rubber(k), 'rub'));
      node.querySelector('.marks').append(m);
    }
    const stars = GOLDS.filter(k => (o.gold || (T ? T.gold : save.gold?.[id]))?.[k]).length;
    if (stars && !o.big) node.querySelector('.photo').append(el(`<div class="golds" aria-label="${stars} gold">${ICON.star.repeat(stars)}${`<s>${ICON.star}</s>`.repeat(3 - stars)}</div>`));
    const line = o.line ?? best?.line;
    if (line && o.big) { const p = penSVG(line, 215); node.querySelector('.line').innerHTML = p.svg; node.style.setProperty('--pen', p.w.toFixed(0)); }
    return node;
  }
  // goal: what turns this tile gold; gold: it already is.
  const marker = (label, value, unit = '', best = false, goal = '', gold = false) => el(`<div class="mile ${best ? 'best' : ''} ${gold ? 'gold' : ''}"><small>${label}</small><b>${value}${unit && `<i>${unit}</i>`}</b>${goal ? `<em aria-label="${gold ? 'Gold earned' : `Gold at ${goal}`}">${ICON.star}${gold ? 'Gold' : goal}</em>` : ''}</div>`.replace('class="mile ', `class="mile ${goal ? 'goal ' : ''}`));
  const knocks = n => n ? `${n} or less` : 'none';
  const exitBtn = () => inApp() ? [btn('plate white exit', 'Exit', 'exit', () => leaveApp(), { sound: 'uiBack' })] : [];

  function lift(i, def, src) {
    if (lifted) return;
    const open = i >= 8 || nightOpen(save, def, i), from = src.querySelector('.card');
    if (!open) { sound('bump'); from.classList.remove('no'); void from.offsetWidth; from.classList.add('no'); return; }
    sound('uiTap');
    const best = i === DAILY ? tonight().best : save.best[slotOf(def.id)], big = card(i, def, { big: true }), layer = el('<div class="lift duo" role="dialog" aria-modal="true"><div class="hold"></div><div class="side"></div></div>');
    layer.setAttribute('aria-label', def.name);
    layer.querySelector('.hold').append(big);
    const side = layer.querySelector('.side'), row = el('<div class="miles"></div>');
    const G = i < 8 ? goldOf(def.id) : null, won = save.gold?.[slotOf(def.id)] || {};
    if (best?.hill || i < 8) row.append(marker(best?.hill ? 'Best hill' : 'Hill goal', (best?.hill || goalOf(def)).toFixed(1), 'm', false, G ? `${G.hill.toFixed(1)} m` : '', won.hill));
    if (best?.open || G) row.append(marker('Best time', best?.open ? mmss(best.open) : '&ndash;', '', false, G ? mmss(G.time) : '', won.time));
    if (G) row.append(marker('Bumps', best?.bumps ?? '&ndash;', '', false, G.clean ? `${G.clean} or less` : 'None', won.clean));
    const go = btn('plate go wide', 'Play', '', () => i === DAILY ? call('onDaily') : i === SNOWDAY ? call('onSnowDay') : call('onStart', i), { build: true });
    side.append(row, go);
    const close = btn('plate white icon close', '', 'back', () => shut(), { aria: 'Back', sound: 'uiBack' }); openAt = performance.now() + 240;
    layer.append(close);
    const path = () => { const a = from.getBoundingClientRect(), b = big.getBoundingClientRect(); return `translate(${a.x + a.width / 2 - b.x - b.width / 2}px,${a.y + a.height / 2 - b.y - b.height / 2}px) scale(${a.width / b.width}) rotate(${src.style.getPropertyValue('--tilt')})`; };
    const move = (frames, ms, ease) => big.animate(frames, { duration: reduced.matches ? 0 : ms, easing: ease, fill: 'backwards' });
    view.append(layer); from.style.visibility = 'hidden';
    move([{ transform: path() }, { transform: 'none' }], 460, 'cubic-bezier(.25,1.25,.4,1)');
    const old = { back, primary }, shut = () => {
      if (lifted !== shut) return; lifted = null; ({ back, primary } = old); layer.classList.add('out');
      const a = big.animate([{ transform: 'none' }, { transform: path() }], { duration: reduced.matches ? 0 : 260, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
      a.onfinish = () => { from.style.visibility = ''; layer.remove(); }; src.focus({ preventScroll: true });
    };
    lifted = shut; back = () => { sound('uiBack'); shut(); }; primary = go; go.focus({ preventScroll: true });
    layer.addEventListener('click', e => { if (e.target === layer || e.target.classList.contains('hold')) back(); });
  }

  // ---------- HUD ----------
  let signT = 0, skyBox = null, H = null, seen = {}, pointerEl = null, spotEl = null, tagEl = null, tag = {}, place = {};
  const HOUSE = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M1 14V6l6-5 6 5v8z"/></svg>';
  function buildHud() {
    H = {}; seen = {};
    hudEl.replaceChildren(el(`<div class="sky"><div class="where"><small></small><b></b></div>
        <div class="night" aria-hidden="true"><i class="gone"></i><i class="glow"></i><svg class="sun" viewBox="0 0 24 12"><path d="M0 12a12 12 0 0 1 24 0z"/></svg><div class="moon"><svg viewBox="-9 -9 18 18"><circle r="8.2"/><path d="M-2-7.6A7.8 7.8 0 1 0 7.4 3 6.6 6.6 0 0 1-2-7.6z"/></svg><time></time></div></div>
        <div class="homes" role="img"></div></div>`),
    btn('pausebtn', '', 'pause', b => { b.blur(); call('onPause') ?? (handlers.onPause || U.showPause()); }, { aria: 'Pause' }),
    el('<div class="finds" aria-hidden="true"></div>'),
    el(`<button type="button" class="heave" data-steer="heave" aria-label="Heave"><i class="ring"></i><i class="fillup"></i>${ICON.toss}</button>`),
    el('<div class="spacehint" aria-hidden="true"><kbd>Space</kbd></div>'),
    btn('plate go letsun', 'Let the sun up', 'sun', b => { b.blur(); if (performance.now() - seen.sunAt < 500) return; b.classList.remove('on'); seen.sunDone = true; call('onLetSunUp'); }),
    el('<div class="hint" aria-hidden="true"></div>'));
    const q = s => hudEl.querySelector(s);
    Object.assign(H, { small: q('.where small'), name: q('.where b'), night: q('.night'), gone: q('.gone'), glow: q('.glow'), dawn: q('.night .sun'), moon: q('.moon'), time: q('time'), homes: q('.homes'), finds: q('.finds'), heave: q('.heave'), load: q('.fillup'), space: q('.spacehint'), sun: q('.letsun'), hint: q('.hint') });
    // input.js reads presses on data-steer buttons, so the thumb can heave and steer in one go. This is only the look.
    H.heave.addEventListener('pointerdown', e => { e.preventDefault(); H.heave.classList.add('down'); });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) H.heave.addEventListener(t, () => H.heave.classList.remove('down'));
    H.heave.addEventListener('click', e => { if (!e.detail) call('onHeave'); }); // screen readers and switches
    H.sun.dataset.steer = 'sun';
    H.heave.tabIndex = -1;
  }
  const kick = (n, cls) => { n.classList.remove(cls); void n.getBoundingClientRect(); n.classList.add(cls); };
  // Runs fn only when a value is new since the last frame.
  const on = (k, v, fn) => { if (seen[k] !== v) { const old = seen[k]; seen[k] = v; fn(v, old); } };
  const used = () => { const h = save.seenHints; if ((h.heave || 0) < 3) { h.heave = (h.heave || 0) + 1; store(save); } };

  function hint(kind) {
    H.hint.className = `hint ${kind || ''}`;
    H.hint.innerHTML = kind === 'drag' ? `<svg viewBox="0 0 150 80"><path class="trail" pathLength="100" d="M12 54C38 54 48 14 76 14S108 50 134 32"/></svg><div class="finger">${ICON.hand}</div>`
      : kind === 'keys' ? '<div><kbd>&uarr;</kbd><kbd>&larr;</kbd><kbd>&darr;</kbd><kbd>&rarr;</kbd></div><svg class="mouse" viewBox="0 0 60 84"><rect x="6" y="6" width="48" height="72" rx="24"/><path class="press" d="M27 6.2A24 24 0 0 0 6 30v5h21z"/><path class="seam" d="M6 36h48M30 6v30"/></svg>' : kind === 'tap' ? ICON.hand : '';
  }

  addEventListener('resize', () => { skyBox = null; });
  function homes(total) {
    skyBox = null;
    H.homes.innerHTML = HOUSE.repeat(total); H.lamps = [...H.homes.children];
  }

  function hud(s) {
    if (screen && screen !== 'pause') return;
    if (!H) buildHud();
    if (hudEl.hidden) { hudEl.hidden = false; seen = { hintsFrom: performance.now() }; hint(null); H.sun.classList.remove('on'); H.heave.classList.remove('on', 'down', 'bump'); H.hint.className = 'hint'; }
    const touch = s.touch ?? coarse.matches;
    on('touch', touch, v => hudEl.classList.toggle('touch', !!v));
    on('name', s.name ?? place.name ?? '', v => { H.name.textContent = v; H.small.textContent = s.label ?? place.tag ?? ''; });

    // The night is a line: the moon slides along it to a half sun that rises as morning nears.
    const timed = s.clockMinutes != null && isFinite(s.clockMinutes);
    on('timed', timed, v => { H.night.hidden = !v; });
    if (timed) {
      on('step', Math.round(clamp((s.clockMinutes - 120) / 270) * 540), v => {
        const k = v / 540, w = clamp((k - .55) / .45);
        H.moon.style.transform = `translateX(${(k * 100).toFixed(2)}%)`; H.gone.style.transform = `scaleX(${k.toFixed(4)})`;
        H.glow.style.transform = `scaleX(${w.toFixed(3)})`; H.dawn.style.transform = `scale(${(.72 + .5 * w).toFixed(3)})`;
      });
      on('time', s.showTime ? s.clockMinutes | 0 : -1, m => { H.time.textContent = m < 0 ? '' : clock(m); });
    }

    on('total', s.total | 0, homes);
    on('awake', s.awake | 0, (n, old = 0) => { H.lamps.forEach((h, i) => { const lit = i < n; h.classList.toggle('lit', lit); if (lit && i >= old) kick(h, 'pop'); }); if (n > old) buzz(18); H.homes.setAttribute('aria-label', `${n} of ${s.total | 0} homes awake`); });

    const list = Array.isArray(s.items) ? s.items : null; let count = s.items | 0;
    if (list) { count = 0; for (const x of list) if (x?.found ?? true) count++; }
    on('finds', count, () => {
      const n = s.itemsTotal ?? 3, was = seen.count || 0; seen.count = count; if (count > was) buzz(14);
      H.finds.innerHTML = Array.from({ length: n }, (_, i) => { const it = list?.[i], got = it && typeof it === 'object' ? it.found ?? true : i < count; return `<div class="find ${got ? 'got' : ''} ${got && count > was && (list || i >= was) ? 'pop' : ''}">${itemIcon(it?.kind || it || ['mitten', 'sled', 'teddy'][i % 3])}</div>`; }).join('');
    });

    const load = Math.round(clamp(s.load || 0) * 40);
    on('load', load, v => { H.load.style.transform = `scale(${(v / 40).toFixed(3)})`; if (v >= 40) { kick(H.heave, 'bump'); buzz(8); } H.heave.classList.toggle('full', v >= 40); H.heave.classList.toggle('dark', v >= 22); });
    // The disc arrives with the snow and leaves when the blade is empty; the gap stops it flickering.
    on('can', !!s.canHeave || load > (seen.can ? 1 : 4), v => H.heave.classList.toggle('on', v));
    on('space', !touch && seen.can && !save.seenHints.heave, v => H.space.classList.toggle('on', v));
    on('sun', !!s.allAwake && !seen.sunDone && !(s.dawn >= 1), v => { H.sun.classList.toggle('on', v); if (v) { seen.sunAt = performance.now(); sound('flagUp'); } });

    // First-night hints stay until the driver has worked it out: drive, then throw the load.
    const t = performance.now() - seen.hintsFrom, learnt = save.seenHints;
    on('hint', t < 1400 || s.allAwake ? null : !learnt.steer ? (touch ? 'drag' : 'keys') : touch && seen.can && load > 10 && !learnt.heave ? 'tap' : null, hint);
  }
  addEventListener('plow-steer', () => { if (!hudEl.hidden && !save.seenHints.steer) { save.seenHints.steer = 1; store(save); } });
  addEventListener('plow-heave', () => { if (!hudEl.hidden && H) used(); });

  // ---------- result ----------
  function btn2(u) {
    const paint = u.type === 'paint', car = paint || u.type === 'vehicle', b = btn('plate news1', '', car ? 'plow' : 'nights', () => car ? (paint ? (save.paint = u.id, store(save)) : save.look = u.id, goGarage()) : call('onStart', nights.findIndex(n => n.id === u.id)), { build: !car });
    b.append(el(`<span><small>${paint ? 'New paint' : car ? 'New in the garage' : 'New night'}</small>${esc(u.name)}</span>`)); return b;
  }
  /** The same view before the first pass of the plow. Drag across the photo to wipe between the two. */
  function addBefore(photo, src) {
    photo.classList.add('wipe'); photo.append(el(`<img class="before" alt="" src="${src}" draggable="false">`), el('<i class="seam"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 7.5L5 12l4.5 4.5M14.5 7.5L19 12l-4.5 4.5"/></svg></i>'), el('<b class="tagb">Before</b>'), el('<b class="taga">After</b>'));
    const set = k => photo.style.setProperty('--k', clamp(k).toFixed(4)), at = e => { const q = photo.getBoundingClientRect(); return (e.clientX - q.x) / q.width; };
    set(0); photo.tabIndex = -1; let held = false;
    photo.show = async () => { if (held) return; photo.classList.add('auto'); set(1); sound('uiTap', { gain: .4 }); await wait(1500); if (!held) set(0); await wait(1000); photo.classList.remove('auto'); };
    photo.addEventListener('pointerdown', e => { held = true; photo.classList.remove('auto'); photo.classList.add('held'); try { photo.setPointerCapture(e.pointerId); } catch { /* gone */ } set(at(e)); });
    photo.addEventListener('pointermove', e => { if (photo.classList.contains('held')) set(at(e)); });
    for (const t of ['pointerup', 'pointercancel']) photo.addEventListener(t, () => { photo.classList.remove('held'); photo.classList.add('auto'); set(0); });
  }
  async function showResult(r) {
    await levelList();
    const L = r.level || {}, id = r.id ?? L.id, i0 = r.index ?? nights.findIndex(n => n.id === id);
    const i = i0 >= 0 && i0 < 8 ? i0 : /snow-?day/i.test(id) ? SNOWDAY : DAILY;
    const res = { ...r, id: id ?? nights[i]?.id ?? 'daily', name: r.name ?? L.name ?? nights[i]?.name ?? '', hillTarget: r.hillTarget ?? goalOf(nights[i] || L), stamps: r.stamps || {}, date: r.date || dayName(r.day), helped: i !== SNOWDAY && (r.helped ?? (r.stamps?.streets === false ? 1 : 0)) };
    res.line = r.line || pickLine(res, i);
    const prior = { ...save.best[slotOf(res.id)] }, { fresh, unlocks } = recordResult(save, res, nights, vehicles);
    const news = (r.unlocks || unlocks).filter(u => u.id !== res.id), next = i < 7 && nights[i + 1] && nightOpen(save, nights[i + 1], i + 1);

    const node = el(`<div class="scr result duo ${news.length ? 'fresh' : ''} ${news.length > 1 ? 'multi' : ''} ${news.length > 2 ? 'many' : ''}" style="--news:${news.length}"><div class="hold"></div><div class="side"><div class="miles"></div>${res.helped ? `<p class="helped">The neighbors opened the last ${res.helped === 1 ? 'home' : `${res.helped} homes`}</p>` : ''}<div class="news"></div><div class="acts"></div></div></div>`);
    const big = card(i, res, { big: true, image: r.image, stamps: res.stamps, unstamped: true, line: res.line, date: res.date, mail: true });
    node.querySelector('.hold').append(big);
    if (r.day) { cameFrom = r.day; const won = recordDay(save, r.day, res, r.thumb, m => MONTHS[m]?.paint, GOAL), p = won && PAINTS.find(x => x.id === won); if (p) news.push({ type: 'paint', id: p.id, name: p.name }); }
    if (goldCount(save) >= 12 && PAINTS.some(x => x.from === 'gold' && !save.paints.includes(x.id))) { const p = PAINTS.find(x => x.from === 'gold'); save.paints.push(p.id); store(save); news.push({ type: 'paint', id: p.id, name: p.name }); }
    node.classList.toggle('fresh', !!news.length); node.style.setProperty('--news', news.length);
    const beat = (a, b) => a && b && a > b;
    const G = res.goals || {}, gold = res.gold || {}, isGold = G.time;
    if (i !== SNOWDAY) node.querySelector('.miles').append(
      marker('Hill', (res.hillH || 0).toFixed(1), 'm', beat(res.hillH, prior.hill), isGold ? `${G.hill.toFixed(1)} m` : '', gold.hill), marker('Homes', `${res.awake ?? 0}/${res.total ?? 0}`),
      marker('Time', res.time ? mmss(res.time) : '&ndash;', '', beat(prior.open, res.time), isGold ? mmss(G.time) : '', gold.time),
      isGold ? marker('Bumps', res.bumps | 0, '', false, G.clean ? `${G.clean} or less` : 'None', gold.clean) : marker('Snow', Math.round(res.tonnes || 0), 't', beat(res.tonnes, prior.snow)));
    // Fresh signs work like any other: a new night starts, a new plow opens the garage on it. Their place is kept from the start, so nothing below ever moves.
    for (const u of news) node.querySelector('.news').append(btn2(u));
    if (r.before && r.image) addBefore(big.querySelector('.photo'), r.before);
    let blob = null;
    // The big button is always the way on: the next night, or another go when no home was opened in time.
    const retry = i >= 8 && !r.day || i < 8 && (!next && !res.stamps.streets && !save.stamps[slotOf(res.id)]?.streets);
    const again = cls => btn(cls, 'Again', cls.includes('wide') ? '' : 'again', () => call('onRestart'), { build: true }), wall = cls => r.day ? btn(cls, 'Album', cls.includes('wide') ? '' : 'calendar', goAlbum) : btn(cls, 'Nights', cls.includes('wide') ? '' : 'nights', goNights);
    const main = next ? btn('plate go wide', 'Next night', '', () => call('onNext'), { build: true }) : retry ? again('plate go wide') : wall('plate go wide');
    const pic = btn('plate white', 'Save', 'save', b => saveCard(blob, res, i, b), { aria: 'Save picture' });
    node.querySelector('.acts').append(main, ...(retry ? [] : [again('plate white')]), ...(next || retry ? [wall('plate white')] : []), pic);
    show('result', node, { primary: main, back: goNights, guard: 1500 });

    const mine = run, live = () => run === mine, pen = penSVG(res.line, 215), hold = node.querySelector('.hold');
    if (r.image && !reduced.matches) {
      // The view itself becomes the card: its photo starts as large as the window, then shrinks into place.
      const f = big.querySelector('.photo').getBoundingClientRect(), h = hold.getBoundingClientRect(), k = Math.max(innerWidth / f.width, innerHeight / f.height) * 1.02;
      hold.style.transformOrigin = `${f.x + f.width / 2 - h.x}px ${f.y + f.height / 2 - h.y}px`;
      const from = `translate(${innerWidth / 2 - f.x - f.width / 2}px,${innerHeight / 2 - f.y - f.height / 2}px) scale(${k}) rotate(0deg)`;
      hold.animate([{ transform: from, easing: 'cubic-bezier(.5,0,.2,1)' }, { transform: 'translate(0,0) scale(.97) rotate(-4deg)', offset: .74, easing: 'ease-in-out' }, { transform: 'translate(0,0) scale(1) rotate(-1.2deg)' }], { duration: 1100, delay: 80, fill: 'backwards' });
    } else hold.classList.add('swing');
    await wait(900); if (!live()) return;
    big.querySelector('.postmark').classList.add('hit'); sound('stamp'); await wait(110); kick(big, 'knock');
    await wait(420); if (!live()) return;
    node.classList.add('writing');
    await wait(pen.ms + 250);
    for (const k of STAMPS) if (res.stamps[k]) {
      if (!live()) return;
      const m = big.querySelector(`[data-k=${k}]`); if (!m) continue;
      m.append(print(rubber(k), 'rub thump')); if (fresh.includes(k)) m.classList.add('fresh');
      await wait(130); if (!live()) return;
      sound('stamp'); kick(big, 'knock'); buzz(14);
      await wait(420);
    }
    if (!live()) return;
    for (const m of node.querySelectorAll('.mile.gold')) { if (!live()) return; m.classList.add('shine'); sound('itemFound', { gain: .6 }); buzz(12); await wait(220); }
    node.classList.add('done');
    if (news.length) sound('flagUp');
    big.querySelector('.photo').show?.();
    composeCard({ index: i, name: res.name, image: r.image, line: res.line, stamps: res.stamps, date: res.date }).then(c => c.toBlob(b => { blob = b; }, 'image/png')).catch(() => {});
  }

  const fileName = res => `night-plow-${res.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;
  async function saveCard(blob, res, i, b) {
    b.disabled = true;
    try {
      blob ||= await composeCard({ index: i, name: res.name, image: res.image, line: res.line, stamps: res.stamps, date: res.date }).then(c => new Promise(ok => c.toBlob(ok, 'image/png')));
      if (inApp()) { const url = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(blob); }); savePicture(fileName(res), url); b.classList.add('sent'); setTimeout(() => { b.classList.remove('sent'); b.disabled = false; }, 1600); return; }
      const file = fileName(res);
      // iPhones save pictures from the share sheet; everything else downloads.
      const pack = coarse.matches && /iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && window.File && new File([blob], file, { type: 'image/png' });
      const shared = pack && navigator.canShare?.({ files: [pack] }) && await navigator.share({ files: [pack] }).then(() => true, e => e.name === 'AbortError');
      if (!shared) { const a = el(`<a download="${file}"></a>`); a.href = URL.createObjectURL(blob); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3); }
    } catch (e) { console.warn('Picture not saved', e); }
    b.disabled = false;
  }

  // ---------- garage ----------
  function showGarage(s = save, list) {
    save = s; if (list?.length) vehicles = list.map(v => ({ ...v, ...v.spec }));
    let at = Math.max(0, vehicles.findIndex(v => v.id === (save.look || save.vehicle))); delete save.look;
    const max = k => Math.max(...vehicles.map(v => v[k] || 0)) || 1;
    const dial = (label, k) => `<div class="dial" data-g="${k}"><svg viewBox="0 0 100 62" aria-hidden="true"><path class="face" d="M4 58a46 46 0 0 1 92 0z"/>${Array.from({ length: 9 }, (_, n) => { const a = Math.PI * (1 - (n + .7) / 9.4), c = Math.cos(a), t = Math.sin(a), q = n % 2 ? 35 : 32; return `<path class="tick" d="M${(50 + 39 * c).toFixed(1)} ${(56 - 39 * t).toFixed(1)}L${(50 + q * c).toFixed(1)} ${(56 - q * t).toFixed(1)}"/>`; }).join('')}<path class="needle" d="M48.2 56 50 20l1.8 36z"/><circle class="hub" cx="50" cy="56" r="5.5"/></svg><b>${label}</b></div>`;
    const node = el(`<div class="scr garage"><div class="top"><i data-back></i><h1 class="blade">Garage</h1><div class="tally">${ICON.stamp}<b>${stampCount(save)}</b></div></div>
      <div class="bay"><i data-prev></i><i data-next></i></div>
      <div class="desk"><div class="reg" aria-live="polite"><small>Night Plow</small><b></b><small class="sub"></small></div><div class="paints" role="radiogroup" aria-label="Paint"></div><div class="dials">${dial('Width', 'bladeW')}${dial('Speed', 'maxSpeed')}${dial('Muscle', 'power')}</div><i data-pick></i></div></div>`);
    const leave = () => { call('onHome') ?? (handlers.onHome || U.showTitle()); };
    const pick = btn('plate go wide', 'Drive', '', () => { const v = vehicles[at]; if (!vehicleOpen(save, v)) return; save.vehicle = v.id; store(save); call('onVehicle', v.id); leave(); }, { sound: 'engineStart' });
    fill(node, { back: btn('plate white icon', '', 'back', leave, { aria: 'Back', sound: 'uiBack' }), prev: btn('chevron prev', '', 'left', () => turn(-1), { aria: 'Previous', quick: true }), next: btn('chevron next', '', 'left', () => turn(1), { aria: 'Next', quick: true }), pick });
    const cans = node.querySelector('.paints'), mine = PAINTS.filter(p => p.id === 'factory' || save.paints.includes(p.id));
    if (mine.length > 1) for (const p of mine) { const b = btn('can', '', '', () => { save.paint = p.id; store(save); call('onPaint', p.id); for (const c of cans.children) c.setAttribute('aria-checked', String(c === b)); sub(); }, { aria: p.name, quick: true }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String((save.paint || 'factory') === p.id)); b.style.background = `linear-gradient(135deg,${p.swatch[0]} 50%,${p.swatch[1]} 50%)`; cans.append(b); } else cans.remove();
    const sub = () => { const p = PAINTS.find(x => x.id === (save.paint || 'factory')); reg.querySelector('.sub').textContent = mine.length > 1 ? p.name : `${at + 1} of ${vehicles.length}`; };
    const reg = node.querySelector('.reg'), bay = node.querySelector('.bay');
    const paint = (dir = 0) => {
      const v = vehicles[at], open = vehicleOpen(save, v);
      reg.querySelector('b').textContent = v.name; sub();
      if (dir) kick(reg, dir > 0 ? 'flipr' : 'flipl');
      for (const d of node.querySelectorAll('.dial')) d.querySelector('.needle').style.transform = `rotate(${-78 + 156 * clamp((v[d.dataset.g] || 0) / max(d.dataset.g) * .94)}deg)`;
      node.classList.toggle('shut', !open); pick.disabled = !open;
      pick.innerHTML = open ? `<span>${v.id === save.vehicle ? 'Driving' : 'Drive'}</span>` : `${ICON.lock}<span>${vehicleNeed(v)} stamps</span>`;
      stage();
    };
    const stage = () => { const b = bay.getBoundingClientRect(), v = vehicles[at]; if (b.width) call('onGaragePreview', v.id, { x: b.x, y: b.y, w: b.width, h: b.height }, vehicleOpen(save, v)); };
    const turn = d => { at = (at + d + vehicles.length) % vehicles.length; paint(d); };
    let x0 = null;
    bay.addEventListener('pointerdown', e => { if (e.target === bay) { x0 = e.clientX; bay.setPointerCapture(e.pointerId); } });
    bay.addEventListener('pointerup', e => { if (x0 != null && Math.abs(e.clientX - x0) > 36) { sound('uiTap'); turn(e.clientX < x0 ? 1 : -1); } x0 = null; });
    node.turn = d => { sound('uiTap'); turn(d); };
    show('garage', node, { back: () => { sound('uiBack'); leave(); }, primary: pick }); paint();
    let sized = false; const ro = new ResizeObserver(() => { if (view !== node) ro.disconnect(); else if (sized) stage(); sized = true; }); ro.observe(bay); // a turned phone moves the bay
  }

  const under = () => { const t = over.querySelector('.toast'); return t ? t.offsetTop + t.offsetHeight : 0; };
  function placeWord(n, o) {
    const t = o.kind === 'hill' ? 'Sled hill' : o.left === 1 ? 'Last snow' : o.left <= 9 ? `${o.left} left` : 'Snow'; if (n.word !== t) { n.word = t; n.querySelector('b').textContent = t; n.classList.toggle('hillish', o.kind === 'hill'); }
  }

  // ---------- public ----------
  const U = {
    async showTitle(s = save, list, trip = null) {
      save = s; if (list) nights = list;
      await levelList();
      const when = trip?.mode === 'daily' ? trip.date === isoToday() ? 'Tonight, ' : `${new Date(`${trip.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(trip.date.slice(0, 4) === isoToday().slice(0, 4) ? {} : { year: 'numeric' }) })}, ` : '', small = trip ? `${when}${trip.awake} of ${trip.total} homes awake` : '';
      const i = trip ? trip.index : nextNight(save, nights), def = trip ? { name: trip.name } : nights[i] || { name: 'Maple Lane' };
      const node = el(`<div class="scr title"><div class="post"></div><div class="mast"><h1 class="blade${trip ? ' going' : ''}" style="--len:${def.name.length};--slen:${small.length}"><small>${small || `Night ${i + 1}`}</small>${esc(def.name)}</h1><i data-go></i></div><div class="rail"><i data-a></i><i data-b></i><i data-c></i></div></div>`);
      const go = btn('plate go start', trip ? trip.dawn ? 'See sunrise' : 'Keep going' : stampCount(save) ? 'Continue' : 'Start', '', () => trip ? call('onGoOn') : call('onStart', i), { sound: 'engineStart', build: true });
      fill(node, { go, a: btn('plate white', 'Nights', 'nights', goNights), b: btn('plate white', 'Tonight', 'calendar', goAlbum), c: btn('plate white', 'Garage', 'garage', goGarage) });
      const help = el('<div class="help"></div>'); help.append(btn('plate white', 'How to', 'book', goGuide), btn('plate white icon', '', 'gear', goOptions, { aria: 'Settings' }), muteBtn('plate white icon')); node.append(help);
      node.append(...exitBtn()); gapAt = ''; show('title', node, { primary: go });
    },

    async showNights(s = save, list) {
      save = s; if (list) nights = list;
      await levelList();
      const defs = [...nights.slice(0, 8), { id: 'daily', name: "Tonight's Snowfall" }, { id: 'snowday', name: 'Snow Day' }];
      const n = stampCount(save), gn = goldCount(save), node = el(`<div class="scr nights"><div class="wall"><div class="cards"></div></div><div class="top"><i data-back></i><h1 class="blade">Nights</h1><div class="tally" aria-label="${n} stamps, ${gn} gold">${ICON.stamp}<b>${n}</b>${gn ? `<span class="gn">${ICON.star}<b>${gn}</b></span>` : ''}</div></div></div>`);
      const leave = () => { call('onHome') ?? (handlers.onHome || U.showTitle()); };
      fill(node, { back: btn('plate white icon', '', 'back', leave, { aria: 'Back', sound: 'uiBack' }) });
      const next = nextNight(save, nights); let first;
      defs.forEach((d, k) => {
        const i = k < nights.length && k < 8 ? k : d.id === 'daily' ? DAILY : SNOWDAY, tilt = [-2.2, 1.4, 1.9, -1.2, -1.7, 2.3, 1.1, -2, 1.6, -1.4][i];
        const b = el(`<button type="button" class="slot" style="--tilt:${tilt}deg;--n:${k}" aria-label="${esc(d.name)}${i < 8 && !nightOpen(save, d, i) ? `, needs ${nightNeed(d, i)} stamp${nightNeed(d, i) === 1 ? '' : 's'}` : ''}"></button>`);
        const c = card(i, i === DAILY ? { ...d, date: today() } : d); b.append(c);
        if (i === DAILY) c.querySelector('.say').append(el(`<em class="date">${today()}</em>`));
        b.addEventListener('click', () => lift(i, d, b)); node.querySelector('.cards').append(b);
        if (i === next) first = b;
      });
      show('nights', node, { back: () => { sound('uiBack'); leave(); }, primary: first });
      const wall = node.querySelector('.wall'); if (first) wall.scrollTop = Math.max(0, first.offsetTop - wall.clientHeight * .45);
    },

    showGarage, showGuide: goGuide, showOptions: goOptions,
    showAlbum(s = save) {
      save = s; const leave = () => call('onHome');
      const node = albumNode({ el, btn, close: leave, save, today: isoToday(), play: d => call('onDaily', d), paints: PAINTS, months: MONTHS, goal: GOAL, first: FIRST, date: cameFrom || undefined }); cameFrom = '';
      show('album', node, { primary: node.primary, back: () => { sound('uiBack'); leave(); } });
    },

    showPause() {
      if (screen === 'pause' || screen === 'fail') return;
      const resume = btn('plate go wide', 'Resume', '', () => { U.hideAll(true); call('onResume'); });
      const node = el('<div class="scr pause" role="dialog" aria-modal="true" aria-label="Paused"><div class="post"></div><div class="stack"></div></div>');
      // A Snow Day has no clock, so its morning is asked for here.
      const sun = seen.timed === false && !seen.sunDone && handlers.onLetSunUp ? [btn('arrowr plate', 'Let the sun up', 'sun', () => { U.hideAll(true); call('onResume'); seen.sunDone = true; call('onLetSunUp'); })] : [];
      node.querySelector('.stack').append(resume, ...sun, btn('arrowr plate', 'Restart', 'again', () => call('onRestart'), { build: true }), btn('arrowl plate', 'Nights', 'nights', goNights)); const pair = el('<div class="pair"></div>'); pair.append(btn('plate white', 'How to', 'book', goGuide), btn('plate white', 'Settings', 'gear', goOptions)); node.querySelector('.stack').append(pair); node.append(...exitBtn());
      show('pause', node, { primary: resume, back: () => { sound('uiBack'); U.hideAll(true); call('onResume'); } });
    },

    showResult,

    // The street sign that swings in as a night begins.
    showSign(level) {
      const i = level.index ?? (nights || []).findIndex(n => n.id === level.id), label = i >= 0 && i < 8 ? `Night ${i + 1}` : /daily|tonight/i.test(level.id) ? dayName(level.def?.date) : '';
      place = { name: level.name, tag: label };
      const n = el(`<div class="signdrop" role="status"><div class="arm"></div><div class="hang"><h1 class="blade" style="--len:${level.name.length}">${label ? `<small>${label}</small>` : ''}${esc(level.name)}</h1></div></div>`);
      ready(); over.querySelector('.signdrop')?.remove(); over.append(n);
      hudEl.classList.add('waiting'); clearTimeout(signT);
      signT = setTimeout(() => { n.classList.add('up'); hudEl.classList.remove('waiting'); setTimeout(() => n.remove(), 700); }, 2500);
    },

    hud, gap, uncover: ready,

    // angle: screen radians, 0 = right, clockwise. x, y: CSS pixels. o: {kind, left}. null hides it.
    pointer(angle, x, y, o = {}) {
      if (angle == null) { if (pointerEl) pointerEl.classList.remove('on'); return; }
      if (!pointerEl) { pointerEl = el(`<div class="pointer"><div class="turn"><div>${ICON.left}</div></div><b></b></div>`); over.append(pointerEl); }
      pointerEl.classList.add('on');
      // Keep clear of the lost things and the heave disc in the bottom corners: slide up beside them.
      const low = innerHeight - y, side = innerHeight < 480 ? 175 : 190;
      if (low < 150 && (x < side || x > innerWidth - 150)) { const right = x > innerWidth / 2, up = right ? 150 : 105; if (low < up) y = innerHeight - up; }
      if (y < 100 && x > innerWidth - 84) y = 100; // and of the pause button
      if (!skyBox && H) { const r = H.homes.parentNode.getBoundingClientRect(); skyBox = [r.right + 30, r.bottom + 28]; }
      if (skyBox && x < skyBox[0] && y < skyBox[1]) y = skyBox[1]; // and of the night's name and clock
      const lid = under(); if (lid && y < lid + 42) y = lid + 42; // and of a sign that is up
      pointerEl.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; pointerEl.firstChild.style.transform = `rotate(${angle.toFixed(3)}rad)`;
      placeWord(pointerEl, o); pointerEl.classList.toggle('west', x > innerWidth / 2);
    },
    // The same news over a place that is in view. x, y: CSS pixels. null hides it.
    spot(x, y, o = {}) {
      if (x == null || o.near || y - 74 < under()) { if (spotEl) spotEl.classList.remove('on'); return; }
      if (!spotEl) { spotEl = el(`<div class="spot"><div class="pin">${ICON.down}</div><b></b></div>`); over.append(spotEl); }
      spotEl.classList.add('on'); placeWord(spotEl, o); spotEl.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    },

    // Hill height on a small flag. x, y: CSS pixels of the flag top in the world. null hides it.
    hillTag(x, y, metres, target, best = metres, goldAt = 0) {
      if (x == null || (screen && screen !== 'pause')) { if (tagEl && tag.on) { tag.on = false; tagEl.classList.remove('on'); } return; }
      if (!tagEl) { tagEl = el('<div class="hilltag" aria-hidden="true"><div><b></b><small></small></div></div>'); over.prepend(tagEl); tag = {}; }
      const v = Math.round((metres || 0) * 10), won = !!target && best >= target - .05, aim = won && goldAt && best < goldAt - .05 ? goldAt : target;
      if (tag.v !== v) { tag.v = v; tagEl.querySelector('b').textContent = `${(v / 10).toFixed(1)} m`; }
      const say = won && best > metres + .15 ? `best ${best.toFixed(1)}` : won && aim !== target ? `gold ${aim.toFixed(1)}` : target ? `${won ? 'goal' : 'of'} ${target.toFixed(1)}` : '';
      if (tag.t !== say) { tag.t = say; tag.mt = null; tagEl.querySelector('small').textContent = say; }
      if (tag.won !== won) { const first = tag.won === undefined; tag.won = won; tagEl.classList.toggle('won', won); if (won && !first) kick(tagEl.firstChild, 'pop'); }
      if (!tag.on) { tag.on = true; tagEl.classList.add('on'); }
      // Near the right edge the little flag flies the other way, so it is never cut off.
      if (tag.v !== tag.mv || tag.mt !== say) { tag.mv = v; tag.mt = say; tag.w = tagEl.firstChild.offsetWidth; }
      const flip = tag.flip ? x + tag.w > innerWidth - 40 : x + tag.w > innerWidth - 10;
      if (tag.flip !== flip) { tag.flip = flip; tagEl.classList.toggle('flip', flip); }
      const X = Math.round(clamp(x, flip ? tag.w + 6 : 6, innerWidth - 6)), Y = Math.round(clamp(y, 150, innerHeight - 40));
      if (tag.X !== X || tag.Y !== Y) { tag.X = X; tag.Y = Y; tagEl.style.transform = `translate(${X}px,${Y}px)`; }
    },

    // Sunrise: the scene is the screen, with one thing to press. Unpressed, it takes the picture after 12 s.
    showDawn(d = {}) {
      const node = el(`<div class="scr dawn"><div class="where"><small>Good morning</small><b>${esc(d.name ?? place.name ?? '')}</b></div></div>`);
      const take = btn('plate go take', 'Take the postcard', '', () => {
        if (take.disabled) return; take.disabled = true; clearTimeout(timer);
        const flash = el('<div class="flash"></div>'); root.append(flash); setTimeout(() => flash.classList.add('off'), 80); setTimeout(() => flash.remove(), 420);
        node.classList.add('taken'); call('onTakePostcard');
      }, { sound: 'shutter' });
      take.prepend(el('<svg class="shutter" viewBox="0 0 28 28" aria-hidden="true"><circle class="l" cx="14" cy="14" r="11"/><circle class="f" cx="14" cy="14" r="5.5"/></svg>'));
      node.append(take); show('dawn', node, { primary: take });
      const mine = run, timer = setTimeout(() => { if (run === mine) take.click(); }, 12000);
    },

    toast(text, icon, sub = '', ms = 2200) {
      over.querySelector('.toast')?.remove();
      const t = el(`<div class="toast plate white" role="status">${icon ? ICON[icon] || itemIcon(icon) : ''}<span>${esc(text)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></div>`);
      over.append(t); setTimeout(() => t.classList.add('up'), ms); setTimeout(() => t.remove(), ms + 400);
    },

    toggleMute() { U.setMuted(!save.muted); call('onMute', save.muted); },
    setMuted(m) { save.muted = !!m; store(save); root.querySelectorAll('[data-mute]').forEach(paintMute); },

    // keepHud leaves the dash up, for resuming.
    hideAll(keepHud = false) { if (screen === 'fail') return; run++; drop(); if (!keepHud) { hudEl.hidden = true; clearOver(); } document.activeElement?.blur?.(); },
    // No text: this browser cannot draw the game. With text: it stopped, and a reload brings it back.
    fail(text) {
      const node = el(`<div class="scr fail"><div class="plate white closed"><b>Road closed</b><span>${text ? 'The snow got into the works' : 'This browser cannot draw the snow'}</span></div></div>`);
      if (text) node.append(btn('plate go wide', inApp() ? 'Exit' : 'Reload', '', startOver));
      show('fail', node); },
    get screen() { return screen; }, get save() { return save; },
  };

  // ---------- keys and touch ----------
  const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function step([dx, dy]) {
    const scope = view.querySelector('.lift:not(.out)') || view, all = [...scope.querySelectorAll('button:not(:disabled)')].filter(b => b.offsetParent);
    const cur = scope.contains(document.activeElement) && document.activeElement.matches('button') ? document.activeElement : null;
    if (!cur) { (primary || all[0])?.focus(); return; }
    const mid = b => { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = mid(cur);
    let best = null, low = Infinity;
    for (const b of all) if (b !== cur) { const [u, v] = mid(b), along = (u - x) * dx + (v - y) * dy, off = Math.abs((u - x) * dy) + Math.abs((v - y) * dx); if (along > 6 && along + off * 2.2 < low) { low = along + off * 2.2; best = b; } }
    best?.focus({ preventScroll: true }); best?.scrollIntoView({ block: 'nearest', behavior: reduced.matches ? 'auto' : 'smooth' });
  }
  addEventListener('keydown', e => {
    const kbd = 'kbd' in root.dataset, stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (!screen) {
      if (e.key === 'Enter' && H?.sun.classList.contains('on') && !hudEl.hidden) { stop(); H.sun.click(); }
      return;
    }
    if (e.repeat && (e.key === 'Enter' || e.code === 'Space')) { stop(); return; } // a held key presses once
    if (early() && e.key === 'Enter') { stop(); return; }
    if (e.key === 'Tab') { root.dataset.kbd = ''; return; }
    if (e.key === 'Escape' || (screen === 'pause' && e.code === 'KeyP')) { if (back) { stop(); if (!e.repeat) back(); } return; }
    // On the title the arrows and Space still drive the plow until Tab brings focus to the signs.
    const free = screen === 'title' && !kbd;
    if (e.code === 'Space' && free) { e.preventDefault(); return; }
    if (e.key === 'Enter' && !e.repeat && !view.contains(document.activeElement)) { stop(); primary?.click(); return; }
    if (DIR[e.key] && !free) {
      stop(); root.dataset.kbd = '';
      if (screen === 'garage' && DIR[e.key][0]) { if (!e.repeat) view.turn(DIR[e.key][0]); } else step(DIR[e.key]);
    } else if ((e.key === 'Enter' || e.code === 'Space')) e.stopPropagation();
  }, true);
  addEventListener('pointerdown', () => { delete root.dataset.kbd; }, true);
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => call('onGesture'), true); // audio may start here
  // Presses on real controls never reach the game's drag handling.
  for (const t of ['pointerdown', 'mousedown', 'touchstart']) root.addEventListener(t, e => e.stopPropagation(), { passive: true });
  // No pinch zoom, double-tap zoom, pull to refresh or long-press menus.
  for (const t of ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick', 'selectstart', 'dragstart']) document.addEventListener(t, e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || !e.target.closest?.('.wall')) { if (e.cancelable) e.preventDefault(); } }, { passive: false });

  return U;
}
