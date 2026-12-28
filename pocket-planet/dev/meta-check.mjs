// node dev/meta-check.mjs : 540 days of three kinds of player, plus rough handling. No browser.
import { createMeta, repair, dayOf, seasonOn, dice, COATS } from '../src/meta/meta.js';
import { LETTERS, SEASONS, STORIES, ERRANDS } from '../src/meta/letters.js';
import { SKIES } from '../src/config.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('  FAIL', m); } };
const NAMES = ['Pippin', 'Wobkin the Round', 'Figpoon of the Left Pocket', 'Mo Dumpling', 'Snowick', 'Bimble Major', 'Tuplet', 'Ömer', '小さな星'];
const EV = { poke: {}, chat: { type: 'fish' }, land: null, lap: { n: 3 }, smoosh: { tier: 3, chain: 2 }, hoop: { streak: 1 }, moon: {} };

function live(name, playsOn, perDay = () => 1, seed = 5) {
  const r = dice(seed), t0 = new Date(2027, 0, 4, 19).getTime(); let t = t0, disk = null, planets = 0, letters = [], coatDay = {}, visits = {}, gifts = 0, sky = 0, allStories = 0, notes = 0, allMet = 0;
  for (let d = 0; d < 540; d++) {
    t = new Date(2027, 0, 4 + d, 7 + r() * 15).getTime(); if (!playsOn(d, r)) continue;
    const m = createMeta({ load: () => disk && JSON.parse(disk), save: (s) => { disk = JSON.stringify(s); }, now: () => t }); // a fresh start every day, as in life
    if (m.post()) { const p = m.openPost(); letters.push({ id: p.id, d, from: p.from, kind: p.kind }); ok(!/[{}]/.test(p.text.replace(/\{\w+\}/g, '')), 'braces ' + p.id); if (p.kind === 'note') notes++; }
    for (let n = perDay(r); n > 0; n--) {
      const G = SKIES[sky].guests, here = G.filter((g, i) => r() < (visits[g] ? .8 : planets < 1 ? .85 : .45)); if (!planets && !here.length) here.push('sheep');
      for (const g of here) { visits[g] = (visits[g] || 0) + 1; m.progress('resident', { type: g }); const c = m.coatFor(g, visits[g], r); if (m.seeCoat(g, c)) coatDay[g + c] = d; }
      for (let i = 0; i < 26; i++) { for (const e in EV) m.progress(e, EV[e] || { kind: ['clay', 'ice', 'ember', 'seed'][i % 4], onWater: i % 3 === 0 }); m.progress('sprout', { sprite: i % 2 ? 'tree_round' : 'flower_a' }); m.progress('compound', { kind: ['cloud', 'geode', 'meadow', 'reef', 'maple', 'snow'][i % 6] }); }
      if (m.claimErrand()) gifts++;
      const s = { name: NAMES[Math.floor(r() * NAMES.length)], sky, tint: planets % 6, residents: here, wonder: r() * 9000, seed: planets, goals: [{ id: 'hoops', label: 'Thread 5 hoops', done: true }, { id: 'g', label: 'Welcome 6 friends', done: r() < .6 }] };
      const p = m.patchFor(s); m.addPatch(p); ok(!m.addPatch(p).fresh, 'sewn twice'); planets++; sky = planets % 6;
      if (!allMet && m.stats().met === 30) allMet = d + 1;
    }
    if (!allStories && m.stats().storyLetters === 120) allStories = d + 1;
  }
  const m = createMeta({ load: () => JSON.parse(disk), save: () => {}, now: () => t }), st = m.stats(), last = {}; let rep = 0, min = 1e9, twice = 0, order = {};
  letters.forEach((l, i) => { if (l.id in last) { rep++; min = Math.min(min, l.d - last[l.id]); } last[l.id] = l.d; if (i && letters[i - 1].from === l.from) twice++; if (l.kind === 'story') { const [f, n] = l.id.split('.'); if (!(l.id in order)) ok(+n === 1 || (f + '.' + (n - 1)) in order, 'story out of order ' + l.id); order[l.id] = 1; } });
  const at = (day) => Object.values(coatDay).filter((d) => d < day).length, kinds = {}; letters.forEach((l) => { kinds[l.kind] = (kinds[l.kind] || 0) + 1; });
  const all = Object.keys(LETTERS).filter((id) => LETTERS[id].kind !== 'note').every((id) => id in last), firstAll = all ? Math.max(...Object.keys(LETTERS).filter((id) => LETTERS[id].kind !== 'note').map((id) => letters.find((l) => l.id === id).d)) + 1 : 0;
  console.log(`\n${name}\n  letters ${letters.length} ${JSON.stringify(kinds)}, repeats ${rep}${rep ? `, closest ${min} days apart` : ''}, same friend twice running ${twice}`);
  console.log(`  all 30 met day ${allMet || 'not yet'}; all 120 story letters by day ${allStories || `not yet (${st.storyLetters})`}; every letter by day ${firstAll || `not yet (${st.lettersRead} of ${st.lettersTotal})`}`);
  console.log(`  coats by day 30/90/180/365/540: ${[30, 90, 180, 365, 540].map(at).join(' / ')} of 150; planets ${planets}, errand rocks ${gifts}, save ${(disk.length / 1024).toFixed(1)} KB`);
  return { min, rep, disk, notes };
}
const daily = live('Daily, one or two planets', () => true, (r) => (r() < .3 ? 2 : 1)); ok(daily.min >= 120, 'daily repeat too soon: ' + daily.min); ok(daily.disk.length < 60 * 1024, 'save too big');
live('Twice a week', (d) => d % 7 === 1 || d % 7 === 5, () => 2, 9);
const gone = live('Daily, but away for two months', (d) => d < 70 || d > 131, () => 1, 12); ok(gone.min >= 120, 'away repeat too soon');

console.log('\nRough handling');
{ // odd clocks
  let t = new Date(2027, 4, 1, 9).getTime(), disk = null; const mk = (o = {}) => createMeta({ load: () => disk && JSON.parse(disk), save: (s) => { disk = JSON.stringify(s); }, now: () => t, met: () => ['sheep', 'fish', 'crab', 'firefly'], ...o }); let m = mk();
  const a = m.openPost(); ok(a && a.opened, 'first letter'); ok(m.post().id === a.id, 'same day, same letter'); t += 864e5; const b = m.post(); ok(!b.opened && b.id !== a.id, 'next day'); t += 90 * 864e5; ok(m.post().id === b.id, 'unopened letter waits'); m.openPost();
  t -= 3 * 864e5; ok(m.post().opened, 'backwards: no crash, no new letter'); t += 864e5; ok(!m.post().opened, 'a day later the post comes again');
  t = new Date(2099, 0, 1).getTime(); m.openPost(); t += 864e5; m.openPost(); t = new Date(2027, 8, 1, 9).getTime(); m.post(); t += 864e5; ok(!m.post().opened, 'clock put right after 2099'); m.openPost();
  const tz = process.env.TZ; for (const z of ['Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Kathmandu', 'America/St_Johns', 'Australia/Lord_Howe']) { process.env.TZ = z; const d0 = m.today(); ok(Math.abs(d0 - Math.floor(t / 864e5)) <= 1, 'zone ' + z); m.post(); } process.env.TZ = tz || 'America/Chicago';
  let prev = 0; for (let i = 0; i < 24 * 800; i += 6) { const d = dayOf(new Date(2027, 0, 1).getTime() + i * 36e5); ok(!prev || d === prev || d === prev + 1, 'day jumped'); prev = d; }
  for (const n of [NaN, undefined, -5, 1e300, 'x', 0]) { t = n; ok(Number.isFinite(m.today()), 'clock ' + n); m.post(); m.openPost(); } ok(createMeta({ now: () => { throw 1; }, load: () => { throw 1; }, save: () => { throw 1; } }).post() === null, 'nothing works, still alive');
  t = new Date(2027, 9, 10, 23, 50).getTime(); disk = null; m = mk(); m.openPost(); const E = m.post().errand; const feed = (x) => { for (const e in EV) x.progress(e, EV[e] || { kind: 'clay', onWater: 1 }); };
}
{ // a finished errand survives midnight
  let t = new Date(2027, 9, 10, 20).getTime(); const m = createMeta({ load: () => null, save: () => {}, now: () => t, met: () => ['ufo'] }); m.openPost(); let n = 0; for (let i = 0; i < 5; i++) n += m.progress('poke', {}); ok(n === 1, 'errand finishes once'); t += 864e5; ok(!m.post().opened, 'new post'); ok(m.claimErrand() === 'clay', 'yesterday’s rock kept'); ok(m.claimErrand() === null, 'only once');
}
{ // damage
  const good = JSON.parse(daily.disk), r = dice(3), junk = [null, 5, 'x', [], {}, NaN, -1, true, { a: 1 }, 1e99, '__proto__']; let n = 0;
  for (let i = 0; i < 4000; i++) { const s = JSON.parse(daily.disk.length > 9000 && i > 200 ? JSON.stringify({ ...good, q: good.q.slice(0, 6) }) : daily.disk), ks = Object.keys(s), k = ks[Math.floor(r() * ks.length)], j = junk[Math.floor(r() * junk.length)]; if (r() < .5 || !s[k] || typeof s[k] !== 'object') s[k] = j; else { const q = Object.keys(s[k]); s[k][q[Math.floor(r() * q.length)]] = j; } try { const m = createMeta({ load: () => s, save: () => {}, now: () => 18e11 }); m.post(); m.openPost(); m.quilt(); m.stats(); m.season(); m.claimErrand(); m.coats('sheep'); m.patchFor(null); JSON.stringify(m.state()); n++; } catch (e) { ok(false, `damage in ${k}: ${e.message}`); } }
  for (const x of junk) { const m = createMeta({ load: () => x, save: () => {}, now: () => 18e11 }); ok(m.post() === null || m.post(), 'junk'); } ok(repair(daily.disk).q.length === good.q.length, 'text accepted'); console.log(`  ${n} damaged saves opened`);
}
{ const big = createMeta({ load: () => ({ ...JSON.parse(daily.disk), q: Array.from({ length: 700 }, (_, i) => [i % 6, 'two_moons', i % 6, 'polarbear', '013', NAMES[i % 7], 20900 + i]) }), save: () => {}, now: () => 18e11 }); const kb = JSON.stringify(big.state()).length / 1024; console.log(`  700 patches and everything else: ${kb.toFixed(1)} KB`); ok(kb < 60, 'size'); }
{ const days = Array.from({ length: 365 }, (_, i) => seasonOn(dayOf(new Date(2027, 0, 1 + i, 12).getTime()))); console.log(`  ${SEASONS.length} seasons cover ${days.filter(Boolean).length} days; ${Object.keys(LETTERS).length} letters, ${Object.keys(ERRANDS).length} errands`); for (const s of SEASONS) ok(days.includes(s), 'season never comes ' + s.id); }
{ const words = (s) => s.split(/\s+/).length; for (const l of Object.values(LETTERS)) { ok(words(l.text) >= 15 && words(l.text) <= 35, `length ${l.id} ${words(l.text)}`); ok(ERRANDS[l.errand], 'errand ' + l.id); for (const [, t] of l.text.matchAll(/\{(\w+)\}/g)) ok(t === 'planet' || STORIES[t], `who is ${t} in ${l.id}`); ok(!/ rather than |, not |instead of|\u2014/.test(l.text), 'phrase ' + l.id); } }
console.log(bad ? `\n${bad} problems` : '\nAll good'); process.exit(bad ? 1 : 0);
