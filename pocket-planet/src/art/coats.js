// Five looks for every friend. Pure data, no DOM. The atlas holds each friend once; a coat is a recolour plus one small hat.
//
// THE RECIPE (sprites.js shader and drawIcon must match). c = texel colour, straight (divide by alpha first), 0..1. W = (.3, .59, .11)
//   l  = dot(c, W)            how light this bit is
//   lt = dot(tint, W)
//   r  = l < lt ? tint * (l / lt) : mix(tint, vec3(1), (l - lt) / (1 - lt))      the tint at the same lightness, whites stay white
//   c  = mix(c, r, mix_ * smoothstep(.13, .32, l))                               dark eyes, noses and smiles are left alone
// then the usual light, night and premultiply. Skip it all when mix is 0. Do not recolour the hat.
//
// THE HAT: after the friend, draw sprite COATS[coat].acc, frame 0, with its anchor (middle of the brim) at h = HEAD[sprite][frame]:
//   facing right: local offset (h.x, h.y) * size, scale h.s * size, rotation friendRot + h.rot
//   facing left:  offset (-h.x, h.y) * size, same scale, rotation friendRot - h.rot, sprite flipped
//   local axes are the friend's own (turned by its rotation; +y is down toward its feet). Same night and alpha as the friend.
export const COATS = [
  { id: 'everyday', name: 'Everyday', tint: [1, 1, 1], mix: 0, acc: null },
  { id: 'winter', name: 'Winter wool', tint: [0.47, 0.77, 0.84], mix: 0.84, acc: 'hat_bobble' },
  { id: 'midnight', name: 'Midnight', tint: [0.33, 0.37, 0.68], mix: 0.8, acc: 'hat_night' },
  { id: 'sunday', name: 'Sunday best', tint: [0.95, 0.57, 0.65], mix: 0.8, acc: 'hat_sunday' },
  { id: 'gold', name: 'Gold thread', tint: [0.90, 0.66, 0.22], mix: 0.82, acc: 'hat_crown' },
];
// Straight 0..1 colour in, coloured out (writes into o). The same maths as above, for anything drawn without the shader.
export function recolour(r, g, b, coat, o) {
  const t = coat.tint, l = r * 0.3 + g * 0.59 + b * 0.11; let k = (l - 0.13) / 0.19; k = k < 0 ? 0 : k > 1 ? 1 : k; k = k * k * (3 - 2 * k) * coat.mix;
  const lt = t[0] * 0.3 + t[1] * 0.59 + t[2] * 0.11, lo = l < lt, q = lo ? l / lt : (l - lt) / (1 - lt);
  o[0] = r + ((lo ? t[0] * q : t[0] + (1 - t[0]) * q) - r) * k; o[1] = g + ((lo ? t[1] * q : t[1] + (1 - t[1]) * q) - g) * k; o[2] = b + ((lo ? t[2] * q : t[2] + (1 - t[2]) * q) - b) * k; return o;
}
// Hat spot per sprite and frame, world units from the anchor at size 1.
// HEAD start (written by dev/export-heads.mjs from the drawings, do not edit by hand)
export const HEAD = {
  sheep: [{ x: 2.8, y: -7.35, s: 0.85, rot: 0.05 }, { x: 2.38, y: -9.16, s: 0.85, rot: -0.07 }, { x: 2.8, y: -7.35, s: 0.85, rot: 0.05 }, { x: 2.8, y: -4.6, s: 0.85, rot: 0.05 }],
  fish: [{ x: 1.6, y: -2.08, s: 0.62, rot: 0.37 }, { x: 1.7, y: -2, s: 0.62, rot: 0.42 }, { x: 1.8, y: -1.91, s: 0.62, rot: 0.47 }],
  crab: [{ x: 0, y: -5.45, s: 0.68, rot: 0 }, { x: 0, y: -5.8, s: 0.68, rot: 0 }, { x: 0, y: -5.45, s: 0.68, rot: 0 }],
  bird: [{ x: 1.1, y: -5.3, s: 0.72, rot: 0.05 }, { x: 1.1, y: -5.3, s: 0.72, rot: 0.05 }, { x: 1.1, y: -5.3, s: 0.72, rot: 0.05 }, { x: 1.1, y: -5.3, s: 0.72, rot: 0.05 }],
  gnome: [{ x: -1.1, y: -9.9, s: 0.52, rot: -0.12 }, { x: -1.1, y: -9.9, s: 0.52, rot: -0.12 }, { x: -0.7, y: -9.9, s: 0.52, rot: -0.12 }, { x: -0.44, y: -9.68, s: 0.52, rot: -0.02 }],
  boat: [{ x: -0.3, y: -13, s: 0.8, rot: 0 }, { x: -0.3, y: -13, s: 0.8, rot: 0 }],
  whale: [{ x: 5.4, y: -8.2, s: 1.35, rot: 0.3 }, { x: 5.4, y: -8.2, s: 1.35, rot: 0.3 }, { x: 5.4, y: -8.2, s: 1.35, rot: 0.3 }, { x: 5.4, y: -8.2, s: 1.35, rot: 0.3 }],
  penguin: [{ x: 0.3, y: -7.5, s: 0.85, rot: 0 }, { x: -0.67, y: -7.48, s: 0.85, rot: -0.13 }, { x: 1.27, y: -7.4, s: 0.85, rot: 0.13 }, { x: 0.3, y: -7.25, s: 0.85, rot: 0 }],
  fox: [{ x: 2, y: -6.75, s: 0.72, rot: 0 }, { x: 2, y: -7.05, s: 0.72, rot: 0 }, { x: 2, y: -6.75, s: 0.72, rot: 0 }, { x: 2.1, y: -4.55, s: 0.72, rot: 0 }],
  capybara: [{ x: 2.75, y: -9.85, s: 0.55, rot: 0 }, { x: 2.75, y: -9.85, s: 0.55, rot: 0 }, { x: 3.31, y: -9.82, s: 0.55, rot: 0.26 }],
  turtle: [{ x: 4.7, y: -6, s: 0.7, rot: 0.05 }, { x: 4.7, y: -6.2, s: 0.7, rot: 0.05 }, { x: -0.5, y: -4.7, s: 0.85, rot: 0 }],
  giraffe: [{ x: 4, y: -18.6, s: 0.75, rot: 0 }, { x: 4, y: -18.6, s: 0.75, rot: 0 }, { x: 5.1, y: -16.4, s: 0.75, rot: 0 }, { x: 4.24, y: -18.57, s: 0.75, rot: 0.12 }],
  dragon: [{ x: 3.8, y: -11.8, s: 0.9, rot: 0 }, { x: 3.8, y: -6.9, s: 0.9, rot: 0 }, { x: 3.8, y: -6.9, s: 0.9, rot: 0 }, { x: 3.8, y: -6.9, s: 0.9, rot: 0 }],
  firefly: [{ x: 0.5, y: -0.38, s: 0.26, rot: 0 }, { x: 0.5, y: -0.38, s: 0.26, rot: 0 }],
  balloon: [{ x: 0, y: -21, s: 1, rot: 0 }, { x: 0, y: -21, s: 1, rot: 0 }],
  rabbit: [{ x: 1.2, y: -4.85, s: 0.62, rot: 0 }, { x: 0.73, y: -6.2, s: 0.62, rot: -0.16 }, { x: 1.2, y: -4.85, s: 0.62, rot: 0 }, { x: 1.2, y: -3.35, s: 0.62, rot: 0 }],
  ufo: [{ x: 0, y: -9.15, s: 0.9, rot: 0 }, { x: 0, y: -9.15, s: 0.9, rot: 0 }, { x: 0, y: -9.15, s: 0.9, rot: 0 }],
  moth: [{ x: 1.5, y: -6.1, s: 0.8, rot: 0 }, { x: 1.5, y: -6.1, s: 0.8, rot: 0 }, { x: 1.5, y: -6.1, s: 0.8, rot: 0 }, { x: 1.5, y: -6.1, s: 0.8, rot: 0 }],
  snail: [{ x: 4.55, y: -5.2, s: 0.5, rot: 0 }, { x: 3.85, y: -5.2, s: 0.5, rot: 0 }, { x: 4.55, y: -5.2, s: 0.5, rot: 0 }, { x: 3.4, y: -2.1, s: 0.6, rot: 0.08 }],
  hedgehog: [{ x: 2.9, y: -4.7, s: 0.62, rot: 0.2 }, { x: 2.9, y: -4.7, s: 0.62, rot: 0.2 }, { x: 2.9, y: -4.7, s: 0.62, rot: 0.2 }, { x: 0.9, y: -3.05, s: 0.6, rot: 0 }],
  owl: [{ x: 0.1, y: -8.1, s: 0.9, rot: 0 }, { x: 0.1, y: -8.1, s: 0.9, rot: 0 }, { x: 0.1, y: -8.1, s: 0.9, rot: 0 }, { x: 0.1, y: -8.1, s: 0.9, rot: 0 }],
  moose: [{ x: 3.42, y: -10.65, s: 1.12, rot: 0 }, { x: 3.42, y: -10.65, s: 1.12, rot: 0 }, { x: 3.42, y: -10.65, s: 1.12, rot: 0 }, { x: 3.55, y: -10.12, s: 1.12, rot: 0.14 }],
  otter: [{ x: 4.65, y: -4.2, s: 0.78, rot: 0 }, { x: 4.47, y: -4.39, s: 0.78, rot: -0.04 }, { x: 4.65, y: -4.2, s: 0.78, rot: 0 }, { x: 4.65, y: -4.2, s: 0.78, rot: 0 }],
  camel: [{ x: 5.7, y: -14.05, s: 0.75, rot: 0 }, { x: 5.7, y: -14.05, s: 0.75, rot: 0 }, { x: 5.7, y: -14.05, s: 0.75, rot: 0 }, { x: 6.01, y: -13.41, s: 0.75, rot: 0.16 }],
  phoenix: [{ x: 0.4, y: -6.75, s: 0.82, rot: 0 }, { x: 0.4, y: -6.75, s: 0.82, rot: 0 }, { x: 0.4, y: -6.75, s: 0.82, rot: 0 }, { x: 0.4, y: -6.75, s: 0.82, rot: 0 }],
  polarbear: [{ x: 0.3, y: -10.5, s: 0.95, rot: 0 }, { x: 0.3, y: -10.5, s: 0.95, rot: 0 }, { x: 0.3, y: -10.5, s: 0.95, rot: 0 }, { x: 1.05, y: -9.87, s: 0.95, rot: 0.1 }],
  narwhal: [{ x: 2.4, y: -5, s: 0.9, rot: 0.02 }, { x: 2.4, y: -5, s: 0.9, rot: 0.02 }, { x: 1.73, y: -5.27, s: 0.9, rot: -0.11 }, { x: 2.4, y: -5, s: 0.9, rot: 0.02 }],
  cat: [{ x: 0.3, y: -10.25, s: 0.9, rot: -0.05 }, { x: 0.3, y: -10.25, s: 0.9, rot: -0.05 }, { x: 0.3, y: -10.25, s: 0.9, rot: -0.05 }, { x: -2.11, y: -10.46, s: 0.9, rot: -0.47 }],
  octopus: [{ x: -1.2, y: -7.4, s: 0.9, rot: -0.25 }, { x: -1.2, y: -7.4, s: 0.9, rot: -0.25 }, { x: -1.2, y: -7.4, s: 0.9, rot: -0.25 }, { x: -1.2, y: -7.4, s: 0.9, rot: -0.25 }],
  lighthouse: [{ x: 0, y: -24.7, s: 0.8, rot: 0 }],
};
// HEAD end
HEAD.fireflies = HEAD.firefly;
