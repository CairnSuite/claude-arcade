import { clamp, clamp01 } from '../sim/math.js';
// Every device ends up as the same small command for the car. See newCmd() in sim/car.js.
const KEYS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'h', ShiftLeft: 'h', ShiftRight: 'h' };
export class Input {
  // hooks: {carScreen(out), press(kind), gesture(), pause(), active() -> bool}
  constructor(el, hooks) {
    this.el = el; this.hooks = hooks; this.cmd = { mode: 'dir', ang: 0, mag: 0, steer: 0, gas: 0, hand: false };
    this.stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 }; this.id = -1; this.touchHand = 0; this.others = new Set(); this.mouse = { on: false, x: 0, y: 0, hand: false }; this.keys = {}; this.keySteer = 0; this.device = 'touch'; this.override = null; this.hold = 0; this.at = { x: 0, y: 0 };
    const o = { passive: false }, dn = e => this.down(e), mv = e => this.move(e), up = e => this.up(e);
    el.addEventListener('pointerdown', dn, o); addEventListener('pointermove', mv, o); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    for (const t of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu', 'dblclick']) el.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, o);
    addEventListener('keydown', e => this.key(e, true)); addEventListener('keyup', e => this.key(e, false)); addEventListener('blur', () => this.release());
    addEventListener('pointerdown', () => hooks.gesture(), true); addEventListener('touchend', () => hooks.gesture(), true); addEventListener('keydown', () => hooks.gesture(), true);
  }
  release() { this.id = -1; this.others.clear(); this.stick.on = false; this.mouse.on = this.mouse.hand = false; this.keys = {}; this.keySteer = 0; }
  // Stick reach in css px: comfortable for a thumb on any screen.
  get reach() { return clamp(Math.min(innerWidth, innerHeight) * 0.135, 44, 72); }
  down(e) {
    this.hooks.press?.(e.pointerType || 'mouse', e); if (!this.hooks.active()) return; if (e.cancelable) e.preventDefault();
    if (e.pointerType === 'mouse') { this.device = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (e.button === 2) this.mouse.hand = true; else this.mouse.on = true; return; }
    this.device = 'touch';
    if (this.id < 0) { this.id = e.pointerId; const s = this.stick; s.on = true; s.x = e.clientX; s.y = e.clientY; s.dx = s.dy = 0; } else { this.others.add(e.pointerId); this.touchHand = 0.28; }
  }
  move(e) {
    if (e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (this.mouse.on && !(e.buttons & 1)) this.mouse.on = false; return; }
    if (e.pointerId !== this.id) return; const s = this.stick, R = this.reach; let dx = e.clientX - s.x, dy = e.clientY - s.y; const d = Math.hypot(dx, dy);
    if (d > R) { const k = (d - R) / d; s.x += dx * k; s.y += dy * k; dx -= dx * k; dy -= dy * k; } // the base trails the thumb
    s.dx = dx; s.dy = dy;
  }
  up(e) {
    if (e.pointerType === 'mouse') { if (e.button === 2) this.mouse.hand = false; else this.mouse.on = false; return; }
    if (e.pointerId === this.id) { this.id = -1; this.stick.on = false; this.others.clear(); } else this.others.delete(e.pointerId);
  }
  key(e, on) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyM') return; // the interface owns these
    const k = KEYS[e.code]; if (on && !e.repeat && !['Tab', 'ShiftLeft', 'ShiftRight'].includes(e.code)) this.hooks.press?.('key', e);
    if (!k) return; if (this.hooks.active()) { e.preventDefault(); if (on) this.device = 'keys'; } if (on && !this.hooks.active()) return; this.keys[k] = on; }
  // Called once per frame. Returns the command.
  read(dt) {
    const c = this.cmd; c.hand = false; c.mag = 0; c.steer = c.gas = 0; if (this.touchHand > 0) this.touchHand -= dt;
    if (this.override) { Object.assign(c, this.override); return c; }
    const K = this.keys, any = K.l || K.r || K.u || K.d || K.h; const want = (K.r ? 1 : 0) - (K.l ? 1 : 0); this.keySteer += clamp(want - this.keySteer, -1, 1) * Math.min(1, dt * (want ? 11 : 16)); if (Math.abs(this.keySteer) < 0.02 && !want) this.keySteer = 0;
    if (this.stick.on) { const s = this.stick, d = Math.hypot(s.dx, s.dy) / this.reach; if (d > 0.09) { c.mode = 'dir'; c.ang = Math.atan2(s.dy, s.dx); c.mag = clamp01((d - 0.09) / 0.71); } c.hand = this.others.size > 0 || this.touchHand > 0; return c; }
    if (any) { c.mode = 'rel'; c.steer = this.keySteer; c.gas = K.u ? 1 : K.d ? -1 : 0; c.hand = !!K.h; return c; }
    if (this.mouse.on || this.mouse.hand) { const p = this.hooks.carScreen(this.at), dx = this.mouse.x - p.x, dy = this.mouse.y - p.y, d = Math.hypot(dx, dy); if (d > 14) { c.mode = 'dir'; c.ang = Math.atan2(dy, dx); c.mag = clamp01((d - 14) / 130); } c.hand = this.mouse.hand; return c; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : null; if (pads) for (const g of pads) { if (!g || !g.connected) continue; const x = g.axes[0] || 0, y = g.axes[1] || 0, d = Math.hypot(x, y); const B = i => !!g.buttons[i]?.pressed; if (B(9) && !this.padStart) this.hooks.pause(); this.padStart = B(9); if (B(0) && !this.padA) this.hooks.press?.('pad'); this.padA = B(0); if (d > 0.18) { c.mode = 'dir'; c.ang = Math.atan2(y, x); c.mag = clamp01((d - 0.18) / 0.72); c.hand = B(0) || B(5) || B(7) || B(1); this.device = 'pad'; return c; } }
    c.steer = this.keySteer; if (c.steer) c.mode = 'rel'; return c;
  }
}
