// A patient robot rider: follows a list of [x,y,z] points. Used by the Node test and for in-browser soak rides.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function createRobot(p, path) {
  const S = [0]; for (let i = 1; i < path.length; i++) S.push(S[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const at = s => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = Math.min(1, Math.max(0, (s - S[i - 1]) / (S[i] - S[i - 1] || 1))), a = path[i - 1], b = path[i]; return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]; };
  const o = { s: 0, length: S.at(-1), input: { pedal: 1, brake: 0, steer: 0, sprint: false, hop: false }, off: 0, tries: 0 };
  let mark = 0, still = 0, back = 0, dodge = 0, side = 1, clock = p.clock ?? 0; // held up: back off a little and go round, as a person would
  o.think = () => {
    const dt = Math.min(.1, (p.clock ?? 0) - clock); clock = p.clock ?? 0; if (o.s > mark + .4) { mark = o.s; still = 0; if (!dodge) o.tries = 0; } else if (!(p.crash > 0)) still += dt; dodge = Math.max(0, dodge - dt);
    if (still > 1.6) { still = -1.6; back = 1.5; side = -side; o.tries++; mark = o.s; }
    if (back > 0) { back -= dt; mark = o.s; still = 0; if (back <= 0) { dodge = 3.2; still = -1.4; o.s = Math.max(0, o.s - 2.2); mark = o.s; } o.input.pedal = 0; o.input.brake = 1; o.input.steer = -side * .5; return o.input; }
    let bd = 1e9, bs = o.s; for (let s = Math.max(0, o.s - 3); s < o.s + 14; s += .5) { const [x, z] = at(s), d = Math.hypot(x - p.x, z - p.z) + (s - o.s) * .01; if (d < bd) { bd = d; bs = s; } } o.s = bs; o.off = bd;
    let [tx, tz] = at(o.s + 2 + Math.abs(p.v) * .55); if (dodge > 0) { const a = Math.atan2(tx - p.x, tz - p.z), w = side * Math.min(2.4, 1.3 + o.tries * .3); tx += Math.cos(a) * w; tz -= Math.sin(a) * w; } const e = wrap(Math.atan2(tx - p.x, tz - p.z) - p.yaw), [cx, cz] = at(o.s + 4 + p.v * p.v * .16), c = Math.abs(wrap(Math.atan2(cx - p.x, cz - p.z) - p.yaw)); o.input.steer = Math.max(-1, Math.min(1, e * 2.6));
    const vmax = c > .9 ? 2.4 : c > .45 ? 4.2 : c > .2 ? 7 : 12; o.input.pedal = p.v < vmax ? 1 : 0; o.input.brake = p.v > vmax + .6 ? 1 : 0; return o.input;
  };
  o.at = at; o.skip = d => { o.s = Math.min(o.length, o.s + d); };
  return o;
}
