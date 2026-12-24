// Procedural street textures: two RGBA layer stacks, colour (rgb + alpha) and surface (normal xy, roughness, height). No three.js here.
export const L = { ASPHALT: 0, SETT: 1, SLAB: 2, GRAVEL: 3, DIRT: 4, CONCRETE: 5, KERB: 6, RED: 7, PAINT: 8, SYMBOL: 9, WOOD: 10, FLAG: 11, STONE: 12, ASHLAR: 13 };
export const LAYERS = 14;
/** Metres covered by one repeat of each layer. */
export const SCALE = [4, 1.92, 2.4, 3, 4, 3, 2, 4, 2, 1, 2, 3.2, 2.4, 2.4];
export const N = 512;

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Tileable value noise image with `cells` cells across. */
function noise(cells, seed) {
  const out = new Float32Array(N * N), lat = new Float32Array(cells * cells), k = cells / N;
  for (let i = 0; i < lat.length; i++) lat[i] = hash(i % cells, i / cells | 0, seed);
  for (let y = 0; y < N; y++) { const v = y * k, j = v | 0, fy = v - j, b = fy * fy * (3 - 2 * fy), r0 = j * cells, r1 = (j + 1) % cells * cells; for (let x = 0; x < N; x++) { const u = x * k, i = u | 0, fx = u - i, a = fx * fx * (3 - 2 * fx), i1 = (i + 1) % cells; out[y * N + x] = (lat[r0 + i] * (1 - a) + lat[r0 + i1] * a) * (1 - b) + (lat[r1 + i] * (1 - a) + lat[r1 + i1] * a) * b; } }
  return out;
}
const mixN = (...parts) => { const o = new Float32Array(N * N); for (const [n, w] of parts) for (let i = 0; i < o.length; i++) o[i] += n[i] * w; return o; };
const sstep = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

export function makeTextures() {
  const color = new Uint8Array(N * N * 4 * LAYERS), surf = new Uint8Array(N * N * 4 * LAYERS);
  const n4 = noise(4, 1), n8 = noise(8, 2), n16 = noise(16, 3), n32 = noise(32, 4), n64 = noise(64, 5), n128 = noise(128, 6), n256 = noise(256, 7);
  const grit = mixN([n256, .75], [n128, .25]), big = mixN([n4, .5], [n8, .3], [n16, .2]), mid = mixN([n16, .4], [n32, .35], [n64, .25]), fine = mixN([n64, .2], [n128, .4], [n256, .4]);
  const h = new Float32Array(N * N), out = [0, 0, 0, 255, .9, 0]; // r g b a rough height
  const layer = (id, bump, f) => {
    const o = id * N * N * 4;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, p = o + i * 4; out[3] = 255; out[4] = .9; f(x, y, i, out); color[p] = out[0] < 0 ? 0 : out[0] > 255 ? 255 : out[0]; color[p + 1] = out[1] < 0 ? 0 : out[1] > 255 ? 255 : out[1]; color[p + 2] = out[2] < 0 ? 0 : out[2] > 255 ? 255 : out[2]; color[p + 3] = out[3]; surf[p + 2] = out[4] * 255; h[i] = out[5]; surf[p + 3] = Math.max(0, Math.min(255, out[5] * 255)); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = o + (y * N + x) * 4, dx = (h[y * N + (x + 1) % N] - h[y * N + (x + N - 1) % N]) * bump, dy = (h[(y + 1) % N * N + x] - h[(y + N - 1) % N * N + x]) * bump, l = 1 / Math.hypot(dx, dy, 1); surf[p] = 127.5 - dx * l * 127; surf[p + 1] = 127.5 - dy * l * 127; }
  };
  const grey = (o, v, r, g, b) => { o[0] = r * v; o[1] = g * v; o[2] = b * v; };
  // a cell pattern: rows of blocks, each row shifted; returns distance to the joint (px), and a per-block random
  const cell = { d: 0, r: 0, r2: 0 };
  const blocks = (x, y, w, hh, seed, wob = 0, shift = .5) => { const row = Math.floor(y / hh), rows = N / hh; let sx = x + (((row % 2) * shift + (wob ? hash(row, 7, seed) * .3 : 0)) * w); sx = (sx + N) % N; const c = Math.floor(sx / w), fx = sx - c * w, fy = y - row * hh; const g = wob ? wob * (hash(c, row % rows, seed + 1) - .5) : 0; cell.d = Math.min(fx + g, w - fx + g, fy + g, hh - fy + g); cell.r = hash(c, row % rows, seed + 2); cell.r2 = hash(c, row % rows, seed + 3); };
  const asphalt = (r, g, b) => (x, y, i, o) => { const s = n256[i], ch = s > .8 ? 1 : 0, v = .85 + big[i] * .14 + (grit[i] - .5) * .3 + ch * .08; grey(o, v, r, g, b); o[4] = .93 - ch * .1; o[5] = .35 + grit[i] * .5 + ch * .1; };
  layer(L.ASPHALT, 1.1, asphalt(116, 113, 109)); layer(L.RED, 1.5, asphalt(132, 92, 78));
  layer(L.SETT, 5, (x, y, i, o) => { const px = x + (n32[i] - .5) * 5, py = (y + (n32[(i + 9000) % h.length] - .5) * 5 + N) % N; blocks((px + N) % N, py, 512 / 16, 512 / 20, 11, 1.6); const t = sstep(1, 5, cell.d), v = .74 + cell.r * .38 + (fine[i] - .5) * .3; const w = cell.r2; o[0] = (134 + w * 14) * v * t + 62 * (1 - t); o[1] = (127 + w * 4) * v * t + 57 * (1 - t); o[2] = (120 - w * 6) * v * t + 50 * (1 - t); o[4] = .95 - t * .3 - cell.r * .1; o[5] = t * (.62 + cell.r * .2) + fine[i] * .14; });
  layer(L.SLAB, 3, (x, y, i, o) => { blocks(x, y, 512 / 4, 512 / 8, 21); const t = sstep(.6, 2.2, cell.d), v = .86 + cell.r * .16 + (fine[i] - .5) * .16 + (mid[i] - .5) * .16; o[0] = 176 * v * t + 96 * (1 - t); o[1] = 168 * v * t + 90 * (1 - t); o[2] = 156 * v * t + 82 * (1 - t); o[4] = .84; o[5] = t * (.6 + cell.r * .1) + fine[i] * .1; });
  layer(L.FLAG, 3, (x, y, i, o) => { blocks(x, y, 512 / 8, 512 / 8, 23, .4, 0); const alt = (Math.floor(x / 64) + Math.floor(y / 64)) & 1, t = sstep(.5, 2, cell.d), v = .85 + cell.r * .14 + (fine[i] - .5) * .2 + (big[i] - .5) * .12 + alt * .05; o[0] = 186 * v * t + 100 * (1 - t); o[1] = 171 * v * t + 92 * (1 - t); o[2] = 148 * v * t + 80 * (1 - t); o[4] = .78; o[5] = t * (.6 + cell.r * .12) + fine[i] * .1; });
  layer(L.GRAVEL, 4, (x, y, i, o) => { const v = .78 + big[i] * .2 + (fine[i] - .5) * .75; grey(o, v, 172, 156, 130); o[4] = .97; o[5] = fine[i]; });
  layer(L.DIRT, 4, (x, y, i, o) => { const v = .7 + mid[i] * .4 + (fine[i] - .5) * .4, g = sstep(.55, .75, mid[i]); o[0] = (122 * (1 - g) + 98 * g) * v; o[1] = (102 * (1 - g) + 104 * g) * v; o[2] = (76 * (1 - g) + 62 * g) * v; o[4] = .98; o[5] = mid[i] * .6 + fine[i] * .4; });
  layer(L.CONCRETE, 1.6, (x, y, i, o) => { const v = .86 + big[i] * .2 + (fine[i] - .5) * .2, e = Math.min(x, N - x, y, N - y), t = sstep(.5, 2.5, e); grey(o, v * (.6 + .4 * t), 162, 159, 152); o[4] = .9; o[5] = .5 * t + fine[i] * .2; });
  layer(L.KERB, 2, (x, y, i, o) => { const e = Math.min(y % 256, 256 - y % 256), t = sstep(.8, 3, e), v = .85 + hash(y >> 8, 3, 5) * .1 + (fine[i] - .5) * .36; grey(o, v * (.45 + .55 * t), 186, 183, 176); o[4] = .82; o[5] = .6 * t + fine[i] * .2; });
  layer(L.PAINT, 1, (x, y, i, o) => { const wear = mid[i] * .6 + fine[i] * .4; grey(o, .95 + (fine[i] - .5) * .1, 234, 234, 228); o[3] = 255 * (1 - sstep(.6, .74, wear) * .75); o[4] = .6; o[5] = .5 + fine[i] * .2; });
  layer(L.WOOD, 2, (x, y, i, o) => { const b = y >> 6, e = Math.min(y & 63, 64 - (y & 63)), t = sstep(1, 4, e), g = n256[(y * N + (x >> 4)) % h.length], v = .75 + hash(b, 1, 9) * .25 + (g - .5) * .35; grey(o, v * (.35 + .65 * t), 138, 112, 84); o[4] = .85; o[5] = .7 * t + g * .15; });
  layer(L.STONE, 3, (x, y, i, o) => { const v = .88 + mid[i] * .14 + (fine[i] - .5) * .16; grey(o, v, 176, 166, 148); o[4] = .88; o[5] = .4 * mid[i] + .4 * fine[i]; });
  layer(L.ASHLAR, 4, (x, y, i, o) => { blocks(x, y, 512 / 4, 512 / 8, 31, .8); const t = sstep(1, 4.5, cell.d), v = .8 + cell.r * .24 + (fine[i] - .5) * .2 + (mid[i] - .5) * .25; o[0] = 188 * v * t + 104 * (1 - t); o[1] = (162 + cell.r2 * 8) * v * t + 92 * (1 - t); o[2] = (122 + cell.r2 * 14) * v * t + 74 * (1 - t); o[4] = .9; o[5] = t * (.6 + cell.r * .2) + fine[i] * .2; });
  symbols(color, surf, fine);
  return { color, surf };
}
/** Atlas, 2 × 2 cells: bicycle, BUS, arrow ahead, spare. v grows in the direction of travel. */
function symbols(color, surf, fine) {
  const o = L.SYMBOL * N * N * 4, M = N / 2, seg = (x, y, a, b, c, d) => { const dx = c - a, dy = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a - dx * t, y - b - dy * t); };
  const bike = (x, y) => { // unit square; wheels left and right
    let d = Math.min(Math.abs(Math.hypot(x - .24, y - .34) - .155), Math.abs(Math.hypot(x - .76, y - .34) - .155)); const S = [[.24, .34, .38, .58], [.38, .58, .64, .58], [.64, .58, .47, .34], [.47, .34, .24, .34], [.47, .34, .36, .65], [.76, .34, .62, .68], [.62, .68, .74, .7], [.29, .655, .43, .655]]; for (const s of S) d = Math.min(d, seg(x, y, ...s)); return d - .024; };
  const glyph = { B: [[.05, 0, .05, 1], [.05, 1, .2, 1], [.2, 1, .25, .76], [.25, .76, .18, .54], [.05, .54, .18, .54], [.18, .54, .26, .28], [.26, .28, .2, 0], [.05, 0, .2, 0]], U: [[.38, 1, .38, .15], [.38, .15, .48, 0], [.48, 0, .58, .15], [.58, .15, .58, 1]], S: [[.94, .9, .82, 1], [.82, 1, .74, .8], [.74, .8, .92, .3], [.92, .3, .84, 0], [.84, 0, .72, .1]] }, G = Object.values(glyph).flat();
  const bus = (x, y) => { let d = 9; for (const s of G) d = Math.min(d, seg(x, y, .04 + s[0] * .92, .1 + s[1] * .8, .04 + s[2] * .92, .1 + s[3] * .8)); return d - .035; };
  const arrow = (x, y) => Math.min(seg(x, y, .5, .05, .5, .6) - .05, y > .55 && y < .95 && Math.abs(x - .5) < (.95 - y) * .55 ? -.02 : 1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const cx = x / M | 0, cy = y / M | 0, u = (x % M) / M, v = (y % M) / M, d = cy ? (cx ? 1 : arrow(u, v)) : cx ? bus(u, v) : bike(u, v), i = y * N + x, p = o + i * 4; color[p] = color[p + 1] = color[p + 2] = 232; color[p + 3] = 255 * (1 - sstep(-.004, .006, d)) * (fine[i] > .68 ? .5 : 1); surf[p] = surf[p + 1] = 127; surf[p + 2] = 160; surf[p + 3] = 140; }
}
