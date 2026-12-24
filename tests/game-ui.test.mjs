import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js'; import { createCollider } from '../src/core/collide.js';
import { createPlaces, createWhere, fold, readLast } from '../src/modules/hud/logic.js'; import { CSS } from '../src/modules/hud/style.js'; import { createGame, layout } from '../src/modules/quests/logic.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), w = createWhere(world, g);
test('search finds streets, quarters and accents', () => {
  const P = createPlaces(world, new Set()), find = (q, k) => P.filter(p => p.kind === k && fold(p.name).includes(fold(q))); assert.ok(find('grand-rue', 'street').length); assert.ok(find('HOLLERICH', 'quarter').length); assert.ok(find('petrusse', 'street').length); assert.equal(fold(' d’Éich'), "d'eich");
  assert.equal(new Set(P.map(p => p.kind + p.name)).size, P.length); for (const p of P) assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < 2380, p.name); for (const p of P.filter(p => p.kind === 'street')) assert.ok(g.nearestRoad(p.x, p.z, 5), p.name);
});
test('the palace is in the upper town, the river bank below it is not', () => { assert.equal(w.quarter(-760, 538), 'Ville Haute'); assert.equal(w.quarter(-505, 690), 'Grund'); });
test('the west end of the plateau is Kirchberg, the valley below it is Clausen', () => { assert.equal(w.quarter(-110, -430), 'Kirchberg'); assert.equal(w.quarter(-20, 290), 'Clausen'); assert.equal(w.quarter(-744, 154), 'Pfaffenthal'); });
test('a broken or foreign last position is ignored', () => { for (const s of [null, '', '{', '5', '{"x":1}', '{"x":9999,"y":0,"z":0,"yaw":0}', '{"x":null,"y":0,"z":0,"yaw":0}']) assert.equal(readLast(s), null, String(s)); assert.deepEqual(readLast('{"x":1,"y":2,"z":3,"yaw":0.5}'), { x: 1, y: 2, z: 3, yaw: .5, name: '' }); });
test('text colours reach AA, also where a see-through panel lies on white', () => {
  const v = n => CSS.match(new RegExp(`--${n}:(#\\w{6})`))[1], rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lum = c => { const [r, g, b] = c.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }, over = (c, a) => c.map(x => x * a + 255 * (1 - a)), panel = over([17, 31, 48], .9);
  for (const c of ['ink', 'soft', 'brass2']) { assert.ok(ratio(rgb(v(c)), panel) > 4.5, c); assert.ok(ratio(rgb(v(c)), rgb('#132235')) > 4.5, c); } assert.ok(ratio(rgb('#14202f'), rgb(v('brass'))) > 4.5); assert.ok(ratio(rgb('#dbe7fa'), rgb(v('plate'))) > 4.5); assert.ok(ratio(rgb('#7a6a4e'), rgb('#fbf5e6')) > 4.5); assert.ok(ratio(rgb(v('sky')), rgb('#132235')) > 4.5);
});
test('job messages share a tag, so they replace each other, and a fast travel loses the parcel', () => {
  const L = layout(world, g, createCollider(world, g)), log = [], G = createGame(L, { emit: (e, d) => log.push([e, d]), store: { getItem: () => null, setItem() {} }, routeFrom: () => null }), q = L.couriers[0], at = (t, riding = true) => G.step(.05, { x: t.x, y: t.y, z: t.z, yaw: 0, speed: 0, riding });
  G.start(q.id); at(q.from); assert.equal(G.active.phase, 'deliver'); at(q.to); assert.equal(G.active.phase, 'pickup'); assert.match(log.findLast(l => l[0] === 'toast')[1].text, /^No shortcuts/); at(q.from); at(q.from); assert.equal(G.active.phase, 'deliver'); at(q.from, false); assert.match(log.findLast(l => l[0] === 'toast')[1].text, /^No flying/);
  assert.ok(log.filter(l => l[0] === 'toast').every(l => l[1].tag === 'job')); G.abandon(); assert.equal(G.active, null); assert.ok(G.start(q.id)); assert.equal(G.active.time, 0);
  at(L.lions[0]); const i = log.findIndex(l => l[0] === 'collect'); assert.ok(i >= 0 && log.slice(i).some(l => l[0] === 'sound' && l[1].name === 'pickup'), 'the count comes before the sound');
});
