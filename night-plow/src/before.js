// The town as it was before the plow came: the same picture the postcard takes, with the first snow still lying and everyone asleep.
// Everything is swapped in, drawn once off to the side and put back inside one call, so the living scene never shows it.
import * as THREE from 'three';

const STILL = new THREE.Matrix4(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), PHOTO = 1.5, LIGHT = 1.3; // LIGHT: a touch more exposure than the drive, this one is looked at next to a sunrise

/** captureBefore(game, dawnShow, w, h) -> JPEG data URL or null. Needs game.h0, the snow as it first lay. */
export function captureBefore(game, dawnShow, w = 960, h = 640) {
  const L = game.level, S = game.snow, R = game.R, h0 = game.h0; if (!L || !S || !R || !dawnShow || !h0 || h0.length !== S.h.length) return null;
  const undo = []; let open = true;
  const set = (o, k, v) => { const was = o[k]; undo.push(() => { o[k] = was; }); o[k] = v; }, hide = (o) => { if (o && o.visible) set(o, 'visible', false); };
  const full = (a) => { a.clearUpdateRanges(); a.needsUpdate = true; }, keep = (a) => { const was = a.array.slice(); undo.push(() => { a.array.set(was); full(a); }); return a; };
  const restore = () => { if (!open) return; open = false; for (let i = undo.length - 1; i >= 0; i--) try { undo[i](); } catch (e) { console.warn('before: restore', e); } };
  try {
    // the snow as it fell, nothing churned. The upload rebuilds texture and street counts from these two arrays, now and again after the way back
    const all = () => { S.dirty.fill(1); S.dirtyCount = 1; }; undo.push(all); set(S, 'h', untouched(L, S, h0)); set(S, 'skin', new Float32Array(h0.length)); all();
    // out of the picture: truck, flag, flying things, animals, lost things, everyone the sunrise brought
    for (const o of R.scene.children) if (o !== L.group && o.isGroup && o.children[0]?.layers.mask !== 1 << R.LAYER.SNOW) hide(o); // truck, flag, particles; the snow is a group too
    hide(game.fx?.owl?.sit); hide(game.fx?.owl?.fly); hide(dawnShow.group); for (const c of L.critters || []) hide(c.m); for (const i of L.items || []) hide(i.mesh); hide(L.train?.group);
    // homes back to sleep under their roof snow
    for (const q of L.houses) {
      const A = q.mesh.geometry.attributes, at = [A.position, A.normal, A.color, A.glow]; at.forEach(keep); for (const k of ['awake', 'jet', 'clk']) set(q, k, q[k]);
      for (const l of q.lamps) set(l, 'intensity', 0); for (const p of q.b.porches) { set(p, 'k', p.k); if (p.lamp) { set(p.lamp, 'intensity', 0); if (p.lamp.handle) set(p.lamp.handle, 'intensity', 0); } q.setPorch(p, 0); }
      for (const v of q.wins) { set(v, 'k', v.k); q.setWin(v, 0); } set(q.sleeper, 'k', q.sleeper.k); set(q.sleeper, 'keep', false); q.sleeper.flood(0);
      for (const c of q.caps) q.parts.move(c.part, STILL); for (const d of q.b.doors) q.parts.move(d.part, STILL); for (const p of q.b.peeks) q.parts.move(p.part, NONE); for (const k in q.b.cast) q.parts.move(q.b.cast[k], NONE);
      q.awake = false; for (const f of q.b.tick) f(q, 0, 0, { level: { clock: 120 } }); at.forEach(full);
    }
    // the small stuff, the forest and the far cabins lose their colour, every lamp its light
    for (const F of [L.field, L.far]) for (const list of F?.lists?.values() || []) { const a = list.mesh?.instanceColor; if (!a) continue; keep(a); for (let i = 0; i < a.count; i++) a.array[i * 3] = 0; full(a); }
    if (L.dressing) { const A = L.dressing.g.attributes; keep(A.color); keep(A.glow); set(L.dressing, 'k', L.dressing.k); L.dressing.flood(0); full(A.color); full(A.glow); }
    if (L.cabins) { set(L.cabins.material.uniforms.uWake, 'value', 0); const A = L.cabins.geometry.attributes, g = keep(A.glow), c = keep(A.color); for (let i = 0; i < g.count; i++) if (g.array[i] > .5) { c.array[i * 3] = .012; c.array[i * 3 + 1] = .018; c.array[i * 3 + 2] = .06; g.array[i] = 0; } full(g); full(c); } for (const l of R.lamps.list) set(l, 'intensity', 0);
    // two in the morning
    const U = R.uniforms, k = R.env.dawn; undo.push(() => R.setDawn(k)); R.setDawn(0); U.uFocus.value = 0; U.uExposure.value *= LIGHT;
    const dark = (v, c = 'w') => set(v, c, 0); dark(U.uBeam.value); dark(U.uTrain.value); dark(U.uBeacon.value); for (const r of U.uRing.value) dark(r); for (const c of ['x', 'y', 'z']) dark(U.uHeadC.value, c); set(U.uCut, 'value', 0); set(U.uStorm, 'value', 0); set(U.uAurora, 'value', 0);
    undo.push(() => dawnShow.frame()); dawnShow.frame(PHOTO);
    return R.capture(w, h, 0.86, restore);
  } catch (e) { console.warn('before', e); return null; } finally { restore(); }
}

/** The first fall, with the little pad the truck starts on snowed in again. */
function untouched(L, S, h0) {
  const h = h0.slice(), deep = [], P = L.spawn, N = S.N; if (!P) return h; for (let i = 0; i < h.length; i += 7) if (L.road[i] && h[i] > .2) deep.push(h[i]);
  if (!deep.length) return h; deep.sort((a, b) => a - b); const base = deep[deep.length >> 1];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i + .5) * .2 - S.half, z = (j + .5) * .2 - S.half, a = j * N + i; if (L.solid[a] || Math.hypot(x - P.x, z - P.z) > 9) continue; h[a] = L.road[a] ? base + Math.sin(x * .9) * Math.cos(z * .7) * .02 : Math.max(h[a], base); }
  return h;
}
