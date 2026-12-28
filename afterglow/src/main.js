import { Renderer } from './gfx/renderer.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Game } from './game/game.js';

const errors = []; addEventListener('error', e => errors.push(String(e.message))); addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack || e.reason)));
const canvas = document.getElementById('view'), root = document.getElementById('ui');
const renderer = new Renderer(canvas, { quality: 'auto' });
if (!renderer.ok) {
  const p = document.createElement('p'); p.textContent = 'Afterglow needs a browser with WebGL 2.'; p.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;margin:0;padding:2rem;text-align:center;color:#e9dcc8;font:500 20px/1.4 system-ui'; root.append(p);
} else {
  const game = new Game({ canvas, renderer, audio: new Audio(), makeUI: h => new UI(root, h) });
  game.errors = errors; window.__ag = game.hooks();
  // The word is drawn in light while the graphics load: r.progress is real. Then the title takes over.
  const boot = document.getElementById('boot'); let shown = 0, up = false;
  const draw = () => { const to = up ? 1 : Math.min(0.97, renderer.progress ?? 0.4); shown += (to - shown) * (up ? 0.3 : 0.08); boot?.style.setProperty('--o', (1 - shown).toFixed(4)); if (!up || shown < 0.995) requestAnimationFrame(draw); else if (boot) { boot.classList.add('gone'); setTimeout(() => boot.remove(), 700); } };
  requestAnimationFrame(draw);
  renderer.ready.then(ok => {
    if (ok === false) { boot?.remove(); const p = document.createElement('p'); p.textContent = 'Afterglow could not start its graphics. Close other apps, then open it again.'; p.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;margin:0;padding:2rem;text-align:center;color:#e9dcc8;font:500 20px/1.4 system-ui'; root.append(p); return; }
    up = true; game.toTitle();
    const loop = t => { requestAnimationFrame(loop); game.frame(t); }; requestAnimationFrame(loop); window.__ag.ready = true;
  });
}
