// The rider: input → physics → rig → camera. Service `bike`: spawn(x,z,yaw,y?), reset(), object3d, body, cam, info.
import * as THREE from 'three';
import { createNav } from './bike/nav.js';
import { createRider } from './bike/physics.js';
import { buildModel } from './bike/model.js';
import { createRig, createScarf } from './bike/rig.js';
import { createFx } from './bike/fx.js';
import { createCamera } from './bike/camera.js';
import { buildMotor } from './bike/motor.js';

export default async function create(ctx) {
  const t0 = performance.now(), { world, ground, collide, scene, state, events, input, env, quality, camera, services } = ctx, low = quality.tier === 'low';
  const nav = createNav(world, ground, collide), p = createRider({ ground, collide }); await ctx.breathe();
  const model = buildModel(ctx.uniforms, low), rig = createRig(model), scarf = createScarf(low); scene.add(model.root, scarf.mesh); rig.eyeW = new THREE.Vector3(); rig.mouth = new THREE.Vector3(); const fx = createFx(ctx), cam = createCamera(ctx), player = state.player, ctl = { pedal: 0, brake: 0, steer: 0, sprint: false, hop: false };
  let placed = false, asked = 0, robot = null, bellAt = -9, press = -1, travel = 0, lift = .035;
  const DEFAULT = [-985, 520]; // Place d'Armes

  function spawn(x, z, yaw, y) {
    let s; if (yaw !== undefined && yaw !== null && !collide.resolve(x, z, .4, ground.height(x, z, y)).hit && !(ground.coverName(x, z) === 'water' && !ground.sample(x, z, y).deck)) s = { x, z, y: ground.height(x, z, y), yaw }; else s = nav.nearest(x, y ?? null, z, yaw ?? null) ?? nav.nearest(DEFAULT[0], null, DEFAULT[1]);
    p.place(s.x, s.y, s.z, s.yaw); placed = true; asked = 0; cam.snap = true; cam.orbit = cam.tilt = 0; write(); return s;
  }
  function reset() { const s = nav.nearest(p.x, p.gy, p.z, p.yaw); if (s) { p.place(s.x, s.y, s.z, s.yaw); cam.snap = true; asked = 0; events.emit('sound', { name: 'whoosh', gain: .4 }); } return s; }
  function write() { const s = Math.sin(p.course), c = Math.cos(p.course); player.pos.set(p.x, p.y, p.z); player.vel.set(s * p.v, p.grounded ? p.v * Math.sin(p.pitch) : p.vy, c * p.v); player.yaw = p.yaw; player.speed = p.v; player.lean = p.lean; player.cadence = p.cadence; player.grounded = p.grounded; player.surface = p.surface; player.deck = p.deck; player.gear = p.gear + 1; player.grade = p.grade; player.effort = p.effort; player.braking = p.braking; player.rumble = p.rumble; player.pedalling = p.pedalling; player.motor = !!p.motor; player.gas = p.gas ?? 0; }
  const motor = buildMotor(model.bones); let hinted = false;
  /** Motorbike on or off. It is the same bike with an engine: about 80 km/h, 108 with Shift. */
  function setMotor(on, quiet) { p.motor = !!on; motor.set(p.motor); try { localStorage.setItem('lr.motor', p.motor ? '1' : '0'); } catch {} if (!quiet) { events.emit('toast', { text: p.motor ? 'Motorbike. W is the throttle, Shift opens it all the way' : 'Back to pedal power', icon: p.motor ? '🏍️' : '🚲', ms: 3200, tag: 'motor' }); events.emit('sound', { name: 'click' }); } }
  try { if (localStorage.getItem('lr.motor') === '1' && !ctx.test) setMotor(true, true); } catch {}
  const bell = () => { if (performance.now() - bellAt < 180) return; bellAt = performance.now(); events.emit('bell', { x: p.x, z: p.z }); };

  events.on('mode', m => { if (m.to !== 'ride') return; const a = m.at; if (a) spawn(a[0], a.length > 2 ? a[2] : a[1], m.yaw, a.length > 2 ? a[1] : m.y); else if (m.from === 'fly' || !placed) { const c = camera.position; if (m.from === 'title' && !placed && ctx.ground.terrain(c.x, c.z) + 60 < c.y) spawn(...DEFAULT); else spawn(c.x, c.z, m.yaw, undefined); } });
  events.on('key', k => { if (state.mode !== 'ride' || state.paused || services.fly?.photo?.on) return; if (k === 'KeyR') reset(); else if (k === 'KeyC') { const n = cam.next(); events.emit('toast', { text: { chase: 'Chase camera', close: 'Close camera', handlebar: 'Rider’s eye' }[n], ms: 1200 }); } else if (k === 'KeyB') bell(); else if (k === 'KeyV') setMotor(!p.motor); });
  events.on('click', e => { if (state.mode === 'ride' && e.button === 0) { press = 0; travel = 0; } });

  const body = model.bones.torso, armL = model.bones.armUL, armR = model.bones.armUR, headS = model.bones.head.scale;
  function update(dt, t) {
    const photo = !!services.fly?.photo?.on, ride = state.mode === 'ride', fair = !!services.fair?.on || !!state.seat, hands = ride && !photo && !fair, wait = hands && !!services.fly?.landing, show = placed && state.mode !== 'title' && !fair; model.root.visible = scarf.mesh.visible = show; if (!show) { fx.update(p, rig, dt, false); return; }
    if (press >= 0) { press += dt; travel += Math.abs(input.mouse.dx) + Math.abs(input.mouse.dy); if (!input.mouse.down) { if (press < .28 && travel < 8 && hands) bell(); press = -1; } }
    const K = input.keys; ctl.hop = false; if (hands && !wait) { ctl.pedal = K.has('KeyW') || K.has('ArrowUp') ? 1 : 0; ctl.brake = K.has('KeyS') || K.has('ArrowDown') ? 1 : 0; ctl.steer = Math.sign(input.axis('KeyD', 'KeyA') + input.axis('ArrowRight', 'ArrowLeft')); ctl.sprint = K.has('ShiftLeft') || K.has('ShiftRight'); ctl.hop = input.pressed.has('Space'); if (robot) Object.assign(ctl, robot.think()); } else { ctl.pedal = ctl.steer = 0; ctl.brake = p.v > .3 ? 1 : 0; ctl.sprint = false; }
    if (ride || Math.abs(p.v) > .02 || !p.grounded || p.crash > 0) { p.people = ride ? services.people?.list : null; p.water = services.water?.levelAt; p.step(dt, ctl, env, services.traffic?.cars, services.rail?.trams); }
    for (const e of p.events) { if (e.type === 'crash') { events.emit('crash', { speed: e.a, x: e.x, z: e.z }); } else if (e.type === 'land') events.emit('land', { impact: e.a }); else if (e.type === 'hop') events.emit('sound', { name: 'whoosh', x: p.x, y: p.y, z: p.z, gain: .25 }); } p.events.length = 0;
    if (p.blocked > 4 && asked <= 0 && ride) { asked = 9; events.emit('toast', { text: 'Stuck? Press R to go back to the road', icon: '🚲', ms: 4500 }); } asked -= dt;
    if (ride && !hinted && !p.motor && p.clock > 25) { hinted = true; events.emit('toast', { text: 'In a hurry? Press V for the motorbike', icon: '🏍️', ms: 5000 }); }
    if (ride) write(); lift += ((p.stairs ? p.tread + Math.abs(Math.sin(p.wheel * 3.4)) * .035 * Math.min(1, Math.abs(p.v)) : p.onCar ? .035 : .06) - lift) * (1 - Math.exp(-14 * dt));
    const first = hands && cam.first && !cam.free; body.scale.setScalar(1); armL.scale.setScalar(1); armR.scale.setScalar(1); rig.pose(p, dt, t, ride ? -cam.orbit * -.9 * (Math.abs(cam.orbit) < 1.7 ? 1 : 0) : 0, lift, first); headS.setScalar(first ? .001 : 1.07);
    rig.eyeW.copy(rig.eye).applyMatrix4(model.tilt.matrixWorld); rig.mouth.copy(rig.eyeW); rig.mouth.y -= .06; scarf.mesh.visible = !first; scarf.update(body, p, dt, t, env.wind); if (first) { body.scale.setScalar(.001); body.updateMatrixWorld(true); armL.scale.setScalar(.001); armR.scale.setScalar(.001); armL.updateMatrixWorld(true); armR.updateMatrixWorld(true); }
    if (hands) cam.update(p, rig, dt, t); fx.update(p, rig, dt, true, first);
  }
  services.bike = { setMotor, get motor() { return !!p.motor; }, spawn, reset, object3d: model.root, body: p, cam, nav, get robot() { return robot; }, set robot(r) { robot = r; }, info: { tris: model.tris, ms: Math.round(performance.now() - t0) } };
  return { update };
}
