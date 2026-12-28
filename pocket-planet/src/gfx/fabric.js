// The sky: six fabrics baked to a texture (with embroidered stars), then composited with the planet's soft shadow and felt halo.
import { program, target, FULL_VS, rng } from './gl.js';
import { M } from './sprites.js';
export const MARGIN = 56;
const FABRIC = `out vec4 o; uniform vec2 uSize; uniform float uDpr; uniform int uSky; uniform vec3 uBase; uniform vec3 uDeep; uniform vec3 uAlt; uniform sampler2D uNoise; uniform float uShade;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return r; }
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
// matted fibres: layered short strokes in wandering directions
float fibres(vec2 p,float len,float sc){ float r=0.; float w=(fbm(p*.02)-.5)*2.6; for(int i=0;i<5;i++){ vec2 q=R(float(i)*.63+w+float(i*i)*.21)*p*sc+float(i)*31.7; q.x+=(vn(q*.12)-.5)*7.; r+=smoothstep(.45,1.,vn(vec2(q.x*1.05,q.y*len)))*(.6+.4*vn(q*.05)); } return r/2.1; }
float lint(vec2 p){ float r=0.; for(int i=0;i<2;i++){ vec2 g=p/ (46.+float(i)*21.)+float(i)*9.; vec2 c=floor(g),f=fract(g)-.5; float h=h2(c+3.); f+=(vec2(h2(c+1.),h2(c+2.))-.5)*.6; f=R(h*6.28)*f; f.y+=.16*sin(f.x*9.+h*20.)*(h-.3); float l=smoothstep(.014,.004,abs(f.y))*smoothstep(.20+.12*h,.1,abs(f.x)); r+=l*step(.45,h); } return r; }
float sdBox(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
// a sewn-on piece: soft shadow on the cloth, felt fill darker at its edge, running stitch just inside
vec3 sewn(vec3 col,float d,vec3 pc,float dash,vec3 st){ col*=1.-.46*smoothstep(9.,-1.,d); col=mix(col,pc*(1.-.22*smoothstep(-6.,0.,d)),smoothstep(.8,-.8,d)); return mix(col,st,smoothstep(1.4,.7,abs(d+6.))*dash*.92); }
void main(){
  vec2 p=vec2(gl_FragCoord.x,uSize.y*uDpr-gl_FragCoord.y)/uDpr; vec2 u=p/uSize; vec3 col=uBase; float hgt=0.; float grain=vn(p*2.1)-.5; float mot=fbm(p*.006+float(uSky)*13.)-.48; float mot2=fbm(p*.028+4.)-.48;
  float fb=fibres(p,.13,.85);
  if(uSky==0){ // milled wool felt
    float fine=fibres(p+90.,.18,1.55); vec2 wv=p/3.6; float weave=(sin(wv.x*3.1416+vn(p*.05)*2.)*sin(wv.y*3.1416+vn(p*.06+3.)*2.));
    col=mix(col,uAlt,mot*.85+mot2*.35); col*=1.+(fb-.42)*.38+(fine-.42)*.30+weave*.075+grain*.12; col=mix(col,uAlt*1.55,lint(p)*.13);
  } else if(uSky==1){ // corduroy
    float x=p.x+ (vn(vec2(p.x*.02,p.y*.012))-.5)*5.; float per=15.; float w=fract(x/per); float c=(w-.5)*2.; float prof=sqrt(max(0.,1.-c*c*.96)); float groove=smoothstep(.98,.70,abs(c));
    float nap=vn(vec2(p.x*1.1,p.y*.42))-.5; float nap2=vn(p*vec2(.9,.20)+floor(x/per)*17.)-.5; float side=-c*.36*groove;
    col=mix(uDeep*.75,mix(uBase,uAlt,.18+mot*.9),groove*(.35+.65*prof)); col*=1.+side+nap*.24+nap2*.26+grain*.12; col=mix(col,uAlt*1.35,lint(p+40.)*.09);
  } else if(uSky==2){ // herringbone tweed
    vec2 q=p+(vec2(vn(p*.03),vn(p*.03+9.))-.5)*3.; float cw=30.; float ci=floor(q.x/cw); float sg=mod(ci,2.)*2.-1.; float d=(q.y+sg*(fract(q.x/cw)-.5)*cw)/7.; float k=floor(d); float y=abs(fract(d)-.5)*2.; float strand=smoothstep(.95,.35,y);
    float yarn=h2(vec2(k,ci)); vec3 a=mix(uBase,uAlt,.35+yarn*.5), b=mix(uBase,uDeep,.62); col=mix(b,a,strand*(.55+.3*vn(p*vec2(.5,.5)))); col*=1.+(fb-.42)*.42+grain*.22+mot*.35;
    vec2 g=p/11.; vec2 c=floor(g); float h=h2(c+31.); vec2 f=(fract(g)-.5-(vec2(h2(c+5.),h2(c+6.))-.5)*.6); f=R(h*40.)*f; float nub=smoothstep(.22,.08,length(f*vec2(.65,1.3))+ (vn(p*.9)-.5)*.16)*step(.90,h);
    vec3 nc=h>.98?vec3(.86,.72,.46):h>.955?vec3(.72,.38,.24):h>.93?vec3(.78,.78,.62):vec3(.30,.50,.42); col=mix(col,nc*(.72+.4*vn(p*1.3)),nub*.62);
  } else if(uSky==3){ // brushed flannel plaid
    float P=148.; vec2 q=p+(vec2(vn(p*.018),vn(p*.018+5.))-.5)*7.; vec2 g=fract(q/P); vec2 bd=smoothstep(.0,.012,g)*smoothstep(.40,.388,g); vec2 g2=abs(g-.70); vec2 ln=smoothstep(.013,.007,g2); vec2 g3=abs(g-.20); vec2 l3=smoothstep(.022,.016,g3);
    float tw=.5+.5*sin((p.x+p.y)*1.55); float tw2=1.-tw; float dark=bd.x*mix(.62,1.,tw)+bd.y*mix(.62,1.,tw2); col=mix(uBase,uAlt,.16+mot*.5); col=mix(col,uDeep*1.15,dark*.36); col=mix(col,vec3(.88,.66,.42),(ln.x*tw+ln.y*tw2)*.40); col=mix(col,vec3(.16,.22,.22),(l3.x*tw+l3.y*tw2)*.5);
    col*=1.+(tw-.5)*.14+(fb-.42)*.34+grain*.18; col=mix(col,uAlt*1.5,lint(p)*.11);
  } else if(uSky==4){ // quilted cotton snow
    float P=118.; vec2 q=p+(vec2(vn(p*.012),vn(p*.012+5.))-.5)*9.; vec2 r=vec2(q.x+q.y,q.x-q.y)*.7071/P*1.; vec2 f=fract(r)-.5; vec2 a=.5-abs(f); float ed=min(a.x,a.y); float puff=1.-exp(-ed*7.5);
    vec2 gr=vec2(f.x*pow(abs(f.x)*2.,3.),f.y*pow(abs(f.y)*2.,3.))*2.; vec2 n=vec2(gr.x+gr.y,gr.x-gr.y); float lit=dot(n,vec2(-.7,-.7)); 
    float pk=0.; { float al=(a.x<a.y?r.y:r.x)*P; pk=sin(al*.55+vn(vec2(al*.1,3.))*6.)*exp(-ed*13.); }
    col=mix(uBase,uAlt,.30+mot*.6); col*=.80+.24*puff+lit*.17+pk*.055; vec2 wv=p*1.9; col*=1.+.045*sin(wv.x)*sin(wv.y)+grain*.05+(fb-.42)*.10;
    float sl=(a.x<a.y?r.y:r.x)*P; float st=smoothstep(.34,.30,abs(fract(sl/9.)-.5)); float ln=smoothstep(1.7,.9,abs(ed)*P); col=mix(col,uDeep*.86,smoothstep(3.4,.5,abs(ed*P-.0))*.42); col=mix(col,vec3(1.,.98,.93),ln*st*.85);
    vec2 g=fract(r*4.)-.5; float dot_=smoothstep(.10,.075,length(g))*smoothstep(.06,.2,ed); col=mix(col,uDeep*1.15,dot_*.20);
  } else { // ink velvet
    float dir=fbm(p*vec2(.0045,.0075)+2.+ .9*fbm(p*.004)); float sheen=smoothstep(.36,.62,dir)-smoothstep(.62,.74,dir)*.75; float nap=fibres(p,.30,1.5)-.42; col=mix(uDeep*1.2,uBase,.80+mot*.5); col=mix(col,uAlt,sheen*.42); col*=1.+nap*.36+grain*.20;
  }
  // each drawer's notions, sewn on at the edges
  float M=56.; vec2 S=uSize-2.*M; float k=clamp(min(S.x,S.y)/390.,1.,1.5); vec3 cream=vec3(.97,.91,.78);
  if(uSky==1){ // bunting on a cord along the very top, clear of the title, and a grosgrain ribbon down the selvedge
    float xr=M+21.*k+(vn(vec2(p.y*.012,7.))-.5)*5.; float d=abs(p.x-xr)-12.*k; vec3 rc=vec3(.90,.67,.30)*(.88+.10*sin(p.y*2.4)+grain*.12); rc=mix(rc,vec3(.30,.50,.50)*(.9+.1*sin(p.y*2.4)),smoothstep(4.*k,3.*k,abs(p.x-xr)));
    col=sewn(col,d,rc,step(.45,fract(p.y/9.)),cream);
    float sag=20.*k*4., t=(p.x-M)/S.x, y0=M+3.+sag*t*(1.-t); float fw=36.*k, id=floor(p.x/fw), xc=(id+.5)*fw, tc=(xc-M)/S.x, yc=M+3.+sag*tc*(1.-tc);
    vec2 q=vec2(p.x-xc,p.y-yc); float fh=30.*k; d=max(-q.y,(abs(q.x)-14.*k*(1.-q.y/fh))*.9); float m4=mod(id,4.); vec3 fc=m4<1.?vec3(.85,.64,.28):m4<2.?vec3(.34,.58,.56):m4<3.?vec3(.93,.84,.70):vec3(.88,.52,.54);
    fc*=.82*(1.+(fb-.42)*.34+grain*.16); col=sewn(col,d,fc,step(.4,fract((q.x+q.y)/7.)),cream*vec3(1.,.98,.9)); col=mix(col,cream*.93,smoothstep(1.6,.7,abs(p.y-y0))*(.55+.45*step(.3,fract(p.x/5.))));
  } else if(uSky==2){ // a suede elbow patch, whip-stitched
    vec2 c=vec2(uSize.x-M-2.,M+S.y*.665); vec2 q=R(.22)*(p-c); vec2 rad=vec2(58.,82.)*k; float d=(length(q/rad)-1.)*rad.x; vec3 pc=vec3(.64,.43,.26)*(.86+(fb-.42)*.5+grain*.22+mot2*.6);
    col=sewn(col,d,pc,step(.42,fract(atan(q.y,q.x)*9.)),cream);
  } else if(uSky==3){ // a wool patch in blanket stitch, and a darn
    vec2 c=vec2(M+12.,M+S.y*.655); vec2 q=R(-.16)*(p-c); vec2 hb=vec2(46.,52.)*k; float d=sdBox(q,hb,7.); vec3 pc=vec3(.24,.41,.44)*(.9+.14*sin(q.x*1.7)*sin(q.y*1.7)+(fb-.42)*.4);
    float tt=abs(q.x)/hb.x>abs(q.y)/hb.y?q.y:q.x; col=sewn(col,d,pc,step(.4,fract(tt/9.)),cream);
    vec2 c2=vec2(uSize.x-M-40.*k,M+S.y*.60); vec2 q2=R(.12)*(p-c2); float dm=sdBox(q2,vec2(21.,25.)*k,3.)+(vn(p*.4)-.5)*5.; vec2 g=fract(q2/5.5)-.5; vec2 gi=floor(q2/5.5); float ov=mod(gi.x+gi.y,2.);
    float lx=smoothstep(.34,.2,abs(g.x)), ly=smoothstep(.34,.2,abs(g.y)); vec3 dc=mix(vec3(.95,.84,.62),vec3(.78,.60,.40),(lx>ly?ov:1.-ov)*.55); col=mix(col,dc*(.9+grain*.3),max(lx,ly)*smoothstep(1.,-1.,dm)*.85);
  } else if(uSky==4){ // a lost red mitten
    float mk=k*1.4; vec2 c=vec2(M+38.*k,M+S.y*.645); vec2 q=R(.28)*(p-c)/mk; float d=min(sdBox(q,vec2(19.,25.),15.),length(q-vec2(-21.,4.))-9.); d=min(d,sdBox(q-vec2(0.,30.),vec2(20.,7.),3.));
    vec3 pc=q.y>23.?vec3(.96,.93,.86)*(.9+.1*sin(q.x*1.6)):vec3(.78,.36,.30)*(.9+(fb-.42)*.4+.06*sin(q.y*1.5)); col=sewn(col,d*mk,pc,step(.42,fract(atan(q.y,q.x)*7.)),vec3(1.,.97,.92));
  } else if(uSky==5){ // a gold satin-stitch crescent and two rings of a star map
    vec3 gold=vec3(.96,.76,.34); vec2 cc=vec2(uSize.x-M+30.,M+S.y*.72); vec2 w=p-cc; float rr=length(w), an=atan(w.y,w.x); for(int i=0;i<2;i++){ float r0=(112.+float(i)*46.)*k; col=mix(col,gold,smoothstep(1.2,.5,abs(rr-r0))*step(.45,fract(an*r0/9.))*.42); }
    vec2 c=vec2(M+S.x*.20,M+S.y*.145); vec2 q=(p-c)/k; float d=max(length(q)-30.,-(length(q-vec2(12.,-7.))-26.)); float hat=.80+.24*sin((q.x*.9+q.y*.45)*2.6)+grain*.2;
    col*=1.-.5*smoothstep(7.,-1.,d*k); col=mix(col,gold*hat*(1.-.3*smoothstep(-4.,0.,d)),smoothstep(.8,-.8,d*k));
  }
  o=vec4(pow(max(col,0.),vec3(1.)),1.);
}`;
const COMP_VS = `uniform vec2 uRes; out vec2 s; void main(){ vec2 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); s=vec2(v.x,1.-v.y)*uRes; gl_Position=vec4(v*2.-1.,0.,1.); }`;
const COMP = `in vec2 s; out vec4 o; uniform sampler2D uTex; uniform sampler2D uPl; uniform sampler2D uNoise; uniform vec2 uRes; uniform vec2 uSize; uniform vec2 uOff; uniform vec4 uI; uniform vec2 uT; uniform vec4 uP; /*R,spin,show,shade*/ uniform vec3 uHalo; uniform vec3 uShCol; uniform vec3 uCorner; uniform vec3 uLamp; uniform vec2 uC;
float srf(float a){ vec2 t=texture(uPl,vec2(a/6.28318531,.25)).rg; return t.x+t.y; }
void main(){
  vec2 uv=(s+uOff)/uSize; uv.y=1.-uv.y; vec3 col=texture(uTex,uv).rgb;
  // a desk lamp over the cloth: broad warm pool behind the planet, deep corners, weave lit all the way through
  float v=length((s-uC)*vec2(uRes.x>uRes.y?.66:1.12,1.))/uRes.y; float pool=exp(-v*v*12.)*.44+exp(-v*v*3.4)*.22; col*=mix(vec3(1.),uCorner,smoothstep(.08,.64,v)); col*=1.+uLamp*pool;
  if(uP.z>.0){ vec2 d=s-uT; vec2 w=vec2(dot(uI.xy,d),dot(uI.zw,d)); float R=uP.x;
    vec2 q=w-vec2(.14*R+5.,.17*R+7.); float r=length(q); float soft=.25*R+9.;
    if(r<R*1.35+soft*1.4){ float g=R+srf(atan(q.y,q.x)-uP.y)*.8; float k=smoothstep(soft*.95,-soft*.75,r-g); col=mix(col,uShCol,k*uP.w*uP.z*1.25); }
    float r2=length(w); 
    if(r2<R*1.6+30.){ float a=atan(w.y,w.x); float g=R+srf(a-uP.y); float d2=r2-g; vec2 n=w/max(r2,1.); float fz=texture(uNoise,vec2(a*1.9099,r2*.004)).r; float fz2=texture(uNoise,w*.021).g; float wd=(5.+.085*R)*(.72+.95*fz); 
      float h=exp(-max(d2,0.)/wd)*smoothstep(-6.,0.,d2); float sun=.42+.58*smoothstep(-.7,.9,dot(n,vec2(-.7071,-.7071))); h*=.72+.56*fz2; col+= (uHalo-col*.55)*h*.17*sun*uP.z; } }
  o=vec4(col,1.);
}`;
export class Fabric {
  init(gl, noise) { this.gl = gl; this.noise = noise; this.bake_ = program(gl, 'fabric', FULL_VS, FABRIC); this.comp = program(gl, 'composite', COMP_VS, COMP); this.t = null; this.key = ''; }
  bake(sky, theme, w, h, dpr, thr, spr) {
    const key = `${sky}|${w}|${h}|${dpr}`; if (key === this.key) return; this.key = key;
    const gl = this.gl, W = w + MARGIN * 2, H = h + MARGIN * 2, max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const d = Math.min(dpr, max / W, max / H), tw = Math.round(W * d), th = Math.round(H * d);
    if (!this.t || this.t.w !== tw || this.t.h !== th) { if (this.t) { gl.deleteTexture(this.t.tex); gl.deleteFramebuffer(this.t.fb); } this.t = target(gl, tw, th); }
    this.W = W; this.H = H;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.t.fb); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    const u = this.bake_.u; gl.useProgram(this.bake_.p); gl.uniform2f(u.uSize, W, H); gl.uniform1f(u.uDpr, d); gl.uniform1i(u.uSky, sky);
    gl.uniform3fv(u.uBase, theme.base); gl.uniform3fv(u.uDeep, theme.deep); gl.uniform3fv(u.uAlt, theme.alt);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
    const view = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0, w: W, h: H, px: 1 / d };
    const mid = embroider(sky, theme, W, H, thr, spr, 1 / d); spr.upload(); thr.upload();
    spr.draw(0, mid, view); thr.draw(0, thr.n, view, 0); spr.draw(mid, spr.n, view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  draw(view, cam, planet, theme, R, spin, show) {
    const gl = this.gl, u = this.comp.u, det = view.a * view.d - view.b * view.c, dp = view.dpr;
    gl.bindVertexArray(null); gl.useProgram(this.comp.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.t.tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, planet);
    gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uNoise, 1); gl.uniform1i(u.uPl, 2);
    const lim = MARGIN - 1, px = Math.max(-lim, Math.min(lim, cam.x * cam.scale * 0.14 - (cam.shakeX || 0) * 0.5)), py = Math.max(-lim, Math.min(lim, cam.y * cam.scale * 0.14 - (cam.shakeY || 0) * 0.5));
    gl.uniform2f(u.uOff, MARGIN + Math.round(px * dp) / dp, MARGIN + Math.round(py * dp) / dp);
    gl.uniform2f(u.uRes, view.w, view.h); gl.uniform2f(u.uSize, this.W, this.H);
    gl.uniform4f(u.uI, view.d / det, -view.b / det, -view.c / det, view.a / det); gl.uniform2f(u.uT, view.tx, view.ty);
    gl.uniform4f(u.uP, R, spin, show, theme.shade); gl.uniform3fv(u.uHalo, theme.body); gl.uniform3fv(u.uCorner, theme.corner); gl.uniform3fv(u.uLamp, theme.lamp); gl.uniform2f(u.uC, view.w * 0.5, view.h * 0.41); gl.uniform3f(u.uShCol, theme.deep[0] * 0.35, theme.deep[1] * 0.35, theme.deep[2] * 0.38);
    gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
  }
}

function embroider(sky, th, W, H, thr, spr, px) {
  const r = rng(sky * 977 + 41); thr.begin(px); spr.begin(); const P = new Float32Array(16), sh = [th.deep[0] * 0.3, th.deep[1] * 0.3, th.deep[2] * 0.3];
  const seg = (x0, y0, x1, y1, w, c, a = 1) => {
    P[0] = x0; P[1] = y0; P[2] = x1; P[3] = y1; const L = Math.hypot(x1 - x0, y1 - y0);
    thr.line(P, 2, sh, w * 2.1, { dash: L + w * 2, gap: 0.01, mode: 1, a0: 0.55 * a, a1: 0.55 * a, ox: w * 0.9, oy: w * 1.2 });
    thr.line(P, 2, c, w, { dash: L, gap: 0.01, a0: a, a1: a });
  };
  const taken = [[W / 2, H - MARGIN - 100, 78], [W / 2, H - MARGIN - 20, 96]]; // keep the pocket and its yarn clear
  const free = (x, y, d) => { for (const t of taken) if (Math.hypot(t[0] - x, t[1] - y) < t[2] + d) return false; return true; };
  const knots = [];
  const star = (x, y, s, kind, c, a) => {
    const w = Math.max(0.55, s * 0.13), rot = (r() - 0.5) * 0.5;
    if (kind === 0) { spr.shape(M.shadow, x + 1.2, y + 1.6, s * 1.5, s * 1.5, 0, sh, 0.6 * a, 0, 0.2); knots.push([x, y, s * 0.62, c, a]); return; }
    const arms = kind === 1 ? 2 : kind === 2 ? 3 : 4;
    for (let i = 0; i < arms; i++) { const an = rot + i * Math.PI / arms, l = s * (kind === 3 && i % 2 ? 0.62 : 1), dx = Math.cos(an) * l, dy = Math.sin(an) * l; seg(x - dx, y - dy, x + dx, y + dy, w, c, a); }
  };
  const area = W * H, big = Math.min(1.25, Math.sqrt(area) / 760);
  // a stitched constellation or two, tucked toward the edges
  const cons = [[[0, 0], [34, -16], [62, 4], [98, -10], [118, 22], [88, 44], [62, 4]], [[0, 0], [22, 30], [58, 34], [80, 8], [112, 14], [136, -14]], [[0, 0], [30, 22], [26, 58], [62, 70], [30, 22]]];
  const place = [[0.62, 0.15, 0], [0.12, 0.66, 2], [0.80, 0.60, 1]]; if (W < 700) place.length = 2; if (sky > 0 && sky < 5) place.length = 0; // only the two night skies keep constellations
  notions(sky, th, W, H, seg, knots, taken, r);
  for (const [fx, fy, ci] of place) {
    const pts = cons[(ci + sky) % 3], ox = W * fx + (r() - 0.5) * 30, oy = H * fy + (r() - 0.5) * 40, sc = 0.95 * big, ro = (r() - 0.5) * 0.7, c = th.stars[0]; let last = null;
    const cx = Math.max(MARGIN + 16, Math.min(W - MARGIN - 140 * sc, ox));
    for (const q of pts) {
      const x = cx + (q[0] * Math.cos(ro) - q[1] * Math.sin(ro)) * sc, y = oy + (q[0] * Math.sin(ro) + q[1] * Math.cos(ro)) * sc;
      if (last) { const dx = x - last[0], dy = y - last[1], l = Math.hypot(dx, dy), n = Math.max(2, Math.round((l - 16) / 7.5)); for (let i = 0; i < n; i++) { const a = (8 + (l - 16) * (i + 0.18) / n) / l, b = (8 + (l - 16) * (i + 0.80) / n) / l; seg(last[0] + dx * a, last[1] + dy * a, last[0] + dx * b, last[1] + dy * b, 0.62, c, 0.62); } }
      last = [x, y]; if (free(x, y, 6)) { star(x, y, 4.6 + r() * 2, 2 + (r() > 0.6 ? 1 : 0), th.stars[r() > 0.7 ? 1 : 0], 0.95); taken.push([x, y, 14]); }
    }
  }
  // sewn-on buttons, far-off moons
  const but = [[0.86, 0.30, 15], [0.17, 0.215, 9.5]]; if (W > 900) but.push([0.09, 0.80, 21], [0.67, 0.86, 11]);
  const buttons = but.map(([fx, fy, s], i) => [W * fx, H * fy + (r() - 0.5) * 30, s * big, i % 2 ? th.stars[(sky + 1) % 4] : th.button]);
  for (const b of buttons) { taken.push([b[0], b[1], b[2] + 12]); spr.shape(M.shadow, b[0] + b[2] * 0.32, b[1] + b[2] * 0.42, b[2] * 3.1, b[2] * 3.1, 0, sh, 0.8, 0, 0.25); }
  const n = Math.round(area / (W > 900 ? 8600 : 5200) * [1, 0.45, 0.42, 0.36, 0.62, 1.3][sky]);
  for (let i = 0; i < n; i++) {
    const x = r() * W, y = r() * H, b = r(); if (!free(x, y, 13)) continue; taken.push([x, y, 13]);
    const s = b > 0.93 ? 7.5 + r() * 2.5 : b > 0.7 ? 4.2 + r() * 1.6 : 1.7 + r() * 1.7, k0 = b > 0.93 ? 3 : b > 0.7 ? (r() > 0.5 ? 1 : 2) : r() > 0.45 ? 0 : 1, kind = sky === 4 ? (s > 3.4 ? 2 : 0) : sky === 1 || sky === 3 ? Math.min(k0, 1) : sky === 2 ? (k0 === 3 ? 1 : k0) : k0;
    star(x, y, s, kind, th.stars[Math.floor(r() * r() * 4)], b > 0.7 ? 0.92 : 0.5 + r() * 0.35);
  }
  const mid = spr.n;
  for (const k of knots) spr.shape(M.crumb, k[0], k[1], k[2] * 2.4, k[2] * 2.4, r() * 6, k[3], k[4], r());
  for (const b of buttons) spr.shape(M.button, b[0], b[1], b[2] * 2, b[2] * 2, r() * 6, dim(b[3], sky === 4 ? 0.95 : 0.74), 1);
  return mid;
}
const dim = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// Thread-drawn notions per sky, and the spots the shader's sewn-on pieces take (so loose stitches stay off them).
function notions(sky, th, W, H, seg, knots, taken, r) {
  const Sx = W - MARGIN * 2, Sy = H - MARGIN * 2, k = Math.max(1, Math.min(1.5, Math.min(Sx, Sy) / 390)), X = (f) => MARGIN + Sx * f, Y = (f) => MARGIN + Sy * f;
  if (sky === 1) { for (let x = 0; x < W; x += 30) taken.push([x, Y(0.11), 34 * k]); for (let y = 0; y < H; y += 26) taken.push([MARGIN + 21 * k, y, 22 * k]); }
  if (sky === 2) {
    taken.push([W - MARGIN - 2, Y(0.665), 90 * k]); const c = th.stars[3];
    const sprig = (x, y, len, rot) => { const dx = Math.cos(rot), dy = Math.sin(rot); seg(x, y, x + dx * len, y + dy * len, 1.3, c, 1);
      for (let i = 1; i <= 6; i++) { const t = i / 7, l = len * 0.34 * (1 - t * 0.55), px = x + dx * len * t, py = y + dy * len * t; for (const sgn of [-1, 1]) { const a = rot + sgn * 0.85; seg(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l, 1.05, c, 0.95); } }
      taken.push([x + dx * len * 0.5, y + dy * len * 0.5, len * 0.62]); };
    sprig(X(0.07), Y(0.70), 58 * k, -1.05); sprig(X(0.16), Y(0.715), 42 * k, -1.75); sprig(X(0.80), Y(0.135), 44 * k, -2.5);
  }
  if (sky === 3) {
    taken.push([MARGIN + 12, Y(0.655), 74 * k], [W - MARGIN - 40 * k, Y(0.60), 36 * k]); const bx = X(0.80), by = Y(0.135), wood = [0.93, 0.80, 0.56];
    for (const a of [-1.15, -1.6, -2.1]) { const l = 50 * k, x1 = bx + Math.cos(a) * l, y1 = by + Math.sin(a) * l; seg(bx + Math.cos(a) * 8, by + Math.sin(a) * 8, x1, y1, 2.0, wood, 1); knots.push([x1, y1, 4.2 * k, [0.80, 0.24, 0.18], 1]); }
    taken.push([bx - 8, by - 20 * k, 40 * k]);
  }
  if (sky === 4) {
    taken.push([MARGIN + 38 * k, Y(0.645), 64 * k]); const c = [1, 0.99, 0.96];
    const flake = (x, y, R, rot) => { for (let i = 0; i < 6; i++) { const a = rot + i * Math.PI / 3, dx = Math.cos(a), dy = Math.sin(a); seg(x, y, x + dx * R, y + dy * R, 1.0, c, 0.92);
      for (const t of [0.5, 0.76]) for (const sgn of [-1, 1]) { const b = a + sgn * 1.0, l = R * (t < 0.6 ? 0.30 : 0.2), px = x + dx * R * t, py = y + dy * R * t; seg(px, py, px + Math.cos(b) * l, py + Math.sin(b) * l, 0.8, c, 0.88); } } taken.push([x, y, R + 8]); };
    flake(X(0.90), Y(0.61), 30 * k, 0.2); flake(X(0.20), Y(0.125), 20 * k, 0.5); if (W > 900) { flake(X(0.86), Y(0.2), 26 * k, 0.1); flake(X(0.3), Y(0.86), 22 * k, 0.3); }
  }
  if (sky === 5) { taken.push([X(0.20), Y(0.145), 40 * k]); }
}
