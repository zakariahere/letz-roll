// Hand-written motion: forward kinematics with solved legs, sampled into one matrix table for the GPU. No three.js here.
import { BONE, JOINT, PARENT } from './body.js';
const { sin, cos, PI, hypot, acos, atan2, max, min } = Math, TAU = PI * 2, B = BONE, N = PARENT.length;
const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, bump = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x));
// 3x4 row-major matrices
const rot = (rx, ry, rz) => { const a = cos(rx), b = sin(rx), c = cos(ry), d = sin(ry), e = cos(rz), f = sin(rz); return [c * e + d * b * f, -c * f + d * b * e, d * a, 0, a * f, a * e, -b, 0, -d * e + c * b * f, d * f + c * b * e, c * a, 0]; }; // Ry * Rx * Rz
const mul = (m, n) => { const o = new Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = m[i * 4] * n[j] + m[i * 4 + 1] * n[4 + j] + m[i * 4 + 2] * n[8 + j] + (j === 3 ? m[i * 4 + 3] : 0); return o; };
export const apply = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];
const about = (j, r, t = [0, 0, 0]) => { const q = apply(r, [-j[0], -j[1], -j[2]]); r[3] = q[0] + j[0] + t[0]; r[7] = q[1] + j[1] + t[1]; r[11] = q[2] + j[2] + t[2]; return r; };
const invApply = (m, p) => { const x = p[0] - m[3], y = p[1] - m[7], z = p[2] - m[11]; return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; };

/** pose: { off:[x,y,z], rot: {bone:[rx,ry,rz]}, feet:{L:[z,yAnkle,pitch,x?],R:…} | none } → matrices taking bind space to model space */
function solve(pose) {
  const M = [], R = pose.rot; for (const [s, T, S, F] of [['L', B.thighL, B.shinL, B.footL], ['R', B.thighR, B.shinR, B.footR]]) {
    const f = pose.feet?.[s]; if (!f) continue; const p = about(JOINT[0], rot(...(R[0] ?? [0, 0, 0])), pose.off), h = apply(p, JOINT[T]), dy = f[1] - h[1], dz = f[0] - h[2], a = JOINT[T][1] - JOINT[S][1], b = JOINT[S][1] - JOINT[F][1], d = min(a + b - .0008, hypot(dy, dz)), phi = atan2(dz, -dy), al = acos(min(1, (a * a + d * d - b * b) / (2 * a * d))), kn = PI - acos(max(-1, (a * a + b * b - d * d) / (2 * a * b))), px = R[0]?.[0] ?? 0;
    const dx = (f[3] ?? JOINT[T][0]) - h[0]; R[T] = [-(phi + al) - px, f[4] ?? 0, atan2(dx, -dy) - (R[0]?.[2] ?? 0)]; R[S] = [kn, 0, 0]; R[F] = [f[2] + phi + al - kn, 0, 0]; }
  for (let b = 0; b < N; b++) { const m = about(JOINT[b], rot(...(R[b] ?? [0, 0, 0])), b ? undefined : pose.off); M[b] = b ? mul(M[PARENT[b]], m) : m; } return M;
}
const foot = (z, x, yaw) => [z, JOINT[B.footL][1], 0, x, yaw];
/** One foot through a gait cycle: p=0 heel strike, `st` share of ground contact, D distance per cycle. Contact point never slides. */
function gaitFoot(p, D, st, { heel = .32, toe = .95, lift = .1, strike = 1 }) {
  p -= Math.floor(p); const ank = .085, ball = .115, back = .055, flat = q => D * st / 2 - q * D; // foot reference position while planted
  const pitchOff = q => q < st * .16 ? -heel * strike * (1 - q / (st * .16)) : q > st * .52 ? toe * ((q - st * .52) / (st * .48)) ** 1.6 : 0;
  const place = (z, a) => { if (a > 0) { const c = cos(a), s = sin(a); return [z + ball - ball * c + ank * s, ank * c + ball * s, a]; } const c = cos(-a), s = sin(-a); return [z - back + back * c - ank * s, ank * c + back * s, a]; };
  if (p <= st) return place(flat(p), pitchOff(p));
  const u = (p - st) / (1 - st), a = place(flat(st), toe), b = place(flat(0), -heel * strike), e = ss(0, 1, u) * .75 + u * .25; return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * ss(0, .9, u) + lift * sin(PI * u ** .8), toe * (1 - ss(0, .55, u)) - heel * strike * ss(.45, 1, u)];
}
const breath = (t, k = 1) => .012 * k * sin(t);
function walk(p, { D = 1.36, right = null, left = null, bounce = .016, lean = .03, swing = .36, down = .028 } = {}) {
  const c = cos(TAU * p), s2 = cos(TAU * 2 * (p - .06)), G = { heel: .34, toe: .92, lift: .055 }, a = swing; const sw = sin(TAU * p + 1.35);
  return { off: [.014 * sin(TAU * p + .3), -down - bounce * s2, 0], feet: { L: gaitFoot(p, D, .62, G), R: gaitFoot(p + .5, D, .62, G) }, rot: { [B.pelvis]: [lean * .4, -.10 * c, .030 * sin(TAU * p + .4)], [B.chest]: [lean, .19 * c, -.034 * sin(TAU * p + .4)], [B.head]: [-lean * .8 + .012 * s2, -.09 * c, .006 * sin(TAU * p)],
    [B.armL]: left?.arm ?? [a * sw * -1 * -1 + .02, 0, .015], [B.foreL]: left?.fore ?? [-.24 - .20 * max(0, -sw) - .05, .1, 0], [B.armR]: right?.arm ?? [-a * sw + .02, 0, -.015], [B.foreR]: right?.fore ?? [-.24 - .20 * max(0, sw) - .05, -.1, 0] } };
}
function jog(p) {
  const c = cos(TAU * p), sw = sin(TAU * p + 1.25), G = { heel: .16, toe: .85, lift: .20 }, s2 = cos(TAU * 2 * (p - .17));
  return { off: [0, -.075 - .035 * s2, 0], feet: { L: gaitFoot(p, 2.15, .36, G), R: gaitFoot(p + .5, 2.15, .36, G) }, rot: { [B.pelvis]: [.07, -.16 * c, 0], [B.chest]: [.08, .30 * c, 0], [B.head]: [-.12, -.14 * c, 0], [B.armL]: [.15 + .62 * sw, 0, .10], [B.foreL]: [-1.65 - .25 * sw * -1, .45, 0], [B.armR]: [.15 - .62 * sw, 0, -.10], [B.foreR]: [-1.65 - .25 * sw, -.45, 0] } };
}
const stand = (t, extra = {}, shift = 1) => { const s = sin(t) * shift; return { off: [.022 * s, -.0035 - .002 * abs(s), .004 * sin(t * 2)], feet: { L: foot(.02, .115, .16), R: foot(-.02, -.115, -.2) }, rot: { [B.pelvis]: [0, .03 * s, -.03 * s], [B.chest]: [.015 + breath(t * 3), -.04 * s, .035 * s], [B.head]: [.02, .06 * sin(t + 1), 0], [B.armL]: [.03, 0, .025], [B.foreL]: [-.22, .1, 0], [B.armR]: [.02, 0, -.025], [B.foreR]: [-.25, -.1, 0], ...extra } }; }, abs = Math.abs;
const HOLD = { umbrella: { arm: [-.42, 0, -.02], fore: [-1.72, .22, 0] }, leash: { arm: [-.22, 0, .10], fore: [-.62, .1, 0] }, bag: { arm: [.02, 0, -.10], fore: [-.10, 0, 0] } };
const POCKET = { [B.armL]: [.30, 0, .17], [B.foreL]: [-.52, -.55, 0], [B.armR]: [.30, 0, -.17], [B.foreR]: [-.52, .55, 0] };
const sit = (t, extra) => ({ off: [0, -.365, -.06], feet: { L: [.40, .085, 0, .11, .06], R: [.35, .085, 0, -.115, -.06] }, rot: { [B.pelvis]: [-.10, 0, 0], [B.chest]: [.03 + breath(t * 3), .03 * sin(t), 0], [B.head]: [.08, .2 * sin(t), 0], [B.armL]: [-.42, 0, .06], [B.foreL]: [-.95, -.45, 0], [B.armR]: [-.40, 0, -.06], [B.foreR]: [-1.0, .45, 0], ...extra } });
const CLIPS = {
  walk: [48, p => walk(p)], walkU: [48, p => walk(p, { right: HOLD.umbrella })], walkL: [48, p => walk(p, { left: HOLD.leash })], walkB: [48, p => walk(p, { right: HOLD.bag })],
  jog: [36, jog],
  idle: [48, p => stand(TAU * p)], pockets: [48, p => stand(TAU * p, POCKET, 1.2)], idleU: [48, p => stand(TAU * p, { [B.armR]: HOLD.umbrella.arm, [B.foreR]: HOLD.umbrella.fore }, .7)], idleL: [48, p => stand(TAU * p, { [B.armL]: HOLD.leash.arm, [B.foreL]: HOLD.leash.fore })],
  phone: [48, p => stand(TAU * p, { [B.head]: [.42, -.05 + .03 * sin(TAU * p), 0], [B.armR]: [-.45, 0, -.02], [B.foreR]: [-1.62 + .03 * sin(TAU * p * 2), .52, 0], [B.armL]: POCKET[B.armL], [B.foreL]: POCKET[B.foreL] }, .6)],
  // talking with the hands, two phrases per loop
  talk: [96, p => { const t = TAU * p, a = bump(.04, .12, .34, .44, p), b = bump(.52, .60, .82, .92, p), w = sin(t * 7); return stand(t, { [B.head]: [.03 + .05 * sin(t * 4) * (a + b), .10 * sin(t * 2), .04 * sin(t * 3)], [B.chest]: [.03 + .02 * sin(t * 3), .08 * (a - b), 0], [B.armL]: [.03 - .42 * b, 0, .06 + .10 * b], [B.foreL]: [-.25 - (1.05 + .16 * w) * b, -.25 * b + .12 * w * b, 0], [B.armR]: [.03 - .48 * a - .25 * b, 0, -.06 - .10 * a], [B.foreR]: [-.25 - (1.15 + .18 * w) * a - .75 * b, (.30 + .15 * w) * a, 0] }); }],
  listen: [96, p => { const t = TAU * p, n = bump(.18, .22, .30, .34, p) + bump(.66, .70, .80, .84, p); return stand(t, { ...POCKET, [B.head]: [.03 + .10 * n * abs(sin(t * 9)), .05 * sin(t), .05 * sin(t)] }); }],
  mug: [96, p => { const t = TAU * p, k = bump(.55, .63, .72, .80, p); return stand(t, { [B.head]: [.03 - .16 * k, .10 * sin(t) * (1 - k), 0], [B.armR]: [-.42 - .42 * k, 0, -.06 + .05 * k], [B.foreR]: [-1.42 - .72 * k, .38 + .22 * k, 0], [B.armL]: [-.34 * (1 - k) + .28 * k, 0, .06], [B.foreL]: [-1.35 * (1 - k) - .4 * k, -.55, 0] }, .7); }],
  sit: [48, p => sit(TAU * p)], sitPhone: [48, p => sit(TAU * p, { [B.head]: [.40, .02 * sin(TAU * p), 0], [B.armR]: [-.48, 0, -.02], [B.foreR]: [-1.45, .5, 0] })],
};
/** Distance covered by one cycle of a gait, for a 1.75 m body. */
export const STRIDE = { walk: 1.36, walkU: 1.36, walkL: 1.36, walkB: 1.36, jog: 2.15 };
export function bakeClips() {
  const names = Object.keys(CLIPS), rows = names.reduce((s, k) => s + CLIPS[k][0] + 1, 0), w = N * 3, data = new Float32Array(w * rows * 4), clips = {}; let r = 0;
  for (const k of names) { const [n, f] = CLIPS[k]; clips[k] = { start: r, n }; for (let i = 0; i <= n; i++, r++) { const M = solve(f((i % n) / n)); for (let b = 0; b < N; b++) data.set(M[b], (r * w + b * 3) * 4); } }
  return { data, width: w, height: rows, clips };
}
const REF = { mug: ['mug', .2], phone: ['phone', 0], umbrella: ['idleU', 0] }, cache = {};
const ref = k => cache[k] ??= solve(CLIPS[REF[k][0]][1](REF[k][1]));
export const unpose = (k, bone, p) => invApply(ref(k)[bone], p);
unpose.hand = k => apply(ref(k)[BONE.foreR], [-.232, .80, .035]);
/** For tests: posed joint position. */
export const jointAt = (clip, p, bone, q) => apply(solve(CLIPS[clip][1](p))[bone], q ?? JOINT[bone]);
