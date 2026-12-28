// Turns a night's photo into a finished instant print: paper, picture, date-back imprint, caption and ink stamps, all in one image,
// so what you long-press or save is the whole object.
import { stampSVG } from './icons.js';
import { isApp, savePicture, toDataURL } from '../native.js';

export const PAPER = '#efe8da';
export const SERIF = '"Iowan Old Style","Palatino Nova",Palatino,"Palatino Linotype","Book Antiqua",Georgia,"Noto Serif",serif';
const NARROW = '"Avenir Next Condensed","Bahnschrift","Roboto Condensed","sans-serif-condensed","Arial Narrow","Avenir Next",sans-serif';

// A print with stamps gets a taller foot: name on one line, then three places for a stamp with its label under it.
// Units of print width. The same numbers place the DOM stamps while they thump on.
export const LAY = { side: 0.052, foot: 0.2, footStamps: 0.365, stamp: 0.213, label: 0.334, labelSize: 0.043 };
export const printAspect = (ratio, tall) => LAY.side + (1 - LAY.side * 2) / ratio + (tall ? LAY.footStamps : LAY.foot);           // height / width
export const clampRatio = r => Math.min(1.5, Math.max(0.86, r || 1.2));
export const STAMP = [{ x: .19, s: .158, r: -8, dy: .002 }, { x: .5, s: .164, r: 5, dy: -.005 }, { x: .81, s: .16, r: -4, dy: .003 }];
export const photoFoot = ratio => LAY.side + (1 - LAY.side * 2) / ratio;            // where the picture ends
// Goals are written as things to do; on a print they are things that happened.
const DID = [[/^Find\b/, 'Found'], [/^Tame\b/, 'Tamed'], [/^Wake\b/, 'Woke'], [/^Bring the horses home$/, 'Horses home'], [/^Ride\b/, 'Rode'], [/^Build\b/, 'Built']];
export const didIt = l => DID.reduce((t, [a, b]) => t.replace(a, b), String(l || ''));

const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
function dateBack(g, text, x, y, h) {                     // the orange seven-segment date a compact camera burns into the corner
  const w = h * .52, L = { a: [0, 0, 1, 0], b: [1, 0, 1, .5], c: [1, .5, 1, 1], d: [0, 1, 1, 1], e: [0, .5, 0, 1], f: [0, 0, 0, .5], g: [0, .5, 1, .5] };
  const adv = ch => ch === ' ' ? h * .5 : ch === "'" ? h * .3 : w + h * .3;
  let cx = x - [...text].reduce((s, c) => s + adv(c), 0) + h * .3;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  for (const ch of text) {
    if (ch === "'") { g.moveTo(cx + h * .06, y - h); g.lineTo(cx, y - h * .78); }
    for (const s of SEG[ch] || '') { const [x0, y0, x1, y1] = L[s], sl = v => (1 - v) * h * .1, p = .09; const dx = x1 - x0, dy = y1 - y0; g.moveTo(cx + (x0 + dx * p) * w + sl(y0 + dy * p), y - h + (y0 + dy * p) * h); g.lineTo(cx + (x1 - dx * p) * w + sl(y1 - dy * p), y - h + (y1 - dy * p) * h); }
    cx += adv(ch);
  }
  g.globalCompositeOperation = 'lighter';
  for (const [lw, c] of [[.42, 'rgba(255,70,10,.16)'], [.24, 'rgba(255,90,20,.4)'], [.12, 'rgba(255,170,80,1)']]) { g.lineWidth = h * lw; g.strokeStyle = c; g.stroke(); }
  g.restore();
}

let grain;
function paperGrain() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 160; const g = grain.getContext('2d'), d = g.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 11; }
  g.putImageData(d, 0, 0); return grain;
}

// -> {blob, ratio, tall}.  stamps: [{slot, kind, label}] to ink on. tall: leave room for stamps that are still to come.
export async function composePrint({ blob, src, name, night, date = Date.now(), stamps = [], tall = stamps.length > 0, width = 1500 }) {
  const url = blob ? URL.createObjectURL(blob) : src;
  let im = null; try { im = await loadImg(url); } catch { if (blob) try { im = await loadImg(await toDataURL(blob)); } catch { /* print stays blank */ } }
  const ratio = clampRatio(im && im.naturalWidth / im.naturalHeight), W = width, H = Math.round(printAspect(ratio, tall) * W);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.fillStyle = g.createPattern(paperGrain(), 'repeat'); g.fillRect(0, 0, W, H);
  const m = LAY.side * W, pw = W - 2 * m, ph = pw / ratio;
  g.fillStyle = '#0a0f12'; g.fillRect(m, m, pw, ph);
  if (im) {
    const k = Math.max(pw / im.naturalWidth, ph / im.naturalHeight), sw = pw / k, sh = ph / k;
    g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, m, m, pw, ph);
  }
  const d = new Date(date), two = n => String(n).padStart(2, '0');
  dateBack(g, `'${two(d.getFullYear() % 100)} ${two(d.getMonth() + 1)} ${two(d.getDate())}`, m + pw - W * .028, m + ph - W * .028, W * .029);
  const end = m + ph, base = end + W * (tall ? .087 : night ? .098 : .118), nf = `600 ${W * .042}px ${NARROW}`; g.font = nf; const nw = night ? g.measureText(night).width + W * .035 : 0;
  g.fillStyle = '#1b2023'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let fs = W * .078; const room = W - 2 * m - (tall ? nw : 0) - W * .03;
  g.font = `italic 600 ${fs}px ${SERIF}`; const tw = g.measureText(name).width; if (tw > room) { fs *= room / tw; g.font = `italic 600 ${fs}px ${SERIF}`; }
  g.fillText(name, m + W * .008, base);
  if (night) { g.font = `600 ${W * .042}px ${NARROW}`; g.fillStyle = '#5d605c'; if (tall) { g.textAlign = 'right'; g.fillText(night, W - m - W * .006, base); g.textAlign = 'left'; } else g.fillText(night, m + W * .01, base + W * .055); }
  if (blob) URL.revokeObjectURL(url);
  for (const s of stamps) {
    const p = STAMP[s.slot]; let st; try { st = await loadImg('data:image/svg+xml,' + encodeURIComponent(stampSVG(s.slot, s.kind))); } catch { continue; }
    g.save(); g.translate(p.x * W, end + (LAY.stamp + p.dy) * W); g.rotate(p.r * Math.PI / 180); g.globalCompositeOperation = 'multiply'; g.drawImage(st, -p.s * W / 2, -p.s * W / 2, p.s * W, p.s * W); g.restore();
    if (s.label) { g.textAlign = 'center'; g.fillStyle = '#1b2023'; let z = W * LAY.labelSize; g.font = `600 ${z}px ${NARROW}`; const lw = g.measureText(s.label).width; if (lw > W * .3) g.font = `600 ${z * W * .3 / lw}px ${NARROW}`; g.fillText(s.label, p.x * W, end + LAY.label * W); }
  }
  const out = await new Promise(r => c.toBlob(r, 'image/jpeg', .92));
  c.width = c.height = 0;
  return { blob: out, ratio, tall };
}

const touchy = () => matchMedia('(pointer: coarse)').matches;
export const canShare = () => { try { return !isApp() && touchy() && !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/jpeg' })], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } };
// -> 'shared' | 'saved' | 'cancelled'
export async function savePrint(blob, name) {
  if (isApp()) return await savePicture(blob, `Afterglow ${name}`) ? 'saved' : 'cancelled';
  const file = new File([blob], `Afterglow ${name}.jpg`, { type: 'image/jpeg' });
  if (canShare()) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  return 'saved';
}
