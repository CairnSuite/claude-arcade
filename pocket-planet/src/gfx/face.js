// The planet's face: glossy bead eyes pressed into the clay, a carved mouth, chalk blush. Every mood is a pose we ease between.
import { program, lerp, clamp } from './gl.js';
const VS = `uniform vec4 uM; uniform vec2 uT; uniform vec2 uRes; uniform vec4 uK; uniform vec2 uC; out vec2 f;
void main(){ f=vec2(gl_VertexID&1,gl_VertexID>>1)*1.8-.9; vec2 w=vec2(dot(uK.xy,f),dot(uK.zw,f))+uC; vec2 s=vec2(dot(uM.xy,w),dot(uM.zw,w))+uT; gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.); }`;
const FS = `in vec2 f; out vec4 o; uniform sampler2D uNoise; uniform float uE; uniform vec4 uEye; /*open,arc,tight,spiral*/ uniform vec4 uMo; /*w,curve,open,round*/ uniform vec4 uLo; /*x,y,wide,blush*/ uniform vec4 uX; /*brow,browA,tear,tongue*/ uniform vec2 uTi; /*time,chew*/ uniform vec3 uZ; /*wavy,bubble,stroke*/ uniform vec3 uSk; uniform vec3 uBl;
vec4 acc=vec4(0.);
void lay(vec3 c,float a){ a=clamp(a,0.,1.); acc=vec4(c*a+acc.rgb*(1.-a),a+acc.a*(1.-a)); }
float aa(float d){ return smoothstep(uE,-uE,d); }
float ell(vec2 p,vec2 r){ float k=length(p/r); return (k-1.)*min(r.x,r.y)*(k<1.?1.:1.)/max(1.,1.); }
float bow(vec2 p,float w,float h){ float k=h/(w*w),x=clamp(p.x,-w,w); for(int i=0;i<4;i++){ float y=h*.5-k*x*x,g=-2.*k*x; float n=(x-p.x)+(y-p.y)*g; float m=1.+g*g+max((y-p.y)*-2.*k,0.); x=clamp(x-n/m,-w,w); } return length(p-vec2(x,h*.5-k*x*x)); }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
void main(){
  vec3 ink=vec3(.180,.080,.130); vec3 dent=uSk*vec3(.66,.42,.46); vec2 lk=uLo.xy; float wide=uLo.z;
  for(int i=0;i<2;i++){ float s=i==0?-1.:1.; vec2 p=f-vec2(s*.495+lk.x*.030,.140+lk.y*.02); p.x*=1.+.12*s*lk.x; float r=length(p/vec2(.142,.084)); lay(uBl,smoothstep(1.22,.22,r)*uLo.w*.78); }
  float open=uEye.x;
  for(int i=0;i<2;i++){ float s=i==0?-1.:1.; vec2 c=vec2(s*.285*(1.-.10*s*lk.x)+lk.x*.085,-.045+lk.y*.070); vec2 p=f-c; float fx=1.-.10*max(0.,s*lk.x); 
    vec2 r=vec2(.098*fx,.128)*wide; r.x*=1.+.10*(1.-open); float ry=max(r.y*open,.004); float vis=smoothstep(.10,.26,open)*(1.-uEye.w)*(1.-uEye.z);
    if(vis>.001){ vec2 re=vec2(r.x,ry); float d=ell(p,re); 
      float ds=ell(p-vec2(.010,.014),re+.012); lay(dent,smoothstep(.040,-.01,d)*.55*vis); lay(vec3(1.,.90,.80),smoothstep(.022,.0,abs(d-.020))*smoothstep(.0,.10,dot(p,vec2(.7,.7)))*.40*vis);
      float m=aa(d)*vis; vec2 q=p/re; vec3 e=mix(ink,vec3(.43,.225,.165),smoothstep(.05,1.0,q.y*.85+.25*q.x)*smoothstep(1.35,.55,length(q))); e*=.75+.5*smoothstep(1.,.2,length(q)); e+=vec3(.55,.33,.25)*smoothstep(.17,.03,abs(length(q-vec2(-.03,-.06))-.80))*smoothstep(.35,.95,dot(normalize(q+1e-4),vec2(.45,.89)))*.40; lay(e,m);
      vec2 hp=p-vec2(-.030,-.046*open)*wide+lk*vec2(.010,.008); lay(vec3(1.,.995,.97),aa(ell(hp,vec2(.036,.040*mix(.6,1.,open))*wide))*m); vec2 h2=p-vec2(.034,.046*open)*wide; lay(vec3(1.,.96,.90),aa(length(h2)-.0155*wide)*m*.85);
      float wet=uX.z; vec2 h3=p-vec2(-.002,.078*open)*wide; lay(vec3(.80,.93,.95),aa(ell(h3,vec2(.055,.022)*wide))*m*wet*.55); }
    float cv=(1.-smoothstep(.10,.26,open))*(1.-uEye.w)*(1.-uEye.z);
    if(cv>.001){ float h=-uEye.y*.095; float d=bow(p-vec2(0.,.012),.098*fx,h)-.0225*uZ.z; float dl=bow(p-vec2(.006,.024),.098*fx,h)-.0225*uZ.z; lay(vec3(1.,.90,.80),aa(dl-.004)*.30*cv); lay(dent,smoothstep(.028,.0,d)*.45*cv); lay(ink,aa(d)*cv); }
    if(uEye.z>.001){ vec2 q=vec2(p.x*-s,p.y); q*=1.; float d=min(seg(q,vec2(-.088,-.070),vec2(.062,.004)),seg(q,vec2(.062,.004),vec2(-.088,.072)))-.0225*uZ.z; lay(vec3(1.,.90,.80),aa(min(seg(q+vec2(.006*s,-.012),vec2(-.088,-.070),vec2(.062,.004)),seg(q+vec2(.006*s,-.012),vec2(.062,.004),vec2(-.088,.072)))-.026)*.28*uEye.z); lay(dent,smoothstep(.028,.0,d)*.45*uEye.z); lay(ink,aa(d)*uEye.z); }
    if(uEye.w>.001){ float rr=length(p); lay(vec3(.99,.945,.87),aa(rr-.138)*uEye.w); lay(dent,smoothstep(.03,.0,abs(rr-.142))*.5*uEye.w); float a=atan(p.y,p.x*s); float t=rr/.052-a/6.2832-uTi.x*.9; float w=abs(fract(t)-.5)*.052; float arm=smoothstep(uE,-uE,w-.0125)*smoothstep(.128,.118,rr); lay(ink,arm*uEye.w); }
    if(uX.y>.001){ vec2 b=f-c-vec2(-.004*s,-.205-.02*wide); float an=uX.x*-s; b=vec2(b.x*cos(an)-b.y*sin(an),b.x*sin(an)+b.y*cos(an)); float d=bow(b,.058,-.018)-.0165; lay(dent*.75,aa(d)*uX.y); }
  }
  // tear
  if(uX.z>.01){ float ph=fract(uTi.x*.33); vec2 p=f-vec2(-.335+lk.x*.085,.115+ph*.16); p.y+=.012; float w=.030*smoothstep(-.050,.012,p.y); float d=max(abs(p.x)-w,0.)+max(length(p-vec2(0.,.008))-.034,0.)*step(.008,p.y); d=min(length((p-vec2(0.,.010))/vec2(1.,1.1))-.027,seg(p,vec2(0.,-.036),vec2(0.,.0))-.010); float a=uX.z*smoothstep(0.,.12,ph)*smoothstep(1.,.75,ph); lay(vec3(.62,.86,.90),aa(d)*a); lay(vec3(1.),aa(length(p-vec2(-.009,.004))-.0075)*a); }
  // mouth
  vec2 m=f-vec2(lk.x*.075,.150+lk.y*.060+.02*uMo.z); float w=uMo.x; float cur=uMo.y; float op=uMo.z*(1.-.35*uTi.y);
  { float x=m.x/w; float yt=cur*(.055-.11*x*x); float bot=op*.200; float k=smoothstep(.05,.22,uMo.z);
    vec2 e=vec2(m.x,m.y-cur*.020); float el2=ell(e,vec2(w*1.02,bot+.012)); float sd=max(el2,yt+.012-m.y); sd=min(sd,max(el2,yt+.012-m.y)); vec2 cr=vec2(el2+.022,yt+.034-m.y); sd=min(max(cr.x,cr.y),0.)+length(max(cr,0.))-.022;
    float el=ell(m-vec2(0.,.045),vec2(w,.030+op*.085)); float d=mix(sd,el,uMo.w);
    if(uZ.x>.001){ float W2=w*1.85,x2=clamp(m.x,-W2,W2),ph=x2/W2*5.6+1.5708+.5*sin(uTi.x*9.),yy=.0185*sin(ph),sl=.0185*5.6/W2*cos(ph); float over=max(abs(m.x)-W2,0.); float l=length(vec2(over,(m.y-yy)/sqrt(1.+sl*sl)))-.0205*uZ.z; float l2=length(vec2(over,(m.y-.013-yy)/sqrt(1.+sl*sl)))-.0205*uZ.z; lay(vec3(1.,.90,.80),aa(l2)*.32*uZ.x); lay(dent,smoothstep(.026,0.,l)*.45*uZ.x); lay(ink,aa(l)*uZ.x); }
    k=max(k,0.); if(k<.999&&uZ.x<.999){ float ll=bow(m-vec2(.004,.014),w,cur*.11)-.019*uZ.z; float l=bow(m,w,cur*.11)-.0195*uZ.z; float q=(1.-k)*(1.-uZ.x); lay(vec3(1.,.90,.80),aa(ll-.003)*.30*q); lay(dent,smoothstep(.024,.0,l)*.45*q); lay(ink,aa(l)*q); }
    if(k>.001){ lay(vec3(1.,.90,.80),smoothstep(.024,.0,abs(d-.014))*smoothstep(.02,.10,m.y)*.30*k); lay(dent,smoothstep(.030,-.01,d)*.55*k); float a=aa(d)*k; lay(vec3(.541,.141,.259),a); vec2 tp=m-vec2(0.,mix(bot+.008,.045+op*.10,uMo.w)); lay(vec3(1.,.555,.550),aa(ell(tp,vec2(w*.62,.034+op*.070)))*a); lay(vec3(1.,.70,.68),aa(ell(tp+vec2(.01,.018),vec2(w*.34,.012+op*.022)))*a*.6); lay(vec3(.30,.05,.14),smoothstep(.055,.0,m.y-(mix(yt+.012,.045-op*.085,uMo.w)))*a*.50); }
  }
  if(uZ.y>.01){ float br=.5-.5*cos(uTi.x*1.7); float rb=(.058+.072*br)*min(1.,uZ.y*1.2); vec2 bc=m-vec2(.040+rb*.80,.022+rb*.30); bc*=vec2(1.+.05*sin(uTi.x*3.4),1.-.05*sin(uTi.x*3.4)); float d=length(bc)-rb; vec3 hi=vec3(.94,.99,1.); lay(hi,aa(d)*(.24+.62*smoothstep(-.030,0.,d))*uZ.y); lay(vec3(1.),aa(ell(bc-rb*vec2(-.36,-.40),vec2(rb*.27,rb*.20)))*uZ.y); lay(vec3(1.),aa(length(bc-rb*vec2(.42,.44))-rb*.09)*.7*uZ.y); }
  // licking tongue
  if(uX.w>.01){ vec2 p=m-vec2(w*.46,cur*.055-.110*cur*.21+.004); float an=-.28+.22*sin(uTi.x*7.); p=vec2(p.x*cos(an)-p.y*sin(an),p.x*sin(an)+p.y*cos(an)); float L=.072*uX.w; float d=seg(p,vec2(0.),vec2(0.,L))-.050*min(1.,uX.w*1.4); d=max(d,-p.y-.002); lay(dent,smoothstep(.026,.0,d)*.45*step(0.,p.y)); lay(vec3(.93,.455,.43),aa(d)); lay(vec3(.78,.31,.32),aa(seg(p,vec2(0.,.0),vec2(0.,L*.75))-.006)*.7); lay(vec3(1.,.72,.67),aa(length(p-vec2(-.016,L+.006))-.010)*.7); }
  if(acc.a<.003) discard; o=acc; }`;
// open, arc(-1 sleepy U .. 1 happy arch), tight, spiral | mouth w, curve, open, round | wide, blush | brow tilt, brow alpha, tear, tongue
const POSE = {
  sleep: [0, -0.70, 0, 0, 0.038, 0.10, 0.36, 1, 1, 0.70, 0, 0, 0, 0, 0, 1],
  calm: [1, 0.2, 0, 0, 0.084, 0.56, 0, 0, 1, 0.72, 0, 0, 0, 0, 0, 0],
  ooh: [1, 0.2, 0, 0, 0.060, 0.1, 0.60, 1, 1.17, 0.65, 0.10, 0.75, 0, 0, 0, 0],
  squish: [0, 0.2, 1, 0, 0.066, -0.24, 0.0, 0, 1, 0.95, 0, 0, 0, 0, 1, 0],
  joy: [0, 1.0, 0, 0, 0.168, 0.30, 1.05, 0, 1, 1.0, 0, 0, 0, 0, 0, 0],
  yum: [0, 0.86, 0, 0, 0.118, 0.85, 0, 0, 1, 0.95, 0, 0, 0, 1, 0, 0],
  dizzy: [0, 0.2, 0, 1, 0.066, -0.25, 0, 0, 1, 0.45, -0.25, 0.7, 0, 0, 1, 0],
  sad: [0.94, 0.2, 0, 0, 0.070, -0.42, 0, 0, 1.10, 0.55, 0.52, 0.95, 1, 0, 0, 0],
};
const ORDER = 16, BLUSH = [0.957, 0.355, 0.455];
export class Face {
  constructor() { this.v = POSE.calm.slice(); this.lx = 0; this.ly = 0; this.tilt = 0; this.sq = 0; this.k = new Float32Array(4); }
  init(gl, noise) { this.gl = gl; this.noise = noise; this.pr = program(gl, 'face', VS, FS); }
  reset() { this.snap = true; }
  draw(view, pl, theme, t, dt) {
    if (this.snap) { this.snap = false; dt = 9; }
    const f = pl.face || (pl.face = {}), pose = POSE[f.mood] || POSE.calm, k = 1 - Math.exp(-dt * 17), v = this.v;
    for (let i = 0; i < ORDER; i++) v[i] = lerp(v[i], pose[i], k);
    const kl = 1 - Math.exp(-dt * 12); this.lx = lerp(this.lx, clamp(f.lookX || 0, -1, 1), kl); this.ly = lerp(this.ly, clamp(f.lookY || 0, -1, 1), kl);
    this.tilt = lerp(this.tilt, clamp((pl.spinVel || 0) * 0.10, -0.22, 0.22), 1 - Math.exp(-dt * 5));
    // jelly: read the wobble's low modes and squash the face with them
    let c1 = 0, s1 = 0, c2 = 0, s2 = 0; const D = pl.disp, ds = Math.PI * 2 / 512;
    for (let i = 0; i < 512; i += 8) { const a = pl.spin + i * ds, d = D[i]; c1 += d * Math.cos(a); s1 += d * Math.sin(a); c2 += d * Math.cos(2 * a); s2 += d * Math.sin(2 * a); }
    const R = pl.R, n = 1 / 32; c1 *= n; s1 *= n; c2 *= n; s2 *= n;
    const amp = clamp(Math.hypot(c2, s2) / R * 1.5, 0, 0.35), ph = Math.atan2(s2, c2) / 2, co = Math.cos(ph), si = Math.sin(ph);
    const br = Math.sin(t * 1.7) * 0.010, S = R * lerp(1.27, 1.0, clamp((R - 26) / 50, 0, 1)) * (f.scale || 1), sx = S * (1 - br * 0.6), sy = S * (1 + br);
    const p = 1 + amp, q = 1 - amp * 0.8, a = p * co * co + q * si * si, b = (p - q) * co * si, d = p * si * si + q * co * co;
    const ct = Math.cos(this.tilt), st = Math.sin(this.tilt);
    // K = squash * rotate * scale
    const K = this.k; K[0] = (a * ct + b * st) * sx; K[1] = (-a * st + b * ct) * sy; K[2] = (b * ct + d * st) * sx; K[3] = (-b * st + d * ct) * sy;
    const gl = this.gl, u = this.pr.u; gl.useProgram(this.pr.p); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.uniform1i(u.uNoise, 1);
    gl.uniform4f(u.uM, view.a, view.b, view.c, view.d); gl.uniform2f(u.uT, view.tx, view.ty); gl.uniform2f(u.uRes, view.w, view.h);
    gl.uniform4fv(u.uK, K); gl.uniform2f(u.uC, c1 * 0.8 + this.lx * R * 0.035, s1 * 0.8 + this.ly * R * 0.03 + R * 0.035);
    const chew = f.mood === 'yum' ? 0.5 + 0.5 * Math.sin(t * 13) : 0, open = v[0] * (1 - clamp(f.blink || 0, 0, 1));
    gl.uniform1f(u.uE, Math.max(view.px / S * 0.85, 0.002)); gl.uniform4f(u.uEye, open, v[1], v[2], v[3]);
    gl.uniform4f(u.uMo, v[4] * (1 + 0.06 * chew), v[5], clamp(v[6] + (f.mouth || 0) * 0.35 * (v[6] > 0.02 ? 1 : 0), 0, 1.2) * (f.mood === 'sleep' ? 0.8 + 0.4 * Math.sin(t * 1.7) : 1), v[7]);
    gl.uniform4f(u.uLo, this.lx, this.ly, v[8], clamp(v[9] * 0.75 + (f.blush || 0) * 0.5, 0, 1)); gl.uniform4f(u.uX, v[10], v[11], v[12], v[13]); gl.uniform2f(u.uTi, t % 1000, chew); gl.uniform3f(u.uZ, clamp(v[14]), clamp(v[15]), lerp(1.22, 1.02, clamp((R - 26) / 50, 0, 1))); gl.uniform3fv(u.uSk, theme.body); gl.uniform3fv(u.uBl, theme.blush || BLUSH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
