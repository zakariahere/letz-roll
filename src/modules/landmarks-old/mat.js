// One shared material for every old-town landmark. The vertex paint carries a surface kind; the shader draws masonry, slate, leaded glass, gold… and the night floodlighting.
import * as THREE from 'three';
export function material(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .92, metalness: 0 });
  m.customProgramCacheKey = () => 'lr-landmarks-old-10';
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNight: U.uNight, uSnow: U.uSnow, uWet: U.uWet, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aC; attribute vec4 aM; attribute vec2 aUv; uniform float uTime; varying vec3 vCol; varying float vKind; varying vec2 vFG; varying vec2 vT; varying vec3 vWp; varying vec3 vWn; varying float vWrap;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; if (aM.z > 0.) transformed += normal * sin(uTime * 4.2 - aM.z * 9. + position.y * .8) * .22 * aM.z;
vCol = aC.rgb * aC.rgb; vKind = aC.a * 255.; vFG = aM.xy * vec2(2., 1.); vT = aUv; vWp = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = normal; vWrap = aM.w;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uSnow, uWet, uTime; varying vec3 vCol; varying float vKind; varying vec2 vFG; varying vec2 vT; varying vec3 vWp; varying vec3 vWn; varying float vWrap;
float gRough, gMetal, gH; vec3 gEmit;
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
float edge(float x, float w, float a) { float d = min(x, 1. - x); return smoothstep(w - a, w + a, d); }
vec3 bump(vec3 p, vec3 n, float h) { vec3 sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(max(abs(d), 1e-12) * n - g); }`)
      .replace('#include <color_fragment>', `
vec3 N = normalize(vWn), c = vCol; float up = N.y; vec2 T = normalize(vec2(N.z, -N.x) + vec2(1e-5, 0.)); vec2 w = abs(up) > .85 ? vWp.xz : vec2(dot(vWp.xz, T), vWp.y / max(.25, sqrt(max(0., 1. - up * up)))); if (vWrap > .5) w.x = vT.x; int k = int(vKind + .5); if (k == 0 || k == 5 || k == 6) w = vec2(vWp.x * .8 + vWp.z * .6, vWp.y + vWp.z * .3);
float px = max(length(fwidth(w)), 1e-4), near = 1. - smoothstep(.12, .45, px); gRough = .92; gMetal = 0.; gEmit = vec3(0.); gH = 0.;
float big = n2(w * .23 + 7.) * .6 + n2(w * 1.1) * .4; bool stone = false;
if (k == 0) { c *= .93 + .12 * big; stone = true; }
else if (k == 1 || k == 9) { vec2 s = k == 1 ? vec2(.92, .42) : vec2(1.35, .62); vec2 q = w / s; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q); float jw = k == 1 ? .035 : .07, j = edge(f.y, jw, px / s.y) * edge(f.x, jw * s.y / s.x, px / s.x); float id = h12(floor(q)); c *= mix(1., .84 + .26 * id, near) * mix(.97, mix(k == 1 ? .72 : .5, 1., j), near); c *= .9 + .2 * big; gH = j * (k == 1 ? .008 : .03) * near; stone = true; }
else if (k == 2) { vec2 q = w / vec2(.72, .36); q += (vec2(n2(w * 1.7), n2(w * 1.9 + 9.)) - .5) * .55; q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q); float j = edge(f.y, .1, px * 2.5) * edge(f.x, .06, px * 1.6), id = h12(floor(q)); c *= mix(1., .68 + .5 * id, near) * mix(.95, mix(.55, 1., j), near); c *= .72 + .5 * n2(w * .17 + 3.); c = mix(c, vec3(.16, .2, .09), .45 * smoothstep(.56, .8, n2(w * .31 + 20.))); gH = (j * .03 + n2(w * 5.) * .02) * near; stone = true; }
else if (k == 3) { vec2 q = w / vec2(.34, .24); q.x += .5 * mod(floor(q.y), 2.); float id = h12(floor(q)); vec2 f = fract(q); float j = smoothstep(0., .12 + px * 3., f.y) * edge(f.x, .05, px * 3.); c *= mix(1., (.7 + .55 * id) * mix(.6, 1., j), near) * (.8 + .4 * big); gRough = mix(.62, .5 + .25 * id, near); gH = f.y * -.012 * near; }
else if (k == 4 || k == 11) { vec2 vt = k == 11 ? vT * vec2(2., 1.6) : vT; vec2 f = fract(vt), a = fwidth(vt); float bw = k == 4 ? .06 : .035, b = edge(f.x, bw, a.x) * edge(f.y, bw * .7, a.y); float far = smoothstep(.35, .9, max(a.x, a.y)); b = mix(b, .8, far); float r = h12(floor(vt) + floor(vWp.xz * .5)); 
 if (k == 4) { vec3 glass = c * (.75 + .5 * r) + vec3(.02, .03, .045); c = mix(vec3(.62, .6, .55), glass, b); gRough = mix(.6, .09, b); gMetal = .25 * b; gEmit = vec3(1., .66, .32) * (.55 + .45 * smoothstep(0., 1.2, vT.y)) * b * vFG.y * uNight * .68; }
 else { vec3 g = .5 + .5 * cos(6.28 * (r + vec3(0., .33, .67))); c = mix(vec3(.06), mix(c * .55, g * .05, .3) + .015 * r, b); gRough = mix(.7, .2, b); g = pow(g, vec3(2.2)); gEmit = mix(vec3(1., .5, .16) * .6, g, .42) * b * vFG.y * uNight * .55; } }
else if (k == 5) { gRough = .26; gMetal = .75; gEmit = c * (.14 * (1. - uNight) + .85 * uNight * vFG.x); }
else if (k == 6) { c *= .85 + .3 * n2(w * 3.); gRough = .48; gMetal = .45; stone = true; }
else if (k == 7) { c *= .95 + .09 * big - .1 * smoothstep(.55, .95, n2(vec2(w.x * 1.3, w.y * .16))); gH = n2(w * 14.) * .003 * near; stone = true; }
else if (k == 8) { vec2 q = vT * vec2(1., 1.); float s1 = sin(q.x * 3.14159), y = q.y, l1 = abs(y - (.5 + .33 * s1)), l2 = abs(y - (.5 - .33 * s1)), l3 = abs(length(vec2((fract(q.x) - .5) * 1.1, y - .5)) - .17), l4 = min(y, 1. - y), l5 = abs(length(vec2(fract(q.x + .5) - .5, (y - .5) * .8)) - .3); float a = fwidth(q.y) + .01, r = min(min(min(l1, l2), l3), min(l4, l5)), v = 1. - smoothstep(.055, .055 + a, r); v = mix(v, .55, smoothstep(.15, .5, a)); c = mix(c * .6, c * 1.16, v); gH = v * .035 * near; stone = true; }
else if (k == 10) { gEmit = c * (uNight * 2.2) * max(vFG.y, .02); }
else if (k == 12) { vec2 q = vT * 2. - 1.; float r = length(q), an = atan(q.x, q.y), a = fwidth(r) + .004; float t = abs(fract(an / 6.28318 * 12. + .5) - .5) / 12. * 6.28318 * r, ink = (1. - smoothstep(.035, .035 + a, t)) * step(.7, r) * step(r, .88); ink = max(ink, smoothstep(.93 - a, .93, r)); float hr = 1.05, mn = 4.6; vec2 hd = vec2(sin(hr), cos(hr)), md = vec2(sin(mn), cos(mn)); ink = max(ink, step(abs(dot(q, vec2(hd.y, -hd.x))), .05) * step(0., dot(q, hd)) * step(r, .48)); ink = max(ink, step(abs(dot(q, vec2(md.y, -md.x))), .035) * step(0., dot(q, md)) * step(r, .74)); c = mix(vec3(.86, .83, .74), vec3(.05), ink); gEmit = vec3(1., .85, .6) * (1. - ink) * uNight * .8; gRough = .5; }
else if (k == 13) { vec2 q = w / vec2(.5, .5); q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q); float j = edge(f.y, .05, px * 2.) * edge(f.x, .05, px * 2.); c *= mix(1., (.85 + .3 * h12(floor(q))) * mix(.7, 1., j), near) * (.88 + .24 * big); stone = true; }
if (stone) { c *= mix(1., .8, uWet * .8); gRough = mix(gRough, .5, uWet * .6);
 float pool = .72 + .34 * cos(w.x * 1.15); gEmit = c * vec3(1., .68, .36) * vFG.x * uNight * vFG.x * pool * (.78 + .22 * dot(N, vec3(.62, 0., .78))) * (k == 6 ? .36 : .62) * mix(1. - .45 * up, .06, k == 6 ? smoothstep(.1, .9, up) : step(.6, up)); }
else if (k == 3) { gRough = mix(gRough, .25, uWet * .7); gEmit = c * vec3(1., .75, .5) * vFG.x * uNight * .55; }
float sn = uSnow * smoothstep(.3, .62, up + (n2(w * .55) * .5 + n2(w * vec2(2.6, 4.)) * .5 - .42) * .2); c = mix(c, vec3(.86, .89, .94), sn); gRough = mix(gRough, .85, sn); gMetal *= 1. - sn;
diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (gH != 0. || near > 0.) normal = bump(-vViewPosition, normal, gH);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;');
  };
  return m;
}
