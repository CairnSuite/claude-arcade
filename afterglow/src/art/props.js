// AFTERGLOW props, hearts and critters. export PROPS + animatePart.
// Meshes build on first use, then stay cached (PROPS entries are lazy getters, enumerable).
//
// CONVENTIONS
// - Props with a front (booths, machines, screen, sign, ferris, buildings) face +z, towards the camera, at h = 0. Vehicles, cat, broom, horse face +x.
// - Place a part at: prop position + yaw(h) * (part.offset + out.xyz); yaw = h + out.yaw; pitch/roll/s/sy straight from out.
//   Rotation order: yaw * pitch * roll. pitch>0 lifts +x (turns x towards y, about z); roll>0 tips +y towards +z (about x).
// - animatePart(anim, part, t, wake, out) writes EVERY field of out. It never allocates. t = seconds, any continuous clock.
//   Final emissive = item.wake * out.glow, so set item.wake = wake and item.glow = out.glow (times your own multiplier).
// - Hearts expect wake to go 0 -> 1 over about 4 s; sleepers over about 1 s. Buildings and edges also carry emissive: feed them the lot's overall glow.
// EXTRAS: light.x (lamp arm reach), PROPS[type].posts (lanterns: collision posts), .r (natural collision radius), .beamY (lighthouse), catDef(coat, 'loaf'|'sit'), COATS, PROPS.cat / catSit / broom.
// Broom: wake 0 = dutiful, 1 = in love (cheeks glow, a flower pops up). Cat: wake 0 = asleep, 1 = awake (eyes glow).
import { Mesh, make, lazy, box, cyl, ball, ring, tube, curve, lathe, stack, extrude, rounded, arc, deform, skin, blob, smin, sdEll, sdCap, join, xform, trs, mixc, hex, lerp, clamp, smooth, noise, rusty, grad, rng, TAU, strokeText } from './meshkit.js';
const { PI, sin, cos, abs, max, min, hypot } = Math, H = PI / 2, X = [0, 0, -H], Z = [H, 0, 0];
const BULB = '#ffc069', CHROME = '#8f949b', DARK = '#191b20', GLASS = '#0f1920', WOOD = '#80522f', SNOW = '#b9c6d8';
const P = (mesh, offset = [0, 0, 0], anim, extra) => ({ mesh, offset, ...(anim ? { anim } : {}), ...extra });
const LT = (y, c, k, radius) => { const q = hex(c); return { y, r: q[0] * k, g: q[1] * k, b: q[2] * k, radius }; };
const dot = (m, at, c, r = 0.05, em = 4, mat = 0) => m.add(ball(r, 6, 4), c, { at, em, mat });
const pilot = (m, at, c = '#ff9440', r = 0.05) => m.add(ball(max(r, 0.06), 6, 4), c, { at, mat: 3, em: 1.7 }); // the one tired little light left on
const letters = (m, txt, h, r, c, { at = [0, 0, 0], rot, em = 4, gap, mat = 0, side = 5, z = 0 } = {}) => m.in(at, rot, 1, m => { for (const l of strokeText(txt, h, gap)) for (const s of l.strokes) m.add(tube(s.map(q => [q[0], q[1], z]), r, side), c, { em, mat, crease: 60 }); });

// ================= SLEEPERS =================
const T = {};
T.lamp = () => {
  const pole = make(m => {
    m.add(lathe([[0.36, 0], [0.36, 0.1], [0.24, 0.16], [0.2, 0.5], [0.17, 0.6], [0.12, 0.78]], 10), rusty('#86a79c', 0.5, 4), { split: 0.3 });
    m.add(tube(curve([[0, 0.7, 0], [0, 2.4, 0], [0, 3.7, 0], [0.2, 4.35, 0], [0.7, 4.62, 0], [1.15, 4.46, 0]], 5), t => lerp(0.13, 0.085, t), 8), '#86a79c', { mat: 1 });
    m.add(ring(0.14, 0.045, 10, 5), '#d8cda6', { at: [0, 1.5, 0] }); m.add(ring(0.14, 0.045, 10, 5), '#d8cda6', { at: [0, 3.3, 0] });
    m.add(tube(curve([[0.02, 3.35, 0], [0.42, 3.65, 0], [0.45, 4.1, 0], [0.62, 4.52, 0]], 4), 0.028, 5), '#86a79c');
    m.add(box(0.03, 0.3, 0.2, 0.02), '#c9b98f', { at: [0.1, 1.85, 0] }); pilot(m, [0.1, 0.42, 0.24]);
  });
  const head = make(m => {
    m.add(ball(0.09, 8, 5), '#d8cda6'); m.add(cyl(0.12, 0.16, 10, 0.03), '#86a79c', { at: [0, -0.2, 0], mat: 1 });
    m.add(lathe([[0.12, -0.12], [0.24, -0.18], [0.52, -0.46], [0.6, -0.62], [0.55, -0.62], [0.42, -0.44], [0.16, -0.22]], 16), '#9fbfb2', { mat: 1 });
    m.add(ball(0.3, 12, 8), '#ffcf86', { at: [0, -0.52, 0], em: 6, s: [1, 1.05, 1] }); m.add(ball(0.2, 8, 5), '#ff9a3c', { at: [0, -0.67, 0], mat: 3, em: 0.9 }); m.add(ring(0.56, 0.035, 16, 5), '#ffb761', { at: [0, -0.6, 0], em: 2.5 });
  });
  return { parts: [P(pole), P(head, [1.15, 4.46, 0], 'lampHead')], light: { ...LT(3.7, '#ffb867', 3.2, 10), x: 1.15 }, height: 4.8, r: 0.4 };
};
T.vending = () => {
  const body = make(m => {
    const R = rusty('#cc4333', 0.3, 2.4, 3);
    m.add(box(1.4, 2.25, 1.0, 0.1, 2), R, { at: [0, 1.22, 0], mat: 1, split: 0.5 }); for (const x of [-0.55, 0.55]) for (const z of [-0.35, 0.35]) m.add(cyl(0.07, 0.12, 6), DARK, { at: [x, 0, z] });
    m.add(box(0.92, 1.5, 0.08, 0.04), DARK, { at: [-0.16, 1.42, 0.49] }); m.add(box(0.84, 1.42, 0.05, 0.03), '#7f8f86', { at: [-0.16, 1.42, 0.52], em: 0.55 });
    const C = ['#ff5a3c', '#ffc53d', '#62c7a0', '#ff8fa8', '#5fa8e0', '#fff0c8'];
    for (let r = 0; r < 4; r++) { for (let k = 0; k < 5; k++) m.add(cyl(0.062, 0.2, 7, 0.02), C[(k + r * 2) % 6], { at: [-0.48 + k * 0.16, 0.85 + r * 0.34, 0.57], em: 1.9 }); m.add(box(0.84, 0.03, 0.12, 0.01), CHROME, { at: [-0.16, 0.835 + r * 0.34, 0.57] }); }
    m.add(box(0.24, 1.42, 0.04, 0.03), '#d9cdb0', { at: [0.47, 1.42, 0.5] }); for (let k = 0; k < 5; k++) m.add(box(0.13, 0.08, 0.05, 0.02), '#fff0c8', { at: [0.47, 1.0 + k * 0.13, 0.525], em: 3.2 }); m.add(box(0.1, 0.03, 0.05, 0.01), DARK, { at: [0.47, 1.8, 0.52] }); pilot(m, [0.47, 1.92, 0.53], '#ff6a4a', 0.035);
    m.add(box(0.8, 0.22, 0.05, 0.03), DARK, { at: [-0.16, 0.42, 0.5] });
    m.add(box(1.46, 0.36, 0.3, 0.08, 2), '#e3d3ac', { at: [0, 2.24, 0.42], mat: 1, em: 1.1 }); letters(m, 'COLD', 0.2, 0.024, '#b8301f', { at: [0, 2.14, 0.585], em: 0, side: 4 });
  });
  const can = make(m => { m.add(cyl(0.1, 0.3, 10, 0.025), '#ffc53d', { at: [0, -0.15, 0], em: 1.6, mat: 1 }); m.add(cyl(0.102, 0.08, 10, 0.01), '#ff5a3c', { at: [0, -0.04, 0], em: 1.6 }); });
  return { parts: [P(body, [0, 0, 0], 'jolly'), P(can, [-0.16, 0.45, 0.6], 'canPop')], light: LT(1.6, '#ffd9a6', 1.8, 6), height: 2.5, r: 0.95 };
};
T.phonebooth = () => {
  const booth = make(m => {
    const R = rusty('#bf3a33', 0.35, 2.2, 7);
    m.add(box(1.36, 0.16, 1.36, 0.04), '#4a4d52', { at: [0, 0.08, 0] });
    for (const x of [-0.56, 0.56]) for (const z of [-0.56, 0.56]) m.add(box(0.14, 2.5, 0.14, 0.03), R, { at: [x, 1.4, z], split: 0.6, mat: 1 });
    m.add(box(1.36, 0.34, 1.36, 0.06, 2), R, { at: [0, 2.7, 0], mat: 1 }); m.add(stack([{ y: 2.86, x0: -0.6, x1: 0.6, z: 0.6, r: 0.2 }], { top: 0.24, bot: 0.02, seg: 3 }), R, { mat: 1, crease: 60 });
    for (let a = 0; a < 4; a++) m.in([0, 0, 0], [0, a * H, 0], 1, m => {
      m.add(box(0.96, 0.24, 0.05, 0.02), '#ffe3b0', { at: [0, 2.7, 0.68], em: 3 }); letters(m, 'PHONE', 0.13, 0.016, '#5a1512', { at: [0, 2.635, 0.71], em: 0, side: 4 });
      if (a === 0) return; m.add(box(1.0, 0.5, 0.06, 0.02), R, { at: [0, 0.42, 0.56], mat: 1 }); for (const y of [0.7, 1.16, 1.62, 2.08, 2.5]) m.add(box(1.0, 0.05, 0.05, 0.015), '#7a2723', { at: [0, y, 0.56] }); for (const x of [-0.17, 0.17]) m.add(box(0.04, 1.84, 0.05, 0.01), '#7a2723', { at: [x, 1.6, 0.56] });
    });
    m.add(box(0.8, 1.7, 0.03, 0.01), '#ffc983', { at: [0, 1.6, -0.5], em: 1.1 }); m.add(cyl(0.3, 0.05, 12, 0.02), '#ffe9c4', { at: [0, 2.48, 0], em: 5 });
    m.add(box(0.42, 0.62, 0.18, 0.05), DARK, { at: [0, 1.5, -0.42], mat: 1 }); m.add(cyl(0.12, 0.05, 12, 0.01), '#d9cdb0', { at: [0.05, 1.45, -0.33], rot: Z }); pilot(m, [0.05, 1.72, -0.31], '#ff8a3a', 0.03);
    m.add(ball(0.07, 8, 5), '#c9a24a', { at: [0, 3.14, 0], mat: 1 });
  });
  const hand = make(m => { m.add(tube([[-0.02, -0.19, 0], [-0.07, 0, 0], [-0.02, 0.19, 0]], 0.04, 6), '#e6d9b8', { mat: 1 }); m.add(ball(0.075, 8, 5), '#e6d9b8', { at: [0.02, -0.2, 0], mat: 1 }); m.add(ball(0.075, 8, 5), '#e6d9b8', { at: [0.02, 0.2, 0], mat: 1 }); });
  return { parts: [P(booth, [0, 0, 0], 'ring'), P(hand, [-0.3, 1.52, -0.3], 'handset')], light: LT(1.9, '#ffc27a', 2, 6.5), height: 3.2, r: 0.95 };
};
T.ticketbooth = () => {
  const C = '#3f6f73', K = '#e0cfa6', R = '#b8452f';
  const body = make(m => {
    m.add(lathe([[1.05, 0], [1.05, 0.14], [0.94, 0.18], [0.92, 1.1]], 6), rusty(C, 0.35, 2, 2), { split: 0.5, mat: 1 }); m.add(lathe([[0.99, 1.08], [1.04, 1.16], [0.98, 1.22]], 6), K);
    for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * TAU; m.add(box(0.12, 1.15, 0.12, 0.03), K, { at: [cos(a) * 0.86, 1.72, sin(a) * 0.86], rot: [0, -a, 0] }); m.add(box(0.05, 0.6, 0.62, 0.02), k % 2 ? R : K, { at: [cos(k / 6 * TAU) * 0.8, 0.62, sin(k / 6 * TAU) * 0.8], rot: [0, -k / 6 * TAU, 0], mat: 1 }); }
    m.add(lathe([[0.6, 1.2], [0.6, 2.25]], 6), '#ffc479', { em: 1.7 }); // lit heart of the booth
    m.add(ball(0.2, 10, 6), '#d8a27c', { at: [0, 1.62, 0.62] }); m.add(cyl(0.21, 0.14, 10, 0.03), '#a3392b', { at: [0, 1.72, 0.62] }); m.add(box(0.2, 0.03, 0.14, 0.01), '#a3392b', { at: [0, 1.75, 0.82] }); // the teddy ticket seller
    m.add(lathe([[1.2, 2.24], [1.26, 2.34], [1.18, 2.42]], 6), K);
    const roof = []; for (let k = 0; k <= 5; k++) { const t = k / 5; roof.push([lerp(1.24, 0.06, t ** 0.75), 2.4 + t * t * 0.95 + t * 0.12]); } m.add(lathe([...roof], 12), (x, y, z) => hex(Math.floor((Math.atan2(z, x) / TAU + 1 + 1 / 24) * 12) % 2 ? R : K), { crease: 20, crisp: true });
    m.add(ball(0.1, 8, 6), BULB, { at: [0, 3.52, 0], em: 5 });
    m.in([0, 2.62, 0.98], [-0.25, 0, 0], 1, m => { m.add(box(1.3, 0.4, 0.09, 0.05, 2), '#7c2a20', { mat: 1 }); letters(m, 'TICKETS', 0.2, 0.026, '#ffd98f', { at: [0, -0.1, 0.055], em: 4.5, side: 4 }); });
  });
  const shut = make(m => { for (let k = 0; k < 5; k++) m.add(box(0.66, 0.17, 0.05, 0.02), '#7e8a86', { at: [0, k * 0.18 - 0.36, 0] }); });
  const bulbs = i => make(m => { for (let k = i; k < 24; k += 3) { const a = (k + 0.5) / 24 * TAU, q = cos(PI / 6) / cos(((a % (PI / 3)) + PI / 3) % (PI / 3) - PI / 6); dot(m, [cos(a) * 1.27 * q, 2.33, sin(a) * 1.27 * q], BULB, 0.055, 6); } });
  return { parts: [P(body), P(shut, [0, 1.72, 0.84], 'shutter'), ...[0, 1, 2].map(i => P(bulbs(i), [0, 0, 0], 'chase', { i, n: 3 }))], light: LT(2, '#ffc27a', 2.2, 7), height: 3.6, r: 1.15 };
};
T.lanterns = () => {
  const L = 3.4, sag = x => 3.15 - 0.75 * (1 - (x / L) ** 2), C = ['#ff6b3d', '#ffc34a', '#ff7f9a', '#ffe2a8', '#ff6b3d'];
  const frame = make(m => {
    for (const s of [-1, 1]) { m.add(cyl(0.3, 0.12, 8, 0.04), '#565a5e', { at: [s * L, 0, 0] }); m.add(tube([[s * L, 0.1, 0], [s * L, 3.3, 0]], t => lerp(0.1, 0.07, t), 7), WOOD); m.add(ball(0.13, 8, 5), '#b08a4a', { at: [s * L, 3.4, 0], mat: 1 }); m.add(ring(0.1, 0.03, 8, 4), '#b08a4a', { at: [s * L, 3.12, 0] }); }
    m.add(tube(Array.from({ length: 15 }, (_, k) => { const x = -L + k / 14 * 2 * L; return [x, sag(x), 0]; }), 0.022, 4), '#2a2420'); pilot(m, [L, 0.2, 0.26]);
    for (let k = 0; k < 6; k++) { const x = -2.8 + k * 1.12; dot(m, [x, sag(x) - 0.05, 0], BULB, 0.045, 5); }
  });
  const lan = c => make(m => {
    m.add(tube([[0, 0, 0], [0, -0.14, 0]], 0.015, 4), DARK); m.add(cyl(0.13, 0.06, 10, 0.015), '#3a2620', { at: [0, -0.2, 0] });
    const pr = []; for (let k = 0; k <= 8; k++) { const a = lerp(-1.15, 1.15, k / 8); pr.push([0.3 * cos(a) ** 0.8 + (k % 2 ? 0.02 : 0), -0.46 + 0.29 * sin(a)]); } m.add(lathe(pr, 12), (x, y) => { const q = hex(c); return [q[0] * 0.8, q[1] * 0.8, q[2] * 0.8, 1.6 + 1.8 * smooth(-0.3, -0.62, y)]; }, { crease: 50 });
    m.add(cyl(0.12, 0.05, 10, 0.015), '#3a2620', { at: [0, -0.77, 0] }); m.add(tube([[0, -0.77, 0], [0, -0.98, 0]], t => 0.03 - 0.018 * t, 5), '#c9a24a');
  });
  return { parts: [P(frame), ...C.map((c, i) => { const x = -2.24 + i * 1.12; return P(lan(c), [x, sag(x), 0], 'lantern', { i, n: 5 }); })], light: LT(2.2, '#ff9a55', 2.4, 8.5), height: 3.5, r: 0.4, posts: [[-L, 0], [L, 0]] };
};
const cartMesh = (c = '#8d97a1', em = 0) => make(m => {
  const W = (pts, r = 0.018, col = c) => m.add(tube(pts, r, 4, { dome: false }), col, { mat: 1 });
  const lo = (x, y) => 0.24 + (x + 0.5) * 0.04 + y * 0.1; // half width
  m.add(tube(curve([[-0.62, 0.98, -0.32], [-0.66, 0.99, 0], [-0.62, 0.98, 0.32]], 3), 0.035, 6), '#d9482e', { em: em ? em : 0, mat: 1 });
  for (const s of [-1, 1]) {
    W([[-0.62, 0.98, s * 0.32], [-0.5, 0.86, s * 0.32], [0.52, 0.76, s * 0.26]], 0.024); W([[-0.46, 0.44, s * 0.26], [0.46, 0.5, s * 0.2]], 0.022); W([[-0.5, 0.86, s * 0.32], [-0.46, 0.44, s * 0.26], [-0.42, 0.2, s * 0.27], [0.46, 0.2, s * 0.22]], 0.026);
    for (let k = 1; k < 6; k++) { const t = k / 6; W([[lerp(-0.5, 0.52, t), lerp(0.86, 0.76, t), s * lerp(0.32, 0.26, t)], [lerp(-0.46, 0.46, t), lerp(0.44, 0.5, t), s * lerp(0.26, 0.2, t)]], 0.011); }
    W([[-0.48, 0.66, s * 0.29], [0.49, 0.64, s * 0.23]], 0.011);
    for (const x of [-0.42, 0.44]) { m.add(cyl(0.075, 0.05, 9, 0.015), DARK, { at: [x, 0.085, s * (x < 0 ? 0.27 : 0.22) - 0.025], rot: Z }); W([[x, 0.2, s * 0.24], [x, 0.09, s * 0.25]], 0.022); }
  }
  for (let k = 0; k < 5; k++) { const z = -0.2 + k * 0.1; W([[-0.46, 0.44, z * 1.2], [0.46, 0.5, z * 0.95], [0.52, 0.76, z * 1.2]], 0.011); W([[-0.46, 0.44, z * 1.2], [-0.5, 0.86, z * 1.45]], 0.011); }
  W([[0.52, 0.76, -0.26], [0.52, 0.76, 0.26]], 0.024); W([[-0.5, 0.86, -0.32], [-0.5, 0.86, 0.32]], 0.018);
  if (em) { const C = ['#ffc34a', '#ff7f6a', '#8fe0b8', '#ffc34a', '#ff9ac0']; for (const s of [-1, 1]) for (let k = 0; k < 5; k++) dot(m, [lerp(-0.45, 0.5, k / 4), lerp(0.88, 0.79, k / 4) - (k % 2) * 0.07, s * lerp(0.34, 0.28, k / 4)], C[(k + (s > 0 ? 2 : 0)) % 5], 0.042, em); }
});
T.carts = () => { const a = cartMesh('#98a2ab', 5); return { parts: [0, 1, 2, 3].map(i => P(a, [-0.52 + i * 0.34, 0, 0], 'cartTrain', { i })), light: LT(1, '#ffb27a', 1.8, 6), height: 1.1, r: 1.15 }; };
T.kiosk = () => {
  const C = '#c2803a', K = '#ead9b0', R = '#a83e33';
  const body = make(m => {
    m.add(box(1.7, 0.86, 0.95, 0.08, 2), rusty(R, 0.3, 2.4, 5), { at: [0, 0.76, 0], mat: 1, split: 0.5 }); for (let k = 0; k < 5; k++) m.add(box(0.15, 0.6, 0.04, 0.02), K, { at: [-0.62 + k * 0.31, 0.76, 0.475], mat: 1 });
    m.add(box(1.84, 0.08, 1.1, 0.03), K, { at: [0, 1.22, 0], mat: 1 });
    for (const s of [-1, 1]) { m.add(ring(0.31, 0.045, 18, 5), '#6d5230', { at: [-0.5, 0.36, s * 0.52], rot: Z }); m.add(cyl(0.07, 0.06, 8), '#c9a24a', { at: [-0.5, 0.36, s * 0.52 - 0.03], rot: Z }); for (let k = 0; k < 4; k++) m.add(tube([[cos(k * PI / 4) * 0.3, sin(k * PI / 4) * 0.3, 0], [-cos(k * PI / 4) * 0.3, -sin(k * PI / 4) * 0.3, 0]], 0.018, 4), '#6d5230', { at: [-0.5, 0.36, s * 0.52] }); m.add(tube([[0.7, 0.4, s * 0.35], [0.72, 0, s * 0.35]], 0.04, 5), DARK); }
    m.add(tube([[-0.85, 1.0, -0.36], [-1.25, 1.06, -0.36], [-1.25, 1.06, 0.36], [-0.85, 1.0, 0.36]], 0.035, 5), '#c9a24a', { mat: 1 });
    // popcorn cabinet
    m.add(box(0.8, 0.07, 0.72, 0.02), '#c9a24a', { at: [-0.32, 1.95, 0], mat: 1 }); for (const x of [-0.69, 0.05]) for (const z of [-0.32, 0.32]) m.add(box(0.05, 0.7, 0.05, 0.01), '#c9a24a', { at: [x, 1.6, z] }); m.add(box(0.72, 0.66, 0.6, 0.02), '#ffce85', { at: [-0.32, 1.6, 0], em: 1.0 });
    const q = rng(3); for (let k = 0; k < 26; k++) { const x = -0.65 + q() * 0.66, y = 1.3 + q() * 0.24, s = q() > 0.5 ? 1 : -1; m.add(ball(0.065, 5, 3), '#fff0c4', { at: [x, y, s * 0.31], em: 1.5 }); }
    m.add(tube([[0.45, 1.24, 0], [0.45, 3.05, 0]], 0.04, 6), K); pilot(m, [0.7, 1.3, 0.4]);
    for (let k = 0; k < 3; k++) { m.add(lathe([[0.05, 0], [0.085, 0.2]], 8), k % 2 ? K : '#d8462f', { at: [0.18 + k * 0.2, 1.26, 0.38] }); m.add(ball(0.09, 6, 4), '#fff0c4', { at: [0.18 + k * 0.2, 1.48, 0.38], em: 1.5 }); }
  });
  const um = make(m => { const n = 16, g = (r, y, k) => { const a = k / n * TAU, d = k % 2 ? 0.07 : 0; return [cos(a) * r, y - (r > 1.2 ? d : 0), sin(a) * r]; }; const rg = [[0.02, 0], [0.5, -0.1], [1, -0.33], [1.3, -0.58], [1.26, -0.6], [0.95, -0.4], [0.02, -0.06]].map(([r, y]) => Array.from({ length: n }, (_, k) => g(r, y, k))); m.add(skin(rg), (x, y, z) => { const c = hex(Math.floor((Math.atan2(z, x) / TAU + 1) * 8) % 2 ? K : C); return [c[0], c[1], c[2], 0.12]; }, { crease: 30, crisp: true }); m.add(ball(0.07, 7, 5), '#c9a24a', { at: [0, 0.04, 0] }); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; dot(m, [cos(a) * 1.25, -0.63, sin(a) * 1.25], BULB, 0.05, 5); } });
  const pop = make(m => { const q = rng(8); for (let k = 0; k < 7; k++) m.add(ball(0.06, 5, 3), '#fff0c4', { at: [(q() - 0.5) * 0.5, q() * 0.5, (q() - 0.5) * 0.4], em: 2.2 }); });
  return { parts: [P(body), P(um, [0.45, 3.08, 0], 'umbrella'), P(pop, [-0.32, 2.0, 0], 'popcorn')], light: LT(1.9, '#ffc27a', 2, 6.5), height: 3.2, r: 1.15 };
};
const cupWheel = (m, x, r = 0.24) => { m.add(ring(r * 0.75, r * 0.28, 16, 6), '#1b1c1f', { at: [x, r, 0], rot: Z }); m.add(cyl(r * 0.5, 0.12, 12, 0.03), '#c8c4b8', { at: [x, r, -0.06], rot: Z, mat: 1 }); };
T.scooter = () => {
  const C = '#79c0b3', K = '#f0e4c6';
  const b = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.2);
    cupWheel(m, 0.62); cupWheel(m, -0.55);
    m.add(blob((x, y, z) => { z = abs(z); let d = sdEll(x, y, z, -0.52, 0.5, 0, 0.42, 0.27, 0.25); d = smin(d, sdEll(x, y, z, -0.55, 0.34, 0.12, 0.3, 0.2, 0.12), 0.1); return max(d, -(hypot(x + 0.55, y - 0.2) - 0.27)); }, [-1.1, 0, -0.45], [0.05, 0.95, 0.45], 0.065), C, { mat: 1, crease: 60 });
    m.add(box(0.62, 0.07, 0.36, 0.03, 2), C, { at: [0.08, 0.22, 0], mat: 1 }); m.add(box(0.5, 0.03, 0.26, 0.01), DARK, { at: [0.08, 0.265, 0] });
    m.add(deform(box(0.07, 0.74, 0.44, 0.03, 2), (x, y, z) => [x - z * z * 0.7 - y * 0.22, y, z * (1 - max(0, y) * 0.5)]), K, { at: [0.5, 0.58, 0], mat: 1 });
    m.add(ball(0.24, 12, 4, 0, 1), C, { at: [0.63, 0.24, 0], s: [1.1, 1, 0.5], mat: 1 }); m.add(tube([[0.62, 0.24, 0], [0.4, 1.05, 0]], 0.045, 6), CHROME, { mat: 1 });
    m.add(tube(curve([[0.28, 1.1, -0.36], [0.4, 1.12, -0.12], [0.4, 1.12, 0.12], [0.28, 1.1, 0.36]], 3), 0.03, 5), CHROME, { mat: 1 }); for (const s of [-1, 1]) { m.add(tube([[0.3, 1.1, s * 0.32], [0.22, 1.09, s * 0.44]], 0.042, 6), DARK); m.add(tube([[0.36, 1.12, s * 0.2], [0.4, 1.32, s * 0.28]], 0.012, 4), CHROME); m.add(cyl(0.07, 0.025, 10), CHROME, { at: [0.4, 1.36, s * 0.28], rot: X, mat: 1 }); }
    m.add(ball(0.15, 12, 7), C, { at: [0.43, 1.08, 0], s: [0.9, 1, 1], mat: 1 }); m.add(ball(0.115, 12, 4, 0, 1), '#ffe2a8', { at: [0.53, 1.08, 0], rot: X, s: [1, 0.6, 1], em: 6 });
    m.add(box(0.52, 0.1, 0.27, 0.045, 2), '#6b3c26', { at: [-0.42, 0.8, 0] }); m.add(box(0.05, 0.08, 0.14, 0.02), '#ff3a24', { at: [-0.95, 0.52, 0], em: 4.5 });
    m.add(box(0.34, 0.26, 0.34, 0.05, 2), '#b58a50', { at: [-0.88, 0.92, 0] }); m.add(box(0.35, 0.05, 0.35, 0.01), '#6b3c26', { at: [-0.88, 0.96, 0] }); pilot(m, [0.33, 1.2, 0], '#ff8a3a', 0.03);
    m.add(tube([[-0.1, 0.2, 0.14], [-0.16, 0.02, 0.3]], 0.022, 4), CHROME); m.add(tube([[-0.5, 0.18, -0.2], [-0.95, 0.24, -0.22]], 0.04, 6), CHROME, { mat: 1 });
  });
  return { parts: [P(b, [0, 0, 0], 'scooter')], light: LT(1.1, '#ffd08a', 1.8, 5.5), height: 1.7, r: 1.05 };
};
T.coveredcar = () => {
  const C = '#7b3f55', K = '#e6d9b8';
  const car = make(m => {
    m.add(stack([{ y: 0.24, x0: -1.45, x1: 1.45, z: 0.62, r: 0.25 }, { y: 0.45, x0: -1.55, x1: 1.55, z: 0.68, r: 0.3 }, { y: 0.66, x0: -1.52, x1: 1.5, z: 0.66, r: 0.3 }], { top: 0.1, bot: 0.05, seg: 3 }), C, { mat: 1, crease: 50 });
    m.add(stack([{ y: 0.72, x0: -0.85, x1: 0.62, z: 0.56, r: 0.2 }, { y: 1.1, x0: -0.62, x1: 0.24, z: 0.48, r: 0.2 }], { seg: 3 }), '#ffc987', { mat: 1, em: 1.1 }); m.add(stack([{ y: 1.08, x0: -0.68, x1: 0.3, z: 0.51, r: 0.2 }], { top: 0.1, bot: 0.03, seg: 3 }), K, { mat: 1, crease: 50 });
    m.both(m => { m.add(tube([[0.56, 0.74, 0.46], [0.22, 1.1, 0.42]], 0.035, 5), C, { mat: 1 }); m.add(tube([[-0.15, 0.74, 0.55], [-0.16, 1.1, 0.48]], 0.035, 5), C, { mat: 1 }); m.add(tube([[-0.78, 0.74, 0.46], [-0.6, 1.1, 0.42]], 0.05, 5), C, { mat: 1 });
      for (const x of [0.95, -0.95]) { m.add(cyl(0.31, 0.2, 16, 0.05), '#17181b', { at: [x, 0.31, 0.5], rot: Z }); m.add(cyl(0.19, 0.03, 12, 0.012), CHROME, { at: [x, 0.31, 0.7], rot: Z, mat: 1 }); m.add(tube(arc(x, 0.31, 0.37, 0, PI, 8).map(p => [p[0], p[1], 0.66]), 0.05, 5), C, { mat: 1 }); }
      m.add(ball(0.15, 12, 4, 0, 1), '#ffe2a8', { at: [1.5, 0.58, 0.4], rot: X, s: [1, 0.6, 1], em: 6 }); m.add(ring(0.15, 0.03, 12, 5), CHROME, { at: [1.5, 0.58, 0.4], rot: X, mat: 1 }); m.add(ball(0.09, 9, 3, 0, 1), '#ff3a24', { at: [-1.52, 0.55, 0.42], rot: [0, 0, H], em: 5 }); m.add(box(2, 0.035, 0.03, 0.01), CHROME, { at: [0, 0.56, 0.675], mat: 1 }); });
    m.add(tube(curve([[1.35, 0.34, 0.6], [1.62, 0.34, 0.4], [1.64, 0.34, -0.4], [1.35, 0.34, -0.6]], 3), 0.05, 5), CHROME, { mat: 1 }); for (let k = 0; k < 5; k++) m.add(box(0.03, 0.12, 0.05, 0.01), CHROME, { at: [1.55, 0.56, -0.2 + k * 0.1], mat: 1 });
  });
  const tarp = make(m => {
    let g = stack([{ y: 0.04, x0: -1.85, x1: 1.85, z: 0.98, r: 0.45 }, { y: 0.35, x0: -1.72, x1: 1.74, z: 0.86, r: 0.42 }, { y: 0.74, x0: -1.62, x1: 1.62, z: 0.78, r: 0.4 }, { y: 0.86, x0: -1.1, x1: 1.0, z: 0.7, r: 0.35 }, { y: 1.18, x0: -0.78, x1: 0.42, z: 0.58, r: 0.3 }, { y: 1.28, x0: -0.55, x1: 0.2, z: 0.42, r: 0.25 }], { seg: 7 });
    g = deform(g, (x, y, z) => { const a = Math.atan2(z * 1.8, x), f = smooth(0.9, 0, y), w = 1 + 0.06 * f * sin(a * 13); return [x * w, y < 0.1 ? 0.02 + 0.05 * (0.5 + 0.5 * sin(a * 13)) : y + 0.03 * sin(x * 3 + z * 4), z * w]; });
    m.add(g, (x, y, z) => mixc('#9db0b4', '#6f8389', noise(x * 3, y * 3, z * 3)), { crease: 60 }); const rope = (x, h, w) => m.add(tube(curve([[x, 0.05, w + 0.1], [x, 0.7, w - 0.08], [x, h, 0.3], [x, h, -0.3], [x, 0.7, -w + 0.08], [x, 0.05, -w - 0.1]], 4), 0.03, 4), '#c9a878'); rope(-1.15, 0.92, 0.9); rope(1.15, 0.9, 0.9);
    pilot(m, [1.83, 0.3, 0.4]); pilot(m, [1.83, 0.3, -0.4]);
  });
  return { parts: [P(car, [0, 0, 0], 'purr'), P(tarp, [0, 0, 0], 'tarp')], light: LT(1.2, '#ffc98a', 2, 6.5), height: 1.4, r: 1.35 };
};
T.horse = () => {
  const base = make(m => {
    m.add(lathe([[1.05, 0], [1.05, 0.2], [0.98, 0.26], [0.9, 0.26]], 20), '#7c3040', { mat: 1 }); m.add(cyl(0.92, 0.04, 20, 0.01), '#a3835c', { at: [0, 0.25, 0] }); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; dot(m, [cos(a) * 1.06, 0.13, sin(a) * 1.06], k % 2 ? BULB : '#ff8f7a', 0.055, 5.5); }
    const hx = (o, n = 40) => Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [cos(t * 30 + o) * 0.045, 0.3 + t * 2.75, sin(t * 30 + o) * 0.045]; }); m.add(tube([[0, 0.28, 0], [0, 3.05, 0]], 0.05, 6), '#c9a24a', { mat: 1 }); m.add(tube(hx(0), 0.028, 4), '#f0d58a', { mat: 1 }); m.add(ball(0.13, 10, 7), '#ffd27a', { at: [0, 3.12, 0], em: 3.5, mat: 1 }); pilot(m, [0.7, 0.3, 0.62]);
  });
  const horse = make(m => {
    const W = '#e9dfcc';
    m.add(blob((x, y, z) => {
      const az = abs(z); let d = sdEll(x, y, z, 0, 0, 0, 0.62, 0.3, 0.26); d = smin(d, sdEll(x, y, z, -0.42, 0.04, 0, 0.3, 0.29, 0.26), 0.14); d = smin(d, sdCap(x, y, z, [0.42, 0.08, 0], [0.74, 0.62, 0], 0.2, 0.125), 0.16); d = smin(d, sdCap(x, y, z, [0.72, 0.7, 0], [1.02, 0.5, 0], 0.13, 0.085), 0.09);
      d = smin(d, sdCap(x, y, az, [0.4, -0.12, 0.13], [0.66, -0.42, 0.14], 0.105, 0.07), 0.08); d = smin(d, sdCap(x, y, az, [0.66, -0.42, 0.14], [0.5, -0.68, 0.14], 0.066, 0.06), 0.04); d = smin(d, sdCap(x, y, az, [-0.45, -0.1, 0.13], [-0.62, -0.42, 0.14], 0.12, 0.07), 0.08); d = smin(d, sdCap(x, y, az, [-0.62, -0.42, 0.14], [-0.86, -0.62, 0.14], 0.066, 0.06), 0.04); return d;
    }, [-1.05, -0.85, -0.42], [1.25, 0.98, 0.42], 0.075), W, { mat: 1, crease: 70 });
    m.both(m => { m.add(lathe([[0.001, 0], [0.06, 0.02], [0.001, 0.2]], 5), W, { at: [0.68, 0.76, 0.07], rot: [0.2, 0, 0.1] }); m.add(ball(0.035, 7, 5), '#1b1414', { at: [0.84, 0.68, 0.105] }); m.add(ball(0.085, 7, 4), '#c9a24a', { at: [0.48, -0.72, 0.14], s: [1, 0.7, 1] }); m.add(ball(0.085, 7, 4), '#c9a24a', { at: [-0.9, -0.66, 0.14], s: [1, 0.7, 1] }); m.add(tube(curve([[1.0, 0.56, 0.08], [0.7, 0.5, 0.17], [0.3, 0.34, 0.24]], 3), 0.022, 4), '#b8452f'); dot(m, [0.12, -0.02, 0.275], '#ff8f7a', 0.05, 4); dot(m, [0.55, 0.2, 0.2], BULB, 0.045, 4); dot(m, [-0.35, 0.1, 0.29], BULB, 0.045, 4); });
    for (let k = 0; k < 6; k++) m.add(ball(0.12, 7, 5), k % 2 ? '#c2603a' : '#d8854a', { at: [0.6 - k * 0.075 + (k === 0 ? 0.06 : 0), 0.84 - k * 0.13, 0], rot: [0, 0, 0.6], s: [1.25, 0.8, 0.55] }); m.add(tube(curve([[-0.68, 0.14, 0], [-0.95, 0.22, 0], [-1.08, -0.05, 0], [-1.02, -0.4, 0]], 4), t => 0.1 * sin(PI * (0.18 + 0.8 * t)), 7), '#c2603a');
    m.add(deform(box(0.56, 0.12, 0.56, 0.05, 2), (x, y, z) => [x, y - z * z * 1.4 + x * x * 0.5, z]), '#a83e4e', { at: [-0.02, 0.32, 0], mat: 1 }); m.add(deform(box(0.72, 0.05, 0.6, 0.02, 2), (x, y, z) => [x, y - z * z * 1.6, z]), '#e0b352', { at: [-0.02, 0.27, 0], mat: 1 });
  });
  return { parts: [P(base), P(horse, [0, 1.35, 0], 'gallop')], light: LT(2.9, '#ffcfa0', 1.7, 7), height: 3.3, r: 1.05 };
};
T.buoy = () => {
  const b = make(m => {
    m.add(lathe([[0.3, -0.05], [0.72, 0.08], [0.86, 0.32], [0.8, 0.52], [0.45, 0.62], [0.001, 0.64]], 16), rusty('#d8502f', 0.55, 3, 4), { split: 0.3 }); m.add(ring(0.84, 0.06, 18, 5), '#d9cdb0', { at: [0, 0.36, 0] });
    for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU; m.add(tube([[cos(a) * 0.5, 0.58, sin(a) * 0.5], [cos(a) * 0.2, 1.95, sin(a) * 0.2]], 0.04, 5), '#d8502f', { mat: 1 }); } for (const [y, r] of [[1.05, 0.4], [1.5, 0.3]]) m.add(ring(r, 0.03, 12, 4), '#d8502f', { at: [0, y, 0] });
    m.add(cyl(0.3, 0.07, 12, 0.02), '#d9cdb0', { at: [0, 1.93, 0] }); m.add(cyl(0.15, 0.3, 10, 0.03), '#ffb04a', { at: [0, 2.0, 0], em: 6 }); m.add(ball(0.19, 10, 4, 0, 1), '#d8502f', { at: [0, 2.3, 0], mat: 1 });
    m.add(lathe([[0.17, 0], [0.13, 0.08], [0.09, 0.2], [0.001, 0.24]], 10), '#b8893c', { at: [0, 1.22, 0], mat: 1 }); pilot(m, [0.6, 0.6, 0.35]); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; dot(m, [cos(a) * 0.86, 0.36, sin(a) * 0.86], BULB, 0.05, 3.5); }
  });
  return { parts: [P(b, [0, 0.05, 0], 'rock')], light: LT(2.1, '#ff9a45', 2.2, 7.5), height: 2.5, r: 0.9 };
};
T.telescope = () => {
  const st = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.35); m.add(cyl(0.42, 0.12, 12, 0.04), '#565d63'); m.add(lathe([[0.2, 0.1], [0.14, 0.3], [0.11, 1.1], [0.16, 1.24]], 10), rusty('#6fa9ad', 0.35, 4), { mat: 1 }); m.add(box(0.34, 0.16, 0.4, 0.04), '#6fa9ad', { at: [0, 0.75, 0.05], mat: 1 }); m.add(box(0.06, 0.02, 0.02, 0.005), DARK, { at: [0, 0.78, 0.26] }); pilot(m, [0.1, 0.74, 0.26]); m.add(cyl(0.7, 0.08, 14, 0.03), '#4b4f54', { at: [0, -0.02, 0] }); });
  const head = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.35);
    m.add(box(0.16, 0.2, 0.3, 0.05), '#c9a24a', { mat: 1, at: [0, -0.02, 0] });
    for (const z of [-0.17, 0.17]) { m.add(lathe([[0.001, -0.5], [0.1, -0.5], [0.12, -0.36], [0.12, -0.05], [0.17, 0.02], [0.19, 0.5], [0.22, 0.56], [0.22, 0.66], [0.17, 0.66]], 12), '#6fa9ad', { at: [0, 0.16, z], rot: X, mat: 1 }); m.add(ball(0.17, 12, 4, 0, 1), '#ffe0a0', { at: [0.62, 0.16, z], rot: X, s: [1, 0.4, 1], em: 2.6 }); m.add(ring(0.2, 0.03, 12, 4), '#c9a24a', { at: [0.6, 0.16, z], rot: X, mat: 1 }); m.add(cyl(0.08, 0.1, 8), DARK, { at: [-0.58, 0.16, z], rot: X }); }
    m.add(box(0.5, 0.1, 0.2, 0.03), '#6fa9ad', { at: [0.1, 0.3, 0], mat: 1 });
  });
  return { parts: [P(st), P(head, [0, 1.78, 0], 'gaze')], light: LT(2.3, '#ffd9a0', 1.7, 6), height: 2.5, r: 0.7 };
};
T.snowman = () => {
  const body = make(m => {
    const sn = (x, y) => { const c = hex(SNOW); return [c[0], c[1], c[2]]; };
    m.add(blob((x, y, z) => smin(smin(sdEll(x, y, z, 0, 0.55, 0, 0.8, 0.68, 0.8), sdEll(x, y, z, 0, 1.4, 0, 0.56, 0.52, 0.56), 0.14), sdEll(x, y, z, 0, 0, 0, 1.0, 0.2, 1.0), 0.3), [-1.2, -0.4, -1.2], [1.2, 2.1, 1.2], 0.125), sn, { crease: 70 });
    for (const y of [1.2, 1.45]) m.add(ball(0.065, 7, 5), '#26262c', { at: [0, y, 0.55] }); m.add(ball(0.14, 10, 6), '#ffb45e', { at: [0, 0.75, 0.74], em: 4.5 }); m.add(ring(0.16, 0.03, 12, 4), '#8a5a2c', { at: [0, 0.75, 0.76], rot: Z }); // a lantern heart
    m.add(ring(0.42, 0.11, 16, 6), '#b8402f', { at: [0, 1.82, 0], s: [1, 0.9, 1] }); m.add(box(0.2, 0.55, 0.09, 0.04), '#b8402f', { at: [0.22, 1.5, 0.52], rot: [-0.12, 0, 0.15] }); m.add(box(0.21, 0.08, 0.1, 0.02), '#e6d2a0', { at: [0.26, 1.34, 0.55], rot: [-0.12, 0, 0.15] });
  });
  const head = make(m => {
    m.add(ball(0.42, 16, 11), SNOW, { at: [0, 0.32, 0], crease: 70 }); for (const s of [-1, 1]) { m.add(ball(0.06, 8, 5), '#ffd08a', { at: [s * 0.15, 0.4, 0.38], em: 5 }); m.add(ball(0.066, 8, 5), '#26262c', { at: [s * 0.15, 0.4, 0.365] }); dot(m, [s * 0.25, 0.26, 0.31], '#ff9a86', 0.06, 1.2); }
    m.add(lathe([[0.075, 0], [0.06, 0.12], [0.001, 0.42]], 8), '#d9702a', { at: [0, 0.3, 0.38], rot: Z }); for (let k = 0; k < 5; k++) { const a = -0.5 + k * 0.25; m.add(ball(0.028, 5, 4), '#26262c', { at: [sin(a) * 0.24, 0.14 + abs(a) * 0.09, 0.375 - abs(a) * 0.05] }); }
  });
  const hat = make(m => { m.add(cyl(0.44, 0.05, 16, 0.02), '#2b2f3a'); m.add(cyl(0.29, 0.42, 14, 0.04, 0.31), '#2b2f3a', { at: [0, 0.03, 0] }); m.add(cyl(0.305, 0.1, 14, 0.01), '#b8402f', { at: [0, 0.06, 0] }); m.add(cyl(0.3, 0.05, 12, 0.024), SNOW, { at: [0.02, 0.43, 0] }); m.add(ball(0.06, 6, 4), '#d63a2c', { at: [0.2, 0.12, 0.24] }); m.add(ball(0.09, 5, 3), '#4f8a4a', { at: [0.1, 0.12, 0.28], s: [1.2, 0.5, 0.4] }); });
  const arm = make(m => { m.add(tube(curve([[0, 0, 0], [0.3, 0.12, 0.02], [0.72, 0.4, 0]], 3), t => lerp(0.045, 0.028, t), 5), '#5a3c26'); m.add(tube([[0.55, 0.28, 0], [0.62, 0.52, 0.04]], 0.022, 4), '#5a3c26'); m.add(tube([[0.62, 0.33, 0], [0.86, 0.34, -0.04]], 0.022, 4), '#5a3c26'); });
  return { parts: [P(body), P(head, [0, 1.8, 0], 'snowHead'), P(hat, [0, 2.5, 0], 'hat'), P(arm, [0.48, 1.45, 0.05], 'armR'), P(arm, [-0.48, 1.45, 0.05], 'armL')], light: LT(1.2, '#ffb46a', 2, 6.5), height: 3, r: 0.95 };
};
T.mailbox = () => {
  const C = '#4f8fc4';
  const post = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.25); m.add(cyl(0.5, 0.1, 10, 0.04), '#5b5f63'); m.add(box(0.2, 0.9, 0.2, 0.04), WOOD, { at: [0, 0.5, 0] }); m.add(box(0.5, 0.09, 0.62, 0.03), WOOD, { at: [0, 0.95, 0] }); m.add(tube([[0, 0.55, 0.05], [0, 0.88, 0.28]], 0.05, 5), WOOD); pilot(m, [0.2, 0.98, 0.3]); });
  const prof = [[-0.36, 0], [0.36, 0], [0.36, 0.36], ...arc(0, 0.36, 0.36, 0.2, PI - 0.2, 7), [-0.36, 0.36]];
  const bx = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.25); m.add(extrude(prof, 1.05, 0.05), rusty(C, 0.4, 3, 1), { mat: 1, at: [0, 0, -0.03], split: 0.45 }); m.add(extrude(prof.map(p => [p[0] * 0.86, 0.05 + p[1] * 0.86]), 0.04, 0.01), '#ffc27a', { at: [0, 0, 0.5], em: 3 }); for (const s of [-1, 1]) m.add(ball(0.07, 8, 5), '#fff1cf', { at: [s * 0.15, 0.42, 0.53], em: 2.5 }); letters(m, 'MAIL', 0.22, 0.017, '#e8dcc0', { at: [0.37, 0.24, 0], rot: [0, H, 0], em: 0.8, side: 4 }); });
  const door = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.25); m.add(extrude(prof, 0.07, 0.03), C, { mat: 1 }); m.add(box(0.2, 0.05, 0.08, 0.02), CHROME, { at: [0, 0.58, 0.05], mat: 1 }); m.add(tube(arc(0, 0.36, 0.15, PI + 0.5, TAU - 0.5, 6).map(p => [p[0], p[1], 0.045]), 0.02, 4), '#e8dcc0'); for (const s of [-1, 1]) m.add(tube(arc(s * 0.15, 0.42, 0.055, PI, TAU, 4).map(p => [p[0], p[1], 0.045]), 0.016, 4), '#e8dcc0'); });
  const flag = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.25); m.add(tube([[0, 0, 0], [0, 0.55, 0]], 0.025, 5), CHROME); m.add(box(0.04, 0.2, 0.26, 0.015), '#d63a2c', { at: [0, 0.46, 0.13], em: 1.5 }); });
  const letter = make(m => { m.push([0, 0, 0], [0, 0, 0], 1.25); m.add(box(0.34, 0.03, 0.24, 0.01), '#fff3d6', { em: 2.2 }); m.add(extrude([[-0.16, 0.115], [0.16, 0.115], [0, -0.01]], 0.012, 0.003), '#ffd9a0', { at: [0, 0.018, 0], rot: [-H, 0, 0], em: 2 }); m.add(ball(0.035, 7, 4), '#ff4a3a', { at: [0, 0.03, 0.0], em: 4 }); });
  return { parts: [P(post), P(bx, [0, 1.25, 0], 'jolly'), P(door, [0, 1.25, 0.66], 'maildoor'), P(flag, [0.5, 1.5, -0.25], 'flag'), P(letter, [0, 1.68, 0.88], 'letter')], light: LT(1.6, '#ffc98a', 1.8, 6), height: 2.5, r: 0.65 };
};

// ================= LOOSE TOYS =================
T.cone = () => ({ parts: [P(make(m => { m.add(box(0.62, 0.08, 0.62, 0.03), '#c2481f', { at: [0, 0.04, 0] }); m.add(lathe([[0.22, 0.07], [0.165, 0.33], [0.135, 0.46], [0.115, 0.55], [0.09, 0.66], [0.06, 0.8], [0.035, 0.83]], 12), (x, y) => hex((y > 0.34 && y < 0.45) || (y > 0.56 && y < 0.65) ? '#e8e2d2' : '#e0581f'), { crease: 32, crisp: true }); m.add(ring(0.145, 0.012, 12, 4), '#fff4d8', { at: [0, 0.4, 0], em: 1.5 }); }))], light: null, height: 0.85, r: 0.32 });
T.crate = () => ({ parts: [P(make(m => { m.add(box(0.74, 0.7, 0.74, 0.03), '#4a3220', { at: [0, 0.38, 0] }); for (let a = 0; a < 4; a++) m.in([0, 0, 0], [0, a * H, 0], 1, m => { for (const y of [0.12, 0.38, 0.64]) m.add(box(0.8, 0.2, 0.05, 0.02), y === 0.38 ? '#a06a3a' : '#8c5a30', { at: [0, y, 0.385] }); for (const s of [-1, 1]) m.add(box(0.1, 0.78, 0.05, 0.02), '#6f4524', { at: [s * 0.33, 0.39, 0.42] }); }); const q = rng(5); for (let k = 0; k < 9; k++) m.add(ball(0.13, 7, 5), k % 4 === 0 ? '#c23a2a' : '#d9822e', { at: [-0.22 + (k % 3) * 0.22, 0.74 + q() * 0.06, -0.22 + ((k / 3) | 0) * 0.22], mat: 1 }); }))], light: null, height: 0.85, r: 0.48 });
T.ball = () => ({ parts: [P(make(m => { m.add(ball(0.42, 18, 10), (x, y, z) => { const k = Math.floor((Math.atan2(z, x) / TAU + 1.02778) * 6) % 6; return hex(abs(y) > 0.385 ? '#f0e6cc' : ['#d8432e', '#f0e6cc', '#e8ab35', '#f0e6cc', '#3f8f93', '#f0e6cc'][k]); }, { mat: 1, crease: 70, crisp: true }); }), [0, 0.42, 0])], light: null, height: 0.84, r: 0.42 });
T.cart = () => ({ parts: [P(cartMesh('#9aa4ad'))], light: null, height: 1.05, r: 0.5 });
T.trashcan = () => ({ parts: [P(make(m => { const pr = []; for (let k = 0; k <= 8; k++) pr.push([0.32 + k * 0.009 + (k % 2 ? 0.015 : 0), 0.02 + k * 0.095]); m.add(lathe(pr, 16), rusty('#6f7a80', 0.45, 4, 2), { crease: 40, mat: 1 }); m.add(ring(0.4, 0.03, 16, 4), '#8f9aa0', { at: [0, 0.8, 0] }); m.add(ball(0.43, 14, 3, 0, 0.7), '#7b868c', { at: [0.03, 0.8, 0], rot: [0.05, 0, 0.09], s: [1, 0.42, 1], mat: 1 }); m.add(tube(arc(0, 0, 0.09, 0, PI, 5).map(p => [p[0], 0.93 + p[1], 0]), 0.022, 4), '#3b4044'); m.both(m => m.add(tube([[-0.1, 0.55, 0.39], [-0.08, 0.5, 0.46], [0.08, 0.5, 0.46], [0.1, 0.55, 0.39]], 0.02, 4), '#3b4044')); }))], light: null, height: 1.05, r: 0.42 });

// ================= HEARTS =================
const SIGNY = 5.9;
T.sign = () => {
  const COL = ['#ff4a30', '#ffc247', '#4fd6b0', '#ff7f9c'], PL = ['#7c3227', '#8a6a35', '#2f6660', '#7c4353'];
  const base = make(m => {
    m.add(lathe([[1.5, 0], [1.5, 0.35], [1.36, 0.5], [1.2, 0.5], [1.1, 0.42]], 16), '#5d605f', { crease: 30 }); m.add(cyl(1.15, 0.43, 14, 0.02), '#2c2018'); const q = rng(2); for (let k = 0; k < 14; k++) { const a = q() * TAU, r = 0.45 + q() * 0.55; m.add(ball(0.2, 5, 3), q() > 0.5 ? '#36543a' : '#4c6d44', { at: [cos(a) * r, 0.52, sin(a) * r], rot: [0, a, 0.7], s: [1.5, 0.3, 0.6] }); }
    m.add(tube([[0, 0.4, 0], [0, 4.6, 0]], t => lerp(0.24, 0.17, t), 10), rusty('#7d8a86', 0.6, 1.6, 3), { mat: 1, split: 0.5 }); for (const y of [1.2, 2.6, 4]) m.add(ring(0.24, 0.05, 12, 5), '#9c8f6c', { at: [0, y, 0] }); m.add(lathe([[0.18, 3.62], [0.42, 3.74], [0.42, 3.92], [0.2, 3.98]], 12), '#4b4f52', { mat: 1 }); pilot(m, [0, 1.45, 0.26], '#ff6a3a', 0.06);
  });
  const cab = make(m => {
    m.add(tube([[0, 4.7 - SIGNY, 0], [0, 2.7, 0]], 0.15, 8), '#6d7672', { mat: 1 });
    m.add(extrude(rounded([[-3.05, -0.95], [3.05, -0.95], [3.3, 0.95], [-3.3, 0.95]], 0.45, 5), 0.44, 0.08, 2), rusty('#31585b', 0.35, 1.3, 6), { mat: 1, split: 0.8 });
    const rim = rounded([[-3.05, -0.95], [3.05, -0.95], [3.3, 0.95], [-3.3, 0.95]], 0.45, 5); m.both(m => m.add(tube(rim.map(p => [p[0] * 0.985, p[1] * 0.96, 0.235]), 0.055, 5, { closed: true }), '#b59a62', { mat: 1 }));
    for (const s of [1, -1]) m.in([0, 0, 0], [0, s > 0 ? 0 : PI, 0], 1, m => { for (let i = 0; i < 4; i++) m.add(cyl(0.72, 0.09, 20, 0.03), rusty(PL[i], 0.3, 2, i), { at: [-2.28 + i * 1.52, 0, 0.2], rot: Z, mat: 1 }); });
    m.add(box(3.5, 0.68, 0.46, 0.09, 2), '#5a3340', { at: [0, -1.42, 0], mat: 1 });
    for (const x of [-1.2, 1.2]) m.add(box(0.08, 0.4, 0.08, 0.02), '#6d7672', { at: [x, -1.05, 0] });
    // the swooping arrow
    const o = curve([[-2.9, 1.0], [-2.5, 1.75], [-1.2, 2.3], [0.8, 2.35], [2.6, 1.95], [3.75, 0.95], [4.1, -0.5]], 5), i2 = curve([[-2.2, 1.0], [-1.9, 1.35], [-1, 1.7], [0.7, 1.75], [2.2, 1.4], [3.15, 0.6], [3.45, -0.5]], 5).reverse(); m.add(extrude([...o, [4.1, -0.5], [4.55, -0.5], [3.75, -1.75], [2.98, -0.5], ...i2], 0.3, 0.05), rusty('#a8462c', 0.4, 1.5, 9), { mat: 1 });
  });
  const mid = curve([[-2.55, 1.0], [-2.2, 1.55], [-1.1, 2.0], [0.75, 2.05], [2.4, 1.68], [3.45, 0.78], [3.76, -0.45], [3.76, -1.05]], 8), bulbs = i => make(m => { for (let k = i, n = 27; k < n; k += 3) { const q = mid[Math.round(k / (n - 1) * (mid.length - 1))]; m.both(m => m.add(ball(0.095, 7, 5), BULB, { at: [q[0], q[1], 0.18], em: 6 })); } });
  const L = strokeText('OPEN', 0.86, 0.2).map((l, i) => make(m => { let a = 9, b = -9; for (const s of l.strokes) for (const q of s) { a = min(a, q[0]); b = max(b, q[0]); } const c = (a + b) / 2; for (const s of [0, PI]) m.in([0, 0, 0], [0, s, 0], 1, m => { const x = -2.28 + i * 1.52; for (const st of l.strokes) m.add(tube(st.map(q => [q[0] - c + x, q[1] - 0.43, 0.33]), 0.07, 7), mixc(COL[i], '#ffffff', 0.1), { em: 6, crease: 60 }); m.add(ring(0.66, 0.032, 22, 5), COL[i], { at: [x, 0, 0.27], rot: Z, em: 3.6 }); }); }));
  const script = make(m => { for (const s of [0, PI]) m.in([0, 0, 0], [0, s, 0], 1, m => letters(m, 'ALL NIGHT', 0.36, 0.034, '#ff9db0', { at: [0, -1.6, 0.26], em: 5, gap: 0.26 })); });
  const star = make(m => { m.add(ball(0.32, 12, 8), '#d9b45c', { mat: 1, em: 0.6 }); const q = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.55], [-0.6, 0.6, 0.55], [0.6, 0.6, -0.55], [-0.6, 0.6, -0.55], [0.6, -0.6, 0.55], [-0.6, -0.6, 0.55], [0.6, -0.6, -0.55], [-0.6, -0.6, -0.55]]; q.forEach((d, k) => { const l = k < 5 ? 1.05 : 0.8; m.add(tube([[0, 0, 0], d.map(v => v * l)], 0.03, 4), '#b59a62', { mat: 1 }); m.add(ball(k < 5 ? 0.11 : 0.085, 7, 5), k % 2 ? '#ffe0a0' : '#ff8f5a', { at: d.map(v => v * l), em: 6 }); }); });
  const g = { a: 0, t: -1 }, o = [0, SIGNY, 0];
  return { parts: [P(base), P(cab, o, 'signTurn', { g }), ...L.map((x, i) => P(x, o, 'signLetter', { g, i })), P(script, o, 'signLetter', { g, i: 4 }), ...[0, 1, 2].map(i => P(bulbs(i), o, 'signChase', { g, i, n: 3 })), P(star, [0, SIGNY + 2.95, 0], 'signStar', { g })], light: LT(4.5, '#ff9a6a', 4.5, 16), height: 9.6, r: 1.6 };
};
T.screen = () => {
  const W = 6.7, Y0 = 2.6, Y1 = 8.7, zc = x => 0.5 * (x / W) ** 2; // half width, slightly curved
  const st = make(m => {
    const N = 8; for (let k = 0; k < N; k++) { const a = -W + k * 2 * W / N, b = a + 2 * W / N; m.screen([a, Y0, zc(a)], [b, Y0, zc(b)], [b, Y1, zc(b)], [a, Y1, zc(a)], '#a5a294', 1, 2, k / N, (k + 1) / N); }
    m.add(skin([-0.75, -0.42].map(z => [[-W, Y0], [-W / 2, Y0], [0, Y0], [W / 2, Y0], [W, Y0], [W, Y1], [W / 2, Y1], [0, Y1], [-W / 2, Y1], [-W, Y1]].map(p => [p[0], p[1], zc(p[0]) + z]))), rusty('#3f5357', 0.3, 0.8, 2), { split: 1.6 });
    const fr = (y, r, c) => m.add(tube(Array.from({ length: 9 }, (_, k) => { const x = -W - 0.12 + k * (2 * W + 0.24) / 8; return [x, y, zc(x) + 0.02]; }), r, 6), c, { mat: 1 }); fr(Y0 - 0.12, 0.2, '#8a5a3a'); fr(Y1 + 0.12, 0.2, '#8a5a3a'); for (const s of [-1, 1]) m.add(tube([[s * (W + 0.1), Y0 - 0.1, zc(W)], [s * (W + 0.1), Y1 + 0.1, zc(W)]], 0.2, 6), '#8a5a3a', { mat: 1 });
    for (const x of [-3.7, -1.3, 1.3, 3.7]) { m.add(box(0.34, Y1, 0.34, 0.06), '#4b5456', { at: [x, Y1 / 2, -0.55] }); m.add(tube([[x, Y1 - 0.6, -0.7], [x * 0.95, 0, -2.6]], 0.13, 5), '#4b5456'); m.add(tube([[x, Y1 * 0.45, -0.7], [x, Y1 * 0.45, -1.8]], 0.08, 5), '#4b5456'); m.add(box(0.8, 0.3, 0.8, 0.08), '#5d605f', { at: [x, 0.15, -0.5] }); }
    for (const [a, b] of [[-3.7, -1.3], [1.3, 3.7]]) { m.add(tube([[a, 0.4, -0.55], [b, 2.4, -0.55]], 0.07, 4), '#4b5456'); m.add(tube([[b, 0.4, -0.55], [a, 2.4, -0.55]], 0.07, 4), '#4b5456'); }
    // little stage and hedge under the screen
    m.add(box(8.6, 0.5, 1.5, 0.1), '#6b4a34', { at: [0, 0.25, 0.7] }); for (let k = 0; k < 7; k++) m.add(ball(0.62, 7, 5), k % 2 ? '#33523a' : '#3d6041', { at: [-3.7 + k * 1.23, 0.75, 0.3], s: [1.25, 0.8, 0.8] });
    // marquee
    m.add(extrude(rounded([[-3.9, 0], [3.9, 0], [4.3, 0.75], [3.1, 1.5], [-3.1, 1.5], [-4.3, 0.75]], 0.25), 0.4, 0.08), rusty('#7a2f2c', 0.35, 1, 4), { at: [0, Y1 + 0.3, 0], mat: 1, split: 1 });
  });
  const word = strokeText('STARLITE', 0.9, 0.22), let_ = i => make(m => { for (const s of word[i].strokes) m.add(tube(s.map(q => [q[0], q[1] + Y1 + 0.58, 0.3]), 0.07, 6), '#ffbf6a', { em: 6, crease: 60 }); });
  const bulbs = i => make(m => { for (let k = i; k < 22; k += 2) for (const s of [-1, 1]) m.add(ball(0.12, 6, 4), k % 4 < 2 ? BULB : '#ff8f6a', { at: [s * (W + 0.12), Y0 + k * 0.29, zc(W) + 0.24], em: 5 }); });
  return { parts: [P(st, [0, 0, 0], 'screenWarm'), ...word.map((_, i) => P(let_(i), [0, 0, 0], 'neonLetter', { i, n: 8 })), P(bulbs(0), [0, 0, 0], 'climb', { i: 0, n: 2 }), P(bulbs(1), [0, 0, 0], 'climb', { i: 1, n: 2 })], light: LT(5, '#ffe0c0', 4.5, 18), height: 10.4, r: 4.6, box: [6.9, 1.4] };
};
const FR = 5.2, FY = 6.9, FN = 10;
T.ferris = () => {
  const base = make(m => {
    const C = rusty('#8f3d36', 0.45, 1.2, 1);
    m.add(box(8.4, 0.4, 4.6, 0.12), '#463a33', { at: [0, 0.2, 0] }); m.add(box(7.6, 0.2, 4, 0.08), '#5e4836', { at: [0, 0.48, 0] });
    m.both(m => { for (const s of [-1, 1]) { m.add(tube([[s * 3.1, 0.5, 1.75], [s * 0.16, FY, 1.12]], t => lerp(0.2, 0.14, t), 7), C, { mat: 1, split: 0.9 }); m.add(box(0.9, 0.3, 0.7, 0.08), '#5d605f', { at: [s * 3.1, 0.62, 1.75] }); } for (const t of [0.3, 0.62]) m.add(tube([[-lerp(3.1, 0.16, t), lerp(0.5, FY, t), lerp(1.75, 1.12, t)], [lerp(3.1, 0.16, t), lerp(0.5, FY, t), lerp(1.75, 1.12, t)]], 0.09, 5), C); m.add(cyl(0.5, 0.2, 14, 0.06), '#c9a24a', { at: [0, FY, 1.05], rot: Z, mat: 1 }); });
    m.add(tube([[0, FY, -1.2], [0, FY, 1.2]], 0.2, 8), CHROME, { mat: 1 });
    for (let k = 0; k < 8; k++) if (k !== 3 && k !== 4) m.add(tube([[-3.6 + k * 1.03, 0.58, 1.98], [-3.6 + k * 1.03, 1.3, 1.98]], 0.045, 5), '#c9a24a', { mat: 1 }); for (const s of [-1, 1]) m.add(tube([[s * 3.62, 1.3, 1.98], [s * 1.55, 1.3, 1.98]], 0.05, 5), '#c9a24a', { mat: 1 });
    m.add(box(1.5, 0.22, 0.5, 0.06), '#7a5a3c', { at: [0, 0.18, 2.45] }); m.add(box(1.3, 1.5, 1.1, 0.12, 2), '#3f6f73', { at: [3.2, 1.3, 0.4], mat: 1 }); m.add(box(0.8, 0.5, 0.05, 0.03), '#ffc987', { at: [3.2, 1.5, 0.96], em: 2.4 }); m.add(box(1.5, 0.14, 1.3, 0.05), '#e0cfa6', { at: [3.2, 2.12, 0.4] }); pilot(m, [3.7, 1.0, 0.97], '#ff6a3a', 0.06);
  });
  const rim = make(m => {
    const C = '#cdbb94', pt = (r, k, n, z) => { const a = k / n * TAU; return [cos(a) * r, sin(a) * r, z]; };
    m.both(m => { m.add(tube(Array.from({ length: 30 }, (_, k) => pt(FR, k, 30, 0.75)), 0.085, 5, { closed: true }), C, { mat: 1 }); m.add(tube(Array.from({ length: 20 }, (_, k) => pt(FR * 0.56, k, 20, 0.75)), 0.055, 4, { closed: true }), C); for (let k = 0; k < FN; k++) { m.add(tube([pt(0.4, k, FN, 0.75), pt(FR, k, FN, 0.75)], 0.06, 4), C); m.add(tube([pt(FR * 0.56, k, FN, 0.75), pt(FR, k + 0.5, FN, 0.75)], 0.035, 4), C); m.add(tube([pt(FR * 0.56, k + 1, FN, 0.75), pt(FR, k + 0.5, FN, 0.75)], 0.035, 4), C); } m.add(cyl(0.6, 0.12, 16, 0.04), '#8f3d36', { at: [0, 0, 0.7], rot: Z, mat: 1 }); });
    for (let k = 0; k < FN; k++) m.add(tube([pt(FR, k, FN, -0.75), pt(FR, k, FN, 0.75)], 0.07, 5), '#8f3d36');
  });
  const SP = ['#ff4a2e', '#ffab30', '#ff7f9c', '#35c8a8', '#ffd98a'];
  const spoke = i => make(m => { const n = 9; m.both(m => { for (let k = 0; k < n; k++) { const r = lerp(0.9, FR - 0.15, k / (n - 1)); m.add(ball(0.095, 6, 4), k > n - 3 ? '#ffe2a0' : SP[i % 5], { at: [r, 0, 0.86], em: 6 }); } for (const q of [0.25, 0.5, 0.75]) { const a = q * TAU / FN; m.add(ball(0.1, 6, 4), SP[(i + 1) % 5], { at: [cos(a) * FR, sin(a) * FR, 0.86], em: 5.5 }); } }); });
  const GC = ['#c2463a', '#d99a3c', '#3f8a86', '#b85a72', '#d8c79c'];
  const gon = i => make(m => { m.add(tube([[0, 0, -0.62], [0, 0, 0.62]], 0.05, 5), CHROME); for (const s of [-1, 1]) for (const x of [-0.42, 0.42]) m.add(tube([[0, 0, s * 0.45], [x, -0.36, s * 0.42], [x, -0.9, s * 0.42]], 0.035, 4), CHROME); m.add(lathe([[0.001, -0.08], [0.3, -0.16], [0.68, -0.36], [0.64, -0.42], [0.001, -0.3]], 12), i % 2 ? '#e0cfa6' : GC[i % 5], { mat: 1, crease: 30 }); m.add(lathe([[0.001, -1.42], [0.36, -1.4], [0.55, -1.22], [0.6, -0.92], [0.55, -0.9], [0.5, -1.15], [0.001, -1.2]], 12), GC[i % 5], { mat: 1 }); m.add(ring(0.585, 0.04, 14, 5), '#ffd99a', { at: [0, -0.92, 0], em: 3.2 }); m.add(ball(0.11, 7, 5), BULB, { at: [0, -0.42, 0], em: 6 }); });
  const gs = [0, 1, 2, 3, 4].map(gon), g = { a: 0, t: -1, v: 0 }, hub = make(m => { const st = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + H, r = i % 2 ? 0.42 : 0.95; st.push([cos(a) * r, sin(a) * r]); } m.both(m => { m.add(extrude(st, 0.1, 0.03), '#ffb03a', { at: [0, 0, 1.32], em: 1.3 }); m.add(ball(0.22, 8, 5), '#fff0c8', { at: [0, 0, 1.38], em: 3 }); }); });
  const o = [0, FY, 0];
  return { parts: [P(base), P(rim, o, 'wheel', { g }), P(hub, o, 'wheel', { g }), ...Array.from({ length: FN }, (_, i) => P(spoke(i), o, 'spoke', { g, i, n: FN })), ...Array.from({ length: FN }, (_, i) => P(gs[i % 5], o, 'gondola', { g, i, n: FN, R: FR }))], light: LT(6.5, '#ffca94', 4, 18), height: FY + FR + 0.6, r: 4.4 };
};
T.lighthouse = () => {
  const RT = y => lerp(1.62, 1.05, clamp((y - 1.2) / 7.3)), TY = 8.6;
  const tw = make(m => {
    m.add(blob((x, y, z) => { let d = sdEll(x, y, z, 0, 0, 0, 2.9, 1.25, 2.7); for (const [a, r, h] of [[0.4, 0.95, 0.75], [1.7, 0.8, 0.6], [2.9, 1, 0.7], [4.2, 0.9, 0.85], [5.4, 0.7, 0.5]]) d = smin(d, sdEll(x, y, z, cos(a) * 2.3, 0.1, sin(a) * 2.2, r, h, r), 0.2); return max(d + (noise(x * 1.7, y * 2.4, z * 1.7) - 0.5) * 0.35, -y - 0.05); }, [-3.7, -0.2, -3.6], [3.7, 1.6, 3.6], 0.3), (x, y, z) => mixc('#3d454a', '#5f6a68', noise(x * 2, y * 2, z * 2)), { crease: 25 });
    const W = rusty('#cfc6b2', 0.3, 1.1, 3), R = rusty('#a33a2e', 0.35, 1.1, 5); m.add(cyl(1.82, 0.6, 24, 0.06, 1.74), '#7d7a70', { at: [0, 0.8, 0] }); for (let b = 0; b < 6; b++) { const y0 = 1.35 + b * 1.18, h = TY - 0.35 - 1.35, y1 = y0 + 1.18; m.add(lathe([0, 0.33, 0.66, 1].map(t => { const y = lerp(y0, y1, t); return [RT(y), y]; }), 24), b % 2 ? W : R, { mat: 1, crease: 50 }); } 
    m.add(lathe([[1.0, TY - 0.5], [1.5, TY - 0.12], [1.62, TY], [1.62, TY + 0.16], [0.9, TY + 0.16]], 20), '#4b5456', { crease: 30, mat: 1 }); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; m.add(tube([[cos(a) * 1.52, TY + 0.1, sin(a) * 1.52], [cos(a) * 1.52, TY + 0.72, sin(a) * 1.52]], 0.032, 4), '#3b4246'); } for (const y of [0.42, 0.72]) m.add(ring(1.52, 0.035, 22, 4), '#3b4246', { at: [0, TY + y, 0] });
    m.add(cyl(0.82, 0.35, 14, 0.03), '#a33a2e', { at: [0, TY + 0.14, 0], mat: 1 }); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.add(tube([[cos(a) * 0.78, TY + 0.45, sin(a) * 0.78], [cos(a) * 0.78, TY + 1.75, sin(a) * 0.78]], 0.045, 4), '#3b4246'); } m.add(ring(0.8, 0.06, 16, 5), '#3b4246', { at: [0, TY + 1.76, 0] });
    m.add(lathe([[1.02, TY + 1.74], [0.98, TY + 1.86], [0.72, TY + 2.2], [0.3, TY + 2.44], [0.12, TY + 2.5], [0.1, TY + 2.7], [0.001, TY + 2.72]], 16), '#a33a2e', { mat: 1, crease: 30 }); m.add(ball(0.14, 8, 6), '#c9a24a', { at: [0, TY + 2.82, 0], mat: 1 }); m.add(tube([[0, TY + 2.8, 0], [0, TY + 3.4, 0]], 0.03, 4), '#c9a24a'); m.add(tube([[-0.35, TY + 3.2, 0], [0.4, TY + 3.2, 0]], 0.03, 4), '#c9a24a');
    m.in([0, 0, RT(1.7)], [0, 0, 0], 1, m => { m.add(extrude(rounded([[-0.42, 0.95, 0.02], [0.42, 0.95, 0.02], [0.42, 2.2, 0.35], [-0.42, 2.2, 0.35]], 0.1, 4), 0.24, 0.05), '#d9cdb0', { at: [0, 0, 0.02] }); m.add(extrude(rounded([[-0.3, 0.95, 0.02], [0.3, 0.95, 0.02], [0.3, 2.08, 0.26], [-0.3, 2.08, 0.26]], 0.1, 4), 0.3, 0.03), '#35586a', { at: [0, 0, 0.03], mat: 1 }); m.add(ball(0.045, 6, 4), '#c9a24a', { at: [0.18, 1.5, 0.2] }); }); for (let k = 0; k < 4; k++) m.add(box(1.2 - k * 0.05, 0.24, 0.5, 0.06), '#6d7270', { at: [0, 0.85 - k * 0.22, 1.95 + k * 0.38] }); pilot(m, [0.6, 1.9, 1.62], '#ff8a3a', 0.07);
  });
  const win = i => make(m => { const y = 2.95 + i * 1.75, a = [0.35, -0.45, 0.25][i], r = RT(y); m.in([sin(a) * r, y, cos(a) * r], [0, a, 0], 1, m => { m.add(extrude(rounded([[-0.27, -0.36, 0.03], [0.27, -0.36, 0.03], [0.27, 0.4, 0.24], [-0.27, 0.4, 0.24]], 0.1, 4), 0.14, 0.04), '#d9cdb0'); m.add(extrude(rounded([[-0.18, -0.27, 0.02], [0.18, -0.27, 0.02], [0.18, 0.31, 0.16], [-0.18, 0.31, 0.16]], 0.1, 4), 0.2, 0.02), '#ffb964', { em: 4 }); }); });
  const lens = make(m => { m.add(lathe([[0.2, -0.55], [0.4, -0.4], [0.46, 0], [0.4, 0.4], [0.2, 0.55]], 12), '#ffe7b0', { em: 5, mat: 1 }); for (const s of [-1, 1]) for (const [r, d] of [[0.42, 0.42], [0.28, 0.5], [0.14, 0.56]]) m.add(ring(r, 0.05, 16, 5), '#fff3d0', { at: [s * d, 0, 0], rot: X, em: 6 }); });
  const ringL = make(m => { for (let k = 0; k < 14; k++) { const a = (k + 0.5) / 14 * TAU; dot(m, [cos(a) * 1.6, TY + 0.02, sin(a) * 1.6], BULB, 0.075, 5); } });
  const g = { a: 0, t: -1 };
  return { parts: [P(tw), ...[0, 1, 2].map(i => P(win(i), [0, 0, 0], 'stairs', { i })), P(ringL, [0, 0, 0], 'stairs', { i: 3 }), P(lens, [0, TY + 1.1, 0], 'lens', { g })], light: LT(8, '#ffdca0', 5, 18), height: TY + 3.4, r: 3.1, beamY: TY + 1.1 };
};
const BC = ['#e8503a', '#f3b13e', '#f1e2bd', '#2f8a86', '#f1e2bd', '#f3b13e'];
T.balloon = () => {
  const n = 24, prof = [[0.34, 0], [0.5, 0.3], [1.02, 1.05], [1.75, 2.0], [2.35, 3.0], [2.47, 3.3], [2.615, 3.95], [2.5, 4.95], [2.0, 5.75], [1.25, 6.28], [0.5, 6.5], [0.02, 6.54]];
  const pc = curve(prof, 2), env = make(m => {
    const inner = [[0.02, 0.35], [0.3, 0.06]], rows = [...inner.map(([r, y]) => Array.from({ length: n }, (_, k) => [cos(k / n * TAU) * r, y, sin(k / n * TAU) * r])), ...pc.map(([r, y]) => Array.from({ length: n }, (_, k) => { const b = k % 2 ? 1.0 : 0.955; return [cos(k / n * TAU) * r * b, y, sin(k / n * TAU) * r * b]; }))];
    m.add(skin(rows), (x, y, z) => { const a = (Math.atan2(z, x) / TAU + 1) % 1, c = hex(y > 3.3 && y < 3.95 ? '#f1e2bd' : BC[Math.floor(a * 12) % 6]), e = 0.32 + 1.5 * smooth(5, 0.2, y) ** 1.5; return [c[0], c[1], c[2], e]; }, { crease: 20, crisp: true });
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; dot(m, [cos(a) * 2.6, 3.32, sin(a) * 2.6], BULB, 0.075, 5); m.add(tube([[cos(a) * 0.5, 0.3, sin(a) * 0.5], [cos(a) * 1.02, 1.05, sin(a) * 1.02], [cos(a) * 1.75, 2, sin(a) * 1.75], [cos(a) * 2.35, 3, sin(a) * 2.35]], 0.02, 3, { dome: false }), '#6a4a34'); }
  });
  const bask = make(m => {
    m.add(lathe([[0.42, 0], [0.5, 0.05], [0.58, 0.8], [0.62, 0.86], [0.56, 0.9], [0.5, 0.82], [0.44, 0.2], [0.001, 0.2]], 14, 2), (x, y, z) => mixc('#a87440', '#7a4c26', (Math.floor(y * 13) + Math.floor((Math.atan2(z, x) / TAU + 1) * 26)) % 2), { crease: 40 }); m.add(ring(0.6, 0.065, 16, 5), '#5a3420', { at: [0, 0.87, 0] });
    for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * TAU; m.add(tube([[cos(a) * 0.6, 0.86, sin(a) * 0.6], [cos(a) * 0.34, 1.75, sin(a) * 0.34]], 0.025, 4), '#d8c49c'); m.add(ball(0.13, 7, 5), '#b59a6a', { at: [cos(a + 0.8) * 0.66, 0.55, sin(a + 0.8) * 0.66], s: [1, 1.25, 1] }); }
    m.add(cyl(0.16, 0.2, 10, 0.03), CHROME, { at: [0, 1.4, 0], mat: 1 }); m.add(tube([[-0.3, 1.42, 0], [0.3, 1.42, 0]], 0.03, 4), CHROME);
  });
  const flame = make(m => { m.add(lathe([[0.02, 0], [0.13, 0.12], [0.11, 0.35], [0.02, 0.75]], 10), '#ff8f2e', { em: 6 }); m.add(lathe([[0.02, 0.03], [0.07, 0.12], [0.02, 0.4]], 8), '#fff0c0', { em: 8, s: [1.02, 1, 1.02], at: [0, 0, 0] }); });
  const heap = make(m => {
    m.add(blob((x, y, z) => { let d = sdEll(x, y, z, 0.2, 0.1, 0, 2.3, 0.5, 1.5); d = smin(d, sdEll(x, y, z, 1.1, 0.3, 0.5, 0.9, 0.55, 0.7), 0.4); d = smin(d, sdEll(x, y, z, -0.5, 0.25, -0.6, 1, 0.55, 0.6), 0.4); const f = 0.13 * sin(x * 3.4 + 2.5 * noise(x * 1.2, 0, z * 1.2) * 3) * cos(z * 2.2 + x) + 0.1 * noise(x * 3, y * 3, z * 3); return max(d + f, -y); }, [-2.6, -0.2, -2.1], [2.9, 1.2, 2.1], 0.17), (x, y, z) => mixc(BC[(Math.floor(z * 1.7 + 0.5 * noise(x, 0, z) * 3 + 60)) % 6], '#2b2f33', 0.25), { crease: 50 }); pilot(m, [-1.9, 0.62, 0.5], '#ff8a3a', 0.06);
  });
  const rope = make(m => { m.add(tube([[0, 0, 0], [0, 1, 0]], 0.035, 5, { dome: false }), '#d8c49c'); }), pad = make(m => { m.add(cyl(2.0, 0.14, 24, 0.05), '#595048'); m.add(ring(1.75, 0.05, 28, 4), '#e0b352', { at: [0, 0.15, 0], s: [1, 0.4, 1] }); m.add(ring(0.16, 0.05, 10, 5), CHROME, { at: [0, 0.24, 0], rot: Z }); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; dot(m, [cos(a) * 1.9, 0.17, sin(a) * 1.9], BULB, 0.075, 5); } for (const a of [0.8, 2.4, 3.9, 5.5]) { m.add(ball(0.24, 8, 5), '#8a744c', { at: [cos(a) * 1.45, 0.32, sin(a) * 1.45], s: [1, 0.9, 1] }); } });
  const g = { a: 0, t: -1 };
  return { parts: [P(pad), P(heap, [0.4, 0.12, 0], 'balHeap', { g }), P(bask, [0, 0.14, 0], 'balBasket', { g }), P(env, [0, 0.14, 0], 'balEnv', { g }), P(flame, [0, 0.14, 0], 'balFlame', { g }), P(rope, [0, 0.2, 0], 'balRope', { g })], light: LT(4, '#ffa860', 5, 17), height: 11.5, r: 2.1 };
};
const PH = 10.4, PR = y => 3.15 * (1 - (y - 1.1) / (PH - 0.7)) ** 0.92;
const pineTiers = (m, H0, R0, y0, tiers, n, seed, { snow = 1, g0 = '#1f3f37', g1 = '#35604c' } = {}) => {
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers, r = R0 * (1 - t) ** 0.9 + 0.12, h = (H0 - y0) / tiers, y = y0 + k * h, top = y + h * 1.75, off = k * 0.37 + seed;
    const rg = (R, Y, amp, dr) => Array.from({ length: n * 2 }, (_, j) => { const a = j / (n * 2) * TAU + off, w = j % 2 ? 1 : 1 - amp, v = 1 + 0.06 * sin(a * 3 + k * 2 + seed); return [cos(a) * R * w * v, Y + (j % 2 ? -dr : dr * 0.5), sin(a) * R * w * v]; });
    const g = skin([rg(r * 0.35, y + 0.15, 0, 0), rg(r * 0.97, y - 0.04, 0.2, r * 0.08), rg(r, y + 0.05, 0.2, r * 0.07), rg(r * 0.78, y + h * 0.42, 0.16, r * 0.04), rg(r * 0.42, y + h * 1.0, 0.08, 0.01), rg(0.05, top, 0, 0)]);
    m.add(g, (x, Y, z, nx, ny) => { const f = (Y - y) / h + (noise(x * 2.1 + seed, Y * 2, z * 2.1) - 0.5) * 0.22; return mixc(mixc(g0, g1, smooth(-0.3, 0.6, ny)), SNOW, snow * smooth(0.1, 0.3, f) * smooth(-0.1, 0.15, ny)); }, { crease: 55, split: k < tiers * 0.6 && R0 > 2.5 ? 0.75 : 0 });
  }
};
T.pine = () => {
  const tree = make(m => { m.add(cyl(0.42, 1.5, 10, 0.05), '#4a3020'); m.add(lathe([[1.5, 0], [1.4, 0.14], [0.9, 0.34], [0.4, 0.42]], 14), SNOW, { crease: 60 }); pineTiers(m, PH, 3.1, 1.15, 7, 9, 0.4); for (const [a, c, s] of [[0.9, '#a83e33', 0.6], [1.7, '#3f7f86', 0.45], [2.3, '#c9a24a', 0.5]]) { const x = cos(a) * 2.2, z = sin(a) * 2.2; m.add(box(s, s * 0.8, s, 0.04), c, { at: [x, s * 0.4, z], rot: [0, a, 0] }); m.add(box(s * 1.03, s * 0.82, s * 0.2, 0.02), '#e8dcc0', { at: [x, s * 0.4, z], rot: [0, a, 0] }); m.add(box(s * 0.2, s * 0.82, s * 1.03, 0.02), '#e8dcc0', { at: [x, s * 0.4, z], rot: [0, a, 0] }); m.add(ring(s * 0.14, 0.03, 8, 4), '#e8dcc0', { at: [x, s * 0.86, z], rot: [0.9, a, 0] }); } pilot(m, [1.35, 0.42, 1.2], '#ff8a3a', 0.07); });
  const C = ['#ffb84a', '#ff5a3c', '#ffe6b0', '#4fd0a8', '#ff7fa0', '#ffb84a', '#6fb0ff'], N = 10, TOT = 100, turns = 6.5;
  const at = u => { const y = lerp(1.25, PH - 0.35, u ** 0.92), a = u * turns * TAU, r = PR(y) * 1.0 + 0.13; return [cos(a) * r, y, sin(a) * r]; };
  const band = i => make(m => { for (let k = 0; k < TOT / N; k++) { const j = i * TOT / N + k, p = at((j + 0.5) / TOT); m.add(ball(0.115, 6, 4), C[j % 7], { at: p, em: 6, s: [1, 1.25, 1] }); } m.add(tube(Array.from({ length: 13 }, (_, k) => { const p = at((i + k / 12) / N); return [p[0] * 0.985, p[1] + 0.07, p[2] * 0.985]; }), 0.022, 3, { dome: false }), '#ffcf8a', { em: 1.3 }); });
  const star = make(m => { const s = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + H, r = i % 2 ? 0.36 : 0.85; s.push([cos(a) * r, sin(a) * r]); } for (const a of [0, H]) { const g = extrude(s, 0.26, 0.12); m.add(deform(g, (x, y, z) => [x, y, z * (1.25 - hypot(x, y))]), '#ffd45e', { em: 5, mat: 1, rot: [0, a, 0] }); } m.add(ball(0.28, 8, 6), '#fff3c8', { em: 6 }); });
  return { parts: [P(tree, [0, 0, 0], 'sway'), ...Array.from({ length: N }, (_, i) => P(band(i), [0, 0, 0], 'spiral', { i, n: N })), P(star, [0, PH + 1.0, 0], 'pineStar', { g: { a: 0, t: -1 } })], light: LT(4.5, '#ffc07a', 5, 17), height: PH + 2, r: 2.6 };
};

// ================= CRITTERS =================
const stripes = (x, y, z, f, w = 0.35) => sin(x * f + noise(x * 5, y * 5, z * 5) * 3) > w;
/** coat(x,y,z,part) in a shared body space; part: body | head | tail | ear */
export const COATS = {
  ginger: { eye: '#9be04a', collar: '#2f8a86', f: (x, y, z, p) => (p !== 'tail' && ((p === 'head' && x > 0.15 && y < 0.1) || (p === 'body' && x > 0.3 && y < 0.3) || y < (p === 'body' ? 0.07 : -9))) ? '#f3dcb4' : stripes(x, y, z, p === 'head' ? 34 : 25, 0.3) ? '#a94f17' : '#dd8430' },
  calico: { eye: '#ffc23a', collar: '#c23a4a', f: (x, y, z, p) => { const n = noise(x * 3.4 + 4.2, y * 2.4 + (p === 'head' ? 7.3 : 1), z * 3.4 + 2); return p === 'tail' ? (x < 0.1 ? '#33302f' : '#d47a2c') : n > 0.6 ? '#33302f' : n < 0.4 ? '#d47a2c' : '#f1e8d8'; } },
  grey: { eye: '#ffb02e', collar: '#d8a83a', f: (x, y, z, p) => (p === 'head' && x > 0.16 && y < 0.08) || (p === 'body' && x > 0.34 && y < 0.26) ? '#e2e0d8' : stripes(x, y, z, p === 'head' ? 34 : 26, 0.35) ? '#59606b' : '#949ba5' },
  tux: { eye: '#8fe06a', collar: '#c23a2e', f: (x, y, z, p) => (p === 'head' && x > 0.12 && y < 0.09 + (0.12 - abs(z)) * 0.6 && abs(z) < 0.13) || (p === 'body' && ((x > 0.32 && abs(z) < 0.17) || (y < 0.13 && x > 0.2))) || (p === 'tail' && x > 0.33) ? '#efeae0' : '#2b2d35' },
  soot: { eye: '#ffb21e', collar: '#d9a441', f: () => '#35333f' },
  siamese: { eye: '#6fc0ff', collar: '#b8402f', f: (x, y, z, p) => p === 'ear' || p === 'tail' ? '#54392c' : p === 'head' ? mixc('#54392c', '#eee0c8', smooth(0.1, 0.24, hypot(x - 0.24, (y - 0.06) * 1.1, z * 0.9))) : mixc('#54392c', '#eee0c8', smooth(0.05, 0.14, y + (x > 0.3 ? 0 : 0.12))) },
};
const catHead = (m, c) => {
  const K = p => (x, y, z) => c.f(x, y, z, p);
  m.add(blob((x, y, z) => { const a = abs(z); let d = sdEll(x, y, z, 0, 0.1, 0, 0.235, 0.205, 0.255); d = smin(d, sdEll(x, y, a, 0.17, 0.035, 0.045, 0.085, 0.06, 0.07), 0.07); return smin(d, sdEll(x, y, a, 0.02, 0.04, 0.14, 0.16, 0.13, 0.12), 0.08); }, [-0.34, -0.2, -0.36], [0.36, 0.4, 0.36], 0.045), K('head'), { crease: 80 });
  m.both(m => { m.in([-0.02, 0.215, 0.145], [0.32, 0, 0.08], 1, m => { m.add(lathe([[0.115, 0], [0.085, 0.09], [0.03, 0.2], [0.001, 0.225]], 6), K('ear'), { s: [0.62, 1, 1], crease: 50 }); m.add(lathe([[0.07, 0.02], [0.022, 0.16], [0.001, 0.18]], 5), '#e79a90', { at: [0.028, 0, 0], s: [0.62, 1, 1] }); });
    m.add(tube([[0.2, 0.035, 0.09], [0.21, 0.06, 0.34]], 0.006, 3), '#efe9dc'); m.add(tube([[0.2, 0.02, 0.09], [0.2, 0.01, 0.35]], 0.006, 3), '#efe9dc'); m.add(tube(arc(0, 0, 0.035, PI + 0.3, TAU - 0.1, 4).map(p => [0.253, 0.017 + p[1], p[0] + 0.036]), 0.007, 3), '#3a2420'); });
  m.add(ball(0.03, 7, 5), '#e98f88', { at: [0.253, 0.065, 0], s: [0.8, 0.75, 1.2] });
};
const catLids = make(m => m.both(m => m.add(tube(arc(0, 0, 0.052, PI + 0.15, TAU - 0.15, 6).map(p => [0.222 - abs(p[0]) * 0.25, 0.145 + p[1] * 0.75, 0.108 + p[0]]), 0.013, 4), '#1d1614')));
const catEyes = c => make(m => m.both(m => { m.add(ball(0.062, 10, 7), c.eye, { at: [0.2, 0.13, 0.108], s: [0.55, 1.05, 0.9], em: 1.5, mat: 1 }); m.add(ball(0.05, 7, 5), '#0b0a0c', { at: [0.217, 0.13, 0.112], s: [0.5, 1, 0.34] }); dot(m, [0.236, 0.155, 0.1], '#ffffff', 0.011, 3); }));
const collar = (m, c, at, rot, r) => { m.add(ring(r, 0.028, 16, 5), c.collar, { at, rot }); };
const catCache = {};
/** catDef(coat, 'loaf' | 'sit') -> prop definition; heads turn, tail flicks, eyes open with wake */
export const catDef = (coat = 'ginger', pose = 'loaf') => catCache[coat + pose] ||= (() => {
  const c = COATS[coat] || COATS.ginger, K = p => (x, y, z) => c.f(x, y, z, p), sit = pose === 'sit';
  const body = make(m => {
    if (!sit) {
      m.add(blob((x, y, z) => { const a = abs(z); let d = sdEll(x, y, z, -0.06, 0.27, 0, 0.5, 0.275, 0.33); d = smin(d, sdEll(x, y, a, -0.28, 0.2, 0.17, 0.25, 0.22, 0.17), 0.08); d = smin(d, sdEll(x, y, z, 0.28, 0.24, 0, 0.24, 0.22, 0.25), 0.1); d = smin(d, sdEll(x, y, a, 0.47, 0.06, 0.095, 0.13, 0.075, 0.08), 0.045); return max(d, -y); }, [-0.68, -0.06, -0.42], [0.7, 0.62, 0.42], 0.05), K('body'), { crease: 80 });
      m.add(tube(curve([[-0.5, 0.12, 0.02], [-0.6, 0.09, 0.2], [-0.42, 0.075, 0.4], [-0.14, 0.075, 0.46]], 4), 0.072, 7), (x, y, z) => c.f(x + 0.2, y, z, 'tail'), { crease: 80 }); collar(m, c, [0.36, 0.33, 0], [0, 0, -0.95], 0.205); m.add(ball(0.04, 7, 5), '#ffd05a', { at: [0.53, 0.23, 0], mat: 3, em: 0.9 });
    } else {
      m.add(blob((x, y, z) => { const a = abs(z); let d = sdEll(x, y, z, -0.1, 0.2, 0, 0.3, 0.22, 0.27); d = smin(d, sdEll(x, y, a, -0.02, 0.15, 0.2, 0.22, 0.16, 0.1), 0.06); d = smin(d, sdCap(x, y, z, [-0.08, 0.28, 0], [0.06, 0.64, 0], 0.225, 0.15), 0.12); d = smin(d, sdCap(x, y, a, [0.14, 0.46, 0.07], [0.22, 0.05, 0.09], 0.075, 0.06), 0.05); d = smin(d, sdEll(x, y, a, 0.27, 0.045, 0.09, 0.09, 0.05, 0.065), 0.03); return max(d, -y); }, [-0.5, -0.06, -0.4], [0.45, 0.9, 0.4], 0.05), (x, y, z) => c.f(x + 0.2 * smooth(0.1, 0.5, y) + 0.08, y * 0.55, z, 'body'), { crease: 80 });
      collar(m, c, [0.075, 0.665, 0], [0, 0, -0.3], 0.165); m.add(ball(0.04, 7, 5), '#ffd05a', { at: [0.25, 0.6, 0], mat: 3, em: 0.9 });
    }
  });
  const head = make(m => catHead(m, c)), tip = make(m => m.add(tube(curve(sit ? [[0, 0, 0], [-0.22, 0.02, 0.06], [-0.36, 0.2, 0.08], [-0.3, 0.42, 0.02], [-0.4, 0.58, -0.04]] : [[0, 0, 0], [0.2, 0, 0.02], [0.4, 0.01, -0.05], [0.52, 0.03, -0.14]], 4), t => lerp(0.07, 0.05, t), 7), (x, y, z) => c.f(sit ? 0.12 + y * 0.6 : x + 0.05, y, z, 'tail'), { crease: 80 }));
  const h = sit ? [0.09, 0.72, 0] : [0.4, 0.4, 0];
  return { parts: [P(body, [0, 0, 0], 'breathe'), P(head, h, sit ? 'headSit' : 'headLoaf'), P(catLids, h, sit ? 'lidsSit' : 'lidsLoaf'), P(catEyes(c), h, sit ? 'eyesSit' : 'eyesLoaf'), P(tip, sit ? [-0.34, 0.1, 0] : [-0.14, 0.075, 0.46], sit ? 'tailSit' : 'tailLoaf')], light: null, height: sit ? 1.15 : 0.85, r: 0.55 };
})();
T.cat = () => catDef('ginger', 'loaf'); T.catSit = () => catDef('ginger', 'sit');
T.broom = () => {
  const Y = '#e8a02c', W = '#efe6d2', G = '#3b4247';
  const body = make(m => {
    m.add(lathe([[0.3, 0.09], [0.56, 0.12], [0.64, 0.2], [0.665, 0.32]], 22), G, { crease: 50 }); m.add(lathe([[0.665, 0.31], [0.68, 0.4], [0.655, 0.52], [0.58, 0.65], [0.44, 0.76], [0.26, 0.83], [0.001, 0.855]], 22), (x, y) => hex(y > 0.47 && y < 0.6 ? W : Y), { mat: 1, crease: 60 }); m.add(ring(0.67, 0.035, 22, 5), W, { at: [0, 0.32, 0], mat: 1 });
    for (let k = 0; k < 20; k++) { const a = k / 20 * TAU; m.add(box(0.03, 0.12, 0.13, 0.01), '#23272b', { at: [cos(a) * 0.6, 0.075, sin(a) * 0.6], rot: [0, -a, 0.12] }); }
    m.add(lathe([[0.18, -0.1], [0.27, 0.02], [0.29, 0.08], [0.25, 0.1], [0.23, 0.06]], 18), CHROME, { at: [0.5, 0.52, 0], rot: [0, 0, -H + 0.12], mat: 1 }); m.add(ball(0.24, 16, 5, 0, 1), '#fff0c4', { at: [0.545, 0.527, 0], rot: [0, 0, -H + 0.12], s: [1, 0.5, 1], mat: 3, em: 1.9 }); m.add(ball(0.09, 10, 4, 0, 1), '#1a1410', { at: [0.65, 0.53, 0], rot: [0, 0, -H + 0.12], s: [1, 0.35, 1] }); dot(m, [0.684, 0.57, 0.035], '#ffffff', 0.024, 2, 3);
    m.both(m => { m.add(tube([[0.42, 0.24, 0.36], [0.62, 0.2, 0.52]], 0.045, 6), G); m.add(ball(0.075, 9, 5), '#ff6f7c', { at: [0.52, 0.36, 0.36], s: [0.6, 0.7, 1], em: 3.5 }); m.add(cyl(0.13, 0.1, 10, 0.03), '#1b1c1f', { at: [-0.32, 0.13, 0.56], rot: Z }); m.add(tube([[-0.5, 0.62, 0.3], [-0.72, 0.8, 0.34]], 0.02, 4), G); });
    m.add(tube(curve([[0.655, 0.3, 0.12], [0.69, 0.27, 0], [0.655, 0.3, -0.12]], 4), 0.018, 5), '#1a1410');
    m.add(box(0.26, 0.3, 0.5, 0.07, 2), G, { at: [-0.64, 0.42, 0], mat: 1 }); for (let k = 0; k < 4; k++) m.add(box(0.03, 0.26, 0.06, 0.01), k % 2 ? W : '#d8482e', { at: [-0.775, 0.42, -0.18 + k * 0.12], rot: [0.5, 0, 0] });
    m.in([-0.6, 0.5, 0.16], [0.16, 0, 0.12], 1, m => { m.add(tube([[0, 0.0, 0], [0, 1.0, 0]], 0.028, 6), '#c08a4a'); m.add(lathe([[0.05, 1.0], [0.1, 1.08], [0.17, 1.34], [0.001, 1.36]], 9), '#e0b85a', { s: [0.6, 1, 1.3] }); m.add(ring(0.085, 0.016, 9, 4), '#c23a2e', { at: [0, 1.08, 0], s: [0.65, 1, 1.25] }); }); // his grandfather
    m.both(m => m.add(ball(0.05, 7, 4), '#ff3a24', { at: [-0.72, 0.62, 0.2], mat: 3, em: 1.6 }));
  });
  const brush = make(m => { m.add(cyl(0.1, 0.1, 10, 0.03), Y, { at: [0, 0.06, 0], mat: 1 }); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; m.add(tube([[cos(a) * 0.07, 0.09, sin(a) * 0.07], [cos(a + 0.25) * 0.3, 0.015, sin(a + 0.25) * 0.3]], 0.024, 4), k % 2 ? '#e9dfc8' : '#d8482e'); } });
  const beacon = make(m => { m.add(cyl(0.11, 0.05, 10, 0.015), G); m.add(lathe([[0.085, 0.05], [0.09, 0.14], [0.06, 0.2], [0.001, 0.215]], 10), '#ff9a24', { mat: 3, em: 1.1 }); m.add(ball(0.06, 7, 5), '#ffd27a', { at: [0.055, 0.12, 0], mat: 3, em: 5 }); });
  const lid = make(m => m.add(ball(0.31, 16, 4, 0.55, 1), Y, { s: [0.8, 1, 1], mat: 1 }));
  const flower = make(m => { m.add(tube(curve([[0, 0, 0], [0.02, 0.16, 0], [-0.01, 0.32, 0]], 3), 0.02, 5), '#5a9a4a'); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; m.add(ball(0.09, 7, 4), '#ff8fa6', { at: [cos(a) * 0.13, 0.36, sin(a) * 0.13], rot: [0, -a, 0.3], s: [1.15, 0.35, 0.8], em: 2.4 }); } m.add(ball(0.07, 8, 5), '#ffd257', { at: [-0.01, 0.39, 0], em: 4 }); m.add(ball(0.06, 5, 3), '#5a9a4a', { at: [0.06, 0.13, 0], rot: [0, 0, 0.5], s: [1.3, 0.3, 0.7] }); });
  return { parts: [P(body, [0, 0, 0], 'broomBody'), P(lid, [0.47, 0.55, 0], 'broomLid'), P(brush, [0.64, 0, 0.54], 'brush', { i: 1 }), P(brush, [0.64, 0, -0.54], 'brush', { i: -1 }), P(beacon, [-0.16, 0.835, 0], 'beacon'), P(flower, [0.12, 0.83, 0], 'broomFlower')], light: LT(0.8, '#ffb84a', 1, 4), height: 1.8, r: 0.75 };
};

// ================= SCENERY (solid or beyond the edge; windows light with wake) =================
const win = (m, x, y, z, w, h, { c = '#ffc47c', em = 1.8, frame = '#d9cdb0', bars = 1 } = {}) => { m.add(box(w + 0.16, h + 0.16, 0.1, 0.03), frame, { at: [x, y, z] }); m.add(box(w, h, 0.1, 0.02), c, { at: [x, y, z + 0.03], em }); for (let k = 1; k <= bars; k++) m.add(box(0.06, h, 0.05, 0.01), frame, { at: [x - w / 2 + w * k / (bars + 1), y, z + 0.09] }); if (bars) m.add(box(w, 0.06, 0.05, 0.01), frame, { at: [x, y + h * 0.12, z + 0.09] }); };
const awning = (m, x, y, z, w, a, b, d = 1.1) => { const n = Math.round(w / 0.55); for (let k = 0; k < n; k++) { const X0 = x - w / 2 + (k + 0.5) * w / n; m.add(box(w / n, 0.06, d, 0.02), k % 2 ? a : b, { at: [X0, y, z + d / 2 - 0.05], rot: [0.42, 0, 0] }); m.add(cyl(w / n / 2, 0.05, 8, 0.01), k % 2 ? a : b, { at: [X0, y - 0.24, z + d * 0.93], rot: Z }); } };
T.store = () => ({ parts: [P(make(m => {
  const W = rusty('#6f5a4c', 0.35, 0.7, 3); m.add(box(15, 4.6, 6, 0.12), W, { at: [0, 2.3, 0], split: 1.4 }); m.add(box(15.5, 0.4, 6.5, 0.12), '#8f8368', { at: [0, 4.6, 0] }); m.add(box(15.2, 0.7, 6.2, 0.06), '#3d4246', { at: [0, 0.35, 0] }); m.add(box(14.2, 0.12, 5.4, 0.03), '#2d3135', { at: [0, 4.78, 0] });
  for (const x of [-5.2, -1.75]) win(m, x, 1.9, 3, 2.9, 2, { bars: 2, em: 2 }); win(m, 5.4, 2.1, 3, 2.6, 1.6, { bars: 1, em: 1.3 }); m.add(box(1.7, 3, 0.2, 0.06), '#35686a', { at: [2.1, 1.5, 3], mat: 1 }); m.add(box(1.2, 1.7, 0.2, 0.04), '#ffc47c', { at: [2.1, 1.95, 3.04], em: 1.8 }); m.add(ball(0.08, 6, 4), '#c9a24a', { at: [2.7, 1.3, 3.15] });
  const C = ['#c2463a', '#d99a3c', '#5f9c84', '#b85a72', '#6d86b0']; for (const x of [-5.2, -1.75]) for (let k = 0; k < 7; k++) m.add(k % 2 ? box(0.26, 0.5, 0.2, 0.03) : cyl(0.13, 0.42, 7, 0.03), C[(k + (x > -3 ? 2 : 0)) % 5], { at: [x - 1.2 + k * 0.4, k % 2 ? 1.2 : 0.96, 3.16] });
  awning(m, -3.4, 3.55, 3, 7.2, '#a8382e', '#e3d6b6', 1.5); awning(m, 2.1, 3.55, 3, 2.4, '#a8382e', '#e3d6b6', 1.5);
  m.add(box(7.4, 0.95, 0.25, 0.12, 2), '#2f585b', { at: [-3.4, 5.25, 2.9], mat: 1 }); letters(m, 'CORNER STORE', 0.52, 0.055, '#ffd89a', { at: [-3.4, 5.0, 3.06], em: 4, gap: 0.22 }); for (const x of [-6, -0.8]) m.add(box(0.12, 0.7, 0.12, 0.02), '#4b5054', { at: [x, 4.9, 2.7] });
  for (const [x, z] of [[4.2, -0.6], [1.2, 0.8]]) { m.add(box(1.7, 0.95, 1.4, 0.1), '#7d868a', { at: [x, 5.3, z] }); m.add(cyl(0.5, 0.08, 14, 0.02), '#33383c', { at: [x, 5.76, z] }); m.add(ring(0.42, 0.03, 12, 4), '#a0a8aa', { at: [x, 5.86, z] }); } m.add(tube(curve([[-6, 4.7, -1], [-6, 5.9, -1], [-5.6, 6.2, -1], [-5.2, 6.0, -1]], 3), 0.16, 7), '#7d868a');
  m.add(box(2.1, 1.25, 1, 0.08), '#c9d0d0', { at: [5.4, 0.75, 3.75], mat: 1 }); m.add(box(1.9, 0.4, 0.05, 0.02), '#4f86b0', { at: [5.4, 1.0, 4.26] }); letters(m, 'ICE', 0.28, 0.035, '#eef4f4', { at: [5.4, 0.86, 4.3], em: 0.5 });
}))], light: LT(2, '#ffc27a', 2.4, 11), height: 6, r: 0, box: [7.6, 3.2] });
T.gaspump = () => ({ parts: [P(make(m => { m.add(box(1.5, 0.22, 1.2, 0.08), '#6b6e6c', { at: [0, 0.11, 0] }); m.add(stack([{ y: 0.2, x0: -0.42, x1: 0.42, z: 0.32, r: 0.12 }, { y: 1.75, x0: -0.4, x1: 0.4, z: 0.3, r: 0.12 }], { top: 0.16, seg: 3 }), rusty('#b04432', 0.45, 2, 1), { mat: 1 }); m.add(cyl(0.29, 0.06, 16, 0.02), '#e9dfc6', { at: [0, 1.45, 0.29], rot: Z, em: 1.2 }); m.add(box(0.03, 0.2, 0.03, 0.005), '#2b2b2f', { at: [0.05, 1.52, 0.37], rot: [0, 0, -0.5] }); m.add(box(0.5, 0.5, 0.04, 0.02), '#d9cdb0', { at: [0, 0.8, 0.32] }); m.add(ball(0.3, 14, 9), '#ffe2ae', { at: [0, 2.16, 0], s: [1, 1, 0.55], em: 3.2 }); m.add(cyl(0.16, 0.08, 10, 0.02), CHROME, { at: [0, 1.86, 0] }); m.add(tube(curve([[0.42, 1.3, 0], [0.75, 0.9, 0.1], [0.62, 0.42, 0.15], [0.5, 1.1, 0.22]], 4), 0.04, 5), DARK); }))], light: LT(2, '#ffd9a0', 1.4, 5), height: 2.5, r: 0.75 });
T.dumpster = () => ({ parts: [P(make(m => { m.add(deform(box(2.6, 1.3, 1.5, 0.06), (x, y, z) => [x * (1 + y * 0.05), y, z * (1 + y * 0.12)]), rusty('#3f6a52', 0.6, 1.8, 3), { at: [0, 0.8, 0], split: 0.6 }); m.add(box(2.75, 0.12, 1.7, 0.04), '#2f4c3e', { at: [0, 1.5, 0], rot: [0.06, 0, 0] }); for (const x of [-0.9, 0, 0.9]) m.add(box(0.12, 1.2, 1.62, 0.03), '#35594a', { at: [x, 0.8, 0] }); for (const x of [-1, 1]) for (const z of [-0.5, 0.5]) m.add(cyl(0.12, 0.14, 7), DARK, { at: [x, 0, z] }); }))], light: null, height: 1.6, r: 1.45 });
T.bench = () => ({ parts: [P(make(m => { for (const x of [-0.75, 0.75]) { m.add(tube(curve([[x, 0, 0.28], [x, 0.44, 0.22], [x, 0.46, -0.18], [x, 1.0, -0.32]], 3), 0.05, 5), '#3b4246'); m.add(tube([[x, 0.44, -0.16], [x, 0, -0.3]], 0.05, 5), '#3b4246'); } for (let k = 0; k < 3; k++) m.add(box(1.9, 0.06, 0.15, 0.02), WOOD, { at: [0, 0.5, 0.2 - k * 0.18] }); for (let k = 0; k < 2; k++) m.add(box(1.9, 0.15, 0.05, 0.02), WOOD, { at: [0, 0.72 + k * 0.2, -0.24 - k * 0.05], rot: [-0.25, 0, 0] }); }))], light: null, height: 1, r: 0.85 });
T.bollard = () => ({ parts: [P(make(m => { m.add(lathe([[0.34, 0], [0.34, 0.1], [0.22, 0.18], [0.19, 0.55], [0.3, 0.66], [0.3, 0.78], [0.16, 0.86], [0.001, 0.87]], 12), rusty('#454c50', 0.6, 4), { mat: 1 }); m.add(ring(0.25, 0.05, 12, 5), '#c9b083', { at: [0, 0.3, 0] }); m.add(ring(0.26, 0.05, 12, 5), '#b89d6e', { at: [0, 0.39, 0] }); }))], light: null, height: 0.9, r: 0.36 });
T.speaker = () => ({ parts: [P(make(m => { m.add(cyl(0.26, 0.14, 10, 0.04), '#5d605f'); m.add(tube([[0, 0.1, 0], [0, 1.35, 0]], 0.055, 6), '#9aa09c'); m.add(box(0.5, 0.06, 0.1, 0.02), '#9aa09c', { at: [0, 1.32, 0] }); for (const s of [-1, 1]) { m.add(box(0.2, 0.32, 0.16, 0.04, 2), '#8c9a94', { at: [s * 0.2, 1.2, 0.08], mat: 1 }); for (let k = 0; k < 3; k++) m.add(box(0.13, 0.025, 0.02, 0.005), '#262b2c', { at: [s * 0.2, 1.27 - k * 0.05, 0.165] }); dot(m, [s * 0.2, 1.1, 0.17], '#ff8a3a', 0.025, 5); } m.add(ball(0.09, 8, 5), '#ffcf8a', { at: [0, 1.42, 0], em: 4 }); }))], light: LT(1.4, '#ffb45e', 0.8, 3.5), height: 1.5, r: 0.28 });
T.snackbar = () => ({ parts: [P(make(m => { m.add(box(10, 3.6, 5, 0.12), rusty('#80604a', 0.3, 0.8, 6), { at: [0, 1.8, 0], split: 1.4 }); m.add(deform(box(11.4, 0.35, 6.4, 0.12), (x, y, z) => [x, y + 0.1 * abs(x), z]), '#8f3d36', { at: [0, 3.8, 0.3], mat: 1, split: 2 }); win(m, -2.2, 2, 2.5, 3.8, 1.4, { bars: 3, em: 2.2 }); win(m, 3.2, 2, 2.5, 1.6, 1.4, { em: 1.6 }); m.add(box(4.4, 0.12, 0.8, 0.04), '#d9cdb0', { at: [-2.2, 1.15, 2.85] }); m.add(box(5.4, 1.1, 0.24, 0.1, 2), '#2f585b', { at: [0, 5.0, 2.2], mat: 1 }); letters(m, 'SNACK BAR', 0.6, 0.06, '#ffcf8a', { at: [0, 4.72, 2.36], em: 4.5 }); m.add(box(0.12, 1, 0.12, 0.02), '#4b5054', { at: [-2, 4.3, 2.1] }); m.add(box(0.12, 1, 0.12, 0.02), '#4b5054', { at: [2, 4.3, 2.1] }); m.add(box(1.6, 1.4, 1.6, 0.1), '#6f7a7c', { at: [3, 4.7, -0.8] }); m.add(cyl(0.22, 0.4, 10, 0.03), '#ffe6b8', { at: [3, 4.8, 0.05], rot: Z, em: 5 }); }))], light: LT(2, '#ffc27a', 2.2, 10), height: 5.6, r: 0, box: [5.1, 2.7] });
T.tent = () => ({ parts: [P(make(m => { const n = 16, A = '#a83e33', B = '#e0d0a8', st = (x, y, z) => hex(Math.floor((Math.atan2(z, x) / TAU + 1.03125) * 16) % 2 ? A : B); m.add(lathe([[2.95, 0], [2.95, 2.0]], n), st, { crease: 5, crisp: true }); m.add(lathe([[3.3, 1.85], [3.35, 2.05], [2.4, 2.75], [1.2, 3.7], [0.3, 4.9], [0.05, 5.3]], n), st, { crease: 5, crisp: true }); for (let k = 0; k < n; k++) { const a = (k + 0.5) / n * TAU; m.add(cyl(0.6, 0.05, 8, 0.01), st(cos(a), 0, sin(a)), { at: [cos(a) * 3.22, 1.85, sin(a) * 3.22], rot: [H, H - a, 0], s: [1, 1, 0.75] }); dot(m, [cos(a + 0.196) * 3.36, 2.0, sin(a + 0.196) * 3.36], BULB, 0.085, 5); } m.add(tube([[0, 5.2, 0], [0, 6.2, 0]], 0.05, 5), '#c9a24a'); m.add(extrude([[0, 0], [1.1, -0.22], [0, -0.5]], 0.05, 0.01), '#e0a53a', { at: [0.02, 6.15, 0] }); m.add(extrude([[-0.75, 0], [0.75, 0], [0.12, 1.75], [-0.12, 1.75]], 0.1, 0.02), '#ffc47c', { at: [0, 0.02, 2.93], em: 1.7 }); }))], light: LT(2, '#ffb870', 2, 9), height: 6.2, r: 3.4 });
T.stall = () => ({ parts: [P(make(m => { m.add(box(3.6, 1, 1.6, 0.08), rusty('#3f6f73', 0.3, 1.2, 2), { at: [0, 0.5, 0], split: 0.9, mat: 1 }); m.add(box(3.8, 0.1, 1.8, 0.04), '#d9cdb0', { at: [0, 1.04, 0] }); for (const x of [-1.7, 1.7]) for (const z of [-0.7, 0.7]) m.add(box(0.12, 2.6, 0.12, 0.02), '#d9cdb0', { at: [x, 1.4, z] }); m.add(box(3.4, 1.5, 0.08, 0.03), '#ffc074', { at: [0, 1.85, -0.72], em: 1.1 }); awning(m, 0, 2.95, 0.5, 4, '#c28a2e', '#e3d6b6', 1); m.add(box(4, 0.1, 1.9, 0.03), '#a83e33', { at: [0, 2.95, -0.2] }); const C = ['#d8587a', '#4f9c94', '#e0a53a', '#8a6ab0', '#d9603a']; for (let r = 0; r < 2; r++) for (let k = 0; k < 6; k++) { const x = -1.4 + k * 0.56, y = 1.45 + r * 0.7; m.add(ball(0.2, 8, 6), C[(k + r * 2) % 5], { at: [x, y, -0.55], em: 0.5 }); for (const s of [-1, 1]) m.add(ball(0.08, 6, 4), C[(k + r * 2) % 5], { at: [x + s * 0.14, y + 0.18, -0.55], em: 0.5 }); } for (let k = 0; k < 7; k++) dot(m, [-1.8 + k * 0.6, 2.72, 1.5], BULB, 0.08, 5); }))], light: LT(1.8, '#ffbe70', 1.8, 6), height: 3.2, r: 1.95 });
const cont = c => () => ({ parts: [P(make(m => { m.add(box(5, 2.3, 2.2, 0.06), rusty(c, 0.55, 1.2, 3), { at: [0, 1.2, 0], split: 0.7 }); for (let k = 0; k < 16; k++) for (const s of [-1, 1]) m.add(box(0.14, 1.95, 0.08, 0.03), c, { at: [-2.3 + k * 0.306, 1.2, s * 1.11] }); for (const x of [-2.45, 2.45]) for (const z of [-1.05, 1.05]) m.add(box(0.2, 2.42, 0.2, 0.03), c, { at: [x, 1.21, z] }); for (const s of [-1, 1]) m.add(box(5.05, 0.16, 0.16, 0.03), c, { at: [0, 2.35, s * 1.05] }); for (const z of [-0.6, -0.2, 0.2, 0.6]) m.add(tube([[2.53, 0.3, z], [2.53, 2.15, z]], 0.035, 5), '#9aa0a0'); dot(m, [2.5, 2.5, 1.05], '#ff6a3a', 0.09, 4); }))], light: null, height: 2.5, r: 2.7 });
T.container = cont('#9c4a30'); T.container2 = cont('#2f6470');
T.boat = () => ({ parts: [P(make(m => { const sec = t => { const w = 1.05 * sin(PI * min(1, 0.32 + t * 0.68)) ** 0.7 * (t > 0.98 ? 0.1 : 1), k = 0.55 * t * t; return [[-2.6 + t * 5.4 + 0.25, 1.75 + k, w], [-2.6 + t * 5.2, 1.0, w * 0.86], [-2.6 + t * 4.8 + 0.1, 0.5 + 0.35 * t * t, w * 0.25], [-2.6 + t * 4.8 + 0.1, 0.5 + 0.35 * t * t, -w * 0.25], [-2.6 + t * 5.2, 1.0, -w * 0.86], [-2.6 + t * 5.4 + 0.25, 1.75 + k, -w], [-2.6 + t * 5.4 + 0.15, 1.6 + k, -w * 0.85], [-2.6 + t * 5.4 + 0.15, 1.6 + k, w * 0.85]]; }; m.add(skin(Array.from({ length: 11 }, (_, k) => sec(k / 10))), (x, y) => hex(y < 0.95 ? '#a03c30' : y < 1.55 ? '#2f6b78' : '#e0d6bd'), { mat: 1, crease: 35, crisp: true }); m.add(box(1.5, 1.2, 1.2, 0.1, 2), '#e0d6bd', { at: [-0.7, 2.25, 0] }); m.add(box(1.8, 0.14, 1.5, 0.05), '#a03c30', { at: [-0.7, 2.9, 0], mat: 1 }); m.add(box(0.06, 0.55, 0.9, 0.02), '#ffc47c', { at: [0.06, 2.4, 0], em: 2.4 }); m.both(m => m.add(box(0.8, 0.5, 0.06, 0.02), '#ffc47c', { at: [-0.7, 2.4, 0.6], em: 2.2 })); m.add(tube([[-0.9, 2.9, 0], [-0.9, 4.6, 0]], 0.06, 5), WOOD); m.add(tube([[-0.9, 4.5, 0], [2.6, 2.35, 0]], 0.018, 3), DARK); m.add(tube([[-0.9, 4.5, 0], [-2.3, 1.7, 0]], 0.018, 3), DARK); dot(m, [-0.9, 4.65, 0], '#fff0cc', 0.1, 6); for (let k = 0; k < 6; k++) { const t = (k + 0.5) / 6; dot(m, [-0.9 + t * 3.5, 4.4 - t * 2.15, 0], ['#ffc069', '#ff7f6a', '#7fd8c0'][k % 3], 0.075, 5); } for (const x of [-1.5, 1.3]) { m.add(box(0.25, 0.6, 1.9, 0.05), WOOD, { at: [x, 0.3, 0] }); m.both(m => m.add(tube([[x, 0.1, 0.95], [x, 1.1, 0.8]], 0.07, 5), WOOD)); } m.both(m => m.add(ring(0.2, 0.07, 12, 5), '#e8743a', { at: [-0.1, 1.9, 0.98], rot: [H, 0, 0] })); }))], light: LT(3, '#ffc98a', 1.6, 7), height: 4.8, r: 2.4 });
T.pots = () => ({ parts: [P(make(m => { for (const [x, y, z, a] of [[-0.45, 0, 0.1, 0.1], [0.5, 0, -0.1, -0.2], [0.02, 0.56, 0, 0.3]]) m.in([x, y, z], [0, a, 0], 1, m => { m.add(box(0.86, 0.08, 0.56, 0.02), WOOD, { at: [0, 0.05, 0] }); for (const X0 of [-0.4, 0, 0.4]) m.add(tube(arc(0, 0.06, 0.27, 0, PI, 7).map(p => [X0, p[1] * 1.6, p[0]]), 0.03, 4), '#a8763f'); for (let k = 0; k < 5; k++) { const b = PI * (0.1 + k * 0.2); m.add(tube([[-0.42, 0.1 + sin(b) * 0.42, cos(b) * 0.27], [0.42, 0.1 + sin(b) * 0.42, cos(b) * 0.27]], 0.014, 3), '#6f7f78'); } }); m.add(ball(0.17, 9, 6), '#e8743a', { at: [0.75, 0.16, 0.5], mat: 1 }); m.add(ball(0.15, 9, 6), '#e0d6bd', { at: [0.45, 0.14, 0.62], mat: 1 }); }))], light: null, height: 1.1, r: 0.95 });
T.shed = () => ({ parts: [P(make(m => { m.add(box(9, 3.4, 5, 0.1), rusty('#5a6a6c', 0.45, 0.8, 4), { at: [0, 1.7, 0], split: 1.3 }); m.add(extrude([[-2.9, 3.3], [2.9, 3.3], [0, 5.1]], 9.6, 0.1), rusty('#7a3a30', 0.5, 0.7, 8), { rot: [0, H, 0], mat: 1, split: 1.6 }); win(m, -2.7, 1.9, 2.5, 1.5, 1.2); win(m, 2.9, 1.9, 2.5, 1.5, 1.2); m.add(box(2.2, 2.6, 0.16, 0.05), '#7a5636', { at: [0.1, 1.3, 2.5] }); for (const s of [-1, 1]) m.add(tube([[0.1 - 1, s > 0 ? 0.2 : 2.4, 2.6], [0.1 + 1, s > 0 ? 2.4 : 0.2, 2.6]], 0.06, 4), '#5a3d26'); m.add(ring(0.36, 0.1, 14, 6), '#e8e0cc', { at: [-0.95, 3.5, 2.75], rot: Z }); m.add(ball(0.17, 8, 6), '#ffcf8a', { at: [0.1, 3.0, 2.85], em: 5 }); }))], light: LT(2.6, '#ffc27a', 2, 8), height: 5.2, r: 0, box: [4.6, 2.6] });
T.skylight = () => ({ parts: [P(make(m => { m.add(box(3.2, 0.5, 2.2, 0.06), '#5a5f61', { at: [0, 0.25, 0] }); m.add(extrude([[-1.0, 0.45], [1.0, 0.45], [0, 1.25]], 3.0, 0.03), '#ffc67c', { rot: [0, H, 0], mat: 3, em: 0.55 }); for (let k = 0; k <= 4; k++) { const x = -1.5 + k * 0.75; m.add(tube([[x, 0.48, 1.02], [x, 1.28, 0], [x, 0.48, -1.02]], 0.05, 4), '#3b4144'); } m.add(tube([[-1.55, 1.28, 0], [1.55, 1.28, 0]], 0.06, 5), '#3b4144'); }))], light: null, height: 1.3, r: 1.85 });
T.vent = () => ({ parts: [P(make(m => { m.add(cyl(0.34, 0.9, 12, 0.03), '#7d868a', { mat: 1 }); m.add(ring(0.36, 0.05, 12, 4), '#5a6266', { at: [0, 0.25, 0] }); m.add(lathe([[0.3, 0.88], [0.56, 1.02], [0.6, 1.24], [0.44, 1.42], [0.001, 1.5]], 12), rusty('#8c969a', 0.4, 4), { mat: 1 }); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; m.add(box(0.03, 0.26, 0.12, 0.01), '#4b5356', { at: [cos(a) * 0.575, 1.14, sin(a) * 0.575], rot: [0, -a + 0.6, 0] }); } }))], light: null, height: 1.5, r: 0.6 });
T.acunit = () => ({ parts: [P(make(m => { m.add(box(2.1, 1.3, 1.5, 0.1), rusty('#7f898c', 0.4, 1.8), { at: [0, 0.8, 0], split: 0.6 }); for (const x of [-0.8, 0.8]) m.add(box(0.16, 0.2, 1.4, 0.03), '#3b4144', { at: [x, 0.1, 0] }); m.add(cyl(0.58, 0.1, 18, 0.03), '#2b3033', { at: [-0.35, 1.42, 0] }); for (let k = 0; k < 4; k++) m.add(box(0.9, 0.03, 0.18, 0.01), '#5a6266', { at: [-0.35, 1.53, 0], rot: [0.3, k * PI / 4, 0] }); for (let k = 0; k < 6; k++) m.add(box(1.7, 0.07, 0.05, 0.015), '#4f585b', { at: [0, 0.4 + k * 0.14, 0.75] }); dot(m, [0.85, 1.2, 0.77], '#8fe06a', 0.04, 3, 3); }))], light: null, height: 1.6, r: 1.3 });
T.watertank = () => ({ parts: [P(make(m => { for (const a of [0.785, 2.356, 3.927, 5.498]) m.add(tube([[cos(a) * 1.5, 0, sin(a) * 1.5], [cos(a) * 1.15, 2.6, sin(a) * 1.15]], 0.12, 5), '#4b4038'); for (let k = 0; k < 4; k++) { const a = 0.785 + k * H, b = a + H; m.add(tube([[cos(a) * 1.45, 0.5, sin(a) * 1.45], [cos(b) * 1.18, 2.4, sin(b) * 1.18]], 0.05, 4), '#4b4038'); } m.add(cyl(1.6, 0.16, 16, 0.03), '#4b4038', { at: [0, 2.55, 0] }); m.add(lathe([[1.4, 2.7], [1.46, 3.8], [1.4, 4.9]], 18), (x, y, z) => mixc('#8a5a38', '#5f3d28', noise(Math.atan2(z, x) * 9, 1, 2)), { crease: 15 }); for (const y of [3.0, 3.8, 4.6]) m.add(ring(1.47, 0.045, 20, 4), '#2f3336', { at: [0, y, 0] }); m.add(lathe([[1.62, 4.85], [1.6, 4.95], [0.08, 6.0], [0.001, 6.1]], 16), rusty('#4f6266', 0.4, 1.5), { crease: 20 }); dot(m, [0, 6.2, 0], '#ff5a3a', 0.12, 5); }))], light: null, height: 6.2, r: 1.9 });
T.antenna = () => ({ parts: [P(make(m => { m.add(cyl(0.22, 0.1, 8), '#5a5f61'); m.add(tube([[0, 0, 0], [0, 3.6, 0]], 0.05, 5), '#8a9296'); for (const [y, w] of [[3.5, 0.9], [3.2, 1.2], [2.9, 1.5]]) m.add(tube([[-w / 2, y, 0.5 - (3.5 - y)], [w / 2, y, 0.5 - (3.5 - y)]], 0.028, 4), '#8a9296'); m.add(tube([[0, 3.5, 0.6], [0, 2.9, -0.3]], 0.03, 4), '#8a9296'); dot(m, [0, 3.72, 0], '#ff5a3a', 0.07, 5); }))], light: null, height: 3.7, r: 0.3 });
T.laundry = () => ({ parts: [P(make(m => { for (const s of [-1, 1]) { m.add(tube([[s * 2.4, 0, 0], [s * 2.4, 2.3, 0]], 0.07, 5), '#6d7672'); m.add(cyl(0.25, 0.12, 8, 0.03), '#5a5f61', { at: [s * 2.4, 0, 0] }); } const sg = x => 2.2 - 0.25 * (1 - (x / 2.4) ** 2); m.add(tube(Array.from({ length: 9 }, (_, k) => [-2.4 + k * 0.6, sg(-2.4 + k * 0.6), 0]), 0.018, 4), '#d8d0bc'); const C = ['#d9d3c2', '#b85a5a', '#5f8f95', '#d9a24a', '#d9d3c2']; for (let k = 0; k < 5; k++) { const x = -1.8 + k * 0.9, h = [1.1, 0.7, 0.9, 0.6, 1.2][k]; m.add(deform(box(0.72, h, 0.05, 0.02), (a, b, c) => [a * (1 + b * 0.05), b, c + 0.12 * sin(a * 5 + k) * (0.5 - b / h)]), C[k], { at: [x, sg(x) - h / 2, 0], split: 0.3 }); } }))], light: null, height: 2.4, r: 0.3 });
T.chimney = () => ({ parts: [P(make(m => { m.add(box(1.3, 2, 1, 0.05), (x, y, z) => mixc('#7a4436', '#5a3228', noise(x * 6, y * 9, z * 6)), { at: [0, 1, 0], split: 0.3 }); m.add(box(1.5, 0.2, 1.2, 0.04), '#8f8a7c', { at: [0, 2.05, 0] }); for (const x of [-0.33, 0.33]) m.add(lathe([[0.2, 2.1], [0.17, 2.6], [0.22, 2.68], [0.14, 2.68]], 10), '#a85a3a', { at: [x, 0, 0] }); }))], light: null, height: 2.7, r: 0.95 });
const sp = (H0, R0, k, snow = 1) => () => ({ parts: [P(make(m => { m.add(cyl(R0 * 0.14, H0 * 0.25, 7), '#4a3020'); if (snow) m.add(lathe([[R0 * 0.75, 0], [R0 * 0.65, 0.1], [R0 * 0.2, 0.22]], 10), SNOW, { crease: 60 }); pineTiers(m, H0, R0, H0 * 0.13, k, 7, H0, { snow }); }))], light: null, height: H0 + 0.6, r: R0 * 0.72 });
T.fir = sp(4.6, 1.7, 5); T.firTall = sp(7, 2.2, 6); T.firSmall = sp(2.6, 1.05, 4); T.tree = sp(5, 1.8, 5, 0); T.treeTall = sp(7.6, 2.3, 6, 0);
T.cabin = () => ({ parts: [P(make(m => { for (let k = 0; k < 7; k++) { const y = 0.3 + k * 0.42, c = k % 2 ? '#7a4f30' : '#6b4428'; for (const s of [-1, 1]) { m.add(tube([[-4.3, y, s * 2.4], [4.3, y, s * 2.4]], 0.23, 6), c); m.add(tube([[s * 3.9, y + 0.05, -2.8], [s * 3.9, y + 0.05, 2.8]], 0.23, 6), c); } } m.add(box(7.7, 3, 4.6, 0.05), '#4a3020', { at: [0, 1.5, 0] }); m.add(extrude([[-3.4, 2.9], [3.4, 2.9], [0, 5.6]], 9, 0.1), '#4f3626', { rot: [0, H, 0] }); for (const s of [-1, 1]) m.add(box(9.4, 0.42, 4.5, 0.18, 2), SNOW, { at: [0, 4.42, s * 1.72], rot: [s * 0.67, 0, 0], crease: 60 }); win(m, -2.4, 1.75, 2.62, 1.4, 1.2, { em: 2.6 }); win(m, 2.4, 1.75, 2.62, 1.4, 1.2, { em: 2.6 }); m.add(extrude(rounded([[-0.6, 0.1, 0.02], [0.6, 0.1, 0.02], [0.6, 2.4, 0.4], [-0.6, 2.4, 0.4]], 0.1, 4), 0.2, 0.04), '#a03c30', { at: [0, 0, 2.62] }); m.add(ring(0.34, 0.09, 12, 5), '#3f6b48', { at: [0, 1.7, 2.8], rot: Z }); dot(m, [0, 1.38, 2.88], '#d63a2c', 0.08, 1); m.add(box(1.1, 2.2, 1.1, 0.08), '#6a625c', { at: [2.6, 5.4, -0.9] }); m.add(box(1.3, 0.25, 1.3, 0.1, 2), SNOW, { at: [2.6, 6.55, -0.9] }); for (let k = 0; k < 12; k++) dot(m, [-4.5 + k * 0.82, 2.98 - (k % 2) * 0.16, 3.6], ['#ffb84a', '#ff5a3c', '#4fd0a8'][k % 3], 0.1, 5); m.add(ball(0.17, 8, 6), '#ffcf8a', { at: [0.95, 2.35, 2.85], em: 5 }); }))], light: LT(2, '#ffb96a', 2.6, 10), height: 6.6, r: 0, box: [4.6, 3.2] });
T.sled = () => ({ parts: [P(make(m => { for (const s of [-1, 1]) m.add(tube(curve([[-0.75, 0.05, s * 0.26], [0.5, 0.05, s * 0.26], [0.82, 0.16, s * 0.26], [0.78, 0.4, s * 0.24], [0.6, 0.38, s * 0.22]], 3), 0.035, 5), '#a03c30', { mat: 1 }); for (const x of [-0.5, 0.35]) m.add(box(0.07, 0.2, 0.56, 0.02), WOOD, { at: [x, 0.16, 0] }); for (const z of [-0.2, 0, 0.2]) m.add(box(1.35, 0.05, 0.17, 0.02), '#a87440', { at: [-0.06, 0.28, z] }); m.add(box(0.5, 0.36, 0.42, 0.04), '#3f7f86', { at: [-0.35, 0.49, 0] }); m.add(box(0.52, 0.38, 0.08, 0.02), '#e8dcc0', { at: [-0.35, 0.49, 0] }); m.add(ball(0.07, 7, 5), '#e8dcc0', { at: [-0.35, 0.72, 0] }); }))], light: null, height: 0.8, r: 0.6 });
T.logs = () => ({ parts: [P(make(m => { for (const [y, z] of [[0.25, -0.5], [0.25, 0], [0.25, 0.5], [0.68, -0.25], [0.68, 0.25], [1.1, 0]]) { m.add(cyl(0.25, 1.9, 9, 0.03), '#5f412b', { at: [-0.95, y, z], rot: X }); for (const x of [-0.965, 0.965]) m.add(cyl(0.19, 0.02, 9, 0), '#c79a62', { at: [x - 0.01, y, z], rot: X }); } m.add(box(1.8, 0.14, 0.42, 0.06, 2), SNOW, { at: [0, 1.36, 0] }); m.both(m => m.add(box(1.7, 0.1, 0.24, 0.045), SNOW, { at: [0, 0.94, 0.33], rot: [0.5, 0, 0] })); }))], light: null, height: 1.4, r: 1.1 });
// perimeter furniture: one mesh per lot, sits just outside half extents, no collision
const perim = (hx, hz, step, post, run, gaps = []) => make(m => { const o = 0.7, side = (L, at, a, id) => m.in(at, [0, a, 0], 1, m => { const n = Math.round(2 * L / step), s = 2 * L / n; for (let k = 0; k <= n; k++) if (k < n || id % 2) post(m, -L + k * s, k, id); if (!gaps.includes(id)) for (let k = 0; k < n; k++) run(m, -L + (k + 0.5) * s, s, k, id); }); side(hx + o, [0, 0, -hz - o], 0, 0); side(hz + o, [hx + o, 0, 0], -H, 1); side(hx + o, [0, 0, hz + o], PI, 2); side(hz + o, [-hx - o, 0, 0], H, 3); });
const edge = (hx, hz, step, post, run) => ({ parts: [P(perim(hx, hz, step, post, run))], light: null, height: 1.4, r: 0 });
T.edge_corner = () => edge(32, 30, 4, (m, x) => { m.add(tube([[x, 0, 0], [x, 1.5, 0]], 0.06, 5, { dome: false }), '#7f8a8c'); m.add(ball(0.09, 5, 3), '#98a3a4', { at: [x, 1.55, 0] }); }, (m, x, s, k, id) => { m.add(box(s, 0.2, 0.34, 0.05), k % 2 ? '#6e6c62' : '#7a776b', { at: [x, 0.1, 0] }); if (id === 0) return; m.add(tube([[x - s / 2, 1.46, 0], [x + s / 2, 1.46, 0]], 0.035, 3, { dome: false }), '#7f8a8c'); for (let j = 0; j < 5; j++) { const a = x - s / 2 + j * s / 5; for (const d of [0, 1]) m.add(tube([[a + d * s / 5, 0.22, 0], [a + (1 - d) * s / 5, 1.46, 0]], 0.012, 3, { dome: false }), '#5d686b'); } });
T.edge_drivein = () => edge(40, 34, 4.2, (m, x, k) => { m.add(box(0.24, 1.2, 0.24, 0.05), k % 3 ? '#6b4a34' : '#7c5a40', { at: [x, 0.6, 0], rot: [0, 0.2 * (k % 3), 0.03 * (k % 2 ? 1 : -1)] }); if (k % 4 === 2) { m.add(ball(0.11, 6, 4), BULB, { at: [x, 1.3, 0], em: 4 }); } }, (m, x, s, k) => { for (const y of [0.5, 0.92]) m.add(box(s, 0.13, 0.08, 0.03), '#5f4330', { at: [x, y, 0], rot: [0, 0, 0.012 * ((k % 3) - 1)] }); for (let j = 0; j < 3; j++) m.add(ball(0.3, 5, 3), j % 2 ? '#3a4a34' : '#46563a', { at: [x - 1.2 + j * 1.3, 0.12, 0.25 * (j - 1)], s: [1.2, 0.8 + 0.3 * (k % 2), 0.8] }); });
T.edge_fair = () => edge(40, 36, 4.4, (m, x, k) => { m.add(tube([[x, 0, 0], [x, 2.5, 0]], 0.07, 5, { dome: false }), k % 2 ? '#a83e33' : '#d9cdb0'); m.add(ball(0.13, 6, 4), '#c9a24a', { at: [x, 2.58, 0] }); }, (m, x, s, k) => { const C = ['#c2463a', '#e0b352', '#3f8a86', '#d9cdb0', '#b85a72']; for (let j = 0; j < 7; j++) { const t = (j + 0.5) / 7, y = 2.45 - 0.55 * (1 - (2 * t - 1) ** 2); m.add(extrude([[-0.2, 0], [0.2, 0], [0, -0.42]], 0.03, 0), C[(j + k) % 5], { at: [x - s / 2 + t * s, y, 0] }); if (j % 2) dot(m, [x - s / 2 + t * s, y + 0.04, 0.05], BULB, 0.06, 4); } m.add(tube(Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [x - s / 2 + t * s, 2.45 - 0.55 * (1 - (2 * t - 1) ** 2), 0]; }), 0.018, 3, { dome: false }), '#d8d0bc'); m.add(box(s, 0.5, 0.1, 0.03), k % 2 ? '#7c3a34' : '#b7a988', { at: [x, 0.42, 0] }); });
T.edge_harbour = () => edge(42, 34, 5, (m, x, k, id) => { if (id === 0 || id === 1) { m.add(lathe([[0.3, 0.3], [0.2, 0.42], [0.18, 0.75], [0.29, 0.86], [0.26, 0.98], [0.001, 1.02]], 9), '#454c50', { at: [x, 0, 0], mat: 1 }); } else m.add(tube([[x, 0, 0], [x, 1.1, 0]], 0.07, 5), '#5a6568'); }, (m, x, s, k, id) => { m.add(box(s - 0.06, 0.36, 0.8, 0.06), k % 2 ? '#5d6463' : '#676e6b', { at: [x, 0.16, 0] }); if (id === 0 || id === 1) m.add(tube(Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [x - s / 2 + t * s, 0.72 - 0.3 * (1 - (2 * t - 1) ** 2), 0]; }), 0.05, 4), '#b89d6e'); else for (const y of [0.65, 1.05]) m.add(tube([[x - s / 2, y, 0], [x + s / 2, y, 0]], 0.04, 4), '#5a6568'); });
T.edge_rooftop = () => edge(36, 34, 4, (m, x) => m.add(box(0.8, 1.2, 0.8, 0.06), '#6b443a', { at: [x, 0.6, 0] }).add(box(0.95, 0.16, 0.95, 0.05), '#8f8a7c', { at: [x, 1.25, 0] }), (m, x, s, k) => { m.add(box(s - 0.3, 0.86, 0.46, 0.03), k % 2 ? '#64392f' : '#55312a', { at: [x, 0.43, 0] }); m.add(box(s, 0.13, 0.62, 0.04), '#8f8a7c', { at: [x, 0.92, 0] }); });
T.edge_snow = () => edge(40, 38, 4.4, (m, x, k) => { m.add(box(0.26, 1.15, 0.26, 0.05), '#5f412b', { at: [x, 0.55, 0], rot: [0, 0.3 * (k % 3), 0] }); m.add(ball(0.24, 7, 3, 0, 1), SNOW, { at: [x, 1.1, 0], s: [1, 0.7, 1] }); }, (m, x, s, k) => { for (const y of [0.45, 0.85]) { m.add(tube([[x - s / 2, y + 0.04 * (k % 2), 0], [x + s / 2, y, 0]], 0.075, 5), '#6b4a30'); m.add(box(s * 0.86, 0.07, 0.14, 0.03), SNOW, { at: [x, y + 0.1, 0] }); } m.add(ball(1, 8, 2, 0, 1), SNOW, { at: [x + (k % 3) - 1, -0.05, 0.3], s: [1.7 + (k % 3) * 0.4, 0.42 + 0.16 * (k % 2), 0.95], crease: 70 }); });

// Round two stand-ins; src/art/toys.js replaces these where it has a better one.
T.snowball = () => ({ parts: [P(make(m => { m.add(ball(0.5, 18, 12), (x, y, z) => mixc('#c9d6e8', '#93a8c4', noise(x * 4, y * 4 + 7, z * 4)), { crease: 70 }); }), [0, 0.5, 0])], light: null, height: 1, r: 0.5 });

export const PROPS = lazy(T);

// ================= ANIMATION =================
const eOut = x => 1 - (1 - x) * (1 - x) * (1 - x), pop = x => { x = clamp(x); if (x === 0) return 0; const q = x - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; }; // overshoot ease
const hsh = i => { const v = sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
/** neon strike: dark, stutters, holds. x = 0..1 across the strike */
const strike = (x, seed) => x <= 0 ? 0 : x >= 1 ? 1 : (hsh(Math.floor(x * 11) + seed * 17) < 0.25 + x * 0.6 ? 0.55 + 0.6 * x : 0.04);
const step = (g, t, rate) => { if (g.t !== t) { const d = g.t < 0 ? 0 : clamp(t - g.t, 0, 0.25); g.t = t; g.a += d * rate; } return g.a; };
const lit = (level, w) => (w > 0.004 ? level / w : 0); // undo the renderer's own wake factor so stages are absolute
const balStage = w => { BAL.fill = smooth(0.06, 0.62, w); BAL.up = smooth(0.3, 0.7, w); BAL.lift = smooth(0.68, 1, w); };
const BAL = { fill: 0, up: 0, lift: 0 };

export function animatePart(anim, p, t, w, o) {
  o.x = o.y = o.z = o.yaw = o.pitch = o.roll = 0; o.s = o.sy = o.glow = 1; o.visible = true;
  const g = p.g, i = p.i || 0; w = clamp(w); if (g && w <= 0 && g.a && g.r !== 0) { if (!g.keep) g.a = 0; }
  switch (anim) {
    // ---- sleepers
    case 'lampHead': { const u = pop(smooth(0.1, 0.9, w)); o.pitch = lerp(-1.05, 0.04, u) + sin(t * 1.3 + p.offset[0]) * lerp(0.03, 0.015, w); o.glow = lit(strike(smooth(0.05, 0.75, w), 3), w); break; }
    case 'jolly': { const k = sin(PI * w); o.sy = 1 + 0.09 * k * sin(w * 22) + 0.012 * w * sin(t * 3.1); o.roll = 0.05 * k * sin(w * 31); break; }
    case 'canPop': { const u = smooth(0.35, 1, w); o.visible = u > 0.01; o.y = 2.6 * u * (1 - u) * 1.6 - 0.28 * u; o.z = 1.0 * u; o.pitch = u * 9.42 + H * 0; o.roll = u * H; break; }
    case 'ring': { const k = sin(PI * w), q = w * max(0, sin(t * 1.4) - 0.6); o.roll = (0.05 * k + 0.03 * q) * sin(t * 46); o.yaw = (0.04 * k + 0.02 * q) * sin(t * 39); o.glow = lit(strike(smooth(0, 0.7, w), 5), w); break; }
    case 'handset': { const k = sin(PI * w), q = w * max(0, sin(t * 1.4) - 0.6); o.y = 0.12 * k + 0.2 * q * abs(sin(t * 20)); o.pitch = (0.5 * k + 1.2 * q) * sin(t * 33); break; }
    case 'shutter': { const u = eOut(smooth(0.1, 0.75, w)); o.y = 0.5 * u; o.sy = 1 - 0.86 * u; break; }
    case 'chase': { const on = 0.4 + 0.8 * max(0, sin(t * 4.2 - i * TAU / p.n)); o.glow = lit(smooth(0.35, 0.95, w) * on, w); break; }
    case 'lantern': { const u = clamp(w * 1.7 - i * 0.14); o.roll = (0.1 + 0.25 * sin(PI * u)) * sin(t * 1.5 + i * 1.3) * (0.4 + 0.6 * w); o.pitch = 0.06 * sin(t * 1.1 + i * 2.1) * w; o.s = 1 + 0.18 * sin(PI * clamp(u * 1.2)); o.glow = lit(smooth(0, 0.7, u) * (0.92 + 0.12 * sin(t * 7 + i * 5)), w); break; }
    case 'cartTrain': { const u = pop(clamp(w * 1.6 - (3 - i) * 0.12)); o.x = u * (i - 1.5) * 0.52; o.y = 0.35 * max(0, sin(PI * clamp(w * 1.8 - i * 0.22))) + 0.05 * w * max(0, sin(t * 2.6 - i * 0.9)); o.pitch = 0.2 * sin(PI * clamp(w * 1.8 - i * 0.22)); break; }
    case 'umbrella': { const u = pop(smooth(0.1, 0.8, w)); o.s = lerp(0.42, 1, u); o.sy = lerp(3.2, 1, clamp(u, 0, 1.1)); o.y = -0.12 * (1 - u); o.yaw = w * t * 0.25; break; }
    case 'popcorn': { const q = (t * 1.1) % 1; o.visible = w > 0.4; o.y = 1.9 * q * (1 - q) * w; o.yaw = Math.floor(t * 1.1) * 2.1; o.s = 0.6 + 0.5 * q; break; }
    case 'scooter': { const u = pop(smooth(0, 0.6, w)); o.roll = lerp(0.2, 0, u); o.y = w * 0.012 * sin(t * 41) + 0.16 * sin(PI * w); o.pitch = 0.22 * sin(PI * smooth(0.2, 1, w)); o.glow = lit(strike(smooth(0.1, 0.6, w), 8), w); break; }
    case 'purr': { o.y = 0.01 * w * sin(t * 38) + 0.1 * sin(PI * smooth(0.5, 1, w)); o.visible = w > 0.02; o.glow = lit(strike(smooth(0.35, 0.95, w), 6), w); break; }
    case 'tarp': { const u = smooth(0.05, 0.9, w); o.visible = u < 0.985; o.x = -2.1 * u; o.y = 0.9 * sin(PI * u); o.pitch = 0.5 * u; o.s = 1 - 0.75 * u; o.sy = 1 - 0.25 * u; if (w <= 0) o.sy = 1 + 0.012 * sin(t * 1.4); break; }
    case 'gallop': { const a = smooth(0, 1, w); o.y = a * (0.28 + 0.3 * sin(t * 2.3)); o.pitch = a * 0.12 * cos(t * 2.3) - 0.1 * (1 - a); break; }
    case 'rock': { o.roll = (0.05 + 0.1 * w) * sin(t * 1.25 + p.offset[1]) + 0.12 * (1 - w); o.pitch = (0.04 + 0.08 * w) * sin(t * 0.97 + 1); o.yaw = 0.15 * sin(t * 0.4); o.glow = lit(smooth(0, 0.5, w) * (0.45 + 0.75 * smooth(0.2, 0.9, sin(t * 2.2))), w); break; }
    case 'gaze': { const u = pop(smooth(0, 0.85, w)); o.pitch = lerp(-0.5, 0.5, u) + 0.05 * w * sin(t * 0.7); o.yaw = 0.9 * w * sin(t * 0.45); o.glow = lit(smooth(0.2, 0.8, w), w); break; }
    case 'snowHead': { o.yaw = w * 0.35 * sin(t * 0.9); o.roll = lerp(0.16, 0.06 * sin(t * 1.8), w); o.y = 0.08 * sin(PI * w); break; }
    case 'hat': { const k = sin(PI * w); o.y = 0.75 * k + lerp(-0.02, 0, w); o.roll = lerp(0.24, 0.06 * sin(t * 1.8), w); o.z = lerp(0.07, 0.04 * sin(t * 1.8), w); o.yaw = k * 5 + w * 0.35 * sin(t * 0.9); break; }
    case 'armR': o.pitch = lerp(-0.75, 0.25 + 0.35 * sin(t * 5), smooth(0, 0.8, w)); break;
    case 'armL': o.yaw = PI; o.pitch = lerp(-0.75, 0.3 + 0.12 * sin(t * 2.2), smooth(0, 0.8, w)); break;
    case 'maildoor': o.roll = 1.5 * pop(smooth(0, 0.6, w)); break;
    case 'flag': o.pitch = lerp(-H, 0, pop(smooth(0.2, 0.8, w))) + 0.05 * w * sin(t * 5); break;
    case 'letter': { const u = smooth(0.3, 1, w); o.visible = u > 0.01; o.y = 0.95 * u + 0.12 * w * sin(t * 1.9); o.z = 0.35 * u; o.s = u * 1.25; o.yaw = 0.5 * sin(t * 0.8); o.roll = 0.65 + 0.12 * sin(t * 2.4); break; }
    // ---- sign
    case 'signTurn': o.yaw = 0.16 + step(g, t, 0.38 * smooth(0.55, 1, w)); break;
    case 'signLetter': { const a = 0.08 + i * 0.13; o.yaw = 0.16 + step(g, t, 0.38 * smooth(0.55, 1, w)); let L = strike((w - a) / 0.16, i + 1); if (i === 1 && w > 0.99 && hsh(Math.floor(t * 9)) > 0.985) L = 0.3; o.glow = lit(L, w); break; }
    case 'signChase': { o.yaw = 0.16 + step(g, t, 0.38 * smooth(0.55, 1, w)); o.glow = lit(smooth(0.6, 0.85, w) * (0.12 + 1.05 * smooth(0.1, 0.9, sin(t * 5.2 - i * TAU / 3))), w); break; }
    case 'signStar': { const u = smooth(0.78, 1, w); o.yaw = -t * 0.9 * 0 + step(g, t, 0.38 * smooth(0.55, 1, w)) * -1.8; o.s = 1 + 0.35 * sin(PI * u); o.glow = lit(u * (0.8 + 0.3 * sin(t * 6)), w); break; }
    // ---- drive-in
    case 'screenWarm': o.glow = lit(w < 0.55 ? 0.35 * strike(smooth(0.15, 0.55, w), 2) : lerp(0.35, 1, smooth(0.55, 1, w)), w); break;
    case 'neonLetter': { let L = strike((w - 0.02 - i * 0.085) / 0.14, i + 4); if (w > 0.99) L = 0.78 + 0.32 * smooth(0.3, 0.95, sin(t * 2.4 - i * 0.55)); o.glow = lit(L, w); break; }
    case 'climb': o.glow = lit(smooth(0.6 + i * 0.12, 0.8 + i * 0.12, w) * (0.35 + 0.75 * (sin(t * 3.4 + i * PI) > 0 ? 1 : 0.15)), w); break;
    // ---- ferris
    case 'wheel': o.pitch = 0.13 + step(g, t, 0.3 * smooth(0.35, 1, w)); if (p.mesh && w < 1) o.glow = lit(smooth(0.05, 0.25, w), w); break;
    case 'spoke': { o.pitch = 0.13 + step(g, t, 0.3 * smooth(0.35, 1, w)) + i * TAU / p.n; const u = clamp((w - 0.12 - i * 0.05) / 0.12), q = 0.5 + 0.5 * cos(t * 2.8 - i * TAU / p.n * 2); o.glow = lit(u * lerp(1.2, 0.35 + 0.95 * q, smooth(0.7, 0.95, w)), w); break; }
    case 'gondola': { const a = 0.13 + step(g, t, 0.3 * smooth(0.35, 1, w)) + (i + 0.0) * TAU / p.n, tilt = (hsh(i + 3) - 0.5) * 0.95; o.x = cos(a) * p.R; o.y = sin(a) * p.R; const u = smooth(0.2 + i * 0.03, 0.6 + i * 0.03, w); o.pitch = tilt * (1 - u) * (1 + 0.04 * sin(t * 0.8 + i)) + 0.5 * sin(PI * u) * sin(u * 14) * (1 - u) + 0.05 * w * sin(t * 1.6 + i * 1.7); o.glow = lit(smooth(0.45 + i * 0.04, 0.55 + i * 0.04, w), w); break; }
    // ---- lighthouse
    case 'stairs': { const a = 0.08 + i * 0.15; o.glow = lit(strike((w - a) / 0.12, i + 9), w); break; }
    case 'lens': { o.yaw = -step(g, t, 0.9 * smooth(0.6, 1, w)); const u = smooth(0.62, 0.8, w); o.glow = lit(u * (1 + 0.6 * sin(PI * u)), w); break; }
    // ---- balloon
    case 'balHeap': balStage(w); o.visible = BAL.up < 0.75; o.s = 1 - 0.55 * BAL.up; o.sy = 1 + 0.35 * sin(PI * clamp(w * 5)) + 0.05 * sin(t * 9) * smooth(0, 0.1, w) - 0.6 * BAL.up; break;
    case 'balBasket': balStage(w); if (w <= 0) { o.pitch = -1.45; o.x = -1.75; o.y = 0.45; } else { const u = smooth(0.02, 0.3, w); o.pitch = lerp(-1.45, 0, pop(u)); o.x = lerp(-1.75, 0, u); o.y = lerp(0.45, 0, u) + balY(t); } balSway(t, o); break;
    case 'balEnv': { balStage(w); const f = BAL.fill, u = BAL.up; o.visible = w > 0.05; o.s = lerp(0.3, 1, f) * (1 + 0.012 * sin(t * 6) * (1 - BAL.lift)); o.sy = lerp(0.75, 1, u); o.pitch = lerp(1.25, 0, pop(u)); o.pitch = -o.pitch; o.y = lerp(0.35, 1.72, smooth(0.05, 0.4, w)) + 0.4 * (1 - u) * f + balY(t); o.glow = lit(lerp(0.12, 1, smooth(0.35, 0.9, w)) * (0.86 + 0.22 * max(0, sin(t * 0.9)) + 0.05 * sin(t * 17) * smooth(0.2, 0.6, w)), w); balSway(t, o); break; }
    case 'balFlame': { balStage(w); const on = smooth(0.12, 0.2, w), b = w < 0.95 ? 1 : 0.35 + 0.9 * smooth(0, 0.5, sin(t * 0.9)); o.visible = on > 0.05; o.y = 1.6 + balY(t); o.s = on; o.sy = b * (1.2 + 0.25 * sin(t * 31) + 0.15 * sin(t * 47)); o.glow = lit(on, w); balSway(t, o); break; }
    case 'balRope': balStage(w); o.visible = BAL.lift > 0.02; o.sy = max(0.02, balY(t)); break;
    // ---- pine
    case 'sway': o.roll = 0.008 * sin(t * 0.9); break;
    case 'spiral': { const a = 0.04 + i / p.n * 0.72, u = clamp((w - a) / 0.09); o.roll = 0.008 * sin(t * 0.9); o.glow = lit(u * (1 + 0.8 * sin(PI * u)) * (w < 0.99 ? 1 : 0.7 + 0.45 * sin(t * 2.1 - i * 0.9)), w); break; }
    case 'pineStar': { const u = pop(smooth(0.82, 1, w)); o.s = lerp(0.55, 1, u); o.yaw = step(g, t, 0.7 * w); o.roll = 0.008 * sin(t * 0.9); o.glow = lit(smooth(0.82, 0.9, w) * (1 + 0.9 * (1 - smooth(0.9, 1, w))) * (0.9 + 0.12 * sin(t * 5)), w); break; }
    // ---- cat
    case 'breathe': o.sy = 1 + 0.028 * sin(t * 1.9); break;
    case 'headLoaf': case 'lidsLoaf': case 'eyesLoaf': { const u = smooth(0, 0.7, w); o.y = lerp(-0.07, 0.03, u) + 0.012 * sin(t * 1.9); o.x = lerp(0.04, 0, u); o.pitch = lerp(-0.2, 0.04, u); o.roll = lerp(0.13, 0.06 * sin(t * 0.7), u); o.yaw = u * 0.5 * sin(t * 0.6); catEye(anim, t, w, o); break; }
    case 'headSit': case 'lidsSit': case 'eyesSit': { o.yaw = 0.55 * sin(t * 0.55) * smooth(-0.3, 0.6, sin(t * 0.31)); o.pitch = 0.05 * sin(t * 0.8); o.roll = 0.07 * sin(t * 0.43); o.y = 0.01 * sin(t * 1.9); catEye(anim, t, 1, o); o.glow = 1 / max(w, 0.05); break; }
    case 'tailLoaf': { const f = smooth(0.8, 1, sin(t * 0.8)) * sin(t * 9); o.yaw = 0.12 * sin(t * 0.9) + 0.45 * f; o.pitch = 0.12 + 0.25 * abs(f); break; }
    case 'tailSit': o.yaw = 0.35 * sin(t * 1.7); o.roll = 0.2 * sin(t * 1.7 + 0.8); break;
    // ---- broom
    case 'broomBody': o.y = 0.008 * sin(t * 24) + 0.09 * smooth(0.5, 1, w) * abs(sin(t * 5)); o.roll = lerp(0.015 * sin(t * 9), 0.09 * sin(t * 5), smooth(0.5, 1, w)); break;
    case 'broomLid': { const b = (t % 3.7) < 0.14 ? 1 : 0; o.pitch = lerp(0.62, 0.85, smooth(0.5, 1, w)) - b * 1.35; o.y = 0.008 * sin(t * 24) + 0.09 * smooth(0.5, 1, w) * abs(sin(t * 5)); o.roll = lerp(0.015 * sin(t * 9), 0.09 * sin(t * 5), smooth(0.5, 1, w)); break; }
    case 'brush': o.yaw = i * t * 7; o.y = 0.015 * abs(sin(t * 11 + i)); break;
    case 'beacon': o.yaw = t * 4.5; o.y = 0.008 * sin(t * 24) + 0.09 * smooth(0.5, 1, w) * abs(sin(t * 5)); break;
    case 'broomFlower': { w = smooth(0.5, 1, w); const u = pop(w); o.visible = w > 0.02; o.s = max(0.001, u); o.y = 0.09 * smooth(0.5, 1, w) * abs(sin(t * 5)); o.roll = 0.2 * sin(t * 5); break; }
  }
  return o;
}
const balY = t => 3.1 * BAL.lift + 0.22 * BAL.lift * sin(t * 0.7);
const balSway = (t, o) => { o.x += 0.18 * BAL.lift * sin(t * 0.5); o.yaw += 0.12 * BAL.lift * sin(t * 0.3); };
const catEye = (a, t, w, o) => { const blink = (t % 4.3) < 0.13, open = w > 0.25 && !blink, e = a[0] === 'e'; if (e) o.visible = open; else if (a[0] === 'l') o.visible = !open; };
