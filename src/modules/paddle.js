// Paddle the Alzette from the Grund to Pfaffenthal, under the Bock cliffs and the Rout Bréck. By day a Duck Race is on: a few hundred
// rubber ducks drift down the same water. Stop at the blue paddle sign in the Grund and press Enter. W/S speed, A/D steer, Enter gets out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makePath, stretch, duckAt } from './thrills/logic.js';
import { signMaterial } from './ask.js';

const S0 = 6290, S1 = 8400, RACE = [40, 640], NOTES = [[474, 'Under the Bock, where Siegfried built his castle in 963'], [962, 'Clausen, the old brewery quarter'], [1500, 'The Alzette turns north towards Pfaffenthal'], [2060, 'Pfaffenthal. The Rout Bréck is 74 m overhead']];
const tint = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };

export default async function create(ctx) {
  const { events, state, services, camera, input, world, scene, env, quality } = ctx, ask = services.ask, line = world.lines.find(l => l.k === 'river' && l.name === 'Alzette' && l.p.length > 300); if (!ask || !line) return null;
  const level = services.water?.levelAt, pts = stretch(line.p, S0, S1, 3); let ly = pts[0][1] + .2; for (const p of pts) { const y = level?.(p[0], p[2]); if (y != null && Math.abs(y - ly) < 3) ly = y; else if (y != null && y < ly) ly = y; p[1] = ly; } await ctx.breathe();
  const path = makePath(pts), A = {}, B = {}, g0 = services.bike?.nav?.nearest(pts[3][0], pts[3][1], pts[3][2], null, 160); if (!g0) return null;
  ask.sign(signMaterial('#1b6fa8', g => { g.beginPath(); g.moveTo(40, 96); g.lineTo(88, 32); g.stroke(); g.beginPath(); g.ellipse(92, 27, 9, 15, .65, 0, 7); g.fill(); g.beginPath(); g.ellipse(36, 101, 9, 15, .65, 0, 7); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(30, 62); g.quadraticCurveTo(42, 52, 54, 62); g.moveTo(74, 74); g.quadraticCurveTo(86, 64, 98, 74); g.stroke(); }), g0.x, g0.y + 4.4, g0.z);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: 0 });
  // kayak with a paddler
  const hull = tint(new THREE.SphereGeometry(1, 14, 8).scale(.4, .2, 2.15), 0xc8302a), deck = tint(new THREE.SphereGeometry(1, 10, 6).scale(.27, .08, .5).translate(0, .15, -.1), 0x1c1f24), body = tint(new THREE.BoxGeometry(.42, .5, .26).translate(0, .46, -.15), 0x1f5a8a), head = tint(new THREE.SphereGeometry(.13, 10, 8).translate(0, .86, -.14), 0xd9a583), cap = tint(new THREE.SphereGeometry(.14, 10, 6, 0, 6.3, 0, 1.5).translate(0, .88, -.14), 0xe8c23a);
  const boat = new THREE.Group(), shell = new THREE.Mesh(mergeGeometries([hull, deck, body, head, cap]), mat), pad = new THREE.Mesh(mergeGeometries([tint(new THREE.CylinderGeometry(.018, .018, 2.2, 6).rotateZ(Math.PI / 2), 0x2a2a2a), tint(new THREE.BoxGeometry(.34, .16, .02).translate(1.08, 0, 0), 0xf0c050), tint(new THREE.BoxGeometry(.34, .02, .16).translate(-1.08, 0, 0), 0xf0c050)]), mat);
  pad.position.set(0, .58, .2); shell.castShadow = pad.castShadow = true; boat.add(shell, pad); boat.name = 'kayak'; boat.visible = false; scene.add(boat);
  // rubber ducks
  const N = Math.round(120 + 150 * Math.min(1.2, quality.density)), dg = mergeGeometries([tint(new THREE.SphereGeometry(.3, 10, 7).scale(1, .78, 1.25), 0xf7c81e), tint(new THREE.SphereGeometry(.19, 9, 7).translate(0, .33, .27), 0xf7c81e), tint(new THREE.ConeGeometry(.07, .17, 6).rotateX(Math.PI / 2).translate(0, .31, .5), 0xe8731c), tint(new THREE.SphereGeometry(.03, 5, 4).translate(.1, .4, .41), 0x16181a), tint(new THREE.SphereGeometry(.03, 5, 4).translate(-.1, .4, .41), 0x16181a), tint(new THREE.ConeGeometry(.13, .2, 5).rotateX(-1.1).translate(0, .14, -.4), 0xf7c81e)]);
  const ducks = new THREE.InstancedMesh(dg, mat, N); ducks.name = 'duck race'; ducks.frustumCulled = false; ducks.castShadow = true; scene.add(ducks); const L = RACE[1] - RACE[0]; path.at((RACE[0] + RACE[1]) / 2, A); const mx = A.x, mz = A.z; ctx.lod(ducks, mx, mz, L / 2 + 30, 650, -1e9);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3(.55, .55, .55), D = {}, look = new THREE.Vector3();

  let trip = null, cool = 0, told = false, clock = 0, quack = 0;
  const start = () => { if (trip || state.mode !== 'ride') return; trip = { s: 4, o: 0, v: 0, yaw: Math.atan2(pts[2][0] - pts[1][0], pts[2][2] - pts[1][2]), t: 0, note: 0, cy: 0, won: false, on: false }; state.seat = 'kayak'; ask.card('Alzette', 'By kayak from the Grund to Pfaffenthal. W and S for speed, A and D to steer', 'Free', 1.1); events.emit('sound', { name: 'pickup' }); };
  const stop = () => { const t = trip; if (!t) return; path.at(t.s, A); const s = services.bike?.nav?.nearest(A.x, A.y + 1, A.z, null, 400); trip = null; boat.visible = false; state.seat = null; cool = 3; if (s) services.bike.spawn(s.x, s.z, s.yaw, s.y); ask.card('Alzette', `${Math.round(t.s / 10) * 10} m paddled. Fare: 0,00 €`, 'Free', .9); events.emit('sound', { name: 'whoosh', gain: .4 }); };
  events.on('mode', () => { if (trip) { trip = null; boat.visible = false; state.seat = null; } });
  services.paddle = { gate: g0, path, start, stop, ducks: N, get on() { return !!trip; }, get trip() { return trip; } };

  return {
    update(dt, t) {
      cool -= dt; clock = t; const day = env.night < .55, p = state.player; ducks.count = day ? N : 0;
      if (day && ducks.visible) { for (let i = 0; i < N; i++) { duckAt(i, t, L, D); path.at(RACE[0] + D.s, B); E.set(0, Math.atan2(B.tx, B.tz) + D.yaw, D.roll, 'YXZ'); Q.setFromEuler(E); P.set(B.x + B.tz * D.off, B.y + .07 + D.bob, B.z - B.tx * D.off); M.compose(P, Q, SC); ducks.setMatrixAt(i, M); } ducks.instanceMatrix.needsUpdate = true; }
      if (!trip) {
        if (state.mode !== 'ride' || state.seat) return; const d = Math.hypot(p.pos.x - g0.x, p.pos.z - g0.z);
        if (cool <= 0 && d < 14 && Math.abs(p.pos.y - g0.y) < 6 && p.speed < 6) ask.offer('Paddle the Alzette to Pfaffenthal', start);
        if (!told && day && Math.hypot(p.pos.x - mx, p.pos.z - mz) < 170) { told = true; events.emit('toast', { text: `Duck Race on the Alzette! ${N} rubber ducks are drifting from the Grund to the Bock`, icon: '🦆', ms: 6500 }); events.emit('sound', { name: 'duck', gain: .6 }); }
        return;
      }
      const T = trip, K = input.keys; T.t += dt; if (!T.on) { if (T.t < .9) return; T.on = true; boat.visible = true; }
      const want = K.has('KeyW') || K.has('ArrowUp') ? 9.5 : K.has('KeyS') || K.has('ArrowDown') ? 1.2 : 4.4; T.v += (want - T.v) * (1 - Math.exp(-dt * 1.4)); T.s += T.v * dt;
      T.o = Math.max(-2.6, Math.min(2.6, T.o + (input.axis('KeyA', 'KeyD') + input.axis('ArrowLeft', 'ArrowRight')) * dt * 2.4)); path.at(T.s, A);
      const h = Math.atan2(A.tx, A.tz); T.yaw += Math.atan2(Math.sin(h - T.yaw), Math.cos(h - T.yaw)) * (1 - Math.exp(-dt * 2.2)); const sx = Math.sin(T.yaw), sz = Math.cos(T.yaw), bx = A.x + A.tz * T.o, bz = A.z - A.tx * T.o, by = A.y + .1 + Math.sin(t * 1.9) * .03;
      boat.position.set(bx, by, bz); boat.rotation.set(Math.sin(t * 1.3) * .02, T.yaw, Math.sin(t * 2.1) * .05 * (T.v / 5), 'YXZ'); pad.rotation.set(0, Math.sin(t * T.v * .55) * .25, Math.sin(t * T.v * .55) * .5);
      const m = input.mouse; if (m.down) T.cy -= m.dx * .005; else T.cy *= Math.exp(-dt * .6); const cs = Math.sin(T.yaw + T.cy), cz = Math.cos(T.yaw + T.cy);
      camera.position.set(bx - cs * 6.2, by + 2.5, bz - cz * 6.2); look.set(bx + cs * 5, by + .9, bz + cz * 5); camera.lookAt(look); camera.updateMatrixWorld();
      while (T.note < NOTES.length && T.s > NOTES[T.note][0]) events.emit('toast', { text: NOTES[T.note++][1], icon: '🛶', ms: 5000 });
      if (day && !T.won && T.s > RACE[1] + 6) { T.won = true; events.emit('toast', { text: `You beat all ${N} ducks to the Bock`, icon: '🦆', ms: 4500 }); events.emit('sound', { name: 'success' }); }
      if (day && T.s > RACE[0] && T.s < RACE[1] && (quack -= dt) < 0) { quack = 3.5 + (T.s % 3); events.emit('sound', { name: 'duck', x: bx, y: by, z: bz, gain: .5 }); }
      if (T.s >= path.len - 3) stop(); else ask.offer('Get out of the kayak', stop, `${Math.round(path.len - T.s)} m to go`);
    },
  };
}
