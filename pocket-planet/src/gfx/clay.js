// Planet, rocks and moons: one SDF pass. Shapes are smooth-min'd so they neck, goo and melt into each other.
import { program, smooth } from './gl.js';
export const MAXB = 12;
const VS = `uniform vec4 uM; uniform vec2 uT; uniform vec2 uRes; uniform vec4 uBox; out vec2 w;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); w=mix(uBox.xy,uBox.zw,k); vec2 s=vec2(dot(uM.xy,w),dot(uM.zw,w))+uT; gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.); }`;
const FS = `in vec2 w; out vec4 o; uniform sampler2D uPl; uniform sampler2D uNoise; uniform float uPx; uniform float uTime;
uniform vec4 uPlanet; /*R,spin,has,swirl*/ uniform vec4 uPig; uniform vec3 uBody; uniform vec3 uAlt; uniform vec3 uBounce;
uniform int uBn; uniform vec4 uA[${MAXB}]; /*x,y,r,kind*/ uniform vec4 uB[${MAXB}]; /*ax,ay,squash,charge*/ uniform vec4 uC[${MAXB}]; /*seed,rot,sink,flags*/
const float TAU=6.28318531; const vec3 L=normalize(vec3(-.500,-.494,.711)); const vec3 S3=normalize(vec3(-.7071,-.7071,.38)); const vec2 LD=vec2(-.711,-.703);
vec4 N(vec2 p){ return texture(uNoise,p); }
mat2 R2(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float sat(float x){ return clamp(x,0.,1.); }
struct Mat{ vec3 c; vec3 s; vec3 n; vec3 e; float a; float gloss; };
vec4 pl(float u,float row){ return texture(uPl,vec2(u,row)); }
uniform vec3 MOSS,MOSSD,TIPS,SEAS,SEA,SEAD,SAND; /* per-sky land colours, theme.land */
const vec3 VEIN=vec3(1.,.863,.753), FOAM=vec3(.965,1.,.965), SNOW=vec3(.969,.988,1.), SNOWD=vec3(.651,.804,.910);
const vec3 EMB=vec3(1.,.478,.239), CORE=vec3(1.,.847,.431), CRUST=vec3(.722,.227,.267);
float smin2(float a,float b,float k){ float h=sat(.5+.5*(b-a)/k); return mix(b,a,h)-k*h*(1.-h); }
float seg2(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*sat(dot(q,d)/dot(d,d))); }

// ---- silhouettes, in units of the rock's radius, up = -y. Each one reads with no colour at all.
float hex2(vec2 p,float r){ const vec3 k=vec3(-.866025404,.5,.577350269); p=abs(p); p-=2.*min(dot(k.xy,p),0.)*k.xy; p-=vec2(clamp(p.x,-k.z*r,k.z*r),r); return length(p)*sign(p.y); }
float star5(vec2 p,float r,float rf){ const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-.809016994,-.587785252); p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r; vec2 ba=rf*vec2(.587785252,.809016994)-vec2(0.,1.); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
float vesica(vec2 p,float r,float d){ p=abs(p); float b=sqrt(r*r-d*d); return ((p.y-b)*d>p.x*b)?length(p-vec2(0.,b)):length(p-vec2(-d,0.))-r; }
float dropS(vec2 p,float r1,float r2,float h){ p.x=abs(p.x); float b=(r1-r2)/h,a=sqrt(1.-b*b),k=dot(p,vec2(-b,a)); if(k<0.) return length(p)-r1; if(k>a*h) return length(p-vec2(0.,h))-r2; return dot(p,vec2(a,b))-r1; }
float shape(int k,vec2 q,float seed){
  if(k==0){ float a=atan(q.y,q.x); return length(q)-(.98+.065*sin(3.*a+seed*6.)+.040*sin(5.*a+seed*11.)+.018*sin(8.*a+seed*3.)); }
  if(k==1) return hex2(vec2(q.x,q.y*.90),.70)-.22;
  if(k==2){ q.x-=.13*sin(uTime*5.+seed*9.+q.y*1.6)*smoothstep(.1,-1.,q.y); return dropS(vec2(q.x,.26-q.y),.78,.085,1.16); }
  if(k==3) return vesica(vec2(q.x,q.y-.04),1.06,.47)-.14;
  if(k==4){ float d=smin2(length(q-vec2(-.50,.20))-.46,length(q-vec2(.52,.22))-.44,.10); d=smin2(d,length(q-vec2(-.10,-.22))-.60,.08); d=smin2(d,length(q-vec2(.02,.34))-.46,.12); return smin2(d,length(q-vec2(.38,-.12))-.42,.08); }
  if(k==5){ float a=atan(q.y,q.x)+seed; float n=TAU/7.; float f=mod(a,n)-n*.5; return length(q)*cos(f)*1.02-.90+.04*sin(a*2.+seed*9.); }
  if(k==6){ float a=atan(q.y,q.x); float n=TAU/6.; float f=mod(a+n*.5,n)-n*.5; vec2 c=vec2(cos(f),sin(f))*length(q); return smin2(length(c-vec2(.62,0.))-.39,length(q)-.48,.06); }
  if(k==7){ float d=length(q-vec2(0.,.34))-.60; d=smin2(d,seg2(q,vec2(0.,.2),vec2(-.05,-.84))-.19,.10); d=smin2(d,seg2(q,vec2(-.1,.1),vec2(-.66,-.46))-.18,.10); d=smin2(d,seg2(q,vec2(.1,.1),vec2(.64,-.52))-.18,.10); d=smin2(d,seg2(q,vec2(.40,-.24),vec2(.33,-.74))-.13,.07); return smin2(d,seg2(q,vec2(-.42,-.18),vec2(-.86,-.02))-.14,.08); }
  if(k==8){ q.y-=.10; float a=atan(q.x,-q.y); float r=length(q); float n=TAU/5.; float id=floor(a/n+.5); float t=abs(a/n-id)*2.; float sz=abs(id)<.5?1.12:abs(id)<1.5?1.:.74; float lf=sz*mix(.98,.40,pow(t,.62))+.085*max(0.,1.-abs(t-.42)*5.)*sz; float d=(r-lf)*.60; return smin2(d,seg2(q,vec2(0.,.2),vec2(.07,.92))-.045,.04)-.055; }
  if(k==9){ float x=sqrt((q.x+.05*sin(q.y*5.+seed*8.))*(q.x+.05*sin(q.y*5.+seed*8.))+.030); float side=dot(vec2(x,q.y+1.02),vec2(.835,-.55)),base=q.y-.76; return -smin2(-side,-base,.42); }
  return star5(vec2(q.x,-q.y),.86,.50)-.22; }
float puffW(int k){ return k==0?.98:k==1?.50:k==2?.74:k==3?.58:k==4?.62:k==5?.70:k==6?.42:k==7?.44:k==8?.36:k==9?.62:.56; }

// round lobes with cusps between them, like icing that has run
float lobes(float u,float n,float ph){ return pow(abs(sin(u*3.14159265*n+ph+1.1*sin(u*TAU*floor(n*.37)+ph*2.))),.7); }
float scal(float u,float a,float b,float ph){ return mix(lobes(u,a,ph),lobes(u,b,ph),smoothstep(44.,62.,uPlanet.x)); }

vec3 kneadBody(vec2 q,float k,float sw){ // tone on tone, and quiet where the face sits
  float band=smoothstep(.42,.86,k); vec2 p=q*.0040; float am=.16+.30*sat(sw*.045); vec2 w1=N(p*.7+.13).rg-.5; vec2 w2=N(p+w1*am*1.6+.41).rg-.5; vec2 m=N(p*vec2(1.25,.42)+w2*am*1.5+w1*am+.77).rg; vec2 m2=N(p*vec2(.40,1.15)-w2*am*1.6+.23).rg;
  vec3 c=mix(uBody,mix(uBody,vec3(1.,.98,.94),.52),smoothstep(.50,.60,m.r)*(.10+.24*band)); c=mix(c,mix(uBody,uAlt,.55),smoothstep(.49,.40,m2.g)*(.08+.20*band));
  float ed=.06,t=mix(.74,.54,sat(uPig.y*1.5)); c=mix(c,uBody*vec3(.86,.98,1.02)+vec3(-.02,.03,.05),smoothstep(t-ed,t+ed,m2.r+.10*m.g)*(.06+.34*band)*step(.01,uPig.y));
  t=mix(.74,.54,sat(uPig.w*1.5)); c=mix(c,mix(uBody,vec3(1.,.90,.58),.42),smoothstep(t-ed,t+ed,m.g+.10*m2.g)*(.06+.34*band)*step(.01,uPig.w));
  t=mix(.74,.54,sat(uPig.z*1.5)); c=mix(c,mix(uBody,vec3(1.,.48,.42),.45),smoothstep(t-ed,t+ed,1.-m.r+.09*m2.r)*(.05+.32*band)*step(.01,uPig.z)); return c; }

float coverOf(float u,vec4 T,vec4 B){ float land=1.-smoothstep(.1,1.4,T.g); float z=.55+.45*sat(uPlanet.x/80.); return land*z*(B.r*(1.-B.a*.8)*(.5+2.1*scal(u,30.,64.,0.))+B.g*(1.3+1.7*scal(u,9.,18.,2.))); }

Mat planetMat(vec2 w,float rho,vec2 dir,float u,float g,float cov,vec2 grad,vec4 T,vec4 B){
  Mat m; m.e=vec3(0.); m.a=1.; m.gloss=.10; float R=uPlanet.x,k=rho/max(g,1.),dep=max(g+cov-rho,0.),aa=uPx*.9,Z=.55+.45*sat(R/80.);
  vec2 q=R2(-uPlanet.y)*w; m.c=kneadBody(q,k,uPlanet.w); m.s=uAlt; vec4 nt=N(q*.0062+.31);
  vec2 bump=R2(uPlanet.y)*(nt.ba-.5)*.17; float green=B.r,sand=B.a,snow=B.g,heat=B.b,n3=N(q*.055).r;
  float full=smoothstep(.2,2.,T.g);
  // sand: a thin bright shoreline
  float ts=sand*(2.2+R*.036)*(.72+.34*scal(u,16.,34.,6.)),ks=smoothstep(ts+aa,ts-aa,dep)*step(.06,sand); m.c*=1.-.17*smoothstep(ts+2.4,ts,dep)*(1.-ks)*sat(sand*3.); m.c=mix(m.c,SAND*(.97+.06*n3),ks); m.s=mix(m.s,vec3(.80,.55,.42),ks);
  // warm ground: basalt, cracks and a hem of lava
  if(heat>.02){ float ht=heat*(4.5+R*.10)*(.75+.25*scal(u,12.,26.,5.)),kh=smoothstep(ht+aa,ht-aa,dep); vec2 hp=N(q*.011+vec2(uTime*.0006,0.)).rg; float crack=smoothstep(.055,.0,abs(hp.r-.5+(hp.g-.5)*.25)); float hot=max(crack*smoothstep(ht,ht*.2,dep),smoothstep(ht*.82,ht,dep)*.85)*heat; hot=max(hot,smoothstep(.72,.98,heat)*smoothstep(4.,1.2,dep)); m.c=mix(m.c,mix(vec3(.46,.27,.29),CORE,hot),kh); m.s=mix(m.s,mix(vec3(.30,.13,.21),CRUST,hot),kh); m.e+=mix(EMB,CORE,hot)*hot*kh*(.44+.08*sin(uTime*3.)); }
  // grass: one chunky lip that has run a little
  float tg=(cov+green*(3.4+R*.092)*(.46+.54*scal(u,20.,44.,1.)))*step(.04,green)*(1.-sand*.9),kg=smoothstep(tg+aa,tg-aa,dep)*step(.04,green); m.c*=1.-.22*smoothstep(tg+2.8,tg,dep)*(1.-kg)*sat(green*3.);
  vec3 gc=mix(MOSS,TIPS,smoothstep(cov+1.9*Z,cov*.3,dep)*.92); gc=mix(gc,MOSSD,smoothstep(tg-2.6*Z,tg,dep)*.26); gc*=.95+.13*n3; m.c=mix(m.c,gc,kg); m.s=mix(m.s,MOSSD,kg); m.gloss=mix(m.gloss,.15,kg); bump+=kg*R2(uPlanet.y)*(N(q*.052).ba-.5)*.30;
  // snow, laid on like icing
  float tn=cov+snow*(3.6+R*.098)*(.52+.48*scal(u,10.,20.,4.)),kn=smoothstep(tn+aa,tn-aa,dep)*step(.04,snow); m.c*=1.-.18*smoothstep(tn+2.8,tn,dep)*(1.-kn)*sat(snow*3.); m.c=mix(m.c,SNOW,kn); m.s=mix(m.s,SNOWD,kn); m.gloss=mix(m.gloss,.32,kn);
  // the bed under the sea, seen through resin
  m.c=mix(m.c,mix(SAND,SEA,.35),full*smoothstep(3.+T.g*.5,0.,dep)*.75);
  float dk=pow(sat(k),1.75)*.97; vec2 dn=normalize(mix(dir,grad,smoothstep(.72,1.,k))+1e-5); vec2 nn=dn*dk+bump;
  // soft bevels where a layer ends
  float ed=max(kg*smoothstep(2.2*Z,0.,tg-dep),kn*smoothstep(2.4*Z,0.,tn-dep)); nn-=dir*ed*.62;
  float l2=dot(nn,nn); if(l2>.97) nn*=sqrt(.97/l2); m.n=vec3(nn,sqrt(1.-dot(nn,nn))); return m; }

float voro(vec2 p,float s,out float id){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 h=i+g+s; vec2 r=g+.5+.42*sin(6.28*fract(sin(vec2(dot(h,vec2(127.1,311.7)),dot(h,vec2(269.5,183.3))))*437.58))-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=fract(sin(dot(h,vec2(41.3,289.1)))*457.3); } else if(d<b) b=d; } return sqrt(b)-sqrt(a); }

Mat rockMat(int k,vec2 l,float d,vec4 A,vec4 B,vec4 C){ // l: the rock's own frame, d: signed distance there
  Mat m; m.e=vec3(0.); m.a=1.; m.gloss=.12; float seed=C.x,r=length(l),W=puffW(k),px=uPx/A.z; vec4 nt=N(l*A.z*.0078+seed*7.3),nb=N(l*.16+seed*3.1);
  vec2 e=vec2(.02,0.); vec2 gr=vec2(shape(k,l+e.xy,seed)-shape(k,l-e.xy,seed),shape(k,l+e.yx,seed)-shape(k,l-e.yx,seed)); gr=normalize(gr+l*1e-3+1e-5);
  float round_=k==10?.55:k==8?.45:k==9?.45:k==1?.0:.15; vec2 dir=normalize(mix(gr,l/max(r,.01),round_)+1e-5); float kk=pow(1.-sat(-d/W),1.2)*.97; vec2 bump=(nt.ba-.5)*.22;
  float mb=N(l*vec2(.16,.09)+(N(l*.10+seed*5.7).rg-.5)*.7+seed).r;
  if(k==0){ m.c=vec3(.905,.560,.390); m.s=vec3(.635,.290,.340); m.c=mix(m.c,VEIN,smoothstep(.55,.62,mb)*.34); vec2 td=l-vec2(.24,.20); float t=smoothstep(.44,.06,length(td)); m.c*=1.-.13*t; bump-=normalize(td+1e-4)*t*(1.-t)*1.1; bump+=(nb.ba-.5)*.24; }
  else if(k==1){ float an=atan(l.y*.9,l.x); float fc=floor(an/TAU*6.+.5); float fv=fract(sin(fc*12.9898+seed*3.)*43758.5453); float tb=smoothstep(-.345-px,-.375+px,d); m.c=mix(vec3(.700,.905,.960),vec3(.955,.992,1.),fv*.62); m.c=mix(m.c,vec3(.90,.98,1.),tb*.72); m.s=vec3(.335,.665,.830); m.gloss=.80; float a2=fc*TAU/6.; dir=vec2(cos(a2),sin(a2)); kk=mix(.70,.10,tb); bump*=.2; float eg=smoothstep(.035,.0,abs(d+.36)); m.c=mix(m.c,vec3(1.),eg*.55); m.e+=vec3(.20,.38,.40)*smoothstep(.1,1.2,dot(R2(C.y)*l,vec2(.7,.7)))*.75; m.a=.96; }
  else if(k==2){ vec2 q=l-vec2(0.,.26); float core=smoothstep(.98,.08,length(q*vec2(1.,.86))); m.c=mix(EMB,CORE,core); m.s=CRUST; m.gloss=.22; float cr=smoothstep(.56,.64,N(l*.20+seed*4.).r)*(1.-core)*smoothstep(-.5,.3,l.y); m.c=mix(m.c,vec3(.80,.27,.24),cr*.55); m.e+=CORE*core*(.22+.05*sin(uTime*7.+seed*30.))+EMB*.10; }
  else if(k==3){ float st=smoothstep(.15,.05,abs(l.x-.10*sin(l.y*2.2+.6))); m.c=mix(vec3(.561,.816,.361),vec3(.863,.949,.549),st*.75); m.s=vec3(.225,.510,.330); m.gloss=.42; float sd=min(abs(abs(l.x)-.30+.10*l.y*l.y),1.); m.c*=1.-.12*smoothstep(.05,.0,sd); }
  else if(k==4){ m.c=vec3(1.,.995,.985); m.s=vec3(.690,.760,.915); bump+=(N(l*.20+seed*4.).ba-.5)*.75; m.a=smoothstep(.04,-.10,d+(N(l*1.1+seed).r-.5)*.16); m.e+=vec3(.03); }
  else if(k==5){ float id; float ca=atan(l.y,l.x)+seed; float cav=length(l)*(1.+.07*cos(ca*5.)+.04*cos(ca*8.)); m.c=vec3(.780,.575,.520); m.s=vec3(.430,.265,.370); float in_=smoothstep(.67+px*2.,.67-px*2.,cav),rm=smoothstep(.80+px*2.,.80-px*2.,cav)*(1.-in_); float v=voro(vec2(ca*1.75,cav*3.2)+seed*3.,2.,id); vec3 cry=mix(vec3(.780,.330,.520),vec3(1.,.800,.840),smoothstep(0.,.9,id*.75+.2*v)); cry=mix(cry,vec3(.470,.160,.360),smoothstep(.34,.0,cav)); cry*=.84+.34*smoothstep(0.,.16,v); m.c=mix(m.c,vec3(1.,.935,.870),rm); m.c=mix(m.c,cry,in_); m.s=mix(m.s,vec3(.500,.180,.410),in_); bump=mix(bump,vec2(cos(id*19.),sin(id*19.))*.18*smoothstep(0.,.16,v),in_); kk*=mix(1.,.25,in_); m.gloss=mix(.12,.38,in_); }
  else if(k==6){ float a=atan(l.y,l.x); float n=TAU/6.; float f=abs(mod(a+n*.5,n)-n*.5); m.c=mix(vec3(1.,.700,.735),vec3(1.,.905,.880),smoothstep(.95,.45,r)); m.s=vec3(.820,.370,.530); float cr=smoothstep(.055,.0,(n*.5-f)*r)*smoothstep(.30,.5,r); m.c*=1.-.22*cr; float ct=smoothstep(.36+px*2.,.36-px*2.,r); m.c*=1.-.25*smoothstep(.50,.34,r)*(1.-ct); m.c=mix(m.c,mix(vec3(1.,.810,.330),vec3(1.,.920,.560),nb.r),ct); m.s=mix(m.s,vec3(.870,.480,.220),ct); if(ct>.5){ dir=l/max(r,.01); kk=pow(sat(r/.36),1.6)*.85; } }
  else if(k==7){ float ball=length(l-vec2(0.,.34))-.60; float bl=smoothstep(.02+px,-.06-px,ball+(nb.r-.5)*.10); m.c=mix(vec3(1.,.560,.500),vec3(1.,.730,.620),nb.g); m.s=vec3(.770,.250,.390); m.c=mix(m.c,vec3(.330,.765,.735),bl); m.s=mix(m.s,vec3(.110,.420,.540),bl); float dt=smoothstep(.70,.73,N(l*.80+seed).g); m.c=mix(m.c,vec3(1.,.940,.830),dt*.8); m.gloss=.30; }
  else if(k==8){ m.c=mix(vec3(.985,.555,.225),vec3(.925,.330,.205),smoothstep(-.6,.7,l.y+.6*(nb.r-.5))); m.s=vec3(.620,.170,.240); vec2 q=l-vec2(0.,.06); float a=atan(q.x,-q.y); float v=1.; for(int i=0;i<5;i++){ float t=(float(i)-2.)*TAU/5.; vec2 dd=vec2(sin(t),-cos(t)); v=min(v,seg2(q,vec2(0.,.22),dd*.66)); } m.c=mix(m.c,vec3(1.,.800,.420),smoothstep(.045,.015,v)*.75); float sm=step(.5,l.y)*step(abs(l.x-.05),.14)*step(.45,length(q)); m.c=mix(m.c,vec3(.62,.30,.20),sm*.6); }
  else if(k==9){ float ed=l.y+.02-.15*sin(l.x*8.+seed*20.)-.07*sin(l.x*17.); float cv=smoothstep(px*2.,-px*2.,ed); m.c=vec3(.800,.560,.530); m.s=vec3(.440,.290,.450); m.c*=1.-.26*smoothstep(.16,.0,ed)*(1.-cv); m.c=mix(m.c,SNOW,cv); m.s=mix(m.s,SNOWD,cv); m.gloss=mix(.1,.35,cv); bump+=vec2(0.,.5)*smoothstep(-.12,0.,ed)*cv; }
  else { m.c=mix(vec3(1.,.800,.300),vec3(1.,.955,.770),smoothstep(.78,.0,r)*.72); m.s=vec3(.950,.510,.215); m.gloss=.50; m.e+=vec3(.10,.075,.025); }
  float ch=B.w; m.c=mix(m.c,vec3(1.,.97,.86),ch*.20); m.e+=m.c*ch*.12;
  vec2 nn=R2(C.y)*(dir*kk+bump); float l2=dot(nn,nn); if(l2>.97) nn*=sqrt(.97/l2); m.n=vec3(nn,sqrt(1.-dot(nn,nn))); return m; }

// one light for every lump of clay: shade, a saturated middle, base; satin sheen, glowing rim, wool light bouncing back
vec3 light(vec3 base,vec3 shade,float gloss,vec3 n){
  float lit=smoothstep(-.44,.80,dot(n,L)); vec3 mid=mix(shade,base,.56); mid=mix(vec3(dot(mid,vec3(.3,.59,.11))),mid,1.32); vec3 c=lit<.5?mix(shade,mid,lit*2.):mix(mid,base,lit*2.-1.);
  float nh=max(dot(n,normalize(L+vec3(0.,0.,1.))),0.); c+=(vec3(1.,.97,.90)-c*.5)*pow(nh,mix(7.,80.,gloss))*mix(.09,.70,gloss); vec2 hp=n.xy-LD*.62; c+=(vec3(1.,.98,.94)-c)*exp(-dot(hp,hp)/.034)*mix(.22,.55,gloss);
  float k=length(n.xy); c+=vec3(1.,.93,.82)*pow(k,7.)*sat(dot(n.xy,LD)/max(k,.01))*.18; float bk=sat(dot(n.xy,-LD)); c+=uBounce*bk*bk*(1.-n.z)*.26; return c; }

void main(){
  float R=uPlanet.x; float d[${MAXB}]; float du[${MAXB}]; vec2 ls[${MAXB}]; float dm=1e5; float D=1e5; float dG=1e5; vec4 T=vec4(0.),B=vec4(0.); float rho=length(w); vec2 dir=w/max(rho,.001); float u=0.,g=1.,cov=0.; vec2 grad=dir;
  if(uPlanet.z>.5){ float a=atan(w.y,w.x); u=fract((a-uPlanet.y)/TAU); T=pl(u,.25); B=pl(u,.75); g=R+T.r; float e=1.5/512.; float sl=(pl(u+e,.25).r-pl(u-e,.25).r)/(2.*e*TAU)/max(rho,g*.5); float cf=inversesqrt(1.+sl*sl); cov=coverOf(u,T,B); dG=(rho-g-cov)*cf; grad=normalize(dir-vec2(-dir.y,dir.x)*sl); D=dm=dG; }
  for(int i=0;i<uBn;i++){ vec4 A=uA[i],Q=uB[i],C=uC[i]; vec2 p=w-A.xy; vec2 ax=Q.xy; float s=1.+Q.z*(Q.z>0.?.46:.36); vec2 t=vec2(dot(p,ax)/s,dot(p,vec2(-ax.y,ax.x))*sqrt(s)); vec2 q=(ax*t.x+vec2(-ax.y,ax.x)*t.y)/A.z; vec2 l=R2(-C.y)*q; float lq=length(q); float un=lq<1.9?shape(int(A.w+.5),l,C.x):lq-1.2;
    ls[i]=l; du[i]=un; float di=un*A.z*min(s,1./sqrt(s)); d[i]=di; dm=min(dm,di); float kk=C.w>50.?.02:A.z*(.42+.7*C.z); float h=max(kk-abs(D-di),0.)/kk; D=min(D,di)-h*h*h*kk*(1./6.); }
  float al=smoothstep(uPx*.75,-uPx*.75,D); vec4 res=vec4(0.); float bk=0.; if(uPlanet.z>.5){ float k=min(rho/g,1.); bk=smoothstep(.10,-.86,dot(vec3(dir*k,sqrt(max(0.,1.-k*k))),S3))*smoothstep(8.,-2.,dG); }
  vec3 dusk=vec3(.70,.57,.80);
  if(al>.002){ vec3 cs=vec3(0.),ss=vec3(0.),ns=vec3(0.),es=vec3(0.); float ws=0.,as=0.,gs=0.; float kb=1.3;
    if(uPlanet.z>.5){ float wt=exp(-(dG-dm)/kb); if(wt>.03){ Mat m=planetMat(w,rho,dir,u,g,cov,grad,T,B); cs+=m.c*wt; ss+=m.s*wt; ns+=m.n*wt; es+=m.e*wt; as+=wt; ws+=wt; gs+=m.gloss*wt; } }
    for(int i=0;i<uBn;i++){ float wt=exp(-(d[i]-dm)/(kb+uC[i].z*3.)); if(wt>.03&&du[i]<.9){ Mat m=rockMat(int(uA[i].w+.5),ls[i],du[i],uA[i],uB[i],uC[i]); cs+=m.c*wt; ss+=m.s*wt; ns+=m.n*wt; es+=m.e*wt; as+=m.a*wt; gs+=m.gloss*wt; ws+=wt; } }
    vec3 c=light(cs/ws,ss/ws,gs/ws,normalize(ns)); c*=.975+.05*N(w*.047).r; c=mix(c,c*dusk+vec3(.030,.008,.045),bk*.80); res=vec4(c+es/ws,1.)*al*(as/ws); }
  if(uPlanet.z>.5&&T.g>.03){ // resin water poured into the low ground, lapping over the front
    float wd=T.g; float e=1.5/512.; vec4 T1=pl(u+e,.25),T0=pl(u-e,.25); float sl=((T1.r+T1.g)-(T0.r+T0.g))/(2.*e*TAU)/max(g,1.); float cf=inversesqrt(1.+sl*sl); float full=smoothstep(.15,2.2,wd); float top=g+wd+full*.30*sin(u*TAU*28.+uTime*1.4); float dW=(rho-top)*cf; float un=.55+.45*sat(R/80.);
    float sc=scal(u,18.,38.,3.); float lap=(1.2+wd*.42+R*.026)*full*(.74+.42*sc); float bot=g-lap; float dB=bot-rho; float mk=smoothstep(uPx*.75,-uPx*.75,dW)*smoothstep(uPx,-uPx,dB)*smoothstep(.03,.35,wd);
    if(mk>.002){ float dp=max(top-rho,0.),wb=rho-bot; vec3 c=mix(SEA,SEAD,smoothstep(1.8,11.*un+wd*.3,dp)*.95); c=mix(c,SEAS,smoothstep(2.6*un+.6,.4,dp)*.80); c=mix(c,mix(SEAS,SAND,.30),smoothstep(4.2*un,.4,wb)*.62);
      vec2 q=R2(-uPlanet.y)*w; float ca=N(q*.026+vec2(uTime*.006,uTime*.004)).r-N(q*.026+vec2(-uTime*.005,.37)).r; c+=vec3(.16,.26,.22)*smoothstep(.035,.0,abs(ca))*.42*smoothstep(12.*un,3.,dp);
      float sun=sat(dot(grad,LD)*.6+.55); float foam=smoothstep(1.25*un,.75*un,wb+.22*sin(u*TAU*46.+uTime*1.3))*full; foam=max(foam,smoothstep(2.4,.3,wd)*smoothstep(1.5,.2,dp)*.85);
      float dd=fract(u*11.+uTime*.012),dash=smoothstep(.06,.14,dd)*smoothstep(.80,.70,dd); float line=smoothstep(.80*un,.25*un,abs(dp-3.4*un-.5))*dash*smoothstep(4.*un,6.5*un,wd);
      float body=smoothstep(-.1,1.,dot(normalize(vec3(dir*.8,.6)),L)); c*=.86+.22*body; float hl=smoothstep(.55,.15,abs(dp-1.25))*smoothstep(.45,.9,sun)*smoothstep(.8,2.,wd); c=mix(c,FOAM,sat(max(foam,line*.8))*.94); c+=(1.-c)*hl*.62; c=mix(c,c*vec3(.60,.62,.86)+vec3(.02,.01,.05),bk*.78); c+=B.b*vec3(.5,.18,.05)*.25;
      float a=mix(.93,.80,smoothstep(.5,-1.,rho-g)); a=max(a,sat(max(foam,line))*.96)*mk; res=vec4(c*a+res.rgb*(1.-a),a+res.a*(1.-a)); }
    else if(dB>0.&&dB<2.4&&full>.2) res.rgb*=1.-.16*smoothstep(2.4,0.,dB)*full; }
  if(res.a<.002) discard; o=res; }`;
export class Clay {
  constructor() { this.A = new Float32Array(MAXB * 4); this.B = new Float32Array(MAXB * 4); this.C = new Float32Array(MAXB * 4); this.n = 0; this.x0 = this.y0 = this.x1 = this.y1 = 0; }
  init(gl, noise) {
    this.gl = gl; this.noise = noise; this.pr = program(gl, 'clay', VS, FS); this.pdata = new Float32Array(512 * 8);
    this.pt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.pt); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 512, 2);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  planetData(p, sand) {
    const d = this.pdata, N = 512, R = p.R, g = p.ground, w = p.water, dp = p.disp, m = 511, q = N * 4;
    for (let i = 0; i < N; i++) {
      const a = (i - 1) & m, b = (i + 1) & m, j = i * 4;
      const top = (g[a] + w[a] + 2 * (g[i] + w[i]) + g[b] + w[b]) * 0.25, gr = (g[a] + 2 * g[i] + g[b]) * 0.25, ds = (dp[a] + 2 * dp[i] + dp[b]) * 0.25;
      d[j] = gr + ds - R; let wv = 0; if (w[i] > 0 || w[a] > 0 || w[b] > 0) { const c = (i - 2) & m, e = (i + 2) & m, f = (i - 3) & m, h = (i + 3) & m, thin = (w[f] + w[c] + w[a] + w[i] + w[b] + w[e] + w[h]) / 7; wv = Math.max(0, top - gr); const cap = thin * 1.15; if (wv > cap && thin < 2.5) wv = cap; if (thin < 1.5) wv *= smooth(0.3, 1.5, thin); } d[j + 1] = wv; d[j + 2] = ds; d[j + 3] = 0;
      d[q + j] = p.green[i]; d[q + j + 1] = p.snow[i]; d[q + j + 2] = p.heat[i]; d[q + j + 3] = sand[i];
    }
    const gl = this.gl; gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.pt); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 2, gl.RGBA, gl.FLOAT, d);
  }
  clear() { this.n = 0; }
  // flags: 0..19 laps sewn on, 100 = keep separate (moons, pocket rocks)
  blob(x, y, r, kind, sqA, squash, charge, seed, rot, sink, flags) {
    if (this.n >= MAXB) return; const i = this.n++ * 4, A = this.A, B = this.B, C = this.C;
    A[i] = x; A[i + 1] = y; A[i + 2] = r; A[i + 3] = kind; B[i] = Math.cos(sqA); B[i + 1] = Math.sin(sqA); B[i + 2] = squash; B[i + 3] = charge; C[i] = seed; C[i + 1] = rot; C[i + 2] = sink; C[i + 3] = flags;
  }
  begin(view, time, theme, planet) {
    const gl = this.gl, u = this.pr.u; gl.useProgram(this.pr.p); gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.pt); gl.uniform1i(u.uNoise, 1); gl.uniform1i(u.uPl, 2);
    gl.uniform4f(u.uM, view.a, view.b, view.c, view.d); gl.uniform2f(u.uT, view.tx, view.ty); gl.uniform2f(u.uRes, view.w, view.h); gl.uniform1f(u.uPx, view.px); gl.uniform1f(u.uTime, time);
    gl.uniform3fv(u.uBody, theme.body); { const L = theme.land || LAND0, N = ['MOSS', 'MOSSD', 'TIPS', 'SEAS', 'SEA', 'SEAD', 'SAND']; for (let i = 0; i < 7; i++) gl.uniform3fv(u[N[i]] ?? null, L[i]); } gl.uniform3fv(u.uAlt, theme.bodyAlt); gl.uniform3fv(u.uBounce, theme.bounce);
    if (planet) { const g = planet.pigment; gl.uniform4f(u.uPig, g.clay, g.ice, g.ember, g.seed); }
  }
  draw(x0, y0, x1, y1, R, spin, has, swirl) {
    const gl = this.gl, u = this.pr.u; gl.uniform4f(u.uBox, x0, y0, x1, y1); gl.uniform4f(u.uPlanet, R, spin, has, swirl); gl.uniform1i(u.uBn, this.n);
    if (this.n) { gl.uniform4fv(u.uA, this.A, 0, this.n * 4); gl.uniform4fv(u.uB, this.B, 0, this.n * 4); gl.uniform4fv(u.uC, this.C, 0, this.n * 4); }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
const LAND0 = [[.525,.776,.353],[.240,.545,.369],[.824,.925,.459],[.643,.933,.859],[.235,.735,.725],[.102,.424,.541],[.973,.875,.659]];
