// What does it sound like here? Reads land cover, terrain and mapped water around the listener. Pure, no three.js.
import { smooth } from '../../core/util.js';
import { Grid } from '../../core/ground.js';
export const CATHEDRAL = { x: -826, y: 130, z: 710 };
const RINGS = [[0, 1, 3], [18, 6, 2], [45, 8, 1.2], [90, 10, .7], [160, 12, .4]];
export function createPlace(world, ground) {
  const LC = world.meta.landcover, kind = []; for (const [k, v] of Object.entries(LC)) kind[v] = k === 'forest' ? 1 : k === 'building' || k === 'urban' ? 2 : k === 'asphalt' || k === 'pavement' || k === 'cobble' ? 3 : k === 'grass' || k === 'garden' || k === 'farmland' || k === 'pitch' ? 4 : 0;
  const dirs = RINGS.map(([r, n, w], j) => Array.from({ length: n }, (_, i) => [Math.sin((i + j * .37) / n * Math.PI * 2) * r, Math.cos((i + j * .37) / n * Math.PI * 2) * r, w])).flat();
  // running water: river, streams and weirs, as points every 12 m
  const water = new Grid(120), KIND = { river: 1, stream: .3, canal: .35, weir: 1.7, dam: 1.4, fish_pass: .6 }; let nWater = 0;
  for (const l of world.lines) { const w = KIND[l.k]; if (!w || (l.tunnel && l.tunnel !== 'no')) continue; const p = l.p, stepM = l.k === 'weir' ? 6 : 12; for (let i = 0; i + 5 < p.length; i += 3) { const L = Math.hypot(p[i + 3] - p[i], p[i + 5] - p[i + 2]), n = Math.max(1, Math.round(L / stepM)); for (let k = 0; k < n; k++) { const t = k / n, x = p[i] + (p[i + 3] - p[i]) * t, z = p[i + 2] + (p[i + 5] - p[i + 2]) * t; water.add({ x, y: p[i + 1] + (p[i + 4] - p[i + 1]) * t, z, w }, x, z, x, z); nWater++; } } }
  const squares = world.areas.filter(a => a.k === 'square').map(a => ({ x: a.x ?? avg(a.p, 0), z: a.z ?? avg(a.p, 1), r: Math.sqrt((a.a ?? 900) / Math.PI) })); squares.push({ x: -992, z: 525, r: 40 }, { x: -900, z: 610, r: 42 }); // Place d'Armes and Place Guillaume II are mapped as streets
  const out = { forest: 0, urban: 0, street: 0, green: 0, water: 0, waterX: 0, waterZ: 0, waterBright: 0, gorge: 0, above: 0, crowd: 0 };
  /** Fill `out` for a listener at x,y,z. services: optional market squares and fountains. About 10 µs. */
  function sense(x, y, z, market, fountains) {
    let f = 0, u = 0, s = 0, g = 0, W = 0, hi = 0, nh = 0; const here = ground.terrain(x, z);
    for (const [dx, dz, w] of dirs) { const k = kind[ground.cover(x + dx, z + dz)]; W += w; if (k === 1) f += w; else if (k === 2) u += w; else if (k === 3) { s += w; u += w * .7; } else if (k === 4) g += w; if (w <= .7) { hi += Math.max(0, ground.terrain(x + dx, z + dz) - here); nh++; } }
    out.forest = f / W; out.urban = u / W; out.street = s / W; out.green = g / W; out.above = Math.max(0, y - here - 1.6); out.gorge = smooth(5, 26, hi / nh);
    let best = 0, bx = 0, bz = 0, br = 0; const c = water.c, r = 170; // loudest water source wins, so a weir takes over as you come closer
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const q of water.at((i + .5) * c, (j + .5) * c)) { const d = Math.hypot(q.x - x, q.y - y, q.z - z), v = q.w / (1 + (d / 14) ** 1.7) * smooth(r, 90, d); if (v > best) { best = v; bx = q.x; bz = q.z; br = q.w > 1.2 ? 1 : .35; } }
    if (fountains) for (const q of fountains) { const d = Math.hypot(q.x - x, q.y - y, q.z - z), v = (q.kind === 'pond' ? .7 : .55) / (1 + (d / 8) ** 1.8) * smooth(80, 40, d); if (v > best) { best = v; bx = q.x; bz = q.z; br = .8; } }
    out.water = best; out.waterX = bx; out.waterZ = bz; out.waterBright = br;
    let m = 0; if (market) for (const q of market) m = Math.max(m, near(q, x, z, 1)); for (const q of squares) m = Math.max(m, near(q, x, z, .4)); out.crowd = m * smooth(70, 12, out.above); return out;
  }
  const near = (q, x, z, k) => k * smooth(q.r + 75, q.r * .5, Math.hypot(q.x - x, q.z - z));
  return { sense, out, squares, nWater };
}
function avg(p, o) { let s = 0; for (let i = o; i < p.length; i += 2) s += p[i]; return s / (p.length / 2); }
