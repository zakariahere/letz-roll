// One lit material for all vehicles, plus three small transparent ones: ground shade, lamp glow and headlight pools.
import * as THREE from 'three';
export function carMaterial(ctx, map) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, map, roughness: .5, metalness: 0, clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.5, alphaToCoverage: true }), U = ctx.uniforms;
  m.customProgramCacheKey = () => 'traffic-car-7';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: U.uNight, uSnow: U.uSnow, uWet: U.uWet, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aPart; attribute vec3 aPivot; attribute vec4 iState; varying float vPart; varying vec3 vLamp, vBody;
      vec3 spin(vec3 p, bool point){ if (aPart < 6.5 || aPart > 7.5) return p; float st = step(aPivot.x, 50.), a = iState.x / max(aPivot.y, .1), c = cos(a), s = sin(a), b = iState.y * st; vec3 o = vec3(aPivot.x - (1. - st) * 100., aPivot.yz); if (point) p -= o;
        p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); p = vec3(p.x * cos(b) + p.z * sin(b), p.y, p.z * cos(b) - p.x * sin(b)); return point ? p + o : p; }`)
      .replace('#include <color_vertex>', `vColor = vec4(color.rgb, 1.); vPart = aPart; vLamp = iState.zwz; vBody = position;
      #ifdef USE_INSTANCING_COLOR
        if (aPart > .5 && aPart < 1.5) vColor.rgb *= instanceColor.rgb;
      #endif`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = spin(objectNormal, false);').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = spin(transformed, true); if (aPart > 10.5 && aPart < 11.5 && iState.w < -.5) transformed = vec3(0.); // nobody sits in a parked car');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying vec3 vLamp, vBody; uniform float uNight, uSnow, uWet, uTime; float snowOn;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float up = inverseTransformDirection(normal, viewMatrix).y; snowOn = uSnow * smoothstep(.55, .9, up) * (vLamp.y < -.5 ? .95 : .3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .9, .95), snowOn);
          if (int(vPart + .5) == 2) { float nv = abs(dot(normal, normalize(vViewPosition))); diffuseColor.a = max(mix(.42, .97, pow(1. - nv, 2.5)), snowOn); } }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; int part = int(vPart + .5);
        if (part == 1) roughnessFactor = .34 - .1 * uWet; else if (part == 2 || part == 12) { roughnessFactor = .05; diffuseColor.rgb = vec3(.13, .16, .19); } else if (part == 9) roughnessFactor = .07; else if (part == 3 || part == 4) roughnessFactor = .2; else roughnessFactor = .72;`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = part == 1 ? .3 : part == 2 || part == 12 ? .85 : part == 8 ? .9 : 0.;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= part == 1 ? 1. - snowOn : 0.;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float on = max(vLamp.y, 0.), bits = floor(vLamp.x + .5), brake = mod(bits, 2.), l = mod(floor(bits / 2.), 2.), r = mod(floor(bits / 4.), 2.), blink = step(fract(uTime * 1.35), .55);
          if (part == 3) totalEmissiveRadiance += vec3(1., .95, .84) * on * mix(.16, 4., uNight);
          else if (part == 4) totalEmissiveRadiance += vec3(1., .03, .02) * (on * uNight * .9 + brake * mix(1.1, 2.6, uNight));
          else if (part == 5) totalEmissiveRadiance += vec3(1., .42, .03) * l * blink * 2.4;
          else if (part == 6) totalEmissiveRadiance += vec3(1., .42, .03) * r * blink * 2.4;
          else if (part == 9) totalEmissiveRadiance += mix(vec3(1., .8, .55), vec3(1., .95, .84), smoothstep(1.7, 2.4, vBody.y)) * on * uNight * (.05 + .3 * smoothstep(1.05, 2.4, vBody.y)) * (1. - .75 * step(vBody.y, 1.62) * step(.28, fract(vBody.z * 1.15)) * step(abs(vBody.z), 5.4));
          else if (part == 10) totalEmissiveRadiance += diffuseColor.rgb * 1.1 * max(on, .2); }`);
  };
  return m;
}
export function shadeMaterial() { // soft dark patch that seats a vehicle on the road
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uNight: { value: 0 } }]), fog: true,
    vertexShader: `varying vec2 vP; varying float vA; #include <fog_pars_vertex>
      void main(){ vP = uv * 2. - 1.; vec4 mvPosition = viewMatrix * instanceMatrix * vec4(position, 1.); vA = 1. - smoothstep(60., 110., -mvPosition.z); gl_Position = projectionMatrix * mvPosition; #include <fog_vertex>
      }`.replaceAll('; #include', ';\n#include').replace('vA; #', 'vA;\n#'),
    fragmentShader: `varying vec2 vP; varying float vA; uniform float uNight; void main(){ vec2 q = max(abs(vP) - vec2(.62, .8), 0.) / vec2(.38, .2); float a = 1. - smoothstep(0., 1., length(q)); gl_FragColor = vec4(0., 0., 0., a * vA * mix(.62, .4, uNight)); }` });
}
export function beamMaterial(U) { // light pool on the road in front of a car
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10, uniforms: { uNight: U.uNight, uWet: U.uWet },
    vertexShader: 'varying vec2 vP; varying float vD; void main(){ vP = uv; vec4 p = viewMatrix * instanceMatrix * vec4(position, 1.); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vP; varying float vD; uniform float uNight, uWet; void main(){ float x = vP.x * 2. - 1., z = clamp(vP.y, 0., 1.), w = mix(.42, 1., z); float two = exp(-(abs(x) - .3 * w) * (abs(x) - .3 * w) / (.11 * w * w)); float a = two * smoothstep(0., .1, z) * pow(1. - z, 1.5) * (1. - smoothstep(.75, 1., abs(x)));
      gl_FragColor = vec4(vec3(1., .9, .72) * a * uNight * (.42 + .16 * uWet) * exp(-vD * .0035), 1.); }` });
}
export function glowMaterial(U) { // additive halo sprites, never smaller than a couple of pixels
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight },
    vertexShader: `attribute vec4 iPos, iCol; varying vec2 vP; varying vec4 vC; void main(){ vP = position.xy; vec4 p = viewMatrix * vec4(iPos.xyz, 1.); float d = max(1., -p.z); p.xy += position.xy * iPos.w * (1. + d * .006); p.z += .25; vC = iCol; vC.a *= exp(-d * .0011); gl_Position = projectionMatrix * p; }`,
    fragmentShader: 'varying vec2 vP; varying vec4 vC; void main(){ float r = length(vP), a = max(0., 1. - r); a = a * a * a * .9 + smoothstep(.2, .03, r) * .9; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.); }' });
}
