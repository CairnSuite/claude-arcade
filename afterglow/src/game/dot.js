// A small glowing dash that lies on the ground; the teaching ring is made of them.
export function makeDot() {
  const L = 0.24, W = 0.075, n = 10, pos = [0, 0, 0], idx = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c) * (L - W) + c * W, 0, s * W); idx.push(0, 1 + (i + 1) % n, 1 + i); }
  const m = pos.length / 3, nrm = new Float32Array(m * 3), col = new Float32Array(m * 3); for (let i = 0; i < m; i++) { nrm[i * 3 + 1] = 1; col[i * 3] = 1; col[i * 3 + 1] = 0.72; col[i * 3 + 2] = 0.38; }
  return { pos: new Float32Array(pos), nrm, col, em: new Float32Array(m).fill(1.4), mat: new Float32Array(m), idx: new Uint16Array(idx) };
}
