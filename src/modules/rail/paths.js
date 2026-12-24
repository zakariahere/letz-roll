// Pure track logic: join mapped ways into continuous paths, smooth them, and plan timetables. No three.js, so Node can test it.
export const STEP = 1; // metres between path samples

/** Graph over shared node ids. Every edge remembers its way and its direction along that way. */
export function buildGraph(ways) {
  const pos = new Map(), out = new Map();
  const add = (a, e) => { const l = out.get(a); l ? l.push(e) : out.set(a, [e]); };
  for (const r of ways) for (let i = 0; i < r.n.length; i++) {
    const p = r.p, k = r.n[i]; if (!pos.has(k)) pos.set(k, [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
    if (!i || r.n[i - 1] === k) continue; const a = r.n[i - 1], len = Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]);
    if (len < .01) continue; add(a, { from: a, to: k, r, len, fwd: true }); add(k, { from: k, to: a, r, len, fwd: false });
  }
  return { pos, out };
}
const turnCos = (g, a, b) => { const p = g.pos.get(a.from), q = g.pos.get(a.to), s = g.pos.get(b.to); return ((q[0] - p[0]) * (s[0] - q[0]) + (q[2] - p[2]) * (s[2] - q[2])) / (a.len * b.len); };

/** Shortest drivable route between two nodes: Dijkstra over directed edges, so a vehicle never turns on the spot. */
export function route(g, from, to, { oneway = false, cost = () => 1, minCos = .7 } = {}) {
  const best = new Map(), prev = new Map(), heap = [], done = new Set();
  const push = (d, e) => { let i = heap.push([d, e]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
  const relax = (d, e, p) => { if (oneway && !e.fwd) return; const n = d + e.len * cost(e.r, e.fwd); if (n < (best.get(e) ?? Infinity)) { best.set(e, n); prev.set(e, p); push(n, e); } };
  for (const e of g.out.get(from) ?? []) relax(0, e, null);
  while (heap.length) {
    const [d, e] = pop(); if (done.has(e)) continue; done.add(e);
    if (e.to === to) { const es = []; for (let c = e; c; c = prev.get(c)) es.unshift(c); return es; }
    for (const f of g.out.get(e.to) ?? []) if (turnCos(g, e, f) >= minCos) relax(d, f, e);
  }
  return null;
}

/** Merge all ways into long chains (each edge used once), going straight on at junctions. For drawing track. */
export function chains(g) {
  const edges = []; for (const l of g.out.values()) for (const e of l) if (e.fwd) edges.push(e);
  const twin = new Map(); for (const e of edges) twin.set(e, g.out.get(e.to).find(f => !f.fwd && f.to === e.from && f.r === e.r));
  for (const [a, b] of [...twin]) twin.set(b, a);
  const next = new Map(); // incoming edge -> outgoing edge, paired by the straightest angle at each node
  for (const l of g.out.values()) {
    const c = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const cos = turnCos(g, twin.get(l[i]), l[j]); if (cos > .8) c.push([cos, l[i], l[j]]); }
    c.sort((a, b) => b[0] - a[0]); const used = new Set(); for (const [, a, b] of c) if (!used.has(a) && !used.has(b)) { used.add(a); used.add(b); next.set(twin.get(a), b); next.set(twin.get(b), a); }
  }
  const seen = new Set(), res = [];
  for (const e0 of edges) {
    if (seen.has(e0)) continue; let e = e0; for (let k = 0; k < 1e5; k++) { const p = next.get(twin.get(e)); if (!p) break; const b = twin.get(p); if (b === e0) break; e = b; }
    const ch = []; while (e && !seen.has(e)) { seen.add(e); seen.add(twin.get(e)); ch.push(e); e = next.get(e); } if (ch.length) res.push(ch);
  }
  return res;
}

/** Uniformly sampled smooth curve. x, y, z are Float32Array at STEP metres; way[i] is the source way of sample i. */
export class Path {
  constructor(x, y, z, way) { this.x = x; this.y = y; this.z = z; this.way = way; this.n = x.length; this.len = (this.n - 1) * STEP; }
  at(s, o) { let u = s / STEP; u = u < 0 ? 0 : u > this.n - 1.001 ? this.n - 1.001 : u; const i = u | 0, f = u - i; o.x = this.x[i] + (this.x[i + 1] - this.x[i]) * f; o.y = this.y[i] + (this.y[i + 1] - this.y[i]) * f; o.z = this.z[i] + (this.z[i + 1] - this.z[i]) * f; return o; }
  yaw(s) { const i = Math.max(0, Math.min(this.n - 2, Math.round(s / STEP))); const a = Math.max(0, i - 1), b = Math.min(this.n - 1, i + 1); return Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]); }
  /** Nearest sample to a point: {s, d}. */
  project(x, z) { let b = 0, d = 1e18; for (let i = 0; i < this.n; i++) { const q = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (q < d) { d = q; b = i; } } return { s: b * STEP, d: Math.sqrt(d) }; }
}

/** Edges → smooth Path. groundY(x,z) gives open-ground height; bridges and tunnels keep their mapped heights. ext = metres added straight on at [start, end]. */
export function toPath(g, edges, groundY, { ext = [0, 0], blend = 6 } = {}) {
  const P = [[...g.pos.get(edges[0].from)]], W = []; for (const e of edges) { P.push([...g.pos.get(e.to)]); W.push(e.r); }
  // mapped heights belong to the way, not the node: a bridge end and the street may differ a little
  for (const [i, m] of [[0, ext[0]], [1, ext[1]]]) if (m > 0) { const a = i ? P.at(-1) : P[0], b = i ? P.at(-2) : P[1], l = Math.hypot(a[0] - b[0], a[2] - b[2]), q = [a[0] + (a[0] - b[0]) / l * m, a[1], a[2] + (a[2] - b[2]) / l * m]; if (i) { P.push(q); W.push({ ext: 1 }); } else { P.unshift(q); W.unshift({ ext: 1 }); } }
  // support points on long segments keep corner rounding local
  const Q = [P[0]], V = []; for (let i = 0; i < W.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(l / 14)); for (let k = 1; k <= n; k++) { const f = k / n; Q.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]); V.push(W[i]); } }
  const L = V.map((_, i) => Math.hypot(Q[i + 1][0] - Q[i][0], Q[i + 1][2] - Q[i][2]) || 1e-6), T = Q.map((q, i) => {
    const d = j => [(Q[j + 1][0] - Q[j][0]) / L[j], (Q[j + 1][2] - Q[j][2]) / L[j]]; if (!i) return d(0); if (i === Q.length - 1) return d(i - 1);
    const a = d(i - 1), b = d(i), x = a[0] * L[i] + b[0] * L[i - 1], z = a[1] * L[i] + b[1] * L[i - 1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  const fx = [], fy = [], fz = [], fw = []; // fine hermite samples
  for (let i = 0; i < V.length; i++) { const n = Math.max(2, Math.ceil(L[i] / .25)), a = Q[i], b = Q[i + 1], l = L[i]; for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2; fx.push(a[0] * h0 + T[i][0] * l * h1 + b[0] * h2 + T[i + 1][0] * l * h3); fz.push(a[2] * h0 + T[i][1] * l * h1 + b[2] * h2 + T[i + 1][1] * l * h3); fy.push(a[1] + (b[1] - a[1]) * t); fw.push(V[i]); } }
  let tot = 0; const S = [0]; for (let i = 1; i < fx.length; i++) S.push(tot += Math.hypot(fx[i] - fx[i - 1], fz[i] - fz[i - 1]));
  const n = Math.max(2, Math.round(tot / STEP) + 1), x = new Float32Array(n), z = new Float32Array(n), way = new Array(n), raw = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) { const s = i / (n - 1) * tot; while (j < S.length - 2 && S[j + 1] < s) j++; const f = Math.min(1, (s - S[j]) / (S[j + 1] - S[j] || 1)); x[i] = fx[j] + (fx[j + 1] - fx[j]) * f; z[i] = fz[j] + (fz[j + 1] - fz[j]) * f; const w = way[i] = fw[f < .5 ? j : j + 1], my = fy[j] + (fy[j + 1] - fy[j]) * f; raw[i] = w.bridge || w.tunnel ? my : w.ext && Math.max(Math.abs(x[i]), Math.abs(z[i])) > 2398 ? raw[i - 1] ?? NaN : groundY(x[i], z[i]); }
  for (let i = n - 2; i >= 0; i--) if (Number.isNaN(raw[i])) raw[i] = raw[i + 1]; // off the map edge: keep the last height
  rampTunnels(raw, way);
  return new Path(x, smoothY(despike(raw, Math.round(blend * .6)), blend), z, way);
}
/** Mapped rail tunnel heights are taken from the street above. Run a straight ramp between the cutting floors at the two mouths instead. */
export function rampTunnels(raw, way, r = 16) {
  const n = raw.length, tun = i => way[i]?.k === 'rail' && way[i].tunnel;
  for (let a = 0; a < n; a++) {
    if (!tun(a)) continue; let b = a; while (b < n && tun(b)) b++;
    let y0 = Infinity, y1 = Infinity; for (let i = Math.max(0, a - r); i < a; i++) if (!way[i].bridge) y0 = Math.min(y0, raw[i]); for (let i = b; i < Math.min(n, b + r); i++) if (!way[i].bridge) y1 = Math.min(y1, raw[i]);
    if (y0 === Infinity) y0 = a ? raw[a - 1] : y1 === Infinity ? raw[a] : y1; if (y1 === Infinity) y1 = b < n ? raw[b] : y0;
    for (let i = Math.max(0, a - r); i < a; i++) raw[i] = Math.min(raw[i], y0 + .1); for (let i = b; i < Math.min(n, b + r); i++) raw[i] = Math.min(raw[i], y1 + .1);
    for (let i = a; i < b; i++) raw[i] = y0 + (y1 - y0) * (i - a) / (b - a || 1); a = b;
  }
}
/** Stretches where open ground covers the path (tunnels, earth-filled road bridges): [[from, to], …] in samples. */
export function covered(p, ground, depth = 3) {
  const out = []; for (let i = 0; i < p.n; i++) { if (ground(p.x[i], p.z[i]) - p.y[i] < depth) continue; const l = out.at(-1); if (l && i - l[1] < 6) l[1] = i; else out.push([i, i]); } return out;
}
/** Free metres of track ahead of s, up to reach. things: [{x, y, z, r}] with r = half width; half = half width of the tram. */
export function freeAhead(p, s, reach, things, count = things.length, half = 1.45) {
  if (!count) return reach; const x0 = p.x[Math.min(p.n - 1, s | 0)], z0 = p.z[Math.min(p.n - 1, s | 0)], R = reach + 6; let best = reach;
  for (let k = 0; k < count; k++) {
    const q = things[k]; if (Math.abs(q.x - x0) > R || Math.abs(q.z - z0) > R) continue; const w = (half + q.r) ** 2;
    for (let i = Math.max(0, Math.ceil(s)); i < p.n && i - s < best; i++) { const dx = p.x[i] - q.x, dz = p.z[i] - q.z; if (dx * dx + dz * dz < w && Math.abs(p.y[i] - q.y) < 3) { best = i - s; break; } }
  }
  return best;
}
/** Remove bumps and dips narrower than about 2r (bridge abutments and culverts left in the bare-earth model). */
export function despike(a, r) {
  const run = (a, r, f) => { const n = a.length, b = new Float64Array(n); for (let i = 0; i < n; i++) { let m = a[i]; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) m = f(m, a[k]); b[i] = m; } return b; }, mn = (a, b) => a < b ? a : b, mx = (a, b) => a > b ? a : b;
  return run(run(run(run(a, r, mn), r, mx), r, mx), r, mn);
}
/** Two box passes: a soft vertical curve without steps. Ends keep their height. */
export function smoothY(raw, r) {
  let a = raw; for (let pass = 0; pass < 2; pass++) { const n = a.length, c = new Float64Array(n + 1), b = new Float64Array(n); for (let i = 0; i < n; i++) c[i + 1] = c[i] + a[i]; for (let i = 0; i < n; i++) { const k = Math.min(r, i, n - 1 - i); b[i] = (c[i + k + 1] - c[i - k]) / (2 * k + 1); } a = b; }
  return Float32Array.from(a);
}

/** Fewest samples that keep the drawn track within tol metres of the path. Returns sample indices. */
export function simplify(p, tol = .035, max = 24, breakAt = () => false) {
  const out = [0]; let a = 0;
  while (a < p.n - 1) {
    let b = a + 1; for (let c = a + 2; c < p.n && c - a <= max; c++) { if (breakAt(c - 1)) break; let ok = true; for (let k = a + 1; k < c; k++) { const f = (k - a) / (c - a), dx = p.x[a] + (p.x[c] - p.x[a]) * f - p.x[k], dy = p.y[a] + (p.y[c] - p.y[a]) * f - p.y[k], dz = p.z[a] + (p.z[c] - p.z[a]) * f - p.z[k]; if (dx * dx + dy * dy + dz * dz > tol * tol) { ok = false; break; } } if (!ok) break; b = c; }
    out.push(a = b);
  }
  return out;
}

/** Timetable for one path: speed limited by curves, smooth braking into each stop, dwell with doors. */
export class Timetable {
  constructor(p, { vmax = 13, lat = .9, acc = .9, stops = [], v0 = vmax } = {}) {
    const n = p.n, v = this.v = new Float64Array(n); this.path = p; this.stops = stops;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 6), b = Math.min(n - 1, i + 6), m = (a + b) >> 1, y1 = Math.atan2(p.x[m] - p.x[a], p.z[m] - p.z[a]), y2 = Math.atan2(p.x[b] - p.x[m], p.z[b] - p.z[m]), k = Math.abs(Math.atan2(Math.sin(y2 - y1), Math.cos(y2 - y1))) / ((b - a) / 2 * STEP || 1); v[i] = Math.max(2.5, Math.min(vmax, Math.sqrt(lat / Math.max(k, 1e-5)))); }
    const lim = Float64Array.from(v); for (let i = 0; i < n; i++) for (let k = Math.max(0, i - 6); k <= Math.min(n - 1, i + 6); k++) if (lim[k] < v[i]) v[i] = lim[k];
    this.dwell = new Map(); for (const s of stops) { const i = Math.max(1, Math.min(n - 2, Math.round(s.s / STEP))); s.i = i; v[i] = 0; this.dwell.set(i, s); }
    v[0] = Math.min(v[0], v0); for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * STEP)); for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * acc * STEP));
    const ta = this.ta = new Float64Array(n), td = this.td = new Float64Array(n); td[0] = 0;
    for (let i = 1; i < n; i++) { ta[i] = td[i - 1] + 2 * STEP / (v[i - 1] + v[i]); td[i] = ta[i] + (this.dwell.get(i)?.dwell ?? 0); }
    this.total = ta[n - 1];
  }
  /** Fill o with {s, v, wait: seconds spent at the stop or -1, left: seconds to departure, stop}. */
  at(t, o) {
    const { ta, td, v } = this; let a = 0, b = ta.length - 1; t = t < 0 ? 0 : t > this.total ? this.total : t; while (b - a > 1) { const m = (a + b) >> 1; if (ta[m] <= t) a = m; else b = m; }
    if (t < td[a]) { o.s = a * STEP; o.v = 0; o.wait = t - ta[a]; o.left = td[a] - t; o.stop = this.dwell.get(a); return o; }
    const h = t - td[a], acc = (v[a + 1] ** 2 - v[a] ** 2) / (2 * STEP); o.s = Math.min(a + 1, a + (v[a] * h + acc * h * h / 2) / STEP) * STEP; o.v = Math.max(0, v[a] + acc * h); o.wait = -1; o.left = 0; o.stop = null; return o;
  }
}

/** Give train loops one common period and find start offsets that keep every pair of trains apart. loops: [{legs:[Timetable], count}] → [{loop, offset}] */
export function planTrains(loops, { pad = 25, len = 104, gap = 3.1 } = {}) {
  const period = Math.max(...loops.map(l => l.legs.reduce((a, t) => a + t.total + pad, 0))), o = {}, p = {}, dt = 2, N = Math.ceil(period / dt), K = Math.ceil(len / 13) + 1;
  const tracks = loops.map(l => { const a = new Float32Array(N * K * 2).fill(1e6); for (let i = 0; i < N; i++) { let t = i * dt, leg = 0; while (leg < l.legs.length && t > l.legs[leg].total) { t -= l.legs[leg].total + pad; leg++; } if (leg >= l.legs.length || t < 0) continue; const T = l.legs[leg]; T.at(t, o); for (let k = 0; k < K; k++) { T.path.at(o.s - k * 13, p); a[(i * K + k) * 2] = p.x; a[(i * K + k) * 2 + 1] = p.z; } } return a; });
  const clash = (A, a, B, b) => { let n = 0; for (let i = 0; i < N; i++) { const u = ((i + a) % N) * K, v = ((i + b) % N) * K; if (Math.abs(A[u * 2] - B[v * 2]) + Math.abs(A[u * 2 + 1] - B[v * 2 + 1]) > 320) continue; let hit = false; for (let k = 0; k < K && !hit; k++) for (let m = 0; m < K; m++) { const dx = A[(u + k) * 2] - B[(v + m) * 2], dz = A[(u + k) * 2 + 1] - B[(v + m) * 2 + 1]; if (dx * dx + dz * dz < gap * gap && A[(u + k) * 2] < 1e5) { hit = true; break; } } if (hit) n++; } return n; };
  const out = []; for (const [li, l] of loops.entries()) for (let c = 0; c < l.count; c++) { let best = 0, bn = 1e9; const base = Math.round(N * c / l.count); for (let k = 0; k < 48 && bn; k++) { const off = (base + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * Math.round(N / 48) + N * 2) % N; let n = 0; for (const q of out) { n += clash(tracks[li], off, tracks[q.loop], q.off); if (n >= bn) break; } if (n < bn) { bn = n; best = off; } } out.push({ loop: li, off: best, offset: best * dt, clashes: bn }); }
  return { period: N * dt, trains: out };
}

const near = (g, x, z) => { let b, d = 1e9; for (const [k, p] of g.pos) { const q = Math.hypot(p[0] - x, p[2] - z); if (q < d) { d = q; b = k; } } return b; };
/** The map lacks two pieces of northbound track (Boulevard Royal, Stäreplaz). Rebuild such holes parallel to the opposite track. */
export function fillGaps(ways, max = 200) {
  const starts = new Map(), ends = new Map(), ends2 = [], starts2 = []; for (const r of ways) { starts.set(r.n[0], r); ends.set(r.n.at(-1), r); }
  for (const r of ways) { const p = r.p, q = p.length; if (Math.max(Math.abs(p[0]), Math.abs(p[2])) < 2350 && !ends.has(r.n[0]) && !ways.some(w => w !== r && w.n.includes(r.n[0]))) starts2.push(r); if (Math.max(Math.abs(p[q - 3]), Math.abs(p[q - 1])) < 2350 && !starts.has(r.n.at(-1)) && !ways.some(w => w !== r && w.n.includes(r.n.at(-1)))) ends2.push(r); }
  const add = []; for (const a of ends2) for (const b of starts2) {
    if (a.service === 'crossover' || b.service === 'crossover') continue; const p = a.p.slice(-3), q = b.p.slice(0, 3), L = Math.hypot(q[0] - p[0], q[2] - p[2]), d = [a.p.at(-3) - a.p.at(-6), a.p.at(-1) - a.p.at(-4)]; if (L > max || L < .1 || (q[0] - p[0]) * d[0] + (q[2] - p[2]) * d[1] < .5 * L * Math.hypot(...d)) continue;
    const ux = (q[0] - p[0]) / L, uz = (q[2] - p[2]) / L, across = (x, z) => [(x - p[0]) * ux + (z - p[2]) * uz, (x - p[0]) * uz - (z - p[2]) * ux], side = []; // opposite track in local (along, across) coordinates
    for (const r of ways) if (r !== a && r !== b && r.service !== 'crossover' && (r.p.at(-3) - r.p[0]) * ux + (r.p.at(-1) - r.p[2]) * uz < 0) for (let i = 0; i < r.p.length; i += 3) { const c = across(r.p[i], r.p[i + 2]); if (c[0] > -40 && c[0] < L + 40 && Math.abs(c[1]) < 45) side.push(c); }
    side.sort((m, n) => m[0] - n[0]); const off = s => { let k = 0; while (k < side.length - 2 && side[k + 1][0] < s) k++; const m = side[k], n = side[k + 1], f = (s - m[0]) / (n[0] - m[0] || 1); return m[1] + (n[1] - m[1]) * f; };
    const P = [...p], N = [a.n.at(-1)], o0 = side.length > 1 ? off(0) : 0, o1 = side.length > 1 ? off(L) : 0, m = Math.ceil(L / 12);
    for (let k = 1; k < m; k++) { const s = L * k / m, c = side.length > 1 ? off(s) - (o0 + (o1 - o0) * k / m) : 0; P.push(p[0] + ux * s + uz * c, p[1] + (q[1] - p[1]) * k / m, p[2] + uz * s - ux * c); N.push(-1 - add.length * 1000 - k); }
    add.push({ i: -1 - add.length, k: a.k, w: a.w, surface: a.surface, p: [...P, ...q], n: [...N, b.n[0]], filled: true });
  }
  return add;
}
/** The real line T1, both directions, plus its mapped stops. */
export function tramLines(world, groundY, ext = 70) {
  const ways = world.roads.filter(r => r.k === 'tram'); ways.push(...fillGaps(ways)); const g = buildGraph(ways), cost = r => r.service === 'crossover' ? 20 : 1;
  const mk = (a, b, dir) => { const e = route(g, near(g, ...a), near(g, ...b), { oneway: true, cost }); if (!e) throw new Error('no tram route ' + dir); const path = toPath(g, e, groundY, { ext: [ext, ext] }); path.dir = dir; return path; };
  const south = mk([2393.6, -2192.1], [-499.1, 2379.5], 'Gare'), north = mk([-492.9, 2384], [2393.7, -2185.3], 'Luxexpo');
  const stops = [[], []]; for (const q of world.points) if (q.k === 'railway' && q.v === 'tram_stop') { const a = south.project(q.x, q.z), b = north.project(q.x, q.z), i = a.d <= b.d ? 0 : 1, m = i ? b : a; if (m.d < 2) stops[i].push({ s: m.s, name: q.name, x: q.x, z: q.z }); }
  for (const l of stops) l.sort((a, b) => a.s - b.s); return { graph: g, ways, paths: [south, north], stops };
}
/** Regional trains: mainline routes between the map edges, right-hand running, all through the central station. */
export const TRAIN_ROUTES = [
  { id: 'N-S', from: [-485, -2246], to: [-805, 2388] }, { id: 'S-N', from: [-785, 2390], to: [-480, -2246] },
  { id: 'E-S', from: [2393, 119], to: [-791, 2385] }, { id: 'S-E', from: [-791, 2385], to: [2392, 123] },
];
export const STATIONS = [{ name: 'Gare Centrale', x: -560, z: 1790 }, { name: 'Pfaffenthal-Kirchberg', x: -722, z: -325 }];
export function trainLines(world, groundY, ext = 160) {
  const ways = world.roads.filter(r => r.k === 'rail'), g = buildGraph(ways), used = new Map(), lines = [];
  for (const R of TRAIN_ROUTES) {
    const e = route(g, near(g, ...R.from), near(g, ...R.to), { minCos: .9, cost: r => (r.service ? 4 : 1) * (1 + 3 * (used.get(r) ?? 0)) }); if (!e) continue;
    for (const q of e) used.set(q.r, 1); const path = toPath(g, e, groundY, { ext: [ext, ext], blend: 25 }); path.id = R.id;
    const stops = STATIONS.map(q => ({ ...q, ...path.project(q.x, q.z) })).filter(q => q.d < 90).sort((a, b) => a.s - b.s); lines.push({ id: R.id, path, stops, edges: e });
  }
  return { graph: g, lines };
}
/** Pfaffenthal–Kirchberg funicular: two parallel lines (A, B). Heights follow the open ground, the tunnel is a straight ramp. */
export function funicularLines(world) {
  const res = []; for (const name of ['A', 'B']) {
    const ws = world.roads.filter(r => r.k === 'funicular' && r.name === name), g = buildGraph(ws), a = near(g, -708, name === 'A' ? -332.4 : -323.2), b = near(g, -514, name === 'A' ? -324.8 : -315.1);
    const e = route(g, a, b); if (!e) continue; const p = toPath(g, e, () => 0, {}), x0 = p.x[0], y0 = g.pos.get(a)[1], K = [[x0, y0], [-670, 50.6], [-588, 66.4], [-578, 68.4], [-570, 70.2], [-560, 72.6], [-550, 74.1], [-540, 75.3], [-531, 75.7], [p.x[p.n - 1], 76]], raw = new Float64Array(p.n);
    for (let i = 0; i < p.n; i++) { let k = 0; while (k < K.length - 2 && p.x[i] > K[k + 1][0]) k++; const f = (p.x[i] - K[k][0]) / (K[k + 1][0] - K[k][0]); raw[i] = K[k][1] + (K[k + 1][1] - K[k][1]) * f; }
    p.y = smoothY(raw, 6); res.push({ name, path: p, ways: ws });
  }
  return res;
}
