// Map lettering: quarters, parks, landmarks and streets, placed greedily so that nothing overlaps.
export const SIGN = 'Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif', PROSE = '"Sitka Text", "Iowan Old Style", Charter, Constantia, Georgia, serif';
const NICE = { 'Gëlle Fra': 0, 'Palais Grand Ducal': 'Grand-Ducal Palace', MUDAM: 'Mudam' };
export function createLabels(world, claimed) {
  const mid = p => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); } return [(x0 + x1) / 2, (z0 + z1) / 2]; };
  const L = [], seen = new Set();
  for (const p of world.points) if (p.k === 'place' && p.name && p.v !== 'city') { const q = p.v === 'suburb'; L.push({ t: p.name, x: p.x, z: p.z, pr: q ? 0 : 5, lo: q ? 0 : 1, hi: q ? 3 : 9, sz: q ? 17 : 12, f: SIGN, c: q ? '#ffffff' : '#c8d4e2', w: q ? 600 : 400 }); }
  for (const b of world.buildings) { const n = b.t?.name; if (!n || !(claimed.has(b.i) || (b.a > 1800 && /museum|theatre|station|library|university|college|hospital|cathedral|church/.test(`${b.t.tourism} ${b.t.amenity} ${b.t.building}`))) || seen.has(n)) continue; seen.add(n); const [x, z] = mid(b.p), g = claimed.has(b.i); L.push({ t: NICE[n] || n, x, z, pr: g ? 1 : 4, lo: g ? (b.a > 1500 ? .3 : .75) : .9, hi: 99, sz: 12.5, f: PROSE, c: g ? '#ffdc9a' : '#e3e8ee', w: 600 }); }
  for (const a of world.areas) if (a.name && /^(park|cemetery|square|water)$/.test(a.k) && a.a > 700 && !seen.has(a.name)) { seen.add(a.name); const [x, z] = mid(a.p); if (a.k === 'water' && a.a > 1e5) continue; L.push({ t: a.name, x, z, pr: 3, lo: a.a > 5e4 ? .28 : a.a > 8000 ? .6 : 1.3, hi: 99, sz: 12, f: PROSE, c: a.k === 'square' ? '#dfe6ee' : '#a9dcc2', w: 400, it: true }); }
  const done = new Map(); for (const p of world.points) if (p.v === 'tram_stop' && p.name) { const n = p.name.split(' / ')[0]; if (done.has(n)) continue; done.set(n, 1); L.push({ t: n, x: p.x, z: p.z, dy: 13, pr: 4, lo: .8, hi: 99, sz: 11, f: SIGN, c: '#ffb3b8', w: 400, tram: 1 }); }
  L.sort((a, b) => a.pr - b.pr);
  const S = [], RANK = { primary: 0, trunk: 0, motorway: 0, secondary: 1, tertiary: 1, residential: 2, unclassified: 2, living_street: 2, pedestrian: 2 };
  for (const r of world.roads) { if (!r.name || r.tunnel || RANK[r.k] === undefined) continue; // the straightest long piece carries the name
    let len = 0; for (let i = 3; i < r.p.length; i += 3) len += Math.hypot(r.p[i] - r.p[i - 3], r.p[i + 2] - r.p[i - 1]); if (len < 30) continue; let run = 0, k = 3; for (; k < r.p.length; k += 3) { const d = Math.hypot(r.p[k] - r.p[k - 3], r.p[k + 2] - r.p[k - 1]); if (run + d >= len / 2 || k + 3 >= r.p.length) { const t = d ? Math.min(1, (len / 2 - run) / d) : 0; let a = Math.atan2(r.p[k + 2] - r.p[k - 1], r.p[k] - r.p[k - 3]); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI; S.push({ t: r.name, x: r.p[k - 3] + (r.p[k] - r.p[k - 3]) * t, z: r.p[k - 1] + (r.p[k + 2] - r.p[k - 1]) * t, a, len, rk: RANK[r.k] }); break; } run += d; } }
  S.sort((a, b) => a.rk - b.rk || b.len - a.len);
  const boxes = [], wid = new Map(), last = new Map();
  /** to(x, z) → screen px. `keep` are boxes the labels must avoid. */
  return function draw(g, W, H, s, to, keep = []) {
    boxes.length = 0; boxes.push(...keep); last.clear(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let font = '';
    const setF = f => { if (f !== font) g.font = font = f; }, width = t => { const k = font + t; let w = wid.get(k); if (w === undefined) wid.set(k, w = g.measureText(t).width); return w; };
    const free = (x, y, w, h) => { for (const b of boxes) if (Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < b[3] + h) return false; boxes.push([x, y, w, h]); return true; };
    const ink = (t, x, y, c, lw = 3.5) => { g.lineWidth = lw; g.strokeStyle = 'rgba(13,24,39,.88)'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    for (const l of L) { if (s < l.lo || s > l.hi) continue; let [x, y] = to(l.x, l.z); y += l.dy ?? 0; if (x < -80 || y < -20 || x > W + 80 || y > H + 20) continue; setF(`${l.it ? 'italic ' : ''}${l.w} ${l.sz}px ${l.f}`); const w = width(l.t) / 2; if (!free(x, y, w + 6, l.sz * .62 + 2)) continue; ink(l.t, x, y, l.c); if (l.tram) { g.fillStyle = '#f0606a'; g.beginPath(); g.arc(x, y - l.dy, 3, 0, 7); g.fill(); } }
    if (s < .75) return;
    setF(`400 11.5px ${SIGN}`); for (const r of S) { if (s < [.75, 1.15, 1.7][r.rk]) continue; const [x, y] = to(r.x, r.z); if (x < 0 || y < 0 || x > W || y > H) continue; const w = width(r.t); if (w > r.len * s * 1.5 + 12) continue; const q = last.get(r.t); if (q && q.some(p => Math.hypot(p[0] - x, p[1] - y) < 330)) continue; const ca = Math.abs(Math.cos(r.a)), sa = Math.abs(Math.sin(r.a)); if (!free(x, y, (w * ca + 12 * sa) / 2 + 2, (w * sa + 12 * ca) / 2 + 2)) continue; (q ?? last.set(r.t, []).get(r.t)).push([x, y]); g.save(); g.translate(x, y); g.rotate(r.a); ink(r.t, 0, .5, '#f3f6fa', 3); g.restore(); }
  };
}
