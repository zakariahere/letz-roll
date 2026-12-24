// Where every shopfront goes: snaps business points to street-facing walls. No three.js, so Node can test it.
import { Grid } from '../../core/ground.js';
import { rng } from '../../core/util.js';
import { makeNamer } from './names.js';

const KIND = {
  shop: { bakery: 'bakery', pastry: 'bakery', confectionery: 'bakery', chocolate: 'bakery', butcher: 'butcher', deli: 'grocery', cheese: 'grocery', convenience: 'grocery', supermarket: 'grocery', alcohol: 'wine', wine: 'wine', greengrocer: 'grocery', tea: 'grocery', coffee: 'cafe', kiosk: 'books', newsagent: 'books', books: 'books', stationery: 'books', hairdresser: 'hair', beauty: 'hair', cosmetics: 'hair', perfumery: 'hair', chemist: 'grocery', clothes: 'clothes', shoes: 'clothes', tailor: 'clothes', bag: 'clothes', fashion_accessories: 'clothes', second_hand: 'clothes', leather: 'clothes', fabric: 'clothes', jewelry: 'jewel', watches: 'jewel', optician: 'optic', hearing_aids: 'optic', florist: 'flower', garden_centre: 'flower', art: 'gift', gift: 'gift', toys: 'toy', antiques: 'gift', interior_decoration: 'gift', furniture: 'gift', houseware: 'gift', craft: 'gift', music: 'gift', photo: 'gift', electronics: 'gift', games: 'toy', bicycle: 'bike', sports: 'bike', travel_agency: 'gift', tattoo: 'hair', copyshop: 'books', dry_cleaning: 'clothes', laundry: 'clothes', variety_store: 'gift', department_store: 'clothes', vacant: 'vacant' },
  amenity: { restaurant: 'restaurant', cafe: 'cafe', bar: 'bar', pub: 'bar', nightclub: 'bar', biergarten: 'bar', fast_food: 'snack', ice_cream: 'gelato', pharmacy: 'pharmacy' },
  tourism: { hotel: 'hotel', guest_house: 'hotel', hostel: 'hotel' },
};
export const FOOD = new Set(['restaurant', 'cafe', 'bar', 'snack', 'gelato', 'pizza', 'port', 'asia']);
const WIDE = { hotel: 7.5, restaurant: 6.4, pizza: 5.8, port: 5.6, asia: 5.6, cafe: 5.8, bar: 5.6, grocery: 6.6, clothes: 6.2, books: 5.8, gift: 5.4, pharmacy: 5.6 };
const ROADPEN = { pedestrian: 0, living_street: 0, residential: 0, tertiary: 0, secondary: 0, primary: 0, unclassified: 1, footway: 4, cycleway: 5, service: 6, path: 9 };
/** Terrace districts: [x, z, radius]. */
export const TERRACES = { armes: [-1022, 530, 75], knuedler: [-880, 590, 95], grund: [-535, 815, 135], clausen: [90, 290, 260] };
export const zoneOf = (x, z) => { for (const k in TERRACES) { const [a, b, r] = TERRACES[k]; if (Math.hypot(x - a, z - b) < r) return k; } return null; };

export function kindOf(p) {
  let k = KIND[p.k]?.[p.v]; if (!k) return null;
  if (k === 'restaurant') { const c = p.cuisine ?? ''; if (/ital|pizza/.test(c)) k = 'pizza'; else if (/portug|brazil|spanish|tapas/.test(c)) k = 'port'; else if (/asian|chin|japan|sushi|thai|viet|korea|ramen|indian|nepal/.test(c)) k = 'asia'; }
  return k;
}

/** Straight facades of a building with their outward normal. Nearly collinear edges are joined. */
export function walls(b) {
  const p = b.p, n = p.length / 2; let A = 0; for (let i = 0, j = n - 1; i < n; j = i++) A += p[j * 2] * p[i * 2 + 1] - p[i * 2] * p[j * 2 + 1];
  const pts = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, c = (i + 1) % n, ux = p[i * 2] - p[a * 2], uz = p[i * 2 + 1] - p[a * 2 + 1], vx = p[c * 2] - p[i * 2], vz = p[c * 2 + 1] - p[i * 2 + 1], L = Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1; if (Math.abs(ux * vz - uz * vx) / L > .012 || ux * vx + uz * vz < 0) pts.push([p[i * 2], p[i * 2 + 1]]); }
  const out = []; if (pts.length < 3) return out;
  for (let i = 0; i < pts.length; i++) {
    let [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length]; const L = Math.hypot(x1 - x0, z1 - z0); if (L < 3.4) continue;
    let nx = (z1 - z0) / L, nz = -(x1 - x0) / L; if (A < 0) { nx = -nx; nz = -nz; }
    // T is "right" for someone looking at the wall from outside, so text reads along +T.
    const tx = nz, tz = -nx; if ((x1 - x0) * tx + (z1 - z0) * tz < 0) { [x0, z0, x1, z1] = [x1, z1, x0, z0]; }
    out.push({ b, x: x0, z: z0, tx, tz, nx, nz, L, runs: null });
  }
  return out;
}
const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => { const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0; };
/** Oriented rectangle overlap (separating axis). r = {cx, cz, tx, tz, nx, nz, hw, hd} */
export function rectsOverlap(a, b) {
  const dx = b.cx - a.cx, dz = b.cz - a.cz;
  for (const [ux, uz] of [[a.tx, a.tz], [a.nx, a.nz], [b.tx, b.tz], [b.nx, b.nz]]) {
    const ext = r => r.hw * Math.abs(r.tx * ux + r.tz * uz) + r.hd * Math.abs(r.nx * ux + r.nz * uz);
    if (Math.abs(dx * ux + dz * uz) >= ext(a) + ext(b)) return false;
  }
  return true;
}

export function createLayout(world, ground, collide, claimed = new Set()) {
  const wallGrid = new Grid(24), cache = new Map(), bays = [], bayGrid = new Grid(24), namer = makeNamer(world.points);
  for (const b of world.buildings) {
    if (claimed.has(b.i) || b.t?.building === 'roof' || b.t?.min_height || b.a < 25 || b.e - b.g < 3.1 || /garage|shed|church|cathedral|chapel|greenhouse|carport|hut|tower|bunker/.test(b.t?.building ?? '') || b.t?.amenity === 'place_of_worship') continue;
    wallGrid.add(b, b.bb[0], b.bb[1], b.bb[2], b.bb[3]);
  }
  const wallsOf = b => cache.get(b) ?? cache.set(b, walls(b)).get(b);
  const free = (x, z) => !collide.buildingAt(x, z);
  /** Stretches of a wall that are open to the air, with no passage or doorway road through them. */
  function runs(w) {
    if (w.runs) return w.runs; w.runs = []; let s0 = null; const cross = [];
    const mx = w.x + w.tx * w.L / 2, mz = w.z + w.tz * w.L / 2;
    for (const s of ground.roadGrid.query(mx, mz, w.L / 2 + 2)) { if (segHit(w.x, w.z, w.x + w.tx * w.L, w.z + w.tz * w.L, s.x0, s.z0, s.x1, s.z1)) { const D = (s.x1 - s.x0) * w.nx + (s.z1 - s.z0) * w.nz, t = ((w.x - s.x0) * w.nx + (w.z - s.z0) * w.nz) / (D || 1), c = (s.x0 + (s.x1 - s.x0) * t - w.x) * w.tx + (s.z0 + (s.z1 - s.z0) * t - w.z) * w.tz; cross.push([c, Math.max(1.6, s.hw + .4)]); } }
    for (let s = .35; ; s += .5) {
      const end = s > w.L - .35, x = w.x + w.tx * s, z = w.z + w.tz * s;
      const ok = !end && !cross.some(([c, h]) => Math.abs(s - c) < h) && free(x + w.nx * .4, z + w.nz * .4) && free(x + w.nx * 1.3, z + w.nz * 1.3) && free(x + w.nx * 2.6, z + w.nz * 2.6);
      if (ok && s0 === null) s0 = s; if (!ok && s0 !== null) { const e = end ? w.L - .35 : s - .5; if (e - s0 >= 3.1) w.runs.push([s0, e]); s0 = null; } if (end) break;
    }
    return w.runs;
  }
  /** Is there a street in front of this spot? Returns a penalty in metres, or null. */
  function street(x, z, nx, nz, y) {
    for (const o of [1.2, 5]) {
      const r = ground.nearestRoad(x + nx * o, z + nz * o, 13, r => !r.tunnel && !r.passage && !r.bridge && ROADPEN[r.k] !== undefined && (r.name || r.k !== 'service')); if (!r) continue;
      const dx = r.x - x, dz = r.z - z, d = Math.hypot(dx, dz), f = dx * nx + dz * nz; if (f < .6 || f < d * .45 || Math.abs(r.y - y) > 2) continue;
      let clear = true; for (let t = .15; t < 1; t += .2) if (!free(x + dx * t + nx * .3 * (1 - t), z + dz * t + nz * .3 * (1 - t))) { clear = false; break; } if (!clear) continue;
      return { pen: ROADPEN[r.road.k] + d * .15, road: r.road, d: f };
    }
    return null;
  }
  function fit(w, want, width, min) { // free interval on this wall nearest to `want`
    let best = null;
    for (const [a, b] of runs(w)) {
      let gaps = [[a, b]]; for (const o of w.taken ?? []) gaps = gaps.flatMap(([p, q]) => o[1] <= p || o[0] >= q ? [[p, q]] : [[p, o[0]], [o[1], q]]).filter(([p, q]) => q - p >= min);
      for (const [p, q] of gaps) { if (q - p < min) continue; const W = Math.min(width, q - p), c = Math.min(q - W / 2, Math.max(p + W / 2, want)), d = Math.abs(c - want); if (!best || d < best.d) best = { c, W, d }; }
    }
    return best;
  }
  const seen = new Grid(8);
  for (const p of world.points) {
    const kind = kindOf(p); if (!kind) continue; if (Math.abs(p.x) > 2380 || Math.abs(p.z) > 2380) continue;
    let dup = false; for (const q of seen.at(p.x, p.z)) if (Math.hypot(q.x - p.x, q.z - p.z) < 1) dup = true; if (dup) continue; seen.add(p, p.x - 1, p.z - 1, p.x + 1, p.z + 1);
    const seed = (Math.round(p.x * 100) * 73856093) ^ (Math.round(p.z * 100) * 19349663), R = rng(seed), own = collide.buildingAt(p.x, p.z);
    const width = Math.min(9, (WIDE[kind] ?? 4.8) * (.85 + R() * .4)), cand = [];
    for (const b of wallGrid.query(p.x, p.z, 24)) for (const w of wallsOf(b)) {
      const s = (p.x - w.x) * w.tx + (p.z - w.z) * w.tz, o = (p.x - w.x) * w.nx + (p.z - w.z) * w.nz, ds = Math.max(0, -s, s - w.L), d = Math.hypot(ds, o); if (d > 24) continue;
      cand.push({ w, s, o, score: d + (b === own ? 0 : 7) });
    }
    cand.sort((a, b) => a.score - b.score); let best = null;
    for (const c of cand.slice(0, 26)) {
      if (best && c.score > best.score) break; const w = c.w, f = fit(w, c.s, width, 3.1); if (!f) continue;
      const cx = w.x + w.tx * f.c, cz = w.z + w.tz * f.c; let lo = 1e9, hi = -1e9; const gy = [];
      for (let i = 0; i <= 6; i++) { const s = (i / 6 - .5) * f.W, y = ground.terrain(cx + w.tx * s + w.nx * .5, cz + w.tz * s + w.nz * .5); gy.push(y); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (hi - lo > 1.15 || hi - w.b.b < -.8 || w.b.e - hi < 3) continue;
      const st = street(cx, cz, w.nx, w.nz, hi); if (!st) continue;
      const score = c.score + st.pen + f.d * .6 + (hi - lo) * 3; if (score > 30 || (best && score >= best.score)) continue;
      const rect = { cx: cx + w.nx * .7, cz: cz + w.nz * .7, tx: w.tx, tz: w.tz, nx: w.nx, nz: w.nz, hw: f.W / 2, hd: .65 };
      let clash = false; for (const o of bayGrid.query(cx, cz, 8)) if (rectsOverlap(rect, o.rect)) { clash = true; break; } if (clash) continue;
      best = { score, w, f, cx, cz, lo, hi, gy, st, rect };
    }
    if (!best) continue;
    const { w, f } = best; (w.taken ??= []).push([f.c - f.W / 2 - .3, f.c + f.W / 2 + .3]);
    const bay = { kind, seed, x: best.cx, z: best.cz, y: best.hi, lo: best.lo, gy: best.gy, w: f.W, tx: w.tx, tz: w.tz, nx: w.nx, nz: w.nz, yaw: Math.atan2(w.nx, w.nz), top: w.b.e, b: w.b, wall: w, s: f.c, rect: best.rect, door: 0, road: best.st.road.k, roadD: best.st.d, zone: zoneOf(best.cx, best.cz) };
    const side = Math.max(0, f.W / 2 - 1.15); bay.door = kind === 'hotel' || (f.W > 5.4 && R() < .5) ? 0 : (R() < .5 ? -1 : 1) * side;
    bays.push(bay); bayGrid.add(bay, bay.x - 6, bay.z - 6, bay.x + 6, bay.z + 6);
  }
  const hung = new Grid(8);
  for (const b of bays) {
    b.name = namer(b.kind, b.seed); if (b.kind === 'vacant') continue;
    // the trade sign hangs away from the door, but two signs never share a bracket: try the other end, then go without
    const side = b.door > .1 ? 1 : -1; b.signS = null;
    for (const s of [side, -side].map(q => q * (b.w / 2 - .12))) { const x = b.x + b.tx * s + b.nx * .85, z = b.z + b.tz * s + b.nz * .85; let clash = false; for (const o of hung.query(x, z, 2)) if (Math.hypot(o.x - x, o.z - z) < 1.7) clash = true; if (clash) continue; hung.add({ x, z }, x, z, x, z); b.signS = s; break; }
  }
  return { bays, bayGrid };
}

/** Table groups in front of a bay: [{x,z,y,kind,yaw}] checked against walls, trees, street furniture and traffic. */
export function createTerraces(world, ground, collide, bays, posts = []) {
  const block = new Grid(8), put = (x, z, r) => block.add({ x, z, r }, x - r, z - r, x + r, z + r), T = world.trees, out = [];
  for (let i = 0; i < T.length; i += 4) { put(T[i] / 10, T[i + 1] / 10, .7); }
  for (const p of world.points) if (/bench|street_lamp|traffic_signals|waste_basket|bicycle|post_box|fountain|artwork|memorial|information|recycling|bus_stop|vending|drinking|shelter|entrance|crossing/.test(p.v)) put(p.x, p.z, p.v === 'crossing' ? 2.5 : /rental|parking|fountain|entrance|memorial/.test(p.v) ? 2 : .8);
  for (const p of posts) put(p.x, p.z, .35); // lamps and signs the furniture module has already planted
  const ok = (b, x, z, r, lane = 0) => {
    for (const q of block.query(x, z, r + 2.5)) if (Math.hypot(q.x - x, q.z - z) < q.r + r) return false;
    for (let a = 0; a < 6; a++) if (collide.buildingAt(x + Math.cos(a * 1.047) * r, z + Math.sin(a * 1.047) * r)) return false;
    if (Math.abs(ground.height(x, z) - b.y) > 1.1 || Math.abs(ground.terrain(x + r, z) - ground.terrain(x - r, z)) > .3 || Math.abs(ground.terrain(x, z + r) - ground.terrain(x, z - r)) > .3) return false;
    // keep a riding lane: pedestrian ways are clear only near their middle, streets over their full width
    for (const q of ground.roadGrid.query(x, z, 14)) if (!q.r.area && ground.project(q, x, z).d < (lane || (/pedestrian|footway|path|living|steps/.test(q.r.k) ? (b.zone === 'armes' || b.zone === 'knuedler' ? 1 : .7) : q.hw + .3)) + r) return false;
    return true;
  };
  for (const b of bays) {
    if (!FOOD.has(b.kind) || !(b.zone || /pedestrian|living|footway/.test(b.road))) continue;
    const R = rng(b.seed ^ 77), at = (s, o) => [b.x + b.tx * s + b.nx * o, b.z + b.tz * s + b.nz * o], n = Math.max(1, Math.floor((b.w - .4) / 1.95)), items = [];
    for (let row = 0; b.zone && row < (b.zone === 'armes' || b.zone === 'knuedler' ? 3 : 2); row++) for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 1.95, o = 1.75 + row * 1.95; if (row === 0 && Math.abs(s - b.door) < 1.25) continue;
      const [x, z] = at(s, o); if (!ok(b, x, z, .85)) continue; if (R() < .1) continue;
      items.push({ t: 'table', x, z, y: ground.height(x, z, b.y + 1), yaw: b.yaw + (R() - .5) * .3, n: R() < .35 ? 2 : 4, r: R() }); put(x, z, .8);
    }
    if (!items.length) for (let i = 0; i < n; i++) { // narrow lane: small tables tucked against the wall
      const s = (i - (n - 1) / 2) * 1.95; if (Math.abs(s - b.door) < 1.45) continue; const [x, z] = at(s, .95);
      if (b.gy.length && ok(b, x, z, .55, 1.1)) { items.push({ t: 'table', x, z, y: ground.height(x, z, b.y + 1), yaw: b.yaw, n: 2, r: .3 + R() * .7, slim: true }); put(x, z, .7); }
    }
    if (items.length > 1 && !items[0].slim) for (const sd of [-1, 1]) for (const o of [2.7]) { const [x, z] = at(sd * (b.w / 2 - .1), o); if (ok(b, x, z, .32)) { items.push({ t: 'heater', x, z, y: ground.height(x, z, b.y + 1), yaw: b.yaw, r: R() }); put(x, z, .35); if (n < 3) break; } }
    if (items.length) out.push({ b, items });
  }
  return out;
}
