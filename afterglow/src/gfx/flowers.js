// Thousands of instanced flowers. Geometry is real (depth tested, no overdraw); CPU keeps spring state so stems recover after the car passes.
import { HEAD, LIB, LIGHTS, MIST, MAXS } from './common.js';
import { buffer, attr, rng } from './gl.js';
import { sampleLoop } from './loop.js';
import { EXHALE, POP, specIdx } from './blooms.js';

const CAP = 9000, F = 13; // floats per instance sent to the GPU

// vertex: x y z (head space, unit flower ~1 tall) | t (0 base..1 tip) | kind 0 stem 1 petal 2 centre 3 spark | u across petal
function builder() {
  const v = [], ix = [];
  const vert = (x, y, z, t, k, u = 0) => { v.push(x, y, z, t, k, u); return v.length / 6 - 1; };
  const tri = (a, b, c) => ix.push(a, b, c);
  // petal: spine points [radius, y], half widths; angle a
  const petal = (a, spine, wid, k = 1, cupIn = 0) => {
    const c = Math.cos(a), s = Math.sin(a); let pl = -1, pr = -1, pm = -1;
    for (let i = 0; i < spine.length; i++) {
      const [r, y] = spine[i], w = wid[i], t = i / (spine.length - 1);
      const m = vert(c * r, y, s * r, t, k, 0);
      if (w > 0.001) {
        const l = vert(c * r - s * w, y + cupIn * w, s * r + c * w, t, k, -1), q = vert(c * r + s * w, y + cupIn * w, s * r - c * w, t, k, 1);
        if (pm >= 0) { if (pl >= 0) { tri(pl, pm, l); tri(pm, m, l); tri(pm, pr, m); tri(pr, q, m); } else { tri(pm, m, l); tri(pm, q, m); } }
        pl = l; pr = q;
      } else if (pm >= 0 && pl >= 0) { tri(pl, pm, m); tri(pm, pr, m); pl = pr = -1; }
      pm = m;
    }
  };
  const stem = (h, w = 0.022) => { for (let j = 0; j < 2; j++) { const x = j ? 0 : w, z = j ? w : 0; const a = vert(-x, 0, -z, 0, 0), b = vert(x, 0, z, 0, 0), c = vert(-x * 0.7, h, -z * 0.7, 1, 0), d = vert(x * 0.7, h, z * 0.7, 1, 0); tri(a, b, c); tri(b, d, c); } };
  const leaf = (a, y0, len, up, w) => petal(a, [[0, y0], [len * 0.5, y0 + up], [len, y0 + up * 0.7]], [0.01, w, 0], 0);
  const disc = (y, r, n, h, k = 2) => { const c = vert(0, y + h, 0, 1, k); let p = -1, f = -1; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, q = vert(Math.cos(a) * r, y, Math.sin(a) * r, 0, k); if (p >= 0) tri(c, q, p); else f = q; p = q; } };
  return { v, ix, vert, tri, petal, stem, leaf, disc };
}
function geoms() {
  const G = [], T = Math.PI * 2;
  let b = builder(); // daisy: flat wheel of narrow petals, fat centre
  b.stem(0.72); b.leaf(0.6, 0.1, 0.3, 0.16, 0.05); b.leaf(3.6, 0.2, 0.26, 0.14, 0.045);
  for (let i = 0; i < 11; i++) b.petal(i / 11 * T, [[0.09, 0.73], [0.3, 0.79], [0.46, 0.76]], [0.035, 0.085, 0.045]);
  b.disc(0.75, 0.15, 7, 0.09); G.push(b);
  b = builder(); // tulip: tall closed cup with pointed lips
  b.stem(0.62, 0.028); b.leaf(0.4, 0.02, 0.26, 0.5, 0.075); b.leaf(3.3, 0.02, 0.22, 0.42, 0.07);
  for (let i = 0; i < 6; i++) { const o = i % 2 ? 0.86 : 1; b.petal(i / 6 * T, [[0.03, 0.6], [0.2 * o, 0.72], [0.215 * o, 0.92], [0.15 * o + (i % 2 ? 0 : 0.06), 1.14]], [0.03, 0.15, 0.14, 0], 1, 0.05); }
  b.disc(0.66, 0.1, 5, 0.1); G.push(b);
  b = builder(); // dandelion: airy sphere of spokes, each ending in a tiny star
  b.stem(0.74, 0.018); b.leaf(1, 0.02, 0.34, 0.07, 0.06); b.leaf(3, 0.02, 0.3, 0.07, 0.055); b.leaf(5.2, 0.02, 0.32, 0.06, 0.055);
  { const n = 34; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.86, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, R = 0.36; const dx = Math.cos(a) * r, dy = y, dz = Math.sin(a) * r; const cx = 0, cy = 0.86, w = 0.007;
      const sx = -Math.sin(a), sz = Math.cos(a); const p0 = b.vert(cx, cy, 0, 0, 1), p1 = b.vert(dx * R * 0.82 + sx * w, cy + dy * R * 0.82, dz * R * 0.82 + sz * w, 0.6, 1), p2 = b.vert(dx * R * 0.82 - sx * w, cy + dy * R * 0.82, dz * R * 0.82 - sz * w, 0.6, 1); b.tri(p0, p1, p2);
      const e = 0.052, ux = -dx * dy, uy = r * r, uz = -dz * dy, ul = Math.hypot(ux, uy, uz) || 1; const P = (s, u) => b.vert(dx * R + sx * s * e + ux / ul * u * e, cy + dy * R + uy / ul * u * e, dz * R + sz * s * e + uz / ul * u * e, 1, 3);
      const q0 = P(0, 1.1), q1 = P(-1, -0.7), q2 = P(1, -0.7); b.tri(q0, q1, q2); } }
  b.disc(0.8, 0.07, 6, 0.1); G.push(b);
  b = builder(); // star lily: six long recurved blades, sparks on stamens
  b.stem(0.66, 0.024); b.leaf(0.9, 0.12, 0.34, 0.2, 0.04); b.leaf(2.9, 0.24, 0.3, 0.2, 0.038); b.leaf(5, 0.36, 0.26, 0.16, 0.035);
  for (let i = 0; i < 6; i++) b.petal((i + 0.5) / 6 * T, [[0.03, 0.64], [0.2, 0.86], [0.42, 0.88], [0.6, 0.72]], [0.03, 0.095, 0.075, 0], 1, 0.25);
  for (let i = 0; i < 3; i++) { const a = i / 3 * T; b.petal(a, [[0.02, 0.7], [0.12, 1.0], [0.15, 1.05]], [0.008, 0.012, 0.03], 3); } G.push(b);
  b = builder(); // poppy: broad overlapping bowl, dark heart
  b.stem(0.7, 0.018); b.leaf(0.2, 0.08, 0.3, 0.14, 0.05); b.leaf(3.4, 0.12, 0.26, 0.12, 0.05);
  for (let i = 0; i < 5; i++) b.petal(i / 5 * T, [[0.03, 0.7], [0.24, 0.76 + (i % 2) * 0.02], [0.42, 0.93], [0.47, 0.98]], [0.06, 0.25, 0.27, 0.15], 1, 0.12);
  b.disc(0.74, 0.1, 6, 0.1); G.push(b);
  b = builder(); // fern-spark: arching fronds, leaflets, bright tips
  for (let f = 0; f < 4; f++) { const a = f / 4 * T + 0.4, c = Math.cos(a), s = Math.sin(a), L = 0.62 + 0.12 * (f % 2); const at = t => [c * L * t * (0.55 + 0.45 * t), (f % 2 ? 0.92 : 1.12) * Math.sin(t * 2.05) , s * L * t * (0.55 + 0.45 * t)];
    let pa = -1, pb = -1; for (let i = 0; i <= 5; i++) { const t = i / 5, p = at(t), w = 0.016 * (1 - t * 0.7), x = b.vert(p[0] - s * w, p[1], p[2] + c * w, t, 0), y = b.vert(p[0] + s * w, p[1], p[2] - c * w, t, 0); if (pa >= 0) { b.tri(pa, pb, x); b.tri(pb, y, x); } pa = x; pb = y; }
    for (let i = 1; i <= 7; i++) { const t = 0.16 + i * 0.105, p = at(t), n = at(t + 0.09), w = 0.2 * Math.sin(t * 2.7) + 0.02; for (const sd of [-1, 1]) { const m = b.vert(p[0], p[1], p[2], 0.1, 1), q = b.vert(n[0], n[1], n[2], 0.3, 1), e = b.vert(n[0] - s * w * sd, n[1] - 0.05, n[2] + c * w * sd, 1, 1); b.tri(m, q, e); } }
    const e = at(1), z = 0.05; for (let j = 0; j < 2; j++) { const x = j ? s : c, y = j ? -c : s; b.tri(b.vert(e[0] - x * z, e[1], e[2] - y * z, 1, 3), b.vert(e[0] + x * z, e[1], e[2] + y * z, 1, 3), b.vert(e[0], e[1] + z * 1.8, e[2], 1, 3)); b.tri(b.vert(e[0] - x * z, e[1], e[2] - y * z, 1, 3), b.vert(e[0], e[1] - z * 1.8, e[2], 1, 3), b.vert(e[0] + x * z, e[1], e[2] + y * z, 1, 3)); } }
  G.push(b);
  return G;
}
// cheap stand-in used in the reflection pass: stem blade + facetted head
function lowGeom(sp) {
  const b = builder(), T = Math.PI * 2, R = [0.44, 0.22, 0.36, 0.5, 0.44, 0.5][sp], y = [0.76, 0.86, 0.86, 0.8, 0.85, 0.6][sp], h = [0.05, 0.3, 0.36, 0.1, 0.1, 0.4][sp];
  b.tri(b.vert(-0.03, 0, 0, 0, 0), b.vert(0.03, 0, 0, 0, 0), b.vert(0, y, 0, 1, 0));
  const c = b.vert(0, y - h * 0.5, 0, 0.3, 1), n = 5; let p = -1; for (let i = 0; i <= n; i++) { const q = b.vert(Math.cos(i / n * T) * R, y + h * 0.4, Math.sin(i / n * T) * R, 0.9, 1); if (p >= 0) b.tri(c, p, q); p = q; }
  return b;
}

const VS = HEAD + LIB + LIGHTS + MIST + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; // t kind u
layout(location=2) in vec4 iA; // x z birth scale
layout(location=3) in vec4 iB; // rot seed bendx bendz
layout(location=4) in vec4 iC; // rgb lit
layout(location=5) in float iD; // species tint of centre
uniform sampler2D uGlow,uGlow2,uNoise,uCanvas;
out vec3 vC,vI; out vec4 vK,vF; out float vS;
void main(){
  float age=time-iA.z,seed=iB.y;
  float g=clamp(age/(.75+.3*seed),0.,1.);float up=1.-pow(1.-g,3.);up*=1.+.22*sin(g*3.14159)*(1.-g)*2.;
  float op=clamp((age-.32)/.65,0.,1.);op=op-1.;op=1.+op*op*(3.2*op+2.2);op=max(op,0.);   // head opens with a little pop
  vec3 p=aP;float cs=cos(iB.x),sn=sin(iB.x);p.xz=vec2(p.x*cs-p.z*sn,p.x*sn+p.z*cs);
  if(aT.y>.5||iD>4.5){float rr=length(p.xz);p.xz*=mix(.12,1.,op);p.y+=(1.-min(op,1.))*rr*.7*step(iD,4.5);}
  float s=iA.w,wl=uTr[0].w;if(wl>0.){float o=(age-wl*(.85+.3*seed))/3.;o=clamp(o,0.,1.);s*=1.-o*o*(3.-2.*o);if(o>=1.)age=-1.;}
  // the car always reads: whatever stands next to it parts and ducks
  vec2 cd=iA.xy-uCar.xy;float cr=length(cd),duck=1.-smoothstep(1.1,2.9,cr);s*=1.-.5*duck*(1.-uN.w);
float y=p.y*up*(.86+.3*seed);
  vec2 push=iB.zw;
  float w=time*(1.1+seed*.7)+iA.x*.35+iA.y*.27;push+=vec2(sin(w),cos(w*.83+1.3))*.055+uWind.xy*(.05+.05*sin(w*.6))*(1.-uFogC.w*.6);
  push+=cd/max(cr,.3)*duck*.55*(1.-uN.w);float shine=0.;int ns=int(uN.y);
  for(int i=0;i<${MAXS};i++){if(i>=ns)break;vec2 d=iA.xy-uSh[i].xy;float r=length(d),x=(r-uSh[i].z)/(uSh[i].w*1.6);float e=exp(-x*x)*uSC[i].w;push+=d/max(r,.3)*e*.9;shine+=e;}
  float bl=length(push);push*=min(1.,1.05/max(bl,1e-3));bl=min(bl,1.05);
  vec3 q=vec3(p.xz*s,0.).xzy;q.y=y*s;
  q.xz+=push*s*y*y*1.05;q.y-=bl*bl*y*y*s*.42;
  vec3 W=vec3(iA.x+q.x,q.y,iA.y+q.z);
  gl_Position=uVP*vec4(W,1.);
  // light: what lies on the ground around it plus its own glow
  vec3 g1=textureLod(uGlow,muv(W.xz),0.).rgb,g2=textureLod(uGlow2,muv(iA.xy),0.).rgb;
  vec3 irr=uAmb.rgb*(.5+.8*y)+g1*(.62-.32*min(y,1.))+g2*.35;
  int nl=min(int(uN.x),4);for(int i=0;i<nl;i++){vec3 L;float a=latt(i,W,L);irr+=uLC[i].rgb*a*.55;}
  irr+=vec3(1.,.8,.55)*headlight(W)*1.6+SPOTC*spotAt(iA.xy)*1.3;
  float born=exp(-max(0.,age-.5)*1.6)*step(.0,age);
  float lit=iC.w+shine*.8;
  float breathe=.88+.12*sin(time*.9+seed*19.+iA.x*.21);
  float gd=uRight.w;
  // light rolls slowly across the garden so it is never evenly lit
  float roll=texture(uNoise,iA.xy*.019+time*vec2(.011,.007)).r;roll=smoothstep(.34,.66,roll);
  float self=(.24+.6*gd)*breathe*(.35+1.3*roll)*(.6+.8*seed)+lit*.95+born*1.2+uFogC.w*.15;
  float root=smoothstep(-.1,.5,y)*.8+.2;
  float f=fogAmt(W);vF=vec4(fogCol()*f+g2*.12*f,1.-f);if(uWind.w>0.){vec4 mi=mistOf(W,uCanvas,uGlow2,uNoise);vF=vec4(vF.rgb*(1.-mi.a)+mi.rgb,vF.w*(1.-mi.a));}
  irr/=1.+.55*max(irr.r,max(irr.g,irr.b));vI=irr*root;vC=iC.rgb;vK=vec4(aT.z,aT.x,aT.y,iD);vS=self*root;
  if(age<0.)gl_Position=vec4(2.,2.,2.,1.);
}`;
const FS = HEAD + `in vec3 vC,vI; in vec4 vK,vF; in float vS; out vec4 o;
void main(){
  float u=abs(vK.x),t=clamp(vK.y,0.,1.),k=vK.z;vec3 c=vC,col;
  if(k<.5){col=vec3(.03,.085,.05)*vI*1.4+c*vS*(.05+.2*step(4.5,vK.w))*t;}
  else if(k<1.5){
    // lit from the throat, dark through the middle, burning along the lip
    vec3 deep=c*mix(c,vec3(1.),.06);float t3=t*t*t,throat=exp(-t*6.5),lip=t3*t*.95+pow(u,5.)*.45*t,rib=exp(-u*u*36.)*(1.-t)*.4;
    vec3 hot=mix(c,vec3(1.,.84,.5),.28);
    col=deep*(vS*.3)+hot*vS*(throat*1.9+rib)+mix(deep,c,min(1.,vS*lip*2.))*vS*lip*2.1;
    col+=deep*vI*(.12+.3*t);
  }else if(k<2.5){bool dark=vK.w>3.5&&vK.w<4.5;vec3 cc=dark?vec3(.04,.012,.02):vec3(1.,.55,.1);col=cc*(vS*(.8+1.3*t)+.03)+cc*vI*.35;}
  else{vec3 cc=mix(c,vec3(1.,.93,.78),.35);col=cc*(vS*2.6+.04)+cc*vI*.4;}
  o=vec4(col*vF.w+vF.rgb,1.);}`;

const KEYS = ['x', 'z', 'birth', 's', 'rot', 'seed', 'bx', 'bz', 'vx', 'vz', 'cr', 'cg', 'cb', 'lit', 'px', 'pz', 'sp', 'act', 'shed'];
export class Flowers {
  constructor(r) {
    this.r = r; const gl = r.gl; this.prog = r.prog('flower', VS, FS); this.n = 0; this.head = 0;
    for (const k of ['x', 'z', 'birth', 's', 'rot', 'seed', 'bx', 'bz', 'vx', 'vz', 'cr', 'cg', 'cb', 'lit', 'px', 'pz']) this[k] = new Float32Array(CAP);
    this.sp = new Uint8Array(CAP); this.act = new Uint8Array(CAP); this.shed = new Uint8Array(CAP); this.cnt = new Int32Array(7); this.start = new Int32Array(7);
    this.vis = new Int32Array(CAP); this.buf = new Float32Array(CAP * F); this.visN = 0;
    this.vb = buffer(gl, this.buf.byteLength, gl.DYNAMIC_DRAW);
    const mk = b => { const a = gl.createVertexArray(); gl.bindVertexArray(a); buffer(gl, new Float32Array(b.v)); attr(gl, 0, 3, 24, 0); attr(gl, 1, 3, 24, 12); buffer(gl, new Uint16Array(b.ix), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); for (let i = 2; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); return { a, n: b.ix.length }; };
    this.geo = geoms().map(mk); this.low = [0, 1, 2, 3, 4, 5].map(i => mk(lowGeom(i)));
    this.occ = new Map(); this.trisPer = this.geo.map(g => g.n / 3);
  }
  clear() { this.n = 0; this.head = 0; this.occ.clear(); }
  put(x, z, sp, birth, s, col, seed) {
    const key = Math.floor(x / 0.42) * 4099 + Math.floor(z / 0.42); if (this.occ.has(key)) { const o = this.occ.get(key); if (this.x[o] !== undefined && Math.floor(this.x[o] / 0.42) * 4099 + Math.floor(this.z[o] / 0.42) === key) { if (this.birth[o] < birth - 1 && birth - this.birth[o] > 0) this.lit[o] = Math.max(this.lit[o], 0.8), this.act[o] = 1; if (this.shed[o]) { this.birth[o] = birth; this.shed[o] = 0; } return false; } }
    let i; if (this.n < CAP) i = this.n++; else { i = this.head; this.head = (this.head + 1) % CAP; }
    this.occ.set(key, i); this.x[i] = x; this.z[i] = z; this.birth[i] = birth; this.s[i] = s; this.rot[i] = seed * 6.283; this.seed[i] = (seed * 7.13) % 1; this.px[i] = this.pz[i] = this.bx[i] = this.bz[i] = this.vx[i] = this.vz[i] = 0; this.lit[i] = 0; this.act[i] = 0; this.shed[i] = 0;
    this.cr[i] = col[0]; this.cg[i] = col[1]; this.cb[i] = col[2]; this.sp[i] = sp; return true;
  }
  // Plant each loop like a flower bed: big heroes at the heart, one dominant colour filling the bed in drifts, one accent ring
  // (another species) that follows the loop's shape, a low edging, and the rim petals of the mandala left bare so the drawn shape reads.
  // Everything sprouts on the exhale, from the pole outward.
  plant(info, b, now) {
    const { sol, cols } = info, rnd = rng((b.seed || 0.3) + 0.137), sp = specIdx(b.species), area = b.area || Math.PI * (b.radius || 3) ** 2, pw = b.power ?? 0.4, gold = !!b.gold, dm = sol.dmax, [px, pz] = sol.pole;
    const room = Math.max(0.4, 1 - this.n / CAP * 0.6), want = Math.min(460, Math.max(20, Math.round((area * (1.35 + 0.5 * pw + (gold ? 0.3 : 0)) + 10) * room)));
    const alt = [2, 0, 4, 0, 2, 3][sp], c = [0, 0, 0], A = cols[gold ? 1 : 0], B = cols[gold ? 0 : 1], P = cols[2].map((v, i) => v * 0.54 + A[i] * 0.46); let got = 0;
    const birth = (x, z) => { const l = Math.hypot(x - px, z - pz); return now + POP + Math.min(0.5, 0.36 * Math.min(1, l / dm) + 0.02 * l) + rnd() * 0.08; };
    const add = (x, z, k, m, s) => { const v = 0.82 + rnd() * 0.3; for (let i = 0; i < 3; i++) c[i] = m[i] * v; if (gold && m === A) c[1] = v * (0.32 + rnd() * 0.16); if (this.put(x, z, k, birth(x, z), s, c, rnd())) got++; };
    const big = Math.min(1.6, 0.82 + dm * 0.11 + pw * 0.3 + (gold ? 0.2 : 0)), hr = Math.max(0.62, Math.min(0.24 * dm, 1.3)); let clear = 0.5;
    if (dm > 0.9) { const m = 5 + (hr > 0.9 ? 2 : 0) + (gold ? 1 : 0), a0 = rnd() * 6.28; for (let i = 0; i < m; i++) { const a = a0 + i / m * 6.2832; add(px + Math.cos(a) * hr, pz + Math.sin(a) * hr, sp, i & 1 && m > 6 ? P : A, big * (0.74 + rnd() * 0.12)); } clear = hr + 0.42; }
    add(px, pz, sp, P, big);
    for (let t = 0; t < want * 14 && got < want; t++) {
      const x = sol.x0 + rnd() * sol.hx * 2, z = sol.z0 + rnd() * sol.hz * 2, q = sampleLoop(sol, x, z), u = Math.min(1, q[2] / dm); if (u < 0.33 || q[2] < 0.4) continue;
      const l = Math.hypot(x - px, z - pz); if (l < clear) continue;
      if (u < 0.4) { if (rnd() < 0.8) add(x, z, sp, A, 0.4 + rnd() * 0.1); } // edging
      else if (u > 0.55 && u < 0.67) add(x, z, alt, B, 0.6 + rnd() * 0.16);
      else if (u > 0.93 && rnd() < 0.25) add(x, z, sp, P, 0.95 + rnd() * 0.2); // highlights along the spine of a long bed
      else if (rnd() < 0.86) add(x, z, sp, A, 0.5 + 0.38 * u + rnd() * 0.2);
    }
    return got;
  }
  key(i) { return Math.floor(this.x[i] / 0.42) * 4099 + Math.floor(this.z[i] / 0.42); }
  // S.wilt: the shader shrinks old flowers away by itself; a few slots a frame are handed back here, with the odd falling petal
  reap(now, wilt) {
    let i = this.scan || 0; for (let k = 0; k < 500 && this.n; k++) { if (i >= this.n) { i = 0; if (k >= this.n) break; } const old = now - this.birth[i] - wilt * (0.85 + 0.3 * this.seed[i]);
      if (old > 0.5 && !this.shed[i]) { this.shed[i] = 1; if (this.seed[i] < 0.24) this.r.burst('petal', this.x[i], 0.6 * this.s[i], this.z[i], { n: 1 + (this.seed[i] < 0.08), color: [this.cr[i], this.cg[i], this.cb[i]], speed: 0.8, size: 0.8 }); }
      if (old > 3.05) this.drop(i); else i++; }
    this.scan = i;
  }
  drop(i) { const k = this.key(i), j = --this.n; if (this.occ.get(k) === i) this.occ.delete(k); if (j !== i) { const kj = this.key(j); for (const f of KEYS) this[f][i] = this[f][j]; if (this.occ.get(kj) === j) this.occ.set(kj, i); } this.head = 0; }
  // the exhale ring rolls outward through everything standing: a quick bow away from the heart as it passes
  bow(L, now, dt) {
    const T = now - L.birth, e1 = (T - POP) / EXHALE; if (e1 <= 0 || !L.D) return; const e0 = Math.max(0, (T - dt - POP) / EXHALE); if (e0 >= 1) { L.D = null; return; }
    const s = L.sol, span = s.dmax + s.margin, r0 = s.dmax - span * (1 - (1 - e0) ** 2), r1 = s.dmax - span * (1 - (1 - Math.min(1, e1)) ** 2), k = (3.4 + 2.6 * s.power) * (1 - 0.6 * Math.min(1, e1)), D = L.D, { x, z, vx, vz, lit, act } = this;
    for (let i = 0; i < this.n; i++) { const fx = (x[i] - s.x0) / s.ex, fz = (z[i] - s.z0) / s.ez; if (fx < 0 || fz < 0 || fx >= 64 || fz >= 64) continue; const d = D[(fz | 0) * 64 + (fx | 0)]; if (d > r0 || d <= r1) continue; const ax = x[i] - s.pole[0], az = z[i] - s.pole[1], l = Math.hypot(ax, az) || 1; vx[i] += ax / l * k; vz[i] += az / l * k; if (lit[i] < 0.55) lit[i] = 0.55; act[i] = 1; }
  }
  scatter(xz, species, ci, delay, now) {
    const pal = this.r.pal.fl, m = pal[((ci | 0) % 4 + 4) % 4], n = xz.length >> 1; for (let i = 0; i < n; i++) { const s = Math.abs(Math.sin(xz[2 * i] * 12.99 + xz[2 * i + 1] * 78.2) * 43758.5) % 1; this.put(xz[2 * i], xz[2 * i + 1], specIdx(species), now + (delay || 0) + i * 0.02, 0.7 + s * 0.35, m, s); }
  }
  // springs, culling, upload
  update(S, dt, cam, all) {
    if (dt > 0) for (const L of this.r.blooms.live) this.bow(L, S.time, dt);
    if (S.wilt > 0 && dt > 0) this.reap(S.time, S.wilt);
    const n = this.n, cp = S.carPush, cx = cp ? cp.x : 1e6, cz = cp ? cp.z : 1e6, cr = cp ? (cp.r || 1.5) + 0.5 : 0, cr2 = cr * cr, vx = cp ? cp.vx || 0 : 0, vz = cp ? cp.vz || 0 : 0;
    const { x, z, bx, bz, lit, act, vis, sp, cnt, start, buf } = this, PX = this.px, PZ = this.pz, rise = Math.exp(-Math.min(dt, 0.033) * 0.42); const vX = this.vx, vZ = this.vz; const h = Math.min(dt, 0.033);
    const m = cam.vp, near = 1.6; let nv = 0; cnt.fill(0);
    const spd = Math.min(1, Math.hypot(vx, vz) / 12), dl = Math.exp(-h * 1.1);
    for (let i = 0; i < n; i++) {
      const dx = x[i] - cx, dz = z[i] - cz, d2 = dx * dx + dz * dz;
      if (d2 < 30) {
        const d = Math.sqrt(d2) || 0.01, f = d2 < cr2 ? 1 - d / cr : 0; const gl = Math.max(0, 1 - d / 5.2); const l = gl * gl * (0.55 + 0.75 * spd); if (l > lit[i]) lit[i] += (l - lit[i]) * Math.min(1, h * 9); act[i] = 1;
        if (f > 0) { const k = 70 * h * f; vX[i] += (dx / d * 0.9 + vx * 0.08) * k; vZ[i] += (dz / d * 0.9 + vz * 0.08) * k; if (f > 0.3) { const q = Math.min(1, f * 1.5) * 1.05, s = 0.55 + 0.45 * spd; PX[i] = (vx * 0.06 + dx / d * 0.5) * q * s; PZ[i] = (vz * 0.06 + dz / d * 0.5) * q * s; const l2 = Math.hypot(PX[i], PZ[i]); if (l2 > 1.05) { PX[i] *= 1.05 / l2; PZ[i] *= 1.05 / l2; } } }
      }
      if (act[i]) {
        PX[i] *= rise; PZ[i] *= rise; vX[i] += ((PX[i] - bx[i]) * 46 - vX[i] * 5.2) * h; vZ[i] += ((PZ[i] - bz[i]) * 46 - vZ[i] * 5.2) * h; bx[i] += vX[i] * h; bz[i] += vZ[i] * h; lit[i] *= dl;
        if (bx[i] > 1.3) bx[i] = 1.3; else if (bx[i] < -1.3) bx[i] = -1.3; if (bz[i] > 1.3) bz[i] = 1.3; else if (bz[i] < -1.3) bz[i] = -1.3;
        if (lit[i] < 0.004 && Math.abs(bx[i]) + Math.abs(bz[i]) + Math.abs(vX[i]) + Math.abs(vZ[i]) < 0.01) { act[i] = 0; PX[i] = PZ[i] = 0; lit[i] = bx[i] = bz[i] = vX[i] = vZ[i] = 0; }
      }
      const X = x[i], Z = z[i], w = m[3] * X + m[11] * Z + m[15] + near; if (w < 0) continue;
      const px = m[0] * X + m[8] * Z + m[12], py = m[1] * X + m[9] * Z + m[13]; if (px > w || px < -w || py > w || py < -w * 1.05) continue;
      vis[nv++] = i; cnt[sp[i]]++;
    }
    let o = 0; for (let k = 0; k < 6; k++) { start[k] = o; o += cnt[k]; cnt[k] = 0; }
    for (let j = 0; j < nv; j++) {
      const i = vis[j], k = sp[i], q = (start[k] + cnt[k]++) * F;
      buf[q] = x[i]; buf[q + 1] = z[i]; buf[q + 2] = this.birth[i]; buf[q + 3] = this.s[i]; buf[q + 4] = this.rot[i]; buf[q + 5] = this.seed[i]; buf[q + 6] = bx[i]; buf[q + 7] = bz[i]; buf[q + 8] = this.cr[i]; buf[q + 9] = this.cg[i]; buf[q + 10] = this.cb[i]; buf[q + 11] = lit[i]; buf[q + 12] = k;
    }
    this.visN = nv; if (nv) { const gl = this.r.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.buf.byteLength, gl.DYNAMIC_DRAW); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, nv * F); }
  }
  draw(low) {
    if (!this.visN || !this.prog.ok) return; const r = this.r, gl = r.gl; this.prog.use();
    for (let k = 0; k < 6; k++) {
      const c = this.cnt[k]; if (!c) continue; const g = (low ? this.low : this.geo)[k], o = this.start[k] * F * 4, s = F * 4; gl.bindVertexArray(g.a); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, s, o); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, s, o + 16); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, s, o + 32); gl.vertexAttribPointer(5, 1, gl.FLOAT, false, s, o + 48);
      gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0, c); r.stats.drawCalls++;
    }
  }
}
