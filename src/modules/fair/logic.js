// Fairground rides: where a wheel cabin or a carousel horse is at a given time. Pure maths, shared with the market's own animation.
export const RIDES = {
  wheel: { id: 'wheel', name: 'Riserad', ask: 'Ride the Riserad', note: 'The big wheel beside the Gëlle Fra', turns: 1 },
  rink: { id: 'rink', name: 'Knuedler Äisbunn', ask: 'Skate on the Knuedler rink', note: 'Two laps on the ice in front of the town hall', turns: 2, speed: .5 },
  carousel: { id: 'carousel', name: 'Päerdskarussell', ask: 'Ride the Päerdskarussell', note: 'Thirteen wooden horses, since forever', turns: 2 },
};
export const TAU = Math.PI * 2, FREE = 'Free ride';
/** Pivot of cabin i. w: {x, y (hub), z, yaw, R, n, speed}. The wheel turns in the local x/y plane of a group turned by yaw. */
export function cabinAt(w, i, t) { const q = t * w.speed + i / w.n * TAU, lx = Math.cos(q) * w.R; return [w.x + lx * Math.cos(w.yaw), w.y + Math.sin(q) * w.R, w.z - lx * Math.sin(w.yaw)]; }
/** Height of cabin i as -1 (bottom) to 1 (top). */
export const lift = (w, i, t) => Math.sin(t * w.speed + i / w.n * TAU);
/** The cabin nearest the platform now. */
export function lowest(w, t) { let b = 0, v = 2; for (let i = 0; i < w.n; i++) { const s = lift(w, i, t); if (s < v) { v = s; b = i; } } return b; }
/** Base of horse i. c: {x, y, z, poles: [[r, a]], speed}. The deck turns by -t * speed and the horses bob. */
export function horseAt(c, i, t) { const [r, a] = c.poles[i], th = -t * c.speed, x = Math.cos(a) * r, z = Math.sin(a) * r; return [c.x + x * Math.cos(th) + z * Math.sin(th), c.y + .28 + .2 * Math.sin(t * 1.9 + i * 1.7), c.z - x * Math.sin(th) + z * Math.cos(th)]; }
/** three.js camera yaw that looks along (dx, dz). */
export const lookYaw = (dx, dz) => Math.atan2(-dx, -dz);
export const turns = (speed, t0, t) => (t - t0) * speed / TAU;
/** Which rides were taken, kept between visits. */
export function createLog(store, key = 'lr.fair') {
  let seen = new Set(); try { seen = new Set(JSON.parse(store?.getItem(key) ?? '[]').filter(k => RIDES[k])); } catch { /* a broken save starts again */ }
  return { get n() { return seen.size; }, total: Object.keys(RIDES).length, has: k => seen.has(k), take(k) { const first = !seen.has(k); seen.add(k); try { store?.setItem(key, JSON.stringify([...seen])); } catch { /* private mode */ } return { first, n: seen.size, all: first && seen.size === Object.keys(RIDES).length }; } };
}
