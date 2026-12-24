// Fortress walls, retaining walls, cliffs, hedges and fences of Luxembourg City, fitted to the LiDAR terrain.
import * as THREE from 'three';
import { plan, blocksRoad } from './walls/plan.js';
import { paintStone, paintFences, LAYER, FENCE } from './walls/textures.js';
import { stoneMaterial, fenceMaterial } from './walls/material.js';
import { Mesh, wall, buttress, opening, turret, cliff, dress, hedge, fence, look, lean } from './walls/build.js';

const SIZE = 400, FENCE_SIZE = 400;
export default async function create(ctx) {
  const { world, ground, collide } = ctx, t0 = performance.now(), runs = await plan(world, ground, collide, ctx.breathe), t1 = performance.now();
  const chunks = (size, info) => { const m = new Map(); return { m, at: (a, b) => { const k = Math.floor((a.x + b.x) / 2 / size) + ',' + Math.floor((a.z + b.z) / 2 / size); return m.get(k) ?? m.set(k, new Mesh(info)).get(k); } }; };
  const stone = chunks(SIZE, 4), far = chunks(SIZE, 4), Y = { ground, lite: true }, both = (s, f) => { f(stone.at(s, s)); f(far.at(s, s)); },  rail = chunks(FENCE_SIZE, 1); let solids = 0;
  const X = { ground, solid: (x, z, r, y0, y1) => { if (blocksRoad(ground, x, z, y0 + .5, y1, r)) return; solids++; collide.addSolid(x, z, r, y0, y1); } };
  const free = (s, o, y0, y1, pad) => !blocksRoad(ground, s.x + s.nx * o, s.z + s.nz * o, y0, y1, pad), turrets = [];
  for (const w of runs.walls) {
    await ctx.breathe(); const [layer, col] = look(w), city = w.k === 'city_wall', st = w.st;
    // railings on retaining walls that people can walk up to
    if (w.k === 'retaining_wall') { let r = []; const flush = () => { if (r.length > 1) fence(r, FENCE.iron, 1.02, s => lean(w, s, s.top) - w.thick / 2, s => s.top + s.rise + .14, rail.at, [255, 255, 255], true); r = []; }; for (const s of st) { const o = s.back - 1, on = s.h > 1.8 && !s.low && !/forest|scrub/.test(ground.coverName(s.x + s.nx * o, s.z + s.nz * o) ?? '') && free(s, s.F - w.thick / 2, s.top - .2, s.top + 1.1, .3); if (on) { s.rail = true; r.push(s); } else flush(); } flush(); }
    wall(w, stone.at, X); wall(w, far.at, Y);
    const gap = city ? 8.5 : 6; let next = st[0].u + gap * .6, slit = st[0].u + 7;
    for (let i = 1; i < st.length - 1; i++) {
      const s = st[i], M = stone.at(s, s), calm = Math.abs(s.turn) < .2 && Math.abs(st[i - 1].turn) < .2 && Math.abs(st[i + 1].turn) < .2;
      if (s.free) continue;
      if (calm && s.u > next && !(s.rk > .05) && (city ? s.h > 4.5 : s.h > 4 && w.seed > .4)) { const p = city ? 1.25 : .55; if (free(s, s.F + p, s.foot, s.top, .5)) { const f = m => buttress(m, w, s, city ? .8 : .35, p, city ? .5 : .3, city ? .74 : .8, col, layer, city ? -1 : w.old ? -.45 : 0); if (city) both(s, f); else f(M); next = s.u + gap; } }
      else if (city && calm && s.h > 8 && s.u > slit && s.u < next - 2.2) { const y = s.foot + s.h * .68; opening(M, s, lean(w, s, y), y, .42, 1.15, [245, 236, 220], .35, .14); slit = s.u + 17; }
      if (city && s.h > 5.5 && s.turn < -.55 && !turrets.some(t => Math.hypot(t.x - s.x, t.z - s.z) < 42) && free(s, s.F, s.top - 2, s.top + 4, 1.5)) { const o = lean(w, s, s.top) - .15, t = { x: s.x + s.nx * o, z: s.z + s.nz * o, y: s.top + .1 }; if (collide.buildingAt(t.x, t.z)) continue; turrets.push(t); both(s, m => turret(m, t.x, t.y, t.z, [246, 236, 220], w.seed * 13 % 1)); }
    }
  }
  let mouths = 0; const ports = [];
  for (const w of runs.cliffs) {
    await ctx.breathe(); const bock = s => s.x > -515 && s.x < -325 && s.z > 425 && s.z < 510, st = w.st; let next = st[0].u + 5; const theirs = ctx.claimed.has(546345995); // landmarks-old models the Bock itself, gun ports included: then only keep the rock out of its way
    if (theirs) for (const s of st) s.calm = bock(s) && s.h > 8;
    // the Bock casemates: two staggered rows of gun ports, cut into rock that is dressed flat around them
    for (let i = 1; i < st.length - 2; i++) { const s = st[i]; if (theirs || !bock(s) || s.u < next || s.h < 8 || st.at(-1).u - s.u < 4 || Math.abs(s.turn) > .5 || ports.some(q => Math.hypot(q.x - s.x, q.z - s.z) < 7.5)) continue; const y = s.foot + s.h * (mouths % 2 ? .6 : .36), o = dress(w, i, y); if (o === null) continue; ports.push(s); if (free(s, o + .5, y, y + 3, .5)) both(s, m => opening(m, s, o, y, .8, 2.3, [240, 230, 212], .9, .16)); mouths++; next = s.u + 8.5; }
    cliff(w, stone.at, X); cliff(w, far.at, Y);
  }
  for (const w of runs.hedges) { await ctx.breathe(); hedge(w, stone.at, X); hedge(w, far.at, Y); }
  for (const w of runs.fences) { await ctx.breathe(); const kind = w.old ? (w.seed < .7 ? FENCE.iron : FENCE.wood) : w.seed < .55 ? FENCE.mesh : w.seed < .8 ? FENCE.wood : FENCE.iron; fence(w.st, kind, w.height, s => s.F, s => ground.terrain(s.x + s.nx * s.F, s.z + s.nz * s.F) - .04, rail.at, [255, 255, 255], true, X.solid); }
  const t2 = performance.now(), sm = stoneMaterial(ctx, paintStone()), fm = fenceMaterial(ctx, paintFences()), group = new THREE.Group(); group.name = 'walls'; let tris;
  // near is below zero for close-up meshes because the core lod hides an object while the camera is inside its radius
  const add = async (set, size, mat, attr, near, far, cast) => { let n = 0; for (const [k, m] of set.m) { await ctx.breathe(); const [i, j] = k.split(',').map(Number), o = new THREE.Mesh(m.geometry(attr), mat); n += m.t / 3; o.castShadow = cast; o.receiveShadow = true; group.add(ctx.lod(o, (i + .5) * size, (j + .5) * size, size * .71, far, near)); } return n; };
  const V = ctx.quality.view, swap = 130 * V / 1500; // metres from a chunk's rim at which the light version takes over
  tris = { near: await add(stone, SIZE, sm, 'aInfo', -1e6, swap, true), far: await add(far, SIZE, sm, 'aInfo', swap, V * .95, false), rail: await add(rail, FENCE_SIZE, fm, 'aLayer', -1e6, 250 * V / 1500, false) };
  ctx.scene.add(group);
  const info = { ...runs.stats, runs: Object.fromEntries(Object.entries(runs).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])), solids, mouths, turrets, chunks: [stone.m.size, rail.m.size], tris, ms: { plan: Math.round(t1 - t0), mesh: Math.round(t2 - t1), textures: Math.round(performance.now() - t2) } };
  ctx.services.walls = { group, info }; return {};
}
