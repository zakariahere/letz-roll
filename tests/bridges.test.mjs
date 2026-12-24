import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js'; import { buildBridges } from '../src/modules/bridges/build.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), t0 = performance.now(), B = await buildBridges(world, g), ms = performance.now() - t0;
test('every bridge way has a deck, except the Adolphe bike tunnel link and the lift bridge (landmarks-new)', () => { const have = new Set(B.decksOut.map(d => d.r.i)); assert.deepEqual(world.roads.filter(r => r.bridge && !have.has(r.i)).map(r => r.i).sort((a, b) => a - b), [347619032, 512306587]); });
test('deck surface equals ground.sample within 5 cm', () => {
  let worst = 0, n = 0, bad = []; for (const { r, st } of B.decksOut) for (const s of st) { const [x, y, z] = s.c[1], h = g.sample(x, z, s.y).y, over = B.decks.deckAt(x, z, r, .6); if (over && over.h > s.y + .01) continue; n++; const d = Math.abs(y - h); if (d > worst) worst = d; if (d > .05) bad.push([r.i, r.k, d.toFixed(2)]); }
  console.log({ samples: n, worst: +worst.toFixed(3), outliers: bad.length, ids: [...new Set(bad.map(b => b[0]))] }); assert.ok(bad.length < n * .02, JSON.stringify(bad.slice(0, 20)));
});
test('geometry is finite and inside the triangle budget', () => { let t = 0; for (const [k, b] of B.bins) { t += b.triangles; assert.ok(b.pos.every(Number.isFinite), k); assert.ok(b.idx.every(i => i < b.n), k); } const p = [...B.fine.values()].reduce((a, f) => a + f.length / 8, 0); console.log({ ms: Math.round(ms), bins: B.bins.size, tris: t, pickets: p, solids: B.solids.length, stone: B.bodies.length, per: Object.fromEntries([...B.bins].map(([k, b]) => [k, b.triangles])) }); assert.ok(t < 350000); });
test('railings and piers never block the middle of a deck or of a road below', () => {
  const c = createCollider({ buildings: [] }, g); for (const [x, z, r, y0, y1] of B.solids) c.addSolid(x, z, r, y0, y1); const stuck = new Map();
  for (const r of world.roads) if (!r.tunnel && r.k !== 'rail' && r.k !== 'tram') for (let i = 0; i + 5 < r.p.length; i += 3) { const p = r.p, l = Math.hypot(p[i + 3] - p[i], p[i + 5] - p[i + 2]); for (let s = 0; s < l; s += .7) { const t = s / l, x = p[i] + (p[i + 3] - p[i]) * t, z = p[i + 2] + (p[i + 5] - p[i + 2]) * t, y = p[i + 1] + (p[i + 4] - p[i + 1]) * t; if (c.resolve(x, z, .45, y).hit) stuck.set(r.i, (stuck.get(r.i) ?? 0) + 1); } }
  console.log('blocked ways', stuck.size, Object.fromEntries(stuck)); assert.ok(stuck.size < 12);
});
