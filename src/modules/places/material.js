// One standard material for every solid thing (kinds are chosen per vertex) and one additive material for glow.
import * as THREE from 'three';
export function solidMaterial(ctx, art, signs) {
  const m = new THREE.MeshStandardMaterial({ roughness: .8, metalness: 0 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tArt: { value: art }, tSign: { value: signs }, uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uSnow: ctx.uniforms.uSnow, uWet: ctx.uniforms.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aC1, aC2, aM, aR; varying vec2 vPu; varying vec3 vPw, vPn; flat varying vec4 vC1, vC2, vM, vR;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vPu = uv; vC1 = aC1; vC2 = aC2; vM = aM; vR = aR; vPn = normal; vPw = (modelMatrix * vec4(position, 1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tArt, tSign; uniform float uTime, uNight, uSnow, uWet;
      varying vec2 vPu; varying vec3 vPw, vPn; flat varying vec4 vC1, vC2, vM, vR;
      vec3 lin(vec3 c) { return c * c * (c * .305306 + .682171) + c * .012522878; }
      float tri(float x) { return abs(fract(x * .5) * 2. - 1.); }
      // A shop interior seen through the glass: a box with a painted back wall and a display of goods just behind the pane.
      vec3 room(vec2 p, vec3 d, vec2 size, float cell, float seed, out float lit) {
        vec2 gx = dFdx(p), gy = dFdy(p); vec3 col = vec3(0.); lit = 1.;
        float D = 2.6; d.z = max(d.z, .04);
        vec2 o = vec2(mod(cell, 4.), floor(cell / 4.));
        vec4 goods = vec4(0.); vec3 g = vec3(p, 0.) + d * (.45 / d.z);
        if (g.y > .38 && g.y < 1.5 && g.x > 0. && g.x < size.x) {
          vec2 q = vec2(.004 + .992 * tri(g.x / 4.4 + seed), 1. - (g.y - .38) / 1.12);
          vec4 t = textureGrad(tArt, (vec2(o.x * 512., 1024. + o.y * 128.) + q * vec2(512., 128.)) / vec2(2048., 2560.), gx * vec2(512. / 4.4, 0.) / 2048., gy * vec2(0., 128. / 1.12) / 2560.);
          if (t.a > .5) goods = vec4(t.rgb / t.a * 1.05, 1.);
        }
        vec3 inv = 1. / d; float tb = D * inv.z, tx = ((d.x > 0. ? size.x : 0.) - p.x) * inv.x, ty = ((d.y > 0. ? size.y : 0.) - p.y) * inv.y;
        if (abs(d.x) < 1e-4) tx = 1e5; if (abs(d.y) < 1e-4) ty = 1e5;
        float t = min(tb, min(tx, ty)); vec3 h = vec3(p, 0.) + d * t; float z = h.z / D;
        vec2 bq = vec2(.004 + .992 * tri(h.x / 5.6 + seed * 3.), clamp(1. - h.y / size.y, .004, .996));
        if (t == tb) { col = textureGrad(tArt, (o * vec2(512., 256.) + bq * vec2(512., 256.)) / vec2(2048., 2560.), gx * vec2(512. / 5.6, 0.) / 2048., gy * vec2(0., 256. / size.y) / 2560.).rgb; col *= .92; }
        else {
          vec3 base = textureLod(tArt, (o * vec2(512., 256.) + vec2(8., 40.)) / vec2(2048., 2560.), 3.).rgb;
          if (t == ty && d.y < 0.) { vec2 k = floor(h.xz * 2.2); col = mix(vec3(.30, .20, .13), vec3(.42, .30, .19), mod(k.x + k.y, 2.)) * (.6 + .4 * z); }
          else if (t == ty) { vec2 k = fract(h.xz * vec2(.7, .8)) - .5; float l = smoothstep(.16, .08, length(k)); col = mix(base * .55 + .12, vec3(1.9, 1.6, 1.1), l); }
          else col = base * (.45 + .4 * z);
        }
        col = mix(col, goods.rgb, goods.a); return mix(vec3(dot(col, vec3(.3, .59, .11))), col, .82);
      }`)
      .replace('#include <map_fragment>', `
      vec3 c1 = lin(vC1.rgb), c2 = lin(vC2.rgb), pGlow = vec3(0.); float pRough = vM.z / 255., gl = vM.y / 255., seed = vM.w / 255., day = 1. - uNight; int kind = int(vM.x + .5);
      vec3 pN = normalize(vPn); diffuseColor.rgb = c1;
      if (kind == 0) pGlow = c1 * gl * uNight * 1.6;
      else if (kind == 1) {
        vec3 T = normalize(vec3(pN.z, 0., -pN.x)), V = normalize(vPw - cameraPosition); vec3 d = vec3(dot(V, T), V.y, -dot(V, pN)); float lit;
        vec2 size = vR.xy * .1; vec3 inside = room(vPu, d, size, vR.z, seed, lit);
        float fr = pow(1. - clamp(d.z, 0., 1.), 3.5), up = reflect(V, pN).y;
        vec3 sky = mix(vec3(.16, .15, .14), vec3(.42, .52, .64), smoothstep(-.05, .35, up)) * day;
        pGlow = inside * mix(vec3(.42), c2 * .82 * gl, uNight) * (1. - fr * .75) + sky * (.10 + fr * .9);
        diffuseColor.rgb = vec3(.015); pRough = .22;
      } else if (kind == 2) {
        vec3 t = texture2D(tSign, vPu).rgb; float a = vR.x < .5 ? t.r : vR.x < 1.5 ? t.g : t.b; a = smoothstep(.25, .72, a);
        if (vR.y > .5 && a < .4) discard;
        diffuseColor.rgb = mix(c1, c2, a); pGlow = (c1 * vR.z * .006275 * (1. - a) + c2 * a * 1.05 * smoothstep(.12, .45, dot(c2, vec3(.3, .6, .1)))) * gl * uNight;
      } else if (kind == 3) {
        if (vPu.y < 0.) { float k = fract(vPu.x * 2.) - .5; if (vPu.y < -.62 - .38 * sqrt(max(0., 1. - 4. * k * k))) discard; }
        float w = fwidth(vPu.x), e = abs(fract(vPu.x) - .5) - .25; float a = mix(smoothstep(-w, w, e), .5, clamp(w * 1.6 - .3, 0., 1.)); diffuseColor.rgb = mix(c1, c2, a); pGlow = diffuseColor.rgb * gl * uNight;
      } else if (kind == 4) {
        vec4 t = texture2D(tArt, vPu); if (t.a < .5) discard; diffuseColor.rgb = t.rgb / t.a; pGlow = diffuseColor.rgb * gl * uNight;
      } else if (kind == 5) {
        float k = fract(vPu.x + vPu.y * 2.2 - uTime * .35); diffuseColor.rgb = k < .3 ? vec3(.62, .03, .04) : k < .5 ? vec3(.85) : k < .8 ? vec3(.03, .10, .42) : vec3(.85); pGlow = diffuseColor.rgb * (.06 + .75 * uNight);
      } else if (kind == 6) {
        float k = .72 + .28 * sin(uTime * 2.1 + seed * 40.); pGlow = c1 * gl * k * (.25 + 2.6 * uNight);
      } else if (kind == 7) pGlow = c1 * gl * (.22 + 1.35 * uNight) * (.92 + .08 * sin(uTime * 9. + seed * 60.));
      if (kind != 1) { float sn = uSnow * smoothstep(.45, .8, pN.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .89, .94), sn); pGlow *= 1. - sn * .8; pRough = mix(pRough, .35, uWet * .5 * smoothstep(.3, .9, pN.y)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pGlow;');
  };
  m.customProgramCacheKey = () => 'places-solid'; return m;
}
export function glowMaterial(ctx) {
  return new THREE.ShaderMaterial({
    uniforms: { uNight: ctx.uniforms.uNight }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `attribute vec2 aK; attribute vec4 aC; varying vec2 vU; varying vec4 vC; varying float vD; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); p.xy += aK; if (dot(aK, aK) > 0.) p.z += .25; vU = uv; vC = aC; vD = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uNight; varying vec2 vU; varying vec4 vC; varying float vD; void main() {
      float a; // uv.x > 50: halo; uv.y > 5: round pool; otherwise light spilling from a front
      if (vU.x > 50.) { float r = max(0., 1. - length(vU - vec2(100., 0.))); a = r * r * r * .8; }
      else if (vU.y > 5.) { float r = max(0., 1. - length(vec2(vU.x, vU.y - 10.))); a = r * r * .5; }
      else a = smoothstep(1., .55, abs(vU.x)) * pow(max(0., 1. - vU.y), 1.6) * .42;
      gl_FragColor = vec4(pow(vC.rgb, vec3(2.2)) * a * max(uNight, vC.a * .5) * smoothstep(700., 200., vD), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
}
