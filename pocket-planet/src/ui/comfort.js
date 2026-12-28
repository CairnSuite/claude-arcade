// How gently the game behaves. Kept apart from the planets, so starting over never touches it.
//   Saved as pocketplanet.v1.comfort: {"calm": true | false, "buzz": true | false}; no "calm" means follow the system.
//   Live for everybody: <html data-calm="on|off" data-buzz="on|off">, and the bus says 'comfort' {calm, buzz} on a change.
import { bus } from '../bus.js';
import { shell } from '../shell.js';
const KEY = 'pocketplanet.v1.comfort', system = matchMedia('(prefers-reduced-motion: reduce)'), page = document.documentElement;
let own = {}; try { const m = JSON.parse(shell.store.get(KEY)); if (m && typeof m === 'object') for (const k of ['calm', 'buzz']) if (typeof m[k] === 'boolean') own[k] = m[k]; } catch { /* nothing kept yet */ }
export const comfort = {
  get calm() { return own.calm ?? system.matches; },
  get buzz() { return own.buzz ?? true; },
  /** iPhones have no motor a page can reach, so there is nothing to switch there */
  canBuzz: typeof navigator.vibrate === 'function',
  set(o) { Object.assign(own, o); shell.store.set(KEY, JSON.stringify(own)); show(); },
};
function show() { page.dataset.calm = comfort.calm ? 'on' : 'off'; page.dataset.buzz = comfort.buzz ? 'on' : 'off'; bus.emit('comfort', { calm: comfort.calm, buzz: comfort.buzz }); }
system.addEventListener?.('change', show); show();
const motor = shell.buzz; shell.buzz = (kind) => { if (comfort.buzz) motor(kind); };
