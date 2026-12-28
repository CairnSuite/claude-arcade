// One instanced batcher for atlas sprites, cotton, crumbs, drops, glows, shadows and felt scraps.
import { program } from './gl.js';
import { COATS } from '../art/coats.js';
const COAT = new Float32Array(COATS.flatMap((c) => [...c.tint, c.mix]));
export const M = { tex: 0, glow: 1, shadow: 2, crumb: 3, drop: 4, scrap: 5, ring: 6, button: 7, leaf: 8, heart: 9, sparkle: 10, cotton: 11, stem: 12, hoop: 13, cloth: 14, flag: 15 };
const VS = `layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c; layout(location=3) in vec4 d; layout(location=4) in vec4 e; layout(location=5) in vec4 f;
uniform vec4 uM; uniform vec2 uT; uniform vec2 uRes; out vec2 uv; out vec2 qv; flat out vec4 vd; flat out vec4 ve; flat out vec4 vf; flat out vec2 vsz; flat out vec2 vr;
void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); qv=k*2.-1.; uv=mix(b.xy,b.zw,k); vec2 l=(k-c.zw)*a.zw; l=vec2(l.x*c.x-l.y*c.y,l.x*c.y+l.y*c.x)+a.xy;
  vec2 s=vec2(dot(uM.xy,l),dot(uM.zw,l))+uT; gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.); vd=d; ve=e; vf=f; vsz=abs(a.zw); vr=c.xy; }`;
// vd tint+alpha. ve mode,p1,p2,additive. vf light dir xy (world), light strength, night
const FS = `in vec2 uv; in vec2 qv; flat in vec4 vd; flat in vec4 ve; flat in vec4 vf; flat in vec2 vsz; flat in vec2 vr; out vec4 o; uniform vec4 uCoat[${COATS.length}]; uniform sampler2D uAtlas; uniform sampler2D uNoise; uniform float uPx;
vec2 rot(vec2 p){ return vec2(p.x*vr.x-p.y*vr.y,p.x*vr.y+p.y*vr.x); }
void main(){
  vec2 q=qv; int m=int(ve.x+.5); float e=uPx*2./min(vsz.x,vsz.y); vec3 col=vd.rgb; float al=0.; float dq=length(q);
  vec2 L=vf.xy; vec2 wq=rot(q); vec2 eg=(1.-abs(q))/max(fwidth(q),vec2(1e-5)); float rim_=clamp(min(eg.x,eg.y)*.6,0.,1.); // nothing may ever reach the edge of its own quad
  if(m==0){ vec4 t=texture(uAtlas,uv,-.6); float g=1.+dot(wq,L)*vf.z; int co=int(ve.y+.5);
    if(co>0&&t.a>.004){ vec4 k=uCoat[co]; const vec3 W=vec3(.3,.59,.11); vec3 b=min(t.rgb/t.a,vec3(1.)); float l=dot(b,W),lt=dot(k.rgb,W); vec3 r=l<lt?k.rgb*(l/lt):mix(k.rgb,vec3(1.),(l-lt)/(1.-lt)); t.rgb=mix(b,r,k.a*smoothstep(.13,.32,l))*t.a; } // a friend's other coat, see art/coats.js
    vec3 c=t.rgb*vd.rgb*g; float lum=dot(c,vec3(.3,.59,.11));
    c=mix(c,mix(vec3(lum),c,.94)*vec3(.84,.82,1.04)+vec3(.012,.018,.045),vf.w); o=vec4(c,t.a*(1.-ve.w))*vd.a*rim_; return; }
  if(m==1){ al=exp(-dq*dq*3.6)-.027; al=max(al,0.); }
  else if(m==2){ al=smoothstep(1.,ve.y,dq); al*=al; }
  else if(m==3){ q*=1.34; e*=1.34; vec2 n=texture(uNoise,q*.11+ve.y).ba-.5; vec2 p=q+n*.7; float r=length(p); al=smoothstep(.9+e,.9-e,r);
    vec2 w=rot(p/.9); float z=sqrt(max(0.,1.-dot(w,w))); float l=dot(vec3(w+n*.8,z),normalize(vec3(L*.95,.75))); col*=.5+.62*smoothstep(-.35,1.,l); }
  else if(m==4){ q*=1.15; e*=1.15; vec2 p=q; p.y+=.12; float t=clamp(-p.y*.5+.5,0.,1.); float w=mix(.72,.18,smoothstep(.35,1.,t)); p.x/=w/.72; float r=length(p/vec2(.72,.86)); al=smoothstep(1.+e*1.4,1.-e*1.4,r);
    float in_=smoothstep(.35,1.,r); col=mix(col*1.12,col*.62,in_*.6); vec2 wp=rot(p); col+=smoothstep(.24,.12,length(wp-L*.38))*.75; col+=.22*smoothstep(.5,.95,dot(wp,-L))*vec3(.8,1.,1.); al*=mix(.82,1.,in_); }
  else if(m==5){ q*=1.2; e*=1.2; dq*=1.2; float n=texture(uNoise,uv*.5+ve.y).r-.5; vec2 p; float r; if(ve.y<.45){ p=abs(q)-vec2(.62,.62); r=length(max(p,0.))+min(max(p.x,p.y),0.)-.18; } else if(ve.y<.75) r=dq-.78; else { p=vec2(abs(q.x),q.y+.18); r=max(p.x*.866-p.y*-.5,-p.y*-1.-.55+.0)-.42; r=max(p.x*.866+(-q.y-.18)*.5,q.y-.55)-.32; } r+=n*.16; al=smoothstep(e*1.3+.015,-e*1.3-.015,r);
    float f=texture(uNoise,q*.4+ve.y).b; col*=.80+.40*f; col*=1.-.22*smoothstep(-.22,0.,r); col*=.74+.36*abs(ve.z); }
  else if(m==6){ float an=atan(q.y,q.x)/6.2831853+.5; float c=floor(an*ve.z+.5); float ph=abs(an*ve.z-c)/ve.z*6.2831853*.86; float ln=.36*6.2831853/ve.z*.86-ve.y; float r=length(vec2(max(ph-ln,0.),dq-.86))-ve.y; al=smoothstep(e,-e,r); float n=(dq-.86)/ve.y; col*=.70+.36*sqrt(max(0.,1.-n*n))+.14*sin(ph*60.+n*2.); al=max(al*1.,0.); }
  else if(m==7){ float r=dq/.92; al=smoothstep(1.+e,1.-e,r); vec2 w=rot(q); float rim=smoothstep(.62,.70,r)*smoothstep(1.,.92,r); float slope=(smoothstep(.60,.70,r)-smoothstep(.70,.80,r))*-1.+smoothstep(.88,1.,r)*1.1+r*.25;
    float l=dot(w/max(dq,.01),L)*slope; float n=texture(uNoise,q*.12+.3).r-.5; col*=.86+.34*l+n*.18; col+=.16*smoothstep(.35,.0,length(w-L*.8))*vec3(1.);
    vec2 h=abs(q); float hole=length(h-.20)-.085; col*=mix(.28,1.,smoothstep(-e,e+.02,hole)); 
    vec2 a=q; float t1=max(abs(a.x-a.y)*.707-.048,abs(a.x+a.y)*.707-.31), t2=max(abs(a.x+a.y)*.707-.048,abs(a.x-a.y)*.707-.31); float sh=min(t1,t2);
    col*=mix(.6,1.,smoothstep(-.02,.07,min(max(abs(a.x-a.y-.05)*.707-.05,abs(a.x+a.y-.08)*.707-.3),max(abs(a.x+a.y-.09)*.707-.05,abs(a.x-a.y)*.707-.3))));
    float th=smoothstep(e,-e,sh); vec3 tc=vec3(.96,.9,.78)*(.78+.24*sin((t2<t1?a.x-a.y:a.x+a.y)*46.)); col=mix(col,tc,th); }
  else if(m==8){ vec2 p=vec2(q.x,q.y); float x=p.x*.5+.5; float w=.78*pow(max(x,0.),.55)*pow(max(1.-x,0.),.42)*1.25; float r=abs(p.y)-w; al=smoothstep(e,-e,r)*step(0.,x)*step(x,1.);
    vec2 wq2=rot(vec2(0.,p.y/max(w,.05))); col*=.80+.30*dot(wq2,L); col*=1.-.22*smoothstep(.10,.02,abs(p.y))*smoothstep(1.,.5,x); }
  else if(m==9){ vec2 p=q*vec2(1.18,-1.18)+vec2(0.,.22); p.x=abs(p.x); float r; if(p.y+p.x>1.) r=length(p-vec2(.25,.75))-.3535; else r=sqrt(min(dot(p-vec2(0.,1.),p-vec2(0.,1.)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); 
    r-=.10; al=smoothstep(e*1.2,-e*1.2,r); float in_=smoothstep(-.42,.05,r); float l=dot(normalize(wq+1e-3),L)*in_; col*=.92+.34*l; col+=.35*smoothstep(.22,.05,length(wq-L*.52)); }
  else if(m==10){ vec2 p=abs(q); float hi=max(p.x,p.y),lo=min(p.x,p.y); float w=.17*sqrt(max(0.,1.-hi*hi*.92)); float r=max(lo-w,hi-.97); r=min(r,dq-.22); al=smoothstep(e,-e,r); col*=.80+.26*smoothstep(1.,.0,lo/max(w,.02))+.10*sin(hi*17.); col*=mix(.85,1.,smoothstep(.0,.1,abs(p.x-p.y))); }
  else if(m==11){ vec2 n=texture(uNoise,q*.16+ve.y).rg-.5; vec2 n2=texture(uNoise,q*.55+ve.y*1.7).rg-.5; float r=length(q)*(1.+n.x*.55+n2.x*.20); 
    float dens=smoothstep(.92,.52,r); float fz=texture(uNoise,q*1.5+ve.y).r; al=smoothstep(.02,.45,dens-fz*.50+.12); 
    vec2 w=rot(q); float l=dot(w+n*1.1+n2*1.0,L); col*=.86+.20*l+.10*(fz-.5); }
  else if(m==12){ float w=.5; al=smoothstep(w+e,w-e,abs(q.x)); col*=.9-.25*q.x; }
  else if(m==13||m==14){ // an embroidery hoop seen at an angle: two wooden rings with a brass screw, or the cloth stretched in it
    vec2 hf=vsz*.5; float ry=hf.y/1.28,th=.085*ry; vec2 ab=vec2(hf.x-.28*ry,ry),P=q*hf; float px=uPx; vec2 pp=P/ab; float k0=length(pp),k1=length(pp/ab); float d=k0*(k0-1.)/max(k1,1e-4); vec2 g=normalize(pp/ab+1e-5); float an=atan(pp.y,pp.x);
    if(m==13){ al=smoothstep(px,-px,abs(d)-th); float t=d/th; vec2 wg=rot(g); float gr=texture(uNoise,vec2(an*.55+ve.z,t*.05+.3)).r-.5; float f=t*2.; float hump=t<0.?f+1.:f-1.; float l=dot(wg,L)*hump*.8+.30*sqrt(max(0.,1.-hump*hump));
      col*=.70+.42*l+gr*.42; col*=mix(.50,1.,smoothstep(.0,.20,abs(t))); 
      vec2 s=P-vec2(0.,-ry-th*1.35); float bd=length(max(abs(s)-vec2(th*.95,th*.62),0.))-th*.35; float bm=smoothstep(px,-px,bd); vec3 br=vec3(.98,.79,.42)*(.72+.40*smoothstep(-1.,1.,dot(rot(s/th),L)))*(.90+.10*sin(s.x/th*9.)); col=mix(col,br,bm); al=max(al,bm);
      al*=ve.y>0.?smoothstep(-px,px,P.x):1.; }
    else { float in_=smoothstep(px,-px,d+th*.4); vec2 ph=pp*ry; float tw=.5+.25*sin(ph.x*3.6)+.25*sin(ph.y*3.6); float nz=texture(uNoise,ph*.02+ve.z).r-.5; col*=.84+.10*tw+nz*.22-.16*smoothstep(.62,1.,k0)*max(0.,dot(rot(g),L));
      float s6=abs(fract(an/6.2831853*18.)-.5); float ds=smoothstep(.030,.012,abs(k0-.70))*smoothstep(.33,.27,s6); vec3 tc=vf.w<-.5?vec3(.93,.62,.14):vec3(.88,.34,.27); col=mix(col,tc,ds);
      float a5=abs(fract(an/6.2831853*5.+.25)-.5)*2.; float sr=mix(.17,.40,pow(a5,1.35)); float sd=(k0-sr); col=mix(col,tc*(.86+.20*sin(ph.x*5.+ph.y*5.)),smoothstep(.02,-.02,sd)); 
      float j=texture(uNoise,vec2(an*.9+ve.z,.7)).r-.5; float jag=abs(fract(an/6.2831853*9.+ve.z)-.5)*2.; float hole=ve.y*1.45-jag*.42*smoothstep(0.,.15,ve.y)-j*.5*ve.y-.03; float lip=smoothstep(hole-.02,hole+.02,k0); col=mix(col*1.16,col,smoothstep(0.,.14,k0-hole)); if(ve.y>.001) in_*=lip; al=in_*(1.-smoothstep(.75,1.,ve.y)); } }
  else if(m==15){ // a felt pennant on a breeze
    float x=q.x*.5+.5; float yy=q.y-.13*sin(x*5.5-ve.y)*x; float w=.74*(1.-x*.96); float r=max(abs(yy)-w,max(-x+.03,x-.97)); al=smoothstep(e,-e,r); float f=texture(uNoise,q*.3+.2).r-.5; col*=.92+f*.35+.16*cos(x*5.5-ve.y)*x; float st=smoothstep(.055,.03,abs(r+.17))*smoothstep(.28,.20,abs(fract((q.x+q.y*.3)*3.6)-.5)); col=mix(col,vec3(1.,.96,.86),st*.9); }
  if(m>2&&vf.w>0.){ float lum=dot(col,vec3(.3,.59,.11)); col=mix(col,mix(vec3(lum),col,.94)*vec3(.84,.82,1.04),vf.w); }
  if(m!=12) al*=rim_; al*=vd.a; o=vec4(col*al,al*(1.-ve.w));
}`;
const F = 24, CAP = 1600;
export class Sprites {
  constructor() { this.d = new Float32Array(CAP * F); this.n = 0; }
  init(gl, noise) {
    this.gl = gl; this.noise = noise; this.pr = program(gl, 'sprite', VS, FS);
    this.vao = gl.createVertexArray(); this.vb = gl.createBuffer();
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
    this.setAtlas(this.atlas);
  }
  setAtlas(atlas) {
    this.atlas = atlas; const gl = this.gl; if (!gl || !atlas) return;
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.aw = atlas.canvas.width; this.ah = atlas.canvas.height;
  }
  begin() { this.n = 0; }
  raw(x, y, w, h, u0, v0, u1, v1, co, si, ax, ay, r, g, b, a, mode, p1, p2, add, lx, ly, ls, night) {
    if (this.n >= CAP) return; const i = this.n++ * F, d = this.d;
    d[i] = x; d[i + 1] = y; d[i + 2] = w; d[i + 3] = h; d[i + 4] = u0; d[i + 5] = v0; d[i + 6] = u1; d[i + 7] = v1; d[i + 8] = co; d[i + 9] = si; d[i + 10] = ax; d[i + 11] = ay;
    d[i + 12] = r; d[i + 13] = g; d[i + 14] = b; d[i + 15] = a; d[i + 16] = mode; d[i + 17] = p1; d[i + 18] = p2; d[i + 19] = add; d[i + 20] = lx; d[i + 21] = ly; d[i + 22] = ls; d[i + 23] = night;
  }
  has(name) { return !!(this.atlas && this.atlas.frames[name]); }
  // Atlas frame standing at x,y with its feet on the anchor.
  tex2(name, frame, x, y, size, rot, flip, r, g, b, a, night, add = 0, ls = 0.14) {
    const fs = this.atlas && this.atlas.frames[name]; if (!fs) return; const f = fs[Math.abs(frame | 0) % fs.length];
    const G = 2, w = f.w + G * 2, h = f.h + G * 2, u0 = (f.x - G) / this.aw, v0 = (f.y - G) / this.ah, u1 = (f.x + f.w + G) / this.aw, v1 = (f.y + f.h + G) / this.ah, ax = (f.ax * f.w + G) / w, ay = (f.ay * f.h + G) / h; // use the clear gutter too, so soft edges run out before the quad does
    this.raw(x, y, f.uw * size * w / f.w, f.uh * size * h / f.h, flip ? u1 : u0, v0, flip ? u0 : u1, v1, Math.cos(rot), Math.sin(rot), flip ? 1 - ax : ax, ay, r, g, b, a, 0, 0, 0, add, LX, LY, ls, night);
  }
  // Recolour the sprite that was just added.
  coat(i) { if (this.n) this.d[(this.n - 1) * F + 17] = i; }
  // Procedural shape centred on x,y.
  shape(mode, x, y, w, h, rot, c, a, p1 = 0, p2 = 0, add = 0, night = 0) {
    if (mode === 3) { w *= 1.34; h *= 1.34; } else if (mode === 4) { w *= 1.15; h *= 1.15; } else if (mode === 5) { w *= 1.2; h *= 1.2; }
    this.raw(x, y, w, h, 0, 0, 1, 1, Math.cos(rot), Math.sin(rot), 0.5, 0.5, c[0], c[1], c[2], a, mode, p1, p2, add, LX, LY, 0.14, night);
  }
  upload() { if (!this.n) return; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * F); }
  draw(from, to, view) {
    if (to <= from) return; const gl = this.gl, u = this.pr.u;
    gl.useProgram(this.pr.p); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
    for (let i = 0; i < 6; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, F * 4, from * F * 4 + i * 16);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex || null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.uniform4fv(u.uCoat, COAT); gl.uniform1i(u.uAtlas, 0); gl.uniform1i(u.uNoise, 1); gl.uniform4f(u.uM, view.a, view.b, view.c, view.d); gl.uniform2f(u.uT, view.tx, view.ty); gl.uniform2f(u.uRes, view.w, view.h); gl.uniform1f(u.uPx, view.px);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from);
  }
}
const LX = -0.7071, LY = -0.7071;
