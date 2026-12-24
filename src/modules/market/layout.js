// Where everything on the Christmas market stands. Pure data, no three.js, so Node tests can check lanes and clashes.
import { rng } from '../../core/util.js';

export const KINDS = {
  wine: { sign: 0, name: 'De Waarme Pot', shelf: 0 }, kichelcher: { sign: 1, name: 'Kichelcher-Kinnek', shelf: 0 }, biscuit: { sign: 2, name: 'Zockerstär', shelf: 1 }, grill: { sign: 3, name: 'Beim Grillmeeschter', shelf: 0 },
  waffle: { sign: 4, name: "D'Wafelhaischen", shelf: 1 }, candle: { sign: 5, name: 'Käerzeliicht', shelf: 2 }, toys: { sign: 6, name: 'Holzwichtel', shelf: 3 }, honey: { sign: 7, name: 'Beienhaus', shelf: 1 },
  wool: { sign: 8, name: 'Wollmaus', shelf: 3 }, bauble: { sign: 9, name: 'Stärestëbs', shelf: 2 }, choc: { sign: 10, name: 'Schockelaskummer', shelf: 1 }, cheese: { sign: 11, name: 'Kéisglack', shelf: 0 },
};
const between = (p, kinds, face, w = 3.3) => p.slice(1).map((b, i) => { const a = p[i]; return kinds[i % kinds.length] && { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + (face[i % face.length] ? 0 : Math.PI), kind: kinds[i % kinds.length], w }; }).filter(Boolean);
const line = (x0, z0, x1, z1, kinds, face, w = 3.3) => kinds.map((kind, i) => { const t = kinds.length > 1 ? i / (kinds.length - 1) : .5; return { x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t, yaw: Math.atan2(-(z1 - z0), x1 - x0) + (face ? 0 : Math.PI), kind, w }; });

/** The three squares. `front` of a chalet is (sin yaw, cos yaw). */
export const SQUARES = [
  { id: 'armes', name: "Wantermaart Place d'Armes", x: -992, z: 525, r: 42,
    trees: [{ x: -984.5, z: 524.2, h: 18, r: 4.4 }],
    chalets: [
      ...between([[-1019, 507.4], [-1010.6, 506.6], [-1003.5, 506], [-995.5, 505.2], [-988.7, 504.6], [-980.7, 503.8], [-973.6, 503.1]], ['candle', 'wine', 'bauble', 'kichelcher', 'toys', 'honey'], [1], 3.5),
      ...between([[-1017.4, 514.1], [-1009.8, 513.4], [-1002.9, 512.7], [-995.3, 511.9], [-987.8, 511.1], [-980.3, 510.4], [-973.4, 509.6]], ['waffle', 'biscuit', 'wine', 'wool', 'cheese', 'choc'], [1, 0], 3.2),
      ...between([[-1011.3, 542.1], [-1004, 540.5], [-996.5, 538.9], [-989, 537.2], [-982.6, 535.8], [-975.1, 534.2], [-967.6, 532.5]], ['grill', 'toys', 'wine', 'candle', 'kichelcher', 'bauble'], [0, 1], 3.2),
      ...between([[-1009.8, 548.9], [-1002.4, 547.2], [-994.9, 545.6], [-987.5, 543.9], [-981.1, 542.5], [-973.7, 540.9]], ['wool', 'choc', 'cheese', 'honey', 'waffle'], [0], 3.3),
    ] },
  { id: 'constitution', name: 'Wantermaart Place de la Constitution', x: -997, z: 743, r: 48,
    trees: [{ x: -1010.5, z: 743.4, h: 10.5, r: 2.6 }], wheel: { x: -1017, z: 732.4, yaw: .039, R: 13, hub: 16.2 }, carousel: { x: -971.5, z: 734.4, r: 4.1 },
    chalets: [
      ...line(-1032.4, 732.7, -1027.9, 732.5, ['kichelcher', 'wine'], 1, 3.2), ...line(-1007.2, 731.6, -1002.8, 731.4, ['waffle', 'bauble'], 1, 3.2),
      ...line(-1025.4, 742.6, -1006.4, 757.5, ['candle', 'wool', 'wine', 'honey', 'toys'], 0, 3.4),
      ...line(-973.2, 762.9, -953, 750.3, ['wine', 'grill', 'toys', 'candle', 'choc'], 0, 3.4), ...line(-975.6, 756, -957.4, 744.6, ['biscuit', 'wool', 'kichelcher', 'bauble'], 1),
    ] },
  { id: 'guillaume', name: 'Knuedler Äisbunn', x: -885, z: 592, r: 50,
    trees: [{ x: -863.5, z: 589, h: 13, r: 3.2 }], rink: { x: -890.5, z: 589.6, yaw: .05, w: 28, d: 14 },
    chalets: [
      ...between([[-916.2, 576], [-906.7, 575.4], [-898, 574.9], [-888.6, 574.4], [-878.8, 574], [-869.7, 573.8]], ['cheese', 'wine', 'waffle', 'kichelcher', 'candle'], [1], 3.8),
      ...between([[-848.9, 572.9], [-839.3, 572.2], [-829.9, 571.6]], ['toys', 'honey'], [1], 3.6),
      ...line(-924, 614.9, -863, 611.5, ['wine', 'biscuit', 'bauble', 'grill', 'wool', 'choc', 'kichelcher', 'honey', 'candle', 'toys', 'wine'], 0, 3.5),
      { x: -921.5, z: 584, yaw: Math.PI / 2, kind: 'wine', w: 3.8 }, { x: -921, z: 592.5, yaw: Math.PI / 2, kind: 'choc', w: 3.4 },
    ] },
];
export const DEPTH = 2.3;

const segD = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, L = dx * dx + dz * dz || 1; let t = ((x - a) * dx + (z - b) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - a - dx * t, z - b - dz * t); };
export const local = (c, x, z) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z; return [dx * k - dz * s, dx * s + dz * k]; };
export const toWorld = (c, lx, lz) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [c.x + lx * k + lz * s, c.z - lx * s + lz * k]; };
export const rectDist = (c, w, d, x, z) => { const [a, b] = local(c, x, z); return Math.hypot(Math.max(0, Math.abs(a) - w / 2), Math.max(0, Math.abs(b) - d / 2)); };

/** Drop chalets that clash with trees, walls, statues, mapped ways; then add tables. Returns placed squares plus round solids. */
export function layout(world, ground, collide) {
  const T = world.trees, squares = [], solids = [];
  for (const S of SQUARES) {
    const near = (x, z) => Math.hypot(x - S.x, z - S.z) < S.r + 25, trunks = [], posts = [], dropped = [];
    for (let i = 0; i < T.length; i += 4) { const x = T[i] / 10, z = T[i + 1] / 10; if (near(x, z)) trunks.push([x, z, T[i + 2] / 10]); }
    for (const p of world.points) if (near(p.x, p.z) && !/shop|railway|place/.test(p.k) && !/crossing|restaurant|cafe|fast_food|parking$|bar|pub|toilets/.test(p.v)) posts.push([p.x, p.z]);
    const chalets = [];
    for (const [i, c0] of S.chalets.entries()) {
      const c = { ...c0, i, d: DEPTH, style: i % 3 === 1 ? 'gable' : 'long' }, check = gap => {
        for (const [x, z] of trunks) if (rectDist(c, c.w, c.d, x, z) < gap) return 'tree';
        for (const [x, z] of posts) if (rectDist(c, c.w, c.d, x, z) < .5) return 'post';
        for (let a = -1; a <= 1; a += .25) for (const b of [-1, 0, 1]) { const [x, z] = toWorld(c, a * (c.w / 2 + .15), b * (c.d / 2 + .12)); if (collide.buildingAt(x, z)) return 'building'; for (const s of ground.roadGrid.at(x, z)) if (segD(x, z, s.x0, s.z0, s.x1, s.z1) < Math.max(1.5, s.hw) + .1) return 'way ' + s.r.i; }
        for (const o of chalets) if (Math.hypot(o.x - c.x, o.z - c.z) < (o.w + c.w) / 2 + .3 && Math.abs(local(o, c.x, c.z)[1]) < DEPTH) return 'chalet';
        return null; };
      // eaves reach about 0.9 m past the walls, so shuffle along the row or back a little until every trunk stands clear of the roof
      let why = 'tree'; for (const [a, b] of [[0, 0], [0, -.4], [0, .4], [.4, 0], [-.4, 0], [0, -.8], [0, .8], [.5, -.6], [-.5, -.6], [.5, .6], [-.5, .6]]) { [c.x, c.z] = toWorld(c0, a, b); if (!(why = check(1.05))) break; }
      if (why) { c.x = c0.x; c.z = c0.z; why = check(.45); }
      if (why) { dropped.push([i, why]); continue; }
      const ys = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ground.height(...toWorld(c, a * c.w / 2, b * c.d / 2))); c.y = Math.max(...ys) + .02; c.yMin = Math.min(...ys); chalets.push(c);
      for (const k of [-1, 0, 1]) { const [x, z] = toWorld(c, k * (c.w / 2 - 1.05), 0); solids.push({ x, z, r: 1.12, y0: c.yMin - 2, y1: c.y + 3 }); }
    }
    const blocks = [...S.trees.map(t => [t.x, t.z, t.r]), ...trunks.map(t => [t[0], t[1], .4]), ...posts.map(p => [p[0], p[1], .6])], tables = [], R = rng(chalets.length * 77);
    if (S.carousel) blocks.push([S.carousel.x, S.carousel.z, S.carousel.r]);
    for (const c of chalets) if (/wine|kichel|grill|waffle/.test(c.kind)) for (const sx of [-1, 1]) { // standing tables hug the counter so the lane stays open
      const [x, z] = toWorld(c, sx * (c.w / 2 + .1 + R() * .3), c.d / 2 + .75 + R() * .3);
      if (blocks.every(b => Math.hypot(b[0] - x, b[1] - z) > b[2] + .7) && chalets.every(o => rectDist(o, o.w, o.d, x, z) > (o === c ? .3 : 3.4)) && !(S.rink && rectDist(S.rink, S.rink.w, S.rink.d, x, z) < 3.4) && ![...ground.roadGrid.at(x, z)].some(s => ground.project(s, x, z).d < Math.max(1.6, s.hw) + .3)) { tables.push({ x, z, y: ground.height(x, z), yaw: R() * 6 }); solids.push({ x, z, r: .38, y0: -1e4, y1: ground.height(x, z) + 1.2 }); }
    }
    for (const t of S.trees) { t.y = ground.height(t.x, t.z); solids.push({ x: t.x, z: t.z, r: t.r * .82, y0: t.y - 3, y1: t.y + t.h }); }
    if (S.carousel) { const c = S.carousel; c.y = Math.max(...[0, 1, 2, 3].map(i => ground.height(c.x + Math.cos(i * 1.57) * c.r, c.z + Math.sin(i * 1.57) * c.r))); solids.push({ x: c.x, z: c.z, r: c.r + .15, y0: c.y - 2, y1: c.y + 5 }); }
    if (S.wheel) { const w = S.wheel; w.y = ground.height(w.x, w.z); for (let k = -2; k <= 2; k++) { const [x, z] = toWorld(w, k * 2.4, 0); solids.push({ x, z, r: 1.75, y0: w.y - 2, y1: w.y + 3 }); } }
    if (S.rink) { const r = S.rink; r.y = -1e9; for (let a = -1; a <= 1; a += .25) for (let b = -1; b <= 1; b += .5) r.y = Math.max(r.y, ground.height(...toWorld(r, a * r.w / 2, b * r.d / 2))); r.y += .06; for (const [x, z] of rinkRing(r, .8)) solids.push({ x, z, r: .42, y0: r.y - 3, y1: r.y + 1.15 }); r.masts = []; for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [1, 1], [0, 1], [-1, 1]]) { const [x, z] = toWorld(r, a * (r.w / 2 + .7), b * (r.d / 2 + .7)); r.masts.push([x, ground.height(x, z), z]); solids.push({ x, z, r: .15, y0: -1e4, y1: 1e4 }); } }
    squares.push({ ...S, chalets, tables, trunks, dropped });
  }
  return { squares, solids };
}
/** Points round the rink boards (rounded rectangle), about `step` metres apart, as [x, z, yaw of the outward normal]. */
export function rinkRing(r, step, rc = 3) {
  const out = [], hw = r.w / 2, hd = r.d / 2, add = (lx, lz, n) => { const [x, z] = toWorld(r, lx, lz); out.push([x, z, n + r.yaw, lx, lz]); };
  const side = (x0, z0, x1, z1, n) => { const L = Math.hypot(x1 - x0, z1 - z0), k = Math.round(L / step); for (let i = 0; i < k; i++) add(x0 + (x1 - x0) * i / k, z0 + (z1 - z0) * i / k, n); };
  const arc = (cx, cz, a0) => { const k = Math.max(4, Math.round(rc * 1.57 / step)); for (let i = 0; i < k; i++) { const a = a0 - Math.PI / 2 * i / k; add(cx + Math.sin(a) * rc, cz + Math.cos(a) * rc, a); } };
  side(-hw + rc, -hd, hw - rc, -hd, Math.PI); arc(hw - rc, -hd + rc, Math.PI); side(hw, -hd + rc, hw, hd - rc, Math.PI / 2); arc(hw - rc, hd - rc, Math.PI / 2);
  side(hw - rc, hd, -hw + rc, hd, 0); arc(-hw + rc, hd - rc, 0); side(-hw, hd - rc, -hw, -hd + rc, -Math.PI / 2); arc(-hw + rc, -hd + rc, -Math.PI / 2);
  return out;
}

/** Streets with lights slung from facade to facade. */
export const STREETS = [
  { id: 'old', name: /^Grand-Rue$/, style: 'star', step: 10.5, h: 6.6, reach: 14, box: [-1130, 400, -790, 470] },
  { id: 'old', name: /^Rue des Capucins$/, style: 'curtain', step: 11, h: 6.2, reach: 13, box: [-985, 290, -935, 500] },
  { id: 'old', name: /^Rue Philippe II$/, style: 'lantern', step: 9, h: 6.4, reach: 13, box: [-1110, 455, -1050, 700] },
  { id: 'gare', name: /^Avenue de la Gare$/, style: 'flake', step: 20, h: 8.4, reach: 24, box: [-800, 1230, -620, 1640] },
  { id: 'grund', name: /^(Rue Munster|Montée du Grund|Rue de Trèves|Bisserweg|Rue Saint-Ulric)$/, style: 'moravian', step: 11, h: 5.8, reach: 11, box: [-610, 700, -400, 900] },
];
export function strings(world, ground, collide) {
  const out = [];
  const wall = (x, z, dx, dz, reach) => { let best = reach, hit = null; const X = x + dx * reach / 2, Z = z + dz * reach / 2; for (const b of collide.grid.query(X, Z, reach / 2 + 2)) { if (b.t?.min_height) continue; const p = b.p; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ex = p[i] - p[j], ez = p[i + 1] - p[j + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue; const t = ((p[j] - x) * ez - (p[j + 1] - z) * ex) / den, u = ((p[j] - x) * dz - (p[j + 1] - z) * dx) / den; if (t > 1.2 && t < best && u >= 0 && u <= 1) { best = t; hit = b; } } } return hit && { t: best, b: hit }; };
  for (const S of STREETS) for (const r of world.roads) {
    if (r.tunnel || r.bridge || !S.name.test(r.name ?? '')) continue; let acc = S.step * .5;
    for (let i = 0; i + 5 < r.p.length; i += 3) {
      const x0 = r.p[i], z0 = r.p[i + 2], dx = r.p[i + 3] - x0, dz = r.p[i + 5] - z0, L = Math.hypot(dx, dz); if (L < .1) continue;
      for (; acc < L; acc += S.step) {
        const x = x0 + dx * acc / L, z = z0 + dz * acc / L; if (x < S.box[0] || x > S.box[2] || z < S.box[1] || z > S.box[3]) continue;
        if (out.some(o => Math.hypot(o.cx - x, o.cz - z) < S.step * .7)) continue;
        const nx = -dz / L, nz = dx / L, a = wall(x, z, nx, nz, S.reach), b = wall(x, z, -nx, -nz, S.reach); if (!a || !b) continue;
        const g = ground.height(x, z), y = Math.min(g + S.h, a.b.e - .5, b.b.e - .5); if (y < g + (S.id === 'gare' ? 6.4 : 5.2)) continue;
        out.push({ id: S.id, style: S.style, cx: x, cz: z, x0: x + nx * a.t, z0: z + nz * a.t, x1: x - nx * b.t, z1: z - nz * b.t, y, g, dir: Math.atan2(dx, dz), n: out.length });
      }
      acc -= L;
    }
  }
  return out;
}
/** Both edges of Pont Adolphe's upper deck (road on one side, tram on the other), as posts every `step` metres. They stand on the cornice, just outside the railings. */
export function bridgePosts(world, step = 17) {
  const r = world.roads.find(r => r.name === 'Pont Adolphe' && r.bridge && r.k === 'primary'), P = r.p, A = [P[0], P[1], P[2]], B = [P.at(-3), P.at(-2), P.at(-1)], L = Math.hypot(B[0] - A[0], B[2] - A[2]), ux = (B[0] - A[0]) / L, uz = (B[2] - A[2]) / L, out = [];
  const off = (x, z) => (x - A[0]) * -uz + (z - A[2]) * ux; let lo = -r.w / 2, hi = r.w / 2; // signed distance across the deck
  for (const t of world.roads) if (t.k === 'tram' && t.bridge) { const q = t.p, al = i => (q[i] - A[0]) * ux + (q[i + 2] - A[2]) * uz, o0 = off(q[0], q[2]), o1 = off(q.at(-3), q.at(-1)), a = Math.min(al(0), al(q.length - 3)), b = Math.max(al(0), al(q.length - 3)); if (Math.max(Math.abs(o0), Math.abs(o1)) < 14 && a < L * .3 && b > L * .7) { lo = Math.min(lo, o0 - t.w / 2, o1 - t.w / 2); hi = Math.max(hi, o0 + t.w / 2, o1 + t.w / 2); } }
  const n = Math.floor(L / step); for (let i = 0; i <= n; i++) { const t = .03 + .94 * i / n; for (const side of [1, -1]) { const o = side > 0 ? hi + .55 : lo - .55; out.push({ x: A[0] + ux * L * t - uz * o, z: A[2] + uz * L * t + ux * o, y: A[1] + (B[1] - A[1]) * t - .1, side, i, o }); } }
  return out;
}
