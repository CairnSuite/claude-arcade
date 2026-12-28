// Plays dist/app.html the way the phone app gets it: once as plain text on an empty page, once as a file.
//   node tools/check-app.mjs <folder that has puppeteer-core in its node_modules>      (or NP_PUPPETEER=<folder>)
// NP_CHROME=<path>  another Chrome      NP_SHOTS=<folder>  keep a picture of each step      NP_ONLY=text|file  one of the two      NP_LIMIT=<seconds>  default 88
import { promises as fs, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'app.html');
const CHROME = process.env.NP_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', SHOTS = process.env.NP_SHOTS;
const quit = (text) => { console.error(text); process.exit(2); };
const home = process.argv[2] || process.env.NP_PUPPETEER;
if (!home) quit('Say where puppeteer-core is:\n  node tools/check-app.mjs <folder with node_modules/puppeteer-core>');
const lib = [join(home, 'node_modules', 'puppeteer-core'), home].map((p) => resolve(p)).find((p) => existsSync(join(p, 'lib')) && existsSync(join(p, 'package.json')));
if (!lib) quit(`No puppeteer-core in ${home}`);
if (!existsSync(FILE)) quit('No dist/app.html yet. Run: npm run build');
const { exports: ex, main } = JSON.parse(await fs.readFile(join(lib, 'package.json'), 'utf8'));
const { default: puppeteer } = await import(pathToFileURL(join(lib, ex?.['.']?.import || main)));

const html = await fs.readFile(FILE, 'utf8'), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), began = Date.now();
let failed = 0, browser = null;
const line = (ok, name, more = '') => { if (!ok) failed++; console.log(`  ${ok ? 'pass' : 'FAIL'}  ${name}${more ? `  (${more})` : ''}`); return ok; };
const close = async () => { const b = browser; browser = null; if (!b) return; await Promise.race([b.close().catch(() => {}), sleep(4000)]); b.process()?.kill('SIGKILL'); };
const giveUp = (why) => { console.log(`  FAIL  ${why}`); close().finally(() => process.exit(1)); };
const LIMIT = Number(process.env.NP_LIMIT) || 88, watchdog = setTimeout(() => giveUp(`took longer than ${LIMIT} seconds, on a busy Mac try NP_LIMIT=180`), LIMIT * 1000);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => giveUp(`stopped by ${s}`));

async function play(kind) {
  const t0 = Date.now();
  console.log(kind === 'text' ? '\nAs text on an empty page' : '\nAs a file');
  const page = await browser.newPage(), noise = [], asked = [];
  page.setDefaultTimeout(15000);
  const stats = () => page.evaluate(() => { const s = window.__np.stats(); return { state: s.state, percent: s.percent, awake: s.awake, total: s.total, frames: s.frames, screen: document.getElementById('ui').dataset.screen || '' }; });
  const until = async (test, ms) => { const end = Date.now() + ms; for (;;) { const s = await stats().catch(() => null); if (s && test(s)) return s; if (Date.now() > end) return null; await sleep(150); } };
  const shot = async (name) => { if (SHOTS) { await fs.mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, `app-${kind}-${name}.png`) }); } };
  try {
    page.on('console', (m) => { if (['error', 'warn', 'warning', 'assert'].includes(m.type())) noise.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => noise.push(`thrown: ${e?.stack || e}`));
    page.on('error', (e) => noise.push(`crash: ${e.message}`));
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.setRequestInterception(true);
    const self = pathToFileURL(FILE).href;
    page.on('request', (r) => { const u = r.url(); if (/^(data|blob|about):/.test(u) || (kind === 'file' && u === self && r.isNavigationRequest())) return void r.continue().catch(() => {}); asked.push(u); r.abort().catch(() => {}); });
    await page.evaluateOnNewDocument(() => {
      window.__posted = []; window.__caught = [];
      window.ReactNativeWebView = { postMessage: (m) => { window.__posted.push(m); } };
      addEventListener('error', (e) => window.__caught.push(String(e.message || e.target?.tagName || e)), true);
      addEventListener('unhandledrejection', (e) => window.__caught.push(`rejected: ${e.reason?.stack || e.reason}`));
    });
    if (kind === 'text') { await page.goto('about:blank'); await page.setContent(html, { waitUntil: 'load' }); } else await page.goto(self, { waitUntil: 'load' });

    const place = await page.evaluate(() => { let store = 'works'; try { localStorage.getItem('x'); } catch (e) { store = e.name; } return { url: location.href, origin: String(origin), store, bridge: typeof window.ReactNativeWebView?.postMessage }; });
    line(place.bridge === 'function', 'app bridge is there before the game', `${place.url.slice(0, 11)}, origin ${place.origin}`);
    if (kind === 'text') line(place.store === 'SecurityError', 'storage really is blocked here', place.store);

    const up = await until((s) => s.state === 'title' && s.screen === 'title' && s.frames > 10, 15000);
    if (!line(!!up, 'title appears and draws', up ? `${up.frames} frames` : JSON.stringify(await stats().catch((e) => e.message)))) throw new Error('no title, so the rest was skipped');
    const font = await page.evaluate(async () => { await document.fonts.ready; const o = [...document.fonts].filter((f) => /overpass/i.test(f.family)); return { loaded: o.some((f) => f.status === 'loaded'), check: document.fonts.check('900 20px Overpass'), used: getComputedStyle(document.querySelector('#ui button') || document.body).fontFamily }; });
    line(font.loaded && font.check && /overpass/i.test(font.used), 'Overpass is loaded and in use', font.used);
    await page.touchscreen.tap(195, 60); await sleep(300); await shot('1-title'); // a real touch, as every player gives: sound and buzzing wait for one

    await page.evaluate(() => { window.__np.goto(0); });
    const on = await until((s) => s.state === 'playing', 5000); line(!!on, 'night 1 starts', on ? `${on.total} homes` : '');
    await page.evaluate(() => { window.__np.bot(true); });
    const a = await stats(); for (let i = 0; i < 6; i++) await page.evaluate(() => { window.__np.skip(200); }); const b = await stats();
    line(b.percent > a.percent + 0.02, 'autopilot plows', `${(a.percent * 100).toFixed(1)}% to ${(b.percent * 100).toFixed(1)}%, ${b.awake} homes awake`);
    const c = await until((s) => s.frames > b.frames + 10, 5000); line(!!c, 'keeps drawing while it plays'); await shot('2-night');

    await page.evaluate(() => { window.__np.dawn(); });
    const d = await until((s) => s.state !== 'playing', 4000); line(!!d, 'dawn begins', d?.state);
    const r = await until((s) => s.state === 'result', 25000); line(!!r && r.screen !== '', 'result screen follows', r ? `screen "${r.screen}"` : JSON.stringify(await stats()));
    await sleep(2000); await shot('3-result');
    line((await stats()).state === 'result', 'still fine a moment later');
    if (r && html.includes('savePicture')) { // only once the Save button knows the app
      const hit = await page.evaluate(() => { const b = [...document.querySelectorAll('#ui button')].find((x) => /^\s*save/i.test(x.textContent)); b?.click(); return !!b; });
      let m = null; for (let i = 0; hit && !m && i < 40; i++) { await sleep(150); m = await page.evaluate(() => { for (const t of window.__posted) try { const o = JSON.parse(t); if (o.type === 'savePicture') return { name: o.name, head: String(o.dataUrl).slice(0, 22), size: String(o.dataUrl).length }; } catch { /* counted below */ } return null; }); }
      line(!!m && m.head === 'data:image/png;base64,' && m.size > 20000, 'Save hands the postcard to the app', m ? `${m.name}, ${(m.size / 1024).toFixed(0)} KB` : hit ? 'no message came' : 'no Save button');
    } else if (r) console.log('  note  Save does not use the app bridge yet, not tested');
  } catch (e) { line(false, 'ran to the end', String(e.message || e).split('\n')[0]); }
  const seen = await page.evaluate(() => ({ posted: window.__posted, caught: window.__caught })).catch(() => ({ posted: [], caught: ['page is gone'] }));
  line(!noise.length, 'no console errors, warnings or thrown errors', noise.length ? `${noise.length}` : ''); for (const n of [...new Set(noise)].slice(0, 6)) console.log(`          ${n.slice(0, 400)}`);
  line(!seen.caught.length, 'nothing caught inside the page'); for (const n of [...new Set(seen.caught)].slice(0, 6)) console.log(`          ${n.slice(0, 400)}`);
  line(!asked.length, 'no network requests', asked.length ? `${asked.length}` : ''); for (const u of [...new Set(asked)].slice(0, 6)) console.log(`          ${u.slice(0, 200)}`);
  line(seen.posted.every((m) => { try { return typeof m === 'string' && !!JSON.parse(m).type; } catch { return false; } }), 'messages to the app are well formed', `${seen.posted.length} sent${seen.posted.length ? `: ${seen.posted.map((m) => String(m).slice(0, 60)).join(' | ')}` : ''}`);
  await page.close().catch(() => {}); console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  for (const kind of ['text', 'file']) if (!process.env.NP_ONLY || process.env.NP_ONLY === kind) await play(kind);
} catch (e) { line(false, 'browser', e.message); }
finally { clearTimeout(watchdog); await close(); }
console.log(`\n${failed ? `${failed} failed` : 'All passed'} in ${((Date.now() - began) / 1000).toFixed(0)} s\n`);
process.exit(failed ? 1 : 0);
