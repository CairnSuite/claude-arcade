// Copies each game's single-file build into the app. Run after a game changes: npm run sync
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
const root = new URL('../../', import.meta.url), app = new URL('../', import.meta.url);
let bad = 0;
for (const id of ['afterglow', 'soft-green', 'night-plow', 'pocket-planet']) {
  const from = new URL(`${id}/dist/app.html`, root);
  if (!existsSync(from)) { console.log(`${id}: no dist/app.html yet`); bad++; continue; }
  const html = readFileSync(from, 'utf8'), tags = html.replace(/(<script[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>');
  const out = [...tags.matchAll(/<(?:script|link|img)[^>]+(?:src|href)=["'](?!data:|#|blob:)([^"']+)/gi)].map(m => m[1]);
  if (out.length) { console.log(`${id}: still points at other files: ${out.slice(0, 5).join(', ')}`); bad++; continue; }
  copyFileSync(from, new URL(`assets/games/${id}.html`, app));
  console.log(`${id}: ${(statSync(from).size / 1e6).toFixed(2)} MB`);
}
process.exit(bad ? 1 : 0);
