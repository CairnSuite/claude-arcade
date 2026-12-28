// createAudio() -> { unlock(), setMuted(b), update(world, dt) }. Nothing exists until a real gesture unlocks it.
// Sound is a bonus: if any part of Web Audio is missing or blocked, the game carries on in silence and nothing throws.
import { bus } from '../bus.js';
import { createEngine } from './engine.js';

export function createAudio() {
  let sparked = false, ctx = null, engine = null, muted = false, hidden = false, sleepT = 0, stale = 0, dead = false, slips = 0;
  const quiet = (p) => { if (p && p.catch) p.catch(() => {}); };
  const safely = (fn) => (...a) => { if (dead) return; try { return fn(...a); } catch (e) { if (++slips === 1) console.info('sound skipped: ' + e); if (slips > 20) { dead = true; try { quiet(ctx && ctx.suspend()); } catch {} } } };
  const audible = () => ctx && !muted && !hidden;
  function level() {
    if (!ctx || !engine || !sparked) return; clearTimeout(sleepT); const g = engine.mute, t = ctx.currentTime;
    if (audible()) { wake(); g.cancelScheduledValues(t); g.setTargetAtTime(1, t + 0.02, 0.09); }
    else { g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.03); sleepT = setTimeout(() => { if (!audible() && ctx.state === 'running') safely(() => quiet(ctx.suspend()))(); }, hidden ? 140 : 260); }
  }
  // iOS reports 'interrupted' after a call or Siri; resume() from the next touch brings it back.
  function wake() { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') quiet(ctx.resume()); }
  function gesture() {
    if (!audible()) return; if (ctx.state !== 'running') { wake(); return; }
    // Safari can claim to be running with a stopped clock: kick it.
    if (stale && ctx.currentTime === stale) { stale = 0; const p = ctx.suspend(); if (p && p.then) p.then(wake, wake); else wake(); } else stale = 0;
  }
  /** The first real touch: only resume() has to happen inside it. */
  function touch() {
    if (dead) return; if (!ctx && !open()) return; if (navigator.userActivation && !navigator.userActivation.isActive) return; // a finger going down does not count yet; lifting it does
    const first = !sparked; if (first) { sparked = true; const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0); }
    if (!engine) build(); if (first) level(); /* a WebView may hand us a clock that already runs */ gesture();
  }
  /** Opening the sound card can hold the page for a tenth of a second, so it is done behind the title, in two small pieces. */
  function open() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {}
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return false; } return true;
  }
  function build() {
    if (engine || !ctx) return;
    try { engine = createEngine(ctx, { background: true }); } catch (e) { dead = true; console.info('no sound: ' + e); return; }
    hidden = document.hidden;
    let w = null, given = false; const alone = safely(() => { if (w) { try { w.terminate(); } catch {} w = null; } engine.alone(); });
    try {
      w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = safely((e) => { given = true; if (e.data.done) { w && w.terminate(); w = null; } else engine.give(e.data); }); w.onerror = (e) => { e && e.preventDefault && e.preventDefault(); alone(); }; w.postMessage(ctx.sampleRate);
      setTimeout(() => { if (!given) alone(); }, 2500); // blocked quietly: build them here, one per frame
    } catch { alone(); }
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, unlock, { passive: true, capture: true });
    document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden) stale = ctx.currentTime; softly(); });
    window.addEventListener('pagehide', () => { hidden = true; softly(); }); window.addEventListener('pageshow', () => { hidden = document.hidden; softly(); });
    document.addEventListener('freeze', () => { hidden = true; softly(); }); document.addEventListener('resume', () => { hidden = document.hidden; softly(); });
    ctx.onstatechange = () => { if (audible() && ctx.state === 'running') softly(); };
    if (sparked) level();
  }
  const softly = safely(level), unlock = safely(touch);
  function setMuted(b) { b = !!b; if (b === muted) return; muted = b; softly(); }
  // the unlocking tap itself may play: it is queued until the clock starts
  const ready = () => !dead && sparked && engine && audible() && (ctx.state === 'running' || (ctx.state === 'suspended' && ctx.currentTime < 0.1));
  const NAMES = ['pull', 'pullEnd', 'flick', 'lap', 'smoosh', 'land', 'compound', 'sprout', 'resident', 'wish', 'wishGranted', 'stage', 'moon', 'poke', 'giggle', 'steam', 'thunder', 'splash', 'eruption', 'fullGrown', 'tuck', 'newPlanet', 'ui', 'hoop', 'streakEnd', 'spot', 'bop', 'goal', 'chat', 'tint'];
  for (const n of NAMES) bus.on(n, safely((d) => { if (ready()) engine.event(n, d); }));
  bus.on('rest', (d) => { hidden = !!d.on || document.hidden; if (!hidden && ctx) stale = ctx.currentTime; softly(); }); // the game says when it is put away
  bus.on('mute', (d) => { if (d && typeof d.on === 'boolean') setMuted(d.on); });
  return { unlock, open: () => (dead ? false : open()), build: safely(build), setMuted, update: safely((world, dt) => { if (ready()) engine.update(world, dt); }), get engine() { return engine; }, get state() { return ctx ? ctx.state : 'locked'; } };
}
