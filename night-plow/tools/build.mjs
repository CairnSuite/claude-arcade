// npm run build: packs the whole game into one file, dist/app.html, that the phone app loads as text.
// Nothing in it may ask for another file, so the build stops with an error if anything still does.
import { build, transform } from 'esbuild';
import { promises as fs } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'dist', 'app.html');
const TARGET = ['safari15', 'ios15', 'chrome100'];
const stop = (text) => { console.error(`\nBuild stopped: ${text}\n`); process.exit(1); };
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

const TAG = (name) => new RegExp(`<${name}\\b(?:"[^"]*"|'[^']*'|[^'">])*>`, 'gi');
const SCRIPT = /<script\b((?:"[^"]*"|'[^']*'|[^'">])*)>([\s\S]*?)<\/script\s*>/gi;
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i')); return m ? m[1] ?? m[2] ?? m[3] : null; };
const local = (path) => join(ROOT, path.replace(/^[./]+/, '').replace(/[?#].*$/, ''));

/** One file in, one text out. */
async function pack(entry, extra = {}) {
  const r = await build({
    entryPoints: [entry], bundle: true, write: false, outdir: join(ROOT, 'dist'), minify: true, target: TARGET, charset: 'ascii', treeShaking: true,
    legalComments: 'eof', metafile: true, logLevel: 'warning', absWorkingDir: ROOT, ...extra,
  });
  if (r.outputFiles.length !== 1) stop(`${relative(ROOT, entry)} came out as ${r.outputFiles.length} files, it has to be one`);
  const left = Object.values(r.metafile.outputs).flatMap((o) => o.imports).filter((i) => !i.path.startsWith('data:'));
  if (left.length) stop(`${relative(ROOT, entry)} still loads ${left.map((i) => i.path).join(', ')}`);
  return r.outputFiles[0].text;
}

/** Makes JS safe inside <script>. Both can only sit in strings, templates and patterns, where the backslash changes nothing. */
const safe = (js) => js.replace(/<\/(?=script)/gi, '<\\/').replace(/<!--/g, '<\\!--');
const parses = (js, what) => { try { new vm.Script(js); } catch (e) { stop(`${what} no longer parses: ${e.message}`); } };

/* ---------- the page ---------- */
let html = await fs.readFile(join(ROOT, 'index.html'), 'utf8');
html = html.replace(/<!--[\s\S]*?-->/g, '');

let entry = null; const scripts = [];
html = html.replace(SCRIPT, (all, head, body) => {
  const type = (attr(head, 'type') || '').toLowerCase(), src = attr(head, 'src');
  if (type === 'importmap') return '';
  if (src) { if (type !== 'module' || entry) stop(`index.html has a script this build does not know: ${src}`); entry = src; return ''; } // the game goes in last, at the end of the body
  if (type && type !== 'text/javascript') stop(`index.html has an inline script of type "${type}", this build only knows plain ones`);
  scripts.push(body); return `<script>@@${scripts.length - 1}@@</script>`;
});
if (!entry) stop('index.html has no <script type="module" src="..."> to start from');

const sheets = [];
html = html.replace(TAG('link'), (tag) => { if ((attr(tag, 'rel') || '').toLowerCase() === 'stylesheet') sheets.push(attr(tag, 'href')); return ''; }); // icons, manifest and preloads mean nothing inside the app
if (!sheets.length) stop('index.html links no stylesheet');
html = html.replace(TAG('meta'), (tag) => (/^(og|twitter):/i.test(attr(tag, 'property') || attr(tag, 'name') || '') ? '' : tag));

/* ---------- the parts ---------- */
const css = (await Promise.all(sheets.map((s) => pack(local(s), { loader: { '.woff2': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.jpg': 'dataurl' } })))).join('').trim().replace(/<\/(?=style)/gi, '<\\/');

let js = await pack(local(entry), { format: 'iife', alias: { three: join(ROOT, 'vendor', 'three.module.js') } });
// Minified code has no indents of its own. What is left sits in shader and markup templates, where only the line breaks count.
js = js.replace(/\n[ \t]+/g, '\n').replace(/\n{2,}/g, '\n');
const mit = (await fs.readFile(join(ROOT, 'vendor', 'three-LICENSE'), 'utf8')).trim().replace(/\*\//g, '* /').replace(/\u00a9/g, '(c)'); // plain ASCII, so no bridge can garble it
js = safe(`/*! three.js\n${mit}\n*/\n${js.trim()}`); parses(js, 'the game');
const small = await Promise.all(scripts.map(async (s) => { const c = safe((await transform(s, { minify: true, target: TARGET, charset: 'ascii' })).code.trim()); parses(c, 'the inline script'); return c; }));

if (!/<\/head>/i.test(html) || !/<\/body>/i.test(html)) stop('index.html needs </head> and </body>');
html = html.replace(/\s*\n\s*/g, '\n').trim();
const shell = html; // the page without its code and styles, for the check below
html = html.replace(/@@(\d+)@@/g, (_, i) => small[i]);
html = html.replace(/<\/head>/i, () => `<style>${css}</style>\n</head>`);
const end = html.toLowerCase().lastIndexOf('</body>');
html = `${html.slice(0, end)}<script>${js}</script>\n${html.slice(end)}\n`; // a plain script: modules can be refused on a page without an address

/* ---------- nothing may point outside ---------- */
const bad = [], FILE = '(?:m?js|css|json|webmanifest|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp3|m4a|ogg|wav|mp4|glb|gltf|wasm|html?)';
const look = (where, text, re) => { for (const m of text.matchAll(re)) bad.push(`${where}: ${text.slice(Math.max(0, m.index - 30), m.index + 90).replace(/\s+/g, ' ')}`); };
look('page', shell, /\b(?:src|href|srcset|poster|action|data)\s*=\s*(?!["']?(?:data:|#))/gi);
look('page', shell, new RegExp(`content\\s*=\\s*["'][^"']*\\.${FILE}["']`, 'gi'));
look('page', shell, /<(?:link|base|iframe|object|embed)\b|importmap|type\s*=\s*["']?module/gi);
look('styles', css, /url\((?!\s*["']?(?:data:|#))/gi); look('styles', css, /@import\b/gi);
for (const code of [js, ...small]) {
  look('code', code, /(?<![\w$.])import\s*(?:\(|["'{*]|\.meta|[\w$]+\s+from\b)/g); look('code', code, /\bimportmap\b|\bserviceWorker\b|\bimportScripts\b|sourceMappingURL/g);
  look('code', code, /\b(?:src|href)\s*=\s*\\?["'`](?!data:|blob:|#|\$\{|\\?["'`])/g);
  look('code', code, new RegExp(`url\\(\\s*\\\\?["']?(?:https?:|/|[\\w./-]+\\.${FILE}\\b)`, 'g'));
  look('code', code, /\bfetch\(\s*["'`](?!data:|blob:)/g);
}
// Read the page back the way a browser would: every script must end where it should.
const back = [...html.matchAll(SCRIPT)]; if (back.length !== small.length + 1 || back.at(-1)[2] !== js) bad.push('page: a script ends early or a tag got lost');
if (bad.length) stop(`dist/app.html would still point outside itself, so it was not written.\n${bad.slice(0, 20).map((b) => `  ${b}`).join('\n')}`);

await fs.mkdir(dirname(OUT), { recursive: true });
const temp = `${OUT}.${process.pid}.tmp`;
try { await fs.writeFile(temp, html); await fs.rename(temp, OUT); } catch (e) { await fs.rm(temp, { force: true }); throw e; }
const size = Buffer.byteLength(html);
console.log(`dist/app.html  ${kb(size)}  (gzip ${kb(gzipSync(html, { level: 9 }).length)})\n  code ${kb(Buffer.byteLength(js))}, styles and font ${kb(Buffer.byteLength(css))}`);
