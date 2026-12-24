// Where animals live: real squares, water, cliffs, walls and parks. No three.js here, so tests can run it in Node.
import { rng } from '../../core/util.js';

// name, x, z, radius, birds
const SQUARES = [['armes', -998, 556, 30, 26], ['knuedler', -888, 594, 38, 26], ['clairefontaine', -750, 685, 22, 16], ['cathedral', -866, 729, 18, 12], ['constitution', -1003, 737, 34, 16], ['paris', -880, 1372, 34, 22], ['gare', -652, 1751, 34, 26], ['bains', -989, 286, 20, 14], ['laurent', -1492, -460, 42, 16], ['pierre-paul', -1783, 1936, 24, 12], ['glacis', -1220, 40, 40, 14], ['stmichel', -590, 552, 24, 12], ['grund', -478, 640, 26, 12], ['clausen', 40, 330, 30, 12], ['philharmonie', -330, -170, 40, 14], ['corniche', -520, 640, 28, 12], ['bonnevoie', -230, 1890, 34, 14], ['hollerich', -2167, 1673, 40, 14]];
const LAWNS = [['petrusse', -1050, 1067, 45, 8], ['park-east', -1268, 194, 50, 9], ['klein', -1441, 700, 34, 6], ['merl', -2180, 1060, 45, 8], ['kirchberg-park', 850, -1010, 50, 8], ['mansfeld', 95, 148, 34, 6], ['drai-eechelen', -292, -8, 45, 7], ['laval', -821, -1202, 50, 6]];
const WATERS = [['grund', -522, 680, 60, 9, 2], ['neumunster', -400, 560, 60, 8, 2], ['clausen', -60, 420, 70, 8, 2], ['pfaffenthal', -735, 40, 60, 9, 2], ['muhlenbach', -765, -610, 60, 6, 0], ['pulvermuhl', 330, 900, 70, 7, 0], ['park', -1401, 767, 32, 9, 2], ['merl', -2234, 1128, 45, 10, 2], ['kirchberg', 785, -1040, 60, 9, 2], ['reimerwee', 1706, -1368, 24, 6, 0], ['est', 443, 1650, 60, 6, 0], ['north', 120, -2286, 34, 6, 0]];
// jackdaws and crows on the wing: x, z, radius, height above the rim, birds
export const AERIES = [['bock', -430, 470, 48, 74, 11], ['corniche', -560, 660, 60, 86, 10], ['rham', -330, 640, 50, 66, 8], ['cathedral', -868, 690, 34, 118, 8], ['petrusse', -1010, 850, 58, 74, 8], ['thungen', -330, -20, 60, 96, 7], ['adolphe', -1290, 900, 46, 84, 6], ['redbridge', -640, -40, 60, 96, 6]];
export const KESTREL = [[-1072, 822, 59], [-957, 845, 57], [-1148, 836, 60], [-848, 925, 55], [-1215, 876, 60]]; // hovering posts over the Pétrusse, height y

const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const CARS = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|busway|tram|rail|funicular)/;

export async function findSites(world, ground, collide, level, density = 1, breathe = async () => {}) {
  const flocks = [], waters = [], lampGrid = new Map(), key = (x, z) => Math.floor(x / 25) + ',' + Math.floor(z / 25);
  for (const p of world.points) if (p.v === 'street_lamp') { const k = key(p.x, p.z); (lampGrid.get(k) ?? lampGrid.set(k, []).get(k)).push(p); }
  const light = (x, z) => { let s = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of lampGrid.get(key(x + i * 25, z + j * 25)) ?? []) { const d = Math.hypot(p.x - x, p.z - z) / 18; if (d < 1) s += (1 - d) * (1 - d); } return Math.min(1, .12 + s); };
  const roof = (x, z, r) => { let m = 0, clear = r; for (const b of collide.grid.query(x, z, r)) { const cx = Math.max(b.bb[0], Math.min(x, b.bb[2])), cz = Math.max(b.bb[1], Math.min(z, b.bb[3])), d = Math.hypot(cx - x, cz - z); if (d > r) continue; m = Math.max(m, b.r); } for (let a = 0; a < 16; a++) for (let d = 4; d < clear; d += 2) if (collide.buildingAt(x + Math.cos(a * .3927) * d, z + Math.sin(a * .3927) * d)) { clear = d; break; } return { roof: m, clear }; };
  let id = 1;
  const ground_ = async (list, kind, okCover) => { for (const [name, x0, z0, R, n0] of list) {
    await breathe(); const r = rng(9100 + id * 31), spots = [], n = Math.max(4, Math.round(n0 * density)), feet = ground.terrain(x0, z0);
    for (let i = 0; i < 420 && spots.length < 70; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * R, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (!okCover.test(ground.coverName(x, z) ?? '') || collide.buildingAt(x, z)) continue;
      const y = ground.height(x, z), q = ground.normal(x, z); if (Math.abs(y - feet) > R * .35 || q[1] < (kind === 'crow' ? .86 : .955) || collide.resolve(x, z, .5, y).hit || Math.abs(y - ground.terrain(x, z)) > .3) continue;
      const road = ground.nearestRoad(x, z, 9, o => CARS.test(o.k) && !o.tunnel); if (road && road.d < road.road.w / 2 + 1) continue; spots.push([x, y, z]);
    }
    id++; if (spots.length < 14) continue; const cx = spots.reduce((s, p) => s + p[0], 0) / spots.length, cz = spots.reduce((s, p) => s + p[2], 0) / spots.length, y = ground.terrain(cx, cz), rf = roof(cx, cz, 60);
    flocks.push({ name, kind, x: cx, y, z: cz, R, spots, n, roof: Math.max(rf.roof, y + 9), clear: Math.max(5, rf.clear), light: light(cx, cz), seed: id });
  } };
  await ground_(SQUARES, 'pigeon', /urban|pavement|cobble|asphalt/); await ground_(LAWNS, 'crow', /grass|garden|meadow|pitch/);
  const ponds = world.areas.filter(a => a.k === 'water'), surf = (x, z) => { const l = level?.(x, z); if (l !== null && l !== undefined) return l; if (level) return null; for (const a of ponds) if (inRing(a.p, x, z) && !(a.h ?? []).some(h => inRing(h, x, z))) return Math.max(a.y, ground.terrain(x, z) + .05); return null; };
  for (const [name, x0, z0, R, d0, s0] of WATERS) {
    await breathe(); const r = rng(9900 + id++ * 17), near = ponds.map(a => { let m = 1e9; for (let i = 0; i < a.p.length; i += 2) m = Math.min(m, Math.hypot(a.p[i] - x0, a.p[i + 1] - z0)); return [m, a]; }).filter(q => q[0] < R * 1.6 || inRing(q[1].p, x0, z0)), spots = []; if (!near.length) continue;
    for (let i = 0; i < 1500 && spots.length < 60; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * .8, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, y = surf(x, z); if (y === null) continue; let ok = true; for (let k = 0; k < 6 && ok; k++) ok = surf(x + Math.cos(k * 1.047) * 1.1, z + Math.sin(k * 1.047) * 1.1) !== null; if (!ok || ground.height(x, z) > y + .5) continue; spots.push([x, y, z]); }
    if (spots.length < 10) continue; const open = (a, b) => { const n = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.2); for (let i = 1; i < n; i++) if (surf(a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n) === null) return false; return true; };
    const links = spots.map((a, i) => { const l = []; spots.forEach((b, j) => { const d = Math.hypot(a[0] - b[0], a[2] - b[2]); if (i !== j && d < 26 && Math.abs(a[1] - b[1]) < .25 && l.length < 8 && open(a, b)) l.push(j); }); return l; }), good = spots.map((_, i) => i).filter(i => links[i].length > 1); if (good.length < 6) continue;
    const c = good.reduce((s, i) => [s[0] + spots[i][0] / good.length, s[1] + spots[i][2] / good.length], [0, 0]); waters.push({ name, x: c[0], z: c[1], y: spots[good[0]][1], R: R * .8, spots, links, good, ducks: Math.max(3, Math.round(d0 * density)), swans: s0, light: light(c[0], c[1]) * .7, seed: id });
  }
  // squirrels: clusters of real broad-leaved and needle trees in parks
  const T = world.trees, woods = []; for (const [name, x0, z0, R] of [['klein', -1441, 744, 60], ['park-east', -1268, 194, 80], ['petrusse', -1050, 1067, 80], ['merl', -2234, 1080, 70], ['drai-eechelen', -292, -8, 70], ['mansfeld', 95, 148, 60], ['klein-n', -1390, 480, 70]]) { const list = []; for (let i = 0; i < T.length; i += 4) { const x = T[i] / 10, z = T[i + 1] / 10, h = T[i + 2] / 10; if (h < 9 || Math.hypot(x - x0, z - z0) > R || collide.buildingAt(x, z) || surf(x, z) !== null || ground.coverName(x, z) === 'water') continue; list.push({ x, z, y: ground.terrain(x, z), h, r: Math.min(.42, Math.max(.14, h * .017)) }); } if (list.length > 5) woods.push({ name, x: x0, z: z0, R, trees: list.slice(0, 60), seed: id++ }); await breathe(); }
  return { flocks, waters, woods, light };
}
