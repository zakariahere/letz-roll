// Ground queries: LiDAR terrain plus bridge decks. No three.js here, so Node tests and the robot rider can use it.
export class Grid { // uniform spatial hash of items by bounding box
  constructor(cell = 24) { this.c = cell; this.m = new Map(); }
  key(i, j) { return (i + 4096) * 8192 + (j + 4096); }
  add(item, x0, z0, x1, z1) { const c = this.c; for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) { const k = this.key(i, j); const a = this.m.get(k); a ? a.push(item) : this.m.set(k, [item]); } }
  at(x, z) { return this.m.get(this.key(Math.floor(x / this.c), Math.floor(z / this.c))) ?? EMPTY; }
  query(x, z, r) { const s = new Set(), c = this.c; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const it of this.m.get(this.key(i, j)) ?? EMPTY) s.add(it); return s; }
}
const EMPTY = [];
export function createGround(world) {
  const { n, half, cell, terrainScale } = world.meta, T = world.terrain, LC = world.landcover;
  const names = Object.entries(world.meta.landcover).reduce((a, [k, v]) => (a[v] = k, a), []);
  const terrain = (x, z) => {
    let u = (x + half) / cell - .5, v = (z + half) / cell - .5;
    u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u; v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
    return ((T[k] * (1 - a) + T[k + 1] * a) * (1 - b) + (T[k + n] * (1 - a) + T[k + n + 1] * a) * b) * terrainScale;
  };
  const decks = new Grid(24), roadGrid = new Grid(24);
  for (const r of world.roads) for (let i = 0; i + 5 < r.p.length; i += 3) {
    const s = { r, x0: r.p[i], y0: r.p[i + 1], z0: r.p[i + 2], x1: r.p[i + 3], y1: r.p[i + 4], z1: r.p[i + 5], hw: r.w / 2, seg: i / 3 };
    const m = s.hw + 1; (r.bridge ? decks : r.tunnel ? null : roadGrid)?.add(s, Math.min(s.x0, s.x1) - m, Math.min(s.z0, s.z1) - m, Math.max(s.x0, s.x1) + m, Math.max(s.z0, s.z1) + m);
  }
  const project = (s, x, z) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = dx * dx + dz * dz || 1; let t = ((x - s.x0) * dx + (z - s.z0) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; return { t, d: Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t) }; };
  /** Surface under a body whose feet are at height y. Decks count when they are at most `step` above the feet. */
  function sample(x, z, y = Infinity, step = 1.1) {
    let best = terrain(x, z), deck = null;
    // On a flight of stairs (mapped as bridge steps) you stay on the stairs: the landing beside them must not pull you up, nor hold you back at the top.
    if (y !== Infinity) { let on = null, oh = 0, od = 1e9; for (const s of decks.at(x, z)) { if (s.r.k !== 'steps') continue; const { t, d } = project(s, x, z); if (d > s.hw || ((t === 0 || t === 1) && d > .5)) continue; const h = s.y0 + (s.y1 - s.y0) * t; if (Math.abs(h - y) <= .45 && d < od) { on = s; oh = h; od = d; } } if (on) return oh > best ? { y: oh, deck: on } : { y: best, deck: null }; }
    for (const s of decks.at(x, z)) { const { t, d } = project(s, x, z); if (d > s.hw + .6) continue; const h = s.y0 + (s.y1 - s.y0) * t; if (h <= y + step && h > best) { best = h; deck = s; } }
    return { y: best, deck };
  }
  const height = (x, z, y) => sample(x, z, y).y;
  function normal(x, z, y, e = .8) { const a = height(x - e, z, y), b = height(x + e, z, y), c = height(x, z - e, y), d = height(x, z + e, y); const nx = a - b, nz = c - d, ny = 2 * e, l = Math.hypot(nx, ny, nz); return [nx / l, ny / l, nz / l]; }
  const cover = (x, z) => { const i = Math.floor((x + half) / cell), j = Math.floor((z + half) / cell); return i < 0 || j < 0 || i >= n || j >= n ? 0 : LC[j * n + i]; };
  /** Nearest open-air road segment within r metres, optionally filtered by a predicate on the road. */
  function nearestRoad(x, z, r = 40, ok = () => true) { let b = null, bd = r; for (const g of [roadGrid, decks]) for (const s of g.query(x, z, r)) { if (!ok(s.r)) continue; const { t, d } = project(s, x, z); if (d < bd) { bd = d; b = { seg: s, road: s.r, d, t, x: s.x0 + (s.x1 - s.x0) * t, y: s.y0 + (s.y1 - s.y0) * t, z: s.z0 + (s.z1 - s.z0) * t, yaw: Math.atan2(s.x1 - s.x0, s.z1 - s.z0) }; } } return b; }
  return { terrain, sample, height, normal, cover, coverName: (x, z) => names[cover(x, z)], nearestRoad, project, decks, roadGrid, half };
}
