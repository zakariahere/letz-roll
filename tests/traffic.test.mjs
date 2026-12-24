import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createTraffic } from '../src/modules/traffic/sim.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), ground = createGround(world);
/** Real overlap depth of two car boxes (separating axes), in metres. */
export function overlap(a, b) {
  let m = 1e9; for (const [ux, uz] of [[a.hx, a.hz], [-a.hz, a.hx], [b.hx, b.hz], [-b.hz, b.hx]]) {
    const r = c => Math.abs(c.hx * ux + c.hz * uz) * c.len / 2 + Math.abs(-c.hz * ux + c.hx * uz) * c.wid / 2; const g = r(a) + r(b) - Math.abs((a.x - b.x) * ux + (a.z - b.z) * uz); if (g <= 0) return 0; m = Math.min(m, g); } return m;
}
const PLACES = { gare: [-560, 1700], royal: [-1000, 400], kirchberg: [200, -900], limpertsberg: [-1700, -200], bonnevoie: [300, 1700] };
for (const [name, [x, z]] of Object.entries(PLACES)) test(`five minutes of traffic at ${name}: no collisions, nobody stuck`, () => {
  const T = createTraffic(world, ground, { target: 70, seed: 7 }), view = { x, z, near: 80, far: 450, visible: (a, _, c) => Math.hypot(a - x, c - z) < 200 }, dt = 1 / 30;
  const hits = new Map(), yJump = []; let still = 0, moved = 0, n = 0, moving = 0;
  for (let i = 0; i < 300 / dt; i++) {
    T.step(dt, view);
    if (i % 5 === 0) for (let a = 0; a < T.cars.length; a++) { const c = T.cars[a]; still = Math.max(still, c.still); n++; if (c.speed > .5) moving++; moved += c.speed * dt * 5; if (!Number.isFinite(c.x + c.y + c.z + c.yaw)) assert.fail('car left the road'); const g = ground.height(c.x, c.z, c.y + .8); if (Math.abs(g - c.y) > 1.2) yJump.push([c.x | 0, c.y | 0, c.z | 0, +(g - c.y).toFixed(1)]);
      for (let b = a + 1; b < T.cars.length; b++) { const d = T.cars[b]; if (Math.abs(c.y - d.y) > 2.5 || Math.hypot(c.x - d.x, c.z - d.z) > 13) continue; const o = overlap(c, d); if (o > .05) { const k = c.id + '-' + d.id; if (!hits.has(k) || hits.get(k).o < o) hits.set(k, { o: +o.toFixed(2), t: +(i * dt).toFixed(0), at: [c.x | 0, c.z | 0], k: [c.type.name, d.type.name], v: [+c.speed.toFixed(1), +d.speed.toFixed(1)], why: [c.why, d.why], lane: [c.path.link ? 'L' + c.path.link.id : 'X' + c.path.junction.id, d.path.link ? 'L' + d.path.link.id : 'X' + d.path.junction.id] }); } } }
  }
  if (process.env.VERBOSE) console.log(name, 'cars', T.cars.length, 'moving', (moving / n).toFixed(2), 'mean km/h', (moved / n * 30 / 5 * 3.6).toFixed(1), 'still', still.toFixed(0), T.stats, 'y', yJump.length, [...new Set(yJump.map(String))].slice(0,400).filter((_,i)=>i%25===0).join(' | '), 'hits', hits.size, [...hits.values()].slice(0, 8).map(h => JSON.stringify(h)).join('\n'));
  assert.equal(hits.size, 0, JSON.stringify([...hits.values()].slice(0, 3))); assert.ok(still < 60, `stuck for ${still} s`); assert.ok(T.stats.unstuck <= 3, `${T.stats.unstuck} cars had to be taken away`); assert.ok(moving / n > .4); assert.ok(T.cars.length > 45);
});
test('cars stop for a standing person and for the rider, and drive on afterwards', () => {
  const T = createTraffic(world, ground, { target: 40, seed: 3 }), view = { x: -1000, z: 400, near: 80, far: 450 }; for (let i = 0; i < 200; i++) T.step(1 / 30, view);
  const c = T.cars.find(c => c.path.link && c.path.L - c.s > 45 && c.speed > 5 && c.path.cars[0].c === c); assert.ok(c); const p = c.path, i = Math.min(p.n - 1, Math.floor((c.s + 32) / p.ds)), man = { x: p.x[i], y: p.y[i], z: p.z[i] };
  for (const key of ['people', 'player']) { const v = { ...view, [key]: key === 'people' ? [man] : { ...man, vx: 0, vz: 0 } }; for (let k = 0; k < 30 * 12; k++) { T.step(1 / 30, v); assert.ok(c.gone || c.path !== p || c.s < i * p.ds, 'ran into someone'); } assert.ok(c.speed < .3); }
  const s = c.s; for (let k = 0; k < 300; k++) T.step(1 / 30, view); assert.ok(c.gone || c.path !== p || c.s > s + 2, 'did not drive on');
});
test('vehicles keep right', () => {
  const T = createTraffic(world, ground, { target: 1 }); let n = 0; for (const l of T.net.links) { if (!l.alive || !l.both) continue; const p = l.lanes[0], i = p.n >> 1, hx = p.x[i + 1] - p.x[i - 1], hz = p.z[i + 1] - p.z[i - 1]; let best = 1e9, side = 0; for (let k = 1; k < l.pts.length; k++) { const a = l.pts[k - 1], b = l.pts[k], dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((p.x[i] - a[0]) * dx + (p.z[i] - a[2]) * dz) / (dx * dx + dz * dz || 1))), ox = p.x[i] - a[0] - dx * t, oz = p.z[i] - a[2] - dz * t, d = Math.hypot(ox, oz); if (d < best) { best = d; side = ox * -hz + oz * hx; } } assert.ok(side > 0, `link ${l.id}`); n++; } assert.ok(n > 500);
});
