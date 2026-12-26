// Bike physics: pure numbers, no three.js. Fixed 120 Hz substeps. The bike is a light e-bike: brisk on the flat, honest on a climb.
// Conventions: yaw as in the contract. `lean`, `steer` and `yawRate` are positive to the LEFT, the direction in which yaw grows.
import { isCar, isRail } from './nav.js';
const G = 9.81, MASS = 95, DT = 1 / 120, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const GEARS = [2.0, 2.7, 3.6, 4.8, 6.2, 7.8]; // metres per crank turn
/** grip, rolling resistance, rumble */
export const SURFACES = { asphalt: [1, .007, .04], paving: [.95, .009, .14], cobble: [.86, .013, .6], gravel: [.68, .02, .3], dirt: [.68, .022, .28], grass: [.62, .036, .24], wood: [.8, .01, .35], steps: [.8, .02, 1], rock: [.7, .03, .5] };
const OSM = { asphalt: 'asphalt', chipseal: 'asphalt', tartan: 'asphalt', concrete: 'asphalt', 'concrete:plates': 'paving', 'concrete:lanes': 'paving', paved: 'paving', paving_stones: 'paving', plastic: 'paving', glass: 'paving', metal: 'wood', metal_grid: 'wood', wood: 'wood', sett: 'cobble', cobblestone: 'cobble', unhewn_cobblestone: 'cobble', 'cobblestone:flattened': 'cobble', pebblestone: 'cobble', 'concrete:pebbles': 'cobble', stone: 'cobble', dirt: 'dirt', ground: 'dirt', earth: 'dirt', mud: 'dirt', woodchips: 'dirt', unpaved: 'gravel', compacted: 'gravel', gravel: 'gravel', fine_gravel: 'gravel', sand: 'gravel', grass: 'grass', grass_paver: 'grass', rock: 'rock' };
const COVER = { urban: 'paving', grass: 'grass', forest: 'dirt', water: 'gravel', asphalt: 'asphalt', pavement: 'paving', cobble: 'cobble', rock: 'rock', farmland: 'dirt', pitch: 'grass', rail: 'gravel', garden: 'grass', dirt: 'dirt', building: 'paving' };
export const surfaceOf = r => r.k === 'steps' ? 'steps' : OSM[r.surface] ?? (r.k === 'path' || r.k === 'track' ? 'dirt' : r.k === 'footway' || r.k === 'pedestrian' ? 'paving' : 'asphalt');
const FAN = [0, .18, -.18, .42, -.42, .75, -.75, 1.1, -1.1, 1.45, -1.45];

export function createRider({ ground, collide }) {
  const p = {
    x: 0, y: 0, z: 0, yaw: 0, course: 0, v: 0, vy: 0, gy: 0, grounded: true, air: 0, lean: 0, leanV: 0, steer: 0, yawRate: 0, bar: 0, grade: 0, pitch: 0, crank: 0, cadence: 0, gear: 2, wheel: 0, pedalling: false, effort: 0, braking: false,
    surface: 'asphalt', rumble: .04, grip: 1, deck: false, stairs: false, onCar: true, kerb: 0, slip: 0, bob: 0, bobV: 0, crash: 0, safe: 0, blocked: 0, around: 0, tread: 0, contact: 0, events: [], acc: 0, hopAt: -1, clock: 0, rev: 0, pinned: false, pinT: 0, pinX: 0, pinZ: 0,
  };
  const emit = (type, a) => p.events.push({ type, a, x: p.x, z: p.z });

  // ---- what is under a point
  const way = { r: null, y: 0, q: 9 };
  /** Best mapped way at (x,z) whose surface is near height y. */
  function wayAt(x, z, y, tol = 1.5) {
    way.r = null; way.q = 9;
    for (let g = 0; g < 2; g++) for (const s of (g ? ground.decks : ground.roadGrid).at(x, z)) {
      if (isRail(s.r) || s.r.tunnel) continue; const dx = s.x1 - s.x0, dz = s.z1 - s.z0, L = dx * dx + dz * dz || 1, t = clamp(((x - s.x0) * dx + (z - s.z0) * dz) / L, 0, 1), d = Math.hypot(x - s.x0 - dx * t, z - s.z0 - dz * t), hw = s.hw + .35; if (d > hw) continue;
      const h = s.y0 + (s.y1 - s.y0) * t; if (Math.abs(h - y) > (s.r.k === 'steps' ? Math.max(tol, 2.5) : tol)) continue;
      const q = d / hw + (isCar(s.r) ? -.6 : s.r.k === 'steps' ? -.3 : 0); if (q < way.q) { way.q = q; way.r = s.r; way.y = h; way.s = s; }
    }
    return way.r;
  }
  /** Too deep to ride: the drawn water stands more than a hand above the ground. Without a water module the land cover decides. */
  let level = null; const isWater = (x, z, deep = .12) => { if (!level) return ground.coverName(x, z) === 'water'; const w = level(x, z); return w !== null && w !== undefined && w - ground.terrain(x, z) > deep; }, FORD = .3;
  function feel() { // surface, once per frame
    const r = wayAt(p.x, p.z, p.gy, 1.5), car = !!r && isCar(r); p.stairs = r?.k === 'steps'; p.tread = 0;
    if (p.stairs && !r.bridge) { const s = way.s, l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0) || 1, e = s.hw * .8, nx = -(s.z1 - s.z0) / l * e, nz = (s.x1 - s.x0) / l * e, c = ground.terrain(p.x, p.z); p.tread = .10 + Math.min(.3, Math.max(0, ground.terrain(p.x + nx, p.z + nz) - c, ground.terrain(p.x - nx, p.z - nz) - c)); } // drawn treads sit above the raw terrain
    p.surface = r ? surfaceOf(r) : COVER[ground.coverName(p.x, p.z)] ?? 'paving';
    if (car !== p.onCar) { p.onCar = car; if (p.grounded && Math.abs(p.v) > 1.5 && !p.stairs) { p.kerb = 1; p.bobV += (car ? -.5 : .8) * Math.min(1, Math.abs(p.v) / 6); } }
  }

  // ---- may the wheels go there? Rails on bridges, cliff edges, walls of earth and water
  function allowed(x, z, dx, dz) {
    const s = ground.sample(x, z, p.y + .05, .6), h = s.y, rise = h - p.gy;
    if (rise > .42 || rise < -1.5) return false;
    if (s.deck) { // a guard rail runs along both edges, unless there is ground beside it
      const D = s.deck, ex = D.x1 - D.x0, ez = D.z1 - D.z0, L = ex * ex + ez * ez || 1, u = ((x - D.x0) * ex + (z - D.z0) * ez) / L;
      if (u > 0 && u < 1) { let ox = x - D.x0 - ex * u, oz = z - D.z0 - ez * u; const d = Math.hypot(ox, oz); if (d > .05 && ox * dx + oz * dz > 0) { ox /= d; oz /= d; if (h - ground.height(x + ox * .95, z + oz * .95, h) > 1.2) return false; } }
    } else if ((isWater(x, z) || isWater(x + dx * .5, z + dz * .5)) && !isWater(p.x, p.z) && (!wayAt(x, z, h, 1) || (level && isWater(x, z, FORD) && !isWater(p.x, p.z, FORD)))) return false;
    else if (level && isWater(x, z, FORD) && !isWater(p.x, p.z, FORD)) return false; // a mapped path may cross shallow water only
    if (wayAt(x, z, h, 1.2)) return true; // mapped ways are always rideable
    const h1 = ground.sample(x + dx, z + dz, h, .6).y, d1 = h1 - h; if (d1 < -1.1) return !!wayAt(x + dx, z + dz, h1, 1) && d1 > -1.5; if (d1 > .62) return false;
    const h2 = ground.sample(x + dx * 2, z + dz * 2, h1, .6).y; return h2 - h > -2.1;
  }

  // ---- moving vehicles
  let near = []; const NONE = [];
  function vehicles() {
    for (const c of near) {
      const wid = (c.wid ?? 2.65) / 2 + .3, len = (c.len ?? 4.4) / 2 + .35, dx = p.x - c.x, dz = p.z - c.z; if (Math.abs(dx) > len + wid || Math.abs(dz) > len + wid || Math.abs((c.y ?? p.y) - p.y) > 2.2) continue;
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), a = dx * s + dz * k, b = dx * k - dz * s, pa = len - Math.abs(a), pb = wid - Math.abs(b); if (pa <= 0 || pb <= 0) continue;
      const side = pb < pa, g = side ? Math.sign(b) || 1 : Math.sign(a) || 1, nx = side ? k * g : s * g, nz = side ? -s * g : k * g, push = side ? pb : pa; if (p.air > .05 && p.y > (c.y ?? 0) + 1.6) continue;
      const vn = (Math.sin(p.course) * p.v - s * c.speed) * nx + (Math.cos(p.course) * p.v - k * c.speed) * nz, qx = p.x + nx * (push + .01), qz = p.z + nz * (push + .01), h = ground.height(qx, qz, p.y + .05); if (Math.abs(h - p.gy) < 1.2) { p.x = qx; p.z = qz; }
      if (vn < -4.4) crash(-vn, true); else if (vn < 0) deflect(nx, nz, 1); p.contact = .15;
    }
  }
  // ---- people: slow down behind them, brush past them, never through them and never knock them over
  let folk = null; const crowd = [];
  function people() {
    const fx = Math.sin(p.course), fz = Math.cos(p.course), thin = p.blocked > .8 ? Math.max(.3, 1 - (p.blocked - .8) * .45) : 1; // boxed in by a group: squeeze by
    for (const q of crowd) {
      const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz) || .01, ahead = -(dx * fx + dz * fz), side = Math.abs(dx * fz - dz * fx);
      if (ahead > 0 && ahead < 1 + p.v * .32 && side < .55 && p.v > 1.9) { p.v -= Math.min(9, 3 + p.v) * DT; p.soft = .2; }
      for (let i = 0; i < 2; i++) { // the rider, then the front wheel
        const o = i ? .6 : 0, R = (i ? .34 : .52) * thin, ex = dx + Math.sin(p.yaw) * o, ez = dz + Math.cos(p.yaw) * o, e = Math.hypot(ex, ez) || .01; if (e >= R) continue;
        const nx = ex / e, nz = ez / e, m = Math.min(R - e, 2.5 * DT), qx = p.x + nx * m, qz = p.z + nz * m; if (allowed(qx, qz, nx, nz) && !collide.resolve(qx, qz, .36, p.y + .3).hit) { p.x = qx; p.z = qz; }
        const vn = (fx * nx + fz * nz) * p.v; if (vn < 0) { if (vn < -1.2 && !p.bumped) emit('bump', -vn); p.bumped = 1; p.v *= 1 - Math.min(1, 16 * DT) * -(fx * nx + fz * nz); deflect(nx, nz, 10 * DT); } p.contact = .15;
      }
    }
    p.bumped = Math.max(0, (p.bumped ?? 0) - DT); p.soft = Math.max(0, (p.soft ?? 0) - DT);
  }
  function crash(speed) { if (p.crash > 0 || p.safe > 0) { p.v *= .5; return; } p.crash = 1.5; p.crashSide = p.lean >= 0 ? 1 : -1; p.v *= .3; emit('crash', speed); }
  /** Turn along an obstacle with outward normal n, and lose the speed that went into it. */
  function deflect(nx, nz, k) {
    const dir = p.v < 0 ? -1 : 1, fx = Math.sin(p.course) * dir, fz = Math.cos(p.course) * dir, vn = fx * nx + fz * nz; if (vn >= 0) return;
    let tx = fx - vn * nx, tz = fz - vn * nz; const l = Math.hypot(tx, tz), w = Math.min(1, k); p.v *= 1 - (1 - l) * w; if (l < .25 && dir > 0 && p.blocked > .35) { const g = p.around ||= (Math.sign(fz * nx - fx * nz) || 1); p.yaw += g * 1.7 * DT; p.course = p.yaw; return; } // nose against a post: roll around it
    if (l < .12 || dir < 0) return;
    const turn = wrap(Math.atan2(tx, tz) - p.course) * w; p.course += turn; p.yaw += turn;
  }

  function sub(inp, env) {
    const S = SURFACES[p.surface] ?? SURFACES.asphalt, v = p.v, av = Math.abs(v); p.clock += DT; p.contact = Math.max(0, p.contact - DT); p.safe = Math.max(0, p.safe - DT); p.kerb = Math.max(0, p.kerb - DT * 5);
    const down = p.crash > 0; if (down) { p.crash -= DT; if (p.crash <= 0) { p.crash = 0; p.safe = 1.6; p.v = 0; } }
    const pedal = down ? 0 : inp.pedal, brake = down ? 0 : inp.brake, wet = env?.wet ?? 0, snow = env?.snow ?? 0; let mu = S[0] * (1 - .26 * wet) * (1 - .5 * snow); if (wet > .3 && (p.surface === 'cobble' || p.surface === 'wood')) mu *= .86; p.grip = mu;

    // --- along the road
    let a = 0; p.gas = 0; p.pedalling = false; p.braking = false; p.effort = 0; const climb = p.stairs && p.grade > .08;
    if (p.grounded) {
      const gr = p.grade; a -= G * gr / Math.sqrt(1 + gr * gr) * (climb ? 0 : 1);
      if (pedal && v > -.05) {
        const M = p.motor, vc = climb ? (M ? 2.6 : 1.35) : M ? (inp.sprint ? 30 : 22) : inp.sprint ? 10.8 : 7.4, power = M ? (inp.sprint ? 30000 : 17000) : inp.sprint ? 880 : 540, q = v / vc, F = Math.min(M ? (inp.sprint ? 760 : 560) : inp.sprint ? 300 : 235, power / Math.max(v, 1)) * clamp(1 - q * q * q * q, 0, 1) * (S[1] > .03 ? .85 : 1);
        a += F / MASS; p.pedalling = !M && q < 1.12; p.gas = M ? 1 : 0; p.effort = clamp(F / 220 + Math.max(0, gr) * 2, .15, 1); if (v < 1.5 && gr > .1 && !climb) a = Math.max(a, 1.2 * (1.5 - v)); // stand on the pedals: it always gets up a legal slope
      }
      if (pedal && v < -.05) a += -v * 9 + 1.5; // rolling backwards: pedalling stops that at once
      if (brake) { if (v > .15) { const m = Math.min(6.4, mu * G * .72); a -= m * brake; p.braking = true; p.rev = 0; } else { p.rev += DT; if (p.rev > .22) a += (-1.3 - v) * 5 + G * gr / Math.sqrt(1 + gr * gr); else a = -v * 20; } }
      const roll = (S[1] + .02 * snow) * G + (p.stairs ? .16 * v * v : 0); a -= Math.sign(v) * Math.min(roll, av / DT);
      if (!pedal && !brake) { if (av < .5 && gr > -.035) a = -v * 9; if (v < 0) a += -v * 6; }
      if (down) a -= v * 3.5;
    }
    a -= (p.motor ? .0017 : .0031) * v * av; const nv = v + a * DT; p.v = (brake && v > 0 && nv < 0) ? 0 : clamp(nv, -1.5, p.motor ? 31 : 17.8);

    // --- lean first, then turn: the bars flick the other way for a moment, like on a real bike
    p.steer += ((down ? 0 : inp.steer) - p.steer) * (1 - Math.exp(-(inp.steer ? 8 : 12) * DT)); const sp = Math.abs(p.v);
    const lat = 6.3 * Math.min(1, mu + .2), rate = sp < 2.6 ? 1.35 + sp * .36 : Math.min(2.3, lat / sp + .02), want = p.steer * rate * (p.v < -.05 ? -1 : 1), target = down ? p.crashSide * 1.35 : p.grounded ? Math.atan(sp * want / G) : p.lean * .9;
    p.leanV += ((target - p.lean) * 150 - p.leanV * 19) * DT; p.lean += p.leanV * DT;
    const w = clamp((sp - 2.4) / 1.6, 0, 1), byLean = sp > 1 ? G * Math.tan(clamp(p.lean, -.8, .8)) / sp : 0; p.yawRate = down ? 0 : (want * (1 - w) + byLean * w) * (p.grounded ? 1 : .35); p.yaw += p.yawRate * DT;
    const flick = w * p.leanV * .055; p.bar += (clamp(Math.atan(1.08 * p.yawRate / Math.max(sp, 1.4)), -.6, .6) - flick - p.bar) * (1 - Math.exp(-24 * DT));
    // tyres: the path follows the nose as fast as the grip allows
    const hold = p.grounded ? mu * G * (p.braking ? .62 : 1) / Math.max(sp, 1.2) : .2, off = wrap(p.yaw - p.course); p.course += sp < 1.2 ? off : clamp(off * 14, -hold, hold) * DT; p.slip = wrap(p.yaw - p.course); if (Math.abs(p.slip) > .5) p.course += (Math.abs(p.slip) - .5) * Math.sign(p.slip);

    // --- move: try straight on, then fan out to slide along an edge
    const dist = p.v * DT, sg = p.v < 0 ? -1 : 1; let free = Math.abs(dist) < 1e-6;
    if (!free) {
      const base = p.course + (sg < 0 ? Math.PI : 0), len = Math.abs(dist);
      for (const o of FAN) {
        const c = base + o, dx = Math.sin(c), dz = Math.cos(c), nx = p.x + dx * len, nz = p.z + dz * len; if (!allowed(nx, nz, dx, dz)) continue;
        p.x = nx; p.z = nz; free = true; if (o) { const k = Math.min(1, 11 * DT); p.v *= 1 - (1 - Math.cos(o)) * k; if (sg > 0) { p.yaw += o * k; p.course += o * k; } p.contact = .15; } break;
      }
      if (!free) { p.v *= 1 - 14 * DT; p.contact = .15; }
    }
    // walls and posts: the body, then the front wheel
    const hy = p.y + .3, sx = Math.sin(p.yaw), sz = Math.cos(p.yaw); for (let i = 0; i < 2; i++) {
      const o = i ? .62 : 0, r = collide.resolve(p.x + sx * o, p.z + sz * o, i ? .24 : .36, hy); if (!r.hit) continue;
      const qx = r.x - sx * o, qz = r.z - sz * o, vn = (Math.sin(p.course) * r.nx + Math.cos(p.course) * r.nz) * p.v; if (Math.hypot(qx - p.x, qz - p.z) < 3 && Math.abs(ground.height(qx, qz, p.y + .05) - p.gy) < 1) { p.x = qx; p.z = qz; }
      if (vn < -7.5 && !down) crash(-vn); else deflect(r.nx, r.nz, 12 * DT); p.contact = .15;
    }
    if (near.length) vehicles();
    if (crowd.length && p.air < .25) people();

    // --- up and down
    const s = ground.sample(p.x, p.z, p.y + .05, .6), gv = clamp((s.y - p.gy) / DT, -14, Math.min(4, .3 + sp * (p.stairs ? .05 : .24))); p.gy = s.y; p.deck = !!s.deck;
    if (p.grounded) {
      if (p.hopAt >= 0 && p.clock - p.hopAt < .14 && !down) { p.hopAt = -1; p.grounded = false; p.vy = (p.cheese > p.clock ? 7.4 : 3.15) + clamp(gv, -1, 1) * .5; p.air = 0; p.y += .01; emit('hop', 1); }
      else { p.vy += (gv - p.vy) * (gv > p.vy ? .3 : 0); p.vy -= G * DT; const fall = p.fy + p.vy * DT; if (fall <= s.y) { p.fy = s.y; p.vy = Math.min(gv, p.vy + G * DT * 3); if (p.vy < gv - 1) p.vy = gv; } else p.fy = fall; if (p.fy - s.y > (p.stairs ? .5 : .16)) { p.grounded = false; p.air = 0; p.y = p.y + (p.fy - p.y) * .5; } else p.y = s.y; }
    } else {
      p.air += DT; p.vy -= G * DT; p.y += p.vy * DT;
      if (p.y <= s.y) { const hit = Math.max(0, clamp(gv, -6, 3) - p.vy); p.y = p.fy = s.y; p.grounded = true; p.vy = clamp(gv, -6, 3); p.bobV -= Math.min(2.6, hit * .42); if (hit > 1.6) emit('land', hit); if (hit > 11) crash(hit); }
    }
    if (p.grounded && p.hopAt < 0) p.fy = Math.max(p.fy, s.y);

    // --- pitch, drivetrain, body bounce
    const f = ground.height(p.x + sx * .54, p.z + sz * .54, p.y + .05), b = ground.height(p.x - sx * .54, p.z - sz * .54, p.y + .05), raw = clamp((f - b) / 1.08, -1.2, 1.2), onWay = way.r && p.surface !== 'steps';
    p.grade += (clamp(raw, onWay ? -.32 : -.7, onWay ? .32 : .7) - p.grade) * (1 - Math.exp(-9 * DT)); const pt = p.grounded ? Math.atan(raw) : p.pitch + clamp(-p.pitch * .4 - p.vy * .02, -.3, .3); p.pitch += (pt - p.pitch) * (1 - Math.exp(-(p.grounded ? 16 : 5) * DT));
    p.wheel = (p.wheel + p.v * DT / .345) % (Math.PI * 200); let cad = Math.max(p.v, .55) / GEARS[p.gear] * 60; if (cad > 92 && p.gear < 5) { p.gear++; cad = p.v / GEARS[p.gear] * 60; } else if (cad < 57 && p.gear > 0) { p.gear--; }
    p.cadence += ((p.pedalling ? Math.max(cad, 26) : 0) - p.cadence) * (1 - Math.exp(-9 * DT)); p.crank = (p.crank + p.cadence / 60 * Math.PI * 2 * DT) % (Math.PI * 2);
    p.bobV += (-p.bob * 260 - p.bobV * 17) * DT; p.bob += p.bobV * DT;
    p.pinT += DT; if (p.pinT > .5) { p.pinned = p.grounded && Math.abs(p.v) > .5 && Math.hypot(p.x - p.pinX, p.z - p.pinZ) < .12; p.pinT = 0; p.pinX = p.x; p.pinZ = p.z; } // wheels turning, but a wall gives nothing
    if (pedal && (Math.abs(p.v) < .35 || p.pinned) && p.crash <= 0) p.blocked += DT; else { p.blocked = Math.max(0, p.blocked - DT * 3); if (!p.blocked) p.around = 0; }
    const rv = Math.min(1, sp / 5); p.rumble += ((p.grounded ? S[2] * rv * (1 - .4 * snow) : 0) - p.rumble) * (1 - Math.exp(-10 * DT));
  }

  const inp = { pedal: 0, brake: 0, steer: 0, sprint: false };
  return Object.defineProperties(p, { people: { set(l) { folk = l; } }, water: { set(f) { level = f ?? null; } } }) && Object.assign(p, {
    fy: 0,
    /** input {pedal 0/1, brake 0/1, steer -1..1 (positive = left), sprint, hop}; lists: arrays of moving vehicles. */
    step(dt, input, env, ...lists) {
      inp.pedal = input.pedal ? 1 : 0; inp.brake = input.brake ? 1 : 0; inp.steer = clamp(input.steer || 0, -1, 1); inp.sprint = !!input.sprint; if (input.hop) p.hopAt = p.clock;
      near.length = 0; for (const l of lists) for (const c of l ?? NONE) if (!c.hidden && Math.abs(c.x - p.x) < 26 && Math.abs(c.z - p.z) < 26) near.push(c);
      crowd.length = 0; if (folk) for (const q of folk) if (Math.abs(q.x - p.x) < 8 && Math.abs(q.z - p.z) < 8 && Math.abs(q.y - p.y) < 1.6) crowd.push(q);
      feel(); p.acc += Math.min(dt, .1); let n = 0; while (p.acc >= DT && n++ < 14) { p.acc -= DT; sub(inp, env); }
      p.yaw = wrap(p.yaw); p.course = p.yaw - wrap(p.yaw - p.course);
    },
    place(x, y, z, yaw) { const h = ground.sample(x, z, y === undefined || y === null ? undefined : y + .3).y; Object.assign(p, { x, y: h, z, gy: h, fy: h, yaw, course: yaw, v: 0, vy: 0, grounded: true, lean: 0, leanV: 0, steer: 0, bar: 0, yawRate: 0, grade: 0, crash: 0, safe: 1, blocked: 0, bob: 0, bobV: 0, acc: 0, hopAt: -1, contact: 0, slip: 0, cadence: 0, gear: 1, pinned: false, pinT: 0, pinX: x, pinZ: z }); feel(); p.kerb = 0; },
    allowed, wayAt,
  });
}
