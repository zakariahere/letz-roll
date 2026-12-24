// Bakes every species into an atlas: one column per species, 16 rows = 4 azimuths x 4 elevations (0, 30, 60, 90 degrees).
import * as THREE from 'three';
export function bakeImpostors(renderer, geos, frames, atlas, size) {
  const cols = geos.length, tall = 16 * size, ss = tall * 2 <= renderer.capabilities.maxTextureSize ? 2 : 1;
  const tmp = new THREE.WebGLRenderTarget(size * ss, tall * ss, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), out = new THREE.WebGLRenderTarget(cols * size, tall, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 });
  const mk = soft => new THREE.ShaderMaterial({ uniforms: { uAtlas: { value: atlas } }, side: THREE.DoubleSide, defines: { SOFT: soft }, transparent: true, depthWrite: !soft, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec2 aUv; attribute vec3 aMisc; attribute vec3 aCol; varying vec2 u; varying vec3 c; varying float b; void main(){ u = aUv; c = aCol; b = aMisc.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); if (aMisc.y > .5) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform sampler2D uAtlas; varying vec2 u; varying vec3 c; varying float b; void main(){ vec4 t = texture2D(uAtlas, u); float a = b > .5 ? 1. : min(1., t.a * 1.5); if (SOFT == 1 ? (a >= .6 || a < .01) : a < .6) discard; if (SOFT == 0) a = 1.; gl_FragColor = vec4(sqrt(clamp(t.rgb * c, 0., 1.)) * a, a); }` }), mat = [mk(0), mk(1)]; // solid parts first, then thin twigs blended over them
  const blit = new THREE.ShaderMaterial({ uniforms: { t: { value: tmp.texture } }, depthTest: false, depthWrite: false, vertexShader: `varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }`, fragmentShader: `uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor = texture2D(t, u); }` });
  const quad = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blit); qm.frustumCulled = false; quad.add(qm);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 400), scene = new THREE.Scene(), old = { t: renderer.getRenderTarget(), c: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), ac: renderer.autoClear, sh: renderer.shadowMap.autoUpdate };
  renderer.setClearColor(0, 0); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(out); renderer.clear();
  geos.forEach((geo, i) => {
    const g = new THREE.BufferGeometry(); for (const k of ['position', 'aUv', 'aMisc']) g.setAttribute(k, geo.getAttribute(k)); g.setAttribute('aCol', geo.getAttribute('color')); g.setIndex(geo.index);
    const mesh = new THREE.Group(); mat.forEach((m, k) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = k; mesh.add(o); }); scene.add(mesh); const { cy, R } = frames[i];
    renderer.setRenderTarget(tmp); tmp.scissorTest = false; tmp.viewport.set(0, 0, size * ss, tall * ss); renderer.setRenderTarget(tmp); renderer.clear();
    cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.updateProjectionMatrix();
    for (let a = 0; a < 4; a++) for (let e = 0; e < 4; e++) { const az = a * Math.PI / 2, el = Math.min(e * Math.PI / 6, Math.PI / 2 - 1e-3), D = 150; cam.position.set(Math.sin(az) * Math.cos(el) * D, cy + Math.sin(el) * D, Math.cos(az) * Math.cos(el) * D); cam.lookAt(0, cy, 0); tmp.viewport.set(0, (a * 4 + e) * size * ss, size * ss, size * ss); renderer.setRenderTarget(tmp); renderer.render(scene, cam); }
    scene.remove(mesh); out.viewport.set(i * size, 0, size, tall); renderer.setRenderTarget(out); renderer.render(quad, cam); g.setIndex(null); for (const k of ['position', 'aUv', 'aMisc', 'aCol']) g.deleteAttribute(k);
  });
  renderer.setRenderTarget(old.t); renderer.setClearColor(old.c, old.a); renderer.autoClear = old.ac; renderer.shadowMap.autoUpdate = old.sh; tmp.dispose(); mat.forEach(m => m.dispose()); blit.dispose(); qm.geometry.dispose();
  return { texture: out.texture, target: out, cols, size, frames: frames.map(f => new THREE.Vector4(f.cy, f.R, 0, 0)) };
}
