// Shaders: real tree meshes (near, mid, undergrowth), their shadow pass, and far impostors. All share wind, snow and dithered LOD fades.
import * as THREE from 'three';
const IGN = `float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;
// Each tree carries its own colour, packed as three bytes (128 = 1.0). Undergrowth passes a plain 0..1 seed instead.
const UNPACK = `vec3 unpackTint(float w){ return w < 1. ? mix(vec3(.74,.79,.8), vec3(.98,.99,.9), w) : mod(floor(w / vec3(1., 256., 65536.)), 256.) / 128.; }`;
const PARS = `
attribute vec4 iPos; attribute vec4 iDat; attribute vec3 aMisc; attribute vec2 aUv;
uniform vec3 uCam; uniform vec4 uR; uniform float uTime, uWind;
varying vec2 vTuv; varying vec4 vTree; varying vec3 vInfo; varying vec3 vTint;
${UNPACK}
vec3 treeP(vec3 p, out float fade){
  float ivy = mod(iDat.z, 2.), town = step(1.5, iDat.z), c = cos(iDat.x), s = sin(iDat.x), sc = iPos.w;
  float d = distance(uCam, iPos.xyz + vec3(0., 3., 0.));
  #if TREE_LOD == 0
    fade = clamp((uR.x - d) / uR.z * 2., 0., 1.); if (fade <= 0.) sc = 0.; // the next model is fully there before this one thins out, so nothing turns see-through
  #elif TREE_LOD == 1
    fade = min(clamp((uR.y - d) / uR.w * 2., 0., 1.), clamp((d - uR.x + uR.z) / uR.z * 2., 0., 1.)); if (fade <= 0.) sc = 0.;
  #else
    fade = 1.; sc *= smoothstep(uR.x, uR.x * .72, distance(uCam.xz, iPos.xz));
  #endif
  if (aMisc.y > .5 && ivy < .5) sc = 0.;
  vec3 q = vec3(p.x * iDat.y, p.y, p.z * iDat.y) * sc; q = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c);
  float ph = iPos.x * .043 + iPos.z * .031, gust = .55 + .45 * sin(uTime * .37 + ph * .6), w = uWind * gust;
  #if TREE_LOD == 2
    float k = p.y * p.y * .16 * sc; q.xz += k * w * vec2(sin(uTime * 2.3 + iPos.x * 1.7), cos(uTime * 1.9 + iPos.z * 1.3)) ;
  #else
    float k = max(q.y - 1.5, 0.); k = k * k * .0011; q.xz += k * w * vec2(.55 + .5 * sin(uTime * 1.05 + ph * 6.), .5 * cos(uTime * .83 + ph * 5.));
    float f = aMisc.x * w * sc; q += f * .16 * vec3(sin(uTime * 3.1 + p.x * 2.3 + p.y * 1.7 + ph), .55 * sin(uTime * 3.7 + p.z * 2.9 + ph), cos(uTime * 2.7 + p.z * 2.1 + p.y));
  #endif
  vInfo = vec3(q.y, town, aMisc.z); vTree.yz = vec2(0., aMisc.x); vTint = aMisc.y > .5 ? vec3(.85, .68, .9) : unpackTint(iDat.w); vTint = mix(vTint, vec3(dot(vTint, vec3(.333))), aMisc.z * .75); // bark keeps its own hue
  return iPos.xyz + q;
}`;
const FPARS = `uniform sampler2D uAtlas; uniform vec4 uR; uniform float uSnow, uNight, uWet; varying vec2 vTuv; varying vec4 vTree; varying vec3 vInfo; varying vec3 vTint; ${IGN}`;
// The sky's fog hides the world edge; like the terrain, trees keep only haze and mist so they never stand out white against the hills.
const EDGE_FOG = () => THREE.ShaderChunk.fog_fragment.replace('vFogRay, cameraPosition,', 'vFogRay, vec3(-vFogRay.x, cameraPosition.y, -vFogRay.z),');
const TINT = `diffuseColor.rgb *= vTint * (1. - uWet * .22);`;
const GLOW = `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .62, .3) * uNight * vInfo.y * .2 * exp(-(vInfo.x - 4.) * (vInfo.x - 4.) * .0576);`;

// Alpha drives MSAA coverage directly (4 samples plus a little dither), so distant twigs thin out into haze instead of breaking into dots.
const ALPHA = `{ vec2 px = fwidth(vTuv) * vec2(textureSize(uAtlas, 0)); float lv = log2(max(max(px.x, px.y), 1e-6)), sharp = clamp((diffuseColor.a - .5) / max(fwidth(diffuseColor.a), .001) + .5, 0., 1.), soft = diffuseColor.a * GAIN; if (vInfo.z < .5) { diffuseColor.a = mix(sharp, soft, clamp(lv, 0., 1.)); diffuseColor.a = clamp(diffuseColor.a + (ign(gl_FragCoord.xy + 17.) - .5) * .14 * step(diffuseColor.a, .99), 0., 1.); } diffuseColor.a *= FADE; if (diffuseColor.a < .125) discard; }`;

export function makeMaterials(ctx, atlas) {
  const U = { ...ctx.uniforms, uAtlas: { value: atlas }, uCam: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector4(40, 140, 7, 16) }, uUnder: { value: new THREE.Vector4(40, 0, 0, 0) } };
  const mesh = lod => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: .01, alphaToCoverage: true });
    m.defines = { TREE_LOD: lod };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); if (lod === 2) s.uniforms.uR = U.uUnder;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <beginnormal_vertex>', `float nc = cos(iDat.x), ns = sin(iDat.x); vec3 objectNormal = vec3(normal.x * nc + normal.z * ns, normal.y, -normal.x * ns + normal.z * nc);`)
        .replace('#include <begin_vertex>', `vTuv = aUv; float fd; vec3 transformed = treeP(position, fd); vTree.x = fd; vTree.w = objectNormal.y;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS)
        .replace('#include <map_fragment>', `
          vec4 tx = texture2D(uAtlas, vTuv); diffuseColor *= tx; if (vInfo.z > .5) diffuseColor.a = 1.;`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n ${TINT}
          { float up = vInfo.z > .5 ? smoothstep(.25, .8, vTree.w) : smoothstep(-.35, .75, vTree.w) * (.35 + .65 * smoothstep(.02, .16, tx.g)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.96), clamp(uSnow * up * (vInfo.z > .5 ? .85 : tx.a < .97 ? .5 : .68), 0., 1.)); }`)
        .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
        .replace('#include <fog_fragment>', EDGE_FOG()).replace('#include <emissivemap_fragment>', GLOW).replace('#include <alphatest_fragment>', ALPHA.replace('GAIN', ['1.5', '2.1', '1.3'][lod]).replace('FADE', `${lod < 2 ? 'vTree.x * ' : ''}(vInfo.z > .5 ? 1. : smoothstep(.3, .9, vViewPosition.z))`));
    };
    m.customProgramCacheKey = () => 'lr-tree-' + lod; return m;
  };
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: .5 }); depth.defines = { TREE_LOD: 0 };
  depth.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <begin_vertex>', 'vTuv = aUv; float fd; vec3 transformed = treeP(position, fd); vTree.x = fd;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS).replace('#include <map_fragment>', 'if (ign(gl_FragCoord.xy) >= vTree.x) discard; if (vInfo.z < .5 && texture2D(uAtlas, vTuv).a < .12 + .5 * ign(gl_FragCoord.yx + 3.)) discard;');
  };
  depth.customProgramCacheKey = () => 'lr-tree-depth';
  return { U, near: mesh(0), mid: mesh(1), under: mesh(2), depth };
}

/** Far trees: one camera-facing quad each, showing a baked picture picked by view azimuth (4) and elevation (4). */
export function makeFar(ctx, U, imp) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: .01, alphaToCoverage: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uImp: { value: imp.texture }, uFrame: { value: imp.frames } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iPos, iDat; attribute float iSp; uniform vec4 uFrame[${imp.cols}]; uniform vec3 uCam; uniform vec4 uR; varying vec2 vQ; varying vec4 vTree; varying vec3 vInfo; varying vec3 vSel; varying vec3 vTint;
      ${UNPACK}
      vec3 fN;
      vec3 farP(){
        vec4 F = uFrame[int(iSp + .5)]; float sc = iPos.w; vec3 c = iPos.xyz + vec3(0., F.x * sc, 0.), v = uCam - c; float d = distance(uCam, iPos.xyz + vec3(0., 3., 0.));
        float km = 1. - clamp((d - uR.y + uR.w) / uR.w * 2., 0., 1.); v.y = max(v.y, 0.); vec3 V = normalize(v); float e = asin(clamp(V.y, 0., 1.));
        vec3 R = normalize(vec3(V.z, 0., -V.x) + vec3(1e-5, 0., 0.)), Up = cross(V, R);
        if (km >= 1.) sc = 0.;
        float rad = F.y * sc, wy = mix(1., iDat.y, V.y * V.y); vec2 q = position.xy;
        vQ = q * .5 + .5; vTint = unpackTint(iDat.w); vTree = vec4(km, 0., 0., .55 + .45 * V.y); float az = (atan(V.x, V.z) - iDat.x) / 6.2831853 * 4.; vSel = vec3(iSp, e / 1.5707963 * 3., az);
        fN = normalize(R * q.x * 1.5 + Up * (q.y * 1.3 + .3) + V * .75);
        vec3 o = R * q.x * rad * iDat.y + Up * q.y * rad * wy; vInfo = vec3(F.x * sc + o.y, step(1.5, iDat.z), q.y);
        return c + o + V * rad * .15;
      }`)
      .replace('#include <beginnormal_vertex>', 'vec3 fp = farP(); vec3 objectNormal = fN;').replace('#include <begin_vertex>', 'vec3 transformed = fp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uImp; uniform float uSnow, uNight, uWet; varying vec2 vQ; varying vec4 vTree; varying vec3 vInfo; varying vec3 vSel; varying vec3 vTint; ${IGN}`)
      .replace('#include <map_fragment>', `
        // Blend neighbouring pictures (premultiplied) only near the change-over, so most pixels need a single sample.
        vec2 g = vec2(1. / ${imp.cols}., 1. / 16.), dq = vQ * g, gx = dFdx(dq), gy = dFdy(dq), cq = clamp(vQ, .012, .988), b = vec2(floor(vSel.z), min(floor(vSel.y), 2.)), f = smoothstep(.3, .7, vec2(vSel.z, vSel.y) - b); float col = floor(vSel.x + .5);
        vec4 tx = vec4(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i & 1, i >> 1), w2 = mix(1. - f, f, o); float w = w2.x * w2.y; if (w > .004) tx += w * textureGrad(uImp, (vec2(col, mod(b.x + o.x, 4.) * 4. + b.y + o.y) + cq) * g, gx, gy); }
        float lodl = log2(max(1., length(fwidth(vQ)) * ${imp.size}. * .7));
        float a = clamp(tx.a * (1.02 + .25 * vTree.w + lodl * .1) + (ign(gl_FragCoord.xy + 17.) - .5) * .12 * step(.03, tx.a) * step(tx.a, .97), 0., 1.) * (1. - vTree.x); if (a < .125) discard; vec3 al = tx.rgb / max(tx.a, .004); diffuseColor = vec4(al * al, a);`)
      .replace('#include <color_fragment>', `${TINT} { float up = vTree.w * smoothstep(-.75, .5, vInfo.z + vTree.w * .5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.9,.96), clamp(uSnow * up * .62, 0., 1.)); }`)
      .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <fog_fragment>', EDGE_FOG()).replace('#include <emissivemap_fragment>', GLOW).replace('#include <alphatest_fragment>', '');
  };
  m.customProgramCacheKey = () => 'lr-tree-far'; return m;
}
