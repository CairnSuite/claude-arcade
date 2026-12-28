// Real-time frame rate while the bot drives a half-painted night. Only trust it on a quiet machine; it prints the load next to every number.
import { loadavg } from 'node:os';
import { game } from './play-lib.mjs';
for (const size of (process.argv[2] || 'phone,retina').split(',')) for (const n of [0, 3]) {
  const l0 = loadavg()[0].toFixed(1), p = await game(size); try { await p.eval('__ag.autopilot(true)'); await p.play(n); await p.eval(`__ag.step(40, g => g.W.glow > .5 || g.state !== 'play')`); await p.sleep(1500); const f = await p.fps(5), s = await p.eval('({...__ag.game.r.stats, state: __ag.state().state})'); console.log(`${size} night ${n + 1} load ${l0}->${loadavg()[0].toFixed(1)} fps ${f.fps} p50 ${f.p50} p95 ${f.p95} p99 ${f.p99} max ${f.max} cpu ${s.cpu.toFixed(1)}ms scale ${s.scale} flowers ${s.flowers} draws ${s.drawCalls} ${s.state}`); } catch (e) { console.log(size, e.message.slice(0, 200)); } await p.close();
}
