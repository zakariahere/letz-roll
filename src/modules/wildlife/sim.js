// Animal behaviour: walking and scattering flocks, swimmers, circling jackdaws, a hovering kestrel, cats and squirrels.
// Pure logic without three.js. `out(kind, …)` receives one row for each animal that should be drawn.
import { rng, clamp, lerp } from '../../core/util.js';
import { AERIES, KESTREL } from './sites.js';

const TAU = Math.PI * 2, turn = (a, b, m) => { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + clamp(d, -m, m); }, GROUND = 0, FLY = 1, LAND = 2;
export function createSim(sites, env = {}) {
  const { flocks, waters, woods, light } = sites, R = rng(4711), rnd = (a, b) => a + (b - a) * R(), blocked = env.blocked ?? (() => false), height = env.height ?? (() => 0);
  const stats = { birds: 0, active: 0, flying: 0 }, seen = { cx: 0, cy: 0, cz: 0 };
  for (const f of flocks) {
    f.crow = f.kind === 'crow'; f.birds = []; f.alarm = 0; f.next = 40 + R() * 80; f.ang = R() * TAU; f.home = 0; f.taken = new Set();
    hub(f); for (let i = 0; i < f.n; i++) { const s = freeSpot(f, {}), p = f.spots[s]; f.birds.push({ x: p[0] + rnd(-.5, .5), y: p[1], z: p[2] + rnd(-.5, .5), vx: 0, vy: 0, vz: 0, yaw: R() * TAU, st: GROUND, act: 0, t: R() * 4, tx: p[0], ty: p[1], tz: p[2], open: 0, ph: R() * TAU, amp: 1, walk: 0, pitch: 0, roll: 0, hp: 0, hy: 0, seed: R(), light: f.light, scale: (f.crow ? 1 : .94) + R() * .12, sp: R(), ox: rnd(-1, 1), oy: rnd(-1, 1), oz: rnd(-1, 1), hid: false, wait: 0 }); }
  }
  for (const w of waters) { w.birds = []; for (let i = 0; i < w.ducks + w.swans; i++) { const s = w.good[Math.floor(R() * w.good.length)], p = w.spots[s]; w.birds.push({ swan: i >= w.ducks, x: p[0], y: p[1], z: p[2], yaw: R() * TAU, at: s, to: s, v: 0, act: 0, t: R() * 6, ph: R() * TAU, hp: 0, hy: 0, pitch: 0, open: 0, amp: 0, fly: 0, seed: R(), scale: i >= w.ducks ? .93 + R() * .12 : .94 + R() * .1, bob: R() * 9 }); } }
  const aeries = AERIES.map(([name, x, z, r, y, n], k) => ({ name, x, z, r, y, scare: 0, ang: k * 1.3, dir: k % 2 ? 1 : -1, birds: Array.from({ length: Math.round(n * (env.density ?? 1)) }, () => ({ x: x + rnd(-20, 20), y: y + rnd(-6, 6), z: z + rnd(-20, 20), vx: rnd(-5, 5), vy: 0, vz: rnd(-5, 5), yaw: 0, ph: R() * TAU, amp: 1, roll: 0, pitch: 0, glide: 0, ox: rnd(-1, 1), oy: rnd(-1, 1), oz: rnd(-1, 1), seed: R(), scale: R() < .85 ? .72 : 1, sp: R() })) }));
  const kes = { i: 0, x: KESTREL[0][0], y: KESTREL[0][2], z: KESTREL[0][1], yaw: 0, st: 'hover', t: 12, ph: 0, pitch: 0, roll: 0, amp: 1, open: 1, fan: .3, vx: 0, vz: 0 };
  const cats = [], squirrels = [];
  for (const w of woods) { const n = Math.max(1, Math.round(2.4 * (env.density ?? 1))); for (let i = 0; i < n; i++) { const t = w.trees[Math.floor(R() * w.trees.length)], a = R() * TAU; squirrels.push({ w, tree: t, x: t.x + Math.cos(a) * 1.4, y: height(t.x + Math.cos(a) * 1.4, t.z + Math.sin(a) * 1.4, t.y + .5), z: t.z + Math.sin(a) * 1.4, tx: t.x, tz: t.z, yaw: R() * TAU, st: 'sit', t: R() * 5, open: 1, ph: 0, walk: 0, climb: 0, ang: 0, seed: R(), scale: .95 + R() * .15, pitch: 0, hp: 0 }); } }
  /** Wall tops come from the walls module once it has built them: [x0,y0,z0,x1,y1,z1] */
  function addCats(tops, max) { const used = []; for (const s of tops) { const x = (s[0] + s[3]) / 2, z = (s[2] + s[5]) / 2; if (cats.length >= max) break; if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < 26)) continue; used.push([x, z]); const u = R(); cats.push({ s, u, L: Math.hypot(s[3] - s[0], s[5] - s[2]), dir: R() < .5 ? 1 : -1, x: lerp(s[0], s[3], u), y: lerp(s[1], s[4], u), z: lerp(s[2], s[5], u), yaw: R() * TAU, face: R() * TAU, st: R() < .65 ? 'sit' : 'walk', t: rnd(4, 20), open: 1, ph: 0, walk: 0, hy: 0, hp: 0, seed: R(), scale: .95 + R() * .12, light: light(x, z) }); } }

  // --- flying: steer towards a wish point, keep apart, flap on the climb, glide on the way down
  function fly(b, wx, wy, wz, speed, dt, crow) {
    const dx = wx - b.x, dy = wy - b.y, dz = wz - b.z, d = Math.hypot(dx, dy, dz) || 1, ox = b.vx, oz = b.vz, k = Math.min(1, dt * 2.6); b.vx += (dx / d * speed - b.vx) * k; b.vy += (clamp(dy / d * speed, -5.5, 5) - b.vy) * k; b.vz += (dz / d * speed - b.vz) * k;
    b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const h = Math.hypot(b.vx, b.vz); if (h > .4) { const y = Math.atan2(b.vx, b.vz), t = Math.atan2(Math.sin(y - b.yaw), Math.cos(y - b.yaw)); b.yaw = turn(b.yaw, y, dt * 7); b.roll += (clamp(-t * 5, -.95, .95) - b.roll) * Math.min(1, dt * 5); }
    b.pitch += (clamp(-b.vy * .09, -.55, .45) - b.pitch) * Math.min(1, dt * 5); b.open = Math.min(1, b.open + dt * 7); b.walk = 0; b.hp = -b.pitch * .6; b.hy = 0;
  }
  function apart(list, dt, r = .85) { for (let i = 0; i < list.length; i++) { const a = list[i]; if (a.st === GROUND || a.hid) continue; for (let j = i + 1; j < list.length; j++) { const b = list[j]; if (b.st === GROUND || b.hid) continue; const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z, d = x * x + y * y + z * z; if (d > r * r || d < 1e-6) continue; const f = (r / Math.sqrt(d) - 1) * dt * 7; a.vx += x * f; a.vy += y * f * .6; a.vz += z * f; b.vx -= x * f; b.vy -= y * f * .6; b.vz -= z * f; } } }
  /** Birds feed close together: each flock has a hub that moves when it is put up. */
  function hub(f, T) { let b = f.spots[0], m = -1; for (let i = 0; i < 6; i++) { const p = f.spots[Math.floor(R() * f.spots.length)], d = T ? Math.min(25, Math.hypot(p[0] - T.x, p[2] - T.z)) : 0, v = d + R() * 8 - Math.hypot(p[0] - f.x, p[2] - f.z) * .25; if (v > m || i === 0) { m = v; b = p; } } f.hub = b; }
  function freeSpot(f, view) { let best = 0, bs = -1e9; for (let i = 0; i < 14; i++) { const s = Math.floor(R() * f.spots.length), p = f.spots[s]; let v = R() * 9 - Math.hypot(p[0] - f.hub[0], p[2] - f.hub[2]) * (f.crow ? .5 : 1) + (f.taken.has(s) ? -9 : 0); if (view.threat) v += Math.min(14, Math.hypot(p[0] - view.threat.x, p[2] - view.threat.z)); if (v > bs) { bs = v; best = s; } } return best; }
  function launch(b, f, tx, tz, hard) { b.st = FLY; b.t = rnd(6, 11) + (f.crow ? 2 : 0); b.wait = hard ? R() * .22 : R() * 1.4; const a = tx === undefined ? R() * TAU : Math.atan2(b.x - tx, b.z - tz) + rnd(-.8, .8); b.lx = Math.sin(a); b.lz = Math.cos(a); }
  function scatter(f, x, z, r, hard = true) { let n = 0; for (const b of f.birds) if (b.st === GROUND && !b.hid && Math.hypot(b.x - x, b.z - z) < r) { launch(b, f, x, z, hard); n++; } if (n) { hub(f, { x, z }); f.alarm = Math.min(1, f.alarm + n / f.n * 1.6); f.ang = Math.atan2(f.z - z, f.x - x); } return n; }

  function stepFlock(f, dt, view, far) {
    const T = view.threat, night = view.night; let up = 0, n = 0; f.next -= dt; f.ang += dt * (f.crow ? .5 : .72) * (f.seed % 2 ? 1 : -1); f.alarm = Math.max(0, f.alarm - dt * .25); const d0 = Math.hypot(f.x - view.cx, f.z - view.cz);
    if (T && Math.hypot(T.x - f.x, T.z - f.z) < f.R + 14) { const sp = T.speed ?? 3, r = clamp(1.6 + sp * .62, 1.6, f.crow ? 9 : 6.5); let k = 0; for (const b of f.birds) if (b.st === GROUND && !b.hid && Math.abs(b.y - T.y) < 4) { const x = b.x - T.x, z = b.z - T.z, d = Math.hypot(x, z); if (d < r) { if (sp > 1.4 || d < .9) { launch(b, f, T.x - (T.vx ?? 0) * .3, T.z - (T.vz ?? 0) * .3, true); k++; } else if (b.act !== 3) { b.act = 3; b.t = .8; b.tx = b.x + x / d * 2.2; b.tz = b.z + z / d * 2.2; } } } if (k) { hub(f, T); f.alarm = Math.min(1, f.alarm + k * .09); f.ang = Math.atan2(f.z - T.z, f.x - T.x); if (f.alarm > .3) for (const b of f.birds) if (b.st === GROUND && R() < f.alarm * .28) launch(b, f, T.x, T.z, false); } }
    if (f.next < 0) { f.next = rnd(70, 150); hub(f); if (night < .4 && d0 < 170) for (const b of f.birds) if (R() < .85) launch(b, f, undefined, undefined, false); }
    const alt = f.roof + (f.crow ? 6 : 5), wide = f.crow ? 24 : Math.max(16, Math.min(28, f.R * .75));
    for (const b of f.birds) {
      n++; const away = b.sp < night * .72; if (b.hid) { if (!away && Math.hypot(b.x - view.cx, b.z - view.cz) > 60) { const p = f.spots[freeSpot(f, view)]; b.x = p[0]; b.y = p[1]; b.z = p[2]; b.hid = false; b.st = GROUND; b.open = 0; b.act = 0; b.t = 1; } continue; }
      if (away && b.st === GROUND && d0 > 75) { b.hid = true; continue; }
      if (b.st === GROUND) {
        b.t -= dt; b.open = Math.max(0, b.open - dt * 5); b.roll = 0; b.amp = 1; let v = 0, hp = 0, pt = 0, hy = 0;
        if (b.act === 1 || b.act === 3) { const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz); v = b.act === 3 ? 1.0 : f.crow ? .5 : .42; if (d < .12 || b.t < 0) { b.act = R() < .6 ? 2 : 0; b.t = rnd(.8, 3); v = 0; } else { b.yaw = turn(b.yaw, Math.atan2(dx, dz), dt * 6); const c = Math.cos(Math.atan2(dx, dz) - b.yaw); if (c > .3) { const nx = b.x + Math.sin(b.yaw) * v * dt, nz = b.z + Math.cos(b.yaw) * v * dt; if (blocked(nx, nz, b.y)) { b.t = 0; b.tx = b.x; b.tz = b.z; } else { b.x = nx; b.z = nz; b.y = height(nx, nz, b.y + .3); } } else v = .1; } }
        else if (b.act === 2) { b.ph += dt * 1; const q = (b.t * 1.9 + b.sp * 7) % 1, k = q < .5 ? Math.sin(q * TAU) : 0; hp = .5 + k * .75; pt = .30 + k * .38; if (b.t < 0) { b.act = 1; b.t = rnd(1.2, 5); const p = f.spots[freeSpot(f, view)], d = Math.hypot(p[0] - b.x, p[2] - b.z), l = Math.min(1, rnd(1, 4) / (d || 1)); b.tx = lerp(b.x, p[0], l); b.tz = lerp(b.z, p[2], l); } }
        else { hy = Math.round(Math.sin(b.t * 1.7 + b.sp * 9) * 1.6) * .55; if (b.t < 0) { b.act = R() < .55 ? 2 : 1; b.t = rnd(1, 4); const a = R() * TAU, l = rnd(.8, 3); b.tx = b.x + Math.cos(a) * l; b.tz = b.z + Math.sin(a) * l; } if (night > .6) { hp = .5; hy = 0; } }
        b.walk += (Math.min(1, v * 2.4) - b.walk) * Math.min(1, dt * 10); b.ph += v * dt * (f.crow ? 17 : 27); b.hp += (hp - b.hp) * Math.min(1, dt * 16); b.pitch += (pt - b.pitch) * Math.min(1, dt * 14); b.hy += (hy - b.hy) * Math.min(1, dt * 14);
      } else {
        up++; const freq = f.crow ? 24 : 40;
        if (b.wait > 0) { b.wait -= dt; b.hp += (-.2 - b.hp) * Math.min(1, dt * 12); continue; }
        if (b.open < .3 && b.st === FLY && b.vy < 1) { b.vy = 3.2; b.vx = b.lx * 3; b.vz = b.lz * 3; if (!f.sfx) { f.sfx = 1; stats.takeoff = f; } }
        b.t -= dt; const px = b.x - f.x, pz = b.z - f.z, pd = Math.hypot(px, pz);
        if (b.st === FLY) {
          const low = b.y < f.roof + 1.5, rad = low ? Math.min(wide, f.clear * .72) : wide, a = f.ang + b.ox * .35; let wx = f.x + Math.cos(a) * rad + b.oz * 3.4, wz = f.z + Math.sin(a) * rad + b.ox * 3.4, wy = alt + b.oy * 2 + Math.sin(f.ang * 1.7) * 2.5; if (low) { wy = b.y + 14; if (pd > f.clear * .8) { wx = f.x; wz = f.z; } else if (b.y < f.y + 3) { wx = b.x + b.lx * 9; wz = b.z + b.lz * 9; } }
          fly(b, wx, wy, wz, f.crow ? 9 : 11, dt); b.ph += dt * (low || b.vy > .6 ? freq : freq * .72); const glide = !low && Math.sin(b.t * 1.3 + b.sp * 6) > .55; b.amp += ((glide ? .06 : low ? 1.15 : .72) - b.amp) * Math.min(1, dt * 7);
          if (b.t < 0) { if (away && d0 > 40 && !far) { b.t = 3; if (Math.hypot(b.x - view.cx, b.z - view.cz) > 55) { b.hid = true; } } else { b.st = LAND; const s = freeSpot(f, view), p = f.spots[s]; f.taken.delete(b.spot); f.taken.add(s); b.spot = s; b.tx = p[0] + rnd(-.4, .4); b.tz = p[2] + rnd(-.4, .4); b.ty = p[1]; b.t = 14; } }
        } else {
          const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), above = b.y - b.ty, high = b.y > f.roof - 1; let wy = b.ty + Math.min(above, Math.max(.0, d * .75)); let wx = b.tx, wz = b.tz; if (high && d > f.clear * .8 && pd > f.clear * .7) { wx = f.x; wz = f.z; wy = b.y - 1; } const sp = clamp(1.1 + Math.hypot(d, above) * .9, 1.2, f.crow ? 8 : 9.5); fly(b, wx, wy, wz, sp, dt); const near = d + above < 2.6; if (near) { b.pitch += (-.75 - b.pitch) * Math.min(1, dt * 9); b.amp += (1.1 - b.amp) * Math.min(1, dt * 9); b.x += dx * Math.min(1, dt * 1.5); b.z += dz * Math.min(1, dt * 1.5); } else b.amp += (.18 + (Math.sin(b.t * 5 + b.sp * 9) > .3 ? .5 : 0) - b.amp) * Math.min(1, dt * 7);
          b.ph += dt * freq * (near ? 1 : .8); if (b.y <= b.ty + .06 || b.t < 0) { b.st = GROUND; b.act = 0; b.t = rnd(.4, 2); b.y = height(b.x, b.z, b.ty + .5); b.vx = b.vy = b.vz = 0; b.light = light(b.x, b.z); }
        }
        const g = b.y < f.roof + 1 ? height(b.x, b.z, b.y) + .05 : -1e9; if (b.y < g) { b.y = g; b.vy = Math.max(0, b.vy); }
        if (b.y < f.roof && ((b.cnt = (b.cnt ?? 0) + 1) & 1) && blocked(b.x, b.z, b.y)) { b.vx = -px * 1.2; b.vz = -pz * 1.2; const l = Math.hypot(b.vx, b.vz) || 1; b.vx *= 6 / l; b.vz *= 6 / l; b.x += b.vx * dt * 2; b.z += b.vz * dt * 2; b.vy = Math.max(b.vy, 3); }
      }
    }
    if (up > 1) apart(f.birds, dt); if (!up) f.sfx = 0; stats.flying += up; stats.active += n;
  }

  function stepWater(w, dt, view) {
    const T = view.threat; for (const b of w.birds) {
      b.t -= dt; b.ph += dt * (b.fly ? 34 : 1); const S = w.spots, hot = T && Math.hypot(T.x - b.x, T.z - b.z) < (b.swan ? 3.5 : 6) && (T.speed ?? 0) > 1 && Math.abs(T.y - b.y) < 6;
      if (hot && !b.flee) { b.flee = 4; let s = b.at, m = -1; for (const j of w.links[b.at]) { const d = Math.hypot(S[j][0] - T.x, S[j][2] - T.z); if (d > m) { m = d; s = j; } } b.to = s; b.act = 1; if (!b.swan) stats.quack = b; } b.flee = Math.max(0, (b.flee ?? 0) - dt);
      let v = 0, hp = 0, pitch = 0, hy = 0; const p = S[b.to], dx = p[0] - b.x, dz = p[2] - b.z, d = Math.hypot(dx, dz);
      if (b.act === 1) { if (d < .4) { b.at = b.to; b.act = view.night > .6 ? 3 : R() < .5 ? 2 : R() < .5 ? 0 : 1; b.t = rnd(3, 9); if (b.act === 1) pick(w, b); } else { b.yaw = turn(b.yaw, Math.atan2(dx, dz), dt * (b.flee ? 3 : b.swan ? .7 : 1.4)); v = b.flee ? 1.25 : b.swan ? .34 : .30; v *= Math.max(.15, Math.cos(Math.atan2(dx, dz) - b.yaw)); } }
      else if (b.act === 2) { if (b.swan) hp = 1.0 + .25 * Math.sin(b.t * 2); else { const k = Math.min(1, Math.max(0, Math.sin(b.t * 1.1 + b.sp0 * 4 || 0)) * 2.2); pitch = 1.25 * k; } if (b.t < 0) { b.act = 1; pick(w, b); } }
      else if (b.act === 3) { hy = 2.5; hp = .35; if (b.t < 0) { b.t = 9; if (view.night < .5) { b.act = 1; pick(w, b); } } }
      else { hy = Math.sin(b.t * .9 + b.seed * 9) * .7; if (b.t < 0) { b.act = 1; pick(w, b); } }
      b.v += (v - b.v) * Math.min(1, dt * 2); b.x += Math.sin(b.yaw) * b.v * dt; b.z += Math.cos(b.yaw) * b.v * dt; b.y += ((b.act === 1 ? lerp(p[1], S[b.at][1], clamp(d / 20, 0, 1)) : S[b.at][1]) - b.y) * Math.min(1, dt); b.hp += (hp - b.hp) * Math.min(1, dt * 3); b.hy += (hy - b.hy) * Math.min(1, dt * 3); b.pitch += (pitch - b.pitch) * Math.min(1, dt * 4);
    }
  }
  const pick = (w, b) => { const l = w.links[b.at]; b.to = l.length ? l[Math.floor(R() * l.length)] : b.at; };
  const away = (T, x, z, r) => T && Math.hypot(T.x - x, T.z - z) < r;

  function step(dt, view, out) {
    const { cx, cz, cy } = view, V = view.scale ?? 1, night = view.night, reach = 230 * V; stats.active = stats.flying = 0; stats.takeoff = stats.quack = null;
    const see = (x, y, z, r, far) => { const dx = x - cx, dy = y - cy, dz = z - cz, d = dx * dx + dy * dy + dz * dz; if (d > far * far) return false; const p = dx * view.fx + dy * view.fy + dz * view.fz; return d < 625 || (p > 0 && p * p > d * .30) ; };
    for (const f of flocks) { const d = Math.hypot(f.x - cx, f.z - cz, (f.y - cy) * .8); if (d > reach + f.R + 60) continue; stepFlock(f, dt, view, d > reach); for (const b of f.birds) if (!b.hid && see(b.x, b.y, b.z, 1, (b.st ? 340 : 170) * V)) out(f.crow ? 'corvid' : 'pigeon', b.x, b.y - .13 * b.open * b.scale, b.z, b.yaw, b.open, b.ph, b.amp, b.walk, b.pitch, b.roll, b.hp, b.hy, b.seed, b.light, b.scale, 0); }
    for (const w of waters) { const d = Math.hypot(w.x - cx, w.z - cz, w.y - cy); if (d > 330 * V + w.R) continue; stepWater(w, dt, view); for (const b of w.birds) if (see(b.x, b.y, b.z, 1, (b.swan ? 420 : 230) * V)) out(b.swan ? 'swan' : 'duck', b.x, b.y + .012 * Math.sin(view.t * 1.6 + b.bob) - (b.swan ? .015 : 0), b.z, b.yaw, 0, b.ph, 0, 0, b.pitch, .025 * Math.sin(view.t * 1.1 + b.bob), b.hp, b.hy, b.seed, w.light, b.scale, 0); }
    if (night < .85) for (const a of aeries) {
      const d = Math.hypot(a.x - cx, a.z - cz, a.y - cy); if (d > 620 * V) continue; a.scare = Math.max(0, a.scare - dt); a.ang += dt * a.dir * (.16 + a.scare * .05); const lx = a.x + Math.cos(a.ang) * a.r, lz = a.z + Math.sin(a.ang * 1.3) * a.r * .8, ly = a.y + Math.sin(a.ang * 2.1) * 7 + a.scare * 1.5;
      for (const b of a.birds) { const t = view.t + b.sp * 40, sw = 9 + a.scare * 3; fly(b, lx + b.ox * sw + Math.sin(t * .7) * 6, ly + b.oy * 5 + Math.sin(t * .43) * 3, lz + b.oz * sw + Math.cos(t * .6) * 6, 8.5 + b.sp * 1.5, dt, true); const g = Math.sin(t * .8 + b.sp * 6) > .1 && b.vy < 1; b.amp += ((g ? .05 : .8) - b.amp) * Math.min(1, dt * 5); b.ph += dt * (b.scale < .85 ? 29 : 21); b.open = 1; }
      apart(a.birds, dt, 1.6); for (const b of a.birds) if (see(b.x, b.y, b.z, 1, 620 * V)) out('corvid', b.x, b.y, b.z, b.yaw, 1, b.ph, b.amp, 0, b.pitch, b.roll, b.hp, 0, b.seed, .1, b.scale, .25);
    }
    if (night < .6) { // the kestrel hangs head to wind, slides to another post, hangs again
      const k = kes, P = KESTREL[k.i]; if (Math.hypot(k.x - cx, k.z - cz) < 700 * V) {
        k.t -= dt; const wind = Math.atan2(-.8, -.45); if (k.st === 'hover') { k.x = P[0] + Math.sin(view.t * .7) * .35 + Math.sin(view.t * 1.9) * .1; k.z = P[1] + Math.cos(view.t * .6) * .3; k.y += (P[2] + Math.sin(view.t * .5) * .8 - k.y) * Math.min(1, dt * 1.5); k.yaw = turn(k.yaw, wind, dt * 2); k.pitch += (-.42 - k.pitch) * Math.min(1, dt * 3); k.roll *= 1 - Math.min(1, dt * 3); k.fan += (.9 - k.fan) * Math.min(1, dt * 3); k.amp += (.62 - k.amp) * Math.min(1, dt * 4); k.ph += dt * 34; k.hp += ((.62) - (k.hp ?? 0)) * Math.min(1, dt * 3); k.hp ??= 0; if (k.t < 0) { k.st = 'glide'; k.i = (k.i + 1 + Math.floor(R() * (KESTREL.length - 1))) % KESTREL.length; k.vx = k.vz = k.vy = 0; } }
        else { k.vy ??= 0; const d = Math.hypot(P[0] - k.x, P[1] - k.z); fly(k, P[0], P[2] + Math.min(0, (12 - d) * .08), P[1], clamp(d * .5, 2.5, 13), dt); k.fan += (0 - k.fan) * Math.min(1, dt * 3); const g = Math.sin(view.t * 1.1) > -.3; k.amp += ((g ? .05 : .7) - k.amp) * Math.min(1, dt * 5); k.ph += dt * 30; if (d < 1.4) { k.st = 'hover'; k.t = rnd(14, 26); } }
        k.hp = Number.isFinite(k.hp) ? k.hp : 0; if (see(k.x, k.y, k.z, 1, 700 * V)) out('kestrel', k.x, k.y, k.z, k.yaw, 1, k.ph, k.amp, 0, k.pitch, k.roll, k.hp, 0, .5, .05, 1.2, k.fan * 1.4); }
    }
    const T = view.threat, who = view.watch;
    for (const c of cats) {
      if (Math.hypot(c.x - cx, c.z - cz) > 170 * V) continue; c.t -= dt; const s = c.s, dir = Math.atan2((s[3] - s[0]) * c.dir, (s[5] - s[2]) * c.dir); let v = 0;
      if (away(T, c.x, c.z, 4) && Math.abs(T.y - c.y) < 4 && (T.speed ?? 0) > 2 && c.st !== 'run') { c.st = 'run'; c.t = 2.2; c.dir = (c.x - T.x) * (s[3] - s[0]) + (c.z - T.z) * (s[5] - s[2]) > 0 ? 1 : -1; }
      if (c.st === 'sit') { c.open = Math.min(1, c.open + dt * 1.8); c.yaw = turn(c.yaw, c.face, dt * 1.5); if (c.t < 0) { c.st = 'walk'; c.t = rnd(5, 14); } }
      else { v = c.st === 'run' ? 2.6 : .42; c.open = Math.max(0, c.open - dt * (c.st === 'run' ? 5 : 1.8)); if (c.open > .3) v = 0; else { const m = .25 / Math.max(.3, c.L); c.u += c.dir * v * dt / c.L; if (c.u < m || c.u > 1 - m) { c.u = clamp(c.u, m, 1 - m); c.dir *= -1; if (c.st === 'run') { c.t = 0; } } c.yaw = turn(c.yaw, dir, dt * 5); } if (c.t < 0) { c.st = 'sit'; c.t = rnd(12, 40); c.face = dir + Math.PI / 2 * (R() < .5 ? 1 : -1); } }
      c.x = lerp(s[0], s[3], c.u); c.y = lerp(s[1], s[4], c.u); c.z = lerp(s[2], s[5], c.u); c.ph += v * dt * 13; c.walk += (Math.min(1, v * 2.2) - c.walk) * Math.min(1, dt * 7);
      let hy = Math.sin(view.t * .31 + c.seed * 20) * .9, hp = 0; if (who) { const dx = who.x - c.x, dz = who.z - c.z, d = Math.hypot(dx, dz); if (d < 14) { const a = Math.atan2(Math.sin(Math.atan2(dx, dz) - c.yaw), Math.cos(Math.atan2(dx, dz) - c.yaw)); if (Math.abs(a) < 1.9) { hy = clamp(a, -1.25, 1.25); hp = clamp(-(who.y + 1.2 - c.y - .3) / d, -.6, .6); } } } c.hy += (hy - c.hy) * Math.min(1, dt * 4); c.hp += (hp - c.hp) * Math.min(1, dt * 4);
      if (see(c.x, c.y, c.z, 1, 130 * V)) out('cat', c.x, c.y, c.z, c.yaw, c.open * c.open * (3 - 2 * c.open), c.ph, 0, c.walk, 0, 0, c.hp, c.hy, c.seed, c.light, c.scale, 1);
    }
    if (night < .7) for (const q of squirrels) {
      if (Math.hypot(q.x - cx, q.z - cz) > 110 * V) continue; q.t -= dt; const t = q.tree; let v = 0;
      if (q.st !== 'flee' && q.st !== 'climb' && away(T, q.x, q.z, 7) && (T.speed ?? 0) > 1.2) { q.st = 'flee'; let m = 1e9; for (const o of q.w.trees) { const d = Math.hypot(o.x - q.x, o.z - q.z) + (Math.hypot(o.x - T.x, o.z - T.z) < 4 ? 9 : 0); if (d < m) { m = d; q.tree = o; } } }
      if (q.st === 'sit') { q.open = Math.min(1, q.open + dt * 5); q.hp = .12 * Math.sin(view.t * 17) * (Math.sin(view.t * .8 + q.seed * 9) > 0 ? 1 : 0); if (q.t < 0) { q.st = 'hop'; const o = R() < .3 ? q.w.trees[Math.floor(R() * q.w.trees.length)] : t, a = R() * TAU, r = rnd(1, 4.5); if (Math.hypot(o.x - q.x, o.z - q.z) < 30) q.tree = o; q.tx = q.tree.x + Math.cos(a) * r; q.tz = q.tree.z + Math.sin(a) * r; q.t = 12; } }
      else if (q.st === 'hop' || q.st === 'flee') { q.open = Math.max(0, q.open - dt * 6); q.hp = 0; const run = q.st === 'flee', gx = run ? q.tree.x : q.tx, gz = run ? q.tree.z : q.tz, dx = gx - q.x, dz = gz - q.z, d = Math.hypot(dx, dz); v = run ? 5 : 1.7; if (d < (run ? q.tree.r + .12 : .15) || q.t < -8) { if (run) { q.st = 'climb'; q.climb = 0; q.ang = Math.atan2(q.x - gx, q.z - gz); q.t = rnd(9, 16); } else { q.st = 'sit'; q.t = rnd(2, 7); } v = 0; } else { q.yaw = turn(q.yaw, Math.atan2(dx, dz), dt * 9); let nx = q.x + Math.sin(q.yaw) * v * dt, nz = q.z + Math.cos(q.yaw) * v * dt; if (!run && Math.hypot(nx - q.tree.x, nz - q.tree.z) < q.tree.r + .15) q.t = -9; q.x = nx; q.z = nz; q.y = height(nx, nz, q.y + .5); } }
      else if (q.st === 'climb') { const o = q.tree, top = Math.min(6, o.h * .45), up = q.t > 0; q.climb = clamp(q.climb + (up ? 2.6 : -1.6) * dt, 0, top); v = q.climb > 0 && q.climb < top ? 2 : 0; q.ang += v * dt * .5; q.x = o.x + Math.sin(q.ang) * (o.r * (1 - q.climb * .03) + .03); q.z = o.z + Math.cos(q.ang) * (o.r * (1 - q.climb * .03) + .03); q.y = o.y + q.climb + .1; q.yaw = q.ang + Math.PI; if (!up && q.climb <= 0) { q.st = 'hop'; q.tx = o.x + Math.sin(q.ang) * 2; q.tz = o.z + Math.cos(q.ang) * 2; q.x = o.x + Math.sin(q.ang) * (o.r + .25); q.z = o.z + Math.cos(q.ang) * (o.r + .25); q.y = height(q.x, q.z, o.y + .5); q.t = 10; } }
      const wall = q.st === 'climb' ? (q.t > 0 ? -Math.PI / 2 : -Math.PI / 2) : 0; q.pitch += (wall - q.pitch) * Math.min(1, dt * 14); q.ph += v * dt * (q.st === 'climb' ? 9 : 5.2); q.walk += ((v > 0 ? 1 : 0) - q.walk) * Math.min(1, dt * 12);
      if (see(q.x, q.y, q.z, 1, 95 * V)) out('squirrel', q.x, q.y, q.z, q.yaw, q.open, q.ph, 0, q.walk, q.pitch, 0, q.hp, 0, q.seed, .1, q.scale, 1);
    }
  }
  /** A bell, a crash or a church bell startles everything near it. */
  function startle(x, z, r) { let n = 0; for (const f of flocks) if (Math.hypot(f.x - x, f.z - z) < f.R + r) n += scatter(f, x, z, r); for (const a of aeries) if (Math.hypot(a.x - x, a.z - z) < r + 40) a.scare = 4; return n; }
  return { step, startle, scatter, addCats, flocks, waters, woods, aeries, cats, squirrels, kes, stats };
}
