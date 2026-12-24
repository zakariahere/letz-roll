// Decides what each building is: measured heights cleaned up, a style, floors, colours. Pure logic, no three.js.
import { rng } from '../../core/util.js';

export const STYLE = { house: 0, historic: 1, belle: 2, apart: 3, grid: 4, ribbon: 5, glass: 6, shed: 7, hall: 8, church: 9, glasshouse: 10, canopy: 11 };
export const ROOF = { slate: 0, tile: 1, zinc: 2, gravel: 3, green: 4, membrane: 5 };
const lin = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
export const hex = h => [lin((h >> 16 & 255) / 255), lin((h >> 8 & 255) / 255), lin((h & 255) / 255)];
const PAL = {
  historic: [0xefe5cf, 0xe8d6b0, 0xe3c896, 0xf3ecdd, 0xe2c4ab, 0xd9ad95, 0xe9dec9, 0xd9c8a6, 0xf5f0e5, 0xdcb880, 0xd8ccb8, 0xd0d2c6, 0xf1e9da, 0xe6d9c2],
  belle: [0xeadcc0, 0xf1e8d6, 0xdcc8a4, 0xe5cfae, 0xd8b59a, 0xc9b594, 0xf4eee2, 0xd9d3c6, 0xb98a72, 0xe6c79a, 0xcbd0cb, 0xd2bfa8],
  house: [0xf3eee3, 0xeee4cf, 0xe8d9ba, 0xf6f3ec, 0xe3d3c0, 0xdfd9cd, 0xead0a8, 0xd9c7a8, 0xe9ddd4, 0xd5d8d4],
  apart: [0xefe9dd, 0xe2dccf, 0xd8cdb8, 0xf2efe8, 0xcfc8bb, 0xe4d3b6, 0xd4b79a, 0xc4c3bd],
  grid: [0xdbcdb0, 0xcdbd9e, 0xe4dccb, 0xbfb8aa, 0xd9d6cf, 0xb8a78c, 0xc9c6c0], ribbon: [0xdedbd3, 0xc8c6c1, 0xe9e6df, 0xb9b3a7, 0xcfc4ae], glass: [0x7f8a92, 0x59646c, 0xa7adb0, 0x4c5358, 0xb9a98a],
  shed: [0xd9d2c4, 0xc7bfae, 0xe5dfd2, 0xb5aa98, 0x9d8f7c], hall: [0xb8bcbd, 0x9aa1a4, 0xd3d3cf, 0x8a8f8c, 0xc7bda8], church: [0xcdb88f, 0xd6c5a2, 0xbfa981], glasshouse: [0xe8ece8], canopy: [0xcfd2d2],
};
const STONE = [0xcdbb99, 0xd8c8a9, 0xc2b192, 0xddd0b5], SHUT = [0x3f5a4a, 0x6b3b32, 0x46586a, 0xe9e6dd, 0x5c4a3a, 0x7d8a86, 0x2f4238], DOOR = [0x3b2a20, 0x2e4236, 0x4d2620, 0x26313c, 0x5b4630, 0x1f2224];
const SHOPC = [0x26364a, 0x2f4a3c, 0x6a2c2c, 0x3a3d40, 0xd9d2c0, 0xc9b58c, 0x8c9a8a, 0x5a3f2c, 0x1f2224, 0xe6e2d8, 0x4a5f6e];
const SLATE = [0x4d535c, 0x565b63, 0x474c54, 0x5e6165, 0x50565f], TILE = [0x8a4c38, 0x7a4636, 0x9a5b42, 0x6b4438], pick = (a, r) => a[Math.floor(r() * a.length) % a.length];
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

export function zoneOf(x, z) {
  const near = (a, b, r) => (x - a) ** 2 + (z - b) ** 2 < r * r;
  if ((x > -1310 && x < -540 && z > 130 && z < 800) || near(-513, 640, 270) || near(-20, 300, 330) || near(-640, 110, 270)) return 'old';
  if ((x > -1560 && x < -470 && z > 880 && z < 1950) || (x > -2050 && x < -980 && z > -1050 && z <= 130)) return 'belle';
  if ((x > -420 && z < -230 && !near(1285, -700, 330) && !near(1027, -200, 380)) || (x > -1500 && x < -1290 && z > 130 && z < 880)) return 'office';
  return 'suburb';
}

/** Cleaned heights: LiDAR eaves on big modern blocks often catch a canopy or podium instead of the main roof. */
export function heights(b, zone) {
  const t = b.t ?? {}, k = t.building ?? '', g = b.g; let e = b.e, r = Math.max(b.r, b.e), up = 0; const H = e - g, R = r - e, lv = parseFloat(t['building:levels']) || 0;
  const church = /church|chapel|cathedral|synagogue|temple/.test(k) || t.amenity === 'place_of_worship', old = zone === 'old' || zone === 'belle';
  const shape = t['roof:shape'];
  if (church) { r = Math.min(r, e + 12); }
  else if (R > 4.5 && H < 5.5 && R > H * .9) {
    if (old && b.a < 1800 && shape !== 'flat') { e = g + (r - g) * .62; } else if (b.a < 260 && r - g < 11) { e = Math.max(e, r - 4.2); } else { up = 0; e = lv && lv * 3.3 < (r - g) ? Math.max(e, g + lv * 3.3) : r - .4; if (r - e > 3) up = r; r = Math.min(r, e + .4); }
  } else if (R > 7) { if (old && b.a < 900) r = e + 7; else { up = r; r = e + .5; } }
  if (e - g < 2.3) e = g + 2.3; r = Math.max(r, e);
  let pitched = r - e > 1.8 && shape !== 'flat';
  if (pitched && !church && b.a > 1100 && !old && r - e < 6) { up = r; r = e + .5; pitched = false; }
  return { e, r, up, pitched, church, levels: lv };
}

export function classify(b, zone, h, shop, party) {
  const t = b.t ?? {}, k = t.building ?? '', R = rng(b.i), H = h.e - b.g, a = b.a, am = t.amenity ?? '';
  const st = hash(t['addr:street'] ?? `${Math.round(b.p[0] / 90)}:${Math.round(b.p[1] / 90)}`), s1 = rng(st)();
  let s;
  const office = /office|commercial|government|public|civic|university|hospital|hotel|retail|parking|train_station|service|supermarket/.test(k) || /townhall|bank|courthouse|cinema|parking|hospital|university/.test(am) || t.tourism === 'hotel';
  if (k === 'roof' || k === 'bandstand') s = 'canopy'; else if (h.church) s = 'church'; else if (/greenhouse|glasshouse/.test(k)) s = 'glasshouse';
  else if (/garage|shed|hut|container|toilets/.test(k) || (H < 4.2 && a < 60)) s = 'shed'; else if (/industrial|warehouse|hangar|barn|sports|grandstand/.test(k) || (k === 'construction' && a > 300)) s = H > 15 ? (R() < .5 ? 'glass' : 'ribbon') : 'hall';
  else if (H > 34) s = R() < .6 ? 'glass' : 'grid';
  else if (zone === 'old') s = !h.pitched && (a > 420 || H > 15) ? (R() < .75 ? 'grid' : 'ribbon') : 'historic';
  else if (office || (zone === 'office' && a > 480 && !/house|terrace|apartments|residential/.test(k)) || (a > 1600 && !h.pitched && !/apartments|residential/.test(k))) s = zone === 'belle' && h.pitched ? 'belle' : (R() < .38 ? 'glass' : R() < .6 ? 'grid' : 'ribbon');
  else if (/school|kindergarten/.test(k)) s = h.pitched ? 'belle' : 'ribbon';
  else if (zone === 'belle') s = h.pitched ? (a < 650 ? 'belle' : 'apart') : H > 8 ? 'apart' : 'house';
  else if (/apartments/.test(k) || (H > 9.6 && a > 190)) s = h.pitched && s1 < .3 && a < 260 ? 'belle' : 'apart';
  else s = party && h.pitched && H > 6 && s1 < .5 ? 'belle' : 'house';
  const n0 = STYLE[s], wall = hex(pick(PAL[s], R)), f = .93 + R() * .12; for (let i = 0; i < 3; i++) wall[i] = Math.min(.93, wall[i] * f);
  { const l = wall[0] * .3 + wall[1] * .6 + wall[2] * .1, k = zone === 'old' ? .16 : .26; for (let i = 0; i < 3; i++) wall[i] += (l - wall[i]) * k; } // lime render is chalky, never candy
  const old = s === 'historic' || s === 'belle' || s === 'church';
  const o = { s, style: n0, wall, trim: old ? hex(pick(STONE, R)) : s === 'house' || s === 'apart' ? hex(R() < .6 ? 0xf4f1ea : 0xcfcac0) : hex(pick([0x4a4f53, 0x8d9294, 0x34383b, 0xb8b4aa], R)), door: hex(shop ? pick(SHOPC, R) : pick(DOOR, R)), frame: hex(old || s === 'house' ? (R() < .78 ? 0xf3f1ea : 0x5a4636) : R() < .5 ? 0x2c3033 : 0x8b8f91), shut: 0, arch: 0, reveal: .16, lit: .38, plinth: .6, surround: 0, zone, shop };
  if (s === 'belle' && R() < .16) { o.wall = hex(pick([0xa87562, 0xb58a70, 0x9d6b5b], R)); o.brick = 1; }
  if (s === 'grid' && zone === 'old') { o.wall = hex(pick([0xd9c7a2, 0xe0d3b8, 0xcdb98f], R)); }
  const col = t['building:colour']; if (/^#[0-9a-f]{6}$/i.test(col ?? '')) o.wall = hex(parseInt(col.slice(1), 16));
  // roof skin
  o.roofK = h.pitched ? (s === 'house' && R() < .3 ? ROOF.tile : s === 'hall' || s === 'shed' && R() < .5 ? ROOF.zinc : ROOF.slate) : (R() < (zone === 'office' ? .28 : .1) ? ROOF.green : R() < .6 ? ROOF.gravel : ROOF.membrane);
  o.roof = hex(o.roofK === ROOF.tile ? pick(TILE, R) : o.roofK === ROOF.slate ? pick(SLATE, R) : o.roofK === ROOF.zinc ? pick([0x7d868b, 0x6a7277, 0x8f9699], R) : o.roofK === ROOF.green ? pick([0x5d6b3c, 0x6a6f42, 0x74693f], R) : o.roofK === ROOF.gravel ? pick([0x9a958a, 0xa8a398, 0x87837a], R) : pick([0x5b5d5f, 0x77787a, 0x8e8d89], R));
  // window module: pitch, width, height, sill
  const j = R(), m = o.m = { historic: [2.25 + j * .45, 1.02, 1.72, .82], belle: [2.0 + j * .4, 1.08, 2.0, .7], house: [2.8 + j * .8, 1.3 + R() * .35, 1.32, .92], apart: [3.0 + j * .7, 1.75 + R() * .5, 1.5, .85], grid: [1.75 + j * 1.1, 1, 1.9, .65], ribbon: [1.35 + j * .5, 1, 1.65, .85], glass: [1.35 + j * .35, 1, 3, 0], shed: [3, 0, 0, 0], hall: [5.5, 5, 1.1, 2], church: [4.4, 1.35, 5, 2.2], glasshouse: [1.1, 1, 2, 0], canopy: [3, 0, 0, 0] }[s];
  if (s === 'grid') { m[1] = m[0] - .5 - R() * .35; o.reveal = .34; } if (s === 'historic') { o.reveal = .2; o.surround = R() < .82 ? .17 : 0; o.shut = R() < .36 ? 1 : 0; if (o.shut) { m[0] = Math.max(m[0], 2.45); o.surround = .05; } o.arch = R() < .25 ? .12 : 0; o.plinth = .75; o.quoin = R() < .5 ? 1 : 0; }
  if (s === 'belle') { o.reveal = .22; o.surround = .19; o.arch = R() < .35 ? .16 : 0; o.plinth = .9; o.quoin = R() < .3 ? 1 : 0; o.rust = R() < .55 ? 1 : 0; }
  if (s === 'house') { o.shut = R() < .28 ? 1 : 2; o.surround = R() < .3 ? .1 : 0; if (o.shut === 1) m[0] = Math.max(m[0], m[1] * 2 + .35); } if (s === 'apart') { o.shut = 2; }
  if (s === 'ribbon' || s === 'grid' || s === 'glass') { o.lit = .3; o.reveal = Math.max(o.reveal, .2); } if (s === 'church') { o.reveal = .4; o.lit = .7; o.surround = .22; o.quoin = 1; }
  o.shutC = o.shut === 1 ? hex(pick(SHUT, R)) : o.frame; o.seed = R(); o.R = R;
  return o;
}

/** Storeys: about 3.1 m each, using mapped levels when they agree with the measured height. */
export function storeys(o, H, levels) {
  const band = o.s === 'historic' || o.s === 'belle' ? .5 : .3, h = Math.max(1.9, H - band); let n = Math.max(1, Math.round(h / (o.s === 'house' || o.s === 'apart' ? 2.95 : o.s === 'grid' || o.s === 'ribbon' || o.s === 'glass' ? 3.6 : 3.25)));
  if (levels && h / levels > 2.5 && h / levels < 4.8) n = Math.round(levels);
  if (o.s === 'church' || o.s === 'hall' || o.s === 'shed' || o.s === 'glasshouse') n = 1;
  let gh = n === 1 ? h : h / n * (o.shop ? 1.22 : o.s === 'historic' || o.s === 'belle' ? 1.1 : 1); if (n > 1 && o.shop && h / n < 3.6) gh = Math.min(4, Math.max(gh, 3.5)); const fh = n === 1 ? h : (h - gh) / (n - 1), m = o.m;
  o.n = n; o.gh = gh; o.fh = fh; if (o.s === 'church') { m[2] = Math.max(1.5, h - 3.2); m[3] = Math.min(2.2, h * .3); } if (o.s === 'hall') { m[3] = Math.max(1.6, h - 1.9); m[2] = Math.min(1.1, h - m[3]); }
  if (o.s === 'grid') m[2] = fh - 1.15;
  const f = Math.min(fh, gh); if (m[3] + m[2] > f - .3 && o.s !== 'glass') { const s = Math.max(.35, Math.min(m[3], f - .3 - m[2])); m[3] = s; m[2] = Math.max(.3, Math.min(m[2], f - .3 - s)); }
  o.H = H; o.band = band; return o;
}
/** Same bay layout as the facade shader. */
export function bays(L, pitch, ww) { const M = .5, av = L - 2 * M; let nb = Math.floor(av / pitch + .12); if (nb < 1 && L > ww + .8) nb = 1; return { nb: Math.max(0, nb), bw: nb > 0 ? av / nb : av, M }; }
