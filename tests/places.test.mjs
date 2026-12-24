import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js';
import { createLayout, createTerraces, rectsOverlap } from '../src/modules/places/layout.js'; import { norm } from '../src/modules/places/names.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), c = createCollider(world, g), t0 = performance.now(), { bays, bayGrid } = createLayout(world, g, c), t1 = performance.now(), terr = createTerraces(world, g, c, bays);
const kinds = {}; for (const b of bays) kinds[b.kind] = (kinds[b.kind] ?? 0) + 1;
const zones = {}; for (const t of terr) { const z = zones[t.b.zone] ??= [0, 0]; z[0]++; z[1] += t.items.length; }
console.log(bays.length, 'bays', Math.round(t1 - t0), 'ms, terraces', Math.round(performance.now() - t1), 'ms', JSON.stringify(kinds), JSON.stringify(zones));
test('plenty of fronts', () => assert.ok(bays.length > 600));
test('bays lie on one straight wall and stay inside it', () => { for (const b of bays) { assert.ok(b.s - b.w / 2 >= .3 && b.s + b.w / 2 <= b.wall.L - .3); assert.ok(b.w >= 3); assert.ok(Math.abs((b.x - b.wall.x) * b.nx + (b.z - b.wall.z) * b.nz) < 1e-6); } });
test('bays face open air', () => { for (const b of bays) for (const s of [-.45, 0, .45]) { assert.equal(c.buildingAt(b.x + b.tx * s * b.w + b.nx * .5, b.z + b.tz * s * b.w + b.nz * .5), null); assert.ok(c.buildingAt(b.x + b.tx * s * b.w - b.nx * .15, b.z + b.tz * s * b.w - b.nz * .15), `${b.x},${b.z}`); } });
test('bays never overlap', () => { for (const b of bays) for (const o of bayGrid.query(b.x, b.z, 9)) if (o !== b) assert.ok(!rectsOverlap(b.rect, o.rect)); });
test('names are invented and unique', () => { const real = new Set(world.points.filter(p => p.name).map(p => norm(p.name))), s = new Set(); for (const b of bays) if (b.kind !== 'vacant') { assert.ok(!real.has(norm(b.name)), b.name); assert.ok(!s.has(b.name), b.name); s.add(b.name); } });
test('terrace furniture stands clear of walls', () => { for (const t of terr) for (const i of t.items) assert.equal(c.buildingAt(i.x, i.z), null); });
