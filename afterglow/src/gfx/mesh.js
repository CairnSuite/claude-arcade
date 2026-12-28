// Toys and props: cached meshes, automatic instancing, lit mostly from below by the light lying on the ground.
import { HEAD, LIB, LIGHTS, MIST, MAXL } from './common.js';
import { buffer, attr } from './gl.js';
const F = 20, MAXI = 700;

const VS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec2 aE; layout(location=4) in vec2 aUv;
layout(location=5) in vec4 m0; layout(location=6) in vec4 m1; layout(location=7) in vec4 m2; layout(location=8) in vec4 iA; layout(location=9) in vec4 iB;
out vec3 vP,vN,vC; out vec2 vUv; out vec2 vE; flat out vec4 vI;
void main(){vec4 p=vec4(aP,1.);vP=vec3(dot(m0,p),dot(m1,p),dot(m2,p));vN=vec3(dot(m0.xyz,aN),dot(m1.xyz,aN),dot(m2.xyz,aN));
 vC=aC*iA.yzw;vE=aE;vUv=aUv;vI=vec4(iA.x,iB.xyz);gl_Position=uVP*vec4(vP,1.);}`;
const FS = refl => HEAD + LIB + LIGHTS + (refl ? '' : MIST) + `
in vec3 vP,vN,vC; in vec2 vUv; in vec2 vE; flat in vec4 vI; out vec4 o;
uniform sampler2D uGlow,uGlow2,uCanvas,uPaint,uNoise;
void main(){
  ${refl ? 'if(vP.y<-.02)discard;' : ''}
  vec3 N=normalize(vN),V=normalize(uCam.xyz-vP);if(dot(N,V)<-.2)N=-N;
  float mat=vE.y,gloss=step(.5,mat)*step(mat,1.5),scr=step(1.5,mat)*step(mat,2.5),on=step(2.5,mat);
  float wake=vI.x,gm=vI.y;
  vec3 alb=vC;
  float yy=max(vP.y,0.);
  // bounce from the ground, bent toward where the surface faces
  vec3 g1=textureLod(uGlow,muv(vP.xz+N.xz*(1.1+yy*.3)),0.).rgb,g2=textureLod(uGlow2,muv(vP.xz+N.xz*3.),0.).rgb;
  vec3 g=mix(g1,g2*1.35,smoothstep(.2,3.5,yy))/(1.+yy*.22);
  float below=.62-.38*N.y;
  vec3 moon=(uAmb.rgb*.9+uSky1.rgb*.5)*2.1;
  vec3 irr=uAmb.rgb*(1.15+.75*N.y)+moon*max(0.,dot(N,vec3(-.42,.72,.55))*.75+.25)+g*below*1.25;
  vec3 spec=vec3(0);int nl=min(int(uN.x),${refl ? 4 : MAXL});
  for(int i=0;i<nl;i++){vec3 L;float a=latt(i,vP,L);float nd=clamp(dot(N,L)*.8+.2,0.,1.);irr+=uLC[i].rgb*a*nd;
    ${refl ? '' : 'if(gloss>.5){vec3 H=normalize(L+V);float s=max(0.,dot(N,H));spec+=uLC[i].rgb*a*(pow(s,70.)*1.1+pow(s,12.)*.1);}'}}
  float hl=headlight(vP);irr+=vec3(1.,.8,.52)*hl*(.8+3.*max(0.,dot(N.xz,-uHead.zw)));
  irr+=SPOTC*spotAt(vP.xz)*(.5+1.1*max(N.y,0.)+.5*max(N.z,0.));
  // the car keeps a soft key light of its own, stronger as the garden brightens, so it always reads
  float key=smoothstep(2.6,.9,distance(vP.xz,uCar.xy))*(1.-uN.w*.5);irr+=vec3(1.,.93,.82)*key*(.16+.9*min(lum(g2),1.2))*(.35+.65*max(N.y,0.)+.25*max(N.z,0.));
  float nv=clamp(dot(N,V),0.,1.),fr=pow(1.-nv,3.);
  // wet clearcoat: environment is sky above, glowing ground below
  vec3 R=reflect(-V,N);vec3 env=mix(uSky1.rgb,uSky0.rgb,clamp(R.y,0.,1.))*2.;
  if(R.y<0.){vec2 h=vP.xz+R.xz*min(yy/max(-R.y,.15),7.);env=textureLod(uGlow,muv(h),0.).rgb*1.2;}
  vec3 col=alb*irr*(.72+.28*smoothstep(0.,.7,yy+N.y*.4));
  col+=env*mix(.025+.18*fr,.1+.75*fr,gloss)+spec*(.5+gloss);
  col+=(uSky1.rgb*2.6+uAmb.rgb*.5+g2*.6)*fr*.42*(.5+.5*N.y)*uMist.z;                        // rim keeps silhouettes readable
  float e=vE.x*gm*mix(wake,1.,on);
  if(scr>.5){vec2 q=clamp(vUv,0.,1.);float k=uHead2.w*max(wake,.0);
    vec3 pic=texture(uCanvas,q).rgb*1.5+texture(uPaint,q).rgb*.8;float gr=texture(uNoise,q*7.+fract(time*3.1)).a;
    vec2 v2=q-.5;pic*=1.-dot(v2,v2)*.9;col+=(pic*2.1*(.8+.4*gr)+vec3(.05,.055,.07)*(.6+.8*gr))*k+vC*e*(1.-k)*.2;
  }else col+=vC*e;
  ${refl ? '' : 'vec4 mi=mistOf(vP,uCanvas,uGlow2,uNoise);col=col*(1.-mi.a)+mi.rgb;'}
  vec3 mg=g2;float f=fogAmt(vP);col=mix(col,fogCol()+mg*.12,f);
  col*=1.+.0*uAmb.w;
  o=vec4(col,1.);
}`;

export class Meshes {
  constructor(r) {
    this.r = r; const gl = r.gl; this.main = r.prog('mesh', VS, FS(false)); this.refl = r.prog('meshRefl', VS, FS(true));
    this.cache = new Map(); this.list = []; this.buf = new Float32Array(MAXI * F); this.vb = buffer(gl, this.buf.byteLength, gl.DYNAMIC_DRAW);
    this.sel = new Int32Array(MAXI); this.selM = new Int32Array(MAXI); this.sN = 0; this.sh = new Float32Array(MAXI * 8); this.shN = 0;
  }
  // re-create GPU buffers after a context loss, keeping handles valid
  restore() { const gl = this.r.gl; this.vb = buffer(gl, this.buf.byteLength, gl.DYNAMIC_DRAW); for (const h of this.list) this.upload(h); }
  get(d) {
    let h = this.cache.get(d); if (h) return h;
    h = { id: this.list.length, data: d, count: 0, first: 0, vao: null }; const p = d.pos; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9, fx0 = 1e9, fx1 = -1e9, fz0 = 1e9, fz1 = -1e9;
    for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; if (y < 0.7) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; if (z < fz0) fz0 = z; if (z > fz1) fz1 = z; } }
    h.c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; h.rad = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; h.y0 = y0; h.foot = fx1 > fx0 ? [(fx0 + fx1) / 2, (fz0 + fz1) / 2, (fx1 - fx0) / 2, (fz1 - fz0) / 2] : null;
    this.cache.set(d, h); this.list.push(h); if (this.r.gl && !this.r.lost) this.upload(h); return h;
  }
  upload(h) {
    const gl = this.r.gl, d = h.data, n = d.pos.length / 3, v = new Float32Array(n * 13);
    for (let i = 0; i < n; i++) { const o = i * 13; for (let k = 0; k < 3; k++) { v[o + k] = d.pos[3 * i + k]; v[o + 3 + k] = d.nrm[3 * i + k]; v[o + 6 + k] = d.col[3 * i + k]; } v[o + 9] = d.em ? d.em[i] : 0; v[o + 10] = d.mat ? d.mat[i] : 0; if (d.uv) { v[o + 11] = d.uv[2 * i]; v[o + 12] = d.uv[2 * i + 1]; } }
    h.vao = gl.createVertexArray(); gl.bindVertexArray(h.vao); buffer(gl, v); attr(gl, 0, 3, 52, 0); attr(gl, 1, 3, 52, 12); attr(gl, 2, 3, 52, 24); attr(gl, 3, 2, 52, 36); attr(gl, 4, 2, 52, 44);
    buffer(gl, d.idx, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER); h.count = d.idx.length; h.type = d.idx.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); for (let i = 5; i < 10; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  }
  // group visible items by mesh, write matrices, collect contact shadows
  prepare(S, cam) {
    const m = cam.vp, sel = this.sel, sm = this.selM; let n = 0, sh = 0; const N = Math.min(S.nItems ?? S.items.length, S.items.length);
    const list = this.list; for (const h of list) h.cnt = 0;
    for (let i = 0; i < N && n < MAXI; i++) {
      const it = S.items[i]; if (!it || it.visible === false || !it.mesh) continue; let h = it.mesh; if (h.id === undefined) { h = it.mesh = this.get(it.mesh); }
      const s = it.s ?? 1; if (s <= 0) continue; const rad = (h.rad + Math.hypot(h.c[0], h.c[2])) * s * Math.max(1, it.sy ?? 1), X = it.x, Y = it.y + h.c[1] * s, Z = it.z, w = m[3] * X + m[7] * Y + m[11] * Z + m[15];
      const px = m[0] * X + m[4] * Y + m[8] * Z + m[12], py = m[1] * X + m[5] * Y + m[9] * Z + m[13], g = rad * 1.5 / cam.tan * Math.max(1, 1 / cam.aspect);
      if (w < -rad || Math.abs(px) > w + g) continue;
      // keep things whose reflection may be on screen
      const Y2 = -Y, w2 = m[3] * X + m[7] * Y2 + m[11] * Z + m[15], py2 = m[1] * X + m[5] * Y2 + m[9] * Z + m[13]; if ((py > w + g && py2 > w2 + g) || (py < -w - g && py2 < -w2 - g)) continue;
      sel[n] = i; sm[n++] = h.id; h.cnt++;
      if (h.foot && sh < MAXI && Math.max(h.foot[2], h.foot[3]) < 3.2) { const base = it.y + h.y0 * s; if (base < 0.55) { const f = h.foot, c = Math.cos(it.yaw || 0), q = Math.sin(it.yaw || 0), o = sh++ * 8, d = this.sh; d[o] = X + (f[0] * c - f[1] * q) * s; d[o + 1] = Z + (f[0] * q + f[1] * c) * s; d[o + 2] = f[2] * s; d[o + 3] = f[3] * s; d[o + 4] = c; d[o + 5] = q; const k = Math.min(1, Math.min(f[2], f[3]) * s * 3); d[o + 6] = (0.78 - Math.max(0, base) * 1.2) * k; d[o + 7] = 0.42 * Math.min(1, 0.35 + Math.max(f[2], f[3]) * s); if (d[o + 6] <= 0) sh--; } }
    }
    let o = 0; for (const h of list) { h.first = o; o += h.cnt; h.cur = h.first; } const b = this.buf;
    for (let j = 0; j < n; j++) {
      const it = S.items[sel[j]], h = list[sm[j]], q = h.cur++ * F, s = it.s ?? 1, sy = s * (it.sy ?? 1), cy = Math.cos(it.yaw || 0), ny = Math.sin(it.yaw || 0), cp = Math.cos(it.pitch || 0), sp = Math.sin(it.pitch || 0), cr = Math.cos(it.roll || 0), sr = Math.sin(it.roll || 0);
      // R = Yaw * Pitch(z, nose up) * Roll(x)
      const a00 = cp, a01 = -sp * cr, a02 = sp * sr, a10 = sp, a11 = cp * cr, a12 = -cp * sr, a20 = 0, a21 = sr, a22 = cr;
      b[q] = (a00 * cy - a20 * ny) * s; b[q + 1] = (a01 * cy - a21 * ny) * sy; b[q + 2] = (a02 * cy - a22 * ny) * s; b[q + 3] = it.x;
      b[q + 4] = a10 * s; b[q + 5] = a11 * sy; b[q + 6] = a12 * s; b[q + 7] = it.y;
      b[q + 8] = (a00 * ny + a20 * cy) * s; b[q + 9] = (a01 * ny + a21 * cy) * sy; b[q + 10] = (a02 * ny + a22 * cy) * s; b[q + 11] = it.z;
      const t = it.tint; b[q + 12] = it.wake ?? 0; b[q + 13] = t ? t[0] : 1; b[q + 14] = t ? t[1] : 1; b[q + 15] = t ? t[2] : 1; b[q + 16] = it.glow ?? 1; b[q + 17] = b[q + 18] = b[q + 19] = 0;
    }
    this.sN = n; this.shN = sh; const gl = this.r.gl; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, n * F); }
  }
  draw(refl) {
    if (!this.sN || !(refl ? this.refl : this.main).ok) return; const r = this.r, gl = r.gl; (refl ? this.refl : this.main).use(); const s = F * 4;
    for (const h of this.list) {
      if (!h.cnt) continue; const o = h.first * s; gl.bindVertexArray(h.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      for (let i = 0; i < 5; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, s, o + i * 16);
      gl.drawElementsInstanced(gl.TRIANGLES, h.count, h.type, 0, h.cnt); r.stats.drawCalls++;
    }
  }
}
