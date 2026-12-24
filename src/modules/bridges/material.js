// One material for every bridge: a texture array (albedo + height), painted road markings, floodlight glow, wet and snow.
import * as THREE from 'three';
const N = 512, SIZE = [4, 3, 2.4, 1.6, 4.8, 6, 2.4, 1.6]; // metres per tile, per layer (see L in kit.js)

function textures() {
  const D = new Uint8Array(N * N * 4 * 8), R = new Float32Array(N * N); let s = 1234567; const rnd = () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s >>> 8 & 0xffff) / 65535); for (let i = 0; i < R.length; i++) R[i] = rnd();
  const lat = (x, y, c) => { const u = x * c / N, v = y * c / N, i = u | 0, j = v | 0, a = u - i, b = v - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b), h = (p, q) => R[(q % c) * 97 * 512 % 262144 + (p % c) * 31 & 262143]; return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g; };
  const big = new Float32Array(N * N), small = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { big[y * N + x] = lat(x, y, 4) * .5 + lat(x, y, 9) * .3 + lat(x, y, 21) * .2; small[y * N + x] = lat(x, y, 64); }
  const cell = (a, b) => R[(a * 73 + b * 1931 + 17) & 262143];
  const put = (l, f) => { let o = l * N * N * 4; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) { const i = y * N + x, q = f(x, y, R[i], big[i], small[i]); D[o] = Math.min(255, q[0] * 200); D[o + 1] = Math.min(255, q[1] * 200); D[o + 2] = Math.min(255, q[2] * 200); D[o + 3] = Math.max(0, Math.min(255, q[3] * 255)); } };
  const grey = (v, h) => [v, v, v, h];
  /** Coursed blocks: rows x (columns varying per row), joint width in px. */
  const blocks = (rows, cols, joint, vary, tone) => (x, y, r, b, m) => { const ch = N / rows, j = y / ch | 0, w = N / cols, off = (j & 1) * w * .5 + (cell(j, 3) - .5) * w * .3, X = (x + off + N) % N, k = X / w | 0, fx = X - k * w, fy = y - j * ch, e = Math.min(fx, w - fx, fy, ch - fy), in_ = Math.min(1, e / joint), t = 1 + (cell(j, k + 11) - .5) * vary, warm = (cell(k, j + 40) - .5) * tone; const v = t * (.66 + .34 * in_) * (.88 + b * .16 + m * .05 + r * .05); return [v * (1 + warm), v, v * (1 - warm), in_ * .6 + cell(j, k + 11) * .15 + m * .12 + r * .08]; };
  put(0, (x, y, r, b, m) => grey(.94 + b * .08 + r * .02, .5 + m * .03));
  put(1, (x, y, r, b, m) => { const v = .8 + (r > .86 ? .42 : r < .1 ? -.25 : 0) + b * .18 + m * .08; return grey(v, .4 + r * .35); });
  put(2, blocks(6, 4, 4, .16, .03)); put(3, blocks(14, 10, 7, .32, .06)); put(4, blocks(10, 5, 4, .34, .12));
  put(5, (x, y, r, b, m) => { const jx = x % 256, jy = y % 256, j = Math.min(jx, 256 - jx, jy, 256 - jy) < 2 ? .82 : 1, streak = lat(x, 7, 90) * .1; return grey((.86 + b * .16 + r * .04 - streak + m * .03) * j, .5 * j + m * .08); });
  put(6, (x, y, r, b, m) => { const w = N / 16, k = x / w | 0, e = Math.min(x - k * w, w - x + k * w), g = lat(x * 3 % N, (y / 6 | 0) + k * 60, 80); return grey((.74 + cell(k, 9) * .28 + g * .16) * Math.min(1, .45 + e / 4), Math.min(1, e / 4) * .6 + g * .1); });
  put(7, (x, y, r, b, m) => { const c = 21, i = x * c / N | 0, j = y * c / N | 0, fx = x * c / N - i - .5 + (cell(i, j) - .5) * .4, fy = y * c / N - j - .5 + (cell(j, i + 5) - .5) * .4, d = Math.max(0, 1 - (fx * fx + fy * fy) * 3.6); return grey((.5 + cell(i, j + 77) * .4 + r * .08) * (.45 + d * .75), d); });
  const t = new THREE.DataArrayTexture(D, N, N, 8); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export function bridgeMaterial(ctx) {
  const m = new THREE.MeshStandardMaterial({ roughness: .88, metalness: 0 }), U = ctx.uniforms, tex = { value: textures() };
  m.customProgramCacheKey = () => 'bridges'; m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uBTex: tex, uNight: U.uNight, uWet: U.uWet, uSnow: U.uSnow });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 aUv; attribute vec4 aCol, aMat; varying vec2 vBUv; varying vec4 vCol; varying vec4 vMat; varying vec3 vWN, vWP;`).replace('#include <begin_vertex>', `#include <begin_vertex>
vBUv = aUv; vCol = aCol; vMat = floor(aMat * 255. + .5);
#ifdef USE_INSTANCING
vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vWP = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vCol.rgb = aCol.rgb * instanceColorB;
#else
vWN = normalize(mat3(modelMatrix) * normal); vWP = (modelMatrix * vec4(position, 1.)).xyz;
#endif`).replace('void main() {', `#ifdef USE_INSTANCING
attribute vec3 instanceColorB;
#endif
void main() {`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray uBTex; uniform float uNight, uWet, uSnow; varying vec2 vBUv; varying vec4 vCol; varying vec4 vMat; varying vec3 vWN, vWP; float gH, gPaint, gUp;
float bAA; float bLine(float d, float w) { float a = max(bAA, .002); return 1. - smoothstep(w - a, w + a, abs(d)); }`)
      .replace('#include <color_fragment>', `
int lay = int(vMat.x + .5); float sc = ${SIZE.map((s, i) => `lay == ${i} ? ${s.toFixed(1)} : `).join('')}4.;
vec4 bt = texture(uBTex, vec3(vBUv / sc, float(lay))); float big = texture(uBTex, vec3((vWP.xz + vWP.y * .7) / 37., 0.)).r; vec3 bc = vCol.rgb * bt.rgb * 1.28 * (.72 + big * .38);
gH = bt.a; gPaint = 0.; float track = 0.; gUp = smoothstep(.55, .95, vWN.y);
if (lay == 4) bc *= 1. - .22 * smoothstep(.45, .8, texture(uBTex, vec3(vec2(vBUv.x / 9., vWP.y / 60.), 0.)).r * .8) * step(vWN.y, .5);
int rt = int(vMat.y + .5); bAA = fwidth(vBUv.x); if (rt > 0) { float hw = vMat.z / 10., x = vBUv.x, v = vBUv.y, ln = vMat.w; 
  if (rt == 3) gPaint = bLine(x, .05) * step(fract(v / 3.), .5);
  else { gPaint = bLine(abs(x) - hw + .28, .06); float lw = 2. * hw / ln, k = floor(x / lw + ln * .5 + .5), at = (k - ln * .5) * lw; float inner = step(.5, k) * step(k, ln - .5), dash = step(fract(v / 6.), .5);
    if (rt == 1 && ln < 1.5) { inner = 1.; at = 0.; } gPaint = max(gPaint, inner * dash * bLine(x - at, .06));
    float wheel = smoothstep(.55, .0, abs(abs(x - (floor(x / lw + ln * .5) + .5 - ln * .5) * lw) - .8)); bc *= 1. - .1 * wheel; track = wheel * (.6 + .6 * big); }
  gPaint *= .55 + .45 * smoothstep(.3, .6, bt.a + .25); bc = mix(bc, vec3(.78), gPaint * .85); }
float wetUp = uWet * mix(.45, 1., gUp); bc *= 1. - .38 * wetUp;
float sn = uSnow * smoothstep(.45, .8, vWN.y) * (rt > 0 ? (.75 + .2 * big) * (1. - .85 * min(track, 1.)) : .95); bc = mix(bc, vec3(.86, .9, .95), clamp(sn * (1.15 - gH * .3), 0., 1.));
diffuseColor.rgb = bc;`)
      // the shared sky fog hides the map edge; the terrain carries on there, so the bridges near it must too
      .replace('#include <fog_fragment>', () => THREE.ShaderChunk.fog_fragment.replace('vFogRay, cameraPosition,', 'vFogRay, vec3(-vFogRay.x, cameraPosition.y, -vFogRay.z),'))
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(lay == 0 ? .55 : .9, .16 + .25 * gH, wetUp * .8); roughnessFactor = mix(roughnessFactor, .95, sn);`)
      .replace('#include <normal_fragment_maps>', `{ vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float fade = 1. - smoothstep(.02, .16, max(length(fwidth(vBUv)), 0.)); float amp = (lay == 0 ? .0 : lay == 1 ? .004 : .014) * fade; float hx = dFdx(gH) * amp, hy = dFdy(gH) * amp; vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1); if (abs(det) > 1e-9) normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); }`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .78, .5) * vCol.a * vCol.a * uNight * 1.05;`);
  };
  return m;
}
