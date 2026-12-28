// Ground, water, jelly. Everything lives on N columns in planet-local angle.
import { N, TAU, clamp, wrap, smooth } from '../config.js';
export const DA = TAU / N;
export const col = (a) => { const i = Math.floor(((a % TAU) + TAU) % TAU / DA); return i >= N ? N - 1 : i; };
const M = 128, MODES = 7;
const COS = [], SIN = [];
for (let n = 0; n <= MODES; n++) { COS.push(new Float32Array(N)); SIN.push(new Float32Array(N)); for (let i = 0; i < N; i++) { COS[n][i] = Math.cos(n * i * DA); SIN[n][i] = Math.sin(n * i * DA); } }
// scratch for the cyclic tridiagonal solve and the water limiter
const K = new Float64Array(N), cp = new Float64Array(N), dp = new Float64Array(N), up = new Float64Array(N), H = new Float64Array(N), lim = new Float64Array(N);

export function makeTerrain(p, rnd) {
  p._vol = new Float64Array(N); p._q = new Float64Array(N); p._mob = new Float32Array(N); p._hard = new Float32Array(N);
  p._dv = new Float32Array(N); p._pd = new Float32Array(N);
  p._ma = new Float64Array(MODES + 1); p._mb = new Float64Array(MODES + 1); p._va = new Float64Array(MODES + 1); p._vb = new Float64Array(MODES + 1);
  p._u = new Float32Array(M); p._uv = new Float32Array(M); p._ub = new Float32Array(M);
  p._breath = 0; p._breathV = 0; p._soak = 0; p._paints = []; p._pending = []; p._calm = 0; p._wetTimer = 0; p._deep = 0; p._sinceQ = 0;
  if (rnd) { const ph = [0, 0, 0, 0].map(() => rnd() * TAU); for (let i = 0; i < N; i++) { const t = i * DA; p.ground[i] = p.R + 0.42 * Math.cos(2 * t + ph[0]) + 0.34 * Math.cos(3 * t + ph[1]) + 0.24 * Math.cos(5 * t + ph[2]) + 0.14 * Math.cos(7 * t + ph[3]); } }
}
export function meanR(p) { let s = 0; for (let i = 0; i < N; i++) s += p.ground[i]; return s / N; }
export function waterTotal(world) { const p = world.planet; let s = p._soak; for (let i = 0; i < N; i++) s += p._vol[i]; for (const q of p._pending) if (q.type === 'w') s += q.left; for (const c of world.clouds) s += c.wet; return s; }
export function depthFromVol(p) { for (let i = 0; i < N; i++) { const g = p.ground[i]; p.water[i] = Math.sqrt(g * g + 2 * p._vol[i] / DA) - g; } }

/** Pour matter in over time (the rock melting into the ground). type g|w, arc = sigma in units. */
export function pour(world, type, area, a, arc, secs, spread = 0) { if (area > 0) world.planet._pending.push({ type, area, left: area, a, arc, secs, spread }); }
export function paint(world, field, a, arc, amt, secs = 0.7) { world.planet._paints.push({ field, a, arc, amt, secs, left: secs }); }

function deposit(p, type, area, a, arc, spread) {
  const s = Math.max(arc / p.R, 0.03), span = Math.min(N >> 1, Math.ceil(3 * s / DA)), c = Math.floor((((a % TAU) + TAU) % TAU) / DA);
  let w = 0; for (let k = -span; k <= span; k++) w += Math.exp(-0.5 * (k * DA / s) ** 2);
  if (type === 'w') { for (let k = -span; k <= span; k++) p._vol[(c + k + N) % N] += area * Math.exp(-0.5 * (k * DA / s) ** 2) / w; return; }
  const local = area * (1 - spread), all = area * spread, amp = local / w / DA;
  for (let k = -span; k <= span; k++) { const i = (c + k + N) % N, e = Math.exp(-0.5 * (k * DA / s) ** 2); p.ground[i] += amp * e / p.ground[i]; if (p._mob[i] < e) p._mob[i] = e; }
  const lift = all / (N * DA) / p.R; for (let i = 0; i < N; i++) p.ground[i] += lift;
}

/** Push the ground around without changing its volume: + digs a basin, - raises. */
export function carve(p, a, arc, amp) {
  const s = arc / p.R; let m = 0; const c = ((a % TAU) + TAU) % TAU;
  for (let i = 0; i < N; i++) { const d = wrap(i * DA - c); const e = amp * (Math.exp(-0.5 * (d / s) ** 2) - 0.55 * Math.exp(-0.5 * ((Math.abs(d) - 2.1 * s) / (0.7 * s)) ** 2)); up[i] = e; m += e; if (Math.abs(d) < 3 * s && p._mob[i] < 0.5) p._mob[i] = 0.5; }
  m /= N; for (let i = 0; i < N; i++) p.ground[i] -= up[i] - m;
}

function slump(p, dt) {
  const dx = p.R * DA; let any = false; const sz = p.R / 92;
  for (let i = 0; i < N; i++) {
    const j = i + 1 === N ? 0 : i + 1, s = Math.abs(p.ground[j] - p.ground[i]) / dx, mob = Math.max(p._mob[i], p._mob[j]), rep = 0.36 + p._hard[i] * 1.3;
    const D = (260 * sz + 26) * mob + 120 * sz * smooth(rep, rep + 0.5, s) + 0.02 + (p.water[i] > 2 && p.water[j] > 2 ? 3 * sz : 1.6 * sz * (1 - Math.min(1, p._hard[i])));
    K[i] = D * dt / (dx * dx); if (mob > 0.01 || s > rep) any = true;
    p._mob[i] *= 1 - 1.5 * dt;
  }
  if (!any) return;
  // (1+Kl+Kr) x_i - Kl x_{i-1} - Kr x_{i+1} = g_i, cyclic, Sherman-Morrison; flux form so the sum is conserved
  const g = p.ground, a0 = -K[N - 1], cN = -K[N - 1], b0 = 1 + K[N - 1] + K[0], gam = -b0;
  const B0 = b0 - gam, BN = 1 + K[N - 2] + K[N - 1] - a0 * cN / gam;
  let bet = B0; cp[0] = -K[0] / bet; dp[0] = g[0] / bet; up[0] = gam / bet;
  for (let i = 1; i < N; i++) {
    const lo = -K[i - 1], hi = i === N - 1 ? 0 : -K[i], b = i === N - 1 ? BN : 1 + K[i - 1] + K[i];
    bet = b - lo * cp[i - 1]; cp[i] = hi / bet; dp[i] = (g[i] - lo * dp[i - 1]) / bet; up[i] = ((i === N - 1 ? cN : 0) - lo * up[i - 1]) / bet;
  }
  for (let i = N - 2; i >= 0; i--) { dp[i] -= cp[i] * dp[i + 1]; up[i] -= cp[i] * up[i + 1]; }
  const f = (dp[0] + a0 * dp[N - 1] / gam) / (1 + up[0] + a0 * up[N - 1] / gam);
  for (let i = 0; i < N; i++) g[i] = dp[i] - f * up[i];
}

function water(p, dt, spinAcc) {
  const R = p.R, dx = R * DA, q = p._q, v = p._vol, g = p.ground, w = p.water, dsp = p.disp;
  let mx = 0; for (let i = 0; i < N; i++) { H[i] = g[i] + w[i] + 0.45 * dsp[i]; if (w[i] > mx) mx = w[i]; }
  if (mx < 1e-5) return;
  const cMax = 0.6 * dx / dt, G = Math.min(1500, cMax * cMax / Math.max(mx, 1.5)), push = clamp(-spinAcc * R, -420, 420);
  for (let i = 0; i < N; i++) {
    const j = i + 1 === N ? 0 : i + 1, gi = g[i] + 0.45 * dsp[i], gj = g[j] + 0.45 * dsp[j];
    const hf = Math.max(H[i], H[j]) - Math.max(gi, gj);
    if (hf <= 1e-4) { q[i] = 0; continue; }
    let f = q[i] + dt * hf * (G * (H[i] - H[j]) / dx + push * Math.min(1, hf / 3));
    f /= 1 + dt * (0.42 + 1.6 / (hf * hf + 0.05));
    const m = hf * cMax * 0.8; q[i] = f > m ? m : f < -m ? -m : f;
  }
  // a touch of viscosity keeps the grid quiet
  let prev = q[N - 1]; const first = q[0];
  for (let i = 0; i < N; i++) { const cur = q[i], nx = i + 1 === N ? first : q[i + 1]; if (cur !== 0) q[i] = cur + 0.06 * (prev + nx - 2 * cur); prev = cur; }
  for (let i = 0; i < N; i++) { const l = i ? i - 1 : N - 1, out = (q[i] > 0 ? q[i] : 0) + (q[l] < 0 ? -q[l] : 0); lim[i] = out > 0 ? Math.min(1, v[i] * 0.98 / (out * dt)) : 1; }
  for (let i = 0; i < N; i++) { const j = i + 1 === N ? 0 : i + 1; if (q[i] > 0) q[i] *= lim[i]; else q[i] *= lim[j]; const f = q[i] * dt; v[i] -= f; v[j] += f; }
}

/** Damped jelly: modes 1..7 plus a ring wave running both ways round. */
function jelly(world, dt) {
  const p = world.planet, stiff = 1 / Math.sqrt(0.55 + p.R / 92), bounce = world._sky.bounce;
  p._breathV += (-60 * p._breath - 3.2 * p._breathV) * dt; p._breath += p._breathV * dt;
  p._bp = (p._bp || 0) + dt * (p.face.mood === 'sleep' ? 1.7 : 2.3);
  p.disp.fill(p._breath + (0.35 + p.R * 0.004) * Math.sin(p._bp));
  for (let n = 1; n <= MODES; n++) {
    const om = (n === 1 ? 17 : 12 + 4.6 * n) * stiff, z = (0.1 + 0.018 * n) / bounce;
    p._va[n] += (-om * om * p._ma[n] - 2 * z * om * p._va[n]) * dt; p._ma[n] += p._va[n] * dt;
    p._vb[n] += (-om * om * p._mb[n] - 2 * z * om * p._vb[n]) * dt; p._mb[n] += p._vb[n] * dt;
    const a = p._ma[n], b = p._mb[n]; if (Math.abs(a) + Math.abs(b) < 1e-3) continue;
    const C = COS[n], S = SIN[n], d = p.disp; for (let i = 0; i < N; i++) d[i] += a * C[i] + b * S[i];
  }
  const u = p._u, uv = p._uv, k = (4.6 * M / TAU) ** 2; let on = 0;
  for (let i = 0; i < M; i++) { const l = u[(i + M - 1) % M], r = u[(i + 1) % M]; uv[i] += (k * (l + r - 2 * u[i]) - 14 * u[i]) * dt; uv[i] *= 1 - 2.4 * dt / bounce; }
  for (let i = 0; i < M; i++) { u[i] += uv[i] * dt; on = Math.max(on, Math.abs(u[i])); }
  if (on > 1e-3) for (let i = 0; i < N; i++) { const x = i * M / N, k0 = x | 0, f = x - k0, s = f * f * (3 - 2 * f); p.disp[i] += u[k0] * (1 - s) + u[(k0 + 1) % M] * s; }
  const cap = p.R * 0.24; for (let i = 0; i < N; i++) { const d = p.disp[i]; p.disp[i] = d > cap * 0.5 || d < -cap * 0.5 ? Math.sign(d) * cap * (1 - 0.5 * Math.exp(1 - Math.abs(d) / (cap * 0.5))) : d; p._dv[i] = (p.disp[i] - p._pd[i]) / dt; p._pd[i] = p.disp[i]; }
}
/** Dent the jelly inward at local angle a by about `dent` units (negative pulls out). */
export function dent(p, a, amt, ripple = 1) {
  const W = [0, 0.1, 0.3, 0.22, 0.15, 0.1, 0.08, 0.05], stiff = 1 / Math.sqrt(0.55 + p.R / 92);
  for (let n = 1; n <= MODES; n++) { const om = (n === 1 ? 17 : 12 + 4.6 * n) * stiff; p._va[n] -= amt * W[n] * om * Math.cos(n * a); p._vb[n] -= amt * W[n] * om * Math.sin(n * a); }
  const c = ((a % TAU) + TAU) % TAU / TAU * M;
  for (let k = -9; k <= 9; k++) { const i = ((Math.round(c) + k) % M + M) % M, d = Math.round(c) + k - c; p._uv[i] -= amt * ripple * 13 * Math.exp(-0.5 * (d / 3) ** 2); }
  p._breathV += amt * 1.1;
}
/** Knock water away from local angle a. */
export function knock(p, a, power, arc) {
  const s = arc / p.R; let hit = 0;
  for (let i = 0; i < N; i++) { const d = wrap((i + 1) * DA - a); if (Math.abs(d) > 4 * s) continue; const e = Math.exp(-0.5 * (d / s) ** 2) * d / s; p._q[i] += e * power * Math.min(p.water[i], 12); hit += p.water[i]; }
  return hit;
}

export function stepTerrain(world, dt) {
  const p = world.planet;
  for (let k = p._pending.length - 1; k >= 0; k--) { const m = p._pending[k], d = Math.min(m.left, m.area * dt / m.secs); deposit(p, m.type, d, m.a, m.arc, m.spread); m.left -= d; if (m.left <= 1e-9) p._pending.splice(k, 1); }
  jelly(world, dt); slump(p, dt);
  const acc = (p.spinVel - (p._sv ?? p.spinVel)) / dt; p._sv = p.spinVel; p._acc = (p._acc || 0) + (acc - (p._acc || 0)) * Math.min(1, dt * 25);
  depthFromVol(p); water(p, dt / 2, p._acc); depthFromVol(p); water(p, dt / 2, p._acc); depthFromVol(p);
  p.R = meanR(p);
  // thin films soak in and spring up again in the deepest sea, so hills dry off and no water is lost
  const n0 = (p._scan = ((p._scan || 0) + 64) % N);
  for (let i = n0; i < n0 + 64; i++) if (p.water[i] < 0.28 && p._vol[i] > 0) { const t = p._vol[i] * Math.min(1, dt * 8 * 1.1); p._vol[i] -= t; p._soak += t; }
  if (n0 === 0) { let b = -1e9; for (let i = 0; i < N; i++) { const s = p.water[i] * 3 - p.ground[i]; if (s > b) { b = s; p._deep = i; } } }
  if (p._soak > 1e-6) { const t = p._soak * Math.min(1, dt * 0.9); p._soak -= t; deposit(p, 'w', t, (p._deep + 0.5) * DA, 5, 0); }
  // fields at 30 Hz
  p._ft = (p._ft || 0) + dt; if (p._ft >= 1 / 30) { fields(world, p._ft); p._ft = 0; }
}

const tmp = new Float32Array(N);
// clay settles back towards a ball: the broadest bulges sag, the hills on top stay
const CAP = [0, 0.014, 0.026, 0.027, 0.026];
function settle(p, dt) {
  const g = p.ground; for (let n = 1; n <= 4; n++) { const C = COS[n], S = SIN[n]; let a = 0, b = 0; for (let i = 0; i < N; i++) { a += g[i] * C[i]; b += g[i] * S[i]; } a *= 2 / N; b *= 2 / N; const m = Math.hypot(a, b), cap = CAP[n] * p.R + 1.5 * clamp(1.35 - p.R / 66); if (m <= cap) continue; const k = (m - cap) / m * Math.min(1, dt * 1.1); a *= k; b *= k; for (let i = 0; i < N; i++) g[i] -= a * C[i] + b * S[i]; }
  // Seas dig themselves a little deeper, peaks round off, and the silt builds up low shores: broad soft land, not spikes.
  let wet = 0, sea = 0; for (let i = 0; i < N; i++) if (p.water[i] > 0.8) { wet++; sea += g[i] + p.water[i]; }
  if (wet === N) return; sea = wet ? sea / wet : p.R * 0.97; const d = clamp((wet / N - 0.29) * 7) * dt * (1 + p.R * 0.02), hi = sea + p.R * 0.055, low = p.R * 0.895; let got = 0, room = 0;
  for (let i = 0; i < N; i++) { const w = p.water[i]; let e = 0; if (w > 0.8) e = d * Math.min(1, w / (p.R * 0.05)) * clamp(2.2 - w / (p.R * 0.041)); else if (g[i] > hi) e = (g[i] - hi) * Math.min(1, dt * 0.8) * (1 - Math.min(1, p._hard[i])); if (g[i] < low) e += (g[i] - low) * Math.min(1, dt * 1.5); g[i] -= e; got += e; if (w < 1.6) room += (H[i] = clamp(1.05 - (g[i] - sea) / (p.R * 0.04))); else H[i] = 0; }
  if (room > 1) for (let i = 0; i < N; i++) g[i] += got * H[i] / room; else for (let i = 0; i < N; i++) g[i] += got / N;
}
function fields(world, dt) {
  const p = world.planet, cold = world._sky.cold; settle(p, dt);
  for (let k = p._paints.length - 1; k >= 0; k--) {
    const m = p._paints[k], f = p[m.field], d = Math.min(m.left, dt) / m.secs * 1.7, u = 1 - m.left / m.secs, s = m.arc / p.R * (0.28 + 0.72 * u * (2 - u)); m.left -= dt; // spreads outward
    const c = Math.floor((((m.a % TAU) + TAU) % TAU) / DA), span = Math.min(N >> 1, Math.ceil(2.4 * s / DA));
    for (let j = -span; j <= span; j++) { const i = (c + j + N) % N; f[i] = clamp(f[i] + m.amt * d * Math.exp(-0.5 * (j * DA / s) ** 4)); }
    if (m.left <= 0) p._paints.splice(k, 1);
  }
  // moisture: sweep both ways from the water
  let w = 0; const reach = Math.exp(-DA * p.R / 26);
  for (let k = 0; k < 2 * N; k++) { const i = k % N; w = p.water[i] > 0.6 ? 1 : w * reach; tmp[i] = k < N ? w : Math.max(tmp[i], w); }
  w = 0; for (let k = 2 * N - 1; k >= 0; k--) { const i = k % N; w = p.water[i] > 0.6 ? 1 : w * reach; if (w > tmp[i]) tmp[i] = w; }
  const g = p.green, sn = p.snow, h = p.heat, dd = Math.min(0.24, dt * 14 / (p.R * DA) ** 2); let pg = g[N - 1], ph = h[N - 1]; const g0 = g[0], h0 = h[0];
  for (let i = 0; i < N; i++) {
    const j = i + 1 === N ? 0 : i + 1, ng = j ? g[j] : g0, nh = j ? h[j] : h0, cg = g[i], ch = h[i], wet = p.water[i];
    const m = Math.max(tmp[i], p._rain[i]);
    let v = cg + dd * 1.1 * (pg + ng - 2 * cg);
    if (wet > 0.8) v -= dt * 0.35 * Math.min(wet, 3);
    else v += dt * (v > 0.02 ? 0.75 * v * (1 - v) * (0.25 + m) : 0) - dt * 0.03 * v * (1 - m) * (v > 0.45 ? 1 : 0.2);
    v -= dt * (Math.max(0, ch - 0.5) * 1.6 + Math.max(0, sn[i] - 0.45) * 0.5) * v;
    g[i] = clamp(v);
    let s = sn[i]; s -= dt * (ch * 0.5 + (wet > 1 ? 0.25 : 0) + (cold ? -0.02 * (p.ground[i] > p.R + 3 ? 1 : 0) : 0.0012)); sn[i] = clamp(s);
    h[i] = clamp(ch + dd * 0.25 * (ph + nh - 2 * ch) - dt * ch * (wet > 1 ? 0.03 : 0.018) );
    p._rain[i] = Math.max(0, p._rain[i] - dt * 0.09);
    pg = cg; ph = ch;
  }
  p._moist = tmp;
}
