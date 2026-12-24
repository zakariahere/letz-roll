// Trams, double-deck trains and funicular cabins: lofted bodies with painted atlases, instanced per section type.
import * as THREE from 'three';
import { Soup, hex, dress, canvas, texture } from './kit.js';
import { rng, smooth } from '../../core/util.js';

const lerp = (a, b, t) => a + (b - a) * t;
/** Body shell. half = right-hand outline [[x,y]...] from sill to roof centre. nose(y) = how far the rounded front reaches (0 = flat end). */
function shell(S, { L, half, nose, noseMax = 0, side, front, roof, slide = null }) {
  const m = half.length, ring = [...half.map(([x, y]) => [-x, y]), ...half.slice(0, m - 1).reverse()], R = [], z1 = L / 2 - noseMax, zs = nose ? [-L / 2, z1 * .4, z1] : [-L / 2, 0, L / 2]; // ring runs left sill → roof → right sill, x is the car's left
  for (const z of zs) R.push(ring.map(([x, y]) => [x, y, z, 0]));
  if (nose) for (let k = 1; k <= 10; k++) { const a = k / 10 * Math.PI / 2, c = Math.max(0, Math.cos(a)) ** .62, s = Math.sin(a) ** .8; R.push(ring.map(([x, y]) => [x * c, y, z1 + nose(y) * s, k])); }
  const N = R.map(r => r.map(() => [0, 0, 0])), w = ring.length;
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j + 1 < w; j++) { const a = R[i][j], b = R[i + 1][j], c = R[i + 1][j + 1], d = R[i][j + 1], ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of [N[i][j], N[i + 1][j], N[i + 1][j + 1], N[i][j + 1]]) { q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; } }
  let flip = 1; { const q = N[1][1]; if (q[0] * R[1][1][0] < 0) flip = -1; }
  for (const r of N) for (const q of r) { const l = Math.hypot(...q) || 1; q[0] *= flip / l; q[1] *= flip / l; q[2] *= flip / l; }
  for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j + 1 < w; j++) {
    const P = [R[i][j], R[i + 1][j], R[i + 1][j + 1], R[i][j + 1]], M = [N[i][j], N[i + 1][j], N[i + 1][j + 1], N[i][j + 1]], k = (P[0][3] + P[1][3]) / 2, ny = (M[0][1] + M[1][1] + M[2][1] + M[3][1]) / 4, map = k > 4 && ny < .9 ? front : ny > .62 ? roof : side;
    const o = flip > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const q of o) { const [x, y, z] = P[q], uv = map(x, y, z); S.vert(x, y, z, ...M[q], [1, 1, 1], uv[0], uv[1]); } S.t += 2;
  }
  const cap = (z, d, uv) => { for (let j = 0; j + 1 < m; j++) S.quad([-half[j][0], half[j][1], z], [half[j][0], half[j][1], z], [half[j + 1][0], half[j + 1][1], z], [-half[j + 1][0], half[j + 1][1], z], [0, 0, d], [1, 1, 1], [uv, uv, uv, uv]); };
  cap(-L / 2, -1, roof.dark); if (!nose) cap(L / 2, 1, roof.dark); S.quad([-half[0][0], half[0][1], -L / 2], [half[0][0], half[0][1], -L / 2], [half[0][0], half[0][1], z1], [-half[0][0], half[0][1], z1], [0, -1, 0], [1, 1, 1], Array(4).fill(roof.dark));
}

// ------------------------------------------------------------------ tram: 7 sections, 44.6 m
export const TRAM = { C: 7.6, M: 6.6, B: 4.8 }; export const TRAM_SEQ = ['C', 'M', 'B', 'M', 'B', 'M', 'C']; export const TRAM_LEN = 2 * 7.6 + 3 * 6.6 + 2 * 4.8;
const TA = 2048, TH = 1024, PX = 106.6, SIDE_H = 350, SX = { C: 2, M: 816, B: 1523 }, FR = [4, 362, 526, 644], RF = [540, 362, 380, 380], DK = [960, 400], WH = [1010, 400], DR = [1100, 362, 150, 240], PN = [1300, 362, 90, 240];
/** Night light inside an open doorway: bright ceiling, darker walls and floor, a pole and somebody standing at the back. */
const hall = (e, x, y, w, h) => { const g = e.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#d9bd8e'); g.addColorStop(.12, '#a98a60'); g.addColorStop(.86, '#6b5137'); g.addColorStop(.87, '#2e231a'); g.addColorStop(1, '#3b2d20'); e.fillStyle = g; e.fillRect(x, y, w, h); e.fillStyle = '#2a2420'; e.beginPath(); e.arc(x + w * .24, y + h * .3, w * .075, 0, 7); e.fill(); e.fillRect(x + w * .14, y + h * .36, w * .2, h * .51); e.fillStyle = '#9c7a22'; e.fillRect(x + w / 2 - 2, y + h * .06, 4, h * .8); };
const uvT = (x, y) => [x / TA, 1 - y / TH];
function tramAtlas() {
  const [c, x] = canvas(TA, TH), [ce, e] = canvas(TA, TH), [cr, r] = canvas(TA / 2, TH / 2), rnd = rng(4711); r.scale(.5, .5);
  // roughness (g) and metalness (b)
  r.fillStyle = 'rgb(0,92,20)'; r.fillRect(0, 0, TA, TH); e.fillStyle = '#000'; e.fillRect(0, 0, TA, TH); x.fillStyle = '#e9ebec'; x.fillRect(0, 0, TA, TH);
  const glass = (X, Y, w, h, seed, lit = 1, seats = true) => { // window with a hint of the inside
    x.save(); x.beginPath(); x.roundRect(X, Y, w, h, 7); x.clip(); const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, '#3d4a53'); g.addColorStop(.3, '#26313a'); g.addColorStop(1, '#161c21'); x.fillStyle = g; x.fillRect(X, Y, w, h);
    e.save(); e.beginPath(); e.roundRect(X, Y, w, h, 7); e.clip(); const n = e.createLinearGradient(0, Y, 0, Y + h); n.addColorStop(0, `rgba(255,228,178,${lit})`); n.addColorStop(.25, `rgba(250,206,146,${.72 * lit})`); n.addColorStop(1, `rgba(160,112,70,${.55 * lit})`); e.fillStyle = n; e.fillRect(X, Y, w, h);
    const q = rng(seed); if (seats) for (let i = X + 14; i < X + w - 20; i += 34 + q() * 26) { const sh = h * (.28 + q() * .06); for (const [k, col] of [[x, 'rgba(120,84,60,.35)'], [e, 'rgba(70,44,36,.8)']]) { k.fillStyle = col; k.beginPath(); k.roundRect(i, Y + h - sh, 22, sh + 4, 5); k.fill(); } if (q() < .45) for (const [k, col] of [[x, 'rgba(8,10,12,.34)'], [e, 'rgba(34,24,24,.9)']]) { k.fillStyle = col; const hy = Y + h * (.24 + q() * .34); k.beginPath(); k.arc(i + 11, hy, 9, 0, 7); k.fill(); k.beginPath(); k.roundRect(i - 1, hy + 9, 24, h, 9); k.fill(); } }
    x.fillStyle = 'rgba(190,215,232,.10)'; x.beginPath(); x.moveTo(X + w * .15, Y); x.lineTo(X + w * .42, Y); x.lineTo(X + w * .2, Y + h); x.lineTo(X - w * .07, Y + h); x.fill(); x.restore(); e.restore(); r.fillStyle = 'rgb(0,18,0)'; r.fillRect(X, Y, w, h);
  };
  const Y = h => SIDE_H - h * PX; // metres above rail → canvas row
  for (const k of ['C', 'M', 'B']) {
    const X = SX[k], W = TRAM[k] * PX; const g = x.createLinearGradient(0, 0, 0, SIDE_H); g.addColorStop(0, '#dfe2e4'); g.addColorStop(.35, '#f4f5f5'); g.addColorStop(.86, '#e6e8e9'); g.addColorStop(1, '#d6d8d9'); x.fillStyle = g; x.fillRect(X, 0, W, SIDE_H);
    x.fillStyle = '#2a2e32'; x.fillRect(X, Y(.36), W, 40); // skirt
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X, Y(.38), W, 2); x.fillRect(X, Y(2.72), W, 2); for (const u of [.02, .98]) x.fillRect(X + W * u, 0, 2, SIDE_H);
    const x0 = k === 'C' ? X + 14 : X + 12, w = k === 'C' ? (TRAM.C - 1.75) * PX : W - 24; x.fillStyle = '#15191d'; x.beginPath(); x.roundRect(x0, Y(2.62), w, 1.75 * PX, 10); x.fill(); r.fillStyle = 'rgb(0,30,0)'; r.fillRect(x0, Y(2.62), w, 1.75 * PX);
    if (k === 'B') { glass(x0 + 8, Y(2.54), w / 2 - 12, 1.55 * PX, 5); glass(x0 + w / 2 + 4, Y(2.54), w / 2 - 12, 1.55 * PX, 6); x.fillStyle = 'rgba(0,0,0,.2)'; for (const u of [.25, .75]) x.fillRect(X + W * u, Y(.86), 2, .5 * PX); }
    if (k === 'M') { for (const [a, b, s] of [[-3.05, -2.5, 1], [-.95, .95, 2], [2.5, 3.05, 3]]) glass(X + (a + TRAM.M / 2) * PX, Y(2.54), (b - a) * PX, 1.55 * PX, 20 + s); }
    if (k === 'C') { glass(X + 24, Y(2.54), 1.05 * PX, 1.55 * PX, 31); glass(X + 3.05 * PX, Y(2.54), 1.75 * PX, 1.55 * PX, 32); glass(X + 4.95 * PX, Y(2.5), .85 * PX, 1.35 * PX, 33, .15, false); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(X + 4.88 * PX, Y(2.6), 2, 2.3 * PX); }
    for (const d of doorsOf(k)) { const a = X + (d + TRAM[k] / 2 - .66) * PX, w2 = 1.32 * PX; x.fillStyle = '#c9b89c'; x.fillRect(a, Y(2.4), w2, 2.06 * PX); x.fillStyle = '#6d5b4a'; x.fillRect(a, Y(.6), w2, .27 * PX); x.fillStyle = '#e8c33a'; x.fillRect(a + w2 / 2 - 3, Y(2.3), 5, 1.8 * PX); hall(e, a, Y(2.4), w2, 2.06 * PX); }
  }
  { // front: centre x, metres → pixels
    const [X, Yf, W, H] = FR, s = W / 2.7, cx = X + W / 2, y = h => Yf + H - h * (H / 3.3); x.fillStyle = '#f2f3f3'; x.fillRect(X - 4, Yf, W + 8, H); x.fillStyle = '#24282c'; x.fillRect(X - 4, y(.3), W + 8, H);
    const shape = k => { k.beginPath(); k.moveTo(cx - 1.32 * s, y(2.95)); k.quadraticCurveTo(cx, y(3.12), cx + 1.32 * s, y(2.95)); k.lineTo(cx + 1.32 * s, y(1.55)); k.quadraticCurveTo(cx + .95 * s, y(1.02), cx, y(.98)); k.quadraticCurveTo(cx - .95 * s, y(1.02), cx - 1.32 * s, y(1.55)); k.closePath(); };
    shape(x); const g = x.createLinearGradient(0, y(3.1), 0, y(1)); g.addColorStop(0, '#0d1013'); g.addColorStop(.3, '#1c252c'); g.addColorStop(1, '#101417'); x.fillStyle = g; x.fill(); shape(r); r.fillStyle = 'rgb(0,16,0)'; r.fill();
    x.save(); shape(x); x.clip(); x.fillStyle = 'rgba(170,200,220,.09)'; x.beginPath(); x.moveTo(cx - 60, y(3.2)); x.lineTo(cx + 40, y(3.2)); x.lineTo(cx - 60, y(.9)); x.lineTo(cx - 190, y(.9)); x.fill(); x.fillStyle = 'rgba(5,6,7,.7)'; x.beginPath(); x.arc(cx, y(1.75), 24, 0, 7); x.fill(); x.beginPath(); x.roundRect(cx - 42, y(1.62), 84, 130, 26); x.fill(); x.restore();
    for (const k of [x, e]) { k.fillStyle = k === x ? '#0a0a0a' : '#000'; k.fillRect(cx - 130, y(2.93), 260, 52); k.fillStyle = '#ffb02e'; k.font = 'bold 44px Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('T1', cx - 96, y(2.93) + 28); k.font = 'bold 27px Arial'; k.fillText('LËTZEBUERG', cx + 30, y(2.93) + 28); }
    for (const q of [-1, 1]) { const lx = cx + q * .92 * s; x.fillStyle = '#14171a'; x.beginPath(); x.ellipse(lx, y(.74), 66, 19, q * -.18, 0, 7); x.fill(); for (const k of [x, e]) { k.fillStyle = k === x ? '#eef6ff' : '#fff6e2'; for (const o of [-24, 4]) { k.beginPath(); k.arc(lx + q * o, y(.74), 10, 0, 7); k.fill(); } k.fillStyle = k === x ? '#8e1a16' : '#5a0806'; k.beginPath(); k.arc(lx + q * 34, y(.75), 8, 0, 7); k.fill(); } }
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(X, y(.5), W, 2);
  }
  { const [X, Yr, W, H] = RF; x.fillStyle = '#c9cdd0'; x.fillRect(X - 6, Yr, W + 12, H); for (let i = 0; i < 5; i++) { x.fillStyle = 'rgba(0,0,0,.14)'; x.fillRect(X, Yr + i * H / 5, W, 2); } for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(60,60,58,${rnd() * .07})`; x.fillRect(X + rnd() * W, Yr + rnd() * H, 8 + rnd() * 30, 3); } r.fillStyle = 'rgb(0,150,10)'; r.fillRect(X - 6, Yr, W + 12, H); }
  x.fillStyle = '#1b1d20'; x.fillRect(DK[0] - 20, DK[1] - 20, 40, 40); r.fillStyle = 'rgb(0,220,0)'; r.fillRect(DK[0] - 20, DK[1] - 20, 40, 40);
  { const [X, Yd, W, H] = DR; x.fillStyle = '#1b2126'; x.fillRect(X - 3, Yd - 3, W + 6, H + 6); const d = { x: X, w: W / 2 }; for (const o of [0, 1]) { glass(d.x + o * d.w + 5, Yd + 8, d.w - 10, H - 34, 60 + o, .85, false); } x.fillStyle = '#d9dcde'; x.fillRect(X, Yd + H - 22, W, 22); x.fillStyle = '#0c0e10'; x.fillRect(X + W / 2 - 1.5, Yd, 3, H); x.fillStyle = '#58c87a'; x.fillRect(X + W / 2 - 12, Yd + H * .55, 5, 9); }
  { const [X, Yp, W, H] = PN; x.fillStyle = '#9ca2a6'; x.fillRect(X, Yp, W, H); x.fillStyle = 'rgba(20,22,24,.55)'; for (let i = 0; i < 12; i++) x.fillRect(X + 8, Yp + 10 + i * 19, W - 16, 8); r.fillStyle = 'rgb(0,150,60)'; r.fillRect(X, Yp, W, H); }
  return { map: texture(c), emissiveMap: texture(ce), roughnessMap: texture(cr, { srgb: false }) };
}
const doorsOf = k => k === 'M' ? [-1.725, 1.725] : k === 'C' ? [-1.7] : [];
const T_HALF = [[1.2, .1], [1.29, .3], [1.325, .8], [1.325, 1.6], [1.318, 2.45], [1.27, 2.85], [1.12, 3.14], [.8, 3.28], [0, 3.32]];
const xAt = (P, y) => { for (let i = 0; i + 1 < P.length; i++) if (y <= P[i + 1][1]) return lerp(P[i][0], P[i + 1][0], (y - P[i][1]) / (P[i + 1][1] - P[i][1])); return 0; };
/** Door leaves as [first vertex, end, slide, side]. */
function leaves(S, k, half, map) {
  const sl = []; for (const d of doorsOf(k)) for (const sd of [-1, 1]) for (const lf of [-1, 1]) {
    const v0 = S.p.length / 3, ys = [.34, .8, 1.6, 2.38], z0 = d + (lf < 0 ? -.66 : 0), z1 = z0 + .66; for (let i = 0; i + 1 < ys.length; i++) { const u0 = DR[0] + (lf < 0 ? 0 : DR[2] / 2), u1 = u0 + DR[2] / 2, v = y => DR[1] + DR[3] * (1 - (y - .34) / 2.04), P = (z, y) => [sd * (xAt(half, y) + .014), map(y), z]; S.quad(P(z0, ys[i]), P(z1, ys[i]), P(z1, ys[i + 1]), P(z0, ys[i + 1]), [sd, 0, 0], [1, 1, 1], [uvT(u0, v(ys[i])), uvT(u1, v(ys[i])), uvT(u1, v(ys[i + 1])), uvT(u0, v(ys[i + 1]))]); } sl.push([v0, S.p.length / 3, lf * .6, sd]);
  }
  return sl;
}
function tramSection(k) {
  const S = new Soup(), L = TRAM[k], roof = (x, y, z) => uvT(RF[0] + (x / 1.4 * .5 + .5) * RF[2], RF[1] + (z / L + .5) * RF[3]); roof.dark = uvT(...DK);
  const side = (x, y, z) => uvT(SX[k] + (z / L + .5) * L * PX, SIDE_H - y * PX), front = (x, y) => uvT(FR[0] + (x / 2.7 + .5) * FR[2], FR[1] + FR[3] - y / 3.3 * FR[3]);
  shell(S, { L, half: T_HALF, noseMax: k === 'C' ? 1.75 : 0, nose: k === 'C' ? y => y < .9 ? lerp(1.35, 1.75, y / .9) : lerp(1.75, .75, ((y - .9) / 2.42) ** 1.25) : null, side, front, roof });
  const O = [0, 0, 0], F = [0, 1], W = [1, 1, 1], pan = uvT(PN[0] + PN[2] / 2, PN[1] + 20), wh = uvT(...WH);
  // gangway bellows reach into the neighbours
  for (const s of k === 'C' ? [-1] : [-1, 1]) S.box(O, F, s > 0 ? L / 2 - .1 : -L / 2 - .32, s > 0 ? L / 2 + .32 : -L / 2 + .1, -1.14, 1.14, .35, 3.08, W, { uv: roof.dark });
  // roof equipment
  const pod = (a0, a1, w, h) => { S.box(O, F, a0, a1, -w, w, 3.2, 3.3 + h, W, { uv: wh }); for (const s of [-1, 1]) { const u = [uvT(PN[0], PN[1] + PN[3]), uvT(PN[0] + PN[2], PN[1] + PN[3]), uvT(PN[0] + PN[2], PN[1]), uvT(PN[0], PN[1])]; S.quad([s * (w + .01), 3.32, a0 + .1], [s * (w + .01), 3.32, a1 - .1], [s * (w + .01), 3.24 + h, a1 - .1], [s * (w + .01), 3.24 + h, a0 + .1], [s, 0, 0], W, u); } };
  if (k === 'C') pod(-3.3, 1.2, .95, .3); if (k === 'M') { pod(-2.9, -.3, .95, .32); pod(.1, 2.9, .95, .32); } if (k === 'B') pod(-2, -.9, .9, .26);
  if (k !== 'M') for (const z of k === 'C' ? [-.2, 1.7] : [-.9, .9]) for (const s of [-1, 1]) { const cx = s * .76; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, b = (i + 1) / 10 * Math.PI * 2, p = t => [cx + s * .08, .3 + Math.cos(t) * .3, z + Math.sin(t) * .3]; S.quad([cx + s * .08, .3, z], p(a), p(b), [cx + s * .08, .3, z], [s, 0, 0], W, Array(4).fill(uvT(...DK))); } }
  // sliding door leaves, slightly proud of the body
  const sl = leaves(S, k, T_HALF, y => y);
  const g = S.geometry({ color: false, glow: false }), n = g.attributes.position.count, fade = new Float32Array(n * 2), sa = new Float32Array(n * 2); for (const [a, b, dz, sd] of sl) for (let i = a; i < b; i++) { sa[i * 2] = dz; sa[i * 2 + 1] = sd; }
  if (k === 'C') for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i), z = g.attributes.position.getZ(i); fade[i * 2] = smooth(-2.6, 3, z + (y - 1.6) * .55) * (y > .3 ? 1 : 0); fade[i * 2 + 1] = (y - 1.6) * .16; }
  g.setAttribute('fade', new THREE.BufferAttribute(fade, 2)); g.setAttribute('slide', new THREE.BufferAttribute(sa, 2)); g.userData.tris = S.t; return g;
}
/** Funicular cabin: panoramic glass on all sides, level floor on an inclined frame. */
function cabin() {
  const S = new Soup(), roof = (x, y, z) => uvT(RF[0] + (x / 1.4 * .5 + .5) * RF[2], RF[1] + (z / 6.6 + .5) * RF[3]); roof.dark = uvT(...DK); const half = T_HALF.map(([x, y]) => [x * .96, y * .92 + .25]);
  for (const s of [1, -1]) { const H = new Soup(); shell(H, { L: 3.2, half, noseMax: .55, nose: y => .55 - .22 * Math.max(0, (y - 1) / 2.4), side: (x, y, z) => uvT(SX.M + ((z + 1.6) * s / 6.6 + .5) * TRAM.M * PX, SIDE_H - (y - .25) / .92 * PX), front: (x, y) => uvT(SX.B + (x / 2.6 * .94 + .5) * TRAM.B * PX, SIDE_H - (y - .25) / .92 * PX), roof }); for (let i = 0; i < H.p.length; i += 3) { S.vert(H.p[i] * s, H.p[i + 1], (H.p[i + 2] + 1.6) * s, H.n[i] * s, H.n[i + 1], H.n[i + 2] * s, [1, 1, 1], H.u[i / 3 * 2], H.u[i / 3 * 2 + 1]); } S.t += H.t; }
  S.box([0, 0, 0], [0, 1], -2.7, 2.7, -.9, .9, -.5, .36, [1, 1, 1], { uv: roof.dark });
  const sl = leaves(S, 'M', T_HALF.map(([x, y]) => [x * .96, y]), y => y * .92 + .25);
  const g = S.geometry({ color: false, glow: false }), n = g.attributes.position.count, sa = new Float32Array(n * 2); for (const [a, b, dz, sd] of sl) for (let i = a; i < b; i++) { sa[i * 2] = dz; sa[i * 2 + 1] = sd; } g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('slide', new THREE.BufferAttribute(sa, 2)); g.userData.tris = S.t; return g;
}
function pantograph() { const S = new Soup(), c = hex(0x8a2f28), k = hex(0x3b4044); S.bar([-.45, 3.62, .3], [-.12, 4.45, -.75], .028, c); S.bar([.45, 3.62, .3], [.12, 4.45, -.75], .028, c); S.bar([-.12, 4.45, -.75], [-.1, 5.24, .25], .02, k); S.bar([.12, 4.45, -.75], [.1, 5.24, .25], .02, k); S.bar([-.8, 5.27, .15], [.8, 5.27, .15], .02, k); S.bar([-.8, 5.27, .38], [.8, 5.27, .38], .02, k); S.bar([-.8, 5.27, .15], [-.95, 5.1, .15], .02, k); S.bar([.8, 5.27, .15], [.95, 5.1, .15], .02, k); S.box([0, 0, 0], [0, 1], .1, .5, -.5, .5, 3.5, 3.64, k); return S.geometry({ uv: false, glow: false }); }

// ------------------------------------------------------------------ train: four double-deck cars of 25 m
export const TRAIN = { L: 25, gap: .5, n: 4 }; export const TRAIN_LEN = 4 * 25.5;
const RA = 2048, RH = 1280, RPX = 81, RS = 372, RFR = [4, 760, 420, 500], RRF = [440, 760, 700, 300], RDK = [1200, 800], RDR = [1300, 780, 110, 166], uvR = (x, y) => [x / RA, 1 - y / RH];
const R_HALF = [[1.3, .28], [1.38, .55], [1.4, 1.2], [1.4, 2.6], [1.39, 3.1], [1.3, 3.75], [1.08, 4.2], [.7, 4.42], [0, 4.5]];
function trainAtlas() {
  const [c, x] = canvas(RA, RH), [ce, e] = canvas(RA, RH), [cr, r] = canvas(RA / 2, RH / 2); r.scale(.5, .5); r.fillStyle = 'rgb(0,96,40)'; r.fillRect(0, 0, RA, RH); e.fillStyle = '#000'; e.fillRect(0, 0, RA, RH); x.fillStyle = '#c4c8cc'; x.fillRect(0, 0, RA, RH);
  const RED = '#b5161f', q = rng(99);
  const win = (X, Y, w, h, lit = 1) => { const g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, '#36434d'); g.addColorStop(1, '#141a1f'); x.fillStyle = g; x.beginPath(); x.roundRect(X, Y, w, h, 7); x.fill(); x.save(); x.clip(); x.fillStyle = 'rgba(190,215,232,.1)'; x.beginPath(); x.moveTo(X + w * .3, Y); x.lineTo(X + w * .62, Y); x.lineTo(X + w * .35, Y + h); x.lineTo(X, Y + h); x.fill(); x.restore(); const n = e.createLinearGradient(0, Y, 0, Y + h); n.addColorStop(0, `rgba(255,230,184,${lit})`); n.addColorStop(1, `rgba(196,146,92,${.62 * lit})`); e.fillStyle = n; e.beginPath(); e.roundRect(X, Y, w, h, 7); e.fill(); if (lit > .5) for (let i = X + 8; i < X + w - 20; i += 30 + q() * 24) { e.fillStyle = 'rgba(86,30,34,.85)'; e.fillRect(i, Y + h * .68, 20, h * .32); if (q() < .5) { e.fillStyle = 'rgba(30,22,24,.9)'; e.beginPath(); e.arc(i + 10, Y + h * .5, 8, 0, 7); e.fill(); e.fillRect(i, Y + h * .62, 20, h * .38); } } r.fillStyle = 'rgb(0,18,0)'; r.fillRect(X, Y, w, h); };
  for (const row of [0, 1]) { // 0 = cab car, 1 = middle car
    const X = 6, W = TRAIN.L * RPX, T = row * 376 + 2, Y = h => T + RS - h * RPX, Z = z => X + (z + TRAIN.L / 2) * RPX, g = x.createLinearGradient(0, T, 0, T + RS); g.addColorStop(0, '#a9adb1'); g.addColorStop(.25, '#d3d6d9'); g.addColorStop(.8, '#bcc0c4'); g.addColorStop(1, '#9a9ea2'); x.save(); x.beginPath(); x.rect(0, T - 2, RA, 376); x.clip(); x.fillStyle = g; x.fillRect(0, T, RA, RS);
    x.fillStyle = RED; x.fillRect(0, Y(1.16), RA, .16 * RPX); x.fillRect(0, Y(3.98), RA, .14 * RPX); x.fillStyle = '#33373b'; x.fillRect(0, Y(.62), RA, 60);
    x.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 1; i < 12; i++) x.fillRect(X + i * W / 12, Y(4), 2, 3.3 * RPX);
    for (const [a, b] of [[-11.2, -7.6], [7.4, 11]]) { x.fillStyle = '#1b1d1f'; x.fillRect(Z(a), Y(1), (b - a) * RPX, .85 * RPX); for (const w of [a + .55, b - .55]) { x.fillStyle = '#2f2e2d'; x.beginPath(); x.arc(Z(w), Y(.46), 34, 0, 7); x.fill(); x.fillStyle = '#4a4947'; x.beginPath(); x.arc(Z(w), Y(.46), 14, 0, 7); x.fill(); } }
    for (const [y0, y1] of [[1.36, 2.2], [2.86, 3.7]]) { x.fillStyle = '#1d2226'; x.fillRect(Z(-5.35), Y(y1 + .08), 10.7 * RPX, (y1 - y0 + .16) * RPX); for (let i = 0; i < 6; i++) win(Z(-5.25 + i * 1.77), Y(y1), 1.65 * RPX, (y1 - y0) * RPX); }
    const ends = row ? [[-11.6, -7.95], [7.95, 11.6]] : [[-11.6, -7.95]]; for (const [a, b] of ends) { x.fillStyle = '#1d2226'; x.fillRect(Z(a), Y(2.98), (b - a) * RPX, .95 * RPX); win(Z(a + .08), Y(2.92), (b - a) / 2 * RPX - 12, .83 * RPX); win(Z((a + b) / 2 + .06), Y(2.92), (b - a) / 2 * RPX - 12, .83 * RPX); }
    if (!row) { win(Z(8.4), Y(2.95), 1.1 * RPX, .85 * RPX, .12); const f = x.createLinearGradient(Z(7.4), 0, Z(9.4), 0); x.save(); x.globalCompositeOperation = 'multiply'; f.addColorStop(0, '#fff'); f.addColorStop(1, '#d23a40'); x.fillStyle = f; x.fillRect(Z(7.4), T, RA, RS); x.restore(); }
    for (const d of [-6.65, 6.65]) { const a = Z(d - .68), w = 1.36 * RPX; x.fillStyle = '#22262a'; x.fillRect(a - 4, Y(2.98), w + 8, 2.12 * RPX); x.fillStyle = '#c4b8a4'; x.fillRect(a, Y(2.94), w, 2.05 * RPX); x.fillStyle = '#5c5048'; x.fillRect(a, Y(1.16), w, .27 * RPX); x.fillStyle = '#e8c33a'; x.fillRect(a + w / 2 - 2, Y(2.8), 4, 1.7 * RPX); hall(e, a, Y(2.94), w, 2.05 * RPX); }
    x.restore();
  }
  { const [X, Yd, W, H] = RDR; x.fillStyle = '#22262a'; x.fillRect(X - 6, Yd - 6, W + 12, H + 12); for (const o of [0, 1]) { x.fillStyle = RED; x.fillRect(X + o * W / 2 + 1, Yd, W / 2 - 2, H); win(X + o * W / 2 + 9, Yd + H * .08, W / 2 - 18, H * .51, .9); } x.fillStyle = '#58c87a'; x.fillRect(X + W / 2 - 9, Yd + H * .7, 4, 7); }
  { const [X, Yf, W, H] = RFR, s = W / 2.85, cx = X + W / 2, y = h => Yf + H - h * H / 4.5; x.fillStyle = RED; x.fillRect(X - 4, Yf, W + 8, H); x.fillStyle = '#d5d8da'; x.beginPath(); x.moveTo(X, y(1.75)); x.quadraticCurveTo(cx, y(1.25), X + W, y(1.75)); x.lineTo(X + W, y(1.45)); x.quadraticCurveTo(cx, y(.95), X, y(1.45)); x.fill(); x.fillStyle = '#26292c'; x.fillRect(X - 4, y(.75), W + 8, H);
    const wsh = k => { k.beginPath(); k.moveTo(cx - 1.12 * s, y(3.5)); k.quadraticCurveTo(cx, y(3.66), cx + 1.12 * s, y(3.5)); k.lineTo(cx + 1.28 * s, y(2.25)); k.quadraticCurveTo(cx, y(1.95), cx - 1.28 * s, y(2.25)); k.closePath(); }; wsh(x); x.fillStyle = '#12171b'; x.fill(); x.save(); x.clip(); x.fillStyle = 'rgba(170,200,220,.12)'; x.beginPath(); x.moveTo(cx - 20, y(3.7)); x.lineTo(cx + 60, y(3.7)); x.lineTo(cx - 40, y(1.9)); x.lineTo(cx - 150, y(1.9)); x.fill(); x.restore(); wsh(r); r.fillStyle = 'rgb(0,16,0)'; r.fill();
    for (const k of [x, e]) { k.fillStyle = k === x ? '#0a0a0a' : '#000'; k.fillRect(cx - 95, y(3.98), 190, 34); k.fillStyle = '#ffb02e'; k.font = 'bold 27px Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('LËTZEBUERG', cx, y(3.98) + 18); }
    for (const q of [-1, 1]) { const lx = cx + q * .98 * s; x.fillStyle = '#15181b'; x.beginPath(); x.roundRect(lx - 38, y(1.72), 76, 30, 12); x.fill(); for (const k of [x, e]) { k.fillStyle = k === x ? '#eef6ff' : '#fff6e2'; k.beginPath(); k.arc(lx - q * 14, y(1.58), 11, 0, 7); k.fill(); k.fillStyle = k === x ? '#8e1a16' : '#5a0806'; k.beginPath(); k.arc(lx + q * 18, y(1.58), 9, 0, 7); k.fill(); } }
    x.fillStyle = '#111'; x.fillRect(cx - 32, y(1), 64, 34); }
  { const [X, Y, W, H] = RRF; x.fillStyle = '#8d9296'; x.fillRect(X - 6, Y, W + 12, H); x.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 9; i++) x.fillRect(X + i * W / 9, Y, 3, H); r.fillStyle = 'rgb(0,150,10)'; r.fillRect(X - 6, Y, W + 12, H); }
  x.fillStyle = '#191b1e'; x.fillRect(RDK[0] - 20, RDK[1] - 20, 40, 40); r.fillStyle = 'rgb(0,220,0)'; r.fillRect(RDK[0] - 20, RDK[1] - 20, 40, 40);
  return { map: texture(c), emissiveMap: texture(ce), roughnessMap: texture(cr, { srgb: false }) };
}
function trainCar(cab) {
  const S = new Soup(), L = TRAIN.L, row = cab ? 0 : 1, roof = (x, y, z) => uvR(RRF[0] + (z / L + .5) * RRF[2], RRF[1] + (x / 1.5 * .5 + .5) * RRF[3]); roof.dark = uvR(...RDK);
  const side = (x, y, z) => uvR(6 + (z + L / 2) * RPX, row * 376 + 2 + RS - y * RPX), front = (x, y) => uvR(RFR[0] + (x / 2.85 + .5) * RFR[2], RFR[1] + RFR[3] * (1 - y / 4.5));
  shell(S, { L, half: R_HALF, noseMax: cab ? 2.3 : 0, nose: cab ? y => y < 1.3 ? lerp(1.75, 2.3, y / 1.3) : lerp(2.3, .55, ((y - 1.3) / 3.2) ** 1.3) : null, side, front, roof });
  const O = [0, 0, 0], F = [0, 1], W = [1, 1, 1], D = { uv: roof.dark }, G = { uv: uvR(RRF[0] + 30, RRF[1] + 30) }; for (const s of cab ? [-1] : [-1, 1]) S.box(O, F, s > 0 ? L / 2 - .1 : -L / 2 - .3, s > 0 ? L / 2 + .3 : -L / 2 + .1, -.95, .95, .9, 3.9, W, D);
  if (cab) { S.box(O, F, -10.5, -6.8, -.85, .85, 4.3, 4.72, W, G); S.box(O, F, 4.6, 7.4, -.8, .8, 4.3, 4.68, W, G); }
  else { S.box(O, F, -10.8, -8.2, -.75, .75, 4.3, 4.66, W, G); for (const s of [-1, 1]) { S.bar([s * .5, 4.6, 9], [s * .15, 5.1, 7.9], .03, W, 0); S.bar([s * .15, 5.1, 7.9], [s * .12, 5.52, 9], .025, W, 0); } S.bar([-.85, 5.55, 9], [.85, 5.55, 9], .03, W, 0); S.bar([-.85, 5.55, 9.3], [.85, 5.55, 9.3], .03, W, 0); }
  for (const z of [-10.6, -8.2, 8, 10.4]) for (const s of [-1, 1]) S.box(O, F, z - .4, z + .4, s * .75 - .07, s * .75 + .07, 0, .7, W, D); const sl = []; for (const d of [-6.65, 6.65]) for (const sd of [-1, 1]) for (const lf of [-1, 1]) { // door leaves, a little proud of the body
    const v0 = S.p.length / 3, z0 = d + (lf < 0 ? -.68 : 0), ys = [.89, 1.6, 2.6, 2.94], u0 = RDR[0] + (lf < 0 ? 0 : RDR[2] / 2), v = y => RDR[1] + RDR[3] * (1 - (y - .89) / 2.05), P = (z, y) => [sd * (xAt(R_HALF, y) + .016), y, z];
    for (let i = 0; i < 3; i++) S.quad(P(z0, ys[i]), P(z0 + .68, ys[i]), P(z0 + .68, ys[i + 1]), P(z0, ys[i + 1]), [sd, 0, 0], W, [uvR(u0, v(ys[i])), uvR(u0 + RDR[2] / 2, v(ys[i])), uvR(u0 + RDR[2] / 2, v(ys[i + 1])), uvR(u0, v(ys[i + 1]))]); sl.push([v0, S.p.length / 3, lf * .62, sd]);
  }
  const g = S.geometry({ color: false, glow: false }), n = g.attributes.position.count, sa = new Float32Array(n * 2); for (const [a, b, dz, sd] of sl) for (let i = a; i < b; i++) { sa[i * 2] = dz; sa[i * 2 + 1] = sd; } g.setAttribute('fade', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('slide', new THREE.BufferAttribute(sa, 2)); g.userData.tris = S.t; return g;
}

/** All vehicle meshes. Poses are written straight into the instance matrices. */
export function buildVehicles(ctx, { trams, trains, cabins }) {
  const root = new THREE.Group(); root.name = 'rail-vehicles'; ctx.scene.add(root); const U = ctx.uniforms, res = { root, tris: 0 };
  const std = (a, key, o = {}) => dress(new THREE.MeshStandardMaterial({ ...a, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveIntensity: .1, ...o }), U, { key, snow: .55, tint: true }), tramMat = std(tramAtlas(), 'tram'), trainMat = std(trainAtlas(), 'train'); res.mats = [tramMat, trainMat];
  const inst = (g, m, n, name, shadow = true) => { const q = new THREE.InstancedMesh(g, m, n); q.name = 'rail-' + name; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.castShadow = shadow; q.receiveShadow = true; q.instanceMatrix.array.fill(0); root.add(q); res.tris += (g.userData.tris ?? 0) * n; return q; };
  const attrs = (g, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3), b = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3), d = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); d.setUsage(THREE.DynamicDrawUsage); g.setAttribute('tintA', a); g.setAttribute('tintB', b); g.setAttribute('door', d); return { a, b, d }; };
  const count = { C: 2 * trams, M: 3 * trams, B: 2 * trams }, T = res.tram = {}; for (const k of ['C', 'M', 'B']) { const g = tramSection(k), at = attrs(g, count[k]); T[k] = { mesh: inst(g, tramMat, count[k], 'tram-' + k), ...at }; }
  { const g = cabin(); res.funiDoor = attrs(g, cabins).d; res.funi = inst(g, tramMat, cabins, 'funicular'); }
  const pal = [['#e5007d', '#ffb400'], ['#0095db', '#5fd08a'], ['#7a3fc0', '#ff5aa0'], ['#e8442c', '#ffc83c'], ['#009c8c', '#c5dc3c'], ['#2448b0', '#46c8f0'], ['#f08200', '#ffe04a'], ['#5a9a28', '#f0e050']], K = new THREE.Color();
  for (let i = 0; i < trams; i++) for (const s of [0, 1]) { const [p, q] = pal[i % pal.length]; K.set(p); T.C.a.setXYZ(i * 2 + s, K.r, K.g, K.b); K.set(q); T.C.b.setXYZ(i * 2 + s, K.r, K.g, K.b); }
  const pg = pantograph(), solid = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3 }), U, { key: 'panto', snow: 0 }); res.panto = inst(pg, solid, trams, 'pantograph', false);
  { const g = trainCar(true), h = trainCar(false); res.cabDoor = attrs(g, trains * 2).d; res.carDoor = attrs(h, trains * (TRAIN.n - 2)).d; res.cab = inst(g, trainMat, trains * 2, 'train-cab'); res.car = inst(h, trainMat, trains * (TRAIN.n - 2), 'train-car'); }
  // lamps: additive points for heads and tails; soft light on the ground beside lit windows
  const [gc, gx] = canvas(64, 64), rg = gx.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.12, 'rgba(255,255,255,.5)'); rg.addColorStop(.35, 'rgba(255,255,255,.12)'); rg.addColorStop(.65, 'rgba(255,255,255,.03)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = rg; gx.fillRect(0, 0, 64, 64); const glow = texture(gc);
  const nl = (trams + trains) * 4, lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nl * 3), 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nl * 3), 3).setUsage(THREE.DynamicDrawUsage));
  res.lamps = new THREE.Points(lg, new THREE.PointsMaterial({ size: 1.7, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true })); res.lamps.frustumCulled = false; res.lamps.name = 'rail-lamps'; root.add(res.lamps);
  const pq = new THREE.PlaneGeometry(1, 1); pq.rotateX(-Math.PI / 2); res.spill = new THREE.InstancedMesh(pq, new THREE.MeshBasicMaterial({ map: glow, color: 0xffd9a0, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), trams * 2); res.spill.name = 'rail-spill'; res.spill.frustumCulled = false; res.spill.instanceMatrix.array.fill(0); root.add(res.spill);
  return res;
}
/** Instance matrix from two points on the track: the body spans them, upright, scaled by sx/sy/sz. rev turns it round. */
export function pose(arr, i, ax, ay, az, bx, by, bz, rev = 1, lift = 0, sx = 1, sy = 1, sz = 1, level = false) {
  let fx = bx - ax, fy = level ? 0 : by - ay, fz = bz - az; const l = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1, h = Math.sqrt(fx * fx + fz * fz) || 1, o = i * 16, X = fz / h, Z = -fx / h; fx /= l; fy /= l; fz /= l;
  arr[o] = X * rev * sx; arr[o + 1] = 0; arr[o + 2] = Z * rev * sx; arr[o + 4] = fy * Z * sy; arr[o + 5] = h / l * sy; arr[o + 6] = -fy * X * sy; arr[o + 8] = fx * rev * sz; arr[o + 9] = fy * rev * sz; arr[o + 10] = fz * rev * sz; arr[o + 12] = (ax + bx) / 2; arr[o + 13] = (ay + by) / 2 + lift; arr[o + 14] = (az + bz) / 2; arr[o + 15] = 1;
}
export const hide = (arr, i) => { const o = i * 16; for (let k = 0; k < 16; k++) arr[o + k] = 0; };
