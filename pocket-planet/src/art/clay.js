// A tiny clay sculptor. Shapes are flattened loops in world units; Canvas 2D rasterises each one to a mask,
// then the mask is inflated into a soft volume and lit from the upper left, so every piece reads as a real lump.

const TAU = Math.PI * 2;

// ---------- shapes: arrays of closed loops [[x,y,x,y,...], ...], all wound the same way so unions fill solid ----------
const wind = (l) => { let a = 0; const n = l.length; for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; a += l[i] * l[j + 1] - l[j] * l[i + 1]; } if (a < 0) { const r = []; for (let i = n - 2; i >= 0; i -= 2) r.push(l[i], l[i + 1]); return r; } return l; };
export const E = (x, y, rx, ry = rx, rot = 0) => {
  const l = [], c = Math.cos(rot), s = Math.sin(rot), n = 40;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, px = Math.cos(a) * rx, py = Math.sin(a) * ry; l.push(x + px * c - py * s, y + px * s + py * c); }
  return [wind(l)];
};
const cat = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
// smooth closed blob through points [[x,y],...]
export const B = (pts) => {
  const l = [], n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    for (let k = 0; k < 9; k++) l.push(cat(a[0], b[0], c[0], d[0], k / 9), cat(a[1], b[1], c[1], d[1], k / 9)); }
  return [wind(l)];
};
// tapered rounded limb along a smooth line, width w0 -> w1 (radii)
export const L = (pts, w0, w1 = w0) => {
  const q = [], n = pts.length, sub = n === 2 ? 1 : 7;
  for (let i = 0; i < n - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)];
    for (let k = 0; k < sub; k++) q.push([cat(a[0], b[0], c[0], d[0], k / sub), cat(a[1], b[1], c[1], d[1], k / sub)]); }
  q.push(pts[n - 1]);
  const out = [], m = q.length;
  for (let i = 0; i < m; i++) { const r = w0 + (w1 - w0) * i / (m - 1); out.push(E(q[i][0], q[i][1], r)[0]);
    if (i) { const r0 = w0 + (w1 - w0) * (i - 1) / (m - 1), dx = q[i][0] - q[i - 1][0], dy = q[i][1] - q[i - 1][1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      out.push(wind([q[i - 1][0] + nx * r0, q[i - 1][1] + ny * r0, q[i][0] + nx * r, q[i][1] + ny * r, q[i][0] - nx * r, q[i][1] - ny * r, q[i - 1][0] - nx * r0, q[i - 1][1] - ny * r0])); } }
  return out;
};
// polygon with rounded corners
export const P = (pts, r = 0.4) => {
  const l = [], n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
    const da = Math.hypot(a[0] - b[0], a[1] - b[1]), dc = Math.hypot(c[0] - b[0], c[1] - b[1]), ra = Math.min(r, da / 2) / da, rc = Math.min(r, dc / 2) / dc;
    const p = [b[0] + (a[0] - b[0]) * ra, b[1] + (a[1] - b[1]) * ra], q = [b[0] + (c[0] - b[0]) * rc, b[1] + (c[1] - b[1]) * rc];
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; l.push(u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]); } }
  return [wind(l)];
};
export const U = (...s) => s.flat();

// ---------- colour ----------
export const hex = (h) => { if (typeof h !== 'string') return h; const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const mix = (a, b, t) => { a = hex(a); b = hex(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const tones = new Map();
function tone(col) {
  const k = String(col); let t = tones.get(k); if (t) return t;
  const c = hex(col), lum = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
  // shade slides toward plum and keeps its saturation, light slides toward candle cream
  const f = 0.6 + lum * 0.08, sh = [c[0] * f + 14, c[1] * (f - 0.06) + 8, c[2] * f + 20];
  const li = mix(c, [255, 246, 222], 0.42);
  tones.set(k, t = { c, sh, li }); return t;
}

// ---------- noise ----------
const H = new Float32Array(4096); { let s = 7331; for (let i = 0; i < 4096; i++) { s = (s * 16807) % 2147483647; H[i] = s / 2147483647; } }
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = H[(xi + yi * 57) & 4095], b = H[(xi + 1 + yi * 57) & 4095], c = H[(xi + yi * 57 + 57) & 4095], d = H[(xi + 58 + yi * 57) & 4095];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Dents and grain depend only on the place in the sprite, so at atlas sizes they are worked out once per scale, a row at a time.
const TN = 512, tiles = new Map();
function tile(s) { let t = tiles.get(s); if (!t) { if (tiles.size > 2) tiles.clear(); tiles.set(s, t = { d: new Float32Array(TN * TN), f: new Float32Array(TN * TN), g: new Float32Array(TN * TN), ok: new Uint8Array(TN) }); } return t; }
function tileRow(t, s, r) { t.ok[r] = 1; const y = (r - 384) / s; for (let i = 0, j = r * TN; i < TN; i++, j++) { const x = (i - 256) / s; t.d[j] = noise(x * 0.55 + 31, y * 0.55 + 17) * 1.1 + noise(x * 1.5 + 3, y * 1.5) * 0.35; t.f[j] = noise(x * 7, y * 7 + 40) * 0.09; t.g[j] = (noise(x * 5.3, y * 5.3 + 11) - 0.5) * 2; } }
const ss = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

// ---------- blur (three box passes, fractional radius) ----------
let tmpA = new Float32Array(0);
function boxH(s, d, w, h, r) {
  const ri = Math.floor(r), fr = r - ri, inv = 1 / (2 * r + 1), fi = fr * inv, m0 = Math.min(w, ri + 1), m1 = Math.max(m0, w - ri - 1);
  for (let y = 0; y < h; y++) { const o = y * w; let acc = 0, x = 0;
    for (let i = 0; i <= ri && i < w; i++) acc += s[o + i];
    for (; x < m0; x++) { const q = x + ri + 1, b = q < w ? s[o + q] : 0; d[o + x] = acc * inv + fi * b; acc += b - (x - ri >= 0 ? s[o + x - ri] : 0); }
    for (; x < m1; x++) { const b = s[o + x + ri + 1]; d[o + x] = acc * inv + fi * (s[o + x - ri - 1] + b); acc += b - s[o + x - ri]; }
    for (; x < w; x++) { d[o + x] = acc * inv + fi * s[o + x - ri - 1]; acc -= s[o + x - ri]; }
  }
}
let accV = new Float32Array(512);
function boxV(s, d, w, h, r) { // running sum per column, walked row by row so memory stays warm
  const ri = Math.floor(r), fr = r - ri, inv = 1 / (2 * r + 1), fi = fr * inv; if (accV.length < w) accV = new Float32Array(w); const acc = accV; acc.fill(0, 0, w);
  for (let i = 0; i <= ri && i < h; i++) for (let x = 0, o = i * w; x < w; x++) acc[x] += s[o + x];
  for (let y = 0; y < h; y++) {
    const o = y * w, l = y - ri - 1, q = y + ri + 1, lo = l * w, qo = q * w, mo = (y - ri) * w;
    if (l >= 0 && q < h) for (let x = 0; x < w; x++) { const b = s[qo + x]; d[o + x] = acc[x] * inv + fi * (s[lo + x] + b); acc[x] += b - s[mo + x]; }
    else for (let x = 0; x < w; x++) { const b = q < h ? s[qo + x] : 0; d[o + x] = acc[x] * inv + fi * ((l >= 0 ? s[lo + x] : 0) + b); acc[x] += b - (y - ri >= 0 ? s[mo + x] : 0); }
  }
}
// Shadows are soft enough to work out at half size.
function blurSoft(a, w, h, sigma) {
  if (sigma < 2.4) return blur(a, w, h, sigma);
  const W = (w >> 1) + 1, H2 = (h >> 1) + 1, m = new Float32Array(W * H2), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const o = (y >> 1) * W, p = y * w; for (let x = 0; x < w; x++) m[o + (x >> 1)] += a[p + x] * 0.25; }
  const b = blur(m, W, H2, sigma / 2);
  for (let y = 0; y < h; y++) { const v = Math.max(0, (y - 0.5) / 2), Y = v | 0, fy = v - Y, o0 = Y * W, o1 = Math.min(H2 - 1, Y + 1) * W, p = y * w; for (let x = 0; x < w; x++) { const u = x ? (x - 0.5) / 2 : 0, X = u | 0, fx = u - X, X1 = X + 1 < W ? X + 1 : X, t = b[o0 + X] + (b[o0 + X1] - b[o0 + X]) * fx, q = b[o1 + X] + (b[o1 + X1] - b[o1 + X]) * fx; out[p + x] = t + (q - t) * fy; } }
  return out;
}
function blur(src, w, h, sigma) {
  const out = new Float32Array(src); if (sigma < 0.12) return out;
  if (tmpA.length < w * h) tmpA = new Float32Array(w * h);
  const r = Math.max(0.05, (Math.sqrt(4 * sigma * sigma + 1) - 1) / 2);
  for (let i = 0; i < 3; i++) { boxH(out, tmpA, w, h, r); boxV(tmpA, out, w, h, r); }
  return out;
}

let mc = null, mx = null;
const mask2d = (w, h) => {
  if (!mc) { mc = document.createElement('canvas'); mc.width = mc.height = 64; mx = mc.getContext('2d', { willReadFrequently: true }); }
  if (mc.width < w || mc.height < h) { mc.width = Math.max(mc.width, w); mc.height = Math.max(mc.height, h); }
  mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, w, h); return mx;
};

const LX = -0.40, LY = -0.70, LZ = 0.592;

export class Sculpt {
  // w,h in px; s px per unit; ox,oy px position of the unit origin (feet)
  constructor(w, h, s, ox, oy) { this.w = w; this.h = h; this.s = s; this.buf = new Float32Array(w * h * 4); this.m = [s, 0, 0, s, ox, oy]; this.st = []; this.last = null; this.ox = ox; this.oy = oy; }
  push() { this.st.push(this.m); return this; }
  pop() { this.m = this.st.pop(); return this; }
  move(x, y) { const m = this.m; this.m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]; return this; }
  turn(a, x = 0, y = 0) { this.move(x, y); const m = this.m, c = Math.cos(a), s = Math.sin(a); this.m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]]; return this.move(-x, -y); }
  size(kx, ky = kx, x = 0, y = 0) { this.move(x, y); const m = this.m; this.m = [m[0] * kx, m[1] * kx, m[2] * ky, m[3] * ky, m[4], m[5]]; return this.move(-x, -y); }

  // Add one lump. opts:
  //  round  inflation radius in units (default from the shape), puff bump strength (1), sh contact shadow 0..1,
  //  fuzz felt edge in units, grain 0..1, dent 0..1 thumb dents, gloss 0..1, to second colour (toward the bottom), marble second colour in swirls,
  //  lit: how much of the borrowed shading to keep (1)
  //  on: true paints it onto the previous lump (shares its volume and outline), soft: blurred edge in units, a: alpha, flat: no shading, add: light glow
  part(loops, col, o = {}) {
    const m = this.m, k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), s = this.s;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, inr = 0; const tl = [];
    for (const l of loops) {
      const t = new Float32Array(l.length); let ar = 0, pe = 0;
      for (let i = 0; i < l.length; i += 2) { const x = m[0] * l[i] + m[2] * l[i + 1] + m[4], y = m[1] * l[i] + m[3] * l[i + 1] + m[5]; t[i] = x; t[i + 1] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      for (let i = 0, n = l.length; i < n; i += 2) { const j = (i + 2) % n; ar += t[i] * t[j + 1] - t[j] * t[i + 1]; pe += Math.hypot(t[j] - t[i], t[j + 1] - t[i + 1]); }
      inr = Math.max(inr, Math.abs(ar) / (pe || 1)); tl.push(t);
    }
    const rPx = o.round != null ? o.round * k : inr * 0.92, fz = (o.fuzz || 0) * k, soft = (o.soft || 0) * k, shK = o.on || o.add ? 0 : (o.sh ?? 0.5), shB = Math.min(0.55 * k, 0.4 * k + rPx * 0.08);
    const tl9 = s <= 9 ? tile(s) : null, tx = (x) => (x + x0 - this.ox + 256) & 511; // shared texture
    const pad = Math.ceil(2 + fz * 2 + soft * 3 + (shK ? shB * 3 + 0.5 * k : 0));
    x0 = Math.max(0, Math.floor(x0) - pad); y0 = Math.max(0, Math.floor(y0) - pad); x1 = Math.min(this.w, Math.ceil(x1) + pad); y1 = Math.min(this.h, Math.ceil(y1) + pad);
    const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return this;
    const c = mask2d(w, h); c.fillStyle = '#fff'; c.beginPath();
    for (const t of tl) { c.moveTo(t[0] - x0, t[1] - y0); for (let i = 2; i < t.length; i += 2) c.lineTo(t[i] - x0, t[i + 1] - y0); c.closePath(); }
    c.fill();
    const px = c.getImageData(0, 0, w, h).data; let a = new Float32Array(w * h);
    for (let i = 0, j = 3; i < a.length; i++, j += 4) a[i] = px[j] / 255;
    const iu = 1 / s, ux = (x) => (x + x0 - this.ox) * iu, uy = (y) => (y + y0 - this.oy) * iu;
    if (fz > 0) { const b = blur(a, w, h, Math.max(0.35, fz * 0.75)), f = 2.6 / (o.fuzz * k / s), edge = Math.min(0.42, 0.5 / Math.max(1, fz * 1.1) + 0.2);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (b[i] > 0.02 && b[i] < 0.98) { const X = ux(x) * f, Y = uy(y) * f; const nn = noise(X, Y) * 0.6 + noise(X * 2.3 + 9, Y * 2.3) * 0.4; a[i] = ss(0.5 - edge, 0.5 + edge, b[i] + (nn - 0.5) * (o.hair ?? 0.55)); } else a[i] = b[i] >= 0.98 ? 1 : 0; }
    if (soft > 0) a = blur(a, w, h, soft);
    const B4 = this.buf, W = this.w, al = o.a ?? 1;

    if (o.add) { const g = hex(col); for (let y = 0, i = 0; y < h; y++) { let j = ((y + y0) * W + x0) * 4; for (let x = 0; x < w; x++, i++, j += 4) { const q = a[i] * al; if (q <= 0) continue; const u = 1 - q; for (let z = 0; z < 3; z++) B4[j + z] = g[z] * q + B4[j + z] * u; B4[j + 3] = q + B4[j + 3] * u; } } return this; }

    // contact shadow on whatever is already there
    let under = false; if (shK > 0) for (let y = y0; y < y1 && !under; y++) for (let j = (y * W + x0) * 4 + 3, e = j + w * 4; j < e; j += 4) if (B4[j] > 0) { under = true; break; }
    if (under) { const b = blurSoft(a, w, h, shB), dx = Math.round(0.16 * k), dy = Math.round(0.34 * k);
      for (let y = 0; y < h; y++) { const yy = y - dy; if (yy < 0) continue; let j = ((y + y0) * W + x0) * 4; for (let x = 0; x < w; x++, j += 4) { const xx = x - dx; if (xx < 0 || B4[j + 3] <= 0) continue; const q = b[yy * w + xx] * shK; if (q > 0.004) { B4[j] *= 1 - q * 0.72; B4[j + 1] *= 1 - q * 0.8; B4[j + 2] *= 1 - q * 0.66; } } } }

    // shading: normals from the inflated mask, or borrowed from the lump underneath
    let t = null, spec = null, par = o.on ? this.last : null;
    if (!par && !o.flat) {
      const sg = Math.max(0.4, rPx * 0.52), b = blur(a, w, h, sg), puff = (o.puff ?? 1) * 1.9 * Math.max(sg / 0.52, 0.9), gr = (o.grain ?? 0.5), dn = (o.dent ?? 0.5), gl = o.gloss || 0;
      t = new Float32Array(w * h); spec = gl ? new Float32Array(w * h) : null; const fr = 1.9, du = 0.33 / (s / k);
      // dents live in units so they look the same at every size, and fade out when they would be under a pixel
      const dk = dn * 0.42 * ss(2, 7, s), gk = gr * 0.5 * ss(4, 14, s);
      let nh = null; if (dk + gk > 0.001) { nh = new Float32Array(w * h); if (tl9) for (let y = 0, i = 0; y < h; y++) { const R = (y + y0 - this.oy + 384) & 511; if (!tl9.ok[R]) tileRow(tl9, s, R); for (let x = 0; x < w; x++, i++) if (a[i] > 0) { const q = R * TN + tx(x); nh[i] = tl9.d[q] * dk + tl9.f[q] * gk; } }
        else for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (a[i] > 0) { const X = ux(x), Y = uy(y); nh[i] = noise(X * 0.55 + 31, Y * 0.55 + 17) * 1.1 * dk + noise(X * 1.5 + 3, Y * 1.5) * 0.35 * dk + noise(X * 7, Y * 7 + 40) * 0.09 * gk; } }
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (a[i] <= 0) continue;
        const l = x ? i - 1 : i, r = x < w - 1 ? i + 1 : i, u = y ? i - w : i, d = y < h - 1 ? i + w : i;
        let gx = (b[r] - b[l]) * 0.5 * puff, gy = (b[d] - b[u]) * 0.5 * puff;
        if (nh && a[l] > 0 && a[r] > 0 && a[u] > 0 && a[d] > 0) { gx -= (nh[r] - nh[l]) * 0.5 * s; gy -= (nh[d] - nh[u]) * 0.5 * s; }
        const nz = 1 / Math.sqrt(1 + gx * gx + gy * gy), nx = -gx * nz, ny = -gy * nz, dd = nx * LX + ny * LY + nz * LZ;
        // t: -1 full shade .. 0 base .. +1 full light ; warm bounce on the lower right rim
        let q = dd < LZ ? -ss(0, 0.95, LZ - dd) : (dd - LZ) / (1 - LZ); q -= (1 - nz) * 0.12; const rim = (1 - nz) * Math.max(0, nx * 0.5 + ny * 0.62) * 0.7;
        t[i] = q; if (rim > 0.01 && q < 0) t[i] = q + Math.min(rim, 0.3);
        if (spec) { const hh = nx * -0.24 + ny * -0.42 + nz * 0.875; spec[i] = gl * Math.pow(Math.max(0, hh), 26); } }
    }
    const T = tone(col), T2 = o.to || o.marble ? tone(o.to || o.marble) : null, gr = (o.grain ?? 0.5) * 0.055;
    for (let y = 0, i = 0; y < h; y++) { let j = ((y + y0) * W + x0) * 4; const R = (y + y0 - this.oy + 384) & 511; if (tl9 && gr && !tl9.ok[R]) tileRow(tl9, s, R); for (let x = 0; x < w; x++, i++, j += 4) {
      let q = a[i] * al; if (q <= 0) continue; let tt = 0, sp = 0;
      if (par) { const X = x + x0 - par.x0, Y = y + y0 - par.y0; if (X < 0 || Y < 0 || X >= par.w || Y >= par.h) continue; const pi = Y * par.w + X; q *= par.a[pi]; if (q <= 0) continue; tt = par.t ? par.t[pi] * (o.lit ?? 1) : 0; sp = par.spec ? par.spec[pi] : 0; }
      else if (t) { tt = t[i]; sp = spec ? spec[i] : 0; }
      let c0 = T.c, s0 = T.sh, l0 = T.li, f = 0;
      if (T2) f = o.to ? ss(0.1, 0.95, (y - pad) / Math.max(1, h - 2 * pad)) : ss(0.42, 0.62, noise(ux(x) * 0.42 + noise(ux(x) * 0.5, uy(y) * 0.5) * 2.2, uy(y) * 0.62 + 5));
      const g = gr ? 1 + (tl9 ? tl9.g[R * TN + tx(x)] : (noise(ux(x) * 5.3, uy(y) * 5.3 + 11) - 0.5) * 2) * gr : 1;
      const wa = tt < 0 ? -tt : tt * 0.85, hi = tt < 0 ? s0 : l0, u = 1 - q;
      for (let z = 0; z < 3; z++) { let v = c0[z] + (hi[z] - c0[z]) * wa; if (f > 0) { const h2 = tt < 0 ? T2.sh[z] : T2.li[z], v2 = T2.c[z] + (h2 - T2.c[z]) * wa; v += (v2 - v) * f; } v = v * g + (255 - v) * sp; B4[j + z] = v * q + B4[j + z] * u; }
      B4[j + 3] = q + B4[j + 3] * u;
    } }
    if (!o.on) this.last = { x0, y0, w, h, a, t, spec };
    return this;
  }
  // where a hat would sit, in units from the anchor: brim centre, scale, tilt (read by dev/export-heads.mjs)
  head(x, y, s = 1, r = 0) { const m = this.m, k = this.s; this.hat = { x: (m[0] * x + m[2] * y + m[4] - this.ox) / k, y: (m[1] * x + m[3] * y + m[5] - this.oy) / k, s: s * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) / k, rot: r + Math.atan2(m[1], m[0]) }; return this; }
  // little shared features
  eye(x, y, r = 0.55, open = 1) {
    r = Math.max(r, Math.min(r * 1.3, 1.2 / this.s)); // never lose the eyes at tiny sizes
    if (open > 0.5) { this.part(E(x, y, r * 0.92, r * 1.08), '#2c2027', { sh: 0, grain: 0, dent: 0, puff: 0.5 }); this.part(E(x - r * 0.26, y - r * 0.38, r * 0.36), '#fff8ea', { sh: 0, flat: 1, grain: 0 }); }
    else this.part(L([[x - r * 1.05, y - r * 0.18], [x - r * 0.62, y + r * 0.24], [x, y + r * 0.42], [x + r * 0.62, y + r * 0.24], [x + r * 1.05, y - r * 0.18]], r * 0.3), '#2c2027', { sh: 0, flat: 1, grain: 0 });
    return this;
  }
  smile(x, y, r = 0.5, col = '#5b3038') { return this.part(L([[x - r, y - r * 0.25], [x - r * 0.58, y + r * 0.24], [x, y + r * 0.42], [x + r * 0.58, y + r * 0.24], [x + r, y - r * 0.25]], Math.max(0.13, r * 0.24)), col, { sh: 0, flat: 1, grain: 0 }); }
  blush(x, y, r = 0.7, col = '#ec7f72') { return this.part(E(x, y, r * 1.15, r * 0.8), col, { sh: 0, flat: 1, soft: r * 0.32, a: 0.62, grain: 0 }); }
  stitch(pts, col = '#fbeccd', w = 0.14, dash = 0.7, gap = 0.55) { // running stitch along a polyline
    let acc = 0; const seg = dash + gap;
    for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(d / seg));
      for (let q = 0; q < n; q++) { const a = (q + gap / seg / 2) / n, b = (q + 1 - gap / seg / 2) / n; this.part(L([[ax + (bx - ax) * a, ay + (by - ay) * a], [ax + (bx - ax) * b, ay + (by - ay) * b]], w), col, { sh: 0.35, grain: 0, dent: 0 }); } }
    return this;
  }
  // write premultiplied floats out to a canvas context
  blit(ctx, x, y, cx = 0, cy = 0, cw = this.w, ch = this.h) {
    const im = ctx.createImageData(cw, ch), d = im.data, b = this.buf;
    for (let r = 0, i = 0; r < ch; r++) { let j = ((r + cy) * this.w + cx) * 4; for (let q = 0; q < cw; q++, i += 4, j += 4) { const a = b[j + 3]; if (a <= 0.002) continue; d[i] = b[j] / a + 0.5; d[i + 1] = b[j + 1] / a + 0.5; d[i + 2] = b[j + 2] / a + 0.5; d[i + 3] = a * 255 + 0.5; } }
    ctx.putImageData(im, x, y);
  }
  bounds(th = 0.02) {
    const b = this.buf, w = this.w, h = this.h; let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0, j = 3; y < h; y++) for (let x = 0; x < w; x++, j += 4) if (b[j] > th) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
}
