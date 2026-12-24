// The people of Luxembourg: draws the crowd simulated in people/sim.js.
import * as THREE from 'three';
import { buildNet } from './people/net.js';
import { createSim } from './people/sim.js';
import { KINDS, TOG, buildBody, buildUmbrella } from './people/body.js';
import { bakeClips, unpose } from './people/clips.js';
import { patch, boneTexture } from './people/material.js';
import { createDogs, createBlobs, createBubbles } from './people/extras.js';
import { bit } from './people/looks.js';
import { Grid } from '../core/ground.js';
import { clamp } from '../core/util.js';

const F = 24; // floats per instance
export default async function create(ctx) {
  const { world, ground, collide, quality, uniforms, camera, env, state } = ctx, max = Math.round(190 * quality.density) + 12, scale = clamp(quality.view / 1500, .7, 1.2), NEAR = 21 * scale, SHADOW = 48 * scale;
  const net = await buildNet(world, ground, collide, ctx.breathe); await ctx.breathe();
  const sim = createSim(net, ground, collide, { far: 165 * Math.min(1.1, scale), closed: ctx.services.market?.rink ? [ctx.services.market.rink] : [] });
  const baked = bakeClips(), bones = boneTexture(baked), mat = patch(new THREE.MeshStandardMaterial({ metalness: 0 }), uniforms, bones, false), dep = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), uniforms, bones, true); await ctx.breathe();
  const root = new THREE.Group(); root.name = 'people'; root.matrixAutoUpdate = false; ctx.scene.add(root);

  // --- one mesh per outfit and detail level; `shadow` meshes are only drawn into the shadow map ---
  const pool = (g, cap, name, shadowOnly = false) => {
    const geo = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F, 1); buf.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', new THREE.BufferAttribute(g.position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.normal, 3)); geo.setAttribute('skinI', new THREE.BufferAttribute(g.skinI, 4)); geo.setAttribute('skinW', new THREE.BufferAttribute(g.skinW, 4)); geo.setAttribute('part', new THREE.BufferAttribute(g.part, 3)); geo.setIndex(new THREE.BufferAttribute(g.index, 1));
    for (let i = 0; i < 6; i++) geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.instanceCount = 0;
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'people:' + name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = !shadowOnly; mesh.castShadow = shadowOnly; mesh.customDepthMaterial = dep; root.add(mesh);
    const p = { mesh, geo, buf, a: buf.array, n: 0, cap }; if (shadowOnly) { mesh.onBeforeShadow = () => { geo.instanceCount = p.n; }; mesh.onBeforeRender = () => { geo.instanceCount = 0; }; } return p;
  };
  const near = [], far = [], shad = [];
  for (const k of KINDS) { near.push(pool(buildBody(k, false, unpose), 24, k)); const lo = buildBody(k, true, unpose); far.push(pool(lo, max, k + ':far')); if (quality.shadow) shad.push(pool(lo, 40, k + ':shadow', true)); await ctx.breathe(); }
  const brolly = pool(buildUmbrella(unpose), max, 'umbrellas'); if (quality.shadow) brolly.mesh.castShadow = true;
  const pools = [...near, ...far, ...shad, brolly], dogs = createDogs(ctx, 16), blobs = createBlobs(ctx, max), talk = createBubbles(ctx); root.add(dogs.mesh, blobs.mesh, talk.mesh);

  // --- light at night: lamps, shop windows ---
  const lamps = new Grid(24); for (const p of world.points) { if (p.v === 'street_lamp') lamps.add([p.x, p.z, 15, 1], p.x - 15, p.z - 15, p.x + 15, p.z + 15); else if (p.k === 'shop' && p.v !== 'vacant' || /^(restaurant|cafe|bar|pub)$/.test(p.v)) lamps.add([p.x, p.z, 11, .6], p.x - 11, p.z - 11, p.x + 11, p.z + 11); }
  const lightAt = (x, z) => { let s = .16; for (const l of lamps.at(x, z)) { const d = Math.hypot(l[0] - x, l[1] - z); if (d < l[2]) s += l[3] * (1 - d / l[2]) ** 1.5; } const c = net.nearest(x, z, 6); if (c) s += c.e.busy * .10 + (c.e.kind === 'square' || c.e.f & 32 ? .16 : 0); return Math.min(1.1, s); };

  // --- what the simulation can see ---
  const frustum = new THREE.Frustum(), PV = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 1.4), dir = new THREE.Vector3(), rider = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };
  const inView = (x, y, z, r = 1.4) => { sph.center.set(x, y + .9, z); sph.radius = r; return frustum.intersectsSphere(sph); };
  const visible = (x, y, z) => inView(x, y, z) && los(x, y, z);
  function los(x, y, z) { // nothing solid between the eye and a head
    const c = camera.position, dx = x - c.x, dy = y + 1.2 - c.y, dz = z - c.z, d = Math.hypot(dx, dz), n = Math.min(40, Math.ceil(d / 4)); for (let i = 1; i < n; i++) { const t = i / n, px = c.x + dx * t, pz = c.z + dz * t, py = c.y + dy * t; if (ground.terrain(px, pz) > py + .4) return false; const b = collide.buildingAt(px, pz); if (b && py < b.e) return false; } return true;
  }
  const view = { x: 0, y: 0, z: 0, fx: 0, fz: 0, visible, los, near: (x, z, r) => Math.hypot(x - camera.position.x, z - camera.position.z) < r, target: 0, hour: 12, rain: false, rider: null, cars: null, trams: null, walkSignal: null, spots: null, benches: null };
  let benchAt = -9, high = false; const benches = [];
  const findBenches = () => { // the furniture module publishes no list, so read its drawn instances
    const own = ctx.services.furniture?.benches; if (own) { view.benches = own; return; } const im = ctx.scene.getObjectByName('furniture:bench'); benches.length = 0; if (im?.isInstancedMesh) { const a = im.instanceMatrix.array; for (let i = 0; i < im.count && i < 400; i++) { const o = i * 16; if (a[o + 5] < .98) continue; benches.push({ x: a[o + 12], y: a[o + 13], z: a[o + 14], yaw: Math.atan2(a[o + 8], a[o + 10]) }); } } view.benches = benches;
  };
  const day = h => h < 5 ? .10 : h < 7 ? .10 + (h - 5) * .22 : h < 9 ? .54 + (h - 7) * .2 : h < 19.5 ? 1 : h < 22 ? 1 - (h - 19.5) * .16 : h < 24 ? .6 - (h - 22) * .22 : .12;
  ctx.events.on('bell', e => { const p = state.player; sim.bell(e?.x ?? p.pos.x, e?.z ?? p.pos.z, Math.sin(p.yaw), Math.cos(p.yaw)); });

  const { clips } = baked, row = (c, p) => clips[c].start + (p < 0 ? 0 : p > .9999 ? .9999 : p) * clips[c].n;
  const put = (p, b) => {
    if (p.n >= p.cap) return false; const a = p.a, o = p.n++ * F, L = b.look; a[o] = b.x; a[o + 1] = b.y + b.lift; a[o + 2] = b.z; a[o + 3] = b.yaw; a[o + 4] = row(b.clip, b.ph); a[o + 5] = row(b.from, b.fph); a[o + 6] = b.blend * b.blend * (3 - 2 * b.blend); a[o + 7] = b.hy;
    a[o + 8] = L.coat; a[o + 9] = L.trousers; a[o + 10] = L.hair; a[o + 11] = L.accent; a[o + 12] = L.skin; a[o + 13] = L.bag; a[o + 14] = L.shoes; a[o + 15] = b.mask; a[o + 16] = b.hp; a[o + 17] = b.light; a[o + 18] = L.seed; a[o + 19] = b.fade; a[o + 20] = L.h; a[o + 21] = L.w; a[o + 22] = L.head; a[o + 23] = 0; return true;
  };
  let tick = 0; const NM = [0, 0]; const info = { calls: 0, tris: 0, near: 0, far: 0, shadow: 0 };
  function draw(dt) {
    for (const p of pools) p.n = 0; dogs.begin(); blobs.begin(); talk.begin(); const c = camera.position, sun = 1 - env.night, list = sim.list; tick++;
    if (!high) for (let i = 0; i < list.length; i++) {
      const b = list[i], dx = b.x - c.x, dy = b.y - c.y, dz = b.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), seen = inView(b.x, b.y, b.z), k = b.look.kind; if ((i + tick) % 24 === 0 || b.age === undefined) { b.light = lightAt(b.x, b.z); b.age ??= 0; }
      b.age += dt; b.fade = b.first ? 1 : Math.min(1, b.age * 1.4); if (!seen && d > SHADOW) continue;
      const up = b.clip === 'walkU' || b.clip === 'idleU'; b.mask = b.look.mask; if (b.clip === 'phone' || b.clip === 'sitPhone') b.mask |= bit(TOG.phone); if (up) b.mask = (b.mask | bit(TOG.umbrella)) & ~bit(TOG.shopper); if (b.clip !== 'mug') b.mask &= ~bit(TOG.mug);
      if (seen) { if (!(d < NEAR && put(near[k], b))) put(far[k], b); if (up) put(brolly, b); if (d < 75 && !b.seat) { blobs.put(b.x, b.y + b.lift + .012, b.z, (.34 + .22 * sun) * (1 - d / 75) * b.fade, 0, 0); } if (b.sayT > 0 && b.say >= 0 && d < 45) talk.put(b, 1.9 * b.look.h + (up ? .45 : .12)); if (b.leash && d < 130) { const s = Math.sin(b.yaw), q = Math.cos(b.yaw), h = b.look.h; dogs.put(b, b.x + (q * .27 + s * .24) * h, b.y + b.lift + 1.0 * h, b.z + (-s * .27 + q * .24) * h); } }
      if (shad.length && d < SHADOW && sun > .02) put(shad[k], b);
    }
    info.near = info.far = info.shadow = 0; for (const p of near) info.near += p.n; for (const p of far) info.far += p.n; for (const p of shad) info.shadow += p.n;
    for (const p of pools) { p.geo.instanceCount = p.n; p.mesh.visible = p.n > 0; if (p.n) { p.buf.clearUpdateRanges(); p.buf.addUpdateRange(0, p.n * F); p.buf.needsUpdate = true; } } dogs.end(); blobs.end(); talk.end();
    info.calls = info.tris = 0; for (const o of root.children) if (o.visible) { const q = o.geometry.instanceCount * o.geometry.index.count / 3; info.calls++; info.tris += q; if (o.castShadow && !shad.some(p => p.mesh === o)) { info.calls++; info.tris += q; } }
  }
  function update(dt, t) {
    const c = camera.position, S = ctx.services; camera.updateMatrixWorld(); PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PV); camera.getWorldDirection(dir);
    const h = c.y - ground.terrain(c.x, c.z); let ahead = 0; if (h > 12) ahead = dir.y < -.05 ? Math.min(260, h * Math.hypot(dir.x, dir.z) / -dir.y) : Math.min(120, h); if (state.mode === 'ride') ahead = Math.min(38, Math.abs(state.player.speed) * 5); const l = Math.hypot(dir.x, dir.z) || 1; // from the air the crowd gathers where you look
    view.x = c.x; view.y = c.y; view.z = c.z; view.fx = c.x + dir.x / l * ahead; view.fz = c.z + dir.z / l * ahead; high = h > 420; if (high) { draw(dt); return; }
    const p = state.player; view.rider = state.mode === 'ride' ? rider : null; if (view.rider) { rider.x = p.pos.x; rider.y = p.pos.y; rider.z = p.pos.z; rider.yaw = p.yaw; rider.speed = Math.abs(p.speed); }
    view.hour = env.time; view.rain = env.weather === 'rain'; view.target = Math.round(180 * quality.density * day(env.time) * (view.rain ? .75 : 1)); view.cars = S.traffic?.cars ?? null; view.trams = S.rail?.trams ?? null; view.walkSignal = S.furniture?.walkSignal ?? null; view.spots = S.market?.spots ?? null; if (t - benchAt > 2) { benchAt = t; findBenches(); }
    const n = sim.list.length; sim.step(dt, view); if (sim.list.length > n + 8) for (const b of sim.list) if (b.age === undefined) b.first = true; draw(dt);
  }
  ctx.services.people = { list: sim.list, sim, net, info };
  return { update };
}
