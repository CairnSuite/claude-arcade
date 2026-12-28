// Sample pictures for demo.html only. The game never loads this file.
const rnd = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x6d2b79f5 | 0, ((s ^ s >>> 14) >>> 0) / 4294967296);
const PAL = [['#ff6a3d', '#ffc15e', '#ff9f7a'], ['#ff4f79', '#ffd27a', '#7ad9c9'], ['#ffb13d', '#ff5f52', '#8fe0a8'], ['#5fd3d0', '#ffcf7a', '#ff7f62'], ['#ff8f4a', '#f6efe0', '#ff5c7f'], ['#9fe0ee', '#ffd08a', '#ff7a66']];
function bloom(g, x, y, R, cols, r, sq = 1) {
  const n = 6 + (r() * 7 | 0), o = r() * 6; g.save(); g.translate(x, y); g.rotate(r() * 3); g.scale(1, sq);
  const gl = g.createRadialGradient(0, 0, 0, 0, 0, R * 1.5); gl.addColorStop(0, cols[1] + '2a'); gl.addColorStop(.6, cols[0] + '22'); gl.addColorStop(1, cols[0] + '00'); g.fillStyle = gl; g.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3);
  for (let l = 0; l < 5; l++) { g.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * 6.2832, q = R * (1 - l * .17) * (.74 + .26 * Math.abs(Math.cos(a * n / 2 + o + l * .7))); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = cols[l % 3] + '0e'; g.fill(); g.lineWidth = R * .024; g.strokeStyle = cols[l % 3] + '99'; g.stroke(); g.lineWidth = R * .11; g.strokeStyle = cols[l % 3] + '18'; g.stroke(); }
  for (let i = 0; i < n * 9; i++) { const a = r() * 6.2832, q = R * Math.sqrt(r()) * .9; g.fillStyle = cols[i % 3]; g.globalAlpha = .55 + r() * .45; g.beginPath(); for (let k = 0; k < 5; k++) { const b = k / 5 * 6.2832; g.ellipse(Math.cos(a) * q + Math.cos(b) * R * .03, Math.sin(a) * q + Math.sin(b) * R * .03, R * .026, R * .018, b, 0, 7); } g.fill(); }
  g.restore();
}
export function samplePhoto(seed = 1, w = 1100, h = 880) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rnd(seed * 7919), cols = PAL[seed % 6];
  const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#111b20'); b.addColorStop(1, '#0a1013'); g.fillStyle = b; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(200,214,214,.13)'; g.lineWidth = 5; for (let i = 0; i < 9; i++) { g.strokeRect(w * .1 + i * w * .09, h * .06, w * .09, h * .17); g.strokeRect(w * .1 + i * w * .09, h * .77, w * .09, h * .17); }
  g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round';
  const sp = []; for (let i = 0; i < 70; i++) sp.push([w * (.5 + .4 * Math.sin(i * .37 + seed) * Math.cos(i * .11)), h * (.5 + .38 * Math.sin(i * .29 + seed * 2.1))]);
  for (const [lw, a] of [[26, '18'], [10, '3a'], [4, 'cc']]) { g.beginPath(); g.moveTo(...sp[0]); for (let i = 1; i < sp.length - 1; i++) g.quadraticCurveTo(...sp[i], (sp[i][0] + sp[i + 1][0]) / 2, (sp[i][1] + sp[i + 1][1]) / 2); g.lineWidth = lw; g.strokeStyle = cols[0] + a; g.stroke(); }
  for (let i = 0; i < 7; i++) bloom(g, w * (.14 + r() * .72), h * (.18 + r() * .64), h * (.09 + r() * .16), [cols[i % 3], cols[(i + 1) % 3], cols[(i + 2) % 3]], r, .75 + r() * .3);
  g.globalCompositeOperation = 'multiply'; const v = g.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, w * .7); v.addColorStop(0, '#fff'); v.addColorStop(1, '#666'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  return new Promise(res => c.toBlob(b => res(b), 'image/jpeg', .9));
}
// A wet lot at night: far bokeh, long reflections, a couple of finished loops on the ground.
export function backdrop(c, garage) {
  const w = c.width = innerWidth * Math.min(2, devicePixelRatio), h = c.height = innerHeight * Math.min(2, devicePixelRatio), g = c.getContext('2d'), r = rnd(42), H = h * .43, u = Math.min(w, h);
  let k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#04080b'); k.addColorStop(.4, '#16282e'); k.addColorStop(.44, '#0f1c21'); k.addColorStop(1, '#060a0c'); g.fillStyle = k; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter'; const col = ['255,170,80', '255,120,70', '190,220,215', '255,205,140', '120,190,180'];
  for (let i = 0; i < 46; i++) { const x = r() * w, y = H - r() * u * .12, R = u * (.008 + r() * .024), q = col[r() * 5 | 0], a = .12 + r() * .3; g.fillStyle = `rgba(${q},${a})`; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); const L = h * (.1 + r() * .34); k = g.createLinearGradient(0, H, 0, H + L); k.addColorStop(0, `rgba(${q},${a * .5})`); k.addColorStop(1, `rgba(${q},0)`); g.fillStyle = k; g.fillRect(x - R * .8, H + u * .01, R * 1.6, L); }
  if (!garage) { bloom(g, w * .3, h * .66, u * .2, ['#ff6a3d', '#ffc15e', '#ff9f7a'], r, .5); bloom(g, w * .74, h * .56, u * .13, ['#5fd3d0', '#ffcf7a', '#ff7f62'], r, .46); bloom(g, w * .68, h * .84, u * .24, ['#ff4f79', '#ffd27a', '#ffb13d'], r, .55); }
  else { k = g.createRadialGradient(w / 2, h * .5, 0, w / 2, h * .5, u * .5); k.addColorStop(0, 'rgba(255,190,110,.35)'); k.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = k; g.fillRect(0, 0, w, h); }
}
