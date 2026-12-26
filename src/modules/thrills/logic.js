// Pure rules shared by the extra things to do: bungee, tram rides, paddling, the duck race, Melusina, Kachkéis power and skating.
export const G = 9.81;

/** A bungee jump as depth below the deck (m, positive down). The cord is slack for the first 45 % and stops the first fall at `drop`. */
export function createJump(drop) {
  const L = drop * .45, D = drop * 1.06, k = 2 * G * D / ((D - L) ** 2), c = .3, J = { s: 0, v: 0, t: 0, max: 0, L, rest: L + G / k, drop,
    step(dt) { for (let n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; n > 0; n--) { const e = J.s - L, a = G - (e > 0 ? k * e + c * J.v : 0) - .003 * J.v * Math.abs(J.v); J.v += a * h; J.s += J.v * h; J.t += h; if (J.s > J.max) J.max = J.s; } return J; } };
  return J;
}

/** A polyline to travel along. pts: [[x, y, z], …]. at(s, out) fills out = {x, y, z, tx, tz} with a unit heading. */
export function makePath(pts) {
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  const len = acc.at(-1); let j = 0;
  return { len, pts, at(s, out = {}) { s = s < 0 ? 0 : s > len ? len : s; if (acc[j] > s) j = 0; while (j < acc.length - 2 && acc[j + 1] < s) j++; const a = pts[j], b = pts[j + 1], d = acc[j + 1] - acc[j] || 1, t = (s - acc[j]) / d; out.x = a[0] + (b[0] - a[0]) * t; out.y = a[1] + (b[1] - a[1]) * t; out.z = a[2] + (b[2] - a[2]) * t; out.tx = (b[0] - a[0]) / d; out.tz = (b[2] - a[2]) / d; return out; } };
}
/** Cut the stretch s0…s1 out of a flat [x, y, z, …] line, one point every `step` metres. */
export function stretch(p, s0, s1, step = 3) {
  const raw = []; for (let i = 0; i < p.length; i += 3) raw.push([p[i], p[i + 1], p[i + 2]]); const P = makePath(raw), out = [], o = {};
  for (let s = s0; s <= Math.min(s1, P.len); s += step) { P.at(s, o); out.push([o.x, o.y, o.z]); } return out;
}

const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Rubber duck i of the race at time t on a course L metres long: distance along it, sideways offset, bob and wobble. They loop for ever. */
export function duckAt(i, t, L, out = {}) {
  const v = 1.25 + hash(i) * 1.1; out.s = (hash(i + 500) * L + t * v) % L; out.off = (hash(i + 900) * 2 - 1) * 2.3 + Math.sin(t * .31 + i) * .5; out.bob = Math.sin(t * 2.3 + i * 1.9) * .05; out.yaw = Math.sin(t * .7 + i * 2.3) * .6; out.roll = Math.sin(t * 1.7 + i) * .14; return out;
}

/** Is the point beside this tram? Distance to the line from its back to its front. */
export function besideTram(tr, x, z) { const ax = tr.back.x, az = tr.back.z, dx = tr.front.x - ax, dz = tr.front.z - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }
export const canBoard = (tr, x, y, z) => !tr.hidden && tr.doors > .5 && Math.abs(tr.y - y) < 4 && besideTram(tr, x, z) < 6.5;

/** A skater's lap on a rink {x, z, yaw, w, d}: position at angle a, on the same oval the market's skaters use. */
export function skateAt(r, a, lane = .78) { const x = Math.cos(a) * (r.w / 2 - 1.3) * lane, z = Math.sin(a) * (r.d / 2 - 1.2) * lane, cs = Math.cos(r.yaw), sn = Math.sin(r.yaw); return [r.x + x * cs + z * sn, r.z - x * sn + z * cs]; }

/** Kachkéis power: how long it lasts and how long the cheese takes to settle before the next helping. */
export const CHEESE = { secs: 25, again: 45, hop: 7.4 };
export const LEGEND = ['Melusina! Count Siegfried’s wife, who slipped into the Alzette in 963 and was never seen again', 'They say she knits a shirt, one stitch every seven years. When it is done, the city sinks', 'She waves. Legend says a kiss would free her. You are on a bike. Maybe next time'];
