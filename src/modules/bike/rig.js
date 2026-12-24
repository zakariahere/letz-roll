// Animates the model from the physics state: cranks, legs, arms, body English, scarf cloth.
import * as THREE from 'three';
import { DIM } from './model.js';
import { damp, clamp, smooth, lerp } from '../../core/util.js';
const v = () => new THREE.Vector3(), X = v(), Y = v(), Z = v(), A = v(), B = v(), K = v(), D = v(), P = v(), m = new THREE.Matrix4(), EX = new THREE.Vector3(1, 0, 0), EY = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();

/** Point a bone (geometry along −y) from a to b with its +z side towards `pole`. */
function aim(bone, a, b, pole) { Y.subVectors(a, b).normalize(); Z.copy(pole).addScaledVector(Y, -pole.dot(Y)).normalize(); X.crossVectors(Y, Z); m.makeBasis(X, Y, Z); bone.quaternion.setFromRotationMatrix(m); bone.position.copy(a); }
/** Two-bone IK: writes both bones; the joint bends towards `pole`. The end is pulled in when out of reach. */
function limb(up, low, a, b, l1, l2, pole) {
  D.subVectors(b, a); let d = D.length(); const max = (l1 + l2) * .9985; if (d > max) { b.copy(a).addScaledVector(D, max / d); D.multiplyScalar(max / d); d = max; } D.divideScalar(d);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); K.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); P.copy(a).addScaledVector(D, x).addScaledVector(K, h); aim(up, a, P, K); aim(low, P, b, K);
}

export function createRig(model) {
  const { root, tilt, bones: b } = model, s = { foot: 1, up: 0, tuck: 0, sway: 0, look: 0, headP: 0, breathe: 0, coast: 0, hx: 0 }, hip = v(), sh = v(), hand = v(), foot = v(), pole = v(), eye = v(), neck = v(), lampPos = v(), tailPos = v();
  b.frame.position.set(0, 0, 0); b.wheelR.position.set(...DIM.rear); b.crank.position.set(...DIM.bb); b.fork.position.set(...DIM.head); root.rotation.order = 'YXZ';
  /** p: physics state, look: head yaw relative to the bike (left positive) */
  function pose(p, dt, t, look = 0, lift = 0, first = false) {
    const sp = Math.abs(p.v), stand = p.grounded && sp < .7 && !p.pedalling && p.crash <= 0 ? 1 : 0, sprint = p.pedalling && (p.effort > .62) && sp < 11.5 ? smooth(.62, .85, p.effort) : 0;
    s.foot = damp(s.foot, stand, stand ? 7 : 11, dt); s.up = damp(s.up, p.stairs && sp > .5 || !p.grounded ? .8 : sprint, 5, dt); s.tuck = damp(s.tuck, smooth(8.5, 14, sp), 3, dt); s.look = damp(s.look, clamp(look * .8 + p.yawRate * .28, -1.15, 1.15), 7, dt); s.breathe += dt * (1.4 + p.effort * 2.2);
    s.sway = damp(s.sway, p.pedalling ? Math.sin(p.crank) * (.012 + .075 * s.up) : 0, 14, dt); const lean = p.lean + s.foot * .115, roll = -(lean + s.sway * -1), down = smooth(0, 1, Math.min(1, Math.abs(p.lean) - .72 > 0 ? (Math.abs(p.lean) - .72) * 1.8 : 0));
    const jig = p.rumble * (Math.sin(t * 71) * .5 + Math.sin(t * 113 + 1) * .5) * Math.min(1, sp / 4), kerb = Math.sin(p.kerb * Math.PI) * .03;
    root.position.set(p.x, p.y + lift + kerb + jig * .006 + down * .2, p.z); root.rotation.set(-p.pitch, p.yaw, 0); tilt.rotation.set(jig * .006, 0, roll);
    b.wheelR.quaternion.setFromAxisAngle(EX, p.wheel); b.crank.quaternion.setFromAxisAngle(EX, p.crank);
    const bar = p.bar * (1 - s.foot * .3) + s.foot * .16 + jig * .012; b.fork.quaternion.setFromAxisAngle(EX, DIM.rake).multiply(q.setFromAxisAngle(EY, bar)); b.wheelF.position.set(...DIM.front).applyQuaternion(b.fork.quaternion).add(b.fork.position); b.wheelF.quaternion.copy(b.fork.quaternion).multiply(q.setFromAxisAngle(EX, p.wheel - DIM.rake));
    // body: bob soaks into the hips, the spine folds with speed and effort
    const br = Math.sin(s.breathe) * .006, bend = .20 + .16 * s.up + .30 * s.tuck - .10 * s.foot + br, bounce = clamp(p.bob, -.12, .06) + jig * .004; hip.set(-s.sway * .55 + s.foot * .035, DIM.hip[1] + .085 * s.up - .035 * s.foot + bounce + (p.pedalling ? Math.cos(p.crank * 2) * .004 : 0), DIM.hip[2] + .13 * s.up + .13 * s.foot);
    b.torso.position.copy(hip); b.torso.rotation.set(bend - bounce * 1.6, s.look * .10 + bar * .12, -s.sway * 1.1 + p.lean * .10 + s.foot * .06, 'YXZ'); b.torso.updateMatrix();
    neck.set(0, .512, .008).applyMatrix4(b.torso.matrix); b.head.position.copy(neck); b.head.rotation.set(-p.pitch * .0 + .06 - .10 * s.tuck * 1 + Math.sin(s.breathe * .5) * .01 + bounce, s.look, lean * .55 + s.sway, 'YXZ'); b.head.updateMatrix(); eye.set(0, .15, .115).applyMatrix4(b.head.matrix);
    b.fork.updateMatrix();
    for (const side of [1, -1]) {
      const L = side > 0; sh.set(DIM.shoulder[0] * side, DIM.shoulder[1], DIM.shoulder[2]).applyMatrix4(b.torso.matrix); hand.set(DIM.grip[0] * side, DIM.grip[1] + .012, DIM.grip[2] - .022).applyMatrix4(b.fork.matrix); pole.set(side * .75, -.62, -.42); limb(L ? b.armUL : b.armUR, L ? b.armLL : b.armLR, sh, hand, DIM.armU, DIM.armL, pole);
      const la = L ? b.armLL : b.armLR; if (first) { P.set(hand.x + side * .06, hand.y - .10, hand.z - .46); la.scale.set(.86, P.distanceTo(hand) / DIM.armL, .86); aim(la, P, hand, pole); } else la.scale.setScalar(1); // from the saddle the sleeves run out of view
      const a = p.crank + (L ? Math.PI : 0), dn = L ? s.foot * smooth(0, 1, s.foot) : 0, fp = .10 * Math.sin(a) + .05; // heel follows through
      foot.set(DIM.pedalX * side, DIM.bb[1] + Math.cos(a) * DIM.crank, DIM.bb[2] + Math.sin(a) * DIM.crank); { const pd = L ? b.pedalL : b.pedalR; pd.position.copy(foot); pd.rotation.x = fp; } const c = Math.cos(fp), sn = Math.sin(fp); foot.y += .125 * c + .10 * sn; foot.z += .125 * sn - .10 * c;
      if (dn > .001) { A.set(.315, .102 + .315 * Math.tan(lean), .02); foot.lerp(A, dn); foot.y += Math.sin(dn * Math.PI) * .06; }
      A.copy(hip); A.x += DIM.hipX * side; A.y -= .01; pole.set(side * (.10 + .22 * dn), .25, 1); limb(L ? b.thighL : b.thighR, L ? b.shinL : b.shinR, A, foot, DIM.thigh, DIM.shin, pole);
      const f = L ? b.footL : b.footR; f.position.copy(foot); f.rotation.set(fp * (1 - dn), dn * .28, dn * lean * side, 'YXZ');
    }
    root.updateMatrixWorld(true); lampPos.set(0, .11, .13).applyMatrix4(b.fork.matrixWorld); tailPos.set(0, .735, -.755).applyMatrix4(tilt.matrixWorld);
  }
  return { pose, s, eye, neck, lampPos, tailPos };
}

/** The loose end of the scarf: a small Verlet ribbon in world space. */
export function createScarf(lowTier) {
  const N = 9, LEN = .062, W = .062, pos = Array.from({ length: N }, v), old = Array.from({ length: N }, v), root = v(), dir = v(), vel = v(), side = v(), t0 = v(), n0 = v(), col = new THREE.Color();
  const g = new THREE.BufferGeometry(), across = 4, V = new Float32Array(N * across * 3), Nn = new Float32Array(N * across * 3), C = new Float32Array(N * across * 3), I = [];
  for (let i = 0; i < N; i++) { col.set(i === N - 1 || i === N - 3 || i === N - 5 ? 0x3f7fae : 0xeef0ec); if (i === N - 4) col.set(0xb23a26); for (let k = 0; k < across; k++) C.set([col.r, col.g, col.b], (i * across + k) * 3); } for (let i = 0; i < N - 1; i++) for (let k = 0; k < across - 1; k++) { const a = i * across + k; I.push(a, a + across, a + 1, a + 1, a + across, a + across + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(V, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0, side: THREE.DoubleSide })); mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'bike:scarf'; let ready = false;
  function update(torso, p, dt, t, wind) {
    root.set(.055, .50, -.052).applyMatrix4(torso.matrixWorld); side.set(1, 0, 0).transformDirection(torso.matrixWorld); if (!ready || pos[0].distanceToSquared(root) > 4) { ready = true; for (let i = 0; i < N; i++) { pos[i].copy(root); pos[i].x -= Math.sin(p.yaw) * LEN * i; pos[i].z -= Math.cos(p.yaw) * LEN * i; old[i].copy(pos[i]); } }
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), h = Math.min(dt, .033), wx = wind * 3.2 * Math.sin(t * .13), wz = wind * 3.2 * Math.cos(t * .11 + 1); pos[0].copy(root); dir.set(.075, .30, -.155).applyMatrix4(torso.matrixWorld);
    for (let i = 1; i < N; i++) {
      const a = pos[i], o = old[i]; vel.subVectors(a, o).divideScalar(h || .016); o.copy(a); const gust = Math.sin(t * 11 - i * 1.15) * (1.2 + Math.abs(p.v) * .55), k = 5.2; // air drags the cloth towards the wind's own speed
      vel.x += ((wx - vel.x) * k + c * gust * 1.4) * h; vel.y += ((Math.sin(t * 9 - i * .9) * Math.abs(p.v) * .32 - vel.y) * k - 7.5) * h; vel.z += ((wz - vel.z) * k - s * gust * 1.4) * h; a.addScaledVector(vel, h);
      // stay outside the backpack: behind its rear face or above it
      const dx = a.x - dir.x, dy = a.y - dir.y, dz = a.z - dir.z, back = -(dx * s + dz * c); if (dy < .13 && back < .165) { const u = .165 - back; a.x -= s * u; a.z -= c * u; }
    }
    for (let it = 0; it < 5; it++) for (let i = 1; i < N; i++) { D.subVectors(pos[i], pos[i - 1]); const d = D.length() || 1e-4, e = (d - LEN) / d; if (i === 1) pos[1].addScaledVector(D, -e); else { pos[i].addScaledVector(D, -e * .5); pos[i - 1].addScaledVector(D, e * .5); } }
    for (let i = 0; i < N; i++) {
      t0.subVectors(pos[Math.min(N - 1, i + 1)], pos[Math.max(0, i - 1)]).normalize(); D.copy(side).addScaledVector(t0, -side.dot(t0)).normalize(); const tw = Math.sin(t * 7 - i * .8) * .25 * Math.min(1, i / 4); n0.crossVectors(t0, D); D.multiplyScalar(Math.cos(tw)).addScaledVector(n0, Math.sin(tw)); n0.crossVectors(t0, D).normalize();
      for (let k = 0; k < across; k++) { const o = (i * across + k) * 3, f = (k / (across - 1) * 2 - 1) * W * (i ? 1 : .6), r = Math.cos((k - 1.5) * 2.2) * .008; V[o] = pos[i].x + D.x * f + n0.x * r; V[o + 1] = pos[i].y + D.y * f + n0.y * r; V[o + 2] = pos[i].z + D.z * f + n0.z * r; Nn[o] = n0.x; Nn[o + 1] = n0.y; Nn[o + 2] = n0.z; }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  return { mesh, update, pos };
}
