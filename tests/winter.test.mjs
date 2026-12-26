import test from 'node:test'; import assert from 'node:assert/strict';
import { cabinAt, lift, lowest, horseAt, lookYaw, turns, createLog, RIDES, TAU } from '../src/modules/fair/logic.js';
import { createCourier, doors, pickDoor, allowance, coolRate, stars, DROP, NAMES, THANKS } from '../src/modules/courier/logic.js';
import { rng } from '../src/core/util.js';

const W = { x: 10, y: 20, z: -5, yaw: .3, R: 13, n: 18, speed: .1 }, C = { x: 0, y: 2, z: 0, poles: [[3.25, 0], [2.05, 1]], speed: .42 };
test('wheel cabins stay on the rim and come round once per turn', () => {
  for (const t of [0, 7.3, 40]) for (let i = 0; i < W.n; i++) { const p = cabinAt(W, i, t); assert.ok(Math.abs(Math.hypot(p[0] - W.x, p[1] - W.y, p[2] - W.z) - W.R) < 1e-9); }
  const a = cabinAt(W, 3, 5), b = cabinAt(W, 3, 5 + TAU / W.speed); for (let k = 0; k < 3; k++) assert.ok(Math.abs(a[k] - b[k]) < 1e-6);
  assert.ok(Math.abs(turns(W.speed, 5, 5 + TAU / W.speed) - 1) < 1e-9);
});
test('boarding takes the lowest cabin', () => { for (const t of [0, 11, 123.4]) { const i = lowest(W, t); for (let k = 0; k < W.n; k++) assert.ok(lift(W, i, t) <= lift(W, k, t) + 1e-12); assert.ok(lift(W, i, t) < -.93); assert.ok(cabinAt(W, i, t)[1] < W.y - W.R * .93); } });
test('carousel horses keep their radius and bob', () => { for (const t of [0, 3, 9.9]) { const p = horseAt(C, 0, t); assert.ok(Math.abs(Math.hypot(p[0], p[2]) - 3.25) < 1e-9); assert.ok(p[1] >= 2.08 - 1e-9 && p[1] <= 2.48 + 1e-9); } });
test('lookYaw faces the way asked', () => { for (const [dx, dz] of [[0, -1], [1, 0], [-.4, .9]]) { const y = lookYaw(dx, dz), d = Math.hypot(dx, dz); assert.ok(Math.abs(-Math.sin(y) - dx / d) < 1e-9 && Math.abs(-Math.cos(y) - dz / d) < 1e-9); } });
test('ride log counts each ride once and survives a broken save', () => {
  const m = new Map(), store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, L = createLog(store);
  assert.deepEqual(L.take('wheel'), { first: true, n: 1, all: false }); assert.equal(L.take('wheel').first, false); assert.equal(L.take('carousel').all, false); assert.equal(L.take('rink').all, true); assert.equal(createLog(store).n, 3);
  m.set('lr.fair', '{oops'); assert.equal(createLog(store).n, 0); assert.equal(Object.keys(RIDES).length, 3);
});

const roads = []; for (let i = 0; i < 120; i++) { const a = i * .7, r = 120 + i * 9, x = Math.cos(a) * r, z = Math.sin(a) * r; roads.push({ i, k: i % 9 === 0 ? 'footway' : 'residential', name: i % 7 === 0 ? undefined : 'Rue ' + i, bridge: i % 11 === 0, p: [x - 5, i % 5 === 0 ? 40 : 2, z, x, i % 5 === 0 ? 40 : 2, z, x + 5, i % 5 === 0 ? 40 : 2, z] }); }
test('doors are named streets open to bikes, not bridges', () => { const d = doors(roads); assert.ok(d.length > 50); for (const x of d) { const r = roads[x.id]; assert.ok(r.name && r.k === 'residential' && !r.bridge); } });
test('first orders are near and on the same level; later ones are further', () => {
  const d = doors(roads), from = { x: 0, y: 2, z: 0 }, R = rng(3); let near = 0, far = 0;
  for (let n = 0; n < 40; n++) { const a = pickDoor(d, from, 0, R), b = pickDoor(d, from, 8, R); assert.ok(a && b); const ra = Math.hypot(a.x, a.z); assert.ok(ra >= 200 && ra <= 380, 'range ' + ra); assert.ok(Math.abs(a.y - 2) <= 12); assert.ok(a.no >= 1 && a.no <= 58); near += ra; far += Math.hypot(b.x, b.z); }
  assert.ok(far > near * 1.5); assert.notEqual(pickDoor(d, from, 0, R, 'Rue 22').street, 'Rue 22');
});
test('heat: faster and wetter cools quicker, stars follow heat', () => {
  assert.ok(allowance(600) > allowance(200)); const T = allowance(400); assert.ok(coolRate(T, 20) > coolRate(T, 5)); assert.equal(coolRate(T, 5), coolRate(T, 0)); assert.ok(coolRate(T, 5, 'rain') > coolRate(T, 5));
  assert.deepEqual([100, 60, 59, 30, 29, .1, 0].map(stars), [3, 3, 2, 2, 1, 1, 0]); for (const k of [0, 1, 2, 3]) assert.ok(THANKS[k].length); assert.ok(NAMES.length > 10);
  // riding faster still arrives warmer over the same distance
  const left = v => 100 - coolRate(T, v) * (560 / v); assert.ok(left(10) > left(6)); assert.ok(left(22) > left(10)); assert.ok(left(6) > 30 && left(6) < 60);
});
test('a round: pickup, crash, deliver, streak and save', () => {
  let saved = null; const R = rng(5), K = createCourier({ done: 4, stars: 9, best: 2 }, s => { saved = s; }, R), door = { x: 300, y: 2, z: 0, street: 'Rue A', no: 7 };
  assert.equal(K.step(1, { x: 0, y: 0, z: 0, speed: 0 }), null); assert.equal(K.drop(), false);
  const o = K.pickup({ x: 0, y: 2, z: 0 }, door); assert.equal(o.heat, 100); assert.equal(K.pickup({ x: 0, y: 2, z: 0 }, door), null);
  assert.equal(K.step(10, { x: 100, y: 2, z: 0, speed: 8 }), null); const h = o.heat; assert.ok(h < 100 && h > 80); K.drop(); assert.ok(Math.abs(o.heat - (h - DROP)) < 1e-9);
  assert.equal(K.step(.1, { x: 296, y: 2, z: 0, speed: 9 }), null, 'must slow down to hand over'); assert.equal(K.step(.1, { x: 296, y: 30, z: 0, speed: 1 }), null, 'not from a bridge above');
  const e = K.step(.1, { x: 296, y: 2, z: 0, speed: 1 }); assert.equal(e.type, 'delivered'); assert.equal(e.stars, 3); assert.ok(THANKS[3].includes(e.line)); assert.deepEqual(saved, { done: 5, stars: 12, best: 2 }); assert.equal(K.state.streak, 1); assert.equal(K.state.order, null);
  K.pickup({ x: 0, y: 2, z: 0 }, door); let cold = 0; for (let i = 0; i < 400; i++) if (K.step(1, { x: 0, y: 2, z: 0, speed: 0 })?.type === 'cold') cold++; assert.equal(cold, 1);
  const f = K.step(.1, { x: 300, y: 2, z: 0, speed: 0 }); assert.equal(f.stars, 0); assert.equal(K.state.streak, 0); assert.equal(K.state.round, 0);
});
