// Everything drawn over the canvas. createUI({root, atlasIcon, actions, project, nextPos, getSeen, getPlanets, muted}).
//   project(worldX, worldY) -> {x, y} in CSS px (may reuse one object). nextPos() -> {x, y} of the next rock (optional).
import { bus } from '../bus.js';
import { shell } from '../shell.js';
import { reach, COTTON, canvas, felt, running, inset, cutRect, cutCircle, drawText, stitch, satin, cotton, textCanvas, walk, trace, dark, light, C, hash, rng, TAU } from './craft.js';
import { samplePath, layout } from './letters.js';
import { h, skin, button, letters, icon, setArt, whenArt, badge, say, calm, wordButton, SPRING, OUT } from './parts.js';
import { BY, STAGE_NAMES, STAGE_AT, chatLine, backLine, logOf } from './content.js';
import { createGoals, composePostcard, drawBadge } from './goals.js';
import { createLogo } from './logo.js';
import { createSheets } from './sheets.js';
import { createHowto } from './howto.js';
import { comfort } from './comfort.js';
import { createQuilt, createPost } from './quilt.js';

const KEY = 'pocketplanet.v1.ui', BACK = '#2a4456';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createUI(opts) {
  const { root, actions = {} } = opts, project = opts.project || ((x, y) => ({ x: innerWidth / 2 + x, y: innerHeight / 2 + y }));
  root.classList.add('pp-ui'); let mem = {}; try { const m = JSON.parse(shell.store.get(KEY)); if (m && typeof m === 'object' && !Array.isArray(m)) mem = m; } catch {} for (const k of ['fresh', 'r', 'c']) if (!Array.isArray(mem[k])) mem[k] = [];
  const keep = () => shell.store.set(KEY, JSON.stringify(mem));
  const tidy = () => { for (const k of ['log', 'badges']) if (!mem[k] || typeof mem[k] !== 'object' || Array.isArray(mem[k])) mem[k] = {}; if (!Array.isArray(mem.skies)) mem.skies = []; }; tidy(); // log: what each friend has said, badges: goals sewn so far
  let artReady = false; const useArt = (f) => { if (f) { artReady = true; setArt(f); } };
  if (opts.atlasIcon) useArt(opts.atlasIcon); else import('../art/atlas.js').then((m) => useArt(m.drawIcon)).catch(() => {});
  let vw = 0, vh = 0, safeT = 0, safeB = 0, muted = !!opts.muted, world = null, titled = false, seenCache = null, planetCache = null, visitName = '';
  const act = (n, ...a) => actions[n]?.(...a), fresh = new Set(mem.fresh || []), known = { residents: new Set(mem.r || []), compounds: new Set(mem.c || []) };
  const live = h('div', 'pp-sr'); live.setAttribute('aria-live', 'polite'); root.append(live);

  // ---- HUD ----
  const hud = h('div', 'pp-hud off'); root.append(hud);
  const wonder = h('div', 'pp-wonder'); wonder.setAttribute('role', 'img'); const wc = h('canvas'); wonder.append(wc); hud.append(wonder);
  skin(wonder, (c, w, H) => { const p = cutRect(0, 0, w, H, H / 2.4, 7, .8); felt(c, p, '#2f4a5b', { lift: .7, seed: 7 }); running(c, inset(p, 5), { color: '#8fb0b5', w: 1.6, len: 5.5, gap: 4, seed: 2 });
    const x = 23, y = H / 2; for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI + .39; satin(c, [[x - Math.cos(a) * 7.6, y - Math.sin(a) * 7.6, x, y, x + Math.cos(a) * 7.6, y + Math.sin(a) * 7.6]], 2.4, C.butter, { shadow: i ? 0 : .7 }); } });
  let wctx = null, wShown = 0, wVel = 0, wDrawn = -1, wW = 0;
  const inkSize = (n) => (vw < 420 && n > 5 ? 13 : 15);
  const drawWonder = (v) => { const s = String(v), fs = inkSize(s.length), W = Math.max(26, Math.ceil(layout(s, fs).width) + 5); if (s.length !== digits) { digits = s.length; if (vw < 720) buildTape(); } if (W !== wW) { wW = W; wctx = canvas(W, 24, wc); } wctx.clearRect(0, 0, W, 24); drawText(wctx, s, 2.5, 19 - (15 - fs) * .5, { size: fs, w: 3.2 }); wDrawn = v; };

  const tape = h('div', 'pp-tape'), tBase = h('canvas'), tFill = h('canvas'), needle = h('canvas', 'pp-needle'), marks = []; tape.append(tBase, tFill); tape.setAttribute('role', 'progressbar'); tape.setAttribute('aria-label', 'Growth'); tape.setAttribute('aria-valuemin', '0'); tape.setAttribute('aria-valuemax', '100');
  for (let i = 1; i <= 5; i++) { const m = h('canvas', 'pp-mark'); marks.push(m); tape.append(m); } tape.append(needle); hud.append(tape);
  let digits = 1, TW = 0, line = null, gShown = 0, gVel = 0, gDrawn = -1, fctx = null, reached = 0, N = 26; const P = {}, Q = {};
  const drawMark = (i, on) => { const c = canvas(22, 22, marks[i], reach(.3)), last = i === 4, r = last ? 8.6 : 6.8, col = on ? (last ? C.butter : [C.rose, C.moss, C.sea, C.persimmon][i]) : '#c9b48f'; const p = cutCircle(11, 11, r, i + 2, .25); felt(c, p, col, { lift: .3, fuzz: 0, edge: .4 }); c.strokeStyle = dark(col, .45); c.globalAlpha = .5; c.lineWidth = 1; c.beginPath(); c.arc(11, 11, r * .66, 0, TAU); c.stroke(); c.globalAlpha = 1; for (const [a, b] of [[-1, 0], [1, 0]]) { c.fillStyle = dark(col, .7); c.beginPath(); c.arc(11 + a * 2.1, 11 + b * 2.1, 1.15, 0, TAU); c.fill(); } if (on) stitch(c, 9, 11, 13, 11, 1.4, C.cream, 0); };
  function buildTape() {
    // the tape lives between the score, however long it gets, and the bell
    const score = Math.max(80, 50 + layout('0'.repeat(digits), inkSize(digits)).width + 6), L = wonder.offsetLeft + score + 6, Rr = (bMute.offsetLeft || vw - 56) - 6, mid = vw / 2 + (vw < 720 ? 26 : 0);
    TW = Math.max(90, Math.min(440, vw - 200, Rr - L)); tape.style.left = clamp(mid, L + TW / 2, Math.max(L + TW / 2, Rr - TW / 2)) + 'px'; const H = 50, x0 = 14, x1 = TW - 14, rise = Math.min(9, TW * .03), pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60; pts.push(x0 + (x1 - x0) * t, 25 - Math.sin(t * Math.PI) * rise + rise * .5); }
    tape.style.width = TW + 'px'; line = walk(pts, false); N = Math.round(line.len / 11.5); const c = canvas(TW, H, tBase, reach(.7)), b = 10.5, up = [], dn = [];
    for (let s = -9; s <= line.len + 9; s += 5) { const q = clamp(s, 0, line.len); line.at(q, P); const e = s - q, x = P.x + P.ny * e, y = P.y - P.nx * e; up.push([x - P.nx * b * -1, y - P.ny * b * -1]); dn.push([x - P.nx * b, y - P.ny * b]); }
    const top = up[0][1] < dn[0][1] ? up : dn, bot = top === up ? dn : up, poly = [...top.flat(), ...bot.reverse().flat()];
    felt(c, poly, '#efddb6', { lift: .7, fuzz: .5, seed: 12, edge: .22 }); bot.reverse(); const sgn = Math.sign(bot[0][1] - top[0][1]);
    line.at(0, P); const ns = P.ny * sgn > 0 ? 1 : -1; c.strokeStyle = '#7b5a40'; c.lineCap = 'butt';
    for (let i = 0; i <= 40; i++) { line.at(line.len * i / 40, P); const l = i % 4 ? 2.6 : 4.6; c.lineWidth = i % 4 ? .8 : 1.2; c.globalAlpha = .75; c.beginPath(); c.moveTo(P.x + P.nx * ns * 10, P.y + P.ny * ns * 10); c.lineTo(P.x + P.nx * ns * (10 - l), P.y + P.ny * ns * (10 - l)); c.stroke(); } c.globalAlpha = 1; c.lineCap = 'round';
    for (let i = 0; i < N; i++) { line.at((i + .04) * line.len / N, P); c.fillStyle = 'rgba(90,62,42,.42)'; c.beginPath(); c.arc(P.x, P.y - 1.5, .95, 0, TAU); c.fill(); }
    fctx = canvas(TW, H, tFill); gDrawn = -1;
    marks.forEach((m, i) => { line.at(line.len * (i < 4 ? STAGE_AT[i + 1] : 1), P); m.style.translate = `${P.x - 11}px ${P.y - 12.5}px`; drawMark(i, i < reached); });
    const n = canvas(40, 16, needle, 16); n.save(); n.shadowColor = 'rgba(3,7,12,.5)'; n.shadowBlur = 6; n.shadowOffsetY = 6; n.shadowOffsetX = 2; n.fillStyle = '#c9d2d4'; n.beginPath(); n.moveTo(3, 5.6); n.quadraticCurveTo(1, 8, 3, 10.4); n.lineTo(20, 9.6); n.lineTo(37, 8); n.lineTo(20, 6.4); n.closePath(); n.fill(); n.restore(); n.fillStyle = '#7f8f95'; n.beginPath(); n.moveTo(3, 10.4); n.lineTo(20, 9.6); n.lineTo(37, 8); n.lineTo(5, 8.6); n.fill(); n.fillStyle = '#33424a'; n.beginPath(); n.ellipse(7.5, 8, 2.8, .9, 0, 0, TAU); n.fill();
  }
  function drawGrowth(g) {
    fctx.clearRect(0, 0, TW, 50); const n = g * N, U = line.len / N, L = U * .5, col = '#e4643a';
    for (let i = 0; i < Math.ceil(n); i++) { const f = Math.min(1, n - i); line.at((i + .06) * U, P); line.at((i + .06) * U + L * f, Q); stitch(fctx, P.x, P.y - 1.5, Q.x, Q.y - 1.5, 3.8, col, .7); }
    line.at(clamp(g, 0, 1) * line.len, P); const lift = Math.sin((n % 1) * Math.PI) * 3, a = Math.atan2(-P.nx, P.ny) - .14; needle.style.transform = `translate(${P.x - 3}px,${P.y - 9.5 - lift}px) rotate(${a}rad)`; needle.style.opacity = g > .985 ? 0 : 1; gDrawn = g;
  }

  // felt cut-outs for the buttons: a scrapbook, a pocket with a planet peeking out, a bell
  const bAlbum = button('Scrapbook', 'pp-book', (c, w, H) => {
    const pg = cutRect(8, 5, w - 10, H - 9, 6, 4, .4); felt(c, pg, '#efe0c0', { lift: .7, fuzz: .4 }); const p = cutRect(3, 3, w - 9, H - 7, 9, 5, .7); felt(c, p, C.rose, { lift: .35, seed: 5 }); running(c, inset(p, 4.5), { color: '#f7d9b8', w: 1.7, len: 5.5, gap: 4 });
    const x = w / 2 - 1, y = H / 2 + 1, s = w / 54; satin(c, [samplePath(`M ${x} ${y + 9 * s} C ${x - 17 * s} ${y - 2 * s} ${x - 8 * s} ${y - 14 * s} ${x} ${y - 5 * s} C ${x + 8 * s} ${y - 14 * s} ${x + 17 * s} ${y - 2 * s} ${x} ${y + 9 * s}`)[0]], 3.8 * s, C.cream);
  }, () => openAlbum(getSeen()), { sound: null });
  const bPocket = button('My pocket', 'pp-pocketb', (c, w, H) => {
    const x = w / 2, r = w * .29, y = H * .37; const pl = cutCircle(x, y, r, 3, .5); felt(c, pl, C.clay, { lift: .4, fuzz: .2 }); c.strokeStyle = '#3a2320'; c.lineWidth = 1.8; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * .4, y - r * .28, r * .19, .2, Math.PI - .2); c.stroke(); } c.fillStyle = 'rgba(233,131,111,.6)'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * .66, y - r * .02, r * .15, r * .1, 0, 0, TAU); c.fill(); }
    const q = samplePath(`M 4 ${H * .4} Q ${w / 2} ${H * .47} ${w - 4} ${H * .4} L ${w - 5} ${H * .72} Q ${w - 7} ${H - 3} ${w * .5} ${H - 2} Q 7 ${H - 3} 5 ${H * .72} L 4 ${H * .4}`, 4)[0]; felt(c, q, C.pine, { lift: .6, seed: 6 }); running(c, inset(q, 4.5), { color: '#dfe3b4', w: 1.7, len: 5.5, gap: 4 });
  }, () => openPocket(getPlanets()), { sound: null });
  const bMute = button('Sound', 'pp-mute', (c, w, H) => {
    const p = cutCircle(w / 2, H / 2, w / 2 - 3, 9, .7); felt(c, p, muted ? '#33444f' : '#3f6675', { lift: .6, seed: 9 }); running(c, inset(p, 4.2), { color: '#9dbcc0', w: 1.4, len: 4.6, gap: 3.6 });
    const x = w / 2, y = H / 2, k = muted ? '#93a4aa' : C.cream; felt(c, [x - 11, y - 3.4, x - 6.6, y - 3.4, x - .8, y - 8.4, x - .8, y + 8.4, x - 6.6, y + 3.4, x - 11, y + 3.4], k, { lift: .35, fuzz: 0, seed: 3 });
    if (muted) { stitch(c, x + 3.6, y - 3.6, x + 10.6, y + 3.6, 2.6, C.persimmon); stitch(c, x + 10.6, y - 3.6, x + 3.6, y + 3.6, 2.6, C.persimmon); } else for (const r of [5, 9.6]) { const l = []; for (let i = 0; i <= 8; i++) { const a = (i / 8 - .5) * 1.7; l.push(x + .6 + Math.cos(a) * r, y + Math.sin(a) * r); } satin(c, [l], 2.3, r > 6 ? C.butter : k, { shadow: .5 }); }
  }, () => toggleMute());
  bMute.setAttribute('aria-pressed', String(muted)); const knot = h('i', 'pp-knot'); bAlbum.append(knot); knot.hidden = !fresh.size; const bTuck = button('Tuck it in', 'pp-tucktag', (c, w, H) => { const p = cutRect(0, 0, w, H, 11, 14, .8); felt(c, p, C.persimmon, { lift: .7, seed: 14 }); running(c, inset(p, 4), { color: '#ffd9b4', w: 1.5, len: 5, gap: 3.6 }); drawText(c, 'Tuck in', w / 2, H / 2 + 6.4, { size: 13, w: 2.8, align: 'center' }); }, () => act('again'), { sound: null }); bTuck.hidden = true; hud.append(bMute, bAlbum, bPocket, bTuck);
  const bHelp = button('How it works', 'pp-help', (c, w, H) => { const p = cutCircle(w / 2, H / 2, w / 2 - 3, 12, .7); felt(c, p, '#3f6675', { lift: .6, seed: 12 }); running(c, inset(p, 4.2), { color: '#9dbcc0', w: 1.4, len: 4.6, gap: 3.6 }); drawText(c, '?', w / 2, H / 2 + 8, { size: 21, w: 3.4, align: 'center' }); }, () => howto.open(0), { sound: null }); hud.append(bHelp);
  root.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target.closest?.('button')) e.stopPropagation(); });
  root.addEventListener('pointerdown', (e) => { if (e.target !== root) e.stopPropagation(); });
  // calmer motion, one tap from the title: a restless thread that lies down when it is on
  const bCalm = button('Calmer motion', 'pp-calmb', (c, w, H) => {
    const p = cutCircle(w / 2, H / 2, w / 2 - 3, 12, .7), on = comfort.calm, l = []; felt(c, p, on ? C.pine : '#3f6675', { lift: .6, seed: 13 }); running(c, inset(p, 4.2), { color: on ? '#a9c9a4' : '#9dbcc0', w: 1.4, len: 4.6, gap: 3.6 });
    for (let i = 0; i <= 30; i++) { const t = i / 30; l.push(w / 2 + (t - .5) * w * .5, H / 2 + Math.sin(t * TAU * (on ? 1 : 2.5)) * (on ? 1.7 : 6.4)); } satin(c, [l], 3.1, C.cream, { shadow: .6 });
  }, () => { comfort.set({ calm: !comfort.calm }); calmTag(); }, { sound: 'press' }); hud.append(bCalm);
  let calmSay = null; const calmTag = () => { calmSay?.remove(); const t = calmSay = letters(comfort.calm ? 'Calmer motion' : 'Lively motion', { size: 14, color: C.cream, shadow: .6 }); t.classList.add('pp-calmsay'); hud.append(t); live.textContent = comfort.calm ? 'Calmer motion on' : 'Calmer motion off'; setTimeout(() => { if (calmSay === t) calmSay = null; t.remove(); }, 1600); };
  const calmShow = () => { bCalm.repaint(); bCalm.setAttribute('aria-pressed', String(comfort.calm)); }; calmShow(); bus.on('comfort', calmShow);
  function toggleMute(v) { muted = v ?? !muted; bMute.repaint(); bMute.setAttribute('aria-pressed', String(muted)); act('mute', muted); return muted; }

  // ---- score pops ----
  const popBox = h('div', 'pp-pops'), pops = []; root.append(popBox);
  for (let i = 0; i < 6; i++) { const e = h('div', 'pp-pop'), cv = h('canvas'); e.append(cv); popBox.append(e); const p = { e, cv, c: null, t: 9, life: 0, x: 0, y: 0, off: 0, off2: 0, amount: 0, label: '', w: 0 }; pops.push(p); }
  const paintPop = (p) => { const t = p.label || '+' + p.amount, big = p.label ? 17 : clamp(13 + p.amount / 60, 14, 20); p.c ||= canvas(210, 46, p.cv, 14); p.c.clearRect(-14, -14, 238, 74); p.w = p.label ? 0 : 1; p.c.globalAlpha = 1; let str = t; const W = layout(str, big).width, size = W > 176 ? big * 176 / W : big; p.half = Math.min(W, 176) / 2 + 12; drawText(p.c, str, 105, 23 + size * .5, { size, align: 'center', color: p.label ? C.butter : C.cream, back: BACK, pad: 5, lift: .5 }); };
  const kick = (p) => { p.cv.getAnimations().forEach((a) => a.cancel()); p.cv.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(.2,.5)', opacity: 0 }, { transform: 'scale(1.16,.9)', opacity: 1, offset: .45 }, { transform: 'scale(.96,1.05)', offset: .72 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };
  function pop({ x, y, amount = 0, label = '' }) {
    amount = Math.round(amount); if (!label && amount < 1) return; if (ctxSheets.open && ctxSheets.open !== 'finale') return;
    if (label) label = String(label).replace(/\bx(\d)/, '×$1');
    const s = project(x, y), sx = s.x, sy = s.y; let near = null; for (const p of pops) if (p.life && p.t < p.life - .25 && Math.abs(p.sx - sx) < 110 && Math.abs(p.sy - sy) < 60) { if (!near || p.t < near.t) near = p; }
    if (near && !label) { if (near.t < .9) { if (!near.label) { near.amount += amount; near.t = Math.min(near.t, .12); paintPop(near); kick(near); } return; } }
    let p = pops.find((q) => !q.life); if (!p) p = pops.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
    for (const q of pops) if (q.life && q !== p && Math.abs(q.sx - sx) < 120 && Math.abs(q.sy - sy) < 70) q.off2 -= 34; // older ones make room
    Object.assign(p, { t: 0, life: label ? 1.25 : .95, x, y, sx, sy, off: 0, off2: 0, amount, label }); paintPop(p); p.e.style.visibility = 'visible'; kick(p);
  }
  const stepPops = (dt) => { for (const p of pops) { if (!p.life) continue; p.t += dt; if (p.t >= p.life) { p.life = 0; p.e.style.visibility = 'hidden'; continue; } const k = p.t / p.life, s = project(p.x, p.y); p.sx = s.x; p.sy = s.y; p.off += (p.off2 - p.off) * Math.min(1, dt * 14); const rise = 26 + 26 * (1 - (1 - k) * (1 - k)), X = clamp(s.x, p.half + 6, vw - p.half - 6), Y = clamp(p.y > 10 ? s.y + rise * .8 - p.off : s.y - rise + p.off, safeT + 84, vh - 60); p.e.style.transform = `translate3d(${(X - 105).toFixed(1)}px,${(Y - 23).toFixed(1)}px,0)`; p.e.style.opacity = k > .78 ? ((1 - k) / .22).toFixed(2) : 1; } };

  // ---- the planet's wish ----
  const WISH = { clay: 'Some clay', ice: 'Some ice', ember: 'An ember', seed: 'A seed', cloud: 'Rain', geode: 'A geode', meadow: 'A meadow', reef: 'A reef', maple: 'A maple', snow: 'Snow', laps2: '2 laps', big: 'Something big', smoosh: 'A smoosh' };
  let rocks = null, recipeT = 0, recipeOn = false, near = 0, asideX = 0, asideY = 0; const rock = (c, kind, x, y, s) => { const p = rocks?.[kind]; if (p) c.drawImage(p, x - s * .82, y - s * .86, s * 1.64, s * 1.64); else icon(c, 'icon_' + kind, x, y, s); };
  const thought = h('div', 'pp-wish'), tInner = h('div', 'pp-wishin'), tcv = h('canvas'), d1 = h('canvas', 'pp-dot'), d2 = h('canvas', 'pp-dot'); tInner.append(tcv); thought.append(tInner); root.append(d2, d1, thought); thought.setAttribute('role', 'img');
  { cotton(canvas(34, 34, d1, COTTON), [[16, 15, 9], [20, 17, 7]], 3); cotton(canvas(26, 26, d2, COTTON), [[12, 11, 5.6]], 5); }
  const bits = Array.from({ length: 7 }, (_, i) => { const b = h('canvas', 'pp-bit'); cotton(canvas(30, 30, b, COTTON), [[14, 13, 7 + (i % 3) * 1.6], [18, 15, 6]], i + 2); root.append(b); return b; });
  let dodge = 0, wishRef = null, wishKey = '', wOn = false, wt = 0, wx = 0, wy = 0, fromX = 0, fromY = 0;
  function paintWish(w) {
    const c = canvas(140, 134, tcv, COTTON), name = WISH[w.kind] || BY[w.kind]?.name || '', need = w.needs || [], pair = need.length > 1; c.translate(12, 0); cotton(c, [[30, 56, 19], [44, 36, 21], [70, 32, 23], [89, 52, 19], [74, 68, 21], [46, 70, 20], [58, 52, 27]], hash(w.icon || 'w'));
    whenArt(() => { if (wishRef !== w) return;
      if (recipeOn && pair) { rock(c, need[0], 35, 52, 31); rock(c, need[1], 83, 52, 31); stitch(c, 54.5, 52, 63.5, 52, 2.8, C.persimmon, .4); stitch(c, 59, 47.5, 59, 56.5, 2.8, C.persimmon, .4); }
      else if (recipeOn && need.length) { rock(c, need[0], 36, 50, 30); stitch(c, 53, 52, 63, 52, 2.6, C.persimmon, .4); stitch(c, 59, 48, 63.5, 52, 2.6, C.persimmon, .4); stitch(c, 59, 56, 63.5, 52, 2.6, C.persimmon, .4); icon(c, 'icon_planet', 82, 51, 32); }
      else if (w.kind === 'laps2') { icon(c, 'icon_planet', 59, 52, recipeOn ? 30 : 26); for (const r of [22, 28]) { const l = []; for (let i = 0; i <= 40; i++) { const a = -.5 + i / 40 * TAU * .93; l.push(59 + Math.cos(a) * r * 1.16, 51 + Math.sin(a) * r * .92); } running(c, l, { closed: false, color: C.persimmon, w: 2.1, len: 5, gap: 3.4 }); } if (recipeOn) rock(c, 'clay', 84, 33, 15); }
      else if (w.kind === 'big') { rock(c, need[0] || 'clay', 66, 47, 54); rock(c, need[0] || 'clay', 31, 65, 15); }
      else if (w.kind === 'smoosh') { rock(c, need[0] || 'clay', 45, 53, 36); rock(c, need[1] || 'clay', 74, 48, 36); }
      else if (need.length === 1) rock(c, w.kind, 59, 50, 44); else icon(c, w.icon, 59, 50, 46);
    });
    if (name) { const W = Math.max(44, Math.ceil(layout(name, 10.5).width) + 22), p = cutRect(58 - W / 2, 88, W, 25, 9, 6, .6); felt(c, p, C.butter, { lift: .5, seed: 6 }); running(c, inset(p, 3.2), { color: '#b0702c', w: 1.1, len: 3.8, gap: 2.8, sh: .3 }); drawText(c, name, 58, 104.6, { size: 10.5, w: 2.3, align: 'center', color: '#5b3424', shadow: 0 }); }
    thought.setAttribute('aria-label', 'Wishing for ' + name.toLowerCase() + (recipeOn && pair ? ', ' + need.join(' and ') : ''));
  }
  const showBits = (v) => { for (const e of [thought, d1, d2]) e.style.visibility = v ? 'visible' : 'hidden'; };
  function stepWish(w, dt) {
    const want = w.wish && !w.wish.granted && w.phase === 'play' && !titled ? w.wish : null, key = want ? want.icon + want.kind : '';
    if (want !== wishRef) { recipeT = 0; recipeOn = false; if (want && key === wishKey && wOn) { wishRef = want; paintWish(want); } }
    if (want !== wishRef && (key !== wishKey || !wOn)) {
      if (want) { wishRef = want; wishKey = key; paintWish(want); wOn = true; showBits(true); if (!calm()) { tInner.animate([{ transform: 'scale(0)' }, { transform: 'scale(1.12,.92)', offset: .55 }, { transform: 'scale(.96,1.05)', offset: .78 }, { transform: 'none' }], { duration: 420, delay: 160, easing: 'ease-out', fill: 'backwards' }); } }
      else if (wOn) { wOn = false; wishRef = null; wishKey = ''; burst(w.phase === 'play'); }
    } else if (want) wishRef = want;
    if (!wOn) return; wt += dt; recipeT = Math.max(0, recipeT - dt); const open = recipeT > 0 || (want?.tries ?? 0) >= 4; if (want && open !== recipeOn) { recipeOn = open; paintWish(want); if (!calm()) tInner.animate([{ transform: 'scale(.86,1.1)' }, { transform: 'scale(1.06,.95)', offset: .5 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); } const R = (w.planet?.R || 40), a = project(R * .72, -R * .8), b = project(R * 1.02 + 4, -R * 1.08); fromX = a.x; fromY = a.y; const bx = b.x, by = b.y;
    const T = calm() ? 0 : wt, X = clamp(bx + 50, 70, vw - 70), Y0 = clamp(by - 44, safeT + 128, vh - 200); const under = toastOn ? toastBox.offsetTop + toastOn.offsetTop + toastOn.offsetHeight + 54 : 0; dodge += (Math.max(0, under - Y0) - dodge) * Math.min(1, dt * 9); const Y = Y0 + dodge; wx = X + Math.sin(T * 1.1) * 2.5; wy = Y + Math.sin(T * 1.7) * 4;
    let hit = 0, hx = 0, hy = 0; for (const o of w.rocks || []) if (o.state === 'fly') { const s = project(o.x, o.y), dx = wx - s.x, dy = wy - s.y, d = Math.hypot(dx, dy) || 1, v = clamp((118 - d) / 46, 0, 1); if (v > hit) { hit = v; hx = dx / d; hy = dy / d; } }
    const e8 = Math.min(1, dt * 9); near += (hit - near) * e8; asideX += (hx * hit * 30 - asideX) * e8; asideY += (hy * hit * 22 - asideY) * e8; if (Math.abs(near - (thought._n ?? -1)) > .01) { thought._n = near; thought.style.opacity = d1.style.opacity = d2.style.opacity = (1 - .75 * near).toFixed(2); } wx = clamp(wx + asideX, 66, vw - 62); wy += asideY; // rocks have right of way
    thought.style.transform = `translate3d(${(wx - 70).toFixed(1)}px,${(wy - 52).toFixed(1)}px,0) rotate(${(Math.sin(T * .9) * 2).toFixed(2)}deg)`;
    const ax = a.x + 8, ay = a.y - 8; d1.style.transform = `translate3d(${(ax + (X - 26 - ax) * .62 - 17).toFixed(1)}px,${(ay + (Y + 30 - ay) * .62 - 17 + Math.sin(T * 1.7 - .7) * 3).toFixed(1)}px,0)`; d2.style.transform = `translate3d(${(ax + (X - 26 - ax) * .22 - 13).toFixed(1)}px,${(ay + (Y + 30 - ay) * .22 - 13 + Math.sin(T * 1.7 - 1.4) * 2).toFixed(1)}px,0)`;
  }
  function burst(happy) {
    showBits(false); if (!happy) return; if (calm()) return;
    bits.forEach((b, i) => { const a = i / 7 * TAU + .3, r = 46 + (i % 3) * 14; b.style.visibility = 'visible'; b.animate([{ transform: `translate(${wx - 15}px,${wy - 15}px) scale(1.5)`, opacity: 1 }, { transform: `translate(${wx - 15 + Math.cos(a) * r}px,${wy - 15 + Math.sin(a) * r}px) scale(1)`, opacity: 1, offset: .45 }, { transform: `translate(${wx - 15 + Math.cos(a) * r * 1.25}px,${wy + 6 + Math.sin(a) * r * 1.1}px) scale(.3)`, opacity: 0 }], { duration: 560 + i * 24, easing: 'cubic-bezier(.15,.8,.4,1)' }).finished.finally(() => { b.style.visibility = 'hidden'; }); });
  }

  // ---- arrivals and discoveries ----
  const toastBox = h('div', 'pp-toasts'); root.append(toastBox); const queue = []; let note = null, toastOn = null, shownFor = 0, toastT = 0, hold = 0;
  function toast(o) { if (typeof o === 'string') o = { name: o }; if (queue.length > 2) { const i = queue.findIndex((q) => !q.first); if (i >= 0) queue.splice(i, 1); else if (!o.first) return; } if (!toastOn && !queue.length) hold = Math.max(hold, .8); queue.push(o); }
  function showToast(o) {
    const first = !!o.first, f = o.f, el = h('div', 'pp-toast' + (first ? ' first' : ' small') + (f || o.goal ? '' : ' plain')), col = first ? C.page : '#ead9b8';
    const words = h('div', 'pp-toast-t', letters(o.name, { size: (first ? 19 : 15.5) * Math.min(1, 12 / [...o.name].length), /* long goals shrink to stay inside the stitching */ color: '#ad4a3c', shadow: .3 }), o.line ? h('p', '', o.line) : null);
    if (f) { const b = badge(f, first ? 80 : 46, { lift: first ? .8 : .45, coat: o.coat }); if (first) { const ray = h('canvas', 'pp-rays'), c = canvas(150, 150, ray); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + .08; if (Math.cos(a) > .3 && Math.sin(a) > -.8) continue; const r0 = 48, r1 = i % 2 ? 57 : 64; stitch(c, 75 + Math.cos(a) * r0, 75 + Math.sin(a) * r0, 75 + Math.cos(a) * r1, 75 + Math.sin(a) * r1, 3.2, i % 2 ? C.persimmon : C.butter, .8); } b.prepend(ray); if (!calm()) ray.animate([{ transform: 'scale(.55) rotate(-40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, delay: 160, easing: SPRING, fill: 'backwards' }); } el.append(b); }
    if (o.goal) { const cv = h('canvas', 'pp-goalart'); whenArt(() => drawBadge(canvas(84, 84, cv, reach(.4)), o.goal, 42, 40, 35)); el.append(cv); if (!calm()) cv.animate([{ transform: 'scale(2.2) rotate(-24deg)', opacity: 0 }, { transform: 'scale(.9) rotate(4deg)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: 460, delay: 200, easing: 'ease-in', fill: 'backwards' }); }
    el.append(words); skin(el, (c, w, H) => { const p = cutRect(0, 0, w, H, first ? 24 : 20, 15, 1.1); felt(c, p, col, { lift: 1.1, seed: 15 }); running(c, inset(p, 6), { color: C.persimmon, w: 1.9, len: 6.5, gap: 4.6 }); }, reach(1.1));
    toastBox.append(el); live.textContent = `${o.name}. ${o.line || ''}`;
    el.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(-46px) rotate(-5deg) scale(.7)', opacity: 0 }, { transform: 'translateY(4px) rotate(1.2deg) scale(1.03)', opacity: 1, offset: .6 }, { transform: 'none' }], { duration: first ? 460 : 350, easing: 'cubic-bezier(.2,.8,.4,1)' });
    toastOn = el; shownFor = 0; toastT = o.goal ? 2.8 : first ? 3.9 : 2.6;
  }
  const notice = (o) => { note = o; };
  const dropToast = () => { const el = toastOn; toastOn = null; el.animate(calm() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-30px) rotate(3deg) scale(.86)', opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => el.remove()); };
  const stepToast = (dt) => { hold -= dt; if (toastOn) { toastT -= dt * (queue.length ? 1.4 : 1); if (toastT <= 0) { dropToast(); hold = Math.max(.8, 5.2 - shownFor); } else shownFor += dt; } else if (hold <= 0 && dt > 0 && note && !titled && !ctxSheets.open) { const n = note; note = null; showToast({ ...n, first: true }); toastT = 6; } else if (hold <= 0 && dt > 0 && queue.length && !titled && !ctxSheets.open) { const q = queue.shift(); if (q.stage) { hold = 1.9; stageBanner(q.stage); } else { showToast(q); if (q.goal) shell.buzz('joy'); } } };
  const learn = (f, first) => { if (!f) return; const set = f.mix ? known.compounds : known.residents, isNew = first ?? !set.has(f.type); set.add(f.type); if (isNew) { fresh.add(f.type); knot.hidden = false; if (!calm()) bAlbum.animate([{ transform: 'none' }, { transform: 'rotate(-9deg) scale(1.1)' }, { transform: 'rotate(7deg)' }, { transform: 'none' }], { duration: 420, delay: 700 }); } mem.r = [...known.residents]; mem.c = [...known.compounds]; mem.fresh = [...fresh]; keep(); return isNew; };

  // ---- what a friend says when tapped: a felt tag beside them that turns with the planet ----
  const talk = h('div', 'pp-talk'); root.append(talk); let talkT = 0, talkA = 0, talkR = 0, talkW = 0, talkH = 0, talkLow = false;
  function speak(e) {
    const f = BY[e.type]; if (!f || ctxSheets.open || titled) return; const line = chatLine(mem.log, f.type, e.with); keep(); if (!line) return;
    talk.textContent = ''; talk.append(letters(f.name, { size: 11.5, w: 2.5, color: '#ad4a3c', shadow: .2 }), h('p', '', line)); skin(talk, (c, w, H) => { const p = cutRect(0, 0, w, H, 16, hash(f.type) % 30, 1); felt(c, p, C.page, { lift: .9, seed: 9 }); running(c, inset(p, 5), { color: light(f.bg, .1), w: 1.6, len: 5.6, gap: 4.2 }); });
    talk.style.visibility = 'visible'; talkW = talk.offsetWidth; talkH = talk.offsetHeight; talkA = Math.atan2(e.y, e.x) - (world?.planet?.spin || 0); talkR = Math.hypot(e.x, e.y); talkLow = e.y > talkR * .3; talkT = 2 + line.length * .05; live.textContent = `${f.name}. ${line}`; stepTalk(0);
    talk.getAnimations().forEach((a) => a.cancel()); talk.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ scale: '.4 .6', opacity: 0 }, { scale: '1.06 .95', opacity: 1, offset: .55 }, { scale: '1 1' }], { duration: 280, easing: 'ease-out' });
  }
  function hushTalk() { if (talkT <= 0) return; talkT = 0; talk.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170 }).finished.then(() => { if (talkT <= 0) talk.style.visibility = 'hidden'; }, () => {}); }
  function stepTalk(dt) {
    if (talkT <= 0) return; if (dt && ((talkT -= dt) <= 0 || ctxSheets.open || titled)) { talkT = .01; hushTalk(); return; }
    const a = talkA + (world?.planet?.spin || 0), s = project(Math.cos(a) * talkR, Math.sin(a) * talkR), x = s.x, y = s.y; const X = clamp(x - talkW / 2, 10, vw - talkW - 10), Y = clamp(talkLow ? y + 30 : y - talkH - 34, safeT + 62, vh - talkH - 90); talk.style.transform = `translate3d(${X.toFixed(1)}px,${Y.toFixed(1)}px,0)`;
  }

  // ---- goals, the hoop streak and the way out ----
  const goals = createGoals(root), streak = h('div', 'pp-streak'); root.append(streak); let streakN = 0;
  function setStreak(n) {
    if (n === streakN) return; const up = n > streakN; streakN = n; if (n < 2) { streak.classList.remove('on'); return; } streak.textContent = ''; const cv = h('canvas'), c = canvas(74, 40, cv, reach(.6)), p = cutRect(4, 4, 66, 31, 12, 4, .7); felt(c, p, '#2f4a5b', { lift: .6, seed: 4 }); running(c, inset(p, 4), { color: '#8fb0b5', w: 1.4, len: 5, gap: 3.8 }); icon(c, 'icon_hoop', 23, 19.5, 20); drawText(c, '×' + n, 36, 26, { size: 13.5, w: 3, color: C.butter }); streak.append(cv); streak.setAttribute('role', 'img'); streak.setAttribute('aria-label', n + ' hoops in a row'); streak.classList.add('on');
    if (up && !calm()) cv.animate([{ transform: 'scale(.6,.8)' }, { transform: 'scale(1.18,.9)', offset: .45 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
  }
  if (shell.native) { root.classList.add('native'); const door = button('Leave the game', 'pp-door', (c, w, H) => { const p = cutRect(-14, 3, w + 6, H - 8, 13, 6, .7); felt(c, p, '#7d3f45', { lift: .6, seed: 6 }); running(c, inset(p, 4.4), { color: '#e2b79a', w: 1.4, len: 5, gap: 3.8 }); satin(c, [[w - 9, H / 2 - 7.6, w - 17, H / 2 - .6, w - 9, H / 2 + 6.4]], 3.2, C.cream); }, () => { keep(); act('leave'); shell.exit(); }, { sound: 'close' }); root.append(door); }

  // stage banner
  const banner = h('div', 'pp-banner'); root.append(banner);
  function stageBanner(i) { banner.textContent = ''; const t = textCanvas(STAGE_NAMES[i] || '', { size: vw < 500 ? 24 : 30, color: C.cream, back: [C.rose, C.rose, C.pine, '#2b7a80', '#c75f37'][i] || C.rose, pad: 9, lift: .9 }); banner.append(t); t.animate(calm() ? [{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .85 }, { opacity: 0 }] : [{ transform: 'scale(.3,.6) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.12,.92) rotate(2deg)', opacity: 1, offset: .11 }, { transform: 'rotate(-1deg)', offset: .19 }, { transform: 'rotate(1deg)', opacity: 1, offset: .88 }, { transform: 'translateY(-16px) scale(.8)', opacity: 0 }], { duration: 2000 }).finished.finally(() => t.remove()); }

  // ---- title and the two wordless hints ----
  const logo = createLogo(); root.append(logo.el); logo.el.hidden = true;
  const demo = h('div', 'pp-demo'), hand = h('canvas', 'pp-hand'), thread = h('canvas', 'pp-thread'); demo.append(thread, hand); demo.setAttribute('aria-hidden', 'true'); root.append(demo); let demoOn = false, idle = 0, aiming = false;
  {
    const c = canvas(104, 132, hand, reach(1.1)), rev = (p) => { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
    const o = rev(samplePath('M 37 64 C 32 53 19 47 14 54 C 10 62 22 74 30 86 C 36 96 42 101 47 103 L 79 103 C 90 94 94 80 92 60 C 91 49 81 46 77 53 C 76 43 65 41 62 49 C 60 40 53 40 52 47 L 52 17 C 52 5 37 5 37 17 L 37 64', 3)[0]);
    felt(c, o, '#f1dfbe', { lift: 1.1, seed: 8, edge: .34 }); for (const [a, b, d, e] of [[52, 52, 52.5, 66], [63, 54, 63.5, 67], [77, 57, 77, 68]]) stitch(c, a, b, d, e, 1.6, '#b58f66', 0); running(c, inset(o, 4.6), { color: C.persimmon, w: 1.5, len: 5, gap: 4 });
    const f = cutRect(41, 98, 46, 19, 7, 4, .6); felt(c, f, C.persimmon, { lift: .5 }); for (let x = 47; x < 84; x += 5) stitch(c, x, 102, x, 113, 2, '#f7b48f', .4);
    const t = canvas(110, 14, thread); running(t, [4, 7, 106, 7], { closed: false, color: C.butter, w: 2.6, len: 8, gap: 5 });
  }
  const PULL = 96, ANG = 1.95; // pull back down and to the left
  let demoMode = '', demoT = 0, wait = 0;
  // the glove stays under the smile, and clear of a wish
  const chin = () => project(0, (world?.planet?.R || 40) * .62).y;
  function startDemo(mode = 'pull') {
    demoOn = true; demoMode = mode; demoT = mode === 'pull' ? 1e9 : mode === 'spin' ? 4.6 : 6.6; if (mode === 'spin') { spinDemo(); return; } const hy = world?.hand ? project(world.hand.x, world.hand.y).y : vh - 90, x = clamp(vw / 2 + Math.min(110, vw * .22), 90, vw - 70), y = Math.min(Math.max(clamp(hy - 175, vh * .4, vh - 250), chin() + 16, wOn ? wy + 98 : 0), vh - 126); if (y < chin() + 12) { demoOn = false; return; } demo.style.transform = `translate(${x}px,${y}px)`; demo.style.visibility = 'visible';
    const dx = Math.cos(ANG) * PULL, dy = Math.sin(ANG) * PULL, T = 2900, o = { duration: T, iterations: Infinity };
    demo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    if (mode === 'double' && !calm()) { hand.style.transform = thread.style.transform = ''; doubleDemo(dx * .8, dy * .8); return; }
    if (calm()) { hand.style.transform = `translate(${dx}px,${dy}px)`; thread.style.transform = `rotate(${ANG}rad) scaleX(${PULL / 110})`; return; } // one still picture: pulled back, thread stretched
    hand.style.transform = thread.style.transform = '';
    hand.animate([{ transform: 'translate(10px,16px) scale(1.12)', opacity: 0, offset: 0 }, { transform: 'translate(0,0) scale(1.06)', opacity: 1, offset: .12 }, { transform: 'translate(0,0) scale(.94)', opacity: 1, offset: .2, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: `translate(${dx}px,${dy}px) scale(.94)`, opacity: 1, offset: .52 }, { transform: `translate(${dx}px,${dy}px) scale(.94)`, opacity: 1, offset: .64, easing: 'cubic-bezier(.2,1.6,.5,1)' }, { transform: `translate(${dx + 5}px,${dy + 8}px) scale(1.14)`, opacity: 1, offset: .72 }, { transform: `translate(${dx + 8}px,${dy + 14}px) scale(1.12)`, opacity: 0, offset: .84 }, { transform: `translate(${dx + 8}px,${dy + 14}px)`, opacity: 0, offset: 1 }], o);
    const r = `rotate(${ANG}rad)`; thread.animate([{ transform: r + ' scaleX(0)', opacity: 0, offset: 0 }, { transform: r + ' scaleX(.02)', opacity: 1, offset: .2, easing: 'cubic-bezier(.4,0,.3,1)' }, { transform: `${r} scaleX(${PULL / 110})`, opacity: 1, offset: .52 }, { transform: `${r} scaleX(${PULL / 110})`, opacity: 1, offset: .64, easing: 'cubic-bezier(.3,0,.2,1)' }, { transform: r + ' scaleX(0)', opacity: 1, offset: .68 }, { transform: r + ' scaleX(0)', opacity: 0, offset: 1 }], o);
  }
  // two throws, one straight after the other
  function doubleDemo(dx, dy) {
    const T = 3300, o = { duration: T, iterations: Infinity }, P0 = 'translate(0,0) scale(1.06)', dn = 'translate(0,0) scale(.94)', bk = `translate(${dx}px,${dy}px) scale(.94)`, up = `translate(${dx + 4}px,${dy + 7}px) scale(1.12)`, r = `rotate(${ANG}rad)`, L = `${r} scaleX(${PULL * .8 / 110})`, O = r + ' scaleX(0)', E1 = 'cubic-bezier(.4,0,.3,1)';
    hand.animate([{ transform: P0, opacity: 0, offset: 0 }, { transform: dn, opacity: 1, offset: .08, easing: E1 }, { transform: bk, opacity: 1, offset: .24 }, { transform: bk, opacity: 1, offset: .28 }, { transform: up, opacity: 1, offset: .32, easing: E1 }, { transform: P0, opacity: 1, offset: .43 }, { transform: dn, opacity: 1, offset: .47, easing: E1 }, { transform: bk, opacity: 1, offset: .62 }, { transform: bk, opacity: 1, offset: .66 }, { transform: up, opacity: 1, offset: .70 }, { transform: up, opacity: 0, offset: .82 }, { transform: up, opacity: 0, offset: 1 }], o);
    thread.animate([{ transform: O, opacity: 0, offset: 0 }, { transform: O, opacity: 1, offset: .08, easing: E1 }, { transform: L, opacity: 1, offset: .24 }, { transform: L, opacity: 1, offset: .28 }, { transform: O, opacity: 1, offset: .31 }, { transform: O, opacity: 1, offset: .47, easing: E1 }, { transform: L, opacity: 1, offset: .62 }, { transform: L, opacity: 1, offset: .66 }, { transform: O, opacity: 1, offset: .69 }, { transform: O, opacity: 0, offset: 1 }], o);
  }
  // a finger strokes the planet along its lower edge
  function spinDemo() {
    const c = project(0, 0), cx = c.x, cy = c.y, e = project(world?.planet?.R || 40, 0), r = (e.x - cx) * .77 + 22; demo.style.transform = `translate(${cx}px,${cy}px)`; demo.style.visibility = 'visible'; thread.style.transform = 'scaleX(0)'; demo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    const at = (a, s) => `translate(${(Math.cos(a) * r).toFixed(1)}px,${(Math.sin(a) * r).toFixed(1)}px) scale(${s})`; if (calm()) { hand.style.transform = at(1.57, 1); return; } hand.style.transform = '';
    const k = [{ transform: at(2.2, 1.12), opacity: 0, offset: 0 }, { transform: at(2.2, .94), opacity: 1, offset: .14 }]; for (let i = 1; i <= 10; i++) { const f = i / 10, q = f * f * (3 - 2 * f); k.push({ transform: at(2.2 - 1.26 * q, .94), opacity: 1, offset: .14 + .5 * f }); } k.push({ transform: at(.94, 1.14), opacity: 0, offset: .8 }, { transform: at(.94, 1.14), opacity: 0, offset: 1 }); hand.animate(k, { duration: 2300, iterations: Infinity });
  }
  function stopDemo(now) { if (!demoOn) return; demoOn = false; const fin = () => { if (demoOn) return; demo.style.visibility = 'hidden'; hand.getAnimations().forEach((a) => a.cancel()); thread.getAnimations().forEach((a) => a.cancel()); }; now ? fin() : demo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).finished.then(fin, fin); }
  const swapTip = h('div', 'pp-swaptip'); swapTip.append(textCanvas('tap to swap', { size: 13, color: C.butter, back: BACK, pad: 6 })); swapTip.setAttribute('aria-hidden', 'true'); root.append(swapTip); let tip = 0, tipKind = '';
  const nextPos = () => opts.nextPos?.() || (() => { const p = project(world.hand.x, world.hand.y); return { x: p.x + 58, y: p.y + 8 }; })();
  function stepTip(w, dt) {
    if (!tip) { if (!mem.swap && w.phase === 'play' && !titled && w.flicks >= 4 && w.hand && !aiming && !demoOn) { tip = .01; tipKind = w.hand.next; const p = nextPos(), W = swapTip.firstChild.cssW; swapTip.style.visibility = 'visible'; swapTip.style.transform = `translate(${clamp(p.x - W / 2, 8, vw - W - 8)}px,${p.y - 66}px)`; swapTip.firstChild.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(.3) translateY(20px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: SPRING }); if (!calm()) swapTip.firstChild.animate([{ translate: '0 0' }, { translate: '0 5px' }, { translate: '0 0' }], { duration: 1100, iterations: Infinity, easing: 'ease-in-out' }); } return; }
    if (tip < 0) return; tip += dt; if (tip > 4.5 || ctxSheets.open) endTip(true);
  }
  const endTip = (done = true) => { if (tip <= 0) { if (done) { mem.swap = 1; keep(); tip = -1; } return; } tip = done ? -1 : 0; if (done) { mem.swap = 1; keep(); } swapTip.firstChild.getAnimations().forEach((a) => a.cancel()); swapTip.firstChild.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.8)' }], { duration: 200 }).finished.finally(() => { if (tip <= 0) swapTip.style.visibility = 'hidden'; }); };

  // where the wordmark ends, so the planet can stay clear of it
  let boxed = null; const titleBox = () => { if (!titled) return null; if (!boxed) { const e = logo.el; if (!e.offsetWidth) return null; const aside = root.classList.contains('aside'); boxed = { aside, right: e.offsetLeft + e.offsetWidth, bottom: e.offsetTop + e.offsetHeight }; } return boxed; };
  function showTitle() { titled = true; hud.classList.add('off'); root.classList.add('titled'); root.classList.toggle('back', !!opts.isBack?.()); boxed = null; logo.el.hidden = false; logo.el.getAnimations().forEach((a) => a.cancel()); logo.enter(); idle = 0; post?.refresh(); }
  function hideTitle() { if (!titled) return; titled = false; root.classList.remove('titled'); hudState(); logo.exit()?.then?.(() => { if (!titled) logo.el.hidden = true; }); if (!calm()) logo.el.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-1deg)' }], { duration: 460, easing: 'ease-in' }); act('start'); }

  // ---- sheets ----
  const howto = createHowto({ atlasIcon: opts.atlasIcon }), over = () => (howto.isOpen ? 'howto' : quilt?.isOpen ? 'quilt' : post?.isOpen ? 'letter' : null); // whole-screen layers that can lie over a sheet
  const ctxSheets = { open: null, hasArt: () => artReady, changed: null, over, coats: opts.meta?.coats ? (t) => opts.meta.coats(t) : null }; const sheets = createSheets(root, ctxSheets); let quilt = null, post = null, sew = false, tucked = false;
  if (opts.meta?.quilt) { // the quilt and the morning post, once the game keeps them
    const kit = { meta: opts.meta, shell, atlasIcon: opts.atlasIcon }; quilt = createQuilt(kit); post = createPost({ ...kit, claim: actions.claimGift ? () => act('claimGift') : undefined }); root.append(post.chip, quilt.el, post.el);
    quilt.onClose = () => { post.refresh(); if (sheets.open === 'pocket' && !opts.meta.quilt().length) sheets.close(); };
    bus.on('patch', () => { sew = true; }); bus.on('errand', () => post.refresh()); document.addEventListener('visibilitychange', () => { if (!document.hidden) post.refresh(); });
    bus.on('newPlanet', () => { if (sew) { sew = false; tucked = true; setTimeout(() => { if (!ctxSheets.open && !titled) quilt.open({ sew: true }); }, 60); } });
  }
  // the envelope waits by the pocket on the title, on a planet just begun, and when its errand is done
  let mail = false, mailT = 0; const stepMail = (w, dt) => { if ((mailT -= dt) > 0) return; mailT = .25; const p = opts.meta.post(), v = !!p && !tucking && (titled ? root.classList.contains('back') : w.phase === 'play' && (tucked && !p.opened || p.errand.done && !p.claimed)); if (v !== mail) { mail = v; root.classList.toggle('mail', v); post.chip.inert = !v; } };
  root.append(howto.el);
  let tucking = false; const hudState = () => { hud.inert = !!ctxSheets.open || tucking; hud.classList.toggle('off', titled || tucking || ctxSheets.open === 'finale'); };
  ctxSheets.changed = () => { ctxSheets.open = over() || sheets.open; root.classList.toggle('sheeted', !!ctxSheets.open); hudState(); if (ctxSheets.open) { act('sheet'); stopDemo(true); idle = 0; hushTalk(); if (toastOn) dropToast(); } };
  bus.on('ui', (e) => { if (e.sheet === 'howto' || e.sheet === 'quilt' || e.sheet === 'letter') ctxSheets.changed(); });
  const closeTop = () => (howto.isOpen ? howto.close() : quilt?.isOpen ? quilt.close() : post?.isOpen ? post.close() : sheets.close());
  const getSeen = () => opts.getSeen?.() || seenCache || known, getPlanets = () => opts.getPlanets?.() || planetCache || [];
  function openAlbum(seen) { if (seen) seenCache = opts.getSeen ? null : seen; sheets.album(seen || getSeen(), new Set(fresh), { log: mem.log, skies: new Set([...mem.skies, ...getPlanets().map((p) => p.sky), world?.sky ?? 0]), badges: Object.values(mem.badges) }); fresh.clear(); knot.hidden = true; mem.fresh = []; keep(); }
  function openPocket(planets) { if (planets) planetCache = opts.getPlanets ? null : planets; sheets.pocket(planets || getPlanets(), { muted, bests: opts.getBests?.(), onTuck: bTuck.hidden ? null : () => act('again'), onMute: () => toggleMute(), onHowto: () => howto.open(), onQuilt: quilt && (() => quilt.open()), onReset: () => { mem = {}; fresh.clear(); known.residents.clear(); known.compounds.clear(); seenCache = planetCache = null; knot.hidden = true; tip = 0; shell.store.remove(KEY); tidy(); act('resetAll'); }, onVisit: (i, p) => { visitName = p.name || ''; act('visit', i); } }); }
  function showFinale(summary) {
    queue.length = 0; const w = world; sheets.finale(summary || {}, { onTuck: (name) => act('tuck', name), onKeep: () => act('resume'), onTint: (i) => act('setTint', i), onName: (n, typed) => act('setName', n, typed), onPhoto: canPhoto() ? photo : null, tint: w?.planet?.tint, goals: Array.isArray(w?.goals) ? w.goals : [] });
  }

  // ---- pictures ----
  const canPhoto = () => !!actions.postcard, saved = h('div', 'pp-saved'); root.append(saved); let snapping = false;
  async function photo(name) {
    if (snapping) return; snapping = true;
    try { const pic = await actions.postcard(); if (!pic) return; say('camera'); const url = composePostcard(pic, name).toDataURL('image/jpeg', .92), file = (String(name || '').normalize('NFKD').replace(/\p{M}+/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'planet').toLowerCase() + '.jpg'; if (await shell.savePicture(file, url)) flashSaved(); }
    catch (e) { console.info('no picture: ' + (e.message || e)); } finally { snapping = false; }
  }
  function flashSaved() { saved.textContent = ''; const t = textCanvas('Saved', { size: 19, color: C.cream, back: C.pine, pad: 9, lift: .9 }); saved.append(t); live.textContent = 'Picture saved'; t.animate(calm() ? [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .85 }, { opacity: 0 }] : [{ transform: 'scale(.3,.6) rotate(-8deg)', opacity: 0 }, { transform: 'scale(1.12,.92)', opacity: 1, offset: .12 }, { transform: 'none', offset: .2 }, { transform: 'none', opacity: 1, offset: .85 }, { transform: 'translateY(-14px) scale(.8)', opacity: 0 }], { duration: 1900 }).finished.finally(() => t.remove()); }

  // visiting a tucked-away planet
  const visit = h('div', 'pp-visit'), vName = h('div', 'pp-visitname'), home = wordButton('Back home', () => act('resume'), { size: 18, sound: 'close' }); const shoot = sheets.cameraButton(() => photo(visitName || world?.name)); shoot.hidden = !canPhoto(); visit.append(vName, h('div', 'pp-visitrow', shoot, home)); root.append(visit); let visiting = false;
  function stepVisit(w) { const v = w.phase === 'visit'; if (v === visiting) return; visiting = v; visit.classList.toggle('on', v); root.classList.toggle('visiting', v); if (v) { vName.textContent = ''; const n = w.name || visitName; visitName = n || ''; if (n) { let size = vw < 500 ? 22 : 28; const W = layout(n, size).width; if (W > vw - 150) size *= (vw - 150) / W; const t = textCanvas(n, { size, color: C.cream, back: C.pine, pad: 9, lift: .8 }); t.setAttribute('role', 'img'); t.setAttribute('aria-label', n); vName.append(t); } } }

  // ---- events ----
  bus.on('score', pop); bus.on('chat', speak);
  bus.on('resident', (e) => { const f = BY[e.type]; if (!f) return; const first = learn(f, e.first), o = logOf(mem.log, f.type); o.met = Math.max(e.visits | 0, (first ? 0 : Math.max(1, o.met | 0)) + 1); const line = first ? f.line : backLine(mem.log, f.type); keep(); toast({ f, name: f.name, line, first, coat: e.coat | 0 }); });
  bus.on('goal', (e) => { const g = e?.goal || e; if (!g?.label) return; const b = mem.badges[g.id] ||= { id: g.id, label: g.label, n: 0 }; b.n++; b.label = g.label; keep(); goals.cheer(); queue.unshift({ goal: { id: g.id, label: g.label, done: true }, name: g.label, line: 'Done, and sewn into your scrapbook.', first: true }); });
  bus.on('streakEnd', () => setStreak(0)); bus.on('hoop', (e) => setStreak(e.streak || 0));
  bus.on('compound', (e) => { const f = BY[e.kind]; if (f && f.mix && learn(f, e.first)) toast({ f, name: f.name, line: f.line, first: true }); });
  bus.on('stage', (e) => { const i = e.stage; if (i > 0 && world?.phase === 'play') queue.unshift({ stage: i, first: true }); const m = marks[i - 1]; if (m) { if (!calm()) m.animate([{ transform: 'scale(.4)' }, { transform: 'scale(1.7)' }, { transform: 'scale(.9)' }, { transform: 'none' }], { duration: 480, easing: 'ease-out' }); } });
  bus.on('pull', () => { aiming = true; goals.close(); hushTalk(); idle = 0; if (titled) hideTitle(); stopDemo(); if (tip > 0) endTip(true); }); bus.on('pullEnd', () => { aiming = false; });
  bus.on('flick', () => { idle = 0; aiming = false; if (titled) hideTitle(); stopDemo(); if (!mem.demo) { mem.demo = 1; keep(); } });
  bus.on('newPlanet', () => { reached = 0; setStreak(0); marks.forEach((_, i) => drawMark(i, false)); gShown = gVel = 0; });
  bus.on('mute', (e) => { if (e && e.on !== undefined && e.on !== muted) { muted = e.on; bMute.repaint(); bMute.setAttribute('aria-pressed', String(muted)); } });

  function resize() { if (root.classList.contains('writing')) return; vw = root.clientWidth || innerWidth; vh = root.clientHeight || innerHeight; const cs = getComputedStyle(root); safeT = parseFloat(cs.getPropertyValue('padding-top')) || 0; safeB = parseFloat(cs.getPropertyValue('padding-bottom')) || 0; root.classList.toggle('short', vh < 480); root.classList.toggle('aside', vw > vh * 1.15); boxed = null; root.classList.toggle('side', vw > vh && (vw >= 800 || vh < 520)); buildTape(); if (demoOn) { stopDemo(true); idle = 0; } }
  addEventListener('resize', resize); resize(); drawWonder(0); showBits(false);

  function update(w, dt) {
    if (w !== world) { world = w; if (tip > 0) endTip(true); } dt = Math.min(dt, .05); if (!!w._tucking !== tucking) { tucking = !!w._tucking; hudState(); }
    // growth, with a springy needle
    const g = clamp(w.growth || 0, 0, 1); gVel += ((g - gShown) * 60 - gVel * 11) * dt; gShown = clamp(gShown + gVel * dt, 0, 1); if (Math.abs(gShown - gDrawn) > .0015) { drawGrowth(gShown); tape.setAttribute('aria-valuenow', Math.round(g * 100)); }
    const st = g >= 1 ? 5 : (w.stage ?? 0); if (st !== reached) { for (let i = 0; i < 5; i++) if ((i < st) !== (i < reached)) drawMark(i, i < st); reached = st; }
    const target = Math.round(w.wonder || 0); if (target !== wDrawn) { const d = target - wShown; if (d < 0 || d > 4000) wShown = target; else wShown += Math.max(1, d * Math.min(1, dt * 9)); if (wShown > target) wShown = target; const v = Math.floor(wShown); if (v !== wDrawn) { if (v === target || wVel <= 0) { drawWonder(v); wVel = 2; } else wVel--; } if (w._ppw !== target) { w._ppw = target; wonder.setAttribute('aria-label', target + ' wonder'); if (!calm() && !wonder._b) { wonder._b = 1; wonder.animate([{ transform: 'none' }, { transform: 'scale(1.1,.92)' }, { transform: 'scale(.97,1.05)' }, { transform: 'none' }], { duration: 300 }).finished.finally(() => { wonder._b = 0; }); } } }
    if (Number.isFinite(w.sky) && !mem.skies.includes(w.sky) && w.phase === 'play') { mem.skies.push(w.sky); keep(); } if (Number.isFinite(w.streak) && w.streak !== streakN) setStreak(w.streak);
    goals.update(w, dt, titled || tucking || !!ctxSheets.open); stepTalk(dt); root.classList.toggle('streaky', streakN > 1 && w.phase === 'play' && !titled && !ctxSheets.open);
    stepPops(dt); stepWish(w, dt); stepToast(w.timeScale < .9 ? 0 : dt); stepTip(w, dt); stepVisit(w);
    if (demoOn && demoMode !== 'pull') { demoT -= dt; if (demoT <= 0 || w.phase !== 'play' || demoMode === 'spin' && (w._turned || 0) > .4) stopDemo(); }
    if ((w._turned || 0) > .4 && !mem.spin) { mem.spin = 1; keep(); }
    if (!demoOn && !aiming && !ctxSheets.open && w.phase === 'play' && !w.rocks.length && !(tip > 0)) { wait += dt; if (wait > .7) { if (w.wish?.kind === 'smoosh' && !mem.smo && w.flicks > 2) { mem.smo = 1; keep(); startDemo('double'); } else if (!mem.spin && w.flicks >= 12) { mem.spin = 1; keep(); startDemo('spin'); } } } else wait = 0;
    const ripe = w.phase === 'play' && w.growth >= 1 && w._again > w.flicks; if (ripe === bTuck.hidden) { bTuck.hidden = !ripe; root.classList.toggle('ripe', ripe); } if (post) stepMail(w, dt);
    if (!mem.demo && !demoOn && !aiming && !ctxSheets.open && !w.flicks && w.phase !== 'visit' && w.phase !== 'finale') { idle += dt; if (idle > (titled ? 2.4 : 1.8)) startDemo(); }
  }
  /** A tap on the glass: did it land on the wish cloud? */
  function tapAt(x, y) { if (!wOn || ctxSheets.open || Math.hypot(x - wx, (y - wy - 8) * .85) > 50) return false; recipeT = recipeOn ? (recipeT > 0 ? .01 : 0) : 5; say('press'); return true; }
  function setRocks(r) { rocks = r; if (wOn && wishRef) paintWish(wishRef); }
  return { tapAt, setRocks, get titleBox() { return titleBox(); }, update, notice, showTitle, hideTitle, openAlbum, openPocket, showFinale, toast, pop, resize, toggleMute, toggleAlbum: () => (ctxSheets.open === 'album' ? sheets.close() : ctxSheets.open || titled && !root.classList.contains('back') || tucking || openAlbum(getSeen())), swapUsed: () => endTip(true), close: closeTop, get open() { return over() || sheets.open; }, get insets() { return sheets.insets; }, get muted() { return muted; } };
}
