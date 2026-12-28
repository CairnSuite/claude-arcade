// Small WebGL2 and matrix helpers.
export function program(gl, vs, fs, name) {
  const p = gl.createProgram(), sh = [];
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); sh.push(o);
  }
  return { p, sh, name, u: null };
}
// checking is separate from compiling so the driver can compile every program in parallel
export function finish(gl, q, frameBlock) {
  gl.linkProgram(q.p);
  return () => {
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = q.sh.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(q.p);
      throw new Error(`shader ${q.name}: ${log}`);
    }
    q.u = {};
    const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(q.p, i), k = a.name.replace('[0]', ''); const l = gl.getUniformLocation(q.p, a.name); if (l) q.u[k] = l; }
    const b = gl.getUniformBlockIndex(q.p, frameBlock); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(q.p, b, 0);
    for (const s of q.sh) gl.deleteShader(s); q.sh = null;
  };
}
export function texture(gl, { w, h, internal, format, type, data = null, filter = gl.LINEAR, min, wrap = gl.CLAMP_TO_EDGE, mips = false }) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min || (mips ? gl.LINEAR_MIPMAP_LINEAR : filter)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
/** attrs: [[location, size, type, normalized, stride, offset, divisor, buffer], ...] */
export function vao(gl, attrs, index) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  for (const [loc, size, type, norm, stride, off, div, buf] of attrs) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, stride, off); if (div) gl.vertexAttribDivisor(loc, div);
  }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null); return v;
}
export function buffer(gl, data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; }

export const mat4 = () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
export function perspective(o, fovy, aspect, n, f) { const t = 1 / Math.tan(fovy / 2); o.fill(0); o[0] = t / aspect; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }
export function mul(o, a, b) {
  for (let c = 0; c < 4; c++) { const x = b[c * 4], y = b[c * 4 + 1], z = b[c * 4 + 2], w = b[c * 4 + 3]; for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * x + a[r + 4] * y + a[r + 8] * z + a[r + 12] * w; }
  return o;
}
// quaternions [x,y,z,w]
export function qmul(o, a, b) { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3]; o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; }
export function qslerp(o, a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, d * s);
  let k0 = 1 - t, k1 = t * s; if (d < 0.9995) { const w = Math.acos(d), i = 1 / Math.sin(w); k0 = Math.sin(k0 * w) * i; k1 = Math.sin(t * w) * i * s; }
  let l = 0; for (let i = 0; i < 4; i++) { o[i] = a[i] * k0 + b[i] * k1; l += o[i] * o[i]; } l = 1 / Math.sqrt(l || 1); for (let i = 0; i < 4; i++) o[i] *= l; return o;
}
// rotation whose columns are x,y,z axes -> quaternion
export function qbasis(o, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const tr = xx + yy + zz; let s;
  if (tr > 0) { s = Math.sqrt(tr + 1) * 2; o[3] = s / 4; o[0] = (yz - zy) / s; o[1] = (zx - xz) / s; o[2] = (xy - yx) / s; }
  else if (xx > yy && xx > zz) { s = Math.sqrt(1 + xx - yy - zz) * 2; o[3] = (yz - zy) / s; o[0] = s / 4; o[1] = (yx + xy) / s; o[2] = (zx + xz) / s; }
  else if (yy > zz) { s = Math.sqrt(1 + yy - xx - zz) * 2; o[3] = (zx - xz) / s; o[0] = (yx + xy) / s; o[1] = s / 4; o[2] = (zy + yz) / s; }
  else { s = Math.sqrt(1 + zz - xx - yy) * 2; o[3] = (xy - yx) / s; o[0] = (zx + xz) / s; o[1] = (zy + yz) / s; o[2] = s / 4; }
  return o;
}
