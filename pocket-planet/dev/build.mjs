// npm run build -> dist/app.html: the whole game in one file that asks the network for nothing.
// A small ES-module bundler: every module becomes a function, run once, in import order. Imports are plain consts where
// that is provably the same thing, and live `module.name` reads where it is not (cycles, reassigned exports).
// Uses the acorn parser that ships inside Node, so there is nothing to install. Anything it does not understand stops the build.
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, relative, extname } from 'node:path';

if (!process.execArgv.includes('--expose-internals')) {
  const r = spawnSync(process.execPath, ['--expose-internals', '--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
const acorn = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, process.argv[2] || 'dist/app.html');
const rel = (f) => relative(ROOT, f);
class BuildError extends Error {}
const die = (msg) => { throw new BuildError(msg); };

/* ---------- names: who does each identifier belong to ---------- */
function patternNames(p, out = []) {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => patternNames(q.type === 'RestElement' ? q.argument : q.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((q) => patternNames(q, out));
  else if (p.type === 'RestElement') patternNames(p.argument, out);
  else if (p.type === 'AssignmentPattern') patternNames(p.left, out);
  return out;
}
const isFn = (n) => n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' || n.type === 'ArrowFunctionExpression';
const kids = (n) => { const out = []; for (const k in n) { const v = n[k]; if (Array.isArray(v)) { for (const x of v) if (x && x.type) out.push(x); } else if (v && typeof v.type === 'string') out.push(v); } return out; };
function vars(n, out) { // `var` reaches up to the function
  if (n.type === 'VariableDeclaration' && n.kind === 'var') n.declarations.forEach((d) => patternNames(d.id, out));
  for (const k of kids(n)) if (!isFn(k) && k.type !== 'StaticBlock') vars(k, out);
  return out;
}
const lexical = (body) => { const out = []; for (let s of body) { if (/^Export(Named|Default)/.test(s.type) && s.declaration) s = s.declaration; if (s.type === 'VariableDeclaration') s.declarations.forEach((d) => patternNames(d.id, out)); else if ((s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') && s.id) out.push(s.id.name); } return out; };

/** Calls on.ref(node, {shorthand, called}) for every use of a module-level name, on.write(name) for every assignment to one. */
function resolveNames(ast, top, on) {
  const mk = (names, up) => ({ names: new Set(names), up });
  const isTop = (name, s) => { for (; s; s = s.up) if (s.names.has(name)) return false; return top.has(name); };
  const targets = (p, s) => { for (const n of patternNames(p)) if (isTop(n, s)) on.write(n); };
  function go(n, s, ctx = {}) {
    if (!n) return;
    switch (n.type) {
      case 'Identifier': if (isTop(n.name, s)) on.ref(n, ctx); return;
      case 'ImportDeclaration': return;
      case 'ExportNamedDeclaration': if (n.declaration) go(n.declaration, s); return;
      case 'ExportAllDeclaration': return;
      case 'MemberExpression': go(n.object, s); if (n.computed) go(n.property, s); return;
      case 'Property': if (n.computed) go(n.key, s); go(n.value, s, n.shorthand ? { shorthand: true } : {}); return;
      case 'AssignmentPattern': go(n.left, s, ctx); go(n.right, s); return;
      case 'MethodDefinition': case 'PropertyDefinition': if (n.computed) go(n.key, s); go(n.value, s); return;
      case 'LabeledStatement': go(n.body, s); return;
      case 'BreakStatement': case 'ContinueStatement': case 'MetaProperty': return;
      case 'CallExpression': go(n.callee, s, n.callee.type === 'Identifier' ? { called: true } : {}); n.arguments.forEach((a) => go(a, s)); return;
      case 'TaggedTemplateExpression': go(n.tag, s, n.tag.type === 'Identifier' ? { called: true } : {}); go(n.quasi, s); return;
      case 'AssignmentExpression': targets(n.left, s); go(n.left, s); go(n.right, s); return;
      case 'UpdateExpression': targets(n.argument, s); go(n.argument, s); return;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
        const own = n.params.flatMap((p) => patternNames(p)); if (n.type === 'FunctionExpression' && n.id) own.push(n.id.name); if (n.type !== 'ArrowFunctionExpression') own.push('arguments');
        if (n.body.type === 'BlockStatement') own.push(...vars(n.body, []), ...lexical(n.body.body));
        const f = mk(own, s); n.params.forEach((p) => go(p, f)); if (n.body.type === 'BlockStatement') n.body.body.forEach((b) => go(b, f)); else go(n.body, f); return;
      }
      case 'ClassDeclaration': case 'ClassExpression': { const c = mk(n.id ? [n.id.name] : [], s); go(n.superClass, c); n.body.body.forEach((b) => go(b, c)); return; }
      case 'StaticBlock': { const b = mk([...vars({ type: 'x', body: n.body }, []), ...lexical(n.body)], s); n.body.forEach((x) => go(x, b)); return; }
      case 'BlockStatement': { const b = mk(lexical(n.body), s); n.body.forEach((x) => go(x, b)); return; }
      case 'SwitchStatement': { go(n.discriminant, s); const b = mk(lexical(n.cases.flatMap((c) => c.consequent)), s); n.cases.forEach((c) => { go(c.test, b); c.consequent.forEach((x) => go(x, b)); }); return; }
      case 'ForStatement': { const b = mk(n.init?.type === 'VariableDeclaration' ? lexical([n.init]) : [], s); go(n.init, b); go(n.test, b); go(n.update, b); go(n.body, b); return; }
      case 'ForInStatement': case 'ForOfStatement': { const d = n.left.type === 'VariableDeclaration', b = mk(d ? lexical([n.left]) : [], s); if (!d) targets(n.left, s); go(n.left, b); go(n.right, b); go(n.body, b); return; }
      case 'CatchClause': { const b = mk(patternNames(n.param), s); go(n.param, b); go(n.body, b); return; }
      default: for (const k of kids(n)) go(k, s);
    }
  }
  ast.body.forEach((n) => go(n, null));
}

/* ---------- reading modules ---------- */
function readModule(file) {
  const src = readFileSync(file, 'utf8'), comments = []; let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', onComment: (b, t, s, e) => comments.push([s, e]) }); } catch (e) { die(`${rel(file)}: ${e.message}`); }
  const m = { file, src, ast, comments, imports: [], locals: new Map(), exports: new Map(), stars: [], deps: [], lazy: [], workers: [], kinds: new Map(), assigned: new Set() };
  const at = (spec) => {
    if (!/^\.{1,2}\//.test(spec)) die(`${rel(file)}: cannot bundle the import "${spec}"`);
    const f = resolve(dirname(file), spec); if (!existsSync(f)) die(`${rel(file)}: unresolved import "${spec}"`); return f;
  };
  m.at = at; const dep = (spec) => { const f = at(spec); if (!m.deps.includes(f)) m.deps.push(f); return f; };
  const declare = (d) => { if (d.type === 'VariableDeclaration') d.declarations.forEach((x) => patternNames(x.id).forEach((n) => m.kinds.set(n, d.kind))); else if (d.id) m.kinds.set(d.id.name, d.type === 'ClassDeclaration' ? 'class' : 'function'); };
  const nm = (x) => x.name ?? x.value;
  for (const s of ast.body) {
    if (s.type === 'ImportDeclaration') {
      const f = dep(s.source.value);
      for (const p of s.specifiers) m.locals.set(p.local.name, { from: f, name: p.type === 'ImportSpecifier' ? nm(p.imported) : p.type === 'ImportDefaultSpecifier' ? 'default' : '*' });
    } else if (s.type === 'ExportAllDeclaration') { const f = dep(s.source.value); if (s.exported) m.exports.set(nm(s.exported), { from: f, name: '*' }); else m.stars.push(f); }
    else if (s.type === 'ExportNamedDeclaration') {
      if (s.declaration) { declare(s.declaration); lexical([s]).forEach((n) => m.exports.set(n, { local: n })); }
      else if (s.source) { const f = dep(s.source.value); s.specifiers.forEach((p) => m.exports.set(nm(p.exported), { from: f, name: nm(p.local) })); }
      else s.specifiers.forEach((p) => m.exports.set(nm(p.exported), { local: p.local.name }));
    } else if (s.type === 'ExportDefaultDeclaration') { const id = s.declaration.id?.name || '__default'; if (s.declaration.id) declare(s.declaration); else m.kinds.set(id, 'const'); m.exports.set('default', { local: id }); }
    else declare(s);
  }
  for (const n of vars(ast, [])) if (!m.kinds.has(n)) m.kinds.set(n, 'var');
  m.top = new Set([...m.kinds.keys(), ...m.locals.keys()]); m.refs = [];
  resolveNames(ast, m.top, { ref: (n, c) => m.refs.push([n, c]), write: (n) => m.assigned.add(n) });
  for (const n of m.assigned) if (m.locals.has(n)) die(`${rel(file)}: assigns to the import "${n}"`);
  // dynamic imports, workers, and things that cannot work inside one file
  const isMetaUrl = (n) => n?.type === 'MemberExpression' && n.object.type === 'MetaProperty' && n.property.name === 'url'; let open = false; const strings = [];
  (function scan(n, inFn) {
    if (n.type === 'NewExpression' && n.callee.name === 'Worker') {
      const u = n.arguments[0]; if (!(u?.type === 'NewExpression' && u.callee.name === 'URL' && u.arguments[0]?.type === 'Literal' && isMetaUrl(u.arguments[1]))) die(`${rel(file)}: a Worker must be new Worker(new URL('./x.js', import.meta.url))`);
      m.workers.push({ start: n.start, end: n.end, file: at(u.arguments[0].value) }); return;
    }
    if (n.type === 'ImportExpression') { if (n.source.type === 'Literal') m.lazy.push({ start: n.start, end: n.end, file: at(n.source.value) }); else { open = true; m.lazy.push({ start: n.start, end: n.end, expr: n.source }); } }
    if (n.type === 'MetaProperty' && n.meta.name === 'import') die(`${rel(file)}: import.meta is only understood inside new Worker(new URL())`);
    if (n.type === 'AwaitExpression' && !inFn || n.type === 'ForOfStatement' && n.await && !inFn) die(`${rel(file)}: top level await`);
    if (n.type === 'Literal' && typeof n.value === 'string') strings.push(n.value);
    for (const k of kids(n)) scan(k, inFn || isFn(n));
  })(ast, false);
  m.table = new Map(); if (open) for (const s of strings) if (/^\.{1,2}\/.+\.m?js$/.test(s)) m.table.set(s, at(s)); // import(variable): every path written in the file
  m.lazyFiles = [...new Set([...m.lazy.filter((l) => l.file).map((l) => l.file), ...m.table.values()])];
  return m;
}

/* ---------- bundling ---------- */
function bundle(entry) {
  const mods = new Map(), add = (f) => { if (mods.has(f)) return; const m = readModule(f); mods.set(f, m); m.id = mods.size - 1; m.deps.forEach(add); m.lazyFiles.forEach(add); }; add(entry);
  const reach = new Map(), reaches = (a, b) => { let r = reach.get(a); if (!r) { r = new Set(); const st = [...mods.get(a).deps]; while (st.length) { const f = st.pop(); if (!r.has(f)) { r.add(f); st.push(...mods.get(f).deps); } } reach.set(a, r); } return r.has(b); };
  /** follows re-exports to where a name is really made */
  function origin(f, name, trail = new Set()) {
    if (name === '*') return { file: f, fixed: true }; const key = f + '\0' + name; if (trail.has(key)) return null; trail.add(key); const m = mods.get(f), e = m.exports.get(name);
    if (!e) { if (name !== 'default') for (const s of m.stars) { const o = origin(s, name, trail); if (o) return o; } return null; }
    if (e.from) return origin(e.from, e.name, trail);
    const l = m.locals.get(e.local); if (l) return origin(l.from, l.name, trail);
    if (!m.kinds.has(e.local)) die(`${rel(f)}: exports "${e.local}", which does not exist`);
    return { file: f, fixed: !m.assigned.has(e.local) };
  }
  const names = (f, out = new Set(), seen = new Set()) => { if (seen.has(f)) return out; seen.add(f); const m = mods.get(f); for (const n of m.exports.keys()) out.add(n); for (const s of m.stars) for (const n of names(s, new Set(), seen)) if (n !== 'default') out.add(n); return out; };
  const id = (f) => mods.get(f).id, prop = (n) => (/^[A-Za-z_$][\w$]*$/.test(n) ? '.' + n : `[${JSON.stringify(n)}]`), key = (n) => (/^[A-Za-z_$][\w$]*$/.test(n) ? n : JSON.stringify(n));
  const parts = [];
  for (const m of mods.values()) {
    const live = new Map(), fixed = new Map(), cyc = (f) => f === m.file || reaches(f, m.file);
    for (const [local, l] of m.locals) {
      const o = origin(l.from, l.name); if (!o) die(`${rel(m.file)}: "${l.name}" is not exported by ${rel(l.from)}`);
      if (l.name === '*') fixed.set(local, null); else if (!o.fixed || cyc(l.from) || cyc(o.file)) live.set(local, `$${id(l.from)}${prop(l.name)}`); else fixed.set(local, l);
    }
    const edits = [], cut = (s, e, t) => edits.push([s, e, t]);
    for (const [s, e] of m.comments) cut(s, e, m.src.slice(s, e).includes('\n') ? '\n' : ' ');
    for (const s of m.ast.body) {
      if (s.type === 'ImportDeclaration' || s.type === 'ExportAllDeclaration' || (s.type === 'ExportNamedDeclaration' && !s.declaration)) cut(s.start, s.end, ';');
      else if (s.type === 'ExportNamedDeclaration') cut(s.start, s.declaration.start, '');
      else if (s.type === 'ExportDefaultDeclaration') cut(s.start, s.declaration.start, s.declaration.id && /Declaration$/.test(s.declaration.type) ? '' : 'const __default = ');
    }
    for (const [n, c] of m.refs) if (live.has(n.name)) { const v = live.get(n.name); cut(n.start, n.end, c.shorthand ? `${n.name}: ${v}` : c.called ? `(0, ${v})` : v); }
    for (const w of m.workers) cut(w.start, w.end, `$worker(${JSON.stringify(rel(w.file))})`);
    for (const l of m.lazy) { if (l.file) cut(l.start, l.end, `$lazy(${id(l.file)})`); else { cut(l.start, l.expr.start, `$lazy(({${[...m.table].map(([s, f]) => `${JSON.stringify(s)}: ${id(f)}`).join(', ')}})[`); cut(l.expr.end, l.end, '])'); } }
    edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]); let body = '', at = 0;
    for (const [s, e, t] of edits) { if (s < at) { if (e <= at) continue; die(`${rel(m.file)}: overlapping edits near ${s}`); } body += m.src.slice(at, s) + t; at = e; } body += m.src.slice(at);
    const outs = [];
    for (const n of names(m.file)) {
      const e = m.exports.get(n); let v;
      if (!e) { const s = m.stars.find((f) => origin(f, n)); v = `$${id(s)}${prop(n)}`; } else if (e.from) { if (!origin(e.from, e.name)) die(`${rel(m.file)}: "${e.name}" is not exported by ${rel(e.from)}`); v = e.name === '*' ? `$${id(e.from)}` : `$${id(e.from)}${prop(e.name)}`; } else { origin(m.file, n); v = live.get(e.local) || e.local; }
      outs.push(`${key(n)}: () => ${v}`);
    }
    const heads = m.deps.map((f) => `$${id(f)} = $need(${id(f)})`), pulls = m.deps.map((f) => { const l = [...fixed].filter(([, x]) => x && x.from === f).map(([local, x]) => (x.name === local ? local : `${key(x.name)}: ${local}`)); return l.length ? `const { ${l.join(', ')} } = $${id(f)};` : ''; }).filter(Boolean), stars = [...m.locals].filter(([, l]) => l.name === '*').map(([local, l]) => `const ${local} = $${id(l.from)};`);
    parts.push(`/* ${rel(m.file)} */\n(__out) => {\n${outs.length ? `$share(__out, { ${outs.join(', ')} });\n` : ''}${heads.length ? `const ${heads.join(', ')};\n` : ''}${[...pulls, ...stars].join('\n')}\n${body.replace(/[ \t]+$/gm, (x, i) => x).trim()}\n}`);
  }
  const workers = [...new Set([...mods.values()].flatMap((m) => m.workers.map((w) => w.file)))];
  const code = `(() => {
"use strict";
const $made = [], $share = (o, g) => { for (const k in g) Object.defineProperty(o, k, { enumerable: true, get: g[k] }); };
const $need = (i) => { let m = $made[i]; if (!m) { m = $made[i] = { out: Object.create(null), bad: null }; try { $mods[i](m.out); } catch (e) { m.bad = { e }; } } if (m.bad) throw m.bad.e; return m.out; };
const $lazy = (i) => Promise.resolve().then(() => $need(i));
${workers.length ? `const $workers = { ${workers.map((w) => `${JSON.stringify(rel(w))}: ${JSON.stringify(bundle(w).code)}`).join(',\n')} };
const $worker = (n) => { const u = URL.createObjectURL(new Blob([$workers[n]], { type: 'text/javascript' })); setTimeout(() => URL.revokeObjectURL(u), 30000); return new Worker(u); };
` : ''}const $mods = [
${parts.join(',\n')}
];
$need(0);
})();
`;
  return { code, count: mods.size, lazy: [...mods.values()].flatMap((m) => m.lazyFiles.map(rel)) };
}

/* ---------- checks on what came out ---------- */
function audit(code, where) {
  let ast; try { ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script' }); } catch (e) { die(`${where} does not parse: ${e.message}\n${code.slice(Math.max(0, e.pos - 90), e.pos + 90)}`); }
  const text = (s) => { const t = s.replaceAll('http://www.w3.org/2000/svg', '').replaceAll('http://www.w3.org/1999/xlink', '').replaceAll('http://www.w3.org/1999/xhtml', ''); const m = /(?:https?|wss?):\/\/\S{0,60}|url\(\s*(?!["']?(?:#|data:|blob:|\$))[^)]{1,60}|sourceMappingURL\S{0,30}/i.exec(t); if (m) die(`${where}: leftover address "${m[0]}"`); };
  (function go(n) {
    if (n.type === 'ImportExpression' || n.type === 'MetaProperty' && n.meta.name === 'import') die(`${where}: a module import survived`);
    if (n.type === 'Identifier' && /^(fetch|XMLHttpRequest|EventSource|WebSocket|importScripts|sendBeacon|serviceWorker)$/.test(n.name)) die(`${where}: uses ${n.name}`);
    if (n.type === 'Literal' && typeof n.value === 'string' && n.value.length < 2e4) text(n.value); if (n.type === 'TemplateElement') text(n.value.cooked ?? n.value.raw);
    for (const k of kids(n)) go(k);
  })(ast);
}
const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const dataUri = (f) => { const t = MIME[extname(f)]; if (!t) die(`cannot inline ${rel(f)}`); if (!existsSync(f)) die(`missing file ${rel(f)}`); return `data:${t};base64,${readFileSync(f).toString('base64')}`; };
const styled = new Set(), css = (f) => { if (!existsSync(f)) die(`missing file ${rel(f)}`); styled.add(f); const s = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import\s+(?:url\()?\s*["']?([^"')\s;]+)["']?\s*\)?\s*;/gi, (_, u) => css(resolve(dirname(f), u))); if (/@import/i.test(s)) die(`${rel(f)}: an @import it cannot follow`); return s.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (x, q, u) => (/^(data:|#)/.test(u) ? x : `url("${dataUri(resolve(dirname(f), u))}")`)).replace(/<\/(style)/gi, '<\\/$1'); };

function build() {
  const t0 = performance.now(); let html = readFileSync(join(ROOT, 'index.html'), 'utf8'), entry = null, info = null;
  html = html.replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]*<link rel="manifest"[^>]*>\n?/g, '');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, f) => `<style>\n${css(join(ROOT, f))}</style>`);
  html = html.replace(/(<link rel="(?:icon|apple-touch-icon)"[^>]*href=")([^"]+)(">)/g, (_, a, f, b) => a + dataUri(join(ROOT, f)) + b);
  html = html.replace(/<script type="module" src="([^"]+)"><\/script>/g, (_, f) => {
    if (entry) die('index.html has more than one module script'); entry = f; info = bundle(join(ROOT, f)); audit(info.code, 'the bundle');
    // the page parser must not see an end tag or a comment start inside the code
    const safe = info.code.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'); audit(safe, 'the escaped bundle');
    return `<script>\n${safe}</script>`;
  });
  if (!entry) die('index.html has no module script');
  for (const f of readdirSync(join(ROOT, 'src'), { recursive: true })) if (f.endsWith('.css') && !styled.has(join(ROOT, 'src', f))) console.warn(`note: src/${f} is not linked from index.html, so it is not in the build`);
  const shell = html.replace(/<script>[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/g, (s) => { if (/https?:|url\(\s*["']?(?!data:|#)/i.test(s)) die('leftover address in the styles'); return ''; });
  for (const [, a, v] of shell.matchAll(/\s(src|href|srcset|action|poster)\s*=\s*["']?([^"'\s>]*)/gi)) if (!/^(data:|#)/.test(v)) die(`index.html still points at ${a}="${v}"`);
  if (/https?:|http-equiv="refresh"/i.test(shell)) die('leftover address in index.html');
  mkdirSync(dirname(OUT), { recursive: true }); writeFileSync(OUT + '.tmp', html); renameSync(OUT + '.tmp', OUT);
  console.log(`${rel(OUT)}: ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${info.count} modules, ${Math.round(performance.now() - t0)} ms`);
}
try { build(); } catch (e) { console.error('BUILD FAILED: ' + (e instanceof BuildError ? e.message : e.stack)); process.exit(1); }
