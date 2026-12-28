// QR code encoder (byte mode, versions 1-10, error correction M). Zero dependencies.
//   qr('http://192.168.1.4:4130/') -> {size, get(x,y) -> bool, version, mask}
//   qrText(code) -> string for a terminal (half blocks, 4-module quiet zone)
const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];         // level M
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];          // codewords per version
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;

export function rsRemainder(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) { const g = new Array(gen.length + 1).fill(0); gen.forEach((c, j) => { g[j] ^= c; g[j + 1] ^= mul(c, EXP[i]); }); gen = g; }
  const r = new Array(n).fill(0);
  for (const d of data) { const f = d ^ r.shift(); r.push(0); for (let j = 0; j < n; j++) r[j] ^= mul(gen[j + 1], f); }
  return r;
}
export const syndromes = (block, n) => Array.from({ length: n }, (_, i) => block.reduce((s, c) => mul(s, EXP[i]) ^ c, 0));

const MASKS = [
  (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
  (x, y) => ((x / 3 | 0) + (y >> 1)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
  (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
];

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1;
  const cap = v => TOTAL[v] - EC_PER_BLOCK[v] * BLOCKS[v];
  while (v <= 10 && bytes.length + (v < 10 ? 2 : 3) > cap(v)) v++;
  if (v > 10) throw new Error('Text too long for this QR encoder');
  // data bits
  const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push(val >> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const need = cap(v) * 8;
  put(0, Math.min(4, need - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0xec; data.length < cap(v); p ^= 0xec ^ 0x11) data.push(p);
  // blocks, interleaved
  const nb = BLOCKS[v], ecn = EC_PER_BLOCK[v], short = Math.floor(cap(v) / nb), longFrom = nb - cap(v) % nb;
  const blocks = []; for (let i = 0, k = 0; i < nb; i++) { const len = short + (i >= longFrom ? 1 : 0); const d = data.slice(k, k += len); blocks.push({ d, e: rsRemainder(d, ecn) }); }
  const out = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ecn; i++) for (const b of blocks) out.push(b.e[i]);
  // matrix
  const N = 17 + 4 * v, m = Array.from({ length: N }, () => new Array(N).fill(0)), fn = Array.from({ length: N }, () => new Array(N).fill(false));
  const set = (x, y, d) => { if (x >= 0 && y >= 0 && x < N && y < N) { m[y][x] = d ? 1 : 0; fn[y][x] = true; } };
  for (let i = 0; i < N; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  const finder = (cx, cy) => { for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4); } };
  finder(3, 3); finder(N - 4, 3); finder(3, N - 4);
  const al = ALIGN[v];
  for (const ay of al) for (const ax of al) {
    if ((ax === 6 && ay === 6) || (ax === 6 && ay === N - 7) || (ax === N - 7 && ay === 6)) continue;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(ax + x, ay + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }
  const format = mask => {
    let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; // level M = 00
    const f = (mask << 10 | r) ^ 0x5412, b = i => f >> i & 1;
    for (let i = 0; i <= 5; i++) set(8, i, b(i));
    set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) set(N - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) set(8, N - 15 + i, b(i));
    set(8, N - 8, 1);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const a = N - 11 + i % 3, c = i / 3 | 0; set(a, c, b >> i & 1); set(c, a, b >> i & 1); } }
  // zigzag
  let k = 0, up = true; const total = out.length * 8;
  for (let right = N - 1; right >= 1; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let t = 0; t < N; t++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = up ? N - 1 - t : t;
      if (!fn[y][x] && k < total) { m[y][x] = out[k >> 3] >> 7 - (k & 7) & 1; k++; }
    }
  }
  const flip = q => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!fn[y][x] && MASKS[q](x, y)) m[y][x] ^= 1; };
  let best = 0, bestP = Infinity;
  for (let q = 0; q < 8; q++) { flip(q); format(q); const p = penalty(m, N); if (p < bestP) { bestP = p; best = q; } flip(q); }
  flip(best); format(best);
  return { size: N, version: v, mask: best, get: (x, y) => !!m[y]?.[x], isFn: (x, y) => fn[y][x], blocks: nb, ec: ecn, cap: cap(v), MASKS };
}

function penalty(m, N) {
  let p = 0, dark = 0;
  const line = at => {
    let run = 0, prev = -1, s = '';
    for (let i = 0; i < N; i++) { const c = at(i); s += c; if (c === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; prev = c; } }
    for (const pat of ['10111010000', '00001011101']) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40;
  };
  for (let a = 0; a < N; a++) { line(i => m[a][i]); line(i => m[i][a]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { dark += m[y][x]; if (x < N - 1 && y < N - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
}

export function qrText(c, { color = true, quiet = 4 } = {}) {
  const rows = [];
  for (let y = -quiet; y < c.size + quiet; y += 2) {
    let s = '';
    for (let x = -quiet; x < c.size + quiet; x++) {
      const a = c.get(x, y), b = c.get(x, y + 1);               // true = dark module; the light ones are printed
      s += a ? (b ? ' ' : '\u2584') : (b ? '\u2580' : '\u2588');
    }
    rows.push(color ? `\x1b[38;5;231;48;5;16m${s}\x1b[0m` : s);
  }
  return rows.join('\n');
}
