// Walks a rider body along every open-air bridge way, both ways, from 12 m before the deck to 12 m after it.
// Pure: works in Node and in the browser (pass the live ctx.collide to include every module's posts and trunks).
const LEAD = 12, DS = .25, BODY = .36;
/** Points of a way every DS metres: [x, z, mapped y]. */
const dense = (P, a, b) => { const o = [], dir = a < b ? 1 : -1; for (let i = a; i !== b; i += dir) { const j = i + dir, dx = P[j * 3] - P[i * 3], dy = P[j * 3 + 1] - P[i * 3 + 1], dz = P[j * 3 + 2] - P[i * 3 + 2], l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / DS)); for (let k = o.length ? 1 : 0; k <= n; k++) o.push([P[i * 3] + dx * k / n, P[i * 3 + 2] + dz * k / n, P[i * 3 + 1] + dy * k / n]); } return o; };
export function crossings(world, ground, collide) {
  const at = new Map(), out = []; for (const r of world.roads) if (!r.tunnel && r.k !== 'steps') r.n.forEach((n, i) => (at.get(n) ?? at.set(n, []).get(n)).push([r, i]));
  /** The straightest continuation past an end, or null where the map has none. */
  const lead = (r, end) => { const N = r.n.length, i = end ? N - 1 : 0, j = end ? N - 2 : 1, p = r.p, ux = p[i * 3] - p[j * 3], uz = p[i * 3 + 2] - p[j * 3 + 2], ul = Math.hypot(ux, uz) || 1; let best = null;
    for (const [o, k] of at.get(r.n[i]) ?? []) { if (o === r) continue; for (const s of [1, -1]) { if (k + s < 0 || k + s >= o.n.length) continue; if (Math.abs(o.p[k * 3 + 1] - p[i * 3 + 1]) > 3) continue; /* a lift landing: the other way is on another floor */ const vx = o.p[(k + s) * 3] - o.p[k * 3], vz = o.p[(k + s) * 3 + 2] - o.p[k * 3 + 2], c = (ux * vx + uz * vz) / ul / (Math.hypot(vx, vz) || 1); if (c > .2 && (!best || c > best.c)) best = { c, o, k, s }; } }
    return best ? dense(best.o.p, best.k, best.s > 0 ? best.o.n.length - 1 : 0).slice(0, LEAD / DS) : null; };
  for (const r of world.roads) {
    if (!r.bridge || r.tunnel) continue; const N = r.n.length, L0 = lead(r, 0), L1 = lead(r, 1), mid = dense(r.p, 0, N - 1), line = [...(L0 ? [...L0].reverse().slice(0, -1) : []), ...mid, ...(L1 ? L1.slice(1) : [])], from = L0 ? L0.length - 1 : 0, to = from + mid.length - 1;
    for (const dir of [1, -1]) {
      const Q = dir > 0 ? line : [...line].reverse(); let y = null, step = 0, block = 0, off = 0, where = null, at2 = null, offAt = null, by = null;
      Q.forEach(([x, z, h], k) => { const on = dir > 0 ? k >= from && k <= to : line.length - 1 - k >= from && line.length - 1 - k <= to, s = ground.sample(x, z, y === null ? h + .3 : y + .05, .6), d = y === null ? 0 : Math.abs(s.y - y); if (d > step) { step = d; where = [x, z]; } y = s.y; const q = collide.resolve(x, z, BODY, y + .3), m = Math.hypot(q.x - x, q.z - z); if (q.hit && m > .02) { if (!block) { at2 = [x, z]; by = collide.buildingAt(x, z)?.i ?? null; } block++; } if (on && Math.abs(y - h) > off) { off = Math.abs(y - h); offAt = [x, z]; } });
      out.push({ i: r.i, k: r.k, name: r.name, dir, L: Math.round(mid.length * DS), step: +step.toFixed(2), stepAt: where?.map(Math.round), block, blockAt: at2?.map(v => +v.toFixed(1)), by, off: +off.toFixed(2), offAt: offAt?.map(Math.round) });
    }
  }
  return out;
}
