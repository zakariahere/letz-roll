// Where every piece of street furniture goes. Pure logic (no three.js) so it can be tested in Node.
import { rng } from '../../core/util.js';
import { planSignals } from './signals.js';
import { PLACES } from './names.js';

const VEH = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)/, RAIL = /^(tram|rail|funicular)$/;
const LIT = /^(trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian)/, BIG = /^(trunk|primary|secondary|tertiary)/;
const OLD = [[-930, 520, 400], [-480, 720, 270], [0, 300, 230], [-640, 100, 230]];
export const inOldTown = (x, z) => OLD.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r);
/** Lamp shapes. `out` = how far the light hangs in front of the post, `up` = height of the light, `pool` = radius on the ground. */
export const LAMPS = {
  lantern: { out: 0, up: 3.72, pool: 7.5, warm: 1 }, bracket: { out: .78, up: -.28, pool: 7, warm: 1 },
  mast: { out: 1.62, up: 8.3, pool: 13, warm: 0 }, mastlow: { out: .92, up: 5.86, pool: 10.5, warm: 0 }, parklamp: { out: 0, up: 3.86, pool: 8, warm: .45 },
};
class Near { constructor(c) { this.c = c; this.m = new Map(); } add(x, z, v) { const k = Math.floor(x / this.c) + ',' + Math.floor(z / this.c); (this.m.get(k) ?? this.m.set(k, []).get(k)).push([x, z, v]); } any(x, z, r, ok) { const c = this.c; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const o of this.m.get(i + ',' + j) ?? []) if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < r * r && (!ok || ok(o[2]))) return o; return null; } }

export async function planFurniture({ world, ground, collide, claimed = new Set(), density = 1, breathe = async () => {} }) {
  const items = {}, solids = [], docks = [], lights = [], glows = [], occupied = new Near(8), lampsAt = new Near(24), trunks = new Near(8);
  const put = (type, x, y, z, yaw, extra = {}) => { (items[type] ??= []).push({ x, y, z, yaw, ...extra }); return items[type].at(-1); };
  const solid = (x, z, r, y, h = 2.5) => solids.push([x, z, r, y - 1, y + h]);
  const edge = (x, z) => Math.abs(x) > 2385 || Math.abs(z) > 2385;
  const gy = (x, z, y) => ground.height(x, z, y === undefined ? undefined : y + 1.3);

  { const T = world.trees; for (let i = 0; i < T.length; i += 4) trunks.add(T[i] / 10, T[i + 1] / 10, 'tree'); }
  /** True when a post of radius rad may stand here: off every carriageway, track and path centre, and outside buildings. */
  function clear(x, z, y, { rad = .12, foot = .8, kerb = .28, taken = .5 } = {}) {
    if (edge(x, z)) return false;
    for (const grid of [ground.roadGrid, ground.decks]) for (const s of grid.at(x, z)) {
      const r = s.r; if (r.area) continue; const { t, d } = ground.project(s, x, z); if (Math.abs(s.y0 + (s.y1 - s.y0) * t - y) > 3.2) continue; const k = r.k;
      const need = VEH.test(k) ? s.hw + kerb : RAIL.test(k) ? 2 : k === 'cycleway' ? s.hw + .2 : k === 'pedestrian' ? Math.min(s.hw - .5, 1.9) : foot;
      if (d < need + rad) return false;
    }
    if (taken && occupied.any(x, z, taken + rad)) return false;
    if (trunks.any(x, z, .45 + rad)) return false;
    if (ground.coverName(x, z) === 'water') return false;
    const e = rad + .12; return !collide.buildingAt(x, z) && !collide.buildingAt(x + e, z) && !collide.buildingAt(x - e, z) && !collide.buildingAt(x, z + e) && !collide.buildingAt(x, z - e);
  }
  /** Slide a point along (dx,dz) until it is clear. */
  function slide(x, z, y, dx, dz, max, o) { for (let d = 0; d <= max; d += .3) if (clear(x + dx * d, z + dz * d, y, o)) return [x + dx * d, z + dz * d]; return null; }
  const vehRoad = r => VEH.test(r.k) && !r.area && r.k !== 'motorway', mainRoad = r => vehRoad(r) && r.k !== 'service';
  const walk = r => /^(footway|path|pedestrian|cycleway|track|steps)$/.test(r.k) || vehRoad(r);
  /** Mapped points often sit on a centre line. Move them to the nearest free pavement; returns yaw facing the road. */
  function settle(p, { r = 14, o, ok = walk, max = 5 } = {}) {
    const y = p.y, n = ground.nearestRoad(p.x, p.z, r, ok); let x = p.x, z = p.z, yaw = rng(Math.round(p.x * 91 + p.z * 17))() * 6.28;
    if (n) { let dx = x - n.x, dz = z - n.z, l = Math.hypot(dx, dz); if (l < .3) { dx = -Math.cos(n.yaw); dz = Math.sin(n.yaw); l = 1; } dx /= l; dz /= l; yaw = Math.atan2(-dx, -dz); let q = slide(x, z, y, dx, dz, max, o); if (!q && l < 3) { q = slide(n.x, n.z, y, -dx, -dz, max + n.road.w / 2, o); if (q) yaw += Math.PI; } if (!q) return null;[x, z] = q; } else if (!clear(x, z, y, o)) return null;
    return { x, z, y: gy(x, z, y), yaw, n };
  }
  /** First building wall hit by a ray: { x, z, nx, nz (outward), d, b }. */
  function wall(x, z, dx, dz, max) {
    let best = null; const seen = new Set();
    for (let s = 0; s <= max; s += 4) for (const b of collide.grid.at(x + dx * s, z + dz * s)) { if (seen.has(b)) continue; seen.add(b); const p = b.p; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ex = p[i] - p[j], ez = p[i + 1] - p[j + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue; const ax = p[j] - x, az = p[j + 1] - z, t = (ax * ez - az * ex) / den, u = (ax * dz - az * dx) / den; if (t > 0 && t < (best?.d ?? max) && u >= 0 && u <= 1) { const L = Math.hypot(ex, ez); let nx = ez / L, nz = -ex / L; if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; } best = { d: t, x: x + dx * t, z: z + dz * t, nx, nz, b, len: L, u }; } } }
    return best;
  }
  /** Metres from a wall hit to the end of that wall edge in unit direction (tx,tz). */
  const wallEnd = (w, tx, tz) => { const p = w.b.p; let best = 0, bd = 1e9; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const ex = p[i] - p[j], ez = p[i + 1] - p[j + 1], L = Math.hypot(ex, ez); if (Math.abs(L - w.len) > .01) continue; const off = Math.abs((w.x - p[j]) * ez - (w.z - p[j + 1]) * ex) / L; if (off < bd) { bd = off; best = Math.max((p[i] - w.x) * tx + (p[i + 1] - w.z) * tz, (p[j] - w.x) * tx + (p[j + 1] - w.z) * tz); } } return best; };
  const lamp = (type, x, y, z, yaw) => { const L = LAMPS[type]; put(type, x, y, z, yaw); lampsAt.add(x, z, type); const hx = x + Math.sin(yaw) * L.out, hz = z + Math.cos(yaw) * L.out; lights.push({ x: hx, y: y + L.up, z: hz, type, warm: L.warm, r: L.pool, floor: type === 'bracket' ? y - 3.6 : y }); if (type !== 'bracket') { occupied.add(x, z, 'lamp'); solid(x, z, .13, y, 4); } };

  // --- signals first: they have the strongest claim to the corner ---
  const signals = planSignals(world);
  for (const h of signals.heads) {
    const { yaw } = h, rx = -Math.cos(yaw), rz = Math.sin(yaw), hw = h.road.w / 2, o = { foot: .35, taken: .6 };
    const place = (sx, sz) => { for (const back of [0, -1, -2, 1, -3.5, -5]) { const bx = h.x + Math.sin(yaw) * back, bz = h.z + Math.cos(yaw) * back, q = slide(bx + sx * (hw + .45), bz + sz * (hw + .45), h.y, sx, sz, 2.4, o); if (q) return q; } return null; };
    const sides = [[rx, rz]]; if (h.road.oneway === 'yes' && hw > 3) sides.push([-rx, -rz]);
    for (const [sx, sz] of sides) { const q = place(sx, sz); if (!q) continue; const y = gy(q[0], q[1], h.y); put('signal', q[0], y, q[1], yaw + Math.PI, { inst: [h.phase, 0, 0, 0] }); occupied.add(q[0], q[1], 'signal'); solid(q[0], q[1], .13, y, 3.5); h.post = q; }
  }
  await breathe();

  // --- lamps: mapped ones, then every ~28 m along lit streets that lack them ---
  const lampType = (x, z, road, d) => inOldTown(x, z) && !(road && BIG.test(road.k) && road.w > 6.5) ? 'lantern' : road && d < road.w / 2 + 5 && vehRoad(road) ? (BIG.test(road.k) ? 'mast' : 'mastlow') : 'parklamp';
  for (const p of world.points) { if (p.v !== 'street_lamp') continue; const q = settle(p, { r: 9, max: 3.5, o: { foot: .5 } }); if (!q) continue; const near = ground.nearestRoad(q.x, q.z, 9, vehRoad); lamp(lampType(q.x, q.z, near?.road, near?.d), q.x, q.y, q.z, near ? Math.atan2(near.x - q.x, near.z - q.z) : q.yaw); }
  await breathe();
  let guard = 0;
  for (const r of world.roads) {
    if (!LIT.test(r.k) || r.tunnel || r.passage || r.area || r.p.length < 6) continue; const rnd = rng(r.i), P = r.p; let total = 0; for (let i = 3; i < P.length; i += 3) total += Math.hypot(P[i] - P[i - 3], P[i + 2] - P[i - 1]); if (total < 12) continue;
    let side = rnd() < .5 ? 1 : -1, next = Math.min(total / 2, 5 + rnd() * 9), run = 0; const both = r.w >= 9;
    for (let i = 3; i < P.length; i += 3) { const dx = P[i] - P[i - 3], dz = P[i + 2] - P[i - 1], L = Math.hypot(dx, dz); if (!L) continue; const ux = dx / L, uz = dz / L;
      while (next <= run + L) { const t = (next - run) / L, cx = P[i - 3] + dx * t, cz = P[i - 1] + dz * t, cy = P[i - 2] + (P[i + 1] - P[i - 2]) * t; next += both ? 17 : 28;
        side = -side; if (edge(cx, cz) || lampsAt.any(cx, cz, both ? 14 : 19)) continue;
        const old = inOldTown(cx, cz) && !(BIG.test(r.k) && r.w > 6.5); let done = false;
        for (const s of [side, -side]) { if (done) break; const sx = -uz * s, sz = ux * s;
          if (old && !r.bridge) { const w = wall(cx, cz, sx, sz, r.k === 'pedestrian' ? 5 : 4.4); if (w && w.d > 1.4 && w.len > 1.5 && !claimed.has(w.b.i) && w.b.e - cy > 5 && -(w.nx * sx + w.nz * sz) > .8) { lamp('bracket', w.x + w.nx * .02, cy + 4.05, w.z + w.nz * .02, Math.atan2(w.nx, w.nz)); done = true; break; } }
          const off = r.k === 'pedestrian' ? Math.max(1.95, r.w / 2 - .6) : r.w / 2 + (r.bridge ? .32 : .62);
          for (const shift of [0, 2.5, -2.5, 5]) { const q = slide(cx + ux * shift + sx * off, cz + uz * shift + sz * off, cy, sx, sz, r.bridge ? .2 : 1.6, { foot: .65, rad: r.bridge ? .02 : .12 }); if (!q || occupied.any(q[0], q[1], 3, v => v === 'signal')) continue; const y = gy(q[0], q[1], cy); if (Math.abs(y - cy) > 1.6) continue; if (r.bridge && !ground.sample(q[0], q[1], cy + .6).deck) continue;
            const type = old ? 'lantern' : r.k === 'pedestrian' ? 'parklamp' : BIG.test(r.k) ? 'mast' : 'mastlow'; lamp(type, q[0], y, q[1], Math.atan2(-sx, -sz)); done = true; break; } } }
      run += L; }
    if ((++guard & 127) === 0) await breathe();
  }

  // --- bus stops ---
  const stops = [], onLine = new Map();
  for (const p of world.points) { if (p.v !== 'bus_stop') continue; const n = ground.nearestRoad(p.x, p.z, 16, r => mainRoad(r) || r.k === 'pedestrian') ?? ground.nearestRoad(p.x, p.z, 16, vehRoad); if (!n) continue;
    let s = Math.sign((p.x - n.x) * -Math.cos(n.yaw) + (p.z - n.z) * Math.sin(n.yaw)) || 1; if (n.d < n.road.w * .3) { const c = onLine.get(p.name) ?? 0; onLine.set(p.name, c + 1); s = n.road.oneway === 'yes' || c % 2 === 0 ? 1 : -1; }
    stops.push({ p, n, sx: -Math.cos(n.yaw) * s, sz: Math.sin(n.yaw) * s, hw: n.road.w / 2, y: n.y }); }
  const sheltersAt = new Near(24);
  for (const { p, n, sx, sz, hw, y: ry } of stops) {
    const ux = Math.sin(n.yaw), uz = Math.cos(n.yaw), yaw = Math.atan2(-sx, -sz); let done = null;
    if (!sheltersAt.any(n.x, n.z, 9)) out: for (const along of [0, 3, -3, 6, -6]) for (const off of [1.75, 2.3, 2.9, 3.6]) { // centre distance from the kerb
      const cx = n.x + sx * (hw + off) + ux * along, cz = n.z + sz * (hw + off) + uz * along; let ok = true, lo = 1e9, hi = -1e9;
      for (const a of [-2.1, -1, 0, 1, 2.1]) for (const b of [-.75, .75]) { const x = cx + ux * a + sx * b, z = cz + uz * a + sz * b; if (!clear(x, z, ry, { rad: .05, foot: .45, kerb: .7, taken: .35 })) { ok = false; break; } const h = gy(x, z, ry); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (ok && hi - lo < .55) { done = [cx, cz, hi]; break out; } }
    if (done) { const [x, z, y] = done; put('shelter', x, y, z, yaw); glows.push({ x, y: y + 2.2, z, size: 3, warm: 0, k: .24 }); lights.push({ x, y: y + 2, z, type: 'shelter', r: 4.6, warm: 0, floor: y, k: .55 }); sheltersAt.add(x, z); for (let a = -2.1; a <= 2.11; a += .6) { occupied.add(x + ux * a, z + uz * a); solid(x + ux * a + sx * .68, z + uz * a + sz * .68, .16, y); } }
    for (const a of done ? [3.1, -3.1, 4.5, -4.5, 6] : [0, 2, -2, 4, -4]) { const bx = (done?.[0] ?? n.x) + ux * a, bz = (done?.[1] ?? n.z) + uz * a, m = ground.nearestRoad(bx, bz, 16, r => r === n.road); if (!m) continue; const q = slide(m.x + sx * (hw + .5), m.z + sz * (hw + .5), ry, sx, sz, 2.5, { foot: .4 }); if (!q) continue; const y = gy(q[0], q[1], ry); put('buspole', q[0], y, q[1], n.yaw + (sx * Math.cos(n.yaw) < 0 ? 0 : Math.PI), { label: ['stop', p.name ?? 'Arrêt'] }); occupied.add(q[0], q[1]); solid(q[0], q[1], .1, y); break; }
  }
  await breathe();

  // --- docking stations: walk along the street edge and take the free slots until the mapped capacity is reached ---
  for (const p of world.points) { if (p.v !== 'bicycle_rental') continue; const want = Math.max(6, Math.min(40, +p.capacity || 15)), rnd = rng(Math.round(p.x * 13 + p.z * 7)); let best = null;
    const roads = [ground.nearestRoad(p.x, p.z, 30, mainRoad), ground.nearestRoad(p.x, p.z, 30, vehRoad), ground.nearestRoad(p.x, p.z, 25, walk)].filter(Boolean), tries = [];
    for (const n of roads) { const s = Math.sign((p.x - n.x) * -Math.cos(n.yaw) + (p.z - n.z) * Math.sin(n.yaw)) || 1; for (const k of [s, -s]) { const sx = -Math.cos(n.yaw) * k, sz = Math.sin(n.yaw) * k; for (const off of [Math.max(n.d * (k === s), n.road.w / 2 + 1.5), n.road.w / 2 + 1.5, n.road.w / 2 + 2.6, n.road.w / 2 + 4.2]) tries.push([n.x + sx * off, n.z + sz * off, sx, sz, n.y, k === s ? 0 : 3]); } }
    if (!roads.length) for (const a of [0, 1.57]) tries.push([p.x, p.z, Math.sin(a), Math.cos(a), p.y, 0]);
    for (const [x0, z0, sx, sz, y0, pen] of tries) { const ux = -sz, uz = sx, slots = []; let score = -pen;
      const reach = [0, 0]; // last used distance on each side: a row may skip a tree or a driveway kerb, not wander off
      for (let i = 0; i < 90 && slots.length < want + 2; i++) { const side = i & 1, a = (side ? -1 : 1) * Math.ceil(i / 2) * .72; if (Math.abs(a) - reach[side] > 4.4) continue; const x = x0 + ux * a, z = z0 + uz * a, o = { rad: .15, foot: .5, kerb: .3, taken: .6 }; if (!clear(x + sx * .8, z + sz * .8, y0, o) || !clear(x, z, y0, o) || !clear(x - sx * .85, z - sz * .85, y0, o)) continue; const y = gy(x, z, y0), y1 = gy(x + sx * .8, z + sz * .8, y0); if (Math.abs(y1 - y) > .35 || Math.abs(y - y0) > 1.8) continue; slots.push([a, x, z, y]); reach[side] = Math.abs(a); if (!i) reach[1] = 0; score += 1 - Math.abs(a) * .012; }
      if (!best || score > best.score + .5) best = { score, slots, sx, sz, ux, uz }; }
    if (!best || best.slots.length < 5) continue; const { slots, sx, sz } = best; slots.sort((a, b) => a[0] - b[0]);
    const yaw = Math.atan2(-sx, -sz), tot = slots.splice(slots.length >> 1, 1)[0]; if (slots.length > want) slots.length = want; const list = []; // totem in the middle of the row
    for (const [, x, z, y] of slots) { put('dock', x, y, z, yaw); occupied.add(x, z); solid(x + sx * .75, z + sz * .75, .14, y, 1); const bike = rnd() < .62; if (bike) { put('dockbike', x, y, z, yaw + Math.PI, { pitch: Math.atan2(gy(x + sx * .55, z + sz * .55, y) - gy(x - sx * .55, z - sz * .55, y), 1.1) }); solid(x, z, .3, y, 1.1); solid(x - sx * .5, z - sz * .5, .2, y, 1.1); } list.push(bike); }
    const [, tx, tz, ty] = tot; put('totem', tx + sx * .35, ty, tz + sz * .35, yaw, { label: ['dock', p.name ?? 'Statioun'] }); occupied.add(tx, tz); solid(tx + sx * .35, tz + sz * .35, .32, ty); glows.push({ x: tx, y: ty + 2, z: tz, size: 1.6, warm: -1, k: .35 });
    docks.push({ name: p.name ?? 'Statioun', x: tx - sx * 1.6, y: gy(tx - sx * 1.6, tz - sz * 1.6, ty), z: tz - sz * 1.6, yaw, capacity: slots.length, mapped: +p.capacity || null, bikes: list.filter(Boolean).length }); }
  await breathe();

  // --- racks with parked bikes ---
  for (const p of world.points) { if (p.v !== 'bicycle_parking') continue; const n = Math.max(2, Math.min(9, Math.round((+p.capacity || 8) / 2))), q = settle(p, { max: 4, o: { rad: .5, foot: 1 } }); if (!q) continue; const rnd = rng(Math.round(p.x * 7 + p.z * 31)), rx = Math.cos(q.yaw), rz = -Math.sin(q.yaw);
    for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * .95, x = q.x + rx * a, z = q.z + rz * a; if (!clear(x, z, q.y, { rad: .4, foot: .8, taken: .3 }) || !clear(x + Math.sin(q.yaw) * .9, z + Math.cos(q.yaw) * .9, q.y, { rad: .1, foot: .3, taken: 0 })) continue; const y = gy(x, z, q.y); put('hoop', x, y, z, q.yaw); solid(x, z, .3, y, 1);
      if (rnd() < .5) { const c = [[.55, .06, .05], [.05, .08, .1], [.06, .2, .12], [.75, .72, .66], [.75, .42, .04], [.03, .1, .3], [.35, .37, .4]][rnd() * 7 | 0]; put('bike', x + rx * .24, y, z + rz * .24, q.yaw + (rnd() < .5 ? 0 : Math.PI) + (rnd() - .5) * .16, { roll: (rnd() - .5) * .1, inst: [...c, 0], pitch: 0 }); } }
    for (let i = 0; i < n; i++) occupied.add(q.x + rx * (i - (n - 1) / 2) * .95, q.z + rz * (i - (n - 1) / 2) * .95); }
  await breathe();

  // --- benches face the path, or the view when the ground falls away ---
  for (const p of world.points) { if (p.v !== 'bench') continue; const q = settle(p, { r: 9, max: 3.5, o: { rad: .35, foot: 1.35, kerb: .7 } }); if (!q) continue; let yaw = q.yaw, drop = 7; for (let a = 0; a < 8; a++) { const A = a * Math.PI / 4, d = q.y - ground.terrain(q.x + Math.sin(A) * 17, q.z + Math.cos(A) * 17); if (d > drop) { drop = d; yaw = A; } }
    const rx = Math.cos(yaw), rz = -Math.sin(yaw); if (collide.buildingAt(q.x + rx, q.z + rz) || collide.buildingAt(q.x - rx, q.z - rz)) continue; const h = gy(q.x + rx * .8, q.z + rz * .8, q.y) - gy(q.x - rx * .8, q.z - rz * .8, q.y); put('bench', q.x, q.y, q.z, yaw, { roll: Math.max(-.16, Math.min(.16, Math.atan2(h, 1.6))) }); for (const a of [-.65, 0, .65]) { occupied.add(q.x + rx * a, q.z + rz * a); solid(q.x + rx * a, q.z + rz * a, .32, q.y, .9); } }
  // --- small things at their mapped spots ---
  const simple = (type, p, o, r = .25, h = 1.2, extra) => { const q = settle(p, { r: 14, max: 4, o: { rad: r, ...o } }); if (!q) return null; put(type, q.x, q.y, q.z, q.yaw, extra); occupied.add(q.x, q.z); solid(q.x, q.z, r, q.y, h); return q; };
  const recyc = new Near(24);
  for (const p of world.points) {
    if (p.v === 'waste_basket') simple('bin', p); else if (p.v === 'post_box') simple('postbox', p); else if (p.v === 'charging_station') simple('charger', p);
    else if (p.v === 'vending_machine' && !p.cuisine && ground.nearestRoad(p.x, p.z, 11, vehRoad)) simple('meter', p, { taken: 3 });
    else if (p.v === 'recycling' && !recyc.any(p.x, p.z, 22)) { recyc.add(p.x, p.z); const q = simple('igloos', p, { rad: 1, foot: 1.6 }, 1, 1.7); if (q) { const rx = Math.cos(q.yaw) * 1.55, rz = -Math.sin(q.yaw) * 1.55; for (const s of [1, -1]) if (clear(q.x + rx * s, q.z + rz * s, q.y, { rad: .75, taken: 0 })) { put('igloo', q.x + rx * s, gy(q.x + rx * s, q.z + rz * s, q.y), q.z + rz * s, q.yaw, { inst: [...(s > 0 ? [.75, .6, .05] : [.03, .16, .42]), 0] }); solid(q.x + rx * s, q.z + rz * s, .75, q.y, 1.7); } } }
    else if (p.v === 'information') { const n = ground.nearestRoad(p.x, p.z, 12, vehRoad); simple(n ? 'infocol' : 'infoboard', p, {}, .4, 2); }
    else if (p.v === 'parking_entrance') { const q = settle(p, { r: 16, max: 6, ok: vehRoad, o: { foot: .5 } }); if (q) { put('signsquare', q.x, q.y, q.z, q.yaw + .9, { sign: 'parking' }); occupied.add(q.x, q.z); solid(q.x, q.z, .08, q.y); } }
  }
  await breathe();

  // --- signs along the carriageway ---
  const signs = new Near(24), signalAt = new Near(40); for (const h of signals.heads) signalAt.add(h.x, h.z);
  /** Sign on the right of traffic driving with heading yaw at centre-line point (x,z). */
  function roadSign(type, sign, x, y, z, yaw, hw, gap = 14) { const rx = -Math.cos(yaw), rz = Math.sin(yaw); if (signs.any(x + rx * hw, z + rz * hw, gap, v => v === sign)) return; const q = slide(x + rx * (hw + .45), z + rz * (hw + .45), y, rx, rz, 2, { foot: .5, rad: .06 }); if (!q) return; const h = gy(q[0], q[1], y); if (Math.abs(h - y) > 1.2) return; put(type, q[0], h, q[1], yaw + Math.PI, { sign }); signs.add(x + rx * hw, z + rz * hw, sign); occupied.add(q[0], q[1]); solid(q[0], q[1], .07, h); }
  for (const p of world.points) { if (p.v !== 'crossing' || signalAt.any(p.x, p.z, 30)) continue; const n = ground.nearestRoad(p.x, p.z, 4, r => /^(primary|secondary|tertiary|residential)/.test(r.k) && !r.bridge); if (!n) continue; const back = 1.8, one = n.road.oneway === 'yes'; roadSign('signsquare', 'crossing', n.x - Math.sin(n.yaw) * back, n.y, n.z - Math.cos(n.yaw) * back, n.yaw, n.road.w / 2); if (!one) roadSign('signsquare', 'crossing', n.x + Math.sin(n.yaw) * back, n.y, n.z + Math.cos(n.yaw) * back, n.yaw + Math.PI, n.road.w / 2); }
  await breathe();
  const nodes = new Map(); world.roads.forEach(r => { if (r.tunnel || r.area || RAIL.test(r.k)) return; r.n.forEach((n, i) => (nodes.get(n) ?? nodes.set(n, []).get(n)).push([r, i])); });
  /** Unit vector leaving vertex i of road r in direction s. */
  const leave = (r, i, s) => { const j = i + s, dx = r.p[j * 3] - r.p[i * 3], dz = r.p[j * 3 + 2] - r.p[i * 3 + 2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l, l]; };
  const along = (r, i, s, d) => { for (; ;) { const j = i + s; if (j < 0 || j >= r.n.length) return null; const [ux, uz, l] = leave(r, i, s); if (d <= l) { const t = d / l; return [r.p[i * 3] + ux * d, r.p[i * 3 + 1] + (r.p[j * 3 + 1] - r.p[i * 3 + 1]) * t, r.p[i * 3 + 2] + uz * d, ux, uz]; } d -= l; i = j; } };
  const corners = []; guard = 0;
  for (const list of nodes.values()) {
    if (list.length < 2) continue; if ((++guard & 255) === 0) await breathe(); const veh = list.filter(([r]) => mainRoad(r)), hwMax = Math.max(0, ...veh.map(([r]) => r.w / 2));
    // bollards and a sign where a pedestrian street starts
    if (veh.length) for (const [r, i] of list) { if (r.k !== 'pedestrian' || r.bridge || (i !== 0 && i !== r.n.length - 1)) continue; const s = i === 0 ? 1 : -1, q = along(r, i, s, hwMax + 1.5); if (!q) continue; const [x, y, z, ux, uz] = q, px = -uz, pz = ux; let n = 0;
      for (const a of [-3, -1.5, 0, 1.5, 3]) { const bx = x + px * a, bz = z + pz * a; if (ground.nearestRoad(bx, bz, 9, vehRoad)?.d < 0 || collide.buildingAt(bx, bz) || occupied.any(bx, bz, .7)) continue; const v = ground.nearestRoad(bx, bz, 12, vehRoad); if (v && v.d < v.road.w / 2 + .5) continue; const t = ground.nearestRoad(bx, bz, 3, k => RAIL.test(k.k)); if (t && t.d < 2.1) continue; const h = gy(bx, bz, y); put('bollard', bx, h, bz, 0); occupied.add(bx, bz); solid(bx, bz, .1, h, .9); n++; }
      if (n) roadSign('signsquare', 'pedestrian', x, y, z, Math.atan2(ux, uz), 2.6, 20); }
    for (const [r, i] of list) { if (!mainRoad(r) || r.bridge) continue; const start = i === 0, end = i === r.n.length - 1; if (!start && !end) continue; const others = veh.filter(([q]) => q !== r && q.name !== r.name); if (!others.length) continue; const s = start ? 1 : -1, hw = Math.max(...others.map(([q]) => q.w / 2)), q = along(r, i, s, hw + 2.2); if (!q) continue; const [x, y, z, ux, uz] = q;
      if ((r.oneway === 'yes' && end) || (r.oneway === '-1' && start)) { if (!BIG.test(r.k)) roadSign('signdisc', 'noentry', x, y, z, Math.atan2(ux, uz), r.w / 2, 12); }
      else if (r.k === 'residential' && r.maxspeed === '30' && others.some(([q]) => BIG.test(q.k))) roadSign('signdisc', 'speed30', x, y, z, Math.atan2(ux, uz), r.w / 2, 30);
      else if (r.k === 'living_street') roadSign('signsquare', 'living', x, y, z, Math.atan2(ux, uz), r.w / 2, 30);
      if (BIG.test(others[0][0].k) && !BIG.test(r.k) && !signalAt.any(x, z, 35)) { const g = along(r, i, s, hw + 1.2); if (g) roadSign('signtri', 'yield', g[0], g[1], g[2], Math.atan2(-g[3], -g[4]), r.w / 2, 12); } }
    // corners for street name plates
    const x = list[0][0].p[list[0][1] * 3], z = list[0][0].p[list[0][1] * 3 + 2]; if (inOldTown(x, z) || Math.hypot(x + 700, z - 1500) < 450) { const names = new Set(list.map(([r]) => r.name).filter(Boolean)); if (names.size > 1 || list.length > 2 && names.size) for (const [r, i] of list) if (r.name && !r.bridge && !/^(service|steps)$/.test(r.k) && !/Tunnel|Parking|Passage|Centre|Entrée|Sortie/.test(r.name)) for (const s of [1, -1]) if (r.n[i + s] !== undefined) corners.push([r, i, s]); }
  }
  // --- blue name plates on the first wall of each street ---
  const plates = new Near(32);
  for (const [r, i, s] of corners) for (const d of [4, 6.5, 9.5, 13, 17]) { const q = along(r, i, s, d); if (!q) break; const [x, y, z, ux, uz] = q; let ok = false; for (const k of [1, -1]) { const w = wall(x, z, -uz * k, ux * k, 9); if (!w || w.len < 1.6 || w.d < 1.2 || claimed.has(w.b.i) || w.b.e - y < 4 || w.b.t?.building === 'roof' || Math.abs(w.nx * ux + w.nz * uz) > .35 || w.u * w.len < .6 || (1 - w.u) * w.len < .6) continue; if (plates.any(w.x, w.z, 26, v => v === r.name) || plates.any(w.x, w.z, 1.2) || lampsAt.any(w.x, w.z, 1)) { ok = true; break; } // slide to the end of the wall nearest the corner: piers and fascias, not shop windows
        const tx = w.nz, tz = -w.nx, jx = r.p[i * 3], jz = r.p[i * 3 + 2], sgn = Math.sign((jx - w.x) * tx + (jz - w.z) * tz) || 1, room = Math.max(0, Math.min(7, wallEnd(w, tx * sgn, tz * sgn) - .62)), wx = w.x + tx * sgn * room, wz = w.z + tz * sgn * room;
        if (!collide.buildingAt(wx - w.nx * .3, wz - w.nz * .3)) continue;
        plates.add(wx, wz, r.name); put('plate', wx + w.nx * .05, gy(wx + w.nx * .4, wz + w.nz * .4, y) + 3.32, wz + w.nz * .05, Math.atan2(w.nx, w.nz), { label: ['street', r.name] }); ok = true; break; } if (ok) break; }
  await breathe();

  // --- direction posts at squares and viewpoints ---
  const posts = []; for (const a of world.areas) if (a.k === 'square' && a.name) posts.push([a.p[0], a.p[1]]); for (const p of world.points) if (p.v === 'viewpoint') posts.push([p.x, p.z]); posts.push([-1010, 548], [-900, 610], [-690, 560], [-560, 1590], [-480, 760], [-20, 330], [-640, 160], [-860, 400]); const fingers = new Near(60);
  for (const [x, z] of posts) { if (edge(x, z) || fingers.any(x, z, 70)) continue; const q = settle({ x, z, y: ground.terrain(x, z) }, { r: 20, max: 5 }); if (!q) continue; fingers.add(x, z); put('fingerpost', q.x, q.y, q.z, 0); occupied.add(q.x, q.z); solid(q.x, q.z, .09, q.y); PLACES.map(([n, a, b]) => [n, a - q.x, b - q.z, Math.hypot(a - q.x, b - q.z)]).filter(p => p[3] > 220).sort((a, b) => a[3] - b[3]).slice(0, 4).forEach(([n, dx, dz], i) => put('finger', q.x, q.y + 2.72 - i * .24, q.z, Math.atan2(dx, dz), { label: ['finger', n] })); }
  // --- telephone/info columns on the bigger squares and main streets are the mapped `infocol` ones ---
  return { items, solids, docks, lights, glows, signals };
}
