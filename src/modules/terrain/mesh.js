// Terrain geometry without three.js: a quadtree of 75 x 75 quad tiles over the 2 m LiDAR grid, testable in Node.
export const Q = 75, LEVELS = 5; // leaf = 150 m at 2 m steps, each level doubles the step; level 5 would be the whole map
export const SPLIT = [0, 320, 720, 1600, 3200]; // a tile of this level splits when the camera is closer than this
const S = Q + 1, SKIRT = 4 * Q;
export const VERTS = S * S + 4 * S, INDICES = (Q * Q * 2 + SKIRT * 2) * 3;

/** Fill pos (xyz), nor (Int8 xyz0) and idx for one tile. Returns bounds and how much of it is steep. */
export function buildTile({ T, L, n, half, cell, scale }, level, cx, cz, pos, nor, idx) {
  const st = 1 << level, i0 = cx * Q * st, j0 = cz * Q * st, m = n - 1, hs = st >> 1;
  const H = (i, j) => T[(j < 0 ? 0 : j > m ? m : j) * n + (i < 0 ? 0 : i > m ? m : i)] * scale;
  let lo = 1e9, hi = -1e9, steep = 0, v = 0;
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++, v++) {
    const i = i0 + a * st, j = j0 + b * st; let h = H(i, j);
    const l = H(i - st, j), r = H(i + st, j), u = H(i, j - st), d = H(i, j + st);
    if (hs) { // coarse tiles stay under the true surface, so draped roads never sink into them
      let e = 0; const t = (x, y) => { if (x - y > e) e = x - y; };
      t((h + l) / 2, H(i - hs, j)); t((h + r) / 2, H(i + hs, j)); t((h + u) / 2, H(i, j - hs)); t((h + d) / 2, H(i, j + hs));
      t((h + H(i - st, j - st)) / 2, H(i - hs, j - hs)); t((h + H(i + st, j + st)) / 2, H(i + hs, j + hs)); t((l + d) / 2, H(i - hs, j + hs)); t((r + u) / 2, H(i + hs, j - hs));
      h -= Math.min(e, .7 * st);
    }
    if (L && i > 0 && j > 0 && i < m && j < m) { const o = j * n + i; if (L[o] === 3 && L[o - 1] === 3 && L[o + 1] === 3 && L[o - n] === 3 && L[o + n] === 3) h -= .9; } // river beds lie under the water surface
    pos[v * 3] = (i + .5) * cell - half; pos[v * 3 + 1] = h; pos[v * 3 + 2] = (j + .5) * cell - half;
    const nx = l - r, nz = u - d, ny = 2 * st * cell, k = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    nor[v * 4] = nx * k; nor[v * 4 + 1] = ny * k; nor[v * 4 + 2] = nz * k; nor[v * 4 + 3] = 0;
    if (ny * k < 100) steep++; // steeper than about 38 degrees
    if (h < lo) lo = h; if (h > hi) hi = h;
  }
  let q = 0;
  for (let b = 0; b < Q; b++) for (let a = 0; a < Q; a++) {
    const p = b * S + a, A = pos[p * 3 + 1], B = pos[p * 3 + 4], C = pos[(p + S) * 3 + 1], D = pos[(p + S) * 3 + 4];
    // pick the diagonal that lies under the bilinear surface
    if (A + D < B + C) { idx[q++] = p; idx[q++] = p + S; idx[q++] = p + S + 1; idx[q++] = p; idx[q++] = p + S + 1; idx[q++] = p + 1; }
    else { idx[q++] = p; idx[q++] = p + S; idx[q++] = p + 1; idx[q++] = p + 1; idx[q++] = p + S; idx[q++] = p + S + 1; }
  }
  const depth = 1 + st * 1.6;
  for (let e = 0; e < 4; e++) for (let a = 0; a < S; a++, v++) { // north, south, west, east
    const p = e === 0 ? a : e === 1 ? Q * S + a : e === 2 ? a * S : a * S + Q;
    pos[v * 3] = pos[p * 3]; pos[v * 3 + 1] = pos[p * 3 + 1] - depth; pos[v * 3 + 2] = pos[p * 3 + 2];
    nor[v * 4] = nor[p * 4]; nor[v * 4 + 1] = nor[p * 4 + 1]; nor[v * 4 + 2] = nor[p * 4 + 2]; nor[v * 4 + 3] = 0;
    if (a < Q) { const p2 = e < 2 ? p + 1 : p + S, w = v + 1; if (e === 0 || e === 3) { idx[q++] = p; idx[q++] = p2; idx[q++] = v; idx[q++] = p2; idx[q++] = w; idx[q++] = v; } else { idx[q++] = p; idx[q++] = v; idx[q++] = p2; idx[q++] = p2; idx[q++] = v; idx[q++] = w; } }
  }
  return { lo: lo - depth, hi, steep: steep / (S * S) };
}

/** Walk the quadtree for a camera. ready(node) says a tile can be drawn; draw and want are called with nodes {level,cx,cz}. */
export function selectTiles(nodes, x, y, z, k, ready, draw, want) {
  const visit = nd => {
    const dx = Math.max(Math.abs(x - nd.x) - nd.half, 0), dz = Math.max(Math.abs(z - nd.z) - nd.half, 0), dy = Math.max(y - nd.hi, 0);
    nd.dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (nd.level && nd.dist < SPLIT[nd.level] * k) {
      let all = true; for (const c of nd.kids) if (!ready(c)) { c.dist = nd.dist; want(c); all = false; }
      if (all) { for (const c of nd.kids) visit(c); return; }
    }
    draw(nd);
  };
  for (const nd of nodes) visit(nd);
}
export function makeTree(half, cell) {
  const make = (level, cx, cz) => { const s = Q * cell << level, nd = { level, cx, cz, half: s / 2, x: -half + (cx + .5) * s, z: -half + (cz + .5) * s, hi: 140, dist: 0, kids: null, tile: null, used: 0 }; if (level) nd.kids = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => make(level - 1, cx * 2 + a, cz * 2 + b)); return nd; };
  return [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => make(LEVELS - 1, a, b));
}

/** Smooth tileable-free value noise for the far hills. */
const hash = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const vnoise = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let a = x - i, b = z - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b; };
export const hills = (x, z) => 58 + 70 * vnoise(x / 1500 + 7.3, z / 1500 + 2.1) + 26 * vnoise(x / 520 - 3.7, z / 520 + 9.4) + 7 * vnoise(x / 170, z / 170);
