// The felt pocket at the bottom of the screen that rocks peek out of. Drawn in two halves so rocks sit inside it.
import { program } from './gl.js';
const VS = `uniform vec4 uBox; uniform vec2 uRes; out vec2 p; void main(){ vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1); p=mix(uBox.xy,uBox.zw,k); gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.); }`;
const FS = `in vec2 p; out vec4 o; uniform sampler2D uNoise; uniform vec4 uK; /*cx,top,halfW,lip*/ uniform vec2 uF; /*front,px*/ uniform vec3 uC; uniform vec3 uD; uniform vec3 uS; uniform vec3 uSh;
vec4 acc=vec4(0.); void lay(vec3 c,float a){ a=clamp(a,0.,1.); acc=vec4(c*a+acc.rgb*(1.-a),a+acc.a*(1.-a)); }
float felt(vec2 q){ float r=0.; for(int i=0;i<3;i++){ float a=float(i)*1.05+.3; vec2 t=mat2(cos(a),-sin(a),sin(a),cos(a))*q; r+=texture(uNoise,t*vec2(.0075,.036)+float(i)*.31).b; } return r/3.; }
void main(){ vec2 q=p-uK.xy; float hw=uK.z; float x=q.x/hw; float fz=(texture(uNoise,p*.021).b-.5)*2.6+(texture(uNoise,p*.07).a-.5)*1.4;
  float flare=hw+q.y*.055; float side=abs(q.x)-flare; float sag=7.*(1.-x*x); float f=felt(p); float e=uF.y;
  if(uF.x<.5){ // shadow on the wool, back wall and dark mouth
    float ds=max(abs(q.x-6.)-flare-1.,-(q.y-2.)); float dd=length(max(vec2(abs(q.x-5.)-flare+6.,-(q.y-10.)+6.),0.))-6.; lay(uSh,smoothstep(20.,-10.,dd)*.72);
    float back=max(side+3.,-(q.y+4.-sag*.55+(1.-abs(x))*-1.)) + fz*.5; float a=smoothstep(e,-e,back); vec3 c=uC*mix(.62,.50,abs(x))*(.72+.62*(f-.02)); c=mix(c,uD*.36,smoothstep(1.,15.,q.y+4.-sag*.55)); lay(c,a);
    float bs=q.y+1.4-sag*.55; float st=smoothstep(.38,.33,abs(fract(q.x/7.)-.5)); lay(uS*.62,smoothstep(1.,.35,abs(bs))*st*step(side,-9.)); }
  else { float ly=uK.w; float top=q.y-ly-sag; float d=max(side,-top)+fz*.55; vec2 cn=vec2(side+9.,-top+9.); if(cn.x>0.&&cn.y>0.) d=max(d,length(cn)-9.+fz*.4); 
    float a=smoothstep(e*1.2,-e*1.2,d); if(d>0.&&d<9.) lay(uD*.25,smoothstep(7.,0.,length(vec2(max(side,0.),max(-top,0.)))-1.)*.0);
    float dep=-d; vec3 c=uC*(.79+.44*f); c*=1.+.10*(texture(uNoise,p*.0065).r-.5); c*=1.06-.0042*q.y; c*=.93+.13*(1.-x*.6)*.7;
    float roll=smoothstep(5.,0.,dep); c*=1.-.26*roll*roll; c*=1.+.13*smoothstep(1.2,3.6,dep)*smoothstep(7.5,3.6,dep)*step(top,16.);
    float hem=top-17.; c*=1.-.30*smoothstep(3.6,.2,hem)*step(0.,hem); c*=1.-.18*smoothstep(-1.6,0.,hem)*step(hem,0.); if(hem<0.) c*=1.05;
    lay(c,a);
    // two rows of running stitches round the hem and one down the sides
    for(int i=0;i<2;i++){ float ln=i==0?top-13.4:top-5.4; float mk=step(side,-7.); float ps=abs(fract(q.x/8.6+float(i)*.5)-.5)*8.6; float s2=length(vec2(max(ps-2.0,0.),ln))-1.05; float sh=length(vec2(max(ps-2.2,0.),ln-1.5))-1.3; lay(uD*.40,smoothstep(1.2,-.6,sh)*.6*mk*a); float tw=.80+.20*sin((q.x+ln)*3.4); lay(uS*tw*(1.-.18*ln),smoothstep(e,-e,s2)*mk*a); }
    { vec2 c=q-vec2(0.,ly+mix(48.,54.,.5)); float a5=atan(c.x,-c.y); float r5=length(c); float seg5=6.2831853/5.; float t5=abs(mod(a5+seg5*.5,seg5)-seg5*.5)/(seg5*.5); float rad=mix(16.,9.2,smoothstep(0.,1.,t5)); float ln=(r5-rad)*.84; float run=floor(r5*0.+fract(a5/6.2831853+.5)*20.); float ph=abs(fract(a5/6.2831853*20.+.5)-.5)*2.; float mk2=smoothstep(.70,.62,ph); lay(uD*.55,smoothstep(1.4,-.4,abs(ln-1.1)-.8)*.55*mk2*a); lay(uS*(.82+.18*sin((c.x+c.y)*3.2)),smoothstep(e,-e,abs(ln)-.95)*mk2*a); }
    { float ln=side+6.; float mk=smoothstep(18.,19.,top); float ps=abs(fract(q.y/8.6)-.5)*8.6; float s2=length(vec2(max(ps-2.0,0.),ln))-1.05; float sh=length(vec2(max(ps-2.2,0.),ln-1.2))-1.3; lay(uD*.40,smoothstep(1.2,-.6,sh)*.6*mk*a); lay(uS*(.80+.20*sin((q.y+ln)*3.4)),smoothstep(e,-e,s2)*mk*a); }
  }
  if(acc.a<.003) discard; o=acc; }`;
export class Pocket {
  init(gl, noise) { this.gl = gl; this.noise = noise; this.pr = program(gl, 'pocket', VS, FS); }
  draw(front, view, theme, cx, top, hw, lip) {
    const gl = this.gl, u = this.pr.u; gl.useProgram(this.pr.p); gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.uniform1i(u.uNoise, 1);
    gl.uniform2f(u.uRes, view.w, view.h); gl.uniform4f(u.uBox, cx - hw - 34, top - 22, cx + hw + 40, view.h + 2); gl.uniform4f(u.uK, cx, top, hw, lip); gl.uniform2f(u.uF, front ? 1 : 0, 0.75 / view.dpr);
    gl.uniform3fv(u.uC, theme.pocket); gl.uniform3fv(u.uD, theme.pocketDeep); gl.uniform3fv(u.uS, theme.stitch); gl.uniform3f(u.uSh, theme.deep[0] * 0.3, theme.deep[1] * 0.3, theme.deep[2] * 0.3);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
