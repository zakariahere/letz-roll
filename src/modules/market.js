// Lëtz Roll: Christmas season. Three chalet markets, ferris wheel, carousel, ice rink, big firs and lit streets.
import * as THREE from 'three';
import { layout, strings, bridgePosts, rinkRing, toWorld, KINDS } from './market/layout.js';
import { Geo, Bulbs, hex, WARM, GOLD, COLD } from './market/geo.js';
import { paintAtlas, paintIce } from './market/atlas.js';
import { solidMaterial, bulbMaterial, poolMaterial, steamMaterial, beforePoints } from './market/shaders.js';
import * as P from './market/parts.js';

const WHEEL = .1, MERRY = .42; // radians per second

export default async function create(ctx) {
  const { scene, ground, world, collide, uniforms: U, quality } = ctx, V = quality.view / 1500, atlas = paintAtlas(ctx.renderer), solid = solidMaterial(U, atlas), leafy = solidMaterial(U, atlas, THREE.DoubleSide, .5), bulbM = bulbMaterial(U), poolM = poolMaterial(U);
  const lod = (o, x, z, r, far) => ctx.lod(o, x, z, r, far, -1e9); // near = 0 would hide things while the camera is inside their radius
  const { squares, solids } = layout(world, ground, collide), steam = [], spots = [], root = new THREE.Group(); root.name = 'market'; scene.add(root); await ctx.breathe();
  for (const s of solids) collide.addSolid(s.x, s.z, s.r, s.y0, s.y1);
  const mesh = (G, mat, cast = true) => { const m = new THREE.Mesh(G.build ? G.build() : G, mat); m.castShadow = cast; m.receiveShadow = true; return m; };
  const cloud = B => { const p = new THREE.Points(B.build(), bulbM); p.onBeforeRender = beforePoints; p.renderOrder = 6; return p; };
  const pools = () => { const p = [], uv = [], c = [], ix = []; return { add(x, z, rx, rz, yaw, col, k) { const N = 5, b = p.length / 3, cs = Math.cos(yaw), sn = Math.sin(yaw); for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = (i / N * 2 - 1) * rx, d = (j / N * 2 - 1) * rz, X = x + a * cs + d * sn, Z = z - a * sn + d * cs; p.push(X, ground.height(X, Z) + .1, Z); uv.push(i / N, j / N); c.push(col[0] * k, col[1] * k, col[2] * k); } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = b + j * (N + 1) + i; ix.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } }, build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, poolM); m.renderOrder = 3; return m; } }; };

  // One shared fir model, three sizes.
  const FH = 12, FR = 3, firG = new Geo(), rad = P.fir(firG, FH, FR, 5, 1000), firs = new THREE.InstancedMesh(firG.build(), leafy, squares.reduce((a, s) => a + s.trees.length, 0)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T3 = new THREE.Vector3(), S3 = new THREE.Vector3(); firs.castShadow = firs.receiveShadow = true; let fi = 0; await ctx.breathe();
  let wheel = null, merry = null, ice = null;
  for (const s of squares) {
    const G = new Geo(), B = new Bulbs(), L = pools(), grp = new THREE.Group();
    for (const c of s.chalets) { P.chalet(G, B, c, steam); const [x, z] = toWorld(c, 0, 2.5); L.add(x, z, 3.2, 2.9, c.yaw, WARM, .3); spots.push({ name: KINDS[c.kind].name, x, z, kind: c.kind, square: s.id }); }
    await ctx.breathe();
    for (const t of s.tables) P.table(G, B, t, steam);
    for (const t of s.trees) {
      firs.setMatrixAt(fi++, M.compose(T3.set(t.x, t.y, t.z), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), fi * 1.7), S3.set(t.r / FR, t.h / FH, t.r / FR))); P.firLights(B, G, t.x, t.y, t.z, t.h, t.r, fi, y => rad(y) * t.r / FR); P.presents(G, t.x, t.y, t.z, t.r, fi * 9); L.add(t.x, t.z, t.r * 2.2, t.r * 2.2, 0, WARM, .24); spots.push({ name: s.id === 'armes' ? 'Grousse Beemchen' : 'Beemchen', x: t.x + t.r + 1.5, z: t.z, kind: 'tree', square: s.id });
    }
    // roof-to-roof lights along each row, and a tent of light from the tall fir to the plane trees
    for (let i = 0; i < s.chalets.length; i++) for (let j = i + 1; j < s.chalets.length; j++) { const a = s.chalets[i], b = s.chalets[j], d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 9.8 && j === i + 1) P.festoon(G, B, a.top, b.top, .35); else if (d > 5 && d < 8 && j > i + 1) P.festoon(G, B, a.top, b.top, .3); }
    if (s.id === 'armes') { const t = s.trees[0], near = s.trunks.filter(k => { const d = Math.hypot(k[0] - t.x, k[1] - t.z); return d > 9 && d < 19; }); near.forEach(k => { const g = ground.height(k[0], k[1]), a = Math.atan2(k[1] - t.z, k[0] - t.x), r = t.r * .42; P.festoon(G, B, [t.x + Math.cos(a) * r, t.y + t.h * .62, t.z + Math.sin(a) * r], [k[0], g + 4.7, k[1]], 1.1); }); }
    if (s.rink) {
      const r = s.rink, ring = rinkRing(r, 1), n = ring.length, by = [r.y - .5, r.y + .98];
      for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); G.push((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-dz, dx)); G.paint(hex(0xeef1f2), .05).box(0, (by[0] + by[1]) / 2, 0, l + .03, by[1] - by[0], .08); G.paint(hex(0xa81722)).box(0, r.y + .16, 0, l + .03, .16, .1); G.paint(hex(0xb98350)).box(0, by[1] + .03, 0, l + .04, .07, .15); G.paint([1, 1, 1]); if (i % 2 === 0) for (const f of [0, Math.PI]) G.push(0, r.y + .58, 0, f).pic(0, 0, .046, .52, .58, i % 4 ? 'heart1' : 'star1').pop(); G.pop(); B.add(a[0], by[1] + .11, a[1], i % 2 ? WARM : COLD, .42, i / n * 8, 2); }
      for (const m of r.masts) { G.paint(hex(0x5a3820)).cyl(m[0], m[1] - .3, m[2], .09, .07, 5.9, 7); G.paint(hex(0xffc860), 1.1).star(m[0], m[1] + 5.85, m[2], .34, .14, .09); B.add(m[0], m[1] + 5.85, m[2], GOLD, 1.8, 0, 0); } const mm = r.masts.map(m => [m[0], m[1] + 5.5, m[2]]); for (let i = 0; i < 6; i++) P.festoon(G, B, mm[i], mm[(i + 1) % 6], .8); for (const [a, b] of [[0, 4], [1, 5], [1, 3], [2, 4], [1, 4]]) P.festoon(G, B, mm[a], mm[b], .9);
      const hw = r.w / 2 - .04, hd = r.d / 2 - .04, sh = new THREE.Shape(), rc = 3; sh.moveTo(-hw + rc, -hd); sh.lineTo(hw - rc, -hd); sh.absarc(hw - rc, -hd + rc, rc, -Math.PI / 2, 0); sh.lineTo(hw, hd - rc); sh.absarc(hw - rc, hd - rc, rc, 0, Math.PI / 2); sh.lineTo(-hw + rc, hd); sh.absarc(-hw + rc, hd - rc, rc, Math.PI / 2, Math.PI); sh.lineTo(-hw, -hd + rc); sh.absarc(-hw + rc, -hd + rc, rc, Math.PI, Math.PI * 1.5); const ig = new THREE.ShapeGeometry(sh, 8); ig.rotateX(-Math.PI / 2); const pa = ig.attributes.position, ua = ig.attributes.uv; for (let i = 0; i < pa.count; i++) ua.setXY(i, pa.getX(i) / r.w + .5, pa.getZ(i) / r.d + .5);
      const im = new THREE.MeshStandardMaterial({ map: paintIce(ctx.renderer), roughness: .16, metalness: 0 }); im.emissive.set(0xffffff); im.emissiveMap = im.map; im.emissiveIntensity = 0; const rink = new THREE.Mesh(ig, im); rink.position.set(r.x, r.y + .02, r.z); rink.rotation.y = r.yaw; rink.receiveShadow = true; grp.add(rink);
      const sk = new Geo(); P.skater(sk); const K = Math.round(5 + 6 * quality.density), im2 = new THREE.InstancedMesh(sk.build(), solid, K); [0xb0202a, 0x27568b, 0x2f7a4a, 0xe0a836, 0x8a4a8c, 0xd8d0c0, 0x1f6a78, 0xc85a24, 0x3a3f52, 0xb8486a, 0x6a8a3a].slice(0, K).forEach((c, i) => im2.setColorAt(i, new THREE.Color(c))); im2.castShadow = true; im2.frustumCulled = false; grp.add(im2); ice = { r, mat: im, sk: im2, K, grp }; spots.push({ name: 'Knuedler Äisbunn', x: r.x, z: r.z + r.d / 2 + 2, kind: 'rink', square: s.id });
    }
    if (s.wheel) {
      const w = s.wheel, W = new Geo(), WB = new Bulbs(), n = 18; P.wheelStatic(G, B, w); P.wheelSpin(W, WB, w.R, n); const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.set(w.x, w.y + w.hub, w.z); hub.rotation.y = w.yaw; spin.add(mesh(W, solid), cloud(WB)); const cg = new Geo(); P.cabin(cg); const cab = new THREE.InstancedMesh(cg.build(), solid, n); cab.castShadow = true; cab.frustumCulled = false; [0xb0202a, 0x1f5a37, 0xe0a836, 0x27568b, 0xf0e6d2, 0x8a3a6a].forEach((c, i) => { for (let k = i; k < n; k += 6) cab.setColorAt(k, new THREE.Color(c)); }); hub.add(spin, cab); L.add(w.x, w.z, 9, 6, w.yaw, GOLD, .3); wheel = { w, spin, cab, n, hub }; spots.push({ name: 'Riserad', x: w.x, z: w.z + 4, kind: 'wheel', square: s.id }); root.add(hub); lod(hub, w.x, w.z, 16, 2600 * V);
    }
    if (s.carousel) {
      const c = s.carousel, C = new Geo(), CB = new Bulbs(), poles = []; for (let i = 0; i < 8; i++) poles.push([3.25, i / 8 * 6.283]); for (let i = 0; i < 5; i++) poles.push([2.05, i / 5 * 6.283 + .3]); P.carousel(C, CB, c.r, poles); const spin = new THREE.Group(), hold = new THREE.Group(), hg = new Geo(); P.horse(hg); const hs = new THREE.InstancedMesh(hg.build(), solid, poles.length); hs.castShadow = true; hs.frustumCulled = false; poles.forEach((_, i) => hs.setColorAt(i, new THREE.Color([0xf6f0e4, 0xc9a27a, 0x8a5a3c, 0xe8d8c0, 0x6a6460][i % 5]))); spin.add(mesh(C, solid), cloud(CB), hs); hold.position.set(c.x, c.y, c.z); hold.add(spin); root.add(hold); lod(hold, c.x, c.z, 6, 900 * V); L.add(c.x, c.z, 7.5, 7.5, 0, WARM, .4); merry = { spin, hs, poles, hold, c }; spots.push({ name: 'Päerdskarussell', x: c.x - c.r - 1.6, z: c.z, kind: 'carousel', square: s.id });
    }
    const body = mesh(G, solid); body.name = 'market-' + s.id; root.add(lod(body, s.x, s.z, s.r, 1100 * V)); root.add(lod(cloud(B), s.x, s.z, s.r, 3200 * V)); root.add(lod(L.build(), s.x, s.z, s.r, 900 * V)); root.add(grp); lod(grp, s.x, s.z, s.r, 900 * V); await ctx.breathe();
  }
  firs.instanceMatrix.needsUpdate = true; firs.computeBoundingSphere(); root.add(lod(firs, -955, 620, 150, 1600 * V));

  // Streets and bridge
  const all = strings(world, ground, collide), byId = {}; for (const s of all) (byId[s.id] ??= []).push(s); byId.bridge = null;
  for (const [id, list] of Object.entries(byId)) {
    const G = new Geo(), B = new Bulbs(), L = pools(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const see = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
    if (list) for (const s of list) { P.streetString(G, B, s); see(s.cx, s.cz); L.add(s.cx, s.cz, Math.min(7, Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2), 6, s.dir + Math.PI / 2, s.style === 'flake' || s.style === 'curtain' ? COLD : WARM, .13); } else { const ps = bridgePosts(world); P.bridgeLights(G, B, ps); for (const p of ps) see(p.x, p.z); }
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2 + 8, m = mesh(G, solid, false); m.name = 'market-lights-' + id; root.add(lod(m, x, z, r, 500 * V)); root.add(lod(cloud(B), x, z, r, 2600 * V)); if (list) root.add(lod(L.build(), x, z, r, 500 * V)); await ctx.breathe();
  }
  { const k = 9, pos = [], ph = []; steam.forEach((s, i) => { for (let j = 0; j < k; j++) { pos.push(s[0], s[1], s[2]); ph.push((j / k + i * .137) % 1); } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.Float32BufferAttribute(ph, 1)); g.computeBoundingSphere(); const p = new THREE.Points(g, steamMaterial(U)); p.onBeforeRender = beforePoints; p.renderOrder = 7; root.add(lod(p, -940, 620, 130, 220)); }
  const rk = squares.find(s => s.rink).rink; ctx.services.market = { spots, rink: { x: rk.x, z: rk.z, yaw: rk.yaw, w: rk.w, d: rk.d, y: rk.y }, squares: squares.map(s => ({ id: s.id, name: s.name, x: s.x, z: s.z, r: s.r })),
    wheel: wheel && { x: wheel.w.x, y: wheel.w.y + wheel.w.hub, z: wheel.w.z, yaw: wheel.w.yaw, R: wheel.w.R, n: wheel.n, speed: WHEEL }, carousel: merry && { x: merry.c.x, y: merry.c.y, z: merry.c.z, poles: merry.poles, speed: MERRY } }; // the fair module rides these

  const E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const place = t => {
    if (wheel?.hub.visible) { const a = t * WHEEL; wheel.spin.rotation.z = a; for (let i = 0; i < wheel.n; i++) { const q = a + i / wheel.n * 6.283185; M.makeRotationZ(Math.sin(t * .8 + i) * .035); M.setPosition(Math.cos(q) * wheel.w.R, Math.sin(q) * wheel.w.R, 0); wheel.cab.setMatrixAt(i, M); } wheel.cab.instanceMatrix.needsUpdate = true; }
    if (merry?.hold.visible) { merry.spin.rotation.y = -t * MERRY; for (let i = 0; i < merry.poles.length; i++) { const [r, a] = merry.poles[i]; M.makeRotationY(-a); M.setPosition(Math.cos(a) * r, .28 + .2 * Math.sin(t * 1.9 + i * 1.7), Math.sin(a) * r); merry.hs.setMatrixAt(i, M); } merry.hs.instanceMatrix.needsUpdate = true; }
    if (ice) { ice.mat.emissiveIntensity = ctx.env.night * .16; if (ice.grp.visible) { const r = ice.r, cs = Math.cos(r.yaw), sn = Math.sin(r.yaw); for (let i = 0; i < ice.K; i++) { const lane = .42 + .46 * ((i * .618) % 1), a = t * (2.1 + (i % 4) * .35) / (6 + lane * 5) + i * 2.4, wob = .35 * Math.sin(t * .9 + i * 2), x = Math.cos(a) * (r.w / 2 - 1.3) * lane + wob, z = Math.sin(a) * (r.d / 2 - 1.2) * lane, dx = -Math.sin(a) * (r.w / 2 - 1.3), dz = Math.cos(a) * (r.d / 2 - 1.2), yaw = Math.atan2(dx, dz); E.set(.06, yaw + r.yaw, -.1 + .09 * Math.sin(t * 2.1 + i), 'YXZ'); Q.setFromEuler(E); T3.set(r.x + x * cs + z * sn, r.y + .02, r.z - x * sn + z * cs); M.compose(T3, Q, one); ice.sk.setMatrixAt(i, M); } ice.sk.instanceMatrix.needsUpdate = true; } }
  };
  place(0);
  return { update(dt, t) { place(t); } };
}
