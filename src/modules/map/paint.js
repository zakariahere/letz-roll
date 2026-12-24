// Draws the city as a map on any 2D canvas, from world data only. Shared by the full map (map.js) and the minimap (hud.js).
const WATER = /^(water|basin)$/, AREA = { park: '#2d5a4e', garden: '#2d5a4e', grass: '#2a4d4a', meadow: '#2a4d4a', scrub: '#28504a', forest: '#1f463f', orchard: '#28504a', vineyard: '#33594a', allotments: '#335348', cemetery: '#38564f', farmland: '#35504a', pitch: '#3b6b58', playground: '#3f6156', flowerbed: '#3a6152', square: '#51647c', railway: '#28384d', industrial: '#2b3c52', construction: '#33435a', water: '#4a9cc9' };
export const C = { deep: '#0f1c2d', land: '#25374e', house: '#41566f', houseLine: '#5d7590', gold: '#c6994a', tram: '#f0606a', water: '#4a9cc9', wall: '#8b98a8' };
// kind → [colour, casing, min px, min scale (px per metre), order]
const ROAD = { motorway: ['#e9c070', '#16263a', 2.4, 0, 9], trunk: ['#e9c070', '#16263a', 2.4, 0, 9], primary: ['#e6cb93', '#16263a', 1.7, 0, 8], secondary: ['#d9cdb0', '#16263a', 1.3, 0, 7], tertiary: ['#c3cdd8', '#16263a', 1, 0, 6], residential: ['#a9b8c8', '#1a2b40', .7, .13, 5], unclassified: ['#a9b8c8', '#1a2b40', .7, .13, 5], living_street: ['#a9b8c8', '#1a2b40', .7, .2, 5], pedestrian: ['#b9c4d2', '#1a2b40', .8, .2, 4], cycleway: ['#8fc3df', null, .7, .5, 3], service: ['#7e91a8', null, .6, .45, 2], track: ['#8d9b8f', null, .7, .6, 1], path: ['#8d9b8f', null, .7, .6, 1], footway: ['#8696a9', null, .6, .7, 1], steps: ['#b9a98c', null, .8, .7, 1] };
const cls = k => ROAD[k] ?? ROAD[k.replace('_link', '')];

/** Flat list of drawables with bounding boxes. Built once per world. */
const memo = new WeakMap();
export function indexWorld(world, claimed = new Set()) {
  let ix = memo.get(world); if (ix) return ix;
  const box = (p, s, w = 0) => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += s) { const x = p[i], z = p[i + s - 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } return [x0 - w, z0 - w, x1 + w, z1 + w]; };
  const areas = world.areas.filter(a => AREA[a.k]).map(a => ({ o: a, b: box(a.p, 2), c: AREA[a.k], w: WATER.test(a.k) })).sort((p, q) => (p.w - q.w) || q.o.a - p.o.a);
  for (const r of world.roads) if (r.area) areas.push({ o: { p: flat(r.p) }, b: box(r.p, 3), c: AREA.square });
  const roads = new Map(), bridges = new Map(), tunnels = [], rail = [], tram = [];
  for (const r of world.roads) { const it = { o: r, b: box(r.p, 3, r.w / 2) }; if (r.k === 'tram') { tram.push(it); continue; } if (/^(rail|funicular)$/.test(r.k)) { if (!r.tunnel) rail.push(it); continue; } if (r.area) continue; const k = cls(r.k) ? r.k.replace('_link', '') : 'path'; if (r.tunnel) { if (ROAD[k][4] > 2) tunnels.push(it); continue; } const m = r.bridge ? bridges : roads; (m.get(k) ?? m.set(k, []).get(k)).push(it); }
  const streams = [], walls = []; for (const l of world.lines) { if (l.tunnel) continue; if (/^(river|stream|canal|weir)$/.test(l.k)) streams.push({ o: l, b: box(l.p, 3, 3) }); else if (/^(city_wall|cliff|retaining_wall)$/.test(l.k)) walls.push({ o: l, b: box(l.p, 3, 1) }); }
  const houses = [], gold = []; for (const b of world.buildings) (claimed.has(b.i) ? gold : houses).push({ o: b, b: b.bb ?? box(b.p, 2) });
  memo.set(world, ix = { areas, roads, bridges, tunnels, rail, tram, streams, walls, houses, gold, shade: null }); return ix;
}
const flat = p => { const o = []; for (let i = 0; i < p.length; i += 3) o.push(p[i], p[i + 2]); return o; };

/** Light from the north-west over the real terrain: this is what makes the gorges readable. Returns RGBA for m × m pixels. */
export function hillshade(world, m = 1200) {
  const { n, cell, terrainScale } = world.meta, T = world.terrain, q = n / m, out = new Uint8ClampedArray(m * m * 4), k = terrainScale / (2 * q * cell);
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const a = Math.min(m - 1, i + 1) * q, b = Math.max(0, i - 1) * q, c = Math.min(m - 1, j + 1) * q * n, d = Math.max(0, j - 1) * q * n, dx = (T[j * q * n + a] - T[j * q * n + b]) * k, dz = (T[c + i * q] - T[d + i * q]) * k;
    const l = (dx * .62 + dz * .62 + .48) / Math.sqrt(1 + dx * dx + dz * dz) - .48, o = (j * m + i) * 4, up = l > 0; out[o] = up ? 214 : 5; out[o + 1] = up ? 226 : 11; out[o + 2] = up ? 240 : 20; out[o + 3] = up ? Math.min(85, l * 200) : Math.min(165, -l * 330);
  }
  return out;
}
function shadeOf(ix, world) { if (ix.shade) return ix.shade; const m = 1200, c = document.createElement('canvas'); c.width = c.height = m; c.getContext('2d').putImageData(new ImageData(hillshade(world, m), m, m), 0, 0); return ix.shade = c; }

/** Paints the view centred on (x,z) at `s` device pixels per metre. A generator: every yield is a good place to take a break. */
export function* paint(g, world, claimed, { x, z, s, w, h }) {
  const ix = indexWorld(world, claimed), X0 = x - w / 2 / s, X1 = x + w / 2 / s, Z0 = z - h / 2 / s, Z1 = z + h / 2 / s, px = 1 / s, see = i => i.b[0] < X1 && i.b[2] > X0 && i.b[1] < Z1 && i.b[3] > Z0;
  const world2 = () => g.setTransform(s, 0, 0, s, w / 2 - x * s, h / 2 - z * s), ring = p => { g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }, line = p => { g.moveTo(p[0], p[2]); for (let i = 3; i < p.length; i += 3) g.lineTo(p[i], p[i + 2]); };
  const poly = o => { ring(o.p); if (o.h) for (const q of o.h) ring(q); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.deep; g.fillRect(0, 0, w, h); world2(); g.fillStyle = C.land; g.fillRect(-2400, -2400, 4800, 4800); g.lineJoin = g.lineCap = 'round';
  g.save(); g.beginPath(); g.rect(-2400, -2400, 4800, 4800); g.clip();
  const areas = ix.areas.filter(see); let water = false; const relief = () => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = s > 3 ? .6 : 1; g.drawImage(shadeOf(ix, world), -2400, -2400, 4800, 4800); g.globalAlpha = 1; };
  for (const a of areas) { if (a.w && !water) { relief(); water = true; } g.fillStyle = a.c; g.beginPath(); poly(a.o); g.fill('evenodd'); } if (!water) relief(); yield;
  g.strokeStyle = C.water; g.lineWidth = Math.max(1.6, px * .9); g.beginPath(); for (const l of ix.streams) if (see(l)) line(l.o.p); g.stroke();
  if (s > .5) { g.strokeStyle = C.wall; g.globalAlpha = .5; g.lineWidth = Math.max(.7, px * .8); g.beginPath(); for (const l of ix.walls) if (see(l)) line(l.o.p); g.stroke(); g.globalAlpha = 1; } yield;
  const strokes = (m, deck) => {
    const ks = [...m.keys()].filter(k => s >= ROAD[k][3]).sort((a, b) => ROAD[a][4] - ROAD[b][4]), groups = [];
    for (const k of ks) { const by = new Map(); for (const r of m.get(k)) if (see(r)) { const q = Math.round(r.o.w); (by.get(q) ?? by.set(q, []).get(q)).push(r); } for (const [q, a] of by) groups.push([k, q, a]); }
    for (const pass of [0, 1]) for (const [k, q, a] of groups) { const R = ROAD[k], lw = Math.max(q * .92, R[2] * px * (s > .9 ? 1.4 : 1)); if (!pass) { if (!R[1] && !deck) continue; g.strokeStyle = deck ? '#0c1726' : R[1]; g.lineWidth = lw + Math.min(2.4, px * (deck ? 3 : 1.8)); } else { g.strokeStyle = R[0]; g.lineWidth = lw; if (k === 'steps') { g.setLineDash([.6, .6]); g.lineCap = 'butt'; } } if (deck) g.lineCap = pass ? 'round' : 'butt'; g.beginPath(); for (const r of a) line(r.o.p); g.stroke(); g.setLineDash([]); g.lineCap = 'round'; }
  };
  if (s > .3) { g.strokeStyle = '#5f7087'; g.lineWidth = Math.max(1.5, px); g.setLineDash([6, 6]); g.beginPath(); for (const r of ix.tunnels) if (see(r)) line(r.o.p); g.stroke(); g.setLineDash([]); }
  // houses go in small batches: one huge path is slow to fill and would show up as a stutter on the minimap
  const batch = function* (list, fill, edge) { let n = 0; const flush = () => { g.fillStyle = fill; g.fill('evenodd'); if (s > 1) { g.strokeStyle = edge; g.lineWidth = px * .8; g.stroke(); } }; g.beginPath(); for (const b of list) if (see(b)) { poly(b.o); if (++n % 180 === 0) { flush(); yield; g.beginPath(); } } flush(); };
  if (s > .16) yield* batch(ix.houses, C.house, C.houseLine); yield* batch(ix.gold, C.gold, '#f3d596'); yield;
  strokes(ix.roads, false); yield;
  g.strokeStyle = '#8c9db3'; g.lineWidth = Math.max(1.2, px * 1.1); g.beginPath(); for (const r of ix.rail) if (see(r)) line(r.o.p); g.stroke(); strokes(ix.bridges, true);
  g.strokeStyle = C.tram; g.lineWidth = Math.max(1.5, px * 1.5); g.beginPath(); for (const r of ix.tram) if (see(r)) line(r.o.p); g.stroke(); g.restore();
}
export function paintNow(g, world, claimed, v) { for (const _ of paint(g, world, claimed, v)); }
