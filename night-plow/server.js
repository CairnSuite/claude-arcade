// Tiny static server, Node built-ins only. `npm start`, then open the printed address.
// PORT=4121 npm start   uses another port
// DEV=1 npm start       also serves the pages in dev/
import { createServer, get } from 'node:http';
import { promises as fs } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const ROOT = await fs.realpath(dirname(fileURLToPath(import.meta.url)));
const PORT = process.env.PORT === undefined || process.env.PORT === '' ? 4120 : Number(process.env.PORT);
const OPEN = new Set(['index.html', 'style.css', 'manifest.webmanifest', 'src', 'vendor', 'fonts', 'icons', ...(process.env.DEV ? ['dev'] : [])]); // everything else stays private
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
};
const SQUEEZE = new Set(['.html', '.js', '.css', '.json', '.svg', '.webmanifest']);
const br = promisify(brotliCompress), gz = promisify(gzip), packed = new Map(); // compressed once per version of a file

function pack(file, tag, kind, body) {
  const key = `${kind} ${file}`, had = packed.get(key); if (had && had.tag === tag) return had.data;
  const data = kind === 'br' ? br(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }) : gz(body, { level: 7 });
  packed.set(key, { tag, data }); data.catch(() => packed.delete(key)); return data;
}

/** The real file for a request, or null for anything that is not part of the game. */
async function find(url) {
  let path; try { path = normalize(decodeURIComponent(new URL(url, 'http://x').pathname)); } catch { return null; }
  const parts = path.split(/[\\/]/).filter(Boolean); if (!parts.length) parts.push('index.html');
  if (path.includes('\0') || parts.some((p) => p.startsWith('.')) || !OPEN.has(parts[0])) return null;
  try {
    const file = await fs.realpath(join(ROOT, ...parts)), st = await fs.stat(file);
    if (!st.isFile() || !file.startsWith(ROOT + sep) || !TYPES[extname(file)] || !OPEN.has(file.slice(ROOT.length + 1).split(sep)[0])) return null;
    return { file, st };
  } catch { return null; }
}

const server = createServer(async (req, res) => {
  const say = (code, head = {}) => { res.writeHead(code, { 'content-type': 'text/plain; charset=utf-8', ...head }); res.end(req.method === 'HEAD' ? '' : { 404: 'Not found', 405: 'Not allowed', 500: 'Something went wrong' }[code]); };
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return say(405, { allow: 'GET, HEAD' });
    const hit = await find(req.url); if (!hit) return say(404);
    const { file, st } = hit, ext = extname(file), tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    const head = { 'content-type': TYPES[ext], 'cache-control': 'no-cache', etag: tag, 'x-content-type-options': 'nosniff', ...(SQUEEZE.has(ext) ? { vary: 'accept-encoding' } : {}) };
    if ((req.headers['if-none-match'] || '').split(/,\s*/).some((t) => t.replace(/^W\//, '') === tag)) { res.writeHead(304, head); return res.end(); }
    let body = await fs.readFile(file); const takes = String(req.headers['accept-encoding'] || '');
    const kind = SQUEEZE.has(ext) && body.length > 600 ? (/\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : '') : '';
    if (kind) { body = await pack(file, tag, kind, body); head['content-encoding'] = kind; }
    res.writeHead(200, { ...head, 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) { console.error(e.message); if (res.headersSent) res.destroy(); else say(500); }
});

server.on('error', (e) => {
  const quit = (text) => { console.error(text); process.exit(1); };
  if (e.code === 'EACCES') quit(`Port ${PORT} needs special rights. Try another one:\n\n  PORT=4121 npm start\n`);
  if (e.code !== 'EADDRINUSE') quit(`Night Plow could not start: ${e.message}`);
  // Is it this game, already running?
  const ask = get({ host: '127.0.0.1', port: PORT, path: '/manifest.webmanifest', timeout: 800 }, (r) => {
    let text = ''; r.setEncoding('utf8'); r.on('data', (d) => { text += d; if (text.length > 4000) r.destroy(); });
    r.on('close', () => quit(text.includes('"Night Plow"') ? `Night Plow is already running. Open http://localhost:${PORT}` : `Port ${PORT} is busy with something else. Try another one:\n\n  PORT=${PORT + 1} npm start\n`));
  });
  ask.on('timeout', () => ask.destroy()); ask.on('error', () => quit(`Port ${PORT} is busy with something else. Try another one:\n\n  PORT=${PORT + 1} npm start\n`));
});

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) { console.error(`PORT should be a number from 1 to 65535, for example:\n\n  PORT=4121 npm start\n`); process.exit(1); }
server.listen(PORT, '0.0.0.0', () => {
  const nets = Object.entries(networkInterfaces()).flatMap(([name, list]) => (list || []).filter((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')).map((n) => ({ name, address: n.address })));
  const real = nets.filter((n) => /^(en|eth|wl|wi-?fi)/i.test(n.name)), show = real.length ? real : nets; // leave out VPNs and virtual machines
  console.log(`\nNight Plow is running.\n\n  On this computer   http://localhost:${PORT}`);
  for (const n of show) console.log(`  On your phone      http://${n.address}:${PORT}   (same Wi-Fi)`);
  console.log('\nPress Ctrl+C to stop.\n');
});
