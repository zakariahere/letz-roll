import * as THREE from 'three';
/** Opaque market material: painted atlas × vertex colour, plus a per-vertex glow that follows the night, plus settled snow. */
export function solidMaterial(U, map, side = THREE.FrontSide, snow = .92) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .82, metalness: 0, side });
  m.onBeforeCompile = s => {
    s.uniforms.uNight = U.uNight; s.uniforms.uSnow = U.uSnow; s.uniforms.uCap = { value: snow };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying float vUp;').replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n if (aGlow < 0.) vColor.rgb = color.rgb;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow = abs(aGlow); vec3 upN = objectNormal;
      #ifdef USE_INSTANCING
        upN = mat3(instanceMatrix) * upN;
      #endif
      vUp = normalize(mat3(modelMatrix) * upN).y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight, uSnow, uCap; varying float vGlow; varying float vUp;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n float snowy = smoothstep(.3, .75, vUp) * uSnow * (1. - clamp(vGlow, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .93, .98), snowy * uCap);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * (vGlow * mix(.32, 1.5, uNight) + uNight * .1 * vec3(1., .66, .36));');
  };
  m.customProgramCacheKey = () => 'market-solid'; return m;
}
const SCALE = { value: 400 }, _s = new THREE.Vector2();
/** Set the sprite scale from the real target height, so bulbs keep their size under any post-processing resolution. */
export const beforePoints = r => { const t = r.getRenderTarget(); SCALE.value = (t ? t.height : r.getDrawingBufferSize(_s).y) * .5; };
const FADE = `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      vFade = exp(-fogDensity * fogDensity * mv.z * mv.z);
    #else
      vFade = 1. - smoothstep(fogNear, fogFar, -mv.z);
    #endif
  #else
    vFade = 1.;
  #endif
`, FOGU = `
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear, fogFar;
    #endif
  #endif
`;
const fogUniforms = () => THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
export function bulbMaterial(U) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, fog: true, vertexColors: false, uniforms: { ...fogUniforms(), uTime: U.uTime, uNight: U.uNight, uWind: U.uWind, uScale: SCALE },
    vertexShader: `attribute vec3 color; attribute float aSize; attribute vec3 aFx; uniform float uTime, uNight, uWind, uScale; varying vec3 vCol; varying float vB, vFade; ${FOGU}
      void main() { vec3 p = position; float ph = aFx.x * 6.2832; p.x += sin(uTime * 1.4 + p.z * .13 + p.y) * aFx.z * (.3 + uWind); p.z += cos(uTime * 1.1 + p.x * .17) * aFx.z * (.3 + uWind) * .7;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        float b = aFx.y < .5 ? .92 + .08 * sin(uTime * 3. + ph * 7.) : aFx.y < 1.5 ? .35 + .65 * pow(.5 + .5 * sin(uTime * (1.1 + fract(aFx.x * 13.) * 1.6) + ph * 11.), 1.6) : .3 + .7 * pow(.5 + .5 * sin(uTime * 2.6 - ph), 3.);
        float px = aSize * uScale * projectionMatrix[1][1] / max(.1, -mv.z), q = clamp(px, 2.2, 110.);
        vB = b * mix(.7, 1., uNight) * clamp(px / q, .1, 1.); vCol = color; gl_PointSize = q; ${FADE} }`,
    fragmentShader: `uniform float uNight; varying vec3 vCol; varying float vB, vFade;
      void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float core = smoothstep(.24, .13, d), halo = pow(1. - d, 2.6) * uNight;
        vec3 c = mix(vCol, vec3(1.), .35 * core) * core * mix(1., 3.2, uNight) + vCol * halo * .75; gl_FragColor = vec4(c * vB * vFade, core * .9 * vFade * clamp(vB * 3., 0., 1.));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}
/** Soft puddles of warm light on the paving. */
export function poolMaterial(U) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { ...fogUniforms(), uNight: U.uNight },
    vertexShader: `attribute vec3 color; varying vec2 vUv; varying vec3 vCol; varying float vFade; ${FOGU} void main() { vUv = uv * 2. - 1.; vCol = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; ${FADE} }`,
    fragmentShader: `uniform float uNight; varying vec2 vUv; varying vec3 vCol; varying float vFade; void main() { float d = max(0., 1. - dot(vUv, vUv)); gl_FragColor = vec4(vCol * d * d * uNight * vFade, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
export function steamMaterial(U) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, uniforms: { ...fogUniforms(), uTime: U.uTime, uNight: U.uNight, uWind: U.uWind, uScale: SCALE },
    vertexShader: `attribute float aPh; uniform float uTime, uWind, uScale; varying float vA, vFade, vR; ${FOGU}
      void main() { float k = fract(aPh + uTime * .28), s = fract(aPh * 7.31) * 6.28; vec3 p = position; p.y += k * 1.7; p.x += sin(s + k * 4.) * .16 * k + uWind * k * k * .9; p.z += cos(s * 1.7 + k * 3.) * .16 * k;
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(200., (.22 + k * .75) * uScale * projectionMatrix[1][1] / max(.4, -mv.z)); vA = smoothstep(0., .15, k) * (1. - k) * smoothstep(.6, 2.2, -mv.z); vR = s; ${FADE} }`,
    fragmentShader: `uniform float uNight; varying float vA, vFade, vR; void main() { vec2 p = gl_PointCoord - .5; float a = atan(p.y, p.x), d = length(p) * 2. * (1. + .13 * sin(a * 3. + vR) + .08 * sin(a * 5. - vR * 2.)); float k = smoothstep(1., .1, d); gl_FragColor = vec4(mix(vec3(.86, .88, .9), vec3(.5, .36, .24), uNight), k * vA * .26 * vFade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
}
