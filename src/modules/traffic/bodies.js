// Six vehicle bodies, all generic, built from cross-sections. Local axes: +z forward, +x left, y up, origin on the road under the middle.
// Every vertex carries a part code so that one shared material can tint, spin, steer and light it.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const PART = { fixed: 0, paint: 1, glass: 2, head: 3, tail: 4, left: 5, right: 6, wheel: 7, chrome: 8, cabin: 9, led: 10 };
const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const BLACK = hex(0x15171a), RUBBER = hex(0x1a1b1d), RIM = hex(0x9aa0a6), TRIM = hex(0x24272b), GLASS = hex(0x10161b), WHITE = [1, 1, 1], TINT = hex(0x22303a), LENS = hex(0xdfe6ea), RED = hex(0x8e0f12), AMBER = hex(0xd97a18), BLUE = hex(0x1f62b5), CREAM = hex(0xf2f3f1);
/** Texture atlas cells as u0,v0,u1,v1. `blank` is plain white. */
export const UV = { blank: [.985, .985, .99, .99], plate: [0, .75, .25, 1 - 1 / 64], gratis: [0, .5, .75, .74], dest: [.26, .76, .9, .98], side: [0, .26, .9, .49], tyre: [0, 0, .25, .25] };

class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.v = []; this.u = []; }
  tri(a, b, c, col, part, piv = [0, 0, 0], uv = null, nor = null) {
    let n = nor; if (!n) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l < 1e-9) return; n = [[x / l, y / l, z / l]]; n[1] = n[2] = n[0]; }
    const b0 = UV.blank; [a, b, c].forEach((q, i) => { this.p.push(...q); this.n.push(...n[i]); this.c.push(...col); this.t.push(part); this.v.push(...piv); this.u.push(...(uv ? uv[i] : [b0[0], b0[1]])); });
  }
  quad(a, b, c, d, col, part, piv, uv) { const U = uv && [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]; this.tri(a, b, c, col, part, piv, U && [U[0], U[1], U[2]]); this.tri(a, c, d, col, part, piv, U && [U[0], U[2], U[3]]); }
  box(cx, cy, cz, sx, sy, sz, col, part = 0, piv, rx = 0, ry = 0) {
    const co = Math.cos(rx), si = Math.sin(rx), cy2 = Math.cos(ry), sy2 = Math.sin(ry), P = (i, j, k) => { const x = i * sx / 2, y = j * sy / 2, z = k * sz / 2, z2 = y * si + z * co; return [cx + x * cy2 + z2 * sy2, cy + y * co - z * si, cz + z2 * cy2 - x * sy2]; };
    for (const [a, b, c, d] of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]) this.quad(P(...a), P(...b), P(...c), P(...d), col, part, piv);
  }
  /** Tube between two points, for bike frames and limbs. */
  tube(a, b, r, col, part = 0, seg = 5, r2 = r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), w = d.clone().cross(u), at = (o, i, R) => { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [[o[0] + (u.x * c + w.x * s) * R, o[1] + (u.y * c + w.y * s) * R, o[2] + (u.z * c + w.z * s) * R], [u.x * c + w.x * s, u.y * c + w.y * s, u.z * c + w.z * s]]; };
    for (let i = 0; i < seg; i++) { const [p, pn] = at(a, i, r), [q, qn] = at(a, i + 1, r), [s, sn] = at(b, i + 1, r2), [t, tn] = at(b, i, r2); this.tri(p, q, s, col, part, undefined, null, [pn, qn, sn]); this.tri(p, s, t, col, part, undefined, null, [pn, sn, tn]); }
  }
  ball(x, y, z, r, col, sy = 1, sz = 1) { const g = new THREE.SphereGeometry(r, 8, 6).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map(k => [x + p.getX(i + k), y + p.getY(i + k) * sy, z + p.getZ(i + k) * sz]), m = [0, 1, 2].map(k => [n.getX(i + k), n.getY(i + k), n.getZ(i + k)]); this.tri(...v, col, 0, undefined, null, m); } }
  /** A wheel: tyre, rim and spokes. `front` wheels steer (pivot x is non-zero marks the steering axis side). */
  wheel(x, r, z, w, front, seg = 14, spokes = 5) {
    const s = Math.sign(x) || 1, piv = [front ? x : x + 100, r, z], out = x + s * w / 2, inn = x - s * w / 2, R = i => { const a = i / seg * Math.PI * 2; return [Math.cos(a), Math.sin(a)]; }, P = (X, q, k) => [X, r + q[1] * k, z + q[0] * k];
    const f = (a, b, c, d, col) => s > 0 ? this.quad(a, d, c, b, col, PART.wheel, piv) : this.quad(a, b, c, d, col, PART.wheel, piv);
    for (let i = 0; i < seg; i++) { const a = R(i), b = R(i + 1); f(P(inn, a, r), P(inn, b, r), P(out - s * .02, b, r), P(out - s * .02, a, r), RUBBER); f(P(out - s * .02, a, r), P(out - s * .02, b, r), P(out, b, r * .9), P(out, a, r * .9), RUBBER); f(P(out, a, r * .9), P(out, b, r * .9), P(out - s * .008, b, r * .74), P(out - s * .008, a, r * .74), RUBBER); const rim = spokes && (i * spokes * 2 / seg | 0) % 2 ? TRIM : RIM; f(P(out - s * .008, a, r * .74), P(out - s * .008, b, r * .74), P(out - s * .02, b, r * .06), P(out - s * .02, a, r * .06), rim); }
  }
  /** Skin over cross-sections. rows: half-profile [x,y] from floor to roof centre, mirrored. style(i, j, side) -> [colour, part]. */
  loft(st, style, crease = .5) {
    const g = [], m = [], put = (a, b, c, k) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-6) return; g.push(...a, ...b, ...c); m.push(k); };
    const n = st[0].rows.length;
    for (let i = 0; i + 1 < st.length; i++) for (let j = 0; j + 1 < n; j++) { const A = st[i], B = st[i + 1], a = A.rows[j], b = A.rows[j + 1], c = B.rows[j + 1], d = B.rows[j];
      for (const s of [1, -1]) { const k = style(i, j, s), p = [[a[0] * s, a[1], A.z], [b[0] * s, b[1], A.z], [c[0] * s, c[1], B.z], [d[0] * s, d[1], B.z]]; if (s > 0) { put(p[0], p[3], p[2], k); put(p[0], p[2], p[1], k); } else { put(p[0], p[1], p[2], k); put(p[0], p[2], p[3], k); } } }
    for (const [S, s, i] of [[st[0], 1, -1], [st.at(-1), -1, -2]]) for (let j = 0; j + 1 < n; j++) { const a = S.rows[j], b = S.rows[j + 1], k = style(i, j, 1), q = [[a[0], a[1], S.z], [b[0], b[1], S.z], [-b[0], b[1], S.z], [-a[0], a[1], S.z]]; if (s > 0) { put(q[0], q[1], q[2], k); put(q[0], q[2], q[3], k); } else { put(q[0], q[2], q[1], k); put(q[0], q[3], q[2], k); } }
    let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); geo = toCreasedNormals(geo, crease); const p = geo.attributes.position, N = geo.attributes.normal;
    for (let i = 0; i < p.count; i += 3) { const v = [0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]), w = [0, 1, 2].map(k => [N.getX(i + k), N.getY(i + k), N.getZ(i + k)]); this.tri(...v, ...m[i / 3], undefined, null, w); }
  }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.t, 1)); g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.v, 3)); return g; }
}

/** Passenger cars and vans. s: [z, side width, floor, waist, belt, glass top, roof edge x, roof y] from nose to tail. */
function car(spec, lo) {
  const M = new Mesh(), W = spec.wid / 2, H = spec.len / 2, g = spec.glass, idx = lo ? spec.lo : spec.s.map((_, i) => i);
  const st = idx.map(i => { const [z, w, fl, waist, belt, gt, xr, yr] = spec.s[i], r = [[W * w * .93, fl], [W * w * .985, fl + .15], [W * w, waist], [W * w * .97, belt], [W * (xr + (w * .97 - xr) * .16), gt], [W * xr, yr], [W * xr * .55, yr + .035], [0, yr + .045]]; if (lo) { r.splice(6, 1); r.splice(1, 1); } return { z, rows: r }; });
  const G = lo ? 2 : 3, T = lo ? 4 : 5;
  M.loft(st, (i, j) => {
    if (j === 0) return [TRIM, 0]; const k = idx[i];
    if (i >= 0) { if (j === G && g.side.includes(k)) return [GLASS, PART.glass]; if (j === G && g.post?.includes(k)) return [BLACK, 0]; if (j >= T && (g.screen === k || g.rear === k)) return [GLASS, PART.glass]; }
    return [WHITE, PART.paint];
  }, spec.crease ?? .62);
  const f = spec.s[0][0], b = spec.s.at(-1)[0], N = spec.nose, R = spec.tail, r = spec.r, zf = H - spec.fo, zr = zf - spec.wb;
  if (lo) { // far away: lamps, wheels and plates as single faces
    for (const s of [1, -1]) {
      M.quad([s * N.lx - .17, N.ly - .06, f + .02], [s * N.lx + .17, N.ly - .06, f - .04], [s * N.lx + .17, N.ly + .06, f - .06], [s * N.lx - .17, N.ly + .06, f - .01], LENS, PART.head); M.quad([s * R.lx + .13, R.ly - .1, b - .02], [s * R.lx - .13, R.ly - .1, b - .02], [s * R.lx - .13, R.ly + .1, b - .02], [s * R.lx + .13, R.ly + .1, b - .02], RED, PART.tail);
      for (const z of [zf, zr]) for (const [q, c, X] of [[r + .05, BLACK, W + .006], [r * .68, RIM.map(v => v * .8), W + .014]]) { const K = q > r ? 7 : 5, P = i => { const a = i / K * 6.2832; return [s * X, r + Math.sin(a) * q, z + Math.cos(a) * q]; }; for (let i = 1; i < K - 1; i++) s > 0 ? M.tri(P(0), P(i + 1), P(i), c, 0) : M.tri(P(0), P(i), P(i + 1), c, 0); }
    }
    return M.build();
  }
  for (const s of [1, -1]) {
    // lamps wrap the corners: a slim lens across the nose and a shorter one down the flank
    M.box(s * N.lx, N.ly, N.lz, N.lw, N.lh, .1, LENS, PART.head, undefined, N.rake ?? 0, s * .3);
    M.box(s * R.lx, R.ly, R.lz, R.lw, R.lh, .08, RED, PART.tail, undefined, 0, -s * .12); M.box(s * W * .955, R.ly + .01, R.lz + .15, .035, R.lh * .9, .22, RED, PART.tail, undefined, 0, -s * .14);
    const ind = s > 0 ? PART.left : PART.right; M.box(s * (N.lx + N.lw * .1), N.ly - N.lh * .5 - .025, N.lz + .012, N.lw * .8, .022, .1, AMBER, ind, undefined, 0, s * .3); M.box(s * R.lx, R.ly - R.lh / 2 - .022, R.lz, R.lw, .04, .08, AMBER, ind, undefined, 0, -s * .12);
    M.box(s * (W + .07), spec.mirror[0], spec.mirror[1], .19, .13, .1, WHITE, PART.paint, undefined, 0, s * .2); M.box(s * (W + .07), spec.mirror[0], spec.mirror[1] - .055, .15, .1, .01, GLASS, PART.glass);
    for (const h of spec.handles) M.box(s * W * .99, spec.s[3][4] - .1, h, .03, .028, .17, TRIM);
    for (const z of spec.seams) M.box(s * W * .985, (spec.s[4][3] + spec.s[4][4]) / 2 - .09, z, .036, spec.s[4][4] - .5, .012, BLACK);
    if (spec.bars) M.box(s * W * .62, spec.s[5][7] + .055, spec.bars[0], .035, .04, spec.bars[1], TRIM);
    M.box(s * W * .62, .36, f - .035, .3, .11, .06, BLACK, 0, undefined, 0, s * .22);
  }
  M.box(0, N.gy, f - .008, W * .92, N.gh, .04, BLACK); M.box(0, N.gy, f + .012, W * .86, .016, .012, RIM); M.box(0, .3, b + .01, W * 1.45, .16, .06, TRIM);
  const w = .26, h = .057; M.quad([-w, N.py - h, f + .024], [w, N.py - h, f + .024], [w, N.py + h, f + .024], [-w, N.py + h, f + .024], WHITE, 0, undefined, UV.plate); M.quad([w, R.py - h, b - .014], [-w, R.py - h, b - .014], [-w, R.py + h, b - .014], [w, R.py + h, b - .014], WHITE, 0, undefined, UV.plate);
  // wheels sit in dark arches
  for (const [z, fr] of [[zf, true], [zr, false]]) for (const s of [1, -1]) {
    const Q = r + .05, X = s * (W + .005), K = 12, P = i => { const a = i / K * Math.PI * 1.12 - .19; return [X, r + Math.sin(a) * Q, z + Math.cos(a) * Q]; }, c = [X, r - .04, z];
    for (let i = 0; i < K; i++) s > 0 ? M.tri(c, P(i + 1), P(i), BLACK, 0) : M.tri(c, P(i), P(i + 1), BLACK, 0); M.wheel(s * (W - .068), r, z, .2, fr);
  }
  return M.build();
}

const SPECS = {
  hatch: { wid: 1.78, len: 4.05, wb: 2.56, fo: .8, r: .32, lo: [0, 2, 3, 4, 6, 8, 9, 10], s: [
    [2.0, .74, .24, .52, .7, .73, .66, .76], [1.9, .9, .19, .53, .77, .81, .74, .85], [1.62, 1, .18, .55, .86, .9, .78, .94], [1.08, 1, .18, .56, .95, .97, .78, 1.0], [.32, 1, .18, .56, .97, 1.35, .66, 1.43], [-.4, 1, .18, .56, .98, 1.4, .66, 1.475], [-.5, 1, .18, .56, .98, 1.4, .66, 1.475], [-1.3, 1, .18, .56, 1.01, 1.37, .64, 1.45], [-1.6, .99, .18, .56, 1.02, 1.32, .63, 1.41], [-1.9, .95, .2, .56, 1.0, 1.05, .72, 1.07], [-2.0, .86, .25, .54, .9, .93, .74, .95]],
    glass: { screen: 3, side: [3, 4, 6], post: [5], rear: 8 }, nose: { lx: .62, ly: .735, lz: 1.92, lw: .34, lh: .105, gy: .6, gh: .075, py: .45, rake: -.3 }, tail: { lx: .66, ly: .9, lz: -1.985, lw: .24, lh: .2, py: .7 }, mirror: [1.0, .8], handles: [-.22, -1.08], seams: [.82, -.45] },
  estate: { wid: 1.84, len: 4.75, wb: 2.84, fo: .92, r: .33, lo: [0, 2, 3, 4, 7, 8, 9, 10], s: [
    [2.35, .74, .23, .5, .68, .71, .66, .74], [2.24, .9, .18, .52, .75, .78, .74, .82], [1.9, 1, .17, .54, .83, .86, .78, .9], [1.16, 1, .17, .55, .92, .94, .78, .97], [.32, 1, .17, .55, .95, 1.32, .65, 1.4], [-.46, 1, .17, .55, .96, 1.37, .65, 1.45], [-.57, 1, .17, .55, .96, 1.37, .65, 1.45], [-1.5, 1, .17, .55, .98, 1.35, .64, 1.44], [-2.0, .99, .17, .55, .99, 1.31, .62, 1.4], [-2.27, .95, .19, .55, .98, 1.02, .72, 1.04], [-2.36, .87, .24, .53, .87, .9, .74, .92]],
    glass: { screen: 3, side: [3, 4, 6, 7], post: [5], rear: 8 }, nose: { lx: .64, ly: .71, lz: 2.27, lw: .36, lh: .09, gy: .585, gh: .1, py: .43, rake: -.3 }, tail: { lx: .67, ly: .885, lz: -2.345, lw: .3, lh: .13, py: .67 }, mirror: [.98, .84], handles: [-.28, -1.28], seams: [.86, -.52, -1.5], bars: [-.8, 2.1] },
  suv: { wid: 1.9, len: 4.6, wb: 2.72, fo: .92, r: .37, lo: [0, 2, 3, 4, 6, 8, 9, 10], s: [
    [2.27, .78, .32, .62, .88, .92, .7, .96], [2.17, .92, .27, .64, .95, .99, .76, 1.04], [1.85, 1, .26, .66, 1.03, 1.07, .8, 1.11], [1.16, 1, .26, .67, 1.09, 1.12, .8, 1.15], [.44, 1, .26, .67, 1.12, 1.52, .68, 1.61], [-.38, 1, .26, .67, 1.13, 1.58, .69, 1.67], [-.49, 1, .26, .67, 1.13, 1.58, .69, 1.67], [-1.4, 1, .26, .67, 1.16, 1.55, .68, 1.65], [-1.9, .99, .26, .67, 1.18, 1.5, .66, 1.6], [-2.18, .96, .28, .66, 1.16, 1.21, .74, 1.23], [-2.28, .89, .33, .64, 1.03, 1.06, .76, 1.08]],
    glass: { screen: 3, side: [3, 4, 6], post: [5, 7], rear: 8 }, nose: { lx: .66, ly: .92, lz: 2.19, lw: .36, lh: .085, gy: .74, gh: .19, py: .54, rake: -.25 }, tail: { lx: .7, ly: 1.03, lz: -2.265, lw: .28, lh: .15, py: .82 }, mirror: [1.2, .88], handles: [-.18, -1.15], seams: [.86, -.44, -1.38], bars: [-.6, 1.9] },
  van: { wid: 2.02, len: 5.6, wb: 3.35, fo: .98, r: .35, crease: .5, lo: [0, 2, 3, 4, 5, 8, 10], s: [
    [2.78, .8, .28, .58, .9, .95, .72, 1.0], [2.66, .94, .22, .6, 1.0, 1.05, .78, 1.11], [2.36, 1, .21, .62, 1.12, 1.16, .82, 1.21], [2.02, 1, .21, .62, 1.2, 1.25, .84, 1.33], [1.18, 1, .21, .62, 1.24, 1.86, .77, 2.17], [.42, 1, .21, .62, 1.24, 1.9, .8, 2.34], [.28, 1, .21, .62, 1.24, 1.9, .81, 2.37], [-1.2, 1, .21, .62, 1.24, 1.9, .82, 2.38], [-2.68, 1, .21, .62, 1.24, 1.9, .82, 2.36], [-2.76, .97, .23, .62, 1.22, 1.86, .8, 2.31], [-2.79, .95, .27, .62, 1.22, 1.84, .79, 2.27]],
    glass: { screen: 3, side: [3, 4], post: [], rear: -9 }, nose: { lx: .74, ly: .9, lz: 2.69, lw: .3, lh: .17, gy: .74, gh: .12, py: .5, rake: -.2 }, tail: { lx: .89, ly: 1.05, lz: -2.78, lw: .12, lh: .5, py: .66 }, mirror: [1.42, 1.7], handles: [.38], seams: [1.62, .3, -1.2] },
};

function vanExtras(g) { // rear doors: windows, seam and handle
  const M = new Mesh(); for (const s of [1, -1]) M.box(s * .4, 1.55, -2.795, .62, .5, .02, GLASS, PART.glass); M.box(0, 1.3, -2.8, .02, 1.8, .012, BLACK); for (const s of [1, -1]) { M.box(s * 1.013, 1.05, -1.1, .012, .02, 2.6, TRIM); M.box(s * 1.011, .5, -.2, .02, .1, 4.1, TRIM); } return join([g, M.build()]);
}
function join(list) { const g = new THREE.BufferGeometry(); for (const k of Object.keys(list[0].attributes)) { const size = list[0].attributes[k].itemSize, n = list.reduce((s, q) => s + q.attributes[k].array.length, 0), a = new Float32Array(n); let o = 0; for (const q of list) { a.set(q.attributes[k].array, o); o += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, size)); } return g; }

function bus() {
  const M = new Mesh(), W = 1.26, H = 6, row = (w, y0, r) => [[W * w * .97, y0], [W * w, y0 + .1], [W * w, 1.06], [W * w * .985, 2.42], [W * w * .97, 2.66], [W * w * .9 - r, 2.98], [0, 3.02]];
  const z = [5.98, 5.86, 5.3], posts = [5.3, 4.2, 4.12, 2.75, 2.67, 1.3, 1.22, -.15, -.23, -1.6, -1.68, -3.05, -3.13, -4.5, -4.58, -5.55], st = [{ z: 5.98, rows: row(.93, .36, .05) }, { z: 5.84, rows: row(.99, .3, .02) }, ...posts.map(q => ({ z: q, rows: row(1, .28, 0) })), { z: -5.9, rows: row(.99, .3, .02) }, { z: -5.98, rows: row(.95, .36, .05) }]; void z;
  M.loft(st, (i, j) => {
    if (j === 0) return [TRIM, 0];
    if (i === -1) return j <= 1 ? [CREAM, 0] : j < 4 ? [TINT, PART.cabin] : [CREAM, 0]; if (i === -2) return j <= 1 ? [BLUE, 0] : j === 2 ? [GLASS, PART.glass] : [BLUE, 0];
    if (j === 2 && i >= 1 && i < st.length - 3) return i >= 2 && i % 2 ? [BLACK, 0] : [TINT, PART.cabin]; if (j === 2 && i === 0) return [TINT, PART.cabin]; if (j === 3) return [i > 11 ? BLUE : BLACK, 0];
    if (j === 1) return [i > 10 ? BLUE : CREAM, 0]; return [i > 11 ? BLUE : CREAM, 0];
  }, .45);
  // blue sweep rising towards the tail, sign boards, doors on the kerb side
  for (const s of [1, -1]) {
    const X = s * (W + .004), q = (a, b, c, d, col, part, uv) => s > 0 ? M.quad([X, a[1], a[0]], [X, b[1], b[0]], [X, c[1], c[0]], [X, d[1], d[0]], col, part, undefined, uv) : M.quad([X, b[1], b[0]], [X, a[1], a[0]], [X, d[1], d[0]], [X, c[1], c[0]], col, part, undefined, uv);
    q([-1.9, .4], [-3.2, .4], [-3.2, 1.05], [-3.05, 1.05], BLUE, 0); q([-.2, 1.07], [-3.05, 1.07], [-3.05, .98], [-1.4, .98], BLUE, 0); // edge of the blue, sweeping up to the tail
    const X2 = X + s * .006, w = s > 0 ? 1.45 : .92, y0 = s > 0 ? .4 : .5, y1 = s > 0 ? .97 : .86, zc = s > 0 ? .75 : -1.08; s > 0 ? M.quad([X2, y0, zc + w], [X2, y0, zc - w], [X2, y1, zc - w], [X2, y1, zc + w], WHITE, 0, undefined, UV.gratis) : M.quad([X2, y0, zc - w], [X2, y0, zc + w], [X2, y1, zc + w], [X2, y1, zc - w], WHITE, 0, undefined, UV.gratis);
    const Y = s * (W * .978 + .014), a = 1.5, m = 1.9; s > 0 ? M.quad([Y + .01, 2.44, m + a], [Y + .01, 2.44, m - a], [Y - .009, 2.65, m - a], [Y - .009, 2.65, m + a], WHITE, PART.led, undefined, UV.dest) : M.quad([Y - .01, 2.44, m - a], [Y - .01, 2.44, m + a], [Y + .009, 2.65, m + a], [Y + .009, 2.65, m - a], WHITE, PART.led, undefined, UV.dest);
  }
  for (const zc of [4.75, .52, -3.8]) { M.box(-W - .004, 1.38, zc, .016, 2.05, 1.16, BLACK); for (const k of [-.28, .28]) M.box(-W - .012, 1.42, zc + k, .012, 1.86, .47, TINT, PART.cabin); }
  M.quad([-.95, 2.44, 5.992], [.95, 2.44, 5.992], [.95, 2.72, 5.985], [-.95, 2.72, 5.985], WHITE, PART.led, undefined, UV.dest); M.quad([.4, 2.46, -5.995], [-.4, 2.46, -5.995], [-.4, 2.68, -5.995], [.4, 2.68, -5.995], WHITE, PART.led, undefined, [.26, .76, .42, .98]);
  M.box(0, 3.1, -1.4, 1.7, .2, 2.6, CREAM.map(v => v * .86)); M.box(0, 3.09, 2.9, 1.5, .16, 1.5, CREAM.map(v => v * .86));
  for (const s of [1, -1]) { M.box(s * .92, .72, 5.93, .42, .16, .14, LENS, PART.head); M.box(s * 1.1, .6, 5.94, .12, .06, .12, AMBER, s > 0 ? PART.left : PART.right); M.box(s * 1.08, 1.2, -5.96, .13, .42, .07, RED, PART.tail); M.box(s * 1.08, 1.5, -5.96, .13, .13, .07, AMBER, s > 0 ? PART.left : PART.right); M.box(s * 1.38, 2.25, 6.02, .1, .42, .16, BLACK); }
  const w = .28, h = .062; M.quad([-w, .45 - h, 6.0], [w, .45 - h, 6.0], [w, .45 + h, 6.0], [-w, .45 + h, 6.0], WHITE, 0, undefined, UV.plate); M.quad([w, .75 - h, -5.99], [-w, .75 - h, -5.99], [-w, .75 + h, -5.99], [w, .75 + h, -5.99], WHITE, 0, undefined, UV.plate);
  for (const [zz, f] of [[3.3, true], [-2.65, false]]) for (const s of [1, -1]) { const r = .48, R = r + .06, X = s * (W + .008); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 1.1 - .16, b = (i + 1) / 12 * Math.PI * 1.1 - .16, p = [X, r + Math.sin(a) * R, zz + Math.cos(a) * R], q = [X, r + Math.sin(b) * R, zz + Math.cos(b) * R], c = [X, r, zz]; s > 0 ? M.tri(c, q, p, BLACK, 0) : M.tri(c, p, q, BLACK, 0); } M.wheel(s * (W - .098), r, zz, .28, f, 16, 0); }
  return M.build();
}

function cargobike() {
  const M = new Mesh(), F = hex(0x26343f), SKIN = hex(0xc99476), JACKET = WHITE, r = .32, r2 = .25;
  const zr = -.9, zf = .9;
  M.wheel(0, r, zr, .055, false, 14, 7); M.wheel(0, r2, zf, .055, true, 12, 6);
  M.tube([0, r, zr], [0, .3, -.3], .022, F); M.tube([0, r, zr], [0, .72, -.62], .018, F); M.tube([0, .3, -.3], [0, .86, -.68], .024, F); M.tube([0, .3, -.3], [0, .78, .1], .028, F); M.tube([0, .7, -.6], [0, .78, .1], .024, F); M.tube([0, .26, -.25], [0, .24, .62], .03, F); M.tube([0, .24, .62], [0, r2, zf], .024, F); M.tube([0, .6, .06], [0, 1.06, .02], .022, F); M.tube([-.27, 1.08, -.04], [.27, 1.08, -.04], .016, TRIM); M.box(0, .89, -.7, .15, .06, .26, BLACK);
  M.box(0, .58, .42, .6, .5, .66, WHITE, PART.paint); M.box(0, .845, .42, .62, .03, .68, TRIM); M.box(0, .62, .754, .1, .07, .03, LENS, PART.head); M.box(0, .74, -.92, .08, .05, .03, RED, PART.tail); M.box(0, .45, -1.02, .1, .01, .4, TRIM);
  // rider
  M.tube([0, .93, -.66], [0, 1.42, -.42], .15, JACKET, PART.paint, 7, .17); M.ball(0, 1.47, -.4, .15, hex(0x2b3138), .7); M.ball(0, 1.68, -.34, .105, SKIN, 1.15); M.ball(0, 1.735, -.35, .125, hex(0xe8e9e6), .8, 1.15);
  for (const s of [1, -1]) { M.tube([s * .17, 1.4, -.4], [s * .24, 1.16, -.2], .05, JACKET, PART.paint, 5); M.tube([s * .24, 1.16, -.2], [s * .25, 1.1, -.03], .042, hex(0x2b3138), 0, 5); const k = s > 0 ? [.62, -.2, .22] : [.74, -.3, .42]; M.tube([s * .09, .92, -.62], [s * .11, k[0] + .1, k[1] + .02], .075, hex(0x232a35), 0, 5, .06); M.tube([s * .11, k[0] + .1, k[1] + .02], [s * .11, k[2] - .02, -.3 + (s > 0 ? .05 : -.05)], .055, hex(0x232a35), 0, 5, .045); M.box(s * .11, k[2] - .05, -.24 + (s > 0 ? .05 : -.05), .09, .07, .24, BLACK); }
  M.box(0, 1.2, -.68, .3, .4, .16, hex(0x2f6f4f), 0, undefined, .45);
  return M.build();
}

export function buildBodies() {
  const hi = [car(SPECS.hatch), car(SPECS.estate), car(SPECS.suv), vanExtras(car(SPECS.van)), bus(), cargobike()];
  const lo = [car(SPECS.hatch, true), car(SPECS.estate, true), car(SPECS.suv, true), car(SPECS.van, true)];
  return { hi, lo };
}
/** Lamp positions per type, for the glow sprites: [x, y, z front, y tail, z tail, x tail]. */
export const LAMPS = [[.62, .735, 1.99, .9, -2.05, .68], [.64, .71, 2.34, .885, -2.42, .7], [.66, .92, 2.26, 1.03, -2.34, .73], [.74, .9, 2.76, 1.05, -2.86, .9], [.92, .72, 6.05, 1.2, -6.05, 1.08], [0, .62, .8, .74, -.96, 0]];

export function buildAtlas() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'), R = ([u0, v0, u1, v1], f) => { g.save(); g.translate(u0 * 1024, (1 - v1) * 512); f((u1 - u0) * 1024, (v1 - v0) * 512); g.restore(); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512); g.textAlign = 'center'; g.textBaseline = 'middle';
  R(UV.plate, (w, h) => { g.fillStyle = '#f4c20d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2b2300'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#123a9c'; g.fillRect(5, 5, w * .11, h - 10); g.fillStyle = '#fff'; g.save(); g.translate(w * .06, h * .68); g.scale(.5, 1); g.font = `bold ${h * .36}px Arial`; g.fillText('L', 0, 0); g.restore(); g.fillStyle = '#141200'; g.save(); g.translate(w * .55, h * .54); g.scale(.47, 1); g.font = `bold ${h * .8}px Arial`; g.fillText('LR 3520', 0, 0); g.restore(); });
  R(UV.gratis, (w, h) => { g.fillStyle = '#f2f3f1'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f62b5'; g.font = `italic 900 ${h * .92}px Arial`; g.fillText('GRATIS', w * .5, h * .54); });
  R(UV.dest, (w, h) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb02e'; g.font = `bold ${h * .7}px Arial`; g.textAlign = 'left'; g.fillText('16', w * .04, h * .55); g.font = `bold ${h * .56}px Arial`; g.fillText('Gare Centrale', w * .25, h * .55); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; return t;
}
