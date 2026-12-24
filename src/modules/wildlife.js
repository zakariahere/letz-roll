// Small life and air: pigeons, crows, jackdaws, ducks, swans, a kestrel, cats, squirrels, smoke, steam, leaves, a balloon, airliners, bells.
import * as THREE from 'three';
import { rng, clamp } from '../core/util.js';
import { MODELS } from './wildlife/geo.js';
import { creatureMaterial, creatureDepth, pool } from './wildlife/material.js';
import { findSites } from './wildlife/sites.js';
import { createSim } from './wildlife/sim.js';
import { findChimneys, createSmoke, createGrilles, createLeaves, createBalloon, createPlane, createContrails } from './wildlife/air.js';

const CHURCHES = [{ name: 'Notre-Dame', x: -868, y: 118, z: 690 }, { name: 'Saint-Michel', x: -594, y: 88, z: 526 }, { name: 'Saint-Jean', x: -496, y: 44, z: 590 }];
export default async function create(ctx) {
  const { world, ground, collide, scene, quality, state, env, camera, events } = ctx, V = quality.view / 1500, D = quality.density;
  const sites = await findSites(world, ground, collide, ctx.services.water?.levelAt ?? null, D, ctx.breathe);
  const sim = createSim(sites, { density: D, height: (x, z, y) => ground.height(x, z, y) + .012, blocked: (x, z, y) => { const b = collide.buildingAt(x, z); return !!b && y < b.r; } }); await ctx.breathe();

  // cats sit on real coping stones: the walls module draws each one as a level quad marked (3, .2) in aInfo
  const tops = [], W = scene.getObjectByName('walls'), fenced = new Set(), fk = (x, z) => Math.round(x) * 8192 + Math.round(z); if (W) for (const m of W.children) { const g = m.geometry, P = g.attributes.position; if (!g.attributes.aLayer || !P?.array || Math.hypot(m.geometry.boundingSphere.center.x + 470, m.geometry.boundingSphere.center.z - 700) > 900) continue; const a = P.array; for (let i = 0; i + 5 < a.length; i += 6) { const n = Math.max(1, Math.ceil(Math.hypot(a[i + 3] - a[i], a[i + 5] - a[i + 2]))); if (n < 12) for (let k = 0; k <= n; k++) fenced.add(fk(a[i] + (a[i + 3] - a[i]) * k / n, a[i + 2] + (a[i + 5] - a[i + 2]) * k / n)); } }
  if (W) for (const m of W.children) { const g = m.geometry, I = g.attributes.aInfo, P = g.attributes.position, N = g.attributes.normal; if (!I || !P?.array || !N) continue; const s = g.boundingSphere; if (s && Math.hypot(s.center.x + 470, s.center.z - 700) > s.radius + 420) continue; for (let i = 0; i + 3 < P.count; i += 4) { const n = N.array[i * 4 + 1]; if (n < 120 || Math.abs(I.array[i * I.itemSize + 1] - 3) > .01 || Math.abs(I.array[i * I.itemSize + 2] - .2) > .01) continue; const a = P.array, k = i * 3, L = Math.hypot(a[k + 3] - a[k], a[k + 5] - a[k + 2]); if (L < 1.6 || Math.abs(a[k + 4] - a[k + 1]) > L * .16) continue; const x = (a[k] + a[k + 6]) / 2, z = (a[k + 2] + a[k + 8]) / 2, y = a[k + 1]; if (y > 34 || x < -760 || x > -180 || z < 420 || z > 1010) continue; let bar = false; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) bar ||= fenced.has(fk(x + p, z + q)); if (bar) continue; const road = ground.nearestRoad(x, z, 9); if (!road || Math.abs(road.y - y) > 3.2) continue; tops.push([(a[k] + a[k + 9]) / 2, (a[k + 1] + a[k + 10]) / 2, (a[k + 2] + a[k + 11]) / 2, (a[k + 3] + a[k + 6]) / 2, (a[k + 4] + a[k + 7]) / 2, (a[k + 5] + a[k + 8]) / 2]); } }
  { const r = rng(88); for (let i = tops.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [tops[i], tops[j]] = [tops[j], tops[i]]; } } sim.addCats(tops, Math.round(14 * D)); await ctx.breathe();

  const mat = creatureMaterial(ctx.uniforms), depth = quality.shadow ? creatureDepth(ctx.uniforms) : null, P = {};
  for (const [k, cap, cast] of [['pigeon', 110, 1], ['corvid', 90, 1], ['duck', 40, 1], ['swan', 12, 1], ['kestrel', 1, 0], ['cat', 16, 1], ['squirrel', 14, 1]]) { P[k] = pool(MODELS[k](), cap, mat, cast ? depth : null, k); scene.add(P[k].mesh); }
  const out = (k, x, y, z, yaw, open, ph, amp, walk, pitch, roll, hp, hy, seed, light, scale, tail) => { const p = P[k]; if (p.n >= p.cap) return; const a = p.a, o = p.n++ * 16; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = yaw; a[o + 4] = open; a[o + 5] = ph; a[o + 6] = amp; a[o + 7] = walk; a[o + 8] = pitch; a[o + 9] = roll; a[o + 10] = hp; a[o + 11] = hy; a[o + 12] = seed; a[o + 13] = light; a[o + 14] = scale; a[o + 15] = tail; };

  // --- air
  const r = rng(6021), chim = findChimneys(scene).filter(() => r() < .4).map(c => ({ x: c[0], y: c[1] + .05, z: c[2], seed: r(), k: .7 + r() * .6, steam: false })), grilles = [];
  { const list = world.roads.filter(o => /pedestrian|living_street/.test(o.k) && !o.bridge && !o.tunnel && o.p.length > 5 && o.p[0] > -1250 && o.p[0] < -430 && o.p[2] > 250 && o.p[2] < 1900); for (const o of list) { if (grilles.length >= 16) break; const q = rng(o.i), i = Math.floor(q() * (o.p.length / 3 - 1)) * 3, t = .3 + q() * .4, dx = o.p[i + 3] - o.p[i], dz = o.p[i + 5] - o.p[i + 2], L = Math.hypot(dx, dz); if (L < 6 || q() > .6) continue; const s = (o.w / 2 - .9) * (q() < .5 ? 1 : -1), x = o.p[i] + dx * t - dz / L * s, z = o.p[i + 2] + dz * t + dx / L * s; if (grilles.some(g => Math.hypot(g.x - x, g.z - z) < 70) || collide.resolve(x, z, .8, ground.height(x, z)).hit || ground.normal(x, z)[1] < .985) continue; grilles.push({ x, y: ground.height(x, z), z, yaw: Math.atan2(dx, dz) + Math.PI / 2, seed: q(), k: 1, steam: true }); } }
  const smoke = createSmoke(ctx, [...chim, ...grilles.map(g => ({ ...g, y: g.y + .1 }))], { max: Math.round(34 * D), far: 330 * V }), grille = createGrilles(ctx, grilles); await ctx.breathe();
  const leaves = createLeaves(ctx, Math.round(150 * D)), balloon = createBalloon(ctx), plane = createPlane(ctx), trails = createContrails(ctx);

  // --- sounds and frights
  const quietAt = { duck: -99, wings: -99 }; let hour = Math.floor(env.time), peal = null;
  events.on('bell', e => { const p = state.player.pos; sim.startle(e?.x ?? p.x, e?.z ?? p.z, 9); }); events.on('crash', e => sim.startle(e?.x ?? state.player.pos.x, e?.z ?? state.player.pos.z, 24));
  function bells(dt, t) {
    const h = Math.floor(env.time); if (h !== hour) { hour = h; const c = camera.position; let near = null, m = 900; for (const q of CHURCHES) { const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < m) { m = d; near = q; } } if (near && h >= 6 && h <= 22 && !(state.mode === 'title')) { peal = { c: near, left: h % 12 || 12, t: 0 }; for (const a of sim.aeries) if (Math.hypot(a.x - near.x, a.z - near.z) < 120) a.scare = 6; } }
    if (peal && (peal.t -= dt) <= 0) { const { c } = peal; events.emit('sound', { name: 'church', x: c.x, y: c.y, z: c.z, gain: .8 }); peal.t = 2.1; if (--peal.left <= 0) peal = null; }
  }
  const view = { cx: 0, cy: 0, cz: 0, fx: 0, fy: 0, fz: -1, t: 0, night: 0, scale: V, threat: null, watch: null }, threat = { x: 0, y: 0, z: 0, speed: 0, vx: 0, vz: 0 }, dir = new THREE.Vector3(), last = new THREE.Vector3().copy(camera.position); let carAt = 0;
  function threats(dt) { // the rider first; otherwise a low-flying camera, or the closest moving car
    const p = state.player; view.threat = view.watch = null; if (state.mode === 'ride') { threat.x = p.pos.x; threat.y = p.pos.y; threat.z = p.pos.z; threat.speed = Math.abs(p.speed); threat.vx = p.vel.x; threat.vz = p.vel.z; view.threat = view.watch = threat; }
    else if (state.mode === 'fly' && !ctx.test) { const c = camera.position, g = ground.terrain(c.x, c.z); if (c.y - g < 7 && dt > 0) { threat.x = c.x; threat.y = g; threat.z = c.z; threat.vx = (c.x - last.x) / dt; threat.vz = (c.z - last.z) / dt; threat.speed = Math.min(12, Math.hypot(threat.vx, threat.vz)); view.threat = view.watch = threat; } }
    last.copy(camera.position); carAt -= dt; if (carAt < 0) { carAt = .4; const cars = ctx.services.traffic?.cars; if (cars) for (const f of sim.flocks) { if (Math.hypot(f.x - view.cx, f.z - view.cz) > 160) continue; for (const c of cars) if (Math.abs(c.speed) > 1 && Math.abs(c.x - f.x) < f.R + 5 && Math.abs(c.z - f.z) < f.R + 5) sim.scatter(f, c.x, c.z, 3.6); } }
  }
  const info = { tris: 0, animals: 0 }, box = { flocks: sites.flocks.length, waters: sites.waters.length, woods: sites.woods.length, chimneys: chim.length, grilles: grilles.length, cats: sim.cats.length, tops: tops.length };
  ctx.services.wildlife = { sim, pools: P, plane, balloon, smoke, leaves, info, box, startle: sim.startle };
  const api = {
    update(dt, t) {
      const c = camera.position; camera.getWorldDirection(dir); view.cx = c.x; view.cy = c.y; view.cz = c.z; view.fx = dir.x; view.fy = dir.y; view.fz = dir.z; view.t = t; view.night = env.night; threats(dt);
      for (const k in P) P[k].begin(); sim.step(dt, view, out); info.tris = info.animals = 0; for (const k in P) { P[k].end(); info.animals += P[k].n; info.tris += P[k].n * P[k].tris; }
      const s = sim.stats, near = b => Math.hypot(b.x - c.x, b.z - c.z) < 45; if (s.takeoff && near(s.takeoff) && t - quietAt.wings > 3) { quietAt.wings = t; events.emit('sound', { name: 'whoosh', x: s.takeoff.x, y: s.takeoff.y + 2, z: s.takeoff.z, gain: .45 }); } if (s.quack && near(s.quack) && t - quietAt.duck > 2.5) { quietAt.duck = t; events.emit('sound', { name: 'duck', x: s.quack.x, y: s.quack.y, z: s.quack.z, gain: .7 }); }
      const cold = clamp(.45 + env.night * .4 + env.snow * .3, 0, 1); smoke.update(t, cold); grille.visible = c.y < 160 && c.x > -1500 && c.x < -200 && c.z > 0 && c.z < 2150; leaves.update(t); balloon.update(t); plane.update(dt); trails.update(t); bells(dt, t);
    },
  };
  ctx.services.wildlife.__u = api.update; return api;
}
