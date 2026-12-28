// Rewrites the HEAD table in src/art/coats.js from the g.head(...) marks in the drawings: node dev/export-heads.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { Sculpt } from '../src/art/clay.js';
import { CRITTERS } from '../src/art/critters.js';
import { FRIENDS } from '../src/art/friends.js';
import { PROPS } from '../src/art/props.js';
Sculpt.prototype.part = function () { return this; };
const all = { ...CRITTERS, ...FRIENDS, lighthouse: PROPS.lighthouse }, r = (v) => +v.toFixed(2); delete all.pest;
const rows = Object.entries(all).map(([k, sp]) => `  ${k}: [${Array.from({ length: sp.n }, (_, f) => { const g = new Sculpt(1, 1, 1, 0, 0); sp.d(g, f); if (!g.hat) throw new Error('no head: ' + k + f); const h = g.hat; return `{ x: ${r(h.x)}, y: ${r(h.y)}, s: ${r(h.s)}, rot: ${r(h.rot) || 0} }`; }).join(', ')}],`);
const file = new URL('../src/art/coats.js', import.meta.url), src = readFileSync(file, 'utf8');
writeFileSync(file, src.replace(/(\/\/ HEAD start[^\n]*\n)[\s\S]*?(\/\/ HEAD end)/, (_, a, b) => `${a}export const HEAD = {\n${rows.join('\n')}\n};\n${b}`)); console.log(rows.length, 'friends');
