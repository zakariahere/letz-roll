// Traffic simulation: car following on lanes, right of way by reserving a way through each junction. No three.js.
import { rng, clamp } from '../../core/util.js';
import { buildNetwork, lanePath, crossPath, conflict } from './network.js';

/** Body types. Metres; wb = wheelbase, fo = front overhang. */
export const TYPES = [
  { name: 'hatch', len: 4.05, wid: 1.78, wb: 2.56, fo: .8, acc: 2.2, share: .3 },
  { name: 'estate', len: 4.75, wid: 1.84, wb: 2.84, fo: .92, acc: 2.2, share: .24 },
  { name: 'suv', len: 4.6, wid: 1.9, wb: 2.72, fo: .92, acc: 2, share: .2 },
  { name: 'van', len: 5.6, wid: 2.02, wb: 3.35, fo: .98, acc: 1.6, share: .11 },
  { name: 'bus', len: 12, wid: 2.52, wb: 5.95, fo: 2.7, acc: 1.1, share: .09 },
  { name: 'cargobike', len: 2.5, wid: .85, wb: 1.8, fo: .36, acc: 1, share: .06 },
];
const BUS = 4, BIKE = 5, BRAKE = 2.4, CYCLE = 44;

export function createTraffic(world, ground, { target = 70, seed = 352, collide = null } = {}) {
  const net = buildNetwork(world, ground, collide), R = rng(seed), cars = [], pool = [], live = net.links.filter(l => l.alive);
  const CELL = 100, cells = new Map(), ck = (i, j) => i * 4096 + j; let time = 0, nextId = 1, nextHold = 1, scan = 0, ring = [], ringSum = 0, cx = 1e9, cz = 1e9;
  const stats = { spawned: 0, removed: 0, unstuck: 0 }, tmp = { x: 0, y: 0, z: 0 };
  for (const l of live) { l.mid = []; for (let s = 0, i = 0; i < l.pts.length; i++) { if (i) s += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][2] - l.pts[i - 1][2]); } }
  // spawn slots every ~25 m, found through a coarse grid
  for (const l of live) { let acc = 0, s = 0; for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], d = Math.hypot(b[0] - a[0], b[2] - a[2]); for (; acc <= s + d; acc += 25) { const t = d ? (acc - s) / d : 0, sl = acc - l.t0; if (sl < 6 || sl > l.len - 4) continue; const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, k = ck(Math.floor(x / CELL) + 64, Math.floor(z / CELL) + 64); (cells.get(k) ?? cells.set(k, []).get(k)).push({ l, s: sl, x, z, y: a[1], w: [.2, .45, .9, 1.8, 2.8, 3.6, 3, 3][Math.floor(l.rank)] * (1 + (l.n - 1) * .7) }); } s += d; } }
  const stopCell = new Map(); for (const p of world.points) if (p.k === 'highway' && p.v === 'bus_stop') { const k = ck(Math.floor(p.x / 20) + 512, Math.floor(p.z / 20) + 512); (stopCell.get(k) ?? stopCell.set(k, []).get(k)).push(p); }
  const crossCell = new Set(net.crossings.map(p => ck(Math.floor(p.x / 4) + 1024, Math.floor(p.z / 4) + 1024)));
  const nearCrossing = (x, z) => { const i = Math.floor(x / 4) + 1024, j = Math.floor(z / 4) + 1024; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (crossCell.has(ck(i + a, j + b))) return true; return false; };

  // ---- signals ----
  let external = null; // optional fn(x,z) -> 'red' | 'yellow' | 'green' from the street furniture
  const phase = (j, group) => { const t = (time + j.signal.offset) % CYCLE; return group === 0 ? (t < 20 ? 'green' : t < 23 ? 'yellow' : 'red') : (t >= 25 && t < 39 ? 'green' : t >= 39 && t < 42 ? 'yellow' : 'red'); };
  const soloPhase = s => { const t = (time + Math.abs(s.x * 3.1 + s.z * 1.7)) % 50; return t < 38 ? 'green' : t < 41 ? 'yellow' : 'red'; };
  const own = s => s.junction ? phase(s.junction, s.group) : soloPhase(s);
  const sigCell = new Map(); for (const s of net.signals) { const k = ck(Math.floor(s.x / 20) + 512, Math.floor(s.z / 20) + 512); (sigCell.get(k) ?? sigCell.set(k, []).get(k)).push(s); }
  function signalState(x, z) { let b = null, bd = 12; const i = Math.floor(x / 20) + 512, j = Math.floor(z / 20) + 512; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const s of sigCell.get(ck(i + a, j + c)) ?? []) { const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b ? own(b) : null; }
  const lightFor = (l, g) => { if (!external) return g.s ? own(g.s) : phase(l.to, l.group); const p = l.lanes[0] ?? lanePath(net, l, 0), i = Math.min(p.n - 2, Math.floor(g.at / p.ds)); return external(p.x[i], p.z[i], Math.atan2(p.x[i + 1] - p.x[i], p.z[i + 1] - p.z[i])) ?? (g.s ? own(g.s) : 'green'); };

  // ---- car bookkeeping ----
  const at = (p, s, o) => { const u = clamp(s / p.ds, 0, p.n - 1.0001), i = u | 0, t = u - i; o.x = p.x[i] + (p.x[i + 1] - p.x[i]) * t; o.y = p.y[i] + (p.y[i + 1] - p.y[i]) * t; o.z = p.z[i] + (p.z[i + 1] - p.z[i]) * t; return o; };
  function behind(c, d, o) { // point on the driven line d metres behind the front bumper
    let s = c.s - d; if (s >= 0) return at(c.path, s, o);
    for (const p of c.trail) { s += p.L; if (s >= 0) return at(p, s, o); }
    const p = c.trail.at(-1) ?? c.path; at(p, 0, o); const hx = p.x[1] - p.x[0], hz = p.z[1] - p.z[0], l = Math.hypot(hx, hz) || 1; o.x += hx / l * s; o.z += hz / l * s; return o;
  }
  const A = { x: 0, y: 0, z: 0 }, B = { x: 0, y: 0, z: 0 };
  function pose(c, dt) {
    const t = c.type; behind(c, t.fo, A); behind(c, t.fo + t.wb, B);
    const dx = A.x - B.x, dz = A.z - B.z, dy = A.y - B.y, l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz), mid = t.fo + t.wb - t.len / 2; // body centre, measured forward of the rear axle
    const u = (t.len / 2 - (t.len - t.fo - t.wb)) / l; c.x = B.x + dx * u; c.y = B.y + dy * u; c.z = B.z + dz * u; c.hx = dx / l; c.hz = dz / l; void mid;
    const dyaw = Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)); c.yaw = yaw; c.pitch = Math.atan2(dy, l);
    if (dt) { const r = c.speed > .4 ? clamp(Math.atan(dyaw / dt * t.wb / c.speed), -.6, .6) : c.steer; c.steer += (r - c.steer) * Math.min(1, dt * 8); c.lean += (clamp(-dyaw / dt * c.speed * .012, -.05, .05) - c.lean) * Math.min(1, dt * 4); }
  }
  const lanesOf = l => { for (let k = 0; k < l.n; k++) lanePath(net, l, k); return l.lanes; };

  function choose(c, l, k) { // next exit and the lane to leave in
    let sum = 0, best = null; const opts = l.routes; c.admitted = false; c.request = 0; c.block = ''; if (!opts.length) { c.next = null; return; }
    for (let relax = 0; relax < 2 && !best; relax++) for (const r of opts) {
      if (!relax && l.n > 1 && opts.length > 1 && ((k === 0 && r.turn > .6) || (k === l.n - 1 && r.turn < -.6))) continue;
      let w = (.4 + r.out.rank) * (1.6 - Math.abs(r.turn) * .45); if (c.kind === BUS) w *= (r.out.rank < 3 ? .01 : 1) * (r.out.bend > .11 ? .001 : 1) * (Math.max(...crossPath(net, r, k, Math.min(k, r.out.n - 1)).k.map(Math.abs)) > .14 ? .01 : 1); if (c.type === TYPES[BIKE] && r.out.rank > 5.5) w *= .001; if (r.out.len < 12) w *= .4;
      sum += w; if (R() * sum < w) best = r;
    }
    const n = best.out.n, kout = best.turn < -.6 ? 0 : best.turn > .6 ? n - 1 : Math.min(k, n - 1); c.next = crossPath(net, best, k, kout);
  }
  // Records say where a car is on a list (lane or junction): front position = c.odo - rec.o0. They outlive the move to the next path until the tail is clear.
  const book = (c, list, path, front, at = list.length) => { const r = { c, list, path, o0: c.odo - front, id: nextHold++ }; list.splice(at, 0, r); c.recs.push(r); return r; };
  const front = r => r.c.odo - r.o0;
  const drop = (c, i) => { const r = c.recs[i], k = r.list.indexOf(r); if (k >= 0) r.list.splice(k, 1); c.recs.splice(i, 1); };
  function enterLane(c, p) { c.lane = p; c.hold = null; choose(c, p.link, p.lane); c.stop = -1; if (c.kind === BUS) busStop(c, p); }
  function busStop(c, p) { for (let s = 20; s < p.L - 4; s += 8) { at(p, s, tmp); const i = Math.floor(tmp.x / 20) + 512, j = Math.floor(tmp.z / 20) + 512; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of stopCell.get(ck(i + a, j + b)) ?? []) { const m = Math.min(p.n - 2, Math.floor(s / p.ds)), hx = p.x[m + 1] - p.x[m], hz = p.z[m + 1] - p.z[m], l = Math.hypot(hx, hz) || 1, dx = q.x - p.x[m], dz = q.z - p.z[m], f = (dx * hx + dz * hz) / l, side = (dz * hx - dx * hz) / l; if (Math.abs(f) < 5 && side > .4 && side < 8 && s + f > 14 && s + f < p.L - 2) { c.stop = s + f; c.dwell = 7 + R() * 5; return; } } } }
  function release(c) { const i = c.recs.indexOf(c.hold); if (i >= 0) drop(c, i); c.hold = null; c.admitted = false; }
  function remove(i) { const c = cars[i]; while (c.recs.length) drop(c, 0); cars[i] = cars.at(-1); cars.pop(); c.gone = true; pool.push(c); stats.removed++; }

  function spawn(slot, type) {
    const l = slot.l, ps = lanesOf(l), k = Math.floor(R() * l.n), p = ps[type === BUS || type === BIKE ? 0 : k], T = TYPES[type], s = slot.s; if (s > p.L - 1 || s < T.len + 1) return null;
    let i = 0; for (; i < p.cars.length; i++) { const o = p.cars[i], os = front(o); if (os > s) { if (os - o.c.len - s < 9) return null; } else break; } if (i < p.cars.length && (p.cars[i].c.admitted || s - T.len - front(p.cars[i]) < 14)) return null;
    const c = pool.pop() ?? { trail: [], recs: [] }; Object.assign(c, { id: nextId++, type: T, kind: type, len: T.len, wid: T.wid, path: p, lane: p, s, odo: 0, speed: Math.min(p.v[Math.min(p.n - 1, Math.floor(s / p.ds))], l.speed) * .7, acc: 0, yaw: 0, pitch: 0, steer: 0, lean: 0, wheel: 0, hold: null, next: null, admitted: false, request: 0, still: 0, forPlayer: false, stop: -1, dwell: 0, dwelling: false, fade: 0, dying: 0, gone: false, brake: 0, turnSignal: 0, honk: 0, tint: R(), temper: .88 + R() * .2, x: 0, y: 0, z: 0, hx: 0, hz: 1, block: '' }); c.trail.length = 0;
    const ahead = i > 0 ? p.cars[i - 1].c : null; book(c, p.cars, p, s, i); choose(c, l, p.lane); if (type === BUS) { busStop(c, p); if (c.stop < s + 15) c.stop = -1; }
    if (p.L - s < c.speed ** 2 / 4) c.speed = Math.sqrt(Math.max(0, p.L - s - 1)) * 1.2; if (ahead) c.speed = Math.min(c.speed, ahead.speed + 1);
    pose(c, 0); cars.push(c); stats.spawned++; return c;
  }

  // ---- right of way ----
  const wide = c => c.kind === BUS;
  function clash(c, r) { // would r, already allowed in, get in the way of c?
    const q = r.c, h = r.path; if (h.in === c.path && front(r) < h.L * .5 && h !== c.next && front(r) < 1) return false; const k = conflict(c.next, h, wide(c) || wide(q)); if (k.last < 0) return false;
    const f = front(r), n = h.n - 1; if (f - q.len > k.last + .5) return false; if (h.in === c.path && f < 6) return false; if (f <= 0 || wide(c) || wide(q)) return true;
    return !(k.on[Math.min(n, Math.floor(Math.max(0, f - q.len + 1.2) / h.ds))] && k.on[Math.min(n, Math.floor(f / h.ds))]);
  }
  function admit(c, dist) {
    const n = c.next, j = n.junction; if (!c.request) c.request = time; c.block = '';
    const out = n.out, tail = out.cars.at(-1); let free = tail ? front(tail) - tail.c.len + tail.c.speed ** 2 / 5 : 1e3; for (const r of j.holds) if (r.path.out === out && front(r) < r.path.L) { if (free > 999) free = out.L; free -= r.c.len + 2.5; }
    if (free < Math.min(c.len + 1.5, out.L - .5)) { c.block = 'exit'; if (time - c.request > 8 && c.path.link.routes.length > 1 && R() < .02) { const q = c.request; choose(c, c.path.link, c.path.lane); c.request = q; c.block = 'exit'; } return false; }
    for (const q of j.holds) if (clash(c, q)) { c.block = 'cross'; return false; }
    const waited = time - c.request, rank = c.path.link.rank, need = n.L / 5 + 2 + dist / Math.max(3, c.speed);
    for (const l of j.ins) { for (const p of l.lanes) { if (p === c.path) continue; const q = p?.cars.find(o => o.c.path === p)?.c; if (!q || q.admitted || !q.next || q.block === 'exit' || q.block === 'red') continue; const qd = p.L - q.s;
      const major = !j.signal && l !== c.path.link && l.rank > rank && waited < 12 && qd / Math.max(3, q.speed) < need && q.speed > 1, senior = q.request && q.request < c.request - 2 && qd < 6; if (!major && !senior) continue;
      if (conflict(n, q.next, wide(c) || wide(q)).last >= 0) { c.block = 'yield'; return false; } } }
    c.admitted = true; c.hold = book(c, j.holds, n, c.s - c.path.L); return true;
  }

  // ---- one step ----
  let player = null, people = null, trams = null; const near = [];
  const idm = (v, v0, gap, vl, a) => { const s = 2 + v * 1.15 + v * (v - vl) / (2 * Math.sqrt(a * BRAKE)); return a * (1 - (v / v0) ** 4 - (Math.max(1.2, s) / Math.max(.15, gap)) ** 2); };
  /** Distance along the road ahead at which a round thing blocks the car, or -1. */
  function reach(c, x, z, r, D) {
    let p = c.path, s = c.s, off = 0; for (let part = 0; part < 3 && p; part++) {
      const i1 = Math.min(p.n - 1, Math.floor((s + D - off) / p.ds)); let bd = 1e9, bi = -1; const lim = (c.wid / 2 + r) ** 2;
      for (let i = Math.max(0, Math.floor(s / p.ds)); i <= i1; i++) { const d = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2; if (d < lim) return Math.max(0, off + i * p.ds - s); if (d < bd) { bd = d; bi = i; } }
      off += p.L - s; s = 0; if (off > D) break; p = p === c.path && c.path === c.lane ? (c.admitted ? c.next : null) : p.out ?? null;
    } return -1;
  }
  function think(c, dt) {
    const T = c.type, v = c.speed, D = Math.min(60, 9 + v * 1.5 + v * v / (2 * BRAKE)); let a = T.acc, why = '';
    const p = c.path, onLane = p === c.lane, u = Math.min(p.n - 1, Math.floor((c.s + v * .3) / p.ds)); let v0 = p.v[u] * c.temper; if (c.kind === BIKE) v0 = Math.min(v0, 6); else if (c.kind === BUS) v0 = Math.min(v0, 13);
    const left = p.L - c.s, nx = onLane ? c.next : p.out; if (nx) v0 = Math.min(v0, Math.sqrt(nx.v[0] ** 2 + 2 * 1.6 * left)); v0 = Math.max(1.6, v0);
    const limit = (gap, vl, w) => { const x = idm(v, v0, gap, vl, T.acc); if (x < a) { a = x; why = w; } };
    a = T.acc * (1 - (v / v0) ** 4); if (v > v0) a = Math.max(-2.2, -(v - v0) * 2.5);
    // the car in front on the same lane
    if (onLane) { const i = p.cars.findIndex(r => r.c === c), o = i > 0 ? p.cars[i - 1] : null; if (o) limit(front(o) - o.c.len - c.s, o.c.speed, 'lead'); }
    else { const out = p.out, o = out.cars.at(-1); if (o) limit(left + front(o) - o.c.len, o.c.speed, 'lead'); }
    if (onLane && c.admitted) { const o = nx.out.cars.at(-1); if (o && o.c !== c) limit(left + nx.L + front(o) - o.c.len, o.c.speed, 'lead'); }
    if (onLane) {
      const l = p.link;
      for (const g of l.signals) { const d = g.at - c.s - .8; if (d < -1 || d > D || c.admitted && !g.solo && left < 1) continue; const st = lightFor(l, g); if (st === 'green' || (st !== 'red' && v * v / (2 * 3) > d)) continue; if (st === 'red' && v * v / (2 * 6) > d + 1) continue; limit(Math.max(.1, d + 1.2), 0, 'red'); if (!g.solo) { if (c.admitted) release(c); c.block = 'red'; } }
      if (nx && !c.admitted && why !== 'red' && left < v * v / (2 * 1.7) + 9 && p.cars.find(o => o.c.path === p).c === c) admit(c, left);
      if (nx && !c.admitted) limit(Math.max(.1, left - Math.min(2, p.L * .1)), 0, why === 'red' ? 'red' : 'wait');
      if (c.stop >= 0 && c.dwell > 0) { const d = c.stop - c.s; if (d < -3) c.stop = -1; else { limit(Math.max(.1, d + 1.4), 0, 'stop'); if (d < 1.6 && v < .3) { c.dwelling = true; c.dwell -= dt; if (c.dwell <= 0) { c.stop = -1; c.dwelling = false; } } } }
      c.turnSignal = left < 32 && nx && Math.abs(nx.turn) > .6 ? Math.sign(nx.turn) : c.dwelling ? -1 : 0;
    } else c.turnSignal = Math.abs(p.turn) > .6 && left > 2 ? Math.sign(p.turn) : 0;
    // cars that were let into the junction before us
    if (c.hold) for (const r of c.hold.path.junction.holds) { const q = r.c; if (q === c || r.id > c.hold.id || front(r) <= 0) continue; if ((q.x - c.x) ** 2 + (q.z - c.z) ** 2 > (D + 14) ** 2) continue; const m = Math.ceil(q.len / 1.6), beside = r.path !== c.hold.path && r.path.in === c.hold.path.in && front(r) > front(c.hold) ? .8 : .15; for (let i = 0; i <= m; i++) { const o = q.len * (i / m - .5) * .92, g = reach(c, q.x + q.hx * o, q.z + q.hz * o, q.wid / 2 + beside, D); if (g >= 0) limit(g - .3, q.speed * Math.max(0, q.hx * c.hx + q.hz * c.hz), 'cross'); } }
    // rider, people, trams
    c.forPlayer = false;
    if (player && Math.abs(player.y - c.y) < 4 && (player.x - c.x) ** 2 + (player.z - c.z) ** 2 < (D + 10) ** 2) { const g = reach(c, player.x, player.z, .75, D); if (g >= 0) { const b = a; limit(g - 1, Math.max(0, player.vx * c.hx + player.vz * c.hz), 'player'); c.forPlayer = a < b; } }
    for (let i = 0; i < near.length; i++) { const q = near[i]; if (Math.abs(q.y - c.y) > 4 || (q.x - c.x) ** 2 + (q.z - c.z) ** 2 > (D + 8) ** 2) continue; 
      const kerb = !q.tram && q.v < .15 && c.still > 5; /* both have waited politely for a while: creep past */ const g = reach(c, q.x, q.z, q.tram ? 1.5 : kerb ? .12 : q.zebra ? 1.5 : .45, D); if (g >= 0) { limit(g - (q.tram ? 1.5 : .8), q.tram ? Math.max(0, q.speed * (Math.sin(q.yaw) * c.hx + Math.cos(q.yaw) * c.hz)) : 0, q.tram ? 'tram' : 'person'); } }
    c.why = why; c.want = clamp(a, -7.5, T.acc);
  }
  function move(c, dt) {
    const v = c.speed; c.acc = c.want; c.speed = Math.max(0, v + c.want * dt); if (c.speed < .06 && c.want < .05) c.speed = 0; let ds = (v + c.speed) / 2 * dt;
    if (c.path === c.lane && !c.admitted && c.s + ds > c.path.L - .05) { ds = Math.max(0, c.path.L - .05 - c.s); if (c.next) c.speed = 0; else c.dying ||= .001; }
    c.s += ds; c.odo += ds; c.wheel += ds;
    if (c.s >= c.path.L && (c.path !== c.lane || c.admitted)) { const p = c.path; c.trail.unshift(p); c.s -= p.L; if (p === c.lane) c.path = c.next; else { c.path = p.out; book(c, p.out.cars, p.out, c.s); enterLane(c, p.out); } }
    if (c.trail.length > 4) c.trail.length = 4;
    for (let i = c.recs.length - 1; i >= 0; i--) { const r = c.recs[i]; if (c.odo - r.o0 > r.path.L + c.len + .3) drop(c, i); }
    c.brake = c.want < -.5 || c.speed < .2 ? 1 : 0; pose(c, dt);
    c.fade = Math.min(1, c.fade + dt * 2.5); if (c.dying) { c.dying += dt; c.fade = Math.max(0, 1 - c.dying * 3); }
    c.still = c.speed < .15 && !c.forPlayer ? c.still + dt : 0;
  }

  function rescan(view, near) {
    ring.length = 0; ringSum = 0; const f = view.far, i0 = Math.floor((view.x - f) / CELL) + 64, i1 = Math.floor((view.x + f) / CELL) + 64, j0 = Math.floor((view.z - f) / CELL) + 64, j1 = Math.floor((view.z + f) / CELL) + 64;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of cells.get(ck(i, j)) ?? []) { const d = Math.hypot(s.x - view.x, s.z - view.z); if (d > f || d < near) continue; s.k = s.w * (d < 240 ? 2.2 : 1); ring.push(s); ringSum += s.k; }
  }
  function pickType(l) { for (;;) { let r = R(), t = 0; for (; t < 5; t++) if ((r -= TYPES[t].share) < 0) break; if (t === BUS && (l.rank < 3 || l.bend > .11)) continue; if (t === BIKE && l.rank > 5) continue; return t; } }
  function trySpawn(view, first) { if (!ring.length) return null; let r = R() * ringSum, i = 0; for (; i < ring.length - 1; i++) if ((r -= ring[i].k) < 0) break; const s = ring[i]; if (!first && view.visible?.(s.x, s.y, s.z)) return null; return spawn(s, pickType(s.l)); }

  /** view: {x, z, near, far, visible(x,y,z), player?, people?, trams?, signalState?, target?} */
  function step(dt, view) {
    time += dt; external = view.signalState ?? null; player = view.player ?? null; people = view.people ?? null; trams = view.trams ?? null; const want = view.target ?? target;
    const jump = Math.hypot(view.x - cx, view.z - cz) > 160;
    if (jump || (scan -= dt) <= 0) { scan = .5; rescan(view, jump ? Math.min(view.near, 18) : view.near); if (jump) { scan = 0; for (let i = cars.length - 1; i >= 0; i--) if (Math.hypot(cars[i].x - view.x, cars[i].z - view.z) > view.far + 40) remove(i); for (let n = 0; n < want * 8 && cars.length < want; n++) { const c = trySpawn(view, true); if (c) c.fade = 1; } } }
    cx = view.x; cz = view.z;
    if (cars.length < want && !jump) for (let n = 0; n < 3; n++) if (trySpawn(view, false)) break;
    near.length = 0; const nf = 320;
    if (people) for (const p of people) if (p && p.road !== false /* on the pavement: not in anybody's way */ && Math.abs(p.x - view.x) < nf && Math.abs(p.z - view.z) < nf) { p.zebra = false; near.push(p); }
    if (trams) for (const t of trams) if (t && Math.abs(t.x - view.x) < view.far + 60 && Math.abs(t.z - view.z) < view.far + 60) pushTram(t);
    if (near.length && people) for (const p of near) if (!p.tram) p.zebra = nearCrossing(p.x, p.z);
    for (const c of cars) think(c, dt);
    for (const c of cars) move(c, dt);
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i]; 
      const d = Math.hypot(c.x - view.x, c.z - view.z); if ((c.dying && c.fade <= 0) || d > view.far + 150 || (d > view.far + 30 && !view.visible?.(c.x, c.y, c.z))) { remove(i); continue; }
      if (c.still > 54 && !c.dying) { stats.unstuck++; if (d > view.near && !view.visible?.(c.x, c.y, c.z)) remove(i); else c.dying = .001; }
    }
  }
  const tramPool = []; let tramUsed = 0, tramStamp = -1;
  function pushTram(t) { if (tramStamp !== time) { tramStamp = time; tramUsed = 0; } const L = t.len ?? 45, sx = Math.sin(t.yaw), sz = Math.cos(t.yaw); for (let o = -L / 2; o <= L / 2; o += 3) { const q = tramPool[tramUsed] ??= { tram: true }; tramUsed++; q.x = t.x + sx * o; q.y = t.y; q.z = t.z + sz * o; q.yaw = t.yaw; q.speed = t.speed ?? 0; near.push(q); } }
  return { net, cars, step, stats, signalState, own, get time() { return time; } };
}
