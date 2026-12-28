// The renderer: raw WebGL2. Cloth fields go up as textures, a small lawn-light pass finds shadow and shade, then blades, flowers, Nod.
import { W, L, CELL, NX, NZ, N, X0, Z0, BALL_R, CUP_R, WATER_Y, clamp, mix, smooth, sample, noise2 } from './world.js';
import { program, finish, texture, vao, buffer } from './gl.js';
import * as S from './shaders.js';
import * as M from './meshes.js';
import { lightAt, blendLight } from './light.js';
import * as type from './type.js';

const LEVELS = [ // blades on screen, device pixels per css pixel, msaa samples, light map size, shadow steps
  { blades: 26000, dpr: 1, msaa: 2, light: [168, 240], steps: 10 },
  { blades: 46000, dpr: 1.35, msaa: 2, light: [224, 320], steps: 12 },
  { blades: 78000, dpr: 1.7, msaa: 4, light: [252, 360], steps: 14 },
  { blades: 125000, dpr: 2, msaa: 4, light: [280, 400], steps: 16 },
  { blades: 210000, dpr: 2, msaa: 4, light: [420, 600], steps: 20 },
];
const CAPS = [[0.72, 0.13, 0.08, 0.86, 0.27, 0.13], [0.78, 0.36, 0.1, 0.93, 0.56, 0.2], [0.62, 0.17, 0.24, 0.82, 0.36, 0.38]], DOORS = [[0.16, 0.36, 0.38], [0.6, 0.2, 0.13], [0.62, 0.44, 0.12]];
const PART_MAX = 420, OCC = 28, GLOW = 12, WPX = 64, FIELDS = NX * NZ * 4;
const SLOT = Object.fromEntries(S.FRAME_VECS.map((n, i) => [n, 16 + i * 4]));

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.time = 0; this.course = null; this.stats = { fps: 60, ms: 16.7, level: 0, blades: 0, dpr: 1, tiles: 0 };
    const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches; this.level = coarse ? 2 : 3; this.locked = false; this.ceiling = LEVELS.length - 1; this.slowN = 0; this.fastN = 0; this.lastNow = 0; this.settle = 60; this.ema = 16; this.failAt = -1; this.failT = 0; this.capped = false; this.dropped = null;
    this.dens = 0.4; this.lamps = 0; this.light = lightAt(0.6); this.from = lightAt(0.6); this.goal = lightAt(0.6); this.lt = 1;
    this.fd = new Float32Array(16 + S.FRAME_VECS.length * 4); this.f0 = new Float32Array(FIELDS); this.f1 = new Float32Array(FIELDS); this.extra = new Float32Array(N); this.mound = new Float32Array(N);
    this.occ = new Float32Array(OCC * 4); this.glow = new Float32Array(GLOW * 4); this.glowC = new Float32Array(GLOW * 4); this.rings = new Float32Array(32); this.ringN = 0;
    this.pd = new Float32Array(PART_MAX * 10); this.parts = Array.from({ length: 260 }, () => ({ k: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, a: 0, r: 0, w: 0, t: 0, life: 0, cr: 0, cg: 0, cb: 0, g: 0, d: 0, sway: 0 })); this.partI = 0;
    this.tiles = new Float32Array(4096); this.model = new Float32Array(16); this.rot = new Float32Array(9); this.wind = [1, 0]; this.seed = 1; this.zT = 0; this.bx = 0; this.bz = 0; this.bt = 0; this.bOn = 0;
    this.threads = [0, 1, 2].map(() => ({ id: null, ax: 0, az: 0, x: 0, z: 0, T: 0, w: 0, on: false, slip: false })); this.grabU = new Float32Array(12); this.grabT = new Float32Array(12); this.homeK = 0; this.tufts = []; this.bushes = []; this.shroomS = []; this.puffT = []; this.snailA = []; this.box = [0, 0, 1, 1]; this.wordsYaw = -1; this.dead = false; this.flies = Array.from({ length: 7 }, (_, i) => ({ a: i * 2.4, x: 0, z: 0 })); this.pathP = new Float32Array(48); this.pathD = new Float32Array(96); this.pathN = 0; this.pathA = 0; this.pathK = 0; this.season = 0; this.calm = false; this.cx = 0; this.cz = 0; this.ct = 0; this.sim = null;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.dead = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.dead = false; this._init(); this.resize(); if (this.course) this.setCourse(this.course, this.opt); });
    this.stats.level = this.level; this._init(); this.resize();
  }
  /** Set to a level 0..4 to pin it, or null to let it find its own. */
  set quality(q) { if (q == null) { this.locked = false; return; } this.locked = true; this._level(clamp(q | 0, 0, LEVELS.length - 1)); this.dens = -1; }
  get quality() { return this.level; }

  _init() {
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('This game needs WebGL2');
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.r11 = !!gl.getExtension('EXT_color_buffer_float'); gl.getExtension('KHR_parallel_shader_compile');
    const P = this.P = {}, make = (n, v, f) => { P[n] = program(gl, v, f, n); }; make('grass', S.grassVS, S.flatFS); make('ground', S.groundVS, S.groundFS); make('decor', S.decorVS, S.flatFS); make('light', S.quadVS, S.lightFS); make('water', S.waterVS, S.waterFS); make('thread', S.threadVS, S.threadFS); make('prop', S.propVS, S.propFS); make('puff', S.puffVS, S.puffFS); make('nod', S.nodVS, S.nodFS); make('part', S.partVS, S.partFS); make('down', S.quadVS, S.downFS); make('blur', S.quadVS, S.blurFS); make('post', S.quadVS, S.postFS);
    const done = Object.values(P).map((q) => finish(gl, q, 'Frame')); for (const f of done) f();
    const unit = { uF0: 0, uF1: 1, uS: 2, uM: 3, uL0: 4, uL1: 5, uW: 6, uN: 7, uT: 8, uT2: 9, uT3: 10 }; for (const q of Object.values(P)) { gl.useProgram(q.p); for (const k in unit) if (q.u[k]) gl.uniform1i(q.u[k], unit[k]); }
    this.ubo = buffer(gl, this.fd.byteLength, gl.DYNAMIC_DRAW, gl.UNIFORM_BUFFER); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    const half = { w: NX, h: NZ, internal: gl.RGBA16F, format: gl.RGBA, type: gl.FLOAT };
    this.tF0 = texture(gl, half); this.tF1 = texture(gl, half); this.tS = texture(gl, half); this.tM = texture(gl, { w: NX, h: NZ, internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE });
    this.tN = texture(gl, { w: 256, h: 256, internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: (this._noise ||= M.noiseTile(256)), wrap: gl.REPEAT, mips: true }); this.tW = texture(gl, { w: 1, h: 1, internal: gl.R8, format: gl.RED, type: gl.UNSIGNED_BYTE, data: new Uint8Array(1) });
    // geometry
    const E = gl.ELEMENT_ARRAY_BUFFER, F = gl.FLOAT, US = gl.UNSIGNED_SHORT; const t = (this._tile ||= M.bladeTile()), tb = buffer(gl, t.v); this.tileBuf = buffer(gl, this.tiles.byteLength, gl.DYNAMIC_DRAW);
    this.vGrass = vao(gl, [[0, 4, US, true, 12, 0, 0, tb], [1, 2, US, true, 12, 8, 0, tb], [2, 2, F, false, 8, 0, 1, this.tileBuf]], buffer(gl, t.ix, gl.STATIC_DRAW, E));
    const g = (this._ground ||= M.groundGrid()), gb = buffer(gl, g.v); this.vGround = vao(gl, [[0, 2, F, false, 8, 0, 0, gb]], buffer(gl, g.ix, gl.STATIC_DRAW, E)); this.groundN = g.ix.length;
    this.solids = {}; for (const [k, m] of Object.entries((this._solidGeo ||= { ...M.propMeshes(), sphere: M.sphere(56, 40) }))) { const b = buffer(gl, m.v); this.solids[k] = { v: vao(gl, [[0, 3, F, false, 32, 0, 0, b], [1, 3, F, false, 32, 12, 0, b], [2, 2, F, false, 32, 24, 0, b]], buffer(gl, m.ix, gl.STATIC_DRAW, E)), n: m.ix.length }; }
    this.decor = {}; for (const [k, m] of Object.entries((this._decor ||= M.decorMeshes()))) { const b = buffer(gl, m.v), ib = gl.createBuffer(); this.decor[k] = { ib, n: m.ix.length, count: 0, v: vao(gl, [[0, 3, F, false, 32, 0, 0, b], [1, 3, F, false, 32, 12, 0, b], [2, 4, F, false, 48, 0, 1, ib], [3, 4, F, false, 48, 16, 1, ib], [4, 4, F, false, 48, 32, 1, ib]], buffer(gl, m.ix, gl.STATIC_DRAW, E)) }; }
    const th = (this._thread ||= [M.threadMesh(9, 7), M.threadMesh(72, 7)]); this.hemBuf = gl.createBuffer(); this.hemN = 0; const hb = buffer(gl, th[0].v), sb = buffer(gl, th[1].v); this.vHem = vao(gl, [[0, 2, F, false, 8, 0, 0, hb], [1, 4, F, false, 16, 0, 1, this.hemBuf]], buffer(gl, th[0].ix, gl.STATIC_DRAW, E)); this.vSlack = vao(gl, [[0, 2, F, false, 8, 0, 0, sb]], buffer(gl, th[1].ix, gl.STATIC_DRAW, E)); this.hemI = th[0].ix.length; this.slackI = th[1].ix.length; this.pathBuf = buffer(gl, this.pathD.byteLength, gl.DYNAMIC_DRAW); this.vPath = vao(gl, [[0, 2, F, false, 8, 0, 0, hb], [1, 4, F, false, 16, 0, 1, this.pathBuf]], buffer(gl, th[0].ix, gl.STATIC_DRAW, E));
    { const m = this._decor.daisy, b = buffer(gl, m.v), ib = this.tuftBuf = gl.createBuffer(); this.vTuft = vao(gl, [[0, 3, F, false, 32, 0, 0, b], [1, 3, F, false, 32, 12, 0, b], [2, 4, F, false, 48, 0, 1, ib], [3, 4, F, false, 48, 16, 1, ib], [4, 4, F, false, 48, 32, 1, ib]], buffer(gl, m.ix, gl.STATIC_DRAW, E)); this.tuftI = m.ix.length; }
    const pf = (this._puff ||= M.puffMesh(170)), pb = buffer(gl, pf.v); this.vPuff = vao(gl, [[0, 4, F, false, 32, 0, 0, pb], [1, 4, F, false, 32, 16, 0, pb]], buffer(gl, pf.ix, gl.STATIC_DRAW, E)); this.puffN = pf.ix.length;
    const q = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), q01 = buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); this.partBuf = buffer(gl, this.pd.byteLength, gl.DYNAMIC_DRAW);
    this.vPart = vao(gl, [[0, 2, F, false, 8, 0, 0, q], [1, 4, F, false, 40, 0, 1, this.partBuf], [2, 4, F, false, 40, 16, 1, this.partBuf], [3, 2, F, false, 40, 32, 1, this.partBuf]]); this.vWater = vao(gl, [[0, 2, F, false, 8, 0, 0, q01]]); this.vNone = gl.createVertexArray();
    this.rt = null; this.lrt = null; this.pw = this.ph = 0; this.f0.fill(NaN); gl.disable(gl.DITHER);
  }

  // ---- render targets ----
  _free(o) { if (!o) return; const gl = this.gl; for (const f of o.fb) gl.deleteFramebuffer(f); for (const t of o.tx) gl.deleteTexture(t); for (const r of o.rb) gl.deleteRenderbuffer(r); }
  _targets() {
    const gl = this.gl, Lv = LEVELS[this.level], w = this.pw, h = this.ph; this._free(this.rt); if (!w || !h) return;
    const [inf, fmt, ty] = this.r11 ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : this.hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    const o = { fb: [], tx: [], rb: [] }, fbo = (tex) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); o.fb.push(f); return f; }, tex = (w, h) => { const t = texture(gl, { w, h, internal: inf, format: fmt, type: ty }); o.tx.push(t); return t; };
    gl.activeTexture(gl.TEXTURE15); o.scene = tex(w, h); o.sceneF = fbo(o.scene); const max = gl.getInternalformatParameter(gl.RENDERBUFFER, inf, gl.SAMPLES)?.[0] || 0, n = Math.min(Lv.msaa, max);
    o.ms = gl.createFramebuffer(); o.fb.push(o.ms); gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms); const rb = (f) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); o.rb.push(r); return r; };
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb(inf)); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24));
    const qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2), ew = Math.max(2, w >> 3), eh = Math.max(2, h >> 3); o.q = [qw, qh]; o.e = [ew, eh];
    o.a = tex(qw, qh); o.aF = fbo(o.a); o.b = tex(qw, qh); o.bF = fbo(o.b); o.c = tex(ew, eh); o.cF = fbo(o.c); o.d = tex(ew, eh); o.dF = fbo(o.d); this.rt = o;
    this._free(this.lrt); const l = { fb: [], tx: [], rb: [], w: Lv.light[0], h: Lv.light[1] }, [li, lt] = this.hdr ? [gl.RGBA16F, gl.HALF_FLOAT] : [gl.RGBA8, gl.UNSIGNED_BYTE], lt0 = () => { const t = texture(gl, { w: l.w, h: l.h, internal: li, format: gl.RGBA, type: lt }); l.tx.push(t); return t; };
    l.t0 = lt0(); l.t1 = lt0(); l.f = gl.createFramebuffer(); l.fb.push(l.f); gl.bindFramebuffer(gl.FRAMEBUFFER, l.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, l.t0, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, l.t1, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); this.lrt = l; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  resize() {
    const c = this.canvas, w = c.clientWidth || globalThis.innerWidth, h = c.clientHeight || globalThis.innerHeight, d = Math.min(globalThis.devicePixelRatio || 1, LEVELS[this.level].dpr), cap = Math.min(1, Math.sqrt(6.2e6 / (w * h * d * d)));
    const pw = Math.max(2, Math.round(w * d * cap)), ph = Math.max(2, Math.round(h * d * cap)); this.stats.dpr = d * cap; if (pw === this.pw && ph === this.ph && this.rt) return;
    this.pw = pw; this.ph = ph; c.width = pw; c.height = ph; this._targets(); this.settle = 40;
  }
  _level(l) { if (l === this.level && this.rt) return; this.level = l; this.stats.level = l; this.pw = 0; this.resize(); this.settle = 90; }
  _adapt() { // drop quickly, climb slowly, and remember what was too much
    const now = performance.now(), ms = now - this.lastNow; this.lastNow = now; if (ms > 250 || ms <= 0) { this.settle = Math.max(this.settle, 20); return; }
    this.ema += (ms - this.ema) * 0.05; this.stats.ms = this.ema; this.stats.fps = 1000 / this.ema; if (this.locked) return; if (this.settle > 0) { this.settle--; if (!this.dropped && !this.capped) this.ema = Math.min(this.ema, 17); return; }
    const cap = this.capped, slow = cap ? 37 : 20.5, fast = cap ? 34.6 : 17.4, start = cap ? 33.3 : 16.7;
    if (this.dropped && !cap) { // a phone saving power runs at a steady 30: fewer blades change nothing, so give them back
      const d = this.dropped; if (this.ema > 31.5 && this.ema < 35 && Math.abs(this.ema - d.ms) < 2) { if (++d.n > 40) { this.capped = true; this.dropped = null; this._level(d.level); this.slowN = 0; return; } } else if (this.ema < 28) this.dropped = null;
    }
    if (this.ema > slow) { this.slowN = Math.min(60, this.slowN + 1); this.fastN = 0; } else { this.slowN = Math.max(0, this.slowN - 2); if (this.ema < fast) this.fastN++; else this.fastN = 0; }
    if (this.slowN > 45 && this.level > 0) { this.failT = now + (this.failAt === this.level ? 6e5 : 6e4); this.failAt = this.level; this.dropped ||= { level: this.level, ms: this.ema, n: 0 }; this._level(this.level - (this.ema > slow * 1.7 && this.level > 1 ? 2 : 1)); this.slowN = 0; this.ema = start; }
    else if (this.fastN > 420 && !this.slowN && this.level < this.ceiling && !(this.failAt > 0 && this.level + 1 >= this.failAt && now < this.failT)) { this.fastN = 0; this._level(this.level + 1); }
  }

  // ---- a new hole ----
  setCourse(course, opt = {}) {
    this.course = course; this.opt = opt; const gl = this.gl, def = course.def, wide = (globalThis.innerWidth || 1) > (globalThis.innerHeight || 2); this.yaw = wide ? Math.PI / 2 : 0;
    this.seed = Math.abs(Math.round((def.cup[0] * 37 + def.cup[1] * 13 + def.tee[0] * 7 + def.tee[1]) * 10)) + 1; this.hasCup = Math.abs(def.cup[1]) < 15.5;
    const L = lightAt(opt.t ?? 0.4, !!opt.dream, opt.season); this.season = L.season || 0; blendLight(this.from, this.light, this.light, 0); this.goal = L; this.lt = this.fresh === undefined ? 1 : 0; this.fresh = false; if (this.lt === 1) blendLight(this.light, L, L, 0);
    this._lawn(); this._words(); this._plant();
    this.shroomS = (def.shrooms || []).map(() => ({ s: 0, v: 0 })); this.puffT = (def.puffs || []).map(() => -1); this.snailA = (def.snails || []).map(() => 0); this.bOn = 0; this.homeK = 0; for (const t of this.threads) { t.on = false; t.w = 0; t.T = 0; } this.rings.fill(0); for (const p of this.parts) p.life = 0;
    const w = this.box; w[0] = w[1] = 99; w[2] = w[3] = -99; for (const p of def.ponds || []) for (const [x, z, r] of p) { w[0] = Math.min(w[0], x - r - 1); w[1] = Math.min(w[1], z - r - 1); w[2] = Math.max(w[2], x + r + 1); w[3] = Math.max(w[3], z + r + 1); }
    this.f0.fill(NaN); this.f1.fill(NaN);
  }
  _lawn() { // the things that never move
    const c = this.course, def = c.def, gl = this.gl, s = new Float32Array(FIELDS), m = new Uint8Array(FIELDS), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); this.mound.fill(0);
    const hills = (def.burrows || []).flatMap(([a, b, x, z]) => [[a, b], [x, z]]).map(([x, z]) => [x - sy * 0.74, z - cy * 0.74]); // each burrow door sits in its own little mound, facing us
    // the banks are padded: buttoned down in a staggered grid, a daisy for each button; a few clipped bushes further out
    const r = M.rng(this.seed + 77), F = (x, z) => sample(c.fair, x, z), WA = (x, z) => sample(c.water, x, z); this.tufts = []; this.bushes = [];
    const cand = []; for (let i = 0; i < 260; i++) { const x = (r() * 2 - 1) * 9.4, z = (r() * 2 - 1) * 14.5, f = F(x, z); if (f > 1.45 && WA(x, z) > 1) cand.push([x, z, clamp(0.4 + (f - 1.45) * 0.24 + r() * 0.14, 0.4, 0.95)]); } for (const b of cand) if (this.bushes.length < 13 && !this.bushes.some((o) => Math.hypot(o[0] - b[0], o[1] - b[1]) < 2.7)) this.bushes.push(b);
    for (let a = -13; a <= 13; a++) for (let b = -10; b <= 10; b++) { const x = (b + (a & 1) * 0.5) * 1.7 + (r() - 0.5) * 0.25, z = a * 1.47 + (r() - 0.5) * 0.25, f = F(x, z), u = r(); if (f < 0.95 || WA(x, z) < 0.9 || Math.abs(x) > 14 || Math.abs(z) > 19 || this.bushes.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2] + 0.35) || hills.some((o) => Math.hypot(o[0] - x, o[1] - z) < 1.1)) continue; this.tufts.push({ x, z, open: 1, col: u < 0.6 ? [0.95, 0.92, 0.85] : u < 0.82 ? [0.96, 0.66, 0.7] : [0.7, 0.66, 0.95], s: 0.21 + r() * 0.06, r: r() }); }
    this.tuftD = new Float32Array(this.tufts.length * 12); this.tufts.forEach((t, i) => this.tuftD.set([t.x, t.z, t.s, t.r, t.col[0], t.col[1], t.col[2], 0.46, 0.9, 0.56, 0.08, 4], i * 12)); this.tuftUp = true;
    for (let j = 0, n = 0; j < NZ; j++) for (let i = 0; i < NX; i++, n++) {
      const x = X0 + i * CELL, z = Z0 + j * CELL, k = n * 4, f = c.fair[n];
      s[k] = f; s[k + 1] = c.water[n]; const door = hills.some(([hx, hz]) => Math.hypot(x - hx - sy * 0.62, z - hz - cy * 0.62) < 0.42); s[k + 2] = door ? -2 : clamp(noise2(x * 0.8 + 31, z * 0.8) * 0.65 + noise2(x * 2.3, z * 2.3 + 11) * 0.45, -1, 1); s[k + 3] = this.hasCup ? Math.min(20, Math.hypot(x - def.cup[0], z - def.cup[1])) : 20;
      for (let q = 0; q < 4; q++) m[k + q] = c.mat[k + q] * 255;
      let mo = 0; for (const [hx, hz] of hills) { const d = Math.hypot(x - hx, z - hz); if (d < 1.1) mo = Math.max(mo, 0.74 * (1 - smooth(0.12, 0.98, d))); } if (f > 0.4) { let t = 9; for (const q of this.tufts) { const dx = Math.abs(q.x - x); if (dx < 1) { const d = Math.hypot(dx, q.z - z); if (d < t) t = d; } } mo += (0.21 * smooth(0, 0.8, t) - 0.13) * smooth(0.45, 1.1, f) * smooth(0.4, 1, c.water[n]); } this.mound[n] = mo;
      this.extra[n] = (0.26 * smooth(-0.05, 0.12, f) + 0.26 * smooth(0.3, 2.4, f)) * smooth(-0.1, 0.4, c.water[n]) + c.mat[k + 2] * 0.36;
    }
    const dash = M.hem(c.fair, 0.3, NX, NZ, X0, Z0, CELL, (x, z) => WA(x, z) < 0.45 || Math.abs(x) > 9.7 || Math.abs(z) > 15.7 || hills.some((o) => Math.hypot(o[0] - x, o[1] - z) < 0.95)); this.hemN = dash.length / 4; gl.bindBuffer(gl.ARRAY_BUFFER, this.hemBuf); gl.bufferData(gl.ARRAY_BUFFER, dash, gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tS); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NZ, gl.RGBA, gl.FLOAT, s); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.tM); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NX, NZ, gl.RGBA, gl.UNSIGNED_BYTE, m);
  }
  _slopes(g) { // green channel: how far to quiet the stripes. red: arrows, shaved like the letters, each pointing the way he will roll
    const { base, fair } = this.course, def = this.course.def, e = 0.35, grad = (x, z) => [(sample(base, x - e, z) - sample(base, x + e, z)) / (2 * e), (sample(base, x, z - e) - sample(base, x, z + e)) / (2 * e)];
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let z = -10; z < 10; z += 0.25) for (let x = -5; x < 5; x += 0.25) { if (sample(fair, x, z) > 0.2) continue; const v = smooth(0.05, 0.12, Math.hypot(...grad(x, z))); if (v > 0.02) { g.fillStyle = `rgb(0,${Math.round(v * 255)},0)`; g.fillRect((x - 0.125 - X0) * WPX, (z - 0.125 - Z0) * WPX, Math.ceil(0.25 * WPX), Math.ceil(0.25 * WPX)); } }
    const put = [], busy = [[...def.tee, 0.75], [...def.cup, 1.25], ...(def.puffs || []).map((p) => [...p, 0.55]), ...(def.shrooms || []).map(([x, z, r]) => [x, z, r + 0.45]), ...(def.stones || []).map(([x, z, r]) => [x, z, r + 0.45])]; if (this.num) busy.push([this.num[0], this.num[1], 0.85]);
    g.strokeStyle = '#f00'; g.lineWidth = 0.1 * WPX;
    for (let z = 9.4; z > -9.4; z -= 0.15) for (let x = -4.6; x < 4.6; x += 0.15) {
      if (sample(fair, x, z) > -0.42) continue; const [a, b] = grad(x, z), s = Math.hypot(a, b); if (s < 0.115 || busy.some(([p, q, r]) => Math.hypot(x - p, z - q) < r) || put.some(([p, q]) => Math.hypot(x - p, z - q) < 1.02)) continue; put.push([x, z]);
      const u = a / s, w = b / s, k = 0.17 + Math.min(0.1, (s - 0.115) * 0.7), P = (f, r) => [(x + u * f - w * r - X0) * WPX, (z + w * f + u * r - Z0) * WPX];
      for (const o of [-0.13, 0.13]) { g.beginPath(); g.moveTo(...P(o - k * 0.7, -k)); g.lineTo(...P(o + k * 0.35, 0)); g.lineTo(...P(o - k * 0.7, k)); g.stroke(); }
    }
    g.restore();
  }
  _words() { // letters mown into the lawn, turned to face the viewer
    const gl = this.gl, def = this.course.def, list = [...(this.opt.words || [])], cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); this.wordsYaw = this.yaw; this.num = null;
    if (this.opt.hole != null) { // the number, big and quiet, beside the tee
      const [tx, tz] = def.tee, hw = String(this.opt.hole).length > 1 ? 0.92 : 0.5; let best = null; const bad = [...(def.stones || []), ...(def.shrooms || []), ...(def.burrows || []).flatMap(([a, b, c, d]) => [[a - sy * 0.6, b - cy * 0.6, 0.9], [c - sy * 0.6, d - cy * 0.6, 0.9]]), ...(def.puffs || []).map(([x, z]) => [x, z, 0.3])];
      for (let r = -3.4; r <= 3.4; r += 0.2) for (let f = -1.7; f <= 3.3; f += 0.2) { // a quiet spot in the rough if there is one, else on the open fairway
        const x = tx + cy * r + sy * -f, z = tz - sy * r - cy * f, d = Math.hypot(r, f); if (Math.hypot(Math.max(0, Math.abs(r) - hw), Math.max(0, Math.abs(f) - 0.65)) < 0.45) continue; let lo = 9, hi = -9, q = Math.abs(d - 1.9) * 0.5 + Math.abs(f) * 0.3;
        for (const [a, b] of [[-hw, -0.65], [hw, -0.65], [-hw, 0.65], [hw, 0.65], [-hw, 0], [hw, 0], [0, 0]]) { const X = x + cy * a + sy * b, Z = z - sy * a + cy * b, v = sample(this.course.fair, X, Z); lo = Math.min(lo, v); hi = Math.max(hi, v); if (sample(this.course.water, X, Z) < 0.4) q += 3; if (Math.abs(X) > 4.55 || Z > 10.2 || Z < -10.4) q += 1.5; const i = clamp(Math.round((X - X0) / CELL), 0, NX - 1), j = clamp(Math.round((Z - Z0) / CELL), 0, NZ - 1), n = (j * NX + i) * 4; for (let k = 0; k < 4; k++) q += this.course.mat[n + k]; }
        if (lo < 0.1 && hi > -0.12) q += 4 + 2 * Math.min(hi, -lo); for (const [ox, oz, or] of bad) if (Math.hypot(x - ox, z - oz) < or + 0.8) q += 3; if (!best || q < best.q) best = { q, x, z }; }
      this.num = [best.x, best.z, hw + 0.1];
      list.push({ text: String(this.opt.hole), x: best.x, z: best.z, size: 1.5, weight: 600 });
    }
    const cv = (this._cv ||= document.createElement('canvas')), g = cv.getContext('2d', { willReadFrequently: false }); cv.width = W * WPX; cv.height = 32 * WPX; g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; const box = (this.course.wordBox = []);
    for (const w0 of list) {
      const w = { ...w0 }; if (type?.layout) { const most = this.yaw ? 17 : 8.1, ww = type.layout(w.text, { size: 100, weight: w.weight || 700 }).width / 100 * w.size; if (ww > most) w.size *= most / ww; }
      const size = w.size * WPX; g.save(); g.translate((w.x - X0) * WPX, (w.z - Z0) * WPX); g.rotate(-this.yaw); let width;
      if (type?.glyphPath) { const p = type.glyphPath(w.text, { size, align: 'center', weight: w.weight || 700 }); g.translate(0, size * 0.36); g.lineWidth = p.strokeWidth; g.stroke(p.path); width = p.width / WPX; }
      else { g.font = `700 ${size * 1.2}px Georgia, serif`; g.textAlign = 'center'; g.fillText(w.text, 0, size * 0.36); width = g.measureText(w.text).width / WPX; }
      g.restore(); if (this.opt.words?.includes(w0)) for (const a of [-0.5, 0.5]) for (const b of [-0.68, 0.7]) box.push(w.x + cy * a * width + sy * b * w.size, 0, w.z - sy * a * width + cy * b * w.size);
    }
    if (def.slopes) this._slopes(g);
    gl.activeTexture(gl.TEXTURE6); gl.deleteTexture(this.tW); this.tW = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tW); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, gl.RG, gl.UNSIGNED_BYTE, cv); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  _plant() { // flowers in drifts, clover, wheat, moss stars, and the flowers that wait for the bloom
    const c = this.course, r = M.rng(this.seed), out = Object.fromEntries(Object.keys(this.decor).map((k) => [k, []])), s = this.seed * 0.37, m = [0, 0, 0, 0], def = c.def;
    const mat = (x, z) => { const i = clamp(Math.round((x - X0) / CELL), 0, NX - 1), j = clamp(Math.round((z - Z0) / CELL), 0, NZ - 1), n = (j * NX + i) * 4; for (let k = 0; k < 4; k++) m[k] = c.mat[n + k]; return m; };
    const add = (k, x, z, size, col, len, hc, kind = 0) => out[k].push(x, z, size, r(), col[0], col[1], col[2], len, hc[0], hc[1], hc[2], kind);
    const YOLK = [0.85, 0.5, 0.06], WHITE = [0.93, 0.9, 0.82], v = (a, k) => { const q = 1 + (r() - 0.5) * k; return [a[0] * q, a[1] * q, a[2] * q]; };
    const near = (x, z, list, pad) => (list || []).some((o) => Math.hypot(x - o[0], z - o[1]) < o[2] + pad), solid = (x, z) => (this.num && Math.max(Math.abs(x - this.num[0]) - (this.yaw ? 0.8 : this.num[2]), Math.abs(z - this.num[1]) - (this.yaw ? this.num[2] : 0.8)) < 0) || near(x, z, def.stones, 0.08) || near(x, z, def.shrooms, 0.05) || near(x, z, this.bushes, 0.1) || (this.hasCup && Math.hypot(x - def.cup[0], z - def.cup[1]) < 0.75) || (def.burrows || []).some(([a, b, e, f]) => Math.hypot(x - a, z - b) < 0.75 || Math.hypot(x - e, z - f) < 0.75);
    for (let i = 0; i < 8200; i++) {
      const x = (r() * 2 - 1) * 17, z = (r() * 2 - 1) * 22, f = sample(c.fair, x, z), w = sample(c.water, x, z); if (w < 0.25 || f < 0.22 || solid(x, z)) continue; mat(x, z); if (m[0] + m[1] + m[2] + m[3] > 0.3) continue;
      const a = noise2(x * 0.42 + s, z * 0.42), b = noise2(x * 0.3 - s, z * 0.3 + 40), q = r(), tall = smooth(0.2, 2.2, f);
      if (q < 0.24) { if (a > -0.25) add('plume', x, z, 0.12 + r() * 0.05, v([0.62, 0.46, 0.24], 0.4), 0.42 + 0.3 * tall + r() * 0.15, WHITE); continue; }
      if (q > 0.9) add('round', x, z, 0.055 + r() * 0.025, v([[0.95, 0.9, 0.8], [0.95, 0.6, 0.66], [0.6, 0.6, 0.95], [0.97, 0.78, 0.25]][(r() * 4) | 0], 0.1), 0.34 + 0.2 * tall, YOLK);
      else if (a > 0.12 && b > 0.02) add('daisy', x, z, 0.11 + r() * 0.05, v(WHITE, 0.08), 0.32 + 0.2 * tall + r() * 0.1, YOLK);
      else if (a > 0.08 && b < -0.3) add('spike', x, z, 0.12 + r() * 0.03, v(r() < 0.7 ? [0.4, 0.27, 0.72] : [0.62, 0.32, 0.66], 0.25), 0.34 + 0.22 * tall + r() * 0.12, YOLK);
      else if (a < -0.3 && b > -0.1) add('round', x, z, 0.075 + r() * 0.03, v([0.95, 0.68, 0.08], 0.12), 0.34 + 0.16 * tall + r() * 0.1, [0.8, 0.42, 0.04]);
      else if (a < -0.28 && b < -0.22) add('round', x, z, 0.13 + r() * 0.04, v([0.86, 0.2, 0.12], 0.25), 0.4 + 0.18 * tall + r() * 0.1, [0.06, 0.03, 0.04]);
      else if (q > 0.94) add('daisy', x, z, 0.08 + r() * 0.04, v([0.94, 0.62, 0.68], 0.1), 0.34 + 0.12 * tall, YOLK);
    }
    for (let i = 0; i < 190; i++) { const x = (r() * 2 - 1) * 9, z = (r() * 2 - 1) * 14, f = sample(c.fair, x, z); mat(x, z); if (f > -0.12 || f < -1.1 || sample(c.water, x, z) < 0.3 || solid(x, z) || m[0] + m[1] + m[2] + m[3] > 0.2 || noise2(x * 0.7 + s, z * 0.7) < 0.05 || (this.hasCup && Math.hypot(x - def.cup[0], z - def.cup[1]) < 1.9)) continue; add('daisy', x, z, 0.06 + r() * 0.02, WHITE, 0.17, YOLK); } // a few brave ones on the fairway
    for (const p of def.patches || []) { const area = p.p.reduce((a, q) => a + q[2] * q[2] * 3.2, 0) + 2, bx = [99, 99, -99, -99]; for (const [x, z, q] of p.p) { bx[0] = Math.min(bx[0], x - q); bx[1] = Math.min(bx[1], z - q); bx[2] = Math.max(bx[2], x + q); bx[3] = Math.max(bx[3], z + q); }
      const size = (bx[2] - bx[0]) * (bx[3] - bx[1]), per = { moss: 15, clover: 130, wheat: 62, satin: 0 }[p.m] ?? 0, k = ['moss', 'clover', 'wheat', 'satin'].indexOf(p.m), n = Math.min(4200, per * size); void area;
      for (let i = 0; i < n; i++) { const x = mix(bx[0], bx[2], r()), z = mix(bx[1], bx[3], r()); mat(x, z); if (m[k] < 0.55 || sample(c.water, x, z) < 0.15 || solid(x, z)) continue; const t = r();
        if (p.m === 'moss') { if (t < 0.55) add('round', x, z, 0.042 + r() * 0.016, v([0.95, 0.93, 0.8], 0.06), 0.13, [0.9, 0.7, 0.2]); else add('plume', x, z, 0.03, [0.5, 0.2, 0.08], 0.17 + r() * 0.05, WHITE); }
        else if (p.m === 'clover') { if (t < 0.9) { const g = 0.75 + r() * 0.5; add('clover', x, z, 0.105 + r() * 0.035, [0.045 * g, 0.15 * g, 0.04 * g], 0.12 + r() * 0.09, [0.09 * g, 0.22 * g, 0.08 * g], 2); } else add('pom', x, z, 0.075 + r() * 0.025, r() < 0.6 ? [0.93, 0.6, 0.68] : [0.95, 0.88, 0.84], 0.25 + r() * 0.07, [0.8, 0.42, 0.5], 2); }
        else add('wheat', x, z, 0.105 + r() * 0.02, v([0.98, 0.66, 0.22], 0.25), 0.62 + r() * 0.2, [0.95, 0.7, 0.32]); } }
    for (let i = 0; i < 1500; i++) { const x = (r() * 2 - 1) * 8.5, z = (r() * 2 - 1) * 13.5; if (sample(c.water, x, z) < 0.25 || solid(x, z)) continue; const f = sample(c.fair, x, z), t = r(), l = (f > 0.1 ? 0.36 : 0.2) + r() * 0.1, sz = 0.09 + r() * 0.07; // the bloom
      if (t < 0.34) add('daisy', x, z, sz, v(WHITE, 0.06), l, YOLK, 1); else if (t < 0.52) add('daisy', x, z, sz, v([0.95, 0.55, 0.62], 0.15), l, YOLK, 1); else if (t < 0.68) add('round', x, z, sz * 0.9, v([0.97, 0.7, 0.1], 0.1), l, [0.85, 0.45, 0.05], 1); else if (t < 0.82) add('round', x, z, sz, v([0.93, 0.33, 0.2], 0.2), l, [0.98, 0.8, 0.3], 1); else if (t < 0.92) add('daisy', x, z, sz * 0.9, v([0.42, 0.48, 0.9], 0.15), l, YOLK, 1); else add('spike', x, z, sz * 0.9, v([0.55, 0.36, 0.82], 0.2), l, YOLK, 1); }
    const gl = this.gl; for (const k in out) { const d = this.decor[k]; d.count = out[k].length / 12; gl.bindBuffer(gl.ARRAY_BUFFER, d.ib); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out[k]), gl.STATIC_DRAW); }
    // lily pads, kept clear of each other
    this.pads = []; for (const p of def.ponds || []) for (let i = 0; i < 60 && this.pads.length < 9; i++) { const q = p[(r() * p.length) | 0], a = r() * 6.283, d = Math.sqrt(r()) * q[2] * 0.85, x = q[0] + Math.cos(a) * d, z = q[1] + Math.sin(a) * d, R = 0.17 + r() * 0.14; if (sample(c.water, x, z) > -R - 0.12 || this.pads.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + R + 0.05)) continue; this.pads.push({ x, z, r: R, a: r() * 6.283, bloom: r() < 0.42 }); }
    this.flutter = [0, 1, 2].map((i) => ({ a: r() * 6.28, x: (r() * 2 - 1) * 3.4, z: mix(c.bounds.minZ, c.bounds.maxZ, 0.2 + 0.3 * i), c: [[0.9, 0.42, 0.06], [0.2, 0.34, 0.85], [0.92, 0.8, 0.5]][i] }));
  }

  // ---- little events ----
  _spawn(k, x, y, z, vx, vy, vz, size, life, col, g = 0, drag = 1, sway = 0) { const p = this.parts[(this.partI = (this.partI + 1) % this.parts.length)]; p.k = k; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = size; p.life = life; p.t = 0; p.cr = col[0]; p.cg = col[1]; p.cb = col[2]; p.g = g; p.d = drag; p.sway = sway; p.r = Math.random() * 6.283; p.w = (Math.random() - 0.5) * 9; p.a = 1; return p; }
  /** kind: clip | dust | spore | seeds | splash | petals | z */
  burst(kind, x, y, z, power = 0.5) {
    const R = Math.random, Lt = this.light, lit = this._lit ||= [1, 1, 1]; for (let i = 0; i < 3; i++) lit[i] = Lt.sun[i] * 0.62 + Lt.sky[i] * 0.8; const C = (r, g, b) => [r * lit[0], g * lit[1], b * lit[2]], ring = (n, f) => { for (let i = 0; i < n; i++) { const a = R() * 6.283; f(Math.cos(a), Math.sin(a), R()); } };
    if (kind === 'clip') ring(Math.round(3 + power * 22), (c, s, u) => { const v = (0.4 + u * 1.5) * (0.5 + power), g = 0.8 + R() * 0.6; this._spawn(1, x + c * 0.25, y + 0.12, z + s * 0.25, c * v, 1 + R() * 2.2 * (0.5 + power), s * v, 0.05 + R() * 0.04, 0.9 + R() * 0.5, C(Lt.tip[0] * g, Lt.tip[1] * g, Lt.tip[2] * g), 5.5, 1.6, 0.5); });
    else if (kind === 'dust') ring(Math.round(5 + power * 9), (c, s, u) => this._spawn(0, x + c * 0.15, y - 0.12, z + s * 0.15, c * (0.5 + u * power * 1.6), 0.25 + R() * 0.5, s * (0.5 + u * power * 1.6), 0.13 + R() * 0.15, 0.6 + R() * 0.5, C(0.72, 0.66, 0.44), -0.2, 2.6, 0.1));
    else if (kind === 'spore') { const n = this._near(this.course.def.shrooms, x, z); if (n >= 0) this.shroomS[n].v += 9 + power * 5; ring(20, (c, s, u) => this._spawn(6, x + c * 0.3, y + 0.25, z + s * 0.3, c * (0.3 + u), 0.9 + R() * 1.3, s * (0.3 + u), 0.09 + R() * 0.07, 1.1 + R() * 0.9, C(1.5, 0.95, 0.5), -0.1, 1.9, 0.5)); }
    else if (kind === 'seeds') ring(12, (c, s, u) => this._spawn(2, x + c * 0.15, y + 0.2, z + s * 0.15, c * (0.5 + u), 0.8 + R(), s * (0.5 + u), 0.085, 2.4 + R() * 1.4, C(0.95, 0.93, 0.86), -0.12, 1.4, 1.2));
    else if (kind === 'splash') { this._ring(x, z, 0.8 + power * 0.6); this._ring(x + 0.05, z, 0.5, -0.22); ring(Math.round(14 + power * 22), (c, s, u) => this._spawn(3, x + c * 0.12, WATER_Y + 0.05, z + s * 0.12, c * (0.5 + u * 1.7), 2.2 + R() * 2.6 * (0.5 + power), s * (0.5 + u * 1.7), 0.03 + R() * 0.045, 0.8 + R() * 0.4, C(0.75, 0.9, 0.95), 9, 0.3)); }
    else if (kind === 'petals') { const pal = [[0.95, 0.55, 0.6], [0.95, 0.88, 0.8], [0.96, 0.72, 0.2], [0.92, 0.36, 0.26], [0.6, 0.55, 0.92]]; ring(64, (c, s, u) => { const q = pal[(R() * pal.length) | 0]; this._spawn(4, x + c * 0.3, y, z + s * 0.3, c * (0.6 + u * 2.4), 2.6 + R() * 3, s * (0.6 + u * 2.4), 0.06 + R() * 0.05, 2.4 + R() * 1.6, C(q[0], q[1], q[2]), 1.7, 1.5, 1.4); }); }
    else if (kind === 'z') { const p = this._spawn(5, x, y, z, 0.12, 0.34, 0, 0.17, 2.8, [1.7, 1.55, 1.25], 0, 0.1, 0.5); p.r = 0; p.w = 0; }
  }
  _near(list, x, z) { let b = -1, d = 9; (list || []).forEach((o, i) => { const q = Math.hypot(o[0] - x, o[1] - z); if (q < d) { d = q; b = i; } }); return b; }
  _ring(x, z, power, age = 0) { const o = (this.ringN = (this.ringN + 1) % 8) * 4; this.rings[o] = x; this.rings[o + 1] = z; this.rings[o + 2] = Math.max(0, age); this.rings[o + 3] = power; }
  /** Flowers open in a ring that sweeps out over the whole lawn. */
  bloom(x, z) { this.bx = x; this.bz = z; this.bt = 0.02; this.bOn = 1; }
  /** The aim trail: up to 24 [x, z] points ahead of Nod, sewn onto the lawn as running stitches with a seed of light on each. alpha 0 or null points hide it; undefined points keep the last ones (for fading out). */
  setPath(points, alpha = 1) { if (points) { const n = Math.min(24, points.length), P = this.pathP; for (let i = 0; i < n; i++) { P[i * 2] = points[i][0]; P[i * 2 + 1] = points[i][1]; } this.pathK = n; } else if (points === null) this.pathK = 0; // undefined keeps the last points, to fade them
    this.pathA = alpha > 0.004 ? Math.min(1, alpha) : 0; this.pathN = this.pathA ? this.pathK : 0; }
  /** A brief golden moment for a one-touch or under-par finish. Fine alongside bloom(). */
  celebrate(x, z) { const R = Math.random, y = (this.sim ? this.sim.heightAt(x, z) : 0) + 0.25, G = this._gold ||= [2.7, 1.75, 0.5], S = this._gold2 ||= [1.7, 1.3, 0.55]; this.cx = x; this.cz = z; this.ct = 0.001;
    const nG = this.calm ? 14 : 36; for (let i = 0; i < nG; i++) { const a = i / nG * 6.283 + R() * 0.2, c = Math.cos(a), s = Math.sin(a), v = 0.8 + R() * 0.7; this._spawn(6, x + c * 0.3, y, z + s * 0.3, c * v, 0.45 + R() * 1.0, s * v, 0.1 + R() * 0.09, 1.9 + R() * 1.3, G, -0.22, 1.5, 0.3); }
    for (let i = 0; i < 9; i++) { const a = R() * 6.283; this._spawn(2, x + Math.cos(a) * 0.2, y + 0.1, z + Math.sin(a) * 0.2, Math.cos(a) * 0.5, 1.1 + R(), Math.sin(a) * 0.5, 0.09, 3 + R() * 1.2, S, -0.1, 1.3, 1.0); } }

  // ---- every frame ----
  _fields(sim) {
    const { base } = this.course, { h, ux, uz, bx, bz, pr } = sim, a = this.f0, b = this.f1, gl = this.gl, mo = this.mound, ex = this.extra; let lo = NZ, hi = -1, lo1 = NZ, hi1 = -1; const q = 0.5 / CELL;
    for (let j = 0, n = 0; j < NZ; j++) { let d0 = false, d1 = false;
      for (let i = 0; i < NX; i++, n++) { const k = n * 4, y = base[n] + h[n] + mo[n], e = 0.0004;
        if (!(Math.abs(a[k] - y) < e && Math.abs(a[k + 1] - ux[n]) < e && Math.abs(a[k + 2] - uz[n]) < e && Math.abs(a[k + 3] - pr[n]) < 0.004)) { d0 = true; a[k] = y; a[k + 1] = ux[n]; a[k + 2] = uz[n]; a[k + 3] = pr[n]; const s = i > 0 && i < NX - 1 && j > 0 && j < NZ - 1 ? (ux[n + 1] - ux[n - 1] + uz[n + NX] - uz[n - NX]) * q : 0; b[k + 2] = y + ex[n]; b[k + 3] = s; d1 = true; }
        if (!(Math.abs(b[k] - bx[n]) < 0.004 && Math.abs(b[k + 1] - bz[n]) < 0.004)) { d1 = true; b[k] = bx[n]; b[k + 1] = bz[n]; } }
      if (d0) { if (j < lo) lo = j; hi = j; } if (d1) { if (j < lo1) lo1 = j; hi1 = j; } }
    if (hi >= lo) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tF0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, lo, NX, hi - lo + 1, gl.RGBA, gl.FLOAT, a, lo * NX * 4); }
    if (hi1 >= lo1) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tF1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, lo1, NX, hi1 - lo1 + 1, gl.RGBA, gl.FLOAT, b, lo1 * NX * 4); }
  }
  _tilesFor(cam) { // nearest rows first, so the depth buffer does the thinning
    const T = this.tiles, m = cam.vp, cap = T.length / 2, cx = Math.round(cam.cur[0]), cz = Math.round(cam.cur[2]), wide = this.yaw > 0.7, R = 34; let n = 0;
    for (let a = R; a >= -R; a--) for (let b = -R; b <= R; b++) { const x = cx + (wide ? a : b), z = cz + (wide ? b : a), X = x + 0.5, Z = z + 0.5, y = 0.5, w = m[3] * X + m[7] * y + m[11] * Z + m[15]; if (w <= 0) continue; const px = (m[0] * X + m[4] * y + m[8] * Z + m[12]) / w, py = (m[1] * X + m[5] * y + m[9] * Z + m[13]) / w, e = 1.4 * this.focal / w; if (px < -1 - e / cam.vw * cam.vh || px > 1 + e / cam.vw * cam.vh || py < -1 - e || py > 1 + e) continue; if (n < cap) { T[n * 2] = x; T[n * 2 + 1] = z; n++; } }
    return n;
  }
  _set(name, a, b, c, d) { const o = SLOT[name], f = this.fd; f[o] = a; f[o + 1] = b; f[o + 2] = c; f[o + 3] = d; }
  _setv(name, v, d) { this._set(name, v[0], v[1], v[2], d); }

  frame(sim, cam, nod, dt) {
    if (this.dead || !this.course || !this.rt) return; this._adapt(); if (!this.rt) return;
    const gl = this.gl, Lv = LEVELS[this.level], def = this.course.def, P = this.P; this.time += dt; this.sim = sim; if (this.ct > 0) { this.ct += dt; if (this.ct > 3.2) this.ct = 0; } const T = this.time, b = sim.ball;
    if (this.lt < 1) { this.lt = Math.min(1, this.lt + dt / 1.4); blendLight(this.light, this.from, this.goal, this.lt * this.lt * (3 - 2 * this.lt)); } const L = this.light;
    const yaw = cam.vw > cam.vh ? Math.PI / 2 : 0; if (Math.abs(yaw - this.yaw) > 0.1) { this.yaw = yaw; this._lawn(); this._words(); this._plant(); this.f0.fill(NaN); }
    const R = cam.right, vx = -Math.sin(cam.yaw), vz = -Math.cos(cam.yaw), s = L.sunScreen, sx = R[0] * s[0] + vx * s[2], sz = R[2] * s[0] + vz * s[2]; // the sun stands still on screen
    const wx = R[0] * 0.94 - vx * 0.34, wz = R[2] * 0.94 - vz * 0.34; this.wind[0] = wx; this.wind[1] = wz; this.focal = 1 / Math.tan(cam.fov / 2);
    if (this.bOn) this.bt += dt; this.homeK += ((b.state === 'home' || this.bOn ? 1 : 0) - this.homeK) * Math.min(1, dt * 3.2); this.lampK = Math.max(smooth(0.62, 1.25, L.lamp), this.homeK); const lamp = L.lamp, cup = def.cup, hidden = b.state === 'tunnel';
    let rimY = 0; if (this.hasCup) { rimY = -9; for (let i = 0; i < 6; i++) rimY = Math.max(rimY, sim.heightAt(cup[0] + Math.cos(i * 1.047) * CUP_R, cup[1] + Math.sin(i * 1.047) * CUP_R)); }

    const nt = this._tilesFor(cam), want = clamp(Lv.blades / Math.max(1, nt * M.TILE_BLADES), 0.03, 1); this.dens = this.dens < 0 ? want : this.dens + (want - this.dens) * Math.min(1, dt * 4); const nb = Math.min(M.TILE_BLADES, Math.ceil(this.dens * M.TILE_BLADES)), per = this.dens * M.TILE_BLADES;
    this.stats.blades = nb * nt; this.stats.tiles = nt; this.fd.set(cam.vp, 0);
    this._set('uCam', cam.eye[0], cam.eye[1], cam.eye[2], T); this._set('uView', vx, vz, R[0], R[2]); this._set('uSun', sx, s[1], sz, L.night); this._setv('uSunC', L.sun, L.trans); this._setv('uSky', L.sky, 0); this._setv('uBounce', L.bounce, 0); this._setv('uShade', L.shade, L.shadow); this._setv('uFogC', L.fog, L.fogAmt);
    this._setv('uTip', L.tip, 0); this._setv('uRoot', L.root, 0); this._setv('uRough', L.rough, 0); this._setv('uRoughRoot', L.roughRoot, 0); this._setv('uDry', L.dry, 0); this._set('uBall', nod.x ?? b.x, hidden ? -40 : (nod.y ?? b.y), nod.z ?? b.z, b.r || BALL_R);
    this._set('uCup', this.hasCup ? cup[0] : 999, this.hasCup ? cup[1] : 999, CUP_R, 0.35 + lamp * 0.55); this._set('uWind', wx, wz, L.wind, this.dens * 1.04); this._set('uBloom', this.bx, this.bz, this.bt, this.bOn); this._set('uTee', def.tee[0], def.tee[1], this.opt.hole != null ? 1 : 0, 0); this._set('uLamp', 1.0, 0.5, 0.17, lamp); this._set('uMisc', this.hdr ? 1 : 0, 0.6 / Math.sqrt(per), -Math.sin(this.yaw), -Math.cos(this.yaw));
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.fd);
    this._fields(sim); const bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); }; bind(0, this.tF0); bind(1, this.tF1); bind(2, this.tS); bind(3, this.tM); bind(4, this.lrt.t0); bind(5, this.lrt.t1); bind(6, this.tW); bind(7, this.tN);

    // lawn light
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.bindVertexArray(this.vNone); let q = P.light; gl.useProgram(q.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.lrt.f); gl.viewport(0, 0, this.lrt.w, this.lrt.h);
    const no = this._occluders(sim), ng = this._glows(sim, cam, rimY); gl.uniform4fv(q.u.uOcc, this.occ); gl.uniform1i(q.u.uOccN, no); gl.uniform4fv(q.u.uGlow, this.glow); gl.uniform4fv(q.u.uGlowC, this.glowC); gl.uniform1i(q.u.uGlowN, ng); gl.uniform1i(q.u.uSteps, Lv.steps); this._threads(sim, dt); gl.uniform4fv(q.u.uGrab, this.grabU); gl.uniform4fv(q.u.uGrabT, this.grabT); gl.uniform4f(q.u.uCloud, -wx * T * 0.006, -wz * T * 0.006, L.cloud, T * 0.042);
    const fx = this.hasCup ? cup[0] + vx * 0.5 + R[0] * 0.3 : 0, fz = this.hasCup ? cup[1] + vz * 0.5 + R[2] * 0.3 : 0; gl.uniform4f(q.u.uPole, fx, fz, 0, this.hasCup ? 1.45 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

    // the scene
    const o = this.rt; gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms); gl.viewport(0, 0, this.pw, this.ph); gl.clearColor(0.05, 0.08, 0.05, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tileBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.tiles, 0, nt * 2); gl.useProgram(P.grass.p); gl.bindVertexArray(this.vGrass); if (nt) gl.drawElementsInstanced(gl.TRIANGLES, nb * 9, gl.UNSIGNED_SHORT, 0, nt);
    gl.useProgram(P.decor.p); for (const k in this.decor) { const d = this.decor[k]; if (d.count) { gl.bindVertexArray(d.v); gl.drawElementsInstanced(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0, d.count); } }
    this._tuftsDraw(nod, dt); q = P.thread; gl.useProgram(q.p); gl.uniform1i(q.u.uMode, 0); gl.uniform4f(q.u.uA, 0, 0, 0, 0); gl.uniform4f(q.u.uTh, 0, 0, 0.056, 0); if (this.season === 1) gl.uniform4f(q.u.uTint, 1.55, 1.55, 1.7, 1); else gl.uniform4f(q.u.uTint, 1.05, 0.93, 0.74, 1); if (this.hemN) { gl.bindVertexArray(this.vHem); gl.drawElementsInstanced(gl.TRIANGLES, this.hemI, gl.UNSIGNED_SHORT, 0, this.hemN); }
    gl.uniform1i(q.u.uMode, 1); gl.bindVertexArray(this.vSlack); for (const t of this.threads) if (t.on) { const h = t.T * t.T; gl.uniform4f(q.u.uA, t.ax, t.az, t.x, t.z); gl.uniform4f(q.u.uTh, t.T, t.w, 0.05 - 0.016 * t.T, 0); gl.uniform4f(q.u.uTint, 0.97, 0.88 - 0.5 * h, 0.72 - 0.58 * h, 1); gl.drawElements(gl.TRIANGLES, this.slackI, gl.UNSIGNED_SHORT, 0); }
    this._props(sim, cam, nod, dt, rimY, fx, fz); if (!hidden) this._nod(nod, b, cam);
    gl.useProgram(P.ground.p); gl.bindVertexArray(this.vGround); gl.drawElements(gl.TRIANGLES, this.groundN, gl.UNSIGNED_INT, 0);
    // the aim trail is sewn on last, over fold and grass, so a raised pleat never hides it
    if (this.pathN > 1) { const nx = nod.x ?? b.x, nz = nod.z ?? b.z, A = this.pathA, Pp = this.pathP, D = this.pathD, n = this.pathN; let m = 0; // running stitches: each shorter than the last, so the line trails off
      for (let i = -1; i < n - 1; i++) { const ax = i < 0 ? nx : Pp[i * 2], az = i < 0 ? nz : Pp[i * 2 + 1], dx = Pp[i * 2 + 2] - ax, dz = Pp[i * 2 + 3] - az, u = (i + 1) / n, l = Math.hypot(dx, dz); if (l < 0.03) continue; const k = (0.8 - 0.45 * u * u) * (0.4 + 0.6 * A) * Math.min(1, 0.55 / l + 0.25); let a = 0.5 - k * 0.5; const e = 0.5 + k * 0.5; if (i < 0) a = Math.max(a, 0.6 / l); if (a > e - 0.08) continue; const o = m++ * 4; D[o] = ax + dx * a; D[o + 1] = az + dz * a; D[o + 2] = ax + dx * e; D[o + 3] = az + dz * e; }
      if (m) { const w = 0.7 + 0.3 * A; q = P.thread; gl.useProgram(q.p); gl.uniform1i(q.u.uMode, 0); gl.uniform4f(q.u.uA, 0, 0, 0, 1); gl.depthFunc(gl.ALWAYS); gl.depthMask(false); gl.bindBuffer(gl.ARRAY_BUFFER, this.pathBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, m * 4); gl.uniform4f(q.u.uTh, 0, 0, 0.058 * Math.min(1, A * 1.8), 0.07); gl.uniform4f(q.u.uTint, 1.7 * w, 1.3 * w, 0.62 * w, 1); gl.bindVertexArray(this.vPath); gl.drawElementsInstanced(gl.TRIANGLES, this.hemI, gl.UNSIGNED_SHORT, 0, m); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); } }

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (!hidden) this._fuzz(nod, cam);
    if (this.course.hasWater) { q = P.water; gl.useProgram(q.p); for (let i = 0; i < 8; i++) if (this.rings[i * 4 + 3] > 0) { this.rings[i * 4 + 2] += dt; if (this.rings[i * 4 + 2] > 4) this.rings[i * 4 + 3] = 0; } if (Math.random() < dt * 0.35) { const p = def.ponds[(Math.random() * def.ponds.length) | 0], c = p[(Math.random() * p.length) | 0]; this._ring(c[0] + (Math.random() - 0.5) * c[2], c[1] + (Math.random() - 0.5) * c[2], 0.3); }
      gl.uniform4fv(q.u.uRing, this.rings); gl.uniform4f(q.u.uWater, L.water[0], L.water[1], L.water[2], 0); gl.uniform4f(q.u.uWaterSky, L.waterSky[0], L.waterSky[1], L.waterSky[2], 0); gl.uniform4f(q.u.uBox, this.box[0], this.box[1], this.box[2], this.box[3]); gl.bindVertexArray(this.vWater); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (sim.puffs?.length) { q = P.puff; gl.useProgram(q.p); gl.bindVertexArray(this.vPuff); for (let i = 0; i < sim.puffs.length; i++) { const p = sim.puffs[i]; if (p.taken) this.puffT[i] = Math.max(0, this.puffT[i]) + dt; else this.puffT[i] = -1; if (this.puffT[i] > 5) continue; const y = sim.heightAt(p.x, p.z); gl.uniform4f(q.u.uPos, p.x, y + 0.5, p.z, 0.25); gl.uniform4f(q.u.uState, this.puffT[i], i * 2.3, 0.07, y - 0.03); gl.drawElements(gl.TRIANGLES, this.puffN, gl.UNSIGNED_SHORT, 0); } }
    this._particles(sim, cam, nod, dt); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindVertexArray(null);
    this._post(cam);
  }

  _threads(sim, dt) {
    for (const t of this.threads) t.seen = false;
    for (const [id, g] of sim.grabs) { let t = null; for (const o of this.threads) if (o.on && !o.w && o.id === id && o.ax === g.ax && o.az === g.az) t = o; if (!t) for (const o of this.threads) if (!t && (!o.on || o.w > 0)) t = o; if (!t) continue; if (t.id !== id || !t.on || t.w > 0) t.T = 0; t.id = id; t.on = true; t.w = 0; t.seen = true; t.ax = g.ax; t.az = g.az; t.x = g.x; t.z = g.z; t.T += ((g.tension || 0) - t.T) * Math.min(1, dt * 24); }
    this.threads.forEach((t, i) => { if (t.on && !t.seen) { t.w = Math.min(1, t.w + dt * (t.T > 0.85 ? 5.5 : 7)); if (t.w >= 1) { t.on = false; t.w = 0; } } const k = i * 4, dx = t.x - t.ax, dz = t.z - t.az, l = Math.hypot(dx, dz) || 1; this.grabU[k] = t.ax; this.grabU[k + 1] = t.az; this.grabU[k + 2] = t.x; this.grabU[k + 3] = t.z; this.grabT[k] = dx / l; this.grabT[k + 1] = dz / l; this.grabT[k + 2] = t.on && l > 0.3 ? t.T * (1 - t.w) : 0; });
  }
  _tuftsDraw(nod, dt) { // buttons close as Nod goes by and pop open behind him
    const D = this.tuftD, n = this.tufts.length, gl = this.gl, rest = 1 - 0.45 * this.light.night * (1 - this.homeK); if (!n) return; let up = this.tuftUp;
    for (let i = 0; i < n; i++) { const t = this.tufts[i], d = Math.hypot(t.x - nod.x, t.z - nod.z), w = d < 1.7 ? 0.05 : rest; if (Math.abs(w - t.open) > 0.004) { t.open += (w - t.open) * Math.min(1, dt * (w < t.open ? 13 : 4.5)); D[i * 12 + 11] = 3 + t.open * 0.98; up = true; } }
    if (up) { gl.bindBuffer(gl.ARRAY_BUFFER, this.tuftBuf); gl.bufferData(gl.ARRAY_BUFFER, D, gl.DYNAMIC_DRAW); this.tuftUp = false; } gl.bindVertexArray(this.vTuft); gl.drawElementsInstanced(gl.TRIANGLES, this.tuftI, gl.UNSIGNED_SHORT, 0, n);
  }
  _occluders(sim) {
    const d = this.course.def, o = this.occ; let n = 0; const put = (x, y, z, r) => { if (n < OCC) { const k = n++ * 4; o[k] = x; o[k + 1] = y; o[k + 2] = z; o[k + 3] = r; } };
    for (const [x, z, r] of d.stones || []) put(x, sim.heightAt(x, z) + r * 0.2, z, r * 0.92); for (const [x, z, r] of d.shrooms || []) put(x, sim.heightAt(x, z) + r * 1.25, z, r * 0.95); for (const m of sim.movers || []) put(m.x, sim.heightAt(m.x, m.z) + 0.25, m.z, 0.3);
    for (let i = 0; i < (sim.puffs?.length || 0); i++) { const p = sim.puffs[i]; if (!p.taken) put(p.x, sim.heightAt(p.x, p.z) + 0.5, p.z, -0.24); } for (const [x, z, r] of this.bushes) put(x, sim.heightAt(x, z) + r * 0.55, z, r * 0.95); return n;
  }
  _glows(sim, cam, rimY) {
    const d = this.course.def, g = this.glow, c = this.glowC, L = this.light; let n = 0; const put = (x, y, z, r, cr, cg, cb) => { if (n < GLOW) { const k = n++ * 4; g[k] = x; g[k + 1] = y; g[k + 2] = z; g[k + 3] = r; c[k] = cr; c[k + 1] = cg; c[k + 2] = cb; } };
    const fl = 1 + 0.03 * Math.sin(this.time * 7.3) + 0.04 * Math.sin(this.time * 11.7), k = Math.max(L.lamp, this.homeK * 0.9) * fl * (1 - 0.62 * this.homeK); if (this.hasCup) { put(d.cup[0], rimY + 0.12, d.cup[1], 1.0, k * 0.95, k * 0.46, k * 0.13); put(d.cup[0], rimY + 0.5, d.cup[1], 2.3, k * 0.2, k * 0.095, k * 0.03); const q = this.lampK * fl * (0.35 + 0.65 * smooth(0.6, 1.4, L.lamp)); if (q > 0.01) put(d.cup[0] - Math.sin(this.yaw) * 0.5 + Math.cos(this.yaw) * 0.3, rimY + 1.45, d.cup[1] - Math.cos(this.yaw) * 0.5 - Math.sin(this.yaw) * 0.3, 2.3, q * 1.25, q * 0.68, q * 0.24); }
    if (this.ct > 0) { const e = Math.min(1, this.ct * (this.calm ? 1.2 : 4)) * Math.pow(Math.max(0, 1 - this.ct / 3.2), 1.5) * (this.calm ? 0.45 : 1); put(this.cx, sim.heightAt(this.cx, this.cz) + 0.7, this.cz, 3.4, e * 1.5, e * 0.95, e * 0.26); }
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); for (const [a, b, x, z] of d.burrows || []) for (let e = 0; e < 2; e++) { const X = e ? x : a, Z = e ? z : b; put(X + sy * 0.12, sim.heightAt(X, Z) + 0.35, Z + cy * 0.12, 0.8, k * 0.3, k * 0.14, k * 0.04); }
    if (L.fly > 0.02) for (const f of this.flies) { if (n >= GLOW) break; const i = this.flies.indexOf(f), t = this.time * 0.23 + f.a, bd = this.course.bounds; f.x = mix(bd.minX, bd.maxX, 0.5 + 0.48 * Math.sin(t * 1.1 + i)) ; f.z = mix(bd.minZ, bd.maxZ, (i + 0.5) / 7 + 0.09 * Math.sin(t * 1.7)); f.y = 0.55 + sim.heightAt(f.x, f.z) + 0.25 * Math.sin(t * 3.1); f.p = Math.pow(0.5 + 0.5 * Math.sin(this.time * 1.3 + f.a * 5), 1.6) * L.fly; put(f.x, f.y, f.z, 0.85, 0.72 * f.p, 0.86 * f.p, 0.22 * f.p); }
    return n;
  }
  _mat(x, y, z, sx, sy, sz, yaw = 0, pitch = 0) { const m = this.model, c = Math.cos(yaw), s = Math.sin(yaw), p = Math.cos(pitch), q = Math.sin(pitch); m[0] = c * sx; m[1] = 0; m[2] = -s * sx; m[3] = 0; m[4] = s * q * sy; m[5] = p * sy; m[6] = c * q * sy; m[7] = 0; m[8] = s * p * sz; m[9] = -q * sz; m[10] = c * p * sz; m[11] = 0; m[12] = x; m[13] = y; m[14] = z; m[15] = 1; }
  _draw(mesh, kind, tr, tg, tb, t2r = tr, t2g = tg, t2b = tb, p0 = 0, p1 = 0, ground = 0) { const gl = this.gl, u = this.P.prop.u, d = this.solids[mesh]; gl.uniformMatrix4fv(u.uModel, false, this.model); gl.uniform1i(u.uKind, kind); gl.uniform4f(u.uTint, tr, tg, tb, 1); gl.uniform4f(u.uTint2, t2r, t2g, t2b, 1); gl.uniform4f(u.uPar, p0, p1, 0, ground); gl.bindVertexArray(d.v); gl.drawElements(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0); }
  _props(sim, cam, nod, dt, rimY, fx, fz) {
    const gl = this.gl, L = this.light, def = this.course.def, T = this.time, H = (x, z) => sim.heightAt(x, z); gl.useProgram(this.P.prop.p); const wa = Math.atan2(-this.wind[1], this.wind[0]);
    (def.stones || []).forEach(([x, z, r], i) => { const y = H(x, z); this._mat(x, y + r * 0.12, z, r * 1.04, r * 0.98, r * 1.04, i * 2.1 + x); this._draw('stone' + (i % 3), 0, 0.4, 0.39, 0.37, 0.56, 0.52, 0.45, i * 0.37 + x, 0, y); });
    (def.shrooms || []).forEach(([x, z, r], i) => { const q = this.shroomS[i], y = H(x, z); if (q) { q.v += (-q.s * 260 - q.v * 9) * dt; q.s = clamp(q.s + q.v * dt, -0.4, 0.5); } const k = q ? q.s : 0, h = r * 1.02 * (1 - k * 0.8), w = 1 + k * 0.42; this._mat(x, y, z, r * 0.92 * w, h, r * 0.92 * w, i); this._draw('stalk', 2, 0.86, 0.76, 0.6, 0, 0, 0, 0, 0, y); this._mat(x, y + h * 0.9, z, r * 1.16 * w, r * 1.0 * (1 - k * 0.45), r * 1.16 * w, i * 1.7 + x); const c = CAPS[i % 3]; this._draw('cap', 1, c[0], c[1], c[2], c[3], c[4], c[5], i * 1.3, 0, y); });
    for (let i = 0; i < this.bushes.length; i++) { const [x, z, r] = this.bushes[i], y = H(x, z); this._mat(x, y - 0.05, z, r, r * 1.05, r, i * 1.7); this._draw('bush', 12, L.rough[0] * 0.95, L.rough[1] * 0.95, L.rough[2] * 0.9, 0, 0, 0, i * 3.1, 0, y); }
    for (const p of this.pads || []) { const y = WATER_Y + 0.012 + 0.008 * Math.sin(T * 1.1 + p.a); this._mat(p.x + 0.015 * Math.sin(T * 0.5 + p.a), y, p.z, p.r, 0.3, p.r, p.a + 0.06 * Math.sin(T * 0.4 + p.a)); this._draw('pad', 6, 1, 1, 1); if (p.bloom) { this._mat(p.x + 0.04, y + 0.02, p.z, 0.15, 0.17, 0.15, p.a); this._draw('lily', 8, 0.95, 0.72, 0.76, 0, 0, 0, 0, 0, y - 0.2); } }
    for (let i = 0; i < (sim.movers?.length || 0); i++) { const m = sim.movers[i], y = H(m.x, m.z); let a = Math.atan2(-(m.dz || 0), m.dx || 0); let d = a - this.snailA[i]; d -= Math.round(d / 6.28318) * 6.28318; this.snailA[i] += d * Math.min(1, dt * 5); a = this.snailA[i]; const k = 0.03 * Math.sin(T * 5 + i); this._mat(m.x, y + 0.1, m.z, 0.27 * (1 + k), 0.33, 0.33, a); this._draw('slug', 8, 0.72, 0.56, 0.4, 0, 0, 0, 0, 0, y); this._mat(m.x - Math.cos(a) * 0.06, y + 0.37 + 0.01 * Math.sin(T * 5 + i), m.z + Math.sin(a) * 0.06, 0.29, 0.29, 0.29, a, -0.12); this._draw('shell', 7, 0.74, 0.42, 0.26, 0.93, 0.76, 0.52, 0, 0, y); }
    (def.burrows || []).forEach(([a, b, x, z], i) => { const tint = DOORS[i % 3]; for (let e = 0; e < 2; e++) { const X = e ? x : a, Z = e ? z : b, y = H(X, Z), s = Math.sin(this.yaw), c = Math.cos(this.yaw), X1 = X - s * 0.1, Z1 = Z - c * 0.1; this._mat(X1, y + 0.38, Z1, 0.36, 0.36, 0.36, this.yaw, -0.62); this._draw('door', 11, tint[0], tint[1], tint[2], 0, 0, 0, i + e * 0.4, 0, y); this._draw('frame', 3, 0.5, 0.33, 0.19, 0, 0, 0, i, 0, y); } });
    if (this.hasCup) { const [x, z] = def.cup;
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); this._mat(x, rimY + 0.01, z, CUP_R, 0.62, CUP_R); this._draw('hole', 4, 0.4, 0.25, 0.14); gl.disable(gl.POLYGON_OFFSET_FILL); this._mat(x, rimY + 0.03, z, CUP_R + 0.03, CUP_R + 0.03, CUP_R + 0.03); this._draw('rim', 3, 0.74, 0.56, 0.36, 0, 0, 0, 0, 0, rimY - 0.4);
      const vx = -Math.sin(this.yaw), vz = -Math.cos(this.yaw), k = nod.tuck; this._mat(x + vx * 0.2, rimY - 0.13 - 0.05 * k, z + vz * (0.2 + 0.07 * k), 0.34, 0.4, 0.34, this.yaw, 0.42); this._draw('pillow', 10, 1, 1, 1, 0, 0, 0, 0, 0, rimY - 1);
      this._mat(x, rimY, z, 1, 1, 1, this.yaw); const e = k * k * (3 - 2 * k), d = (nod.x - x) * -vx + (nod.z - z) * -vz; gl.uniform4f(this.P.prop.u.uBed, mix(0.27, 0.165, e), nod.y - rimY + 0.01 * Math.sin(T * 1.7), d, smooth(0.15, 0.6, k)); this._draw('cover', 14, 1, 1, 1);
      const y = H(fx, fz), g = this.lampK; this._mat(fx, y, fz, 1.35, 1.6, 1.35, wa); this._draw('pole', 3, 0.86, 0.74, 0.56, 0, 0, 0, 0, 0, y - 0.5); this._mat(fx, y + 1.71, fz, 0.115, 0.125, 0.115); this._draw('knob', 13, 1, 1, 1, 0, 0, 0, g); this._mat(fx, y + 1.6, fz, 0.075, 0.03, 0.075); this._draw('knob', 3, 0.6, 0.36, 0.16, 0, 0, 0, 0, 0, y); this._mat(fx, y + 1.835, fz, 0.05, 0.03, 0.05); this._draw('knob', 3, 0.6, 0.36, 0.16, 0, 0, 0, 0, 0, y);
      this._mat(fx, y + 1.27, fz, 0.86, 0.5, 1, wa); this._draw('flag', 5, 0.86, 0.22, 0.13, 0.96, 0.85, 0.66, 0, 0, y); }
    if (this.light.night < 0.5 && this.flutter) for (let i = 0; i < 3; i++) { const f = this.flutter[i], t = T * 0.33 + f.a, x = f.x + 1.6 * Math.sin(t) + 0.5 * Math.sin(t * 2.7), z = f.z + 1.5 * Math.cos(t * 0.8) + 0.4 * Math.sin(t * 3.1), h = Math.atan2(-(1.6 * Math.cos(t)), 1.2 * Math.sin(t * 0.8)); this._mat(x, H(x, z) + 0.85 + 0.22 * Math.sin(T * 2.1 + i * 2), z, 0.21, 0.21, 0.21, h, 0.2); this._draw('wings', 9, f.c[0], f.c[1], f.c[2], f.c[0] * 0.5 + 0.45, f.c[1] * 0.5 + 0.4, f.c[2] * 0.5 + 0.3, i * 2, 14 + i * 2); }
  }
  _nodU(nod, shell, cut, freq) {
    const gl = this.gl, u = this.P.nod.u, q = nod.q, m = this.rot, [x, y, z, w] = q; m[0] = 1 - 2 * (y * y + z * z); m[1] = 2 * (x * y + z * w); m[2] = 2 * (x * z - y * w); m[3] = 2 * (x * y - z * w); m[4] = 1 - 2 * (x * x + z * z); m[5] = 2 * (y * z + x * w); m[6] = 2 * (x * z + y * w); m[7] = 2 * (y * z - x * w); m[8] = 1 - 2 * (x * x + y * y);
    gl.uniformMatrix3fv(u.uRot, false, m); gl.uniform4f(u.uAxis, nod.axis[0], nod.axis[1], nod.axis[2], nod.squash); gl.uniform4f(u.uShell, shell, cut, freq, nod.y - nod.floor > 0.4 ? 1 : 0); gl.uniform1f(u.uFace3, nod.sink ?? 1); gl.uniform1i(u.uOutfit, nod.outfit | 0); gl.uniform4f(u.uFace, nod.eyes, nod.squint, nod.smile, nod.blush); const joy = nod.mood === 'delighted' ? 1 : 0; gl.uniform4f(u.uFace2, nod.look[0], nod.look[1], nod.mood === 'home' ? 1 : 0, joy * 0.9 + (nod.mood === 'whee' ? 0.7 : 0));
  }
  _part(nod, part) { const gl = this.gl, u = this.P.nod.u, a = nod.cap, r = this.fd[SLOT.uBall + 3], X = this.fd; gl.uniform1i(u.uPart, part); gl.uniform4f(u.uCapA, a[0], a[1], a[2], 0); gl.uniform4f(u.uCapT, (nod.tip[0] - nod.x) / r, (nod.tip[1] - nod.y) / r, (nod.tip[2] - nod.z) / r, 0.25); gl.uniform4f(u.uCapX, X[SLOT.uView + 2], 0, X[SLOT.uView + 3], 0); }
  _nod(nod, b, cam) {
    const gl = this.gl, d = this.solids.sphere, c = this.solids.cap2, I = gl.UNSIGNED_SHORT; nod.floor = nod.y - b.r; gl.useProgram(this.P.nod.p); this._nodU(nod, 0, 0, 1); gl.bindVertexArray(d.v); this._part(nod, 0); gl.drawElements(gl.TRIANGLES, d.n, I, 0); this._part(nod, 2); gl.drawElements(gl.TRIANGLES, d.n, I, 0); gl.bindVertexArray(c.v); this._part(nod, 1); gl.drawElements(gl.TRIANGLES, c.n, I, 0);
  }
  _fuzz(nod, cam) { const gl = this.gl, d = this.solids.sphere, n = cam.dist < 22 ? 6 : 3; gl.useProgram(this.P.nod.p); gl.bindVertexArray(d.v); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); for (let i = 1; i <= n; i++) { this._nodU(nod, (i / n) * 0.075, 0.42 + (i / n) * 0.3, 2); for (let p = 0; p < 3; p += 2) { this._part(nod, p); gl.drawElements(gl.TRIANGLES, d.n, gl.UNSIGNED_SHORT, 0); } } gl.disable(gl.CULL_FACE); }

  _particles(sim, cam, nod, dt) {
    const gl = this.gl, D = this.pd, L = this.light, T = this.time, bd = this.course.bounds; let n = 0; const wx = this.wind[0], wz = this.wind[1];
    const put = (x, y, z, s, r, g, b, a, k, rot) => { if (n >= PART_MAX) return; const o = n++ * 10; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = s; D[o + 4] = r; D[o + 5] = g; D[o + 6] = b; D[o + 7] = a; D[o + 8] = k; D[o + 9] = rot; };
    this.zT -= dt; if (nod.sleep > 0.7 && this.zT <= 0) { this.zT = 1.5; this.burst('z', nod.x + this.wind[0] * 0.26, nod.y + 0.36, nod.z + this.wind[1] * 0.26, 1); if (nod.mood === 'home') { const p = this._spawn(7, nod.x + this.wind[0] * 0.1, nod.y + 0.34, nod.z + this.wind[1] * 0.1, 0.05, 0.3, 0, 0.085 + 0.05 * Math.random(), 3.4, [1.1, 1.12, 1.2], 0, 0.1, 0.25); p.r = p.w = 0; } }
    for (const p of this.parts) { if (p.life <= 0) continue; p.t += dt; if (p.t >= p.life) { p.life = 0; continue; }
      const e = Math.exp(-p.d * dt), sw = p.sway; p.vx = p.vx * e + wx * sw * dt; p.vz = p.vz * e + wz * sw * dt; p.vy = p.vy * e - p.g * dt; p.x += (p.vx + Math.sin(p.t * 3.1 + p.r) * sw * 0.3) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(p.t * 2.7 + p.r) * sw * 0.3) * dt; p.r += p.w * dt * (p.k === 2 ? 0.05 : p.k === 5 ? 0 : 1);
      if (p.g > 1) { const y = sim.heightAt(p.x, p.z) + 0.1; if (p.y < y && p.vy < 0) { if (p.k === 3) { p.life = 0; continue; } p.y = y; p.vx = p.vz = p.vy = 0; p.w = 0; } }
      const u = p.t / p.life, fade = Math.min(1, u * 9) * Math.min(1, (1 - u) * 2.6), s = p.k === 0 ? p.s * (0.6 + u * 1.3) : p.k === 5 ? p.s * (0.55 + u * 0.8) : p.s; put(p.x, p.y, p.z, s, p.cr, p.cg, p.cb, fade * (p.k === 0 ? 0.75 : p.k === 5 ? 0.9 : 1), p.k, p.k === 5 ? 0.18 * Math.sin(p.t * 2) : p.r); }
    if (L.mote > 0.02) for (let i = 0, nM = this.calm ? 18 : 46; i < nM; i++) { const a = i * 2.39996, r = (i * 0.618) % 1, t = T * (0.05 + 0.05 * r); const u = (((i * 0.7548) % 1) + t * 0.5) % 1, v = ((i * 0.5698) % 1), x = mix(bd.minX - 2, bd.maxX + 2, this.yaw ? v : u) + 0.4 * Math.sin(T * 0.5 + a), z = mix(bd.maxZ + 1, bd.minZ - 1, this.yaw ? u : v) + 0.4 * Math.cos(T * 0.4 + a), y = 0.5 + 1.1 * r + 0.25 * Math.sin(T * 0.7 + a * 2), tw = 0.55 + 0.45 * Math.sin(T * 1.7 + a * 3); const k = L.mote * tw * Math.min(1, u * 6) * Math.min(1, (1 - u) * 6) * 0.42; put(x, y, z, 0.07 + 0.05 * r, L.sun[0] * k, L.sun[1] * k, L.sun[2] * k * 0.8, 1, 6, 0); }
    if (L.fly > 0.02) { for (const f of this.flies) if (f.p > 0.02) put(f.x, f.y, f.z, 0.34, 2.6 * f.p, 3.0 * f.p, 0.75 * f.p, 1, 6, 0); for (let i = 0; i < 30; i++) { const a = i * 2.39996, t = T * 0.2 + a, x = mix(bd.minX - 3, bd.maxX + 3, (i * 0.7548) % 1) + 0.7 * Math.sin(t * 1.3), z = mix(bd.minZ - 2, bd.maxZ + 2, (i * 0.5698) % 1) + 0.7 * Math.cos(t), y = sim.heightAt(x, z) + 0.6 + 0.3 * Math.sin(t * 2.2), k = L.fly * Math.pow(0.5 + 0.5 * Math.sin(T * 1.1 + a * 4), 2.2); if (k > 0.03) put(x, y, z, 0.2, 1.7 * k, 2.0 * k, 0.5 * k, 1, 6, 0); } }
    if (L.dream > 0.02) { const D3 = this._dc ||= [[1.5, 0.9, 0.7], [1.0, 0.82, 1.6], [0.8, 1.4, 1.2]]; // dream seeds: lights that rise slowly off the lawn and go out
      const nD = this.calm ? 16 : 40; for (let i = 0; i < nD; i++) { const a = i * 2.39996, r = (i * 0.618) % 1, u = (((i * 0.7548) % 1) + T * (0.03 + 0.03 * r)) % 1, x = mix(bd.minX - 4, bd.maxX + 4, (i * 0.5698) % 1) + 0.8 * Math.sin(T * 0.3 + a), z = mix(bd.minZ - 3, bd.maxZ + 3, (i * 0.3819) % 1) + 0.8 * Math.cos(T * 0.25 + a), y = 0.3 + u * 3.2, c = D3[i % 3];
        const k = L.dream * Math.min(1, u * 5) * Math.min(1, (1 - u) * 4) * (0.55 + 0.45 * Math.sin(T * 1.3 + a * 3)) * 0.75; if (i % 4 === 3) put(x, y, z, 0.1, 0.95 * L.sun[0] * 0.6, 0.9 * L.sun[1] * 0.6, 1.0 * L.sun[2] * 0.6 + 0.3, Math.min(1, k * 1.6), 2, 0.3 * Math.sin(T * 0.6 + a)); else put(x, y, z, 0.11 + 0.1 * r, c[0] * k, c[1] * k, c[2] * k, 1, 6, 0); } }
    if (L.dream > 0.02 && this.season && this.season !== 3) { const se = this.season, nS = this.calm ? 12 : 34, sp = this.calm ? 0.5 : 1, C = this._sc ||= [[1.0, 0.62, 0.72], [1.0, 0.86, 0.88], [1.0, 0.5, 0.14], [0.86, 0.3, 0.16], [0.95, 0.72, 0.2]], lx = L.sun[0] * 0.55 + L.sky[0] * 0.7, ly = L.sun[1] * 0.55 + L.sky[1] * 0.7, lz = L.sun[2] * 0.55 + L.sky[2] * 0.7; // snow, blossom, or turning leaves, falling slowly
      for (let i = 0; i < nS; i++) { const a = i * 2.39996, r = (i * 0.618) % 1, u = (((i * 0.4142) % 1) + T * sp * (se === 1 ? 0.05 + 0.03 * r : 0.035 + 0.03 * r)) % 1, sw = (se === 1 ? 0.35 : 0.8) * sp, x = mix(bd.minX - 3, bd.maxX + 3, (i * 0.7548) % 1) + sw * Math.sin(T * 0.7 + a) + u * 1.2 * this.wind[0], z = mix(bd.minZ - 2, bd.maxZ + 2, (i * 0.5698) % 1) + sw * Math.cos(T * 0.55 + a) + u * 1.2 * this.wind[1], y = 0.15 + (1 - u) * 3.6, f = L.dream * Math.min(1, u * 6) * Math.min(1, (1 - u) * 8);
        if (se === 1) put(x, y, z, 0.035 + 0.035 * r, 1.25 * lx, 1.25 * ly, 1.3 * lz, f * 1.7, 0, 0); else { const c = C[se === 2 ? i % 2 : 2 + i % 3]; put(x, y, z, 0.08 + 0.045 * r, c[0] * lx, c[1] * ly, c[2] * lz, f, 4, T * sp * (0.6 + r) * (i & 1 ? 1 : -1) + a); } } }
    if (this.pathN > 1) { const Pp = this.pathP, n = this.pathN, g = this.pathA * (0.5 + 0.5 * Math.max(L.night, L.dream * 0.6)); for (let i = 1; i < n; i++) { const u = i / (n - 1), x = Pp[i * 2], z = Pp[i * 2 + 1]; if (Math.hypot(x - nod.x, z - nod.z) < 0.62) continue; const k = g * (1 - u * 0.85) * (0.85 + 0.15 * Math.sin(T * 3 - i * 0.7)); put(x, sim.heightAt(x, z) + 0.24, z, 0.15 - 0.06 * u, 1.5 * k, 1.2 * k, 0.72 * k, 1, 6, 0); } }
    if (this.hasCup && this.lampK > 0.01) { const c = this.course.def.cup, x = c[0] - Math.sin(this.yaw) * 0.5 + Math.cos(this.yaw) * 0.3, z = c[1] - Math.cos(this.yaw) * 0.5 - Math.sin(this.yaw) * 0.3, k = this.lampK * (0.3 + 0.5 * smooth(0.6, 1.4, L.lamp)); put(x, sim.heightAt(x, z) + 1.71, z, 0.8, 0.95 * k, 0.55 * k, 0.2 * k, 1, 6, 0); }
    if (!n) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 10); gl.useProgram(this.P.part.p); gl.bindVertexArray(this.vPart); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  _post(cam) {
    const gl = this.gl, o = this.rt, P = this.P, L = this.light, w = this.pw, h = this.ph; gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, o.sceneF); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, o.ms); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, (this._inv ||= [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]));
    gl.bindVertexArray(this.vNone); const pass = (p, src, dst, W, H, px, py, cut) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform2f(p.u.uPx, px, py); gl.uniform1f(p.u.uHdr, this.hdr ? 1 : 0); if (p.u.uCut) gl.uniform1f(p.u.uCut, cut || 0); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const [qw, qh] = o.q, [ew, eh] = o.e; pass(P.down, o.scene, o.aF, qw, qh, 1 / w, 1 / h, 0); pass(P.down, o.a, o.cF, ew, eh, 0.5 / qw, 0.5 / qh, mix(1.45, 0.8, smooth(0.1, 0.7, L.night))); pass(P.blur, o.c, o.dF, ew, eh, 1.6 / ew, 0); pass(P.blur, o.d, o.cF, ew, eh, 0, 1.6 / eh); pass(P.blur, o.c, o.dF, ew, eh, 3.4 / ew, 0); pass(P.blur, o.d, o.cF, ew, eh, 0, 3.4 / eh);
    pass(P.blur, o.a, o.bF, qw, qh, 1 / qw, 0); pass(P.blur, o.b, o.aF, qw, qh, 0, 1 / qh); pass(P.blur, o.a, o.bF, qw, qh, 1.7 / qw, 0); pass(P.blur, o.b, o.aF, qw, qh, 0, 1.7 / qh);
    const p = P.post, u = p.u; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, o.a); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, o.c); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, o.scene);
    const t = Math.tan(cam.fov / 2), a = cam.vw / cam.vh, s = L.sunScreen; gl.uniform1f(u.uHdr, this.hdr ? 1 : 0); gl.uniform1f(u.uT0, this.time); gl.uniform4f(u.uSharp, cam.sharp[0], cam.sharp[1], 0.3, 1); gl.uniform4f(u.uGrade, L.bloom * 0.5, L.exposure, L.vig, L.sat); gl.uniform4f(u.uLift, L.lift[0], L.lift[1], L.lift[2], clamp((L.con - 1) * 5, 0, 1)); gl.uniform4f(u.uGain, L.gain[0], L.gain[1], L.gain[2], L.fogAmt * 0.32);
    gl.uniform4f(u.uRayO, cam.eye[0], cam.eye[1], cam.eye[2], 0); gl.uniform4f(u.uRayF, cam.fwd[0], cam.fwd[1], cam.fwd[2], 0); gl.uniform4f(u.uRayX, cam.right[0] * t * a, cam.right[1] * t * a, cam.right[2] * t * a, 0); gl.uniform4f(u.uRayY, cam.up[0] * t, cam.up[1] * t, cam.up[2] * t, 0); gl.uniform4f(u.uFog, L.fog[0], L.fog[1], L.fog[2], L.fogAmt); if (u.uDream) gl.uniform4f(u.uDream, L.dream || 0, 0, 0, 0); const sl = Math.hypot(this.fd[SLOT.uSun], this.fd[SLOT.uSun + 2]) || 1; gl.uniform4f(u.uShaft, this.fd[SLOT.uSun] / sl, this.fd[SLOT.uSun + 2] / sl, s[0], s[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindTexture(gl.TEXTURE_2D, null);
  }
}
