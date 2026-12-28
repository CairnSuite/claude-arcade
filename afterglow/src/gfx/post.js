// Bloom chain and the final print: hue-keeping tone map, film curve, halation, grain, vignette, tilt-shift.
import { FS0, FSQ } from './common.js';
import { Pick, Target, merge } from './gl.js';
import { BAKE_FS, DETAIL_FS, NOISE_FS } from './ground.js';

const DOWN = FS0 + `uniform sampler2D uTex;uniform vec4 uT; // texel, first pass, clamp
vec3 S(vec2 d){vec3 c=min(texture(uTex,vUv+d*uT.xy).rgb,vec3(uT.w));return uT.z>.5?c/(1.+max(c.r,max(c.g,c.b))*.35):c;}
void main(){vec3 c=S(vec2(0))*.25;c+=(S(vec2(-1.,-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.))+S(vec2(1.,1.)))*.1875;
 if(uT.z>.5){float m=max(c.r,max(c.g,c.b));m=m/(1.-min(m*.35,.97));c*=1./(1.-min(max(c.r,max(c.g,c.b))*.35,.97));c*=max(m-.45,m*.1)/max(m,1e-4);}o=vec4(c,1.);}`;
const UP = FS0 + `uniform sampler2D uTex;uniform vec4 uT;void main(){vec2 d=uT.xy;vec3 c=texture(uTex,vUv+d*vec2(-1.,0.)).rgb+texture(uTex,vUv+d*vec2(1.,0.)).rgb+texture(uTex,vUv+d*vec2(0.,-1.)).rgb+texture(uTex,vUv+d*vec2(0.,1.)).rgb;
 c+=(texture(uTex,vUv+d*vec2(-.7,-.7)).rgb+texture(uTex,vUv+d*vec2(.7,-.7)).rgb+texture(uTex,vUv+d*vec2(-.7,.7)).rgb+texture(uTex,vUv+d*vec2(.7,.7)).rgb);o=vec4(c*.125*uT.z,1.);}`;
const BLUR = FS0 + `uniform sampler2D uTex;uniform vec4 uT;void main(){vec2 d=uT.xy;vec4 c=texture(uTex,vUv)*.1964;
 c+=(texture(uTex,vUv+d*1.4117)+texture(uTex,vUv-d*1.4117))*.2969;c+=(texture(uTex,vUv+d*3.2941)+texture(uTex,vUv-d*3.2941))*.0945;c+=(texture(uTex,vUv+d*5.1765)+texture(uTex,vUv-d*5.1765))*.0104;o=c*uT.z;}`;
// long vertical streaks in the wet film: heavy-tailed kernel, a touch of sideways spread
const SMEAR = FS0 + `uniform sampler2D uTex;uniform vec4 uT;void main(){vec3 c=vec3(0);float w=0.;for(int i=-7;i<=7;i++){float f=float(i),k=1./(1.+f*f*.1);float j=f+.0;c+=min(texture(uTex,vUv+vec2(uT.x*f*.07,j*uT.y)).rgb,vec3(24.))*k;w+=k;}o=vec4(c/w*uT.z,1.);}`;

const comp = dof => FS0 + (dof ? '#define DOF\n' : '') + `
uniform sampler2D uTex,uB0,uB1,uB2;uniform vec4 uA,uB,uC,uD,uE; 
// A: exposure flash fade sat | B: vignette grain focus time | C: 1/src size, 1/out size | D: aspect sharpen bloom calm | E: lift rgb, photo
float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 tone(vec3 c,float ctr){
  c*=uA.x;
  float m=max(c.r,max(c.g,c.b))+1e-5;vec3 h=c/m;
  // shoulder on the peak channel only, so hue survives; whites are earned, not given
  float t=m<.42?m:.42+.58*(1.-exp(-(m-.42)/.74));
  float hot=smoothstep(2.6,14.,m)*.75+smoothstep(14.,50.,m)*.2;
  h=mix(h,vec3(1.),hot);
  c=h*t;
  // toe: real blacks
  c=c*(c+.0025)*1.02/(c+.0085);c=mix(c,c*c*(3.-2.*c),(.16+.4*ctr)*smoothstep(.03,.3,t));
  return c;
}
void main(){
  vec2 uv=vUv,c2=(uv-.5)*vec2(uD.x,1.);
#ifdef DOF
  float band=abs(uv.y-.4);float k=uB.z*smoothstep(.1,.62,band)*.017;vec3 c=vec3(0);float w=0.;float a0=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283;
  for(int i=0;i<28;i++){float f=float(i),r=sqrt((f+.5)/28.),a=f*2.39996+a0*.35;vec2 d=vec2(cos(a),sin(a))*r*k*vec2(1./uD.x,1.);vec3 s=min(texture(uTex,uv+d).rgb,vec3(20.));float q=1.+min(max(s.r,max(s.g,s.b)),6.)*.5;c+=s*q;w+=q;}c/=w;
#else
  vec3 c=texture(uTex,uv).rgb;
  if(uD.y>0.){vec2 d=uC.xy;vec3 n=texture(uTex,uv+vec2(d.x,0)).rgb+texture(uTex,uv-vec2(d.x,0)).rgb+texture(uTex,uv+vec2(0,d.y)).rgb+texture(uTex,uv-vec2(0,d.y)).rgb;
    vec3 s=c+(c-n*.25)*uD.y;c=clamp(s,min(c,n*.25)*.8,max(c,n*.25)*1.25+.002);}
#endif
  vec3 b0=texture(uB0,uv).rgb,b1=texture(uB1,uv).rgb,wide=texture(uB2,uv).rgb;
  // local adaptation: a bright garden pulls its own exposure down, so petals keep their colour and gaps stay dark
  float loc=max(wide.r,max(wide.g,wide.b));float ad=1./(1.+loc*1.15);
  c*=mix(1.,ad,.75);
  float bl=uD.z;c+=(b0*.55+b1*.45)*bl*mix(1.,ad,.8);
  c+=vec3(1.,.24,.08)*max(max(b0.r,b0.g)*.7-.35,0.)*bl*.35*ad;                    // halation, the warm fringe of film
  float vg=1.-uB.x*smoothstep(.35,1.25,length(c2)*1.25);c*=vg;
  c=tone(c,min(1.,loc*1.6));
  float L=dot(c,vec3(.2126,.7152,.0722));float cs=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));c=max(mix(vec3(L),c,uA.w*(1.+.22*(1.-cs)*smoothstep(.02,.2,L))),0.);
  c+=uE.rgb*(1.-smoothstep(0.,.16,L));                                             // petrol in the deepest shadows
  c=mix(c,c*vec3(1.035,1.,.955),smoothstep(.15,.8,L));
  c=mix(c,vec3(1.,.985,.95),uA.y);
  c*=1.-uA.z;
  c=mix(c*12.92,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c));
  float g=hh(gl_FragCoord.xy+floor(uB.w*24.)*vec2(17.3,9.1))+hh(gl_FragCoord.yx*1.03+floor(uB.w*24.)*vec2(5.7,31.7))-1.;
  c+=g*uB.y*(.35+.65*(1.-smoothstep(.3,.95,L)))*(.4+.6*smoothstep(.0,.05,L));
  o=vec4(c+(hh(gl_FragCoord.xy+3.1)-.5)/255.,1.);
}`;

export const UTIL_FS = merge(FS0, [NOISE_FS, DETAIL_FS, BAKE_FS, DOWN, UP, BLUR, SMEAR]);
export class Post {
  constructor(r) { this.r = r; const u = r.prog('util', FSQ, UTIL_FS); [r.pNoise, r.pDetail, r.pBake, this.pD, this.pU, this.pB, this.pS] = [0, 1, 2, 3, 4, 5, 6].map(i => new Pick(u, i)); this.pF = r.prog('final', FSQ, comp(false)); this.pFD = r.prog('finalDof', FSQ, comp(true)); this.vao = r.gl.createVertexArray(); }
  tri(p, tex, x, y, z, w) { const r = this.r, gl = r.gl, u = p.use(); r.bindTex(0, tex); if (u.uT) gl.uniform4f(u.uT, x, y, z, w); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); r.stats.drawCalls++; }
  makeChain(w, h) { const F = this.r.caps.COLOR, a = []; let x = w >> 1, y = h >> 1; for (let i = 0; i < 7 && Math.min(x, y) >= 4; i++) { a.push(new Target(this.r.gl, x, y, F)); x >>= 1; y >>= 1; } return a; }
  bloom(src, chain) {
    const gl = this.r.gl; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); let s = src;
    if (!this.pD.ok || !this.pU.ok) { gl.clearColor(0, 0, 0, 1); chain.forEach(t => { t.bind(); gl.clear(gl.COLOR_BUFFER_BIT); }); return; }
    chain.forEach((t, i) => { t.bind(); this.tri(this.pD, s.tex, 1 / s.w, 1 / s.h, i ? 0 : 1, i ? 400 : 60); s = t; });
    // wide adaptation field stays in the last level; add the rest back up
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = chain.length - 2; i > 0; i--) { const t = chain[i - 1], q = chain[i]; if (i === chain.length - 2) continue; t.bind(); this.tri(this.pU, q.tex, 1 / q.w, 1 / q.h, i > 3 ? 0.8 : 0.62, 0); } gl.disable(gl.BLEND);
  }
  final(src, chain, S, o) {
    const r = this.r, gl = r.gl, dof = (S.focus || 0) > 0.02 && this.pFD.ok, p = dof ? this.pFD : this.pF, u = p.use(); r.bindTex(0, src.tex); r.bindTex(11, chain[0].tex); r.bindTex(12, chain[Math.min(2, chain.length - 1)].tex); r.bindTex(14, chain[chain.length - 1].tex);
    const calm = r.calm ? 1 : 0; gl.uniform4f(u.uA, (S.exposure ?? 1) * (o.gain || 1), Math.min(1, (S.flash || 0) * (calm ? 0.35 : 1)), S.fade || 0, (S.sat ?? 1)); gl.uniform4f(u.uB, (S.vignette ?? 1) * 0.42, o.grain ?? 0.02, S.focus || 0, o.photo ? 1 : r.wall % 977);
    gl.uniform4f(u.uC, 1 / src.w, 1 / src.h, 1 / o.w, 1 / o.h); gl.uniform4f(u.uD, o.w / o.h, o.sharp ?? 0.25, o.bloom ?? 0.16, calm); gl.uniform4f(u.uE, 0.0006, 0.0016, 0.0024, o.photo ? 1 : 0); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); r.stats.drawCalls++;
  }
}
