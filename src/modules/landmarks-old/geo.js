// Geometry writer for hand-modelled architecture: everything of one landmark ends up in one indexed buffer with per-vertex paint.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
const C = new THREE.Color(), hex = new Map();
const lin = h => hex.get(h) ?? (C.set(h), hex.set(h, [Math.sqrt(C.r) * 255, Math.sqrt(C.g) * 255, Math.sqrt(C.b) * 255]).get(h));
/** Surface kinds understood by mat.js */
export const K = { plain: 0, ashlar: 1, rubble: 2, slate: 3, glass: 4, gold: 5, metal: 6, render: 7, relief: 8, rustic: 9, lamp: 10, stained: 11, clock: 12, paving: 13 };

export class G {
  constructor(o) { this.o = o; this.pos = []; this.nor = []; this.col = []; this.m = []; this.uv = []; this.idx = []; this.n = 0; this.stack = []; this.T = null; this.rgb = [255, 255, 255]; this.kind = 0; this.fl = [0, 1, 0]; this.glow = 0; this.wave = 0; this.wrap = 0; }
  paint(h, k = 0) { this.rgb = lin(h); this.kind = k; return this; }
  /** Floodlight: full strength at height y0, fading to 35 % at y0 + h. */
  flood(y0, h, s = 1) { this.fl = [y0, h, s]; return this; }
  push(x, y, z, yaw = 0, s = 1) { const P = this.T; this.stack.push(P); if (P) { const X = x, Z = z; x = P.x + X * P.c + Z * P.s; z = P.z - X * P.s + Z * P.c; y = P.y + y * P.k; s *= P.k; yaw += Math.atan2(P.s, P.c); } this.T = { x, y, z, c: Math.cos(yaw) * s, s: Math.sin(yaw) * s, k: s }; return this; }
  pop() { this.T = this.stack.pop(); return this; }
  v(p, n, u = 0, w = 0) {
    let [x, y, z] = p, [a, b, c] = n; const T = this.T;
    if (T) { const X = x * T.c + z * T.s, Z = -x * T.s + z * T.c; x = T.x + X; y = T.y + y * T.k; z = T.z + Z; const A = (a * T.c + c * T.s) / T.k; c = (-a * T.s + c * T.c) / T.k; a = A; }
    const f = this.fl, q = Math.min(1, Math.max(0, (y - f[0]) / f[1]));
    this.pos.push(x - this.o[0], y - this.o[1], z - this.o[2]); this.nor.push(a * 127, b * 127, c * 127, 0); this.col.push(this.rgb[0], this.rgb[1], this.rgb[2], this.kind); this.m.push(f[2] * (1 - .65 * q) * 127, this.glow * 255, this.wave * 255, this.wrap); this.uv.push(u, w); return this.n++;
  }
  tri(a, b, c, ua = [0, 0], ub = [1, 0], uc = [.5, 1]) { const n = nrm(a, b, c, c); if (!n) return; const i = this.v(a, n, ...ua); this.v(b, n, ...ub); this.v(c, n, ...uc); this.idx.push(i, i + 1, i + 2); }
  quad(a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) { const n = nrm(a, b, c, d); if (!n) return; const i = this.v(a, n, u0, v0); this.v(b, n, u1, v0); this.v(c, n, u1, v1); this.v(d, n, u0, v1); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); }
  // ---- boxes in a facade frame F (u along the wall, v = height, d = out of the wall)
  box(F, u0, u1, v0, v1, d0, d1, back = false) {
    const p = (u, v, d) => pt(F, u, v, d), U = u1 - u0, V = v1 - v0, D = d1 - d0;
    this.quad(p(u0, v0, d1), p(u1, v0, d1), p(u1, v1, d1), p(u0, v1, d1), 0, 0, U, V);
    this.quad(p(u1, v0, d1), p(u1, v0, d0), p(u1, v1, d0), p(u1, v1, d1), 0, 0, D, V); this.quad(p(u0, v0, d0), p(u0, v0, d1), p(u0, v1, d1), p(u0, v1, d0), 0, 0, D, V);
    this.quad(p(u0, v1, d1), p(u1, v1, d1), p(u1, v1, d0), p(u0, v1, d0), 0, 0, U, D); this.quad(p(u0, v0, d0), p(u1, v0, d0), p(u1, v0, d1), p(u0, v0, d1), 0, 0, U, D);
    if (back) this.quad(p(u1, v0, d0), p(u0, v0, d0), p(u0, v1, d0), p(u1, v1, d0), 0, 0, U, V);
  }
  /** Free-standing box centred on x,z with half sizes a (across) and b (along yaw). */
  cube(x, y0, z, a, b, h, yaw = 0) { this.box(axis(x, z, yaw), -a, a, y0, y0 + h, -b, b, true); }
  /** Block with a sloped top, for buttresses: top slopes from (v1, d0) down to (v1 - s, d1). */
  buttress(F, u0, u1, v0, v1, d0, d1, s) { const p = (u, v, d) => pt(F, u, v, d), t = v1 - s; this.quad(p(u0, v0, d1), p(u1, v0, d1), p(u1, t, d1), p(u0, t, d1), 0, 0, u1 - u0, t - v0); this.quad(p(u1, v0, d1), p(u1, v0, d0), p(u1, v1, d0), p(u1, t, d1)); this.quad(p(u0, v0, d0), p(u0, v0, d1), p(u0, t, d1), p(u0, v1, d0)); this.quad(p(u0, t, d1), p(u1, t, d1), p(u1, v1, d0), p(u0, v1, d0)); }
  /** Flat convex (or star-shaped around its first point) polygon on the wall plane. q maps (u,v) to texture space. */
  poly(F, pts, d, q = (u, v) => [u, v]) { const n = [F.nx, 0, F.nz], i0 = this.n; for (const [u, v] of pts) this.v(pt(F, u, v, d), n, ...q(u, v)); for (let i = 1; i < pts.length - 1; i++) this.idx.push(i0, i0 + i, i0 + i + 1); }
  /** Thick slab with an arbitrary (possibly concave) outline on the wall plane. */
  slab(F, pts, d0, d1) { const s = pts.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.area(s) < 0) { s.reverse(); pts = pts.slice().reverse(); } const t = THREE.ShapeUtils.triangulateShape(s, []); for (const [d, k] of [[d1, 1], [d0, -1]]) { const i0 = this.n, n = [F.nx * k, 0, F.nz * k]; for (const [u, v] of pts) this.v(pt(F, u, v, d), n, u, v); for (const [a, b, c] of t) k > 0 ? this.idx.push(i0 + a, i0 + b, i0 + c) : this.idx.push(i0 + a, i0 + c, i0 + b); } pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length]; this.quad(pt(F, a[0], a[1], d1), pt(F, a[0], a[1], d0), pt(F, b[0], b[1], d0), pt(F, b[0], b[1], d1)); }); }
  /** Raised moulding that follows an open path (left foot, over the top, right foot), t wide, from d0 to d1. */
  band(F, path, t, d0, d1) {
    const N = path.length, out = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(N - 1, i + 1)], l1 = i ? Math.hypot(p[0] - a[0], p[1] - a[1]) || 1 : 1, l2 = i < N - 1 ? Math.hypot(b[0] - p[0], b[1] - p[1]) || 1 : 1; const n1 = i ? [-(p[1] - a[1]) / l1, (p[0] - a[0]) / l1] : null, n2 = i < N - 1 ? [-(b[1] - p[1]) / l2, (b[0] - p[0]) / l2] : null, A = n1 ?? n2, B = n2 ?? n1, k = t / Math.max(.4, 1 + A[0] * B[0] + A[1] * B[1]); return [p[0] + (A[0] + B[0]) * k, p[1] + (A[1] + B[1]) * k]; });
    for (let i = 0; i < N - 1; i++) { const a = path[i], b = path[i + 1], A = out[i], B = out[i + 1], P = (q, d) => pt(F, q[0], q[1], d); this.quad(P(a, d1), P(b, d1), P(B, d1), P(A, d1)); this.quad(P(A, d1), P(B, d1), P(B, d0), P(A, d0)); this.quad(P(b, d1), P(a, d1), P(a, d0), P(b, d0)); }
  }
  // ---- rings and roofs
  /** Sweep a profile [[out, y], …] around a closed ring (walls, cornices, plinths, mansards, parapets). */
  sweep(ring, prof) { let u = 0; const L = prof.map(([o]) => offset(ring, o)); for (let i = 0; i < ring.length; i++) { const j = (i + 1) % ring.length, l = Math.hypot(ring[j][0] - ring[i][0], ring[j][1] - ring[i][1]); let v = 0; for (let k = 0; k < prof.length - 1; k++) { const a = L[k][i], b = L[k][j], c = L[k + 1][j], d = L[k + 1][i], y0 = prof[k][1], y1 = prof[k + 1][1], h = Math.hypot(prof[k + 1][0] - prof[k][0], y1 - y0); this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], u, v, u + l, v + h); v += h; } u += l; } }
  /** Horizontal polygon with holes, facing up (or down). */
  flat(ring, y, holes = [], down = false) { const s = ring.map(p => new THREE.Vector2(p[0], p[1])), hs = holes.map(h => h.map(p => new THREE.Vector2(p[0], p[1]))), all = [ring, ...holes].flat(), i0 = this.n, n = [0, down ? -1 : 1, 0]; const t = THREE.ShapeUtils.triangulateShape(s, hs); for (const p of all) this.v([p[0], y, p[1]], n, p[0], p[1]); for (const [a, b, c] of t) { const A = all[a], B = all[b], Q = all[c], up = (B[0] - A[0]) * (Q[1] - A[1]) - (B[1] - A[1]) * (Q[0] - A[0]) < 0; up !== down ? this.idx.push(i0 + a, i0 + b, i0 + c) : this.idx.push(i0 + a, i0 + c, i0 + b); } }
  /** Roof wing along A→B, w wide. hip = length of the hipped end (0 = gable, closed with the current wall paint from o.gable). */
  wing(ax, az, bx, bz, w, eave, ridge, o = {}) {
    const l = Math.hypot(bx - ax, bz - az), F = { x: ax, z: az, rx: (bx - ax) / l, rz: (bz - az) / l, len: l }; F.nx = -F.rz; F.nz = F.rx; const over = o.over ?? .4, e = o.end ?? .25, h = w / 2 + over, y0 = eave - (ridge - eave) * over / (w / 2), hA = o.hipA ?? 0, hB = o.hipB ?? 0, eA = hA ? over : e, eB = hB ? over : e, p = (u, v, d) => pt(F, u, v, d);
    const A = p(hA || -eA, ridge, 0), B = p(l - hB + (hB ? 0 : eB), ridge, 0), s = Math.hypot(h, ridge - y0);
    this.paint(o.color ?? '#3b424b', o.kind ?? K.slate);
    this.quad(p(-eA, y0, h), p(l + eB, y0, h), B, A, 0, 0, l, s); this.quad(p(l + eB, y0, -h), p(-eA, y0, -h), A, B, 0, 0, l, s);
    this.quad(B, p(l + eB, y0, h), p(-eA, y0, h), A); this.quad(A, p(-eA, y0, -h), p(l + eB, y0, -h), B); // underside
    if (hA) this.tri(p(-eA, y0, -h), p(-eA, y0, h), A); if (hB) this.tri(p(l + eB, y0, h), p(l + eB, y0, -h), B);
    this.quad(p(-eA, y0 - .18, h), p(l + eB, y0 - .18, h), p(l + eB, y0, h), p(-eA, y0, h)); this.quad(p(l + eB, y0 - .18, -h), p(-eA, y0 - .18, -h), p(-eA, y0, -h), p(l + eB, y0, -h));
    if (o.gable) { this.paint(...o.gable); if (!hA) this.tri(p(0, eave, -w / 2), p(0, eave, w / 2), p(0, ridge, 0), [0, eave], [w, eave], [w / 2, ridge]); if (!hB) this.tri(p(l, eave, w / 2), p(l, eave, -w / 2), p(l, ridge, 0), [0, eave], [w, eave], [w / 2, ridge]); }
    return F;
  }
  /** Turned shape around a vertical axis. prof = [[r, y], …] from bottom to top; smooth shades it round. */
  lathe(x, z, prof, seg = 8, { ph = 0, a0 = 0, a1 = Math.PI * 2, smooth = false, sx = 1, sz = 1 } = {}) {
    if (this.kind === K.slate && prof[0][0] > .3) prof = [[0, prof[0][1]], ...prof]; this.wrap = smooth ? 255 : 0; // closed underside; masonry follows the curve
    const P = (i, k) => { const a = ph + a0 + (a1 - a0) * i / seg, r = prof[k][0]; return [x + Math.sin(a) * r * sx, prof[k][1], z + Math.cos(a) * r * sz]; };
    for (let k = 0; k < prof.length - 1; k++) { const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], sl = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / sl, nr = (y1 - y0) / sl;
      for (let i = 0; i < seg; i++) { const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1), w = (a1 - a0) / seg * Math.max(r0, r1), y = [i * w, y0, (i + 1) * w, y0 + sl];
        if (smooth) { const A = ph + a0 + (a1 - a0) * i / seg, B = ph + a0 + (a1 - a0) * (i + 1) / seg, n1 = [Math.sin(A) * nr, ny, Math.cos(A) * nr], n2 = [Math.sin(B) * nr, ny, Math.cos(B) * nr], j = this.v(a, n1, y[0], y[1]); this.v(b, n2, y[2], y[1]); this.v(c, n2, y[2], y[3]); this.v(d, n1, y[0], y[3]); this.idx.push(j, j + 1, j + 2, j, j + 2, j + 3); }
        else this.quad(a, b, c, d, ...y); } }
    this.wrap = 0;
  }
  /** Ellipsoid for sculpture. */
  ball(x, y, z, a, b, c, seg = 10, ring = 7) { const i0 = this.n; for (let j = 0; j <= ring; j++) for (let i = 0; i <= seg; i++) { const t = Math.PI * j / ring, f = 2 * Math.PI * i / seg, s = [Math.sin(t) * Math.sin(f), Math.cos(t), Math.sin(t) * Math.cos(f)], n = [s[0] / a, s[1] / b, s[2] / c], l = Math.hypot(...n); this.v([x + s[0] * a, y + s[1] * b, z + s[2] * c], n.map(q => q / l)); } for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) { const p = i0 + j * (seg + 1) + i, q = p + seg + 1; this.idx.push(p, q, q + 1, p, q + 1, p + 1); } }
  /** Tapered limb between two points. */
  limb(a, b, ra, rb, seg = 8) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map(q => q / l), t = Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0], u = cross(t, w), ul = Math.hypot(...u), U = u.map(q => q / ul), V = cross(w, U), i0 = this.n; for (const [p, r] of [[a, ra], [b, rb]]) for (let i = 0; i <= seg; i++) { const f = 2 * Math.PI * i / seg, n = [0, 1, 2].map(k => U[k] * Math.cos(f) + V[k] * Math.sin(f)); this.v([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n); } for (let i = 0; i < seg; i++) this.idx.push(i0 + i, i0 + i + 1, i0 + seg + 2 + i, i0 + i, i0 + seg + 2 + i, i0 + seg + 1 + i); this.ball(...a, ra, ra, ra, seg, 4); this.ball(...b, rb, rb, rb, seg, 4); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true)); g.setAttribute('aM', new THREE.BufferAttribute(new Uint8Array(this.m), 4, true)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere(); return g; }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function nrm(a, b, c, d) { const p = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], q = c === d ? [b[0] - a[0], b[1] - a[1], b[2] - a[2]] : [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = c === d ? cross(q, p) : cross(p, q), l = Math.hypot(...n); return l < 1e-7 ? null : [n[0] / l, n[1] / l, n[2] / l]; }
export const pt = (F, u, v, d) => [F.x + F.rx * u + F.nx * d, v, F.z + F.rz * u + F.nz * d];
/** Facade frame for a wall from p to q; outside is on the left hand when walking p→q seen from above (ring order made by `ring`). */
export function frame(p, q) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), rx = (q[0] - p[0]) / l, rz = (q[1] - p[1]) / l; return { x: p[0], z: p[1], rx, rz, nx: -rz, nz: rx, len: l }; }
/** Frame centred on x,z whose outward direction is yaw. */
export const axis = (x, z, yaw) => ({ x, z, nx: Math.sin(yaw), nz: Math.cos(yaw), rx: Math.cos(yaw), rz: -Math.sin(yaw), len: 0 });
export const area = r => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Flat OSM array → [[x,z]…] in building order (hole=true gives the reverse), with jogs below tol removed. */
export function ring(p, hole = false, tol = 0) { let r = []; for (let i = 0; i < p.length; i += 2) r.push([p[i], p[i + 1]]); if (tol) for (let go = true; go && r.length > 4;) { go = false; let bi = -1, bd = tol; for (let i = 0; i < r.length; i++) { const a = r[(i + r.length - 1) % r.length], b = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, d = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / L; if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { r.splice(bi, 1); go = true; } } if (area(r) < 0 === hole) r.reverse(); return r; }
export function offset(r, o) { if (!o) return r; const N = r.length; return r.map((p, i) => { const a = frame(r[(i + N - 1) % N], p), b = frame(p, r[(i + 1) % N]), k = o / Math.max(.45, 1 + a.nx * b.nx + a.nz * b.nz); return [p[0] + (a.nx + b.nx) * k, p[1] + (a.nz + b.nz) * k]; }); }
export const edges = r => r.map((p, i) => frame(p, r[(i + 1) % r.length]));
export const regular = (x, z, r, n, ph = 0) => Array.from({ length: n }, (_, i) => { const a = ph + i * 2 * Math.PI / n; return [x + Math.sin(a) * r, z + Math.cos(a) * r]; });
/** Opening outline from the left foot over the head to the right foot. */
export function outline(u, v, w, h, st = 'rect', seg = 8) { const a = u - w / 2, b = u + w / 2, r = w / 2, P = [[a, v]]; if (st === 'rect') P.push([a, v + h], [b, v + h]); else if (st === 'arch') for (let i = 0; i <= seg; i++) { const t = Math.PI * (1 - i / seg); P.push([u + Math.cos(t) * r, v + h - r + Math.sin(t) * r]); } else if (st === 'segment') for (let i = 0; i <= seg; i++) { const t = i / seg * 2 - 1; P.push([u + t * r, v + h - w * .16 * t * t]); } else { const H = w * .87; for (let i = 0; i <= seg; i++) { const t = Math.PI / 3 * i / seg; P.push([b - Math.cos(t) * w, v + h - H + Math.sin(t) * w]); } for (let i = seg - 1; i >= 0; i--) { const t = Math.PI / 3 * i / seg; P.push([a + Math.cos(t) * w, v + h - H + Math.sin(t) * w]); } } P.push([b, v]); return P; }

/** Two-level writer: s = shell (always drawn), d = close detail. */
export class Build {
  constructor(o, seed) { this.s = new G(o); this.d = new G(o); this.r = rng(seed); this.trim = '#d8c39a'; }
  flood(...a) { this.s.flood(...a); this.d.flood(...a); return this; }
  push(...a) { this.s.push(...a); this.d.push(...a); return this; } pop() { this.s.pop(); this.d.pop(); return this; }
  /** One window. o: st (rect|arch|segment|ogive), nx, ny panes, sur (surround width), dep, hood, sill, kind, lit (probability), glass colour, cross. */
  win(F, u, v, w, h, o = {}) {
    if (this.pl && v < this.pl[0]) F = { ...F, x: F.x + F.nx * this.pl[1], z: F.z + F.nz * this.pl[1] };
    const s = this.s, d = this.d, st = o.st ?? 'rect', path = outline(u, v, w, h, st, o.seg ?? 6), nx = o.nx ?? 2, ny = o.ny ?? Math.max(2, Math.round(h / w * nx)), t = o.sur ?? .16, dep = o.dep ?? .13; const a = u - w / 2;
    s.glow = this.r() < (o.lit ?? .5) ? .45 + this.r() * .55 : .04; s.paint(o.glass ?? '#27313c', o.kind ?? K.glass); s.poly(F, path.slice().reverse(), .02, (x, y) => [(x - a) / w * nx, (y - v) / h * ny]); s.glow = 0;
    if (o.bare) return; d.paint(o.trim ?? this.trim, K.plain); if (t) d.band(F, path, t, 0, dep); if (o.sill !== 0) d.box(F, a - t - .06, a + w + t + .06, v - .16, v, 0, dep + .1);
    if (o.cross) { d.box(F, u - .07, u + .07, v, v + h, 0, dep); d.box(F, a, a + w, v + h * .62, v + h * .62 + .13, 0, dep - .01); }
    if (o.hood === 'flat') d.box(F, a - t - .16, a + w + t + .16, v + h + t + .1, v + h + t + .28, 0, dep + .22); if (o.hood === 'tri' || o.hood === 'curve') { const y = v + h + t + .1, x0 = a - t - .18, x1 = a + w + t + .18; d.box(F, x0, x1, y, y + .14, 0, dep + .2); if (o.hood === 'tri') d.slab(F, [[x0, y + .14], [x1, y + .14], [u, y + .14 + w * .3]], 0, dep + .18); else d.slab(F, [...Array(7)].map((_, i) => { const q = i / 6 * 2 - 1; return [u + q * (x1 - x0) / 2, y + .14 + (1 - q * q) * w * .28]; }), 0, dep + .18); }
    if (o.key) d.box(F, u - .13, u + .13, v + h - .05, v + h + t + .16, 0, dep + .08);
  }
  /** Even rows of windows on a wall. floors: [{v, w, h, …win options, n?}] */
  rows(F, floors, bay = 3.4, margin = .7) { const n = Math.floor((F.len - 2 * margin) / bay + .25); if (n < 1) return 0; const b = (F.len - 2 * margin) / n; for (const f of floors) for (let i = 0; i < n; i++) if (!f.skip?.includes(i)) this.win(F, margin + b * (i + .5), f.v, Math.min(f.w, b - .5), f.h, f); return n; }
  /** Dormer whose face stands `back` metres behind the wall plane. */
  dormer(F, u, v, w, h, back, o = {}) { const s = this.s, D = { ...F, x: F.x - F.nx * back, z: F.z - F.nz * back }, L = o.deep ?? h * 1.1, r = h + w * (o.rise ?? .45); s.paint(o.wall ?? this.trim, K.plain); s.box(D, u - w / 2, u + w / 2, v - .3, v + h, -L, 0); s.poly(D, [[u - w / 2, v + h], [u + w / 2, v + h], [u, v + r]], 0); s.paint(o.roof ?? '#363d46', K.slate); const e = .16, f = .22, q = (a, b, c) => pt(D, a, b, c), y = v + h - .05, Q = L + w * .5; s.quad(q(u + w / 2 + e, y, f), q(u + w / 2 + e, y, -Q), q(u, v + r + .12, -Q), q(u, v + r + .12, f)); s.quad(q(u - w / 2 - e, y, -Q), q(u - w / 2 - e, y, f), q(u, v + r + .12, f), q(u, v + r + .12, -Q)); s.quad(q(u, v + r + .12, f), q(u, v + r + .12, -.1), q(u + w / 2 + e, y, -.1), q(u + w / 2 + e, y, f)); s.quad(q(u, v + r + .12, -.1), q(u, v + r + .12, f), q(u - w / 2 - e, y, f), q(u - w / 2 - e, y, -.1)); s.paint(o.wall ?? this.trim, K.plain); for (const k of [1, -1]) { const a = q(u + k * (w / 2 + e), y - .12, f), b = q(u + k * (w / 2 + e), y + .02, f), c = q(u, v + r + .14, f), g = q(u, v + r - .06, f); k > 0 ? s.quad(a, b, c, g) : s.quad(g, c, b, a); } this.win(D, u, v + .15, w * .62, h - .3, { sur: .1, dep: .08, sill: 0, ...o.win }); }
  chimney(x, y0, z, a, b, h, yaw, c = '#b7a283') { this.s.paint(c, K.ashlar); this.s.cube(x, y0, z, a, b, h, yaw); this.s.cube(x, y0 + h - .35, z, a + .1, b + .1, .35, yaw); }
}
