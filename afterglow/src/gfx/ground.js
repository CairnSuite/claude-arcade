// Ground: baked macro map (asphalt, patches, cracks, worn paint, puddle field), tileable aggregate detail, and the wet/snow surface shader.
import { HEAD, LIB, LIGHTS, MIST, FS0, FSQ, MAXL, MAXS } from './common.js';
import { tex, levelsFor } from './gl.js';

// 256px tileable RGBA value noise (4 octave mixes)
export const NOISE_FS = FS0 + `
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p,float n,float s){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 #define H(a) h(mod(i+a,n)+s)
 return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1)),f.x),f.y);}
float fb(vec2 u,float n,float s){float a=.5,r=0.,w=0.;for(int i=0;i<5;i++){r+=a*vn(u*n,n,s+float(i)*17.);w+=a;a*=.52;n*=2.;}return r/w;}
void main(){o=vec4(fb(vUv,4.,1.),fb(vUv,6.,41.),fb(vUv,8.,83.),fb(vUv,16.,129.));}`;

// aggregate: height, normal, tone. Tileable, 512px.
export const DETAIL_FS = FS0 + `
uniform float uSnow;
vec3 h3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec2 stones(vec2 u,float n,float s){vec2 p=u*n,i=floor(p),f=fract(p);float d1=9.,d2=9.,id=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec3 r=h3(mod(i+g,n)+s);vec2 q=g+r.xy*.9-f;float d=length(q)*(1.+.5*r.z);if(d<d1){d2=d1;d1=d;id=r.z;}else d2=min(d2,d);}
 return vec2(smoothstep(0.,.45,d2-d1),id);}
vec2 dome(vec2 u,float n,float s){vec2 p=u*n,i=floor(p),f=fract(p);float d1=9.,id=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);vec3 r=h3(mod(i+g,n)+s);vec2 q=g+r.xy-f;float d=length(q)*(.85+.6*r.z);if(d<d1){d1=d;id=fract(r.z*7.7);}}
 return vec2(sqrt(max(0.,1.-d1*d1*1.7)),id);}
float vn(vec2 u,float n){vec2 p=u*n,i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define H(a) h3(mod(i+a,n)+7.).x
 return mix(mix(H(vec2(0)),H(vec2(1,0)),f.x),mix(H(vec2(0,1)),H(vec2(1)),f.x),f.y);}
float H0(vec2 u){
 if(uSnow>.5)return vn(u,12.)*.5+vn(u,31.)*.3+vn(u,90.)*.2;
 vec2 a=dome(u,52.,0.),b=dome(u,104.,31.);
 return max(a.x*(.35+.65*a.y),b.x*(.25+.5*b.y))*.8+vn(u,11.)*.2;}
void main(){float e=1./512.;float h=H0(vUv),hx=H0(fract(vUv+vec2(e,0))),hy=H0(fract(vUv+vec2(0,e)));
 vec2 n=vec2(h-hx,h-hy)*(uSnow>.5?5.:1.5);
 vec2 a=dome(vUv,52.,0.),b2=dome(vUv,104.,31.);
 float tone=uSnow>.5?h3(floor(vUv*256.)).x:a.y*.75+.25*b2.y;
 o=vec4(clamp(n*.5+.5,0.,1.),tone,h);}`;

export const BAKE_FS = FS0 + `
uniform sampler2D uTex,uNoise;uniform vec4 uRect;uniform vec4 uHalfB;uniform vec3 uTone;uniform vec4 uPud[40];uniform float uSeed;
float N(vec2 p){return texture(uNoise,p).r;}
float crack(vec2 p,float s){vec2 w=(texture(uNoise,p*.05+s).gb-.5)*3.;float n=texture(uNoise,(p+w)*.013+s).r;float m=smoothstep(.52,.62,texture(uNoise,p*.011+s*2.).g);
 return (1.-smoothstep(.0,.006,abs(n-.5)))*m;}
void main(){
 vec2 p=uRect.xy+vUv*uRect.zw;
 float big=texture(uNoise,p*.012+uSeed).r,mid=texture(uNoise,p*.05+uSeed).g,fine=texture(uNoise,p*.21).b;
 vec4 paint=texture(uTex,vUv);
 float edge=max(abs(p.x)-uHalfB.x,abs(p.y)-uHalfB.y);
 vec3 c;float wet;
 // puddles: authored discs pulled out of shape by noise, plus low spots
 float pf=-1.;vec2 wp=p+(texture(uNoise,p*.035+.3).rg-.5)*6.+(texture(uNoise,p*.12).gb-.5)*1.6;
 float sm=0.;for(int i=0;i<40;i++){vec3 q=uPud[i].xyz;if(q.z<=0.)break;vec2 d=(wp-q.xy)*vec2(1.,1.25);sm+=exp(-dot(d,d)/(q.z*q.z)*1.1);}
 pf=smoothstep(.12,.62,sm);
 float low=smoothstep(.62-.22*uHalfB.w,.86-.2*uHalfB.w,big*.62+mid*.38);
 wet=max(pf,low*.92);
 if(uHalfB.z>.5){ // snow
   c=vec3(.52,.57,.67)*(.97+.08*mid)*(.94+.12*fine);
   c=mix(c,vec3(.3,.32,.36),paint.a*.22*smoothstep(.4,.6,mid));
   wet=big*.6+mid*.3+fine*.1;
 }else{
   float tone=.72+.55*(big-.5)*1.4+.5*(mid-.5)+.35*(fine-.5);
   c=uTone*tone;
   // tarred repair patches
   vec2 g=p/vec2(9.,7.);vec2 gi=floor(g),gf=fract(g);float r=fract(sin(dot(gi+uSeed,vec2(12.98,78.2)))*43758.5);
   if(r>.86){vec2 a=abs(gf-.5)-vec2(.2+.2*fract(r*77.),.18+.2*fract(r*31.));float s=max(a.x*9.,a.y*7.)+(fine-.5)*.3;
     c=mix(c,uTone*.52*(.8+.4*fine),smoothstep(.06,-.06,s)*.75);c*=1.-.45*exp(-pow(s/.09,2.));}
   float ck=crack(p,uSeed)+.7*crack(p.yx*1.3,uSeed+3.);c*=1.-.62*min(ck,1.);
   // oil and tyre polish
   c*=1.-.35*smoothstep(.6,.78,texture(uNoise,p*.09+.6).r);
   float wear=smoothstep(.3,.56,fine*.45+mid*.35+texture(uNoise,p*.5).a*.32);
   c=mix(c,paint.rgb,paint.a*mix(wear,1.,.18)*.9);
   wet=clamp(wet,0.,1.);
 }
 if(edge>0.){float e=smoothstep(0.,.5,edge);c=mix(c,uTone*(.45+.5*fine),e);wet*=1.-.5*smoothstep(0.,6.,edge);
   float curb=smoothstep(.0,.08,edge)*(1.-smoothstep(.42,.5,edge));c=mix(c,vec3(.085,.085,.08)*(.7+.6*fine)*(uHalfB.z>.5?4.:1.),curb);}
 o=vec4(sqrt(clamp(c,0.,1.)),clamp(wet*.5+.25*mid,0.,1.));
}`;

export const GROUND_VS = HEAD + `
layout(location=0) in vec2 aP; out vec3 vP;
void main(){vP=vec3(aP.x,0.,aP.y);gl_Position=uVP*vec4(vP,1.);}`;

export const groundFS = snow => HEAD + LIB + LIGHTS + MIST + (snow ? '#define SNOW\n' : '') + `
in vec3 vP; out vec4 o;
uniform sampler2D uGround,uDetail,uCanvas,uGlow,uGlow2,uRefl,uSmear,uNoise,uPaint;
// light hanging toward the viewer: march away from the camera through the frame light map, broken into long fibres
vec3 hang(vec2 p,vec2 nn,float w){
  vec2 dir=normalize(uFwd.xz+uUp.xz*.6+1e-5),side=vec2(-dir.y,dir.x);float len=mix(3.9,7.4,w)*mix(1.,.45,uN.w),W=0.,x=dot(p,side),y=dot(p,dir);vec3 s=vec3(0);
  float j=h21(gl_FragCoord.xy)-.5;
  for(int i=0;i<7;i++){float f=(float(i)+.7+j*.7)/7.,k=exp(-2.3*f);vec2 m=muv(p+nn*.8+dir*f*f*len+side*j*(1.-w)*.25);s+=(i<3?texture(uPaint,m).rgb:texture(uGlow,m).rgb*1.35)*k;W+=k;}
  float fib=texture(uNoise,vec2(x*.17,y*.0065)).a*.55+texture(uNoise,vec2(x*.43+.3,y*.015)).b*.45;
  return s/W*(.16+2.9*pow(smoothstep(.22,.78,fib),1.8));
}
#ifndef SNOW
vec3 rings(vec2 p,float sc,float amt){
  vec2 q=p*sc,c=floor(q),f=fract(q)-.5;float a=h21(c+sc),T=uMisc.x*(.75+a*.5)+a*17.;float id=floor(T),k=T-id;
  vec3 h=h32(c+id*7.31+sc);if(h.z>amt)return vec3(0);
  vec2 d=f-(h.xy-.5)*.44;float r=length(d),R=.03+k*.27,x=(r-R)*(38.-14.*k),e=(1.-k)*(1.-k)*exp(-x*x*(x>0.?.6:.07))*smoothstep(0.,.05,r);
  float s=sin(x*1.9+.6);return vec3(d/max(r,1e-3)*s*e,max(s,0.)*e);
}
#endif
// lines keep burning, washes fall back into the dark
vec3 paintCurve(vec3 c){float m=max(c.r,max(c.g,c.b));return c*mix(.28,1.3,smoothstep(.08,.62,m));}
void main(){
  vec2 p=vP.xz;vec3 VV=uCam.xyz-vP;float dist=length(VV);vec3 V=VV/dist;
  vec2 uv=muv(p),scr=gl_FragCoord.xy*uView.zw;
  vec2 od=abs(p)-uHalf.xy;float edge=max(od.x,od.y);
  vec4 G=texture(uGround,uv);vec3 alb=G.rgb*G.rgb;
  vec4 D=texture(uDetail,p*.23),D2=texture(uDetail,vec2(p.y*.8-p.x*.6,p.x*.8+p.y*.6)*.13+.37);
  float wash=texture(uNoise,p*.021).r;
  float inl=1.-smoothstep(1.,5.8,edge);vec3 g2=texture(uGlow2,uv).rgb*inl;
  vec3 col;float garden=uRight.w;
#ifdef SNOW
  // ---------------- snow ----------------
  float tx=.13;
  float k0=texture(uCanvas,uv).a,rimk=0.,kx=texture(uCanvas,muv(p+vec2(tx,0))).a,kz=texture(uCanvas,muv(p+vec2(0,tx))).a;
  vec2 cg=vec2(k0-kx,k0-kz);                              // carved groove slope
  vec2 drift=(texture(uNoise,p*.03+vec2(.02,0)).rg-texture(uNoise,p*.03).rg);
  vec2 dune=vec2(texture(uNoise,p*.055+vec2(.012,0)).g-texture(uNoise,p*.055).g,texture(uNoise,p*.055+vec2(0,.012)).g-texture(uNoise,p*.055).g);
  vec3 N=normalize(vec3((D.xy-.5)*.8+(D2.xy-.5)*.9-cg*3.6-drift*.7-dune*1.1,1.).xzy);
  alb=mix(alb,vec3(.26,.3,.38),k0*.8);
  vec3 g=texture(uGlow,muv(p+N.xz*2.)).rgb*inl;
  vec3 irr=uAmb.rgb*1.3*max(.12,1.+1.7*N.x-1.4*N.z)+g*.8+g2*.22;
  vec3 spec=vec3(0);int nl=int(uN.x);
  for(int i=0;i<${MAXL};i++){if(i>=nl)break;vec3 L;float a=latt(i,vP,L);float nd=max(0.,dot(normalize(vec3(N.x*1.7,N.y,N.z*1.7)),L));irr+=mix(vec3(lum(uLC[i].rgb)),uLC[i].rgb,.8)*a*nd*nd*.36;}
  float hl=headlight(vP);irr+=vec3(1.,.82,.58)*hl*max(.05,.6+2.4*dot(N.xz,-uHead.zw));irr+=SPOTC*spotAt(p)*1.5;
  // blue hour lift in the hollows, sparkle on crests
  rimk=smoothstep(.05,.3,k0)*smoothstep(.75,.35,k0);
  col=alb*irr*(1.+.7*rimk);col*=1.-.42*k0*(1.-smoothstep(0.,.5,lum(g)));
  vec3 L0=paintCurve(texture(uCanvas,uv).rgb);
  vec3 em=L0*garden*2.2/(1.+1.1*lum(g2));
  col+=em*(.55+.4*D.a)*(.75+.5*D.b);
  float gl=step(.965,h21(floor(p*24.)))*pow(max(0.,sin(time*1.7+h21(floor(p*24.))*900.+dot(V.xz,vec2(60.,40.)))),12.);
  col+=gl*(irr+.02)*3.5*smoothstep(70.,20.,dist);
  col=mix(col,uFogC.rgb*.7,smoothstep(0.,26.,edge)*.4);
#else
  // ---------------- wet asphalt ----------------
  float outside=smoothstep(.0,.6,edge);
  float ph=G.a+(D.a-.5)*.1;
  float w=smoothstep(.46,.53,ph)*(1.-.0*outside),damp=smoothstep(.22,.5,ph);
  float sea=0.;
  if(uHead2.z>1.5&&uHead2.z<2.5){sea=smoothstep(.45,.8,edge);w=max(w,sea);}
  vec2 nx=((D.xy-.5)*1.1+(D2.xy-.5)*.8);
  vec3 rn=vec3(0);float ra=uSky0.w*(1.-uFogC.w)*smoothstep(110.,40.,dist);
  if(ra>.01){rn=rings(p,.85,ra*.8)+rings(p+3.7,1.45,ra*.75)*.8+rings(p.yx+9.1,2.3,ra*.7)*.55;}
  vec2 wave=vec2(0);
  if(sea>0.){wave=(texture(uNoise,p*.045+time*vec2(.012,.02)).rg-.5)*.5+(texture(uNoise,p*.16-time*vec2(.02,.012)).gb-.5)*.4;}
  vec2 breeze=(texture(uNoise,p*.11+time*.03).rg-.5)*.035;
  vec2 nw=rn.xy*.55+breeze+wave*sea;                        // water film normal
  vec2 nn=mix(nx*mix(1.,.55,damp),nw,w);
  // expanding shock rings press the water
  vec3 ring=vec3(0);int ns=int(uN.y);
  for(int i=0;i<${MAXS};i++){if(i>=ns)break;vec2 d=p-uSh[i].xy;float r=length(d),x=(r-uSh[i].z)/uSh[i].w;float e=x>0.?exp(-x*x*14.):exp(x*1.3)*.2+exp(-x*x*7.)*1.5;ring+=uSC[i].rgb*uSC[i].w*e;nn+=d/max(r,.1)*x*e*.35*uSC[i].w;}
  vec3 N=normalize(vec3(nn.x,1.,nn.y));
  float rough=mix(.6,.36,damp);
  vec3 g=texture(uGlow,muv(p+nn*1.9)).rgb*inl;
  vec3 wetAlb=alb*mix(.9,.55,damp)*mix(1.,.4,w)*(.62+.4*D.b+.4*D.a);
  vec3 irr=uAmb.rgb*(1.35+.5*wash)+(g*.62+g2*.12)/(1.+.8*lum(g2));
  vec3 moon=(uAmb.rgb*.9+uSky1.rgb*.5)*(1.-uN.w*.4);irr+=moon*max(0.,.8+1.6*dot(nn,vec2(-.5,-.62)))*(1.7+.7*smoothstep(.3,.7,wash));   // moon and town, raking across the aggregate
  vec3 spec=vec3(0);int nl=int(uN.x);
  float a2=rough*rough;a2=max(a2*a2,.0009);
  for(int i=0;i<${MAXL};i++){if(i>=nl)break;vec3 L;float a=latt(i,vP,L);if(a<.002)continue;
    float nd=max(0.,dot(N,L));irr+=uLC[i].rgb*a*nd*nd*.5;
    vec3 H=normalize(L+V);float nh=max(0.,dot(N,H)),dd=nh*nh*(a2-1.)+1.;
    spec+=uLC[i].rgb*a*nd*min(a2/(dd*dd)*.085,6.)*(1.-w)*(1.-w)*(.14+4.*pow(D.a*D.b,2.5));}
  float hl=headlight(vP);
  irr+=vec3(1.,.7,.36)*hl*max(.05,1.+3.*dot(nn,-uHead.zw))*6.5;
  float spt=spotAt(p);irr+=SPOTC*spt*7.5*(.8+.5*D.b);spec+=SPOTC*spt*.035*(.4+2.*D.a*D.b);
  spec+=vec3(1.,.82,.6)*hl*pow(max(0.,dot(nn,-uHead.zw)*1.6),2.)*.7;
  col=wetAlb*irr;
  // planar reflection: sharp in standing water, smeared by the rough damp film
  float nv=max(.02,V.y);float fr=pow(1.-nv,3.);
  vec2 off=vec2(dot(nn,uRight.xz),dot(nn,normalize(uUp.xz+uFwd.xz*.001)))*vec2(1.,-1.);
  float ds=clamp(26./dist,.15,1.6);
  vec3 sharp=texture(uRefl,scr+off*vec2(.05/uUp.w,.07)*ds).rgb;
  vec3 smear=texture(uSmear,scr+off*vec2(.045/uUp.w,.03)*ds).rgb;
  float F=mix(mix(.05,.2,damp)*(.45+.9*D.a),.5,w);F=mix(F,mix(.3,.72,max(damp,w)),fr);
  vec3 rf=mix(smear*(3.4-1.8*uN.w),sharp*1.25+smear*(.9+.8*sea)+(uSky1.rgb*.7+uFogC.rgb*.5+uAmb.rgb*.24*(1.-uN.w))*(.75+.9*wash)*mix(1.45*uMist.z,1.,uN.w),w);
  col=col*(1.-F*w*.6)+rf*F+spec*mix(.5,1.,damp)*smoothstep(1.,.0,w);
  float shore=4.*w*(1.-w)+.5*smoothstep(.3,.46,ph)*(1.-w);col+=(uSky1.rgb*.9+uAmb.rgb*.55)*shore*.2*uMist.z*(1.-outside)*(1.-uN.w);   // the waterline holds a little sky
  col+=rn.z*w*(g*.5+g2*.8+uSky1.rgb*.5+rf*.3)*.55;            // ring crests catch the light
  col+=(uSky1.rgb*.8+uAmb.rgb*.5)*(.22+.4*damp)*(1.-w)*(.45+1.4*D.a*D.b)*(.15+.8*smoothstep(.3,.7,wash));           // night sky sheen on the damp film
  float flo=texture(uCanvas,uv).a;col*=1.-.4*flo;                 // the soil under a settled bloom stays dark, so colour has black to stand on
  // light lying on the ground: broken up by the aggregate, clean on water
  vec2 cu=muv(p+nn*mix(.05,.55,w));
  vec3 L0=paintCurve(texture(uCanvas,cu).rgb)*garden*2.7;
  float gr=mix(.42+.62*D.a+.42*(D.b-.5),.82,w*.75);
  float dense=1./(1.+1.5*lum(g2)+.6*lum(g));                    // a full lot keeps dark soil between its flowers
  col+=L0*gr*dense;
  if(inl>.01)col+=inl*hang(p,nn,w)*mix(.2,.34,max(w,damp*.6))*mix(.7+.7*D.a,1.,w)*(1.-.45*flo)/(1.+1.5*lum(g2));
  col+=ring*(.05+1.9*D.a*D.a)*mix(1.,.6,w);
  // beyond the kerb
  if(uHead2.z>2.5&&uHead2.z<3.5&&edge>.5){ // rooftop: the street far below, out of focus
    vec2 q=p-V.xz/max(V.y,.12)*9.;vec2 c=floor(q*.32),f=fract(q*.32)-.5;vec3 h=h32(c);float on=step(.72,h.x);float r=length(f-(h.yz-.5)*.5);
    vec3 lc=h.y>.75?vec3(.5,.7,1.):h.y>.18?vec3(1.,.55,.18):vec3(1.,.12,.05);
    float road=step(.86,fract(q.x*.043))+step(.86,fract(q.y*.057));
    vec3 far=uSky0.rgb*.5+lc*on*smoothstep(.2,.15,r)*(.1+.3*road)*(.7+.3*smoothstep(.1,.17,r));
    col=mix(col,far,smoothstep(.5,.62,edge));
  }else if(sea<.5){float fall=smoothstep(1.,34.,edge);col*=1.-fall*.72;}
#endif
  // low mist picks up whatever glows beneath it
  vec2 mp=p+V.xz/max(V.y,.2)*1.4;float mn=texture(uNoise,mp*.017+time*vec2(.006,.003)).r*texture(uNoise,mp*.05-time*vec2(.008,.002)).g;
  vec3 mg=texture(uGlow2,muv(mp)).rgb*inl;
  col+=(mg*.9+uFogC.rgb*.5)*smoothstep(.16,.5,mn)*uHalf.z*(uMisc.y>.5?.08:.26)*(1.-uN.w);
  vec4 mi=mistOf(vP,uCanvas,uGlow2,uNoise);col=col*(1.-mi.a)+mi.rgb;
  float f=fogAmt(vP);col=mix(col,fogCol()+mg*.12,max(f,smoothstep(70.,300.,dist)*(1.-uN.w)));
  o=vec4(col,1.);
}`;

export const SHADOW_VS = HEAD + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; // cx cz hx hz | cos sin strength soft
out vec2 vL; flat out vec4 vB;
void main(){vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vec2 e=aA.zw+aB.w;vL=c*e;vB=vec4(aA.zw,aB.zw);
 vec2 l=c*e;vec2 w=aA.xy+vec2(l.x*aB.x-l.y*aB.y,l.x*aB.y+l.y*aB.x);gl_Position=uVP*vec4(w.x,.012,w.y,1.);}`;
export const SHADOW_FS = HEAD + `in vec2 vL; flat in vec4 vB; out vec4 o;
void main(){vec2 q=abs(vL)-vB.xy*.82;float d=length(max(q,0.))+min(max(q.x,q.y),0.);float a=1.-smoothstep(-.18,vB.w,d);o=vec4(vec3(1.-a*a*vB.z),1.);}`;

// ---------- decals painted with Canvas2D (paint only; wear and wetness come from the bake shader) ----------
export function paintDecals(lot, rect, W, H) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const s = W / rect[2]; g.scale(s, H / rect[3]); g.translate(-rect[0], -rect[1]);
  const css = (k, a = 1) => Array.isArray(k) ? `rgba(${k.slice(0, 3).map(v => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2))).join()},${a})` : (k || `rgba(214,208,190,${a})`);
  for (const d of lot.decals || []) {
    g.save();
    const col = css(d.color || d.col, d.a ?? 1); g.fillStyle = g.strokeStyle = col; g.lineCap = 'butt'; g.lineJoin = 'round';
    const lw = d.lw || d.width || 0.16; g.lineWidth = lw;
    if (d.kind !== 'line' || d.x1 === undefined) { g.translate(d.x || 0, d.z || 0); g.rotate(d.h || d.rot || 0); }
    const w = d.w || 0, l = d.l || d.len || d.d || 0;
    switch (d.kind) {
      case 'bays': { // n bays side by side along +x, each bw wide and l deep
        const n = d.n || 6, bw = d.bw || (w && w > 6 ? w / n : w) || 3.2, dep = l || 5.4, x0 = d.centered === false ? 0 : -n * bw / 2;
        g.beginPath(); for (let i = 0; i <= n; i++) { g.moveTo(x0 + i * bw, -dep / 2); g.lineTo(x0 + i * bw, dep / 2); }
        if (d.closed || d.head) { g.moveTo(x0, -dep / 2); g.lineTo(x0 + n * bw, -dep / 2); } g.stroke(); break; }
      case 'arrow': { const L = l || d.s || 3.4, W2 = (w || L * 0.34) / 2; g.beginPath(); g.moveTo(-L / 2, -W2 * 0.32); g.lineTo(L * 0.1, -W2 * 0.32); g.lineTo(L * 0.1, -W2); g.lineTo(L / 2, 0); g.lineTo(L * 0.1, W2); g.lineTo(L * 0.1, W2 * 0.32); g.lineTo(-L / 2, W2 * 0.32); g.fill(); break; }
      case 'text': { const S = d.size || d.s || 2; g.font = `800 ${100}px "Helvetica Neue",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.scale(S / 100 * (d.sx || 0.8), S / 100 * (d.sz || 1.35)); g.fillText(d.text || '', 0, 0); break; }
      case 'crossing': { const L = l || 4, wd = w || 10, st = d.stripe || 0.7; const n = Math.max(1, Math.round(wd / (st * 2))); for (let i = 0; i < n; i++) g.fillRect(-wd / 2 + i * (wd / n), -L / 2, wd / n * 0.52, L); break; }
      case 'manhole': { const r = d.r || 0.7; g.fillStyle = 'rgba(34,33,31,1)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(92,88,80,1)'; g.lineWidth = 0.07; g.beginPath(); g.arc(0, 0, r * 0.92, 0, 7); g.stroke(); g.lineWidth = 0.05; g.beginPath(); for (let i = -3; i <= 3; i++) { const q = i * r / 4, e = Math.sqrt(Math.max(0, r * r * 0.62 - q * q)); g.moveTo(-e, q); g.lineTo(e, q); g.moveTo(q, -e); g.lineTo(q, e); } g.stroke(); break; }
      case 'circle': g.beginPath(); g.arc(0, 0, d.r || 3, 0, 7); if (d.fill) g.fill(); else g.stroke(); break;
      case 'line': { if (d.dash) g.setLineDash(Array.isArray(d.dash) ? d.dash : [1.2, 1.2]); g.beginPath();
        if (d.pts) d.pts.forEach((q, i) => { const X = q.x ?? q[0], Z = q.z ?? q[1]; i ? g.lineTo(X, Z) : g.moveTo(X, Z); });
        else if (d.x1 !== undefined) { g.moveTo(d.x1, d.z1); g.lineTo(d.x2, d.z2); } else if (d.x2 !== undefined) { g.moveTo(0, 0); g.lineTo(d.x2 - d.x, d.z2 - d.z); } else { g.moveTo(-(l || w || 6) / 2, 0); g.lineTo((l || w || 6) / 2, 0); } g.stroke(); break; }
    }
    g.restore();
  }
  return c;
}

export function skylineCanvas(kind, rnd) {
  // three silhouette layers packed in r (near) g (mid) b (far). Spans azimuth -80..80 deg, height 0..1 = 0..22 deg.
  const W = 2048, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  const box = (x, w, h) => g.fillRect(x, H - h, w, h + 1);
  const layer = (col, fn) => { g.fillStyle = g.strokeStyle = col; g.lineWidth = 1.6; fn(); };
  const R = '#f00', G = '#0f0', B = '#00f', r = rnd;
  const blocks = (mn, mx, wmin, wmax, gap, detail) => { let x = -10; while (x < W) { const w = wmin + r() * (wmax - wmin), h = mn + r() * r() * (mx - mn); box(x, w, h); if (detail && r() > 0.5) box(x + w * 0.3, 2, h + 8 + r() * 14); if (detail && r() > 0.6) box(x + w * 0.55, w * 0.25, h + 5 + r() * 5); x += w + r() * gap; } };
  const roofs = (mn, mx) => { let x = 0; while (x < W) { const w = 34 + r() * 60, h = mn + r() * (mx - mn); g.beginPath(); g.moveTo(x, H); g.lineTo(x, H - h); g.lineTo(x + w / 2, H - h - w * 0.28 * r()); g.lineTo(x + w, H - h); g.lineTo(x + w, H); g.fill(); if (r() > 0.55) box(x + w * 0.7, 5, h + 12); x += w + r() * 26; } };
  const hills = (b, a, f) => { g.beginPath(); g.moveTo(0, H); const p = r() * 9; for (let x = 0; x <= W; x += 8) g.lineTo(x, H - b - a * (0.5 + 0.5 * Math.sin(x * f + p)) - a * 0.4 * Math.sin(x * f * 2.7 + p * 2)); g.lineTo(W, H); g.fill(); };
  const pines = (mn, mx, dx) => { for (let x = 0; x < W; x += dx * (0.5 + r())) { const h = mn + r() * (mx - mn), w = h * 0.2; g.beginPath(); g.moveTo(x, H - h); for (let k = 1; k <= 5; k++) { const y = H - h + h * k / 5, e = w * k / 5; g.lineTo(x + e, y); g.lineTo(x + e * 0.55, y); } g.lineTo(x, H); for (let k = 5; k >= 1; k--) { const y = H - h + h * k / 5, e = w * k / 5; g.lineTo(x - e * 0.55, y); g.lineTo(x - e, y); } g.fill(); } };
  const poles = (h, dx) => { g.lineWidth = 1.4; let px = -40; for (let x = 20 + r() * 80; x < W + dx; x += dx * (0.85 + 0.3 * r())) { box(x, 3, h); box(x - 11, 25, 0); g.fillRect(x - 11, H - h + 5, 25, 2.4); for (const o of [-10, 12]) { g.beginPath(); g.moveTo(px + o, H - h + 6); g.quadraticCurveTo((px + x) / 2 + o, H - h + 26, x + o, H - h + 6); g.stroke(); } px = x; } };
  switch (kind) {
    case 'city': layer(B, () => blocks(40, 190, 22, 60, 4, true)); layer(G, () => blocks(24, 150, 30, 80, 16, true)); layer(R, () => blocks(8, 70, 50, 120, 60, true)); break;
    case 'field': layer(B, () => hills(12, 16, 0.004)); layer(G, () => { hills(5, 8, 0.009); for (let i = 0; i < 26; i++) { const x = r() * W, w = 16 + r() * 34; g.beginPath(); g.ellipse(x, H - 12 - w * 0.3, w, w * 0.62, 0, 0, 7); g.fill(); } }); layer(R, () => poles(74, 330)); break;
    case 'fair': layer(B, () => { hills(10, 10, 0.005); blocks(6, 34, 24, 50, 40); }); layer(G, () => { for (let i = 0; i < 12; i++) { const x = r() * W, w = 30 + r() * 40, h = 26 + r() * 26; g.beginPath(); g.moveTo(x - w, H); g.lineTo(x - w, H - h * 0.45); g.quadraticCurveTo(x - w * 0.2, H - h * 0.6, x, H - h); g.quadraticCurveTo(x + w * 0.2, H - h * 0.6, x + w, H - h * 0.45); g.lineTo(x + w, H); g.fill(); box(x - 1, 2, h + 14); } g.lineWidth = 2.2; g.beginPath(); for (let x = 1250; x < 1950; x += 6) { const y = H - 44 - 38 * Math.sin((x - 1250) * 0.016) - 20 * Math.sin((x - 1250) * 0.037); x === 1250 ? g.moveTo(x, y) : g.lineTo(x, y); if ((x % 24) < 6) { g.moveTo(x, y); g.lineTo(x, H); g.moveTo(x, y); } } g.stroke(); }); layer(R, () => roofs(3, 12)); break;
    case 'sea': layer(B, () => { hills(5, 7, 0.0035); }); layer(G, () => { for (let i = 0; i < 5; i++) { const x = 100 + r() * (W - 200), h = 60 + r() * 50; box(x, 4, h); box(x + 26, 4, h); g.fillRect(x - 40, H - h, 120, 5); g.fillRect(x + 8, H - h - 14, 12, 16); g.beginPath(); g.moveTo(x + 13, H - h - 14); g.lineTo(x + 78, H - h); g.stroke(); } blocks(3, 22, 40, 110, 160); }); layer(R, () => { for (let i = 0; i < 9; i++) { const x = r() * W, h = 40 + r() * 40; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, H); g.lineTo(x + 2, H - h); g.moveTo(x + 2, H - h * 0.95); g.lineTo(x + 22, H - 9); g.stroke(); g.beginPath(); g.moveTo(x - 24, H - 8); g.lineTo(x + 26, H - 9); g.lineTo(x + 18, H); g.lineTo(x - 18, H); g.fill(); } }); break;
    case 'forest': layer(B, () => { hills(46, 44, 0.0035); }); layer(G, () => pines(30, 74, 15)); layer(R, () => pines(46, 128, 74)); break;
    default: layer(B, () => blocks(14, 74, 26, 60, 10, true)); layer(G, () => { roofs(16, 40); box(620, 5, 96); box(660, 5, 96); g.beginPath(); g.ellipse(642, H - 104, 36, 20, 0, 0, 7); g.fill(); box(606, 72, 0); g.beginPath(); g.moveTo(606, H - 110); g.lineTo(642, H - 136); g.lineTo(678, H - 110); g.fill(); }); layer(R, () => { poles(84, 410); roofs(2, 12); });
  }
  return c;
}
export function skylineTexture(gl, F, cv) {
  const t = tex(gl, cv.width, cv.height, F.LDR, { levels: levelsFor(cv.width, cv.height), aniso: F.aniso, maxAniso: 4 });
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); return t;
}
export { FSQ };
