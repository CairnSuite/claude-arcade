// Renderer: HDR pipeline, moonlight + shadow map, lamp light map, the shared prop material,
// the snow surface, sky and post. Everything lights through the same GLSL (LIGHT below).
import * as THREE from 'three';
import { clamp, lerp, mulberry32, smoothstep } from './util.js';

export const LAYER = { PROP: 0, SNOW: 1, FX: 2, HELD: 5 }; // FX never casts shadows, HELD is never drawn itself
const CELL = 0.2, CHUNK = 32, NLAMP = 8, SHADOW = 2048, LAMPMAP = 384;
const V3 = THREE.Vector3, V4 = THREE.Vector4;

/* ---------- palette over the night: 0 = 2 am, about 0.5 = first violet, 1 = sunrise ---------- */
const MOON = new V3(0.72, 0.54, -0.34).normalize(), SUN = new V3(0.80, 0.29, -0.52).normalize();
const KEYS = [ // k, key light, sky ambient, ground bounce, sky top, horizon, fog, exposure
  { k: 0,    sun: [.345, .500, .800], amb: [.020, .035, .200], gnd: [.012, .013, .06], top: [.004, .007, .04], hor: [.026, .042, .20], fog: [.040, .062, .285], ex: 1.0 },
  { k: .32,  sun: [.310, .410, .740], amb: [.030, .037, .210], gnd: [.017, .014, .06], top: [.007, .008, .05], hor: [.06, .045, .22], fog: [.060, .062, .285], ex: 1.0 },
  { k: .52,  sun: [.10, .09, .22],  amb: [.150, .115, .345], gnd: [.045, .028, .07],  top: [.022, .02, .12],  hor: [.36, .15, .30],  fog: [.17, .10, .27],  ex: 1.02 },
  { k: .72,  sun: [1.15, .46, .30], amb: [.240, .185, .430], gnd: [.09, .05, .08],    top: [.07, .075, .26],  hor: [1.0, .42, .32],  fog: [.46, .25, .35],  ex: 1.0 },
  { k: 1,    sun: [1.95, 1.16, .56], amb: [.265, .250, .500], gnd: [.13, .085, .08],   top: [.20, .34, .86],   hor: [1.42, .74, .46], fog: [1.02, .66, .56],  ex: .95 },
];

/* ---------- every night keeps to blue, each in its own mood. Multipliers on the 2 am key, fading out toward sunrise ----------
   key moonlight, amb sky fill, fog, focus how far the dark closes in round the plow, storm spindrift, aurora now and then */
const MOODS = {
  'maple-lane':    { key: [.90, .93, .98], amb: [1.0, 1.0, 1.0], fog: [1, 1, 1], focus: .34 },                 // clear periwinkle
  'bakers-corner': { key: [1.18, .80, .90], amb: [2.3, .85, .98], fog: [1.7, .8, .95], focus: .36 },           // plum and icing sugar
  'pond-street':   { key: [.46, .82, .84], amb: [.6, 1.35, .90], fog: [.6, 1.15, .92], focus: .36, aurora: 1 }, // glacier teal under an aurora
  'lantern-point': { key: [.50, .66, .74], amb: [.5, .95, .86], fog: [.45, .8, .8], focus: .28 },              // deep sea, so the beam owns the night
  'the-415':       { key: [.88, .84, .74], amb: [1.7, 1.35, .85], fog: [1.5, 1.25, .85], focus: .36 },         // steam and slate
  'cul-de-sac':    { key: [.84, .72, .92], amb: [1.7, .75, 1.0], fog: [1.5, .78, 1.0], focus: .38 },          // violet, shooting stars
  'clock-tower':   { key: [.72, .70, .56], amb: [2.1, 1.9, .92], fog: [2.6, 2.1, 1.1], focus: .30, storm: 1 }, // blizzard grey
  'the-big-one':   { key: [.98, 1.12, 1.10], amb: [.45, .75, 1.0], fog: [.55, .85, 1.05], focus: .30 },         // a huge hard moon
};
const DAILY = ['maple-lane', 'bakers-corner', 'pond-street', 'cul-de-sac', 'the-big-one'];
const PLAIN = { key: [1, 1, 1], amb: [1, 1, 1], fog: [1, 1, 1], focus: 0 };
function moodOf(L) { if (!L) return PLAIN; if (L.id === 'daily') { if (MOODS[L.def?.mood]) return MOODS[L.def.mood]; const s = String(L.def?.date || L.name); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return MOODS[DAILY[h % DAILY.length]]; } return MOODS[L.id] || PLAIN; }

/* ---------- GLSL shared by snow, props and particles ---------- */
const UNIFORM_GLSL = /* glsl */`
uniform float uTime, uSize, uExposure, uDawn, uFogNear, uFogFar;
uniform vec3 uMoonDir, uMoonCol, uAmbSky, uAmbGnd, uFogCol, uSkyTop, uSkyHor, uCenter;
#ifdef SHADOW_RAW
uniform highp sampler2D uShadow;
#else
uniform highp sampler2DShadow uShadow;
#endif
uniform mat4 uShadowM; uniform float uShadowPx;
uniform sampler2D uLampA, uLampB;
uniform vec3 uHeadP[2]; uniform vec3 uHeadD, uHeadC;
uniform vec4 uBeacon; uniform vec2 uBeaconD; uniform vec4 uBeam;
uniform vec4 uRing[4]; // x, z, radius, strength
uniform vec3 uPlow; uniform float uFocus, uStorm, uAurora, uGust; uniform vec4 uTrain; // nose x, track z, length, strength
`;
const SHADOWS = /* glsl */`
#ifdef SHADOW_RAW
// the same filtered comparison done by hand, for graphics chips whose own one is broken (see shadowCompareWorks)
float shadowTap(vec3 q){
  vec2 p = q.xy*float(textureSize(uShadow, 0).x) - .5, f = fract(p); ivec2 i = ivec2(floor(p)), m = textureSize(uShadow, 0) - 1;
  vec4 d = vec4(texelFetch(uShadow, clamp(i, ivec2(0), m), 0).r, texelFetch(uShadow, clamp(i+ivec2(1,0), ivec2(0), m), 0).r,
                texelFetch(uShadow, clamp(i+ivec2(0,1), ivec2(0), m), 0).r, texelFetch(uShadow, clamp(i+ivec2(1,1), ivec2(0), m), 0).r);
  vec4 l = step(vec4(q.z), d);
  return mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y);
}
#else
float shadowTap(vec3 q){ return texture(uShadow, q); }
#endif
float shadowAt(vec3 P, vec3 N){
  vec4 s = uShadowM * vec4(P + N*0.12 + uMoonDir*0.06, 1.0);
  vec3 q = s.xyz;
  if (q.x<0.||q.x>1.||q.y<0.||q.y>1.||q.z>1.) return 1.;
  float a = fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00584))))*6.283;
  vec2 r = vec2(cos(a), sin(a))*uShadowPx*1.9, t = vec2(-r.y, r.x);
  return .25*(shadowTap(vec3(q.xy+r, q.z)) + shadowTap(vec3(q.xy-r, q.z))
            + shadowTap(vec3(q.xy+t*.5, q.z)) + shadowTap(vec3(q.xy-t*.5, q.z)));
}
`;
const LIGHT = /* glsl */`
float wrapN(float d, float w){ return max(0., (d+w)/(1.+w)); }
// lamps are baked into a top-down map: A = colour, B.xy = horizontal part of the light direction
vec3 lampLight(vec3 P, vec3 N, float w){
  vec2 uv = (P.xz + N.xz*.25)/uSize + .5;
  vec3 c = texture(uLampA, uv).rgb;
  vec4 b = texture(uLampB, uv);
  vec2 d = b.xy/max(b.z, 1e-3);
  vec3 L = vec3(d.x, sqrt(max(.04, 1.-dot(d,d))), d.y);
  return c * wrapN(dot(N, L), w) / (1. + .02*P.y*P.y);
}
// everything that moves: headlights, the amber beacon, a lighthouse
vec3 movingLight(vec3 P, vec3 N, float w){
  vec3 o = vec3(0.);
  if (uHeadC.r > .001) for (int i=0;i<2;i++){
    vec3 v = P - uHeadP[i]; float d = length(v); vec3 L = v/max(d,.01);
    float cone = smoothstep(.80, .985, dot(L, uHeadD));
    o += uHeadC * vec3(.80,.66,.44) * cone * wrapN(dot(N,-L), w) * smoothstep(0., 5., d) / (1. + .017*d*d);
  }
  if (uBeacon.w > .001){
    vec3 v = P - uBeacon.xyz; float d = length(v); vec3 L = v/max(d,.01);
    float a = dot(normalize(v.xz+1e-4), uBeaconD);
    float s = pow(abs(a), 26.);
    o += vec3(1.,.40,.03) * uBeacon.w * (s*1.9+.06) * wrapN(dot(N,-L), w) / (1.+.055*d*d);
  }
  if (uBeam.w > .001){
    vec2 v = P.xz - uBeam.xy; float d = length(v);
    vec2 b = vec2(sin(uBeam.z), -cos(uBeam.z));
    float along = dot(v, b), off = abs(v.x*b.y - v.y*b.x);
    float s = smoothstep(1.4 + along*.07, along*.02, off) * step(0., along);
    s += .10*smoothstep(6. + along*.16, along*.05, off) * step(0., along);   // a soft skirt round the hard core
    o += vec3(1.,.86,.56) * uBeam.w * s * 1.25 * (.35 + .65*wrapN(dot(N, normalize(vec3(-b.x,.35,-b.y))), .3)) * exp(-d*.010);
  }
  if (uTrain.w > .001){ // the 4:15: window light runs along both sides, a great lamp out in front
    float dx = uTrain.x - P.x, dz = P.z - uTrain.y, az = abs(dz);
    float car = smoothstep(4.6, 5.4, dx) * smoothstep(uTrain.z + .4, uTrain.z - .8, dx), pane = smoothstep(.20, .42, abs(fract((dx - 5.75)/1.1) - .5));
    pane = mix(1. - pane, .55, smoothstep(2., 9., az));
    o += vec3(1.,.60,.20) * uTrain.w * car * pane * exp(-az*.24) * smoothstep(.6, 1.6, az) * smoothstep(5., 2., P.y) * 1.7;
    float ahead = -dx; vec2 q = vec2(ahead, dz);
    o += vec3(1.,.86,.56) * uTrain.w * smoothstep(0., 2.5, ahead) * smoothstep(1.3 + ahead*.15, ahead*.03, az) * exp(-ahead*.05) * 1.9;
    o += vec3(1.,.42,.10) * uTrain.w * exp(-dot(q+vec2(3.5,0.),q+vec2(3.5,0.))*.05) * .8;                 // firebox
  }
  for (int i=0;i<4;i++) if (uRing[i].w > .001) { // a home waking sends one warm ring across the snow
    float d = length(P.xz - uRing[i].xy), e = d - uRing[i].z;
    o += vec3(1.,.50,.14) * uRing[i].w * (exp(-e*e*(e > 0. ? 2.2 : .16)) * 1.15);
  }
  return o;
}
// moonlight thins out away from the plow, so the eye stays with the work and warm light has somewhere to go
float focus(vec3 P){ return 1. - uFocus*smoothstep(7., 34., length(P.xz - uPlow.xz)); }
// slow green and violet curtains, laid flat over the town: seen on the snow and in anything that shines
vec3 aurora(vec2 p){
  float t = uTime*.06, u = p.x*.06 + .8*sin(p.y*.055 + t*2.) + .35*sin(p.y*.15 - t*3.);
  float b = pow(.5+.5*sin(u*2.6 + t*3.), 4.), r = .62 + .38*sin(p.y*1.1 + u*6. + t*26.)*sin(p.y*.37 - t*11.);
  return mix(vec3(.04,.95,.50), vec3(.50,.16,1.), .5+.5*sin(p.y*.07 + u*1.3 + t*4.)) * b * r * uAurora;
}
vec3 fogged(vec3 c, vec3 P){
  float d = length(P.xz - uCenter.xz);
  return mix(c, uFogCol, smoothstep(uFogNear, uFogFar, d) * .92);
}`;

const HASH = /* glsl */`
vec3 hash32(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float bayer(vec2 p){ ivec2 i = ivec2(p) & 3; int m = i.x ^ i.y;
  return (float(((m&1)<<3)|((i.y&1)<<2)|((m&2))|((i.y&2)>>1))+.5)/16.; }`;

/* ---------- prop material ---------- */
const PROP_VERT = /* glsl */`
in vec3 color; in float glow;
uniform vec3 uSquash; uniform float uSway, uTime;
out vec3 vP, vN, vC; out float vG;
void main(){
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = m * instanceMatrix;
  #endif
  vec4 w = m * vec4(position * uSquash, 1.);
  #ifdef USE_INSTANCING_COLOR
    float lean = uSway * w.y*w.y * (.55 + .45*sin(uTime*1.9 + w.x*.21 + w.z*.13) + .22*sin(uTime*5.3 + w.x)); w.x += lean; w.z += lean*.35; // tall things give in a gale
  #endif
  vP = w.xyz; vN = mat3(m) * (normal / uSquash);
  vC = color; vG = glow;
  #ifdef USE_INSTANCING_COLOR // instanceColor.r = how awake this prop is: asleep it is blue, its snow stays white, its bulb is dark
    float aw = instanceColor.r, l = dot(color, vec3(.3,.59,.11)); vec3 sl = vec3(.091,.117,.275) * (.42 + sqrt(l));
    vC = mix(mix(sl, color, step(.5, color.b) * step(color.r*1.05, color.b)), color, aw); vG = glow * aw;
  #endif
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const PROP_FRAG = /* glsl */`
in vec3 vP, vN, vC; in float vG;
uniform float uWake, uFlash, uCut, uAlpha, uSoft, uLift, uSleep; uniform sampler2D uDetail;
out vec4 outColor;
${UNIFORM_GLSL}${SHADOWS}${LIGHT}${HASH}
void main(){
  vec3 V = normalize(cameraPosition - vP); float seen = 1.;
  if (uCut > .001) { // buildings between the camera and the plow dither away
    vec3 a = uPlow - cameraPosition; float la = length(a); a /= la;
    vec3 p = vP - cameraPosition; float t = dot(p, a), off = length(p - a*t);
    float hide = (1. - smoothstep(2.1, 2.75, off)) * smoothstep(1.5, 2.3, la - t) * smoothstep(.3, .8, vP.y) * uCut;
    #ifdef COVERAGE
    seen = 1. - hide; if (seen < .03) discard; // MSAA coverage gives a smooth see-through edge
    #else
    if (hide > fract(52.98*fract(dot(gl_FragCoord.xy, vec2(.0671,.00584))))*.96 + .02) discard; // a clean window with a fine rim
    #endif
  }
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 alb = vC; float w = uSoft;
  if (uSleep > .001) { // asleep: every painted colour falls into one blue family, white stays white
    float lum = dot(alb, vec3(.3,.55,.15)); vec3 blue = vec3(.091,.117,.275) * (.42 + 1.35*sqrt(lum));
    alb = mix(alb, blue, uSleep * (1. - smoothstep(.5,.7,min(alb.r,alb.g))));
  }
  #ifdef SNOWY
    float n = texture(uDetail, vP.xz*.23 + vP.y*.11).a;
    float dust = smoothstep(.42, .72, N.y + (n-.5)*.5);
    alb = mix(alb, vec3(.80,.86,.98), dust); w = mix(w, .35, dust);
  #endif
  #ifdef LAND
    if (alb.r > .6) { // the land beyond is the same snow as the town's
      vec4 q0 = texture(uDetail, vP.xz*.27), q1 = texture(uDetail, vP.zx*.55 + .37);
      float rp = vP.x*.9 + vP.z*2.1 + (q0.a-.5)*5. + sin(vP.x*.31+vP.z*.17)*2.; N = normalize(N + vec3(-.35,0.,-.94)*cos(rp*1.7)*.055*q1.a);
      alb = vec3(.74,.81,1.); w = .13;
    }
  #endif
  float ndl = dot(N, uMoonDir), fo = focus(vP);
  float sh = ndl > -.1 ? shadowAt(vP, N) : 0.;
  vec3 light = uMoonCol * wrapN(ndl, w) * sh * fo;
  light += mix(uAmbGnd, uAmbSky, N.y*.5+.5) * mix(1.55 + .2*N.y, .72 + .5*N.y, smoothstep(.45,.75,alb.r)); // coloured things get extra fill so they read at night
  float paint = max(alb.r, alb.g) - alb.b, top = max(max(alb.r, alb.g), .04);
  light += vec3(.30,.25,.21) * smoothstep(.0, .55, paint/top) * (.7+.3*N.y) * (1.-.8*uDawn);   // true colour survives blue moonlight: the reward for waking a home
  light += lampLight(vP, N, w+.1) + movingLight(vP, N, w);
  light += uLift * vec3(.80,.85,1.25) * (.6+.5*N.y);                      // a little help for things that must read at night
  vec3 c = alb * light;
  float rim = pow(1. - max(dot(N, V), 0.), 4.);
  #ifndef LAND
  c += (uAmbSky*.7 + uMoonCol*.10*sh) * rim * (.3 + alb);
  #endif
  if (uAurora > .001) c += alb * aurora(vP.xz) * max(N.y, .15) * .8;
  float g = vG > 2.5 ? min(1., dot(texture(uLampA, vP.xz/uSize+.5).rgb, vec3(1.1))) : vG > 1.001 ? uWake * (vG - 1.) : vG; // 3 = a bulb, bright as its own lamp
  c = mix(c, alb * 2.6, clamp(g, 0., 1.));
  c += uFlash * vec3(1.,.72,.38) * .6;
  outColor = vec4(fogged(c, vP), uAlpha * seen);
}`;

/* ---------- snow surface: one grid patch, instanced per chunk, displaced from the height texture ---------- */
const SNOW_VERT = /* glsl */`
in vec2 aChunk;
uniform sampler2D uHeight, uDetail; uniform float uN; uniform float uSize;
out vec3 vP; out vec2 vUv;
void main(){
  vec2 c = min(aChunk + position.xy, vec2(uN-1.));
  vUv = (c+.5)/uN;
  vec2 hs = textureLod(uHeight, vUv, 0.).rg; float h = hs.r;
  h += hs.g * smoothstep(.12, .55, h) * (textureLod(uDetail, (vUv-.5)*uSize*.16, 1.5).b - .42) * .26; // lumpy banks
  h -= position.z * .4;
  // stretch the outermost cells so the sheet reaches the exact edge of the level
  vec2 e = mix(vUv, step(.5, vUv), step(uN*.5-1.01, abs(c-(uN-1.)*.5)));
  vP = vec3((e.x-.5)*uSize, h, (e.y-.5)*uSize);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
const SNOW_FRAG = /* glsl */`
in vec3 vP; in vec2 vUv;
uniform sampler2D uHeight, uGround, uInfo, uDetail; uniform float uN;
uniform vec4 uLampP[${NLAMP}]; uniform vec3 uLampC[${NLAMP}];
out vec4 outColor;
${UNIFORM_GLSL}${SHADOWS}${LIGHT}${HASH}
float H(vec2 uv){ return textureLod(uHeight, uv, 0.).r; }
void main(){
  float px = 1./uN;
  vec2 hd = textureLod(uHeight, vUv, 0.).rg; float h = hd.r, broken = hd.g;
  vec4 info = texture(uInfo, vUv);
  float l = H(vUv-vec2(px,0.)), r = H(vUv+vec2(px,0.)), u = H(vUv-vec2(0.,px)), d = H(vUv+vec2(0.,px));
  vec2 slope = vec2(r-l, d-u)/${(CELL * 2).toFixed(2)};
  // broad curvature: hollows get darker, crests let light through
  vec2 k = vec2(4.3*px, 3.1*px);
  float ring = .25*(H(vUv+k)+H(vUv-k)+H(vUv+vec2(k.y,-k.x))+H(vUv-vec2(k.y,-k.x)));
  float curv = ring - h;
  vec3 V = normalize(cameraPosition - vP);

  // crumbs are projected along the closest axis, so steep banks do not streak; explicit lod hides the seams
  float pw = log2(256. * max(length(dFdx(vP)), length(dFdy(vP)))), st = max(abs(slope.x), abs(slope.y));
  vec2 q = st > .75 ? (abs(slope.x) > abs(slope.y) ? vP.zy : vP.xy) : vP.xz;
  vec4 d1 = textureLod(uDetail, q*.27, pw - 1.7), d2 = textureLod(uDetail, q.yx*.55 + .37, pw - .7);
  vec4 d0 = texture(uDetail, vP.xz*.16);
  float chunk = d1.b*.6 + d2.b*.4;
  float steep = 1. - 1./sqrt(1.+dot(slope,slope));                          // 0 flat .. toward 1 on a cut face
  float bump = broken * smoothstep(.02, .2, h);
  slope += (d0.xy-.5) * broken * smoothstep(.12, .55, h) * .75 * clamp(1.4 - st, 0., 1.);
  vec2 dn = ((d1.xy-.5)*1.3 + (d2.yx-.5)*.8) * bump * .8 + (d2.a-.5)*.05*(1.-broken);
  float rip = vP.x*.9 + vP.z*2.1 + (d1.a-.5)*5. + sin(vP.x*.31+vP.z*.17)*2.;          // faint wind ripples on untouched snow
  dn += vec2(.35,.94)*cos(rip*1.7)*.055*(1.-broken)*d2.a;
  vec3 N = normalize(vec3(-slope.x - dn.x, 1., -slope.y - dn.y));

  // cover: thin snow frays into the ground with a crisp, irregular edge
  float fray = (chunk-.5)*.055 + (d1.a-.5)*.03;
  float cover = smoothstep(.042, .062, h + fray*smoothstep(0., .03, h));
  float ao = clamp(1. - max(curv,0.)*1.05, .3, 1.) * (1. - .45*info.b*smoothstep(.6,.0,h*.4));
  ao *= mix(1., .62+.55*chunk, bump);

  float ndl = dot(N, uMoonDir);
  float sh = shadowAt(vec3(vP.x, vP.y, vP.z), normalize(vec3(-slope.x,1.,-slope.y)));
  vec3 lampS = lampLight(vP, N, .28), mov = movingLight(vP, N, .22);
 float fo = focus(vP), ll = dot(lampS + mov*.55, vec3(.5,.4,.1)), warm = ll*ll/(ll*ll+.018);                 // the eye adapts inside a lamp pool: moonlight steps back
  vec3 col = vec3(0.);
  if (cover > .003) {
    vec3 alb = mix(vec3(.74,.81,1.), vec3(.78,.84,1.), broken);
    alb = mix(alb, vec3(.33,.44,.90), smoothstep(.10,.50,steep)*.62*(1.-.55*uDawn));   // cut faces and bank sides turn a deeper blue
    alb = mix(alb, alb*vec3(.80,.86,.98), info.g*(1.-broken)*.62);       // street under fresh snow reads a touch bluer
    float lit = wrapN(ndl, .13)*sh;
    // light bleeding through: blue-violet at the shadow line, bright on thin crests
    float term = smoothstep(0., .12, lit)*(1.-smoothstep(.12, .5, lit));
    float crest = clamp(-curv*1.6, 0., 1.);
    vec3 light = uMoonCol * (lit + crest*.16*(.35+.65*sh)) + uMoonCol*vec3(.32,.22,.9)*term*.16;
    light *= (1. - .74*warm)*fo; light += uAmbSky * (1.-.72*warm) * (.45+.55*fo) * (.72 + .5*N.y) * ao + uAmbGnd*(1.-N.y)*.5;
    light += lampS*mix(1.,ao,.6) + lampS*vec3(1.,.42,.22)*crest*.35;
    light += mov*mix(1.,ao,.5);
    alb = mix(alb, vec3(.95,.86,.80), warm*.55);                            // white snow under lamplight, no pink
    col = alb * light;
    if (uAurora > .001) col = col*(1.-.35*min(1.,dot(aurora(vP.xz),vec3(.6)))) + alb * aurora(vP.xz) * max(N.y,.2) * .8;
    // sparkle: facets on a 6 cm lattice that wink as the camera slides
    vec2 g = vP.xz*16., ci = floor(g); vec3 rn = hash32(ci+7.);
    float pt = smoothstep(.34, .05, length(fract(g)-.5-(rn.xy-.5)*.5)) * smoothstep(.42,.62,d1.a);
    float tw = sin(rn.z*80. + dot(cameraPosition.xz, vec2(rn.x-.5, rn.y-.5))*3.2 + uTime*.35);
    float spark = pt * smoothstep(.965, 1., tw) * step(.55, rn.x);
    vec3 sl = uMoonCol*sh*max(ndl,0.)*fo + (lampS+mov)*.55;
    col += sl * spark * mix(3.8, 1.6, broken);
  }
  if (cover < .997) { // the ground: wet, dark, glossy
    vec3 g = texture(uGround, vUv).rgb; g = mix(g*vec3(.62,.66,.86), g, .35+.65*uDawn);
    float gloss = info.r;
    float wet = gloss * (.55 + .45*d1.a);
    vec3 Ng = normalize(vec3((d2.x-.5)*.10 + (d1.x-.5)*.05, 1., (d2.y-.5)*.10 + (d1.y-.5)*.05));
    vec3 light = uMoonCol*max(uMoonDir.y,0.)*sh*fo + uAmbSky*1.15*ao + lampS + mov*.9;
    vec3 gc = g * light * (1. - .30*wet) * ao;
    vec3 R = reflect(-V, Ng);
    float fr = .05 + .5*pow(1.-max(dot(Ng,V),0.), 4.);
    vec3 spec = mix(uSkyHor, uSkyTop, clamp(R.y,0.,1.)) * (fr*1.6 + .05);
    spec += uMoonCol*sh*pow(max(dot(R,uMoonDir),0.), 90.)*1.1;
    for (int i=0;i<${NLAMP};i++){
      if (uLampP[i].w <= 0.) continue;
      vec3 tl = uLampP[i].xyz - vP; float dd = dot(tl,tl); vec3 L = tl/sqrt(dd);
      vec3 q2 = R - L; q2.y *= .42;                                       // tall, streaky highlight
      float e2 = dot(q2,q2);
      spec += uLampC[i] * (exp(-e2*170.)*1.5 + exp(-e2*16.)*.16) * 14./(14.+dd*.12);
    }
    float a = dot(normalize(vP.xz-uBeacon.xz+1e-4), uBeaconD);
    spec += vec3(1.,.36,.03)*uBeacon.w*pow(abs(a),40.)*exp(-length(vP.xz-uBeacon.xz)*.22)*.35;
    if (uAurora > .001) spec += aurora(vP.xz + R.xz*16.) * 1.5;
    if (uBeam.w > .001) { vec2 bv = vP.xz - uBeam.xy; float bl = length(bv); vec2 bd = vec2(sin(uBeam.z), -cos(uBeam.z)); spec += vec3(1.,.86,.56)*uBeam.w*pow(max(dot(bv/bl, bd),0.), 160.)*.5; }
    gc += spec * wet * mix(.8,1.,ao);
    // slush film just before bare ground
    gc = mix(gc, vec3(.55,.66,.86)*light*.8, smoothstep(.004,.03,h)*.35);
    col = mix(gc, col, cover);
  }
  if (uStorm > .001) { // spindrift: low sheets of snow racing over everything, lit by whatever they cross
    vec2 dir = vec2(.944,.330), q3 = vec2(dot(vP.xz, dir), dot(vP.xz, vec2(-dir.y, dir.x)));
    float n1 = texture(uDetail, vec2(q3.x*.016 - uTime*.15, q3.y*.085 + sin(q3.x*.12 - uTime*.9)*.02)).a, n2 = texture(uDetail, vec2(q3.x*.05 - uTime*.46, q3.y*.34)).a;
    float veil = smoothstep(.50, .80, n1*.68 + n2*.34) * uStorm * uGust;
    col = mix(col, uAmbSky*1.5 + uMoonCol*.62*(.35+.65*sh) + mov*.5 + lampS*.55, veil*.62);
  }
  outColor = vec4(fogged(col, vP), 1.);
}`;

const SKY_FRAG = /* glsl */`
in vec2 vUv; uniform mat4 uInvVP; out vec4 outColor;
${UNIFORM_GLSL}${HASH}
void main(){
  vec4 a = uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 D = normalize(a.xyz/a.w - cameraPosition);
  float y = max(D.y, 0.);
  vec3 c = mix(uSkyHor, uSkyTop, 1.-exp(-y*(4.2+3.*uDawn)));
  c = mix(c, uFogCol, exp(-max(D.y,0.)*22.));
  float s = max(dot(D, uMoonDir), 0.);
  if (uDawn > .02) { // long flat clouds, rose underneath
    vec2 cp = vec2(atan(D.x,-D.z)*3.2 + uTime*.004, D.y*15.); float f = 0., am = .5;
    for (int i=0;i<4;i++){ vec2 b = floor(cp), t = fract(cp); t = t*t*(3.-2.*t); f += am*mix(mix(hash32(b).x, hash32(b+vec2(1.,0.)).x, t.x), mix(hash32(b+vec2(0.,1.)).x, hash32(b+vec2(1.,1.)).x, t.x), t.y); cp = cp*vec2(2.1,1.9)+3.7; am *= .5; }
    float cl = smoothstep(.44,.66,f) * smoothstep(.05,.13,D.y) * smoothstep(.62,.24,D.y);
    c = mix(c, mix(vec3(1.30,.66,.62), vec3(1.7,1.15,.72), pow(s,2.)), cl*.62*uDawn);
  }
  c += uMoonCol*(pow(s, 900.)*9. + pow(s, 24.)*.22 + pow(s,5.)*.08*uDawn);
  vec2 g = vec2(atan(D.x,-D.z), D.y)*90.; vec3 r = hash32(floor(g));
  c += (1.-smoothstep(.25,.6,uDawn))*step(.965,r.x)*smoothstep(.3,.0,length(fract(g)-.5))*(.4+.6*sin(uTime*(1.+r.y*2.)+r.z*40.))*vec3(.5,.6,.9)*smoothstep(.02,.2,D.y);
  outColor = vec4(c, 1.);
}`;

const FS_VERT = /* glsl */`out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 1., 1.); }`;
const DOWN_FRAG = /* glsl */`
in vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uFirst; out vec4 outColor;
void main(){ // 5-tap dual filter; the first pass clamps so one hot pixel cannot flicker the chain
  vec3 c = texture(tSrc,vUv).rgb*4.;
  c += texture(tSrc,vUv+uPx).rgb + texture(tSrc,vUv-uPx).rgb + texture(tSrc,vUv+vec2(uPx.x,-uPx.y)).rgb + texture(tSrc,vUv-vec2(uPx.x,-uPx.y)).rgb;
  c /= 8.; outColor = vec4(uFirst>.5 ? min(c, vec3(9.)) : c, 1.);
}`;
const UP_FRAG = /* glsl */`
in vec2 vUv; uniform sampler2D tSrc, tBase; uniform vec2 uPx; uniform float uMix; out vec4 outColor;
void main(){
  vec3 c = (texture(tSrc,vUv+vec2(uPx.x*2.,0.)).rgb + texture(tSrc,vUv-vec2(uPx.x*2.,0.)).rgb + texture(tSrc,vUv+vec2(0.,uPx.y*2.)).rgb + texture(tSrc,vUv-vec2(0.,uPx.y*2.)).rgb);
  c += 2.*(texture(tSrc,vUv+uPx).rgb + texture(tSrc,vUv-uPx).rgb + texture(tSrc,vUv+vec2(uPx.x,-uPx.y)).rgb + texture(tSrc,vUv-vec2(uPx.x,-uPx.y)).rgb);
  outColor = vec4(mix(texture(tBase,vUv).rgb, c/12., uMix), 1.);
}`;
const FINAL_FRAG = /* glsl */`
in vec2 vUv; uniform sampler2D tScene, tBlur, tBloom; uniform float uTime, uExposure, uDawn, uTilt, uFade; uniform vec2 uRes; out vec4 outColor;
void main(){
  vec3 c = texture(tScene, vUv).rgb;
  float edge = abs(vUv.y-.5)*2.;
  c = mix(c, texture(tBlur, vUv).rgb, smoothstep(.84, 1.08, edge)*uTilt);
  vec3 b = texture(tBloom, vUv).rgb;
  c = mix(c, b, .035) + max(b-.62, 0.)*.24;
  c *= uExposure;
  vec2 q = (vUv-.5)*vec2(min(uRes.x/uRes.y,1.3), 1.); float vg = dot(q,q);
  c *= mix(1., .62, smoothstep(.14,.70,vg)*(1.-.5*uDawn));
  // soft shoulder per channel: amber lamps roll to yellow, moonlit snow keeps its blue
  vec3 hi = .62 + .38*(1.-exp(-(c-.62)/.38)); c = mix(c, hi, step(.62, c));
  float l = dot(c, vec3(.25,.62,.13));
  c = mix(vec3(l), c, 1.08);
  c = mix(c, c*c*(3.-2.*c), .12);
  c = max(c, 0.) + mix(vec3(.0012,.0016,.0075), vec3(.012,.006,.012), uDawn)*(1.-l);
  c = mix(c*12.92, 1.055*pow(max(c,vec3(1e-5)), vec3(1./2.4))-.055, step(.0031308, c));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime)*61., vec2(12.9898,78.233)))*43758.5453);
  c += (n-.5)*.016;
  outColor = vec4(c*uFade, 1.);
}`;

/* ---------- detail texture: tiling crumbled-snow relief (RG slope, B height, A soft noise) ---------- */
function makeDetail() {
  const S = 256, rnd = mulberry32(77), H = new Float32Array(S * S), out = new Uint8Array(S * S * 4);
  const worley = (n) => {
    const p = new Float32Array(n * n * 3);
    for (let i = 0; i < p.length; i++) p[i] = rnd();
    return (x, y) => { // rounded lumps: distance to the nearest seed, wrapped
      const gx = x * n, gy = y * n, cx = Math.floor(gx), cy = Math.floor(gy); let best = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const k = (((cy + j + n) % n) * n + ((cx + i + n) % n)) * 3;
        const dx = cx + i + p[k] - gx, dy = cy + j + p[k + 1] - gy, d = (dx * dx + dy * dy) / (0.45 + p[k + 2]);
        if (d < best) best = d;
      }
      return Math.max(0, 1 - best * 1.05);
    };
  };
  const value = (n) => {
    const p = Float32Array.from({ length: n * n }, rnd), f = (t) => t * t * (3 - 2 * t);
    return (x, y) => {
      const gx = x * n, gy = y * n, a = Math.floor(gx), b = Math.floor(gy), u = f(gx - a), v = f(gy - b);
      const g = (i, j) => p[((b + j) % n) * n + ((a + i) % n)];
      return lerp(lerp(g(0, 0), g(1, 0), u), lerp(g(0, 1), g(1, 1), u), v);
    };
  };
  const w1 = worley(9), w2 = worley(21), v1 = value(8), v2 = value(19), v3 = value(43);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    H[y * S + x] = Math.sqrt(w1(u, v)) * 0.55 + Math.sqrt(w2(u, v)) * 0.3 + v3(u, v) * 0.15;
    out[(y * S + x) * 4 + 3] = 255 * clamp(v1(u, v) * 0.5 + v2(u, v) * 0.32 + v3(u, v) * 0.18);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, at = (a, b) => H[((b + S) % S) * S + ((a + S) % S)];
    out[i * 4] = clamp(128 + (at(x + 1, y) - at(x - 1, y)) * 520, 0, 255);
    out[i * 4 + 1] = clamp(128 + (at(x, y + 1) - at(x, y - 1)) * 520, 0, 255);
    out[i * 4 + 2] = 255 * clamp(H[i]);
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const flatTexture = (r, g, b, a) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t;
};

/** Some WebGL drivers (seen in iPhone Simulator Safari) answer "in shadow" to every depth comparison, which puts out the moon.
 *  Clears a 1x1 depth texture to far, asks whether a near point is lit, and reads the answer back. */
function shadowCompareWorks(gl) {
  const T = gl.TEXTURE_2D, tex = gl.createTexture(), out = gl.createTexture(), a = gl.createFramebuffer(), b = gl.createFramebuffer(), prog = gl.createProgram(), px = new Uint8Array(4);
  const shaders = [[gl.VERTEX_SHADER, 'void main(){ gl_Position = vec4(0.,0.,0.,1.); gl_PointSize = 1.; }'], [gl.FRAGMENT_SHADER, 'uniform highp sampler2DShadow t; out vec4 c; void main(){ c = vec4(texture(t, vec3(.5,.5,.5))); }']]
    .map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s); gl.attachShader(prog, s); return s; });
  gl.linkProgram(prog);
  gl.bindTexture(T, tex); gl.texStorage2D(T, 1, gl.DEPTH_COMPONENT16, 1, 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(T, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, a); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, tex, 0); gl.drawBuffers([gl.NONE]); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.bindTexture(T, out); gl.texStorage2D(T, 1, gl.RGBA8, 1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, out, 0);
  gl.bindTexture(T, tex); gl.viewport(0, 0, 1, 1); gl.useProgram(prog); gl.drawArrays(gl.POINTS, 0, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(T, null); gl.useProgram(null);
  gl.deleteFramebuffer(a); gl.deleteFramebuffer(b); gl.deleteTexture(tex); gl.deleteTexture(out); shaders.forEach((s) => gl.deleteShader(s)); gl.deleteProgram(prog);
  return px[0] > 127;
}

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass encodes sRGB itself
  renderer.autoClear = false; renderer.info.autoReset = false;
  const gl = renderer.getContext();
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const HDR = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) || 0);
  const rawShadow = /[?&]shadow=raw\b/.test(location.search) || !shadowCompareWorks(gl); renderer.resetState(); // ?shadow=raw forces the fallback, for testing

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
  camera.position.set(0, 30, 30); camera.lookAt(0, 0, 0); camera.layers.enable(LAYER.SNOW); camera.layers.enable(LAYER.FX);

  /* targets */
  const opt = { type: HDR, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const main = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples, resolveDepthBuffer: false });
  const LEVELS = 6, down = [], up = [];
  for (let i = 0; i < LEVELS; i++) { down.push(new THREE.WebGLRenderTarget(4, 4, opt)); if (i < LEVELS - 1) up.push(new THREE.WebGLRenderTarget(4, 4, opt)); }
  const depthTex = new THREE.DepthTexture(SHADOW, SHADOW, THREE.UnsignedShortType);
  if (rawShadow) depthTex.minFilter = depthTex.magFilter = THREE.NearestFilter;
  else { depthTex.compareFunction = THREE.LessEqualCompare; depthTex.minFilter = depthTex.magFilter = THREE.LinearFilter; }
  const shadowRT = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { format: THREE.RedFormat, depthTexture: depthTex, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const lampA = new THREE.WebGLRenderTarget(LAMPMAP, LAMPMAP, opt), lampB = new THREE.WebGLRenderTarget(LAMPMAP, LAMPMAP, opt);

  /* shared uniforms: every material holds references to these same objects */
  const u = (value) => ({ value });
  const U = {
    uTime: u(0), uSize: u(100), uExposure: u(1), uDawn: u(0), uFogNear: u(30), uFogFar: u(90),
    uMoonDir: u(MOON.clone()), uMoonCol: u(new V3()), uAmbSky: u(new V3()), uAmbGnd: u(new V3()), uFogCol: u(new V3()), uSkyTop: u(new V3()), uSkyHor: u(new V3()),
    uCenter: u(new V3()), uShadow: u(depthTex), uShadowM: u(new THREE.Matrix4()), uShadowPx: u(1 / SHADOW),
    uLampA: u(lampA.texture), uLampB: u(lampB.texture),
    uHeadP: u([new V3(), new V3()]), uHeadD: u(new V3(0, 0, -1)), uHeadC: u(new V3()),
    uBeacon: u(new V4()), uBeaconD: u(new THREE.Vector2(0, 1)), uBeam: u(new V4()), uRing: u(Array.from({ length: 4 }, () => new V4())),
    uPlow: u(new V3()), uCut: u(0), uFocus: u(0), uStorm: u(0), uAurora: u(0), uGust: u(1), uTrain: u(new V4()), uSway: u(0), uDetail: u(makeDetail()),
    uHeight: u(flatTexture(0, 0, 0, 255)), uGround: u(flatTexture(20, 24, 40, 255)), uInfo: u(flatTexture(0, 0, 0, 0)), uN: u(500),
    uLampP: u(Array.from({ length: NLAMP }, () => new V4(0, 0, 0, 0))), uLampC: u(Array.from({ length: NLAMP }, () => new V3())),
  };
  const rawTag = rawShadow ? '#define SHADOW_RAW\n' : '';
  const mat = (vertexShader, fragmentShader, uniforms, extra) =>
    new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: rawTag + vertexShader, fragmentShader: rawTag + fragmentShader, uniforms, ...extra });

  /** The one shared prop material. Clones keep the shared lights and get their own uWake, uSquash, uFlash. */
  function makeMaterial(o = {}) {
    const { snowy = false, transparent = false, doubleSide = false } = o, smoothCut = samples >= 4 && !transparent && !o.noCut;
    const m = mat(PROP_VERT, PROP_FRAG, { ...U, uWake: u(0), uSquash: u(new V3(1, 1, 1)), uFlash: u(0), uSoft: u(o.soft ?? 0.12), uLift: u(o.lift ?? 0), uSleep: u(o.sleep ?? 0), uAlpha: u(o.opacity ?? (transparent ? 0.5 : 1)), uCut: o.noCut ? u(0) : U.uCut }, {
      transparent, depthWrite: !transparent, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: smoothCut, defines: { ...(snowy ? { SNOWY: 1 } : o.land ? { LAND: 1 } : {}), ...(smoothCut ? { COVERAGE: 1 } : {}) },
    });
    m.clone = () => makeMaterial(o);
    return m;
  }

  /* shadow casters */
  const noFrag = 'void main(){}';
  const propDepth = mat(`void main(){ mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m*instanceMatrix;
    #endif
    gl_Position = projectionMatrix*viewMatrix*m*vec4(position,1.); }`, noFrag, {}, { side: THREE.DoubleSide, colorWrite: false });
  const snowMat = mat(SNOW_VERT, SNOW_FRAG, U, { side: THREE.DoubleSide });
  const snowDepth = mat(SNOW_VERT.replace('gl_Position', 'vP.y -= .03; gl_Position'), noFrag, U, { colorWrite: false, side: THREE.DoubleSide });

  /* snow patch geometry at full and half resolution */
  const MAXCH = 1200;
  function patch(step) { // z = 1 marks the skirt that hides cracks between levels of detail
    const n = CHUNK / step, g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pos.push(i * step, j * step, 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      (i + j) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b);
    }
    const side = (at) => { const b = pos.length / 3; for (let k = 0; k <= n; k++) { const [x, y] = at(k * step); pos.push(x, y, 0, x, y, 1); } for (let k = 0; k < n; k++) { const q = b + k * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } };
    side((k) => [k, 0]); side((k) => [k, CHUNK]); side((k) => [0, k]); side((k) => [CHUNK, k]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const at = new THREE.InstancedBufferAttribute(new Float32Array(MAXCH * 2), 2); at.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aChunk', at); g.instanceCount = 0;
    return g;
  }
  const lods = [patch(1), patch(2), patch(4)], shadowPatch = patch(2), coarseShadow = patch(4), shadowGeos = [shadowPatch, coarseShadow];
  const snowMesh = new THREE.Group(), snowShadow = new THREE.Group(); snowMesh.visible = false;
  for (const g of lods) { const m = new THREE.Mesh(g, snowMat); m.frustumCulled = false; m.layers.set(LAYER.SNOW); snowMesh.add(m); }
  for (const g of [shadowPatch, coarseShadow]) { const m = new THREE.Mesh(g, snowDepth); m.frustumCulled = false; snowShadow.add(m); }
  const snowShadowScene = new THREE.Scene(); snowShadowScene.add(snowShadow); snowShadowScene.matrixAutoUpdate = false;
  scene.add(snowMesh);

  /* sky */
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const invVP = u(new THREE.Matrix4());
  const sky = new THREE.Mesh(tri, mat(FS_VERT, SKY_FRAG, { ...U, uInvVP: invVP }, { depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = 50; sky.layers.set(LAYER.FX); scene.add(sky);

  /* full-screen passes */
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(tri);
  fsMesh.frustumCulled = false; fsScene.add(fsMesh);
  const fsOpt = { depthTest: false, depthWrite: false };
  const downMat = mat(FS_VERT, DOWN_FRAG, { tSrc: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) }, fsOpt);
  const upMat = mat(FS_VERT, UP_FRAG, { tSrc: u(null), tBase: u(null), uPx: u(new THREE.Vector2()), uMix: u(0.6) }, fsOpt);
  const finalMat = mat(FS_VERT, FINAL_FRAG, { tScene: u(main.texture), tBlur: u(null), tBloom: u(up[0].texture), uTime: U.uTime, uExposure: U.uExposure, uDawn: U.uDawn, uTilt: u(0.9), uFade: u(1), uRes: u(new THREE.Vector2()) }, fsOpt);
  const pass = (m, target) => { fsMesh.material = m; renderer.setRenderTarget(target); renderer.render(fsScene, fsCam); };

  /* ---------- lamps ---------- */
  const lampScene = new THREE.Scene(), lampGeo = new THREE.InstancedBufferGeometry(), MAXL = 256;
  lampGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); lampGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const lp = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 4), 4), lc = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 3), 3);
  lampGeo.setAttribute('aP', lp); lampGeo.setAttribute('aC', lc); lampGeo.instanceCount = 0;
  const lampMat = (which) => mat(`in vec4 aP; in vec3 aC; uniform float uSize; out vec2 q; out vec4 vL; out vec3 vC;
    void main(){ q = position.xy; vL = aP; vC = aC; vec2 p = (aP.xz + q*aP.w)/uSize*2.; gl_Position = vec4(p, 0., 1.); }`,
  `in vec2 q; in vec4 vL; in vec3 vC; out vec4 o; void main(){
      float r2 = dot(q,q); if (r2>=1.) discard; float d = sqrt(r2)*vL.w, w = 1.-r2;
      float f = w*w/(1.+ .55*d*d/(vL.y*vL.y)); vec3 c = vC*f;
      ${which ? 'float l = dot(c, vec3(.4,.4,.2)); vec2 dir = -q*vL.w/sqrt(d*d+vL.y*vL.y); o = vec4(dir*l, l, 1.);' : 'o = vec4(c, 1.);'} }`,
  { uSize: U.uSize }, { ...fsOpt, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
  const lampMesh = new THREE.Mesh(lampGeo); lampMesh.frustumCulled = false; lampScene.add(lampMesh);
  const lampMats = [lampMat(0), lampMat(1)], lampList = [], tmpC = new THREE.Color();
  let lampsDirty = true;
  const lamps = {
    list: lampList,
    /** color: THREE.Color, hex number, css string or [r,g,b] linear */
    add({ x, z, h = 4, color = 0xffb35c, radius = 8, intensity = 1 }) {
      const c = Array.isArray(color) ? tmpC.setRGB(...color) : color.isColor ? tmpC.copy(color) : tmpC.set(color);
      const L = { x, z, h, r: c.r, g: c.g, b: c.b, radius, intensity, _last: NaN };
      lampList.push(L); lampsDirty = true; return L;
    },
    remove(L) { const i = lampList.indexOf(L); if (i >= 0) { lampList.splice(i, 1); lampsDirty = true; } },
    clear() { lampList.length = 0; lampsDirty = true; },
  };
  function bakeLamps() {
    for (const L of lampList) if (Math.abs(L.intensity - L._last) > 0.004 || L._last !== L._last) { L._last = L.intensity; lampsDirty = true; }
    if (!lampsDirty) return;
    lampsDirty = false; let n = 0;
    for (const L of lampList) if (L.intensity > 0.003 && n < MAXL) {
      lp.setXYZW(n, L.x, L.h, L.z, L.radius); lc.setXYZ(n, L.r * L.intensity * 1.25, L.g * L.intensity * 1.25, L.b * L.intensity * 1.25); n++;
    }
    lp.needsUpdate = lc.needsUpdate = true; lampGeo.instanceCount = n;
    renderer.setClearColor(0, 0);
    for (let i = 0; i < 2; i++) { lampMesh.material = lampMats[i]; renderer.setRenderTarget(i ? lampB : lampA); renderer.clear(true, false, false); if (n) renderer.render(lampScene, fsCam); }
  }
  // the closest lamps also reflect in wet asphalt
  const near = new Array(NLAMP).fill(null);
  function pickReflections(cx, cz) {
    near.fill(null);
    for (const L of lampList) {
      if (L.intensity < 0.02) continue;
      L._d = (L.x - cx) ** 2 + (L.z - cz) ** 2; let o = L;
      for (let i = 0; i < NLAMP; i++) if (!near[i] || o._d < near[i]._d) { const t = near[i]; near[i] = o; o = t; if (!o) break; }
    }
    for (let i = 0; i < NLAMP; i++) {
      const L = near[i], p = U.uLampP.value[i], c = U.uLampC.value[i];
      if (!L) { p.w = 0; continue; }
      const k = L.intensity * 2.6 * (1 - smoothstep(22, 38, Math.sqrt(L._d)));
      p.set(L.x, L.h, L.z, 1); c.set(L.r * k, L.g * k, L.b * k);
    }
  }

  /* ---------- palette ---------- */
  const env = { moonDir: U.uMoonDir.value, moonColor: U.uMoonCol.value, skyTop: U.uSkyTop.value, skyHorizon: U.uSkyHor.value, ambient: U.uAmbSky.value, fogColor: U.uFogCol.value, exposure: 1, dawn: 0, wind: 0.6, snowfall: 0.3 };
  let moon = MOON, sun = SUN, mood = PLAIN; // the title may ask for its own moon, the sunrise picks where the sun comes up
  function setMoon(d) { moon = d ? new V3(d.x ?? d[0], d.y ?? d[1], d.z ?? d[2]).normalize() : MOON; setDawn(env.dawn); }
  function setSun(d) { sun = d ? new V3(d.x, d.y, d.z).normalize() : SUN; setDawn(env.dawn); }
  const tint = (v, m, n) => v.set(v.x * lerp(1, m[0], n), v.y * lerp(1, m[1], n), v.z * lerp(1, m[2], n));
  function setDawn(k) {
    k = clamp(k); env.dawn = k; U.uDawn.value = smoothstep(0.35, 1, k);
    let i = 0; while (i < KEYS.length - 2 && k > KEYS[i + 1].k) i++;
    const a = KEYS[i], b = KEYS[i + 1], t = clamp((k - a.k) / (b.k - a.k));
    const mix = (v, p) => v.set(lerp(a[p][0], b[p][0], t), lerp(a[p][1], b[p][1], t), lerp(a[p][2], b[p][2], t));
    mix(env.moonColor, 'sun'); mix(env.ambient, 'amb'); mix(U.uAmbGnd.value, 'gnd'); mix(env.skyTop, 'top'); mix(env.skyHorizon, 'hor'); mix(env.fogColor, 'fog');
    env.exposure = U.uExposure.value = lerp(a.ex, b.ex, t);
    const n = 1 - smoothstep(0.24, 0.54, k); tint(env.moonColor, mood.key, n); tint(env.ambient, mood.amb, n); tint(U.uAmbGnd.value, mood.amb, n); tint(env.fogColor, mood.fog, n); tint(env.skyHorizon, mood.fog, n); U.uFocus.value = mood.focus * n;
    env.moonDir.copy(k < 0.55 ? moon : sun); // the switch happens while the key light is almost out
    env.moonColor.multiplyScalar(k > 0.5 && k < 0.6 ? Math.abs(k - 0.55) / 0.05 : 1);
  }
  setDawn(0);

  /** A warm ring that runs over the snow from 3 m to 17 m in 1.1 s. */
  const rings = [0, 1, 2, 3].map(() => ({ t: 9 })); let ringAt = 0;
  function warmRing(x, z, strength = 1) { const g = rings[ringAt], v = U.uRing.value[ringAt]; ringAt = (ringAt + 1) % 4; g.t = 0; g.s = strength; v.set(x, z, 3, 0); }
  function moveRings(dt) { rings.forEach((g, i) => { const v = U.uRing.value[i]; if (g.t > 1.1) { v.w = 0; return; } g.t += dt; const k = clamp(g.t / 1.1); v.z = 3 + 14 * (1 - (1 - k) ** 3); v.w = g.s * smoothstep(0, 0.08, k) * (1 - k) ** 0.8; }); }

  /* ---------- level hook-up ---------- */
  let snow = null, level = null, heightTex = null, groundTex = null, infoTex = null, nCh = 0;
  const GLOSS = [0, 1, 0.75, 1, 0.45]; // grass, asphalt, cobble, ice, wood
  function setLevel(lv, sn, groundCanvas) {
    clearLevel(); level = lv; snow = sn; mood = moodOf(lv); sun = SUN; born = U.uTime.value;
    const N = sn.N, size = lv.size; U.uSize.value = size; U.uN.value = N; nCh = Math.ceil((N - 1) / CHUNK);
    heightTex = new THREE.DataTexture(sn.tex, N, N, THREE.RGFormat, THREE.HalfFloatType);
    heightTex.minFilter = heightTex.magFilter = THREE.LinearFilter; heightTex.internalFormat = 'RG16F'; heightTex.unpackAlignment = 4; heightTex.needsUpdate = true;
    U.uHeight.value = heightTex; sn.clearDirty();
    const cv = groundCanvas || lv.groundCanvas;
    if (cv) {
      groundTex = new THREE.CanvasTexture(cv); groundTex.flipY = false; groundTex.colorSpace = THREE.SRGBColorSpace;
      groundTex.anisotropy = 4; groundTex.generateMipmaps = true; groundTex.minFilter = THREE.LinearMipmapLinearFilter; U.uGround.value = groundTex;
    }
    // info: R gloss, G street, B closeness to walls. Two box blurs keep it smooth.
    const a = new Float32Array(N * N), b = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
    const channel = (fn, rad, ch, gain = 1) => {
      for (let i = 0; i < N * N; i++) a[i] = fn(i);
      for (let p = 0; p < 2; p++) for (const [s1, s2] of [[1, N], [N, 1]]) {
        for (let j = 0; j < N; j++) { let sum = 0; const o = j * s2;
          for (let i = -rad; i < N; i++) { if (i + rad < N) sum += a[o + (i + rad) * s1]; if (i - rad - 1 >= 0) sum -= a[o + (i - rad - 1) * s1]; if (i >= 0) b[o + i * s1] = sum / (2 * rad + 1); } }
        a.set(b);
      }
      for (let i = 0; i < N * N; i++) out[i * 4 + ch] = 255 * clamp(a[i] * gain);
    };
    channel((i) => GLOSS[lv.surface[i]] || 0, 1, 0); channel((i) => (lv.road[i] ? 1 : 0), 2, 1); channel((i) => (lv.solid[i] ? 1 : 0), 3, 2, 1.5);
    infoTex = new THREE.DataTexture(out, N, N); infoTex.magFilter = infoTex.minFilter = THREE.LinearFilter; infoTex.needsUpdate = true; U.uInfo.value = infoTex;
    snowMesh.visible = true;
    if (lv.group && !lv.group.parent) scene.add(lv.group);
    lv.group.traverse((o) => { if (o.isMesh && o.userData.own && o.userData.noShadow && o.receiveShadow && !o.castShadow) { landMat ||= makeMaterial({ land: true }); o.material = landMat; } }); // the hills beyond wear the town's own snow
    tagLayers(); gather(); warm();
  }
  let born = 0, landMat = null, warmed = false;
  /** Compiles every shader variant while the first level is still behind the fade, so nothing hitches later. */
  function warm() {
    if (warmed) return; warmed = true; const g = new THREE.BufferGeometry(), box = [0, 0, 0, 1e-4, 0, 0, 0, 1e-4, 0]; for (const [n, s] of [['position', 3], ['normal', 3], ['color', 3], ['glow', 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(s === 3 ? box : [0, 0, 0], s));
    const grp = new THREE.Group(); for (const o of [{}, { doubleSide: true }, { transparent: true }, { land: true }]) for (const kind of [0, 1, 2]) { const m = makeMaterial(o), q = kind ? new THREE.InstancedMesh(g, m, 1) : new THREE.Mesh(g, m); if (kind === 2) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); q.frustumCulled = false; grp.add(q); }
    scene.add(grp); const hid = []; scene.traverse((o) => { if (!o.visible) { hid.push(o); o.visible = true; } }); renderer.compile(scene, camera); for (const o of hid) o.visible = false; scene.remove(grp); for (const m of lampMats) { lampMesh.material = m; renderer.compile(lampScene, fsCam); }
  }
  /** A shove to the camera that springs back: heaves and heavy landings. */
  const kickV = new V3(), kickP = new V3();
  function kick(x, y, z) { kickV.x += x; kickV.y += y; kickV.z += z; }
  function clearLevel() {
    scatter();
    if (level && level.group && level.group.parent === scene) scene.remove(level.group);
    for (const t of [heightTex, groundTex, infoTex]) t && t.dispose();
    heightTex = groundTex = infoTex = null; snow = level = null; snowMesh.visible = false;
    lamps.clear(); R.beam = null; U.uBeam.value.w = 0;
  }
  // transparent things do not cast shadows
  function tagLayers() { scene.traverse((o) => { if (o.isMesh && o.layers.mask === 1 && o.material && (o.material.transparent || o.userData.noShadow)) o.layers.set(LAYER.FX); }); }

  /** Pushes the changed rectangles of the snow into the half-float texture. */
  function uploadSnow() {
    if (!snow || !snow.dirtyCount) return 0;
    const t = renderer.properties.get(heightTex).__webglTexture; if (!t) return 0;
    const st = renderer.state, N = snow.N; let n = 0;
    st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, t);
    st.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); st.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); st.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    st.pixelStorei(gl.UNPACK_ROW_LENGTH, N);
    snow.eachDirty((x, y, w, h) => {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RG, gl.HALF_FLOAT, snow.tex, (y * N + x) * 2); n++;
    });
    st.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); st.unbindTexture();
    return n;
  }

  /* ---------- view: footprint on the ground, chunk lists, shadow frustum ---------- */
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), box = new THREE.Box3();
  shadowCam.layers.set(LAYER.PROP);
  const p1 = new V3(), p2 = new V3(), foot = Array.from({ length: 5 }, () => new V3()), lx = new V3(), ly = new V3(), UP = new V3(0, 1, 0);
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const NDC = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]];
  function fitView() {
    camera.updateMatrixWorld(); const far = Math.min(170, camera.position.y * 2.6 + 60);
    for (let i = 0; i < 5; i++) {
      p1.set(NDC[i][0], NDC[i][1], 0.5).unproject(camera).sub(camera.position).normalize();
      const t = p1.y < -0.02 ? Math.min(far, -camera.position.y / p1.y) : far;
      foot[i].copy(camera.position).addScaledVector(p1, t); foot[i].y = 0;
    }
    const c = U.uCenter.value.copy(foot[4]), D = camera.position.distanceTo(c);
    U.uFogNear.value = D * 0.8; U.uFogFar.value = D * 2.4;
    // shadow box: smallest light-space rectangle around the footprint, snapped to whole texels
    const L = env.moonDir; lx.crossVectors(UP, L).normalize(); ly.crossVectors(L, lx);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < 4; i++) for (let h = 0; h <= 5; h += 5) {
      p2.copy(foot[i]); p2.y = h; const a = p2.dot(lx), b = p2.dot(ly);
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b);
    }
    const w = Math.ceil((x1 - x0 + 2) / 6) * 6, h = Math.ceil((y1 - y0 + 2) / 6) * 6, tx = w / SHADOW, ty = h / SHADOW;
    const cx = Math.round((x0 + x1) / 2 / tx) * tx, cy = Math.round((y0 + y1) / 2 / ty) * ty;
    shadowCam.left = -w / 2; shadowCam.right = w / 2; shadowCam.top = h / 2; shadowCam.bottom = -h / 2; shadowCam.near = 0; shadowCam.far = 260; shadowCam.updateProjectionMatrix();
    shadowCam.position.set(0, 0, 0).addScaledVector(lx, cx).addScaledVector(ly, cy).addScaledVector(L, c.dot(L) + 130);
    shadowCam.up.copy(ly); p2.copy(shadowCam.position).sub(L); shadowCam.lookAt(p2); shadowCam.updateMatrixWorld();
    U.uShadowM.value.multiplyMatrices(bias, pv.multiplyMatrices(shadowCam.projectionMatrix, shadowCam.matrixWorldInverse));
    U.uShadowPx.value = Math.max(1 / SHADOW, 0.035 / Math.max(w, h));
  }
  /* Props are instanced per kind across the whole level. Each pass draws a compacted copy holding only the instances it can see. */
  const herds = [], ball = new THREE.Sphere();
  function gather() {
    const all = []; level.group.traverse((o) => { if (o.isInstancedMesh && o.name && o.instanceColor && o.count > 3) all.push(o); });
    for (const src of all) {
      const copy = (mat) => { const m = new THREE.InstancedMesh(src.geometry, mat, src.count); m.frustumCulled = false; m.matrixAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return m; };
      const view = copy(src.material), shade = src.layers.mask === 1 << LAYER.PROP ? copy(propDepth) : null;
      view.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(src.count * 3), 3); view.instanceColor.setUsage(THREE.DynamicDrawUsage);
      view.layers.set(LAYER.FX); src.parent.add(view); if (shade) snowShadowScene.add(shade);
      if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere();
      src.layers.set(LAYER.HELD); herds.push({ src, view, shade });
    }
  }
  function scatter() { for (const h of herds) { h.view.removeFromParent(); h.view.dispose(); if (h.shade) { h.shade.removeFromParent(); h.shade.dispose(); } } herds.length = 0; }
  function cull(cam, shadow) {
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    for (const { src, view, shade } of herds) {
      const out = shadow ? shade : view; if (!out) continue;
      const A = src.instanceMatrix.array, C = src.instanceColor.array, B = out.instanceMatrix.array, D = shadow ? null : view.instanceColor.array, g = src.geometry.boundingSphere, e = g.center; let n = 0;
      for (let i = 0; i < src.count; i++) {
        const k = i * 16, sc = Math.hypot(A[k + 4], A[k + 5], A[k + 6]);
        ball.center.set(A[k] * e.x + A[k + 4] * e.y + A[k + 8] * e.z + A[k + 12], A[k + 1] * e.x + A[k + 5] * e.y + A[k + 9] * e.z + A[k + 13], A[k + 2] * e.x + A[k + 6] * e.y + A[k + 10] * e.z + A[k + 14]); ball.radius = g.radius * sc * 1.1;
        if (!frustum.intersectsSphere(ball)) continue;
        for (let q = 0; q < 16; q++) B[n * 16 + q] = A[k + q]; if (D) { D[n * 3] = C[i * 3]; D[n * 3 + 1] = C[i * 3 + 1]; D[n * 3 + 2] = C[i * 3 + 2]; } n++;
      }
      out.count = n; out.visible = src.visible && n > 0;
      const push = (a, w) => { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * w); a.needsUpdate = true; }; push(out.instanceMatrix, 16); if (D) push(view.instanceColor, 3);
      src.instanceMatrix.clearUpdateRanges(); src.instanceColor.clearUpdateRanges(); // the original is never uploaded
    }
  }
  /** Sorts the visible chunks into levels of detail: full only where snow has been worked and is close. */
  function chunkList(cam, geos, shadow) {
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    const half = level.size / 2, w = CHUNK * CELL, B = snow.busy, T = snow.T, C = camera.position, near = camera.position.distanceTo(U.uCenter.value);
    for (const g of geos) g.instanceCount = 0;
    for (let j = 0; j < nCh; j++) for (let i = 0; i < nCh; i++) {
      const x = i * w - half, z = j * w - half; box.min.set(x, -0.4, z); box.max.set(x + w + CELL, 4.8, z + w + CELL); if (!frustum.intersectsBox(box)) continue;
      const t = j * 2 * T + i * 2, r = i * 2 + 1 < T, d = j * 2 + 1 < T, busy = B[t] || (r && B[t + 1]) || (d && B[t + T]) || (r && d && B[t + T + 1]);
      const far = Math.hypot(x + w / 2 - C.x, C.y, z + w / 2 - C.z), size = far * (dawnView() ? 2.2 : 1);
      let k = busy ? (size < 82 ? 0 : size < 190 ? 1 : 2) : size < 82 ? 1 : 2; if (shadow) k = busy && !dawnView() && far < near * 1.5 ? 0 : 1;
      const g = geos[k], n = g.instanceCount; if (n >= MAXCH) continue;
      const a = g.attributes.aChunk.array; a[n * 2] = i * CHUNK; a[n * 2 + 1] = j * CHUNK; g.instanceCount = n + 1;
    }
    for (const g of geos) { const at = g.attributes.aChunk; at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, g.instanceCount) * 2); at.needsUpdate = true; }
  }
  const dawnView = () => camera.position.y < 30; // a low camera sees the whole town at once

  /* ---------- sizing ---------- */
  let W = 1, H = 1, dpr = 1, quality = 1, w = 1, h = 1;
  function sizeTargets(cw, ch) {
    w = Math.max(2, Math.round(cw * dpr * quality)); h = Math.max(2, Math.round(ch * dpr * quality)); main.setSize(w, h);
    let a = w, b = h; for (let i = 0; i < LEVELS; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); down[i].setSize(a, b); if (i < LEVELS - 1) up[i].setSize(a, b); }
    camera.aspect = cw / ch; camera.updateProjectionMatrix();
  }
  function resize() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); sizeTargets(W, H);
  }
  // hold 60 fps: drop resolution when frames run long, climb back when they settle, each retry waiting twice as long
  let ema = 16.7, slow = 0, quick = 0, wait = 300;
  function adapt(dt) {
    const ms = dt * 1000; if (!R.adaptive || ms > 120 || ms <= 0) return;
    ema += (ms - ema) * 0.06; slow = ema > 19.5 ? slow + 1 : 0; quick = ema < 17.6 ? quick + 1 : 0;
    if (slow > 45 && quality > 0.55) { quality = Math.max(0.55, quality * 0.86); wait = Math.min(wait * 2, 9000); slow = 0; ema = 16.7; sizeTargets(W, H); }
    else if (quick > wait && quality < 0.99) { quality = Math.min(1, quality * 1.12); quick = 0; sizeTargets(W, H); }
  }

  let frame = 0;
  function render(dt = 0.016) {
    U.uTime.value = (U.uTime.value + Math.min(dt, 0.1)) % 3600; renderer.info.reset(); adapt(dt);
    if (frame % 90 === 0) tagLayers();
    frame++;
    const ts = Math.min(dt, 0.033), night = 1 - smoothstep(0.4, 0.7, env.dawn); kickV.addScaledVector(kickP, -210 * ts).multiplyScalar(Math.exp(-13 * ts)); kickP.addScaledVector(kickV, ts); camera.position.add(kickP);
    U.uStorm.value = (mood.storm || 0) * night; U.uGust.value = 0.62 + 0.3 * Math.sin(U.uTime.value * 0.7) + 0.2 * Math.sin(U.uTime.value * 1.63 + 1); U.uSway.value = smoothstep(0.4, 1, env.wind) * 0.0085 * (0.5 + 0.7 * U.uGust.value);
    const age = U.uTime.value - born; U.uAurora.value = (mood.aurora || 0) * night * smoothstep(6, 16, age) * (0.62 + 0.38 * Math.sin(age * 0.11 + 0.6));
    const T = level && level.train; if (T && T.active) U.uTrain.value.set(T.nose ?? T.x + T.len / 2, T.z, T.len, night); else U.uTrain.value.w = 0;
    const b = R.beam || (level && level.beam); if (b) U.uBeam.value.set(b.x, b.z, b.angle, b.intensity); else U.uBeam.value.w = 0;
    moveRings(Math.min(dt, 0.05)); fitView(); uploadSnow(); bakeLamps(); pickReflections(U.uCenter.value.x, U.uCenter.value.z);
    drawShadow(); drawView(null); camera.position.sub(kickP);
  }
  function drawShadow() {
    renderer.setRenderTarget(shadowRT); renderer.clear(true, true, false); const f = R.flying, all = f ? f.count : 0; if (f) f.count = f.userData.big; // crumbs are too small to throw shadows
    if (level) { chunkList(shadowCam, shadowGeos, true); cull(shadowCam, true); renderer.render(snowShadowScene, shadowCam); }
    scene.overrideMaterial = propDepth; renderer.render(scene, shadowCam); scene.overrideMaterial = null; if (f) f.count = all;
  }
  function drawView(target) {
    if (level) { chunkList(camera, lods, false); cull(camera, false); }
    invVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    renderer.setRenderTarget(main); renderer.clear(false, true, false); renderer.render(scene, camera);
    let src = main.texture, sw = w, sh = h;
    for (let i = 0; i < LEVELS; i++) {
      downMat.uniforms.tSrc.value = src; downMat.uniforms.uPx.value.set(1 / sw, 1 / sh); downMat.uniforms.uFirst.value = i ? 0 : 1;
      pass(downMat, down[i]); src = down[i].texture; sw = down[i].width; sh = down[i].height;
    }
    for (let i = LEVELS - 2; i >= 0; i--) {
      upMat.uniforms.tSrc.value = i === LEVELS - 2 ? down[LEVELS - 1].texture : up[i + 1].texture; upMat.uniforms.tBase.value = down[i].texture;
      upMat.uniforms.uPx.value.set(0.5 / down[i + 1].width, 0.5 / down[i + 1].height); pass(upMat, up[i]);
    }
    finalMat.uniforms.tBlur.value = down[1].texture; finalMat.uniforms.uRes.value.set(w, h); pass(finalMat, target);
  }

  /** Renders one extra frame at the given size and returns it as a JPEG data URL. `after` runs once the picture is taken and before the live view is drawn again. */
  function capture(cw = 640, ch = 480, q = 0.86, after = null) {
    const sync = () => { fitView(); uploadSnow(); bakeLamps(); pickReflections(U.uCenter.value.x, U.uCenter.value.z); };
    const keep = [dpr, quality]; dpr = 1; quality = 1;
    renderer.setPixelRatio(1); renderer.setSize(cw, ch, false); sizeTargets(cw, ch); finalMat.uniforms.uTilt.value = 0.5;
    sync(); drawShadow(); drawView(null);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d').drawImage(canvas, 0, 0);
    [dpr, quality] = keep; finalMat.uniforms.uTilt.value = 0.9; after?.();
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); sizeTargets(W, H); sync(); drawShadow(); drawView(null);
    return c.toDataURL('image/jpeg', q);
  }

  const R = {
    scene, camera, renderer, env, lamps, beam: null, uniforms: U, LAYER, adaptive: true,
    rawShadow, glsl: { uniforms: UNIFORM_GLSL, light: LIGHT, shadow: SHADOWS, hash: HASH }, mat,
    makeMaterial, setLevel, clearLevel, setDawn, setMoon, setSun, warmRing, kick, resize, render, capture, tagLayers,
    set fade(v) { finalMat.uniforms.uFade.value = v; }, get fade() { return finalMat.uniforms.uFade.value; },
    /** Fraction of full resolution in use, for stats. */
    get quality() { return quality; }, set quality(q) { quality = q; sizeTargets(W, H); },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, width: w, height: h, quality, programs: renderer.info.programs.length }),
  };
  resize();
  return R;
}
