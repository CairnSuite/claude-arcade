// Tiny Chrome driver over CDP. No dependencies. Launches its own headless Chrome with a throwaway profile.
//   import {open} from './browser.mjs'
//   const p = await open('http://localhost:4130/', {size:'phone'|'desktop'|[w,h,dpr]})
//   await p.eval('expr'); await p.shot('/path.png'); p.errors; await p.touch('touchStart',[{x,y}]); await p.key('KeyW',true); await p.close()
import { spawn } from 'node:child_process';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SIZES = { phone: [390, 844, 3], small: [360, 640, 2], landscape: [844, 390, 3], tablet: [820, 1180, 2], desktop: [1440, 900, 1], retina: [1440, 900, 2] };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// At most 2 Chromes across every script using this file. A slot records its owner, so a crashed script's Chrome is reaped by the next one.
const SLOTS = join(tmpdir(), 'ag-slots'); const mine = new Set();
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function takeSlot() {
  mkdirSync(SLOTS, { recursive: true });
  for (;;) {
    for (let i = 0; i < 2; i++) {
      const f = join(SLOTS, String(i));
      try { writeFileSync(f, JSON.stringify({ node: process.pid }), { flag: 'wx' }); return f; } catch {}
      let o; try { o = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
      if (alive(o.node)) continue;
      if (o.chrome && alive(o.chrome) && spawnSync('ps', ['-o', 'command=', '-p', o.chrome]).stdout.toString().includes('ag-chrome-')) process.kill(o.chrome);
      rmSync(f, { force: true });
    }
    await sleep(400);
  }
}
// helpers can outlive the main process: end whatever still carries this exact profile path
const sweep = dir => { if (/ag-chrome-\w{6}$/.test(dir)) spawnSync('pkill', ['-9', '-f', '--', `--user-data-dir=${dir}`]); };
const cleanup = () => { for (const m of mine) { try { m.proc.kill(); } catch {} sweep(m.dir); try { rmSync(m.slot, { force: true }); } catch {} try { rmSync(m.dir, { recursive: true, force: true }); } catch {} } mine.clear(); };
process.on('exit', cleanup); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));
export async function open(url, { size = 'desktop', args = [] } = {}) {
  const [w, h, dpr] = Array.isArray(size) ? size : SIZES[size];
  const touch = !['desktop', 'retina'].includes(size);
  const slot = await takeSlot();
  const dir = mkdtempSync(join(tmpdir(), 'ag-chrome-'));
  const proc = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check',
    '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', `--window-size=${w},${h}`, ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const me = { proc, slot, dir }; mine.add(me); writeFileSync(slot, JSON.stringify({ node: process.pid, chrome: proc.pid }));
  const ws0 = await new Promise((res, rej) => { let b = ''; proc.stderr.on('data', d => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) res(m[0]); }); setTimeout(() => rej(new Error('chrome start timeout ' + b)), 20000).unref(); });
  const port = new URL(ws0).port;
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map(); const errors = [], logs = []; let onLoad;
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); return; }
    if (m.method === 'Page.loadEventFired') onLoad?.();
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled') { const t = m.params.args.map(a => a.value ?? a.description).join(' '); logs.push(t); if (['error', 'warning', 'assert'].includes(m.params.type)) errors.push(m.params.type + ': ' + t); }
    if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) errors.push(m.params.entry.level + ': ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const loaded = new Promise(r => { onLoad = r; setTimeout(r, 8000).unref(); });
  await send('Page.navigate', { url }); await loaded;
  const p = {
    send, errors, logs, w, h, sleep,
    eval: async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; },
    shot: async (path, { scale } = {}) => { const s = scale ?? Math.min(1, 1100 / (Math.max(w, h) * dpr)); const r = await send('Page.captureScreenshot', { format: path.endsWith('.jpg') ? 'jpeg' : 'png', ...(path.endsWith('.jpg') ? { quality: 82 } : {}), clip: { x: 0, y: 0, width: w, height: h, scale: s } }); writeFileSync(path, Buffer.from(r.data, 'base64')); return path; },
    touch: (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints }),
    tap: async (x, y) => { if (touch) { await p.touch('touchStart', [{ x, y }]); await sleep(40); await p.touch('touchEnd', []); } else { await p.mouse('mousePressed', x, y); await sleep(40); await p.mouse('mouseReleased', x, y); } },
    mouse: (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }),
    key: (code, down = true) => { const map = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Space: 32, Escape: 27, Enter: 13 }; const vk = map[code] || code.charCodeAt(code.length - 1); const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code; return send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key, windowsVirtualKeyCode: vk }); },
    fps: async (sec = 3) => p.eval(`new Promise(r=>{let t0=performance.now(),l=t0,a=[];(function f(){const n=performance.now();a.push(n-l);l=n;n-t0<${sec * 1000}?requestAnimationFrame(f):(a.sort((x,y)=>x-y),r({fps:+(1000*a.length/(n-t0)).toFixed(1),p50:+a[a.length>>1].toFixed(1),p95:+a[a.length*.95|0].toFixed(1),p99:+a[a.length*.99|0].toFixed(1),max:+a.at(-1).toFixed(1)}))})()})`),
    close: async () => { try { await Promise.race([send('Browser.close'), sleep(1200)]); } catch {} try { ws.close(); } catch {} const gone = new Promise(r => { proc.once('exit', r); setTimeout(r, 1500).unref(); }); proc.kill(); await gone; sweep(dir); if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGKILL'); proc.stderr.destroy(); proc.unref(); mine.delete(me); rmSync(slot, { force: true }); try { rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
  return p;
}
