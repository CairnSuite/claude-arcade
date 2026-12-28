// A tiny stand-in level and vehicle for tuning snow feel without the real world files.
import * as THREE from 'three';
import { fbm2 } from '../src/util.js';
export function testLevel(R) {
  const size = 64, N = 320, n2 = N * N, h0 = new Float32Array(n2), solid = new Uint8Array(n2), road = new Uint8Array(n2), section = new Uint8Array(n2).fill(255), surface = new Uint8Array(n2);
  const cx = (z) => Math.sin(z * 0.11) * 7, houses = [[-13, -8], [13, -2], [-10, 12], [14, 16], [-14, -22], [15, -20]];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * N + i, x = (i + .5) * .2 - 32, z = (j + .5) * .2 - 32, d = Math.abs(x - cx(z)), r = d < 3.1 && Math.abs(z) < 27;
    h0[a] = .36 + .16 * (fbm2(x * .16 + 9, z * .16) - .5) + (r ? -.07 : .10 * Math.min(1, (d - 3) / 3)) + .03 * fbm2(x, z, 2);
    if (r) { road[a] = 1; surface[a] = z > 14 ? 2 : z < -18 ? 3 : 1; section[a] = z < -9 ? 0 : z < 9 ? 1 : 2; }
    for (const [hx, hz] of houses) if (Math.abs(x - hx) < 2.6 && Math.abs(z - hz) < 2.2) solid[a] = 1;
  }
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), s = 16;
  g.fillStyle = '#24304a'; g.fillRect(0, 0, 1024, 1024); g.lineCap = 'round'; g.translate(512, 512); g.scale(s, s);
  const line = (w, col, dash) => { g.lineWidth = w; g.strokeStyle = col; g.setLineDash(dash || []); g.beginPath(); for (let z = -27; z <= 27; z += .5) g.lineTo(cx(z), z); g.stroke(); };
  line(6.6, '#6a7088'); line(6.1, '#2a3048'); line(.16, '#e9c25a', [1.4, 1.2]);
  const group = new THREE.Group(), m = R.makeMaterial({ snowy: true });
  const mk = (geo, col, glow = 0) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals(); const n = geo.attributes.position.count, k = new THREE.Color(col), A = new Float32Array(n * 3); for (let i = 0; i < n; i++) A.set([k.r, k.g, k.b], i * 3); geo.setAttribute('color', new THREE.BufferAttribute(A, 3)); geo.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1)); return geo; };
  const colliders = [], lamps = [];
  houses.forEach(([x, z], i) => {
    const b = new THREE.Mesh(mk(new THREE.BoxGeometry(5, 3, 4.2), ['#7d8fd6', '#c96f5a', '#5c8f86'][i % 3]), m), r = new THREE.Mesh(mk(new THREE.ConeGeometry(4, 2.4, 4), '#4a3b55'), m), w = new THREE.Mesh(mk(new THREE.BoxGeometry(1, 1, .1), '#ffd483', i % 2 ? 1 : 0.02), m);
    b.position.set(x, 1.5, z); r.position.set(x, 4.2, z); r.rotation.y = Math.PI / 4; w.position.set(x + 1, 1.6, z + 2.12); group.add(b, r, w);
    colliders.push({ shape: 'box', x, z, hw: 2.5, hd: 2.1, rot: 0, kind: 'house' });
  });
  for (let z = -24; z < 27; z += 12) { const x = cx(z) + 4.4, p = new THREE.Mesh(mk(new THREE.CylinderGeometry(.08, .1, 4, 6), '#2c3350'), m), l = new THREE.Mesh(mk(new THREE.IcosahedronGeometry(.24, 1), '#ffc06a', 1), m); p.position.set(x, 2, z); l.position.set(x, 4, z); group.add(p, l); lamps.push({ x, z, h: 4, color: 0xffb35c, radius: 9, intensity: 1 }); colliders.push({ shape: 'circle', x, z, r: .2, kind: 'lamp' }); }
  const lv = { id: 'test', name: 'Test', size, N, h0, solid, road, section, surface, sections: [0, 1, 2].map((id) => ({ id, label: 's' + id })), colliders, lamps, hill: { x: -8, z: -27, r: 5, target: 3 }, items: [], spawn: { x: cx(24), z: 24, h: 0 }, group, houses: [], groundCanvas: c, nightLength: 200, snowfall: .25, update() {}, dispose() {}, cx };
  return lv;
}
export function testVehicle(R) {
  const m = R.makeMaterial({ noCut: true }), group = new THREE.Group();
  const box = (w, h, d, col, x, y, z, par = group, glow = 0) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), n = g.attributes.position.count, k = new THREE.Color(col), A = new Float32Array(n * 3); for (let i = 0; i < n; i++) A.set([k.r, k.g, k.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(A, 3)); g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n).fill(glow), 1)); const o = new THREE.Mesh(g, m); o.position.set(x, y, z); par.add(o); return o; };
  box(1.4, .6, 2.9, '#ff5a3c', 0, .7, 0); box(1.3, .7, 1.2, '#fff0d8', 0, 1.35, -.2); const blade = new THREE.Group(); blade.position.set(0, .4, -1.75); group.add(blade); box(2.6, .8, .12, '#ffb52e', 0, 0, 0, blade); box(.3, .14, .3, '#ff9a20', 0, 1.8, -.2, group, 1);
  return { group, blade, wheels: [], beacon: new THREE.Vector3(0, 1.9, -.2), headlights: [new THREE.Vector3(-.5, 1.0, -1.5), new THREE.Vector3(.5, 1.0, -1.5)], exhaust: new THREE.Vector3(.5, 1, 1.3), spec: { id: 'test', name: 'Test', bladeW: 2.6, bladeH: .8, maxSpeed: 7.4, accel: 11, turn: 2.7, power: 1, len: 3, wid: 1.5, mass: 1, blower: false } };
}
