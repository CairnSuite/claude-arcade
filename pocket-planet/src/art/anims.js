// Which frames to play when. Pure data, safe to import anywhere (sim, renderer, UI).
// idle / move are frame sequences played at fps. sleep is a single frame or a slow sequence (sleepFps).
export const ANIMS = {
  sheep:    { idle: [0, 0, 0, 0, 0, 0, 0, 2], move: [0, 1], sleep: [3], fps: 5 },
  fish:     { idle: [0, 1, 2, 1], move: [0, 1, 2, 1], sleep: [1], fps: 7 },
  crab:     { idle: [0, 0, 0, 0, 1, 1], move: [0, 2], sleep: [0], fps: 6 },
  bird:     { idle: [0, 1, 2, 1], move: [0, 1, 2, 1], sleep: [3], fps: 9 },
  gnome:    { idle: [0, 0, 0, 0, 0, 1, 2, 1, 2, 1], move: [0, 1], sleep: [3], fps: 5 },
  boat:     { idle: [0, 1], move: [0, 1], sleep: [0], fps: 1.5 },
  whale:    { idle: [0, 0, 1, 1, 0, 0, 1, 1, 2, 3, 3, 2], move: [0, 0, 1, 1], sleep: [1], fps: 3 },
  penguin:  { idle: [0], move: [1, 0, 2, 0], sleep: [3], fps: 6 },
  fox:      { idle: [0], move: [1, 2], sleep: [3], fps: 7 },
  capybara: { idle: [0, 0, 0, 0, 0, 0, 1, 0, 0, 2], move: [0, 2], sleep: [1], fps: 4 },
  turtle:   { idle: [0], move: [0, 1], sleep: [2], fps: 2.5 },
  giraffe:  { idle: [0, 0, 0, 0, 0, 2, 0, 2], move: [0, 1], sleep: [3], fps: 3.5 },
  dragon:   { idle: [0], move: [0], sleep: [1, 1, 2, 3], fps: 1.6 },
  firefly:  { idle: [0, 1], move: [0, 1], sleep: [1], fps: 6 },
  balloon:  { idle: [0, 0, 0, 0, 0, 1, 1], move: [0, 0, 0, 0, 0, 1, 1], sleep: [0], fps: 3 },
  rabbit:   { idle: [0, 0, 0, 0, 0, 2], move: [0, 1], sleep: [3], fps: 5 },
  ufo:      { idle: [0, 1, 2], move: [0, 1, 2], sleep: [0], fps: 5 },
  moth:     { idle: [0, 1], move: [0, 1], sleep: [3], fps: 5 },
  snail:    { idle: [0, 0, 0, 0, 0, 2], move: [0, 1], sleep: [3], fps: 2.5 },
  hedgehog: { idle: [0, 0, 0, 0, 0, 0, 2], move: [0, 1], sleep: [3], fps: 5 },
  owl:      { idle: [0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 2], move: [0, 2], sleep: [3], fps: 3 },
  moose:    { idle: [0, 0, 2, 2], move: [0, 1], sleep: [3], fps: 3 },
  otter:    { idle: [0, 0, 0, 2, 1, 2, 1, 2], move: [0, 2], sleep: [3], fps: 3 },
  camel:    { idle: [0, 0, 0, 2, 0, 2], move: [0, 1], sleep: [3], fps: 2.5 },
  phoenix:  { idle: [0, 2, 0, 2, 0, 1], move: [0, 1, 2, 1], sleep: [3], fps: 5 },
  polarbear:{ idle: [0, 2, 0, 2, 0, 2, 1, 1, 1], move: [0, 2], sleep: [3], fps: 2 },
  narwhal:  { idle: [0, 0, 1, 1, 0, 0, 1, 1, 2, 2], move: [0, 0, 1, 1], sleep: [3], fps: 3 },
  cat:      { idle: [0, 0, 1, 1, 0, 0, 1, 1, 2], move: [0, 1], sleep: [3], fps: 2.5 },
  octopus:  { idle: [0, 1, 0, 2], move: [0, 1, 0, 2], sleep: [3], fps: 4 },
  pest:     { idle: [0, 1], move: [0, 1], nibble: [2, 2, 0, 2], bopped: [3], sleep: [3], fps: 9 },
};
// frameFor('sheep', t, 'move') -> frame index. `mode` is 'idle' | 'move' | 'sleep'.
export function frameFor(name, t, mode = 'idle') {
  const a = ANIMS[name]; if (!a) return 0;
  const q = a[mode] || a.idle; return q[Math.floor(Math.max(0, t) * a.fps) % q.length];
}
