// Shopfronts, trade signs and winter terraces. Service: places.list [{name, kind, x, y, z, yaw}] with invented names.
import * as THREE from 'three';
import { createLayout, createTerraces } from './places/layout.js';
import { artTexture, signTexture } from './places/textures.js';
import { solidMaterial, glowMaterial } from './places/material.js';
import { Builder, Glow } from './places/builder.js';
import { design, buildFront, buildTerrace } from './places/fronts.js';
import { rng } from '../core/util.js';

export default async function create(ctx) {
  const { ground, collide, quality } = ctx, { bays } = createLayout(ctx.world, ground, collide, ctx.claimed); await ctx.breathe();
  const terr = new Map(createTerraces(ctx.world, ground, collide, bays, ctx.services.furniture?.posts).map(t => [t.b, t])); await ctx.breathe();
  const aniso = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()), named = bays.filter(b => b.kind !== 'vacant');
  const art = artTexture(aniso); await ctx.breathe();
  const signs = signTexture(named.map(b => ({ text: b.name, font: rng(b.seed ^ 5)() * 8 | 0 })), aniso); named.forEach((b, i) => b.sign = signs.cells[i]); await ctx.breathe();
  const solid = solidMaterial(ctx, art, signs.texture), glow = glowMaterial(ctx), root = new THREE.Group(); root.name = 'places'; ctx.scene.add(root);
  const SIZE = 180, FAR = quality.view / 1500, NEAR = 130 * FAR, chunks = []; ctx.chunk(bays, SIZE, b => [b.x, b.z], (items, cx, cz) => chunks.push({ items, cx, cz }));
  for (const { items, cx, cz } of chunks) {
    const near = new Builder(), far = new Builder(), gl = new Glow();
    for (const b of items) {
      const d = design(b), ex = { cx, cz, g: (s, o) => ground.terrain(b.x + b.tx * s + b.nx * o, b.z + b.tz * s + b.nz * o) }; d.pal ??= [];
      buildFront(near, b, d, b.sign, ex, 0); buildFront(far, b, d, b.sign, ex, 1);
      const t = terr.get(b); if (t) { buildTerrace(near, t, d, ex, 0); buildTerrace(far, t, d, ex, 1); for (const i of t.items) { if (i.t === 'heater') { gl.halo(i.x, i.y + 2.05, i.z, 1.1, 0xff8a3a); gl.disc(i.x, i.z, 2.2, 0xff8a40, ground.terrain); } collide.addSolid(i.x, i.z, i.t === 'heater' ? .25 : .55, i.y - .5, i.y + 1.1); } }
      if (d.open) { gl.pool(b.x, b.z, b.tx, b.tz, b.nx, b.nz, b.w + 1.2, 4.2, d.open > .5 ? d.light : 0x5a4a34, ground.terrain); }
      if (b.kind === 'pharmacy') { const s = b.signS ?? -d.side * (b.w / 2 - .12), o = .9; gl.halo(b.x + b.tx * s + b.nx * o, b.y + Math.max(2.95, d.H - .15) + .16, b.z + b.tz * s + b.nz * o, 1.7, 0x20ff90, 40); }
    }
    const add = (g, m, f, n, sh) => { const o = new THREE.Mesh(g, m); o.position.set(cx, 0, cz); o.castShadow = sh; o.receiveShadow = m === solid; root.add(o); ctx.lod(o, cx, cz, SIZE * .6, f, n); return o; };
    add(near.build(), solid, NEAR, -1e9, true); add(far.build(), solid, 760 * FAR, NEAR, false); const g = add(gl.build(cx, cz), glow, 420 * FAR, -1e9, false); g.renderOrder = 5; await ctx.breathe();
  }
  const list = named.map(b => ({ name: b.name, kind: b.kind, x: b.x + b.nx * 1.2, y: ground.height(b.x + b.nx * 1.2, b.z + b.nz * 1.2, b.y + 1), z: b.z + b.nz * 1.2, yaw: b.yaw }));
  ctx.services.places = { list };
  // core/main.js measures distance minus radius, which is negative inside a chunk, hence the -1e9 near limits above
  // tell the others when a slow rider is outside a shop
  let i = 0, best = null, bd = 1e9, last = null;
  return { update() {
    if (ctx.state.mode !== 'ride') return; const p = ctx.state.player;
    for (let n = 0; n < 60; n++) { const q = list[i], dx = q.x - p.pos.x, dz = q.z - p.pos.z, d = dx * dx + dz * dz; if (d < bd && Math.abs(q.y - p.pos.y) < 4) { bd = d; best = q; } if (++i >= list.length) { i = 0; if (bd < 49) { if (best !== last && p.speed < 5) { last = best; ctx.events.emit('near', { name: best.name, kind: best.kind }); } } else if (bd > 400) last = null; best = null; bd = 1e9; break; } }
  } };
}
