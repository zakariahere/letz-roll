// The mixing desk as pure functions: riding and place in, loop levels out. A level of 1 is about -20 dBFS RMS before filtering.
import { clamp, smooth, lerp } from '../../core/util.js';
/** low rumble, tyre hiss, bumps, grit, crunch, loose parts, hiss frequency */
const SURF = { asphalt: [.5, .42, 0, .05, 0, .03, 1500], paving: [.55, .4, .22, .06, 0, .14, 1300], cobble: [.8, .3, 1, .12, 0, .75, 1000], gravel: [.6, .25, .1, .95, .1, .25, 1100], dirt: [.75, .22, .12, .32, .22, .2, 850], grass: [.6, .3, .06, .06, .32, .12, 900], wood: [1.1, .28, .5, .02, 0, .3, 800], steps: [.7, .2, 1.3, .1, 0, 1, 1000], rock: [.7, .25, .7, .4, 0, .5, 1000] };
export const SURFACE_NAMES = Object.keys(SURF);
const B = { low: 0, hiss: 0, hissF: 1500, bump: 0, grit: 0, crunch: 0, rattle: 0, bumpRate: 1, gritRate: 1, tick: 0, tickRate: 1, chain: 0, chainRate: 1, brake: 0, squeal: 0, squealRate: 1 };
export function bikeMix(v, surface, cadence, grounded, braking, wet, snow, riding = 1) {
  const S = SURF[surface] ?? SURF.asphalt, a = Math.abs(v), s = a < .15 ? 0 : Math.min(1.7, (a / 7) ** 1.15) * riding, g = grounded ? s : 0, dry = 1 - .75 * snow;
  B.low = g * S[0] * (1 - .4 * snow); B.hiss = g * (S[1] * dry + wet * .45); B.hissF = lerp(S[6], 2900, wet * .7) * (.75 + .35 * Math.min(1.4, a / 7));
  B.bump = g * S[2] * (1 - .55 * snow); B.grit = g * S[3] * dry; B.crunch = Math.min(1, a / 3) * (grounded ? riding : 0) * Math.max(S[4], snow * (surface === 'wood' ? .5 : .95)) * (.6 + .4 * Math.min(1, s)); B.rattle = g * S[5] * (1 - .5 * snow);
  B.bumpRate = clamp(a / 5, .22, 2.4); B.gritRate = clamp(.45 + a / 11, .45, 1.7);
  const coast = cadence < 6 && a > .7; B.tick = coast ? riding * .5 * smooth(.7, 2.5, a) * (1 - .25 * smooth(8, 16, a)) : 0; B.tickRate = clamp(a / 4.34, .12, 4);
  B.chain = cadence >= 6 ? riding * .3 * smooth(6, 70, cadence) : 0; B.chainRate = clamp(cadence / 60, .3, 2);
  B.brake = braking && grounded && a > .3 ? riding * (.35 + .3 * Math.min(1, a / 9)) : 0; B.squeal = braking && grounded && a > .5 ? riding * (.04 + .16 * wet) * smooth(6.5, 2, a) : 0; B.squealRate = .92 + .1 * Math.min(1, a / 8);
  return B;
}
/** How busy the city is, 0–1, by hour. */
const HOURS = [.16, .1, .07, .06, .08, .2, .5, .85, 1, .85, .75, .78, .85, .82, .78, .82, .95, 1, .95, .8, .62, .5, .38, .25, .16];
export const activity = t => { const h = ((t % 24) + 24) % 24, i = h | 0; return lerp(HOURS[i], HOURS[i + 1], h - i); };
const A = { hum: 0, humF: 200, wash: 0, leaves: 0, air: 0, airF: 400, night: 0, murmur: 0, rain: 0, river: 0, riverF: 3000, birds: 0, owl: 0, crows: 0 };
/** P: place.out, e: {time, night, wind, snow}, rain 0–1 (smoothed), air: listener speed in m/s, gust: -1…1, ride: bool. */
export function placeMix(P, e, rain, air, gust, ride) {
  const act = activity(e.time), up = smooth(12, 260, P.above), hush = 1 - .5 * e.snow, day = 1 - e.night, open = 1 - .5 * P.forest;
  A.hum = (.1 + .9 * P.urban) * (.3 + .7 * act) * hush * (1 - .45 * up) * (1 - .45 * P.gorge); A.humF = lerp(230, 150, up); A.wash = P.urban * act * hush * (1 - .75 * up) * (1 - .5 * P.gorge);
  A.leaves = P.forest * (.18 + .8 * e.wind) * (1 - up) * (1 + .5 * gust);
  const w = e.wind * (.22 + .6 * P.gorge + .5 * smooth(6, 45, P.above) + .25 * (1 - P.urban)) * (1 + .6 * gust), sp = ride ? (air / 13) ** 2 * .9 : (Math.min(air, 90) / 60) ** 1.1 * .75; A.air = Math.min(1.5, w + sp); A.airF = clamp(260 + 130 * gust * e.wind + (ride ? air * 38 : Math.min(air, 90) * 7), 160, 1000);
  A.night = e.night * (1 - .6 * P.urban) * (1 - .6 * up) * .5; A.murmur = P.crowd * smooth(.3, .75, act) * (1 - .6 * rain) * (1 - .3 * e.snow);
  A.rain = rain * (1 - .55 * up); A.river = P.water * (1 - .3 * e.snow); A.riverF = 900 + 5200 * P.waterBright * Math.min(1, P.water * 1.6);
  const live = day * (1 - .8 * rain) * (1 - .45 * e.snow) * (1 - smooth(40, 160, P.above)); A.birds = live * (.05 + .9 * smooth(.08, .5, P.forest) + .3 * P.green) * (e.time < 11 ? 1.25 : 1) * .42; A.crows = live * (.25 + P.gorge) * .05; A.owl = e.night * smooth(.25, .6, P.forest) * (1 - rain) * .03;
  return A;
}
