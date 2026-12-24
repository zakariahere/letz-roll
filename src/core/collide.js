// Circle-vs-building collision, with corridors kept open where a mapped way passes through a building.
import { Grid } from './ground.js';
export function createCollider(world, ground) {
  const grid = new Grid(24), solids = new Grid(24);
  for (const b of world.buildings) { if (b.t?.building === 'roof') continue; const p = b.p; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } b.bb = [x0, z0, x1, z1]; grid.add(b, x0 - 1, z0 - 1, x1 + 1, z1 + 1); }
  const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  const inside = (b, x, z) => inRing(b.p, x, z) && !(b.h ?? []).some(h => inRing(h, x, z));
  /** Distance from (x,z) to the walls of b, and the nearest wall point in `wall`. */
  const wall = { d: 0, x: 0, z: 0 };
  const toWall = (b, x, z) => { wall.d = 1e9; for (let k = -1, n = b.h?.length ?? 0; k < n; k++) { const p = k < 0 ? b.p : b.h[k]; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1]; let t = ((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = p[j] + dx * t, qz = p[j + 1] + dz * t, d = Math.hypot(x - qx, z - qz); if (d < wall.d) { wall.d = d; wall.x = qx; wall.z = qz; } } } return wall; };
  /** Does the middle line of a way, at its point nearest to (x,z), run through b or scrape along its wall? Only then is that house open there. */
  const opens = (s, t, b) => { const x = s.x0 + (s.x1 - s.x0) * t, z = s.z0 + (s.z1 - s.z0) * t; const d = toWall(b, x, z).d, isIn = inside(b, x, z); return s.r.area ? isIn && d > SCRAPE : isIn || d < SCRAPE; }, SCRAPE = .45; // the outline of a square follows its house fronts
  /** Is (x,z) on a mapped way? Street-level ways always count. Bridge decks count only for a body at deck height, so pass y to include them.
      Pass the building b to ask whether the way goes through that house: a street that merely runs beside it does not open its wall. */
  const corridor = (x, z, y, b) => {
    for (const s of ground.roadGrid.at(x, z)) { if (s.r.k === 'steps') continue; const { t, d } = ground.project(s, x, z); if (d < Math.max(1.3, s.hw) && (!b || opens(s, t, b))) return true; }
    if (y !== undefined) for (const s of ground.decks.at(x, z)) { const { t, d } = ground.project(s, x, z); if (d < Math.max(1.3, s.hw) && Math.abs(s.y0 + (s.y1 - s.y0) * t - y) < 1.6 && (!b || opens(s, t, b))) return true; }
    return false;
  };
  /** Push a circle out of walls. Returns {x,z,hit,nx,nz}. y lets you pass over or under things. */
  function resolve(x, z, r = .45, y = 0) {
    let hit = false, nx = 0, nz = 0;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (const b of grid.at(x, z)) {
        if (y > b.r - .3 || (b.t?.min_height && y + 2 < b.g + parseFloat(b.t.min_height))) continue;
        const isIn = inside(b, x, z), w = toWall(b, x, z), bd = w.d, bx = w.x, bz = w.z;
        if (!isIn && bd >= r) continue; if (corridor(x, z, y, b)) continue;
        const l = bd || 1e-6, s = isIn ? -1 : 1; nx = s * (x - bx) / l; nz = s * (z - bz) / l; x = bx + nx * (r + .001); z = bz + nz * (r + .001); hit = moved = true;
      }
      for (const c of solids.at(x, z)) { if (y > c.y1 || y + 1.6 < c.y0) continue; const d = Math.hypot(x - c.x, z - c.z), m = r + c.r; if (d < m) { nx = (x - c.x) / (d || 1); nz = (z - c.z) / (d || 1); if (!d) nx = 1; x = c.x + nx * m; z = c.z + nz * m; hit = moved = true; } }
      if (!moved) break;
    }
    return { x, z, hit, nx, nz };
  }
  /** Register a static round obstacle (trunk, post, statue). */
  const addSolid = (x, z, r, y0 = -1e4, y1 = 1e4) => solids.add({ x, z, r, y0, y1 }, x - r - 1, z - r - 1, x + r + 1, z + r + 1);
  const buildingAt = (x, z) => { for (const b of grid.at(x, z)) if (inside(b, x, z)) return b; return null; };
  /** Does a house or wall stand on the piece of way that ends at p[k]? Then a rider gets through only by luck, so routes avoid it. */
  const blocks = (p, k) => { const dx = p[k] - p[k - 3], dy = p[k + 1] - p[k - 2], dz = p[k + 2] - p[k - 1], n = Math.ceil(Math.hypot(dx, dz)) || 1; for (let j = 0; j <= n; j++) { const t = j / n, x = p[k - 3] + dx * t, z = p[k - 1] + dz * t, q = resolve(x, z, .3, p[k - 2] + dy * t + .3); if (q.hit && Math.hypot(q.x - x, q.z - z) > .12) return true; } return false; };
  return { resolve, addSolid, buildingAt, grid, corridor, blocks };
}
