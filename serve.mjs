// Serves all four games from one address. No dependencies.  npm start  (or: PORT=5000 npm start)
import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { readFile, stat } from 'node:fs/promises'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), port = +process.env.PORT || 4100;
const GAMES = ['soft-green', 'night-plow', 'afterglow', 'pocket-planet'], OPEN = new Set(['index.html', 'posters', ...GAMES]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
http.createServer(async (req, res) => {
  const no = () => res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  try {
    const url = new URL(req.url, 'http://x'), parts = path.posix.normalize(decodeURIComponent(url.pathname)).split('/').filter(Boolean);
    if (!parts.length) parts.push('index.html');
    if (parts.some(p => p.startsWith('.') || p.includes('\\') || p.includes('\0')) || parts.includes('node_modules') || !OPEN.has(parts[0])) return no();
    if (parts.length === 1 && GAMES.includes(parts[0])) { if (!url.pathname.endsWith('/')) return res.writeHead(302, { location: `/${parts[0]}/${url.search}` }).end(); parts.push('index.html'); }
    const file = path.join(root, ...parts), type = TYPES[path.extname(file)];
    if (!type || !(await stat(file)).isFile()) return no();
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' }).end(await readFile(file));
  } catch { no(); }
}).on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=${port + 1} npm start` : e.message); process.exit(1); })
  .listen(port, () => {
    console.log(`\n  Claude Arcade\n\n  On this computer   http://localhost:${port}`);
    for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) console.log(`  On your phone      http://${a.address}:${port}   (same Wi-Fi)`);
    console.log('\n  Ctrl+C to stop\n');
  });
