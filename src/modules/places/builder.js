// Merged-geometry builder: everything the module draws is quads in one vertex format with one material.
import * as THREE from 'three';
export const K = { plain: 0, glass: 1, text: 2, stripe: 3, art: 4, pole: 5, bulb: 6, heat: 7 };
const hex = new Map(), rgb = h => { if (typeof h !== 'number') return h; let a = hex.get(h); if (!a) hex.set(h, a = [h >> 16 & 255, h >> 8 & 255, h & 255]); return a; };
const Z4 = [0, 0, 0, 0], UV0 = [0, 0, 0, 0, 0, 0, 0, 0];
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.d = []; this.m = []; this.r = []; this.u = []; this.i = []; }
  frame(x, y, z, yaw) { this.x = x; this.y = y; this.z = z; this.nx = Math.sin(yaw); this.nz = Math.cos(yaw); this.tx = this.nz; this.tz = -this.nx; return this; }
  /** Quad from 4 local [s,y,o] corners, counter-clockwise seen from the front. uv: 8 numbers. mat: [kind, glow 0-255, roughness 0-255, seed] */
  quad(a, b, c, e, col, mat, uv = UV0, col2 = col, room = Z4) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uo = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vo = e[2] - a[2];
    // local basis (T, up, N) is right-handed, so the cross product carries over directly
    let ns = uy * vo - uo * vy, ny = uo * vx - ux * vo, no = ux * vy - uy * vx; const l = Math.hypot(ns, ny, no) || 1; ns /= l; ny /= l; no /= l;
    const k = this.p.length / 3, wx = ns * this.tx + no * this.nx, wz = ns * this.tz + no * this.nz, C = rgb(col), D = rgb(col2);
    for (const q of [a, b, c, e]) { this.p.push(this.x + q[0] * this.tx + q[2] * this.nx, this.y + q[1], this.z + q[0] * this.tz + q[2] * this.nz); this.n.push(wx * 127, ny * 127, wz * 127, 0); this.c.push(C[0], C[1], C[2], 255); this.d.push(D[0], D[1], D[2], 255); this.m.push(mat[0], mat[1], mat[2], mat[3]); this.r.push(room[0], room[1], room[2], room[3]); }
    this.u.push(...uv); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Front-facing rectangle at offset o. */
  face(s0, s1, y0, y1, o, col, mat, uv, col2, room) { this.quad([s0, y0, o], [s1, y0, o], [s1, y1, o], [s0, y1, o], col, mat, uv, col2, room); }
  /** Box without its back; pass faces to limit: f front, l, r, t top, b bottom, k back. */
  box(s0, s1, y0, y1, o0, o1, col, mat = [0, 0, 200, 0], faces = 'flrtb') {
    if (faces.includes('f')) this.quad([s0, y0, o1], [s1, y0, o1], [s1, y1, o1], [s0, y1, o1], col, mat);
    if (faces.includes('k')) this.quad([s1, y0, o0], [s0, y0, o0], [s0, y1, o0], [s1, y1, o0], col, mat);
    if (faces.includes('l')) this.quad([s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0], col, mat);
    if (faces.includes('r')) this.quad([s1, y0, o1], [s1, y0, o0], [s1, y1, o0], [s1, y1, o1], col, mat);
    if (faces.includes('t')) this.quad([s0, y1, o1], [s1, y1, o1], [s1, y1, o0], [s0, y1, o0], col, mat);
    if (faces.includes('b')) this.quad([s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1], col, mat);
  }
  /** Upright n-gon frustum; caps as fans of quads. */
  tube(s, o, y0, y1, r0, r1, n, col, mat = [0, 0, 200, 0], cap = true, uvs = false, col2 = col) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28318, b = (i + 1) / n * 6.28318, P = (t, r, y) => [s + Math.sin(t) * r, y, o + Math.cos(t) * r];
      if (Math.abs(r1) < 1e-4) this.quad(P(a, r0, y0), P(b, r0, y0), [s, y1, o], [s, y1, o], col, mat, UV0, col2);
      else this.quad(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), col, mat, uvs ? [i / n, y0, (i + 1) / n, y0, (i + 1) / n, y1, i / n, y1] : UV0, col2);
      if (cap && r1 > .02 && i % 2 === 0) { const c = (i + 2) / n * 6.28318; this.quad([s, y1, o], P(a, r1, y1), P(b, r1, y1), P(c, r1, y1), col, mat, UV0, col2); }
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (n, a, T, s, norm) => g.setAttribute(n, new THREE.BufferAttribute(new T(a), s, norm));
    A('position', this.p, Float32Array, 3); A('normal', this.n, Int8Array, 4, true); A('uv', this.u, Float32Array, 2); A('aC1', this.c, Uint8Array, 4, true); A('aC2', this.d, Uint8Array, 4, true); A('aM', this.m, Uint8Array, 4); A('aR', this.r, Uint8Array, 4);
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); g.computeBoundingSphere(); return g;
  }
}
/** Additive night glow: soft pools on the pavement and halos that always face the camera. */
export class Glow {
  constructor() { this.p = []; this.k = []; this.u = []; this.c = []; this.i = []; }
  halo(x, y, z, r, c, day = 0) { const n = this.p.length / 3, C = rgb(c); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(x, y, z); this.k.push(a * r, b * r); this.u.push(a + 100, b); this.c.push(C[0], C[1], C[2], day); } this.i.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  /** Light spilling out of a front: 3 x 2 grid draped on the ground. h(x,z) gives the height. */
  pool(ox, oz, tx, tz, nx, nz, w, d, c, h, o0 = .15) {
    const n = this.p.length / 3, C = rgb(c), U = 4, V = 3;
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const s = (i / U - .5) * w, o = o0 + j / V * d, x = ox + tx * s + nx * o, z = oz + tz * s + nz * o; this.p.push(x, h(x, z) + .07, z); this.k.push(0, 0); this.u.push((i / U - .5) * 2, j / V); this.c.push(C[0], C[1], C[2], 0); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = n + j * (U + 1) + i; this.i.push(a, a + U + 2, a + 1, a, a + U + 1, a + U + 2); }
  }
  /** Round pool under a heater, draped on the ground but never climbing walls or steps. */
  disc(x, z, r, c, h) {
    const n = this.p.length / 3, C = rgb(c), N = 4, y0 = h(x, z);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = i / N * 2 - 1, b = j / N * 2 - 1, y = h(x + a * r, z + b * r); this.p.push(x + a * r, Math.max(y0 - .3, Math.min(y0 + .12, y)) + .08, z + b * r); this.k.push(0, 0); this.u.push(a, b + 10); this.c.push(C[0], C[1], C[2], 0); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = n + j * (N + 1) + i; this.i.push(a, a + N + 2, a + 1, a, a + N + 1, a + N + 2); }
  }
  build(cx, cz) { for (let i = 0; i < this.p.length; i += 3) { this.p[i] -= cx; this.p[i + 2] -= cz; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 2)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setIndex(this.i); g.computeBoundingSphere(); g.boundingSphere.radius += 3; return g; }
}
