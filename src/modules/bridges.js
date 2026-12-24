// Bridges: every bridge=1 way in the city, with the Pont Adolphe, the Passerelle, the Red Bridge and the rail viaducts as hero work.
import * as THREE from 'three';
import { buildBridges } from './bridges/build.js';
import { bridgeMaterial } from './bridges/material.js';

const HERO = /^(adolphe|viaduc|red|clausen|pulver|pfaffen)/, RAIL = /^r-?\d/;
// ctx.lod hides an object while the camera is inside its radius when near is 0, so a large negative near is passed.
export default async function create(ctx) {
  const { scene, ground, quality, collide } = ctx, NEAR = -1e6, B = await buildBridges(ctx.world, ground, ctx.breathe), mat = bridgeMaterial(ctx), group = new THREE.Group(); group.name = 'bridges'; scene.add(group);
  for (const [k, b] of B.bins) {
    if (!b.n) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b.nor), 4, true)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(b.col), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(b.mat), 4, true)); g.setIndex(b.idx); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = !RAIL.test(k); mesh.name = 'bridges:' + k; group.add(mesh); const c = g.boundingSphere; ctx.lod(mesh, c.center.x, c.center.z, c.radius, HERO.test(k) ? 5200 : RAIL.test(k) ? 420 + 330 * quality.density : quality.view * 1.1, NEAR); await ctx.breathe();
  }
  // pickets: a three-sided bar, drawn only near the camera
  const p = new THREE.CylinderGeometry(.0125, .0125, 1, 3, 1, true).translate(0, .5, 0).toNonIndexed(), n = p.attributes.position.count, rep = (...v) => { const a = new Uint8Array(n * 4); for (let i = 0; i < n; i++) a.set(v, i * 4); return new THREE.BufferAttribute(a, 4, true); }; p.computeVertexNormals(); p.deleteAttribute('uv'); p.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); p.setAttribute('aCol', rep(255, 255, 255, 0)); p.setAttribute('aMat', rep(0, 0, 0, 0));
  const M = new THREE.Matrix4(), far = 60 + 70 * quality.density;
  for (const f of B.fine.values()) {
    const count = f.length / 8, g = p.clone(), tint = new Float32Array(count * 3), mesh = new THREE.InstancedMesh(g, mat, count); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < count; i++) { const [x, y, z, h, yaw, r, gg, b] = f.slice(i * 8, i * 8 + 8), c = Math.cos(yaw), s = Math.sin(yaw); M.set(c, 0, s, x, 0, h, 0, y, -s, 0, c, z, 0, 0, 0, 1); mesh.setMatrixAt(i, M); tint.set([r, gg, b], i * 3); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    g.setAttribute('instanceColorB', new THREE.InstancedBufferAttribute(tint, 3)); mesh.computeBoundingSphere(); mesh.receiveShadow = true; group.add(mesh); ctx.lod(mesh, (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, far, NEAR); await ctx.breathe();
  }
  for (const [x, z, r, y0, y1] of B.solids) collide.addSolid(x, z, r, y0, y1);
  return null;
}
