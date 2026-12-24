// Free flight, landing marker, swooping mode changes, title tour, photo mode. Runs after `bike`, so while riding it only touches the camera during a transition.
import { clamp, damp, lerp, smooth } from '../core/util.js';
import { createFlight, tourPose, unwrap, ease, calmTrack, track, climbOf, FLOOR } from './fly/flight.js';
import { createMarker } from './fly/marker.js';
import { createPhoto } from './fly/photo.js';
const DEG = Math.PI / 180, FOV = 62, DAWN = 8.95, K = 90, newPose = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, fov: FOV });
const copy = (a, b) => { a.x = b.x; a.y = b.y; a.z = b.z; a.yaw = b.yaw; a.pitch = b.pitch; a.roll = b.roll; a.fov = b.fov; return a; };

export default async function create(ctx) {
  const { THREE, camera, state, input, events, ground, collide, env, settings } = ctx, cv = ctx.renderer.domElement;
  const F = createFlight(ground, collide), marker = createMarker(ctx), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cam = newPose(), last = newPose(), live = newPose(), tmp = newPose(), vel = { x: 0, y: 0, z: 0 }, off = { x: 0, y: 0, z: 0 }, eul = new THREE.Euler(0, 0, 0, 'YXZ');
  let yawT = 0, pitchT = 0, gear = 1, tick = 0, modeTick = -9, tr = null, pending = null, target = null, castAt = 0, tourT = 0, clock = null, sweep = null, hinted = false;

  // --- camera <-> pose
  function read(p) { eul.setFromQuaternion(camera.quaternion, 'YXZ'); p.x = camera.position.x; p.y = camera.position.y; p.z = camera.position.z; p.yaw = eul.y; p.pitch = eul.x; p.roll = eul.z; p.fov = camera.fov; return p; }
  function write(p) { camera.position.set(p.x, p.y, p.z); camera.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); if (Math.abs(camera.fov - p.fov) > .01) { camera.fov = p.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); copy(last, p); }
  const moved = () => { read(tmp); return Math.hypot(tmp.x - last.x, tmp.y - last.y, tmp.z - last.z) > .001 || Math.abs(Math.sin((tmp.yaw - last.yaw) / 2)) > .0005 || Math.abs(tmp.pitch - last.pitch) > .001; };
  function adopt(p) { copy(cam, p); yawT = p.yaw; pitchT = p.pitch; vel.x = vel.y = vel.z = off.x = off.y = off.z = 0; }
  adopt(read(last));

  // --- free flight, shared with photo mode
  const ax = (k, n, p) => (k.has(p) ? 1 : 0) - (k.has(n) ? 1 : 0);
  function look(dx, dy) { yawT -= dx * .0032; pitchT = clamp(pitchT - dy * .0032 * (settings.invertY ? -1 : 1), -86 * DEG, 80 * DEG); }
  function flyStep(dt, k, photo) {
    const f = clamp(ax(k, 'KeyS', 'KeyW') + ax(k, 'ArrowDown', 'ArrowUp'), -1, 1), s = clamp(ax(k, 'KeyA', 'KeyD') + ax(k, 'ArrowLeft', 'ArrowRight'), -1, 1), u = clamp((k.has('Space') ? 1 : 0) - (k.has('ControlLeft') || k.has('ControlRight') || k.has('KeyX') ? 1 : 0), -1, 1);
    yawT += ax(k, 'KeyE', 'KeyQ') * 1.3 * dt;
    const agl = cam.y - ground.terrain(cam.x, cam.z), fast = k.has('ShiftLeft') || k.has('ShiftRight') ? 3 : 1, top = photo ? 7 * fast : clamp(34 * gear * clamp(.45 + agl / 130, .45, 2.2) * fast, 4, 260);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), sp = photo ? Math.sin(cam.pitch) : climbOf(cam.pitch), cp = Math.sqrt(1 - sp * sp), m = Math.max(1, Math.hypot(f, s, u)), r = f || s || u ? 3.2 : 2.6;
    vel.x = damp(vel.x, (-sy * cp * f + cy * s) / m * top, r, dt); vel.z = damp(vel.z, (-cy * cp * f - sy * s) / m * top, r, dt); vel.y = damp(vel.y, (sp * f + u * .8) / m * top, r, dt);
    if (!f && !s && !u && Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(vel.z) < .02) vel.x = vel.y = vel.z = 0;
    const x = cam.x, y = cam.y, z = cam.z, vx = vel.x, vy = vel.y, vz = vel.z; F.move(cam, vel, dt);
    // a push out of a wall or off a roof edge is spread over a few frames
    const jx = cam.x - x - vx * dt, jy = cam.y - y - vy * dt, jz = cam.z - z - vz * dt; if (Math.hypot(jx, jy, jz) > .6) { off.x -= jx; off.y -= jy; off.z -= jz; } const q = Math.exp(-9 * dt); off.x *= q; off.y *= q; off.z *= q;
    const y0 = cam.yaw; cam.yaw = damp(cam.yaw, yawT, 13, dt); cam.pitch = damp(cam.pitch, pitchT, 13, dt); const turn = (cam.yaw - y0) / dt, sm = Math.min(1, Math.hypot(vel.x, vel.z) / 60);
    cam.roll = damp(cam.roll, calm || photo ? 0 : clamp(turn * .035 * sm - s * .018 * sm, -.075, .075), 4, dt); cam.fov = damp(cam.fov, photo ? cam.fovT : FOV + (calm ? 0 : 7 * smooth(60, 260, Math.hypot(vel.x, vel.y, vel.z))), photo ? 12 : 3, dt);
    copy(tmp, cam); tmp.x += off.x; tmp.y += off.y; tmp.z += off.z; if (off.x || off.z) tmp.y = Math.max(tmp.y, ground.height(tmp.x, tmp.z, tmp.y) + .8); write(tmp);
  }

  // --- transitions: one swoop from where the camera is to a pose that may itself be moving
  /** o: {to(out) live end pose, focus {x,y,z}|null, dur, p1, p2, done()} */
  function begin(from, o) {
    const a = copy(newPose(), from), b = o.to(newPose()), d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    const path = d > 3 ? o.p1 ? F.plan(a, b, o.p1, o.p2) : F.swoop(a, b) : null, len = path?.len ?? d;
    const focus = path && d > 25 ? o.focus : null, dur0 = o.dur ?? F.timeFor(len); let end = unwrap(b.yaw, a.yaw), yaws = null, pitches = null, dur = dur0;
    if (focus) { // look at the landing spot on the way; the whole turn is planned first and smoothed, so passing overhead never whips the view round
      yaws = new Float64Array(K + 1); pitches = new Float64Array(K + 1); let aim = a.yaw;
      for (let i = 0; i <= K; i++) { const u = i / K; F.along(path, ease(u), tmp); const dx = focus.x - tmp.x, dz = focus.z - tmp.z, h = Math.hypot(dx, dz); if (h > 4) aim = unwrap(Math.atan2(-dx, -dz), aim); yaws[i] = aim; pitches[i] = Math.max(-75 * DEG, Math.atan2(focus.y - tmp.y, Math.max(h, .5))); }
      const far = unwrap(b.yaw, yaws[Math.round(K * .6)]); if (Math.abs(far - a.yaw) < 215 * DEG) end = far; else yaws.fill(end); // never a full spin
      for (let i = 0; i <= K; i++) { const u = i / K, w1 = smooth(0, .45, u), w2 = smooth(.5, 1, u); yaws[i] = lerp(lerp(a.yaw, yaws[i], w1), end, w2); pitches[i] = lerp(lerp(a.pitch, pitches[i], w1), b.pitch, w2); }
      if (!o.dur) dur = Math.max(dur0, Math.abs(end - a.yaw) / (62 * DEG)); const q = o.kind === 'ride' || o.kind === 'drop' ? 2 : 1; calmTrack(yaws, 95 * q * DEG * dur / K); calmTrack(pitches, 70 * q * DEG * dur / K);
    }
    tr = { a, b, path, to: o.to, yaws, pitches, end, dur, u: 0, done: o.done, kind: o.kind, cut: o.cut ?? false }; vel.x = vel.y = vel.z = off.x = off.y = off.z = 0;
  }
  function runTransition(dt) {
    const T = tr; T.u = Math.min(1, T.u + dt / T.dur); const s = ease(T.u), b = T.to(live); live.yaw = unwrap(live.yaw, T.end);
    if (T.path) F.along(T.path, s, cam); else { cam.x = lerp(T.a.x, T.b.x, s); cam.y = lerp(T.a.y, T.b.y, s); cam.z = lerp(T.a.z, T.b.z, s); }
    cam.x += (b.x - T.b.x) * s; cam.y += (b.y - T.b.y) * s; cam.z += (b.z - T.b.z) * s;
    cam.yaw = (T.yaws ? track(T.yaws, T.u) : lerp(T.a.yaw, T.end, s)) + (b.yaw - T.end) * s; cam.pitch = (T.pitches ? track(T.pitches, T.u) : lerp(T.a.pitch, T.b.pitch, s)) + (b.pitch - T.b.pitch) * s;
    cam.roll = lerp(T.a.roll, b.roll, s); cam.fov = lerp(T.a.fov, b.fov, s) + (calm ? 0 : Math.min(9, T.path ? T.path.len * .03 : 0) * Math.sin(Math.PI * s)); write(cam);
    if (T.u >= 1) { tr = null; if (state.mode === 'fly') adopt(cam); T.done?.(); }
  }
  const fixed = p => out => copy(out, p);
  /** Landings are short: about 1.6 s from anywhere. A far start is cut to the last stretch of the approach, in the same direction. */
  const landTime = d => d < 14 ? .5 : clamp(1.15 + d / 700, 1.15, 1.75);
  function shorten(from, b, max = calm ? 45 : 330) {
    const dx = from.x - b.x, dy = from.y - b.y, dz = from.z - b.z, d = Math.hypot(dx, dy, dz); if (d <= max) return from;
    const a = copy(newPose(), from), k = max / d; a.x = b.x + dx * k; a.z = b.z + dz * k; a.y = Math.max(b.y + Math.max(dy * k, max * .45), ground.height(a.x, a.z) + 20, F.roofAt(a.x, a.z, 6) + 15); a.yaw = Math.atan2(a.x - b.x, a.z - b.z); a.pitch = -Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)); a.roll = 0; return a;
  }
  /** Hand the camera to the ride: `hold` keeps the pedals still until the camera is behind the rider. */
  function toRider(from, focus) { const b = read(newPose()), a = shorten(from, b), d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); begin(a, { kind: 'ride', to: read, focus, dur: landTime(d) }); tr.hold = d > 14; }

  // --- landing
  const ptr = { x: innerWidth / 2, y: innerHeight / 2, seen: false }, hitP = { x: 0, y: 0, z: 0, t: 0 }, ray = new THREE.Vector3(), seen = new THREE.Vector3();
  function findTarget(px, py) {
    ray.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(camera).sub(camera.position).normalize();
    const yaw = cam.yaw + Math.PI, h = F.cast(camera.position, ray.x, ray.y, ray.z, hitP); if (!h) return null;
    const floor = ground.terrain(h.x, h.z), onRoof = F.roofAt(h.x, h.z) > floor && h.y > floor + 2.5, near = F.landing(h.x, h.z, yaw, clamp(h.t * .12, 45, 110), onRoof ? floor : h.y); if (!onRoof) return near;
    // Pointing at a roof picks the street beside it, unless that street is out of the picture: then the one behind the building.
    if (near) { seen.set(near.x, near.y, near.z).project(camera); if (seen.z < 1 && Math.abs(seen.x) < .96 && Math.abs(seen.y) < .92) return near; }
    const g = F.cast(camera.position, ray.x, ray.y, ray.z, hitP, false); return (g && F.landing(g.x, g.z, yaw, clamp(g.t * .12, 45, 110), g.y)) || near;
  }
  /** Where the bike's chase camera is expected to sit; the short blend afterwards hides any difference. */
  function chase(L) { const s = Math.sin(L.yaw), c = Math.cos(L.yaw), r = collide.resolve(L.x - s * 5.2, L.z - c * 5.2, .5, L.y + 1), p = newPose(); p.x = r.x; p.z = r.z; p.y = Math.max(L.y + 2.4, ground.height(r.x, r.z, L.y + 1.5) + 1.2); p.yaw = L.yaw + Math.PI; p.pitch = -9 * DEG; return p; }
  function drop(L) {
    if (!L) { events.emit('toast', { text: 'No street to land on here' }); return; }
    target = L; events.emit('sound', { name: 'whoosh' }); const from = read(newPose());
    const to = chase(L); begin(from, { kind: 'drop', to: fixed(to), dur: landTime(Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z)), focus: { x: L.x, y: L.y + 1.2, z: L.z }, done() { marker.landed(); target = null; ctx.setMode('ride', { at: [L.x, L.z], yaw: L.yaw, y: L.y }); } });
  }
  const dropHere = () => drop((ptr.seen && target) || findTarget(innerWidth / 2, innerHeight * .55) || F.landing(cam.x, cam.z, cam.yaw + Math.PI, 160) || F.landing(cam.x, cam.z, cam.yaw + Math.PI, 420));
  function liftOff() { // up and back from the saddle, still looking at the spot we left
    const a = copy(newPose(), last), p = newPose(), sy = Math.sin(a.yaw), cy = Math.cos(a.yaw), f = { x: a.x - sy * 5, y: a.y - 1, z: a.z - cy * 5 };
    const roof = Math.max(ground.height(a.x, a.z, a.y), F.roofAt(a.x + sy * 58, a.z + cy * 58, 12)); p.x = clamp(a.x + sy * 58, -2300, 2300); p.z = clamp(a.z + cy * 58, -2300, 2300); p.y = Math.max(ground.terrain(a.x, a.z) + 58, a.y + 46, roof + 16); p.yaw = a.yaw; p.pitch = Math.max(-17 * DEG, -Math.atan2(p.y - f.y, 64) * .82); // level enough that W flies on over the roofs
    events.emit('sound', { name: 'whoosh' }); begin(a, { kind: 'lift', to: fixed(p), cut: true, dur: 2.3, p1: { x: a.x + sy * 3, y: a.y + 24, z: a.z + cy * 3 }, p2: { x: lerp(a.x, p.x, .6), y: p.y - 4, z: lerp(a.z, p.z, .6) } });
  }

  /** Fly to a pose. yaw and pitch in degrees (three.js yaw, 0 = north); y < 0 means metres above the ground. Resolves on arrival. */
  function goto(x, y, z, yawDeg, pitchDeg = -28, seconds) {
    x = clamp(x, -2300, 2300); z = clamp(z, -2300, 2300); const g = ground.height(x, z), p = newPose(); p.x = x; p.z = z; p.y = Math.max(y == null ? g + 90 : y < 0 ? g - y : y, g + FLOOR, F.roofAt(x, z, 1) + 2);
    if (state.mode !== 'fly') { skipLift = true; ctx.setMode('fly'); skipLift = false; } const from = copy(newPose(), last); p.yaw = yawDeg == null ? Math.atan2(-(x - from.x), -(z - from.z)) : yawDeg * DEG; p.pitch = pitchDeg * DEG; target = null; pending = null;
    return new Promise(done => begin(from, { kind: 'goto', to: fixed(p), cut: true, dur: seconds, done }));
  }
  let skipLift = false;

  // --- modes
  events.on('mode', ({ from, to, at, yaw }) => {
    modeTick = tick; if (photo.on) photo.exit(); pending = null; cv.style.cursor = to === 'fly' ? 'grab' : ''; if (to !== 'fly') { target = null; }
    if (from === 'title' && clock !== null) { if (Math.abs(env.time - clock.at) < .1) sweep = { t: 0, from: env.time, to: clock.start, at: env.time }; clock = null; }
    if (to === 'ride') { tr = null; if (!(ctx.test && from === 'title')) pending = copy(newPose(), last); }
    else if (to === 'fly') {
      if (at && !skipLift) { goto(at[0], -70, at[1] + 90, yaw == null ? 0 : yaw / DEG + 180); return; } if (from === 'ride') { if (!skipLift) liftOff(); } else if (from === 'title') { tr = null; tourPose(tourT + .5, live); tourPose(tourT, tmp); const vx = (live.x - tmp.x) * 2, vy = (live.y - tmp.y) * 2, vz = (live.z - tmp.z) * 2; adopt(last); if (!ctx.test) { vel.x = vx; vel.y = vy; vel.z = vz; } }
      if (!hinted && !ctx.test) { hinted = true; events.emit('toast', { text: 'WASD to fly, Space and X for up and down, Shift for speed. Click a street to ride it.', ms: 7000 }); }
    } else if (to === 'title' && !ctx.test) begin(last, { kind: 'title', to: tour });
  });
  const tour = out => { tourPose(tourT, out); out.roll = 0; out.fov = FOV - 8; return out; };
  function title(dt) {
    tourT += dt * (calm ? .4 : 1);
    if (clock) { if (Math.abs(env.time - clock.at) > .1) clock = null; else clock.at = env.time = DAWN + .45 * (1 - Math.cos(tourT * Math.PI * 2 / 250)); } // stays at dawn until somebody sets the clock
    if (!tr) write(tour(cam));
  }
  if (!ctx.test && state.mode === 'title') { if (!ctx.params.has('time')) { clock = { start: env.time, at: DAWN }; env.time = DAWN; } write(tour(cam)); }

  // --- photo mode
  const photo = createPhoto(ctx, {
    getPose: () => cam, look, fly: (dt, k) => flyStep(dt, k, true), place: () => { const n = ground.nearestRoad(cam.x, cam.z, 120, r => r.name); return n?.road.name; },
    onExit() { if (state.mode === 'ride') pending = copy(newPose(), last); else { const k = copy(newPose(), last); adopt(k); } },
  });

  // --- input
  events.on('key', code => {
    if (state.paused || modeTick === tick) return; // another module already handled this key press
    if (code === 'KeyP' && state.mode !== 'title' && (!tr || tr.cut)) { tr = null; pending = null; marker.hide(); adopt(copy(newPose(), last)); cam.roll = 0; cam.fovT = cam.fov; photo.enter(); }
    else if (code === 'KeyF') { if (state.mode === 'ride') ctx.setMode('fly'); else if (state.mode === 'title') ctx.setMode('fly'); else if (!tr || tr.cut) dropHere(); }
    else if (code === 'Escape' && state.mode === 'ride' && !ctx.services.hud) ctx.setMode('fly'); // with a HUD, Esc is its menu
  });
  let press = null;
  addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.seen = e.target === cv; if (press) press.d += Math.abs(e.movementX) + Math.abs(e.movementY); });
  cv.addEventListener('pointerdown', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.seen = true; press = { d: 0, b: e.button, t: performance.now() }; if (state.mode === 'fly') cv.style.cursor = 'grabbing'; });
  addEventListener('pointerup', e => { const p = press; press = null; if (state.mode === 'fly') cv.style.cursor = 'grab'; if (!p || photo.on || state.paused || state.mode !== 'fly' || p.b !== 0 || p.d > 6 || performance.now() - p.t > 450 || (tr && !tr.cut)) return; drop(findTarget(e.clientX, e.clientY)); });
  document.addEventListener('pointerleave', () => { ptr.seen = false; });
  // Ctrl is "down" here, and Ctrl+S / Ctrl+D are browser shortcuts. Ctrl+W cannot be stopped, so ask before the tab closes.
  addEventListener('keydown', e => { if (e.ctrlKey && state.mode === 'fly' && /^Key[SDAEQF]$|^Space$/.test(e.code)) e.preventDefault(); });
  addEventListener('beforeunload', e => { if (state.mode === 'fly' && (input.keys.has('ControlLeft') || input.keys.has('ControlRight'))) e.preventDefault(); });

  ctx.services.fly = { goto, drop: (x, z) => drop(F.landing(x, z, cam.yaw + Math.PI, 200)), photo, marker, get busy() { return !!tr || !!pending; }, /** true while the rider waits for the camera to come down */ get landing() { return !!pending || !!(tr && tr.kind === 'ride' && tr.hold && tr.u < .86); }, get target() { return target; }, get velocity() { return vel; } };

  return { update(dt) {
    tick++; const m = state.mode, k = input.keys;
    if (sweep) { if (Math.abs(env.time - sweep.at) > .1) sweep = null; else { sweep.t = Math.min(1, sweep.t + dt / 5); sweep.at = env.time = lerp(sweep.from, sweep.to, smooth(0, 1, sweep.t)); if (sweep.t >= 1) sweep = null; } }
    if (m === 'title') { if (!ctx.test) { title(dt); if (tr) runTransition(dt); } return; }
    if (m === 'ride') {
      if (pending) { const p = pending; pending = null; read(live); const pl = state.player.pos, close = Math.hypot(pl.x - live.x, pl.z - live.z) < 25; if (Math.hypot(p.x - live.x, p.y - live.y, p.z - live.z) > .03 || Math.abs(Math.sin((p.yaw - live.yaw) / 2)) > .004) toRider(p, close ? { x: pl.x, y: pl.y + 1.2, z: pl.z } : null); }
      if (!tr && !ctx.test) { read(live); if (Math.hypot(live.x - last.x, live.y - last.y, live.z - last.z) > 12) { const pl = state.player.pos; toRider(copy(newPose(), last), { x: pl.x, y: pl.y + 1.2, z: pl.z }); } } // fast travel or a reset moved the rider
      if (tr) runTransition(dt); else read(last); if (marker.alpha > 0) marker.update(dt, null, camera, false); return;
    }
    if (moved()) { tr = null; adopt(read(tmp)); copy(last, cam); } // a test or another module placed the camera
    const steer = k.has('KeyW') || k.has('KeyS') || k.has('KeyA') || k.has('KeyD') || k.has('Space') || input.mouse.dx || input.mouse.dy;
    if (tr && tr.cut && tr.u > .45 && steer) { const T = tr; tr = null; adopt(copy(newPose(), last)); T.done?.(); }
    if (tr) { runTransition(dt); marker.update(dt, tr && tr.kind === 'drop' && tr.u < .72 ? target : null, camera, false); return; }
    if (input.mouse.wheel) gear = clamp(gear * Math.pow(.86, input.mouse.wheel), .2, 4);
    look(input.mouse.dx, input.mouse.dy); flyStep(dt, k, false);
    castAt -= dt; const dragging = press && press.d > 6; if (!ptr.seen || dragging) target = null; else if (castAt <= 0) { castAt = .07; target = findTarget(ptr.x, ptr.y); }
    marker.update(dt, target, camera, true);
  } };
}
