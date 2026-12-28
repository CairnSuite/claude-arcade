// The how-to: a little linen picture book. One page per idea, a looping picture on each, few words.
// howTo(ui, { onClose, inApp }) lays it on the UI's own sheet stack (or straight into #ui when there is none) and returns { close, go }.
import { lettering as T, glyphPath, wrap } from './type.js';
import * as UIX from './ui.js';
import { outfitCost } from './save.js';

const TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const win = (a, b, c, d, x) => sm(a, b, x) * (1 - sm(c, d, x));                      // up between a and b, down between c and d
const el = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const k in at) { if (k === 'class') e.className = at[k]; else if (k.startsWith('on')) e[k] = at[k]; else if (at[k] != null) e.setAttribute(k, at[k]); } e.append(...kids.filter(Boolean)); return e; };
const glyph = (d) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', 24); s.setAttribute('height', 24); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); return s; };
const PET = () => UIX.PETALS || ['#df7d63', '#e0ad45', '#9b8cc9'];
const INK = '#33463a', GOLD = '#dd9d22', SKIN = '#f6d9bd', SKIN2 = '#e3b796';

// ---------- brushes ----------
let K = 1;                                                                           // px per picture unit, set by fit()
function fit(g, W, H, vw = 160, vh = 120) { K = Math.min(W / vw, H / vh); g.translate(W / 2, H / 2); g.scale(K, K); return K; }
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); };
const disc = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } };
const oval = (g, x, y, rx, ry, fill, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } };
const line = (g, pts, stroke, w = 1.6, dash) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.strokeStyle = stroke; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
const glyphs = new Map();
function word(g, text, x, y, { size = 6, align = 'center', color = INK, width = Infinity, weight = 540, min = 12.5 } = {}) {   // our own lettering on the canvas, never smaller than 12.5px of cap height
  size = Math.max(size, min / K); const lines = width < Infinity ? wrap(text, { size, weight, width }) : [text];
  lines.forEach((s, i) => { const key = s + '|' + size.toFixed(2) + '|' + weight; let p = glyphs.get(key); if (!p) glyphs.set(key, (p = glyphPath(s, { size, weight })));
    g.save(); g.translate(align === 'center' ? x - p.width / 2 : align === 'right' ? x - p.width : x, y + i * size * 1.55); g.strokeStyle = color; g.lineWidth = p.strokeWidth; g.lineCap = g.lineJoin = 'round'; g.stroke(p.path); g.restore(); });
  return lines.length;
}
let blades = null;
function daisy(g, x, y, r) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; oval(g, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.46, r * 0.24, '#fffdf6', a); } disc(g, x, y, r * 0.32, '#f2c545'); }
function ground(g, W, H, a = '#8cc463', b = '#69a94c', flowers = true) {
  const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, a); f.addColorStop(1, b); g.fillStyle = f; g.fillRect(0, 0, W, H);
  if (!blades) { blades = document.createElement('canvas'); blades.width = blades.height = 160; const q = blades.getContext('2d'); q.lineCap = 'round'; let sd = 11; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1500; i++) { const x = R() * 160, y = R() * 160, l = 3 + R() * 4.5, lean = (R() - 0.5) * 3; q.strokeStyle = R() < 0.5 ? `rgba(225,250,170,${0.1 + R() * 0.16})` : `rgba(30,84,36,${0.08 + R() * 0.14})`; q.lineWidth = 0.9 + R() * 0.7; for (const ox of [-160, 0, 160]) for (const oy of [-160, 0, 160]) { q.beginPath(); q.moveTo(x + ox, y + oy); q.lineTo(x + ox + lean, y + oy - l); q.stroke(); } } }
  g.save(); g.scale(0.5, 0.5); g.fillStyle = g.createPattern(blades, 'repeat'); g.fillRect(0, 0, W * 2, H * 2); g.restore();
  if (flowers) [[0.07, 0.07], [0.93, 0.09], [0.05, 0.93], [0.95, 0.9], [0.9, 0.5]].forEach(([u, v], i) => daisy(g, u * W + (i % 2) * 3, v * H, 4.6 + (i % 3) * 0.7));
}
function stripes(g, warp = () => 0, tone = 'rgba(236,255,190,.2)') {                // mown bands that slide with the blanket
  g.fillStyle = tone;
  for (let x = -208; x < 208; x += 32) { g.beginPath(); for (let y = -150; y <= 150; y += 6) g.lineTo(x + warp(x, y), y); for (let y = 150; y >= -150; y -= 6) g.lineTo(x + 16 + warp(x + 16, y), y); g.fill(); }
}
function hem(g, W, H, color = 'rgba(255,255,240,.6)') { g.save(); g.setTransform(devicePixelRatio > 1 ? 2 : 1, 0, 0, devicePixelRatio > 1 ? 2 : 1, 0, 0); rr(g, 6, 6, W - 12, H - 12, 12); g.strokeStyle = color; g.lineWidth = 1.8; g.lineCap = 'round'; g.setLineDash([5, 5.5]); g.stroke(); g.restore(); }
const dent = (g, x, y, r, a) => { if (a <= 0.01) return; const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(38,66,34,${0.62 * a})`); f.addColorStop(0.6, `rgba(38,66,34,${0.3 * a})`); f.addColorStop(1, 'rgba(38,66,34,0)'); oval(g, x, y, r, r * 0.8, f); };
const sprites = new Map();
function nod(g, x, y, d = 20, { asleep = false, outfit = 0, lift = 0, alpha = 1, squash = 0 } = {}) {   // the real Nod, painted once and kept
  const key = outfit + (asleep ? 'z' : 'a'); let c = sprites.get(key);
  if (c === undefined) { try { c = document.createElement('canvas'); UIX.drawNod(c, 120, outfit, { asleep, dpr: 2 }); } catch { c = null; } sprites.set(key, c); }
  g.save(); g.globalAlpha *= alpha; oval(g, x + 1, y + d * 0.47, d * 0.5 * (1 - lift * 0.02), d * 0.17, `rgba(30,48,30,${0.3 - Math.min(0.2, lift * 0.012)})`);
  g.translate(x, y - lift); g.scale(1 + squash, 1 - squash);
  if (c) { const s = d / 0.67; g.drawImage(c, -0.51 * s, -0.615 * s, s, s); } else { disc(g, 0, 0, d / 2, '#fbecd0'); g.fillStyle = '#d9694f'; g.beginPath(); g.moveTo(-d * 0.4, -d * 0.3); g.quadraticCurveTo(0, -d * 1.1, d * 0.5, -d * 0.55); g.lineTo(d * 0.4, -d * 0.3); g.fill(); }
  g.restore();
}
function finger(g, x, y, down = 1, alpha = 1) {                                      // a fingertip coming in from the lower right; down 0..1
  if (alpha <= 0.01) return; g.save(); g.globalAlpha *= alpha; const up = 1 - down;
  oval(g, x + 3 + up * 5, y + 4 + up * 7, 8, 5, `rgba(30,48,30,${0.28 - up * 0.14})`);
  g.translate(x + up * 3, y - up * 9); g.rotate(-0.62); g.scale(1, 1 - down * 0.05);
  rr(g, -6.5, -5, 13, 46, 6.5); g.fillStyle = SKIN; g.fill(); g.strokeStyle = 'rgba(120,80,60,.55)'; g.lineWidth = 1; g.stroke();
  oval(g, 0, 48, 15, 13, SKIN); g.stroke(); rr(g, -5.6, -4, 11.2, 30, 5.6); g.fillStyle = SKIN; g.fill();
  rr(g, -3.8, -3, 7.6, 8.5, 3.6); g.fillStyle = '#fdeee0'; g.fill(); g.strokeStyle = 'rgba(120,80,60,.35)'; g.lineWidth = 0.7; g.stroke(); line(g, [[-4, 15], [4, 15]], SKIN2, 0.9); line(g, [[-4, 17.5], [4, 17.5]], SKIN2, 0.9);
  g.restore();
}
function ring(g, x, y, p, color = 'rgba(255,255,240,.9)') { if (p <= 0 || p >= 1) return; g.beginPath(); g.ellipse(x, y, 5 + p * 14, 4 + p * 11, 0, 0, TAU); g.strokeStyle = color; g.globalAlpha = (1 - p) * 0.9; g.lineWidth = 1.6; g.stroke(); g.globalAlpha = 1; }
function bed(g, x, y, s = 1) {                                                       // the game's bed: a round basket from above, cream pillow, blue striped blanket, a lamp on a pole and an orange pennant
  g.save(); g.translate(x, y); g.scale(s, s); oval(g, 1.5, 4, 18, 13, 'rgba(24,48,26,.3)');
  oval(g, 0, 0, 17, 13.5, '#c08a54'); g.strokeStyle = '#8a5a34'; g.lineWidth = 1; g.stroke(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; line(g, [[Math.cos(a) * 14.6, Math.sin(a) * 11.3], [Math.cos(a) * 16.6, Math.sin(a) * 13.1]], '#8a5a34', 0.8); }
  oval(g, 0, 0, 14, 10.8, '#7d5231'); oval(g, 0, -1.5, 10.5, 7.2, '#fbf3df'); g.strokeStyle = 'rgba(120,96,60,.4)'; g.lineWidth = 0.7; g.stroke();
  g.save(); g.beginPath(); g.ellipse(0, 0, 13.6, 10.4, 0, 0.08, Math.PI - 0.08); g.quadraticCurveTo(0, 5.5, 13.5, 1); g.closePath(); g.clip(); g.fillStyle = '#fbfaf2'; g.fillRect(-15, -2, 30, 15); g.fillStyle = '#5c86c8'; for (let i = -14; i < 15; i += 4.4) g.fillRect(i, -2, 2.2, 15); g.restore();
  line(g, [[13, -6], [13, -36]], '#efe6cf', 1.5); line(g, [[13.6, -6], [13.6, -36]], 'rgba(90,70,50,.3)', 0.5); g.beginPath(); g.moveTo(13.6, -33); g.quadraticCurveTo(23, -32, 30, -27.5); g.quadraticCurveTo(22, -26, 13.6, -24.5); g.closePath(); g.fillStyle = '#ee7a45'; g.fill(); line(g, [[14.5, -28.6], [26, -27.8]], 'rgba(255,240,220,.8)', 0.9);
  disc(g, 13.3, -37.5, 2.9, '#fff7dc'); g.strokeStyle = 'rgba(120,96,60,.5)'; g.lineWidth = 0.6; g.stroke(); disc(g, 13.3, -37.5, 1, '#f2c545'); g.restore();
}
function puff(g, x, y, r = 5, a = 1) { if (a <= 0.01) return; g.save(); g.globalAlpha *= a; oval(g, x + 0.6, y + r * 0.9, r * 0.8, r * 0.28, 'rgba(24,48,26,.25)'); const f = g.createRadialGradient(x, y, r * 0.15, x, y, r * 1.15); f.addColorStop(0, '#ffffff'); f.addColorStop(0.62, 'rgba(255,255,255,.93)'); f.addColorStop(1, 'rgba(255,255,255,0)'); disc(g, x, y, r * 1.15, f);
  for (let i = 0; i < 14; i++) { const q = i * 2.4, d = r * (0.35 + (i * 7 % 10) / 16); disc(g, x + Math.cos(q) * d, y + Math.sin(q) * d, 0.5, 'rgba(214,222,206,.9)'); } g.restore(); }
function petal(g, x, y, r, rot, color, ghost = false) { g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-r * 0.62, -r * 0.35, -r * 0.5, -r, 0, -r * 1.08); g.bezierCurveTo(r * 0.5, -r, r * 0.62, -r * 0.35, 0, 0);
  if (ghost) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(); g.strokeStyle = 'rgba(80,90,80,.5)'; g.lineWidth = 0.8; g.setLineDash([2, 2.4]); g.stroke(); g.setLineDash([]); } else { g.fillStyle = color; g.fill(); line(g, [[0, -r * 0.2], [0, -r * 0.85]], 'rgba(255,250,238,.8)', 0.8, [1.8, 1.9]); } g.restore(); }
function flower(g, x, y, r, got = [1, 1, 1], pop = [1, 1, 1]) { const P = PET(); for (let i = 0; i < 3; i++) { const a = (i - 1) * TAU / 3; petal(g, x, y, r, a, P[i], true); if (got[i]) petal(g, x, y, r * clamp(pop[i], 0, 1.1), a, P[i]); } disc(g, x, y, r * 0.24, '#f3dd9c'); line(g, [[x - r * 0.08, y - r * 0.08], [x + r * 0.08, y + r * 0.08]], '#a87a34', 0.8); }
function pips(g, x, y, n, lit = n, color = INK, s = 1) { for (let i = 0; i < n; i++) line(g, [[x + i * 4.2 * s, y - 4 * s], [x + i * 4.2 * s + 0.6 * s, y + 4 * s]], i < lit ? color : 'rgba(60,70,60,.28)', 1.9 * s); }
function tag(g, x, y, w, h, fill = '#f1ecdc') { g.save(); g.shadowColor = 'rgba(22,24,38,.28)'; g.shadowBlur = 3 * K; g.shadowOffsetY = 1.5 * K; rr(g, x, y, w, h, 5); g.fillStyle = fill; g.fill(); g.restore(); rr(g, x + 2, y + 2, w - 4, h - 4, 3.4); g.strokeStyle = '#c0704a'; g.lineWidth = 0.8; g.setLineDash([2.2, 2.4]); g.stroke(); g.setLineDash([]); }
const dots = (g, x0, y0, x1, y1, n, a = 1) => { if (a <= 0.01 || Math.abs(x1 - x0) + Math.abs(y1 - y0) < 3) return; g.save(); g.globalAlpha *= a; line(g, [[x0, y0 + 0.8], [x1, y1 + 0.8]], 'rgba(90,60,10,.35)', 2.6, [4.2, 3.4]); line(g, [[x0, y0], [x1, y1]], '#f6c64a', 2.3, [4.2, 3.4]); g.restore(); };

// ---------- the pictures ----------
function sPress(g, t, W, H) {
  ground(g, W, H); fit(g, W, H, 132, 110); const p = (t % 4.6) / 4.6, dn = win(0.1, 0.2, 0.62, 0.7, p), roll = sm(0.26, 0.6, p), x = lerp(-38, 24, roll), fade = 1 - sm(0.92, 1, p), hold = win(0.1, 0.2, 0.84, 0.97, p);
  stripes(g, (sx, sy) => (30 - sx) * 0.16 * hold * Math.exp(-((sx - 30) ** 2 + (sy - 6) ** 2) / 900)); dent(g, 30, 6, 24, hold);
  if (roll > 0 && roll < 1) dots(g, x + 8, 6, 26, 6, 5, 0.8); nod(g, x, 4 + sm(0.45, 0.6, p) * 2, 22, { asleep: p < 0.2, alpha: fade + sm(0, 0.06, p) - 1 + (p < 0.5 ? 1 : 0) > 1 ? 1 : p < 0.5 ? sm(0, 0.06, p) : fade });
  ring(g, 30, 6, (p - 0.14) * 5); finger(g, 33, 9, dn, win(0.03, 0.1, 0.7, 0.78, p));
}
function sPull(g, t, W, H) {
  ground(g, W, H); fit(g, W, H); const D = 3.6, a = Math.floor(t / D) % 3, p = (t % D) / D, L = [18, 46, 84][a], go = [24, 66, 66][a], slack = 52;
  const drag = sm(0.16, 0.5, p), far = L * drag, slipped = a === 2 && far > slack, since = slipped ? p - (0.16 + 0.34 * 0.6) : 0, grip = slipped ? slack * Math.max(0, 1 - since * 9) : far * (1 - sm(0.52, 0.6, p)), fx = -34 + far;
  stripes(g, (sx, sy) => grip * Math.exp(-((sx + 34 - grip * 0.5) ** 2 / 2600 + (sy - 2) ** 2 / 900)));
  const roll = sm(0.2, 0.86, p), x = -54 + go * (1 - (1 - roll) ** 2), fade = p < 0.5 ? sm(0, 0.06, p) : 1 - sm(0.93, 1, p), aim = win(0.2, 0.3, 0.6, 0.75, p);
  if (aim > 0) dots(g, x + 9, 2, -54 + go * Math.min(1, drag * 1.15 + 0.05) + 6, 2, Math.max(2, Math.round(go * drag / 7)), aim);
  if (grip > 2) { g.beginPath(); g.ellipse(-34 + grip + 9, 2, 3.2, 16, 0, -1.3, 1.3); g.strokeStyle = 'rgba(40,70,36,.4)'; g.lineWidth = 2.2; g.lineCap = 'round'; g.stroke(); }
  if (slipped && since < 0.25) for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(-34 + slack + 8 + i * 6 + since * 60, 2, 3, 9 - i * 1.5, 0, -1.1, 1.1); g.strokeStyle = `rgba(255,255,240,${0.9 - since * 3.4})`; g.lineWidth = 1.5; g.stroke(); }
  nod(g, x, 0, 21, { alpha: fade }); finger(g, fx + 3, 5, win(0.08, 0.16, slipped ? 0.5 : 0.52, 0.6, p) * (slipped ? 0.55 : 1) + (slipped ? 0 : 0), win(0.02, 0.08, 0.62, 0.72, p));
  const says = ['short pull, short roll', 'long pull, long roll', 'too far and the grass slips free'][a], w = Math.max(84, glyphPath(says, { size: Math.max(6, 12.5 / K), weight: 540 }).width + 14); tag(g, -w / 2, -52, w, 17); word(g, says, 0, -40.6);
  for (let i = 0; i < 3; i++) { rr(g, -11 + i * 8.5, -30, i === a ? 7 : 4.6, 2.2, 1.1); g.fillStyle = i === a ? '#f7f2e2' : 'rgba(255,255,240,.5)'; g.fill(); }
}
function sBed(g, t, W, H) {
  ground(g, W, H); fit(g, W, H, 140, 110); g.translate(-14, 0); const p = (t % 5.4) / 5.4, dn = win(0.12, 0.2, 0.42, 0.5, p), go = sm(0.26, 0.56, p), fade = p < 0.5 ? sm(0, 0.06, p) : 1 - sm(0.93, 1, p), bx = 34, by = -8;
  stripes(g); g.beginPath(); g.ellipse(bx, by + 2, 40, 32, 0, 0, TAU); g.strokeStyle = 'rgba(255,255,240,.55)'; g.lineWidth = 1.3; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]);
  bed(g, bx, by, 1.3); ring(g, bx, by + 6, (p - 0.15) * 4.5);
  const x = lerp(-18, bx, go), y = lerp(16, by - 4, go), hop = Math.sin(go * Math.PI) * 12, home = go >= 1;
  nod(g, x, y + (home ? 3 : 0), home ? 15 : 21, { asleep: home, lift: hop, alpha: fade });
  if (home) for (let i = 0; i < 3; i++) { const q = ((t * 0.5 + i * 0.33) % 1); g.globalAlpha = Math.sin(q * Math.PI) * fade; word(g, 'z', bx + 14 + q * 10 + i * 3, by - 16 - q * 16, { size: 5 + i * 1.3, min: 8, color: '#fff8e6', weight: 620 }); g.globalAlpha = 1; }
  finger(g, bx + 4, by + 10, dn, win(0.04, 0.12, 0.5, 0.58, p));
}
function sCount(g, t, W, H) {
  ground(g, W, H); fit(g, W, H); const D = 4.2, a = Math.floor(t / D) % 2, p = (t % D) / D; stripes(g);
  const dn = win(0.14, 0.22, 0.62, 0.7, p), roll = a ? 0 : sm(0.28, 0.6, p), x = lerp(-44, -8, roll), fx = a ? 44 + Math.sin(p * 30) * 5 * dn : 2, fy = a ? -30 + Math.cos(p * 30) * 2 * dn : 14;
  dent(g, fx - 3, fy - 3, a ? 14 : 20, dn * (a ? 0.6 : 1)); nod(g, x, 12, 21, { asleep: !!a || p < 0.2 });
  if (a) for (let i = 0; i < 2; i++) { const q = (t * 0.45 + i * 0.5) % 1; g.globalAlpha = Math.sin(q * Math.PI); word(g, 'z', -34 + q * 8, -2 - q * 14, { size: 5.5, min: 8, color: '#fff8e6', weight: 620 }); g.globalAlpha = 1; }
  finger(g, fx, fy, dn, win(0.04, 0.12, 0.7, 0.78, p));
  const n = a ? 1 : p > 0.3 ? 1 : 0; tag(g, -72, -54, 50, 19); word(g, 'touches', -67, -41.6, { align: 'left', size: 5.2, min: 11 }); pips(g, -29 - (K > 2.4 ? 0 : 3), -44.5, 3, n, '#c0704a', 0.9);
  const show = sm(0.3, 0.4, p) * (1 - sm(0.86, 0.96, p)), says = a ? 'far away: free' : 'he moved: one touch', w = glyphPath(says, { size: Math.max(6, 12.5 / K), weight: 540 }).width + 14; const ly = a ? 34 : -28; g.globalAlpha = show; tag(g, -w / 2, ly, w, 17, a ? '#f1ecdc' : '#f6dcc8'); word(g, says, 0, ly + 11.4); g.globalAlpha = 1;
}
function sPetals(g, t, W, H, c) {
  g.fillStyle = c.dish; g.fillRect(0, 0, W, H); const wideish = W > H * 1.1; fit(g, W, H, wideish ? 236 : 164, wideish ? 108 : 172); const P = PET(), p = (t % 7) / 7, pop = [0, 1, 2].map((i) => { const q = clamp((p - 0.06 - i * 0.14) * 9); return q + Math.sin(q * Math.PI) * 0.18; });
  const fx = wideish ? -80 : 0, fy = wideish ? -4 : -38, R = wideish ? 30 : 40, rx = wideish ? -36 : -68, ry = wideish ? -34 : 14, gap = wideish ? 22 : 21;
  flower(g, fx, fy, R, [1, 1, 1], pop); const tips = [-1, 0, 1].map((i) => [fx + Math.sin(i * TAU / 3) * R * 0.62, fy - Math.cos(i * TAU / 3) * R * 0.62]);
  tips.forEach(([x, y], i) => { if (pop[i] > 0.6) word(g, String(i + 1), x, y + 2.6, { size: 6.5, min: 10, color: '#3a2a22', weight: 700 }); });
  const rows = ['he gets home', 'home within par', 'all three dandelions'];
  rows.forEach((s, i) => { const y = ry + i * gap, on = clamp(pop[i]); g.globalAlpha = 0.5 + 0.5 * on; petal(g, rx + 4, y + 6, 11, 0, P[i]); word(g, String(i + 1), rx + 4, y + 2.4, { size: 5.6, min: 9, color: '#3a2a22', weight: 700 });
    if (i === 0) bed(g, rx + 20, y + 3, 0.42); else if (i === 1) { pips(g, rx + 16, y - 1, 4, 3, INK, 0.75); } else for (let k = 0; k < 3; k++) puff(g, rx + 15 + k * 7.5, y - 3, 3, 1);
    word(g, s, rx + 36, y + 2.4, { align: 'left', size: 6.2, color: c.ink }); g.globalAlpha = 1; });
  const gy = ry + 3 * gap + 3, gl = sm(0.55, 0.75, p); rr(g, rx - 4, gy - 9, 18, 18, 4); g.fillStyle = '#a8c680'; g.fill(); rr(g, rx - 1.6, gy - 6.6, 13.2, 13.2, 2.6); g.strokeStyle = GOLD; g.lineWidth = 1.7; g.setLineDash([2.6, 2.2]); g.lineDashOffset = -t * 3; g.globalAlpha = 0.62 + 0.38 * gl; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
  pips(g, rx + 18, gy, 4, 2, INK, 0.75); word(g, 'under par: gold thread', rx + 36, gy + 2.4, { align: 'left', size: 6.2, color: c.ink }); g.globalAlpha = 1;
}

// small scenes for the two lawn pages, each drawn in a box about 60 wide and 40 tall around 0,0
const patchOf = (g, fill, rx = 27, ry = 16) => oval(g, 0, 6, rx, ry, fill);
const LAWN = [
  ['clover bounces him', (g, t) => { patchOf(g, '#3f9146'); for (let i = 0; i < 22; i++) { const x = -22 + (i * 37 % 45), y = -5 + (i * 23 % 21); if ((x / 27) ** 2 + ((y - 6) / 16) ** 2 > 0.8) continue; for (let k = 0; k < 4; k++) disc(g, x + Math.cos(k * 1.6 + i) * 1.3, y + Math.sin(k * 1.6 + i) * 1.3, 1.25, i % 3 ? '#ffffff' : '#fbe3ea'); } const b = Math.abs(Math.sin(t * 3.1)); nod(g, 0, 2, 15, { lift: b * 16, squash: b < 0.15 ? 0.12 : 0 }); }],
  ['moss keeps your dent', (g, t) => { patchOf(g, '#4d8450'); for (let i = 0; i < 60; i++) { const x = -24 + (i * 29 % 49), y = -8 + (i * 17 % 29); if ((x / 26) ** 2 + ((y - 6) / 15) ** 2 < 1) disc(g, x, y, 1.5 + (i % 3) * 0.5, i & 1 ? 'rgba(126,172,112,.6)' : 'rgba(50,104,62,.6)'); } const p = (t % 4) / 4; dent(g, -4, 6, 13, sm(0.12, 0.22, p) * (1 - sm(0.94, 1, p))); finger(g, -2, 8, win(0.12, 0.2, 0.36, 0.44, p), win(0.04, 0.12, 0.44, 0.54, p)); }],
  ['tall wheat slows him', (g, t) => { patchOf(g, '#b9bf74'); const p = (t % 4) / 4, x = lerp(-34, 30, p < 0.25 ? p * 1.2 : p > 0.8 ? 0.72 + (p - 0.8) * 1.4 : 0.3 + (p - 0.25) * 0.76); nod(g, x, 4, 14, { alpha: win(0, 0.06, 0.94, 1, p) }); for (let i = 0; i < 15; i++) { const wx = -18 + i * 2.6, sway = Math.sin(t * 1.7 + i) * 1.4 - clamp(1 - Math.abs(wx - x) / 7) * 3; line(g, [[wx, 15 + (i % 3)], [wx + sway, -3 - (i % 4)]], '#d8c86a', 1.3); oval(g, wx + sway, -4 - (i % 4), 1.1, 2.6, '#e9d77c'); } }],
  ['satin slides', (g, t) => { patchOf(g, '#cfecd0'); for (let i = 0; i < 5; i++) { g.beginPath(); for (let y = -6; y <= 18; y += 2) g.lineTo(-17 + i * 8.5 + Math.sin(y * 0.42 + i) * 2.6, y); g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.stroke(); } const p = (t % 2.6) / 2.6, x = lerp(-38, 40, p); for (let i = 1; i < 4; i++) line(g, [[x - 9 - i * 5, 2 + i * 2.2 - 4], [x - 15 - i * 5, 2 + i * 2.2 - 4]], `rgba(255,255,255,${0.8 - i * 0.2})`, 1.2); nod(g, x, 3, 14, { alpha: win(0, 0.08, 0.9, 1, p) }); }],
  ['slopes roll him downhill', (g, t) => { g.beginPath(); g.moveTo(-30, 18); g.lineTo(-30, -8); g.bezierCurveTo(-8, -8, 4, 12, 30, 13); g.lineTo(30, 18); g.closePath(); g.fillStyle = '#86ac66'; g.fill(); line(g, [[-30, -8], [-28, -8]], '#6f9457', 1); const p = (t % 3.2) / 3.2, q = sm(0.1, 0.85, p) ** 1.6, x = lerp(-24, 22, q), y = lerp(-8, 13, sm(-0.1, 0.9, q)) - 7; nod(g, x, y, 13, { alpha: win(0, 0.08, 0.92, 1, p) }); line(g, [[4, -10], [14, -3]], 'rgba(60,80,50,.55)', 1.2); line(g, [[14, -3], [10, -3.6]], 'rgba(60,80,50,.55)', 1.2); line(g, [[14, -3], [12.6, -6.8]], 'rgba(60,80,50,.55)', 1.2); }],
  ['hills breathe up and down', (g, t) => { const h = 0.5 - 0.5 * Math.cos(t * 1.5), top = 14 - h * 20; g.beginPath(); g.moveTo(-30, 15); g.bezierCurveTo(-12, 15, -12, top, 0, top); g.bezierCurveTo(12, top, 12, 15, 30, 15); g.lineTo(30, 19); g.lineTo(-30, 19); g.closePath(); g.fillStyle = '#86ac66'; g.fill(); nod(g, 0, top - 6.5, 13, { asleep: true }); for (const s of [-1, 1]) { line(g, [[s * 22, -12], [s * 22, 2]], 'rgba(60,80,50,.5)', 1.1); line(g, [[s * 22, -12], [s * 22 - 2.4, -9]], 'rgba(60,80,50,.5)', 1.1); line(g, [[s * 22, -12], [s * 22 + 2.4, -9]], 'rgba(60,80,50,.5)', 1.1); line(g, [[s * 22, 2], [s * 22 - 2.4, -1]], 'rgba(60,80,50,.5)', 1.1); line(g, [[s * 22, 2], [s * 22 + 2.4, -1]], 'rgba(60,80,50,.5)', 1.1); } }],
];
const THINGS = [
  ['water puts him back', (g, t) => { oval(g, 10, 6, 19, 12, '#8ec3d6'); const p = (t % 4.4) / 4.4; for (let i = 0; i < 2; i++) { const q = clamp((p - 0.36 - i * 0.08) * 3.2); if (q > 0 && q < 1) { g.beginPath(); g.ellipse(10, 6, 3 + q * 11, 2 + q * 7, 0, 0, TAU); g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - q)})`; g.lineWidth = 1.1; g.stroke(); } }
    const go = sm(0.1, 0.36, p), back = sm(0.62, 0.74, p); if (p < 0.4) nod(g, lerp(-24, 10, go), 2, 13, { alpha: sm(0, 0.06, p) * (1 - sm(0.34, 0.4, p)) }); if (p > 0.5 && p < 0.8) { g.beginPath(); g.moveTo(8, -4); g.quadraticCurveTo(-8, -20, -22, -8); g.strokeStyle = 'rgba(255,255,240,.9)'; g.lineWidth = 1.3; g.setLineDash([2.4, 2.8]); g.stroke(); g.setLineDash([]); line(g, [[-22, -8], [-21.4, -12.4]], 'rgba(255,255,240,.9)', 1.3); line(g, [[-22, -8], [-17.6, -8.6]], 'rgba(255,255,240,.9)', 1.3); }
    if (back > 0) nod(g, -24, 2, 13, { alpha: back * (1 - sm(0.94, 1, p)), lift: (1 - back) * 6 }); }],
  ['stones stand firm', (g, t) => { const p = (t % 3) / 3, hit = 0.42, x = p < hit ? lerp(-34, -3, p / hit) : lerp(-3, -14, sm(hit, 0.7, p)); oval(g, 14, 12, 15, 5, 'rgba(30,48,30,.28)'); g.beginPath(); g.moveTo(1, 10); g.bezierCurveTo(-1, -6, 10, -12, 18, -9); g.bezierCurveTo(28, -6, 29, 6, 26, 11); g.closePath(); g.fillStyle = '#b3b2a6'; g.fill(); line(g, [[8, -4], [14, -7]], '#d6d5ca', 1.6); line(g, [[18, 4], [23, 2]], '#98978c', 1.2); nod(g, x, 4, 14, { alpha: win(0, 0.08, 0.9, 1, p) }); }],
  ['mushrooms bonk', (g, t) => { const p = (t % 3) / 3, hit = 0.36, x = p < hit ? lerp(-34, -4, p / hit) : lerp(-4, -40, (p - hit) * 1.7), k = clamp(1 - Math.abs(p - hit - 0.05) * 9); oval(g, 13, 13, 13, 4, 'rgba(30,48,30,.28)'); rr(g, 9, 0, 8, 13, 3.5); g.fillStyle = '#f4ead2'; g.fill(); g.save(); g.translate(13, 0); g.scale(1 + k * 0.16, 1 - k * 0.14); g.beginPath(); g.moveTo(-15, 2); g.bezierCurveTo(-14, -16, 14, -16, 15, 2); g.closePath(); g.fillStyle = '#d9694f'; g.fill(); disc(g, -6, -5, 2.4, '#fff6e6'); disc(g, 4, -8, 1.9, '#fff6e6'); disc(g, 8, -2, 1.6, '#fff6e6'); g.restore();
    if (k > 0.1) for (let i = 0; i < 4; i++) { const a = 2.4 + i * 0.5; line(g, [[-3 + Math.cos(a) * 5, -2 + Math.sin(a) * 5], [-3 + Math.cos(a) * (8 + k * 3), -2 + Math.sin(a) * (8 + k * 3)]], '#fff8e6', 1.2); } nod(g, x, 4, 14, { alpha: win(0, 0.08, 0.8, 0.95, p), lift: p > hit ? Math.sin(clamp((p - hit) * 3) * Math.PI) * 6 : 0 }); }],
  ['burrows lead elsewhere', (g, t) => { const p = (t % 3.8) / 3.8; for (const x of [-18, 20]) { oval(g, x, 8, 9, 5.6, '#7b6248'); oval(g, x, 8.8, 7, 4, '#3c2f25'); } g.beginPath(); g.moveTo(-18, 2); g.quadraticCurveTo(1, -20, 20, 2); g.strokeStyle = 'rgba(255,255,240,.85)'; g.lineWidth = 1.2; g.setLineDash([2.4, 3]); g.lineDashOffset = -t * 8; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    if (p < 0.36) { const q = sm(0.04, 0.3, p); nod(g, lerp(-38, -18, q), 3 + sm(0.8, 1, q) * 4, 13 * (1 - sm(0.8, 1, q) * 0.5), { alpha: sm(0, 0.06, p) * (1 - sm(0.28, 0.36, p)) }); } else if (p > 0.56) { const q = sm(0.56, 0.78, p); nod(g, lerp(20, 34, q), 4, 13, { lift: Math.sin(q * Math.PI) * 10, alpha: sm(0.56, 0.6, p) * (1 - sm(0.94, 1, p)) }); } }],
  ['snails wander', (g, t) => { const f = (t * 0.16) % 2, q = f < 1 ? f : 2 - f, dir = f < 1 ? 1 : -1, x = lerp(-18, 18, sm(0, 1, q)); line(g, [[-22, 12], [22, 12]], 'rgba(255,255,240,.5)', 1.1, [1.5, 3.4]); g.save(); g.translate(x, 6); g.scale(dir, 1); oval(g, 0, 7, 12, 3, 'rgba(30,48,30,.25)'); rr(g, -10, 2, 22, 5.4, 2.7); g.fillStyle = '#e8d2a6'; g.fill(); line(g, [[10, 3], [13, -3]], '#e8d2a6', 1.3); line(g, [[8, 3], [9.6, -3.4]], '#e8d2a6', 1.3); disc(g, 13, -3.4, 1.1, '#5b4632'); disc(g, 9.6, -3.8, 1.1, '#5b4632'); disc(g, -2, -1, 7.2, '#c98b5e'); g.beginPath(); for (let a = 0; a < 9.5; a += 0.3) { const r = 0.6 * a; g.lineTo(-2 + Math.cos(a) * r, -1 + Math.sin(a) * r); } g.strokeStyle = '#8f5a3a'; g.lineWidth = 1; g.stroke(); g.restore(); }],
  ['dandelions to collect', (g, t) => { const p = (t % 3.6) / 3.6, x = lerp(-36, 36, p); [-14, 2, 18].forEach((px, i) => { const gone = sm(0, 0.1, (x - px) / 40); puff(g, px, -2 + (i % 2) * 3, 5, 1 - gone); if (gone > 0 && gone < 1) for (let k = 0; k < 5; k++) disc(g, px + Math.cos(k * 1.3) * gone * 9, -2 - gone * 8 + Math.sin(k * 1.3) * 4, 0.9, `rgba(255,255,250,${1 - gone})`); }); nod(g, x, 6, 13, { alpha: win(0, 0.06, 0.94, 1, p) }); }],
];
const gridOf = (items) => function (g, t, W, H, c) {
  ground(g, W, H); g.fillStyle = 'rgba(236,255,190,.17)'; for (let x = 0; x < W; x += 56) g.fillRect(x, 0, 28, H); const cols = W > H * 1.25 ? 3 : 2, rows = Math.ceil(items.length / cols), cw = (W - 16) / cols, ch = (H - 22) / rows, size = 12.5, textH = cw < 170 ? size * 3.3 : size * 1.9, k = Math.min((cw - 10) / 76, (ch - textH - 14) / 46);
  items.forEach(([label, draw], i) => { const cx = 8 + (i % cols + 0.5) * cw, top = 8 + Math.floor(i / cols) * ch; g.save(); g.beginPath(); g.rect(cx - cw / 2 + 3, top, cw - 6, ch - textH); g.clip(); g.translate(cx, top + 8 + (ch - textH - 14) / 2 + 2); g.scale(k, k); K = k; draw(g, t + i * 0.37); g.restore();
    K = 1; g.save(); const n = wrap(label, { size, weight: 540, width: cw - 16 }).length, ty = top + ch - textH + size * 0.9 + (n === 1 && textH > size * 2 ? size * 0.6 : 0); word(g, label, cx, ty, { size, width: cw - 16, color: '#22371f', weight: 560 }); g.restore(); });
};
const patches = new Map();
function sQuilt(g, t, W, H, c) {
  g.fillStyle = c.dish; g.fillRect(0, 0, W, H); fit(g, W, H, 112, 118); g.translate(-1, 4); const p = (t % 4.5) / 4.5, s = 30, gp = 3, done = 5, pick = 3, tap = win(0.3, 0.38, 0.52, 0.6, p);
  for (let i = 0; i < 9; i++) { const x = -48 + (i % 3) * (s + gp), y = -52 + Math.floor(i / 3) * (s + gp), on = i < done, big = i === pick ? 1 + win(0.36, 0.44, 0.8, 0.9, p) * 0.1 : 1;
    g.save(); g.translate(x + s / 2, y + s / 2); g.scale(big, big); g.rotate(((i * 7) % 5 - 2) * 0.012);
    if (on) { let pc = patches.get(i); if (pc === undefined) { try { pc = document.createElement('canvas'); UIX.drawPatch(pc, i, { w: 96, h: 96, dpr: 2, state: 'done', gold: i === 1 }); } catch { pc = null; } patches.set(i, pc); }
      g.shadowColor = 'rgba(22,24,38,.3)'; g.shadowBlur = 2.4 * K; g.shadowOffsetY = 1.2 * K; if (pc && pc.width) g.drawImage(pc, -s / 2, -s / 2, s, s); else { rr(g, -s / 2, -s / 2, s, s, 4); g.fillStyle = ['#a8c680', '#b6cf86', '#9dbd72', '#c2d48e', '#8fb26b'][i]; g.fill(); } g.shadowColor = 'transparent';
    } else { rr(g, -s / 2 + 1, -s / 2 + 1, s - 2, s - 2, 4); g.fillStyle = 'rgba(255,255,255,.3)'; g.fill(); g.strokeStyle = 'rgba(80,90,80,.5)'; g.lineWidth = 0.9; g.setLineDash([2.6, 2.8]); g.stroke(); g.setLineDash([]); word(g, String(i + 1), 0, 3.4, { size: 8, min: 11, color: 'rgba(60,75,62,.6)' }); }
    g.restore(); }
  const px = -48 + (pick % 3) * (s + gp) + s / 2, py = -52 + (s + gp) + s / 2; ring(g, px, py, (p - 0.34) * 4, 'rgba(60,50,40,.8)'); finger(g, px + 4, py + 5, tap, win(0.18, 0.28, 0.6, 0.7, p));
  if (p > 0.62) { g.globalAlpha = win(0.62, 0.7, 0.9, 0.98, p); tag(g, -6, 26, 54, 17, '#f6dcc8'); word(g, 'play again', 21, 37.4, { size: 6 }); g.globalAlpha = 1; }
}
function sCaps(g, t, W, H, c) {                                                      // a parade: eight caps for petals, one for dreams
  g.fillStyle = c.dish; g.fillRect(0, 0, W, H); const cols = W > H * 1.2 ? 5 : 3, n = cols === 5 ? 10 : 9, rows = Math.ceil(n / cols), cw = 38, ch = 46; fit(g, W, H, cols * cw + 10, rows * ch + 8); const P = PET(), now = Math.floor(t / 0.9) % n, hop = Math.abs(Math.sin((t % 0.9) / 0.9 * Math.PI)) * 4;
  for (let i = 0; i < n; i++) { const x = (i % cols - (cols - 1) / 2) * cw, y = (Math.floor(i / cols) - (rows - 1) / 2) * ch - 5, dream = i === n - 1, need = outfitCost(i);
    if (dream) { rr(g, x - 17, y - 19, 34, 43, 8); g.fillStyle = '#3a477c'; g.fill(); rr(g, x - 14.8, y - 16.8, 29.6, 38.6, 6); g.strokeStyle = '#c3cbef'; g.lineWidth = 0.9; g.setLineDash([2.4, 2.6]); g.stroke(); g.setLineDash([]); for (let k = 0; k < 4; k++) disc(g, x - 11 + (k * 13 % 23), y - 13 + (k * 7 % 9), 0.7 + 0.4 * Math.sin(t * 2 + k), '#fff2c6'); }
    nod(g, x, y, 23, { outfit: dream ? 3 : i, asleep: i !== now, lift: i === now ? hop : 0 });
    if (dream) { word(g, 'dream', x, y + 19.4, { size: 5.6, min: 11.5, color: '#fff2c6', weight: 600 }); }
    else if (need > 0 && Number.isFinite(need)) { petal(g, x - 6, y + 21.4, 7.4, 0, P[i % 3]); word(g, String(need), x + 4.5, y + 19.4, { size: 6.2, color: c.ink, weight: 620 }); } else word(g, 'yours', x, y + 19.4, { size: 5.6, min: 11.5, color: c.ink }); }
}
function moon(g, x, y, r, fill = '#f5dc94') { g.save(); g.beginPath(); g.rect(x - r * 2, y - r * 2, r * 4, r * 4); g.arc(x + r * 0.5, y - r * 0.3, r * 0.84, 0, TAU); g.clip('evenodd'); disc(g, x, y, r, fill); g.restore(); }
function sDream(g, t, W, H) {
  const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#2c3566'); f.addColorStop(1, '#48558c'); g.fillStyle = f; g.fillRect(0, 0, W, H); fit(g, W, H, 170, 120);
  for (let i = 0; i < 22; i++) { const x = -95 + (i * 53 % 190), y = -62 + (i * 31 % 70), tw = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.9); disc(g, x, y, 0.6 + tw * 0.7, `rgba(255,242,198,${0.4 + tw * 0.5})`); }
  const bob = Math.sin(t * 0.9) * 1.6; moon(g, -2, -22 + bob, 22); nod(g, 4, -15 + bob, 17, { asleep: true }); for (let i = 0; i < 2; i++) { const q = (t * 0.4 + i * 0.5) % 1; g.globalAlpha = Math.sin(q * Math.PI); word(g, 'z', 20 + q * 9, -32 - q * 14 + bob, { size: 5.5, min: 8, color: '#fff2c6', weight: 620 }); g.globalAlpha = 1; }
  const days = 7, missed = 3, now = days - 1; word(g, 'the dream book', 0, 21, { size: 5.6, color: '#c3cbef' });
  for (let i = 0; i < days; i++) { const x = -60 + i * 20, y = 38, today = i === now; rr(g, x - 8, y - 9, 16, 19, 4); g.fillStyle = today ? '#f5dc94' : 'rgba(255,255,255,.12)'; g.fill(); g.strokeStyle = today ? '#fff8e0' : '#c3cbef'; g.lineWidth = 0.8; g.setLineDash(today ? [] : [2, 2.4]); g.stroke(); g.setLineDash([]);
    if (today) { moon(g, x - 1, y + 0.5, 4.6, '#3a477c'); const q = (t * 0.6) % 1; rr(g, x - 8 - q * 4, y - 9 - q * 4, 16 + q * 8, 19 + q * 8, 4 + q * 3); g.strokeStyle = `rgba(245,220,148,${0.8 * (1 - q)})`; g.lineWidth = 1; g.stroke(); }
    else if (i === missed) line(g, [[x - 2.6, y + 0.5], [x + 2.6, y + 0.5]], 'rgba(195,203,239,.7)', 1.2, [1.2, 2.4]); else { moon(g, x - 1, y - 1, 3.8); line(g, [[x - 2.4, y + 6], [x - 0.6, y + 7.6], [x + 3, y + 4.2]], '#f5dc94', 1); } }
  word(g, 'tonight', -60 + now * 20 - 2, 58.5, { size: 5.2, min: 11.5, color: '#fff2c6' });
}
function sCard(g, t, W, H, c) {
  g.fillStyle = c.dish; g.fillRect(0, 0, W, H); fit(g, W, H, 126, 100); const p = (t % 5) / 5, drop = sm(0.08, 0.3, p), fade = win(0, 0.08, 0.92, 1, p), flash = win(0.04, 0.08, 0.1, 0.2, p);
  g.save(); g.globalAlpha = fade; g.translate(0, lerp(-10, 2, drop)); g.rotate(lerp(-0.16, -0.045, drop)); g.shadowColor = 'rgba(22,24,38,.32)'; g.shadowBlur = 5 * K; g.shadowOffsetY = 2.5 * K; rr(g, -56, -40, 112, 80, 4); g.fillStyle = '#fbf6e8'; g.fill(); g.shadowColor = 'transparent';
  g.save(); rr(g, -50, -34, 100, 50, 3); g.clip(); g.fillStyle = '#a8c680'; g.fillRect(-50, -34, 100, 50); g.fillStyle = 'rgba(255,255,240,.14)'; for (let x = -50; x < 50; x += 20) g.fillRect(x, -34, 10, 50); oval(g, -22, -4, 20, 9, '#8ec3d6'); bed(g, 22, -4, 0.8); nod(g, 22, -5, 10, { asleep: true }); puff(g, -2, -18, 3.4); puff(g, 6, 4, 3.4); g.restore();
  flower(g, -42, 28, 8, [1, 1, 0]); word(g, 'pillow hill', -30, 26.4, { align: 'left', size: 5.6, min: 9, color: INK }); word(g, 'three touches', -30, 34.6, { align: 'left', size: 4.4, min: 8, color: '#6b7768' });
  rr(g, 34, 20, 14, 16, 1.6); g.fillStyle = '#d98a63'; g.fill(); g.strokeStyle = '#fbf6e8'; g.lineWidth = 0.9; g.setLineDash([1.4, 1.6]); g.stroke(); g.setLineDash([]); moon(g, 40.4, 28, 3.6, '#fbf6e8'); g.restore();
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.8})`; g.fillRect(-400, -400, 800, 800); }
}
function sKeys(g, t, W, H, c) {
  g.fillStyle = c.dish; g.fillRect(0, 0, W, H); fit(g, W, H, 216, 124); const step = Math.floor(t / 1.1) % 6, q = (t % 1.1) / 1.1, press = win(0.1, 0.2, 0.6, 0.72, q);
  const cap = (x, y, w, s, on, opt = {}) => { const d = on ? press * 1.8 : 0; rr(g, x, y + 2.4, w, 15, 4); g.fillStyle = '#c4c5b5'; g.fill(); rr(g, x, y + d, w, 15, 4); g.fillStyle = on && press > 0.3 ? '#f6dcc8' : '#f7f2e4'; g.fill(); g.strokeStyle = 'rgba(60,70,60,.4)'; g.lineWidth = 0.7; g.stroke(); if (opt.arrow != null) { g.save(); g.translate(x + w / 2, y + 7.5 + d); g.rotate(opt.arrow * Math.PI / 2); line(g, [[-3.4, 1.6], [0, -2.2], [3.4, 1.6]], INK, 1.5); g.restore(); } else if (s) word(g, s, x + w / 2, y + 10.4 + d, { size: 5.4, min: 9, color: INK, weight: 600 }); };
  const a = step === 0, k = Math.floor(t / 1.1 / 6) % 4;
  cap(-80, -52, 15, null, a && k === 0, { arrow: 0 }); cap(-97, -35, 15, null, a && k === 1, { arrow: 3 }); cap(-80, -35, 15, null, a && k === 2, { arrow: 2 }); cap(-63, -35, 15, null, a && k === 3, { arrow: 1 });
  word(g, 'or', -37, -27, { size: 5.4, min: 10, color: c.soft });
  cap(-9, -52, 15, 'w', step === 1 && k === 0); cap(-26, -35, 15, 'a', step === 1 && k === 1); cap(-9, -35, 15, 's', step === 1 && k === 2); cap(8, -35, 15, 'd', step === 1 && k === 3);
  word(g, 'steer the paw', 36, -32, { align: 'left', size: 6.2, color: c.ink });
  cap(-97, -6, 120, 'space', step === 2); word(g, 'hold to press', 36, 4.6, { align: 'left', size: 6.2, color: c.ink });
  const row = [['r', 'start again', 16], ['esc', 'pause', 24], ['m', 'sound', 16]]; let x = -97; row.forEach(([s, says, w], i) => { cap(x, 26, w, s, step === 3 + i); const tw = word(g, says, x + w + 5, 36.6, { align: 'left', size: 6.2, color: c.ink }) && glyphPath(says, { size: Math.max(6.2, 12.5 / K), weight: 540 }).width; x += w + 5 + tw + 11; });
}

// ---------- the pages ----------
const PAGES = [
  { id: 'press', title: 'press', words: 'press the grass near nod. he rolls into the dent.', draw: sPress, still: 2.1 },
  { id: 'pull', title: 'pull', words: 'pull the grass and he comes along. the golden trail shows where he will roll.', draw: sPull, still: 5.3 },
  { id: 'bed', title: 'bedtime', words: 'when he is close, press his bed and he hops in.', draw: sBed, still: 3.6 },
  { id: 'touches', title: 'touches', words: 'a touch only counts once it moves him. petting the lawn far away is free.', draw: sCount, still: 2.2 },
  { id: 'petals', title: 'three petals', words: 'every hole has three petals to earn.', draw: sPetals, still: 5, tall: true },
  { id: 'lawn', title: 'the lawn', words: 'every patch of the blanket feels different.', draw: gridOf(LAWN), still: 1.2, tall: true, flat: true },
  { id: 'things', title: 'on the lawn', words: 'water puts him back where he was. it costs only the touch you spent.', draw: gridOf(THINGS), still: 1.75, tall: true, flat: true },
  { id: 'quilt', title: 'the quilt', words: 'every hole you finish is sewn in as a patch. tap a patch to play it again.', draw: sQuilt, still: 3.2 },
  { id: 'caps', title: 'pyjamas', words: 'petals unlock caps. dreams unlock dream caps.', draw: sCaps, still: 0.6 },
  { id: 'dream', title: "tonight's dream", words: 'one new hole each night, the same for everyone. a missed night costs nothing. past nights stay in the dream book, and dream on brings bonus dreams.', draw: sDream, still: 1 },
  { id: 'card', title: 'postcards', words: 'when he is home, make a postcard of your lawn to keep or share.', draw: sCard, still: 2.5 },
  { id: 'keys', title: 'keys', words: 'a mouse works like a finger: press and pull.', draw: sKeys, still: 2.5, keys: true },
];

export function howTo(ui, { onClose, inApp = false, start = 0 } = {}) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !inApp, pages = PAGES.filter((p) => !p.keys || fine), N = pages.length;
  let index = clamp(start | 0, 0, N - 1), raf = 0, t0 = performance.now(), shut = false, sheet = null, sized = '';
  const scroller = el('div', { class: 'ht-pages', tabindex: '-1' }), count = el('div', { class: 'ht-count', 'aria-live': 'polite' }), stitches = el('div', { class: 'ht-stitches', 'aria-hidden': 'true' }, ...pages.map(() => el('i')));
  const prev = el('button', { class: 'ht-btn', type: 'button', 'aria-label': 'page before', onclick: () => go(index - 1) }, glyph('M14.5 5.5 L8 12 L14.5 18.5'));
  const next = el('button', { class: 'ht-btn ht-next', type: 'button', 'aria-label': 'next page', 'data-first': '', onclick: () => (index >= N - 1 ? close() : go(index + 1)) }, glyph('M9.5 5.5 L16 12 L9.5 18.5'));
  const shutBtn = el('button', { class: 'ht-btn ht-close', type: 'button', 'aria-label': 'close how to play', onclick: () => close() }, glyph('M6.5 6.5 L17.5 17.5 M17.5 6.5 L6.5 17.5'));
  const head = el('header', { class: 'ht-head' }, el('div', { class: 'ht-name' }, T('how to play', { size: 17, weight: 600 })), shutBtn);
  const views = pages.map((p, i) => { const canvas = el('canvas', { 'aria-hidden': 'true' }), pic = el('div', { class: 'ht-pic' }, canvas), title = el('h2', { class: 'ht-title' }), words = el('div', { class: 'ht-words' }), text = el('div', { class: 'ht-text' }, title, words);
    const node = el('section', { class: 'ht-page' + (p.tall ? ' tall' : ''), 'aria-roledescription': 'page', 'aria-label': `${p.title}, page ${i + 1} of ${N}` }, pic, text); scroller.append(node); return { p, node, canvas, pic, title, words, text, w: 0, h: 0 }; });
  const book = el('section', { class: 'panel ht-book', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'how to play' }, head, scroller, el('footer', { class: 'ht-foot' }, prev, el('div', { class: 'ht-mid' }, stitches, count), next));
  const node = el('div', { class: 'sheet ht' }, el('div', { class: 'scrim', onclick: () => close() }), book);

  const colours = () => { const s = getComputedStyle(book), v = (n, d) => s.getPropertyValue(n).trim() || d; return { ink: v('--ink', INK), soft: v('--ink-soft', '#6b7768'), paper: v('--paper', '#f1ecdc'), dish: v('--ht-dish', '#e2dcc6'), accent: v('--accent-deep', '#c0704a') }; };
  let col = null;
  function paint(v, time) { const g = v.canvas.getContext('2d'), d = v.canvas.width / v.w; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, v.w, v.h); g.save(); try { v.p.draw(g, time, v.w, v.h, col); } catch (e) { if (!v.bad) { v.bad = true; console.warn('how to', v.p.id, e); } } g.restore(); g.setTransform(d, 0, 0, d, 0, 0); K = 1;
    rr(g, 8, 8, v.w - 16, v.h - 16, 12); g.strokeStyle = v.p.id === 'dream' ? 'rgba(195,203,239,.7)' : v.p.flat || v.p.draw === sPress || v.p.draw === sPull || v.p.draw === sBed || v.p.draw === sCount ? 'rgba(255,255,240,.62)' : 'rgba(120,110,90,.4)'; const lawn = v.p.flat || v.p.draw === sPress || v.p.draw === sPull || v.p.draw === sBed || v.p.draw === sCount; if (lawn) { g.strokeStyle = 'rgba(40,70,36,.3)'; g.lineWidth = 4.4; g.lineCap = 'round'; g.setLineDash([7, 8]); g.lineDashOffset = -0.6; g.stroke(); g.strokeStyle = '#fbf9ee'; g.lineDashOffset = 0; g.lineWidth = 3.2; } else g.lineWidth = 1.7; g.lineCap = 'round'; if (!lawn) g.setLineDash([5, 5.4]); g.stroke(); g.setLineDash([]); }
  function fit() {                                                                   // size every picture and set its words to the width they have
    const key = scroller.clientWidth + 'x' + scroller.clientHeight; if (!scroller.clientWidth || key === sized) return; sized = key; col = colours();
    const more = document.documentElement.classList.contains('big') ? 1.22 : 1, low = innerHeight < 480, big = innerWidth >= 900 && innerHeight >= 700, dpr = Math.min(2, devicePixelRatio || 1);
    for (const v of views) { const tw = Math.max(120, v.text.clientWidth - 2); v.title.replaceChildren(T(v.p.title, { size: (big ? 27 : low ? 20 : 23) * more, weight: 620, stitched: true })); v.words.replaceChildren(T(v.p.words, { size: (big ? 15 : 13) * more, weight: 520, width: tw, leading: 1.7 })); }
    for (const v of views) { v.canvas.style.width = v.canvas.style.height = '0px'; }
    for (const v of views) { const w = Math.max(40, Math.floor(v.pic.clientWidth)), h = Math.max(40, Math.floor(v.pic.clientHeight)); v.w = w; v.h = h; v.canvas.width = Math.round(w * dpr); v.canvas.height = Math.round(h * dpr); v.canvas.style.width = w + 'px'; v.canvas.style.height = h + 'px'; paint(v, v.p.still); }
    scroller.scrollLeft = index * scroller.clientWidth;
  }
  function mark() { count.replaceChildren(T(`${index + 1} of ${N}`, { size: 12.5, weight: 540, label: `page ${index + 1} of ${N}, ${pages[index].title}` })); [...stitches.children].forEach((d, i) => d.classList.toggle('on', i === index)); prev.disabled = index === 0; const last = index === N - 1; next.classList.toggle('done', last); next.setAttribute('aria-label', last ? 'done, back to the game' : 'next page');
    next.replaceChildren(glyph(last ? 'M5.5 12.5 L10 17 L18.5 7.5' : 'M9.5 5.5 L16 12 L9.5 18.5')); views.forEach((v, i) => { v.node.inert = i !== index; }); }
  function go(i, quick = false) { i = clamp(i, 0, N - 1); if (i !== index) { index = i; t0 = performance.now() - 250; mark(); if (prev.disabled && document.activeElement === prev) next.focus({ preventScroll: true }); try { ui?.sound?.('tap'); } catch {} } scroller.scrollTo({ left: i * scroller.clientWidth, behavior: quick || calm.matches ? 'auto' : 'smooth' }); }
  let settle = 0;
  scroller.addEventListener('scroll', () => { clearTimeout(settle); settle = setTimeout(() => { const i = clamp(Math.round(scroller.scrollLeft / Math.max(1, scroller.clientWidth)), 0, N - 1); if (i !== index) { index = i; t0 = performance.now() - 250; mark(); } }, 90); }, { passive: true });
  function frame(now) { if (shut) return; raf = requestAnimationFrame(frame); if (document.hidden || !views[index].w) return; const v = views[index]; paint(v, calm.matches ? v.p.still : (now - t0) / 1000); }
  const onKey = (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key; if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); e.stopPropagation(); go(index + 1); } else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); e.stopPropagation(); go(index - 1); } else if (k === 'Home') { e.preventDefault(); go(0); } else if (k === 'End') { e.preventDefault(); go(N - 1); } else if (k === 'Escape' && !sheet) { e.preventDefault(); close(); } };
  node.addEventListener('keydown', onKey);
  let sx = 0, sy = 0, at0 = false;                                                    // a pull to the right on the first page closes the book, like turning back past the cover
  scroller.addEventListener('touchstart', (e) => { const p = e.touches[0]; sx = p.clientX; sy = p.clientY; at0 = index === 0 && scroller.scrollLeft < 4 && e.touches.length === 1; }, { passive: true });
  scroller.addEventListener('touchend', (e) => { const p = e.changedTouches[0]; if (at0 && p.clientX - sx > 90 && Math.abs(p.clientY - sy) < 70) close(); at0 = false; }, { passive: true });
  const ro = new ResizeObserver(() => fit()); ro.observe(scroller);
  function stop() { if (shut) return; shut = true; cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(settle); try { onClose?.(); } catch (e) { console.warn(e); } }
  function close() { if (shut) return; if (sheet && ui.stack?.at(-1) === sheet) ui.close(); else if (sheet) { const i = ui.stack.indexOf(sheet); if (i >= 0) ui.stack.splice(i, 1); node.remove(); stop(); } else { const back = node._back; stop(); node.remove(); back?.focus?.({ preventScroll: true }); } }

  mark();
  if (ui && typeof ui.open === 'function' && Array.isArray(ui.stack)) { sheet = ui.open('howto', node, {}); sheet.stop = stop; }
  else { node._back = document.activeElement; const host = document.querySelector('#ui .over') || document.querySelector('#ui') || document.body; if (!host.classList.contains('sg') && !host.closest?.('.sg')) node.classList.add('sg', 'ht-alone'); host.append(node); next.focus({ preventScroll: true }); }
  fit(); raf = requestAnimationFrame(frame);
  return { close, go: (i) => go(i, true), node, get index() { return index; }, count: N };
}
