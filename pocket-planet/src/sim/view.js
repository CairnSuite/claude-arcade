// How the world is framed: shared by the camera, the play bounds and the node bots.
import { clamp, lerp, smooth } from '../config.js';
import { sizeT } from './flight.js';
export function viewFor(R, W = 390, H = 844, safeT = 0, safeB = 0) {
  const fit = Math.min(W / 390, H / 800), wide = smooth(1.05, 1.35, W / H), scale = fit * (1 + 0.3 * wide) / lerp(1 / 2.5, 1 / 1.35, sizeT(R)), cy = 0.41, top = (cy * H - safeT - lerp(52, 30, wide) * fit) / scale; // wide screens come closer
  const handPx = Math.min((0.8 + 0.04 * wide) * H, H - safeB - 118 * fit) - cy * H;
  return { fit, scale, cy, hw: Math.min(W / 2 + 5 * fit, lerp(232 * fit, Math.min(232 * fit * 1.3, (top + 6) * scale), wide)) / scale, top, bottom: ((1 - cy) * H - 14 * fit) / scale, handY: handPx / scale };
}
export function applyView(world, v) { const b = world.bounds, h = world.hand; b.hw = v.hw; b.top = v.top; b.bottom = v.bottom; h.x = 0; h.y = v.handY; }
export { clamp };
