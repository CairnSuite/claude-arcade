// The planet's feelings, and what it wishes for.
import { ELEMENTS, COMPOUNDS, RECIPES, clamp, wrap } from '../config.js';

export function setMood(world, mood, secs, force) {
  const f = world.planet.face, rank = { sleep: 0, calm: 0, yum: 2, ooh: 1, sad: 1, joy: 3, dizzy: 4, squish: 5 };
  if (!force && f._until > world.t && rank[mood] < rank[f.mood]) { if (f._until - world.t < 0.5) { f._next = mood; f._nextS = secs; } return; }
  if (f.mood === 'squish' && f._until > world.t && mood !== 'squish') { f._next = mood; f._nextS = secs; return; }
  f.mood = mood; f._until = world.t + secs;
}
export function stepFace(world, dt) {
  const p = world.planet, f = p.face, rnd = world._rnd, t = world.t; let near = null, nd = 1e9;
  for (const o of world.rocks) if (o.state === 'fly') { const d = Math.hypot(o.x, o.y) - p.R - o.r; if (d < nd) { nd = d; near = o; } }
  world._idle += dt; if (near) world._idle = Math.min(world._idle, 6);
  if (t > f._until) {
    if (f._next) { const m = f._next; f._next = null; f.mood = m; f._until = t + f._nextS; }
    else f.mood = world.phase === 'title' && !world._awake || world._idle > 26 && world.phase !== 'finale' ? 'sleep' : world.phase === 'finale' ? 'joy' : 'calm';
  }
  if (near && nd < 13 + p.R * 0.12 && !near._ooh && near.age > 0.35) { near._ooh = true; setMood(world, 'ooh', 0.75); }
  if (Math.abs(p.spinVel) > 5.2) { f._spun = (f._spun || 0) + dt; if (f._spun > 0.7) { setMood(world, 'dizzy', 2.6); f._spun = 0; } } else f._spun = 0;
  // eyes
  let lx = 0, ly = 0; const sleep = f.mood === 'sleep', h = world.hand;
  if (near) { const d = Math.hypot(near.x, near.y) || 1; lx = near.x / d; ly = near.y / d; }
  else if (h.aiming) { lx = 0; ly = 0.95; }
  else { f._wt = (f._wt || 0) - dt; if (f._wt < 0) { f._wt = 1.2 + rnd() * 2.8; if (rnd() < 0.4) { f._wx = 0; f._wy = 0.1; } else { f._wx = (rnd() - 0.5) * 1.5; f._wy = (rnd() - 0.5) * 1.1; } } lx = f._wx || 0; ly = f._wy || 0; }
  if (f.mood === 'dizzy') { lx = Math.cos(t * 9); ly = Math.sin(t * 9); }
  const k = Math.min(1, dt * (near ? 13 : 7)); f.lookX += (lx - f.lookX) * k; f.lookY += (ly - f.lookY) * k;
  // lids
  f._bt = (f._bt ?? 2) - dt; if (f._bt < -0.16) f._bt = rnd() < 0.18 ? 0.12 : 1.8 + rnd() * 3.6;
  const lid = sleep ? 1 : f.mood === 'squish' ? 1 : f._bt < 0 ? 1 : world._idle > 18 ? 0.42 + 0.12 * Math.sin(t) : 0;
  f.blink += (lid - f.blink) * Math.min(1, dt * (sleep ? 4 : 32));
  const mouth = { sleep: 0.12 + 0.1 * Math.sin(t * 1.7), calm: 0.05, ooh: 0.72, squish: 0.3, joy: 1, yum: 0.45 + 0.45 * Math.abs(Math.sin(t * 9)), dizzy: 0.5 + 0.2 * Math.sin(t * 7), sad: 0.15 }[f.mood];
  f._mv += ((mouth - f.mouth) * 260 - 19 * f._mv) * dt; f.mouth = clamp(f.mouth + f._mv * dt);
  const bl = f.mood === 'joy' ? 1 : f.mood === 'yum' ? 0.75 : f.mood === 'sleep' ? 0.4 : 0.25; f.blush += (bl - f.blush) * Math.min(1, dt * 2.5);
  const s = f.mood === 'ooh' ? 1.07 : f.mood === 'joy' ? 1.05 : 1; f._scv += ((s - f.scale) * 220 - 13 * f._scv) * dt; f.scale += f._scv * dt;
}

const PAIR = Object.fromEntries(Object.entries(RECIPES).map(([k, v]) => [v, k.split('+')]));
export { PAIR };
export function makeWish(world) {
  const r = world._rnd, p = world.planet, n = world._wishes++; let kind;
  if (world._first && n === 0) kind = 'laps2'; else if (world._first && n === 1) kind = 'smoosh';
  else { const q = r(); if (q < 0.34) { kind = ELEMENTS.reduce((a, b) => (p.pigment[a] * (0.6 + r()) < p.pigment[b] * (0.6 + r()) ? a : b)); } else if (q < 0.62) kind = COMPOUNDS[(r() * COMPOUNDS.length) | 0]; else if (q < 0.76) kind = 'laps2'; else if (q < 0.88) kind = 'big'; else kind = 'smoosh';
    if (kind === world._lastWish) kind = 'laps2' === kind ? 'big' : 'laps2'; }
  world._lastWish = kind; world.wish = { icon: 'icon_' + (kind === 'laps2' ? 'laps' : kind), kind, age: 0, granted: false, at: world.flicks, tries: 0 }; supply(world, kind); world._emit('wish', { wish: world.wish });
}
/** What a wish needs from the pocket, in order. */
export function needs(world, kind) { if (ELEMENTS.includes(kind)) return [kind]; if (PAIR[kind]) return PAIR[kind]; if (kind === 'smoosh' || kind === 'big') { const k = ELEMENTS.includes(world.hand.next) ? world.hand.next : 'clay'; return [k, k]; } return []; }
/** Never wish for the impossible: if the rocks for it are not already up, they come next. */
function supply(world, kind) {
  const n = world.wish.needs = world.wish.needs || needs(world, kind), h = world.hand, b = world._bag; if (!n.length) return; const q = [h.kind, h.next, b[b.length - 1], b[b.length - 2]];
  if (n.length === 1 ? q.includes(n[0]) : q.some((k, i) => i < 3 && (k === n[0] && q[i + 1] === n[1] || k === n[1] && q[i + 1] === n[0]))) return;
  if (n.length === 2 && n.includes(h.next)) b.push(n[0] === h.next ? n[1] : n[0]); else for (let i = n.length - 1; i >= 0; i--) b.push(n[i]);
}
export function stepWish(world, dt) {
  const w = world.wish; if (w) { w.age += dt; if (w.granted && w.age > 1.1) { world.wish = null; world._wishIn = 6; } else if (!w.granted) {
    const n = world.flicks - w.at; if (n > w.tries) { w.tries = n; if (n % 3 === 0) supply(world, w.kind); }
    if (n >= 8 && world._calm()) { world.wish = null; world._wishIn = 0.4; } } return; } // eight throws is plenty: quietly wish for something else
  if (world.phase !== 'play' || world.flicks < 3 || world.growth > 0.95) return; world._wishIn -= dt; if (world._wishIn < 0) makeWish(world);
}
export function tryWish(world, what, x, y) {
  const w = world.wish; if (!w || w.granted || w.kind !== what) return; w.granted = true; w.age = 0; world.wishesGranted++;
  world._gain(ELEMENTS.includes(what) ? 50 : 150, Math.atan2(y, x), Math.hypot(x, y), 'Wish'); setMood(world, 'joy', 2.6); world._stars++; if (world.hand.next !== 'star') { world._bag.push(world.hand.next); world.hand.next = 'star'; world._stars--; }
  world._emit('wishGranted', { x, y });
}
export { wrap };
