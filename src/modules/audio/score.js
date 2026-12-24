// The soundtrack as data: a small seeded composer that writes one bar at a time. Pure, so it can be tested.
// Chords are [bass, ...voicing] in MIDI numbers; `pent` is the scale the tune may use. All progressions are written for this game.
import { rng } from '../../core/util.js';
export const MOODS = {
  dawn: { bpm: 70, beats: 4, key: 9, pent: [9, 11, 1, 4, 6], lead: 'ep', lo: 69, hi: 83, brush: .35, sparkle: .3, swing: .56, dense: .55,
    A: [[45, 56, 59, 61, 64], [42, 57, 59, 61, 64], [38, 54, 57, 61, 64], [40, 54, 57, 59, 62]], B: [[35, 57, 61, 62, 66], [37, 56, 59, 61, 64], [38, 57, 61, 64, 66], [40, 57, 59, 62, 66]] },
  day: { bpm: 84, beats: 4, key: 2, pent: [2, 4, 6, 9, 11], lead: 'ep', lo: 69, hi: 84, brush: .8, sparkle: 0, swing: .6, dense: .8,
    A: [[38, 54, 57, 61, 64], [35, 57, 61, 62, 66], [43, 54, 57, 59, 62], [33, 55, 59, 62, 64]], B: [[40, 55, 59, 62, 66], [42, 57, 61, 64, 66], [43, 59, 62, 64, 69], [33, 55, 59, 62, 66]] },
  dusk: { bpm: 78, beats: 3, key: 5, pent: [5, 7, 9, 0, 2], lead: 'cel', lo: 74, hi: 89, brush: .45, sparkle: .75, swing: .5, dense: .8,
    A: [[41, 57, 60, 64, 67], [38, 57, 60, 64, 65], [34, 57, 60, 62, 65], [36, 58, 62, 65, 67]], B: [[43, 58, 62, 65, 69], [33, 55, 60, 64, 67], [34, 57, 62, 65, 69], [36, 58, 62, 64, 67]] },
  night: { bpm: 60, beats: 4, key: 10, pent: [10, 0, 2, 5, 7], lead: 'ep', lo: 65, hi: 79, brush: .16, sparkle: .4, swing: .54, dense: .4,
    A: [[43, 58, 62, 65, 69], [39, 55, 58, 62, 65], [34, 57, 60, 62, 65], [33, 55, 60, 65]], B: [[36, 51, 55, 58, 62], [38, 53, 57, 60, 65], [39, 55, 58, 62, 67], [41, 55, 58, 60, 63]] },
};
/** Winter evenings start early: dusk follows the light, not only the clock. */
export function moodFor(time, night = 0) { return time < 5 || time >= 20.5 ? 'night' : time < 9.5 ? 'dawn' : time < 16 && night < .35 ? 'day' : 'dusk'; }
const FORM = ['intro', 'A', 'A', 'B', 'A', 'rest'], RHYTHM = { 4: [[0, 1.5, 2, 3], [.5, 1, 2.5], [0, 2, 2.5, 3], [1, 1.5, 2], [0, 3], [0, .5, 1, 2]], 3: [[0, 1, 2], [0, 2], [0, 1.5, 2], [1, 2], [0, .5, 1, 2], [0]] };
export function createComposer(seed = 1839) {
  const R = rng(seed), pick = a => a[R() * a.length | 0]; let bar = 0, part = 0, mood = null, motif = null, last = 76; const out = [];
  const put = (t, inst, midi, vel, dur, pan = 0) => out.push({ t, inst, midi, vel, dur, pan });
  const newMotif = M => [0, 1].map(() => pick(RHYTHM[M.beats]).filter(() => R() < .55 + M.dense * .45).map(t => [t, pick([-2, -1, -1, 1, 1, 2, 0])]));
  const snap = (m, pcs, lo, hi) => { let b = m, d = 99; for (let k = lo; k <= hi; k++) if (pcs.includes(k % 12) && Math.abs(k - m) < d) { d = Math.abs(k - m); b = k; } return b; };
  const stepIn = (m, s, M) => { let k = snap(m, M.pent, M.lo, M.hi); for (let i = 0; i < Math.abs(s); i++) { let j = k; do j += Math.sign(s); while (!M.pent.includes(j % 12)); if (j < M.lo || j > M.hi) { s = -s; continue; } k = j; } return k; };
  return {
    /** Write the next bar. `want` is the mood the world asks for; it takes effect at the next four-bar line. */
    next(want) {
      out.length = 0; if (bar >= 8) { bar = 0; part = (part + 1) % FORM.length; }
      if (want !== mood && !(bar & 3)) { mood = want; bar = 0; part = part ? 1 : 0; motif = null; }
      const M = MOODS[mood], sec = FORM[part], n = M.beats, c = (sec === 'B' ? M.B : M.A)[(bar >> 1) % 4], first = !(bar & 1), rest = sec === 'rest', [bass, ...ch] = c, sw = t => t % 1 ? Math.floor(t) + M.swing : t;
      if (!motif || (bar === 0 && (sec === 'B' || R() < .5))) motif = newMotif(M);
      if (first) { put(0, 'pad', bass + 12, .5, n * 2, 0); ch.forEach((m, i) => put(0, 'pad', m, .42, n * 2, (i / (ch.length - 1) - .5) * .8)); }
      // comping: a gentle roll, then an answer
      const roll = (t, v, d, gap) => ch.forEach((m, i) => put(t + i * gap, 'ep', m, v * (.85 + R() * .2), d, -.18 + i * .1));
      if (mood === 'night' || rest) { if (first) roll(0, .34, n * 1.6, .12); else if (!rest || R() < .5) [0, 1, 2].forEach(i => put(n / 2 + i * .5, 'ep', ch[(i + 1) % ch.length], .2, 2, -.1)); }
      else if (n === 3) { put(0, 'ep', ch[0], .34, 2.4, -.15); for (const t of [1, 2]) for (const m of ch.slice(1)) put(t, 'ep', m, .19 + (t === 1 ? .04 : 0), .8, .1); }
      else { roll(first ? 0 : sw(.5), .33, 1.7, .025); if (R() < .85) roll(sw(first ? 2.5 : 3), .22, .9, .015); }
      if (!rest && !(sec === 'intro' && bar < 4)) { put(0, 'bass', bass, .7, n === 3 ? 2.6 : 2); if (mood !== 'night' && n === 4) put(sw(first ? 2.5 : 3), 'bass', first ? bass : (bass + 7 > 47 ? bass - 5 : bass + 7), .45, 1); }
      if (!rest && sec !== 'intro' || (sec === 'intro' && bar >= 4)) { const b = M.brush; for (let k = 0; k < n; k++) { const back = n === 4 ? k & 1 : k > 0; put(k, back ? 'tap' : 'brush', 60, b * (back ? .5 : .42) * (.85 + R() * .3), 1, back ? .22 : -.2); if (R() < b * .6) put(sw(k + .5), 'tap', 60, b * .2 * (.7 + R() * .5), 1, .3); } if (b > .5) put(0, 'kick', 60, b * .4, 1); }
      // tune: a two-bar idea, answered, and room to breathe at the end of the line
      if ((sec === 'A' || sec === 'B') && bar % 8 < 7) { const cad = bar === 6, idea = cad ? [[0, 0]] : motif[bar & 1]; idea.forEach(([t, s], i) => { let m = i === 0 && first ? snap(last, ch.map(x => x % 12).filter(x => M.pent.includes(x)), M.lo, M.hi) : stepIn(last, s, M); if (cad) m = snap(last, [M.key, M.pent[3]], M.lo, M.hi); last = m; const nx = idea[i + 1]?.[0] ?? n; put(sw(t), M.lead, m, (M.lead === 'cel' ? .42 : .6) * (.82 + R() * .3), cad ? n * 1.8 : Math.max(.6, nx - t + .35), .12); if (M.lead === 'cel' && i === 0 && first) put(sw(t), 'ep', m - 12, .2, 1.5, -.1); }); last = last > M.hi - 2 ? last - 5 : last < M.lo + 2 ? last + 5 : last; }
      else if (R() < M.sparkle && !first) { const top = snap(84, ch.map(x => x % 12), 80, 90); [0, 1, 2].forEach(i => put(sw(n - 2 + i * .5), 'cel', stepIn(top, -i, { ...M, lo: 72, hi: 91 }), .2 - i * .03, 2, .35 - i * .2)); }
      bar++; return { bpm: M.bpm, beats: n, mood, section: sec, key: M.key, chord: c, events: out };
    },
    get mood() { return mood; },
  };
}
