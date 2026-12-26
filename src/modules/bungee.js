// Bungee off the Rout Bréck (Pont Grande-Duchesse Charlotte), 74 m over Pfaffenthal. Stop at the middle of the bridge and press Enter.
import { createJump } from './thrills/logic.js';
import { signMaterial } from './ask.js';

export default async function create(ctx) {
  const { events, state, services, camera, input, ground, world } = ctx, ask = services.ask; if (!ask) return null;
  const foot = world.roads.find(r => r.bridge && r.k === 'footway' && /Grande-Duchesse Charlotte/.test(r.name ?? '')), road = world.roads.find(r => r.bridge && r.k !== 'footway' && /Grande-Duchesse Charlotte/.test(r.name ?? '')); if (!foot || !road) return null;
  const mid = r => { const p = r.p, n = p.length; return [(p[0] + p[n - 3]) / 2, (p[1] + p[n - 2]) / 2, (p[2] + p[n - 1]) / 2]; }, F = mid(foot), R = mid(road), ox = F[0] - R[0], oz = F[2] - R[2], ol = Math.hypot(ox, oz) || 1, nx = ox / ol, nz = oz / ol;
  const X = F[0] + nx * 3.2, Z = F[2] + nz * 3.2, Y = F[1] + 1.2, floor = ground.terrain(X, Z), drop = Math.max(20, Math.min(64, Y - floor - 7)), yaw0 = Math.atan2(-nx, -nz); // camera yaw that faces away from the bridge
  ask.sign(signMaterial('#b3202a', g => { g.beginPath(); g.moveTo(64, 26); g.lineTo(52, 44); g.lineTo(76, 58); g.lineTo(52, 72); g.lineTo(64, 84); g.stroke(); g.beginPath(); g.moveTo(48, 84); g.lineTo(64, 104); g.lineTo(80, 84); g.closePath(); g.fill(); }), F[0], F[1] + 4.4, F[2]);
  let J = null, phase = '', t = 0, yaw = 0, pitch = 0, best = 0, cool = 0;
  const start = () => { if (phase || state.mode !== 'ride') return; phase = 'card'; t = 0; state.seat = 'bungee'; ask.card('Rout Bréck', `Bungee, ${Math.round(drop)} m down towards Pfaffenthal. Three, two, one…`, 'Free fall'); events.emit('sound', { name: 'tram_bell', gain: .5 }); };
  const end = () => { phase = ''; J = null; state.seat = null; cool = 2; if (services.bike?.cam) services.bike.cam.snap = true; };
  events.on('mode', () => { if (phase) end(); });
  services.bungee = { at: [F[0], F[1], F[2]], drop, start, get on() { return !!phase; }, get jump() { return J; } };
  return {
    update(dt) {
      cool -= dt; const p = state.player;
      if (!phase) { if (state.mode === 'ride' && !state.seat && cool <= 0 && p.speed < 6 && Math.abs(p.pos.y - F[1]) < 4 && Math.hypot(p.pos.x - F[0], p.pos.z - F[2]) < 14) ask.offer('Bungee off the Rout Bréck', start, `${Math.round(drop)} m`); return; }
      t += dt; const m = input.mouse; if (m.down) { yaw -= m.dx * .004; pitch -= m.dy * .004; }
      if (phase === 'card') { if (t > 1) { phase = 'edge'; t = 0; yaw = pitch = 0; } else return; }
      if (phase === 'edge') { camera.position.set(X, Y + .5, Z); camera.rotation.set(-.25 - t * .9 + pitch, yaw0 + yaw, 0, 'YXZ'); if (t > 1.3) { phase = 'fall'; t = 0; J = createJump(drop); events.emit('sound', { name: 'whoosh', gain: .9 }); } }
      else if (phase === 'fall') {
        const v0 = J.v; J.step(dt); if (v0 > 0 && J.v <= 0 && J.s > J.L) events.emit('sound', { name: 'whoosh', gain: .5 }); // the cord catches
        const sw = Math.min(1, t / 6), look = Math.max(-1.45, Math.min(.5, -1.42 * Math.exp(-t / 7) - J.v * .012 + .12 * sw));
        camera.position.set(X + Math.sin(t * .9) * 1.6 * sw * nx - Math.cos(t * .7) * .8 * sw * nz, Y + .5 - J.s, Z + Math.sin(t * .9) * 1.6 * sw * nz + Math.cos(t * .7) * .8 * sw * nx);
        camera.rotation.set(look + pitch, yaw0 + yaw + Math.sin(t * .5) * .5 * sw, Math.sin(t * 1.3) * .1 * sw, 'YXZ');
        if (t > 16) { phase = 'out'; t = 0; const deep = Math.round(J.max); ask.card('Rout Bréck', `${deep} m of free fall and bounce. Back on the bridge`, 'Free', .9); if (deep > best) { best = deep; events.emit('toast', { text: `Bungee: ${deep} m down from the Rout Bréck. Fare 0,00 €`, icon: '🪂', ms: 5000 }); events.emit('sound', { name: 'success' }); } }
      } else if (phase === 'out' && t > .5) end();
      camera.updateMatrixWorld();
    },
  };
}
