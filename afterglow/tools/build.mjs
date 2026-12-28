// npm run build: folds the whole game into one self-contained file, dist/app.html. No dependencies.
// Each module becomes a function run once, in dependency order. Understands the import/export forms this project uses and stops on anything else.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import vm from 'node:vm';
const root = resolve(dirname(new URL(import.meta.url).pathname), '..');
const read = f => readFileSync(join(root, f), 'utf8'), die = m => { console.error('build failed: ' + m); process.exit(1); };
const IMPORT = /^[ \t]*import\s+(?:(\{[^}]*\}|\*\s+as\s+[\w$]+|[\w$]+)\s+from\s+)?(['"])([^'"\n]+)\2[ \t]*;?/gm;
const names = s => s.slice(1, -1).split(',').map(x => x.trim()).filter(Boolean).map(x => { const [a, b] = x.split(/\s+as\s+/); return [a, b || a]; });
const done = new Map(), stack = [], out = [];
function add(file) {
  if (done.has(file)) return done.get(file);
  if (stack.includes(file)) die('circular import: ' + [...stack, file].map(f => relative(root, f)).join(' > '));
  stack.push(file); let s = readFileSync(file, 'utf8'); const rel = relative(root, file), ex = []; const lets = new Set();
  const link = p => { if (!p.startsWith('.')) die(`${rel} imports ${p}`); return add(resolve(dirname(file), p)); };
  s = s.replace(IMPORT, (m, what, q, p) => { const d = link(p); if (!what) return ''; if (what[0] === '*') return `const ${what.replace(/\*\s+as\s+/, '')} = ${d.id};`; if (what[0] !== '{') return `const ${what} = ${d.id}.default;`;
    for (const [a] of names(what)) { if (!d.ex.has(a)) die(`${rel}: ${a} is not exported by ${p}`); if (d.lets.has(a)) die(`${rel}: ${a} from ${p} is an exported let, which this build copies by value`); }
    return `const { ${names(what).map(([a, b]) => a === b ? a : `${a}: ${b}`).join(', ')} } = ${d.id};`; });
  s = s.replace(/^export\s*(\{[^}]*\})\s*from\s*(['"])([^'"\n]+)\2[ \t]*;?/gm, (m, what, q, p) => { const d = link(p); for (const [a, b] of names(what)) { if (!d.ex.has(a)) die(`${rel}: ${a} is not exported by ${p}`); ex.push([b, `${d.id}.${a}`]); } return ''; });
  s = s.replace(/^export\s*(\{[^}]*\})[ \t]*;?/gm, (m, what) => { for (const [a, b] of names(what)) ex.push([b, a]); return ''; });
  s = s.replace(/^export\s+(async\s+function\*?|function\*?|class|const|let|var)\s+([\w$]+)/gm, (m, kind, n) => { ex.push([n, n]); if (kind === 'let' || kind === 'var') lets.add(n); return `${kind} ${n}`; });
  // `export const a = 1, b = 2` : let the engine find the later names
  const d = { id: '$' + rel.replace(/^src\//, '').replace(/\.js$/, '').replace(/[^\w]/g, '_'), lets };
  for (const m of readFileSync(file, 'utf8').matchAll(/^export\s+(?:const|let|var)\s+/gm)) {
    const text = readFileSync(file, 'utf8').slice(m.index + m[0].length); let depth = 0, i = 0, quote = '';
    for (; i < text.length; i++) { const c = text[i];
      if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
      if (c === "'" || c === '"' || c === '`') quote = c; else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--;
      else if (c === '/' && text[i + 1] === '/') { while (i < text.length && text[i] !== '\n') i++; }
      else if (!depth && (c === ';')) break;
      else if (!depth && c === ',') { const n = text.slice(i + 1).match(/^\s*([\w$]+)\s*=/); if (n && !ex.some(e => e[0] === n[1])) ex.push([n[1], n[1]]); } } }
  if (/^\s*(import|export)\b/m.test(s.replace(/`[^`]*`/g, '``'))) die(`${rel}: unsupported import or export: ` + s.replace(/`[^`]*`/g, '``').match(/^\s*(import|export)\b.*/m)[0].trim().slice(0, 90));
  if (/\bimport\s*\(|import\.meta/.test(s)) die(`${rel}: dynamic import or import.meta`);
  d.ex = new Set(ex.map(e => e[0]));
  const body = `const ${d.id} = (() => { // ${rel}\n${s}\nreturn { ${ex.map(([n, v]) => n === v ? n : `${n}: ${v}`).join(', ')} };\n})();`;
  try { new vm.Script(body, { filename: rel }); } catch (e) { die(`${rel}: ${e.message}`); }
  out.push(body); stack.pop(); done.set(file, d); return d;
}
add(join(root, 'src/main.js'));
const js = `(() => {\n'use strict';\n${out.join('\n')}\n})();`.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
new vm.Script(js, { filename: 'app.html' });
const css = read('style.css'); if (/@import|url\((?!\s*['"]?(data:|#))/.test(css)) die('style.css points at another file');
let html = read('index.html');
const swap = (re, to, what) => { if (!re.test(html)) die('index.html: no ' + what); html = html.replace(re, () => to); };
html = html.replace(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>\n?/g, '');
// checked before anything is folded in, so text inside the code can't confuse it
if (/\b(src|href)=/.test(html.replace(/<link rel="stylesheet"[^>]*>|<script type="module" src="src\/main\.js"><\/script>/g, ''))) die('index.html points at another file');
swap(/<link rel="stylesheet"[^>]*>/, `<style>\n${css}\n</style>`, 'stylesheet link');
swap(/<script type="module" src="src\/main\.js"><\/script>\n?/, '', 'main script');
swap(/<\/body>/, `<script>\n${js}\n</script>\n</body>`, 'body end');
for (const m of js.matchAll(/\b(fetch\(|new Worker\(|serviceWorker|XMLHttpRequest|audioWorklet|importScripts)/g)) die('network or worker use: ' + m[0]);
for (const m of (js + css).matchAll(/['"(]((?:https?:)?\/\/[\w.-]+\.[a-z]{2,}[^'")\s]*)/g)) if (!m[1].includes('www.w3.org')) die('outside address: ' + m[1]);
if (/['"(](\.{0,2}\/)?assets\//.test(js)) die('code points at assets/');
mkdirSync(join(root, 'dist'), { recursive: true }); writeFileSync(join(root, 'dist/app.html.tmp'), html); renameSync(join(root, 'dist/app.html.tmp'), join(root, 'dist/app.html'));
console.log(`dist/app.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${done.size} modules`);
