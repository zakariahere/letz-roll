// Stairs with real treads, handrails, and tunnel mouths. Pure geometry into Buf (see net.js); these are solid and write depth.
import { Buf } from './net.js';
import { L } from './textures.js';

export function buildStairs(world, ground, cell = 240) {
  const T = ground.terrain, chunks = new Map(), stats = { flights: 0, treads: 0, railM: 0 };
  const quad = (B, a, b, c, d, n, uv, layer, shade) => { const i = [a, b, c, d].map((p, k) => B.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[k][0], uv[k][1], layer, shade)); // wound to face n
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], k = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; if (k > 0) { B.tri(i[0], i[1], i[2]); B.tri(i[0], i[2], i[3]); } else { B.tri(i[0], i[2], i[1]); B.tri(i[0], i[3], i[2]); } };
  for (const r of world.roads) {
    if (r.k !== 'steps' || r.bridge || r.tunnel) continue;
    let p = []; for (let i = 0; i < r.p.length; i += 3) { const q = p.at(-1); if (!q || Math.hypot(q[0] - r.p[i], q[1] - r.p[i + 2]) > .05) p.push([r.p[i], r.p[i + 2]]); } if (p.length < 2) continue;
    if (T(...p[0]) > T(...p.at(-1))) p.reverse(); // climb along the line
    const S = [0]; for (let i = 1; i < p.length; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const len = S.at(-1), hw = r.w / 2; if (len < .5) continue;
    const at = s => { let i = 0; while (i < S.length - 2 && S[i + 1] < s) i++; const t = (s - S[i]) / (S[i + 1] - S[i]), dx = (p[i + 1][0] - p[i][0]) / (S[i + 1] - S[i]), dz = (p[i + 1][1] - p[i][1]) / (S[i + 1] - S[i]); let nx = -dz, nz = dx; // ease the turn at corners
      const near = (j, w) => { if (j <= 0 || j >= p.length - 1) return; const l = S[j + 1] - S[j], k = S[j] - S[j - 1], ax = (p[j + 1][0] - p[j][0]) / l + (p[j][0] - p[j - 1][0]) / k, az = (p[j + 1][1] - p[j][1]) / l + (p[j][1] - p[j - 1][1]) / k, h = Math.hypot(ax, az); if (h < .4) return; nx = nx * (1 - w) - az / h * w; nz = nz * (1 - w) + ax / h * w; };
      const a = s - S[i], b = S[i + 1] - s; if (a < .8 && a <= b) near(i, 1 - a / .8); else if (b < .8) near(i + 1, 1 - b / .8); return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t, nx, nz]; };
    const ds = .1, m = Math.max(2, Math.ceil(len / ds)), Y = new Float64Array(m + 1); for (let i = 0; i <= m; i++) { const [x, z, nx, nz] = at(len * i / m), c = T(x, z), e = hw * .8; Y[i] = Math.min(c + .3, Math.max(c, T(x + nx * e, z + nz * e), T(x - nx * e, z - nz * e))); }
    for (let i = 1; i <= m; i++) Y[i] = Math.max(Y[i], Y[i - 1] - .004); // the flight never sags
    const rise = Y[m] - Y[0]; let rr = 0; for (let i = 1; i <= m; i++) rr = Math.max(rr, Y[i]); const n = Math.max(1, Math.round((rr - Y[0]) / .16)), h = Math.max(.1, (rr - Y[0]) / n) , y0 = Y[0];
    const lv = y => Math.max(0, Math.ceil((y - y0) / h - .15)); const steps = []; let cur = lv(Y[1]), s0 = 0; for (let i = 1; i <= m; i++) { const q = Math.max(cur, lv(Y[i])); if (q !== cur) { steps.push([s0, len * (i - 1) / m, cur]); s0 = len * (i - 1) / m; cur = q; } } steps.push([s0, len, cur]);
    const c0 = at(len / 2), ci = Math.floor(c0[0] / cell), cj = Math.floor(c0[1] / cell), key = ci * 1000 + cj; let C = chunks.get(key); if (!C) chunks.set(key, C = { x: (ci + .5) * cell, z: (cj + .5) * cell, b: new Buf() }); const B = C.b, layer = r.surface === 'wood' ? L.WOOD : r.surface === 'concrete' || r.surface === 'metal' ? L.CONCRETE : L.STONE; stats.flights++;
    let prev = y0 - .1; const tops = [];
    for (const [a, b, l] of steps) {
      if (b - a < .01) continue; const y = y0 + l * h + .03, cuts = [a]; for (const s of S) if (s > a + .05 && s < b - .05) cuts.push(s); while (b - cuts.at(-1) > 2.4) cuts.push(cuts.at(-1) + 2); cuts.push(b); stats.treads++;
      const [x0, z0, nx, nz] = at(Math.min(a + .001, len)), ux = nz, uz = -nx, A1 = [x0 - nx * hw, z0 - nz * hw], A2 = [x0 + nx * hw, z0 + nz * hw];
      if (y > prev + .01) quad(B, [A1[0], prev - .02, A1[1]], [A2[0], prev - .02, A2[1]], [A2[0], y, A2[1]], [A1[0], y, A1[1]], [-ux, 0, -uz], [[0, 0], [hw * 2, 0], [hw * 2, .16], [0, .16]], layer, .62);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const P = at(cuts[k] + .001), Q = at(cuts[k + 1] - .001), f = [[P[0] - P[2] * hw, P[1] - P[3] * hw], [P[0] + P[2] * hw, P[1] + P[3] * hw], [Q[0] + Q[2] * hw, Q[1] + Q[3] * hw], [Q[0] - Q[2] * hw, Q[1] - Q[3] * hw]], u = cuts[k], v = cuts[k + 1];
        const nose = Math.min(.05, (v - u) * .3); quad(B, [f[0][0], y, f[0][1]], [f[1][0], y, f[1][1]], [f[2][0], y, f[2][1]], [f[3][0], y, f[3][1]], [0, 1, 0], [[0, u], [hw * 2, u], [hw * 2, v], [0, v]], layer, 1 + ((l * 7) % 5) * .02);
        if (k === 0 && v - u > .15) { const e = at(u + nose); quad(B, [f[0][0], y + .004, f[0][1]], [f[1][0], y + .004, f[1][1]], [e[0] + e[2] * hw, y + .004, e[1] + e[3] * hw], [e[0] - e[2] * hw, y + .004, e[1] - e[3] * hw], [0, 1, 0], [[0, u], [hw * 2, u], [hw * 2, u + nose], [0, u + nose]], layer, 1.22); }
        for (const [g, e, sg] of [[f[0], f[3], -1], [f[1], f[2], 1]]) { const lo = Math.min(T(g[0], g[1]), T(e[0], e[1])) - .15; if (y - lo > .05) quad(B, [g[0], lo, g[1]], [e[0], lo, e[1]], [e[0], y, e[1]], [g[0], y, g[1]], [P[2] * sg, 0, P[3] * sg], [[u, lo], [v, lo], [v, y], [u, y]], layer, .85); }
      }
      prev = y; tops.push([(a + b) / 2, y]);
    }
    // a steel handrail on longer flights
    if (tops.length >= 7 && rise > 1) for (const sg of hw > 1.6 ? [-1, 1] : [1]) {
      const pts = []; for (let s = .15; ; s = Math.min(len - .15, s + 1.8)) { const [x, z, nx, nz] = at(s), i = Math.min(m, Math.round(s / len * m)), y = Math.max(...steps.filter(q => q[0] <= s + .01).slice(-1).map(q => y0 + q[2] * h), Y[i]) + .03; pts.push([x + nx * (hw - .08) * sg, y, z + nz * (hw - .08) * sg]); if (s >= len - .151) break; }
      const bar = (a, b, t) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); if (l < .02) return; const hx = Math.hypot(d[0], d[2]), s = hx < .01 ? [1, 0, 0] : [-d[2] / hx, 0, d[0] / hx], u = [(d[1] * s[2] - d[2] * s[1]) / l, (d[2] * s[0] - d[0] * s[2]) / l, (d[0] * s[1] - d[1] * s[0]) / l], q = (p, a, b) => [p[0] + s[0] * a * t + u[0] * b * t, p[1] + s[1] * a * t + u[1] * b * t, p[2] + s[2] * a * t + u[2] * b * t]; for (const [i, j, k, o, nn] of [[-1, -1, 1, -1, u.map(v => -v)], [1, -1, 1, 1, s], [1, 1, -1, 1, u], [-1, 1, -1, -1, s.map(v => -v)]]) quad(B, q(a, i, j), q(a, k, o), q(b, k, o), q(b, i, j), nn, [[0, 0], [.1, 0], [.1, l], [0, l]], L.CONCRETE, .3); };
      for (let i = 0; i < pts.length; i++) { const a = pts[i], t = [a[0], a[1] + .95, a[2]]; bar(a, t, .018); if (i) { const b = pts[i - 1]; bar([b[0], b[1] + .95, b[2]], t, .024); stats.railM += Math.hypot(a[0] - b[0], a[2] - b[2]); } }
    }
  }
  return { chunks, stats };
}

/** Find tunnel ends that come out into the open, and where the hillside is high enough to hold a mouth. */
export function findPortals(world, ground, collide) {
  const T = ground.terrain, open = new Map(), out = []; for (const r of world.roads) if (!r.tunnel) for (const n of r.n) (open.get(n) ?? open.set(n, []).get(n)).push(r);
  for (const r of world.roads) {
    if (!r.tunnel || r.passage || /rail|tram|funicular/.test(r.k)) continue;
    for (const e of [0, 1]) {
      const id = e ? r.n.at(-1) : r.n[0]; if (!open.has(id)) continue; const p = []; for (let i = 0; i < r.p.length; i += 3) p.push([r.p[i], r.p[i + 1], r.p[i + 2]]); if (e) p.reverse();
      const car = !/foot|path|cycle|steps|pedestrian/.test(r.k), H = car ? 4.6 : 2.6; let s = 0, hit = null;
      for (let i = 0; i + 1 < p.length && s < 26 && !hit; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1e-6; for (let q = 0; q < l && s + q < 26; q += .5) { const t = q / l, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t; if (collide?.buildingAt(x, z)) { hit = 'building'; break; } if (T(x, z) - Math.min(y, p[0][1]) > H * .55) { hit = { x, z, y: Math.min(y, p[0][1]), dx: (b[0] - a[0]) / l, dz: (b[2] - a[2]) / l, s: s + q }; break; } } s += l; }
      if (!hit || hit === 'building') continue; if (out.some(o => Math.hypot(o.x - hit.x, o.z - hit.z) < 3)) continue;
const w = Math.max(r.w, car ? 4 : 2), fx = -hit.dx, fz = -hit.dz, g = d => T(hit.x + fx * d, hit.z + fz * d); let back = 0;
      while (back < 10 && (g(back) > hit.y + .35 || g(back) - g(back + 1) > .28)) back += .5; back += 1.2; // LiDAR smears a wall over a few metres: stand at the foot of it
      const y = Math.min(hit.y, g(back)), top = g(back - 5 - back * .5) - y;
      if (back >= 11 || top < H * .6 || y - g(back + 1) > 1 || g(back + 4) - y > 1 || g(back + 10) - y > 2.2) continue; // no hill to hold it, a cliff edge, or a pit
      out.push({ x: hit.x, z: hit.z, dx: hit.dx, dz: hit.dz, y, back, face: [hit.x + fx * back, y, hit.z + fz * back], w, H, car, name: r.name, k: r.k, node: id, trim: back - hit.s - .4 });
    }
  }
  return out;
}

export function buildPortals(list, ground) {
  const B = new Buf(), T = ground.terrain;
  for (const o of list) {
    const hw = o.w / 2 + .35, H = o.H, sp = Math.min(H * .6, H - hw * .75 > 1 ? H - hw * .75 : H * .5), t = o.car ? .7 : .45, rx = -o.dz, rz = o.dx, fx = -o.dx, fz = -o.dz; // f faces out of the hill
    const back = o.back, [X, y, Z] = o.face, W = (u, v, d) => [X + rx * u + fx * d, y + v, Z + rz * u + fz * d];
    const put = (P, n, u, v, layer, sh) => B.v(P[0], P[1], P[2], n[0], n[1], n[2], u, v, layer, sh), F = [fx, 0, fz], face = (a, b, c) => { const p = B.pos, g = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], A = g(a), Q = g(b), C = g(c), n = [B.nor[a * 4], B.nor[a * 4 + 1], B.nor[a * 4 + 2]], ux = Q[0] - A[0], uy = Q[1] - A[1], uz = Q[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; ((uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]) > 0 ? B.tri(a, b, c) : B.tri(a, c, b); };
    const q4 = (a, b, c, d, n, uv, layer, sh) => { const i = [a, b, c, d].map((P, k) => put(P, n, uv[k][0], uv[k][1], layer, Array.isArray(sh) ? sh[k] : sh)); face(i[0], i[1], i[2]); face(i[0], i[2], i[3]); };
    const arch = []; arch.push([-hw, -.6]); const N = 12; for (let i = 0; i <= N; i++) { const a = Math.PI * (1 - i / N); arch.push([Math.cos(a) * hw, sp + Math.sin(a) * (H - sp)]); } arch.push([hw, -.6]);
    const top = H + t + .5, side = hw + t + (o.car ? 1.6 : .8), deep = back + 3.5;
    // the dark throat: lit at the lip, black a few metres in
    for (let i = 0; i + 1 < arch.length; i++) { const [a, b] = arch[i], [c, d] = arch[i + 1], nx = -(d - b), ny = c - a, l = Math.hypot(nx, ny) || 1, n = [-rx * nx / l, -ny / l, -rz * nx / l]; for (const [d0, d1, s0, s1] of [[0, -.35, .5, .2], [-.35, -1, .2, .02]]) q4(W(a, b, d0), W(c, d, d0), W(c, d, d1), W(a, b, d1), n, [[0, 0], [.5, 0], [.5, 1], [0, 1]], L.ASHLAR, [s0, s0, s1, s1]); }
    { const c = put(W(0, sp, -.95), F, 0, 0, L.STONE, 0); let p = -1, f = -1; for (const [u, v] of arch) { const k = put(W(u, v, -.95), F, u, v, L.STONE, 0); if (p >= 0) face(c, p, k); else f = k; p = k; } face(c, p, f); q4(W(-hw, .05, -.1), W(hw, .05, -.1), W(hw, .05, -.95), W(-hw, .05, -.95), [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], L.ASPHALT, [.5, .5, 0, 0]); }
    // voussoirs around the opening, standing proud
    for (let i = 0; i + 1 < arch.length; i++) { const e = ([u, v]) => { if (v <= sp) return [u + Math.sign(u) * t, v]; const l = Math.hypot(u, (v - sp) * hw / (H - sp)) || 1; return [u + u / l * t, v + (v - sp) * hw / (H - sp) / l * t]; }, a = arch[i], b = arch[i + 1], c = e(b), d = e(a), sh = i % 2 ? 1.3 : 1.12; q4(W(a[0], a[1], .14), W(b[0], b[1], .14), W(c[0], c[1], .14), W(d[0], d[1], .14), F, [a, b, c, d], L.ASHLAR, sh); const nx = d[0] - a[0], ny = d[1] - a[1], l = Math.hypot(nx, ny) || 1; q4(W(d[0], d[1], .14), W(c[0], c[1], .14), W(c[0], c[1], 0), W(d[0], d[1], 0), [rx * nx / l, ny / l, rz * nx / l], [[0, 0], [1, 0], [1, .14], [0, .14]], L.ASHLAR, 1); }
    // spandrel wall behind them, coping on top, and returns into the slope
    const rim = arch.map(([u, v]) => [u, v]); for (let i = 0; i + 1 < rim.length; i++) { const a = rim[i], b = rim[i + 1], A = i === 0 ? [-side, -.6] : [a[0] * side / hw, top], C = i + 2 === rim.length ? [side, -.6] : [b[0] * side / hw, top]; if (i === 0) q4(W(a[0], a[1], 0), W(b[0], b[1], 0), W(-side, top, 0), W(-side, -.6, 0), F, [a, b, [-side, top], [-side, -.6]], L.ASHLAR, .86); else if (i + 2 === rim.length) q4(W(a[0], a[1], 0), W(b[0], b[1], 0), W(side, -.6, 0), W(side, top, 0), F, [a, b, [side, -.6], [side, top]], L.ASHLAR, .86); else q4(W(a[0], a[1], 0), W(b[0], b[1], 0), W(C[0], C[1], 0), W(A[0], A[1], 0), F, [a, b, C, A], L.ASHLAR, .86); }
    q4(W(-side - .12, top, .2), W(side + .12, top, .2), W(side + .12, top + .3, .2), W(-side - .12, top + .3, .2), F, [[0, 0], [side * 2, 0], [side * 2, .3], [0, .3]], L.KERB, 1); q4(W(-side - .12, top + .3, .2), W(side + .12, top + .3, .2), W(side + .12, top + .3, -.5), W(-side - .12, top + .3, -.5), [0, 1, 0], [[0, 0], [side * 2, 0], [side * 2, .7], [0, .7]], L.KERB, 1.05); q4(W(-side - .12, top + .3, -.5), W(side + .12, top + .3, -.5), W(side + .12, top - .4, -.5), W(-side - .12, top - .4, -.5), [-fx, 0, -fz], [[0, 0], [side * 2, 0], [side * 2, .3], [0, .3]], L.KERB, .9);
    for (const sg of [-1, 1]) q4(W(side * sg, -.8, 0), W(side * sg, -.8, -deep), W(side * sg, top, -deep), W(side * sg, top, 0), [rx * sg, 0, rz * sg], [[0, 0], [deep, 0], [deep, top], [0, top]], L.ASHLAR, .8);
    q4(W(-side, top, 0), W(side, top, 0), W(side, top, -deep), W(-side, top, -deep), [0, 1, 0], [[0, 0], [side * 2, 0], [side * 2, deep], [0, deep]], L.ASHLAR, .75);
  }
  return B;
}
