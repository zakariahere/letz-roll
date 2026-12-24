// One shared surface shader for every landmark: stone, slate, metal, office glass, stained glass, floodlights, snow. One material = one draw per site.
import * as THREE from 'three';
export function toMesh(G, mat) {
  const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k));
  F('position', G.P, 3); F('normal', G.N, 3); F('color', G.C, 3); F('aUv', G.U, 2); F('aWin', G.W, 4); F('aMat', G.M, 4); g.setIndex(G.P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(G.I), 1) : new THREE.BufferAttribute(new Uint16Array(G.I), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
export function surface(ctx) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: .35 });
  m.customProgramCacheKey = () => 'landmarks-new-3';
  m.onBeforeCompile = sh => {
    sh.uniforms.uNight = ctx.uniforms.uNight; sh.uniforms.uSnow = ctx.uniforms.uSnow; sh.uniforms.uWet = ctx.uniforms.uWet;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aUv; attribute vec4 aWin; attribute vec4 aMat; varying vec2 vU; varying vec4 vWin; varying vec4 vMat; varying vec3 vWp; varying vec3 vNw;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vU = aUv; vWin = aWin; vMat = aMat; vec4 lmP = vec4(transformed, 1.); vec3 lmN = objectNormal;
      #ifdef USE_INSTANCING
        lmP = instanceMatrix * lmP; lmN = mat3(instanceMatrix) * lmN;
      #endif
      vWp = (modelMatrix * lmP).xyz; vNw = normalize(mat3(modelMatrix) * lmN);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uNight, uSnow, uWet; varying vec2 vU; varying vec4 vWin; varying vec4 vMat; varying vec3 vWp; varying vec3 vNw; float lmRough;
      float lmH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float lmN2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(lmH(i), lmH(i+vec2(1,0)), f.x), mix(lmH(i+vec2(0,1)), lmH(i+vec2(1,1)), f.x), f.y); }
      vec3 lmSky(vec3 r){ vec3 s = mix(vec3(.60,.68,.74), vec3(.16,.33,.62), smoothstep(0.,.75,r.y)); return mix(vec3(.13,.14,.12), s, smoothstep(-.12,.06,r.y)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 V = normalize(cameraPosition - vWp), N = normalize(vNw), base = diffuseColor.rgb; float kind = floor(vMat.w + .5), day = 1. - uNight * .97; lmRough = vMat.x;
        vec2 fw = max(fwidth(vU), vec2(1e-4)); float px = max(fw.x, fw.y);
        float grime = lmN2(vWp.xz * .23 + vWp.y * .19) * .6 + lmN2(vec2(vWp.x + vWp.z, vWp.y) * 1.3) * .4;
        if (kind == 1.) { float row = floor(vU.y / .38), k = vU.x / .74 + .5 * mod(row, 2.); float v = lmH(vec2(floor(k), row)); vec2 e = min(fract(vec2(k, vU.y / .38)), 1. - fract(vec2(k, vU.y / .38))) * vec2(.74, .38); float fade = 1. - smoothstep(.08, .4, px); base *= mix(1., .8 + .32 * v, fade * .85); base *= 1. - .3 * fade * (1. - smoothstep(.006, .022 + px, min(e.x, e.y))); base *= .93 + .24 * grime; base *= 1. - .22 * exp(-max(vU.y, 0.) * .9); }
        else if (kind == 8.) { float row = floor(vU.y / .16), k = vU.x / .3 + .5 * mod(row, 2.); float fade = 1. - smoothstep(.04, .16, px); base *= mix(1., .8 + .36 * lmH(vec2(floor(k), row)), fade); base *= .84 + .28 * grime; }
        else if (kind == 2.) { float row = floor(vU.y / .3), k = vU.x / .26 + .5 * mod(row, 2.); float fade = 1. - smoothstep(.07, .3, px); base *= mix(1., (.8 + .4 * lmH(vec2(floor(k), row))) * (1. - .35 * smoothstep(.8, 1., fract(vU.y / .3))), fade); base *= .85 + .3 * grime; }
        else if (kind == 3.) { vec2 c = vU / vec2(1.4, 3.4), f = fract(c), a = fw / vec2(1.4, 3.4); float ln = max(1. - smoothstep(.012, .02 + a.x * 1.5, min(f.x, 1. - f.x)), 1. - smoothstep(.008, .012 + a.y * 1.5, min(f.y, 1. - f.y))); base *= 1. - .3 * ln * (1. - smoothstep(.15, .7, px)); base *= .93 + .12 * lmH(floor(c)); }
        else if (kind == 0.) base *= .93 + .12 * grime;
        else if (kind == 6.) { float f = fract(vU.y / .28); base *= mix(.35 + .8 * smoothstep(.1, .9, f), .7, smoothstep(.05, .25, px)); }
        float nv = clamp(dot(N, V), 0., 1.), fres = pow(1. - nv, 4.); vec3 glowC = vec3(0.);
        if (kind == 7.) { float r = length(vU), a = atan(vU.x, vU.y); float tick = step(.78, r) * step(r, .93) * step(abs(fract(a / 6.28318 * 12. + .5) - .5), .07); float hand = step(abs(vU.x * cos(.9) - vU.y * sin(.9)), .045) * step(0., vU.x * sin(.9) + vU.y * cos(.9)) * step(r, .5) + step(abs(vU.x * cos(5.6) - vU.y * sin(5.6)), .03) * step(0., vU.x * sin(5.6) + vU.y * cos(5.6)) * step(r, .75); float ink = clamp(tick + hand + step(.95, r), 0., 1.); base = mix(vec3(.82,.8,.72), vec3(.03,.03,.04), ink); glowC += (1. - ink) * vec3(1.,.86,.6) * uNight * 1.1; }
        if (kind == 5.) { vec2 c = vU / vec2(.42, .5); float h = lmH(floor(c)), lead = 1. - smoothstep(.04, .1 + px * 2.5, min(min(fract(c.x), 1. - fract(c.x)), min(fract(c.y), 1. - fract(c.y)))); vec3 st = mix(vec3(.05,.09,.2), h > .66 ? vec3(.24,.05,.05) : h > .33 ? vec3(.05,.13,.12) : vec3(.2,.14,.04), .6); base = mix(st * .42, vec3(.015), lead * .8); lmRough = .18; glowC += lmSky(reflect(-V, N)) * day * (.07 + .5 * fres); glowC += mix(vec3(1.,.55,.2), st * 5., .5) * (1. - lead * .8) * uNight * .72; }
        if (vWin.x > 0.) {
          vec2 g = vU / vWin.xy, id = floor(g), f = g - id, a = fw / vWin.xy, lo = .5 - .5 * vWin.zw, hi = .5 + .5 * vWin.zw, q = smoothstep(lo - a, lo + a, f) * (1. - smoothstep(hi - a, hi + a, f));
          float far = smoothstep(.35, .9, max(a.x, a.y)), mask = mix(q.x * q.y, vWin.z * vWin.w, far), h = lmH(id + floor(N.xz * 7.)), h2 = lmH(id.yx * 1.7 + 9.), fl = lmH(vec2(id.y, floor(N.x * 5.)));
          vec3 Np = normalize(N + (vec3(h, h2, lmH(id + 3.)) - .5) * .05 * (1. - far)); vec3 R = reflect(-V, Np); vec3 sky = lmSky(R);
          vec3 glass = sky * (.30 + .7 * pow(1. - clamp(dot(Np, V), 0., 1.), 3.)) * mix(vec3(1.), vec3(.86,.97,1.), .7);
          float on = kind == 9. ? .62 + .12 * h : mix(step(.58, h * .65 + fl * .35), .33, far); vec3 lamp = kind == 9. ? mix(vec3(1.,.70,.40), vec3(1.,.82,.58), h2) * (N.y > .5 ? .3 : 1. - .5 * smoothstep(0., 24., vU.y)) : mix(vec3(1.,.70,.40), vec3(.86,.92,1.), step(.62, h2)) * (.3 + .6 * h2) * (.55 + .45 * smoothstep(0., .7, f.y));
          base = mix(base, vec3(.025,.035,.045), mask); glowC += mask * (glass * day + on * lamp * uNight * .72); lmRough = mix(lmRough, .12, mask);
          glowC += (1. - mask) * vMat.y * lmSky(reflect(-V, N)) * diffuseColor.rgb * 1.7 * day * (.5 + fres); base *= 1. - .5 * vMat.y * (1. - mask);
        } else if (vMat.y > 0.) { vec3 sky = lmSky(reflect(-V, N)); glowC += vMat.y * sky * diffuseColor.rgb * 1.8 * day * (.45 + fres) ; base *= 1. - .5 * vMat.y; }
        float up = smoothstep(.3, .75, N.y); base = mix(base, vec3(.86,.89,.94), up * uSnow * smoothstep(.15, .5, uSnow * .75 + grime * .5)); base *= 1. - .22 * uWet * (1. - up * uSnow); lmRough = mix(lmRough, lmRough * .45, uWet * up);
        if (vMat.z > .5) glowC += diffuseColor.rgb * (vMat.z - .5) * 5. * uNight; else if (vMat.z > 0.) glowC += base * vec3(1.,.74,.44) * vMat.z * 2.2 * uNight * (.12 + .95 * exp(-max(vU.y, 0.) / 11.)) * (1. - up);
        diffuseColor.rgb = base; totalEmissiveRadiance += glowC; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lmRough;');
  };
  return m;
}
