// Portraits of the cast, drawn on a canvas: flat shapes, big eyes, one or two things to remember each face by.
// portrait(id, size) → a new canvas. All drawing is in a 200 x 200 space.
const TAU = Math.PI * 2;
const hex = c => typeof c === 'string' ? c : '#' + c.toString(16).padStart(6, '0');
const shade = (c, k) => { const n = parseInt(hex(c).slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };

function base(g, bg) {
  g.save(); g.beginPath(); g.roundRect(0, 0, 200, 200, 26); g.clip(); const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, shade(bg, 1.15)); gr.addColorStop(1, shade(bg, .62)); g.fillStyle = gr; g.fillRect(0, 0, 200, 200);
  g.fillStyle = 'rgba(255,255,255,.07)'; for (const [x, y, r] of [[30, 34, 3], [168, 52, 2.4], [150, 22, 1.8], [52, 78, 2], [182, 108, 2.2], [18, 120, 1.8]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } // a little snow
}
const ell = (g, x, y, rx, ry, c, rot = 0) => { g.fillStyle = hex(c); g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
function eyes(g, y, dx, o = {}) {
  for (const s of [-1, 1]) { const x = 100 + s * dx; if (o.closed) { g.strokeStyle = '#2a1c16'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.arc(x, y + 2, 8, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); continue; }
    ell(g, x, y, 8.5, o.sly ? 6.5 : 9.5, '#fffdf8'); ell(g, x + (o.look ?? 1.5), y + 1, 5, 5.6, o.iris ?? '#3a2a20'); ell(g, x + (o.look ?? 1.5) + 1.8, y - 1.4, 1.8, 1.8, '#ffffff');
    if (o.sly) { g.fillStyle = hex(o.lid); g.beginPath(); g.ellipse(x, y - 5.5, 10.5, 5.5, s * -.12, 0, TAU); g.fill(); } }
}
const brows = (g, y, dx, c, tilt = 0, w = 4) => { g.strokeStyle = hex(c); g.lineWidth = w; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(100 + s * (dx - 10), y); g.quadraticCurveTo(100 + s * dx, y - 4 - tilt, 100 + s * (dx + 10), y + 1); g.stroke(); } };
const smile = (g, y, w, c = '#7a2f2a', open = false) => { g.lineCap = 'round'; if (open) { g.fillStyle = '#7a2a2a'; g.beginPath(); g.moveTo(100 - w, y); g.quadraticCurveTo(100, y + w * 1.25, 100 + w, y); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(100 - w + 3, y); g.quadraticCurveTo(100, y + 6, 100 + w - 3, y); g.closePath(); g.fill(); } else { g.strokeStyle = c; g.lineWidth = 3.6; g.beginPath(); g.moveTo(100 - w, y); g.quadraticCurveTo(100, y + w * .75, 100 + w, y); g.stroke(); } };
const cheeks = (g, y, dx, a = .34) => { g.fillStyle = `rgba(232,96,84,${a})`; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(100 + s * dx, y, 10, 6.5, 0, 0, TAU); g.fill(); } };
const glasses = (g, y, dx, c = '#2a2420') => { g.strokeStyle = c; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.arc(100 + s * dx, y, 13.5, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(100 - dx + 13.5, y - 2); g.quadraticCurveTo(100, y - 7, 100 + dx - 13.5, y - 2); g.stroke(); g.fillStyle = 'rgba(255,255,255,.14)'; for (const s of [-1, 1]) { g.beginPath(); g.arc(100 + s * dx, y, 12, 0, TAU); g.fill(); } };
/** Shoulders, a scarf and a neck. */
function bust(g, coat, scarf, skin, w = 78) {
  g.fillStyle = hex(coat); g.beginPath(); g.moveTo(100 - w, 205); g.quadraticCurveTo(100 - w + 2, 150, 100 - 30, 142); g.lineTo(100 + 30, 142); g.quadraticCurveTo(100 + w - 2, 150, 100 + w, 205); g.closePath(); g.fill();
  g.fillStyle = shade(coat, .78); g.beginPath(); g.moveTo(98, 205); g.lineTo(100, 150); g.lineTo(102, 205); g.closePath(); g.fill(); ell(g, 100, 138, 16, 14, shade(skin, .86));
  if (scarf != null) { g.fillStyle = hex(scarf); g.beginPath(); g.roundRect(62, 136, 76, 24, 12); g.fill(); g.beginPath(); g.roundRect(112, 150, 20, 46, 7); g.fill(); g.fillStyle = shade(scarf, .8); for (let x = 70; x < 136; x += 13) g.fillRect(x, 138, 4, 20); }
}
/** A human face. o: {bg, skin, coat, scarf, hair, hat, hatColor, pom, brim, beard, moustache, glasses, grin, bun, old, headband} */
function human(g, o) {
  base(g, o.bg); bust(g, o.coat, o.scarf, o.skin, o.wide ?? 78); const sk = hex(o.skin), hy = 96;
  if (o.hairBack) { g.fillStyle = hex(o.hair); g.beginPath(); g.ellipse(100, hy + 4, 50, 56, 0, 0, TAU); g.fill(); }
  if (o.bun) ell(g, 100, 34, 20, 17, o.hair);
  for (const s of [-1, 1]) ell(g, 100 + s * 43, hy + 4, 7, 10, shade(o.skin, .9)); // ears
  g.fillStyle = sk; g.beginPath(); g.ellipse(100, hy, 42, 48, 0, 0, TAU); g.fill();
  if (o.beard) { g.fillStyle = hex(o.beard); g.beginPath(); g.moveTo(59, hy + 4); g.quadraticCurveTo(58, hy + 52, 100, hy + 56); g.quadraticCurveTo(142, hy + 52, 141, hy + 4); g.quadraticCurveTo(128, hy + 22, 100, hy + 20); g.quadraticCurveTo(72, hy + 22, 59, hy + 4); g.fill(); }
  cheeks(g, hy + 14, 26, o.beard ? .2 : .36); eyes(g, hy - 4, 16.5, o.eyes); brows(g, hy - 22, 17, o.brow ?? shade(o.hair, .7), 0, o.old ? 5 : 4);
  ell(g, 100, hy + 10, 5.5, 4.2, shade(o.skin, .84)); // nose
  if (o.moustache) { g.fillStyle = hex(o.moustache); g.beginPath(); g.moveTo(100, hy + 16); g.quadraticCurveTo(82, hy + 14, 76, hy + 27); g.quadraticCurveTo(92, hy + 27, 100, hy + 22); g.quadraticCurveTo(108, hy + 27, 124, hy + 27); g.quadraticCurveTo(118, hy + 14, 100, hy + 16); g.fill(); }
  smile(g, hy + (o.moustache ? 30 : 25), o.grin ? 15 : 11, o.beard ? '#f4e9e0' : '#8a3a30', !!o.grin);
  if (o.old) { g.strokeStyle = 'rgba(90,50,40,.28)'; g.lineWidth = 2; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(100 + s * 31, hy - 6); g.lineTo(100 + s * 37, hy - 9); g.moveTo(100 + s * 31, hy - 1); g.lineTo(100 + s * 38, hy); g.stroke(); } }
  if (o.glasses) glasses(g, hy - 4, 17, o.glasses === true ? '#2a2420' : o.glasses);
  // hair over the forehead
  if (o.hair != null && !o.hat) { g.fillStyle = hex(o.hair); g.beginPath(); g.moveTo(57, hy - 6); g.quadraticCurveTo(52, hy - 56, 100, hy - 54); g.quadraticCurveTo(148, hy - 56, 143, hy - 6); g.quadraticCurveTo(138, hy - 34, 112, hy - 34 + (o.fringe ?? 0)); g.quadraticCurveTo(80, hy - 30 + (o.fringe ?? 0), 57, hy - 6); g.fill(); }
  if (o.hat === 'beanie') { const c = hex(o.hatColor); if (o.hair != null) { g.fillStyle = hex(o.hair); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(100 + s * 40, hy - 12, 8, 16, s * .2, 0, TAU); g.fill(); } }
    g.fillStyle = c; g.beginPath(); g.moveTo(54, hy - 20); g.quadraticCurveTo(52, hy - 74, 100, hy - 74); g.quadraticCurveTo(148, hy - 74, 146, hy - 20); g.closePath(); g.fill(); g.fillStyle = shade(o.hatColor, .8); g.beginPath(); g.roundRect(50, hy - 32, 100, 19, 9); g.fill(); g.fillStyle = shade(o.hatColor, .68); for (let x = 58; x < 146; x += 11) g.fillRect(x, hy - 30, 3, 15); if (o.pom != null) ell(g, 100, hy - 78, 15, 14, o.pom); }
  if (o.hat === 'cap') { const c = hex(o.hatColor); g.fillStyle = c; g.beginPath(); g.moveTo(54, hy - 22); g.quadraticCurveTo(50, hy - 66, 100, hy - 64); g.quadraticCurveTo(152, hy - 66, 146, hy - 22); g.closePath(); g.fill(); g.fillStyle = shade(o.hatColor, .66); g.beginPath(); g.moveTo(50, hy - 22); g.quadraticCurveTo(100, hy - 36, 150, hy - 22); g.quadraticCurveTo(160, hy - 12, 150, hy - 10); g.quadraticCurveTo(100, hy - 22, 50, hy - 12); g.closePath(); g.fill(); ell(g, 100, hy - 44, 6, 6, o.badge ?? '#e3b04f'); }
  if (o.hat === 'band') { g.fillStyle = hex(o.hatColor); g.beginPath(); g.roundRect(56, hy - 38, 88, 15, 7); g.fill(); }
}
function fox(g) {
  base(g, '#27503a'); const FUR = '#d4702a', CREAM = '#f7ead2', DARK = '#3a2016';
  g.fillStyle = FUR; g.beginPath(); g.moveTo(34, 205); g.quadraticCurveTo(40, 156, 76, 148); g.lineTo(124, 148); g.quadraticCurveTo(160, 156, 166, 205); g.closePath(); g.fill(); ell(g, 100, 196, 30, 34, CREAM);
  g.fillStyle = '#2f7a4a'; g.beginPath(); g.roundRect(58, 140, 84, 26, 13); g.fill(); g.beginPath(); g.roundRect(114, 156, 22, 44, 7); g.fill(); g.fillStyle = '#25613a'; for (let x = 66; x < 138; x += 13) g.fillRect(x, 142, 4, 22);
  for (const s of [-1, 1]) { g.fillStyle = FUR; g.beginPath(); g.moveTo(100 + s * 20, 52); g.lineTo(100 + s * 62, 6); g.lineTo(100 + s * 66, 76); g.closePath(); g.fill(); g.fillStyle = DARK; g.beginPath(); g.moveTo(100 + s * 34, 52); g.lineTo(100 + s * 57, 22); g.lineTo(100 + s * 58, 64); g.closePath(); g.fill(); }
  g.fillStyle = FUR; g.beginPath(); g.moveTo(100, 40); g.quadraticCurveTo(160, 40, 168, 98); g.quadraticCurveTo(140, 132, 100, 150); g.quadraticCurveTo(60, 132, 32, 98); g.quadraticCurveTo(40, 40, 100, 40); g.fill();
  g.fillStyle = CREAM; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(100, 100); g.quadraticCurveTo(100 + s * 30, 84, 100 + s * 70, 96); g.quadraticCurveTo(100 + s * 46, 132, 100, 152); g.closePath(); g.fill(); }
  g.beginPath(); g.moveTo(100, 84); g.quadraticCurveTo(124, 112, 100, 152); g.quadraticCurveTo(76, 112, 100, 84); g.fill();
  eyes(g, 86, 25, { sly: true, lid: FUR, iris: '#6a3a12', look: 2.5 }); g.strokeStyle = DARK; g.lineWidth = 4.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(112, 70); g.quadraticCurveTo(126, 60, 140, 66); g.stroke(); g.beginPath(); g.moveTo(60, 74); g.quadraticCurveTo(74, 70, 88, 74); g.stroke();
  ell(g, 100, 128, 10, 7.5, '#1a1210'); ell(g, 97, 126, 3, 2, 'rgba(255,255,255,.5)'); g.strokeStyle = '#1a1210'; g.lineWidth = 3; g.beginPath(); g.moveTo(100, 135); g.lineTo(100, 141); g.moveTo(100, 141); g.quadraticCurveTo(112, 150, 124, 138); g.stroke(); // a smirk on one side
  g.strokeStyle = 'rgba(58,32,22,.5)'; g.lineWidth = 1.6; for (const s of [-1, 1]) for (const a of [-.12, .1]) { g.beginPath(); g.moveTo(100 + s * 20, 132); g.lineTo(100 + s * 52, 132 + a * 60); g.stroke(); }
}
function mermaid(g) {
  base(g, '#0f5a66'); g.fillStyle = '#c9772a'; g.beginPath(); g.ellipse(100, 108, 58, 74, 0, 0, TAU); g.fill();
  g.fillStyle = '#e9c9b0'; g.beginPath(); g.moveTo(52, 205); g.quadraticCurveTo(60, 160, 86, 150); g.lineTo(114, 150); g.quadraticCurveTo(140, 160, 148, 205); g.closePath(); g.fill(); ell(g, 100, 140, 15, 14, '#d9b59a');
  g.fillStyle = '#e9c9b0'; g.beginPath(); g.ellipse(100, 98, 39, 46, 0, 0, TAU); g.fill(); cheeks(g, 112, 24, .3); eyes(g, 96, 16, { iris: '#1f7a6c', look: 0 }); brows(g, 76, 16, '#8a4a18', 0, 3); ell(g, 100, 108, 4.5, 3.6, '#d9b59a'); smile(g, 121, 9, '#9a4038');
  g.fillStyle = '#c9772a'; g.beginPath(); g.moveTo(60, 96); g.quadraticCurveTo(56, 44, 100, 46); g.quadraticCurveTo(144, 44, 140, 96); g.quadraticCurveTo(132, 66, 100, 62); g.quadraticCurveTo(68, 66, 60, 96); g.fill();
  g.strokeStyle = '#f0c050'; g.lineWidth = 5; g.beginPath(); g.moveTo(62, 70); g.quadraticCurveTo(100, 54, 138, 70); g.stroke(); ell(g, 100, 60, 5, 5, '#8ff0dc');
  g.fillStyle = 'rgba(120,235,215,.55)'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 176 + i * 12); for (let x = 0; x <= 200; x += 25) g.quadraticCurveTo(x + 12, 168 + i * 12 + (x / 25 % 2 ? 9 : -3), x + 25, 176 + i * 12); g.lineTo(200, 205); g.lineTo(0, 205); g.closePath(); g.fill(); }
}
const FACES = {
  renert: fox, melusina: mermaid,
  maisy: g => human(g, { bg: '#7a2a30', skin: 0xf0c9ac, coat: 0xa8323a, scarf: 0xf0e6d2, hair: 0x8a6238, hat: 'beanie', hatColor: 0xb8323a, pom: 0xf6efe0, grin: true, eyes: { iris: '#4a3320' } }),
  gast: g => human(g, { bg: '#1f3a5c', skin: 0xdca27c, coat: 0x27324a, scarf: 0xd9a02c, hair: 0x33353a, hat: 'cap', hatColor: 0x26395c, beard: 0x4a4c52, moustache: 0x33353a, wide: 84, brow: '#2a2c30' }),
  leonie: g => human(g, { bg: '#5a3a66', skin: 0xf3d3bc, coat: 0x5a2a4a, scarf: 0xe9e3d6, hair: 0xd8d5cf, bun: true, glasses: '#7a5a3a', old: true, fringe: -6, brow: '#a8a49c', eyes: { iris: '#4a5a6a' } }),
  neckel: g => human(g, { bg: '#1a567e', skin: 0xc68a62, coat: 0xe07a1e, scarf: 0x1b6fa8, hair: 0x15110f, hat: 'beanie', hatColor: 0x1f6f9c, beard: 0x1d1512, wide: 84, brow: '#15110f' }),
  joss: g => human(g, { bg: '#8a2a2a', skin: 0xa06a45, coat: 0xd6e23a, scarf: null, hair: 0x15110f, hat: 'band', hatColor: 0xe8452c, grin: true, fringe: 4, brow: '#15110f', eyes: { iris: '#2a1c14' } }),
  tun: g => human(g, { bg: '#3f4a34', skin: 0xecc1a2, coat: 0x5a4636, scarf: 0x2f6a5a, hair: 0xb9b5ae, glasses: true, beard: 0xc9c5be, old: true, fringe: -14, brow: '#8b8883', eyes: { iris: '#4a4034' } }),
};
/** A new canvas with the face of `id`. */
export function portrait(id, size = 128) {
  const c = document.createElement('canvas'), k = Math.min(3, globalThis.devicePixelRatio || 1); c.width = c.height = Math.round(size * k); c.style.width = c.style.height = size + 'px'; const g = c.getContext('2d'); g.scale(c.width / 200, c.width / 200); (FACES[id] ?? FACES.renert)(g); g.restore(); return c;
}
export const FACE_IDS = Object.keys(FACES);
