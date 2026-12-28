// node tools/play-input.mjs [all|touch|thumb|keys|other] [runs]
// Real events: a child scribbling on a phone from the very first title, circling thumb, mouse, keyboard, pause, resize.
import { game, OUT, sleep } from './play-lib.mjs';
let fail = 0; const say = (n, ok, x = '') => { if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + n + ' ' + x); }, path = process.env.PAGE || '';
const only = process.argv[2] || 'all', runs = Number(process.argv[3] || 4);
if (only === 'all' || only === 'touch') {
  const times = []; for (let r = 0; r < runs; r++) {
    const p = await game(r % 2 ? 'small' : 'phone', { path }); try {
      await p.until('__ag.game.ui.titleReady()', 9000); let x = p.w * (0.3 + Math.random() * 0.4), y = p.h * (0.45 + Math.random() * 0.3); await p.touch('touchStart', [{ x, y }]); const t0 = Date.now(); await p.until(`__ag.state().state==='play'`, 6000); const into = (Date.now() - t0) / 1000;
      let a = Math.random() * 6.28, spin = 0, next = 0, down = true, st, was = Date.now(); const p0 = Date.now(); while (Date.now() - p0 < 40000) {
        const t = (Date.now() - p0) / 1000; if (t > next) { next = t + 0.25 + Math.random() * 1.1; spin = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 14; if (!spin) a += (Math.random() - 0.5) * 5; if (Math.random() < 0.12 && down) { await p.touch('touchEnd', []); down = false; await sleep(200 + Math.random() * 300); } }
        if (!down) { x = p.w * (0.2 + Math.random() * 0.6); y = p.h * (0.35 + Math.random() * 0.5); await p.touch('touchStart', [{ x, y }]); down = true; }
        const el = Math.min(0.12, (Date.now() - was) / 1000); was = Date.now(); a += spin * el; x += Math.cos(a) * 424 * el; y += Math.sin(a) * 424 * el; // same thumb speed however busy the machine is
         if (x < 12 || x > p.w - 12 || y < 90 || y > p.h - 12) { x = Math.min(p.w - 12, Math.max(12, x)); y = Math.min(p.h - 12, Math.max(90, y)); a = Math.atan2(p.h * 0.6 - y, p.w / 2 - x) + (Math.random() - 0.5); }
        await p.touch('touchMove', [{ x, y }]); await sleep(28); st = await p.state(); if (st.loops > 0) break;
      }
      times.push(st.first > 0 ? st.first : 99); console.log(`     scribble ${r + 1}: press to driving ${into.toFixed(2)}s, first bloom ${st.first?.toFixed(1)}s of play`); if (r === 0) { await sleep(450); await p.shot(OUT + '/touch-first.png'); }
      const bad = await p.bad(); if (bad.length) say('scribble errors', false, bad[0].slice(0, 300));
    } catch (e) { say('scribble', false, e.message.slice(0, 300)); } await p.close();
  } times.sort((a, b) => a - b); say('scribbling child blooms', times[times.length >> 1] <= 10, 'times ' + times.map(t => t.toFixed(1)).join(' '));
}
if (['all', 'other', 'thumb'].includes(only)) {
  const p = await game('phone', { path }); try { // steady thumb circle must make the car circle and bloom
    await p.play(0); await p.eval('__ag.setInput(null)'); let l0 = 0; const cx = p.w / 2, cy = p.h * 0.72; await p.touch('touchStart', [{ x: cx, y: cy }]); const t0 = Date.now(); let st; while (Date.now() - t0 < 7000) { const a = (Date.now() - t0) / 1000 * 2.3; await p.touch('touchMove', [{ x: cx + Math.cos(a) * 58, y: cy + Math.sin(a) * 58 }]); await sleep(16); } st = await p.state(); say('circling thumb circles the car', st.loops >= 2, `loops ${st.loops} drift ${st.drift}`); await p.shot(OUT + '/touch-circle.png'); await p.touch('touchEnd', []); await sleep(900); const s2 = await p.state(); say('letting go coasts', s2.speed < st.speed, s2.speed + ''); } catch (e) { say('thumb', false, e.message.slice(0, 300)); }
  const bad = await p.bad(); say('phone clean', !bad.length, bad.slice(0, 3).join(' | ').slice(0, 500)); await p.close();
}
if (['all', 'other', 'keys'].includes(only)) {
  const d = await game('desktop', { path }); try {
    await d.play(0); await d.mouse('mousePressed', 1100, 450); await sleep(1300); let s = await d.state(); say('mouse drives toward the cursor', s.speed > 7 && Math.abs(s.h) < 0.7, `speed ${s.speed} heading ${s.h}`); await d.mouse('mouseReleased', 1100, 450);
    await d.key('KeyD', true); await sleep(5200); s = await d.state(); say('one held key makes donuts', s.loops >= 1 && s.speed > 6, `loops ${s.loops} speed ${s.speed}`); await d.key('KeyD', false); await d.key('ArrowUp', true); await sleep(900); s = await d.state(); say('gas', s.speed > 11, s.speed + ''); await d.key('ArrowUp', false); await d.key('ArrowDown', true); await sleep(1500); await d.key('ArrowDown', false);
    await d.key('Escape', true); await d.key('Escape', false); await sleep(350); s = await d.state(); const t1 = s.time; await d.shot(OUT + '/pause.png'); await sleep(300); s = await d.state(); say('escape pauses', s.state === 'paused' && s.time === t1); await d.key('KeyP', true); await d.key('KeyP', false); await sleep(300); s = await d.state(); say('P resumes', s.state === 'play' && s.time > t1);
    await d.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: false }); await sleep(500); await d.shot(OUT + '/landscape.png'); await d.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false }); await sleep(500); s = await d.state(); say('survives rotation', s.state === 'play');
    for (let i = 0; i < 8; i++) { await d.eval(`__ag.start(${i % 6})`); await d.until(`__ag.state().state==='play'`); await d.eval('__ag.step(1)'); } const q = await d.eval('({q:__ag.game.queue.length, items:__ag.game.S.items.length})'); say('eight quick restarts leave nothing behind', q.q === 0 && q.items < 900, JSON.stringify(q));
  } catch (e) { say('desktop', false, e.message.slice(0, 300)); } const bad = await d.bad(); say('desktop clean', !bad.length, bad.slice(0, 3).join(' | ').slice(0, 500)); await d.close();
} process.exitCode = fail ? 1 : 0;
