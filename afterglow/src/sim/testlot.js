import { rng } from './math.js';
// Plain stand-in lot for tests that should not depend on the art.
export function testLot({ half = [36, 32], brooms = 1, seed = 3, kind = 'rain' } = {}) {
  const R = rng(seed), props = [], put = (type, x, z, r, sleeper) => props.push({ type, x, z, h: R() * 6, r, sleeper, wakeR: 2 });
  for (const [x, z] of [[-22, -16], [18, -18], [-20, 14], [22, 12], [0, 20], [-28, 0], [27, -3]]) put('lamp', x, z, 0.4, true);
  put('vending', -10, -24, 0.9, true); put('kiosk', 12, 22, 1.6, true); for (let i = 0; i < 6; i++) put('cone', -6 + i * 2, 8, 0, false); put('ball', 5, -8, 0, false); put('crate', -14, 4, 0, false); put('cart', 10, 3, 0, false); put('trashcan', 24, 24, 0, false);
  return { id: 'test', name: 'Test', half, weather: { kind, amount: 0.7, fog: 0.3, wind: [0.4, 0] }, pal: {}, heart: { type: 'sign', x: 0, z: -14, r: 1.2 }, props, decals: [], puddles: [{ x: -8, z: 12, r: 3 }, { x: 14, z: -4, r: 4 }], cat: { x: 28, z: -24, name: 'Test', coat: 0 }, spawn: { x: 0, z: 2, h: 0 }, brooms, motes: 24, skyline: 'town' };
}
