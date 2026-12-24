// Street furniture: lamps, signals, stops, docks, benches, signs. Layout is pure logic in furniture/layout.js; this file draws it.
// Each mesh is one InstancedMesh for the whole city. Near the camera its instances are re-packed from 64 m cells, so draw calls stay constant.
import * as THREE from 'three';
import { planFurniture, LAMPS } from './furniture/layout.js';
import { signalQuery } from './furniture/signals.js';
import { drawAtlas } from './furniture/atlas.js';
import { buildModels } from './furniture/models.js';
import { surfaceMaterial, haloMaterial, poolMaterial } from './furniture/material.js';

const CELL = 64, WARM = [1, .56, .2], COOL = [1, .78, .5], BLUE = [.25, .5, 1];
const TINT = [1.45, 1, .62]; // the pools multiply a moonlit, bluish ground: push them back to warm
// [mesh name, item type, near m, far m, casts shadow]
const MESHES = [
  ['lantern', 'lantern', 0, 130, 1], ['lanternFar', 'lantern', 130, 620], ['bracket', 'bracket', 0, 260], ['mast', 'mast', 0, 120, 1], ['mastFar', 'mast', 120, 800], ['mastlow', 'mastlow', 0, 110, 1], ['mastlowFar', 'mastlow', 110, 620], ['parklamp', 'parklamp', 0, 120, 1], ['parklampFar', 'parklamp', 120, 600],
  ['signal', 'signal', 0, 260, 1], ['bench', 'bench', 0, 190, 1], ['bin', 'bin', 0, 170], ['bollard', 'bollard', 0, 170], ['hoop', 'hoop', 0, 140], ['bike', 'bike', 0, 130, 1], ['dockbike', 'dockbike', 0, 170, 1], ['dock', 'dock', 0, 190], ['totem', 'totem', 0, 380, 1], ['postbox', 'postbox', 0, 200], ['meter', 'meter', 0, 170], ['charger', 'charger', 0, 170],
  ['igloos', 'igloos', 0, 240, 1], ['igloo', 'igloo', 0, 240], ['infocol', 'infocol', 0, 260, 1], ['infoboard', 'infoboard', 0, 170], ['shelter', 'shelter', 0, 420, 1], ['shelterGlass', 'shelter', 0, 260], ['buspole', 'buspole', 0, 200], ['signsquare', 'signsquare', 0, 200], ['signdisc', 'signdisc', 0, 200], ['signtri', 'signtri', 0, 200], ['plate', 'plate', 0, 170], ['fingerpost', 'fingerpost', 0, 220, 1], ['finger', 'finger', 0, 220],
];
export default async function create(ctx) {
  const { world, ground, collide, quality } = ctx, plan = await planFurniture({ world, ground, collide, claimed: ctx.claimed, density: quality.density, breathe: ctx.breathe });
  for (const s of plan.solids) collide.addSolid(...s);
  const labels = new Map(); for (const list of Object.values(plan.items)) for (const o of list) if (o.label) labels.set(o.label.join('|'), o.label);
  const atlas = drawAtlas(labels, quality.tier === 'low' ? .5 : 1); await ctx.breathe();
  const geo = buildModels(atlas.rect), mat = surfaceMaterial(ctx, atlas.texture), glass = surfaceMaterial(ctx, atlas.texture, { transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide }); await ctx.breathe();
  const root = new THREE.Group(); root.name = 'furniture'; root.matrixAutoUpdate = false; ctx.scene.add(root);

  // --- instance data, bucketed into cells once ---
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const bucket = (list, widths, write) => { const cells = new Map(); for (const o of list) { const k = Math.floor(o.x / CELL) * 1000 + Math.floor(o.z / CELL); (cells.get(k) ?? cells.set(k, []).get(k)).push(o); } return [...cells.values()].map(a => { const c = { x: (Math.floor(a[0].x / CELL) + .5) * CELL, z: (Math.floor(a[0].z / CELL) + .5) * CELL, y: a.reduce((s, o) => s + o.y, 0) / a.length, n: a.length, data: widths.map(w => new Float32Array(w * a.length)) }; a.forEach((o, i) => write(o, i, c.data)); return c; }); };
  const cellsOf = {};
  for (const [type, list] of Object.entries(plan.items)) { const extra = list.some(o => o.inst || o.label || o.sign);
    cellsOf[type] = bucket(list, extra ? [16, 4] : [16], (o, i, d) => { q.setFromEuler(e.set(-(o.pitch ?? 0), o.yaw, o.roll ?? 0)); m4.compose(p.set(o.x, o.y, o.z), q, one).toArray(d[0], i * 16); if (extra) d[1].set(o.inst ?? atlas.rect(o.sign ?? o.label.join('|')) ?? atlas.rect('white'), i * 4); }); }
  await ctx.breathe();
  const streams = [], scale = Math.max(.6, quality.view / 1500);
  const attr = (n, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); return a; };
  for (const [name, type, near, far, cast] of MESHES) { const cells = cellsOf[type]; if (!cells) continue; const total = plan.items[type].length, g = geo[name], mesh = new THREE.InstancedMesh(g, name === 'shelterGlass' ? glass : mat, 0); mesh.name = 'furniture:' + name; mesh.instanceMatrix = attr(total, 16); const attrs = [mesh.instanceMatrix]; if (cells[0].data[1]) { const a = attr(total, 4); g.setAttribute('aInst', a); attrs.push(a); }
    mesh.frustumCulled = false; mesh.castShadow = !!cast && quality.shadow > 0; mesh.receiveShadow = name !== 'shelterGlass'; mesh.matrixAutoUpdate = false; mesh.visible = false; root.add(mesh); streams.push({ cells, attrs, near: near * scale, far: far * scale, set: n => { mesh.count = n; mesh.visible = n > 0; } }); }

  // --- light pools ---
  const pg = new THREE.InstancedBufferGeometry(), grid = [], tri = []; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { grid.push(c, 0, r); if (r < 3 && c < 3) { const a = r * 4 + c; tri.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } } pg.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3)); pg.setIndex(tri);
  const pn = plan.lights.length, poolCells = bucket(plan.lights, [4, 3, 4, 4, 4, 4], (o, i, d) => { d[0].set([o.x, o.z, o.r, (o.k ?? 1) * .42], i * 4); d[1].set(WARM.map((v, j) => (v * o.warm + COOL[j] * (1 - o.warm)) * TINT[j]), i * 3); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const h = ground.height(o.x + (c / 3 - .5) * 2 * o.r, o.z + (r / 3 - .5) * 2 * o.r, o.floor + 1.2); d[2 + r][i * 4 + c] = Math.max(o.floor - 1.6, Math.min(o.floor + 1.2, h)); } }); await ctx.breathe();
  const pa = [attr(pn, 4), attr(pn, 3), attr(pn, 4), attr(pn, 4), attr(pn, 4), attr(pn, 4)];['iSpot', 'iCol', 'iH0', 'iH1', 'iH2', 'iH3'].forEach((n, i) => pg.setAttribute(n, pa[i])); pg.instanceCount = 0;
  const pools = new THREE.Mesh(pg, poolMaterial(ctx)); pools.name = 'furniture:pools'; pools.frustumCulled = false; pools.renderOrder = 3; pools.visible = false; root.add(pools); let poolCount = 0; streams.push({ cells: poolCells, attrs: pa, near: 0, far: 400, night: true, set: n => { pg.instanceCount = poolCount = n; } });

  // --- halos: signals first (always on), then every lamp in the city (night only) ---
  const H = [], LENS = [[3.02, 3, [1, .08, .03]], [2.74, 4, [1, .5, .02]], [2.46, 5, [.05, 1, .5]]];
  for (const s of plan.items.signal ?? []) for (const [y, mode, c] of LENS) H.push([s.x + Math.sin(s.yaw) * .3, s.y + y, s.z + Math.cos(s.yaw) * .3, .75, ...c, mode, s.inst[0]]); const nSignals = H.length;
  for (const l of plan.lights) if (LAMPS[l.type]) { const w = l.warm; H.push([l.x, l.y - (l.type.startsWith('mast') ? .04 : 0), l.z, l.type.startsWith('mast') ? 1.8 : 1.5, ...WARM.map((v, j) => (v * w + COOL[j] * (1 - w)) * .8), 0, 0]); }
  for (const g of plan.glows) H.push([g.x, g.y, g.z, g.size, ...(g.warm < 0 ? BLUE : COOL).map(v => v * g.k), 0, 0]);
  const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]); const ha = [4, 4, 1].map(w => new Float32Array(H.length * w)); H.forEach((h, i) => { ha[0].set(h.slice(0, 4), i * 4); ha[1].set(h.slice(4, 8), i * 4); ha[2][i] = h[8]; });['iPos', 'iCol', 'iPh'].forEach((n, i) => hg.setAttribute(n, new THREE.InstancedBufferAttribute(ha[i], [4, 4, 1][i]))); hg.instanceCount = nSignals;
  const halos = new THREE.Mesh(hg, haloMaterial(ctx)); halos.name = 'furniture:halos'; halos.frustumCulled = false; halos.renderOrder = 6; root.add(halos);

  // --- services ---
  const sig = signalQuery(plan.signals, () => ctx.uniforms.uTime.value, (x, z) => ground.nearestRoad(x, z, 14, r => /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)/.test(r.k))?.yaw);
  // `benches` is live and holds only those within 170 m of the camera, because people pick a seat from it at random; `allBenches` is the whole city
  const allBenches = (plan.items.bench ?? []).map(({ x, y, z, yaw }) => ({ x, y, z, yaw })), benches = [], nearBenches = c => { benches.length = 0; for (const b of allBenches) if ((b.x - c.x) ** 2 + (b.z - c.z) ** 2 < 28900) benches.push(b); };
  ctx.services.furniture = { benches, allBenches, posts: Object.entries(plan.items).flatMap(([k, l]) => /^(plate|bracket|finger|bike|dockbike)$/.test(k) ? [] : l.map(({ x, z }) => ({ x, z }))), docks: plan.docks, signalState: sig.signalState, walkSignal: sig.walkSignal, junctionAt: sig.junctionAt, junctions: plan.signals.junctions, signals: plan.signals.heads, counts: Object.fromEntries(Object.entries(plan.items).map(([k, v]) => [k, v.length])), skippedLabels: atlas.skipped, atlas: atlas.canvas };

  // --- re-pack instances when the camera has moved ---
  const last = new THREE.Vector3(1e9, 0, 0); let cursor = streams.length;
  const pack = s => { const c = last; let n = 0; for (let i = 0; i < s.cells.length; i++) { const k = s.cells[i], dx = k.x - c.x, dz = k.z - c.z, dy = k.y - c.y, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < s.near || d >= s.far) continue; for (let j = 0; j < s.attrs.length; j++) s.attrs[j].array.set(k.data[j], n * s.attrs[j].itemSize); n += k.n; } s.set(n); if (n) for (const a of s.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };
  return { update() {
    const c = ctx.camera.position, moved = c.distanceToSquared(last), dark = ctx.env.night > .08; pools.visible = dark && poolCount > 0; hg.instanceCount = dark ? H.length : nSignals;
    if (cursor >= streams.length && moved > 144) { last.copy(c); nearBenches(c); if (moved > 1e4) { for (const s of streams) pack(s); } else cursor = 0; }
    // Spread a normal refresh over a few frames; near/far pairs sit next to each other so they swap together.
    for (let k = 0; k < 9 && cursor < streams.length; k++) pack(streams[cursor++]);
  } };
}
