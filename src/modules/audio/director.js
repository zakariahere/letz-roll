// Decides what is heard. Reads a plain `view` of the game each frame and drives the engine; it knows nothing of three.js or the DOM.
import { rng, smooth, clamp, damp } from '../../core/util.js';
import { bikeMix, placeMix } from './mix.js';
import { CATHEDRAL } from './place.js';
import { createPlayer } from './player.js';
import { moodFor } from './score.js';
const CLASS = { car: { n: 5, ref: 6, cut: 95, g: .85 }, tram: { n: 2, ref: 11, cut: 230, g: .9 }, train: { n: 1, ref: 15, cut: 480, g: 1.1 } }, NONE = [];
const ONE = { // positional one-shots: gain, reference distance, reverb
  dog: [.5, 9, .25], duck: [.35, 7, .15], horn: [.45, 14, .35], tram_bell: [.55, 14, .25], church: [.6, 150, .3], bell: [.5, 8, .15], whoosh: [.5, 10, .1], click: [.5, 5, 0], shutter: [.8, 5, .1], boom: [1.1, 240, .55] };
export function createDirector(E, place, seed = 1839) {
  const { bus, loop, play } = E, R = rng(seed), music = createPlayer(E, seed), bed = { tau: .5 };
  const L = { // continuous layers
    low: loop('pink', bus.bike, { type: 'lowpass', f: 170, q: .5 }), hiss: loop('pink', bus.bike, { type: 'bandpass', f: 1500, q: .6 }), bump: loop('cobble', bus.bike, { type: 'lowpass', f: 1800 }), grit: loop('gravel', bus.bike), crunch: loop('crunch', bus.bike, { type: 'lowpass', f: 4200 }), rattle: loop('rattle', bus.bike), motor: loop('moto', bus.bike, { type: 'lowpass', f: 2600, q: .5 }), tick: loop('ticks', bus.bike, { type: 'bandpass', f: 3600, q: 1.8 }), chain: loop('chain', bus.bike), brake: loop('pink', bus.bike, { type: 'bandpass', f: 2100, q: 1.4 }), squeal: loop('squeal', bus.bike),
    air: loop('wind', bus.beds, { type: 'bandpass', f: 400, q: .55, tau: .22 }), hum: loop('wind', bus.beds, { type: 'lowpass', f: 200, q: .3, ...bed }), wash: loop('pink', bus.beds, { type: 'bandpass', f: 520, q: .5, ...bed }), leaves: loop('pink', bus.beds, { type: 'bandpass', f: 3100, q: .45, ...bed }), night: loop('wind', bus.beds, { type: 'bandpass', f: 640, q: 1.6, ...bed }),
    murmur: loop('murmur', bus.beds, { type: 'bandpass', f: 900, q: .45, ...bed }), rain: loop('rain', bus.beds, { type: 'lowpass', f: 9000, ...bed }), river: loop('river', bus.beds, { type: 'lowpass', f: 3000, pan: true, tau: .3 }),
  };
  const voices = {}; for (const [k, c] of Object.entries(CLASS)) voices[k] = Array.from({ length: c.n }, () => ({ l: loop(k, bus.traffic, { type: 'lowpass', f: 3000, q: .4, pan: true, tau: .07 }), t: null, d: 1e9 }));
  const S = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seen: false, rain: 0, tA: 0, tB: 1, tC: 0, tM: 1, crowd: 0, quarter: -1, chimeEnd: 0, guest: false, gust: 0, clock: 0, prevSpeed: 0, decel: 0, brake: false }, last = new Map(), tramRing = { x: 1e9, z: 0 }, A3 = { d: 0, pan: 0, front: 0 }, o = {};
  const hear = (v, x, y, z) => { const dx = x - v.cam.x, dy = y - v.cam.y, dz = z - v.cam.z, h = Math.max(6, Math.hypot(dx, dz)); A3.d = Math.hypot(dx, dy, dz); A3.pan = clamp((dx * v.cam.rx + dz * v.cam.rz) / h, -1, 1) * .8; A3.front = (dx * v.cam.fx + dz * v.cam.fz) / h; return A3; };
  function shotAt(v, name, x, y, z, k = 1, at = 0, rate = 1) { const c = ONE[name]; if (!c) return false; const a = x === undefined ? null : hear(v, x, y ?? v.cam.y, z), g = c[0] * k / (a ? 1 + (a.d / c[1]) ** 1.35 : 1); if (g < .002) return false; o.g = g; o.at = at; o.rate = rate; o.pan = a ? a.pan : 0; o.lp = a ? Math.max(700, 14000 / (1 + a.d / 60) * (a.front < 0 ? .75 : 1)) : 0; o.wet = c[2] * (a ? Math.min(2, .6 + a.d / 80) : .5); o.wetTo = E.send.world; o.to = a ? bus.fx : bus.ui; return play(name, o); }

  function vehicles(v, kind, list) {
    const C = CLASS[kind], V = voices[kind]; let free = null, far = null;
    for (const q of V) { if (q.t && (q.t.gone || q.t.hidden || q.d > C.cut * 1.1 || !list.includes(q.t))) { q.t = null; q.d = 1e9; } if (!q.t && !q.l.on) free = q; if (q.t && (!far || q.d > far.d)) far = q; }
    let best = null, bd = C.cut; for (const c of list) { if (c.hidden || c.gone || (kind === 'car' && (c.len ?? 4) < 2.6)) continue; const dx = c.x - v.cam.x, dz = c.z - v.cam.z; if (Math.abs(dx) > bd + 30 || Math.abs(dz) > bd + 30) continue; const d = dist(c, v); if (d >= bd) continue; let used = false; for (const q of V) if (q.t === c) used = true; if (!used) { bd = d; best = c; } }
    if (best) { if (free) { free.t = best; free.d = bd; } else if (far && bd < far.d * .7) { far.t = null; far.d = 1e9; } }
  }
  const N = { x: 0, z: 0 }; // nearest point of a long vehicle
  function dist(c, v) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), h = (c.len ?? 4) * .45, t = clamp((v.cam.x - c.x) * s + (v.cam.z - c.z) * k, -h, h); N.x = c.x + s * t; N.z = c.z + k * t; return Math.hypot(N.x - v.cam.x, (c.y ?? 0) + 1 - v.cam.y, N.z - v.cam.z); }
  function drive(v, kind) {
    const C = CLASS[kind]; for (const q of voices[kind]) {
      if (!q.t) { q.l.set(0); continue; } const c = q.t, d = q.d = dist(c, v), a = hear(v, N.x, (c.y ?? 0) + 1, N.z), sp = Math.abs(c.speed ?? 0), ux = (N.x - v.cam.x) / Math.max(d, 1), uz = (N.z - v.cam.z) / Math.max(d, 1), rel = clamp((Math.sin(c.yaw) * (c.speed ?? 0) - S.vx) * ux + (Math.cos(c.yaw) * (c.speed ?? 0) - S.vz) * uz, -45, 45), dop = 1 / (1 + rel / 343 * 1.4), big = (c.len ?? 4) > 9 && kind === 'car';
      const run = kind === 'car' ? .22 + .78 * Math.min(1.2, sp / 12) : kind === 'tram' ? .2 + .8 * Math.min(1, sp / 11) : .15 + .85 * Math.min(1, sp / 18), g = C.g * run * (big ? 1.4 : 1) / (1 + (d / C.ref) ** 1.45) * smooth(C.cut * 1.1, C.cut * .6, d) * (1 - .35 * v.env.snow);
      const rate = (kind === 'car' ? (big ? .62 : .8) + sp * .028 : kind === 'tram' ? .45 + sp * .045 : .3 + sp * .045) * dop; q.l.set(g, rate, (kind === 'car' ? 5200 + 2500 * v.env.wet : 6000) / (1 + d / 40) * (a.front < 0 ? .7 : 1), a.pan);
    }
  }
  /** Quarter chimes and the hour, from the cathedral towers. Silent at night except for the hour; never two at once. */
  function chimes(v) {
    const q = Math.floor(v.env.time * 4), was = S.quarter; S.quarter = q; if (was < 0 || q === was || (q - was !== 1 && !(was === 95 && q === 0)) || (v.env.timeSpeed ?? 0) > .06) return; const now = E.ac.currentTime; if (now < S.chimeEnd) return; // still ringing, or `wildlife` is striking the hour at a nearer church
   
    const h = Math.floor(q / 4) % 24, m = q % 4, n = m || 0, sleep = h >= 22 || h < 7; if (m && sleep) return; let t = now + .1; const ring = (rate, k) => shotAt(v, 'church', CATHEDRAL.x, CATHEDRAL.y, CATHEDRAL.z, k, t, rate);
    if (!ring(m ? 1.5 : .75, m ? .55 : .9)) return; if (m) { t += .75; ring(1.2, .55); for (let i = 1; i < n; i++) { t += 1.35; ring(1.5, .5); t += .75; ring(1.2, .5); } } else for (let i = 1; i < (h % 12 || 12); i++) { t += 1.9; ring(.75, .9); } S.chimeEnd = t + 5; S.guest = false;
  }
  const once = (k, ms) => { const t = E.ac.currentTime; if (t - (last.get(k) ?? -9) < ms / 1000) return false; last.set(k, t); return true; };
  const wild = (v, name, g, wet, lp, rate = 1) => { o.g = g; o.at = 0; o.rate = rate; o.pan = (R() * 2 - 1) * .85; o.lp = lp; o.wet = wet; o.wetTo = E.send.world; o.to = bus.fx; play(name, o); };

  return {
    music, state: S, layers: L, voices,
    tick(v, dt) {
      const c = v.cam; S.clock += dt; const mx = c.x - S.x, my = c.y - S.y, mz = c.z - S.z, jump = !S.seen || Math.hypot(mx, my, mz) > 12; S.x = c.x; S.y = c.y; S.z = c.z; if (jump) { S.tB = 1; if (!S.seen) S.vx = S.vy = S.vz = 0; S.seen = true; } else { S.vx = damp(S.vx, mx / dt, 6, dt); S.vy = damp(S.vy, my / dt, 6, dt); S.vz = damp(S.vz, mz / dt, 6, dt); }
      const ride = v.mode === 'ride', sp = v.player.speed ?? 0, dec = (S.prevSpeed - sp) / dt; S.prevSpeed = sp; S.decel = damp(S.decel, clamp(dec, -9, 9), 9, dt);
      S.tA += dt; S.tB += dt; S.tC += dt; S.tM += dt;
      if (S.tB >= .25) { S.tB = 0; place.sense(c.x, c.y, c.z, v.squares, v.fountains); let n = 0; for (const p of v.people ?? NONE) if (Math.abs(p.x - c.x) < 28 && Math.abs(p.z - c.z) < 28 && Math.abs((p.y ?? c.y) - c.y) < 15) n++; place.out.crowd = Math.max(place.out.crowd, smooth(2, 26, n) * .75); vehicles(v, 'car', v.cars ?? NONE); vehicles(v, 'tram', v.trams ?? NONE); vehicles(v, 'train', v.trains ?? NONE); chimes(v); }
      if (S.tC >= .06) { S.tC = 0; drive(v, 'car'); drive(v, 'tram'); drive(v, 'train'); }
      if (S.tA >= .032) {
        const h = S.tA; S.tA = 0; S.brake = ride && sp > .3 && (v.brake || S.decel > 3.2); const B = bikeMix(sp, v.player.surface, v.player.cadence ?? 0, v.player.grounded !== false, S.brake, v.env.wet, v.env.snow, ride ? 1 : 0);
        L.low.set(B.low * .95, .8 + Math.min(1, sp / 14)); L.hiss.set(B.hiss * .85, 1, B.hissF); L.bump.set(B.bump * .42, B.bumpRate); L.grit.set(B.grit * .38, B.gritRate); L.crunch.set(B.crunch * .44, B.gritRate); L.rattle.set(B.rattle * .23, clamp(.7 + sp / 22, .7, 1.4)); const mo = ride && v.player.motor ? 1 : 0, gas = v.player.gas ?? 0; S.rev = damp(S.rev ?? .7, mo ? .72 + ((sp % 9) / 9) * .75 + sp * .028 + gas * .12 : .6, 7, dt); L.motor.set(mo * (.3 + .22 * gas), S.rev, 1500 + 2200 * gas); L.tick.set(B.tick * .8 * (1 - mo), B.tickRate); L.chain.set(B.chain * .3 * (1 - mo), B.chainRate); L.brake.set(B.brake * .55, 1); L.squeal.set(B.squeal * .4, B.squealRate);
        S.rain = damp(S.rain, v.env.weather === 'rain' ? 1 : 0, .5, h); const t = S.clock; S.gust = Math.sin(t * .31) * .5 + Math.sin(t * .83 + 1.3) * .3 + Math.sin(t * 1.9 + 4) * .2; const air = ride ? Math.abs(sp) : Math.hypot(S.vx, S.vy, S.vz), P = place.out, M = placeMix(P, v.env, S.rain, air, S.gust, ride);
        L.air.set(M.air * .95, 1, M.airF); L.hum.set(M.hum * .34, .7, M.humF); L.wash.set(M.wash * .15, .9); L.leaves.set(M.leaves * .2, 1); L.night.set(M.night * .22, .5); L.murmur.set(M.murmur * .24, 1); L.rain.set(M.rain * .55, 1); if (M.river > 0) { const a = hear(v, P.waterX, c.y, P.waterZ); L.river.set(M.river * .55, 1, M.riverF, a.pan * smooth(4, 25, a.d)); } else L.river.set(0);
        if (R() < M.birds * h) { const far = R(); wild(v, 'bird' + (R() * 6 | 0), .25 * (1 - far * .8), .12 + far * .2, 11000 - 6500 * far, .92 + R() * .16); } if (R() < M.crows * h) wild(v, 'crow', .1 + R() * .1, .2, 2600, .9 + R() * .2); if (R() < M.owl * h) wild(v, 'owl', .07 + R() * .07, .35, 2500, .94 + R() * .1);
      }
    },
    /** Runs on a timer, also while the game is paused. */
    keep(v) { const on = v.settings.music !== false; E.set.volume(clamp(v.settings.volume ?? .7, 0, 1) ** 1.6, .06); E.set.world(v.paused ? 0 : 1, .12); E.set.sendWorld(v.paused ? 0 : 1, .12); E.set.music(on ? (v.mode === 'title' ? .95 : .7) * (v.paused ? .6 : 1) : 0, .35); music.tick(moodFor(v.env.time, v.env.night), on); },
    fire(type, d, v) {
      if (type === 'bell') { if (d && d.x === tramRing.x && d.z === tramRing.z) return; const own = !d || d.x === undefined || Math.hypot(d.x - v.player.pos.x, d.z - v.player.pos.z) < 4; if (!once('bell', 140)) return; const t = E.ac.currentTime; for (const [a, r, k] of [[0, 1, 1], [.17, 1.004, .85]]) if (own) { o.g = .42 * k; o.at = t + a; o.rate = r; o.pan = 0; o.lp = 0; o.wet = .14; o.wetTo = E.send.world; o.to = bus.fx; play('bell', o); } else shotAt(v, 'bell', d.x, undefined, d.z, k, t + a, r); }
      else if (type === 'crash') { if (!once('crash', 400)) return; const k = clamp((d?.speed ?? 6) / 12, .35, 1); o.g = .85 * k; o.at = 0; o.rate = 1.1 - .2 * k; o.pan = 0; o.lp = 0; o.wet = .12; o.wetTo = E.send.world; o.to = bus.bike; play('crash', o); E.duckMusic(.5, 1.2); }
      else if (type === 'land') { const k = clamp((d?.impact ?? 2) / 7, .12, 1); if (!once('land', 90)) return; o.g = .7 * k; o.at = 0; o.rate = 1.15 - .25 * k; o.pan = 0; o.lp = 0; o.wet = 0; o.to = bus.bike; play('thump', o); if (k > .3) { o.g = .22 * k; o.rate = 1.3; play('crash', o); } }
      else if (type === 'quest') { const n = { start: 'start', progress: 'progress', done: 'success' }[d?.type]; if (n && once(n, 700)) music.sting(n); }
      else if (type === 'collect') { if (once('pickup', 120)) music.sting('pickup', d?.n ?? 0); }
      else if (type === 'dock') { if (once('dock', 500)) { shotAt(v, 'click'); music.sting('progress'); } }
      else if (type === 'photo') { if (once('shutter', 300)) shotAt(v, 'shutter'); }
      else if (type === 'mode') { if (d?.from !== d?.to && d?.from !== 'title' && once('whoosh', 300)) shotAt(v, 'whoosh', undefined, 0, 0, .6); }
      else if (type === 'sound' && d) {
        const { name, x, y, z, gain = 1 } = d; if (name === 'pickup' || name === 'success' || name === 'fail') { if (once(name, name === 'pickup' ? 120 : 700)) music.sting(name, 0, gain); return; }
        if (name === 'church') { const t = E.ac.currentTime; if (t < S.chimeEnd && !S.guest) return; S.guest = true; S.chimeEnd = t + 4; } if (name === 'tram_bell') { tramRing.x = x; tramRing.z = z; } if (once(name + (x === undefined ? '' : Math.round(x / 8) + ',' + Math.round(z / 8)), 60)) shotAt(v, name, x, y, z, gain, 0, name === 'church' ? .8 : 1); if (last.size > 200) last.clear();
      }
    },
  };
}
