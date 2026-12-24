// Tram line T1, regional trains and the Pfaffenthal–Kirchberg funicular.
import { tramLines, trainLines, funicularLines, Timetable, planTrains, chains, toPath, freeAhead } from './rail/paths.js';
import { buildTrack, TRAIN_RAIL, TRAM_RAIL } from './rail/track.js';
import { buildVehicles, pose, hide, TRAM, TRAM_SEQ, TRAM_LEN, TRAIN, TRAIN_LEN } from './rail/vehicles.js';
import { buildStops } from './rail/stops.js';
import { clamp, damp, smooth } from '../core/util.js';

const EDGE = 2399, HEAD = 65; // HEAD: metres of path before the map edge

export default async function create(ctx) {
  const { world, ground, env, state, events, camera } = ctx, T = ground.terrain;
  const over = r => (x, z) => Math.max(T(x, z), T(x - r, z), T(x + r, z), T(x, z - r), T(x, z + r)); // the bed never sinks into a cross slope
  const tram = tramLines(world, over(.6)), train = trainLines(world, over(1.2)), fun = funicularLines(world); tram.groundY = over(.6); train.groundY = over(1.2); await ctx.breathe();
  // no overhead wire between Pont Rouge and the station
  const south = tram.paths[0], sBreck = tram.stops[0].find(s => /Rout/.test(s.name))?.s ?? 0, xWire = south.x[Math.round(sBreck)], catenaryFree = (x, z) => x < xWire - 5 && z < 1850;
  const track = await buildTrack(ctx, tram, train, catenaryFree, fun); await ctx.breathe();
  const stops = await buildStops(ctx, { paths: tram.paths, stops: tram.stops, fun, halts: train.lines.filter(l => /^[NS]-[NS]$/.test(l.id)).map(l => ({ path: l.path, s: l.stops.find(s => s.name === 'Pfaffenthal-Kirchberg')?.s })).filter(h => h.s), rail: chains(train.graph).filter(c => c.some(e => train.graph.pos.get(e.to)[2] > 1500)).map(c => toPath(train.graph, c, train.groundY, { blend: 25 })) }); await ctx.breathe();

  // ---- timetables
  const tt = tram.paths.map((p, d) => new Timetable(p, { vmax: 13.5, lat: .85, acc: .95, stops: tram.stops[d].map(s => ({ s: s.s, name: s.name, dwell: 17 })) })), loop = tt[0].total + tt[1].total, nTram = { low: 5, medium: 7, high: 8 }[ctx.quality.tier] ?? 7;
  const rt = train.lines.map(l => new Timetable(l.path, { vmax: 22, lat: 1, acc: .5, stops: l.stops.map(s => ({ s: s.s + (s.name === 'Gare Centrale' ? 60 : 50), name: s.name, dwell: s.name === 'Gare Centrale' ? 45 : 25 })) })), LEG = { 'N-S': 0, 'S-N': 0, 'E-S': 1, 'S-E': 1 }, loops = [{ legs: [], count: 3 }, { legs: [], count: 2 }]; train.lines.forEach((l, i) => loops[LEG[l.id]].legs.push(rt[i])); const PAD = 25, plan = planTrains(loops, { pad: PAD, len: TRAIN_LEN });
  for (const q of rt) for (const st of q.stops) { // which side has the platform: 1 = right, -1 = left
    const p = { x: 0, y: 0, z: 0 }, hits = [0, 0]; for (let k = 10; k < TRAIN_LEN; k += 15) { q.path.at(st.i - k, p); const w = q.path.yaw(st.i - k); for (const [j, e] of [[0, 1], [1, -1]]) { const x = p.x - Math.cos(w) * 2.8 * e, z = p.z + Math.sin(w) * 2.8 * e; if (ground.height(x, z, p.y + 1.3) - p.y > .6) hits[j]++; } } st.side = hits[1] > hits[0] ? -1 : 1; st.plat = Math.max(...hits);
  }
  const nTrain = plan.trains.length, V = buildVehicles(ctx, { trams: nTram, trains: nTrain, cabins: 4 });

  const trams = [], o = { s: 0, v: 0, wait: -1, left: 0, stop: null }, a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < nTram; i++) trams.push({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, len: TRAM_LEN, wid: 2.65, id: i, t: (i + .35) * loop / nTram, rate: 1, doors: 0, next: '', dir: '', hidden: false, s: 0, leg: 0, front: { x: 0, y: 0, z: 0 }, back: { x: 0, y: 0, z: 0 }, rang: 0, wasDwell: false, sched: 0, left: 0, blocked: 0 });
  const trains = plan.trains.map((q, i) => ({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, len: TRAIN_LEN, wid: 2.8, id: i, loop: loops[q.loop], t: q.offset, hidden: true, doors: 0, side: 1 }));
  const cabins = []; for (const [i, f] of fun.entries()) for (const c of [0, 1]) cabins.push({ x: 0, y: 0, z: 0, yaw: 0, speed: 0, path: f.path, up: c === 0, phase: i * 27, doors: 0 });
  const L = TRAM_SEQ.map(k => TRAM[k]), svc = ctx.services.rail = { trams, trains, funicular: cabins, stops: stops.info, paths: tram.paths };
  const lampP = V.lamps.geometry.attributes.position, lampC = V.lamps.geometry.attributes.color, spill = V.spill.instanceMatrix.array, inside = p => Math.abs(p.x) < EDGE && Math.abs(p.z) < EDGE;
  /** Two lamps at one end of a vehicle; they only shine towards the camera. */
  function lamp(i, x, y, z, fx, fz, half, red, on) {
    const c = camera.position, dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1, k = on ? smooth(-.05, .5, (dx * fx + dz * fz) / d) * (red ? .5 : 1) * night : 0;
    for (let q = 0; q < 2; q++) { const s = q ? half : -half; lampP.setXYZ(i + q, x + fz * s, y, z - fx * s); if (red) lampC.setXYZ(i + q, k, k * .04, k * .02); else lampC.setXYZ(i + q, k, k * .93, k * .8); }
  }
  let night = 0, doorDirty = true, trainDirty = true; const pl = state.player, dA = { C: V.tram.C.d, M: V.tram.M.d };

  const rider = { x: 0, y: 0, z: 0, r: .45 }, ridden = [rider], blocks = []; let nCars = 0;
  /** Every car near a tram becomes three circles; trams brake for those on their rails. The half width is a little under the real one, because lanes run very close to the track on the red bridge and drivers stop with the bumper just clear. */
  function gatherCars() {
    nCars = 0; const cars = ctx.services.traffic?.cars; if (!cars) return;
    for (const c of cars) { let near = false; for (const v of trams) if (!v.hidden && Math.abs(c.x - v.front.x) < 130 && Math.abs(c.z - v.front.z) < 130) { near = true; break; } if (!near) continue; const e = Math.max(0, (c.len ?? 4) / 2 - .9), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), n = e > 3 ? 2 : 1; for (let k = -n; k <= n; k++) { const q = blocks[nCars] ??= { x: 0, y: 0, z: 0, r: 0 }; nCars++; q.x = c.x + fx * e * k / n; q.y = c.y; q.z = c.z + fz * e * k / n; q.r = (c.wid ?? 1.8) / 2; } }
  }
  function stepTram(v, dt, clock) {
    const P = tt[v.leg].path, reach = 14 + v.speed * v.speed / 1.6 + v.speed; let gap = reach, by = 0; // free track ahead: rider, cars, then the tram in front
    if (!v.hidden) {
      if (state.mode === 'ride') { rider.x = pl.pos.x; rider.y = pl.pos.y; rider.z = pl.pos.z; const g = freeAhead(P, v.s - 1, reach, ridden) - 1; if (g < gap) { gap = g; by = 1; } }
      const c = camera.position; if (nCars && Math.abs(c.x - v.front.x) < 800 && Math.abs(c.z - v.front.z) < 800) { const g = freeAhead(P, v.s, reach, blocks, nCars, 1.08); if (g < gap) { gap = g; by = 2; } }
    }
    for (const q of trams) if (q !== v && q.leg === v.leg && q.s > v.s) gap = Math.min(gap, q.s - v.s - TRAM_LEN - 6);
    const allow = Math.sqrt(2 * 1.1 * Math.max(0, gap - 3.5)), sched = v.sched, want = gap >= reach ? 1 : sched < .3 ? (gap < 6 && v.left < .4 ? 0 : 1) : Math.min(1, allow / sched), brake = v.speed * v.speed > 5 * Math.max(.2, gap - 2) ? 4.5 : 1.7;
    v.rate = want > v.rate ? Math.min(want, v.rate + dt * .28) : Math.max(want, v.rate - dt * brake / Math.max(sched, 1.5));
    if (by && gap < 10 + v.speed * 2.5 && sched > .3 && clock - v.rang > (by === 1 ? 3.5 : 9)) { v.rang = clock; events.emit('sound', { name: 'tram_bell', x: v.front.x, y: v.front.y + 1, z: v.front.z, gain: by === 1 ? 1 : .6 }); if (by === 1) events.emit('bell', { x: v.front.x, z: v.front.z }); }
    v.blocked = by; v.t += dt * v.rate; if (v.t >= loop) v.t -= loop;
    v.leg = v.t < tt[0].total ? 0 : 1; const Q = tt[v.leg]; Q.at(v.leg ? v.t - tt[0].total : v.t, o); v.s = o.s; v.sched = o.v; v.left = o.left; v.speed = o.v * v.rate; v.dir = Q.path.dir;
    const open = o.wait >= 0 ? smooth(1, 2.6, o.wait) * smooth(1.8, 3.4, o.left) : 0; if (open !== v.doors) { v.doors = open; doorDirty = true; } if (o.stop) v.next = o.stop.name;
    if (v.wasDwell && o.wait < 0 && !v.hidden) { const c = camera.position; if (Math.hypot(c.x - v.x, c.z - v.z) < 260) events.emit('sound', { name: 'tram_bell', x: v.front.x, y: v.front.y + 1, z: v.front.z, gain: .7 }); } v.wasDwell = o.wait >= 0;
    // pose: joints ride on the track, every section spans two joints
    const p = Q.path, n = v.id; let s = v.s, ci = n * 2, mi = n * 3, bi = n * 2, vis = 0; p.at(s, a); v.front.x = a.x; v.front.y = a.y; v.front.z = a.z;
    for (let k = 0; k < 7; k++) {
      s -= L[k]; p.at(s, b); const key = TRAM_SEQ[k], ok = inside(a) && inside(b), i = key === 'C' ? ci++ : key === 'M' ? mi++ : bi++, arr = V.tram[key].mesh.instanceMatrix.array; if (ok) { vis++; pose(arr, i, b.x, b.y, b.z, a.x, a.y, a.z, k === 6 ? -1 : 1, TRAM_RAIL); } else hide(arr, i);
      if (k === 0) v.fyaw = Math.atan2(a.x - b.x, a.z - b.z); if (k === 3) { v.x = (a.x + b.x) / 2; v.y = (a.y + b.y) / 2; v.z = (a.z + b.z) / 2; v.yaw = Math.atan2(a.x - b.x, a.z - b.z); }
      if (k === 2) { const wire = ok && !catenaryFree(b.x, b.z), h = v.arm = damp(v.arm ?? (wire ? 1 : 0), wire ? 1 : 0, 1.5, dt); if (ok) pose(V.panto.instanceMatrix.array, n, b.x, b.y, b.z, a.x, a.y, a.z, 1, TRAM_RAIL + 3.5 * (1 - (.12 + .88 * h)), 1, .12 + .88 * h, 1); else hide(V.panto.instanceMatrix.array, n); }
      if (k === 0) { const l = Math.hypot(a.x - b.x, a.z - b.z) || 1; lamp(n * 4, a.x, a.y + .85, a.z, (a.x - b.x) / l, (a.z - b.z) / l, .92, false, ok); if (ok && night > .02) pose(spill, n * 2, a.x, a.y, a.z, a.x + (a.x - b.x) / l * 13, a.y + (a.y - b.y) / l * 13, a.z + (a.z - b.z) / l * 13, 1, .16, 7, 1, 15); else hide(spill, n * 2); }
      if (k === 6) { const l = Math.hypot(a.x - b.x, a.z - b.z) || 1; lamp(n * 4 + 2, b.x, b.y + .85, b.z, (b.x - a.x) / l, (b.z - a.z) / l, 1.08, true, ok); }
      a.x = b.x; a.y = b.y; a.z = b.z;
    }
    v.back.x = b.x; v.back.y = b.y; v.back.z = b.z; v.hidden = vis === 0; if (!v.hidden && night > .02) pose(spill, n * 2 + 1, v.back.x, v.back.y, v.back.z, v.front.x, v.front.y, v.front.z, 1, .15, 8, 1, 54); else hide(spill, n * 2 + 1);
  }
  function stepTrain(v, dt) {
    v.t = (v.t + dt) % plan.period; let t = v.t, leg = 0; const G = v.loop.legs; while (leg < G.length && t > G[leg].total) { t -= G[leg].total + PAD; leg++; } let ci = v.id * 2, mi = v.id * (TRAIN.n - 2), vis = 0; const cab = V.cab.instanceMatrix.array, car = V.car.instanceMatrix.array, li = (nTram + v.id) * 4;
    if (leg >= G.length || t < 0) { v.hidden = true; v.speed = 0; for (let k = 0; k < 2; k++) hide(cab, ci + k); for (let k = 0; k < TRAIN.n - 2; k++) hide(car, mi + k); lamp(li, 0, 0, 0, 1, 0, 0, false, false); lamp(li + 2, 0, 0, 0, 1, 0, 0, true, false); return; }
    G[leg].at(t, o); const p = G[leg].path; v.speed = o.v; v.next = o.stop?.name ?? v.next; if (o.stop) v.side = o.stop.side; const open = o.wait >= 0 && o.stop.plat ? smooth(1.5, 3.5, o.wait) * smooth(2.5, 4.5, o.left) : 0; if (open !== v.doors) { v.doors = open; trainDirty = true; }
    for (let k = 0; k < TRAIN.n; k++) { // bogies ride on the track
      const s = o.s - k * (TRAIN.L + TRAIN.gap); p.at(s - 3.4, a); p.at(s - 21.6, b); const ok = inside(a) && inside(b), end = k === 0 || k === TRAIN.n - 1, arr = end ? cab : car, i = end ? ci++ : mi++, l = Math.hypot(a.x - b.x, a.z - b.z) || 1, fx = (a.x - b.x) / l, fz = (a.z - b.z) / l, g = (a.y - b.y) / l; if (ok) { vis++; pose(arr, i, b.x, b.y, b.z, a.x, a.y, a.z, k === TRAIN.n - 1 ? -1 : 1, TRAIN_RAIL); } else hide(arr, i);
      if (k === 0) lamp(li, a.x + fx * 3.3, a.y + 1.95 + g * 3, a.z + fz * 3.3, fx, fz, .92, false, ok); if (k === TRAIN.n - 1) lamp(li + 2, b.x - fx * 3.3, b.y + 1.95, b.z - fz * 3.3, -fx, -fz, 1.15, true, ok); if (k === 1) { v.x = b.x; v.y = b.y; v.z = b.z; v.yaw = Math.atan2(fx, fz); }
    }
    v.hidden = vis === 0;
  }
  const RUN = 34, WAIT = 20;
  function stepCabin(v, i, t) { // like a lift: 20 s with open doors, then a smooth 34 s ride
    const c = (t + v.phase) % (2 * (RUN + WAIT)), half = c % (RUN + WAIT), u = clamp((half - WAIT) / RUN, 0, 1), e = u * u * u * (u * (6 * u - 15) + 10); let f = c < RUN + WAIT ? e : 1 - e; if (!v.up) f = 1 - f; const p = v.path, s = 5 + f * (p.len - 10), side = 1.75 * smooth(.3, .42, f) * (1 - smooth(.58, .7, f)) * (v.up ? 1 : -1), arr = V.funi.instanceMatrix.array;
    p.at(s - 3, a); p.at(s + 3, b); const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / l * side, nz = -(b.x - a.x) / l * side; a.x += nx; b.x += nx; a.z += nz; b.z += nz; pose(arr, i, a.x, a.y, a.z, b.x, b.y, b.z, 1, .72, 1, 1, 1, true);
    const d = half < WAIT ? smooth(1, 2.5, half) * smooth(1, 2.5, WAIT - half) : 0; v.speed = 0; if (half > WAIT) v.speed = 30 * u * u * (u - 1) * (u - 1) * (p.len - 10) / RUN; v.x = (a.x + b.x) / 2; v.y = (a.y + b.y) / 2; v.z = (a.z + b.z) / 2; v.yaw = Math.atan2(b.x - a.x, b.z - a.z); if (d !== v.doors) { v.doors = d; doorDirty = true; }
  }
  const dirty = [V.tram.C.mesh, V.tram.M.mesh, V.tram.B.mesh, V.panto, V.cab, V.car, V.funi, V.spill].map(m => m.instanceMatrix);
  function update(dt, t) {
    if (svc.debug.frozen) { dt = 0; t = svc.debug.clock; }
    night = env.night; gatherCars(); for (let i = 0; i < trams.length; i++) stepTram(trams[i], dt, t); for (let i = 0; i < trains.length; i++) stepTrain(trains[i], dt); for (let i = 0; i < cabins.length; i++) stepCabin(cabins[i], i, t);
    if (doorDirty) { doorDirty = false; for (const v of trams) { for (let k = 0; k < 2; k++) dA.C.setXY(v.id * 2 + k, k ? v.doors : 0, k ? 0 : v.doors); for (let k = 0; k < 3; k++) dA.M.setXY(v.id * 3 + k, 0, v.doors); } for (let i = 0; i < cabins.length; i++) V.funiDoor.setXY(i, cabins[i].doors, cabins[i].doors); V.funiDoor.needsUpdate = dA.C.needsUpdate = dA.M.needsUpdate = true; }
    if (trainDirty) { trainDirty = false; for (const v of trains) { const r = v.side > 0 ? v.doors : 0, l = v.side > 0 ? 0 : v.doors; V.cabDoor.setXY(v.id * 2, l, r); V.cabDoor.setXY(v.id * 2 + 1, r, l); for (let k = 0; k < TRAIN.n - 2; k++) V.carDoor.setXY(v.id * (TRAIN.n - 2) + k, l, r); } V.cabDoor.needsUpdate = V.carDoor.needsUpdate = true; }
    for (let i = 0; i < dirty.length; i++) dirty[i].needsUpdate = true; lampP.needsUpdate = lampC.needsUpdate = true; V.lamps.visible = V.spill.visible = night > .02; const e = .06 + .8 * night; V.mats[0].emissiveIntensity = e; V.mats[1].emissiveIntensity = e;
  }
  svc.debug = { track, stopTris: stops.tris, shelters: stops.shelters, vehicleTris: V.tris, frozen: false, clashes: plan.trains.map(q => q.clashes), clock: 0, skip(s) { for (let i = 0; i < s * 5; i++) update(.2, this.clock += .2); } };
  /** Test helper: a camera spot beside a vehicle. ahead/side in metres (side > 0 = its right), turn in degrees from looking at it. */
  svc.debug.look = (v, ahead, side, up, pitch = 0, aim = 0) => { const f = [Math.sin(v.yaw), Math.cos(v.yaw)], x = v.x + f[0] * ahead - f[1] * side, z = v.z + f[1] * ahead + f[0] * side, tx = v.x + f[0] * aim - x, tz = v.z + f[1] * aim - z; return [x, v.y + up, z, Math.atan2(-tx, -tz) * 180 / Math.PI, pitch]; };
  update(.001, 0); return { update };
}
