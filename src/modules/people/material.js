// GPU skinning from a baked matrix table, plus cloth, faces and night light painted in the fragment shader.
import * as THREE from 'three';
import { UMBR } from './looks.js';

const vHead = /* glsl */`
attribute vec4 skinI, skinW; attribute vec3 part;
attribute vec4 i0, i1, i2, i3, i4, i5; // pos yaw | rowA rowB blend headYaw | coat trousers hair accent | skin bag shoes mask | headPitch light seed fade | height width head -
uniform sampler2D uBones; uniform vec2 uBonesSize;
mat3x4 pBone(float b, float r) { float v = (r + .5) / uBonesSize.y, u = b * 3. + .5; return mat3x4(texture2D(uBones, vec2(u / uBonesSize.x, v)), texture2D(uBones, vec2((u + 1.) / uBonesSize.x, v)), texture2D(uBones, vec2((u + 2.) / uBonesSize.x, v))); }
vec3 pRgb(float c) { vec3 v = vec3(floor(c / 65536.), mod(floor(c / 256.), 256.), mod(c, 256.)) / 255.; return pow(v, vec3(2.2)); }
vec3 pPos, pNor;
void pSkin() {
  int tog = int(part.y), mask = int(i3.w); bool on = tog == 0 || ((mask >> tog) & 1) == 1 || part.x == 0. && tog == 0;
  if (!on) { pPos = i0.xyz; pNor = vec3(0., 1., 0.); return; }
  vec3 p = position, n = normal; float hw = 0.; if (part.x == 1. && (mask & 130) != 0 && p.y > 1.655) { float k = smoothstep(1.655, 1.70, p.y); p.xz *= 1. - .17 * k; p.y -= .03 * k * smoothstep(1.69, 1.77, p.y) ; } mat3x4 A = mat3x4(0.);
  for (int k = 0; k < 4; k++) { float w = skinW[k]; if (w <= 0.) break; if (skinI[k] == 2.) hw += w; A += pBone(skinI[k], i1.x) * w; if (i1.z > .001) A += (pBone(skinI[k], i1.y) - pBone(skinI[k], i1.x)) * w * i1.z; }
  if (hw > 0.) { vec3 J = vec3(0., 1.49, .005); float k = mix(1., i5.z, smoothstep(.4, 1., hw)), cy = cos(i1.w * hw), sy = sin(i1.w * hw), cx = cos(i4.x * hw), sx = sin(i4.x * hw); mat3 R = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx); p = J + R * (p - J) * k; n = R * n; }
  p = vec4(p, 1.) * A; n = normalize(vec4(n, 0.) * A); p *= vec3(i5.y, 1., i5.y) * i5.x; float c = cos(i0.w), s = sin(i0.w); mat3 Y = mat3(c, 0., -s, 0., 1., 0., s, 0., c); pPos = Y * p + i0.xyz; pNor = Y * n;
}`;
const vVary = /* glsl */`
varying vec3 vBind, vWN; varying vec3 vMisc; flat varying vec3 vPart; flat varying vec4 vBase; flat varying vec3 vAlt, vHairC; flat varying float vSeed;`;
const vPaint = /* glsl */`
  vBind = position; vWN = pNor; vPart = part; vMisc = vec3(i4.y, i4.w, 0.); vSeed = i4.z; vHairC = pRgb(i2.z); vAlt = pRgb(i2.w);
  { int sl = int(part.x); vec3 c = pRgb(i2.x); int mk = int(i3.w); if (sl == 0 || sl == 9) c = pRgb(i3.x) * vec3(.86, .80, .76); else if (sl == 1) c = vHairC; else if (sl == 3) c = pRgb(i2.y); else if (sl == 4) c = vAlt; else if (sl == 5) c = pRgb(i3.z); else if (sl == 6) c = pRgb(i3.y); else if (sl == 7) c = vec3(.012, .012, .014); else if (sl == 8) c = vec3(.72, .68, .6); else if (sl == 11) c = vec3(.5, .65, .9);
    if (part.z == 8.) { c = pRgb(uUmbr[int(mod(vSeed, 7.))]); } if (sl == 0 && part.z == 1. && ((mk >> 11) & 1) == 1) c = mix(vec3(.02), vAlt, .35); vBase = vec4(c, float((mk >> 12) & 1)); }`;
const fPaint = /* glsl */`
uniform float uNight, uSnow, uWet, uTime;
varying vec3 vBind, vWN; varying vec3 vMisc; flat varying vec3 vPart; flat varying vec4 vBase; flat varying vec3 vAlt, vHairC; flat varying float vSeed;
float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + 1.), f.x), f.y); }
float pLine(float d, float w) { float a = fwidth(d) + 1e-5; return (1. - smoothstep(w - a, w + a, abs(d))) * min(1., w * 2. / a); }
float pRough = .86;
vec3 pPaint() {
  int sl = int(vPart.x + .5), dt = int(vPart.z + .5); vec3 c = vBase.rgb, b = vBind; float near = 1. - smoothstep(.0015, .012, fwidth(b.y) + fwidth(b.x));
  float ang = atan(b.x, b.z);
  if (sl == 9) { // face
    pRough = .62; vec2 q = vec2(abs(b.x), b.y); float front = smoothstep(.045, .062, b.z);
    float cheek = 1. - smoothstep(.0, .024, length((q - vec2(.039, 1.603)) * vec2(1., 1.1))); c = mix(c, c * vec3(1.12, .74, .70), cheek * .55 * front); c = mix(c, c * vec3(1.08, .80, .76), (1. - smoothstep(.004, .017, length(b.xy - vec2(0., 1.609)))) * .5 * step(.09, b.z));
    if (vBase.a > .5) { float bd = smoothstep(1.606, 1.588, b.y + abs(b.x) * -.25) * smoothstep(-.02, .02, b.z); bd *= 1. - .8 * (1. - smoothstep(.007, .012, length((b.xy - vec2(0., 1.5715)) * vec2(.45, 1.)))); c = mix(c, vHairC * 1.05, bd * .86); }
    float socket = 1. - smoothstep(.008, .024, length((q - vec2(.030, 1.6385)) * vec2(.8, 1.25))); c *= 1. - .22 * socket * front;
    float blink = step(.965, fract(uTime * .23 + vSeed * .137)) , ey = length((q - vec2(.0305, 1.6345)) * vec2(.9, 1.45 + blink * 9.)); float aa = fwidth(ey) + .0004;
    float white = 1. - smoothstep(.0125 - aa, .0125 + aa, ey), iris = 1. - smoothstep(.0068 - aa, .0068 + aa, length(q - vec2(.0300, 1.6345))); c = mix(c, vec3(.72, .70, .67), white * front); c = mix(c, vec3(.035, .024, .018), iris * white * front);
    float lid = pLine(q.y - (1.6425 - pow(abs(q.x - .0305) * 9., 2.) * .06), .0014) * step(abs(q.x - .0305), .0145); c = mix(c, vec3(.04, .025, .02), lid * .85 * front);
    float brow = pLine(q.y - (1.6555 + .0035 * smoothstep(.012, .034, q.x) - .004 * smoothstep(.034, .048, q.x)), .0028) * smoothstep(.010, .015, q.x) * (1. - smoothstep(.042, .049, q.x)); c = mix(c, vHairC * .8, brow * .8 * front);
    float mw = .0205, my = 1.5715 + b.x * b.x * 5.; float lips = (1. - smoothstep(.0035, .0062, abs(b.y - my) + max(0., abs(b.x) - mw * .55) * .22)) * (1. - smoothstep(mw * .85, mw, abs(b.x))); c = mix(c, c * vec3(.92, .52, .50), lips * front * .85); c = mix(c, vec3(.10, .03, .03), pLine(b.y - my, .0011) * (1. - smoothstep(mw * .8, mw, abs(b.x))) * front * .7);
    c *= mix(.72, 1., smoothstep(1.51, 1.545, b.y));
  } else if (sl == 0) { pRough = .7; if (b.y > 1.4) c *= mix(.55, .85, smoothstep(1.44, 1.53, b.y)); }
  else if (sl == 1) { pRough = .55; float s = pn(vec2(ang * 34. + pn(vec2(ang * 3., b.y * 14.)) * 3., b.y * 9.)); c *= .72 + .55 * s; c += vHairC * .35 * smoothstep(.55, 1., s) * smoothstep(1.66, 1.72, b.y); }
  else if (sl == 5) { pRough = .42; if (b.y < .016) c *= .35; }
  else if (sl == 6) { pRough = .55; }
  else if (sl == 7) pRough = .5;
  float weave = pn(b.xy * 420.) * .5 + pn(b.zy * 260.) * .5, fold = pn(vec2(ang * 3. + vSeed, b.y * 5.));
  if (dt == 1 || dt == 6) { c *= mix(1., .82 + .36 * weave, near); c *= .90 + .18 * fold; }
  if (dt == 2 || dt == 7) { pRough = .48; float q = fract(b.y / .062 + .12 * sin(ang * 5. + vSeed)), g = abs(q - .5) * 2.; c *= 1. - .42 * smoothstep(.72, 1., g); c *= .92 + .2 * (1. - g) * smoothstep(-.2, .8, vWN.y + .5) ; }
  if (dt == 3) { float r = sin(ang * 46.) * .5 + .5, k = step(1.712, b.y); c *= mix(1., mix(.70, 1.08, r), near) * mix(1., .93, k); if (b.y > 1.668 && b.y < 1.712) c *= .9; if (mod(vSeed, 3.) < 1. && b.y > 1.722 && b.y < 1.742) c = vec3(.72, .68, .6) * mix(1., mix(.75, 1.05, r), near); }
  if (dt == 4) { c *= .86 + .28 * weave; c *= .93 + .16 * fold; if (sl == 3) { c *= 1. + .28 * (1. - smoothstep(.0, .05, abs(b.x) - .06)) * smoothstep(.45, .7, b.y) * step(0., b.z); } }
  if (dt == 5) { float t = b.y < 1.435 ? b.y * 1. : ang * .085, m = mod(vSeed, 4.); vec3 k = m < 1. ? vec3(.62, .57, .48) : m < 2. ? vec3(.02, .025, .04) : c * .45; if (m < 3.) { float s = step(.5, fract(t / .062)), l = step(.86, fract(t / .062 + .3)); c = mix(c, k, m < 1.5 ? s * .85 : max(l, s * .35)); } c *= mix(1., .74 + .4 * (sin((b.x + b.y) * 520.) * .5 + .5), near); if (b.y < 1.2) c *= .86; }
  if (dt >= 6 && dt != 8 && b.z > .02 && b.y < 1.46) { // fastening and pockets
    float dbl = dt == 6 && mod(vSeed, 2.) < 1. ? 1. : 0.; float cx = b.x - (dt == 6 ? .012 + dbl * .035 : 0.); c *= 1. - .55 * pLine(cx, dt == 6 ? .0022 : .0045);
    if (dt == 6) { vec2 q = vec2(dbl > .5 ? abs(b.x) - .042 : b.x + .004, mod(b.y - .02, .115) - .0575); float r = length(q), on = step(.86, b.y) * step(b.y, 1.34); c = mix(c, vBase.r + vBase.g > .35 ? vec3(.05, .03, .02) : vec3(.012), (1. - smoothstep(.0085, .0115, r)) * on * .9); }
    float py = dt == 6 ? .985 : dt == 7 ? .985 : .93; float pk = pLine(b.y - py - (abs(b.x) - .1) * -.45, .0028) * smoothstep(.066, .072, abs(b.x)) * (1. - smoothstep(.142, .148, abs(b.x))); c *= 1. - .55 * pk;
  }
  if (dt == 9) { pRough = .6; c *= .93 + .14 * fold; if (sl == 2 && abs(b.y - 1.205) < .011 && mod(vSeed, 5.) < 1.) c = vec3(.62, .64, .66); }
  if (dt == 8) { pRough = .4; if (mod(vSeed, 4.) < 1.) c = mix(c, vec3(.6, .57, .5), .8 * step(.5, fract(atan(vBind.x + 2., vBind.z) * 4.))); }
  if (sl == 3 || sl == 5) c *= mix(1., .55, smoothstep(.55, .86, b.y)); // shade under the coat
  if (sl == 2 && b.y > .4 && b.y < 1.35) c *= mix(1., .80, smoothstep(.10, .16, abs(b.x)) * smoothstep(1.02, 1.3, b.y) * (1. - smoothstep(.0, .09, abs(b.z))));
  c = mix(c, c * .72, uWet * .5 * smoothstep(.1, .8, vWN.y)); float sn = uSnow * smoothstep(.45, .85, vWN.y) * smoothstep(1.35, 1.5, b.y) * step(.5, abs(float(sl) - 9.)) * smoothstep(.25, .6, pn(b.xz * 60. + vSeed)); c = mix(c, vec3(.82, .86, .9), sn * .85);
  return c;
}`;
/** `depth` builds the shadow variant. */
export function patch(mat, uniforms, bones, depth) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uBones: { value: bones.tex }, uBonesSize: { value: new THREE.Vector2(bones.width, bones.height) }, uUmbr: { value: UMBR }, uNight: uniforms.uNight, uSnow: uniforms.uSnow, uWet: uniforms.uWet, uTime: uniforms.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vHead}\n${depth ? '' : vVary + '\nuniform float uUmbr[7];'}`).replace('#include <begin_vertex>', depth ? 'pSkin(); vec3 transformed = pPos;' : 'vec3 transformed = pPos;');
    if (!depth) {
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `pSkin(); vec3 objectNormal = pNor;\n${vPaint}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${fPaint}`)
        .replace('#include <color_fragment>', `if (vMisc.y < .995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > vMisc.y) discard;\n diffuseColor.rgb = pPaint();`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
        // lamps are not real lights: warm fill from above, scaled by how close a lamp is
        .replace('#include <emissivemap_fragment>', `{ vec3 wn = normalize(vWN); totalEmissiveRadiance += diffuseColor.rgb * uNight * vMisc.x * (vec3(1., .66, .36) * (.07 + .68 * pow(clamp(wn.y * .6 + .42, 0., 1.), 1.5)) + vec3(.05, .07, .12)); if (vPart.x == 11.) totalEmissiveRadiance += vec3(.35, .5, .8) * (.5 + uNight); if (vPart.x == 9.) totalEmissiveRadiance += diffuseColor.rgb * uNight * .06; }`);
    }
  };
  mat.customProgramCacheKey = () => 'people' + (depth ? 'D' : 'M'); return mat;
}
export function boneTexture(baked) {
  const h = new Uint16Array(baked.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(baked.data[i]);
  const t = new THREE.DataTexture(h, baked.width, baked.height, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return { tex: t, width: baked.width, height: baked.height };
}
