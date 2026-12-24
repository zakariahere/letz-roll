// The crowd: who walks where, who waits, who stands about. No three.js here, so it runs in Node tests.
import { rng, clamp, damp, dampAngle } from '../../core/util.js';
import { CROSS, STEPS, GREEN, OPEN, SIDE } from './net.js';
import { makeLook, bit } from './looks.js';
import { TOG } from './body.js';
import { STRIDE } from './clips.js';

const LOOP = { idle: 6, pockets: 7, idleU: 7, idleL: 6, phone: 6, talk: 7.5, listen: 8.5, mug: 9, sit: 7, sitPhone: 8 }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const SAY = ['Moien!', 'Gudde Mëtteg!', 'Bonjour!', 'Olá!', 'Pardon!', 'Wéi geet et?', 'Salut!', 'Ciao!', 'Äddi!', 'Hoppla!', 'Bom dia!', 'Prost!', 'Schéine Chrëschtdag!', 'Gudden Owend!', 'Hallo!', 'Merci!'];
const HELLO = [0, 0, 0, 1, 2, 3, 6, 7, 14], CHAT = [5, 5, 6, 3, 15, 8, 2], MARKET = [11, 12, 12, 15, 5], SORRY = [4, 4, 9];

export function createSim(net, ground, collide, { seed = 1815, far = 165, closed = [] } = {}) {
  /** Places nobody walks into, such as the ice rink: turned rectangles {x, z, yaw, w, d}. */
  const shut = (x, z, m) => { for (const c of closed) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); if (Math.abs(dx * k - dz * s) < c.w / 2 + m && Math.abs(dx * s + dz * k) < c.d / 2 + m) return true; } return false; };
  const R = rng(seed), { X, Y, Z, adj, cells, tests: T } = net, list = [], movers = [], pick = a => a[R() * a.length | 0];
  let time = 0, tick = 0, candAt = -9, cand = [], near = [], candW = 0, sumW = 0, V = null, lastX = 1e9, lastZ = 1e9, sayAt = 0, id = 1, seen = 1; const stats = { spawned: 0, blocked: 0, refused: 0 };
  // Solids were added by other modules after the network was planned (stalls, trees, wheels): check edges on first use.
  const usable = e => { if (e.ok !== undefined) return e.ok; const n = Math.ceil(e.len / .8); e.ok = true; for (let i = 0; i <= n && e.ok; i++) { const t = i / n, x = X[e.a] + (X[e.b] - X[e.a]) * t, z = Z[e.a] + (Z[e.b] - Z[e.a]) * t, y = Y[e.a] + (Y[e.b] - Y[e.a]) * t, r = collide.resolve(x, z, .25, y + .2); if (closed.length && shut(x, z, .4 + clamp(e.lat, 0, 1))) e.ok = false; if (r.hit && Math.hypot(r.x - x, r.z - z) > .75) e.ok = false; } return e.ok; };
  const y0 = (x, z, y) => ground.sample(x, z, y + .35).y;
  const free = (x, z, y) => { if (!T.free(x, z, y) || shut(x, z, .4)) return false; const r = collide.resolve(x, z, .28, y + .2); return !r.hit || Math.hypot(r.x - x, r.z - z) < .05; };

  function body(m, look, x, y, z, yaw) {
    const b = { id: id++, x, y, z, yaw, scare: 0, zebra: false, m, look, vis: 0, fade: 1, clip: 'idle', from: 'idle', blend: 0, ph: R(), fph: 0, hy: 0, hp: 0, look0: 0, lookT: 0, lx: 0, lz: 0, ly: 0, v: 0, dx: 0, dz: 0, tdx: 0, tdz: 0, dodge: 0, push: 0, px: 0, pz: 0, lift: .05, light: .3, say: -1, sayT: 0, umbrella: R() < .62 && !look.child && look.name !== 'runner', rate: .9 + R() * .2, stand: 'idle', leash: null, talk: 0, side: 0 };
    b.stand = R() < .5 ? 'pockets' : R() < .4 && !(look.mask & bit(TOG.shopper)) ? 'phone' : 'idle'; list.push(b); return b;
  }
  const setClip = (b, c) => { if (b.clip === c) return; b.from = b.clip; b.fph = b.ph; b.blend = 1; if (!(STRIDE[c] && STRIDE[b.clip] && c !== 'jog')) b.ph = STRIDE[c] ? .1 : R(); b.clip = c; };
  const say = (b, k) => { if (b.sayT <= 0 && time > sayAt) { b.say = k; b.sayT = 2.6; sayAt = time + .8; } };

  // ---------- walking along edges ----------
  const dirOf = m => { const e = m.e, a = m.fwd ? e.a : e.b, b = m.fwd ? e.b : e.a; m.ux = (X[b] - X[a]) / e.len; m.uz = (Z[b] - Z[a]) / e.len; m.ox = X[a]; m.oz = Z[a]; };
  const turnBack = m => { m.fwd = !m.fwd; m.s = Math.max(0, m.e.len - m.s); m.lat = -m.lat; dirOf(m); };
  function nextEdge(m) {
    const n = m.fwd ? m.e.b : m.e.a, A = adj[n]; let best = null, bw = 0, sum = 0; m.next = null;
    for (const e of A) { if (e === m.e || !usable(e)) continue; const o = e.a === n ? e.b : e.a, c = ((X[o] - X[n]) * m.ux + (Z[o] - Z[n]) * m.uz) / e.len; if (adj[o].length < 2 && e.len < 5) continue;
      let w = Math.exp(c * 2.2) * (e.f & CROSS ? .55 : 1) * (e.f & STEPS ? .5 : 1) * (.6 + Math.min(2, e.busy) * .4); if (m.kind === 'jog') w *= e.f & GREEN ? 3 : e.f & STEPS ? .1 : .3; if (o === m.came) w *= .05; const d0 = Math.hypot(X[n] - V.fx, Z[n] - V.fz); if (d0 > 45) w *= Math.exp((d0 - Math.hypot(X[o] - V.fx, Z[o] - V.fz)) / e.len * .7); sum += w; if (R() * sum < w) { best = e; bw = w; } }
    m.next = best; return best;
  }
  function enter(m, e, n) { m.go = null; m.came = m.fwd ? m.e.a : m.e.b; m.e = e; m.fwd = e.a === n; dirOf(m); }
  /** Is it safe to step into the road at the start of the next (crossing) edge? */
  function clear(m) {
    const e = m.next, n = m.fwd ? m.e.b : m.e.a, o = e.a === n ? e.b : e.a, x = (X[n] + X[o]) / 2, z = (Z[n] + Z[o]) / 2, y = Y[n]; m.waited += 0;
    if (V.walkSignal) { const s = V.walkSignal(x, z, Math.atan2(X[o] - X[n], Z[o] - Z[n])); if (s === 'red' && m.waited < 40) return false; }
    /** Does the way across go through a car that stands still? If not, there is no reason to wait for it. */
    const through = c => { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), L = (c.len ?? 4.5) / 2 + .7, W = (c.wid ?? 1.9) / 2 + .6; let a = 0, b = 1; for (const [ux, uz, r] of [[fx, fz, L], [fz, -fx, W]]) { const p = (X[n] - c.x) * ux + (Z[n] - c.z) * uz, q = (X[o] - X[n]) * ux + (Z[o] - Z[n]) * uz; if (Math.abs(q) < 1e-6) { if (Math.abs(p) > r) return false; continue; } const s = (-r - p) / q, t = (r - p) / q; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); } return a <= b; };
    const hit = (c, len, v) => { if (Math.abs((c.y ?? y) - y) > 3) return false; const dx = x - c.x, dz = z - c.z, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); return l < 5.5 && f > -len / 2 - 1.5 && f < len / 2 + Math.max(1.5, v * 3.4) && (v > .4 || f < len / 2 + 1.5); };
    if (V.cars) for (const c of V.cars) if (c && Math.abs(c.x - x) < 60 && Math.abs(c.z - z) < 60 && hit(c, c.len ?? 4.5, Math.abs(c.speed ?? 0)) && !(m.waited > 2 && (c.speed ?? 0) < .2 && !through(c)) && !(m.waited > 12 && (c.speed ?? 0) < 1.5 && Math.hypot(c.x - x, c.z - z) > 4.5)) return false;
    if (V.trams) for (const c of V.trams) if (c && hit(c, c.len ?? 45, Math.abs(c.speed ?? 0) + 2)) return false;
    if (V.rider && hit({ x: V.rider.x, y: V.rider.y, z: V.rider.z, yaw: V.rider.yaw }, 1.6, V.rider.speed)) return false;
    return true;
  }
  function stepWalk(m, dt) {
    const lead = m.bodies[0]; let want = m.pace; m.t -= dt;
    if (m.e.f & STEPS) want *= .62; if (V.rain && m.kind !== 'jog') want *= 1.12;
    if (m.state === 'window') { // detour to a shop front and back
      want = 0; const near = Math.hypot(lead.x - m.win.x, lead.z - m.win.z); if (m.t <= 0 || (m.t < m.stay - 12 && near > 1)) { m.win.used = null; m.win = null; m.state = 'walk'; }
    } else if (m.state === 'pause') { want = 0; if (m.t <= 0) m.state = 'walk'; }
    m.v = damp(m.v, m.state === 'wait' ? 0 : want, 4, dt); m.s += m.v * dt;
    if (!m.next && m.s > m.e.len - 2.5) if (!nextEdge(m)) { if (m.s > m.e.len - .5) { turnBack(m); m.next = null; } }
    if (m.next && m.next.f & CROSS && !(m.e.f & CROSS) && m.go !== m.next) { // kerb; `go` is the crossing already found clear
      const stop = m.e.len - .15 - m.v * .1; if (m.s >= stop || m.state === 'wait') { m.s = Math.min(m.s, m.e.len - .1); if (m.state !== 'wait') { m.state = 'wait'; m.waited = 0; m.t = 0; } m.waited += dt; if (m.t <= 0) { m.t = .25; if (clear(m)) { m.state = 'walk'; m.go = m.next; m.v = Math.max(m.v, .6); } else if (m.waited > 45) { m.state = 'walk'; turnBack(m); m.next = null; } } if (m.state === 'wait') return; }
    }
    if (m.s >= m.e.len) { if (m.next) { const n = m.fwd ? m.e.b : m.e.a; m.s -= m.e.len; enter(m, m.next, n); m.next = null; if (m.s > m.e.len) m.s = m.e.len * .9;
      const L = Math.max(0, m.e.lat - (m.bodies.length > 1 ? .4 : 0)); m.want = clamp(m.bias, -L, L);
      if (m.kind !== 'jog' && m.state === 'walk') { const s = m.e.shops?.find(q => !q.used && usable(m.e)); if (s && R() < (m.shopper ? .5 : .14) && free(s.x, s.z, lead.y)) { s.used = m; m.win = s; m.state = 'window'; m.stay = m.t = 9 + R() * 14; m.s = Math.max(m.s, (m.fwd ? s.t : 1 - s.t) * m.e.len); } else if (R() < .012 && m.e.lat > .8) { m.state = 'pause'; m.t = 3 + R() * 6; } }
    } else m.s = m.e.len; }
    const L = Math.max(0, m.e.lat); m.lat = damp(m.lat, clamp(m.want, -L, L), 1.6, dt); if (Math.abs(m.lat) > L + .05) m.lat = damp(m.lat, Math.sign(m.lat) * L, 5, dt);
  }
  function drive(m, dt) {
    const two = m.bodies.length > 1, roomy = m.e.lat > .55, L = Math.max(.05, m.e.lat); m.spread = damp(m.spread, two && roomy ? 1 : 0, 2, dt);
    for (let i = 0; i < m.bodies.length; i++) {
      const b = m.bodies[i], s = Math.min(m.s, m.e.len); let lat = m.lat, tx, tz, face = null, cap = m.pace * 1.5 + .3;
      if (m.state === 'window') { const q = m.win, o = (i - (m.bodies.length - 1) / 2) * .72; tx = q.x + Math.cos(q.yaw) * o; tz = q.z - Math.sin(q.yaw) * o; face = q.yaw; cap = 1.25; }
      else {
        if (two) lat = clamp(lat + (i ? .36 : -.36) * m.spread, -L - .1, L + .1); tx = m.ox + m.ux * s - m.uz * lat; tz = m.oz + m.uz * s + m.ux * lat; face = Math.atan2(m.ux, m.uz);
        if (i && m.spread < .9) { const a = m.bodies[i - 1], k = 1 - m.spread, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw); tx = tx * m.spread + (a.x - fx * .85) * k; tz = tz * m.spread + (a.z - fz * .85) * k; }
        if (m.state === 'pause') face += two ? (i ? 1.3 : -1.3) : m.turn;
      }
      move(b, tx + b.dx + b.px, tz + b.dz + b.pz, face, cap, dt); const going = b.v > .22, u = V.rain && b.umbrella;
      if (going) { setClip(b, m.kind === 'jog' ? 'jog' : u ? 'walkU' : b.leash ? 'walkL' : b.look.mask & bit(TOG.shopper) ? 'walkB' : 'walk'); b.still = 0; } else { b.still = (b.still ?? 0) + dt; if (b.still > .18) setClip(b, u ? 'idleU' : b.leash ? 'idleL' : two && m.state !== 'window' ? (i === (time / 5 + m.id & 1) ? 'talk' : 'listen') : m.state === 'wait' || m.kind === 'jog' ? 'idle' : b.stand); }
    }
  }
  /** Bodies chase their target, so corners round off; the gait advances with the ground actually covered. */
  function move(b, tx, tz, face, cap, dt) {
    let dx = tx - b.x, dz = tz - b.z; const d = Math.hypot(dx, dz), k = 1 - Math.exp(-4.5 * dt); let s = Math.min(d * k, (cap + b.scare * 1.4) * dt); if (d < .02) s = 0;
    if (s > 0) { dx = dx / d * s; dz = dz / d * s; b.x += dx; b.z += dz; } const v = s / Math.max(dt, 1e-4); b.v = damp(b.v, v, 9, dt);
    const side = b.dodge > 0 && b.v > .2; const ty = b.v > .3 && d > .05 ? Math.atan2(dx, dz) : face; if (ty !== null && !(side && b.scare > .5)) b.yaw = dampAngle(b.yaw, ty, b.v > .3 ? 7 : 4, dt);
    if (STRIDE[b.clip]) { b.ph += s / (STRIDE[b.clip] * b.look.h); } else b.ph += dt * b.rate / LOOP[b.clip]; if (b.ph >= 1) b.ph -= Math.floor(b.ph);
    if (b.blend > 0) { b.blend = Math.max(0, b.blend - dt * 3.6); if (!STRIDE[b.from]) { b.fph += dt * b.rate / LOOP[b.from]; } if (b.fph >= 1) b.fph -= 1; }
  }
  // ---------- people who stay put ----------
  function stepGroup(m, dt) {
    m.t -= dt; if (m.t <= 0) { m.t = 3 + R() * 5; m.speaker = R() * m.bodies.length | 0; if (R() < .035 && V.near(m.x, m.z, 30)) say(m.bodies[m.speaker], pick(m.market ? MARKET : CHAT)); }
    m.bodies.forEach((b, i) => { const u = V.rain && b.umbrella && !m.market; move(b, b.sx + b.dx + b.px, b.sz + b.dz + b.pz, b.sface, 1.3, dt); const sp = m.bodies[m.speaker];
      if (b.v > .25) setClip(b, u ? 'walkU' : 'walk'); else setClip(b, u ? 'idleU' : b.mug ? 'mug' : i === m.speaker && m.bodies.length > 1 ? 'talk' : m.bodies.length > 1 ? 'listen' : b.stand);
      if (b.lookT <= 0 && b !== sp) { b.lx = sp.x; b.lz = sp.z; b.ly = sp.y + 1.55 * sp.look.h; b.look0 = 1; } else if (b.lookT <= 0) { const o = m.bodies[(i + 1 + (time / 2.5 | 0)) % m.bodies.length]; b.look0 = o === b ? 0 : 1; b.lx = o.x; b.lz = o.z; b.ly = o.y + 1.55 * o.look.h; } });
  }
  function stepSit(m, dt) { const b = m.bodies[0]; b.v = 0; move(b, b.x, b.z, m.yaw, 0, dt); setClip(b, m.phone ? 'sitPhone' : 'sit'); }

  // ---------- spawning ----------
  function add(kind, e, t, fwd, n, want = []) {
    const m = { id: id, kind, e, s: t * e.len, fwd, state: 'walk', next: null, came: -1, bodies: [], v: 0, pace: kind === 'jog' ? 2.5 + R() * .6 : 1.12 + R() * .42, lat: 0, want: 0, bias: .25 + R() * 1.3, t: 0, waited: 0, win: null, spread: 0, stay: 0, shopper: R() < .3, turn: R() * 4 - 2, speaker: 0 }; if (!fwd) m.s = e.len - m.s; dirOf(m); if (n > 1) m.pace *= .9; const L = Math.max(0, e.lat - (n > 1 ? .4 : 0)); m.lat = m.want = clamp(m.bias, -L, L); m.spread = n > 1 && e.lat > .55 ? 1 : 0; m.v = m.pace;
    for (let i = 0; i < n; i++) { const lat = m.lat + (n > 1 ? (i ? .36 : -.36) * m.spread : 0), back = n > 1 && i ? .85 * (1 - m.spread) : 0, x = m.ox + m.ux * (m.s - back) - m.uz * lat, z = m.oz + m.uz * (m.s - back) + m.ux * lat, y = y0(x, z, Y[e.a] + (Y[e.b] - Y[e.a]) * t); const b = body(m, makeLook(R, want[i] ?? {}), x, y, z, Math.atan2(m.ux, m.uz)); b.v = m.pace; b.clip = b.from = kind === 'jog' ? 'jog' : 'walk'; m.bodies.push(b); }
    if (kind === 'dog') { const b = m.bodies[0]; b.look.mask &= ~bit(TOG.shopper); b.umbrella = false; b.leash = { x: b.x + m.ux, z: b.z + m.uz, y: b.y, yaw: b.yaw, ph: 0, v: 0, size: .75 + R() * .5, color: [0x8a5a30, 0x2a2421, 0xd9c39c, 0xb9b2a6, 0x5a4030][R() * 5 | 0], side: R() < .5 ? .3 : .55, sniff: 0 }; }
    movers.push(m); return m;
  }
  function group(x, z, y, faceX, faceZ, n, market) { // a ring of people; positions that are not free are dropped
    const m = { id, kind: 'group', bodies: [], state: 'stay', x, z, y, t: R() * 4, speaker: 0, market }, a0 = R() * 6.283, r = n === 1 ? 0 : .42 + n * .085;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283 + (R() - .5) * .35, bx = x + Math.sin(a) * r, bz = z + Math.cos(a) * r, by = y0(bx, bz, y); if (!free(bx, bz, by) || list.some(o => Math.abs(o.x - bx) < .55 && Math.abs(o.z - bz) < .55)) continue; const b = body(m, makeLook(R, i === 2 && R() < .4 ? { child: true, kind: 'puffer' } : {}), bx, by, bz, n === 1 ? Math.atan2(faceX - bx, faceZ - bz) : Math.atan2(x - bx, z - bz)); b.sx = bx; b.sz = bz; b.sface = b.yaw; b.v = 0; b.clip = b.from = 'listen'; if (market && !b.look.child && R() < .6) { b.mug = true; b.look.mask = (b.look.mask | bit(TOG.mug)) & ~bit(TOG.shopper); } m.bodies.push(b); }
    if (!m.bodies.length) return null; movers.push(m); return m;
  }
  function trySpawn(anywhere) {
    const hidden = (x, y, z) => { const d = Math.hypot(x - V.x, z - V.z); if (anywhere ? d < 3.5 : d < 38) return false; const los = V.los(x, y, z); if (!los && seen < .6 && R() > .25) return false; /* most of the crowd belongs where it can be met */ return anywhere || d > 95 || !los || !V.visible(x, y, z); };
    // stalls and benches first: they are what makes a square feel lived in
    const k = R(); if (V.spots?.length && k < .4) { const q = pick(V.spots); if (Math.hypot(q.x - V.fx, q.z - V.fz) < far) { const a = R() * 6.283, rr = .3 + R() * 1.5, x = q.x + Math.sin(a) * rr, z = q.z + Math.cos(a) * rr, y = ground.height(x, z); if (hidden(x, y, z) && movers.filter(m => m.spot === q).length < 3) { const m = group(x, z, y, q.x, q.z, 1 + (R() * 3.6 | 0), true); if (m) { m.spot = q; return true; } } } }
    else if (V.benches?.length && k < .48 && !V.rain) { const q = pick(V.benches); if (!V.near(q.x, q.z, 170)) return false; const side = R() < .5 ? .42 : -.42, x = q.x + Math.cos(q.yaw) * side + Math.sin(q.yaw) * .05, z = q.z - Math.sin(q.yaw) * side + Math.cos(q.yaw) * .05; if (hidden(x, q.y, z) && !list.some(o => Math.hypot(o.x - x, o.z - z) < .6)) { const m = { id, kind: 'sit', bodies: [], state: 'stay', yaw: q.yaw, phone: R() < .45, t: 0, x, z }, b = body(m, makeLook(R), x, q.y, z, q.yaw); b.look.mask &= ~bit(TOG.bag) & ~bit(TOG.shopper); b.seat = true; b.clip = b.from = 'sit'; m.bodies.push(b); movers.push(m); return true; } }
    let w = R() * candW, c = null; for (let i = 0; i < cand.length; i++) if ((w -= near[i]) <= 0) { c = cand[i]; break; } if (!c) return false;
    w = R() * c.w; let e = null; for (const q of c.edges) if ((w -= q.w) <= 0) { e = q; break; } if (!e || !usable(e)) return false;
    const t = .1 + R() * .8, x = X[e.a] + (X[e.b] - X[e.a]) * t, z = Z[e.a] + (Z[e.b] - Z[e.a]) * t, y = Y[e.a] + (Y[e.b] - Y[e.a]) * t; if (Math.hypot(x - V.fx, z - V.fz) > far || !hidden(x, y, z)) return false;
    if (list.some(o => Math.abs(o.x - x) < 1.4 && Math.abs(o.z - z) < 1.4)) return false;
    const g = e.f & GREEN, fwd = R() < .5, r = R(), day = V.hour > 6.5 && V.hour < 21.5;
    if (g && r < (day ? .28 : .1)) return !!add('jog', e, t, fwd, R() < .25 ? 2 : 1, [{ kind: 'runner' }, { kind: 'runner' }]);
    if (r < (g ? .50 : .05) && !(e.f & STEPS)) return !!add('dog', e, t, fwd, 1);
    if (!g && e.f & OPEN && e.lat >= .75 && r < .30) { const s = (R() < .5 ? -1 : 1) * (e.lat - .1), nx = -(Z[e.b] - Z[e.a]) / e.len, nz = (X[e.b] - X[e.a]) / e.len; return !!group(x + nx * s, z + nz * s, y, x, z, 2 + (R() * 2.4 | 0), false); }
    if (r > .93) return !!add('walk', e, t, fwd, 2, [{}, { child: true, kind: 'puffer' }]);
    return !!add('walk', e, t, fwd, r > .66 ? 2 : 1);
  }
  const removeMover = i => { const m = movers[i]; for (const b of m.bodies) { const k = list.indexOf(b); if (k >= 0) { list[k] = list[list.length - 1]; list.pop(); } } if (m.win) m.win.used = null; movers[i] = movers[movers.length - 1]; movers.pop(); };

  /** view: {x,y,z eye, fx,fz centre of the crowd, visible(x,y,z) on screen, los(x,y,z) not behind a house, near(x,z,r), target, hour, rain, rider|null, cars, trams, walkSignal, spots, benches} */
  function step(dt, view) {
    V = view; time += dt; tick++; const cut = Math.hypot(V.fx - lastX, V.fz - lastZ) > 45 + dt * 200; lastX = V.fx; lastZ = V.fz;
    if (cut || time - candAt > .7) { candAt = time; cand = []; near = []; candW = sumW = 0; const I = Math.floor(V.fx / 32), J = Math.floor(V.fz / 32), n = Math.ceil(far / 32); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const c = cells.get((I + i) * 1000 + J + j); if (!c) continue; const d = Math.hypot(c.x - V.fx, c.z - V.fz); if (d < far) { const w = c.w / (1 + (d / 48) ** 2); cand.push(c); near.push(w); candW += w; sumW += c.w; } } }
    if (cut) for (let i = movers.length - 1; i >= 0; i--) { const b = movers[i].bodies[0]; if (Math.hypot(b.x - V.fx, b.z - V.fz) > far * .6 || !V.los(b.x, b.y, b.z)) removeMover(i); }
    const live = Math.min(1, sumW / 1400), target = Math.round(V.target * (.12 + .88 * live)); stats.target = target;
    if (cut) seen = 0; if (cut) for (let i = 0; i < 1500 && list.length < target; i++) trySpawn(true); else if (list.length < target) for (let i = 0; i < 3; i++) if (trySpawn(false)) break;
    // retire those who are far off, or surplus and unseen: a few checks per frame
    if (cut) { let n = 0; for (const m of movers) n += (m.seen = V.los(m.bodies[0].x, m.bodies[0].y, m.bodies[0].z)) ? 1 : 0; seen = n / (movers.length || 1); }
    for (let q = 0; q < 4 && movers.length; q++) { const i = (tick * 4 + q) % movers.length, b = movers[i].bodies[0]; movers[i].seen = V.los(b.x, b.y, b.z); seen += ((movers[i].seen ? 1 : 0) - seen) * .02; const d = Math.hypot(b.x - V.fx, b.z - V.fz); if (d > far * 1.18 || (list.length > target + 4 && d > 45 && !V.visible(b.x, b.y, b.z)) || (!movers[i].seen && seen < .6 && d > 50 && R() < .1)) removeMover(i); }
    for (const m of movers) if (m.kind === 'group') stepGroup(m, dt); else if (m.kind === 'sit') stepSit(m, dt); else { stepWalk(m, dt); drive(m, dt); }
    const P = V.rider; for (let i = 0; i < list.length; i++) { const b = list[i]; tend(b, i, dt, P); }
  }
  function tend(b, i, dt, P) {
    if (!b.seat) { const every = b.v <= .05 ? 16 : (b.x - V.x) ** 2 + (b.z - V.z) ** 2 > 2500 ? 4 : 1; if ((i + tick) % every === 0) b.y = damp(b.y, y0(b.x, b.z, b.y), 14, dt * Math.min(every, 4)); }
    if ((i + tick) % 10 === 0) { // slow checks
      const m = b.m; b.road = !!T.carriage(b.x, b.z, b.y, 0); b.lift = b.road ? .035 : (m.e && m.e.f & SIDE) || T.carriage(b.x, b.z, b.y, 1.9) ? .085 : .045;
      if (!b.seat) { const r = collide.resolve(b.x - b.px, b.z - b.pz, .27, b.y + .2), px = r.x - b.x + b.px, pz = r.z - b.z + b.pz, l = Math.hypot(px, pz); b.tpx = r.hit && l < 1.4 ? px : 0; b.tpz = r.hit && l < 1.4 ? pz : 0; }
      if (m.kind === 'walk' || m.kind === 'dog' || m.kind === 'jog') { // keep to one side of whoever comes the other way
        const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), L = m.e.lat; let shift = 0; if (L > .3) for (const o of list) { if (o.m === m) continue; const dx = o.x - b.x, dz = o.z - b.z, f = dx * fx + dz * fz; if (f < .1 || f > 3.2) continue; const l = -dx * fz + dz * fx; if (Math.abs(l) < .75 && (o.v < b.v - .3 || Math.cos(o.yaw - b.yaw) < .3)) { shift = l > 0 ? -1 : 1; break; } }
        if (shift) m.want = clamp(m.lat + shift * .7, -L, L); else if (R() < .05) m.want = clamp(m.bias, -L, L);
      }
      if (P && P.speed < 4 && Math.hypot(P.x - b.x, P.z - b.z) < 7 && R() < .06) { b.lookT = 2; if (R() < .22) say(b, V.hour > 17 && R() < .3 ? 13 : pick(HELLO)); }
    }
    b.px = damp(b.px, b.tpx ?? 0, 3, dt); b.pz = damp(b.pz, b.tpz ?? 0, 3, dt);
    // the bicycle
    b.dodge = Math.max(0, b.dodge - dt); if (b.dodge <= 0) b.tdx = b.tdz = 0; b.scare = Math.max(0, b.scare - dt * .7);
    if (P) {
      const dx = b.x - P.x, dz = b.z - P.z, d2 = dx * dx + dz * dz, reach = 3 + P.speed * 1.9;
      if (d2 < reach * reach && (P.speed > 1.6 || d2 < 1.2) && Math.abs(b.y - P.y) < 2.5) { const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), f = dx * fx + dz * fz, l = -dx * fz + dz * fx; if (f > -.4 && Math.abs(l) < 1.25) {
        b.lookT = Math.max(b.lookT, 1); if (P.speed > 3) b.scare = Math.max(b.scare, Math.min(1, P.speed / 8)); if (b.dodge < .9) { const s = l >= 0 ? 1 : -1, go = 1.65 - Math.abs(l) + .1; let done = false; for (const q of [s, -s]) { const w = q === s ? go : 1.75 + Math.abs(l), nx = -fz * q * w, nz = fx * q * w; if (b.seat) break; if (free(b.x + nx, b.z + nz, b.y)) { b.tdx = b.dx + nx; b.tdz = b.dz + nz; done = true; break; } } b.dodge = 1.5; if (!done) b.tdx = b.dx, b.tdz = b.dz; else if (P.speed > 4 && R() < .12) say(b, pick(SORRY)); }
      } }
    }
    b.dx = damp(b.dx, b.tdx, b.dodge > 0 ? 5 : 1.5, dt); b.dz = damp(b.dz, b.tdz, b.dodge > 0 ? 5 : 1.5, dt);
    // heads
    let hy = 0, hp = 0; b.lookT -= dt; if (b.lookT > 0 && P) { b.lx = P.x; b.lz = P.z; b.ly = P.y + 1.5; b.look0 = 1; } else if (b.m.kind !== 'group') b.look0 = 0;
    if (b.look0) { const dx = b.lx - b.x, dz = b.lz - b.z, a = wrap(Math.atan2(dx, dz) - b.yaw); if (Math.abs(a) < 2.3) { hy = clamp(a, -1.15, 1.15); hp = clamp(-(b.ly - b.y - 1.5 * b.look.h) / Math.max(.6, Math.hypot(dx, dz)), -.5, .5); } } else if (b.clip !== 'phone' && b.clip !== 'sitPhone') { hy = .35 * Math.sin(time * .37 + b.id * 2.1) * Math.max(0, Math.sin(time * .23 + b.id)); }
    b.hy = damp(b.hy, hy, 6, dt); b.hp = damp(b.hp, hp, 6, dt); if (b.sayT > 0) b.sayT -= dt;
    const D = b.leash; if (D) dog(b, D, dt);
  }
  function dog(b, D, dt) { // trots ahead on the inside, pauses to sniff
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), wob = Math.sin(time * .5 + b.id) * .12; let tx = b.x + fx * (1.0 + wob) + fz * D.side, tz = b.z + fz * (1.0 + wob) - fx * D.side; const dx = tx - D.x, dz = tz - D.z, d = Math.hypot(dx, dz), s = d < .12 ? 0 : Math.min(d * (1 - Math.exp(-4 * dt)), 2.6 * dt); if (d > 4) { D.x = tx; D.z = tz; D.y = b.y; } if (s > 0) { D.x += dx / d * s; D.z += dz / d * s; if (s / dt > .25) D.yaw = dampAngle(D.yaw, Math.atan2(dx, dz), 7, dt); } D.v = damp(D.v, s / Math.max(dt, 1e-4), 8, dt); D.ph += s / (.62 * D.size); D.y = damp(D.y, y0(D.x, D.z, D.y), 14, dt);
  }
  function bell(x, z, fx, fz) { let near = null, nd = 14; for (const b of list) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d > 30) continue; b.lookT = 2 + R() * 1.2; b.look0 = 1; const f = dx * fx + dz * fz, l = -dx * fz + dz * fx; if (f > 0 && f < 16 && Math.abs(l) < 2 && !b.seat) { const q = l >= 0 ? 1 : -1, w = 2.1 - Math.abs(l), nx = -fz * q * w, nz = fx * q * w; if (free(b.x + nx, b.z + nz, b.y)) { b.tdx = b.dx + nx; b.tdz = b.dz + nz; b.dodge = 2.2; b.scare = Math.max(b.scare, .5); } if (d < nd) { nd = d; near = b; } } } if (near) say(near, pick(SORRY)); }
  return { list, movers, step, bell, stats, clearAll() { while (movers.length) removeMover(0); } };
}
