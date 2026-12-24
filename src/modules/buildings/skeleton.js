// Weighted straight skeleton for roof shapes. Pure maths, no three.js.
// Each polygon edge i sweeps inwards at speed w[i] (0 = vertical gable). The faces it leaves behind are the roof planes.
// Rings must have their interior on the side of n = (-dz, dx)/len for the edge direction (dx,dz); holes run the other way round.
// The result is always checked against the polygon area, so callers never get a spiky or overlapping roof: they get null.

const EPS = 1e-6;

/** rings: [[x,z,…], …] outer first. w: weights, one per edge over all rings in order. Returns {faces:[{pts:[x,z,t,…]}], tmax, edges} or null. */
export function skeleton(rings, w) {
  const E = []; let k = 0;
  for (const p of rings) { const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = p[i * 2], z = p[i * 2 + 1], dx = p[j * 2] - x, dz = p[j * 2 + 1] - z, L = Math.hypot(dx, dz); if (L < 1e-4) return null; E.push({ x, z, dx: dx / L, dz: dz / L, L, nx: -dz / L, nz: dx / L, w: w ? w[k] : 1, arcs: [], a: -1, b: -1 }); k++; } }
  const N = []; // nodes: x,z,t
  const node = (x, z, t) => { for (let i = N.length - 1; i >= 0; i--) if (Math.abs(N[i][0] - x) < .012 && Math.abs(N[i][1] - z) < .012 && Math.abs(N[i][2] - t) < .02) return i; N.push([x, z, t]); return N.length - 1; };
  const arc = (e, a, b) => { if (a !== b) E[e].arcs.push(a, b); };
  let T = 0;
  const vel = v => {
    const a = E[v.l], b = E[v.r], det = a.nx * b.nz - a.nz * b.nx;
    if (Math.abs(det) < 1e-5) { if (a.nx * b.nx + a.nz * b.nz > 0) { const m = (a.w + b.w) / 2; v.vx = a.nx * m; v.vz = a.nz * m; } else { v.vx = v.vz = 0; v.flat = true; } }
    else { v.vx = (a.w * b.nz - b.w * a.nz) / det; v.vz = (b.w * a.nx - a.w * b.nx) / det; }
    v.reflex = a.dx * b.dz - a.dz * b.dx < -1e-5;
  };
  const make = (x, z, l, r) => { const v = { x, z, l, r, node: node(x, z, T), vx: 0, vz: 0, reflex: false, flat: false }; vel(v); return v; };
  let loops = []; k = 0;
  for (const p of rings) { const n = p.length / 2, lp = []; for (let i = 0; i < n; i++) { const v = make(p[i * 2], p[i * 2 + 1], k + (i + n - 1) % n, k + i); lp.push(v); E[k + i].a = v.node; } for (let i = 0; i < n; i++) E[k + i].b = lp[(i + 1) % n].node; k += n; loops.push(lp); }
  const nE = E.length, maxEv = nE * 4 + 20; let ev = 0;
  const trace = v => { const n = node(v.x, v.z, T); arc(v.l, v.node, n); arc(v.r, v.node, n); v.node = n; return n; };
  const finish = lp => { for (const v of lp) trace(v); if (lp.length === 2) { arc(lp[0].r, lp[0].node, lp[1].node); arc(lp[1].r, lp[0].node, lp[1].node); } };
  while (loops.length) {
    if (++ev > maxEv) return null;
    let bt = Infinity, be = null;
    for (const lp of loops) { const n = lp.length;
      for (let i = 0; i < n; i++) {
        const v = lp[i], u = lp[(i + 1) % n], e = E[v.r];
        if (v.flat) { if (-1 < bt) { bt = 0; be = { spike: 1, lp, i }; } continue; }
        const len = (u.x - v.x) * e.dx + (u.z - v.z) * e.dz, rate = (u.vx - v.vx) * e.dx + (u.vz - v.vz) * e.dz;
        if (len < 1e-3 && rate <= 0) { if (bt > 0) { bt = 0; be = { lp, i }; } } else if (rate < -EPS) { const t = Math.max(0, -len / rate); if (t < bt - 1e-7) { bt = t; be = { lp, i }; } }
      }
    }
    for (const lp of loops) for (let i = 0; i < lp.length; i++) { const v = lp[i]; if (!v.reflex) continue;
      for (const lq of loops) for (let j = 0; j < lq.length; j++) {
        const a = lq[j], b = lq[(j + 1) % lq.length]; if (a === v || b === v) continue; const e = E[a.r]; if (a.r === v.l || a.r === v.r) continue;
        const D = e.nx * (v.x - a.x) + e.nz * (v.z - a.z), c = e.w - (e.nx * v.vx + e.nz * v.vz); if (D < -.01 || c < 1e-6) continue;
        const t = Math.max(0, D / c); if (t >= bt - 1e-6) continue;
        const px = v.x + v.vx * t, pz = v.z + v.vz * t, s0 = (px - a.x - a.vx * t) * e.dx + (pz - a.z - a.vz * t) * e.dz, s1 = (b.x + b.vx * t - px) * e.dx + (b.z + b.vz * t - pz) * e.dz;
        if (s0 < -.002 || s1 < -.002) continue; bt = t; be = { split: 1, lp, i, lq, j };
      } }
    if (!be || bt > 400) return null;
    T += bt; if (bt > 0) for (const lp of loops) for (const v of lp) { v.x += v.vx * bt; v.z += v.vz * bt; }
    const { lp, i } = be, n = lp.length;
    if (be.split) {
      const { lq, j } = be, v = lp[i], jj = (j + 1) % lq.length, ej = lq[j].r; trace(v);
      const A = make(v.x, v.z, ej, v.r), B = make(v.x, v.z, v.l, ej);
      if (lp === lq) {
        const l1 = [A], l2 = [B]; for (let q = (i + 1) % n; ; q = (q + 1) % n) { l1.push(lp[q]); if (q === j) break; } for (let q = jj; q !== i; q = (q + 1) % n) l2.push(lp[q]);
        loops = loops.filter(l => l !== lp); for (const l of [l1, l2]) l.length < 3 ? finish(l) : loops.push(l);
      } else {
        const m = [B]; for (let q = 0; q < lq.length; q++) m.push(lq[(jj + q) % lq.length]); m.push(A); for (let q = 1; q < n; q++) m.push(lp[(i + q) % n]);
        loops = loops.filter(l => l !== lp && l !== lq); loops.push(m);
      }
    } else if (be.spike) { // antiparallel neighbours folded onto each other: retire the shorter one
      const v = lp[i], pv = lp[(i + n - 1) % n], nx = lp[(i + 1) % n]; trace(v);
      const dp = Math.hypot(pv.x - v.x, pv.z - v.z), dn = Math.hypot(nx.x - v.x, nx.z - v.z);
      if (n <= 3) { finish(lp.filter(q => q !== v).length === 2 ? lp : lp); loops = loops.filter(l => l !== lp); if (n === 3) { arc(v.l, pv.node, v.node); arc(v.r, v.node, nx.node); } continue; }
      if (dp < dn) { trace(pv); arc(v.l, pv.node, v.node); arc(v.r, pv.node, v.node); lp.splice(i, 1); const q = lp.indexOf(pv); lp[q] = make(pv.x, pv.z, pv.l, v.r); }
      else { trace(nx); arc(v.l, nx.node, v.node); arc(v.r, nx.node, v.node); lp.splice(i, 1); const q = lp.indexOf(nx); lp[q] = make(nx.x, nx.z, v.l, nx.r); }
      if (lp.length < 3) { finish(lp); loops = loops.filter(l => l !== lp); }
    } else {
      const v = lp[i], u = lp[(i + 1) % n]; trace(v); const un = trace(u); arc(v.r, v.node, un);
      const m = make((v.x + u.x) / 2, (v.z + u.z) / 2, v.l, u.r); if (m.node !== v.node) { arc(v.l, v.node, m.node); } if (m.node !== un) arc(u.r, un, m.node);
      lp[i] = m; lp.splice((i + 1) % n, 1);
      if (lp.length < 3) { finish(lp); loops = loops.filter(l => l !== lp); }
    }
  }
  // Stitch the traces of each edge into a closed face.
  const faces = []; let area = 0, tmax = 0;
  for (const e of E) {
    const count = new Map(); for (let q = 0; q < e.arcs.length; q += 2) { const a = Math.min(e.arcs[q], e.arcs[q + 1]), b = Math.max(e.arcs[q], e.arcs[q + 1]), key = a * 4096 + b; count.set(key, (count.get(key) ?? 0) + 1); }
    const adj = new Map(), link = (a, b) => (adj.get(a) ?? adj.set(a, []).get(a)).push(b); let nseg = 0;
    for (const [key, c] of count) if (c & 1) { const a = Math.floor(key / 4096), b = key % 4096; link(a, b); link(b, a); nseg++; }
    if (!adj.has(e.b) || !adj.has(e.a)) return null;
    const path = [e.a, e.b]; let prev = -1, cur = e.b, steps = 0;
    while (cur !== e.a) { const o = adj.get(cur); if (!o || ++steps > nseg) return null; let nx = -1; for (const q of o) if (q !== prev) { nx = q; if (q !== e.a || o.length <= 2) break; } if (nx < 0) return null; prev = cur; cur = nx; if (cur !== e.a) path.push(cur); }
    if (steps !== nseg) return null;
    const pts = []; for (const q of path) { const [x, z, t] = N[q]; pts.push(x, z, t); if (t > tmax) tmax = t; }
    let A = 0; for (let q = 0, m = path.length; q < m; q++) { const r = (q + 1) % m, s0 = (pts[q * 3] - e.x) * e.dx + (pts[q * 3 + 1] - e.z) * e.dz, s1 = (pts[r * 3] - e.x) * e.dx + (pts[r * 3 + 1] - e.z) * e.dz; A += s0 * pts[r * 3 + 2] - s1 * pts[q * 3 + 2]; }
    if (A < -.05) return null; area += A / 2 * e.w; faces.push({ pts, e });
  }
  let want = 0; for (const p of rings) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) want += (p[j] * p[i + 1] - p[i] * p[j + 1]) / 2;
  if (Math.abs(area - want) > .003 * want + .15) return null;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const e of E) { x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); z0 = Math.min(z0, e.z); z1 = Math.max(z1, e.z); } for (const n of N) if (n[0] < x0 - .05 || n[0] > x1 + .05 || n[1] < z0 - .05 || n[1] > z1 + .05) return null;
  return { faces, tmax, edges: E };
}

/** Drop repeated and nearly straight points; also squash tiny jogs. Keeps orientation. */
export function simplify(p, tol = .1) {
  let q = p.slice();
  for (let go = true; go && q.length > 6;) { go = false; let best = tol, bi = -1; const n = q.length / 2;
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, c = (i + 1) % n, ax = q[a * 2], az = q[a * 2 + 1], dx = q[c * 2] - ax, dz = q[c * 2 + 1] - az, L = Math.hypot(dx, dz), px = q[i * 2] - ax, pz = q[i * 2 + 1] - az, d = L < .02 ? 0 : Math.abs(px * dz - pz * dx) / L; const l1 = Math.hypot(px, pz), dd = l1 < .06 ? 0 : d; if (dd < best) { best = dd; bi = i; } }
    if (bi >= 0) { q.splice(bi * 2, 2); go = true; } }
  return q;
}
export function area(p) { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return a / 2; }
/** Ring with the interior on the (-dz,dx) side for outers (positive area), the opposite for holes. */
export function orient(p, positive = true) { if (area(p) > 0 === positive) return p; const q = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); return q; }
