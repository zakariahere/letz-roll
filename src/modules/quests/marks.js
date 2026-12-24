// Everything made of light: pins, beams, ground rings and the guide line. Colours are divided by the exposure, so they look the same at noon and at night.
import * as THREE from 'three';
import { CELL, createAtlas } from './atlas.js';
// Lift towards the eye against z-fighting. A polygon offset would grow without limit on a surface seen edge-on and draw the marks over the rider.
const LIFT = 'vec3 lift( vec3 w ) { vec3 e = cameraPosition - w; float d = length( e ); return w + e / max( d, .01 ) * ( .02 + .010 * d ); }';
const OUT = `gl_FragColor.rgb *= uInv; 
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const GLOW = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
export function createMarks(scene, uTime) {
  const uInv = { value: 1 }, meshes = [], add = m => { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); meshes.push(m); return m; };
  // Pins: camera-facing quads with a minimum size on screen. Digits of the distance are quads in the same batch.
  function pins(max, onTop) {
    const g = new THREE.InstancedBufferGeometry(), P = new THREE.PlaneGeometry(1, 1); g.index = P.index; g.setAttribute('position', P.attributes.position); g.setAttribute('uv', P.attributes.uv);
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), off = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), par = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPos', pos); g.setAttribute('iOff', off); g.setAttribute('iPar', par);
    const m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: !onTop, uniforms: { t: { value: atlas }, uTime, uInv }, vertexShader: `attribute vec4 iPos, iOff, iPar; uniform float uTime; varying vec2 vUv; varying float vA;
      void main() { // iPos: anchor + base size, iOff: offset and size in pin units, iPar: cell, alpha, mode, min size
        vec3 p = iPos.xyz; float bob = iPar.z < .5 ? sin( uTime * 1.8 + p.x ) * .10 : 0.0; vec4 v = viewMatrix * vec4( p, 1.0 ); float s = max( iPos.w, -v.z * iPar.w ); vA = iPar.y;
        if ( iPar.z > 1.5 ) { float w = pow( max( 0.0, sin( uTime * 1.7 + p.x * 1.3 ) ), 6.0 ); vA *= .25 + .75 * w; s *= .55 + .6 * w; v.z += .4; }
        v.xy += ( iOff.xy + position.xy * iOff.zw + vec2( 0.0, bob ) ) * s; float c = iPar.x; vUv = ( vec2( mod( c, 8.0 ), 7.0 - floor( c / 8.0 ) ) + uv * .984 + .008 ) / 8.0; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform sampler2D t; uniform float uInv; varying vec2 vUv; varying float vA; void main() { gl_FragColor = texture2D( t, vUv ); gl_FragColor.a *= vA; if ( gl_FragColor.a < .01 ) discard; ${OUT} }` })));
    m.renderOrder = onTop ? 30 : 20; let n = 0;
    const put = (x, y, z, size, ox, oy, w, h, cell, a, mode, min) => { if (n >= max) return; const i = n++ * 4, A = pos.array, B = off.array, C = par.array; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = size; B[i] = ox; B[i + 1] = oy; B[i + 2] = w; B[i + 3] = h; C[i] = cell; C[i + 1] = a; C[i + 2] = mode; C[i + 3] = min; };
    return { mesh: m, begin() { n = 0; }, pin(x, y, z, size, icon, a, min) { put(x, y, z, size, 0, .5, 1, 1, CELL[icon], a, 0, min); }, glint(x, y, z, a) { put(x, y, z, .55, 0, 0, 1, 1, CELL.glint, a, 2, .012); },
      distance(x, y, z, size, d, a, min) { const s = d < 995 ? `${Math.max(0, Math.round(d < 100 ? d : d / 10) * (d < 100 ? 1 : 10))}m` : `${(d / 1000).toFixed(1)}km`, W = .275, k = s.length; for (let i = 0; i < k; i++) put(x, y, z, size, (i - (k - 1) / 2) * W, -.26, .54, .54, CELL[s[i]], a, 0, min); },
      end() { g.instanceCount = n; m.visible = n > 0; if (n) for (const b of [pos, off, par]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * 4); b.needsUpdate = true; } } };
  }
  const atlas = createAtlas(), near = pins(220, false), top = pins(12, true);
  // Beams: soft columns of light. The same tube, short and wide, is the glowing curb of a ring.
  const MAXB = 64, bg = new THREE.InstancedBufferGeometry(), tube = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, .5, 0); bg.index = tube.index; bg.setAttribute('position', tube.attributes.position); bg.setAttribute('normal', tube.attributes.normal);
  const bp = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 4), 4).setUsage(THREE.DynamicDrawUsage), bc = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 4), 4).setUsage(THREE.DynamicDrawUsage), bh = new THREE.InstancedBufferAttribute(new Float32Array(MAXB), 1).setUsage(THREE.DynamicDrawUsage); bg.setAttribute('iP', bp); bg.setAttribute('iC', bc); bg.setAttribute('iH', bh);
  const beams = add(new THREE.Mesh(bg, new THREE.ShaderMaterial({ ...GLOW, side: THREE.DoubleSide, uniforms: { uTime, uInv }, vertexShader: `attribute vec4 iP, iC; attribute float iH; varying float vY, vF, vD; varying vec4 vC; varying float vH;
    void main() { float d = distance( cameraPosition.xz, iP.xz ), r = iH > 4.0 ? max( iP.w, d * .0035 ) : iP.w; vec3 w = vec3( iP.x + position.x * r, iP.y + position.y * iH, iP.z + position.z * r ); vY = clamp( position.y, 0.0, 1.0 ); vH = iH; vC = iC; vD = d; vec3 e = normalize( cameraPosition - w ); vF = abs( dot( normalize( e.xz ), normal.xz ) ); gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`,
    fragmentShader: `uniform float uTime, uInv; varying float vY, vF, vD, vH; varying vec4 vC; void main() { float a, u = clamp( 1.0 - vY, 0.0, 1.0 );
      if ( vH > 4.0 ) { a = pow( clamp( vF, 0.0, 1.0 ), 2.2 ) * pow( u, 1.7 ) * ( .8 + .2 * sin( vY * vH * .9 - uTime * 2.6 ) ) * smoothstep( 1.5, 9.0, vD ); } else a = pow( u, 2.4 ) * ( 1.0 - .4 * vF ) * smoothstep( 9.0, 20.0, vD );
      a *= vC.a; gl_FragColor = vec4( vC.rgb * a * 1.15, a * .62 ); ${OUT} }` }))); beams.renderOrder = 12; let nb = 0;
  const beam = (x, y, z, r, h, c, a) => { if (nb >= MAXB) return; const i = nb * 4; bp.array[i] = x; bp.array[i + 1] = y; bp.array[i + 2] = z; bp.array[i + 3] = r; bc.array[i] = c.r; bc.array[i + 1] = c.g; bc.array[i + 2] = c.b; bc.array[i + 3] = a; bh.array[nb++] = h; };
  /** Ground rings that follow the real surface. spots: [{x,y,z,r,color}]; level[i] fades each one, fill[i] is the pull-up progress. */
  function rings(spots, height) {
    const V = [], A = [], C = [], I = [], SEG = 56, BAND = [0, .5, .8, 1.04], N = spots.length;
    spots.forEach((s, q) => { const b = V.length / 3; for (const f of BAND) for (let i = 0; i <= SEG; i++) { const a = i / SEG * Math.PI * 2, x = s.x + Math.cos(a) * s.r * f, z = s.z + Math.sin(a) * s.r * f, h = height(x, z, s.y + .6); V.push(x, (Math.abs(h - s.y) < 1.6 ? h : s.y) + .14, z); A.push(q, f, i / SEG); C.push(s.color.r, s.color.g, s.color.b); } for (let j = 0; j < BAND.length - 1; j++) for (let i = 0; i < SEG; i++) { const k = b + j * (SEG + 1) + i, l = k + SEG + 1; I.push(k, k + 1, l, l, k + 1, l + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const level = new Float32Array(N), fill = new Float32Array(N);
    const m = add(new THREE.Mesh(g, new THREE.ShaderMaterial({ ...GLOW, side: THREE.DoubleSide, uniforms: { uTime, uInv, uL: { value: level }, uF: { value: fill } }, vertexShader: `attribute vec3 aR, color; uniform float uL[${N}], uF[${N}]; varying vec3 vR, vC; varying vec2 vL; ${LIFT} void main() { int i = int( aR.x + .5 ); vL = vec2( uL[i], uF[i] ); vR = aR; vC = color; gl_Position = vL.x > .003 ? projectionMatrix * viewMatrix * vec4( lift( position ), 1.0 ) : vec4( 2.0, 2.0, 2.0, 1.0 ); }`,
      fragmentShader: `uniform float uTime, uInv; varying vec3 vR, vC; varying vec2 vL; void main() { float r = vR.y, w = fwidth( r ) + .008, rim = smoothstep( .945 - w, .945, r ) * smoothstep( 1.0 + w, 1.0, r ), s = fract( vR.z * 16.0 + uTime * .22 ), dash = smoothstep( .76 - w, .76, r ) * smoothstep( .84 + w, .84, r ) * smoothstep( .04, .10, s ) * smoothstep( .60, .54, s ), in_ = ( .10 + .25 * r * r * r ) * step( r, .9 ) * vL.x;
        float f = step( r, vL.y * .9 ) * step( .001, vL.y ) * .5, a = ( rim * .95 + dash * .75 + in_ ) * vL.x + f; a = min( a, 1.0 ); vec3 c = mix( vC, vec3( 1.0, .96, .86 ), rim * .2 + f * .6 ); gl_FragColor = vec4( c * a, a * .85 ); ${OUT} }` }))); m.renderOrder = 10;
    return { mesh: m, level, fill };
  }
  // Guide line: chevrons on the road ahead.
  const MAXC = 30, cg = new THREE.InstancedBufferGeometry(), cv = [], ci = []; { const w = .8, t = .85, p = [[-w, -.9], [-w, -.9 + t], [0, 0], [0, t], [w, -.9], [w, -.9 + t]]; for (const [x, z] of p) cv.push(x, 0, z); ci.push(0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5); }
  cg.setAttribute('position', new THREE.Float32BufferAttribute(cv, 3)); cg.setIndex(ci); const ca = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 4), 4).setUsage(THREE.DynamicDrawUsage), cb = new THREE.InstancedBufferAttribute(new Float32Array(MAXC * 2), 2).setUsage(THREE.DynamicDrawUsage); cg.setAttribute('iA', ca); cg.setAttribute('iB', cb);
  const guide = add(new THREE.Mesh(cg, new THREE.ShaderMaterial({ ...GLOW, side: THREE.DoubleSide, uniforms: { uTime, uInv }, vertexShader: `attribute vec4 iA; attribute vec2 iB; uniform float uTime; varying float vA; ${LIFT} void main() { float s = sin( iA.w ), c = cos( iA.w ), g = tan( iB.x ); vec3 p = position; vec3 w = iA.xyz + vec3( p.x * c + p.z * s, p.z * g, -p.x * s + p.z * c ); vA = iB.y; gl_Position = projectionMatrix * viewMatrix * vec4( lift( w ), 1.0 ); }`,
    fragmentShader: `uniform float uInv; varying float vA; void main() { gl_FragColor = vec4( vec3( 1.0, .72, .16 ) * vA, vA * .9 ); ${OUT} }` }))); guide.renderOrder = 11; guide.visible = false;
  return { uInv, near, top, beam, rings, meshes, guide,
    beginBeams() { nb = 0; }, endBeams() { bg.instanceCount = nb; beams.visible = nb > 0; if (nb) { bp.needsUpdate = bc.needsUpdate = bh.needsUpdate = true; } },
    chevrons(n, fn) { let k = 0; for (let i = 0; i < Math.min(n, MAXC); i++) if (fn(i, k, ca.array, cb.array)) k++; cg.instanceCount = k; guide.visible = k > 0; if (k) ca.needsUpdate = cb.needsUpdate = true; }, MAXC };
}
