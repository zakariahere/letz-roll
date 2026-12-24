import { Build } from './landmarks-old/geo.js';
import { material } from './landmarks-old/mat.js';
import { SITES } from './landmarks-old/sites.js';

export default async function create(ctx) {
  const { THREE, ground, collide, world, scene } = ctx, mat = material(ctx.uniforms), list = [], vk = ctx.quality.view / 1500;
  const g = (x, z) => ground.terrain(x, z), byId = new Map(world.buildings.map(b => [b.i, b]));
  const road = (x, z) => { const n = ground.nearestRoad(x, z, 8, r => r.k !== 'steps'); return n && n.d < n.road.w / 2 + 1; };
  for (const s of SITES) {
    await ctx.breathe();
    const own = new Set(s.ids ?? []), B = new Build([s.x, s.y, s.z], s.ids?.[0] ?? 7);
    B.solid = (x, z, r, y0, y1) => collide.addSolid(x, z, r, y0, y1);
    const free = F => { const b = collide.buildingAt(F.x + F.rx * F.len / 2 + F.nx * 1.2, F.z + F.rz * F.len / 2 + F.nz * 1.2); return !b || own.has(b.i); };
    try { s.make(B, { g, free, road, byId }); } catch (e) { console.error('[landmarks-old]', s.name, e); continue; }
    for (const [w, far, cast] of [[B.s, 3000, true], [B.d, 420 * vk, false]]) { if (!w.idx.length) continue; const m = new THREE.Mesh(w.build(), mat); m.name = `landmark:${s.name}:${cast ? 'shell' : 'detail'}`; m.position.set(s.x, s.y, s.z); m.castShadow = cast; m.receiveShadow = true; scene.add(m); ctx.lod(m, s.x, s.z, s.r, far, -1e4); /* near below zero: stay visible while the camera is inside the radius */ }
    list.push({ name: s.name, x: s.at?.[0] ?? s.x, y: g(...(s.at ?? [s.x, s.z])), z: s.at?.[1] ?? s.z, blurb: s.blurb });
  }
  ctx.services.landmarksOld = { list };
  return null;
}
