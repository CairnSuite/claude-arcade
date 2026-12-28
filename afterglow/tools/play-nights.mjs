// The bot plays nights from start to photo, faster than real time.  node tools/play-nights.mjs [phone|desktop|...] [0,1,2] [shots]
import { game, OUT, sleep } from './play-lib.mjs';
const size = process.argv[2] || 'desktop', nights = (process.argv[3] || '0,1,2,3,4,5').split(',').map(Number), shots = process.argv[4] !== 'none', path = process.env.PAGE || '';
const p = await game(size, { path }); let fail = 0; const say = (n, ok, x = '') => { if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + n + ' ' + x); };
try {
  await p.eval('__ag.autopilot(true)');
  for (const n of nights) {
    await p.play(n); let s, first = true, wall = Date.now();
    while (true) {
      s = await p.eval(`(__ag.step(6, g => g.state !== 'play'), __ag.state())`); if (s.state !== 'play' || s.time > 900) break;
      if (shots && ((first && s.loops >= 2) || (!first && s.glow > 0.55 && first !== 0))) { await sleep(700); await p.shot(`${OUT}/n${n}-${size}-${first ? 'early' : 'mid'}.png`); first = first ? false : 0; }
    }
    say(`night ${n + 1} reaches the heart`, s.heartWoken, `${s.time}s loops ${s.loops} first ${s.first?.toFixed(1)} bouquet ${s.bouquet} sleepers ${s.sleepers} stamps ${s.stamps.map(Number).join('')}`);
    if (shots) for (const [at, name] of [[3.4, 'heart'], [5.6, 'wave'], [9.4, 'top']]) { await p.eval(`__ag.step(20, g => g.fin && g.fin.t >= ${at})`); await p.shot(`${OUT}/n${n}-${size}-${name}.png`); }
    await p.eval('__ag.step(20)');
    await p.until(`__ag.state().state === 'photo'`, 40000); await p.until(`document.querySelector('.s-photo')?.classList.contains('done')`, 40000).catch(e => say('photo screen', false, e.message.slice(0, 200))); if (shots) await p.shot(`${OUT}/n${n}-${size}-photo.png`); console.log('     wall ' + ((Date.now() - wall) / 1000).toFixed(0) + 's');
  }
} catch (e) { say('run', false, e.message.slice(0, 500)); }
const bad = await p.bad(); say('no console errors', !bad.length, bad.slice(0, 5).join(' | ').slice(0, 900)); await p.close(); process.exitCode = fail ? 1 : 0;
