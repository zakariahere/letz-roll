import * as THREE from 'three';
import { loadWorld } from './core/world.js';
import { createGround } from './core/ground.js';
import { createCollider } from './core/collide.js';
import { emitter, clamp } from './core/util.js';
import { MODULES, BUILD, STEPS, CLAIMERS, mods, claims } from './core/registry.js';
import { VIEWS } from './core/views.js';

const Q = new URLSearchParams(location.search), boot = document.getElementById('boot'), errors = [];
const fail = (w, e) => { errors.push(`${w}: ${e?.stack ?? e}`); console.error(`[${w}]`, e); };
const say = s => { const e = document.getElementById('say'); if (e) e.textContent = s; };
const tier = Q.get('q') ?? localStorage.getItem('lr.quality') ?? 'high';
const quality = { tier, pixelRatio: { low: .75, medium: 1, high: 1.5 }[tier], shadow: { low: 0, medium: 1536, high: 3072 }[tier], view: { low: 900, medium: 1500, high: 2400 }[tier], density: { low: .4, medium: .75, high: 1 }[tier], post: tier !== 'low' };
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', logarithmicDepthBuffer: false, preserveDrawingBuffer: Q.has('test') });
renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio)); renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = quality.shadow > 0; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
document.getElementById('app').append(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .25, 9000);

const now = new Date(), settings = { volume: .7, invertY: false, ...JSON.parse(localStorage.getItem('lr.settings') ?? '{}') };
const ctx = {
  THREE, scene, camera, renderer, quality, settings, params: Q, test: Q.has('test'), ui: document.getElementById('ui'), services: {}, events: emitter(), claimed: new Set(), VIEWS,
  state: { mode: 'title', paused: false, player: { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, speed: 0, lean: 0, cadence: 0, grounded: true, surface: 'asphalt', deck: false } },
  env: { time: Q.has('time') ? +Q.get('time') : 15.2, timeSpeed: Q.has('test') ? 0 : 1 / 60, weather: Q.get('weather') ?? 'clear', night: 0, wet: 0, snow: 0, wind: .3, sunDir: new THREE.Vector3(.4, .7, .5) },
  uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uWind: { value: .3 }, uSunDir: { value: new THREE.Vector3(.4, .7, .5) } },
  input: { keys: new Set(), pressed: new Set(), mouse: { dx: 0, dy: 0, wheel: 0, down: false }, axis: (n, p) => (ctx.input.keys.has(p) ? 1 : 0) - (ctx.input.keys.has(n) ? 1 : 0) },
  render: () => renderer.render(scene, camera),
  setMode(m, data) { const from = ctx.state.mode; ctx.state.mode = m; ctx.events.emit('mode', { from, to: m, ...data }); },
};
/** Distance culling: objects are shown only while the camera is within `far` metres of (x,z) + radius. */
const lods = []; ctx.lod = (obj, x, z, radius, far, near = 0) => { lods.push({ obj, x, z, radius, far, near }); obj.matrixAutoUpdate = false; obj.updateMatrix(); return obj; };
/** Cell helper: split many items into chunk buckets of `size` metres. fn(items, cx, cz) builds one chunk. */
ctx.chunk = (items, size, pos, fn) => { const m = new Map(); for (const it of items) { const [x, z] = pos(it), k = `${Math.floor(x / size)},${Math.floor(z / size)}`; (m.get(k) ?? m.set(k, []).get(k)).push(it); } for (const [k, a] of m) { const [i, j] = k.split(',').map(Number); fn(a, (i + .5) * size, (j + .5) * size); } };
/** Give the browser a frame during long builds. */
let lastYield = performance.now(); const hop = new MessageChannel(), waiting = []; hop.port1.onmessage = () => waiting.shift()?.(); // unlike setTimeout, a message has no 4 ms minimum
ctx.breathe = async force => { if (force || performance.now() - lastYield > 40) { load.tick(); await new Promise(r => { waiting.push(r); hop.port2.postMessage(0); }); lastYield = performance.now(); } };

const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
addEventListener('keydown', e => { if (typing(e)) return; if (!e.repeat) { ctx.input.pressed.add(e.code); ctx.events.emit('key', e.code); } ctx.input.keys.add(e.code); if (/Arrow|Space/.test(e.code)) e.preventDefault(); });
addEventListener('keyup', e => ctx.input.keys.delete(e.code)); addEventListener('blur', () => ctx.input.keys.clear());
const cv = renderer.domElement; cv.addEventListener('pointerdown', e => { ctx.input.mouse.down = true; ctx.events.emit('click', { x: e.clientX, y: e.clientY, button: e.button }); }); addEventListener('pointerup', () => ctx.input.mouse.down = false);
addEventListener('pointermove', e => { if (ctx.input.mouse.down || document.pointerLockElement) { ctx.input.mouse.dx += e.movementX; ctx.input.mouse.dy += e.movementY; } }); cv.addEventListener('wheel', e => { ctx.input.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false }); cv.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); ctx.events.emit('resize'); });

/** While a frame is drawn, hidden branches (two thirds of the city) do not refresh their matrices. They catch up when they are shown again. */
let drawing = false; { const P = THREE.Object3D.prototype, full = P.updateMatrixWorld; P.updateMatrixWorld = function (force) { if (drawing && !this.visible) { if (force) this.matrixWorldNeedsUpdate = true; return; } full.call(this, force); }; }
const live = [], stats = { build: {}, cost: {}, marks: {} };
/** Loading progress: every step has a share of the bar, taken from this machine's last visit when there was one. */
const load = (() => {
  let past = {}; try { past = JSON.parse(localStorage.getItem('lr.load') ?? '{}'); } catch {} const now = {}, bar = boot, pct = document.getElementById('pct'); let plan = [], total = 1, done = 0, cur = null, t0 = 0, shown = 0;
  const cost = k => past[k] ?? STEPS[k]?.[0] ?? 200, draw = f => { const v = (done + (cur ? cost(cur) * f : 0)) / total; if (v === v) shown = Math.max(shown, Math.min(1, v)); /* NaN when a step has nothing to count */ bar?.style.setProperty('--p', shown.toFixed(4)); if (pct) pct.textContent = `${Math.round(shown * 100)}%`; };
  return {
    plan(keys) { plan = keys; total = plan.reduce((a, k) => a + cost(k), 0); },
    step(k) { this.end(); cur = k; t0 = performance.now(); bar?.classList.add('s-' + k); say(`${STEPS[k]?.[1] ?? k}…`); draw(0); },
    /** Inside a step: a known fraction, or an estimate from the time it usually takes. */
    tick(f) { if (cur) draw(f ?? Math.min(.95, (performance.now() - t0) / Math.max(1, cost(cur)))); },
    end() { if (!cur) return; now[cur] = Math.round(performance.now() - t0); done += cost(cur); cur = null; draw(0); },
    save() { this.end(); stats.marks = now; try { localStorage.setItem('lr.load', JSON.stringify({ ...past, ...now })); } catch {} },
  };
})();
/** Hand the shaders of new objects to the driver while the next module is being built. It compiles them on its own threads. */
let warmed = 0; function warm(from = scene.children.slice(warmed)) {
  warmed = scene.children.length; if (!scene.environment) return; const rt = renderer.getRenderTarget(); renderer.setRenderTarget(ctx.services.sky?.post?.main ?? null);
  try { for (const o of from) if (!o.isLight) renderer.compile(o, camera, scene); } catch (e) { fail('compile', e); } renderer.setRenderTarget(rt);
}
/** The same for the depth-only shaders of everything that casts a shadow. */
function warmShadows() {
  if (!renderer.shadowMap.enabled) return; const seen = new Set(), list = [], plain = new THREE.MeshDepthMaterial();
  scene.traverse(o => { if (!o.castShadow || !o.isMesh) return; const m = [o.material].flat()[0], d = o.customDepthMaterial ?? plain, side = m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide), k = `${d.uuid} ${side} ${!!o.isInstancedMesh} ${!!o.isSkinnedMesh}`; if (seen.has(k)) return; seen.add(k); list.push([Object.create(o, { material: { value: d } }), d, side]); });
  const rt = renderer.getRenderTarget(); renderer.setRenderTarget(ctx.services.sky?.post?.main ?? null); try { for (const [o, d, side] of list) { d.side = side; renderer.compile({ traverse: f => f(o), traverseVisible() {} }, camera, scene); } } catch (e) { fail('compile shadows', e); } renderer.setRenderTarget(rt);
}
/** Direct3D finishes a shader only at its first draw with a given vertex layout, which can take a quarter of a second. So draw one object of
    each kind while the loading screen is still up. Without this the game stutters whenever something new comes into view. */
async function rehearse() {
  const all = [], seen = new Set(), cast = [], cache = ctx.services.sky?.shadowCache, was = cache?.on; const kind = o => { const g = o.geometry; let k = `${[o.material].flat().map(m => m.uuid)} ${o.customDepthMaterial?.uuid} ${o.isInstancedMesh} ${o.castShadow} `; for (const n in g.attributes) { const a = g.attributes[n], b = a.array ?? a.data?.array; k += `${n}${b?.constructor.name}${a.itemSize}${a.normalized}`; } return k; };
  scene.traverse(o => { if (o.isLight) return; const draws = (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && o.geometry, g = o.geometry, e = { o, v: o.visible, f: o.frustumCulled, l: o.layers.mask, c: o.count, i: g?.instanceCount }; all.push(e); if (!draws) return; const k = kind(o); if (!seen.has(k)) { seen.add(k); cast.push(e); } });
  if (cache) cache.on = false; const gl = renderer.getContext(), px = new Uint8Array(4);
  try {
    for (let i = 0; i < cast.length; i += 6) {
      const now = new Set(cast.slice(i, i + 6)); for (const e of all) { const { o } = e; o.visible = true; o.layers.mask = now.has(e) ? 1 : 0; if (now.has(e)) { o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; if (o.geometry.isInstancedBufferGeometry && !e.i) o.geometry.instanceCount = 1; } }
      if (cache) { cache.stale = true; ctx.services.sky.sun.shadow.needsUpdate = true; } ctx.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (const e of now) { e.o.frustumCulled = e.f; if (e.o.isInstancedMesh) e.o.count = e.c; if (e.o.geometry.isInstancedBufferGeometry) e.o.geometry.instanceCount = e.i; } load.tick(i / cast.length); await ctx.breathe();
    }
  } catch (e) { fail('rehearse', e); }
  for (const { o, v, l } of all) { o.visible = v; o.layers.mask = l; } if (cache) { cache.on = was; cache.stale = true; } stats.kinds = cast.length;
}
async function start() {
  const t0 = performance.now(), only = Q.get('only')?.split(','), skip = Q.get('skip')?.split(',') ?? [], on = BUILD.filter(m => (!only || only.includes(m)) && !skip.includes(m));
  // the map data and all code are fetched at the same time
  const quiet = p => (p?.catch?.(() => {}), p), code = Object.fromEntries(on.map(m => [m, quiet(mods[`../modules/${m}.js`]?.())])), claimed = CLAIMERS.filter(c => on.includes(c)).map(c => [c, quiet(claims[`../modules/${c}.claims.js`]?.())]);
  load.plan(['data', 'ground', ...on, 'shaders', 'first']); load.step('data'); ctx.world = await loadWorld(undefined, p => load.tick(p)); load.step('ground'); await ctx.breathe(true); ctx.ground = createGround(ctx.world); await ctx.breathe(); ctx.collide = createCollider(ctx.world, ctx.ground);
  for (const [c, p] of claimed) try { for (const id of (await p)?.default ?? []) ctx.claimed.add(id); } catch (e) { fail(c + '.claims', e); }
  const v = VIEWS[Q.get('view')] ?? (Q.has('view') ? Q.get('view').split(',').map(Number) : VIEWS.corniche); setView(v);
  if (!on.includes('sky')) { scene.background = new THREE.Color(0x9fc4e8); scene.fog = new THREE.Fog(0xb8cfe4, 600, 5000); scene.add(new THREE.HemisphereLight(0xdcecff, 0x6b6350, 1.6)); const s = new THREE.DirectionalLight(0xfff0d8, 2.6); s.position.set(400, 700, 500); scene.add(s); }
  const order = m => MODULES.indexOf(m);
  for (const m of on) { if (!code[m]) continue; load.step(m); await ctx.breathe(true); const t = performance.now(); try { const inst = await (await code[m]).default(ctx); if (inst) { live.push([m, inst]); live.sort((a, b) => order(a[0]) - order(b[0])); } } catch (e) { fail(m, e); } stats.build[m] = Math.round(performance.now() - t); if (m !== 'sky') warm(); }
  // wait for the driver without blocking on it
  load.step('shaders'); warmShadows(); warm([scene]); const P = renderer.info.programs, tw = performance.now(); let was = -1; for (;;) { let n = 0; for (const p of P) if (p.isReady()) n++; was = was < 0 ? n : was; load.tick((n - was) / Math.max(1, P.length - was)); if (n === P.length || performance.now() - tw > 60000) break; await new Promise(r => setTimeout(r, 30)); }
  load.step('first'); await rehearse(); stats.load = Math.round(performance.now() - t0); ctx.events.emit('ready'); if (Q.has('mode')) ctx.setMode(Q.get('mode'), { at: Q.has('at') ? Q.get('at').split(',').map(Number) : undefined });
  prev = performance.now(); frame(); await ctx.breathe(true); frame(); stats.shown = Math.round(performance.now() - t0); load.save();
  boot.classList.add('out'); setTimeout(() => boot.remove(), 1250); renderer.setAnimationLoop(frame);
}
function setView([x, y, z, yaw = 0, pitch = 0]) { camera.position.set(x, y < 0 ? ctx.ground.height(x, z) - y : y, z); camera.rotation.set(pitch * Math.PI / 180, yaw * Math.PI / 180, 0, 'YXZ'); camera.updateMatrixWorld(); }
let prev = performance.now(), frames = 0, lodAt = -1, ms = 16;
function step(dt) { // one simulation tick, also driven directly by tests
  ctx.uniforms.uTime.value += dt; const t = ctx.uniforms.uTime.value;
  for (const [m, i] of live) if (i.update) try { const a = performance.now(); i.update(dt, t); stats.cost[m] = (stats.cost[m] ?? 0) * .95 + (performance.now() - a) * .05; } catch (e) { fail(m + '.update', e); i.fails = (i.fails ?? 0) + 1; if (i.fails > 20) i.update = null; }
  ctx.uniforms.uNight.value = ctx.env.night; ctx.uniforms.uWet.value = ctx.env.wet; ctx.uniforms.uSnow.value = ctx.env.snow; ctx.uniforms.uWind.value = ctx.env.wind; ctx.uniforms.uSunDir.value.copy(ctx.env.sunDir);
  ctx.input.pressed.clear(); ctx.input.mouse.dx = ctx.input.mouse.dy = ctx.input.mouse.wheel = 0;
}
function frame() {
  const n = performance.now(), dt = clamp((n - prev) / 1000, .001, .05); ms = ms * .95 + (n - prev) * .05; prev = n; frames++;
  if (!ctx.state.paused) step(dt); if (n - lodAt > 200) { lodAt = n; const c = camera.position; for (const l of lods) { const d = Math.hypot(c.x - l.x, c.z - l.z) - l.radius; l.obj.visible = d < l.far && (l.near <= 0 || d >= l.near); } }
  if (ctx.services.map?.open && frames % 12) return; // the map covers the whole screen
  renderer.info.reset(); drawing = true; try { ctx.render(); } finally { drawing = false; } stats.calls = renderer.info.render.calls; stats.triangles = renderer.info.render.triangles; if (frames === 3) window.__READY = true;
}
window.__game = { ctx, stats, errors, live, step, setView, fps: () => Math.round(1000 / ms), report: () => ({ fps: Math.round(1000 / ms), load: stats.load, shown: stats.shown, scale: ctx.services.sky?.post?.scale, calls: stats.calls, triangles: stats.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, build: stats.build, cost: Object.fromEntries(Object.entries(stats.cost).map(([k, v]) => [k, +v.toFixed(2)])), errors }) };
start().catch(e => { fail('start', e); say('Something broke while loading: ' + e.message); });
