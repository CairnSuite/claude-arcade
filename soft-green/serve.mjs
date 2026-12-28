// Soft Green: tiny static server, no dependencies.  npm start  (or: PORT=4111 npm start)
import http from 'node:http'; import { readFile, stat } from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url)), port = +process.env.PORT || 4110;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const open = (p) => p === 'index.html' || p === 'manifest.webmanifest' || /^(src|icons)\/[\w.-]+$/.test(p);   // only the game's own files are served
http.createServer(async (req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html'; } catch { p = ''; }
  if (p === 'favicon.ico') p = 'icons/icon-192.png';
  if (!open(p)) { res.writeHead(404).end('not here'); return; }
  try {
    const f = path.join(root, p); await stat(f);
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(await readFile(f));
  } catch { res.writeHead(404).end('not here'); }
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is busy. Try: PORT=4111 npm start` : e.message); process.exit(1); })
  .listen(port, '0.0.0.0', () => {
    console.log(`\n  soft green\n\n  on this computer   http://localhost:${port}`);
    for (const list of Object.values(os.networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`  on your phone      http://${a.address}:${port}`);
    console.log('\n  ctrl + c to stop\n');
  });
