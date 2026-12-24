// Chase, close and handlebar cameras. The boom shortens at walls and rises over ground, quickly in and gently out.
import * as THREE from 'three';
import { clamp, damp, dampAngle, smooth, lerp } from '../../core/util.js';
const MODES = ['chase', 'close', 'handlebar'], RIG = { chase: [4.7, 1.95, 1.28, 62], close: [2.75, 1.62, 1.36, 58], handlebar: [0, 0, 0, 74] };
export function createCamera(ctx) {
  const { camera, ground, collide, input, settings } = ctx, E = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), want = new THREE.Vector3(), eye = new THREE.Vector3();
  const c = { mode: 0, free: false, yaw: 0, orbit: 0, tilt: 0, idle: 9, dist: 4.7, high: 1.95, fov: 62, snap: true, first: false, shake: 0, y: 0, roll: 0, extra: 0, zoom: 1 };
  const solid = (x, y, z) => { const b = collide.buildingAt(x, z); return !!b && y < b.r + .2 && !(b.t?.min_height && y < b.g + parseFloat(b.t.min_height) - .3) && !(collide.corridor(x, z, undefined, b) && y < b.g + 3.2); };
  /** A free-standing wall, stall or parked car, but not a post or a trunk: three points side by side are all taken. (sx, sz) is the boom's direction. */
  const block = (x, y, z, sx, sz) => { const l = Math.hypot(sx, sz) || 1, u = -sz / l * .42, w = sx / l * .42; return collide.resolve(x, z, .12, y).hit && collide.resolve(x + u, z + w, .12, y).hit && collide.resolve(x - u, z - w, .12, y).hit; };
  c.next = () => { c.mode = (c.mode + 1) % 3; c.first = c.mode === 2; c.orbit = c.tilt = 0; return MODES[c.mode]; };
  c.update = (p, rig, dt, t) => {
    if (c.free) return; const M = input.mouse, k = .0042, key = input.axis('KeyE', 'KeyQ'), moved = M.dx || M.dy; if (moved || key) { c.idle = 0; c.orbit -= M.dx * k; c.tilt += M.dy * k * (settings.invertY ? -1 : 1); c.orbit += key * 2.1 * dt; } else if (!M.down) c.idle += dt;
    if (M.wheel) c.zoom = clamp(c.zoom * (1 + M.wheel * .1), .7, 1.9); const sp = Math.abs(p.v); if (c.idle > (sp > 1.5 ? 1.3 : 6)) { c.orbit = dampAngle(c.orbit, 0, 2.2, dt); c.tilt = damp(c.tilt, 0, 2.2, dt); } c.orbit = Math.atan2(Math.sin(c.orbit), Math.cos(c.orbit)); c.tilt = clamp(c.tilt, c.first ? -.7 : -.42, c.first ? .7 : 1.05);
    const R = RIG[MODES[c.mode]], fast = smooth(6, 16, sp); c.shake = damp(c.shake, p.rumble * Math.min(1, sp / 6) + (p.crash > 1.2 ? 1.2 : 0), 8, dt); const jx = Math.sin(t * 67) * c.shake, jy = Math.sin(t * 83 + 2) * c.shake; let fov = R[3] + 13 * fast;
    if (c.first) {
      eye.copy(rig.eyeW); c.y = c.snap ? eye.y : damp(c.y, eye.y, 26, dt); const fw = p.yaw + p.yawRate * .16 + c.orbit; c.yaw = c.snap ? fw : dampAngle(c.yaw, fw, 16, dt); c.roll = damp(c.roll, p.lean * .55, 9, dt);
      camera.position.set(eye.x - Math.sin(p.yaw) * .27, c.y - .09 + jy * .004, eye.z - Math.cos(p.yaw) * .27); E.set(-.20 - c.tilt + p.pitch * .75 + jy * .002, c.yaw + Math.PI, c.roll); camera.quaternion.setFromEuler(E);
    } else {
      const lag = c.snap ? p.yaw : dampAngle(c.yaw, p.yaw + p.yawRate * .10, lerp(2.6, 5, smooth(0, 6, sp)), dt); c.yaw = lag; const a = lag + c.orbit, reach = R[0] * c.zoom + 1.1 * fast; c.roll = damp(c.roll, p.lean * .10, 5, dt);
      at.set(p.x, 0, p.z); const ty = p.y + R[2] + p.bob * .3; c.y = c.snap ? ty : damp(c.y, ty, p.grounded ? 13 : 7, dt); at.y = c.y; const el = clamp(Math.atan2(R[1] - R[2], R[0]) + .07 + c.tilt - p.pitch * .45, -.25, 1.35), ce = Math.cos(el), se = Math.sin(el), sx = -Math.sin(a) * ce, sz = -Math.cos(a) * ce;
      // walk the boom outwards; stop before a wall, lift over a bank
      let free = reach, up = 0; const step = .4; for (let d = .5; d <= reach + .35; d += step) { const x = at.x + sx * d, z = at.z + sz * d, y = at.y + se * d; if (solid(x, y, z) || block(x, y, z, sx, sz)) { free = Math.max(.75, d - .55); break; } const g = ground.sample(x, z, y + .2, .2).y + .38; if (g > y) up = Math.max(up, (g - y) / d); const lid = ground.sample(x, z, y + .8, 0); if (lid.deck && lid.y > at.y + .3) { free = Math.max(.75, d - .5); break; } } // a bridge overhead shortens the boom
      c.dist = c.snap ? free : free < c.dist ? Math.min(damp(c.dist, free, 16, dt), free + .45) : damp(c.dist, free, 2.4, dt); c.extra = c.snap ? up : damp(c.extra, Math.min(up, 1.6), up > c.extra ? 12 : 2, dt); const near = smooth(2.2, .8, c.dist) * .55, d = c.dist; want.set(at.x + sx * d, at.y + (se + c.extra) * d + near, at.z + sz * d); if (solid(want.x, want.y, want.z)) { want.y = Math.min(want.y, at.y + se * d); for (let i = 0; i < 6 && solid(want.x, want.y, want.z); i++) { const k = 1 - (i + 1) / 6; want.set(at.x + sx * d * k, at.y + se * d * k * .6, at.z + sz * d * k); } } // under an arch the lift must not push the camera into the ceiling
      const floor = ground.sample(want.x, want.z, want.y + .2, .2).y + .35; if (want.y < floor) want.y = floor;
      camera.position.copy(want); camera.position.y += jy * .010; at.x += Math.sin(p.yaw) * (1.1 + fast) * Math.cos(c.orbit); at.z += Math.cos(p.yaw) * (1.1 + fast) * Math.cos(c.orbit); at.y += .12 + Math.tan(p.pitch) * .7 * Math.cos(c.orbit); camera.up.set(0, 1, 0); camera.lookAt(at); camera.rotateZ(c.roll + jx * .0025);
    }
    c.fov = c.snap ? fov : damp(c.fov, fov, 3.2, dt); if (Math.abs(camera.fov - c.fov) > .02) { camera.fov = c.fov; camera.updateProjectionMatrix(); } c.snap = false;
  };
  return c;
}
