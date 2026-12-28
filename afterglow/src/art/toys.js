// AFTERGLOW round-two toys: one per night. export TOYS + animateToy. Same shapes and conventions as props.js.
//
// TOYS[type] = { parts:[{mesh, offset:[x,y,z], anim?, i?}], light:{y,r,g,b,radius,x?}|null, height, r }   (lazy, built on first use)
// animateToy(anim, part, t, wake, k, out) writes EVERY field of out {x,y,z,yaw,pitch,roll,s,sy,visible,glow}. Never allocates.
//   Place a part exactly like a prop part: pos + yaw(h) * (part.offset + out.xyz); yaw = h + out.yaw; pitch/roll/s/sy from out.
//   item.wake = wake, item.glow = out.glow. t = seconds on any continuous clock. k = 0..1 progress of the toy's big moment
//   (0 = idle; leave it at 0, or at 1 for toys whose moment leaves them changed: snowpal, flashcar).
//
// projector  static booth on stilts, front +z. wake = booth window and bulbs.
// projhead   the lens unit. Place at the SAME x,z with h = atan2(poolZ - z, poolX - x) (lens points +x). Its parts carry the height.
//            wake = lamp on. k = a "scene": lens flares twice, head kicks, reels whirr.
// flashcar   parked car facing +x. wake 1 = parked glow. k = celebration (four flashes with a bounce, then lights stay on at k = 1).
//            Offset k per car for a ripple down the row. item.tint recolours the paint.
// vent       flat floor vent, radius 1.6, safe to drive over (top at y 0.26). wake = fan and warm breath. k = the puff (ring of light
//            shoots up 3 units, glow surges, chevrons flash). Start k when the car crosses the centre.
// snowball   radius 1, origin at its CENTRE: set y = radius, s = radius, yaw = travel heading, pitch = -distance / radius.
//            wake = sparkle. k = a nudge (quick swell).
// snowpal    snowman, base ball radius 1 (use the snowball's s). Faces +z. k 0..1 builds it: base settles, middle hops on, head hops on,
//            arms pop, hat drops, lights come on, waves. Hold k = 1 afterwards: it waves again every few seconds.
// horse      runaway, faces +x, origin on the ground. wake = gallop amount and mane glow (0 stands still). Speed the stride by scaling t
//            (stride = 1.4 per second of t). k = caught: rears up, mane flares, settles.
// foglamp    paper lantern on a float. Its candle is always on (reads through fog at wake 0). wake = paper lights up.
//            k = found: flares, lifts on its string, spins once, settles.
import { make, lazy, box, cyl, ball, ring, tube, curve, lathe, stack, extrude, deform, blob, smin, sdEll, sdCap, mixc, hex, lerp, clamp, smooth, noise, rusty, TAU } from './meshkit.js';
const { PI, sin, cos, abs, max, min, floor, exp } = Math, H = PI / 2, X = [0, 0, -H], Z = [H, 0, 0];
const BULB = '#ffc069', CHROME = '#8f949b', DARK = '#191b20', GLASS = '#0f1920', SNOW = '#d6e1f1';
const P = (mesh, offset = [0, 0, 0], anim, extra) => ({ mesh, offset, ...(anim ? { anim } : {}), ...extra });
const LT = (y, c, k, radius) => { const q = hex(c); return { y, r: q[0] * k, g: q[1] * k, b: q[2] * k, radius }; };
const dot = (m, at, c, r = 0.05, em = 4, mat = 0) => m.add(ball(r, 5, 3), c, { at, em, mat });
const pilot = (m, at, c = '#ff9440', r = 0.06) => m.add(ball(r, 6, 4), c, { at, mat: 3, em: 1.7 });
const hsh = i => { const v = sin(i * 127.1 + 11.7) * 43758.5453; return v - floor(v); };

const T = {};

// ================= 2 DRIVE-IN: projector + flashing cars =================
T.projector = () => {
  const booth = make(m => {
    const R = rusty('#86a79c', 0.45, 2.6, 4), CR = rusty('#e3d3ac', 0.3, 2.2, 8);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { m.add(tube([[sx * 0.82, 0.07, sz * 0.82], [sx * 0.58, 2.1, sz * 0.58]], 0.075, 6), R, { mat: 1 }); m.add(cyl(0.16, 0.08, 8, 0.02), DARK, { at: [sx * 0.82, 0, sz * 0.82] }); }
    for (const s of [-1, 1]) { m.add(tube([[-0.76, 0.5, s * 0.76], [0.62, 1.75, s * 0.62]], 0.035, 4), R); m.add(tube([[0.76, 0.5, s * 0.76], [-0.62, 1.75, s * 0.62]], 0.035, 4), R); m.add(tube([[s * 0.76, 0.5, -0.76], [s * 0.62, 1.75, 0.62]], 0.035, 4), R); }
    m.add(box(1.8, 0.14, 1.8, 0.05), '#5a4a3c', { at: [0, 2.15, 0] });
    m.add(box(1.34, 1.0, 1.34, 0.12, 2), CR, { at: [0, 2.72, 0], mat: 1 }); m.add(box(1.42, 0.16, 1.42, 0.05), '#b8452f', { at: [0, 3.22, 0], mat: 1 }); m.add(box(1.42, 0.1, 1.42, 0.04), '#b8452f', { at: [0, 2.3, 0], mat: 1 });
    m.add(lathe([[1.1, 3.28], [1.04, 3.36], [0.52, 3.56], [0.34, 3.58]], 4), '#b8452f', { mat: 1, crease: 30 }); m.add(cyl(0.2, 0.2, 10, 0.03), CHROME, { at: [0, 3.56, 0], mat: 1 });
    m.add(box(0.74, 0.42, 0.06, 0.03), '#ffe3b0', { at: [0, 2.84, 0.67], em: 3.2 }); m.add(box(0.84, 0.06, 0.12, 0.02), '#5a4a3c', { at: [0, 2.6, 0.7] }); m.add(box(0.06, 0.42, 0.4, 0.02), '#ffe3b0', { at: [0.67, 2.84, 0], em: 2.4 });
    for (const z of [-0.2, 0.2]) m.add(tube([[-0.95, 0, z], [-0.72, 2.2, z]], 0.035, 4), CHROME); for (let k = 0; k < 6; k++) { const u = (k + 0.5) / 6.4; m.add(tube([[lerp(-0.95, -0.72, u), u * 2.2, -0.2], [lerp(-0.95, -0.72, u), u * 2.2, 0.2]], 0.028, 4), CHROME); }
    for (let k = 0; k < 12; k++) { const a = floor(k / 3), u = (k % 3 - 1) * 0.48, c = cos(a * H), s = sin(a * H); dot(m, [c * 0.74 - s * u, 3.1, s * 0.74 + c * u], k % 2 ? BULB : '#ff8f7a', 0.06, 5); }
    pilot(m, [0.3, 2.5, 0.69]);
  });
  return { parts: [P(booth, [0, 0, 0], 'booth')], light: LT(3, '#ffd9a6', 1.6, 6), height: 4.7, r: 1.2, head: 'projhead' };
};
T.projhead = () => {
  const tip = [0.4 + 0.5 * 0.955, -0.5 * 0.295, 0], RZ = [0, 0, -H - 0.3];
  const head = make(m => {
    const G = rusty('#5e7a74', 0.25, 3, 2);
    m.add(cyl(0.15, 0.36, 8, 0.02), CHROME, { at: [0, -0.5, 0], mat: 1 });
    m.add(box(1.05, 0.58, 0.62, 0.12, 2), G, { at: [-0.08, 0, 0], mat: 1 }); m.add(cyl(0.3, 0.42, 12, 0.05), '#3d4650', { at: [-0.95, 0.02, 0], rot: X, mat: 1 });
    for (let k = 0; k < 3; k++) m.add(ring(0.31, 0.03, 12, 4), '#ff6a3c', { at: [-0.85 + k * 0.1, 0.02, 0], rot: [0, 0, H], em: 2 });
    m.add(cyl(0.21, 0.5, 12, 0.03, 0.25), '#2b3138', { at: [0.4, 0, 0], rot: RZ, mat: 1 }); m.add(ring(0.26, 0.045, 14, 5), BULB, { at: tip, rot: [0, 0, H - 0.3], em: 3 });
    m.add(ball(0.215, 12, 7), '#fff3d0', { at: tip, em: 6, s: [0.6, 1, 1] });
    m.add(tube([[0.2, 0.2, 0.12], [0.3, 0.72, 0.12]], 0.045, 5), CHROME, { mat: 1 }); m.add(tube([[-0.35, 0.2, 0.12], [-0.5, 0.66, 0.12]], 0.045, 5), CHROME, { mat: 1 });
    m.add(box(0.3, 0.2, 0.05, 0.02), '#ffe3b0', { at: [-0.1, 0.02, 0.32], em: 2.2 }); m.add(box(0.3, 0.2, 0.05, 0.02), '#ffe3b0', { at: [-0.1, 0.02, -0.32], em: 2.2 });
  });
  const reel = R => make(m => {
    m.add(ring(R, 0.05, 16, 5), CHROME, { rot: Z, mat: 1 }); m.add(cyl(R * 0.74, 0.1, 14, 0.02), '#2a2320', { at: [0, 0, -0.05], rot: Z }); m.add(cyl(0.09, 0.18, 8, 0.02), '#d8cda6', { at: [0, 0, -0.09], rot: Z, mat: 1 });
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; m.add(box(R * 0.95, 0.075, 0.13, 0.02), CHROME, { at: [cos(a) * R * 0.5, sin(a) * R * 0.5, 0], rot: [0, 0, a], mat: 1 }); dot(m, [cos(a + 1.05) * R, sin(a + 1.05) * R, 0], k ? BULB : '#ff8f7a', 0.085, 5); }
  });
  return { parts: [P(head, [0, 4.25, 0], 'projHead'), P(reel(0.4), [0.3, 5.0, 0], 'reel', { i: 0 }), P(reel(0.33), [-0.5, 4.93, 0], 'reel', { i: 1 })], light: LT(4.2, '#fff0c8', 2.4, 8), height: 5.4, r: 1.2 };
};
T.flashcar = () => {
  const car = make(m => {
    const PA = rusty('#6fb3a4', 0.22, 2.2, 5), CREAM = '#e9dcba';
    m.add(stack([{ y: 0.24, x0: -1.38, x1: 1.36, z: 0.62, r: 0.22 }, { y: 0.5, x0: -1.42, x1: 1.4, z: 0.67, r: 0.26 }, { y: 0.72, x0: -1.36, x1: 1.3, z: 0.64, r: 0.26 }], { top: 0.07, bot: 0.06, seg: 3 }), PA, { mat: 1, crease: 50 });
    m.add(stack([{ y: 0.74, x0: -0.78, x1: 0.5, z: 0.57, r: 0.2 }, { y: 1.04, x0: -0.6, x1: 0.24, z: 0.48, r: 0.2 }], { top: 0.08, seg: 3 }), (x, y, z, nx, ny) => (ny > 0.45 ? hex(CREAM) : hex(GLASS)), { mat: 1, crease: 50, crisp: true });
    m.both(m => {
      for (const x of [-0.86, 0.88]) { m.add(cyl(0.27, 0.2, 12, 0.05), DARK, { at: [x, 0.27, 0.48], rot: Z }); m.add(cyl(0.15, 0.03, 10, 0.01), '#d8cda6', { at: [x, 0.27, 0.68], rot: Z, mat: 1 }); }
      m.add(extrude([[-1.5, 0.66], [-0.75, 0.7], [-0.95, 0.78], [-1.52, 0.98]], 0.07, 0.02), PA, { at: [0, 0, 0.6], mat: 1 }); m.add(ball(0.065, 6, 4), '#ff4a3a', { at: [-1.5, 0.82, 0.6], em: 3 });
      m.add(cyl(0.15, 0.08, 10, 0.02), CHROME, { at: [1.36, 0.56, 0.42], rot: X, mat: 1 }); m.add(ball(0.155, 10, 6), '#fff1c4', { at: [1.43, 0.56, 0.42], em: 6, s: [0.55, 1, 1] }); m.add(ball(0.07, 6, 4), '#ffc069', { at: [1.46, 0.36, 0.5], em: 5 });
    });
    m.add(box(0.1, 0.11, 1.4, 0.04), CHROME, { at: [1.44, 0.33, 0], mat: 1 }); m.add(box(0.1, 0.11, 1.4, 0.04), CHROME, { at: [-1.46, 0.33, 0], mat: 1 }); m.add(box(0.06, 0.14, 0.5, 0.02), '#d8cda6', { at: [1.41, 0.52, 0], mat: 1 });
    m.add(box(0.5, 0.03, 0.5, 0.01), CREAM, { at: [0.85, 0.8, 0], mat: 1 });
  });
  return { parts: [P(car, [0, 0, 0], 'flashcar')], light: { ...LT(0.6, '#fff0c8', 2.4, 7), x: 2.4 }, height: 1.15, r: 1.45 };
};

// ================= 5 ROOFTOP: vent =================
T.vent = () => {
  const base = make(m => {
    m.add(ring(1.52, 0.15, 28, 6, 0.85), rusty('#8f949b', 0.4, 3, 6), { at: [0, 0.12, 0], mat: 1, crease: 60 });
    for (let k = 0; k < 7; k++) { const z = (k - 3) * 0.4, l = Math.sqrt(1.5 * 1.5 - z * z) * 2; m.add(box(l, 0.035, 0.13, 0.012), '#aab0b6', { at: [0, 0.22, z], rot: [0.5, 0, 0], mat: 1 }); }
    m.add(box(0.08, 0.05, 3.0, 0.015), '#aab0b6', { at: [0, 0.2, 0], mat: 1 });
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; m.add(cyl(0.07, 0.07, 6, 0.02), '#d8cda6', { at: [cos(a) * 1.52, 0.22, sin(a) * 1.52], mat: 1 }); }
  });
  const pit = make(m => { m.add(cyl(1.42, 0.04, 24, 0.01), (x, y, z) => { const q = smooth(1.4, 0.3, Math.hypot(x, z)); return [0.1 + 0.3 * q, 0.045 + 0.16 * q, 0.012 + 0.05 * q]; }, { em: 5 }); m.add(cyl(0.42, 0.05, 14, 0.01), [0.5, 0.36, 0.18], { em: 8 }); });
  const fan = make(m => {
    m.add(cyl(0.24, 0.1, 10, 0.03), '#3a3f46', { mat: 1 }); dot(m, [0, 0.1, 0], '#ffd27a', 0.08, 4);
    for (let k = 0; k < 5; k++) m.in([0, 0.05, 0], [0, k / 5 * TAU, 0], 1, m => { m.add(deform(box(1.1, 0.03, 0.44, 0.012), (x, y, z) => [x, y, z * (0.6 + 0.5 * (x + 0.55))]), '#23272d', { at: [0.76, 0, 0], rot: [0.42, 0, 0], mat: 1 }); });
  });
  const chev = (R, w) => make(m => { for (let k = 0; k < 8; k++) m.in([0, 0, 0], [0, k / 8 * TAU, 0], 1, m => m.add(extrude([[0, -w], [w * 0.5, -w], [w * 1.25, 0], [w * 0.5, w], [0, w], [w * 0.75, 0]], 0.03, 0), '#ffb45e', { at: [-R, 0.02, 0], rot: [-H, 0, 0], em: 3.2 })); });
  const wisp = make(m => m.add(ring(1.0, 0.04, 24, 4), [0.22, 0.14, 0.06], { em: 14 }));
  return { parts: [P(base, [0, 0, 0], 'ventBase'), P(pit, [0, 0.01, 0], 'ventGlow'), P(fan, [0, 0.07, 0], 'ventFan'), P(chev(2.55, 0.26), [0, 0, 0], 'ventChev', { i: 0 }), P(chev(2.05, 0.2), [0, 0, 0], 'ventChev', { i: 1 }),
    P(wisp, [0, 0.2, 0], 'ventWisp', { i: 0 }), P(wisp, [0, 0.2, 0], 'ventWisp', { i: 1 }), P(wisp, [0, 0.2, 0], 'ventPuff')], light: LT(0.6, '#ffb060', 1.5, 5.5), height: 0.3, r: 1.6 };
};

// ================= 6 FIRST SNOW: snowball + snowpal =================
const lump = (r, seg, rows, seed, amt = 0.16) => deform(ball(r, seg, rows), (x, y, z) => { const q = 1.5 / r, n = noise(x * q + seed, y * q, z * q + 3) * 0.75 + noise(x * q * 2.2, y * q * 2.2 + seed, z * q * 2.2) * 0.25, k = 1 + amt * (n - 0.5) * 2; return [x * k, y * k, z * k]; });
const snowCol = (r, seed, em = 2.6, band = 0, be = 0.3) => (x, y, z) => { const q = 2.6 / r, n = noise(x * q + seed, y * q + 7, z * q), b = band ? max(smooth(0.13, 0.05, abs(x * 0.42 + y * 0.33 + z * 0.84)), smooth(0.1, 0.04, abs(x * 0.7 - y * 0.7 + z * 0.12 - 0.35))) : 0, c = mixc('#8fa6cc', SNOW, smooth(0.25, 0.6, n) * (1 - 0.8 * b)), sp = hsh(Math.round(x * 31) + Math.round(y * 57) * 13 + Math.round(z * 91) * 7 + seed) > 0.93; return sp ? [0.75, 0.9, 1.0, em] : [c[0], c[1], c[2], be]; };
T.snowball = () => {
  const b = make(m => {
    m.add(lump(1, 22, 14, 1, 0.1), snowCol(1, 1, 3, 1, 0.5), { crease: 86, split: 0.26 });
    for (let k = 0; k < 16; k++) { const a = hsh(k) * TAU, y = hsh(k + 40) * 1.8 - 0.9, q = Math.sqrt(1 - y * y) * 1.0; m.add(ball(0.05, 4, 2), k % 3 ? '#cfeaff' : '#fff2c0', { at: [cos(a) * q, y, sin(a) * q], em: 6 }); }
    m.add(ball(0.27, 8, 5), SNOW, { at: [-0.5, -0.4, 0.66], em: 0.5 }); m.add(ball(0.22, 8, 5), SNOW, { at: [0.55, 0.45, -0.6], em: 0.5 });
    m.add(tube([[-0.2, 0.55, -0.82], [-0.5, 0.75, -1.0], [-0.62, 0.98, -1.02]], 0.03, 4), '#6b4a2c'); m.add(ball(0.12, 6, 4), '#c2603a', { at: [0.92, 0.3, 0.3], s: [0.3, 1, 0.7] });
  });
  return { parts: [P(b, [0, 0, 0], 'snowball')], light: LT(0.4, '#bfe0ff', 0.9, 4), height: 2, r: 1 };
};
T.snowpal = () => {
  const base = make(m => { m.add(lump(1, 16, 10, 1, 0.1), snowCol(1, 1, 1.6), { at: [0, 0.97, 0], s: [1, 0.94, 1], crease: 84 }); m.add(ball(1.22, 16, 5, 0, 1), SNOW, { at: [0, 0, 0], s: [1, 0.24, 1], crease: 80, em: 0.3 }); });
  const mid = make(m => {
    m.add(lump(0.72, 14, 9, 4, 0.08), snowCol(0.72, 4, 1.6), { at: [0, 0.68, 0], crease: 84 });
    ['#ff6a8a', '#ffd866', '#62e0b8'].forEach((c, k) => { const y = 0.98 - k * 0.3, z = Math.sqrt(0.72 * 0.72 - (y - 0.68) * (y - 0.68)); dot(m, [0, y, z], c, 0.085, 5); });
    m.add(ring(0.47, 0.11, 14, 5), (x, y, z) => (floor((Math.atan2(z, x) / TAU + 1) * 8) % 2 ? hex('#ff5a6e') : hex('#fff0e0')), { at: [0, 1.28, 0], crisp: true, em: 0.5 });
    m.add(box(0.2, 0.62, 0.09, 0.04), '#ff5a6e', { at: [0.3, 0.98, 0.5], rot: [0.12, 0, -0.14], em: 0.5 }); m.add(box(0.2, 0.1, 0.1, 0.03), '#fff0e0', { at: [0.34, 0.7, 0.54], rot: [0.12, 0, -0.14], em: 0.5 });
  });
  const head = make(m => {
    m.add(lump(0.52, 12, 8, 9, 0.06), snowCol(0.52, 9, 1.4), { at: [0, 0.48, 0], crease: 84 });
    for (const x of [-0.19, 0.19]) { m.add(ball(0.07, 7, 5), '#15161a', { at: [x, 0.6, 0.45], mat: 1 }); dot(m, [x * 1.75, 0.42, 0.4], '#ff8fa8', 0.085, 2.6); }
    m.add(lathe([[0.1, 0], [0.07, 0.15], [0.005, 0.48]], 7), '#ff8a2e', { at: [0, 0.5, 0.48], rot: Z, em: 1.8 });
    for (let k = 0; k < 5; k++) { const a = (k - 2) * 0.3; m.add(ball(0.04, 5, 3), '#15161a', { at: [sin(a) * 0.3, 0.37 - cos(a) * 0.07 + 0.02, 0.44 + cos(a) * 0.05] }); }
  });
  const hat = make(m => {
    m.add(cyl(0.48, 0.07, 16, 0.025), '#2c3a66', { mat: 1 }); m.add(cyl(0.3, 0.52, 14, 0.04, 0.33), '#2c3a66', { at: [0, 0.05, 0], mat: 1 }); m.add(cyl(0.315, 0.13, 14, 0.02), '#ffd866', { at: [0, 0.09, 0], em: 3.2 });
    m.add(tube([[0.2, 0.18, 0.24], [0.34, 0.5, 0.3]], 0.02, 4), '#3f7a4a'); dot(m, [0.34, 0.52, 0.3], '#ff5a6e', 0.07, 4); dot(m, [0.27, 0.4, 0.33], '#ff5a6e', 0.055, 4);
  });
  const arm = s => make(m => {
    m.add(tube([[0, 0, 0], [s * 0.5, 0.16, 0.04], [s * 0.95, 0.26, 0]], 0.04, 5), '#6b4a2c'); m.add(tube([[s * 0.6, 0.18, 0.02], [s * 0.78, 0.42, 0.1]], 0.026, 4), '#6b4a2c');
    m.add(ball(0.15, 8, 6), '#ff5a6e', { at: [s * 1.02, 0.3, 0], s: [1, 1.15, 0.8], em: 1.6 }); m.add(ball(0.07, 6, 4), '#ff5a6e', { at: [s * 0.92, 0.42, 0.06], em: 1.6 }); m.add(ring(0.1, 0.045, 8, 4), '#fff0e0', { at: [s * 0.88, 0.25, 0], rot: [0, 0, H - s * 0.3], em: 0.8 });
  });
  return { parts: [P(base, [0, 0, 0], 'palBase'), P(mid, [0, 1.56, 0], 'palMid'), P(head, [0, 2.82, 0], 'palHead'), P(hat, [0, 3.74, 0], 'palHat'), P(arm(-1), [-0.6, 2.42, 0.05], 'palArm'), P(arm(1), [0.6, 2.42, 0.05], 'palWave')],
    light: LT(2.2, '#ffd9a0', 1.8, 6.5), height: 4.4, r: 1.05 };
};

// ================= 3 FAIRGROUND: runaway horse =================
const HB = 0.98, FH = [0.4, -0.14], HH = [-0.5, -0.1]; // body height, front and hind hip (body space)
T.horse = () => {
  const W = '#f1e8d8', GOLD = '#ffcf5e', MANE = ['#ff5a8a', '#ff7f6a', '#ffa64d', '#ffd24d', '#8fe8c0', '#6fd0ff'];
  const body = make(m => {
    m.add(blob((x, y, z) => { let d = sdEll(x, y, z, 0, 0, 0, 0.62, 0.3, 0.26); d = smin(d, sdEll(x, y, z, -0.42, 0.04, 0, 0.3, 0.29, 0.26), 0.14); d = smin(d, sdCap(x, y, z, [0.42, 0.08, 0], [0.74, 0.62, 0], 0.2, 0.125), 0.16); return smin(d, sdCap(x, y, z, [0.72, 0.7, 0], [1.04, 0.5, 0], 0.13, 0.085), 0.09); }, [-0.95, -0.42, -0.4], [1.22, 0.98, 0.4], 0.1), W, { mat: 1, crease: 70 });
    m.both(m => { m.add(lathe([[0.001, 0], [0.06, 0.02], [0.001, 0.2]], 5), W, { at: [0.68, 0.76, 0.07], rot: [0.2, 0, 0.1] }); m.add(ball(0.04, 7, 5), '#1b1414', { at: [0.84, 0.68, 0.105], mat: 1 }); m.add(tube(curve([[1.02, 0.56, 0.08], [0.7, 0.5, 0.17], [0.3, 0.34, 0.24]], 3), 0.024, 4), '#ff5a8a', { em: 1.5 }); dot(m, [0.52, 0.2, 0.21], GOLD, 0.05, 4); dot(m, [-0.46, 0.06, 0.29], '#8fe8c0', 0.05, 4); dot(m, [-0.62, -0.02, 0.24], '#ff5a8a', 0.05, 4); });
    for (let k = 0; k < 6; k++) m.add(ball(0.14, 6, 4), MANE[k], { at: [0.62 - k * 0.09 + (k === 0 ? 0.1 : 0), 0.88 - k * 0.125, 0], rot: [0, 0, 0.75], s: [1.7, 0.75, 0.6], em: 3.4 });
    m.add(deform(box(0.5, 0.13, 0.54, 0.05, 2), (x, y, z) => [x, y - z * z * 1.4 + x * x * 0.7, z]), '#ff6f9c', { at: [-0.04, 0.33, 0], mat: 1, em: 0.6 });
    m.add(deform(box(0.74, 0.05, 0.62, 0.02, 2), (x, y, z) => [x, y - z * z * 1.6, z]), (x, y, z) => (floor((x + 2) * 8) % 2 ? hex('#7fe6c4') : hex('#fff3d6')), { at: [-0.04, 0.275, 0], mat: 1, crisp: true, em: 0.5 });
    m.add(ball(0.07, 7, 5), GOLD, { at: [0.2, 0.42, 0], em: 3, mat: 1 });
  });
  const leg = hind => make(m => {
    m.add(tube(curve(hind ? [[0, 0.06, 0], [-0.03, -0.26, 0], [-0.13, -0.5, 0], [-0.06, -0.74, 0]] : [[0, 0.06, 0], [0.05, -0.28, 0], [0.0, -0.52, 0], [0.02, -0.74, 0]], 3), t => lerp(hind ? 0.125 : 0.11, 0.05, smooth(0, 0.8, t)), 5), W, { mat: 1 });
    m.add(cyl(0.085, 0.12, 6, 0.025, 0.065), GOLD, { at: [hind ? -0.06 : 0.02, -0.86, 0], em: 3.4, mat: 1 });
  });
  const tail = make(m => { m.add(tube(curve([[0.06, 0, 0], [-0.26, 0.16, 0], [-0.62, 0.1, 0], [-0.98, -0.12, 0]], 5), t => 0.03 + 0.11 * sin(PI * (0.12 + 0.86 * t)), 7), (x) => mixc('#ff5a8a', '#ffd24d', smooth(-0.1, -0.95, x)), { em: 3 }); });
  const fl = leg(false), hl = leg(true);
  return { parts: [P(body, [0, HB, 0], 'hBody'), P(tail, [HH[0] - 0.24, HB + 0.14, 0], 'hTail'),
    P(fl, [FH[0], HB + FH[1], 0.14], 'hLeg', { i: 0 }), P(fl, [FH[0], HB + FH[1], -0.14], 'hLeg', { i: 1 }), P(hl, [HH[0], HB + HH[1], 0.14], 'hLeg', { i: 2 }), P(hl, [HH[0], HB + HH[1], -0.14], 'hLeg', { i: 3 })],
    light: LT(1.3, '#ff9ec4', 1.3, 5.5), height: 2, r: 0.9 };
};

// ================= 4 HARBOUR: fog lamp =================
T.foglamp = () => {
  const float = make(m => {
    m.add(ring(0.52, 0.17, 16, 6, 0.8), (x, y, z) => (floor((Math.atan2(z, x) / TAU + 1) * 8) % 2 ? hex('#d9503c') : hex('#efe6d2')), { at: [0, 0.14, 0], crisp: true, mat: 1 });
    m.add(cyl(0.44, 0.12, 14, 0.03), '#80522f', { at: [0, 0.08, 0] }); m.add(tube([[0, 0.18, 0], [0, 0.56, 0]], 0.035, 5), '#c9a878'); m.add(ring(0.56, 0.028, 16, 4), '#c9a878', { at: [0, 0.27, 0] });
  });
  const lantern = make(m => {
    const prof = []; for (let k = 0; k <= 12; k++) { const a = lerp(-1.22, 1.22, k / 12); prof.push([0.44 * cos(a) * (k % 2 ? 1 : 0.94), 0.5 * sin(a)]); }
    m.add(lathe(prof, 14), (x, y) => mixc('#ff8a3c', '#ffd690', smooth(-0.5, 0.25, y)), { em: 2.6, crease: 20 });
    m.add(cyl(0.17, 0.07, 10, 0.02), '#5a2a22', { at: [0, 0.45, 0] }); m.add(cyl(0.17, 0.07, 10, 0.02), '#5a2a22', { at: [0, -0.53, 0] }); m.add(ring(0.1, 0.02, 8, 4), '#c9a878', { at: [0, 0.6, 0], rot: Z });
    m.add(ball(0.13, 8, 5), '#ffb04a', { at: [0, -0.56, 0], mat: 3, em: 3 }); m.add(ring(0.2, 0.03, 10, 4), '#ff9a3c', { at: [0, -0.5, 0], mat: 3, em: 1.6 });
    m.add(tube([[0, -0.6, 0], [0.03, -0.8, 0], [0, -1.0, 0]], 0.02, 4), '#d9503c'); m.add(lathe([[0.02, -1.0], [0.07, -1.06], [0.05, -1.26]], 6), '#d9503c', { em: 1 });
  });
  return { parts: [P(float, [0, 0, 0], 'fogFloat'), P(lantern, [0, 1.5, 0], 'fogLantern')], light: LT(1.4, '#ffc27a', 1.7, 7), height: 2.1, r: 0.7 };
};

export const TOYS = lazy(T);

// ================= ANIMATION =================
const eOut = x => { x = clamp(x); return 1 - (1 - x) * (1 - x) * (1 - x); };
const pop = x => { x = clamp(x); if (x === 0) return 0; const q = x - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; };
const flash = (k, a = 0.1, d = 4.5) => (k <= 0 ? 0 : k < a ? k / a : exp(-(k - a) * d));
const seg = (k, a, b) => clamp((k - a) / (b - a));
/** hop onto the stack: u 0..1 flight (from the ground at side dx), then a squash that rings out over v */
const hop = (o, u, v, dx, drop) => { if (u <= 0) { o.visible = false; return; } const f = eOut(u) * 0.35 + u * 0.65; o.x = dx * (1 - f); o.y = -drop * (1 - f) + 1.7 * 4 * u * (1 - u) * (u < 1 ? 1 : 0); o.s = lerp(0.35, 1, eOut(u)); o.roll = (1 - f) * -dx * 2.2; if (u >= 1) { o.sy = 1 - 0.26 * exp(-v * 9) * cos(v * 26); o.x = o.y = o.roll = 0; } };
const HP = { y: 0, p: 0, x: 0, th: 0, a: 0, rear: 0 };
const horsePose = (t, w, k) => {
  const a = smooth(0, 1, w), th = t * 8.8, rear = smooth(0, 0.22, k) * (1 - smooth(0.62, 1, k)), g = a * (1 - rear);
  let p = g * 0.11 * sin(th - 0.4) + rear * 0.72, y = g * (0.1 - 0.15 * cos(th)) + (1 - a) * 0; const c = cos(p), s = sin(p);
  HP.x = rear * (HH[0] - (HH[0] * c - HH[1] * s)); HP.y = y + rear * (HH[1] - (HH[0] * s + HH[1] * c)); HP.p = p; HP.th = th; HP.a = g; HP.rear = rear;
};

export function animateToy(anim, p, t, w, k, o) {
  o.x = o.y = o.z = o.yaw = o.pitch = o.roll = 0; o.s = o.sy = o.glow = 1; o.visible = true;
  const i = p.i || 0; w = clamp(w); k = clamp(k || 0);
  switch (anim) {
    // ---- projector
    case 'booth': { o.sy = 1 + 0.05 * flash(k, 0.06, 7) * sin(k * 40); o.glow = 0.85 + 0.15 * sin(t * 2.2) + 0.8 * flash(k); break; }
    case 'projHead': { const f = flash(k, 0.05, 6) + 0.8 * flash(k - 0.3, 0.05, 5); o.x = -0.16 * flash(k, 0.05, 9); o.yaw = 0.035 * sin(t * 0.9) * (1 - f); o.s = 1 + 0.1 * f; o.glow = 0.8 + 0.12 * sin(t * 9.1) * sin(t * 2.3) + 2.6 * f; break; }
    case 'reel': { o.pitch = -(t * (0.5 + 2.4 * w) * (i ? 1.25 : 1) + eOut(k) * TAU * (i ? 5 : 4)); o.x = -0.16 * flash(k, 0.05, 9); o.glow = 0.7 + 1.5 * flash(k); break; }
    case 'flashcar': { const on = k > 0 && k < 0.78 ? (sin(k / 0.78 * TAU * 4) > 0 ? 1 : 0) : 0, hold = smooth(0.78, 0.9, k); o.glow = 0.07 + on * 1.7 + hold * (0.85 + 0.1 * sin(t * 2)); const b = k > 0 && k < 0.78 ? abs(sin(k / 0.78 * TAU * 2)) : 0; o.y = 0.07 * b; o.sy = 1 + 0.05 * b; o.pitch = 0.025 * b; break; }
    // ---- vent
    case 'ventBase': { o.sy = 1 + 0.5 * flash(k, 0.05, 8) * cos(k * 30); break; }
    case 'ventGlow': { o.glow = 0.55 + 0.22 * sin(t * 2.6) + 2.6 * flash(k, 0.06, 5); o.s = 1; break; }
    case 'ventFan': { o.yaw = t * (0.8 + 6.2 * w) + eOut(k) * TAU * 1.4; o.glow = 1 + 2 * flash(k); break; }
    case 'ventChev': { const q = t * 1.5 - i * 0.28, f = q - floor(q); o.glow = 0.25 + 0.95 * smooth(0.35, 0, f) + 2.2 * flash(k - i * 0.05, 0.05, 6); o.s = 1 + 0.07 * flash(k, 0.08, 5); break; }
    case 'ventWisp': { const q = t * 0.6 + i * 0.5, f = q - floor(q); o.visible = w > 0.02 && f < 0.95; o.y = 1.7 * f; o.s = 0.45 + 0.75 * eOut(f); o.glow = sin(PI * f) * 0.42; break; }
    case 'ventPuff': { o.visible = k > 0 && k < 0.98; const e = eOut(k); o.y = 3.3 * e; o.s = 0.7 + 1.7 * e; o.sy = 1 + 2 * (1 - e); o.glow = 2.2 * (1 - k) * (1 - k); break; }
    // ---- snow
    case 'snowball': { o.s = 1 + 0.1 * sin(PI * k) * (1 - k); o.glow = 0.65 + 0.35 * sin(t * 4.3) + 1.5 * flash(k); break; }
    case 'palBase': { const u = seg(k, 0, 0.14); o.sy = 1 - 0.2 * sin(PI * u) + 0.05 * flash(seg(k, 0.36, 0.5), 0.2, 6) * -1 - 0.04 * flash(seg(k, 0.58, 0.7), 0.2, 6); o.glow = 0.3 + 0.7 * smooth(0.86, 0.94, k); break; }
    case 'palMid': { hop(o, seg(k, 0.12, 0.36), max(0, k - 0.36) * 4, -1.9, 1.5); o.glow = smooth(0.86, 0.94, k) * (1 + 1.6 * flash(seg(k, 0.88, 1), 0.15, 5)); break; }
    case 'palHead': { hop(o, seg(k, 0.34, 0.58), max(0, k - 0.58) * 4, 1.9, 2.8); o.glow = smooth(0.86, 0.94, k) * (1 + 1.2 * flash(seg(k, 0.88, 1), 0.15, 5)); if (k >= 1) o.roll = 0.06 * sin(t * 1.3); break; }
    case 'palHat': { const u = seg(k, 0.7, 0.86); o.visible = u > 0; const v = max(0, k - 0.86) * 5; o.y = 3.4 * (1 - u) * (1 - u); o.roll = -0.9 * (1 - u) + (u >= 1 ? 0.16 + 0.2 * exp(-v * 7) * cos(v * 22) : 0); o.sy = u >= 1 ? 1 - 0.2 * exp(-v * 9) * cos(v * 24) : 1; o.glow = u >= 1 ? 1 + 1.8 * flash(seg(k, 0.86, 1), 0.12, 5) : 0.1; break; }
    case 'palArm': { const u = seg(k, 0.56, 0.68); o.visible = u > 0; o.s = pop(u); o.pitch = 0.12 * sin(t * 1.7) * (k >= 1 ? 1 : 0); o.glow = smooth(0.86, 0.94, k); break; }
    case 'palWave': { const u = seg(k, 0.6, 0.72); o.visible = u > 0; o.s = pop(u); const c = t / 4.5, f = c - floor(c), wv = k < 1 ? seg(k, 0.9, 0.94) : smooth(0, 0.08, f) * (1 - smooth(0.36, 0.44, f)); o.pitch = wv * (0.55 + 0.42 * sin(t * 9)); o.glow = smooth(0.86, 0.94, k) * (1 + wv); break; }
    // ---- horse
    case 'hBody': { horsePose(t, w, k); o.x = HP.x; o.y = HP.y; o.pitch = HP.p; o.glow = 0.75 + 0.25 * sin(t * 6.1) + 2.2 * flash(k, 0.12, 4); break; }
    case 'hTail': { horsePose(t, w, k); const hx = p.offset[0], hy = p.offset[1] - HB, c = cos(HP.p), s = sin(HP.p); o.x = HP.x + hx * c - hy * s - hx; o.y = HP.y + hx * s + hy * c - hy; o.pitch = HP.p + HP.a * (0.12 + 0.28 * sin(HP.th - 1.4)) - (1 - w) * 0.5 - HP.rear * 0.5; o.roll = 0; o.glow = 0.75 + 0.25 * sin(t * 5.3 + 1) + 2.2 * flash(k, 0.12, 4); break; }
    case 'hLeg': {
      horsePose(t, w, k); const hind = i > 1, hx = p.offset[0], hy = p.offset[1] - HB, c = cos(HP.p), s = sin(HP.p), ph = HP.th - (i & 1 ? 0.55 : 0) - (hind ? 0 : 0.5);
      o.x = HP.x + hx * c - hy * s - hx; o.y = HP.y + hx * s + hy * c - hy;
      const sw = hind ? 0.12 - 0.78 * cos(ph) : -0.05 + 0.82 * cos(ph), tuck = max(0, hind ? sin(ph) : -sin(ph)); // tuck while the leg swings forward for the next stride
      o.pitch = (hind ? HP.p * (1 - HP.rear) : HP.p) + HP.a * sw + (hind ? 0 : HP.rear * (0.75 + 0.45 * sin(t * 13 + i * 2.4)));
      o.sy = 1 - HP.a * 0.3 * tuck - (hind ? 0 : HP.rear * 0.2); o.glow = 0.8 + 2 * flash(k, 0.12, 4); break;
    }
    // ---- fog lamp
    case 'fogFloat': { o.y = 0.03 + 0.03 * sin(t * 1.7); o.pitch = 0.05 * sin(t * 1.3); o.roll = 0.05 * sin(t * 1.05 + 1); break; }
    case 'fogLantern': { const f = flash(k, 0.08, 4), up = sin(PI * eOut(k)) * (k < 1 ? 1 : 0); o.y = 0.03 + 0.05 * sin(t * 1.7 - 0.6) + 1.1 * up; o.pitch = 0.09 * sin(t * 1.3 - 0.5); o.roll = 0.09 * sin(t * 1.05 + 0.5); o.yaw = t * 0.25 + eOut(k) * TAU; o.s = 1 + 0.18 * f; o.glow = 0.72 + 0.2 * sin(t * 2.1 + sin(t * 0.7) * 2) + 1.5 * f; break; }
  }
  return o;
}
