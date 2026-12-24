// Where the water is and how high it stands. No three.js here, so Node can test it.
// The LiDAR ground model already shows the real water table (and every weir) inside the river polygon, so the level comes from
// percentiles of the terrain across the bed, forced to never rise downstream.
import { clamp, smooth } from '../../core/util.js';

export const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
export const inArea = (a, x, z) => inRing(a.p, x, z) && !(a.h || []).some(h => inRing(h, x, z));
export const boundsOf = (p, step = 2) => { const b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += step) { b[0] = Math.min(b[0], p[i]); b[2] = Math.max(b[2], p[i]); b[1] = Math.min(b[1], p[i + step - 1]); b[3] = Math.max(b[3], p[i + step - 1]); } return b; };
const pct = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
const num = (a, b) => a - b;

/** Least-squares fit that never increases (pool adjacent violators). */
export function falling(v, w) {
  const val = [], wt = [], cnt = [];
  for (let i = 0; i < v.length; i++) {
    val.push(v[i]); wt.push(w ? w[i] : 1); cnt.push(1);
    while (val.length > 1 && val.at(-1) > val.at(-2)) { const b = val.pop(), wb = wt.pop(), nb = cnt.pop(), k = val.length - 1, W = wt[k] + wb; val[k] = (val[k] * wt[k] + b * wb) / W; wt[k] = W; cnt[k] += nb; }
  }
  const out = []; for (let k = 0; k < val.length; k++) for (let i = 0; i < cnt[k]; i++) out.push(val[k]); return out;
}

/** Points every `step` metres along a polyline given as [x,y,z,…] (stride 3). */
export function resample(p, step) {
  const pts = [[p[0], p[2]]]; let left = step;
  for (let i = 0; i + 5 < p.length; i += 3) { const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], L = Math.hypot(dx, dz); let d = left; for (; d <= L; d += step) pts.push([p[i] + dx * d / L, p[i + 2] + dz * d / L]); left = d - L; }
  const e = [p.at(-3), p.at(-1)], q = pts.at(-1); if (Math.hypot(e[0] - q[0], e[1] - q[1]) > .3) pts.push(e); return pts;
}

/** Main river: level, flow direction and foam as functions of the distance along the centre line. */
export function riverField(line, area, terrain, weirs = [], lift = .2) {
  const S = 3, pts = resample(line.p, S), n = pts.length, C = 20, hash = new Map(), key = (i, j) => i * 10007 + j;
  pts.forEach(([x, z], i) => { const k = key(Math.floor(x / C), Math.floor(z / C)); (hash.get(k) ?? hash.set(k, []).get(k)).push(i); });
  const station = (x, z) => {
    const ci = Math.floor(x / C), cj = Math.floor(z / C); let b = -1, bd = 1e18;
    for (let r = 1; r < 6 && b < 0; r++) for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) for (const k of hash.get(key(i, j)) ?? []) { const d = (pts[k][0] - x) ** 2 + (pts[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } }
    if (b < 0) return 0; let best = b, dd = 1e18;
    for (const k of [b - 1, b]) { if (k < 0 || k + 1 >= n) continue; const a = pts[k], c = pts[k + 1], dx = c[0] - a[0], dz = c[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = (x - a[0] - dx * t) ** 2 + (z - a[1] - dz * t) ** 2; if (d < dd) { dd = d; best = k + t; } }
    return best;
  };
  // Most weirs cross the river at a slant. Near one, measure the station across the weir itself, so the step in the water sits on the weir line.
  const W = []; for (const l of weirs) {
    const p = l.p, m = Math.floor(p.length / 6) * 3; if (p.length < 6) continue; const s0 = p.length % 2 ? station(p[m], p[m + 2]) : station((p[m - 3] + p[m]) / 2, (p[m - 1] + p[m + 2]) / 2), i = clamp(Math.round(s0), 1, n - 2), c = pts[i];
    if (Math.hypot(c[0] - p[m], c[1] - p[m + 2]) > 25 || !(inArea(area, p[m], p[m + 2]) || inArea(area, (p[0] + p[m]) / 2, (p[2] + p[m + 2]) / 2))) continue; let L = 0; for (let k = 0; k + 5 < p.length; k += 3) L += Math.hypot(p[k + 3] - p[k], p[k + 5] - p[k + 2]);
    W.push({ p, s0, half: L / 2, dx: pts[i + 1][0] - pts[i - 1][0], dz: pts[i + 1][1] - pts[i - 1][1] });
  }
  const near = (x, z) => {
    const s = station(x, z); for (const w of W) {
      const far = Math.abs(s - w.s0) * S; if (far > w.half + 30) continue; let bd = 1e9, sg = 1; const p = w.p;
      for (let k = 0; k + 5 < p.length; k += 3) { const dx = p[k + 3] - p[k], dz = p[k + 5] - p[k + 2], t = clamp(((x - p[k]) * dx + (z - p[k + 2]) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - p[k] - dx * t, ez = z - p[k + 2] - dz * t, d = Math.hypot(ex, ez); if (d < bd) { bd = d; const f = -dz * w.dx + dx * w.dz; sg = (-dz * ex + dx * ez) * f >= 0 ? 1 : -1; } }
      const k = 1 - smooth(w.half + 6, w.half + 30, far); return clamp(s + (w.s0 + sg * bd / S - s) * k, 0, n - 1);
    }
    return s;
  };
  const bins = pts.map(() => []), [x0, z0, x1, z1] = boundsOf(area.p);
  for (let z = Math.floor(z0) + .5; z < z1; z += 1.5) { // scanline fill: far cheaper than a point-in-polygon test per sample
    const xs = []; for (const p of [area.p, ...(area.h || [])]) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z)) xs.push((p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]);
    xs.sort(num); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = xs[k] + .4; x < xs[k + 1]; x += 1.5) bins[Math.round(near(x, z))].push(terrain(x, z));
  }
  const raw = [], w = []; let last = null; bins.forEach((b, i) => { b.sort(num); last = b.length > 3 ? pct(b, .45) : last ?? terrain(...pts[i]); raw.push(last); w.push(b.length + .01); });
  const y = falling(raw, w).map(v => v + lift), foam = new Float32Array(n), dir = pts.map((_, i) => { const a = pts[Math.max(0, i - 2)], b = pts[Math.min(n - 1, i + 2)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
  let f = 0; for (let i = 1; i < n; i++) { const drop = y[i - 1] - y[i]; f = Math.max(f * Math.exp(-S / 7), clamp((drop - .05) / .22, 0, 1)); foam[i] = f; }
  const mix = (A, s) => { const i = Math.min(n - 2, Math.floor(s)); return A[i] + (A[i + 1] - A[i]) * (s - i); };
  return { pts, y, foam, raw, near, weirs: W, at(x, z) { const s = near(x, z), i = Math.min(n - 1, Math.round(s)), fo = mix(foam, s); return { y: mix(y, s), foam: fo, fx: dir[i][0] * (.55 + fo * 1.1), fz: dir[i][1] * (.55 + fo * 1.1) }; } };
}

/** Still water: one level, or a falling profile along the long axis when a "pond" is really a sloping channel. */
export function pondField(area, terrain, seed = 1, weirs = []) {
  const [x0, z0, x1, z1] = boundsOf(area.p), st = Math.max(.5, Math.min(2, Math.sqrt(area.a) / 14)), P = [], v = [], e = [];
  for (let x = x0 + st / 2; x < x1; x += st) for (let z = z0 + st / 2; z < z1; z += st) if (inArea(area, x, z)) { const y = terrain(x, z); P.push([x, z, y]); v.push(y); }
  for (let i = 0; i < area.p.length; i += 2) e.push(terrain(area.p[i], area.p[i + 1])); v.sort(num); e.sort(num); if (!v.length) v.push(...e);
  const lo = pct(v, .1), mid = pct(v, .5), hi = pct(v, .9), a = (seed % 628) / 100, flow = { foam: 0, fx: Math.cos(a) * .1, fz: Math.sin(a) * .1 };
  if (area.a < 700 && hi - lo < .3 && e.at(-1) - e[0] < .55) { const top = e.at(-1) + .3; return { formal: true, top, y: top - .12, at: () => ({ y: top - .12, ...flow }) }; }
  const cuts = []; for (const l of weirs) for (let i = 0; i + 5 < l.p.length; i += 3) { const c = [l.p[i], l.p[i + 2], l.p[i + 3], l.p[i + 5]], x = (c[0] + c[2]) / 2, z = (c[1] + c[3]) / 2; if (x > x0 - 9 && x < x1 + 9 && z > z0 - 9 && z < z1 + 9) cuts.push(c); }
  if (cuts.length) { // weirs split the pond into pools: flood fill between them, one level per pool
    const cr = (a, b, c, d, e, f) => (c - a) * (f - b) - (d - b) * (e - a), cross = (a, b, c, d, w) => cr(a, b, c, d, w[0], w[1]) * cr(a, b, c, d, w[2], w[3]) < 0 && cr(w[0], w[1], w[2], w[3], a, b) * cr(w[0], w[1], w[2], w[3], c, d) < 0;
    const key = (i, j) => i * 4099 + j, ij = q => [Math.round((q[0] - x0) / st), Math.round((q[1] - z0) / st)], M = new Map(); for (const q of P) M.set(key(...ij(q)), q); const pools = [];
    for (const q of P) { if (q[3] !== undefined) continue; const id = pools.length, ys = [], stack = [q]; q[3] = id; while (stack.length) { const c = stack.pop(), [i, j] = ij(c); ys.push(c[2]); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = M.get(key(i + a, j + b)); if (o && o[3] === undefined && !cuts.some(w => cross(c[0], c[1], o[0], o[1], w))) { o[3] = id; stack.push(o); } } } ys.sort(num); pools.push({ n: ys.length, y: pct(ys, .5) + .14 }); }
    const big = P.filter(q => pools[q[3]].n > 25);
    if (big.length && new Set(big.map(q => q[3])).size > 1) return { pools, y: mid, at: (x, z) => { let bd = 1e9, b = big[0]; for (const q of big) { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d < bd) { bd = d; b = q; } } return { y: pools[b[3]].y, ...flow }; } };
  }
  let mx = 0, mz = 0; for (const q of P) { mx += q[0]; mz += q[1]; } mx /= P.length; mz /= P.length;
  let xx = 0, zz = 0, xz = 0; for (const q of P) { const dx = q[0] - mx, dz = q[1] - mz; xx += dx * dx; zz += dz * dz; xz += dx * dz; }
  const th = .5 * Math.atan2(2 * xz, xx - zz); let ax = Math.cos(th), az = Math.sin(th), t0 = 1e9, t1 = -1e9, c = 0;
  for (const q of P) { const t = (q[0] - mx) * ax + (q[1] - mz) * az; t0 = Math.min(t0, t); t1 = Math.max(t1, t); c += t * (q[2] - mid); }
  const len = t1 - t0;
  if (hi - lo > .3 && area.a < len * len * .3) {
    if (c > 0) { ax = -ax; az = -az; [t0, t1] = [-t1, -t0]; }
    const n = Math.max(3, Math.ceil(len / 6)), b = Array.from({ length: n + 1 }, () => []), at = (x, z) => clamp(((x - mx) * ax + (z - mz) * az - t0) / len, 0, 1) * n; for (const q of P) b[Math.round(at(q[0], q[1]))].push(q[2]);
    let last = pct(v, .8); const y = falling(b.map(q => (q.sort(num), last = q.length ? pct(q, .4) : last)), b.map(q => q.length + .01)).map(q => q + .16);
    return { sloping: true, y: mid, at: (x, z) => { const s = at(x, z), i = Math.min(n - 1, Math.floor(s)); return { y: y[i] + (y[i + 1] - y[i]) * (s - i), foam: clamp((y[i] - y[i + 1] - .15) / .6, 0, .8), fx: ax * .4, fz: az * .4 }; } };
  }
  const y = Math.max(lo + .12, Math.min(mid + .3, pct(e, .22)), Math.min(mid + .14, pct(e, .12) + .05)); return { y, at: () => ({ y, ...flow }) };
}

/** Cut a triangle list by an x/z lattice so the surface can follow the valley. Returns welded vertices and triangles. */
export function latticeCut(pts, tris, cell) {
  const X = [], Z = [], I = [], seen = new Map();
  const put = (x, z) => { const k = Math.round(x * 200) * 4194304 + Math.round(z * 200); let i = seen.get(k); if (i === undefined) { i = X.length; X.push(x); Z.push(z); seen.set(k, i); } return i; };
  const clip = (poly, ax, v, s) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = (a[ax] - v) * s, db = (b[ax] - v) * s; if (da >= 0) out.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const [p, q, dp, dq] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b, da, db] : [b, a, db, da], t = dp / (dp - dq), c = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; c[ax] = v; out.push(c); } } return out; };
  for (const t of tris) {
    const T = t.map(i => pts[i]), x0 = Math.min(T[0][0], T[1][0], T[2][0]), x1 = Math.max(T[0][0], T[1][0], T[2][0]);
    for (let i = Math.floor(x0 / cell); i * cell < x1; i++) {
      let s = clip(T, 0, i * cell, 1); if (s.length > 2) s = clip(s, 0, (i + 1) * cell, -1); if (s.length < 3) continue;
      let z0 = 1e9, z1 = -1e9; for (const p of s) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
      for (let j = Math.floor(z0 / cell); j * cell < z1; j++) { let q = clip(s, 1, j * cell, 1); if (q.length > 2) q = clip(q, 1, (j + 1) * cell, -1); if (q.length < 3) continue; const id = q.map(p => put(p[0], p[1])); for (let k = 1; k + 1 < id.length; k++) { const a = id[0], b = id[k], c = id[k + 1]; if (a !== b && b !== c && a !== c) I.push(a, b, c); } }
    }
  }
  return { X, Z, I };
}

const CAP = { stream: 1.1, river: 3, canal: 1.6, drain: .4, ditch: .45 };
/** Streams without a polygon: ribbons that hug the lowest line of their bed. covered(x,z) → already river or pond; blocked(x,z) → culvert under a road. */
export function ribbons(lines, terrain, covered, blocked) {
  const out = [];
  for (const l of lines) {
    if (l.tunnel || !CAP[l.k]) continue; const cap = l.name === 'Pétrusse' ? 2.3 : /baach/.test(l.name ?? '') ? 1.4 : CAP[l.k], reach = cap > 1 ? 2.5 : .8, P = resample(l.p, 2.5), n = P.length; if (n < 2) continue;
    const T = P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; });
    const off = P.map(([x, z], i) => { let bo = 0, by = 1e9; for (let o = -reach; o <= reach + .01; o += .5) { const y = terrain(x - T[i][1] * o, z + T[i][0] * o) + Math.abs(o) * .06; if (y < by) { by = y; bo = o; } } return bo; });
    const so = off.map((_, i) => { let s = 0, w = 0; for (let k = -3; k <= 3; k++) if (off[i + k] !== undefined) { s += off[i + k]; w++; } return s / w; });
    const C = P.map(([x, z], i) => [x - T[i][1] * so[i], z + T[i][0] * so[i]]), bed = C.map(([x, z], i) => Math.min(terrain(x, z), terrain(x - T[i][1] * .6, z + T[i][0] * .6), terrain(x + T[i][1] * .6, z - T[i][0] * .6)));
    const y = falling(bed).map(v => v + (cap > 2 ? .2 : cap > .8 ? .14 : .1)); let run = [];
    const flush = () => { if (run.length > 1) out.push({ line: l, cap, rows: run }); run = []; };
    for (let i = 0; i < n; i++) {
      const [x, z] = C[i], nx = -T[i][1], nz = T[i][0]; if (blocked(x, z)) { flush(); continue; }
      const cov = covered(x, z); if (cov && (i === 0 || covered(...C[i - 1])) && (i === n - 1 || covered(...C[i + 1]))) { flush(); continue; }
      const side = s => { let w = .25; while (w < cap && terrain(x + nx * s * w, z + nz * s * w) < y[i] + .06) w += .15; return Math.min(w, cap); };
      const steep = i ? clamp((y[i - 1] - y[i] - .18) / .5, 0, 1) : 0; run.push({ x, z, y: y[i], nx, nz, l: side(-1), r: side(1), foam: steep, tx: T[i][0], tz: T[i][1] });
    }
    flush();
  }
  return out;
}
