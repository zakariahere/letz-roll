// Lane network built from the OSM road graph. No three.js here, so Node tests can run it.
// chain = stretch of road between two decision nodes; link = one driving direction of a chain;
// junction = one or more decision nodes that sit so close together that cars must cross them in one go.
import { clamp } from '../../core/util.js';

export const RANK = { motorway: 7, motorway_link: 6, trunk: 6, trunk_link: 5, primary: 5, primary_link: 4.5, secondary: 4, secondary_link: 3.5, tertiary: 3, tertiary_link: 2.8, unclassified: 2, residential: 1, living_street: 0 };
const SPEED = { motorway: 90, trunk: 70, primary: 50, secondary: 50, tertiary: 50, unclassified: 40, residential: 30, living_street: 20 };
const MIN_LINK = 14;

export function buildNetwork(world, ground, collide = null) {
  const half = world.meta.half, motor = [], portals = new Set();
  for (const r of world.roads) {
    if (!(r.k in RANK) || r.area) continue;
    if (r.tunnel && !r.passage) { portals.add(r.n[0]); portals.add(r.n.at(-1)); continue; }
    const both = !r.oneway || r.oneway === 'no';
    if (both && r.w < 4.8) continue; // two cars cannot pass each other here
    if (collide && RANK[r.k] <= 2 && !r.passage && squeezed(collide, ground, r)) continue;
    motor.push(r);
  }
  // 1. pieces between nodes that more than one road uses
  const uses = new Map(), use = n => uses.set(n, (uses.get(n) ?? 0) + 1), pos = new Map();
  for (const r of motor) r.n.forEach((n, i) => { use(n); if (i === 0 || i === r.n.length - 1) use(n); });
  const pieces = [], ends = new Map();
  for (const r of motor) {
    const total = Math.max(1, parseInt(r.lanes) || (r.w > 9 ? 3 : 2)), one = r.oneway === 'yes' || r.oneway === '-1';
    const n = one ? clamp(parseInt(r.lanes) || Math.floor(r.w / 3), 1, 4) : clamp(Math.floor(total / 2), 1, 3);
    const nf = r.oneway === '-1' ? 0 : n, nb = r.oneway === 'yes' ? 0 : n;
    const speed = clamp(parseInt(r.maxspeed) || SPEED[r.k.replace('_link', '')], 10, 100) / 3.6;
    let from = 0;
    for (let i = 1; i < r.n.length; i++) {
      if (i < r.n.length - 1 && uses.get(r.n[i]) < 2) continue;
      const pts = []; for (let j = from; j <= i; j++) pts.push([r.p[j * 3], r.p[j * 3 + 1], r.p[j * 3 + 2], r.w, r.bridge ? 1 : 0]);
      const p = { r, a: r.n[from], b: r.n[i], pts, nf, nb, rank: RANK[r.k], speed, L: length(pts) }; from = i;
      if (p.L < .05) continue;
      pieces.push(p); pos.set(p.a, pts[0]); pos.set(p.b, pts.at(-1));
      for (const e of [p.a, p.b]) (ends.get(e) ?? ends.set(e, []).get(e)).push(p);
    }
  }
  // 2. walk through plain nodes to form chains
  const through = n => { const e = ends.get(n); if (e.length !== 2 || e[0] === e[1]) return false; const [p, q] = e, flip = (p.b === n) !== (q.a === n); return flip ? p.nf === q.nb && p.nb === q.nf : p.nf === q.nf && p.nb === q.nb; };
  const chains = [], seen = new Set();
  const flipPiece = p => ({ ...p, a: p.b, b: p.a, nf: p.nb, nb: p.nf, pts: [...p.pts].reverse() });
  for (const [n] of ends) {
    if (through(n)) continue;
    for (const start of ends.get(n)) {
      if (seen.has(start)) continue; seen.add(start);
      let raw = start, p = start.a === n ? start : flipPiece(start); const c = { a: n, b: p.b, nf: p.nf, nb: p.nb, pts: [...p.pts], rank: p.rank, speed: p.speed, kinds: new Set([p.r.k]), roads: [p.r], bridge: !!p.r.bridge };
      while (through(c.b)) {
        const e = ends.get(c.b), q = e[0] === raw ? e[1] : e[0]; if (seen.has(q)) break; seen.add(q); raw = q;
        const o = q.a === c.b ? q : flipPiece(q); c.pts.push(...o.pts.slice(1)); c.b = o.b; c.rank = Math.max(c.rank, o.rank); c.speed = Math.min(c.speed, o.speed); c.kinds.add(q.r.k); c.roads.push(q.r); c.bridge ||= !!q.r.bridge;
      }
      c.L = length(c.pts); c.id = chains.length; c.hw = Math.max(...c.pts.map(q => q[3])) / 2; chains.push(c);
    }
  }
  // 3. trim the arms of each junction so waiting cars stay clear, and fold short chains into the junction
  const parent = new Map(), find = n => { let p = n; while ((parent.get(p) ?? p) !== p) p = parent.get(p); parent.set(n, p); return p; };
  const at = new Map(); for (const c of chains) for (const n of c.a === c.b ? [c.a] : [c.a, c.b]) (at.get(n) ?? at.set(n, []).get(n)).push(c);
  let groups;
  const nearNode = new Map();
  for (const c of chains) { nearNode.set(c, [head(c.pts, 64), head([...c.pts].reverse(), 64)]); }
  for (let pass = 0; pass < 6; pass++) {
    groups = new Map(); for (const n of at.keys()) { const g = find(n); (groups.get(g) ?? groups.set(g, []).get(g)).push(n); }
    let merged = false;
    for (const [g, ns] of groups) {
      const arms = []; for (const n of ns) for (const c of at.get(n)) { if (c.a === n) arms.push([c, 0]); if (c.b === n) arms.push([c, 1]); }
      for (const [c, end] of arms) {
        if (c.inner) continue;
        const mine = nearNode.get(c)[end]; let t = 1.5;
        if (arms.length > 1) for (; t < 48; t += 1) {
          const q = along(mine, t); let clear = true;
          for (const [o, oe] of arms) { if (o === c && oe === end) continue; if (dist2(nearNode.get(o)[oe], q[0], q[2]) < (c.hw + o.hw + 1.3) ** 2) { clear = false; break; } }
          if (clear) break;
        }
        end ? c.tb = t : c.ta = t;
      }
    }
    for (const c of chains) if (!c.inner && c.L - c.ta - c.tb < MIN_LINK) {
      const dead = n => at.get(n).length === 1;
      if (dead(c.a) || dead(c.b)) { const k = Math.max(0, (c.L - 3) / (c.ta + c.tb)); if (k < 1) { c.ta *= k; c.tb *= k; } continue; }
      c.inner = true; const a = find(c.a), b = find(c.b); if (a !== b) parent.set(a, b); merged = true;
    }
    if (!merged) break;
  }
  // 4. junctions and directed links
  const junctions = new Map();
  const J = n => { const g = find(n); let j = junctions.get(g); if (!j) { const p = pos.get(g); junctions.set(g, j = { id: junctions.size, x: p[0], z: p[2], ins: [], outs: [], inner: new Map(), holds: [], signal: null, nodes: 0 }); } return j; };
  const links = [], edge = p => Math.max(Math.abs(p[0]), Math.abs(p[2])) > half - 25;
  for (const n of at.keys()) J(n).nodes++;
  for (const c of chains) for (const dir of [0, 1]) {
    const n = dir ? c.nb : c.nf; if (!n) continue;
    const pts = dir ? [...c.pts].reverse() : c.pts, a = dir ? c.b : c.a, b = dir ? c.a : c.b;
    const l = { chain: c, dir, pts, a, b, n, both: c.nf > 0 && c.nb > 0, rank: c.rank, speed: c.speed, L: c.L };
    if (c.inner) { const m = J(a).inner; (m.get(a) ?? m.set(a, []).get(a)).push(l); continue; }
    l.id = links.length; l.t0 = dir ? c.tb : c.ta; l.t1 = dir ? c.ta : c.tb; l.from = J(a); l.to = J(b); l.len = c.L - l.t0 - l.t1; l.lanes = []; l.routes = null; l.signals = [];
    l.exit = at.get(b).length === 1 && (portals.has(b) || edge(pos.get(b)));
    links.push(l); l.to.ins.push(l); l.from.outs.push(l);
  }
  // 5. routes across each junction, then drop links that only lead to dead ends
  for (const l of links) l.routes = l.exit ? [] : routes(l);
  for (const l of links) l.alive = l.len > 3;
  const prune = () => { for (let ch = true; ch;) { ch = false; for (const l of links) if (l.alive && !l.exit && !l.routes.some(r => r.out.alive)) { l.alive = false; ch = true; } } };
  prune(); const probe = { ground, collide }; dropOverlaps(probe, links); prune();
  for (const l of links) l.routes = l.routes.filter(r => r.out.alive);
  const net = { links, junctions: [...junctions.values()], chains, ground, collide };
  attachSignals(net, world);
  return net;
}

/** A few mapped ways run almost on top of each other: keep the more important one. */
function dropOverlaps(net, links) {
  const grid = new Map(), key = (i, j) => i * 9973 + j;
  for (const l of links) if (l.alive) for (let k = 0; k < l.n; k++) { const p = lanePath(net, l, k); l.bend = Math.max(l.bend ?? 0, ...p.k.map(Math.abs)); for (let i = 0; i < p.n; i++) { const c = key(Math.floor(p.x[i] / 4), Math.floor(p.z[i] / 4)); (grid.get(c) ?? grid.set(c, []).get(c)).push(p, i); } }
  for (const l of links) if (l.alive) for (const p of l.lanes) for (let i = 0; i < p.n && l.alive; i++) { const a = Math.floor(p.x[i] / 4), b = Math.floor(p.z[i] / 4);
    for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const g = grid.get(key(a + u, b + v)); if (!g) continue; for (let m = 0; m < g.length; m += 2) { const q = g[m], j = g[m + 1], o = q.link; if (o === l || !o.alive || Math.abs(q.y[j] - p.y[i]) > 3 || Math.hypot(q.x[j] - p.x[i], q.z[j] - p.z[i]) > 2.2) continue; (o.rank < l.rank || (o.rank === l.rank && o.len < l.len) ? o : l).alive = false; } } }
}

function routes(l) { // shortest way through the junction to every exit
  const j = l.to, best = new Map([[l.b, { d: 0, via: [] }]]), queue = [l.b], out = [];
  while (queue.length) { queue.sort((a, b) => best.get(a).d - best.get(b).d); const n = queue.shift(), s = best.get(n); for (const e of j.inner.get(n) ?? []) { const d = s.d + e.L; if (e.chain === s.via.at(-1)?.chain) continue; if (d < 170 && d < (best.get(e.b)?.d ?? 1e9)) { best.set(e.b, { d, via: [...s.via, e] }); queue.push(e.b); } } }
  const hi = heading(l.pts, l.L - l.t1);
  for (const o of j.outs) {
    const s = best.get(o.a); if (!s || o.chain === l.chain) continue;
    const ho = heading(o.pts, o.t0), turn = Math.atan2(Math.sin(ho - hi), Math.cos(ho - hi)); // + = left, because yaw grows from south to east
    if (Math.abs(turn) > 2.55) continue;
    out.push({ in: l, out: o, via: s.via, d: s.d, turn, paths: [] });
  }
  return out;
}

function attachSignals(net, world) {
  const cell = 4, grid = new Map(), key = (x, z) => Math.floor(x / cell) * 65536 + Math.floor(z / cell);
  const sig = world.points.filter(p => p.k === 'highway' && p.v === 'traffic_signals').map(p => ({ x: p.x, z: p.z, y: p.y, group: 0, junction: null }));
  net.crossings = world.points.filter(p => p.k === 'highway' && p.v === 'crossing').map(p => ({ x: p.x, z: p.z }));
  for (const s of sig) { const k = key(s.x, s.z); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
  const near = (x, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const s of grid.get(key(x + i * cell, z + j * cell)) ?? []) if (Math.hypot(s.x - x, s.z - z) < .8) return s; return null; };
  for (const l of net.links) {
    let d = 0; for (let i = 0; i < l.pts.length; i++) { if (i) d += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][2] - l.pts[i - 1][2]); const s = near(l.pts[i][0], l.pts[i][2]); if (!s) continue; const left = l.L - d; if (left < 45 && l.to.ins.length > 1 && !l.exit) { l.signals = [{ s, at: Math.min(l.len, d - l.t0) }]; l.to.signal ??= {}; } else if (d > l.t0 + 6 && left > 6) l.signals.push({ s, at: d - l.t0, solo: true }); }
  }
  for (const j of net.junctions) { const inner = [...j.inner.values()].flat(); if (inner.some(l => l.pts.some(p => near(p[0], p[2])))) j.signal ??= {}; }
  for (const j of net.junctions) {
    if (!j.signal) continue; const main = [...j.ins].sort((a, b) => b.rank - a.rank || b.L - a.L)[0]; if (!main) continue; const h0 = heading(main.pts, main.L - main.t1);
    j.signal.offset = (j.id * 7.3) % 40;
    for (const l of j.ins) { const h = heading(l.pts, l.L - l.t1) - h0; l.group = Math.abs(Math.cos(h)) > .7 ? 0 : 1; if (!l.signals.some(s => !s.solo)) l.signals.push({ s: null, at: l.len }); for (const s of l.signals) if (s.s && !s.solo) { s.s.junction = j; s.s.group = l.group; } }
  }
  net.signals = sig;
}

// ---- geometry -------------------------------------------------------------
const length = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); return L; };
const head = (p, d) => { const o = [p[0]]; for (let i = 1; i < p.length && d > 0; i++) { o.push(p[i]); d -= Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); } return o; };
function along(p, s) { for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); if (s <= l || i === p.length - 1) { const t = l ? clamp(s / l, 0, 1) : 0; return p[i].map((v, k) => k === 4 ? Math.max(p[i - 1][4], v) && (p[i][4] && p[i - 1][4]) : p[i - 1][k] + (v - p[i - 1][k]) * t); } s -= l; } return p[0]; }
function heading(p, s) { const a = along(p, Math.max(0, s - 3)), b = along(p, s + 3); return Math.atan2(b[0] - a[0], b[2] - a[2]); }
function dist2(p, x, z) { let b = 1e9; for (let i = 1; i < p.length; i++) { const ax = p[i - 1][0], az = p[i - 1][2], dx = p[i][0] - ax, dz = p[i][2] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), u = ax + dx * t - x, v = az + dz * t - z; b = Math.min(b, u * u + v * v); } return b; }
/** Metres to the right of the centre line for a lane (0 = nearest the kerb). */
const laneOffset = (l, w, k) => l.both ? Math.max(1.4, w / 2 / l.n) * (l.n - .5 - k) : w / l.n * ((l.n - 1) / 2 - k);

/** A lane between two houses that leaves no room for a car: only people and bikes go there. */
function squeezed(collide, ground, r) {
  const p = r.p, wall = (x, z, y) => { const b = collide.buildingAt(x, z); return !!b && y + .5 < b.r - .3 && !b.t?.min_height; };
  for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dz = p[i + 2] - p[i - 1], l = Math.hypot(dx, dz); if (l < .1) continue; const n = Math.ceil(l), nx = -dz / l, nz = dx / l;
    for (let k = 0; k <= n; k++) { const t = k / n, x = p[i - 3] + dx * t, z = p[i - 1] + dz * t, y = p[i - 2] + (p[i + 1] - p[i - 2]) * t; let a = 0, b = 0; while (a < 2.8 && !wall(x + nx * a, z + nz * a, y)) a += .2; while (b < 2.8 && !wall(x - nx * b, z - nz * b, y)) b += .2; if (a < 2.8 && b < 2.8 && a + b < 2.8) return true; } }
  return false;
}

/** Mapped streets sometimes graze a house, and turning cars cut corners: bend the line away from walls, by 1.2 m at most. */
function keepOff(collide, x, y, z, n, ds, pinned) {
  const s = new Float32Array(n), nx = new Float32Array(n), nz = new Float32Array(n); let any = false;
  const wall = (px, pz, h) => { for (const b of collide.grid.at(px, pz)) { const q = b.bb; if (px < q[0] || px > q[2] || pz < q[1] || pz > q[3] || h > b.r - .3 || b.t?.min_height) continue; if (collide.buildingAt(px, pz) === b) return true; } return false; };
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), hx = x[b] - x[a], hz = z[b] - z[a], l = Math.hypot(hx, hz) || 1; nx[i] = -hz / l; nz[i] = hx / l;
    const at = o => wall(x[i] + nx[i] * o, z[i] + nz[i] * o, y[i] + .5), r = at(1.4), q = at(-1.4); if (r === q) continue; // both sides: a passage through a house
    const k = r ? 1 : -1; let d = .3; while (d < 1.2 && at(k * (1.4 - d))) d += .3; s[i] = -k * d; any = true;
  }
  if (!any) return; const ease = .1 * ds; // spread the shift so the wheel turns gently
  for (let i = 1; i < n; i++) if (Math.abs(s[i]) < Math.abs(s[i - 1]) - ease) s[i] = s[i - 1] - Math.sign(s[i - 1]) * ease;
  for (let i = n - 2; i >= 0; i--) if (Math.abs(s[i]) < Math.abs(s[i + 1]) - ease) s[i] = s[i + 1] - Math.sign(s[i + 1]) * ease;
  for (let i = 0; i < n; i++) { const m = pinned ? .3 * ds * Math.min(i, n - 1 - i) : 9, v = clamp(s[i], -m, m); x[i] += nx[i] * v; z[i] += nz[i] * v; }
}

/** Evenly sampled driving line with height and a speed limit that respects the bends. */
function makePath(net, pts, speed, step, extra) {
  const n0 = pts.length; let L = 0; const cum = [0]; for (let i = 1; i < n0; i++) cum.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const n = Math.max(3, Math.ceil(L / step) + 1), ds = L / (n - 1), x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), v = new Float32Array(n), k = new Float32Array(n);
  for (let i = 0, j = 1; i < n; i++) { const s = i * ds; while (j < n0 - 1 && cum[j] < s) j++; const t = clamp((s - cum[j - 1]) / (cum[j] - cum[j - 1] || 1), 0, 1), a = pts[j - 1], b = pts[j]; x[i] = a[0] + (b[0] - a[0]) * t; z[i] = a[2] + (b[2] - a[2]) * t; const h = a[1] + (b[1] - a[1]) * t; if (a[4] && b[4]) y[i] = h; else { const g = net.ground.height(x[i], z[i], h + .3); y[i] = g > h + 3 || g < h - 1.3 ? h : g; } }
  if (net.collide) keepOff(net.collide, x, y, z, n, ds, !!extra.route);
  for (let pass = 0; pass < 3; pass++) { let p = y[0]; for (let i = 1; i < n - 1; i++) { const c = y[i]; y[i] = (p + 2 * c + y[i + 1]) / 4; p = c; } }
  const w = Math.max(1, Math.round(2.2 / ds));
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - w), b = Math.min(n - 1, i + w); let turn = 0; if (b - i && i - a) { const h1 = Math.atan2(x[i] - x[a], z[i] - z[a]), h2 = Math.atan2(x[b] - x[i], z[b] - z[i]); turn = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)) / ((b - a) / 2 * ds); } k[i] = turn; v[i] = Math.min(speed, Math.max(2.2, Math.sqrt(2.1 / Math.max(1e-4, Math.abs(turn))))); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 1.6 * ds));
  return { n, ds, L, x, y, z, v, k, cars: [], ...extra };
}

let pathId = 0;
export function lanePath(net, l, k) {
  k = Math.min(k, l.n - 1); if (l.lanes[k]) return l.lanes[k];
  // resample the centre line, soften the corners, then shift sideways
  const n = Math.max(3, Math.ceil(l.len / 2) + 1), c = []; for (let i = 0; i < n; i++) c.push([...along(l.pts, l.t0 + l.len * i / (n - 1))]);
  for (let pass = 0; pass < 4; pass++) { const o = c.map(p => p.slice()); for (let i = 1; i < n - 1; i++) for (const q of [0, 2]) c[i][q] = (o[i - 1][q] + 2 * o[i][q] + o[i + 1][q]) / 4; }
  // oncoming traffic gets more room in the bends, or buses would clip each other
  const wide = c.map((p, i) => { if (!i || i === n - 1) return 0; const a = c[i - 1], b = c[i + 1], t = Math.atan2(p[0] - a[0], p[2] - a[2]) - Math.atan2(b[0] - p[0], b[2] - p[2]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) / (l.len / (n - 1)); });
  for (let pass = 0; pass < 4; pass++) { const o = wide.slice(); for (let i = 0; i < n; i++) wide[i] = Math.max(o[i] * .95, ((o[i - 1] ?? o[i]) + (o[i + 1] ?? o[i])) / 2); }
  const pts = c.map((p, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1, off = laneOffset(l, p[3], k) + (l.both ? Math.min(.5, wide[i] * 5) : 0); return [p[0] - dz / d * off, p[1], p[2] + dx / d * off, 0, p[4]]; });
  for (let i = 1; i < n - 1; i++) { const a = pts[i - 1], b = pts[i + 1]; if ((b[0] - a[0]) * (c[i + 1][0] - c[i - 1][0]) + (b[2] - a[2]) * (c[i + 1][2] - c[i - 1][2]) < 0) { pts[i][0] = (a[0] + b[0]) / 2; pts[i][2] = (a[2] + b[2]) / 2; } }
  return l.lanes[k] = makePath(net, pts, l.speed, 1.5, { id: pathId++, link: l, lane: k });
}

/** Curve across a junction from one lane to another. */
export function crossPath(net, route, kin, kout) {
  const key = kin * 4 + kout; if (route.paths[key]) return route.paths[key];
  const a = lanePath(net, route.in, kin), b = lanePath(net, route.out, kout), e = a.n - 1, knots = [];
  const dirOf = (p, i, j) => { const dx = p.x[j] - p.x[i], dz = p.z[j] - p.z[i], d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; };
  knots.push([a.x[e], a.y[e], a.z[e], ...dirOf(a, Math.max(0, e - 2), e)]);
  const end = [b.x[0], b.y[0], b.z[0], ...dirOf(b, 0, Math.min(2, b.n - 1))];
  let bridge = 0;
  for (const v of route.via) {
    const m = v.L < 15 ? 1 : Math.floor(v.L / 8);
    for (let i = 0; i < m; i++) { const s = v.L * (i + .5) / m, q = along(v.pts, s), h = heading(v.pts, s), dx = Math.sin(h), dz = Math.cos(h), off = laneOffset(v, q[3], Math.min(kin, v.n - 1)); knots.push([q[0] - dz * off, q[1], q[2] + dx * off, dx, dz]); }
    if (v.chain.bridge) bridge = 1;
  }
  knots.push(end);
  for (let i = 1; i < knots.length - 1;) { // drop knots that would make the car double back
    const p = knots[i - 1], q = knots[i], d = Math.hypot(q[0] - p[0], q[2] - p[2]), r = knots.at(-1), dr = Math.hypot(r[0] - q[0], r[2] - q[2]);
    const fwd = ((q[0] - p[0]) * p[3] + (q[2] - p[2]) * p[4]) / (d || 1), last = ((r[0] - q[0]) * r[3] + (r[2] - q[2]) * r[4]) / (dr || 1);
    if (d < 4 || fwd < .25 || dr < 4 || (i === knots.length - 2 && last < .25)) knots.splice(i, 1); else i++;
  }
  const pts = [[knots[0][0], knots[0][1], knots[0][2], 0, bridge]];
  for (let i = 1; i < knots.length; i++) {
    const p = knots[i - 1], q = knots[i], d = Math.hypot(q[0] - p[0], q[2] - p[2]), turn = Math.acos(clamp(p[3] * q[3] + p[4] * q[4], -1, 1)), m = d * (1 + turn * .32), n = Math.max(3, Math.ceil(d / .7));
    for (let j = 1; j <= n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2; pts.push([h0 * p[0] + h1 * p[3] * m + h2 * q[0] + h3 * q[3] * m, p[1] + (q[1] - p[1]) * t, h0 * p[2] + h1 * p[4] * m + h2 * q[2] + h3 * q[4] * m, 0, bridge]); }
  }
  return route.paths[key] = makePath(net, pts, Math.min(route.in.speed, route.out.speed), .8, { id: pathId++, route, in: a, out: b, junction: route.in.to, turn: route.turn });
}

/** How path q gets in the way of path p: `last` = final sample of q that is close to p, `on[i]` = sample i of q already runs along p. */
const conflicts = new Map();
export function conflict(p, q, wide) {
  const key = (p.id * 65536 + q.id) * 2 + (wide ? 1 : 0); let c = conflicts.get(key); if (c) return c;
  let last = -1; const on = new Uint8Array(q.n);
  for (let j = 0; j < q.n; j++) {
    let bd = 1e9, bi = 0; for (let i = 0; i < p.n; i++) { const d = (p.x[i] - q.x[j]) ** 2 + (p.z[i] - q.z[j]) ** 2; if (d < bd) { bd = d; bi = i; } }
    const bend = Math.max(Math.abs(q.k[j]), Math.abs(p.k[bi])), r = wide ? 2.6 + Math.min(1, bend * 9) : 2.4 + Math.min(.4, bend * 3);
    if (bd < r * r) { last = j; if (bd < 1) { const i0 = Math.max(0, bi - 1), i1 = Math.min(p.n - 1, bi + 1), j0 = Math.max(0, j - 1), j1 = Math.min(q.n - 1, j + 1), ax = p.x[i1] - p.x[i0], az = p.z[i1] - p.z[i0], bx = q.x[j1] - q.x[j0], bz = q.z[j1] - q.z[j0]; if ((ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1) > .9) on[j] = 1; } }
  }
  conflicts.set(key, c = { last: last < 0 ? -1 : last * q.ds, on }); return c;
}
