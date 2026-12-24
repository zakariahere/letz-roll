// Geometry kit for bridges: typed bins of quads, arc-length paths, stone arcades. No three.js here, so Node tests can run it.
export const L = { smooth: 0, asphalt: 1, slabs: 2, sett: 3, ashlar: 4, concrete: 5, wood: 6, ballast: 7 };
export const rgb = h => [16, 8, 0].map(s => { const c = (h >> s & 255) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
const byte = v => v <= 0 ? 0 : v >= 1 ? 255 : v * 255 | 0;

export class Bin {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.mat = []; this.idx = []; this.n = 0; }
  get triangles() { return this.idx.length / 3; }
  /** Quad a-b-c-d (each [x,y,z]) turned to face `hint`; uv = four [u,v] in metres; m = {l: layer, c: rgb, g: glow number or [4], road?: [type, halfWidth, lanes]}. */
  quad(a, b, c, d, hint, uv, m) {
    let ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const len = Math.hypot(nx, ny, nz); if (len < 1e-7) return;
    const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0, s = (flip ? -127 : 127) / len, n = this.n; nx *= s; ny *= s; nz *= s;
    const R = m.road, g = m.g ?? 0, C = m.c;
    for (let i = 0; i < 4; i++) {
      const p = i === 0 ? a : i === 1 ? b : i === 2 ? c : d; this.pos.push(p[0], p[1], p[2]); this.nor.push(nx, ny, nz, 0); this.uv.push(uv[i][0], uv[i][1]);
      this.col.push(byte(C[0]), byte(C[1]), byte(C[2]), byte(typeof g === 'number' ? g : g[i])); this.mat.push(m.l, R ? R[0] : 0, R ? Math.min(255, R[1] * 10) : 0, R ? R[2] : 0);
    }
    flip ? this.idx.push(n, n + 2, n + 1, n, n + 3, n + 2) : this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); this.n += 4;
  }
  /** Eight-corner solid: lower ring lo[4], upper ring up[4] in the same order. faces: 'tbs' picks top, bottom, sides. gl/gu = glow below/above. */
  hexa(lo, up, m, faces = 'ts', gl = m.g ?? 0, gu = gl) {
    const cx = (lo[0][0] + lo[2][0] + up[0][0] + up[2][0]) / 4, cz = (lo[0][2] + lo[2][2] + up[0][2] + up[2][2]) / 4;
    if (faces.includes('s')) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, a = lo[i], b = lo[j], w = Math.hypot(b[0] - a[0], b[2] - a[2]), h = [(a[0] + b[0]) / 2 - cx, 0, (a[2] + b[2]) / 2 - cz]; this.quad(a, b, up[j], up[i], h, [[0, a[1]], [w, b[1]], [w, up[j][1]], [0, up[i][1]]], { ...m, g: [gl, gl, gu, gu] }); }
    const flat = r => r.map(p => [p[0], p[2]]);
    if (faces.includes('t')) this.quad(...up, [0, 1, 0], flat(up), { ...m, g: gu }); if (faces.includes('b')) this.quad(...lo, [0, -1, 0], flat(lo), { ...m, g: gl });
  }
  /** Upright box: centre (x,z), y0..y1, along-direction (tx,tz), half sizes ha along and ho across. */
  post(x, z, y0, y1, tx, tz, ha, ho, m, faces = 'ts') { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, o]) => [x + tx * a * ha - tz * o * ho, z + tz * a * ha + tx * o * ho]); this.hexa(c.map(p => [p[0], y0, p[1]]), c.map(p => [p[0], y1, p[1]]), m, faces); }
  /** Square bar between two points: hw across, h tall, y of the points is the bar's top. Ends stay open unless faces has 'e'. */
  bar(a, b, hw, h, m, faces = 'tbs') { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, rx = -dz / l * hw, rz = dx / l * hw; const up = [[a[0] - rx, a[1], a[2] - rz], [b[0] - rx, b[1], b[2] - rz], [b[0] + rx, b[1], b[2] + rz], [a[0] + rx, a[1], a[2] + rz]]; const lo = up.map(p => [p[0], p[1] - h, p[2]]), g = m.g ?? 0;
    if (faces.includes('s')) for (const [i, j, d] of faces.includes('e') ? [[0, 1, -1], [2, 3, 1], [1, 2, 0], [3, 0, 0]] : [[0, 1, -1], [2, 3, 1]]) { const w = Math.hypot(lo[j][0] - lo[i][0], lo[j][2] - lo[i][2]); this.quad(lo[i], lo[j], up[j], up[i], d ? [rx * d, 0, rz * d] : [i === 1 ? dx : -dx, 0, i === 1 ? dz : -dz], [[0, lo[i][1]], [w, lo[j][1]], [w, up[j][1]], [0, up[i][1]]], m); }
    if (faces.includes('t')) this.hexa(lo, up, m, 't', g); if (faces.includes('b')) this.hexa(lo, up, m, 'b', g); }
}

/** Arc-length path over [x,y,z,...]. at(s, off) gives a point `off` metres to the right; tangents are smoothed at the vertices. */
export class Path {
  constructor(p) {
    const P = []; for (let i = 0; i < p.length; i += 3) { const q = P.at(-1); if (!q || Math.hypot(p[i] - q[0], p[i + 2] - q[2]) > .05) P.push([p[i], p[i + 1], p[i + 2]]); } if (P.length < 2) P.push([p.at(-3) + .06, p.at(-2), p.at(-1)]);
    this.P = P; const S = this.S = [0], D = []; for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]); S.push(S[i - 1] + l); D.push([(P[i][0] - P[i - 1][0]) / l, (P[i][2] - P[i - 1][2]) / l]); }
    this.D = D; this.L = S.at(-1);
    this.V = P.map((_, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i)], x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; });
  }
  static join(ways) { return new Path(ways.flat()); }
  seg(s) { let i = 0; while (i < this.D.length - 1 && s > this.S[i + 1]) i++; return i; }
  frame(s) { const i = this.seg(s), a = this.P[i], b = this.P[i + 1], l = this.S[i + 1] - this.S[i], t = (s - this.S[i]) / l, k = Math.max(0, Math.min(1, t)), v = this.V[i], w = this.V[i + 1]; let tx = v[0] + (w[0] - v[0]) * k, tz = v[1] + (w[1] - v[1]) * k; const q = Math.hypot(tx, tz) || 1; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * t, tx: tx / q, tz: tz / q }; }
  at(s, off = 0, y) { const f = this.frame(s); return [f.x - f.tz * off, y ?? f.y, f.z + f.tx * off]; }
}

export const floodlight = (y, base, k = 11) => .2 + .75 * Math.exp(-Math.max(0, y - base) / k);

/** Row of stone arches along a path between offsets o0 < o1.
 *  piers: centre stations; top(s): top of the masonry; base(s, off): foot of a pier; pw: pier thickness; crown: stone above the arch. */
export function arcade(bin, path, { o0, o1, piers, top, base, pw = 1.8, crown = .9, stone, ring, batter = .02, rise = 1, segs = 14, ringT = .5, glow = 1, band = true, solids }) {
  const st = { l: L.ashlar, c: stone }, rg = { l: L.ashlar, c: ring ?? stone }, G = (y, b) => glow * floodlight(y, b), spring = [], n = piers.length - 1, sides = [[o0, -1], [o1, 1]];
  const out = (s, k) => { const f = path.frame(s); return [-f.tz * k, 0, f.tx * k]; }, along = (s, k) => { const f = path.frame(s); return [f.tx * k, 0, f.tz * k]; };
  for (let i = 0; i < n; i++) {
    const a = piers[i] + pw / 2, b = piers[i + 1] - pw / 2, h = (b - a) / 2, mid = (a + b) / 2, foot = Math.min(base(a, (o0 + o1) / 2), base(b, (o0 + o1) / 2), base(mid, (o0 + o1) / 2)), lid = Math.min(top(a), top(b), top(mid)) - crown;
    const r = Math.max(.35, Math.min(h * rise, lid - foot - 1.1)), y0 = lid - r; spring.push(y0);
    const pt = k => { const t = -Math.cos(Math.PI * k / segs); return [mid + t * h, y0 + r * Math.sqrt(Math.max(0, 1 - t * t))]; };
    const rt = Math.min(ringT, h * .3), rp = k => { const t = -Math.cos(Math.PI * k / segs), q = Math.sqrt(Math.max(0, 1 - t * t)); return [mid + t * (h + rt), y0 + q * (r + rt * .92)]; };
    for (let k = 0; k < segs; k++) {
      const [s0, i0] = pt(k), [s1, i1] = pt(k + 1), t0 = top(s0), t1 = top(s1), up = .22 * glow, g0 = Math.min(1, G(i0, foot) + up), g1 = Math.min(1, G(i1, foot) + up);
      for (const [o, d] of sides) bin.quad(path.at(s0, o, i0), path.at(s1, o, i1), path.at(s1, o, t1), path.at(s0, o, t0), out(mid, d), [[s0, i0], [s1, i1], [s1, t1], [s0, t0]], { ...st, g: [g0, g1, G(t1, foot), G(t0, foot)] });
      const v0 = h * Math.PI * k / segs, v1 = h * Math.PI * (k + 1) / segs; bin.quad(path.at(s0, o0, i0), path.at(s1, o0, i1), path.at(s1, o1, i1), path.at(s0, o1, i0), [path.frame(mid).tx * (mid - (s0 + s1) / 2), -1.2 * h + (y0 - (i0 + i1) / 2) * .4, path.frame(mid).tz * (mid - (s0 + s1) / 2)], [[o0, v0], [o0, v1], [o1, v1], [o1, v0]], { ...st, g: [g0 * 1.1, g1 * 1.1, g1 * 1.1, g0 * 1.1] });
      if (rt > .15) { const [a0, b0] = rp(k), [a1, b1] = rp(k + 1); for (const [o, d] of sides) { const e = o + d * .07; bin.quad(path.at(s0, e, i0), path.at(s1, e, i1), path.at(a1, e, b1), path.at(a0, e, b0), out(mid, d), [[v0, 0], [v1, 0], [v1, rt], [v0, rt]], { ...rg, g: [g0, g1, g1, g0] }); } }
    }
  }
  for (let i = 0; i <= n; i++) {
    const p = piers[i], s0 = p - pw / 2, s1 = p + pw / 2, om = (o0 + o1) / 2, y1 = Math.max(spring[i - 1] ?? -1e9, spring[i] ?? -1e9), low = Math.min(spring[i - 1] ?? 1e9, spring[i] ?? 1e9), foot = Math.min(base(p, om), base(p, o0), base(p, o1)), H = Math.max(.1, y1 - foot), cuts = Math.max(1, Math.min(5, Math.ceil(H / 5)));
    const ringAt = y => { const e = batter * Math.max(0, y1 - y); return [path.at(s0 - e, o0 - e, y), path.at(s1 + e, o0 - e, y), path.at(s1 + e, o1 + e, y), path.at(s0 - e, o1 + e, y)]; };
    for (let c = 0; c < cuts; c++) { const a = foot + H * c / cuts, b = foot + H * (c + 1) / cuts, A = ringAt(a), B = ringAt(b); [[0, 1, out(p, -1), pw], [1, 2, along(p, 1), o1 - o0], [2, 3, out(p, 1), pw], [3, 0, along(p, -1), o1 - o0]].forEach(([u, v, hnt, w]) => bin.quad(A[u], A[v], B[v], B[u], hnt, [[0, a], [w, a], [w, b], [0, b]], { ...st, g: [G(a, foot), G(a, foot), G(b, foot), G(b, foot)] })); }
    for (const [o, d] of sides) bin.quad(path.at(s0, o, y1), path.at(s1, o, y1), path.at(s1, o, top(s1)), path.at(s0, o, top(s0)), out(p, d), [[s0, y1], [s1, y1], [s1, top(s1)], [s0, top(s0)]], { ...st, g: [G(y1, foot), G(y1, foot), G(top(s1), foot), G(top(s0), foot)] });
    if (y1 - low > .05) for (const k of [-1, 1]) { const yy = k < 0 ? spring[i - 1] : spring[i], s = k < 0 ? s0 : s1; if (yy < y1 - .05) continue; } // unequal springings: the taller side already closes the pier
    if (band && H > 2.5 && i > 0 && i < n) { const e = .16, r = y => [path.at(s0 - e, o0 - e, y), path.at(s1 + e, o0 - e, y), path.at(s1 + e, o1 + e, y), path.at(s0 - e, o1 + e, y)]; bin.hexa(r(low - .5), r(low - .05), rg, 'tbs', G(low, foot)); }
    solids?.(p, pw / 2, o0, o1, foot, y1);
  }
  return spring;
}

/** Continuous box section along a path. sec(s) returns the outline [[off,y],...] in order round the section (open strip between consecutive points, closed). */
export function sweep(bin, path, stations, sec, m, { closed = true, glow } = {}) {
  let prev = null; for (const s of stations) { const c = sec(s).map(([o, y]) => ({ p: path.at(s, o, y), o, y })); if (prev) { const cy = c.reduce((a, q) => a + q.y, 0) / c.length, co = c.reduce((a, q) => a + q.o, 0) / c.length, f = path.frame(s); let per = 0;
    for (let i = 0; i < c.length - (closed ? 0 : 1); i++) { const j = (i + 1) % c.length, a = c[i], b = c[j], A = prev.c[i], B = prev.c[j], w = Math.hypot(a.o - b.o, a.y - b.y); let no = -(b.y - a.y), ny = b.o - a.o; if (no * ((a.o + b.o) / 2 - co) + ny * ((a.y + b.y) / 2 - cy) < 0) { no = -no; ny = -ny; }
      bin.quad(A.p, B.p, b.p, a.p, [-f.tz * no, ny, f.tx * no], [[prev.s, per], [prev.s, per + w], [s, per + w], [s, per]], { ...m, g: glow ? [glow(A.y, prev.s), glow(B.y, prev.s), glow(b.y, s), glow(a.y, s)] : m.g }); per += w; } } prev = { c, s }; }
}
export const range = (a, b, step) => { const n = Math.max(1, Math.ceil((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
