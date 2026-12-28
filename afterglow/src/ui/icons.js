// Every drawing the interface uses, as inline SVG strings. One hand: 24 grid, 1.9 stroke, round ends, and each closed
// shape is left a little open, like a loop of light that has just been let go.
const svg = (vb, body, cls = 'ic', extra = '') => `<svg class="${cls}" viewBox="0 0 ${vb}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`;
const f1 = n => +n.toFixed(2);
const TAU = Math.PI * 2;

const I = {
  play: '<path d="M8.2 5.6v12.8c0 .8.9 1.3 1.6.8l9-6.4c.6-.4.6-1.2 0-1.6l-9-6.4c-.7-.5-1.6 0-1.6.8Z" fill="currentColor" stroke-width="1.2"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3.2"/>',
  sound: '<path d="M4 10.2v3.6c0 .5.4.9.9.9h2.6l3.9 3.3c.6.5 1.5.1 1.5-.7V6.7c0-.8-.9-1.2-1.5-.7L7.5 9.3H4.9c-.5 0-.9.4-.9.9Z"/><path d="M16.3 9.4a4 4 0 0 1 0 5.2M18.9 7a7.4 7.4 0 0 1 0 10"/>',
  muted: '<path d="M4 10.2v3.6c0 .5.4.9.9.9h2.6l3.9 3.3c.6.5 1.5.1 1.5-.7V6.7c0-.8-.9-1.2-1.5-.7L7.5 9.3H4.9c-.5 0-.9.4-.9.9Z"/><path d="m16.8 9.8 4.4 4.4M21.2 9.8l-4.4 4.4"/>',
  gear: '<path d="M10.2 5.5L10.4 2.7L13.6 2.7L13.8 5.5L15.3 6.2L17.4 4.3L19.7 6.6L17.8 8.7L18.5 10.2L21.3 10.4L21.3 13.6L18.5 13.8L17.8 15.3L19.7 17.4L17.4 19.7L15.3 17.8L13.8 18.5L13.6 21.3L10.4 21.3L10.2 18.5L8.7 17.8L6.6 19.7L4.3 17.4L6.2 15.3L5.5 13.8L2.7 13.6L2.7 10.4L5.5 10.2L6.2 8.7L4.3 6.6L6.6 4.3L8.7 6.2Z"/><circle cx="12" cy="12" r="2.9"/>',
  still: '<path d="M3 8.2c2.2-2 4.4-2 6.6 0s4.4 2 6.6 0"/><path d="M3 13h18M3 17.6h12"/>',
  back: '<path d="M19.5 12H5.2M10.8 5.8 4.6 12l6.2 6.2"/>',
  prev: '<path d="M14.8 5 8 12l6.8 7" stroke-width="2.4"/>',
  next: '<path d="M9.2 5 16 12l-6.8 7" stroke-width="2.4"/>',
  nights: '<path d="M3.6 6.4v11.2c0 .9.7 1.6 1.6 1.6h13.6c.9 0 1.6-.7 1.6-1.6V6.4c0-.9-.7-1.6-1.6-1.6H7"/><path d="M15.9 13.4a4.3 4.3 0 1 1-4.7-5.8 3.7 3.7 0 0 0 4.7 5.8Z"/>',
  garage: '<path d="M3.4 14.8v-2c0-.9.5-1.6 1.4-1.8l2-.5 1.8-3.3c.4-.7 1-1.1 1.8-1.1h3.9c.7 0 1.4.4 1.8 1l2.1 3.3 1.3.4c.8.3 1.3 1 1.3 1.8v2.2c0 .8-.6 1.4-1.4 1.4"/><path d="M9.3 16.2h5"/><circle cx="7" cy="16.4" r="2.1"/><circle cx="16.8" cy="16.4" r="2.1"/><path d="M12.2 6.4v4.1M7 10.5h11"/>',
  album: '<path d="M8 4.2h10.6c.8 0 1.4.6 1.4 1.4v10.8"/><path d="M4 9.4v9c0 .8.6 1.4 1.4 1.4h9.8c.8 0 1.4-.6 1.4-1.4V8.8c0-.8-.6-1.4-1.4-1.4H6.8"/><path d="M4.4 16.2h11.8"/>',
  dawn: '<path d="M3 18.6h18M6.6 18.4a5.4 5.4 0 0 1 10.8 0"/><path d="M12 9.6V5.4M5.6 12 3.4 9.8M18.4 12l2.2-2.2"/>',
  save: '<path d="M12 4v10.6M7.6 10.6 12 15l4.4-4.4"/><path d="M4.4 15.6v2.8c0 .9.7 1.6 1.6 1.6h12c.9 0 1.6-.7 1.6-1.6v-2.8"/>',
  share: '<path d="M12 15V4.4M7.6 8.4 12 4l4.4 4.4"/><path d="M7.4 11.2H6c-.9 0-1.6.7-1.6 1.6v5.6c0 .9.7 1.6 1.6 1.6h12c.9 0 1.6-.7 1.6-1.6v-5.6c0-.9-.7-1.6-1.6-1.6h-1.4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  retry: '<path d="M19.6 13.4a7.8 7.8 0 1 1-2.3-7l2.5 2.3"/><path d="M19.9 4.2v4.6h-4.6"/>',
  leave: '<path d="M10.4 4.4H6.2c-1 0-1.8.8-1.8 1.8v11.6c0 1 .8 1.8 1.8 1.8h4.2"/><path d="M10 12h10M16 7.8l4.2 4.2-4.2 4.2"/>',
  buzz: '<rect x="8" y="4" width="8" height="16" rx="2.2"/><path d="M4.8 8.6v6.8M19.2 8.6v6.8M2 10.6v2.8M22 10.6v2.8"/>',
  calm: '<path d="M2.8 12.2C5 8.4 8.2 6.4 12 6.4s7 2 9.2 5.8"/><path d="M2.8 12.2c2.2 3.6 5.4 5.4 9.2 5.4 2.7 0 5.1-.9 7-2.7"/><circle cx="12" cy="12" r="2.6"/>',
  turn: '<path d="M4.4 12.6C4.4 8.6 7.8 6 12 6s7.6 2.4 7.6 6-3.2 6-7 6"/><path d="m15.4 14.6-3.3 3.3 3.3 3.3"/>',
  lock: '<path d="M6 11.2h12c.7 0 1.2.5 1.2 1.2v6.2c0 .7-.5 1.2-1.2 1.2H6c-.7 0-1.2-.5-1.2-1.2v-6.2c0-.7.5-1.2 1.2-1.2Z"/><path d="M8 11V8.2a4 4 0 0 1 8 0V11"/>',
  check: '<path d="m5 12.6 4.6 4.6L19.4 7" stroke-width="2.6"/>',
  firefly: '<path d="M12 9.2c2 0 3.2 1.6 3.2 4.2S14 19 12 19s-3.2-3-3.2-5.6S10 9.2 12 9.2Z" fill="currentColor" stroke="none"/><path d="M10.6 9C8.8 5.6 5.4 4.6 3.6 6.2s1.4 5 5 5.2M13.4 9c1.8-3.4 5.2-4.4 7-2.8s-1.4 5-5 5.2"/>',
  cat: '<path d="M5.4 19.2C4.2 17.6 3.8 15.4 4 13L4.6 5.4 9 8.2c2-.5 4-.5 6 0l4.4-2.8.6 7.6c.2 4.6-3.2 7.2-8 7.2-1.6 0-3-.2-4.2-.8"/><path d="M8 13.4c.6.7 1.6.7 2.2 0M13.8 13.4c.6.7 1.6.7 2.2 0"/>',
  lamp: '<path d="M8 20h5M10.4 19.8V8.4c0-2.4 1.5-4 3.8-4h.4"/><path d="M12.4 8.6c0-2.4 1.6-4.2 3.9-4.2s3.9 1.8 3.9 4.2Z" fill="currentColor"/><path d="m13.6 11.6-1 2.4M16.3 11.8v2.8M19 11.6l1 2.4"/>',
  broom: '<path d="M6 15V9.2c0-1.2 1-2.2 2.2-2.2h7.6c1.2 0 2.2 1 2.2 2.2V15"/><path d="M12 6.8V4M4.6 15.2h14.8M5.4 15.4l-1.6 4M9 15.4l-.6 4.2M15 15.4l.6 4.2M18.6 15.4l1.6 4"/><path d="M9.6 10.8v.6M14.4 10.8v.6" stroke-width="2.6"/>',
  clock: '<path d="M19.8 9.2A8.4 8.4 0 1 0 20.4 12"/><path d="M12 7.2V12l3.2 2.2"/>',
  bright: '<circle cx="12" cy="12" r="3.9"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6"/>',
  exit: '<path d="M14 4.4h4c1 0 1.8.8 1.8 1.8v11.6c0 1-.8 1.8-1.8 1.8h-4"/><path d="M14 12H4M7.8 7.8 3.6 12l4.2 4.2"/>',
  loop: '<path d="M17.6 5.8C13 2.2 4.4 5.2 4 11.8c-.4 5.6 5.4 8.6 10.4 7.2 4.6-1.2 7-5.8 5.2-9.8"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  spot: '<path d="M4 4.2h5.4v4.6H4Z" fill="currentColor"/><path d="M10 6.2 20 12.6M6.4 9.6l1.8 5.2"/><ellipse cx="14.4" cy="17.2" rx="6.2" ry="2.8"/>',
  horse: '<path d="M6.2 19.8c.2-3.4 1.6-5.2 3.8-6.2l-3 .6c-1.2.2-2.2-.8-1.8-2L8.6 6.4c.8-1.2 2-1.8 3.4-1.8l.4-1.8 1.8 2.2c3.6 1.2 5.6 4.4 5.6 8.6v6.2"/><path d="M11 8.6v.2" stroke-width="2.6"/><path d="M15.4 9.4c1 1.4 1.4 3 1.4 5"/>',
  fog: '<path d="M4 8.6h9.6M17 8.6h3M3 12.4h3.6M10 12.4h11M5 16.2h10.4M18.8 16.2H20"/><path d="M8 5.2h7"/>',
  vent: '<path d="M4 17.2c0-1.8 3.6-3 8-3s8 1.2 8 3-3.6 3-8 3-8-1.2-8-3Z"/><path d="M8 17.2h8M12 11.2V4.2M8.8 7.2 12 4l3.2 3.2"/>',
  snowball: '<circle cx="14" cy="13.2" r="6.4"/><path d="M3 19.8h17.6M3 15.6h2.2M3.6 11.8h2"/><path d="M11.6 10.4c.6-.8 1.4-1.2 2.4-1.2"/>',
  heart: '<path d="M12 8.8c-2-4.4-7-3.4-7-.2 0 1.6 1.2 2.8 3.4 3.6-3.4.6-4.8 3-3.4 4.8 1.6 2 5 .8 6.4-2.6.4 3.8 3.4 5.6 5.4 4.2 1.8-1.4 1-4.2-1.8-5.6 3.4.2 5.4-1.8 4.6-3.8-.9-2.2-4.6-2.4-7.6-.4Z"/><circle cx="12" cy="12.2" r="1.5" fill="currentColor" stroke="none"/>',
};
export const icon = (name, cls = '') => svg('24 24', I[name] || '', `ic ${cls}`.trim());

/* ---------- ink stamps, 100 grid. Used in the DOM as <img> and drawn into the finished print, so they carry everything themselves. */
const petals = (n, r0, r1, w, o = 0) => { let s = ''; for (let i = 0; i < n; i++) { const a = o + i / n * TAU, c = Math.cos(a), d = Math.sin(a), q = (r, t) => `${f1(50 + c * r - d * t)} ${f1(50 + d * r + c * t)}`; s += `<path d="M${q(r0, 0)}C${q(r0 + (r1 - r0) * .35, w)} ${q(r1, w)} ${q(r1, 0)}C${q(r1, -w)} ${q(r0 + (r1 - r0) * .35, -w)} ${q(r0, 0)}Z"/>`; } return s; };
const GLYPH = {
  cat: '<path d="M29 66c-3-6-4-13-3-21l2-19 14 9c6-1.6 10-1.6 16 0l14-9 2 19c2 17-8 28-24 28-9 0-17-2-21-7Z" fill="INK" stroke="none"/><path d="M37 52c2.5 3 6.5 3 9 0M54 52c2.5 3 6.5 3 9 0M47.5 61.5 50 63.5l2.5-2" stroke="PAPER" stroke-width="3.2"/><path d="M33 61l-9 1M34 65l-8 4M67 61l9 1M66 65l8 4" stroke="PAPER" stroke-width="2.2"/>',
  bouquet: '<g stroke-width="3.6"><path d="M50 76C48 64 42 56 33 49M50 76V44M50 76c2-12 8-20 17-27M50 76c-1-8-6-14-15-14M50 76c1-8 6-14 15-14"/></g><g fill="INK" stroke="none"><circle cx="31" cy="44" r="6.5"/><circle cx="50" cy="35" r="7.5"/><circle cx="69" cy="44" r="6.5"/><circle cx="32" cy="61" r="4.5"/><circle cx="68" cy="61" r="4.5"/></g><path d="M50 22v-3M39 26l-2-3M61 26l2-3" stroke-width="3"/>',
  perfect: '<circle cx="50" cy="50" r="20" stroke-width="5.5"/><circle cx="50" cy="50" r="4.5" fill="INK" stroke="none"/><path d="M50 21v7M50 72v7M21 50h7M72 50h7" stroke-width="4"/>',
  eight: '<path d="M50 50C42 36 24 36 24 50s18 14 26 0 26-14 26 0-18 14-26 0Z" stroke-width="6"/>',
  great: `<g fill="INK" stroke="none">${petals(9, 9, 29, 9)}</g><circle cx="50" cy="50" r="5" fill="INK" stroke="none"/>`,
  chain: '<g stroke-width="5"><circle cx="34" cy="50" r="11.5"/><circle cx="50" cy="50" r="11.5"/><circle cx="66" cy="50" r="11.5"/></g>',
  broom: '<path d="M33 56V42c0-4 3-7 7-7h20c4 0 7 3 7 7v14Z" fill="INK" stroke="none"/><path d="M50 34v-8M31 60h38M34 62l-5 13M43 62l-2 13M57 62l2 13M66 62l5 13" stroke-width="4"/><path d="M43 44v3M57 44v3" stroke="PAPER" stroke-width="4.5"/>',
  scene: '<path d="M25 33h50v32H25Z" fill="INK" stroke="none"/><path d="M50 38l3.4 7.2 7.8 1-5.7 5.4 1.4 7.800L50 55.6l-6.900 3.800 1.4-7.800-5.7-5.4 7.800-1Z" fill="PAPER" stroke="none"/><path d="M34 65v10M66 65v10M28 75h44" stroke-width="4"/>',
  horse: '<path d="M35 74c0-10 4-15 10-18l-9 2c-5 1-8-3-6-7l8-15c3-5 7-7 12-7l2-7 6 8c11 4 16 14 16 26v18Z" fill="INK" stroke="none"/><path d="M45 39v.5" stroke="PAPER" stroke-width="5"/><path d="M60 38c4 6 5 12 5 21" stroke="PAPER" stroke-width="3.5"/>',
  vent: '<ellipse cx="50" cy="66" rx="25" ry="9" fill="INK" stroke="none"/><path d="M36 66h28" stroke="PAPER" stroke-width="3"/><path d="M50 51V26M39 36l11-11 11 11M33 52v-7M67 52v-7" stroke-width="5"/>',
  snowman: '<circle cx="50" cy="62" r="15" fill="INK" stroke="none"/><circle cx="50" cy="38" r="10.5" fill="INK" stroke="none"/><path d="M46.5 36.5v.3M53.5 36.5v.3M50 57v.3M50 65v.3" stroke="PAPER" stroke-width="3.6"/><path d="M35 57 24 48M65 57l11-13M40 27h20M44 26v-6h12v6" stroke-width="4"/>',
  wake: '<path d="M34 48c0-10 7-17 16-17s16 7 16 17Z" fill="INK" stroke="none"/><path d="M50 31v-6M36 57l-5 9M45 58l-2 11M55 58l2 11M64 57l5 9" stroke-width="4.2"/>',
};
const RING = [
  '<circle cx="50" cy="50" r="45" stroke-width="3.4"/><circle cx="50" cy="50" r="39.5" stroke-width="1.5"/>',
  (() => { let d = ''; for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU, r = 43.5 + 2.6 * Math.cos(a * 14); d += `${i ? 'L' : 'M'}${f1(50 + Math.cos(a) * r)} ${f1(50 + Math.sin(a) * r)}`; } return `<path d="${d}Z" stroke-width="3.2"/><circle cx="50" cy="50" r="37.5" stroke-width="1.5"/>`; })(),
  '<path d="M50 4.5 89.4 27.2v45.6L50 95.5 10.6 72.8V27.2Z" stroke-width="3.4"/><path d="M50 11 83.8 30.5v39L50 89 16.2 69.5v-39Z" stroke-width="1.5"/>',
];
const KINDS = { wakeAll: 'wake' };
export const INKS = ['#a8321f', '#1f5c49', '#2a4478'];
export const stampKind = (slot, label = '') => slot === 0 ? 'cat' : slot === 1 ? 'bouquet'
  : /scene/i.test(label) ? 'scene' : /horse/i.test(label) ? 'horse' : /vent/i.test(label) ? 'vent' : /snowm/i.test(label) ? 'snowman'
  : /eight/i.test(label) ? 'eight' : /chain/i.test(label) ? 'chain' : /broom|sweeper/i.test(label) ? 'broom' : /wake|awake|everything/i.test(label) ? 'wake' : /great|big|bloom/i.test(label) ? 'great' : 'perfect';
// An inked impression: worn edges and little dry spots, different every slot.
export function stampSVG(slot, kind, { ink = INKS[slot % 3], paper = '#efe8da', rough = true } = {}) {
  kind = KINDS[kind] || kind;
  const fx = rough ? `<filter id="k" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="${slot * 7 + 3}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".3" numOctaves="3" seed="${slot * 5 + 11}"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7.5 5.6" result="h"/><feComposite in="d" in2="h" operator="in"/></filter>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round">${fx}<g ${rough ? 'filter="url(#k)"' : ''} stroke="${ink}">${RING[slot % 3]}<g transform="translate(50 50) scale(1.13) translate(-50 -50)">${(GLYPH[kind] || GLYPH.perfect).replaceAll('INK', ink).replaceAll('PAPER', paper)}</g></g></svg>`;
}
export const stampURL = (slot, kind, o) => 'data:image/svg+xml,' + encodeURIComponent(stampSVG(slot, kind, o));
// The same mark as a flat interface glyph: solid when earned, open outline when not.
const OUTER = [RING[0], RING[1], RING[2]].map(r => r.split(' stroke-width')[0]);
export function stampMark(slot, kind, got) {
  kind = KINDS[kind] || kind; const g = GLYPH[kind] || GLYPH.perfect, o = OUTER[slot % 3];
  return `<svg class="mark${got ? ' got' : ''}" viewBox="0 0 100 100" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` + (got
    ? `${o} fill="currentColor"/><g stroke="var(--ink)">${g.replaceAll('INK', 'var(--ink)').replaceAll('PAPER', 'currentColor')}</g>`
    : `<g stroke="currentColor">${o} stroke-width="5"/>${g.replaceAll('INK', 'currentColor').replaceAll('PAPER', 'var(--ink)')}</g>`) + '</svg>';
}

/* ---------- flower species, 64 grid */
const P = (n, r0, r1, w, fill, o = 0, tip = 1) => { let s = ''; for (let i = 0; i < n; i++) s += `<path transform="rotate(${f1(o + i * 360 / n)} 32 32)" d="M32 ${32 - r0}C${32 - w * 1.1} ${f1(32 - r0 - (r1 - r0) * .4)} ${f1(32 - w * tip)} ${f1(32 - r1 * .96)} 32 ${32 - r1}C${f1(32 + w * tip)} ${f1(32 - r1 * .96)} ${32 + w * 1.1} ${f1(32 - r0 - (r1 - r0) * .4)} 32 ${32 - r0}Z" fill="${fill}"/>`; return s; };
const FLOWER = {
  daisy: () => P(13, 6, 28, 4.2, '#f6efe0') + P(13, 7, 20, 2, '#e2d6bd', 13.8) + '<circle cx="32" cy="32" r="8" fill="#ffb12e"/><circle cx="30" cy="30" r="4" fill="#ffd573"/>',
  tulip: () => '<path d="M32 40v20" stroke="#4f9a6b" stroke-width="3" stroke-linecap="round"/><path d="M32 58C20 56 16 46 16 38c8 2 15 9 16 20ZM32 58c10-2 15-10 15-17-7 1-14 7-15 17Z" fill="#4f9a6b"/><path d="M15 10c6 1 9 4 11 8 1-6 3-10 6-13 3 3 5 7 6 13 2-4 5-7 11-8 2 18-3 33-17 33S13 28 15 10Z" fill="#ff6f61"/><path d="M32 5c-7 8-9 26 0 38 9-12 7-30 0-38Z" fill="#ffa184"/>',
  dandelion: () => { let s = '<path d="M32 34v27" stroke="#8fae86" stroke-width="2.6" stroke-linecap="round"/>'; for (let k = 0; k < 2; k++) { const n = k ? 11 : 20, r = k ? 14 : 24; for (let i = 0; i < n; i++) { const a = i / n * TAU + k * .2, x = f1(32 + Math.cos(a) * r), y = f1(28 + Math.sin(a) * r); s += `<path d="M32 28 ${x} ${y}" stroke="#d9e6e4" stroke-width=".9" opacity=".75"/><circle cx="${x}" cy="${y}" r="${k ? 1.9 : 2.5}" fill="#f4fbf8"/>`; } } return s + '<circle cx="32" cy="28" r="4.2" fill="#c8a877"/>'; },
  lily: () => P(3, 3, 30, 7.5, '#ffd7e6', 60, .5) + P(3, 3, 31, 8.5, '#ff9fc4', 0, .5) + P(6, 4, 23, 1.1, '#e0457f', 0, .4) + [0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a + 30} 32 32)" d="M32 30V20" stroke="#fff2d8" stroke-width="1.2"/><circle transform="rotate(${a + 30} 32 32)" cx="32" cy="19" r="1.9" fill="#ffb12e"/>`).join(''),
  poppy: () => '<path d="M32 33C14 40 4 28 9 17 14 7 26 6 32 14c6-8 18-7 23 3 5 11-5 23-23 16Z" fill="#ff5a3c"/><path d="M32 31C16 26 7 38 11 47c4 10 16 12 21 4 5 8 17 6 21-4 4-9-5-21-21-16Z" fill="#ff7d4d"/><circle cx="32" cy="32" r="7.5" fill="#1d1a22"/><g stroke="#ffd98a" stroke-width="1.3">' + Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 32 32)" d="M32 23.5v-4"/>`).join('') + '</g><circle cx="32" cy="32" r="3" fill="#8fd08c"/>',
  fern: () => { let s = ''; for (let b = 0; b < 5; b++) { s += `<g transform="rotate(${b * 72} 32 32)"><path d="M32 30Q33 16 32 3" stroke="#7df0c4" stroke-width="1.7" stroke-linecap="round" fill="none"/>`; for (let i = 0; i < 6; i++) { const y = 25 - i * 3.7, l = 8.5 - i * 1.15; s += `<path d="M32 ${f1(y)}q${f1(l * .5)} ${f1(-l * .2)} ${f1(l)} ${f1(-l * .75)}M32 ${f1(y)}q${f1(-l * .5)} ${f1(-l * .2)} ${f1(-l)} ${f1(-l * .75)}" stroke="#4fd6a6" stroke-width="1.7" stroke-linecap="round" fill="none"/>`; } s += '<circle cx="32" cy="3" r="2" fill="#fff6c9"/></g>'; } return s + '<circle cx="32" cy="32" r="3.6" fill="#fff6c9"/>'; },
};
const SPECIES = s => { s = String(s || '').toLowerCase(); return /tulip/.test(s) ? 'tulip' : /dandel|puff/.test(s) ? 'dandelion' : /lily/.test(s) ? 'lily' : /poppy/.test(s) ? 'poppy' : /fern|spark/.test(s) ? 'fern' : 'daisy'; };
export const flowerSVG = (species, cls = '') => `<svg class="flower ${cls}" viewBox="0 0 64 64" fill="none" aria-hidden="true">${FLOWER[SPECIES(species)]()}</svg>`;

/* ---------- cars, side view, 120 x 72, ground at y 62 */
const W = (x, r = 9) => `<circle cx="${x}" cy="${62 - r}" r="${r}" fill="#14181b"/><circle cx="${x}" cy="${62 - r}" r="${f1(r * .45)}" fill="#cfc6b4"/>`;
const LIT = (x, y, w = 4, h = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6" fill="#ff4a2e"/>`;
const FRONT = (x, y) => `<circle cx="${x}" cy="${y}" r="3" fill="#ffe9ad"/>`;
const CAR = {
  pip: `<path d="M27 54c-3 0-5-2-5-5V38c0-3 1-5 4-6l6-13c2-4 5-6 9-6h20c5 0 8 2 11 6l9 13 12 3c4 1 6 4 6 8v6c0 3-2 5-5 5Z" fill="#f3c04b"/><path d="M36 21c1-2 3-3 5-3h12v14H31Zm21-3h5c3 0 5 1 7 4l7 10H57Z" fill="#1c3038"/>${W(38, 10)}${W(82, 10)}${LIT(20, 39)}${FRONT(97, 42)}`,
  loaf: `<path d="M16 54c-3 0-5-2-5-5V22c0-8 5-13 13-13h44c5 0 9 2 12 6l12 17 11 3c4 1 6 4 6 8v6c0 3-2 5-5 5Z" fill="#d9925a"/><path d="M11 30h72v5H11Z" fill="#f4e6cd"/><path d="M71 16c3 0 5 1 7 4l7 11H67V16Z" fill="#1c3038"/>${W(31, 10)}${W(88, 10)}${LIT(9, 40)}${FRONT(106, 43)}`,
  scoop: `<path d="M41 14c-7-2-7-12 2-12 2-3 9-3 11 0 8 0 9 10 1 12Z" fill="#ffc4d2"/><path d="m43 13 5 9 6-9Z" fill="#d8a05f"/><path d="M15 55c-3 0-5-2-5-5V26c0-4 3-7 7-7h51c5 0 8 2 10 6l5 11 18 3c5 1 7 4 7 8v3c0 3-2 5-5 5Z" fill="#f5efe2"/><path d="M10 44h96v5H10Z" fill="#7cc8b6"/><path d="M22 25h28v13H22Z" fill="#1c3038"/><path d="M19 24h34v4c0 2-3 3-5.7 3s-5.7-1-5.7-3c0 2-3 3-5.7 3s-5.6-1-5.6-3c0 2-3 3-5.6 3S19 30 19 28Z" fill="#ff7f87"/><path d="M61 24h7c3 0 4 1 5 3l4 10H61Z" fill="#1c3038"/>${W(30)}${W(87)}${LIT(8, 38)}${FRONT(106, 44)}`,
  wedge: `<path d="M12 54c-3 0-5-2-5-5l1-10c0-3 2-5 5-5l19-3 14-11c2-1 4-2 7-2h9c3 0 5 1 7 2l18 14 24 9c3 1 4 3 4 5v2c0 3-2 4-5 4Z" fill="#e4e0d6"/><path d="m43 31 9-7c1-1 2-1 3-1h6c2 0 3 0 5 1l10 8Z" fill="#1c3038"/><path d="M8 41h104v3H8Z" fill="#e85a3a"/><path d="M9 26h16v4H9Z" fill="#e4e0d6"/><path d="M16 30v5" stroke="#e4e0d6" stroke-width="3"/>${W(29, 9)}${W(90, 9)}<rect x="6" y="36" width="9" height="3.5" rx="1.5" fill="#ff4a2e"/><rect x="96" y="35" width="8" height="5" rx="1.5" fill="#ffe9ad"/>`,
  biscuit: `<g><circle cx="17" cy="25" r="6" fill="#ff5a3c"/><circle cx="29" cy="20" r="7" fill="#ffb12e"/><circle cx="41" cy="25" r="6" fill="#ff8c69"/><circle cx="23" cy="28" r="5" fill="#f6efe0"/><circle cx="36" cy="29" r="5" fill="#ff5a3c"/></g><path d="M14 54c-3 0-5-2-5-5V35c0-2 1-3 3-3h37l1-14c0-4 3-6 7-6h12c4 0 7 2 9 5l8 15 16 3c4 1 7 4 7 8v6c0 3-2 5-5 5Z" fill="#6fa58a"/><path d="M57 18h12c2 0 3 1 4 2l6 12H56Z" fill="#1c3038"/><path d="M9 41h42v3H9Z" fill="#f4e6cd"/>${W(29, 10)}${W(87, 10)}${LIT(7, 36)}${FRONT(104, 42)}`,
  comet: `<path d="M5 14c10 0 20 7 27 18H12C8 28 5 21 5 14Z" fill="#e85a3a"/><path d="M13 52C7 50 4 46 4 41s4-10 12-11l22-2c5-7 12-11 21-11s16 4 21 11c20 1 33 7 36 16 1 5-2 8-7 8Z" fill="#5f86b8"/><path d="M46 28c3-4 7-6 13-6s11 2 14 6Z" fill="#1c3038"/><path d="M10 39h98l5 4H9Z" fill="#f4e6cd"/>${W(32, 9)}${W(87, 9)}<circle cx="5" cy="41" r="4" fill="#ffb12e"/><circle cx="5" cy="41" r="2" fill="#fff0c4"/>${FRONT(110, 41)}`,
};
export const carSVG = (id, cls = '') => `<svg class="carart ${cls}" viewBox="0 0 120 66" fill="none" aria-hidden="true">${CAR[id] || CAR.pip}</svg>`;

/* ---------- hearts of each night as a barely-exposed latent image, 100 grid */
const spokes = (n, cx, cy, r) => Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return `<path d="M${cx} ${cy}L${f1(cx + Math.cos(a) * r)} ${f1(cy + Math.sin(a) * r)}"/><circle cx="${f1(cx + Math.cos(a) * r)}" cy="${f1(cy + Math.sin(a) * r)}" r="3.4" fill="currentColor"/>`; }).join('');
const HEART = {
  sign: '<path d="M50 92V56"/><rect x="24" y="16" width="52" height="38" rx="8"/><path d="M31 41V29h5v12ZM42 41V29h6v6h-6M60 29h-6v12h6M54 35h5M65 41V29l6 12V29"/><path d="M14 92h72"/>',
  screen: '<path d="M12 20h76v42H12Z"/><path d="M24 62v30M76 62v30M24 77h52"/><path d="M34 48c-6-12 8-20 16-8 8-12 22-4 16 8-4 7-12 6-16 0-4 6-12 7-16 0Z"/><path d="M8 92h84"/>',
  ferris: `<circle cx="50" cy="42" r="30"/>${spokes(10, 50, 42, 30)}<path d="m50 42-18 50M50 42l18 50M22 92h56"/>`,
  lighthouse: '<path d="M42 40 36 92h28l-6-52ZM40 40h20M43 40V27h14v13M41 27l9-9 9 9ZM39 62h22M37.5 77h25"/><path d="M39 32 8 22M39 36 8 42M61 32l31-10M61 36l31 6M12 92h76"/>',
  balloon: '<path d="M50 10c18 0 28 12 28 27 0 14-12 24-20 34H42C34 61 22 51 22 37c0-15 10-27 28-27Z"/><path d="M50 10c-10 6-13 18-13 27 0 13 4 24 7 34M50 10c10 6 13 18 13 27 0 13-4 24-7 34M43 71l1 9M57 71l-1 9M42 80h16v10H42Z"/>',
  pine: '<path d="M50 12 36 32h8L30 52h9L22 76h56L61 52h9L56 32h8ZM45 76v14h10V76"/><path d="M40 30c6 4 14 4 20 0M34 50c10 6 22 6 32 0M28 70c14 7 30 7 44 0"/><path d="M50 4v5M46 7h8M14 90h72"/>',
};
export const heartSVG = (type, cls = '') => `<svg class="latent ${cls}" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${HEART[type] || HEART.sign}</svg>`;

/* ---------- the wax pencil ring that picks things on a contact sheet: circle it. */
export const waxRing = (cls = '') => `<svg class="wax ${cls}" viewBox="0 0 200 200" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-linecap="round" aria-hidden="true"><path d="M126 9C74-2 16 14 8 84c-7 66 32 108 94 107 60-1 92-44 90-101C190 36 152 6 88 12" stroke-width="5" vector-effect="non-scaling-stroke"/><path d="M118 6C70 1 22 20 11 82c-9 60 26 103 88 106 64 2 96-46 91-102-4-46-36-72-84-75" stroke-width="2" opacity=".55" vector-effect="non-scaling-stroke"/></svg>`;
