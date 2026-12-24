// Small mesh writer for hand-modelled buildings. No three.js here so it can be tested in Node.
// Every vertex carries: position, normal, colour, uv in metres, a window grid and a surface descriptor (see material.js).
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
export const rgb = h => [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)];
const NOWIN = [0, 0, 0, 0];
export const KIND = { plain: 0, ashlar: 1, slate: 2, panel: 3, stained: 5, louver: 6, clock: 7, brick: 8, hall: 9 };
/** Surface style. glow: 0–0.5 = flood-lit from the ground, 0.5–1 = the surface itself shines at night. win = [cell width, cell height, glass width share, glass height share]. */
export const style = (hex, { rough = .85, refl = 0, glow = 0, kind = 'plain', win = NOWIN } = {}) => ({ c: rgb(hex), m: [rough, refl, glow, KIND[kind]], win });

/** Area sign helper: returns the ring as [[x,z],…] ordered so that (dz,-dx) points outwards. */
export function ringOf(p) { const r = Array.isArray(p[0]) ? p.map(q => [q[0], q[1]]) : Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]); let a = 0; for (let i = 0; i < r.length; i++) { const s = r[i], t = r[(i + 1) % r.length]; a += s[0] * t[1] - t[0] * s[1]; } return a < 0 ? r.reverse() : r; }
/** Mitred inset of a ring (positive d = inwards). Good for modest distances. */
export function inset(ring, d) {
  const r = ringOf(ring), n = r.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, l2 = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const n1 = [-(b[1] - a[1]) / l1, (b[0] - a[0]) / l1], n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2], k = 1 + n1[0] * n2[0] + n1[1] * n2[1], s = d / Math.max(k, .35);
    out.push([b[0] + (n1[0] + n2[0]) * s, b[1] + (n1[1] + n2[1]) * s]);
  }
  return out;
}
export const circle = (x, z, r, n, ph = 0) => Array.from({ length: n }, (_, i) => { const a = ph + i / n * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; });
/** Local frame along a line: p(l, s) = l metres from A towards B, s metres to the side. */
export function frame(ax, az, bx, bz) { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; return { L, ux, uz, vx: -uz, vz: ux, p: (l, s) => [ax + ux * l - uz * s, az + uz * l + ux * s], rect(l0, l1, s0, s1) { return [this.p(l0, s0), this.p(l1, s0), this.p(l1, s1), this.p(l0, s1)]; } }; }
export function inRing(r, x, z) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }

export class Geo {
  constructor(triangulate) { this.tri = triangulate; this.P = []; this.N = []; this.C = []; this.U = []; this.W = []; this.M = []; this.I = []; this.base = 0; }
  get triangles() { return this.I.length / 3; }
  v(x, y, z, nx, ny, nz, u, v, s, w = s.win) { this.P.push(x, y, z); this.N.push(nx, ny, nz); this.C.push(s.c[0], s.c[1], s.c[2]); this.U.push(u, v); this.W.push(w[0], w[1], w[2], w[3]); this.M.push(s.m[0], s.m[1], s.m[2], s.m[3]); return this.P.length / 3 - 1; }
  /** Flat convex polygon of [x,y,z] points. `hint` is any vector on the outer side, so callers never think about winding. */
  face(pts, hint, s, o = {}) {
    let nx = 0, ny = 0, nz = 0; const n = pts.length;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-7) return; nx /= l; ny /= l; nz /= l;
    const flip = nx * hint[0] + ny * hint[1] + nz * hint[2] < 0; if (flip) { nx = -nx; ny = -ny; nz = -nz; }
    let tx, tz, bx, by, bz; const h = Math.hypot(nx, nz);
    if (h < .05) { tx = 1; tz = 0; bx = 0; by = 0; bz = 1; } else { tx = nz / h; tz = -nx / h; bx = -ny * nx / h; by = h; bz = -ny * nz / h; }
    const o0 = o.origin ?? pts[0], w = o.win ?? s.win, k0 = this.P.length / 3;
    for (const p of pts) this.v(p[0], p[1], p[2], nx, ny, nz, (p[0] - o0[0]) * tx + (p[2] - o0[2]) * tz + (o.u ?? 0), h < .05 ? p[2] - o0[2] : (p[0] - o0[0]) * bx + (p[1] - o0[1]) * by + (p[2] - o0[2]) * bz + (o.v ?? 0), s, w);
    for (let i = 1; i < n - 1; i++) flip ? this.I.push(k0, k0 + i + 1, k0 + i) : this.I.push(k0, k0 + i, k0 + i + 1);
  }
  /** Vertical wall between two ground points; n = outward side as [x,z]. The window grid is stretched to a whole number of bays. */
  wall(a, b, y0, y1, n, s, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .02 || y1 - y0 < .02) return; let w = o.win ?? s.win;
    if (w[0] > 0) { const c = Math.max(1, Math.round(L / w[0])); w = L < w[0] * .6 ? NOWIN : [L / c, w[1], w[2], w[3]]; }
    const nx = n[0], nz = n[1], left = (b[0] - a[0]) * nz - (b[1] - a[1]) * nx > 0, p = left ? a : b, q = left ? b : a, v0 = o.v ?? y0 - this.base, k = this.P.length / 3;
    this.v(p[0], y0, p[1], nx, 0, nz, 0, v0, s, w); this.v(q[0], y0, q[1], nx, 0, nz, L, v0, s, w); this.v(q[0], y1, q[1], nx, 0, nz, L, v0 + y1 - y0, s, w); this.v(p[0], y1, p[1], nx, 0, nz, 0, v0 + y1 - y0, s, w); this.I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  walls(ring, y0, y1, s, o = {}) { const r = ringOf(ring), k = o.inner ? -1 : 1; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > .02) this.wall(a, b, y0, y1, [(b[1] - a[1]) / L * k, -(b[0] - a[0]) / L * k], s, o); } }
  /** Horizontal polygon with holes, facing up (or down). */
  cap(ring, y, s, { holes = [], down = false } = {}) {
    const r = ringOf(ring), h = holes.map(ringOf), all = [r, ...h].flat(), k = this.P.length / 3, ny = down ? -1 : 1; for (const p of all) this.v(p[0], y, p[1], 0, ny, 0, p[0], p[1], s, NOWIN);
    for (const [a, b, c] of this.tri(r, h)) { const A = all[a], B = all[b], C = all[c], up = (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0; up !== down ? this.I.push(k + a, k + b, k + c) : this.I.push(k + a, k + c, k + b); }
  }
  /** Extruded block with an optional parapet. */
  prism(ring, y0, y1, wall, roof, { holes = [], parapet = 0, v, bottom = false } = {}) {
    this.walls(ring, y0, y1 + parapet, wall, { v }); for (const h of holes) this.walls(h, y0, y1 + parapet, wall, { inner: true, v });
    if (parapet) { const c = inset(ring, .35); this.cap(ring, y1 + parapet, roof, { holes: [c] }); this.walls(c, y1, y1 + parapet, roof, { inner: true }); this.cap(c, y1, roof, { holes }); } else this.cap(ring, y1, roof, { holes });
    if (bottom) this.cap(ring, y0, wall, { holes, down: true });
  }
  box(F, l0, l1, s0, s1, y0, y1, wall, roof = wall, o) { this.prism(F.rect(l0, l1, s0, s1), y0, y1, wall, roof, o); }
  /** Pitched roof with a real thickness, so eaves look right from the street. */
  gable(F, l0, l1, hw, eave, ridge, s, { over = .4, end = .3, edge = s, sc = 0 } = {}) {
    const k = (ridge - eave) / hw, ye = eave - k * over, t = .22, E = (l, sd) => { const p = F.p(l, sc + sd * (hw + over)); return [p[0], ye, p[1]]; }, R = l => { const p = F.p(l, sc); return [p[0], ridge + .02, p[1]]; }, dn = p => [p[0], p[1] - t, p[2]], a = l0 - end, b = l1 + end;
    for (const sd of [-1, 1]) { const o = [F.vx * sd, .6, F.vz * sd]; this.face([E(a, sd), E(b, sd), R(b), R(a)], o, s, { origin: E(a, sd) }); this.face([dn(E(a, sd)), dn(E(b, sd)), dn(R(b)), dn(R(a))], [-o[0], -1, -o[2]], edge); this.face([E(a, sd), E(b, sd), dn(E(b, sd)), dn(E(a, sd))], [o[0], 0, o[2]], edge); for (const [l, d] of [[a, -1], [b, 1]]) this.face([E(l, sd), R(l), dn(R(l)), dn(E(l, sd))], [F.ux * d, 0, F.uz * d], edge); }
  }
  hip(F, l0, l1, hw, eave, ridge, s, { over = .4, run = hw, sc = 0, flat = 0 } = {}) {
    const q = (l, sd, y) => { const p = F.p(l, sc + sd); return [p[0], y, p[1]]; }, a = l0 - over, b = l1 + over, h = hw + over, m0 = Math.min(l0 + run, (l0 + l1) / 2), m1 = Math.max(l1 - run, (l0 + l1) / 2), A = [q(a, -h, eave), q(b, -h, eave), q(b, h, eave), q(a, h, eave)], T = [q(m0, -flat, ridge), q(m1, -flat, ridge), q(m1, flat, ridge), q(m0, flat, ridge)];
    this.face([A[0], A[1], T[1], T[0]], [-F.vx, .5, -F.vz], s); this.face([A[3], A[2], T[2], T[3]], [F.vx, .5, F.vz], s); this.face([A[0], A[3], T[3], T[0]], [-F.ux, .5, -F.uz], s); this.face([A[1], A[2], T[2], T[1]], [F.ux, .5, F.uz], s); if (flat) this.face(T, [0, 1, 0], s);
    this.face(A, [0, -1, 0], s); this.walls(F.rect(a, b, sc - h, sc + h), eave - .25, eave, s);
  }
  /** Surface of revolution from a [[radius, y], …] profile going up. Smooth around unless flat. arc = [from, to] in turns. */
  lathe(x, z, prof, n, s, { ph = 0, flat = n <= 8, arc = [0, 1] } = {}) {
    const A = i => (arc[0] + (arc[1] - arc[0]) * i / n) * Math.PI * 2 + ph;
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], dy = y1 - y0, dr = r1 - r0, l = Math.hypot(dy, dr) || 1; if (l < 1e-6) continue; let ny = -dr / l, nr = dy / l; if (dy < 0 && Math.abs(nr) < 1e-6) nr = 0;
      for (let i = 0; i < n; i++) {
        const a = A(i), b = A(i + 1), m = (a + b) / 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), na = flat ? [Math.cos(m), Math.sin(m)] : [ca, sa], nb = flat ? na : [cb, sb], u0 = a * Math.max(r0, r1), u1 = b * Math.max(r0, r1), v0 = y0 - this.base, k = this.P.length / 3;
        this.v(x + ca * r0, y0, z + sa * r0, na[0] * nr, ny, na[1] * nr, u0, v0, s); this.v(x + cb * r0, y0, z + sb * r0, nb[0] * nr, ny, nb[1] * nr, u1, v0, s); this.v(x + cb * r1, y1, z + sb * r1, nb[0] * nr, ny, nb[1] * nr, u1, v0 + l, s); this.v(x + ca * r1, y1, z + sa * r1, na[0] * nr, ny, na[1] * nr, u0, v0 + l, s);
        if (r0 > 1e-4) this.I.push(k, k + 2, k + 1); if (r1 > 1e-4) this.I.push(k, k + 3, k + 2);
      }
    }
  }
  /** Arched panel on a wall: p = [x,z] foot centre, n = outward [x,z]. shape: 'round' | 'point' | 'rect'. */
  arch(p, n, y, w, h, s, { off = .05, shape = 'round', u = 0, v = 0 } = {}) {
    const tx = n[1], tz = -n[0], hw = w / 2, pts = [], spring = shape === 'rect' ? h : shape === 'round' ? h - hw : h - w * .85, add = (a, b) => pts.push([p[0] + n[0] * off + tx * a, y + b, p[1] + n[1] * off + tz * a]);
    add(-hw, 0); add(hw, 0); add(hw, spring);
    if (shape === 'round') for (let i = 1; i < 8; i++) add(Math.cos(i / 8 * Math.PI) * hw, spring + Math.sin(i / 8 * Math.PI) * hw);
    else if (shape === 'point') { for (let i = 1; i < 4; i++) { const a = i / 4 * 1.05; add(-hw + w * Math.cos(a), spring + w * Math.sin(a) * .98); } add(0, h); for (let i = 3; i > 0; i--) { const a = i / 4 * 1.05; add(hw - w * Math.cos(a), spring + w * Math.sin(a) * .98); } }
    add(-hw, spring); this.face(pts, [n[0], 0, n[1]], s, { origin: [p[0] + n[0] * off, y, p[1] + n[1] * off], u, v });
  }
  /** Height field clipped to a ring (concave rings are fine): used for shells and domes. */
  field(ring, step, hgt, s) {
    const r = ringOf(ring); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const e = step * .5, vert = new Map(), V = (x, z) => { const k = Math.round(x * 50) * 1e6 + Math.round(z * 50); let i = vert.get(k); if (i === undefined) { const nx = hgt(x - e, z) - hgt(x + e, z), nz = hgt(x, z - e) - hgt(x, z + e), l = Math.hypot(nx, 2 * e, nz); i = this.v(x, hgt(x, z), z, nx / l, 2 * e / l, nz / l, x, z, s); vert.set(k, i); } return i; };
    const clip = (P, ax, v, keep) => { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = (a[ax] - v) * keep, db = (b[ax] - v) * keep; if (da >= 0) o.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
    for (let x = x0; x < x1; x += step) { const col = clip(clip(r, 0, x, 1), 0, x + step, -1); if (col.length < 3) continue; for (let z = z0; z < z1; z += step) { const q = clip(clip(col, 1, z, 1), 1, z + step, -1).filter((p, i, a) => { const b = a[(i + 1) % a.length]; return Math.hypot(p[0] - b[0], p[1] - b[1]) > .02; }); if (q.length < 3) continue; const id = q.map(p => V(p[0], p[1])); for (const [a, b, c] of q.length < 5 ? (q.length === 3 ? [[0, 1, 2]] : [[0, 1, 2], [0, 2, 3]]) : this.tri(q, [])) { const A = q[a], B = q[b], C = q[c]; (B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) > 0 ? this.I.push(id[a], id[b], id[c]) : this.I.push(id[a], id[c], id[b]); } } }
  }
}
