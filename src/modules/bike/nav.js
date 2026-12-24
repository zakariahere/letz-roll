// The rideable street graph: main connected component, nearest safe spot in 3D, and a shortest path (used by tests and the demo robot).
const RAIL = new Set(['rail', 'tram', 'funicular']), NO_BIKE = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link']);
export const isRail = r => RAIL.has(r.k);
const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'trunk_link', 'motorway']);
export const isCar = r => CAR.has(r.k);

export function createNav(world, ground, collide) {
  const up = new Map(), find = a => { let r = a; while (up.get(r) !== r) r = up.get(r); while (up.get(a) !== r) { const n = up.get(a); up.set(a, r); a = n; } return r; };
  const size = new Map(), open = r => !RAIL.has(r.k) && !r.tunnel && !NO_BIKE.has(r.k);
  for (const r of world.roads) { if (!open(r)) continue; for (const n of r.n) if (!up.has(n)) up.set(n, n); for (let i = 1; i < r.n.length; i++) { const a = find(r.n[0]), b = find(r.n[i]); if (a !== b) up.set(a, b); } }
  for (const n of up.keys()) { const f = find(n); size.set(f, (size.get(f) ?? 0) + 1); }
  let main = null, best = 0; for (const [k, v] of size) if (v > best) { best = v; main = k; }
  const connected = r => up.has(r.n[0]) && find(r.n[0]) === main, rideable = r => open(r) && r.k !== 'steps' && connected(r);

  /** Closest free place on a rideable way. Height counts, so a reset in the gorge does not jump up to the bridge. */
  function nearest(x, y, z, yaw = null, max = 700) {
    for (let r = 40; r <= max; r *= 2) {
      const c = []; for (const g of [ground.roadGrid, ground.decks]) for (const s of g.query(x, z, r)) { if (!rideable(s.r) || Math.abs(s.y1 - s.y0) > .4 + .5 * Math.hypot(s.x1 - s.x0, s.z1 - s.z0)) continue; const { t, d } = ground.project(s, x, z); if (d > r) continue; const sy = s.y0 + (s.y1 - s.y0) * t, dy = y === null ? 0 : Math.max(0, Math.abs(sy - y) - 1.5); c.push({ s, t, cost: d + dy * 2.5 + (s.r.k === 'service' || s.r.k === 'path' ? 2 : 0) }); }
      c.sort((a, b) => a.cost - b.cost);
      for (const { s, t } of c.slice(0, 60)) {
        const px = s.x0 + (s.x1 - s.x0) * t, pz = s.z0 + (s.z1 - s.z0) * t, py = s.y0 + (s.y1 - s.y0) * t; let a = Math.atan2(s.x1 - s.x0, s.z1 - s.z0);
        if (yaw !== null && Math.cos(a - yaw) < 0) a += Math.PI; // keep facing roughly the same way
        for (const off of isCar(s.r) ? [s.hw * .5, 0] : [0]) { const qx = px - Math.cos(a) * off, qz = pz + Math.sin(a) * off, g = ground.sample(qx, qz, py + .4); if (Math.abs(g.y - py) > 1.2) continue; if (collide.resolve(qx, qz, .5, g.y + .3).hit || collide.resolve(qx + Math.sin(a) * 1.6, qz + Math.cos(a) * 1.6, .4, g.y + .3).hit) continue; return { x: qx, y: g.y, z: qz, yaw: a, road: s.r }; }
      }
    }
    return null;
  }

  let adj = null; const at = new Map();
  /** Node key. A node where one way ends high above another (a lift, a platform stair) is one place per level, not a connection. */
  const level = (r, i) => { const n = r.n[i], y = r.p[i * 3 + 1]; for (let k = n; ; k += '^') { const q = at.get(k); if (!q || Math.abs(q[1] - y) < 1.4) return k; } };
  function build() { adj = new Map(); for (const r of world.roads) { if (!rideable(r)) continue; const P = r.p; for (let i = 0; i < r.n.length; i++) { const n = level(r, i); at.set(n, [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); if (i) { const m = level(r, i - 1), d = Math.hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 2] - P[i * 3 - 1]); if (Math.abs(P[i * 3 + 1] - P[i * 3 - 2]) > .4 + d * .5) continue; /* a lift or a cliff in the map data, not a road */ const tight = !isCar(r) && collide.blocks(P, i * 3) ? 8 : 1, k = tight * (isCar(r) || r.k === 'cycleway' ? 1 : r.k === 'pedestrian' ? 1.1 : r.k === 'footway' ? 1.4 : 1.7); (adj.get(n) ?? adj.set(n, []).get(n)).push([m, d * k]); (adj.get(m) ?? adj.set(m, []).get(m)).push([n, d * k]); } } }
    const seen = new Set(); let big = []; for (const n of at.keys()) { if (seen.has(n)) continue; const q = [n]; seen.add(n); for (let i = 0; i < q.length; i++) for (const [m] of adj.get(q[i]) ?? []) if (!seen.has(m)) { seen.add(m); q.push(m); } if (q.length > big.length) big = q; } const keep = new Set(big); for (const n of [...at.keys()]) if (!keep.has(n)) at.delete(n); } // ends of a route must not lie on an island that only stairs reach
  const nodeNear = (x, z) => { let b = null, bd = 1e9; for (const [n, p] of at) { const d = Math.hypot(p[0] - x, p[2] - z); if (d < bd) { bd = d; b = n; } } return b; };
  /** Shortest ride from a to b ([x,z] each) as a list of [x,y,z]. */
  function route(a, b) {
    if (!adj) build(); const s = nodeNear(...a), e = nodeNear(...b), E = at.get(e), D = new Map([[s, 0]]), from = new Map(), heap = [[0, s]], done = new Set();
    const push = v => { let i = heap.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; } heap[i] = v; };
    const pop = () => { const t = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return t; };
    while (heap.length) { const [, n] = pop(); if (n === e) break; if (done.has(n)) continue; done.add(n); for (const [m, w] of adj.get(n)) { const d = D.get(n) + w; if (d < (D.get(m) ?? 1e12)) { D.set(m, d); from.set(m, n); const p = at.get(m); push([d + Math.hypot(p[0] - E[0], p[2] - E[2]), m]); } } }
    if (!D.has(e)) return null; const o = []; for (let n = e; n !== undefined; n = from.get(n)) o.push(at.get(n)); return o.reverse();
  }
  return { nearest, route, rideable, connected };
}
