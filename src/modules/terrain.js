// LiDAR ground: quadtree tiles streamed around the camera, one shader for every surface, and hills beyond the map edge.
import { buildTile, selectTiles, makeTree, hills, vnoise, VERTS, INDICES } from './terrain/mesh.js';
import { bake, noiseTexture, BASE } from './terrain/bake.js';
import { groundMaterial } from './terrain/material.js';
import { gradeRoads, carveRiver } from './terrain/shape.js';
import { smooth, clamp } from '../core/util.js';

export default async function create(ctx) {
  const { THREE, world, scene, camera, renderer } = ctx, { n, half, cell, terrainScale } = world.meta, src = { T: world.terrain, L: world.landcover, n, half, cell, scale: terrainScale };
  const river = carveRiver(world, ctx.ground); await ctx.breathe(); const graded = gradeRoads(world, ctx.ground); await ctx.breathe(); // before anything reads the ground
  const aniso = Math.min(ctx.quality.tier === 'low' ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  const tex = (data, w, format, o) => { const t = new THREE.DataTexture(data, w, w, format, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; Object.assign(t, o); t.needsUpdate = true; renderer.initTexture(t); return t; };
  const maps = await bake(world, ctx.breathe), noise = await noiseTexture(ctx.breathe);
  const U = {
    tNoise: { value: tex(noise.data, noise.size, THREE.RGBAFormat, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }) },
    tDetail: { value: tex(noise.detail, noise.size, THREE.RGBAFormat, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }) },
    tCol: { value: tex(maps.col, n, THREE.RGBAFormat, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }) },
    tNor: { value: tex(maps.nor, n, THREE.RGBAFormat) }, tAux: { value: tex(maps.aux, maps.m, THREE.RGBAFormat, { anisotropy: 1 }) },
    tLand: { value: tex(maps.land, n, THREE.RedFormat, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, anisotropy: 1 }) },
    uBase: { value: BASE.map(h => new THREE.Color(h)) }, uWet: ctx.uniforms.uWet, uSnow: ctx.uniforms.uSnow, uNight: ctx.uniforms.uNight,
  };
  await ctx.breathe();
  const material = groundMaterial(THREE, U), root = new THREE.Group(); root.name = 'terrain'; root.matrixAutoUpdate = false; scene.add(root);

  // ---- tiles: a pool of equal meshes, reused from the least recently drawn tile
  const pool = [], MAX = 230, tree = makeTree(half, cell); let stamp = 0;
  function tileFor() {
    if (pool.length >= MAX) { let old = null; for (const t of pool) if (t.node.level < 2 && t.node.used < stamp - 1 && (!old || t.node.used < old.node.used)) old = t; if (old) { old.node.tile = null; return old; } }
    const g = new THREE.BufferGeometry(), dyn = a => (a.setUsage(THREE.DynamicDrawUsage), a);
    g.setAttribute('position', dyn(new THREE.BufferAttribute(new Float32Array(VERTS * 3), 3))); g.setAttribute('normal', dyn(new THREE.BufferAttribute(new Int8Array(VERTS * 4), 4, true))); g.setIndex(dyn(new THREE.BufferAttribute(new Uint16Array(INDICES), 1)));
    g.boundingSphere = new THREE.Sphere(); g.boundingBox = new THREE.Box3(); const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.renderOrder = -9; mesh.matrixAutoUpdate = false; mesh.visible = false; root.add(mesh); const t = { mesh, node: null }; pool.push(t); return t;
  }
  function build(nd) {
    const t = tileFor(), g = t.mesh.geometry, r = buildTile(src, nd.level, nd.cx, nd.cz, g.attributes.position.array, g.attributes.normal.array, g.index.array);
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.index.needsUpdate = true;
    g.boundingSphere.center.set(nd.x, (r.lo + r.hi) / 2, nd.z); g.boundingSphere.radius = Math.hypot(nd.half * 1.4143 + 2, (r.hi - r.lo) / 2); g.boundingBox.min.set(nd.x - nd.half, r.lo, nd.z - nd.half); g.boundingBox.max.set(nd.x + nd.half + 2, r.hi, nd.z + nd.half + 2);
    t.mesh.castShadow = nd.level < 2 && r.steep > .004; t.mesh.name = `terrain-${nd.level}-${nd.cx}-${nd.cz}`; t.mesh.visible = false; nd.hi = r.hi; nd.used = stamp; nd.tile = t; t.node = nd;
  }
  let ticks = 0; const queue = [], ready = nd => nd.tile !== null, draw = nd => { nd.used = stamp; nd.tile.mesh.visible = true; }, want = nd => { queue.push(nd); }, k = ctx.quality.tier === 'low' ? .75 : 1;
  const last = new THREE.Vector3(1e9, 0, 0);
  function select() { stamp++; queue.length = 0; for (const t of pool) t.mesh.visible = false; last.copy(camera.position); selectTiles(tree, last.x, last.y, last.z, k, ready, draw, want); }
  const nearest = () => { let b = 0; for (let i = 1; i < queue.length; i++) if (queue[i].level > queue[b].level || queue[i].level === queue[b].level && queue[i].dist < queue[b].dist) b = i; const nd = queue[b]; queue[b] = queue[queue.length - 1]; queue.pop(); return nd; };
  for (const top of tree) { build(top); for (const a of top.kids) { build(a); for (const b of a.kids) build(b); } await ctx.breathe(); } // the coarse levels always stay
  for (let i = 0; i < 6; i++) { select(); if (!queue.length) break; while (queue.length) { build(queue.pop()); await ctx.breathe(); } }

  // ---- beyond the edge: the last real metres mirrored, melting into wooded hills
  {
    const rings = [-1.5, -1, 12, 30, 55, 90, 140, 210, 300, 420, 580, 800, 1100, 1500, 2000, 2700, 3600, 4800], per = 1280, P = [], W = [], I = [], side = per / 4, mir = v => v > half ? 2 * half - v : v < -half ? -2 * half - v : v;
    for (const d of rings) for (let i = 0; i < per; i++) {
      const s = i / side | 0, u = (i % side) / side * 2 - 1, [ex, ez] = s === 0 ? [u, -1] : s === 1 ? [1, u] : s === 2 ? [-u, 1] : [-1, -u], sq = half + d, l = Math.hypot(ex, ez), ro = smooth(600, 4000, d), f = sq * (1 - ro + ro * 1.12 / l), x = ex * f, z = ez * f;
      const dd = Math.max(d, 0), t = smooth(0, 750, dd), wood = smooth(.46, .56, vnoise(x / 430 + 31, z / 430 + 5) * .65 + vnoise(x / 1300, z / 1300 + 40) * .35 + smooth(900, 3500, dd) * .1);
      const m = ctx.ground.terrain(mir(x), mir(z)), near = world.landcover[clamp((mir(z) + half) / cell | 0, 0, n - 1) * n + clamp((mir(x) + half) / cell | 0, 0, n - 1)] === 2 ? 1 : 0, canopy = (near + (wood - near) * smooth(60, 420, dd)) * smooth(6, 40, dd) * (13 + 7 * vnoise(x / 40, z / 40));
      P.push(x, m + (hills(x, z) + smooth(1500, 4800, dd) * 55 - m) * t + canopy - (d < -1.2 ? 16 : d < 0 ? .3 : 0), z); W.push(wood);
    }
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < per; i++) { const a = r * per + i, b = r * per + (i + 1) % per, c = a + per, e = b + per; I.push(a, b, c, b, e, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('wood', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); g.computeVertexNormals(); 
    if (g.attributes.normal.getY(per * 4) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); }
    const mesh = new THREE.Mesh(g, groundMaterial(THREE, U, true)); mesh.name = 'terrain-horizon'; mesh.renderOrder = -9; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; root.add(mesh);
  }
  // for other surfaces that want the same street light: B channel of `soft`, uv = (xz + 2400) / 4800. The ground itself shows it only beyond the road meshes.
  ctx.services.terrain = { soft: U.tAux.value, river: river?.field ?? null, repaired: { road: graded, river: river?.count ?? 0 } };
  return {
    update() {
      const c = camera.position; if (Math.abs(c.x - last.x) + Math.abs(c.y - last.y) + Math.abs(c.z - last.z) > 12) select();
      if (queue.length) { build(nearest()); if (!queue.length || !(++ticks & 7)) select(); }
    },
  };
}

