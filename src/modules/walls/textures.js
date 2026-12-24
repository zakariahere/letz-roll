// Painted texture layers: rgb = colour (sRGB), a = height for the bump (stone) or coverage (fences). All tile.
import * as THREE from 'three';
import { rng, clamp } from '../../core/util.js';
export const N = 512, TILE = 4; // pixels, metres
export const LAYER = { ashlar: 0, rubble: 1, concrete: 2, rock: 3, leaf: 4, turf: 5 }, FENCE = { iron: 0, mesh: 1, wood: 2 };

function noise(cells, seed) { // tiling value noise, 0..1
  const r = rng(seed), g = Float32Array.from({ length: cells * cells }, r);
  return (x, y) => { x = x / N * cells; y = y / N * cells; const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i0 = (i % cells + cells) % cells, i1 = (i0 + 1) % cells, j0 = ((j % cells + cells) % cells) * cells, j1 = (j0 + cells) % (cells * cells); return (g[j0 + i0] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i0] * (1 - a) + g[j1 + i1] * a) * b; };
}
const BEDS = [58, 141, 190, 297, 351, 455];
const px = m => m / TILE * N;
/** Courses of blocks: returns per-pixel lookup of {edge distance in px, tone}. */
function blocks(seed, heights, lmin, lmax, wobble) {
  const r = rng(seed), rows = []; let y = 0, sum = heights.reduce((a, b) => a + b, 0);
  for (const h of heights) { const hp = h / sum * N, cuts = []; let x = r() * px(lmax); while (x < N) { cuts.push(x); x += px(lmin + r() * (lmax - lmin)); } if (N - cuts.at(-1) + cuts[0] < px(lmin * .6)) cuts.pop(); rows.push({ y0: y, y1: y + hp, cuts, tone: cuts.map(() => [r(), r(), r()]) }); y += hp; }
  const wx = noise(32, seed + 5), wy = noise(32, seed + 6);
  return (x, y) => { const X = (x + (wx(x, y) - .5) * wobble + N) % N, Y = (y + (wy(x, y) - .5) * wobble + N) % N; const row = rows.find(q => Y < q.y1) ?? rows.at(-1); let i = row.cuts.length - 1; while (i >= 0 && row.cuts[i] > X) i--; const k = i < 0 ? row.cuts.length - 1 : i, a = i < 0 ? row.cuts[k] - N : row.cuts[k], b = row.cuts[k + 1] ?? row.cuts[0] + N; const dx = Math.min(X - a, b - X), dy = Math.min(Y - row.y0, row.y1 - Y); return { d: Math.min(dx, dy), tone: row.tone[k] }; };
}
export function paintStone() {
  const D = new Uint8Array(N * N * 4 * 6), fine = noise(256, 1), mid = noise(64, 2), big = noise(8, 3), low = noise(16, 4), streakN = noise(128, 9);
  const put = (l, x, y, r, g, b, h) => { const o = (l * N * N + y * N + x) * 4; D[o] = clamp(r, 0, 255); D[o + 1] = clamp(g, 0, 255); D[o + 2] = clamp(b, 0, 255); D[o + 3] = clamp(h * 255, 0, 255); };
  const ash = blocks(11, [.5, .44, .56, .48, .52, .46, .54, .5], .65, 1.35, 3), rub = blocks(23, [.24, .3, .2, .28, .33, .22, .26, .3, .21, .31, .25, .29, .23, .32, .26], .22, .62, 11);
  const fis2 = noise(48, 32);
  // leaves: scattered little ellipses, later ones on top
  const leaf = new Float32Array(N * N).fill(0), tone = new Float32Array(N * N); { const r = rng(77); for (let k = 0; k < 9000; k++) { const cx = r() * N, cy = r() * N, a = r() * 3.14, L = 5 + r() * 5, W = L * .5, t = r(), z = .25 + k / 9000 * .7, ca = Math.cos(a), sa = Math.sin(a); for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const u = (i * ca + j * sa) / L, v = (j * ca - i * sa) / W, e = u * u + v * v; if (e < 1) { const o = ((cy + j + N) % N | 0) * N + ((cx + i + N) % N | 0); leaf[o] = z * (1 - e * .35); tone[o] = t; } } } }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = fine(x, y), m = mid(x, y), b = big(x, y), w = low(x, y), grain = (f - .5) * 26 + (m - .5) * 26;
    { const { d, tone: t } = ash(x, y), j = clamp((d - 1.2) / 3.5, 0, 1), k = .9 + t[0] * .15, warm = (t[1] - .5) * .7; const pit = m > .78 ? (m - .78) * 2.4 : 0; put(0, x, y, ((206 + warm * 22) * k + grain) * (.7 + .3 * j) + 6, ((187 + warm * 6) * k + grain) * (.68 + .32 * j) + 4, ((152 - warm * 14) * k + grain) * (.65 + .35 * j), .18 + j * (.5 + t[2] * .16) + (f - .5) * .1 - pit * .5); }
    { const { d, tone: t } = rub(x, y), j = clamp((d - 1) / 5, 0, 1), k = .8 + t[0] * .26, warm = (t[1] - .4) * .7; put(1, x, y, ((182 + warm * 40) * k + grain) * j + 128 * (1 - j), ((160 + warm * 14) * k + grain) * j + 116 * (1 - j), ((128 - warm * 12) * k + grain) * j + 98 * (1 - j), .15 + Math.sqrt(j) * (.42 + t[2] * .25) + (m - .5) * .18); }
    { const board = y % 64, seam = board < 2 || x % 256 < 2 ? 1 : 0, st = streakN(x, y * .06), hole = Math.hypot(x % 128 - 64, y % 128 - 64) < 3 ? 1 : 0, c = 158 + (b - .5) * 22 + (w - .5) * 14 + (f - .5) * 14 - st * 14 - seam * 26 - hole * 60; put(2, x, y, c + 3, c, c - 7, .6 - seam * .25 - hole * .5 + (f - .5) * .06); }
    { const wv = (w - .5) * 26 + (m - .5) * 9, Y = y + wv, bd = BEDS.reduce((q, v) => Math.min(q, Math.abs(((Y - v + N * 1.5) % N) - N / 2)), 99), line = clamp(1 - bd / 4, 0, 1), band = BEDS.findIndex(v => ((Y + N) % N) < v), joint = Math.abs(fis2(x, y * .22 + band * 90) - .5) < .02 && m > .3 ? 1 : 0, c = (.86 + ((band + 7) % 3) * .07) * (.93 + b * .12) - line * .34 - joint * .2 + (m > .74 ? -.1 : 0); put(3, x, y, 212 * c + grain * .8, 183 * c + grain * .8, 137 * c + grain * .7, .6 + (w - .5) * .3 + (m - .5) * .32 + (f - .5) * .16 - line * .4 - joint * .35); }
    { const o = y * N + x, h = leaf[o], t = tone[o], s = .25 + h * .9; put(4, x, y, (62 + t * 40) * s, (100 + t * 40) * s, (46 + t * 18) * s, h); }
    { const t = fine(x * 2, y), c = .55 + t * .22 + (m - .5) * .3; put(5, x, y, (98 + b * 34) * c, (112 + b * 14) * c, (52 + w * 14) * c, t); }
  }
  return array(D, 6);
}
export function paintFences() {
  const D = new Uint8Array(N * N * 4 * 3), f = noise(128, 5), g = noise(16, 8), r = rng(5), planks = Array.from({ length: 32 }, r);
  // one tile is 2 m wide and exactly one fence high; v = 0 at the foot
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = y / N, put = (l, c, a) => { const o = (l * N * N + y * N + x) * 4; D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2]; D[o + 3] = a ? 255 : 0; };
    const bar = Math.abs(x % 32 - 16), tip = clamp((v - .93) / .07, 0, 1); put(0, [34, 38, 40].map(c => c + f(x, y) * 14), bar < 3 * (1 - tip) || (v > .86 && v < .9) || (v > .7 && v < .725) || (v > .1 && v < .14));
    put(1, [44, 74, 56].map(c => c + f(x, y) * 16), x % 16 < 3 || y % 32 < 5 || v > .97);
    const p = x >> 5, e = x % 32, dark = .72 + planks[p % 16] * .4, c = dark * (.85 + g(x * 3, y * .4) * .3 - (e < 2 || e > 26 ? .25 : 0)); put(2, [122 * c, 92 * c, 64 * c], e < 28 && v < .95 + planks[p % 16] * .05);
  }
  return array(D, 3);
}
function array(D, layers) { const t = new THREE.DataArrayTexture(D, N, N, layers); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
