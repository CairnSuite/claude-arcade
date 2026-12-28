// npm run build: folds the whole game into one file, dist/app.html. No bundler, no dependencies, nothing left to load.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, construct: () => any });
for (const k of ['document', 'CSS', 'matchMedia', 'window', 'ResizeObserver', 'MutationObserver', 'innerWidth', 'innerHeight', 'addEventListener', 'localStorage']) globalThis[k] ??= any;              // modules are loaded here only to ask what they export
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), src = path.join(root, 'src'), read = (f) => readFileSync(path.join(root, f), 'utf8');
const files = readdirSync(src).filter((f) => f.endsWith('.js')), out = [], needs = [], gives = {};
for (const f of files) {
  let s = readFileSync(path.join(src, f), 'utf8');
  if (f === 'main.js') gives[f] = []; else gives[f] = Object.keys(await import(pathToFileURL(path.join(src, f))));
  if (gives[f].includes('default')) throw new Error(`${f}: default exports are not supported here`);
  s = s.replace(/^import\s+\*\s+as\s+(\w+)\s+from\s+'\.\/([\w.-]+)';/gm, (_, n, m) => `const ${n} = $use('${m}');`)
    .replace(/^import\s+\{([^}]+)\}\s+from\s+'\.\/([\w.-]+)';/gm, (_, list, m) => { for (const x of list.split(',')) if (x.trim()) needs.push([f, m, x.trim().split(/\s+as\s+/)[0]]); return `const {${list.replace(/(\w+)\s+as\s+(\w+)/g, '$1: $2')}} = $use('${m}');`; })
    .replace(/^export \{[\w\s,]*\};?/gm, '').replace(/^export (?=const|let|function|class|async)/gm, '');
  if (/^\s*(import|export)\s/m.test(s.replace(/`[^`]*`/g, '')) || /\bimport\(|import\.meta/.test(s)) throw new Error(`${f}: an import or export the build does not understand`);
  out.push(`$def['${f}'] = ($out) => {\n${s}\nObject.assign($out, { ${gives[f].join(', ')} });\n};`);
}
for (const [f, m, n] of needs) if (!gives[m]?.includes(n)) throw new Error(`${f} wants ${n} from ${m}, which does not have it`);
const js = `(() => { 'use strict';\nconst $def = {}, $got = {}, $use = (k) => { if (!$got[k]) { $got[k] = {}; $def[k]($got[k]); } return $got[k]; };\n${out.join('\n')}\n$BOOT\n})();`;
let html = read('index.html');
const boot = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]
  .replace("await import('./src/type.js')", "$use('type.js')")
  .replace(/import\('\.\/src\/main\.js'\)\.catch\(\(e\) => (\{[\s\S]*?\})\);/, (_, b) => `try { $use('main.js'); } catch (e) ${b}`);
if (/import/.test(boot)) throw new Error('index.html: the start script changed, teach the build about it');
const styles = [], safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
html = html.replace(/<script type="module">[\s\S]*?<\/script>/, () => `<script>\n${safe(js.replace('$BOOT', () => boot))}\n</script>`)
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${styles.push(read(f)) && styles.at(-1)}\n</style>`)
  .replace(/<link rel="(manifest|icon|apple-touch-icon|modulepreload)"[^>]*>\n?/g, '');
html = html.replace('</title>', '</title>\n<link rel="icon" href="data:,">');
if (/<(script|link|img)[^>]+(src|href)="(?!data:)/.test(html) || /@import|url\((?!\$\{|["']?data:|["']?#)/.test(styles.join('\n'))) throw new Error('something still points at another file');
mkdirSync(path.join(root, 'dist'), { recursive: true }); writeFileSync(path.join(root, 'dist/app.html'), html);
console.log(`dist/app.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${files.length} modules, one file`);
