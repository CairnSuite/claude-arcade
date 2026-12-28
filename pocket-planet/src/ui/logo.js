// The "Pocket Planet" logotype: two lengths of twisted yarn laid into letters. Own letter paths, plain SVG strokes.
import { samplePath } from './letters.js';
import { comfort } from './comfort.js';
import { walk, rng, dark, light } from './craft.js';
const W = 18.5, P = ['M 27 -110 C 21 -76 25 -34 19 5', 'M -4 -86 C -2 -138 108 -142 103 -84 C 99 -42 50 -40 25 -50'];
const WORDS = [
  { color: '#f6e7cb', x: 0, y: 0, strokes: [...P,
    'M 152 -52 C 132 -72 106 -54 108 -26 C 110 10 160 8 161 -28 C 161 -46 154 -56 142 -60',
    'M 233 -46 C 219 -72 181 -62 181 -28 C 181 10 223 8 239 -14',
    'M 263 -114 C 257 -76 257 -36 260 4', 'M 308 -60 C 298 -42 279 -32 263 -30 C 289 -36 293 6 321 -4',
    'M 334 -27 C 364 -26 386 -42 375 -55 C 360 -71 331 -54 333 -24 C 335 10 374 7 390 -14',
    'M 418 -100 C 413 -62 408 -26 417 -8 C 424 5 439 2 449 -9', 'M 394 -63 C 412 -60 430 -64 446 -71'] },
  { color: '#f08a5b', x: 40, y: 136, strokes: [...P,
    'M 130 -114 C 124 -72 122 -24 130 -7 C 136 5 147 3 154 -5',
    'M 218 -48 C 200 -72 165 -56 166 -25 C 167 9 208 8 217 -24', 'M 220 -60 C 215 -36 214 -10 225 -2 C 232 3 240 1 246 -5',
    'M 264 -60 C 268 -40 264 -18 264 4', 'M 265 -22 C 272 -62 312 -74 314 -36 C 315 -20 311 -6 321 -1 C 327 2 334 0 340 -8',
    'M 352 -27 C 382 -26 404 -42 393 -55 C 378 -71 349 -54 351 -24 C 353 10 392 7 408 -14',
    'M 434 -100 C 429 -62 422 -24 436 -6 C 450 10 486 0 500 12 C 516 28 476 42 420 40 C 340 37 250 24 150 42', 'M 411 -63 C 429 -60 447 -64 463 -71'] },
];
const f = (v) => v.toFixed(1), A = {}, d = (p) => { let s = `M${f(p[0])} ${f(p[1])}`; for (let i = 2; i < p.length; i += 2) s += `L${f(p[i])} ${f(p[i + 1])}`; return s; };

function rope(path, color, seed) {
  const p = samplePath(path, 2.4)[0], k = walk(p, false), r = rng(seed), h = W * .47, a = d(p); let tw = '', hi = '', fz = '', fi = '';
  for (let s = 3; s < k.len - 2; s += W * .42) { // the plies wind round the yarn as slanted S curves
    k.at(s - W * .2, A); const x0 = A.x + A.nx * h, y0 = A.y + A.ny * h; k.at(s + W * .06, A); const mx = A.x, my = A.y; k.at(s + W * .36, A); const x1 = A.x - A.nx * h, y1 = A.y - A.ny * h;
    const c = (o) => `M${f(x0 + o)} ${f(y0 + o * .6)}Q${f(mx + o)} ${f(my + o * .6)} ${f(x1 + o)} ${f(y1 + o * .6)}`; tw += c(0); hi += c(2.6); if (r() > .3) fi += c(1.2 + r() * 3);
  }
  for (let s = 0; s < k.len; s += 2.6) { k.at(s, A); const q = r() > .5 ? 1 : -1, x = A.nx * q, y = A.ny * q, t = (r() - .5) * 11, o = 1.5 + r() * 2.6; fz += `M${f(A.x + x * h * .8)} ${f(A.y + y * h * .8)}q${f(x * (o + 2))} ${f(y * (o + 2))} ${f(x * (o + 1) - y * t)} ${f(y * (o + 1) + x * t)}`; }
  const s = (path, col, w, o = 1, m = '') => `<path d="${path}" stroke="${col}" stroke-width="${w}" opacity="${o}"${m}/>`;
  return { len: k.len, d: a, art: s(a, '#04080d', W + 9, .13, ' transform="translate(4 9)"') + s(a, '#04080d', W + 4, .2, ' transform="translate(3 7)"') + s(a, '#04080d', W + 1, .3, ' transform="translate(1.5 4)"')
    + s(fz, color, .7, .5) + s(a, dark(color, .34), W) + s(a, dark(color, .1), W * .86, 1, ' transform="translate(-.8 -1)"') + s(a, color, W * .6, 1, ' transform="translate(-1.8 -2.2)"')
    + s(hi, light(color, .5), 2.6, .5) + s(fi, dark(color, .4), .8, .4) + s(tw, dark(color, .52), 1.9, .72) };
}

export function createLogo() {
  const el = document.createElement('div'); el.className = 'pp-logo'; let defs = '', body = '', seed = 1; const all = [];
  WORDS.forEach((w, wi) => {
    let m = '', g = ''; const ropes = w.strokes.map((s) => rope(s, w.color, seed++));
    for (const r of ropes) { m += `<path d="${r.d}" stroke="#fff" fill="none" stroke-width="50" stroke-linecap="round" stroke-linejoin="round" class="pp-draw" data-w="${wi}" stroke-dasharray="${f(r.len + 60)} 2000"/>`; g += r.art; all.push({ w: wi, len: r.len }); }
    defs += `<mask id="pp-lm${wi}" maskUnits="userSpaceOnUse" x="-40" y="-150" width="640" height="240">${m}</mask>`;
    body += `<g transform="translate(${w.x} ${w.y})" class="pp-word"><g mask="url(#pp-lm${wi})">${g}</g></g>`;
  });
  el.innerHTML = `<svg viewBox="-22 -146 590 356" role="img" aria-label="Pocket Planet"><defs>${defs}</defs><g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="rotate(-3 270 40)">${body}</g></svg>`;
  const draws = [...el.querySelectorAll('.pp-draw')];
  const calm = () => comfort.calm; let anims = [];
  // lay the yarn down stroke by stroke, or pull it back out from its loose end
  const run = (inward, total) => {
    anims.forEach((a) => a.cancel()); anims = [];
    if (calm()) return el.animate(inward ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'both' }).finished;
    for (let w = 0; w < 2; w++) {
      const idx = all.map((s, i) => i).filter((i) => all[i].w === w), sum = idx.reduce((a, i) => a + all[i].len, 0); let t = 0;
      for (const i of idx) {
        const L = all[i].len + 96, du = total * all[i].len / sum, st = inward ? t : total - t - du; t += du;
        anims.push(draws[i].animate([{ strokeDashoffset: inward ? L : 0 }, { strokeDashoffset: inward ? 0 : L }], { duration: Math.max(60, du * (inward ? 1.5 : 1)), delay: st + (inward ? w * total * .35 : 0), easing: inward ? 'cubic-bezier(.3,.2,.4,1)' : 'linear', fill: 'both' }));
      }
    }
    return Promise.all(anims.map((a) => a.finished)).catch(() => {});
  };
  return { el, enter: () => run(true, 1050), exit: () => run(false, 460) };
}
