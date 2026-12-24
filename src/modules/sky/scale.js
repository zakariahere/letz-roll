// Automatic render resolution: keeps the graphics card inside its time budget by drawing fewer pixels. Pure logic, no three.js.
/** budget: GPU milliseconds allowed per frame. feed() once per frame; it returns the scale (min..1) for the next one. */
export function createScaler({ budget = 11.5, min = .6 } = {}) {
  let s = 1, gpu = 0, gap = 0, wait = 2, good = 0, patience = 1.5, sinceUp = 99, tries = 0, base = 0, rest = 0;
  const q = v => Math.round(Math.min(1, Math.max(min, v)) * 40) / 40;
  return {
    get value() { return s; }, get gpu() { return gpu; }, budget,
    /** ms: GPU time of a recent frame, or null when the browser cannot measure it; dt: seconds since the last frame. */
    feed(ms, dt) {
      const real = dt * 1000; if (real > 100) return s; // a hitch or a hidden tab says nothing about the resolution
      if (ms !== null) gpu = gpu ? gpu + (Math.min(ms, 60) - gpu) * .12 : ms; gap = gap ? gap + (real - gap) * .06 : real;
      wait -= dt; sinceUp += dt; rest -= dt; if (wait > 0) return s;
      let over, room; if (gpu) { over = gpu / budget; room = gpu < budget * .8; } else { over = gap / 17.6; room = gap < 17.1; if (rest > 0) return s; }
      if (over > 1.06) {
        if (!gpu && s < 1 && tries++ >= 3 && gap > base * .96) { s = 1; tries = 0; rest = 30; wait = 1; return s; } // fewer pixels did not help: the processor is the limit, so keep the picture sharp
        if (!tries) base = gap; if (sinceUp < 4) patience = Math.min(40, patience * 2); good = 0; wait = .5; s = q(Math.min(s - .025, s * Math.max(.82, Math.sqrt(1 / over)))); return s;
      }
      tries = 0; good = room && s < 1 ? good + dt : 0; if (good > patience) { good = 0; wait = .5; sinceUp = 0; s = q(s + .05); if (s === 1) patience = Math.max(1.5, patience * .7); }
      return s;
    },
  };
}
