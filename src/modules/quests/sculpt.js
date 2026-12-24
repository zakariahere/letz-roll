// Solid things: the golden lion (modelled as a smooth field, then meshed), its plinth, the race gate and the ghost rider.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const GOLD = [.98, .55, .10], PALE = [.66, .25, .035], RED = [.72, .04, .04], DARK = [.05, .03, .02];
/** Our own Roude Léiw: rampant, crowned, two tails, a bit too pleased with himself. Prims are tapered capsules [x,y,z,r, x,y,z,r, blend, colour]. */
function prims() {
  const P = [], cap = (a, b, k = .03, c = GOLD) => P.push([...a, ...b, k, c]), chain = (pts, k, c) => { for (let i = 1; i < pts.length; i++) cap(pts[i - 1], pts[i], k, c); }, curve = (pts, k, c, m = 5) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]; for (let j = 0; j < m; j++) { const t = j / m; o.push([0, 1, 2, 3].map(a => .5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t * t * t))); } } o.push(pts.at(-1)); chain(o, k, c); }, dot = (x, y, z, r, k, c) => cap([x, y, z, r], [x + .001, y, z, r], k, c);
  cap([-.07, .27, 0, .082], [-.01, .40, 0, .076], .04); cap([-.01, .40, 0, .076], [.03, .53, 0, .10], .05);
  dot(-.055, .235, .055, .07, .04); dot(-.075, .235, -.055, .07, .04);
  chain([[-.03, .20, .065, .05], [.055, .135, .075, .036], [-.005, .055, .075, .026], [.01, .03, .075, .028], [.075, .022, .078, .026]], .018);
  chain([[-.08, .20, -.065, .05], [-.03, .125, -.075, .036], [-.12, .06, -.075, .026], [-.11, .03, -.075, .028], [-.045, .022, -.078, .026]], .018);
  chain([[.05, .52, .07, .046], [.15, .50, .09, .036], [.215, .575, .09, .03], [.25, .60, .09, .036]], .02);
  chain([[.05, .47, -.07, .046], [.145, .42, -.09, .036], [.225, .455, -.09, .03], [.262, .468, -.09, .036]], .02);
  for (const [x, y, z, dx, dy] of [[.25, .60, .09, .7, .7], [.262, .468, -.09, .95, .3]]) for (const s of [-1, 0, 1]) cap([x + dx * .03, y + dy * .03, z + s * .02, .012], [x + dx * .058 + .006, y + dy * .058 - .006, z + s * .026, .005], .006, RED);
  for (const [x, z] of [[.075, .078], [-.045, -.078]]) for (const s of [-1, 0, 1]) cap([x + .018, .02, z + s * .016, .011], [x + .042, .011, z + s * .019, .005], .006, RED);
  dot(.075, .685, 0, .078, .03); cap([.10, .675, 0, .052], [.168, .662, 0, .036], .025); cap([.09, .635, 0, .03], [.148, .612, 0, .02], .015); dot(.198, .676, 0, .014, .006, DARK);
  chain([[.12, .636, 0, .013], [.18, .632, 0, .012], [.208, .618, 0, .010], [.222, .632, 0, .006]], .006, RED);
  for (const s of [-1, 1]) { dot(.045, .752, s * .052, .022, .012); dot(.138, .712, s * .044, .0125, .003, DARK); cap([.115, .735, s * .035, .012], [.155, .727, s * .04, .008], .01); }
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + ring * .35, R = [.078, .096, .10][ring], cx = [.035, .015, .012][ring], cy = [.70, .635, .565][ring], z = Math.sin(a) * R, x = cx - Math.cos(a) * R * .85; if (x > cx + .05 && ring < 2) continue; cap([x, cy, z, .036], [x - .024 - (x < cx ? .016 : 0), cy - .068, z * 1.2, .008], .009, PALE); }
  curve([[-.12, .25, 0, .026], [-.185, .255, .01, .022], [-.235, .33, .025, .019], [-.205, .43, .03, .018], [-.20, .54, .03, .018], [-.265, .625, .03, .016]], .012);
  curve([[-.17, .25, 0, .022], [-.26, .225, -.015, .02], [-.335, .285, -.03, .018], [-.325, .385, -.03, .017], [-.365, .47, -.03, .015]], .012);
  for (const [x, y, z, a] of [[-.265, .62, .03, 2.1], [-.365, .465, -.03, 1.9]]) for (const s of [-.6, 0, .6]) cap([x, y, z, .031], [x + Math.cos(a + s) * .085, y + Math.sin(a + s) * .085, z, .006], .014, PALE);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2, q = r => [.062 + Math.cos(r) * .05, .765, Math.sin(r) * .05, .013]; cap(q(a), q(b), .004, GOLD); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); cap([.062 + x * .05, .77, z * .05, .013], [.062 + x * .062, .815, z * .062, .006], .006, GOLD); dot(.062 + x * .064, .823, z * .064, .0125, .003, i % 2 ? RED : GOLD); }
  return P;
}
export function lionGeometry(h = .0135) {
  const P = prims().map(p => { const [ax, ay, az, ra, bx, by, bz, rb, k, c] = p, dx = bx - ax, dy = by - ay, dz = bz - az; return { ax, ay, az, ra, dx, dy, dz, dr: rb - ra, L: dx * dx + dy * dy + dz * dz, k, c, m: Math.max(ra, rb) + .05, cx: (ax + bx) / 2, cy: (ay + by) / 2, cz: (az + bz) / 2, h: Math.hypot(dx, dy, dz) / 2 }; });
  const x0 = -.43, y0 = -.03, z0 = -.15, X = Math.ceil(.76 / h), Y = Math.ceil(.89 / h), Z = Math.ceil(.30 / h), F = new Float32Array(X * Y * Z).fill(.05), W = new Uint8Array(X * Y * Z), id = (i, j, k) => (k * Y + j) * X + i;
  // Rasterise each prim only near itself, blending with a polynomial smooth minimum.
  P.forEach((p, n) => { const lo = (a, b, o) => Math.max(0, Math.floor((Math.min(a, b) - p.m - o) / h)), hi = (a, b, o, N) => Math.min(N - 1, Math.ceil((Math.max(a, b) + p.m - o) / h)); const ex = p.ax + p.dx, ey = p.ay + p.dy, ez = p.az + p.dz;
    for (let k = lo(p.az, ez, z0); k <= hi(p.az, ez, z0, Z); k++) for (let j = lo(p.ay, ey, y0); j <= hi(p.ay, ey, y0, Y); j++) for (let i = lo(p.ax, ex, x0); i <= hi(p.ax, ex, x0, X); i++) {
      const x = x0 + i * h - p.ax, y = y0 + j * h - p.ay, z = z0 + k * h - p.az; let t = (x * p.dx + y * p.dy + z * p.dz) / p.L; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - p.dx * t, y - p.dy * t, z - p.dz * t) - p.ra - p.dr * t, q = id(i, j, k), o = F[q], e = Math.max(0, p.k - Math.abs(o - d)); if (d < o) W[q] = n; F[q] = Math.min(o, d) - e * e / (4 * p.k); } });
  const V = [], N = [], C = [], I = [], map = new Int32Array(X * Y * Z).fill(-1), e = [0, 0, 0];
  for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) { // naive surface nets
    let inside = 0; const c = []; for (let q = 0; q < 8; q++) { const v = F[id(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; c.push(v); if (v < 0) inside++; } if (!inside || inside === 8) continue;
    e[0] = e[1] = e[2] = 0; let n = 0; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const u = c[a], v = c[a | b]; if (u < 0 === v < 0) continue; const t = u / (u - v); e[0] += (a & 1) + (b === 1 ? t : 0); e[1] += (a >> 1 & 1) + (b === 2 ? t : 0); e[2] += (a >> 2) + (b === 4 ? t : 0); n++; }
    map[id(i, j, k)] = V.length / 3; V.push(x0 + (i + e[0] / n) * h, y0 + (j + e[1] / n) * h, z0 + (k + e[2] / n) * h);
    const gx = c[1] + c[3] + c[5] + c[7] - c[0] - c[2] - c[4] - c[6], gy = c[2] + c[3] + c[6] + c[7] - c[0] - c[1] - c[4] - c[5], gz = c[4] + c[5] + c[6] + c[7] - c[0] - c[1] - c[2] - c[3], l = Math.hypot(gx, gy, gz) || 1; N.push(gx / l, gy / l, gz / l);
    let m = 0; for (let q = 1; q < 8; q++) if (c[q] < c[m]) m = q; C.push(...P[W[id(i + (m & 1), j + (m >> 1 & 1), k + (m >> 2))]].c);
  }
  const quad = (a, b, c, d, f) => f ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c);
  for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) { const s = F[id(i, j, k)] < 0;
    if (s !== F[id(i + 1, j, k)] < 0) quad(map[id(i, j - 1, k - 1)], map[id(i, j, k - 1)], map[id(i, j, k)], map[id(i, j - 1, k)], s);
    if (s !== F[id(i, j + 1, k)] < 0) quad(map[id(i - 1, j, k - 1)], map[id(i - 1, j, k)], map[id(i, j, k)], map[id(i, j, k - 1)], s);
    if (s !== F[id(i, j, k + 1)] < 0) quad(map[id(i - 1, j - 1, k)], map[id(i, j - 1, k)], map[id(i, j, k)], map[id(i - 1, j, k)], s); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
/** Turned sandstone stand, .62 m tall. */
export function plinthGeometry() {
  const S = [.62, .47, .30], D = [.45, .33, .21], prof = [[0, -.4], [.30, -.4], [.30, .07], [.285, .09], [.235, .11], [.215, .15], [.195, .42], [.215, .46], [.255, .49], [.27, .52], [.27, .575], [.25, .6], [0, .6]].map(p => new THREE.Vector2(...p));
  const body = paint(new THREE.LatheGeometry(prof, 8, Math.PI / 8), S); body.computeVertexNormals(); const band = paint(new THREE.CylinderGeometry(.206, .213, .05, 8, 1, true).rotateY(Math.PI / 8).translate(0, .2, 0), D); return mergeGeometries([body, band]);
}
/** Race gate for a unit slot: aS shifts a vertex sideways by half the gate width. */
export function gateGeometry() {
  const R = [.78, .02, .05], W = [.92, .92, .9], B = [.02, .42, .72], parts = [], put = (g, c, s) => { const q = paint(g, c); if (!q.attributes.normal) q.computeVertexNormals(); const n = q.attributes.position.count, a = new Float32Array(n); if (typeof s === 'function') { const p = q.attributes.position; for (let i = 0; i < n; i++) { a[i] = s(p.getX(i)); p.setX(i, 0); } } else a.fill(s); q.setAttribute('aS', new THREE.BufferAttribute(a, 1)); parts.push(q); };
  for (const s of [-1, 1]) { put(new THREE.CylinderGeometry(.34, .40, .32, 16).translate(0, .06, 0), [.16, .17, .2], s); for (const [y, c] of [[.7, B], [1.65, W], [2.6, R]]) put(new THREE.CylinderGeometry(.19, .19, .95, 16).translate(0, y, 0), c, s); put(new THREE.SphereGeometry(.25, 16, 10).translate(0, 3.2, 0), [.95, .62, .12], s); }
  for (const [y, c] of [[3.38, R], [3.1, W], [2.82, B]]) put(new THREE.BoxGeometry(2, .28, .16, 8, 1, 1).translate(0, y, 0), c, x => x);
  for (let i = 0; i < 9; i++) { const u = (i - 4) / 4.6, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.09, 2.68, .01, .09, 2.68, .01, 0, 2.36, .01, .09, 2.68, -.01, -.09, 2.68, -.01, 0, 2.36, -.01], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3)); put(g, [R, W, B][i % 3], u); }
  return mergeGeometries(parts);
}
/** A cyclist made of light, facing +z, wheels on the ground. */
export function ghostGeometry() {
  const out = [], bar = (a, b, r, s = r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(s, r, d.length(), 8, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); g.translate(...A.add(B).multiplyScalar(.5).toArray()); out.push(g); }, ball = (x, y, z, r, sy = 1) => out.push(new THREE.SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y, z));
  for (const z of [-.5, .52]) { out.push(new THREE.TorusGeometry(.33, .022, 6, 28).rotateY(Math.PI / 2).translate(0, .35, z)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, y = Math.sin(a) * .32, x = Math.cos(a) * .32; bar([0, .35 - y, z - x], [0, .35 + y, z + x], .005); } }
  bar([0, .35, -.5], [0, .32, -.05], .016); bar([0, .32, -.05], [0, .82, -.2], .02); bar([0, .32, -.05], [0, .78, .36], .024); bar([0, .78, -.19], [0, .84, .34], .02); bar([0, .35, -.5], [0, .78, -.19], .014); bar([0, .35, .52], [0, .95, .33], .018); bar([-.22, .98, .38], [.22, .98, .38], .014);
  bar([0, .94, -.18], [0, 1.38, .06], .13, .17); ball(0, .94, -.18, .14); ball(0, 1.40, .07, .16, .8); ball(0, 1.64, .17, .115, 1.15); ball(0, 1.71, .15, .13, .75);
  for (const s of [-1, 1]) { bar([s * .17, 1.4, .08], [s * .21, 1.16, .24], .05, .04); bar([s * .21, 1.16, .24], [s * .2, .99, .38], .04, .032); const k = s > 0 ? [.60, .14, .22, -.08] : [.74, .16, .42, -.06]; bar([s * .08, .92, -.16], [s * .1, k[0], k[1]], .075, .055); bar([s * .1, k[0], k[1]], [s * .1, k[2], k[3]], .052, .036); bar([s * .1, k[2] - .02, k[3] - .04], [s * .1, k[2] - .04, k[3] + .14], .035, .03); }
  for (const g of out) g.deleteAttribute('uv'); return mergeGeometries(out);
}
