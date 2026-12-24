// Sound for Lëtz Roll: everything is synthesised (audio/synth.js) in a worker, mixed by audio/director.js. Nothing plays before the first click or key.
// Settings: ctx.settings.volume 0–1, ctx.settings.music true|false (read live). Service: audio {start(), state, stats, check(name, seconds)}.
import { createPlace } from './audio/place.js';
import { createEngine, toBuffer } from './audio/engine.js';
import { createDirector } from './audio/director.js';
export default async function create(ctx) {
  const { settings, state, env, services, events, input, camera } = ctx; settings.music ??= true;
  const place = createPlace(ctx.world, ctx.ground), sounds = new Map(), cam = { x: 0, y: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: -1 };
  const view = { cam, env, settings, player: state.player, mode: 'title', paused: false, brake: false, cars: null, trams: null, trains: null, people: null, squares: null, fountains: null };
  const look = () => { const e = camera.matrixWorld.elements, r = Math.hypot(e[0], e[2]) || 1, f = Math.hypot(e[8], e[10]); cam.x = e[12]; cam.y = e[13]; cam.z = e[14]; cam.rx = e[0] / r; cam.rz = e[2] / r; if (f > .05) { cam.fx = -e[8] / f; cam.fz = -e[10] / f; } view.mode = state.mode; view.paused = !!state.paused; view.brake = input.keys.has('KeyS') || input.keys.has('ArrowDown'); };
  const link = () => { view.cars = services.traffic?.cars ?? null; view.trams = services.rail?.trams ?? null; view.trains = services.rail?.trains ?? null; view.people = services.people?.list ?? null; view.squares = services.market?.squares ?? null; view.fountains = services.water?.fountains ?? null; };

  // samples: made once, off the main thread
  let making = null; const add = s => { sounds.set(s.name, toBuffer(s)); if (s.name === 'room') E?.setRoom(sounds.get('room')); };
  const prepare = () => making ??= new Promise(done => {
    const here = async () => { const { ORDER, make } = await import('./audio/synth.js'); for (const n of ORDER) if (!sounds.has(n)) { add(make(n)); await new Promise(r => setTimeout(r, 30)); } done(); };
    try { const w = new Worker(new URL('./audio/worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { if (e.data) add(e.data); else { w.terminate(); done(); } }; w.onerror = e => { e.preventDefault?.(); w.terminate(); here(); }; } catch { here(); }
  });

  let ac = null, E = null, D = null, resting = 0;
  function start() { // from a user gesture
    if (document.hidden) return; prepare(); if (!ac) { const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!AC) return; ac = new AC({ latencyHint: 'interactive' }); E = createEngine(ac, sounds); if (sounds.has('room')) E.setRoom(sounds.get('room')); D = createDirector(E, place, (Date.now() / 864e5) | 0); E.set.fade(1, .4); }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  const gesture = () => { if (!ac || ac.state !== 'running') start(); }; for (const e of ['pointerup', 'pointerdown', 'keydown', 'touchend']) addEventListener(e, gesture, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; clearTimeout(resting); if (document.hidden) { E.set.fade(0, .05); resting = setTimeout(() => ac.suspend(), 350); } else ac.resume().then(() => E.set.fade(1, .3)).catch(() => {}); });
  // volume, pause and the band keep going while the game loop stands still
  setInterval(() => { if (!ac || ac.state !== 'running' || document.hidden) return; look(); link(); D.keep(view); }, 200);
  for (const e of ['bell', 'crash', 'land', 'quest', 'collect', 'dock', 'photo', 'mode', 'sound']) events.on(e, d => { if (ac?.state === 'running') D.fire(e, d, view); });
  events.on('ready', () => setTimeout(prepare, 400));
  services.audio = { start, get state() { return ac?.state ?? 'off'; }, get stats() { return E?.stats ?? null; }, get director() { return D; }, place, sounds, prepare, /** Render a scripted scene offline and measure it. */ check: async (...a) => { await prepare(); return (await import('./audio/check.js')).check(ctx, place, sounds, ...a); } };
  return { update(dt) { if (!D || ac.state !== 'running') return; look(); D.tick(view, dt); } };
}
