// A small mesh builder: everything opaque on the market is appended here, so a whole square is one draw call.
import * as THREE from 'three';
import { UV } from './atlas.js';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _e = new THREE.Euler();
export const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // linear
export class Geo {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.g = []; this.i = []; this.m = new THREE.Matrix4(); this.stack = []; this.col = [1, 1, 1]; this.glow = 0; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(_e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s))); return this; }
  pop() { this.m = this.stack.pop(); return this; }
  paint(c, glow = 0, keep = false) { this.col = typeof c === 'number' ? hex(c) : c; this.glow = keep ? -glow - .001 : glow; return this; } // keep: ignore the instance colour (stored as a negative glow)
  vert(x, y, z, nx, ny, nz, u = UV.white[0], v = UV.white[1], shade = 1) { _v.set(x, y, z).applyMatrix4(this.m); _n.set(nx, ny, nz).transformDirection(this.m); const k = this.p.length / 3; this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.uv.push(u, v); this.c.push(this.col[0] * shade, this.col[1] * shade, this.col[2] * shade); this.g.push(this.glow); return k; }
  /** Flat polygon with points in counter-clockwise order seen from the front. uv: optional [u,v] per point. */
  poly(pts, uv) { const a = pts[0], b = pts[1], c = pts[2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; const k = pts.map((p, i) => this.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, uv?.[i][0], uv?.[i][1])); for (let i = 2; i < k.length; i++) this.i.push(k[0], k[i - 1], k[i]); return this; }
  /** Box centred on (x, y, z). tex: atlas rect mapped in metres (planks, shingles) with an offset, or nothing for plain colour. */
  box(x, y, z, w, h, d, tex, seed = 0) {
    const a = w / 2, b = h / 2, c = d / 2, q = (p, tw, th) => { let uv; if (tex) { const r = UV[tex], ou = (seed * .37 % 1) * Math.max(0, r.mw - tw), ov = (seed * .61 % 1) * Math.max(0, r.mh - th), U = m => r.u0 + (r.u1 - r.u0) * Math.min(1, (ou + m) / r.mw), V = m => r.v0 + (r.v1 - r.v0) * Math.min(1, (ov + m) / r.mh); uv = [[U(0), V(0)], [U(tw), V(0)], [U(tw), V(th)], [U(0), V(th)]]; } this.poly(p.map(o => [x + o[0], y + o[1], z + o[2]]), uv); };
    q([[-a, -b, c], [a, -b, c], [a, b, c], [-a, b, c]], w, h); q([[a, -b, -c], [-a, -b, -c], [-a, b, -c], [a, b, -c]], w, h);
    q([[a, -b, c], [a, -b, -c], [a, b, -c], [a, b, c]], d, h); q([[-a, -b, -c], [-a, -b, c], [-a, b, c], [-a, b, -c]], d, h);
    q([[-a, b, c], [a, b, c], [a, b, -c], [-a, b, -c]], w, d); q([[-a, -b, -c], [a, -b, -c], [a, -b, c], [-a, -b, c]], w, d); return this;
  }
  /** Upright picture quad facing +z, showing an atlas rect. */
  pic(x, y, z, w, h, tex) { const r = UV[tex], a = w / 2, b = h / 2; return this.poly([[x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z]], [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]]); }
  /** Cylinder or cone standing on y. */
  cyl(x, y, z, r0, r1, h, s = 8, top = true) {
    const k0 = [], sl = (r0 - r1) / h; for (let i = 0; i <= s; i++) { const a = i / s * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), l = Math.hypot(1, sl); k0.push(this.vert(x + c * r0, y, z + d * r0, c / l, sl / l, d / l), this.vert(x + c * r1, y + h, z + d * r1, c / l, sl / l, d / l)); }
    for (let i = 0; i < s; i++) { const a = k0[2 * i], b = k0[2 * i + 1], c = k0[2 * i + 2], d = k0[2 * i + 3]; this.i.push(a, b, d, a, d, c); }
    if (top && r1 > .001) { const m = this.vert(x, y + h, z, 0, 1, 0), e = []; for (let i = 0; i <= s; i++) { const a = i / s * Math.PI * 2; e.push(this.vert(x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1, 0, 1, 0)); } for (let i = 0; i < s; i++) this.i.push(m, e[i + 1], e[i]); }
    return this;
  }
  ball(x, y, z, r, w = 8, h = 6, sy = 1, sz = 1) { const row = []; for (let j = 0; j <= h; j++) { const t = j / h * Math.PI, l = []; for (let i = 0; i <= w; i++) { const a = i / w * Math.PI * 2, nx = Math.sin(t) * Math.cos(a), ny = Math.cos(t), nz = Math.sin(t) * Math.sin(a); l.push(this.vert(x + nx * r, y + ny * r * sy, z + nz * r * sz, nx, ny / sy, nz / sz)); } row.push(l); } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = row[j][i], b = row[j + 1][i], c = row[j][i + 1], d = row[j + 1][i + 1]; if (j) this.i.push(a, c, b); if (j < h - 1) this.i.push(c, d, b); } return this; }
  /** Tube through points. jag > 0 roughens it into fir garland (random radius and shade). */
  tube(pts, r, s = 5, jag = 0, rnd = null) {
    let prev = null; const N = pts.length;
    for (let k = 0; k < N; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(N - 1, k + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const L = Math.hypot(tx, ty, tz) || 1; tx /= L; ty /= L; tz /= L;
      let ux = -tz, uy = 0, uz = tx; const l = Math.hypot(ux, uz); if (l < .05) { ux = 1; uz = 0; } else { ux /= l; uz /= l; } const vx = ty * uz - tz * uy, vy = tz * ux - tx * uz, vz = tx * uy - ty * ux, ring = [];
      for (let i = 0; i <= s; i++) { const an = i / s * Math.PI * 2, c = Math.cos(an), d = Math.sin(an), j = jag && i < s ? 1 + (rnd() - .5) * jag : 1, R = r * j, nx = ux * c + vx * d, ny = uy * c + vy * d, nz = uz * c + vz * d; ring.push(i === s && jag ? ring[0] : this.vert(pts[k][0] + nx * R, pts[k][1] + ny * R, pts[k][2] + nz * R, nx, ny, nz, undefined, undefined, jag ? .45 + (j - .5) * .9 : 1)); }
      if (prev) for (let i = 0; i < s; i++) this.i.push(prev[i], ring[i + 1], ring[i], prev[i], prev[i + 1], ring[i + 1]);
      prev = ring;
    }
    return this;
  }
  /** Solid star facing z with n points and a raised middle. */
  star(x, y, z, R, r, depth, n = 5, rot = 0) { const o = []; for (let i = 0; i < n * 2; i++) { const a = Math.PI / 2 + rot + i * Math.PI / n, q = i % 2 ? r : R; o.push([x + Math.cos(a) * q, y + Math.sin(a) * q, z]); } for (let i = 0; i < n * 2; i++) { const a = o[i], b = o[(i + 1) % (n * 2)]; this.poly([a, b, [x, y, z + depth]]); this.poly([b, a, [x, y, z - depth]]); } return this; }
  /** Many-pointed star lantern: pyramids on the faces of a cuboctahedron-like ball. */
  moravian(x, y, z, R, r) { const dirs = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const s = Math.abs(a) + Math.abs(b) + Math.abs(c); if (s === 1 || s === 2) dirs.push([a, b, c, s === 1 ? 1 : .8]); } for (const [a, b, c, k] of dirs) { const l = Math.hypot(a, b, c), d = [a / l, b / l, c / l], u = Math.abs(d[1]) > .9 ? [1, 0, 0] : [d[2] / Math.hypot(d[0], d[2]), 0, -d[0] / Math.hypot(d[0], d[2])], v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], q = [0, 1, 2, 3].map(i => { const an = i * Math.PI / 2 + .785, p = Math.cos(an) * r * .55, w = Math.sin(an) * r * .55; return [x + d[0] * r * .8 + u[0] * p + v[0] * w, y + d[1] * r * .8 + u[1] * p + v[1] * w, z + d[2] * r * .8 + u[2] * p + v[2] * w]; }), t = [x + d[0] * R * k, y + d[1] * R * k, z + d[2] * R * k]; for (let i = 0; i < 4; i++) this.poly([q[i], q[(i + 1) % 4], t]); } return this; }
  build() { const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aGlow', f(this.g, 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g; }
}

/** Light bulbs: one Points cloud. fx = [phase 0..1, mode (0 steady, 1 twinkle, 2 chase), sway metres]. */
export class Bulbs {
  constructor() { this.p = []; this.c = []; this.s = []; this.f = []; }
  add(x, y, z, col, size = .45, phase = 0, mode = 0, sway = 0) { this.p.push(x, y, z); this.c.push(col[0], col[1], col[2]); this.s.push(size); this.f.push(phase, mode, sway); }
  get count() { return this.s.length; }
  build() { const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.BufferAttribute(new Float32Array(a), s); g.setAttribute('position', f(this.p, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aSize', f(this.s, 1)); g.setAttribute('aFx', f(this.f, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 1; return g; }
}
export const WARM = hex(0xffb45a), GOLD = hex(0xffd27a), COLD = hex(0xcfe2ff), RED = hex(0xff3b2a), GREEN = hex(0x4dff7a), BLUE = hex(0x5a8cff);
/** Points on a hanging wire from a to b with `sag` metres of droop. */
export const swag = (a, b, sag, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });
