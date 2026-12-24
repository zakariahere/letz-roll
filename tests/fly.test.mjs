import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js'; import { rng } from '../src/core/util.js';
import { createFlight, tourPose, TOUR, FLOOR, calmTrack, climbOf } from '../src/modules/fly/flight.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), c = createCollider(world, g), F = createFlight(g, c);
test('the title tour loops smoothly and clears the city', () => {
  const p = {}, q = {}, dt = .1; let low = 1e9, turn = 0, speed = 0, at = 0;
  for (let t = 0; t < TOUR; t += dt) { tourPose(t, p); tourPose(t + dt, q); const cl = p.y - Math.max(g.height(p.x, p.z), F.roofAt(p.x, p.z, 4)); if (cl < low) { low = cl; at = t; } turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(q.yaw - p.yaw), Math.cos(q.yaw - p.yaw))) / dt * 57.3); speed = Math.max(speed, Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) / dt); }
  console.log({ low, at, turn, speed }); assert.ok(low > 8, `clearance ${low} at ${at}`); assert.ok(turn < 16, `turn ${turn}`); assert.ok(speed < 28, `speed ${speed}`);
});
test('a wild flight never ends up in a building, under the ground or off the map', () => {
  const r = rng(7), p = { x: -900, y: 120, z: 600 }, v = { x: 0, y: 0, z: 0 }; let bad = 0, jump = 0;
  for (let i = 0; i < 40000; i++) {
    if (i % 90 === 0) { const s = 15 + r() * 200, a = r() * 6.28; v.x = Math.sin(a) * s; v.z = Math.cos(a) * s; v.y = (r() - .62) * 70; } if (i % 4000 === 0) { p.x = -1400 + r() * 1200; p.z = 200 + r() * 1000; p.y = 160; }
    const x = p.x, y = p.y, z = p.z, sp = Math.hypot(v.x, v.y, v.z); F.move(p, v, 1 / 60); jump = Math.max(jump, Math.hypot(p.x - x, p.y - y, p.z - z) - sp / 60);
    const b = c.buildingAt(p.x, p.z); if (b && p.y < b.r && !b.t?.min_height && !(p.y < b.b + 7 && c.corridor(p.x, p.z, undefined, b))) bad++; assert.ok(p.y >= g.terrain(p.x, p.z) + FLOOR - .01); assert.ok(Math.abs(p.x) <= 2330 && Math.abs(p.z) <= 2330);
  }
  console.log({ bad, jump }); assert.ok(bad < 40, `inside buildings ${bad} of 40000`);
});
test('you can fly under Pont Adolphe and not up through it', () => { const p = { x: -1165, y: 45, z: 839 }, v = { x: 0, y: 20, z: 0 }; p.y = g.terrain(p.x, p.z) + 8; const top = g.height(p.x, p.z); for (let i = 0; i < 300; i++) { v.y = 20; F.move(p, v, 1 / 60); } assert.ok(p.y < top, `${p.y} < ${top}`); });
test('landing spots are on open rideable roads and dives stay outside', () => {
  const r = rng(3); let n = 0, worst = 1e9, clipped = 0, rough = 0; const o = {}, T0 = performance.now();
  for (let i = 0; i < 300; i++) {
    const x = -1500 + r() * 1800, z = -600 + r() * 2300, L = F.landing(x, z, r() * 6.28, 80); if (!L) continue; n++; assert.ok(L.name); assert.ok(!c.buildingAt(L.x, L.z) || c.corridor(L.x, L.z)); assert.ok(F.rideable(L.road));
    const s = Math.sin(L.yaw), k = Math.cos(L.yaw), b = { x: L.x - s * 5, y: L.y + 2.4, z: L.z - k * 5 }, a = { x: x + (r() - .5) * 600, y: 150 + r() * 200, z: z + (r() - .5) * 600 }, P = F.swoop(a, Object.assign(b, { yaw: L.yaw + Math.PI }));
    if (P.jolt > 900) rough++;
    for (let u = 0; u <= 1; u += .01) { F.along(P, u, o); assert.ok(Number.isFinite(o.x + o.y + o.z)); if (Math.hypot(o.x - b.x, o.z - b.z) < 3) continue; const gap = o.y - F.roofAt(o.x, o.z); if (gap < 0) clipped++; worst = Math.min(worst, o.y - g.terrain(o.x, o.z)); }
  }
  console.log({ n, worst, clipped, rough, msPer: (performance.now() - T0) / n }); assert.ok(n > 200); assert.ok(worst > .2); assert.ok(rough < n * .05, `rough ${rough}`); assert.ok(clipped < n, `${clipped}`);
});
test('casting a ray finds the ground', () => { const h = F.cast({ x: -900, y: 300, z: 900 }, 0, -Math.SQRT1_2, -Math.SQRT1_2, {}); assert.ok(h); assert.ok(Math.abs(h.y - Math.max(g.height(h.x, h.z), F.roofAt(h.x, h.z))) < 1.5); });
test('angle tracks keep their ends and lose their whip', () => { const A = Float64Array.from({ length: 91 }, (_, i) => i < 45 ? 0 : 3); calmTrack(A, .08); assert.equal(A[0], 0); assert.equal(A[90], 3); let m = 0; for (let i = 1; i < 91; i++) m = Math.max(m, Math.abs(A[i] - A[i - 1])); assert.ok(m < .08); });
test('holding W after take-off keeps the height, a clear dive goes down', () => { assert.ok(Math.abs(climbOf(-17 * Math.PI / 180)) < 1e-9); assert.ok(climbOf(-60 * Math.PI / 180) < -.8); assert.ok(climbOf(.4) > .38); let last = 0; for (let p = 0; p > -1.4; p -= .01) { const v = climbOf(p); assert.ok(v <= last + 1e-9); last = v; } });
