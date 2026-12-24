// Emits geometry for planned runs. All positions are world metres; normals are flat, which suits cut stone.
import * as THREE from 'three';
import { rng, clamp, lerp } from '../../core/util.js';
import { LAYER, FENCE, TILE } from './textures.js';
import { blocksRoad, roadIn } from './plan.js';

/** Growable vertex store for one chunk. */
export class Mesh {
  constructor(info) { this.k = info; this.n = 0; this.t = 0; this.cap = 0; this.grow(4096); }
  grow(c) { const old = this.a; this.a = { p: new Float32Array(c * 3), n: new Int8Array(c * 4), u: new Float32Array(c * 2), c: new Uint8Array(c * 4), i: new Float32Array(c * this.k) }; if (old) for (const k in old) this.a[k].set(old[k]); this.cap = c; const ix = new Uint32Array(c * 1.6 | 0); if (this.ix) ix.set(this.ix); this.ix = ix; }
  v(p, nx, ny, nz, u, w, col, info) { const { a, n, k } = this; a.p[n * 3] = p[0]; a.p[n * 3 + 1] = p[1]; a.p[n * 3 + 2] = p[2]; a.n[n * 4] = nx * 127; a.n[n * 4 + 1] = ny * 127; a.n[n * 4 + 2] = nz * 127; a.u[n * 2] = u; a.u[n * 2 + 1] = w; a.c[n * 4] = col[0]; a.c[n * 4 + 1] = col[1]; a.c[n * 4 + 2] = col[2]; a.c[n * 4 + 3] = 255; for (let i = 0; i < k; i++) a.i[n * k + i] = info[i]; return this.n++; }
  /** Quad a b c d around its rim, facing the hint direction. col.lo: optional tint of the a-b edge; col.na, col.nb: optional smooth normals [x,z] of the a-d and b-c edges. uv: [u,v]×4, info: per-corner arrays or one shared. */
  quad(a, b, c, d, hx, hy, hz, uv, col, info, shared = true) {
    if (this.n + 4 > this.cap) this.grow(this.cap * 2);
    let e = c[0] - a[0], f = c[1] - a[1], g = c[2] - a[2], h = d[0] - b[0], i = d[1] - b[1], j = d[2] - b[2], x = f * j - g * i, y = g * h - e * j, z = e * i - f * h; const l = Math.hypot(x, y, z); if (l < 1e-4) return; x /= l; y /= l; z /= l;
    const flip = x * hx + y * hy + z * hz < 0; if (flip) { x = -x; y = -y; z = -z; } const I = k => shared ? info : info[k];
    const lo = col.lo ?? col, { na, nb } = col; let q;
    if (na) { q = this.v(a, na[0], y, na[1], uv[0], uv[1], lo, I(0)); this.v(b, nb[0], y, nb[1], uv[2], uv[3], lo, I(1)); this.v(c, nb[0], y, nb[1], uv[4], uv[5], col, I(2)); this.v(d, na[0], y, na[1], uv[6], uv[7], col, I(3)); }
    else { q = this.v(a, x, y, z, uv[0], uv[1], lo, I(0)); this.v(b, x, y, z, uv[2], uv[3], lo, I(1)); this.v(c, x, y, z, uv[4], uv[5], col, I(2)); this.v(d, x, y, z, uv[6], uv[7], col, I(3)); }
    const t = this.ix, m = this.t; if (flip) { t[m] = q; t[m + 1] = q + 2; t[m + 2] = q + 1; t[m + 3] = q; t[m + 4] = q + 3; t[m + 5] = q + 2; } else { t[m] = q; t[m + 1] = q + 1; t[m + 2] = q + 2; t[m + 3] = q; t[m + 4] = q + 2; t[m + 5] = q + 3; } this.t += 6;
  }
  geometry(name) { const g = new THREE.BufferGeometry(), { a, n } = this; g.setAttribute('position', new THREE.BufferAttribute(a.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(a.n.slice(0, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(a.u.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(a.c.slice(0, n * 4), 4, true)); g.setAttribute(name, new THREE.BufferAttribute(a.i.slice(0, n * this.k), this.k)); g.setIndex(new THREE.BufferAttribute(this.ix.slice(0, this.t), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const P = (s, o, y) => [s.x + s.nx * o, y, s.z + s.nz * o], T = 1 / TILE;
const hash = (a, b) => { let t = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 0x3c6ef372, 0x165667b1); t = Math.imul(t ^ t >>> 15, 0x2c1b3c6d); return ((t ^ t >>> 13) >>> 0) / 4294967296; };
const unit = s => { const l = Math.hypot(s.nx, s.nz) || 1; return [s.nx / l, s.nz / l]; };
const lean = (w, s, y) => s.F - (s.free ? 0 : w.batter * Math.max(0, y - s.foot));

export function look(w) { // which stone, and its tint
  const t = w.seed; if (w.k === 'city_wall') return [LAYER.ashlar, [250 - t * 22, 240 - t * 22, 226 - t * 26]];
  const c = 225 + (t * 7 % 1) * 30; if (w.old || t < .3) return [t > .55 ? LAYER.ashlar : LAYER.rubble, [c, c * .97, c * .93]];
  return t < .8 ? [LAYER.concrete, [c, c * .99, c * .96]] : [LAYER.rubble, [c, c, c]];
}
/** Masonry of every kind: face, coping, back, plus the strip of ground that joins the wall head to the slope behind. */
function thin(st, lite) { // straight pieces need few stations; long tiles still follow the ground behind
  const out = [st[0]], lin = (a, b, s, k, tol) => Math.abs(a[k] + (b[k] - a[k]) * (s.u - a.u) / (b.u - a.u) - s[k]) < tol; let i = 0;
  for (let j = 1; j < st.length; j++) { const a = st[i], b = st[j + 1]; let ok = !!b && b.u - a.u < (lite ? 24 : 12) && !!a.rail === !!st[j].rail && a.free === b.free; for (let k = i + 1; ok && k <= j; k++) { const s = st[k]; ok = Math.abs(s.turn) < .02 && s.free === a.free && !!s.rail === !!b.rail && lin(a, b, s, 'F', lite ? .25 : .06) && lin(a, b, s, 'top', lite ? .25 : .06) && lin(a, b, s, 'rise', lite ? .3 : .06) && lin(a, b, s, 'foot', lite ? 2 : .8) && lin(a, b, s, 'back', lite ? 1.5 : .8) && lin(a, b, s, 'rk', .08); } if (!ok) { out.push(st[j]); i = j; } }
  return out;
}
export function wall(w, at, X) {
  for (const s of w.st) s.rk ??= 0;
  const [layer, col] = look(w), st = thin(w.st, X.lite), L = X.lite, light = col.map(c => Math.min(255, c * 1.06)), paved = s => /urban|asphalt|pavement|cobble|building/.test(X.ground.coverName(s.x + s.nx * (s.back - 1.2), s.z + s.nz * (s.back - 1.2)) ?? ''), city = w.k === 'city_wall', flood = city ? -1 : w.old && w.k === 'retaining_wall' ? -.45 : 0, cope = city ? .22 : w.k === 'wall' ? .1 : .16, over = city ? .1 : .06;
  // how far back the ground behind the wall is made up: to the natural slope, or to the edge of a road
  const reach = (s, o) => { const e = Math.min(s.back, o) - 2; for (let g = o; ; g -= .4) { if (g <= e) return [e, X.ground.terrain(s.x + s.nx * e, s.z + s.nz * e) - .06]; const y = roadIn(X.ground, s.x + s.nx * (g - .4), s.z + s.nz * (g - .4), s.top - 2.2, s.top + 1.5, .1); if (y === null) continue; let q = g; while (q > g - .35 && roadIn(X.ground, s.x + s.nx * (q - .1), s.z + s.nz * (q - .1), s.top - 2.2, s.top + 1.5, .1) === null) q -= .1; return [q, y - .05, true]; } }; // stops at the kerb: roads write no depth, so anything solid on them would show
  const sec = s => { const base = s.foot - .9 + (s.h * .42 + .9) * (s.rk || 0), hd = s.top + s.rise, o1 = lean(w, s, hd), o2 = o1 - w.thick, bk = s.free ? s.foot - .5 : Math.min(s.top, X.ground.terrain(s.x + s.nx * o2, s.z + s.nz * o2)) - .4; return { base, hd, o1, o2, bk, o0: lean(w, s, base) }; };
  let A = sec(st[0]);
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1], B = sec(b), M = at(a, b), [nx, nz] = unit(a), u0 = a.u * T, u1 = b.u * T, inf = (s, y) => [layer, Math.max(0, y - s.foot), Math.max(0, s.top + s.rise - y), s.h > 3 ? flood : 0];
    M.quad(P(a, A.o0, A.base), P(b, B.o0, B.base), P(b, B.o1, B.hd), P(a, A.o1, A.hd), nx, .1, nz, [u0, A.base * T, u1, B.base * T, u1, B.hd * T, u0, A.hd * T], col, [inf(a, A.base), inf(b, B.base), inf(b, B.hd), inf(a, A.hd)], false);
    if (a.free || (!L && Math.max(A.hd - A.bk, B.hd - B.bk) > .72)) M.quad(P(a, A.o2, A.bk), P(b, B.o2, B.bk), P(b, B.o2, B.hd), P(a, A.o2, A.hd), -nx, .1, -nz, [u0, A.bk * T, u1, B.bk * T, u1, B.hd * T, u0, A.hd * T], col, [layer, 1.2, .6, 0]);
    const ci = [layer === LAYER.rubble ? LAYER.ashlar : layer, 3, .2, 0], f = o => [u0, o * T, u1, o * T, u1, (o + .3) * T, u0, (o + .3) * T];
    if (!L) M.quad(P(a, A.o1 - .01, A.hd - .03), P(b, B.o1 - .01, B.hd - .03), P(b, B.o1 + over, B.hd + cope), P(a, A.o1 + over, A.hd + cope), nx, 0, nz, f(.1), light, ci);
    M.quad(P(a, A.o1 + over, A.hd + cope), P(b, B.o1 + over, B.hd + cope), P(b, B.o2 - over, B.hd + cope), P(a, A.o2 - over, A.hd + cope), 0, 1, 0, [u0, .02, u1, .02, u1, .02 + (w.thick + .2) * T, u0, .02 + (w.thick + .2) * T], light, ci);
    if (!L) M.quad(P(a, A.o2 + .01, A.hd - .03), P(b, B.o2 + .01, B.hd - .03), P(b, B.o2 - over, B.hd + cope), P(a, A.o2 - over, A.hd + cope), -nx, 0, -nz, f(.1), light, ci);
    if (!L && a.h > 4.5 && b.h > 4.5 && city && !a.free && !b.free) { // cordon: the half-round moulding under the parapet
      const R = .2, oa = lean(w, a, a.top) - .02, ob = lean(w, b, b.top) - .02, ring = [[0, -.24], [R * .8, -.14], [R, .02], [R * .7, .15], [0, .22]];
      for (let k = 0; k < 4; k++) M.quad(P(a, oa + ring[k][0], a.top + ring[k][1]), P(b, ob + ring[k][0], b.top + ring[k][1]), P(b, ob + ring[k + 1][0], b.top + ring[k + 1][1]), P(a, oa + ring[k + 1][0], a.top + ring[k + 1][1]), nx, k - 1.5, nz, [u0, .3 + k * .02, u1, .3 + k * .02, u1, .32 + k * .02, u0, .32 + k * .02], light, [LAYER.ashlar, 4, 1, 0]);
    }
    if (!a.free && !b.free) { // head of the slope: covers the smeared step behind the wall
      const [ga, ya, ra] = reach(a, A.o2), [gb, yb, rb] = reach(b, B.o2), G = (s, o) => X.ground.terrain(s.x + s.nx * o, s.z + s.nz * o), sunk = (s, o, g) => { const e = G(s, g); for (const f of [0, .2, .4, .6, .8]) if (s.top + (e - s.top) * f - G(s, o + (g - o) * f) > .12) return true; return false; };
      const climb = (s, o, g, y) => y - s.top > (o - g) * .9 + .3; const steep = Math.max(Math.abs(a.top - b.top), Math.abs(ya - yb)) > (b.u - a.u) * .45 + .3; if (!steep && A.o2 - ga > .25 && B.o2 - gb > .25 && !climb(a, A.o2, ga, ya) && !climb(b, B.o2, gb, yb) && (sunk(a, A.o2, ga) || sunk(b, B.o2, gb))) { const hard = ra || rb || paved(a); M.quad(P(a, A.o2 + .05, a.top - .02), P(b, B.o2 + .05, b.top - .02), P(b, gb, yb), P(a, ga, ya), 0, 1, 0, [a.x * T, a.z * T, b.x * T, b.z * T, (b.x + b.nx * gb) * T, (b.z + b.nz * gb) * T, (a.x + a.nx * ga) * T, (a.z + a.nz * ga) * T], hard ? [226, 214, 196] : [255, 255, 255], [hard ? LAYER.concrete : LAYER.turf, 5, 5, 0]); }
    }
    if (L) { A = B; continue; }
    const n = Math.max(1, Math.round((b.u - a.u) / 1.1)), top = s => s.top + s.rise + cope - .15; for (let k = 0; k < n; k++) { const f = (k + .5) / n, o = lerp(A.o1, B.o1, f) - w.thick / 2, q = P(a, 0, 0), r = P(b, 0, 0); X.solid(lerp(a.x + a.nx * o, b.x + b.nx * o, f), lerp(a.z + a.nz * o, b.z + b.nz * o, f), Math.max(.2, w.thick / 2), Math.min(a.foot, b.foot) - .5, Math.min(top(a), top(b)) + (a.rail ? 1 : 0)); }
    if (!i) cap(M, a, A, w, col, layer, cope, over, -1); if (i === st.length - 2) cap(M, b, B, w, col, layer, cope, over, 1);
    A = B;
  }
}
function cap(M, s, S, w, col, layer, cope, over, dir) { const [nx, nz] = unit(s), tx = nz * dir, tz = -nx * dir, y0 = S.base, v = y => y * T; for (const sg of [1]) { M.quad(P(s, S.o0, y0), P(s, S.o2, y0), P(s, S.o2, S.hd), P(s, S.o1, S.hd), tx * sg, 0, tz * sg, [0, v(y0), w.thick * T, v(y0), w.thick * T, v(S.hd), 0, v(S.hd)], col, [layer, 2, 1, 0]); M.quad(P(s, S.o1 + over, S.hd), P(s, S.o2 - over, S.hd), P(s, S.o2 - over, S.hd + cope), P(s, S.o1 + over, S.hd + cope), tx * sg, 0, tz * sg, [0, .03, .2, .03, .2, .08, 0, .08], col, [layer, 3, .2, 0]); } }

/** A box leaning into the wall: c = station, half width hw, projection at the foot and at the head. */
export function buttress(M, w, s, hw, p0, p1, head, col, layer, flood = 0) {
  const [nx, nz] = unit(s), tx = nz, tz = -nx, y0 = s.foot - .9, y1 = s.foot + (s.top - s.foot) * head, o = lean(w, s, y0), q = lean(w, s, y1);
  const V = (side, off, y) => [s.x + nx * off + tx * side * hw, y, s.z + nz * off + tz * side * hw], i = y => [layer, Math.max(0, y - s.foot), 2, flood], W = hw * 2 * T, u = s.u * T;
  M.quad(V(-1, o + p0, y0), V(1, o + p0, y0), V(1, q + p1, y1), V(-1, q + p1, y1), nx, .1, nz, [u, y0 * T, u + W, y0 * T, u + W, y1 * T, u, y1 * T], col, [i(y0), i(y0), i(y1), i(y1)], false);
  for (const d of [-1, 1]) M.quad(V(d, o - .4, y0), V(d, o + p0, y0), V(d, q + p1, y1), V(d, q - .4, y1), tx * d, 0, tz * d, [0, y0 * T, (p0 + .4) * T, y0 * T, (p1 + .4) * T, y1 * T, 0, y1 * T], col, [i(y0), i(y0), i(y1), i(y1)], false);
  const c = col.map(v => Math.min(255, v * 1.06)), y2 = y1 + p1 * 1.5 + .25; for (const d of [-1, 1]) M.quad(V(d, q - .4, y1), V(d, q + p1, y1), V(d, q - .05, y2), V(d, q - .4, y2), tx * d, 0, tz * d, [0, 0, .2, 0, .1, .2, 0, .2], c, [LAYER.ashlar, 4, 1, 0]);
  M.quad(V(-1, q + p1 + .06, y1), V(1, q + p1 + .06, y1), V(1, q - .05, y2), V(-1, q - .05, y2), nx, 1, nz, [0, 0, W, 0, W, .2, 0, .2], c, [LAYER.ashlar, 4, .5, 0]);
}
/** Arched opening with a stone surround, standing on a face at offset o. */
export function opening(M, s, o, y, hw, h, col, glow, depth = .3) {
  const [nx, nz] = unit(s), tx = nz, tz = -nx, V = (a, b, off) => [s.x + nx * (o + off) + tx * a, y + b, s.z + nz * (o + off) + tz * a];
  const arch = (r, ext) => { const pts = [[-r, -ext]]; for (let k = 0; k <= 8; k++) { const a = Math.PI * (1 - k / 8); pts.push([Math.cos(a) * r, h - hw + Math.sin(a) * r]); } pts.push([r, -ext]); return pts; };
  const I = arch(hw, 0), O = arch(hw + .28, .22), stone = [LAYER.ashlar, 4, 1, 0], dark = [14, 13, 14];
  for (let k = 0; k < I.length - 1; k++) {
    const a = I[k], b = I[k + 1], c = O[k + 1], d = O[k], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - h * .4; const shade = k % 2 ? col : col.map(v => v * .9), uv = [k * .1, 0, k * .1 + .09, 0, k * .1 + .09, .07, k * .1, .07];
    M.quad(V(...a, depth), V(...b, depth), V(...c, depth), V(...d, depth), nx, 0, nz, uv, shade, stone);
    M.quad(V(...d, depth), V(...c, depth), V(...c, -.8), V(...d, -.8), tx * mx, my, tz * mx, uv, shade, stone);
    M.quad(V(...a, depth), V(...b, depth), V(...b, .04), V(...a, .04), -tx * mx, -my, -tz * mx, uv, shade.map(v => v * .5), stone);
  }
  for (let k = 0; k < 5; k++) { const a = I[k], b = I[k + 1], c = I[10 - k - 1], d = I[10 - k]; M.quad(V(...a, .05), V(...b, .05), V(...c, .05), V(...d, .05), nx, 0, nz, [0, 0, 1, 0, 1, 1, 0, 1], dark, [LAYER.concrete, 5, 5, glow]); }
  M.quad(V(-hw - .4, 0, depth + .1), V(hw + .4, 0, depth + .1), V(hw + .4, -.22, depth + .1), V(-hw - .4, -.22, depth + .1), nx, 0, nz, [0, 0, .5, 0, .5, .06, 0, .06], col, stone); M.quad(V(-hw - .4, 0, depth + .1), V(hw + .4, 0, depth + .1), V(hw + .4, 0, 0), V(-hw - .4, 0, 0), 0, 1, 0, [0, 0, .5, 0, .5, .06, 0, .06], col, stone);
}
/** Spanish turret: corbelled sentry box hanging on a rampart corner. */
export function turret(M, x, y, z, col, seed) {
  const S = 12, body = [[.12, -2.5], [.3, -2.3], [.34, -2.05], [.62, -1.7], [.66, -1.4], [.95, -1.0], [1, -.7], [1.16, -.55], [1.16, -.35], [1.02, -.25], [1.02, 1.95], [1.2, 2.05], [1.26, 2.25]], roof = [[1.3, 2.25], [1.12, 2.6], [.82, 3.05], [.42, 3.45], [.14, 3.62], [.12, 3.8], [.24, 3.95], [.2, 4.12], [0, 4.24]], slate = [92, 98, 112];
  const lathe = (p, c, layer) => { for (let k = 0; k < p.length - 1; k++) for (let i = 0; i < S; i++) { const a = i / S * 6.28318, b = (i + 1) / S * 6.28318, [r0, h0] = p[k], [r1, h1] = p[k + 1], m = (a + b) / 2, slope = r0 - r1; const v = (r, h, t) => [x + Math.cos(t) * r, y + h, z + Math.sin(t) * r]; M.quad(v(r0, h0, a), v(r0, h0, b), v(r1, h1, b), v(r1, h1, a), Math.cos(m) * (h1 - h0 + .01), slope, Math.sin(m) * (h1 - h0 + .01), [i / S * 1.5, h0 * T, (i + 1) / S * 1.5, h0 * T, (i + 1) / S * 1.5, h1 * T, i / S * 1.5, h1 * T], c, [layer, 5, 3 - h1 * .5, 0]); } };
  lathe(body, col, LAYER.ashlar); lathe(roof, seed > .5 ? slate : col, seed > .5 ? LAYER.concrete : LAYER.ashlar);
  for (let i = 0; i < 6; i++) { const a = (i * 2 + .5) / S * 6.28318, c = Math.cos(a), s = Math.sin(a), R = 1.02 * Math.cos(Math.PI / S) + .02, v = (t, h) => [x + c * R - s * t, y + h, z + s * R + c * t]; M.quad(v(-.09, .75), v(.09, .75), v(.09, 1.5), v(-.09, 1.5), c, 0, s, [0, 0, 1, 0, 1, 1, 0, 1], [12, 11, 12], [LAYER.concrete, 5, 5, .5]); }
}
/** Bedded sandstone: the smeared slope is cut back into upright strata with ledges, jutting blocks and joints. */
const bedY = k => k * 1.9 + hash(k, 7) * .8, cellOf = (s, k) => Math.floor((s.x * .8 + s.z * .6) / 2.9 + hash(k, 3) * 3) * 31 + Math.floor((s.z * .8 - s.x * .6) / 2.9), bedAt = (s, k) => bedY(k) + (hash(k * 7 + 3, cellOf(s, k)) - .5) * .9;
/** Rock behind a casemate opening is dressed flat: marks the stations around i and returns the offset of that face. */
export function dress(w, i, y) { const near = [w.st[i - 1], w.st[i], w.st[i + 1]]; let o = -99; for (const s of near) { const p = s.prof; for (let k = 0; k < p.length; k++) if (p[k] > y - 1 && p[k] < y + 3.4) o = Math.max(o, s.back + k * .5); } if (o < -90) return null; o += .35; for (const s of near) s.hole = { y, o }; return o; }
export function cliff(w, at, X) {
  const S = X.lite ? 2 : 1, st = S > 1 ? w.st.filter((s, i) => !(i % S) || i === w.st.length - 1) : w.st, n = st.length, end = st[n - 1].u, start = st[0].u;
  const off = (s, y) => { const p = s.prof, m = p.length - 1; if (y >= p[0]) return s.back; if (y <= p[m]) return s.front; for (let i = 0; i < m; i++) if (y <= p[i] && y >= p[i + 1]) return s.back + .5 * (i + (p[i] - y) / (p[i] - p[i + 1] || 1)); return s.front; };
  const face = (s, k) => { const y = Math.max(bedAt(s, k), s.foot - .5); if (s.hole && bedAt(s, k + 1) > s.hole.y - .5 && y < s.hole.y + 3) return s.hole.o; const cell = cellOf(s, k), h = hash(k * 131 + 5, cell), e = clamp(Math.min(s.u - start, end - s.u) / 4, 0, 1); let j = .12 + h * h * 1.15 + hash(k, 91) * .3; if (s.walled && y > s.foot + s.h * .36) j = -.7; else if (s.calm && y > s.foot + s.h * .22) j = -1; const o = off(s, y), q = o + lerp(-.7, j, e); return q > o - .3 && blocksRoad(X.ground, s.x + s.nx * q, s.z + s.nz * q, y, y + 1.6, .6) ? o - .8 : q; };
  const memo = st.map(() => new Map()), F = (i, k) => { let v = memo[i].get(k); if (v === undefined) memo[i].set(k, v = face(st[i], k)); return v; };
  // rock is rounded along each bed, but stays crisp between beds
  const round = (i, k) => { const p = st[Math.max(0, i - 1)], q = st[Math.min(n - 1, i + 1)], s = st[i], op = F(Math.max(0, i - 1), k), oq = F(Math.min(n - 1, i + 1), k), tx = q.x + q.nx * oq - p.x - p.nx * op, tz = q.z + q.nz * oq - p.z - p.nz * op, l = Math.hypot(tx, tz) || 1, g = tz * s.nx - tx * s.nz < 0 ? -1 : 1; return [tz / l * g, -tx / l * g]; };
  for (let i = 0; i < n - 1; i++) {
    const a = st[i], b = st[i + 1], M = at(a, b), [nx, nz] = unit(a), top = Math.max(a.top, b.top), foot = Math.min(a.foot, b.foot) - .5;
    let k = Math.floor(foot / 1.9) - 1; k--;
    const tone = v => { const t = hash(k, v); const c = [222 + t * 33, 214 + t * 32, 202 + t * 26]; c.lo = c.map(v => v * .6); return c; };
    for (; bedY(k) - .45 < top; k += S) {
      const lo = s => clamp(bedAt(s, k), s.foot - .5, s.top + .12), hi = s => clamp(bedAt(s, k + S), s.foot - .5, s.top + .12), ya = lo(a), yb = lo(b), Ya = hi(a), Yb = hi(b), oa = F(i, k), ob = F(i + 1, k), col = tone(1), last = bedY(k + S) - .45 >= top;
      const inf = (s, y) => [LAYER.rock, Math.max(0, y - s.foot), Math.max(0, s.top - y), w.old ? -.75 : 0], u0 = a.u * T + hash(k, 1), u1 = u0 + (b.u - a.u) * T;
      const na = last || Ya >= a.top ? a.back - 1 : F(i, k + S), nb = last || Yb >= b.top ? b.back - 1 : F(i + 1, k + S), ta = oa - .1 - clamp(oa - na, 0, 1.6) * .5, tb = ob - .1 - clamp(ob - nb, 0, 1.6) * .5;
      const skin = [...col]; skin.lo = col.lo; skin.na = round(i, k); skin.nb = round(i + 1, k);
      if (Ya - ya > .02 || Yb - yb > .02) M.quad(P(a, oa, ya), P(b, ob, yb), P(b, tb, Yb), P(a, ta, Ya), nx, .01, nz, [u0, ya * T, u1, yb * T, u1, Yb * T, u0, Ya * T], skin, [inf(a, ya), inf(b, yb), inf(b, Yb), inf(a, Ya)], false);
      const za = Ya >= a.top ? Ya - .5 : Ya, zb = Yb >= b.top ? Yb - .5 : Yb, sa = ta > na, sb = tb > nb;
      for (const up of sa === sb ? [sa ? 1 : -1] : [1, -1]) M.quad(P(a, ta, Ya), P(b, tb, Yb), P(b, nb, zb), P(a, na, za), .001, up, 0, [a.x * T, a.z * T, b.x * T, b.z * T, (b.x + b.nx) * T, (b.z + b.nz) * T, (a.x + a.nx) * T, (a.z + a.nz) * T], [col[0], col[1], col[2]], [LAYER.rock, 2, 1, 0]);
    }
  }
  return { off, face };
}
export function hedge(w, at, X) {
  const L = X.lite, st = L ? w.st.filter((s, i) => !(i % 4) || i === w.st.length - 1 || Math.abs(s.turn) > .3) : w.st, W = .38 + w.seed * .16, tint = [200 + w.seed * 50, 196 + w.seed * 20, 200 + (w.seed * 5 % 1) * 50], prof = X.lite ? [[-1, -.2], [-1, -.2], [-.9, 1], [.9, 1], [1, -.2], [1, -.2]] : [[-1, -.2], [-1.08, .7], [-.72, 1], [.72, 1], [1.08, .7], [1, -.2]];
  const ring = s => { const y = X.ground.terrain(s.x + s.nx * s.F, s.z + s.nz * s.F); return prof.map(([o, h], i) => { const j = hash(Math.round(s.u * 9) + i * 977, w.i); return P(s, s.F - w.thick / 2 + o * W + (j - .5) * .14, y + h * w.height + (h > .5 ? (j - .5) * .16 : 0)); }); };
  let A = ring(st[0]); const cu = [0, .8, 1.15, 1.9, 2.25, 3.1].map(v => v * .5);
  for (let i = 0; i < st.length - 1; i++) { const a = st[i], b = st[i + 1], B = ring(b), M = at(a, b), [nx, nz] = unit(a), ns = [[-1, .1], [-.8, 1], [0, 1], [.8, 1], [1, .1]]; for (let k = 0; k < 5; k++) if (!L || k % 4) M.quad(A[k], B[k], B[k + 1], A[k + 1], nx * ns[k][0], ns[k][1], nz * ns[k][0], [a.u * .5, cu[k], b.u * .5, cu[k], b.u * .5, cu[k + 1], a.u * .5, cu[k + 1]], tint, [LAYER.leaf, 1, 1, 0]);
    if (L) { A = B; continue; }
    for (const [e, R, s] of [[i === 0, A, a], [i === st.length - 2, B, b]]) if (e) { const d = s === a ? -1 : 1; M.quad(R[0], R[1], R[4], R[5], nz * d, 0, -nx * d, [0, 0, 0, .5, .4, .5, .4, 0], tint, [LAYER.leaf, 1, 1, 0]); M.quad(R[1], R[2], R[3], R[4], nz * d, 0, -nx * d, [0, .5, .1, .7, .3, .7, .4, .5], tint, [LAYER.leaf, 1, 1, 0]); }
    const o = (a.F + b.F) / 2 - w.thick / 2; X.solid((a.x + b.x) / 2 + (a.nx + b.nx) / 2 * o, (a.z + b.z) / 2 + (a.nz + b.nz) / 2 * o, .4, a.foot - .5, a.top + w.height - .2); A = B; }
}
/** Flat railing panels with posts. y(s) gives the foot. */
export function fence(st, layer, H, o, y, at, tint, posts, solid) {
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i], b = st[i + 1], M = at(a, b), oa = o(a), ob = o(b), ya = y(a), yb = y(b), [nx, nz] = unit(a), u0 = a.u / 2, u1 = b.u / 2; M.quad(P(a, oa, ya), P(b, ob, yb), P(b, ob, yb + H), P(a, oa, ya + H), nx, 0, nz, [u0, 0, u1, 0, u1, 1, u0, 1], tint, [layer]);
    if (posts) for (const s of i === st.length - 2 ? [a, b] : [a]) { const y0 = y(s) - .1, y1 = y0 + H + .17, c = P(s, o(s), 0), r = .04, q = [[-r, -r], [r, -r], [r, r], [-r, r]]; for (let k = 0; k < 4; k++) { const e = q[k], f = q[(k + 1) % 4]; M.quad([c[0] + e[0], y0, c[2] + e[1]], [c[0] + f[0], y0, c[2] + f[1]], [c[0] + f[0], y1, c[2] + f[1]], [c[0] + e[0], y1, c[2] + e[1]], e[0] + f[0], 0, e[1] + f[1], [0, 0, 0, 0, 0, 0, 0, 0], layer === FENCE.wood ? [255, 255, 255] : [255, 255, 255], [-1]); } }
    if (solid) { const n = Math.max(1, Math.round((b.u - a.u) / 1.1)); for (let k = 0; k < n; k++) { const f = (k + .5) / n; solid(lerp(a.x + a.nx * oa, b.x + b.nx * ob, f), lerp(a.z + a.nz * oa, b.z + b.nz * ob, f), .15, Math.min(ya, yb) - .5, Math.max(ya, yb) + H - .2); } }
  }
}
export { blocksRoad, rng, lean };
