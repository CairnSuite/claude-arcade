// Small WebGL2 helpers shared by the renderer passes.
export const TAU = Math.PI * 2;
export const SUN = -2.36;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

const pending = new Set();
export function compiled(gl) { const x = gl.getExtension('KHR_parallel_shader_compile'); if (!x || gl.isContextLost()) return true; for (const p of pending) if (!gl.isProgram(p) || gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) pending.delete(p); return !pending.size; }
export function program(gl, name, vs, fs) {
  const head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, head + src); gl.compileShader(s); return s;
  };
  const v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  pending.add(p);
  // Status and uniforms are read on first use, so every program can compile side by side at startup.
  let u = null;
  return { p, get u() {
    if (u) return u;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(v) || ''} ${gl.getShaderInfoLog(f) || ''} ${gl.getProgramInfoLog(p) || ''}`);
    gl.deleteShader(v); gl.deleteShader(f); u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, nm); }
    return u;
  } };
}

export function target(gl, w, h, { mip = false, wrap = gl.CLAMP_TO_EDGE } = {}) {
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fb, w, h };
}

export const FULL_VS = `out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,0.,1.); }`;

// Tileable clay relief: r,g two fbm fields, b,a surface normal xy (lumps, thumb dents and fingerprints).
const NOISE_FS = `in vec2 v; out vec4 o;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p,float per,float s){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  vec2 a=mod(i,per)+s, b=mod(i+1.,per)+s;
  return mix(mix(h2(a),h2(vec2(b.x,a.y)),f.x),mix(h2(vec2(a.x,b.y)),h2(b),f.x),f.y); }
float fbm(vec2 p,float per,float s){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(p*per,per,s+float(i)*17.3); per*=2.; a*=.5; } return r/.97; }
float height(vec2 p){
  float h=fbm(p,5.,3.1)*.9 + vn(p*13.,13.,9.7)*.34;
  h+= (vn(p*90.,90.,4.4)-.5)*.022 + (vn(p*200.,200.,8.4)-.5)*.012;
  for(int i=0;i<7;i++){
    vec2 c=vec2(h2(vec2(float(i),1.7)),h2(vec2(float(i),7.9)));
    vec2 d=p-c; d-=floor(d+.5); float a=h2(vec2(float(i),3.3))*6.28; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; d.x*=1.45;
    float R=.085, l=length(d); float m=smoothstep(R,R*.35,l);
    float w=length(d*vec2(1.,1.+.5*smoothstep(0.,R,d.y))+vec2(0.,.012))+ (vn(p*22.,22.,2.)-.5)*.012;
    h-=m*.10; h+=m*.0045*sin(w*640.);
  }
  return h; }
void main(){ float e=1./512.; float h=height(v);
  vec2 g=vec2(height(v+vec2(e,0.))-h,height(v+vec2(0.,e))-h)/e;
  o=vec4(fbm(v,4.,21.),fbm(v,7.,55.),clamp(.5-g*.055,0.,1.)); }`;

export function clayNoise(gl) {
  const pr = program(gl, 'noise', FULL_VS, NOISE_FS);
  const t = target(gl, 512, 512, { mip: true, wrap: gl.REPEAT });
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, 512, 512); gl.disable(gl.BLEND);
  gl.useProgram(pr.p); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteProgram(pr.p); gl.deleteFramebuffer(t.fb);
  return t.tex;
}
