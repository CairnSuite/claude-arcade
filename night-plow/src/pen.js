// A single-stroke handwriting made for the postcards, so the same line can be
// written stroke by stroke on screen and drawn on the saved picture.
// Baseline y=0, x-height -10, capitals -18. Each glyph: [advance, path].
const G = {
a:[10,'M8-8.5C5-11 1-8 1-4C1 0 5 1 7.5-3.5L8.2-9.5C7.6-5 7.5 0 10-.5'],
b:[9.8,'M1.5-18C1.2-12 1-6 1.2-.5C1-6 4-10.5 7-9C10-7 8 0 4 .3C2.5 .3 1.5-.5 1.2-1.5'],
c:[9,'M8-8C5-11.5 .8-7.5 1-4C1.2 .8 6 1 8.5-1.8'],
d:[10.8,'M8-8C5-11 1-8 1-4C1 .5 6 1 8-4C8.6-9 8.9-14 9-18.5C8.6-12 8-4 9.6-.2'],
e:[9,'M1.2-5C4-5 8-6 7.6-8.4C7-11 1.2-9.5 1-4.2C1 .8 6 1 8.6-2'],
f:[7,'M8-16.8C6-19.5 3.6-17.5 3.6-13C3.5-8 3.4-4 3.2 .3M.6-9.4C3-9.6 5-9.8 7-10.3'],
g:[10,'M8-8.5C5-11 1-8.2 1-4.4C1-.5 5.5 0 7.8-4.6L8.3-9.4C8.4-3 8.6 2 7.4 5C6 8.2 1.8 7.4 .8 5'],
h:[10,'M1.6-18.3C1.4-12 1.2-6 1.1 .2C1.6-5 4-10 6.6-9.4C8.8-8.8 7.6-3 8.4 0'],
i:[4.6,'M1.8-9.6C1.4-6 1-1 2.8 .1M2.2-13.8L2.5-13.3'],
j:[6.5,'M4-9.6C4.2-3 4.2 2 3.2 5C2.2 7.6-.6 7.2-1.2 5.4M4.2-13.8L4.5-13.3'],
k:[9.5,'M1.6-18.3C1.4-12 1.2-6 1.1 .2M8-10C5.6-7.6 3.4-6 1.4-4.8C4-4.6 6-2 8.6 .2'],
l:[4.8,'M1.9-18.4C1.6-12 .8-1 3.2 0'],
m:[14.6,'M1-9.8C1.4-6.5 1.2-3 1 .1C1.6-5 3.6-9.8 5.6-9.4C7.6-9 6.4-4 6.6 0C7-5 9-9.8 11-9.4C13.2-9 11.8-3 13 0'],
n:[10,'M1-9.8C1.4-6.5 1.2-3 1 .1C1.6-5 4-9.9 6.4-9.4C8.6-8.8 7.2-3 8.4 0'],
o:[9.8,'M5.4-9.6C2.4-10 .9-7 1-4.2C1.2 .9 7.8 1.2 8.3-4.2C8.6-8 7-10.2 4.4-9.5'],
p:[10,'M1.4-9.8C1.6-4 1.4 2 1 7.4M1.4-5C2-8.5 5-10.8 7.2-9C10-6.5 7.4 0 3.8 .2C2.6 .2 1.6-.4 1.3-1.2'],
q:[10.5,'M8-8.5C5-11 1-8.2 1-4.4C1-.5 5.5 0 7.8-4.6L8.2-9.4C8-4 7.8 2 7.8 7.4C8.6 6 9.6 5 10.6 4.4'],
r:[7.4,'M1-9.8C1.4-6.5 1.3-3 1.1 .1C1.6-5 3.6-9.8 7-9.4'],
s:[8.2,'M7-8.8C4.6-10.8 1.4-9.2 2-7C2.6-5 7-4.8 6.8-2.2C6.6 .6 2.4 .9 .6-1.2'],
t:[7.2,'M3.4-15C3-10 2.4-3 3.2-1C3.8 .5 5.6 .2 6.6-.8M.4-9.6C2.6-9.8 5-10 7-10.4'],
u:[10,'M1.2-9.6C.8-5 .8 .2 3.6 .2C6 .2 7.4-4 7.8-9.6C7.6-5 7.4-1 9.4 0'],
v:[8.8,'M.8-9.6C1.8-6 2.8-3 4 0C5.2-3.5 6.4-6.5 8-9.8'],
w:[13,'M.9-9.6C1-5 1.6 0 3.4 0C5 0 6-4 6.4-7.4C6.6-4 7.4 0 9 0C11 0 11.8-5 12-9.8'],
x:[9,'M1-9.6C3.4-6.4 5.6-3 8 .2M7.8-9.8C5-6.6 3-3.4 .8 .2'],
y:[9.6,'M1-9.6C.8-6 1.2-2.4 3.4-2.2C5.8-2.2 7.2-6 7.8-9.6C7.8-3 7.6 2 6 5C4.6 7.6 1.4 7 .6 5'],
z:[9.4,'M1-9C3.4-9.2 5.4-9.4 7.8-9.6C5.4-6.4 3-3.4 .6-.2C3.4-.6 6-.4 8.4-.2'],
A:[13,'M.6 0C3-6 5-12 7-18.4C8.6-12 10-6 12 .2M3-6.4C5.6-6.8 8-6.8 10.4-7'],
B:[12,'M2-17.8C1.8-12 1.6-6 1.6 0M.8-17.2C5-19.4 10.4-17.4 9-13.6C8-10.6 5-9.8 2.2-9.6C7-10 11.6-7.6 10.4-4C9.4-.6 4.6 .6 1-.2'],
C:[12,'M11-15.6C8-20 1.6-16 1.2-8.4C1-1 6.6 2 11.4-2.6'],
D:[13.4,'M2.2-17.6C2-12 1.8-6 1.6-.2M.6-17.2C7-19.4 12.6-15 12-8.6C11.4-2 6 .8 .8-.2'],
E:[11.4,'M10-17.6C7-17.8 4.4-17.6 2.2-17.4C1.8-12 1.6-6 1.6-.4C4.6 .2 7.4 0 10.4-.6M2-9.2C4.4-9.4 6.6-9.6 8.6-9.8'],
F:[10.4,'M10-17.6C7-17.8 4.4-17.6 2.2-17.4C1.8-12 1.6-6 1.6 .2M2-9.2C4.4-9.4 6.6-9.6 8.6-9.8'],
G:[13,'M11-15.4C8-20 1.6-16 1.2-8.4C1-.4 8 2.4 11-3.4C11.2-5 11.2-6.4 11.2-7.8C9.6-7.8 8-7.6 6.6-7.4'],
H:[13.4,'M1.8-18C1.6-12 1.4-6 1.4 0M11.4-18.2C11-12 10.8-6 11 .2M1.6-8.8C5-9.2 8-9.4 11-9.6'],
I:[5,'M2.4-18C2.2-12 2-6 2 0'],
J:[10.4,'M8-18C8.2-12 8.4-6 7.2-2.4C5.8 1.4 1.4 .6 .8-3.4'],
K:[12,'M1.8-18C1.6-12 1.4-6 1.4 0M10.8-18C7.6-14 4.6-10.8 1.8-8.4C5.4-7 8.4-3 11.4 .4'],
L:[10.4,'M2-18C1.6-12 1.4-6 1.4-.4C4.4 0 7-.2 9.8-.6'],
M:[17,'M1 0C1.6-6 2.2-12 2.8-18C4.8-13 6.6-9 8.4-5C10.4-9.4 12.2-13.6 14-18.2C14.4-12 14.8-6 15.4 .2'],
N:[13.4,'M1.4 0C1.6-6 1.8-12 2-18C5-12 8-6 11.2-.4C11.2-6 11.4-12 11.6-18.2'],
O:[14.6,'M8-18C3.6-18.4 1-13.4 1.2-8C1.6 1.6 12.6 2 13.2-8.2C13.6-14 11-18.6 6.6-17.8'],
P:[11.4,'M2-17.6C1.8-12 1.6-6 1.6 .2M.8-17C6-19.6 11.4-17 10.2-12.6C9.2-9 5.4-8 2-8.2'],
Q:[14.6,'M8-18C3.6-18.4 1-13.4 1.2-8C1.6 1.6 12.6 2 13.2-8.2C13.6-14 11-18.6 6.6-17.8M8.4-4.4C10-2.6 11.6-.8 13.6 .8'],
R:[12,'M2-17.6C1.8-12 1.6-6 1.6 .2M.8-17C6-19.6 11.4-17 10.2-12.6C9.2-9 5.4-8 2-8.2C5.6-7.6 8.4-3 11.6 .2'],
S:[11.6,'M10-15.6C7.6-19.6 1.6-18.2 2-13.6C2.4-9.4 10.6-9.8 10.2-4.4C9.8 .8 3 1.6 .8-2.8'],
T:[11.4,'M.6-17.2C4.4-17.4 8.4-17.8 12.2-18.2M6.4-17.6C6.2-12 6-6 6 .2'],
U:[13.4,'M1.6-18C1-10 .8 .4 6 .4C11 .4 11.6-8 11.8-18.2'],
V:[12.6,'M.8-18C2.6-12 4.4-6 6.2 0C8.2-6 10.2-12 12.4-18.2'],
W:[18,'M.8-18C1.8-12 3-6 4.4 0C6-4.6 7.4-8.8 8.8-13C10-8.6 11.4-4.2 12.8 0C14.4-6 16-12 17.6-18.2'],
X:[12,'M1-18C4.4-12 7.8-6 11.4 .2M11-18.2C7.4-12 4-6 .6 .2'],
Y:[12,'M.8-18C2.6-14.6 4.4-11.6 6.4-9M12-18.2C9.6-12 6.8-5.6 4.2 .4'],
Z:[12,'M1.4-17.4C4.6-17.6 7.6-17.8 10.8-18C7.4-12 4-6 .8-.4C4.4-.8 8-.6 11.4-.4'],
0:[11.2,'M6-16C2.4-16.4 1-12 1.2-7.6C1.4 1.6 9.6 1.4 9.8-7.8C9.9-12.6 8.4-16.4 5-15.8'],
1:[6.6,'M1-12.8C2.4-13.8 3.4-14.8 4.4-16.2C4.2-10 4-5 4 .2'],
2:[10.6,'M1.2-12.6C2-17 9-17.4 8.6-12.2C8.2-8 4-4 1-.4C4-.6 6.6-.4 9.4-.4'],
3:[10.4,'M1.6-14.2C4-17.6 9-16 8-12C7.2-9.4 5.4-8.8 3.8-8.6C7-8.8 9.8-7 9-3.6C8 .8 2.6 .8 .8-2'],
4:[10.8,'M6.6-16.2C4.6-12 2.6-8.4 .8-5C4-5.2 7-5.4 10-5.6M7.4-9C7.2-6 7.2-3 7.2 .4'],
5:[10.4,'M8.6-15.8C6.4-15.8 4.4-15.6 2.6-15.4C2.4-13 2.1-11 1.8-9C4.6-10.6 9.4-9.4 9-4.8C8.6 .8 2.6 1 .8-2'],
6:[10.2,'M7.6-16C3.6-13.4 1-9 1.2-4.4C1.6 1 8.6 .8 8.8-4C8.8-8.4 3.2-9 1.6-4.6'],
7:[9.8,'M.8-15.6C3.6-15.8 6.4-16 9-16.2C6.8-11 5-5.6 3.6 .2'],
8:[10.2,'M7.6-13.8C6.6-17 1.6-16.4 2-13C2.4-9.6 9-8.8 8.8-4.2C8.6 .8 1.2 1 1.2-3.6C1.2-7.8 8.4-9 7.6-13.8'],
9:[10,'M8.2-12C7.6-16.8 1.4-16.6 1.4-11.6C1.4-7.4 7.4-7.4 8.2-12C8.4-8 7.8-4 6.4 .2'],
'.':[4.4,'M1.4-.3L1.8 0'], ',':[4.6,'M1.8-.8C2.2 .6 1.6 2 .6 3'], "'":[3.6,'M1.8-18C1.7-16.6 1.5-15.4 1.2-14.2'],
'!':[5,'M2.4-18C2.2-13 2-9 1.8-5M1.7-.4L1.9-.1'], ':':[4.6,'M1.8-7.6L2-7.3M1.6-.6L1.8-.3'], '-':[8,'M1-6.2C3-6.4 5-6.4 7-6.6'],
'?':[9,'M1-14.6C2.4-19.6 8.6-18.6 8-14C7.4-10.6 4-9.6 4-5M3.8-.4L4-.1'],
};
const SPACE = 6.6, LEADING = 25;

// Breaks text into balanced lines and returns placed glyphs. `max` is a width in pen units.
export function write(text, max = 260) {
  const wide = w => [...w].reduce((n, c) => n + (G[c]?.[0] ?? SPACE), 0);
  const words = text.split(' '), total = wide(text);
  const fit = lim => {
    const rows = [[]]; let x = 0;
    for (const w of words) {
      const ww = wide(w);
      if (x && x + ww > lim) { rows.push([]); x = 0; }
      rows.at(-1).push(w); x += ww + SPACE;
    }
    return rows;
  };
  let rows = fit(max);
  for (let lim = total / rows.length; lim < max; lim += 6) { const r = fit(lim); if (r.length === rows.length) { rows = r; break; } }
  const out = []; let seed = text.length * 7 + 3, w = 0;
  const rnd = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5);
  rows.forEach((row, i) => {
    let x = rnd() * 4 + 2, drift = rnd() * .02;
    for (const ch of row.join(' ')) {
      const g = G[ch];
      if (g) out.push({ d: g[1], x, y: i * LEADING + 20 + x * drift + rnd() * .9, r: rnd() * 5, s: 1 + rnd() * .07 });
      x += g ? g[0] : SPACE;
    }
    w = Math.max(w, x);
  });
  return { glyphs: out, w: w + 6, h: rows.length * LEADING + 4 };
}

export function penSVG(text, max) {
  const t = write(text, max);
  const step = Math.min(38, 1500 / t.glyphs.length);
  return { w: t.w, h: t.h, ms: step * t.glyphs.length, svg: `<svg class="pen" viewBox="0 0 ${t.w.toFixed(1)} ${t.h}" role="img" aria-label="${text.replace(/"/g, '')}">` + t.glyphs.map((g, i) =>
    `<path pathLength="1" style="--d:${(i * step) | 0}ms" transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) rotate(${g.r.toFixed(1)}) skewX(-7) scale(${g.s.toFixed(3)})" d="${g.d}"/>`).join('') + '</svg>' };
}

export function penDraw(ctx, text, x, y, scale, max) {
  const t = write(text, max);
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.lineWidth = 1.7; ctx.lineCap = ctx.lineJoin = 'round';
  for (const g of t.glyphs) {
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.r * Math.PI / 180); ctx.transform(1, 0, -.123, 1, 0, 0); ctx.scale(g.s, g.s);
    ctx.stroke(new Path2D(g.d)); ctx.restore();
  }
  ctx.restore();
  return t;
}

// What the driver writes home, from how the night went. First matching group wins, picked by the night's numbers.
const HOME = [
  "All quiet on Maple Lane. Kettle's on.", 'The baker waved with a whole loaf.', 'Someone was skating before breakfast.',
  'The lighthouse winked. I winked back.', 'Beat the 4:15. She tooted anyway.', 'Dug out four cars. One was mine.',
  'It snowed. I plowed. It snowed.', 'That was a big one. Off to bed.',
];
export function pickLine(r, index = -1) {
  const t = Math.round(r.tonnes || 0), hill = r.hillH || 0, goal = r.hillTarget || 3, s = r.stamps || {};
  const lists = [
    [r.helped, ['Ran late. The whole street brought shovels.', 'The neighbors finished it. I made cocoa.', 'Forty shovels and one plow. Good morning.']],
    [s.streets && s.hill && s.items, ['Roads, hill, lost things. A full night.', 'Nothing left to do but breakfast.', 'Everything done. Boots by the door.']],
    [hill > goal * 1.35, ['The hill has its own weather now.', 'You can see the sea from the top.', 'They may need to rename the hill.']],
    [s.items, ['Three lost things are home again.', 'Dug up three small happy endings.']],
    [r.time && r.time < 110, ['Done early. Had the moon to myself.', 'Home before the owl.']],
    [t > 140, [`Moved ${t} tonnes. My arms are fine.`, `${t} tonnes. The plow says you're welcome.`]],
    [s.hill, ['Good hill. The sleds are out already.', 'Someone small says best hill ever.']],
    [hill < .6 && hill > 0, ['Small hill. The cat likes it.', 'It is a modest hill. So am I.']],
    [index >= 0 && index < 8, [HOME[index]]],
    [true, ['Everyone slept right through it.', 'Quiet night. Good snow.', "Roads are open. Coffee's on."]],
  ];
  const pool = lists.find(l => l[0])[1];
  return pool[Math.floor(hill * 10 + t + (r.time || 0)) % pool.length];
}
