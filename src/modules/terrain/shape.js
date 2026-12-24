// Repairs of the 2 m LiDAR grid before anything is built on it: carriageways on ledges get their full width back, and the
// Alzette gets a clean bed. Edits world.terrain and world.landcover in place, so ctx.ground, water, walls and riders all agree.
import { Grid } from '../../core/ground.js';
import { riverField, inRing } from '../water/flow.js';
const CAR = /^((motorway|trunk|primary|secondary|tertiary)(_link)?|unclassified|residential|living_street|service|pedestrian)$/, SHOULDER = 1.5, DROP = 8, TERRACE = 5, RAMPART = 2.5, WALL_DROP = 16;

/** Lift ground that falls away inside a mapped street (a wall step smeared by the grid). Only ever raises. Returns the number of cells changed. */
export function gradeRoads(world, ground) {
  const { n, half, cell, terrainScale: sc, landcover } = world.meta, T = world.terrain, L = world.landcover, want = new Map(), ramparts = new Grid(24);
  for (const l of world.lines) if (l.k === 'city_wall') for (let i = 0; i + 5 < l.p.length; i += 3) { const s = { x0: l.p[i], z0: l.p[i + 2], x1: l.p[i + 3], z1: l.p[i + 5] }, m = RAMPART; ramparts.add(s, Math.min(s.x0, s.x1) - m, Math.min(s.z0, s.z1) - m, Math.max(s.x0, s.x1) + m, Math.max(s.z0, s.z1) + m); }
  const atWall = (x, z) => { for (const s of ramparts.at(x, z)) if (ground.project(s, x, z).d < RAMPART) return true; return false; }; // a street on a rampart is level right up to the wall
  for (const r of world.roads) {
    if (!CAR.test(r.k) || r.bridge || r.tunnel || r.area) continue; const p = r.p, hw = r.w / 2, e = hw + TERRACE;
    for (let q = 0; q + 5 < p.length; q += 3) {
      const x0 = p[q], z0 = p[q + 2], dx = p[q + 3] - x0, dz = p[q + 5] - z0, ll = dx * dx + dz * dz; if (ll < .01) continue;
      const lo = v => Math.max(0, Math.floor((v - e + half) / cell)), hi = v => Math.min(n - 1, Math.floor((v + e + half) / cell));
      for (let j = lo(Math.min(z0, z0 + dz)), J = hi(Math.max(z0, z0 + dz)); j <= J; j++) for (let i = lo(Math.min(x0, x0 + dx)), I = hi(Math.max(x0, x0 + dx)); i <= I; i++) {
        const x = (i + .5) * cell - half, z = (j + .5) * cell - half, t = ((x - x0) * dx + (z - z0) * dz) / ll; if (t < 0 || t > 1) continue; const d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t); if (d > e || d > hw + SHOULDER && !atWall(x, z)) continue;
        const o = j * n + i; if (L[o] === landcover.building || L[o] === landcover.water) continue; const c = ground.terrain(x0 + dx * t, z0 + dz * t), y = T[o] * sc, drop = c - y; if (drop < .14 * d + .15 || drop > (atWall(x, z) ? WALL_DROP : DROP)) continue;
        let clash = false; for (const s of ground.roadGrid.at(x, z)) { if (s.r === r) continue; const k = ground.project(s, x, z); if (k.d < s.hw + .5 && c - ground.terrain(s.x0 + (s.x1 - s.x0) * k.t, s.z0 + (s.z1 - s.z0) * k.t) > 1) { clash = true; break; } } if (clash) continue; // the street below keeps its level
        want.set(o, Math.max(want.get(o) ?? 0, c - .03 * d));
      }
    }
  }
  for (const [o, y] of want) { T[o] = Math.round(y / sc); if (L[o] !== landcover.asphalt && L[o] !== landcover.cobble) L[o] = landcover.pavement; } return want.size;
}

/** Dig the river bed inside its mapped polygon to below the water level, removing the lumps LiDAR left under bridges and bushes. */
export function carveRiver(world, ground) {
  const areas = world.areas.filter(a => a.k === 'water'), line = world.lines.find(l => l.k === 'river'), alz = areas.find(a => a.name === 'Alzette'); if (!line || !alz) return null;
  const field = riverField(line, alz, ground.terrain, world.lines.filter(l => l.k === 'weir')), { n, half, cell, terrainScale: sc, landcover } = world.meta, T = world.terrain, L = world.landcover, depth = new Map(), rings = [alz.p, ...(alz.h ?? [])]; let list = [];
  let z0 = 1e9, z1 = -1e9; for (let i = 1; i < alz.p.length; i += 2) { z0 = Math.min(z0, alz.p[i]); z1 = Math.max(z1, alz.p[i]); }
  for (let j = Math.max(0, Math.floor((z0 + half) / cell)); j < Math.min(n, (z1 + half) / cell); j++) {
    const z = (j + .5) * cell - half, xs = []; for (const p of rings) for (let i = 0, k = p.length - 2; i < p.length; k = i, i += 2) if ((p[i + 1] > z) !== (p[k + 1] > z)) xs.push((p[k] - p[i]) * (z - p[i + 1]) / (p[k + 1] - p[i + 1]) + p[i]);
    xs.sort((a, b) => a - b); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] + half) / cell - .5)); i < n && (i + .5) * cell - half < xs[k + 1]; i++) { depth.set(j * n + i, 1); list.push(j * n + i); }
  }
  for (let pass = 1; pass < 4; pass++) list = list.filter(o => (depth.get(o - 1) ?? 0) >= pass && (depth.get(o + 1) ?? 0) >= pass && (depth.get(o - n) ?? 0) >= pass && (depth.get(o + n) ?? 0) >= pass && depth.set(o, pass + 1)); // cells from the bank
  let count = 0;
  for (const [o, k] of depth) {
    if (L[o] === landcover.building) continue; const x = (o % n + .5) * cell - half, z = (Math.floor(o / n) + .5) * cell - half, y = field.at(x, z).y, bed = y - (.05 + k * .22);
    if (T[o] * sc > bed) { let road = false; for (const s of ground.roadGrid.at(x, z)) if (s.r.k !== 'steps' && ground.project(s, x, z).d < s.hw + .6) { road = true; break; } if (road) continue; T[o] = Math.max(0, Math.round(bed / sc)); count++; }
    L[o] = landcover.water;
  }
  // islands mapped inside the river: LiDAR called them water, so give them soil and a little height
  for (const h of alz.h ?? []) { const a = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < h.length; i += 2) { a[0] = Math.min(a[0], h[i]); a[1] = Math.min(a[1], h[i + 1]); a[2] = Math.max(a[2], h[i]); a[3] = Math.max(a[3], h[i + 1]); }
    for (let j = Math.floor((a[1] + half) / cell); j <= (a[3] + half) / cell; j++) for (let i = Math.floor((a[0] + half) / cell); i <= (a[2] + half) / cell; i++) { const x = (i + .5) * cell - half, z = (j + .5) * cell - half, o = j * n + i; if (i < 0 || j < 0 || i >= n || j >= n || L[o] === landcover.building || !inRing(h, x, z)) continue; let d = 1e9; for (let q = 0, k = h.length - 2; q < h.length; k = q, q += 2) d = Math.min(d, ground.project({ x0: h[k], z0: h[k + 1], x1: h[q], z1: h[q + 1] }, x, z).d); T[o] = Math.max(T[o], Math.round((field.at(x, z).y + .15 + Math.min(d, 4) * .14) / sc)); if (L[o] === landcover.water) L[o] = landcover.grass; } }
  return { field, count };
}
