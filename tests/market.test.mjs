import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js';
import { layout, strings, bridgePosts, rectDist } from '../src/modules/market/layout.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), c = createCollider(world, g), L = layout(world, g, c), S = strings(world, g, c), P = bridgePosts(world);
if (process.env.DUMP) { const e = []; for (const s of L.squares) { console.log(s.id, s.chalets.length, 'chalets', s.tables.length, 'tables; dropped', JSON.stringify(s.dropped)); e.push(...s.chalets, ...s.tables.map(t => ({ ...t, w: .7, d: .7 }))); if (s.rink) e.push(s.rink); } e.push(...L.solids, ...S); await fs.writeFile(process.env.DUMP, JSON.stringify(e)); const by = {}; for (const s of S) by[s.style] = (by[s.style] ?? 0) + 1; console.log(by, P.length, P.slice(0, 6)); }
test('each square keeps a good number of chalets and none overlaps another or a trunk', () => {
  for (const s of L.squares) { assert.ok(s.chalets.length >= 12, `${s.id} ${s.chalets.length}`); for (const a of s.chalets) { for (const b of s.chalets) if (a !== b) for (const u of [-.5, 0, .5]) assert.ok(rectDist(a, a.w, a.d, b.x + Math.cos(b.yaw) * b.w * u, b.z - Math.sin(b.yaw) * b.w * u) > .2); for (const t of s.trunks) assert.ok(rectDist(a, a.w, a.d, t[0], t[1]) > .4); } }
});
// Flood fill a 1.5 m circle (a 3 m lane) over each square: all its gates must reach each other.
const gates = { armes: [[-1027, 503], [-962.5, 520], [-1016, 553], [-966, 503], [-990, 550], [-978, 517.5]], constitution: [[-1036, 740], [-1010, 727.5], [-980, 722], [-952, 731], [-988, 762.5], [-1015, 763.5], [-960, 750.5]], guillaume: [[-936, 600], [-850, 565], [-835, 603], [-900, 607], [-846, 600], [-890, 579.6]] };
const trunks = []; for (let i = 0; i < world.trees.length; i += 4) trunks.push([world.trees[i] / 10, world.trees[i + 1] / 10]);
for (const s of L.squares) test(`3 m lanes run through ${s.id}`, () => {
  const R = 60, st = .5, N = 2 * R / st, near = t => Math.hypot(t[0] - s.x, t[1] - s.z) < 90, tr = trunks.filter(near), so = L.solids.filter(o => Math.hypot(o.x - s.x, o.z - s.z) < 90), key = (x, z) => Math.round((z - s.z + R) / st) * N + Math.round((x - s.x + R) / st);
  const free = (x, z) => Math.hypot(x - s.x, z - s.z) < R && so.every(o => Math.hypot(o.x - x, o.z - z) > o.r + 1.5) && tr.every(t => Math.hypot(t[0] - x, t[1] - z) > 1.75) && ![0, 1, 2, 3, 4, 5, 6, 7].some(i => c.buildingAt(x + Math.cos(i * .785) * 1.5, z + Math.sin(i * .785) * 1.5));
  const G = gates[s.id], snap = ([x, z]) => [Math.round((x - s.x + R) / st) * st + s.x - R, Math.round((z - s.z + R) / st) * st + s.z - R], q = [snap(G[0])], seen = new Set([key(...q[0])]); assert.ok(free(...q[0]), 'first gate is blocked');
  while (q.length) { const [x, z] = q.pop(); for (const [a, b] of [[st, 0], [-st, 0], [0, st], [0, -st]]) { const k = key(x + a, z + b); if (!seen.has(k) && free(x + a, z + b)) { seen.add(k); q.push([x + a, z + b]); } } }
  for (const p of G) assert.ok(seen.has(key(...snap(p))), `${p} cannot be reached with a 3 m wide lane`);
});
test('street strings hang clear of traffic and touch walls on both sides', () => { assert.ok(S.length > 50); for (const s of S) { assert.ok(s.y - s.g >= 4.6); assert.ok(Math.hypot(s.x1 - s.x0, s.z1 - s.z0) < 49); } });
test('bridge posts stand clear of the lanes, high above the valley', () => { assert.ok(P.length >= 12); assert.equal(new Set(P.map(p => p.o.toFixed(2))).size, 2); for (const p of P) { for (const r of world.roads) if (/primary|tram/.test(r.k) && r.bridge) for (let i = 0; i + 5 < r.p.length; i += 3) assert.ok(g.project({ x0: r.p[i], z0: r.p[i + 2], x1: r.p[i + 3], z1: r.p[i + 5] }, p.x, p.z).d > r.w / 2, JSON.stringify(p)); } assert.ok(P.some(p => p.y - g.terrain(p.x, p.z) > 25)); });
