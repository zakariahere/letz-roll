// One shader for every street surface: samples two texture arrays, then adds wear, puddles, snow and slush.
import * as THREE from 'three';
import { makeTextures, LAYERS, SCALE, N, L } from './textures.js';

export function makeMaterials(ctx, far) {
  const { color, surf } = makeTextures();
  const arr = (data, srgb) => { const t = new THREE.DataArrayTexture(data, N, N, LAYERS); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const U = { tCol: { value: arr(color, true) }, tSurf: { value: arr(surf) }, uFar: { value: far }, uWet: ctx.uniforms.uWet, uSnow: ctx.uniforms.uSnow, uNight: ctx.uniforms.uNight };
  const scales = `float[${LAYERS}](${SCALE.map(s => s.toFixed(3)).join(',')})`;
  function make(solid) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
    if (!solid) { m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 ruv; attribute vec4 dat; // layer, shade, half width*10, lane width*40
varying vec2 vRuv; varying vec3 vRw; varying vec2 vLat; varying float vShade; flat varying float vLayer;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
vRuv = ruv; vRw = transformed; vLayer = dat.x; vShade = dat.y / 128.0; vLat = dat.zw * vec2(.1, .025);
${solid ? '' : `{ float d = max(1.0, -mvPosition.z); float pull = .05 + d * .014; vec4 q = projectionMatrix * vec4(mvPosition.xyz * (1.0 - pull / d), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; }`}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tCol, tSurf; uniform float uFar, uWet, uSnow, uNight;
varying vec2 vRuv; varying vec3 vRw; varying vec2 vLat; varying float vShade; flat varying float vLayer;
const float SC[${LAYERS}] = ${scales};
float rSnow, rWet, rPuddle; vec4 rSurf; vec2 rUv;`)
        .replace('#include <map_fragment>', `
int ly = int(vLayer + .5); bool sym = ly == ${L.SYMBOL}, paint = ly == ${L.PAINT} || sym;
bool worldUv = ly == ${L.ASPHALT} || ly == ${L.RED} || ly == ${L.GRAVEL} || ly == ${L.DIRT} || ly == ${L.PAINT};
rUv = sym ? vRuv : (worldUv ? vRw.xz : vRuv) / SC[ly];
vec2 gx = dFdx(rUv), gy = dFdy(rUv);
vec4 c4 = textureGrad(tCol, vec3(rUv, vLayer), gx, gy); rSurf = textureGrad(tSurf, vec3(rUv, vLayer), gx, gy);
float macro = texture(tSurf, vec3(vRw.xz / 61.0, ${L.DIRT}.0)).a, macro2 = texture(tSurf, vec3(vRw.zx / 17.0, ${L.DIRT}.0)).a;
diffuseColor.rgb *= c4.rgb * vShade; diffuseColor.a = c4.a;
float edge = vLat.x > .05 ? vLat.x - abs(vRuv.x) : 9.0;   // metres to the edge of a ribbon
float track = 0.0;
if (vLat.y > .1 && !paint) {                               // lanes: polished wheel paths, oil in the middle
  float wob = (macro2 - .4) * .5 * uSnow, a = abs(fract((vRuv.x + vLat.x) / vLat.y) - .5) * vLat.y; track = smoothstep(.36 + .2 * uSnow, .08, abs(a - .76 + wob));
  diffuseColor.rgb *= 1.0 - .09 * smoothstep(.45, .0, a) + .06 * track;
  diffuseColor.rgb *= 1.0 - .22 * smoothstep(.55, .0, edge) * (.5 + macro2);
}
if (!paint) diffuseColor.rgb *= .84 + .2 * macro + .14 * macro2;
if (ly == ${L.ASPHALT} && vLat.y > .1) {                   // sealed cracks and repair patches
  float cr = abs(texture(tSurf, vec3(vRw.xz / 23.0, ${L.DIRT}.0)).a - .5); diffuseColor.rgb *= 1.0 - .3 * smoothstep(.012, .0, cr) * smoothstep(.5, .75, macro);
}
if (ly == ${L.DIRT} || ly == ${L.GRAVEL}) { float s = ly == ${L.DIRT} ? .55 : .35; if (vLat.x > .05) diffuseColor.a *= smoothstep(.0, s, edge - (macro2 - .3) * s) * (ly == ${L.DIRT} ? .82 : .96); }
float dist = length(vViewPosition); ${solid ? '' : 'diffuseColor.a *= 1.0 - smoothstep(uFar * .8, uFar * .98, dist);'}
rPuddle = uWet * smoothstep(.5, .66, macro * .55 + macro2 * .45 + (track > .0 ? .04 * track : 0.0)) * smoothstep(.9, .3, rSurf.a * .8); if (ly == ${L.KERB} || paint) rPuddle *= .3;
rWet = uWet * (1.0 - .2 * rSurf.a);
rSnow = uSnow * (vLat.y > .1 || paint ? 1.0 - .0 * track : 1.0);
{ float n = macro * .5 + macro2 * .5; float cover = smoothstep(.0, 1.0, uSnow * 1.5 - .25 * n - .25 * rSurf.a);
  if (vLat.y > .1 && !paint) { float ch = texture(tSurf, vec3(vRw.xz / 5.3, 4.0)).a; cover *= mix(clamp(.25 + (macro * .6 + ch * .8), .0, .95), .12 + .3 * ch, track); cover = mix(cover, smoothstep(.0, .9, uSnow) * (.7 + .3 * ch), smoothstep(1.0, .1, edge)); } else if (paint) cover *= .45; else cover *= .62 + .38 * smoothstep(.35, .6, n);
  rSnow = clamp(cover, 0.0, 1.0); }
diffuseColor.rgb *= 1.0 - .42 * rWet * (paint ? .3 : 1.0);
{ vec3 slush = mix(vec3(.3, .285, .27), vec3(.86, .89, .95), smoothstep(.25, .85, rSnow)); diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - .3 * uSnow * track), slush, rSnow); }
`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(rSurf.b, .34, rWet * .75); roughnessFactor = mix(roughnessFactor, .06, rPuddle); roughnessFactor = mix(roughnessFactor, .8, rSnow);`)
        .replace('#include <normal_fragment_maps>', `{
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 st0 = dFdx(rUv), st1 = dFdy(rUv);
  vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y; float det = max(dot(T, T), dot(B, B)), sc = det == 0.0 ? 0.0 : inversesqrt(det);
  vec2 nm = (rSurf.xy * 2.0 - 1.0) * (1.0 - rPuddle) * (1.0 - .8 * rSnow) * (paint ? .3 : 1.0);
  normal = normalize(T * sc * nm.x + B * sc * nm.y + normal * sqrt(max(.05, 1.0 - dot(nm, nm)))); }`)
        .replace('#include <opaque_fragment>', `
#ifdef USE_FOG
if (uWet > .01) { // what the wet street mirrors: sky above, lit windows near the horizon after dark
  vec3 V = normalize(vViewPosition); float f = pow(1.0 - saturate(dot(normal, V)), 4.0), amt = max(rPuddle, rWet * .4 * smoothstep(.2, .7, macro2 + .2)) * (1.0 - rSnow);
  vec3 R = (vec4(reflect(-V, normal), 0.0) * viewMatrix).xyz; float el = max(R.y, .0), az = atan(R.x, R.z);
  vec3 sky = fogColor * mix(.85, .5, uNight) * mix(mix(.34, .75, uNight), 1.0, smoothstep(.03, .55, el)); /* low down a puddle mirrors houses and trees, not sky */
  float cells = texture(tSurf, vec3(az * 1.7, el * .55 + .3, 4.0)).a; vec3 lit = vec3(1.0, .62, .28) * smoothstep(.56, .72, cells) * smoothstep(.5, .12, el) * uNight * .55 * step(.1, vLat.y);
  outgoingLight = mix(outgoingLight, sky + lit, (.05 + .65 * f) * amt * (int(vLayer + .5) == 4 || int(vLayer + .5) == 3 ? .3 : 1.0)); }
#endif
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'lr-roads-' + (solid ? 's' : 'p');
    return m;
  }
  // Created in paint order: three.js draws opaque objects by material id, so each stage lands on top of the previous one,
  // after the terrain and before everything built by later modules.
  return { ground: make(false), carriage: make(false), top: make(false), solid: make(true), uniforms: U };
}
