// Melusina, the mermaid of the city's founding legend. At night she rises from the Alzette below the Bock when a rider comes near.
// Ring your bell and she dives. A quiet secret: the only hint is a glimmer on the water.
import * as THREE from 'three';
import { makePath, LEGEND } from './thrills/logic.js';

export default async function create(ctx) {
  const { events, state, services, world, scene, env } = ctx, line = world.lines.find(l => l.k === 'river' && l.name === 'Alzette' && l.p.length > 300); if (!line) return null;
  const raw = []; for (let i = 0; i < line.p.length; i += 3) raw.push([line.p[i], line.p[i + 1], line.p[i + 2]]); const o = makePath(raw).at(6700, {}), X = o.x, Z = o.z, Y = services.water?.levelAt?.(X, Z) ?? o.y + .2;
  const skin = new THREE.MeshStandardMaterial({ color: 0xe9c9b0, roughness: .6, emissive: 0x6a4a3a, emissiveIntensity: .5 }), tailM = new THREE.MeshStandardMaterial({ color: 0x1fa58c, roughness: .25, metalness: .3, emissive: 0x0f8f7a, emissiveIntensity: .9 }), hairM = new THREE.MeshStandardMaterial({ color: 0xc9772a, roughness: .7, emissive: 0x7a3a10, emissiveIntensity: .5 }), gold = new THREE.MeshStandardMaterial({ color: 0xf0c050, roughness: .3, metalness: .8, emissive: 0xa07818, emissiveIntensity: .8 });
  const g = new THREE.Group(), add = (geo, m, x, y, z, parent = g) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); parent.add(k); return k; }; g.name = 'Melusina';
  add(new THREE.CylinderGeometry(.15, .2, .62, 10), skin, 0, .42, 0); add(new THREE.SphereGeometry(.145, 12, 10), skin, 0, .92, 0); add(new THREE.CylinderGeometry(.05, .06, .12, 8), skin, 0, .78, 0);
  add(new THREE.SphereGeometry(.165, 12, 8, 0, 6.3, 0, 1.9), hairM, 0, .94, -.02); add(new THREE.ConeGeometry(.17, .75, 8), hairM, 0, .55, -.16).rotation.x = .12; add(new THREE.TorusGeometry(.1, .018, 6, 14), gold, 0, 1.06, 0).rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(.24, 12, 8).scale(1, .9, .9), tailM, 0, .1, 0); add(new THREE.CylinderGeometry(.035, .04, .5, 6), skin, -.22, .5, .08).rotation.z = -.35;
  const arm = new THREE.Group(); arm.position.set(.19, .68, 0); g.add(arm); add(new THREE.CylinderGeometry(.035, .04, .5, 6), skin, 0, .25, 0, arm); add(new THREE.SphereGeometry(.05, 6, 5), skin, 0, .52, 0, arm);
  const tail = new THREE.Group(); tail.position.set(0, -.05, -1.5); g.add(tail); add(new THREE.SphereGeometry(.16, 10, 8).scale(1, .7, 1.8), tailM, 0, .1, .2, tail); for (const s of [-1, 1]) { const f = add(new THREE.ConeGeometry(.2, .55, 6).scale(1, 1, .25), tailM, s * .2, .28, -.1, tail); f.rotation.z = -s * .7; }
  const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(120,255,225,.9)'); gr.addColorStop(1, 'rgba(120,255,225,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); glow.position.set(X, Y + .06, Z); glow.renderOrder = 4; scene.add(glow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbffff0, transparent: true, depthWrite: false, fog: false })); ring.position.set(X, Y + .05, Z); scene.add(ring);
  g.position.set(X, Y - 2.2, Z); g.scale.setScalar(1.35); scene.add(g); ctx.lod(glow, X, Z, 6, 420, -1e9); // she and the ring move, so they are culled by hand: ctx.lod would freeze them in place
  let k = 0, dive = 0, met = false, hinted = false, n = 0; try { n = +localStorage.getItem('lr.melusina') || 0; } catch { /* private mode */ }
  events.on('bell', b => { if (k > .7 && Math.hypot(b.x - X, b.z - Z) < 90) { dive = 7; events.emit('toast', { text: LEGEND[1 + n % 2], icon: '🧜‍♀️', ms: 6000 }); events.emit('sound', { name: 'whoosh', x: X, y: Y, z: Z, gain: .7 }); } });
  services.melusina = { x: X, y: Y, z: Z, get risen() { return k; }, get met() { return n; } };
  return {
    update(dt, t) {
      const night = env.night > .55, cam = ctx.camera.position, p = state.mode === 'ride' && !state.seat ? state.player.pos : cam, d = Math.hypot(p.x - X, p.z - Z); dive -= dt;
      glow.material.opacity = night ? .16 + .1 * Math.sin(t * 1.3) + k * .16 : 0; g.visible = ring.visible = k > .01 && Math.hypot(cam.x - X, cam.z - Z) < 420; ring.material.opacity = k * .5 * (1 - (t * .5) % 1); ring.scale.setScalar(1 + ((t * .5) % 1) * 3.5);
      const want = night && d < 60 && dive <= 0 ? 1 : 0; k += (want - k) * (1 - Math.exp(-dt * (want ? 1.1 : 2.4))); if (!g.visible) return;
      g.position.y = Y - 2.2 + k * 2.05 + Math.sin(t * 1.1) * .04; const a = Math.atan2(p.x - X, p.z - Z); g.rotation.y += Math.atan2(Math.sin(a - g.rotation.y), Math.cos(a - g.rotation.y)) * (1 - Math.exp(-dt * 2)); g.rotation.x = dive > 0 ? -(1 - k) * 2.2 : 0;
      arm.rotation.z = -.5 + Math.sin(t * 3.2) * .35 * k; tail.rotation.x = Math.sin(t * 1.6) * .3; tail.position.y = -.05 + Math.sin(t * 1.6 + 1) * .08;
      if (night && !hinted && d < 260 && d > 70) { hinted = true; events.emit('toast', { text: 'Something glimmers in the Alzette below the Bock…', icon: '✨', ms: 5000 }); }
      if (!met && k > .85 && d < 60) { met = true; n++; try { localStorage.setItem('lr.melusina', n); } catch { /* private mode */ } events.emit('toast', { text: LEGEND[0], icon: '🧜‍♀️', ms: 8000 }); events.emit('sound', { name: 'success' }); }
      if (!night || d > 150) met = false;
    },
  };
}
