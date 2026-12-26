// The cast as 3D figures. People wear the crowd's own bodies and shader (people/body.js, people/material.js) with two extra clips,
// a wave and a cheer; Renert the fox is built here from scratch. A figure costs one draw call (the fox four) and nothing while far away.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOG, JOINT, BONE, KINDS, buildBody } from '../people/body.js';
import { bakeClips, unpose } from '../people/clips.js';
import { patch, boneTexture } from '../people/material.js';

const { sin, cos, PI } = Math, TAU = PI * 2, F = 24;
// 3x4 row-major matrices, as in people/clips.js
const rot = (rx, ry, rz) => { const a = cos(rx), b = sin(rx), c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz); return [c * e + d * b * f, -c * f + d * b * e, d * a, 0, a * f, a * e, -b, 0, -d * e + c * b * f, d * f + c * b * e, c * a, 0]; };
const mul = (m, n) => { const o = new Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = m[i * 4] * n[j] + m[i * 4 + 1] * n[4 + j] + m[i * 4 + 2] * n[8 + j] + (j === 3 ? m[i * 4 + 3] : 0); return o; };
const about = (j, r) => { r[3] = j[0] - (r[0] * j[0] + r[1] * j[1] + r[2] * j[2]); r[7] = j[1] - (r[4] * j[0] + r[5] * j[1] + r[6] * j[2]); r[11] = j[2] - (r[8] * j[0] + r[9] * j[1] + r[10] * j[2]); return r; };
/** Extra clips: the idle stance with new arms. Each returns {bone: [rx, ry, rz]} for phase p. */
const EXTRA = {
  wave: p => ({ [BONE.armR]: [-.2, 0, -2.0 + .07 * sin(TAU * p * 2)], [BONE.foreR]: [0, 0, -1.02 + .5 * sin(TAU * p * 4)] }),
  cheer: p => { const s = sin(TAU * p * 4); return { [BONE.armR]: [-.25, 0, -2.55 + .14 * s], [BONE.foreR]: [0, 0, -.3 + .22 * s], [BONE.armL]: [-.25, 0, 2.55 - .14 * s], [BONE.foreL]: [0, 0, .3 - .22 * s] }; },
};
const ARMS = [[BONE.armR, BONE.foreR], [BONE.armL, BONE.foreL]];
/** The crowd's clip table with the extra clips appended. Pure numbers: {data, width, height, clips}. */
export function bakeCast() {
  const B = bakeClips(), w = B.width, n = 48, names = Object.keys(EXTRA), H = B.height + names.length * (n + 1), data = new Float32Array(w * H * 4), clips = { ...B.clips }, idle = B.clips.idle; data.set(B.data); let r = B.height;
  for (const k of names) { clips[k] = { start: r, n }; for (let i = 0; i <= n; i++, r++) { const src = (idle.start + (i % n) % idle.n) * w * 4, dst = r * w * 4, R = EXTRA[k]((i % n) / n); data.copyWithin(dst, src, src + w * 4); const chest = Array.from(data.subarray(dst + BONE.chest * 12, dst + BONE.chest * 12 + 12));
    for (const [a, f] of ARMS) { if (!R[a]) continue; const A = mul(chest, about(JOINT[a], rot(...R[a]))), Fo = mul(A, about(JOINT[f], rot(...R[f]))); data.set(A, dst + a * 12); data.set(Fo, dst + f * 12); } } }
  return { data, width: w, height: H, clips };
}

/** Human figures. make(look) → figure; look: {kind, skin, hair, coat, trousers, accent, shoes, bag, togs: [names], h, w, seed}. */
export function createHumans(ctx, root) {
  const baked = bakeCast(), bones = boneTexture(baked), mat = patch(new THREE.MeshStandardMaterial({ metalness: 0 }), ctx.uniforms, bones, false), dep = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), ctx.uniforms, bones, true), parts = {};
  const row = (c, p) => baked.clips[c].start + (p < 0 ? 0 : p > .9999 ? .9999 : p) * baked.clips[c].n, LOOP = { idle: 6, listen: 8.5, talk: 7.5, pockets: 7, wave: 2.6, cheer: 2.2, mug: 9 };
  function make(look) {
    if (!KINDS.includes(look.kind)) throw new Error('unknown body ' + look.kind);
    const g = parts[look.kind] ??= (() => { const b = buildBody(look.kind, false, unpose); return { position: new THREE.BufferAttribute(b.position, 3), normal: new THREE.BufferAttribute(b.normal, 3), skinI: new THREE.BufferAttribute(b.skinI, 4), skinW: new THREE.BufferAttribute(b.skinW, 4), part: new THREE.BufferAttribute(b.part, 3), index: new THREE.BufferAttribute(b.index, 1) }; })();
    const geo = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(F), F, 1); buf.setUsage(THREE.DynamicDrawUsage); for (const k of ['position', 'normal', 'skinI', 'skinW', 'part']) geo.setAttribute(k, g[k]); geo.setIndex(g.index); for (let i = 0; i < 6; i++) geo.setAttribute('i' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); geo.instanceCount = 1;
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'cast:' + look.kind; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = dep; mesh.visible = false; root.add(mesh);
    const a = buf.array, mask = (look.togs ?? []).reduce((s, t) => s | 1 << TOG[t], 0); a[8] = look.coat; a[9] = look.trousers; a[10] = look.hair; a[11] = look.accent; a[12] = look.skin; a[13] = look.bag; a[14] = look.shoes; a[15] = mask; a[17] = .8; a[18] = look.seed ?? 1; a[19] = 1; a[20] = look.h ?? 1; a[21] = look.w ?? 1; a[22] = look.head ?? 1.06;
    const f = { kind: 'human', mesh, x: 0, y: 0, z: 0, yaw: 0, top: 1.78 * (look.h ?? 1), clip: 'idle', from: 'idle', ph: (look.seed ?? 1) * .37 % 1, fph: 0, blend: 0, hy: 0, hp: 0, pop: 1,
      place(x, y, z, yaw) { f.x = x; f.y = y; f.z = z; if (yaw !== undefined) f.yaw = yaw; },
      /** Which clip to play: 'idle' | 'listen' | 'talk' | 'wave' | 'cheer'. Cross-fades from the last one. */
      play(c) { if (f.clip === c) return; f.from = f.clip; f.fph = f.ph; f.blend = 1; f.ph = c === 'wave' || c === 'cheer' ? 0 : f.ph; f.clip = c; },
      /** One frame. (lx, lz): a point to look at, or NaN to look ahead. */
      tick(dt, lx, lz, ly) {
        f.ph = (f.ph + dt / LOOP[f.clip]) % 1; f.fph = (f.fph + dt / LOOP[f.from]) % 1; f.blend = Math.max(0, f.blend - dt * 3.2); let hy = 0, hp = 0;
        if (lx === lx) { const dx = lx - f.x, dz = lz - f.z, d = Math.hypot(dx, dz), w = Math.atan2(dx, dz) - f.yaw, q = Math.atan2(sin(w), cos(w)); if (Math.abs(q) < 2.2) { hy = Math.max(-1.1, Math.min(1.1, q)); hp = Math.max(-.4, Math.min(.4, -((ly ?? f.y + 1.5) - f.y - 1.5 * a[20]) / Math.max(.8, d))); } }
        const k = 1 - Math.exp(-dt * 6); f.hy += (hy - f.hy) * k; f.hp += (hp - f.hp) * k;
        a[0] = f.x; a[1] = f.y + .05; a[2] = f.z; a[3] = f.yaw; a[4] = row(f.clip, f.ph); a[5] = row(f.from, f.fph); a[6] = f.blend * f.blend * (3 - 2 * f.blend); a[7] = f.hy; a[16] = f.hp; a[19] = f.pop; buf.needsUpdate = true;
      },
      /** Turn the body towards a point, slowly. */
      turn(dt, x, z, rate = 2.5) { const w = Math.atan2(x - f.x, z - f.z) - f.yaw; f.yaw += Math.atan2(sin(w), cos(w)) * (1 - Math.exp(-dt * rate)); },
    };
    return f;
  }
  return { make, clips: baked.clips, material: mat };
}

const tint = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
const ball = (r, c, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) => tint(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)).scale(sx, sy, sz).translate(x, y, z), c);
/** Renert: an upright fox, 1.3 m to the ear tips, in a green scarf with a postcard bag. Faces +z. */
export function createFox(ctx, root) {
  const FUR = 0xd4702a, DARK = 0x3a2016, CREAM = 0xf7ead2, SCARF = 0x2f7a4a, NOSE = 0x1a1210, BAG = 0x7a4a26;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 });
  mat.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * vec3(1., .72, .46) * .42;'); }; mat.customProgramCacheKey = () => 'story-fox';
  const lathe = (pts, c, seg = 16) => tint(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), c), cyl = (r0, r1, h, c, x, y, z, rz = 0, rx = 0) => tint(new THREE.CylinderGeometry(r0, r1, h, 10).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
  const body = mergeGeometries([
    lathe([[.001, .27], [.15, .29], [.2, .42], [.195, .56], [.155, .72], [.11, .83], [.07, .88], [.001, .9]], FUR), ball(.15, CREAM, 0, .56, .085, .82, 1.25, .78),
    cyl(.05, .058, .3, DARK, .085, .15, 0), cyl(.05, .058, .3, DARK, -.085, .15, 0), ball(.07, DARK, .088, .035, .04, .95, .5, 1.6), ball(.07, DARK, -.088, .035, .04, .95, .5, 1.6),
    cyl(.034, .042, .34, FUR, .2, .66, .02, .32), ball(.046, DARK, .255, .5, .03), // left arm hangs
    tint(new THREE.TorusGeometry(.112, .046, 8, 18).rotateX(PI / 2).translate(0, .87, 0), SCARF), tint(new THREE.BoxGeometry(.085, .25, .035).rotateZ(-.12).translate(.075, .74, .15), SCARF), tint(new THREE.BoxGeometry(.085, .04, .036).rotateZ(-.12).translate(.06, .615, .15), 0xf0e6d2),
    tint(new THREE.BoxGeometry(.2, .15, .07).translate(-.19, .5, .02), BAG), tint(new THREE.BoxGeometry(.2, .05, .075).translate(-.19, .565, .022), 0x5a3418), tint(new THREE.BoxGeometry(.11, .075, .008).rotateZ(.2).translate(-.19, .62, .03), CREAM),
    tint(new THREE.TorusGeometry(.2, .012, 5, 20, PI * 1.1).rotateY(PI / 2).rotateX(-.55).rotateZ(.45).translate(-.02, .7, .01), 0x5a3418),
  ]);
  const head = mergeGeometries([
    ball(.19, FUR, 0, .16, 0, 1.08, .9, .96, 18), ball(.15, CREAM, .1, .1, .06, .8, .66, .82), ball(.15, CREAM, -.1, .1, .06, .8, .66, .82), // cheeks
    tint(new THREE.ConeGeometry(.092, .25, 14).rotateX(PI / 2).translate(0, .105, .25), CREAM), ball(.034, NOSE, 0, .112, .372, 1.15, .9, 1),
    ball(.03, NOSE, .078, .2, .158, 1, 1.2, .6), ball(.03, NOSE, -.078, .2, .158, 1, 1.2, .6), ball(.0095, 0xffffff, .07, .212, .178), ball(.0095, 0xffffff, -.086, .212, .178),
    tint(new THREE.BoxGeometry(.075, .014, .02).rotateZ(-.32).translate(.082, .255, .16), DARK), tint(new THREE.BoxGeometry(.075, .014, .02).rotateZ(.12).translate(-.082, .262, .16), DARK), // one brow up: he is up to something
    tint(new THREE.ConeGeometry(.075, .2, 4).rotateY(PI / 4).rotateZ(-.22).translate(.115, .37, -.01), FUR), tint(new THREE.ConeGeometry(.075, .2, 4).rotateY(PI / 4).rotateZ(.22).translate(-.115, .37, -.01), FUR),
    tint(new THREE.ConeGeometry(.045, .13, 4).rotateY(PI / 4).rotateZ(-.22).translate(.115, .36, .022), DARK), tint(new THREE.ConeGeometry(.045, .13, 4).rotateY(PI / 4).rotateZ(.22).translate(-.115, .36, .022), DARK),
    tint(new THREE.TorusGeometry(.05, .009, 5, 12, PI).rotateZ(PI).rotateX(-.35).translate(0, .075, .285), NOSE), // smile under the snout
  ]);
  const arm = mergeGeometries([cyl(.034, .042, .34, FUR, 0, -.17, 0), ball(.048, DARK, 0, -.35, 0)]);
  const T = [[0, 0, -.06, .085], [0, .06, -.18, .115], [0, .17, -.29, .14], [0, .31, -.36, .145], [0, .45, -.385, .125], [0, .56, -.38, .1]], tail = mergeGeometries([...T.map(([x, y, z, r]) => ball(r, FUR, x, y, z, 1, 1, 1, 12)), ball(.085, CREAM, 0, .64, -.365, 1, 1.15, 1, 12)]);
  const grp = new THREE.Group(); grp.name = 'cast:renert'; grp.visible = false; root.add(grp);
  const mk = (g, x, y, z) => { const m = new THREE.Mesh(g, mat), p = new THREE.Group(); p.position.set(x, y, z); p.add(m); m.castShadow = m.receiveShadow = true; grp.add(p); return p; };
  const B = mk(body, 0, 0, 0), H = mk(head, 0, .9, .015), A = mk(arm, -.19, .8, .02), TL = mk(tail, 0, .36, -.13); A.rotation.z = -.3;
  const f = { kind: 'fox', mesh: grp, x: 0, y: 0, z: 0, yaw: 0, top: 1.42, clip: 'idle', hy: 0, hp: 0, pop: 1, t: 0, w: 0,
    place(x, y, z, yaw) { f.x = x; f.y = y; f.z = z; if (yaw !== undefined) f.yaw = yaw; },
    play(c) { f.clip = c; },
    tick(dt, lx, lz, ly) {
      f.t += dt; const t = f.t; let hy = 0, hp = 0; if (lx === lx) { const dx = lx - f.x, dz = lz - f.z, w = Math.atan2(dx, dz) - f.yaw, q = Math.atan2(sin(w), cos(w)); if (Math.abs(q) < 2.4) { hy = Math.max(-1.2, Math.min(1.2, q)); hp = Math.max(-.5, Math.min(.35, -((ly ?? f.y + 1.2) - f.y - 1.05) / Math.max(.8, Math.hypot(dx, dz)))); } }
      const k = 1 - Math.exp(-dt * 7), talk = f.clip === 'talk', up = f.clip === 'wave' || f.clip === 'cheer'; f.hy += (hy - f.hy) * k; f.hp += (hp - f.hp) * k; f.w += ((up ? 1 : talk ? .45 : 0) - f.w) * (1 - Math.exp(-dt * 8));
      const s = f.pop * (1 + .1 * sin(Math.min(1, f.pop) * PI)); grp.position.set(f.x, f.y + .02 + Math.abs(sin(t * (up ? 7 : 2.2))) * (up ? .05 : .008), f.z); grp.rotation.y = f.yaw; grp.scale.setScalar(Math.max(.001, s));
      H.rotation.set(f.hp + (talk ? sin(t * 9) * .05 : 0), f.hy, sin(t * 1.3) * .07 + (talk ? .1 : 0)); B.rotation.z = sin(t * 1.1) * .02;
      A.rotation.z = -.3 - f.w * (2.3 + sin(t * (up ? 11 : 6)) * (up ? .35 : .18)); A.rotation.x = -f.w * .25; TL.rotation.y = sin(t * (up || talk ? 6.5 : 2.4)) * (up || talk ? .4 : .2); TL.rotation.x = sin(t * 1.7) * .06;
    },
    turn(dt, x, z, rate = 4) { const w = Math.atan2(x - f.x, z - f.z) - f.yaw; f.yaw += Math.atan2(sin(w), cos(w)) * (1 - Math.exp(-dt * rate)); },
  };
  return f;
}
