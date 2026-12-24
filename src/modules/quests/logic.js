// Quest logic without three.js: road graph, reachable spots, and the rules of the game. Tested in tests/quests.test.mjs.
import { COURIERS, LIONS, POSTCARDS, TRIALS } from './data.js';
import { clamp } from '../../core/util.js';

const NO_BIKE = /^(rail|tram|funicular|steps|motorway|motorway_link|trunk|trunk_link)$/;
export const rideable = r => !r.tunnel && !NO_BIKE.test(r.k); // walking zones count: nobody in this city tells you off
const EFFORT = { footway: 1.35, path: 1.45, track: 1.25, service: 1.15, primary: 1.15, secondary: 1.05, pedestrian: 1.05 };

/** Graph of everything a bike may use, reduced to its largest connected part. With `ground`, pieces that the measured terrain buries or leaves
 *  hanging (gateways under a rampart, stepped alleys) are left out: the map says they are there, but no wheel gets through. */
export function createNet(world, ground = null, collide = null) {
  const open = (r, k) => { if (!ground || r.bridge) return true; const p = r.p, n = Math.max(1, Math.ceil(Math.hypot(p[k] - p[k - 3], p[k + 2] - p[k - 1]) / 2.5)); let was = null; for (let j = 0; j <= n; j++) { const t = j / n, y = p[k - 2] + (p[k + 1] - p[k - 2]) * t, h = ground.height(p[k - 3] + (p[k] - p[k - 3]) * t, p[k - 1] + (p[k + 2] - p[k - 1]) * t, y + .5); if (Math.abs(h - y) > 1.6 || (was !== null && Math.abs(h - was) > 2.4)) return false; was = h; } return true; };
  const adj = new Map(), pos = new Map(), add = (a, b, l, r) => (adj.get(a) ?? adj.set(a, []).get(a)).push(b, l, r);
  for (const r of world.roads) if (rideable(r)) for (let i = 0; i < r.n.length; i++) {
    const a = r.n[i], k = i * 3; if (!pos.has(a)) pos.set(a, [r.p[k], r.p[k + 1], r.p[k + 2]]);
    if (i && open(r, k)) { const b = r.n[i - 1], l = Math.hypot(r.p[k] - r.p[k - 3], r.p[k + 2] - r.p[k - 1]) * (EFFORT[r.k] ?? 1) * (r.bicycle === 'no' ? 1.6 : 1) * (collide && /^(footway|path|pedestrian|track|cycleway)$/.test(r.k) && collide.blocks(r.p, k) ? 8 : 1); add(a, b, l, r); add(b, a, l, r); }
  }
  let main = new Set(); const seen = new Set();
  for (const s of adj.keys()) { if (seen.has(s)) continue; const comp = new Set([s]), q = [s]; seen.add(s); while (q.length) { const e = adj.get(q.pop()); for (let i = 0; i < e.length; i += 3) if (!seen.has(e[i])) { seen.add(e[i]); comp.add(e[i]); q.push(e[i]); } } if (comp.size > main.size) main = comp; }
  const onMain = r => rideable(r) && r.n.some(n => main.has(n));
  /** Closest point of the main network. Passages through houses are never a target. */
  const snap = (ground, x, z, { r = 60, bridge = false, on = null, near = null } = {}) => { const s = ground.nearestRoad(x, z, r, q => onMain(q) && !q.passage && (bridge || !q.bridge) && (!on || on === q.name) && (near === null || q.p.some((v, i) => i % 3 === 1 && Math.abs(v - near) < 9))); return s && { x: s.x, y: s.y, z: s.z, yaw: s.yaw, d: s.d, w: s.road.w, road: s.road, a: s.road.n[s.seg.seg], b: s.road.n[s.seg.seg + 1] }; };
  /** A* between two snapped points. Returns a flat [x,y,z,…] polyline, or null. */
  function path(from, to) {
    if (from.a === to.a && from.b === to.b) return [from.x, from.y, from.z, to.x, to.y, to.z];
    const g = new Map(), prev = new Map(), shut = new Set(), H = [], F = [];
    const push = (n, f) => { let i = H.length; H.push(n); F.push(f); while (i) { const p = (i - 1) >> 1; if (F[p] <= F[i]) break; [H[p], H[i]] = [H[i], H[p]]; [F[p], F[i]] = [F[i], F[p]]; i = p; } };
    const pop = () => { const t = H[0], n = H.pop(), f = F.pop(); if (H.length) { H[0] = n; F[0] = f; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= H.length) break; if (c + 1 < H.length && F[c + 1] < F[c]) c++; if (F[i] <= F[c]) break; [H[c], H[i]] = [H[i], H[c]]; [F[c], F[i]] = [F[i], F[c]]; i = c; } } return t; };
    const est = n => { const p = pos.get(n); return Math.hypot(p[0] - to.x, p[2] - to.z); };
    for (const n of [from.a, from.b]) { const p = pos.get(n), d = Math.hypot(p[0] - from.x, p[2] - from.z); if (d < (g.get(n) ?? 1e9)) { g.set(n, d); push(n, d + est(n)); } }
    let end = null;
    while (H.length) { const n = pop(); if (shut.has(n)) continue; shut.add(n); if (n === to.a || n === to.b) { end = n; break; } const e = adj.get(n), gn = g.get(n); for (let i = 0; i < e.length; i += 3) { const d = gn + e[i + 1]; if (d < (g.get(e[i]) ?? 1e9)) { g.set(e[i], d); prev.set(e[i], n); push(e[i], d + est(e[i])); } } }
    if (end === null) return null;
    const ids = []; for (let n = end; n !== undefined; n = prev.get(n)) ids.push(n); ids.reverse();
    const out = [from.x, from.y, from.z]; for (const n of ids) out.push(...pos.get(n)); out.push(to.x, to.y, to.z); return dedupe(out);
  }
  return { adj, pos, main, onMain, snap, path };
}
const dedupe = p => { const o = p.slice(0, 3); for (let i = 3; i < p.length; i += 3) { const k = o.length - 3; if (Math.hypot(p[i] - o[k], p[i + 2] - o[k + 2]) > .05) o.push(p[i], p[i + 1], p[i + 2]); } return o; };
export const lengthOf = p => { let l = 0; for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); return l; };
export const climbOf = p => { let c = 0; for (let i = 4; i < p.length; i += 3) c += Math.max(0, p[i] - p[i - 3]); return c; };
/** Point and heading `s` metres along a polyline. Writes into `out`. */
export function along(p, s, out = {}) {
  for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dy = p[i + 1] - p[i - 2], dz = p[i + 2] - p[i - 1], l = Math.hypot(dx, dy, dz); if (s <= l || i + 3 >= p.length) { const t = l ? clamp(s / l, 0, 1) : 0; out.x = p[i - 3] + dx * t; out.y = p[i - 2] + dy * t; out.z = p[i - 1] + dz * t; out.yaw = Math.atan2(dx, dz); out.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return out; } s -= l; }
  return out;
}
/** Distance along the polyline of the point closest to (x,y,z), plus how far off it is. */
export function project(p, x, y, z, out = {}) {
  let best = 1e9, at = 0, run = 0;
  for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dy = p[i + 1] - p[i - 2], dz = p[i + 2] - p[i - 1], L = dx * dx + dy * dy + dz * dz || 1, t = clamp(((x - p[i - 3]) * dx + (y - p[i - 2]) * dy + (z - p[i - 1]) * dz) / L, 0, 1), d = Math.hypot(x - p[i - 3] - dx * t, y - p[i - 2] - dy * t, z - p[i - 1] - dz * t), l = Math.sqrt(L); if (d < best) { best = d; at = run + t * l; } run += l; }
  out.s = at; out.d = best; return out;
}

const BARRIER = /wall|cliff|fence|hedge/, cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const o = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) <= 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) <= 0; };
/** A quiet spot beside a road for a figurine: off the carriageway, flat, dry, not in a wall, with a clear way to it. */
export function nook(world, ground, collide, net, x, z, R = 45) {
  const lines = world.lines.filter(l => { if (!BARRIER.test(l.k)) return false; for (let i = 0; i < l.p.length; i += 3) if (Math.abs(l.p[i] - x) < R + 60 && Math.abs(l.p[i + 2] - z) < R + 60) return true; return false; });
  const T = world.trees, trees = []; for (let i = 0; i < T.length; i += 4) if (Math.abs(T[i] / 10 - x) < R + 3 && Math.abs(T[i + 1] / 10 - z) < R + 3) trees.push(T[i] / 10, T[i + 1] / 10);
  const top = (a, b) => ground.sample(a, b);
  for (let ring = 0; ring <= R; ring++) for (let k = 0, n = Math.max(1, Math.round(ring * 5)); k < n; k++) {
    const a = k / n * Math.PI * 2 + 1, px = x + Math.cos(a) * ring, pz = z + Math.sin(a) * ring, s = net.snap(ground, px, pz, { r: 5.6 });
    if (!s || s.d < s.w / 2 + .7 || top(px, pz).deck || ground.coverName(px, pz) === 'water') continue;
    const other = ground.nearestRoad(px, pz, 8, r => !r.area); if (other && other.d < other.road.w / 2 + .55) continue;
    const c = collide.resolve(px, pz, .75, ground.terrain(px, pz)); if (c.hit || collide.buildingAt(px, pz)) continue;
    let bad = false; for (let i = 0; i < trees.length && !bad; i += 2) bad = Math.hypot(trees[i] - px, trees[i + 1] - pz) < 1.3; if (bad) continue;
    let last = s.y; const y = ground.terrain(px, pz); for (let i = 1; i <= 8 && !bad; i++) { const h = ground.terrain(s.x + (px - s.x) * i / 8, s.z + (pz - s.z) * i / 8); bad = Math.abs(h - last) > .35; last = h; }
    if (bad || Math.abs(y - s.y) > .9 || ground.normal(px, pz)[1] < .94) continue;
    for (const l of lines) for (let i = 3; i < l.p.length && !bad; i += 3) bad = cross(s.x, s.z, px + (px - s.x) * .15, pz + (pz - s.z) * .15, l.p[i - 3], l.p[i - 1], l.p[i], l.p[i + 2]); if (bad) continue;
    return { x: px, y, z: pz, yaw: Math.atan2(s.x - px, s.z - pz), road: s };
  }
  return null;
}

const GATE_STEP = 95;
/** Slide a gate along the route until both posts stand on level, open ground. */
function gateSpot(ground, collide, net, route, s0, len, reach) {
  let best = null, cost = 1e9;
  for (let k = 0; k <= reach; k++) for (const sgn of k ? [1, -1] : [1]) {
    const s = s0 + k * sgn; if (s < 0 || s > len) continue; const g = along(route, s), road = net.snap(ground, g.x, g.z, { r: 8, bridge: true, near: g.y }); g.s = s; g.y = ground.height(g.x, g.z, g.y + 1); const full = clamp((road?.w ?? 4) + 1.4, 4, 8);
    for (const w of [full, full * .8, 3.6]) { let c = k * .02 + (full - w) * .12; for (const q of [-1, 1]) { const x = g.x + Math.cos(g.yaw) * q * w / 2, z = g.z - Math.sin(g.yaw) * q * w / 2, d = Math.abs(ground.height(x, z, g.y + 1) - g.y); c += d > .25 ? d * 3 : 0; if (collide.resolve(x, z, .4, g.y).hit || collide.buildingAt(x, z)) c += 6; } if (c < cost) { cost = c; best = { ...g, w }; } }
  }
  best.cost = cost; return best;
}
/** Resolve all written places against the real map. */
export function layout(world, ground, collide, net = createNet(world, ground)) {
  const place = (p, o) => { const s = net.snap(ground, p.at[0], p.at[1], o); return s && { ...s, y: ground.height(s.x, s.z, s.y + 1), name: p.name }; };
  const couriers = COURIERS.map(q => { const from = place(q.from), to = place(q.to), route = net.path(from, to), len = lengthOf(route), climb = climbOf(route); return { ...q, kind: 'courier', from, to, length: len, limit: Math.ceil((25 + len / 4.8 + climb * .55) / 5) * 5 }; });
  const postcards = POSTCARDS.map(q => ({ ...q, kind: 'postcard', title: q.name, ...place(q, { bridge: q.bridge, on: q.on }) }));
  const lions = LIONS.map(q => ({ ...q, kind: 'lion', ...nook(world, ground, collide, net, ...q.at) }));
  const trials = TRIALS.map(q => {
    const via = q.via.map(at => net.snap(ground, at[0], at[1])); let route = []; for (let i = 1; i < via.length; i++) route.push(...net.path(via[i - 1], via[i])); route = dedupe(route);
    const len = lengthOf(route), n = Math.max(3, Math.round(len / GATE_STEP)), gates = []; for (let i = 0; i <= n; i++) gates.push(gateSpot(ground, collide, net, route, len * i / n, len, i === 0 || i === n ? 12 : 30));
    return { ...q, kind: 'trial', title: q.name, route, length: len, gates, gold: Math.round(len / 7.5 + climbOf(route) * .5), silver: Math.round(len / 5.6 + climbOf(route) * .6) };
  });
  return { couriers, postcards, lions, trials };
}

export const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const KEY = 'lr.quests', PICK = 5, DWELL = .7;
export function loadSave(store) { let s = null; try { s = JSON.parse(store.getItem(KEY)); } catch {} const o = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, a = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; return { v: 1, lions: a(s?.lions), cards: a(s?.cards), runs: o(s?.runs), trials: o(s?.trials) }; }

/** The rules. `emit(event, data)` goes to the game's event bus; `rideTo(from,to)` is net.path. */
export function createGame(L, { emit, store, routeFrom }) {
  const save = loadSave(store), write = () => { try { store.setItem(KEY, JSON.stringify(save)); } catch {} };
  const lions = L.lions, cards = L.postcards, haveLion = new Set(save.lions.filter(i => lions.some(l => l.id === i))), haveCard = new Set(save.cards.filter(i => cards.some(c => c.id === i)));
  const list = [
    ...L.couriers.map(q => ({ id: q.id, kind: 'courier', icon: q.icon, title: q.title, text: q.text, from: q.from.name, to: q.to.name, x: q.from.x, y: q.from.y, z: q.from.z, length: q.length, limit: q.limit, done: false, stars: 0, best: 0, def: q })),
    ...L.trials.map(q => ({ id: 'trial-' + q.id, kind: 'trial', icon: 'flag', title: q.name, text: q.text, from: '', to: '', x: q.gates[0].x, y: q.gates[0].y, z: q.gates[0].z, length: q.length, limit: q.gold, silver: q.silver, done: false, stars: 0, best: 0, def: q })),
    { id: 'lions', kind: 'collection', icon: 'lion', title: 'Roude Léiw, Golden Edition', text: 'Thirty small golden lions are hiding around the city. Look beside the paths for a glint of gold.', total: lions.length, get n() { return haveLion.size; }, get done() { return haveLion.size === lions.length; }, get hint() { return lions.find(l => !haveLion.has(l.id))?.hint ?? 'All home. Even the shy one.'; } },
    { id: 'postcards', kind: 'collection', icon: 'card', title: 'Greetings from Lëtzebuerg', text: 'Ride to fifteen famous places and read the back of the card.', total: cards.length, get n() { return haveCard.size; }, get done() { return haveCard.size === cards.length; }, get hint() { return cards.find(c => !haveCard.has(c.id))?.name ?? 'The set is complete.'; } },
  ];
  for (const q of list) { const s = q.kind === 'courier' ? save.runs[q.id] : q.kind === 'trial' ? save.trials[q.def.id] : null; if (s && s.stars > 0) { q.done = true; q.stars = Math.min(3, s.stars | 0); q.best = +s.best || 0; } }
  // One reused object: the HUD reads it every frame. phase: 'pickup' | 'deliver' | 'line-up' | 'race'.
  const act = { id: '', kind: '', title: '', text: '', phase: '', objective: '', target: { x: 0, y: 0, z: 0, label: '' }, dist: 0, time: 0, limit: 0, left: 0, late: false, gate: 0, gates: 0, delta: 0, best: 0, quest: null };
  const G = { save, list, lions, cards, haveLion, haveCard, active: null, near: null, dwell: 0, route: null, rec: [], ghost: null, L };
  let cool = 0, coolId = '', last = null, routeAge = 0, recT = 0, splits = []; const pr = {};
  const aim = (t, label) => { act.target.x = t.x; act.target.y = t.y; act.target.z = t.z; act.target.label = label; };
  const say = (text, icon, ms = 4200, tag = 'job') => emit('toast', { text, icon, ms, tag }), sound = (name, t, gain = 1) => emit('sound', t ? { name, x: t.x, y: t.y + 1, z: t.z, gain } : { name, gain });
  const tell = (type, quest) => emit('quest', { type, quest });
  function toPickup() { const d = act.quest.def; act.phase = 'pickup'; act.time = 0; act.late = false; act.left = act.limit; act.objective = `Pick up ${d.item} at ${d.from.name}`; aim(d.from, d.from.name); G.route = null; routeAge = 9; }
  function toDeliver() { const d = act.quest.def; act.phase = 'deliver'; act.time = 0; act.objective = `Take ${d.item} to ${d.to.name}`; aim(d.to, d.to.name); G.route = null; routeAge = 9; sound('pickup', d.from); say(`${d.text}`, d.icon, 6500); tell('progress', act.quest); }
  function lineUp() { const d = act.quest.def; act.phase = 'line-up'; act.gate = 0; act.time = 0; act.delta = 0; act.objective = 'Go to the start line'; aim(d.gates[0], 'Start'); G.route = null; routeAge = 9; G.rec = []; splits = []; recT = 0; }
  function start(id) {
    const q = list.find(q => q.id === id); if (!q || q.kind === 'collection') return false; if (G.active) abandon(true);
    act.id = q.id; act.kind = q.kind; act.title = q.title; act.text = q.text; act.quest = q; act.limit = q.limit; act.left = q.limit; act.best = q.best; act.gates = q.kind === 'trial' ? q.def.gates.length - 1 : 0; act.gate = 0; act.dist = 0;
    G.active = act; tell('start', q);
    if (q.kind === 'courier') toPickup(); else { const s = save.trials[q.def.id]; G.ghost = s && Array.isArray(s.ghost) && s.ghost.length > 7 ? s.ghost : null; lineUp(); }
    return true;
  }
  function stop() { coolId = act.id; cool = 6; G.active = null; G.route = null; G.ghost = null; }
  function abandon(quiet) { if (!G.active) return; const q = act.quest; stop(); if (!quiet) say(`${q.title}: maybe later`, q.icon, 2500); tell('cancel', q); }
  function deliver() {
    const q = act.quest, d = q.def, t = act.time, stars = t <= q.limit ? 3 : t <= q.limit * 1.4 ? 2 : 1, first = !q.done; q.done = true; q.stars = Math.max(q.stars, stars); q.best = q.best ? Math.min(q.best, t) : t; save.runs[q.id] = { stars: q.stars, best: +q.best.toFixed(2) }; write();
    sound('success', d.to); say(`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${stars === 3 ? d.done : d.late}`, d.icon, 6500); stop(); tell('done', q); if (first) count();
  }
  const count = () => { const n = list.filter(q => q.kind === 'courier' && q.done).length; if (n === L.couriers.length) say('All twelve deliveries done. Villmools merci!', 'star', 7000); };
  function finish(p) {
    const q = act.quest, d = q.def, t = act.time, rec = !q.best || t < q.best, stars = t <= q.limit ? 3 : t <= q.silver ? 2 : 1; record(p);
    if (rec) { q.best = t; save.trials[d.id] = { stars: Math.max(stars, q.stars), best: +t.toFixed(2), splits: splits.map(s => +s.toFixed(2)), ghost: G.rec }; } q.done = true; q.stars = Math.max(q.stars, stars); if (save.trials[d.id]) save.trials[d.id].stars = q.stars; write();
    sound('success', p); say(`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${fmt(t)}.${Math.floor(t * 10 % 10)} ${rec ? 'New best! Your ghost will race you next time.' : `Best stays ${fmt(q.best)}.${Math.floor(q.best * 10 % 10)}`}`, 'flag', 6500); stop(); tell('done', q);
  }
  // Ghost samples: five a second, whole numbers (dm and centirad) to keep the save small.
  const record = p => { G.rec.push(Math.round(act.time * 100), Math.round(p.x * 10), Math.round(p.y * 10), Math.round(p.z * 10), Math.round(p.yaw * 100)); };
  const close = (t, p, r) => { const dx = t.x - p.x, dz = t.z - p.z; return dx * dx + dz * dz < r * r && Math.abs(t.y - p.y) < 5; };
  /** One tick. p = {x,y,z,yaw,speed,riding}. */
  function step(dt, p) {
    cool -= dt; const jump = last && Math.hypot(p.x - last.x, p.z - last.z) > 25 + p.speed * dt * 2; (last ??= {}).x = p.x; last.z = p.z;
    if (G.active && (jump || !p.riding)) { if (act.phase === 'race') { sound('fail'); say('Off the course. Back to the start line!', 'flag', 3000); lineUp(); } else if (act.phase === 'deliver') { say(`No ${p.riding ? 'shortcuts' : 'flying'} with ${act.quest.def.item}. The delivery starts again at ${act.quest.def.from.name}.`, act.quest.icon, 4500); toPickup(); } }
    if (!p.riding) { G.near = null; G.dwell = 0; if (G.active) act.dist = Math.hypot(act.target.x - p.x, act.target.y - p.y, act.target.z - p.z); return; }
    for (const l of lions) if (!haveLion.has(l.id) && close(l, p, 2.6)) { haveLion.add(l.id); save.lions.push(l.id); write(); emit('collect', { kind: 'lion', id: l.id, n: haveLion.size, total: lions.length }); sound('pickup', l); say(haveLion.size === lions.length ? 'All thirty lions found. Mir wëlle bleiwe wat mir sinn!' : `Golden lion ${haveLion.size} of ${lions.length}: ${l.hint}`, 'lion', 4200, 'find'); }
    for (const c of cards) if (!haveCard.has(c.id) && close(c, p, 6)) { haveCard.add(c.id); save.cards.push(c.id); write(); G.fresh = c; emit('collect', { kind: 'postcard', id: c.id, n: haveCard.size, total: cards.length }); sound('pickup', c, .8); }
    if (!G.active) { // pull up in a ring and stay a moment to take the job
      let n = null; for (const q of list) if (q.kind !== 'collection' && close(q, p, PICK) && !(cool > 0 && q.id === coolId)) n = q;
      if (n !== G.near) { G.near = n; G.dwell = 0; if (n) say(`${n.title}: stop here to ${n.kind === 'trial' ? 'race' : 'take the job'}`, n.icon, 3000); }
      if (n) { G.dwell = p.speed < 1.6 ? G.dwell + dt / DWELL : 0; if (G.dwell >= 1) { G.near = null; G.dwell = 0; start(n.id); } }
      if (!G.active) return;
    }
    act.dist = Math.hypot(act.target.x - p.x, act.target.y - p.y, act.target.z - p.z);
    if (act.phase === 'pickup') { if (close(act.target, p, PICK)) toDeliver(); }
    else if (act.phase === 'deliver') {
      act.time += dt; act.left = act.limit - act.time; if (!act.late && act.left < 0) { act.late = true; sound('fail', null, .5); say('A little late now. Keep going, they are still waiting.', act.quest.icon); }
      if (close(act.target, p, PICK)) return deliver();
    } else {
      const d = act.quest.def, g = d.gates;
      if (act.phase === 'line-up') { if (close(g[0], p, 4.5)) act.ready = true; if (act.objective[0] === 'G' && act.ready) { act.objective = 'Roll when you are ready'; sound('click'); } if (act.ready && !close(g[0], p, 4.5)) { act.ready = false; const s = Math.sin(g[0].yaw), c = Math.cos(g[0].yaw); if ((p.x - g[0].x) * s + (p.z - g[0].z) * c > 0) { act.phase = 'race'; act.gate = 1; act.objective = 'Through the gates!'; aim(g[1], 'Gate 1'); G.route = d.route; sound('whoosh'); record(p); tell('progress', act.quest); } else act.objective = 'Go to the start line'; } }
      else {
        act.time += dt; act.left = act.limit - act.time; recT += dt; if (recT >= .2) { recT -= .2; if (G.rec.length < 15000) record(p); }
        const t = g[act.gate]; if (close(t, p, t.w / 2 + 1.5)) { splits.push(act.time); const b = save.trials[d.id]?.splits?.[act.gate - 1]; act.delta = b ? act.time - b : 0; if (act.gate === g.length - 1) return finish(p); act.gate++; aim(g[act.gate], act.gate === g.length - 1 ? 'Finish' : `Gate ${act.gate}`); sound('click', t); tell('progress', act.quest); }
      }
    }
    if (act.phase !== 'race') { // guide line: find the way again when the rider leaves it
      routeAge += dt; if (G.route) project(G.route, p.x, p.y, p.z, pr); if (routeAge > 2.5 && (!G.route || pr.d > 28)) { routeAge = 0; G.route = routeFrom(p, act.target); }
    }
  }
  /** Ghost position at race time t. */
  function ghostAt(t, out) { const g = G.ghost; if (!g) return null; let i = Math.min(g.length / 5 - 2, Math.max(0, Math.floor(t * 5) - 2)); while (i > 0 && g[i * 5] > t * 100) i--; while (i < g.length / 5 - 2 && g[i * 5 + 5] < t * 100) i++; const a = i * 5, b = a + 5, k = clamp((t * 100 - g[a]) / (g[b] - g[a] || 1), 0, 1), dy = Math.atan2(Math.sin((g[b + 4] - g[a + 4]) / 100), Math.cos((g[b + 4] - g[a + 4]) / 100)); out.x = (g[a + 1] + (g[b + 1] - g[a + 1]) * k) / 10; out.y = (g[a + 2] + (g[b + 2] - g[a + 2]) * k) / 10; out.z = (g[a + 3] + (g[b + 3] - g[a + 3]) * k) / 10; out.yaw = g[a + 4] / 100 + dy * k; return out; }
  return Object.assign(G, { start, abandon: () => abandon(false), step, ghostAt });
}
