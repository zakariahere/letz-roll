// Track you can see: beds (ballast, grass track, grooved concrete, setts), rails, masts and overhead wires, merged per chunk.
import * as THREE from 'three';
import { Soup, hex, dress, canvas, texture } from './kit.js';
import { chains, toPath, simplify } from './paths.js';
import { buildPortals } from './portals.js';
import { rng, smooth } from '../../core/util.js';

const V = 6.4, GAUGE = .7525, STEEL = hex(0xb9bec4), RUST = hex(0x5d4030), MAST = hex(0x7d8a84), INS = hex(0x5a2f22);
// atlas columns: [u0, u1, half width in metres]
const COL = { ballast: [0, 800 / 2048, 2.5], grass: [808 / 2048, 1216 / 2048, 1.4], concrete: [1224 / 2048, 1632 / 2048, 1.4], setts: [1640 / 2048, 1, 1.4] };
export const TRAIN_RAIL = .36, TRAM_RAIL = .115; // rail head above the path height
export const bedType = r => r.k === 'rail' ? 'ballast' : r.bridge ? 'concrete' : r.surface === 'grass' ? 'grass' : /paving|sett/.test(r.surface ?? '') ? 'setts' : 'concrete';

function bedTexture() {
  const W = 2048, H = 1024, [c, x] = canvas(W, H), R = rng(77), m = H / V, wrap = (y, h, f) => { f(y); if (y + h > H) f(y - H); if (y < h) f(y + H); };
  { // ballast with concrete sleepers
    const w = 800, px = w / 5, cx = w / 2; x.save(); x.beginPath(); x.rect(0, 0, w, H); x.clip(); x.fillStyle = '#5b554d'; x.fillRect(0, 0, w, H);
    const stones = (n, a) => { for (let i = 0; i < n; i++) { const X = R() * w, Y = R() * H, r = 2.2 + R() * 3.8, l = 62 + R() * 78, near = Math.abs(Math.abs(X - cx) / px - GAUGE) < .35 ? .82 : 1; x.fillStyle = `rgba(${l * near * 1.08 | 0},${l * near * .99 | 0},${l * near * .88 | 0},${a})`; const q = R() * 3; wrap(Y, 8, y => { x.beginPath(); x.ellipse(X, y, r, r * .66, q, 0, 7); x.fill(); }); } };
    stones(15000, .9); for (let k = 0; k < 10; k++) { const y = (k + .5) * H / 10, h = .25 * m, l = 1.3 * px; x.fillStyle = 'rgba(25,20,16,.55)'; x.fillRect(cx - l - 3, y - h / 2 - 5, l * 2 + 6, h + 11); const g = x.createLinearGradient(0, y - h / 2, 0, y + h / 2); g.addColorStop(0, '#a39d92'); g.addColorStop(.75, '#8f897f'); g.addColorStop(1, '#6f6a62'); x.fillStyle = g; x.fillRect(cx - l, y - h / 2, l * 2, h); for (const s of [-1, 1]) { x.fillStyle = 'rgba(95,62,42,.6)'; x.fillRect(cx + s * GAUGE * px - 22, y - h / 2, 44, h); x.fillStyle = '#3a3532'; x.fillRect(cx + s * GAUGE * px - 26, y - 6, 52, 12); } }
    stones(1300, .8); x.fillStyle = 'rgba(30,20,14,.5)'; for (const s of [-1, 1]) x.fillRect(cx + s * GAUGE * px - 12, 0, 24, H); x.restore();
  }
  const col = (x0, base, draw) => { x.save(); x.beginPath(); x.rect(x0 - 8, 0, 424, H); x.clip(); x.fillStyle = base; x.fillRect(x0 - 8, 0, 424, H); draw(x0, 408 / 2.8, x0 + 204); x.restore(); };
  col(808, '#4f5a30', (x0, px, cx) => {
    for (let i = 0; i < 26000; i++) { const X = x0 - 8 + R() * 424, Y = R() * H, l = R(), h = 4 + R() * 8; x.strokeStyle = `rgba(${68 + l * 66 | 0},${76 + l * 60 | 0},${32 + l * 34 | 0},.75)`; x.lineWidth = 1.2; wrap(Y, 12, y => { x.beginPath(); x.moveTo(X, y); x.lineTo(X + (R() - .5) * 7, y - h); x.stroke(); }); }
    for (const s of [-1, 1]) { const X = cx + s * GAUGE * px; x.fillStyle = '#6f6c66'; x.fillRect(X - 15, 0, 30, H); x.fillStyle = '#25241f'; x.fillRect(X - 8, 0, 16, H); x.fillStyle = '#c0c4c8'; x.fillRect(X - 4, 0, 8, H); }
  });
  const groove = (cx, px) => { for (const s of [-1, 1]) { const X = cx + s * GAUGE * px; x.fillStyle = '#4c4a47'; x.fillRect(X - 11, 0, 22, H); x.fillStyle = '#c6cacd'; x.fillRect(X - 5, 0, 10, H); x.fillStyle = '#141414'; x.fillRect(X - s * 7 - 3, 0, 6, H); } };
  col(1224, '#8d8a84', (x0, px, cx) => {
    for (let i = 0; i < 16000; i++) { const l = 105 + R() * 62; x.fillStyle = `rgba(${l + 3 | 0},${l | 0},${l - 6 | 0},.35)`; x.fillRect(x0 - 8 + R() * 424, R() * H, 2, 2); }
    for (let i = 0; i < 26; i++) { const X = x0 + R() * 408, Y = R() * H, r = 20 + R() * 60, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(50,46,40,.13)'); g.addColorStop(1, 'rgba(50,46,40,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); }
    x.fillStyle = 'rgba(40,38,34,.6)'; for (let k = 0; k < 2; k++) x.fillRect(x0 - 8, k * H / 2 + 100, 424, 3); groove(cx, px);
  });
  col(1640, '#6d675f', (x0, px, cx) => {
    const n = 40, h = H / n; for (let j = 0; j < n; j++) for (let i = -1; i < 14; i++) { const w = 32, l = 128 + R() * 40; x.fillStyle = `rgb(${l | 0},${l * .955 | 0},${l * .87 | 0})`; x.fillRect(x0 + i * w + (j & 1) * 16 + 1.5, j * h + 1.5, w - 2.5, h - 2.5); } groove(cx, px);
  });
  return texture(c, { repeat: true });
}

/** At switches the shorter chain takes the height of the longer one, so no bed hides the other track's rails. */
function level(all) {
  all.sort((a, b) => b[1].n - a[1].n); const grid = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  for (const [, p] of all) {
    const fix = []; for (let i = 0; i < p.n; i++) { const a = Math.floor(p.x[i] / 4), b = Math.floor(p.z[i] / 4); let d = 9.61, y = 0; for (let u = a - 1; u <= a + 1; u++) for (let v = b - 1; v <= b + 1; v++) for (const q of grid.get(key(u, v)) ?? []) { const e = (q[0] - p.x[i]) ** 2 + (q[2] - p.z[i]) ** 2; if (e < d && Math.abs(q[1] - p.y[i]) < 1.2) { d = e; y = q[1]; } } if (d < 9.61) { const w = smooth(3.1, 1.6, Math.sqrt(d)); fix.push([i, p.y[i] + (y - p.y[i]) * w]); } }
    for (const [i, y] of fix) p.y[i] = y;
    for (let i = 0; i < p.n; i++) { const k = key(Math.floor(p.x[i] / 4), Math.floor(p.z[i] / 4)), q = [p.x[i], p.y[i], p.z[i]], l = grid.get(k); l ? l.push(q) : grid.set(k, [q]); }
  }
}
export async function buildTrack(ctx, tram, train, catenaryFree, fun = []) {
  const { ground, uniforms } = ctx, vk = ctx.quality.view / 1500, beds = new Map(), solids = new Map(), wires = new Map(), SZ = 800, SM = 400;
  const bin = (m, x, z, s, mk) => { const k = `${Math.floor(x / s)},${Math.floor(z / s)}`; let b = m.get(k); if (!b) m.set(k, b = mk()); return b; };
  const all = []; for (const c of chains(tram.graph)) all.push(['tram', toPath(tram.graph, c, tram.groundY)]);
  for (const c of chains(train.graph)) { // main lines that end just inside the map run on to its edge
    const a = train.graph.pos.get(c[0].from), b = train.graph.pos.get(c.at(-1).to), e = (p, r) => !r.service && train.graph.out.get(p === a ? c[0].from : c.at(-1).to).length === 1 && (p[2] < -2200 || Math.max(Math.abs(p[0]), Math.abs(p[2])) > 2330) ? 170 : 0; all.push(['rail', toPath(train.graph, c, train.groundY, { blend: 25, ext: [e(a, c[0].r), e(b, c.at(-1).r)] })]);
  }
  level(all);
  let ci = 0;
  for (const [kind, p] of all) {
    await ctx.breathe(); const rail = kind === 'rail', type = i => bedType(p.way[i].k ? p.way[i] : { k: kind }), hidden = i => rail && p.way[i].tunnel, jit = (ci++ % 6) * .004, out = i => Math.max(Math.abs(p.x[i]), Math.abs(p.z[i])) > 2399;
    const idx = simplify(p, rail ? .04 : .014, rail ? 24 : 16, i => type(i) !== type(i + 1) || hidden(i) !== hidden(i + 1) || !!p.way[i].bridge !== !!p.way[i + 1].bridge), H = rail ? TRAIN_RAIL : TRAM_RAIL;
    const fr = i => { const y = p.yaw(i); return [Math.cos(y), -Math.sin(y)]; }, at = (i, f, o, y) => [p.x[i] + f[0] * o, p.y[i] + y, p.z[i] + f[1] * o];
    for (let k = 0; k + 1 < idx.length; k++) {
      const a = idx[k], b = idx[k + 1], mid = (a + b) >> 1; if (hidden(mid) || out(a) || out(b)) continue; const t = type(mid), [u0, u1, hw] = COL[t], fa = fr(a), fb = fr(b), B = bin(beds, p.x[a], p.z[a], SZ, () => new Soup()), S = bin(solids, p.x[a], p.z[a], SM, () => new Soup()), va = a / V, vb = va + (b - a) / V, U = o => u0 + (u1 - u0) * (o / hw * .5 + .5), W = [1, 1, 1], bridge = p.way[mid].bridge;
      const strip = (o0, y0, o1, y1, hint, uo0 = o0, uo1 = o1) => B.quad(at(a, fa, o0, y0), at(b, fb, o0, y0), at(b, fb, o1, y1), at(a, fa, o1, y1), hint, W, [[U(uo0), va], [U(uo0), vb], [U(uo1), vb], [U(uo1), va]]);
      if (rail) { const y = .17 + jit, sh = bridge ? 1.85 : 2.5, dy = bridge ? .02 : -.75; strip(-1.6, y, 1.6, y, [0, 1, 0]); strip(-sh, dy, -1.6, y, [-fa[0], .8, -fa[1]], -2.45, -1.6); strip(1.6, y, sh, dy, [fa[0], .8, fa[1]], 1.6, 2.45); }
      else { const y = .07 + jit * .4; strip(-1.38, y, 1.38, y, [0, 1, 0]); if (!bridge) { const e = t === 'grass' ? 2.15 : 1.75, d = t === 'grass' ? -.3 : -.25; strip(-e, d, -1.38, y, [-fa[0] * .3, 1, -fa[1] * .3], -.9, -1.38); strip(1.38, y, e, d, [fa[0] * .3, 1, fa[1] * .3], 1.38, .9); } }
      for (const s of [-1, 1]) { const o = s * GAUGE, r = .036, h = H + jit; S.quad(at(a, fa, o - r, h), at(b, fb, o - r, h), at(b, fb, o + r, h), at(a, fa, o + r, h), [0, 1, 0], STEEL); const base = rail ? .17 : .06, foot = rail ? .055 : .04; for (const q of [-1, 1]) S.quad(at(a, fa, o + q * r, h), at(b, fb, o + q * r, h), at(b, fb, o + q * foot, base), at(a, fa, o + q * foot, base), [fa[0] * q, .1, fa[1] * q], RUST); }
    }
    masts(p, rail);
  }
  function masts(p, rail) {
    const span = rail ? 52 : 36, H = rail ? TRAIN_RAIL : TRAM_RAIL, wireY = H + (rail ? 5.6 : 5.3); let prev = null;
    if (p.len < 30) return; const n = Math.max(1, Math.round((p.len - 8) / span)), step = (p.len - 8) / n;
    for (let k = 0; k <= n; k++) {
      const i = Math.round(4 + k * step), w = p.way[i], x = p.x[i], z = p.z[i]; const no = w.tunnel || w.passage || /yard|spur|crossover/.test(w.service ?? '') || Math.max(Math.abs(x), Math.abs(z)) > 2396 || (!rail && catenaryFree(x, z)); if (no) { prev = null; continue; }
      const yaw = p.yaw(i), f = [Math.sin(yaw), Math.cos(yaw)], L = [f[1], -f[0]], off = rail ? 3.05 : 2.55, y0 = p.y[i], free = s => { const mx = x + L[0] * off * s, mz = z + L[1] * off * s, q = ground.nearestRoad(mx, mz, 6, r => r.k === (rail ? 'rail' : 'tram')); return !(q && q.d < off - .35) && !ctx.collide.buildingAt(mx, mz); };
      const side = free(-1) ? -1 : free(1) ? 1 : 0, zig = (k & 1 ? 1 : -1) * .18, S = bin(solids, x, z, SM, () => new Soup()), cw = [x + L[0] * zig, y0 + wireY, z + L[1] * zig], ms = [x, y0 + wireY + (rail ? 1.35 : .75), z];
      if (side) {
        const mx = x + L[0] * off * side, mz = z + L[1] * off * side, gy = w.bridge ? y0 : Math.min(ground.terrain(mx, mz), y0 + .2), o = [mx, 0, mz], top = y0 + wireY + (rail ? 2.1 : 1.1), r = rail ? .11 : .075;
        if (rail) { for (const s of [-1, 1]) S.box(o, f, s * .1 - .02, s * .1 + .02, -.1, .1, gy - .5, top, MAST); S.box(o, f, -.1, .1, -.015, .015, gy - .5, top, MAST); S.box(o, f, -.3, .3, -.3, .3, gy - .6, gy + .12, hex(0x9a968d)); }
        else { S.box(o, f, -r, r, -r, r, gy - .3, top, hex(0x3d4348)); S.box(o, f, -.16, .16, -.16, .16, gy - .3, gy + .1, hex(0x3d4348)); }
        const A = h => [mx - L[0] * side * r, y0 + h, mz - L[1] * side * r]; S.bar(A(wireY + (rail ? 1.9 : 1)), ms, .028, MAST); S.bar(A(wireY + .25), ms, .028, MAST); const reg = [x + L[0] * (zig - side * .5), y0 + wireY + .28, z + L[1] * (zig - side * .5)]; S.bar(A(wireY + .3), reg, .022, MAST); S.bar(reg, cw, .014, MAST); S.bar([mx - L[0] * side * r, y0 + wireY + .3, mz - L[1] * side * r], [mx - L[0] * side * .5, y0 + wireY + .3, mz - L[1] * side * .5], .055, INS);
        ctx.collide.addSolid(mx, mz, .2, gy - 1, top);
      }
      if (prev) { // contact wire, sagging messenger and droppers
        const Q = bin(wires, x, z, SM, () => []), m = Math.max(4, Math.round((i - prev.i) / 8)); let c0 = prev.cw, m0 = prev.ms;
        for (let j = 1; j <= m; j++) { const t = j / m, s = Math.round(prev.i + (i - prev.i) * t), lx = p.x[s], lz = p.z[s], chord = (a, b, c) => a[c] + (b[c] - a[c]) * t, c1 = [chord(prev.cw, cw, 0), p.y[s] + wireY, chord(prev.cw, cw, 2)], sag = 4 * t * (1 - t) * (rail ? .95 : .5), m1 = [chord(prev.ms, ms, 0), Math.max(c1[1] + .2, chord(prev.ms, ms, 1) - sag), chord(prev.ms, ms, 2)]; if (Math.hypot(c1[0] - lx, c1[2] - lz) < 1.2 || true) { Q.push(...c0, ...c1, ...m0, ...m1); if (j < m) Q.push(...c1, ...m1); } c0 = c1; m0 = m1; }
      }
      prev = { i, cw, ms };
    }
  }
  await ctx.breathe(); const portals = buildPortals(ctx, [...all.filter(a => a[0] === 'rail').map(([, p]) => ({ p, w: 2.3, h: 6.7 })), ...fun.map(f => ({ p: f.path, w: 1.95, h: 4.6, side: 2.9 }))]);
  const root = new THREE.Group(); root.name = 'rail-track'; ctx.scene.add(root); let tris = 0;
  const bedMat = dress(new THREE.MeshStandardMaterial({ map: bedTexture(), roughness: .95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), uniforms, { key: 'bed' }), solidMat = dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .55 }), uniforms, { key: 'steel', snow: .25 }), wireMat = new THREE.LineBasicMaterial({ color: 0x1c1f22, transparent: true, opacity: .5 });
  const put = (o, far) => { o.updateMatrix(); o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere; ctx.lod(o, s.center.x, s.center.z, s.radius, far, -1e9); root.add(o); }; // negative near: stay visible with the camera inside the chunk
  for (const b of beds.values()) { const m = new THREE.Mesh(b.geometry({ color: false, glow: false }), bedMat); m.name = 'rail-bed'; m.receiveShadow = true; put(m, 2600 * vk); tris += b.t; await ctx.breathe(); }
  for (const b of solids.values()) { const m = new THREE.Mesh(b.geometry({ uv: false, glow: false }), solidMat); m.name = 'rail-steel'; m.receiveShadow = true; put(m, 520 * vk); tris += b.t; }
  for (const w of wires.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); const m = new THREE.LineSegments(g, wireMat); m.name = 'rail-wire'; put(m, 380 * vk); }
  return { tris: tris + portals.tris, portals: portals.list, chunks: [beds.size, solids.size, wires.size] };
}
