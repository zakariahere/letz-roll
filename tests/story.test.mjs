// The story's rules and script: pure, so they run under node --test without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST, CHAPTERS, PEOPLE, PARTY, EARLY, LATER, HOME, SHOUTS } from '../src/modules/story/script.js';
import { createStory, load, record, tally, letter, fill, chapterOf, KEY, VERSION } from '../src/modules/story/logic.js';

const NEEDS = ['courier', 'lions', 'tram', 'wheel', 'river', 'leap', 'melusina'];
const facts = () => ({ courier: 0, lions: 0, lionsTotal: 30, tram: 0, wheel: 0, river: 0, leap: 0, melusina: 0, postcards: 0, jobs: 0, trials: 0, lifts: 0, best: 0 });
const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
function game(st = store()) { const log = [], G = createStory(load(st), s => st.setItem(KEY, JSON.stringify(s)), (type, d) => log.push({ type, ...d })); return { G, S: G.state, log, st }; }
/** Play one chapter the way the game does: stop beside the person, hear them out, do the thing. */
function play(G, F) { const c = G.chapter, t = G.talk(c.who, F); assert.equal(t.kind === 'intro' || t.kind === 'after', true); t.then(); if (t.kind === 'after') { const u = G.talk(c.who, F); assert.equal(u.kind, 'intro'); u.then(); } if (c.need) { assert.equal(G.state.phase, 'task'); assert.equal(G.step(F), false); F[c.need] += c.n; assert.equal(G.step(F), true); } return c; }

test('the script holds together: people, places and chapters', () => {
  assert.ok(CHAPTERS.length >= 6 && CHAPTERS.length <= 9); assert.equal(new Set(CHAPTERS.map(c => c.id)).size, CHAPTERS.length); assert.equal(CHAPTERS[0].need, undefined, 'the first chapter is only a hello'); assert.equal(CHAPTERS.at(-1).id, 'finale');
  for (const c of CHAPTERS) { assert.ok(CAST[c.who] && !CAST[c.who].nobody, c.id); assert.ok(c.title && c.go && c.stamp && c.past && c.intro.length >= 3, c.id); if (c.need) { assert.ok(NEEDS.includes(c.need), c.need); assert.ok(c.n >= 1 && c.task && c.wait?.length, c.id); } assert.ok(!(c.after && c.next), 'a chapter ends with the fox or with a toast, not both'); }
  for (const id of PEOPLE) { const p = CAST[id]; assert.ok(p.name && p.role && p.about && p.hint && p.where, id); if (p.nobody) continue; assert.equal(p.at.length, 2); assert.ok(Math.abs(p.at[0]) < 2400 && Math.abs(p.at[1]) < 2400, 'inside the 4.8 km map'); assert.ok(EARLY[id]?.length && LATER[id]?.length && HOME[id]?.length, id); assert.ok(id === 'renert' || p.look, id); }
  assert.deepEqual([...PARTY.order].sort(), PEOPLE.filter(id => !CAST[id].nobody).sort()); assert.ok(NEEDS.every(n => CHAPTERS.some(c => c.need === n)), 'every toy is used once'); assert.ok(SHOUTS.includes('Moien!'));
});
test('lines are short enough for the dialogue box and never empty', () => {
  const all = []; for (const c of CHAPTERS) for (const l of [...c.intro, ...(c.wait ?? []), ...(c.after ?? [])]) { if (Array.isArray(l)) assert.ok(CAST[l[0]], l[0]); all.push(Array.isArray(l) ? l[1] : l); }
  for (const k of [EARLY, LATER, HOME]) for (const id in k) all.push(...k[id]); for (const t of all) { assert.ok(t.length >= 4 && t.length <= 190, `${t.length}: ${t}`); assert.ok(!/\s\s|—/.test(t), t); }
  for (const c of CHAPTERS) { assert.ok(c.go.length <= 70, c.go); if (c.task) assert.ok(c.task.length <= 150, c.task); }
});
test('the whole evening, start to finish', () => {
  const { G, S, log } = game(), F = facts(); assert.equal(G.chapter, null); assert.equal(G.begin('15:12'), true); assert.equal(G.begin('16:00'), false); assert.equal(S.began, '15:12');
  for (let i = 0; i < CHAPTERS.length; i++) { const c = play(G, F); assert.equal(c, CHAPTERS[i]); assert.equal(S.ch, i + 1); assert.ok(S.done.includes(c.id)); }
  assert.equal(G.chapter, null); assert.deepEqual(log.filter(e => e.type === 'chapter').map(e => e.id), CHAPTERS.map(c => c.id)); assert.equal(log.filter(e => e.type === 'finale').length, 1); assert.equal(log.at(-1).type, 'finale');
  assert.deepEqual(log.filter(e => e.type === 'meet').map(e => e.id).sort(), PEOPLE.filter(p => !CAST[p].nobody).sort()); assert.equal(G.meet('melusina'), true); assert.equal(G.meet('melusina'), false); assert.equal(S.met.length, PEOPLE.length);
  assert.equal(G.finish(), true); assert.equal(G.finish(), false); assert.equal(S.ended, true); assert.equal(log.at(-1).type, 'end'); assert.equal(G.step(F), false); assert.equal(G.skip(F), false);
});
test('what people say depends on where the evening is', () => {
  const { G, S } = game(), F = facts(); G.begin(); assert.equal(G.talk('maisy', F).kind, 'early'); assert.equal(S.met.length, 0, 'a hello in passing is not a meeting');
  play(G, F); const t = G.talk('maisy', F); assert.equal(t.kind, 'intro'); assert.equal(t.lines[0].who, 'maisy'); t.then(); assert.equal(G.talk('maisy', F).kind, 'wait'); assert.equal(G.talk('gast', F).kind, 'early');
  F.courier = 1; G.step(F); const l = G.talk('maisy', F, record(S, F)); assert.equal(l.kind, 'later'); assert.equal(l.lines.length, 1); assert.ok(!/[{}]/.test(l.lines[0].text));
  play(G, F); assert.equal(S.after, 'lions'); const a = G.talk('renert', F); assert.equal(a.kind, 'after'); assert.deepEqual(a.lines.map(x => x.text), CHAPTERS[2].after); a.then(); assert.equal(S.after, null); assert.equal(G.talk('renert', F, record(S, F)).kind, 'later');
  assert.ok(new Set(CHAPTERS.at(-1).intro.filter(Array.isArray).map(x => x[0])).size >= 5, 'everyone speaks at the end');
});
test('only what you do after being asked counts', () => {
  const { G, S } = game(), F = facts(); G.begin(); F.courier = 3; F.lions = 29; play(G, F); G.talk('maisy', F).then(); assert.equal(S.base, 3); assert.deepEqual(G.progress(F), { n: 0, of: 1 }); F.courier = 4; assert.equal(G.step(F), true);
  G.talk('renert', F).then(); assert.deepEqual(G.progress(F), { n: 0, of: 1 }, 'one lion left in town, so one is enough'); F.lions = 30; assert.equal(G.step(F), true);
});
test('a reload picks the evening up where it was', () => {
  const a = game(), F = facts(); a.G.begin('15:12'); play(a.G, F); play(a.G, F); a.G.talk('renert', F).then(); a.G.talk('renert', F).then(); a.G.add('m', 4321); a.G.add('tram', 2); a.G.keep(); assert.equal(a.S.phase, 'task');
  const b = game(a.st); assert.deepEqual(b.S, a.S); assert.equal(b.G.chapter.id, 'lions'); F.lions += 2; assert.equal(b.G.step(F), true); assert.equal(b.G.chapter.id, 'tram');
  const bad = store(); bad.setItem(KEY, '{nope'); assert.equal(load(bad).on, false); bad.setItem(KEY, JSON.stringify({ ...a.S, v: VERSION + 1 })); assert.equal(load(bad).on, false);
  bad.setItem(KEY, JSON.stringify({ v: VERSION, on: true, ch: 99, phase: 'task', met: ['nobody', 'gast'], done: ['x', 'moien'], n: { m: 'far', tram: -2 }, after: 'zz' })); const s = load(bad); assert.equal(s.ch, CHAPTERS.length); assert.equal(s.phase, 'go'); assert.deepEqual(s.met, ['gast']); assert.deepEqual(s.done, ['moien']); assert.equal(s.n.m, 0); assert.equal(s.n.tram, 0); assert.equal(s.after, null);
  assert.equal(load(null).on, false); assert.equal(load({ getItem() { throw new Error('blocked'); } }).on, false);
});
test('the story can be skipped, put away and started again', () => {
  const { G, S, log } = game(), F = facts(); G.begin(); assert.equal(G.skip(F), true); assert.equal(S.ch, 1, 'a chapter with no task is skipped whole'); assert.equal(G.skip(F), true); assert.equal(S.phase, 'task'); assert.ok(S.met.includes('maisy')); assert.equal(G.skip(F), true); assert.equal(S.ch, 2);
  G.setOff(true); assert.equal(G.talk('renert', F).kind !== 'intro', true); G.setOff(false); G.talk('renert', F).then(); G.setOff(true); F.lions = 5; assert.equal(G.step(F), false, 'put away: nothing moves on'); G.setOff(false); assert.equal(G.step(F), true);
  G.add('m', 1500); G.add('secs', 90); G.add('nonsense', 5); G.reset(); assert.equal(S.on, false); assert.equal(S.ch, 0); assert.deepEqual(S.met, []); assert.equal(S.n.m, 1500); assert.equal(S.n.secs, 90); assert.equal(S.n.nonsense, undefined); assert.equal(log.at(-1).type, 'reset'); assert.equal(G.begin(), true);
});
test('the letter home and the numbers', () => {
  assert.equal(fill('I found {lions} lions', { lions: 3 }), 'I found 3 lions'); assert.equal(fill('I found {lions} lions', { lions: 0 }), null); assert.equal(fill('I found {lions} lions', {}), null); assert.equal(fill('Moien!', {}), 'Moien!');
  const { G, S } = game(), F = facts(); assert.deepEqual(tally(record(S, F)), []); let L = letter(S, record(S, F)); assert.equal(L[0], 'Dear all,'); assert.equal(L.length, 3);
  G.begin('15:12'); for (let i = 0; i < 4; i++) play(G, F); G.add('m', 12340); G.add('tram', 1); G.add('riverM', 648); F.postcards = 1; const r = record(S, F); assert.equal(r.km, 12.3); assert.equal(r.river, 650); assert.equal(r.chapters, 4);
  const T = tally(r); assert.ok(T.every(([v, l]) => v && l && !/^0\b/.test(v))); assert.deepEqual(T[0], ['12.3 km', 'in the saddle']); assert.ok(T.some(([v, l]) => v === '1' && l === 'postcard')); assert.ok(T.some(([v, l]) => v === '2 of 30' && l === 'golden lions'));
  L = letter(S, r); assert.ok(L[1].includes('15:12')); assert.equal(L.length, 1 + 4 + 2); assert.ok(L.at(-2).startsWith('For the record: 12.3 km in the saddle')); for (; G.chapter;) play(G, F); G.finish(); L = letter(S, record(S, F)); assert.ok(L.some(p => p.includes('Mir wëlle bleiwe wat mir sinn'))); assert.ok(L.at(-1).startsWith('Äddi'));
  assert.equal(chapterOf('gast').id, 'tram'); assert.equal(chapterOf('renert').id, 'moien'); assert.equal(chapterOf('melusina'), null);
});
