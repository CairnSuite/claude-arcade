// Headless Chrome driver over CDP, no dependencies.
// import { launch } from './shot.mjs'; const b = await launch({w,h,dpr,touch}); await b.goto(url); await b.eval(js); await b.shot(file);
// await b.drag([[x,y],[x,y]],{ms,hold}) ; b.errors is every console error / exception ; await b.close()
import { spawn } from 'node:child_process'; import { mkdtempSync, writeFileSync, rmSync, mkdirSync, statSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// never more than two test browsers at a time on this computer: each one holds a slot, and a slot left behind goes stale after four minutes
async function slot() {
  const root = path.join(os.tmpdir(), 'soft-green-slots'); mkdirSync(root, { recursive: true });
  for (;;) { for (const k of [0, 1]) { const d = path.join(root, String(k)); try { if (Date.now() - statSync(d).mtimeMs > 240000) rmSync(d, { recursive: true, force: true }); } catch {} try { mkdirSync(d); return () => rmSync(d, { recursive: true, force: true }); } catch {} } await sleep(500); }
}
export async function launch({ w = 390, h = 844, dpr = 2, touch = true } = {}) {
  const free = await slot(), dir = mkdtempSync(path.join(os.tmpdir(), 'sg-'));
  const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--mute-audio', `--window-size=${w},${h}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  // never leave a browser behind: it dies with this script, on failure, on ctrl+c, and after a hard limit
  let gone = false; const kill = () => { if (gone) return; gone = true; try { free(); } catch {} try { process.kill(-proc.pid, 'SIGKILL'); } catch { try { proc.kill('SIGKILL'); } catch {} } try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch {} };
  process.once('exit', kill); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, () => { kill(); process.exit(1); });
  process.once('uncaughtException', (e) => { console.error(e); kill(); process.exit(1); });
  setTimeout(() => { console.error('shot.mjs: time limit reached, closing'); kill(); process.exit(1); }, +process.env.SHOT_LIMIT || 180000).unref();
  const ws = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('chrome did not start')), 60000); });
  const port = new URL(ws).port, tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const sock = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (sock.onopen = r));
  let id = 0; const wait = new Map(), errors = [], logs = [];
  sock.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id) { const p = wait.get(d.id); wait.delete(d.id); d.error ? p[1](new Error(d.error.message)) : p[0](d.result); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    else if (d.method === 'Runtime.consoleAPICalled') { const t = d.params.args.map((a) => a.value ?? a.description).join(' '); (d.params.type === 'error' || d.params.type === 'warning' ? errors : logs).push(t); }
    else if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') errors.push(d.params.entry.text + ' ' + (d.params.entry.url || '')); };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); sock.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  const size = (w, h, dpr = 2, mobile = touch) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
  await size(w, h, dpr); if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const pt = (type, x, y) => touch ? send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] })
    : send('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type], x, y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1 });
  const b = { errors, logs, send, size, pt,
    async goto(url) { await send('Page.navigate', { url }); await sleep(900); },
    async eval(js) { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    async shot(file, opt = {}) { const r = await send('Page.captureScreenshot', { format: file.endsWith('jpg') ? 'jpeg' : 'png', ...(file.endsWith('jpg') ? { quality: 82 } : {}), ...opt }); writeFileSync(file, Buffer.from(r.data, 'base64')); },
    async tap(x, y, ms = 40) { await pt('down', x, y); await sleep(ms); await pt('up', x, y); },
    async drag(pts, { ms = 250, hold = 0, end = 0 } = {}) { await pt('down', ...pts[0]); await sleep(hold); const n = Math.max(2, ms / 16 | 0); for (let i = 1; i <= n; i++) { const f = i / n * (pts.length - 1), k = Math.min(f | 0, pts.length - 2), t = f - k; await pt('move', pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t); await sleep(16); } await sleep(end); await pt('up', ...pts.at(-1)); },
    key: (key, type = 'keyDown') => send('Input.dispatchKeyEvent', { type, key, code: key.length === 1 ? 'Key' + key.toUpperCase() : key }),
    async close() { try { await Promise.race([send('Browser.close'), sleep(1500)]); } catch {} try { sock.close(); } catch {} await sleep(250); kill(); } };
  return b;
}
