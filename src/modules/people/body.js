// Clothed human figures as lofted meshes. Pure arrays, no three.js. Model faces +z, y up, 1.75 m tall, arms hanging.
export const BONE = { pelvis: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, thighL: 7, shinL: 8, footL: 9, thighR: 10, shinR: 11, footR: 12 };
export const JOINT = [[0, .95, 0], [0, 1.08, 0], [0, 1.49, .005], [.182, 1.425, 0], [.213, 1.15, 0], [-.182, 1.425, 0], [-.213, 1.15, 0], [.088, .92, 0], [.088, .49, 0], [.088, .085, 0], [-.088, .92, 0], [-.088, .49, 0], [-.088, .085, 0]];
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11];
// colour slots and optional parts (bits of the instance mask)
export const SLOT = { skin: 0, hair: 1, coat: 2, trousers: 3, accent: 4, shoes: 5, bag: 6, dark: 7, light: 8, face: 9, shirt: 10, screen: 11 };
export const TOG = { hat: 1, scarf: 2, bag: 3, shopper: 4, mug: 5, phone: 6, cap: 7, umbrella: 8, glasses: 9, bun: 10, gloves: 11, beard: 12, noHat: 13 };
// surface details painted by the fragment shader
export const DET = { none: 0, wool: 1, puffer: 2, knit: 3, denim: 4, scarf: 5, coatFront: 6, pufferFront: 7, umbrella: 8, jacketFront: 9 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

class Mesh {
  constructor(lo) { this.lo = lo; this.p = []; this.si = []; this.sw = []; this.part = []; this.idx = []; this.s = 0; this.t = 0; this.d = 0; }
  as(slot, tog = 0, det = 0) { this.s = slot; this.t = tog; this.d = det; return this; }
  vert(x, y, z, w) { const e = Object.entries(typeof w === 'function' ? w(x, y, z) : w).filter(q => q[1] > .004).sort((a, b) => b[1] - a[1]).slice(0, 4), n = e.reduce((s, q) => s + q[1], 0); this.p.push(x, y, z); for (let i = 0; i < 4; i++) { this.si.push(e[i] ? +e[i][0] : 0); this.sw.push(e[i] ? e[i][1] / n : 0); } this.part.push(this.s, this.t, this.d); return this.p.length / 3 - 1; }
  /** Closed rings of equal length joined into a skin; winding is fixed from the signed volume. */
  skin(rings, w, { capA = true, capB = true, open = false } = {}) {
    const n = rings[0].length, start = this.idx.length, R = rings.map((r, i) => r.map(q => this.vert(q[0], q[1], q[2], q[3] ?? (Array.isArray(w) ? w[i] : w))));
    const m = open ? n - 1 : n;
    for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % n; this.idx.push(R[i][j], R[i][k], R[i + 1][k], R[i][j], R[i + 1][k], R[i + 1][j]); }
    for (const [on, r, k, f] of [[capA, rings[0], 0, 1], [capB, rings.at(-1), rings.length - 1, 0]]) if (on) { const c = [0, 0, 0]; for (const q of r) for (let a = 0; a < 3; a++) c[a] += q[a] / n; const v = this.vert(...c, r[0][3] ?? (Array.isArray(w) ? w[k] : w)); for (let j = 0; j < n; j++) f ? this.idx.push(v, R[k][(j + 1) % n], R[k][j]) : this.idx.push(v, R[k][j], R[k][(j + 1) % n]); }
    let V = 0; const P = this.p, c = [0, 0, 0]; for (let i = start; i < this.idx.length; i++) for (let a = 0; a < 3; a++) c[a] += P[this.idx[i] * 3 + a] / (this.idx.length - start);
    for (let i = start; i < this.idx.length; i += 3) { const [a, b, d] = [0, 1, 2].map(k => { const o = this.idx[i + k] * 3; return [P[o] - c[0], P[o + 1] - c[1], P[o + 2] - c[2]]; }); V += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]); }
    if (V < 0) for (let i = start; i < this.idx.length; i += 3) { const q = this.idx[i + 1]; this.idx[i + 1] = this.idx[i + 2]; this.idx[i + 2] = q; }
    return this;
  }
  /** rows: [y, cx, cz, rx, rz, weights, exponent?] horizontal cross sections */
  loft(rows, seg, opt = {}) {
    if (this.lo && rows.length > 4 && !opt.keep) rows = rows.filter((_, i) => i === 0 || i === rows.length - 1 || i % 2 === 0);
    return this.skin(rows.map(([y, cx, cz, rx, rz, w, e = 2]) => Array.from({ length: seg }, (_, j) => { const a = j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), q = 2 / e; return [cx + Math.sign(s) * Math.abs(s) ** q * rx, y, cz + Math.sign(c) * Math.abs(c) ** q * rz, w]; })), null, opt);
  }
  /** rows along z: [z, cx, cy, rx, ry, weights] with a flat floor */
  shoe(rows, seg, floor) { return this.skin(rows.map(([z, cx, cy, rx, ry, w]) => Array.from({ length: seg }, (_, j) => { const a = j / seg * Math.PI * 2; return [cx + Math.sin(a) * rx, Math.max(floor, cy + Math.cos(a) * ry), z, w]; })), null); }
  /** tube along a path of [x,y,z]; r may be a number or [across, along-normal] */
  tube(path, r, seg, w, { closed = false, flat = null, ends = true } = {}) {
    const n = path.length, up = flat ?? [0, 1, 0], rings = [];
    for (let i = 0; i < n + (closed ? 1 : 0); i++) {
      const p = path[i % n], a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); let u = cross(up, t); if (Math.hypot(...u) < .05) u = cross([1, 0, 0], t); u = norm(u); const v = cross(t, u), R = typeof r === 'function' ? r(i / (n - 1)) : r, [ra, rb] = Array.isArray(R) ? R : [R, R];
      rings.push(Array.from({ length: seg }, (_, j) => { const q = j / seg * Math.PI * 2, c = Math.cos(q) * ra, s = Math.sin(q) * rb; return [p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s, typeof w === 'function' ? w(p[0], p[1], p[2]) : w]; }));
    }
    return this.skin(rings, null, { capA: ends && !closed, capB: ends && !closed });
  }
  box(x, y, z, sx, sy, sz, w, seg = 8, e = 5) { const t = sy * .1; return this.loft([[y - sy / 2, x, z, sx / 2 * .86, sz / 2 * .8, w, e], [y - sy / 2 + t, x, z, sx / 2, sz / 2, w, e], [y + sy / 2 - t, x, z, sx / 2, sz / 2, w, e], [y + sy / 2, x, z, sx / 2 * .86, sz / 2 * .8, w, e]], this.lo ? 4 : seg, { keep: true }); }
  done() {
    const n = this.p.length / 3, N = new Float32Array(n * 3), P = this.p; // smooth normals, welded inside a part by position
    for (let i = 0; i < this.idx.length; i += 3) { const [a, b, c] = [this.idx[i] * 3, this.idx[i + 1] * 3, this.idx[i + 2] * 3], q = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]); for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += q[k]; }
    const m = new Map(); for (let i = 0; i < n; i++) { const k = `${P[i * 3].toFixed(4)},${P[i * 3 + 1].toFixed(4)},${P[i * 3 + 2].toFixed(4)},${this.part[i * 3]},${this.part[i * 3 + 1]}`, g = m.get(k); g ? g.push(i) : m.set(k, [i]); }
    for (const g of m.values()) if (g.length > 1) { const s = [0, 0, 0]; for (const i of g) for (let k = 0; k < 3; k++) s[k] += N[i * 3 + k]; for (const i of g) for (let k = 0; k < 3; k++) N[i * 3 + k] = s[k]; }
    for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] /= l; }
    return { position: new Float32Array(P), normal: N, skinI: new Uint8Array(this.si), skinW: new Float32Array(this.sw), part: new Uint8Array(this.part), index: new Uint16Array(this.idx), tris: this.idx.length / 3 };
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// skull cross sections: y, centre z, half width, half depth
const SKULL = [[1.512, .034, .026, .030], [1.520, .030, .041, .050], [1.538, .020, .053, .066], [1.566, .010, .0625, .079], [1.596, .004, .0685, .087], [1.626, 0, .0725, .092], [1.656, -.004, .075, .096], [1.686, -.008, .0745, .097], [1.712, -.010, .068, .089], [1.734, -.011, .053, .070], [1.748, -.011, .032, .043], [1.755, -.011, .008, .011]];
const skull = y => { if (y <= SKULL[0][0]) return SKULL[0]; for (let i = 1; i < SKULL.length; i++) if (y <= SKULL[i][0]) { const a = SKULL[i - 1], b = SKULL[i], t = (y - a[0]) / (b[0] - a[0]); return a.map((v, k) => lerp(v, b[k], t)); } return SKULL.at(-1); };

const H = BONE;
const chestW = y => { const t = smooth(.98, 1.16, y); return { [H.pelvis]: 1 - t, [H.chest]: t }; };
/** Coat skirts follow both thighs and swing less than the legs inside them. */
const coatW = hem => (x, y) => { if (y > .97) return chestW(y); const f = smooth(.97, Math.min(.74, hem + .1), y), s = smooth(-.085, .085, x), k = f * .82; return { [H.pelvis]: 1 - k, [H.thighL]: k * s, [H.thighR]: k * (1 - s) }; };

function head(m, { female }) {
  const lo = m.lo, W = { [H.head]: 1 }; m.as(SLOT.face);
  m.loft((lo ? [0, 2, 4, 6, 8, 11] : SKULL.map((_, i) => i)).map(i => { const [y, z, rx, rz] = SKULL[i], f = female ? (y < 1.6 ? .94 : .975) : 1; return [y, 0, z, rx * f, rz * f, W, 2.15]; }), lo ? 6 : 18, { keep: true });
  m.as(SLOT.skin).loft([[1.42, 0, -.012, .062, .06, { [H.chest]: 1 }], [1.475, 0, -.006, .051, .054, { [H.chest]: .6, [H.head]: .4 }], [1.555, 0, 0, .050, .055, W]], lo ? 5 : 12, { capA: false, capB: false, keep: true });
  if (lo) return;
  // nose: a small wedge; ears
  const f = female ? .86 : 1; m.skin([[1.652, .0052, .0885, .004], [1.632, .0068, .094, .010], [1.612, .0105 * f, .101, .013], [1.601, .0125 * f, .104 * (female ? .985 : 1), .011], [1.594, .008, .092, .006]].map(([y, w, z, d]) => [[-w, y, z - d, W], [0, y, z + d * .55, W], [w, y, z - d, W], [0, y, z - .03, W]]), null, {});
  for (const s of [-1, 1]) m.skin([[1.648, .006, .010], [1.637, .0095, .018], [1.618, .0085, .015], [1.602, .005, .008]].map(([y, w, d]) => Array.from({ length: 6 }, (_, j) => { const a = j / 6 * 6.283; return [s * (.0735 + (y - 1.6) * .06) + Math.sin(a) * w, y, -.006 + Math.cos(a) * d, W]; })), null);
}
/** Hair as a shell over the skull whose lower edge is a drawn hairline. */
function hair(m, style) {
  const lo = m.lo, seg = lo ? 8 : 20, rows = lo ? 4 : 9, W = { [H.head]: 1 }; m.as(SLOT.hair);
  const long = style === 'long', bob = style === 'bob';
  const line = a => { const f = Math.abs(a) / Math.PI; // 0 = front, 1 = back
    if (long || bob) { const low = long ? 1.36 : 1.505; return f < .24 ? lerp(1.700, 1.672, f / .24) : f < .34 ? lerp(1.672, low + .03, (f - .24) / .10) : lerp(low + .03, low, (f - .34) / .66); }
    return f < .2 ? lerp(1.700, 1.694, f / .2) : f < .34 ? lerp(1.694, 1.640, (f - .2) / .14) : f < .5 ? lerp(1.640, 1.612, (f - .34) / .16) : lerp(1.606, 1.548, smooth(.5, .72, f)); };
  const rings = []; const top = 1.757, bulk = long ? .022 : bob ? .024 : style === 'crop' ? .009 : .016;
  for (let i = 0; i < rows; i++) { const t = i / (rows - 1); rings.push(Array.from({ length: seg }, (_, j) => {
    let a = j / seg * Math.PI * 2; if (a > Math.PI) a -= Math.PI * 2; const y0 = line(a), y = y0 + (top - y0) * (1 - (1 - t) ** 1.7), edge = i === 0 ? .0015 : bulk * (.65 + .35 * smooth(1.6, 1.72, y)) * (i === 1 ? .8 : 1);
    let [, cz, rx, rz] = skull(y); if ((long || bob) && y < 1.62) { const k = smooth(1.62, 1.5, y); rx = lerp(rx, .083 + (long ? .012 : 0), k); rz = lerp(rz, .080, k); cz = lerp(cz, -.028, k); }
    const s = Math.sin(a), c = Math.cos(a), lift = t > .5 ? (t - .5) * 2 * bulk : 0;
    const w = y < 1.5 ? { [H.head]: lerp(.25, 1, smooth(1.38, 1.52, y)), [H.chest]: 1 - lerp(.25, 1, smooth(1.38, 1.52, y)) } : W; return [s * (rx + edge), y + lift * .8, cz + c * (rz + edge), w];
  })); }
  m.skin(rings, null, { capA: false });
  if (style === 'tail') m.as(SLOT.hair).tube([[0, 1.675, -.10], [0, 1.672, -.135], [0, 1.62, -.158], [0, 1.54, -.150], [0, 1.455, -.135]], t => .010 + .021 * Math.sin(Math.min(1, t * 1.15 + .12) * 2.7), lo ? 4 : 8, W);
  if (style === 'bun') m.as(SLOT.hair).loft([[1.63, 0, -.118, .016, .014, W], [1.645, 0, -.128, .034, .030, W], [1.672, 0, -.132, .040, .036, W], [1.70, 0, -.126, .030, .028, W], [1.712, 0, -.12, .01, .01, W]], lo ? 5 : 10);
}
function hats(m, { pompom, cap }) {
  const lo = m.lo, seg = lo ? 7 : 18, W = { [H.head]: 1 }; m.as(SLOT.accent, TOG.hat, DET.knit);
  const at = (y, g, dy = 0) => { const [, z, rx, rz] = skull(y); return [y + dy, 0, z - .004, rx + g, rz + g, W]; };
  m.loft(lo ? [at(1.668, .024), at(1.712, .026), [1.785, 0, -.014, .05, .062, W], [1.808, 0, -.015, .012, .014, W]] : [at(1.664, .017), at(1.668, .0265), at(1.690, .029), at(1.708, .028), at(1.712, .0225), [1.745, 0, -.012, .079, .096, W], [1.775, 0, -.014, .060, .074, W], [1.796, 0, -.015, .034, .042, W], [1.804, 0, -.015, .008, .010, W]], seg, { keep: true });
  if (pompom) m.as(SLOT.light, TOG.hat, DET.wool).loft([[1.79, 0, -.015, .014, .014, W], [1.805, 0, -.015, .032, .032, W], [1.828, 0, -.015, .038, .038, W], [1.851, 0, -.015, .028, .028, W], [1.863, 0, -.015, .008, .008, W]], lo ? 5 : 10);
  if (cap) { m.as(SLOT.dark, TOG.cap, DET.wool).loft([[1.688, 0, -.006, .088, .108, W], [1.706, 0, .004, .098, .124, W], [1.735, 0, .006, .096, .122, W], [1.768, 0, -.012, .072, .088, W], [1.782, 0, -.018, .02, .03, W]], seg, { keep: !lo }); m.shoe([[.075, 0, 1.70, .074, .011, W], [.115, 0, 1.697, .064, .009, W], [.140, 0, 1.690, .040, .006, W]], lo ? 4 : 10, 0); }
}
function legs(m, { slim, boots, det, top = .97 }) {
  const lo = m.lo, seg = lo ? 5 : 11, k = slim ? .82 : 1;
  for (const [s, T, S, F] of [[1, H.thighL, H.shinL, H.footL], [-1, H.thighR, H.shinR, H.footR]]) {
    const x = s * .088, c = s * .08; m.as(SLOT.trousers, 0, det);
    const hem = boots ? .36 : .075, R = [[top, s * .072, -.005, .094, .108, { [H.pelvis]: .75, [T]: .25 }], [.88, x, -.004, .090 * lerp(1, k, .4), .101, { [H.pelvis]: .25, [T]: .75 }], [.76, x, .002, .080 * k, .089 * k, { [T]: 1 }], [.62, x, .004, .069 * k, .076 * k, { [T]: 1 }], [.53, x, .006, .062 * k, .067 * k, { [T]: .82, [S]: .18 }], [.49, x, .006, .060 * k, .066 * k, { [T]: .5, [S]: .5 }], [.45, x, .001, .059 * k, .064 * k, { [T]: .18, [S]: .82 }], [.35, x, -.010, .060 * k, .067 * k, { [S]: 1 }], [.20, x, -.006, .052 * k, .057 * k, { [S]: 1 }], [hem, x, -.002, .052 * (slim ? .8 : 1.04), .059 * (slim ? .8 : 1.04), { [S]: 1 }]].filter(r => r[0] >= hem);
    m.loft(lo ? [R[0], R[2], R.find(r => r[0] === .49), R.at(-1)] : R, seg, { keep: true, capA: false, capB: !boots });
    m.as(SLOT.shoes); const FW = { [F]: 1 }, tw = { [F]: .85, [S]: .15 };
    if (boots) m.loft(lo ? [[.41, x, -.008, .058, .064, { [S]: 1 }], [.10, x, 0, .044, .052, FW]] : [[.415, x, -.008, .050, .056, { [S]: 1 }], [.42, x, -.008, .060, .066, { [S]: 1 }], [.40, x, -.008, .060, .066, { [S]: 1 }], [.30, x, -.010, .056, .062, { [S]: 1 }], [.17, x, -.004, .044, .049, { [S]: 1 }], [.11, x, .002, .042, .052, { [F]: .6, [S]: .4 }], [.05, x, .004, .038, .050, FW]], seg, { capA: false, capB: false, keep: true });
    const w = boots ? .9 : 1.02;
    m.shoe(lo ? [[-.075, c, .04, .034 * w, .04, FW], [.03, c, .045, .042 * w, .05, FW], [.175, c, .022, .028 * w, .024, FW]] : [[-.082, x, .040, .022 * w, .032, FW], [-.070, x, .044, .034 * w, .048, tw], [-.02, x, .050, .040 * w, .062, tw], [.035, lerp(x, c, -.2), .044, .043 * w, .053, FW], [.085, x + s * .003, .034, .0475 * w, .037, FW], [.130, x + s * .002, .028, .043 * w, .029, FW], [.160, x, .024, .031 * w, .023, FW], [.174, x, .020, .013 * w, .012, FW]], lo ? 5 : 10, .002);
  }
}
function arms(m, { slot = SLOT.coat, det, bulk = 1, cuff = .905, glove = true }) {
  const lo = m.lo, seg = lo ? 5 : 11;
  for (const [s, A, F] of [[1, H.armL, H.foreL], [-1, H.armR, H.foreR]]) {
    const X = y => s * (.183 + .040 * smooth(1.42, .9, y)), W = y => { const e = smooth(1.21, 1.09, y); return { [A]: 1 - e, [F]: e }; }, SH = { [H.chest]: .55, [A]: .45 };
    m.as(slot, 0, det); const b = bulk;
    const R = [[1.462, s * .128, -.004, .026, .034, { [H.chest]: 1 }], [1.459, s * .148, -.004, .040 * b, .050 * b, { [H.chest]: .85, [A]: .15 }], [1.440, s * .168, -.004, .050 * b, .062 * b, SH], [1.400, s * .180, -.004, .056 * b, .067 * b, { [H.chest]: .22, [A]: .78 }], [1.33, X(1.33), -.004, .057 * b, .066 * b, W(1.33)], [1.24, X(1.24), -.002, .053 * b, .060 * b, W(1.24)], [1.18, X(1.18), 0, .051 * b, .057 * b, W(1.18)], [1.13, X(1.13), .002, .050 * b, .056 * b, W(1.13)], [1.05, X(1.05), .006, .047 * b, .052 * b, W(1.05)], [cuff + .045, X(.95), .012, .043 * b, .048 * b, { [F]: 1 }], [cuff, X(.9), .014, .042 * b, .046 * b, { [F]: 1 }], [cuff + .004, X(.9), .014, .030, .034, { [F]: 1 }]];
    m.loft(lo ? [R[0], R[2], R[7], R[10]] : R, seg, { keep: true, capB: lo });
    // hands: a relaxed mitten with thumb, or gloves
    const hx = X(.9), FW = { [F]: 1 }; m.as(SLOT.skin, 0, glove ? 1 : 0);
    if (lo) { m.loft([[.915, hx, .014, .022, .026, FW], [.83, hx, .022, .022, .042, FW], [.745, hx - s * .012, .034, .010, .022, FW]], 4, { keep: true }); continue; }
    m.loft([[.925, hx, .013, .023, .027, FW], [.895, hx, .015, .021, .027, FW], [.865, hx, .018, .021, .036, FW], [.825, hx - s * .001, .022, .020, .042, FW], [.790, hx - s * .006, .026, .017, .040, FW], [.760, hx - s * .013, .031, .015, .035, FW], [.738, hx - s * .021, .036, .012, .027, FW], [.729, hx - s * .026, .037, .006, .014, FW]], 9, { keep: true });
    m.tube([[hx - s * .004, .868, .036], [hx - s * .008, .838, .062], [hx - s * .014, .805, .068], [hx - s * .018, .786, .066]], t => .0125 - t * .004, 6, FW);
  }
}
/** rows from the hem up: [y, z, rx, rz] */
function coat(m, rows, { det, hem, e = 2.35, slot = SLOT.coat }) { const w = coatW(hem); m.as(slot, 0, det).loft(rows.map(([y, z, rx, rz, x]) => [y, 0, z, rx, rz, w, x ?? e]), m.lo ? 8 : 20, { capA: false, capB: false }); }
function collar(m, slot, det, r = 1, h = .05) { const lo = m.lo; m.as(slot, 0, det).loft([[1.445, 0, -.006, .098 * r, .088 * r, { [H.chest]: 1 }], [1.475, 0, -.004, .080 * r, .078 * r, { [H.chest]: 1 }], [1.485 + h, 0, -.004, .083 * r, .085 * r, { [H.chest]: .8, [H.head]: .2 }], [1.480 + h, 0, -.004, .070 * r, .072 * r, { [H.chest]: .8, [H.head]: .2 }], [1.47, 0, -.004, .058, .058, { [H.chest]: 1 }]], lo ? 6 : 16, { capA: false, capB: false, keep: true }); }
function lapels(m) { if (m.lo) return; for (const s of [-1, 1]) m.as(SLOT.coat, 0, DET.wool).skin([[1.50, .058, .050, .030], [1.45, .062, .090, .046], [1.38, .052, .126, .050], [1.30, .022, .146, .018]].map(([y, x, z, w]) => [[s * (x - w * .7), y, z + .017, { [H.chest]: 1 }], [s * (x + w * .7), y - .008, z + .002, { [H.chest]: 1 }], [s * (x + w * .6), y - .01, z - .020, { [H.chest]: 1 }], [s * (x - w * .7), y, z - .008, { [H.chest]: 1 }]]), null); }
function hood(m) { const lo = m.lo; m.as(SLOT.coat, 0, DET.puffer).tube([-1.9, -1.2, -.6, 0, .6, 1.2, 1.9].map(a => [Math.sin(a) * .098, 1.475 - Math.cos(a) * .012, -.022 - Math.cos(a) * .090]), t => { const k = Math.sin(t * Math.PI); return [.024 + k * .026, .026 + k * .030]; }, lo ? 4 : 8, { [H.chest]: 1 }); }
function scarf(m, front, tails) {
  const lo = m.lo, n = lo ? 6 : 14, C = { [H.chest]: .85, [H.head]: .15 }, C1 = { [H.chest]: 1 }; m.as(SLOT.accent, TOG.scarf, DET.scarf);
  m.tube(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.sin(a) * .086, 1.492 - Math.cos(a) * .012, .004 + Math.cos(a) * .088]; }), [.030, .038], lo ? 4 : 8, C, { closed: true });
  if (!lo) m.tube(Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.sin(a) * .094, 1.458 - Math.cos(a) * .018 + Math.sin(a) * .008, .004 + Math.cos(a) * .098]; }), [.028, .028], 7, C1, { closed: true });
  for (const [x, l] of tails) m.skin([[1.47, .108, .030], [1.41, front + .006, .036], [1.30, front + .022, .039], [l, front + .014, .042]].map(([y, z, w]) => [[x - w, y, z, C1], [x, y, z + .012, C1], [x + w, y, z, C1], [x, y, z - .012, C1]]), null);
}
function backpack(m, back, small) {
  const C = { [H.chest]: 1 }, s = small ? .85 : 1; m.as(SLOT.bag, TOG.bag, DET.denim).loft([[1.02, 0, back - .070, .110 * s, .052, C, 4], [1.05, 0, back - .078, .138 * s, .072, C, 4], [1.24, 0, back - .080, .142 * s, .078, C, 4], [1.38, 0, back - .068, .125 * s, .064, C, 3.4], [1.44, 0, back - .050, .080 * s, .036, C, 3]], m.lo ? 6 : 14, { keep: !m.lo });
  if (m.lo) return; m.box(0, 1.13, back - .158, .19 * s, .15, .05, C, 10); for (const q of [-1, 1]) m.as(SLOT.dark, TOG.bag).tube([[q * .080, 1.43, back - .02], [q * .092, 1.482, -.02], [q * .096, 1.455, .076], [q * .092, 1.37, .118 + (small ? 0 : .026)], [q * .094, 1.25, .130 + (small ? 0 : .032)], [q * .125, 1.13, .100 + (small ? 0 : .036)], [q * .165, 1.08, .02]], [.017, .006], 5, C, { flat: [1, 0, 0] });
}
function handbag(m, hipX, front) { // cross-body bag: strap over the right shoulder, bag on the left hip
  const P = { [H.pelvis]: 1 }, C = { [H.chest]: 1 }; m.as(SLOT.bag, TOG.bag).box(hipX + .035, .90, -.055, .09, .19, .25, P, 10); if (m.lo) return;
  m.box(hipX + .060, .935, -.055, .055, .10, .22, P, 10); m.as(SLOT.bag, TOG.bag).tube([[hipX + .02, .99, .02], [hipX * .72, 1.10, front - .02], [.05, 1.27, front + .024], [-.050, 1.38, front + .008], [-.092, 1.452, .080], [-.112, 1.486, .012], [-.105, 1.472, -.06], [-.03, 1.36, -front + .004], [.08, 1.16, -front + .002], [hipX + .01, 1.00, -.10]], [.011, .004], 4, (x, y) => (y > 1.12 ? C : { [H.pelvis]: .5, [H.chest]: .5 }), { flat: [0, 0, 1] });
}
function shopper(m) { const F = { [H.foreR]: 1 }, x = -.245; m.as(SLOT.bag, TOG.shopper).loft([[.43, x, .03, .055, .135, F, 8], [.70, x, .03, .062, .140, F, 8]], 8, { keep: true, capB: true }); if (!m.lo) for (const d of [-.018, .018]) m.as(SLOT.dark, TOG.shopper).tube([[x + d * 2, .69, -.03], [x + d, .755, .0], [x + d, .765, .045], [x + d * 2, .69, .09]], .004, 3, F); }
function glasses(m) { if (m.lo) return; const W = { [H.head]: 1 }; for (const s of [-1, 1]) { m.as(SLOT.dark, TOG.glasses).tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.283; return [s * .032 + Math.sin(a) * .020, 1.634 + Math.cos(a) * .015, .099 - Math.abs(s * .032 + Math.sin(a) * .02) * .22]; }), .0022, 3, W, { closed: true }); m.tube([[s * .052, 1.637, .087], [s * .078, 1.637, .02], [s * .079, 1.632, -.012]], .002, 3, W); } m.tube([[-.012, 1.637, .098], [.012, 1.637, .098]], .002, 3, W); }

const BUILD = {
  // 0 man, wool overcoat
  overcoat(m) { head(m, {}); hair(m, 'short'); hats(m, { cap: true }); legs(m, { det: DET.wool }); arms(m, { det: DET.wool, bulk: 1.04 });
    coat(m, [[.575, -.004, .196, .160], [.60, -.004, .197, .162], [.74, -.004, .190, .156], [.88, -.002, .182, .150], [1.00, 0, .171, .141], [1.09, .002, .166, .135], [1.20, .004, .178, .140], [1.31, .004, .187, .142], [1.39, 0, .188, .128], [1.435, -.004, .176, .108], [1.462, -.005, .140, .094], [1.484, -.006, .092, .080], [1.495, -.006, .062, .062]], { det: DET.coatFront, hem: .575 }); collar(m, SLOT.coat, DET.wool, 1, .022); lapels(m); scarf(m, .148, [[.035, 1.14], [-.032, 1.08]]); handbag(m, .175, .148); shopper(m); glasses(m); },
  // 1 woman, long belted coat, boots, long hair
  longcoat(m) { head(m, { female: true }); hair(m, 'long'); hats(m, { pompom: true }); legs(m, { slim: true, boots: true }); arms(m, { det: DET.wool, bulk: .92 });
    coat(m, [[.46, -.006, .215, .185], [.485, -.006, .216, .186], [.62, -.006, .203, .172], [.78, -.004, .189, .158], [.92, -.004, .176, .147], [1.02, 0, .152, .126], [1.075, 0, .138, .113], [1.13, .002, .144, .118], [1.23, .008, .163, .136], [1.31, .006, .170, .134], [1.39, 0, .174, .118], [1.435, -.004, .164, .100], [1.460, -.005, .130, .088], [1.482, -.006, .088, .076], [1.492, -.006, .060, .060]], { det: DET.coatFront, hem: .46 });
    m.as(SLOT.dark, 0, 0).loft([[1.050, 0, 0, .149, .124, chestW(1.05), 2.35], [1.052, 0, 0, .152, .127, chestW(1.05), 2.35], [1.092, 0, 0, .149, .123, chestW(1.09), 2.35], [1.094, 0, 0, .142, .117, chestW(1.09), 2.35]], m.lo ? 6 : 18, { capA: false, capB: false, keep: true });
    collar(m, SLOT.coat, DET.wool, 1.02, .03); lapels(m); scarf(m, .132, [[.03, 1.2]]); handbag(m, .165, .138); shopper(m); glasses(m); },
  // 2 man, puffer jacket and jeans
  puffer(m) { head(m, {}); hair(m, 'crop'); hats(m, {}); legs(m, { det: DET.denim }); arms(m, { det: DET.puffer, bulk: 1.2 });
    coat(m, [[.835, -.002, .176, .150], [.85, -.002, .190, .163], [.93, 0, .199, .170], [1.02, 0, .196, .167], [1.12, .002, .196, .166], [1.22, .004, .202, .168], [1.32, .002, .203, .162], [1.40, -.002, .194, .142], [1.44, -.004, .178, .118], [1.466, -.005, .142, .100], [1.486, -.006, .096, .084], [1.497, -.006, .066, .066]], { det: DET.pufferFront, hem: .835 }); collar(m, SLOT.coat, DET.puffer, 1.06, .045); hood(m); scarf(m, .165, []); backpack(m, -.155); shopper(m); glasses(m); },
  // 3 woman, short parka, bob, slim jeans, ankle boots
  parka(m) { head(m, { female: true }); hair(m, 'bob'); hats(m, { pompom: true }); legs(m, { slim: true, det: DET.denim }); arms(m, { det: DET.jacketFront, bulk: 1.05 });
    coat(m, [[.745, -.004, .186, .160], [.76, -.004, .191, .165], [.86, -.004, .187, .158], [.95, -.002, .174, .145], [1.05, 0, .156, .130], [1.12, .002, .155, .128], [1.23, .008, .170, .143], [1.31, .006, .176, .140], [1.39, 0, .178, .124], [1.435, -.004, .167, .104], [1.462, -.005, .134, .092], [1.482, -.006, .092, .080], [1.494, -.006, .064, .064]], { det: DET.jacketFront, hem: .745 }); collar(m, SLOT.coat, DET.wool, 1.06, .04); hood(m); scarf(m, .142, [[.03, 1.16]]); backpack(m, -.140, true); shopper(m); glasses(m); },
  // 4 runner: tights, light jacket
  runner(m) { head(m, { female: true }); hair(m, 'tail'); hats(m, {}); legs(m, { slim: true }); arms(m, { det: DET.none, bulk: .84 });
    coat(m, [[.86, -.004, .166, .138], [.875, -.004, .170, .142], [.95, -.004, .165, .136], [1.06, 0, .144, .116], [1.13, .002, .143, .115], [1.24, .006, .162, .134], [1.32, .004, .168, .132], [1.39, 0, .170, .116], [1.435, -.004, .158, .098], [1.460, -.005, .126, .086], [1.482, -.006, .086, .074], [1.494, -.006, .060, .060]], { det: DET.jacketFront, hem: .86 }); collar(m, SLOT.coat, 0, .92, .02); },
  // 5 older woman or man: mid coat, crop or bun
  classic(m) { head(m, { female: true }); hair(m, 'crop'); hair2(m); hats(m, { cap: false }); legs(m, { det: DET.wool }); arms(m, { det: DET.wool, bulk: 1.0 });
    coat(m, [[.66, -.004, .206, .176], [.68, -.004, .207, .177], [.80, -.004, .200, .168], [.92, -.002, .190, .158], [1.02, 0, .176, .148], [1.12, .004, .172, .144], [1.23, .008, .180, .148], [1.31, .006, .181, .142], [1.39, 0, .181, .124], [1.435, -.004, .169, .104], [1.462, -.005, .136, .092], [1.482, -.006, .094, .080], [1.494, -.006, .062, .062]], { det: DET.coatFront, hem: .66 }); collar(m, SLOT.accent, DET.wool, 1.1, .02); scarf(m, .146, []); handbag(m, .18, .15); shopper(m); glasses(m); },
};
function hair2(m) { const W = { [H.head]: 1 }; m.as(SLOT.hair, TOG.bun).loft([[1.60, 0, -.108, .016, .014, W], [1.615, 0, -.118, .032, .028, W], [1.640, 0, -.121, .038, .034, W], [1.665, 0, -.115, .028, .026, W], [1.678, 0, -.108, .01, .01, W]], m.lo ? 5 : 10); }
export const KINDS = Object.keys(BUILD);
/** Props are drawn where the pose holds them, then moved back into the bind pose by `unpose(bone, point)`. */
export function buildBody(kind, lo, unpose) {
  const m = new Mesh(lo); BUILD[kind](m);
  if (!lo && unpose) { const at = (clip, f) => { const a = m.p.length; f(); for (let i = a; i < m.p.length; i += 3) { const q = unpose(clip, BONE.foreR, [m.p[i], m.p[i + 1], m.p[i + 2]]); m.p[i] = q[0]; m.p[i + 1] = q[1]; m.p[i + 2] = q[2]; } }, F = { [H.foreR]: 1 };
    at('mug', h => { const [x, y, z] = unpose.hand('mug'); m.as(SLOT.light, TOG.mug).loft([[y - .035, x, z, .030, .030, F], [y - .033, x, z, .035, .035, F], [y + .05, x, z, .039, .039, F], [y + .052, x, z, .035, .035, F], [y + .035, x, z, .032, .032, F]], 10, { keep: true }); });
    at('phone', h => { const [x, y, z] = unpose.hand('phone'); m.as(SLOT.dark, TOG.phone).skin([[-.004, 0], [.004, 1]].map(([d]) => [[-.036, -.07], [.036, -.07], [.036, .07], [-.036, .07]].map(([u, v]) => [x + .03 + u, y + .03 + v * .8 - d * .6, z + .02 + v * .55 + d * .8, F])), null); m.as(SLOT.screen, TOG.phone).skin([[-.0045, 0], [-.0046, 1]].map(([d]) => [[-.032, -.064], [.032, -.064], [.032, .064], [-.032, .064]].map(([u, v]) => [x + .03 + u, y + .03 + v * .8 - d * .6, z + .02 + v * .55 + d * .8 - .0008, F])), null); }); }
  return m.done();
}
export function buildUmbrella(unpose) {
  const m = new Mesh(false), F = { [H.foreR]: 1 }, [hx, hy, hz] = unpose.hand('umbrella'), ax = hx + .006, az = hz + .012, top = 2.12, a0 = m.p.length;
  m.as(SLOT.dark, TOG.umbrella).tube([[ax, hy - .14, az], [ax, hy + .3, az], [ax, top + .05, az]], .008, 5, F); m.tube([[ax, hy - .14, az], [ax, hy - .19, az + .012], [ax, hy - .20, az + .04], [ax, hy - .17, az + .055]], .011, 5, F);
  const n = 8, ring = (r, y, sag) => Array.from({ length: n * 2 }, (_, j) => { const a = j / (n * 2) * Math.PI * 2, k = j % 2 ? 1 - sag : 1; return [ax + Math.sin(a) * r * k, y - (j % 2 ? 0 : sag * .28), az + Math.cos(a) * r * k, F]; });
  m.as(SLOT.bag, TOG.umbrella, DET.umbrella).skin([ring(.012, top, 0), ring(.18, top - .035, .02), ring(.34, top - .11, .05), ring(.47, top - .22, .10), ring(.465, top - .225, .10), ring(.33, top - .125, .05), ring(.17, top - .05, .02), ring(.012, top - .02, 0)], null, { capA: false, capB: false });
  for (let i = a0; i < m.p.length; i += 3) { const q = unpose('umbrella', BONE.foreR, [m.p[i], m.p[i + 1], m.p[i + 2]]); m.p[i] = q[0]; m.p[i + 1] = q[1]; m.p[i + 2] = q[2]; }
  return m.done();
}
