// Street network -> triangles. Pure logic, no three.js: tested in tests/roads.test.mjs.
// Stages are painted in order without depth writes: 0 ground (paths, pavements, squares), 1 carriageways, 2 kerbs and paint.
import { Grid } from '../../core/ground.js';
import { L } from './textures.js';

export const RANK = { motorway: 8, motorway_link: 7, trunk: 7, trunk_link: 6, primary: 6, primary_link: 5, secondary: 5, secondary_link: 5, tertiary: 4, tertiary_link: 4, unclassified: 3, residential: 3, living_street: 2, service: 1 };
const PATHS = { track: 1, path: 1, footway: 2, pedestrian: 4, cycleway: 3 };
const LIFT = { path: .04, pave: .085, road: .03 }, PAVE_W = 1.9, STEP = 2;
const SURF = { asphalt: L.ASPHALT, sett: L.SETT, cobblestone: L.SETT, unhewn_cobblestone: L.SETT, 'cobblestone:flattened': L.SETT, paving_stones: L.SLAB, paved: L.SLAB, concrete: L.CONCRETE, 'concrete:plates': L.CONCRETE, 'concrete:lanes': L.CONCRETE, 'concrete:pebbles': L.CONCRETE, 'concrete:pebble': L.CONCRETE, metal: L.CONCRETE, gravel: L.GRAVEL, fine_gravel: L.GRAVEL, compacted: L.GRAVEL, pebblestone: L.GRAVEL, ground: L.DIRT, dirt: L.DIRT, unpaved: L.DIRT, mud: L.DIRT, grass: L.DIRT, woodchips: L.DIRT, sand: L.DIRT, rock: L.DIRT, down: L.DIRT, wood: L.WOOD, grass_paver: L.GRAVEL, tartan: L.RED };
const DEF = { track: L.GRAVEL, path: L.DIRT, footway: L.SLAB, pedestrian: L.FLAG, cycleway: L.RED };
const hash = i => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const sm = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

/** Growing vertex buffer. */
export class Buf {
  constructor() { this.n = 0; this.t = 0; this.cap = 0; this.icap = 0; this.grow(256); this.growI(600); }
  grow(c) { const g = (A, o, k) => { const a = new A(c * k); if (o) a.set(o); return a; }; this.pos = g(Float32Array, this.pos, 3); this.nor = g(Int8Array, this.nor, 4); this.uv = g(Float32Array, this.uv, 2); this.dat = g(Uint8Array, this.dat, 4); this.cap = c; }
  growI(c) { const a = new Uint32Array(c); if (this.idx) a.set(this.idx); this.idx = a; this.icap = c; }
  v(x, y, z, nx, ny, nz, u, v, layer, shade = 1, hw = 0, lane = 0) {
    if (this.n === this.cap) this.grow(this.cap * 2); const i = this.n++, a = i * 3, b = i * 4;
    this.pos[a] = x; this.pos[a + 1] = y; this.pos[a + 2] = z; this.nor[b] = nx * 127; this.nor[b + 1] = ny * 127; this.nor[b + 2] = nz * 127; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.dat[b] = layer; this.dat[b + 1] = Math.min(255, shade * 128); this.dat[b + 2] = Math.min(255, Math.round(hw * 10)); this.dat[b + 3] = Math.min(255, Math.round(lane * 40)); return i;
  }
  tri(a, b, c) { if (this.t + 3 > this.icap) this.growI(this.icap * 2); this.idx[this.t++] = a; this.idx[this.t++] = b; this.idx[this.t++] = c; }
  /** Triangle wound to face up. */
  up(a, b, c) { const p = this.pos, a3 = a * 3, b3 = b * 3, c3 = c * 3, k = (p[b3 + 2] - p[a3 + 2]) * (p[c3] - p[a3]) - (p[b3] - p[a3]) * (p[c3 + 2] - p[a3 + 2]); if (k > 1e-7) this.tri(a, b, c); else if (k < -1e-7) this.tri(a, c, b); }
}

export async function buildNetwork(world, ground, { cell = 240, breathe = async () => {}, coverName = ground.coverName, trims = new Map() } = {}) {
  const chunks = new Map(), T = ground.terrain, P = { x: 0, z: 0, nx: 0, nz: 0, hw: 0, hl: 0, hr: 0 };
  const buf = (x, z, stage) => { const i = Math.floor(x / cell), j = Math.floor(z / cell), k = i * 1000 + j; let c = chunks.get(k); if (!c) chunks.set(k, c = { x: (i + .5) * cell, z: (j + .5) * cell, s: [null, null, null] }); return c.s[stage] ??= new Buf(); };
  const nrm = [0, 1, 0], normal = (x, z) => { const e = 1.2, a = T(x - e, z) - T(x + e, z), c = T(x, z - e) - T(x, z + e), l = 1 / Math.hypot(a, 2 * e, c); nrm[0] = a * l; nrm[1] = 2 * e * l; nrm[2] = c * l; return nrm; };

  const BUILT = world.meta.landcover.building;
  // ---------- 1. ways: smoothed centre lines with a width at every point
  const ways = [], nodes = new Map(), nodesP = new Map();
  for (const r of world.roads) {
    const rank = RANK[r.k] ?? 0; if (!rank && !PATHS[r.k]) continue; if (r.tunnel || r.area) continue;
    const pts = []; for (let i = 0; i < r.p.length; i += 3) { const x = r.p[i], z = r.p[i + 2], q = pts.at(-1); if (q && Math.hypot(q.x - x, q.z - z) < .05) { q.alias = r.n[i / 3]; continue; } pts.push({ x, z, n: r.n[i / 3] }); }
    if (pts.length < 2) continue;
    if (!r.bridge) for (const e of [0, 1]) { const d = trims.get(e ? r.n.at(-1) : r.n[0]); if (!d) continue; let left = d; if (e) pts.reverse(); while (pts.length > 1) { const a = pts[0], b = pts[1], l = Math.hypot(b.x - a.x, b.z - a.z); if (l > left + .5) { a.x += (b.x - a.x) * left / l; a.z += (b.z - a.z) * left / l; break; } if (pts.length === 2) break; left = Math.max(0, left - l); pts.shift(); } if (e) pts.reverse(); } // stop at the tunnel mouth
    const hw0 = Math.min(r.w, r.k === 'cycleway' ? 3.2 : r.k === 'footway' || r.k === 'path' ? 4 : 30) / 2, w = { r, rank, hw: hw0, raw: pts, pair: [null, null], ends: [pts[0].n, pts.at(-1).n], hwEnd: [hw0, hw0], skip: !!r.bridge }; ways.push(w);
    pts.forEach((p, i) => { for (const id of p.alias != null ? [p.n, p.alias] : [p.n]) { const m = rank ? nodes : nodesP; const a = m.get(id) ?? m.set(id, []).get(id); if (i > 0) a.push({ w, i, d: -1 }); if (i < pts.length - 1) a.push({ w, i, d: 1 }); } });
  }
  const dirOf = l => { const p = l.w.raw[l.i], q = l.w.raw[l.i + l.d], h = Math.hypot(q.x - p.x, q.z - p.z); return [(q.x - p.x) / h, (q.z - p.z) / h]; };
  // pair up way ends that continue each other
  for (const m of [nodes, nodesP]) for (const legs of m.values()) {
    const ends = legs.filter(l => (l.i === 0 && l.d === 1) || (l.i === l.w.raw.length - 1 && l.d === -1)); if (ends.length < 2) continue;
    const c = []; for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) { if (ends[a].w === ends[b].w) continue; const A = dirOf(ends[a]), B = dirOf(ends[b]), dot = A[0] * B[0] + A[1] * B[1], dr = Math.abs(ends[a].w.rank - ends[b].w.rank); if (dot > (legs.length === 2 ? -.2 : -.8) || (legs.length > 2 && dr > 1)) continue; c.push([-dot + (ends[a].w.r.name && ends[a].w.r.name === ends[b].w.r.name ? .4 : 0) - dr * .15, ends[a], ends[b]]); }
    c.sort((p, q) => q[0] - p[0]); const used = new Set();
    for (const [, a, b] of c) { if (used.has(a) || used.has(b)) continue; used.add(a); used.add(b); const ea = a.i === 0 ? 0 : 1, eb = b.i === 0 ? 0 : 1; a.w.pair[ea] = { w: b.w, e: eb, dir: dirOf(b) }; b.w.pair[eb] = { w: a.w, e: ea, dir: dirOf(a) }; const h = a.w.skip ? a.w.hw : b.w.skip ? b.w.hw : (a.w.hw + b.w.hw) / 2; a.w.hwEnd[ea] = h; b.w.hwEnd[eb] = h; }
  }
  for (const w of ways) shape(w, w.rank ? nodes : nodesP);
  for (const w of ways) if (!w.skip) { // never spill over a wall: pull each edge in where the ground breaks away sideways
    const n = Math.max(1, Math.ceil(w.L / STEP)), lim = [new Float32Array(n + 1), new Float32Array(n + 1)];
    for (let i = 0; i <= n; i++) { const p = at(w, w.L * i / n), y = T(p.x, p.z), l = Math.hypot(p.nx, p.nz); for (const g of [0, 1]) { const sg = g ? 1 : -1; let h = p.hw; while (h > p.hw * .45 && Math.abs(T(p.x + p.nx * h * sg, p.z + p.nz * h * sg) - y) > (w.rank ? .14 * h + .12 : .3 * h + .2)) h -= p.hw * .11; lim[g][i] = h / p.hw; } }
    let cut = false; for (const a of lim) { if (a.every(v => v === 1)) continue; cut = true; for (let i = 1; i <= n; i++) a[i] = Math.min(a[i], a[i - 1] + .1); for (let i = n - 1; i >= 0; i--) a[i] = Math.min(a[i], a[i + 1] + .1); } if (cut) w.lim = lim;
  }
  // chains: one id and a running distance along through-roads, so dashes keep their rhythm
  let chain = 0;
  for (const w0 of ways) if (w0.chain == null) {
    let w = w0, e = 0; const seen = new Set([w]); while (w.pair[e] && !seen.has(w.pair[e].w)) { const p = w.pair[e]; w = p.w; seen.add(w); e = 1 - p.e; } // e = the open end
    let d = 0; chain++; for (;;) { w.chain = chain; w.v0 = e === 0 ? d : d + w.L; w.sg = e === 0 ? 1 : -1; d += w.L; const p = w.pair[1 - e]; if (!p || p.w.chain != null) break; w = p.w; e = p.e; }
  }
  await breathe();

  // ---------- 2. where is there carriageway? Used to cut kerbs and paint at junctions
  const grid = new Grid(14), corners = new Grid(14), cars = ways.filter(w => w.rank && !w.skip), feet = ways.filter(w => !w.rank && !w.skip);
  for (const w of ways) if (w.rank) for (let i = 0; i + 1 < w.pts.length; i++) { const a = w.pts[i], b = w.pts[i + 1], m = Math.max(a.hw, b.hw); grid.add({ w, a, b, dx: b.x - a.x, dz: b.z - a.z, l2: (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, end: (i === 0 && !w.pair[0] ? 1 : 0) | (i === w.pts.length - 2 && !w.pair[1] ? 2 : 0) }, Math.min(a.x, b.x) - m, Math.min(a.z, b.z) - m, Math.max(a.x, b.x) + m, Math.max(a.z, b.z) + m); }
  /** Is this point on a carriageway? `ok(way)` picks which ways count. */
  const onRoad = (x, z, margin, self, minRank = 1, chainId = -1) => {
    for (const s of grid.at(x, z)) { if (s.w === self || s.w.rank < minRank || s.w.chain === chainId) continue; let t = ((x - s.a.x) * s.dx + (z - s.a.z) * s.dz) / s.l2; if ((t < 0 && s.end & 1) || (t > 1 && s.end & 2)) continue; t = t < 0 ? 0 : t > 1 ? 1 : t; if (Math.hypot(x - s.a.x - s.dx * t, z - s.a.z - s.dz * t) < s.a.hw + (s.b.hw - s.a.hw) * t - margin) return true; }
    return false;
  };
  const inCorner = (x, z) => { for (const c of corners.at(x, z)) { const s = (ax, az, bx, bz) => (bx - ax) * (z - az) - (bz - az) * (x - ax), a = s(c.x1, c.z1, c.cx, c.cz), b = s(c.cx, c.cz, c.x2, c.z2), d = s(c.x2, c.z2, c.x1, c.z1), e = 1.2; if (((a >= -e && b >= -e && d >= -e) || (a <= e && b <= e && d <= e)) && Math.hypot(x - c.ox, z - c.oz) > c.r + .06) return true; } return false; };

  // ---------- 3. mesh helpers
  /** Drape a grid of rows on the ground. row(i) fills R with x,z per column; rows that lie flat between their neighbours are dropped. */
  const MAXC = 14, rows = []; const newRow = () => ({ x: new Float64Array(MAXC), y: new Float64Array(MAXC), z: new Float64Array(MAXC), u: new Float64Array(MAXC), v: 0, hw: 0 });
  const row = i => rows[i] ??= newRow();
  function emit(count, nc, stage, layer, shade, lane, tol = .012) {
    let i = 0, prev = null, b = null, base = 0;
    const put = k => { const R = rows[k], bb = b, s = bb.n, m = normal((R.x[0] + R.x[nc - 1]) / 2, (R.z[0] + R.z[nc - 1]) / 2); for (let c = 0; c < nc; c++) { bb.v(R.x[c], R.y[c], R.z[c], m[0], m[1], m[2], R.u[c], R.v, layer, shade, R.hw, lane); } return s; };
    while (i < count - 1) {
      let j = i + 1; // extend while the skipped rows stay close to the straight line
      for (let k = i + 2; k < count && k <= i + 5; k++) { let ok = true; const A = rows[i], B = rows[k], dv = B.v - A.v || 1; for (let q = i + 1; ok && q < k; q++) { const Q = rows[q], f = (Q.v - A.v) / dv; for (let c = 0; c < nc; c++) { const e = Q.y[c] - (A.y[c] + (B.y[c] - A.y[c]) * f); if (e > tol || e < -.04 || Math.abs(Q.x[c] - A.x[c] - (B.x[c] - A.x[c]) * f) > .03 || Math.abs(Q.z[c] - A.z[c] - (B.z[c] - A.z[c]) * f) > .03) { ok = false; break; } } } if (!ok) break; j = k; }
      const nb = buf((rows[i].x[0] + rows[j].x[0]) / 2, (rows[i].z[0] + rows[j].z[0]) / 2, stage); if (nb !== b) { b = nb; base = put(i); }
      const nx = put(j); for (let c = 0; c + 1 < nc; c++) { b.up(base + c, base + c + 1, nx + c); b.up(base + c + 1, nx + c + 1, nx + c); } base = nx; i = j;
    }
  }
  
  /** Point and sideways direction (right of travel) at distance s along a way. */
  function at(w, s) { const S = w.S, p = w.pts; let i = w.hint ?? 0; if (i >= S.length - 1 || S[i] > s) i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; w.hint = i; const a = p[i], b = p[i + 1], t = Math.max(0, Math.min(1, (s - S[i]) / (S[i + 1] - S[i]))); P.x = a.x + (b.x - a.x) * t; P.z = a.z + (b.z - a.z) * t; P.nx = a.nx + (b.nx - a.nx) * t; P.nz = a.nz + (b.nz - a.nz) * t; P.hw = P.hl = P.hr = a.hw + (b.hw - a.hw) * t; if (w.lim) { const u = Math.max(0, Math.min(.9999, s / w.L)) * (w.lim[0].length - 1), k = u | 0, f = u - k; P.hl *= w.lim[0][k] * (1 - f) + w.lim[0][k + 1] * f; P.hr *= w.lim[1][k] * (1 - f) + w.lim[1][k + 1] * f; } return P; }
  /** Sample distances: every vertex of the line plus steps of at most 2 m. */
  const stops = (w, s0, s1) => { const o = [s0]; for (let i = 0; i < w.S.length; i++) { const e = Math.min(w.S[i], s1); if (e <= s0 + .02) continue; const a = o.at(-1), n = Math.ceil((e - a) / STEP - .01); for (let k = 1; k <= n; k++) o.push(a + (e - a) * k / n); if (w.S[i] >= s1) break; } return o; };
  /** A band between two sideways offsets, as fractions of the half width plus metres. */
  function band(w, s0, s1, f0, m0, f1, m1, stage, layer, lift, shade = 1, lane = 0, fade = 0, flipV = false) {
    if (s1 - s0 < .05) return; const ss = stops(w, s0, s1), wide = Math.abs((f1 - f0) * w.hw + m1 - m0), nc = Math.min(MAXC, Math.max(2, Math.ceil(wide / 2.3) + 1));
    ss.forEach((s, i) => { const p = at(w, s), R = row(i); R.v = s; R.hw = fade ? p.hw : 0; for (let c = 0; c < nc; c++) { const t = c / (nc - 1), o = Math.max(-p.hl, Math.min(p.hr, (f0 * (f0 < 0 ? p.hl : p.hr) + m0) * (1 - t) + (f1 * (f1 < 0 ? p.hl : p.hr) + m1) * t)), x = p.x + p.nx * o, z = p.z + p.nz * o; R.x[c] = x; R.z[c] = z; R.y[c] = T(x, z) + lift; R.u[c] = o; } });
    emit(ss.length, nc, stage, layer, shade, lane);
  }
  const fan = (x, z, r, stage, layer, lift, shade) => { const b = buf(x, z, stage), n = 12, m = normal(x, z), c = b.v(x, T(x, z) + lift, z, m[0], m[1], m[2], x, z, layer, shade); let q = -1, f = -1; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, k = b.v(X, T(X, Z) + lift, Z, m[0], m[1], m[2], X, Z, layer, shade); if (q >= 0) b.up(c, q, k); q = k; } };

  /** Streets without kerbs run on up to the house fronts: fill from the edge to the wall where one is close. */
  function apron(w, stage, layer, lift, shade) {
    const ss = stops(w, 0, w.L), W = new Float64Array(ss.length);
    for (const g of [-1, 1]) {
      let any = false; ss.forEach((s, i) => { const p = at(w, s), h = g > 0 ? p.hr : p.hl, y = T(p.x, p.z); W[i] = 0; for (let o = .3; o <= 5.2; o += .6) { const x = p.x + p.nx * (h + o) * g, z = p.z + p.nz * (h + o) * g; if (Math.abs(T(x, z) - y) > .15 * (h + o) + .15) break; if (ground.cover(x, z) === BUILT) { W[i] = o + 1; any = true; break; } } });
      if (!any) continue; ss.forEach((s, i) => { const p = at(w, s), h = g > 0 ? p.hr : p.hl, R = row(i); R.v = s; R.hw = 0; for (let c = 0; c < 3; c++) { const o = (h - .1 + (W[i] + .1) * c / 2) * g; R.x[c] = p.x + p.nx * o; R.z[c] = p.z + p.nz * o; R.y[c] = T(R.x[c], R.z[c]) + lift; R.u[c] = o; } }); emit(ss.length, 3, stage, layer, shade, 0, .02);
    }
  }
  /** Stretches of a path that lie on ground one could walk on. Galleries and lifts mapped across a cliff are left out instead of draping down the rock. */
  function walkable(w) {
    const n = Math.max(1, Math.ceil(w.L)), bad = new Uint8Array(n + 1), lim = +w.r.layer > 0 ? .62 : .45; let any = false;
    for (let i = 0; i <= n; i++) { const s = w.L * i / n, y0 = at(w, Math.max(0, s - 1.5)), a = T(y0.x, y0.z), y1 = at(w, Math.min(w.L, s + 1.5)), b = T(y1.x, y1.z), p = at(w, s); if (normal(p.x, p.z)[1] < lim || Math.abs(b - a) > 2.7) { bad[i] = 1; any = true; } }
    if (!any) return [[0, w.L]]; const out = []; let st = -1;
    for (let i = 0; i <= n; i++) { const g = !bad[i] && !bad[i - 1] && !bad[i + 1]; if (g && st < 0) st = i; if ((!g || i === n) && st >= 0) { const e = g ? i : i - 1; if (e - st >= 3) out.push([w.L * st / n, w.L * e / n]); st = -1; } }
    return out;
  }
  // ---------- 4. paths and pavements
  const layerOf = r => SURF[r.surface] ?? DEF[r.k] ?? (r.k === 'living_street' ? L.SLAB : L.ASPHALT);
  feet.sort((a, b) => PATHS[a.r.k] - PATHS[b.r.k]);
  for (const w of feet) {
    const r = w.r; let layer = layerOf(r), shade = .95 + hash(r.i) * .1; if (r.k === 'cycleway') { if (layer === L.ASPHALT) layer = L.RED; if (layer === L.RED && w.L < 12) layer = L.SLAB; } if (r.k === 'footway' && layer === L.ASPHALT) shade *= 1.28; if (r.k === 'pedestrian' && layer === L.SLAB) layer = L.FLAG;
    if (r.k === 'pedestrian') apron(w, 0, layer, LIFT.path, shade);
    for (const [a, b] of walkable(w)) band(w, a, b, -1, 0, 1, 0, 0, layer, LIFT.path, shade, 0, 1); w.layer = layer; w.shade = shade;
  }
  for (const legs of nodesP.values()) { if (legs.length < 2) continue; const live = legs.filter(l => !l.w.skip); if (live.length < 2 || live.some(l => l.w.layer !== live[0].w.layer) || live.every(l => l.w.pair[l.d === 1 ? 0 : 1] || (l.i > 0 && l.i < l.w.raw.length - 1))) continue; const h = live.map(l => l.w).sort((a, b) => b.hw - a.hw), w = h[1]; if (w.layer === L.DIRT) continue; const p = live[0].w.raw[live[0].i]; if (normal(p.x, p.z)[1] < .5) continue; fan(p.x, p.z, w.hw * .98, 0, w.layer, LIFT.path, w.shade); }
  await breathe();
  // which sides carry a pavement
  for (const w of cars) {
    const r = w.r, t = r.sidewalk; let R = true, Lf = true;
    if (t === 'no') R = Lf = false; else if (t === 'right') Lf = false; else if (t === 'left') R = false;
    else if (t !== 'both' && t !== 'yes') { if (w.rank <= 1 || w.rank >= 7 || /_link$/.test(r.k)) R = Lf = false; else { // untagged: only where the city is
      const m = at(w, w.L / 2), wild = o => /grass|forest|farmland|rock|dirt/.test(coverName(m.x + m.nx * o, m.z + m.nz * o) ?? ''), g = w.hw + 7; const x = m.x, z = m.z, nx = m.nx, nz = m.nz, wd = o => /grass|forest|farmland|rock/.test(coverName(x + nx * o, z + nz * o) ?? ''); if (wd(g) && wd(g + 8)) R = false; if (wd(-g) && wd(-g - 8)) Lf = false; } }
    if (w.rank === 2 && r.surface !== 'asphalt') R = Lf = false; // shared surface: no kerbs
    w.side = [Lf, R]; w.layer = layerOf(r); w.shade = .97 + hash(r.i) * .05;
  }
  /** Raised pavement and kerb along a polyline of {x,z,nx,nz} where n points away from the road. */
  const paveRow = (pl, wmax) => { const n = pl.length, W = new Float64Array(n); for (let i = 0; i < n; i++) { const p = pl[i], y = T(p.x, p.z); let q = wmax; while (q > .7 && Math.abs(T(p.x + p.nx * q, p.z + p.nz * q) - y) > .3 * q + .05) q -= .4; W[i] = Math.max(.6, q); } for (let k = 0; k < 2; k++) for (let i = 1; i < n - 1; i++) W[i] = Math.min(W[i], (W[i - 1] + W[i + 1]) / 2 + .12);
    if (wmax > 1.8) for (let i = 0; i < n; i++) if (W[i] > 1.4) { const p = pl[i]; for (let o = 2; o <= 5.6; o += .6) { const x = p.x + p.nx * o, z = p.z + p.nz * o; if (Math.abs(T(x, z) - T(p.x, p.z)) > .2 * o + .1) break; if (ground.cover(x, z) === BUILT) { W[i] = o + 1; break; } } } // pave right up to the house fronts
    return W; };
  function pave(pl, wmax, v0 = 0) { const W = paveRow(pl, wmax); let v = v0; const cols = Math.max(...W) > 2.4 ? 3 : 2; pl.forEach((p, i) => { const R = row(i); if (i) v += Math.hypot(p.x - pl[i - 1].x, p.z - pl[i - 1].z); R.v = v; R.hw = 0; for (let c = 0; c < cols; c++) { const o = c ? W[i] * c / (cols - 1) : -.05; R.x[c] = p.x + p.nx * o; R.z[c] = p.z + p.nz * o; R.y[c] = T(R.x[c], R.z[c]) + LIFT.pave; R.u[c] = o; } }); emit(pl.length, cols, 0, L.SLAB, .93, 0, .02); }
  let kerbM = 0;
  function kerb(pl, clip) {
    const seg = (a, b) => { // one stone run: top strip and the face towards the road
      kerbM += Math.hypot(a.x - b.x, a.z - b.z); const B = buf(a.x, a.z, 2), id = []; for (const p of [a, b]) { const y = T(p.x, p.z), ox = p.x + p.nx * .17, oz = p.z + p.nz * .17, yo = Math.max(y, T(ox, oz)) + LIFT.pave, m = normal(p.x, p.z), v = p.s; id.push(B.v(p.x, y + LIFT.road - .01, p.z, -p.nx, .1, -p.nz, 0, v, L.KERB, .8), B.v(p.x, y + LIFT.pave, p.z, -p.nx, .1, -p.nz, .1, v, L.KERB, .8), B.v(p.x, y + LIFT.pave, p.z, m[0], m[1], m[2], .1, v, L.KERB, 1.06), B.v(ox, yo, oz, m[0], m[1], m[2], .3, v, L.KERB, 1.06)); }
      const cr = (b.x - a.x) * a.nz - (b.z - a.z) * a.nx; // which way round is the face?
      if (cr > 0) { B.tri(id[0], id[1], id[4]); B.tri(id[1], id[5], id[4]); } else { B.tri(id[0], id[4], id[1]); B.tri(id[1], id[4], id[5]); }
      B.up(id[2], id[3], id[6]); B.up(id[3], id[7], id[6]);
    };
    const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t, s: a.s + (b.s - a.s) * t });
    const out = p => clip(p.x, p.z) || clip(p.x + p.nx * .5, p.z + p.nz * .5), cut = pl.map(out); let start = null, last = null;
    const flat = (a, m, b) => { const f = (m.s - a.s) / (b.s - a.s || 1); return b.s - a.s < 8.1 && Math.abs(T(m.x, m.z) - T(a.x, a.z) * (1 - f) - T(b.x, b.z) * f) < .012 && Math.abs(m.x - a.x - (b.x - a.x) * f) < .025 && Math.abs(m.z - a.z - (b.z - a.z) * f) < .025; };
    const flush = () => { if (start && last && last !== start) seg(start, last); start = last = null; };
    const add = p => { if (!start) { start = p; return; } if (last && !(mid.every(m => flat(start, m, p)) && flat(start, last, p))) { seg(start, last); start = last; mid.length = 0; } else if (last) mid.push(last); last = p; }; const mid = [];
    for (let i = 0; i < pl.length; i++) {
      if (i && cut[i] !== cut[i - 1]) { let lo = 0, hi = 1; for (let k = 0; k < 6; k++) { const t = (lo + hi) / 2, m = mix(pl[i - 1], pl[i], t); if (out(m) === cut[i - 1]) lo = t; else hi = t; } add(mix(pl[i - 1], pl[i], (lo + hi) / 2)); if (cut[i]) { flush(); mid.length = 0; } }
      if (!cut[i]) add(pl[i]);
    } flush();
  }

  // ---------- 5. junction corners: rounded kerb lines
  const cornersList = [];
  for (const legs of nodes.values()) {
    if (legs.length < 3) continue; const A = legs.filter(l => !l.w.skip).map(l => { const d = dirOf(l), p = l.w.raw, H = l.w.pts; let len = 0, i = l.i; for (; i + l.d >= 0 && i + l.d < p.length; i += l.d) { const h = Math.hypot(p[i + l.d].x - p[i].x, p[i + l.d].z - p[i].z), c = ((p[i + l.d].x - p[i].x) * d[0] + (p[i + l.d].z - p[i].z) * d[1]) / h; if (c < .985) break; len += h; } const e = l.i === 0 ? 0 : l.i === p.length - 1 ? 1 : -1; return { l, w: l.w, d, a: Math.atan2(d[1], d[0]), len, h: e < 0 ? l.w.hw : l.w.hwEnd[e], x: p[l.i].x, z: p[l.i].z }; }).sort((a, b) => a.a - b.a);
    if (A.length < 2) continue;
    for (let k = 0; k < A.length; k++) {
      const a = A[k], b = A[(k + 1) % A.length]; let th = b.a - a.a; if (th <= 0) th += 6.283185; if (th < .38 || th > 2.7) continue; if (a.w.rank < 2 && b.w.rank < 2 && a.w.r.service === 'parking_aisle') continue;
      const s = Math.sin(th), c = Math.cos(th), t = (b.h + a.h * c) / s, u = (a.h + b.h * c) / s; if (t < 0 || u < 0) continue; const m = Math.min(a.w.rank, b.w.rank), room = Math.min(a.len * .92 - t, b.len * .92 - u, 11), tn = Math.tan(th / 2);
      let r = m >= 4 ? 7 : m >= 3 ? 5 : m === 2 ? 3.2 : 2.2; r = Math.min(r, room * tn); if (r < .5) continue; const q = r / tn;
      const cx = a.x + a.d[0] * t - a.d[1] * a.h, cz = a.z + a.d[1] * t + a.d[0] * a.h, bx = a.d[0] + b.d[0], bz = a.d[1] + b.d[1], bl = Math.hypot(bx, bz), k2 = r / Math.sin(th / 2);
      const C = { x1: cx + a.d[0] * q, z1: cz + a.d[1] * q, x2: cx + b.d[0] * q, z2: cz + b.d[1] * q, cx, cz, ox: cx + bx / bl * k2, oz: cz + bz / bl * k2, r, a, b, bx: bx / bl, bz: bz / bl };
      corners.add(C, Math.min(C.x1, C.x2, cx) - .5, Math.min(C.z1, C.z2, cz) - .5, Math.max(C.x1, C.x2, cx) + .5, Math.max(C.z1, C.z2, cz) + .5); cornersList.push(C);
    }
  }
  const arcOf = (C, grow = 0) => { const a0 = Math.atan2(C.z1 - C.oz, C.x1 - C.ox); let da = Math.atan2(C.z2 - C.oz, C.x2 - C.ox) - a0; while (da > Math.PI) da -= 6.283185; while (da < -Math.PI) da += 6.283185; const n = Math.max(3, Math.ceil(Math.abs(da) / .22)), o = []; for (let i = 0; i <= n; i++) { const a = a0 + da * i / n, x = Math.cos(a), z = Math.sin(a); o.push({ x: C.ox + x * C.r, z: C.oz + z * C.r, nx: -x, nz: -z, s: Math.abs(da) * i / n * C.r }); } return o; };
  const clipAll = self => (x, z) => onRoad(x, z, .1, self) || inCorner(x, z);
  const edge = (w, side) => { const o = [], ss = stops(w, 0, w.L), g = side ? 1 : -1; for (const s of ss) { const p = at(w, s), l = Math.hypot(p.nx, p.nz); const h = side ? p.hr : p.hl; o.push({ x: p.x + p.nx * h * g, z: p.z + p.nz * h * g, nx: p.nx / l * g, nz: p.nz / l * g, s }); } return o; };
  for (const w of cars) for (let side = 0; side < 2; side++) if (w.side[side]) { const pl = edge(w, side); pave(pl, PAVE_W); kerb(pl, clipAll(w)); w.nk = 1; }
  for (const C of cornersList) { // a leg leaves the node: its right side is the way's right when it runs forward
    const sa = C.a.w.side[C.a.l.d === 1 ? 1 : 0], sb = C.b.w.side[C.b.l.d === 1 ? 0 : 1]; if (!sa || !sb) continue; const arc = arcOf(C); pave(arc, Math.min(PAVE_W, C.r * .85)); kerb(arc, (x, z) => onRoad(x, z, .1));
  }
  await breathe();

  // ---------- 6. carriageways, minor first so that main roads paint over them
  cars.sort((a, b) => (a.layer === L.ASPHALT) - (b.layer === L.ASPHALT) || a.rank - b.rank);
  const r2no = w => w.layer === L.ASPHALT || w.layer === L.GRAVEL || w.layer === L.DIRT, laneCount = w => { const r = w.r, n = +r.lanes || 0; if (n) return n; if (w.rank === 1) return 1; return r.oneway && r.oneway !== 'no' ? Math.max(1, Math.round(r.w / 3.6)) : r.w >= 4.8 ? 2 : 1; };
  for (const w of cars) { w.lanes = laneCount(w); if (w.rank === 2 && !w.side[0] && !w.side[1] && !r2no(w)) apron(w, 0, w.layer, LIFT.path, w.shade); band(w, 0, w.L, -1, 0, 1, 0, 1, w.layer, LIFT.road, w.shade, w.layer === L.ASPHALT ? Math.min(6.3, 2 * w.hw / w.lanes) : 0, 1); }
  await breathe();
  for (const [, legs] of nodes) { // round off loose bends where nothing runs straight through
    const live = legs.filter(l => !l.w.skip); if (legs.length < 2 || live.length < 2 || legs.some(l => (l.i > 0 && l.i < l.w.raw.length - 1) || l.w.pair[l.i === 0 ? 0 : 1])) continue; const h = live.map(l => l.w).sort((a, b) => b.hw - a.hw), w = h[1], p = live[0].w.raw[live[0].i]; fan(p.x, p.z, w.hw * .99, 1, h[0].layer, LIFT.road, h[0].shade);
  }
  for (const C of cornersList) {
    const arc = arcOf(C), w = C.a.w.rank >= C.b.w.rank ? C.a.w : C.b.w, b = buf(C.cx, C.cz, 1), pts = [[C.x1 + C.a.d[1] * .3, C.z1 - C.a.d[0] * .3], ...arc.map(p => [p.x, p.z]), [C.x2 - C.b.d[1] * .3, C.z2 + C.b.d[0] * .3]], put = (x, z) => { const m = normal(x, z); return b.v(x, T(x, z) + LIFT.road, z, m[0], m[1], m[2], x, z, w.layer, w.shade * .985); }, ox = C.cx - C.bx * .45, oz = C.cz - C.bz * .45;
    const far = C.r > 3, c0 = put(ox, oz); let pm = -1, pe = -1; for (const [x, z] of pts) { const e = put(x, z); if (far) { const m = put((x + ox) / 2, (z + oz) / 2); if (pe >= 0) { b.up(c0, pm, m); b.up(pm, pe, m); b.up(pe, e, m); } pm = m; } else if (pe >= 0) b.up(c0, pe, e); pe = e; }
  }
  await breathe();

  // ---------- 7. paint
  const paintClip = (w, x, z) => onRoad(x, z, -.15, w, w.rank, w.chain), busy = new Map(); // way -> [[s0,s1]] kept free of paint
  const free = (w, s) => !(busy.get(w)?.some(([a, b]) => s > a && s < b));
  const line = (w, s0, s1, f, m, wide, layer = L.PAINT) => band(w, s0, s1, f, m - wide / 2, f, m + wide / 2, 2, layer, LIFT.road + .004);
  const nearS = (w, x, z) => { let b = 1e9, bs = 0; for (let i = 0; i + 1 < w.pts.length; i++) { const p = w.pts[i], q = w.pts[i + 1], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - p.x - dx * t, z - p.z - dz * t); if (d < b) { b = d; bs = w.S[i] + (w.S[i + 1] - w.S[i]) * t; } } return [bs, b]; };
  const reserve = (w, a, b) => (busy.get(w) ?? busy.set(w, []).get(w)).push([a, b]);
  const wayAt = (x, z) => { let best = null, bd = .8; for (const s of grid.at(x, z)) { if (s.w.skip || s.w.rank < 3) continue; const [sv, d] = nearS(s.w, x, z); if (d < bd - .01) { bd = d; best = [s.w, sv]; } } return best; };
  const carDeg = new Map(); for (const [id, legs] of nodes) carDeg.set(id, legs.filter(l => l.w.rank >= 3).length);
  const stats = { zebras: 0, stops: 0, bikes: 0, giveway: 0, corners: cornersList.length, ways: ways.length }, zebras = [];
  for (const p of world.points) if (p.k === 'highway' && p.v === 'crossing') {
    const f = wayAt(p.x, p.z); if (!f) continue; const [w, s] = f, a = at(w, s); if (w.L < 2.5 || onRoad(a.x, a.z, .3, w, 3, w.chain) || zebras.some(q => Math.hypot(q[0] - p.x, q[1] - p.z) < 4)) continue;
    const s0 = Math.max(.1, Math.min(w.L - 2.4, s - 1.6)), s1 = Math.min(w.L - .1, s0 + 3.2); zebras.push([p.x, p.z]); reserve(w, s0 - 1.2, s1 + 1.2); const h = at(w, s).hw, n = Math.max(3, Math.floor((2 * h - .5) / 1)); stats.zebras++;
    for (let k = 0; k < n; k++) line(w, s0, s1, 0, (k - (n - 1) / 2) * 1, .5);
  }
  await breathe();
  // stop lines at signals
  const stopLine = (w, s, dir, dashed) => { // dir: +1 travelling towards the end of the way
    if (s < .3 || s > w.L - .3 || !free(w, s)) return; const o = w.r.oneway, one = o && o !== 'no', fwd = o !== '-1'; if (one && (dir > 0) !== fwd) return; const h = at(w, s).hw; if (paintClip(w, P.x, P.z)) return;
    const a = one ? -h + .2 : dir > 0 ? .12 : -h + .2, b = one ? h - .2 : dir > 0 ? h - .2 : -.12; if (dashed) { for (let q = a; q + .5 <= b; q += .85) band(w, s - .2, s + .2, 0, q, 0, q + .5, 2, L.PAINT, LIFT.road + .004); stats.giveway++; } else { band(w, s - .22, s + .22, 0, a, 0, b, 2, L.PAINT, LIFT.road + .004); stats.stops++; }
    reserve(w, s - .5, s + .5);
  };
  const inset = (w, s, d) => { let k = 0; for (; k < 20; k += .5) { const q = s + d * k; if (q < 0 || q > w.L) return -1; const p = at(w, q); if (!onRoad(p.x, p.z, -.3, w, 3) && !inCorner(p.x + p.nx * p.hw * .8, p.z + p.nz * p.hw * .8) && !inCorner(p.x - p.nx * p.hw * .8, p.z - p.nz * p.hw * .8)) break; } let q = s + d * (k + .4); for (const [a, b] of busy.get(w) ?? []) if (q > a - 5 && q < b + .3 && d < 0 || q < b + 5 && q > a - .3 && d > 0) q = d > 0 ? b + .3 : a - .3; return q; };
  const signalNodes = new Set(), sig = world.points.filter(p => p.k === 'highway' && p.v === 'traffic_signals').map(p => [p, wayAt(p.x, p.z)]).filter(q => q[1]);
  const nodeAt = new Map(); for (const [id, legs] of nodes) { const p = legs[0].w.raw[legs[0].i]; nodeAt.set(Math.round(p.x * 5) + ',' + Math.round(p.z * 5), id); }
  for (const [p, [w, s]] of sig) {
    const id = nodeAt.get(Math.round(p.x * 5) + ',' + Math.round(p.z * 5)), legs = nodes.get(id);
    if (carDeg.get(id) > 2) { signalNodes.add(id); for (const l of legs) if (l.w.rank >= 3 && !l.w.skip) { const s0 = l.w.S[l.w.at[l.i]], q = inset(l.w, s0, l.d); if (q >= 0) stopLine(l.w, q, -l.d); } }
    else for (const d of w.r.oneway && w.r.oneway !== 'no' ? [w.r.oneway === '-1' ? -1 : 1] : [1, -1]) { // approach side: the junction must be near in that direction
      const e = d > 0 ? w.ends[1] : w.ends[0], left = d > 0 ? w.L - s : s; if (!(w.r.oneway && w.r.oneway !== 'no') && !(left < 45 && (carDeg.get(e) > 2 || w.pair[d > 0 ? 1 : 0] && left < 25)) ) continue;
      let q = s - d * .4; for (const [a, b] of busy.get(w) ?? []) if (q > a - 3 && q < b + 3) q = d > 0 ? a - .3 : b + .3; stopLine(w, q, d);
    }
  }
  for (const [id, legs] of nodes) { // give-way teeth where a side street meets a main road
    if (signalNodes.has(id) || carDeg.get(id) < 3) continue; const main = Math.max(...legs.map(l => l.w.rank)); if (main < 4 || legs.filter(l => l.w.rank === main).length < 2) continue;
    for (const l of legs) if (!l.w.skip && l.w.rank >= 3 && l.w.rank < main) { const q = inset(l.w, l.w.S[l.w.at[l.i]], l.d); if (q >= 0) stopLine(l.w, q, -l.d, true); }
  }
  await breathe();
  const symbol = (w, s, off, dir, cellIx, ww, hh) => { const p = at(w, s); if (paintClip(w, p.x, p.z) || !free(w, s)) return false; const l = Math.hypot(p.nx, p.nz), nx = p.nx / l * dir, nz = p.nz / l * dir, fx = nz, fz = -nx, x0 = p.x + p.nx * off, z0 = p.z + p.nz * off, B = buf(x0, z0, 2), id = [], cx = cellIx % 2, cy = cellIx >> 1; for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { const a = (i - .5) * ww, b = (j / 2 - .5) * hh, x = x0 + nx * a + fx * b, z = z0 + nz * a + fz * b, m = normal(x, z); id.push(B.v(x, T(x, z) + LIFT.road + .015, z, m[0], m[1], m[2], (cx + .02 + i * .96) / 2, (cy + .02 + j / 2 * .96) / 2, L.SYMBOL)); } for (let j = 0; j < 2; j++) { B.up(id[j * 2], id[j * 2 + 1], id[j * 2 + 2]); B.up(id[j * 2 + 1], id[j * 2 + 3], id[j * 2 + 2]); } return true; };
  for (const w of cars) {
    const r = w.r, k = w.rank; if (k < 3 || w.layer !== L.ASPHALT || r.passage) continue; const one = r.oneway && r.oneway !== 'no', n = w.lanes, big = k >= 4, fast = parseFloat(r.maxspeed) >= 50;
    const dashed = (f, m, on, per, wide = .12) => { const ph = ((w.v0 % per) + per) % per; for (let c = w.sg > 0 ? per - ph : ph - per * Math.ceil(ph / per); c < w.L + per; c += per) { const a = Math.max(0, c - on / 2), b = Math.min(w.L, c + on / 2); if (b - a < on * .6) continue; const mid = (a + b) / 2, p = at(w, mid), o = f * p.hw + m; if (!free(w, a) || !free(w, b) || paintClip(w, p.x + p.nx * o, p.z + p.nz * o)) continue; line(w, a, b, f, m, wide); } };
    const solid = (f, m, wide = .12) => { const ok = s => { const p = at(w, s), o = f * p.hw + m; return free(w, s) && !onRoad(p.x + p.nx * o, p.z + p.nz * o, -.1, w) && !inCorner(p.x + p.nx * o, p.z + p.nz * o); }; let st = -1; for (let s = 0; ; s = Math.min(w.L, s + 1)) { const g = ok(s); if (g && st < 0) st = s; if ((!g || s >= w.L) && st >= 0) { if (s - st > 4) line(w, st, g ? s : s - 1, f, m, wide); st = -1; } if (s >= w.L) break; } };
    if (n >= 2 && r.w >= 5 && (big || (fast && !one))) for (let i = 1; i < n; i++) { const f = -1 + 2 * i / n; if (!one && n >= 4 && i === n / 2) { solid(f, -.1, .1); solid(f, .1, .1); } else if (!one && i === Math.floor(n / 2)) k >= 7 ? solid(f, 0, .14) : dashed(f, 0, 3, 7.5); else dashed(f, 0, 3, 7.5, .1); }
    if (k >= 6 || (k >= 4 && !w.side[0] && !w.side[1])) { if (!w.side[0]) solid(-1, .28, .14); if (!w.side[1]) solid(1, -.28, .14); }
    if (r.cycleway === 'lane' || r.cycleway === 'share_busway') { const bus = r.cycleway === 'share_busway', lw = bus ? 3 : 1.5; for (const g of one ? [1] : [1, -1]) { dashed(g, -g * (lw + .05), 1.6, 3.2, .12); for (let s = 9; s < w.L - 6; s += 42) { if (bus) symbol(w, s + 5, g * (at(w, s).hw - 1.5), g, 1, 1.7, 2.6); if (symbol(w, s, g * (at(w, s).hw - (bus ? 1.5 : .78)), g, 0, bus ? 1.3 : 1.05, bus ? 1.6 : 1.4)) stats.bikes++; } } }
  }
  for (const w of cars) if (w.r.cycleway === 'lane' && w.rank >= 3) for (const g of w.r.oneway && w.r.oneway !== 'no' ? [1] : [1, -1]) { let st = -1; for (let s = 0; ; s = Math.min(w.L, s + 2)) { const p = at(w, s), o = g * (p.hw - .75), bad = onRoad(p.x + p.nx * o, p.z + p.nz * o, 0, w, 3, w.chain); if (!bad && st < 0) st = s; if ((bad || s >= w.L) && st >= 0) { band(w, st, s, g, -g * 1.5, g, 0, 1, L.RED, LIFT.road, 1); st = -1; } if (s >= w.L) break; } }
  for (const w of feet) if (w.r.k === 'cycleway' && w.L > 14 && w.hw >= .9) { for (let s = 7; s < w.L - 4; s += 55) { const two = w.hw >= 1.2 && w.r.oneway !== 'yes'; if (symbol(w, s, two ? w.hw * .5 : 0, 1, 0, 1, 1.35)) stats.bikes++; if (two) symbol(w, s + 3, -w.hw * .5, -1, 0, 1, 1.35); } if (w.hw >= 1.2) { const per = 4; for (let s = 2; s < w.L - 1; s += per) { const p = at(w, s + .5); if (!onRoad(p.x, p.z, -.2)) line(w, s, s + 1.2, 0, 0, .08); } } }
  await breathe();
  stats.kerbKm = kerbM / 1000;
  return { chunks, stats, ways, cars, feet, onRoad, inCorner, at, buf, normal, layerOf };

  // ---------- way shaping: rounded bends, end mitres, width tapers
  function shape(w, nodeMap) {
    const raw = w.raw, n = raw.length, out = []; w.at = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = raw[i]; if (i === 0 || i === n - 1 || nodeMap.get(p.n).length > 2) { w.at[i] = out.length; out.push({ x: p.x, z: p.z }); continue; }
      const a = raw[i - 1], b = raw[i + 1], l1 = Math.hypot(p.x - a.x, p.z - a.z), l2 = Math.hypot(b.x - p.x, b.z - p.z), dx1 = (p.x - a.x) / l1, dz1 = (p.z - a.z) / l1, dx2 = (b.x - p.x) / l2, dz2 = (b.z - p.z) / l2, ang = Math.acos(Math.max(-1, Math.min(1, dx1 * dx2 + dz1 * dz2)));
      if (ang < .07) { w.at[i] = out.length; out.push({ x: p.x, z: p.z }); continue; }
      const d = Math.min(l1 * .46, l2 * .46, .8 / Math.sin(ang / 2), 9), k = Math.min(10, Math.max(2, Math.ceil(ang / .14))); for (let q = 0; q <= k; q++) { const t = q / k, u = 1 - t; if (q === (k >> 1)) w.at[i] = out.length; out.push({ x: u * u * (p.x - dx1 * d) + 2 * u * t * p.x + t * t * (p.x + dx2 * d), z: u * u * (p.z - dz1 * d) + 2 * u * t * p.z + t * t * (p.z + dz2 * d) }); }
    }
    // tapers need points of their own
    const len = [0]; for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z)); const Lw = len.at(-1), tp = Math.min(12, Lw * .48), pts = [], S = [], map = [];
    const hwAt = s => { let h = w.hw; if (w.hwEnd[0] !== w.hw && s < tp) h = w.hwEnd[0] + (w.hw - w.hwEnd[0]) * sm(s / tp); if (w.hwEnd[1] !== w.hw && Lw - s < tp) h = w.hwEnd[1] + (w.hw - w.hwEnd[1]) * sm((Lw - s) / tp); return h; };
    for (let i = 0; i < out.length; i++) { if (i && (w.hwEnd[0] !== w.hw && len[i - 1] < tp || w.hwEnd[1] !== w.hw && Lw - len[i] < tp)) { const h = len[i] - len[i - 1], k = Math.ceil(h / 3); for (let q = 1; q < k; q++) { const t = q / k; pts.push({ x: out[i - 1].x + (out[i].x - out[i - 1].x) * t, z: out[i - 1].z + (out[i].z - out[i - 1].z) * t }); S.push(len[i - 1] + h * t); } } map[i] = pts.length; pts.push(out[i]); S.push(len[i]); }
    w.at = w.at.map(i => map[i]); w.pts = pts; w.S = S; w.L = Lw;
    for (let i = 0; i < pts.length; i++) {
      let ax, az, bx, bz; const p = pts[i], q = pts[i - 1], r = pts[i + 1]; if (q) { const h = Math.hypot(p.x - q.x, p.z - q.z) || 1; ax = (p.x - q.x) / h; az = (p.z - q.z) / h; } if (r) { const h = Math.hypot(r.x - p.x, r.z - p.z) || 1; bx = (r.x - p.x) / h; bz = (r.z - p.z) / h; }
      if (!q) { const o = w.pair[0]; if (o) { ax = -o.dir[0]; az = -o.dir[1]; } else { ax = bx; az = bz; } } if (!r) { const o = w.pair[1]; if (o) { bx = o.dir[0]; bz = o.dir[1]; } else { bx = ax; bz = az; } }
      let tx = ax + bx, tz = az + bz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const k = Math.min(1.7, 1 / Math.max(.3, tx * ax + tz * az)); p.nx = -tz * k; p.nz = tx * k; p.hw = hwAt(S[i]);
    }
  }
}

/** Paved squares: triangulated rings cut along the terrain grid so they lie on the ground. tri(ring, holes) -> index triples. */
export function buildSquares(world, net, ground, triangulate) {
  const T = ground.terrain, seen = []; let count = 0;
  const area = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
  const todo = []; for (const r of world.roads) if (r.area && !r.tunnel && !r.bridge && r.p.length >= 12) { const p = []; for (let i = 0; i < r.p.length; i += 3) p.push([r.p[i], r.p[i + 2]]); todo.push({ p, h: [], s: r.surface, i: r.i, name: r.name, w: 1 }); }
  for (const a of world.areas) if (a.k === 'square') { const pr = q => { const p = []; for (let i = 0; i < q.length; i += 2) p.push([q[i], q[i + 1]]); return p; }; todo.unshift({ p: pr(a.p), h: (a.h ?? []).map(pr), s: a.surface, i: a.i, name: a.name }); }
  for (const q of todo) {
    const p = q.p; if (Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < .05) p.pop(); const A = area(p); if (p.length < 3 || Math.abs(A) < 12) continue; const c = p.reduce((s, v) => [s[0] + v[0] / p.length, s[1] + v[1] / p.length], [0, 0]);
    if (seen.some(o => o.name === q.name && Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < 6 && Math.abs(Math.abs(A) / o.A - 1) < .1)) continue; seen.push({ name: q.name, c, A: Math.abs(A) }); count++;
    let layer = SURF[q.s] ?? L.FLAG; if (layer === L.SLAB) layer = L.FLAG; const all = [p, ...q.h].flat(), tris = triangulate(p, q.h), shade = (layer === L.ASPHALT ? 1.25 : .96) + hash(q.i) * .08;
    // align the paving with the longest side
    let best = 0, ca = 1, sa = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const dx = p[i][0] - p[j][0], dz = p[i][1] - p[j][1], l = Math.hypot(dx, dz); if (l > best) { best = l; ca = dx / l; sa = dz / l; } }
    for (const t of tris) cut(t.map(i => all[i]), layer, shade, ca, sa);
  }
  function cut(tri, layer, shade, ca, sa) { // cell lines of the terrain samples lie on odd metres
    const g = v => Math.floor((v - 1) / 2), clip = (P, ax, v, keep) => { const o = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], da = (a[ax] - v) * keep, db = (b[ax] - v) * keep; if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (db >= 0) o.push(b); } return o; };
    const zs = tri.map(p => p[1]); for (let j = g(Math.min(...zs)); j <= g(Math.max(...zs)); j++) {
      let row = clip(clip(tri, 1, j * 2 + 1, 1), 1, j * 2 + 3, -1); if (row.length < 3) continue; const xs = row.map(p => p[0]);
      for (let i = g(Math.min(...xs)); i <= g(Math.max(...xs)); i++) { const c = clip(clip(row, 0, i * 2 + 1, 1), 0, i * 2 + 3, -1); if (c.length < 3 || net.normal(c[0][0], c[0][1])[1] < .45) continue; const b = net.buf(c[0][0], c[0][1], 0), id = c.map(([x, z]) => { const m = net.normal(x, z); return b.v(x, T(x, z) + LIFT.path, z, m[0], m[1], m[2], x * ca + z * sa, -x * sa + z * ca, layer, shade); }); for (let k = 1; k + 1 < id.length; k++) b.up(id[0], id[k], id[k + 1]); }
    }
  }
  return count;
}
