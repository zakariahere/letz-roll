// Decides what every measured tree is and where it may stand. No three.js: tested in Node.
import { rng, clamp } from '../../core/util.js';
import { Grid } from '../../core/ground.js';
import { SP } from './grow.js';
const hash = (i, j, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Smooth value noise 0..1 with cells of `size` metres. */
export function noise(x, z, size, seed = 1) { x /= size; z /= size; const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hash(i, j, seed) * (1 - a) + hash(i + 1, j, seed) * a) * (1 - b) + (hash(i, j + 1, seed) * (1 - a) + hash(i + 1, j + 1, seed) * a) * b; }
const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const PARK = new Set(['park', 'square', 'garden', 'cemetery', 'playground']);
export function parkIndex(world) { const g = new Grid(48); for (const a of world.areas) if (PARK.has(a.k)) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { x0 = Math.min(x0, a.p[i]); x1 = Math.max(x1, a.p[i]); z0 = Math.min(z0, a.p[i + 1]); z1 = Math.max(z1, a.p[i + 1]); } g.add(a, x0, z0, x1, z1); } return (x, z) => { for (const a of g.at(x, z)) if (inRing(a.p, x, z) && !(a.h ?? []).some(h => inRing(h, x, z))) return a.k; return null; }; }

/** Distance from (x,z) to the nearest road edge (negative = on the road), with the outward direction. */
export function roadEdge(ground, x, z, out) {
  out.e = 1e9; out.road = null;
  for (const s of ground.roadGrid.at(x, z)) { const { t, d } = ground.project(s, x, z), e = d - s.hw; if (e < out.e) { out.e = e; out.road = s.r; const px = s.x0 + (s.x1 - s.x0) * t, pz = s.z0 + (s.z1 - s.z0) * t; if (d > .05) { out.nx = (x - px) / d; out.nz = (z - pz) / d; } else { const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1; out.nx = -(s.z1 - s.z0) / l; out.nz = (s.x1 - s.x0) / l; } } }
  return out;
}
const CLEAR = .55; // trunk to kerb
// Winter colours as multipliers on the baked twig colour: grey-brown, silver, russet, ochre, wine-brown twigs, and dark evergreens.
const GREY = [1.12, 1.12, 1.1], SILVER = [1.38, 1.42, 1.44], RUSSET = [1.42, 1.1, .84], OCHRE = [1.3, 1.24, 1.02], WINE = [1.18, 1.03, 1.03], EVER = [.9, .66, 1], OLIVE = [1.15, .82, .95];
const HUES = { beech: [GREY, SILVER, GREY], oak: [RUSSET, OCHRE, RUSSET], ash: [SILVER, GREY, GREY], hornbeam: [GREY, OCHRE, RUSSET], lime: [WINE, GREY, GREY], plane: [OCHRE, GREY, SILVER], birch: [SILVER, WINE, SILVER], hazel: [OCHRE, GREY, GREY], spruce: [EVER, EVER, EVER], fir: [EVER, EVER, EVER], pine: [EVER, OLIVE, EVER], yew: [EVER, OLIVE, EVER] }, BY = Object.keys(SP).map(k => HUES[k]);
/** Colour of one tree, packed into 24 bits (exact in a float). stand 0..1 leans whole groups towards one hue; a, b are the tree's own chances. */
export function tint(s, stand, a, b) { const H = BY[s], q = stand * .7 + a * .6 - .15, k = q < .42 ? 0 : q < .66 ? 1 : 2, l = .82 + b * .36, m = H[k], g = H[(k + 1) % 3], v = m.map((c, i) => Math.max(1, Math.min(255, Math.round((c * .75 + g[i] * .25) * l * 128)))); return v[0] + v[1] * 256 + v[2] * 65536; }
/** Returns {n, pos: Float32Array x,y,z,h, sp: Uint8Array, dat: Float32Array rot,width,flags,seed, near: Uint8Array}. flags: 1 ivy, 2 town tree. */
export async function placeTrees(world, ground, collide, breathe = async () => {}) {
  const T = world.trees, N = T.length / 4, pos = new Float32Array(N * 4), dat = new Float32Array(N * 4), src = new Uint32Array(N), sp = new Uint8Array(N), near = new Uint8Array(N), park = parkIndex(world), re = {}, dropped = { road: 0, building: 0, water: 0, deck: 0 }; let n = 0;
  for (let i = 0; i < N; i++) {
    if ((i & 1023) === 0) await breathe();
    let x = T[i * 4] / 10, z = T[i * 4 + 1] / 10, h = clamp(T[i * 4 + 2] / 10, 1.8, 36); const fl = T[i * 4 + 3], r = rng(i * 7 + 13);
    // Step off the carriageway: up to three pushes, then give up.
    let ok = true; for (let k = 0; k < 3; k++) { roadEdge(ground, x, z, re); if (re.e >= CLEAR) break; const m = Math.min(CLEAR - re.e + .05, 3); x += re.nx * m; z += re.nz * m; } 
    // Step out of walls (their solids are registered by now) and away from house fronts; tall trees need more room.
    { const q = collide.resolve(x, z, Math.min(1.5, .45 + h * .06), ground.terrain(x, z)); if (q.hit) { if (Math.hypot(q.x - x, q.z - z) > 3.5) { dropped.building++; continue; } x = q.x; z = q.z; } }
    roadEdge(ground, x, z, re); if (re.e < CLEAR - .1) { dropped.road++; continue; }
    for (const [a, b] of [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]) if (collide.buildingAt(x + a, z + b)) { ok = false; break; } if (!ok) { dropped.building++; continue; }
    const cv = ground.coverName(x, z); if (cv === 'water' || cv === 'rail') { dropped.water++; continue; }
    const y = ground.terrain(x, z);
    for (const s of ground.decks.query(x, z, 5)) { const { t, d } = ground.project(s, x, z), e = d - s.hw; if (e > 4.5) continue; const dy = s.y0 + (s.y1 - s.y0) * t - y; if (e < .5 && dy < 3) { ok = false; break; } if (e < 1 + h * .16) h = Math.min(h, dy - 1.6); } // stay below bridge decks
    if (!ok || h < 1.6) { dropped.deck++; continue; }
    const forest = cv === 'forest', pk = park(x, z), clump = noise(x, z, 90, 3), clump2 = noise(x, z, 38, 9), q = r(); let s, ivy = 0;
    if (fl & 1) s = h > 9 ? (q < .6 ? SP.spruce : SP.pine) : SP.yew;
    else if (h < 5) s = q < .3 ? SP.yew : SP.hazel;
    else if (forest) { // beech and hornbeam slopes with spruce stands, pines on the rims, yew and holly below
      const ev = clump > .72 ? .8 : clump > .6 ? .28 : .05;
      if (h < 8.5) s = q < .14 + ev * .3 ? SP.yew : q < .6 ? SP.hazel : SP.hornbeam;
      else if (q < ev) s = clump2 > .62 ? SP.pine : r() < .75 ? SP.spruce : SP.fir;
      else { const v = r(); s = clump2 < .4 ? (v < .62 ? SP.beech : v < .8 ? SP.oak : SP.hornbeam) : clump2 < .62 ? (v < .5 ? SP.ash : v < .8 ? SP.beech : SP.oak) : (v < .3 ? SP.birch : v < .65 ? SP.oak : v < .85 ? SP.ash : SP.hornbeam); if (h < 14 && (s === SP.beech || s === SP.ash) && v < .4) s = SP.hornbeam; ivy = r() < .3 ? 1 : 0; }
    } else {
      const street = re.road && re.e < 6 && /primary|secondary|tertiary|residential|pedestrian|living|unclass|tram/.test(re.road.k);
      if (h < 7 && !(fl & 2)) s = q < .2 ? SP.yew : q < .65 ? SP.hazel : q < .85 ? SP.hornbeam : SP.birch;
      else if (street || (fl & 2)) { let id = 0; const nm = re.road?.name ?? pk ?? 'x'; for (let k = 0; k < nm.length; k++) id = (id * 31 + nm.charCodeAt(k)) | 0; const f = hash(id, 7, 5); s = q < .88 ? (f < .55 ? SP.lime : f < .85 ? SP.plane : SP.hornbeam) : SP.lime; } // one species per avenue
      else if (pk) s = q < .26 ? SP.plane : q < .46 ? SP.lime : q < .62 ? SP.beech : q < .74 ? SP.oak : q < .82 ? SP.birch : q < .88 ? SP.spruce : q < .94 ? SP.pine : SP.yew;
      else s = q < .2 ? SP.lime : q < .38 ? SP.ash : q < .54 ? SP.birch : q < .7 ? SP.hornbeam : q < .8 ? SP.oak : q < .9 ? SP.spruce : q < .95 ? SP.pine : SP.beech;
      ivy = r() < .1 && !(fl & 2) ? 1 : 0;
    }
    const k = n * 4; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; pos[k + 3] = h; sp[n] = s; near[n] = re.e < 6 || pk ? 1 : 0;
    dat[k] = r() * Math.PI * 2; dat[k + 1] = (forest ? 1.02 : 1.05) * (.88 + r() * .26); dat[k + 2] = ivy + (re.road && re.e < 7 && !/path|track|steps|rail/.test(re.road.k) ? 2 : 0); dat[k + 3] = tint(s, noise(x, z, 46, 17), r(), r()); src[n] = i; n++;
  }
  return { n, pos: pos.subarray(0, n * 4), dat: dat.subarray(0, n * 4), sp: sp.subarray(0, n), near: near.subarray(0, n), src: src.subarray(0, n), dropped, park };
}
