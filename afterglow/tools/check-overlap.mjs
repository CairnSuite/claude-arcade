// Proves that words, hints, markers and the top readouts never sit on top of each other.
//   node tools/check-overlap.mjs [small,phone,landscape,desktop] [goal]     (uses port 4134 unless PORT is set; one Chrome, about a minute)
// On every frame it throws random praise, slips, hints and moving markers at the real UI (src/ui/demo.html), measures every visible box,
// and fails on any overlap, any words off the screen, more than two word groups at once, or a console error.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { open } from './browser.mjs';
const PORT = Number(process.env.PORT) || 4134, SIZES = { small: [360, 640, 2], phone: [390, 844, 2], landscape: [844, 390, 2], desktop: [1440, 900, 1] };
const pick = (process.argv[2] || Object.keys(SIZES).join()).split(',').filter(z => SIZES[z]);
const STRESS = `(async()=>{const T=['Great bloom','Four fireflies','Perfect circle','Figure eight','Three in a row','Nine fireflies','Big bloom','Night holds on','+12 seconds'],C=['Marmalade hops on','Broom is in love','Bouquet of eight','Everything awake','Bring the horses home','Build a snowman','Ride every vent'],K=['bloom','bouquet','perfect','chain'],R=Math.random,W=innerWidth,H=innerHeight,bad=[],seen={words:0,slips:0,marks:0,hints:0,max:0,aside:0};
 const mk=Array.from({length:4},(_,i)=>({x:0,y:0,angle:0,kind:['lamp','cat','heart','broom'][i],on:true,t:R()*6})),h={glow:.5,heart:false,chain:0,chainT:0,bouquet:0,stamps:[true,false,false],mode:'nights',clock:70,showClock:true};let thumb=false,hint=null,n=0,t0=performance.now();ui.setNight(2);
 const vis=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x);if(c.visibility==='hidden'||c.display==='none'||+c.opacity<.03)return false}return true},rect=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom}},X=(a,b)=>a.l<b.r-.5&&a.r>b.l+.5&&a.t<b.b-.5&&a.b>b.t+.5;
 while(n<500&&performance.now()-t0<15000){await new Promise(requestAnimationFrame);n++;
  if(R()<.09){const x=R()*W,y=R()*H,k=1+(R()*3|0);for(let i=0;i<k;i++)ui.toast(T[R()*T.length|0],{x,y,kind:K[R()*4|0]})}
  if(R()<.03)ui.toast(C[R()*C.length|0],R()<.5?{kind:'stamp'}:{x:R()*W,y:R()*H,kind:'cat'});
  if(R()<.025){hint=R()<.4?null:['steer','circle','heart','broom'][R()*4|0];ui.hint(hint,hint==='heart'?{name:['the Ferris wheel','the hot air balloon','the sign'][R()*3|0]}:undefined)}
  if(R()<.03){thumb=!thumb;ui.stick({on:thumb,x:W*(.2+R()*.6),y:H*(.6+R()*.3),dx:20,dy:5})}
  if(R()<.05){h.chain=h.chain>5?0:h.chain+1}h.glow=(n%600)/600;h.heart=n%400>200;ui.hud(h);
  for(const m of mk){m.t+=.02;m.x=W/2+Math.cos(m.t)*W;m.y=H/2+Math.sin(m.t*1.3)*H;m.angle=m.t;if(R()<.005)m.on=!m.on}ui.markers(mk);
  const w=[...document.querySelectorAll('.toast')].filter(vis),groups=w.map(e=>({k:'word:'+e.textContent,e,r:rect(e)})),out=[...groups],hs=document.querySelector('.hint');
  for(const e of hs.querySelectorAll('p,.g-thumb,.g-keys,.target'))if(e.offsetWidth&&vis(e))out.push({k:'hint',r:rect(e)});
  for(const e of document.querySelectorAll('.mk.on:not(.aside) b'))if(vis(e))out.push({k:'mark',r:rect(e)});
  for(const e of document.querySelectorAll('.htop .round,.htop .st,.htop .dn,.htop .ln,.htop .hl,.htop .ch b'))if(e.offsetWidth&&vis(e))out.push({k:'hud',r:rect(e)});
  seen.words+=groups.length;seen.max=Math.max(seen.max,w.length);seen.marks+=out.filter(o=>o.k==='mark').length;seen.hints+=hs.classList.contains('on');seen.aside+=document.querySelectorAll('.mk.aside.on').length;
  for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){const a=out[i],b=out[j];if(a.k===b.k&&!a.k.startsWith('word'))continue;if((a.k==='hud'&&b.k==='hud'))continue;if(X(a.r,b.r))bad.push([a.k,b.k,a.r,b.r])}
  for(const g of groups)if(g.r.l<0||g.r.r>W||g.r.t<0||g.r.b>H)bad.push(['off screen',g.k,g.r]);
 }return {n,seen,bad:bad.length,first:bad.slice(0,3)}})()`;

// The moment players hit: the last lantern fills, praise is on screen, and the thumb lifts or lands while the goal prompt arrives.
const GOAL = `(async()=>{const W=innerWidth,H=innerHeight,rect=e=>{const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom}},vis=e=>{for(let x=e;x&&x!==document.body;x=x.parentElement){const c=getComputedStyle(x);if(c.visibility==='hidden'||c.display==='none'||+c.opacity<.03)return false}return true},wait=t=>new Promise(r=>setTimeout(r,t));
 const names=['the sign','the big screen','the Ferris wheel','the lighthouse','the balloon','the pine tree'],praise=['Eight fireflies','Great bloom','Perfect circle','Figure eight','Three in a row','Big bloom','Pretty','Night holds on'],bad=[];let n=0,shown=0,cases=0;
 for(let i=0;i<24;i++){const name=names[i%6],text=praise[(i*5+(i>>3))%8],before=i%2===0,lift=i%3,at=[.16,.3,.45,.62,.8][i%5];cases++;ui.hint(null);ui.stick({on:before,x:W/2,y:H*.75,dx:0,dy:9});await wait(340);
  ui.toast(text,{x:W*(.2+.6*((i*7%10)/10)),y:H*at,kind:'bouquet'});if(i%4===1)ui.toast('Great bloom',{x:W/2,y:H*at,kind:'bloom'});await wait(lift*60);ui.hint('heart',{name});ui.stick({on:!before,x:W/2,y:H*.75,dx:0,dy:9});let late=null;const t0=performance.now();
  while(performance.now()-t0<560){await new Promise(requestAnimationFrame);n++;if(!late&&performance.now()-t0>200)late=ui.toast(praise[(i+3)%8],{x:W/2,y:H*at,kind:'perfect'})||1;const p=document.querySelector('.hint p');if(!p||!vis(p))continue;shown++;for(const e of document.querySelectorAll('.toast'))if(vis(e)){const a=rect(p),b=rect(e);if(a.l<b.r-1&&a.r>b.l+1&&a.t<b.b-1&&a.b>b.t+1)bad.push([name,e.textContent,a,b])}}}
 ui.hint('heart',{name:'the sign'});await wait(3200);const last=document.querySelector('.hint p');return {n,cases,shown,arrives:!!last&&vis(last),bad:bad.length,first:bad.slice(0,2)}})()`;

let fails = 0, p; const ok = (c, m, x) => { console.log(c ? 'ok  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); if (!c) fails++; };
const srv = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url))], { env: { ...process.env, PORT }, stdio: 'pipe' });
try {
  if (!pick.length) throw new Error('no such size');
  await new Promise((r, j) => { srv.stdout.once('data', r); srv.once('exit', () => j(new Error(`port ${PORT} is busy`))); });
  p = await open('about:blank', { size: 'phone' });
  for (const z of pick) {
    const [w, h, d] = SIZES[z], touch = z !== 'desktop'; p.w = w; p.h = h;
    await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: d, mobile: touch }); await p.send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
    await p.send('Page.navigate', { url: `http://localhost:${PORT}/src/ui/demo.html?bar=0&s=clock&z=${z}` });
    let up = false; for (let i = 0; i < 400 && !up; i++) { up = await p.eval(`window.ready===true&&location.search.includes("z=${z}")`).catch(() => false); if (!up) await p.sleep(50); }
    if (!up) throw new Error('the demo page did not load at ' + z);
    await p.sleep(250);
    const g = await p.eval(GOAL); ok(!g.bad && g.arrives, `${z}: goal prompt against praise, ${g.cases} cases, ${g.n} frames, ${g.bad} overlaps, prompt ${g.arrives ? 'arrives' : 'NEVER SHOWS'}`, g);
    if (process.argv[3] === 'goal') continue; const r = await p.eval(STRESS);
    ok(r.bad === 0 && r.seen.max <= 2 && r.n >= 200 && r.seen.words > 50, `${z}: ${r.n} frames, ${r.seen.words} words, ${r.seen.marks} markers, ${r.seen.hints} hint frames, ${r.bad} overlaps`, r);
  }
  ok(!p.errors.length, 'console clean', [...new Set(p.errors)].slice(0, 4));
} catch (e) { fails++; console.log('CRASH', e.message); } finally { await p?.close(); srv.kill(); console.log(fails ? 'FAILED ' + fails : 'ALL OK'); process.exit(fails ? 1 : 0); }
