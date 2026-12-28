// node dev/embed.mjs [file] [--promote] : loads the built page as a STRING, the way a WebView does, and plays it with the network cut off.
// Runs: normal storage + reload, about:blank where storage throws, then no storage + no Workers. Exits 1 on any failure.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), FILE = resolve(process.argv[2] || join(ROOT, 'dist/app.html'));
const SHOTS = join(tmpdir(), 'pocket-planet-shots'), GOOD = join(tmpdir(), 'pocket-planet-good-app.html');
const html = readFileSync(FILE, 'utf8'); mkdirSync(SHOTS, { recursive: true });

// listen in on the driver's own connection, to see and refuse every request
let onEvent = () => {}; const Plain = globalThis.WebSocket;
globalThis.WebSocket = class extends Plain { constructor(u) { super(u); this.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.method) onEvent(d); }); } };
const { launch, sleep: nap } = await import('./browser.mjs');
const SLOW = Number(process.env.SLOW) || 1, sleep = (ms) => nap(ms * SLOW); // SLOW=2 for a busy machine

const p = await launch({ w: 390, h: 844, dpr: 2, mobile: true }), t0 = Date.now();
const bail = setTimeout(() => { console.log('FAIL timed out out of time'); process.exit(1); }, 170000 * SLOW * SLOW);
const asked = []; let fails = 0; const ORIGIN = 'https://game.invalid/';
onEvent = (d) => {
  if (d.method !== 'Fetch.requestPaused') return; const { requestId, request } = d.params;
  if (request.url === ORIGIN) return void p.send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: '' }).catch(() => {}); // an empty page that lends the string an origin
  if (request.url.endsWith('/favicon.ico')) return void p.send('Fetch.fulfillRequest', { requestId, responseCode: 204 }).catch(() => {}); // the browser's own question about that empty page
  if (!/^(data|blob|about):/.test(request.url)) asked.push(`${request.method} ${request.url.slice(0, 120)}`);
  p.send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
};
const ok = (yes, what, extra = '') => { if (!yes) fails++; console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} ${yes ? 'ok  ' : 'FAIL'} ${what}${extra === '' ? '' : ': ' + extra}`); return yes; };
await p.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__msgs = []; window.ReactNativeWebView = { postMessage(s) { if (typeof s !== 'string') throw new Error('postMessage wants a string'); __msgs.push(s); } };
  window.__net = []; for (const [o, k] of [[window, 'fetch'], [XMLHttpRequest.prototype, 'open'], [navigator, 'sendBeacon']]) { const f = o[k]; if (f) o[k] = function (...a) { __net.push(k + ' ' + String(a[k === 'open' ? 1 : 0]).slice(0, 80)); return f.apply(this, a); }; }
  for (const k of ['WebSocket', 'EventSource']) window[k] = class { constructor(u) { __net.push(k + ' ' + u); throw new Error('blocked'); } };
` });

async function open(url, before = '') {
  await p.send('Page.navigate', { url }); await sleep(250); if (before) await p.eval(before);
  const { frameTree } = await p.send('Page.getFrameTree'), t = Date.now(); await p.send('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
  for (let i = 0; i < 100; i++) { if (await p.eval('!!(window.__pp && __pp.ready)').catch(() => false)) return Date.now() - t; await sleep(100); } return 0;
}
const state = () => p.eval(`(() => { const w = __pp.world; return { phase: w.phase, flicks: w.flicks, growth: w.growth, art: !!__pp.renderer, ui: !!__pp.ui, sound: __pp.audio ? __pp.audio.state : 'none' }; })()`);
const hand = () => p.eval(`(() => { const h = __pp.world.hand, c = __pp.camera; return { x: innerWidth / 2 + (h.x - c.x) * c.scale, y: c.cy * innerHeight + (h.y - c.y) * c.scale }; })()`);
async function play(n) { for (let i = 0; i < n; i++) { const h = await hand(); await p.drag(h.x, h.y - 6, h.x + (i % 2 ? 38 : -42), Math.min(836, h.y + 62), 120, 40); await sleep(700); } }
async function quietly(what) { const net = await p.eval('window.__net').catch(() => []); ok(!asked.length && !net.length, `${what}: no network attempts`, [...asked, ...net].join(' | ')); asked.length = 0; ok(!p.errors.length, `${what}: no console errors`, p.errors.slice(0, 4).join(' | ')); p.errors.length = 0; }
const press = (find) => p.eval(`(() => { const b = [...document.querySelectorAll('button,[role=button]')].find((e) => ${find}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, name: b.getAttribute('aria-label') || b.textContent.trim(), seen: r.width > 0 && getComputedStyle(b).visibility !== 'hidden' && r.top >= 0 && r.bottom <= innerHeight }; })()`);

const named = (n) => `((e.getAttribute('aria-label') || e.textContent || '').trim() === ${JSON.stringify(n)} && !e.disabled && e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden],[inert]'))`;
const tapOn = async (n) => { const b = await press(named(n)); if (b) await p.tap(b.x, b.y); return b; };
const shown = (sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.hidden || e.closest('[hidden]')) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 200 && r.height > 200; })()`);

try {
  /* 1. a page with an origin: storage works */
  let ms = await open(ORIGIN); if (!ok(ms, 'loads as a string', `${ms} ms`)) throw new Error('did not start: ' + (p.errors[0] || p.logs.slice(-3).join(' | '))); let s = await state(); ok(s.art && s.ui, 'picture and buttons are up', JSON.stringify(s)); await sleep(500); await p.shot(join(SHOTS, 'embed-title.png'));
  await play(3); s = await state(); ok(s.flicks >= 3 && s.phase === 'play', 'three throws land', `${s.flicks} flicks, growth ${s.growth.toFixed(3)}`); ok(s.sound === 'running', 'sound runs after the first touch', s.sound); await p.shot(join(SHOTS, 'embed-play.png'));
  ok(await p.eval('__pp.audio.engine.mute.value > 0.5'), 'sound is audible');
  // leaving and coming back
  const clock = () => p.eval(`new Promise((r) => { const w = __pp.world, a = w.t ?? w.time ?? w.planet.spin; setTimeout(() => r((w.t ?? w.time ?? w.planet.spin) !== a), 350); })`);
  ok(await clock(), 'the world moves'); await p.eval(`dispatchEvent(new Event('pagehide'))`); await sleep(350); ok(!(await clock()), 'hidden: the world rests'); ok((await state()).sound === 'suspended', 'hidden: the sound rests', (await state()).sound);
  await p.eval(`dispatchEvent(new Event('pageshow'))`); await sleep(350); ok(await clock(), 'back: the world moves'); ok((await state()).sound === 'running', 'back: the sound returns', (await state()).sound);
  await p.eval(`document.hasFocus = () => false; dispatchEvent(new Event('blur'))`); await sleep(500); ok(!(await clock()), 'blur in a WebView: rests'); await p.eval(`delete document.hasFocus`); await p.tap(20, 300); await sleep(300); ok(await clock(), 'a touch wakes it');
  // how it works: straight from the screen, or from inside the pocket
  let help = await press(named('How it works')); if (!help) { if (await tapOn('My pocket')) await sleep(900); help = await press(named('How it works')); }
  if (help) { await p.tap(help.x, help.y); await sleep(900); const up = await shown('.ht'); await p.shot(join(SHOTS, 'embed-howto.png')); ok(up, 'how-to opens'); const x = await press(`e.closest('.ht') && ${named('Close')}`); if (x) await p.tap(x.x, x.y); await sleep(700); ok(x && !(await shown('.ht')), 'how-to closes'); } else console.log('note no how-to in the UI yet');
  await p.eval('__pp.ui.close(); void 0'); await sleep(600);
  // the native way out
  const exit = await press(`/leave|exit|way out|back to|close game|games/i.test((e.getAttribute('aria-label') || '') + e.className) && !e.closest('[hidden]') && e.getBoundingClientRect().width`);
  if (exit) { const reach = await p.eval(`(() => { const hit = (x, y) => { const e = document.elementFromPoint(x, y), b = e && e.closest('button,[role=button]'); return b && b.getAttribute('aria-label') === ${JSON.stringify(exit.name)}; }; let x = 0, y = 0; for (let i = 0; i < 80; i++) { if (hit(i, ${exit.y})) x++; if (hit(${exit.x}, ${exit.y} - 40 + i)) y++; } return [x, y]; })()`); ok(exit.seen && reach[0] >= 43 && reach[1] >= 43, 'way out is on screen, 44 px', JSON.stringify(exit) + ' touch area ' + reach.join(' x ')); const over = await p.eval(`(() => { const d = document.querySelector('.pp-door').getBoundingClientRect(), hits = []; for (const e of document.querySelectorAll('[aria-label$=" wonder"], .pp-mute, .pp-book, .pp-pocketb, .pp-help')) { const r = e.getBoundingClientRect(); if (r.width && r.left < d.right && d.left < r.right && r.top < d.bottom && d.top < r.bottom) hits.push(e.getAttribute('aria-label')); } return [document.querySelectorAll('[aria-label$=" wonder"]').length, ...hits]; })()`); ok(over[0] > 0 && over.length === 1, 'the way out covers no counter or button', over.slice(1).join()); await p.eval(`localStorage.removeItem('pocketplanet.v1')`); await p.tap(exit.x, exit.y); await sleep(500); ok(await p.eval(`(localStorage.getItem('pocketplanet.v1') || '').length > 500`), 'leaving saves first'); ok((await p.eval('__msgs')).some((m) => JSON.parse(m).type === 'exit'), 'exit message sent', (await p.eval('__msgs.join().slice(0, 200)'))); } else console.log('note no way out in the UI yet');
  await p.eval('__pp.world.hand.reload = 1; void 0'); await play(1); await p.eval(`dispatchEvent(new Event('pagehide'))`); const before = { flicks: (await state()).flicks, growth: await p.eval('__pp.save.current.growth') }; await quietly('origin');
  ms = await open(ORIGIN); s = await state(); ok(ms && s.flicks === before.flicks && Math.abs(s.growth - before.growth) < 0.02, 'reload resumes the planet', `${before.flicks} -> ${s.flicks} flicks, growth ${before.growth.toFixed(3)} -> ${s.growth.toFixed(3)}`);
  // finale and picture
  const PIC = `/picture|photo|postcard|snap/i.test((e.getAttribute('aria-label') || '') + e.className) && e.getBoundingClientRect().width && getComputedStyle(e).visibility !== 'hidden'`;
  await p.eval(`__pp.ui.hideTitle(); __pp.grow(1); void 0`); for (let i = 0; i < 50 && !(await press(PIC)); i++) await sleep(200);
  await sleep(1200); await p.shot(join(SHOTS, 'embed-finale.png')); const pic = await press(PIC);
  if (pic) { ok(pic.seen, 'picture button is on screen', JSON.stringify(pic)); await p.tap(pic.x, pic.y); let m = null; for (let i = 0; i < 50 && !m; i++) { await sleep(200); m = await p.eval(`(() => { const m = __msgs.map((x) => JSON.parse(x)).find((x) => x.type === 'savePicture'); return m && { name: m.name, head: m.dataUrl.slice(0, 21), kb: Math.round(m.dataUrl.length / 1024) }; })()`); } ok(m && /^data:image\/png/.test(m.head) && /\.png$/.test(m.name) && m.kb > 60 && m.kb < 3000, 'savePicture message sent, a PNG under 3 MB', JSON.stringify(m)); } else console.log('note no picture button in the UI yet');
  // a name typed by hand, kept over a reload
  const nameBox = await tapOn('Write your own name');
  if (nameBox) { await sleep(700); await p.eval(`(() => { const f = document.querySelector('.pp-namedesk input'); if (f) { f.focus(); f.select(); } })()`); await p.send('Input.insertText', { text: 'Zoé Pip' }); await sleep(150); await p.shot(join(SHOTS, 'embed-name.png')); await p.key('Enter'); await sleep(500); ok(await p.eval(`__pp.world.name === 'Zoé Pip'`), 'a name can be typed', await p.eval('__pp.world.name')); await p.eval(`dispatchEvent(new Event('pagehide'))`); await quietly('finale'); ok(await open(ORIGIN) && await p.eval(`__pp.world.name === 'Zoé Pip'`), 'the typed name survives a reload', await p.eval('__pp.world.name')); await p.eval('__pp.ui.hideTitle(); void 0'); const c = await hand(); void c; } else console.log('note no name field in the UI yet');
  // tuck it in, see it on the quilt, read the letter, come back later
  if (!(await press(named('Tuck it in')))) await p.eval(`__pp.bus.emit('fullGrown', {}); void 0`); for (let i = 0; i < 40 && !(await press(named('Tuck it in'))); i++) await sleep(200); await sleep(900);
  ok(await tapOn('Tuck it in'), 'tuck button is there'); for (let i = 0; i < 40 && !(await p.eval(`__pp.world.phase === 'play' && __pp.save.planets.length > 0`)); i++) await sleep(200); await sleep(1500);
  const meta = () => p.eval(`(() => { const m = __pp.save.meta; return m ? JSON.stringify(m) : ''; })()`);
  if (await p.eval(`!!document.querySelector('.qp-quilt')`)) {
    if (!(await shown('.qp-quilt'))) { if (await tapOn('My pocket')) { await sleep(1000); await tapOn('My quilt'); } await sleep(1000); } else console.log('      the quilt opened by itself after the tuck');
    await sleep(1200); ok(await shown('.qp-quilt'), 'quilt opens'); await p.shot(join(SHOTS, 'embed-quilt.png')); ok((await p.eval(`getComputedStyle(document.querySelector('.qp-quilt')).position`)) !== 'static', 'quilt has its styles');
    const x = await press(`e.closest('.qp-quilt') && ${named('Close')}`); if (x) await p.tap(x.x, x.y); else await p.eval('__pp.ui.close(); void 0'); await sleep(900); ok(!(await shown('.qp-quilt')), 'quilt closes'); await p.eval('__pp.ui.close(); void 0'); await sleep(700);
    let mail = null; for (let i = 0; i < 20 && !mail; i++) { mail = await press(`/^(A letter from|Letter from)/.test(e.getAttribute('aria-label') || '') && !e.inert && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .5`); if (!mail) await sleep(200); }
    if (ok(mail, 'the envelope is waiting', mail ? mail.name : '')) { await p.tap(mail.x, mail.y); await sleep(1500); ok(await shown('.qp-post'), 'post opens'); await p.shot(join(SHOTS, 'embed-post.png')); await p.eval('__pp.ui.close(); void 0'); await sleep(600); }
  } else console.log('note no quilt or post in the UI yet');
  await p.eval(`dispatchEvent(new Event('pagehide'))`); const m1 = await meta(), n1 = await p.eval('__pp.save.planets.length'); await quietly('tuck, quilt and post');
  ok(await open(ORIGIN) && n1 === 1 && m1.length > 20 && (await meta()) === m1, 'quilt, letters and the tucked planet survive a reload', `${m1.length} characters, ${n1} planet`);
  await quietly('second reload');
  /* 2. about:blank: touching localStorage throws */
  ms = await open('about:blank'); ok(ms, 'about:blank: loads', `${ms} ms, ${await p.eval(`(() => { try { localStorage.getItem('a'); return 'storage works'; } catch (e) { return 'storage throws ' + e.name; } })()`)}, origin ${await p.eval('String(self.origin)')}`);
  await play(1); s = await state(); ok(s.art && s.ui && s.flicks >= 1 && s.sound === 'running', 'about:blank: plays', JSON.stringify(s)); await p.eval(`dispatchEvent(new Event('pagehide')); dispatchEvent(new Event('pageshow'))`); await sleep(200); await p.shot(join(SHOTS, 'embed-blank.png'));
  ms = await open('about:blank'); s = await state(); ok(ms && s.flicks === 0, 'about:blank: reload starts fresh without a fuss'); await quietly('about:blank');
  /* 3. Android with storage switched off, and no Workers */
  ms = await open('about:blank', `Object.defineProperty(window, 'localStorage', { value: null, configurable: true }); window.Worker = class { constructor() { throw new Error('no workers'); } }; void 0`); await play(1); s = await state(); ok(ms && s.flicks >= 1 && s.sound === 'running', 'no storage, no Workers: plays', JSON.stringify(s)); await quietly('bare');
} catch (e) { ok(false, 'the test itself', e.stack || e); }
await p.close(); clearTimeout(bail);
console.log(`${fails ? fails + ' FAILED' : 'ALL GOOD'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
const DIST = join(ROOT, 'dist/app.html'), promote = process.argv.includes('--promote'); // --promote: a tested candidate takes the place of the old build
if (!fails && promote && FILE !== DIST) { writeFileSync(DIST + '.tmp', html); renameSync(DIST + '.tmp', DIST); console.log('promoted to dist/app.html'); }
if (!fails && (promote || FILE === DIST)) { writeFileSync(GOOD + '.tmp', html); renameSync(GOOD + '.tmp', GOOD); console.log('kept as ' + GOOD); }
process.exit(fails ? 1 : 0);
