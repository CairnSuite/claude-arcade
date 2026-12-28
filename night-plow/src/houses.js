// Homes and landmarks: storybook buildings that sleep under thick roof snow and shiver awake.
import * as THREE from 'three';
import { Geo, Parts, Sleeper, lin, mixHex, trs } from './geo.js';
import { clamp, lerp, smoothstep, noise2, TAU } from './util.js';

const PI = Math.PI, SNOW = '#e6eeff', SNOWB = '#a9bdf0', TRIM = '#f1e6d2', GLASS = lin('#26355a'), WARM = ['#ffc368', '#ffb858', '#ffd08a', '#ffbf74'].map(lin), DARK = '#1b2038';

/** A building being put together. All coordinates are local, the front faces -z. */
class Build {
  constructor(rng) {
    this.rng = rng; this.g = new Geo(); this.g.shade = (x, y) => .74 + .26 * smoothstep(-.2, 2.6, y);
    this.wins = []; this.views = []; this.cast = {}; this.caps = []; this.foot = []; this.doors = []; this.peeks = []; this.porches = []; this.tick = []; this.smoke = null; this.glowLamp = null; this.onWake = null; this.seed = rng() * 99;
  }
  /** window with its bottom centre at x,y,z; ry turns it to face another wall */
  win(x, y, z, ry, w, h, o = {}) {
    const g = this.g, trim = o.trim || TRIM, me = this.wins.length; g.push(x, y, z, ry); if (!o.round) this.views.push({ me, m: g.m.clone(), w, h });
    if (o.round) { // porthole
      g.ink(trim).at([0, h / 2, 0, 0, -PI / 2], () => g.lathe([[w / 2, 0], [w / 2 + .1, .02], [w / 2 + .1, .1], [w / 2, .12]], 14));
      this.pane(o, () => { const n = [0, 0, -1], c = [0, h / 2, -.05]; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, b = (i + 1) / 14 * TAU; g.tri(c, n, [Math.cos(a) * w / 2, h / 2 + Math.sin(a) * w / 2, -.05], n, [Math.cos(b) * w / 2, h / 2 + Math.sin(b) * w / 2, -.05], n); } });
      g.ink(trim).at([0, 0, -.07], () => g.box(.05, h, .04, 0)).at([0, h / 2 - .025, -.07], () => g.box(w, .05, .04, 0)); g.pop(); return;
    }
    const arch = o.arch ? h * .28 : 0, n = [0, 0, -1];
    if (arch) g.ink(trim).at([0, -.08, -.02], () => g.prism(archPts(w + .18, h + .17, arch + .04), .12, .025));
    else g.ink(trim).at([0, -.08, -.02], () => g.box(w + .18, h + .16, .12, .025));
    const zp = -.09;
    this.pane(o, () => {
      if (arch) { const p = archPts(w, h, arch); g.ink('#ffffff'); for (let i = 1; i < p.length - 1; i++) g.tri([p[0][0], p[0][1], zp], n, [p[i][0], p[i][1], zp], n, [p[i + 1][0], p[i + 1][1], zp], n); }
      else { g.ink('#ffffff'); g.face([[-w / 2, 0, zp], [w / 2, 0, zp], [w / 2, h, zp], [-w / 2, h, zp]], n); }
      if (!o.plain) for (const s of [-1, 1]) { g.ink('#c98a63'); const e = w * .5, q = zp - .006, t = h - arch * .8; g.face([[s * e, 0, q], [s * e, t, q], [s * e * .12, t, q]], n); }
    });
    g.ink(trim); if (!o.plain || o.bars) {
      g.at([0, 0, zp - .015], () => g.box(.045, h - .02, .04, 0));
      const k = o.bars || (h > 1.25 ? 2 : 1); for (let i = 1; i <= k; i++) g.at([0, h * i / (k + 1) - .02, zp - .015], () => g.box(w, .045, .04, 0));
      if (o.cols) for (let i = 1; i < o.cols; i++) g.at([w * (i / o.cols - .5), 0, zp - .015], () => g.box(.045, h - .02, .04, 0));
    }
    g.at([0, -.15, -.08], () => g.box(w + .3, .08, .24, .02));
    g.ink(SNOW).at([0, -.08, -.1], () => g.box(w + .26, .09, .2, .045));
    if (o.shut) for (const s of [-1, 1]) {
      g.ink(o.shut).at([s * (w * .73 + .1), -.05, -.03], () => g.box(w * .42, h + .1, .07, .02));
      g.ink(mixHex(o.shut, '#ffffff', .18)); for (const q of [.14, .56]) g.at([s * (w * .73 + .1), h * q, -.06], () => g.box(w * .26, h * .3, .03, .01));
    }
    if (o.box) {
      g.ink('#7a4b38').at([0, -.4, -.2], () => g.box(w + .1, .26, .28, .04));
      g.ink(SNOW).at([0, -.2, -.2], () => g.box(w + .06, .16, .3, .08));
      g.ink('#4f7a4f'); for (let i = 0; i < 4; i++) g.at([(i - 1.5) * w * .26, -.2, -.33], () => g.ball(.075, 5, 3));
      g.ink('#c8434a'); for (let i = 0; i < 3; i++) g.at([(i - 1) * w * .3, -.19, -.37], () => g.ball(.045, 5, 3));
    }
    g.pop();
  }
  pane(o, fn) {
    const part = this.g.part('win' + this.wins.length, fn);
    this.wins.push({ part, lit: o.lit ?? this.rng() < .78, on: o.on ? lin(o.on) : WARM[this.rng() * WARM.length | 0], ember: o.ember || 0, off: o.off ? lin(o.off) : GLASS, k: -1 });
  }
  door(x, y, z, ry, col, o = {}) {
    const g = this.g, w = o.w || .92, h = o.h || 1.75; g.push(x, y, z, ry);
    g.ink(TRIM).at([0, 0, -.02], () => o.arch ? g.prism(archPts(w + .26, h + .15, .42), .14, .03) : g.box(w + .26, h + .15, .14, .03));
    g.ink('#5a3324').at([0, 0, -.045], () => g.box(w, h, .1, 0));
    const part = g.part('door' + this.doors.length, () => {
      g.ink(col).at([0, .02, -.09], () => o.arch ? g.prism(archPts(w, h - .02, .36), .08, .02) : g.box(w, h - .02, .08, .02));
      g.ink(mixHex(col, '#000000', .22)); for (const [px, py, ph] of [[-.2, .18, .5], [.2, .18, .5]]) g.at([px * w / .92, py, -.135], () => g.box(w * .3, ph, .03, .012));
      g.ink('#ffcf87', .12).at([0, h * .62, -.135], () => g.box(w * .5, h * .2, .03, .01));
      g.ink('#e5b65a').at([w * .37, h * .46, -.17], () => g.ball(.05, 6, 4));
      if (o.wreath !== false) {
        const c = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; c.push([Math.cos(a) * .2, h * .7 + Math.sin(a) * .2, -.2]); }
        g.ink('#3f6e4c').tube(c, .075, 5, true); g.ink('#d2414a').at([0, h * .7 - .2, -.27], () => g.ball(.065, 5, 3)); for (const s of [-1, 1]) g.at([s * .08, h * .7 - .24, -.25, 0, 0, s * .6], () => g.box(.12, .08, .04, .02));
      }
    });
    const m = new THREE.Matrix4().copy(g.m).multiply(trs(new THREE.Matrix4(), -w / 2, 0, -.09));
    this.doors.push({ part, m, inv: m.clone().invert(), k: 0 });
    const n = o.steps ?? 2; // steps go down from y
    for (let i = 0; i < n; i++) { const sh = y * (n - i) / n; g.ink('#8d8791').at([0, -y, -.32 - i * .3], () => g.box(w + .5 + i * .1, sh, .42, .03)); g.ink(SNOW).at([0, -y + sh - .01, -.32 - i * .3], () => g.box(w + .44 + i * .1, .09, .4, .045)); }
    if (o.hood) {
      g.ink(o.hood).at([0, h + .22, -.4], () => g.prism([[-w / 2 - .32, 0], [0, .42], [w / 2 + .32, 0], [w / 2 + .32, .1], [0, .52], [-w / 2 - .32, .1]].reverse(), .84, .02));
      g.ink(TRIM); for (const s of [-1, 1]) g.tube([[s * (w / 2 + .16), h - .25, -.04], [s * (w / 2 + .16), h + .1, -.3], [s * (w / 2 + .16), h + .28, -.62]], .04, 5);
      this.cap({ x0: -w / 2 - .34, x1: w / 2 + .34, z0: -.84, z1: -.02, f: X => h + .74 - Math.abs(X) * .8, T: .2, e: .16, sx: [], sz: [], ice: 0 });
    }
    g.pop();
    if (o.lamp !== false) this.lantern(x + Math.cos(ry) * (w / 2 + .38) * (o.lside || 1), y + h * .78, z, ry);
    return this;
  }
  lantern(x, y, z, ry) {
    const g = this.g; g.push(x, y, z, ry);
    g.ink(DARK).at([0, .1, -.08], () => g.box(.06, .06, .2, 0)); g.at([0, .16, -.2], () => g.cyl(.12, .03, .12, 6, 0)); g.at([0, -.14, -.2], () => g.cyl(.07, .1, .04, 6, 0));
    const part = g.part('porch' + this.porches.length, () => { g.ink('#ffffff').at([0, -.1, -.2], () => g.cyl(.075, .1, .26, 6, 0)); });
    g.pop(); this.porches.push({ part, x: x - Math.sin(ry) * .4, y, z: z - Math.cos(ry) * .4, k: 0 });
  }
  /** Thick rounded snow over a roof height function f(x,z), cut into chunks at sx / sz. */
  cap({ x0, x1, z0, z1, f, T = .5, e = .5, sx = [0], sz = [], ice = 3, drop = .09, soft = 0 }) {
    const g = this.g, X = [x0, ...sx, x1], Z = [z0, ...sz, z1], s = this.seed, off = [0, .025, .1, .24].map(q => q / .34 * e);
    const prof = d => { const q = clamp(d / e); return Math.sqrt(1 - (1 - q) * (1 - q)); };
    const F = (x, z) => { const a = prof(Math.min(x - x0, x1 - x)), b = prof(Math.min(z - z0, z1 - z)), k = a * b; return [x, f(x, z) - soft * Math.exp(-x * x * 9) + T * k * (.8 + .42 * noise2(x * .9 + s, z * .9 + s)) - drop * (1 - Math.min(a, b)), z]; };
    const samp = (a, b, ea, eb) => { const L = b - a, r = [], n = Math.max(2, Math.ceil(L / .75)); if (ea) r.push(...off.map(q => a + Math.min(q, L * .45))); else r.push(a);
      const A = ea ? a + Math.min(e, L * .5) : a, B = eb ? b - Math.min(e, L * .5) : b; for (let i = ea ? 0 : 1; i < n; i++) r.push(lerp(A, B, i / n)); r.push(B); if (eb) for (const q of off.slice().reverse()) r.push(b - Math.min(q, L * .45)); else if (B !== b) r.push(b);
      return r.sort((p, q) => p - q).filter((v, i, A2) => !i || v - A2[i - 1] > 1e-4); };
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
      const xa = X[i], xb = X[i + 1], za = Z[j], zb = Z[j + 1], U = samp(xa, xb, !i, i === X.length - 2), V = samp(za, zb, !j, j === Z.length - 2);
      const part = g.part('cap' + this.caps.length, () => {
        g.ink(SNOW).patch(F, U, V, -1);
        const skirt = (P, n) => { for (let k = 0; k < P.length - 1; k++) { const a = P[k], b = P[k + 1]; g.quad(a, n, b, n, [b[0], f(b[0], b[2]) - .02, b[2]], n, [a[0], f(a[0], a[2]) - .02, a[2]], n); } };
        g.ink('#c5d3fb'); if (i) skirt(V.map(z => F(xa, z)), [-1, 0, 0]); if (i < X.length - 2) skirt(V.map(z => F(xb, z)), [1, 0, 0]); if (j) skirt(U.map(x => F(x, za)), [0, 0, -1]); if (j < Z.length - 2) skirt(U.map(x => F(x, zb)), [0, 0, 1]);
        g.ink(SNOWB).face([[xa, za], [xb, za], [xb, zb], [xa, zb]].map(([x, z]) => [x, f(x, z) - .1, z]), [0, -1, 0]);
        g.ink('#bcd6ff', .06); for (let k = 0; k < ice; k++) { const side = !i ? xa : i === X.length - 2 ? xb : null; if (side === null) break; const z = lerp(za, zb, .1 + .8 * this.rng()), L = .16 + this.rng() * .34; g.at([side + (i ? -.05 : .05), f(side, z) - .04 - L, z], () => g.lathe([[0, 0], [.045, L]], 4, 180)); }
      });
      const c = new THREE.Vector3((xa + xb) / 2, f((xa + xb) / 2, (za + zb) / 2) + T * .4, (za + zb) / 2).applyMatrix4(g.m), mx = (xa + xb) / 2, mz = (za + zb) / 2, gx = (f(mx + .2, mz) - f(mx - .2, mz)) / .4, gz = (f(mx, mz + .2) - f(mx, mz - .2)) / .4, sl = Math.hypot(gx, gz);
      let d = null, run = 1; if (sl > .12) { const ux = -gx / sl, uz = -gz / sl, tx = Math.abs(ux) < .05 ? 9 : ((ux > 0 ? x1 : x0) - mx) / ux, tz = Math.abs(uz) < .05 ? 9 : ((uz > 0 ? z1 : z0) - mz) / uz, q = Math.min(tx, tz); d = new THREE.Vector3(ux, -sl, uz).transformDirection(g.m); run = q * Math.hypot(1, sl); } // which way it slides, and how far to the eave
      this.caps.push({ part, c, d, run, vol: Math.min((xb - xa) * (zb - za) * T * .32, .7) });
    }
  }
  /** Gable body and roof. Ridge runs along z, or along x when axis is 'x'. */
  gable({ x = 0, z = 0, w, d, y, rise, y0 = 0, wall, roof, over = .42, end = .35, th = .16, axis = 'z', T = .6, cuts = 3, body = true, trim = TRIM, rows = 5, rakes = true }) {
    const g = this.g, sl = rise / (w / 2), W = w / 2 + over, tv = th * Math.hypot(1, sl), top = y + rise + tv, L = d + 2 * end; g.push(x, y0, z, axis === 'x' ? PI / 2 : 0);
    if (body) {
      g.ink(wall).prism([[-w / 2, 0], [w / 2, 0], [w / 2, y], [0, y + rise], [-w / 2, y]], d, .05);
      g.ink(mixHex(trim, wall, .15)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.at([a * (w / 2 - .06), 0, b * (d / 2 - .06)], () => g.box(.2, y, .2, .03));
      g.ink('#77717f').at([0, 0, 0], () => g.box(w + .14, .28, d + .14, .05));
    }
    g.ink(mixHex(roof, '#000000', .3)).prism([[-W, y - sl * over], [0, y + rise], [W, y - sl * over], [W, y - sl * over + tv], [0, top], [-W, y - sl * over + tv]], L - .02, .02);
    const len = W * Math.hypot(1, sl), a = Math.atan(sl);
    for (const s of [-1, 1]) for (let i = 0; i < rows; i++) { // shingle courses
      const q = (i + .5) / rows * W; g.ink(mixHex(roof, Math.sin(i * 7.3 + g.count * .01) * .5 + .5 < .5 ? '#ffffff' : '#201830', .015 + this.rng() * .05)).at([s * q, top - sl * q - .035, 0, 0, 0, -s * a, 1], () => g.at([0, 0, 0, 0, 0, -s * .045], () => g.box(len / rows + .09, .075, L + .04, .025)));
    }
    g.ink(mixHex(roof, '#ffffff', .16)).at([0, top - .06, 0], () => g.box(.24, .14, L + .06, .05));
    g.ink(SNOW); for (const s of [-1, 1]) g.at([s * (W - .2), top - sl * (W - .2) - .02, 0, 0, 0, -s * a], () => g.box(.34, .17, L - .1, .08)); // a lip that stays at the eaves
    if (rakes) for (const e of [-1, 1]) for (const s of [-1, 1]) g.ink(trim).at([s * W / 2, y + rise - sl * W / 2 + tv * .3, e * (L / 2 + .02), 0, 0, -s * a], () => g.box(len + .04, .2, .08, .025));
    const zs = []; for (let i = 1; i < cuts; i++) zs.push(lerp(-L / 2, L / 2, i / cuts) + (this.rng() - .5) * .4);
    this.cap({ x0: -W - .06, x1: W + .06, z0: -L / 2 - .08, z1: L / 2 + .08, f: X => top + .05 - sl * (Math.sqrt(X * X + .09) - .16), T: T * Math.hypot(1, sl * .4), sx: [0], sz: zs });
    g.pop();
  }
  chimney(x, y, z, h, o = {}) {
    const g = this.g, c = o.col || '#a4594a', w = o.w || .62; g.push(x, y, z);
    g.ink(c).box(w, h, w * .9, .04); g.ink(mixHex(c, '#ffffff', .2)); for (let i = 0; i < 5; i++) g.at([(i % 2 ? .1 : -.12) * w, h * (.35 + i * .12), (i % 2 ? 1 : -1) * w * .45], () => g.box(w * .36, .1, .05, .015));
    g.ink(mixHex(c, '#201020', .3)).at([0, h - .02, 0], () => g.box(w + .16, .14, w * .9 + .16, .03));
    g.ink('#c98a63').at([0, h + .1, 0], () => g.cyl(.17, .14, .28, 8, .02));
    g.ink(SNOW).at([-w * .16, h + .1, 0], () => g.box(w * .72, .16, w * .9 + .1, .08)); g.pop();
    this.smoke = { x, y: y + h + .45, z };
  }
  /** a shy silhouette that pops up behind a window */
  peek(x, y, z, ry, w, h) {
    const g = this.g, n = [0, 0, -1], q = -.1; g.push(x, y, z, ry);
    const part = g.part('peek' + this.peeks.length, () => { g.ink('#3a1f2c'); const disc = (cx, cy, r, sy = 1, a0 = 0, a1 = TAU) => { for (let i = 0; i < 10; i++) { const a = lerp(a0, a1, i / 10), b = lerp(a0, a1, (i + 1) / 10); g.tri([cx, cy, q], n, [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy, q], n, [cx + Math.cos(b) * r, cy + Math.sin(b) * r * sy, q], n); } };
      disc(0, h * .46, w * .17, 1.05); disc(0, 0, w * .3, h * .9 / w * .8, 0, PI); disc(-.0, h * .62, w * .07); g.face([[w * .16, h * .12, q], [w * .26, h * .1, q], [w * .4, h * .5, q], [w * .33, h * .54, q]], n); });
    const m = g.m.clone(); g.pop(); this.peeks.push({ part, m, inv: m.clone().invert() });
  }
  /** Who lives here: flat silhouettes one metre tall, parked at the origin until a window needs them. */
  actors() {
    const g = this.g, n = [0, 0, -1], q = -.101, S = '#40202e'; const disc = (cx, cy, r, sy = 1, a0 = 0, a1 = TAU, k = 10) => { for (let i = 0; i < k; i++) { const a = lerp(a0, a1, i / k), b = lerp(a0, a1, (i + 1) / k); g.tri([cx, cy, q], n, [cx + Math.cos(a) * r, cy + Math.sin(a) * r * sy, q], n, [cx + Math.cos(b) * r, cy + Math.sin(b) * r * sy, q], n); } }, face = p => g.face(p.map(([x, y]) => [x, y, q]), n), put = (k, fn) => { this.cast[k] = g.part('cast_' + k, () => { g.ink(S); fn(); }); };
    put('cat', () => { disc(0, 0, .25, 1.75, 0, PI); disc(0, .52, .19, .88); face([[-.18, .54], [-.17, .82], [-.03, .67]]); face([[.03, .67], [.17, .82], [.18, .54]]); });
    put('tail', () => { for (let i = 0; i < 7; i++) { const p = t => [Math.sin(t * 2.6) * .2, t * .62], [ax, ay] = p(i / 7), [bx, by] = p((i + 1) / 7), w = .05; face([[ax - w, ay], [ax + w, ay], [bx + w, by], [bx - w, by]]); } });
    put('nap', () => { disc(0, 0, .34, 1.1, 0, PI); disc(0, .5, .2, 1.02); face([[-.21, .56], [.21, .56], [.2, .84], [.06, .92]]); face([[.06, .92], [.2, .84], [.37, .66], [.33, .62]]); disc(.37, .6, .06); });
    put('dog', () => { disc(0, 0, .3, 1.2, 0, PI); disc(0, .5, .21, .85); disc(-.2, .44, .08, 2.1); disc(.2, .44, .08, 2.1); disc(0, .42, .11, .8); });
    put('kid', () => { disc(0, 0, .26, 1.1, 0, PI); disc(0, .46, .19); for (const s of [-1, 1]) { disc(s * .23, .52, .08); face([[s * .16, .16], [s * .24, .12], [s * .38, .66], [s * .3, .7]].sort(() => 0)); } disc(0, .66, .07); });
  }
  mailbox(x, z, col) {
    const g = this.g; g.push(x, 0, z, .15); g.ink('#6b4a3c').box(.1, .85, .1, .02);
    g.ink(col).at([0, .85, 0, 0], () => g.prism(archPts(.28, .32, .14), .5, .03)); g.ink('#d2414a').at([.17, 1, .05], () => g.box(.03, .22, .06, 0)); g.ink(SNOW).at([0, 1.13, 0], () => g.box(.3, .12, .5, .06)); g.pop();
  }
  bush(x, z, r) { const g = this.g; g.ink('#3d5f4f').at([x, r * .45, z], () => g.ball(r, 8, 5, .85)); g.ink(SNOW).at([x, r * .62, z], () => g.dome(r * .98, r * .62, 9, 3)); }
}
function archPts(w, h, r) { const p = [[-w / 2, 0], [w / 2, 0], [w / 2, h - r]]; for (let i = 1; i < 6; i++) { const a = i / 6 * PI; p.push([Math.cos(a) * w / 2, h - r + Math.sin(a) * r]); } p.push([-w / 2, h - r]); return p; }

const PAL = [
  ['#8ba58c', '#7c4f4d', '#c8553d', '#54705f'], ['#cf938b', '#46557a', '#2f6f73', '#7c4a55'], ['#dcae5c', '#6a4540', '#3c5a7a', '#8a5a3a'], ['#6d9fa3', '#8a4d3b', '#e0b04c', '#3f6d74'],
  ['#a95c4b', '#3f4a5e', '#e8d6b0', '#33483f'], ['#ead5a6', '#96543f', '#4a7a6a', '#b0654c'], ['#7388b3', '#5a4a56', '#dd7d4d', '#46587f'], ['#b3a0bd', '#4d5f7e', '#d9a441', '#6d5c80'],
];

const HOMES = {
  saltbox(b, P) { // two storeys in front, long roof sweeping down behind
    const g = b.g, w = 6, zf = -2.3, zr = -.7, zb = 2.9, yf = 4, yr = 5.7, yb = 1.9, [wall, roof, door, shut] = P;
    g.ink(wall).at([0, 0, 0, -PI / 2], () => g.prism([[zf, 0], [zb, 0], [zb, yb], [zr, yr], [zf, yf]], w, .05));
    g.ink('#77717f').at([0, 0, .3], () => g.box(w + .14, .28, 5.34, .05));
    g.ink(TRIM); for (const x of [-1, 1]) g.at([x * (w / 2 - .06), 0, zf + .05], () => g.box(.2, yf, .2, .03));
    const s1 = (yr - yf) / (zr - zf), s2 = (yr - yb) / (zb - zr), R = z => z < zr ? yr - (zr - z) * s1 : yr - (z - zr) * s2, zA = zf - .42, zB = zb + .4, L = w + .7;
    for (const [z0, z1, n, s] of [[zA, zr, 3, s1], [zr, zB, 6, s2]]) {
      const len = Math.hypot(z1 - z0, s * (z1 - z0)), a = Math.atan(s) * (z1 === zr ? -1 : 1);
      g.ink(mixHex(roof, '#000000', .3)).at([0, (R(z0) + R(z1)) / 2, (z0 + z1) / 2, 0, a], () => g.box(L, .16, len + .06, .03));
      for (let i = 0; i < n; i++) { const z = lerp(z0, z1, (i + .5) / n); g.ink(mixHex(roof, Math.sin(i * 7.3 + g.count * .01) * .5 + .5 < .5 ? '#ffffff' : '#201830', .015 + b.rng() * .05)).at([0, R(z) + .15, z, 0, a - Math.sign(a) * -.04], () => g.box(L + .04, .075, len / n + .1, .025)); }
      g.ink(TRIM); for (const x of [-1, 1]) g.at([x * (L / 2 + .02), (R(z0) + R(z1)) / 2 - .03, (z0 + z1) / 2, 0, a], () => g.box(.08, .2, len + .06, .025));
    }
    b.cap({ x0: -L / 2 - .08, x1: L / 2 + .08, z0: zA - .06, z1: zB + .06, f: (x, z) => Math.min(yr - (zr - z) * s1, yr - (z - zr) * s2) + .24, T: .62, sx: [-1, 1.1], sz: [zr, 1.2], ice: 2 });
    b.door(0, .32, zf, 0, door, { hood: roof }); for (const x of [-1.95, 1.95]) b.win(x, .95, zf, 0, .85, 1.1, { shut, box: x < 0 });
    for (const x of [-1.95, 0, 1.95]) b.win(x, 2.65, zf, 0, .8, .95, { shut: x ? shut : null }); b.peek(1.95, 2.65, zf, 0, .8, .95);
    for (const s of [-1, 1]) { b.win(s * w / 2, 1, 0, -s * PI / 2, .8, 1.05); b.win(s * w / 2, 2.8, -.9, -s * PI / 2, .7, .85); }
    for (const x of [-1.6, 1.4]) b.win(x, .75, zb, PI, .95, .8); b.chimney(0, 5, -.35, 1.7, { w: .85 });
    b.foot.push({ x: 0, z: .3, hw: w / 2, hd: 2.6 }); b.bush(-2.7, zf - .5, .42); b.bush(2.6, zf - .5, .5);
  },
  tall(b, P) { // three storeys, one room wide
    const g = b.g, [wall, roof, door, shut] = P; b.gable({ w: 4, d: 4.6, y: 5.6, rise: 2.5, wall, roof, over: .36, end: .32, cuts: 3, rows: 5 });
    g.ink(mixHex(wall, TRIM, .75)); for (const y of [2.55, 4.75]) g.at([0, y, 0], () => g.box(4.14, .14, 4.74, .04));
    b.door(-.85, .5, -2.3, 0, door, { hood: roof, steps: 3 }); b.win(.95, 1, -2.3, 0, .95, 1.15, { shut, box: true });
    for (const x of [-.9, .9]) b.win(x, 3.1, -2.3, 0, .75, 1.15, { shut }); b.win(0, 5.15, -2.3, 0, .95, 1.2, { arch: true }); b.win(0, 6.95, -2.3, 0, .5, .5, { round: true, lit: false }); b.peek(0, 5.15, -2.3, 0, .95, 1.1);
    for (const s of [-1, 1]) for (const y of [1, 3.1]) b.win(s * 2, y, -.5, -s * PI / 2, .75, 1.05); for (const y of [1, 3.1, 5]) b.win(y === 5 ? 0 : -.7, y, 2.3, PI, .8, 1);
    b.chimney(1.25, 6.1, 1.1, 2); b.foot.push({ x: 0, z: 0, hw: 2, hd: 2.3 }); b.bush(1.7, -2.8, .4);
  },
  aframe(b, P) { // roof to the ground, glass gable
    const g = b.g, [wall, roof, door] = P, w = 5.4, H = 5.9, d = 5; b.gable({ w, d, y: .35, rise: H - .35, wall: mixHex(wall, '#7a4b38', .35), roof, over: .22, end: .55, cuts: 3, rows: 8, T: .42 });
    const wood = '#b57f55'; g.ink(wood); for (const e of [-1, 1]) for (const s of [-1, 1]) { const L = Math.hypot(w / 2, H - .35); g.at([s * w / 4, H / 2 + .2, e * (d / 2 + .6), 0, 0, -s * Math.atan((H - .35) / (w / 2))], () => g.at([0, 0, 0], () => g.box(L + .9, .2, .12, .03))); }
    b.door(0, .5, -d / 2, 0, door, { steps: 2, lside: 1 }); for (const s of [-1, 1]) b.win(s * 1.35, .9, -d / 2, 0, .85, 1.1, { plain: true, bars: 1 });
    b.win(0, 2.75, -d / 2, 0, 1.75, 1.05, { plain: true, bars: 1, cols: 3, lit: true }); b.win(0, 4.15, -d / 2, 0, .75, .75, { round: true, lit: true }); b.peek(-.45, 2.75, -d / 2, 0, .8, .9);
    g.ink(wood).at([0, 2.42, -d / 2 - .3], () => g.box(2.9, .12, .7, .03)); for (let i = 0; i < 7; i++) g.at([-1.35 + i * .45, 2.5, -d / 2 - .6], () => g.box(.06, .38, .06, 0)); g.at([0, 2.86, -d / 2 - .6], () => g.box(2.9, .08, .1, .02)); g.ink(SNOW).at([0, 2.93, -d / 2 - .6], () => g.box(2.86, .09, .13, .045));
    b.win(-.9, .9, d / 2, PI, .9, 1, {}); b.win(.9, .9, d / 2, PI, .9, 1, {}); b.win(0, 2.9, d / 2, PI, 1, 1, { arch: true });
    b.chimney(-1.1, 3.2, .9, 2.6, { col: '#8f8a94' }); b.foot.push({ x: 0, z: 0, hw: 2.85, hd: 2.6 });
    g.ink('#d2414a'); for (const s of [0, .22]) g.at([2 + s, .1, -d / 2 - .35, 0, -.2, .08], () => g.box(.12, 1.7, .04, .02)); // skis by the wall
  },
  cottage(b, P) { // steep roof, round dormer, arched door, stone chimney
    const g = b.g, [wall, roof, door, shut] = P; b.gable({ w: 4.6, d: 6, y: 2.45, rise: 2.8, wall, roof, axis: 'x', over: .42, end: .4, cuts: 3, rows: 6 });
    g.push(1.25, 0, -1.35); b.gable({ w: 1.9, d: 2.1, y: 3.35, rise: 1.25, y0: 0, wall, roof, over: .25, end: .2, cuts: 1, rows: 3, T: .28, body: false });
    g.ink(wall).at([0, 2.1, -.05], () => g.prism([[-.95, 0], [.95, 0], [.95, 1.05], [0, 2.3], [-.95, 1.05]], 2, .04)); g.pop();
    b.win(1.25, 2.95, -2.4, 0, .8, .9, { arch: true, lit: true }); b.peek(1.25, 2.95, -2.4, 0, .8, .85);
    b.door(-.35, .3, -2.3, 0, door, { arch: true, w: 1, steps: 1 }); b.win(1.55, .8, -2.3, 0, 1.1, 1, { shut, box: true, cols: 1 }); b.win(-1.95, .8, -2.3, 0, .85, 1, { shut });
    for (const s of [-1, 1]) { b.win(s * 3, .85, 0, -s * PI / 2, .9, 1); b.win(s * 3, 2.75, 0, -s * PI / 2, .6, .6, { round: true }); } b.win(-1.3, .8, 2.3, PI, .95, .95); b.win(1.2, .8, 2.3, PI, .95, .95);
    g.ink('#857f8c').at([-3.15, 0, .5], () => g.box(.75, 3.2, 1.2, .1)); g.ink('#9b94a0'); for (let i = 0; i < 9; i++) g.at([-3.5, .2 + i * .32, .15 + (i * 37 % 7) * .11, 0, 0, 0], () => g.box(.12, .24, .34, .05)); b.chimney(-3.12, 3, .5, 2.7, { col: '#857f8c', w: .66 });
    b.foot.push({ x: -.2, z: 0, hw: 3.3, hd: 2.3 }); b.bush(2.75, -2.8, .42); b.bush(-2.8, -2.8, .36); b.mailbox(-1.6, -3.5, shut);
  },
  bungalow(b, P) { // low roof reaching out over a deep porch
    const g = b.g, [wall, roof, door, shut] = P; b.gable({ z: .7, w: 6.6, d: 4.2, y: 2.35, rise: 1.75, wall, roof, over: .5, end: .3, cuts: 2, rows: 5 });
    const zf = -1.4; g.ink('#8b6a56').at([0, 0, -2.3], () => g.box(6.3, .4, 1.8, .04)); g.ink('#a98468'); for (let i = 0; i < 12; i++) g.at([-2.87 + i * .52, .38, -2.3], () => g.box(.46, .05, 1.78, .012));
    b.gable({ z: -2.25, w: 5.6, d: 1.9, y: 2.3, rise: 1.15, wall, roof, over: .4, end: .12, cuts: 2, rows: 4, T: .42, body: false });
    g.ink(mixHex(wall, TRIM, .5)).at([0, 2.3, -3.05], () => g.prism([[-2.75, 0], [2.75, 0], [0, 1.12]], .14, .02)); b.win(0, 2.55, -3.12, 0, .55, .55, { round: true, lit: true });
    g.ink(TRIM); for (const x of [-2.6, -.95, .95, 2.6]) { g.at([x, .4, -3.05], () => g.box(.34, .75, .34, .04)); g.at([x, 1.1, -3.05], () => g.cyl(.13, .1, 1.2, 8, .01)); } g.at([0, 2.22, -3.05], () => g.box(5.6, .16, .3, .03));
    for (const s of [-1, 1]) { g.ink(TRIM); for (let i = 0; i < 4; i++) g.at([s * (1.28 + i * .32), .42, -3.05], () => g.box(.06, .52, .06, 0)); g.at([s * 1.78, .94, -3.05], () => g.box(1.5, .08, .12, .02)); g.ink(SNOW).at([s * 1.78, 1.01, -3.05], () => g.box(1.46, .1, .16, .05)); }
    b.door(0, .42, zf, 0, door, { steps: 0 }); b.win(-1.9, .95, zf, 0, 1.15, 1.05, { shut, lit: true }); b.win(1.9, .95, zf, 0, 1.15, 1.05, { shut }); b.peek(1.9, .95, zf, 0, 1.15, 1);
    g.ink('#8d8791').at([0, 0, -3.45], () => g.box(1.6, .22, .5, .03)); g.ink(SNOW).at([0, .2, -3.45], () => g.box(1.5, .1, .46, .05));
    g.ink('#c8553d').at([1.75, .75, -2.25], () => g.box(1.1, .09, .45, .03)).at([1.75, .8, -2.05, 0, .15], () => g.box(1.1, .45, .07, .03)); g.ink('#d8cdbb'); for (const x of [1.28, 2.22]) g.tube([[x, .8, -2.25], [x, 2.3, -2.25]], .018, 4); // porch swing
    for (const s of [-1, 1]) for (const z of [-.2, 1.6]) b.win(s * 3.3, .95, z, -s * PI / 2, .8, .95); for (const x of [-1.7, .2, 1.9]) b.win(x, .95, 2.8, PI, .9, .95);
    b.chimney(1.7, 3.2, 1.6, 1.7); b.foot.push({ x: 0, z: -.2, hw: 3.3, hd: 3 }); b.bush(-3.1, -3.4, .4); b.bush(3.05, -3.4, .46);
  },
  duplex(b, P) { // two gables, two colours, two front doors
    const g = b.g, [wall, roof, door, shut] = P, wall2 = mixHex(PAL[(PAL.indexOf(P) + 3) % 8][0], TRIM, .1);
    for (const s of [-1, 1]) { b.gable({ x: s * 1.95, w: 3.9, d: 4.8, y: 3.9, rise: 1.75, wall: s < 0 ? wall : wall2, roof, over: .08, end: .34, cuts: 2, rows: 4 }); }
    g.ink(TRIM).at([0, 0, -2.42], () => g.box(.22, 3.95, .14, .03)); for (const s of [-1, 1]) {
      b.door(s * .85, .45, -2.4, 0, s < 0 ? door : '#4d6b9a', { hood: roof, w: .86, lside: -s, steps: 2 }); b.win(s * 2.65, .95, -2.4, 0, 1.15, 1.15, { box: s > 0, shut: null }); b.win(s * 1.1, 2.75, -2.4, 0, .75, 1, { shut: s < 0 ? shut : '#4d6b9a' }); b.win(s * 2.75, 2.75, -2.4, 0, .75, 1, { shut: s < 0 ? shut : '#4d6b9a' });
      b.win(s * 1.95, 4.35, -2.4, 0, .5, .5, { round: true }); for (const y of [.95, 2.75]) { b.win(s * 3.9, y, .2, -s * PI / 2, .8, 1); b.win(s * 1.9, y, 2.4, PI, .95, 1); }
    }
    b.peek(-2.75, 2.75, -2.4, 0, .75, .95); b.chimney(0, 4, .4, 2.3, { w: .8 }); b.foot.push({ x: 0, z: 0, hw: 3.9, hd: 2.4 }); b.mailbox(-3.3, -3.4, door); b.mailbox(3.3, -3.4, '#4d6b9a');
  },
  gambrel(b, P) { // little red barn turned home
    const g = b.g, [, roof, , shut] = P, wall = '#a64b41', w = 5.6, d = 5, out = [[-3.15, 2.1], [-2.15, 4.15], [0, 5.35], [2.15, 4.15], [3.15, 2.1]];
    g.ink(wall).prism([[-2.8, 0], [2.8, 0], [2.8, 2.6], [2.05, 4.1], [0, 5.25], [-2.05, 4.1], [-2.8, 2.6]], d, .05); g.ink('#77717f').box(w + .14, .28, d + .14, .05);
    const L = d + .75; for (let i = 0; i < 4; i++) { const [xa, ya] = out[i], [xb, yb] = out[i + 1], a = Math.atan2(yb - ya, xb - xa), len = Math.hypot(xb - xa, yb - ya);
      g.ink(mixHex(roof, '#000000', .25)).at([(xa + xb) / 2, (ya + yb) / 2, 0, 0, 0, a], () => { g.box(len + .1, .16, L, .03); for (let k = 0; k < 3; k++) { g.ink(mixHex(roof, k % 2 ? '#ffffff' : '#201830', .015 + b.rng() * .05)).at([len * ((k + .5) / 3 - .5), .13, 0], () => g.box(len / 3 + .05, .075, L + .04, .025)); } });
      g.ink(TRIM); for (const e of [-1, 1]) g.at([(xa + xb) / 2, (ya + yb) / 2 - .06, e * (L / 2 + .02), 0, 0, a], () => g.box(len + .1, .22, .08, .025)); }
    const f = X => { X = Math.abs(X); return (X < 2.15 ? lerp(5.35, 4.15, X / 2.15) : lerp(4.15, 2.1, X - 2.15)) + .3; }; b.cap({ x0: -3.22, x1: 3.22, z0: -L / 2 - .08, z1: L / 2 + .08, f, T: .6, sx: [-1.6, 0, 1.6], sz: [.2], ice: 2 });
    g.ink(TRIM); for (const s of [-1, 1]) g.at([s * 2.72, 0, -d / 2 + .05], () => g.box(.2, 2.6, .2, .03)); g.at([0, 2.5, -d / 2 - .02], () => g.box(5.6, .14, .1, .03));
    b.door(0, .32, -d / 2, 0, TRIM, { w: 1.15, steps: 1 }); for (const s of [-1, 1]) b.win(s * 1.85, .85, -d / 2, 0, .95, 1.1, { shut, box: true }); b.win(0, 2.95, -d / 2, 0, 1.15, 1.2, { arch: true, lit: true }); b.peek(0, 2.95, -d / 2, 0, 1.15, 1.1);
    for (const s of [-1, 1]) b.win(s * 1.45, 2.95, -d / 2, 0, .55, .75); for (const s of [-1, 1]) for (const z of [-1, 1.1]) b.win(s * 2.8, 1, z, -s * PI / 2, .8, .95); b.win(0, 2.9, d / 2, PI, 1, 1.1); for (const s of [-1, 1]) b.win(s * 1.6, .9, d / 2, PI, .95, 1);
    b.chimney(1.3, 4.2, 1.2, 2, { col: '#8f8a94' }); b.foot.push({ x: 0, z: 0, hw: 2.9, hd: 2.55 }); b.bush(2.9, -3, .42);
  },
  turret(b, P) { // round tower with a witch-hat roof
    const g = b.g, [wall, roof, door, shut] = P, tx = 2.15, tz = -1.75, r = 1.5; b.gable({ x: -.5, z: .3, w: 4.8, d: 4.2, y: 3.6, rise: 2.1, wall, roof, over: .4, end: .34, cuts: 2, rows: 5 });
    g.push(tx, 0, tz); g.ink('#77717f').cyl(r + .08, r + .08, .3, 14, .04); g.ink(mixHex(wall, TRIM, .3)).cyl(r, r, 5, 14, .05); g.ink(TRIM); for (const y of [2.45, 4.7]) g.at([0, y, 0], () => g.cyl(r + .09, r + .09, .18, 14, .04));
    const hat = [[0, 8.35], [.16, 7.8], [.62, 6.6], [1.25, 5.5], [1.98, 4.72]]; g.ink(roof).lathe([[1.6, 4.66], ...hat.slice().reverse()], 14, 40); g.ink('#e5b65a').at([0, 8.25, 0], () => g.ball(.13, 7, 5)); g.at([0, 8.35, 0], () => g.cyl(.03, .01, .5, 5, 0));
    for (let i = 0; i < 4; i++) { const a0 = i / 4 * TAU + .4, a1 = a0 + TAU / 4, part = g.part('cap' + b.caps.length, () => { g.ink(SNOW).lathe([[2.06, 4.66], [2.1, 4.86], [1.98, 5.06], [1.5, 5.62], [.86, 6.7], [.38, 7.6], [0, 8.1]], 5, 60, a0, a1); g.ink(SNOWB).lathe([[0, 7.9], [1.9, 4.7]], 5, 60, a0, a1); });
      b.caps.push({ part, c: new THREE.Vector3(Math.cos((a0 + a1) / 2) * 1.2, 5.8, Math.sin((a0 + a1) / 2) * 1.2).applyMatrix4(g.m), vol: .45 }); } g.pop();
    for (const a of [-.95, 0, .95]) for (const y of [.95, 3.05]) b.win(tx + Math.sin(a) * r * .985, y, tz - Math.cos(a) * r * .985, -a, .62, 1.15, { lit: a === 0 || undefined }); b.peek(tx, 3.05, tz - r * .985, 0, .62, 1.05);
    b.door(-.55, .5, -1.8, 0, door, { hood: roof, steps: 3 }); b.win(-2, .95, -1.8, 0, .85, 1.1, { shut, box: true }); b.win(-1.6, 2.65, -1.8, 0, .8, 1, { shut }); b.win(-.5, 4.1, -1.8, 0, .55, .55, { round: true });
    for (const y of [.95, 2.65]) { b.win(-2.9, y, .3, PI / 2, .85, 1); b.win(1.9, y, 1.2, -PI / 2, .8, 1); b.win(-1.6, y, 2.4, PI, .85, 1); b.win(.5, y, 2.4, PI, .85, 1); } b.chimney(-1.9, 4.2, 1.2, 2);
    b.foot.push({ x: -.5, z: .3, hw: 2.4, hd: 2.1 }, { x: tx, z: tz, r }); b.bush(-2.8, -2.3, .42); b.mailbox(-2.3, -3.3, door);
  },
};
export const HOME_KINDS = Object.keys(HOMES);

const LANDMARKS = {
  bakery(b) {
    const g = b.g, wall = '#e7c49a', roof = '#8d4a3c'; b.gable({ w: 5, d: 7, y: 4.1, rise: 2, wall, roof, axis: 'x', over: .4, end: .3, cuts: 3, rows: 5 }); const zf = -2.5;
    g.ink('#5d7d72').at([-.75, .3, zf], () => g.box(5.1, 2.1, .16, .04)).at([0, 2.35, zf - .02], () => g.box(7.02, .55, .22, .05)); // teal shopfront and fascia
    b.win(-1.95, .7, zf - .06, 0, 2.2, 1.45, { plain: true, bars: 1, cols: 3, lit: true, on: '#ffb04a', ember: .5, trim: '#f1e6d2' }); b.win(2.1, .7, zf, 0, 1.55, 1.45, { plain: true, bars: 1, cols: 2, lit: true, on: '#ff9a3c', ember: .32 }); b.door(.35, .3, zf - .02, 0, '#c8553d', { steps: 1, h: 1.8, lside: 1 });
    for (let i = 0; i < 5; i++) { const x = -2.75 + i * .4; g.ink(i % 2 ? '#c98544' : '#e0a75a').at([x, .72, zf - .28, .3], () => g.capsule(.11, .34, 7, 2)); } g.ink('#9b7a58').at([-1.95, .58, zf - .24], () => g.box(2.3, .1, .34, .03)); // loaves on the sill
    for (let i = 0; i < 14; i++) { const w = 7 / 14, x = -3.5 + w * (i + .5), f = (u, v) => [x + (u - .5) * w, 2.92 - v * .52 - v * v * .16, zf - .1 - v * 1.05]; g.ink(i % 2 ? '#f5ead6' : '#cf4a45').patch(f, [0, 1], [0, .33, .66, 1], 1); g.patch(f, [0, 1], [0, .5, 1], -1); g.at([x, 2.02, zf - 1.14], () => g.prism([[-w / 2, .24], [w / 2, .24], [w / 2, .08], [w * .25, 0], [-w * .25, 0], [-w / 2, .08]], .035, 0)); }
    b.cap({ x0: -3.55, x1: 3.55, z0: zf - 1.18, z1: zf - .1, f: (x, z) => { const v = clamp((zf - .1 - z) / 1.05); return 2.93 - v * .52 - v * v * .16; }, T: .2, e: .2, sx: [-1, 1.3], sz: [], ice: 0 });
    const pz = zf - .5; g.ink('#3d3340').tube([[3.1, 3.7, zf], [3.1, 3.75, pz - .5]], .035, 5); g.push(3.1, 3.05, pz - .15, PI / 2, 0, 0, 1.05); g.ink('#c47f3e'); // pretzel sign
    const pr = []; for (let i = 0; i <= 26; i++) { const t = i / 26 * TAU * .92 + TAU * .04, k = Math.sin(t / 2); pr.push([Math.sin(t) * .5 * (1 - .35 * Math.cos(t)) * (1 - .0), -.42 * Math.cos(t) * (.6 + .5 * k), Math.sin(t * 2) * .05]); } g.tube(pr, .09, 6); g.tube([[-.28, -.36, -.06], [.05, .02, .08], [.26, .36, .02]], .08, 6); g.tube([[.28, -.36, .06], [-.05, .02, -.08], [-.26, .36, -.02]], .08, 6); g.pop();
    for (const x of [-2.2, 0, 2.2]) b.win(x, 3.05, zf, 0, .85, 1, { shut: '#5d7d72', box: !x }); b.peek(-2.2, 3.05, zf, 0, .85, .95); for (const s of [-1, 1]) { b.win(s * 3.5, 1, .2, -s * PI / 2, 1, 1.1); b.win(s * 3.5, 3.05, .2, -s * PI / 2, .8, 1); } for (const x of [-2, 0, 2]) b.win(x, 1.1, 2.5, PI, .9, 1);
    b.chimney(2.3, 4.4, 1, 2.7, { w: 1 }); b.foot.push({ x: 0, z: 0, hw: 3.5, hd: 2.6 }); b.glowLamp = { x: -1.6, z: -4, h: 1.6, radius: 6.5, color: '#ff9d4a', base: .5 };
    g.ink('#8a5f42').at([-3.2, 0, -3.3], () => g.cyl(.3, .36, .5, 9)); g.ink('#d49a55'); for (let i = 0; i < 5; i++) g.at([-3.2 + Math.cos(i * 1.3) * .13, .3, -3.3 + Math.sin(i * 1.3) * .13, 0, Math.sin(i) * .25, Math.cos(i * 2) * .25], () => g.capsule(.06, .72, 6, 2));
  },
  fountain(b) {
    const g = b.g, stone = '#b9b3bf', ice = '#a9d4ee'; b.foot.push({ x: 0, z: 0, r: 2.25 }); g.shade = null;
    g.ink(stone).lathe([[2.3, 0], [2.3, .16], [2.12, .24], [2.12, .62], [2.3, .72], [2.3, .86], [2.18, .92], [1.95, .92], [1.88, .8], [1.88, .5], [0, .5]], 20, 30); for (let i = 0; i < 10; i++) g.ink(mixHex(stone, '#6d83a8', .3)).at([0, .3, 0, i / 10 * TAU], () => g.at([0, 0, -2.13], () => g.box(.7, .3, .08, .03)));
    g.ink(ice, .05).at([0, .66, 0], () => g.cyl(1.86, 1.86, .03, 20, 0)); g.ink(stone).lathe([[.62, .5], [.42, .75], [.26, 1.1], [.3, 1.5], [.9, 1.66], [1.18, 1.86], [1.2, 1.96], [1.1, 1.98], [0, 1.82]], 14, 40); g.lathe([[.22, 1.8], [.15, 2.2], [.2, 2.42], [.55, 2.56], [.68, 2.72], [.6, 2.76], [0, 2.64]], 12, 40);
    g.ink('#7fa8a0').at([0, 2.6, 0], () => g.lathe([[.16, 0], [.1, .2], [.16, .34], [.26, .5], [.2, .72], [.06, .8], [.05, .95], [0, 1]], 9, 60)); g.ink('#e5b65a').at([0, 3.6, 0], () => g.ball(.12, 7, 5));
    g.ink(ice, .07); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, L = .4 + .5 * (i * 7 % 5) / 5; g.at([Math.cos(a) * 1.14, 1.86 - L, Math.sin(a) * 1.14], () => g.lathe([[0, 0], [.05, L * .5], [.1, L]], 5, 180)); if (i % 2) g.at([Math.cos(a) * .6, 2.66 - L * .7, Math.sin(a) * .6], () => g.lathe([[0, 0], [.07, L * .7]], 5, 180)); }
    const slab = (pr, y) => { for (let i = 0; i < 4; i++) { const a0 = i / 4 * TAU, part = g.part('cap' + b.caps.length, () => { g.ink(SNOW).at([0, y, 0], () => g.lathe(pr, 5, 180, a0, a0 + TAU / 4)); }); b.caps.push({ part, c: new THREE.Vector3(Math.cos(a0 + .8) * pr[0][0] * .6, y + .2, Math.sin(a0 + .8) * pr[0][0] * .6), vol: .22 }); } };
    slab([[1.2, 0], [1.26, .12], [1.1, .32], [.6, .42], [0, .44]], 1.95); slab([[.66, 0], [.7, .12], [.5, .3], [0, .38]], 2.74);
    slab([[2.3, 0], [2.36, .1], [2.24, .24], [2.02, .24], [1.9, .1], [1.88, 0]], .92); // rim
    const jets = g.part('jets', () => { g.ink('#cfeeff', .32); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = []; for (let k = 0; k <= 7; k++) { const t = k / 7; p.push([Math.cos(a) * (.6 + 1.0 * t), 2.75 + 1.1 * t - 3.1 * t * t, Math.sin(a) * (.6 + 1.0 * t)]); } g.tube(p, t => .05 - .015 * t, 5); } }), zero = new THREE.Matrix4().makeScale(0, 0, 0), m = new THREE.Matrix4();
    for (let i = 0; i < 10; i++) { const a = (i + .5) / 10 * TAU; b.wins.push({ part: g.part('bulb' + i, () => g.ink('#ffffff').at([Math.cos(a) * 2.32, .78, Math.sin(a) * 2.32], () => g.ball(.09, 6, 4))), lit: true, on: lin('#ffd08a'), ember: 0, k: -1 }); }
    b.tick.push((h, dt, t) => { const k = h.awake ? smoothstep(.8, 1.7, h.t) * (1 + .05 * Math.sin(t * 5)) : 0; if (h.jet === k) return; h.jet = k; h.parts.move(jets, k ? m.makeScale(.6 + .4 * k, .7 + .3 * k * k, .6 + .4 * k) : zero); }); b.glowLamp = { x: 0, z: 0, h: 1.2, radius: 7, color: '#ffc27a', base: 0 };
  },
  clocktower(b) {
    const g = b.g, wall = '#a07a72', stone = '#d9cdbd', roof = '#3f6470'; b.gable({ z: 1.5, w: 4.2, d: 5.4, y: 3, rise: 2.1, wall, roof, over: .35, end: .25, cuts: 2, rows: 5, trim: stone }); // little hall behind
    g.push(0, 0, -2.1); g.ink('#77717f').box(3.5, .5, 3.5, .08); g.ink(wall).box(3.1, 8.4, 3.1, .1); g.ink(stone); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let i = 0; i < 10; i++) g.at([x * 1.45, .5 + i * .8, z * 1.45], () => g.box(i % 2 ? .5 : .36, .5, i % 2 ? .36 : .5, .05));
    for (const y of [2.8, 5.35, 8.3]) g.ink(stone).at([0, y, 0], () => g.box(3.5, .24, 3.5, .06)); g.ink('#33283a').at([0, 8.54, 0], () => g.box(2.3, 1.5, 2.3, .04)); g.ink(stone); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.at([x * 1.25, 8.54, z * 1.25], () => g.box(.44, 1.55, .44, .05)); g.at([0, 10.05, 0], () => g.box(3.35, .22, 3.35, .06));
    const bell = g.part('bell', () => g.ink('#e0a94e').at([0, 8.75, -1.28], () => g.lathe([[.5, 0], [.44, .12], [.3, .36], [.26, .7], [.12, .86], [0, .88]], 10, 60)));
    g.ink(roof).lathe([[2.35, 10.2], [1.5, 11.2], [.62, 13.2], [.08, 15]].map(q => q), 4, 20, PI / 4, PI / 4 + TAU); g.ink('#e5b65a').at([0, 15, 0], () => g.cyl(.05, .03, .9, 5, 0)).at([0, 15.35, 0], () => g.ball(.16, 7, 5)); g.at([.25, 15.72, 0], () => g.prism([[-.45, 0], [.1, .16], [.45, 0], [.1, -.16]], .04, 0));
    for (let i = 0; i < 4; i++) { const a0 = PI / 4 + i / 4 * TAU, part = g.part('cap' + b.caps.length, () => { g.ink(SNOW).lathe([[2.46, 10.16], [2.5, 10.4], [2.3, 10.6], [1.58, 11.5], [.7, 13.45], [.1, 15]], 1, 60, a0, a0 + TAU / 4); g.ink(SNOWB).lathe([[.1, 14.6], [2.3, 10.2]], 1, 10, a0, a0 + TAU / 4); }); b.caps.push({ part, c: new THREE.Vector3(Math.cos(a0 + .8) * 1.1, 11.5, Math.sin(a0 + .8) * 1.1 - 2.1), vol: .7 }); }
    const face = (ry, k) => { g.push(0, 6.85, 0, ry); g.ink(stone).at([0, 0, -1.55, 0, -PI / 2], () => g.lathe([[1.02, 0], [1.24, .02], [1.24, .14], [1.04, .16]], 20)); b.pane({ lit: true, on: '#ffe2ab', off: '#8fa3e0' }, () => { g.ink('#ffffff'); const n = [0, 0, -1]; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, c = (i + 1) / 20 * TAU; g.tri([0, 0, -1.6], n, [Math.cos(a) * 1.06, Math.sin(a) * 1.06, -1.6], n, [Math.cos(c) * 1.06, Math.sin(c) * 1.06, -1.6], n); } });
      g.ink('#2a2238'); for (let i = 0; i < 12; i++) g.at([0, 0, -1.63, 0, 0, i / 12 * TAU], () => g.at([0, .78, 0], () => g.box(i % 3 ? .06 : .11, .2, .03, 0))); const pv = g.m.clone().multiply(trs(new THREE.Matrix4(), 0, 0, -1.68)), mk = (nm, w, L) => { const part = g.part(nm + k, () => g.at([0, 0, -1.68], () => g.prism([[-w, -.14], [w, -.14], [w * .55, L], [-w * .55, L]], .04, .008))); return { part, m: pv, inv: pv.clone().invert() }; };
      const H = mk('hh', .075, .5), M = mk('mh', .055, .82); g.ink('#e5b65a').at([0, 0, -1.72, 0, PI / 2], () => g.cyl(.08, .08, .05, 8, 0)); g.pop(); return [H, M]; };
    const hands = [face(0, 0), face(PI, 1), face(PI / 2, 2), face(-PI / 2, 3)], m = new THREE.Matrix4(), r = new THREE.Matrix4(), bv = new THREE.Vector3(0, 9.6, -3.38);
    b.tick.push((h, dt, t, ctx) => { const c = ctx?.level?.clock ?? 120; if (Math.abs(c - (h.clk ?? -9)) > .4) { h.clk = c; for (const [H, M] of hands) { h.parts.move(H.part, m.copy(H.m).multiply(r.makeRotationZ(c / 720 * TAU)).multiply(H.inv)); h.parts.move(M.part, m.copy(M.m).multiply(r.makeRotationZ(c / 60 * TAU)).multiply(M.inv)); } }
      if (h.awake && h.t < 9) h.parts.move(bell, m.makeTranslation(bv).multiply(r.makeRotationX(Math.sin(h.t * 5) * .55 * Math.exp(-h.t * .35))).multiply(r.makeTranslation(-bv.x, -bv.y, -bv.z))); });
    b.onWake = (h, ctx) => { for (let i = 0; i < 3; i++) h.later(.9 + i * 1.25, () => h.say(ctx, 'bellFar', .9)); };
    for (const y of [3.2]) for (const ry of [0, PI / 2, -PI / 2]) { const s = Math.sin(ry), c = Math.cos(ry); b.wins.length; g.push(0, 0, 0, ry); b.win(0, y, -1.55, 0, .7, 1.5, { arch: true, trim: stone, lit: true }); g.pop(); } g.pop();
    b.door(0, .5, -3.65, 0, '#3f6470', { arch: true, w: 1.3, h: 2, steps: 2 }); for (const s of [-1, 1]) for (const z of [.4, 2.7]) b.win(s * 2.1, .9, z, -s * PI / 2, .75, 1.5, { arch: true, trim: stone }); b.win(0, 1.3, 4.2, PI, 1, 2, { arch: true, trim: stone, lit: true });
    b.foot.push({ x: 0, z: -2.1, hw: 1.75, hd: 1.75 }, { x: 0, z: 1.5, hw: 2.1, hd: 2.7 });
  },
  lighthouse(b) {
    const g = b.g, H = 8.6, r = y => lerp(1.75, 1.05, y / H); g.ink('#8a8591').cyl(2.3, 2.05, .7, 16, .08); for (let i = 0; i < 6; i++) { const a = .6 + i / 6 * H * .93, c = .6 + (i + 1) / 6 * H * .93; g.ink(i % 2 ? '#f2e8d8' : '#cc4b41').lathe([[r(a) , a], [r(c), c]], 16, 180); }
    const y = .6 + H * .93; g.ink('#2d3350').at([0, y, 0], () => g.lathe([[r(y), 0], [1.75, .22], [1.75, .38], [0, .38]], 16, 30)); g.tube(ring(1.68, y + 1, 16), .035, 4, true); g.tube(ring(1.68, y + .7, 16), .025, 4, true); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.at([Math.cos(a) * 1.68, y + .36, Math.sin(a) * 1.68], () => g.cyl(.03, .03, .66, 4, 0)); }
    g.ink('#cc4b41').at([0, y + .38, 0], () => g.cyl(1, 1, .4, 12, .04)); g.ink('#fff0c4', 1).at([0, y + .8, 0], () => g.cyl(.42, .42, .95, 10, .1)); g.ink('#2d3350'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.at([Math.cos(a) * .92, y + .76, Math.sin(a) * .92, -a], () => g.box(.07, 1.1, .07, 0)); } g.ink('#cc4b41').at([0, y + 1.84, 0], () => g.lathe([[1.22, 0], [1.2, .12], [.8, .6], [.3, .95], [0, 1.05]], 12, 60)); g.ink('#e5b65a').at([0, y + 2.9, 0], () => g.ball(.15, 7, 5));
    for (let i = 0; i < 3; i++) { const a0 = i / 3 * TAU, part = g.part('cap' + b.caps.length, () => g.ink(SNOW).at([0, y + 1.92, 0], () => g.lathe([[1.28, 0], [1.3, .16], [1.08, .38], [.5, .95], [0, 1.22]], 5, 180, a0, a0 + TAU / 3))); b.caps.push({ part, c: new THREE.Vector3(Math.cos(a0 + 1) * .6, y + 2.3, Math.sin(a0 + 1) * .6), vol: .3 }); }
    b.door(0, .7, -1.62, 0, '#2f6f73', { arch: true, steps: 2 }); for (const [a, yy] of [[0, 3.6], [0, 6], [1.9, 2.8], [-1.9, 4.8], [PI, 3.4], [PI, 6]]) b.win(-Math.sin(a) * (r(yy + .4) - .02), yy, -Math.cos(a) * (r(yy + .4) - .02), a, .55, .85, { arch: true, lit: true, plain: true, bars: 1 });
    g.push(3.6, 0, .8); b.gable({ w: 3.2, d: 3.6, y: 2, rise: 1.4, wall: '#f0e5d3', roof: '#4a6b8a', axis: 'x', over: .35, end: .25, cuts: 2, rows: 4 }); g.pop(); b.win(3.3, .8, -.8, 0, .9, .95, { shut: '#4a6b8a', box: true, lit: true }); b.win(4.7, .8, -.8, 0, .7, .95, { shut: '#4a6b8a' }); b.win(5.4, .8, .8, -PI / 2, .9, .95); b.win(3.6, .8, 2.4, PI, 1, .95); b.chimney(4.7, 2.4, 1.4, 1.7);
    b.foot.push({ x: 0, z: 0, r: 2.2 }, { x: 3.6, z: .8, hw: 1.9, hd: 1.65 }); b.lens = { y: y + 1.25 }; g.ink('#d2714a').at([2.35, .55, -1.35, 0, -PI / 2 + .15], () => g.lathe([[.2, -.06], [.36, -.07], [.42, 0], [.36, .07], [.2, .06], [.16, 0], [.2, -.06]], 12, 180)); // life ring
  },
  station(b) {
    const g = b.g, wall = '#c67f5a', roof = '#3e5a5c'; b.gable({ w: 4.2, d: 8, y: 2.9, rise: 1.7, wall, roof, axis: 'x', over: .4, end: .4, cuts: 4, rows: 5 }); const zf = -2.1;
    g.ink('#8b8692').at([0, 0, -3.4], () => g.box(9.4, .38, 2.7, .06)); g.ink('#f0d079').at([0, .37, -4.55], () => g.box(9.3, .03, .16, 0));
    g.ink(mixHex(roof, '#000000', .2)).at([0, 2.95, -3.35, 0, .1], () => g.box(8.6, .12, 2.6, .04)); g.ink(TRIM); for (let i = 0; i < 21; i++) g.at([-4.2 + i * .42, 2.66, -4.62], () => g.prism([[-.19, .22], [.19, .22], [.19, .08], [0, 0], [-.19, .08]], .04, 0));
    b.cap({ x0: -4.4, x1: 4.4, z0: -4.7, z1: -2.25, f: (x, z) => 3.08 - (z + 3.35) * -.1, T: .3, sx: [-1.4, 1.5], sz: [], ice: 2 }); g.ink('#35586b'); for (const x of [-3.8, -1.3, 1.3, 3.8]) { g.at([x, .38, -4.3], () => g.cyl(.09, .07, 2.4, 7, 0)); g.tube([[x, 2.1, -4.3], [x + .22, 2.55, -4.3], [x + .5, 2.75, -4.3]], .035, 4); g.tube([[x, 2.1, -4.3], [x - .22, 2.55, -4.3], [x - .5, 2.75, -4.3]], .035, 4); }
    b.door(0, .38, zf, 0, '#35586b', { steps: 0, w: 1.2 }); for (const x of [-2.9, -1.6, 1.6, 2.9]) b.win(x, 1, zf, 0, .8, 1.25, { arch: true, lit: Math.abs(x) < 2 || undefined }); for (const s of [-1, 1]) b.win(s * 4, 1, 0, -s * PI / 2, 1, 1.2, { arch: true }); for (const x of [-2.6, 0, 2.6]) b.win(x, 1, 2.1, PI, .95, 1.2, { arch: true });
    g.push(0, 3.35, -1.95); g.ink(wall).at([0, 0, .35], () => g.prism([[-.9, 0], [.9, 0], [.9, .9], [0, 1.6], [-.9, .9]], .8, .05)); g.ink(TRIM).at([0, .72, -.06, 0, -PI / 2], () => g.cyl(.52, .52, .08, 16, .02)); b.pane({ lit: true, on: '#ffe2ab', off: '#8fa3e0' }, () => g.ink('#ffffff').at([0, .72, -.13, 0, -PI / 2], () => g.cyl(.42, .42, .02, 16, 0))); g.ink('#2a2238').at([0, .72, -.17, 0, 0, -2.13], () => g.box(.05, .26, .02, 0)).at([0, .72, -.17, 0, 0, -1.57], () => g.box(.04, .36, .02, 0)); g.pop();
    g.ink('#7a4f3a').at([-2.3, .75, -2.75], () => g.box(1.5, .08, .45, .03)).at([-2.3, .85, -2.5, 0, .15], () => g.box(1.5, .45, .07, .03)); for (const [x, c, h] of [[2.2, '#b5654a', .5], [2.65, '#5c7a8a', .36]]) g.ink(c).at([x, .38, -2.8, .2], () => g.box(.5, h, .3, .06)); b.chimney(-2.6, 3.4, .8, 1.8); b.foot.push({ x: 0, z: -1.3, hw: 4.6, hd: 3.45 }); b.glowLamp = { x: 0, z: -4, h: 2.3, radius: 8.5, color: '#ffc27a', base: 0 };
  },
  gazebo(b) {
    const g = b.g, n = 8, R = 2.3, wood = '#efe3cf', roof = '#4f7f7a'; g.ink('#8b6a56').cyl(2.7, 2.7, .34, 8, .05); g.ink('#a98468').at([0, .33, 0], () => g.cyl(2.55, 2.55, .06, 8, .02));
    for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU, c = (i + 1.5) / n * TAU, p = [Math.cos(a) * R, Math.sin(a) * R], q = [Math.cos(c) * R, Math.sin(c) * R]; g.ink(wood).at([p[0], .36, p[1]], () => g.cyl(.1, .08, 2.3, 7, 0)); g.tube([[p[0], 2.2, p[1]], [lerp(p[0], q[0], .3), 2.55, lerp(p[1], q[1], .3)], [lerp(p[0], q[0], .7), 2.55, lerp(p[1], q[1], .7)], [q[0], 2.2, q[1]]], .04, 4);
      if (i !== 5) { g.tube([[p[0], 1.05, p[1]], [q[0], 1.05, q[1]]], .05, 5); for (let k = 1; k < 6; k++) g.at([lerp(p[0], q[0], k / 6), .38, lerp(p[1], q[1], k / 6)], () => g.box(.045, .66, .045, 0)); }
      for (let k = 0; k < 3; k++) { const u = (k + .5) / 3, sag = 2.5 - .22 * Math.sin(u * PI); b.wins.push({ part: g.part(`blb${i}_${k}`, () => g.ink('#ffffff').at([lerp(p[0], q[0], u) * 1.06, sag, lerp(p[1], q[1], u) * 1.06], () => g.ball(.075, 5, 4))), lit: true, on: lin(['#ffd08a', '#ff9d7a', '#ffe2ab'][k]), ember: 0, k: -1 }); } }
    g.ink(roof).lathe([[2.4, 2.62], [2.85, 2.6], [2.8, 2.74], [1.6, 3.5], [.55, 4.15], [.5, 4.5], [.7, 4.55], [.3, 5], [0, 5.3]], 8, 30, PI / 8, PI / 8 + TAU); g.ink('#e5b65a').at([0, 5.35, 0], () => g.ball(.12, 7, 5));
    for (let i = 0; i < 4; i++) { const a0 = PI / 8 + i / 4 * TAU, part = g.part('cap' + b.caps.length, () => { g.ink(SNOW).lathe([[2.92, 2.62], [2.98, 2.85], [2.72, 3.06], [1.6, 3.82], [.75, 4.4], [.5, 4.4]], 2, 60, a0, a0 + TAU / 4); g.ink(SNOWB).lathe([[.5, 4.2], [2.8, 2.7]], 2, 60, a0, a0 + TAU / 4); }); b.caps.push({ part, c: new THREE.Vector3(Math.cos(a0 + .8) * 1.6, 3.4, Math.sin(a0 + .8) * 1.6), vol: .6 }); }
    b.foot.push({ x: 0, z: 0, r: 2.55 }); b.glowLamp = { x: 0, z: 0, h: 2.4, radius: 8, color: '#ffc27a', base: 0 };
  },
  school(b) {
    const g = b.g, wall = '#b8604d', roof = '#4b5a6e'; b.gable({ w: 4.8, d: 9, y: 3.2, rise: 1.9, wall, roof, axis: 'x', over: .4, end: .3, cuts: 4, rows: 5 }); b.gable({ z: -2.5, w: 3, d: 1.4, y: 3.5, rise: 1.5, wall, roof, over: .28, end: .2, cuts: 1, rows: 3, T: .3 }); const zf = -2.4;
    b.door(-.42, .4, -3.2, 0, '#e2b04d', { steps: 0, w: .78, h: 1.9, lamp: false }); b.door(.42, .4, -3.2, 0, '#e2b04d', { steps: 2, w: .78, h: 1.9, lside: 1.35 }); b.win(0, 3, -3.2, 0, .9, .9, { round: true, lit: true });
    for (const x of [-3.6, -2.3, 2.3, 3.6]) { b.win(x, 1, zf, 0, .95, 1.6, { plain: true, bars: 2, lit: true }); g.ink('#ffffff', .25).at([x - .2, 2.05, zf - .13], () => g.at([0, 0, 0, 0, -PI / 2], () => { for (let i = 0; i < 3; i++) g.at([0, 0, 0, i * PI / 3], () => g.box(.3, .015, .035, 0)); })); }
    g.push(0, 4.85, 0); g.ink(TRIM).box(1.4, .7, 1.4, .05); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.at([x * .52, .7, z * .52], () => g.box(.18, .9, .18, .02)); g.ink('#e0a94e').at([0, .85, 0], () => g.lathe([[.32, 0], [.28, .08], [.18, .26], [.14, .46], [0, .56]], 9, 60)); g.ink(roof).at([0, 1.6, 0], () => g.lathe([[1.15, 0], [1.05, .1], [.4, .7], [0, 1.4]], 4, 20, PI / 4, PI / 4 + TAU)); g.ink(SNOW).at([0, 1.66, 0], () => g.lathe([[1.2, 0], [1.16, .18], [.5, .78], [0, 1.25]], 4, 60, PI / 4, PI / 4 + TAU)); g.pop();
    for (const s of [-1, 1]) b.win(s * 4.5, 1, 0, -s * PI / 2, 1.2, 1.5, { plain: true, bars: 2 }); for (const x of [-3, -1, 1, 3]) b.win(x, 1.1, 2.4, PI, 1, 1.4, { plain: true, bars: 2 }); b.chimney(3.3, 4, 1, 1.8); b.foot.push({ x: 0, z: -.35, hw: 4.5, hd: 2.85 }); b.peek(-2.3, 1, zf, 0, .95, 1.2);
  },
  greenhouse(b) {
    const g = b.g, bar = '#dfe9e2', prof = archPts(4.4, 3.5, 2), d = 6; g.ink('#a4594a').box(4.6, .55, d + .1, .05); g.shade = null; b.foot.push({ x: 0, z: 0, hw: 2.35, hd: 3.1 });
    for (let i = 2; i < prof.length; i++) { const a = prof[i], c = prof[(i + 1) % prof.length]; if (i === prof.length - 1) break; for (let k = 0; k < 5; k++) { const z0 = -d / 2 + k * d / 5 + .04, z1 = z0 + d / 5 - .08, n = [a[1] - c[1], c[0] - a[0], 0], L = Math.hypot(n[0], n[1]), N = [-n[0] / L * -1, n[1] / L * -1 * -1, 0]; const o = [(a[0] + c[0]), (a[1] + c[1] - 2.4), 0]; b.pane({ lit: (i * 3 + k * 5) % 4 > 0, on: ['#8fa860', '#b08a4a', '#7a9a5c'][(i + k) % 3], plain: true }, () => { g.ink('#ffffff').face([[a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z1], [a[0], a[1], z1]], o); }); } }
    g.ink(bar); for (let k = 0; k <= 5; k++) g.at([0, 0, -d / 2 + k * d / 5], () => g.tube(prof.slice(2).map(q => [q[0] * 1.01, q[1] * 1.01, 0]).concat([[-2.22, .5, 0]]), .06, 4)); for (const i of [2, 4, 5, 6, 8]) if (prof[i]) g.tube([[prof[i][0] * 1.01, prof[i][1] * 1.01, -d / 2], [prof[i][0] * 1.01, prof[i][1] * 1.01, d / 2]], .05, 4);
    for (const s of [-1, 1]) { b.pane({ lit: true, on: '#8ea65c' }, () => { const n = [0, 0, s]; g.ink('#ffffff'); const z = s * (d / 2 - .02); for (let i = 1; i < prof.length - 1; i++) g.tri([prof[0][0], .5, z], n, [prof[i][0], Math.max(prof[i][1], .5), z], n, [prof[i + 1][0], Math.max(prof[i + 1][1], .5), z], n); }); g.ink(bar); for (const x of [-1.2, 1.2]) g.at([x, .5, s * d / 2], () => g.box(.07, 2.6, .07, 0)); g.at([0, 2.2, s * d / 2], () => g.box(4.2, .07, .07, 0)); g.ink('#2f5a40'); for (let i = 0; i < 6; i++) g.at([-1.7 + i * .68, .5, s * (d / 2 + .0)], () => g.at([0, 0, 0, 0, 0, (i % 3 - 1) * .2], () => g.prism([[-.16, 0], [-.24, .5 + (i % 3) * .2], [0, .9 + (i * 7 % 4) * .2], [.24, .45 + (i % 2) * .2], [.16, 0]], .03, 0))); }
    b.door(0, .1, -d / 2 - .02, 0, '#5d8a72', { steps: 1, wreath: false }); const f = x => { x = Math.abs(x); return 1.5 + 2 * Math.sqrt(Math.max(0, 1 - (x / 2.24) ** 2)) + .05; }; b.cap({ x0: -1.75, x1: 1.75, z0: -d / 2 - .06, z1: d / 2 + .06, f, T: .3, sx: [0], sz: [-1, 1.1], ice: 0 }); b.glowLamp = { x: 0, z: 0, h: 1.8, radius: 7, color: '#d8f0a0', base: 0 };
  },
};
function ring(r, y, n) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; p.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return p; }
export const LANDMARK_KINDS = Object.keys(LANDMARKS);

const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** One building in the world. Sleeps, blinks, shivers awake, smokes, opens its doors. */
export class House {
  constructor(kind, b, mat) {
    this.kind = kind; this.b = b; this.mesh = new THREE.Mesh(b.g.build(), mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.parts = new Parts(this.mesh.geometry);
    this.group = new THREE.Group(); this.group.add(this.mesh); this.group.matrixAutoUpdate = false; this.base = new THREE.Matrix4(); this.rng = b.rng;
    this.sleeper = new Sleeper(this.mesh.geometry, [...b.wins, ...b.porches, ...b.peeks, ...Object.values(b.cast).map(part => ({ part }))].map(q => q.part), kind === 'lighthouse');
    this.wins = b.wins; this.caps = b.caps.map(c => ({ ...c, state: 0, v: new THREE.Vector3(), p: new THREE.Vector3(), ax: new THREE.Vector3(), a: 0, w: 0 }));
    this.awake = false; this.t = 0; this.wob = 0; this.wobT = 0; this.bl = 0; this.sectionId = 255; this.queue = []; this.smokeT = 0; this.hasSnow = true; this.doorK = this.doorGoal = 0; this.sh = 0;
    for (const w of this.wins) this.setWin(w, w.ember); for (const p of b.porches) this.setPorch(p, 0); for (const p of b.peeks) this.parts.move(p.part, ZERO); for (const k in b.cast) this.parts.move(b.cast[k], ZERO); this.seen = []; this.breath = b.rng() * TAU; this.snore = b.rng() * 6;
    this.lamps = []; this.place(0, 0, 0);
  }
  place(x, z, rot) {
    this.x = x; this.z = z; this.rot = rot; trs(this.base, x, 0, z, -rot); this.group.matrix.copy(this.base); this.group.matrixWorldNeedsUpdate = true; this.group.position.set(x, 0, z);
    const d = this.b.doors[0], q = this.world(d ? d.m.elements[12] + .45 : 0, 0, d ? d.m.elements[14] - 1.1 : -3); this.door = { x: q.x, z: q.z };
    this.chimney = this.b.smoke ? this.world(this.b.smoke.x, this.b.smoke.y, this.b.smoke.z).clone() : null; this.lamps = [];
    for (const p of this.b.porches) { const w = this.world(p.x, p.y, p.z); this.lamps.push(p.lamp = { x: w.x, z: w.z, h: Math.max(p.y, 1.6), color: '#ffb35c', radius: 5.5, intensity: 0, handle: null }); }
    const gl = this.b.glowLamp || { x: 0, z: (this.b.foot[0].z || 0) - (this.b.foot[0].hd || 2) - 1.6, h: 2, radius: 7, color: '#ffc27a', base: 0 }, w = this.world(gl.x, 0, gl.z); this.lamps.push(this.glow = { x: w.x, z: w.z, h: gl.h, color: gl.color, radius: gl.radius, intensity: gl.base, base: gl.base, handle: null });
    return this;
  }
  world(x, y, z) { return V.set(x, y, z).applyMatrix4(this.base); }
  setWin(w, k) { if (Math.abs(k - w.k) < .004) return; w.k = k; this.parts.paint(w.part, w.off || GLASS, w.on, clamp(k * 1.6), k); }
  setPorch(p, k) { p.k = k; this.parts.paint(p.part, GLASS, WARM[0], clamp(k * 2), k); this.light(p.lamp, k); }
  light(l, k) { if (!l) return; l.intensity = k; if (l.handle) l.handle.intensity = k; }
  say(ctx, name, gain = 1) { if (ctx?.audio) ctx.audio.play(name, { pan: clamp((this.x - (ctx.plow?.x ?? 0)) / 14, -1, 1), gain }); }
  later(t, fn) { this.queue.push({ t: this.clock + t, fn }); }
  clock = 0;

  wake(ctx) {
    if (this.awake) return; this.awake = true; this.t = 0; this.ctx = ctx; this.bl = 0; this.say(ctx, 'wakeShiver');
    const order = this.wins.filter(w => w.lit).map(w => ({ w, k: this.rng() })).sort((a, b) => a.k - b.k), n = order.length; order.forEach((o, i) => { o.w.at = .78 + (n > 12 ? i / n * 1.3 : i * .12); });
    this.settle();
    const nc = this.caps.length; this.caps.map(c => ({ c, k: -c.vol + this.rng() * .35 })).sort((a, b) => a.k - b.k).forEach(({ c }, i) => { c.at = .30 + i / Math.max(nc, 5) * .85 + this.rng() * .05; }); // flump, flump, flump: big slabs first this.later(.72, () => this.say(ctx, 'wakeClick')); this.later(.3, () => this.say(ctx, 'roofSlide')); this.b.onWake?.(this, ctx); for (const f of this.friends || []) this.later(.7, () => f.wake(ctx));
    const f = this.b.foot[0], hw = f.hw || f.r, hd = f.hd || f.r; if (ctx?.fx) for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, q = this.world(f.x + Math.cos(a) * (hw + .3), .5, f.z + Math.sin(a) * (hd + .3)); ctx.fx.powder(q.x, q.y, q.z, (q.x - this.x) * .5, .9, (q.z - this.z) * .5, .5, .8); }
  }
  /** wake with no show (restores, tests, postcard set-ups) */
  wakeNow() { this.awake = true; this.sleeper.flood(1); this.t = 9; for (const w of this.wins) if (w.lit) this.setWin(w, .9); for (const p of this.b.porches) this.setPorch(p, 1); this.light(this.glow, .8); for (const c of this.caps) { c.state = 2; this.parts.move(c.part, ZERO); } this.hasSnow = false; }
  /** A disturbed sleeper: one light on, a grumble, off again. */
  blink() { if (this.awake || this.bl > 0) return; const w = this.wins.filter(q => !q.ember); this.blw = w[this.rng() * w.length | 0]; this.bl = this.blw ? 1.15 : 0; }
  bump(power = .5, ctx) { this.wob = Math.max(this.wob, .02 + .035 * clamp(power)); this.wobT = 0; this.blink(); if (ctx?.fx && !this.awake) for (let i = 0; i < 5; i++) { const q = this.world((this.rng() - .5) * 5, 3 + this.rng() * 1.5, -2 + this.rng()); ctx.fx.powder(q.x, q.y, q.z, (this.rng() - .5), .2, (this.rng() - .5), .35, .8); } }
  openDoor(k = 1) { this.doorGoal = k; }

  /** The household comes to the windows you can see from the road. */
  settle() {
    this.seen.length = 0; const V2 = this.b.views; if (!V2.length || !this.b.cast.cat) return; const c = Math.cos(this.rot), s = Math.sin(this.rot), list = [];
    for (const v of V2) { const e = v.m.elements, nx = -e[8], nz = -e[10], wx = nx * c - nz * s, wz = nx * s + nz * c, k = wx * .515 + wz * .857; if (k > .2) list.push({ v, k: k + e[13] * .06 + this.rng() * .5 }); } list.sort((a, b) => b.k - a.k);
    const who = ['nap', 'cat', 'kid', 'dog'], at = (this.sectionId * 3 + Math.round(Math.abs(this.x) + Math.abs(this.z))) % 4; for (let i = 0; i < Math.min(2, list.length); i++) { const v = list[i].v, w = this.wins[v.me], kind = who[(at + i * (1 + at % 2)) % 4]; if (this.seen.some(a => a.kind === kind)) continue; if (!w.lit) { w.lit = true; w.at = 1.1 + i * .3; } this.seen.push({ kind, v, t: -(1.55 + i * .75), up: 0, stay: kind === 'cat' ? 60 : 4.5 + this.rng() * 3 }); }
  }
  /** Cat washes its hands of it all, sleepyhead yawns, the kid jumps, the dog cannot believe its luck. */
  household(dt) {
    for (const a of this.seen) {
      a.t += dt; if (a.t < 0) continue; const T = a.t, cy = a.stay + 9, q = T % cy, goal = q < a.stay ? 1 : 0; if (!goal && !a.up) continue; a.up = clamp(a.up + (goal ? dt * 5 : -dt * 3)); const u = a.up, pop = goal ? 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2 : u, h = Math.min(a.v.h * .98, a.v.w * 1.15);
      let y = 0, lean = 0, sy = 1; if (a.kind === 'nap') { const y0 = smoothstep(.7, 1.3, q) * (1 - smoothstep(2.1, 2.5, q)); sy = 1 + .16 * y0; lean = Math.sin(q * 1.3) * .07 * (1 - y0); } else if (a.kind === 'kid') y = Math.abs(Math.sin(q * 8)) * .12 * (q < 3 ? 1 : .2); else if (a.kind === 'dog') { y = Math.abs(Math.sin(q * 6.5)) * .05; lean = Math.sin(q * 13) * .09; } else lean = Math.sin(T * .7) * .03;
      M.copy(a.v.m).multiply(trs(M2, a.kind === 'cat' ? -a.v.w * .12 : 0, y * h, 0, 0, 0, lean, h, Math.max(1e-4, h * sy * pop), 1)); this.parts.move(this.b.cast[a.kind], u > .01 ? M : ZERO);
      if (a.kind === 'cat') { const w = Math.sin(T * 1.9) + .5 * Math.sin(T * 5.1); M.copy(a.v.m).multiply(trs(M2, a.v.w * .16, 0, 0, 0, 0, -.35 + w * .28, h * .8, Math.max(1e-4, h * .8 * pop), 1)); this.parts.move(this.b.cast.tail, u > .01 ? M : ZERO); }
    }
  }

  launch(c, ctx) {
    c.state = 1; c.lt = 0; const f = this.b.foot[0], hw = (f.hw || f.r) + .9, hd = (f.hd || f.r) + .9, L = ctx?.level, side = Math.sign(c.c.x - f.x) || 1;
    const ok = (x, z) => { const q = this.world(x, 0, z); if (!L) return true; for (const [a, b] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) { const i = Math.floor((q.x + a + L.size / 2) / .2), j = Math.floor((q.z + b + L.size / 2) / .2); if (i < 0 || j < 0 || i >= L.N || j >= L.N || L.road[j * L.N + i] || L.solid[j * L.N + i]) return false; } return true; };
    if (!c.d) { c.d = new THREE.Vector3(c.c.x - f.x || side * .01, 0, c.c.z - (f.z || 0)); const l = Math.hypot(c.d.x, c.d.z) || 1; c.d.set(c.d.x / l, -1.1, c.d.z / l).normalize(); c.run = Math.min(1.1, Math.max(.5, hw * .5)); }
    // it creeps, lets go, runs to the eave, then drops with all its weight
    const A = 13, G = 19, d = c.d, ts = Math.sqrt(2 * c.run / A), v = A * ts, y0 = c.c.y + d.y * c.run, vy = d.y * v; c.ts = ts; c.A = A; c.G = G; c.T = ts + (vy + Math.sqrt(vy * vy + 2 * G * Math.max(.1, y0 - .4))) / G; const tf = c.T - ts; let good = false, k = 1;
    for (const q of [1, .7, .45, 1.35]) { if (ok(c.c.x + d.x * (c.run + v * tf * q), c.c.z + d.z * (c.run + v * tf * q))) { good = true; k = q; break; } } c.good = good; c.v.set(d.x * v * k, vy, d.z * v * k); c.ax.set(d.z, 0, -d.x).normalize(); c.w = 1.1 + this.rng() * .7;
    if (ctx?.fx) for (let i = 0; i < 5; i++) { const q = this.world(c.c.x + (this.rng() - .5) * 1.6, c.c.y + .2, c.c.z + (this.rng() - .5) * 1.6); ctx.fx.powder(q.x, q.y, q.z, (this.rng() - .5) * 3, 1 + this.rng() * 1.6, (this.rng() - .5) * 3, .45, .9); }
  }
  update(dt, t, ctx = this.ctx) {
    this.clock += dt; for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].t <= this.clock) { const q = this.queue[i]; this.queue.splice(i, 1); q.fn(); }
    let sy = 1, sw = 1, shx = 0, shz = 0, moved = false;
    if (this.awake && this.t < 6) {
      this.t += dt; const T = this.t; moved = true;
      if (T < .15) { const k = Math.sin(T / .15 * PI / 2); sy = 1 - .15 * k; sw = 1 + .07 * k; } else if (T < .3) { const k = (T - .15) / .15; sy = lerp(.85, 1.1, k * k * (3 - 2 * k)); sw = lerp(1.07, .955, k); } else { const q = T - .3, e = Math.exp(-5.2 * q); sy = 1 + .1 * e * Math.cos(q * 19); sw = 1 - .045 * e * Math.cos(q * 19); }
      this.household(dt); if (T > .22) { const q = T - .22, a = .17 * Math.min(1, q / .12) * Math.exp(-3.6 * Math.max(0, q - .25)); shx = a * Math.sin(q * TAU * 5.4); shz = a * .3 * Math.sin(q * TAU * 5.4 + 1.3); }
      for (const p of this.b.porches) if (p.lamp) { const k = T < .72 ? 0 : T < .77 ? .9 : T < .85 ? .1 : T < .9 ? .7 : T < .95 ? .3 : 1; if (k !== p.k) this.setPorch(p, k); }
      this.sleeper.flood(smoothstep(.3, .9, T)); if (!this.ringed && T > .3) { this.ringed = true; ctx?.R?.warmRing?.(this.x, this.z); }
      let sum = 0; for (const w of this.wins) { if (w.lit && T > w.at) { const q = T - w.at; this.setWin(w, q < .07 ? .25 : q < .12 ? .08 : .9 + .55 * Math.exp(-q * 5) * smoothstep(.12, .2, q)); } sum += w.k > .5 ? 1 : 0; }
      const lit = this.wins.reduce((n, w) => n + (w.lit ? 1 : 0), 0) || 1, gk = lerp(this.glow.base, .8, sum / lit); if (Math.abs(gk - this.glow.intensity) > .03) this.light(this.glow, gk);
      if (this.hasSnow) { let left = 0; for (const c of this.caps) {
        if (!c.state && T > c.at) this.launch(c, ctx);
        if (c.state === 1) { c.lt += dt; const q = c.lt, on = Math.min(q, c.ts), s0 = .5 * c.A * on * on, r = Math.max(0, q - c.ts), X = c.c.x + c.d.x * s0 + c.v.x * r, Y = c.c.y + c.d.y * s0 + c.v.y * r - .5 * c.G * r * r, Z = c.c.z + c.d.z * s0 + c.v.z * r;
          if (q >= c.T) { c.state = 2; this.parts.move(c.part, ZERO); const px = -c.d.z, pz = c.d.x, wide = .35 + c.vol * 1.1; for (let i = -1; i < 2; i++) { const w = this.world(X + px * i * wide, 0, Z + pz * i * wide); if (ctx?.snow && c.good) ctx.snow.add(w.x, w.z, c.vol / 3, .75); if (ctx?.fx) for (let k = 0; k < 6; k++) { const a = this.rng() * TAU, s = 1.4 + this.rng() * 2; ctx.fx.powder(w.x, .4, w.z, Math.cos(a) * s, .8 + this.rng() * 1.3, Math.sin(a) * s, .5 + c.vol * .5, .7 + this.rng() * .5); } } if (c.vol > .3) { ctx?.R?.kick?.(0, -1.5 * c.vol, 0); ctx?.audio?.play('land', { power: .25 + c.vol * .5, gain: .55, pan: clamp((this.x - (ctx.plow?.x ?? 0)) / 14, -1, 1) }); } }
          else { const s = 1 - (c.good ? .12 : .75) * smoothstep(.55, 1, q / c.T); M.makeRotationFromQuaternion(Q.setFromAxisAngle(c.ax, Math.min(.75, c.w * r) + Math.sin(q * 40) * .012 * (q < c.ts ? 1 : 0))).scale(V.set(s, s, s)); M2.makeTranslation(-c.c.x, -c.c.y, -c.c.z); M.multiply(M2); M2.makeTranslation(X, Y, Z); this.parts.move(c.part, M2.multiply(M)); if (ctx?.fx && r > 0 && this.rng() < dt * 40) { const w = this.world(X, Y, Z); ctx.fx.powder(w.x + (this.rng() - .5), w.y + .3, w.z + (this.rng() - .5), 0, .4, 0, .4, .7); } } }
        if (c.state < 2) left++; } if (!left) this.hasSnow = false; }
      if (!this.seen.length && this.b.peeks.length && T > 1.5 && T < 4.4) { const u = smoothstep(1.5, 1.75, T) * (1 - smoothstep(3.9, 4.2, T)), p = this.b.peeks[0], w = Math.sin((T - 1.8) * 11) * .1 * (T > 1.8 && T < 3.6 ? 1 : 0); M.copy(p.m).multiply(trs(M2, 0, 0, 0, 0, 0, w, Math.max(u, .001), Math.max(u, .001), 1)).multiply(p.inv); this.parts.move(p.part, u > .01 ? M : ZERO); }
    }
    else if (this.awake) this.household(dt);
    else if (this.b.cast.cat) { this.breath += dt * .95; const k = Math.sin(this.breath); sy = 1 + .0065 * k; sw = 1 - .002 * k; moved = true; if (this.chimney && ctx?.fx && (this.snore -= dt) < 0) { this.snore = 6.6; ctx.fx.smoke(this.chimney.x, this.chimney.y, this.chimney.z, .13, 2.2); } } // everyone is asleep, and the houses breathe
    if (this.bl > 0) { this.bl -= dt; const q = 1.15 - this.bl; this.setWin(this.blw, this.bl <= 0 ? this.blw.ember : q < .06 ? .3 : q < .11 ? .05 : .7); }
    if (this.wob > .0005) { this.wobT += dt; this.wob *= Math.exp(-4 * dt); shx += this.wob * Math.sin(this.wobT * 30); moved = true; }
    if (this.doorK !== this.doorGoal) { this.doorK += clamp(this.doorGoal - this.doorK, -dt * 1.8, dt * 1.8); const k = this.doorK, a = smoothstep(0, 1, k) * 1.75; for (const d of this.b.doors) { M.copy(d.m).multiply(M2.makeRotationY(a)).multiply(d.inv); this.parts.move(d.part, M); } }
    for (const f of this.b.tick) f(this, dt, t, ctx);
    if (moved) { M.set(sw, shx, 0, 0, 0, sy, 0, 0, 0, shz, sw, 0, 0, 0, 0, 1); this.group.matrix.multiplyMatrices(this.base, M); this.group.matrixWorldNeedsUpdate = true; }
    if (this.awake && this.chimney && this.t > 1 && ctx?.fx) { this.smokeT -= dt; if (this.smokeT < 0) { this.smokeT = this.t < 1.6 ? .06 : .38 + this.rng() * .2; ctx.fx.smoke(this.chimney.x, this.chimney.y, this.chimney.z); } }
  }
  dispose() { this.mesh.geometry.dispose(); }
}

/** Build a home. variant: one of HOME_KINDS (or a number), pal: palette index. */
export function makeHouse(variant, rng, R, pal, mat) {
  const kind = typeof variant === 'number' ? HOME_KINDS[variant % HOME_KINDS.length] : variant, b = new Build(rng); HOMES[kind](b, PAL[(pal ?? rng() * PAL.length | 0) % PAL.length]); b.actors();
  return new House(kind, b, mat || R.makeMaterial({}));
}
export function makeLandmark(kind, rng, R, mat) { const b = new Build(rng); LANDMARKS[kind](b); return new House(kind, b, mat || R.makeMaterial({})); }
