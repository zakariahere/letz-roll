// Flow: points for riding with style. Tricks chain into a line; a line is banked when the rider stays calm for a while, and lost in a crash.
// Pure rules, no three.js and no DOM.

export const KEEP = 5, MAXMULT = 5, KMH = 3.6;
const SPEED = [[45, 50, 'Flyer'], [55, 120, 'Downhill express'], [65, 250, 'Faster than the tram']];
const round10 = v => Math.max(10, Math.round(v / 10) * 10);

export function loadBest(store, key = 'lr.flow') { try { const s = JSON.parse(store?.getItem(key) ?? '{}'); return { best: +s.best || 0, total: +s.total || 0 }; } catch { return { best: 0, total: 0 }; } }

/**
 * step(dt, s) with s = {motor (speed steps do not count with an engine), riding, grounded, speed (m/s), stairs, near (m to the closest moving vehicle), crashed}
 * returns a list of events: {type:'trick', label, points, mult} | {type:'bank', points, best} | {type:'lost', points}.
 */
export function createFlow(saved = { best: 0, total: 0 }, save = () => {}) {
  const S = { line: 0, mult: 0, left: 0, best: saved.best, total: saved.total, tricks: 0 }, out = [];
  let air = 0, wasGround = true, stair = 0, nearCool = 0, tier = 0, slowFor = 0;
  const trick = (label, points) => { S.mult = Math.min(MAXMULT, S.mult + 1); S.line += points; S.left = KEEP; S.tricks++; out.push({ type: 'trick', label, points, mult: S.mult }); };
  const clear = () => { S.line = 0; S.mult = 0; S.left = 0; S.tricks = 0; tier = 0; };
  function bank() { const points = S.line * S.mult; if (points <= 0) { clear(); return; } const best = points > S.best; if (best) S.best = points; S.total += points; out.push({ type: 'bank', points, best, tricks: S.tricks }); clear(); save({ best: S.best, total: S.total }); }
  return {
    state: S,
    step(dt, s) {
      out.length = 0;
      if (!s.riding) { if (S.line) bank(); air = 0; wasGround = true; stair = 0; return out; }
      if (s.crashed) { if (S.line) out.push({ type: 'lost', points: S.line * S.mult }); clear(); air = 0; wasGround = true; stair = 0; nearCool = 2; return out; }
      const kmh = s.speed * KMH; nearCool -= dt;
      // air time, paid on landing
      if (!s.grounded) air += dt; else { if (!wasGround && air >= .8) trick(air >= 1.4 ? `Huge air ${air.toFixed(1)} s` : `Air ${air.toFixed(1)} s`, round10(air * air * 120 + air * 40)); air = 0; } wasGround = s.grounded;
      // top speed: each step once per line
      while (!s.motor && tier < SPEED.length && kmh >= SPEED[tier][0]) { trick(`${SPEED[tier][2]} ${Math.round(kmh)} km/h`, SPEED[tier][1]); tier++; }
      if (kmh < 30) { slowFor += dt; if (slowFor > 3) tier = 0; } else slowFor = 0;
      // stairs, per 8 m rattled down or up
      if (s.stairs && s.grounded && kmh > 8) { stair += s.speed * dt; if (stair >= 8) { stair -= 8; trick('Stair rattle', 40); } } else if (!s.stairs) stair = Math.max(0, stair - dt * 4);
      // a moving car or tram passed within a handlebar's width
      if (s.near < 1.1 && kmh > 14 && nearCool <= 0) { nearCool = 2.5; trick('Close shave', 80); }
      if (S.line) { S.left -= dt; if (S.left <= 0) bank(); }
      return out;
    },
  };
}

/** Distance from a point to the side of a vehicle (a box of len × wid turned by yaw). 0 inside. */
export function gap(px, pz, v) {
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw), dx = px - v.x, dz = pz - v.z, along = Math.abs(dx * s + dz * c) - (v.len ?? 4) / 2, side = Math.abs(dx * c - dz * s) - (v.wid ?? 1.8) / 2;
  return Math.hypot(Math.max(0, along), Math.max(0, side));
}
