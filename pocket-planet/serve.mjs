// Pocket Planet: tiny static server, no dependencies. `npm start` or `node serve.mjs [port]`
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 4140);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(root, p));
    const type = types[extname(file)];
    if (!file.startsWith(root + sep) || !type || /(^|[\\/])\./.test(p)) throw 0;
    if (!(await stat(file)).isFile()) throw 0;
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
    res.end(await readFile(file));
  } catch { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('Not found'); }
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${port} is busy. Try: node serve.mjs ${port + 1}`);
  else console.error(e.message);
  process.exit(1);
});
server.listen(port, '0.0.0.0', () => {
  const lan = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  console.log(`\n  Pocket Planet is running\n\n  This computer   http://localhost:${port}`);
  for (const ip of lan) console.log(`  Phone (Wi-Fi)   http://${ip}:${port}`);
  console.log('\n  Press Ctrl+C to stop\n');
});
