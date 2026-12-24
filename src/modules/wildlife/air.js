// Things that hang in the air: chimney smoke, grille steam, leaves, a balloon, airliners on approach, contrails.
import * as THREE from 'three';
import { rng, clamp } from '../../core/util.js';

const NOISE = /* glsl */`
float ah(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float an(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ah(i), ah(i + vec2(1, 0)), f.x), mix(ah(i + vec2(0, 1)), ah(i + 1.), f.x), f.y); }`;
const fogged = u => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u });
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const dyn = (g, k, n, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };

/** Chimney pots found in the buildings that were just built: small level squares, two for each stack. Works on geometry, not on another module's private data. */
export function findChimneys(scene) {
  const root = scene.getObjectByName('buildings'), out = []; if (!root) return out;
  for (const m of root.children) { if (m.name !== 'near') continue; const P = m.geometry.attributes.position?.array, N = m.geometry.attributes.normal?.array; if (!P || !N) continue; const n = P.length / 3; let last = null;
    for (let i = 0; i + 3 < n; i++) { if (N[i * 4 + 1] < 126 || N[(i + 2) * 4 + 1] < 126) continue; const a = i * 3, c = a + 6, dx = P[a] - P[c], dz = P[a + 2] - P[c + 2], d = dx * dx + dz * dz; if (d < .04 || d > .1 || Math.abs(P[a + 1] - P[c + 1]) > .002) continue; const x = (P[a] + P[c]) / 2, y = P[a + 1], z = (P[a + 2] + P[c + 2]) / 2; if (last && Math.hypot(last[0] - x, last[2] - z) < 1.2) { last = null; } else { last = [x, y, z]; out.push(last); } i += 3; } }
  return out;
}

/** Soft puffs from fixed sources; the nearest sources are loaded into one instanced mesh about once a second. */
export function createSmoke(ctx, sources, tune) {
  const N = tune.max, K = 14, g = quad(), src = dyn(g, 'aSrc', N * K, 4), inf = dyn(g, 'aInf', N * K, 4); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: fogged({ uTime: null, uNight: null, uWind: null, uLit: { value: new THREE.Color(1, 1, 1) }, uCold: { value: 0 } }),
    vertexShader: `attribute vec4 aSrc, aInf; uniform float uTime, uWind; varying vec2 vQ; varying vec4 vA; varying float vK;
#include <common>
#include <fog_pars_vertex>
void main() {
  float steam = aInf.z, life = mix(9., 3.4, steam), age = fract(uTime / life + aInf.x), sd = aInf.y + floor(uTime / life + aInf.x) * .37, t = age * life;
  vec2 w = vec2(.3 + 2.0 * uWind, .2 + .9 * uWind); float rise = mix(2.4 * (1. - exp(-t * .55)) + t * .16, 1.5 * (1. - exp(-t * .8)), steam);
  vec3 c = aSrc.xyz + vec3(w.x, 0., w.y) * (t * t / (t + 2.2)) * mix(.8, .35, steam); c.y += rise; c.xz += (vec2(sin(sd * 40. + t * .9), cos(sd * 57. + t * .8)) * .16 + vec2(sin(uTime * .5 + aSrc.x), cos(uTime * .43 + aSrc.z)) * .22) * t * .35;
  float r = mix(.14 + 1.05 * pow(age, .85), .18 + .8 * age, steam); vec4 mvPosition = viewMatrix * vec4(c, 1.); float an = sd * 6.283 + t * .25 * (fract(sd * 9.) - .5); vec2 q = position.xy; mvPosition.xy += mat2(cos(an), sin(an), -sin(an), cos(an)) * q * r;
  float d = -mvPosition.z; vQ = q; vK = steam; vA = vec4(smoothstep(0., .07, age) * pow(max(0., 1. - age), 1.35) * aInf.w * aSrc.w * smoothstep(.6, 2.2, d), sd, age, 0.); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: `varying vec2 vQ; varying vec4 vA; varying float vK; uniform vec3 uLit; uniform float uNight;
#include <common>
#include <fog_pars_fragment>
${NOISE}
void main() {
  float r = length(vQ), n = an(vQ * 1.7 + vA.y * 31.) * .65 + an(vQ * 4.1 + vA.y * 17. + vA.z * 2.) * .35, a = (1. - smoothstep(.15, 1., r + (n - .5) * .75)) * vA.x; if (a < .004) discard;
  vec3 c = uLit * mix(vec3(.80, .82, .86), vec3(1.), vK) * (.80 + .28 * (vQ.y * .5 + .5) + .12 * n); c += (vec3(.05, .055, .075) * (1. - vK) + vec3(1., .62, .32) * mix(.022, .10, vK)) * uNight * (1. - .5 * vA.z); gl_FragColor = vec4(c, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` });
  Object.assign(mat.uniforms, { uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uWind: ctx.uniforms.uWind });
  const m = new THREE.Mesh(g, mat); m.name = 'wildlife:smoke'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 5; ctx.scene.add(m);
  const cell = 64, grid = new Map(); for (const s of sources) { const k = Math.floor(s.x / cell) + ',' + Math.floor(s.z / cell); (grid.get(k) ?? grid.set(k, []).get(k)).push(s); }
  let at = -9; const pick = [], ambient = mat.uniforms.uLit.value, shown = () => g.instanceCount / K;
  return { mesh: m, shown, update(t, cold) {
    const f = ctx.scene.fog.color, sky = ctx.services.sky, sun = sky?.sun; ambient.copy(f).multiplyScalar(sun ? .98 : 1); if (sun) { ambient.r += sun.color.r * sun.intensity * .16; ambient.g += sun.color.g * sun.intensity * .16; ambient.b += sun.color.b * sun.intensity * .16; }
    if (t - at < .8 && t >= at) return; at = t; const c = ctx.camera.position, R = tune.far, r = Math.ceil(R / cell), ci = Math.floor(c.x / cell), cj = Math.floor(c.z / cell); pick.length = 0;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const l = grid.get((ci + i) + ',' + (cj + j)); if (l) for (const s of l) { const reach = s.steam ? 130 : R; s.d = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z) / reach; if (s.d < 1) pick.push(s); } }
    pick.sort((a, b) => a.d - b.d); const n = Math.min(N, pick.length), edge = pick.length > N ? pick[N].d : 1; let q = 0; for (let i = 0; i < n; i++) { const s = pick[i], fade = clamp((edge - s.d) / (edge * .25), 0, 1); for (let k = 0; k < K; k++, q++) { src.array.set([s.x, s.y, s.z, fade], q * 4); inf.array.set([(k + s.seed) / K, (s.seed * 7.7 + k * .618) % 1, s.steam ? 1 : 0, (s.steam ? .24 + .20 * cold : .26 + .12 * cold) * s.k], q * 4); } }
    src.needsUpdate = inf.needsUpdate = true; g.instanceCount = q; m.visible = q > 0;
  } };
}

export function createGrilles(ctx, list) { // iron street grilles the steam comes out of
  const g = new THREE.PlaneGeometry(1.5, .62).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  mat.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vG; uniform float uNight;').replace('#include <color_fragment>', 'vec2 e = vec2(.75, .31) - abs(vG); float rim = 1. - smoothstep(.045, .055, min(e.x, e.y)), aa = fwidth(vG.x) / .058, bar = mix(smoothstep(.22, .32, abs(fract(vG.x / .058) - .5)), .45, clamp(aa * 1.2, 0., 1.)), cross = 1. - smoothstep(.012, .018, min(abs(vG.y), 1.)); float iron = max(rim, max(bar, cross)); diffuseColor.rgb = mix(vec3(.004), vec3(.085, .08, .075), iron);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(.9, .45, .15) * (1. - iron) * uNight * .05;'); };
  mat.customProgramCacheKey = () => 'wildlife-grille'; const m = new THREE.InstancedMesh(g, mat, Math.max(1, list.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  list.forEach((s, i) => { n.fromArray(ctx.ground.normal(s.x, s.z)); Q.setFromUnitVectors(up, n).multiply(Y.setFromAxisAngle(up, s.yaw)); m.setMatrixAt(i, M.compose(p.set(s.x, s.y + .035, s.z), Q, one)); }); m.count = list.length; m.receiveShadow = true; m.name = 'wildlife:grilles'; m.matrixAutoUpdate = false; m.computeBoundingSphere(); m.visible = false; ctx.scene.add(m); return m;
}

export function createLeaves(ctx, N) {
  const g = quad(), A = dyn(g, 'aA', N, 4), B = dyn(g, 'aB', N, 4), T = ctx.world.trees, cell = 32, grid = new Map(), r = rng(515), U = ctx.uniforms; g.instanceCount = N;
  for (let i = 0; i < T.length; i += 4) { if (T[i + 3] & 1 || T[i + 2] < 60) continue; const k = Math.floor(T[i] / 10 / cell) * 4096 + Math.floor(T[i + 1] / 10 / cell); const l = grid.get(k); l ? l.push(i) : grid.set(k, [i]); }
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .75 });
  mat.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.uNight = U.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aA, aB; uniform float uTime; varying vec2 vL; varying float vSd; vec3 lP, lN; // aA: start xyz, t0 | aB: drift xz, drop, seed
void leaf() { float t = max(0., uTime - aA.w), sd = aB.w, fall = aB.z / (.75 + .5 * fract(sd * 7.)), k = min(1., t / fall), air = 1. - smoothstep(.97, 1., k); vL = position.xy; vSd = sd;
  float sw = t * (1.6 + fract(sd * 5.) * 1.4) + sd * 40.; vec3 a = vec3(sin(sw) * .9, sw * .55 + sd * 30., cos(sw * .8) * .8) * vec3(air, 1., air); if (air < .001) a.y = sd * 30. + fall;
  float sz = mix(.05, .085, fract(sd * 13.)) * smoothstep(0., .4, t) * (1. - smoothstep(fall + 7., fall + 9., t)); vec3 p = vec3(position.x * .75, 0., position.y); p.y += .16 * p.x * p.x; vec3 n = vec3(0., 1., 0.);
  mat3 X = mat3(1., 0., 0., 0., cos(a.x), sin(a.x), 0., -sin(a.x), cos(a.x)), Z = mat3(cos(a.z), sin(a.z), 0., -sin(a.z), cos(a.z), 0., 0., 0., 1.), Y = mat3(cos(a.y), 0., -sin(a.y), 0., 1., 0., sin(a.y), 0., cos(a.y)); mat3 R = Y * X * Z; lN = R * n;
  lP = R * p * sz + aA.xyz + vec3(aB.x, -aB.z, aB.y) * k + vec3(sin(sw) * .45, .12 * abs(sin(sw)), cos(sw * .7) * .45) * air * min(1., t); }`).replace('#include <beginnormal_vertex>', 'leaf(); vec3 objectNormal = lN;').replace('#include <begin_vertex>', 'vec3 transformed = lP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vL; varying float vSd; uniform float uNight;').replace('#include <color_fragment>', `
float a = atan(vL.x, vL.y), rad = length(vL), edge = mix(.52 + .30 * abs(cos(a * 2.5)) + .10 * cos(a), .92 - .38 * abs(vL.x) * 2., step(.5, fract(vSd * 3.))); if (rad > edge && !(abs(vL.x) < .05 && vL.y < 0.)) discard;
float q = fract(vSd * 11.); vec3 c = q < .4 ? vec3(.46, .20, .04) : q < .7 ? vec3(.58, .37, .05) : q < .9 ? vec3(.17, .08, .035) : vec3(.36, .06, .025); diffuseColor.rgb = c * (.8 + .35 * smoothstep(.0, .07, abs(vL.x)));`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * uNight * vec3(.13, .08, .04);'); };
  mat.customProgramCacheKey = () => 'wildlife-leaf'; const m = new THREE.Mesh(g, mat); m.name = 'wildlife:leaves'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; ctx.scene.add(m);
  const dies = new Float32Array(N).fill(-1); let i = 0, first = true, px = 1e9, pz = 1e9; const near = [];
  function spawn(k, t, c, old) {
    const a = near[Math.floor(r() * near.length)], h = T[a + 2] / 10, an = r() * 6.283, d = Math.sqrt(r()) * Math.min(4.5, h * .22), x = T[a] / 10 + Math.cos(an) * d, z = T[a + 1] / 10 + Math.sin(an) * d, top = ctx.ground.terrain(x, z) + h * (.35 + .4 * r()), w = ctx.env.wind, sd = r(), drop0 = h * .5, fall0 = drop0 / (.75 + .5 * (sd * 7 % 1)), dx = (.3 + 2 * w) * fall0 * .55, dz = (.2 + .9 * w) * fall0 * .55, y = ctx.ground.height(x + dx, z + dz, top) + .045, drop = Math.max(1, top - y), fall = drop / (.75 + .5 * (sd * 7 % 1)), t0 = old ? t - r() * (fall + 6) : t;
    A.array.set([x, top, z, t0], k * 4); B.array.set([dx, dz, drop, sd], k * 4); dies[k] = t0 + fall + 9;
  }
  return { mesh: m, update(t) {
    const c = ctx.camera.position, high = c.y - ctx.ground.terrain(c.x, c.z) > 45; m.visible = !high && ctx.env.weather !== 'snow'; if (!m.visible) { first = true; return; } if (Math.hypot(c.x - px, c.z - pz) > 25) first = true; px = c.x; pz = c.z; // a jump, not riding: fill the air here at once
    if (first || (i & 63) === 0) { near.length = 0; const ci = Math.floor(c.x / cell), cj = Math.floor(c.z / cell); for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) for (const a of grid.get((ci + p) * 4096 + cj + q) ?? []) if (Math.hypot(T[a] / 10 - c.x, T[a + 1] / 10 - c.z) < 26) near.push(a); }
    let ch = false; for (let q = 0; q < (first ? N : 2); q++, i++) { const k = i % N; if (first || dies[k] < t) { if (near.length) { spawn(k, t, c, first); ch = true; } else if (first) { dies[k] = -1; B.array[k * 4 + 2] = 1; A.array[k * 4 + 3] = -1e4; ch = true; } } } first = false; if (ch) A.needsUpdate = B.needsUpdate = true;
  } };
}

/** Small indexed builder with vertex colours. */
class Geo {
  constructor() { this.p = []; this.c = []; this.ix = []; }
  v(x, y, z, c) { this.p.push(x, y, z); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  tube(st, seg, col) { // stations [x,y,z,rx,ry] along z
    const b = this.p.length / 3; st.forEach(([x, y, z, rx, ry = rx], i) => { for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832; this.v(x + Math.sin(a) * rx, y + Math.cos(a) * ry, z, typeof col === 'function' ? col(i, a) : col); } }); for (let i = 0; i + 1 < st.length; i++) for (let j = 0; j < seg; j++) { const p = b + i * seg + j, q = b + i * seg + (j + 1) % seg; this.ix.push(p, p + seg, q + seg, p, q + seg, q); }
  }
  slab(a, b, c, d, t, up, col) { // thin tapered plate, corners in order; up: thickness axis
    const o = [up[0] * t / 2, up[1] * t / 2, up[2] * t / 2], P = [a, b, c, d], top = P.map(q => q.map((v, i) => v + o[i])), bot = P.map(q => q.map((v, i) => v - o[i])), f = (q, r, s, u) => { const n = [q, r, s, u].map(p => this.v(...p, col)); this.ix.push(n[0], n[1], n[2], n[0], n[2], n[3]); }; f(...top); f(bot[3], bot[2], bot[1], bot[0]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f(top[i], bot[i], bot[j], top[j]); }
  }
  box(x, y, z, w, h, d, col) { this.slab([x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], h, [0, 1, 0], col); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.ix); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
}
const C = h => new THREE.Color(h);

export function createBalloon(ctx) {
  const G = new Geo(), wicker = C(0x8a5a2e), dark = C(0x2a2320), H = 23, R0 = 9.4, prof = [], rows = 26, seg = 48;
  for (let i = 0; i <= rows; i++) { const q = i / rows, a = q * Math.PI * .93; prof.push([5.2 + H * (.5 + .5 * Math.cos(a) - (.5 + .5 * Math.cos(Math.PI * .93))) / (1 - (.5 + .5 * Math.cos(Math.PI * .93))), q < .52 ? R0 * Math.sin(a / .97) : 0]); }
  const eq = prof.findIndex((p, i) => i > 3 && p[1] === 0), r1 = prof[eq - 1][1], y1 = prof[eq - 1][0], y2 = prof[rows][0]; for (let i = eq; i <= rows; i++) { const k = (y1 - prof[i][0]) / (y1 - y2); prof[i][1] = r1 + (1.9 - r1) * (k * k * (1.6 - .6 * k) * .55 + k * .45) ; }
  const base = 0; prof.forEach(([y, r]) => { for (let j = 0; j < seg; j++) { const a = j / seg * 6.2832, b = r * (1 + .022 * Math.abs(Math.sin(a * 12))); G.v(Math.sin(a) * b, y, Math.cos(a) * b, C(0xffffff)); } }); for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const p = base + i * seg + j, q = base + i * seg + (j + 1) % seg; G.ix.push(p, p + seg, q + seg, p, q + seg, q); }
  const yb = y2; for (const [w, h, y] of [[1.7, 1.1, .55]]) { for (const s of [-1, 1]) { G.box(s * w / 2, y, 0, .09, h, 1.3, wicker); G.box(0, y, s * .65, w, h, .09, wicker); G.box(s * w / 2, y + h / 2, 0, .16, .1, 1.4, dark); G.box(0, y + h / 2, s * .65, w, .1, .16, dark); } G.box(0, .05, 0, w, .1, 1.3, dark); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = [sx * .8, 1.1, sz * .6], b = [sx * .55, 2.5, sz * .45], c = [sx * 1.32, yb + .1, sz * 1.32]; for (const [p, q, t] of [[a, b, .05], [b, c, .028]]) G.slab([p[0] - t, p[1], p[2]], [p[0] + t, p[1], p[2]], [q[0] + t, q[1], q[2]], [q[0] - t, q[1], q[2]], t * 2, [0, 0, 1], dark); }
  G.box(0, 2.55, 0, 1.2, .07, .95, dark); for (const s of [-1, 1]) G.tube([[s * .25, 2.75, -.14, .001], [s * .25, 2.75, -.13, .13], [s * .25, 2.75, .13, .13], [s * .25, 2.75, .14, .001]], 8, C(0xb8bcc0));
  [[-.45, .15, 0x27466b], [.1, -.2, 0x9c2f2a], [.5, .2, 0x3d5a3a]].forEach(([x, z, c]) => { G.box(x, 1.12, z, .42, .5, .26, C(c)); G.box(x, 1.5, z, .2, .24, .2, C(0xd0a080)); });
  const heat = { value: 0 }, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, side: THREE.DoubleSide, transparent: false });
  mat.onBeforeCompile = s => { s.uniforms.uHeat = heat; s.uniforms.uNight = ctx.uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform float uHeat, uNight;').replace('#include <color_fragment>', `
#include <color_fragment>
float env = step(${(yb - .02).toFixed(2)}, vB.y); if (env > .5) { float g = abs(sin(atan(vB.x, vB.z) * 12.)), y = vB.y + g * .55, f = fwidth(vB.y) + .01; vec3 red = vec3(.76, .022, .045), white = vec3(.86, .85, .82), blue = vec3(.0, .30, .68);
 vec3 c = mix(blue, white, smoothstep(12.4 - f, 12.4 + f, y)); c = mix(c, red, smoothstep(19.6 - f, 19.6 + f, y)); c = mix(c, white, smoothstep(7.7 + f, 7.7 - f, y)); c = mix(c, red, smoothstep(6.6 + f, 6.6 - f, y)); c *= .86 + .14 * smoothstep(.0, .16, g); c *= .97 + .03 * step(.04, abs(fract(vB.y / 1.6) - .5)); diffuseColor.rgb = c; }`)
    .replace('#include <emissivemap_fragment>', `if (env > .5) { float up = clamp((vB.y - 5.) / 22., 0., 1.); totalEmissiveRadiance += diffuseColor.rgb * (vec3(1., .55, .22) * uHeat * uNight * 1.6 * (1. - .62 * up) + .05 * (1. - uNight)); } else totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .5, .2) * uHeat * uNight * .8;`); };
  mat.customProgramCacheKey = () => 'wildlife-balloon'; const g = G.build(), m = new THREE.Mesh(g, mat); m.name = 'wildlife:balloon'; m.castShadow = false; ctx.scene.add(m);
  const P0 = [930, -1180]; let vis = -1;
  return { mesh: m, tris: G.ix.length / 3, update(t) {
    const a = t * .006, w = ctx.env.weather, good = (w === 'clear' || w === 'cloudy') ? 1 : 0; if (vis < 0) vis = good; const d = good - vis; vis += clamp(d, -.0015, .0015); m.visible = vis > .01; if (!m.visible) return;
    m.position.set(P0[0] + Math.cos(a) * 330, 318 + Math.sin(t * .021) * 26 + (1 - vis) * 900, P0[1] + Math.sin(a) * 240); m.rotation.set(Math.sin(t * .31) * .018, t * .03, Math.cos(t * .27) * .018); const b = (t * .09) % 1; heat.value = .30 + (b < .22 ? .75 * Math.min(1, b * 18) : .75 * Math.exp(-(b - .22) * 14)) * (.92 + .08 * Math.sin(t * 40));
  } };
}

// Runway 06 of Findel lies north-east of the map; the last eight kilometres of the approach cross Bonnevoie and Gare.
const RWY = [3000, 162, -100], DIR = [.848, -.53];
export function createPlane(ctx) {
  const G = new Geo(), W = C(0xe9ebec), belly = C(0xb9bfc4), blue = C(0x1b6fa8), grey = C(0xaab0b5), dark = C(0x22262b);
  G.tube([[0, .2, 18.6, .05], [0, .15, 18.2, .7, .65], [0, .1, 17.2, 1.25, 1.2], [0, 0, 15.4, 1.75, 1.78], [0, 0, 13, 1.95, 2.02], [0, 0, 5, 1.97, 2.05], [0, 0, -7, 1.97, 2.05], [0, .35, -11, 1.7, 1.75], [0, .9, -15, 1.05, 1.15], [0, 1.35, -18, .42, .5], [0, 1.5, -18.8, .06]], 18, (i, a) => i > 7 ? (Math.cos(a) > -.3 ? blue : belly) : Math.cos(a) < -.45 ? belly : W);
  for (const s of [-1, 1]) {
    const o = (a, b, c, d, t, up, col) => s > 0 ? G.slab(a, b, c, d, t, up, col) : G.slab(d, c, b, a, t, up, col);
    o([s * 1.4, -1.1, 4.6], [s * 1.4, -1.1, -3.6], [s * 6.2, -.75, -2.7], [s * 6.2, -.75, 1.7], .55, [0, 1, 0], grey); o([s * 6.2, -.75, 1.7], [s * 6.2, -.75, -2.7], [s * 16.8, .35, -5.2], [s * 16.8, .35, -3.6], .28, [0, 1, 0], grey); o([s * 16.8, .35, -3.7], [s * 16.8, .35, -5.2], [s * 17.5, 2.3, -6.3], [s * 17.5, 2.3, -5.5], .12, [1, 0, 0], blue);
    o([s * 2.0, -1.35, -3.5], [s * 2.0, -1.75, -5.0], [s * 11.5, -.75, -5.3], [s * 11.5, -.35, -4.2], .12, [0, 1, 0], belly); // flaps down for landing
    o([s * .8, 1.3, -14.6], [s * .8, 1.3, -17.6], [s * 6.3, 1.9, -18.9], [s * 6.3, 1.9, -17.4], .2, [0, 1, 0], grey);
    G.tube([[s * 5.6, -2.05, 5.1, .95], [s * 5.6, -2.05, 5.3, 1.12], [s * 5.6, -2.05, 4.2, 1.2], [s * 5.6, -1.95, 1.8, 1.0], [s * 5.6, -1.85, .2, .5], [s * 5.6, -1.85, .1, .02]].sort((a, b) => b[2] - a[2]), 14, W); G.tube([[s * 5.6, -2.05, 5.22, 1.0], [s * 5.6, -2.05, 5.0, .02]], 14, dark); G.box(s * 5.6, -1.2, 1.8, .3, .9, 3, grey);
    G.box(s * 2.7, -2.75, -1.6, .22, 2.0, .22, grey); G.box(s * 2.7, -3.75, -1.6, .85, 1.1, 1.1, dark);
  }
  G.box(0, -2.7, 13.4, .18, 1.7, .18, grey); G.box(0, -3.5, 13.4, .5, .75, .75, dark);
  G.slab([0, 1.6, -12.6], [0, 1.6, -17.9], [0, 8.0, -19.9], [0, 8.0, -17.6], .28, [1, 0, 0], blue);
  // cockpit glass and cabin windows are painted in the shader
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .1, side: THREE.DoubleSide }); mat.onBeforeCompile = s => { s.uniforms.uNight = ctx.uniforms.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vB; uniform float uNight;').replace('#include <color_fragment>', '#include <color_fragment>\nfloat cab = step(abs(vB.x), 2.1) * step(1.6, abs(vB.x)) * step(-10.5, vB.z) * step(vB.z, 13.5), wd = cab * (1. - smoothstep(.17, .2, abs(vB.y - .55))) * (1. - smoothstep(.12, .15, abs(fract(vB.z / .55) - .5) * .55)), cock = step(15.7, vB.z) * step(vB.z, 17.0) * smoothstep(.45, .5, vB.y) * (1. - smoothstep(1.05, 1.1, vB.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.02, .025, .03), max(wd, cock));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1., .8, .5) * wd * uNight * 1.2 + diffuseColor.rgb * uNight * .03;'); }; mat.customProgramCacheKey = () => 'wildlife-plane';
  const m = new THREE.Mesh(G.build(), mat); m.name = 'wildlife:airliner'; m.visible = false; ctx.scene.add(m); m.rotation.set(-.035, Math.atan2(DIR[0], DIR[1]), 0, 'YXZ');
  const L = [[-17.4, .5, -4.4, 0, 1, .15, 7, 0], [17.4, .5, -4.4, 1, .05, .03, 7, 0], [-1.9, -1.2, 5.6, 1, .95, .82, 26, 2], [1.9, -1.2, 5.6, 1, .95, .82, 26, 2], [0, -2.2, 13.9, 1, .95, .85, 20, 2], [0, -2.2, 0, 1, .06, .03, 12, 1], [0, 2.2, -2, 1, .06, .03, 12, 1], [-17.4, .5, -5.6, 1, 1, 1, 9, 3], [17.4, .5, -5.6, 1, 1, 1, 9, 3]], lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(l => l.slice(0, 3)), 3)); lg.setAttribute('aC', new THREE.Float32BufferAttribute(L.flatMap(l => l.slice(3, 6)), 3)); lg.setAttribute('aS', new THREE.Float32BufferAttribute(L.flatMap(l => l.slice(6)), 2));
  const pts = new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uH: { value: 720 }, uClear: { value: 1 } }, vertexShader: 'attribute vec3 aC; attribute vec2 aS; uniform float uTime, uNight, uH, uClear; varying vec3 vC; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vec3 f = normalize((modelViewMatrix * vec4(0., -.12, 1., 0.)).xyz); float b = aS.y < .5 ? .8 : aS.y < 1.5 ? step(.92, fract(uTime * .9)) : aS.y < 2.5 ? .25 + 1.5 * pow(max(0., dot(f, normalize(-p.xyz))), 6.) : step(.94, fract(uTime * 1.1)) + step(.94, fract(uTime * 1.1 + .1)); vC = aC * b * mix(.45, 1.3, uNight) * exp(-length(p.xyz) / (5200. * uClear)); gl_PointSize = clamp(aS.x * uH * .55 / -p.z, 2.5 * step(.01, b), 90.) ; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 vC; void main() { float r = length(gl_PointCoord - .5) * 2., a = pow(max(0., 1. - r), 2.6) + .9 * (1. - smoothstep(0., .22, r)); if (r > 1.) discard; gl_FragColor = vec4(vC * a, 1.); }' })); pts.frustumCulled = false; pts.name = 'wildlife:airliner-lights'; m.add(pts);
  let s = -1, wait = 25; const V = 72;
  return { mesh: m, tris: G.ix.length / 3, get active() { return s >= 0; }, go(at = 0) { s = at; }, update(dt) {
    if (s < 0) { wait -= dt; if (wait > 0) return; const n = ctx.env.time; wait = n > .5 && n < 5.5 ? 60 : 130 + (ctx.env.time * 977 % 1) * 90; if (n > .5 && n < 5.5) return; s = 0; } // Findel closes at night
    s += V * dt; const left = 7600 - s; if (left < 150) { s = -1; m.visible = false; return; } m.visible = true; m.position.set(RWY[0] - DIR[0] * left, RWY[1] + left * .0524, RWY[2] - DIR[1] * left); m.rotation.z = Math.sin(s * .004) * .025; const u = pts.material.uniforms; u.uH.value = ctx.renderer.domElement.height; u.uClear.value = clamp((ctx.scene.fog?.far ?? 5000) / 5000, .12, 1.4);
  } };
}

export function createContrails(ctx) { // drawn on the sky itself, ten kilometres up, so they never slide against it
  const K = 3, S = 60, p = [], ix = []; for (let k = 0; k < K; k++) { const b = p.length / 3; for (let i = 0; i <= S; i++) p.push(i / S, -1, k, i / S, 1, k); for (let i = 0; i < S; i++) { const a = b + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const T = [0, 1, 2].map(() => new THREE.Vector4()), D = [0, 1, 2].map(() => new THREE.Vector2()), tone = { value: new THREE.Color(1, 1, 1) }, cov = { value: 0 };
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: T }, uD: { value: D }, uTone: tone, uCov: cov }, vertexShader: `uniform vec4 uT[${K}]; uniform vec2 uD[${K}]; varying vec4 vC; void main() { int k = int(position.z + .5); vec4 t = uT[k]; vec2 d = uD[k]; float back = pow(max(position.x, 0.), 1.5) * t.w, w = .035 + .30 * pow(max(position.x, 0.), 1.1); vec2 q = t.xy - d * back + vec2(d.y, -d.x) * (position.y * w + sin(back * .7 + t.x) * .12 * position.x); vec3 v = normalize(vec3(q.x, 9.5, q.y)); vC = vec4(position.x, position.y, smoothstep(.10, .30, v.y) * t.z, back); vec4 m = viewMatrix * vec4(cameraPosition + v * 6500., 1.); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying vec4 vC; uniform vec3 uTone; uniform float uCov; ${NOISE}
void main() { float age = clamp(vC.x, 0., 1.), y = min(1., abs(vC.y)), two = (1. - smoothstep(.1, .55, abs(y - .45))), one = pow(1. - y, 1.2), n = an(vec2(vC.w * 1.8, vC.y * 1.3)) * .6 + an(vec2(vC.w * 5., vC.y * 2.5)) * .4, a = mix(two, one, smoothstep(.0, .12, age)); a *= mix(1., smoothstep(.2, .75, n + (1. - age) * .35), smoothstep(.05, .5, age)) * smoothstep(0., .004, age) * pow(1. - age, 1.1); a *= vC.z * .46 * (1. - uCov); if (a < .004) discard; gl_FragColor = vec4(uTone, a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(g, mat); m.name = 'wildlife:contrails'; m.frustumCulled = false; m.renderOrder = 1; m.matrixAutoUpdate = false; ctx.scene.add(m); const life = [0, 1, 2].map(i => ({ n: i * 7, r: null, t0: -i * 95 - 110 }));
  const lane = l => { const r = rng(3301 + l.n * 101), h = [.95, 2.5, -.6, 1.9][Math.floor(r() * 4)] + (r() - .5) * .35; l.d = [Math.sin(h), Math.cos(h)]; l.o = [(r() - .5) * 26, (r() - .5) * 22]; }; life.forEach(lane);
  return { mesh: m, update(t) {
    const sky = ctx.services.sky, W = sky?.weather, c = W?.cov ?? 0, ni = ctx.env.night; cov.value = clamp((c - .35) * 1.9 + (W?.dim ?? 0) * 1.4, 0, 1); m.visible = cov.value < .98; if (!m.visible) return;
    for (let i = 0; i < K; i++) { const l = life[i], a = t - l.t0; if (a > 285) { l.n += 3; l.t0 = t; lane(l); continue; } const s = a * .235 - 26; T[i].set(l.o[0] + l.d[0] * s, l.o[1] + l.d[1] * s, clamp((285 - a) / 40, 0, 1) * clamp(a / 6, 0, 1), Math.min(34, 1 + a * .235)); D[i].set(l.d[0], l.d[1]); }
    const f = ctx.scene.fog.color, sun = sky?.sun; tone.value.copy(f).multiplyScalar(1.12); if (sun && ni < .9) { const q = sun.intensity * .22 * (1 - ni); tone.value.r += sun.color.r * q; tone.value.g += sun.color.g * q; tone.value.b += sun.color.b * q; }
  } };
}
