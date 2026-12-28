# Sprite frames (ART)
Import `ANIMS` / `frameFor(name, t, mode)` from `src/art/anims.js` (pure data, works in node) to pick critter frames.
Always index with `frames[name][i % frames[name].length]`. Frame 0 is the portrait. Everything faces right.

Critters
| sprite | n | frames |
|---|---|---|
| sheep | 4 | stand, hop, blink, asleep |
| fish | 3 | tail up, middle, tail down |
| crab | 3 | stand, claws up, sidestep |
| bird | 4 | wings up, level, down, perched asleep |
| gnome | 4 | stand, wave a, wave b, asleep |
| boat | 2 | sail and pennant ripple |
| whale | 4 | tail up, tail down, small spout, big spout |
| penguin | 4 | stand, waddle left, waddle right, asleep |
| fox | 4 | stand, trot a, trot b, curled asleep |
| capybara | 3 | calm with orange, eyes shut, orange wobble |
| turtle | 3 | stand, step, tucked in shell |
| giraffe | 4 | stand, step, munch, eyes shut |
| dragon | 4 | awake, asleep, asleep small puff, asleep big puff |
| firefly | 2 | bright, dim |
| balloon | 2 | drifting, burner on |
| rabbit | 4 | sit, hop, ear twitch with blink, asleep |
| ufo | 3 | chasing lights |
| moth | 4 | wings up, wings down, blink, asleep |
| snail | 4 | stretched, bunched, blink with steam, asleep in the pot |
| hedgehog | 4 | stand, step, blink, asleep in a ball |
| owl | 4 | look, wink, wings out, asleep |
| moose | 4 | stand, step, other lights on, asleep |
| otter | 4 | holding shell, shell up, shell half up, asleep |
| camel | 4 | stand, step, chewing a flower, asleep |
| phoenix | 4 | stand, wings up, flames sway, asleep |
| polarbear | 4 | mug, sip, steam sways, asleep |
| narwhal | 4 | tail up, tail down, happy nose lift, asleep |
| cat | 4 | float, paddle, blink, asleep |
| octopus | 4 | buttons, juggle left, juggle right, asleep |
| pest | 4 | flutter a, flutter b, nibble, bopped (ANIMS.pest has nibble and bopped sequences) |

Props: frames are variants (pick once by prop id, do not animate)
| sprite | n |
|---|---|
| tree_round, tree_pine, tree_tall, tree_maple, tree_snow | 3 |
| tree_palm, kelp, reed, cactus | 2 |
| bush, grass, flower_a, flower_b, flower_c, mushroom, coral_a, coral_b, crystal_a, crystal_b, pebble | 3 |
| cabin, cabin_lit (same index, same anchor, draw over the cabin) | 3 |
| world_tree, lighthouse, lighthouse_lit (extra: lamp glow), volcano_glow | 1 |

FX: crumb 3, all others 1. All icons 1.

Anchors: feet on the ground for everything, except
- fish, firefly, cotton, FX and icons: centre of the piece. For a fish swimming under the surface use alt around -3.
- whale and boat: the waterline (about a quarter of the whale and a seventh of the boat hangs below it). Use alt 0.
- otter, narwhal, octopus: the waterline too, alt 0. pest: its middle. cat: lowest paw, floats like the ufo.
- volcano_glow: the lava pool, so place it at the crater lip. It is light: skip day/night shading, additive or normal blend both work.
- cabin_lit, lighthouse_lit: same anchor as their building, drawn over it, skip night shading. `ay` of lighthouse_lit is above 1 on purpose (its anchor sits below its box).
- balloon and ufo: bottom of the basket or saucer, so alt is their real clearance.

Extras beyond the contract: `lighthouse_lit`, `icon_planet` (the sleepy little world, for title and pocket).
`atlas.js` also exports `frameCount(name)`, `spriteNames()`, `drawAppIcon(ctx, size, zoom)`; `drawIcon` takes an optional 6th argument, the frame.
Frames are trimmed, so use each frame's own uw, uh, ax, ay. FX pieces knot, cross_stitch, crumb and sparkle are cream so they can be tinted.
Sizes: pxPerUnit 8 gives 2048x1420. Redraw app icons with `node dev/export-icons.mjs`; look at everything in `/dev/art.html`.

Coats: `src/art/coats.js` has COATS, HEAD, recolour and the exact recipe. Hats are `hat_bobble`, `hat_night`, `hat_sunday`, `hat_crown` (anchor: middle of the brim).
`drawIcon(ctx, name, cx, cy, size, { frame, coat })` draws a look. Moved a head? Change its `g.head(...)` mark and run `node dev/export-heads.mjs`. See all looks at `/dev/art.html?q=coats` (`&f=3` for sleep).
