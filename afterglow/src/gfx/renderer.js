// AFTERGLOW renderer. Extras:
//   r.ready            Promise, true as soon as the title can be drawn (render() before that just clears to black, never blocks); false if this device cannot.
//   r.progress         0..1 real progress of that first set. Everything else compiles behind the title; each effect joins when it is ready. r.full = all in and warmed.
//                      Blooms asked for before r.canGrow wait and open the moment they can.
//   r.calm = bool      "calmer flashes": tames screen flashes, lightning and the wave of light inside a new bloom
//   r.setQuality(q)    'auto'|'low'|'mid'|'high' at runtime
//   r.adaptive = bool  false pins the resolution (photo shoots, tests)
//   r.project(x,y,z,out) -> {x,y,on}  css px of a world point in the last rendered frame
//   r.dispose()
//   photo(size): size is the long edge; the picture keeps the lot's own proportions. Uses the last S passed to render() (car, props, fireflies as they stand).
//                photo(size,{x,z,span}) frames part of the lot instead.
//   addBloom also takes heats: Float32Array, ribbon heat 0..1 per poly point (petals and rim wear the heat of the line beside them). Without it b.heat is used all round.
//   POP (exported here, 0.62 s): addBloom starts the breath in; the rosette opens, the exhale ring leaves and the first flowers sprout at POP.
//                Sync 'bloom' audio, shockwave, petals burst and fireflies to it. Exhale ends at 1.40, all settled by 1.5.
//   pal.trail is used as written (its climb in brightness is what heat looks like in greyscale).
//   S.wilt (seconds, 0 or missing = never): flowers older than this shrink away over 3 s and free their slot; baked imprints stay.
//   S.bright 0..2 (default 1): lifts ground, waterlines, paint, props and sleepers; light keeps its own strength.
//   S.mist 0..1 low fog, burned away for good where blooms have settled, thinner near lamps and the car. S.mistGlow [{x,z,r,k?}] (first S.nMistGlow, max 12) glow through it.
//   S.spot {x,z,r,on, sx?,sy?,sz?}: projector pool and its beam; the source defaults to high above the far side of the pool.
//   addBloom(b,{instant:true}) for restoring: imprint and grown flowers at once; before r.canGrow they wait their turn. Returns the colour pair, pass it back as b.pair.
//   burst opts.dir is a heading in radians or [x,z]; opts.size is a multiplier; opts.color linear rgb.
//   beam: optional {length,width}. motes.hue 0..1: amber, honey, leaf green, then the lot's flower colours.
//   item rotation order is yaw * pitch(nose up) * roll(about the forward axis); tint multiplies colour and glow.
//   S.vignette 0..1 is a strength, 1 = the designed look.
//   trail.s (running length), when present, pins the streak pattern to the ground.
//   decals (all take x,z,h): bays{n,w(bay width),l} arrow{l,w} text{text,size} crossing{w,l} manhole{r} circle{r,fill} line{x1,z1,x2,z2 | pts | l}{dash}, plus color, a, lw.
import { createContext, probe, Prog, Target, tex, levelsFor, buffer, cameraFrom, newCam, rng } from './gl.js';
import { FRAME_FLOATS, MAXG, MAXL, MAXS, O, UNITS } from './common.js';
import { GROUND_VS, groundFS, SHADOW_VS, SHADOW_FS, paintDecals, skylineCanvas, skylineTexture } from './ground.js';
import { Blooms, POP } from './blooms.js';
export { POP };
import { Flowers } from './flowers.js';
import { Meshes } from './mesh.js';
import { Ribbon } from './ribbon.js';
import { Particles } from './particles.js';
import { Sky } from './sky.js';
import { Post } from './post.js';

const Q = { // pixel budget, msaa, reflection divisor, canvas texels, rain drops, bloom levels
  low: { px: 0.62e6, ms: 0, rf: 4, cv: 1024, rain: 700 },
  mid: { px: 1.25e6, ms: 4, rf: 3, cv: 1536, rain: 1300 },
  high: { px: 2.7e6, ms: 4, rf: 2, cv: 2048, rain: 2600 },
};
// Programs in the order the game needs them: the first picture, then what the logo grows, then weather and finish, then what only some lots use.
const FIRST = ['util', 'ground', 'sky', 'final', 'mesh', 'ribbon'];
const LATER = ['bloom', 'flower', 'bloomMap', 'glow', 'finalDof', 'meshRefl', 'wall', 'burst', 'shadow', 'bokeh', 'air', 'groundSnow'];
const GROW = ['bloom', 'flower', 'bloomMap'];
const LEVELS = [1, 0.87, 0.75, 0.64, 0.54];
const MARGIN = 6;
// art's lamp values are read as dim bulbs; these carry them into the wet and into the haze
export const LIGHT = 2.7, REACH = 1.45;
const gardenGain = g => Math.pow(Math.max(0, g), 0.68);
const OUTSIDE = { sea: 2, city: 3 };
const DEF_LOT = { id: 'none', half: [34, 30], weather: { kind: 'rain', amount: 0.6, fog: 0.2, wind: [0.5, 0.2] }, pal: { sky0: [0.004, 0.009, 0.014], sky1: [0.02, 0.032, 0.04], fog: [0.012, 0.02, 0.026], ambient: [0.02, 0.03, 0.04], asphalt: [0.04, 0.043, 0.047], puddle: 0.4, trail: [[0.9, 0.12, 0.06], [1, 0.3, 0.08], [1, 0.6, 0.2], [1, 0.8, 0.5]], flowers: [[1, 0.3, 0.2], [1, 0.7, 0.2], [0.9, 0.3, 0.5], [0.4, 0.7, 1]] }, decals: [], puddles: [], skyline: 'town' };
// strong, clean version of a palette colour for petals: full brightness, pale ones pushed back toward their hue
const petal = c => { const m = Math.max(c[0], c[1], c[2], 1e-4); const e = 1 + 0.9 * Math.min(c[0], c[1], c[2]) / m; return c.map(v => Math.pow(v / m, e) * Math.pow(m, 0.42)); };
const unit = c => { const m = Math.max(c[0], c[1], c[2], 1e-4); const k = Math.pow(m, 0.42) / m; return [c[0] * k, c[1] * k, c[2] * k]; };

export class Renderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.opts = opts; this.ok = false; this.lost = false; this.calm = false; this.adaptive = true; this.isReady = false;
    this.stats = { ms: 16.7, cpu: 0, drawCalls: 0, scale: 1, flowers: 0, level: 0 }; this.time = 0; this.wall = 0; this.level = 0; this.S = null; this.lot = null; this.snow = false;
    this.pal = { tr: DEF_LOT.pal.trail, fl: DEF_LOT.pal.flowers }; this.pool = [0, 1, 2, 3, 0, 1, 2].map(i => DEF_LOT.pal.flowers[i]); this.cssW = canvas.clientWidth || 300; this.cssH = canvas.clientHeight || 150; this.dpr = 1;
    this.waiting = []; this.shocks = []; this.fd = new Float32Array(FRAME_FLOATS); this.cam = newCam(); this.lightGrid = new Float32Array(4096); this.fall = 0; this.rise = 0; this.ripple = 0; this.frames = new Float32Array(48); this.fi = 0; this.hold = 0; this.failed = 9;
    const touch = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 1 || /Mobi|Android/i.test(navigator.userAgent));
    this.auto = touch ? 'mid' : 'high'; this.q = Q[opts.quality] || Q[this.auto];
    this.ready = new Promise(r => { this._res = r; });
    const gl = this.gl = createContext(canvas); if (!gl) { this._res(false); return; }
    this._lost = e => { e.preventDefault(); this.lost = true; }; this._back = () => this._restore();
    canvas.addEventListener('webglcontextlost', this._lost); canvas.addEventListener('webglcontextrestored', this._back);
    this.ok = true; this._init();
  }

  // ---------- setup ----------
  // same name, same program: the throwaway modules used for warming share what is already compiled
  prog(name, vs, fs) { let p = this.byName.get(name); if (!p) { p = new Prog(this.gl, name, vs, fs); this.byName.set(name, p); this.progs.push(p); } return p; }
  // Something wants to be drawn with p: true when it can, otherwise p moves to the front of the queue
  need(p) { if (!p.done && !p.started && this.queue[0] !== p) { const i = this.queue.indexOf(p); if (i > 0) { this.queue.splice(i, 1); this.queue.unshift(p); } } return p.ok; }
  _init() {
    const gl = this.gl; this.progs = []; this.byName = new Map(); this.isReady = this.canGrow = this.full = false; this.T = null; this.caps = probe(gl, this.opts.forceLDR); this.par = this.caps.par;
    this.pGround = this.prog('ground', GROUND_VS, groundFS(false)); this.pSnow = this.prog('groundSnow', GROUND_VS, groundFS(true)); this.pShadow = this.prog('shadow', SHADOW_VS, SHADOW_FS);
    this.blooms = new Blooms(this); this.flowers = new Flowers(this); this.meshes = new Meshes(this); this.ribbon = new Ribbon(this); this.parts = new Particles(this); this.sky = new Sky(this); this.post = new Post(this);
    this.ubo = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, FRAME_FLOATS * 4, gl.DYNAMIC_DRAW); return b; });
    const gq = buffer(gl, new Float32Array([-420, -420, 420, -420, -420, 420, 420, 420])); this.gVao = gl.createVertexArray(); gl.bindVertexArray(this.gVao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.shB = buffer(gl, this.meshes.sh.byteLength, gl.DYNAMIC_DRAW); this.shVao = gl.createVertexArray(); gl.bindVertexArray(this.shVao); for (let i = 0; i < 2; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    this.black = tex(gl, 1, 1, this.caps.LDR); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); this.skylineTex = this.black;
    for (const k of ['canvasT', 'canvasS', 'groundT', 'paint', 'g1a', 'g1', 'g2a', 'g2', 'detail', 'detailSnow', 'noise']) this[k] = null;
    // what the first picture needs goes in at once; the rest follows a few at a time while the title is already on screen
    const at = n => this.byName.get(n), later = new Set(LATER); this.first = FIRST.map(at); this.queue = LATER.map(at); for (const p of this.progs) if (!this.first.includes(p) && !later.has(p.name)) this.queue.push(p);
    if (this.lot && this.lot.weather?.kind === 'snow') this._swapGround(); this.fly = []; this.progress = 0; this.tick = (this.tick || 0) + 1; const id = this.tick;
    if (this.par) for (const p of this.first) p.start();
    const poll = () => { if (id !== this.tick || this.lost || !this.ok || this.full) return; this._pump(); setTimeout(poll, this.isReady ? 30 : 8); }; setTimeout(poll, 0);
  }
  _swapGround() { const i = this.first.indexOf(this.pGround); if (i < 0 || this.pGround.started) { this.need(this.pSnow); return; } this.first[i] = this.pSnow; this.queue = this.queue.filter(p => p !== this.pSnow); this.queue.push(this.pGround); }
  _linked(p) { return !this.par || p.done || this.gl.getProgramParameter(p.p, this.par.COMPLETION_STATUS_KHR); }
  _pump() {
    const gl = this.gl; if (gl.isContextLost()) return;
    if (!this.isReady) {
      const t0 = performance.now(); let n = 0; for (const p of this.first) { if (!p.done && (this.par || performance.now() - t0 < 12)) { p.start(); if (this._linked(p)) p.finish(UNITS); } if (p.done) n++; }
      this.progress = Math.max(this.progress, n / (this.first.length + 1)); if (n < this.first.length) return;
      if (this.first.some(p => !p.ok)) { if (!gl.isContextLost()) { this.ok = false; this._res(false); } return; } this._start(); return;
    }
    // Later programs. With parallel compile three are always cooking; without it one at a time, with room to breathe in between.
    const now = performance.now(); if (now < (this.rest || 0)) return;
    for (let i = this.fly.length - 1; i >= 0; i--) { const p = this.fly[i]; if (!this._linked(p)) continue; this.fly.splice(i, 1); p.finish(UNITS); if (!this.par) { this.rest = performance.now() + Math.min(220, 24 + (performance.now() - now)); break; } }
    while (this.queue.length && this.fly.length < (this.par ? 3 : 1)) { const p = this.queue.shift(); if (p.done) continue; p.start(); this.fly.push(p); if (!this.par) this.rest = Math.max(this.rest || 0, now + 40); }
    if (!this.canGrow && GROW.every(k => this.byName.get(k).done)) { this.canGrow = true; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo[0]); this._early(); if (this._replay) { this._replay(); this._replay = null; } for (const w of this.waiting.splice(0)) this.addBloom(w[0], w[1]); }
    if (!this.queue.length && !this.fly.length) { this.full = true; try { this._warm(); } catch (e) { console.warn('afterglow: warm up', e); } }
  }
  _start() {
    if (this.isReady) return; const gl = this.gl; this.isReady = true;
    gl.disable(gl.CULL_FACE); gl.disable(gl.DITHER); gl.depthFunc(gl.LEQUAL);
    const one = (p, n, set) => { const t = new Target(gl, n, n, this.caps.LDR, { levels: levelsFor(n, n), wrap: gl.REPEAT, aniso: this.caps.aniso, maxAniso: 4 }); t.bind(); this.bindTex(0, this.black); const u = p.use(); set?.(u); gl.bindVertexArray(this.gVao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); return t; };
    this.bindTex(10, this.black); this.bindTex(0, this.black); this.noise = one(this.pNoise, 256); this.detail = one(this.pDetail, 512, u => gl.uniform1f(u.uSnow, 0)); this.detailSnow = one(this.pDetail, 512, u => gl.uniform1f(u.uSnow, 1));
    this._bakeLot(this.lot || DEF_LOT); this.progress = 1;
    this._res(true);
  }
  _restore() {
    if (!this.lost) return;
    const old = { f: this.flowers, m: this.meshes, b: this.blooms, r: this.ribbon }; this.lost = false; this._init();
    const f = this.flowers; for (const k of ['x', 'z', 'birth', 's', 'rot', 'seed', 'bx', 'bz', 'vx', 'vz', 'cr', 'cg', 'cb', 'lit', 'px', 'pz', 'sp', 'act', 'shed']) f[k] = old.f[k]; f.n = old.f.n; f.head = old.f.head; f.occ = old.f.occ;
    this.meshes.cache = old.m.cache; this.meshes.list = old.m.list; this.meshes.restore();
    const again = this._replay; this._replay = again && !old.b.log.length ? again : () => { this.ribbon.log = old.r.log; this.ribbon.logN = old.r.logN; this.ribbon.replay(); const L = old.b.log; for (const b of L) this.blooms.add(b, this.time, true); };
  }
  bindTex(unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }
  dispose() { this.canvas.removeEventListener('webglcontextlost', this._lost); this.canvas.removeEventListener('webglcontextrestored', this._back); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.ok = false; this.lost = true; }

  setQuality(q) { this.opts.quality = q; this.q = Q[q] || Q[this.auto]; this.level = 0; this.failed = 9; this._size(); }
  resize(w, h, dpr) { this.cssW = w; this.cssH = h; this.dpr = dpr || 1; this._size(); }
  _size() {
    if (!this.ok) return; const w = Math.max(2, Math.round(this.cssW * this.dpr)), h = Math.max(2, Math.round(this.cssH * this.dpr)); const cap = Math.min(1, Math.sqrt(this.q.px * 1.7 / (w * h)));
    const cw = Math.round(w * cap), ch = Math.round(h * cap); if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; } this.dirtySize = true;
  }
  _targets(W, H, opt) {
    const gl = this.gl, C = this.caps, ms = Math.min(opt.ms, C.samples), t = { w: W, h: H }; t.hdr = new Target(gl, W, H, C.COLOR, { depth: true, samples: ms });
    const rw = Math.max(8, Math.round(W / opt.rf)), rh = Math.max(8, Math.round(H / opt.rf)); t.refl = new Target(gl, rw, rh, C.COLOR, { depth: true }); t.sA = new Target(gl, rw >> 1, rh >> 1, C.COLOR); t.sB = new Target(gl, rw >> 1, rh >> 1, C.COLOR); t.chain = this.post.makeChain(W, H);
    t.dispose = () => { t.hdr.dispose(); t.refl.dispose(); t.sA.dispose(); t.sB.dispose(); t.chain.forEach(c => c.dispose()); }; return t;
  }
  _ensure() {
    if (!this.dirtySize && this.T) return; this.dirtySize = false; const cw = this.canvas.width, ch = this.canvas.height, k = Math.min(1, Math.sqrt(this.q.px / (cw * ch))) * LEVELS[this.level]; if (this.T) this.T.dispose();
    this.T = this._targets(Math.max(16, Math.round(cw * k)), Math.max(16, Math.round(ch * k)), { ms: this.level > 3 ? 0 : this.q.ms, rf: this.q.rf }); this.stats.scale = +(this.T.w / Math.max(1, this.cssW * this.dpr)).toFixed(3); this.stats.level = this.level;
  }

  // ---------- content ----------
  mesh(d) { return this.meshes ? this.meshes.get(d) : { id: 0, data: d }; }
  trailAt(h) { const t = this.pal.tr, x = Math.min(2.999, Math.max(0, h) * 3), i = Math.floor(x), f = x - i; return [0, 1, 2].map(k => t[i][k] * (1 - f) + t[i + 1][k] * f); }
  loadLot(lot) { this.lot = lot; this.waiting.length = 0; if (this.ok && lot.weather?.kind === 'snow') { if (this.isReady) this.need(this.pSnow); else this._swapGround(); } this.snow = lot.weather?.kind === 'snow'; const p = lot.pal; this.pal = { tr: p.trail, fl: p.flowers.map(unit) }; { const f = p.flowers, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), cool = c => [c[0] * 0.8, c[1] * 0.92, Math.min(1, c[2] * 1.5 + 0.12)]; this.pool = [f[0], f[1], f[2], p.trail[2], p.trail[1], mix(f[0], f[3], 0.2), f[1][2] > f[1][0] ? cool(f[1]) : mix(p.trail[1], p.trail[2], 0.35)].map(petal); } if (!this.ok) return; this.flowers.clear(); this.blooms.clear(); this.ribbon.clear(); this.parts.clear(); this.shocks.length = 0; this.lightGrid.fill(0); if (this.isReady && !this.lost) this._bakeLot(lot); }
  _bakeLot(lot) {
    const gl = this.gl, C = this.caps, hx = lot.half[0], hz = lot.half[1], W = (hx + MARGIN) * 2, H = (hz + MARGIN) * 2; this.rect = [-hx - MARGIN, -hz - MARGIN, W, H]; this.half = lot.half; this.P = lot.pal; this.snow = lot.weather?.kind === 'snow';
    const asp = Math.sqrt(W / H), cw = Math.round(this.q.cv * asp / 8) * 8, ch = Math.round(this.q.cv / asp / 8) * 8, sw = Math.round(256 * asp), sh = Math.round(256 / asp);
    for (const k of ['canvasT', 'canvasS', 'groundT', 'paint', 'g1a', 'g1', 'g2a', 'g2']) this[k]?.dispose();
    this.canvasT = new Target(gl, cw, ch, C.HALF, { levels: levelsFor(cw, ch), aniso: C.aniso, maxAniso: 4 }); this.canvasS = new Target(gl, sw, sh, C.HALF); this.paint = new Target(gl, sw, sh, C.COLOR);
    this.g1a = new Target(gl, sw >> 1, sh >> 1, C.COLOR); this.g1 = new Target(gl, sw >> 1, sh >> 1, C.COLOR); this.g2a = new Target(gl, sw >> 2, sh >> 2, C.COLOR); this.g2 = new Target(gl, sw >> 2, sh >> 2, C.COLOR);
    for (const t of [this.canvasT, this.canvasS, this.paint, this.g1, this.g2]) { t.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.bindTexture(gl.TEXTURE_2D, this.canvasT.tex); gl.generateMipmap(gl.TEXTURE_2D);
    // ground macro map
    const gw = Math.round(cw * (this.q.cv < 1500 ? 1 : 1)), gh = ch, cv = paintDecals(lot, this.rect, gw, gh), dt = tex(gl, gw, gh, C.LDR); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); cv.width = cv.height = 0;
    this.groundT = new Target(gl, gw, gh, C.LDR, { levels: levelsFor(gw, gh), aniso: C.aniso, maxAniso: 8 }); this.groundT.bind(); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); const u = this.pBake.use(); this.bindTex(0, dt); this.bindTex(10, this.noise.tex);
    gl.uniform4f(u.uRect, ...this.rect); gl.uniform4f(u.uHalfB, hx, hz, this.snow ? 1 : 0, lot.pal.puddle ?? 0.4); gl.uniform3f(u.uTone, ...lot.pal.asphalt); gl.uniform1f(u.uSeed, ((lot.id || 'a').charCodeAt(0) % 17) * 0.137); const pd = new Float32Array(160); (lot.puddles || []).slice(0, 40).forEach((p, i) => { pd[i * 4] = p.x; pd[i * 4 + 1] = p.z; pd[i * 4 + 2] = p.r; }); gl.uniform4fv(u.uPud, pd);
    gl.bindVertexArray(this.gVao); gl.drawArrays(gl.TRIANGLES, 0, 3); this.bindTex(0, this.groundT.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.deleteTexture(dt);
    if (this.skylineTex !== this.black) gl.deleteTexture(this.skylineTex); this.skylineTex = skylineTexture(gl, C, skylineCanvas(lot.skyline || 'town', rng((lot.skyline || 'town').length * 0.093))); this.sky.load(lot); this.canvasDirty = false; this.mipT = 0;
  }
  // draw into both the sharp and the small light canvas
  eachCanvas(fn) { this.canvasT.bind(); fn(); this.canvasS.bind(); fn(); this.canvasDirty = true; }
  _deposit(x, z, v) { const r = this.rect; if (!r) return; const i = Math.floor((x - r[0]) / r[2] * 64), j = Math.floor((z - r[1]) / r[3] * 64); if (i >= 0 && j >= 0 && i < 64 && j < 64) { const o = j * 64 + i; this.lightGrid[o] = Math.min(1, this.lightGrid[o] + v); } }
  lightAt(x, z) { const r = this.rect; if (!r) return 0; const i = Math.floor((x - r[0]) / r[2] * 64), j = Math.floor((z - r[1]) / r[3] * 64); return i >= 0 && j >= 0 && i < 64 && j < 64 ? this.lightGrid[j * 64 + i] : 0; }
  // o.instant: the bloom is already part of the lot (restoring a saved night). Returns the colour pair it chose; pass it back as b.pair to get the same bed.
  addBloom(b, o = {}) {
    if (!this.ok || !b?.poly || b.poly.length < 6) return -1; const inst = !!(o.instant || b.instant); if (this.lost || !this.canGrow) { if (this.waiting.length < 200) this.waiting.push([b, { instant: inst }]); return -1; }
    if (inst) this._early(); const info = this.blooms.add(b, this.time, inst); this.flowers.plant(info, b, inst ? this.time - 8 : this.time);
    const s = info.sol, d = s.data, sx = this.rect[2] / 64, sz = this.rect[3] / 64; for (let z = s.z0; z < s.z0 + s.hz * 2; z += sz) for (let x = s.x0; x < s.x0 + s.hx * 2; x += sx) { const i = Math.min(63, Math.floor((x - s.x0) / s.ex)), j = Math.min(63, Math.floor((z - s.z0) / s.ez)); if (d[(j * 64 + i) * 4 + 2] > 0) this._deposit(x, z, 0.7); }
    return info.pair;
  }
  addFlowers(xz, species, ci, delay) { if (this.ok) this.flowers.scatter(xz, species, ci, delay, this.time); }
  burst(kind, x, y, z, o) { if (this.ok) this.parts.burst(kind, x, y, z, o); }
  shockwave(x, z, o = {}) { if (this.shocks.length >= MAXS) this.shocks.shift(); this.shocks.push({ x, z, t: this.time, c: o.color || [1, 0.8, 0.5], v: o.speed || 16, k: o.strength ?? 1 }); }
  stampTrail(t, i0, i1) { if (this.ok && this.isReady && !this.lost) this.ribbon.bakeSeg(t, i0, i1, 0.62, 0.6); }
  project(x, y, z, out = {}) { const m = this.cam.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; out.x = (0.5 + 0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * this.cssW; out.y = (0.5 - 0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * this.cssH; out.on = w > 0 && out.x > 0 && out.y > 0 && out.x < this.cssW && out.y < this.cssH; return out; }

  // ---------- per-frame uniforms ----------
  _uniforms(S, cam, W, H, photo) {
    const d = this.fd, P = this.P, w = S.weather || {}, set = (o, a, b, c, e) => { d[o] = a; d[o + 1] = b; d[o + 2] = c; d[o + 3] = e; }, wind = w.wind || [0, 0];
    d.set(cam.vp, O.vp); set(O.cam, cam.x, cam.y, cam.z, this.time); set(O.right, ...cam.r, photo ? 1 : gardenGain(S.garden ?? 0.45)); set(O.up, ...cam.u, cam.aspect); set(O.fwd, ...cam.f, cam.tan);
    const r = this.rect; set(O.lot, r[0], r[1], 1 / r[2], 1 / r[3]); const fog = w.fog ?? this.lot?.weather?.fog ?? 0.2; set(O.half, this.half[0], this.half[1], fog, cam.dist * 1.12 + 3); const fz = w.freeze || 0, li = (w.lightning || 0) * (this.calm ? 0.25 : 1);
    set(O.sky0, ...P.sky0, photo ? 0 : w.rain || 0); set(O.sky1, ...P.sky1, w.snow || 0); set(O.fog, ...P.fog, fz); const br = photo ? 0.15 : Math.max(0, Math.min(2, S.bright ?? 1)) /* the print keeps true darks whatever the screen setting */, lift = br < 1 ? 0.58 + 0.42 * br : 1 + 0.8 * (br - 1), pa = photo ? 3.4 : (this.snow ? 3.7 : 8) * lift * (1 - 0.4 * Math.min(1, S.focus || 0)), a = [P.ambient[0] * pa, P.ambient[1] * pa, P.ambient[2] * pa], lb = li * 0.35; set(O.amb, a[0] + lb * 0.75, a[1] + lb * 0.88, a[2] + lb, li); set(O.asph, ...P.asphalt, P.puddle ?? 0.4);
    for (let i = 0; i < 4; i++) { set(O.tr + i * 4, ...this.pal.tr[i], 1); set(O.fl + i * 4, ...this.pal.fl[i], 1); } d[O.tr + 3] = S.wilt || 0;
    set(O.wind, wind[0], wind[1], this.fall, 1); const c = S.carPush; if (c) set(O.car, c.x, c.z, c.vx || 0, c.vz || 0); const h = S.headlight; if (h) set(O.head, h.x, h.z, Math.cos(h.h), Math.sin(h.h)); set(O.head2, h && !photo ? h.on : 0, S.focus || 0, OUTSIDE[this.lot?.skyline] || 0, S.screenLight || 0); set(O.view, W, H, 1 / W, 1 / H);
    // most relevant lamps, by reach and distance to what the camera looks at
    const L = S.lights || [], n = Math.min(S.nLights ?? L.length, L.length), pick = this.pick || (this.pick = []), tx = photo ? 0 : S.cam.tx, tz = photo ? 0 : S.cam.tz; pick.length = 0;
    for (let i = 0; i < n; i++) { const l = L[i], m = Math.max(l.r, l.g, l.b); if (m <= 0.004) continue; l._s = m * l.radius / (12 + Math.hypot(l.x - tx, l.z - tz)); let j = pick.length; if (j >= MAXL && pick[j - 1]._s >= l._s) continue; while (j > 0 && pick[j - 1]._s < l._s) j--; pick.splice(j, 0, l); if (pick.length > MAXL) pick.length = MAXL; }
    for (let i = 0; i < pick.length; i++) { const l = pick[i]; set(O.lp + i * 4, l.x, l.y, l.z, l.radius * REACH); set(O.lc + i * 4, l.r * LIGHT, l.g * LIGHT, l.b * LIGHT, 1); }
    let sn = 0; for (const s of this.shocks) { const ag = this.time - s.t, k = s.k * Math.exp(-ag * 2.6); set(O.sh + sn * 4, s.x, s.z, 0.4 + s.v * (1 - Math.exp(-ag * 1.5)) / 1.5, 0.13 + ag * 0.2); set(O.sc + sn * 4, s.c[0], s.c[1], s.c[2], k * 1.7); sn++; }
    set(O.n, pick.length, sn, this.rise, photo ? 1 : 0); set(O.misc, this.ripple, this.snow ? 1 : 0, 2 * cam.tan / H, this.calm ? 1 : 0);
    const mg = S.mistGlow, mn = mg && S.mist > 0 && !photo ? Math.min(S.nMistGlow ?? mg.length, mg.length, MAXG) : 0; for (let i = 0; i < mn; i++) set(O.mg + i * 4, mg[i].x, mg[i].z, mg[i].r || 3, mg[i].k ?? 1);
    set(O.mist, photo ? 0 : S.mist || 0, mn, lift, 0); const sp = S.spot; if (sp && sp.on > 0 && !photo) set(O.spot, sp.x, sp.z, sp.r || 5, sp.on); else set(O.spot, 0, 0, 1, 0);
    const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo[0]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    if (!this.snow) { // mirrored world for the reflection pass
      for (let i = 4; i < 8; i++) d[i] = -d[i]; d[O.cam + 1] *= -1; d[O.right + 1] *= -1; d[O.up + 1] *= -1; d[O.fwd + 1] *= -1; d[O.wind + 3] = -1; d[O.view] = this._rw; d[O.view + 1] = this._rh; d[O.view + 2] = 1 / this._rw; d[O.view + 3] = 1 / this._rh; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo[1]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    }
  }
  _worldTex() { this.bindTex(1, this.groundT.tex); this.bindTex(2, (this.snow ? this.detailSnow : this.detail).tex); this.bindTex(3, this.canvasT.tex); this.bindTex(4, this.g1.tex); this.bindTex(5, this.g2.tex); this.bindTex(9, this.skylineTex); this.bindTex(10, this.noise.tex); this.bindTex(13, this.paint.tex); }

  // one full picture into output framebuffer `out` (null = screen)
  _frame(S, cam, T, out, W, H, o) { this.FS = S;
    const gl = this.gl, st = this.stats, w = S.weather || {}, garden = o.photo ? 1 : gardenGain(S.garden ?? 0.45); this._rw = T.refl.w; this._rh = T.refl.h; this._uniforms(S, cam, T.w, T.h, !!o.photo);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo[0]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    if (this.canvasDirty && (this.wall - this.mipT > 0.4 || o.photo)) { this.mipT = this.wall; this.canvasDirty = false; this.bindTex(3, this.canvasT.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    // frame light map: everything glowing on or near the ground, then blurred twice
    this.bindTex(10, this.noise.tex); this.paint.bind(); this.post.tri(this.post.pB, this.canvasS.tex, 0, 0, garden * 1.7, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.ribbon.drawGlow(); this.blooms.drawGlow(); gl.disable(gl.BLEND);
    const B = this.post.pB, g1 = this.g1, g2 = this.g2; this.g1a.bind(); this.post.tri(B, this.paint.tex, 1 / g1.w, 0, 1, 0); gl.enable(gl.BLEND); this.parts.drawMap(); gl.disable(gl.BLEND); g1.bind(); /* lamps and fireflies join after the first blur: only paint on the ground hangs streaks */ this.post.tri(B, this.g1a.tex, 0, 1 / g1.h, 1, 0);
    this.g2a.bind(); this.post.tri(B, g1.tex, 1.4 / g2.w, 0, 1, 0); g2.bind(); this.post.tri(B, this.g2a.tex, 0, 1.4 / g2.h, 1, 0); this.g2a.bind(); this.post.tri(B, g2.tex, 1.7 / g2.w, 0, 1, 0); g2.bind(); this.post.tri(B, this.g2a.tex, 0, 1.7 / g2.h, 1, 0);
    this._worldTex(); const dep = () => { gl.enable(gl.DEPTH_TEST); gl.depthMask(true); };
    if (!this.snow) { // reflections
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo[1]); T.refl.bind(); dep(); gl.clear(gl.DEPTH_BUFFER_BIT); this.meshes.draw(true); this.flowers.draw(true); this.sky.draw(); gl.enable(gl.BLEND); gl.depthMask(false); this.blooms.drawWalls(); this.parts.drawGlows(true); gl.disable(gl.BLEND); gl.depthMask(true); T.refl.resolve(); gl.disable(gl.DEPTH_TEST);
      if (this.post.pS.ok) { T.sA.bind(); this.post.tri(this.post.pS, T.refl.tex, 0.006, 0.0105, 1, 0); T.sB.bind(); this.post.tri(this.post.pS, T.sA.tex, 0.012, 0.027, 1, 0); } gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo[0]); this.bindTex(6, T.refl.tex); this.bindTex(7, this.post.pS.ok ? T.sB.tex : this.black);
    } else { this.bindTex(6, this.black); this.bindTex(7, this.black); }
    // main scene
    T.hdr.bind(); dep(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); this.meshes.draw(false); this.flowers.draw(false);
    const gp = this.snow ? (this.pSnow.ok ? this.pSnow : this.pGround) : this.pGround.ok ? this.pGround : this.pSnow; if (!this.snow) this.need(this.pGround); gp.use(); gl.bindVertexArray(this.gVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); st.drawCalls++;
    gl.depthMask(false); if (this.meshes.shN && this.pShadow.ok) { gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.bindBuffer(gl.ARRAY_BUFFER, this.shB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.meshes.sh, 0, this.meshes.shN * 8); this.pShadow.use(); gl.bindVertexArray(this.shVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.meshes.shN); gl.disable(gl.BLEND); st.drawCalls++; }
    this.sky.draw(); gl.enable(gl.BLEND); gl.depthMask(false); this.blooms.draw(); this.ribbon.draw();
    if (!o.photo) { const low = Math.max(0, 1 - cam.y / 26), d = cam.dist, bx = cam.x + cam.f[0] * d * (0.62 - 0.1 * low), bz = cam.z + cam.f[2] * d * (0.62 - 0.1 * low), sz = Math.min(64, 2 * d * cam.tan * Math.max(1, cam.aspect) * 1.25 + 12); this._box = [bx, bz, sz, Math.min(24, 11 + cam.y * 0.28)]; this.parts.drawFall(w.rain || 0, w.snow || 0, this._box, this.q.rain * (1 - this.level * 0.12)); }
    this.parts.drawGlows(false); this.parts.drawBursts(); gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST); T.hdr.resolve();
    this.post.bloom(T.hdr, T.chain); gl.bindFramebuffer(gl.FRAMEBUFFER, out); gl.viewport(0, 0, W, H); this.post.final(T.hdr, T.chain, S, { w: W, h: H, sharp: T.w < W ? 0.5 : 0.22, ...o });
  }

  // Phones drop the context when the app is in the background, and the events that say so are not reliable. So look for ourselves:
  // come back when the context does, and if it never does, carry on with a fresh canvas laid right under the old one, which stays (invisible) so touch handlers keep working.
  _gone() {
    const now = performance.now(), gl = this.gl; if (now - (this._look || 0) < 400) return this.lost; const gap = now - (this._look || now); this._look = now;
    if (gl.isContextLost()) { if (!this.lost) this.lost = true; this.away = (this.away || 0) + Math.min(gap, 600); if (this.away > 2600 && this.canvas.parentNode) { this.away = 0; this._revive(); } } else { if (this.lost) this._restore(); this.away = 0; } return this.lost;
  }
  _revive() {
    const old = this.canvas, c = old.cloneNode(false), gl = createContext(c); if (!gl) return; old.removeEventListener('webglcontextlost', this._lost); old.removeEventListener('webglcontextrestored', this._back);
    c.style.opacity = ''; c.addEventListener('webglcontextlost', this._lost); c.addEventListener('webglcontextrestored', this._back); old.before(c); if (this._first && old !== this._first) old.remove(); else { this._first = old; old.style.opacity = '0'; } /* the first canvas stays on top, unseen, because the game listens for touches on it */ this.canvas = c; this.gl = gl; this.lost = true; this._restore(); this.dirtySize = true;
  }
  render(S, dt = 0.0167) {
    if (!this.ok || this._gone()) return; const gl = this.gl, t0 = performance.now(); this.S = S; const rdt = this._pt ? t0 - this._pt : 16.7; this._pt = t0; this.wall += Math.min(0.1, dt);
    if (!this.isReady) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); this.time = S.time; return; }
    this._adapt(rdt); this._ensure(); this.stats.drawCalls = 0; this.time = S.time; const w = S.weather || {}, fz = Math.min(1, w.freeze || 0), sn = this.snow || w.snow > 0;
    this.fall += dt * (sn ? 1.5 : 17) * (1 - fz); this.rise += dt * fz * 0.55; this.ripple += dt * (1 - fz) * 1.25; while (this.shocks.length && this.time - this.shocks[0].t > 3) this.shocks.shift(); if (this.shocks.length && this.shocks[0].t > this.time + 1) this.shocks.length = 0;
    cameraFrom(S.cam, this.T.w / this.T.h, this.cam); this._advance(S, dt, this.cam); this._frame(S, this.cam, this.T, null, this.canvas.width, this.canvas.height, {});
    this.stats.cpu += (performance.now() - t0 - this.stats.cpu) * 0.05; this.stats.flowers = this.flowers.n;
  }
  _advance(S, dt, cam) { this._worldTex(); const gl = this.gl; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo[0]); this._early(cam); this.ribbon.update(S); this.blooms.update(S.time); this.flowers.update(S, dt, cam); this.meshes.prepare(S, cam); this.parts.update(S, dt); }
  _early() { // bakes run before the frame uniforms are written: the lot rect and palette must already be right
    const d = this.fd, r = this.rect; d[O.cam + 3] = this.time; d[O.lot] = r[0]; d[O.lot + 1] = r[1]; d[O.lot + 2] = 1 / r[2]; d[O.lot + 3] = 1 / r[3]; for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { d[O.tr + i * 4 + k] = this.pal.tr[i][k]; d[O.fl + i * 4 + k] = this.pal.fl[i][k]; } const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo[0]); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
  }
  // step down fast when frames run long, step up slowly, remember what failed
  _adapt(ms) {
    if (ms > 120 || ms <= 0) return; this.stats.ms += (ms - this.stats.ms) * 0.06; if (!this.adaptive) return; const f = this.frames; f[this.fi++ % 48] = ms; if (this.fi < 48) return; if (--this.hold > 0) return; let slow = 0, sum = 0; for (let i = 0; i < 48; i++) { sum += f[i]; if (f[i] > 19.5) slow++; } const avg = sum / 48;
    if (this.level > 0 && !this.capped && avg > 31.5 && avg < 35.5 && this._was > 31.5 && this._was < 35.5) { this.capped = true; this.level = Math.max(0, this.level - 1 - (this.level > 2 ? 1 : 0)); this.hold = 90; this.fi = 0; this.dirtySize = true; return; }
    this._was = avg; if (this.capped) { if (avg < 24) this.capped = false; else if (avg < 40) return; }
    if ((avg > 18.4 && slow > 12) && this.level < LEVELS.length - 1) { this.failed = this.level; this.level++; this.hold = 60; this.upWait = (this.upWait || 300) * 2; this.fi = 0; this.dirtySize = true; }
    else if (this.level > 0 && slow < 2) { this.good = (this.good || 0) + 1; if (this.good > (this.upWait || 300) && this.level - 1 >= 0) { this.level--; this.good = 0; this.hold = 90; this.fi = 0; this.dirtySize = true; } } else this.good = 0;
  }
  // Draw every effect once, small, so nothing hitches on first use. It happens behind a running title, so it plays with its own flowers, blooms and canvases.
  _warm() {
    const gl = this.gl, C = this.caps, own = ['blooms', 'flowers', 'ribbon', 'parts', 'canvasT', 'canvasS', 'lightGrid', 'shocks', 'time', 'S', 'FS', 'snow', 'canvasDirty', 'mipT', 'waiting', 'cam'], keep = own.map(k => this[k]), sn = this.meshes.sN, sh = this.meshes.shN;
    const T = this._targets(64, 64, { ms: this.level > 3 ? 0 : this.q.ms, rf: 2 }), fb = new Target(gl, 64, 64, C.LDR), cT = new Target(gl, 64, 64, C.HALF, { levels: levelsFor(64, 64) }), cS = new Target(gl, 32, 32, C.HALF);
    try {
      this.canvasT = cT; this.canvasS = cS; for (const t of [cT, cS]) { t.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      this.lightGrid = new Float32Array(4096); this.shocks = []; this.waiting = []; this.time = 10; this.cam = newCam(); this.blooms = new Blooms(this); this.flowers = new Flowers(this); this.ribbon = new Ribbon(this); this.parts = new Particles(this);
      const poly = new Float32Array([2, 0, 1, 2, -1, 2, -2, 0, -1, -2, 1, -2]); this._early(); this.addBloom({ poly, cx: 0, cz: 0, area: 12, radius: 2, heat: 0.5, seed: 0.4, species: 'daisy', ox: 2, oz: 0, gold: true, power: 1 }); for (let i = 0; i < 6; i++) this.addFlowers([i - 3, 4], i, i, 0);
      for (const k of ['spark', 'petal', 'dust']) this.burst(k, 0, 1, 0, { n: 2 }); this.shockwave(0, 0, {});
      const tr = { n: 4, x: new Float32Array([0, 1, 2, 3]), z: new Float32Array(4), w: new Float32Array([1, 1, 1, 1]), heat: new Float32Array(4), a: new Float32Array([1, 1, 1, 1]), birth: new Float32Array([1, 2, 3, 4]) };
      const S = { time: 11, cam: { x: 0, y: 18, z: 14, tx: 0, ty: 0, tz: 0, fov: 40 }, items: this.S?.items || [], nItems: this.S?.nItems || 0, lights: [{ x: 1, y: 3, z: 0, r: 1, g: 1, b: 1, radius: 8 }], nLights: 1, headlight: { x: 0, z: 0, h: 0, on: 1 }, beam: { x: 0, y: 5, z: 0, angle: 0, on: 1 }, spot: { x: 0, z: 0, r: 3, on: 1 }, mist: 0.5, trail: tr, motes: { n: 1, x: [0], y: [1], z: [0], glow: [1] }, weather: { rain: 1, snow: 1, freeze: 0.5, fog: 0.3, wind: [0, 0] }, garden: 0.5, focus: 0 };
      const c = cameraFrom(S.cam, 1, newCam()); this.time = 11; for (const [snow, fo] of [[false, 0], [true, 1]]) { this.snow = snow; S.focus = fo; this._advance(S, 0.016, c); this._frame(S, c, T, fb.fb, 64, 64, {}); } this.snow = false; if (this.blooms.live[0]) this.blooms.bake(this.blooms.live[0], 0.5);
    } finally { own.forEach((k, i) => { this[k] = keep[i]; }); this.meshes.sN = sn; this.meshes.shN = sh; for (const t of [T, fb, cT, cS]) t.dispose(); if (this.S) this.meshes.prepare(this.S, this.cam); }
  }

  // ---------- the photograph ----------
  async photo(size = 1600, o = {}) {
    if (!this.ok || this.lost || !this.isReady || !this.S) return null; const gl = this.gl, S0 = this.S, hx = this.half[0] + 1.5, hz = this.half[1] + 1.5; let W, H, sx = 0, sz = 0, span;
    if (o.span) { W = H = size; sx = o.x || 0; sz = o.z || 0; span = o.span; } else { const a = hx / hz; W = a >= 1 ? size : Math.round(size * a); H = a >= 1 ? Math.round(size / a) : size; span = hz * 2; }
    W &= ~1; H &= ~1; const fov = 9, y = span / 2 / Math.tan(fov * Math.PI / 360), S = { ...S0, cam: { x: sx, y, z: sz, tx: sx, ty: 0, tz: sz, fov, roll: 0 }, garden: 1, flash: 0, fade: 0, focus: 0, exposure: 1, sat: 1, vignette: 0.7, weather: { ...S0.weather, rain: 0, snow: 0, lightning: 0, freeze: 0 } };
    const cam = cameraFrom(S.cam, W / H, newCam(), y * 0.8, y * 1.2), T = this._targets(W, H, { ms: this.q === Q.high ? 4 : 2, rf: this.q === Q.high ? 2 : 3 }), out = new Target(gl, W, H, this.caps.LDR), keep = this.cam;
    this.flowers.update(S, 0, cam); this.meshes.prepare(S, cam); this._frame(S, cam, T, out.fb, W, H, { photo: true, grain: 0.022, bloom: 0.15, gain: 1.08 }); this.cam = keep;
    // read back without stalling when the driver plays along, plainly when it does not
    const px = new Uint8Array(W * H * 4), blank = () => { for (let i = 0; i < px.length; i += 4 * 997) if (px[i] | px[i + 1] | px[i + 2]) return false; return true; };
    const pb = gl.createBuffer(); let sync = null; try { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0); sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } finally { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); } T.dispose();
    const t0 = performance.now(); let got = false; while (sync && performance.now() - t0 < 1500) { if (this.gl !== gl || gl.isContextLost()) return null; const s = gl.clientWaitSync(sync, 0, 0); if (s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED) { got = true; break; } if (s === gl.WAIT_FAILED) break; await new Promise(r => setTimeout(r, 6)); }
    if (sync) gl.deleteSync(sync); if (got) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); }
    if (!got || blank()) { gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.deleteBuffer(pb); out.dispose(); if (gl.isContextLost()) return null;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), row = W * 4; for (let j = 0; j < H; j++) im.data.set(px.subarray((H - 1 - j) * row, (H - j) * row), j * row); g.putImageData(im, 0, 0);
    const flat = () => { try { const u = c.toDataURL('image/jpeg', 0.92), bin = atob(u.slice(u.indexOf(',') + 1)), a = new Uint8Array(bin.length); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i); return a.length ? new Blob([a], { type: 'image/jpeg' }) : null; } catch { return null; } };
    return new Promise(r => { let done = false; const end = b => { if (!done) { done = true; r(b || flat()); } }; setTimeout(end, 4000, null); try { c.toBlob(end, 'image/jpeg', 0.92); } catch { end(null); } });
  }
}
