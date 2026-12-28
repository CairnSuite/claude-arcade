// Fingers, mouse and keys. Two gestures share the empty space: pull back like a slingshot, or push forward like a throw.
import { bus } from './bus.js';
import { FLIGHT as F, clamp, wrap } from './config.js';
import { flick, predict, launchSpeed, poke, press, hold, spinDrag, greet, swapNext, wake, surfaceAt } from './sim/world.js';

/** api: { world(), toWorld(x, y, out), scale(), fit(), screen(x, y) -> {x, y}, unlock(), blocked(), mute(), album(), close(), swapped() } */
export function createInput(el, api) {
  const touches = new Map(), P = { x: 0, y: 0 }, keys = new Set();
  let aim = null, spin = null, shot = null, kb = null, lastPower = -1;
  const canAim = () => { const p = api.world().phase; return p === 'title' || p === 'play'; };
  const typing = (e) => !!e.target?.closest?.('input, textarea, [contenteditable]'), stop = (e) => { if (e.cancelable && !typing(e)) e.preventDefault(); };

  function down(e) {
    if (e.button > 0 || api.blocked()) return; stop(e); api.unlock(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.();
    const x = e.clientX, y = e.clientY, w = api.world(); api.toWorld(x, y, P); const r = Math.hypot(P.x, P.y), reach = surfaceAt(w, Math.atan2(P.y, P.x)) + 12 / api.scale();
    const t = { id: e.pointerId, x0: x, y0: y, x, y, t0: e.timeStamp, far: 0, role: '', s: [] };
    if (r < reach) { if (spin) return; t.role = 'spin'; t.wx = P.x; t.wy = P.y; t.acc = 0; spin = t; press(w, P.x, P.y); }
    else { if (aim || !canAim() && api.world().phase !== 'visit') return; t.role = 'aim'; t.mode = ''; aim = t; kb = null; t.s.push(e.timeStamp, x, y); }
    touches.set(e.pointerId, t); try { el.setPointerCapture(e.pointerId); } catch {}
  }
  function move(e) {
    const t = touches.get(e.pointerId); if (!t) return; stop(e);
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null, evs = list && list.length ? list : [e];
    for (const q of evs) {
      t.x = q.clientX; t.y = q.clientY; t.far = Math.max(t.far, Math.hypot(t.x - t.x0, t.y - t.y0));
      if (t.role === 'aim') { t.s.push(q.timeStamp, t.x, t.y); if (t.s.length > 36) t.s.splice(0, 3); }
      else { api.toWorld(t.x, t.y, P); const R = api.world().planet.R * 0.45, d = Math.max(R * R, P.x * P.x + P.y * P.y); t.acc += (t.wx * P.y - t.wy * P.x) / d; t.wx = P.x; t.wy = P.y; }
    }
  }
  function speed(t, now) { // px/s over the last moments
    const s = t.s, n = s.length; let k = n - 3; while (k >= 3 && now - s[k - 3] < 85) k -= 3; const dt = Math.max(8, s[n - 3] - s[k]) / 1000; if (now - s[n - 3] > 70) return { v: 0, x: 0, y: 0 };
    const vx = (s[n - 2] - s[k + 1]) / dt, vy = (s[n - 1] - s[k + 2]) / dt; return { v: Math.hypot(vx, vy), x: vx, y: vy };
  }
  function up(e) {
    const t = touches.get(e.pointerId); if (!t) return; stop(e); touches.delete(e.pointerId); const w = api.world(), off = e.type === 'pointercancel';
    if (t.role === 'spin') { spin = null; if (!off && t.far < 9 && e.timeStamp - t.t0 < 650) { if (api.tapUI?.(t.x, t.y)) return; api.toWorld(t.x, t.y, P); if (!greet(w, P.x, P.y, 20 / api.scale())) poke(w, P.x, P.y); } return; }
    aim = null; if (!off && t.far < 9 && !canAim()) { tap(t.x, t.y); return; } if (off || !canAim()) { release(); return; }
    if (t.far < 9) { release(); tap(t.x, t.y); return; }
    const a = read(t), v = speed(t, e.timeStamp), fit = api.fit();
    if (t.mode === 'push' && v.v > 380 * fit) { const l = v.v || 1; shoot(v.x / l, v.y / l, clamp((v.v / fit - 380) / 1900 + 0.16)); }
    else if (a.len > 16 * fit) shoot(a.dx, a.dy, a.power); else release();
  }
  function tap(x, y) { if (api.tapUI?.(x, y)) return; api.toWorld(x, y, P); if (greet(api.world(), P.x, P.y, 26 / api.scale())) return; const n = api.next?.(), h = api.world().hand, s = api.screen(h.x, h.y), near = Math.hypot(x - s.x, y - s.y) < 46 || y > s.y && Math.abs(x - s.x) < 60; if ((n && Math.hypot(x - n.x, y - n.y) < Math.max(30, n.r || 0)) || near) swap(); else wake(api.world()); }
  function swap() { if (swapNext(api.world())) { bus.emit('ui', { name: 'swap' }); api.swapped?.(); return true; } return false; }

  const A = { len: 0, dx: 0, dy: 0, power: 0, ox: 0, oy: 0 };
  /** where this drag points, how hard, and how far the rock sits off its rest (px) */
  function read(t) {
    const x = t.x - t.x0, y = t.y - t.y0, fit = api.fit(), len = Math.hypot(x, y); if (!t.mode && len > 13 * fit) t.mode = y < -0.42 * Math.abs(x) ? 'push' : 'pull';
    const k = t.mode === 'push' ? 1 : -1, l = len || 1; A.len = len; A.dx = k * x / l; A.dy = k * y / l; A.power = clamp((len - 10 * fit) / ((F.maxPull - 10) * fit));
    const give = (t.mode === 'push' ? 30 : 62) * fit * (1 - Math.exp(-len / (70 * fit))); A.ox = x / l * give; A.oy = y / l * give; return A;
  }
  function pose(dx, dy, power, ox, oy) { const w = api.world(), h = w.hand, s = api.scale(); h.aiming = true; h.power = power; h.pullX = ox / s; h.pullY = oy / s; const v = launchSpeed(w, power); predict(w, dx * v, dy * v); if (Math.abs(power - lastPower) > 0.004) { bus.emit('pull', { power }); lastPower = power; } }
  function release() { const h = api.world().hand; if (h.aiming || lastPower >= 0) bus.emit('pullEnd', {}); lastPower = -1; h.aiming = false; h.power = 0; h.pullX = h.pullY = 0; h.pathN = 0; }
  function shoot(dx, dy, power) { const w = api.world(), h = w.hand; if (h.reload < 1) { shot = { dx, dy, power, t: 0.6, ox: h.pullX, oy: h.pullY }; return; } fire(dx, dy, power); }
  function fire(dx, dy, power) { const w = api.world(), v = launchSpeed(w, power); bus.emit('pullEnd', {}); lastPower = -1; const o = flick(w, dx * v, dy * v, power); if (!o) release(); return o; }

  function key(e, on) {
    if (typing(e)) return; // somebody is writing a planet's name
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (!on) { keys.delete(k); return; } if (e.metaKey || e.ctrlKey || e.altKey) return; if (on) api.unlock();
    if (k === 'Escape' && on) { api.close(); release(); kb = null; return; } if (k === 'm' && on && !e.repeat) { api.mute(); return; } if (k === 'a' && on && !e.repeat) { api.album(); return; }
    if (api.blocked()) return; if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
    if (api.world().phase === 'title' && (k === ' ' || k === 'Enter')) { if (!e.repeat) api.begin?.(); return; }
    if (k === 's' && !e.repeat) swap(); if (!canAim()) return;
    if (k.startsWith('Arrow')) { keys.add(k); kb ||= { a: -Math.PI / 2 + 0.5, p: 0.45, t: 0 }; kb.t = 0; if (!e.repeat) { if (k === 'ArrowLeft') kb.a -= 0.035; if (k === 'ArrowRight') kb.a += 0.035; if (k === 'ArrowUp') kb.p = clamp(kb.p + 0.03); if (k === 'ArrowDown') kb.p = clamp(kb.p - 0.03); } }
    if (k === ' ' && !e.repeat) { kb ||= { a: -Math.PI / 2 + 0.5, p: 0.45, t: 0 }; kb.t = 0; if (lastPower < 0) bus.emit('pull', { power: kb.p }); shoot(Math.cos(kb.a), Math.sin(kb.a), kb.p); }
  }
  /** once per frame, before the world steps */
  function update(dt) {
    const w = api.world();
    if (spin) { if (spin.far > 3 || Math.abs(spin.acc) > 0.002) { spinDrag(w, wrap(spin.acc), dt); spin.acc = 0; } else hold(w); }
    if (shot) { shot.t -= dt; if (w.hand.reload >= 1) { const s = shot; shot = null; w.hand.pullX = s.ox; w.hand.pullY = s.oy; fire(s.dx, s.dy, s.power); } else if (shot.t < 0) { shot = null; release(); } return; }
    if (aim) { if (!canAim()) { if (w.phase !== 'visit') { aim = null; release(); } return; } if (aim.far > 6) { const a = read(aim); if (a.len > 13 * api.fit()) pose(a.dx, a.dy, a.power, a.ox, a.oy); else if (w.hand.aiming) { w.hand.aiming = false; w.hand.power = 0; w.hand.pullX = w.hand.pullY = 0; } } return; }
    if (kb) {
      if (keys.has('ArrowLeft')) kb.a -= 1.25 * dt; if (keys.has('ArrowRight')) kb.a += 1.25 * dt; if (keys.has('ArrowUp')) kb.p = clamp(kb.p + 0.6 * dt); if (keys.has('ArrowDown')) kb.p = clamp(kb.p - 0.6 * dt); kb.a = wrap(kb.a); kb.t += dt; if (kb.t > 9 && !keys.size || !canAim()) { kb = null; release(); return; }
      if (keys.size) kb.t = 0; const g = (22 + 40 * kb.p) * api.fit(); pose(Math.cos(kb.a), Math.sin(kb.a), kb.p, -Math.cos(kb.a) * g, -Math.sin(kb.a) * g);
    }
  }
  function cancel() { touches.clear(); keys.clear(); aim = spin = shot = kb = null; release(); }

  el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  for (const n of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(n, stop, { passive: false });
  for (const n of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart']) document.addEventListener(n, stop, { passive: false });
  document.addEventListener('dblclick', stop, { passive: false }); document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) stop(e); }, { passive: false });
  addEventListener('keydown', (e) => key(e, true)); addEventListener('keyup', (e) => key(e, false)); addEventListener('blur', cancel);
  return { update, cancel, swap, get busy() { return !!(aim || spin || shot || keys.size); } };
}
