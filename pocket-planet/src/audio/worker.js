// Computes the textures off the main thread, so the first tap never stutters.
import { TEXTURES, textureData, roomData } from './textures.js';
self.onmessage = (e) => {
  for (const name of TEXTURES) { const d = textureData(name, Math.random); self.postMessage({ name, d }, [d.buffer]); if (name === 'goo') { const r = roomData(e.data, Math.random); self.postMessage({ room: r }, r.map((x) => x.buffer)); } }
  self.postMessage({ done: true });
};
