// Tram stops with shelters, station platforms and the funicular guideway: one solid mesh, one glass mesh.
import * as THREE from 'three';
import { Soup, hex, dress } from './kit.js';
import { TRAM_RAIL, TRAIN_RAIL } from './track.js';

const SLAB = hex(0xa9a49a), TOP = hex(0xb9b3a7), EDGE = hex(0xe9e6dc), TACT = hex(0xd8d0b8), DARK = hex(0x2c3136), STEEL = hex(0x8d959b), WOOD = hex(0x9a6a3e), LIT = hex(0xfff0d2), AMBER = hex(0xffa63a), RED = hex(0xc4202b), SIGN = hex(0x1b2a4a);

export async function buildStops(ctx, { paths, stops, rail, fun, halts = [] }) {
  const S = new Soup(), G = new Soup(), { ground, collide } = ctx, info = [], step = 3; let shelters = 0;
  const deck = (kind, x0, y0, z0, x1, y1, z1, hw) => { const r = { i: 0, k: 'platform', w: hw * 2, bridge: 1, name: kind, p: [x0, y0, z0, x1, y1, z1], n: [] }, m = hw + 1; ground.decks.add({ r, x0, y0, z0, x1, y1, z1, hw, seg: 0 }, Math.min(x0, x1) - m, Math.min(z0, z1) - m, Math.max(x0, x1) + m, Math.max(z0, z1) + m); };
  for (const [d, p] of paths.entries()) for (const st of stops[d]) {
    await ctx.breathe(); const s1 = Math.min(p.n - 2, st.s + 2), s0 = Math.max(1, st.s - 44), H = TRAM_RAIL + .24, N = Math.round((s1 - s0) / step), at = (s, o, y) => { const i = Math.round(s), w = p.yaw(i); return [p.x[i] - Math.cos(w) * o, p.y[i] + y, p.z[i] + Math.sin(w) * o]; }; // o = metres to the right
    const inMap = q => Math.max(Math.abs(q[0]), Math.abs(q[2])) < 2397; let wide = 3.6; for (let k = 0; k <= N; k++) for (let o = 2; o < wide + 1.4; o += .4) { const q = at(s0 + (s1 - s0) * k / N, o, 0); if (collide.buildingAt(q[0], q[2]) && !/roof|shelter/.test(JSON.stringify(collide.buildingAt(q[0], q[2]).t ?? {}))) { wide = Math.max(1.4, o - 1.6); break; } }
    const o0 = 1.42, o1 = o0 + wide;
    for (let k = 0; k < N; k++) {
      const a = s0 + (s1 - s0) * k / N, b = s0 + (s1 - s0) * (k + 1) / N, ya = k === 0 ? .02 : H, yb = k === N - 1 ? .02 : H, w = p.yaw(Math.round(a)), R = [-Math.cos(w), 0, Math.sin(w)], sh = [.96, 1.02, .985, 1.035][k * 7 & 3], q = (o, col, oo) => S.quad(at(a, o, ya), at(b, o, yb), at(b, oo, yb), at(a, oo, ya), [0, 1, 0], col.map(v => v * sh)); if (!inMap(at(a, 0, 0)) || !inMap(at(b, 0, 0))) continue;
      q(o0, EDGE, o0 + .22); q(o0 + .22, TOP, o0 + .55); q(o0 + .55, TACT, o0 + .85); q(o0 + .85, TOP, o1); S.quad(at(a, o0, ya), at(b, o0, yb), at(b, o0, -.3), at(a, o0, -.3), R.map(v => -v), SLAB); S.quad(at(a, o1, ya), at(b, o1, yb), at(b, o1, -.6), at(a, o1, -.6), R, SLAB);
      const m0 = at(a, (o0 + o1) / 2, ya), m1 = at(b, (o0 + o1) / 2, yb); deck('tram', ...m0, ...m1, wide / 2 - .55);
    }
    const mapped = ctx.world.buildings.some(b => b.t?.amenity === 'shelter' && Math.hypot(b.p[0] - st.x, b.p[1] - st.z) < 70);
    if (!mapped && wide > 2.2) for (const u of [.3, .7]) { const s = s0 + (s1 - s0) * u, o = at(s, 0, 0), w = p.yaw(Math.round(s)), f = [Math.sin(w), Math.cos(w)], b1 = -(o1 - .25), b0 = b1 + Math.min(1.7, wide - 1.3), y = H, L = 4.1; if (!inMap(o)) continue; shelter(o, f, L, b1, b0, y); shelters++; for (const e of [-1, 1]) collide.addSolid(o[0] + f[0] * e * (L - .2) + f[1] * b1, o[2] + f[1] * e * (L - .2) - f[0] * b1, .15, o[1], o[1] + 3); }
    { // stop sign, display and lamps
      const o = at(s1 - 5, 0, 0), w = p.yaw(Math.round(s1 - 5)), f = [Math.sin(w), Math.cos(w)], b = -(o1 - .4); if (inMap(o)) { S.box(o, f, -.05, .05, b - .05, b + .05, 0, 3.5, DARK); S.box(o, f, -.05, .05, b - .1, b + .62, 2.75, 3.4, SIGN, { g: .5 }); S.box(o, f, -.06, .06, b + .06, b + .46, 3.14, 3.24, EDGE, { g: 1 }); S.box(o, f, -.06, .06, b + .21, b + .31, 2.86, 3.14, EDGE, { g: 1 }); S.box(o, f, -.07, .07, b - .1, b + .62, 2.42, 2.68, DARK); S.box(o, f, -.08, .08, b, b + .5, 2.5, 2.58, AMBER, { g: 1 }); }
      for (const u of [.08, .5, .92]) { const s = s0 + (s1 - s0) * u, q = at(s, 0, 0), v = p.yaw(Math.round(s)), g = [Math.sin(v), Math.cos(v)]; if (!inMap(q)) continue; S.box(q, g, -.05, .05, -(o1 - .15), -(o1 - .25), 0, 4.6, DARK); S.box(q, g, -.09, .09, -(o1 - .15), -(o1 - 1.1), 4.55, 4.63, DARK); S.box(q, g, -.07, .07, -(o1 - .45), -(o1 - 1.05), 4.52, 4.55, LIT, { g: 1, bottom: true }); }
    }
    info.push({ name: st.name, x: st.x, z: st.z, dir: p.dir });
  }
  function shelter(o, f, L, b1, b0, y) {
    S.box(o, f, -L - .15, L + .15, b1 - .12, b0 + .2, y + 2.5, y + 2.62, DARK, { bottom: true }); S.box(o, f, -L + .2, L - .2, b0 - .1, b0 + .02, y + 2.46, y + 2.5, LIT, { g: 1, bottom: true });
    for (const a of [-L, -L / 3, L / 3, L]) S.box(o, f, a - .035, a + .035, b1, b1 + .07, y, y + 2.5, STEEL); for (const a of [-L, L]) S.box(o, f, a - .03, a + .03, b0 - .06, b0, y, y + 2.5, STEEL);
    G.box(o, f, -L + .05, L - .05, b1 + .02, b1 + .04, y + .15, y + 2.35, [.75, .85, .88]); for (const a of [-L, L]) G.box(o, f, a - .01, a + .01, b1 + .1, b0 - .1, y + .15, y + 2.35, [.75, .85, .88]);
    S.box(o, f, -L * .6, L * .45, b1 + .16, b1 + .56, y + .42, y + .48, WOOD); for (const a of [-L * .5, L * .35]) S.box(o, f, a - .04, a + .04, b1 + .2, b1 + .5, y, y + .42, DARK); S.box(o, f, L * .55, L * .85, b1 + .08, b1 + .14, y + .7, y + 2.1, EDGE, { g: .8 }); const pc = [RED, SIGN, hex(0x2f7d5b), hex(0xd98a1f)][shelters & 3], l0 = L * .57, l1 = L * .83; for (const [q0, q1, r0, r1, c] of [[0, 1, 1.12, 2.06, pc], [.12, .55, 1.5, 1.95, hex(0xf3e3c0)], [.62, .9, 1.25, 1.75, hex(0xf0b45a)], [.05, .8, .95, 1, DARK], [.05, .6, .84, .88, DARK]]) S.box(o, f, l0 + (l1 - l0) * q0, l0 + (l1 - l0) * q1, b1 + .06, b1 + (c === pc ? .145 : .15), y + r0, y + r1, c, { g: .8 });
  }
  // ---- side platforms at the Pfaffenthal halt, on the outer (right-hand) side of each track
  for (const { path: p, s: sc } of halts) {
    const H = TRAIN_RAIL + .5, o0 = 1.78, o1 = 4.5, s0 = Math.round(sc - 52), s1 = Math.round(sc + 48), at = (i, o, y) => { const w = p.yaw(i); return [p.x[i] - Math.cos(w) * o, p.y[i] + y, p.z[i] + Math.sin(w) * o]; };
    for (let a = s0; a < s1; a += 4) {
      const b = a + 4, w = p.yaw(a), R = [-Math.cos(w), 0, Math.sin(w)], sh = [.97, 1.02, .985, 1.03][(a >> 2) & 3], q = (o, col, oo) => S.quad(at(a, o, H), at(b, o, H), at(b, oo, H), at(a, oo, H), [0, 1, 0], col.map(v => v * sh)), low = i => { const t = at(i, o1 + .2, 0); return Math.min(-.3, Math.max(-9, ground.terrain(t[0], t[2]) - p.y[i] - .6)); };
      q(o0, EDGE, o0 + .3); q(o0 + .3, TOP, o0 + .85); q(o0 + .85, TACT, o0 + 1.15); q(o0 + 1.15, TOP, o1); S.quad(at(a, o0, H), at(b, o0, H), at(b, o0, -.4), at(a, o0, -.4), R.map(v => -v), SLAB); S.quad(at(a, o1, H), at(b, o1, H), at(b, o1, low(b)), at(a, o1, low(a)), R, SLAB);
      for (const [i, e] of [[s0, a], [s1, b]]) if (i === e) { const g = [Math.sin(w) * (i === s0 ? -1 : 1), 0, Math.cos(w) * (i === s0 ? -1 : 1)]; S.quad(at(i, o0, H), at(i, o1, H), at(i, o1, low(i)), at(i, o0, -.6), g, SLAB); }
      const m0 = at(a, (o0 + o1) / 2, H), m1 = at(b, (o0 + o1) / 2, H); deck('station', ...m0, ...m1, (o1 - o0) / 2 - .2);
      const o = at(a, 0, 0), f = [Math.sin(w), Math.cos(w)], n = (a - s0) / 4; if (ground.terrain(...[0, 2].map(k => at(a, o1 + .3, 0)[k])) < p.y[a] + .1) { for (const y of [.55, 1.05]) S.bar(at(a, o1 - .06, H + y), at(b, o1 - .06, H + y), .022, STEEL); S.box(o, f, -.03, .03, -(o1 - .03), -(o1 - .09), H, H + 1.1, STEEL); }
      if (n % 6 === 2) { S.box(o, f, -.05, .05, -(o1 - .2), -(o1 - .3), H, H + 4.4, DARK); S.box(o, f, -.09, .09, -(o1 - .2), -(o1 - 1.2), H + 4.35, H + 4.43, DARK); S.box(o, f, -.07, .07, -(o1 - .5), -(o1 - 1.15), H + 4.31, H + 4.35, LIT, { g: 1, bottom: true }); }
      if (n % 12 === 5) { S.box(o, f, -1.1, 1.1, -(o1 - .16), -(o1 - .22), H + 1.9, H + 2.4, SIGN, { g: .7 }); S.box(o, f, -.85, .5, -(o1 - .23), -(o1 - .25), H + 2.1, H + 2.2, EDGE, { g: 1 }); for (const e of [-1, 1]) S.box(o, f, e - .03, e + .03, -(o1 - .16), -(o1 - .22), H, H + 1.9, DARK); }
      if ((n === 2 || n === 22) && !collide.buildingAt(o[0], o[2])) { shelter(o, f, 3.4, -(o1 - .25), -(o1 - 1.6), H); shelters++; }
    }
  }
  // ---- central station: island platforms fill the wide gaps between neighbouring tracks
  const A = [-.322, .947], C = [.947, .322], x0 = -560, z0 = 1790, rows = []; for (let s = -180; s <= 110; s += 10) rows.push([]);
  for (const p of rail) { let ps = null, pl = 0; for (let i = 0; i < p.n; i++) { const dx = p.x[i] - x0, dz = p.z[i] - z0, s = dx * A[0] + dz * A[1], l = dx * C[0] + dz * C[1]; if (ps !== null && Math.abs(l) < 160 && Math.abs(s) < 200) { const k0 = Math.ceil((Math.min(s, ps) + 180) / 10), k1 = Math.floor((Math.max(s, ps) + 180) / 10); for (let k = k0; k <= k1; k++) if (rows[k]) { const f = (k * 10 - 180 - ps) / (s - ps || 1); rows[k].push([pl + (l - pl) * f, p.y[i]]); } } ps = s; pl = l; } }
  const gaps = rows.map(r => { r.sort((a, b) => a[0] - b[0]); const g = []; for (let i = 0; i + 1 < r.length; i++) { const w = r[i + 1][0] - r[i][0]; if (w > 8.5 && w < 16) g.push([r[i][0] + 1.78, r[i + 1][0] - 1.78, (r[i][1] + r[i + 1][1]) / 2]); } return g; });
  const PH = TRAIN_RAIL + .5; for (let k = 0; k + 1 < gaps.length; k++) for (const g of gaps[k]) {
    const h = gaps[k + 1].find(h => Math.abs(h[0] - g[0]) < 1.6 && Math.abs(h[1] - g[1]) < 1.6); if (!h) continue; const s = k * 10 - 180, Q = (s, l, y) => [x0 + A[0] * s + C[0] * l, y, z0 + A[1] * s + C[1] * l], q = (u, v, col) => S.quad(Q(s, u(g), g[2] + PH), Q(s + 10, u(h), h[2] + PH), Q(s + 10, v(h), h[2] + PH), Q(s, v(g), g[2] + PH), [0, 1, 0], col);
    q(v => v[0], v => v[0] + .3, EDGE); q(v => v[0] + .3, v => v[0] + .9, TOP); q(v => v[0] + .9, v => v[0] + 1.2, TACT); q(v => v[0] + 1.2, v => v[1] - 1.2, TOP); q(v => v[1] - 1.2, v => v[1] - .9, TACT); q(v => v[1] - .9, v => v[1] - .3, TOP); q(v => v[1] - .3, v => v[1], EDGE);
    for (const [e, sg] of [[0, -1], [1, 1]]) S.quad(Q(s, g[e], g[2] + PH), Q(s + 10, h[e], h[2] + PH), Q(s + 10, h[e], h[2] - .2), Q(s, g[e], g[2] - .2), [C[0] * sg, 0, C[1] * sg], SLAB); for (const [t, r, sg] of [[s, g, -1], [s + 10, h, 1]]) S.quad(Q(t, r[0], r[2] + PH), Q(t, r[1], r[2] + PH), Q(t, r[1], r[2] - .2), Q(t, r[0], r[2] - .2), [A[0] * sg, 0, A[1] * sg], SLAB);
    const c0 = Q(s, (g[0] + g[1]) / 2, g[2] + PH), c1 = Q(s + 10, (h[0] + h[1]) / 2, h[2] + PH); deck('station', ...c0, ...c1, (g[1] - g[0]) / 2 - .6);
    if (!collide.buildingAt(c0[0], c0[2])) { // slim butterfly canopy with a light strip, unless a mapped roof is already there
      const f = A, o = c0; S.box(o, f, -.12, .12, -.12, .12, 0, 3.7, STEEL); if (s > -120 && s < 80) { for (const e of [-1, 1]) { const P = (a, b, y) => [o[0] + f[0] * a + f[1] * b, o[1] + y, o[2] + f[1] * a - f[0] * b]; for (const [y, n] of [[3.72, -1], [3.84, 1]]) S.quad(P(0, 0, y), P(10, 0, y), P(10, e * 2.9, y + .45), P(0, e * 2.9, y + .45), [0, n, 0], n > 0 ? STEEL : EDGE, null, n < 0 ? .07 : 0); S.quad(P(0, e * 2.9, 4.17), P(10, e * 2.9, 4.17), P(10, e * 2.9, 4.3), P(0, e * 2.9, 4.3), [f[1] * e, 0, -f[0] * e], DARK); } S.box(o, f, 1, 9, -.1, .1, 3.62, 3.7, LIT, { g: 1, bottom: true }); } else S.box(o, f, -.1, .1, -.5, .5, 3.7, 3.78, LIT, { g: 1, bottom: true });
      if (k % 3 === 1) { S.box(o, f, 3, 5.4, -.5, .5, .42, .5, WOOD); S.box(o, f, 3.2, 3.3, -.4, .4, 0, .42, DARK); S.box(o, f, 5.1, 5.2, -.4, .4, 0, .42, DARK); S.box(o, f, 7, 7.12, -.9, .9, 2.5, 3, SIGN, { g: .7 }); S.box(o, f, 6.98, 7.14, -.7, .2, 2.7, 2.78, EDGE, { g: 1 }); }
    }
  }
  // ---- funicular guideway: concrete trough on the slope, two rails, passing loop hidden in the tunnel
  for (const { path: p } of fun) for (let i = 0; i + 4 < p.n; i += 4) {
    const a = i, b = i + 4, L = k => { const w = p.yaw(k); return [Math.cos(w), -Math.sin(w)]; }, la = L(a), lb = L(b), at = (k, l, o, y) => [p.x[k] + l[0] * o, p.y[k] + y, p.z[k] + l[1] * o], q = (o0, y0, o1, y1, h, c) => S.quad(at(a, la, o0, y0), at(b, lb, o0, y0), at(b, lb, o1, y1), at(a, la, o1, y1), h, c); if (ground.terrain(p.x[a], p.z[a]) > p.y[a] + 4.5) continue;
    q(-1.7, .1, 1.7, .1, [0, 1, 0], SLAB); for (const s of [-1, 1]) { q(s * 1.7, .1, s * 1.7, -5, [la[0] * s, 0, la[1] * s], SLAB); q(s * .55, .3, s * .67, .3, [0, 1, 0], STEEL); q(s * .55, .1, s * .55, .3, [-la[0] * s, 0, -la[1] * s], DARK); q(s * .67, .1, s * .67, .3, [la[0] * s, 0, la[1] * s], DARK); } q(-.04, .24, .04, .24, [0, 1, 0], DARK);
  }
  const mat = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: .05 }), ctx.uniforms, { key: 'stop', glow: 2.6 }), glass = new THREE.MeshStandardMaterial({ color: 0xbfd6dc, roughness: .08, metalness: .1, transparent: true, opacity: .28, depthWrite: false });
  const m = new THREE.Mesh(S.geometry({ uv: false }), mat), g = new THREE.Mesh(G.geometry({ uv: false, color: false, glow: false }), glass); m.name = 'rail-stops'; g.name = 'rail-glass'; m.castShadow = m.receiveShadow = true; for (const q of [m, g]) { q.matrixAutoUpdate = false; ctx.scene.add(q); }
  return { info, tris: S.t + G.t, shelters };
}
