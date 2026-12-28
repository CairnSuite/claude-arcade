// Thread: every line in the game is yarn. One dynamic strip, drawn in ranges.
import { program } from './gl.js';
const VS = `layout(location=0) in vec2 a; layout(location=1) in vec4 b; layout(location=2) in vec4 d; layout(location=3) in vec4 c;
uniform vec4 uM; uniform vec2 uT; uniform vec2 uRes; out vec4 vb; out vec4 vd; out vec4 vc;
void main(){ vec2 s=vec2(dot(uM.xy,a),dot(uM.zw,a))+uT; gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.); vb=b; vd=d; vc=c; }`;
// vb: s along, v across (-1..1), half width, mode. vd: dash, gap, light angle term, spare
const FS = `in vec4 vb; in vec4 vd; in vec4 vc; out vec4 o; uniform float uPx; uniform float uTime;
float h1(float x){ return fract(sin(x*91.7)*4375.5); }
void main(){
  float s=vb.x, hw=vb.z, mode=vb.w; float v=vb.y*(hw+uPx*1.5); float e=uPx*.75;
  if(mode>2.5){ // satin ribbon (aurora)
    float x=vb.y*.5+.5; float st=.90+.10*sin(s*.9+x*3.)*sin(s*.37+1.3); st*=.72+.28*sin(s*.16+uTime*.3); float sheen=pow(max(0.,sin(s*.11+x*2.6+uTime*.35)),3.);
    float edge=smoothstep(0.,.14,x)*smoothstep(1.,.18,x); float stitch=smoothstep(.05,.02,abs(x-.12))*step(fract(s*.12),.6);
    vec3 col=mix(vc.rgb,vc.rgb*1.25+vec3(.12,.16,.1),sheen); float al=vc.a*edge*st; al=max(al,vc.a*stitch*.8);
    o=vec4(col*al*1.12,al*.42); return; }
  float per=vd.x+vd.y; float al, q=0., cap=1.;
  if(vd.x>0.){ float k=floor(s/per); float x=s-k*per-per*.5; float hl=vd.x*.5-hw; 
    float jit=(h1(k)-.5); float vv=v-jit*hw*.35; q=max(abs(x)-hl,0.); float r=length(vec2(q,vv));
    al=smoothstep(hw+e,hw-e,r); v=vv; cap=1.-.36*smoothstep(hl-hw*1.6,hl+hw,abs(x));
  } else al=smoothstep(hw+e,hw-e,abs(v));
  if(mode>.5&&mode<1.5){ float r=vd.x>0.?length(vec2(q,v)):abs(v); al=smoothstep(hw,hw*.15,r)*vc.a; o=vec4(vc.rgb*al,al); return; }
  float n=clamp(v/hw,-1.,1.); float z=sqrt(max(0.,1.-n*n));
  float tw=mode>1.5?0.:sin((s/hw)*1.55+n*2.1); // ply twist
  float lit=.70+.36*z-.22*n*vd.z; lit*=1.+.15*tw; lit*=cap;
  vec3 col=vc.rgb*lit; if(mode>1.5) col+=vec3(1.,.95,.85)*.35*smoothstep(.35,.0,abs(n+.35*vd.z));
  al*=vc.a; o=vec4(col*al,al);
}`;
const F = 14, CAP = 16000;
export class Threads {
  constructor() { this.d = new Float32Array(CAP * F); this.n = 0; this.px = 1; }
  init(gl) {
    this.gl = gl; this.pr = program(gl, 'thread', VS, FS);
    this.vao = gl.createVertexArray(); this.vb = gl.createBuffer();
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, this.d.byteLength, gl.DYNAMIC_DRAW);
    const size = [2, 4, 4, 4]; let off = 0;
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size[i], gl.FLOAT, false, F * 4, off); off += size[i] * 4; }
    gl.bindVertexArray(null);
  }
  begin(px) { this.n = 0; this.px = px; }
  vert(x, y, s, v, hw, mode, dash, gap, lt, c, a) {
    const i = this.n++ * F, f = this.d;
    f[i] = x; f[i + 1] = y; f[i + 2] = s; f[i + 3] = v; f[i + 4] = hw; f[i + 5] = mode; f[i + 6] = dash; f[i + 7] = gap; f[i + 8] = lt; f[i + 9] = 0;
    f[i + 10] = c[0]; f[i + 11] = c[1]; f[i + 12] = c[2]; f[i + 13] = a;
  }
  // P: flat xy array. a0/a1: alpha at both ends. w0/w1: width factor at both ends. ox,oy: offset.
  line(P, n, c, hw, { dash = 0, gap = 0, phase = 0, a0 = 1, a1 = 1, w0 = 1, w1 = 1, mode = 0, ox = 0, oy = 0 } = LINE) {
    if (n < 2 || this.n + n * 2 + 2 > CAP) return;
    let s = phase, px = 0, py = 0; const pad = this.px * 1.5;
    for (let i = 0; i < n; i++) {
      const x = P[i * 2], y = P[i * 2 + 1], k = i / (n - 1);
      const ia = i ? i - 1 : 0, ib = i < n - 1 ? i + 1 : i;
      let tx = P[ib * 2] - P[ia * 2], ty = P[ib * 2 + 1] - P[ia * 2 + 1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      if (i) s += Math.hypot(x - px, y - py); px = x; py = y;
      const h = hw * (w0 + (w1 - w0) * k), e = mode === 3 ? h : h + pad, a = a0 + (a1 - a0) * k, lt = (tx - ty) * 0.7071 * -1;
      const nx = -ty * e, ny = tx * e;
      if (!i) this.vert(x + nx + ox, y + ny + oy, s, 1, h, mode, dash, gap, lt, c, a);
      this.vert(x + nx + ox, y + ny + oy, s, 1, h, mode, dash, gap, lt, c, a);
      this.vert(x - nx + ox, y - ny + oy, s, -1, h, mode, dash, gap, lt, c, a);
      if (i === n - 1) this.vert(x - nx + ox, y - ny + oy, s, -1, h, mode, dash, gap, lt, c, a);
    }
  }
  upload() { const gl = this.gl; if (!this.n) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.d, 0, this.n * F); }
  draw(from, to, view, time) {
    if (to - from < 4) return; const gl = this.gl, u = this.pr.u;
    gl.useProgram(this.pr.p); gl.bindVertexArray(this.vao);
    gl.uniform4f(u.uM, view.a, view.b, view.c, view.d); gl.uniform2f(u.uT, view.tx, view.ty); gl.uniform2f(u.uRes, view.w, view.h);
    gl.uniform1f(u.uPx, view.px); gl.uniform1f(u.uTime, time); gl.drawArrays(gl.TRIANGLE_STRIP, from, to - from);
  }
}
const LINE = {};
