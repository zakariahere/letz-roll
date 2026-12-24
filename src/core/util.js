export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const dampAngle = (a, b, k, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Deterministic random stream: seed with an OSM id so the city looks the same on every visit. */
export function rng(seed) { let s = (seed ^ 0x9e3779b9) >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function emitter() { const m = new Map(); return { on(e, f) { (m.get(e) ?? m.set(e, new Set()).get(e)).add(f); return () => m.get(e).delete(f); }, emit(e, d) { for (const f of m.get(e) ?? []) try { f(d); } catch (err) { console.error(`[event ${e}]`, err); } } }; }
