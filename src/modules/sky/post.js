// Post chain: 4x MSAA HDR scene -> blurred light pyramid -> one final pass (bloom, exposure, ACES, grade, vignette, dither).
// The scene can be drawn into a corner of its target (dynamic resolution): changing the size then costs nothing and never flickers.
// Hand written instead of EffectComposer so that everything after the scene costs a handful of small passes.
import { createScaler } from './scale.js';
export function createPost({ THREE, renderer, scene, camera, quality, params, test }) {
  const RT = (o = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, ...o });
  const LEVELS = 5, main = RT({ depthBuffer: true, samples: 4, resolveDepthBuffer: false }), mips = Array.from({ length: LEVELS }, () => RT());
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
  quad.frustumCulled = false; const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), px = () => ({ value: new THREE.Vector2() });
  const vert = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
  const mat = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const uS = { value: new THREE.Vector4(1, 1, 1, 1) }; // used part of the scene target, and the last texel inside it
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
  const fin = mat({ uS, t: { value: null }, tB: { value: null }, uExposure: { value: 1 }, uBloom: { value: .5 }, uNight: { value: 0 }, uAspect: { value: 1.7 } }, `varying vec2 vUv; uniform sampler2D t, tB; uniform vec4 uS; uniform float uBloom, uNight, uAspect;
    ${THREE.ShaderChunk.tonemapping_pars_fragment.replaceAll('toneMappingExposure', 'uExposure')}
    void main() {
      vec3 c = max( texture2D( t, min( vUv * uS.xy, uS.zw ) ).rgb, 0.0 ) + texture2D( tB, vUv ).rgb * uBloom / uExposure;
      vec2 q = ( vUv - .5 ) * vec2( min( uAspect, 1.9 ) * .62, 1.0 ); float v = dot( q, q ); c *= 1.0 - smoothstep( .10, .85, v ) * mix( .34, .46, uNight );
      c = ACESFilmicToneMapping( c );
      float l = dot( c, vec3( .2126, .7152, .0722 ) );
      c = mix( vec3( l ), c, 1.10 );                                                       // a little more colour than ACES leaves
      c *= mix( vec3( .955, .99, 1.06 ), vec3( 1.022, 1.0, .965 ), smoothstep( .02, .42, l ) );  // cool shadows, honey highlights
      c = max( c, 0.0 ); gl_FragColor = sRGBTransferOETF( vec4( c, 1.0 ) );
      gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) - .5 ) / 255.0;
    }`);
  const size = new THREE.Vector2(); let W = 0, H = 0;
  const pass = (m, src, dst, clear = true) => { m.uniforms.t.value = src.texture; m.uniforms.px?.value.set(1 / src.width, 1 / src.height); quad.material = m; renderer.setRenderTarget(dst); renderer.autoClear = clear; renderer.render(quad, cam); };
  // GPU time of the scene and post passes, read back a few frames later without waiting for it
  const fixed = parseFloat(params?.get('scale')), scaler = !test && !fixed ? createScaler() : null, gl = renderer.getContext(), ext = scaler && gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let ms = null, open = false, tick = 0, before = performance.now(), scale = fixed || 1;
  function startClock() { open = false; if (!ext || out.busy || ++tick % 3 || queries.length > 4) return; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); queries.push(q); open = true; }
  function stopClock() { if (open) gl.endQuery(ext.TIME_ELAPSED_EXT); ms = null; while (queries.length > (open ? 1 : 0) && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const q = queries.shift(); if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); } }
  const out = {
    fin, pre, main, scaler, /** true while something else measures the GPU */ busy: false, get scale() { return scale; }, set scale(v) { scale = v; },
    render(exposure, night) {
      renderer.getDrawingBufferSize(size);
      if (size.x !== W || size.y !== H) { W = size.x; H = size.y; main.setSize(W, H); let w = W, h = H; for (const m of mips) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); m.setSize(w, h); } fin.uniforms.uAspect.value = W / H; }
      const now = performance.now(); if (scaler) scale = scaler.feed(ext ? ms : null, (now - before) / 1000); before = now; const w = Math.round(W * scale), h = Math.round(H * scale); main.viewport.set(0, 0, w, h); uS.value.set(w / W, h / H, (w - .5) / W, (h - .5) / H);
      startClock(); const ac = renderer.autoClear; renderer.setRenderTarget(main); renderer.autoClear = true; renderer.render(scene, camera);
      pre.uniforms.uExposure.value = fin.uniforms.uExposure.value = exposure; pre.uniforms.uKnee.value = 1.55 - .75 * night; fin.uniforms.uNight.value = night; fin.uniforms.uBloom.value = .34 + .30 * night;
      pass(pre, main, mips[0]); for (let i = 1; i < LEVELS; i++) pass(down, mips[i - 1], mips[i]);
      for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.k.value = .85; pass(up, mips[i], mips[i - 1], false); }
      fin.uniforms.tB.value = mips[0].texture; pass(fin, main, null); renderer.autoClear = ac; if (scaler) stopClock();
    },
  }; return out;
}
