// Things to do: 12 courier runs, 30 golden lions, 15 postcards, 4 downhill time trials. All optional: pull up in a ring to take a job.
// Service `quests`: list, active (see logic.js), start(id), abandon(), markers, route (flat [x,y,z,…] guide line or null), readPostcard(id), postcards, lions.
import * as THREE from 'three';
import { smooth, clamp } from '../core/util.js';
import { along, createGame, createNet, layout, lengthOf } from './quests/logic.js';
import { gateGeometry, ghostGeometry, lionGeometry, plinthGeometry } from './quests/sculpt.js';
import { createMarks } from './quests/marks.js';
import { createUi } from './quests/ui.js';

const EMOJI = { food: '🥔', violin: '🎻', letter: '✉️', book: '📕', bell: '🔔', bottle: '🍾', rock: '🪨', glasses: '👓', bag: '🩳', flag: '🏁', lion: '🦁', card: '🖼️', star: '⭐' };
const HUE = { courier: new THREE.Color(1, .20, .10), trial: new THREE.Color(.06, .66, .34), postcard: new THREE.Color(.30, .66, 1), target: new THREE.Color(1, .60, .10) }, CSSHUE = { courier: '#e0442f', trial: '#3fc07a', postcard: '#4aa3e0', target: '#ffb020' };
const BEAM = 130, SIGHT = 120, STEP = 7;

export default async function create(ctx) {
  const { world, ground, collide, scene, events, state, camera, services, uniforms } = ctx;
  const net = createNet(world, ground, collide); await ctx.breathe(); const L = layout(world, ground, collide, net); await ctx.breathe();
  const routeFrom = (p, t) => { const a = net.snap(ground, p.x, p.z, { bridge: true, near: p.y }), b = net.snap(ground, t.x, t.z, { bridge: true, near: t.y }); return a && b ? net.path(a, b) : null; };
  let store = null; try { store = window.localStorage; } catch { /* private mode */ }
  const G = createGame(L, { store: store ?? { getItem: () => null, setItem() {} }, routeFrom, emit(e, d) { if (e === 'toast' && EMOJI[d.icon]) d.icon = EMOJI[d.icon]; events.emit(e, d); } });

  // Places with a pin and a ring. Courier drop-offs only light up as the current target.
  const spots = [], add = (p, kind, icon, id, r, extra) => { const s = { x: p.x, y: p.y, z: p.z, r, kind, icon, id, color: HUE[kind], a: 0, ...extra }; spots.push(s); return s; };
  for (const q of G.list) if (q.kind === 'courier') { add(q.def.from, 'courier', q.icon, q.id, 4, { quest: q }); add(q.def.to, 'target', q.icon, 'to-' + q.id, 5, { to: q }); } else if (q.kind === 'trial') add(q.def.gates[0], 'trial', 'flag', q.id, 4.5, { quest: q });
  for (const c of L.postcards) add(c, 'postcard', 'card', c.id, 4, { card: c });
  const M = createMarks(scene, uniforms.uTime), rings = M.rings(spots, ground.height), { level, fill } = rings; await ctx.breathe();

  // Figurines
  const inst = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.visible = false; m.castShadow = m.receiveShadow = shadow; scene.add(m); return m; };
  const night = m => { m.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * mix( .01, .045, uNight );'); }; m.customProgramCacheKey = () => 'quest-gold'; return m; };
  const gold = night(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .92, roughness: .24 })), stone = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  const lions = inst(lionGeometry(), gold, 8, true), plinths = inst(plinthGeometry(), stone, 8, true);
  for (const l of L.lions) collide.addSolid(l.x, l.z, .24, l.y - 1, l.y + 1.3); await ctx.breathe();

  // Gates
  const most = Math.max(...L.trials.map(t => t.gates.length)), gGeo = gateGeometry(), gA = new THREE.InstancedBufferAttribute(new Float32Array(most * 2), 2).setUsage(THREE.DynamicDrawUsage); gGeo.setAttribute('iG', gA);
  const gMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 }); gMat.onBeforeCompile = s => { s.uniforms.uTime = uniforms.uTime; s.uniforms.uNight = uniforms.uNight; s.uniforms.uInv = M.uInv;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aS; attribute vec2 iG; varying float vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x += aS * iG.x; vG = iG.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime, uNight, uInv; varying float vG;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * ( .02 + .30 * uNight + vG * ( .22 + .16 * sin( uTime * 5.0 ) ) ) * uInv;'); }; gMat.customProgramCacheKey = () => 'quest-gate';
  const gates = inst(gGeo, gMat, most, true);

  // Ghost of your best run
  const ghost = new THREE.Mesh(ghostGeometry(), new THREE.ShaderMaterial({ transparent: true, uniforms: { uInv: M.uInv, uTime: uniforms.uTime, uA: { value: 0 } }, vertexShader: 'varying vec3 vN, vE; varying float vY; void main() { vec4 v = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vE = -v.xyz; vY = position.y; gl_Position = projectionMatrix * v; }', fragmentShader: 'uniform float uInv, uTime, uA; varying vec3 vN, vE; varying float vY; void main() { float f = 1.0 - abs( dot( normalize( vN ), normalize( vE ) ) ); gl_FragColor = vec4( mix( vec3( .10, .45, .75 ), vec3( .75, .95, 1.0 ), f ) * uInv, ( .30 + .65 * f ) * ( .88 + .12 * sin( vY * 40.0 - uTime * 6.0 ) ) * uA );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); ghost.frustumCulled = false; ghost.visible = false; ghost.renderOrder = 15; scene.add(ghost);

  const ui = createUi(ctx, G), markers = [], O = new THREE.Object3D(), o = {}, gp = {}; let slow = 0, gateKey = '', pop = null, popT = 0, dirty = true;
  const p = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, riding: false };
  function refreshMarkers() {
    markers.length = 0; const a = G.active; for (const s of spots) if (s.quest) { if (!a) markers.push({ x: s.x, z: s.z, kind: s.kind, label: s.quest.title, color: CSSHUE[s.kind], id: s.id, done: s.quest.done }); } else if (s.card && !G.haveCard.has(s.id)) markers.push({ x: s.x, z: s.z, kind: 'postcard', label: s.card.name, color: CSSHUE.postcard, id: s.id });
    if (a) markers.push({ x: a.target.x, z: a.target.z, kind: 'target', label: a.target.label, color: CSSHUE.target, id: a.id }); dirty = false;
  }
  events.on('quest', () => { dirty = true; slow = 0; }); events.on('collect', d => { dirty = true; slow = 0; if (d.kind === 'lion') { pop = L.lions.find(l => l.id === d.id); popT = 0; } else if (G.fresh) ui.show(G.fresh); }); events.on('mode', () => { slow = 0; });

  function placeLions(cx, cz) { // a found lion leaves its plinth behind
    let n = 0, k = 0; for (const l of L.lions) { const dx = l.x - cx, dz = l.z - cz; if (dx * dx + dz * dz > SIGHT * SIGHT || k >= 8) continue; O.position.set(l.x, l.y, l.z); O.rotation.set(0, l.yaw, 0); O.scale.setScalar(1); O.updateMatrix(); plinths.setMatrixAt(k++, O.matrix); if (G.haveLion.has(l.id)) continue; O.position.y += .6; O.updateMatrix(); lions.setMatrixAt(n++, O.matrix); }
    plinths.count = k; plinths.visible = k > 0; plinths.instanceMatrix.needsUpdate = true;
    if (pop) { const e = popT * popT * (3 - 2 * popT); O.position.set(pop.x, pop.y + .6 + e * 1.6, pop.z); O.rotation.set(0, pop.yaw + e * 9, 0); O.scale.setScalar(popT > .7 ? (1 - popT) / .3 + .001 : 1 + e * .25); O.updateMatrix(); if (n < 8) lions.setMatrixAt(n++, O.matrix); }
    lions.count = n; lions.visible = n > 0; lions.instanceMatrix.needsUpdate = true;
  }
  function placeGates() {
    const a = G.active, t = a?.kind === 'trial' ? a.quest.def : null, key = t ? `${t.id}${a.gate}${a.phase}` : ''; if (key === gateKey) return; gateKey = key; let n = 0;
    if (t) for (let i = Math.max(0, a.gate - 1); i < t.gates.length; i++) { const g = t.gates[i]; O.position.set(g.x, g.y, g.z); O.rotation.set(0, g.yaw, 0); O.scale.setScalar(1); O.updateMatrix(); gates.setMatrixAt(n, O.matrix); gA.setXY(n, g.w / 2, i === a.gate ? 1 : 0); n++; } gates.count = n; gates.visible = n > 0; if (n) { gates.instanceMatrix.needsUpdate = true; gA.needsUpdate = true; }
  }
  const race = { s: 0 };
  function placeGuide(show) {
    const a = G.active, r = show && a ? G.route : null; if (!r) { M.guide.visible = false; return; }
    const total = lengthOf(r); let s0; if (a.phase === 'race') s0 = a.quest.def.gates[a.gate - 1].s; else { projectOn(r); s0 = race.s; }
    const first = Math.ceil((s0 + 5) / STEP) * STEP; M.chevrons(a.phase === 'race' ? 20 : M.MAXC, (i, k, A, B) => { const s = first + i * STEP; if (s > total - 4) return false; along(r, s, o); const h = ground.height(o.x, o.z, o.y + .7), y = Math.abs(h - o.y) < 1.5 ? h : o.y; A[k * 4] = o.x; A[k * 4 + 1] = y + .2; A[k * 4 + 2] = o.z; A[k * 4 + 3] = o.yaw; B[k * 2] = o.pitch; B[k * 2 + 1] = .85 * smooth(M.MAXC, M.MAXC - 12, i) * smooth(-1, 2, i); return true; });
  }
  const projectOn = r => { let best = 1e9, run = 0; for (let i = 3; i < r.length; i += 3) { const dx = r[i] - r[i - 3], dz = r[i + 2] - r[i - 1], l = Math.hypot(dx, r[i + 1] - r[i - 2], dz), t = clamp(((p.x - r[i - 3]) * dx + (p.z - r[i - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(p.x - r[i - 3] - dx * t, p.z - r[i - 1] - dz * t) + Math.abs(p.y - r[i - 2]) * .5; if (d < best) { best = d; race.s = run + t * l; } run += l; } };

  function update(dt, t) {
    const pl = state.player, c = camera.position, mode = state.mode, title = mode === 'title' || !!services.fly?.photo?.on; p.x = pl.pos.x; p.y = pl.pos.y; p.z = pl.pos.z; p.yaw = pl.yaw; p.speed = Math.abs(pl.speed); p.riding = mode === 'ride';
    if (mode !== 'title') { if (mode === 'fly') { p.x = c.x; p.y = c.y; p.z = c.z; } G.step(dt, p); }
    M.uInv.value = 1 / (services.sky?.exposure ?? ctx.renderer.toneMappingExposure ?? 1); ui.update(dt); if (dirty) refreshMarkers();
    const a = G.active; if (pop) { popT += dt / 1.1; if (popT >= 1) pop = null; placeLions(c.x, c.z); }
    for (let i = 0; i < spots.length; i++) fill[i] = G.near && spots[i].quest === G.near ? Math.min(1, G.dwell) : 0;
    if (ghost.visible !== (a?.phase === 'race' && !!G.ghost && mode === 'ride')) ghost.visible = !ghost.visible; if (ghost.visible && G.ghostAt(a.time, gp)) { ghost.position.set(gp.x, gp.y, gp.z); ghost.rotation.set(0, gp.yaw, 0); const d = Math.hypot(gp.x - p.x, gp.z - p.z); ghost.material.uniforms.uA.value = smooth(1.2, 5, d) * .9 + .1; }
    if ((slow -= dt) > 0) return; slow = .1; // ten times a second is plenty for the rest
    if (!pop) placeLions(c.x, c.z); placeGates(); placeGuide(!title && mode === 'ride');
    const far = mode === 'fly' ? 1500 : 420, N = M.near, T = M.top; N.begin(); T.begin(); M.beginBeams();
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i], d = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z), isTarget = a && a.phase !== 'race' && s.x === a.target.x && s.z === a.target.z && (s.to === a.quest || s.quest === a.quest); let v = 0;
      if (title) v = 0; else if (isTarget) v = 1; else if (s.to || (s.card && G.haveCard.has(s.id)) || (a && s.quest)) v = 0; else v = smooth(far, far * .7, d) * (a ? .6 : 1);
      level[i] = v * smooth(500, 260, d) * (.32 + .68 * smooth(9, 20, d)); // quiet once you are in it: the camera hangs right behind the rider if (v < .01) continue;
      const size = isTarget ? 1.9 : 1.5; if (!isTarget) { N.pin(s.x, s.y + 2.7, s.z, size, s.icon, v * smooth(1.5, 5, d), .048); if (mode === 'ride' && d > 25 && d < 260) N.distance(s.x, s.y + 2.7, s.z, size, d, v * smooth(260, 200, d), .048); M.beam(s.x, s.y, s.z, .55, 16, s.color, v * .5 * smooth(6, 20, d)); if (d < 300) M.beam(s.x, s.y - .2, s.z, s.r, .9, s.color, v * .55); }
    }
    if (a && !title) { const g = a.target, d = Math.hypot(g.x - c.x, g.y - c.y, g.z - c.z), racing = a.phase === 'race', y = g.y + (racing ? 4.2 : 3); T.pin(g.x, y, g.z, 1.9, racing ? (a.gate === a.gates ? 'finish' : 'gate') : a.kind === 'trial' ? 'flag' : a.quest.icon, smooth(2, 7, d), .078); if (d > 15) T.distance(g.x, y, g.z, 1.9, Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z), 1, .078); if (!racing) { M.beam(g.x, g.y, g.z, 1.1, BEAM, HUE.target, smooth(5, 25, d)); M.beam(g.x, g.y - .2, g.z, 5, 1.3, HUE.target, .8); } }
    if (!title) for (const l of L.lions) if (!G.haveLion.has(l.id)) { const d = Math.hypot(l.x - c.x, l.y - c.y, l.z - c.z); if (d < 110) N.glint(l.x, l.y + 1.36, l.z, smooth(110, 70, d) * .95); }
    N.end(); T.end(); M.endBeams(); rings.mesh.visible = !title;
  }
  services.quests = { list: G.list, get active() { return G.active; }, get route() { return G.route; }, start: G.start, abandon: G.abandon, /** Back to the start line of the running trial. */ retry() { const a = G.active; if (a?.kind !== 'trial') return false; const g = a.quest.def.gates[0]; G.start(a.id); services.bike?.spawn(g.x, g.z, g.yaw, g.y); return true; }, markers, postcards: G.cards, lions: L.lions, hasPostcard: id => G.haveCard.has(id), hasLion: id => G.haveLion.has(id), readPostcard(id) { const q = G.cards.find(q => q.id === id); if (q && G.haveCard.has(id)) ui.show(q, false); }, game: G, layout: L, meshes: [...M.meshes, lions, plinths, gates, ghost] };
  refreshMarkers(); return { update };
}
