// Fountains: lathe-turned stone basins merged into one mesh, and one instanced draw of ballistic droplets moved by the GPU.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../../core/util.js';

export function planFountains(ctx, field) {
  const P = ctx.world.points.filter(p => p.k === 'amenity' && p.v === 'fountain'), out = [];
  P.push({ x: -1021, z: 1193, name: 'Rousegäertchen' }); // centre of Place des Martyrs, not in the map data
  for (const p of P) {
    if (out.some(f => f.name && /sm?arsch/i.test(f.name) && Math.hypot(f.x - p.x, f.z - p.z) < 8) || ctx.collide.buildingAt(p.x, p.z)) continue;
    const pond = field.levelNear(p.x, p.z, 4), row = P.filter(q => Math.hypot(q.x - p.x, q.z - p.z) < 9).length > 1 && !p.name;
    if (pond) out.push({ x: pond.x, z: pond.z, y: pond.y, kind: 'pond', name: p.name });
    else out.push({ x: p.x, z: p.z, y: ctx.ground.terrain(p.x, p.z), kind: row ? 'jet' : 'basin', big: !!p.name, name: p.name });
  }
  return out;
}

const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg).toNonIndexed();
const paint = (g, c, r) => { const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i += 3) { const v = .92 + r() * .14; for (let j = 0; j < 3; j++) a.set([k.r * v, k.g * v, k.b * v], (i + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };

export function buildFountains(ctx, list, kerbs, lampAt) {
  const stone = [], jets = [], water = [], STONE = 0xaaa190, DARK = 0x6d6a63;
  const jet = (x, y, z, vx, vy, vz, n, size, r) => { const T = 2 * vy / 9.81; for (let i = 0; i < n; i++) jets.push([x, y, z, vx * (1 + (r() - .5) * .1), vy * (.95 + r() * .08), vz * (1 + (r() - .5) * .1), i / n + r() * .4 / n, T, size * (.7 + r() * .6)]); };
  const q = ctx.quality.density;
  for (const f of list) {
    const r = rng(Math.round(f.x * 31 + f.z * 7)), N = k => Math.max(6, Math.round(k * q));
    if (f.kind === 'pond') { jet(f.x, f.y, f.z, 0, 5.6, 0, N(70), .09, r); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; jet(f.x, f.y, f.z, Math.cos(a) * .55, 4.4, Math.sin(a) * .55, N(26), .06, r); } continue; }
    if (f.kind === 'jet') { stone.push(paint(lathe([[.55, -.3], [.55, .05], [.5, .07], [.14, .07], [.12, .03], [0, .03]], 20), DARK, r).translate(f.x, f.y, f.z)); jet(f.x, f.y + .06, f.z, 0, 4.7, 0, N(56), .06, r); continue; }
    const R = f.big ? 2.1 : 1.55, seg = f.big ? 12 : 8; let lo = f.y, hi = f.y; for (let k = 0; k < 8; k++) { const y = ctx.ground.terrain(f.x + Math.cos(k * .785) * R, f.z + Math.sin(k * .785) * R); lo = Math.min(lo, y); hi = Math.max(hi, y); } const y = hi;
    stone.push(paint(lathe([[R + .22, lo - y - .3], [R + .22, .1], [R + .1, .14], [R + .1, .46], [R + .18, .5], [R + .18, .6], [R - .12, .6], [R - .14, .2], [0, .2]], seg), STONE, r).translate(f.x, y, f.z));
    const H = f.big ? 1.75 : 1.4; stone.push(paint(lathe([[.3, .2], [.3, .5], [.2, .58], [.15, .95], [.2, H - .28], [.62, H - .06], [.66, H], [.58, H], [.5, H - .07], [.12, H - .09], [.09, H + .22], [0, H + .3]], 14), STONE, r).translate(f.x, y, f.z));
    water.push({ x: f.x, z: f.z, y: y + .47, r: R - .1, seg }, { x: f.x, z: f.z, y: y + H - .03, r: .56, seg: 14 });
    jet(f.x, y + H + .28, f.z, 0, 2.3, 0, N(24), .045, r);
    const k0 = f.big ? 8 : 6; for (let k = 0; k < k0; k++) { const a = (k + .5) / k0 * 6.283, c = Math.cos(a), s = Math.sin(a); jet(f.x + c * .64, y + H - .02, f.z + s * .64, c * .75, .9, s * .75, N(20), .04, r); for (const j of jets.slice(-N(20))) j[7] = .09 + Math.sqrt(.0084 + 2 * (H - .5) / 9.81); }
    ctx.collide.addSolid(f.x, f.z, R + .2, y - 1, y + .6);
  }
  for (const k of kerbs) { // stone rims round formal pools
    const p = k.p, n = p.length / 2; let A = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; A += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } const s = A > 0 ? 1 : -1, O = [], w = .32, r = rng(k.i);
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n; let d1x = p[i * 2] - p[a * 2], d1z = p[i * 2 + 1] - p[a * 2 + 1], d2x = p[b * 2] - p[i * 2], d2z = p[b * 2 + 1] - p[i * 2 + 1]; const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1; let nx = d1z / l1 + d2z / l2, nz = -d1x / l1 - d2x / l2; const L = nx * nx + nz * nz || 1, m = Math.min(2 / L, 1.6 / Math.sqrt(L)); O.push([p[i * 2] + nx * m * s * w, p[i * 2 + 1] + nz * m * s * w]); }
    const v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [p[i * 2], p[i * 2 + 1]], b = [p[j * 2], p[j * 2 + 1]], c = O[j], d = O[i], q3 = (u, y) => [u[0], y, u[1]], B = k.base - .4, T = k.top; const F = s > 0 ? quad : (a, b, c, d) => quad(d, c, b, a); F(q3(a, T), q3(b, T), q3(c, T), q3(d, T)); F(q3(d, T), q3(c, T), q3(c, B), q3(d, B)); F(q3(b, T), q3(a, T), q3(a, T - .5), q3(b, T - .5)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); stone.push(paint(g, k.dark ? DARK : STONE, r));
  }
  const res = { stone: null, jets: null, water };
  if (stone.length) {
    for (const g of stone) { const p = g.attributes.position, a = new Float32Array(p.count); g.computeBoundingSphere(); const c = g.boundingSphere.center, l = lampAt(c.x, c.y, c.z); g.setAttribute('aLamp', new THREE.BufferAttribute(a.fill(l), 1)); }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 });
    mat.onBeforeCompile = s => { s.uniforms.uSnow = ctx.uniforms.uSnow; s.uniforms.uNight = ctx.uniforms.uNight; s.uniforms.uWet = ctx.uniforms.uWet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLamp; varying float vUp, vLamp;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvUp = objectNormal.y; vLamp = aLamp;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp, vLamp; uniform float uSnow, uWet, uNight;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 - .35 * uWet; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .89, .93), uSnow * smoothstep(.5, .9, vUp));').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .62, .30) * uNight * (.16 + .8 * vLamp) * (.55 + .45 * max(vUp, 0.0));'); };
    mat.customProgramCacheKey = () => 'lr-water-stone3'; res.stone = new THREE.Mesh(mergeGeometries(stone), mat); res.stone.castShadow = res.stone.receiveShadow = true;
  }
  if (jets.length) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = jets.length;
    g.setAttribute('aO', new THREE.InstancedBufferAttribute(new Float32Array(jets.flatMap(j => j.slice(0, 3))), 3)); g.setAttribute('aV', new THREE.InstancedBufferAttribute(new Float32Array(jets.flatMap(j => j.slice(3, 6))), 3)); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(jets.flatMap(j => j.slice(6, 9))), 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uWind: ctx.uniforms.uWind },
      vertexShader: `attribute vec3 aO, aV, aP; uniform float uTime, uWind; varying vec2 vQ; varying float vA;
void main() { float t = fract(aP.x + uTime / aP.y) * aP.y; vec3 v = aV + vec3(0., -9.81 * t, 0.), p = aO + aV * t + vec3(uWind * .22 * t * t, -4.905 * t * t, 0.);
  vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z, w = aP.z * (.6 + t / aP.y * .7); vec2 dir = (viewMatrix * vec4(v, 0.)).xy; float L = length(dir); dir = L > .01 ? dir / L : vec2(0., 1.);
  w = max(w, d * .0011); m.xy += dir * position.y * (w + L * .022) + vec2(dir.y, -dir.x) * position.x * w; vQ = position.xy; vA = clamp((260. - d) / 80., 0., 1.) * min(1., aP.z * 22. / max(d * .02, .55)) * smoothstep(0., .06, t / aP.y);
  gl_Position = vA < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * m; }`,
      fragmentShader: `uniform float uNight; varying vec2 vQ; varying float vA; void main() { float a = 1. - smoothstep(.1, 1., length(vQ)); gl_FragColor = vec4(mix(vec3(.80, .87, .92), vec3(.30, .27, .22), uNight), a * vA * .5);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
    res.jets = new THREE.Mesh(g, mat); res.jets.frustumCulled = false; res.jets.renderOrder = 5; res.count = jets.length;
  }
  return res;
}
