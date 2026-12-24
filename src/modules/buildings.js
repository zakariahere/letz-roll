// Generic city buildings: one shader material, 200 m detail chunks near the camera and 400 m simplified tiles beyond.
import * as THREE from 'three';
import { buildCity, NEAR, TILE } from './buildings/city.js';
import { patch } from './buildings/shader.js';
import { rng } from '../core/util.js';

function noiseTexture() { // tileable value noise, 4 octaves, RG independent
  const S = 256, d = new Uint8Array(S * S * 4), R = rng(77), lat = []; for (let o = 0; o < 4; o++) { const n = 8 << o, a = new Float32Array(n * n * 2); for (let i = 0; i < a.length; i++) a[i] = R(); lat.push([n, a]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 2; c++) { let v = 0, w = .5; for (const [n, a] of lat) { const fx = x / S * n, fy = y / S * n, i = fx | 0, j = fy | 0; let u = fx - i, t = fy - j; u = u * u * (3 - 2 * u); t = t * t * (3 - 2 * t); const g = (p, q) => a[((q % n) * n + p % n) * 2 + c]; v += w * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - t) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * t); w *= .5; } d[(y * S + x) * 4 + c] = v / .9375 * 255; if (c) d[(y * S + x) * 4 + 2] = R() * 255, d[(y * S + x) * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export default async function create(ctx) {
  const city = await buildCity(ctx.world, ctx.ground, ctx.collide, ctx.claimed, ctx.breathe), { uNight, uWet, uSnow, uTime, uSunDir } = ctx.uniforms;
  const tB = new THREE.DataTexture(city.data, city.width, city.height, THREE.RGBAFormat, THREE.FloatType); tB.needsUpdate = true;
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0 }), { tB: { value: tB }, tN: { value: noiseTexture() }, uNight, uWet, uSnow, uTime, uSunDir });
  const group = new THREE.Group(); group.name = 'buildings'; group.matrixAutoUpdate = false; ctx.scene.add(group);
  const mesh = (b, name) => {
    const g = new THREE.BufferGeometry(), n = b.n; g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, n * 4), 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(b.uv.slice(0, n * 2), 2)); g.setAttribute('aWall', new THREE.BufferAttribute(b.wall.slice(0, n * 4), 4)); g.setAttribute('aId', new THREE.BufferAttribute(b.id.slice(0, n * 2), 2)); g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(b.idx.subarray(0, b.m)) : b.idx.slice(0, b.m), 1));
    for (const k in g.attributes) g.attributes[k].onUpload(function () { this.array = null; }); g.index.onUpload(function () { this.array = null; });
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < n * 3; i += 3) { const x = b.pos[i], y = b.pos[i + 1], z = b.pos[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); return m;
  };
  const tiles = []; for (const [k, b] of city.far) { const [i, j] = k.split(',').map(Number), far = mesh(b, 'far ' + k), near = []; for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) { const n = city.near.get(`${i * 2 + p},${j * 2 + q}`); if (n) near.push(mesh(n, 'near')); } tiles.push({ box: far.geometry.boundingBox, far, near, on: null }); await ctx.breathe(); }
  city.near.clear(); city.far.clear();
  const reach = 190 + 210 * ctx.quality.view / 1500; let at = -1;
  function lod(force) { const p = ctx.camera.position; for (const t of tiles) { const d = t.box.distanceToPoint(p), on = d < (t.on ? reach + 25 : reach); if (on === t.on && !force) continue; t.on = on; t.far.visible = !on; for (const n of t.near) n.visible = on; } }
  lod(true); ctx.services.buildings = { styleOf: id => city.styles.get(id) ?? null, stats: city.stats, material: mat };
  return { update(dt, t) { if (t - at > .15 || t < at) { at = t; lod(false); } } };
}
