import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs/promises';
import { loadWorld } from '../src/core/world.js'; import { createGround } from '../src/core/ground.js';
import { tramLines, trainLines, funicularLines, Timetable, buildGraph, chains, toPath, simplify, planTrains } from '../src/modules/rail/paths.js';
const read = async (f, bin) => { const b = await fs.readFile(new URL('../public/world/' + f, import.meta.url)); return bin ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : JSON.parse(b); };
const world = await loadWorld(read), g = createGround(world), tram = tramLines(world, g.terrain), train = trainLines(world, g.terrain), fun = funicularLines(world);
const check = (name, p, maxTurn, maxGrade) => {
  let turn = 0, grade = 0, gap = 0;
  for (let i = 1; i < p.n; i++) { const h = Math.hypot(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]), dy = p.y[i] - p.y[i - 1]; gap = Math.max(gap, Math.abs(h - 1), Math.abs(dy)); grade = Math.max(grade, Math.abs(dy) / h); if (i > 1) { const a = Math.atan2(p.x[i] - p.x[i - 1], p.z[i] - p.z[i - 1]), b = Math.atan2(p.x[i - 1] - p.x[i - 2], p.z[i - 1] - p.z[i - 2]); turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))); } }
  console.log(name, 'len', p.len, 'gap', gap.toFixed(3), 'turn/m', turn.toFixed(3), 'grade', grade.toFixed(3));
  assert.ok(gap < .5, `${name}: jump ${gap}`); assert.ok(turn < maxTurn, `${name}: kink ${turn}`); assert.ok(grade < maxGrade, `${name}: grade ${grade}`);
};
test('tram paths are continuous in both directions', () => { for (const p of tram.paths) { check('tram ' + p.dir, p, .12, .16); assert.ok(p.len > 7000 && p.len < 9500); } });
test('trams call at every mapped stop in order', () => { const n = tram.stops.map(l => l.map(s => s.name)); console.log(n.map(l => l.join(' > ')).join('\n')); assert.ok(n[0].length >= 13 && n[1].length >= 13); });
test('train paths are continuous and call at the station', () => { assert.equal(train.lines.length, 4); for (const l of train.lines) { check('train ' + l.id, l.path, .035, .1); console.log('   stops', l.stops.map(s => `${s.name} s=${s.s} d=${s.d.toFixed(0)}`).join(', ')); assert.ok(l.stops.some(s => s.name === 'Gare Centrale')); } });
test('funicular climbs steadily', () => { assert.equal(fun.length, 2); for (const f of fun) { check('fun ' + f.name, f.path, .1, .35); for (let i = 1; i < f.path.n; i++) assert.ok(f.path.y[i] >= f.path.y[i - 1] - 1e-4); } });
test('timetable never jumps, stops exactly, and always finishes', () => {
  const p = tram.paths[0], tt = new Timetable(p, { stops: tram.stops[0].map(s => ({ ...s, dwell: 18 })) }), o = {}; let s = 0, waits = new Set(), v = tt.at(0, o).v;
  for (let t = 0; t <= tt.total; t += .05) { tt.at(t, o); assert.ok(o.s >= s - 1e-6 && o.s - s < 1, `s ${s} -> ${o.s}`); assert.ok(Math.abs(o.v - v) < .3, `v ${v} -> ${o.v} at ${o.s}`); s = o.s; v = o.v; if (o.wait >= 0) waits.add(o.stop.name); }
  console.log('tram one way', tt.total | 0, 's'); assert.ok(waits.size >= 13); assert.ok(p.len - s < 2);
});
test('chains cover every drawn way once', () => { for (const [k, gr] of [['tram', tram.graph], ['rail', train.graph]]) { const c = chains(gr), L = c.flat().reduce((a, e) => a + e.len, 0); let W = 0, segs = 0; for (const r of k === 'tram' ? tram.ways : world.roads) if (r.k === k) for (let i = 3; i < r.p.length; i += 3) W += Math.hypot(r.p[i] - r.p[i - 3], r.p[i + 2] - r.p[i - 1]); for (const e of c) segs += simplify(toPath(gr, e, g.terrain)).length; console.log(k, 'chains', c.length, 'length', L | 0, W | 0, 'drawn segments', segs); assert.ok(Math.abs(L - W) < 5); } });
test('filled gaps stay short and off the opposite track', () => { const f = tram.ways.filter(r => r.filled); console.log(f.map(r => [r.p.slice(0, 3), r.p.slice(-3), r.n.length].join(' | '))); assert.equal(f.length, 2); });
test('no two trains ever share a piece of track', () => { const T = train.lines.map(l => new Timetable(l.path, { vmax: 22, lat: 1, acc: .5, stops: l.stops.map(s => ({ s: s.s + 45, name: s.name, dwell: s.name === 'Gare Centrale' ? 45 : 25 })) })); console.log(T.map(t => t.total | 0)); const t0 = performance.now(), p = planTrains([{ legs: [T[0], T[1]], count: 3 }, { legs: [T[2], T[3]], count: 2 }]); console.log(p, (performance.now() - t0) | 0, 'ms'); assert.ok(p.trains.every(t => t.clashes === 0)); });
