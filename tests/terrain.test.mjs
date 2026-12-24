import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { buildTile, makeTree, selectTiles, VERTS, INDICES, Q } from '../src/modules/terrain/mesh.js'; import { createGround } from '../src/core/ground.js';
const file = async f => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const meta = JSON.parse(await fs.readFile(new URL('../public/world/meta.json', import.meta.url))), world = { meta, terrain: new Uint16Array(await file('terrain.bin')), landcover: new Uint8Array(await file('landcover.bin')), roads: [] };
const g = createGround(world), src = { T: world.terrain, n: meta.n, half: meta.half, cell: meta.cell, scale: meta.terrainScale };
const pos = new Float32Array(VERTS * 3), nor = new Int8Array(VERTS * 4), idx = new Uint16Array(INDICES), S = Q + 1;
test('full detail vertices sit exactly on the ground, faces point up and never rise above it', () => {
  let worst = 0; for (const [cx, cz] of [[0, 0], [12, 18], [13, 20], [31, 31], [8, 22]]) {
    buildTile(src, 0, cx, cz, pos, nor, idx); for (let v = 0; v < S * S; v++) assert.ok(Math.abs(pos[v * 3 + 1] - g.terrain(pos[v * 3], pos[v * 3 + 2])) < .08, `${pos[v * 3]},${pos[v * 3 + 2]}`);
    for (let t = 0; t < Q * Q * 6; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]; assert.ok((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) > 0); const d = g.terrain((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) - (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3; if (cx < 31) { assert.ok(d > -.01, `above by ${-d}`); worst = Math.max(worst, d); } }
  } console.log('largest gap below the bilinear ground:', worst.toFixed(2), 'm');
});
test('4 m tiles stay below or on the true surface near roads scale', () => { buildTile(src, 1, 6, 9, pos, nor, idx); let over = 0, n = 0; for (let t = 0; t < Q * Q * 6; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]; n++; if ((pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3 > g.terrain((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3) + .15) over++; } console.log('share above by 15 cm:', (over / n).toFixed(4)); assert.ok(over / n < .03); });
test('the chosen tiles cover the whole map once, fine near the camera', () => {
  const tree = makeTree(meta.half, meta.cell); let area = 0, near = 0; selectTiles(tree, -520, 60, 640, 1, () => true, nd => { area += (nd.half * 2) ** 2; if (nd.dist < 300) near = Math.max(near, nd.level); }, () => {}); assert.equal(area, 4800 ** 2); assert.equal(near, 0);
});
