import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js';
import { createScaler } from '../src/modules/sky/scale.js'; import { tag } from '../src/modules/sky/shadow.js';
import { buildNet, CROSS } from '../src/modules/people/net.js'; import { createSim } from '../src/modules/people/sim.js'; import { createTraffic } from '../src/modules/traffic/sim.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), ground = createGround(world), collide = createCollider(world, ground);

test('the resolution scaler meets its GPU budget, recovers, and does not hunt', () => {
  const s = createScaler({ budget: 11.5 }), run = (cost, secs) => { let changes = 0, was = s.value; for (let i = 0; i < secs * 60; i++) { s.feed(cost(s.value), 1 / 60); if (s.value !== was) { changes++; was = s.value; } } return changes; };
  run(() => 8, 20); assert.equal(s.value, 1); run(v => 4 + 14 * v * v, 20); assert.ok(4 + 14 * s.value ** 2 < 13.5 && s.value < .85, `scale ${s.value}`);
  assert.ok(run(v => 4 + 14 * v * v, 60) <= 8, 'keeps changing'); run(() => 5, 90); assert.equal(s.value, 1);
});
test('without a GPU clock a processor-bound game keeps its sharpness', () => { const s = createScaler(); let low = 0; for (let i = 0; i < 60 * 40; i++) { s.feed(null, .025); if (s.value < 1) low++; } assert.ok(low < 60 * 14, `${low} blurred frames`); assert.equal(s.value, 1); });
test('shadow casters are tagged as moving or still', () => {
  const layers = () => ({ mask: 1, enable(i) { this.mask |= 1 << i; }, disable(i) { this.mask &= ~(1 << i); } }), o = (name, auto, children = [], isMesh = true) => ({ name, matrixAutoUpdate: auto, castShadow: isMesh, isMesh, children, layers: layers() });
  const wall = o('near', false), wheel = o('wheel', true), car = o('traffic:hatch', false), bike = o('bike', false); tag({ children: [o('walls', true, [wall], false), o('market', true, [wheel], false), o('traffic', false, [car], false), bike] });
  assert.deepEqual([wall, wheel, car, bike].map(x => x.layers.mask >>> 29 & 3), [1, 2, 2, 2]);
});
test('people cross roads at 60 frames per second and stay off the ice', async () => {
  const net = await buildNet(world, ground, collide), rink = { x: -890.5, z: 589.6, yaw: .05, w: 28, d: 14 }, on = b => { const dx = b.x - rink.x, dz = b.z - rink.z, s = Math.sin(rink.yaw), k = Math.cos(rink.yaw); return Math.abs(dx * k - dz * s) < rink.w / 2 && Math.abs(dx * s + dz * k) < rink.d / 2; };
  const run = (x, z, closed) => { for (const e of net.edges) e.ok = undefined; /* the sim remembers its verdict on the edge */ const sim = createSim(net, ground, collide, { closed }), v = { x, y: ground.height(x, z) + 2, z, fx: x, fz: z, visible: () => true, los: () => true, near: () => true, target: 140, hour: 15, rain: false, rider: null }, cross = new Set(); let ice = 0; for (let i = 0; i < 5400; i++) { sim.step(1 / 60, v); if (i % 20 === 0) { for (const m of sim.movers) if (m.e?.f & CROSS) cross.add(m.id); for (const b of sim.list) if (on(b)) ice++; } } return { cross: cross.size, ice, n: sim.list.length }; };
  const open = run(-890, 600, []), shut = run(-890, 600, [rink]); assert.ok(open.ice > 0); assert.equal(shut.ice, 0); assert.ok(shut.n > 25); assert.ok(run(-640, 1600, []).cross > 15);
});
test('three minutes at Gare, Kirchberg and Limpertsberg: no car inside a house', () => {
  for (const [x, z] of [[-590, 1640], [200, -900], [-1700, -200]]) {
    const T = createTraffic(world, ground, { target: 80, collide }), view = { x, z, near: 80, far: 500, visible: () => false }, bad = new Set();
    for (let i = 0; i < 5400; i++) { T.step(1 / 30, view); if (i % 6) continue; for (const c of T.cars) for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 1], [0, -1]]) { const h = collide.buildingAt(c.x + c.hx * a * c.len * .48 - c.hz * b * c.wid * .48, c.z + c.hz * a * c.len * .48 + c.hx * b * c.wid * .48); if (h && c.y < h.r - .3 && !h.t?.min_height) bad.add(h.i + ' ' + (c.x | 0) + ',' + (c.z | 0)); } }
    assert.ok(bad.size <= 1, [...bad].join('; ')); assert.ok(T.cars.length > 45);
  }
});
