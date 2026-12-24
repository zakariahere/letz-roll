// Plain houses under the big bridges, rebuilt with believable heights (see bridges.claims.js). Pure data, no three.js.
import { L, rgb } from './kit.js';
const WALLS = [0xe6d9bd, 0xd9c8a6, 0xe9e2d2, 0xd8b99a].map(rgb), SLATE = rgb(0x3b4048), FRAME = rgb(0xe9e6de), GLASS = rgb(0x2b3640), PLINTH = rgb(0xa08e70);
/** Corrects the wrong heights in place (only for claimed ids), so collision lets riders cross the deck above. */
export function fixHeights(b) { const lv = parseInt(b.t?.['building:levels']) || (b.a > 200 ? 3 : 2); b.e = b.g + lv * 3 + .4; b.r = b.e + Math.min(3.2, Math.sqrt(b.a) * .3); return lv; }
export function house(b, bin) {
  const lv = fixHeights(b), p = []; for (let i = 0; i < b.p.length; i += 2) p.push([b.p[i], b.p[i + 1]]); const n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cz = p.reduce((a, q) => a + q[1], 0) / n, wall = { l: L.concrete, c: WALLS[b.i % 4] };
  let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += p[i][0] * p[j][1] - p[j][0] * p[i][1]; } const sg = Math.sign(area) || 1;
  for (let i = 0; i < n; i++) {
    const a = p[i], c = p[(i + 1) % n], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); if (l < .05) continue; const o = [dz / l * sg, 0, -dx / l * sg], P = (t, y, e = 0) => [a[0] + dx / l * t + o[0] * e, y, a[1] + dz / l * t + o[2] * e];
    const face = (t0, t1, y0, y1, e, m) => bin.quad(P(t0, y0, e), P(t1, y0, e), P(t1, y1, e), P(t0, y1, e), o, [[t0, y0], [t1, y0], [t1, y1], [t0, y1]], m);
    face(0, l, b.b - .6, b.e, 0, wall); face(0, l, b.b - .6, b.g + .7, .05, { l: L.ashlar, c: PLINTH }); face(-.1, l + .1, b.e - .25, b.e, .12, { l: L.smooth, c: FRAME });
    const k = Math.floor(l / 2.7); for (let f = 0; f < lv; f++) for (let j = 0; j < k; j++) { const t = l * (j + .5) / k, y = b.g + 1 + f * 3, on = (b.i * 7 + i * 13 + f * 5 + j * 3) % 5 < 2; if (y + 1.5 > b.e - .3) continue; face(t - .62, t + .62, y - .1, y + 1.6, .03, { l: L.smooth, c: FRAME }); face(t - .5, t + .5, y, y + 1.5, .05, { l: L.smooth, c: on ? rgb(0xd8b070).map(v => v * .5) : GLASS, g: on ? 1 : 0 }); }
    const q = .42, r0 = [a[0] + (cx - a[0]) * q, b.r, a[1] + (cz - a[1]) * q], r1 = [c[0] + (cx - c[0]) * q, b.r, c[1] + (cz - c[1]) * q], e0 = [a[0] - (cx - a[0]) * .04, b.e - .06, a[1] - (cz - a[1]) * .04], e1 = [c[0] - (cx - c[0]) * .04, b.e - .06, c[1] - (cz - c[1]) * .04];
    bin.quad(e0, e1, r1, r0, [o[0], 1.5, o[2]], [[0, 0], [l, 0], [l * .6, 4], [l * .4, 4]], { l: L.slabs, c: SLATE }); bin.quad(r0, r1, [cx, b.r, cz], [cx, b.r, cz], [0, 1, 0], [[r0[0], r0[2]], [r1[0], r1[2]], [cx, cz], [cx, cz]], { l: L.slabs, c: SLATE });
  }
}
