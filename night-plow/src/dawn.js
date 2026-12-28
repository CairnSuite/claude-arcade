// Sunrise: the camera climbs, the light turns rose, and the town comes out to use exactly what you made.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, TAU, mulberry32 } from './util.js';
import { Geo } from './geo.js';
import { folkGeometry, makePerson } from './folk.js';
import { along } from './level.js';

const PI = Math.PI, READY = 6.5, WAIT = 12, HOLD = .45, PHOTO = 1.5, turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** A small van for the bakery and a round family car, nose toward -z. */
function carMesh(kind, mat) {
  const g = new Geo(), van = kind === 'van', c = van ? '#f3e2c4' : '#5c9aa8', d = van ? '#cf4a45' : '#fff0d8'; g.base = .04;
  g.at([0, 0, 0, PI / 2], () => { g.ink(c).prism(van ? [[-1.5, .34], [1.45, .34], [1.55, .78], [1.12, 1.02], [.86, 1.72], [-1.42, 1.78], [-1.52, 1.6]] : [[-1.5, .34], [1.45, .34], [1.52, .74], [.8, .92], [.38, 1.46], [-.72, 1.5], [-1.3, .95], [-1.54, .84]], 1.42, .12); g.ink(d).at([-.05, .5, 0], () => g.prism([[-1.44, 0], [1.44, 0], [1.44, .14], [-1.44, .14]], 1.46, .03)); });
  g.ink('#2b3e63'); for (const s of [-1, 1]) g.at([s * .715, van ? 1.12 : 1.0, van ? -.62 : -.02], () => g.box(.03, .38, van ? .44 : .85, .015)); g.at([0, van ? 1.32 : 1.18, van ? -1.0 : -.63, 0, van ? -.36 : -.65], () => g.at([0, -.2, 0], () => g.box(1.14, .46, .04, .02)));
  if (van) { g.ink('#c47f3e'); for (const s of [-1, 1]) g.at([s * .735, 1.2, .55, s * PI / 2], () => { g.tube([[-.34, -.02, 0], [-.2, .16, 0], [0, .22, 0], [.2, .16, 0], [.34, -.02, 0]], t => .05 + .08 * Math.sin(t * PI), 6); }); for (let i = 0; i < 5; i++) g.ink(i % 2 ? '#fff4e2' : '#cf4a45').at([0, 1.77, -.55 + i * .42], () => g.box(1.36, .05, .42, .015)); g.ink('#ffc46b', .8).at([0, 1.82, .3], () => g.box(.9, .16, .26, .05)); }
  else { g.ink('#d2504a').at([.2, 1.52, .2, .2], () => g.box(.12, .1, 1, .03)).at([-.15, 1.52, .15, -.1], () => g.box(.12, .1, 1, .03)); }
  g.ink('#20232f'); for (const s of [-1, 1]) for (const z of [-.95, .95]) g.at([s * .62, .33, z, 0, 0, PI / 2], () => { g.at([0, -.11, 0], () => g.cyl(.33, .33, .22, 12, .05)); }); g.ink(d); for (const s of [-1, 1]) for (const z of [-.95, .95]) g.at([s * .74, .33, z, 0, 0, PI / 2], () => g.at([0, -.015, 0], () => g.cyl(.15, .15, .03, 9, .01)));
  g.ink('#fff1cf', 1); for (const s of [-1, 1]) g.at([s * .48, .68, -1.52, 0, -PI / 2], () => g.cyl(.13, .13, .05, 9, .02)); g.ink('#ff4636', .7); for (const s of [-1, 1]) g.at([s * .54, .68, 1.5], () => g.box(.18, .14, .06, .02));
  const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; return m;
}

/**
 * playDawn({level, snow, plow, R, fx, audio}) -> {update(dt), ready, take(), capture, done, skip(), frame(aspect)}
 * `ready`: the view is composed. `take()` asks for the postcard; it takes itself after a while. `capture`: grab this frame. After `done` the scene keeps living for as long as update() is called.
 */
export function playDawn(game) {
  const { level: L, snow: S, plow: P, R, fx, audio } = game, cam = R.camera, rng = mulberry32((L.def.seed || 1) * 31 + 7), group = new THREE.Group(), mat = R.makeMaterial({ noCut: true }), skin = R.makeMaterial({ noCut: true, soft: .5, lift: .42 }), folk = [], k0 = R.env.dawn, ctx = { fx, audio, snow: S, R, level: L, plow: P };
  L.group.add(group); L.day = true; L.clock = 390; const pan = x => clamp((x - focus.x) / 24, -1, 1), say = (n, x, o) => audio?.play(n, { pan: pan(x ?? focus.x), ...o });
  const hill = L.hill, top = { x: hill?.x ?? 0, z: hill?.z ?? 0, h: 0 }; if (hill) S.summit(hill.x, hill.z, hill.r, top); const tall = top.h || 0, focus = { x: 0, z: 0 };

  /* ---------- camera: from the plow, down low, to the hill with the town behind it and sky in the top third ---------- */
  const dir = cam.getWorldDirection(new THREE.Vector3()), pitch0 = Math.asin(-dir.y), dist0 = Math.min(cam.position.y / Math.max(.2, -dir.y), 130), a0 = { x: cam.position.x + dir.x * dist0, z: cam.position.z + dir.z * dist0, d: dist0, el: pitch0, look: pitch0, yaw: Math.atan2(-dir.x, -dir.z) };
  const hero = hill ? { x: top.h ? lerp(hill.x, top.x, .7) : hill.x, z: top.h ? lerp(hill.z, top.z, .7) : hill.z } : { x: 0, z: 0 }, EL = .225;
  const GRAND = { clocktower: 3.2, lighthouse: 3.2, bakery: 2, station: 1.6, school: 1.4, gazebo: .8, fountain: .8 }; // what a town is proud of
  const boxes = L.houses.map(h => { const g = h.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); const { min: a, max: b } = g.boundingBox, pts = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 5; k++) { const w = h.world(lerp(a.x, b.x, i / 4), lerp(Math.max(0, a.y), b.y, j / 3), lerp(a.z, b.z, k / 4)); pts.push(w.x - hero.x, w.y, w.z - hero.z); } return pts; }); if (L.cabins) { const a = L.cabins.geometry.attributes.position, pts = []; for (let i = 0; i < a.count; i += 2) pts.push(a.getX(i) - hero.x, a.getY(i), a.getZ(i) - hero.z); boxes.push(pts); } // the little cabins out on the hills count too: the camera often stands among them
  const horizon = aspect => lerp(.42, .34, smoothstep(.6, 1, aspect)); // tall screens tilt down a little, so hill and truck stay clear of the button
  /** how much of the picture is a building standing between the photographer and the hill, 0 for a clear view. Whole buildings are projected, through the slow sway of the camera too */
  function blocked(yaw, d, aspect) {
    const tv = Math.tan(cam.fov * PI / 360) * 1.04, th = tv * aspect, look = Math.atan(tv / 1.04 * horizon(aspect)), cl = Math.cos(look), sl = Math.sin(look), up = Math.sin(EL) * d + .8, back = Math.cos(EL) * d; let n = 0;
    for (let s = -1; s < 2; s++) { const y = yaw + s * .06, fx = -Math.sin(y), fz = -Math.cos(y); for (const p of boxes) for (let i = 0; i < p.length; i += 3) { const f = p[i] * fx + p[i + 2] * fz + back; if (f > back - 2.5 || f < -3) continue; const l = Math.abs(p[i] * -fz + p[i + 2] * fx), v = p[i + 1] - up, z = f * cl - v * sl, t = v * cl + f * sl; if (f < 3 ? l < 4 : l < z * th + .9 && Math.abs(t) < z * tv + .9) n++; } }
    return n;
  }
  function compose(aspect, keep) { // try every southern angle and keep the one with the most homes behind the hill and nothing in the way
    const tv = Math.tan(cam.fov * PI / 360), th = tv * aspect, wide = clamp(8.5 + tall * 2.6, aspect < .8 ? 12.5 : 11, 24), d = clamp(wide / 2 / Math.min(th, tv * 1.15), 21, 62); let best = null;
    for (let i = -17; i <= 17; i++) { const yaw = keep ?? i * 5 * PI / 180, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx; let q = -.35 * Math.abs(yaw - .45); for (const h of L.houses) { const x = h.x - hero.x, z = h.z - hero.z, f = x * fx + z * fz, l = Math.abs(x * rx + z * rz); if (f > 5) { if (l < (d + f) * th * (GRAND[h.kind] ? .8 : .92)) q += 1.1 + (GRAND[h.kind] || 0) - f * .009 + .35 * (Math.sin(h.rot) * -fx + -Math.cos(h.rot) * -fz); } else if (f > -d - 4 && l < 5.5 + (d + f) * th * .7) q -= 3; } for (const s of [1, .86, .74]) { const n = blocked(yaw, d * s, aspect) + (keep == null && Math.abs(aspect - 1.5) > .01 ? blocked(yaw, clamp(clamp(8.5 + tall * 2.6, 11, 24) / 2 / (tv * 1.15), 21, 62) * s, 1.5) : 0), v = q - (1 - s) * 9 - (n ? 40 + n : 0); if (!best || v > best.q) best = { q: v, yaw, d: d * s, n }; if (!n) break; } }
    return { x: hero.x, z: hero.z, yaw: best.yaw, d: best.d, n: best.n, el: EL, look: Math.atan(tv * horizon(aspect)) };
  }
  let end = compose(cam.aspect), photo = compose(PHOTO, end.yaw);

  /* ---------- the truck parks where both the live view and the postcard show all of it: clear of the button, the title and every edge ---------- */
  const body = (() => { const g = P.group, q = g.quaternion.clone(), p = g.position.clone(), b = new THREE.Box3(); g.quaternion.identity(); g.position.set(0, 0, 0); g.updateMatrixWorld(true); g.traverse(o => { if (o.isMesh && o.visible && !o.material.transparent) b.expandByObject(o); }); g.quaternion.copy(q); g.position.copy(p); g.updateMatrixWorld(true); return b; })();
  const lens = (v, aspect) => { const tv = Math.tan(cam.fov * PI / 360), c = Math.cos(v.el) * v.d; return { x: v.x + Math.sin(v.yaw) * c, y: Math.sin(v.el) * v.d + .8, z: v.z + Math.cos(v.yaw) * c, fx: -Math.sin(v.yaw), fz: -Math.cos(v.yaw), cl: Math.cos(v.look), sl: Math.sin(v.look), tv, th: tv * aspect }; };
  /** the truck's corners on the picture: [left, right, top, bottom], 0..1 */
  function spread(q, x, y, z, h) {
    const s = Math.sin(h), c = Math.cos(h), o = [9, -9, 9, -9];
    for (let i = 0; i < 8; i++) { const lx = i & 1 ? body.min.x : body.max.x, lz = i & 2 ? body.min.z : body.max.z, dx = x + lx * c - lz * s - q.x, dz = z + lx * s + lz * c - q.z, u = y + (i & 4 ? body.max.y : 0) - q.y, f = dx * q.fx + dz * q.fz, w = Math.max(.1, f * q.cl - u * q.sl), a = .5 + (dz * q.fx - dx * q.fz) / (w * q.th) / 2, b = .5 - (u * q.cl + f * q.sl) / (w * q.tv) / 2; o[0] = Math.min(o[0], a); o[1] = Math.max(o[1], a); o[2] = Math.min(o[2], b); o[3] = Math.max(o[3], b); }
    return o;
  }
  const walls = L.colliders.filter(c => c.kind === 'house');
  /** nothing between the lens and the truck: no wall, no pile of snow */
  const seen = (q, x, z, h) => [-1.7, 0, 1.7].every(d => sight(q, x + Math.sin(h) * d, z - Math.cos(h) * d));
  function sight(q, x, z) { const y = S.heightAt(x, z) + .8; for (let k = 1; k < 40; k++) { const u = k / 40, a = lerp(x, q.x, u), b = lerp(z, q.z, u), h = lerp(y, q.y, u); if (h > 8) break; const i = S.idx(a, b); if (i >= 0 && S.h[i] > h - .2 && u > .03) return false; for (const c of walls) { const r = c.rot || 0, dx = a - c.x, dz = b - c.z, lx = dx * Math.cos(r) - dz * Math.sin(r), lz = dx * Math.sin(r) + dz * Math.cos(r); if (c.r ? Math.hypot(dx, dz) < c.r + 1 : Math.abs(lx) < c.hw + 1 && Math.abs(lz) < c.hd + 1) return false; } } return true; }
  const over = (o, l, t, b) => Math.max(0, l - o[0]) + Math.max(0, o[1] - 1 + l) + Math.max(0, t - o[2]) + Math.max(0, o[3] - b);
  const park = (() => {
    const zoom = [1, 1.12, 1.26, 1.42, 1.6], open = (x, z) => { const i = S.idx(x, z); return i >= 0 && !L.solid[i]; }, spots = [{ x: P.x, z: P.z, way: 0, here: true }];
    for (let z = -13; z <= 13; z += .8) for (let x = -13; x <= 13; x += .8) spots.push({ x: hero.x + x, z: hero.z + z, way: Math.hypot(hero.x + x - P.x, hero.z + z - P.z) });
    const fit = spots.filter(q => { q.i = S.idx(q.x, q.z); if (q.i < 0 || (hill && Math.hypot(q.x - hill.x, q.z - hill.z) < hill.r + 2.2)) return false; if (q.here) return true; if (S.h[q.i] > .9) return false; for (let a = 0; a < 8; a++) if (!open(q.x + Math.sin(a * PI / 4) * 2, q.z + Math.cos(a * PI / 4) * 2)) return false; return !L.colliders.some(c => Math.hypot(c.x - q.x, c.z - q.z) < (c.r || Math.min(c.hw, c.hd)) + 1.9); });
    const views = (v, aspect) => zoom.map(k => { const w = { ...v, d: v.d * k }; return { v: w, cost: (k - 1) * 22 + (k > 1 && blocked(w.yaw, w.d, aspect) ? 30 : 0), q: aspect === PHOTO ? [lens(w, aspect)] : [-.05, 0, .05].map(y => lens({ ...w, yaw: w.yaw + y }, aspect)) }; }), A = views(photo, PHOTO), B = views(end, cam.aspect + 1e-6), high = cam.aspect < 1;
    let best = null;
    for (const s of fit) {
      const y = S.heightAt(s.x, s.z), go = s.here ? P.h : Math.atan2(s.x - P.x, P.z - s.z), e = A[0].q[0], side = (s.x - hero.x) * e.fx + (s.z - hero.z) * e.fz, lat = Math.abs((s.z - hero.z) * e.fx - (s.x - hero.x) * e.fz), base = (s.here ? 0 : 2 + s.way * .1) + S.h[s.i] * 8 + (L.road[s.i] ? 0 : 5) + clamp((4.6 + tall * .5 - lat) * 5, 0, 14) + (side < 0 && lat < 3.4 ? 5 : 0); // beside the sledding: neither in front of it nor hidden behind it
      if (best && base >= best.score) continue;
      const pick = (list, h, l, t, b) => { let r = null; for (const w of list) { let miss = 0; for (const q of w.q) miss = Math.max(miss, over(spread(q, s.x, y, s.z, h), l, t, b)); const score = w.cost + (miss > 0 ? 60 + miss * 300 : 0); if (!r || score < r.score) r = { score, v: w.v, q: w.q[w.q.length >> 1] }; } return r; };
      for (let i = 0; i < (s.here ? 1 : 8); i++) {
        const h = s.here ? P.h : end.yaw + i * PI / 4 + .35, bend = s.here ? 0 : 1.2 * Math.min(1, Math.abs(turn(0, h - go, 1))) + .8 * Math.abs(Math.cos(h + end.yaw)), a = pick(A, h, .08, .1, .92); if (best && base + bend + a.score >= best.score) continue;
        const b = pick(B, h, .045, .14, high ? .78 : innerHeight < 480 ? .71 : .76), score = base + bend + a.score + b.score; if (best && score >= best.score) continue; const all = score + (seen(a.q, s.x, s.z, h) && seen(b.q, s.x, s.z, h) ? 0 : 45); if (!best || all < best.score) best = { score: all, x: s.x, z: s.z, h, here: s.here, photo: a.v, live: b.v };
      }
    }
    if (!best) return { x: P.x, z: P.z, h: P.h, here: true, done: true, time: 0 };
    photo = best.photo; end = best.live; if (best.here) return { ...best, done: true, time: 0 };
    // the way there: along open ground, round the deep snow
    const G = .8, n = Math.floor(S.size / G), cell = (x, z) => clamp(Math.floor((z + S.half) / G), 0, n - 1) * n + clamp(Math.floor((x + S.half) / G), 0, n - 1), px = i => (i % n + .5) * G - S.half, pz = i => (Math.floor(i / n) + .5) * G - S.half, cost = new Float32Array(n * n), far = new Float32Array(n * n).fill(1e9), from = new Int32Array(n * n).fill(-1);
    for (let i = 0; i < n * n; i++) { const x = px(i), z = pz(i); let c = 1 + S.heightAt(x, z) * 6; for (let a = 0; a < 6; a++) if (!open(x + Math.sin(a * PI / 3) * 1.3, z + Math.cos(a * PI / 3) * 1.3)) c += 25; cost[i] = c; }
    const goal = cell(P.x, P.z), start = cell(best.x, best.z); far[start] = 0; let ring = [start]; while (ring.length) { const next = []; for (const i of ring) for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { const x = i % n + dx, z = (i / n | 0) + dz; if (x < 0 || z < 0 || x >= n || z >= n) continue; const j = z * n + x, c = far[i] + cost[j] * Math.hypot(dx, dz); if (c < far[j] - 1e-3) { far[j] = c; from[j] = i; next.push(j); } } ring = next; }
    let pts = [[P.x, P.z]]; for (let i = from[goal], k = 0; i >= 0 && i !== start && k < 4000; i = from[i], k++) pts.push([px(i), pz(i)]); pts.push([best.x, best.z]);
    for (let r = 0; r < 6; r++) pts = pts.map((p, i) => i && i < pts.length - 1 ? [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4] : p);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const len = cum[cum.length - 1], ahead = pts[Math.min(3, pts.length - 1)], back = Math.cos(Math.atan2(ahead[0] - P.x, P.z - ahead[1]) - P.h) < -.2;
    return { ...best, pts, cum, len, time: clamp(1.2 + len / 8, 2.2, 5), x0: P.x, z0: P.z, h0: P.h, back: back && len < 14, near: hill && Math.hypot(P.x - hill.x, P.z - hill.z) < hill.r + 1.5, fill: 0 };
  })();
  /** It rolls there while the camera is still coming down. The bank then slumps into the gap it left. */
  function drivePark(t) {
    const K = park, k = clamp((t - .1) / K.time), s = K.len * (k * k * (3 - 2 * k)), at = d => { d = clamp(d, 0, K.len); let i = 1; while (i < K.cum.length - 1 && K.cum[i] < d) i++; const u = (d - K.cum[i - 1]) / (K.cum[i] - K.cum[i - 1] || 1); return [lerp(K.pts[i - 1][0], K.pts[i][0], u), lerp(K.pts[i - 1][1], K.pts[i][1], u)]; }, p = at(s), a = at(s - .9), b = at(s + .9);
    const way = Math.atan2(b[0] - a[0], a[1] - b[1]) + (K.back ? PI : 0), out = smoothstep(0, Math.min(2.5, K.len / 3), s), home = smoothstep(K.len - Math.min(3.5, K.len / 2), K.len, s); P.x = p[0]; P.z = p[1]; P.h = turn(turn(K.h0, way, out), K.h, home); P.vx = P.vz = 0; if (k < 1) P.lift = 1;
    if (K.near && Math.hypot(P.x - K.x0, P.z - K.z0) > 3.2) while (K.fill < 24 && (k >= 1 || K.fill < k * 40)) { const a = K.fill++ * 2.4, r = .2 * Math.sqrt(K.fill); S.add(K.x0 + Math.sin(a) * r, K.z0 + Math.cos(a) * r, .16, .6); S.activate(K.x0, K.z0, 3); }
    if (k >= 1) K.done = true;
  }
  const view = { ...a0 };
  { const y = end.yaw, a = 1.60; R.setSun({ x: Math.cos(y) * Math.sin(a) + Math.sin(y) * Math.cos(a), y: .31, z: -Math.sin(y) * Math.sin(a) + Math.cos(y) * Math.cos(a) }); } // it comes up over the photographer's right shoulder: rose on one flank of the hill, lilac on the other
  const aim = v => { const c = Math.cos(v.el) * v.d, l = 30; cam.clearViewOffset(); cam.position.set(v.x + Math.sin(v.yaw) * c, Math.sin(v.el) * v.d + .8, v.z + Math.cos(v.yaw) * c); cam.lookAt(cam.position.x - Math.sin(v.yaw) * l, cam.position.y - Math.tan(v.look) * l, cam.position.z - Math.cos(v.yaw) * l); focus.x = v.x; focus.z = v.z; };
  function fly(t) { const k = .5 - .5 * Math.cos(PI * clamp(t / READY)), late = smoothstep(.35, 1, k); view.x = lerp(a0.x, end.x, k); view.z = lerp(a0.z, end.z, k); view.yaw = turn(a0.yaw, end.yaw, k) + Math.sin(Math.max(0, t - READY) * .12) * .05; view.d = lerp(a0.d, end.d, k); view.el = lerp(a0.el, end.el, k); view.look = lerp(a0.look, end.look, late * .6 + k * .4); aim(view); }
  // trees that would stand in the picture bow out while the camera is still turning
  const shy = []; { const fx = -Math.sin(end.yaw), fz = -Math.cos(end.yaw), th = Math.tan(cam.fov * PI / 360) * Math.max(cam.aspect, PHOTO), eyes = [lens(end, 1), lens(photo, 1)], reach = Math.max(end.d, photo.d); for (const F of [L.field, L.far]) for (const [kind, list] of F ? F.lists : []) if (/pine|bare/i.test(kind)) for (const it of list) { const x = it.x - hero.x, z = it.z - hero.z, f = x * fx + z * fz + reach, l = Math.abs(x * -fz + z * fx), hides = eyes.some(q => { const ax = q.x - park.x, az = q.z - park.z, n = Math.hypot(ax, az), u = ((it.x - park.x) * ax + (it.z - park.z) * az) / n; return u > -1 && u < 22 && Math.abs((it.x - park.x) * az - (it.z - park.z) * ax) / n < 3.4; }); if (hides || (f > -5 && f < reach + 1.5 && l < f * th * 1.1 + 3.4)) { shy.push({ F, it }); it.gone = true; } } }
  function bow(t) { const k = 1 - smoothstep(1.6, 3.4, t); if (bow.k === k) return; bow.k = k; for (const { F, it } of shy) F.scale(it, k); }

  /* ---------- the cast ---------- */
  const add = (kind, o) => { const m = o.mesh || makePerson(kind, R, skin); m.visible = false; m.rotation.order = 'YXZ'; group.add(m); if (o.wear) for (const w of o.wear) { const q = makePerson(w, R, skin); q.visible = false; q.rotation.order = 'YXZ'; group.add(q); (o.set ||= {})[w.slice(0, -1)] = q; } const f = { kind, m, foot: 1, grow: 0, x: 0, z: 0, h: 0, t: 0, ph: rng() * TAU, ...o }; folk.push(f); return f; }, ground = (x, z) => S.heightAt(x, z);
  const put = (f, x, z, h, y = 0, rx = 0, rz = 0) => { f.x = x; f.z = z; f.h = h; f.m.position.set(x, y, z); f.m.rotation.set(rx, -h, rz); }, open = (x, z, r = .5) => { for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const i = S.idx(x + a, z + b); if (i < 0 || L.solid[i] || S.h[i] > .28) return false; } return true; };
  const roads = L.roads.filter(r => !r.drive), nearest = (x, z) => { let best = null, low = 1e9; for (const r of roads) for (let i = 0; i < r.pts.length; i += 2) { const d = (r.pts[i][0] - x) ** 2 + (r.pts[i][1] - z) ** 2; if (d < low) { low = d; best = { r, t: i / (r.pts.length - 1) }; } } return best; };

  // neighbours step out of their doors, wave, and stroll along the street that is now there
  const people = ['walkA', 'walkB', 'waveA', 'walkC', 'pullKid', 'walkKid', 'shovelB', 'waveKid', 'shovelA']; L.houses.filter(h => h.b.doors.length).slice(0, 12).forEach((h, i) => {
    const at = 2.6 + i * .36; h.dawnAt = at - .5; const kind = people[i % people.length], spot = nearest(h.door.x, h.door.z); if (!spot) return; const side = rng() < .5 ? 1 : -1, stay = /wave|shovel/.test(kind); add(kind, { at, act: stay ? stand : kind === 'walkB' ? slip : stroll, home: h, r: spot.r, u: spot.t, dir: side, off: (rng() < .5 ? 1 : -1) * (spot.r.w / 2 - .9 - rng() * .5), v: kind === 'walkKid' ? 1.5 : 1.15 }); if (i % 3 === 1) add(people[(i + 4) % 9], { at: at + .7, act: /wave|shovel/.test(people[(i + 4) % 9]) ? stand : stroll, home: h, r: spot.r, u: spot.t, dir: -side, off: -(spot.r.w / 2 - 1), v: 1.1 });
  });
  function leave(f, t) { const h = f.home, q = f.gate ||= (() => { const p = along(f.r, f.u); return { x: p.x + Math.cos(p.h) * f.off, z: p.z + Math.sin(p.h) * f.off }; })(), d = Math.hypot(q.x - h.door.x, q.z - h.door.z), k = clamp(t * 1.3 / (d || 1)); const x = lerp(h.door.x, q.x, k), z = lerp(h.door.z, q.z, k); put(f, x, z, Math.atan2(q.x - h.door.x, -(q.z - h.door.z)), ground(x, z) + Math.abs(Math.sin(t * 8 + f.ph)) * .07, 0, Math.sin(t * 8 + f.ph) * .07); return k >= 1; }
  function stroll(f, t, dt) { if (!f.out) { f.out = leave(f, t); return; } f.u += f.dir * f.v * dt / f.r.len; if (f.r.closed) f.u = (f.u + 1) % 1; else if (f.u < .03 || f.u > .97) { f.dir = -f.dir; f.u = clamp(f.u, .03, .97); } const p = along(f.r, f.u), x = p.x + Math.cos(p.h) * f.off, z = p.z + Math.sin(p.h) * f.off; f.foot = Math.sin(t * 7 + f.ph) > 0 ? 1 : -1; put(f, x, z, turn(f.h, p.h + (f.dir < 0 ? PI : 0), Math.min(1, dt * 6)), ground(x, z) + Math.abs(Math.sin(t * 7 + f.ph)) * .07, 0, Math.sin(t * 7 + f.ph) * .07); }
  /** wet cobbles: feet go up, bottom goes down, a dignified pause, carry on as if nothing happened */
  function slip(f, t, dt) { const q = (t + f.ph) % 8.5; if (!f.out || q > 2.1) { f.down = false; stroll(f, t, dt); return; } const y = ground(f.x, f.z); if (!f.down) { f.down = true; f.ax = f.x; f.az = f.z; } const k = clamp(q / .38), g = q < .38 ? .75 * Math.sin(k * PI) : 0, back = q < 1.5 ? 1.45 * smoothstep(0, .8, k) : 1.45 * (1 - smoothstep(1.5, 1.95, q)), go = .7 * smoothstep(0, 1, k); put(f, f.ax + Math.sin(f.h) * go, f.az - Math.cos(f.h) * go, f.h, y + g + .12 * (back / 1.45), back + (q > .38 && q < .62 ? .12 * Math.sin((q - .38) * 13) : 0), q < .38 ? Math.sin(q * 40) * .15 : 0); if (q >= .38 && q - dt < .38) for (let i = 0; i < 9; i++) fx.powder(f.x, .15, f.z, (rng() - .5) * 3, .9 + rng(), (rng() - .5) * 3, .35, .7); }
  function stand(f, t, dt) { if (!f.out) { f.out = leave(f, t); f.toward = Math.atan2(view.x - f.x, 1); return; } const w = /wave/.test(f.kind); put(f, f.x, f.z, turn(f.h, PI - end.yaw + (w ? 0 : .9), Math.min(1, dt * 4)), ground(f.x, f.z) + (w ? Math.abs(Math.sin(t * 6 + f.ph)) * .16 : 0), w ? 0 : Math.max(0, Math.sin(t * 3.4 + f.ph)) * .32, w ? Math.sin(t * 12 + f.ph) * .07 : 0); if (!w && Math.sin(t * 3.4 + f.ph) > .97 && rng() < .3) fx.powder(f.x + Math.sin(f.h) * .8, .4, f.z - Math.cos(f.h) * .8, Math.sin(f.h), 1.6, -Math.cos(f.h), .3, .7); }

  const F0 = [-Math.sin(end.yaw), -Math.cos(end.yaw)], R0 = [-F0[1], F0[0]], THX = Math.tan(cam.fov * PI / 360) * Math.min(cam.aspect, 1.5), rel = (l, d) => [hero.x + R0[0] * l + F0[0] * d, hero.z + R0[1] * l + F0[1] * d], toCam = PI - end.yaw, claimed = [];
  /** a clear place to play inside the picture, as close as possible to l metres right of the hill and d metres beyond it */
  function stage(l, d, r = 1, len = 0) {
    let best = null, low = 1e9; for (let i = -7; i <= 7; i++) for (let j = -5; j <= 9; j++) { const L1 = l + i * .7, D1 = d + j * .8, half = (end.d + D1) * THX * .88; if (Math.abs(L1) + len / 2 + .4 > half) continue; let ok = true; for (let s = -1; s < 2 && ok; s++) { const [x, z] = rel(L1 + s * len / 2, D1); const n = S.idx(x, z); if (n < 0 || L.solid[n] || S.h[n] > 1.15 || (hill && Math.hypot(x - hill.x, z - hill.z) < Math.min(hill.r, 1.6 + tall * 1.5) + r) || Math.hypot(park.x - x, park.z - z) < 3.6 || claimed.some(c => Math.hypot(c[0] - x, c[1] - z) < c[2] + r) || L.colliders.some(c => Math.hypot(c.x - x, c.z - z) < (c.r || Math.hypot(c.hw, c.hd)) + r * .7)) ok = false; } if (!ok) continue; const q = Math.abs(i) + Math.abs(j) * .8 + (len && L.road[S.idx(...rel(L1, D1))] ? 3 : 0); if (q < low) { low = q; best = [L1, D1]; } }
    if (best) for (let s = -1; s < 2; s++) claimed.push([...rel(best[0] + s * len / 2, best[1]), r]); return best;
  }

  // children haul their sleds up the hill you piled and come down it with joy. Too small to sled? Then it is a throne.
  const SLED = tall > .95, runs = []; if (hill && SLED) {
    const n = clamp(Math.round(2 + tall * 1.5), 3, 7); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; let free = 0, low = tall; for (let d = .6; d < 11; d += .4) { const x = top.x + Math.sin(a) * d, z = top.z - Math.cos(a) * d, j = S.idx(x, z); if (j < 0 || L.solid[j] || L.colliders.some(c => c.kind !== 'house' && Math.hypot(c.x - x, c.z - z) < (c.r || 1) + .55)) break; const h = S.h[j]; if (h > low + .35) break; low = Math.min(low, h); free = d; } if (free > 3) runs.push({ a, free, score: free + Math.cos(a - toCam) * 3.5 }); } runs.sort((p, q) => q.score - p.score);
    for (let i = 0; i < n && runs.length; i++) { const k = 'ABC'[i % 3]; add('sled' + k, { wear: ['climb' + k, 'kid' + k, 'toy' + k], at: 2.6 + i * .55, act: sledder, run: runs[(i * 2) % Math.min(runs.length, 7)], phase: 0, v: 0, d: -1 - i, up: runs[(i * 5 + 2) % runs.length].a + .4 }); }
  } else if (hill) { // king of the very small castle
    add('kidA', { at: 3.2, act: king }); ['kidD', 'kidB', 'kidE', 'kidC'].forEach((kind, i) => add(kind, { at: 3.7 + i * .3, act: court, i })); if (tall < .3) claimed.push([hero.x, hero.z, 3]);
  }
  const wearing = (f, w) => { const m = w ? f.set[w] : f.own; f.own ||= f.m; const next = w ? m : f.own; if (f.m !== next) { f.m.visible = false; f.m = next; f.m.visible = true; } };
  function king(f, t) { const x = top.x || hero.x, z = top.z || hero.z, hop = Math.abs(Math.sin(t * 4.2)), y = ground(x, z); put(f, x + .35, z, toCam + Math.sin(t * .9) * .7, y + hop * .28, -.05, Math.sin(t * 4.2) * .12); f.squash = 1 - .16 * (hop < .2 ? 1 - hop / .2 : 0); }
  function court(f, t, dt) { const a = toCam + (f.i - 1.5) * .85 + (f.i > 1 ? .25 : -.25), r = 2.0 + tall * .9 + (f.i % 2) * .5, x = (top.x || hero.x) + Math.sin(a) * r, z = (top.z || hero.z) - Math.cos(a) * r, k = clamp(t * .8), from = 4 * (1 - k), w = (t * 1.5 - f.i * .22) % 2, hop = w > 0 && w < .5 ? Math.sin(w / .5 * PI) : 0; put(f, x + Math.sin(a) * from, z - Math.cos(a) * from, a + PI, ground(x, z) + hop * .42 + (k < 1 ? Math.abs(Math.sin(t * 9)) * .1 : 0), 0, hop ? 0 : Math.sin(t * 3 + f.ph) * .05); if (!hop && w - dt * 1.5 < .5 && w > .5) fx.poof(x, ground(x, z), z, .15); } // a Mexican wave of four
  function sledder(f, t, dt) { // d: metres from the summit along the run
    const r = f.run, at = d => ground(top.x + Math.sin(r.a) * d, top.z - Math.cos(r.a) * d);
    if (f.phase === 0) { // the long haul
      if (f.d < 0) f.d = Math.min(r.free, hill.r + 2) * (.45 + .55 * rng()); wearing(f, 'climb'); const steep = clamp((ground(top.x + Math.sin(f.up) * Math.max(0, f.d - .5), top.z - Math.cos(f.up) * Math.max(0, f.d - .5)) - ground(top.x + Math.sin(f.up) * f.d, top.z - Math.cos(f.up) * f.d)) * 1.6, -.2, 1), st = t * 8.5 + f.ph; f.foot = Math.sin(st) > 0 ? 1 : -1; f.d -= dt * (2.1 - steep * .9) * (.55 + .45 * Math.abs(Math.sin(st)));
      const x = top.x + Math.sin(f.up) * f.d, z = top.z - Math.cos(f.up) * f.d; put(f, x, z, turn(f.h, f.up + PI, Math.min(1, dt * 9)), ground(x, z) + Math.abs(Math.sin(st)) * .08, steep * .42, Math.sin(st) * .10); if (f.d < .4) { f.phase = 1; f.wait = 1.25 + rng() * .5; f.d = .15; } }
    else if (f.phase === 1) { // top of the world: hop, look down, sit, wriggle
      const w = f.wait -= dt; wearing(f, w > .55 ? 'kid' : null); f.h = turn(f.h, r.a, Math.min(1, dt * 9)); put(f, f.x, f.z, f.h, ground(f.x, f.z) + (w > .55 ? Math.abs(Math.sin(w * 8)) * .22 : .03), w > .55 ? 0 : Math.sin(t * 24) * .05 - .1, 0); if (w < 0) { f.phase = 2; f.v = 1.6; f.y = ground(f.x, f.z); f.wild = rng() < .42; if (rng() < .55) say('sledWhee', f.x, { gain: .55 + tall * .08 }); } }
    else if (f.phase === 2) { const s = (at(f.d) - at(f.d + .5)) / .5; f.v = Math.max(0, f.v + (s * 9.2 - .9 - f.v * .16) * dt); f.d += f.v * dt / Math.hypot(1, s); const x = top.x + Math.sin(r.a) * f.d, z = top.z - Math.cos(r.a) * f.d, y = at(f.d); f.vy = (f.vy || 0) - 13 * dt; f.y += f.vy * dt; if (f.y <= y) { f.vy = clamp(Math.max((y - f.y) / Math.max(dt, .001) * .4, -s * f.v), -6, 2.7); f.y = y; } // little hops where the pile is lumpy
      const air = clamp((f.y - y) * 3); put(f, x, z, r.a + Math.sin(t * 5 + f.ph) * .07, f.y + .03, -Math.atan(s) * .85 + air * .25, Math.sin(t * 6 + f.ph) * .06); if (f.v > 2) for (const q of [-1, 1]) if (rng() < dt * 26) fx.powder(x + Math.cos(r.a) * q * .3, f.y + .08, z + Math.sin(r.a) * q * .3, Math.sin(r.a) * f.v * .35 + Math.cos(r.a) * q * (1 + rng() * 1.4), .9 + f.v * .16, -Math.cos(r.a) * f.v * .35 + Math.sin(r.a) * q * (1 + rng() * 1.4), .28 + f.v * .04, .65);
      if (f.wild && f.v > 2.2 && f.d > r.free * .5 && s < .25) { f.phase = 4; f.wait = 0; f.sx = x; f.sz = z; f.sv = f.v; wearing(f, 'kid'); f.set.toy.visible = true; for (let i = 0; i < 12; i++) fx.powder(x, y + .2, z, (rng() - .5) * 4 + Math.sin(r.a) * 2, 1.5 + rng() * 2, (rng() - .5) * 4 - Math.cos(r.a) * 2, .5, .9); } else if (f.v < .3 || f.d > r.free) { f.phase = 3; f.wait = .9; } }
    else if (f.phase === 3) { wearing(f, f.wait > .45 ? null : 'kid'); put(f, f.x, f.z, f.h, ground(f.x, f.z) + (f.wait < .45 ? Math.sin(f.wait / .45 * PI) * .35 : .02), 0, 0); if ((f.wait -= dt) < 0) again(f); }
    else { // head over heels, sled goes on without you, up you pop with snow on your hat
      const w = f.wait += dt, go = f.sv * .55 * (1 - Math.exp(-w * 2.4)) / 2.4 * 2, x = f.sx + Math.sin(r.a) * go, z = f.sz - Math.cos(r.a) * go, y = ground(x, z), roll = clamp(w / .75), toy = f.set.toy, far = go * 1.7, tx = f.sx + Math.sin(r.a) * far + Math.cos(r.a) * .4, tz = f.sz - Math.cos(r.a) * far + Math.sin(r.a) * .4; toy.position.set(tx, ground(tx, tz) + .03, tz); toy.rotation.set(0, -r.a + w * 2 * (1 - roll), 0); toy.scale.setScalar(1.12);
      if (w < .75) { put(f, x, z, r.a, y + .28 + Math.sin(roll * PI) * .45, -roll * TAU * 1.0, 0); if (rng() < dt * 50) fx.powder(x, y + .3, z, (rng() - .5) * 3, 1 + rng(), (rng() - .5) * 3, .45, .7); } else if (w < 1.5) put(f, x, z, r.a, y - .42, -1.35 + Math.sin(w * 26) * .08, 0); else { const u = clamp((w - 1.5) / .3), pop = Math.sin(u * PI) * .55; if (w - dt < 1.5) for (let i = 0; i < 10; i++) fx.powder(x, y + .5, z, (rng() - .5) * 3, 1.5 + rng() * 1.6, (rng() - .5) * 3, .4, .8); put(f, x, z, turn(f.h, toCam, Math.min(1, dt * 8)), y + pop + (w > 1.8 ? Math.abs(Math.sin(w * 9)) * .12 : 0), 0, w > 1.8 ? Math.sin(w * 22) * .1 * clamp(2.6 - w) : 0); if (w > 2.9) { toy.visible = false; again(f); } } }
  }
  function again(f) { f.phase = 0; f.run = runs[rng() * Math.min(runs.length, 7) | 0]; f.up = Math.atan2(f.x - top.x, -(f.z - top.z)); f.d = Math.hypot(f.x - top.x, f.z - top.z); }

  // a snowball fight that has been going on for years
  { const s = stage(-(3.4 + tall * 1.5), -1, .8, 3.8); if (s) for (const q of [-1, 1]) { const [x, z] = rel(s[0] + q * 1.9, s[1]); add(q < 0 ? 'kidE' : 'kidD', { at: 2.8, act: fighter, sx: x, sz: z, q }); } }
  function fighter(f, t, dt) { // 2.4 s each way: wind up, throw, and the other one ducks in time or does not
    const foe = f.foe ||= folk.find(o => o !== f && o.act === fighter), c = t % 4.8, mine = f.q < 0 ? c < 2.4 : c >= 2.4, q = c % 2.4, y = ground(f.sx, f.sz), look = Math.atan2(foe.sx - f.sx, -(foe.sz - f.sz)), n = Math.floor(t / 2.4), hit = (n * 7 + 3) % 5 > 1; f.squash = 1;
    if (mine) { const lean = q < .45 ? .42 * smoothstep(0, .4, q) : q < .62 ? lerp(.42, -.4, (q - .45) / .17) : -.4 * (1 - smoothstep(.62, 1, q)), glee = q > 1.15 && hit ? Math.abs(Math.sin(q * 9)) * .3 : 0; put(f, f.sx, f.sz, look, y + glee, lean, 0); if (q >= .55 && q - dt < .55) { const b = fx.spawnClod(); if (b) { const T = .5, dx = foe.sx - f.sx, dz = foe.sz - f.sz; b.x = f.sx; b.y = y + 1.05; b.z = f.sz; b.vx = dx / T; b.vz = dz / T; b.vy = (.72 - 1.05) / T + 12.5 * T / 2; b.vol = 0; b.r = .15; b.spin = 9; b.life = hit ? T : T * 2.2; } } }
    else if (q < 1.05) { const d = hit ? 0 : smoothstep(.75, .92, q); f.squash = 1 - .5 * d; put(f, f.sx, f.sz, look, y + (q < .6 ? Math.abs(Math.sin(t * 7)) * .1 : 0), 0, Math.sin(t * 7) * .08 * (1 - d)); }
    else if (hit) { const w = q - 1.05, fall = w < .28 ? smoothstep(0, .28, w) : 1 - smoothstep(.95, 1.2, w); if (w < dt * 1.01) for (let i = 0; i < 12; i++) fx.powder(f.sx, y + .8, f.sz, (rng() - .5) * 4, .6 + rng() * 2, (rng() - .5) * 4, .35, .7); put(f, f.sx - Math.sin(look) * fall * .5, f.sz + Math.cos(look) * fall * .5, look, y + (w < .28 ? Math.sin(w / .28 * PI) * .25 : 0) + .1 * fall, fall * 1.45, 0); }
    else { f.squash = 1 - .5 * (1 - smoothstep(1.05, 1.25, q)); put(f, f.sx, f.sz, look, y + (q > 1.25 ? Math.abs(Math.sin(q * 9)) * .3 : 0), 0, q > 1.25 ? Math.sin(q * 18) * .12 : 0); }
  }

  // the ball that always wins: it grows, it slows, it gets hugged
  { const s = stage(3.8 + tall * 1.5, -1.6, .9, 4.4); if (s) { const ball = new THREE.Mesh(fx.clodMesh.geometry, R.makeMaterial({ noCut: true, soft: .5, lift: .05 })); ball.visible = false; group.add(ball); add('walkKid', { at: 3.1, act: roller, ball, l: s[0], dd: s[1] }); } }
  function roller(f, t, dt) { const c = t % 7.4, n = Math.floor(t / 7.4), way = n % 2 ? -1 : 1, k = c < 4.6 ? 1 - (1 - c / 4.6) ** 1.6 : 1, r = lerp(.2, .72, k), [x, z] = rel(f.l + way * lerp(-2.2, 2.2, k), f.dd), h = Math.atan2(R0[0] * way, -R0[1] * way), y = ground(x, z), b = f.ball; b.visible = c < 6.5; f.foot = Math.sin(t * 9) > 0 ? 1 : -1;
    if (c < 6.5) { const sink = c > 5 ? smoothstep(5, 5.3, c) * .16 : 0; b.position.set(x, y + r * .92 - sink, z); b.scale.setScalar(r); b.rotation.set(0, -h, 0); b.rotateX(-k * 7); }
    const bx = x - Math.sin(h) * (r + .28), bz = z + Math.cos(h) * (r + .28); if (c < 4.6) put(f, bx, bz, h, ground(bx, bz) + Math.abs(Math.sin(t * 9)) * .06, -.28 - k * .2, Math.sin(t * 9) * .07); else if (c < 6.5) { const u = smoothstep(4.7, 5.05, c); f.foot = 1; put(f, lerp(bx, x - Math.sin(h) * .25, u), lerp(bz, z + Math.cos(h) * .25, u), h, lerp(ground(bx, bz), y + r * 1.35, u) + Math.sin(u * PI) * .35, -1.35 * u, c > 5.4 ? Math.sin(c * 9) * .12 : 0); } else { const u = clamp((c - 6.5) / .3); if (c - dt < 6.5) { fx.poof(x, y + .3, z, 1.1); fx.poof(x, y + .3, z, .8); } f.foot = 1; put(f, x, z, h, y + lerp(.9, 0, u * u), -1.35 * (1 - smoothstep(.45, .85, c - 6.5)), 0); } }

  // you, with a mug, looking at what you made
  { const s = Math.sin(park.h), c = Math.cos(park.h); let q = 1; if (c * Math.sin(end.yaw) + s * Math.cos(end.yaw) < 0) q = -1; const x = park.x + c * q * 1.75 + s * .3, z = park.z + s * q * 1.75 - c * .3; add('mug', { at: Math.max(2.4, park.time + .35), act: (f, t, dt) => { const yawn = smoothstep(4, 4.6, t % 9) * (1 - smoothstep(5.6, 6.1, t % 9)); f.squash = 1 + yawn * .1; put(f, x, z, turn(f.h, Math.atan2(hero.x - x, -(hero.z - z)) + yawn * .5, Math.min(1, dt * 3)), ground(x, z) + Math.abs(Math.sin(t * 2.1)) * .02, yawn * .22, Math.sin(t * 1.1) * .03); if (rng() < dt * 2.2) fx.smoke(x + Math.sin(f.h) * .42, ground(x, z) + 1.15, z - Math.cos(f.h) * .42, .09, 1.5); } }); }

  // breakfast: a queue outside the best door in the picture, hopping to keep warm
  { let best = null, q = 0; for (const h of L.houses) if (h.b.doors.length) { const f = (h.x - hero.x) * F0[0] + (h.z - hero.z) * F0[1], l = Math.abs((h.x - hero.x) * R0[0] + (h.z - hero.z) * R0[1]), v = (h.kind === 'bakery' ? 5 : h.kind === 'school' || h.kind === 'station' ? 2 : .6) - (l > (end.d + f) * THX * .8 || f < 3 ? 9 : 0); if (v > q) { q = v; best = h; } }
    if (best && best.kind !== 'cottage') { const h = best, nx = Math.sin(h.rot), nz = -Math.cos(h.rot), sx = Math.cos(h.rot), sz = Math.sin(h.rot); ['walkC', 'walkKid', 'mug', 'walkA'].forEach((kind, i) => { const x = h.door.x + nx * .5 + sx * (.2 + i * .82), z = h.door.z + nz * .5 + sz * (.2 + i * .82), j = S.idx(x, z); if (j < 0 || L.solid[j]) return; claimed.push([x, z, .5]); add(kind, { at: 3 + i * .5, act: (f, t) => { const w = (t * 1.1 + i * .17) % 1.6, hop = w < .32 ? Math.sin(w / .32 * PI) : 0, peek = i && Math.sin(t * .7 + i * 2) > .6 ? .5 : 0; put(f, x + nx * peek * .3, z + nz * peek * .3, Math.atan2(-sx, sz) - peek, ground(x, z) + hop * .16, 0, peek * .25 + Math.sin(t * 2 + i) * .03); } }); }); } }

  // skaters, if the pond is open
  for (const a of L.areas.filter(q => q.pond)) { let clear = 0, n = 0; for (let i = 0; i < 60; i++) { const q = i / 60 * TAU, k = .25 + (i % 4) * .2, j = S.idx(a.x + Math.cos(q) * a.rx * k, a.z + Math.sin(q) * a.rz * k); n++; if (j >= 0 && S.h[j] < .12) clear++; } a.open = clear / n; ['skateA', 'skateB', 'skateKid', 'skateKid', 'skateA'].forEach((kind, i) => add(kind, { at: 3.2 + i * .5, act: skate, a, k: .36 + (i % 3) * .19, sp: (i % 2 ? -1 : 1) * (.42 + rng() * .22), th: rng() * TAU })); }
  function skate(f, t, dt) { const a = f.a; f.th += f.sp * dt * (1 + .25 * Math.sin(t * 1.3 + f.ph)); const k = f.k + .07 * Math.sin(t * .9 + f.ph), x = a.x + Math.cos(f.th) * a.rx * k, z = a.z + Math.sin(f.th) * a.rz * k, px = -Math.sin(f.th) * a.rx * f.sp, pz = Math.cos(f.th) * a.rz * f.sp, spin = (t * .23 + f.ph) % 1 < .16 ? ((t * .23 + f.ph) % 1) / .16 * TAU : 0; put(f, x, z, Math.atan2(px, -pz) + spin, ground(x, z) + .05, 0, Math.sin(t * 3.1 + f.ph) * .16 - Math.sign(f.sp) * .08); }

  // the bakery van and a car use the open street; a dog joins in
  const longest = roads.slice().sort((a, b) => b.len - a.len)[0]; if (longest) { add('van', { mesh: carMesh('van', mat), at: 3, act: drive, r: longest, u: .1, dir: 1, v: 0, cruise: 4.4, len: 1.7 }); add('car', { mesh: carMesh('car', mat), at: 4.6, act: drive, r: longest, u: longest.closed ? .62 : .9, dir: longest.closed ? 1 : -1, v: 0, cruise: 3.7, len: 1.6 }); add('dog', { at: 3.4, act: dog }); }
  function drive(f, t, dt) {
    const look = f.u + f.dir * (f.len + 1.6 + f.v * .5) / f.r.len, p = along(f.r, f.u), wrap = f.r.closed ? (look + 1) % 1 : look, q = along(f.r, wrap), side = q.h + (f.dir < 0 ? PI : 0), ox = Math.cos(side) * f.r.w * .22, oz = Math.sin(side) * f.r.w * .22; let go = f.r.closed || (look > .03 && look < .97) ? open(q.x + ox, q.z + oz) : false;
    const T = L.train; if (T && Math.abs(q.z - T.z) < 4.2 && Math.abs(p.z - T.z) > 2.6 && (T.warned || T.active)) go = false; if (Math.hypot(P.x - q.x - ox, P.z - q.z - oz) < 2.6) go = false; for (const o of folk) if (o !== f && o.m.visible && !/skate|sled/.test(o.kind) && Math.hypot(o.x - q.x - ox, o.z - q.z - oz) < 1.35) go = false;
    f.v += clamp((go ? f.cruise : 0) - f.v, -9 * dt, 3 * dt); if (!go && f.v < .1 && (f.still = (f.still || 0) + dt) > 2.6) { f.still = 0; if (!f.r.closed) f.dir = -f.dir; else if (rng() < .4) say('honkSoft', f.x, { gain: .3 }); } if (go) f.still = 0; f.u += f.dir * f.v * dt / f.r.len; if (f.r.closed) f.u = (f.u + 1) % 1; else f.u = clamp(f.u, .03, .97);
    const h = p.h + (f.dir < 0 ? PI : 0), x = p.x + Math.cos(h) * f.r.w * .22, z = p.z + Math.sin(h) * f.r.w * .22; if (f.px == null) { f.px = x; f.pz = z; f.h = h; } f.px = lerp(f.px, x, Math.min(1, dt * 7)); f.pz = lerp(f.pz, z, Math.min(1, dt * 7)); put(f, f.px, f.pz, turn(f.h, h, Math.min(1, dt * 6)), ground(f.px, f.pz) * .8 + Math.sin(t * 24) * .008, (f.cruise - f.v) * .006); if (f.v > .5 && rng() < dt * 5) fx.powder(f.x - Math.sin(h) * 1.6, .25, f.z + Math.cos(h) * 1.6, 0, .5, 0, .35, 1.2);
  }
  function dog(f, t, dt) { const run = folk.find(o => o.phase === 2 && o.v > 1.5); if (run) f.goal = { x: run.x - Math.sin(run.h) * 1.2 + Math.cos(run.h) * .9, z: run.z + Math.cos(run.h) * 1.2 + Math.sin(run.h) * .9 }; if (!f.goal || Math.hypot(f.goal.x - f.x, f.goal.z - f.z) < .5) { if (!f.goal) { const p = along(longest, .3); f.x = p.x; f.z = p.z; } const near = folk.filter(o => o !== f && o.m.visible && /walk|wave|sled/.test(o.kind)), o = near[rng() * near.length | 0], p = o || along(longest, rng()); f.goal = { x: p.x + (rng() - .5) * 2, z: p.z + (rng() - .5) * 2 }; if (rng() < .3) say('dogFar', f.x, { gain: .5 }); } const w = Math.atan2(f.goal.x - f.x, -(f.goal.z - f.z)), h = turn(f.h, w, Math.min(1, dt * 7)), v = (run ? 5.6 : 4.2) * dt, x = f.x + Math.sin(h) * v, z = f.z - Math.cos(h) * v, j = S.idx(x, z); if (j < 0 || L.solid[j]) { f.goal = null; const p = along(longest, rng()); f.goal = { x: p.x, z: p.z }; f.h += 2 * dt; return; } put(f, x, z, h, ground(x, z) + Math.abs(Math.sin(t * 11)) * .2, Math.cos(t * 11) * .14); }

  // birds leave the trees
  const birds = []; for (let i = 0; i < 14; i++) { const a = rng() * TAU, q = 8 + rng() * 14; birds.push({ x: end.x + Math.cos(a) * q, z: end.z + Math.sin(a) * q, a: rng() * TAU, at: 1.6 + rng() * 1.6, r: 9 + rng() * 9, sp: .32 + rng() * .15, ph: rng() * TAU }); }
  const flock = new THREE.InstancedMesh(folkGeometry('bird'), mat, birds.length), m4 = new THREE.Matrix4(), wing = new THREE.Vector3(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'); flock.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(birds.length * 3).fill(1), 3); flock.frustumCulled = false; flock.userData.noShadow = true; m4.makeScale(0, 0, 0); birds.forEach((_, i) => flock.setMatrixAt(i, m4)); group.add(flock);

  const out = {
    done: false, capture: false, ready: false, t: 0, taken: -1,
    /** the player pressed the button */
    take() { if (out.ready && out.taken < 0) { out.taken = out.t; out.capture = true; } },
    skip() { if (out.t < READY - .05) { const s = READY - .05 - out.t; for (let i = 0, n = Math.ceil(s * 30); i < n; i++) act(1 / 30, out.t + i / 30); out.t = READY - .05; } },
    /** aim for a card of another shape; call with nothing to go back */
    group, frame(aspect) { aim(!aspect ? view : Math.abs(aspect - PHOTO) < .01 ? photo : compose(aspect, end.yaw)); }, park, body,
    update(dt) {
      const was = out.t; out.t += dt; const t = out.t; R.setDawn(lerp(k0, 1, smoothstep(0, READY, t))); fly(t); bow(t); if (!park.done) drivePark(t);
      if (was === 0) say('birds'); if (was < 1.2 && t >= 1.2) say('bellFar', end.x, { gain: .7 });
      for (const h of L.houses) if (h.dawnAt && was < h.dawnAt && t >= h.dawnAt) { h.openDoor(1); say('doorOpen', h.x, { gain: .5 }); h.later(2.6, () => h.openDoor(0)); }
      act(dt, t); if (t >= READY) out.ready = true; if (t >= READY + WAIT) out.take(); if (out.taken >= 0 && t >= out.taken + HOLD) out.done = true;
    },
  };
  function act(dt, t) {
    for (const f of folk) if (t > f.at) { f.grow = Math.min(1, (t - f.at) * 4); f.m.visible = true; f.act(f, t - f.at, dt); const s = .01 + (/van|car/.test(f.kind) ? 1.12 : 1.22) * f.grow, q = f.squash || 1; f.m.scale.set(s * f.foot * (2 - q), s * q, s * (2 - q)); }
    birds.forEach((b, i) => { if (t < b.at) return; const q = t - b.at, a = b.a + q * b.sp, k = Math.min(1, q * .3); pos.set(b.x + Math.cos(a) * b.r * k, 3 + Math.min(q * 2.6, 13) + Math.sin(q + b.ph) * .8, b.z + Math.sin(a) * b.r * k - q * .3); wing.set(1.7 * (.45 + .55 * Math.abs(Math.sin(q * 13 + b.ph))), 1.7, 1.7); flock.setMatrixAt(i, m4.compose(pos, quat.setFromEuler(eul.set(.1, -(a + PI), 0)), wing)); }); flock.instanceMatrix.needsUpdate = true;
  }
  for (const h of L.houses) if (!h.awake) h.wake(ctx); // nobody sleeps through this
  return out;
}
