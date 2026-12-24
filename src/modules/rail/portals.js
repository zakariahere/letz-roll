// Stone portals where track runs into the hillside: rail tunnels, earth-filled road bridges and the funicular tunnel.
import * as THREE from 'three';
import { Soup, dress, canvas, texture, hex } from './kit.js';
import { covered } from './paths.js';
import { rng } from '../../core/util.js';
import { SITE_IDS } from '../landmarks-new/ids.js';

const TILE = 3.2, STONE = [1, 1, 1], RING = [1.22, 1.2, 1.14], COPE = [1.12, 1.1, 1.06], BLACK = hex(0x050506);
function stoneTexture() {
  const S = 512, [c, x] = canvas(S, S), r = rng(913); x.fillStyle = '#6f6454'; x.fillRect(0, 0, S, S);
  for (let j = 0; j < 8; j++) { const h = S / 8; for (let q = (j & 1) * -48; q < S;) { const w = Math.min(60 + r() * 66, S + 40 - q), l = 140 + r() * 38, g = x.createLinearGradient(0, j * h, 0, j * h + h); g.addColorStop(0, `rgb(${l + 12 | 0},${l * .93 + 8 | 0},${l * .77 | 0})`); g.addColorStop(1, `rgb(${l - 14 | 0},${l * .87 | 0},${l * .7 | 0})`); x.fillStyle = g; x.beginPath(); x.roundRect(q + 1.5, j * h + 1.5, w - 3, h - 3, 4); x.fill(); q += w; } }
  for (let i = 0; i < 5000; i++) { const l = r() < .5 ? 60 : 215; x.fillStyle = `rgba(${l},${l * .95 | 0},${l * .85 | 0},${r() * .13})`; x.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 2); }
  const t = texture(c, { repeat: true }); t.wrapS = THREE.RepeatWrapping; return t;
}
/** One mouth per covered end: position on the cutting floor, outward direction and height of the bank above. */
export function findPortals(paths, ground) {
  const out = []; for (const { p, w, h, side = 0 } of paths) for (const [a, b] of covered(p, ground)) for (const [e, d] of [[a, -1], [b, 1]]) {
    if (e < 3 || e > p.n - 4) continue; let i = e; for (let k = 0; k < 9 && i > 2 && i < p.n - 3 && ground(p.x[i], p.z[i]) - p.y[i] > .45; k++) i += d;
    if (Math.max(Math.abs(p.x[i]), Math.abs(p.z[i])) > 2380) continue; const y = p.y[i], t = p.yaw(i), f = [Math.sin(t) * d, Math.cos(t) * d], L = [f[1], -f[0]]; let top = 0, depth = 3; // f looks out of the tunnel, L is its left
    for (let k = 0; k <= 13; k++) { const j = i - d * k; if (j < a - 9 || j > b + 9) break; for (const s of [-3, 0, 3]) { const g = ground(p.x[j] + L[0] * s, p.z[j] + L[1] * s) - y; if (g > top + .25) { top = g; depth = k + 1; } } }
    out.push({ x: p.x[i], y, z: p.z[i], f, L, w, h, l: side || w + .95, r: side || w + .95, top: Math.max(top + .5, h + .8), depth: Math.min(depth, Math.max(2, (b - a) / 2)) });
  }
  for (let i = 0; i < out.length; i++) for (let j = out.length - 1; j > i; j--) { // tracks joining at a switch share one wide arch
    const a = out[i], b = out[j], dx = b.x - a.x, dz = b.z - a.z, s = dx * a.L[0] + dz * a.L[1]; if (a.f[0] * b.f[0] + a.f[1] * b.f[1] < .8 || Math.abs(dx * a.f[0] + dz * a.f[1]) > 16 || Math.abs(s) > 3.4) continue;
    const lo = Math.min(-a.w, s - b.w), hi = Math.max(a.w, s + b.w), m = (lo + hi) / 2; a.x += a.L[0] * m; a.z += a.L[1] * m; a.w = (hi - lo) / 2; a.l = a.r = Math.max(a.l, a.w + .95); a.y = Math.min(a.y, b.y); a.top = Math.max(a.top, b.top); a.depth = Math.max(a.depth, b.depth); out.splice(j, 1);
  }
  for (const a of out) for (const b of out) if (a !== b && a.f[0] * b.f[0] + a.f[1] * b.f[1] > .8) { // neighbours share one wall
    const dx = b.x - a.x, dz = b.z - a.z, s = dx * a.L[0] + dz * a.L[1], u = dx * a.f[0] + dz * a.f[1]; if (Math.abs(u) > 16 || Math.abs(s) > 9 || Math.abs(s) < 1.5) continue;
    if (s > 0) a.l = Math.min(Math.max(a.l, s / 2 + .02), Math.max(s - b.w, s / 2)); else a.r = Math.min(Math.max(a.r, -s / 2 + .02), Math.max(-s - b.w, -s / 2)); a.top = b.top = Math.max(a.top, b.top);
  }
  return out;
}
/** Houses built across the line, such as the gatehouse over the track in Pfaffenthal: a mouth on every wall the track goes through. */
export function findGates(paths, collide, skip = SITE_IDS) {
  const out = [], own = new Set(skip); for (const { p, w, h } of paths) { let in_ = null; for (let i = 3; i < p.n - 3; i++) {
    const b = collide.buildingAt(p.x[i], p.z[i]), hit = b && !own.has(b.i) && b.b < p.y[i] + 1.5 && b.r > p.y[i] + h ? b : null, prev = in_; in_ = hit; if (!hit === !prev) continue;
    const B = hit ?? prev, d = hit ? -1 : 1, P = B.p, mx = (p.x[i] + p.x[i - 1]) / 2, mz = (p.z[i] + p.z[i - 1]) / 2, t = p.yaw(i), dir = [Math.sin(t) * d, Math.cos(t) * d]; let best = 1e9, f = dir, x = mx, z = mz;
    for (let k = 0, j = P.length - 2; k < P.length; j = k, k += 2) { const ex = P[k] - P[j], ez = P[k + 1] - P[j + 1], l = Math.hypot(ex, ez) || 1; let n = [ez / l, -ex / l]; const c = n[0] * dir[0] + n[1] * dir[1]; if (Math.abs(c) < .5) continue; if (c < 0) n = [-n[0], -n[1]]; const u = ((mx - P[j]) * ex + (mz - P[j + 1]) * ez) / l, q = (P[j] - mx) * n[0] + (P[j + 1] - mz) * n[1]; if (u < -.2 || u > l + .2 || Math.abs(q) > best) continue; best = Math.abs(q); f = n; x = mx + dir[0] * q / Math.abs(c); z = mz + dir[1] * q / Math.abs(c); }
    out.push({ x: x + f[0] * .6, y: p.y[i], z: z + f[1] * .6, f, L: [f[1], -f[0]], w, h, l: w + .5, r: w + .5, top: h + .45, depth: -.4, house: B.i });
  } }
  for (const a of out) for (const b of out) if (a !== b && a.house === b.house && a.f[0] * b.f[0] + a.f[1] * b.f[1] > .8) { const s = (b.x - a.x) * a.L[0] + (b.z - a.z) * a.L[1]; if (Math.abs(s) > 9 || Math.abs(s) < 1.5) continue; if (s > 0) a.l = s / 2 + .02; else a.r = -s / 2 + .02; a.y = b.y = Math.min(a.y, b.y); }
  return out;
}
export function buildPortals(ctx, paths) {
  const list = [...findPortals(paths, ctx.ground.terrain), ...findGates(paths, ctx.collide)], S = new Soup(); if (!list.length) return { list, tris: 0 };
  for (const o of list) {
    const P = (s, y, d) => [o.x + o.L[0] * s + o.f[0] * d, o.y + y, o.z + o.L[1] * s + o.f[1] * d], F = [o.f[0], 0, o.f[1]], uv = (...q) => q.map(([s, y]) => [s / TILE, y / TILE]), face = (s0, y0, s1, y1, s2, y2, s3, y3, d, c) => S.quad(P(s0, y0, d), P(s1, y1, d), P(s2, y2, d), P(s3, y3, d), F, c, uv([s0, y0], [s1, y1], [s2, y2], [s3, y3]), .5), w = o.w, rise = Math.min(w, 2.4) * .8, sp = o.h - rise, arch = [[w, -.6], [w, sp]];
    for (let k = 1; k <= 12; k++) { const a = k / 12 * Math.PI; arch.push([Math.cos(a) * w, sp + Math.sin(a) * rise]); } arch.push([-w, -.6]);
    face(w, -.8, o.l, -.8, o.l, o.top, w, o.top, 0, STONE); face(-o.r, -.8, -w, -.8, -w, o.top, -o.r, o.top, 0, STONE);
    for (let k = 1; k + 2 < arch.length; k++) { const [a, ya] = arch[k], [b, yb] = arch[k + 1]; face(b, yb, a, ya, a, o.top, b, o.top, 0, STONE); }
    for (let k = 0; k + 1 < arch.length; k++) { // ring stones, barrel
      const [a, ya] = arch[k], [b, yb] = arch[k + 1], g = ([s, y]) => { const m = Math.max(0, y - sp), l = Math.hypot(s, m) || 1; return [s + s / l * .42, y + m / l * .42]; }, [c, yc] = g(arch[k]), [d, yd] = g(arch[k + 1]), shade = k & 1 ? 1 : .93; face(a, ya, b, yb, d, yd, c, yc, .13, RING.map(v => v * shade));
      S.quad(P(c, yc, .13), P(d, yd, .13), P(d, yd, 0), P(c, yc, 0), [o.L[0] * (c + d), yc + yd - 2 * sp + .1, o.L[1] * (c + d)], RING); S.quad(P(a, ya, .13), P(b, yb, .13), P(b, yb, -1), P(a, ya, -1), [-o.L[0] * (a + b), 2 * sp - ya - yb - .1, -o.L[1] * (a + b)], [.35, .33, .3], [[0, ya / TILE], [0, yb / TILE], [.4, yb / TILE], [.4, ya / TILE]]);
    }
    S.quad(P(-w, -.8, -.45), P(w, -.8, -.45), P(w, o.h + .1, -.45), P(-w, o.h + .1, -.45), F, BLACK); // the dark behind the mouth; vehicles pass through it
    const at = [o.x, o.y, o.z]; S.box(at, o.f, -.5, .22, -o.r, o.l, o.top - .02, o.top + .32, COPE, { bottom: true });
    S.quad(P(-o.r, o.top, -.4), P(o.l, o.top, -.4), P(o.l, o.top - .3, -o.depth - 1), P(-o.r, o.top - .3, -o.depth - 1), [0, 1, 0], [.8, .78, .72], uv([-o.r, 0], [o.l, 0], [o.l, o.depth], [-o.r, o.depth]));
    for (const [s, q] of [[o.l, 1], [-o.r, -1]]) S.quad(P(s, -.8, 0), P(s, -.8, -o.depth - 1), P(s, o.top - .3, -o.depth - 1), P(s, o.top, 0), [o.L[0] * q, 0, o.L[1] * q], [.92, .92, .92], [[0, -.25], [(o.depth + 1) / TILE, -.25], [(o.depth + 1) / TILE, o.top / TILE], [0, o.top / TILE]]);
  }
  const m = new THREE.Mesh(S.geometry(), dress(new THREE.MeshStandardMaterial({ map: stoneTexture(), vertexColors: true, roughness: .92 }), ctx.uniforms, { key: 'portal', glow: .8 })); m.name = 'rail-portals'; m.receiveShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; ctx.scene.add(m); return { list, tris: S.t };
}
