// Fireworks, free rides and the flow score: the rules, without a browser.
import test from 'node:test'; import assert from 'node:assert/strict';
import { createShow, inShow, progress, shell, sparks, KINDS, PALETTE, DECK } from '../src/modules/fireworks/show.js';
import { LIFTS, endsOf, endNear, prompt, createLog, yawTo } from '../src/modules/lifts/logic.js';
import { createFlow, gap, loadBest, KEEP, MAXMULT } from '../src/modules/flow/score.js';
import { rng } from '../src/core/util.js';

test('the show runs from 22:00 to 23:00 and is the same every night', () => {
  assert.ok(!inShow(21.99) && inShow(22) && inShow(22.99) && !inShow(23)); assert.equal(progress(22.5), .5);
  const run = () => { const s = createShow(), all = []; for (let t = 0; t < 60; t += 1 / 30) all.push(...s.step(1 / 30, t / 60)); return all; };
  const a = run(), b = run(); assert.deepEqual(a, b); assert.ok(a.length > 70 && a.length < 260, `shells: ${a.length}`);
  const early = a.filter((_, i) => i < 10), s = createShow(); let calm = 0, wild = 0; for (let t = 0; t < 10; t += 1 / 30) { calm += s.step(1 / 30, .4).length; } for (let t = 0; t < 10; t += 1 / 30) wild += s.step(1 / 30, .9).length; assert.ok(wild > calm * 1.5, `finale ${wild} vs ${calm}`); assert.ok(early.length);
});
test('shells leave the bridge deck, burst high above it and stay finite', () => {
  const R = rng(5), buf = new Float32Array(400 * 9), seen = new Set();
  for (let i = 0; i < 300; i++) {
    const s = shell(R, { finale: i % 3 === 0 }); seen.add(s.kind); assert.ok(KINDS.includes(s.kind) && PALETTE[s.color]);
    assert.ok(s.from[0] >= DECK[0][0] - 1 && s.from[0] <= DECK[1][0] + 1); assert.ok(s.to[1] - s.from[1] > 100 && s.to[1] - s.from[1] < 250); assert.ok(s.rise > 1 && s.rise < 3);
    const n = sparks(s, buf); assert.ok(n > 100 && n <= 400, `${s.kind}: ${n}`); for (let k = 0; k < n * 9; k++) assert.ok(Number.isFinite(buf[k])); for (let k = 0; k < n; k++) assert.ok(buf[k * 9 + 3] > .3 && buf[k * 9 + 3] < 6);
  }
  assert.equal(seen.size, KINDS.length);
  const own = shell(R, { from: [10, 20, 30] }); assert.deepEqual(own.from, [10, 20, 30]); assert.ok(own.to[1] > 120);
});
test('lift ends pair up, and only the door on your own level answers', () => {
  const ends = endsOf(); assert.equal(ends.length, LIFTS.length * 2);
  for (const e of ends) { const o = ends[e.to]; assert.equal(o.lift, e.lift); assert.notEqual(o.up, e.up); assert.ok(Math.abs(o.y - e.y) > 40, e.lift.id); assert.match(prompt(e), e.up ? / up to / : / down to /); }
  const low = ends.find(e => e.lift.id === 'pfaff' && e.up), top = ends[low.to];
  assert.equal(endNear(ends, low.x + 3, low.y, low.z), low); assert.equal(endNear(ends, low.x + 3, low.y + 30, low.z), null); assert.equal(endNear(ends, low.x + 30, low.y, low.z), null); assert.equal(endNear(ends, top.x, top.y + 1, top.z - 2), top);
  assert.equal(endsOf(LIFTS, e => e === LIFTS[0].top ? null : { x: 0, y: e.at[1], z: 0, yaw: 0 }).length, 4);
  assert.ok(Math.abs(yawTo(0, 0, 0, 5)) < 1e-9 && Math.abs(yawTo(0, 0, 5, 0) - Math.PI / 2) < 1e-9);
});
test('free rides are counted once each and survive a reload', () => {
  const mem = new Map(), store = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }, log = createLog(store);
  assert.deepEqual(log.take('pfaff'), { first: true, n: 1, total: 3, all: false }); assert.equal(log.take('pfaff').first, false); log.take('grund');
  const again = createLog(store); assert.deepEqual(again.take('funi'), { first: true, n: 3, total: 3, all: true }); assert.equal(again.take('funi').all, false);
  mem.set('lr.lifts', '{broken'); assert.equal(createLog(store).seen.length, 0);
});
test('flow: tricks chain, calm riding banks the line, a crash loses it', () => {
  let saved = null; const F = createFlow({ best: 0, total: 0 }, s => { saved = s; }), base = { riding: true, grounded: true, speed: 6, stairs: false, near: 99, crashed: false }, ev = [];
  const run = (sec, s) => { for (let t = 0; t < sec; t += 1 / 60) ev.push(...F.step(1 / 60, { ...base, ...s })); };
  run(.3, { grounded: false }); run(.1, {}); assert.equal(ev.length, 0, 'a bump is not a trick');
  run(.9, { grounded: false }); run(.1, {}); assert.equal(ev.length, 1); assert.match(ev[0].label, /^Air 0\.9/); assert.equal(ev[0].mult, 1); const first = ev[0].points; assert.ok(first >= 100 && first % 10 === 0);
  run(.5, { near: .8, speed: 8 }); assert.equal(ev.filter(e => e.label === 'Close shave').length, 1, 'one car, one bonus'); assert.equal(F.state.mult, 2);
  run(KEEP + .1, {}); const bank = ev.at(-1); assert.equal(bank.type, 'bank'); assert.equal(bank.points, (first + 80) * 2); assert.ok(bank.best); assert.deepEqual(saved, { best: bank.points, total: bank.points }); assert.equal(F.state.line, 0);
  ev.length = 0; run(1.6, { grounded: false }); run(.1, {}); assert.match(ev[0].label, /^Huge air/); F.step(1 / 60, { ...base, crashed: true }); assert.equal(F.state.line, 0); assert.equal(F.state.total, bank.points, 'nothing banked after a crash');
});
test('flow: speed steps pay once per line, stairs pay per stretch, the multiplier is capped', () => {
  const F = createFlow(), ev = [], base = { riding: true, grounded: true, speed: 0, stairs: false, near: 99, crashed: false };
  const run = (sec, s) => { for (let t = 0; t < sec; t += 1 / 60) ev.push(...F.step(1 / 60, { ...base, ...s })); };
  run(2, { speed: 50 / 3.6 }); assert.equal(ev.length, 1); run(1, { speed: 70 / 3.6 }); assert.deepEqual(ev.map(e => e.points), [50, 120, 250]);
  run(4, { speed: 5, stairs: true }); const stairs = ev.filter(e => e.label === 'Stair rattle').length; assert.ok(stairs >= 2 && stairs <= 3, `stairs ${stairs}`); assert.equal(F.state.mult, MAXMULT);
  run(1, { speed: 1, stairs: true }); assert.equal(ev.filter(e => e.label === 'Stair rattle').length, stairs, 'walking pace does not count');
  ev.length = 0; F.step(1 / 60, { ...base, riding: false }); assert.equal(F.state.line, 0, 'leaving the bike banks the line');
  assert.deepEqual(loadBest({ getItem: () => '{"best":"x"}' }), { best: 0, total: 0 }); assert.deepEqual(loadBest({ getItem: () => '{"best":40,"total":90}' }), { best: 40, total: 90 });
});
test('gap measures to the side of a turned vehicle', () => {
  const car = { x: 0, z: 0, yaw: 0, len: 4, wid: 2 }; assert.equal(gap(0, 0, car), 0); assert.ok(Math.abs(gap(2, 0, car) - 1) < 1e-9); assert.ok(Math.abs(gap(0, 3, car) - 1) < 1e-9);
  assert.ok(Math.abs(gap(3, 0, { ...car, yaw: Math.PI / 2 }) - 1) < 1e-9);
});
test('flow: an engine earns no speed bonus, but air still counts', () => {
  const F = createFlow(), ev = [], base = { riding: true, motor: true, grounded: true, speed: 25, stairs: false, near: 99, crashed: false };
  for (let t = 0; t < 2; t += 1 / 60) ev.push(...F.step(1 / 60, base)); assert.equal(ev.length, 0);
  for (let t = 0; t < 1; t += 1 / 60) ev.push(...F.step(1 / 60, { ...base, grounded: false })); ev.push(...F.step(1 / 60, base)); assert.match(ev[0].label, /^Air 1\.0/);
});
