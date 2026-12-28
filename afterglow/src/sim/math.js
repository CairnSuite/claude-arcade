export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const lerpAngle = (a, b, t) => a + wrap(b - a) * t;
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
export const easeOut = t => 1 - (1 - t) * (1 - t) * (1 - t);
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeBack = t => { const c = 1.9, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
export function rng(seed) {
  let a = (seed | 0) || 1;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Critically damped spring step. Writes o[k], o[v].
export function spring(o, k, v, target, omega, dt) {
  const d = o[k] - target, e = Math.exp(-omega * dt), t = (o[v] + omega * d) * dt;
  o[v] = (o[v] - omega * t) * e; o[k] = target + (d + t) * e;
}
