// Kichelcher courier: carry hot Gromperekichelcher (potato pancakes) from a market stall to a door in town before they go cold. Pure rules.
export const NAMES = ['Mme Schmit', 'Här Weber', 'Famill Hoffmann', 'Josiane', 'Jang', 'Mme Muller', 'Här Wagner', 'Famill Thill', 'Claudine', 'Pol', 'Mme Reuter', 'Här Kieffer', 'Nicole', 'Famill Schroeder', 'Marcel', 'Mme Becker', 'Léa', 'Här Majerus'];
export const THANKS = {
  3: ['Wonnerbar, nach glidderg waarm! Merci villmols!', 'Sou séier? Du bass e Champion. Merci!', 'Perfekt. Schéine Krëschtdag!'],
  2: ['Nach waarm. Merci!', 'Gutt gemaach, merci an äddi!', 'Dat geet nach. Merci!'],
  1: ['E bësse kal, mee merci.', 'Lauwaarm. Ech maachen se nach eng Kéier waarm.'],
  0: ['Kal wéi de Wanter. Mee merci trotzdeem.', 'Oh. Kal. Ma gutt, äddi.'],
};
const OK = new Set(['residential', 'living_street', 'pedestrian', 'tertiary', 'secondary', 'unclassified', 'primary']);
/** Seconds until an order is stone cold at an easy pace, for a door d metres away in a straight line. */
export const allowance = d => 30 + d / 2.6;
/** Heat lost per second. Wind from speed above 25 km/h and wet weather cool the bag faster. */
export const coolRate = (T, speed = 0, weather = 'clear') => 100 / T * (1 + Math.max(0, speed - 7) / 16) * (weather === 'rain' || weather === 'snow' ? 1.2 : 1);
export const stars = heat => heat >= 60 ? 3 : heat >= 30 ? 2 : heat > 0 ? 1 : 0;
export const DROP = 20, REACH = 9;

/** Doors worth riding to: one point on each named street that is open to bikes. */
export function doors(roads) {
  const out = []; for (const r of roads) { if (!r.name || !OK.has(r.k) || r.bridge || r.tunnel || r.area || r.p.length < 6) continue; const n = r.p.length / 3, i = Math.floor(n / 2) * 3; out.push({ x: r.p[i], y: r.p[i + 1], z: r.p[i + 2], street: r.name, id: r.i }); } return out;
}
/** Pick the door for order number k (0 = first): further away as the round goes on, and not up or down a valley at first. */
export function pickDoor(list, from, k, rnd, last = null) {
  const lo = 200 + Math.min(k, 6) * 55, hi = 380 + Math.min(k, 8) * 110, dy = k < 3 ? 12 : 1e9; let best = null;
  for (let n = 0; n < 80; n++) { const d = list[Math.floor(rnd() * list.length)]; if (!d || d.street === last) continue; const r = Math.hypot(d.x - from.x, d.z - from.z); if (r < lo || r > hi || Math.abs(d.y - from.y) > dy) continue; best = d; break; }
  if (!best) { let v = 1e9; for (const d of list) { const r = Math.abs(Math.hypot(d.x - from.x, d.z - from.z) - (lo + hi) / 2) + Math.abs(d.y - from.y) * 6; if (r < v && d.street !== last) { v = r; best = d; } } }
  return best && { ...best, no: 1 + Math.floor(rnd() * 58) };
}

export function load(store, key = 'lr.courier') { try { const s = JSON.parse(store?.getItem(key) ?? '{}'); return { done: +s.done || 0, stars: +s.stars || 0, best: +s.best || 0 }; } catch { return { done: 0, stars: 0, best: 0 }; } }

/** The round. saved: {done, stars, best}; save(state) is called after each delivery. */
export function createCourier(saved = {}, save = () => {}, rnd = Math.random) {
  const S = { order: null, done: saved.done || 0, stars: saved.stars || 0, best: saved.best || 0, streak: 0, round: 0, last: null };
  return {
    state: S,
    /** Take an order at a stall. door: {x, y, z, street, no}. */
    pickup(from, door) { if (S.order || !door) return null; const d = Math.hypot(door.x - from.x, door.z - from.z); S.order = { ...door, name: NAMES[Math.floor(rnd() * NAMES.length)], heat: 100, T: allowance(d), d0: d, cold: false, dropped: 0 }; return S.order; },
    drop() { const o = S.order; if (!o) return false; o.heat = Math.max(0, o.heat - DROP); o.dropped++; return true; },
    /** now: {x, y, z, speed, weather}. Returns null, {type:'cold'} once, or {type:'delivered', stars, heat, order, streak, line}. */
    step(dt, now) {
      const o = S.order; if (!o) return null; o.heat = Math.max(0, o.heat - coolRate(o.T, now.speed, now.weather) * dt);
      if (Math.hypot(o.x - now.x, o.z - now.z) < REACH && Math.abs(o.y - now.y) < 6 && now.speed < 5) {
        const n = stars(o.heat), l = THANKS[n]; S.order = null; S.done++; S.stars += n; S.round++; S.last = o.street; S.streak = n >= 2 ? S.streak + 1 : 0; S.best = Math.max(S.best, S.streak); if (n < 2) S.round = 0;
        save({ done: S.done, stars: S.stars, best: S.best }); return { type: 'delivered', stars: n, heat: o.heat, order: o, streak: S.streak, line: l[Math.floor(rnd() * l.length)] };
      }
      if (o.heat <= 0 && !o.cold) { o.cold = true; return { type: 'cold' }; }
      return null;
    },
    cancel() { const o = S.order; S.order = null; S.streak = 0; S.round = 0; return o; },
  };
}
