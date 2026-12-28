// Checks serve.mjs and the QR encoder.  node tools/check-serve.mjs   (uses port 4134 unless PORT is set)
// The reader samples the finished modules the way a scanner would: format bits, unmask, de-interleave, then every
// Reed-Solomon syndrome has to be zero and the text has to come back.
import { spawn } from 'node:child_process';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { qr, syndromes } from './qr.mjs';
const PORT = Number(process.env.PORT) || 4134, bad = [];
const ok = (c, m) => { if (!c) bad.push(m); };

function read(c) {
  const N = c.size, g = (x, y) => c.get(x, y) ? 1 : 0;
  let f = 0; const A = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  A.forEach(([x, y], i) => f |= g(x, y) << i);
  let f2 = 0; for (let i = 0; i < 8; i++) f2 |= g(N - 1 - i, 8) << i; for (let i = 8; i < 15; i++) f2 |= g(8, N - 15 + i) << i;
  ok(f === f2, 'format copies differ'); f ^= 0x5412;
  let r = f; for (let i = 14; i >= 10; i--) if (r >> i & 1) r ^= 0x537 << i - 10; ok(r === 0, 'format BCH');
  ok(f >> 13 === 0, 'level is not M'); const mask = f >> 10 & 7;
  const bits = []; let up = true;
  for (let x = N - 1; x > 0; x -= 2) { if (x === 6) x--; for (let t = 0; t < N; t++) { const y = up ? N - 1 - t : t; for (const xx of [x, x - 1]) if (!c.isFn(xx, y)) bits.push(g(xx, y) ^ (c.MASKS[mask](xx, y) ? 1 : 0)); } up = !up; }
  const cw = []; for (let i = 0; i + 8 <= bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const nb = c.blocks, lens = Array.from({ length: nb }, (_, i) => Math.floor(c.cap / nb) + (i >= nb - c.cap % nb ? 1 : 0)), bl = lens.map(() => []); let k = 0;
  for (let i = 0; i < Math.max(...lens); i++) for (let b = 0; b < nb; b++) if (i < lens[b]) bl[b].push(cw[k++]);
  const ecc = lens.map(() => []); for (let i = 0; i < c.ec; i++) for (let b = 0; b < nb; b++) ecc[b].push(cw[k++]);
  bl.forEach((d, b) => ok(syndromes([...d, ...ecc[b]], c.ec).every(s => s === 0), `block ${b} syndromes`));
  const d = bl.flat(), s = d.map(b => b.toString(2).padStart(8, '0')).join(''); ok(s.slice(0, 4) === '0100', 'mode');
  const lb = c.version < 10 ? 8 : 16, n = parseInt(s.slice(4, 4 + lb), 2), out = []; for (let i = 0; i < n; i++) out.push(parseInt(s.substr(4 + lb + i * 8, 8), 2));
  return new TextDecoder().decode(Uint8Array.from(out));
}
for (const t of ['A', 'http://192.168.1.4:4130/', 'http://10.0.0.231:4130/', 'http://172.16.254.199:41300/', ...[40, 60, 80, 100, 120, 150, 180, 200].map(n => 'http://x/' + 'aZ9-'.repeat(n / 4))]) ok(read(qr(t)) === t, 'QR round trip: ' + t.slice(0, 30));

const run = () => spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url))], { env: { ...process.env, PORT }, stdio: 'pipe' });
const srv = run(); let text = ''; srv.stdout.on('data', d => text += d);
try {
  await new Promise((r, j) => { srv.stdout.once('data', r); srv.once('exit', () => j(new Error('server did not start'))); });
  const code = async p => { const r = await fetch(`http://127.0.0.1:${PORT}${p}`); await r.arrayBuffer(); return [r.status, r.headers.get('content-type'), r.headers.get('cache-control')]; };
  for (const [p, m] of [['/', 'text/html'], ['/style.css', 'text/css'], ['/src/ui.js', 'text/javascript'], ['/assets/manifest.webmanifest', 'application/manifest+json'], ['/assets/icon-512.png', 'image/png'], ['/assets/favicon.svg', 'image/svg+xml']]) { const [s, t, c] = await code(p); ok(s === 200 && t.startsWith(m) && /no-cache/.test(c), `${p} -> ${s} ${t}`); }
  for (const p of ['/serve.mjs', '/package.json', '/docs/DESIGN.md', '/tools/qr.mjs', '/src/', '/src/%2e%2e/package.json', '/.git/config', '/src/..%2fserve.mjs', '/nope']) ok((await code(p))[0] === 404, `${p} should be 404`);
  const raw = await new Promise(r => { const s = connect(PORT, '127.0.0.1', () => s.write('GET /src/../../../../../etc/passwd HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n')); let b = ''; s.on('data', d => b += d); s.on('close', () => r(b)); });
  ok(raw.startsWith('HTTP/1.1 404'), 'raw traversal: ' + raw.slice(0, 20));
  const second = run(); let err = ''; second.stderr.on('data', d => err += d); const exit = await new Promise(r => second.once('exit', r));
  ok(exit === 1 && /already taken/.test(err), 'busy port message');
} finally { srv.kill(); }
console.log(bad.length ? 'FAILED\n  ' + bad.join('\n  ') : 'QR and server checks pass'); process.exit(bad.length ? 1 : 0);
