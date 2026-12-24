// Where cars are parked: half on the pavement along quiet streets, clear of junctions, crossings, stops, walls and posts. No three.js.
import { rng } from '../../core/util.js';
import { Grid } from '../../core/ground.js';
import { lanePath, crossPath } from './network.js';
const STREET = /^(residential|unclassified|living_street)$/, VEH = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)/;
export async function planParking(world, ground, collide, types, net, breathe = async () => {}) {
  const keep = new Grid(16), out = [], block = (x, z, r) => keep.add({ x, z, r }, x - r, z - r, x + r, z + r);
  const uses = new Map(); for (const r of world.roads) if (!r.tunnel) for (const n of r.n) uses.set(n, (uses.get(n) ?? 0) + 1);
  for (const r of world.roads) if (!r.tunnel) r.n.forEach((n, i) => { if (uses.get(n) > 1 && (VEH.test(r.k) || r.k === 'tram')) block(r.p[i * 3], r.p[i * 3 + 2], r.k === 'service' ? 6.5 : 9.5); else if (uses.get(n) > 1) block(r.p[i * 3], r.p[i * 3 + 2], 5); });
  for (const p of world.points) if (p.k === 'highway') block(p.x, p.z, p.v === 'bus_stop' ? 13 : p.v === 'crossing' ? 7 : p.v === 'traffic_signals' ? 12 : 1);
  const blocked = (x, z) => { for (const b of keep.at(x, z)) if ((b.x - x) ** 2 + (b.z - z) ** 2 < b.r * b.r) return true; return false; };
  for (const r of world.roads) {
    if (!STREET.test(r.k) || r.tunnel || r.bridge || r.area || r.passage || (r.k === 'living_street' && r.w < 5)) continue;
    const R = rng(r.i), full = .35 + R() * .5, right = R() < .85, left = r.w > 5 ? R() < .7 : R() < .35; let carry = 4 + R() * 3;
    for (let i = 0; i + 5 < r.p.length; i += 3) {
      const x0 = r.p[i], z0 = r.p[i + 2], dx = r.p[i + 3] - x0, dz = r.p[i + 5] - z0, L = Math.hypot(dx, dz) || 1e-3, ux = dx / L, uz = dz / L, y0 = r.p[i + 1], dy = r.p[i + 4] - y0;
      let s = carry; for (; s < L; s += 6) {
        for (const side of [1, -1]) {
          const roll = R(), pick = R(), tint = R(), back = R(), nudge = R(); if (!(side > 0 ? right : left) || roll > full || s < 2.6 || s > L - 2.6) continue;
          let t = 0, q = pick * .9; for (; t < 3; t++) if ((q -= [.36, .25, .22, .07][t]) < 0) break; const T = types[t], off = r.w / 2 + T.wid / 2 - .1 + nudge * .12, a = s + (nudge - .5) * .7, x = x0 + ux * a - uz * off * side, z = z0 + uz * a + ux * off * side; if (blocked(x, z)) continue;
          let ok = true; for (const k of [-1.75, 0, 1.75]) { const px = x + ux * k, pz = z + uz * k; if (collide.resolve(px, pz, T.wid / 2 + .12, y0 + dy * a / L + .3).hit || collide.buildingAt(px, pz)) { ok = false; break; }
            for (const o of ground.decks.at(px, pz)) { const u = ground.project(o, px, pz); if (u.d < o.hw + T.wid / 2 + .7 && Math.abs(o.y0 + (o.y1 - o.y0) * u.t - y0) < 2.5) { ok = false; break; } } if (!ok) break; // keep the ends of boardwalks and bridges free
            for (const g of [ground.roadGrid, ground.decks]) for (const o of g.at(px, pz)) { if (o.r === r) continue; const d = ground.project(o, px, pz).d; if (VEH.test(o.r.k) ? d < o.hw + T.wid / 2 - .15 && o.r.name !== r.name || d < o.hw + T.wid / 2 - .25 : /tram|rail/.test(o.r.k) ? d < 2.7 : o.r.k === 'steps' ? d < 2 : d < .5) { ok = false; break; } } if (!ok) break; }
          if (!ok) continue;
          const f = side > 0 || r.oneway === 'yes' ? 1 : -1, dir = back < .06 ? -f : f, hx = ux * dir, hz = uz * dir, e = T.wb / 2, h = (a, b) => ground.terrain(x + hx * a - hz * b, z + hz * a + hx * b), yf = h(e, 0), yr = h(-e, 0), l = h(0, -.8), g = h(0, .8);
          if (Math.abs(l - g) > .45 || Math.abs(yf - yr) > .75 || Math.abs((yf + yr) / 2 - (y0 + dy * a / L)) > .7) continue;
          out.push({ x, y: Math.max((yf + yr) / 2, (l + g) / 2) + .05, z, yaw: Math.atan2(hx, hz), pitch: Math.atan2(yf - yr, T.wb), roll: Math.atan2(l - g, 1.6), type: t, tint });
        }
      } carry = s - L;
    } await breathe();
  }
  // last word: nothing may stand within reach of a driving line, turning curves included
  const lot = new Grid(8); for (const p of out) lot.add(p, p.x - 3, p.z - 3, p.x + 3, p.z + 3);
  const sweep = q => { for (let i = 0; i < q.n; i++) for (const p of lot.at(q.x[i], q.z[i])) { if (p.off || Math.abs(p.y - q.y[i]) > 2) continue; const T = types[p.type], s = Math.sin(p.yaw), c = Math.cos(p.yaw), dx = q.x[i] - p.x, dz = q.z[i] - p.z, f = Math.max(0, Math.abs(dx * s + dz * c) - T.len / 2), w = Math.max(0, Math.abs(dx * c - dz * s) - T.wid / 2); if (f * f + w * w < 1.2 ** 2) p.off = true; } };
  for (const l of net.links) if (l.alive) { for (let k = 0; k < l.n; k++) { sweep(lanePath(net, l, k)); for (const r of l.routes) sweep(crossPath(net, r, k, Math.min(k, r.out.n - 1))); } await breathe(); }
  return out.filter(p => !p.off);
}
