// The three free rides of the city, as pure data and rules. No three.js and no DOM here.
// Each end is [x, y, z] near the real door; the module moves it to the closest spot a bike can stand on. `face` is a point to look at on arrival.

export const LIFTS = [
  { id: 'pfaff', name: 'Pfaffenthal panoramic lift', verb: 'Take the lift', note: 'A glass cabin on the cliff face, open since 2016',
    top: { at: [-908, 77.7, 50.6], face: [-958, 71], label: 'the upper town' }, low: { at: [-889.1, 14.8, 52.4], face: [-862, 35], label: 'Pfaffenthal' } },
  { id: 'grund', name: 'Grund lift', verb: 'Take the lift', note: 'A lift through the rock of the Saint-Esprit plateau',
    top: { at: [-626, 62.1, 898.5], label: 'the Saint-Esprit plateau' }, low: { at: [-573, 19, 856], label: 'the Grund' } },
  { id: 'funi', name: 'Pfaffenthal-Kirchberg funicular', verb: 'Board the funicular', note: 'About a minute from the valley halt to the tram',
    top: { at: [-495.1, 80.2, -300.4], label: 'Kirchberg' }, low: { at: [-743.4, 14.2, -329.7], label: 'the Pfaffenthal halt' } },
];
export const REACH = 7, FREE = 'Free, like all public transport in Luxembourg';

/** Every end as a flat list: {lift, up (does riding from here go up), x, y, z, to (index of the other end)}. */
export function endsOf(lifts = LIFTS, place = e => ({ x: e.at[0], y: e.at[1], z: e.at[2], yaw: 0 })) {
  const out = [];
  for (const lift of lifts) { const a = place(lift.low), b = place(lift.top); if (!a || !b) continue; const i = out.length; out.push({ lift, up: true, here: lift.low, there: lift.top, ...a, to: i + 1 }, { lift, up: false, here: lift.top, there: lift.low, ...b, to: i }); }
  return out;
}
/** The end the rider can use from (x, y, z), or null. Height counts: the bridge above a door is not the door. */
export function endNear(ends, x, y, z, reach = REACH) {
  let best = null, bd = reach; for (const e of ends) { if (Math.abs(e.y - y) > 4) continue; const d = Math.hypot(e.x - x, e.z - z); if (d < bd) { bd = d; best = e; } } return best;
}
export const yawTo = (x, z, fx, fz) => Math.atan2(fx - x, fz - z);
export const prompt = e => `${e.lift.verb} ${e.up ? 'up' : 'down'} to ${e.there.label}`;
export const climb = e => Math.round(Math.abs(e.y - (e.other?.y ?? e.y)));

/** Which rides were taken. `take(id)` returns {first, n, total, all}. */
export function createLog(store, total = LIFTS.length, key = 'lr.lifts') {
  let seen = []; try { const s = JSON.parse(store?.getItem(key) ?? '[]'); if (Array.isArray(s)) seen = s.filter(x => typeof x === 'string'); } catch {}
  return { get seen() { return seen; }, take(id) { const first = !seen.includes(id); if (first) { seen.push(id); try { store?.setItem(key, JSON.stringify(seen)); } catch {} } return { first, n: seen.length, total, all: first && seen.length >= total }; } };
}
