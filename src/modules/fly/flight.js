// Pure flight maths (no three.js): collision for a flying camera, swoop paths over the rooftops, landing spots, the title tour.
import { clamp, lerp } from '../../core/util.js';
export const TAU = Math.PI * 2;
/** The angle equal to `a` that lies closest to `ref`. */
export const unwrap = (a, ref) => a - Math.round((a - ref) / TAU) * TAU;
export const FLOOR = 1.8, ROOF = 1.4, WALL = 1.1, CEIL = 950, EDGE = 2330, SOFT = 2080;

/** Nearest wall point of a building ring, written to `out` {d, x, z}. */
const near = { d: 0, x: 0, z: 0 };
function nearestWall(b, x, z) {
  near.d = 1e9;
  for (let k = -1, hs = b.h?.length ?? 0; k < hs; k++) { const p = k < 0 ? b.p : b.h[k]; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const dx = p[i] - p[j], dz = p[i + 1] - p[j + 1], t = clamp(((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), qx = p[j] + dx * t, qz = p[j + 1] + dz * t, d = Math.hypot(x - qx, z - qz); if (d < near.d) { near.d = d; near.x = qx; near.z = qz; } } }
  return near;
}
const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
const inside = (b, x, z) => { if (!inRing(b.p, x, z)) return false; if (b.h) for (const h of b.h) if (inRing(h, x, z)) return false; return true; };
const bottom = b => b.t?.min_height ? b.g + parseFloat(b.t.min_height) : -1e9;

export function createFlight(ground, collide) {
  const near1 = (b, x, z, m) => x > b.bb[0] - m && x < b.bb[2] + m && z > b.bb[1] - m && z < b.bb[3] + m;
  /** Highest roof within m metres of (x,z), or -Infinity. */
  function roofAt(x, z, m = 0) { let r = -Infinity; for (const b of collide.grid.at(x, z)) if (b.r > r && near1(b, x, z, m) && (inside(b, x, z) || (m > 0 && nearestWall(b, x, z).d < m))) r = b.r; return r; }

  /** Move p {x,y,z} by velocity v {x,y,z}: slides along walls, rests on roofs and ground, cannot pass up through a bridge deck, stays on the map. */
  function move(p, v, dt) {
    const steps = Math.max(1, Math.ceil(Math.hypot(v.x, v.y, v.z) * dt / 2)), h = dt / steps; let hit = false;
    for (let s = 0; s < steps; s++) {
      const y0 = p.y;
      // the map edge is a cushion, not a wall
      const cush = (q, w) => q * w > 0 ? w * clamp((EDGE - Math.abs(q)) / (EDGE - SOFT), 0, 1) : w;
      p.x = clamp(p.x + cush(p.x, v.x) * h, -EDGE, EDGE); p.z = clamp(p.z + cush(p.z, v.z) * h, -EDGE, EDGE); p.y = Math.min(CEIL, p.y + v.y * h);
      for (let pass = 0; pass < 2; pass++) for (const b of collide.grid.at(p.x, p.z)) {
        if (p.y > b.r + ROOF || p.y < bottom(b) - ROOF || !near1(b, p.x, p.z, WALL)) continue;
        const isIn = inside(b, p.x, p.z);
        if (isIn && y0 >= b.r + ROOF - .6) { p.y = b.r + ROOF; if (v.y < 0) v.y = 0; hit = true; continue; }
        const n = nearestWall(b, p.x, p.z); if ((!isIn && n.d >= WALL) || p.y > b.r + .3) continue;
        if (p.y < b.b + 7 && collide.corridor(p.x, p.z, undefined, b)) continue; // arches and passages stay open
        const l = n.d || 1e-6, k = isIn ? -1 : 1, nx = k * (p.x - n.x) / l, nz = k * (p.z - n.z) / l; p.x = n.x + nx * (WALL + .001); p.z = n.z + nz * (WALL + .001);
        const vn = v.x * nx + v.z * nz; if (vn < 0) { v.x -= vn * nx; v.z -= vn * nz; } hit = true;
      }
      if (p.y > y0) for (const s of ground.decks.at(p.x, p.z)) { const { t, d } = ground.project(s, p.x, p.z); if (d > s.hw + .6) continue; const under = s.y0 + (s.y1 - s.y0) * t - 1.6; if (y0 <= under + .01 && p.y > under) { p.y = under; if (v.y > 0) v.y = 0; hit = true; } }
      const g = ground.height(p.x, p.z, y0 - 1.2) + FLOOR; if (p.y < g) { p.y = g; if (v.y < 0) v.y = 0; hit = true; }
    }
    return hit;
  }

  /** A smooth path a -> b with bezier handles p1, p2, lifted so that it clears roofs and ground. Sampled by arc length. */
  const N = 160, W = 22;
  function plan(a, b, p1, p2) {
    const X = new Float64Array(N + 1), Y = new Float64Array(N + 1), Z = new Float64Array(N + 1), need = new Float64Array(N + 1), H = new Float64Array(N + 1), L = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) {
      const t = i / N, s = 1 - t, A = s * s * s, B = 3 * s * s * t, C = 3 * s * t * t, D = t * t * t;
      X[i] = A * a.x + B * p1.x + C * p2.x + D * b.x; Y[i] = A * a.y + B * p1.y + C * p2.y + D * b.y; Z[i] = A * a.z + B * p1.z + C * p2.z + D * b.z;
      if (i) H[i] = H[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]);
    }
    for (let i = 0; i <= N; i++) { // near either end the end's own level counts, so a path can finish under a bridge or beside a wall
      const da = Math.hypot(X[i] - a.x, Z[i] - a.z), db = Math.hypot(X[i] - b.x, Z[i] - b.z), ref = da < 14 ? a.y : db < 14 ? b.y : Infinity;
      need[i] = da < .8 || db < .8 ? -1e9 : Math.max(ground.height(X[i], Z[i], ref) + 1.5, roofAt(X[i], Z[i], .9) + 2.5);
    }
    const out = new Float64Array(N + 1);
    for (const slope of [1, 2, 4, 9, 30]) {
      for (let i = 0; i <= N; i++) { let y = Y[i]; for (let j = 0; j <= N; j++) y = Math.max(y, need[j] - slope * Math.abs(H[i] - H[j])); out[i] = y; }
      if (out[0] <= a.y + .3 && out[N] <= b.y + .3) break;
    }
    // Widen every rise, then blur by the same width: the curve stays above the roofs but has no corners. The window closes towards both ends.
    out[0] = a.y; out[N] = b.y; const win = i => Math.min(W, i, N - i), wide = new Float64Array(N + 1);
    for (let i = 0; i <= N; i++) { const w = win(i) >> 1; let y = out[i]; for (let k = -w; k <= w; k++) y = Math.max(y, out[i + k]); wide[i] = y; } wide[0] = a.y; wide[N] = b.y;
    for (let i = 0; i <= N; i++) { const w = win(i); let sum = 0, tot = 0; for (let k = -w; k <= w; k++) { const q = Math.cos(k / (w + 1) * Math.PI / 2) ** 2; sum += q * wide[i + k]; tot += q; } out[i] = sum / tot; }
    for (let i = 1; i <= N; i++) L[i] = L[i - 1] + Math.hypot(X[i] - X[i - 1], out[i] - out[i - 1], Z[i] - Z[i - 1]);
    // resample to even steps, so that the speed along the path is exactly what the easing says
    const P = { X: new Float64Array(N + 1), Y: new Float64Array(N + 1), Z: new Float64Array(N + 1), len: L[N] };
    for (let i = 0, j = 0; i <= N; i++) { const q = L[N] * i / N; while (j < N - 1 && L[j + 1] < q) j++; const t = clamp((q - L[j]) / (L[j + 1] - L[j] || 1), 0, 1); P.X[i] = lerp(X[j], X[j + 1], t); P.Y[i] = lerp(out[j], out[j + 1], t); P.Z[i] = lerp(Z[j], Z[j + 1], t); }
    return P;
  }
  const cr = (A, i, t) => { const a = A[Math.max(0, i - 1)], b = A[i], c = A[Math.min(N, i + 1)], d = A[Math.min(N, i + 2)]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
  const RATE = Float64Array.from({ length: N + 1 }, (_, i) => { let a = 0, b = 1; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; ease(m) * N < i ? a = m : b = m; } return (30 * a * a * (1 - a) * (1 - a)) ** 2; });
  /** Strongest acceleration (m/s2) when the path is flown in `dur` seconds with ease(). */
  function jolt(P, dur) { let m = 0; for (let i = 2; i < N - 1; i++) m = Math.max(m, Math.hypot(P.X[i - 2] - P.X[i - 1] - P.X[i + 1] + P.X[i + 2] || 0, P.Y[i - 2] - P.Y[i - 1] - P.Y[i + 1] + P.Y[i + 2] || 0, P.Z[i - 2] - P.Z[i - 1] - P.Z[i + 1] + P.Z[i + 2] || 0) / 3 * RATE[i]); return m * N * N / (dur * dur); }
  const timeFor = len => len < 14 ? .9 : clamp(1.5 + Math.sqrt(len) / 9.5, 1.8, 5.5);
  /** Swoop from a to b, arriving in the direction b looks. Tries several approach angles and keeps the gentlest one: old-town streets bend. */
  function swoop(a, b) {
    const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), lift = Math.min(140, Math.max(0, d - 60) * .12), p1 = { x: lerp(a.x, b.x, .3), y: Math.max(a.y, b.y) * .25 + a.y * .75 + lift, z: lerp(a.z, b.z, .3) }; let best = null, bj = Infinity;
    for (const [far, turn, up] of TRIES) { const back = Math.min(70, d * .38) * far, th = b.yaw + turn, P = plan(a, b, p1, { x: b.x + Math.sin(th) * back, y: b.y + back * up + lift * .3, z: b.z + Math.cos(th) * back }), j = jolt(P, timeFor(P.len)); if (j < bj) { bj = j; best = P; } if (j < 160) break; }
    best.jolt = bj; return best;
  }
  const TRIES = [[1, 0, .42], [.6, 0, .8], [1, .35, .6], [1, -.35, .6], [.45, 0, 1.6], [.9, .7, .9], [.9, -.7, .9], [.35, .5, 2.4], [.35, -.5, 2.4], [.2, 0, 4]];
  /** Point at fraction s of the path's length. */
  function along(P, s, out) {
    const q = clamp(s, 0, 1) * N, lo = Math.min(N - 1, Math.floor(q)), t = q - lo; out.x = cr(P.X, lo, t); out.y = cr(P.Y, lo, t); out.z = cr(P.Z, lo, t); return out;
  }

  /** First thing a ray meets: ground, bridge deck or (if `roofs`) roof. Direction must be normalised. */
  function cast(o, dx, dy, dz, out, roofs = true, max = 2600) {
    const top = (x, z, y) => { const g = ground.height(x, z, y); return roofs ? Math.max(g, roofAt(x, z)) : g; };
    let t = 0, last = 0;
    for (let i = 0; i < 220 && t < max; i++) {
      const x = o.x + dx * t, y = o.y + dy * t, z = o.z + dz * t; if (Math.abs(x) > 2390 || Math.abs(z) > 2390) return null;
      const h = top(x, z, y + 1), gap = y - h;
      if (gap <= 0) { let a = last, b = t; for (let k = 0; k < 9; k++) { const m = (a + b) / 2, mx = o.x + dx * m, mz = o.z + dz * m, my = o.y + dy * m; my <= top(mx, mz, my + 1) ? b = m : a = m; } out.x = o.x + dx * b; out.y = o.y + dy * b; out.z = o.z + dz * b; out.t = b; return out; }
      last = t; t += clamp(gap * .45, 1.2 + t * .004, 60);
    }
    return null;
  }

  const NO = new Set(['rail', 'tram', 'funicular', 'steps', 'motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed']);
  const rideable = r => !NO.has(r.k) && !r.tunnel && !r.passage && !r.area && r.w >= 1.5;
  /** Closest road segment to a point in space: a road on another level (bridge above, lane in the gorge below) counts as further away. */
  function closest(x, y, z, r, ok) {
    let best = null, bc = r;
    for (const g of [ground.roadGrid, ground.decks]) for (const s of g.query(x, z, r)) { if (!ok(s.r)) continue; const { t, d } = ground.project(s, x, z); if (d >= bc) continue; const sy = s.y0 + (s.y1 - s.y0) * t, c = d + Math.max(0, Math.abs(sy - y) - 2) * 1.6; if (c < bc) { bc = c; best = { road: s.r, d, x: s.x0 + (s.x1 - s.x0) * t, y: sy, z: s.z0 + (s.z1 - s.z0) * t, yaw: Math.atan2(s.x1 - s.x0, s.z1 - s.z0) }; } }
    return best;
  }
  /** Where a rider would land near (x,z): on the right-hand side of the nearest rideable road, clear of walls, facing the way we look (yaw, game convention). */
  function landing(x, z, yaw, r = 70, y = ground.height(x, z)) {
    const n = closest(x, y, z, r, rideable); if (!n) return null;
    const th = Math.cos(n.yaw - yaw) >= 0 ? n.yaw : n.yaw + Math.PI, off = n.road.w >= 5 ? n.road.w * .25 : 0;
    let px = n.x - Math.cos(th) * off, pz = n.z + Math.sin(th) * off; const c = collide.resolve(px, pz, .6, n.y); px = c.x; pz = c.z;
    return { x: px, z: pz, y: ground.height(px, pz, n.y + .5), yaw: unwrap(th, 0), road: n.road, name: streetName(n) };
  }
  const KIND = { cycleway: 'Cycle path', footway: 'Footpath', path: 'Path', track: 'Track', pedestrian: 'Pedestrian street', service: 'Side lane' };
  /** The road's own name, or the named street it runs along, or what it is. */
  const streetName = n => n.road.name ?? closest(n.x, n.y, n.z, 16, r => r.name && rideable(r))?.road.name ?? KIND[n.road.k] ?? 'Unnamed street';
  return { move, plan, swoop, timeFor, along, cast, landing, roofAt, rideable };
}

/** Title tour stops: [seconds, x, y, z, lookX, lookY, lookZ]. One slow loop: Corniche, Bock, red bridge, Kirchberg, old town, Adolphe, Gëlle Fra. */
const STOPS = [
  [0, -565, 96, 705, -440, 45, 470], [15, -475, 70, 605, -418, 48, 440], [30, -345, 74, 490, -560, 60, 540], [45, -300, 92, 335, -600, 62, 430],
  [61, -470, 122, 130, -800, 74, -190], [77, -490, 148, -70, -300, 96, -180], [92, -345, 150, -225, -40, 108, -290], [108, -180, 160, -90, -20, 118, -360],
  [125, -330, 168, -10, -760, 80, 90], [142, -640, 152, 200, -880, 74, 600], [158, -880, 136, 430, -850, 84, 690], [173, -930, 122, 690, -1120, 68, 850],
  [187, -985, 106, 890, -1165, 60, 839], [202, -965, 101, 950, -1165, 58, 835], [218, -865, 94, 985, -986, 82, 747], [234, -720, 106, 900, -827, 88, 690], [250, -565, 96, 705, -440, 45, 470],
];
export const TOUR = 250;
const KEYS = (() => { let last = null; return STOPS.map(([t, x, y, z, lx, ly, lz]) => { const dx = lx - x, dy = ly - y, dz = lz - z; let yaw = Math.atan2(-dx, -dz); if (last !== null) yaw = unwrap(yaw, last); last = yaw; return [t, x, y, z, yaw, Math.atan2(dy, Math.hypot(dx, dz))]; }); })();
const M = KEYS.length - 1, SPIN = KEYS[M][4] - KEYS[0][4];
const val = (i, c) => { const w = ((i % M) + M) % M, k = Math.floor(i / M); return KEYS[w][c] + (c === 0 ? k * TOUR : c === 4 ? k * SPIN : 0); };
/** Camera pose of the tour at t seconds: smooth (C1) in place, heading and speed. */
export function tourPose(t, out) {
  t = ((t % TOUR) + TOUR) % TOUR; let i = 0; while (i < M - 1 && KEYS[i + 1][0] <= t) i++;
  const t0 = val(i, 0), t1 = val(i + 1, 0), d = t1 - t0, u = (t - t0) / d, u2 = u * u, u3 = u2 * u, tm = val(i - 1, 0), tp = val(i + 2, 0);
  const f = c => { const a = val(i, c), b = val(i + 1, c), ma = (b - val(i - 1, c)) / (t1 - tm) * d, mb = (val(i + 2, c) - a) / (tp - t0) * d; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b + (u3 - u2) * mb; };
  out.x = f(1); out.y = f(2); out.z = f(3); out.yaw = f(4); out.pitch = f(5); return out;
}
/** Rise per metre flown forward for a look angle. A gentle look down at the city keeps the height; only a clear dive (past about 25 degrees) goes down. */
export const climbOf = pitch => { const s = Math.sin(pitch), u = clamp((-s - .3) / .35, 0, 1); return s >= 0 ? s : s * u * u * (3 - 2 * u); };
export const ease = u => { u = clamp(u, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };
/** Smooth a track of angles in place, ends fixed and starting and stopping at rest, until no step is larger than `max` radians. */
export function calmTrack(A, max) {
  const n = A.length - 1; for (let k = 0; k < 1500; k++) { let prev = A[0], big = 0; for (let i = 1; i < n; i++) { const c = A[i]; A[i] = (prev + 2 * c + A[i + 1]) / 4; prev = c; } if (k >= 60 && k % 20 === 0) { for (let i = 1; i <= n; i++) big = Math.max(big, Math.abs(A[i] - A[i - 1])); if (big < max) break; } } return A;
}
export const track = (A, u) => { const n = A.length - 1, q = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)), t = q - i, a = A[Math.max(0, i - 1)], b = A[i], c = A[i + 1], d = A[Math.min(n, i + 2)]; return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
