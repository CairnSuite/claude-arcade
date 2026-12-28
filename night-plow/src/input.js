// One-thumb input: a floating stick for touch, "drive toward the cursor" for the mouse, screen-direction keys.
// Produces cmd {active, x, z, mag} in world space plus heave / pause / mute events.
import { clamp } from './util.js';

export function createInput(target, on) {
  const cmd = { active: false, x: 0, z: -1, mag: 0 }, keys = new Set(), fingers = new Map(); // fingers: every touch now on the road
  const stick = { on: false, id: -1, x0: 0, y0: 0, x: 0, y: 0, t0: 0, far: 0, disc: null, fired: false }, mouse = { down: false, x: 0, y: 0 };
  const I = { cmd, stick, enabled: true, touch: matchMedia('(pointer: coarse)').matches, yaw: 0, plowScreen: { x: 0, y: 0 }, used: false };
  const DEAD = 9, FULL = 46, SLIP = DEAD + 3, PRESS = 0.16;
  const say = (name) => dispatchEvent(new Event(name)); // 'plow-heave' and 'plow-steer' tell the hints what the driver has worked out
  const heave = () => { on.heave(); say('plow-heave'); };
  const grab = (id, x, y, disc = null) => { stick.on = true; stick.id = id; stick.x0 = stick.x = x; stick.y0 = stick.y = y; stick.t0 = performance.now(); stick.far = 0; stick.disc = disc; stick.fired = false; };
  let swallow = 0;

  target.addEventListener('pointerdown', (e) => {
    on.wake?.(); if (!I.enabled) return;
    if (e.pointerType === 'mouse') { I.touch = false; if (e.button === 0) { mouse.down = true; mouse.x = e.clientX; mouse.y = e.clientY; hold(e); } return; }
    I.touch = true; fingers.set(e.pointerId, e); hold(e);
    if (stick.on) { heave(); return; } // a second finger taps to heave while the first keeps steering
    grab(e.pointerId, e.clientX, e.clientY);
  });
  // The other button while steering arrives only as a mouse event, so heave listens there.
  target.addEventListener('mousedown', (e) => { if (e.button === 2 && I.enabled) { on.wake?.(); I.touch = false; heave(); } });
  const hold = (e) => { try { target.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };

  // Buttons that sit where the thumb rests carry data-steer. A drag that starts on one steers like anywhere else.
  // On the heave disc a tap or a short press throws the load, and the same thumb can go straight on steering.
  addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('[data-steer]'); if (!b || !I.enabled || e.button) return;
    const disc = b.dataset.steer === 'heave' ? b : null;
    if (e.pointerType === 'mouse' || stick.on) { if (disc) heave(); return; }
    I.touch = true; fingers.set(e.pointerId, e); grab(e.pointerId, e.clientX, e.clientY, disc); stick.fired = !disc;
  }, true);
  addEventListener('click', (e) => { if (performance.now() < swallow && e.target.closest?.('[data-steer]')) { e.stopPropagation(); e.preventDefault(); } }, true);

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; if (!(e.buttons & 1)) mouse.down = false; return; }
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
    if (!stick.on || e.pointerId !== stick.id) return;
    stick.x = e.clientX; stick.y = e.clientY;
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy); stick.far = Math.max(stick.far, d);
    if (d > FULL * 1.25) { const k = (d - FULL * 1.25) / d; stick.x0 += dx * k; stick.y0 += dy * k; } // the base trails the thumb, so turning back is instant
  });
  const up = (e) => {
    if (e.pointerType === 'mouse') { if (!(e.buttons & 1)) mouse.down = false; return; }
    fingers.delete(e.pointerId); if (!stick.on || e.pointerId !== stick.id) return;
    const still = stick.far < SLIP, tap = stick.disc ? !stick.fired : performance.now() - stick.t0 < 280;
    stick.on = false; if (!still) swallow = performance.now() + 60;
    if (e.type === 'pointerup' && still && tap && I.enabled && !(stick.fired && !stick.disc)) heave();
    const next = fingers.entries().next().value; if (next) { grab(next[0], next[1].clientX, next[1].clientY); stick.t0 = -1e4; } // another finger is still down: it takes the wheel
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
  target.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const n of ['touchstart', 'touchmove', 'gesturestart']) target.addEventListener(n, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });

  const DIR = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (DIR[e.code]) { on.wake?.(); if (I.enabled) { keys.add(e.code); I.touch = false; e.preventDefault(); } return; }
    if (e.repeat) return;
    if (e.code === 'Space' && I.enabled && !(e.target instanceof HTMLButtonElement)) { on.wake?.(); heave(); e.preventDefault(); }
    if (e.code === 'Escape' || e.code === 'KeyP') on.pause();
    if (e.code === 'KeyM') on.mute();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  I.release = () => { keys.clear(); fingers.clear(); stick.on = false; mouse.down = false; cmd.active = false; cmd.mag = 0; };
  addEventListener('blur', I.release);

  let kx = 0, ky = 0, steered = 0;
  /** Call once per frame. yaw turns screen directions into world directions. */
  I.update = (dt) => {
    let x = 0, y = 0, mag = 0;
    if (I.enabled) {
      if (stick.on && stick.disc && !stick.fired && stick.far < SLIP && performance.now() - stick.t0 > PRESS * 1000) { stick.fired = true; heave(); }
      let tx = 0, ty = 0; for (const k of keys) { tx += DIR[k][0]; ty += DIR[k][1]; }
      // keys turn smoothly so diagonals and corrections do not snap
      const l = Math.hypot(tx, ty); if (l > 0) { kx += (tx / l - kx) * Math.min(1, dt * 16); ky += (ty / l - ky) * Math.min(1, dt * 16); x = kx; y = ky; mag = 1; if (Math.hypot(x, y) < 0.2) { x = tx; y = ty; } } else { kx *= 0.7; ky *= 0.7; }
      if (stick.on) { const dx = stick.x - stick.x0, dy = stick.y - stick.y0, d = Math.hypot(dx, dy); if (d > DEAD) { x = dx; y = dy; mag = clamp((d - DEAD) / (FULL - DEAD) * 0.75 + 0.3); } }
      else if (mouse.down) { const dx = mouse.x - I.plowScreen.x, dy = (mouse.y - I.plowScreen.y) * 1.25, d = Math.hypot(dx, dy); if (d > 26) { x = dx; y = dy; mag = clamp((d - 20) / 110 + 0.25); } }
    }
    cmd.active = mag > 0; cmd.mag = mag;
    if (mag > 0) { I.used = true; if (steered < 0.7 && (steered += dt) >= 0.7) { say('plow-steer'); } const l = Math.hypot(x, y) || 1, s = Math.sin(I.yaw), c = Math.cos(I.yaw); x /= l; y /= l; cmd.x = x * c + y * s; cmd.z = -x * s + y * c; }
    return cmd;
  };
  return I;
}
