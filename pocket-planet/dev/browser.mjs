// Headless Chrome driver over CDP, no dependencies (Node 22+).
// import { launch } from './browser.mjs'; const p = await launch({w:390,h:844,dpr:2,mobile:true}); await p.goto('/'); ...
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// At most two test browsers at once across all scripts, so testing never swamps the machine.
async function takeSlot(max = 2) {
  for (let told = false; ; await sleep(400)) {
    for (let i = 0; i < max; i++) {
      const f = join(tmpdir(), `pp-browser-slot-${i}`);
      try { writeFileSync(f, String(process.pid), { flag: 'wx' }); return f; } catch {}
      try { process.kill(Number(readFileSync(f, 'utf8')) || -1, 0); } catch (e) { if (e.code === 'ESRCH') try { unlinkSync(f); } catch {} }
    }
    if (!told) { told = true; console.log('waiting for a free browser slot'); }
  }
}
export async function launch({ w = 390, h = 844, dpr = 2, mobile = false, base = 'http://localhost:4140' } = {}) {
  const slot = await takeSlot();
  const dir = mkdtempSync(join(tmpdir(), 'pp-chrome-'));
  const proc = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0',
    `--user-data-dir=${dir}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  // Never leave a browser behind, even when a script times out, throws or is interrupted.
  const killAll = () => { try { process.kill(-proc.pid, 'SIGKILL'); } catch {} try { proc.kill('SIGKILL'); } catch {} };
  const reap = () => { try { unlinkSync(slot); } catch {} killAll(); try { rmSync(dir, { recursive: true, force: true }); } catch {} };
  process.once('exit', reap);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, () => process.exit(1));
  const port = await new Promise((ok, no) => { let s = ''; proc.stderr.on('data', (d) => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)\//); if (m) ok(m[1]); }); setTimeout(() => no(new Error('chrome start timeout')), 20000); });
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map(); const logs = []; const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const p = wait.get(d.id); wait.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); return; }
    if (d.method === 'Runtime.consoleAPICalled') { const s = d.params.args.map((a) => a.value ?? a.description).join(' '); logs.push(`${d.params.type}: ${s}`); if (['error', 'warning'].includes(d.params.type)) errors.push(s); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Log.entryAdded' && ['error', 'warning'].includes(d.params.entry.level)) errors.push(`${d.params.entry.text} ${d.params.entry.url || ''}`);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const pt = (type, x, y) => mobile
    ? send('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type], touchPoints: type === 'up' ? [] : [{ x, y }] })
    : send('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type], x, y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1 });
  const page = {
    send, logs, errors, down: (x, y) => pt('down', x, y), move: (x, y) => pt('move', x, y), up: (x, y) => pt('up', x, y),
    goto: async (path) => { await send('Page.navigate', { url: base + path }); await sleep(900); },
    eval: async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    drag: async (x0, y0, x1, y1, ms = 350, hold = 60) => { await pt('down', x0, y0); const n = Math.max(2, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { await pt('move', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await sleep(14); } await sleep(hold); await pt('up', x1, y1); },
    tap: async (x, y) => { await pt('down', x, y); await sleep(40); await pt('up', x, y); },
    key: async (key, code = key, ms = 40) => { const vk = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32, Escape: 27, Enter: 13 }[key] ?? key.toUpperCase().charCodeAt(0); await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk }); await sleep(ms); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); },
    shot: async (file, clip) => { const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) }); writeFileSync(file, Buffer.from(r.data, 'base64')); return file; },
    fps: async (ms = 2000) => page.eval(`new Promise(r=>{let n=0,t0=performance.now(),last=t0,worst=0;(function f(t){n++;const d=t-last;if(n>2&&d>worst)worst=d;last=t;t-t0<${ms}?requestAnimationFrame(f):r({fps:+(n/((t-t0)/1000)).toFixed(1),worstMs:+worst.toFixed(1)})})(t0)})`),
    close: async () => { try { await Promise.race([send('Browser.close'), sleep(1500)]); } catch {} await sleep(200); killAll(); process.off('exit', reap); try { unlinkSync(slot); } catch {} await sleep(200); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
  };
  return page;
}
