// Redraws icons/*.png from src/art in headless Chrome: node dev/export-icons.mjs (needs the server on 4140)
import { writeFileSync } from 'node:fs';
import { launch } from './browser.mjs';
setTimeout(() => { console.error('timeout'); process.exit(1); }, 60000).unref();
const p = await launch({ w: 400, h: 400, dpr: 1 });
try {
  await p.goto('/dev/art.html?q=heart');
  // drawn at double size then reduced, so thread and grain stay crisp. Install icons get rounded corners, the masked ones stay full bleed.
  for (const [file, size, zoom, round] of [['icon-512', 512, 1, 1], ['icon-192', 192, 1, 1], ['maskable-512', 512, 0.78, 0], ['apple-touch-icon', 180, 1, 0]]) {
    const url = await p.eval(`(async()=>{const {drawAppIcon}=await import('/src/art/atlas.js');const mk=(n)=>{const c=document.createElement('canvas');c.width=c.height=n;return c};
      let a=mk(1024);drawAppIcon(a.getContext('2d'),1024,${zoom});while(a.width/2>=${size}){const b=mk(a.width/2);b.getContext('2d').drawImage(a,0,0,b.width,b.width);a=b}
      const o=mk(${size}),x=o.getContext('2d');x.imageSmoothingQuality='high';if(${round}){x.beginPath();x.roundRect(0,0,${size},${size},${size}*.225);x.clip()}x.drawImage(a,0,0,${size},${size});return o.toDataURL('image/png')})()`);
    writeFileSync(new URL(`../icons/${file}.png`, import.meta.url), Buffer.from(url.split(',')[1], 'base64')); console.log(file);
  }
} finally { await p.close(); }
process.exit(0);
