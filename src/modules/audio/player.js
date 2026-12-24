// Plays what the composer writes, a little ahead of time, and the short stingers, which borrow the key of the music.
import { createComposer } from './score.js';
const SAMPLES = { ep: [45, 52, 59, 66, 73, 80], cel: [72, 79, 86], pad: [48, 60, 72], bass: [36] }, LEVEL = { ep: .52, cel: .62, pad: .24, bass: .36, brush: .5, tap: .5, kick: .35 };
const nearest = (list, m) => { let b = list[0]; for (const k of list) if (Math.abs(k - m) < Math.abs(b - m)) b = k; return b; };
export function createPlayer(E, seed) {
  const C = createComposer(seed); let next = 0, bars = 0, info = null, key = 2; const o = {};
  const note = (inst, midi, at, vel, sec, pan, to, wet) => {
    const S = SAMPLES[inst], k = S ? nearest(S, midi) : 0, name = !S ? inst : inst === 'bass' ? 'bass' : inst + k; o.at = at; o.g = vel * LEVEL[inst]; o.rate = S ? 2 ** ((midi - k) / 12) : 1; o.pan = pan; o.to = to; o.wet = wet; o.wetTo = E.send.ui; o.lp = 0; o.attack = 0; o.hold = 0; o.release = .1;
    if (inst === 'pad') { o.attack = Math.min(1.6, sec * .4); o.hold = sec; o.release = 2.4; o.lp = 1100; } else if (inst === 'ep') { o.lp = 900 + 5200 * vel; o.hold = sec + .15; o.release = .55; } else if (inst === 'bass') { o.hold = sec; o.release = .25; } else if (inst === 'brush' || inst === 'tap') o.lp = 6500; return E.play(name, o);
  };
  return {
    get info() { return info; }, get bars() { return bars; },
    /** Call a few times a second. Writes bars until 1.4 s ahead of the clock. */
    tick(want, on) {
      const now = E.ac.currentTime; if (!on || !E.sounds.has('kick')) return; if (next < now + .05) next = now + .25; // first bar, or the page slept
      while (next < now + 1.4) { const b = C.next(want), beat = 60 / b.bpm; key = b.key; for (const e of b.events) note(e.inst, e.midi, next + e.t * beat, e.vel, e.dur * beat, e.pan, E.bus.music, 0); info = { mood: b.mood, section: b.section, bpm: b.bpm }; next += b.beats * beat; bars++; }
    },
    /** Short figures in the current key: pickup (climbs with n), start, progress, success, fail. */
    sting(name, n = 0, g = 1) {
      const t = E.ac.currentTime + .01, deg = i => 72 + key % 12 - (key % 12 > 7 ? 12 : 0) + [0, 2, 4, 7, 9][((i % 5) + 5) % 5] + 12 * Math.floor(i / 5), c = (i, at, v, inst = 'cel', d = 1.2) => note(inst, deg(i), t + at, v * g, d, 0, E.bus.ui, .22);
      if (name === 'pickup') { const k = n % 5; c(k, 0, .5); c(k + 2, .085, .6); }
      else if (name === 'start') { E.duckMusic(.3, 1.6); c(0, 0, .5, 'ep'); c(3, .16, .55, 'ep'); c(5, .32, .6, 'ep', 2); c(5, .32, .35); }
      else if (name === 'progress') { E.duckMusic(.5, .8); c(3, 0, .5); c(5, .11, .55); }
      else if (name === 'success') { E.duckMusic(.2, 2.8); [0, 2, 3, 5, 7].forEach((i, k) => { c(i, k * .105, .55, 'ep', 1.4); c(i + 5, k * .105 + .02, .3); }); for (const i of [0, 2, 3, 5]) c(i, .68, .5, 'ep', 2.6); c(10, .68, .5, 'cel', 2.4); c(-5, .68, .6, 'ep', 2.6); }
      else if (name === 'fail') { E.duckMusic(.3, 1.6); c(-1, 0, .5, 'ep', .5); c(-2, .2, .5, 'ep', .5); c(-5, .42, .55, 'ep', 1.6); }
    },
  };
}
