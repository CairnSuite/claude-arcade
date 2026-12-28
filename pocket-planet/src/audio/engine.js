// Mixer, voice pool and event reactions. Runs on any BaseAudioContext, so the whole game can be
// rendered offline and measured (see dev/audio.html).
import { TEXTURES, buildTexture, roomData, toBuffer, clamp } from './textures.js';
import { FX, tone, mat } from './foley.js';
import { LEVELS } from './levels.js';
import { createAmbience, readWorld, silence } from './ambience.js';

// gap: shortest time between two of a kind. max: how many overlap. pri: who survives a crowd.
// wet: how much room. Loudness trims live in levels.js, measured with dev/audio.html.
const R = (gap, max, pri, wet = 0.16) => ({ gap, max, pri, wet });
export const RULES = {
  land: R(0.05, 4, 6), crumbs: R(0.12, 2, 1, 0.1), thwip: R(0.07, 3, 6, 0.1), lap: R(0.09, 3, 5), smoosh: R(0.06, 3, 7),
  splash: R(0.09, 3, 3, 0.22), steam: R(0.2, 2, 3, 0.22), thunder: R(0.7, 2, 4, 0.35), eruption: R(0.8, 1, 7, 0.28), sprout: R(0.055, 5, 2, 0.14),
  poke: R(0.09, 2, 5, 0.1), tap: R(0.05, 2, 8, 0.04), swap: R(0.08, 2, 8, 0.05), open: R(0.12, 1, 8, 0.05), close: R(0.12, 1, 8, 0.05), tuck: R(0.8, 1, 9, 0.08),
  stage: R(1.5, 1, 9, 0.35), fullGrown: R(4, 1, 10, 0.35), wish: R(0.4, 1, 5, 0.2), wishGranted: R(0.5, 1, 8, 0.28), moon: R(0.8, 1, 8, 0.4),
  compound: R(0.3, 1, 5, 0.3), unfold: R(0.8, 1, 8, 0.12), hoop: R(0.08, 3, 7, 0.16), streakEnd: R(0.8, 1, 5, 0.16), spot: R(0.3, 2, 7, 0.22), bop: R(0.12, 2, 8, 0.12), goal: R(0.9, 1, 9, 0.22), knead: R(0.055, 3, 8, 0.07), camera: R(0.4, 1, 9, 0.06), resident: R(0.5, 2, 6, 0.24), voice: R(0.1, 1, 8, 0.14), bird: R(0.15, 2, 0, 0.7), whale: R(6, 1, 0, 0.9), far: R(3, 1, 0, 0.8),
};
const FAR = { far: (k, t, out) => { const q = k.c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 1300; q.connect(out); return FX.resident(k, t, q, { type: 'sheep' }); } };
const MAX_VOICES = 22;
const trims = {}; for (const n in LEVELS) trims[n] = Math.pow(10, LEVELS[n] / 20);

export function createEngine(c, { rnd = Math.random, background = false } = {}) {
  const G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
  const tx = {}, k = { c, r: rnd, tex: (n) => tx[n] || (tx[n] = buildTexture(c, n, rnd)) };
  /* mixer: buses -> warm shelf -> glue -> safety curve */
  const sum = G(), sfx = G(), amb = G(), duck = G(), mute = G(0), room = c.createConvolver(), roomIn = G(), roomOut = G(0.9);
  const hp = c.createBiquadFilter(), shelf = c.createBiquadFilter(), glue = c.createDynamicsCompressor(), post = G(0.8), safe = c.createWaveShaper();
  hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.6; shelf.type = 'highshelf'; shelf.frequency.value = 3800; shelf.gain.value = -4;
  glue.threshold.value = -16; glue.knee.value = 14; glue.ratio.value = 5; glue.attack.value = 0.004; glue.release.value = 0.16;
  const cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); cv[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3)); } safe.curve = cv;
  const setRoom = (d) => { room.buffer = toBuffer(c, d, c.sampleRate); }; if (!background) setRoom(roomData(c.sampleRate, rnd)); sfx.connect(sum); amb.connect(duck); duck.connect(sum); roomIn.connect(room); room.connect(roomOut); roomOut.connect(sum);
  sum.connect(hp); hp.connect(shelf); shelf.connect(glue); glue.connect(post); post.connect(safe); safe.connect(mute); mute.connect(c.destination);

  /* one-shots */
  const live = [], last = {}; let ducked = 0;
  const free = (v) => { v.g.disconnect(); v.p.disconnect(); v.s.disconnect(); };
  function sweep(t) { for (let i = live.length - 1; i >= 0; i--) if (live[i].end < t) { free(live[i]); live.splice(i, 1); } }
  function fade(v, t, tc = 0.014) { if (v.dying) return; v.dying = true; v.g.gain.setTargetAtTime(0, t, tc); v.end = Math.min(v.end, t + tc * 9); }
  function play(name, o = {}, delay = 0) {
    const rule = RULES[name], now = c.currentTime, t = now + 0.006 + delay; if (!rule || (last[name] !== undefined && t - last[name] < rule.gap)) return null;
    sweep(now); let same = 0, oldest = null, weak = null, busy = 0;
    for (const v of live) { if (v.dying) continue; if (t - v.t < 0.3) busy++; if (v.name === name) { same++; oldest = oldest || v; } if (v.rule.pri < rule.pri && (!weak || v.rule.pri < weak.rule.pri)) weak = v; }
    if (live.length >= MAX_VOICES) { if (!weak) return null; fade(weak, now); }
    if (same >= rule.max) fade(oldest, now, 0.02);
    last[name] = t; const kind = o.kind || o.type || o.say, g = G(((kind && trims[name + ' ' + kind]) || trims[name] || 1) * (o.gain ?? 1) / Math.sqrt(1 + 0.22 * busy)), p = c.createStereoPanner ? c.createStereoPanner() : G(), s = G(rule.wet * (o.wet ?? 1));
    if (p.pan) p.pan.value = clamp(o.pan || 0, -0.8, 0.8); g.connect(p); p.connect(sfx); p.connect(s); s.connect(roomIn);
    const v = { name, rule, g, p, s, t, end: 0, dying: false }; k.end = 0; (FX[name] || FAR[name])(k, t, g, o); v.end = k.end + 0.05; live.push(v); return v;
  }
  function dip(depth, hold) { const t = c.currentTime; if (t + hold < ducked) return; ducked = t + hold; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(depth, t, 0.12); duck.gain.setTargetAtTime(1, t + hold, 0.9); }

  /* the planet's voice */
  const talk = { next: 0, heat: 0, t: 0, idle: 9, mood: '' }; let growth = 0;
  /** pri 0 idle, 1 reaction, 2 must be heard. The more it has said lately, the shyer it gets. */
  function say(what, pri = 1, delay = 0.05, chance = 1) {
    const t = c.currentTime; talk.heat *= Math.exp(-(t - talk.t) / 14); talk.t = t;
    if (pri < 2 && (t < talk.next || rnd() > chance / (1 + talk.heat * 0.45))) return false;
    if (pri === 2 && t < talk.next - 1.4) return false;
    if (Array.isArray(what)) what = what[(rnd() * what.length) | 0];
    const v = play('voice', { say: what, grown: growth, gain: pri ? 1 : 0.6 }, delay); if (!v) return false;
    talk.heat += 1; talk.next = v.end + (pri === 2 ? 1.2 : 2.2) + rnd() * 1.4; talk.idle = v.end + 13 + rnd() * 16; return true;
  }

  /* held sounds: yarn stretch, rubbing the planet, rocks going by */
  let hold = null; const pull = { on: false, power: 0, seen: 0, motion: 0, at: 0 };
  const loops = (n, type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = G(0); s.buffer = k.tex(n); s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(c.currentTime, rnd() * 2); return { s, b, g }; };
  function holds() {
    if (hold) return hold; hold = { yarn: loops('creak', 'lowpass', 1500, 0.5), wool: loops('fiber', 'lowpass', 1500, 0.5), rub: loops('fiber', 'bandpass', 620, 0.6), fly: [] };
    for (const n of ['yarn', 'wool', 'rub']) hold[n].g.connect(sfx);
    for (let i = 0; i < 5; i++) { const f = loops('pink', 'bandpass', 500, 1.1); f.p = c.createStereoPanner ? c.createStereoPanner() : G(); f.g.connect(f.p); f.p.connect(sfx); f.id = null; f.seen = false; hold.fly.push(f); }
    return hold;
  }
  function flyers(w, t) {
    const F = holds().fly, rocks = w.rocks || [], slow = 0.55 + 0.45 * clamp(w.timeScale ?? 1);
    for (const f of F) f.seen = false;
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i]; if (r.state !== 'fly') continue; let f = null, spare = null;
      for (const q of F) { if (q.id === r.id) f = q; else if (q.id === null && !spare) spare = q; }
      if (!f) { if (!spare) continue; f = spare; f.id = r.id; }
      // the ear sits low and close, so rocks swell as they sweep under the planet
      const dx = r.x, dy = r.y - 230, d = Math.hypot(dx, dy) + 1, sp = Math.hypot(r.vx, r.vy), away = (r.vx * dx + r.vy * dy) / d;
      const big = clamp((r.tier - 1) / 3), near = 1 / (1 + (d / 190) * (d / 190)), dop = clamp(1 - away / 1700, 0.82, 1.22) * slow; f.seen = true;
      f.g.gain.setTargetAtTime(clamp(sp / 420) * (0.2 + near) * (0.5 + 0.25 * big), t, 0.07);
      f.b.frequency.setTargetAtTime(clamp((330 + sp * 1.1) * (1 - 0.35 * big) * dop * (1 + 0.35 * (r.charge || 0)), 180, 1500), t, 0.06);
      f.s.playbackRate.setTargetAtTime(dop, t, 0.06); if (f.p.pan) f.p.pan.setTargetAtTime(clamp(dx / 280, -0.7, 0.7), t, 0.06);
    }
    for (const f of F) if (!f.seen && f.id !== null) { f.id = null; f.g.gain.setTargetAtTime(0, t, 0.05); }
  }
  function stretch(w, t, dt) {
    const h = w && w.hand; if (h && h.aiming) { pull.on = true; pull.power = h.power; pull.at = 0; } else if (h && pull.on && t - pull.at > 0.25) pull.on = false;
    const v = pull.on ? Math.abs(pull.power - pull.seen) / Math.max(dt, 0.01) : 0; pull.seen = pull.on ? pull.power : 0;
    pull.motion += (clamp(v / 1.6) - pull.motion) * (v > pull.motion ? 0.6 : 0.22); if (!hold && !pull.on) return;
    const H = holds(), p = clamp(pull.power), m = pull.motion, on = pull.on ? 1 : 0, tc = on ? 0.05 : 0.03;
    H.yarn.g.gain.setTargetAtTime(on * (0.03 * p * p + m * (0.25 + 0.75 * p)) * 0.3, t, tc); H.yarn.s.playbackRate.setTargetAtTime(0.72 + 0.75 * p, t, 0.06); H.yarn.b.frequency.setTargetAtTime(900 + 1100 * p, t, 0.06);
    H.wool.g.gain.setTargetAtTime(on * m * 0.2, t, tc); H.wool.s.playbackRate.setTargetAtTime(0.7 + 0.5 * p, t, 0.06);
    const sv = w && w.planet ? Math.abs(w.planet.spinVel || 0) : 0; H.rub.g.gain.setTargetAtTime(clamp((sv - 0.6) / 5) * 0.4, t, 0.08); H.rub.b.frequency.setTargetAtTime(420 + 160 * Math.min(4, sv), t, 0.08);
  }

  /* the naughty clothes moth: wings while it flies, tiny teeth while it eats */
  let bug = null, bugWas = '';
  function pest(w, t) {
    const p = w.pest, st = p ? p.state : ''; if (!bug && !st) return;
    if (!bug) { bug = { wings: loops('flutter', 'lowpass', 1900, 0.5), teeth: loops('nibble', 'lowpass', 2100, 0.5), p: c.createStereoPanner ? c.createStereoPanner() : G() }; bug.wings.g.connect(bug.p); bug.teeth.g.connect(bug.p); bug.p.connect(sfx); }
    if (st !== bugWas) { bugWas = st; bug.wings.g.gain.setTargetAtTime(st === 'flutter' ? 0.12 : 0, t, st ? 0.12 : 0.05); bug.teeth.g.gain.setTargetAtTime(st === 'nibble' ? 0.08 : 0, t, 0.05); bug.quiet = t; if (st === 'nibble') say(['huh', 'aww'], 1, 0.5, 0.8); }
    if (st) { if (bug.p.pan) bug.p.pan.setTargetAtTime(clamp((p.x || 0) / 280, -0.7, 0.7), t, 0.08); } else if (t - bug.quiet > 2) { bug.wings.s.stop(); bug.teeth.s.stop(); bug.p.disconnect(); bug = null; }
  }

  /* reactions to the game */
  const px = (d) => (d && d.x ? clamp(d.x / 300, -0.7, 0.7) : 0), num = (v, d) => (Number.isFinite(v) ? v : d), pw = (v) => clamp(num(v, 0.5) > 2 ? v / 500 : num(v, 0.5));
  const uiName = (n = '') => (/camera|photo|picture|shutter/.test(n) ? 'camera' : /type|name|key|letter|tint|clay|colou?r|swatch/.test(n) ? 'knead' : /swap/.test(n) ? 'swap' : /open|album|pocket|show|visit/.test(n) ? 'open' : /clos|hide|back|resume/.test(n) ? 'close' : 'tap');
  const ON = {
    pull(d) { pull.on = true; pull.power = pw(d.power); pull.at = c.currentTime; },
    pullEnd() { pull.on = false; },
    flick(d) { pull.on = false; play('thwip', { power: pw(d.power), pan: px(d) * 0.5 }); },
    lap(d) { play('lap', { n: num(d.n, 1), pan: px(d) }); if (d.n >= 3) say(['ooh', 'huh'], 1, 0.15, 0.6); },
    smoosh(d) { const ch = num(d.chain, 1); play('smoosh', { tier: num(d.tier, 1), chain: ch, pan: px(d) }); if (ch >= 2) say(['ooh', 'oop', 'giggle'], 1, 0.22, 0.75); },
    land(d) {
      const o = { kind: d.kind, tier: num(d.tier, 1), power: pw(d.power), onWater: d.onWater, pan: px(d) }; o.gain = 0.75 + 0.35 * o.power + 0.06 * o.tier; play('land', o); if (!d.onWater) play('crumbs', { ...o, gain: 0.4 + 0.5 * o.power }, 0.12);
      if (o.tier >= 3 || d.laps >= 3) { dip(0.6, 0.4); say(['yum', 'oop', 'ooh'], 1, 0.28, 0.9); } else say(['yum', 'mm', 'nom', 'oop'], 1, 0.26, 0.42);
    },
    compound(d) { if (d.first) play('compound', {}, 0.16); },
    sprout(d) { play('sprout', { pan: px(d) }); },
    resident(d) { play('resident', { type: d.type, pan: px(d) }, 0.12); say(['giggle', 'ooh'], 1, 0.9, 0.35); },
    wish() { play('wish', {}); say('huh', 1, 0.3, 0.9); },
    wishGranted(d) { play('wishGranted', { pan: px(d) * 0.4 }); dip(0.5, 0.7); say(['yay', 'giggle'], 2, 0.25); },
    stage() { play('stage', {}); dip(0.35, 1.5); say('ooh', 2, 0.6); },
    moon(d) { play('moon', { pan: px(d) * 0.5 }); dip(0.45, 1.3); say('ooh', 1, 0.8, 0.8); },
    poke(d) { play('poke', { pan: px(d) * 0.4 }); say(['giggle', 'oop', 'mm', 'giggle'], 1, 0.09, 1.2); },
    giggle() { say('giggle', 1, 0.08, 1.2); },
    steam(d) { play('steam', { pan: px(d) }); }, thunder(d) { play('thunder', { pan: px(d) }); dip(0.7, 0.4); },
    splash(d) { let s = num(d.size, 0.4); s = clamp(s > 5 ? s / 30 : s / 2.8); play('splash', { size: s, pan: px(d), gain: 0.6 + 0.5 * s }); },
    eruption(d) { play('eruption', { pan: px(d) }); dip(0.5, 1); },
    fullGrown() { play('fullGrown', {}); dip(0.2, 3.4); say('yay', 2, 1.3); },
    tuck() { play('tuck', {}); dip(0.15, 1.8); say('yawn', 2, 0.2); say('aww', 2, 1.15); },
    newPlanet() { play('unfold', {}); say(['huh', 'mm'], 1, 0.9, 1); },
    hoop(d) { const n = num(d.streak, 1); play('hoop', { streak: n, gold: d.gold, pan: px(d) }); if (d.gold || n >= 3) say(['ooh', 'giggle', 'yay'], 1, 0.25, 0.6); },
    streakEnd() { play('streakEnd', {}, 0.12); say('mm', 1, 0.6, 0.35); },
    spot(d) { play('spot', { pan: px(d) }); dip(0.6, 0.6); say(['yum', 'ooh'], 1, 0.4, 0.9); },
    bop(d) { play('bop', { pan: px(d) }); say('giggle', 1, 0.32, 1); },
    goal() { play('goal', {}, 0.1); dip(0.45, 1.4); say('yay', 2, 1); },
    chat(d) { play('resident', { type: d.type, pan: px(d), gain: 0.85 }); if (d.with) play('resident', { type: d.with, pan: px(d) + 0.12, gain: 0.75 }, 0.95); },
    tint() { play('knead', { big: true }); },
    ui(d) { if (d.name === 'friend') { play('resident', { type: d.type, gain: 0.8, pan: px(d) }); return; } if (d.sheet === 'finale') return; const n = d.name || (typeof d === 'string' ? d : ''); play(uiName(n), { big: /tint|clay|colou?r|swatch/.test(n) }); },
  };

  /* clockwork */
  const amby = createAmbience(c, k, amb), L = silence(); let lastT = 0, slowT = -1, birdT = 5, whaleT = 14, sheepT = 11, todo = background ? [] : TEXTURES.slice();
  function update(w) {
    const t = c.currentTime, dt = t - lastT; if (todo.length) k.tex(todo.shift()); if (dt < 0.033) return; lastT = t; sweep(t);
    stretch(w, t, dt); if (!w || !w.planet) return;
    growth = clamp(w.growth || 0); flyers(w, t); pest(w, t);
    const m = w.planet.face ? w.planet.face.mood : 'calm';
    if (m !== talk.mood) { talk.mood = m; if (m === 'dizzy') say('dizzy', 1, 0.1, 1.2); else if (m === 'sad') say('aww', 1, 0.1, 1.2); else if (m === 'sleep') talk.idle = t + 1.5; }
    if (t > talk.idle && !pull.on) { talk.idle = t + 2; if (m === 'sleep') { if (say('snooze', 0, 0, 9)) talk.idle = t + 4.6 + rnd(); } else if (m === 'calm' || m === 'joy') say(['hum', 'mm', 'hum'], 0, 0, 0.8); }
    if (t - slowT < 0.3) return; slowT = t; readWorld(w, L); amby.set(L);
    if (t > birdT) { birdT = t + 1.5 + rnd() * 5.5 / (0.25 + L.birds); if (L.birds > 0.08) play('bird', { gain: 0.45 + 0.55 * L.birds, pan: -0.55 + rnd() * 0.5, sp: ((w.sky || 0) * 0.37 + (rnd() < 0.5 ? 0 : 0.45)) % 1 }); }
    const who = w.residents, has = (n) => who && who.has && who.has(n);
    if (t > sheepT) { sheepT = t + 14 + rnd() * 22; if (has('sheep')) play('far', { pan: rnd() - 0.5 }); }
    if (t > whaleT) { whaleT = t + 24 + rnd() * 30; if (has('whale')) play('whale', { pan: rnd() * 0.8 - 0.4 }); }
  }
  return { k, play, say, update, live, levels: L, layers: amby.live, mute: mute.gain, sfx, event: (n, d) => { const f = ON[n]; if (f) f(d || {}); }, EVENTS: Object.keys(ON), 
    /** Textures arriving from the worker; without one, update() builds them a frame at a time. */
    give(m) { if (m.room) setRoom(m.room); else if (m.name && !tx[m.name]) tx[m.name] = toBuffer(c, [m.d]); }, alone() { if (!room.buffer) setRoom(roomData(c.sampleRate, rnd)); todo = TEXTURES.filter((n) => !tx[n]); } };
}
