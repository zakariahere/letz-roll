// Streets, pavements, squares, paint, stairs and tunnel mouths.
import * as THREE from 'three';
import { buildNetwork, buildSquares } from './roads/net.js';
import { buildStairs, buildPortals, findPortals } from './roads/structures.js';
import { makeMaterials } from './roads/material.js';

export default async function create(ctx) {
  const t0 = performance.now(), { world, ground, collide } = ctx, far = ctx.quality.tier === 'low' ? 480 : 700, root = new THREE.Group(); root.name = 'roads'; ctx.scene.add(root);
  const mat = makeMaterials(ctx, far), t1 = performance.now(), stages = [mat.ground, mat.carriage, mat.top];
  const mesh = (b, m, x, z, reach) => {
    const g = new THREE.BufferGeometry(), A = (n, a, k, norm) => g.setAttribute(n, new THREE.BufferAttribute(a.slice(0, b.n * k), k, norm)); A('position', b.pos, 3, false); A('normal', b.nor, 4, true); A('ruv', b.uv, 2, false); A('dat', b.dat, 4, false);
    g.setIndex(new THREE.BufferAttribute(b.n < 65536 ? Uint16Array.from(b.idx.subarray(0, b.t)) : b.idx.slice(0, b.t), 1)); g.computeBoundingSphere();
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; if (!m.depthWrite) o.renderOrder = -7 + stages.indexOf(m); root.add(o); ctx.lod(o, x, z, g.boundingSphere.radius, reach, -1e9); stats.tris += b.t / 3; stats.verts += b.n; stats.meshes++; return o;
  };
  const stats = { tris: 0, verts: 0, meshes: 0 };
  const portals = findPortals(world, ground, collide), trims = new Map(portals.filter(p => p.trim > 0).map(p => [p.node, p.trim]));
  const net = await buildNetwork(world, ground, { breathe: ctx.breathe, trims }), t2 = performance.now();
  stats.squares = buildSquares(world, net, ground, (ring, holes) => THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), holes.map(h => h.map(p => new THREE.Vector2(...p)))));
  for (const c of net.chunks.values()) { c.s.forEach((b, i) => { if (b?.t) mesh(b, stages[i], c.x, c.z, i === 2 ? far * .75 : far); }); await ctx.breathe(); }
  const t3 = performance.now(), st = buildStairs(world, ground); for (const c of st.chunks.values()) if (c.b.t) mesh(c.b, mat.solid, c.x, c.z, far * .6);
  const cells = new Map(); for (const p of portals) { const k = Math.floor(p.x / 480) * 1000 + Math.floor(p.z / 480); (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
  for (const l of cells.values()) { const m = mesh(buildPortals(l, ground), mat.solid, l.reduce((s, p) => s + p.x, 0) / l.length, l.reduce((s, p) => s + p.z, 0) / l.length, far); m.castShadow = true; }
  Object.assign(stats, net.stats, st.stats, { portals: portals.length, ms: { textures: Math.round(t1 - t0), network: Math.round(t2 - t1), mesh: Math.round(t3 - t2), stairs: Math.round(performance.now() - t3) } });
  ctx.services.roads = { stats, root, portals, onRoad: (x, z, margin = 0) => net.onRoad(x, z, margin) };
  return null;
}
