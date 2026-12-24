// The walking network: mapped footways, generated pavements beside streets, and open squares. No three.js here.
import { Grid } from '../../core/ground.js';
import { rng } from '../../core/util.js';

export const CROSS = 1, STEPS = 2, GREEN = 4, OPEN = 8, DECK = 16, SIDE = 32;
const CARS = /^(primary|secondary|tertiary|residential|unclassified|living_street|service|trunk|motorway|busway)(_link)?$/;
const KERB = /^(primary|secondary|tertiary|residential|unclassified|living_street)$/;
const QUIET = /^(service|residential|living_street|unclassified|tram|tertiary)$/;
const WALK = /^(footway|path|pedestrian|steps)$/;
const GREENS = /^(park|garden|forest|grass|meadow|cemetery|scrub)$/;
const STEP = 1.25;
const PLACE_DARMES = { i: 7, p: [-1026, 504, -966, 497, -966, 544, -1015, 555] }; // mapped only as the streets around it

const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };

/** Cheap point tests shared by the network builder and the running simulation. */
export function createTests(world, ground, collide) {
  const cars = new Grid(12), tracks = new Grid(24), waters = new Grid(12), greens = new Grid(48);
  for (const a of world.areas) {
    if (a.k !== 'water' && !GREENS.test(a.k)) continue;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { x0 = Math.min(x0, a.p[i]); x1 = Math.max(x1, a.p[i]); z0 = Math.min(z0, a.p[i + 1]); z1 = Math.max(z1, a.p[i + 1]); }
    (a.k === 'water' ? waters : greens).add({ a, x0, z0, x1, z1 }, x0, z0, x1, z1);
  }
  for (const g of [ground.roadGrid, ground.decks]) { const seen = new Set(); for (const a of g.m.values()) for (const s of a) { if (seen.has(s)) continue; seen.add(s); const k = s.r.k, m = s.hw + 1.2, x0 = Math.min(s.x0, s.x1) - m, z0 = Math.min(s.z0, s.z1) - m, x1 = Math.max(s.x0, s.x1) + m, z1 = Math.max(s.z0, s.z1) + m; if (!s.r.area && (k === 'tram' || CARS.test(k))) cars.add(s, x0, z0, x1, z1); else if (g === ground.roadGrid && (k === 'rail' || k === 'funicular')) tracks.add(s, x0, z0, x1, z1); } }
  const inArea = (g, x, z) => { for (const { a, x0, z0, x1, z1 } of g.at(x, z)) if (x > x0 && x < x1 && z > z0 && z < z1 && inRing(a.p, x, z) && !(a.h ?? []).some(h => inRing(h, x, z))) return a; return null; };
  const segD = (s, x, z) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0; let t = ((x - s.x0) * dx + (z - s.z0) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - s.x0 - dx * t, ez = z - s.z0 - dz * t; segD.t = t; return Math.sqrt(ex * ex + ez * ez); };
  /** Building footprint test (true = a body here would be inside a wall). */
  function solid(x, z, y) { for (const b of collide.grid.at(x, z)) { const q = b.bb; if (x < q[0] || x > q[2] || z < q[1] || z > q[3] || y > b.r - .3) continue; if (inRing(b.p, x, z) && !(b.h ?? []).some(h => inRing(h, x, z))) return true; } return false; }
  /** Same test for a body's centre and both shoulders, with one bounding-box pass. */
  function solid3(x, z, y, nx, nz) { for (const b of collide.grid.at(x, z)) { const q = b.bb; if (x < q[0] - .4 || x > q[2] + .4 || z < q[1] - .4 || z > q[3] + .4 || y > b.r - .3) continue; return solid(x, z, y) || solid(x + nx, z + nz, y) || solid(x - nx, z - nz, y); } return false; }
  /** Segment of the carriageway or tram track at this level, or null. `pad` widens it. */
  function carriage(x, z, y, pad = 0) {
    let best = null, bd = 1e9;
    for (const s of cars.at(x, z)) {
      const tram = s.r.k === 'tram', hw = tram ? 1.4 : s.hw, d = segD(s, x, z); if (d > hw + pad) continue; if (Math.abs(s.y0 + (s.y1 - s.y0) * segD.t - y) > 2.2) continue;
      if (d - hw < bd) { bd = d - hw; best = s; }
    }
    return best;
  }
  const rails = (x, z, y) => { for (const s of tracks.at(x, z)) if (segD(s, x, z) < 1.8 && Math.abs(s.y0 - y) < 3) return true; return false; };
  const water = (x, z) => ground.cover(x, z) === 3 || ground.cover(x + 1, z) === 3 || ground.cover(x - 1, z) === 3 || ground.cover(x, z + 1) === 3 || ground.cover(x, z - 1) === 3;
  /** May somebody stand here? Used at run time for side steps. */
  function free(x, z, y) {
    if (solid(x, z, y) || solid(x + .3, z, y) || solid(x - .3, z, y) || solid(x, z + .3, y) || solid(x, z - .3, y)) return false;
    const s = ground.sample(x, z, y + .3); if (Math.abs(s.y - y) > .7) return false;
    if (!s.deck && (water(x, z) || rails(x, z, y))) return false;
    return !carriage(x, z, y, .15);
  }
  return { solid, solid3, carriage, water, rails, free, green: (x, z) => inArea(greens, x, z), pond: (x, z) => inArea(waters, x, z), segD, inRing };
}

export async function buildNet(world, ground, collide, breathe = async () => {}) {
  const T = createTests(world, ground, collide);
  const X = [], Y = [], Z = [], road = [], E = []; // E: {a,b,len,lat,f,w}
  const near = new Grid(12), addNode = (x, y, z, inRoad = 0) => { X.push(x); Y.push(y); Z.push(z); road.push(inRoad); return X.length - 1; };
  const osm = new Map();
  const edge = (a, b, lat, f, kind) => { if (a === b) return; const len = Math.hypot(X[b] - X[a], Z[b] - Z[a]); if (len < .05) return; const e = { i: E.length, a, b, len, lat, f, kind, w: 0 }; E.push(e); near.add(e, Math.min(X[a], X[b]), Math.min(Z[a], Z[b]), Math.max(X[a], X[b]), Math.max(Z[a], Z[b])); };
  const st = { s: 0, y: 0, seg: null };
  // 0 = fine, 1 = on a carriageway, 2 = impossible
  const probe = (x, z, y, deck, nx, nz) => {
    st.seg = null; st.y = y; if (T.solid3(x, z, y + .5, nx * .38, nz * .38)) return 2;
    const g = ground.sample(x, z, y + .4); st.y = g.y; if (Math.abs(g.y - y) > 1.3) return 2;
    if (!g.deck && !deck && (T.water(x, z) || T.rails(x, z, y))) return 2;
    if (Math.abs(x) > 2385 || Math.abs(z) > 2385) return 2;
    st.seg = T.carriage(x, z, y, .2); return st.seg ? 1 : 0;
  };
  /** Turn a polyline into nodes and edges, cutting it where nobody can walk. pts: {x,y,z,id?} */
  function lay(pts, { hw, f = 0, kind, deck = false, cross = true, maxCross = 26 }) {
    const D = []; // dense samples
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / STEP)); if (L < .02) continue;
      const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      for (let k = 0; k <= n; k++) { if (k === n && i + 2 < pts.length) continue; const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t; const s = probe(x, z, y, deck, nx, nz); D.push({ x, z, y: st.y, s, seg: st.seg, nx, nz, d: L * t, id: k === 0 ? a.id : k === n ? b.id : undefined, key: k === 0 || k === n }); }
    }
    // reject carriageway runs that are not real crossings
    for (let i = 0; i < D.length; i++) if (D[i].s === 1) {
      let j = i, len = 0; while (j + 1 < D.length && D[j + 1].s === 1) { len += Math.hypot(D[j + 1].x - D[j].x, D[j + 1].z - D[j].z); j++; }
      let ok = cross && len < maxCross; if (ok && len > 4) { const m = D[(i + j) >> 1], q = m.seg, l = Math.hypot(q.x1 - q.x0, q.z1 - q.z0) || 1; const along = Math.abs((-m.nz) * (q.x1 - q.x0) / l * -1 + m.nx * (q.z1 - q.z0) / l * -1); if (along > .85) ok = false; }
      if (!ok) for (let k = i; k <= j; k++) D[k].s = 2; i = j;
    }
    let prev = -1, acc = 0, lat = 9, crossing = 0, last = null, laid = 0;
    for (let i = 0; i < D.length; i++) {
      const p = D[i]; if (p.s === 2) { if (prev >= 0 && last && last !== p && X[prev] !== last.x && last.s !== 2) { const n = addNode(last.x, last.y, last.z, last.s); edge(prev, n, latOf(lat, hw), f | (crossing ? CROSS : 0), kind); } prev = -1; last = p; continue; }
      if (last && last.s !== 2) acc += Math.hypot(p.x - last.x, p.z - last.z);
      if (p.s === 0 && hw > .9) { const e = hw - .3; for (const q of [e, e * .55]) { if (lat <= q) continue; const o = q + .15; if (T.solid(p.x + p.nx * o, p.z + p.nz * o, p.y + .5) || T.solid(p.x - p.nx * o, p.z - p.nz * o, p.y + .5) || T.carriage(p.x + p.nx * o, p.z + p.nz * o, p.y, .1) || T.carriage(p.x - p.nx * o, p.z - p.nz * o, p.y, .1) || Math.abs(ground.height(p.x + p.nx * o, p.z + p.nz * o, p.y + .4) - p.y) > .6 || Math.abs(ground.height(p.x - p.nx * o, p.z - p.nz * o, p.y + .4) - p.y) > .6) lat = q === e ? e * .55 : .12; } }
      const nx = D[i + 1], change = nx && nx.s !== 2 && nx.s !== p.s, after = last && last.s !== 2 && last.s !== p.s && p.s === 0; if (p.s === 1) crossing = 1;
      if (prev < 0 || p.id !== undefined || p.key || acc >= 6 || (change && p.s === 0) || after || i === D.length - 1) {
        let n; if (p.id !== undefined && osm.has(p.id) && Math.hypot(X[osm.get(p.id)] - p.x, Z[osm.get(p.id)] - p.z) < 2.5 && Math.abs(Y[osm.get(p.id)] - p.y) < 1.5) n = osm.get(p.id); else { n = addNode(p.x, p.y, p.z, p.s); if (p.id !== undefined) osm.set(p.id, n); }
        if (prev >= 0) { edge(prev, n, latOf(lat, hw), f | (crossing ? CROSS : 0), kind); laid++; } prev = n; acc = 0; lat = 9; crossing = p.s;
      }
      last = p;
    }
    return laid;
  }
  const latOf = (lat, hw) => Math.max(.1, Math.min(lat, hw - .3));
  // 1. mapped ways
  const mid = r => { const m = (r.p.length / 6 | 0) * 3; return T.green(r.p[m], r.p[m + 2]); };
  const ways = world.roads.filter(r => (WALK.test(r.k) || (/^(track|cycleway)$/.test(r.k) && mid(r))) && !r.tunnel && !r.passage && !r.area && r.w >= 1.2);
  let cnt = 0;
  for (const r of ways) {
    const P = r.p, pts = []; if ((++cnt & 63) === 0) await breathe();
    for (let i = 0; i < P.length; i += 3) {
      const id = r.n?.[i / 3]; pts.push({ x: P[i], y: P[i + 1], z: P[i + 2], id });
      if (i + 3 < P.length) { const L = Math.hypot(P[i + 3] - P[i], P[i + 5] - P[i + 2]), n = Math.ceil(L / 7); for (let k = 1; k < n; k++) pts.push({ x: P[i] + (P[i + 3] - P[i]) * k / n, y: P[i + 1] + (P[i + 4] - P[i + 1]) * k / n, z: P[i + 2] + (P[i + 5] - P[i + 2]) * k / n }); }
    }
    // a footway drawn inside a parallel carriageway really is the pavement: move it to the kerb
    if (!r.bridge) for (let i = 0; i < pts.length; i++) { const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], s = T.carriage(p.x, p.z, p.y, .7); if (!s || s.r.k === 'tram') continue; const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, q = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, c = ((b.x - a.x) * (s.x1 - s.x0) + (b.z - a.z) * (s.z1 - s.z0)) / l / q; if (Math.abs(c) < .86) continue; const nx = -(s.z1 - s.z0) / q, nz = (s.x1 - s.x0) / q, o = (p.x - s.x0) * nx + (p.z - s.z0) * nz; if (Math.abs(o) < .4) continue; const m = Math.sign(o) * (s.hw + .95) - o; p.x += nx * m; p.z += nz * m; }
    const g = r.k === 'path' || !!mid(r);
    lay(pts, { hw: r.w / 2, f: (r.k === 'steps' ? STEPS : 0) | (g ? GREEN : 0) | (r.bridge ? DECK : 0) | (r.k === 'pedestrian' ? OPEN : 0), kind: r.k, deck: !!r.bridge });
  }
  const mapped = E.length;
  const parallel = (x, z, dx, dz, r, lim) => { for (const e of near.query(x, z, r)) { if (e.i >= lim) continue; const s = { x0: X[e.a], z0: Z[e.a], x1: X[e.b], z1: Z[e.b] }; if (T.segD(s, x, z) < r && Math.abs((s.x1 - s.x0) * dx + (s.z1 - s.z0) * dz) / e.len > .8) return true; } return false; };
  // 2. pavements beside streets that have no mapped footway next to them
  for (const r of world.roads) {
    const verge = r.k === 'service' && r.p.length > 12 && !!mid(r); // park drives: walk on the verge
    if (!(KERB.test(r.k) || verge) || r.tunnel || r.bridge || r.area || r.sidewalk === 'no' || r.sidewalk === 'separate') continue; if ((++cnt & 31) === 0) await breathe();
    for (const side of [-1, 1]) {
      if ((r.sidewalk === 'left' && side < 0) || (r.sidewalk === 'right' && side > 0)) continue; // travel direction d, left normal = (dz,-dx) seen from above with z south
      const P = r.p, off = r.w / 2 + (verge ? .7 : .95), C = [];
      for (let i = 0; i < P.length; i += 3) { const L = i + 3 < P.length ? Math.hypot(P[i + 3] - P[i], P[i + 5] - P[i + 2]) : 0, n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k < (L ? n : 1); k++) C.push(L ? [P[i] + (P[i + 3] - P[i]) * k / n, P[i + 1] + (P[i + 4] - P[i + 1]) * k / n, P[i + 2] + (P[i + 5] - P[i + 2]) * k / n] : [P[i], P[i + 1], P[i + 2]]); }
      let run = []; const flush = () => { if (run.length > 1) lay(run, { hw: verge ? .5 : .85, f: verge ? GREEN : SIDE, kind: r.k, maxCross: 14 }); run = []; };
      for (let i = 0; i < C.length; i++) {
        const a = C[Math.max(0, i - 1)], b = C[Math.min(C.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, dx = (b[0] - a[0]) / l, dz = (b[2] - a[2]) / l, x = C[i][0] + dz * side * off, z = C[i][2] - dx * side * off;
        const y = ground.terrain(x, z); if (Math.abs(y - C[i][1]) > .9 || parallel(x, z, dx, dz, 4.5, mapped)) { flush(); continue; } run.push({ x, y, z });
      }
      flush();
    }
  }
  // 3. squares: a loose lattice so that people cross them in any direction
  const rings = [...world.roads.filter(r => r.area && /pedestrian|footway/.test(r.k) && !r.tunnel && !r.bridge).map(r => { const p = []; for (let i = 0; i < r.p.length; i += 3) p.push(r.p[i], r.p[i + 2]); return { i: r.i, p }; }), ...world.areas.filter(a => a.k === 'square').map(a => ({ i: a.i, p: a.p, h: a.h })), PLACE_DARMES];
  const lattice = new Set();
  for (const a of rings) {
    await breathe(); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { x0 = Math.min(x0, a.p[i]); x1 = Math.max(x1, a.p[i]); z0 = Math.min(z0, a.p[i + 1]); z1 = Math.max(z1, a.p[i + 1]); }
    const R = rng(a.i), S = 7, ids = new Map();
    for (let gx = Math.floor(x0 / S); gx * S <= x1; gx++) for (let gz = Math.floor(z0 / S); gz * S <= z1; gz++) {
      const k = gx * 10000 + gz; if (lattice.has(k)) continue; const x = (gx + .5 + (R() - .5) * .5) * S, z = (gz + .5 + (R() - .5) * .5) * S; if (!T.inRing(a.p, x, z) || (a.h ?? []).some(h => T.inRing(h, x, z))) continue;
      const y = ground.terrain(x, z); let ok = true; for (let q = 0; q < 8 && ok; q++) ok = !T.solid(x + Math.sin(q * .785) * 1.2, z + Math.cos(q * .785) * 1.2, y + .5); if (!ok || T.carriage(x, z, y, .8) || T.water(x, z)) continue;
      lattice.add(k); ids.set(k, { x, y, z, id: `q${k}` });
    }
    const before = E.length;
    for (const [k, p] of ids) for (const d of [1, 10000, 10001, 9999]) { const q = ids.get(k + d); if (q && (d < 10001 || R() < .5) && (d !== 9999 || R() < .5)) lay([p, q], { hw: 1.7, f: OPEN, kind: 'square', maxCross: 9 }); }
    for (const p of ids.values()) { let b = null, bd = 8; for (const e of near.query(p.x, p.z, 8)) if (e.i < before) for (const n of [e.a, e.b]) { const d = Math.hypot(X[n] - p.x, Z[n] - p.z); if (d < bd && !road[n]) { bd = d; b = n; } } if (b !== null && osm.has(p.id)) link(osm.get(p.id), b, .4, OPEN); }
  }
  function link(a, b, lat, f, maxCross = 12, zebra = false) {
    const L = Math.hypot(X[b] - X[a], Z[b] - Z[a]); if (L < .05) { return false; } const n = Math.ceil(L / .8), nx = -(Z[b] - Z[a]) / L, nz = (X[b] - X[a]) / L; let c = 0;
    for (let k = 1; k < n; k++) { const t = k / n, s = probe(X[a] + (X[b] - X[a]) * t, Z[a] + (Z[b] - Z[a]) * t, Y[a] + (Y[b] - Y[a]) * t, f & DECK, nx, nz); if (s === 2) return false; if (s === 1) { if (!zebra && !QUIET.test(st.seg.r.k)) return false; c++; } }
    if (c * L / n > maxCross) return false; edge(a, b, lat, f | (c ? CROSS : 0), 'link'); return true;
  }
  // 4. stitch loose ends to whatever is close
  const deg = new Uint8Array(X.length + 10), count = () => { deg.fill(0); for (const e of E) { deg[e.a]++; deg[e.b]++; } }; count();
  const ends = []; for (let i = 0; i < X.length; i++) if (deg[i] === 1 && !road[i]) ends.push(i);
  let q = 0; for (const n of ends) {
    if ((++q & 63) === 0) await breathe(); const own = new Set([n]); for (let hop = 0; hop < 3; hop++) for (const e of near.query(X[n], Z[n], 14)) if (own.has(e.a) || own.has(e.b)) { own.add(e.a); own.add(e.b); }
    const c = new Map(); for (const e of near.query(X[n], Z[n], 11)) for (const m of [e.a, e.b]) if (!own.has(m) && !road[m] && Math.abs(Y[m] - Y[n]) < 1.6) { const d = Math.hypot(X[m] - X[n], Z[m] - Z[n]); if (d < 11) c.set(m, d); }
    let made = 0; for (const [m] of [...c].sort((a, b) => a[1] - b[1]).slice(0, 8)) { if (link(n, m, .15, 0)) { for (const e of near.query(X[m], Z[m], 8)) if (e.a === m || e.b === m) { c.delete(e.a); c.delete(e.b); } if (++made === 2) break; } }
  }
  // zebra crossings between generated pavements
  for (const p of world.points) {
    if (p.v !== 'crossing') continue; const s = T.carriage(p.x, p.z, p.y, 1); if (!s || s.r.k === 'tram') continue; let done = false; for (const e of near.query(p.x, p.z, 5)) if (e.f & CROSS && T.segD({ x0: X[e.a], z0: Z[e.a], x1: X[e.b], z1: Z[e.b] }, p.x, p.z) < 5) done = true; if (done) continue;
    const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, nx = -(s.z1 - s.z0) / l, nz = (s.x1 - s.x0) / l, o = (p.x - s.x0) * nx + (p.z - s.z0) * nz, side = m => { const x = p.x + nx * (m * (s.hw + .95) - o), z = p.z + nz * (m * (s.hw + .95) - o); let b = -1, bd = 7; for (const e of near.query(x, z, 7)) for (const n of [e.a, e.b]) { if (road[n]) continue; const d = Math.hypot(X[n] - x, Z[n] - z), k = Math.sign((X[n] - s.x0) * nx + (Z[n] - s.z0) * nz); if (k === m && d < bd) { bd = d; b = n; } } return b; };
    const a = side(1), b = side(-1); if (a >= 0 && b >= 0) link(a, b, .5, 0, 24, true);
  }
  // 5. drop ends that stop in the road, and fragments too short for a walk
  let live = E.slice();
  for (let again = true; again;) { const d = new Uint8Array(X.length); for (const e of live) { d[e.a]++; d[e.b]++; } const k = live.filter(e => !((road[e.a] && d[e.a] < 2) || (road[e.b] && d[e.b] < 2))); again = k.length < live.length; live = k; }
  const par = Int32Array.from(X, (_, i) => i), root = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }; for (const e of live) par[root(e.a)] = root(e.b);
  const size = new Float32Array(X.length); for (const e of live) size[root(e.a)] += e.len; live = live.filter(e => size[root(e.a)] > 60);
  const adj = X.map(() => null); live.forEach((e, i) => { e.i = i; (adj[e.a] ??= []).push(e); (adj[e.b] ??= []).push(e); });
  // busyness: shops, cafés and stops pull people in
  const busy = new Map(), bk = (x, z) => Math.floor(x / 32) * 1000 + Math.floor(z / 32);
  for (const p of world.points) { const w = p.k === 'shop' ? (p.v === 'vacant' ? 0 : 1) : /restaurant|cafe|bar|pub|fast_food|bank|pharmacy/.test(p.v) ? .8 : /tram_stop|bus_stop/.test(p.v) ? 1 : p.k === 'tourism' ? .5 : 0; if (w) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = bk(p.x + i * 32, p.z + j * 32); busy.set(k, (busy.get(k) ?? 0) + (i || j ? w * .35 : w)); } }
  const cells = new Map();
  for (const e of live) {
    const x = (X[e.a] + X[e.b]) / 2, z = (Z[e.a] + Z[e.b]) / 2, k = bk(x, z), b = Math.min(4, (busy.get(k) ?? 0));
    e.busy = b; e.w = e.f & CROSS ? 0 : e.len * (e.f & STEPS ? .25 : 1) * (e.f & OPEN ? 2.6 : e.f & GREEN ? .45 : .5) * (.3 + b);
    let c = cells.get(k); if (!c) cells.set(k, c = { x: (Math.floor(x / 32) + .5) * 32, z: (Math.floor(z / 32) + .5) * 32, edges: [], w: 0, busy: b }); c.edges.push(e); c.w += e.w;
  }
  const grid = new Grid(16); for (const e of live) grid.add(e, Math.min(X[e.a], X[e.b]) - 2, Math.min(Z[e.a], Z[e.b]) - 2, Math.max(X[e.a], X[e.b]) + 2, Math.max(Z[e.a], Z[e.b]) + 2);
  const nearest = (x, z, r, ok = () => true) => { let b = null, bd = r, bt = 0; for (const e of grid.query(x, z, r)) { if (!ok(e)) continue; const d = T.segD({ x0: X[e.a], z0: Z[e.a], x1: X[e.b], z1: Z[e.b] }, x, z); if (d < bd) { bd = d; b = e; bt = segT(); } } return b && { e: b, d: bd, t: bt, x: X[b.a] + (X[b.b] - X[b.a]) * bt, z: Z[b.a] + (Z[b.b] - Z[b.a]) * bt, y: Y[b.a] + (Y[b.b] - Y[b.a]) * bt }; };
  const segT = () => T.segD.t;
  // 6. shop windows: a spot in front of the facade, reached from the nearest walkway
  let shops = 0;
  for (const p of world.points) {
    if (!(p.k === 'shop' && p.v !== 'vacant') && !/^(cafe|restaurant|bakery)$/.test(p.v)) continue; const n = nearest(p.x, p.z, 16, e => !(e.f & (CROSS | STEPS))); if (!n) continue;
    const dx = p.x - n.x, dz = p.z - n.z, L = Math.hypot(dx, dz); if (L < .6) continue; let s = 0; while (s < L + 3 && !T.solid(n.x + dx / L * s, n.z + dz / L * s, n.y + .5)) s += .25; if (s > L + 2.9) continue; s -= .95; if (s < 0) continue;
    const x = n.x + dx / L * s, z = n.z + dz / L * s; if (!T.free(x, z, n.y) || (s > 1 && T.carriage(n.x + dx / L * s / 2, n.z + dz / L * s / 2, n.y, 0))) continue; (n.e.shops ??= []).push({ t: n.t, x, z, yaw: Math.atan2(dx, dz), used: null }); shops++;
  }
  return { X: Float32Array.from(X), Y: Float32Array.from(Y), Z: Float32Array.from(Z), edges: live, adj, cells, nearest, tests: T, stats: { nodes: X.length, edges: live.length, mapped, shops, km: live.reduce((s, e) => s + e.len, 0) / 1000, cells: cells.size } };
}
