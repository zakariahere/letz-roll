// Paints the 4 x 4 bark / twig / foliage atlas on a canvas and builds mips by hand (alpha-weighted colour, no bleeding between tiles).
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { TILE } from './grow.js';
const rgb = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function bark(g, S, r, o) {
  const [R, G, B] = o.base; g.fillStyle = rgb(R, G, B); g.fillRect(0, 0, S, S);
  const wrap = (x, f) => { for (const d of [-S, 0, S]) { g.save(); g.translate(x + d, 0); f(); g.restore(); } };
  for (let i = 0; i < o.blotch; i++) { const k = (r() - .5) * o.vary, x = r() * S, y = r() * S, w = 10 + r() * 60, h = 14 + r() * 90; wrap(x, () => { g.fillStyle = rgb(R + k, G + k * (o.gk ?? 1), B + k, .22); g.beginPath(); g.ellipse(0, y, w * .5, h * .5, r() * .4, 0, 7); g.fill(); }); }
  if (o.furrow) for (let i = 0; i < o.furrow; i++) { const x = r() * S, y = r() * S, L = 40 + r() * 130, w = 2 + r() * 5, sway = (r() - .5) * 26, lite = r() < .45; wrap(x, () => { g.strokeStyle = lite ? rgb(R + 42, G + 38, B + 32, .5) : rgb(R * .32, G * .32, B * .32, .75); g.lineWidth = lite ? w * .7 : w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(sway, y + L * .3, -sway, y + L * .6, sway * .4, y + L); g.stroke(); }); }
  if (o.lent) for (let i = 0; i < o.lent; i++) { const x = r() * S, y = r() * S, w = 8 + r() * 60, h = 1 + r() * (o.lentH ?? 3); wrap(x, () => { g.fillStyle = rgb(...o.lentC, .35 + r() * .5); g.beginPath(); g.ellipse(0, y, w / 2, h, 0, 0, 7); g.fill(); }); }
  if (o.plates) for (let i = 0; i < o.plates; i++) { const x = r() * S, y = r() * S, s = 12 + r() * 38, c = o.pc[r() * o.pc.length | 0], n = 7, a0 = r() * 7, rr = Array.from({ length: n }, () => .6 + r() * .6); wrap(x, () => { g.fillStyle = rgb(...c, .8); g.beginPath(); for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.283; g.lineTo(Math.cos(a) * s * rr[k] * .8, y + Math.sin(a) * s * rr[k] * 1.3); } g.closePath(); g.fill(); g.strokeStyle = rgb(60, 50, 38, .25); g.lineWidth = 1.5; g.stroke(); }); }
}
/** Recursive twig: draws into tile coordinates, base at bottom centre, growing up. ends collects tips for leaves and buds. */
function twig(g, r, x, y, a, len, w, depth, o, ends) {
  const n = 7; let px = x, py = y, A = a; const c = o.col, l = .75 + r() * .5;
  for (let i = 0; i < n; i++) {
    A += (r() - .5) * o.wob + (o.up ?? 0) * -A * .06; const nx = px + Math.sin(A) * len / n, ny = py - Math.cos(A) * len / n, ww = Math.max(o.min, w * (1 - i / n * .6));
    g.strokeStyle = rgb(c[0] * l, c[1] * l, c[2] * l); g.lineWidth = ww; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
    g.strokeStyle = rgb(c[0] * l * 1.5 + 14, c[1] * l * 1.5 + 12, c[2] * l * 1.5 + 10, .55); g.lineWidth = ww * .35; g.beginPath(); g.moveTo(px - ww * .22, py); g.lineTo(nx - ww * .22, ny); g.stroke();
    px = nx; py = ny; if (depth && i > 0) for (const s of o.opp ? [-1, 1] : [i % 2 ? 1 : -1]) if (r() < .92) twig(g, r, px, py, A + s * (o.ang + (r() - .5) * .35), len * (o.k * (1 - i / n * .55)) * (.75 + r() * .4), ww * .62, depth - 1, o, ends);
    if (!depth && i % 3 === 1) ends.push([px, py, A + (i % 2 ? .8 : -.8)]);
  }
  ends.push([px, py, A]);
}
function leaf(g, r, x, y, a, s, c, round = .5) { const k = .7 + r() * .55; g.save(); g.translate(x, y); g.rotate(a + (r() - .5) * 1.2); g.fillStyle = rgb(c[0] * k, c[1] * k, c[2] * k); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * round, -s * .5, 0, -s); g.quadraticCurveTo(-s * round, -s * .5, 0, 0); g.fill(); g.strokeStyle = rgb(c[0] * k * .6, c[1] * k * .6, c[2] * k * .6, .7); g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s * .9); g.stroke(); g.restore(); }

const paint = {
  barkRough: (g, S, r) => bark(g, S, r, { base: [98, 86, 72], blotch: 90, vary: 50, furrow: 230 }),
  barkSmooth: (g, S, r) => bark(g, S, r, { base: [128, 124, 114], blotch: 150, vary: 46, lent: 70, lentC: [84, 80, 72], lentH: 1.6, furrow: 10 }),
  barkBirch: (g, S, r) => bark(g, S, r, { base: [214, 208, 198], blotch: 90, vary: 40, lent: 120, lentC: [48, 42, 38], lentH: 4 }),
  barkPlane: (g, S, r) => bark(g, S, r, { base: [150, 140, 112], blotch: 40, vary: 30, plates: 150, pc: [[186, 178, 146], [122, 116, 90], [142, 134, 102], [204, 196, 164], [106, 98, 78]] }),
  barkPine: (g, S, r) => bark(g, S, r, { base: [128, 100, 80], blotch: 80, vary: 60, gk: .7, plates: 90, pc: [[148, 116, 92], [108, 82, 66], [158, 126, 100]], furrow: 90 }),
  twigBeech: (g, S, r) => { const e = []; for (const a of [-.42, .4, 0]) twig(g, r, S / 2, S, a, S * (a ? .66 : .8), a ? 5 : 8, 2, { col: [97, 92, 84], wob: .3, ang: .7, k: .52, min: 1.7, up: a ? .5 : 1 }, e); },
  twigLime: (g, S, r) => { const e = []; for (const a of [-.36, .38, 0]) twig(g, r, S / 2, S, a, S * (a ? .66 : .8), a ? 5 : 8, a ? 1 : 2, { col: [106, 95, 83], wob: .18, ang: .55, k: .5, min: 1.7, opp: 1, up: 1.2 }, e); },
  twigBirch: (g, S, r) => { const e = []; for (const a of [-.3, .3, 0]) twig(g, r, S / 2, S, a, S * (a ? .68 : .8), 5, 2, { col: [88, 78, 72], wob: .22, ang: .45, k: .56, min: 1.6, up: 1.2 }, e); },
  twigRusset: (g, S, r) => { const e = []; for (const a of [-.42, .4, 0]) twig(g, r, S / 2, S, a, S * (a ? .64 : .78), a ? 5 : 8, 2, { col: [97, 90, 80], wob: .3, ang: .72, k: .52, min: 1.7, up: a ? .5 : 1 }, e); for (const [x, y, a] of e) if (r() < .36) leaf(g, r, x, y, a + (r() < .6 ? 2.4 : 0), 13 + r() * 11, [[136, 98, 64], [118, 84, 56], [152, 118, 80], [100, 76, 56]][r() * 4 | 0], .6); },
  spruce: (g, S, r) => {
    const spray = (x, y, a, L, w) => { const n = L / 2.1 | 0; for (let i = 0; i < n; i++) { const t = i / n, px = x + Math.sin(a) * L * t, py = y - Math.cos(a) * L * t; for (const s of [-1, 1]) { const b = a + s * (.75 + r() * .4), l = w * (.75 + r() * .4) * (1 - t * .35), k = .65 + r() * .7; g.strokeStyle = rgb(58 * k + 8, 84 * k + 10, 56 * k + 8); g.lineWidth = 1.7; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); g.stroke(); } } g.strokeStyle = rgb(74, 62, 46); g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * L * .9, y - Math.cos(a) * L * .9); g.stroke(); };
    for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const t = i / 13; spray(S / 2, S * (.97 - t * .8), s * (.95 - t * .35) + (r() - .5) * .15, S * .5 * (1 - t * .72) * (.85 + r() * .25), 11); if (r() < .6) spray(S / 2 + s * S * .13 * (1 - t), S * (.93 - t * .8), s * (.5 + r() * .3), S * .2 * (1 - t * .5), 10); }
    spray(S / 2, S * .99, 0, S * .93, 12);
  },
  pine: (g, S, r) => { for (let i = 0; i < 26; i++) { const a0 = (r() - .5) * 1.9, d = S * (.2 + r() * .5), x = S / 2 + Math.sin(a0) * d * .85, y = S * .9 - Math.cos(a0) * d; g.strokeStyle = rgb(88, 70, 54); g.lineWidth = 3; g.beginPath(); g.moveTo(S / 2, S); g.lineTo(x, y); g.stroke(); for (let k = 0; k < 62; k++) { const a = a0 + (r() - .5) * 3.6, l = S * (.1 + r() * .08), q = .6 + r() * .75; g.strokeStyle = rgb(84 * q, 110 * q, 78 * q); g.lineWidth = 2.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); } } },
  yew: (g, S, r) => { for (let i = 0; i < 46; i++) { const a = (r() - .5) * 2, L = S * (.4 + r() * .45), n = 34; let x = S / 2, y = S * .98, A = a * .5; for (let k = 0; k < n; k++) { A += (a - A) * .12 + (r() - .5) * .12; x += Math.sin(A) * L / n; y -= Math.cos(A) * L / n; if (k > 5) for (const s of [-1, 1]) { const q = (.6 + r() * .7) * (.6 + .6 * i / 46), l = 16 + r() * 10, b = A + s * 1.05; g.strokeStyle = rgb(66 * q, 92 * q, 50 * q); g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(b) * l, y - Math.cos(b) * l); g.stroke(); } } } },
  ivy: (g, S, r) => { for (let i = 0; i < 210; i++) { const a = r() * 7, d = Math.sqrt(r()) * S * .43, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d * 1.05, s = 17 + r() * 17, k = .5 + i / 210 * .65 + r() * .15, t = r() * 7; g.fillStyle = rgb(46 * k, 74 * k, 34 * k); g.beginPath(); for (let q = 0; q < 10; q++) { const b = t + q / 10 * 6.283, e = s * (q % 2 ? .62 : 1); g.lineTo(x + Math.cos(b) * e, y + Math.sin(b) * e); } g.fill(); g.strokeStyle = rgb(110 * k, 132 * k, 84 * k, .6); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * s * .9, y + Math.sin(t) * s * .9); g.stroke(); } },
  bracken: (g, S, r) => { for (const f of [0, 4, 1, 3, 2]) { const a = (f - 2) * .5 + (r() - .5) * .2, L = S * (f === 2 ? .92 : .5 + r() * .2), n = 34, c = [[126, 98, 68], [108, 84, 62], [142, 114, 80]][f % 3]; let x = S / 2 + (f - 2) * 9, y = S, A = a * .35; for (let k = 0; k < n; k++) { A += a * .055; const nx = x + Math.sin(A) * L / n, ny = y - Math.cos(A) * L / n; g.strokeStyle = rgb(c[0] * .7, c[1] * .7, c[2] * .7); g.lineWidth = 4 - k * .1; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; if (k > 5) for (const s of [-1, 1]) { const l = L * .2 * Math.sin((k - 4) / n * 2.6 + .5) * (k > n - 9 ? (n - k) / 9 : 1) * (.8 + r() * .35), q = .7 + r() * .5, b = A + s * 1.15; g.strokeStyle = rgb(c[0] * q, c[1] * q, c[2] * q); g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(b) * l, y - Math.cos(b) * l); g.stroke(); g.lineWidth = 2; for (let u = .2; u < 1; u += .15) for (const v of [-1, 1]) { const ux = x + Math.sin(b) * l * u, uy = y - Math.cos(b) * l * u; g.beginPath(); g.moveTo(ux, uy); g.lineTo(ux + Math.sin(b + v) * 7 * (1.2 - u), uy - Math.cos(b + v) * 7 * (1.2 - u)); g.stroke(); } } } } },
  grass: (g, S, r) => { for (let i = 0; i < 95; i++) { const x = S * (.2 + r() * .6), h = S * (.35 + r() * .6), b = (r() - .5) * S * .5, k = .6 + r() * .65, w = 5 + r() * 5, dry = r() < .28; g.fillStyle = dry ? rgb(158 * k, 138 * k, 84 * k) : rgb(104 * k, 122 * k, 62 * k); g.beginPath(); g.moveTo(x - w / 2, S); g.quadraticCurveTo(x, S - h * .6, x + b, S - h); g.quadraticCurveTo(x + w * .4, S - h * .55, x + w / 2, S); g.fill(); } },
  shrub: (g, S, r) => { const e = []; for (let i = 0; i < 7; i++) twig(g, r, S / 2 + (i - 3) * 8, S, (i - 3) * .26 + (r() - .5) * .2, S * (.62 + r() * .2), 6, 1, { col: [90, 76, 68], wob: .3, ang: .6, k: .5, min: 2.2 }, e); for (const [x, y, a] of e) if (r() < .5) leaf(g, r, x, y, a, 10 + r() * 9, r() < .55 ? [72, 80, 50] : [116, 84, 58], .7); },
};

export function buildAtlas(size = 2048) {
  const T = size / 4, cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true }), names = Object.keys(TILE);
  names.forEach((n, i) => { const [c, w] = TILE[n]; g.save(); g.beginPath(); g.rect(c * T, w * T, T, T); g.clip(); g.translate(c * T, w * T); g.scale(T / 512, T / 512); paint[n](g, 512, rng(900 + i)); g.restore(); });
  let d = new Uint8Array(g.getImageData(0, 0, size, size).data.buffer);
  for (const n of names) { // empty texels take the tile's mean colour so mips never darken
    const [c, w] = TILE[n]; let R = 0, G = 0, B = 0, N = 0; for (let y = w * T; y < (w + 1) * T; y++) for (let x = c * T; x < (c + 1) * T; x++) { const k = (y * size + x) * 4; if (d[k + 3] > 127) { R += d[k]; G += d[k + 1]; B += d[k + 2]; N++; } }
    R /= N; G /= N; B /= N; for (let y = w * T; y < (w + 1) * T; y++) for (let x = c * T; x < (c + 1) * T; x++) { const k = (y * size + x) * 4; if (d[k + 3] < 90) { d[k] = R; d[k + 1] = G; d[k + 2] = B; } }
  }
  // flip so that v grows upwards
  const flip = new Uint8Array(d.length), rowB = size * 4; for (let y = 0; y < size; y++) flip.set(d.subarray(y * rowB, (y + 1) * rowB), (size - 1 - y) * rowB); d = flip;
  const mips = [{ data: d, width: size, height: size }];
  for (let s = size / 2; s >= 1; s >>= 1) {
    const p = mips.at(-1).data, ps = s * 2, q = new Uint8Array(s * s * 4);
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const a = (y * 2 * ps + x * 2) * 4, b = a + 4, c = a + ps * 4, e = c + 4, k = (y * s + x) * 4, wa = p[a + 3] + 1, wb = p[b + 3] + 1, wc = p[c + 3] + 1, we = p[e + 3] + 1, W = wa + wb + wc + we; for (let i = 0; i < 3; i++) q[k + i] = (p[a + i] * wa + p[b + i] * wb + p[c + i] * wc + p[e + i] * we) / W; q[k + 3] = (p[a + 3] + p[b + 3] + p[c + 3] + p[e + 3] + 2) >> 2; }
    mips.push({ data: q, width: s, height: s });
  }
  const tex = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); tex.mipmaps = mips; tex.generateMipmaps = false; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4; tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
  return tex;
}
