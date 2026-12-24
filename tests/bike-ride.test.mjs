// Ride-feel regressions found by tools/play/ride.mjs, on simple made-up ground.
import test from 'node:test'; import assert from 'node:assert/strict'; import { createRider } from '../src/modules/bike/physics.js';
const F = 1 / 60, empty = { at: () => [] }, free = { resolve: (x, z) => ({ x, z, hit: false }) };
const ground = (h, cover = 'asphalt') => ({ sample: (x, z) => ({ y: h(x, z), deck: null }), height: h, terrain: h, coverName: () => cover, roadGrid: empty, decks: empty });
const ride = (h, seconds, input = { pedal: 1 }, cover, each) => { const p = createRider({ ground: ground(h, cover), collide: free }); p.place(0, h(0, 0), 0, 0); let high = 0; for (let t = 0; t < seconds; t += F) { p.step(F, input, null); high = Math.max(high, p.y - h(p.x, p.z)); each?.(p, t); } return { p, high }; };
test('a step up never throws the rider into the air', () => {
  for (const step of [.1, .25, .4]) for (const sprint of [0, 1]) { const { high, p } = ride((x, z) => Math.max(0, Math.floor(z / 9)) * step, 14, { pedal: 1, sprint }); assert.ok(p.z > 20, 'gets up'); assert.ok(high < .45, `flew ${high.toFixed(2)} m over ${step} m steps`); }
});
test('the ground decides the surface', () => { assert.equal(ride(() => 0, 1, {}, 'grass').p.surface, 'grass'); assert.equal(ride(() => 0, 1, {}, 'cobble').p.surface, 'cobble'); const a = ride(() => 0, 12, { pedal: 1 }, 'asphalt').p.v, g = ride(() => 0, 12, { pedal: 1 }, 'grass').p.v; assert.ok(g < a - .3, `grass ${g} asphalt ${a}`); });
test('people: slow down, go round, never through', () => {
  for (const sprint of [0, 1]) for (const off of [0, .15, .4]) {
    const p = createRider({ ground: ground(() => 0), collide: free }), man = { x: off, y: 0, z: 40 }; p.place(0, 0, 0, 0); p.people = [man]; let near = 9, stop = 0, worst = 0, pv = 0;
    for (let t = 0; t < 20; t += F) { p.step(F, { pedal: 1, sprint }, null); near = Math.min(near, Math.hypot(p.x - man.x, p.z - man.z)); if (p.v < .2 && t > 1) stop += F; worst = Math.max(worst, pv - p.v); pv = p.v; }
    assert.ok(near > .3, `rode through somebody: ${near.toFixed(2)} m`); assert.ok(p.z > 45, `got past, z ${p.z.toFixed(1)}`); assert.ok(!p.events.some(e => e.type === 'crash'), 'no crash'); assert.ok(worst < 1.6, `soft: lost ${worst.toFixed(2)} m/s in a frame`); assert.ok(stop < 3);
  }
});
test('pedalling after backing up goes forward again at once', () => {
  const { p } = ride(() => 0, 2, { brake: 1 }); assert.ok(p.v < -1, `backs up ${p.v}`); let t = 0; for (; t < 5 && p.v < 1; t += F) p.step(F, { pedal: 1 }, null); assert.ok(t < 1.3, `took ${t.toFixed(1)} s`);
});
test('the rider stops at the water edge and can ride away again', () => {
  const g = ground((x, z) => z > 20 ? -Math.min(2, (z - 20) * .3) : 0), p = createRider({ ground: g, collide: free }); p.water = (x, z) => z > 20 ? 0 : null; let deep = 0;
  for (const yaw of [0, .6, -.6]) { p.place(0, 0, 0, yaw); for (let t = 0; t < 12; t += F) { p.step(F, { pedal: 1, hop: t > 4 && t < 4.1 }, null); if (p.z > 20) deep = Math.max(deep, -p.y); } assert.ok(p.z > 15); } assert.ok(deep < .25, `waded ${deep.toFixed(2)} m deep`);
  p.place(0, 0, 18, 0); for (let t = 0; t < 1.5; t += F) p.step(F, { pedal: 1 }, null); const z = p.z, x = p.x; assert.ok(z < 21); for (let t = 0; t < 3; t += F) p.step(F, { brake: 1 }, null); assert.ok(Math.hypot(p.x - x, p.z - z) > 1, 'backs out');
});
