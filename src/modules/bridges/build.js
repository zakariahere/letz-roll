// Assembles all bridges into bins. No three.js: used by bridges.js in the browser and by tests in Node.
import { Bin, Path, arcade, L, rgb } from './kit.js';
import { C, createDecks, buildWay, buildSupports, stoneBody, isRail } from './ways.js';
import { house } from './houses.js';
import claims from '../bridges.claims.js';
import { heroes, stoneWays, SCHLASSBRECK } from './heroes.js';

export async function buildBridges(world, ground, breathe = async () => {}) {
  const decks = createDecks(world, ground), T = ground.terrain, bins = new Map(), fine = new Map(), solids = [], groundNodes = new Set(); for (const r of world.roads) if (!r.bridge && !r.tunnel) for (const n of r.n) groundNodes.add(n);
  const binOf = k => bins.get(k) ?? bins.set(k, new Bin()).get(k), mid = r => { const i = (r.p.length / 6 | 0) * 3; return [r.p[i], r.p[i + 2]]; }, CH = 600, key = r => { const [x, z] = mid(r); return `c${Math.floor(x / CH)},${Math.floor(z / CH)}`; };
  const addPier = path => (s, h, o0, o1, y0, y1, p = path) => { for (let o = o0 + h; o <= o1 - h + .01; o += Math.max(.6, h * 1.2)) { const [x, , z] = p.at(s, o); let road = false; for (const g of ground.roadGrid.at(x, z)) if (ground.project(g, x, z).d < g.hw + .3) road = true; if (!road) solids.push([x, z, h + .1, y0, y1]); } };
  const env = { decks, ground, T, groundNodes, solids, pierSolids: addPier(null), railBin: (x, z) => binOf(`r${Math.floor(x / 400)},${Math.floor(z / 400)}`) }, { opt, info } = heroes(env, binOf); await breathe();
  // small stone bridges
  const taken = new Set([...opt.keys()]), bodies = [];
  for (const r of stoneWays(decks, T)) { if (taken.has(r.i)) continue; const bin = binOf(key(r)), S = r.i === SCHLASSBRECK, col = S ? C.sand : [C.sand, C.sandGrey, C.sandLight][r.i % 3]; env.pierSolids = addPier(new Path(r.p)); const b = stoneBody(r, env, bin, S ? { n: 2, pw: 2.4, crown: 1.1, stone: col } : { stone: col }); bodies.push(r.i);
    const mark = q => { taken.add(q.i); opt.set(q.i, { body: 1, stone: 1, thick: .45, side: { l: L.ashlar, c: col }, lip: { l: L.slabs, c: C.sandLight }, stoneM: { l: L.ashlar, c: col, g: .15 }, cap: { l: L.ashlar, c: C.sandLight }, glow: .2 }); }; mark(r);
    for (const q of decks.ways) if (!taken.has(q.i) && !isRail(q)) { const p = new Path(q.p), f = p.frame(p.L / 2), e = r.p, c = ground.project({ x0: e[0], z0: e[2], x1: e.at(-3), z1: e.at(-1) }, f.x, f.z), y = b.path.frame(b.path.L * c.t).y; if (c.t > .1 && c.t < .9 && c.d < Math.max(-b.o0, b.o1) && Math.abs(y - f.y) < 1.4 && Math.abs(p.D[0][0] * b.path.D[0][0] + p.D[0][1] * b.path.D[0][1]) > .8) mark(q); }
    if (S) { // Schlassbréck: a lower tier of arches carries the upper one, as on the old castle bridge
      const p = b.path, pw = 2.4, piers = [b.a + pw * .4, (b.a + b.b) / 2, b.b - pw * .4], low = s => p.frame(s).y - 9.5; arcade(bin, p, { o0: b.o0 - .35, o1: b.o1 + .35, piers, top: low, base: (s, o) => { const q = p.at(s, o); return Math.min(T(q[0], q[2]), low(s) - 4) - 1; }, pw: pw + .5, crown: 1, stone: C.sandGrey, ring: C.sandLight, segs: 12, ringT: .5, glow: .9, band: false }); const c = [[b.a, b.o0 - .35], [b.b, b.o0 - .35], [b.b, b.o1 + .35], [b.a, b.o1 + .35]].map(([s, o]) => p.at(s, o, low(s))); bin.quad(...c, [0, 1, 0], c.map(v => [v[0], v[2]]), { l: L.slabs, c: C.sandLight, g: .4 }); }
  }
  await breathe();
  const plain = [], decksOut = [];
  for (const r of decks.ways) { const o = opt.get(r.i) ?? {}; if (o.skip) continue; const bin = o.hero ? binOf(o.hero) : binOf(key(r)), pick = { push(x, y, z, h, yaw, c) { const k = `${Math.floor(x / 110)},${Math.floor(z / 110)}`; (fine.get(k) ?? fine.set(k, []).get(k)).push(x, y, z, h, yaw, c[0], c[1], c[2]); } }; const { path, st } = buildWay(r, env, bin, pick, o); decksOut.push({ r, st }); if (!o.body) plain.push({ r, path, opt: o }); await breathe(); }
  for (const b of world.buildings) if (claims.includes(b.i)) house(b, binOf('houses'));
  buildSupports(plain, env, r => binOf(key(r)));
  // a railing or pier may never close a mapped way, on the deck or below it
  const closes = ([x, z, r, y0, y1]) => { for (const grid of [ground.decks, ground.roadGrid]) for (const g of grid.at(x, z)) { const { t, d } = ground.project(g, x, z), y = g.y0 + (g.y1 - g.y0) * t; if (d < r + .48 && y < y1 + .1 && y + 1.7 > y0) return true; } return false; };
  return { bins, fine, solids: solids.filter(s => !closes(s)), info, decks, opt, bodies, decksOut };
}
