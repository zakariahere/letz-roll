// One animated, instanced material for every animal: pose blend, wing beat, gait, head turns, and coats painted by kind.
import * as THREE from 'three';

export const F = 16; // floats per animal: pos yaw | open phase flap walk | pitch roll headPitch headYaw | seed light scale tail
const vHead = /* glsl */`
attribute vec3 aOpen, aOpenN; attribute vec4 aInfo, aPiv, iA, iB, iC, iD;
uniform float uTime;
vec3 wP, wN;
void wRx(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.yz = vec2(c * v.y - s * v.z, s * v.y + c * v.z); } // positive a: nose down
void wRy(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xz = vec2(c * v.x + s * v.z, c * v.z - s * v.x); }
void wRz(inout vec3 v, float a) { float c = cos(a), s = sin(a); v.xy = vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
void wPose() {
  float open = iB.x, bone = floor(aInfo.w), w = fract(aInfo.w), kind = floor(aInfo.x / 16.); bool quad = kind > 4.5;
  vec3 p = mix(position, aOpen, open), n = normalize(mix(normal, aOpenN, open) + vec3(0., 1e-5, 0.)); vec2 pv = mix(aPiv.xy, aPiv.zw, open);
  if (bone == 1.) {
    vec3 c = vec3(0., pv); p -= c; float a = iC.z * w, b = iC.w * w; wRx(p, a); wRx(n, a); wRy(p, b); wRy(n, b); p += c;
    if (!quad) { float f = fract(iB.y * .3183); p.z += (1. - open) * iB.w * w * (f < .3 ? f / .3 - .5 : .5 - (f - .3) / .7) * .11 * p.y; } // the head jerks forward, then holds still while the body catches up
  } else if (bone >= 2. && bone <= 5.) {
    float ph = quad ? (bone == 2. ? 0. : bone == 3. ? 3.14 : bone == 4. ? 3.9 : .76) : (bone == 2. ? 0. : 3.14); if (kind > 5.5) ph = bone < 3.5 ? 0. : 3.0;
    float s = sin(iB.y + ph), a = s * iB.w * (quad ? .55 : .62) * (quad ? 1. - open : 1. - open); vec3 c = vec3(0., pv); p -= c; wRx(p, a); wRx(n, a); p += c; p.y += max(0., cos(iB.y + ph)) * iB.w * w * .02 * (1. - open);
  } else if (bone == 6. && open > .001) {
    float side = position.x < 0. ? -1. : 1., d = max(0., abs(p.x) - aPiv.w), span = w, a = (iB.z * sin(iB.y) + .10 + .10 * (1. - iB.z)) * open, b = (iB.z * .8 * sin(iB.y - 1.0) - .10) * open, j = span > .001 ? d * min(1., .4 / span) : 0., o = d - j, y = p.y - aPiv.z;
    p.x = side * (aPiv.w + min(abs(p.x), aPiv.w) * 0. + cos(a) * j + cos(a + b) * o - sin(a) * y * min(1., span * 6.)); if (d <= 0.) p.x = mix(position.x, aOpen.x, open); p.y = aPiv.z + sin(a) * j + sin(a + b) * o + y; p.z += -.10 * d * cos(iB.y) * iB.z; wRz(n, side * (span > .4 ? a + b : a)); 
  } else if (bone == 7.) {
    if (quad) { float a = iD.w * w * w; p.x += (kind > 5.5 ? .03 : .09) * sin(a * 1.6 + uTime * 1.3 * step(.01, abs(iD.w))) * w * w * step(.01, abs(iD.w)); p.y += kind > 5.5 ? .012 * w * sin(iB.y * 1.) * iB.w : 0.; }
    else { vec3 c = vec3(0., pv); p -= c; p.x *= 1. + iD.w * w; wRx(p, -.18 * iD.w * w); p += c; }
  }
  if (kind > 5.5) { float h = iB.w * (1. - open); p.y += h * max(0., sin(iB.y)) * .055; float a = h * cos(iB.y) * -.28; wRx(p, a); wRx(n, a); }
  wRz(p, iC.y); wRz(n, iC.y); wRx(p, iC.x); wRx(n, iC.x); wRy(p, iA.w); wRy(n, iA.w);
  wP = p * iD.z + iA.xyz; wN = n;
}`;
const fHead = /* glsl */`
uniform float uNight, uSnow, uTime; varying vec4 vI; varying vec3 vWN; flat varying vec3 vS;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + 1.), f.x), f.y); }
float wb(float a, float b, float x) { float f = fwidth(x) + .001; return smoothstep(a - f, a + f, x) * (1. - smoothstep(b - f, b + f, x)); }
float wRough = .8; vec3 wGlow = vec3(0.);
vec3 wPaint() {
  float id = floor(vI.x + .5), kind = floor(id / 16.), part = id - kind * 16., u = vI.y, v = vI.z, s = vS.x, r1 = fract(s * 7.31), r2 = fract(s * 3.77); vec3 c = vec3(.5);
  float eyeD = length(vec2((u - 7.45) * .8, (v - .47) * 3.6)), feather = wn(vec2(u * 26., v * 14.));
  if (kind < .5) { // feral pigeons: blue bar, checkered, dark, red, and a rare white one
    vec3 base = r1 < .5 ? vec3(.27, .31, .37) : r1 < .72 ? vec3(.21, .24, .29) : r1 < .86 ? vec3(.075, .08, .095) : r1 < .95 ? vec3(.30, .14, .095) : vec3(.56, .555, .54), dark = r1 > .86 && r1 < .95 ? vec3(.22, .07, .05) : vec3(.045, .05, .06); float white = step(.95, r1);
    c = base * (.92 + .16 * feather);
    if (part < .5) { float nk = smoothstep(3.7, 4.6, u) * (1. - smoothstep(6.2, 6.8, u)); float sh = .5 + .5 * sin(u * 3.5 + vWN.x * 5. + vWN.y * 4.); c = mix(c, mix(vec3(.03, .19, .13), vec3(.20, .06, .20), sh) , nk * (1. - white * .8)); wRough = mix(.8, .38, nk); c = mix(c, base * .62, smoothstep(6.2, 6.8, u) * (1. - white)); c = mix(c, vec3(.62), (1. - smoothstep(1.2, 1.9, u)) * step(v, .45) * .6 * (1. - white));
      c = mix(c, vec3(.55, .13, .02), 1. - smoothstep(.22, .30, eyeD)); c = mix(c, vec3(.01), 1. - smoothstep(.10, .15, eyeD)); }
    else if (part < 1.5) { float bar = max(wb(.62, .74, v + u * .10), wb(.84, .97, v + u * .06)) * step(u, .72); if (r1 >= .5 && r1 < .72) bar = max(bar, step(.5, wn(vec2(u * 22., v * 9.))) * step(u, .7)); c = mix(c * 1.12, dark, bar * (1. - white)); c = mix(c, dark, smoothstep(.72, .92, u) * .85 * (1. - white)); c *= .86 + .14 * smoothstep(.0, .25, abs(fract(v * 5.) - .5)); if (r2 > .8) c = mix(c, vec3(.7), step(.78, u)); }
    else if (part < 2.5) { c = mix(c, dark, wb(.72, .93, u) * (1. - white)); }
    else if (part < 3.5) c = u < .4 ? vec3(.5, .48, .45) : vec3(.05); else c = vec3(.42, .10, .09);
  } else if (kind < 1.5) { // mallards
    bool drake = r2 < .55; float mott = wn(vec2(u * 9., v * 18.)) * .6 + wn(vec2(u * 24., v * 40.)) * .4;
    if (part < .5) { if (drake) { c = vec3(.40, .385, .36) * (.9 + .2 * mott); c = mix(c, vec3(.115, .045, .025), smoothstep(3.55, 3.85, u)); c = mix(c, vec3(.75), wb(5.35, 5.62, u)); float hd = smoothstep(5.6, 5.66, u); c = mix(c, mix(vec3(.008, .10, .045), vec3(.02, .055, .12), .5 + .5 * sin(vWN.x * 3. + vWN.y * 3.)), hd); wRough = mix(.75, .30, hd); c = mix(c, vec3(.02), 1. - smoothstep(1.0, 1.35, u)); }
      else { c = mix(vec3(.085, .05, .026), vec3(.33, .22, .125), smoothstep(.35, .7, mott)); c = mix(c, vec3(.30, .21, .13), smoothstep(5.4, 6., u) * .7); c = mix(c, vec3(.05, .032, .02), wb(.40, .52, v) * smoothstep(6.6, 7., u)); c = mix(c, vec3(.05, .035, .02), (1. - smoothstep(.06, .22, v)) * smoothstep(6., 6.6, u)); }
      c = mix(c, vec3(.01), 1. - smoothstep(.16, .22, eyeD)); }
    else if (part < 1.5) { c = drake ? mix(vec3(.30, .28, .26), vec3(.13, .10, .08), u) : mix(vec3(.09, .055, .03), vec3(.30, .20, .12), smoothstep(.35, .65, mott)); float sk = step(.80, v); c = mix(c, vec3(.018, .035, .15), wb(.42, .62, u) * sk); c = mix(c, vec3(.55), (wb(.395, .42, u) + wb(.62, .645, u)) * sk); }
    else if (part < 2.5) c = drake ? mix(vec3(.02), vec3(.6), wb(.0, .22, abs(v - .5) * -1. + .5)) : vec3(.36, .26, .16);
    else c = drake ? vec3(.50, .46, .06) : vec3(.42, .18, .04);
  } else if (kind < 2.5) { // mute swans, sometimes a grey-brown youngster
    float cyg = step(.82, r1); c = mix(vec3(.68, .67, .645), vec3(.30, .255, .21), cyg * .9) * (.95 + .07 * feather); c = mix(c, vec3(.74, .66, .50), smoothstep(6., 9., u) * .3 * (1. - step(.5, part)));
    if (part < .5) { c = mix(c, vec3(.015), smoothstep(10.45, 10.6, u + (.5 - abs(v - .5)) * .9)); c = mix(c, vec3(.01), 1. - smoothstep(.12, .18, length(vec2((u - 9.75) * .7, (v - .46) * 3.6)))); }
    else if (part < 1.5) c *= .84 + .16 * smoothstep(.0, .3, abs(fract(v * 5. + u * 2.) - .5)); else if (part > 2.5) { c = u < .25 || v < .12 ? vec3(.015) : u > 1.85 ? vec3(.03) : mix(vec3(.72, .20, .03), vec3(.18, .16, .15), cyg); wRough = .45; }
  } else if (kind < 3.5) { // carrion crows and grey-naped jackdaws (scale tells them apart)
    float jack = step(vS.z, .85); c = vec3(.016, .017, .021) * (.8 + .5 * feather); wRough = .42;
    if (part < .5) { c = mix(c, vec3(.17, .175, .185), jack * smoothstep(4.6, 5.3, u) * (1. - smoothstep(6.9, 7.3, u + (.5 - v) * .9))); float e = 1. - smoothstep(.16, .24, eyeD); c = mix(c, mix(vec3(.03), vec3(.62, .66, .66), jack), e); c = mix(c, vec3(.005), 1. - smoothstep(.07, .11, eyeD)); }
    else if (part < 1.5) c = mix(c, vec3(.028, .032, .046), 1. - smoothstep(.0, .05, abs(fract(v * 5.) - .5)));
  } else if (kind < 4.5) { // kestrel
    vec3 rufous = vec3(.40, .16, .065), cream = vec3(.62, .48, .31); float spot = smoothstep(.56, .66, wn(vec2(u * 7., v * 13.)));
    if (part < .5) { c = mix(cream, rufous, 1. - smoothstep(.40, .55, v)); c = mix(c, vec3(.05, .03, .02), spot * .7); c = mix(c, vec3(.27, .29, .33), smoothstep(5.2, 5.8, u) * step(v, .55)); c = mix(c, vec3(.03), 1. - smoothstep(.2, .27, eyeD)); c = mix(c, vec3(.05), wb(7.3, 7.7, u) * smoothstep(.5, .56, v) * step(v, .75)); }
    else if (part < 1.5) { c = gl_FrontFacing ? mix(rufous, vec3(.05, .04, .035), smoothstep(.46, .56, u)) : cream; if (gl_FrontFacing) c = mix(c, vec3(.05, .03, .02), spot * step(u, .5)); else c = mix(c, vec3(.16, .11, .08), step(.5, fract(v * 4. + u)) * .45 + smoothstep(.85, 1., u) * .4); }
    else if (part < 2.5) { c = vec3(.33, .35, .39); c = mix(c, vec3(.02), wb(.74, .92, u)); c = mix(c, vec3(.7), smoothstep(.92, .95, u)); } else c = u < .3 ? vec3(.55, .40, .05) : vec3(.10, .12, .15);
  } else if (kind < 5.5) { // cats
    float t = r1 * 5.; vec3 a = t < 1.6 ? vec3(.20, .155, .11) : t < 2.5 ? vec3(.015, .014, .015) : t < 3.5 ? vec3(.44, .20, .07) : t < 4.2 ? vec3(.17, .18, .20) : vec3(.52, .49, .44); float str = smoothstep(.35, .85, sin(u * 13. + wn(vec2(u * 2.2, v * 5. + s * 9.)) * 5.5 + v * 1.5) * .5 + .5) * (.55 + .45 * wn(vec2(u * 6., v * 11.))) * (1. - smoothstep(.55, .85, v)) * (u > 7.6 && part < .5 ? .45 : 1.), tab = t < 1.6 ? .62 : t < 2.5 ? .0 : t < 3.5 ? .5 : .12;
    c = a * (.88 + .24 * wn(vec2(u * 30., v * 50.))); c *= 1. - tab * str; bool wht = r2 > .4;
    if (part < .5) { if (wht) c = mix(c, vec3(.68, .65, .60), smoothstep(.62, .74, v + wn(vec2(u * 2., s * 9.)) * .2) * smoothstep(2., 3.4, u)); if (wht) c = mix(c, vec3(.68, .65, .60), smoothstep(8.4, 8.8, u) * smoothstep(.30, .42, v));
      float e = length(vec2((u - 8.52) * .80, (v - .345) * 4.4)); vec3 iris = r2 < .5 ? vec3(.42, .45, .05) : vec3(.55, .30, .03); c = mix(c, vec3(.01), 1. - smoothstep(.22, .27, e)); c = mix(c, iris, 1. - smoothstep(.16, .20, e)); c = mix(c, vec3(.0), 1. - smoothstep(.05, .08, abs(v - .345) * 3.2 + abs(u - 8.52) * .16)); wGlow = vec3(.45, .75, .25) * (1. - smoothstep(.12, .2, e)) * uNight * .9; c = mix(c, vec3(.42, .16, .14), smoothstep(10.7, 10.9, u)); }
    else if (part < 2.5) { c *= 1. - .7 * tab * step(.5, fract(u * .8)); if (wht && r1 > .5) c = mix(c, vec3(.66, .63, .58), smoothstep(6.6, 7.2, u)); } else if (part < 4.5) { if (wht) c = mix(c, vec3(.68, .65, .60), smoothstep(2., 2.8, u)); else c *= 1. - tab * .6 * step(.6, fract(u * 1.6)); } else c = gl_FrontFacing && vWN.y > -2. ? mix(vec3(.34, .19, .16), a, .45) : a;
  } else { // red squirrel
    c = vec3(.30, .105, .035) * (.8 + .4 * wn(vec2(u * 20., v * 40.))); if (part < .5) { c = mix(c, vec3(.68, .62, .52), smoothstep(.62, .76, v) * (1. - smoothstep(6.4, 7., u))); c = mix(c, vec3(.01), 1. - smoothstep(.2, .3, length(vec2((u - 6.5) * .9, (v - .42) * 4.)))); } else if (part < 2.5) c = mix(c * .85, vec3(.42, .17, .06), wn(vec2(u * 9., v * 30.))); else c *= .72;
  }
  return c;
}`;
export function creatureMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .8 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNight: U.uNight, uSnow: U.uSnow });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vHead}\nvarying vec4 vI; varying vec3 vWN; flat varying vec3 vS;`).replace('#include <beginnormal_vertex>', 'wPose(); vec3 objectNormal = wN; vI = aInfo; vWN = wN; vS = iD.xyz;').replace('#include <begin_vertex>', 'vec3 transformed = wP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${fHead}`).replace('#include <color_fragment>', `
{ float id = floor(vI.x + .5), kind = floor(id / 16.), part = id - kind * 16.; if (part == 1. && vI.y > .76 && (kind == 3. || kind == 4.)) { float k = fract(vI.z * 4. + .1), w = (vI.y - .76) * (kind == 3. ? 1.7 : .6); if (abs(k - .5) < w * .5) discard; } } // fingered wing tips
diffuseColor.rgb = wPaint();`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += wGlow + diffuseColor.rgb * uNight * vS.y * vec3(1., .66, .36) * (.18 + .82 * clamp(normalize(vWN).y * .55 + .5, 0., 1.));');
  };
  m.customProgramCacheKey = () => 'wildlife'; return m;
}
export function creatureDepth(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${vHead}`).replace('#include <begin_vertex>', 'wPose(); vec3 transformed = wP;'); };
  m.customProgramCacheKey = () => 'wildlifeD'; return m;
}
/** A pool of up to `cap` animals of one shape, drawn with one call. */
export function pool(model, cap, mat, depth, name) {
  const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(cap * F), buf = new THREE.InstancedInterleavedBuffer(a, F, 1); buf.setUsage(THREE.DynamicDrawUsage);
  for (const [k, n] of [['position', 3], ['normal', 3], ['aOpen', 3], ['aOpenN', 3], ['aInfo', 4], ['aPiv', 4]]) g.setAttribute(k, new THREE.BufferAttribute(model[k], n)); g.setIndex(new THREE.BufferAttribute(model.index, 1));
  ['iA', 'iB', 'iC', 'iD'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
  const m = new THREE.Mesh(g, mat); m.name = 'wildlife:' + name; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.receiveShadow = true; if (depth) { m.castShadow = true; m.customDepthMaterial = depth; }
  const p = { mesh: m, a, n: 0, cap, tris: model.tris, begin() { p.n = 0; }, end() { m.visible = p.n > 0; g.instanceCount = p.n; if (p.n) { buf.clearUpdateRanges(); buf.addUpdateRange(0, p.n * F); buf.needsUpdate = true; } } };
  return p;
}
