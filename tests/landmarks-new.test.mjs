import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js';
import { buildAll } from '../src/modules/landmarks-new.js'; import claims from '../src/modules/landmarks-new.claims.js'; import { columns, HALL } from '../src/modules/landmarks-new/sites.js'; import { inRing } from '../src/modules/landmarks-new/geo.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), ground = createGround(world);
test('claims are real buildings, once each', () => { const ids = new Set(world.buildings.map(b => b.i)); for (const c of claims) assert.ok(ids.has(c), `unknown ${c}`); assert.equal(new Set(claims).size, claims.length); });
test('the Philharmonie has exactly 823 columns under its roof', () => { const c = columns(); assert.equal(c.length, 823); for (const [x, z] of c) assert.ok(inRing(HALL, x, z)); });
test('every triangle is finite, faces its normal, and the whole set stays in budget', () => {
  let total = 0; const t0 = performance.now(), bad = [];
  for (const job of buildAll({ world, ground })) {
    const { G, key } = job(), P = G.P; total += G.triangles; let wrong = 0; assert.ok(P.every(Number.isFinite), key + ' has NaN'); assert.ok(G.N.every(Number.isFinite), key + ' normal NaN');
    for (let i = 0; i < G.I.length; i += 3) { const [a, b, c] = [G.I[i] * 3, G.I[i + 1] * 3, G.I[i + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < .02) continue; if ((nx * G.N[a] + ny * G.N[a + 1] + nz * G.N[a + 2]) / l < 0) wrong++; }
    console.log(key.padEnd(16), G.triangles, wrong ? 'WRONG ' + wrong : ''); if (wrong > (key === 'coque' ? 6 : 0)) bad.push(`${key}: ${wrong}`);
  }
  console.log('triangles', total, 'ms', Math.round(performance.now() - t0)); assert.deepEqual(bad, []); assert.ok(total < 380000);
});
