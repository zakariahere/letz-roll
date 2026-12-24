// node tools/find.mjs "philharmonie" | node tools/find.mjs --near=-1000,600,80 [kind]   Look up real features and their local coordinates.
import fs from 'node:fs'; const R = f => JSON.parse(fs.readFileSync(new URL(`../public/world/${f}.json`, import.meta.url)));
const a = process.argv[2], near = a.startsWith('--near=') && a.slice(7).split(',').map(Number), re = near ? new RegExp(process.argv[3] ?? '.', 'i') : new RegExp(a.normalize('NFC'), 'i'), out = [];
const mid = (p, s) => { let x = 0, z = 0, n = p.length / s; for (let i = 0; i < p.length; i += s) { x += p[i]; z += p[i + s - 1]; } return [x / n, z / n]; };
const push = (type, o, x, z, extra) => { const txt = JSON.stringify(o.t ?? {}) + (o.name ?? '') + (o.k ?? '') + (o.v ?? '') + type; if (re.test(txt) && (!near || Math.hypot(x - near[0], z - near[1]) < near[2])) out.push(`${type} i=${o.i ?? ''} @${x.toFixed(1)},${z.toFixed(1)} ${o.name ?? o.t?.name ?? ''} ${extra}`); };
for (const b of R('buildings')) push('building', b, ...mid(b.p, 2), `base=${b.b} ground=${b.g} eave=${b.e} ridge=${b.r} area=${b.a} ${JSON.stringify(b.t ?? {})}`);
for (const r of R('roads')) push('road', r, ...mid(r.p, 3), `${r.k} w=${r.w} pts=${r.p.length / 3}${r.bridge ? ' BRIDGE' : ''}${r.tunnel ? ' TUNNEL' : ''}`);
const A = R('areas'); for (const r of A.areas) push('area', r, ...mid(r.p, 2), `${r.k} y=${r.y} area=${r.a}`); for (const r of A.lines) push('line', r, ...mid(r.p, 3), r.k);
for (const p of R('points')) push('point', p, p.x, p.z, `${p.k}=${p.v} y=${p.y}`);
console.log(out.slice(0, 60).join('\n') + (out.length > 60 ? `\n… ${out.length} matches` : ''));
