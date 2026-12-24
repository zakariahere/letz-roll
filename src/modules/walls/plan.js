// Turns mapped lines into wall sections that fit the terrain. Pure logic: no three.js, so Node can test it.
import { rng, clamp } from '../../core/util.js';

/** Real cliffs sit on a 2 m grid, so every step in the terrain is smeared over a few metres. Per kind: how far from the
 *  mapped line to look for that step, how steep it must be, and how much the masonry leans back. */
const KINDS = {
  city_wall: { rank: 0, step: 2, reach: 8, near: 3.5, steep: .8, batter: .09, thick: .8 },
  retaining_wall: { rank: 1, step: 2, reach: 4.5, near: 2.5, steep: .6, batter: .035, thick: .45 },
  wall: { rank: 2, step: 2.5, reach: 3, near: 1.6, steep: .8, batter: .01, thick: .38 },
  fence: { rank: 3, step: 2.5, reach: 0, thick: .1 },
  hedge: { rank: 4, step: 1.5, reach: 0, thick: .9 },
  cliff: { rank: 5, step: 2, reach: 11, near: 4, steep: .75, thick: 0 },
};
const CLEAR = .4; // free metres kept between a road edge and anything solid
export const FREE = 'free';

/** Hash of points, for "is another line already here?" questions. */
class Near {
  constructor(c = 4) { this.c = c; this.m = new Map(); }
  add(o) { const k = Math.floor(o.x / this.c) * 65536 + Math.floor(o.z / this.c); (this.m.get(k) ?? this.m.set(k, []).get(k)).push(o); }
  find(x, z, r, ok) { const c = this.c; for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const o of this.m.get(i * 65536 + j) ?? []) if (Math.hypot(o.x - x, o.z - z) < r && ok(o)) return o; return null; }
}

/** True when something solid between y0 and y1 at (x,z) would stand in a mapped way. */
export function blocksRoad(ground, x, z, y0, y1, pad = CLEAR) { return roadIn(ground, x, z, y0, y1, pad) !== null; }
/** Height of the lowest way that something solid between y0 and y1 would obstruct, or null. A negative pad looks for the way's inside. */
export function roadIn(ground, x, z, y0, y1, pad = CLEAR) {
  let low = null;
  for (const g of [ground.roadGrid, ground.decks]) for (const s of g.at(x, z)) {
    const { t, d } = ground.project(s, x, z); if (d > s.hw + (pad < 0 ? Math.max(pad, s.hw * -.45) : pad)) continue;
    const y = s.y0 + (s.y1 - s.y0) * t; if (y1 > y + .35 && y0 < y + 2.7 && (low === null || y < low)) low = y;
  }
  return low;
}

/** Even stations along a polyline [x,y,z,…], keeping its corners. nx,nz point right of travel, stretched at mitres. */
export function stations(p, step) {
  const v = []; for (let i = 0; i < p.length; i += 3) { const l = v.at(-1); if (!l || Math.hypot(l[0] - p[i], l[1] - p[i + 2]) > .35) v.push([p[i], p[i + 2]]); }
  if (v.length < 2) return [];
  const closed = Math.hypot(p[0] - p.at(-3), p[2] - p.at(-1)) < .4 && v.length > 3; if (closed && Math.hypot(v[0][0] - v.at(-1)[0], v[0][1] - v.at(-1)[1]) > .01) v.push([...v[0]]);
  const out = [], dir = i => { const a = v[i], b = v[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  let u = 0;
  for (let i = 0; i < v.length - 1; i++) {
    const d = dir(i), prev = i ? dir(i - 1) : closed ? dir(v.length - 2) : d, n = Math.max(1, Math.round(d[2] / step));
    for (let k = 0; k < n; k++) {
      let tx = d[0], tz = d[1], turn = 0, m = 1;
      if (!k) { tx += prev[0]; tz += prev[1]; const l = Math.hypot(tx, tz); if (l < .2) { tx = d[0]; tz = d[1]; } else { tx /= l; tz /= l; } turn = Math.atan2(prev[0] * d[1] - prev[1] * d[0], prev[0] * d[0] + prev[1] * d[1]); m = 1 / Math.max(.6, Math.cos(turn / 2)); }
      out.push({ x: v[i][0] + d[0] * d[2] * k / n, z: v[i][1] + d[1] * d[2] * k / n, u: u + d[2] * k / n, nx: -tz * m, nz: tx * m, turn });
    }
    u += d[2];
  }
  const e = dir(v.length - 2), f = out[0]; out.push(closed ? { ...f, u } : { x: v.at(-1)[0], z: v.at(-1)[1], u, nx: -e[1], nz: e[0], turn: 0 });
  return out;
}

const H = new Float64Array(64), DO = .5;
/** Find the terrain step next to a station. Offsets grow towards the low side. */
export function profile(terrain, s, K) {
  const n = Math.round(K.reach / DO) * 2 + 1, o0 = -K.reach; for (let i = 0; i < n; i++) H[i] = terrain(s.x + s.nx * (o0 + i * DO), s.z + s.nz * (o0 + i * DO));
  let best = -1, g = K.steep * DO; for (let i = 0; i < n - 1; i++) if (Math.abs(o0 + (i + .5) * DO) <= K.near && H[i] - H[i + 1] > g) { g = H[i] - H[i + 1]; best = i; }
  if (best < 0) return null;
  let a = best, b = best + 1; const min = K.steep * .7 * DO; while (a > 0 && H[a - 1] - H[a] > min) a--; while (b < n - 1 && H[b] - H[b + 1] > min) b++;
  const top = H[a], foot = H[b], h = top - foot; let F = -99, Fr = -99; for (let i = a; i <= b; i++) { const o = o0 + i * DO + K.batter * (H[i] - foot); if (H[i] > foot + h * .12) F = Math.max(F, o); if (H[i] > foot + h * .38) Fr = Math.max(Fr, o); }
  return { top, foot, h, F, Fr, back: o0 + a * DO, front: o0 + b * DO, prof: K.batter === undefined ? Array.from(H.subarray(a, b + 1)) : null };
}

/** Masons build straight: replace a wobbly value along the wall by straight pieces within tol. cover: never fall below the original. */
export function straighten(a, key, tol, cover) {
  const n = a.length, y = a.map(s => s[key]), knots = [0]; const cut = (i, j) => { let w = -1, m = tol; for (let k = i + 1; k < j; k++) { const f = (a[k].u - a[i].u) / (a[j].u - a[i].u || 1), e = Math.abs(y[k] - y[i] - (y[j] - y[i]) * f); if (e > m) { m = e; w = k; } } if (w > 0) { cut(i, w); cut(w, j); } else knots.push(j); };
  let s = 0; for (let i = 1; i < n; i++) if (i === n - 1 || Math.abs(a[i].turn) > .35) { cut(s, i); s = i; }
  const v = knots.map(k => y[k]), lift = knots.map(() => 0);
  if (cover) for (let q = 0; q < knots.length - 1; q++) { const i = knots[q], j = knots[q + 1]; let d = 0; for (let k = i + 1; k < j; k++) d = Math.max(d, y[k] - y[i] - (y[j] - y[i]) * (a[k].u - a[i].u) / (a[j].u - a[i].u || 1)); lift[q] = Math.max(lift[q], d); lift[q + 1] = Math.max(lift[q + 1], d); }
  for (let q = 0; q < knots.length - 1; q++) { const i = knots[q], j = knots[q + 1]; for (let k = i; k <= j; k++) { const f = (a[k].u - a[i].u) / (a[j].u - a[i].u || 1); a[k][key] = (v[q] + lift[q]) * (1 - f) + (v[q + 1] + lift[q + 1]) * f; } }
}
const blur = (a, key, times) => { for (let k = 0; k < times; k++) { let p = a[0][key]; for (let i = 1; i < a.length - 1; i++) { const c = a[i][key]; a[i][key] = (p + 2 * c + a[i + 1][key]) / 4; p = c; } } };

/** @returns {{walls: object[], fences: object[], hedges: object[], cliffs: object[], stats: object}} runs of stations that are safe to build */
export async function plan(world, ground, collide, breathe = () => {}) {
  const terrain = ground.terrain, taken = new Near(), out = { walls: [], fences: [], hedges: [], cliffs: [], stats: { gaps: 0, dup: 0, inHouse: 0 } };
  const lines = world.lines.filter(l => KINDS[l.k] && l.p.length >= 6).sort((a, b) => KINDS[a.k].rank - KINDS[b.k].rank || a.i - b.i);
  const cliffs = new Near(6); for (const l of lines) if (l.k === 'cliff') for (const s of stations(l.p, 3)) cliffs.add(s);
  const house = (x, z) => { const b = collide.buildingAt(x, z); return b && !b.t?.historic && b.t?.building !== 'ruins'; };
  for (const l of lines) {
    await breathe();
    const K = KINDS[l.k], core = Math.hypot(l.p[0] + 550, l.p[2] - 500) < 1100, st = stations(l.p, l.k === 'cliff' && !core ? 3.4 : K.step); if (st.length < 2) continue; const len = st.at(-1).u; if (len < 1.2) continue;
    const r = rng(l.i), stepped = K.reach > 0;
    if (stepped) { let sum = 0; for (const s of st) sum += terrain(s.x + s.nx * 2.5, s.z + s.nz * 2.5) - terrain(s.x - s.nx * 2.5, s.z - s.nz * 2.5); if (sum > 0) for (const s of st) { s.nx = -s.nx; s.nz = -s.nz; s.turn = -s.turn; } }
    const near = st[0], old = Math.hypot(near.x + 550, near.z - 500) < 1250, given = parseFloat(l.height) || 0;
    const line = { i: l.i, k: l.k, name: l.name, old, seed: r(), thick: K.thick, batter: K.batter ?? 0 };
    const free = l.k === 'city_wall' ? 3.6 + r() * .8 : l.k === 'retaining_wall' ? .55 + r() * .3 : l.k === 'wall' ? (given || 1.35 + r() * .75) : l.k === 'fence' ? (given || 1.15 + r() * .75) : 1.15 + r() * .75;
    if (l.k === 'cliff') { for (const s of st) { const q = profile(terrain, s, K); s.ok = !!q && q.h > (core ? 2.2 : 4) && q.h > (q.front - q.back) * 1.3 && !house(s.x + s.nx * (q.front + q.back) / 2, s.z + s.nz * (q.front + q.back) / 2); s.soft = !s.ok && !!q && q.h > 2.2; if (q) Object.assign(s, q); } for (let i = 1; i < st.length; i++) if (st[i].soft && st[i - 1].ok) { let j = i; while (j < st.length && st[j].soft) j++; if (j < st.length && st[j].ok && j - i <= 4) for (let k = i; k < j; k++) st[k].ok = true; } for (const s of st) if (s.ok) { s.walled = !!taken.find(s.x, s.z, 5, w => w.k === 'city_wall' && w.h > 4); } runs(st, line, out.cliffs, out.stats, 3); continue; }
    // 1. fit every station to the ground
    let hit = 0; const crowd = l.k === 'wall' && st.length > 2;
    for (const s of st) {
      const q = stepped ? profile(terrain, s, K) : null, parapet = crowd && taken.find(s.x, s.z, 4.5, w => w.k === 'city_wall' && Math.abs(w.nx * s.nx + w.nz * s.nz) > .7);
      const m = Math.hypot(s.nx, s.nz), dup = taken.find(s.x, s.z, 1.3, w => w.i !== l.i && Math.abs(w.nx * s.nx + w.nz * s.nz) > .75 * m); if (dup) { s.ok = false; out.stats.dup++; continue; }
      if (q && q.h > .6 && !parapet) { Object.assign(s, q); s.rise = l.k === 'city_wall' ? 1 : l.k === 'wall' ? Math.min(free, 1.1) : .16; s.free = 0; hit++; }
      else { const a = terrain(s.x - s.nx * .5, s.z - s.nz * .5), b = terrain(s.x + s.nx * .5, s.z + s.nz * .5); s.top = Math.max(a, b); s.foot = Math.min(a, b); s.h = s.top - s.foot; s.F = K.thick / 2; s.back = -.5; s.rise = parapet ? 1 : free; s.free = 1; }
      s.ok = true;
    }
    // 2. even out steps along the line, 3. keep roads, water and houses clear
    const live = st.filter(s => s.ok); if (live.length < 2) continue; if (stepped) {
      for (const s of live) s.rk = l.k === 'city_wall' && !s.free && s.h > 6 && cliffs.find(s.x + s.nx * s.F, s.z + s.nz * s.F, 5, () => true) ? 1 : 0;
      blur(live, 'rk', 6); for (const s of live) if (s.rk > 0 && s.Fr !== undefined) s.F += (s.Fr - s.F) * s.rk;
      blur(live, 'F', 1); blur(live, 'top', 1); blur(live, 'rise', 2); const big = l.k === 'city_wall'; straighten(live, 'F', big ? .7 : .35, true); straighten(live, 'top', big ? .7 : .3, false);
    }
    for (const s of live) {
      const at = o => [s.x + s.nx * o, s.z + s.nz * o], bad = (o, up) => { const y1 = s.top + up; return blocksRoad(ground, ...at(o), s.foot, y1) || blocksRoad(ground, ...at(o - K.thick), s.free ? s.foot : s.top - .3, y1); };
      const slide = l.k === 'hedge' || l.k === 'fence' ? 1.2 : 1.6; let done = false;
      if (s.h > 1.2 && !s.free) for (let d = 0; d <= slide && !done; d += .4) for (const g of d ? [d, -d] : [0]) if (!bad(s.F + g, .2)) { s.F += g; done = true; break; }
      if (!done) for (let d = 0; d <= slide && !done; d += .4) for (const g of d ? [d, -d] : [0]) if (!bad(s.F + g, s.rise)) { s.F += g; done = true; break; }
      if (!done && !s.free && s.h > 2) { // a road runs along the wall head: finish the wall level with it
        const y = roadIn(ground, ...at(s.F), s.foot, s.top + .2) ?? roadIn(ground, ...at(s.F - K.thick), s.top - .3, s.top + .2); if (y !== null && y > s.foot + 1.5 && s.top - y < 3) { s.top = y - .1; done = !bad(s.F, .12); }
      }
      if (!done) { s.ok = false; out.stats.gaps++; continue; }
      if (bad(s.F, s.rise)) { s.rise = .12; s.low = 1; }
      const [x, z] = at(s.F - K.thick / 2); if (house(x, z)) { s.ok = false; out.stats.inHouse++; continue; }
      if (ground.coverName(x, z) === 'water') { s.ok = false; out.stats.gaps++; continue; }
    }
    // a path can slip between two stations: test the middle as well
    for (let i = 0; i < st.length - 1; i++) { const a = st[i], b = st[i + 1]; if (!a.ok || !b.ok) continue; for (const f of [.33, .67]) { const o = a.F * (1 - f) + b.F * f - K.thick / 2, x = (a.x + a.nx * o) * (1 - f) + (b.x + b.nx * o) * f, z = (a.z + a.nz * o) * (1 - f) + (b.z + b.nz * o) * f; if (blocksRoad(ground, x, z, Math.min(a.foot, b.foot), Math.max(a.top + a.rise, b.top + b.rise) - .15, .3)) { a.cut = true; break; } } }
    for (const s of st) if (s.ok) taken.add({ x: s.x, z: s.z, nx: s.nx, nz: s.nz, i: l.i, k: l.k, h: s.h });
    line.hit = hit / st.length; line.height = free;
    runs(st, line, l.k === 'fence' ? out.fences : l.k === 'hedge' ? out.hedges : out.walls, out.stats, 1);
  }
  return out;
}
function runs(st, line, into, stats, min) { let a = []; const flush = () => { if (a.length > min && a.at(-1).u - a[0].u > 2.4) into.push({ ...line, st: a }); a = []; }; for (const s of st) { if (!s.ok) { flush(); continue; } a.push(s); if (s.cut) { flush(); stats.gaps++; } } flush(); }
export { KINDS, clamp };
