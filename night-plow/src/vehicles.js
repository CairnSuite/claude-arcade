// The five plows. Toy proportions, big lamps for eyes, each with its own silhouette.
import * as THREE from 'three';
import { Geo, mixHex, roundPoly } from './geo.js';
import { TAU, clamp } from './util.js';
import { paintOf } from './paint.js';

const PI = Math.PI, SNOW = '#e6eeff', TYRE = '#23232e', STEEL = '#b9c2d3', DARK = '#1d2133', CREAM = '#fff0d8', AMBER = '#ffa52e', PAINT = .11, BLADE = '#ffc93c'; // paint keeps a little of its own colour under blue moonlight

/** Work in side view: profile +x is forward, y up; extrusion runs across the vehicle. */
const side = (g, x, y, z, fn) => g.at([x, y, z, PI / 2], fn);
const slab = (g, pts, w, r = .12, b = .05, seg = 3) => side(g, 0, 0, 0, () => g.prism(roundPoly(pts, r, seg), w, b));

function driver(g, x, y, z, coat, hat, scarf, s = 1) {
  const own = g.coat; g.coat = null; g.push(x, y, z, 0, 0, 0, s); // the driver keeps their own clothes in every paint
  g.ink(coat).at([0, 0, 0], () => g.lathe([[0, 0], [.24, .02], [.25, .2], [.17, .44], [0, .5]], 9, 60)); for (const k of [-1, 1]) g.tube([[k * .2, .36, 0], [k * .27, .22, -.16], [k * .13, .2, -.36]], .065, 5);
  g.ink(scarf).at([0, .42, 0], () => g.lathe([[.08, 0], [.17, .03], [.17, .1], [.08, .13]], 9, 180)); g.at([.08, .22, .15, 0, .15], () => g.box(.1, .25, .05, .02));
  g.ink('#f3c6a0').at([0, .68, 0], () => g.ball(.19, 9, 6)); g.ink('#e79a86').at([0, .66, -.19], () => g.ball(.035, 5, 3)); g.ink(DARK); for (const k of [-1, 1]) g.at([k * .07, .71, -.175], () => g.ball(.02, 4, 3));
  g.ink(hat).at([0, .72, .01], () => g.dome(.2, .2, 9, 3)); g.ink(mixHex(hat, '#ffffff', .5)).at([0, .71, .01], () => g.lathe([[.19, 0], [.22, .02], [.22, .08], [.19, .1]], 9, 180)); g.at([0, .96, .01], () => g.ball(.075, 6, 4)); g.pop(); g.coat = own;
}
/** round headlamp with chrome rim, facing forward */
function eye(g, x, y, z, r) {
  g.push(x, y, z, 0, -PI / 2); g.ink(STEEL).lathe([[0, -.14], [r * .7, -.1], [r * 1.12, .02], [r * 1.16, .08], [r, .1]], 12, 50); g.ink('#fff1cf', 1).lathe([[r, .07], [r * .7, .11], [0, .13]], 12, 180); g.pop();
}
function tail(g, x, y, z, w = .16) { g.ink('#ff3b30', .75).at([x, y, z], () => g.box(w, .13, .06, .025)); }
function beacon(g, x, y, z, s = 1) { g.ink(DARK).at([x, y, z], () => g.cyl(.13 * s, .13 * s, .06, 10, .015)); g.ink(AMBER, 1).at([x, y + .055, z], () => g.lathe([[.1 * s, 0], [.105 * s, .1 * s], [.07 * s, .17 * s], [0, .19 * s]], 10, 180)); }

/** Curved mouldboard with ribs, chevrons and marker rods. Origin: centre of the cutting edge on the ground. */
function bladeGeo(W, H, col, o = {}) {
  const g = new Geo(); g.base = .30; H *= 1.14; const nu = 10, wing = o.wing ?? .16, alt = col === BLADE ? '#ff5a3c' : '#ffd24a', U = [], V2 = [0, .18, .36, .54, .72, .88, 1];
  for (let i = 0; i <= nu; i++) U.push(i / nu * 2 - 1);
  const f = d => (u, v) => { const a = -.55 + v * 1.45; return [u * W / 2, .06 + v * H, (.34 * H * (1 - Math.cos(a)) * -1) * (v > .5 ? 1.5 : 1) - wing * Math.abs(u) ** 3 + d]; };
  const F = f(0), B = f(.075), up = [0, 1, 0], dn = [0, -1, 0];
  g.ink(mixHex(col, '#ffffff', .1)).patch(F, U, V2, 1).ink(mixHex(col, '#7a2a10', .10)).patch(B, U, V2, -1);
  for (let i = 0; i < nu; i++) { const a = U[i], b = U[i + 1]; g.ink(mixHex(col, '#ffffff', .45), .55); { const E = d => u => { const q = f(d)(u, 1); return [q[0], q[1] + .035, q[2]]; }, e0 = E(-.03), e1 = E(.13); g.quad(e0(a), up, e0(b), up, e1(b), up, e1(a), up); const k = [0, .3, 1], lo = q => [q[0], q[1] - .11, q[2]]; g.quad(lo(e1(a)), k, e1(a), k, e1(b), k, lo(e1(b)), k); g.quad(lo(e1(a)), k, lo(e1(b)), k, e1(b), k, e1(a), k); } g.ink(STEEL).quad(F(a, 0), dn, F(b, 0), dn, B(b, 0), dn, B(a, 0), dn);
    const lift = (q, y, z) => [q[0], q[1] + y, q[2] + z], n = [0, .1, -1]; g.ink(i % 2 ? alt : DARK); g.quad(lift(F(a, .88), 0, -.008), n, lift(F(b, .88), 0, -.008), n, lift(F(b, 1), 0, -.008), n, lift(F(a, 1), 0, -.008), n); }
  for (const s of [-1, 1]) { const n = [s, 0, 0]; for (let j = 0; j < V2.length - 1; j++) g.ink(col).quad(F(s, V2[j]), n, F(s, V2[j + 1]), n, B(s, V2[j + 1]), n, B(s, V2[j]), n); }
  g.ink(STEEL); for (let i = 0; i < 4; i++) { const u0 = i / 4 * 2 - 1, u = u0 + .25, q = F(u, 0); g.at([q[0], 0, q[2] + .03, Math.atan(wing * 3 * u * u * Math.sign(u) / (W / 2))], () => g.box(W / 4 + .03, .13, .1, .025)); }
  g.ink(mixHex(col, '#20102a', .30)); for (const u of [-.62, -.2, .2, .62]) { const p = V2.map(v => { const q = B(u, v); return [q[0], q[1], q[2] + .03]; }); g.tube(p, .035, 4); } g.at([0, H * .42, .12], () => g.box(W * .7, .12, .1, .03));
  for (const s of [-1, 1]) { const q = B(s * .96, 1); g.ink('#ff7a2e').tube([[q[0], q[1] - .1, q[2]], [q[0] + s * .05, q[1] + .5, q[2]]], .02, 5); g.ink('#ffd24a', .35).at([q[0] + s * .055, q[1] + .54, q[2]], () => g.ball(.055, 6, 4)); }
  return g;
}
function wheelGeo(r, w, hub, o = {}) {
  const g = new Geo(); g.base = PAINT * .5; g.push(0, 0, 0, 0, 0, -PI / 2);
  g.ink(TYRE).at([0, -w / 2, 0], () => g.lathe([[r * .5, 0], [r * .9, 0], [r, w * .18], [r, w * .82], [r * .9, w], [r * .5, w]], 14, 30)); for (let i = 0; i < 12; i++) g.at([0, 0, 0, i / 12 * TAU], () => { for (const s of [-1, 1]) g.at([r * .99, s * w * .22 - w * .16, s * r * .1, 0, s * .35], () => g.box(.05, w * .34, r * .17, .01)); });
  for (const s of [-1, 1]) { g.push(0, s * w * .42, 0, 0, s < 0 ? PI : 0); g.ink(hub).lathe([[r * .58, 0], [r * .56, .05], [r * .4, .03], [r * .22, .06], [r * .18, .1], [0, .11]], 12, 40); g.ink(mixHex(hub, '#20102a', .45)); for (let i = 0; i < 5; i++) g.at([Math.cos(i / 5 * TAU) * r * .4, .04, Math.sin(i / 5 * TAU) * r * .4], () => g.cyl(r * .07, r * .07, .04, 5, 0)); if (o.star) { g.ink('#ffd24a').at([r * .3, .055, 0], () => g.box(r * .4, .03, r * .14, .01)); } g.pop(); }
  return g.pop();
}
/** Rubber track loop with lugs; L long, H high, W wide */
function track(g, x, z, L, H, W, hub) {
  const R = H / 2, pts = [], n = 6; for (let i = 0; i <= n; i++) { const a = -PI / 2 + i / n * PI; pts.push([L / 2 - R + Math.cos(a) * R, R + Math.sin(a) * R]); } for (let i = 0; i <= n; i++) { const a = PI / 2 + i / n * PI; pts.push([-L / 2 + R + Math.cos(a) * R, R + Math.sin(a) * R]); }
  g.ink(TYRE); side(g, x, .03, z, () => g.prism(pts, W, .04)); let per = 0; const seg = pts.map((p, i) => { const q = pts[(i + 1) % pts.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); per += l; return l; }); const N = Math.round(per / .2);
  for (let k = 0; k < N; k++) { let d = k / N * per, i = 0; while (d > seg[i]) d -= seg[i++]; const p = pts[i], q = pts[(i + 1) % pts.length], t = d / seg[i]; side(g, x, .03, z, () => g.at([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0, 0, 0, Math.atan2(q[1] - p[1], q[0] - p[0])], () => g.at([0, -.045, 0], () => g.box(.09, .06, W * .96, .015)))); }
  g.ink(mixHex(hub, '#20102a', .55)); const s = Math.sign(x); side(g, x + s * W * .5, .03, z, () => g.prism(pts.map(([a, b]) => [a * .8, R + (b - R) * .62]), .03, .01));
}
/** open cab: roof on pillars with a warm light inside */
function cab(g, o) { // z0 front, z1 back, w, y0 sill, y1 roof underside
  const { z0, z1, w, y0, y1, col, roof, lean = .1 } = o, x = w / 2 - .06, H = y1 - y0 + .08; g.ink(col);
  for (const s of [-1, 1]) for (const [z, dz] of [[z0, lean], [z1, -lean * .4]]) g.at([s * x, y0 - .06, z, 0, Math.atan(dz / H)], () => g.box(.12, H, .13, .05));
  g.at([0, y1 - .12, z0 + lean * .85], () => g.box(w - .1, .14, .1, .04)).at([0, y1 - .12, z1 - lean * .35], () => g.box(w - .1, .14, .1, .04)); for (const s of [-1, 1]) { g.at([s * x, y1 - .12, (z0 + z1) / 2 + lean * .3], () => g.box(.11, .14, z1 - z0 - .1, .04)); g.at([s * x, y0 - .08, (z0 + z1) / 2], () => g.box(.13, .12, z1 - z0, .05)); }
  g.ink('#a9d0ff', .08); g.face([[-x, y0 + .02, z0 + .01], [x, y0 + .02, z0 + .01], [x * .3, y0 + (y1 - y0) * .5, z0 + lean * .5], [-x, y0 + (y1 - y0) * .24, z0 + lean * .24]], [0, 0, -1]);
  g.ink('#ffcf8a', .7).at([0, y1 - .06, (z0 + z1) / 2], () => g.box(.34, .05, .18, .015)); g.ink('#ffb35c', .9); for (const q of [-.2, 0, .2]) g.at([q, y0 + .02, z0 + .12], () => g.box(.09, .05, .03, 0));
  const zc = (z0 + z1) / 2 + lean * .3, d = z1 - z0 + .36; g.ink(roof).at([0, y1, zc], () => { g.box(w + .16, .1, d, .05); g.at([0, .07, 0], () => g.pillow(w + .12, .2, d - .04)); });
}

const KINDS = {
  pip(g) { // rounded little pickup
    const red = '#ff5a3c', dk = '#c93c2c';
    g.ink(red); slab(g, [[-1.5, .4], [1.42, .4], [1.5, .98], [.62, 1.08], [-1.5, 1.02]], 1.4, [.12, .16, .3, .1, .14], .09, 4);
    g.ink(mixHex(red, '#ffffff', .12)); slab(g, [[.5, .95], [1.34, .92], [1.3, 1.12], [.5, 1.22]], 1.02, [.05, .1, .14, .05], .08, 3); // bonnet
    for (const s of [-1, 1]) for (const [zf, r] of [[.93, .57], [-.86, .57]]) { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI; p.push([zf + Math.cos(a) * r, .42 + Math.sin(a) * r * .98]); } p.push([zf - r, .34], [zf - r * .84, .34]); for (let i = 8; i >= 0; i--) { const a = i / 8 * PI; p.push([zf + Math.cos(a) * r * .84, .42 + Math.sin(a) * r * .84]); } p.push([zf + r * .84, .34], [zf + r, .34]); g.ink(dk); side(g, s * .73, 0, 0, () => g.prism(p, .34, .05)); } // arches
    g.ink(CREAM).at([0, .9, .04], () => g.box(1.36, .3, .98, .06)); cab(g, { z0: -.42, z1: .5, w: 1.34, y0: 1.18, y1: 1.86, col: CREAM, roof: CREAM }); driver(g, 0, .98, .14, '#3c6fa3', '#ffd24a', '#e8493f');
    g.ink(dk).at([0, .98, 1.02], () => { g.box(1.24, .1, .92, .03); for (const s of [-1, 1]) g.at([s * .6, .05, 0], () => g.box(.1, .3, .96, .04)); g.at([0, .05, .46], () => g.box(1.24, .28, .09, .04)); }); g.ink('#8b6a4c').at([0, 1.05, 1], () => g.box(1.08, .08, .8, .02)); g.ink('#b4a18c').at([-.1, 1.1, .96], () => g.dome(.44, .3, 9, 3)); g.ink('#5b7c94').at([.38, 1.42, .92, .3, .5], () => g.tube([[0, -.35, 0], [0, .35, 0]], .025, 5)); g.ink(STEEL).at([.38, 1.12, .75, .3, .5], () => g.box(.24, .3, .04, .015)); // grit and shovel
    g.ink(STEEL).at([0, .36, -1.52], () => g.box(1.5, .17, .14, .06)).at([0, .36, 1.56], () => g.box(1.42, .16, .12, .05)); g.ink(DARK).at([0, .6, -1.5], () => g.box(.66, .24, .06, .03)); g.ink(STEEL); for (let i = 0; i < 5; i++) g.at([-.22 + i * .11, .62, -1.54], () => g.box(.04, .2, .03, .01)); g.ink('#fff7e6').at([0, .56, 1.57], () => g.box(.36, .17, .03, .01));
    for (const s of [-1, 1]) { eye(g, s * .5, 1.08, -1.3, .21); tail(g, s * .58, .74, 1.53); g.ink(CREAM).at([s * .8, 1.3, -.42], () => g.box(.12, .2, .06, .025)); g.ink('#ffb347', .6).at([s * .72, .8, -1.34], () => g.ball(.055, 6, 4)); }
    g.ink(DARK).tube([[.8, .36, .2], [.82, .36, 1.3]], .05, 6); g.ink(STEEL).at([0, 2.08, .05], () => g.box(.7, .06, .18, .03)); beacon(g, 0, 2.12, .05, 1.2); g.ink(SNOW).at([.3, 2.05, .3, .3], () => g.pillow(.5, .13, .3)).at([-.42, 1.14, -.98, .2], () => g.pillow(.34, .1, .3));
    return { k: 1.17, bladeCol: BLADE, wheels: [[-.74, .42, -.93, 1], [.74, .42, -.93, 1], [-.74, .42, .86, 0], [.74, .42, .86, 0]], wr: .42, ww: .3, hub: CREAM, beacon: [0, 2.2, .05], eyes: [[-.5, 1.06, -1.45], [.5, 1.06, -1.45]], exhaust: [.82, .36, 1.4],  arms: [.45, .42, -1.4],
      spec: { id: 'pip', name: 'Pip', bladeW: 3.4, bladeH: 1.05, maxSpeed: 7.4, accel: 9, turn: 2.7, power: 1, len: 3.7, wid: 2.1, mass: 1, blower: false } };
  },
  marigold(g) { // tractor
    const y = '#ffbe2e', dk = '#d98a1e', gr = '#3f6e5a';
    g.ink(DARK).at([0, .5, -.1], () => g.box(.62, .34, 2.7, .08)); g.ink(y); slab(g, [[.05, .8], [1.62, .74], [1.7, 1.24], [1.45, 1.44], [.05, 1.52]], .8, [.05, .1, .16, .2, .05], .12, 4); g.ink(gr); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) g.at([s * .4, 1.02, -.5 - i * .24, 0, -.12], () => g.box(.03, .28, .1, .01));
    g.ink(CREAM).at([0, .84, -1.68], () => g.box(.6, .5, .08, .05)); g.ink(DARK); for (let i = 0; i < 5; i++) g.at([-.2 + i * .1, .9, -1.73], () => g.box(.045, .36, .03, .01));
    for (const s of [-1, 1]) { eye(g, s * .47, 1.22, -1.46, .21); g.ink(y); const p = []; for (let i = 0; i <= 8; i++) { const a = .1 * PI + i / 8 * PI * .85; p.push([-.86 + Math.cos(a) * .93, .8 + Math.sin(a) * .93]); } for (let i = 8; i >= 0; i--) { const a = .1 * PI + i / 8 * PI * .85; p.push([-.86 + Math.cos(a) * .83, .8 + Math.sin(a) * .83]); } side(g, s * .86, 0, 0, () => g.prism(p, .5, .04)); tail(g, s * .86, 1.42, 1.55, .2); }
    g.ink(y).at([0, .74, .72], () => g.box(1.14, .5, .92, .08)); g.ink('#7a4b38').at([0, 1.22, .92], () => g.box(.6, .12, .5, .05)).at([0, 1.28, 1.16, 0, .12], () => g.box(.6, .42, .1, .05)); driver(g, 0, 1.3, .84, '#c8434a', '#4d8f86', '#fff0d8', 1.05); g.ink(DARK).tube([[0, 1.2, .1], [0, 1.52, .36]], .03, 5).at([0, 1.55, .4, 0, .9], () => g.lathe([[.15, -.02], [.19, 0], [.15, .02]], 10, 180));
    g.ink(gr); for (const s of [-1, 1]) { g.tube([[s * .56, 1.2, .3], [s * .54, 2.36, .36]], .035, 5); g.tube([[s * .56, 1.2, 1.2], [s * .54, 2.36, 1.14]], .035, 5); } g.ink(y).at([0, 2.34, .75], () => { g.box(1.44, .13, 1.3, .06); g.at([0, .1, 0], () => g.box(1.2, .07, 1.06, .035)); }); g.ink('#ffcf8a', .5).at([0, 2.3, .75], () => g.box(.3, .04, .16, .01)); g.ink(SNOW).at([.2, 2.48, .9, .2], () => g.pillow(.8, .14, .6));
    g.ink(STEEL).at([.24, 1.42, -.95], () => g.cyl(.075, .065, .82, 8, .01)); g.ink(DARK).at([.24, 2.24, -.99, 0, -.6], () => g.box(.16, .025, .18, .01)); beacon(g, -.36, 2.5, .3, 1.1); g.ink(DARK).at([0, .5, 1.42], () => g.box(.5, .12, .5, .03));
    return { k: 1.08, bladeCol: '#f2472a', wheels: [[-.62, .43, -1.12, 1, .43, .26], [.62, .43, -1.12, 1, .43, .26], [-.86, .78, .86, 0, .78, .42], [.86, .78, .86, 0, .78, .42]], wr: .43, ww: .3, hub: '#e8573f', beacon: [-.36, 2.6, .3], eyes: [[-.47, 1.2, -1.6], [.47, 1.2, -1.6]], exhaust: [.24, 2.3, -.95],  arms: [.3, .5, -1.4],
      spec: { id: 'marigold', name: 'Marigold', bladeW: 4.1, bladeH: 1.2, maxSpeed: 5.8, accel: 6, turn: 2.2, power: 1.55, len: 3.9, wid: 2.25, mass: 1.7, blower: false } };
  },
  comet(g) { // tiny tracked pavement plow with a bubble cab
    const t = '#28a5a0', dk = '#1c6f78'; for (const s of [-1, 1]) track(g, s * .54, .08, 1.95, .52, .32, CREAM); g.ink(t); slab(g, [[-.98, .32], [.9, .32], [1.02, .72], [.74, 1.02], [-.98, 1.02]], .94, [.1, .14, .2, .16, .2], .09, 4); for (const s of [-1, 1]) g.ink(dk).at([s * .54, .57, .08], () => g.box(.4, .1, 1.7, .045));
    g.ink('#9fd8ff', .06).at([0, 1, -.1], () => g.lathe([[.52, 0], [.55, .1], [.545, .16]], 12, 180)); driver(g, 0, .86, 0, '#e8804a', '#c8434a', '#ffe08a', .92); g.ink(CREAM); for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; g.tube([[Math.cos(a) * .52, 1, -.1 + Math.sin(a) * .52], [Math.cos(a) * .55, 1.35, -.1 + Math.sin(a) * .55], [Math.cos(a) * .46, 1.7, -.1 + Math.sin(a) * .46]], .035, 5); }
    g.ink(t).at([0, 1.66, -.1], () => g.lathe([[.5, -.04], [.6, 0], [.58, .1], [.34, .26], [0, .32]], 14, 60)); beacon(g, 0, 1.95, -.1, .95); eye(g, 0, .86, -.93, .22); g.ink(DARK).tube([[-.3, .95, .75], [-.3, 1.25, .8], [-.3, 1.32, .92]], .05, 6); for (const s of [-1, 1]) tail(g, s * .32, .72, .98, .13); g.ink(SNOW).at([.12, 1.02, .66, .3], () => g.pillow(.5, .13, .36)); g.ink('#ffd24a').tube([[.34, 1, .9], [.36, 2.05, .98]], .014, 4); g.ink('#ff5a3c').at([.36, 1.95, 1.09], () => side(g, 0, 0, 0, () => g.prism([[-.12, -.09], [.12, 0], [-.12, .09]].map(q => [-q[0], q[1]]), .02, 0)));
    return { k: 1.16, bladeCol: BLADE, wheels: [[-.71, .29, -.62, 0, .17, .06], [.71, .29, -.62, 0, .17, .06], [-.71, .29, .78, 0, .17, .06], [.71, .29, .78, 0, .17, .06]], wr: .17, ww: .06, hub: CREAM, sprocket: true, beacon: [0, 2.05, -.1], eyes: [[0, .86, -1.05]], exhaust: [-.3, 1.34, .95],  arms: [.28, .4, -.9],
      spec: { id: 'comet', name: 'Comet', bladeW: 2.6, bladeH: .85, maxSpeed: 9.4, accel: 14, turn: 4.1, power: .7, len: 2.55, wid: 1.65, mass: .65, blower: false } };
  },
  whirligig(g) { // snow blower with a swan-neck chute
    const pk = '#d6457a', dk = '#8f2f66', cr = CREAM; g.ink(pk); slab(g, [[-1.5, .42], [1.1, .42], [1.18, 1], [.5, 1.12], [-1.5, 1.24]], 1.34, [.14, .1, .16, .1, .22], .1, 4); g.ink(cr).at([0, .8, .3], () => g.box(1.38, .12, 2.1, .04)); cab(g, { z0: -.72, z1: .22, w: 1.26, y0: 1.12, y1: 1.88, col: cr, roof: cr }); driver(g, 0, .96, -.2, '#4d7fb0', '#8f2f66', '#ffd24a');
    g.ink(dk).at([0, 1.16, .92], () => g.box(1.06, .32, .92, .1)); g.ink(DARK); for (let i = 0; i < 4; i++) g.at([0, 1.47, .62 + i * .2], () => g.box(.76, .03, .09, .01)); // engine
    for (const s of [-1, 1]) { for (const z of [-.72, .86]) { g.ink(dk).at([s * .7, .86, z], () => g.pillow(.36, .13, .98)); } eye(g, s * .44, 1.14, -1.1, .2); tail(g, s * .5, .86, 1.53); } g.ink(STEEL).at([-.4, 1.3, 1.1], () => g.cyl(.07, .07, .5, 7, .01)); beacon(g, .36, 2.12, .05, 1.15); g.ink(SNOW).at([-.25, 2.08, -.1, .2], () => g.pillow(.6, .13, .5));
    g.ink(dk).at([0, .3, -1.35], () => g.box(.8, .3, .7, .06)); // neck to the auger box
    return { k: 1.12, bladeCol: BLADE, blower: true, wheels: [[-.74, .44, -.72, 1], [.74, .44, -.72, 1], [-.74, .44, .86, 0], [.74, .44, .86, 0]], wr: .44, ww: .32, hub: cr, beacon: [.42, 2.2, .05], eyes: [[-.42, 1.12, -1.27], [.42, 1.12, -1.27]], exhaust: [-.4, 1.85, 1.1],  arms: [.4, .42, -1.3],
      spec: { id: 'whirligig', name: 'Whirligig', bladeW: 3.1, bladeH: 1.05, maxSpeed: 6.2, accel: 7, turn: 2.6, power: 1.3, len: 3.8, wid: 2.05, mass: 1.3, blower: true } };
  },
  dipper(g) { // piste groomer, midnight blue with its constellation on the flank
    const nb = '#3557c4', dk = '#22307c'; for (const s of [-1, 1]) track(g, s * 1.06, .12, 3.7, .92, .78, '#ffd24a'); g.ink(nb); slab(g, [[-1.9, .55], [1.5, .55], [1.75, 1.02], [1.4, 1.3], [-1.9, 1.36]], 1.5, [.16, .14, .22, .16, .2], .12, 4); g.ink(CREAM).at([0, .96, -.1], () => g.box(1.54, .1, 3.2, .03));
    for (const s of [-1, 1]) { g.ink(dk).at([s * 1.06, 1, .12], () => g.box(.86, .12, 3.5, .055)); const st = [[-1.35, .12], [-.95, .3], [-.55, .27], [-.12, .2], [.02, -.02], [.55, .02], [.6, .3]]; g.push(s * .775, 1.42, .75); g.pop(); }
    g.ink(nb).at([0, 1.3, -.42], () => g.box(1.62, .42, 1.5, .1)); cab(g, { z0: -1.12, z1: .22, w: 1.6, y0: 1.7, y1: 2.5, col: CREAM, roof: nb, lean: .22 }); driver(g, 0, 1.42, -.42, '#e8a13c', '#e6eeff', '#c8434a', 1.12); g.ink(dk).at([0, 1.32, 1.12], () => g.box(1.34, .62, 1.3, .14));
    const st = [[-.52, -.1], [-.3, .06], [-.12, .02], [.06, -.02], [.1, -.2], [.4, -.22], [.46, .04]]; for (const s of [-1, 1]) { g.push(s * .675, 1.66, 1.12, s * -PI / 2); g.ink('#9fb8ff', .25); const L = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]; for (const [a, b] of L) g.tube([[st[a][0], st[a][1], 0], [st[b][0], st[b][1], 0]], .008, 3); g.ink('#fff3c9', 1); for (const q of st) g.at([q[0], q[1], -.0], () => g.ball(.034, 5, 4)); g.pop(); }
    g.ink(STEEL).at([0, 2.76, -.5], () => g.box(1.5, .08, .12, .03)); g.ink('#fff1cf', .9); for (const x of [-.55, -.2, .2, .55]) g.at([x, 2.8, -.57], () => g.box(.2, .13, .08, .03)); beacon(g, 0, 2.7, .1, 1.35); for (const s of [-1, 1]) { eye(g, s * .5, 1.3, -1.52, .2); tail(g, s * .58, 1.12, 1.92, .2); } g.ink(DARK).at([.5, 1.9, 1.5], () => g.cyl(.08, .08, .7, 8, .01)); g.ink(SNOW).at([-.3, 1.92, 1.2, .1], () => g.pillow(.7, .16, .8)).at([.4, 2.72, .0, .2], () => g.pillow(.5, .13, .5));
    g.ink(dk).at([0, .55, 2.05], () => g.box(.5, .16, .5, .03)); g.ink('#ffd24a').at([0, .2, 2.38], () => g.box(3, .34, .34, .1)); g.ink(DARK); for (let i = 0; i < 14; i++) g.at([-1.4 + i * .215, .02, 2.52], () => g.box(.08, .22, .1, .02));
    return { bladeCol: BLADE, wheels: [[-1.47, .49, -1.25, 0, .3, .08], [1.47, .49, -1.25, 0, .3, .08], [-1.47, .49, 1.5, 0, .3, .08], [1.47, .49, 1.5, 0, .3, .08]], wr: .3, ww: .08, hub: '#ffd24a', sprocket: true, beacon: [0, 2.85, .1], eyes: [[-.5, 1.3, -1.7], [.5, 1.3, -1.7]], exhaust: [.5, 2.65, 1.5],  arms: [.55, .6, -1.6],
      spec: { id: 'dipper', name: 'Big Dipper', bladeW: 4.8, bladeH: 1.4, maxSpeed: 5.6, accel: 5.4, turn: 1.9, power: 2.3, len: 4.4, wid: 2.9, mass: 2.8, blower: false } };
  },
};
export const VEHICLE_KINDS = Object.keys(KINDS);

// Which of each truck's own colours a month paint replaces: [bodywork, arches and covers, trim, wheel hubs].
const COATS = { pip: ['#ff5a3c', '#c93c2c', CREAM, CREAM], marigold: ['#ffbe2e', '#3f6e5a', CREAM, '#e8573f'], comet: ['#28a5a0', '#1c6f78', CREAM, CREAM], whirligig: ['#d6457a', '#8f2f66', CREAM, CREAM], dipper: ['#3557c4', '#22307c', CREAM, '#ffd24a'] };
/** A Geo whose bodywork inks come out in the given paint. Lamps, glass, tyres and steel pass straight through. */
function coated(g, kind, paint) {
  if (paint.id === 'factory') return g;
  const [body, dark, trim, hub] = COATS[kind], to = paint.swatch, m = new Map([[body, to[0]], [dark, paint.dark], [trim, to[1]], [hub, to[1]]]);
  m.set(mixHex(body, '#ffffff', .12), mixHex(to[0], '#ffffff', .12)); m.set(mixHex(hub, '#20102a', .55), mixHex(to[1], '#20102a', .55)); // bonnet, track sides
  g.coat = m; const ink = g.ink; g.ink = function (hex, glow) { return ink.call(this, (!glow && this.coat?.get(hex)) || hex, glow); };
  return g;
}

/** Auger box for the snow blower; the spiral itself is a spinning part. */
function augerBox(W, H, col) {
  const g = new Geo(); g.base = PAINT;
  const f = o => (u, v) => { const a = -PI / 2 + v * PI * .98, r = H * .5 + o; return [u * W / 2, .05 + r + Math.sin(a) * r - o, Math.cos(a) * r * .95]; }, V = [0, .17, .33, .5, .67, .83, 1];
  g.ink(mixHex(col, '#20102a', .35)).patch(f(-.03), [-1, 1], V, 1).ink(col).patch(f(.04), [-1, 1], V, -1); for (const s of [-1, 1]) { g.at([s * W / 2, .02, -.02], () => g.box(.07, H + .06, H * .98, .03)); g.ink('#ff7a2e').tube([[s * W / 2, H, 0], [s * (W / 2 + .05), H + .55, 0]], .02, 5); g.ink('#ffd24a', .35).at([s * (W / 2 + .055), H + .6, 0], () => g.ball(.055, 6, 4)); g.ink(col); }
  g.ink(STEEL).at([0, .02, .1], () => g.box(W, .06, .3, .02)); for (let i = 0; i < 8; i++) { g.ink(i % 2 ? '#ffd24a' : DARK).at([(i - 3.5) * W / 8, H + .03, -.06], () => g.box(W / 8, .07, .1, .02)); }
  return g;
}
function augerGeo(W, r) {
  const g = new Geo(); g.base = PAINT; g.ink(STEEL).at([-W / 2, 0, 0, 0, 0, -PI / 2], () => g.cyl(.06, .06, W, 7, 0)); g.ink('#ffd24a'); for (const s of [-1, 1]) { const N = 26, P = []; for (let i = 0; i <= N; i++) { const a = i / N * TAU * 2 * s, x = s * (.04 + i / N * (W / 2 - .08)); P.push([x, a]); }
    for (let i = 0; i < N; i++) { const [x0, a0] = P[i], [x1, a1] = P[i + 1], q = (x, a, R) => [x, Math.cos(a) * R, Math.sin(a) * R], n = [-s, 0, 0], m = [s, 0, 0]; g.quad(q(x0, a0, .06), n, q(x0, a0, r), n, q(x1, a1, r), n, q(x1, a1, .06), n); g.quad(q(x0 + .025 * s, a0, .06), m, q(x0 + .025 * s, a0, r), m, q(x1 + .025 * s, a1, r), m, q(x1 + .025 * s, a1, .06), m); } }
  return g;
}

/**
 * makeVehicle('pip', R, mat, 'crocus') -> { group, body, blade, wheels, beacon, headlights, exhaust, spec, chute? }
 * wheels[i].userData = { r, fixed }. Spin with rotation.x (order YXZ); fixed ones do not steer.
 */
export function makeVehicle(kind, R, mat = R.makeMaterial({}), paintId = 'factory') {
  const paint = paintOf(paintId), g = coated(new Geo(), kind, paint); g.base = PAINT; const d = KINDS[kind](g), hub = paint.id === 'factory' ? d.hub : paint.swatch[1], bladeCol = paint.blade || d.bladeCol, group = new THREE.Group(), S = d.spec, bz = -(S.len / 2 + .28), mesh = q => { const m = new THREE.Mesh(q.build(), mat); m.castShadow = m.receiveShadow = true; return m; };
  g.ink(DARK); for (const s of [-1, 1]) g.tube([[s * d.arms[0], d.arms[1], d.arms[2]], [s * d.arms[0] * .8, .34, (bz + .16) / (d.k || 1)]], .06, 6); g.ink(STEEL).tube([[0, d.arms[1] + .2, d.arms[2] + .05], [0, .5, (bz + .18) / (d.k || 1)]], .045, 6);
  const K = d.k || 1, rig = new THREE.Group(); rig.scale.setScalar(K); group.add(rig); const body = mesh(g); rig.add(body); let blade, chute = null; const wheels = [];
  if (d.blower) {
    blade = mesh(augerBox(S.bladeW, S.bladeH, bladeCol)); const a = mesh(augerGeo(S.bladeW - .16, S.bladeH * .42)); a.position.set(0, S.bladeH * .5 + .05, -.08); a.userData = { r: .3, fixed: true }; a.rotation.order = 'YXZ'; blade.add(a); wheels.push(a);
    const c = coated(new Geo(), kind, paint), p = []; c.base = PAINT; c.ink(DARK).cyl(.26, .26, .12, 10, .02); for (let i = 0; i <= 7; i++) { const t = i / 7; p.push([0, .06 + 1.3 * Math.sin(t * 1.5), -.62 * t * t]); } c.ink(bladeCol).tube(p, t => .22 - .05 * t, 9); c.ink(CREAM).at([0, .42, -.03], () => c.lathe([[.2, 0], [.235, .02], [.235, .1], [.2, .12]], 10, 40)); c.ink(bladeCol).at([0, 1.32, -.72, 0, -.35], () => c.box(.36, .06, .42, .025)); chute = mesh(c); chute.position.set(.25, S.bladeH - .02, .28); chute.rotation.y = -.5; chute.userData.mouth = new THREE.Vector3(0, 1.3, -.7); blade.add(chute);
  } else blade = mesh(bladeGeo(S.bladeW, S.bladeH, bladeCol, { wing: S.bladeW * .065 }));
  blade.position.z = bz; group.add(blade);
  const cache = new Map(); for (const [x, y, z, steer, r = d.wr, w = d.ww] of d.wheels) { const k = r + '_' + w; let q = cache.get(k); if (!q) cache.set(k, q = wheelGeo(r, w, hub).build()); const m = new THREE.Mesh(q, mat); m.castShadow = !d.sprocket; m.receiveShadow = true; m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.userData = { r: r * K, fixed: !steer }; rig.add(m); wheels.push(m); }
  const v = a => new THREE.Vector3(...a).multiplyScalar(K);
  return { group, body, blade, wheels, chute, beacon: v(d.beacon), headlights: d.eyes.map(v), exhaust: v(d.exhaust), bladeZ: bz, spec: S };
}
export const VEHICLES = VEHICLE_KINDS.map(k => KINDS[k](new Geo()).spec);
