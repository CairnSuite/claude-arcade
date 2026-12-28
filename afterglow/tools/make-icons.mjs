// Renders tools/icon.html into assets/ with the Chrome driver.  npm run icons
import { writeFileSync } from 'node:fs';
import { open } from './browser.mjs';
const dir = new URL('../assets/', import.meta.url);
const p = await open(new URL('./icon.html', import.meta.url).href, { size: [600, 600, 1] });
for (const [name, size, kind] of [['icon-512', 512, 'rounded'], ['icon-192', 192, 'rounded'], ['icon-32', 32, 'rounded'], ['icon-maskable-512', 512, 'maskable'], ['icon-maskable-192', 192, 'maskable'], ['apple-touch-icon', 180, 'square']])
  writeFileSync(new URL(name + '.png', dir), Buffer.from((await p.eval(`draw(${size}, '${kind}', ${size < 64})`)).split(',')[1], 'base64'));
await p.close();
const pts = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * Math.PI * 2, q = 150 + 62 * Math.abs(Math.cos(a * 3)) ** .8; pts.push(`${(256 + Math.cos(a - .2) * q).toFixed(0)} ${(256 + Math.sin(a - .2) * q).toFixed(0)}`); }
writeFileSync(new URL('favicon.svg', dir), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="116" fill="#0f2026"/><path d="M${pts.join('L')}Z" fill="#ff5a2e" fill-opacity=".45" stroke="#ffb457" stroke-width="26" stroke-linejoin="round"/><g transform="rotate(-43 256 256)"><rect x="160" y="202" width="192" height="108" rx="43" fill="#f6efe0"/><path d="M268 216q40 4 40 40t-40 40q11-40 0-80Z" fill="#17282f"/><path d="M156 220h15v20h-15zM156 272h15v20h-15z" fill="#ff4a26"/></g></svg>`);
writeFileSync(new URL('manifest.webmanifest', dir), JSON.stringify({
  id: '/', name: 'Afterglow', short_name: 'Afterglow', description: 'Paint a sleeping lot awake with your tail lights.', start_url: '/', scope: '/', display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'any',
  background_color: '#080c0f', theme_color: '#080c0f', categories: ['games'],
  icons: [[192, 'any'], [512, 'any'], [192, 'maskable'], [512, 'maskable']].map(([s, purpose]) => ({ src: `icon-${purpose === 'any' ? '' : 'maskable-'}${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose })),
}, null, 2) + '\n');
console.log('assets written'); process.exit(0);
