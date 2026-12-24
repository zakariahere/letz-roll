// Traffic signal timing. The GLSL twin of `lensOn` lives in material.js: change both together.
export const CYCLE = 44, GREEN = 18, AMBER = 21;
const mod = (a, n) => ((a % n) + n) % n;
/** Phase offset of one approach: the two axes of a junction run half a cycle apart. */
export const phaseOf = (offset, group) => mod(offset + group * CYCLE / 2, CYCLE);
/** Colour shown to vehicles at time t (seconds) for an approach phase. */
export function vehicleState(t, phase) { const p = mod(t + phase, CYCLE); return p < GREEN ? 'green' : p < AMBER ? 'amber' : 'red'; }
/** People may cross this approach only while its vehicles are held, with a clearance margin at both ends. */
export function walkState(t, phase) { const p = mod(t + phase, CYCLE); return p > GREEN + 5 && p < CYCLE - 8 ? 'green' : 'red'; }

const VEH = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service)/;
/**
 * Group mapped signal nodes into junctions and work out which way each one faces.
 * Returns { junctions:[{x,z,offset,axis}], heads:[{x,y,z,yaw (travel direction),phase,junction,road}] }.
 */
export function planSignals(world) {
  const at = new Map(), degree = new Map(), key = (x, z) => Math.round(x * 5) + ',' + Math.round(z * 5);
  for (const r of world.roads) { if (!VEH.test(r.k) || r.tunnel || r.area) continue; const major = r.k !== 'service';
    r.n.forEach((n, i) => { const e = (i > 0) + (i < r.n.length - 1); if (major) degree.set(n, (degree.get(n) ?? 0) + e); const k = key(r.p[i * 3], r.p[i * 3 + 2]); (at.get(k) ?? at.set(k, []).get(k)).push([r, i]); }); }
  const byNode = new Map(); for (const list of at.values()) for (const [r, i] of list) (byNode.get(r.n[i]) ?? byNode.set(r.n[i], []).get(r.n[i])).push([r, i]);
  /** Metres to the next junction when leaving vertex i of road r in direction s (±1). */
  const reach = (r, i, s) => { let d = 0; for (let hop = 0; hop < 60; hop++) { const j = i + s; if (j < 0 || j >= r.n.length) { const nx = (byNode.get(r.n[i]) ?? []).find(([q]) => q !== r && q.k !== 'service'); if (!nx) return 1e3; [r, i] = nx; s = i === 0 ? 1 : -1; if (i > 0 && i < r.n.length - 1) return d; continue; } d += Math.hypot(r.p[j * 3] - r.p[i * 3], r.p[j * 3 + 2] - r.p[i * 3 + 2]); i = j; if ((degree.get(r.n[i]) ?? 0) >= 3) return d; if (d > 70) return 1e3; } return 1e3; };
  const nodes = [];
  for (const p of world.points) { if (p.v !== 'traffic_signals') continue; let hit = null; const kx = Math.round(p.x * 5), kz = Math.round(p.z * 5); for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) hit = at.get((kx + a) + ',' + (kz + b)); if (!hit) continue;
    const [r, i] = hit.find(([r]) => r.k !== 'service') ?? hit[0], n = r.n.length - 1, a = Math.max(0, i - 1), b = Math.min(n, i + 1), yaw = Math.atan2(r.p[b * 3] - r.p[a * 3], r.p[b * 3 + 2] - r.p[a * 3 + 2]);
    const f = reach(r, i, 1), k = reach(r, i, -1), one = r.oneway === 'yes' ? 1 : r.oneway === '-1' ? -1 : 0;
    const dirs = one ? [one] : f > 900 && k > 900 || Math.abs(f - k) < 3 ? [1, -1] : [f < k ? 1 : -1];
    nodes.push({ x: p.x, y: r.p[i * 3 + 1], z: p.z, r, yaw, dirs, ahead: Math.min(f, k) }); }
  const junctions = [];
  for (const n of nodes) { let best = null, bd = 42; for (const j of junctions) { const d = Math.hypot(j.x - n.x, j.z - n.z); if (d < bd) { bd = d; best = j; } } if (!best) junctions.push(best = { x: n.x, z: n.z, nodes: [] }); best.nodes.push(n); best.x += (n.x - best.x) / best.nodes.length; best.z += (n.z - best.z) / best.nodes.length; n.j = best; }
  const heads = [];
  for (const j of junctions) { j.nodes.sort((a, b) => b.r.w - a.r.w); j.axis = j.nodes[0].yaw; j.offset = mod(Math.round(j.x * .021 + j.z * .017) * 4, CYCLE); for (const n of j.nodes) for (const s of n.dirs) { const yaw = s > 0 ? n.yaw : n.yaw + Math.PI, group = Math.abs(Math.cos(yaw - j.axis)) > .707 ? 0 : 1; heads.push({ x: n.x, y: n.y, z: n.z, yaw, group, phase: phaseOf(j.offset, group), junction: j, road: n.r }); } delete j.nodes; }
  return { junctions, heads };
}
/** Build the lookup used by other modules: which light does a vehicle at (x,z) obey? */
export function signalQuery({ junctions }, clock, roadYaw) {
  const cells = new Map(), C = 60; for (const j of junctions) { const k = Math.floor(j.x / C) + ',' + Math.floor(j.z / C); (cells.get(k) ?? cells.set(k, []).get(k)).push(j); }
  const junctionAt = (x, z, r = 50) => { let b = null, bd = r; const i = Math.floor(x / C), k = Math.floor(z / C); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const j of cells.get((i + a) + ',' + (k + c)) ?? []) { const d = Math.hypot(j.x - x, j.z - z); if (d < bd) { bd = d; b = j; } } return b; };
  const phaseAt = (x, z, yaw) => { const j = junctionAt(x, z); if (!j) return null; const y = yaw ?? roadYaw(x, z) ?? j.axis; return phaseOf(j.offset, Math.abs(Math.cos(y - j.axis)) > .707 ? 0 : 1); };
  return { junctionAt, signalState: (x, z, yaw) => { const p = phaseAt(x, z, yaw); return p === null ? null : vehicleState(clock(), p); }, walkSignal: (x, z, yaw) => { const p = phaseAt(x, z, yaw); return p === null ? null : walkState(clock(), p); } };
}
