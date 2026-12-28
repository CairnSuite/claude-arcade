// Autopilot for tests. It drives the way a person does: down one lane, back up the other, a detour to a glint,
// a shove at the hill, with a thumb that wavers and a moment's thought between runs.
// profile('good') is a relaxed average player, 'sloppy' wanders and bumps, 'plain' never aims for the hill.
import { CELL } from './snow.js';
import { clamp, wrapAngle } from './util.js';

const G = 0.8; // metres per path cell
const PROFILES = {
  good: { mag: 0.92, wander: 0.30, lag: 9, think: 0.6, hill: true, items: 11, stray: 0, late: 0 },
  plain: { mag: 0.92, wander: 0.30, lag: 9, think: 0.35, hill: false, items: 0, stray: 0, late: 0 },
  sloppy: { mag: 0.80, wander: 0.85, lag: 4.5, think: 1.0, hill: true, items: 7, stray: 17, late: 0.35 },
};

export function createBot() {
  const cmd = { active: false, x: 0, z: 0, mag: 0 };
  let P = PROFILES.good, lv = null, kind = '', M = 0, open = null, field = null, queue = null, from = null, lanes = [], run = null, mode = 'lane', goal = null;
  let wait = 0, stuck = 0, back = 0, backA = 0, px = 0, pz = 0, rest = 0, timer = 0, t = 0, stray = 0, nx = 0, no = 0, dirX = 0, dirZ = 0, tick = 0, fails = 0, began = 0, bad = new Map(), tried = new Set();
  const cell = (x, z) => { const i = Math.floor((x + lv.size / 2) / G), j = Math.floor((z + lv.size / 2) / G); return i < 0 || j < 0 || i >= M || j >= M ? -1 : j * M + i; };
  const free = (x, z) => { const c = cell(x, z); return c >= 0 && open[c] === 1; };

  function map(level, plow) { // where the truck fits
    lv = level; M = Math.ceil(level.size / G); open = new Uint8Array(M * M).fill(1); field = new Float32Array(M * M); from = new Float32Array(M * M); queue = new Int32Array(M * M * 9);
    const fat = Math.min(plow.spec.bladeW, 3) / 2 - 0.05, lim = level.bounds ? level.bounds.half : level.size / 2 - 1.5;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = (i + 0.5) * G - level.size / 2, z = (j + 0.5) * G - level.size / 2; let ok = Math.abs(x) < lim && Math.abs(z) < lim;
      for (const c of level.colliders) {
        if (!ok) break; const dx = x - c.x, dz = z - c.z;
        if (c.shape === 'box') { const r = c.rot || 0, cr = Math.cos(r), sr = Math.sin(r); if (Math.abs(dx * cr - dz * sr) < c.hw + fat && Math.abs(dx * sr + dz * cr) < c.hd + fat) ok = false; } else if (dx * dx + dz * dz < (c.r + fat) ** 2) ok = false;
      }
      open[j * M + i] = ok ? 1 : 0;
    }
  }
  /** Distances over open ground from a point. Streets are a little cheaper than deep snow. */
  function flood(F, x, z) {
    F.fill(1e9); let a = 0, b = 0; let s = cell(x, z); if (s < 0) return; F[s] = 0; queue[b++] = s;
    while (a < b) { const c = queue[a++], i = c % M, j = (c / M) | 0;
      for (let k = 0; k < 4; k++) { const u = i + (k === 0) - (k === 1), v = j + (k === 2) - (k === 3); if (u < 0 || v < 0 || u >= M || v >= M) continue; const n = v * M + u; if (open[n] !== 1 && F[c] > 2) continue; const w = F[c] + (road(n) ? 1 : 2); if (F[n] > w + 0.01 && b < queue.length) { F[n] = w; queue[b++] = n; } } }
  }
  const road = (n) => { const x = Math.floor(((n % M) + 0.5) * G / CELL), z = Math.floor((((n / M) | 0) + 0.5) * G / CELL), a = z * lv.N + x; return lv.road[a] === 1; };

  /** Lanes a person would see: as many passes as the blade needs along each street, rows over squares and ponds. */
  function plan(plow) {
    lanes = []; const W = plow.spec.bladeW, N = lv.N, area = lv.plan?.areaAt;
    for (const s of lv.roads || []) {
      const need = s.w - 1.2, n = Math.max(1, Math.ceil((need - 0.25) / (W * 0.95)));
      for (let k = 0; k < n; k++) {
        const o = n === 1 ? 0 : (k / (n - 1) * 2 - 1) * Math.max(0, need / 2 - W / 2 + 0.3), pts = [];
        for (let i = 0; i < s.pts.length; i++) { const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(s.pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; pts.push([s.pts[i][0] - (b[1] - a[1]) / l * o, s.pts[i][1] + (b[0] - a[0]) / l * o]); }
        lanes.push({ pts, closed: s.closed });
      }
    }
    for (const A of lv.areas || []) {
      if (A.off || !area) continue; const rx = A.r || A.rx || Math.hypot(A.hw, A.hd), rz = A.r || A.rz || Math.hypot(A.hw, A.hd), wide = rx >= rz, across = wide ? rz : rx, along = wide ? rx : rz, n = Math.max(1, Math.ceil(across * 2 / (W * 0.86)));
      for (let k = 0; k < n; k++) { const v = ((k + 0.5) / n * 2 - 1) * across; let pts = [];
        const flush = () => { if (pts.length > 3) lanes.push({ pts, closed: false }); pts = []; };
        for (let u = -along; u <= along; u += 0.5) { const x = A.x + (wide ? u : v), z = A.z + (wide ? v : u), a = Math.floor((z + lv.size / 2) / CELL) * N + Math.floor((x + lv.size / 2) / CELL); if (area[a] && free(x, z)) pts.push([x, z]); else flush(); } flush(); }
    }
  }
  /** Is there still snow to clear around this spot of a lane? */
  const covered = (q, snow, done) => {
    const a = snow.idx(q[0], q[1]); if (a < 0) return false; let n = 0; const N = snow.N;
    for (const d of [0, 4, -4, 4 * N, -4 * N]) { const b = a + d; if (snow.must[b] && !done(lv.patch[b]) && snow.h[b] > 0.1) n++; } return n > 1;
  };
  function nextRun(p, snow, done, loose) {
    flood(from, p.x, p.z); let best = null, low = 1e9;
    for (const L of lanes) {
      const n = L.pts.length, f = L.pts.map((q) => covered(q, snow, done)); let i = 0;
      while (i < n) {
        if (!f[i]) { i++; continue; } let e = i, gap = 0, j = i, m = 0; while (j < n && gap < 5) { if (f[j]) { e = j; gap = 0; m++; } else gap++; j++; }
        // a street can be joined anywhere: here, or at either end
        let mid = i, md = 1e9; for (let k = i; k <= e; k += 2) { const d = (L.pts[k][0] - p.x) ** 2 + (L.pts[k][1] - p.z) ** 2; if (d < md) { md = d; mid = k; } }
        for (const [a, dir] of [[i, 1], [e, -1], [mid, 1], [mid, -1]]) {
          const len = (dir > 0 ? e - a : a - i) * 0.5, q = L.pts[a], r = L.pts[clamp(a + dir * 3, 0, n - 1)], b = bad.get(key(L, a)) || 0; const c = cell(q[0], q[1]); let d = c >= 0 ? from[c] * G * 0.8 : 1e9; if (d > 1e6) d = 60 + Math.hypot(q[0] - p.x, q[1] - p.z); if (md < 3 && a === mid && Math.abs(wrapAngle(Math.atan2(r[0] - q[0], -(r[1] - q[1])) - p.h)) < 1) d = 0;
          const to = Math.atan2(q[0] - p.x, -(q[1] - p.z)), way = Math.atan2(r[0] - q[0], -(r[1] - q[1])), t1 = d > 1.5 ? Math.abs(wrapAngle(to - p.h)) : 0, t2 = Math.abs(wrapAngle(way - (d > 1.5 ? to : p.h)));
          const cost = d + t1 * 2.2 + t2 * 2.2 - Math.min(len, 24) * 0.45 + (len < 2 ? 4 : 0) + b * 25 + (loose ? Math.random() * 14 : 0);
          if (cost < low) { low = cost; best = { L, i: a, dir, end: dir > 0 ? e : i, on: false }; }
        }
        i = e + 1;
      }
    }
    if (best) { const k = key(best.L, best.i); bad.set(k, (bad.get(k) || 0) + 0.35); } // a spot tried before gets less tempting
    return best;
  }
  const key = (L, i) => lanes.indexOf(L) * 1000 + (i >> 3);
  /** No lane left to drive: aim at the closest snow still on the street, from a little beyond it. */
  function crumb(p, snow, done) {
    let best = null, low = 1e9; const N = snow.N; for (let a = 0; a < N * N; a += 3) if (snow.must[a] && snow.h[a] > 0.15 && !done(lv.patch[a])) { const x = (a % N + 0.5) * CELL - snow.half, z = ((a / N | 0) + 0.5) * CELL - snow.half, d = Math.abs(Math.hypot(x - p.x, z - p.z) - 4) + Math.random() * 3; if (d < low) { low = d; best = { x, z }; } }
    return best;
  }
  /** Where to scoop: the line toward the hill with the most snow on it. */
  function scoop(p, snow, H) {
    let best = null, low = -1e9;
    for (let k = 0; k < 20; k++) for (const r of [9, 12.5, 16]) {
      const a = k / 20 * 6.283, x = H.x + Math.sin(a) * r, z = H.z - Math.cos(a) * r; if (!free(x, z)) continue; let v = 0, ok = true;
      for (let d = 2.5; d < r; d += 0.7) { const X = H.x + Math.sin(a) * d, Z = H.z - Math.cos(a) * d; if (!free(X, Z)) { ok = false; break; } if (d > H.r * 0.7) v += Math.min(1.2, snow.heightAt(X, Z)); }
      if (!ok) continue; const s = v * 0.7 * 3 - Math.hypot(x - p.x, z - p.z) * 0.16 + Math.random() * 0.5 - (tried.has(k * 4 + r) ? 4 : 0); if (s > low) { low = s; best = { x, z, key: k * 4 + r }; }
    }
    return best;
  }

  return {
    cmd, get mode() { return mode; }, get goal() { return goal || (run && { x: run.L.pts[run.i][0], z: run.L.pts[run.i][1] }); }, profile(k) { P = PROFILES[k] || P; },
    update(dt, { level, plow: p, snow, open: isOpen, done, items = [], hillH = 0 }) {
      if (level !== lv || kind !== p.spec.id) { kind = p.spec.id; map(level, p); plan(p); run = goal = null; mode = 'lane'; wait = 0.5; stuck = back = t = no = nx = 0; rest = tick = 9; stray = P.stray; // sets off straight ahead, like anyone would
        bad.clear(); tried.clear(); dirX = Math.sin(p.h); dirZ = -Math.cos(p.h); }
      t += dt; rest -= dt; timer -= dt; stray -= dt; tick -= dt; const H = level.hill, hd = H ? Math.hypot(H.x - p.x, H.z - p.z) : 1e9;
      nx += (-nx * 0.7 + (Math.random() * 2 - 1) * 6) * dt * 1.2; no = clamp(no + nx * dt * 2.2, -1, 1) * (1 - dt * 0.35); // slow wavering of the thumb
      if (wait > 0) { wait -= dt; cmd.active = false; cmd.mag = 0; return cmd; }

      /* --- what next --- */
      const pushing = p.spec.blower ? false : p.loadN > 0.75;
      if (mode === 'lane' && P.hill && H && !p.spec.blower && rest <= 0 && pushing && hd < 13 && Math.abs(wrapAngle(Math.atan2(H.x - p.x, -(H.z - p.z)) - p.h)) < 1.5) { mode = 'hill'; timer = 7; flood(field, H.x, H.z); }
      if (mode === 'lane' && P.items && tick < 0) { tick = 0.5; for (const it of items) if (!it.found && !tried.has(it) && Math.hypot(it.x - p.x, it.z - p.z) < P.items && p.loadN < 0.9) { tried.add(it); mode = 'item'; goal = it; timer = 9; flood(field, it.x, it.z); break; } }
      if (mode === 'lane' && P.stray && stray < 0) { stray = P.stray * (0.6 + Math.random() * 0.8); const a = Math.random() * 6.28; goal = { x: p.x + Math.sin(a) * 9, z: p.z + Math.cos(a) * 9 }; mode = 'stray'; timer = 2.6; if (Math.random() < 0.6) p.heave(); }
      if (mode === 'lane' && !run) {
        run = done || fails > 2 ? null : nextRun(p, snow, isOpen, P.late > Math.random()); began = t; if (fails > 2) { fails = 0; back = 0.9; backA = p.h + (Math.random() - 0.5); } // no room for a run: back off and take it from further away
        if (!run && !done && (goal = crumb(p, snow, isOpen))) { mode = 'crumb'; timer = 6; flood(field, goal.x, goal.z); }
        else if (run) { const q = run.L.pts[run.i]; flood(field, q[0], q[1]); timer = 14; } else if (H && P.hill && done) { goal = scoop(p, snow, H); if (goal) { tried.add(goal.key); mode = 'scoop'; timer = 9; flood(field, goal.x, goal.z); } }
        else if (done && items.some((i) => !i.found)) { goal = items.find((i) => !i.found); mode = 'item'; timer = 14; flood(field, goal.x, goal.z); }
      }

      /* --- where to steer --- */
      let tx = p.x, tz = p.z, go = false, free2 = false;
      if (mode === 'lane' && run) {
        const { L, dir } = run, n = L.pts.length, at = (i) => L.pts[L.closed ? ((i % (n - 1)) + n - 1) % (n - 1) : clamp(i, 0, n - 1)]; go = true;
        if (!run.on) { const q = at(run.i), d = Math.hypot(q[0] - p.blade.x, q[1] - p.blade.z); if (d < 2.4 || Math.hypot(q[0] - p.x, q[1] - p.z) < 1.8) run.on = true; else { tx = q[0]; tz = q[1]; if (timer < 0) run = null; } }
        if (run?.on) {
          let guard = 0; while (guard++ < 12 && run.i !== run.end) { const q = at(run.i), r = at(run.i + dir), f = (p.blade.x - q[0]) * (r[0] - q[0]) + (p.blade.z - q[1]) * (r[1] - q[1]); if (f > 0) run.i += dir; else break; }
          const q = at(run.i + dir * 6), r = at(run.i + dir * 7), l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1, o = no * P.wander * 1.6; tx = q[0] - (r[1] - q[1]) / l * o; tz = q[1] + (r[0] - q[0]) / l * o; free2 = true;
          let more = false; for (let k = 0; k * dir <= (run.end - run.i) * dir && Math.abs(k) < 90; k += dir) if (covered(at(run.i + k), snow, isOpen)) { more = true; break; }
          if (!more || run.i === run.end || timer < -20) { fails = t - began < 1 ? fails + 1 : 0; run = null; wait = P.think * (0.3 + Math.random() * 1.2); }
        }
      } else if (mode === 'hill') {
        tx = H.x; tz = H.z; go = true; const off = Math.abs(wrapAngle(Math.atan2(H.x - p.x, -(H.z - p.z)) - p.h)), reach = Math.hypot(H.x - p.blade.x, H.z - p.blade.z);
        if (reach < 5.2 + P.late * 6 * Math.random() && off < 0.3 + P.late && p.canHeave) { p.heave(); mode = 'lane'; run = null; rest = done ? 0 : 5; wait = 0.25; } else if (timer <= 0 || p.loadN < 0.12 || reach < 1.2) { mode = 'lane'; run = null; rest = done ? 0 : 5; }
      } else if (goal) {
        tx = goal.x; tz = goal.z; go = true; const near = Math.hypot(tx - p.blade.x, tz - p.blade.z);
        if (mode === 'scoop') { if (Math.hypot(tx - p.x, tz - p.z) < 2 || timer <= 0) { mode = 'hill'; goal = null; timer = 8; flood(field, H.x, H.z); } }
        else if (timer <= 0 || (mode === 'item' ? goal.found : near < 1)) { mode = 'lane'; run = goal = null; }
      }
      cmd.active = go; if (!go) return cmd;
      const c = cell(p.x, p.z); if (!free2 && Math.hypot(tx - p.x, tz - p.z) > 3 && c >= 0 && field[c] < 1e8) { // a few steps down the path
        let q = c; for (let s = 0; s < 5; s++) { let b = q; const i = q % M, j = (q / M) | 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { if (i + u < 0 || j + v < 0 || i + u >= M || j + v >= M) continue; const k = (j + v) * M + i + u; if (field[k] < field[b]) b = k; } q = b; }
        tx = ((q % M) + 0.5) * G - lv.size / 2; tz = (((q / M) | 0) + 0.5) * G - lv.size / 2;
      }
      let dx = tx - p.x, dz = tz - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const k = Math.min(1, dt * P.lag); dirX += (dx - dirX) * k; dirZ += (dz - dirZ) * k; if (Math.hypot(dirX, dirZ) < 0.2) { dirX = dx; dirZ = dz; }
      cmd.x = dirX; cmd.z = dirZ; cmd.mag = P.mag;
      stuck = Math.hypot(p.x - px, p.z - pz) < 0.35 * dt ? stuck + dt : Math.max(0, stuck - dt); px = p.x; pz = p.z;
      if (stuck > 0.9) { stuck = 0; back = 0.9; backA = p.h + (Math.random() - 0.5) * 1.4; run = null; }
      if (back > 0) { back -= dt; cmd.x = -Math.sin(backA); cmd.z = Math.cos(backA); }
      return cmd;
    },
  };
}
