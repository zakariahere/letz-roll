// Ferns, bracken, brambles and grass tufts streamed in small tiles around the camera.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { Mesh, TILE } from './grow.js';
import { noise, roadEdge } from './place.js';
const TS = 12, up = p => { const l = Math.hypot(p[0], 1.2, p[2]); return [p[0] / l, 1.2 / l, p[2] / l]; };
function tuft(tile, n, w, h, lean, seed, dark = .55, tint = [1, 1, 1]) {
  const m = new Mesh(), r = rng(seed);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * (lean > .3 ? 2 : 1) + r() * .5, l = lean * (.7 + r() * .6), d = [Math.sin(a) * Math.sin(l), Math.cos(l), Math.cos(a) * Math.sin(l)], s = [Math.cos(a), 0, -Math.sin(a)], k = .85 + r() * .3; m.card([Math.sin(a) * .08, -.05, Math.cos(a) * .08], d, s, w * k, h * k, tile, up, p => { const q = dark + (1.1 - dark) * Math.min(1, p[1] / h * 1.2); return tint.map(c => c * q); }, { flutter: 1, droop: lean > .3 ? .38 : 0, fold: lean > .3 ? .22 : 0 }); }
  return m;
}
export const KINDS = [tuft(TILE.bracken, 7, .62, .95, .72, 5, .6), tuft(TILE.shrub, 4, 1.5, 1.5, .18, 6, .7), tuft(TILE.grass, 3, .55, .26, .12, 7, .92), tuft(TILE.bracken, 7, .4, .62, .8, 8, .6, [.44, 1, .62])];

export function createUndergrowth(ctx, mats, toGeo) {
  const { ground, collide, quality, scene } = ctx, den = quality.density, R = 24 + 34 * den, max = [900, 420, 2600, 700].map(n => Math.round(n * (.4 + .6 * den)));
  mats.U.uUnder.value.x = R; const re = {}, tiles = new Map(), group = new THREE.Group(); group.name = 'undergrowth'; scene.add(group);
  const meshes = KINDS.map((k, i) => { const g = toGeo(k, max[i]), m = new THREE.Mesh(g, mats.under); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); return m; });
  const buf = new Float32Array(4096 * 9);
  function build(i, j) { // records: kind, x,y,z,scale, rot,width,flags,seed
    const r = rng(Math.imul(i, 73856093) ^ Math.imul(j, 19349663)); let n = 0; const put = (k, x, y, z, s) => { const o = n * 9; buf[o] = k; buf[o + 1] = x; buf[o + 2] = y; buf[o + 3] = z; buf[o + 4] = s; buf[o + 5] = r() * 6.283; buf[o + 6] = .85 + r() * .4; buf[o + 7] = 0; buf[o + 8] = r(); n++; };
    for (let c = 0; c < 150; c++) {
      const x = (i + r()) * TS, z = (j + r()) * TS, q = r(), cv = ground.coverName(x, z); if (cv !== 'forest' && cv !== 'grass' && cv !== 'garden' && cv !== 'dirt') continue;
      const forest = cv === 'forest', pat = noise(x, z, 9, 21), big = noise(x, z, 34, 22); let kind = -1, s = 1;
      if (forest) { if (c < 46) { if (pat > .5) { kind = big > .45 ? 0 : 3; s = .5 + q * .6; } else if (q < .16) { kind = 1; s = .55 + q * 5; } else if (q < .3) { kind = 2; s = .8 + q; } } }
      else if (cv === 'dirt') { if (c < 26 && pat > .5) { kind = q < .2 ? 1 : 2; s = .8 + q * .6; } }
      else if (c < 30 + 110 * den && pat > .3) { kind = 2; s = .35 + q * .5 + (big > .72 ? .5 : 0); }
      if (kind < 0) continue; roadEdge(ground, x, z, re); if (re.e < (kind === 2 ? .12 : .55 + s * .45) || collide.buildingAt(x, z)) continue;
      const y = ground.terrain(x, z), dk = ground.sample(x, z); if (dk.deck && dk.y - y < 2.2) continue; put(kind, x, y, z, s);
    }
    return buf.slice(0, n * 9);
  }
  let li = 1e9, lj = 1e9, dirty = false, lx = 1e9, lz = 1e9; const rt = Math.ceil(R / TS), want = [];
  for (let a = -rt; a <= rt; a++) for (let b = -rt; b <= rt; b++) if (Math.hypot(a, b) <= rt + .5) want.push([a, b]); want.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  function fill(cx, cz) {
    const n = [0, 0, 0, 0], ci = Math.floor(cx / TS), cj = Math.floor(cz / TS);
    for (const w of want) { const t = tiles.get((ci + w[0] + 4096) * 8192 + cj + w[1] + 4096); if (!t) continue; for (let o = 0; o < t.length; o += 9) { const k = t[o], dx = t[o + 1] - cx, dz = t[o + 3] - cz; if (n[k] >= max[k] || dx * dx + dz * dz > R * R) continue; const g = meshes[k].geometry.userData, m = n[k]++ * 4; for (let q = 0; q < 4; q++) { g.P[m + q] = t[o + 1 + q]; g.D[m + q] = t[o + 5 + q]; } } }
    for (let k = 0; k < 4; k++) { const g = meshes[k].geometry; g.instanceCount = n[k]; meshes[k].visible = n[k] > 0; for (const a of [g.attributes.iPos, g.attributes.iDat]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * 4); a.needsUpdate = true; } }
  }
  return { group, meshes, tiles, update(c, agl) {
    group.visible = agl < R; if (!group.visible) return; const i = Math.floor(c.x / TS), j = Math.floor(c.z / TS); let made = 0;
    if (i !== li || j !== lj || dirty) { li = i; lj = j; dirty = false; for (const w of want) { const k = (i + w[0] + 4096) * 8192 + j + w[1] + 4096; if (tiles.has(k)) continue; if (made >= 1) { dirty = true; break; } tiles.set(k, build(i + w[0], j + w[1])); made++; } if (tiles.size > 900) for (const k of tiles.keys()) { if (Math.abs(Math.floor(k / 8192) - 4096 - i) > rt + 2 || Math.abs(k % 8192 - 4096 - j) > rt + 2) tiles.delete(k); } }
    if (made || Math.hypot(c.x - lx, c.z - lz) > 2) { lx = c.x; lz = c.z; fill(c.x, c.z); }
  } };
}
