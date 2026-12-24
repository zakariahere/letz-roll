// Landmarks outside the old town: Kirchberg's institutions, the station, the lifts and the parish churches.
import * as THREE from 'three';
import { Geo, style, frame } from './landmarks-new/geo.js';
import { surface, toMesh } from './landmarks-new/material.js';
import { SITES, columns } from './landmarks-new/sites.js';
import { CHURCHES } from './landmarks-new/churches.js';
import { ID } from './landmarks-new/ids.js';
const tri = (r, holes) => THREE.ShapeUtils.triangulateShape(r.map(p => new THREE.Vector2(p[0], p[1])), holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))));

export function buildAll(ctx, each) { // pure geometry, shared with the test
  const byId = new Map(); for (const b of ctx.world.buildings) if (!byId.has(b.i) || b.h) byId.set(b.i, b); const B = {}; for (const [k, i] of Object.entries(ID)) B[k] = byId.get(i);
  const jobs = SITES.map(s => () => { const G = new Geo(tri); s.build(G, B, ctx); return { key: s.key, G, at: s.at, r: s.r }; });
  // churches: neighbours share one mesh
  const cells = new Map(); for (const c of CHURCHES) { const k = `${Math.floor((c.at[0] + 2400) / 1200)},${Math.floor((c.at[1] + 2400) / 1200)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(c); }
  for (const [k, cs] of cells) jobs.push(() => { const G = new Geo(tri); for (const c of cs) c.build(G, byId.get(c.id)); const x = cs.reduce((s, c) => s + c.at[0], 0) / cs.length, z = cs.reduce((s, c) => s + c.at[1], 0) / cs.length; return { key: 'churches ' + k, G, at: [x, z], r: 40 + Math.max(...cs.map(c => Math.hypot(c.at[0] - x, c.at[1] - z))) }; });
  return jobs;
}
export default async function create(ctx) {
  const mat = surface(ctx), far = 3200 * ctx.quality.view / 1500, list = [];
  for (const job of buildAll(ctx)) { try { const { G, at, r, key } = job(), m = toMesh(G, mat); m.name = 'landmark ' + key; ctx.scene.add(m); ctx.lod(m, at[0], at[1], r, far, -1e6); /* negative near: core hides objects while the camera is inside their radius otherwise */ } catch (e) { console.error('[landmarks-new]', e); } await ctx.breathe(); }
  { // the 823 columns
    const G = new Geo(tri); G.lathe(0, 0, [[.17, 0], [.17, 18.5]], 8, style(0xf6f5f0, { rough: .45, refl: .08, glow: .1 }), { flat: false }); const P = columns(), src = toMesh(G, mat).geometry, m = new THREE.InstancedMesh(src, mat, P.length), M = new THREE.Matrix4(); P.forEach(([x, z], i) => m.setMatrixAt(i, M.makeTranslation(x, 96.6, z))); m.name = 'landmark columns'; m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); ctx.scene.add(m); ctx.lod(m, -38, -278, 60, 1500 * ctx.quality.view / 1500, -1e6);
  }
  // panoramic lift cabin
  const G = new Geo(tri), F = frame(0, 0, -.933, .36), gl = style(0xb9c2c5, { kind: 'hall', rough: .3, refl: .3, win: [1.5, 2.8, .94, .94] }), al = style(0xd8dcde, { rough: .4, refl: .3, glow: .56 }); G.box(F, -2.3, .4, -1.8, 1.8, .2, 2.9, gl, al); G.box(F, -2.35, .45, -1.85, 1.85, 0, .2, al); G.box(F, -2.35, .45, -1.85, 1.85, 2.9, 3.15, al);
  const cabin = toMesh(G, mat); cabin.name = 'landmark lift cabin'; cabin.position.set(-898.5, 15.6, 49.9); ctx.scene.add(cabin);
  const y = (x, z) => ctx.ground.height(x, z); for (const s of [...SITES, ...CHURCHES]) if (s.name) list.push({ name: s.name, x: s.at[0], y: y(...s.at), z: s.at[1], blurb: s.blurb });
  ctx.services.landmarksNew = { list, cabin };
  const LOW = 15.6, HIGH = 78, RIDE = 30, STOP = 14;
  return { update(dt, t) { const c = t % (2 * (RIDE + STOP)), k = c < STOP ? 0 : c < STOP + RIDE ? (c - STOP) / RIDE : c < 2 * STOP + RIDE ? 1 : 1 - (c - 2 * STOP - RIDE) / RIDE; cabin.position.y = LOW + (HIGH - LOW) * k * k * (3 - 2 * k); const d = ctx.camera.position; cabin.visible = Math.abs(d.x + 898) + Math.abs(d.z - 50) < 1800; } };
}
