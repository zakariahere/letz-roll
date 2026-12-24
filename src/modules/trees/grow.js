// Pure tree geometry: grows a skeleton (trunk, limbs, branches) and hangs textured twig cards on it. No three.js.
// lod 0 = near model, lod 1 = same skeleton and random stream, far fewer triangles.
import { rng } from '../../core/util.js';

/** Atlas tiles, 4 x 4 grid: [column, row] with row 0 at the top. */
export const TILE = { barkRough: [0, 0], barkSmooth: [1, 0], barkBirch: [2, 0], barkPlane: [3, 0], twigBeech: [0, 1], twigLime: [1, 1], twigRusset: [2, 1], twigBirch: [3, 1], spruce: [0, 2], pine: [1, 2], yew: [2, 2], ivy: [3, 2], barkPine: [0, 3], bracken: [1, 3], grass: [2, 3], shrub: [3, 3] };
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const polar = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];

export class Mesh {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.misc = []; this.idx = []; this.n = 0; }
  /** misc = [flutter, ivy part 0/1, bark 0/1] */
  v(p, n, u, v, c, f, ivy, bark) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v); this.col.push(c[0], c[1], c[2]); this.misc.push(f, ivy, bark); return this.n++; }
  uvOf(tile, u, v) { const m = .012; return [(tile[0] + m + u * (1 - 2 * m)) / 4, 1 - (tile[1] + 1 - m - v * (1 - 2 * m)) / 4]; }
  tube(P0, R0, sides, tile, tint) {
    // The bark tile spans about 2 m: rings alternate between its two ends, so long pieces are split first.
    const pts = [P0[0]], rad = [R0[0]]; for (let i = 1; i < P0.length; i++) { const L = Math.hypot(...add(P0[i], P0[i - 1], -1)), n = sides > 5 ? Math.max(1, Math.round(L / 2.4)) : 1; for (let k = 1; k <= n; k++) { pts.push(mix(P0[i - 1], P0[i], k / n)); rad.push(R0[i - 1] + (R0[i] - R0[i - 1]) * k / n); } }
    let prev = null, side = Math.abs(pts[1][1] - pts[0][1]) > .8 * Math.hypot(pts[1][0] - pts[0][0], pts[1][2] - pts[0][2]) ? [1, 0, 0] : [0, 1, 0];
    for (let i = 0; i < pts.length; i++) {
      const d = norm(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1)), b = norm(cross(d, side)), a = cross(b, d);
      const pv = i % 2 ? Math.min(1, Math.hypot(...add(pts[i], pts[i - 1], -1)) * .5) : 0, row = this.n;
      for (let s = 0; s <= sides; s++) { const t = s / sides * Math.PI * 2, n = add([a[0] * Math.cos(t), a[1] * Math.cos(t), a[2] * Math.cos(t)], b, Math.sin(t)); this.v(add(pts[i], n, rad[i]), n, ...this.uvOf(tile, s / sides, pv), typeof tint === 'function' ? tint(pts[i], n) : tint, 0, 0, 1); }
      if (prev !== null) for (let s = 0; s < sides; s++) this.idx.push(prev + s, prev + s + 1, row + s, row + s, prev + s + 1, row + s + 1);
      prev = row;
    }
  }
  /** Textured card: base at p, growing along d, lying in the plane of side s. droop bends the tip down. */
  card(p, d, s, w, l, tile, nfn, cfn, o = {}) {
    const { flutter = .5, ivy = 0, droop = 0, u0 = 0, u1 = 1, fold = 0 } = o, base = this.n, up = cross(s, d), segs = droop ? 2 : 1, cols = fold ? [-.5, 0, .5] : [-.5, .5];
    for (let j = 0; j <= segs; j++) for (const c of cols) { const t = j / segs; let q = add(add(p, d, l * t), s, w * c); q[1] -= droop * t * t * l; if (fold) q = add(q, up, -Math.abs(c) * 2 * fold * w * (up[1] < 0 ? -1 : 1)); this.v(q, nfn(q), ...this.uvOf(tile, u0 + (u1 - u0) * (c + .5), t), cfn(q), flutter * (.35 + .65 * t), ivy, 0); }
    const k = cols.length; for (let j = 0; j < segs; j++) for (let c = 0; c < k - 1; c++) { const a = base + j * k + c; this.idx.push(a, a + 1, a + k, a + k, a + 1, a + k + 1); }
  }
  get tris() { return this.idx.length / 3; }
}

/* H nominal height, cb crown base, rT trunk radius, limbs run out to an egg-shaped crown of half width R whose widest point is at relative height wide, el limb elevation low→high */
export const SPECIES = [
  { name: 'beech', kind: 'bare', seed: 11, H: 24, cb: .22, rT: .36, R: 6.8, wide: .45, limbs: 17, el: [.35, 1.2], curl: .35, gnarl: .05, bark: 'barkSmooth', twig: 'twigBeech', leaf: .1, tint: [.98, .95, .9], twigs: 3.1, top: .97 },
  { name: 'oak', kind: 'bare', seed: 23, H: 20, cb: .22, rT: .44, R: 7.6, wide: .48, limbs: 12, el: [.12, .95], curl: .25, gnarl: .17, bark: 'barkRough', twig: 'twigBeech', leaf: .14, tint: [.9, .86, .78], twigs: 2.9, top: .8 },
  { name: 'ash', kind: 'bare', seed: 37, H: 25, cb: .36, rT: .31, R: 5.4, wide: .5, limbs: 13, el: [.6, 1.25], curl: .3, gnarl: .07, bark: 'barkRough', twig: 'twigLime', leaf: 0, tint: [1.02, 1, .92], twigs: 2.9, top: .92 },
  { name: 'hornbeam', kind: 'bare', seed: 41, H: 13, cb: .16, rT: .19, R: 4.3, wide: .42, limbs: 15, el: [.4, 1.2], curl: .3, gnarl: .09, bark: 'barkSmooth', twig: 'twigBeech', leaf: .36, tint: [.95, .9, .82], twigs: 2.1, top: .93 },
  { name: 'lime', kind: 'bare', seed: 53, H: 17, cb: .2, rT: .31, R: 4.7, wide: .36, limbs: 19, el: [.25, 1.25], curl: .45, gnarl: .06, bark: 'barkRough', twig: 'twigLime', leaf: 0, tint: [1, .9, .82], twigs: 2.4, top: .97 },
  { name: 'plane', kind: 'bare', seed: 67, H: 18, cb: .24, rT: .45, R: 7, wide: .5, limbs: 12, el: [.4, 1.1], curl: .2, gnarl: .13, bark: 'barkPlane', twig: 'twigLime', leaf: .03, tint: [1.05, 1.02, .92], twigs: 2.7, top: .82, balls: 1 },
  { name: 'birch', kind: 'bare', seed: 71, H: 17, cb: .24, rT: .17, R: 3.4, wide: .38, limbs: 18, el: [.75, 1.25], curl: -.35, gnarl: .05, bark: 'barkBirch', twig: 'twigBirch', leaf: 0, tint: [1.05, 1, .98], twigs: 2.3, top: .98, weep: .5 },
  { name: 'hazel', kind: 'multi', seed: 83, H: 6, R: 2.6, stems: 8, rT: .06, bark: 'barkSmooth', twig: 'twigBeech', leaf: .1, tint: [.92, .84, .74], twigs: 1.6 },
  { name: 'spruce', kind: 'spruce', seed: 97, H: 25, R: 3.9, rT: .3, bark: 'barkRough', tint: [.85, .8, .76] },
  { name: 'pine', kind: 'pine', seed: 101, H: 21, R: 4, rT: .27, bark: 'barkPine', tint: [1, 1, 1] },
  { name: 'yew', kind: 'yew', seed: 113, H: 7, R: 2.9, rT: .2, bark: 'barkRough', tint: [1, .75, .65] },
  { name: 'fir', kind: 'spruce', seed: 131, H: 20, R: 3.1, rT: .24, bark: 'barkSmooth', tint: [.9, .85, .8], slim: 1 },
];
export const SP = Object.fromEntries(SPECIES.map((s, i) => [s.name, i]));

export function grow(S, lod = 0) {
  const r = rng(S.seed), m = new Mesh(), lo = lod > 0, j = a => (r() * 2 - 1) * a, H = S.H;
  let cards = 0; const keep = n => !lo || cards++ % n === 0;
  if (S.kind === 'bare' || S.kind === 'multi') {
    const cy = S.kind === 'multi' ? H * .5 : H * (S.cb + (1 - S.cb) * .42), hy = H - cy;
    const nfn = p => { const q = [p[0] / S.R, (p[1] - cy) / hy + .25, p[2] / S.R]; return norm(q); };
    const shade = k => p => { const e = Math.min(1, Math.hypot(p[0] / S.R, (p[1] - cy) / hy, p[2] / S.R)), a = (.62 + .42 * e) * k; return [a, a, a]; };
    const twig = (p, d, l, leafy) => {
      const roll = r() * Math.PI, a0 = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b0 = cross(a0, d), s = add([a0[0] * Math.cos(roll), a0[1] * Math.cos(roll), a0[2] * Math.cos(roll)], b0, Math.sin(roll)), s2 = cross(s, d);
      const tile = TILE[r() < leafy ? 'twigRusset' : S.twig], k = .85 + r() * .3;
      if (!keep(2)) return; const L = lo ? l * 1.5 : l, w = L * .92, o = { flutter: .6, droop: S.weep ? S.weep : 0 };
      m.card(p, d, s, w, L, tile, nfn, shade(k), o); if (!lo) m.card(p, d, s2, w, L, tile, nfn, shade(k), o);
    };
    const leafAt = p => S.leaf * (p[1] < cy ? 1.7 : .55);
    /** One limb with side branches and twigs. */
    const limb = (p0, az, el, len, r0, curl, sub) => {
      const pts = [p0], n = 5; let d = polar(az, el), q = p0;
      for (let i = 1; i <= n; i++) { d = norm([d[0] + j(S.gnarl ?? .1) * 2, d[1] + curl / n + j(S.gnarl ?? .1), d[2] + j(S.gnarl ?? .1) * 2]); q = add(q, d, len / n); pts.push(q); }
      const rad = pts.map((_, i) => Math.max(.012, r0 * (1 - i / n * .86)));
      if (lo) m.tube([pts[0], pts[2], pts[5]], [rad[0], rad[2], rad[5]], 3, TILE[S.bark], S.tint); else m.tube(pts, rad, r0 > .09 ? 6 : 4, TILE[S.bark], S.tint);
      const at = s => { const f = s * n, i = Math.min(n - 1, f | 0); return [mix(pts[i], pts[i + 1], f - i), norm(add(pts[i + 1], pts[i], -1))]; };
      for (let b = 0; b < sub; b++) {
        const s = .22 + .74 * (b + r() * .7) / sub, [bp, bd] = at(s), sg = b % 2 ? 1 : -1, sd = norm(cross(bd, [0, 1, 0])), bl = len * (.52 - .3 * s) * (.8 + r() * .4);
        const dir = norm(add(add(bd, sd, sg * (.75 + r() * .4)), [0, 1, 0], .15 + r() * .5 - (S.weep ?? 0) * .6)), mid = add(bp, dir, bl * .5), d2 = norm([dir[0] + j(.25), dir[1] + .2 - (S.weep ?? 0), dir[2] + j(.25)]), end = add(mid, d2, bl * .5), br = Math.max(.012, r0 * (1 - s * .8) * .42);
        if (!lo) m.tube([bp, mid, end], [br, br * .65, .01], 3, TILE[S.bark], S.tint);
        const nt = Math.max(2, Math.round(bl / 1.1)); for (let k = 0; k < nt; k++) { const f = (k + .5 + r() * .5) / nt, tp = f < .5 ? mix(bp, mid, f * 2) : mix(mid, end, f * 2 - 1), td = norm(add(add(d2, [j(1), j(.6) + .25 - (S.weep ?? 0), j(1)], .75), sd, sg * (k % 2 ? .5 : -.5))); twig(tp, td, S.twigs * (.65 + r() * .45), leafAt(tp)); }
        twig(end, d2, S.twigs * (.7 + r() * .3), leafAt(end));
      }
      twig(pts[n], d, S.twigs, leafAt(pts[n]));
      if (S.balls && !lo) for (let k = 0; k < 3; k++) { const [bp] = at(.4 + r() * .6), c = add(bp, [j(.5), -.5 - r() * .4, j(.5)]); for (const s of [[1, 0, 0], [0, 0, 1]]) m.card(c, [0, 1, 0], s, .09, .09, TILE.barkRough, nfn, () => [.6, .45, .3], { u0: .4, u1: .6, flutter: .8 }); }
    };
    if (S.kind === 'multi') { for (let i = 0; i < S.stems; i++) { const az = i * 2.4 + j(.4), el = 1.42 - .55 * r(); limb([Math.sin(az) * .15, -.2, Math.cos(az) * .15], az, el, H * (.78 + r() * .22), S.rT * (.7 + r() * .5), .1, 5); } return m; }
    const N = 9, tp = [], tr = []; let x = 0, z = 0;
    for (let i = 0; i <= N; i++) { const t = i / N; if (i > 1) { x += j(S.gnarl * 2.6); z += j(S.gnarl * 2.6); } tp.push([x, t * H * S.top - (i ? 0 : .6), z]); tr.push(S.rT * (i === 0 ? 1.45 : t < S.cb ? 1 - t * .5 : Math.max(.03, (1 - t) * 1.05))); }
    tp.splice(1, 0, [0, .55, 0]); tr.splice(1, 0, S.rT * 1.08);
    const tAt = y => { let i = 0; while (i < tp.length - 2 && tp[i + 1][1] < y) i++; const f = (y - tp[i][1]) / (tp[i + 1][1] - tp[i][1]); return [mix(tp[i], tp[i + 1], f), tr[i] + (tr[i + 1] - tr[i]) * f]; };
    const tt = p => { const a = .72 + .28 * Math.min(1, Math.max(0, p[1]) / 1.5); return S.tint.map(c => c * a); };
    if (lo) { const pick = [0, 1, 3, 5, 7, tp.length - 1]; m.tube(pick.map(i => tp[i]), pick.map(i => tr[i]), 5, TILE[S.bark], tt); } else m.tube(tp, tr, 10, TILE[S.bark], tt);
    // Distance from p along elevation e to the crown surface (less the length of the outer twigs).
    const y0 = H * (S.cb - .04), y1 = H, yw = y0 + (y1 - y0) * S.wide, inC = (h, y) => { const v = (y - yw) / (y > yw ? y1 - yw : yw - y0); return (h / S.R) ** 2 + v * v < 1; };
    const reach = (p, e) => { let l = .4; while (l < H && inC(l * Math.cos(e), p[1] + l * Math.sin(e))) l += .3; return Math.max(0, l - S.twigs * .55); };
    for (let i = 0; i < S.limbs; i++) {
      const t = Math.pow((i + r() * .6) / S.limbs, .92), y = H * (S.cb + (S.top - .06 - S.cb) * t), [p, pr] = tAt(y), el = S.el[0] + (S.el[1] - S.el[0]) * t + j(.12), len = Math.max(1.4, reach(p, el + S.curl * .35) * (.86 + r() * .2));
      limb(p, i * 2.39996 + j(.35), el, len, Math.min(pr * .72, .035 + len * .017), S.curl, Math.round(3 + len * .55));
    }
    twig(tp[tp.length - 1], [0, 1, 0], S.twigs * .8, 0);
    // Ivy sleeve climbing the trunk: hidden in the shader unless this tree has ivy.
    const IH = H * (S.cb + .16), rows = lo ? 5 : 12, per = lo ? 3 : 6;
    for (let a = 0; a < rows; a++) for (let b = 0; b < per; b++) { const y = IH * (a + r() * .7) / rows, [p, pr] = tAt(Math.max(.1, y)), az = b / per * Math.PI * 2 + a * .7 + j(.3), out = polar(az, 0), w = (lo ? 1.9 : 1.15) * (1 - .45 * a / rows), q = add(p, out, pr + .08 + r() * .1), g = .7 + r() * .5; q[1] -= w * .4; m.card(q, norm([out[0] * .18, 1, out[2] * .18]), norm(cross([0, 1, 0], out)), w, w * 1.1, TILE.ivy, () => norm([out[0], .35, out[2]]), () => [g, g, g], { flutter: .12, ivy: 1 }); }
    return m;
  }
  if (S.kind === 'spruce') {
    m.tube([[0, -.6, 0], [0, .6, 0], [0, H * .5, 0], [0, H * .98, 0]], [S.rT * 1.4, S.rT, S.rT * .55, .02], lo ? 4 : 8, TILE[S.bark], S.tint);
    const wh = lo ? 11 : 24;
    for (let i = 0; i < wh; i++) {
      const t = Math.pow(i / (wh - 1), .9), y = H * (.07 + .88 * t), L = S.R * Math.pow(1 - t, S.slim ? .85 : .75) * (.9 + r() * .2) + .35, n = lo ? 5 : 7;
      for (let k = 0; k < n; k++) {
        const az = k / n * Math.PI * 2 + i * 1.1 + j(.35), el = -.36 + .85 * t + j(.17), l = L * (.74 + r() * .32), yb = y + j(H * .018), d = polar(az, el), s = norm(cross(d, [0, 1, 0])), g = .8 + r() * .35;
        const nfn = p => norm([p[0] * .8, .6 * Math.hypot(p[0], p[2]) + .6, p[2] * .8]), cfn = p => { const e = Math.min(1, Math.hypot(p[0], p[2]) / L), a = (.34 + .74 * e) * g; return [a, a, a * (S.slim ? 1.12 : 1)]; };
        m.card([0, yb, 0], d, s, l * (lo ? 1.05 : .82), l, TILE.spruce, nfn, cfn, { flutter: .3, droop: .16, fold: .26 });
        if (!lo) m.card(add([0, yb - l * .1, 0], d, l * .1), d, norm([s[0] * .35, 1, s[2] * .35]), l * .62, l * .9, TILE.spruce, nfn, p => cfn(p).map(c => c * .8), { flutter: .3, droop: .2 });
      }
    }
    for (const s of [[1, 0, 0], [0, 0, 1]]) m.card([0, H * .86, 0], [0, 1, 0], s, 1.1, H * .14, TILE.spruce, p => norm([p[0], .8, p[2]]), () => [1, 1, 1], { flutter: .2 });
    return m;
  }
  const clump = (p, c, rad, size, tile, n, g) => { // rosette of cards facing outwards
    const out = norm(add(p, c, -1)), nfn = q => norm(add(norm([(q[0] - c[0]) / rad[0], (q[1] - c[1]) / rad[1], (q[2] - c[2]) / rad[0]]), [0, .85, 0])), cfn = q => { const e = Math.min(1.1, Math.hypot((q[0] - c[0]) / rad[0], (q[1] - c[1]) / rad[1], (q[2] - c[2]) / rad[0])), up = (q[1] - c[1]) / rad[1], a = (.55 + .42 * e + .16 * up) * g; return [a, a, a]; };
    for (let k = 0; k < n; k++) { const d = norm(add(out, [j(.8), j(.6) + .2, j(.8)])), s = norm(cross(d, [j(1), 1, j(1)])); m.card(add(p, d, -size * .45), d, s, size, size, tile, nfn, cfn, { flutter: .35 }); }
  };
  if (S.kind === 'pine') {
    const pts = [[0, -.6, 0], [0, .5, 0], [.15, H * .3, .1], [-.1, H * .6, .25], [.2, H * .82, 0], [.1, H * .95, .1]], rad = [1.4, 1, .85, .65, .4, .12].map(k => k * S.rT); m.tube(pts, rad, lo ? 5 : 9, TILE.barkPine, p => { const t = Math.min(1, Math.max(0, p[1] / H * 1.7 - .25)); return [.72 + .36 * t, .7 + .2 * t, .68 + .08 * t]; });
    const c = [0, H * .78, 0], R = [S.R, H * .24];
    for (let i = 0; i < 17; i++) { const t = i / 16, y = H * (.56 + .39 * t), az = i * 2.4 + j(.3), len = S.R * (.55 + .45 * Math.sin((t * .8 + .2) * Math.PI)), el = .1 + t * .8, p0 = [0, y, 0], e = add(p0, polar(az, el), len), mid = add(mix(p0, e, .5), [0, -.25, 0]);
      m.tube(lo ? [p0, e] : [p0, mid, e], lo ? [.07, .02] : [.08, .055, .02], 3, TILE.barkPine, [1, .85, .75]);
      for (let k = 0; k < 5; k++) { const f = .38 + k * .16, q = add(add(p0, polar(az, el), len * f), [j(1), j(.5) + .25, j(1)]); const g = .62 + r() * .5; if (!lo || keep(3)) clump(q, c, R, lo ? 2.4 : 1.8, TILE.pine, lo ? 4 : 5, g); } }
    clump([0, H * .95, 0], c, R, 2, TILE.pine, 4, 1); return m;
  }
  // yew / holly: dense evergreen dome down to the ground
  m.tube([[0, -.4, 0], [.05, H * .3, 0], [0, H * .7, 0]], [S.rT * 1.4, S.rT, .05], lo ? 4 : 7, TILE[S.bark], S.tint);
  const c = [0, H * .42, 0], R = [S.R, H * .56], N = lo ? 30 : 96;
  for (let i = 0; i < N; i++) { const y = 1 - 1.72 * (i + .5) / N, q = Math.sqrt(Math.max(0, 1 - y * y)), az = i * 2.39996, k = i % 4 ? .7 + r() * .22 : .35 + r() * .2, p = [Math.sin(az) * q * R[0] * k, c[1] + y * R[1] * k, Math.cos(az) * q * R[0] * k]; clump(p, c, R, lo ? 3 : 2, TILE.yew, lo ? 2 : 3, .85 + r() * .3); }
  return m;
}
/** Bounding sphere-ish frame for impostors: centre height and radius. */
export function frame(m) { let y0 = 1e9, y1 = -1e9; for (let i = 1; i < m.pos.length; i += 3) { y0 = Math.min(y0, m.pos[i]); y1 = Math.max(y1, m.pos[i]); } y0 = Math.max(y0, -.6); const cy = (y0 + y1) / 2; let R = 0; for (let i = 0; i < m.pos.length; i += 3) R = Math.max(R, Math.hypot(m.pos[i], m.pos[i + 1] - cy, m.pos[i + 2])); return { cy, R: R * 1.03, top: y1 }; }
