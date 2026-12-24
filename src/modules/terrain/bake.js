// Data maps baked once from the world: colour (far view), surface normal, and a soft map of occlusion, density and lamp light.
import { rng } from '../../core/util.js';
/** Mean colour per landcover class (sRGB). The shader varies around these, so near and far always agree. */
export const BASE = [0xa59c88, 0x636d40, 0x4d4630, 0x47402f, 0x55565a, 0x9d9a93, 0x857b70, 0xa58c66, 0x74603f, 0x54743e, 0x716860, 0x5b5a38, 0x917a5a, 0x98948c];
const CAR = /^((motorway|trunk|primary|secondary|tertiary)(_link)?|unclassified|residential|living_street|service)$/, SETT = /^(sett|cobblestone|paving_stones|unhewn_cobblestone)$/, WAY = /^(path|track|footway|steps|cycleway|bridleway|pedestrian)$/, LIT = /^(primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|trunk)/;

export async function bake(world, breathe) {
  const { n, half, cell, terrainScale: sc } = world.meta, T = world.terrain, L = world.landcover.slice(), N2 = n * n;
  // carriageways as a distance field (0.5 at the kerb, 1 m = 0.25), so road edges are straight instead of following 2 m cells
  const cov = new Uint8Array(N2);
  for (const r of world.roads) {
    if (!CAR.test(r.k) || r.bridge || r.tunnel || r.area || SETT.test(r.surface ?? '')) continue; const p = r.p, hw = r.w / 2;
    for (let q = 0; q + 5 < p.length; q += 3) {
      const x0 = p[q], z0 = p[q + 2], dx = p[q + 3] - x0, dz = p[q + 5] - z0, ll = dx * dx + dz * dz || 1, e = hw + 2, lo = v => Math.max(0, Math.floor((v - e + half) / cell)), hi = v => Math.min(n - 1, Math.floor((v + e + half) / cell));
      for (let j = lo(Math.min(z0, z0 + dz)), J = hi(Math.max(z0, z0 + dz)); j <= J; j++) for (let i = lo(Math.min(x0, x0 + dx)), I = hi(Math.max(x0, x0 + dx)); i <= I; i++) {
        const x = (i + .5) * cell - half - x0, z = (j + .5) * cell - half - z0; let t = (x * dx + z * dz) / ll; t = t < 0 ? 0 : t > 1 ? 1 : t; const c = (hw - Math.sqrt((x - dx * t) ** 2 + (z - dz * t) ** 2)) * 63.75 + 127.5, o = j * n + i; if (c > cov[o]) cov[o] = c > 255 ? 255 : c;
      }
    }
  }
  await breathe();
  for (let o = 0; o < N2; o++) if (cov[o]) { if (L[o] === 13 || L[o] === 6) cov[o] = 0; else if (L[o] === 4) L[o] = 5; } else if (L[o] === 4) cov[o] = 0;
  // slivers of kerb left between two lanes become road
  for (let pass = 0; pass < 2; pass++) for (let j = 1; j < n - 1; j++) for (let i = j * n + 1, e = i + n - 2; i < e; i++) if (cov[i] < 128 && (L[i] === 5 || L[i] === 0)) { const R = o => cov[o] > 127 ? 1 : 0, q = R(i - 1) + R(i + 1), v = R(i - n) + R(i + n), d = R(i - n - 1) + R(i - n + 1) + R(i + n - 1) + R(i + n + 1); if (q + v + d >= 6 || q === 2 && d >= 2 || v === 2 && d >= 2) cov[i] = 200; }
  await breathe();
  // nobody paves an embankment: hard cover on a steep bank away from the streets is a classification slip, so let it grow over
  for (let j = 1; j < n - 1; j++) for (let o = j * n + 1, e = o + n - 2; o < e; o++) if ((L[o] === 4 || L[o] === 5) && cov[o] < 40) { const x = T[o - 1] - T[o + 1], z = T[o - n] - T[o + n], lim = (L[o] === 4 ? .36 : .6) * 2 * cell / sc; if (x * x + z * z > lim * lim) L[o] = 1; }
  // narrow ways fall between 2 m cells: trace them as unbroken lines over soft ground
  for (const r of world.roads) if (WAY.test(r.k) && !r.bridge && !r.tunnel && !r.area) {
    const k = r.k === 'path' || r.k === 'track' || r.k === 'bridleway' ? 12 : /sett|cobble|paving/.test(r.surface ?? '') ? 6 : /dirt|gravel|ground|earth|compacted|unpaved/.test(r.surface ?? '') ? 12 : 5, p = r.p;
    for (let i = 0; i + 5 < p.length; i += 3) { const u = (p[i] + half) / cell, v = (p[i + 2] + half) / cell, du = (p[i + 3] - p[i]) / cell, dv = (p[i + 5] - p[i + 2]) / cell, m = Math.ceil(Math.hypot(du, dv) * 2.5) || 1; for (let q = 0; q <= m; q++) { const a = Math.floor(u + du * q / m), b = Math.floor(v + dv * q / m); if (a < 0 || b < 0 || a >= n || b >= n) continue; const o = b * n + a, g = L[o]; if (g < 3 || g === 7 || g === 8 || g === 11) L[o] = k; } }
  }
  await breathe(); const lut = new Uint32Array(256).fill(0xff000000); BASE.forEach((h, k) => { lut[k] = ((k === 2 ? 255 : 0) << 24 | (h & 255) << 16 | (h & 0xff00) | h >> 16) >>> 0; });
  const col = new Uint32Array(N2); const [ar, ag, ab] = [BASE[4] >> 16, BASE[4] >> 8 & 255, BASE[4] & 255];
  for (let i = 0; i < N2; i++) { const c = lut[L[i]]; let t = (cov[i] - 63.75) / 127.5; if (t <= 0) { col[i] = c; continue; } if (t > 1) t = 1; const u = 1 - t; col[i] = ((c >>> 24) * u << 24 | (c >> 16 & 255) * u + ab * t << 16 | (c >> 8 & 255) * u + ag * t << 8 | (c & 255) * u + ar * t) >>> 0; }
  await breathe();
  const nor = new Uint8Array(N2 * 4), k8 = 8 * cell / sc;
  for (let j = 0; j < n; j++) {
    const a = (j ? j - 1 : 0) * n, b = j * n, c = (j < n - 1 ? j + 1 : j) * n;
    for (let i = 0; i < n; i++) { // Sobel: a little smoother than the raw facets
      const l = i ? i - 1 : 0, r = i < n - 1 ? i + 1 : i, nw = T[a + l], ne = T[a + r], sw = T[c + l], se = T[c + r];
      const x = nw + 2 * T[b + l] + sw - ne - 2 * T[b + r] - se, z = nw + 2 * T[a + i] + ne - sw - 2 * T[c + i] - se, q = 127 / Math.sqrt(x * x + z * z + k8 * k8);
      const o = (b + i) * 4; nor[o] = 128.5 + x * q; nor[o + 1] = 128.5 + z * q; nor[o + 2] = cov[b + i]; nor[o + 3] = 255;
    }
    if (!(j & 63)) await breathe();
  }
  // soft maps on a 4 m grid
  const m = n >> 1, M = m * m, h = new Float32Array(M), bl = new Float32Array(M), tmp = new Float32Array(M);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const p = 2 * j * n + 2 * i; h[j * m + i] = (T[p] + T[p + 1] + T[p + n] + T[p + n + 1]) * sc / 4; bl[j * m + i] = ((L[p] === 13) + (L[p + 1] === 13) + (L[p + n] === 13) + (L[p + n + 1] === 13)) / 4; }
  const blur = async (src, r) => { // separable box blur, clamped edges
    const out = new Float32Array(M), w = 1 / (2 * r + 1), cl = i => i < 0 ? 0 : i >= m ? m - 1 : i;
    for (let j = 0; j < m; j++) { const o = j * m; let s = 0; for (let i = -r; i <= r; i++) s += src[o + cl(i)]; for (let i = 0; i < m; i++) { tmp[o + i] = s * w; s += src[o + cl(i + r + 1)] - src[o + cl(i - r)]; } }
    await breathe(); const sum = new Float32Array(m); for (let j = -r; j <= r; j++) { const o = cl(j) * m; for (let i = 0; i < m; i++) sum[i] += tmp[o + i]; }
    for (let j = 0; j < m; j++) { const o = j * m, p = cl(j + r + 1) * m, q = cl(j - r) * m; for (let i = 0; i < m; i++) { out[o + i] = sum[i] * w; sum[i] += tmp[p + i] - tmp[q + i]; } }
    await breathe(); return out;
  };
  const h1 = await blur(h, 3), h2 = await blur(h, 9), h3 = await blur(h2, 22), wall = await blur(bl, 1), dens = await blur(await blur(bl, 9), 9);
  const lamp = new Float32Array(M);
  for (const r of world.roads) {
    if (!LIT.test(r.k) || r.tunnel || r.bridge) continue; const p = r.p, R = rng(r.i); let at = 8 + R() * 14;
    for (let i = 0; i + 5 < p.length; i += 3) {
      const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], len = Math.hypot(dx, dz);
      for (; at < len; at += 27) { const u = (p[i] + dx * at / len + half) / 4 - .5, v = (p[i + 2] + dz * at / len + half) / 4 - .5, a = Math.round(u), b = Math.round(v); for (let y = Math.max(0, b - 5); y <= Math.min(m - 1, b + 5); y++) for (let x = Math.max(0, a - 5); x <= Math.min(m - 1, a + 5); x++) { const d = ((x - u) ** 2 + (y - v) ** 2) / 22; if (d < 1) lamp[y * m + x] += (1 - d) ** 2 * .62; } }
      at -= len;
    }
  }
  await breathe();
  const aux = new Uint8Array(M * 4), c1 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  for (let i = 0; i < M; i++) {
    const o = c1((h1[i] - h[i]) / 9) * .5 + c1((h2[i] - h[i]) / 26) * .55 + c1((h3[i] - h[i]) / 75) * .45;
    aux[i * 4] = 255 * c1(1 - o) * (1 - .38 * c1(wall[i] * 1.5)); aux[i * 4 + 1] = 255 * c1(dens[i] * 1.8); aux[i * 4 + 2] = 255 * c1(lamp[i]); aux[i * 4 + 3] = 255 * c1(.5 + (h[i] - h2[i]) / 24);
  }
  return { land: L, col: new Uint8Array(col.buffer), nor, aux, m };
}

/** 512 px tileable noise: R soft fbm, G finer fbm, B cell bumps (pebbles, leaves), A grain. */
export async function noiseTexture(breathe, s = 512) {
  const d = new Uint8Array(s * s * 4), R = rng(4801);
  const fbm = async (first, oct, ch) => {
    const f = new Float32Array(s * s); let amp = 1;
    for (let o = 0, g = first; o < oct; o++, g *= 2, amp *= .55) {
      const grid = Float32Array.from({ length: g * g }, R), xs = Array.from({ length: s }, (_, i) => { const u = i * g / s, a = u | 0; let t = u - a; t = t * t * t * (t * (t * 6 - 15) + 10); return [a, (a + 1) % g, t]; });
      for (let y = 0; y < s; y++) { const [a, b, t] = xs[y], A = a * g, B = b * g; for (let x = 0; x < s; x++) { const [c, e, q] = xs[x], u = grid[A + c] + (grid[A + e] - grid[A + c]) * q, v = grid[B + c] + (grid[B + e] - grid[B + c]) * q; f[y * s + x] += amp * (u + (v - u) * t); } }
      await breathe();
    }
    let lo = 1e9, hi = -1e9; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < f.length; i++) d[i * 4 + ch] = 255 * (f[i] - lo) / (hi - lo);
  };
  await fbm(4, 6, 0); await fbm(16, 5, 1);
  const g = 40, px = Float32Array.from({ length: g * g * 3 }, R);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const u = x * g / s, v = y * g / s, a = u | 0, b = v | 0; let d1 = 9, d2 = 9, id = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((b + j + g) % g * g + (a + i + g) % g) * 3, e = (a + i + px[k] - u) ** 2 + (b + j + px[k + 1] - v) ** 2; if (e < d1) { d2 = d1; d1 = e; id = px[k + 2]; } else if (e < d2) d2 = e; }
    d[(y * s + x) * 4 + 2] = 255 * Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 1.5) * (.55 + .45 * id); d[(y * s + x) * 4 + 3] = 255 * (.5 + (R() + R() - 1) * .5);
  }
  await breathe();
  // near detail: RG slope of the fine fbm, B overlapping leaves, A grass blades
  const e = new Uint8Array(s * s * 4), w = s - 1;
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const o = (y * s + x) * 4, G = (i, j) => d[((j & w) * s + (i & w)) * 4 + 1]; e[o] = Math.max(0, Math.min(255, 128 + (G(x + 2, y) - G(x - 2, y)) * 3.2)); e[o + 1] = Math.max(0, Math.min(255, 128 + (G(x, y + 2) - G(x, y - 2)) * 3.2)); }
  const stamp = (count, ch, len, wid, lo) => { for (let k = 0; k < count; k++) {
    const cx = R() * s, cy = R() * s, an = R() * 6.283, L = len * (.7 + .6 * R()), W = wid * (.7 + .6 * R()), ca = Math.cos(an), sa = Math.sin(an), sh = lo + (1 - lo) * R(), B = Math.ceil(L);
    for (let y = -B; y <= B; y++) for (let x = -B; x <= B; x++) { const u = (x * ca + y * sa) / L, v = (y * ca - x * sa) / W, q = Math.abs(v) + u * u; if (q < 1) e[(((cy + y) & w) * s + ((cx + x) & w)) * 4 + ch] = 255 * sh * (.72 + .28 * (1 - q)) * (Math.abs(v) < .12 ? .86 : 1); }
  } };
  stamp(2600, 2, 15, 8, .12); await breathe(); stamp(9000, 3, 11, 1.6, .2); await breathe();
  return { data: d, detail: e, size: s };
}
