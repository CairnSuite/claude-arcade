import { inside } from './geom.js';
// One-unit grid of how painted the lot is.
export class Coverage {
  constructor(hx, hz) { this.hx = hx; this.hz = hz; this.w = Math.ceil(hx * 2); this.h = Math.ceil(hz * 2); this.g = new Float32Array(this.w * this.h); this.sum = 0; }
  at(x, z) { const i = Math.floor(x + this.hx), j = Math.floor(z + this.hz); return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.g[j * this.w + i]; }
  // Paints the loop, returns {fresh, total} in square units.
  paint(poly, amount = 0.9) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); z0 = Math.min(z0, poly[i + 1]); z1 = Math.max(z1, poly[i + 1]); }
    let fresh = 0, total = 0;
    const i0 = Math.max(0, Math.floor(x0 + this.hx)), i1 = Math.min(this.w - 1, Math.floor(x1 + this.hx)), j1 = Math.min(this.h - 1, Math.floor(z1 + this.hz));
    for (let j = Math.max(0, Math.floor(z0 + this.hz)); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!inside(poly, i + 0.5 - this.hx, j + 0.5 - this.hz)) continue;
      const k = j * this.w + i, c = this.g[k], n = Math.min(1, c + amount); fresh += (n - c) / amount; total++; this.g[k] = n; this.sum += n - c;
    }
    return { fresh, total };
  }
  fade(f) { let s = 0; for (let i = 0; i < this.g.length; i++) s += (this.g[i] *= f); this.sum = s; }
  get share() { return this.sum / this.g.length; }
}
