// Everything that flies: powder, smoke, glints, clods that carry real snow, falling snow, light shafts.
// Sprites are fire-and-forget: the CPU writes a birth record, the vertex shader does the motion.
import * as THREE from 'three';
import { GRAVITY } from './plow.js';
import { makePerson } from './folk.js';
import { TAU, clamp, damp, lerp, mulberry32, smoothstep, spring } from './util.js';

const MAX = 1600, CLODS = 220, KIND = { powder: 0, smoke: 1, glint: 2 };

const SPRITE_VERT = (g) => /* glsl */`
in vec4 aA, aB, aC; // position+birth, velocity+life, size kind seed tint
uniform float uNow; uniform vec3 uWind;
out vec2 q; out vec4 vCol; out float vKind, vSeed, vAge;
${g.uniforms}${g.light}
void main(){
  float age = uNow - aA.w, k = age/aB.w; q = position.xy; vKind = aC.y; vSeed = aC.z; vAge = k;
  if (k < 0. || k >= 1.) { gl_Position = vec4(2.,2.,2.,1.); vCol = vec4(0.); return; }
  float drag = vKind < .5 ? 2.6 : vKind < 1.5 ? .9 : 1.5;
  float e = (1.-exp(-drag*age))/drag; vec3 p = aA.xyz + aB.xyz*e;
  float grav = vKind < .5 ? 2.4 : vKind < 1.5 ? -.35 : .2;
  p.y -= grav*(age - e); p += uWind*(age-e)*.8;
  p.y = max(p.y, .04);
  float size = aC.x, a;
  if (vKind < .5) { size *= .45 + 1.5*sqrt(k); a = smoothstep(0.,.06,k)*(1.-k)*(1.-k)*.62; }
  else if (vKind < 1.5) { size *= .5 + 2.4*k; a = smoothstep(0.,.15,k)*(1.-k)*.30; }
  else { size *= sin(3.1416*min(1.,k*1.15)); a = 1.; }
  vec3 light = uAmbSky*1.3 + uMoonCol*(vKind < .5 ? 1.25 : .62) + lampLight(p, vec3(0.,1.,0.), .8) + movingLight(p, normalize(cameraPosition-p), .9)*(vKind < .5 ? 1.05 : .55);
  light *= 1. - .42*uDawn; if (vKind < .5) a *= 1. - .30*uDawn;
  vec3 alb = vKind < .5 ? vec3(.88,.93,1.) : vec3(.62,.64,.74);
  vCol = vec4(alb*light, a); if (vKind > 1.5) vCol = vec4(mix(vec3(.75,.88,1.), vec3(1.,.74,.36), aC.w)*3.2, 1.);
  vec4 v = viewMatrix*vec4(p,1.); float an = aC.z*6.28 + age*(aC.z-.5)*1.6; mat2 rot = mat2(cos(an),sin(an),-sin(an),cos(an));
  v.xy += (vKind > 1.5 ? position.xy : rot*position.xy)*size; gl_Position = projectionMatrix*v;
}`;
const SPRITE_FRAG = /* glsl */`
in vec2 q; in vec4 vCol; in float vKind, vSeed, vAge; uniform sampler2D uDetail; out vec4 o;
void main(){
  float r = dot(q,q);
  if (vKind > 1.5) { // four-point glint
    vec2 a = abs(q); float s = max(0., 1.-a.x*9.*(.35+a.y))*(1.-a.y) + max(0., 1.-a.y*9.*(.35+a.x))*(1.-a.x) + exp(-r*38.)*1.4;
    o = vec4(vCol.rgb*s*smoothstep(1.,.5,max(a.x,a.y)), 0.); return;
  }
  if (r > 1.) discard;
  vec4 d = texture(uDetail, q*.21 + vSeed*vec2(3.1,7.7));
  float n = mix(d.a, d.b, vKind < .5 ? .55 : .15), a = smoothstep(0., .75, (1.-sqrt(r)) * (.35+n*1.3) - vAge*.12) * vCol.a;
  o = vec4(vCol.rgb*a, a);
}`;

const FLAKE_VERT = (g) => /* glsl */`
in vec4 aS; uniform float uNow, uFall; uniform vec3 uDrift, uBox, uWindV; out vec2 q; out vec4 vCol;
${g.uniforms}${g.light}
void main(){
  q = position.xy; float speed = .75 + aS.w*.6;
  vec3 p = aS.xyz*uBox + uDrift*speed;
  p.x += sin(uNow*(.7+aS.w)+aS.x*40.)*.35; p.z += cos(uNow*(.6+aS.z)+aS.y*40.)*.3;
  vec3 lo = uCenter - uBox*vec3(.5,0.,.5); p = lo + mod(p - lo, uBox);
  float on = step(aS.w*.999, uFall); vec3 c = p;
  float close = step(.86, fract(aS.w*7.31)); // a few drift past right in front of the lens
  c = mix(p, mix(p, cameraPosition, .62), close);
  float size = mix(.036 + .03*fract(aS.w*13.7), .045, close);
  vec3 light = uAmbSky*1.7 + uMoonCol*.75 + lampLight(p, vec3(0.,1.,0.), 1.)*1.4 + movingLight(p, normalize(cameraPosition-p), 1.)*1.5;
  vCol = vec4(light, on * mix(.85, .20, close) * smoothstep(0.,.8,p.y));
  vec4 v = viewMatrix*vec4(c,1.); vec3 dv = mat3(viewMatrix)*(uWindV*speed); // smear a touch along the wind
  vec2 dir = normalize(dv.xy+1e-4); float st = 1. + min(length(dv.xy)*.13, 2.8);
  v.xy += (dir*position.x*st + vec2(-dir.y,dir.x)*position.y)*size; gl_Position = projectionMatrix*v;
}`;
const FLAKE_FRAG = `in vec2 q; in vec4 vCol; out vec4 o; void main(){ float a = smoothstep(1.,.25,dot(q,q))*vCol.a; if(a<.01) discard; o = vec4(vCol.rgb*a, a*.22); }`;

const SHAFT_VERT = `in float aT; uniform mat4 uSpin; out float t; out vec3 vN, vW; void main(){ t = aT; vec4 w = modelMatrix*uSpin*vec4(position,1.); vW = w.xyz; vN = mat3(modelMatrix)*mat3(uSpin)*normal; gl_Position = projectionMatrix*viewMatrix*w; }`;
const SHAFT_FRAG = `in float t; in vec3 vN, vW; uniform vec3 uCol; out vec4 o; void main(){ vec3 V = normalize(cameraPosition-vW);
  float f = pow(clamp(abs(dot(normalize(vN),V)),0.,1.), 2.2) * pow(clamp(1.-t,0.,1.), 2.2) * smoothstep(0.,.05,t) * smoothstep(-.05,.5,vW.y); o = vec4(uCol*f, 0.); }`;

export class Fx {
  constructor(R) {
    this.R = R; this.now = 0; this.shakeAmt = 0; this.head = 0; this.lo = MAX; this.hi = -1; this.rnd = mulberry32(4242); this.wind = new THREE.Vector3();
    const u = (value) => ({ value }), g = R.glsl, group = this.group = new THREE.Group(); R.scene.add(group);
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    const quad = () => { const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); return q; };
    const put = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order; o.layers.set(R.LAYER.FX); group.add(o); return o; };

    this.uNow = u(0); const sg = quad();
    this.at = ['aA', 'aB', 'aC'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(n, a); return a; });
    for (let i = 0; i < MAX; i++) { this.at[0].array[i * 4 + 3] = -99; this.at[1].array[i * 4 + 3] = 1; }
    sg.instanceCount = MAX;
    put(sg, R.mat(SPRITE_VERT(g), SPRITE_FRAG, { ...R.uniforms, uNow: this.uNow, uWind: u(this.wind) }, blend), 60);

    const FL = 1900, fg = quad(), s = new Float32Array(FL * 4); for (let i = 0; i < FL * 4; i++) s[i] = this.rnd();
    fg.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); fg.instanceCount = FL;
    this.flake = { uNow: this.uNow, uFall: u(0.3), uDrift: u(new THREE.Vector3()), uWindV: u(new THREE.Vector3()), uBox: u(new THREE.Vector3(44, 15, 60)) };
    this.flakes = put(fg, R.mat(FLAKE_VERT(g), FLAKE_FRAG, { ...R.uniforms, ...this.flake }, blend), 70);

    // light shafts: two headlight cones, two beacon blades
    this.headShaft = put(new THREE.BufferGeometry(), R.mat(SHAFT_VERT, SHAFT_FRAG, { uSpin: u(new THREE.Matrix4()), uCol: u(new THREE.Vector3()) }, { ...blend, side: THREE.DoubleSide }), 61);
    this.headShaft.visible = false;
    this.beaconShaft = put(cones([{ x: 0, y: 0, z: 0, len: 5.5, r0: 0.05, r1: 0.75, dir: 0, flat: 0.6 }, { x: 0, y: 0, z: 0, len: 5.5, r0: 0.05, r1: 0.75, dir: Math.PI, flat: 0.6 }]),
      R.mat(SHAFT_VERT, SHAFT_FRAG, { uSpin: u(new THREE.Matrix4()), uCol: u(new THREE.Vector3()) }, { ...blend, side: THREE.DoubleSide }), 62);

    // the lighthouse: one long blade of light through the falling snow
    this.seaShaft = put(cones([{ x: 0, y: 0, z: 0, len: 62, r0: 0.35, r1: 4.6, dir: 0, tilt: -0.135 }, { x: 0, y: 0, z: 0, len: 62, r0: 0.2, r1: 1.9, dir: 0, tilt: -0.135 }]),
      R.mat(SHAFT_VERT, SHAFT_FRAG.replace('pow(clamp(1.-t,0.,1.), 2.2)', 'pow(clamp(1.-t,0.,1.), 1.1)'), { uSpin: u(new THREE.Matrix4()), uCol: u(new THREE.Vector3()) }, { ...blend, side: THREE.DoubleSide }), 63); this.seaShaft.matrixAutoUpdate = false; this.seaShaft.visible = false;

    // clods: lumpy snowballs. vol > 0 lands as real snow, vol 0 are crumbs rolling off the blade
    const lump = new THREE.IcosahedronGeometry(1, 2), p = lump.attributes.position, seen = new Map(), white = [0.80, 0.88, 1.0];
    for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => (v + 0).toFixed(2)).join(); if (!seen.has(key)) seen.set(key, 0.86 + this.rnd() * 0.24); const k = seen.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); }
    const nn = lump.attributes.normal, vv = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { vv.fromBufferAttribute(p, i).normalize(); nn.setXYZ(i, vv.x, vv.y, vv.z); } // round shading on a lumpy shape
    lump.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).map((_, i) => white[i % 3]), 3)); lump.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(p.count), 1));
    this.clodMesh = new THREE.InstancedMesh(lump, R.makeMaterial({ noCut: true, soft: 0.6, lift: 0.18 }), CLODS); this.clodMesh.frustumCulled = false; this.clodMesh.count = 0; this.clodMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.clodMesh.userData.big = 0; R.flying = this.clodMesh; group.add(this.clodMesh);
    this.c = Array.from({ length: CLODS }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, vol: 0, spin: 0, a: 0, ax: new THREE.Vector3(), t: 0, puff: 0, life: 9, power: 0 }));
    this.live = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this.plumeAcc = 0; this.crumbAcc = 0; this.exAcc = 0;
    // the load: one lumpy roll of snow turning over and over against the blade
    const NA = 18, NX = 22, pos = [], idx = [], lum = Array.from({ length: 64 }, () => this.rnd());
    for (let i = 0; i <= NX; i++) for (let k = 0; k <= NA; k++) {
      const u = i / NX * 2 - 1, a = (k % NA) / NA * TAU, L = lum[(i * 7 + (k % NA) * 13) % 64], M = lum[((i >> 1) * 5 + ((k % NA) >> 1) * 11) % 64], ends = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 5)), r = ends * (0.80 + 0.17 * L + 0.20 * M);
      pos.push(u, Math.cos(a) * r, Math.sin(a) * r); if (i < NX && k < NA) { const q = i * (NA + 1) + k, s = q + NA + 1; idx.push(q, q + 1, s, q + 1, s + 1, s); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals(); const nv = pos.length / 3, na = rg.attributes.normal;
    for (let i = 0; i <= NX; i++) { const a = i * (NA + 1), b = a + NA; vv.set(na.getX(a) + na.getX(b), na.getY(a) + na.getY(b), na.getZ(a) + na.getZ(b)).normalize(); na.setXYZ(a, vv.x, vv.y, vv.z); na.setXYZ(b, vv.x, vv.y, vv.z); }
    rg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3).map((_, i) => white[i % 3]), 3)); rg.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(nv), 1));
    this.roll = new THREE.Mesh(rg, R.makeMaterial({ noCut: true, soft: 0.42, lift: 0.03 })); this.roll.castShadow = true; this.roll.frustumCulled = false; this.roll.rotation.order = 'YXZ'; this.roll.visible = false; group.add(this.roll); this.rollR = 0; this.rollA = 0;
    this.body = { p: { x: 0, v: 0 }, r: { x: 0, v: 0 }, y: { x: 0, v: 0 }, b: { x: 0, v: 0 } };
    this.onLand = null; this.snow = null;
  }

  /** Swaps in a new level: forgets everything in flight. */
  reset(snow) {
    this.snow = snow; for (const c of this.c) c.on = false; this.live = 0; this.shakeAmt = 0; this.rollR = 0; this.roll.visible = false;
    const a = this.at[0].array; for (let i = 3; i < a.length; i += 4) a[i] = -99; this.lo = 0; this.hi = MAX - 1;
  }

  emit(kind, x, y, z, vx, vy, vz, size, life, tint = 0) {
    const i = this.head; this.head = (i + 1) % MAX; const A = this.at[0].array, B = this.at[1].array, C = this.at[2].array, o = i * 4;
    A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = this.now;
    B[o] = vx; B[o + 1] = vy; B[o + 2] = vz; B[o + 3] = life;
    C[o] = size; C[o + 1] = kind; C[o + 2] = this.rnd(); C[o + 3] = tint;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  powder(x, y, z, vx = 0, vy = 1, vz = 0, size = 0.5, life = 0.9) { this.emit(KIND.powder, x, y, z, vx, vy, vz, size, life); }
  smoke(x, y, z, size = 0.32, life = 3.4) { const r = this.rnd; this.emit(KIND.smoke, x, y, z, (r() - 0.5) * 0.2, 0.7 + r() * 0.3, (r() - 0.5) * 0.2, size, life); }
  glint(x, y, z, warm = 0, size = 0.42) { this.emit(KIND.glint, x, y, z, 0, 0.35, 0, size, 0.55 + this.rnd() * 0.35, warm); }
  shake(a) { this.shakeAmt = Math.min(1, Math.max(this.shakeAmt, a)); }
  poof(x, y, z, k = 1) { const r = this.rnd, n = 3 + (k * 6 | 0); for (let i = 0; i < n; i++) { const a = r() * TAU, s = (0.6 + r() * 1.6) * (0.6 + k); this.powder(x, y + 0.1, z, Math.sin(a) * s, 0.5 + r() * 1.5 * k, Math.cos(a) * s, 0.28 + r() * 0.4 * (0.6 + k), 0.5 + r() * 0.7); } }

  spawnClod() { for (const c of this.c) if (!c.on) { const r = this.rnd; c.on = true; c.t = 0; c.puff = r() * 0.05; c.a = r() * TAU; c.ax.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); return c; } return null; }

  /** The heave: the load leaves as tumbling clods that carry all of its volume. */
  clods({ x, z, h, dir, dist, vol, n, aim = 0, top = 0, half = 1.3 }) {
    const r = this.rnd, count = Math.round(clamp(12 + n * 26, 6, 42)), weights = []; let sum = 0; this.R.kick(Math.sin(dir) * 9 * n, 2.5 * n, -Math.cos(dir) * 9 * n);
    for (let i = 0; i < count; i++) { const w = 0.05 + r() ** 3.5 * 3.4; weights.push(w); sum += w; }
    const rx = Math.cos(h), rz = Math.sin(h), dx = Math.sin(dir), dz = -Math.cos(dir), px = Math.cos(dir), pz = Math.sin(dir);
    for (const w of weights) {
      const v = vol * w / sum, c = this.spawnClod(); if (!c) { this.snow.add(x + dx * dist, z + dz * dist, v, 0.5); continue; }
      const across = (r() * 2 - 1) * half * 0.85, up = 0.35 + r() * 0.9, fwd = 0.1 + r() * 0.6;
      c.x = x + rx * across + Math.sin(h) * fwd; c.y = up; c.z = z + rz * across - Math.cos(h) * fwd;
      const spread = lerp(1, 0.42, aim), reach = dist * (1 + (r() + r() - 1) * 0.36 * spread), lat = across * lerp(0.62, 0.30, aim) + (r() - 0.5) * 0.7 * spread;
      const tx = x + dx * reach + px * lat, tz = z + dz * reach + pz * lat, T = 0.56 + reach * 0.043 + r() * 0.34 + top * 0.07; // different hang times pull the load apart in the air
      c.vx = (tx - c.x) / T; c.vz = (tz - c.z) / T; c.vy = (top - c.y) / T + GRAVITY * T / 2;
      c.vol = v; c.r = clamp(Math.cbrt(v * 0.24) * (0.85 + r() * 0.2), 0.05, 0.46); c.spin = (3 + r() * 9) * (r() < 0.5 ? -1 : 1); c.power = n; c.life = 9;
    }
    for (let i = 0; i < 6 + n * 16; i++) { // loose crumbs
      const c = this.spawnClod(); if (!c) break; const a = (r() * 2 - 1) * half, s = dist * (0.5 + r() * 0.9); c.x = x + rx * a; c.y = 0.4 + r() * 0.8; c.z = z + rz * a; c.vx = dx * s + px * (r() - 0.5) * 2.5; c.vz = dz * s + pz * (r() - 0.5) * 2.5; c.vy = 2.5 + r() * 4.5; c.vol = 0; c.r = 0.04 + r() ** 2 * 0.1; c.spin = 12; c.life = 0.9 + r() * 0.8;
    }
    for (let i = 0; i < 16 + n * 34; i++) { // the powder that leaves with it
      const a = (r() * 2 - 1) * half, s = 3 + r() * dist * 2.6; this.powder(x + rx * a, 0.3 + r() * 0.8, z + rz * a, dx * s + px * (r() - 0.5) * 1.6, 1.8 + r() * 3.4, dz * s + pz * (r() - 0.5) * 1.6, 0.4 + r() * 0.7 * (0.5 + n), 0.7 + r() * 0.9);
    }
  }
  /** Snow blower stream: one parcel per call. */
  stream({ x, z, dir, dist, vol, top = 0 }) {
    const c = this.spawnClod(), r = this.rnd, dx = Math.sin(dir), dz = -Math.cos(dir); if (!c) { this.snow.add(x + dx * dist, z + dz * dist, vol, 0.5); return; }
    const reach = dist * (0.93 + r() * 0.14), T = 0.8 + reach * 0.045, sx = (r() - 0.5) * 0.7, sz = (r() - 0.5) * 0.7;
    c.x = x + dx * 0.5; c.y = 1.7; c.z = z + dz * 0.5; c.vx = (dx * reach + sx) / T; c.vz = (dz * reach + sz) / T; c.vy = (top - c.y) / T + GRAVITY * T / 2;
    c.vol = vol; c.r = clamp(Math.cbrt(vol * 0.2), 0.05, 0.2); c.spin = 9; c.power = 0.12; c.life = 9;
    for (let i = 0; i < 2; i++) this.powder(c.x, c.y, c.z, c.vx * 1.15 + (r() - 0.5), c.vy + (r() - 0.5), c.vz * 1.15 + (r() - 0.5), 0.3 + r() * 0.35, 0.8 + r() * 0.5);
  }

  /** Plume, tumbling crumbs and exhaust around the working plow. */
  work(p, dt) {
    const r = this.rnd, b = p.blade, s = Math.sin(b.h), c = Math.cos(b.h), half = p.bladeW / 2, v = p.speedN, carve = p.carve * smoothstep(0.12, 0.6, v);
    this.pose(p, dt); this.life(p, dt);
    this.plumeAcc += dt * carve * (62 + 60 * p.flow);
    while (this.plumeAcc > 1) {
      this.plumeAcc--; const out = p.angle < -0.05 ? -1 : p.angle > 0.05 ? 1 : r() < 0.5 ? -1 : 1, side = r() < 0.9 ? (r() < 0.8 ? out : -out) * half * (0.94 + r() * 0.2) : (r() * 2 - 1) * half; // it leaves at the ends, so the yellow stays clear
      const lat = Math.sign(side) * (0.8 + r() * 2.4) * (0.4 + v), f = 0.25 + r() * 0.35, up = 0.6 + r() * 2.4 * v;
      this.powder(b.x + c * side + s * f, 0.25 + r() * 0.65, b.z + s * side - c * f, p.vx * 0.75 + c * lat, up, p.vz * 0.75 + s * lat, 0.22 + r() * 0.5 * (0.5 + v), 0.5 + r() * 0.8);
    }
    this.crumbAcc += dt * p.carve * v * 26;
    while (this.crumbAcc > 1) {
      this.crumbAcc--; const k = this.spawnClod(); if (!k) break; const side = (r() * 2 - 1) * half * 0.95, f = 0.3 + r() * 0.3;
      k.x = b.x + c * side + s * f; k.z = b.z + s * side - c * f; k.y = this.snow.heightAt(k.x, k.z) + 0.12; const push = 1.2 + r() * 2.2, l = side * 0.7 + (r() - 0.5);
      k.vx = p.vx + s * push + c * l; k.vz = p.vz - c * push + s * l; k.vy = 0.7 + r() * 1.7; k.vol = 0; k.r = 0.045 + r() ** 2 * 0.13; k.spin = 8 + r() * 10; k.life = 0.5 + r() * 0.7;
    }
    // the curl: heavier lumps peel off the outer end, tumble once and settle on the bank
    this.curlAcc = (this.curlAcc || 0) + dt * p.carve * v * (0.35 + 0.65 * clamp(p.loadN)) * 34;
    while (this.curlAcc > 1) {
      this.curlAcc--; const k = this.spawnClod(); if (!k) break; const out = p.angle < -0.05 ? -1 : p.angle > 0.05 ? 1 : r() < 0.5 ? -1 : 1, side = (r() < 0.78 ? out : -out) * half * (0.9 + r() * 0.16), f = 0.05 + r() * 0.45, l = Math.sign(side) * (1.3 + r() * 2.1);
      k.x = b.x + c * side + s * f; k.z = b.z + s * side - c * f; k.y = 0.35 + r() * 0.45; k.vx = p.vx * 0.55 + c * l; k.vz = p.vz * 0.55 + s * l; k.vy = 1.7 + r() * 1.9; k.vol = 0; k.r = 0.07 + r() ** 2 * 0.17; k.spin = 5 + r() * 7; k.life = 0.65 + r() * 0.6;
    }
    this.exAcc += dt * (2.4 + p.throttle * 7 + p.strain * 12); const e = p.v.exhaust;
    if (this.exAcc > 1 && e) { this.exAcc = 0; this._p.copy(e).applyMatrix4(p.group.matrixWorld); this.emit(KIND.smoke, this._p.x, this._p.y, this._p.z, p.vx * 0.3, 1.1 + p.throttle, p.vz * 0.3, 0.17 + r() * 0.12 + p.strain * 0.14, 0.9 + r() * 0.8); }
  }

  /** Small things that go on whether or not you look: an owl, a falling star, roof snow on the wind, a bulb that hiccups, and snowmen who watch you leave. */
  life(p, dt) {
    const L = p.level, r = this.rnd, F = L.field, env = this.R.env, night = 1 - smoothstep(0.4, 0.65, env.dawn); if (this.town !== L) this.moveIn(L);
    const beam = L.beam, sh = this.seaShaft; sh.visible = !!beam && beam.intensity > 0.02; if (sh.visible) { sh.matrix.makeTranslation(beam.x, this.lens, beam.z); sh.matrixWorldNeedsUpdate = true; sh.material.uniforms.uSpin.value.makeRotationY(-beam.angle); sh.material.uniforms.uCol.value.set(1, 0.86, 0.56).multiplyScalar(beam.intensity * (0.26 + 0.10 * Math.sin(this.now * 7) * Math.sin(this.now * 3.1))); }
    // loose snow smokes off the ridges of sleeping roofs
    if ((this.ridge -= dt) < 0 && L.houses.length) { this.ridge = 0.05 + 0.32 * (1 - env.wind) + r() * 0.1; const h = L.houses[r() * L.houses.length | 0]; if (!h.awake && h.caps.length && (h.x - p.x) ** 2 + (h.z - p.z) ** 2 < 900) { const c = h.caps[r() * h.caps.length | 0], q = h.world(c.c.x, c.c.y + 0.3, c.c.z), w = this.wind.x * 1.6; this.powder(q.x + (r() - 0.5) * 2, q.y, q.z + (r() - 0.5) * 2, w + r(), 0.35 + r() * 0.4, w * 0.4, 0.35 + r() * 0.3 + env.wind * 0.25, 1.1 + r()); } }
    if ((this.bulb -= dt) < 0) { this.bulb = 7 + r() * 16; const lit = L.lamps[r() * L.lamps.length | 0]; if (lit && lit.prop && lit.intensity > 0.5) F.flicker(lit.prop); }
    // snowmen only turn round when you are driving away
    for (const s of this.men) { const dx = p.x - s.x, dz = p.z - s.z, d = dx * dx + dz * dz; if (d < 14 || d > 420 || p.vx * dx + p.vz * dz < 0.5) continue; const want = Math.atan2(dx, -dz); let a = want - s.h; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 0.12) F.face(s, s.h + clamp(a, -dt * 1.5, dt * 1.5)); }
    // a falling star crosses low over the roofs
    const st = this.star; if (L.id === 'cul-de-sac' || L.id === 'the-big-one' || L.id === 'title') { if (st.t < 0) { if ((st.wait -= dt) < 0 && night > 0.5) { const C = this.R.uniforms.uCenter.value, a = r() * 0.5 + 0.2, D = Math.min(24, this.R.camera.position.distanceTo(C) * 0.5); st.t = 0; st.wait = 26 + r() * 34; st.vx = -Math.cos(a) * 34; st.vz = Math.sin(a) * 34; st.x = C.x - st.vx * 0.55 + 4; st.z = C.z - st.vz * 0.55 + 7 - D * 0.2; st.y = 13; st.L = this.R.lamps.add({ x: st.x, z: st.z, h: 5, color: [0.62, 0.8, 1], radius: 8, intensity: 0 }); } }
      else { st.t += dt; const k = st.t / 1.15; for (let i = 0; i < 5; i++) { const q = i / 5 * dt; this.emit(KIND.glint, st.x + st.vx * q + (r() - 0.5) * 0.3, st.y + (r() - 0.5) * 0.3, st.z + st.vz * q + (r() - 0.5) * 0.3, st.vx * 0.04, -0.4, st.vz * 0.04, (i ? 0.10 + r() * 0.16 : 0.5) * (1 - k * 0.4), i ? 0.2 + r() * r() * 1.3 : 0.12, r() * 0.3); } st.x += st.vx * dt; st.z += st.vz * dt; st.y -= 4 * dt; st.L.x = st.x; st.L.z = st.z; st.L.intensity = Math.sin(Math.PI * clamp(k)) * 0.75 * night + 0.005 * (st.t * 60 & 1); if (k >= 1) { this.R.lamps.remove(st.L); st.L = null; st.t = -1; } } }
    this.owlLife(p, dt, night);
  }
  /** New town, new residents. */
  moveIn(L) {
    this.town = L; this.men = L.field.lists.get('snowman') || []; this.ridge = 1; this.bulb = 12; if (this.star?.L) this.R.lamps.remove(this.star.L); this.star = { t: -1, wait: L.id === 'title' ? 9 : 22, L: null }; const light = L.houses.find((h) => h.kind === 'lighthouse'); this.lens = light ? light.b.lens.y : 9;
    const o = this.owl ||= { sit: makePerson('owl', this.R), fly: makePerson('owlFly', this.R) }; o.sit.scale.setScalar(1.6); o.fly.scale.setScalar(1.6); o.sit.rotation.order = o.fly.rotation.order = 'YXZ'; L.group.add(o.sit, o.fly);
    o.trees = []; const lim = L.bounds.half - 5; for (const [k, H] of [['pineA', 5.6], ['pineC', 6.6], ['pineB', 4.3]]) for (const t of L.field.lists.get(k) || []) if (Math.abs(t.x) < lim && Math.abs(t.z) < lim) o.trees.push({ x: t.x, z: t.z, y: H * t.s, t }); o.at = o.trees.length ? o.trees[this.rnd() * o.trees.length | 0] : null; o.sit.visible = !!o.at; o.fly.visible = false; o.k = -1; o.h = 0; o.blink = 2; o.head = 0;
  }
  owlLife(p, dt, night) {
    const o = this.owl; if (!o.at) return; const t = this.now;
    if (o.k < 0) { const a = o.at; if (a.t.gone) { const b = o.trees.find((q) => !q.t.gone); if (b) o.at = b; else o.sit.visible = false; return; } const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz); let e = Math.atan2(dx, -dz) - o.h; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) > 0.35) o.turn = true; if (o.turn) { o.h += clamp(e, -dt * 5, dt * 5); if (Math.abs(e) < 0.03) o.turn = false; }
      if ((o.blink -= dt) < 0) o.blink = 2 + this.rnd() * 4; const shut = o.blink < 0.13 ? 0.94 : 1; o.sit.position.set(a.x, a.y - 0.12, a.z); o.sit.rotation.set(0, -o.h, Math.sin(t * 0.7) * 0.03); o.sit.scale.set(1.6, 1.6 * shut * (1 + 0.012 * Math.sin(t * 2.2)), 1.6);
      if ((d < 4.6 || a.t.wob > 0.02) && o.trees.length > 1) { let b = null; for (let i = 0; i < 9; i++) { const q = o.trees[this.rnd() * o.trees.length | 0], l = Math.hypot(q.x - a.x, q.z - a.z), m = Math.hypot(q.x - p.x, q.z - p.z); if (q !== a && l > 6 && m > 6 && (!b || l < b.l)) b = { q, l }; } if (b) { o.from = a; o.at = b.q; o.k = 0; o.len = b.l / 6.5; o.sit.visible = false; o.fly.visible = true; for (let i = 0; i < 6; i++) this.powder(a.x + (this.rnd() - 0.5), a.y, a.z + (this.rnd() - 0.5), (this.rnd() - 0.5) * 2, 0.4, (this.rnd() - 0.5) * 2, 0.35, 0.9); } }
      return; }
    o.k += dt / o.len; const k = clamp(o.k), a = o.from, b = o.at, e = k * k * (3 - 2 * k), flap = Math.sin(t * 15) * smoothstep(1, 0.8, k); o.fly.position.set(lerp(a.x, b.x, e), lerp(a.y, b.y, e) + Math.sin(k * Math.PI) * 2.4 + flap * 0.12, lerp(a.z, b.z, e)); const h = Math.atan2(b.x - a.x, -(b.z - a.z)); o.fly.rotation.set(0.12 - k * 0.5, -h, Math.sin(k * 6) * 0.15); o.fly.scale.set(1.6 * (0.75 + 0.25 * Math.abs(flap)), 1.6 * (0.3 + flap * 1.6 || 0.01), 1.6);
    if (o.k >= 1) { o.k = -1; o.h = h; o.sit.visible = true; o.fly.visible = false; this.poof(b.x, b.y - 0.3, b.z, 0.35); }
  }

  /** Weight you can see: the body squats under load, leans out of turns, winds up and springs back on a heave; the load rolls against the blade. */
  pose(p, dt) {
    const v = p.v, B = this.body, load = clamp(p.loadN), pre = p.heaveT >= 0 && p.heaveT < 0.09, up = p.heaveT >= 0.09 && p.heaveT < 0.24, t = this.now;
    if (v.body) {
      spring(B.p, -load * 0.030 - p.strain * 0.030 - (pre ? 0.16 : 0) + (up ? 0.15 : 0) + clamp((p.accel || 0) * 0.004, -0.05, 0.05), 230, 13, dt); spring(B.r, clamp(p.w * p.speed * 0.013, -0.12, 0.12) + p.angle * load * 0.09, 120, 10, dt); spring(B.y, -load * 0.03 - (pre ? 0.07 : 0) + (up ? 0.10 : 0), 260, 14, dt);
      const shiver = p.strain * 0.006 * Math.sin(t * 74); v.body.rotation.set(B.p.x + shiver, 0, B.r.x); v.body.position.y = B.y.x + shiver;
    }
    if (v.blade) { spring(B.b, up ? 0.5 : pre ? -0.22 : 0, 420, 17, dt); v.blade.rotation.x += B.b.x; }
    const H = p.spec.bladeH, m = this.roll, down = p.heaveT < 0.09 && p.lift < 0.5 && !p.spec.blower, want = down && load > 0.08 ? H * (0.20 + 0.40 * smoothstep(0.05, 1, load)) : 0;
    this.rollR = damp(this.rollR, want, want < this.rollR ? 26 : 7, dt); m.visible = this.rollR > 0.06; if (!m.visible) return;
    const q = this.rollR, b = p.blade, s = Math.sin(b.h), c = Math.cos(b.h); this.rollA -= p.speed * dt / (q * 1.15); const wob = Math.sin(this.rollA * 2) * 0.03 * q;
    m.position.set(b.x + s * (q * 1.12 - 0.12), q * 1.12 + wob, b.z - c * (q * 1.12 - 0.12)); m.rotation.set(this.rollA, -b.h, 0); m.scale.set(p.bladeW * 0.515, q, q);
  }

  /** Shafts follow this vehicle's own lamps. */
  setVehicle(v) { this.headShaft.geometry.dispose(); this.headShaft.geometry = cones(v.headlights.map((l) => ({ x: l.x, y: l.y, z: l.z, len: 8.5, r0: 0.1, r1: 1.9, dir: 0, tilt: -0.1 }))); }
  shafts(p, night, wet) {
    const h = this.headShaft, b = this.beaconShaft; h.matrixAutoUpdate = b.matrixAutoUpdate = false; h.matrix.copy(p.group.matrixWorld); h.matrixWorldNeedsUpdate = true;
    h.material.uniforms.uCol.value.set(1, 0.84, 0.6).multiplyScalar(night * (0.16 + 0.16 * wet));
    this._p.copy(p.v.beacon).applyMatrix4(p.group.matrixWorld); b.matrix.makeTranslation(this._p.x, this._p.y, this._p.z); b.matrixWorldNeedsUpdate = true;
    b.material.uniforms.uSpin.value.makeRotationY(-p.beaconA); b.material.uniforms.uCol.value.set(1, 0.38, 0.05).multiplyScalar(night * (0.30 + 0.2 * wet)); h.visible = b.visible = night > 0.01;
  }

  update(dt) {
    this.now += dt; this.uNow.value = this.now; const env = this.R.env, S = this.snow; this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.8);
    const gust = env.wind * (0.8 + 0.35 * Math.sin(this.now * 0.31) + 0.2 * Math.sin(this.now * 0.83)); this.wind.set(gust, 0, gust * 0.35);
    const gale = 1 + 2.6 * smoothstep(0.8, 1, env.wind) * (0.75 + 0.45 * Math.sin(this.now * 0.7)), w = this.flake.uWindV.value.set(gust * 2.6 * gale, -(1.5 + env.wind * 0.8 + gale * 0.3), gust * 0.9 * gale); this.flake.uDrift.value.addScaledVector(w, dt); this.flake.uFall.value = env.snowfall;
    const D = this.R.camera.position.distanceTo(this.R.uniforms.uCenter.value); this.flake.uBox.value.set(D * 0.8, 15, D); this.flakes.visible = env.snowfall > 0.005;

    let n = 0; const m = this.clodMesh;
    for (const c of this.c) {
      if (!c.on) continue;
      c.t += dt; c.vy -= GRAVITY * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.a += c.spin * dt; let r = c.r;
      const g = S ? S.heightAt(c.x, c.z) : 0;
      if (c.vol > 0) {
        c.puff -= dt; if (c.puff < 0 && c.r > 0.1) { c.puff = 0.035 + this.rnd() * 0.05; this.powder(c.x, c.y, c.z, c.vx * 0.35, c.vy * 0.3, c.vz * 0.35, c.r * (0.9 + this.rnd()), 0.35 + this.rnd() * 0.4); }
        if (c.vy < 0 && c.y <= g + c.r * 0.35) { c.on = false; S.add(c.x, c.z, c.vol, 0.32 + c.r * 1.15); this.poof(c.x, g, c.z, c.r * 1.9); if (c.r > 0.2) { this.R.kick(0, -Math.min(2.6, c.r * 5.5 * c.power), 0); const n = 7; for (let i = 0; i < n; i++) { const a = (i + this.rnd()) / n * TAU, s = 2.2 + c.r * 5; this.powder(c.x, g + 0.12, c.z, Math.sin(a) * s, 0.7, Math.cos(a) * s, 0.3 + c.r * 0.6, 0.6 + this.rnd() * 0.3); } }/* the whump rolls outward */ if (this.onLand) this.onLand(c, g); continue; }
        r *= smoothstep(0, 0.08, c.t) * 0.5 + 0.5;
      } else {
        if (c.y < g + c.r * 0.5 && c.vy < 0) { c.y = g + c.r * 0.5; c.vy *= -0.3; c.vx *= 0.72; c.vz *= 0.72; }
        if (c.t > c.life) { c.on = false; continue; } r *= 1 - smoothstep(c.life * 0.6, c.life, c.t);
      }
      c.now = r; n++;
    }
    let at = 0; if (n) for (let big = 1; big >= 0; big--) { for (const c of this.c) if (c.on && (c.now > 0.12) == big) { this._q.setFromAxisAngle(c.ax, c.a); this._m.compose(this._p.set(c.x, c.y, c.z), this._q, this._s.setScalar(c.now)); this._m.toArray(m.instanceMatrix.array, at * 16); at++; } if (big) m.userData.big = at; } else m.userData.big = 0;
    if (n || m.count) { m.count = n; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, Math.max(1, n) * 16); m.instanceMatrix.needsUpdate = true; } this.live = n;
    if (this.hi >= this.lo) { for (const a of this.at) { a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = MAX; this.hi = -1; }
  }
}

/** Open cones along -z for the light shafts; aT runs 0..1 from lamp to tip. */
function cones(list) {
  const pos = [], nor = [], tt = [], idx = [], n = 20, m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const { x, y, z, len, r0, r1, dir, tilt = 0, flat = 1 } of list) {
    m.makeRotationY(dir).multiply(m2.makeRotationX(tilt)); const b = pos.length / 3;
    for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, r = j ? r1 : r0; v.set(Math.cos(a) * r, Math.sin(a) * r * flat, -j * len).applyMatrix4(m); pos.push(v.x + x, v.y + y, v.z + z);
      v.set(Math.cos(a), Math.sin(a) / flat, (r1 - r0) / len).normalize().applyMatrix4(m); nor.push(v.x, v.y, v.z); tt.push(j);
    }
    for (let i = 0; i < n; i++) { const a = b + i, c = a + n + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  }
  const k = new THREE.BufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); k.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); k.setAttribute('aT', new THREE.Float32BufferAttribute(tt, 1)); k.setIndex(idx); return k;
}
