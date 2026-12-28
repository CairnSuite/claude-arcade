// node tools/check-lots.mjs : checks that every lot is drivable. Exits 1 on any problem.
// Car turning radius is ~4.5, comfortable loops have radius 5 to 9.
import { LOTS } from '../src/art/lots.js';
import { PROPS, COATS } from '../src/art/props.js';
const TOYS = new Set(['cone', 'crate', 'ball', 'cart', 'trashcan', 'snowball']), SKY = new Set(['town', 'field', 'fair', 'sea', 'city', 'forest']);
const CLEAR = 5, HEART = 9, CAT = 4.2, LANE = 2.2, AHEAD = 14; let bad = 0; const say = (l, m) => { bad++; console.log(`  ${l.id}: ${m}`); };
const seg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
for (const l of LOTS) {
  const [hx, hz] = l.half, name = p => `${p.type}(${p.x},${p.z})`; const solids = [], sl = l.props.filter(p => p.sleeper), toys = l.props.filter(p => TOYS.has(p.type) && !p.sleeper);
  for (const p of l.props) { if (!PROPS[p.type]) say(l, 'unknown type ' + p.type); if (TOYS.has(p.type)) continue; if (p.type === 'lanterns') { for (const s of [-3.4, 3.4]) solids.push({ x: p.x + Math.cos(p.h) * s, z: p.z + Math.sin(p.h) * s, r: 0.35, src: p, type: 'lantern post' }); } else if (p.r > 0) solids.push({ x: p.x, z: p.z, r: p.r, src: p, type: p.type }); }
  const H = l.heart; solids.push({ x: H.x, z: H.z, r: H.r, src: H, type: H.type });
  const wall = (x, z) => Math.min(hx - Math.abs(x), hz - Math.abs(z));
  const room = (x, z, self) => { let m = 1e9, w = null; for (const s of solids) if (s.src !== self) { const d = Math.hypot(s.x - x, s.z - z) - s.r; if (d < m) { m = d; w = s; } } return [m, w]; };
  for (const p of sl) { const [m, w] = room(p.x, p.z, p); if (m < CLEAR) say(l, `${name(p)} only ${m.toFixed(1)} from ${name(w)}`); if (wall(p.x, p.z) < CLEAR) say(l, `${name(p)} only ${wall(p.x, p.z).toFixed(1)} from the edge`); }
  { const need = Math.max(HEART, H.r + 5), [m, w] = room(H.x, H.z, H); if (m < need) say(l, `heart ${m.toFixed(1)} from ${name(w)}, wants ${need}`); if (wall(H.x, H.z) < need) say(l, `heart ${wall(H.x, H.z).toFixed(1)} from the edge, wants ${need}`); }
  { const c = l.cat, [m, w] = room(c.x, c.z, null); if (m < CAT) say(l, `cat ${m.toFixed(1)} from ${name(w)}`); if (wall(c.x, c.z) < CAT) say(l, `cat ${wall(c.x, c.z).toFixed(1)} from the edge`); if (!COATS[c.coat]) say(l, 'coat ' + c.coat); if (Math.hypot(c.x - l.spawn.x, c.z - l.spawn.z) < 18) say(l, 'cat too close to spawn'); }
  { const s = l.spawn, bx = s.x + Math.cos(s.h) * AHEAD, bz = s.z + Math.sin(s.h) * AHEAD; for (const o of solids) { const d = seg(o.x, o.z, s.x, s.z, bx, bz) - o.r; if (d < LANE) say(l, `spawn lane blocked by ${name(o)} (${d.toFixed(1)})`); } if (wall(bx, bz) < 4) say(l, 'spawn lane runs into the edge'); for (const t of toys) if (Math.hypot(t.x - s.x, t.z - s.z) < 3) say(l, 'toy on spawn'); }
  // a car must never wedge: gaps between scenery are either shut (<1.2) or drivable (>2.6)
  for (let i = 0; i < solids.length; i++) { const a = solids[i], w = wall(a.x, a.z) - a.r; if (w > 1.2 && w < 2.4) say(l, `awkward gap ${w.toFixed(1)} between ${name(a)} and the edge`); for (let j = i + 1; j < solids.length; j++) { const b = solids[j], g = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r; if (g > 1.2 && g < 2.4) say(l, `awkward gap ${g.toFixed(1)} between ${name(a)} and ${name(b)}`); } }
  for (const t of toys) { if (wall(t.x, t.z) < 0.6) say(l, `toy ${name(t)} outside`); const [m, w] = room(t.x, t.z, null); if (m < 0.4) say(l, `toy ${name(t)} inside ${name(w)}`); }
  for (const p of l.puddles) if (wall(p.x, p.z) < p.r * 0.6) say(l, `puddle ${p.x},${p.z} off the lot`);
  if (hx < 30 || hx > 46 || hz < 30 || hz > 46) say(l, 'size'); if (sl.length < 5 || sl.length > 9) say(l, sl.length + ' sleepers'); if (toys.length < 6 || toys.length > 14) say(l, toys.length + ' toys'); if (!SKY.has(l.skyline)) say(l, 'skyline');
  for (const k of ['sky0', 'sky1', 'fog', 'ambient', 'asphalt']) if (l.pal[k]?.length !== 3) say(l, 'pal ' + k); if (l.pal.trail.length !== 4 || l.pal.flowers.length !== 4) say(l, 'pal colours');
  if (l.id === 'corner') { const near = Math.min(...sl.filter(p => p.type === 'lamp').map(p => Math.hypot(p.x - l.spawn.x, p.z - l.spawn.z))); if (near > 14) say(l, 'first lamp too far from spawn'); }
  let tris = 0, parts = 0; const count = d => { for (const p of d.parts) { tris += p.mesh.idx.length / 3; parts++; } }; for (const p of l.props) if (PROPS[p.type]) count(PROPS[p.type]); count(PROPS[H.type]); count(PROPS.cat); for (let k = 0; k < l.brooms; k++) count(PROPS.broom);
  console.log(`${l.name.padEnd(13)} ${sl.length} sleepers ${toys.length} toys ${solids.length} solids ${Math.round(tris / 1000)}k tris ${parts} parts`);
}
console.log(bad ? bad + ' problems' : 'all lots ok'); process.exit(bad ? 1 : 0);
