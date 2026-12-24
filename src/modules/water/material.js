// One shader for all water: flow-mapped ripples, fresnel sky (no reflection pass), shallow banks, weir foam, lamp glints, ice.
import * as THREE from 'three';
import { rng } from '../../core/util.js';

/** Tileable 256² map. RG = ripple slope, B = foam blobs, A = height. */
function rippleMap() {
  const N = 256, h = new Float32Array(N * N), f = new Float32Array(N * N), r = rng(7);
  const octave = (out, g, amp, ridged) => { const L = Float32Array.from({ length: g * g }, () => r()), c = N / g; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = Math.floor(x / c), j = Math.floor(y / c); let a = x / c - i, b = y / c - j; a = a * a * a * (a * (a * 6 - 15) + 10); b = b * b * b * (b * (b * 6 - 15) + 10); const p = (u, v) => L[(v % g) * g + u % g], q = (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b; out[y * N + x] += amp * (ridged ? 1 - Math.abs(q * 2 - 1) : q); } };
  octave(h, 8, .5, true); octave(h, 16, .32, true); octave(h, 32, .2); octave(h, 64, .1);
  octave(f, 16, .4, true); octave(f, 32, .35, true); octave(f, 64, .25);
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + (x + N) % N], b = v => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const k = (y * N + x) * 4; d[k] = b(127.5 + (at(x + 1, y) - at(x - 1, y)) * 900); d[k + 1] = b(127.5 + (at(x, y + 1) - at(x, y - 1)) * 900); d[k + 2] = b(f[y * N + x] * 255); d[k + 3] = b(h[y * N + x] * 230); }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function waterMaterial(U) {
  const own = { uRip: { value: rippleMap() }, uHorizon: { value: new THREE.Color(.6, .7, .8) }, uZenith: { value: new THREE.Color(.25, .42, .68) } };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .12, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { uTime: U.uTime, uNight: U.uNight, uWet: U.uWet, uSnow: U.uSnow, uWind: U.uWind });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aFlow; attribute vec4 aInfo; varying vec2 vFlow; varying vec4 vInfo; varying vec3 vWPos;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vFlow = aFlow; vInfo = aInfo; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
{ // depth only: pull the surface a little towards the eye so coarse far terrain does not poke through
  float d = -mvPosition.z, k = min(.05 + d * .0035, 4.0), sn = (cameraPosition.y - vWPos.y) / max(d, 1.0);
  k += min(aInfo.z * 1.3 / max(sn, .3), 3.0) * smoothstep(.15, .45, sn); // seen from above, hide lumps the LiDAR left under bridges and bushes
  if (d > 1.0) { float z = mvPosition.z + min(k, d * .3); gl_Position.z = (projectionMatrix[2][2] * z + projectionMatrix[3][2]) / -z * gl_Position.w; }
}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uRip; uniform vec3 uHorizon, uZenith; uniform float uTime, uNight, uWet, uSnow, uWind;
varying vec2 vFlow; varying vec4 vInfo; varying vec3 vWPos;
vec4 flowTex(vec2 p, float scale, float speed) { // two phases cross-faded so the pattern drifts without stretching
  float t = uTime * .35, a = fract(t), b = fract(t + .5); vec2 f = vFlow * speed / .35;
  return mix(texture2D(uRip, (p - f * a) * scale), texture2D(uRip, (p - f * b) * scale + .37), abs(a * 2.0 - 1.0));
}`)
      .replace('#include <color_fragment>', `
float wDist = length(vViewPosition), wShore = vInfo.x, wFoamA = vInfo.y;
vec4 wA = flowTex(vWPos.xz, .085, 1.0), wB = flowTex(vWPos.zx * vec2(1., -1.) + 3.7, .26, 1.25);
vec4 wC = texture2D(uRip, vWPos.xz * .021 + uTime * .004);
float wCalm = smoothstep(.0, .5, length(vFlow));
vec2 wSlope = (wA.rg - .5) * (.20 + .14 * wCalm + uWind * .12) + (wB.gr - .5) * (.10 + .13 * wCalm + uWet * .25);
wSlope *= (.55 + .9 * wC.a) * (1.0 + 2.5 * wFoamA) / (1.0 + wDist * .006);
float wN = wA.b * .6 + wB.b * .55;
float wFoam = smoothstep(.0, .34, wFoamA * .72 - (1.0 - wN) * 1.5 + .06) * smoothstep(.0, .12, wFoamA) * .9;
wFoam = max(wFoam, (1.0 - smoothstep(.0, .22, wShore)) * smoothstep(.72, .88, wN) * .14 * wCalm);
vec3 wDeep = mix(vec3(.030, .046, .028), vec3(.050, .066, .036), wC.b), wBed = vec3(.105, .088, .052);
vec3 wCol = mix(wBed, wDeep, smoothstep(.0, .75, wShore + (wC.a - .4) * .25));
wCol = mix(wCol, vec3(.74, .78, .78), wFoam);
float wIce = uSnow * smoothstep(.12, -.02, wShore - uSnow * mix(1.25, .42, wCalm) - (wC.b - .5) * .35 - (wA.b - .5) * .12) * (1.0 - smoothstep(.1, .4, wFoamA));
wCol = mix(wCol, mix(vec3(.36, .46, .50), vec3(.80, .85, .89), smoothstep(.35, .75, wC.b + (1.0 - wShore) * .3)), wIce * .92);
wSlope *= 1.0 - .93 * wIce; diffuseColor.rgb = wCol;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(mix(roughness + min(wDist * .0004, .18) + .16 * uNight, .9, wFoam), .42, wIce);`)
      .replace('#include <normal_fragment_maps>', `vec3 wNor = normalize(vec3(-wSlope.x, 1.0, -wSlope.y)); normal = normalize((viewMatrix * vec4(wNor, 0.0)).xyz);`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#ifdef USE_ENVMAP
radiance = mix(wBank, radiance, wOpen); // the sky module's environment map does the reflecting when there is one
#endif`)
      .replace('#include <emissivemap_fragment>', `float wOpen; vec3 wBank; {
  vec3 V = normalize(cameraPosition - vWPos), R = reflect(-V, wNor); float up = abs(R.y);
  float F = .02 + .98 * pow(1.0 - clamp(dot(wNor, V), 0.0, 1.0), 5.0); F *= mix(1.0, .25, wIce) * (1.0 - wFoam);
  vec3 sky = mix(uHorizon, uZenith, smoothstep(.02, .7, up));
  vec3 bank = mix(vec3(.13, .15, .10), vec3(.012, .016, .022), uNight) * (.5 + uHorizon); // gorge walls and trees close the low angles
  wOpen = smoothstep(.06, .34, up + (wA.a - .4) * .12) * .85 + .15; wBank = bank;
#ifndef USE_ENVMAP
  totalEmissiveRadiance += mix(bank, sky, wOpen) * F;
#endif
  float g = pow(clamp(wA.a * .75 + wB.a * .6, 0.0, 1.2), 5.0); // lamps along the quay, broken up by the ripples
  totalEmissiveRadiance += vec3(1.0, .56, .2) * vInfo.w * uNight * (min(g, 1.0) * .6 + .05) * (1.0 - wIce * .7) * (.2 + F * 2.5);
}`);
  };
  m.customProgramCacheKey = () => 'lr-water-8'; m.userData.own = own; return m;
}
