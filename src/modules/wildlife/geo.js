// Animal shapes, no three.js. Every vertex holds two poses (standing/folded and flying/sitting) that the shader blends.
// Models face +z, y = 0 is the ground, or the waterline for ducks and swans.
export const KIND = { pigeon: 0, duck: 1, swan: 2, corvid: 3, kestrel: 4, cat: 5, squirrel: 6 };
export const PART = { body: 0, wing: 1, tail: 2, beak: 3, leg: 4, ear: 5 };
export const BONE = { body: 0, head: 1, legA: 2, legB: 3, legC: 4, legD: 5, wing: 6, tail: 7 };
const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class Shape {
  constructor(kind) { this.kind = kind; this.a = []; this.b = []; this.info = []; this.piv = []; this.ix = []; this.n = 0; }
  /** a, b: position in pose A and B. part, u, v feed the paint shader. pv: [yA, zA, yB, zB] joint. w: how much the bone moves it. */
  v(a, b, part, u, v, bone = 0, w = 0, pv = [0, 0, 0, 0]) { this.a.push(...a); this.b.push(...b); this.info.push(part + this.kind * 16, u, v, bone + Math.min(.99, w)); this.piv.push(...pv); return this.n++; }
  quad(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
  /** Tube through stations [y, z, rx, ry, x?], one list for each pose. bone(i) -> [bone, weight, pivot] */
  loft(A, B, seg, part, bone = () => [0, 0], u0 = 0) {
    const ring = (S, i) => { const p = S[Math.max(0, i - 1)], q = S[Math.min(S.length - 1, i + 1)]; let ty = q[0] - p[0], tz = q[1] - p[1]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; return k => { const c = Math.cos(k), s = Math.sin(k), [y, z, rx, ry, x = 0] = S[i]; return [x + rx * s, y + tz * ry * c, z - ty * ry * c]; }; };
    const base = this.n;
    for (let i = 0; i < A.length; i++) { const f = ring(A, i), g = ring(B, i), bn = bone(i); for (let j = 0; j < seg; j++) { const k = j / seg * Math.PI * 2; this.v(f(k), g(k), part, u0 + i, 1 - Math.abs(j / seg * 2 - 1), ...bn); } }
    for (let i = 0; i + 1 < A.length; i++) for (let j = 0; j < seg; j++) { const a = base + i * seg + j, b = base + i * seg + (j + 1) % seg; this.quad(a, a + seg, b + seg, b); }
    for (const [i, d] of [[0, 1], [A.length - 1, -1]]) { if (A[i][2] < .008 && A[i][3] < .008) continue; const e = d > 0 ? 1 : i - 1, out = S => [S[i][4] ?? 0, S[i][0] + (S[i][0] - S[e][0]) * .12, S[i][1] + (S[i][1] - S[e][1]) * .12], k = this.v(out(A), out(B), part, u0 + i, .5, ...bone(i)), a = base + i * seg; for (let j = 0; j < seg; j++) { const p = a + j, q = a + (j + 1) % seg; d > 0 ? this.ix.push(k, p, q) : this.ix.push(k, q, p); } }
  }
  done() {
    const nor = P => { const N = new Float32Array(P.length), I = this.ix; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], e = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], f = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], x = e[1] * f[2] - e[2] * f[1], y = e[2] * f[0] - e[0] * f[2], z = e[0] * f[1] - e[1] * f[0]; for (const o of [a, b, c]) { N[o] += x; N[o + 1] += y; N[o + 2] += z; } } for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]); if (l > 1e-12) { N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; } else N[i + 1] = 1; } return N; };
    return { position: new Float32Array(this.a), aOpen: new Float32Array(this.b), normal: nor(this.a), aOpenN: nor(this.b), aInfo: new Float32Array(this.info), aPiv: new Float32Array(this.piv), index: new Uint16Array(this.ix), tris: this.ix.length / 3, verts: this.n };
  }
}
/** Point on the skin of a lofted body at path position t and angle k from the top. */
function skin(S, t, k, pad) {
  const n = S.length - 1, c = Math.max(0, Math.min(n - .001, t)), i = c | 0, f = c - i, p = S[i], q = S[i + 1], P = [0, 1, 2, 3].map(j => lerp(p[j], q[j], f)); let ty = q[0] - p[0], tz = q[1] - p[1]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l;
  if (t < 0) { P[0] += ty * t * .05; P[1] += tz * t * .05; } const ry = (P[3] + pad) * Math.cos(k); return [(P[2] + pad) * Math.sin(k), P[0] + tz * ry, P[1] - ty * ry];
}
function bird(kind, o) {
  const s = new Shape(kind), { stand: A, fly: B = A, seg = 8, neck, beak, wing: W, tail: T, legs: L } = o, n = A.length - 1;
  const pv = [A[neck][0], A[neck][1], B[neck][0], B[neck][1]], head = i => [BONE.head, sm(neck - .5, neck + 1.6, i), pv];
  s.loft(A, B, seg, PART.body, head);
  { // beak
    const tip = (S, w, h, f) => { const p = S[n]; return [[p[0] + (beak.dy ?? 0) * f, p[1] - .004 + beak.len * f, w, h]]; }, st = S => [0, .6, 1].flatMap(f => tip(S, lerp(beak.w, beak.wt ?? .001, f), lerp(beak.h, beak.ht ?? .001, f), f)); s.loft(st(A), st(B), 6, PART.beak, () => [BONE.head, .99, pv]);
  }
  for (const side of [-1, 1]) { // wings: a grid that lies on the flank when folded and spreads out when open
    const nS = W.ns ?? 7, nC = 3, base = s.n, sy = lerp(B[W.at][0], B[W.at][0] + B[W.at][3], .55), sz = B[W.at][1], sx = B[W.at][2] * .7;
    for (let i = 0; i <= nS; i++) for (let j = 0; j <= nC; j++) {
      const q = i / nS, c = j / nC, ch = W.chord * W.shape(q), z = sz + W.chord * .35 + W.lead(q) * W.chord - c * ch, open = [side * (sx + q * W.span), sy + W.chord * .10 * Math.sin(Math.PI * Math.min(1, c + .15)) * (1 - q * .6), z];
      const t = lerp(W.at + .55, W.end, q), wid = Math.sin(Math.PI * Math.min(1, .28 + q * .72)) * .95 + .05, mid = lerp(1.22, W.tipK ?? .5, q), f = skin(A, t, mid + (c - .5) * -W.wide * wid * (1 - .35 * q), W.pad * (1 + .8 * Math.sin(Math.PI * q)));
      s.v([side * Math.abs(f[0]), f[1], f[2]], open, PART.wing, q, c, BONE.wing, q, [sy, sx, sy, sx]);
    }
    for (let i = 0; i < nS; i++) for (let j = 0; j < nC; j++) { const a = base + i * (nC + 1) + j, b = a + nC + 1; side > 0 ? s.quad(a, a + 1, b + 1, b) : s.quad(a, b, b + 1, a + 1); }
  }
  { // tail fan
    const base = s.n, nT = 6, tp = [A[1][0], A[1][1], B[1][0], B[1][1]], row = (S, f, spread, lift) => k => { const a = (k / nT - .5) * spread, q = S[1], e = S[0], dy = (e[0] - q[0]) / (Math.abs(e[1] - q[1]) || 1); const g = T.root ?? .55, y0 = lerp(e[0] + e[3], q[0] + q[3] * .6, g), z0 = lerp(e[1], q[1], g), L = T.len + Math.abs(z0 - e[1]); return [Math.sin(a) * L * f + (k / nT - .5) * T.w, y0 + (e[0] + dy * T.len * (T.slope ?? 1) - y0) * f + lift - Math.abs(k / nT - .5) * T.w * .3, z0 - Math.cos(a) * L * f]; };
    for (const f of [0, .55, 1]) { const a = row(A, f, T.shut ?? .12, 0), b = row(B, f, T.fan, 0); for (let k = 0; k <= nT; k++) { const r = f === 1 ? 1 - Math.pow(Math.abs(k / nT * 2 - 1), 2.4) * .12 : 1, x = a(k), y = b(k); y[2] += (1 - r) * T.len; x[2] += (1 - r) * T.len * .4; s.v(x, y, PART.tail, f, k / nT, BONE.tail, f, tp); } }
    for (let i = 0; i < 2; i++) for (let k = 0; k < nT; k++) { const a = base + i * (nT + 1) + k, b = a + nT + 1; s.quad(a, a + 1, b + 1, b); }
  }
  if (L) for (const side of [-1, 1]) {
    const hy = L.y, hz = L.z, x = side * L.x, p = [hy, hz, hy, hz], w = L.r, bone = side < 0 ? BONE.legA : BONE.legB, fl = [B[2][0] - B[2][3] * .8, B[2][1]];
    const a = [[hy, hz, w * 2.4, w * 2.6, x], [hy * .62, hz - hy * .05, w * 1.25, w * 1.4, x], [hy * .3, hz + hy * .06, w, w, x], [.006, hz + hy * .02, w, w, x]], b = a.map((r, i) => [fl[0] - .004 * i, fl[1] - i * hy * .27, r[2], r[3], x * .7]);
    s.loft(a, b, 4, PART.leg, i => [bone, i ? .99 : .3, p]);
    for (const [d, l] of [[-.5, 1], [0, 1.15], [.5, 1], [Math.PI, .6]]) { const c = Math.cos(d), e = Math.sin(d), f = L.foot * l, z = hz + hy * .02, F = (q, r) => [x + e * q + c * r, .004, z + c * q - e * r], G = [x * .7, fl[0] - .02, fl[1] - hy * .9], i = s.v(F(0, -w * 1.3), G, PART.leg, 4, .5, bone, .99, p); s.v(F(0, w * 1.3), G, PART.leg, 4, .5, bone, .99, p); s.v(F(f, 0), [G[0], G[1], G[2] - L.foot], PART.leg, 4, .5, bone, .99, p); s.ix.push(i, i + 2, i + 1); }
  }
  return s.done();
}
const round = q => (1 - .08 * q) * Math.sqrt(Math.max(.03, 1 - Math.pow(q, 5))), pointed = q => lerp(1, .16, Math.pow(q, 1.5));

export const MODELS = {
  pigeon: () => bird(KIND.pigeon, {
    stand: [[.098, -.135, .010, .007], [.115, -.098, .036, .028], [.137, -.048, .056, .050], [.160, .002, .064, .062], [.186, .043, .053, .054], [.218, .066, .035, .036], [.248, .078, .0235, .026], [.270, .090, .0225, .0235], [.272, .110, .0145, .0155], [.269, .120, .007, .007]],
    fly: [[.150, -.150, .010, .007], [.152, -.105, .034, .026], [.155, -.050, .052, .046], [.158, .002, .060, .056], [.161, .048, .052, .050], [.166, .088, .037, .036], [.172, .117, .026, .026], [.177, .142, .0225, .0235], [.175, .163, .0145, .0155], [.172, .173, .007, .007]],
    neck: 5, beak: { len: .024, w: .0055, h: .006, dy: -.007 }, wing: { at: 4, end: -.7, span: .30, chord: .125, pad: .005, wide: 1.25, shape: pointed, lead: q => q < .42 ? q * .5 : .21 - (q - .42) * 1.15 }, tail: { len: .115, w: .032, fan: .95 }, legs: { y: .098, z: -.005, x: .026, r: .0042, foot: .026 } }),
  duck: () => bird(KIND.duck, {
    stand: [[.092, -.265, .012, .008], [.068, -.20, .060, .042], [.045, -.10, .102, .075], [.040, .00, .115, .088], [.050, .09, .098, .082], [.092, .145, .055, .056], [.150, .160, .034, .037], [.200, .170, .034, .036], [.224, .197, .031, .031], [.208, .232, .017, .014]],
    neck: 5, beak: { len: .055, w: .016, wt: .017, h: .011, ht: .003, dy: -.012 }, wing: { at: 4, end: .1, span: .36, chord: .15, pad: .006, wide: 1.0, shape: pointed, lead: q => q < .4 ? q * .4 : .16 - (q - .4) * .9, tipK: .42 }, tail: { len: .075, w: .06, fan: .7, slope: 1.2 } }),
  swan: () => bird(KIND.swan, { seg: 10,
    stand: [[.300, -.660, .020, .016], [.235, -.52, .130, .085], [.150, -.28, .245, .180], [.125, .00, .275, .215], [.150, .24, .215, .185], [.235, .40, .110, .115], [.400, .455, .058, .064], [.580, .425, .046, .050], [.735, .415, .043, .046], [.835, .470, .050, .052], [.838, .550, .042, .040], [.810, .610, .024, .020]],
    neck: 5, beak: { len: .095, w: .022, wt: .018, h: .017, ht: .005, dy: -.035 }, wing: { at: 4, end: .15, span: .95, chord: .36, pad: .012, wide: 1.3, shape: round, lead: q => q < .4 ? q * .4 : .16 - (q - .4) * .6, tipK: .35 }, tail: { len: .11, w: .15, fan: .5, slope: .55, shut: .1 } }),
  corvid: () => bird(KIND.corvid, {
    stand: [[.150, -.170, .012, .008], [.166, -.125, .042, .034], [.186, -.060, .066, .058], [.206, .005, .074, .070], [.232, .060, .062, .062], [.264, .096, .043, .044], [.292, .118, .034, .036], [.310, .142, .033, .034], [.308, .172, .022, .023], [.302, .188, .011, .012]],
    fly: [[.200, -.190, .012, .008], [.202, -.135, .042, .032], [.205, -.065, .064, .054], [.208, .005, .072, .064], [.211, .065, .062, .058], [.215, .112, .046, .044], [.219, .146, .036, .036], [.221, .176, .033, .033], [.217, .204, .022, .022], [.213, .218, .011, .012]],
    neck: 5, beak: { len: .050, w: .009, h: .0105, dy: -.010 }, wing: { at: 4, end: -.6, span: .41, chord: .19, pad: .006, wide: 1.2, shape: round, lead: q => q < .42 ? q * .42 : .176 - (q - .42) * .42 }, tail: { len: .16, w: .04, fan: 1.0 }, legs: { y: .150, z: 0, x: .034, r: .006, foot: .04 } }),
  kestrel: () => bird(KIND.kestrel, {
    stand: [[.155, -.130, .010, .008], [.157, -.090, .026, .022], [.160, -.040, .042, .038], [.163, .005, .049, .046], [.166, .045, .044, .042], [.170, .074, .034, .034], [.174, .094, .0275, .029], [.175, .113, .0255, .0265], [.171, .130, .016, .016], [.167, .138, .008, .008]],
    neck: 5, beak: { len: .014, w: .006, h: .008, dy: -.010 }, wing: { at: 4, end: -1, span: .335, chord: .115, pad: .005, wide: 1.2, shape: pointed, lead: q => q < .4 ? q * .42 : .168 - (q - .4) * .95 }, tail: { len: .165, w: .028, fan: 1.15 } }),
  cat() {
    const s = new Shape(KIND.cat);
    const A = [[.205, -.222, .010, .012], [.215, -.198, .040, .046], [.222, -.140, .053, .062], [.212, -.05, .052, .058], [.215, .04, .049, .064], [.232, .105, .041, .056], [.262, .148, .032, .039], [.292, .180, .043, .042], [.300, .212, .045, .042], [.287, .238, .028, .026], [.284, .249, .012, .011], [.286, .252, .0055, .005]];
    const B = [[.018, -.125, .012, .014], [.045, -.118, .064, .040], [.078, -.078, .076, .072], [.135, -.034, .064, .070], [.200, .000, .052, .060], [.258, .024, .043, .050], [.300, .042, .033, .038], [.342, .066, .043, .042], [.353, .096, .045, .042], [.340, .122, .028, .026], [.337, .133, .012, .011], [.339, .136, .0055, .005]];
    const pv = [A[6][0], A[6][1], B[6][0], B[6][1]]; s.loft(A, B, 10, PART.body, i => [BONE.head, sm(5.2, 7, i), pv]);
    for (const sd of [-1, 1]) for (const [y, z, x, b, C] of [[.334, .196, .027, [.386, .080, .027], PART.ear]]) { const f = (p, q, d) => [sd * (p[2] + d[0]), p[0] + d[1], p[1] + d[2]], t = [[-.018, -.008, .008], [.017, -.020, .002], [.008, .026, -.002], [0, -.012, -.014]], P = [y, z, x], k = t.map((d, i) => s.v(f(P, 0, d), f(b, 0, d), C, i === 2 ? 1 : 0, .5, BONE.head, .99, pv)); const T = (a, c, e) => sd > 0 ? s.ix.push(k[a], k[c], k[e]) : s.ix.push(k[a], k[e], k[c]); T(1, 2, 0); T(3, 2, 1); T(0, 2, 3); }
    const leg = (x, ha, fa, hb, fb, th, bone) => { const st = (h, f, k) => [0, .35, .7, .93, 1].map((q, i) => [lerp(h[0], f[0], q) + (i === 4 ? 0 : 0), lerp(h[1], f[1], q) + (i === 4 ? .022 : i === 3 ? .006 : 0) + Math.sin(q * 3.1) * k, [th, th * .72, .0155, .0145, .013][i], [th * 1.25, th * .8, .0165, .016, .011][i], x * (1 + .1 * q)]); s.loft(st(ha, fa, bone > 3 ? -.02 : 0), st(hb, fb, 0), 6, PART.leg, i => [bone, i ? .99 : .4, [ha[0], ha[1], hb[0], hb[1]]]); };
    for (const x of [-.026, .026]) leg(x, [.225, .090], [.012, .10], [.215, .020], [.012, .062], .0235, x < 0 ? BONE.legA : BONE.legB);
    for (const x of [-.030, .030]) leg(x, [.222, -.150], [.012, -.170], [.082, -.060], [.014, .028], .038, x < 0 ? BONE.legC : BONE.legD);
    const ta = [], tb = []; for (let i = 0; i <= 8; i++) { const q = i / 8; ta.push([.225 + .02 * Math.sin(q * 3) + q * q * .17, -.205 - .20 * Math.sin(q * 1.9), lerp(.0165, .011, q), lerp(.0165, .011, q), 0]); const a = Math.PI + q * 2.7; tb.push([.018, -.02 + .125 * Math.cos(a), lerp(.0165, .012, q), .0155, .105 * Math.sin(a) * -1]); }
    s.loft(ta, tb, 6, PART.tail, i => [BONE.tail, i / 8, [.225, -.205, .02, -.13]], 0); return s.done();
  },
  squirrel() {
    const s = new Shape(KIND.squirrel);
    const A = [[.052, -.100, .010, .010], [.056, -.085, .026, .028], [.062, -.050, .034, .038], [.066, .000, .031, .034], [.068, .045, .025, .028], [.078, .072, .018, .020], [.090, .092, .0205, .021], [.088, .115, .015, .015], [.084, .130, .006, .006]];
    const B = [[.012, -.050, .010, .010], [.026, -.046, .036, .028], [.052, -.030, .040, .040], [.090, -.012, .031, .035], [.124, .002, .024, .027], [.146, .012, .018, .020], [.162, .026, .0205, .021], [.162, .050, .015, .015], [.158, .065, .006, .006]];
    const pv = [A[5][0], A[5][1], B[5][0], B[5][1]]; s.loft(A, B, 8, PART.body, i => [BONE.head, sm(4.4, 6, i), pv]);
    for (const sd of [-1, 1]) { const E = p => [[-.008, -.006, .003], [.008, -.008, -.003], [.003, .024, -.006]].map(d => [sd * (.012 + d[0]), p[0] + d[1], p[1] + d[2]]), a = E([.108, .088]), b = E([.180, .022]), k = a.map((_, i) => s.v(a[i], b[i], PART.ear, i === 2 ? 1 : 0, .5, BONE.head, .99, pv)); s.ix.push(...k); }
    const leg = (x, ha, fa, hb, fb, th, bone) => { const st = (h, f) => [0, .5, 1].map((q, i) => [lerp(h[0], f[0], q), lerp(h[1], f[1], q) + (i === 2 ? .008 : 0), [th, th * .6, .005][i], [th * 1.3, th * .7, .006][i], x]); s.loft(st(ha, fa), st(hb, fb), 5, PART.leg, i => [bone, i ? .99 : .4, [ha[0], ha[1], hb[0], hb[1]]]); };
    for (const [i, x] of [-.017, .017].entries()) { leg(x, [.060, .042], [.004, .058], [.118, .004], [.112, .040], .0115, 2 + i); leg(x * 1.35, [.050, -.060], [.004, -.050], [.030, -.020], [.005, .030], .019, 4 + i); }
    const ta = [], tb = [], tl = [[.02, -.055], [.05, -.088], [.10, -.098], [.15, -.085], [.190, -.075], [.215, -.092], [.208, -.118]]; for (let i = 0; i < 7; i++) { const q = i / 6, w = .010 + .024 * Math.sin(Math.PI * Math.min(1, q * .85 + .1)); ta.push([.056 + .035 * Math.sin(q * 3.1), -.095 - q * .19, w, w * .9]); tb.push([...tl[i], w, w * .9]); }
    s.loft(ta, tb, 7, PART.tail, i => [BONE.tail, i / 6, [.056, -.095, .02, -.055]]); return s.done();
  },
};
