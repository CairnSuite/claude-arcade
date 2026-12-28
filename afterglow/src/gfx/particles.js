// Everything small in the air: rain, snow, splashes, fireflies, lamp glow, the lighthouse beam and one pooled burst system.
import { HEAD, LIB, LIGHTS, MAXL } from './common.js';
import { Pick, buffer, attr, merge } from './gl.js';

const LIGHT = 2.7, REACH = 1.45; // keep in step with renderer.js
const CORNER = `vec2 corner(){return vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;}`;
const AIRLIT = `vec3 airLight(vec3 P){vec3 c=textureLod(uGlow2,muv(P.xz),0.).rgb*exp(-P.y*.22)*.9+textureLod(uGlow,muv(P.xz),0.).rgb*exp(-P.y*.7)*.35;int nl=min(int(uN.x),8);for(int i=0;i<nl;i++){vec3 L;c+=uLC[i].rgb*latt(i,P,L)*.42;}c+=vec3(1.,.82,.6)*headlight(P)*.5;return c;}`;

const FALL_VS = HEAD + LIB + LIGHTS + CORNER + `
uniform sampler2D uGlow,uGlow2;uniform vec4 uBox;uniform vec2 uKind; // centre xz, size, height | snow, count
out vec2 vL; out vec4 vC;
${AIRLIT}
void main(){
  vec4 h=h41(float(gl_InstanceID)+1.);vec2 c=corner();vL=c;float fz=uFogC.w,snow=uKind.x;
  float sp=.8+.45*h.w;vec3 P;float H=uBox.w;
  vec2 drift=uWind.xy*uWind.z*(snow>.5?.35:.045)*sp;
  P.y=mod(h.y*H-uWind.z*sp+uN.z*(.5+h.w),H);
  P.xz=h.xz*uBox.z+drift;
  if(snow>.5)P.xz+=vec2(sin(time*(.5+h.w)+h.x*40.),cos(time*(.4+h.z)+h.y*40.))*.55*(1.-fz*.7);
  P.xz=mod(P.xz-uBox.xy+uBox.z*.5,uBox.z)+uBox.xy-uBox.z*.5;
  vec3 V=uCam.xyz-P;float dist=length(V);V/=dist;
  float pw=uMisc.z*dist;                                    // world size of a pixel here
  vec3 lit=airLight(P);float amt=1.;vec2 e;vec3 A,B;
  if(snow>.5){float s=mix(.05,.17,h.w*h.w*h.w)*(1.+fz*.35);s=max(s,pw*.9);A=uRight.xyz;B=uUp.xyz;e=vec2(s);
    lit=lit*1.5+uAmb.rgb*3.+uSky1.rgb*.5;amt=.75;
    lit+=(mix(trailCol(h.x),vec3(1.,.86,.6),.4)*(.6+.6*sin(time*2.+h.y*50.)))*fz*1.6;
  }else{
    vec3 dir=normalize(vec3(uWind.x*.045,-1.,uWind.y*.045));vec3 sd=normalize(cross(dir,V));
    float len=mix(.42+.5*h.w,.0,smoothstep(0.,.75,fz)),wd=.011;
    float bead=.045+.05*h.w*h.w;wd=mix(wd,bead,smoothstep(.45,1.,fz));len=max(len,wd);
    float w2=max(wd,pw*.55);amt=mix(wd/w2*1.6,min(1.,wd*wd/(w2*w2)*1.5),fz);A=sd;B=mix(dir,normalize(cross(sd,V)),step(len,wd*1.01));e=vec2(w2,max(len,w2));
    lit=lit*mix(1.15,1.3,fz)+uSky1.rgb*.16;
    vec3 magic=mix(trailCol(fract(h.x*3.1)),vec3(1.,.8,.5),.45*h.z);
    lit+=magic*fz*(1.5+2.2*pow(.5+.5*sin(time*(1.2+h.z)+h.y*60.),3.))*(.35+.65*uRight.w);
  }
  float near=mix(smoothstep(1.5,6.,dist),smoothstep(11.,20.,dist)*.55,min(uHead2.y,1.)*(1.-fz)),edge=smoothstep(.5,.42,abs(P.x-uBox.x)/uBox.z)*smoothstep(.5,.42,abs(P.z-uBox.y)/uBox.z);
  vC=vec4(lit*amt*near*edge*smoothstep(0.,.25,P.y)*smoothstep(H,H*.8,P.y),fz);
  gl_Position=uVP*vec4(P+A*c.x*e.x+B*c.y*e.y,1.);
}`;
const FALL_FS = HEAD + `in vec2 vL; in vec4 vC; uniform vec2 uKind; out vec4 o;
void main(){float a;if(uKind.x>.5){float r=dot(vL,vL);a=exp(-r*2.6)-.07;}else{float y=vL.y;float st=(1.-vL.x*vL.x)*(1.-y*y)*(.35+.65*(y*.5+.5));float r=dot(vL,vL);float bd=max(0.,exp(-r*3.)-.05)*1.8;a=mix(st,bd,smoothstep(.45,1.,vC.w));}
 if(a<=0.)discard;o=vec4(vC.rgb*a,0.);}`;

const SPL_VS = HEAD + LIB + LIGHTS + CORNER + `
uniform sampler2D uGlow,uGlow2;uniform vec4 uBox;out vec2 vL; out vec4 vC;
${AIRLIT}
void main(){vec4 h=h41(float(gl_InstanceID)+401.);float T=uMisc.x*(1.8+h.w)+h.x*9.,id=floor(T),k=T-id;vec4 g=h41(float(gl_InstanceID)*3.1+id*7.7);
 vec2 p=uBox.xy+(g.xy-.5)*uBox.z;vec2 c=corner();vL=c;vec3 P=vec3(p.x,.03,p.y);vec3 lit=airLight(P)*1.1+uSky1.rgb*.12;
 float up=step(.45,g.z);float s=(up>.5?.1+.1*k:.05+.16*k)*(.7+.6*g.w);
 vC=vec4(lit*(1.-k)*uSky0.w*(1.-uFogC.w),up+k*.5);
 vec3 W=up>.5?P+vec3(c.x*s,0.,c.y*s):P+uRight.xyz*c.x*s*.8+vec3(0.,(c.y*.5+.5)*s*1.5,0.);
 gl_Position=uVP*vec4(W,1.);}`;
const SPL_FS = HEAD + `in vec2 vL; in vec4 vC; out vec4 o;
void main(){float a;if(vC.w>=1.){float r=length(vL);a=smoothstep(.22,.0,abs(r-.75))*.5;}else{float k=vC.w*2.;vec2 q=vec2(vL.x,vL.y*.5+.5);float y=k*(1.6-1.3*k);float d=min(min(length(q-vec2(-.6*k-.1,y*.9)),length(q-vec2(.6*k+.1,y*.8))),length(q-vec2(.05,y*1.2)));a=smoothstep(.17,.05,d);}
 if(a<=0.)discard;o=vec4(vC.rgb*a,0.);}`;

const MOTE_VS = HEAD + LIB + CORNER + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; // xyz size | rgb i
out vec2 vL; flat out vec4 vC;
void main(){vec2 c=corner();vL=c;vC=aB;vec3 P=aA.xyz;float d=distance(P,uCam.xyz);float s=max(aA.w,uMisc.z*d*5.);
 P+=normalize(uCam.xyz-P)*.4;gl_Position=uVP*vec4(P+(uRight.xyz*c.x+uUp.xyz*c.y)*s,1.);}`;
const MOTE_FS = HEAD + `in vec2 vL; flat in vec4 vC; out vec4 o;
void main(){float r=dot(vL,vL);if(r>1.)discard;float f=(1.-r)*(1.-r);float core=exp(-r*90.),mid=exp(-r*16.);o=vec4(vC.rgb*(f*f*.1+mid*.42)+mix(vC.rgb,vec3(1.,.96,.82),.7)*core*5.,0.)*vC.a;}`;
const MOTEMAP_VS = HEAD + LIB + CORNER + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; out vec2 vL; flat out vec4 vC; uniform float uK;
void main(){vec2 c=corner();vL=c;float r=uK>.5?aA.w*.62:1.7;vC=vec4(aB.rgb*aB.a*(uK>.5?1.:.26*exp(-max(aA.y,0.)*.35)),0.);gl_Position=vec4(muv(aA.xz+c*r)*2.-1.,0.,1.);}`;
const MOTEMAP_FS = HEAD + `in vec2 vL; flat in vec4 vC; out vec4 o; void main(){float r=dot(vL,vL);if(r>1.)discard;float f=1.-r;o=vec4(vC.rgb*f*f,0.);}`;

// lamp haze: a round glow at the bulb plus a soft cone toward the ground
const HALO_VS = HEAD + LIB + CORNER + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; out vec2 vL; flat out vec4 vC; flat out float vK;
void main(){vec2 c=corner();vL=c;vC=aB;int cone=gl_InstanceID&1;vK=float(cone);vec3 P=aA.xyz;vec3 W;
 if(cone==0){float s=aB.w;vC.a=smoothstep(1.,1.6,P.y);W=P+normalize(uCam.xyz-P)*.5+(uRight.xyz*c.x+uUp.xyz*c.y)*s;}
 else{float t=c.y*.5+.5;vec3 V=uCam.xyz-P;vec3 sd=normalize(vec3(V.z,0.,-V.x));W=vec3(P.x,mix(P.y,0.05,t),P.z)+sd*c.x*max(aA.w,.15);if(aA.w<=0.)W=vec3(0,-9,0);}
 gl_Position=uVP*vec4(W,1.);}`;
const HALO_FS = HEAD + `in vec2 vL; flat in vec4 vC; flat in float vK; out vec4 o; uniform sampler2D uNoise;
void main(){float wet=max(uSky0.w,uHalf.z*1.3)*(1.-uN.w);if(vK<.5){float r=dot(vL,vL);if(r>1.)discard;float f=1.-r;o=vec4(vC.rgb*(f*f*(exp(-r*9.)*(.05+.09*wet)+exp(-r*2.4)*.02*wet)+exp(-r*60.)*.45*vC.a),0.);}
 else{float t=clamp(vL.y*.5+.5,0.,1.);float x=vL.x/mix(.1,1.,t);if(abs(x)>1.)discard;float n=texture(uNoise,vec2(gl_FragCoord.x*.0011,gl_FragCoord.y*.0004+uWind.z*.012)).a;float a=exp(-x*x*3.4)*(1.-x*x)*pow(1.-t,1.7)*smoothstep(0.,.04,t);o=vec4(vC.rgb*a*(.03+.15*wet)*(.55+.9*n),0.);}}`;

const BEAM_VS = HEAD + CORNER + `
uniform vec4 uB0_;uniform vec4 uB1_;out vec2 vL;out vec3 vW;
void main(){vec2 c=corner();float t=c.y*.5+.5;vL=vec2(c.x,t);vec3 d=normalize(vec3(cos(uB0_.w),-.045,sin(uB0_.w)));vec3 P=uB0_.xyz+d*t*uB1_.y;vec3 s=normalize(cross(d,uCam.xyz-uB0_.xyz-d*t*20.));vW=P+s*c.x*(.35+t*uB1_.z);gl_Position=uVP*vec4(vW,1.);}`;
const BEAM_FS = HEAD + `in vec2 vL; in vec3 vW; out vec4 o; uniform vec4 uB1_; uniform sampler2D uNoise;
void main(){float x=vL.x,t=clamp(vL.y,0.,1.);float n=texture(uNoise,vW.xz*.03+uCam.w*.01).r*texture(uNoise,vW.xz*.011-uCam.w*.006).g;float a=(exp(-x*x*5.)*.75+exp(-x*x*50.)*.7*(1.-t))*(1.-x*x)*pow(1.-t,1.6)*(.4+1.8*n);
 o=vec4(vec3(1.,.9,.68)*a*uB1_.x*(.55+.8*uHalf.z),0.);}`;

// projector: a long cone of lit dust from high above the far side down to the pool
const SPOT_VS = HEAD + CORNER + `
uniform vec4 uB0_;out vec2 vL;out vec3 vW; // source xyz
void main(){vec2 c=corner();float t=c.y*.5+.5;vL=vec2(c.x,t);vec3 A=uB0_.xyz,B=vec3(uSpot.x,.1,uSpot.y),P=mix(A,B,t);vec3 s=normalize(cross(B-A,uCam.xyz-P));vW=P+s*c.x*mix(.3,uSpot.z*1.02,t);gl_Position=uVP*vec4(vW,1.);}`;
const SPOT_FS = HEAD + LIB + `in vec2 vL; in vec3 vW; out vec4 o; uniform sampler2D uNoise;
void main(){float t=clamp(vL.y,0.,1.),x=clamp(vL.x,-1.,1.);float n=texture(uNoise,vec2(x*.11+t*.05,t*.35-time*.012)).r*texture(uNoise,vec2(x*.35,t*.6+time*.02)).g;
 float ray=.65+.7*texture(uNoise,vec2(x*.23+time*.004,.4)).a;float a=pow(1.-x*x,2.1)*ray*1.15*(.35+2.2*n)*smoothstep(0.,.06,t)*smoothstep(1.,.72,t)*mix(1.5,.5,t);
 o=vec4(SPOTC*a*uSpot.w*(.075+.12*uHalf.z),0.);}`;

const P_VS = HEAD + LIB + LIGHTS + CORNER + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; // xyz size | rgb alpha | axis xyz(stretch) kind+rot
uniform sampler2D uGlow,uGlow2;out vec2 vL; flat out vec4 vC; flat out vec3 vK;
${AIRLIT}
void main(){vec2 c=corner();vL=c;float k=floor(aC.w+.001),rot=fract(aC.w)*TAU;vec3 P=aA.xyz;vec3 col=aB.rgb;float s=aA.w;vec3 X=uRight.xyz,Y=uUp.xyz;
 float st=length(aC.xyz);
 if(st>.01){vec3 d=aC.xyz/st;vec3 sd=normalize(cross(d,uCam.xyz-P));X=sd;Y=d*(1.+st);}
 else{float cs=cos(rot),sn=sin(rot);vec3 x=X*cs+Y*sn;Y=Y*cs-X*sn;X=x;if(k==1.||k==5.){X*=.35+.65*abs(cos(rot*3.));}}
 if(k==1.)col=col*(airLight(P)*.5+.35);if(k==2.||k==8.)col*=airLight(P)*1.5+.06;if(k==3.||k==6.)col*=airLight(P)*.8+uAmb.rgb*2.+uSky1.rgb*.2;
 vC=vec4(col,aB.w);vK=vec3(k,rot,0.);s=max(s,uMisc.z*distance(P,uCam.xyz)*.7);gl_Position=uVP*vec4(P+(X*c.x+Y*c.y)*s,1.);}`;
const P_FS = HEAD + `in vec2 vL; flat in vec4 vC; flat in vec3 vK; out vec4 o;
void main(){float k=vK.x,r=dot(vL,vL),a=0.,add=0.;vec3 c=vC.rgb;
 if(k==0.){a=(1.-vL.x*vL.x)*(1.-vL.y*vL.y);a*=a;add=1.;c=mix(c,vec3(1.,.95,.85),a*.6)*2.6;}              // spark
 else if(k==1.){float y=vL.y*.5+.5;float w=sin(3.14*pow(y,.75))*.62;a=smoothstep(w,w-.14,abs(vL.x))*step(.02,w);c*=.75+.5*y;}  // petal
 else if(k==2.){a=max(0.,1.-r);a*=.8;add=.6;}                                                               // splash
 else if(k==3.||k==6.){a=max(0.,1.-r);a*=a*.32;add=.15;}                                                     // dust, smoke
 else if(k==4.){vec2 q=vec2(abs(vL.x)*1.15,vL.y*1.1+.28);float d=length(q-vec2(.42,.38))-.46;float e=max(dot(q-vec2(0.,-.85),normalize(vec2(1.,-.82))),q.y-.45);a=smoothstep(.05,-.05,min(d,e));add=.35;c*=1.5;} // heart
 else if(k==5.){a=step(abs(vL.x)+abs(vL.y*.8+.1),.8);c*=.6+1.6*pow(.5+.5*sin(vK.y*7.),6.);add=.5;}          // glass
 else if(k==7.){a=exp(-r*4.);add=1.;c*=2.2;}                                                                 // ember
 else {a=max(0.,1.-r);a*=a;add=.2;}                                                                          // snow
 a*=vC.a;if(a<.004)discard;o=vec4(c*a,a*(1.-add));}`;

const KINDS = { spark: 0, petal: 1, splash: 2, dust: 3, heart: 4, glass: 5, smoke: 6, ember: 7, snow: 8 };
//        gravity, drag, life, size, speed, up, stretch, spread
const PHYS = [[7, 1.6, 0.7, 0.045, 6, 0.8, 0.055, 1], [0.9, 1.7, 2.6, 0.15, 3, 0.9, 0, 1], [11, 0.5, 0.65, 0.05, 3.4, 1.1, 0.03, 0.8], [-0.2, 2.4, 1.2, 0.42, 1.6, 0.3, 0, 1], [-0.9, 1.8, 1.7, 0.24, 1.5, 1, 0, 0.6], [10, 0.6, 1, 0.09, 4.5, 1, 0, 1], [-0.7, 1.2, 2.4, 0.5, 0.7, 0.8, 0, 0.5], [-0.5, 1.1, 2.2, 0.075, 1.5, 0.9, 0, 0.8], [6, 1.4, 0.9, 0.1, 3, 0.9, 0, 0.9]];
const POOL = 900, PF = 12;

const AIR_VS = merge(HEAD, [FALL_VS, SPL_VS], [LIB, LIGHTS, CORNER, AIRLIT]), AIR_FS = merge(HEAD, [FALL_FS, SPL_FS]);
const GLOW_VS = merge(HEAD, [MOTE_VS, MOTEMAP_VS, HALO_VS, BEAM_VS, SPOT_VS], [LIB, CORNER]), GLOW_FS = merge(HEAD, [MOTE_FS, MOTEMAP_FS, HALO_FS, BEAM_FS, SPOT_FS], [LIB]);

export class Particles {
  constructor(r) {
    this.r = r; const gl = r.gl; const a = r.prog('air', AIR_VS, AIR_FS), g = r.prog('glow', GLOW_VS, GLOW_FS); [this.pFall, this.pSpl] = [0, 1].map(i => new Pick(a, i)); [this.pMote, this.pMap, this.pHalo, this.pBeam, this.pSpot] = [0, 1, 2, 3, 4].map(i => new Pick(g, i));
     this.pP = r.prog('burst', P_VS, P_FS);
    this.mb = new Float32Array(256 * 8); this.hb = new Float32Array(24 * 8); this.mN = 0; this.hN = 0; this.pn = 0; this.pd = new Float32Array(POOL * 16); this.po = new Float32Array(POOL * PF); this.empty = gl.createVertexArray();
    const mk = (bytes, div, cols, str) => { const vb = buffer(gl, bytes, gl.DYNAMIC_DRAW), a = gl.createVertexArray(); gl.bindVertexArray(a); for (let i = 0; i < cols; i++) attr(gl, i, 4, str, i * 16, div); gl.bindVertexArray(null); return { vb, a }; };
    this.mv = mk(this.mb.byteLength, 1, 2, 32); this.hv = mk(this.hb.byteLength, 1, 2, 32); this.hv2 = gl.createVertexArray(); gl.bindVertexArray(this.hv2); gl.bindBuffer(gl.ARRAY_BUFFER, this.hv.vb); attr(gl, 0, 4, 32, 0, 2); attr(gl, 1, 4, 32, 16, 2); gl.bindVertexArray(null);
    this.pv = mk(this.po.byteLength, 1, 3, 48);
  }
  clear() { this.pn = 0; }
  burst(kind, x, y, z, o = {}) {
    const k = KINDS[kind] ?? 0, f = PHYS[k], n = Math.min(o.n || 12, 120), sp = (o.speed || f[4]), c = o.color || [1, 0.8, 0.5], sz = (o.size || 1) * f[3], dx = o.dir ? (Array.isArray(o.dir) ? o.dir[0] : Math.cos(o.dir)) : 0, dz = o.dir ? (Array.isArray(o.dir) ? o.dir[o.dir.length - 1] : Math.sin(o.dir)) : 0;
    for (let i = 0; i < n; i++) {
      const j = this.pn < POOL ? this.pn++ : (Math.random() * POOL) | 0, q = j * 16, d = this.pd, a = Math.random() * 6.283, v = sp * (0.35 + Math.random() * 0.75) * f[7], u = sp * f[5] * (0.3 + Math.random() * 0.8);
      d[q] = x + Math.cos(a) * 0.15; d[q + 1] = Math.max(0.05, y) + Math.random() * 0.1; d[q + 2] = z + Math.sin(a) * 0.15; d[q + 3] = Math.cos(a) * v * (o.dir ? 0.45 : 1) + dx * sp; d[q + 4] = u; d[q + 5] = Math.sin(a) * v * (o.dir ? 0.45 : 1) + dz * sp;
      d[q + 6] = 0; d[q + 7] = f[2] * (0.6 + Math.random() * 0.7); d[q + 8] = sz * (0.65 + Math.random() * 0.7); const m = 0.8 + Math.random() * 0.4; d[q + 9] = c[0] * m; d[q + 10] = c[1] * m; d[q + 11] = c[2] * m; d[q + 12] = k; d[q + 13] = Math.random(); d[q + 14] = (Math.random() - 0.5) * 1.6;
    }
  }
  update(S, dt) {
    const d = this.pd, o = this.po, w = S.weather || {}, wx = (w.wind ? w.wind[0] : 0) * 0.3, wz = (w.wind ? w.wind[1] : 0) * 0.3; let n = 0;
    for (let i = 0; i < this.pn; i++) {
      const q = i * 16; let age = d[q + 6] + dt; if (age > d[q + 7]) { this.pn--; if (i < this.pn) { d.copyWithin(q, this.pn * 16, this.pn * 16 + 16); i--; } continue; } d[q + 6] = age;
      const k = d[q + 12], f = PHYS[k], dr = Math.exp(-f[1] * dt); d[q + 3] = (d[q + 3] - wx) * dr + wx; d[q + 5] = (d[q + 5] - wz) * dr + wz; d[q + 4] = d[q + 4] * dr - f[0] * dt; d[q] += d[q + 3] * dt; d[q + 1] += d[q + 4] * dt; d[q + 2] += d[q + 5] * dt;
      if (d[q + 1] < 0.03 && f[0] > 0) { d[q + 1] = 0.03; d[q + 4] *= -0.3; d[q + 3] *= 0.6; d[q + 5] *= 0.6; }
      d[q + 13] += d[q + 14] * dt * (d[q + 1] > 0.06 ? 1 : 0.1); const t = age / d[q + 7], e = n * PF; let al = Math.min(1, (1 - t) * (k === 3 || k === 6 ? 1.4 : 2.4)); if (k === 3 || k === 6) al *= Math.min(1, age * 7); const g = k === 3 || k === 6 ? 0.6 + t * 1.6 : k === 4 ? Math.min(1, age * 6) * (1 + 0.12 * Math.sin(age * 9)) : 1;
      const sw = k === 1 || k === 7 ? Math.sin(age * 4 + d[q + 13] * 9) * 0.12 : 0; o[e] = d[q] + sw; o[e + 1] = d[q + 1]; o[e + 2] = d[q + 2]; o[e + 3] = d[q + 8] * g; o[e + 4] = d[q + 9]; o[e + 5] = d[q + 10]; o[e + 6] = d[q + 11]; o[e + 7] = al;
      const st = f[6]; o[e + 8] = d[q + 3] * st * 4; o[e + 9] = d[q + 4] * st * 4; o[e + 10] = d[q + 5] * st * 4; const rt = k === 4 ? 0 : ((d[q + 13] % 1) + 1) % 1; o[e + 11] = k + rt * 0.998; n++;
    }
    this.pc = n; const gl = this.r.gl; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.pv.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, o, 0, n * PF); }
    // fireflies; hue 0..1 walks amber, honey, leaf green, back through the lot's own flower colours
    const m = S.motes, b = this.mb; let mn = 0; if (m && m.n) { const fl = this.r.pal.fl; mn = Math.min(m.n, 256); for (let i = 0; i < mn; i++) { const q = i * 8, g = m.glow ? m.glow[i] : 1, h = m.hue ? (m.hue.length ? m.hue[i] : m.hue) : 0; b[q] = m.x[i]; b[q + 1] = m.y[i]; b[q + 2] = m.z[i]; b[q + 3] = 0.62; const c = h < 0.34 ? 0 : h < 0.67 ? 1 : 2; const f = fl[Math.min(3, Math.floor(h * 4))]; b[q + 4] = c === 2 ? 0.45 + 0.55 * f[0] : c ? 0.72 : 1; b[q + 5] = c === 2 ? 0.35 + 0.55 * f[1] : c ? 1 : 0.68; b[q + 6] = c === 2 ? 0.2 + 0.5 * f[2] : c ? 0.22 : 0.16; b[q + 7] = Math.max(0, g); } gl.bindBuffer(gl.ARRAY_BUFFER, this.mv.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, mn * 8); } this.mN = mn;
    // lamps
    const h = this.hb; let hn = 0; const L = S.lights || [], ln = Math.min(S.nLights ?? L.length, L.length, 24); for (let i = 0; i < ln; i++) { const l = L[i], p = Math.max(l.r, l.g, l.b); if (p <= 0.01) continue; const q = hn++ * 8; h[q] = l.x; h[q + 1] = l.y; h[q + 2] = l.z; h[q + 3] = l.y > 2 ? Math.min(4.2, l.radius * 0.4) : 0; h[q + 4] = l.r * LIGHT; h[q + 5] = l.g * LIGHT; h[q + 6] = l.b * LIGHT; h[q + 7] = Math.min(2.8, 0.5 + l.radius * 0.23) * (l.y > 1.4 ? 1 : 0.45); }
    this.hN = hn; if (hn) { gl.bindBuffer(gl.ARRAY_BUFFER, this.hv.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, h, 0, hn * 8); }
  }
  drawMap() { if (!this.pMap.ok) return; // light spots on the frame light map: fireflies, then lamp pools
    const r = this.r, gl = r.gl, u = this.pMap.use(); if (this.mN) { gl.uniform1f(u.uK, 0); gl.bindVertexArray(this.mv.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.mN); }
    if (this.hN || r.FS.spot?.on > 0) { this.mapLights(u); } r.stats.drawCalls += 2;
  }
  mapLights(u) { // reuse the lamp buffer with a radius taken from the light itself
    const r = this.r, gl = r.gl, S = r.FS, b = this.mapB || (this.mapB = new Float32Array(25 * 8)); const L = S.lights || [], ln = Math.min(S.nLights ?? L.length, L.length, 24); let n = 0; for (let i = 0; i < ln; i++) { const l = L[i]; if (Math.max(l.r, l.g, l.b) <= 0.01) continue; const q = n++ * 8, f = 0.3 * LIGHT / (1 + l.y * l.y * 0.09); b[q] = l.x; b[q + 1] = l.y; b[q + 2] = l.z; b[q + 3] = l.radius * REACH; b[q + 4] = l.r * f; b[q + 5] = l.g * f; b[q + 6] = l.b * f; b[q + 7] = 1; }
    const s = S.spot; if (s && s.on > 0) { const q = n++ * 8; b[q] = s.x; b[q + 1] = 0; b[q + 2] = s.z; b[q + 3] = s.r * 1.9; b[q + 4] = 0.34 * s.on; b[q + 5] = 0.29 * s.on; b[q + 6] = 0.21 * s.on; b[q + 7] = 1; }
    if (!this.lv) { const vb = buffer(gl, b.byteLength, gl.DYNAMIC_DRAW), a = gl.createVertexArray(); gl.bindVertexArray(a); attr(gl, 0, 4, 32, 0, 1); attr(gl, 1, 4, 32, 16, 1); this.lv = { vb, a }; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lv.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, n * 8); gl.uniform1f(u.uK, 1); gl.bindVertexArray(this.lv.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
  drawGlows(refl) { // additive: halos, fireflies, beam
    const r = this.r, gl = r.gl, S = r.FS; gl.blendFunc(gl.ONE, gl.ONE);
    if (this.hN && !refl && this.pHalo.ok) { this.pHalo.use(); gl.bindVertexArray(this.hv2); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.hN * 2); r.stats.drawCalls++; }
    if (S.spot && S.spot.on > 0 && !refl && this.pSpot.ok) { const s = S.spot, u = this.pSpot.use(); gl.uniform4f(u.uB0_, s.sx ?? s.x * 0.5, s.sy ?? 27, s.sz ?? s.z - 21, 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); r.stats.drawCalls++; }
    if (S.beam && S.beam.on > 0 && this.pBeam.ok) { const b = S.beam, u = this.pBeam.use(); gl.uniform4f(u.uB0_, b.x, b.y, b.z, b.angle || 0); gl.uniform4f(u.uB1_, b.on * 1.5, b.length || 95, b.width || 7, 0); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); r.stats.drawCalls++; }
    if (this.mN && this.pMote.ok) { this.pMote.use(); gl.bindVertexArray(this.mv.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.mN); r.stats.drawCalls++; }
  }
  drawBursts() { if (!this.pc || !this.pP.ok) return; const r = this.r, gl = r.gl; gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.pP.use(); gl.bindVertexArray(this.pv.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.pc); r.stats.drawCalls++; }
  drawFall(rain, snow, box, max) {
    const r = this.r, gl = r.gl; gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.empty);
    const go = (k, n) => { const u = this.pFall.use(); gl.uniform4f(u.uBox, box[0], box[1], box[2], box[3]); gl.uniform2f(u.uKind, k, n); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); r.stats.drawCalls++; };
    if (!this.pFall.ok) return; if (rain > 0.01) { if (this.pSpl.ok) { const u = this.pSpl.use(); gl.uniform4f(u.uBox, box[0], box[1], box[2] * 0.8, box[3]); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(max * 0.3 * rain)); } go(0, Math.floor(max * (0.25 + 0.75 * rain))); }
    if (snow > 0.01) go(1, Math.floor(max * 0.8 * (0.2 + 0.8 * snow)));
  }
}
export { MAXL };
