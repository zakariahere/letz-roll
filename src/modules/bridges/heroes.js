// The famous bridges. Each hero fills its own bin and tells buildWay how its deck ways should look. Pure data, no three.js.
import { L, rgb, Path, arcade, sweep, range, floodlight } from './kit.js';
import { C } from './ways.js';

const stone = c => ({ l: L.ashlar, c }), xz = p => [p[0], p[2]], names = (ways, re) => ways.filter(r => re.test(r.name ?? ''));
const cornice = (bin, path, a, b, o0, o1, top, m, { h = .45, out = .38, dentil = 0, glow = .3 } = {}) => {
  for (const [o, d] of [[o0, -1], [o1, 1]]) { sweep(bin, path, range(a, b, 5), s => { const y = top(s); return [[o - d * .1, y], [o + d * out, y], [o + d * out, y - h * .55], [o + d * out * .5, y - h], [o - d * .1, y - h]]; }, { ...m, g: glow });
    if (dentil) for (let s = a + dentil / 2; s < b; s += dentil) { const p = path.at(s, o + d * out * .42), f = path.frame(s), y = top(s) - h; bin.post(p[0], p[2], y - .42, y, f.tx, f.tz, dentil * .24, out * .5, { ...m, g: glow }, 'bs'); } }
};
/** Pick the pier layout that keeps the most valley roads clear. */
function fit(path, a, b, ns, o0, o1, env, pw) {
  let best = null; for (const n of ns) for (const da of [0, 1.5, 3, 4.5]) for (const db of [0, 1.5, 3, 4.5]) { const piers = Array.from({ length: n + 1 }, (_, i) => a + da + (b - db - a - da) * i / n); let hit = 0; for (const s of piers.slice(1, -1)) { const y = path.frame(s).y; for (const o of [o0, (o0 + o1) / 2, o1]) { const [x, z] = xz(path.at(s, o)); for (const g of env.ground.roadGrid.at(x, z)) if (Math.min(g.y0, g.y1) < y - 4 && env.ground.project(g, x, z).d < g.hw + pw / 2 + .4) hit++; } } const q = hit + Math.abs(n - ns[0]) * .3 + (da + db) * .02; if (!best || q < best.q) best = { q, piers, hit }; } return best.piers;
}
const span = (path, T, min) => { const gap = s => { const [x, y, z] = path.at(s); return y - T(x, z); }; let a = 0, b = path.L; while (a < b && gap(a) < min) a += 1; while (b > a && gap(b) < min) b -= 1; return [a, b]; };

export function heroes(env, binOf) {
  const { ways, byId } = env.decks, T = env.T, opt = new Map(), set = (ids, o) => ids.forEach(i => byId.has(i) && opt.set(i, { ...opt.get(i), ...o })), info = {};
  const base = path => (s, o) => { const p = path.at(s, o); return T(p[0], p[2]) - 1; };
  const minTop = (path, ids, drop) => { const rs = ids.map(i => byId.get(i)).filter(Boolean), tab = range(0, path.L, 3).map(s => { const f = path.frame(s); let y = 1e9; for (const r of rs) { let bd = 40, h = null; for (let i = 0; i + 5 < r.p.length; i += 3) { const q = env.ground.project({ x0: r.p[i], z0: r.p[i + 2], x1: r.p[i + 3], z1: r.p[i + 5] }, f.x, f.z); if (q.d < bd) { bd = q.d; h = r.p[i + 1] + (r.p[i + 4] - r.p[i + 1]) * q.t; } } if (h !== null) y = Math.min(y, h); } return y - drop; }); return s => { const t = Math.max(0, Math.min(.99999, s / path.L)) * (tab.length - 1), i = t | 0; return tab[i] + (tab[i + 1] - tab[i]) * (t - i); }; };
  const abutment = (bin, path, a, b, o0, o1, top, m) => { if (b - a < .3) return; const c = [[a, o0], [b, o0], [b, o1], [a, o1]]; bin.hexa(c.map(([s, o]) => { const p = path.at(s, o); return [p[0], T(p[0], p[2]) - 1.5, p[2]]; }), c.map(([s, o]) => path.at(s, o, top(s))), m, 's', .5, .25); };

  // ---- Pont Adolphe: twin 85 m arches, spandrel arcades, side arches, hanging bike path
  const road = byId.get(26774765), tram = byId.get(643093752);
  if (road && tram) {
    const bin = binOf('adolphe'), near = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]), e = r => [r.p.slice(0, 3), r.p.slice(-3)], [ra, rb] = e(road); let [ta, tb] = e(tram); if (near(ra, ta) > near(ra, tb)) [ta, tb] = [tb, ta];
    const mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), path = new Path([...mid(ra, ta), ...mid(rb, tb)]), side = Math.sign((road.p[0] - path.P[0][0]) * -path.D[0][1] + (road.p[2] - path.P[0][2]) * path.D[0][0]) || 1;
    const w = near(ra, ta) / 2, lo = -(w + tram.w / 2 + .5), hi = w + road.w / 2 + .5, o0 = side > 0 ? lo : -hi, o1 = side > 0 ? hi : -lo, top = s => path.frame(s).y - .62;
    const S = stone(C.sand), Lt = stone(C.sandLight), sc = path.L / 2, h = 42.3, crown = path.frame(sc).y - 2.7, foot = Math.min(T(...xz(path.at(sc - h))), T(...xz(path.at(sc + h)))) - 4, R = Math.min(31, crown - foot);
    const curve = (s, H, c, r) => { const t = Math.min(1, Math.abs(s - sc) / H); return c - r * (1 - (1 - t ** 2.15) ** .8); }, intr = s => curve(s, h, crown, R), extr = s => curve(s, h + 3.4, crown + 1.65, R + 1.65), G = y => Math.min(1, floodlight(y, 30, 13) + .12), ribW = 5.1;
    const ribs = [[o0, o0 + ribW], [o1 - ribW, o1]], n = 56, sAt = k => sc - h * Math.cos(Math.PI * k / n), ox = (s, d) => { const f = path.frame(s); return [-f.tz * d, 0, f.tx * d]; };
    for (const [a, b] of ribs) {
      for (let k = 0; k < n; k++) { const s0 = sAt(k), s1 = sAt(k + 1), i0 = intr(s0), i1 = intr(s1), e0 = extr(s0), e1 = extr(s1);
        for (const [o, d] of [[a, -1], [b, 1]]) { bin.quad(path.at(s0, o, i0), path.at(s1, o, i1), path.at(s1, o, e1), path.at(s0, o, e0), ox(sc, d), [[s0, i0], [s1, i1], [s1, e1], [s0, e0]], { ...S, g: [G(i0), G(i1), G(e1), G(e0)] });
          const r = .95, u = o + d * .12, q0 = i0 + (e0 - i0) * .5, q1 = i1 + (e1 - i1) * .5; bin.quad(path.at(s0, u, i0), path.at(s1, u, i1), path.at(s1, u, q1), path.at(s0, u, q0), ox(sc, d), [[s0 * r, 0], [s1 * r, 0], [s1 * r, .9], [s0 * r, .9]], { ...Lt, g: [G(i0), G(i1), G(q1), G(q0)] }); }
        bin.quad(path.at(s0, a - .12, i0), path.at(s1, a - .12, i1), path.at(s1, b + .12, i1), path.at(s0, b + .12, i0), [path.D[0][0] * (sc - s0) * .3, -20, path.D[0][1] * (sc - s0) * .3], [[a, s0 * 1.4], [a, s1 * 1.4], [b, s1 * 1.4], [b, s0 * 1.4]], { ...S, g: [G(i0) * 1.2, G(i1) * 1.2, G(i1) * 1.2, G(i0) * 1.2] });
        bin.quad(path.at(s0, a, e0), path.at(s1, a, e1), path.at(s1, b, e1), path.at(s0, b, e0), [0, 1, 0], [[a, s0], [a, s1], [b, s1], [b, s0]], S); }
      const step = 5.5, m = 5; for (const d of [-1, 1]) { const p0 = sc + d * (h - .2), ps = Array.from({ length: m + 1 }, (_, i) => p0 - d * step * i).sort((x, y) => x - y), pe = d < 0 ? ps.at(-1) : ps[0]; arcade(bin, path, { o0: a, o1: b, piers: ps, top, base: s => Math.min(extr(s - .6), extr(s + .6)) - .35, pw: 1.15, crown: .95, batter: 0, stone: C.sand, ring: C.sandLight, segs: 12, ringT: .42, band: true, glow: .75 });
        const qs = range(Math.min(pe, sc), Math.max(pe, sc), 3); for (let i = 1; i < qs.length; i++) for (const [o, dd] of [[a, -1], [b, 1]]) { const u = qs[i - 1], v = qs[i]; bin.quad(path.at(u, o, extr(u) - .1), path.at(v, o, extr(v) - .1), path.at(v, o, top(v)), path.at(u, o, top(u)), ox(sc, dd), [[u, extr(u)], [v, extr(v)], [v, top(v)], [u, top(u)]], { ...S, g: .3 }); } }
    }
    // main piers with pilasters, side arches and abutments
    for (const d of [-1, 1]) { const c = sc + d * (h + 3), a = c - 3.1, b = c + 3.1, y0 = Math.min(T(...xz(path.at(c, o0))), T(...xz(path.at(c, o1)))) - 2, yT = top(c), cuts = 6, r = y => { const k = .035 * (yT - y); return [path.at(a - k * .4, o0 - .5 - k, y), path.at(b + k * .4, o0 - .5 - k, y), path.at(b + k * .4, o1 + .5 + k, y), path.at(a - k * .4, o1 + .5 + k, y)]; };
      for (let i = 0; i < cuts; i++) { const u = y0 + (yT - y0) * i / cuts, v = y0 + (yT - y0) * (i + 1) / cuts; bin.hexa(r(u), r(v), S, i === cuts - 1 ? 'ts' : 's', G(u), G(v)); }
      for (const y of [intr(sc - h) + 1, yT - 5.2]) bin.hexa(r(y).map((p, i) => p), r(y + .55), Lt, 's', .5);
      for (const o of [o0 - .5, o1 + .5]) { const p = path.at(c, o), f = path.frame(c); bin.post(p[0], p[2], y0, yT - 1, f.tx, f.tz, 1.7, .55, { ...S, g: .55 }, 'ts'); bin.post(p[0], p[2], yT - 1, yT - .3, f.tx, f.tz, 2.05, .9, { ...Lt, g: .4 }, 'tbs'); }
      const far = d < 0 ? 3 : path.L - 3, near1 = d < 0 ? a : b, ps = [far + d * -3, near1 + d * -.9].sort((x, y) => x - y); arcade(bin, path, { o0, o1, piers: ps, top, base: base(path), pw: 1.8, crown: 1.9, stone: C.sand, ring: C.sandLight, segs: 24, ringT: .95, batter: .01, band: false, glow: .9 }); abutment(bin, path, d < 0 ? 0 : ps[1], d < 0 ? ps[0] : path.L, o0, o1, top, S); env.pierSolids?.(c, 3.4, o0 - 1, o1 + 1, y0, yT, path); }
    // deck plate and cornice; the lower pavements are carried on stone brackets
    bin.hexa([path.at(0, o0, top(0) - .5), path.at(path.L, o0, top(path.L) - .5), path.at(path.L, o1, top(path.L) - .5), path.at(0, o1, top(0) - .5)], [path.at(0, o0, top(0) + .3), path.at(path.L, o0, top(path.L) + .3), path.at(path.L, o1, top(path.L) + .3), path.at(0, o1, top(0) + .3)], { l: L.concrete, c: C.sandGrey, g: .3 }, 'bst');
    cornice(bin, path, 0, path.L, o0, o1, s => top(s) + .32, Lt, { h: .5, out: .4, dentil: 1.1 });
    for (const id of [482638042, 474205154]) { const r = byId.get(id); if (!r) continue; const q = new Path(r.p); for (let s = 1.2; s < q.L; s += 2.4) { const f = q.frame(s), c = path.P[0], k = (f.x - c[0]) * -path.D[0][1] + (f.z - c[2]) * path.D[0][0], d = Math.sign(k), wall = d < 0 ? o0 : o1, al = (f.x - c[0]) * path.D[0][0] + (f.z - c[2]) * path.D[0][1], y = f.y - .48; if (al < 1 || al > path.L - 1) continue;
        const o = Math.max(Math.abs(wall), Math.abs(k) + r.w / 2 + .1) * d, z = [[al - .3, wall], [al - .3, o], [al + .3, o], [al + .3, wall]]; bin.hexa(z.map(([s2, oo], i) => path.at(s2, oo, i === 1 || i === 2 ? y - .3 : y - 1.5)), z.map(([s2, oo]) => path.at(s2, oo, y + .05)), { ...Lt, g: .5 }, 'bs'); } }
    set([482638042, 474205154], { body: 1, thick: .5, side: Lt, lip: Lt, glow: .35 }); set([26774765, 643093752, 984814781, 643093755], { rail: 'steel', body: 1, thick: .6, side: Lt, lip: Lt, glow: .25 }); set([512306587], { skip: 1 });
    // the bike walkway hung between the arches: a look, not a ride (its ramps are mapped as tunnels)
    const cw = (o0 + ribW + o1 - ribW) / 2, wy = s => path.frame(s).y - 4.7, half = 1.75, steel = { l: L.smooth, c: C.concreteDark }, dark = { l: L.smooth, c: C.steel }, wa = 9, wb = path.L - 9;
    sweep(bin, path, range(wa, wb, 6), s => [[cw - half, wy(s)], [cw + half, wy(s)], [cw + half, wy(s) - .16], [cw + half * .5, wy(s) - .5], [cw - half * .5, wy(s) - .5], [cw - half, wy(s) - .16]], { ...steel, g: .3 });
    for (let s = wa + 2; s < wb; s += 4.4) for (const d of [-1, 1]) { const p = path.at(s, cw + d * (half - .05)), f = path.frame(s); bin.post(p[0], p[2], wy(s) - .1, top(s) - .3, f.tx, f.tz, .06, .06, dark, 's'); }
    for (const d of [-1, 1]) for (const [hgt, t, g] of [[1.25, .07, 0], [.7, .04, 0], [.08, .06, 1]]) for (const s of range(wa, wb, 12).slice(0, -1)) { const e = s + (wb - wa) / Math.ceil((wb - wa) / 12); bin.bar(path.at(s, cw + d * (half - .1), wy(s) + hgt), path.at(e, cw + d * (half - .1), wy(e) + hgt), .03, t, { ...(g ? { l: L.smooth, c: C.white } : dark), g }, 'tbs'); }
    info.adolphe = { path, o0, o1 };
  }

  // ---- Passerelle / Viaduc: 24 slender arches on a curve
  const via = byId.get(9278124); if (via) {
    const bin = binOf('viaduc'), path = new Path(via.p), S = stone(C.sandGrey), foot = byId.get(333420862), o0 = -(via.w / 2 + .5); let o1 = via.w / 2 + .5; if (foot) { const f = path.frame(path.L / 2), P = foot.p; for (let i = 0; i + 5 < P.length; i += 3) { const q = env.ground.project({ x0: P[i], z0: P[i + 2], x1: P[i + 3], z1: P[i + 5] }, f.x, f.z); if (q.d < 9) o1 = Math.max(o1, q.d + foot.w / 2 + .45); } }
    // the way may be drawn from either end: put the pavement on its true side
    const probe = env.decks.deckAt(...xz(path.at(path.L / 2, o1 - 1)), via, .2, path.frame(path.L / 2).y, 1.5), [a0, a1] = probe ? [o0, o1] : [-o1, -o0], top = minTop(path, [9278124, 333420862], .55), [s0, s1] = span(path, T, 1.6), piers = fit(path, Math.max(.8, s0 - 1), Math.min(path.L - .8, s1 + 1), [24], a0, a1, env, 1.5);
    arcade(bin, path, { o0: a0, o1: a1, piers, top, base: base(path), pw: 1.55, crown: 1.25, stone: C.sandGrey, ring: C.sandLight, segs: 12, ringT: .5, batter: .022, glow: 1, solids: (s, h, u, v, y0, y1) => env.pierSolids?.(s, h, u, v, y0, y1, path) });
    abutment(bin, path, 0, piers[0], a0, a1, top, S); abutment(bin, path, piers.at(-1), path.L, a0, a1, top, S); cornice(bin, path, 0, path.L, a0, a1, s => top(s) + .12, stone(C.sandLight), { h: .4, out: .3, dentil: 1.27 });
    // brackets under the lower foot and cycle lanes
    const low = [333423243, 768592737].map(i => byId.get(i)).filter(Boolean), wall = probe ? a0 : a1, d = Math.sign(wall); for (const s of piers.slice(1, -1)) { let far = 0, y = 1e9; const f = path.frame(s); for (const r of low) for (let i = 0; i + 5 < r.p.length; i += 3) { const q = env.ground.project({ x0: r.p[i], z0: r.p[i + 2], x1: r.p[i + 3], z1: r.p[i + 5] }, f.x, f.z); if (q.d < 13 && q.d > 1) { const yy = r.p[i + 1] + (r.p[i + 4] - r.p[i + 1]) * q.t; if (q.t > 0 && q.t < 1) { far = Math.max(far, q.d + r.w / 2); y = Math.min(y, yy); } } } if (!far) continue; y -= .4; const z = [[s - .16, wall], [s - .16, d * far], [s + .16, d * far], [s + .16, wall]]; bin.hexa(z.map(([q, o], i) => path.at(q, o, i === 1 || i === 2 ? y - .3 : y - 2.4)), z.map(([q, o]) => path.at(q, o, y + .02)), { l: L.smooth, c: C.steel, g: .1 }, 'bs'); }
    set([9278124, 333420862], { body: 1, thick: .5, side: stone(C.sandLight), lip: stone(C.sandLight), glow: .25 }); set([333423243, 768592737], { body: 1, thick: .32, side: { l: L.smooth, c: C.steel } }); info.viaduc = { path, piers, o0: a0, o1: a1 };
  }

  // ---- Red Bridge: steel box on raking legs
  const rb = byId.get(9882486), red = names(ways, /^Pont Grande-Duchesse Charlotte/); if (rb) {
    const bin = binOf('red'), P = rb.p, path = P[0] < P.at(-3) ? new Path(P) : new Path([...P.slice(-3), ...P.slice(0, 3)]), H = path.L, ext = env.decks.extent(path, H / 2, 1.5, 1.8, 22), o0 = ext[0] - .5, o1 = ext[1] + .5, co = (o0 + o1) / 2, half = H / 2, legF = 117, R = { l: L.smooth, c: C.red }, D = { l: L.smooth, c: C.redDark }, yT = s => path.frame(s).y - .55, joint = 74;
    const depth = s => { const u = Math.abs(s - half); return 4.1 + 3.6 * Math.exp(-(((u - joint) / 26) ** 2)); }, ys = s => yT(s) - depth(s), gl = (y, s) => .12 + .3 * Math.exp(-(((Math.abs(s - half) - joint) / 40) ** 2)) - (y > yT(s) - 1 ? .07 : 0), sts = range(0, H, 5);
    sweep(bin, path, sts, s => [[co - 5.4, yT(s)], [co + 5.4, yT(s)], [co + 3.7, ys(s)], [co - 3.7, ys(s)]], R, { glow: gl });
    for (const o of [o0, o1]) sweep(bin, path, sts, s => [[o, yT(s) + .5], [o - Math.sign(o - co) * .35, yT(s) + .5], [o - Math.sign(o - co) * .35, yT(s) - .35], [o, yT(s) - .35]], R, { glow: () => .12 });
    sweep(bin, path, sts, s => [[o1 - .1, yT(s) - .02], [o0 + .1, yT(s) - .02]], D, { closed: false, glow: () => .1 }); // soffit plate
    for (let s = 3; s < H; s += 4.6) for (const [o, d] of [[o0, -1], [o1, 1]]) { const w = co + d * 5.1, z = [[s - .11, w], [s - .11, o - d * .2], [s + .11, o - d * .2], [s + .11, w]]; bin.hexa(z.map(([q, u], i) => path.at(q, u, yT(q) - (i === 1 || i === 2 ? .4 : 1.9))), z.map(([q, u]) => path.at(q, u, yT(q))), { ...R, g: .14 }, 'bs'); }
    for (let s = 12; s < H; s += 12) for (const d of [-1, 1]) { const b = ys(s), t = yT(s) - .4, q = (y, e) => co + d * (3.7 + 1.7 * (y - b) / (yT(s) - b) + e), z = [s - .06, s + .06]; bin.quad(path.at(s, q(b, .09), b), path.at(s + .25, q(b, .09), b), path.at(s + .25, q(t, .09), t), path.at(s, q(t, .09), t), [-path.frame(s).tz * d, 0, path.frame(s).tx * d], [[0, 0], [.2, 0], [.2, 4], [0, 4]], { ...D, g: .3 }); }
    for (const d of [-1, 1]) { const f = half + d * legF, p = path.at(f, co), ground = Math.min(T(p[0], p[2]), path.frame(f).y - 9), y0 = ground - .5, tp = half + d * joint, n = 10, sec = k => { const t = k / n, s = f + (tp - f) * t, y = y0 + (ys(tp) + .6 - y0) * t, th = 1.5 + 2.5 * t, w = 2.6 + 1.1 * t; return [[s - th, co - w, y + d * -0], [s + th, co - w, y], [s + th, co + w, y], [s - th, co + w, y]].map(([q, o, yy]) => path.at(q, o, yy)); };
      for (let k = 0; k < n; k++) bin.hexa(sec(k), sec(k + 1), R, 's', .6 - .3 * k / n, .6 - .3 * (k + 1) / n); const b = path.at(f, co), fr = path.frame(f); bin.post(b[0], b[2], ground - 5, ground + 1.6, fr.tx, fr.tz, 3.6, 5.2, { l: L.concrete, c: C.concrete, g: .5 }); env.pierSolids?.(f, 3.6, co - 5, co + 5, ground - 5, ground + 1.6, path);
      // concrete abutment that receives the box
      const e = d < 0 ? 0 : H, q = d < 0 ? 5 : H - 5; abutment(bin, path, Math.min(e, q), Math.max(e, q), o0 + 1.5, o1 - 1.5, s => yT(s) - .05, { l: L.concrete, c: C.concrete }); }
    for (const r of red) set([r.i], { body: 1, thick: .5, side: R, lip: { l: L.concrete, c: C.concreteDark }, glow: .1, rail: isEdge(r) ? 'screen' : 'none', railC: rgb(0x9aa0a2) }); info.red = { path, o0, o1 };
    function isEdge(r) { return r.k === 'footway' || r.k === 'path'; }
  }

  // ---- Stone rail viaducts of Clausen, Pfaffenthal and Pulvermühle
  set([347619032], { skip: 1 }); // the Pfaffenthal lift bridge is modelled by landmarks-new
  const rail = (key, ids, use, ns, o0, o1, c, pw = 2.6) => { const rs = ids.map(i => byId.get(i)); if (rs.some(r => !r)) return; const bin = binOf(key), pts = []; for (const r of rs) { const q = []; for (let i = 0; i < r.p.length; i += 3) q.push(r.p.slice(i, i + 3)); if (pts.length && Math.hypot(pts.at(-1)[0] - q[0][0], pts.at(-1)[2] - q[0][2]) > Math.hypot(pts.at(-1)[0] - q.at(-1)[0], pts.at(-1)[2] - q.at(-1)[2])) q.reverse(); pts.push(...q); }
    const path = new Path(pts.flat()); if (o0 === undefined) { const e = [.2, .4, .6, .8].map(t => env.decks.extent(path, path.L * t, 1.3, 1.8, 9)); o0 = Math.min(...e.map(v => v[0])) - .5; o1 = Math.max(...e.map(v => v[1])) + .5; }
    const top = minTop(path, use, .95), [a, b] = span(path, T, 2.5), piers = fit(path, a, b, ns(b - a), o0, o1, env, pw); arcade(bin, path, { o0, o1, piers, top, base: base(path), pw, crown: 1.1, stone: c, ring: C.sandLight, segs: 16, ringT: .75, batter: .03, glow: .5, solids: (s, h, u, v, y0, y1) => env.pierSolids?.(s, h, u, v, y0, y1, path) });
    abutment(bin, path, 0, piers[0], o0, o1, top, stone(c)); abutment(bin, path, piers.at(-1), path.L, o0, o1, top, stone(c)); cornice(bin, path, 0, path.L, o0, o1, s => top(s) + .1, stone(C.sandLight), { h: .5, out: .35, glow: .15 }); set(use, { body: 1, thick: 1, side: stone(C.sandLight), lip: { l: L.concrete, c: C.concrete } }); info[key] = { path, piers, o0, o1 }; };
  const near = n => [n, n + 1, n - 1, n + 2, n - 2];
  rail('clausen', [26435587, 840229557, 1505124388], [26435587, 840229558, 840229557, 37786035, 1505124388, 1505124389], l => near(Math.round(l / 17)), undefined, undefined, C.sandGrey);
  rail('pulverA', [172705747], [172705747, 49916335], l => near(Math.round(l / 17.5)), undefined, undefined, C.sandGrey);
  rail('pulverB', [220940361], [220940361, 660703222], l => near(Math.round(l / 17.5)), undefined, undefined, C.sandDark);
  rail('pfaffenthal', [172705753], [172705753, 172705754], l => near(Math.round(l / 12)), undefined, undefined, C.sandGrey, 1.9);
  return { opt, info };
}

const STONE = /Béinchen|Stierchen|Rue Munster|Rue du Pont|Fort Olisy|Pont de Clausen|Montée de Clausen|Dominicains|Sichebréck|Hourebréck|Bisserpart|Margot|Saint-Ulric|Rue de Trèves|Rue de Hamm|Val de Hamm|Laurent Menager|Chemin de la Corniche/i, STONY = new Set([48994434, 52533335, 52533331, 147940937, 26607537, 583203802, 1561064681, 1561064629]);
/** Which plain ways become little stone arch bridges, widest first. */
export function stoneWays(decks, T) { return decks.ways.filter(r => { if (r.k === 'steps' || r.k === 'rail' || r.k === 'tram' || /wood|metal|concrete/.test(r.surface ?? '')) return false; if (!(STONE.test(r.name ?? '') || STONY.has(r.i))) return false; const p = new Path(r.p); let g = 0; for (let s = 0; s <= p.L; s += 1) { const [x, y, z] = p.at(s); g = Math.max(g, y - T(x, z)); } return g > 1.6 && p.L > 6 && p.L < 50; }).sort((a, b) => b.w - a.w); }
export const SCHLASSBRECK = 10929867;
