// AFTERGLOW local server. Zero dependencies.  npm start   (PORT=4131 npm start for another port)
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { qr, qrText } from './tools/qr.mjs';

const ROOT = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT) || 4130;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.glsl': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};
const OPEN = ['index.html', 'style.css', 'src', 'assets'];      // nothing else in the folder is reachable

async function resolve(url) {
  let path;
  try { path = decodeURIComponent(new URL(url, 'http://x').pathname); } catch { return null; }
  if (path === '/') path = '/index.html';
  if (path === '/favicon.ico') path = '/assets/icon-32.png';
  if (path.includes('\0') || path.includes('\\')) return null;
  const parts = path.split('/').filter(Boolean);
  if (parts.some(p => p.startsWith('.')) || !OPEN.includes(parts[0]) || !MIME[extname(path).toLowerCase()]) return null;
  try {
    const file = await realpath(join(ROOT, ...parts));          // follows links, so a link out of the folder is caught below
    if (!OPEN.some(o => file === join(ROOT, o) || file.startsWith(join(ROOT, o) + sep))) return null;
    const s = await stat(file);
    return s.isFile() ? { file, size: s.size } : null;
  } catch { return null; }
}

const server = createServer(async (req, res) => {
  const head = { 'Cache-Control': 'no-cache, no-store, must-revalidate', 'X-Content-Type-Options': 'nosniff' };
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { ...head, Allow: 'GET, HEAD' }).end(); return; }
  const hit = await resolve(req.url);
  if (!hit) { res.writeHead(404, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }).end('Not here.'); return; }
  res.writeHead(200, { ...head, 'Content-Type': MIME[extname(hit.file).toLowerCase()], 'Content-Length': hit.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(hit.file).on('error', () => res.destroy()).pipe(res);
});

function wifi() {
  const all = Object.entries(networkInterfaces()).flatMap(([name, l]) => (l || []).filter(a => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => ({ name, ip: a.address })));
  const score = a => (/^(en|eth|wl|Wi-?Fi)/i.test(a.name) ? 2 : 0) + (/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.ip) ? 1 : 0) - (/^(utun|bridge|docker|veth|vmnet|tailscale)/i.test(a.name) ? 4 : 0);
  return all.sort((a, b) => score(b) - score(a))[0]?.ip;
}

server.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  Port ${PORT} is already taken. Afterglow may be open in another window.\n  Try http://localhost:${PORT}/ or start on another port:  PORT=${PORT + 10} npm start\n`);
  else console.error(`\n  Could not start: ${e.message}\n`);
  process.exit(1);
});
server.listen(PORT, '0.0.0.0', () => {
  const ip = wifi(), lines = ['', '  AFTERGLOW', '', `  This computer   http://localhost:${PORT}/`];
  if (ip) {
    const url = `http://${ip}:${PORT}/`;
    lines.push(`  Your phone      ${url}`, '', qrText(qr(url), { color: process.stdout.isTTY || !!process.env.FORCE_COLOR }).replace(/^/gm, '  '), '', '  Same Wi-Fi, then point the camera at the code.');
  } else lines.push('', '  No Wi-Fi found, so phones cannot join yet.');
  lines.push('  Ctrl C to stop.', '');
  console.log(lines.join('\n'));
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(); server.closeAllConnections?.(); process.exit(0); });
