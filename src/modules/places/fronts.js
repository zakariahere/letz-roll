// Turns a layout bay into a shopfront. Local axes: s right along the wall, y up from the shop floor, o out from the wall.
import { rng } from '../../core/util.js';
import { K } from './builder.js';
import { ROOMS, ICONS, ART } from './textures.js';
import { FOOD } from './layout.js';
const ROOM = { butcher: 'grocery', pizza: 'restaurant', port: 'restaurant', asia: 'restaurant', snack: 'cafe', gelato: 'cafe', optic: 'jewel', toy: 'gift' };
const ICON = { bakery: 'pretzel', butcher: 'sausage', grocery: 'basket', wine: 'wine', cafe: 'cup', restaurant: 'cutlery', pizza: 'pizza', port: 'fish', asia: 'bowl', bar: 'beer', snack: 'fries', gelato: 'cone', pharmacy: 'mortar', books: 'book', hair: 'scissors', clothes: 'shirt', jewel: 'ring', optic: 'glasses', flower: 'flower', gift: 'giftbox', toy: 'top', bike: 'wheel', hotel: 'key' };
const CREAM = 0xf3e6c8, GOLD = 0xe6c06a, STONE = 0xc9b48e, IRON = 0x1d1f22;
// [frame, sign text, awning a, awning b]
const PAL = {
  bakery: [[0x6d3b1e, 0xf6dfa6, 0x9c4a2a, 0xf4e8d0], [0x8a2f2a, CREAM, 0xb33b32, 0xf6ecd8], [0xd9c39a, 0x5a2d16, 0x7a4a25, 0xf3e3c2]], butcher: [[0x7a1f22, CREAM, 0xa82a2c, 0xf4ece0]],
  grocery: [[0x2c5b3a, CREAM, 0x33704a, 0xf2ecd6], [0x3f6b2f, 0xfff3c4, 0x4c8a3c, 0xf5f0da]], wine: [[0x4c1526, GOLD, 0x5d1b2d, 0xe7d6b8]],
  cafe: [[0x24453f, 0xf1dca4, 0x2c5a50, 0xf0e8d4], [0x3a2a20, CREAM, 0x7b4a2c, 0xefdfc2], [0x9fb7ae, 0x23322e, 0xd9856b, 0xf7efe0], [0x1f2f4a, GOLD, 0x27406a, 0xf1ead8]],
  restaurant: [[0x4a1c1c, GOLD, 0x7a2424, 0x7a2424], [0x23382c, GOLD, 0x23482f, 0x23482f], [0x2b2b30, CREAM, 0x8f2f2a, 0xf0e6d2], [0x5b4028, CREAM, 0x6a3b22, 0x6a3b22]], pizza: [[0x2c5b38, CREAM, 0x3b7a45, 0xf5efe2], [0x7e2620, CREAM, 0xb23a2c, 0xf5efe2]],
  port: [[0x1f4b7a, 0xfff0c0, 0x2b62a0, 0xf4f1e6], [0x2f5e44, 0xffe08a, 0x2f6b4b, 0xe9c65a]], asia: [[0x6a1a18, GOLD, 0x8b201c, 0x8b201c], [0x1e2426, 0xff8d6b, 0x2a3336, 0x2a3336]],
  bar: [[0x1c2f26, GOLD, 0x24402f, 0x24402f], [0x2a1c14, 0xf0c070, 0x4a2a1a, 0x4a2a1a], [0x4a1420, CREAM, 0x5a1a28, 0x5a1a28], [0x16263a, 0xf4d58a, 0x1c3350, 0x1c3350]],
  snack: [[0xb03a22, 0xfff0c8, 0xd04a28, 0xf9efd8], [0xd79a2a, 0x3a1c10, 0xe0a832, 0xfaf0d8]], gelato: [[0xe4b7bd, 0x5b2431, 0xe79aa6, 0xfcf3ea]], pharmacy: [[0xe6ebe4, 0x0f7a43, 0x1c8a50, 0xf2f5ee], [0x1f4d38, 0xeaf6ea, 0x1f6a46, 0xeef4ea]],
  books: [[0x26405a, CREAM, 0x2d4f70, 0x2d4f70], [0x3b2a1c, GOLD, 0x5a3a22, 0x5a3a22]], hair: [[0x25282c, 0xf2f2ee, 0x30353b, 0x30353b], [0xd9d2c6, 0x2a2a2c, 0x8b7c88, 0xf0ebe4], [0x7c3b4b, 0xfbeee4, 0x8d4558, 0xf6ebe4]],
  clothes: [[0x23252a, 0xf4efe4, 0x33363d, 0x33363d], [0xe4dccb, 0x2f2a24, 0x5d6b5a, 0xefe8d8], [0x5a2430, CREAM, 0x6b2a38, 0x6b2a38], [0x40535c, 0xf6f0e2, 0x4e6570, 0xf1ece0]], jewel: [[0x18213a, GOLD, 0x1e2a4a, 0x1e2a4a]], optic: [[0xeceae4, 0x1d4a5c, 0x2b6a80, 0xf0f0ea], [0x23424c, 0xe8f4f4, 0x2c5561, 0x2c5561]],
  flower: [[0x35562f, 0xfdf0d2, 0x47733d, 0xf6ecdc]], gift: [[0x7a3550, 0xfcefdc, 0x91405f, 0xf5e9da], [0x2e5560, 0xfbeccb, 0x376a76, 0xf3ead8]], toy: [[0xc4502c, 0xfff2cc, 0xd96a34, 0xfaf0d6]], bike: [[0x235068, 0xfdf1cf, 0x2a6480, 0x2a6480]],
  hotel: [[0x2b2420, GOLD, 0x5a1c26, 0x5a1c26], [0x1d2b40, GOLD, 0x24385a, 0x24385a]], vacant: [[0x7b7568, 0x3a3a38, 0x7b7568, 0x7b7568]],
};
const LIGHT = { pharmacy: 0xe4fff0, hair: 0xfff3e2, optic: 0xf2fbff, jewel: 0xfff0d0, clothes: 0xffeed2, vacant: 0x2a2c33, bar: 0xffb468, restaurant: 0xffc98a, asia: 0xffb890, hotel: 0xffd9a0 };
export const uvCell = ([x, y, w, h], f = 0) => { const a = (x + 2) / ART.w, b = (x + w - 2) / ART.w, t = (y + 2) / ART.h, d = (y + h - 2) / ART.h; return f ? [b, d, a, d, a, t, b, t] : [a, d, b, d, b, t, a, t]; };
const shade = (h, k) => [h >> 16 & 255, h >> 8 & 255, h & 255].map(v => Math.max(0, Math.min(255, v * k)));

/** Decide the look once; both detail levels and the glow use it. */
export function design(bay) {
  const R = rng(bay.seed ^ 4242), k = bay.kind, w = bay.w, pal = PAL[k][Math.floor(R() * PAL[k].length)], r = R();
  const style = k === 'vacant' ? 'stone' : /clothes|optic|hair|pharmacy|bike|grocery/.test(k) ? (r < .5 ? 'modern' : r < .75 ? 'timber' : 'stone') : /snack|asia|gift|toy/.test(k) ? (r < .35 ? 'modern' : 'timber') : r < .7 ? 'timber' : 'stone';
  const H = Math.min(style === 'modern' ? 3.6 : 3.75, Math.max(2.95, bay.top - bay.y - .12)), fas = H > 3.3 ? .58 : .46, gt = H - fas - .16;
  const lane = bay.roadD < 3.2, awn = k !== 'vacant' && k !== 'hotel' && gt > 2.45 && !lane && R() < (/bakery|cafe|grocery|flower|butcher|gelato|pizza|port|snack/.test(k) ? .8 : /restaurant|gift|toy|books/.test(k) ? .5 : .18);
  return { R, pal, style, H, fas, gt, awn, ad: lane ? .5 : .95 + R() * .35, open: k === 'vacant' ? 0 : FOOD.has(k) || k === 'hotel' || k === 'pharmacy' || R() < .7 ? 1 : .32, garland: k !== 'vacant' && R() < .55, firs: k !== 'vacant' && !lane && R() < .42, room: ROOMS.indexOf(ROOM[k] ?? k), light: LIGHT[k] ?? 0xffdca6, icon: ICON[k] ? ICONS.indexOf(ICON[k]) : -1, side: bay.door > .1 ? -1 : 1, sd: Math.floor(R() * 255), flag: R() < .8, board: R() < .55 };
}
export function buildFront(B, bay, d, sign, extra, lo) {
  const { pal, style, H, fas, gt, R: _ } = d, k = bay.kind, w = bay.w, h = w / 2, P = [K.plain, 0, 190, 0], frame = style === 'stone' ? STONE : pal[0], dark = shade(frame, .72), lite = shade(frame, 1.16), base = bay.lo - bay.y - .35, seed = d.sd;
  B.frame(bay.x - extra.cx, bay.y + .06, bay.z - extra.cz, bay.yaw);
  const go = .13, fo = .27, pw = style === 'modern' ? .1 : style === 'stone' ? .4 : .26, rh = style === 'modern' ? .12 : /restaurant|bar|hotel|pizza|port|asia/.test(k) ? .72 : .46;
  // glass with the shop behind it
  B.face(-h + pw * .5, h - pw * .5, .02, gt, go, 0x101214, [K.glass, Math.round(d.open * 200), 40, seed], [0, .02, w - pw, .02, w - pw, gt, 0, gt], d.light, [Math.round((w - pw) * 10), Math.round((gt + .15) * 10), d.room, 0]);
  const pale = (pal[0] >> 16 & 255) + (pal[0] >> 8 & 255) * 1.6 > 420, fg = (d.open > .5 ? 26 : 8) * (pale ? 3 : 1), fm = [K.plain, fg, 150, 0], fc = style === 'stone' ? STONE : frame, ff = style === 'timber' ? fm : [K.plain, 14, 150, 0];
  if (lo) {
    B.face(-h, h, gt, H, fo, fc, ff); B.face(-h, h, base, rh, fo, dark, P); B.quad([-h, H, fo], [h, H, fo], [h, H, 0], [-h, H, 0], lite, P); for (const s of [-1, 1]) B.face(s < 0 ? -h : h - pw, s < 0 ? -h + pw : h, rh, gt, fo, frame, P);
  } else {
    for (const s of [-1, 1]) { const a = s < 0 ? -h : h - pw, b = a + pw; B.box(a, b, base, gt, 0, fo, frame, P, 'flr'); if (style === 'timber') { B.box(a + .05, b - .05, .55, gt - .25, fo, fo + .025, lite, P, 'flrt'); B.box(a - .03, b + .03, base, .42, 0, fo + .05, dark, P, 'flrt'); B.box(a - .03, b + .03, gt - .16, gt, 0, fo + .06, lite, P, 'flrtb'); } }
    B.box(-h, h, gt, H, 0, fo, fc, ff, 'flrb'); // fascia
    if (style === 'timber') { B.box(-h - .06, h + .06, H, H + .07, 0, fo + .08, lite, P); B.box(-h - .1, h + .1, H + .07, H + .15, 0, fo + .16, frame, P); B.box(-h, h, gt - .02, gt + .05, fo, fo + .04, lite, P, 'fltrb'); }
    else if (style === 'stone') { B.box(-h - .05, h + .05, H, H + .11, 0, fo + .1, shade(STONE, 1.08), P); B.box(-.17, .17, gt - .03, gt + .1, fo, fo + .05, shade(STONE, 1.1), P); }
    else B.box(-h, h, H, H + .05, 0, fo + .03, shade(pal[0], .8), P);
    // stall riser, door and glazing bars
    const ds = bay.door, dw = .54, dh = Math.min(2.25, gt - .12), bar = style === 'stone' ? pal[0] : style === 'modern' ? 0x2a2c30 : frame, bw = style === 'modern' ? .03 : .045;
    for (const [a, b] of [[-h + pw, ds - dw], [ds + dw, h - pw]]) {
      if (b - a < .12) { if (b > a) B.box(a, b, base, gt, 0, fo - .04, frame, P, 'flr'); continue; }
      B.box(a, b, base, rh, 0, fo - .03, style === 'stone' ? shade(STONE, .86) : dark, P, 'flrt'); if (style !== 'modern') B.box(a, b, rh, rh + .05, go, fo + .02, lite, P, 'ft');
      const n = Math.max(1, Math.round((b - a) / (style === 'modern' ? 1.9 : 1.15))); if (style === 'timber') for (let i = 0; i < n; i++) { const p = a + (b - a) * (i + .12) / n, q = a + (b - a) * (i + .88) / n; if (rh > .3) B.box(p, q, .12, rh - .1, fo - .03, fo - .008, frame, P, 'flrt'); }
      for (let i = 1; i < n; i++) { const s = a + (b - a) * i / n; B.box(s - bw, s + bw, rh, gt, go, go + .07, bar, P, 'flr'); }
      if (style !== 'modern' && gt > 2.2) B.box(a, b, gt - .5, gt - .44, go, go + .06, bar, P, 'fbt');
    }
    for (const s of [-1, 1]) B.box(ds + s * dw - .06, ds + s * dw + .06, base, gt, 0, fo - .02, bar, P, 'flr');
    B.box(ds - dw, ds + dw, dh, dh + .09, go, go + .1, bar, P, 'ftb'); const dc = style === 'modern' ? 0x33363b : k === 'vacant' ? 0x5b5a50 : shade(pal[0], .9), m = [K.plain, 0, 130, 0];
    B.box(ds - dw + .06, ds + dw - .06, .03, style === 'modern' ? .16 : .78, go, go + .05, dc, m, 'ft'); for (const s of [-1, 1]) B.box(ds + s * (dw - .11) - .05, ds + s * (dw - .11) + .05, .03, dh, go, go + .06, dc, m, 'flr'); B.box(ds - dw + .06, ds + dw - .06, dh - .1, dh, go, go + .06, dc, m, 'fb');
    B.box(ds + d.side * (dw - .15) - .018, ds + d.side * (dw - .15) + .018, .9, 1.3, go + .06, go + .11, 0xd8b45a, [K.plain, 20, 70, 0], 'flrtb');
    // threshold and steps down to the pavement
    const gd = extra.g(ds, .6) - bay.y - .06, n = Math.min(6, Math.ceil(Math.max(0, -gd - .03) / .17)); B.box(ds - dw, ds + dw, base, .03, 0, fo + .08, shade(STONE, .8), P, 'flrt');
    for (let i = 1; i < n; i++) B.box(ds - dw - .1, ds + dw + .1, base, .03 - i * -gd / n, 0, fo + .06 + i * .27, shade(STONE, .78 + (i % 2) * .06), P, 'flrt');
    if (k !== 'vacant') { const ps = ds - d.side * .02; if (d.garland) B.face(ps - .24, ps + .24, 1.45, 1.93, go + .08, 0xffffff, [K.art, 60, 200, 0], uvCell(ART.poster(7))); else B.face(ps - .13, ps + .13, 1.5, 1.76, go + .012, 0xffffff, [K.art, 110, 200, 0], uvCell(ART.poster(6))); }
    if (k === 'vacant') { const a = -h + pw, b = h - pw, s = ds > 0 ? (a + ds - dw) / 2 : (ds + dw + b) / 2; B.face(s - .5, s + .5, 1, 2, go + .085, 0xffffff, [K.art, 0, 220, 0], uvCell(ART.poster(4))); }
  }
  if (k === 'vacant') return;
  // name on the fascia
  const mh = fas * (style === 'modern' ? .98 : .86), tw = Math.min(w - pw * 2 - .1, mh * sign.aspect), th = tw / sign.aspect, sy = gt + .1 + (fas - .02) / 2, u = [sign.u0, sign.v1, sign.u1, sign.v1, sign.u1, sign.v0, sign.u0, sign.v0], lt = style === 'stone' && lo !== 1 ? pal[0] : pal[1];
  if (style === 'stone' || style === 'modern') { const bg = style === 'modern' ? pal[0] : pal[0]; B.box(-tw / 2 - .14, tw / 2 + .14, sy - fas * .46, sy + fas * .46, fo, fo + .035, bg, fm, lo ? 'f' : 'flrtb'); }
  const so = fo + (style === 'timber' ? .006 : .042) + (lo ? .03 : 0); B.face(-tw / 2, tw / 2, sy - th / 2, sy + th / 2, so, pal[0], [K.text, d.open > .5 ? 255 : 120, 150, 0], u, pal[1], [sign.ch, 0, d.open > .5 ? fg : fg * 2, 0]);
  if (!lo && style === 'timber' && !d.garland) { const n = w > 5 ? 3 : 2; for (let i = 0; i < n; i++) { const s = (i - (n - 1) / 2) * w / n; B.box(s - .012, s + .012, H - .01, H + .02, fo, fo + .36, IRON, P, 'flrt'); B.box(s - .07, s + .07, H - .06, H + .02, fo + .26, fo + .4, IRON, P, 'flrt'); B.quad([s - .06, H - .061, fo + .27], [s + .06, H - .061, fo + .27], [s + .06, H - .061, fo + .39], [s - .06, H - .061, fo + .39], 0xffe2a8, [K.bulb, 200, 200, 90]); } }
  if (d.awn) awning(B, -h + .06, h - .06, gt + .06, fo, d.ad, pal[2], pal[3], lo);
  if (k === 'hotel') { const c = 1.35, y = Math.min(gt, 2.52); B.box(-c, c, y - .1, y + .12, fo, fo + 1.05, pal[2], [K.plain, 30, 160, 0], 'flrt'); B.box(-c - .02, c + .02, y - .12, y - .09, fo, fo + 1.08, GOLD, [K.plain, 90, 90, 0]); if (!lo) { for (let i = 0; i < 6; i++) { const s = (i - 2.5) * .42; B.box(s - .05, s + .05, y - .15, y - .12, fo + .6, fo + .7, 0xffe2a8, [K.bulb, 210, 200, 70], 'flrb'); } for (const s of [-1, 1]) { flag(B, s * (h - .45), H + .25, s < 0 ? [0xd8232f, 0xf4f4f0, 0x3fa3dc] : [0x1f3f94, 0x1f3f94, 0x1f3f94]); lantern(B, s * 1.05, 1.75, fo); } } }
  // projecting trade sign
  const bs = bay.signS ?? (k === 'pharmacy' ? -d.side * (h - .12) : null), by = Math.max(2.95, H - .15), bo = fo + .58; // side away from the door
  if (k === 'pharmacy') { cross(B, bs, by + .1, bo + .05, lo); }
  else if (bs !== null) {
    const uv = uvCell(ART.icon(d.icon)), r = .4, g = [K.art, d.open > .5 ? 95 : 30, 150, 0];
    for (const f of [-1, 1]) { const s = bs + f * .025, a = [s, by - r, bo + f * r], b = [s, by - r, bo - f * r], c = [s, by + r, bo - f * r], e = [s, by + r, bo + f * r]; B.quad(a, b, c, e, 0xffffff, g, uv); }
    if (!lo) { B.box(bs - .018, bs + .018, by + r + .05, by + r + .085, 0, bo + .42, IRON, P); B.box(bs - .012, bs + .012, by + r - .02, by + r + .06, bo - .2, bo - .17, IRON, P, 'flrk'); B.box(bs - .012, bs + .012, by + r - .02, by + r + .06, bo + .17, bo + .2, IRON, P, 'flrk'); B.quad([bs - .012, by + .05, .0], [bs + .012, by + .05, .0], [bs + .012, by + r + .05, .4], [bs - .012, by + r + .05, .4], IRON, P); B.box(bs - .05, bs + .05, by - .1, by + r + .15, 0, .03, IRON, P, 'flrt'); }
  }
  if (lo) return;
  if (k === 'hair') { const s = d.side * (h + -.02), y = 1.45; B.box(s - .03, s + .03, y + .3, y + .36, 0, fo + .2, IRON, P); B.tube(s, fo + .17, y, y + .68, .075, .075, 8, 0xffffff, [K.pole, 0, 60, 0], false, true); B.tube(s, fo + .17, y + .68, y + .78, .095, .04, 8, 0xc9ccd0, [K.plain, 0, 60, 0]); B.tube(s, fo + .17, y - .08, y, .05, .095, 8, 0xc9ccd0, [K.plain, 0, 60, 0]); }
  if (d.garland) garland(B, -h, h, d.awn ? H + (style === 'timber' ? .1 : .02) : H + .04, fo + (style === 'timber' ? .17 : .1), seed);
  if (d.firs) for (const s of [-1, 1]) { const q = bay.door + s * .92; if (Math.abs(q) < h + .1) fir(B, q, extra.g(q, .62) - bay.y - .06, .62, seed + s); }
  if (FOOD.has(k)) { const q = bay.door - d.side * .86; if (Math.abs(q) < h - .2) { B.box(q - .17, q + .17, 1.3, 1.78, go, fo + .03, 0x8d6b35, P, 'flrtb'); B.face(q - .16, q + .16, 1.31, 1.77, fo + .035, 0xffffff, [K.art, 200, 200, 0], uvCell(ART.poster(5))); } if (d.board && bay.roadD > 2.6) { const s = d.side * -1 * (h - .7); aboard(B, s, extra.g(s, 1.05) - bay.y - .06, 1.05, seed); } }
  if (k === 'flower' || k === 'grocery') for (let i = 0; i < 3; i++) { const s = -d.side * (h - .55 - i * .62), y = extra.g(s, .62) - bay.y - .06; if (Math.abs(s - bay.door) < .95 || Math.abs(s) > h - .2) continue; B.box(s - .27, s + .27, y, y + .42, .36, .88, 0x9a7446, P, 'flrt'); const cs = k === 'flower' ? [0xd83a58, 0xffd25a, 0xf6f2ee, 0xb65ab0] : [0xd8352a, 0xf08c1e, 0x7bb23a, 0xe7c23b]; for (let j = 0; j < 6; j++) { const a = s - .18 + (j % 3) * .18, o = .5 + (j > 2 ? .22 : 0); if (k === 'flower') B.tube(a, o, y + .4, y + .72, .05, .11, 5, 0x3a6b38, P, false); B.tube(a, o, y + (k === 'flower' ? .7 : .42), y + (k === 'flower' ? .8 : .52), .1, .05, 5, cs[(i + (k === 'flower' ? j : 0)) % 4], P); } }
}
function awning(B, a, b, y, o, d, c1, c2, lo) {
  const n = Math.round((b - a) / .42), y1 = y - d * .42, O = o + d, m = [K.stripe, 16, 215, 0]; // underside catches the shop light
  B.quad([a, y1, O], [b, y1, O], [b, y, o], [a, y, o], c1, m, [0, 0, n, 0, n, 1, 0, 1], c2);
  B.face(a, b, y1 - .2, y1, O, c1, m, [0, -1, n, -1, n, 0, 0, 0], c2); if (lo) return;
  B.quad([b, y1 - .2, O - .004], [a, y1 - .2, O - .004], [a, y1, O - .004], [b, y1, O - .004], shade(c1, .7), [K.stripe, 70, 215, 0], [n, -1, 0, -1, 0, 0, n, 0], shade(c2, .7));
  B.quad([a, y - .012, o], [b, y - .012, o], [b, y1 - .012, O], [a, y1 - .012, O], shade(c1, .8), [K.stripe, 110, 215, 0], [0, 0, n, 0, n, 1, 0, 1], shade(c2, .8));
  B.quad([a, y1, o], [a, y1, O], [a, y, o], [a, y, o], c1, [0, 20, 215, 0]); B.quad([b, y1, O], [b, y1, o], [b, y, o], [b, y, o], c1, [0, 20, 215, 0]);
}
function cross(B, s, y, o, lo) {
  const g = 0x18e07a, m = [K.heat, 235, 120, 0], t = .07, a = .15, r = .45;
  B.box(s - t, s + t, y - a, y + a, o - r, o + r, g, m, 'flrtbk'); B.box(s - t, s + t, y + a, y + r, o - a, o + a, g, m, 'flrtk'); B.box(s - t, s + t, y - r, y - a, o - a, o + a, g, m, 'flrbk');
  if (!lo) { for (const f of [-1, 1]) for (const [p, q, u, v] of [[-.05, .05, -.32, .32], [-.32, .32, -.05, .05]]) { const e = s + f * (t + .006); B.quad([e, y + p, o + f * v], [e, y + p, o + f * u], [e, y + q, o + f * u], [e, y + q, o + f * v], 0xe8fff2, [K.heat, 220, 120, 60]); } B.box(s - .025, s + .025, y - .03, y + .03, 0, o - r, IRON, [0, 0, 190, 0]); }
}
function lantern(B, s, y, o) { B.box(s - .02, s + .02, y + .3, y + .34, o, o + .2, IRON); B.box(s - .08, s + .08, y, y + .26, o + .08, o + .24, 0xffd694, [K.bulb, 170, 200, 30], 'flr'); B.tube(s, o + .16, y + .26, y + .38, .14, .02, 4, IRON); }
function flag(B, s, y, c) { const o = 1.5; B.quad([s - .02, y, 0], [s + .02, y, 0], [s + .02, y + 1.05, o], [s - .02, y + 1.05, o], 0xd8d8d2, [0, 0, 120, 0]); B.quad([s + .02, y + .02, 0], [s - .02, y + .02, 0], [s - .02, y + 1.07, o], [s + .02, y + 1.07, o], 0xd8d8d2, [0, 0, 120, 0]); for (let i = 0; i < 3; i++) for (const f of [-1, 1]) { const o0 = .55 + i * .3, o1 = o0 + .3, t0 = y + o0 * .7, t1 = y + o1 * .7, a = f > 0 ? [o1, t1, o0, t0] : [o0, t0, o1, t1], w0 = s + f * .012; B.quad([w0, a[1] - 1.2, a[0]], [w0, a[3] - 1.2, a[2]], [w0, a[3], a[2]], [w0, a[1], a[0]], c[i], [0, 12, 215, 0]); } }
function garland(B, a, b, y, o, seed) { // fir swags with warm bulbs
  const R = rng(seed + 11), n = Math.max(2, Math.round((b - a) / 1.5)), q = 5, G1 = 0x24502d, G2 = 0x2b5c34;
  for (let i = 0; i < n; i++) { let ps = a + (b - a) * i / n, py = y; for (let j = 1; j <= q; j++) { const t = j / q, s = a + (b - a) * (i + t) / n, yy = y - Math.sin(t * Math.PI) * .2, jt = .06 + R() * .05; B.quad([ps, py - .055, o + .02], [s, yy - jt, o + .02], [s, yy + .065, o + .02], [ps, py + .065, o + .02], j % 2 ? G1 : G2, [0, 14, 230, 0]); B.quad([ps, py + .065, o + .02], [s, yy + .065, o + .02], [s, yy + .02, o - .1], [ps, py + .02, o - .1], G2, [0, 0, 230, 0]); const bx = (ps + s) / 2 + (R() - .5) * .08, y2 = (py + yy) / 2 + (R() - .5) * .07; B.face(bx - .022, bx + .022, y2 - .022, y2 + .022, o + .035, R() < .22 ? 0xff5a3c : 0xffc868, [K.bulb, 235, 200, Math.floor(R() * 255)]); ps = s; py = yy; } if (i) { const s = a + (b - a) * i / n; B.tube(s, o + .04, y - .13, y - .02, .02, .06, 5, 0xb3202c, [0, 25, 90, 0], true); } }
}
function fir(B, s, y, o, seed) { const R = rng(seed * 31 + 7); B.tube(s, o, y, y + .34, .13, .17, 6, 0x7a4b34); let q = y + .36; for (const [r, h] of [[.31, .42], [.25, .4], [.18, .38]]) { B.tube(s, o, q, q + h, r, .02, 7, [30 + R() * 14, 74 + R() * 14, 44], [0, 6, 235, 0], false); for (let k = 0; k < 4; k++) { const a = R() * 6.28, e = r * .8; const S = s + Math.sin(a) * e, O = o + Math.cos(a) * e; B.box(S - .016, S + .016, q + .05, q + .082, O - .016, O + .016, R() < .3 ? 0xff5a3c : 0xffd07a, [K.bulb, 235, 200, Math.floor(R() * 255)], 'flrt'); } q += h * .58; } }
function aboard(B, s, y, o, seed) { const c = uvCell(ART.poster(seed % 4)), m = [K.art, 45, 200, 0], w = .3, t = y + .92; B.quad([s - w, y + .05, o + .24], [s + w, y + .05, o + .24], [s + w, t, o + .03], [s - w, t, o + .03], 0xffffff, m, c); B.quad([s + w, y + .05, o - .24], [s - w, y + .05, o - .24], [s - w, t, o - .03], [s + w, t, o - .03], 0xffffff, m, c); for (const f of [-1, 1]) { const e = s + f * w; if (f > 0) B.quad([e, y, o + .24], [e, y, o - .24], [e, t, o - .03], [e, t, o + .03], 0x4a2f1c, [0, 0, 220, 0]); else B.quad([e, y, o - .24], [e, y, o + .24], [e, t, o + .03], [e, t, o - .03], 0x4a2f1c, [0, 0, 220, 0]); } }

const BLANKET = [0x9b2c33, 0x2e5a46, 0xc58a3a, 0x35506f, 0xd8cdb8, 0x7a4763];
export function buildTerrace(B, t, d, ex, lo) {
  const P = [0, 0, 170, 0], cl = d.pal[2];
  for (const it of t.items) {
    B.frame(it.x - ex.cx, it.y + .02, it.z - ex.cz, it.yaw); const R = rng(Math.round(it.r * 1e6));
    if (it.t === 'heater') { B.tube(0, 0, 0, .1, .26, .24, 8, 0x3c4044, P); B.tube(0, 0, .1, .6, .17, .15, 8, 0x8b9094, [0, 0, 90, 0]); B.tube(0, 0, .6, 2.0, .035, .035, 5, 0x8b9094, [0, 0, 90, 0], false); B.tube(0, 0, 1.92, 2.2, .1, .13, 8, 0xff7a2a, [K.heat, 255, 200, Math.floor(it.r * 255)], false); B.tube(0, 0, 2.2, 2.32, .46, .08, 10, 0x9aa0a4, [0, 0, 80, 0]); B.tube(0, 0, 2.195, 2.2, .1, .46, 10, 0xffb070, [K.plain, 120, 120, 0], false); continue; }
    const par = it.r < .3, wood = 0x6d4427;
    B.tube(0, 0, .72, .75, .36, .36, lo ? 6 : 10, it.r > .6 ? wood : 0xe9e2d2, P); if (lo) { if (par) parasol(B, cl, d.pal[3]); for (let i = 0; i < it.n; i++) { const a = i * 1.5708, s = Math.sin(a) * .62, o = Math.cos(a) * .62; B.box(s - .2, s + .2, .05, .47, o - .2, o + .2, BLANKET[Math.floor(R() * 6)], P, 'flrtk'); } continue; }
    B.tube(0, 0, .03, .72, .03, .03, 5, IRON, P, false); B.tube(0, 0, 0, .04, .24, .2, 8, IRON, P);
    if (par) parasol(B, cl, d.pal[3]); else { B.box(.03, .11, .75, .89, .02, .1, 0xffc874, [K.heat, 210, 200, Math.floor(it.r * 255)], 'flrtk'); } if (R() < .6) for (const [s, o] of [[-.16, .08], [.1, -.18]]) { B.tube(s, o, .75, .84, .03, .04, 6, 0xf4f0e6, [0, 0, 80, 0]); }
    const f = [B.x, B.z, B.tx, B.tz, B.nx, B.nz];
    for (let i = 0; i < it.n; i++) { // chairs face the table
      const a = (it.n === 2 ? i * Math.PI + 1.5708 : i * 1.5708) + (R() - .5) * .24, r = .66 + R() * .12, yaw = it.yaw + a; B.frame(f[0] + Math.sin(yaw) * r, B.y, f[1] + Math.cos(yaw) * r, yaw + Math.PI); // front of the chair looks at the table
      const c = it.r > .5 ? 0x7c5230 : 0x33383c; B.box(-.2, .2, .42, .46, -.2, .2, c, P, 'flrtk'); for (const [x, z] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) B.box(x - .016, x + .016, 0, z < 0 ? .88 : .42, z - .016, z + .016, c, P, 'flrk'); B.box(-.19, .19, .62, .88, -.19, -.16, c, P, 'flrtk');
      const q = R(); if (q < .5) { const b = BLANKET[Math.floor(R() * 6)], b2 = shade(b, .75); B.box(-.18, .18, .5, .905, -.215, -.14, b, [K.stripe, 0, 240, 0], 'flrtk'); B.box(-.18, .18, .52, .56, -.22, -.135, b2, P, 'fk'); } if (q > .3) B.box(-.19, .19, .455, .5, -.15, .19, q > .7 ? 0xe9e0cc : 0x8d3a35, [0, 0, 245, 0], 'flrt');
    }
  }
}
function parasol(B, a, b) { const r = 1.3, y = 2.25, t = 2.8, m = [K.stripe, 22, 220, 0], u = [[0, 0, 0], 0]; B.tube(0, 0, 0, t + .08, .028, .028, 5, 0x6d4427, [0, 0, 180, 0], false);
  for (let i = 0; i < 8; i++) { const A = i * .7854, C = A + .7854, p = [Math.sin(A) * r, y, Math.cos(A) * r], q = [Math.sin(C) * r, y, Math.cos(C) * r], c = i % 2 ? a : b; B.quad(p, q, [0, t, 0], [0, t, 0], c, [0, 14, 220, 0]); B.quad(q, p, [0, t - .02, 0], [0, t - .02, 0], shade(c, .75), [0, 90, 220, 0]); B.quad([p[0], y - .16, p[2]], [q[0], y - .16, q[2]], q, p, c, [0, 14, 220, 0]); } }
