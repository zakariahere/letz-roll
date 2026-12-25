// Traffic: simulated cars, vans, buses and cargo bikes near the camera, and parked cars along quiet streets.
import * as THREE from 'three';
import { clamp } from '../core/util.js';
import { createTraffic, TYPES } from './traffic/sim.js';
import { planParking } from './traffic/parking.js';
import { buildBodies, buildAtlas, LAMPS, bodyOf, LO } from './traffic/bodies.js';
import { carMaterial, shadeMaterial, beamMaterial, glowMaterial } from './traffic/material.js';

const PAINT = [0xe9eaea, 0xe9eaea, 0xdfe1e2, 0x9da3a8, 0x9da3a8, 0x7d848b, 0x54595f, 0x54595f, 0x2b2e33, 0x17191c, 0x17191c, 0x101318, 0x1d3a66, 0x27538c, 0x8f1c20, 0x7a1a1d, 0x2c4a3b, 0xb8a27c, 0xc4622a, 0x4d7f94].map(c => new THREE.Color(c));
const VAN = [0xf0f1f0, 0xf0f1f0, 0xe8e9e9, 0xc9ccce, 0x34393f, 0x2a5a8f, 0xd9a21b].map(c => new THREE.Color(c)), JACKET = [0xe0592a, 0x2f7d8c, 0xd8b21e, 0x3a4a6b].map(c => new THREE.Color(c)), CREAM = new THREE.Color(1, 1, 1);
const paintOf = (kind, tint) => kind === 4 ? CREAM : kind === 5 ? JACKET[Math.floor(tint * JACKET.length) % JACKET.length] : kind === 3 ? VAN[Math.floor(tint * VAN.length) % VAN.length] : PAINT[Math.floor(tint * PAINT.length) % PAINT.length];
const LO_SLOTS = 40, SHADES = 220;

export default async function create(ctx) {
  const { world, ground, collide, quality, scene, camera, env, events, services, state } = ctx, q = quality.density, t0 = performance.now();
  const target = Math.round(80 * Math.sqrt(q)), sim = createTraffic(world, ground, { target, collide }); await ctx.breathe(); const t1 = performance.now();
  const parked = await planParking(world, ground, collide, TYPES, sim.net, ctx.breathe), t2 = performance.now();
  for (const p of parked) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), T = TYPES[p.type], e = T.len / 2 - .85; for (const k of [-e, 0, e]) collide.addSolid(p.x + s * k, p.z + c * k, .95, p.y - .5, p.y + (p.type === 3 ? 2.35 : 1.5)); }
  await ctx.breathe();

  // ---- meshes ----
  const root = new THREE.Group(); root.name = 'traffic'; scene.add(root); const atlas = buildAtlas(), mat = carMaterial(ctx, atlas), { hi, lo } = buildBodies();
  const make = (geo, n, name, shadow) => {
    const g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]); const st = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iState', st);
    const m = new THREE.InstancedMesh(g, mat, n); m.name = 'traffic:' + name; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m);
    return { m, M: m.instanceMatrix.array, C: m.instanceColor.array, S: st.array, st, n: 0, cap: n, tris: geo.attributes.position.count / 3 };
  };
  const H = hi.map((g, i) => make(g, i < 4 || i > 5 ? 130 : 60, TYPES[i]?.name ?? ['saloon', 'city'][i - 6], true)), far = 570 * clamp(quality.view / 1500, .6, 1.25), near = quality.tier === 'low' ? 34 : 40;
  const L = lo.map((g, i) => make(g, LO_SLOTS + [620, 460, 420, 160, 320, 320][i], ['hatch', 'estate', 'suv', 'van', 'saloon', 'city'][i] + '-far', false));
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shade = new THREE.InstancedMesh(flat, shadeMaterial(), SHADES); shade.material.uniforms.uNight = ctx.uniforms.uNight; shade.frustumCulled = false; shade.renderOrder = 4; shade.name = 'traffic:shade'; shade.count = 0; root.add(shade);
  const pg = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2).rotateY(Math.PI); const beam = new THREE.InstancedMesh(pg, beamMaterial(ctx.uniforms), 90); beam.frustumCulled = false; beam.renderOrder = 5; beam.name = 'traffic:beams'; beam.count = 0; root.add(beam);
  const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); gg.setIndex([0, 1, 2, 0, 2, 3]); const gp = new THREE.InstancedBufferAttribute(new Float32Array(400 * 4), 4).setUsage(THREE.DynamicDrawUsage), gc = new THREE.InstancedBufferAttribute(new Float32Array(400 * 4), 4).setUsage(THREE.DynamicDrawUsage); gg.setAttribute('iPos', gp); gg.setAttribute('iCol', gc); gg.instanceCount = 0;
  const glow = new THREE.Mesh(gg, glowMaterial(ctx.uniforms)); glow.frustumCulled = false; glow.renderOrder = 7; glow.name = 'traffic:glow'; root.add(glow);

  // ---- matrices, written by hand to keep the update cheap ----
  const pose = (A, o, x, y, z, yaw, pitch, roll, sx, sy = sx, sz = sx) => { // Ry(yaw) * Rx(-pitch) * Rz(roll)
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(-pitch), d = Math.sin(-pitch), e = Math.cos(roll), f = Math.sin(roll);
    A[o] = (a * e + b * d * f) * sx; A[o + 1] = c * f * sx; A[o + 2] = (a * d * f - b * e) * sx; A[o + 3] = 0; A[o + 4] = (b * d * e - a * f) * sy; A[o + 5] = c * e * sy; A[o + 6] = (b * f + a * d * e) * sy; A[o + 7] = 0; A[o + 8] = b * c * sz; A[o + 9] = -d * sz; A[o + 10] = a * c * sz; A[o + 11] = 0; A[o + 12] = x; A[o + 13] = y; A[o + 14] = z; A[o + 15] = 1;
  };
  const flush = (a, n) => { if (!n) return; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
  // parked cars live in 120 m cells; the visible set is packed again when the camera has moved
  const cells = []; { const m = new Map(); for (const p of parked) { p.m = new Float32Array(16); pose(p.m, 0, p.x, p.y, p.z, p.yaw, p.pitch, p.roll, 1); p.c = paintOf(p.type, p.tint); p.body = bodyOf(p.type, p.tint); const k = Math.floor(p.x / 120) * 1000 + Math.floor(p.z / 120); let c = m.get(k); if (!c) { m.set(k, c = { x: (Math.floor(p.x / 120) + .5) * 120, z: (Math.floor(p.z / 120) + .5) * 120, l: [] }); cells.push(c); } c.l.push(p); } }
  const close = [], last = new THREE.Vector3(1e9, 0, 0); let shown = 0;
  function pack() {
    const c = camera.position; last.copy(c); close.length = 0; shown = 0; for (const s of L) s.n = LO_SLOTS;
    for (const k of cells) { const dd = Math.hypot(k.x - c.x, k.z - c.z); if (dd > far + 85) continue; for (const p of k.l) { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); if (d > far) continue; if (d < near + 14) { close.push(p); } if (d < near) continue; const s = L[LO[p.body]]; if (s.n >= s.cap) continue; s.M.set(p.m, s.n * 16); const o = s.n * 3; s.C[o] = p.c.r; s.C[o + 1] = p.c.g; s.C[o + 2] = p.c.b; s.S[s.n * 4 + 3] = -1; s.n++; } }
    for (const s of L) { s.m.count = s.n; s.full = true; shown += s.n - LO_SLOTS; }
  }

  // ---- service ----
  const view = { x: 0, z: 0, near: 80, far: 450, target, visible: null, player: null, people: null, trams: null, signalState: null }, rider = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }, frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), ball = new THREE.Sphere(new THREE.Vector3(), 7), dir = new THREE.Vector3();
  view.visible = (x, y, z) => { const c = camera.position; if ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 > 420 * 420) return false; ball.center.set(x, y + 1, z); return frustum.intersectsSphere(ball); };
  const signalState = (x, z, yaw) => services.furniture?.signalState?.(x, z, yaw) ?? null;
  services.traffic = { cars: sim.cars, signals: (x, z) => { const s = signalState(x, z) ?? sim.signalState(x, z); return s === null ? null : s === 'green' ? 'green' : 'red'; }, parked, sim, info: { parked: parked.length, get visible() { return shown; }, tris: [...H, ...L].map(s => [s.m.name, s.tris]), ms: { network: Math.round(t1 - t0), parking: Math.round(t2 - t1), meshes: Math.round(performance.now() - t2) }, shown: () => shown } };
  let horn = 0;

  function update(dt) {
    const c = camera.position; camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV); camera.getWorldDirection(dir);
    // from the air the traffic gathers where the camera looks
    const alt = c.y - ground.terrain(c.x, c.z), h = Math.hypot(dir.x, dir.z) || 1, ahead = alt < 40 ? 0 : dir.y < -.05 ? Math.min(420, alt * h / -dir.y) : Math.min(260, alt); view.x = c.x + dir.x / h * ahead; view.z = c.z + dir.z / h * ahead; view.near = alt > 40 ? 0 : 80; view.far = Math.min(700, 450 + Math.max(0, alt - 40) * .8);
    const hour = env.time, busy = hour < 5 ? .4 : hour < 7 ? .75 : hour > 22 ? .65 : 1; view.target = Math.round(target * busy);
    view.people = services.people?.list ?? null; view.trams = services.rail?.trams ?? null; view.signalState = services.furniture?.signalState ?? null;
    if (state.mode === 'ride') { const p = state.player; rider.x = p.pos.x; rider.y = p.pos.y; rider.z = p.pos.z; rider.vx = Math.sin(p.yaw) * p.speed; rider.vz = Math.cos(p.yaw) * p.speed; view.player = rider; } else view.player = null;
    for (let left = Math.min(dt, 1), n = 0; left > 1e-4 && n < 20; n++) { const s = Math.min(left, .05); sim.step(s, view); left -= s; }
    if (c.distanceToSquared(last) > 14 * 14) pack();

    for (const s of H) s.n = 0; for (const s of L) s.k = 0; let ns = 0, nb = 0, ng = 0; const night = env.night, dim = Math.max(night, env.weather === 'fog' ? .5 : 0), P = gp.array, G = gc.array;
    const spot = (x, y, z, size, r, g, b, a) => { if (ng >= 400) return; const o = ng++ * 4; P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = size; G[o] = r; G[o + 1] = g; G[o + 2] = b; G[o + 3] = a; };
    for (const a of sim.cars) {
      const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), k = a.kind, m = bodyOf(k, a.tint), det = k > 3 || d < 70, s = det ? H[m] : L[LO[m]]; let i; if (det) { if (s.n >= s.cap) continue; i = s.n++; } else { if (s.k >= LO_SLOTS) continue; i = s.k++; }
      const f = Math.max(.001, a.fade); pose(s.M, i * 16, a.x, a.y + .035, a.z, a.yaw, a.pitch + a.acc * -.004, k === 5 ? -a.lean * 2.4 : a.lean, f); const p = paintOf(k, a.tint), o = i * 4; s.C[i * 3] = p.r; s.C[i * 3 + 1] = p.g; s.C[i * 3 + 2] = p.b;
      s.S[o] = a.wheel % 1000; s.S[o + 1] = a.steer; s.S[o + 2] = (a.brake ? 1 : 0) + (a.turnSignal > 0 ? 2 : a.turnSignal < 0 ? 4 : 0); s.S[o + 3] = 1;
      if (d < 115 && ns < SHADES) pose(shade.instanceMatrix.array, ns++ * 16, a.x, a.y + .055, a.z, a.yaw, a.pitch, 0, (a.wid + .55) * f, 1, (a.len + .7) * f);
      if (dim > .05 && d < 900) {
        const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), sp = Math.tan(a.pitch), face = (dx * sy + dz * cy) / (d || 1), Q = LAMPS[m], n = k === 5 ? 1 : 2;
        for (let e = 0; e < n; e++) { const lx = n === 1 ? 0 : e ? Q[0] : -Q[0], tx = n === 1 ? 0 : e ? Q[5] : -Q[5]; if (face > -.1) { const w = Math.min(1, .16 + face * face * .9) * dim * f; spot(a.x + cy * lx + sy * Q[2], a.y + Q[1] + Q[2] * sp, a.z - sy * lx + cy * Q[2], k === 5 ? .35 : .62, 1, .92, .76, w * .8); } if (face < .15) { const w = Math.min(1, .3 - face) * dim * f * (a.brake ? 1 : .42); spot(a.x + cy * tx + sy * Q[4], a.y + Q[3] + Q[4] * sp, a.z - sy * tx + cy * Q[4], a.brake ? .5 : .34, 1, .07, .04, w); } }
        if (d < 420 && nb < 90 && k !== 5) { const r = a.len / 2 + 8.2; pose(beam.instanceMatrix.array, nb++ * 16, a.x + sy * r, a.y + .09 + r * sp, a.z + cy * r, a.yaw, a.pitch, 0, 6.4 * f, 1, 16 * f); }
      }
      if (a.forPlayer && a.speed < .5 && state.mode === 'ride') { a.honk += dt; if (a.honk > 3.5 && horn <= 0) { horn = 5; a.honk = 0; events.emit('sound', { name: 'horn', x: a.x, y: a.y + 1, z: a.z, gain: .5 }); } } else a.honk = 0;
    }
    horn -= dt;
    for (const s of L) for (let i = s.k; i < (s.was ?? LO_SLOTS); i++) s.M.fill(0, i * 16, i * 16 + 16);
    for (const s of L) { const n = s.full ? s.n : Math.max(s.k, s.was ?? LO_SLOTS); s.full = false; s.was = s.k; flush(s.m.instanceMatrix, n); flush(s.m.instanceColor, n); flush(s.st, n); }
    for (const p of close) { const d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); const s = H[p.body]; if (d < near + 14 && s.n < s.cap && !(d >= near && Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) >= near)) { const i = s.n++; s.M.set(p.m, i * 16); s.C[i * 3] = p.c.r; s.C[i * 3 + 1] = p.c.g; s.C[i * 3 + 2] = p.c.b; const o = i * 4; s.S[o] = 0; s.S[o + 1] = 0; s.S[o + 2] = 0; s.S[o + 3] = -1; } if (ns < SHADES) pose(shade.instanceMatrix.array, ns++ * 16, p.x, p.y + .02, p.z, p.yaw, p.pitch, p.roll, TYPES[p.type].wid + .5, 1, TYPES[p.type].len + .6); }
    for (const s of H) { s.m.count = s.n; s.m.visible = s.n > 0; flush(s.m.instanceMatrix, s.n); flush(s.m.instanceColor, s.n); flush(s.st, s.n); }
    shade.count = ns; shade.visible = ns > 0; flush(shade.instanceMatrix, ns); beam.count = nb; beam.visible = nb > 0; flush(beam.instanceMatrix, nb); gg.instanceCount = ng; glow.visible = ng > 0; flush(gp, ng); flush(gc, ng);
  }
  return { update };
}
