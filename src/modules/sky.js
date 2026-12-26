// Sky: sun, moon, stars, clouds, weather, fog, shadows and post-processing. Writes env.night / wet / snow / sunDir and advances env.time.
import { clamp, smooth, rng } from '../core/util.js';
import { sunDir, moonDir, altitude, palette, newPalette, nightOf, newWeather, stepWeather, snap, boxFor, BOXES } from './sky/solar.js';
import { patchChunks, domeVert, domeFrag, dropVert, dropFrag } from './sky/shaders.js';
import { createPost } from './sky/post.js';
import { cacheShadows } from './sky/shadow.js';

/** Tileable value noise, four different fBm fields in RGBA. */
function noiseTexture(THREE, N = 256) {
  const data = new Uint8Array(N * N * 4), ease = t => t * t * (3 - 2 * t);
  for (let ch = 0; ch < 4; ch++) {
    const r = rng(9001 + ch * 77), sum = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let f = 8; f <= 64; f *= 2) {
      const g = Float32Array.from({ length: f * f }, r), s = f / N;
      for (let y = 0; y < N; y++) { const v = y * s, j = v | 0, b = ease(v - j), j1 = (j + 1) % f; for (let x = 0; x < N; x++) { const u = x * s, i = u | 0, a = ease(u - i), i1 = (i + 1) % f; sum[y * N + x] += amp * ((g[j * f + i] * (1 - a) + g[j * f + i1] * a) * (1 - b) + (g[j1 * f + i] * (1 - a) + g[j1 * f + i1] * a) * b); } }
      tot += amp; amp *= .52;
    }
    for (let k = 0; k < N * N; k++) data[k * 4 + ch] = clamp(((sum[k] / tot - .5) * 1.55 + .5) * 255, 0, 255);
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export default async function create(ctx) {
  const { THREE, scene, camera, renderer, quality, env, ground, state } = ctx, V3 = THREE.Vector3, col = () => ({ value: new THREE.Color() }), v3 = () => ({ value: new V3() });
  patchChunks(THREE.ShaderChunk); renderer.shadowMap.type = THREE.PCFShadowMap;
  const W = newWeather(env.weather), P = newPalette(), sA = [0, 1, 0], mA = [0, 1, 0], sunV = new V3(), moonV = new V3(), lightV = new V3(0, 1, 0), gray = new THREE.Color(), tint = new THREE.Color();
  scene.background = null; scene.fog = new THREE.Fog(0x9fb4cc, W.near, W.far);

  // --- dome: drawn after everything opaque, so hidden sky costs nothing
  const U = { uNoise: { value: noiseTexture(THREE) }, uZen: col(), uHor: col(), uTw: col(), uLight: col(), uLightDir: v3(), uSun: v3(), uMoon: v3(), uCloudLit: col(), uCloudDark: col(), uGround: col(), uCov: { value: 0 }, uVeil: { value: 1 }, uStars: { value: 0 }, uMoonI: { value: 0 }, uDisc: { value: 1 }, uTime: ctx.uniforms.uTime, uWindT: { value: 0 }, uEnv: { value: 0 }, uAmbSat: { value: .45 }, uMurk: { value: 0 } };
  const domeOpt = { vertexShader: domeVert, fragmentShader: domeFrag, side: THREE.BackSide, depthWrite: false, fog: false }, box = new THREE.BoxGeometry(2, 2, 2);
  const dome = new THREE.Mesh(box, new THREE.ShaderMaterial({ ...domeOpt, uniforms: U })); dome.frustumCulled = false; dome.renderOrder = 1000; dome.name = 'sky-dome'; dome.matrixAutoUpdate = false; scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(box, new THREE.ShaderMaterial({ ...domeOpt, depthTest: false, toneMapped: false, uniforms: { ...U, uEnv: { value: 1 } } })); envDome.frustumCulled = false; envScene.add(envDome);

  // --- lights
  const sun = new THREE.DirectionalLight(0xffffff, 1); sun.name = 'sun'; const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); scene.add(sun, sun.target, hemi);
  const useShadow = quality.shadow > 0, sh = sun.shadow, maxBox = quality.tier === 'high' ? 700 : 460;
  if (useShadow) { sun.castShadow = true; sh.mapSize.set(quality.shadow, quality.shadow); sh.autoUpdate = false; sh.radius = 2; }
  const cache = useShadow ? cacheShadows(ctx, sun) : null, DEPTH = 900, L = new V3(0, 1, 0), X = new V3(), Y = new V3(), C = new V3(), at = new V3(1e9, 0, 0), fwd = new V3(); let boxI = -1, frameNo = 0, shadowAt = -9;
  function fitShadow() {
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, agl = state.mode === 'ride' ? 2 : Math.max(0, cy - ground.terrain(cx, cz));
    const i = boxFor(agl, boxI, maxBox), half = BOXES[i][0], cam = sh.camera;
    let move = false; if (i !== boxI) { boxI = i; move = true; cam.left = cam.bottom = -half; cam.right = cam.top = half; cam.near = 1; cam.far = DEPTH * 2; cam.updateProjectionMatrix(); const tx = 2 * half / quality.shadow; sh.normalBias = tx * (i ? 2.7 : 1.7); sh.bias = -(.04 + tx * .5) / (DEPTH * 2); }
    // The light turns in small steps, not continuously: between steps every shadow edge is perfectly still.
    if (L.dot(lightV) < .999994) { L.copy(lightV); move = true; }
    const e = camera.matrixWorld.elements; fwd.set(-e[8], 0, -e[10]); const fl = fwd.length(), reach = half * .62; if (fl > .001) fwd.multiplyScalar(Math.min(reach, i === 0 ? reach : agl * fl / Math.max(.05, e[9])) / fl); if (e[9] <= .02 && fl > .001) fwd.setLength(reach);
    C.set(cx + fwd.x, 0, cz + fwd.z); C.y = snap(ground.terrain(C.x, C.z), 4);
    // The box follows in steps too. Everything that stands still is drawn into the map only when the box moves or a moment has passed.
    const now = performance.now() / 1000, age = now - shadowAt; if (sun.intensity <= .001) return; if (!move && C.distanceTo(at) < half * .07 && age < (i > 2 ? .9 : .45) && age >= 0) { if (i < 2 || frameNo % 2 === 0) sh.needsUpdate = true; return; }
    at.copy(C); shadowAt = now; cache.stale = true;
    X.set(L.z, 0, -L.x).normalize(); Y.crossVectors(L, X); const t = 2 * half / quality.shadow, a = snap(C.dot(X), t), b = snap(C.dot(Y), t), d = C.dot(L);
    C.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(L, d); sun.target.position.copy(C); sun.position.copy(C).addScaledVector(L, DEPTH); sun.target.updateMatrixWorld(); sun.updateMatrixWorld(); sh.needsUpdate = true;
  }

  // --- rain and snow
  const drops = (n, seed, snowy, boxSize, vel) => {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const r = rng(seed); g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, r), 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: dropVert, fragmentShader: dropFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uBox: { value: new V3(...boxSize) }, uShift: v3(), uVel: { value: new V3(...vel) }, uCamVel: v3(), uAmt: { value: 0 }, uSnowy: { value: snowy }, uTime: ctx.uniforms.uTime, uPix: { value: .001 }, uCol: col() } }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 900; m.name = snowy ? 'snowfall' : 'rainfall'; scene.add(m); return m;
  };
  const rain = drops(Math.round(9000 * quality.density), 11, 0, [36, 22, 36], [0, -9.5, 0]), snow = drops(Math.round(14000 * quality.density), 23, 1, [30, 17, 30], [0, -1.25, 0]), camPrev = new V3().copy(camera.position), camVel = new V3();
  function stepDrops(m, amt, dt, wx, wz) {
    const u = m.material.uniforms; m.visible = amt > .01; if (!m.visible) return; u.uAmt.value = amt; u.uVel.value.x = wx; u.uVel.value.z = wz; const s = u.uShift.value, b = u.uBox.value;
    s.addScaledVector(u.uVel.value, dt); s.x %= b.x; s.y %= b.y; s.z %= b.z; u.uCamVel.value.copy(camVel); u.uCol.value.copy(U.uHor.value).multiplyScalar(u.uSnowy.value ? 1.5 : 1.25).addScalar(u.uSnowy.value ? .035 : .02); u.uPix.value = .72 * 2 * Math.tan(camera.fov * Math.PI / 360) / renderer.domElement.height;
  }

  // --- light state from clock and weather
  const set = (c, a, k = 1) => c.setRGB(a[0] * k, a[1] * k, a[2] * k), lum = a => a[0] * .2126 + a[1] * .7152 + a[2] * .0722; let exposure = 1, fogFar = W.far;
  function overcast(c, a, k) { const l = lum(a) * k; gray.setRGB(l * .93, l * .985, l * 1.09); return set(c, a).lerp(gray, clamp(W.dim * 1.05, 0, 1)); }
  function relight() {
    sunDir(env.time, sA); moonDir(env.time, mA); sunV.fromArray(sA); moonV.fromArray(mA); const alt = altitude(sA), mAlt = altitude(mA); palette(alt, P);
    env.sunDir.copy(sunV); env.night = nightOf(alt); env.wet = W.wet; env.snow = W.lie; const nt = env.night, open = 1 - W.dim;
    overcast(U.uZen.value, P.zen, 1.55); overcast(U.uHor.value, P.hor, .86 + .1 * W.lie); set(U.uTw.value, P.tw); U.uVeil.value = Math.pow(open, 1.6);
    if (W.dim > .3 && nt > .5) { const k = (W.dim - .3) * nt; U.uHor.value.r += .028 * k; U.uHor.value.g += .018 * k; U.uHor.value.b += .008 * k; } // town lights on low cloud
    // One light plays both sun and moon; it swaps while it is dark.
    const moonK = smooth(-5.5, -10, alt) * smooth(1, 9, mAlt), useMoon = alt < -5; const k = useMoon ? moonK * .55 * (1 - W.dim * .75) : smooth(-1.2, 1.5, alt) * (1 - W.dim * .97);
    useMoon ? tint.setRGB(.50, .68, 1) : set(tint, P.sun); tint.multiplyScalar(k); const m = Math.max(tint.r, tint.g, tint.b, 1e-4); sun.color.copy(tint).multiplyScalar(1 / m); sun.intensity = m > 2e-4 ? m : 0;
    lightV.copy(useMoon ? moonV : sunV); if (lightV.y < .075) { lightV.y = 0; lightV.setLength(Math.sqrt(1 - .075 * .075)); lightV.y = .075; } sh.intensity = 1;
    U.uLight.value.copy(tint); U.uLightDir.value.copy(lightV); U.uSun.value.copy(sunV); U.uMoon.value.copy(moonV); U.uDisc.value = open * open;
    U.uStars.value = smooth(-5, -12, alt) * open * open; U.uMoonI.value = smooth(3, -6, alt) * smooth(-1, 5, mAlt) * smooth(.12, .7, open) * .85; U.uCov.value = W.cov;
    // clouds: sunlit tops, sky-coloured bases, and a warm town glow at night
    const cl = U.uCloudLit.value, cd = U.uCloudDark.value; cl.copy(U.uHor.value).multiplyScalar(1.04 + .1 * open); cl.r += tint.r * .13 * open + .004; cl.g += tint.g * .13 * open + .004; cl.b += tint.b * .13 * open + .006; cd.copy(U.uZen.value).lerp(U.uHor.value, .55).multiplyScalar(.80 - .12 * W.cov);
    set(hemi.color, P.hs, .55 + .2 * W.dim + .45 * W.dim * nt).lerp(gray.setRGB(lum(P.hs) * .72, lum(P.hs) * .75, lum(P.hs) * .8), W.dim * .7); set(hemi.groundColor, P.hg, .55 + .5 * W.lie); hemi.intensity = 1;
    const gd = U.uGround.value; set(gd, P.hg, .42).lerp(gray.copy(U.uHor.value).multiplyScalar(.75), W.lie * .8);
    scene.fog.color.copy(U.uHor.value); scene.fog.near = W.near; fogFar = W.far * (1 - .22 * nt); U.uMurk.value = .97 * smooth(3200, 850, W.far); U.uAmbSat.value = .36 + .5 * nt; scene.environmentIntensity = .85 + .25 * nt;
    exposure = P.exp * (1 + .22 * W.dim * (1 - nt)) * (1 - .10 * W.lie); renderer.toneMappingExposure = exposure;
    // the grade follows the hour: honey when the sun is low, blue and amber at dusk, a firmer curve under flat snow light
    const gold = smooth(15, 5, alt) * smooth(-2.5, 1.5, alt) * open, blue = smooth(1.5, -3.5, alt) * (1 - .6 * W.dim), day = 1 - nt, flat = W.dim * day;
    look.lo.set(.955 - .03 * gold - .065 * blue - .02 * W.lie * day, .99 - .012 * gold - .028 * blue, 1.06 + .045 * gold + .085 * blue + .03 * W.lie * day); look.hi.set(1.022 + .05 * gold + .022 * blue, 1, .965 - .075 * gold - .03 * blue + .02 * flat);
    look.sat = 1.12 + .10 * gold + .06 * blue - .05 * flat; look.con = .16 + .10 * gold + .10 * flat + .08 * W.lie * day - .06 * nt; look.ao = .78 + .12 * flat - .2 * nt;
    look.sun.copy(tint).multiplyScalar(useMoon ? 0 : open * open * (.16 + .34 * smooth(24, 3, alt))); look.sunDir.copy(sunV);
  }
  // --- photo mode: depth of field on whatever is in the middle, and a few films to choose from (G), B switches the blur
  const FILMS = [['Natural', 0, 0, 1, 0, 0], ['Honey', .12, .08, 1.25, 0, 0, [1.0, .97, .93], [1.085, 1, .86]], ['Frost', -.08, .05, 1.2, 0, 0, [.87, .96, 1.15], [.97, 1, 1.05]], ['Postcard', .32, .16, 1.5, 0, 0], ['Noir', 0, .22, 1.45, 1, 0], ['Faded', -.22, -.04, 1.5, 0, 1, [1.02, .98, .92], [1.07, 1, .86]]];
  const look = { lo: new V3(.955, .99, 1.06), hi: new V3(1.022, 1, .965), sat: 1.1, con: 0, ao: .8, sun: new THREE.Color(0, 0, 0), sunDir: new V3(0, 1, 0), dof: 0, mono: 0, fade: 0, vig: 1 }, shot = { lo: new V3(), hi: new V3(), sun: look.sun, sunDir: look.sunDir }; let film = 0, soft = true, label = null, labelT = 0;
  const inPhoto = () => !!ctx.services.fly?.photo?.on;
  function filmed() { // the look of this frame: the hour's grade, then the chosen film on top while the shutter is open
    if (!inPhoto()) { look.dof = look.mono = look.fade = 0; look.vig = 1; return look; } const f = FILMS[film];
    shot.lo.copy(look.lo); shot.hi.copy(look.hi); if (f[6]) { shot.lo.set(...f[6]); shot.hi.set(...f[7]); } shot.sat = look.sat + f[1]; shot.con = look.con + f[2]; shot.vig = f[3] * 1.15; shot.mono = f[4]; shot.fade = f[5]; shot.ao = look.ao; shot.dof = soft ? .30 * Math.pow(62 / camera.fov, 2) : 0; return shot;
  }
  if (quality.post) addEventListener('keydown', e => { // sky is built before photo mode, so this hears the key first
    if (!inPhoto() || e.repeat || (e.code !== 'KeyG' && e.code !== 'KeyB')) return; if (e.code === 'KeyG') film = (film + 1) % FILMS.length; else soft = !soft;
    if (!label) { label = document.createElement('div'); label.style.cssText = 'position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:41;pointer-events:none;padding:7px 15px;border-radius:10px;background:rgba(13,22,38,.8);color:#fff6e6;font:500 13.5px/1.4 system-ui,sans-serif;transition:opacity .4s'; document.body.append(label); }
    label.textContent = `Film: ${FILMS[film][0]}  ·  Background blur ${soft ? 'on' : 'off'}  ·  G film, B blur`; label.style.opacity = '1'; clearTimeout(labelT); labelT = setTimeout(() => { label.style.opacity = '0'; }, 2600);
  }, true);

  // --- image-based ambient, refreshed only when the light has really changed
  const pmrem = new THREE.PMREMGenerator(renderer); let envRT = null, envKey = [99, 9, 9], envAge = 9;
  function refreshEnv(dt) {
    envAge += dt; const alt = Math.asin(sunV.y) * 57.3, d = Math.abs(alt - envKey[0]) / 2 + Math.abs(W.dim - envKey[1]) * 9 + Math.abs(W.lie - envKey[2]) * 6; if (envRT && (d < 1 || envAge < 1.5)) return;
    envAge = 0; envKey = [alt, W.dim, W.lie]; const rt = renderer.getRenderTarget(), next = pmrem.fromScene(envScene, 0, .1, 10); renderer.setRenderTarget(rt); scene.environment = next.texture; envRT?.dispose(); envRT = next;
  }

  const post = quality.post ? createPost(ctx) : null;
  /** A larger near plane while flying keeps distant roads from flickering through the ground. */
  function fitNear() { const agl = camera.position.y - ground.terrain(camera.position.x, camera.position.z), n = state.mode === 'ride' ? .25 : clamp(agl * .03, .25, 3); if (Math.abs(n - camera.near) > camera.near * .12) { camera.near = n; camera.updateProjectionMatrix(); } }
  ctx.render = () => { frameNo++; camera.updateMatrixWorld(); fitNear(); scene.fog.far = fogFar * (1 + smooth(130, 520, camera.position.y) * (W.far < 3000 ? 1.5 : .15)); // bad weather hugs the ground, so flying stays playable
    if (useShadow) fitShadow(); else { sun.target.position.set(0, 0, 0); sun.position.copy(lightV).multiplyScalar(1000); } if (post) post.render(exposure, env.night, filmed()); else renderer.render(scene, camera); };

  relight(); refreshEnv(0);
  ctx.services.sky = { sun, hemi, moonDir: moonV, lightDir: lightV, weather: W, post, shadowCache: cache, get exposure() { return exposure; }, /** Jump to the current env.weather without a transition. */ settle() { Object.assign(W, newWeather(env.weather)); relight(); refreshEnv(9); } };
  return {
    update(dt) {
      env.time = ((env.time + env.timeSpeed * dt) % 24 + 24) % 24; stepWeather(W, env.weather, dt); relight(); refreshEnv(dt);
      const w = env.wind; U.uWindT.value += dt * (.004 + .012 * w); if (dt > 0) { camVel.subVectors(camera.position, camPrev).divideScalar(dt); if (camVel.lengthSq() > 3600) camVel.set(0, 0, 0); } camPrev.copy(camera.position);
      stepDrops(rain, W.rain, dt, 1 + 5 * w, .4 + 2 * w); stepDrops(snow, W.snow, dt, .3 + 2.2 * w, .2 + w);
    },
  };
}
