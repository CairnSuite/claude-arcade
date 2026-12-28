// Blooms. The loop breathes in, then out: light runs from your line to its heart, meets there at POP, and comes back out as flowers.
// Every petal is rooted on the stretch of line you drew beside it and wears that stretch's heat; a perfect rosette always fits at the pole.
//   0.00 snap       the outline flashes
//   0.08-0.62       inhale: a front of light runs line -> pole, revealing petals behind it
//   0.62 POP        rosette opens, petals lift, curtain of light goes up
//   0.62-1.40       exhale: a ring the shape of the loop rolls out past the rim; flowers sprout and bow to it
//   0.85-1.50       settle; then the picture is burned into the light canvas and lives on as an imprint in plain colour
import { HEAD, LIB } from './common.js';
import { Pick, buffer, attr, merge, tex, rng } from './gl.js';
import { resample, solve, N, M } from './loop.js';

export const POP = 0.62, EXHALE = 0.78;
//        petal count factor, arch belly, arch shoulder, twist, row depth
const STYLE = { daisy: [1.25, 2.4, 0.5, 0, 0.44], tulip: [0.75, 1.9, 0.72, 0, 0.47], dandelion: [2, 1.5, 0.9, 0, 0.5], lily: [0.9, 1.25, 1.15, 0, 0.52], poppy: [0.67, 3.4, 0.44, 0, 0.42], fern: [1.4, 1.5, 0.95, 0.85, 0.5] };
export const SPECIES = ['daisy', 'tulip', 'dandelion', 'lily', 'poppy', 'fern'];
export const specIdx = s => typeof s === 'number' ? ((s | 0) % 6 + 6) % 6 : Math.max(0, SPECIES.indexOf(s));
// dominant and accent of a flower bed: pairs from [flower 1, 2, 3, warm trail, deep trail, blush, cool] that sit well together
const PAIRS = [[0, 2], [6, 5], [2, 0], [1, 2], [5, 3], [3, 6], [0, 6], [2, 1], [6, 2], [5, 6], [1, 5]];
const GRID = 18, MAXLIVE = 48, STRIDE = 36, NA = STRIDE / 4, LAYERS = 5, TILES = 8;

const ATTR = `
layout(location=0) in vec2 aG;
layout(location=1) in vec4 i0; layout(location=2) in vec4 i1; layout(location=3) in vec4 i2; layout(location=4) in vec4 i3;
layout(location=5) in vec4 i4; layout(location=6) in vec4 i5; layout(location=7) in vec4 i6; layout(location=8) in vec4 i7; layout(location=9) in vec4 i8;
flat out vec4 v1,v2,v3,v4,v5,v6,v7,v8; out vec2 vL; out vec2 vW;`;
// i0 box  i1 tile xy, birth, layer  i2 petals, belly, shoulder, twist  i3 row depth, roundness, gold, power  i4 radius, pole xy, species
// i5 colour A, seed  i6 colour B, dmax  i7 heart colour, settle time  i8 perimeter, heart petals, heart turn, margin
const PASS = `v1=i1;v2=i2;v3=i3;v4=i4;v5=i5;v6=i6;v7=i7;v8=i8;`;
const TILE = `
uniform sampler2D uSdf;
vec4 loopAt(vec2 l,vec2 tile){vec2 u=clamp(l*.5+.5,vec2(.5/${N}.),vec2(1.-.5/${N}.));return texture(uSdf,(tile+u)/${TILES}.);}
vec4 loopLod(vec2 l,vec2 tile){vec2 u=clamp(l*.5+.5,vec2(.5/${N}.),vec2(1.-.5/${N}.));return textureLod(uSdf,(tile+u)/${TILES}.,0.);}
float backOut(float x){x=clamp(x,0.,1.)-1.;return 1.+x*x*(2.70158*x+1.70158);}
float cubOut(float x){x=1.-clamp(x,0.,1.);return 1.-x*x*x;}
float cubIO(float x){x=clamp(x,0.,1.);return x<.5?4.*x*x*x:1.-pow(2.-2.*x,3.)*.5;}
`;
const MANDALA = `
flat in vec4 v1,v2,v3,v4,v5,v6,v7,v8; in vec2 vL; in vec2 vW;
const vec3 WH=vec3(1.,.93,.8);
float d,u,ph,seam,heat,px,rq,th,dm,RS; // RS: how much of the disc the rosette takes; perfect circles become one great dahlia
 vec2 q; vec3 tc,cA,cB,cH;
// a gaussian hairline that never gets thinner than a pixel, and dims when it has to widen
float hair(float x,float w){float W=max(w,px*.8);return exp(-x*x/(W*W))*sqrt(w/W);}
void ctx(vec4 s,float live){
  dm=v6.w;d=s.z;u=clamp(d/dm,0.,1.);seam=length(s.xy);ph=atan(s.y,s.x)/TAU;heat=s.w;px=length(fwidth(vW))*.7+1e-4;
  q=(vW-v4.yz)/dm;rq=length(q);th=(atan(q.y,q.x)-v8.z)/TAU;
  tc=trailCol(mix(min(heat,.56),heat,live));tc=mix(tc,vec3(1.,.55,.12),.7*v3.z);
  cA=v5.rgb;cB=v6.rgb;cH=mix(mix(v7.rgb,cB,.45),v7.rgb,live);tc=mix(tc,cB,(1.-live)*.38*(1.-v3.z));
  RS=1.+.95*v3.z+.4*(1.-v3.z)*smoothstep(.5,1.,v3.w)*smoothstep(.7,.9,v3.y);
}
float inner(){return min(.34+.1*v3.w,.12*dm);}
// one row of petals rooted on the line, pointing at the heart. Premultiplied.
vec4 row(float n,float sh,float u0,float len,vec3 cr,vec3 ct,float fill){
  float y=(u-u0)/len;if(y<-.02||y>1.05)return vec4(0);
  float yy=clamp(y,0.,1.),c=fract(ph*n+sh+v2.w*yy*.7)-.5,cw=v8.x/n*max(1.-u,.15);
  float w=.488*pow(max(1.-pow(yy,v2.y),0.),v2.z),e=min((w-abs(c))*cw,(1.-y)*len*dm*.9),z=clamp(c/max(w,.03),-1.,1.);
  float in_=smoothstep(-.02,.0,y)*step(y,1.),m=smoothstep(-px*.5,px,e)*in_;
  float ed=hair(e,.055)*in_,mid=hair(c*cw,.03)*in_*smoothstep(.95,.3,yy)*step(0.,e);
  float vein=pow(.5+.5*cos(z*(v4.w>4.5?15.:9.)+(v4.w>4.5?yy*24.*sign(z):0.)),6.)*(1.-abs(z))*(.3+yy);
  vec3 col=mix(cr,ct,smoothstep(.05,.8,yy));
  float body=(.46*exp(-yy*3.2)+.05+.36*yy*yy*yy)*(.5+.5*sqrt(1.-z*z))+vein*.22;
  vec3 o=col*body*m*fill+mix(col,WH,.14)*ed*1.05+col*mid*.55;
  float k=smoothstep(.35,.8,seam);return vec4(o,m*.55*fill)*k;
}
// one ring of the rosette at the pole
vec4 rosette(float n,float sh,float R,float tip,vec3 cr,vec3 ct,float pop,float fill){
  float rho=rq/max(pop,1e-3);if(rho>R*1.3+.02)return vec4(0);
  float a=abs(fract(th*n+sh)-.5)*2.,e=(R*(tip+(1.-tip)*pow(1.-a,.68))-rho)*dm*.86,t=clamp(rho/R,0.,1.);
  float m=smoothstep(-px*.5,px,e),ed=hair(e,.055),mid=hair((1.-a)*rho*dm*TAU/n*.5,.03)*m*(1.-t);
  vec3 c=mix(cr,ct,smoothstep(.2,.95,t));
  return vec4(c*m*(.14+.46*t*t+.14*(1.-a))*fill+mix(ct,WH,.2)*ed*1.15+c*mid*.6,m*.66*fill);
}
// everything that lies flat: rails, half-step scales, echo ring, spine, wash, gold scallops
vec4 floorOf(float open,float rays){
  float gold=v3.z,p=v3.w,n=v2.x,io=inner(),u0=io/dm;
  float line=hair(d,.075+.035*p),l2=hair(d-io,.05)*smoothstep(.5,1.2,dm);
  vec3 col=tc*(line*1.35+l2*(.8+.4*gold));float in1=smoothstep(-.05,.2,d);
  col+=mix(tc,cB,smoothstep(0.,.6,u))*in1*(.03+.05*exp(-u*4.));
  vec4 b=row(n,.5,u0,v3.x*.6,mix(tc,cB,.35),cB,.6);col=col*(1.-b.a*.6)+b.rgb*.8;
  if(p>.45||gold>.5){vec4 c=row(n*2.,.0,u0,v3.x*.27,tc,mix(tc,cB,.5),.45);col=col*(1.-c.a*.6)+c.rgb*.75;}
  float ring=(hair((u-.6)*dm,.05)+.6*hair((u-.665)*dm,.035))*smoothstep(.9,1.6,dm)*smoothstep(.2,.7,seam);
  float sp=(exp(-seam*seam*14.)+.22*smoothstep(.95,.3,seam)*pow(.5+.5*cos(ph*n*2.*TAU),3.))*smoothstep(.28,.5,u)*smoothstep(.36,.6,rq);
  col+=cB*ring*.95+mix(cB,cH,.5)*sp*.8;
  float cor=smoothstep(.5,1.,p)*.8+gold;
  if(d<0.&&cor>0.){ // scallops and rays outside the line: only strong or perfect loops earn them
    float nn=n*(n<13.?2.:1.),c=fract(ph*nn)-.5,alt=mod(floor(ph*nn),2.)<.5?1.:.6,L=(.35+.45*p+.5*gold)*alt,e=-d-.16,ta=1.-e/L;
    float cw=v8.x/nn,sdl=.47*sqrt(max(ta,0.))-abs(c),ray=step(0.,ta)*smoothstep(0.,.08,e)*(exp(-pow(sdl*cw/(.07+px*.6),2.))+.18*smoothstep(0.,.05,sdl)*(1.-ta));
    float tip=smoothstep(.1+px,.05,length(vec2(c*cw,e-L*.96)))*step(.7,alt);col+=(tc*ray*.7+mix(tc,WH,.4)*tip*1.3)*cor*rays;}
  return vec4(col*open,in1*open);
}
vec4 layerOf(float k,float pop){
  float gold=v3.z,p=v3.w,n=v2.x,hn=v8.y,u0=inner()/dm;
  if(k<1.5){ // the main petals, and a bud at every tip
    vec4 c=row(n,0.,u0,v3.x,tc,cA,1.);
    float cw=v8.x/n*max(1.-u,.15),c0=fract(ph*n+v2.w*.7)-.5,bd=length(vec2(c0*cw,(u-(u0+v3.x*1.13))*dm)),br=.06+.03*p+.02*min(dm*.3,1.);
    float bead=smoothstep(br+px,br-px*.3,bd)*smoothstep(.35,.8,seam);return vec4(c.rgb+mix(cA,WH,.35)*bead*1.2,max(c.a,bead*.6));}
  if(k<2.5){vec4 c=rosette(hn+gold*4.,0.,.42*RS,.42+.2*gold,mix(cB,cA,gold),mix(cA,cB,gold),pop,1.+.5*gold);
    if(p>.5||gold>.5){vec4 b=rosette((hn+gold*4.)*(2.-gold),.5,.55*mix(RS,1.75,gold),.62,mix(cB,cA,gold),cB,pop,.55+.8*gold);c=c+b*(1.-c.a);}return c;}
  if(k<3.5){vec4 c=rosette(hn,.5,.27*RS,.4,cA,cH,pop,1.1+.3*gold);if(gold>.5){vec4 b=rosette(hn,0.,.3,.4,cA,cH,pop,1.5);c=b+c*(1.-b.a);}return c;}
  // crown of sparks, for the ones with skill in them
  float rho=rq/max(pop,1e-3),a=fract(th*hn*2.)-.5,b=length(vec2(a*rho*TAU/(hn*2.),rho-.5*mix(1.,1.3,gold)))*dm;float br=.075+.03*gold;return vec4(mix(cH,WH,.4)*smoothstep(br+px,br-px*.3,b)*1.8,0.);
}
vec3 core(float pop){float rho=rq/max(pop,1e-3);return mix(cH,WH,.45)*(smoothstep(.1,.05,rho)*.9+exp(-rho*rho*90.)*.8);}
`;

const LIVE_VS = HEAD + LIB + ATTR + TILE + `
out vec2 vE; // age, lift
void main(){
  ${PASS}
  float k=i1.w,age=time-i1.z,dm=i6.w;vec2 l=aG*2.-1.;vL=l;vec2 w=i0.xy+l*i0.zw;vW=w;
  vec4 s=loopLod(l,i1.xy);float u=clamp(s.z/dm,0.,1.),rq=length(w-i4.yz)/dm;
  float up=backOut((age-${POP}-.02*k)/(.33+.1*i3.w)),lie=1.-.86*cubIO((age-1.05-.5*i3.z)/(.55+.25*i3.w));
  float H=sqrt(min(dm,5.))*(.7+.55*i3.w+.25*i3.z)*up*step(${POP},age)*lie;
  float y=.03+.004*k;
  if(k>.5&&k<1.5)y+=H*.42*smoothstep(0.,.55,u)*(.6+.8*u);
  else if(k<2.5)y+=step(1.5,k)*H*(.42+.9*rq*rq);
  else if(k<3.5)y+=H*(.84+1.3*rq*rq);
  else y+=H*1.5;
  gl_Position=uVP*vec4(w.x,y,w.y,1.);gl_Position.z-=.0004*gl_Position.w*step(k,.5);
  vE=vec2(age,up);
}`;
const LIVE_FS = HEAD + LIB + MANDALA + TILE + `
in vec2 vE; uniform sampler2D uNoise; out vec4 o;
void main(){
  ctx(loopAt(vL,v1.xy),1.);
  float k=v1.w,T=vE.x,p=v3.w,gold=v3.z,calm=1.-.6*uMisc.w,inside=smoothstep(-.05,.06,d);
  float flash=exp(-T/.09),hush=smoothstep(0.,.06,T)*(1.-smoothstep(.34,.62,T));
  float uf=cubOut((T-.08)/.54),ag=T-(.08+.54*(1.-pow(1.-u,1./3.))),rev=smoothstep(0.,.05,ag),hot=exp(-max(ag,0.)/.2)*rev;
  float on=step(${POP},T),pop=backOut((T-${POP})/.4)*on,ph_=exp(-max(T-${POP},0.)/.28)*on,ex=clamp((T-${POP})/${EXHALE},0.,1.);
  float dr=dm-(dm+v8.w)*(1.-(1.-ex)*(1.-ex)),exr=hair(d-dr,.13+.3*ex)*pow(1.-ex,1.5)*on*smoothstep(-v8.w,-v8.w*.5,d);
  float settle=mix(1.,.62,cubIO((T-.85)/.65))*(1.+.05*sin(max(T-1.5,0.)*1.3+v5.w*9.)),fade=1.-smoothstep(.1,1.1,T-v7.w);
  float amp=(1.7+.45*p+.3*gold)*settle;vec4 c;
  if(k<.5){
    c=floorOf(1.,on*backOut((T-${POP}-.2)/.4));
    c.rgb=mix(c.rgb,WH*lum(c.rgb)*1.2+c.rgb*.4,hot*.5)*(1.+2.*hot*calm)*rev;
    float io=inner(),rail=hair(d,.08)+.7*hair(d-io,.05);
    c.rgb+=mix(tc,WH,.6)*rail*flash*5.*calm+tc*hair(d,.075)*(1.-rev)*1.2;
    float fr=hair((u-uf)*dm,.09+.22*uf)*inside*step(.08,T)*(1.-smoothstep(.56,.7,T));
    c.rgb+=mix(tc,WH,.5)*fr*2.2*calm;
    float grain=.6+.8*texture(uNoise,vW*.7).a;
    c.rgb+=(c.rgb*1.6+mix(tc,WH,.08)*(d<0.?1.5*grain:.3))*exr*calm*(1.+p);
    c.a=max(inside*max(hush*.55,rev*.42*smoothstep(0.,.2,u+.1)),0.);
  }else{
    c=layerOf(k,k<1.5?1.:pop);
    if(k<1.5){c.rgb=mix(c.rgb,WH*lum(c.rgb)*1.2+c.rgb*.4,hot*.45)*(1.+1.8*hot*calm);c*=rev*inside;c.rgb*=1.+1.3*exr*calm;}
    else{c.rgb*=(1.+1.1*ph_*calm);c*=on;if(k>2.5&&k<3.5)c.rgb+=(core(pop)*(1.+ph_)+WH*exp(-rq*rq*11.)*ph_*1.1*calm)*on;}
  }
  o=vec4(c.rgb*amp,c.a)*fade;
  if(o.a<.004&&lum(o.rgb)<.003)discard;
}`;

const BAKE_VS = HEAD + LIB + ATTR + TILE + `
void main(){${PASS} vec2 l=aG*2.-1.;vL=l;vW=i0.xy+l*i0.zw;gl_Position=vec4(muv(vW)*2.-1.,0.,1.);}`;
const BAKE_FS = HEAD + LIB + MANDALA + TILE + `
uniform vec2 uStep; out vec4 o; // share of this step, 1 = write the floor mask instead
void main(){
  ctx(loopAt(vL,v1.xy),0.);
  if(uStep.y>0.){o=vec4(0.,0.,0.,smoothstep(-.1,.35,d)*uStep.x);return;}
  vec4 c=floorOf(1.,1.);
  for(float k=1.;k<4.5;k++){if(k>3.5&&v3.w<.6&&v3.z<.5)break;vec4 l=layerOf(k,1.);if(k<1.5)l*=smoothstep(-.05,.06,d);c=vec4(l.rgb+c.rgb*(1.-l.a),max(c.a,l.a));}
  c.rgb+=core(1.)*.8;
  float m=max(c.r,max(c.g,c.b)),L=lum(c.rgb);c.rgb=max(mix(vec3(L),c.rgb,1.22),0.);c.g*=1.-.2*v3.z;c.rgb*=(.74+.14*v3.w+.1*v3.z)*min(1.,1.5/max(m,1e-3)); // back to plain hue: white is for live light
  float a=min(max(c.a*.9,hair(d,.1)*.7),.9),st=1.-pow(1.-a,uStep.x);
  o=vec4(c.rgb*(a>.02?st/a:uStep.x),st);
}`;
// soft contribution to the frame light map
const GLOW_FS = HEAD + LIB + MANDALA + TILE + `
out vec4 o;
void main(){if(v1.w>.5)discard;ctx(loopAt(vL,v1.xy),1.);float T=time-v1.z,in1=smoothstep(-.3,.5,d),calm=1.-.5*uMisc.w,on=step(${POP},T),since=max(T-${POP},0.);
 float ag=T-(.08+.54*(1.-pow(1.-u,1./3.))),rev=smoothstep(0.,.05,ag),out_=1.-smoothstep(.1,1.1,T-v7.w),set=mix(1.,.6,cubIO((T-.85)/.65));
 float ex=clamp(since/${EXHALE},0.,1.),dr=dm-(dm+v8.w)*(1.-(1.-ex)*(1.-ex));
 vec3 c=mix(mix(tc,cA,smoothstep(.05,.45,u)),cB,smoothstep(.4,.9,u))*in1*rev*set*(.55+1.3*exp(-max(ag,0.)*5.)*calm+.9*exp(-since*3.)*on*calm);
 c+=tc*exp(-d*d*3.)*(1.2+3.*exp(-T/.12)*calm)*set*1.1;
 c+=mix(tc,WH,.3)*exp(-pow((d-dr)/(.4+.5*ex),2.))*pow(1.-ex,1.5)*on*1.3*calm;
 o=vec4(c*out_,0.);}`;

const WALL_VS = HEAD + LIB + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; // x z s side | birth radius heat power+gold*2
out vec4 vP; flat out vec2 vG; out float vH;
void main(){float age=time-aQ.x,gold=step(1.5,aQ.w),p=aQ.w-gold*2.,t=max(age-${POP},0.);
 float up=smoothstep(0.,.22,t);float h=(.55+min(aQ.y*.16,1.5))*(.6+.95*p+.8*gold)*(.12*exp(-age*6.)+up*(.55+.7*exp(-t*2.4)))*(.75+.35*sin(aP.z*39.+aQ.x*3.)*sin(aP.z*17.+age*2.));
 vP=vec4(aP.z,aP.w,t,age);vG=vec2(aQ.y,gold);vH=aQ.z;gl_Position=uVP*vec4(aP.x,.03+aP.w*h,aP.y,1.);}`;
const WALL_FS = HEAD + LIB + `
uniform sampler2D uNoise; in vec4 vP; flat in vec2 vG; in float vH; out vec4 o;
void main(){float age=vP.w,t=vP.z;float st=texture(uNoise,vec2(vP.x*vG.x*.42,age*.13)).a*texture(uNoise,vec2(vP.x*vG.x*1.3,.3-age*.2)).b;st=smoothstep(.1,.5,st);
 float iy=clamp(1.-vP.y,0.,1.);float a=pow(iy,2.2)*(.2+1.1*st)*(exp(-age*9.)+step(1e-4,t)*exp(-t*(2.3-.7*vG.y)))*(1.-.4*uMisc.w);
 vec3 c=mix(trailCol(vH),vec3(1.,.78,.36),vG.y*.7);o=vec4(mix(c,vec3(1.,.92,.8),.1)*a*1.35,0.);}`;

const MAP_FS = merge(HEAD, [BAKE_FS, GLOW_FS], [LIB, MANDALA, TILE]);

export class Blooms {
  constructor(r) {
    this.r = r; const gl = r.gl; this.live = []; this.log = []; this.beds = []; this.slot = 0;
    this.pLive = r.prog('bloom', LIVE_VS, LIVE_FS); const m = r.prog('bloomMap', BAKE_VS, MAP_FS); this.pBake = new Pick(m, 0); this.pGlow = new Pick(m, 1);
    this.pWall = r.prog('wall', WALL_VS, WALL_FS);
    this.atlas = tex(gl, N * TILES, N * TILES, { i: gl.RGBA16F });
    const g = new Float32Array((GRID + 1) ** 2 * 2), ix = new Uint16Array(GRID * GRID * 6); let o = 0;
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) { g[o++] = i / GRID; g[o++] = j / GRID; }
    o = 0; for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i, b = a + 1, c = a + GRID + 1, d = c + 1; ix[o++] = a; ix[o++] = b; ix[o++] = c; ix[o++] = b; ix[o++] = d; ix[o++] = c; }
    this.data = new Float32Array(MAXLIVE * LAYERS * STRIDE); this.count = ix.length;
    const vb = buffer(gl, g), q = buffer(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    this.ib = buffer(gl, this.data, gl.DYNAMIC_DRAW);
    const mk = (v, elems) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, v); attr(gl, 0, 2, 8, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); for (let i = 0; i < NA; i++) attr(gl, i + 1, 4, STRIDE * 4, i * 16, 1); if (elems) buffer(gl, ix, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return a; };
    this.vao = mk(vb, true); this.quad = mk(q, false);
    this.one = new Float32Array(STRIDE); this.oneB = buffer(gl, this.one, gl.DYNAMIC_DRAW);
    this.oneVao = gl.createVertexArray(); gl.bindVertexArray(this.oneVao); gl.bindBuffer(gl.ARRAY_BUFFER, q); attr(gl, 0, 2, 8, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.oneB); for (let i = 0; i < NA; i++) attr(gl, i + 1, 4, STRIDE * 4, i * 16, 1);
    this.wv = new Float32Array((M + 1) * 2 * 8); this.wb = buffer(gl, MAXLIVE * this.wv.byteLength, gl.DYNAMIC_DRAW);
    this.wVao = gl.createVertexArray(); gl.bindVertexArray(this.wVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.wb); attr(gl, 0, 4, 32, 0); attr(gl, 1, 4, 32, 16); gl.bindVertexArray(null);
    this.n = 0;
  }
  clear() { this.live.length = 0; this.log.length = 0; this.beds.length = 0; }
  // the first bed of a night is always the warm rose and gold pair
  // neighbours never share a dominant colour if it can be helped: the lot becomes a quilt
  pick(x, z, R, rnd, fixed) {
    const pool = this.r.pool; let best = 0, bs = 1e9; if (!this.beds.length) bs = -1e9; const o = Math.floor(rnd() * PAIRS.length);
    if (fixed >= 0 && fixed < PAIRS.length) best = fixed | 0; else for (let i = 0; i < PAIRS.length; i++) { const pi = (i + o) % PAIRS.length, p = PAIRS[pi], c = pool[p[0]]; let s = rnd() * 0.12; for (const b of this.beds) { const gap = Math.hypot(b.x - x, b.z - z) - b.R - R; if (gap > 9) continue; const q = pool[b.p]; s += Math.max(0, 1 - Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]) / 0.9) * (gap < 2 ? 1 : 0.35); } if (s < bs) { bs = s; best = pi; } }
    this.beds.push({ x, z, R, p: PAIRS[best][0] }); if (this.beds.length > 160) this.beds.shift(); return best;
  }
  // b as in the contract; returns the solved loop (for flower placement)
  add(b, now, instant = false) {
    const gl = this.r.gl, heat = Math.min(1, Math.max(0, b.heat || 0)), rs = resample(b.poly, b.ox, b.oz, b.heats, heat), radius = b.radius || Math.sqrt(rs.area / Math.PI), gold = b.gold ? 1 : 0;
    const pw = Math.min(1, Math.max(b.power ?? 0.4, 0)), margin = Math.min(3.4, Math.max(1.2, 0.42 * radius)) + 0.4 * gold;
    const sol = solve(rs.pts, rs.heats, margin), dm = sol.dmax, round = Math.min(1, 12.566 * rs.area / (rs.len * rs.len));
    const slot = this.slot = (this.slot + 1) % (TILES * TILES), tu = slot % TILES, tv = (slot / TILES) | 0;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, tu * N, tv * N, N, N, gl.RGBA, gl.FLOAT, sol.data);
    const sp = specIdx(b.species), st = STYLE[SPECIES[sp]], rnd = rng(b.seed || 0.37), pool = this.r.pool;
    let n = Math.min(44, Math.max(8, 1.9 * rs.len / dm)) * st[0] * (1 + 0.6 * Math.min(1, Math.max(0, (radius - 4.5) / 6))); n = Math.max(7, Math.round(n)); if (gold) n = Math.max(12, 4 * Math.round(n / 4));
    const hn = Math.max(gold ? 8 : 5, Math.min(12, [6, 5, 10, 6, 5, 7][sp] + (radius > 5 ? 2 : 0))), K = 3 + (pw > 0.6 || gold ? 1 : 0);
    // three colours a bloom, drawn from a pool of six so neighbours differ; the palest flower colour is kept for hearts
    const pr = this.pick(sol.pole[0], sol.pole[1], radius, rnd, b.pair), [p0, p1] = PAIRS[pr], cols = [pool[p0], pool[p1], this.r.pal.fl[3]];
    if (gold) { cols[0] = pool[0].map((v, i) => v * 0.8 + [1, 0.2, 0.05][i] * 0.2); cols[1] = [1, 0.56, 0.09]; cols[2] = [1, 0.78, 0.38]; }
    const o = new Float32Array(STRIDE), tw = st[3] * (rnd() < 0.5 ? -1 : 1) + (rnd() < 0.3 && sp !== 5 ? 0.35 : 0);
    o.set([sol.cx, sol.cz, sol.hx, sol.hz, tu, tv, now, 0, n, st[1], st[2], tw, st[4], round, gold, pw, radius, sol.pole[0], sol.pole[1], sp]);
    o.set(cols[0], 20); o[23] = b.seed || 0.37; o.set(cols[1], 24); o[27] = dm; o.set(cols[2], 28); o[31] = 1.75 + pw * 0.5 + gold * 0.7; o[32] = rs.len; o[33] = hn; o[34] = Math.atan2(rs.pts[1] - sol.pole[1], rs.pts[0] - sol.pole[0]); o[35] = margin;
    const L = { o, K, birth: now, settle: o[31], baked: 0, slot, wall: this.live.length, sol: { x0: sol.x0, z0: sol.z0, ex: sol.ex, ez: sol.ez, dmax: dm, pole: sol.pole, margin, power: pw }, D: null };
    if (!instant) { L.D = new Float32Array(N * N); for (let i = 0; i < N * N; i++) L.D[i] = sol.data[4 * i + 2]; }
    if (this.log.length < 400) this.log.push({ poly: rs.pts, heats: rs.heats, radius, heat, seed: b.seed, species: b.species, gold: !!b.gold, power: pw, pair: pr });
    if (instant) { this.bake(L, 1, 1); return { sol, L, n, hn, cols, pair: pr }; }
    if (this.live.length >= MAXLIVE) { const old = this.live.shift(); this.bake(old, 1, 1); }
    const used = new Set(this.live.map(l => l.wall)); let w = 0; while (used.has(w)) w++; L.wall = w;
    const v = this.wv; for (let i = 0; i <= M; i++) { const k = i % M; for (let s = 0; s < 2; s++) { const q = (i * 2 + s) * 8; v[q] = rs.pts[2 * k]; v[q + 1] = rs.pts[2 * k + 1]; v[q + 2] = i / M; v[q + 3] = s; v[q + 4] = now; v[q + 5] = radius; v[q + 6] = rs.heats[k]; v[q + 7] = pw * 0.999 + gold * 2; } }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wb); gl.bufferSubData(gl.ARRAY_BUFFER, w * v.byteLength, v);
    this.live.push(L); return { sol, L, n, hn, cols, pair: pr };
  }
  // step = share of colour laid down now, mask = how much of the dark floor is in place after this step
  bake(L, step, mask = 1) {
    if (!this.pBake.ok) return;
    const r = this.r, gl = r.gl; this.one.set(L.o); gl.bindBuffer(gl.ARRAY_BUFFER, this.oneB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.one);
    const u = this.pBake.use(); r.bindTex(8, this.atlas); gl.uniform2f(u.uStep, step, 0);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.oneVao);
    r.eachCanvas(() => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1));
    if (!r.snow) { gl.uniform2f(u.uStep, mask, 1); gl.colorMask(false, false, false, true); gl.blendEquation(gl.MAX); r.eachCanvas(() => gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1)); gl.blendEquation(gl.FUNC_ADD); gl.colorMask(true, true, true, true); }
  }
  update(now) {
    const d = this.data; let n = 0; const live = this.live, busy = live.length > 12;
    for (let i = live.length - 1; i >= 0; i--) { const L = live[i], a = now - L.birth - L.settle; const want = Math.min(8, Math.max(0, Math.ceil(a * 8))); while (L.baked < want) { L.baked++; this.bake(L, 1 / 8, L.baked / 8); } if (a > 1.15) live.splice(i, 1); }
    for (const L of live) for (let k = 0; k <= L.K; k++) { if (busy && k > 3) break; if (k && now - L.birth > L.settle + 1) break; d.set(L.o, n * STRIDE); d[n * STRIDE + 7] = k; n++; }
    this.n = n;
    if (n) { const gl = this.r.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * STRIDE); }
  }
  drawGlow() { if (!this.n || !this.pGlow.ok) return; const r = this.r, gl = r.gl; this.pGlow.use(); r.bindTex(8, this.atlas); gl.bindVertexArray(this.quad); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); r.stats.drawCalls++; }
  draw() {
    if (!this.n || !this.pLive.ok) return; const r = this.r, gl = r.gl;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.pLive.use(); r.bindTex(8, this.atlas);
    gl.bindVertexArray(this.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, this.n); r.stats.drawCalls++;
    this.drawWalls();
  }
  drawWalls() {
    if (!this.pWall.ok) return;
    const r = this.r, gl = r.gl; let any = false;
    for (const L of this.live) if (r.time - L.birth < 3) { if (!any) { any = true; gl.blendFunc(gl.ONE, gl.ONE); this.pWall.use(); gl.bindVertexArray(this.wVao); } gl.drawArrays(gl.TRIANGLE_STRIP, L.wall * (M + 1) * 2, (M + 1) * 2); r.stats.drawCalls++; }
  }
}
