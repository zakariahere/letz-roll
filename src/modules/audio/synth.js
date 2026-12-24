// Every sound in the game, computed once into sample buffers. Pure maths: runs in a worker, in the page or in Node.
// Loops are written with wrap-around (or an equal-power overlap), so they have no seam. One-shots start and end at zero.
import { rng } from '../../core/util.js';
const TAU = Math.PI * 2, HI = 48000, LO = 24000;
const arr = (sec, sr) => new Float32Array(Math.round(sec * sr));
/** Add a decaying sinusoid at sample i (wraps). bend: relative pitch change per second. */
function ping(b, sr, at, f, amp, decay, { bend = 0, attack = .0008, phase = 0, wrap = true, len = decay * 7 } = {}) {
  const n = b.length, N = Math.min(Math.round(len * sr), wrap ? n : 1e9), k = Math.exp(-1 / (decay * sr)), i0 = Math.round(at * sr), A = Math.max(1, attack * sr); let e = amp, p = phase; const fade = Math.min(N * .2, .01 * sr);
  for (let i = 0; i < N; i++) { let j = i0 + i; if (j >= n) { if (!wrap) return; j %= n; } b[j] += Math.sin(p) * e * (i < A ? i / A : 1) * (i > N - fade ? (N - i) / fade : 1); p += TAU * f * (1 + bend * i / sr) / sr; e *= k; }
}
/** Resonant two-pole filter (band-pass, unit peak gain). */
function reso(sr) { let y1 = 0, y2 = 0, a = 0, b = 0, g = 0; return { set(f, bw) { const r = Math.exp(-Math.PI * bw / sr); a = 2 * r * Math.cos(TAU * f / sr); b = -r * r; g = (1 - r * r) * Math.sin(TAU * f / sr); }, run(x) { const y = g * x + a * y1 + b * y2; y2 = y1; y1 = y; return y; } }; }
/** Burst of filtered noise with a smooth envelope. */
function puff(b, sr, R, at, len, f, bw, amp, { wrap = true, attack = .15, f1 = f } = {}) {
  const N = Math.round(len * sr), q = reso(sr), n = b.length, i0 = Math.round(at * sr), A = N * attack; q.set(f, bw);
  for (let i = 0; i < N; i++) { let j = i0 + i; if (j >= n) { if (!wrap) return; j %= n; } if (f1 !== f && !(i & 31)) q.set(f + (f1 - f) * i / N, bw); const u = i < A ? i / A : (N - i) / (N - A); b[j] += q.run(R() * 2 - 1) * amp * (i < A ? u * u * (3 - 2 * u) : u * u); }
}
const pinkGen = R => { let a = 0, b = 0, c = 0, d = 0; return () => { const w = R() * 2 - 1; a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; d = w * .1848; return a + b + c + d; }; };
/** Pink noise through band-passes: [[hz, width, gain], …] plus `dry`. Filtering happens before the loop overlap, so the seam stays clean. */
const shaped = (R, sr, bands, dry) => { const g = pinkGen(R), q = bands.map(([f, bw, a]) => { const r = reso(sr); r.set(f, bw); return [r, a]; }); return () => { const x = g(); let y = x * dry; for (const [r, a] of q) y += r.run(x) * a; return y; }; };
/** Make a loop of `sec` seconds out of any generator by overlapping its tail with its head. */
function loopOf(gen, sec, sr, over = .5) { const n = Math.round(sec * sr), v = Math.round(over * sr), b = new Float32Array(n), t = new Float32Array(n + v); for (let i = 0; i < n + v; i++) t[i] = gen(i); for (let i = 0; i < n; i++) b[i] = i < v ? t[i] * Math.sin(i / v * Math.PI / 2) + t[n + i] * Math.cos(i / v * Math.PI / 2) : t[i]; return b; }
/** Loops: zero mean and RMS .1. Peaks above `lim` are folded softly. */
function level(chs, rms = .1, lim = .9) { let s = 0, n = 0; for (const b of chs) { let m = 0; for (const v of b) m += v; m /= b.length; for (let i = 0; i < b.length; i++) { b[i] -= m; s += b[i] * b[i]; } n += b.length; } const g = rms / Math.sqrt(s / n || 1); for (const b of chs) for (let i = 0; i < b.length; i++) b[i] = lim * Math.tanh(b[i] * g / lim); return chs; }
/** One-shots: peak p, 1 ms in, 15 ms out. */
function shot(b, sr, p = .7) { let m = 1e-9; for (const v of b) m = Math.max(m, Math.abs(v)); const a = .001 * sr, z = .015 * sr, n = b.length; for (let i = 0; i < n; i++) b[i] *= p / m * Math.min(1, i / a, (n - 1 - i) / z); return b; }

const loop = (sr, make) => ({ sr, loop: true, make: R => { const r = make(R); return level(Array.isArray(r) ? r : [r]); } }), hit = (sr, make, p) => ({ sr, make: R => [shot(make(R), sr, p)] });
const stereo = (sec, sr, over) => R => [pinkGen(R), pinkGen(R)].map(g => loopOf(g, sec, sr, over));

// ---- voices for the small bird and crow phrases
function whistle(b, sr, at, len, f0, f1, amp, { trill = 0, depth = 0, harm = .12, curve = 1 } = {}) { const N = Math.round(len * sr), i0 = Math.round(at * sr); let p = 0; for (let i = 0; i < N && i0 + i < b.length; i++) { const u = i / N, f = f0 + (f1 - f0) * Math.pow(u, curve) + (trill ? Math.sin(TAU * trill * i / sr) * depth : 0); p += TAU * f / sr; const e = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** .8; b[i0 + i] += (Math.sin(p) + harm * Math.sin(2 * p)) * amp * e; } }
function voice(b, sr, R, at, len, f0, f1, formants, amp, { rough = 0, breath = .05 } = {}) { const N = Math.round(len * sr), i0 = Math.round(at * sr), q = formants.map(([f, bw]) => { const r = reso(sr); r.set(f, bw); return r; }); let p = 0, j = 1; for (let i = 0; i < N && i0 + i < b.length; i++) { const u = i / N; p += (f0 + (f1 - f0) * u) * j / sr; if (p >= 1) { p -= 1; j = 1 + (R() - .5) * rough; } const src = 1 - 2 * p + (R() - .5) * breath; let y = 0; formants.forEach((f, k) => { y += q[k].run(src) * f[2]; }); b[i0 + i] += y * amp * Math.sin(Math.PI * u) ** .6; } }

const BIRDS = [ // winter singers: robin, great tit, wren, blue tit, sparrows
  (b, R) => { let t = .02; for (let k = 0; k < 9; k++) { const f = 2600 + R() * 3600, l = .05 + R() * .13; whistle(b, HI, t, l, f, f * (.75 + R() * .5), .3 + R() * .5, { trill: R() < .3 ? 32 : 0, depth: 350 }); t += l + .01 + R() * .07; } },
  (b, R) => { for (let k = 0; k < 4; k++) { whistle(b, HI, .02 + k * .34, .12, 5200, 4900, .6); whistle(b, HI, .16 + k * .34, .15, 3700, 3550, .7); } },
  (b, R) => { let t = .02; for (let s = 0; s < 4; s++) { const f = 3800 + R() * 2600, n = 4 + (R() * 9 | 0), l = .028 + R() * .03; for (let k = 0; k < n; k++, t += l * 1.35) whistle(b, HI, t, l, f, f * (R() < .5 ? .8 : 1.15), .5); t += .03; } },
  (b, R) => { whistle(b, HI, .02, .09, 7200, 6900, .5); whistle(b, HI, .13, .09, 7300, 6900, .5); for (let k = 0; k < 11; k++) whistle(b, HI, .26 + k * .052, .042, 5400, 4500, .55 * (1 - k * .05)); },
  (b, R) => { let t = .02; for (let k = 0; k < 6; k++) { const f = 2900 + R() * 900; whistle(b, HI, t, .07, f, f * 1.35, .5, { harm: .4, curve: .5 }); t += .14 + R() * .16; } },
  (b, R) => { let t = .02; for (let k = 0; k < 7; k++) { const f = 1900 + R() * 1500, l = .11 + R() * .2; whistle(b, HI, t, l, f, f * (.85 + R() * .35), .5, { trill: 7 + R() * 6, depth: 90, harm: .07 }); t += l + .02 + R() * .05; } },
];
const inharm = (b, sr, f, parts, wrap = false) => { for (const [r, a, d] of parts) ping(b, sr, 0, f * r, a, d, { wrap, attack: .0015, len: b.length / sr }); return b; };
/** Tine piano: fundamental plus a pickup-shaped second harmonic and a short bright tine. */
const tine = midi => hit(32000, () => { const sr = 32000, f = 440 * 2 ** ((midi - 69) / 12), d = 1.5 * 2 ** (-(midi - 57) / 26), b = arr(Math.min(4.5, d * 4.2), sr); for (let i = 0; i < b.length; i++) { const t = i / sr, w = TAU * f * t, e = .72 * Math.exp(-t / d) + .28 * Math.exp(-t / (d * .22)), idx = .85 * Math.exp(-t / (d * .3)) + .16; b[i] = Math.sin(w + idx * Math.sin(w)) * e + .17 * Math.sin(w * 7.02) * Math.exp(-t / .07) * Math.min(1, 900 / f) + .05 * Math.sin(w * 2) * Math.exp(-t / d); b[i] *= 1 - Math.exp(-t / .0022); } return b; }, .6);
const celesta = midi => hit(HI, () => { const f = 440 * 2 ** ((midi - 69) / 12), b = arr(2.4, HI); return inharm(b, HI, f, [[1, 1, .55], [2.005, .1, .3], [4.02, .24, .12], [6.6, .09, .035], [10.2, .03, .015]]); }, .6);
/** Pad: slightly detuned soft partials; every partial fits the 4 s loop exactly. */
const pad = midi => loop(LO, R => [0, 1].map(c => { const b = arr(4, LO), f = 440 * 2 ** ((midi - 69) / 12); for (const [dt, a] of [[0, 1], [c ? .5 : -.5, .7], [c ? -.75 : 1, .4]]) for (let h = 1; h <= 9; h++) { const fr = Math.round((f + dt) * h * 4) / 4, w = TAU * fr / LO, amp = a / h ** 1.75, p = R() * TAU; for (let i = 0; i < b.length; i++) b[i] += Math.sin(w * i + p) * amp; } return b; }));

export const SOUNDS = {
  // music
  ep45: tine(45), ep52: tine(52), ep59: tine(59), ep66: tine(66), ep73: tine(73), ep80: tine(80), cel72: celesta(72), cel79: celesta(79), cel86: celesta(86), pad48: pad(48), pad60: pad(60), pad72: pad(72),
  bass: hit(LO, () => { const b = arr(2.2, LO), f = 440 * 2 ** ((36 - 69) / 12); for (let i = 0; i < b.length; i++) { const t = i / LO, w = TAU * f * t; b[i] = (Math.sin(w) + .42 * Math.sin(2 * w + .4) * Math.exp(-t / .5) + .2 * Math.sin(3 * w) * Math.exp(-t / .22) + .06 * Math.sin(5 * w) * Math.exp(-t / .08)) * Math.exp(-t / .75) * (1 - Math.exp(-t / .006)); } return b; }, .7),
  brush: hit(HI, R => { const b = arr(.34, HI); puff(b, HI, R, 0, .3, 5200, 5200, 1, { wrap: false, attack: .42, f1: 3600 }); return b; }, .4), tap: hit(HI, R => { const b = arr(.16, HI); puff(b, HI, R, 0, .11, 3400, 5200, 1, { wrap: false, attack: .03 }); ping(b, HI, 0, 205, .12, .03, { wrap: false }); return b; }, .4), kick: hit(LO, () => { const b = arr(.3, LO); ping(b, LO, 0, 74, 1, .06, { wrap: false, bend: -1.6, attack: .004 }); return b; }, .5),
  // beds
  pink: loop(HI, stereo(5, HI)), wind: loop(HI, stereo(7, HI, 1)),
  river: loop(HI, R => [0, 1].map(() => { const b = level([loopOf(shaped(R, HI, [[700, 900, 1.2]], 0), 6, HI)], .14)[0]; for (let k = 0; k < 420; k++) { const f = 380 + 1500 * R() ** 1.8; ping(b, HI, R() * 6, f, .5 * R() ** 2.2, .008 + 14 / f * R(), { bend: 3 + R() * 9, attack: .003, phase: 0 }); } return b; })),
  rain: loop(HI, R => stereo(4, HI)(R).map(b => { let y = 0; for (let i = 0; i < b.length; i++) { const x = b[i]; b[i] = (x - y) * .3; y = x; } for (let k = 0; k < 1500; k++) puff(b, HI, R, R() * 4, .003 + R() * .006, 1800 + R() * 5200, 2600, 2.2 * R() ** 3, { attack: .1 }); for (let k = 0; k < 130; k++) ping(b, HI, R() * 4, 900 + R() * 1700, .5 * R() ** 2, .008, { bend: 5, attack: .002 }); return b; })),
  murmur: loop(LO, R => { const L = arr(9, LO), Q = arr(9, LO), V = [[730, 1090], [570, 840], [300, 870], [640, 1190], [390, 1990], [530, 1840], [440, 1020], [490, 1350]]; for (let v = 0; v < 13; v++) { const man = v % 2, f0 = man ? 98 + R() * 40 : 175 + R() * 60, pan = .15 + R() * .7, amp = .3 + R() * .7, a = reso(LO), c = reso(LO), d = reso(LO); let t = R() * 2, p = 0; const end = t + 9 - .4; d.set(2600, 300); while (t < end) { const phrase = Math.min(end - t, .6 + R() * 1.9), t1 = t + phrase, lift = 1 + (R() - .5) * .25; while (t < t1) { const [x, y] = V[R() * V.length | 0], k = man ? 1 : 1.16, len = .09 + R() * .14, N = len * LO | 0, i0 = t * LO | 0, hiss = R() < .3, f = f0 * lift * (1.12 - .25 * (1 - (t1 - t) / phrase)); a.set(x * k, 90); c.set(y * k, 120); for (let i = 0; i < N; i++) { p += f / LO; if (p >= 1) p -= 1; const s = 1 - 2 * p, u = i / N, e = Math.sin(Math.PI * u) ** .7, w = (R() * 2 - 1) * (hiss && u < .4 ? .5 : .03), y = (a.run(s) + c.run(s) * .6 + d.run(s + w) * .35) * e * amp, j = (i0 + i) % L.length; L[j] += y * (1 - pan); Q[j] += y * pan; } t += len * .92; } t += .25 + R() * 1.6; } } return [L, Q]; }),
  // bike. Nominal speed of the two bump loops is 5 m/s; playbackRate follows the wheels.
  cobble: loop(HI, R => { const b = arr(2, HI); for (let k = 0; k < 76; k++) { const t = (k + (R() - .5) * .5) / 38, a = .35 + R() * .65; ping(b, HI, t, 78 + R() * 50, a, .013, { attack: .002 }); puff(b, HI, R, t, .012 + R() * .012, 500 + R() * 900, 700, a * 1.3); } return b; }),
  rattle: loop(HI, R => { const b = arr(3, HI); for (let k = 0; k < 62; k++) { const t = R() * 3, a = R() ** 2, f = R() < .5 ? 2350 : 3420; ping(b, HI, t, f * (.97 + R() * .06), a, .009); ping(b, HI, t, f * 1.62, a * .5, .005); ping(b, HI, t, 640 + R() * 160, a * .6, .008); } return b; }),
  gravel: loop(HI, R => { const b = arr(3, HI); for (let k = 0; k < 1900; k++) puff(b, HI, R, R() * 3, .002 + .009 * R(), 1300 + 4200 * R() ** 1.5, 2200, R() ** 4 * 3 + .1, { attack: .08 }); return b; }),
  crunch: loop(HI, R => { const b = arr(3, HI); for (let c = 0; c < 34; c++) { const t0 = (c + R() * .7) * 3 / 34, a = .4 + R() * .6; for (let k = 0; k < 26; k++) puff(b, HI, R, t0 + R() * R() * .1, .003 + R() * .008, 700 + R() * 2300, 1300, a * R() ** 2, { attack: .1 }); puff(b, HI, R, t0, .09, 420, 420, a * .5); } return b; }),
  // half a second is one wheel turn at 4.3 m/s: 20 pawl clicks, wide-band so that the fixed filter behind them sets the pitch
  ticks: loop(HI, R => { const b = arr(.5, HI); for (let k = 0; k < 20; k++) { const a = .75 + R() * .25 + (k % 10 ? 0 : .2); for (const [o, k2] of [[0, 1], [.0035, -.35]]) { const i0 = Math.round((k / 40 + o) * HI); for (let i = 0; i < 24; i++) b[(i0 + i) % b.length] += a * k2 * Math.exp(-i / 5) * (1 - i / 24); } } return b; }),
  chain: loop(HI, R => { const b = arr(1, HI); for (let k = 0; k < 42; k++) { const s = .45 + .55 * Math.abs(Math.sin(k / 42 * TAU)); puff(b, HI, R, k / 42, .015, 2500 + R() * 700, 1500, s, { attack: .3 }); ping(b, HI, k / 42, 1250, .18 * s * R(), .004); } return b; }),
  squeal: loop(HI, R => { const b = arr(1, HI); for (const [f, a] of [[1130, 1], [1133, .7], [2262, .35], [3396, .16]]) for (let i = 0; i < b.length; i++) b[i] += Math.sin(TAU * f * i / HI) * a; const g = pinkGen(R), n = loopOf(g, 1, HI, .1); for (let i = 0; i < b.length; i++) b[i] += n[i] * .5; return b; }),
  // vehicles
  car: loop(LO, R => { const b = loopOf(shaped(R, LO, [[850, 1100, .9]], .22), 4, LO); for (const [f, a] of [[38, .3], [76, .5], [114, .22], [152, .2], [228, .08]]) for (let i = 0; i < b.length; i++) b[i] += Math.sin(TAU * f * i / LO + f) * a * .55 * (1 + .25 * Math.sin(TAU * 9.5 * i / LO)); return b; }),
  tram: loop(LO, R => { const b = loopOf(shaped(R, LO, [[420, 500, .8]], .12), 4, LO); for (const [f, a] of [[100, .6], [200, .5], [316, .5], [632, .4], [948, .2], [1264, .14]]) for (let i = 0; i < b.length; i++) b[i] += Math.sin(TAU * f * i / LO + f) * a * .5 * (1 + .12 * Math.sin(TAU * 1.5 * i / LO)); return b; }),
  train: loop(LO, R => { const b = loopOf(shaped(R, LO, [[150, 170, 1.3], [1100, 900, .35]], .15), 4.8, LO); for (let k = 0; k < 4; k++) for (const [t, a] of [[0, 1], [.13, .8], [.36, .9], [.49, .7]]) { ping(b, LO, k * 1.2 + t, 92, a * 2.2, .035, { attack: .003 }); puff(b, LO, R, k * 1.2 + t, .05, 900, 900, a * 2.4, { attack: .05 }); } return b; }),
  // one-shots
  bell: hit(HI, () => inharm(arr(1.7, HI), HI, 2140, [[1, 1, .42], [1.0045, .8, .4], [2.71, .5, .2], [2.723, .4, .18], [5.13, .22, .07], [8.2, .1, .025], [.52, .06, .1]]), .6),
  church: hit(LO, () => inharm(arr(8, LO), LO, 220, [[.5, .55, 2.8], [1, .8, 1.7], [1.003, .5, 1.7], [1.19, .7, 1.25], [1.5, .3, .9], [2, 1, 1.0], [2.006, .5, .95], [2.52, .3, .5], [3.01, .34, .42], [4.17, .24, .25], [5.43, .14, .14], [6.8, .1, .07]]), .7),
  tram_bell: hit(HI, () => { const b = arr(1.5, HI); for (const t of [0, .24]) for (const [f, a, d] of [[1180, 1, .3], [1187, .5, .3], [2520, .5, .16], [3910, .3, .08], [6100, .1, .03]]) ping(b, HI, t, f, a, d, { wrap: false, len: 1.2 }); return b; }, .6),
  horn: hit(LO, () => { const b = arr(.5, LO); for (let i = 0; i < b.length; i++) { const t = i / LO; let y = 0; for (const f of [415, 523]) for (let h = 1; h < 8; h++) y += Math.sin(TAU * f * h * t) / h ** .9; b[i] = y * Math.min(1, t / .018, (.5 - t) / .07); } return b; }, .5),
  dog: hit(LO, R => { const b = arr(.95, LO); for (const [t, k] of [[0, 1], [.42, .9]]) { voice(b, LO, R, t, .17, 390 * k, 250 * k, [[720, 160, 1], [1350, 220, .7], [2700, 400, .25]], 1, { rough: .18, breath: .5 }); puff(b, LO, R, t, .06, 1100, 1200, .5, { wrap: false, attack: .1 }); } return b; }, .6),
  duck: hit(LO, R => { const b = arr(1.05, LO); for (let k = 0; k < 4; k++) voice(b, LO, R, .02 + k * .24, .15, 262, 205, [[1150, 170, 1], [2250, 260, .75], [3300, 400, .3]], 1 - k * .2, { rough: .1, breath: .4 }); return b; }, .5),
  crow: hit(LO, R => { const b = arr(1.5, LO); for (let k = 0; k < 3; k++) voice(b, LO, R, .02 + k * .47, .3, 520, 430, [[1250, 250, 1], [1750, 300, .9], [3000, 500, .3]], 1 - k * .15, { rough: .5, breath: .9 }); return b; }, .5),
  owl: hit(LO, R => { const b = arr(3.4, LO); whistle(b, LO, .02, .75, 760, 700, .8, { harm: .1 }); whistle(b, LO, 1.75, .12, 690, 700, .3); whistle(b, LO, 2, 1.15, 770, 650, .8, { trill: 11, depth: 26, harm: .1 }); return b; }, .4),
  click: hit(HI, R => { const b = arr(.09, HI); ping(b, HI, 0, 1650, 1, .007, { wrap: false }); ping(b, HI, .001, 780, .6, .012, { wrap: false }); return b; }, .4),
  shutter: hit(HI, R => { const b = arr(.26, HI); for (const t of [0, .11]) { puff(b, HI, R, t, .03, 3600, 3200, 1, { wrap: false, attack: .05 }); ping(b, HI, t, 940, .4, .008, { wrap: false }); } return b; }, .45),
  whoosh: hit(HI, R => { const b = arr(.75, HI); puff(b, HI, R, 0, .72, 380, 420, 1, { wrap: false, attack: .5, f1: 1500 }); return b; }, .45),
  thump: hit(LO, R => { const b = arr(.38, LO); ping(b, LO, 0, 88, 1, .055, { wrap: false, bend: -1.5, attack: .003 }); puff(b, LO, R, 0, .07, 420, 500, .8, { wrap: false, attack: .06 }); return b; }, .7),
  crash: hit(HI, R => { const b = arr(1.25, HI); for (const [t, a] of [[0, 1], [.13, .45], [.3, .6], [.52, .25]]) { ping(b, HI, t, 82, a, .06, { wrap: false, bend: -1.5, attack: .003 }); puff(b, HI, R, t, .12, 700, 900, a * 1.4, { wrap: false, attack: .04 }); for (let k = 0; k < 6; k++) ping(b, HI, t + R() * .06, 1100 + R() * 3600, a * .16 * R(), .02 + R() * .05, { wrap: false }); } puff(b, HI, R, .15, .9, 2400, 2600, .5, { wrap: false, attack: .1 }); return b; }, .75),
  ...Object.fromEntries(BIRDS.map((f, i) => ['bird' + i, hit(HI, R => { const b = arr(i === 0 || i === 5 ? 1.9 : 1.45, HI); f(b, R); return b; }, .4)])),
  room: { sr: HI, make: R => [0, 1].map(() => { const b = arr(1.9, HI); let y = 0; for (let i = 0; i < b.length; i++) { const t = i / HI, k = .25 + .6 * Math.min(1, t / .9); y += ((R() * 2 - 1) - y) * (1 - k); b[i] = y * Math.exp(-t / .33) * Math.min(1, t / .012) * Math.min(1, (1.9 - t) / .1); } return b; }) },
};
// What the first seconds need comes first.
export const ORDER = ['room', ...Object.keys(SOUNDS).filter(n => n !== 'room')];
export function make(name) { const s = SOUNDS[name]; let h = 7; for (const c of name) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return { name, sr: s.sr, loop: !!s.loop, ch: s.make(rng(h)) }; }
