// The motorbike kit: tank, engine, exhaust, seat and a yellow Luxembourg plate that bolt onto the bicycle frame. Shown only in motor mode.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const box = (w, h, l, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, l, 2, 2, 2); const p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 - .16 * (Math.abs(v.x) / (w / 2)) * (Math.abs(v.z) / (l / 2)); p.setXYZ(i, v.x * k, v.y, v.z); } g.computeVertexNormals(); g.rotateX(rx); g.translate(x, y, z); return g; };
const tube = (r, a, b) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 10); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); g.translate(...A.add(B).multiplyScalar(.5).toArray()); return g; };

export function buildMotor(bones) {
  const paint = new THREE.MeshStandardMaterial({ color: 0xa3161c, roughness: .32, metalness: .35 }), dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .7, metalness: .2 }), chrome = new THREE.MeshStandardMaterial({ color: 0xc9ced4, roughness: .18, metalness: .95 });
  const plate = new THREE.MeshStandardMaterial({ color: 0xf2c200, roughness: .5, emissive: 0x2a2000 }), lamp = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 2.2 });
  const g = new THREE.Group(); g.name = 'bike:motor'; const add = (parts, mat, to = g) => { const m = new THREE.Mesh(mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p)), mat); m.frustumCulled = false; to.add(m); return m; };
  add([box(.25, .19, .46, 0, .79, .1, -.08), box(.2, .07, .42, 0, .7, -.56, .12), box(.17, .1, .2, 0, .5, .5, -.35)], paint); // tank, rear fender, front fender
  add([box(.25, .09, .52, 0, .92, -.36, .04), box(.23, .3, .34, 0, .47, .03), box(.3, .05, .12, 0, .3, -.02), tube(.05, [0, .36, -.16], [0, .62, -.1])], dark); // seat, engine, footrests, air box
  add([tube(.042, [.15, .4, .16], [.15, .33, -.12]), tube(.055, [.15, .33, -.12], [.15, .43, -.72]), tube(.02, [-.13, .5, -.3], [-.13, .82, -.5]), tube(.02, [.13, .5, -.3], [.13, .82, -.5])], chrome); // exhaust and rear shocks
  add([box(.19, .12, .012, 0, .64, -.79, .12)], plate); add([box(.1, .05, .03, 0, .75, -.77)], lamp);
  const head = new THREE.Group(); const cowl = new THREE.SphereGeometry(.1, 12, 8); cowl.scale(1, 1, .8); cowl.translate(0, .06, .1); add([cowl], chrome, head); bones.fork.add(head); bones.frame.add(g);
  const set = on => { g.visible = head.visible = on; }; set(false); return { set, group: g };
}
