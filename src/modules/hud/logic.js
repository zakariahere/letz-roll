// HUD logic without DOM or three.js: where am I, clock text, bearings, analogue stick to key presses. Tested in tests/hud-map.test.mjs.
/** Luxembourgish quarter names, as on the city's bilingual street plates. */
const LB = { 'Ville Haute': 'Uewerstad', Gare: 'Garer Quartier', Grund: 'Gronn', Pfaffenthal: 'Pafendall', Limpertsberg: 'Lampertsbierg', Kirchberg: 'Kierchbierg', Bonnevoie: 'Bouneweg', Hollerich: 'Hollerech', Cents: 'Zens', Neudorf: 'Neiduerf', Eich: 'Eech', Dommeldange: 'Dummeldeng', Weimerskirch: 'Weimeschkierch', 'Pulvermühle': 'Polfermillen', Weimershof: 'Weimeschhaff' };
export const lbName = n => LB[n] ?? '';
const TAU = Math.PI * 2, RAIL = /^(rail|tram|funicular)$/, GREEN = /^(park|garden|cemetery|square)$/;
export const fmtTime = t => { const m = Math.floor((((t % 24) + 24) % 24) * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const fmtClock = s => { const v = Math.ceil(Math.abs(s)); return `${s < 0 ? '+' : ''}${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
export const fmtDist = d => d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
/** Compass bearing (0 north, clockwise) of the direction dx, dz. */
export const bearing = (dx, dz) => (Math.atan2(dx, -dz) + TAU) % TAU;
/** Signed difference a - b in (-π, π]. */
export const turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
/** Dead zone and curve for one stick axis, then pulses so that an on/off key gives analogue steering. */
export function pulse() { let acc = 0; return v => { const a = Math.max(0, Math.abs(v) - .16) / .84; if (!a) { acc = 0; return 0; } acc += Math.min(1, a * 1.15); if (acc < 1) return 0; acc -= 1; return v < 0 ? -1 : 1; }; }

/** Answers "what street and quarter is this?" for the plate, the map and the help text. */
export function createWhere(world, ground) {
  const quarters = world.points.filter(p => p.k === 'place' && (p.v === 'suburb' || p.name === 'Rham')), greens = []; quarters.push({ name: 'Kirchberg', x: 40, z: -340 }); // the map puts Kirchberg's name 1.5 km away from its western end
  for (const a of world.areas) if (a.name && GREEN.test(a.k)) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < a.p.length; i += 2) { x0 = Math.min(x0, a.p[i]); x1 = Math.max(x1, a.p[i]); z0 = Math.min(z0, a.p[i + 1]); z1 = Math.max(z1, a.p[i + 1]); } greens.push({ a, x0, z0, x1, z1 }); }
  greens.sort((p, q) => p.a.a - q.a.a);
  /** Nearest quarter. The valley quarters end where the cliffs begin: above them it is the upper town or the plateau. */
  const VALLEY = /^(Grund|Pfaffenthal|Clausen)$/, quarter = (x, z) => { let b = '', bd = 1e12; const high = ground.terrain(x, z) > 45; for (const q of quarters) { if (high && VALLEY.test(q.name)) continue; const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = q.name; } } return b; };
  const green = (x, z) => { for (const g of greens) if (x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1 && inRing(g.a.p, x, z)) return g.a.name; return ''; };
  /** Nearest named street within r. With y, streets on another level (under or over a bridge) do not count. */
  function street(x, z, r = 30, y) {
    let name = '', bd = r; for (const g of [ground.roadGrid, ground.decks]) for (const s of g.query(x, z, r)) { if (!s.r.name || RAIL.test(s.r.k)) continue; const { t, d } = ground.project(s, x, z), e = Math.max(0, d - s.hw); if (e >= bd || (y !== undefined && Math.abs(s.y0 + (s.y1 - s.y0) * t - y) > 5)) continue; bd = e; name = s.r.name; }
    return { name, d: bd };
  }
  /** Best short name: the street you are on, else the park or square, else a street close by. */
  function name(x, z, y) { const s = street(x, z, 30, y); return (s.name && s.d < 2.5 ? s.name : green(x, z) || (s.d < 25 ? s.name : '')) || ''; }
  return { quarter, green, street, name };
}
/** Only lets a value through after it was seen `n` times in a row, so the plate does not flicker at crossings. When everything keeps changing it still moves on after `most` tries. */
export function debounce(n = 2, most = 4) { let cur, cand, k = 0, miss = 0; return v => { if (v === cur) { k = miss = 0; cand = v; return cur; } miss++; if (v === cand) k++; else { cand = v; k = 1; } if (cur === undefined || k >= n || miss >= most) { cur = v; k = miss = 0; } return cur; }; }

/** The saved last position, or null when it is missing, broken or off the map. */
export function readLast(json) { let o = null; try { o = JSON.parse(json); } catch { return null; } return o && [o.x, o.y, o.z, o.yaw].every(Number.isFinite) && Math.max(Math.abs(o.x), Math.abs(o.z)) < 2380 ? { x: o.x, y: o.y, z: o.z, yaw: o.yaw, name: typeof o.name === 'string' ? o.name.slice(0, 40) : '' } : null; }
export const STARTS = [
  { id: 'armes', name: "Place d'Armes", lb: 'Plëss', at: [-985, 520] },
  { id: 'grund', name: 'Grund', lb: 'Gronn', at: [-505, 690] },
  { id: 'kirchberg', name: 'Kirchberg', lb: 'Kierchbierg', at: [-100, -420] },
  { id: 'gare', name: 'Gare', lb: 'Garer Quartier', at: [-700, 1735] },
];
/** Fast-travel stops: starts, viewpoints (merged when closer than 70 m) and bike-share docks. */
export function createStops(world, where) {
  const out = STARTS.map(s => ({ kind: 'start', name: s.name, x: s.at[0], z: s.at[1] })), seen = [], used = new Set();
  for (const p of world.points.filter(p => p.v === 'viewpoint').sort((a, b) => (b.name ? 1 : 0) - (a.name ? 1 : 0))) {
    if (Math.max(Math.abs(p.x), Math.abs(p.z)) > 2380 || seen.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 70)) continue; seen.push(p);
    const on = p.name || where.name(p.x, p.z), n0 = on || where.street(p.x, p.z, 120).name || where.quarter(p.x, p.z); let n = on ? n0 : `Near ${n0}`; if (used.has(n)) n = `${n}, ${where.quarter(p.x, p.z)}`; let m = n, i = 2; while (used.has(m)) m = `${n} ${i++}`; used.add(m); out.push({ kind: 'view', name: m, x: p.x, z: p.z });
  }
  const docks = world.points.filter(p => p.v === 'bicycle_rental' && Math.max(Math.abs(p.x), Math.abs(p.z)) < 2380).map(p => ({ kind: 'dock', name: p.name || where.name(p.x, p.z) || 'Vel’OH dock', x: p.x, z: p.z, n: +p.capacity || 0 })).sort((a, b) => a.name.localeCompare(b.name));
  return [...out.slice(0, STARTS.length), ...out.slice(STARTS.length).sort((a, b) => a.name.replace('Near ', '').localeCompare(b.name.replace('Near ', ''))), ...docks];
}
/** For searching: lower case, no accents, one kind of apostrophe. */
export const fold = s => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘`]/g, "'");
/** Places only the search box offers: quarters, landmark buildings, and each street once, at the middle of its longest piece. */
export function createPlaces(world, claimed = new Set()) {
  const out = [], seen = new Set(), inside = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 2380, add = (kind, name, x, z) => { if (name && inside(x, z) && !seen.has(kind + name)) { seen.add(kind + name); out.push({ kind, name, x, z }); } };
  for (const p of world.points) if (p.k === 'place' && p.v !== 'city') add('quarter', p.name, p.x, p.z);
  for (const b of world.buildings) if (b.t?.name && claimed.has(b.i)) { let x = 0, z = 0; for (let i = 0; i < b.p.length; i += 2) { x += b.p[i]; z += b.p[i + 1]; } add('sight', b.t.name, x * 2 / b.p.length, z * 2 / b.p.length); }
  const best = new Map(); for (const r of world.roads) { if (!r.name || r.tunnel || RAIL.test(r.k) || r.k === 'steps') continue; let l = 0; for (let i = 3; i < r.p.length; i += 3) l += Math.hypot(r.p[i] - r.p[i - 3], r.p[i + 2] - r.p[i - 1]); const k = Math.floor(r.p.length / 6) * 3; if (l > (best.get(r.name)?.l ?? 0) && inside(r.p[k], r.p[k + 2])) best.set(r.name, { l, x: r.p[k], z: r.p[k + 2] }); }
  for (const [n, q] of [...best].sort((a, b) => a[0].localeCompare(b[0]))) add('street', n, q.x, q.z); return out;
}
