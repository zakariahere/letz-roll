// Every bridge way: deck ribbon at the exact road height, edge beams, railings, abutments, girders, piers. Pure data, no three.js.
import { L, rgb, Path, arcade, range, floodlight } from './kit.js';

export const C = { sand: rgb(0xcdb184), sandLight: rgb(0xdcc79f), sandGrey: rgb(0xb7a27e), sandDark: rgb(0x9b8562), concrete: rgb(0xb4b0a7), concreteDark: rgb(0x8d8a83), asphalt: rgb(0x55565a), asphaltFoot: rgb(0x77767a), slabs: rgb(0xb3aa9b), sett: rgb(0x958c80), wood: rgb(0x8a6a48), woodDark: rgb(0x5e4630), steel: rgb(0x3a4347), ballast: rgb(0x857c70), red: rgb(0x93302a), redDark: rgb(0x74241f), rail: rgb(0x2d3335), tram: rgb(0x8f9088), tartan: rgb(0x9c4a38), white: rgb(0xe8e6df) };
const CARS = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service)/;
export const isCar = r => CARS.test(r.k), isRail = r => r.k === 'rail' || r.k === 'tram';

/** Surface look of a way: [layer, colour, road marking type]. Marking 1 two-way, 2 one-way, 3 cycle, 0 none. */
function surface(r) {
  const s = r.surface ?? '';
  if (r.k === 'rail') return [L.ballast, C.ballast, 0]; if (r.k === 'tram') return [L.concrete, C.tram, 0];
  if (/sett|cobble/.test(s)) return [L.sett, C.sett, 0]; if (/paving|plates/.test(s)) return [L.slabs, C.slabs, 0]; if (s === 'wood') return [L.wood, C.wood, 0]; if (/metal|glass/.test(s)) return [L.smooth, C.concreteDark, 0]; if (s === 'tartan') return [L.asphalt, C.tartan, 0];
  if (isCar(r)) return [L.asphalt, C.asphalt, r.k === 'service' || r.k === 'living_street' ? 0 : r.oneway === 'yes' ? 2 : r.w >= 5.4 ? 1 : 0];
  if (r.k === 'cycleway') return [L.asphalt, C.asphaltFoot, 3]; if (s === 'concrete') return [L.concrete, C.concrete, 0]; if (s === 'paved') return [L.slabs, C.slabs, 0]; return [L.asphalt, C.asphaltFoot, 0];
}
export function lanesOf(r) { return Math.max(1, Math.min(6, +r.lanes || Math.round(r.w / 3.2))); }

export function createDecks(world, ground) {
  const ways = world.roads.filter(r => r.bridge), byId = new Map(ways.map(r => [r.i, r]));
  const T = ground.terrain;
  /** Nearest other deck under a point: {h, r} or null. `pad` widens the strip. */
  function deckAt(x, z, self, pad = .25, y = null, tol = 1e9) { let b = null; for (const s of ground.decks.at(x, z)) { if (s.r === self) continue; const { t, d } = ground.project(s, x, z); if (d > s.hw + pad) continue; const h = s.y0 + (s.y1 - s.y0) * t; if (y !== null && Math.abs(h - y) > tol) continue; if (!b || h > b.h) b = { h, r: s.r }; } return b; }
  /** How far the joined decks reach to the left and right of a path point. */
  function extent(path, s, tol = 1.3, gap = 1.6, max = 24) { const y = path.frame(s).y, out = []; for (const d of [-1, 1]) { let last = 0, h = y; for (let o = 0; o <= max; o += .25) { const [x, , z] = path.at(s, o * d), k = deckAt(x, z, null, 0, h, tol); if (k) { last = o; h = k.h; } else if (o - last > gap) break; } out.push(last * d); } return out; }
  return { ways, byId, deckAt, extent, T };
}

/** Stations along a way: its own vertices plus even steps, with normals mitred so neighbouring strips meet. */
const stations = path => { const out = [0]; for (let i = 0; i < path.D.length; i++) { const n = Math.max(1, Math.ceil((path.S[i + 1] - path.S[i]) / (path.L > 90 ? 4 : 2))); for (let k = 1; k <= n; k++) out.push(path.S[i] + (path.S[i + 1] - path.S[i]) * k / n); } return out; };

export const LIFT = .02; // decks sit 2 cm above the mapped road height so they never fight the terrain at the ends

export function buildWay(r, env, bin, fine, opt = {}) {
  const { decks, solids, T } = env, path = new Path(r.p), S = stations(path), hw = r.w / 2, [layer, colour, mark] = surface(r), car = isCar(r), rail = isRail(r);
  const style = opt.rail ?? (rail ? 'plain' : /^motorway/.test(r.k) ? 'barrier' : opt.stone ? 'stone' : r.surface === 'wood' ? 'wood' : 'steel');
  const thick = opt.thick ?? (rail ? 1 : car ? .8 : .38), sideM = opt.side ?? { l: r.surface === 'wood' ? L.wood : L.concrete, c: r.surface === 'wood' ? C.woodDark : C.concrete }, top = { l: layer, c: colour, road: mark ? [mark, hw, lanesOf(r)] : null }, lip = opt.lip ?? { l: L.concrete, c: C.concrete };
  const edgeW = opt.edgeW ?? .45, G = opt.glow ?? 0;
  // per station: heights and what lies beside each edge
  const st = S.map(s => { const f = path.frame(s), y = f.y, c = [-hw, 0, hw].map(o => { const [x, , z] = path.at(s, o); return [x, Math.max(y, Math.min(T(x, z) + .02, y + .6)) + LIFT, z]; });
    const side = [-1, 1].map(d => { for (const g of [.3, .8, 1.3, 1.8]) { const [x, , z] = path.at(s, d * (hw + g)), k = decks.deckAt(x, z, r, .1, y, .75); if (k) return { kind: 'joined', gap: g, h: k.h }; } if (opt.body) for (const g of [.4, 1, 1.6, 2.4, 3.2]) { const [x, , z] = path.at(s, d * (hw + g)), k = decks.deckAt(x, z, r, .1); if (k && k.h > y + .75) return { kind: 'wall', gap: g }; } const [x, , z] = path.at(s, d * (hw + .9)); return { kind: T(x, z) > y - .55 ? 'ground' : 'open' }; });
    return { s, y, c, side, gap: y - T(f.x, f.z), f }; });
  for (let i = 1; i < st.length; i++) {
    const a = st[i - 1], b = st[i];
    for (const k of [0, 1]) bin.quad(a.c[k], b.c[k], b.c[k + 1], a.c[k + 1], [0, 1, 0], mark ? [[hw * (k - 1), a.s], [hw * (k - 1), b.s], [hw * k, b.s], [hw * k, a.s]] : [a.c[k], b.c[k], b.c[k + 1], a.c[k + 1]].map(p => layer === L.wood ? [(p[0] * a.f.tz - p[2] * a.f.tx), p[0] * a.f.tx + p[2] * a.f.tz] : [p[0], p[2]]), top);
    if (a.gap < -.3 && b.gap < -.3) continue;
    for (const [q, d] of [[0, -1], [1, 1]]) {
      const A = a.side[q], B = b.side[q], out = [-a.f.tz * d, 0, a.f.tx * d], open = A.kind === 'open' && B.kind === 'open', joined = A.kind === 'joined' && B.kind === 'joined';
      const walled = A.kind === 'wall' && B.kind === 'wall', w = joined ? Math.max(A.gap, B.gap) + .15 : walled ? Math.min(A.gap, B.gap) + .1 : edgeW, up = joined ? -.03 : open ? .1 : .0, o0 = d * hw, o1 = d * (hw + w), ya = a.y + LIFT + up, yb = b.y + LIFT + up;
      const p = [path.at(a.s, o0, ya), path.at(b.s, o0, yb), path.at(b.s, o1, joined ? B.h + LIFT - .03 : yb), path.at(a.s, o1, joined ? A.h + LIFT - .03 : ya)]; bin.quad(...p, [0, 1, 0], p.map(v => [v[0], v[2]]), joined ? (opt.seam ?? { l: L.concrete, c: C.tram }) : lip);
      if (open) bin.quad(path.at(a.s, o0, a.y), path.at(b.s, o0, b.y), path.at(b.s, o0, yb), path.at(a.s, o0, ya), [-out[0], 0, -out[2]], [[a.s, 0], [b.s, 0], [b.s, .1], [a.s, .1]], lip);
      const deep = s => Math.max(s.y - thick, -1e9), o = joined ? d * hw : o1;
      bin.quad(path.at(a.s, o, deep(a)), path.at(b.s, o, deep(b)), path.at(b.s, o, yb), path.at(a.s, o, ya), out, [[a.s, deep(a)], [b.s, deep(b)], [b.s, yb], [a.s, ya]], { ...sideM, g: G });
      if (open && style !== 'none') railing(style, path, a, b, d * (hw + edgeW * .62), style === 'stone' || style === 'barrier' ? bin : env.railBin?.(a.f.x, a.f.z) ?? bin, fine, opt);
      if (open && !rail && solids) { const l = b.s - a.s, n = Math.max(1, Math.round(l / .55)); for (let k = 0; k < n; k++) { const s = a.s + l * (k + .5) / n, [x, , z] = path.at(s, d * (hw + .66)); solids.push([x, z, .3, a.y - .6, a.y + 1.2]); } }
    }
    const e = hw + edgeW, u = [path.at(a.s, -e, a.y - thick), path.at(b.s, -e, b.y - thick), path.at(b.s, e, b.y - thick), path.at(a.s, e, a.y - thick)]; bin.quad(...u, [0, -1, 0], u.map(v => [v[0], v[2]]), { ...sideM, g: G * 1.1 });
  }
  if (style === 'stone') return { path, st };
  // abutments: solid fill under the first metres at each end that touches the ground
  if (!opt.body) for (const rev of [false, true]) {
    const q = rev ? [...st].reverse() : st; if (q[0].gap > 3.2 && !env.groundNodes.has(rev ? r.n.at(-1) : r.n[0])) continue;
    let k = 1; while (k < q.length - 1 && q[k].gap < 1.1) k++; if (k >= q.length - 1 && q[k].gap < 1.1) continue; const aS = Math.min(q[0].s, q[k].s), bS = Math.max(q[0].s, q[k].s), e = hw + .3, m = opt.abut ?? (car || rail ? { l: L.concrete, c: C.concrete } : { l: L.ashlar, c: C.sandGrey }), a = rev ? Math.max(aS, path.L - 9) : 0, b = rev ? path.L : Math.min(bS, 9);
    if (path.at(a, 0)[1] - Math.min(T(...xz(path.at(a, 0))), T(...xz(path.at(b, 0)))) < .8) continue;
    const lo = [[a, -e], [b, -e], [b, e], [a, e]].map(([s, o]) => { const p = path.at(s, o); return [p[0], Math.min(T(p[0], p[2]), p[1]) - 1, p[2]]; }), hi = [[a, -e], [b, -e], [b, e], [a, e]].map(([s, o]) => { const p = path.at(s, o); p[1] -= .14; return p; }); bin.hexa(lo, hi, m, 's');
  }
  return { path, st };
}
const xz = p => [p[0], p[2]];

/** Railings. Posts and rails go in the main bin; pickets go in `fine`, which is only drawn nearby. */
export function railing(style, path, a, b, o, bin, fine, opt = {}) {
  const l = b.s - a.s, at = (s, h) => { const t = (s - a.s) / l; return path.at(s, o, a.y + (b.y - a.y) * t + LIFT + h); }, col = opt.railC ?? C.steel, m = { l: L.smooth, c: col };
  const f = a.f, posts = (gap, h, ha, ho, mm) => { const n = Math.max(1, Math.round(l / gap)); for (let k = 0; k < n; k++) { const p = at(a.s + l * k / n, 0); bin.post(p[0], p[2], p[1], p[1] + h, f.tx, f.tz, ha, ho, mm); } };
  const bar = (h, hw, th, mm, faces) => bin.bar(at(a.s, h), at(b.s, h), hw, th, mm, faces);
  const pickets = (y0, y1, gap) => { const n = Math.max(1, Math.round(l / gap)); for (let k = 0; k < n; k++) { const s = a.s + l * (k + .5) / n, p = at(s, y0); fine.push(p[0], p[1], p[2], y1 - y0, Math.atan2(f.tx, f.tz), col); } };
  if (style === 'stone') { const w = .19, mm = opt.stoneM; bin.bar(at(a.s, .92), at(b.s, .92), w, .95, mm, 'se'); bar(1.04, w + .06, .13, opt.cap ?? mm, 'tbse'); }
  else if (style === 'barrier') { bin.bar(at(a.s, .85), at(b.s, .85), .16, .9, { l: L.concrete, c: C.concrete }, 'ts'); posts(3, 1.35, .04, .05, m); bar(1.38, .05, .07, m); }
  else if (style === 'wood') { const w = { l: L.wood, c: C.woodDark }; posts(1.9, 1.12, .06, .06, w); bar(1.18, .07, .07, w); bar(.8, .025, .11, w); bar(.45, .025, .11, w); }
  else if (style === 'plain') { posts(2.6, 1.1, .035, .035, m); bar(1.12, .03, .05, m, 'ts'); bar(.6, .02, .04, m, 'ts'); }
  else if (style === 'screen') { posts(2.6, 2.3, .05, .07, m); bar(1.15, .05, .06, m); bar(2.32, .035, .05, m); bar(.17, .03, .05, m, 'ts'); pickets(.17, 2.28, .13); }
  else { posts(2, 1.1, .035, .045, m); bar(1.14, .045, .05, m); bar(.17, .025, .045, m, 'ts'); pickets(.17, 1.1, .125); }
}

/** Piers and girders for ways without an arcade body. Wide ways first; narrow neighbours share their piers. */
export function buildSupports(list, env, bins) {
  const { decks, ground, T } = env, done = [];
  const busy = (x, z, r, y) => { for (const s of ground.roadGrid.query(x, z, r + 6)) { if (ground.project(s, x, z).d < s.hw + r && Math.min(s.y0, s.y1) < y - 1.5) return true; } return false; };
  for (const { r, path, opt } of [...list].sort((a, b) => b.r.w * b.path.L - a.r.w * a.path.L)) {
    const moto = /^motorway/.test(r.k), car = isCar(r), rail = isRail(r), hw = r.w / 2, span = moto ? 40 : car ? 19 : rail ? 16 : 13, bin = bins(r), thick = opt.thick ?? (rail ? 1 : car ? .8 : .38), wood = r.surface === 'wood', M = wood ? { l: L.wood, c: C.woodDark } : { l: L.concrete, c: C.concrete };
    const gapAt = s => { const [x, y, z] = path.at(s); return y - T(x, z); }, d = moto ? 2.3 : car || rail ? Math.min(1, path.L / 22) : Math.min(.45, path.L / 40);
    let any = false; for (let s = 0; s <= path.L; s += 3) if (gapAt(s) > 2) any = true; if (!any) continue;
    // girder: a narrower box under the slab
    const gs = range(0, path.L, 6), gw = moto ? hw * .55 : hw * .72, fr = gs.map(s => ({ s, y: path.frame(s).y - thick + .02 }));
    for (let i = 1; i < gs.length; i++) { const a = fr[i - 1], b = fr[i], e = gw * (moto ? .8 : 1); bin.hexa([path.at(a.s, -e, a.y - d), path.at(b.s, -e, b.y - d), path.at(b.s, e, b.y - d), path.at(a.s, e, a.y - d)], [path.at(a.s, -gw, a.y), path.at(b.s, -gw, b.y), path.at(b.s, gw, b.y), path.at(a.s, gw, a.y)], wood ? M : car || rail ? { l: L.concrete, c: C.concreteDark } : { l: L.smooth, c: C.steel }, 'bs'); }
    const n = Math.round(path.L / span); for (let i = 1; i < n; i++) for (const sh of [0, 2.5, -2.5, 5, -5]) {
      const s = path.L * i / n + sh; if (s < 3 || s > path.L - 3) continue; const f = path.frame(s), g = gapAt(s); if (g < 2.4) break; if (done.some(p => Math.hypot(p.x - f.x, p.z - f.z) < (p.w + hw + 1.2) && Math.abs(p.y - f.y) < 2)) break;
      const pr = moto ? 1.5 : car || rail ? .55 : .28; if ([-hw * .7, 0, hw * .7].some(o => busy(...xz(path.at(s, o)), pr + .6, f.y))) continue;
      const y1 = f.y - thick - d + .05, y0 = Math.min(T(f.x, f.z), T(...xz(path.at(s, hw))), T(...xz(path.at(s, -hw)))) - 1, po = moto ? hw * .42 : car || rail ? hw * .62 : .28;
      if (moto) { const lo = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, o]) => path.at(s + a * 1.5, o * (po + .5), y0)), hi = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, o]) => path.at(s + a * 1.1, o * po, y1)); bin.hexa(lo, hi, M, 's'); } else bin.post(f.x, f.z, y0, y1, f.tx, f.tz, pr, po, M, 's');
      done.push({ x: f.x, z: f.z, y: f.y, w: hw }); for (const o of [-po, 0, po]) env.solids?.push([...xz(path.at(s, o)), pr + .1, y0, y1]); break;
    }
  }
}

/** Small stone bridge: arcade body with solid abutments under a way (and any pavements joined to it). */
export function stoneBody(r, env, bin, o = {}) {
  const { decks, T } = env, path = new Path(r.p), mid = [.3, .5, .7].map(t => decks.extent(path, path.L * t, 1.1, 1.3, 9)), o0 = Math.min(...mid.map(m => m[0])) - .42, o1 = Math.max(...mid.map(m => m[1])) + .42;
  const gap = s => { const p = path.at(s); return p[1] - T(p[0], p[2]); }; let a = 0, b = path.L; while (a < path.L * .35 && gap(a) < 1.3) a += .5; while (b > path.L * .65 && gap(b) < 1.3) b -= .5;
  const n = o.n ?? Math.max(1, Math.round((b - a) / (o.span ?? 11))), pw = o.pw ?? Math.min(1.7, (b - a) / n * .17), lower = s => { let y = path.frame(s).y; for (let q = o0 + .5; q < o1; q += .5) { const p = path.at(s, q), k = decks.deckAt(p[0], p[2], null, 0, y, 1.3); if (k) y = Math.min(y, k.h); } return y - .3; };
  const tab = range(-2, path.L + 2, 2).map(s => [s, lower(Math.max(0, Math.min(path.L, s)))]), top = s => { const t = Math.max(0, Math.min(.9999, (s + 2) / (path.L + 4))) * (tab.length - 1), i = t | 0; return tab[i][1] + (tab[i + 1][1] - tab[i][1]) * (t - i); };
  const piers = Array.from({ length: n + 1 }, (_, i) => a + pw * .4 + (b - a - pw * .8) * i / n), base = (s, q) => { const p = path.at(s, q); return T(p[0], p[2]) - .9; };
  arcade(bin, path, { o0, o1, piers, top, base, pw, crown: o.crown ?? .45, rise: o.rise ?? 1, stone: o.stone ?? C.sand, ring: C.sandLight, segs: 12, ringT: .42, batter: .01, band: false, glow: .55, solids: env.pierSolids });
  const st = { l: L.ashlar, c: o.stone ?? C.sand, g: .35 }; for (const [u, v] of [[0, piers[0]], [piers[n], path.L]]) if (v - u > .3) { const c = [[u, o0], [v, o0], [v, o1], [u, o1]]; bin.hexa(c.map(([s, q]) => { const p = path.at(s, q); return [p[0], Math.min(T(p[0], p[2]), p[1]) - 1.2, p[2]]; }), c.map(([s, q]) => path.at(s, q, top(s))), st, 's'); }
  return { path, o0, o1, a, b, top };
}
