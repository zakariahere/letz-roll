// The bike and its rider: one skinned mesh with rigid bones, so the whole thing is a single draw call.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const BONES = ['frame', 'fork', 'wheelF', 'wheelR', 'crank', 'torso', 'head', 'armUL', 'armUR', 'armLL', 'armLR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'pedalL', 'pedalR'];
export const DIM = { rear: [0, .345, -.48], front: [0, -.508, .065], bb: [0, .285, 0], head: [0, .80, .395], rake: -20 * Math.PI / 180, crank: .17, pedalX: .125, hip: [0, .985, -.215], hipX: .088, thigh: .44, shin: .43, armU: .285, armL: .285, shoulder: [.160, .412, -.005], grip: [.272, .285, -.062], wheelR: .345 };
const C = { frame: 0x1f4a3d, cream: 0xe9dfc8, steel: 0xb9bdc0, dark: 0x1b1c1f, tyre: 0x232325, wall: 0xb98f5c, leather: 0x8a4f28, wood: 0xa9794a, coat: 0x93392b, coatD: 0x6b271e, lining: 0x32181a, trousers: 0x26324a, boot: 0x4b3020, sole: 0xd8c9a8, skin: 0xd9a585, hair: 0x3a2417, bag: 0x8f744c, bagD: 0x5d4229, glove: 0x2a2523, helmet: 0xe7e0d0, refl: 0xdfe6ea, amber: 0xff8a1e, red: 0xd0140c, lens: 0xfff3da, scarf: 0xeef0ec };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), col = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();

export function buildModel(uniforms, lowTier) {
  const parts = [], seg = n => lowTier ? Math.max(5, Math.round(n * .6)) : n;
  /** colour, roughness, metalness, glow (0 none, 1 lamp) */
  const add = (bone, g, c, rough = .75, metal = 0, glow = 0) => {
    g = g.index ? g : mergeVertices(g); const n = g.attributes.position.count, k = BONES.indexOf(bone), ca = new Float32Array(n * 3), ma = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); col.set(c);
    for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; ma[i * 3] = rough; ma[i * 3 + 1] = metal; ma[i * 3 + 2] = glow; si[i * 4] = k; sw[i * 4] = 1; }
    g.deleteAttribute('uv'); g.deleteAttribute('uv1'); g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.setAttribute('mre', new THREE.BufferAttribute(ma, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); parts.push(g); return g;
  };
  const tube = (a, b, r0, r1 = r0, n = 10) => { const A = V(...a), B = V(...b), d = B.clone().sub(A), l = d.length(), g = new THREE.CylinderGeometry(r1, r0, l, seg(n), 1, false); g.applyMatrix4(M.compose(A.add(B).multiplyScalar(.5), Q.setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); return g; };
  const bent = (pts, r, n = 16, s = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', .5), seg(n), r, seg(s));
  const ball = (x, y, z, rx, ry = rx, rz = rx, w = 14, h = 10) => new THREE.SphereGeometry(1, seg(w), seg(h)).scale(rx, ry, rz).translate(x, y, z);
  const box = (x, y, z, w, h, d, r = .01) => new RoundedBoxGeometry(w, h, d, 2, r).translate(x, y, z);
  const ring = (r, t, n = 40, s = 8, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, seg(s), seg(n), arc).rotateY(Math.PI / 2); // circle in the y-z plane
  const disc = (x, y, z, r, w, n = 16) => new THREE.CylinderGeometry(r, r, w, seg(n)).rotateZ(Math.PI / 2).translate(x, y, z);
  /** Closed smooth skin through elliptical rings [y, rx, rz, z offset, squareness]. */
  const loft = (rings, n = 22) => {
    n = seg(n); const P = [], I = []; for (const [y, rx, rz, z = 0, sq = 1] of rings) for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(Math.sign(c) * Math.abs(c) ** sq * rx, y, Math.sign(s) * Math.abs(s) ** sq * rz + z); }
    const m = rings.length; for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; I.push(a, c, b, b, c, d); }
    for (const [j, f] of [[0, 1], [m - 1, 0]]) { const k = P.length / 3; P.push(0, rings[j][0], rings[j][3] ?? 0); for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; f ? I.push(k, a, b) : I.push(k, b, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  };

  // ---- frame
  const bb = DIM.bb, ax = DIM.rear, ht = DIM.head, hb = [0, .645, .452], st = [0, .865, -.208], mid = [0, .67, -.138];
  add('frame', tube(bb, st, .0165, .0155), C.frame, .32, .25); add('frame', tube(bb, hb, .019), C.frame, .32, .25); add('frame', bent([mid, [0, .685, .05], [0, .725, .24], [0, .775, .40]], .0155), C.frame, .32, .25); add('frame', tube(hb, ht, .023), C.frame, .32, .25); add('frame', disc(0, .285, 0, .027, .08), C.frame, .35, .25);
  for (const s of [-1, 1]) { add('frame', tube([s * .03, .285, -.02], [s * .062, .345, -.48], .0095, .008), C.frame, .32, .25); add('frame', tube([s * .017, .70, -.15], [s * .062, .345, -.48], .008, .007), C.frame, .32, .25); add('frame', tube([s * .062, .345, -.48], [s * .07, .755, -.56], .0045), C.steel, .35, .8); add('frame', tube([s * .06, .76, -.20], [s * .07, .76, -.70], .0055), C.steel, .35, .8); }
  for (const z of [-.24, -.36, -.48, -.60, -.70]) add('frame', tube([-.07, .76, z], [.07, .76, z], .0045), C.steel, .35, .8);
  for (const x of [-.045, 0, .045]) add('frame', box(x, .771, -.47, .034, .012, .45, .004), C.wood, .7);
  add('frame', tube(st, [0, .925, -.226], .0125), C.steel, .25, .9); // seat post and saddle
  { const g = loft([[-.022, .02, .06, .02], [-.012, .07, .115, -.01], [.006, .083, .13, -.012], [.02, .07, .115, -.015], [.027, .03, .07, -.02]], 24), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), k = z > -.02 ? Math.max(.24, 1 - (z + .02) * 7.5) : 1; P.setX(i, P.getX(i) * k); if (z > 0) P.setZ(i, z * 1.35); } g.computeVertexNormals(); g.translate(0, .945, -.225); add('frame', g, C.leather, .48); }
  for (const s of [-1, 1]) add('frame', disc(s * .045, .91, -.31, .012, .028, 10), C.steel, .3, .9);
  // mudguards
  const guard = (R, w, a0, a1, n, out = true) => { const P = [], I = [], c = [-1, -.6, 0, .6, 1]; n = seg(n); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const x of c) { const r = R - .012 * x * x; P.push(x * w, Math.cos(a) * r, Math.sin(a) * r); } } for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; out ? I.push(a, a + 1, a + 5, a + 1, a + 6, a + 5) : I.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  add('frame', guard(.375, .031, .9, -1.95, 34).translate(...ax), C.cream, .35, .1); add('frame', guard(.372, .031, .9, -1.95, 34, false).translate(...ax), C.dark, .8);
  add('fork', guard(.373, .029, .62, -1.35, 26).translate(...DIM.front), C.cream, .35, .1); add('fork', guard(.370, .029, .62, -1.35, 26, false).translate(...DIM.front), C.dark, .8);
  for (const s of [-1, 1]) { add('fork', tube([s * .028, DIM.front[1] + Math.cos(-1.2) * .368, DIM.front[2] + Math.sin(-1.2) * .368], [s * .05, ...DIM.front.slice(1)], .003, .003, 5), C.steel, .3, .9); add('frame', tube([s * .03, ax[1] + Math.cos(-1.8) * .37, ax[2] + Math.sin(-1.8) * .37], [s * .058, ax[1], ax[2]], .003, .003, 5), C.steel, .3, .9); }
  // chain guard on the right (−x), chain stay side
  { const g = new THREE.CapsuleGeometry(1, 3.1, 6, seg(18)).rotateX(Math.PI / 2).scale(.012, .092, .118); g.rotateX(.09); add('frame', g.translate(-.062, .305, -.19), C.frame, .34, .2); add('frame', new THREE.CapsuleGeometry(1, 3.4, 4, 12).rotateX(Math.PI / 2).scale(.004, .012, .10).rotateX(.09).translate(-.0745, .305, -.19), C.cream, .5); }
  add('frame', tube([.05, .27, -.05], [.075, .20, -.30], .006), C.dark, .5, .5); // folded stand
  add('frame', box(0, .735, -.735, .075, .042, .02, .008), C.dark, .5); add('frame', box(0, .735, -.747, .066, .032, .008, .004), C.red, .3, 0, 1.6); // tail light
  add('frame', new THREE.CylinderGeometry(.03, .03, .19, seg(16)).translate(0, .52, .155).applyMatrix4(new THREE.Matrix4()), C.steel, .22, .9); add('frame', ball(0, .625, .155, .021, .02, .021), C.dark, .5); // bottle

  // ---- fork, bars, lamp, bell (steering axis is local y)
  const fx = DIM.front; add('fork', tube([0, -.16, 0], [0, .23, 0], .0135), C.steel, .25, .9); add('fork', box(0, -.17, 0, .10, .026, .034, .01), C.frame, .32, .25); add('fork', tube([0, .0, 0], [0, .035, 0], .025), C.dark, .4, .5);
  for (const s of [-1, 1]) add('fork', bent([[s * .045, -.17, 0], [s * .049, -.33, .006], [s * .052, -.44, .028], [s * .054, fx[1], fx[2]]], .0095, 12), C.frame, .32, .25);
  add('fork', box(0, .235, .018, .036, .034, .07, .01), C.steel, .25, .9); const g0 = DIM.grip;
  add('fork', bent([[-.30, .283, -.095], [-.25, .287, -.05], [-.17, .275, .03], [-.07, .245, .05], [.07, .245, .05], [.17, .275, .03], [.25, .287, -.05], [.30, .283, -.095]], .011, 44, 8), C.steel, .22, .9);
  for (const s of [-1, 1]) { add('fork', tube([s * .238, .287, -.036], [s * .305, .283, -.10], .0165, .0175, 12), C.leather, .55); add('fork', bent([[s * .2, .272, .012], [s * .225, .262, .02], [s * .285, .262, -.045]], .005, 8, 5), C.steel, .25, .9); }
  add('fork', bent([[.2, .27, .02], [.12, .245, .085], [.035, .12, .085], [.012, -.02, .04]], .0032, 20, 5), C.dark, .6); add('fork', bent([[-.2, .27, .02], [-.10, .25, .095], [-.03, .11, .095], [-.012, -.03, .04]], .0032, 20, 5), C.dark, .6);
  add('fork', ball(.115, .285, .042, .024, .02, .024), C.steel, .12, 1); // bell
  { const g = new THREE.CylinderGeometry(.043, .026, .07, seg(18)).rotateX(Math.PI / 2).rotateX(.35); add('fork', g.translate(0, .125, .085), C.steel, .18, .95); add('fork', new THREE.SphereGeometry(.041, seg(18), 6, 0, Math.PI * 2, 0, .9).rotateX(Math.PI / 2).scale(1, 1, .5).rotateX(.35).translate(0, .117, .105), C.lens, .2, 0, 3); add('fork', tube([0, .06, .02], [0, .11, .08], .007), C.dark, .5, .5); }

  // ---- wheels
  for (const b of ['wheelF', 'wheelR']) {
    add(b, ring(.3235, .0215, 48, 10), C.tyre, .92); for (const s of [-1, 1]) add(b, ring(.3135, .009, 48, 5).translate(s * .0145, 0, 0), C.wall, .8); add(b, ring(.298, .0115, 48, 6), C.steel, .25, .9); add(b, disc(0, 0, 0, .024, .085, 14), C.steel, .25, .9); for (const s of [-1, 1]) add(b, disc(s * .03, 0, 0, .034, .005, 14), C.steel, .25, .9);
    const n = lowTier ? 14 : 24; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, s = i % 2 ? 1 : -1, q = a + (i % 4 < 2 ? .35 : -.35); add(b, tube([s * .03, Math.cos(q) * .032, Math.sin(q) * .032], [0, Math.cos(a) * .295, Math.sin(a) * .295], .00165, .00165, 4), 0xd4d7d9, .3, .7); }
    for (const a of [.4, .4 + Math.PI]) add(b, box(0, 0, 0, .012, .055, .024, .004).rotateX(a).translate(0, Math.cos(a) * .20, Math.sin(a) * .20), C.amber, .35, 0, .25);
  }
  // ---- cranks: right arm up at angle 0
  add('crank', disc(-.049, 0, 0, .078, .004, 28), C.steel, .3, .9); add('crank', tube([-.09, 0, 0], [.09, 0, 0], .011), C.steel, .25, .9); add('crank', tube([-.092, -.012, 0], [-.10, .172, 0], .0115, .0085), C.steel, .22, .95); add('crank', tube([.092, .012, 0], [.10, -.172, 0], .0115, .0085), C.steel, .22, .95);

  // ---- rider: winter coat
  add('torso', loft([[-.155, .196, .172, .035, .9], [-.13, .204, .178, .03, .9], [-.03, .196, .162, .012, .9], [.09, .172, .138, .004, .92], [.20, .172, .134, .002, .9], [.32, .186, .130, 0, .88], [.40, .178, .120, -.004, .9], [.455, .138, .104, -.006, .95], [.495, .090, .084, .002], [.515, .076, .078, .008]], 30), C.coat, .86);
  add('torso', loft([[-.166, .199, .176, .036, .9], [-.150, .203, .18, .035, .9], [-.135, .2055, .1815, .032, .9]], 30), C.coatD, .86); add('torso', bent([[0, -.15, .207], [0, -.03, .175], [0, .09, .142], [0, .20, .136], [0, .32, .130], [0, .40, .117], [0, .455, .099], [0, .50, .084]], .0065, 26, 5), C.coatD, .6); for (const [y, z] of [[-.10, .196], [0, .167], [.10, .142], [.20, .137], [.30, .132], [.39, .119]]) add('torso', ball(.022, y, z, .0085, .0085, .005, 8, 6), C.leather, .5);
  for (const s of [-1, 1]) { add('torso', ball(s * .138, .408, -.004, .072, .060, .070), C.coat, .86); }
  { const g = new THREE.TorusGeometry(.082, .036, seg(10), seg(20)).rotateX(Math.PI / 2 - .5).scale(1.12, 1, 1.05).translate(0, .468, -.052); add('torso', g, C.coatD, .9); } // hood lying on the back
  // scarf wrap
  add('torso', new THREE.TorusGeometry(.072, .034, seg(10), seg(22)).rotateX(Math.PI / 2 + .10).translate(0, .515, .010), C.scarf, .95); add('torso', new THREE.TorusGeometry(.066, .027, seg(9), seg(22)).rotateX(Math.PI / 2 - .12).translate(0, .552, .014), 0x3f7fae, .95); add('torso', ball(-.045, .485, .078, .034, .036, .028), C.scarf, .95);
  // backpack
  add('torso', box(0, .195, -.205, .27, .37, .135, .05), C.bag, .82); add('torso', box(0, .325, -.212, .276, .13, .146, .045), C.bagD, .7); add('torso', box(0, .12, -.283, .19, .15, .045, .02), C.bag, .8); add('torso', box(0, .185, -.302, .19, .026, .012, .005), C.refl, .3, .2, .10); for (const s of [-1, 1]) { add('torso', box(s * .07, .235, -.288, .02, .11, .012, .004), C.leather, .6); add('torso', bent([[s * .10, .36, -.14], [s * .115, .46, -.06], [s * .118, .435, .055], [s * .128, .33, .118], [s * .155, .22, .085], [s * .176, .13, -.01], [s * .125, .07, -.16]], .0115, 26, 6), C.bagD, .7); }
  add('torso', new THREE.TorusGeometry(.028, .006, 6, 14).translate(0, .40, -.20), C.leather, .6);

  // head, origin at the base of the neck
  add('head', tube([0, -.03, 0], [0, .07, .012], .05, .046, 14), C.skin, .6); add('head', loft([[.035, .035, .045, .038], [.055, .052, .066, .03], [.09, .066, .082, .02], [.13, .072, .090, .014], [.18, .073, .092, .008], [.22, .064, .082, .004]], 22), C.skin, .58);
  add('head', ball(0, .121, .1035, .0085, .015, .012, 10, 8), C.skin, .58); add('head', ball(0, .080, .0955, .018, .0045, .006, 10, 6), 0xa9655a, .6); for (const s of [-1, 1]) { add('head', ball(s * .028, .143, .0915, .0098, .0075, .006, 10, 8), 0xf4f1ea, .3); add('head', ball(s * .028, .143, .0955, .0052, .0056, .003, 8, 6), 0x2c1d14, .2); add('head', box(s * .03, .162, .0985, .026, .006, .008, .003), C.hair, .9); add('head', ball(s * .073, .122, .006, .012, .024, .016, 8, 8), C.skin, .6);  }
  add('head', ball(0, .135, -.028, .077, .088, .079, 18, 12), C.hair, .85); add('head', ball(0, .062, -.052, .058, .045, .04, 14, 8), C.hair, .85);
  { const g = new THREE.SphereGeometry(1, seg(26), seg(14), 0, Math.PI * 2, 0, Math.PI * .5), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); P.setXYZ(i, P.getX(i) * .101, .168 + y * .092 - (z < 0 ? .032 * z * z * (1 - y) : 0) - (1 - y) * .006, z * .132 - .004); } g.computeVertexNormals(); add('head', g, C.helmet, .3); }
  add('head', new THREE.TorusGeometry(1, .07, 6, seg(30)).rotateX(Math.PI / 2).scale(.0985, .09, .129).translate(0, .162, -.004), C.dark, .6); for (const x of [-.046, 0, .046]) add('head', new THREE.TorusGeometry(.105, .0068, 5, seg(16), 1.9).rotateY(Math.PI / 2).rotateX(-.55).scale(1, .82, 1.17).translate(x * 1.05, .168 - Math.abs(x) * .22, -.004), 0x3a4048, .6); add('head', box(0, .172, .132, .115, .008, .05, .004).rotateX(0), C.dark, .5);
  add('head', box(0, .165, -.137, .04, .022, .012, .005), C.red, .4, 0, .8); for (const s of [-1, 1]) add('head', bent([[s * .085, .165, .03], [s * .07, .09, .028], [0, .028, .062]], .0042, 10, 5), C.dark, .7);

  // limbs hang along −y; +z is the outside of the bend
  const limb = (bone, L, r0, rm, r1, c, n = 14) => add(bone, loft([[-L - .012, r1 * .82, r1 * .82], [-L, r1, r1], [-L * .6, (rm + r1) / 2, (rm + r1) / 2], [-L * .3, rm, rm], [0, r0, r0], [r0 * .62, r0 * .72, r0 * .72]].reverse().map(r => r).reverse(), n), c, .88);
  for (const s of ['L', 'R']) {
    limb('armU' + s, DIM.armU, .060, .058, .052, C.coat); add('armU' + s, ball(0, -DIM.armU, 0, .0535), C.coat, .88);
    limb('armL' + s, DIM.armL - .045, .053, .051, .046, C.coat); add('armL' + s, ball(0, 0, 0, .0535), C.coat, .88); add('armL' + s, new THREE.CylinderGeometry(.0495, .0505, .035, seg(14)).translate(0, -DIM.armL + .055, 0), C.coatD, .86);
    add('armL' + s, new THREE.CylinderGeometry(.034, .038, .05, seg(12)).translate(0, -DIM.armL + .02, 0), C.glove, .8);
    limb('thigh' + s, DIM.thigh, .094, .083, .063, C.trousers, 16); add('thigh' + s, ball(0, -DIM.thigh, 0, .064), C.trousers, .88);
    limb('shin' + s, DIM.shin - .09, .063, .061, .05, C.trousers, 16); add('shin' + s, new THREE.CylinderGeometry(.054, .053, .035, seg(14)).translate(0, -DIM.shin + .10, 0), 0x3a4a68, .85); add('shin' + s, new THREE.CylinderGeometry(.043, .043, .10, seg(12)).translate(0, -DIM.shin + .045, 0), C.boot, .6);
    // boot with its pedal; the ankle is the origin
    add('foot' + s, loft([[-.088, .036, .115, .058, .8], [-.078, .043, .124, .058, .8], [-.05, .043, .120, .056, .85], [-.02, .042, .085, .02, .9], [.015, .042, .05, 0], [.045, .043, .046, 0]], 18), C.boot, .55); add('foot' + s, loft([[-.101, .043, .126, .058, .8], [-.080, .045, .128, .058, .8]], 18), C.sole, .8);
    for (let i = 0; i < 3; i++) add('foot' + s, tube([-.022, -.030 - i * .006 + .012, .055 + i * .022], [.022, -.030 - i * .006 + .012, .055 + i * .022], .0032, .0032, 5), C.sole, .8);
    add('pedal' + s, box(0, 0, 0, .088, .02, .075, .006), C.dark, .5, .3); for (const z of [-.037, .037]) add('pedal' + s, box(0, 0, z, .055, .012, .004, .0015), C.amber, .35, 0, .3);
  }
  // hands live on the bars, so they never slip off
  for (const s of [-1, 1]) { add('fork', ball(s * g0[0], g0[1] + .004, g0[2], .042, .035, .046, 14, 10), C.glove, .8); add('fork', ball(s * (g0[0] - .028), g0[1] - .012, g0[2] + .034, .017, .017, .03, 8, 6), C.glove, .8); }

  const geo = mergeGeometries(parts, false); geo.computeBoundingSphere();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1 });
  mat.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mre; varying vec3 vMre;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMre = mre;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMre; uniform float uNight;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMre.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMre.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMre.z * ( .12 + 1.1 * uNight );');
  }; mat.customProgramCacheKey = () => 'bike-rider';
  const mesh = new THREE.SkinnedMesh(geo, mat), bones = {}, tilt = new THREE.Group(), root = new THREE.Group(); root.name = 'bike'; for (const b of BONES) { bones[b] = new THREE.Bone(); tilt.add(bones[b]); }
  tilt.add(mesh); root.add(tilt); mesh.bind(new THREE.Skeleton(BONES.map(b => bones[b]), BONES.map(() => new THREE.Matrix4())), new THREE.Matrix4()); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'bike:rider';
  return { root, tilt, bones, mesh, tris: geo.index.count / 3 };
}
