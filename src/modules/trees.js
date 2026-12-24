// ~78,000 measured trees in winter dress: near meshes, reduced mid meshes and baked far impostors, cross-faded by dithering, plus undergrowth.
import * as THREE from 'three';
import { clamp, damp } from '../core/util.js';
import { SPECIES, grow, frame } from './trees/grow.js';
import { buildAtlas } from './trees/atlas.js';
import { bakeImpostors } from './trees/impostor.js';
import { makeMaterials, makeFar } from './trees/material.js';
import { placeTrees } from './trees/place.js';
import { createUndergrowth } from './trees/undergrowth.js';

const CELL = 32, CHUNK = 480;
export default async function create(ctx) {
  const { scene, quality, world, ground, collide, camera } = ctx, tier = quality.tier, time = {}, clock = () => performance.now(); let t0 = clock(); const lap = k => { time[k] = Math.round(clock() - t0); t0 = clock(); };
  const lim = { low: { near: 26, mid: 80, tn: 60e3, tm: 70e3, imp: 128 }, medium: { near: 48, mid: 150, tn: 130e3, tm: 170e3, imp: 192 }, high: { near: 62, mid: 210, tn: 260e3, tm: 320e3, imp: 256 } }[tier] ?? {};
  const atlas = buildAtlas(tier === 'low' ? 1024 : 2048); lap('atlas'); await ctx.breathe();
  const mats = makeMaterials(ctx, atlas);
  /** Geometry with room for `cap` streamed instances. */
  const toGeo = (m, cap) => {
    const g = new THREE.InstancedBufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(m.pos, 3)); g.setAttribute('normal', f(m.nor, 3)); g.setAttribute('aUv', f(m.uv, 2)); g.setAttribute('color', f(m.col, 3)); g.setAttribute('aMisc', f(m.misc, 3)); g.setIndex(m.idx);
    if (cap) { const P = new Float32Array(cap * 4), D = new Float32Array(cap * 4); for (const [k, a] of [['iPos', P], ['iDat', D]]) { const at = new THREE.InstancedBufferAttribute(a, 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, at); } g.userData = { P, D, cap }; g.instanceCount = 0; }
    return g;
  };
  const NS = SPECIES.length, near = [], mid = [], frames = [], tN = [], tM = [], tops = []; const group = new THREE.Group(); group.name = 'trees'; scene.add(group);
  for (const S of SPECIES) {
    const a = grow(S, 0), b = grow(S, 1), fr = frame(a); frames.push(fr); tops.push(fr.top); tN.push(a.tris); tM.push(b.tris);
    for (const [m, list, mat, cap] of [[a, near, mats.near, 160], [b, mid, mats.mid, 900]]) { const me = new THREE.Mesh(toGeo(m, cap), mat); me.frustumCulled = false; me.matrixAutoUpdate = false; me.visible = false; me.receiveShadow = true; if (list === near) { me.castShadow = quality.shadow > 0; me.customDepthMaterial = mats.depth; } group.add(me); list.push(me); }
    await ctx.breathe();
  }
  lap('grow');
  const imp = bakeImpostors(ctx.renderer, near.map(m => m.geometry), frames, atlas, lim.imp); lap('bake'); await ctx.breathe();
  const T = await placeTrees(world, ground, collide, ctx.breathe); lap('place'); for (let i = 0; i < T.n; i++) { const o = T.src[i] * 4; world.trees[o] = Math.round(T.pos[i * 4] * 10); world.trees[o + 1] = Math.round(T.pos[i * 4 + 2] * 10); } // later modules keep huts and lamps clear of where the trunks really stand
  // Order everything by far chunk, then by streaming cell, so both can use plain ranges.
  const N = T.n, half = world.meta.half, nc = Math.ceil(half * 2 / CELL), start = new Uint32Array(nc * nc + 1), cellOf = i => clamp((T.pos[i * 4 + 2] + half) / CELL | 0, 0, nc - 1) * nc + clamp((T.pos[i * 4] + half) / CELL | 0, 0, nc - 1);
  const P = new Float32Array(N * 4), D = new Float32Array(N * 4), S8 = new Uint8Array(N); for (let i = 0; i < N; i++) start[cellOf(i) + 1]++; for (let c = 0; c < nc * nc; c++) start[c + 1] += start[c];
  { const at = start.slice(); for (let i = 0; i < N; i++) { const o = at[cellOf(i)]++; P.set(T.pos.subarray(i * 4, i * 4 + 4), o * 4); D.set(T.dat.subarray(i * 4, i * 4 + 4), o * 4); const s = S8[o] = T.sp[i], h = T.pos[i * 4 + 3]; P[o * 4 + 3] = h / tops[s]; if (T.near[i]) { const x = T.pos[i * 4], y = T.pos[i * 4 + 1], z = T.pos[i * 4 + 2], r = SPECIES[s].kind === 'multi' ? .25 : Math.max(.12, SPECIES[s].rT * 1.1 * P[o * 4 + 3]); collide.addSolid(x, z, r, y - 1, y + Math.max(2.5, h * .8)); } } }
  await ctx.breathe();
  const far = makeFar(ctx, mats.U, imp), quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), ids = Array.from({ length: N }, (_, i) => i), pA = new THREE.BufferAttribute(quad, 3), nA = new THREE.BufferAttribute(new Float32Array(12), 3), iA = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1), chunks = [];
  ctx.chunk(ids, CHUNK, i => [P[i * 4], P[i * 4 + 2]], (it, cx, cz) => {
    const n = it.length, p = new Float32Array(n * 4), d = new Float32Array(n * 4), s = new Float32Array(n); let y0 = 1e9, y1 = -1e9;
    it.forEach((i, k) => { for (let q = 0; q < 4; q++) { p[k * 4 + q] = P[i * 4 + q]; d[k * 4 + q] = D[i * 4 + q]; } s[k] = S8[i]; y0 = Math.min(y0, P[i * 4 + 1]); y1 = Math.max(y1, P[i * 4 + 1] + 36); });
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', pA); g.setAttribute('normal', nA); g.setIndex(iA); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iDat', new THREE.InstancedBufferAttribute(d, 4)); g.setAttribute('iSp', new THREE.InstancedBufferAttribute(s, 1)); g.instanceCount = n;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, (y0 + y1) / 2, cz), Math.hypot(CHUNK * .71 + 8, (y1 - y0) / 2)); const m = new THREE.Mesh(g, far); m.receiveShadow = false; group.add(m); chunks.push(m); if (tier === 'low') ctx.lod(m, cx, cz, CHUNK * .71, quality.view * 2.6); else { m.matrixAutoUpdate = false; }
  });
  lap('chunks');
  const under = createUndergrowth(ctx, mats, toGeo);

  // Streaming: gather trees around the camera, pick the largest radii that fit the triangle budget, upload.
  const uR = mats.U.uR.value, BINS = 64, binW = lim.mid / BINS, hN = new Float32Array(BINS + 1), hM = new Float32Array(BINS + 1), cN = new Uint16Array(NS), cM = new Uint16Array(NS), last = new THREE.Vector3(1e9, 0, 0); let rN = lim.near, rM = lim.mid, first = true;
  uR.set(rN, rM, 5, 14); const SLACK = 4;
  function refill(c) {
    hN.fill(0); hM.fill(0); const R = lim.mid + SLACK, i0 = clamp((c.x - R + half) / CELL | 0, 0, nc - 1), i1 = clamp((c.x + R + half) / CELL | 0, 0, nc - 1), j0 = clamp((c.z - R + half) / CELL | 0, 0, nc - 1), j1 = clamp((c.z + R + half) / CELL | 0, 0, nc - 1);
    const dist = i => { const dx = P[i] - c.x, dy = P[i + 1] + 3 - c.y, dz = P[i + 2] - c.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); };
    for (let j = j0; j <= j1; j++) for (let k = start[j * nc + i0]; k < start[j * nc + i1 + 1]; k++) { const d = dist(k * 4); if (d < lim.mid) { const b = d / binW | 0; hN[b] += tN[S8[k]]; hM[b] += tM[S8[k]]; } }
    let a = 0, b = 0; rN = lim.near; rM = lim.mid; for (let q = 0; q < BINS; q++) { a += hN[q]; if (a > lim.tn) { rN = Math.min(rN, q * binW); break; } } for (let q = 0; q < BINS; q++) { b += hM[q]; if (b > lim.tm) { rM = q * binW; break; } } rN = Math.max(rN, 16); rM = Math.max(rM, rN + 26);
    if (first) { uR.x = rN; uR.y = rM; first = false; }
    const fN = Math.max(uR.x, rN) + SLACK, fM = Math.max(uR.y, rM) + SLACK, iM = Math.min(uR.x, rN) - uR.z - SLACK; cN.fill(0); cM.fill(0);
    for (let j = j0; j <= j1; j++) for (let k = start[j * nc + i0]; k < start[j * nc + i1 + 1]; k++) { const d = dist(k * 4), s = S8[k]; if (d > fM) continue; for (let L = d < fN ? 0 : 1; L < 2; L++) { if (L && d < iM) break; const g = (L ? mid : near)[s].geometry.userData, cc = L ? cM : cN; if (cc[s] >= g.cap) continue; const o = cc[s]++ * 4, q = k * 4; g.P[o] = P[q]; g.P[o + 1] = P[q + 1]; g.P[o + 2] = P[q + 2]; g.P[o + 3] = P[q + 3]; g.D[o] = D[q]; g.D[o + 1] = D[q + 1]; g.D[o + 2] = D[q + 2]; g.D[o + 3] = D[q + 3]; } }
    for (let s = 0; s < NS; s++) for (let L = 0; L < 2; L++) { const m = (L ? mid : near)[s], n = (L ? cM : cN)[s], g = m.geometry; g.instanceCount = n; m.visible = n > 0; if (!n) continue; const x = g.attributes.iPos, y = g.attributes.iDat; x.clearUpdateRanges(); x.addUpdateRange(0, n * 4); x.needsUpdate = true; y.clearUpdateRanges(); y.addUpdateRange(0, n * 4); y.needsUpdate = true; }
  }
  const api = ctx.services.trees = { count: N, dropped: T.dropped, time, group, under, mats, imp, atlas, radii: uR, near, mid, frozen: false, stats: () => ({ time, dropped: T.dropped, N, near: [...cN], mid: [...cM], rN: uR.x, rM: uR.y, tn: cN.reduce((a, n, i) => a + n * tN[i], 0), tm: cM.reduce((a, n, i) => a + n * tM[i], 0), under: under.meshes.map(m => m.geometry.instanceCount), chunks: chunks.length }) };
  return { update(dt) {
    const c = camera.position; mats.U.uCam.value.copy(c); if (api.frozen) return; if (c.distanceToSquared(last) > SLACK * SLACK * .6) { if (c.distanceToSquared(last) > 6400) first = true; last.copy(c); refill(c); }
    uR.x = damp(uR.x, rN, 3, dt); uR.y = damp(uR.y, rM, 3, dt); under.update(c, c.y - ground.terrain(c.x, c.z));
  } };
}
