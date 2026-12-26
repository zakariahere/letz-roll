import test from 'node:test'; import assert from 'node:assert/strict';
import { createJump, makePath, stretch, duckAt, besideTram, canBoard, skateAt, CHEESE, LEGEND, G } from '../src/modules/thrills/logic.js';

test('bungee: free fall first, the cord stops the fall near the planned depth, then it settles', () => {
  for (const drop of [30, 55, 64]) {
    const J = createJump(drop); J.step(1); assert.ok(Math.abs(J.s - G / 2) < .3, 'free fall for the first second'); let minV = 0;
    for (let i = 0; i < 60 * 40; i++) { J.step(1 / 60); minV = Math.min(minV, J.v); assert.ok(J.s > -1 && J.s < drop + .5, `never deeper than planned (${J.s.toFixed(1)} of ${drop})`); }
    assert.ok(J.max > drop * .8 && J.max <= drop + .5, `deepest point ${J.max.toFixed(1)} of ${drop}`); assert.ok(minV < -3, 'it bounces back up'); assert.ok(Math.abs(J.s - J.rest) < 1.5 && Math.abs(J.v) < 1, 'and comes to rest on the cord');
  }
  const a = createJump(50), b = createJump(50); a.step(.5); for (let i = 0; i < 30; i++) b.step(.5 / 30); assert.ok(Math.abs(a.s - b.s) < .05, 'the same fall at any frame rate');
});
test('path: positions, headings and stretches', () => {
  const P = makePath([[0, 5, 0], [10, 5, 0], [10, 7, 20]]), o = {}; assert.equal(P.len, 30);
  P.at(5, o); assert.deepEqual([o.x, o.y, o.z, o.tx, o.tz], [5, 5, 0, 1, 0]); P.at(20, o); assert.deepEqual([o.x, o.y, o.z, o.tx, o.tz], [10, 6, 10, 0, 1]); P.at(2, o); assert.equal(o.x, 2); P.at(99, o); assert.equal(o.z, 20); P.at(-4, o); assert.equal(o.x, 0);
  const s = stretch([0, 1, 0, 30, 1, 0, 30, 1, 30], 9, 42, 3); assert.equal(s.length, 12); assert.deepEqual(s[0], [9, 1, 0]); assert.deepEqual(s.at(-1), [30, 1, 12]);
});
test('ducks stay on the course and in the channel, keep moving and differ', () => {
  const L = 600, seen = new Set(); for (let i = 0; i < 200; i++) { const a = duckAt(i, 10, L), s0 = a.s, b = duckAt(i, 11, L, {}); assert.ok(s0 >= 0 && s0 < L && Math.abs(a.off) <= 2.81 && Math.abs(a.bob) <= .05); const d = (b.s - s0 + L) % L; assert.ok(d > 1.2 && d < 2.4, 'drifts 1.25 to 2.35 m/s'); seen.add(Math.round(s0)); }
  assert.ok(seen.size > 120, 'spread along the water');
});
test('tram boarding: beside it, doors open, same level', () => {
  const tr = { back: { x: 0, z: 0 }, front: { x: 0, z: 40 }, y: 10, doors: 1, hidden: false };
  assert.equal(besideTram(tr, 3, 20), 3); assert.equal(besideTram(tr, 0, 45), 5); assert.ok(canBoard(tr, 4, 10.5, 12)); assert.ok(!canBoard(tr, 9, 10, 12)); assert.ok(!canBoard(tr, 4, 30, 12), 'not from a bridge above');
  assert.ok(!canBoard({ ...tr, doors: .2 }, 4, 10, 12)); assert.ok(!canBoard({ ...tr, hidden: true }, 4, 10, 12));
});
test('skating stays inside the boards', () => { const r = { x: 100, z: 50, yaw: .3, w: 28, d: 14 }; for (let a = 0; a < 6.3; a += .1) { const [x, z] = skateAt(r, a), dx = x - r.x, dz = z - r.z, lx = dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw), lz = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw); assert.ok(Math.abs(lx) < r.w / 2 - 1 && Math.abs(lz) < r.d / 2 - 1); } });
test('Kachkéis and legend', () => { assert.ok(CHEESE.hop ** 2 / (2 * G) > 2.5 && CHEESE.hop ** 2 / (2 * G) < 3.2, 'a hop of nearly three metres'); assert.ok(CHEESE.hop < 11, 'landing is below the crash limit'); assert.equal(LEGEND.length, 3); });
