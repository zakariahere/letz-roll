import * as THREE from 'three';
/** One material for all masonry, rock and hedges, so a whole chunk is a single draw. aInfo = (layer, metres above foot, metres below top, glow). */
export function stoneMaterial(ctx, tex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uArr: { value: tex }, uSnow: ctx.uniforms.uSnow, uWet: ctx.uniforms.uWet, uNight: ctx.uniforms.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aInfo; varying vec4 vI; varying vec2 vT; varying vec3 vWN, vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvI = aInfo; vT = uv; vWN = normal; vWP = (modelMatrix * vec4(position, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uArr; uniform float uSnow, uWet, uNight; varying vec4 vI; varying vec2 vT; varying vec3 vWN, vWP; vec4 gT; float gSnow;`)
      .replace('#include <map_fragment>', `
        float L = floor(vI.x + .5); gT = texture(uArr, vec3(vT, L)); vec3 wn = normalize(vWN);
        float far1 = texture(uArr, vec3(vT * .13 + .37, 3.)).a, far2 = texture(uArr, vec3(vWP.xz * .011 + vWP.y * .017, 3.)).a;
        vec3 c = gT.rgb; bool stone = L < 3.5;
        if (stone) {
          c *= .7 + .62 * far1; c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * vec3(1.02, 1., .95), L > 2.5 ? .25 * far2 : .2 + .3 * far2);                                             // weathering in big soft patches
          float run = texture(uArr, vec3(vT.x * .9, vT.y * .035, 3.)).a;     // rain streaks from the top
          float damp = exp(-vI.y * .9) * .32 + smoothstep(.45, .7, run) * exp(-vI.z * .28) * .3;
          c *= 1. - damp; 
          float up = smoothstep(.35, .8, wn.y), moss = (up * .75 + exp(-vI.y * 1.1) * .4 + exp(-vI.z * 1.4) * .15 + (L > 2.5 ? .16 : 0.)) * smoothstep(.36, .62, far2 + (gT.a - .5) * .35);
          c = mix(c, vec3(.085, .115, .035) * (.6 + gT.a), clamp(moss * (L > 2.5 ? 1. : L > 1.5 ? .15 : .55), 0., .85));
        }
        gSnow = uSnow * smoothstep(.3, .7, wn.y + (gT.a - .5) * .5);
        c = mix(c * (1. - .35 * uWet), vec3(.86, .9, .96), gSnow * .95);
        diffuseColor.rgb *= mix(c, c / max(vColor.rgb, vec3(.05)), gSnow);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness - uWet * .35 * (1. - gSnow);`)
      .replace('#include <normal_fragment_maps>', `
        { float dist = length(vViewPosition), k = (gT.a * (L > 3.5 ? .05 : L > 2.5 ? .1 : .035)) * exp(-dist * .012);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection;
          vec3 gr = sign(det) * (dFdx(k) * r1 + dFdy(k) * r2); normal = normalize(max(abs(det), 1e-12) * normal - gr); }`)
      .replace('#include <emissivemap_fragment>', `if (vI.w > 0.) totalEmissiveRadiance += vec3(1., .55, .2) * vI.w * uNight * .9;
        else if (vI.w < 0.) { // floodlights at the foot of the ramparts, one pool of light every ten metres
          float pool = .42 + .58 * pow(.5 + .5 * cos(vT.x * 2.513), 1.6); totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .27) * -vI.w * uNight * pool * (exp(-max(vI.y - 1., 0.) * .1) * .85 + .06) * (.55 + .45 * step(-.2, vWN.y)); }`);
  };
  m.customProgramCacheKey = () => 'lr-walls-stone'; return m;
}
export function fenceMaterial(ctx, tex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .1, side: THREE.DoubleSide, transparent: true, depthWrite: false, alphaTest: .04 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uArr: { value: tex }, uSnow: ctx.uniforms.uSnow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aLayer; varying float vL; varying vec2 vT;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = aLayer; vT = uv;`);
    // blended rather than cut out: thin bars then fade into a soft veil in the distance instead of flickering
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uArr; uniform float uSnow; varying float vL; varying vec2 vT;`)
      .replace('#include <map_fragment>', `vec4 T = vL < -.5 ? vec4(.03, .035, .035, 1.) : texture(uArr, vec3(vT, floor(vL + .5))); diffuseColor *= vec4(mix(T.rgb, vec3(.85), uSnow * step(.95, vT.y) * step(-.5, vL)), T.a); `);
  };
  m.customProgramCacheKey = () => 'lr-walls-fence'; return m;
}
