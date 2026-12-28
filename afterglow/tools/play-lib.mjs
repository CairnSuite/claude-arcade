import { mkdirSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { open, sleep } from './browser.mjs';
export { sleep };
export const OUT = process.env.OUT || join(tmpdir(), 'afterglow-shots');
mkdirSync(OUT, { recursive: true });
export const URL0 = process.env.URL0 || `http://localhost:${process.env.PORT || 4135}/`;
export async function game(size, { path = '' } = {}) {
  // tagged, so leftovers can be told apart
  let p; for (let i = 0; !p; i++) try { p = await open(URL0 + path, { size, args: ['--ag-owner=sim'] }); } catch (e) { if (i > 1) throw e; }
  p.until = async (expr, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.eval(expr).catch(() => false)) return true; await sleep(40); } throw new Error('timeout waiting for ' + expr + ' state ' + await p.eval('JSON.stringify(window.__ag&&__ag.state())').catch(() => '?') + ' ' + p.errors.join(' | ').slice(0, 600)); };
  await p.until('!!(window.__ag&&__ag.ready)'); p.state = () => p.eval('__ag.state()'); p.bad = async () => [...p.errors, ...(await p.eval('__ag.errors'))]; p.play = async (n, mode = 'night') => { await p.eval(`__ag.start(${n},'${mode}')`); await p.until(`__ag.state().state==='play'`); }; return p;
}
