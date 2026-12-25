// The nightly fireworks over Pont Adolphe, as pure data: when shells go up, where they burst and what they look like. No three.js here.
import { rng } from '../../core/util.js';

/** The show runs from 22:00 to 23:00 game time, which is one minute at the normal clock speed. */
export const SHOW = { from: 22, to: 23 };
export const inShow = time => time >= SHOW.from && time < SHOW.to;
/** 0–1 through the show. */
export const progress = time => (time - SHOW.from) / (SHOW.to - SHOW.from);

// Luxembourg's red, white and light blue first, then the classics.
export const PALETTE = { red: [1, .16, .2], white: [1, .96, .88], blue: [.1, .62, 1], gold: [1, .66, .2], green: [.3, 1, .42], violet: [.72, .38, 1], pink: [1, .42, .72] };
export const KINDS = ['peony', 'ring', 'willow', 'crackle', 'tricolore', 'palm'];
/** The deck of Pont Adolphe, from the Gare side to the upper town. Shells start along it. */
export const DECK = [[-1202, 66, 771], [-1128, 65, 907]];

/** One shell: where it leaves the bridge, where it bursts, how long it climbs, and its look. */
export function shell(R, { finale = false, from = null } = {}) {
  const k = R(), a = from ?? [DECK[0][0] + (DECK[1][0] - DECK[0][0]) * k, DECK[0][1] + 1.5, DECK[0][2] + (DECK[1][2] - DECK[0][2]) * k];
  const rise = 1.5 + R() * .8, high = (finale ? 150 : 110) + R() * 90, side = 34;
  const kind = finale && R() < .35 ? 'tricolore' : KINDS[Math.floor(R() * KINDS.length)], names = Object.keys(PALETTE), color = kind === 'willow' || kind === 'palm' ? 'gold' : kind === 'crackle' ? 'white' : names[Math.floor(R() * names.length)];
  return { from: a, to: [a[0] + (R() - .5) * 2 * side, a[1] + high, a[2] + (R() - .5) * 2 * side], rise, kind, color, size: (finale ? 1.15 : .85) + R() * .4, seed: Math.floor(R() * 1e9) };
}

/** Deals shells as the show clock runs. `step(dt, p)` returns the shells to launch now; p is the progress of the show, 0–1. */
export function createShow(seed = 1839) {
  let R = rng(seed), wait = .4;
  return {
    reset() { R = rng(seed); wait = .4; },
    step(dt, p) {
      const out = [], finale = p > .8; wait -= dt;
      while (wait <= 0) { out.push(shell(R, { finale })); if (finale && R() < .5) out.push(shell(R, { finale })); wait += finale ? .16 + R() * .3 : p < .08 ? .7 + R() * .6 : .3 + R() * .75; }
      return out;
    },
  };
}

/** The sparks of one burst: fills `out` with [vx, vy, vz, life, r, g, b, size, twinkle] rows and returns the number of sparks. */
export function sparks(s, out, max = 400) {
  const R = rng(s.seed), C = PALETTE[s.color] ?? PALETTE.white, k = s.size * 1.4; let n = 0;
  const put = (vx, vy, vz, life, c, size, tw = 0) => { if (n >= max) return; const o = n++ * 9; out[o] = vx; out[o + 1] = vy; out[o + 2] = vz; out[o + 3] = life; out[o + 4] = c[0]; out[o + 5] = c[1]; out[o + 6] = c[2]; out[o + 7] = size; out[o + 8] = tw; };
  const ball = (count, speed, life, col, size, jitter = .12, tw = 0) => { for (let i = 0; i < count; i++) { const u = R() * 2 - 1, a = R() * 6.2832, h = Math.sqrt(1 - u * u), v = speed * (1 - jitter + R() * jitter * 2); put(Math.cos(a) * h * v, u * v, Math.sin(a) * h * v, life * (.75 + R() * .5), typeof col === 'function' ? col(u) : col, size, tw); } };
  if (s.kind === 'peony') { ball(230, 34 * k, 2.1, C, 3.2); ball(60, 15 * k, 1.5, PALETTE.white, 2.2); }
  else if (s.kind === 'ring') { const tx = R() - .5, tz = R() - .5; for (let i = 0; i < 150; i++) { const a = i / 150 * 6.2832, v = 36 * k, x = Math.cos(a) * v, y = Math.sin(a) * v; put(x, y * (1 - Math.abs(tx)) , y * tz * 1.6 + x * tx * .8, 2, C, 3.2); } ball(50, 10 * k, 1.3, PALETTE.white, 2.4); }
  else if (s.kind === 'willow') ball(260, 27 * k, 3.6, PALETTE.gold, 2.6, .25, .35);
  else if (s.kind === 'palm') { for (let b = 0; b < 9; b++) { const a = b / 9 * 6.2832 + R(), up = .5 + R() * .4, v = 40 * k; for (let i = 0; i < 26; i++) { const f = 1 - i * .028; put(Math.cos(a) * v * f * (1 - up * .5), v * up * f, Math.sin(a) * v * f * (1 - up * .5), 2.9 - i * .03, PALETTE.gold, 3 - i * .05, .2); } } }
  else if (s.kind === 'crackle') { ball(120, 30 * k, 1.7, C, 2.6); ball(240, 24 * k, 2.6, PALETTE.white, 2, .5, 1); }
  else { const bands = [PALETTE.red, PALETTE.white, PALETTE.blue]; ball(330, 35 * k, 2.4, u => bands[u > .33 ? 0 : u > -.33 ? 1 : 2], 3.3, .06); } // red on top, like the flag
  return n;
}
