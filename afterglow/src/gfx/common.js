// Shared GLSL: the per-frame uniform block, noise, lighting helpers, plus the fixed texture unit map.
export const MAXL = 10, MAXS = 5, MAXG = 12;
export const UNITS = { uTex: 0, uGround: 1, uDetail: 2, uCanvas: 3, uGlow: 4, uGlow2: 5, uRefl: 6, uSmear: 7, uSdf: 8, uSkyline: 9, uNoise: 10, uB0: 11, uB1: 12, uPaint: 13, uB2: 14 };

// Offsets (in floats) into the std140 block below. Everything is vec4/mat4 so packing is trivial.
export const O = { vp: 0, cam: 16, right: 20, up: 24, fwd: 28, lot: 32, half: 36, sky0: 40, sky1: 44, fog: 48, amb: 52, asph: 56, tr: 60, fl: 76, wind: 92, car: 96, head: 100, head2: 104, view: 108, lp: 112, lc: 112 + MAXL * 4, sh: 112 + MAXL * 8, sc: 112 + MAXL * 8 + MAXS * 4, n: 112 + MAXL * 8 + MAXS * 8, misc: 116 + MAXL * 8 + MAXS * 8, mist: 120 + MAXL * 8 + MAXS * 8, mg: 124 + MAXL * 8 + MAXS * 8, spot: 124 + MAXL * 8 + MAXS * 8 + MAXG * 4 };
export const FRAME_FLOATS = 128 + MAXL * 8 + MAXS * 8 + MAXG * 4;

export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(std140) uniform Frame {
  mat4 uVP;
  vec4 uCam;    // xyz, time
  vec4 uRight;  // xyz, garden gain
  vec4 uUp;     // xyz, aspect
  vec4 uFwd;    // xyz, tan(fov/2)
  vec4 uLot;    // min xz, 1/size xz of the light canvas rect
  vec4 uHalf;   // lot half extents, fog amount, fog start distance
  vec4 uSky0;   // rgb, rain
  vec4 uSky1;   // rgb, snow
  vec4 uFogC;   // rgb, freeze
  vec4 uAmb;    // rgb, lightning
  vec4 uAsph;   // rgb, puddle amount
  vec4 uTr[4];  // trail gradient
  vec4 uFl[4];  // flower colours
  vec4 uWind;   // xz, integrated fall phase, +1 main / -1 reflection
  vec4 uCar;    // x z vx vz
  vec4 uHead;   // x z cos sin
  vec4 uHead2;  // headlight on, focus, outside kind, screen light
  vec4 uView;   // px size, 1/px size
  vec4 uLP[${MAXL}]; vec4 uLC[${MAXL}];
  vec4 uSh[${MAXS}]; vec4 uSC[${MAXS}];
  vec4 uN;      // lights, shocks, freeze rise phase, photo
  vec4 uMisc;   // ripple clock, snow ground, small-screen pixel world size, calm
  vec4 uMist;   // low fog amount, glow count, brightness lift
  vec4 uMG[${MAXG}]; // hidden things: x z r strength
  vec4 uSpot;   // projector pool: x z r on
};
#define TAU 6.2831853
#define time uCam.w
`;

export const LIB = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec4 h41(float p){vec4 q=fract(vec4(p)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
vec2 muv(vec2 p){return (p-uLot.xy)*uLot.zw;}
vec3 trailCol(float h){h=clamp(h,0.,1.)*3.;return h<1.?mix(uTr[0].rgb,uTr[1].rgb,h):h<2.?mix(uTr[1].rgb,uTr[2].rgb,h-1.):mix(uTr[2].rgb,uTr[3].rgb,h-2.);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
vec3 fogCol(){return uFogC.rgb*(.8+uAmb.w*4.)+uSky1.rgb*.22;}
// the projector's pool: an even disc with a burning edge
float spotAt(vec2 p){float d=distance(p,uSpot.xy)/max(uSpot.z,.1);return uSpot.w*smoothstep(1.05,.93,d)*(.72+.38*d*d*d)*(.95+.05*sin(time*31.)*sin(time*17.));}
const vec3 SPOTC=vec3(1.,.88,.66);
float fogAmt(vec3 p){
  vec3 d=p-uCam.xyz;float l=length(d);
  float x=max(0.,l-uHalf.w)*(.0045+.022*uHalf.z);
  float hy=exp(-max(0.,p.y)*.055);
  return (1.-exp(-x*mix(.65,1.,hy)))*(1.-uN.w);
}
`;

// Low fog lying on the lot. Whatever has been painted (light canvas mask), lit, or driven through is clear. Premultiplied result.
export const MIST = `
vec4 mistOf(vec3 P,sampler2D cv,sampler2D gs,sampler2D nz){
  if(uMist.x<=.001||uN.w>.5||P.y>3.2)return vec4(0);
  const float H=3.;vec3 V=uCam.xyz-P;float vy=max(V.y,.5),lv=length(V);
  vec2 m=P.xz+V.xz*clamp((H*.45-P.y)/vy,0.,.25);
  float n=textureLod(nz,m*.0125+time*vec2(.006,.0035),0.).r*.62+textureLod(nz,m*.041-time*vec2(.01,.0045),0.).g*.38,bil=smoothstep(.3,.66,n);
  float n2=textureLod(nz,m*.0125+vec2(.022,.03)+time*vec2(.006,.0035),0.).r,rel=clamp((n-n2)*2.6,-.6,.8);   // rolls of fog catch the town on one side
  float clr=textureLod(cv,muv(m),5.5).a;vec3 g=textureLod(gs,muv(m),0.).rgb;float lg=lum(g);
  float keep=(1.-smoothstep(.05,.42,clr))*(1.-.7*smoothstep(.12,1.1,lg))*mix(.3,1.,smoothstep(1.8,6.5,distance(P.xz,uCar.xy)));
  float a=1.-exp(-uMist.x*keep*(.3+1.9*bil)*max(H-P.y,0.)/H*1.75*sqrt(lv/vy));
  vec3 c=(uFogC.rgb*1.1+uSky1.rgb*.95+uAmb.rgb*.24)*(.5+.6*bil)*(1.+rel)+g*.4;
  int k=int(uMist.y);for(int i=0;i<${MAXG};i++){if(i>=k)break;vec2 d=m-uMG[i].xy;float q=dot(d,d)/max(uMG[i].z*uMG[i].z,.1);c+=vec3(1.,.6,.24)*uMG[i].w*exp(-q*1.7)*(.24+.07*sin(time*1.7+float(i)*2.1));}
  return vec4(c*a,a);
}
`;
export const LIGHTS = `
// Point light falloff with a soft core; returns attenuation and writes direction.
float latt(int i,vec3 P,out vec3 L){vec3 d=uLP[i].xyz-P;float q=dot(d,d),r=uLP[i].w;float k=clamp(1.-q*q/(r*r*r*r),0.,1.);L=d*inversesqrt(q+1e-4);return k*k/(1.+q*.11);}
float headlight(vec3 P){
  vec2 d=P.xz-uHead.xy;float f=dot(d,uHead.zw),s=dot(d,vec2(-uHead.w,uHead.z));
  float w=.55+f*.34;float a=exp(-pow(abs(s)-w*.38,2.)/(w*w*.16))+.5*exp(-s*s/(w*w*.5));
  return uHead2.x*a*smoothstep(.6,2.6,f)*exp(-f*.17)*exp(-max(P.y-1.2,0.)*1.4);
}
`;

export const FSQ = `#version 300 es
precision highp float;
out vec2 vUv;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

export const FS0 = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o;
`;
