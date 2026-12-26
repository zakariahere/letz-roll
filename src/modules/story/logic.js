// The story's rules: which chapter you are in, what counts as done, what people say to you now, and the letter home. Pure: no three.js, no DOM.
import { CAST, CHAPTERS, EARLY, LATER, HOME, PEOPLE } from './script.js';

export const KEY = 'lr.story', VERSION = 1;
const fresh = () => ({ v: VERSION, on: false, ch: 0, phase: 'go', base: 0, met: [], done: [], after: null, off: false, ended: false, began: '', said: 0, n: { m: 0, tram: 0, wheel: 0, river: 0, riverM: 0, leap: 0, secs: 0 } });
const num = v => Number.isFinite(+v) && +v > 0 ? +v : 0;
/** Read a save. Anything broken or from another version starts again. */
export function load(store, key = KEY) {
  const S = fresh(); let o = null; try { o = JSON.parse(store?.getItem(key) ?? 'null'); } catch { /* a broken save starts again */ }
  if (!o || o.v !== VERSION) return S; const ids = new Set(CHAPTERS.map(c => c.id));
  S.on = !!o.on; S.done = Array.isArray(o.done) ? CHAPTERS.map(c => c.id).filter(id => o.done.includes(id)) : []; S.ch = Math.min(CHAPTERS.length, Math.max(0, Math.floor(num(o.ch)))); S.phase = o.phase === 'task' && CHAPTERS[S.ch]?.need ? 'task' : 'go'; S.base = num(o.base);
  S.met = Array.isArray(o.met) ? PEOPLE.filter(p => o.met.includes(p)) : []; S.after = ids.has(o.after) ? o.after : null; S.off = !!o.off; S.ended = !!o.ended && S.ch >= CHAPTERS.length; S.began = typeof o.began === 'string' ? o.began.slice(0, 5) : ''; S.said = num(o.said);
  for (const k in S.n) S.n[k] = num(o.n?.[k]); return S;
}
/** The chapter that first sends you to this person. */
export const chapterOf = id => CHAPTERS.find(c => c.who === id) ?? null;
/** Fill `{key}` from a record. Returns null when a number it needs is missing or zero, so that line is skipped. */
export function fill(text, rec = {}) { let ok = true; const s = text.replace(/\{(\w+)\}/g, (_, k) => { const v = rec[k]; if (!v) ok = false; return v; }); return ok ? s : null; }
const line = (who, t) => Array.isArray(t) ? { who: t[0], text: t[1] } : { who, text: t };

/** saved: from load(). save(state) is called after every change. emit(type, data): 'start' | 'meet' | 'task' | 'chapter' | 'finale' | 'end' | 'reset'. */
export function createStory(saved = fresh(), save = () => {}, emit = () => {}) {
  const S = saved, keep = () => save(S);
  const cur = () => (S.on && S.ch < CHAPTERS.length ? CHAPTERS[S.ch] : null);
  const meet = id => { if (!CAST[id] || S.met.includes(id)) return false; S.met.push(id); emit('meet', { id, name: CAST[id].name }); return true; };
  /** How far the task of chapter c has come: {n, of}. */
  function progress(c, F) { if (!c?.need) return { n: 0, of: 0 }; let of = c.n; if (c.need === 'lions' && F.lionsTotal) of = Math.max(0, Math.min(of, F.lionsTotal - S.base)); return { n: Math.max(0, Math.min(of, num(F[c.need]) - S.base)), of }; }
  function complete() {
    const c = cur(); if (!c) return; if (!S.done.includes(c.id)) S.done.push(c.id); S.after = c.after ? c.id : null; S.ch++; S.phase = 'go'; S.base = 0;
    emit('chapter', { id: c.id, title: c.title, index: S.ch, of: CHAPTERS.length, who: c.who, sign: c.sign ?? '', next: c.next ?? '' }); if (S.ch >= CHAPTERS.length) emit('finale', { id: c.id, title: c.title }); keep();
  }
  function startTask(F) { const c = cur(); S.phase = 'task'; S.base = num(F[c.need]); emit('task', { id: c.id, title: c.title, text: c.task }); keep(); }
  return {
    state: S, chapters: CHAPTERS, get chapter() { return cur(); }, progress: F => progress(cur(), F),
    /** The first ride: the fox comes to find you. time is the clock as text. */
    begin(time = '') { if (S.on) return false; S.on = true; S.began = time; emit('start', {}); keep(); return true; },
    /** Every so often with the latest counts. Closes the task when it is done. */
    step(F) { const c = cur(); if (!c || S.off || S.phase !== 'task') return false; const p = progress(c, F); if (p.n < p.of) return false; complete(); return true; },
    /** What `id` says when you stop beside them now: {lines: [{who, text}], then} where `then()` must be called when the last line was read. */
    talk(id, F = {}, rec = {}) {
      const c = cur(), mine = chapterOf(id), L = t => t.map(x => line(id, x)), done = () => { meet(id); keep(); };
      if (c && !S.off && c.who === id && S.phase === 'go' && !(id === 'renert' && S.after)) return { kind: 'intro', chapter: c, lines: L(c.intro), then() { meet(id); if (c.need) startTask(F); else complete(); } };
      if (id === 'renert' && S.after && !S.off) { const a = CHAPTERS.find(x => x.id === S.after); return { kind: 'after', chapter: a, lines: L(a.after), then() { S.after = null; done(); } }; }
      if (c && !S.off && c.who === id && S.phase === 'task') return { kind: 'wait', chapter: c, lines: L(c.wait ?? [c.task]), then: done };
      const known = S.met.includes(id) && (id === 'renert' ? S.done.includes('moien') : mine && S.done.includes(mine.id));
      if (!known) return { kind: 'early', lines: L(EARLY[id] ?? ['Moien!']), then() {} };
      const pool = (S.ended ? [...HOME[id], ...LATER[id]] : LATER[id]).map(t => fill(t, rec)).filter(Boolean), t = pool[S.said++ % pool.length] ?? 'Moien!'; return { kind: 'later', lines: L([t]), then: keep };
    },
    /** Step over whatever is in the way: the walk to someone, or their task. */
    skip(F = {}) { const c = cur(); if (!c) return false; if (S.phase === 'task' || !c.need) { meet(c.who); complete(); } else { meet(c.who); startTask(F); } return true; },
    /** Melusina has no lines; seeing her is the meeting. */
    meet(id) { const m = meet(id); if (m) keep(); return m; },
    /** The party is over: the city is yours. */
    finish() { if (S.ended) return false; S.ended = true; emit('end', {}); keep(); return true; },
    setOff(off) { S.off = !!off; keep(); },
    reset() { Object.assign(S, fresh(), { n: { ...fresh().n, m: S.n.m, secs: S.n.secs } }); emit('reset', {}); keep(); },
    /** Count something the story keeps itself: tram stops, wheel turns, metres of river, jumps, metres ridden. */
    add(k, v = 1) { if (k in S.n) S.n[k] += v; },
    keep,
  };
}

/** Your record so far, from the story's own counts and the other modules' (F). Everything is a plain number or text. */
export function record(S, F = {}) {
  return { km: Math.round(S.n.m / 100) / 10, lions: num(F.lions), lionsTotal: num(F.lionsTotal), postcards: num(F.postcards), pancakes: num(F.courier), jobs: num(F.jobs), trials: num(F.trials), tram: S.n.tram, wheel: S.n.wheel, river: Math.round(S.n.riverM / 10) * 10, leap: S.n.leap, lifts: num(F.lifts), best: num(F.best), melusina: num(F.melusina), met: S.met.length, people: PEOPLE.length, chapters: S.done.length, of: CHAPTERS.length, minutes: Math.round(S.n.secs / 60), began: S.began };
}
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/** The numbers as short phrases, only those above zero: used by the letter and the credits. */
export function tally(r) {
  const out = []; if (r.km >= .1) out.push([`${r.km.toFixed(1)} km`, 'in the saddle']); if (r.met) out.push([`${r.met} of ${r.people}`, 'new friends']); if (r.lions) out.push([`${r.lions} of ${r.lionsTotal || 30}`, 'golden lions']); if (r.pancakes) out.push([String(r.pancakes), r.pancakes === 1 ? 'order of Kichelcher delivered' : 'orders of Kichelcher delivered']);
  if (r.jobs) out.push([String(r.jobs), r.jobs === 1 ? 'courier job' : 'courier jobs']); if (r.postcards) out.push([String(r.postcards), r.postcards === 1 ? 'postcard' : 'postcards']); if (r.trials) out.push([String(r.trials), r.trials === 1 ? 'time trial' : 'time trials']); if (r.tram) out.push([String(r.tram), r.tram === 1 ? 'tram stop, fare 0,00 €' : 'tram stops, fare 0,00 €']);
  if (r.lifts) out.push([String(r.lifts), r.lifts === 1 ? 'free lift' : 'free lifts']); if (r.wheel) out.push([String(r.wheel), r.wheel === 1 ? 'turn on the Riserad' : 'turns on the Riserad']); if (r.river) out.push([`${r.river} m`, 'of the Alzette by kayak']); if (r.leap) out.push([String(r.leap), r.leap === 1 ? 'jump off the Rout Bréck' : 'jumps off the Rout Bréck']); if (r.best) out.push([Math.round(r.best).toLocaleString('en-GB'), 'points in one stylish line']);
  return out;
}
/** The letter home: paragraphs that grow as the evening does. */
export function letter(S, r) {
  const P = ['Dear all,'], done = CHAPTERS.filter(c => S.done.includes(c.id));
  P.push(`I rolled into Luxembourg City${r.began ? ` at ${r.began}` : ''} on a bike, with nowhere I had to be.${done.length ? ' ' + done[0].past : ' So far I have mostly looked at things. There is a lot to look at.'}`);
  for (const c of done.slice(1)) P.push(c.past + (c.id === 'finale' ? ' Mir wëlle bleiwe wat mir sinn, they say here: we want to stay what we are. For one evening I was one of them.' : ''));
  const t = tally(r); if (t.length) P.push('For the record: ' + t.map(x => x.join(' ')).join(', ') + '.');
  P.push(S.ended ? 'Äddi for now. I may stay a little longer than I planned.' : done.length ? 'More soon. The fox says the evening is not over.' : 'More soon.'); return P;
}
export { plural };
