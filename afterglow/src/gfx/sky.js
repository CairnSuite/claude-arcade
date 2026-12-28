// Sky, skyline silhouettes and the far bokeh.
import { HEAD, LIB } from './common.js';
import { buffer, attr, rng } from './gl.js';

const SKY_VS = HEAD + `out vec3 vD;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;vD=uFwd.xyz+uRight.xyz*p.x*uUp.w*uFwd.w+uUp.xyz*p.y*uFwd.w;gl_Position=vec4(p,.99999,1.);}`;
const SKY_FS = HEAD + LIB + `
in vec3 vD; out vec4 o; uniform sampler2D uSkyline,uNoise; uniform vec4 uSkyA; // u offset, near tint, stars, aurora
void main(){
  vec3 d=normalize(vD);float el=asin(clamp(d.y,-1.,1.)),az=atan(d.x,-d.z);
  float h=max(el,0.);
  vec3 c=mix(uSky1.rgb,uSky0.rgb,1.-exp(-h*3.4));
  // low cloud lit by the town
  vec2 q=d.xz/(d.y+.16);float n=texture(uNoise,q*.035+time*.0012).r*.6+texture(uNoise,q*.11-time*.002).g*.4;
  float cl=smoothstep(.4,.72,n)*smoothstep(.0,.16,h);c+=(uSky1.rgb*.75+uFogC.rgb*.25)*cl*exp(-h*.75)*1.1;
  c+=uSky1.rgb*exp(-h*11.)*.9;
  c+=vec3(.6,.7,1.)*uAmb.w*(.1+.9*cl)*.9;
  if(uSkyA.z>0.){vec2 sp=vec2(az*44.,el*44.);vec2 i=floor(sp);vec3 r=h32(i);float s=step(.955,r.x)*smoothstep(.13,.0,length(fract(sp)-.2-.6*r.yz));c+=s*uSkyA.z*(1.-cl)*smoothstep(.1,.4,h)*vec3(.8,.9,1.)*(.6+.4*sin(time*2.+r.y*40.));}
  c*=.72;
  // silhouettes: far, mid, near, each sunk deeper in haze
  vec2 uv=vec2(az/2.7925+.5+uSkyA.x,el/.384);
  if(uv.y>-.1&&uv.y<1.){vec3 s=texture(uSkyline,vec2(uv.x,max(uv.y,.004))).rgb;
    vec3 hz=uSky1.rgb*.8+uFogC.rgb*.3;float up=clamp(uv.y*1.6,0.,1.);float fg=uHalf.z;
    c=mix(c,mix(hz*.62,uSky0.rgb*.7+hz*.24,up),smoothstep(.35,.65,s.b)*(1.-.55*fg));
    c=mix(c,mix(hz*.4,uSky0.rgb*.42+hz*.1,up),smoothstep(.35,.65,s.g)*(1.-.35*fg));
    c=mix(c,mix(hz*.22,uSky0.rgb*.16,up),smoothstep(.35,.65,s.r)*(1.-.15*fg));}
  // lit windows, a few, warm
  if(uSkyA.w>0.&&uv.y>0.&&uv.y<1.){vec2 g=vec2(uv.x*620.,uv.y*52.);vec2 gi=floor(g),gf=fract(g);vec3 sc=texture(uSkyline,(gi+.5)/vec2(620.,52.)).rgb;float in_=max(sc.g*.8,max(sc.b*.55,sc.r));vec3 r=h32(gi+7.);
    float w=step(1.-uSkyA.w*(.3+texture(uNoise,gi*.013).g),r.x)*step(.45,in_)*smoothstep(.0,.12,gf.x)*smoothstep(.8,.68,gf.x)*smoothstep(.1,.2,gf.y)*smoothstep(.85,.75,gf.y);c+=mix(vec3(1.,.5,.16),vec3(.8,.85,.8),step(.86,r.y))*w*(.06+.3*r.z*r.z)*(1.-.6*uHalf.z);}
  // everything seen low over the ground dissolves into fog
  c=mix(c,fogCol(),clamp(exp(-max(el,0.)*mix(34.,12.,uHalf.z))*(.95+.1*uHalf.z),0.,1.));
  o=vec4(c,1.);
}`;
const BOK_VS = HEAD + LIB + `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; // az el size seed | rgb blur
out vec2 vL; flat out vec4 vC;
void main(){vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vL=c;
 vec3 d=vec3(sin(aA.x)*cos(aA.y),sin(aA.y),-cos(aA.x)*cos(aA.y));vec4 p=uVP*vec4(uCam.xyz+d*500.,1.);
 float s=aA.z;p.xy+=c*s*vec2(1./uUp.w,1.)*p.w/uFwd.w;
 float tw=.72+.28*sin(time*(1.+aA.w*3.)+aA.w*90.);vC=vec4(aB.rgb*tw*(1.-.5*uHalf.z),aA.w);p.z=p.w*.99998;gl_Position=p;}`;
const BOK_FS = HEAD + `in vec2 vL; flat in vec4 vC; out vec4 o;
void main(){float r=length(vL);float px=fwidth(r)*1.2;float a=smoothstep(1.,1.-max(px,.12),r)*(.5+.6*smoothstep(.35,.95,r));if(a<=0.)discard;o=vec4(vC.rgb*a,0.);}`;

const CFG = { // count, elevation range, warm share, white share, red share, size
  town: [110, 0.0, 0.055, 0.72, 0.16, 0.12, 0.011], field: [30, 0.0, 0.03, 0.7, 0.2, 0.1, 0.009], fair: [120, 0.0, 0.07, 0.5, 0.2, 0.3, 0.012],
  sea: [46, 0.0, 0.035, 0.6, 0.3, 0.1, 0.012], city: [190, -0.01, 0.17, 0.62, 0.28, 0.1, 0.010], forest: [16, 0.0, 0.02, 0.9, 0.1, 0, 0.008],
};
export class Sky {
  constructor(r) { this.r = r; const gl = r.gl; this.p = r.prog('sky', SKY_VS, SKY_FS); this.b = r.prog('bokeh', BOK_VS, BOK_FS); this.vb = buffer(gl, 200 * 32, gl.DYNAMIC_DRAW); this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); attr(gl, 0, 4, 32, 0, 1); attr(gl, 1, 4, 32, 16, 1); gl.bindVertexArray(null); this.empty = gl.createVertexArray(); this.n = 0; this.kind = 'town'; }
  load(lot) {
    this.kind = lot.skyline || 'town'; const c = CFG[this.kind] || CFG.town, rnd = rng((lot.id || 'x').length * 0.071 + 0.2), a = new Float32Array(200 * 8); this.n = c[0];
    for (let i = 0; i < c[0]; i++) { const o = i * 8, k = rnd(), z = rnd(); a[o] = (rnd() - 0.5) * 2.6; a[o + 1] = c[1] + (c[2] - c[1]) * rnd() * rnd() + 0.004; a[o + 2] = c[6] * (0.45 + z * z * 1.5); a[o + 3] = rnd(); const q = (0.35 + rnd() * 0.9) * (1.25 - 0.5 * z); const col = k < c[3] ? [1, 0.5 + rnd() * 0.14, 0.16] : k < c[3] + c[4] ? [0.75, 0.88, 1] : [1, 0.09, 0.04]; for (let j = 0; j < 3; j++) a[o + 4 + j] = col[j] * q; }
    const gl = this.r.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a);
  }
  draw() {
    const r = this.r, gl = r.gl, u = this.p.use(); r.bindTex(9, r.skylineTex); gl.uniform4f(u.uSkyA, 0.013, 0, this.kind === 'forest' || this.kind === 'field' || this.kind === 'sea' ? 0.35 : 0.08, { town: 0.16, city: 0.34, fair: 0.1, sea: 0.08 }[this.kind] || 0);
    gl.bindVertexArray(this.empty); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); r.stats.drawCalls++;
    if (!this.b.ok) { gl.depthMask(true); return; } gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.b.use(); gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.n); r.stats.drawCalls++; gl.disable(gl.BLEND); gl.depthMask(true);
  }
}
