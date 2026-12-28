// Builds every night of a year exactly as the game does and lists what is wrong with any of them. Plain Node, no browser.
//   node tools/check-days.mjs [first month, 2026-12] [months, 12] [every nth day, 1]
import { registerHooks } from 'node:module';
const root = new URL('../', import.meta.url), three = new URL('vendor/three.module.js', root).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: three, shortCircuit: true } : next(s, c)) });
// the painted ground needs a canvas; nothing here looks at it, so any call on it answers with another blank
const blank = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : blank), apply: () => blank, construct: () => blank, set: () => true });
globalThis.document = { createElement: () => blank }; globalThis.matchMedia = () => ({ matches: true }); globalThis.screen = { width: 390, height: 844 }; globalThis.DOMMatrix = class { scale() { return this; } };
const THREE = await import(three), { buildLevel, checkLevel } = await import(new URL('src/level.js', root)), { makeDaily } = await import(new URL('src/levels.js', root)), { MONTHS } = await import(new URL('src/season.js', root));
const [from = '2026-12', months = 12, every = 1] = process.argv.slice(2), R = { makeMaterial: () => new THREE.MeshBasicMaterial() }, [y, m] = from.split('-').map(Number), end = Date.UTC(y, m - 1 + Number(months), 1);
const count = {}, why = {}, bad = []; let n = 0, again = 0, most = 0; const began = Date.now();
for (let t = Date.UTC(y, m - 1, 1); t < end; t += 864e5 * every) {
  const date = new Date(t).toISOString().slice(0, 10), wrong = []; let L = null, tries = 0;
  try {
    let def = makeDaily(date); if (JSON.stringify(def) !== JSON.stringify(makeDaily(date))) wrong.push('two builds of the same date differ');
    for (;;) { const next = def.reroll; def.reroll = null; L = buildLevel(def, R); const w = checkLevel(L); for (const q of w) { const k = `${def.layout}: ${q.replace(/\d+/g, 'n')}`; why[k] = (why[k] || 0) + 1; } if (!w.length || !next) { wrong.push(...w); break; } L.dispose(); def = next(); tries++; } // the same loop buildLevel runs, with the reasons kept
    const D = L.def;
    if (D.id !== 'daily' || D.date !== date || D.month !== Number(date.slice(5, 7)) - 1) wrong.push('id, date or month is off');
    if (!(D.gold?.time > 20 && D.gold.time < D.nightLength && D.gold.hill > D.hill.target && D.gold.clean >= 0)) wrong.push('gold goals are off');
    if (L.sections.length < 5) wrong.push(`only ${L.sections.length} homes`); if (L.items.length !== 3) wrong.push('lost things missing');
    if (L.train) for (const c of L.colliders) if (c.kind !== 'gate' && Math.abs(c.z - L.train.z) < 1.4 + (c.r || Math.min(c.hw, c.hd))) wrong.push(`${c.kind} on the railway`);
    const key = MONTHS[D.month].name; (count[key] ||= {})[D.layout] = (count[key][D.layout] || 0) + 1; L.dispose();
  } catch (e) { wrong.push(`threw ${e.stack?.split('\n').slice(0, 3).join(' ')}`); }
  n++; again += tries; most = Math.max(most, tries); if (tries > 3) console.log(`  slow  ${date}  ${L?.def.layout}, ${tries} rerolls`);
  if (wrong.length) { bad.push(date); console.log(`  FAIL  ${date}  ${L?.def.layout || ''}  ${wrong.join('; ')}`); }
}
for (const [k, v] of Object.entries(count)) console.log(`  ${k.padEnd(18)}${Object.entries(v).sort((a, b) => b[1] - a[1]).map(([l, c]) => `${l} ${c}`).join(', ')}`);
if (again) console.log(`  why nights were rerolled: ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} (${v})`).join(', ')}`);
console.log(`${n} nights, ${bad.length} wrong, ${again} rerolls in all, ${most} at most for one night, ${Math.round((Date.now() - began) / 1000)} s`);
process.exit(bad.length ? 1 : 0);
