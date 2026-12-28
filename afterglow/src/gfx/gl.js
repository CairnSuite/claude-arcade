// Thin WebGL2 layer: context, capabilities, programs (parallel compile), textures, targets, camera.

export function createContext(canvas) {
  const opt = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  try { return canvas.getContext('webgl2', opt); } catch { return null; }
}

export function probe(gl, forceLDR = false) {
  // every flat varying here is per instance, so the cheap convention is safe; without it Safari rewrites index buffers
  const pv = gl.getExtension('WEBGL_provoking_vertex'); if (pv) pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL);
  const cbf = !forceLDR && gl.getExtension('EXT_color_buffer_float');
  const chf = !forceLDR && !cbf && gl.getExtension('EXT_color_buffer_half_float');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const LDR = { i: gl.RGBA8, f: gl.RGBA, t: gl.UNSIGNED_BYTE };
  const HALF = { i: gl.RGBA16F, f: gl.RGBA, t: gl.HALF_FLOAT };
  const PACK = { i: gl.R11F_G11F_B10F, f: gl.RGB, t: gl.HALF_FLOAT };
  const works = F => {
    while (gl.getError() && !gl.isContextLost());
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 2, F.i, 4, 4); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    if (ok) { gl.clearColor(0.5, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.generateMipmap(gl.TEXTURE_2D); ok = !gl.getError(); } // complete is not enough: it must clear and mip too
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t);
    return ok;
  };
  const half = !!(cbf || chf) && works(HALF);
  const pack = !!cbf && works(PACK);
  const COLOR = half ? (pack ? PACK : HALF) : LDR;
  let samples = 0;
  try { const s = gl.getInternalformatParameter(gl.RENDERBUFFER, COLOR.i, gl.SAMPLES); samples = s && s.length ? s[0] : 0; } catch { samples = 0; }
  for (let i = 0; i < 8 && gl.getError(); i++);
  return { hdr: half, HALF: half ? HALF : LDR, COLOR, LDR, aniso, par, samples };
}

// ---------- programs ----------
// Nothing compiles until start(); finish() collects the result. A pass asks .ok before it draws, so a program that is late or broken only costs its own effect.
export class Prog {
  constructor(gl, name, vs, fs) { this.gl = gl; this.name = name; this.vs = vs; this.fs = fs; this.u = {}; this.started = this.done = this.ok = false; }
  start() {
    if (this.started) return; this.started = true; const gl = this.gl;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    this.v = mk(gl.VERTEX_SHADER, this.vs); this.f = mk(gl.FRAGMENT_SHADER, this.fs);
    this.p = gl.createProgram(); gl.attachShader(this.p, this.v); gl.attachShader(this.p, this.f); gl.linkProgram(this.p);
  }
  finish(units) {
    if (this.done) return; const gl = this.gl, p = this.p; this.done = true;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.warn(`afterglow: shader ${this.name} left out: ${gl.getShaderInfoLog(this.v) || ''} ${gl.getShaderInfoLog(this.f) || ''} ${gl.getProgramInfoLog(p) || ''}`); return;
    }
    gl.useProgram(p);
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const a = gl.getActiveUniform(p, i), loc = gl.getUniformLocation(p, a.name);
      if (!loc) continue;
      const nm = a.name.replace('[0]', ''); this.u[nm] = loc;
      if (nm in units) gl.uniform1i(loc, units[nm]);
    }
    const b = gl.getUniformBlockIndex(p, 'Frame'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
    gl.deleteShader(this.v); gl.deleteShader(this.f); this.v = this.f = null; this.ok = true;
  }
  use() { this.gl.useProgram(this.p); return this.u; }
}

// Every program costs a phone the same fixed wait on first launch, however small it is. So small passes share one: merge() folds several shader
// stages with the same head into one source, choosing by uPick, and Pick is one of them, used just like a program.
export function merge(head, parts, shared = []) {
  const uses = new Set(), decl = new Map(), DECL = /(^|[;}\n])([ \t]*)((?:layout\([^)]*\)\s*)?(?:flat\s+)?(?:uniform|in|out)\s+\w+)\s+(\w+(?:\[\w+\])?(?:\s*,\s*\w+(?:\[\w+\])?)*)\s*;/;
  const body = parts.map((src, i) => {
    let b = src.slice(head.length); for (const c of shared) if (b.includes(c)) { uses.add(c); b = b.replace(c, () => ''); }
    b = b.replace(/\/\/[^\n]*/g, ''); for (let m; (m = DECL.exec(b));) { for (const n of m[4].split(',')) decl.set(n.trim(), m[3].replace(/\s+/g, ' ')); b = b.slice(0, m.index) + m[1] + '\n' + b.slice(m.index + m[0].length); }
    const own = new Set(); for (const m of b.matchAll(/(?:^|[;}\n])\s*(?:void|float|vec[234])\s+(\w+)\s*\([^)]*\)\s*\{/g)) own.add(m[1]);
    for (const n of own) b = b.replace(new RegExp('\\b' + n + '(?=\\s*\\()', 'g'), n + '_' + i);
    for (const m of b.matchAll(/#define\s+(\w+)/g)) b += '\n#undef ' + m[1]; return b;
  });
  return head + [...decl].map(([n, q]) => `${q} ${n};`).join('\n') + '\nuniform highp int uPick;\n' + shared.filter(c => uses.has(c)).join('\n') + '\n' + body.join('\n') + '\nvoid main(){' + parts.map((_, i) => `${i ? 'else ' : ''}${i < parts.length - 1 ? `if(uPick==${i})` : ''}main_${i}();`).join('') + '}';
}
export class Pick { constructor(p, i) { this.base = p; this.i = i; } get ok() { return this.base.ok; } use() { const u = this.base.use(); this.base.gl.uniform1i(u.uPick, this.i); return u; } }

// ---------- textures / targets ----------
export function tex(gl, w, h, F, { filter = gl.LINEAR, min, wrap = gl.CLAMP_TO_EDGE, levels = 1, aniso = null, maxAniso = 8 } = {}) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, levels, F.i, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min || (levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : filter));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(maxAniso, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
export const levelsFor = (w, h) => 1 + Math.floor(Math.log2(Math.max(w, h)));

export class Target {
  constructor(gl, w, h, F, { depth = false, samples = 0, ...texOpt } = {}) {
    this.gl = gl; this.w = w = Math.max(1, w | 0); this.h = h = Math.max(1, h | 0);
    this.tex = tex(gl, w, h, F, texOpt);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    this.ms = this.rc = this.rd = null;
    if (samples > 1) {
      this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
      this.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rc);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, F.i, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rc);
    }
    if (depth) {
      this.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rd);
      if (samples > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rd);
    }
    this.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    this.inval = depth ? [gl.DEPTH_ATTACHMENT] : null;
    this.invalMS = depth ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.COLOR_ATTACHMENT0];
  }
  bind() { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms || this.fb); gl.viewport(0, 0, this.w, this.h); }
  resolve() {
    const gl = this.gl;
    if (this.ms) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.fb);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, this.invalMS);
    } else if (this.inval) gl.invalidateFramebuffer(gl.FRAMEBUFFER, this.inval);
  }
  dispose() {
    const gl = this.gl; gl.deleteTexture(this.tex); gl.deleteFramebuffer(this.fb);
    if (this.ms) gl.deleteFramebuffer(this.ms);
    if (this.rc) gl.deleteRenderbuffer(this.rc);
    if (this.rd) gl.deleteRenderbuffer(this.rd);
  }
}

export function buffer(gl, data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b;
}
export function attr(gl, loc, size, stride, off, div = 0) {
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off); gl.vertexAttribDivisor(loc, div);
}

// deterministic rng; accepts 0..1 or integer seeds
export function rng(seed) {
  let s = ((seed > 1 ? Math.floor(seed) * 2654435761 : seed * 4294967296) >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- camera ----------
export const newCam = () => ({ vp: new Float32Array(16), r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1], x: 0, y: 0, z: 0, tan: 1, aspect: 1, dist: 1 });
export function cameraFrom(c, aspect, out, near = 0.4, far = 900) {
  let fx = c.tx - c.x, fy = c.ty - c.y, fz = c.tz - c.z; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = 1, ry = 0, rz = 0; const hl = Math.hypot(fx, fz);
  if (hl > 1e-4) { rx = -fz / hl; rz = fx / hl; }
  let ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
  const ro = c.roll || 0;
  if (ro) {
    const cs = Math.cos(ro), sn = Math.sin(ro), ax = rx * cs + ux * sn, ay = ry * cs + uy * sn, az = rz * cs + uz * sn;
    ux = ux * cs - rx * sn; uy = uy * cs - ry * sn; uz = uz * cs - rz * sn; rx = ax; ry = ay; rz = az;
  }
  const t = Math.tan((c.fov || 36) * Math.PI / 360), a = 1 / (t * aspect), b = 1 / t, m = out.vp;
  const A = (far + near) / (near - far), B = 2 * far * near / (near - far);
  const dx = -(rx * c.x + ry * c.y + rz * c.z), dy = -(ux * c.x + uy * c.y + uz * c.z), dz = fx * c.x + fy * c.y + fz * c.z;
  m[0] = rx * a; m[1] = ux * b; m[2] = -fx * A; m[3] = fx;
  m[4] = ry * a; m[5] = uy * b; m[6] = -fy * A; m[7] = fy;
  m[8] = rz * a; m[9] = uz * b; m[10] = -fz * A; m[11] = fz;
  m[12] = dx * a; m[13] = dy * b; m[14] = dz * A + B; m[15] = -dz;
  out.r[0] = rx; out.r[1] = ry; out.r[2] = rz; out.u[0] = ux; out.u[1] = uy; out.u[2] = uz; out.f[0] = fx; out.f[1] = fy; out.f[2] = fz;
  out.x = c.x; out.y = c.y; out.z = c.z; out.tan = t; out.aspect = aspect; out.dist = fl;
  return out;
}
