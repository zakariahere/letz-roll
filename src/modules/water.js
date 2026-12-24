// Rivers, ponds, streams and fountains. Service: water.levelAt(x,z) → surface height, or null on dry land.
import * as THREE from 'three';
import { Grid } from '../core/ground.js';
import { clamp } from '../core/util.js';
import { riverField, pondField, latticeCut, ribbons, inArea, boundsOf } from './water/flow.js';
import { waterMaterial } from './water/material.js';
import { planFountains, buildFountains } from './water/fountains.js';

export default async function create(ctx) {
  const { world, ground, scene } = ctx, terrain = ground.terrain, group = new THREE.Group(); group.name = 'water'; scene.add(group);
  const V = [], T = [], areas = world.areas.filter(a => a.k === 'water'), main = world.lines.find(l => l.k === 'river'), alz = areas.find(a => a.name === 'Alzette') ?? areas.reduce((a, b) => a.a > b.a ? a : b);
  const ponds = areas.filter(a => a !== alz && a.a < 5e4), lamps = new Grid(24), weirs = new Grid(24), areaGrid = new Grid(24); // the Alzette is in the data twice
  for (const p of world.points) if (p.v === 'street_lamp') lamps.add(p, p.x - 22, p.z - 22, p.x + 22, p.z + 22);
  for (const l of world.lines) if (l.k === 'weir') for (let i = 0; i + 5 < l.p.length; i += 3) { const [a, , b, c, , d] = l.p.slice(i, i + 6); weirs.add([a, b, c, d], Math.min(a, c) - 11, Math.min(b, d) - 11, Math.max(a, c) + 11, Math.max(b, d) + 11); }
  const segD = (a, b, c, d, x, z) => { const dx = c - a, dz = d - b, t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a - dx * t, z - b - dz * t); };
  const lampAt = (x, y, z) => { let s = 0; for (const p of lamps.at(x, z)) { if (p.y > y + 14) continue; const d = Math.hypot(p.x - x, p.z - z) / 20; if (d < 1) s += (1 - d) * (1 - d); } return Math.min(1.4, s); };
  // V rows: x y z flowX flowZ shore foam bump lamp   (bump: how far the ground model sticks out of the river here)
  const vert = (x, y, z, fx, fz, shore, foam, bump = 0) => V.push([x, y, z, fx, fz, shore, foam, bump, lampAt(x, y, z)]) - 1;

  const tri = (a, b, c) => { const A = V[a], B = V[b], D = V[c], cr = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]); if (Math.abs(cr) > 1e-5) cr > 0 ? T.push(a, b, c) : T.push(a, c, b); }; // always facing up

  const river = ctx.services.terrain?.river ?? riverField(main, alz, terrain, world.lines.filter(l => l.k === 'weir')); await ctx.breathe();
  const kerbs = [], fields = new Map();
  const surface = async (a, f, cell) => {
    const edges = new Grid(8), rings = [a.p, ...(a.h || [])]; for (const p of rings) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const s = [p[j], p[j + 1], p[i], p[i + 1]]; edges.add(s, Math.min(s[0], s[2]) - 5, Math.min(s[1], s[3]) - 5, Math.max(s[0], s[2]) + 5, Math.max(s[1], s[3]) + 5); }
    const v2 = p => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(new THREE.Vector2(p[i], p[i + 1])); return o; }, C = v2(a.p), H = (a.h || []).map(v2), pts = [C, ...H].flat().map(p => [p.x, p.y]);
    const m = latticeCut(pts, THREE.ShapeUtils.triangulateShape(C, H), cell), id = []; await ctx.breathe();
    if (a === alz || f.pools) { // finer triangles where the water drops over a weir
      const keep = [], fine = [], q = m.X.map((x, i) => [x, m.Z[i]]); for (let i = 0; i < m.I.length; i += 3) { const t = [m.I[i], m.I[i + 1], m.I[i + 2]], cx = (q[t[0]][0] + q[t[1]][0] + q[t[2]][0]) / 3, cz = (q[t[0]][1] + q[t[1]][1] + q[t[2]][1]) / 3; let near = false; for (const s of weirs.at(cx, cz)) if (segD(...s, cx, cz) < 10) near = true; near ? fine.push(t) : keep.push(...t); }
      const f = latticeCut(q, fine, 1.3), o = m.X.length; m.X.push(...f.X); m.Z.push(...f.Z); m.I = keep; for (const i of f.I) m.I.push(i + o); await ctx.breathe();
    }
    for (let i = 0; i < m.X.length; i++) {
      const x = m.X[i], z = m.Z[i], l = f.at(x, z), g = terrain(x, z); let d = 5; for (const s of edges.at(x, z)) d = Math.min(d, segD(...s, x, z));
      let foam = l.foam; if (a !== alz) for (const s of weirs.at(x, z)) foam = Math.max(foam, (1 - segD(...s, x, z) / 4) * .6);
const y = l.y;
      id.push(vert(x, y, z, l.fx, l.fz, f.formal ? 1 : clamp(Math.max((l.y - g + .02) / .26, Math.min(d / 4, .8)), 0, 1), clamp(foam, 0, 1), a === alz && d > 1 ? clamp(g - l.y + .1, 0, 1.6) : 0));
    }
    for (let i = 0; i < m.I.length; i += 3) tri(id[m.I[i]], id[m.I[i + 1]], id[m.I[i + 2]]);
    if (!f.formal) for (const p of rings) { // apron: carry the surface on into the bank, its outer rim tucked under the ground, so the shoreline is where terrain and water really meet
      const Q = []; let A = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], k = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 4)); A += p[j] * p[i + 1] - p[i] * p[j + 1]; for (let q = 0; q < k; q++) Q.push([p[j] + dx * q / k, p[j + 1] + dz * q / k]); }
      const s = (A > 0 ? 1 : -1) * (p === a.p ? 1 : -1), n = Q.length, w = a.a > 900 ? 3 : 1.4, row = Q.map(([x, z], i) => {
        const u = Q[(i + n - 1) % n], v = Q[(i + 1) % n], dx = v[0] - u[0], dz = v[1] - u[1], L = Math.hypot(dx, dz) || 1, nx = dz / L * s, nz = -dx / L * s, l = f.at(x, z), ox = x + nx * w, oz = z + nz * w;
        const at = (x, z, dip) => { const g = terrain(x, z); return vert(x, dip ? Math.min(l.y, g - .05) : l.y, z, l.fx * .6, l.fz * .6, clamp((l.y - g + .02) / .26, 0, 1), clamp(l.foam, 0, 1)); };
        return [at(x, z), at(x + nx * w * .6, z + nz * w * .6), at(ox, oz, true)];
      });
      for (let i = 0; i < n; i++) { const A = row[i], B = row[(i + 1) % n]; for (let k = 0; k < 2; k++) { tri(A[k], B[k], A[k + 1]); tri(A[k + 1], B[k], B[k + 1]); } }
    }
  };
  await surface(alz, river, 4);
  for (const a of ponds) {
    const f = pondField(a, terrain, a.i, world.lines.filter(l => l.k === 'weir')); fields.set(a, f); const b = boundsOf(a.p); areaGrid.add(a, b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1);
    if (f.formal) { let base = 1e9; for (let i = 0; i < a.p.length; i += 2) base = Math.min(base, terrain(a.p[i], a.p[i + 1])); kerbs.push({ p: a.p, i: a.i, top: f.top, base, dark: a.a > 90 }); }
    await surface(a, f, a.a > 900 ? 4 : 2.5);
  }
  const covered = (x, z) => { for (const a of areaGrid.at(x, z)) if (inArea(a, x, z)) return true; return Math.abs(x) < 2400 && riverHas(x, z); };
  const rb = boundsOf(alz.p), riverHas = (x, z) => x > rb[0] && x < rb[2] && z > rb[1] && z < rb[3] && inArea(alz, x, z);
  const blocked = (x, z) => { for (const s of ground.roadGrid.at(x, z)) if (s.r.k !== 'steps' && ground.project(s, x, z).d < s.hw + .5) return true; return !!ctx.collide.buildingAt(x, z); };
  for (const r of ribbons(world.lines, terrain, covered, blocked)) {
    let prev = null; const sp = r.cap > 2 ? .8 : .6;
    for (const q of r.rows) {
      const edge = (s, w) => { const x = q.x + q.nx * w * s, z = q.z + q.nz * w * s; return vert(x, Math.min(q.y, terrain(x, z) + .05), z, q.tx * sp, q.tz * sp, 0, q.foam * .8); };
      const mid = (s, w) => vert(q.x + q.nx * w * s, q.y, q.z + q.nz * w * s, q.tx * sp, q.tz * sp, r.cap > 1 ? .7 : .35, q.foam);
      const row = [edge(-1, q.l), mid(-1, q.l * .6), mid(1, q.r * .6), edge(1, q.r)];
      if (prev) for (let k = 0; k < 3; k++) { tri(prev[k], row[k], prev[k + 1]); tri(prev[k + 1], row[k], row[k + 1]); }
      prev = row;
    }
    await ctx.breathe();
  }
  // exact surface lookup on the rendered triangles
  const tg = new Grid(8); for (let i = 0; i < T.length; i += 3) { const a = V[T[i]], b = V[T[i + 1]], c = V[T[i + 2]]; tg.add(i, Math.min(a[0], b[0], c[0]), Math.min(a[2], b[2], c[2]), Math.max(a[0], b[0], c[0]), Math.max(a[2], b[2], c[2])); }
  const levelAt = (x, z) => {
    for (const i of tg.at(x, z)) { const a = V[T[i]], b = V[T[i + 1]], c = V[T[i + 2]], D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (!D) continue; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const y = a[1] * u + b[1] * v + c[1] * (1 - u - v); return y > terrain(x, z) ? y : null; }
    return null;
  };
  await ctx.breathe();
  const levelNear = (x, z, r) => { let best = null, bd = r + 1; for (const a of areaGrid.query(x, z, r)) { const b = boundsOf(a.p), cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2; for (let t = 0; t <= 1; t += .05) { const px = x + (cx - x) * t, pz = z + (cz - z) * t, d = Math.hypot(px - x, pz - z), y = d < bd && inArea(a, px, pz) ? fields.get(a).at(px, pz).y : null; if (y !== null) { bd = d; best = { x: px, z: pz, y }; } } } return best; };
  const plan = planFountains(ctx, { levelNear }), fo = buildFountains(ctx, plan, kerbs, lampAt);
  for (const w of fo.water) { const c = vert(w.x, w.y, w.z, .12, .05, 1, 0), ring = []; for (let k = 0; k < w.seg; k++) { const a = k / w.seg * Math.PI * 2; ring.push(vert(w.x + Math.sin(a) * w.r, w.y, w.z + Math.cos(a) * w.r, .12, .05, .5, .12)); } for (let k = 0; k < w.seg; k++) T.push(c, ring[k], ring[(k + 1) % w.seg]); }

  const mat = waterMaterial(ctx.uniforms), tris = []; for (let i = 0; i < T.length; i += 3) tris.push(i);
  ctx.chunk(tris, 1200, i => [V[T[i]][0], V[T[i]][2]], (list, cx, cz) => {
    const map = new Map(), idx = [], P = [], F = [], I = [], N = []; let r = 0;
    for (const i of list) for (let k = 0; k < 3; k++) { const o = T[i + k]; let n = map.get(o); if (n === undefined) { const v = V[o]; n = map.size; map.set(o, n); P.push(v[0] - cx, v[1], v[2] - cz); F.push(v[3], v[4]); I.push(v[5], v[6], v[7], v[8]); N.push(0, 1, 0); } idx.push(n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 2)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 4)); g.setIndex(idx); g.computeBoundingSphere(); r = g.boundingSphere.radius;
    const m = new THREE.Mesh(g, mat); m.position.set(cx, 0, cz); m.receiveShadow = true; m.name = 'water-surface'; m.renderOrder = -8; group.add(m); ctx.lod(m, cx + g.boundingSphere.center.x, cz + g.boundingSphere.center.z, r, ctx.quality.view * 2.2, -1e9); // near far below zero: ctx.lod hides an object while the camera is inside its radius otherwise
  });
  if (fo.stone) group.add(fo.stone); if (fo.jets) group.add(fo.jets);
  group.traverse(o => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  ctx.services.water = { levelAt, fountains: plan, river, stats: { triangles: T.length / 3, vertices: V.length, droplets: fo.count ?? 0 } };

  const { uHorizon, uZenith } = mat.userData.own, day = new THREE.Color(.62, .74, .86);
  return { update() { const f = scene.fog?.color ?? day; uHorizon.value.copy(f); uZenith.value.setRGB(f.r * .42, f.g * .6, f.b * .92); } };
}
