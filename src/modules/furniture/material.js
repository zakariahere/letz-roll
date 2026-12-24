// One shared surface material for all furniture, plus the additive halo and light-pool materials.
import * as THREE from 'three';
import { CYCLE, GREEN, AMBER } from './signals.js';
// aMat = (roughness, metalness, glow, mode). mode: 0 plain, 1 uv from aInst rect, 2 tint by aInst.rgb, 3/4/5 red/amber/green lens, 6/7 don't-walk/walk lens, 8 always glowing, 9 warm lantern glass
const LENS = /* glsl */`
float lensOn(float mode, float phase, float time){ float p = mod(time + phase, ${CYCLE.toFixed(1)});
  if(mode<3.5) return step(${AMBER.toFixed(1)}, p); if(mode<4.5) return step(${GREEN.toFixed(1)}, p)*(1.-step(${AMBER.toFixed(1)}, p)); if(mode<5.5) return 1.-step(${GREEN.toFixed(1)}, p);
  float w = step(${(GREEN + 5).toFixed(1)}, p)*(1.-step(${(CYCLE - 8).toFixed(1)}, p)); return mode<6.5 ? 1.-w : w; }`;
export function surfaceMaterial(ctx, map, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 1, metalness: 0, ...opts });
  m.onBeforeCompile = s => {
    s.uniforms.uTime = ctx.uniforms.uTime; s.uniforms.uNight = ctx.uniforms.uNight; s.uniforms.uSnow = ctx.uniforms.uSnow; s.uniforms.uWet = ctx.uniforms.uWet;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aMat; attribute vec4 aInst; varying vec4 vMat; varying float vUp; uniform float uTime;\n${LENS}`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMat = aMat; if(aMat.w>.5&&aMat.w<1.5) vMapUv = aInst.xy + uv*aInst.zw;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nif(aMat.w>1.5&&aMat.w<2.5) vColor.rgb *= aInst.rgb;\nif(aMat.w>2.5&&aMat.w<7.5) vMat.z = lensOn(aMat.w, aInst.x, uTime);')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef USE_INSTANCING\nvUp = normalize(mat3(instanceMatrix)*objectNormal).y;\n#else\nvUp = objectNormal.y;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vMat; varying float vUp; uniform float uNight, uSnow, uWet;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nvec3 glowCol = diffuseColor.rgb; bool lens = vMat.w>2.5&&vMat.w<7.5; if(lens) diffuseColor.rgb *= .1;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.95), smoothstep(.5,.85,vUp)*uSnow*.92);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vMat.x, vMat.x*.45, uWet*smoothstep(.2,.8,vUp));').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.y;')
      .replace('#include <emissivemap_fragment>', 'if(lens) totalEmissiveRadiance += glowCol*vMat.z*3.2; else if(vMat.w>8.5) totalEmissiveRadiance += vec3(1.,.55,.2)*vMat.z*smoothstep(.12,.55,uNight); else totalEmissiveRadiance += glowCol*vMat.z*(vMat.w>7.5 ? .35+.65*uNight : smoothstep(.12,.55,uNight));');
  };
  m.customProgramCacheKey = () => 'furniture-surface-3' + (opts.transparent ? 't' : ''); return m;
}
const FADE = '\n#ifdef USE_FOG\n#ifdef FOG_EXP2\nfloat keep = exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);\n#else\nfloat keep = 1.-smoothstep(fogNear,fogFar,vFogDepth);\n#endif\n#else\nfloat keep = 1.;\n#endif\n';
const FOGV = '#ifdef USE_FOG\nvarying float vFogDepth;\n#endif\n', FOGF = '#ifdef USE_FOG\nvarying float vFogDepth;\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear, fogFar;\n#endif\n#endif\n';
const glowMat = (ctx, vertexShader, fragmentShader, extra) => { const m = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, ...extra }); m.uniforms.uTime = ctx.uniforms.uTime; m.uniforms.uNight = ctx.uniforms.uNight; m.uniforms.uWet = ctx.uniforms.uWet; m.uniforms.uSnow = ctx.uniforms.uSnow; return m; };
/** Camera-facing glow. iPos = xyz,size; iCol = rgb, mode (0 lamp, 3/4/5/6/7 signal lens with phase in iPh). */
export const haloMaterial = ctx => glowMat(ctx, /* glsl */`
attribute vec4 iPos, iCol; attribute float iPh; varying vec2 vP; varying vec3 vC; uniform float uTime, uNight;\n${FOGV}${LENS}
void main(){ vec4 mv = viewMatrix*vec4(iPos.xyz,1.); float d = length(mv.xyz), night = smoothstep(.12,.55,uNight), k = iCol.w<.5 ? night : lensOn(iCol.w,iPh,uTime)*(.18+.82*night)*(1.-smoothstep(250.,420.,d));
  float size = iPos.w, grown = max(size, d*.0052); k *= mix(1., size/grown, .55); // far lights keep a readable speck instead of vanishing
  if(k<.004) { gl_Position = vec4(2.,2.,2.,1.); return; }
  mv.xyz *= 1.-min(.35/d,.3); mv.xy += position.xy*grown; vP = position.xy; vC = iCol.rgb*k;
  #ifdef USE_FOG
  vFogDepth = -mv.z*.6;
  #endif
  gl_Position = projectionMatrix*mv; }`, /* glsl */`
varying vec2 vP; varying vec3 vC;\n${FOGF}
void main(){ float r = length(vP); if(r>1.) discard; float core = exp(-r*r*42.), glow = pow(1.-r,3.); ${FADE}
  gl_FragColor = vec4(vC*(core*1.5+glow*.34)*keep,0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`);
/** Soft light on the ground, draped over a 4x4 patch of real heights. iSpot = x,z,radius,strength. */
// With post-processing the scene buffer is HDR, so light can multiply what is already there: asphalt stays dark and paving keeps its texture.
export const poolMaterial = ctx => glowMat(ctx, /* glsl */`
attribute vec4 iSpot; attribute vec3 iCol; attribute vec4 iH0,iH1,iH2,iH3; varying vec2 vP; varying vec3 vC;\n${FOGV}
void main(){ int c = int(position.x+.5), r = int(position.z+.5); vec4 row = r==0?iH0:r==1?iH1:r==2?iH2:iH3; vP = (position.xz/3.-.5)*2.; vC = iCol*iSpot.w;
  vec4 mv = viewMatrix*vec4(iSpot.x+vP.x*iSpot.z, row[c]+.05, iSpot.y+vP.y*iSpot.z, 1.); float d = length(mv.xyz); vC *= 1.-smoothstep(330.,430.,d); mv.xyz *= 1.-min(.008+.42/d,.12);
  #ifdef USE_FOG
  vFogDepth = -mv.z;
  #endif
  gl_Position = projectionMatrix*mv; }`, /* glsl */`
varying vec2 vP; varying vec3 vC; uniform float uNight, uWet, uSnow;\n${FOGF}
void main(){ float r = length(vP); if(r>1.) discard; float a = pow(1.-r*r,2.)*.8+pow(1.-r,5.)*.5; ${FADE}
  gl_FragColor = vec4(vC*a*keep*smoothstep(.12,.55,uNight)*(1.+uWet*.35)*GAIN,0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`, ctx.quality.post ? { blendSrc: THREE.DstColorFactor, defines: { GAIN: '(.9+23.*pow(smoothstep(.15,1.,uNight),2.6))*(1.-.6*uSnow)' } } : { defines: { GAIN: '.32' } });
