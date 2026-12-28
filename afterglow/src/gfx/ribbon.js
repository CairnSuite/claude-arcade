// The live light ribbon: two hot tail-light lines in a soft coloured body, plus the bake of whatever falls off its tail.
import { HEAD, LIB } from './common.js';
import { Pick, buffer, attr, merge } from './gl.js';
const MAXP = 1024, F = 8;

const VS = HEAD + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; // x z side w | heat a birth along
uniform vec3 uMode; // width scale, height, 0 screen / 1 map
out vec4 vA; out vec2 vB; 
vec2 muv(vec2 p){return (p-uLot.xy)*uLot.zw;}
void main(){vA=vec4(aA.z*uMode.x,aB.x,aB.y,aB.z);vB=vec2(aA.w,aB.w);
 if(uMode.z>.5){gl_Position=vec4(muv(aA.xy)*2.-1.,0.,1.);return;}
 vec3 P=vec3(aA.x,uMode.y,aA.y);gl_Position=uVP*vec4(P,1.);
 // drawn as if a little nearer, so stems and heads standing in front never hide the live line; not beside the car
 vec4 q=uVP*vec4(P+normalize(uCam.xyz-P)*1.15*smoothstep(1.6,3.2,distance(aA.xy,uCar.xy)),1.);gl_Position.z=q.z/q.w*gl_Position.w;}`;
// Heat is shape before it is colour. Cool: two thin tail-light lines with a faint wash between. Hot: they slide together
// and fuse into one fat white-cored band. The last of the tail breaks into dashes, so what is about to go is plain to see.
const SHAPE = `
float sepOf(float h){return .62*(1.-smoothstep(.4,.88,h));}
float thickOf(float h){return .085+.3*h*h;}
`;
const FS = HEAD + LIB + SHAPE + `
in vec4 vA; in vec2 vB; out vec4 o; uniform sampler2D uNoise;
void main(){
  float x=vA.x,heat=clamp(vA.y,0.,1.),a=vA.z,al=vB.y,ax=abs(x),px=fwidth(x);
  float wob=(texture(uNoise,vec2(al*.021,.37)).r-.5)*.1*(1.-heat),sep=sepOf(heat),fw=thickOf(heat),W=max(fw,px*.8);
  float dl=ax-sep-wob,fil=exp(-pow(dl/W,2.))*sqrt(fw/W),near=exp(-pow(dl/(W+.24),2.));
  float br=texture(uNoise,vec2(x*.55+wob,al*.004+.13)).a;br=.55+.9*smoothstep(.42,.74,br);
  float body=exp(-x*x*1.7),edge=1.-smoothstep(.95,2.1,ax);
  float flow=.9+.1*sin(al*.9-time*5.)+.3*heat*pow(.5+.5*sin(al*.33-time*3.2),14.);
  vec3 c=trailCol(heat),hot=mix(c,vec3(1.,.95,.86),.05+.72*heat*heat*heat);
  float ember=mix(smoothstep(.4,.47,fract(al*.85))*(1.-smoothstep(.93,1.,fract(al*.85)))*1.35,1.,smoothstep(.1,.36,a)),A=smoothstep(0.,.3,a);
  vec3 col=(c*(body*mix(.16,.7,heat)*br+near*(.4+.7*heat))+hot*fil*(3.3+4.6*heat))*flow;
  col*=edge*ember*A*(.5+.65*a);
  o=vec4(col,1.);
}`;
const FS_MAP = HEAD + LIB + SHAPE + `
in vec4 vA; in vec2 vB; out vec4 o; uniform vec4 uBake;uniform sampler2D uNoise; // colour gain, alpha, carve, 0
void main(){float x=vA.x,ax=abs(x),heat=clamp(vA.y,0.,1.),al=vB.y;bool live=uBake.y<=0.;vec3 c=trailCol(live?heat:min(heat,.62));
 float l=exp(-pow((ax-sepOf(heat))/(thickOf(heat)+.07),2.)),body=exp(-x*x*1.3),e=1.-smoothstep(1.,2.,ax);
 float fil=smoothstep(.45,.75,texture(uNoise,vec2(x*.55,al*.004+.13)).a);
 vec3 col=(c*(body*mix(.2,.6,heat)+fil*body*.4)+mix(c,vec3(1.,.9,.75),live?.3:.06)*l*.8)*e;
 if(uBake.z>.5){float k=(1.-smoothstep(1.,1.85,ax))*.85+exp(-pow((ax-.7)/.3,2.))*.15;o=vec4(0.,0.,0.,k*uBake.y);return;}
 if(!live){float a=clamp((body*.5+l*.55)*e,0.,1.)*uBake.y;o=vec4(col*uBake.x*(.7+.4*heat),a);}
 else o=vec4(col*uBake.x*(.75+.7*heat)*smoothstep(0.,.5,vA.z),0.);}`;

// dims whatever is already glowing under the ribbon so the live line always reads first
const FS_DIM = HEAD + `in vec4 vA; in vec2 vB; out vec4 o;void main(){float x=vA.x;float k=exp(-x*x*.62)*(1.-smoothstep(1.2,2.1,abs(x)))*smoothstep(0.,.5,vA.z);o=vec4(vec3(1.-.72*k*min(1.,uRight.w*1.6)),1.);}`;
const ALL_FS = merge(HEAD, [FS, FS_MAP, FS_DIM], [LIB, SHAPE]);
export class Ribbon {
  constructor(r) {
    this.r = r; const gl = r.gl; const p = r.prog('ribbon', VS, ALL_FS); this.pMain = new Pick(p, 0); this.pMap = new Pick(p, 1);
    this.pDim = new Pick(p, 2); this.buf = new Float32Array(MAXP * 2 * F); this.bbuf = new Float32Array(MAXP * 2 * F);
    const mk = () => { const vb = buffer(gl, this.buf.byteLength, gl.DYNAMIC_DRAW), a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, vb); attr(gl, 0, 4, 32, 0); attr(gl, 1, 4, 32, 16); gl.bindVertexArray(null); return { vb, a }; };
    this.live = mk(); this.bake = mk(); this.n = 0;
    this.prev = { n: 0, x: new Float32Array(MAXP), z: new Float32Array(MAXP), w: new Float32Array(MAXP), heat: new Float32Array(MAXP), a: new Float32Array(MAXP), birth: new Float64Array(MAXP) };
    this.last = -1e9; this.carved = -1e9; this.along = new Float64Array(MAXP); this.base = 0; this.log = new Float32Array(24000); this.logN = 0;
  }
  clear() { this.prev.n = 0; this.last = -1e9; this.carved = -1e9; this.n = 0; this.logN = 0; }
  // strip vertices for points i0..i1 of t
  strip(t, i0, i1, out, off = 0, lo = i0, hi = i1) {
    let v = 0, al = off; for (let i = i0; i <= i1; i++) {
      const a = Math.max(lo, i - 1), b = Math.min(hi, i + 1); let dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const w = t.w[i];
      if (i > i0) al += Math.hypot(t.x[i] - t.x[i - 1], t.z[i] - t.z[i - 1]);
      for (let s = -1; s <= 1; s += 2) { out[v++] = t.x[i]; out[v++] = t.z[i]; out[v++] = s; out[v++] = w; out[v++] = t.heat[i]; out[v++] = t.a ? t.a[i] : 1; out[v++] = -dz; out[v++] = dx; }
    }
    return v / F;
  }
  // convert (nx,nz) scratch into positions for a width scale; writes along
  finish(out, nv, scale, off) {
    let al = off, px = 0, pz = 0; for (let i = 0; i < nv; i += 2) { const o = i * F, x = out[o], z = out[o + 1]; if (i) al += Math.hypot(x - px, z - pz); px = x; pz = z; const nx = out[o + 6], nz = out[o + 7], w = out[o + 3] * scale; for (let k = 0; k < 2; k++) { const q = o + k * F, s = k ? 1 : -1; out[q] = x + nx * w * s; out[q + 1] = z + nz * w * s; out[q + 7] = al; } }
  }
  update(S) {
    const t = S.trail; this.n = 0; if (!t) return; const n = Math.min(t.n, MAXP), p = this.prev, gl = this.r.gl, snow = this.r.snow;
    // ---- anything that fell off (or is about to) is burned into the light canvas
    const newest = n ? t.birth[n - 1] : -1e9; if (newest < this.last - 0.5) { this.last = -1e9; this.carved = -1e9; }
    if (p.n && this.pMap.ok) { const first = n ? t.birth[0] : 1e9; let i0 = 0; while (i0 < p.n && p.birth[i0] < this.last) i0++; let i1 = i0; while (i1 < p.n - 1 && (p.birth[i1 + 1] <= first + 1e-6 || (p.a[i1 + 1] < 0.55 && p.birth[i1 + 1] <= newest - 0.4))) i1++; if (i1 > i0) { this.bakeSeg(p, i0, i1, 0.62, 0.6); this.last = p.birth[i1]; } }
    p.n = n; for (let i = 0; i < n; i++) { p.x[i] = t.x[i]; p.z[i] = t.z[i]; p.w[i] = t.w[i]; p.heat[i] = t.heat[i]; p.a[i] = t.a ? t.a[i] : 1; p.birth[i] = t.birth[i]; }
    if (snow && n > 2 && this.pMap.ok) { let i0 = n - 2; while (i0 > 0 && t.birth[i0 - 1] >= this.carved) i0--; if (n - 2 > i0) { this.bakeSeg(p, i0, n - 2, 0, 0.9, true); this.carved = t.birth[n - 2]; } }
    if (n < 2) return;
    // pattern anchor moves with dropped length so streaks stay put on the ground
    if (this.r.trailS !== undefined) { /* reserved */ }
    const nv = this.strip(t, 0, n - 1, this.buf); let off = 0; if (t.s) off = t.s[0]; else { if (this.fx !== undefined && this.fb !== t.birth[0]) this.base += Math.hypot(t.x[0] - this.fx, t.z[0] - this.fz); this.fx = t.x[0]; this.fz = t.z[0]; this.fb = t.birth[0]; off = this.base; }
    this.finish(this.buf, nv, 2.1, off % 4096); this.n = nv; gl.bindBuffer(gl.ARRAY_BUFFER, this.live.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.buf, 0, nv * F);
  }
  bakeSeg(t, i0, i1, gain, alpha, carve = false, replay = false) {
    if (!this.pMap.ok) return; const r = this.r, gl = r.gl; if (i1 - i0 >= MAXP) i1 = i0 + MAXP - 1; const nv = this.strip(t, i0, i1, this.bbuf, 0, 0, replay ? i1 : Math.max(i1, (t.n || i1 + 1) - 1)); this.finish(this.bbuf, nv, 2.0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bake.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bbuf, 0, nv * F);
    const u = this.pMap.use(); gl.uniform3f(u.uMode, 2.0, 0, 1); gl.uniform4f(u.uBake, gain, alpha, carve ? 1 : 0, 0); gl.enable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    if (carve) { gl.colorMask(false, false, false, true); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); } else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.bake.a); r.eachCanvas(() => gl.drawArrays(gl.TRIANGLE_STRIP, 0, nv));
    if (carve) { gl.colorMask(true, true, true, true); gl.blendEquation(gl.FUNC_ADD); }
    else if (!replay) { const L = this.log; for (let i = i0; i <= i1 && this.logN + 5 < L.length; i++) { L[this.logN++] = t.x[i]; L[this.logN++] = t.z[i]; L[this.logN++] = t.w[i]; L[this.logN++] = t.heat[i]; L[this.logN++] = i === i0 ? 1 : 0; } }
  }
  replay() { // after context restore
    const L = this.log, n = this.logN / 5 | 0, t = { x: new Float32Array(MAXP), z: new Float32Array(MAXP), w: new Float32Array(MAXP), heat: new Float32Array(MAXP), a: null }; let c = 0;
    const flush = () => { if (c > 1) { this.bakeSeg(t, 0, c - 1, 0.62, 0.6, false, true); if (this.r.snow) this.bakeSeg(t, 0, c - 1, 0, 0.9, true, true); } c = 0; };
    for (let i = 0; i < n; i++) { if (L[i * 5 + 4] || c >= MAXP) flush(); t.x[c] = L[i * 5]; t.z[c] = L[i * 5 + 1]; t.w[c] = L[i * 5 + 2]; t.heat[c] = L[i * 5 + 3]; c++; } flush();
  }
  drawGlow() { if (!this.n || !this.pMap.ok) return; const r = this.r, gl = r.gl, u = this.pMap.use(); gl.uniform3f(u.uMode, 2.1, 0, 1); gl.uniform4f(u.uBake, 3, 0, 0, 0); gl.bindVertexArray(this.live.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.n); r.stats.drawCalls++; }
  draw() {
    if (!this.n || !this.pMain.ok) return; const r = this.r, gl = r.gl; let u; if (this.pDim.ok) { u = this.pDim.use(); gl.uniform3f(u.uMode, 2.1, 0.04, 0); gl.blendFunc(gl.DST_COLOR, gl.ZERO); gl.bindVertexArray(this.live.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.n); } u = this.pMain.use(); gl.uniform3f(u.uMode, 2.1, 0.045, 0);
    if (r.caps.hdr) gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.live.a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, this.n); gl.blendEquation(gl.FUNC_ADD); r.stats.drawCalls++;
  }
}
