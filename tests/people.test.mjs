import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js';
import { buildNet, CROSS } from '../src/modules/people/net.js'; import { createSim } from '../src/modules/people/sim.js'; import { KINDS, buildBody, BONE } from '../src/modules/people/body.js'; import { unpose, bakeClips, jointAt, STRIDE } from '../src/modules/people/clips.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), ground = createGround(world), collide = createCollider(world, ground), net = await buildNet(world, ground, collide), { X, Y, Z, tests: T } = net;
const view = (x, z, o = {}) => ({ x, y: ground.height(x, z) + 2, z, fx: x, fz: z, visible: () => true, los: () => true, near: () => true, target: 140, hour: 15, rain: false, rider: null, ...o });

test('walkways stay out of buildings, water and the carriageway', () => {
  let n = 0, bad = { wall: 0, road: 0, water: 0 };
  for (const e of net.edges) { if (e.i % 3) continue; for (const t of [.25, .5, .75]) { const x = X[e.a] + (X[e.b] - X[e.a]) * t, z = Z[e.a] + (Z[e.b] - Z[e.a]) * t, y = Y[e.a] + (Y[e.b] - Y[e.a]) * t; n++; if (T.solid(x, z, y + .5)) bad.wall++; if (!(e.f & CROSS) && T.carriage(x, z, y, -.1)) bad.road++; if (!ground.sample(x, z, y + .5).deck && T.pond(x, z) && T.water(x, z)) bad.water++; } }
  assert.ok(n > 5e4); for (const k in bad) assert.ok(bad[k] / n < .002, `${k}: ${bad[k]} of ${n}`);
});
test('three minutes of crowd in the old town, at the station and in the Pétrusse', () => {
  for (const [x, z] of [[-950, 560], [-640, 1600], [-1150, 860]]) {
    const sim = createSim(net, ground, collide), v = view(x, z); let n = 0, wall = 0, road = 0, cost = 0, moved = 0, jump = 0; const was = new Map();
    for (let i = 0; i < 5400; i++) { const a = performance.now(); sim.step(1 / 30, v); cost += performance.now() - a; if (i % 30 === 0) for (const b of sim.list) { n++; assert.ok(Number.isFinite(b.x + b.y + b.z + b.yaw + b.ph)); if (T.solid(b.x, b.z, b.y + .5)) wall++; if (b.m.e && !(b.m.e.f & CROSS) && T.carriage(b.x, b.z, b.y, -.35)) road++; const w = was.get(b.id); if (w) { const d = Math.hypot(w[0] - b.x, w[1] - b.z); moved += d; if (d > 5) jump++; } was.set(b.id, [b.x, b.z]); } }
    console.log(`  at ${x},${z}: ${sim.list.length} people (target ${sim.stats.target}), wall ${wall}, road ${road} of ${n}, step ${(cost / 5400).toFixed(3)} ms, kinds`, sim.movers.reduce((a, m) => (a[m.kind] = (a[m.kind] ?? 0) + 1, a), {}));
    assert.ok(sim.list.length > 25); assert.ok(wall / n < .004, `inside walls ${wall}/${n}`); assert.ok(road / n < .02, `on the road ${road}/${n}`); assert.ok(moved > 500); assert.equal(jump, 0);
  }
});
test('people step aside for a bicycle', () => {
  const sim = createSim(net, ground, collide), v = view(-950, 560); for (let i = 0; i < 60; i++) sim.step(1 / 30, v);
  let tried = 0, clean = 0; for (const b of sim.list.slice()) { if (b.seat || b.m.e?.lat < 1.2 || tried > 25) continue; const yaw = 1.2, x0 = b.x - Math.sin(yaw) * 14, z0 = b.z - Math.cos(yaw) * 14, r = { x: x0, y: b.y, z: z0, yaw, speed: 6 }; let min = 9; const w = { ...v, rider: r, target: 140 }; for (let i = 0; i < 120; i++) { r.x += Math.sin(yaw) * .2; r.z += Math.cos(yaw) * .2; sim.step(1 / 30, w); min = Math.min(min, Math.hypot(b.x - r.x, b.z - r.z)); } tried++; if (min > .7) clean++; }
  console.log(`  ${clean} of ${tried} got clear`); assert.ok(tried > 5 && clean / tried > .75);
});
test('planted feet do not slide and bodies are well formed', () => {
  for (const [clip, st] of [['walk', .3], ['jog', .15]]) { const D = STRIDE[clip], a = jointAt(clip, .1, BONE.footL, [.088, 0, .115]), b = jointAt(clip, .1 + st - .05, BONE.footL, [.088, 0, .115]); assert.ok(Math.abs((a[2] - b[2]) - D * (st - .05)) < .03, `${clip} slides ${a[2] - b[2] - D * (st - .05)}`); assert.ok(Math.abs(a[1]) < .02 && Math.abs(b[1]) < .06); }
  for (const k of KINDS) for (const lo of [false, true]) { const g = buildBody(k, lo, unpose); assert.ok(!g.position.some(Number.isNaN) && !g.normal.some(Number.isNaN)); assert.ok(g.tris < (lo ? 900 : 5200)); let h = 0; for (let i = 1; i < g.position.length; i += 3) h = Math.max(h, g.position[i]); assert.ok(h > 1.7 && h < 1.95); }
  assert.ok(!bakeClips().data.some(Number.isNaN));
});
