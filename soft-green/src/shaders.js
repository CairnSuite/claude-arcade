// Every shader in the game. The lawn is drawn as real blades over a ground mesh; both read the same few textures.
// F0: height, slide x, slide z, flattened    F1: brush lean x z, occluder height, squeeze    S: fairway sdf, water sdf, clump noise, cup distance
// M: moss clover wheat satin    L0: normal x z, sun, ambient    L1: local light rgb, gust    W: mown words    N: tiling noise
export const FRAME_VECS = ['uCam', 'uView', 'uSun', 'uSunC', 'uSky', 'uBounce', 'uShade', 'uFogC', 'uTip', 'uRoot', 'uRough', 'uRoughRoot', 'uDry', 'uBall', 'uCup', 'uWind', 'uBloom', 'uTee', 'uLamp', 'uMisc'];
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(std140) uniform Frame { mat4 uVP; ${FRAME_VECS.map((n) => `vec4 ${n};`).join(' ')} };
#define TIME uCam.w
#define SUN uSun.xyz
#define NIGHT uSun.w
uniform sampler2D uF0, uF1, uS, uM, uL0, uL1, uW, uN;
vec2 uvG(vec2 p){ return ((p - vec2(-10., -16.)) / .125 + .5) / vec2(161., 257.); }
vec2 uvL(vec2 p){ return (p + vec2(14., 20.)) / vec2(28., 40.); }
vec2 uvW(vec2 p){ return (p + vec2(10., 16.)) / vec2(20., 32.); }
float h12(vec2 p){ vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float far01(vec2 p){ return smoothstep(0., 7., max(abs(p.x) - 9.6, abs(p.y) - 15.6)); }
float outH(vec2 p){ return far01(p) * (sin(p.x * .35 + p.y * .21) * .55 + sin(p.y * .43 - p.x * .17 + 2.) * .45); }
float height(vec2 p){ return textureLod(uF0, uvG(p), 0.).r + outH(p); }
vec4 enc(vec3 c, float a){ return uMisc.x > .5 ? vec4(c, a) : vec4(sqrt(clamp(c, 0., 8.) * .125), a); }
`;
const LAWN = `
// ---- what grows here ----
float cushion(vec2 p){ p *= 1.55; vec2 i = floor(p), f = p - i; float d = 9.; for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) { vec2 g = vec2(a, b), o = h22(i + g) * .8 + .1; vec2 r = g + o - f; d = min(d, dot(r, r)); } float c = sqrt(max(0., 1. - d * 1.75)); return c * c * (1.6 - .6 * c); }
float silk(vec2 p){ float a = p.x * 3.1 + sin(p.y * 1.5 + p.x) * 1.1 + p.y * .35; float b = .5 + .5 * sin(a + dot(uView.xy, p) * .8); return pow(b, 2.2) * .75 + .25 * pow(.5 + .5 * sin(a * 5.3 + p.y), 4.); }
float band(float v, float w){ float f = abs(fract(v / w * .5) - .5) * 2.; return smoothstep(.5 - .035, .5 + .035, f) * 2. - 1.; }
struct Lawn { vec3 tip, root; float len, wid, soft; vec2 lean; };
Lawn lawnAt(vec2 p, vec4 s, vec4 m, vec2 brush, float word, float plain){
  Lawn L; s.b = max(s.b, -1.); float f = s.r + s.b * .07, cup = s.a;
  float rough = smoothstep(-.03, .05, f), deep = smoothstep(.25, 2.4, f), green = 1. - smoothstep(1.72, 1.77, cup + s.b * .02), fringe = 1. - smoothstep(2.0, 2.06, cup + s.b * .03);
  float tee = uTee.z * (1. - smoothstep(.62, 1.02, length(p - uTee.xy) + s.b * .1)) * .8;
  // mown bands: each pass of the mower lays the blades the other way
  vec2 ax = normalize(uMisc.zw * .89 + vec2(-uMisc.w, uMisc.z) * .46), ac = vec2(ax.y, -ax.x);
  float st = band(dot(p, ac), 1.08) * (1. - plain); vec2 lean = ax * st * .34;
  if (green + tee > .01) { float c1 = band(dot(p, ac), .5), c2 = band(dot(p, ax), .5); lean = mix(lean, (ax * c1 + ac * c2) * .2, max(green, tee)); }
  float wild = rough * (.75 + .5 * s.b);
  lean = mix(lean, vec2(s.b, -s.b * .6) * .35, rough);
  L.len = mix(.19, mix(.33, .56 + .2 * s.b, deep), rough); L.len = mix(L.len, .1, green); L.len = mix(L.len, .12, tee); L.len *= mix(1., .8, (fringe - green) * (1. - rough));
  vec3 hue = mix(vec3(.9, .99, 1.02), vec3(1.07, 1.01, .92), s.b * .5 + .5); L.tip = mix(uTip.rgb * hue, uRough.rgb * (1. + .22 * s.b), rough); L.root = mix(uRoot.rgb, uRoughRoot.rgb, rough);
  L.tip = mix(L.tip, uTip.rgb * vec3(.93, 1.1, 1.12), max(green, tee)); L.root = mix(L.root, uTip.rgb * .42, max(green, tee) * .7);
  L.tip = mix(L.tip, uDry.rgb, rough * smoothstep(.25, .95, s.b) * .34);
  L.wid = mix(1., 1.25, rough); L.soft = 0.;
  float seam = smoothstep(.17, .07, abs(s.r - .3)); L.len *= 1. - .55 * seam; L.tip *= 1. - .2 * seam; L.root *= 1. - .25 * seam;
  // mown words: shaved close and pale
  L.len = mix(L.len, .045, word); L.tip = mix(L.tip, uTip.rgb * vec3(1.5, 1.36, 1.5) + .04, word); L.root = mix(L.root, L.tip * .72, word); lean *= 1. - word;
  if (m.x + m.y + m.z + m.w > .01) {
    L.len = mix(L.len, .075, m.x); L.tip = mix(L.tip, vec3(.085, .2, .02) + uTip.rgb * .07, m.x); L.root = mix(L.root, vec3(.012, .07, .03), m.x); L.wid = mix(L.wid, .8, m.x);
    L.len = mix(L.len, .09, m.y); L.tip = mix(L.tip, vec3(.07, .21, .07), m.y); L.root = mix(L.root, vec3(.015, .07, .035), m.y);
    L.len = mix(L.len, .5 + .12 * s.b, m.z); L.tip = mix(L.tip, vec3(.86, .56, .16), m.z); L.root = mix(L.root, vec3(.22, .12, .03), m.z); L.wid = mix(L.wid, .8, m.z);
    vec2 flow = normalize(vec2(.35 + .5 * sin(p.y * .9 + p.x * .5), -1.)); L.len = mix(L.len, .17, m.w); L.tip = mix(L.tip, vec3(.2, .34, .22), m.w); L.root = mix(L.root, vec3(.13, .24, .16), m.w); L.soft = m.w;
    lean = mix(lean, vec2(0.), max(m.x, m.y)); lean = mix(lean, flow * .95, m.w);
  }
  float bl = min(1., length(brush)); L.lean = lean * (1. - bl * .85) + brush * mix(.62, .4, green); return L;
}
// ---- light ----
vec2 ballShade(vec3 p){ // x sun, y ambient
  vec3 o = uBall.xyz - p; float r = uBall.w, tc = dot(o, SUN), d = sqrt(max(0., dot(o, o) - tc * tc)), l = length(o);
  return vec2(tc > 0. ? mix(1., smoothstep(r * .62, r * 1.22, d), smoothstep(5., 1., tc)) : 1., 1. - .8 * smoothstep(r * 1.95, r * .9, l));
}
vec3 lawnLight(vec3 alb, vec3 N, float sh, float ao, vec3 loc, float t, float glow){
  float rel = dot(N, SUN) / max(.2, SUN.y); rel = rel > 1. ? 1. + (rel - 1.) * .72 : max(rel * .86 + .14, .1);
  vec3 amb = mix(uShade.rgb * 1.15, uSky.rgb, clamp(sh * .6 + .25 * ao, 0., 1.)) * ao * (.72 + .28 * N.y) + uBounce.rgb * ao;
  return alb * (uSunC.rgb * rel * mix(1. - uShade.w, 1., sh) + amb + loc) + alb * uSunC.rgb * (glow * uSunC.w * sh * t);
}
vec3 decodeN(vec4 l){ vec2 s = l.rg * 4. - 2.; return normalize(vec3(-s.x, 1., -s.y)); }
float sheen(vec2 lean){ return dot(lean, normalize(uView.xy * .85 + normalize(SUN.xz) * .5)); }
`;

export const grassVS = `${HEAD}${LAWN}
layout(location=0) in vec4 aB; layout(location=1) in vec2 aV; layout(location=2) in vec2 aT;
out vec3 vC;
void main(){
  float id = aV.x, side = aV.y > .5 ? 1. : -1., t = clamp((fract(aV.y * 2.) - .1) * 1.25, 0., 1.);
  float th = h12(aT + 7.3); vec2 q = aB.xy - .5; if (th > .5) q = q.yx; if (fract(th * 7.) > .5) q.x = -q.x; if (fract(th * 31.) > .5) q.y = -q.y;
  vec2 p0 = aT + q + .5, g = uvG(p0); float keep = clamp((uWind.w - id) * 30., 0., 1.);
  vec4 f0 = textureLod(uF0, g, 0.), f1 = textureLod(uF1, g, 0.), s = textureLod(uS, g, 0.), m = smoothstep(vec4(.3), vec4(.7), textureLod(uM, g, 0.));
  vec2 ww = textureLod(uW, uvW(p0), 0.).rg; float word = ww.r; vec2 p = p0 + f0.yz; float y = height(p); vec4 l0 = textureLod(uL0, uvL(p), 0.), l1 = textureLod(uL1, uvL(p), 0.);
  Lawn L = lawnAt(p0, s, m, f1.xy, word, ww.g);
  float r1 = aB.z, r2 = aB.w, wheat = m.z, ground = y;
  float len = L.len * (.62 + .62 * r1) * keep; len *= 1. - .62 * f0.a * (1. - m.w);
  float moss = 0.; vec2 mg = vec2(0.); if (m.x > .02) { moss = cushion(p0) * m.x; mg = (vec2(cushion(p0 + vec2(.05, 0.)), cushion(p0 + vec2(0., .05))) * m.x - moss) * 5.2; y += moss * .17; }
  len *= smoothstep(uCup.z + .04, uCup.z + .14, length(p - uCup.xy)); if ((ground < -.33 && s.g < .3) || s.b < -1.5) len = 0.;
  if (len <= .002) { gl_Position = vec4(2., 2., 2., 1.); vC = vec3(0.); return; }
  // lean: mower, brush, gust, a private wobble, and room for Nod
  float gust = l1.a, rough = smoothstep(0., .3, s.r), sway = mix(.16, .62, rough) + wheat * .5;
  vec2 lean = L.lean + uWind.xy * gust * sway * (1. - f0.a) * (1. - m.x) + (vec2(r1, r2) - .5) * mix(.5, .85, rough) * (1. - L.soft * .85);
  lean += uWind.xy * sin(TIME * (2.2 + r1 * 1.7) + r2 * 6.28 + p.x) * .05 * uWind.z;
  vec2 bd = p - uBall.xz; float bl = length(bd), br = uBall.w, up = smoothstep(.55, .0, uBall.y - br - y), part = smoothstep(br * 1.75, br * .7, bl) * up;
  lean += bd / max(bl, .02) * part * .5; len *= 1. - part * .1 - .5 * smoothstep(br * .75, br * .3, bl) * up;
  float ring = uBloom.w * exp(-pow((length(p - uBloom.xy) - uBloom.z * 6.4) * 1.5, 2.)); len *= 1. + ring * .5;
  float ll = length(lean); if (ll > .96) { lean *= .96 / ll; ll = .96; }
  vec3 N = decodeN(l0); N = normalize(N + vec3(-mg.x, 0., -mg.y)); vec3 upv = normalize(mix(vec3(0., 1., 0.), N, .55)), tip = upv * sqrt(1. - ll * ll) + vec3(lean.x, 0., lean.y);
  vec3 c = vec3(p.x, y, p.y) + upv * (len * t * .5) + tip * (len * t * mix(.5, .5, t)) ; c += vec3(lean.x, 0., lean.y) * len * t * t * .25 - upv * .015;
  vec2 fd = normalize(vec2(r2 - .5, r1 * r2 - .3) + vec2(1e-3)); vec2 sd = normalize(uView.zw * (dot(fd, uView.zw) < 0. ? -1. : 1.) * 1.1 + fd);
  float w = L.wid * uMisc.y * mix(.8, 1.2, r2) * (t < .25 ? 1. : t < .75 ? .86 : 0.) * mix(1., .75, wheat); c.xz += sd * side * w;
  gl_Position = uVP * vec4(c, 1.);
  // colour
  vec2 bs = ballShade(c); float n3 = r1 * .6 + r2 * .4;
  vec3 tipc = L.tip * mix(vec3(.88, .92, .9), vec3(1.1, 1.06, 1.02), n3); tipc = mix(tipc, uDry.rgb, step(.972, r2) * .4 * (1. - m.x) * (1. - max(m.y, m.w)));
  vec3 root = L.root * mix(1., .5 + .7 * moss, m.x); tipc *= mix(1., .2 + 1.05 * moss, m.x);
  float k = mix(t, 1., L.soft * .4), sh = l0.b * bs.x, ao = l0.a * 2. * bs.y;
  vec3 alb = mix(root, tipc, k * (.55 + .45 * k)); alb *= 1. + sheen(lean - (vec2(r1, r2) - .5) * .3) * mix(.62, .5, rough) * (1. - L.soft * .8) + L.soft * (silk(p0) * 1.5 - .3);
  alb *= 1. - .3 * clamp(-f1.a, -.4, 1.); alb = mix(alb, alb * 1.25 + uTip.rgb * .1, ring);
  vec3 vd = normalize(uCam.xyz - c); float back = pow(max(0., dot(-vd, normalize(vec3(SUN.x, -.35, SUN.z)))), 2.) * .55 + .12;
  vC = lawnLight(alb, N, sh, ao * mix(.5, 1.06, t), l1.rgb * 2., t, back * mix(.6, 1., rough));
}`;
export const flatFS = `${HEAD}
in vec3 vC; out vec4 o; void main(){ o = enc(vC, 1.); }`;

export const groundVS = `${HEAD}${LAWN}
layout(location=0) in vec2 aP; out vec2 v0; out vec3 vP;
void main(){ vec2 g = uvG(aP); vec4 f0 = textureLod(uF0, g, 0.); vec2 p = aP + f0.yz; float y = height(p), m = textureLod(uM, g, 0.).x; if (m > .02) y += cushion(aP) * m * .15; v0 = aP; vP = vec3(p.x, y - .012, p.y); gl_Position = uVP * vec4(vP, 1.); }`;
export const groundFS = `${HEAD}${LAWN}
in vec2 v0; in vec3 vP; out vec4 o;
void main(){
  float cd = length(vP.xz - uCup.xy); if (cd < uCup.z - .005) discard;
  vec2 g = uvG(v0); vec4 f1 = textureLod(uF1, g, 0.), f0 = textureLod(uF0, g, 0.), s = textureLod(uS, g, 0.), m = smoothstep(vec4(.3), vec4(.7), textureLod(uM, g, 0.)), l0 = textureLod(uL0, uvL(vP.xz), 0.), l1 = textureLod(uL1, uvL(vP.xz), 0.);
  vec2 ww = texture(uW, uvW(v0)).rg; float word = ww.r; Lawn L = lawnAt(v0, s, m, f1.xy, word, ww.g);
  vec4 n1 = texture(uN, v0 * .9), n2 = texture(uN, v0 * .23 + .4); float grain = n1.b * .6 + n1.a * .4;
  vec3 alb = mix(L.root, L.tip, mix(.08 + .5 * grain, .62 + .3 * grain, max(word, L.soft))); vec3 N = decodeN(l0);
  if (m.x > .02) { float e = .035, c = cushion(v0), cx = cushion(v0 + vec2(e, 0.)), cz = cushion(v0 + vec2(0., e)); vec2 d = vec2(cx - c, cz - c) / e * .26 * m.x; N = normalize(N + vec3(-d.x, 0., -d.y)); alb = mix(alb, mix(vec3(.012, .06, .03), L.tip * (.5 + .5 * grain), smoothstep(.05, .8, c)), m.x); }
  alb *= 1. + sheen(L.lean) * .55 * (1. - L.soft * .8) + L.soft * (silk(v0) * 1.5 - .3);
  // the cut edge of the mown letters
  float w2 = texture(uW, uvW(v0 + normalize(SUN.xz) * .085)).r; float lip = word * (1. - w2);
  float wet = smoothstep(.34, -.05, s.g) * smoothstep(-.02, -.3, vP.y); alb = mix(alb, mix(vec3(.2, .17, .09), vec3(.05, .13, .12), smoothstep(-.32, -.75, vP.y)) * (.75 + .5 * grain), wet);
  alb = mix(alb, vec3(.16, .09, .045), smoothstep(uCup.z + .09, uCup.z, cd) * .8);
  vec2 bs = ballShade(vP); float sh = l0.b * bs.x * (1. - lip * .72), ao = l0.a * 2. * bs.y * mix(mix(.62, .5, smoothstep(0., .5, s.r)), 1.02, max(max(word, L.soft), max(m.x, wet))) * (1. - lip * .25);
  o = enc(lawnLight(alb, N, sh, ao, l1.rgb * 2., .5, .15 * (1. - wet)), 1.);
}`;

// ---- flowers, clover, seed heads, wheat ears ----
export const decorVS = `${HEAD}${LAWN}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aC; layout(location=2) in vec4 iA; layout(location=3) in vec4 iB; layout(location=4) in vec4 iC;
out vec3 vC; // aC: up the stem 0..1, part (0 stem 1 petal 2 heart), shade     iA: x z size turn     iB: petal rgb, stem length     iC: heart rgb, kind (1 bloom ring, 2 bends little)
void main(){
  vec2 g = uvG(iA.xy); vec4 f0 = textureLod(uF0, g, 0.); vec2 p = iA.xy + f0.yz; float y = height(p); vec4 l0 = textureLod(uL0, uvL(p), 0.), l1 = textureLod(uL1, uvL(p), 0.); vec2 br = textureLod(uF1, g, 0.).xy;
  float mo = textureLod(uM, g, 0.).x; if (mo > .02) y += cushion(iA.xy) * mo * .16;
  float tuft = step(2.5, iC.w), wake = tuft > .5 ? clamp((iC.w - 3.) * 1.02, 0., 1.) : 1.; float open = 1., r = fract(iA.w * 7.31), bloomy = step(.5, iC.w) * step(iC.w, 1.5);
  if (bloomy > .5) { float a = uBloom.z - length(p - uBloom.xy) / 6.4 - r * .35; a *= step(.001, uBloom.w); float k = clamp(a / .55, 0., 1.); open = a <= 0. ? 0. : (1. - exp(-6. * k) * cos(k * 9.)) * step(.01, uBloom.w); }
  if (open <= .001) { gl_Position = vec4(2., 2., 2., 1.); vC = vec3(0.); return; }
  vec2 bd = p - uBall.xz; float bl = length(bd), part = smoothstep(uBall.w * 1.9, uBall.w * .7, bl) * smoothstep(.8, .1, uBall.y - uBall.w - y);
  float flatt = f0.a * .75, stiff = iC.w > 1.5 ? .35 : 1.; if (tuft > .5) stiff = .15; vec2 lean = uWind.xy * l1.a * .5 * stiff + br * .5 + bd / max(bl, .05) * part * 1.2 + uWind.xy * sin(TIME * (1.6 + r * 1.4) + r * 40.) * .07 * stiff + (vec2(r, fract(r * 9.7)) - .5) * .3;
  float ll = length(lean); if (ll > .9) { lean *= .9 / ll; ll = .9; } float H = iB.w * open * (1. - flatt) * (1. - part * .3), s = iA.z * open, up = aC.x;
  float ca = cos(iA.w * 6.283), sa = sin(iA.w * 6.283); vec3 q = aP; if (tuft > .5 && aC.y > .5) { float l = length(q.xz); q.xz *= mix(.3, 1., wake); q.y += l * (1. - wake) * .85; } q.xz = vec2(q.x * ca - q.z * sa, q.x * sa + q.z * ca);
  if (aC.y < .5) q = vec3(uView.z, 0., uView.w) * aP.x + vec3(0., aP.y, 0.);
  // the head tips toward the light and the viewer
  vec3 tl = vec3(lean.x * .7, 1., lean.y * .7) - vec3(uView.x, 0., uView.y) * .42 + (vec3(r, 0., fract(r * 5.3)) - vec3(.5, 0., .5)) * .5; tl = normalize(tl); if (aC.y > .5 && (iC.w < 1.5 || tuft > .5)) q += tl * q.y - vec3(0., q.y, 0.) - vec3(0., dot(q.xz, tl.xz), 0.);
  vec3 c = vec3(p.x, y, p.y) + vec3(lean.x * up * up, sqrt(1. - ll * ll * up * .8) * up, lean.y * up * up) * H + q * s;
  gl_Position = uVP * vec4(c, 1.);
  vec3 alb = aC.y < .5 ? mix(uRoughRoot.rgb, uRough.rgb, .2 + .8 * up) * (iC.w > 1.5 ? 1.15 : 1.) : aC.y < 1.5 ? iB.rgb : iC.rgb; alb *= aC.z;
  vec3 N = normalize(decodeN(l0) + tl * .8); vec2 bs = ballShade(c); float ao = l0.a * 2. * bs.y;
  vC = lawnLight(alb, N, l0.b * bs.x, ao * mix(.55, 1.12, up), l1.rgb * 2., up, aC.y > .5 ? .35 : .2);
}`;

// ---- the lawn-light pass ----
export const quadVS = `#version 300 es
out vec2 vUv; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
export const lightFS = `${HEAD}
in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec4 uOcc[28]; uniform int uOccN; uniform vec4 uGlow[12]; uniform vec4 uGlowC[12]; uniform int uGlowN; uniform vec4 uPole; uniform vec4 uGrab[3], uGrabT[3]; uniform vec4 uCloud; uniform int uSteps;
float hh(vec2 p){ return textureLod(uF1, uvG(p), 0.).b + outH(p); }
void main(){
  vec2 p = vUv * vec2(28., 40.) - vec2(14., 20.); float y = height(p); const float e = .13;
  vec2 sl = vec2(height(p + vec2(e, 0.)) - height(p - vec2(e, 0.)), height(p + vec2(0., e)) - height(p - vec2(0., e))) / (2. * e);
  sl *= 1.85; sl = sl / (1. + .27 * length(sl));
  for (int i = 0; i < 3; i++) { float tn = uGrabT[i].z; if (tn <= .02) continue; vec2 m = p - uGrab[i].zw, pr = vec2(-uGrabT[i].y, uGrabT[i].x); float al = dot(m, uGrabT[i].xy), ac = dot(m, pr); sl += pr * cos(ac * 15.) * tn * .34 * exp(-ac * ac * .55) * exp(-al * al * .22); }
  // ambient from curvature, near and wide
  float a = 0., b = 0.; for (int i = 0; i < 6; i++) { float w = float(i) * 1.0472; vec2 d = vec2(cos(w), sin(w)); a += height(p + d * .3); b += hh(p + d.yx * .85) ; }
  a = a / 6. - y; b = b / 6. - hh(p); float ao = 1. - clamp(a * 6.4, -.2, .52) - clamp(b * 1.2, -.12, .5);
  // sun: march toward it over the blanket and the tall grass
  vec2 sd = normalize(SUN.xz); float tn = SUN.y / max(.05, length(SUN.xz)), sh = 1., st = .12, y0 = y + .05;
  float jit = textureLod(uN, vUv * 9., 0.).a; st *= .7 + .6 * jit;
  for (int i = 0; i < uSteps; i++) { float d = (y0 + st * tn) - hh(p + sd * st); sh = min(sh, d / (st * .17 + .03) + .75); if (sh < 0.) break; st *= 1.23; }
  sh = smoothstep(0., 1., clamp(sh, 0., 1.));
  vec3 P = vec3(p.x, y + .06, p.y);
  for (int i = 0; i < uOccN; i++) { vec4 c = uOcc[i]; vec3 o = c.xyz - P; float r = abs(c.w), tc = dot(o, SUN), d = sqrt(max(0., dot(o, o) - tc * tc)); float k = c.w < 0. ? .45 : 1.;
    if (tc > -r * .5) sh *= 1. - k * (1. - smoothstep(r * .6, r * (1.12 + tc * .12), d)); ao *= 1. - k * .45 * smoothstep(r * 1.9, r * .8, length(o)); }
  if (uPole.w > 0.) { // the pennant and its pole
    vec2 q = p - uPole.xy, dr = -sd; float k = 1. / tn, al = dot(q, dr), ac = abs(dot(q, vec2(-dr.y, dr.x))); float L = uPole.w * k; sh *= 1. - .6 * smoothstep(.05, .015, ac) * step(0., al) * smoothstep(L, L - .1, al);
    vec2 w = normalize(uWind.xy); vec2 f = q - dr * L * .86; float u = dot(f, w), v = abs(dot(f, vec2(-w.y, w.x))); sh *= 1. - .6 * smoothstep(-.02, .04, u) * smoothstep(.17 * (1. - u / .62) + .02, .17 * (1. - u / .62) - .03, v) * step(u, .6);
  }
  vec2 cp = p * .035 + uCloud.xy; float cl = textureLod(uN, cp, 0.).r * .65 + textureLod(uN, cp * 2.3 + .3, 0.).r * .35; sh *= 1. - uCloud.z * smoothstep(.5, .72, cl) * .8;
  vec3 loc = vec3(0.); for (int i = 0; i < uGlowN; i++) { vec3 d = uGlow[i].xyz - P; float q = dot(d, d), r = uGlow[i].w; loc += uGlowC[i].rgb * exp(-q / (r * r)) * (.55 + .45 * clamp(dot(normalize(vec3(-sl.x, 1., -sl.y)), d / sqrt(q + .02)), 0., 1.)); }
  vec2 gp = p * .055 - uWind.xy * uCloud.w; float gu = textureLod(uN, gp, 0.).r * .6 + textureLod(uN, gp * vec2(2.7, 2.1) + .17, 0.).g * .4; gu = smoothstep(.42, .78, gu) * uWind.z;
  o0 = vec4(sl * .25 + .5, sh, clamp(ao, .12, 1.25) * .5); o1 = vec4(loc * .5, gu);
}`;

// ---- water ----
export const waterVS = `${HEAD}
layout(location=0) in vec2 aP; uniform vec4 uBox; out vec2 vP; void main(){ vP = mix(uBox.xy, uBox.zw, aP); gl_Position = uVP * vec4(vP.x, -.3, vP.y, 1.); }`;
export const waterFS = `${HEAD}
in vec2 vP; out vec4 o; uniform vec4 uRing[8]; uniform vec4 uWater, uWaterSky;
void main(){
  float dep = -.3 - height(vP); if (dep < -.02) discard; float sd = textureLod(uS, uvG(vP), 0.).g; if (sd > .32) discard;
  vec2 n = vec2(0.); float t = TIME;
  vec4 a = texture(uN, vP * .11 + vec2(t * .008, t * .005)), b = texture(uN, vP * .19 - vec2(t * .006, -t * .009)); n += (vec2(a.g + b.r, a.r + b.g) - 1.) * .32;
  n += vec2(sin(vP.x * 5. + vP.y * 2.3 + t * 1.1), cos(vP.y * 5.7 - vP.x * 1.7 + t * .9)) * .018; float lines = 0.;
  for (int i = 0; i < 8; i++) { vec4 r = uRing[i]; if (r.w <= 0.) continue; vec2 d = vP - r.xy; float l = length(d), w = l - r.z * 1.25; float e = exp(-w * w * 26.) * r.w * exp(-r.z * 1.1); n += d / max(l, .05) * sin(w * 16.) * e * .8; lines += e * smoothstep(.2, 1., cos(w * 16.)); }
  // rings that lap out from the bank
  float lap = sin((sd + a.r * .35) * 13. + t * 1.1); lines += smoothstep(.86, 1., lap) * smoothstep(-.75, -.05, sd) * .28;
  vec3 V = normalize(uCam.xyz - vec3(vP.x, -.3, vP.y)), N = normalize(vec3(n.x, 1., n.y)); float fr = .1 + .9 * pow(1. - max(0., dot(N, V)), 3.2);
  vec4 l0 = textureLod(uL0, uvL(vP), 0.), l1 = textureLod(uL1, uvL(vP), 0.); float sh = mix(.62, 1., l0.b);
  vec3 lum = uSunC.rgb * .45 * sh + uSky.rgb * .9; vec3 deep = uWater.rgb * lum, shal = mix(uWater.rgb, vec3(.42, .6, .42), .4) * lum * 1.25; float k = 1. - exp(-max(dep, 0.) * 5.2);
  vec3 R = reflect(-V, N); float cl = texture(uN, R.xz * .3 + vP * .05 + t * .002).r; vec3 sky = uWaterSky.rgb * mix(.55, 1.3, smoothstep(.36, .64, cl)) * mix(1., .3, NIGHT) * mix(.55, 1., clamp(sh, 0., 1.));
  vec3 c = mix(mix(shal, deep, k), sky, clamp(fr + .16 + n.y * .5, 0., .8)); c += sky * lines * .42;
  float farb = textureLod(uS, uvG(vP + uView.xy * .42 + n * .5), 0.).g; c = mix(c, uRoughRoot.rgb * lum * 1.5 + c * .25, smoothstep(-.2, .22, farb) * .62); // the far bank, upside down
  float sp = pow(max(0., dot(normalize(R + vec3(0., .25, 0.)), normalize(SUN + vec3(0., .12, 0.)))), 260.); float tw = texture(uN, vP * 1.7 + t * .03).a; c += uSunC.rgb * sp * 3.2 * l0.b * smoothstep(.45, .75, tw);
  c += l1.rgb * 1.2 * (.4 + fr); vec2 bd = vP - uBall.xz; float edge = smoothstep(.0, .035, dep) * smoothstep(.1, .05, dep); c += (uSunC.rgb * .22 * sh + uSky.rgb * .25) * edge;
  float al = smoothstep(-.02, .03, dep) * mix(.5, .94, k); o = enc(c, 1.); o.a = al; o.rgb *= al;
}`;

// ---- thread: the running stitch round the hem, and the slack between touch and finger ----
export const threadVS = `${HEAD}
layout(location=0) in vec2 aP; layout(location=1) in vec4 iE; uniform vec4 uA, uTh; uniform int uMode; out vec3 vN, vP; out vec2 vS; out float vLen;
vec3 at(float s){
  if (uMode == 0) { vec2 p0 = mix(iE.xy, iE.zw, s), p = p0 + textureLod(uF0, uvG(p0), 0.).yz * (1. - uA.w); float a = sin(s * 3.14159); return vec3(p.x, height(p) + .15 + uTh.w + .07 * sqrt(max(0., a)), p.y); }
  vec2 A = uA.xy, B = mix(uA.zw, uA.xy, uTh.y * uTh.y), d = B - A; float L = max(length(d), .001), T = uTh.x; vec2 n = vec2(-d.y, d.x) / L; float a = sin(s * 3.14159);
  float w = (1. - T) * min(L, 1.5) * .17 * (sin(s * 6.28 + .6) * .8 + a * .5) * (1. - uTh.y) + uTh.y * (1. - uTh.y) * 1.6 * a * sin(s * 13. - uTh.y * 16.) * .5 + T * a * .012 * sin(TIME * 70.);
  vec2 p = mix(A, B, s) + n * w; float g = height(p), ya = height(A), yb = height(B), str = mix(ya, yb, s); return vec3(p.x, max(g + .2, mix(g, str, T * .85) + .22 + .1 * T * a), p.y); }
void main(){ float s = aP.x, e = .012; vec3 c = at(s), t = normalize(at(min(s + e, 1.)) - at(max(s - e, 0.)) + vec3(1e-5)); vec3 u = normalize(cross(cross(t, vec3(0., 1., 0.)), t)), x = cross(t, u); float k = abs(s * 2. - 1.); float r = uTh.z * sqrt(max(0., 1. - pow(k, uMode == 0 ? 9. : 60.))) * (uMode == 1 ? 1. - uTh.y * .6 : 1.);
  vN = x * cos(aP.y) + u * sin(aP.y); vP = c + vN * r; vS = vec2(s, aP.y); vLen = uMode == 0 ? length(iE.zw - iE.xy) : length(uA.zw - uA.xy); gl_Position = uVP * vec4(vP, 1.); }`;
export const threadFS = `${HEAD}${LAWN}
in vec3 vN, vP; in vec2 vS; in float vLen; out vec4 o; uniform vec4 uTint;
void main(){ vec3 N = normalize(vN); vec4 l0 = textureLod(uL0, uvL(vP.xz), 0.), l1 = textureLod(uL1, uvL(vP.xz), 0.); float tw = .5 + .5 * sin(vS.x * vLen * 95. + vS.y * 2.); vec2 bs = ballShade(vP); vec3 alb = uTint.rgb * mix(.7, 1.06, tw);
  float nl = clamp(dot(N, SUN) * .7 + .45, 0., 1.2); vec3 c = alb * (uSunC.rgb * nl * mix(l0.b, 1., .35) * bs.x + (uSky.rgb * (.7 + .3 * N.y) + uBounce.rgb) * mix(.7, 1., bs.y) + l1.rgb * 1.8); o = enc(c, 1.); }`;

// ---- solid things ----
export const propVS = `${HEAD}
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; uniform mat4 uModel; uniform vec4 uPar; uniform int uKind; out vec3 vP, vN, vO; out vec2 vU; uniform vec4 uBed;
// the bed cover: x across, z toward the viewer, unit = world. uBed: far edge, Nod height, Nod depth, how tucked in
vec3 cover(vec2 q){ // q.x -1..1 across, q.y 0 near hem .. 1 turned-down edge .. 1.35 the fold lying back
  float R = .6, fold = max(0., q.y - 1.), b = min(q.y, 1.), z = mix(R, uBed.x, b) + fold * .42, hw = sqrt(max(.002, R * R - min(abs(z), R * .999) * min(abs(z), R * .999))); float x = q.x * mix(hw, max(hw, .3), .2);
  vec2 d = vec2(x, z - uBed.z); float r = .335, l2 = dot(d, d), y = .1 - .085 * smoothstep(.74, 1., max(abs(q.x), 1. - b * 1.05)); l2 = d.x * d.x * .42 + d.y * d.y; float dome = uBed.y + sqrt(max(0., r * r - l2)) - max(0., sqrt(l2) - r) * 2.2 + .012, k = .11, h = max(k - abs(y - dome), 0.) / k; y = mix(y - .035 * smoothstep(1., .3, abs(q.x)) * b, max(y, dome) + h * h * k * .25, uBed.w * smoothstep(1., .82, abs(q.x)));
  y += (sin(q.x * 5. + b * 3.) * .008 + sin(q.x * 11. - b * 5.) * .004) * smoothstep(0., .3, b) + (fold > 0. ? .022 + fold * .02 : 0.); return vec3(x, y, z); }
void main(){ vec3 p = aP; vec3 n = aN;
  if (uKind == 5) { float k = aU.x; float w = sin(k * 7. - TIME * (4.5 + uWind.z * 2.) + uPar.x) * .07 * k + sin(k * 3. - TIME * 2.3) * .06 * k; p.z += w; p.y -= k * k * (.12 - .05 * uWind.z); float d = cos(k * 7. - TIME * (4.5 + uWind.z * 2.) + uPar.x) * .5 * k; n = normalize(vec3(-d, 0., 1.)); }
  if (uKind == 9) { float f = sin(TIME * uPar.y + uPar.x) * 1.05; float s = sign(aP.x); p = vec3(cos(f) * abs(aP.x) * s, abs(aP.x) * sin(f), aP.z); n = vec3(-s * sin(f), cos(f), 0.); }
  if (uKind == 14) { float e = .02; vec3 c = cover(aP.xy), cx = cover(aP.xy + vec2(e, 0.)), cy = cover(aP.xy + vec2(0., -e)); p = c; n = normalize(cross(cx - c, cy - c)); if (n.y < 0.) n = -n; }
  vec4 w = uModel * vec4(p, 1.); vP = w.xyz; vN = mat3(uModel) * n; vO = aP; vU = aU; gl_Position = uVP * w; }`;
export const propFS = `${HEAD}
in vec3 vP, vN, vO; in vec2 vU; out vec4 o; uniform int uKind; uniform vec4 uPar; uniform vec4 uTint, uTint2;
float n3(vec3 p){ vec3 a = abs(normalize(vN)); return texture(uN, p.xz).b * a.y + texture(uN, p.xy).b * a.z + texture(uN, p.zy).b * a.x; }
void main(){
  vec3 N = normalize(vN), V = normalize(uCam.xyz - vP); if (dot(N, V) < 0.) N = -N; vec4 l0 = textureLod(uL0, uvL(vP.xz), 0.), l1 = textureLod(uL1, uvL(vP.xz), 0.);
  vec3 alb = uTint.rgb, emi = vec3(0.); float sh = mix(l0.b, 1., .25), ao = 1., wrap = .25, spec = 0., sss = 0.; float gy = vP.y - uPar.w;
  if (uKind == 0) { // stone, lichen on the shoulders, moss at the foot
    float a = n3(vO * .9 + uPar.x), b = n3(vO * 2.7 + uPar.x * 3.); alb = mix(uTint.rgb, uTint2.rgb, smoothstep(.35, .7, a)) * (.8 + .4 * b);
    float li = smoothstep(.56, .62, n3(vO * .62 + uPar.x * 7.)) * smoothstep(.1, .6, N.y); alb = mix(alb, mix(vec3(.62, .6, .3), vec3(.74, .72, .58), b), li * .75);
    float mo = smoothstep(.34, .0, gy - a * .28 + .06); alb = mix(alb, vec3(.12, .22, .05) * (.7 + .7 * b), mo * .85); ao = mix(.45, 1., smoothstep(-.02, .32, gy));
  } else if (uKind == 1) { // mushroom cap
    vec3 d = normalize(vO + vec3(0., .12, 0.)); float dots = 0.; for (int i = 0; i < 15; i++) { float k = (float(i) + .5) / 15., y = 1. - k * 1.02, r = sqrt(max(0., 1. - y * y)), a = float(i) * 2.39996 + uPar.x; float q = distance(d, vec3(cos(a) * r, y, sin(a) * r)), z = .13 + .06 * fract(float(i) * .618 + uPar.x); dots = max(dots, smoothstep(z, z - .035, q)); }
    float under = smoothstep(.02, -.02, vU.y); alb = mix(uTint.rgb, uTint2.rgb, smoothstep(.2, 1., d.y) * .55); alb = mix(alb, vec3(.9, .83, .69), dots); alb = mix(alb, vec3(.72, .56, .42) * (.75 + .25 * sin(atan(vO.z, vO.x) * 44.)), under); ao = mix(1., .5, under); spec = .22; sss = .25;
  } else if (uKind == 2) { alb = uTint.rgb * (.86 + .28 * n3(vO * 2.)); ao = mix(.45, 1., smoothstep(-.02, .22, gy)); sss = .3; } // stalk
  else if (uKind == 3) { // wood with a painted grain
    float g = texture(uN, vec2(vO.x * .35 + vO.z * .3, vO.y * 2.6) + uPar.x).b; alb = uTint.rgb * (.72 + .5 * g); }
  else if (uKind == 4) { // inside the burrow: lamplit earth and a wooden rim
    float g = texture(uN, vec2(atan(vO.z, vO.x) * .64, vO.y * 1.4)).b; alb = vec3(.44, .25, .12) * (.7 + .6 * g); ao = .5; float d = -vO.y; emi = uLamp.rgb * uCup.w * (.16 + .42 * smoothstep(.05, .5, d)) * (.75 + .5 * g); sh *= smoothstep(.34, .0, d); }
  else if (uKind == 5) { alb = mix(uTint.rgb, uTint2.rgb, smoothstep(.012, .0, abs(vU.y - .5) * (1.05 - vU.x) - .06) ); alb *= .93 + .14 * texture(uN, vU * vec2(6., 3.)).a; sss = .55; wrap = .5; }
  else if (uKind == 6) { // lily pad
    float a = atan(vO.z, vO.x), r = length(vO.xz); alb = mix(vec3(.17, .32, .1), vec3(.3, .44, .15), smoothstep(.2, 1., r)) * (.86 + .2 * smoothstep(.9, 1., cos(a * 9.))); alb = mix(alb, vec3(.5, .4, .2), smoothstep(.9, 1., r) * .6); spec = .3; }
  else if (uKind == 7) { // snail shell: a painted spiral
    vec2 q = vO.xy; float r = length(q), a = atan(q.y, q.x); float sp = fract(a / 6.2832 + log(max(r, .02)) * 1.15); alb = mix(uTint.rgb, uTint2.rgb, smoothstep(.0, .5, sp)) ; alb *= mix(.55, 1.05, smoothstep(.0, .12, sp) * smoothstep(1., .9, sp)); spec = .5; }
  else if (uKind == 8) { alb = uTint.rgb * (.88 + .2 * n3(vO * 3.)); ao = mix(.5, 1., smoothstep(-.02, .14, gy)); spec = .35; sss = .3; }
  else if (uKind == 9) { // butterfly
    vec2 q = vec2(abs(vO.x), vO.z); float f1 = length((q - vec2(.46, -.2)) * vec2(1.15, 1.35)), f2 = length((q - vec2(.36, .34)) * vec2(1.35, 1.5)); float d = min(f1 - .5, f2 - .4); if (d > 0.) discard;
    alb = mix(uTint.rgb, uTint2.rgb, smoothstep(-.03, -.12, d) * .0 + smoothstep(.34, .1, min(f1, f2 + .05)) * .75); alb = mix(vec3(.08, .05, .06), alb, smoothstep(-.04, -.09, d)); sss = .6; }
  else if (uKind == 10) { // linen: pillow and quilt
    if (uPar.x > .5) { vec2 c = vO.xz * 4.2, i = floor(c), f = fract(c) - .5; float h = h12(i + 3.); vec3 pal = h < .25 ? vec3(.72, .28, .2) : h < .5 ? vec3(.86, .66, .3) : h < .75 ? vec3(.36, .5, .5) : vec3(.86, .78, .64); alb = pal * (1. - .35 * smoothstep(.4, .48, max(abs(f.x), abs(f.y)))); } else alb = vec3(.82, .77, .67); alb *= .9 + .2 * n3(vO * 3.); emi = uLamp.rgb * alb * uCup.w * .12; sh = mix(sh, 1., .3); ao = .92; wrap = .5; }
  else if (uKind == 11) { // round door with a small lit window
    vec2 q = vU * 2. - 1.; float r = length(q); float pl = abs(fract(q.x * 2.5) - .5); float g = texture(uN, q * vec2(.5, .12) + uPar.x).b; alb = uTint.rgb * (.75 + .45 * g) * mix(.62, 1., smoothstep(.0, .07, pl)); alb = mix(alb, vec3(.42, .27, .15) * (.8 + .5 * g), smoothstep(.8, .83, r));
    vec2 w = q - vec2(0., .3); float wr = length(w); float win = smoothstep(.27, .24, wr), bar = max(smoothstep(.035, .015, abs(w.x)), smoothstep(.035, .015, abs(w.y))); alb = mix(alb, vec3(.42, .27, .15), smoothstep(.34, .31, wr)); emi = uLamp.rgb * win * (1. - bar) * (.25 + 1.1 * uCup.w); alb *= 1. - win * (1. - bar) * .6; float kn = smoothstep(.075, .05, length(q - vec2(.52, -.08))); alb = mix(alb, vec3(.95, .7, .3), kn); }
  else if (uKind == 12) { // clipped bush: small round leaves in clumps
    vec3 d = normalize(vO); float a = 0.; vec2 u = d.xz / (1.05 + d.y) * 9.5 + uPar.x; vec2 i = floor(u), f = fract(u); float best = 9., id = 0.; vec2 bd = vec2(0.); for (int k = 0; k < 9; k++) { vec2 g = vec2(k % 3 - 1, k / 3 - 1), o = h22(i + g) * .7 + .15; vec2 q = g + o - f; float l = dot(q, q); if (l < best) { best = l; bd = q; id = h12(i + g + 9.); } }
    float lf = smoothstep(.55, .05, sqrt(best)); vec3 X = normalize(vec3(-d.z, 0., d.x)); N = normalize(N - X * bd.x * .8 - cross(d, X) * bd.y * .8); alb = mix(uTint.rgb * .55, uTint.rgb * (.85 + .4 * id), lf); ao = mix(.35, 1., smoothstep(-.1, .7, gy)) * mix(.55, 1., lf); sss = .3; }
  else if (uKind == 13) { float f = pow(max(0., dot(N, V)), .8); alb = vec3(.95, .9, .78); emi = vec3(1.9, 1.15, .5) * uPar.x * (.45 + .75 * f); }
  else if (uKind == 14) { // turned-down cover: striped outside, cream inside, a stitched edge
    float b = vO.y; float st = smoothstep(.4, .46, abs(fract(vP.x * uView.z * 8. + vP.z * uView.w * 8.) - .5) * 1.7); alb = mix(vec3(.12, .2, .46), vec3(.88, .82, .7), st); if (b > .985) alb = vec3(.93, .87, .74); float hem = smoothstep(.05, .03, abs(b - 1.2)) * step(.45, fract(vO.x * 9.)); alb = mix(alb, vec3(.8, .34, .24), hem * .85); alb *= .92 + .14 * n3(vP * 2.); emi = uLamp.rgb * alb * uCup.w * .1; ao = .95; wrap = .4; sss = .2; }
  float nl = clamp((dot(N, SUN) + wrap) / (1. + wrap), 0., 1.) / max(.45, SUN.y + .1); vec3 amb = mix(uShade.rgb * 1.1, uSky.rgb, .5 + .5 * N.y) * (.62 + .38 * N.y) + uBounce.rgb * (.8 - .5 * N.y) + uTip.rgb * uSunC.rgb * .16 * (1. - N.y);
  vec3 c = alb * (uSunC.rgb * nl * sh * mix(.6, 1., ao) + amb * ao + l1.rgb * 1.6) + emi; c += alb * uSunC.rgb * sss * sh * pow(max(0., dot(-V, normalize(SUN * vec3(1., -.2, 1.)))), 2.) ; c += alb * uSunC.rgb * sss * .3 * sh * clamp(-dot(N, SUN), 0., 1.);
  float h = pow(max(0., dot(N, normalize(V + SUN))), 40.); c += uSunC.rgb * h * spec * sh * .5; float fr = pow(1. - max(0., dot(N, V)), 3.); c += uSky.rgb * fr * .16 * ao;
  o = enc(c, 1.);
}`;

// ---- dandelion clocks: fine filaments, each with a little parachute ----
export const puffVS = `${HEAD}
layout(location=0) in vec4 aD; layout(location=1) in vec4 aV; uniform vec4 uPos, uState; out vec4 vC; out vec2 vQ; flat out float vKind;
void main(){ // aD: direction, random    aV: corner x y, part (0 filament 1 parachute 2 stem 3 heart), -     uState: taken time (<0 whole), seed, tuft size
  vec3 d = aD.xyz, R = vec3(uView.z, 0., uView.w); vec3 V = normalize(uCam.xyz - uPos.xyz), U = normalize(cross(V, R)); float r = uPos.w, T = uState.x, fade = 1.; vec3 sway = vec3(uWind.x, 0., uWind.y) * (sin(TIME * 1.3 + uState.y) * .03 + textureLod(uL1, uvL(uPos.xz), 0.).a * .09);
  vec3 c = uPos.xyz + sway; vec3 q; float l = r * (.92 + .1 * aD.w);
  if (T >= 0.) { float t = max(0., T - aD.w * .35 + d.y * .12), a = aD.w * 6.28 + TIME * .8; vec3 w = vec3(uWind.x, 0., uWind.y); c += d * (1. - exp(-t * 3.)) * (.5 + .7 * aD.w) + w * t * (.45 + .6 * aD.w) + vec3(sin(a), 0., cos(a * 1.3)) * .1 * t + vec3(0., t * (.35 + .3 * fract(aD.w * 7.)) + .05 * sin(a * 2.), 0.); fade = smoothstep(0., .1, 3.4 + aD.w - t) * smoothstep(4.4, 2.2, t); }
  vec3 tip = c + d * l; vKind = aV.z; vQ = aV.xy;
  if (aV.z < .5) { vec3 s = normalize(cross(V, d) + 1e-4); q = mix(c + d * l * .16, tip, aV.y) + s * aV.x * .0045 * mix(1.2, .8, aV.y); }
  else if (aV.z < 1.5) { vec3 a = normalize(cross(d, vec3(.3, 1., .2))), b = cross(d, a); vec3 X = normalize(mix(a, R, .6)), Y = normalize(mix(b, U, .6)); q = tip + (X * aV.x + Y * aV.y) * uState.z * (.8 + .4 * aD.w); }
  else { q = c; if (aV.z < 2.5) { float h = aV.y; vec3 b = vec3(uPos.x, uState.w, uPos.z); q = mix(b, c, h) + R * aV.x * .013; fade = 1.; } else { q = c + (R * aV.x + U * aV.y) * r * .17; fade = 1.; } }
  float back = pow(max(0., dot(-V, normalize(vec3(SUN.x, -.3, SUN.z)))), 2.); vec4 l0 = textureLod(uL0, uvL(uPos.xz), 0.), l1 = textureLod(uL1, uvL(uPos.xz), 0.); float nl = .55 + .45 * dot(d, SUN);
  vec3 li = uSunC.rgb * mix(.35, 1., l0.b) * (nl * .75 + back * .9) + uSky.rgb * .85 + l1.rgb * 1.5; vec3 alb = aV.z < 1.5 ? vec3(.97, .95, .9) : aV.z < 2.5 ? vec3(.3, .4, .15) : vec3(.42, .33, .2); vC = vec4(alb * li, fade * (dot(d, V) < -.2 && aV.z < 1.5 ? .5 : 1.));
  gl_Position = uVP * vec4(q, 1.); }`;
export const puffFS = `${HEAD}
in vec4 vC; in vec2 vQ; flat in float vKind; out vec4 o;
void main(){ float a = vC.a; if (vKind < .5) a *= .34; else if (vKind < 1.5) { float r = length(vQ), g = atan(vQ.y, vQ.x); float ray = pow(abs(cos(g * 4.5)), 9.); a *= smoothstep(1., .55, r) * (ray * .36 * smoothstep(.0, .2, r) + .07 * smoothstep(.95, .0, r)); } else if (vKind > 2.5) { a *= smoothstep(1., .75, length(vQ)); }
  if (a < .004) discard; o = enc(vC.rgb, 1.); o.a = a; o.rgb *= a; }`;

// ---- Nod ----
export const nodVS = `${HEAD}
layout(location=0) in vec3 aP; uniform mat3 uRot; uniform vec4 uAxis, uShell; uniform float uFace3; uniform vec4 uCapA, uCapT, uCapX; uniform int uPart; out vec3 vV, vN, vP; out float vT;
vec3 cap(float t, float f){ vec3 a = uCapA.xyz, X = normalize(uCapX.xyz - a * dot(uCapX.xyz, a)), Y = cross(a, X), rd = X * cos(f) + Y * sin(f); const float th0 = 1.2, th1 = .5;
  if (t < 0.) { float s = (t + 1.) * 6.2832; vec3 c = (a * cos(th0) + rd * sin(th0)) * 1.045, o = normalize(c); vec3 dn = normalize(rd * cos(th0) - a * sin(th0)); return c + (o * cos(s) * .075 + dn * sin(s) * .115); }
  if (t < .4) { float th = mix(th0, th1, t / .4); return (a * cos(th) + rd * sin(th)) * 1.09; }
  float s = (t - .4) / .6; vec3 A = a * 1.09 * cos(th1), B = a * 1.62, C = uCapT.xyz; vec3 c = mix(mix(A, B, s), mix(B, C, s), s), d = normalize(mix(B - A, C - B, s)); X = normalize(X - d * dot(X, d)); Y = cross(d, X); float r = mix(1.09 * sin(th1), .07, pow(s, .72)); return c + (X * cos(f) + Y * sin(f)) * r; }
void main(){ vec3 w = uRot * aP; vT = 0.; vec3 nn = vec3(0.); if (uPart == 1) { float e = .012; vT = aP.x; w = cap(aP.x, aP.y); vec3 da = cap(aP.x + (aP.x < 0. ? min(e, -aP.x - .0001) : e) , aP.y) - w, db = cap(aP.x, aP.y + e) - w; nn = normalize(cross(db, da)); if (aP.x < 0.) { vec3 a = uCapA.xyz, X = normalize(uCapX.xyz - a * dot(uCapX.xyz, a)), Y = cross(a, X), rd = X * cos(aP.y) + Y * sin(aP.y); float s = (aP.x + 1.) * 6.2832; nn = normalize(normalize(a * .362 + rd * .932) * cos(s) / .075 + normalize(rd * .362 - a * .932) * sin(s) / .115); } float al = (1. - max(0., aP.x)) * 1.7; } else if (uPart == 2) { w = uCapT.xyz + aP * uCapT.w * (1. + uShell.x * 2.4); nn = aP; } float r = uBall.w * (1. + uShell.x); float a = uAxis.w; if (uPart > 0) r = uBall.w; vec3 ax = uAxis.xyz; float al = dot(w, ax), k = 1. - a, j = 1. / sqrt(max(.3, k)); vec3 p = (w - ax * al) * j + ax * al * k; vN = uPart > 0 ? nn : normalize((w - ax * al) / j + ax * al / k); vP = uBall.xyz + p * r; vP.y -= .075 * uFace3; vP -= ax * step(.5, ax.y) * a * r * .85; vV = uPart == 1 ? vec3(cos(aP.y) * sin((1. - max(0., aP.x)) * 1.7), sin(aP.y) * sin((1. - max(0., aP.x)) * 1.7), cos((1. - max(0., aP.x)) * 1.7)) : aP; gl_Position = uVP * vec4(vP, 1.); }`;
export const nodFS = `${HEAD}
in vec3 vV, vN, vP; in float vT; out vec4 o; uniform vec4 uShell, uFace, uFace2; uniform int uOutfit, uPart;
float seg(vec2 p, vec2 a, vec2 b){ vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)); }
float star(vec2 p, float r, float n, float k){ float a = atan(p.x, p.y), s = 6.2832 / n; a = abs(mod(a + s * .5, s) - s * .5); float l = length(p); vec2 q = vec2(sin(a), cos(a)) * l; return dot(q - vec2(0., r), normalize(vec2(cos(s * .5) * k * -1. + 1., sin(s * .5) * k))) ; }
vec4 fib(vec3 v, float n){ float bd = -2., id = 0.; vec3 bp = vec3(0.); for (int i = 0; i < 64; i++) { float f = float(i); if (f >= n) break; float z = 1. - (2. * f + 1.) / n, r = sqrt(1. - z * z), a = f * 2.39996; vec3 q = vec3(cos(a) * r, sin(a) * r, z); float d = dot(q, v); if (d > bd) { bd = d; bp = q; id = f; } } vec3 X = normalize(cross(vec3(0., 1., .01), bp)), Y = cross(bp, X); vec3 e = v - bp; return vec4(dot(e, X), dot(e, Y), id, bd); }
vec3 cloth(vec3 v, int k, float aa){
  float a = atan(v.y, v.x), r = acos(clamp(v.z, -1., 1.)); vec3 cream = vec3(.86, .77, .6);
  if (k == 1) { float w = r * 3.3 + .16, f = fract(w), id = mod(floor(w), 3.), e = aa * 3.3; vec3 c = id < .5 ? vec3(.8, .11, .07) : id < 1.5 ? vec3(.95, .55, .08) : vec3(.05, .34, .42); return mix(vec3(.96, .88, .72), c, smoothstep(.14 - e, .14 + e, f) * smoothstep(.86 + e, .86 - e, f)); } // deckchair stripes: tomato, marigold, teal
  if (k == 2) { vec4 f = fib(v, 44.); return mix(vec3(.62, .16, .15), cream, smoothstep(.115 + aa, .115 - aa, length(f.xy))); }
  if (k == 3) { vec4 f = fib(v, 34.); vec3 b = vec3(.045, .06, .2); float m = mod(f.z, 3.); if (m < .5) { float d = max(length(f.xy) - .13, .115 - length(f.xy - vec2(.06, .035))); return mix(b, vec3(.95, .76, .36), smoothstep(aa, -aa, d)); } return mix(b, vec3(.95, .87, .66), smoothstep(aa, -aa, length(f.xy) * (1. + .55 * abs(sin(atan(f.y, f.x) * 2.5))) - .062)); }
  if (k == 4) { float x = v.x * 3.2, y = v.y * 3.2; vec3 c = vec3(.42, .06, .05); float s1 = smoothstep(.3, .34, abs(fract(x) - .5)), s2 = smoothstep(.3, .34, abs(fract(y) - .5)); c = mix(c, vec3(.03, .12, .09), s1 * .6); c = mix(c, vec3(.03, .12, .09), s2 * .6); c = mix(c, vec3(.9, .7, .28), .8 * max(smoothstep(.045, .015, abs(fract(x) - .5)), smoothstep(.045, .015, abs(fract(y) - .5)))); return c; }
  if (k == 5) { vec4 f = fib(v, 26.); vec2 p = f.xy + vec2(0., .01); float d = length(p * vec2(1.05, .9) + vec2(0., .02) * 0.) - (.145 + p.y * .28); vec3 c = mix(vec3(.93, .78, .7), vec3(.66, .06, .07), smoothstep(aa, -aa, d)); float seed = smoothstep(.02, .008, length(fract(p * vec2(19., 15.) + vec2(floor(p.y * 15.) * .5, 0.)) - .5) * .06); c = mix(c, vec3(.96, .8, .5), seed * step(d, -.02) * .8); float lf = star(p - vec2(0., .1), .06, 5., .5); return mix(c, vec3(.16, .34, .1), smoothstep(aa, -aa, length((p - vec2(0., .105)) * vec2(.75, 1.6)) - .055)); }
  if (k == 6) { float w = v.y * 8.5 + sin(v.x * 9. + v.z * 3.) * .5; float f = fract(w), id = mod(floor(w), 3.); vec3 c = id < .5 ? vec3(.07, .27, .38) : id < 1.5 ? vec3(.2, .48, .52) : vec3(.55, .74, .68); return mix(vec3(.9, .92, .84), c, smoothstep(.06, .06 + aa * 9., f) * smoothstep(1., 1. - aa * 5., f)); }
  if (k == 7) return mix(vec3(.07, .045, .03), vec3(.9, .58, .1), smoothstep(-.05 - aa * 2., -.05 + aa * 2., sin(r * 10.5 + .6)));
  if (k == 8) { vec4 f = fib(v, 26.); vec2 p = f.xy; float d = min(min(length(p) - .085, length(p - vec2(.09, -.02)) - .06), length(p + vec2(.09, .025)) - .055); d = max(d, -p.y - .07); return mix(vec3(.3, .5, .72), vec3(.95, .95, .93), smoothstep(aa, -aa, d)); }
  if (k == 9) { vec2 c = vec2(a * 2.5465, r * 4.2), i = floor(c), f = fract(c); float h = h12(i + 5.); vec3 b = h < .2 ? vec3(.6, .2, .17) : h < .4 ? vec3(.84, .6, .25) : h < .6 ? vec3(.22, .4, .42) : h < .8 ? vec3(.82, .72, .56) : vec3(.42, .5, .24); float g = fract(h * 7.); if (g < .4) b = mix(b, b * 1.45 + .06, smoothstep(.18, .12, length(fract(f * 2.) - .5))); else if (g < .7) b *= .82 + .3 * step(.5, fract(f.x * 3.)); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)); return mix(vec3(.93, .87, .74) * step(.45, fract((f.x + f.y) * 6.)) + b * step(fract((f.x + f.y) * 6.), .45), b, smoothstep(.05, .09, e)); }
  if (k == 10) { vec4 f = fib(v, 30.); vec2 p = f.xy; float l = length(p), g = atan(p.y, p.x), s = 1.0472; g = abs(mod(g + s * .5, s) - s * .5); vec2 q = vec2(cos(g), sin(g)) * l; float d = min(max(q.y - .013, q.x - .14), seg(q, vec2(.075, 0.), vec2(.11, .036)) - .011); return mix(vec3(.16, .3, .5), vec3(.93, .95, .97), smoothstep(aa, -aa, d)); }
  if (k == 11) { float t = texture(uN, vec2(a * .955, r * 1.2)).b; float q = .5 + .5 * sin(r * 22.) * sin(a * 10.); return mix(vec3(.62, .33, .05), vec3(1., .74, .26), q * .55 + t * .45) * 1.12; }
  // the dream caps
  if (k == 12) { vec4 f = fib(v, 30.); vec3 c = mix(vec3(.05, .05, .24), vec3(.42, .1, .3), smoothstep(.35, 1., r)); c = mix(c, vec3(.95, .4, .2), smoothstep(.9, 1.65, r)); float big = mod(f.z, 3.) < .5 ? .15 : .06; return mix(c, vec3(1.15, .98, .66), smoothstep(aa, -aa, length(f.xy) * (1. + .55 * abs(sin(atan(f.y, f.x) * 2.5))) - big)); }
  if (k == 13) { vec4 f = fib(v, 22.); float d = max(length(f.xy) - .165, .15 - length(f.xy - vec2(.085, .04))); return mix(vec3(.15, .21, .56), vec3(1.1, 1.02, .8), smoothstep(aa, -aa, d)); }
  if (k == 14) { float w = dot(v, vec3(.75, .6, .1)) + .13 * sin(v.x * 7. + v.z * 4.), rv = exp(-w * w * 14.); vec3 c = mix(vec3(.035, .012, .1), vec3(.52, .3, .74), rv * .85); c = mix(c, vec3(.95, .66, .8), pow(rv, 4.) * .55); vec2 g = vec2(a * 9., r * 13.), i = floor(g), q = fract(g) - .5; float h = h12(i + 3.); q += (vec2(h, fract(h * 13.)) - .5) * .5; return mix(c, vec3(1.15, 1.08, .95), smoothstep(.17, .08, length(q)) * step(.62 - rv * .4, h)); }
  if (k == 15) { vec4 f = fib(v, 14.); vec2 p = f.xy * .5; vec3 c = mix(vec3(.43, .28, .7), vec3(.1, .24, .12), smoothstep(aa, -aa, seg(p, vec2(0., -.16), vec2(0., .06)) - .012)); float d = min(min(length(p - vec2(0., .13)), length(p - vec2(.036, .08))), min(length(p - vec2(-.036, .08)), min(length(p - vec2(.04, .02)), length(p - vec2(-.04, .02))))) - .031; return mix(c, vec3(.13, .03, .36), smoothstep(aa, -aa, d)); }
  if (k == 16) { vec4 f = fib(v, 30.); float l = dot(f.xy, f.xy), s = mod(f.z, 3.) < .5 ? 1. : .45; vec3 c = mix(vec3(.012, .07, .05), vec3(.02, .13, .06), step(.5, fract(a * 3. + sin(r * 9.) * .3))); return c + vec3(.75, .72, .12) * exp(-l * 120. / s) * .8 + vec3(1.2, 1.1, .5) * smoothstep(.05 * s + .012 + aa, .05 * s + .012 - aa, sqrt(l)); }
  if (k == 17) { float w = .5 + .5 * sin(a * 3. + sin(a * 2. + r * 3.) * 1.1), u = .5 + .5 * sin(a * 24. + r * 3.); vec3 c = vec3(.014, .03, .13); c = mix(c, mix(vec3(.75, .16, .58), vec3(.06, .82, .46), smoothstep(.55, 1.15, r)), pow(w, 1.6) * (.62 + .38 * u) * smoothstep(1.75, 1.2, r)); vec4 f = fib(v, 40.); return mix(c, vec3(1.1), smoothstep(.026 + aa, .026 - aa, length(f.xy))); }
  if (k == 18) { float y = r * 3.4 + .7 * abs(sin(a * 3.)), f = fract(y), e = max(aa * 3.4, .03), id = mod(floor(y), 2.); vec3 c = mix(vec3(.075, .04, .03), vec3(.2, .11, .07), id); c = mix(c, vec3(.8, .66, .46), smoothstep(.76 - e, .76 + e, f) * smoothstep(1., 1. - e, f)); float q = abs(fract(a * 3. / 3.14159) - .5); return mix(c, vec3(.9, .72, .48), smoothstep(.045, .025, abs(q - .0)) * smoothstep(.2, .3, f) * smoothstep(.62, .5, f)); }
  if (k == 19) { vec4 f = fib(v, 24.); float R = .06 + .1 * h12(vec2(f.z, 7.)), l = length(f.xy); vec3 c = mix(vec3(.5, .57, .8), vec3(.78, .82, .96), .5 + .5 * texture(uN, v.xy * .5).b); c = mix(c, vec3(.13, .17, .36), smoothstep(aa * 2., -aa * 2., l - R)); return mix(c, vec3(.27, .33, .56), smoothstep(aa * 3., -aa * 3., length(f.xy + vec2(.02, .022)) - R * .8)); }
  return cream;
}
void main(){
  vec3 v = normalize(vV), N = normalize(vN), V = normalize(uCam.xyz - vP); float aa = max(.004, length(fwidth(v)) * .7);
  float a1 = abs(v.y) > .7 ? texture(uN, v.xz * .5).a : texture(uN, vec2(atan(v.z, v.x) * .3183 * .5, v.y * .45)).a; float f2 = texture(uN, v.xy * 1.2 + v.z * .6).b;
  vec3 cream = vec3(1., .85, .62) * (.93 + .1 * f2); vec3 alb = cream; float felt = a1; float cl = dot(v, normalize(vec3(0., .42, .9))), edge = uOutfit == 0 ? -2. : .42; float suit = smoothstep(edge + aa, edge - aa, cl);
  if (uPart == 1) { suit = 1.; float wv = .9 + .16 * a1; if (vT < 0.) alb = (uOutfit > 11 ? vec3(.82, .86, .98) : vec3(.95, .87, .72)) * (.82 + .2 * sin(atan(v.y, v.x) * 44.)) * wv; else { alb = uOutfit == 0 ? vec3(.63, .5, .34) : cloth(v, uOutfit, max(aa, .01)); alb *= wv; } }
  else if (uPart == 2) { suit = 1.; alb = (uOutfit == 11 ? vec3(1., .8, .36) : uOutfit == 16 ? vec3(1.3, 1.15, .4) : uOutfit > 11 ? vec3(.95, .97, 1.08) : vec3(.97, .9, .77)) * (.72 + .45 * a1); }
  else if (suit > 0.) { vec3 c = cloth(v, uOutfit, aa); float trim = smoothstep(.075 + aa, .075, abs(cl - edge + .075)); vec3 tc = uOutfit == 1 || uOutfit == 2 || uOutfit == 5 ? vec3(.93, .87, .74) : uOutfit == 7 ? vec3(.07, .045, .03) : uOutfit == 11 ? vec3(1., .82, .4) : uOutfit > 11 ? vec3(.82, .86, .98) : vec3(.9, .74, .42); c = mix(c, tc * (.86 + .2 * sin(atan(v.y, v.x) * 46.)), trim); alb = mix(alb, c * (.88 + .2 * felt), suit); alb *= 1. - .3 * smoothstep(.05, .0, cl - edge) * (1. - suit); }
  // the face
  float shell = uShell.x, dark = 0.; vec2 p = v.xy; float lid = 0.;
  if (uPart == 0 && v.z > .05) {
    float open = uFace.x, sq = uFace.y, smile = uFace.z, blush = uFace.w; vec2 lk = uFace2.xy * .035; vec3 ink = vec3(.055, .032, .03);
    alb = mix(alb, vec3(.98, .3, .24), blush * .95 * (exp(-pow(length((p - vec2(.6, -.37)) * vec2(1., 1.3)) / .165, 2.)) + exp(-pow(length((p - vec2(-.6, -.37)) * vec2(1., 1.3)) / .165, 2.))));
    vec2 e = vec2(abs(p.x) - .375, p.y + .1); float sx = sign(p.x), er = .18, ey = .228;
    vec2 q = e / vec2(er, ey); float ell = (length(q) - 1.) * er; float o1 = clamp(open, 0., 1.), lidY = mix(-.95, 1.1, o1); float cut = (q.y - lidY + (.1 * q.x + .55 * q.x * q.x) * (1. - o1 * .8)) * ey; float eye = max(ell, cut); float vis = smoothstep(.02, .14, open) * (1. - sq);
    alb = mix(alb, alb * vec3(.9, .77, .7), smoothstep(aa, -aa, max(ell - .012, -cut)) * vis); // the lid itself
    float arc = abs(e.y + .07 - e.x * e.x * 3.1) - .032; arc = max(arc, abs(e.x) - er); float joyArc = abs(e.y - .05 + e.x * e.x * 3.6) - .034; joyArc = max(joyArc, abs(e.x) - er);
    float closed = mix(arc, joyArc, uFace2.z); float pinch = min(seg(vec2(e.x, e.y), vec2(.1, .1), vec2(-.08, .0)), seg(vec2(e.x, e.y), vec2(.1, -.1), vec2(-.08, .0))) - .03;
    float fd = sq > .5 ? pinch : (vis > .5 ? eye : closed); float ink1 = smoothstep(aa, -aa, fd);
    alb = mix(alb, ink, ink1); if (vis > .5) { // lids, and two catchlights
      float lidline = smoothstep(aa, -aa, max(abs(cut) - .018, ell - .004)) * step(open, .97); alb = mix(alb, ink, lidline);
      vec2 h = vec2(p.x - sx * .375, e.y) - lk; float hi = smoothstep(.058 + aa, .058 - aa, length(h - vec2(-.045, .07))) + .7 * smoothstep(.028 + aa, .028 - aa, length(h - vec2(.055, -.085))); alb = mix(alb, vec3(1.35), clamp(hi, 0., 1.) * step(cut, -.012) * step(ell, 0.)); }
    vec2 m = p - vec2(0., -.36); float w = .085 + .035 * smile, mc = abs(m.y - (m.x * m.x - w * w) * (6. * smile) * 1.1) - .025; mc = max(mc, abs(m.x) - w); float mouth = mc; float gape = uFace2.w;
    if (gape > .02) { float mo = max(length(m * vec2(1., .9)) - .1 * gape, m.y); mouth = min(mouth, mo); alb = mix(alb, vec3(.36, .06, .06), smoothstep(aa, -aa, mo)); alb = mix(alb, vec3(.86, .32, .3), smoothstep(aa, -aa, max(mo, length(m + vec2(0., .1 * gape)) - .055 * gape))); mouth = max(mouth, -mo - .012); }
    alb = mix(alb, ink, smoothstep(aa, -aa, mouth)); dark = max(ink1, smoothstep(aa, -aa, mouth));
  }
  vec4 l0 = textureLod(uL0, uvL(vP.xz), 0.), l1 = textureLod(uL1, uvL(vP.xz), 0.); float sh = mix(l0.b, 1., .2); N = normalize(N + (vec3(a1, f2, a1) - .5) * .22 * (1. - dark));
  float nl = smoothstep(-.42, .95, dot(N, SUN)); float gy = (vP.y - uBall.y) / uBall.w, ao = mix(.42, 1., smoothstep(-1.05, -.1, gy + uShell.w)), nv = max(0., dot(N, V));
  vec3 li = uSunC.rgb * nl * sh * .86 + (mix(uSky.rgb, vec3(dot(uSky.rgb, vec3(.34))) * vec3(1.12, 1.02, .92), .55 - .4 * NIGHT) * (1.02 + .2 * N.y) + (uTip.rgb * .22 + vec3(.34, .24, .14)) * (uSunC.rgb * sh * .34 + .1) * (.5 - .5 * N.y)) * ao + min(l1.rgb, vec3(.42)) * 1.3 * ao;
  vec3 c = alb * li; c += alb * uSunC.rgb * .16 * sh * smoothstep(.0, .5, .5 - dot(N, SUN)) * pow(1. - nv, 2.); c += (uSky.rgb * .22 + uSunC.rgb * .18 * nl * sh) * pow(1. - nv, 2.6) * (1. - dark) * alb * 1.6;
  c += alb * vec3(.3, .25, .22) * NIGHT * ao; // he keeps a little light of his own after dark
  if (uOutfit > 11) c += alb * suit * .13; // dream caps hold on to some moonlight
  if (uOutfit == 11 || uOutfit == 19) c += uSunC.rgb * vec3(1., .7, .3) * pow(max(0., dot(N, normalize(V + SUN))), 22.) * .5 * suit * sh;
  float al = 1.; if (shell > 0.) { float n = texture(uN, (abs(v.y) > .7 ? v.xz * .33 : vec2(atan(v.z, v.x) * .3183 * .33, v.y * .33)) * uShell.z).a; al = smoothstep(uShell.y, uShell.y + .16, n) * (1. - .92 * dark) * mix(.3, .8, 1. - nv); c *= 1.1; }
  o = enc(c, 1.); o.a = al; o.rgb *= al;
}`;

// ---- drifting things ----
export const partVS = `${HEAD}
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec2 iK; out vec2 vQ; out vec4 vC; flat out int vK;
void main(){ vec3 R = vec3(uView.z, 0., uView.w), V = normalize(uCam.xyz - iP.xyz), U = cross(V, R); float c = cos(iK.y), s = sin(iK.y); vec2 q = vec2(aQ.x * c - aQ.y * s, aQ.x * s + aQ.y * c); vQ = aQ; vK = int(iK.x + .5); vC = iC; gl_Position = uVP * vec4(iP.xyz + (R * q.x + U * q.y) * iP.w, 1.); }`;
export const partFS = `${HEAD}
in vec2 vQ; in vec4 vC; flat in int vK; out vec4 o; // premultiplied; glowing kinds write no alpha
void main(){ float r = length(vQ), a = 0.; vec3 c = vC.rgb; float add = 0.;
  if (vK == 0) a = smoothstep(1., .0, r) * .5; else if (vK == 1) a = smoothstep(1., .8, abs(vQ.y) + abs(vQ.x) * 5.); // dust, clipping
  else if (vK == 2) { float g = atan(vQ.y - .15, vQ.x), k = length(vQ - vec2(0., .15)); a = smoothstep(.85, .5, k) * (pow(abs(cos(g * 4.5)), 7.) * .8 + .2) + smoothstep(.07, .03, abs(vQ.x)) * step(vQ.y, .1) * step(-.95, vQ.y); }
  else if (vK == 3) { a = smoothstep(1., .75, r); c *= .7 + .9 * smoothstep(.5, .1, length(vQ - vec2(-.25, .3))); } // drop
  else if (vK == 4) { vec2 q = vQ; float d = length(vec2(q.x * (1.5 - .45 * q.y), q.y)); a = smoothstep(1., .9, d); c *= .82 + .25 * q.y; } // petal
  else if (vK == 5) { vec2 q = vQ * 1.25; float d = min(min(abs(q.y - .55) + max(0., abs(q.x) - .5) * 2., abs(q.y + .55) + max(0., abs(q.x) - .5) * 2.), abs(q.x - q.y * .91) * .74 + max(0., abs(q.y) - .55) * 2.); a = smoothstep(.2, .13, d); } // z
  else if (vK == 7) { a = smoothstep(1., .93, r) * (.1 + .75 * smoothstep(.72, .96, r)) + smoothstep(.2, .1, length(vQ - vec2(-.4, .45))) * .8; }
  else { float g = exp(-r * r * 26.) * 1.6 + exp(-r * r * 5.) * .28; a = g * smoothstep(1., .6, r); add = 1.; } // glow
  a *= vC.a; if (a < .003) discard; o = enc(c, 1.); o.rgb *= a; o.a = add > .5 ? 0. : a; }`;

// ---- post ----
const PH = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 o; uniform sampler2D uT, uT2, uT3, uN; uniform vec2 uPx; uniform float uHdr;
vec3 dec(vec3 c){ return uHdr > .5 ? min(c, vec3(24.)) : c * c * 8.; } vec4 en(vec3 c){ return uHdr > .5 ? vec4(c, 1.) : vec4(sqrt(clamp(c, 0., 8.) * .125), 1.); }
`;
export const downFS = `${PH} uniform float uCut; void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; vec3 s = dec(texture(uT, vUv + d * uPx).rgb); if (uCut > 0.) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(uCut, uCut * 2.2, l); } c += s / (1. + max(s.r, max(s.g, s.b)) * .25); } c *= .25; o = en(c / (1. - min(.96, max(c.r, max(c.g, c.b)) * .25))); }`;
export const blurFS = `${PH} void main(){ vec3 c = dec(texture(uT, vUv).rgb) * .227; vec2 a = uPx * 1.3846, b = uPx * 3.2308; c += (dec(texture(uT, vUv + a).rgb) + dec(texture(uT, vUv - a).rgb)) * .3162 + (dec(texture(uT, vUv + b).rgb) + dec(texture(uT, vUv - b).rgb)) * .0703; o = en(c); }`;
export const postFS = `${PH} uniform vec4 uSharp, uGrade, uLift, uGain, uRayO, uRayX, uRayY, uRayF, uFog, uShaft, uDream; uniform float uT0; uniform sampler2D uS;
vec3 tone(vec3 x){ x *= .82; return clamp((x * (2.51 * x + .06)) / (x * (2.3 * x + .62) + .16), 0., 1.); }
void main(){
  vec3 c = dec(texture(uT, vUv).rgb); float y = 1. - vUv.y; float k = max(smoothstep(uSharp.x, uSharp.x - uSharp.z, y), smoothstep(uSharp.y, uSharp.y + uSharp.z, y)) * uSharp.w;
  if (k > .002) c = mix(c, dec(texture(uT2, vUv).rgb), smoothstep(0., .85, k)); vec3 bl = dec(texture(uT3, vUv).rgb); c += bl * uGrade.x;
  // mist and slanting light, lying on the lawn
  vec2 s = vUv * 2. - 1.; vec3 d = uRayF.xyz + uRayX.xyz * s.x + uRayY.xyz * s.y; vec2 w = uRayO.xz + d.xz * ((uRayO.y - .7) / max(.05, -d.y));
  float m = texture(uN, w * .035 + vec2(uT0 * .006, uT0 * .003)).r * .6 + texture(uN, w * .085 - vec2(uT0 * .009, 0.)).g * .4; m = smoothstep(.36, .74, m); vec2 sd = texture(uS, ((w - vec2(-10., -16.)) / .125 + .5) / vec2(161., 257.)).rg; float bank = max(smoothstep(.5, 3.2, sd.r), smoothstep(.1, -.5, sd.g) * .55);
  c = mix(c, uFog.rgb, clamp(uFog.w * bank * (.2 + .95 * m), 0., .8));
  float q = dot(w, vec2(-uShaft.y, uShaft.x)); float sh = texture(uN, vec2(q * .045 + uT0 * .0012, .37)).r * .6 + texture(uN, vec2(q * .13 - uT0 * .002, .71)).g * .4; c += uGain.w * uFog.rgb * smoothstep(.5, .78, sh) * (.35 + .65 * smoothstep(-.6, 1., dot(s, normalize(uShaft.zw))));
  if (uDream.x > .002) { // in a dream the lawn is an island adrift: past its banks, a slow sea of cloud with stars showing through
    vec2 e2 = max(abs(w) - vec2(9.3, 15.3), 0.); float isle = max(smoothstep(1.15, 2.9, sd.r + m * 1.3 - .45), smoothstep(0., 1.6, length(e2))); if (d.y > -.04) isle = 1.;
    vec2 cw = w * .026; float c1 = texture(uN, cw + vec2(uT0 * .0035, 0.)).r, c2 = texture(uN, cw * 2.9 - vec2(uT0 * .005, uT0 * .002)).g, cl = smoothstep(.34, .74, c1 * .66 + c2 * .34);
    vec2 sp = w * 1.15 + vec2(uT0 * .01, 0.), si = floor(sp), sf = sp - si - .5; float r1 = fract(sin(dot(si, vec2(127.1, 311.7))) * 43758.5453), r2 = fract(r1 * 91.7);
    float star = exp(-dot(sf - (vec2(r1, r2) - .5) * .6, sf - (vec2(r1, r2) - .5) * .6) * mix(90., 420., r2)) * step(.62, r1) * (.55 + .45 * sin(uT0 * (1. + r2 * 2.) + r1 * 40.));
    vec3 sky = mix(vec3(.075, .06, .25), vec3(.2, .11, .34), c2) + vec3(1.9, 1.7, 1.5) * star * (1. - cl);
    sky = mix(sky, mix(vec3(.5, .4, .92), vec3(1.5, .98, .95), smoothstep(.25, 1., cl) * (.55 + .45 * c2)), cl * .94);
    sky += vec3(1., .62, .6) * .5 * smoothstep(.0, .5, isle) * smoothstep(1., .5, isle); // the bank glows where it meets the cloud
    c = mix(c, sky, isle * uDream.x);
  }
  c *= uGrade.y * .6; float v = dot(s * vec2(.82, .78), s * vec2(.82, .78)); c *= mix(vec3(1.), vec3(.4, .46, .58), clamp(v * v * uGrade.z * .95 + v * uGrade.z * .16, 0., 1.));
  c = tone(c * uGain.rgb); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uGrade.w); c += uLift.rgb * (1. - l) * (1. - l) * .55; c = mix(c, c * c * (3. - 2. * c), uLift.w);
  c = pow(max(c, 0.), vec3(1. / 2.2)); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); o = vec4(c + (n - .5) / 255., 1.);
}`;
