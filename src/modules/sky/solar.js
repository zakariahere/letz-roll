// Pure sky maths (no three.js): sun and moon path, light palette by sun height, weather mixing.
import { clamp, smooth } from '../../core/util.js';
const RAD = Math.PI / 180, LAT = 49.6 * RAD;
/** Declination is -20 degrees instead of the true -23.4: the same low winter light, but the day lasts a little longer. */
export const DECL = -20 * RAD, NOON = 12.75;
/** Direction (x east, y up, z south) of a body at hour angle H with declination d, seen from Luxembourg. */
export function bodyDir(H, d, out = [0, 0, 0]) {
  const cd = Math.cos(d), sd = Math.sin(d), cf = Math.cos(LAT), sf = Math.sin(LAT), cH = Math.cos(H);
  out[0] = -cd * Math.sin(H); out[1] = sf * sd + cf * cd * cH; out[2] = -(cf * sd - sf * cd * cH); return out;
}
export const sunDir = (time, out) => bodyDir((time - NOON) * 15 * RAD, DECL, out);
/** A full moon stands opposite the sun and rides high in December. */
export const moonDir = (time, out) => bodyDir((time - NOON - 12) * 15 * RAD, -DECL, out);
export const altitude = d => Math.asin(clamp(d[1], -1, 1)) / RAD;

// Linear radiance keyed by sun altitude in degrees. sun = light colour times intensity, tw = twilight band on the sun's side.
const K = [
  { a: -16, zen: [.0065, .0125, .034], hor: [.022, .036, .074], tw: [0, 0, 0], sun: [0, 0, 0], hs: [.10, .15, .30], hg: [.05, .055, .08], exp: 1.5 },
  { a: -9, zen: [.012, .027, .085], hor: [.062, .092, .19], tw: [.10, .055, .06], sun: [0, 0, 0], hs: [.15, .23, .46], hg: [.07, .075, .11], exp: 1.4 },
  { a: -4, zen: [.028, .068, .20], hor: [.165, .175, .29], tw: [.64, .27, .085], sun: [0, 0, 0], hs: [.24, .31, .54], hg: [.10, .095, .12], exp: 1.22 },
  { a: 0, zen: [.062, .135, .32], hor: [.38, .315, .32], tw: [1.0, .37, .10], sun: [1.15, .36, .085], hs: [.41, .42, .56], hg: [.20, .155, .14], exp: 1.02 },
  { a: 5, zen: [.092, .20, .45], hor: [.55, .49, .455], tw: [.60, .28, .085], sun: [3.3, 1.66, .62], hs: [.66, .70, .80], hg: [.38, .30, .23], exp: .92 },
  { a: 12, zen: [.105, .24, .54], hor: [.56, .63, .71], tw: [.14, .08, .03], sun: [3.6, 2.62, 1.60], hs: [.76, .83, .94], hg: [.46, .37, .28], exp: .86 },
  { a: 21, zen: [.10, .24, .57], hor: [.53, .65, .78], tw: [0, 0, 0], sun: [3.6, 3.05, 2.35], hs: [.80, .89, 1.0], hg: [.50, .41, .31], exp: .82 },
];
/** Fills `o` ({zen,hor,tw,sun,hs,hg: arrays, exp}) with the palette for a sun altitude. */
export function palette(alt, o) {
  let i = 0; while (i < K.length - 2 && alt > K[i + 1].a) i++;
  const A = K[i], B = K[i + 1], t = clamp((alt - A.a) / (B.a - A.a), 0, 1);
  for (const k of ['zen', 'hor', 'tw', 'sun', 'hs', 'hg']) for (let c = 0; c < 3; c++) o[k][c] = A[k][c] + (B[k][c] - A[k][c]) * t;
  o.exp = A.exp + (B.exp - A.exp) * t; return o;
}
export const newPalette = () => ({ zen: [0, 0, 0], hor: [0, 0, 0], tw: [0, 0, 0], sun: [0, 0, 0], hs: [0, 0, 0], hg: [0, 0, 0], exp: 1 });
/** 0 by day, 1 when it is properly dark. Street lamps come on a little before sunset, as they do in town. */
export const nightOf = alt => 1 - smooth(-6.5, 3, alt);

// cov: cloud cover, dim: sun lost to cloud, far: distance of dense haze (m), near: haze start (m; also thins or thickens the valley mist)
export const WEATHER = {
  clear: { cov: .30, dim: 0, far: 9500, near: 1300, rain: 0, snow: 0, wet: 0, lie: 0 },
  cloudy: { cov: .70, dim: .62, far: 4600, near: 480, rain: 0, snow: 0, wet: 0, lie: 0 },
  rain: { cov: 1, dim: .95, far: 2500, near: 200, rain: 1, snow: 0, wet: 1, lie: 0 },
  fog: { cov: 1, dim: .86, far: 900, near: 14, rain: 0, snow: 0, wet: .35, lie: 0 },
  snow: { cov: .97, dim: .90, far: 1500, near: 160, rain: 0, snow: 1, wet: .1, lie: 1 },
};
export const newWeather = name => ({ ...(WEATHER[name] ?? WEATHER.clear) });
/** Moves the weather state towards its target. Rain wets the city quickly; drying and thawing are slow. */
export function stepWeather(w, name, dt) {
  const T = WEATHER[name] ?? WEATHER.clear, k = 1 - Math.exp(-dt / 3.2);
  for (const n of ['cov', 'dim', 'rain', 'snow']) w[n] += (T[n] - w[n]) * k;
  for (const n of ['far', 'near']) w[n] = Math.exp(Math.log(w[n]) + (Math.log(T[n]) - Math.log(w[n])) * k);
  w.wet += (T.wet - w.wet) * (1 - Math.exp(-dt / (T.wet > w.wet ? 6 : 22)));
  w.lie += (T.lie - w.lie) * (1 - Math.exp(-dt / (T.lie > w.lie ? 14 : 20)));
  return w;
}
/** Snap a value to a grid: the shadow box moves in whole texels, so edges never crawl. */
export const snap = (v, s) => Math.round(v / s) * s;
/** Shadow box half-width for a height above ground, with hysteresis so it does not flip back and forth. */
export const BOXES = [[110, 28], [180, 70], [300, 150], [460, 320], [700, 1e9]];
export function boxFor(agl, cur, max) {
  let i = BOXES.findIndex(b => agl < b[1]); if (cur >= 0 && i < cur && agl > BOXES[i][1] * .82) i = cur;
  while (i > 0 && BOXES[i][0] > max) i--; return i;
}
