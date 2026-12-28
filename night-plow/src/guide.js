// Driver's handbook: the how-to screen. A little printed booklet, one section per page.
// guideNode({ el, btn, close, touch, vehicles, buzz }) -> DOM node for show('guide', node, ...)
import { ICON } from './art.js';
import { rubber, print } from './card.js';

const N = '#1b2150', C = '#f5f0e3', A = '#ffb52e', S = '#ffffff', R = '#39416e', M = '#2a3576';
const W = 240, H = 132;
const ic = (n, x, y, s, col = C, flip = false, cls = '') => `<g class="${cls}"><g transform="translate(${flip ? x + s : x} ${y})${flip ? ' scale(-1 1)' : ''}" style="color:${col}">${(ICON[n] || '').replace('<svg class="i ', `<svg width="${s}" height="${s}" overflow="visible" class="`)}</g></g>`;
const frame = inner => `<svg class="gd-pic" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="true"><rect width="${W}" height="${H}" rx="7" fill="${N}"/><g fill="${C}" opacity=".7"><circle cx="22" cy="16" r="1"/><circle cx="64" cy="30" r=".8"/><circle cx="118" cy="12" r="1"/><circle cx="170" cy="24" r=".8"/><circle cx="216" cy="14" r="1"/></g>${inner}</svg>`;
const ground = (y = 96) => `<path d="M0 ${y}h${W}v${H - y - 7}a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="${S}"/>`;
const house = (x, y, cls = '') => `<g transform="translate(${x} ${y})"><path d="M0 12h26v18H0z" fill="${M}" stroke="${C}" stroke-width="1.6"/><path d="M-4 12.5 13 0l17 12.5z" fill="${S}" stroke="${N}" stroke-width="1"/><rect x="6" y="17" width="7" height="8" fill="${N}"/><g class="gd-lit ${cls}"><rect x="6" y="17" width="7" height="8" fill="${A}"/><path d="M9.5 17v8M6 21h7" stroke="${N}" stroke-width="1"/></g><rect x="17" y="19" width="5" height="11" fill="${C}"/></g>`;
const lamp = (x, y, cls = '') => `<g transform="translate(${x} ${y})"><path d="M0 38V4" stroke="${C}" stroke-width="2.2" stroke-linecap="round"/><circle cy="0" r="4.6" fill="${N}" stroke="${C}" stroke-width="1.6"/><g class="gd-lit ${cls}"><circle r="11" fill="${A}" opacity=".28"/><circle r="4.6" fill="${A}"/><path d="M-9-9l-4-4M9-9l4-4M0-12v-6M-12 0h-5M12 0h5" stroke="${A}" stroke-width="1.8" stroke-linecap="round"/></g></g>`;
const clods = (d, x, y, n = 3) => `<g transform="translate(${x} ${y})"><path d="${d}" fill="none" stroke="${C}" stroke-width="1.2" opacity=".45"/>${Array.from({ length: n }, (_, k) => `<circle class="gd-clod" r="${3.4 - k * .5}" fill="${S}" stroke="${N}" stroke-width=".8" style="offset-path:path('${d}');--d:${28 + k * 26}%;--k:${k}"/>`).join('')}</g>`;
const glint = (x, y, k) => `<g transform="translate(${x} ${y})"><path class="gd-glint" style="--k:${k}" d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2z" fill="${A}" stroke="${N}" stroke-width="1.2" stroke-linejoin="round"/></g>`;
const road = (y = 100, h = 20) => `<rect y="${y}" width="${W}" height="${h}" fill="${R}"/>`;

const PICS = {
  drive: touch => frame(`${ground(40)}<path class="gd-carve" d="M30 104C70 104 80 66 120 66s52 20 82 6" fill="none" stroke="${R}" stroke-width="15" stroke-linecap="round" pathLength="100"/>
    <g class="gd-drive">${ic("plow", 150, 64, 30, A, true)}</g>
    <g class="gd-thumb"><circle cx="206" cy="70" r="13" fill="${A}" opacity=".35"/><circle cx="206" cy="70" r="13" fill="none" stroke="${N}" stroke-width="1.4"/>${touch ? ic('hand', 195, 64, 24, N) : `<path transform="translate(201 66)" d="M0 0v17l4.6-4.2 3.1 7.2 3.2-1.4-3.1-7h6.2z" fill="${N}" stroke="${C}" stroke-width="1.2" stroke-linejoin="round"/>`}</g>`),
  clear: () => frame(`${ground(88)}${road()}${house(70, 58, 'gd-l2')}${house(118, 58, 'gd-l2')}${lamp(214, 60, 'gd-l1')}
    <g fill="${S}" class="gd-crumb"><circle cx="70" cy="112" r="2"/><circle cx="112" cy="106" r="1.6"/><circle cx="150" cy="114" r="1.8"/></g>
    <rect class="gd-snow" x="40" y="99" width="160" height="22" fill="${S}"/>
    <g class="gd-plow">${ic('plow', 168, 90, 30, A, true)}</g>`),
  heave: () => frame(`${ground(100)}${road(104, 16)}${ic('plow', 22, 82, 34, A, true)}<path d="M56 110q6-16 15 0z" fill="${S}" stroke="${N}" stroke-width="1"/>
    ${clods('M0 0Q42-78 84-6', 66, 98)}<path d="M132 104q20-34 40 0z" fill="${S}" stroke="${N}" stroke-width="1"/>
    <g transform="translate(208 50)"><circle r="21" fill="${M}" stroke="${C}" stroke-width="1.6"/><circle class="gd-ring" r="21" fill="none" stroke="${A}" stroke-width="5.5" pathLength="100" stroke-dasharray="100" transform="rotate(-90)"/></g>${ic('heave', 195, 37, 26, C)}`),
  hill: () => frame(`${ground(108)}${ic('plow', 12, 88, 30, A, true)}${clods('M0 0Q46-70 92-30', 44, 102)}
    <path class="gd-hill" d="M96 110Q150 22 204 110z" fill="${S}" stroke="${N}" stroke-width="1"/>
    <g class="gd-mark"><path d="M124 58h100" stroke="${A}" stroke-width="2.2" stroke-linecap="round"/><path d="M224 58l9-6v12z" fill="${A}"/>${ic('star', 196, 36, 16, A)}</g>
    <path d="M150 108V30" stroke="${C}" stroke-width="2" stroke-linecap="round"/><path d="M150 30l17 6-17 6z" fill="${A}" stroke="${N}" stroke-width=".8"/>
    <g transform="rotate(38 184 92)">${ic('sled', 174, 80, 20, N)}</g>`),
  lost: () => frame(`<path d="M0 62Q60 40 120 56t120-8v77a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7z" fill="${S}"/>${glint(70, 78, 0)}${glint(140, 70, 1)}${glint(200, 92, 2)}
    <path d="M70 78C60 100 48 104 40 108" fill="none" stroke="${N}" stroke-width="1.4" stroke-linecap="round"/><path d="M36 110l8-6 1 7z" fill="${N}"/>
    <rect x="10" y="100" width="84" height="26" rx="6" fill="${N}"/>${ic('mitten', 16, 104, 18, A)}<path d="M29 121l3 3 5-6" fill="none" stroke="${S}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <g opacity=".4">${ic('sled', 43, 104, 18, C)}${ic('trumpet', 69, 104, 18, C)}</g>`),
  night: () => frame(`<path d="M28 74Q120-22 212 74" fill="none" stroke="${C}" stroke-width="1.4" opacity=".5"/>
    <g transform="translate(28 74)"><circle r="9" fill="${N}" stroke="${C}" stroke-width="1.2" opacity=".6"/></g>
    <g transform="translate(212 74)"><circle r="9" fill="${A}"/><path d="M-15 0h-5M15 0h5M0-15v-5M-11-11l-3.500-3.500M11-11l3.500-3.500" stroke="${A}" stroke-width="2" stroke-linecap="round"/></g>
    <g class="gd-moon" style="offset-path:path('M28 74Q120-22 212 74')"><circle r="10" fill="${C}"/><circle cx="4.500" cy="-3" r="8" fill="${N}"/></g>
    ${ground(104)}${house(54, 75)}${house(106, 75)}${house(158, 75)}`),
  card: () => frame(`<g transform="rotate(-3 120 66)"><rect x="14" y="14" width="212" height="104" rx="3" fill="${C}"/>
    <rect x="22" y="22" width="130" height="88" fill="${M}"/><path d="M22 84q40-14 70-4t60-6v36H22z" fill="${S}"/>
    <g class="gd-wipe"><rect x="22" y="22" width="130" height="88" fill="#ffcf9b"/><path d="M22 84q40-14 70-4t60-6v36H22z" fill="#f2a59a"/><path d="M40 110q30-30 80-34" fill="none" stroke="${R}" stroke-width="9"/><circle cx="126" cy="44" r="10" fill="${A}"/></g>
    <g class="gd-handle"><path d="M87 20v92" stroke="${N}" stroke-width="2.4"/><circle cx="87" cy="66" r="9" fill="${C}" stroke="${N}" stroke-width="2"/><path d="M84 62l-4 4 4 4M90 62l4 4-4 4" fill="none" stroke="${N}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>
    <rect x="194" y="22" width="24" height="28" fill="${A}" stroke="${N}" stroke-width="1"/><path d="M162 70h56M162 82h56M162 94h40" stroke="${N}" stroke-width="1.4" opacity=".5"/></g>`),
  daily: () => frame(`<rect x="14" y="14" width="128" height="104" rx="4" fill="${C}"/><rect x="14" y="14" width="128" height="18" rx="4" fill="${A}"/>
    ${Array.from({ length: 28 }, (_, k) => { const x = 20 + (k % 7) * 17, y = 38 + (k / 7 | 0) * 19, on = k < 12 && k !== 3 && k !== 8; return `<rect x="${x}" y="${y}" width="14" height="15" rx="2" fill="none" stroke="${N}" stroke-width="1" opacity=".55"/>${on ? `<path class="gd-tick" style="--k:${k}" d="M${x + 3} ${y + 8}l3 3 5-7" fill="none" stroke="${N}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` : ''}`; }).join('')}
    <path d="M150 66h14" stroke="${C}" stroke-width="2" stroke-linecap="round"/><path d="M162 60l8 6-8 6z" fill="${C}"/>
    <g class="gd-prize"><circle cx="202" cy="66" r="27" fill="${M}" stroke="${A}" stroke-width="2.4"/>${ic('plow', 182, 46, 40, A, true)}</g>`),
  snowday: () => frame(`${ground(96)}${road(100, 18)}${ic('plow', 50, 84, 32, A, true)}
    ${[[30, 0], [70, 3], [110, 1], [150, 4], [190, 2], [222, 5], [90, 6], [170, 7]].map(([x, k]) => `<g transform="translate(${x} ${14 + (k * 23) % 62})"><path class="gd-flake" style="--k:${k}" d="M0-5v10M-4.300-2.500l8.600 5M-4.300 2.500l8.600-5" stroke="${S}" stroke-width="1.5" stroke-linecap="round"/></g>`).join('')}
    <rect x="146" y="58" width="84" height="30" rx="6" fill="${C}"/>${ic('pause', 152, 63, 20, N)}<path d="M178 73h12" stroke="${N}" stroke-width="2" stroke-linecap="round"/><path d="M188 68l7 5-7 5z" fill="${N}"/>${ic('sun', 202, 62, 21, N)}`),
  last: () => frame(`${ground(88)}${road()}<path d="M180 101q16-5 30 2 6 8-4 15-18 4-30-3-4-9 4-14z" fill="${S}" stroke="${N}" stroke-width="1"/>
    ${house(30, 58, 'gd-on')}${lamp(86, 60, 'gd-on')}
    <path d="M132 96V44" stroke="${C}" stroke-width="2.600" stroke-linecap="round"/><g class="gd-sign"><path d="M110 30h44l14 12-14 12h-44z" fill="${A}" stroke="${N}" stroke-width="1.400" stroke-linejoin="round"/><path d="M120 42h30M143 36l7 6-7 6" fill="none" stroke="${N}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/></g>`),
};

const i = n => (ICON[n] || '').replace('class="i ', 'class="i gd-i ');
const key = t => `<kbd>${t}</kbd>`, chip = t => `<b class="gd-chip">${t}</b>`;

export function guideNode({ el, btn, close, touch = false, vehicles = [], buzz = () => {} } = {}) {
  const thumb = [['hand', 'Drag anywhere. The plow goes the way you drag.'], ['plow', 'One thumb does it. Lift it to stop.']];
  const mouse = ['plow', `<b>Mouse</b> Hold the button. The plow drives to the cursor.`];
  const keys = ['road', `<b>Keys</b> ${key('W')}${key('A')}${key('S')}${key('D')} or the arrow keys.`];
  const max = k => Math.max(...vehicles.map(v => v[k] || 0), 1e-6), min = k => Math.min(...vehicles.map(v => v[k] || 0));
  const pips = (v, k) => { const lo = min(k), hi = max(k), n = hi > lo ? 1 + Math.round((v[k] - lo) / (hi - lo) * 4) : 3; return `<span class="gd-pips" role="img" aria-label="${n} of 5">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(5 - n)}</span>`; };
  const PAGES = [
    { id: 'drive', t: 'Drive', icon: 'plow', pic: () => PICS.drive(touch), rows: touch ? thumb : [mouse, keys] },
    { id: 'clear', t: 'Open the streets', short: 'Streets', icon: 'road', pic: PICS.clear, rows: [['road', 'Clear a street and its lamp lights.'], ['garage', 'Clear every street by a home and the house wakes.'], ['sun', 'Crumbs melt by themselves.']] },
    { id: 'heave', t: 'Throw the snow', short: 'Throw', icon: 'toss', pic: PICS.heave, rows: [['heave', 'The round button fills as the blade fills.'], ['hand', touch ? 'Tap it to throw.' : `Click it, press ${key('Space')} or right click to throw.`]] },
    { id: 'hill', t: 'The sled hill', short: 'Sled hill', icon: 'hill', pic: PICS.hill, rows: [['hill', 'Pile snow at the flag.'], ['star', 'The tallest it ever stood is what counts.'], ['sled', 'Kids sled on it at sunrise.']] },
    { id: 'lost', t: 'Lost things', icon: 'mitten', pic: PICS.lost, rows: [['star', 'Three hide under the snow each night. They glint.'], ['mitten', 'The icons at the bottom left fill in as you find them.']] },
    { id: 'night', t: 'The night', icon: 'sun', pic: PICS.night, rows: [['sun', 'The moon slides to the sun.'], ['road', `All streets open brings ${chip('Let the sun up')}`], ['garage', 'If morning comes first, neighbors with shovels finish it. Every night ends well.']] },
    { id: 'card', t: 'The postcard', short: 'Postcard', icon: 'nights', pic: PICS.card, stamps: [['streets', 'Streets', 'Every street open before sunrise'], ['hill', 'Hill', 'Reach the goal height'], ['items', 'Found', 'All three lost things']], rows: [['hand', 'Drag the photo to see before and after.'], ['save', 'Save it to keep it.']] },
    { id: 'gold', t: 'Gold goals', icon: 'star', gold: ['Fast time', 'Taller hill', 'Few bumps'], rows: [['star', 'Three extra goals on every night, for later.']] },
    { id: 'trucks', t: 'Stamps and trucks', short: 'Trucks', icon: 'garage', trucks: true, rows: [['stamp', 'Stamps open new nights and new trucks.']] },
    { id: 'daily', t: 'Tonight\u2019s Snowfall', icon: 'calendar', pic: PICS.daily, rows: [['calendar', 'A new town every night, the same for everyone.'], ['again', 'The album plays any night you missed.'], ['star', '10 nights of a month earn that month\u2019s truck paint.'], ['globe', 'May to October the truck works the southern mountains, where it is winter.']] },
    { id: 'snowday', t: 'Snow Day', icon: 'heave', pic: PICS.snowday, rows: [['heave', 'Just snow, for as long as you like.'], ['pause', 'Let the sun up from the pause screen.']] },
    { id: 'last', t: 'Last snow', icon: 'down', pic: PICS.last, rows: [['down', 'When little is left, a sign points to it.'], ['save', 'Leave any time. A half-finished night is kept.']] },
  ];
  const total = PAGES.length;

  const node = el(`<section class="guide" aria-label="Driver's handbook">
    <header class="gd-head"><span data-back></span><h1 class="blade gd-title"><small>Night Plow</small>Driver\u2019s handbook</h1></header>
    <div class="gd-book wall" tabindex="-1"><div class="gd-strip"><span>Dept. of Streets</span><span class="gd-no"></span></div><div class="gd-page" aria-live="polite"></div></div>
    <nav class="gd-nav" aria-label="Pages"></nav></section>`);
  const page = node.querySelector('.gd-page'), book = node.querySelector('.gd-book'), no = node.querySelector('.gd-no'), nav = node.querySelector('.gd-nav');
  node.querySelector('[data-back]').replaceWith(btn('plate white icon gd-close', '', 'back', () => close(), { aria: 'Leave the handbook' }));
  let at = 0; // 0 = contents, 1..total = sections
  const prev = btn('plate white icon gd-prev', '', 'back', () => go(at - 1), { aria: 'Previous page', quick: true });
  const index = btn('plate white gd-index', 'Contents', '', () => go(0), { aria: 'Contents', quick: true });
  const next = btn('plate go gd-next', 'Next', '', () => (at >= total ? close() : go(at + 1)), { quick: true });
  nav.append(prev, index, next);

  function contents() {
    const list = el(`<div class="gd-cover"><div class="gd-coverhead"><h2>Contents</h2><span class="gd-glove">Keep in glove box</span></div><ol class="gd-list"></ol></div>`), ol = list.querySelector('ol');
    PAGES.forEach((p, k) => { const li = document.createElement('li'); li.append(btn('gd-row', p.short || p.t, p.icon, () => go(k + 1), { aria: `${k + 1}. ${p.t}`, quick: true })); ol.append(li); });
    return list;
  }
  function section(p, k) {
    const s = el(`<article class="gd-sec gd-s-${p.id}"><div class="gd-fig"></div><div class="gd-text"><h2><span class="gd-num">${k}</span>${p.t}</h2><ul class="gd-rows">${p.rows.map(([ico, html]) => `<li>${i(ico)}<span>${html}</span></li>`).join('')}</ul></div></article>`), fig = s.querySelector('.gd-fig');
    if (p.pic) fig.innerHTML = p.pic();
    if (p.stamps) { const row = el('<ul class="gd-stamps"></ul>'); for (const [kind, name, what] of p.stamps) { const li = el(`<li><span class="gd-rub"></span><b>${name}</b><span>${what}</span></li>`); try { li.firstChild.append(print(rubber(kind), 'gd-rubc')); } catch { li.firstChild.innerHTML = i('stamp'); } row.append(li); } s.querySelector('.gd-rows').before(row); }
    if (p.gold) fig.append(el(`<div class="gd-gold">${p.gold.map((g, n) => `<div class="gd-tile" style="--k:${n}">${i('star')}<b>${g}</b></div>`).join('')}</div>`));
    if (p.trucks) fig.append(el(`<table class="gd-trucks"><thead><tr><th scope="col"><span class="gd-sr">Truck</span></th><th scope="col">Width</th><th scope="col">Speed</th><th scope="col">Muscle</th></tr></thead><tbody>${vehicles.map(v => `<tr><th scope="row">${v.name}</th><td>${pips(v, 'bladeW')}</td><td>${pips(v, 'maxSpeed')}</td><td>${pips(v, 'power')}</td></tr>`).join('')}</tbody></table>`));
    return s;
  }
  function go(n, quiet) {
    n = Math.max(0, Math.min(total, n)); if (n === at && page.firstChild) return;
    const dir = n < at ? -1 : 1, hadFocus = node.contains(document.activeElement); at = n;
    page.replaceChildren(n ? section(PAGES[n - 1], n) : contents());
    page.dataset.dir = dir; page.classList.remove('gd-turn'); void page.offsetWidth; if (!quiet) page.classList.add('gd-turn');
    no.textContent = n ? `Page ${n} of ${total}` : 'Form NP 12';
    prev.disabled = n === 0; index.disabled = n === 0; index.setAttribute('aria-current', n === 0 ? 'page' : 'false');
    next.querySelector('span').textContent = n === 0 ? 'Read' : n >= total ? 'Done' : 'Next';
    next.setAttribute('aria-label', n === 0 ? 'Start reading' : n >= total ? 'Done, leave the handbook' : `Next page, ${PAGES[n].t}`);
    book.scrollTop = 0; node.dataset.at = n;
    if (!quiet && (hadFocus && !node.contains(document.activeElement) || document.activeElement?.disabled)) next.focus({ preventScroll: true });
    if (!quiet) buzz(4);
  }
  go(0, true);

  // swipe sideways to turn the page
  let sx = 0, sy = 0, sid = null;
  book.addEventListener('pointerdown', e => { sid = e.pointerId; sx = e.clientX; sy = e.clientY; });
  book.addEventListener('pointerup', e => { if (e.pointerId !== sid) return; sid = null; const dx = e.clientX - sx, dy = e.clientY - sy; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) go(at + (dx < 0 ? 1 : -1)); });
  book.addEventListener('pointercancel', () => { sid = null; });

  // arrow keys, and rest while the screen is away
  const onKey = e => {
    if (!node.isConnected) return off();
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, d = k === 'ArrowRight' || k === 'PageDown' ? 1 : k === 'ArrowLeft' || k === 'PageUp' ? -1 : 0;
    if (d) { if (at + d < 0 || at + d > total) return; e.preventDefault(); e.stopPropagation(); go(at + d); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (/^[1-9]$/.test(k) && at === 0) { e.preventDefault(); go(+k); }
  };
  const onVis = () => { if (!node.isConnected) return off(); node.classList.toggle('gd-rest', document.hidden); };
  function off() { document.removeEventListener('keydown', onKey, true); document.removeEventListener('visibilitychange', onVis); }
  document.addEventListener('keydown', onKey, true); document.addEventListener('visibilitychange', onVis);
  node.guide = { go, primary: next, off };
  return node;
}
