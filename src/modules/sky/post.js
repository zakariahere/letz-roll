// Post chain: 4x MSAA HDR scene (+ depth) -> half-size contact shade and sun shafts -> blurred light pyramid -> one final pass
// (shade, shafts, speed blur, photo depth of field, bloom, exposure, ACES, grade by time of day, vignette, dither).
// The scene can be drawn into a corner of its target (dynamic resolution): changing the size then costs nothing and never flickers.
// Hand written instead of EffectComposer so that everything after the scene costs a handful of small passes.
import { createScaler } from './scale.js';
export function createPost({ THREE, renderer, scene, camera, quality, params, test }) {
  const RT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
  const LEVELS = 5, depth = new THREE.DepthTexture(4, 4), main = RT({ depthBuffer: true, samples: 4, resolveDepthBuffer: true, depthTexture: depth }), mips = Array.from({ length: LEVELS }, () => RT()), aux = RT({ type: THREE.UnsignedByteType });
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  quad.frustumCulled = false; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), px = () => ({ value: new THREE.Vector2() }), v2 = () => ({ value: new THREE.Vector2() }), v3 = (x = 1, y = x, z = x) => ({ value: new THREE.Vector3(x, y, z) });
  const vert = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  const mat = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const uS = { value: new THREE.Vector4(1, 1, 1, 1) }; // used part of the scene target, and the last texel inside it
  const uA = { value: new THREE.Vector4(1, 1, 1, 1) }, uNF = v2(), uTan = v2(), tD = { value: depth }; // the same for the half-size target; near and far; tangent of half the field of view (x, y)
  const DEPTH = `uniform sampler2D tD; uniform vec4 uS; uniform vec2 uNF, uTan;
    float raw( vec2 uv ) { return texture2D( tD, min( uv * uS.xy, uS.zw ) ).x; }
    float lin( float d ) { return uNF.x * uNF.y / ( uNF.y - d * ( uNF.y - uNF.x ) ); }                 // metres in front of the camera
    vec3 pos( vec2 uv, float z ) { return vec3( ( uv * 2.0 - 1.0 ) * uTan * z, - z ); }
    float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( .06711056, .00583715 ) ) ) ); }
    float key( float z ) { return clamp( log2( 1.0 + z ) / 13.2, 0.0, 1.0 ); }`;
  // r: how much of the half sphere over a point is free (corners, eaves, feet of walls, under cars and stalls); g: sunlight in the air between the eye and the sun; b: depth, to keep the blur inside edges
  const shade = mat({ uS, uNF, uTan, tD, px: px(), uSunUv: v2(), uShaft: { value: 0 }, uAspect: { value: 1.7 } }, `varying vec2 vUv; uniform vec2 px, uSunUv; uniform float uShaft, uAspect; ${DEPTH}
    void main() {
      float z = lin( raw( vUv ) ), ao = 1.0, sh = 0.0, n1 = ign( gl_FragCoord.xy );
      if ( z < 420.0 ) {
        vec3 p = pos( vUv, z ), n = normalize( cross( dFdx( p ), dFdy( p ) ) );
        float rv = min( clamp( .28 + z * .026, .42, 3.4 ) / ( 2.0 * uTan.y * z ), .065 ), R = rv * 2.0 * uTan.y * z, a = n1 * 6.2832, s = 0.0; // radius: a share of the screen height, and the metres that is
        for ( int i = 0; i < 6; i++ ) {
          a += 2.39996; vec2 q = vUv + vec2( cos( a ) / uAspect, sin( a ) ) * rv * sqrt( ( float( i ) + .5 ) / 6.0 );
          vec3 v = pos( q, lin( raw( q ) ) ) - p; float l = length( v ) + 1e-4;
          s += max( 0.0, dot( n, v ) / l - .10 ) * smoothstep( R * 2.2, R * .9, l );
        }
        ao = 1.0 - clamp( s * .33, 0.0, 1.0 ) * step( abs( dFdx( z ) ) + abs( dFdy( z ) ), z * .12 ); // the slope across a silhouette is not a surface
      }
      if ( uShaft > .002 ) {
        vec2 dir = uSunUv - vUv; float n2 = ign( gl_FragCoord.yx + 31.0 );
        for ( int i = 0; i < 6; i++ ) { vec2 q = vUv + dir * ( ( float( i ) + n2 ) / 6.0 ); sh += q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ? .6 : step( .999999, raw( q ) ); }
        dir.x *= uAspect; sh = sh / 6.0 * exp( - dot( dir, dir ) * 2.6 );
      }
      gl_FragColor = vec4( ao, sh, key( z ), 1.0 );
    }`);
  const pre = mat({ uS, t: { value: null }, px: px(), uExposure: { value: 1 }, uKnee: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform vec4 uS; uniform float uExposure, uKnee;
    vec4 tap( vec2 o ) { vec3 c = min( max( texture2D( t, min( vUv * uS.xy + o * px, uS.zw ) ).rgb, 0.0 ) * uExposure, vec3( 24.0 ) ); // max() also turns a NaN into black, so one bad pixel cannot glow
      float l = max( c.r, max( c.g, c.b ) ); // soft threshold, then weigh down single hot pixels so lamps do not flicker
      float k = smoothstep( uKnee * .72, uKnee * 1.6, l ) * ( 1.0 - uKnee * .6 / max( l, uKnee * .6 ) ); return vec4( c * k, 1.0 ) / ( 1.0 + l * .6 ); }
    void main() { vec4 s = tap( vec2( -1.0, -1.0 ) ) + tap( vec2( 1.0, -1.0 ) ) + tap( vec2( -1.0, 1.0 ) ) + tap( vec2( 1.0, 1.0 ) ); gl_FragColor = vec4( s.rgb / s.a, 1.0 ); }`);
  const down = mat({ t: { value: null }, px: px() }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
    void main() { vec3 c = texture2D( t, vUv ).rgb * 4.0; c += texture2D( t, vUv - px ).rgb + texture2D( t, vUv + px ).rgb + texture2D( t, vUv + vec2( px.x, -px.y ) ).rgb + texture2D( t, vUv + vec2( -px.x, px.y ) ).rgb; gl_FragColor = vec4( c * .125, 1.0 ); }`);
  const up = mat({ t: { value: null }, px: px(), k: { value: 1 } }, `varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
    void main() { vec3 c = vec3( 0.0 ); vec2 p = px;
      c += texture2D( t, vUv + vec2( -p.x * 2.0, 0.0 ) ).rgb + texture2D( t, vUv + vec2( p.x * 2.0, 0.0 ) ).rgb + texture2D( t, vUv + vec2( 0.0, p.y * 2.0 ) ).rgb + texture2D( t, vUv - vec2( 0.0, p.y * 2.0 ) ).rgb;
      c += ( texture2D( t, vUv + p ).rgb + texture2D( t, vUv - p ).rgb + texture2D( t, vUv + vec2( p.x, -p.y ) ).rgb + texture2D( t, vUv + vec2( -p.x, p.y ) ).rgb ) * 2.0; gl_FragColor = vec4( c / 12.0 * k, 1.0 ); }`,
    { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
  const fin = mat({ uS, uA, uNF, uTan, tD, t: { value: null }, tB: { value: null }, tA: { value: aux.texture }, px: px(), uAPx: v2(), uExposure: { value: 1 }, uBloom: { value: .5 }, uNight: { value: 0 }, uAspect: { value: 1.7 },
    uAO: { value: 0 }, uSun: v3(0), uLo: v3(.955, .99, 1.06), uHi: v3(1.022, 1, .965), uSat: { value: 1.1 }, uCon: { value: 0 }, uVig: { value: 1 }, uBlur: { value: 0 }, uDof: { value: 0 }, uMono: { value: 0 }, uFade: { value: 0 } }, `varying vec2 vUv; uniform sampler2D t, tB, tA; uniform vec4 uA; uniform vec2 px, uAPx; uniform vec3 uSun, uLo, uHi; uniform float uBloom, uNight, uAspect, uAO, uSat, uCon, uVig, uBlur, uDof, uMono, uFade; ${DEPTH}
    ${THREE.ShaderChunk.tonemapping_pars_fragment.replaceAll('toneMappingExposure', 'uExposure')}
    vec3 tap( vec2 uv ) { return max( texture2D( t, min( uv * uS.xy, uS.zw ) ).rgb, 0.0 ); }
    void main() {
      vec3 c = tap( vUv ); vec2 q = vUv - .5; float z = lin( raw( vUv ) );
      if ( uBlur > .002 ) { // speed: the edges of the picture streak towards the vanishing point, the middle stays sharp
        float w = uBlur * smoothstep( .015, .30, dot( q, q ) ), j = ign( gl_FragCoord.xy ) - .5;
        if ( w > .0006 ) { vec2 o = q * w * .25; c += tap( vUv - o * ( 1.0 + j ) ) + tap( vUv - o * ( 2.0 + j ) ) + tap( vUv - o * ( 3.0 + j ) ) + tap( vUv - o * ( 4.0 + j ) ) + tap( vUv - o * ( 5.0 + j ) ); c /= 6.0; }
      }
      if ( uDof > .002 ) { // photo mode: focus on whatever is in the middle of the frame
        float zf = min( lin( raw( vec2( .5 ) ) ), 900.0 ), coc = min( abs( 1.0 / zf - 1.0 / z ) * uDof, .013 );
        if ( coc > px.y * 1.2 ) {
          float a = ign( gl_FragCoord.xy ) * 6.2832, n = 1.0;
          for ( int i = 0; i < 16; i++ ) {
            a += 2.39996; float r = coc * sqrt( ( float( i ) + .5 ) / 16.0 ); vec2 u = vUv + vec2( cos( a ) / uAspect, sin( a ) ) * r;
            float zs = lin( raw( u ) ), cs = min( abs( 1.0 / zf - 1.0 / zs ) * uDof, .013 ), w = zs < z * .96 ? smoothstep( r * .6, r * 1.1, cs ) : 1.0; // something sharp in front keeps its edge
            c += tap( u ) * w; n += w;
          }
          c /= n;
        }
      }
      if ( uAO > .002 || uSun.r > .0005 ) {
        vec2 u = vUv * uA.xy; float k0 = key( z );
        vec3 a0 = texture2D( tA, min( u + vec2( -1.0, -.5 ) * uAPx, uA.zw ) ).rgb, a1 = texture2D( tA, min( u + vec2( 1.0, .5 ) * uAPx, uA.zw ) ).rgb, a2 = texture2D( tA, min( u + vec2( -.5, 1.0 ) * uAPx, uA.zw ) ).rgb, a3 = texture2D( tA, min( u + vec2( .5, -1.0 ) * uAPx, uA.zw ) ).rgb;
        vec4 w = max( vec4( .03 ), 1.0 - abs( vec4( a0.b, a1.b, a2.b, a3.b ) - k0 ) * 110.0 );
        float ao = dot( vec4( a0.r, a1.r, a2.r, a3.r ), w ) / ( w.x + w.y + w.z + w.w ), sh = ( a0.g + a1.g + a2.g + a3.g ) * .25;
        float l = max( c.r, max( c.g, c.b ) ) * uExposure; ao = mix( 1.0, ao, uAO * smoothstep( 420.0, 150.0, z ) * ( 1.0 - smoothstep( 1.1, 3.5, l ) ) );
        c *= mix( vec3( .05, .075, .14 ), vec3( 1.0 ), ao ); // shade is a little blue, like the sky that fills it
        c += uSun * sh * sh * ( 1.0 - exp( - z * .011 ) ); // light in the air: the more air in front of a thing, the more of it
      }
      c += texture2D( tB, vUv ).rgb * uBloom / uExposure;
      q *= vec2( min( uAspect, 1.9 ) * .62, 1.0 ); float v = dot( q, q ); c *= 1.0 - min( .9, smoothstep( .10, .85, v ) * mix( .34, .46, uNight ) * uVig );
      c = ACESFilmicToneMapping( c );
      float l = dot( c, vec3( .2126, .7152, .0722 ) );
      c = mix( vec3( l ), c, uSat );                                                       // a little more colour than ACES leaves
      c *= mix( uLo, uHi, smoothstep( .02, .42, l ) );                                     // cool shadows, honey highlights
      c = clamp( c, 0.0, 1.0 ); c = mix( c, c * c * ( 3.0 - 2.0 * c ), uCon );              // a firmer curve
      c = mix( c, vec3( dot( c, vec3( .2126, .7152, .0722 ) ) ), uMono ); c = mix( c, c * vec3( .80, .79, .76 ) + vec3( .085, .075, .06 ), uFade );
      gl_FragColor = sRGBTransferOETF( vec4( c, 1.0 ) );
      gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.0;
    }`);
  const size = new THREE.Vector2(), sunP = new THREE.Vector3(), fwd = new THREE.Vector3(); let W = 0, H = 0;
  const pass = (m, src, dst, clear = true) => { if (src) { m.uniforms.t.value = src.texture; m.uniforms.px?.value.set(1 / src.width, 1 / src.height); } quad.material = m; renderer.setRenderTarget(dst); renderer.autoClear = clear; renderer.render(quad, cam); };
  // GPU time of the scene and post passes, read back a few frames later without waiting for it
  const fixed = parseFloat(params?.get('scale')), scaler = !test && !fixed ? createScaler() : null, gl = renderer.getContext(), ext = scaler && gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let ms = null, open = false, tick = 0, before = performance.now(), scale = fixed || 1;
  function startClock() { open = false; if (!ext || out.busy || ++tick % 3 || queries.length > 4) return; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); queries.push(q); open = true; }
  function stopClock() { if (open) gl.endQuery(ext.TIME_ELAPSED_EXT); ms = null; while (queries.length > (open ? 1 : 0) && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const q = queries.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } }
  const F = fin.uniforms, off = params?.get('fx') === 'off', DIV = renderer.getPixelRatio() > 1.25 ? 3 : 2; // the shade is drawn at half the size of the page, whatever the screen's pixel density
  const out = {
    fin, pre, main, scaler, /** true while something else measures the GPU */ busy: false, get scale() { return scale; }, set scale(v) { scale = v; },
    /** Set by `juice` and by tests: blur 0..1 (speed streaks), vig (vignette strength, 1 = normal), ao and shafts (0 switches them off). */
    fx: { blur: 0, vig: 1, ao: off ? 0 : 1, shafts: off ? 0 : 1 },
    /** look: { sunDir, sun: Color (shaft light, 0 = none), lo, hi: Vector3, sat, con, dof, mono, fade, vig } from `sky`. */
    render(exposure, night, look) {
      renderer.getDrawingBufferSize(size);
      if (size.x !== W || size.y !== H) { W = size.x; H = size.y; main.setSize(W, H); aux.setSize(Math.max(2, Math.ceil(W / DIV)), Math.max(2, Math.ceil(H / DIV))); let w = W, h = H; for (const m of mips) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); m.setSize(w, h); } F.uAspect.value = shade.uniforms.uAspect.value = W / H; }
      const now = performance.now(); if (scaler) scale = scaler.feed(ext ? ms : null, (now - before) / 1000); before = now; const w = Math.round(W * scale), h = Math.round(H * scale); main.viewport.set(0, 0, w, h); uS.value.set(w / W, h / H, (w - .5) / W, (h - .5) / H);
      startClock(); const ac = renderer.autoClear; renderer.setRenderTarget(main); renderer.autoClear = true; renderer.render(scene, camera);
      pre.uniforms.uExposure.value = F.uExposure.value = exposure; pre.uniforms.uKnee.value = 1.55 - .75 * night; F.uNight.value = night; F.uBloom.value = .34 + .30 * night;
      const fx = out.fx, ty = Math.tan(camera.fov * Math.PI / 360) / camera.zoom; uNF.value.set(camera.near, camera.far); uTan.value.set(ty * camera.aspect, ty);
      // where the sun stands on the screen; its shafts fade when it is behind the camera
      let shaft = 0; if (look && fx.shafts > 0 && look.sun.r > 1e-4) { camera.getWorldDirection(fwd); const f = fwd.dot(look.sunDir); if (f > .06) { sunP.copy(look.sunDir).multiplyScalar(4000).add(camera.position).project(camera); shade.uniforms.uSunUv.value.set(sunP.x * .5 + .5, sunP.y * .5 + .5); shaft = Math.min(1, (f - .06) / .3) * fx.shafts; } }
      shade.uniforms.uShaft.value = shaft; F.uSun.value.set(0, 0, 0); F.uAO.value = fx.ao * (look?.ao ?? .8);
      if (look) { F.uSun.value.set(look.sun.r, look.sun.g, look.sun.b).multiplyScalar(shaft / exposure); F.uLo.value.copy(look.lo); F.uHi.value.copy(look.hi); F.uSat.value = look.sat; F.uCon.value = look.con; F.uDof.value = look.dof; F.uMono.value = look.mono; F.uFade.value = look.fade; } F.uVig.value = fx.vig * (look?.vig ?? 1); F.uBlur.value = fx.blur;
      if (F.uAO.value > .002 || shaft > .002) { const aw = Math.ceil(w / DIV), ah = Math.ceil(h / DIV); aux.viewport.set(0, 0, aw, ah); uA.value.set(aw / aux.width, ah / aux.height, (aw - .5) / aux.width, (ah - .5) / aux.height); F.uAPx.value.set(1 / aux.width, 1 / aux.height); shade.uniforms.px.value.set(1 / aw, 1 / ah); pass(shade, null, aux); }
      pass(pre, main, mips[0]); for (let i = 1; i < LEVELS; i++) pass(down, mips[i - 1], mips[i]);
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.k.value = .85; pass(up, mips[i], mips[i - 1], false); }
      F.tB.value = mips[0].texture; pass(fin, main, null); renderer.autoClear = ac; if (scaler) stopClock();
    },
  }; return out;
}
