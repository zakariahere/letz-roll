// One painted 2048² texture for the whole market: planks, shingles, lit shelves, shop signs, stripes. Drawn in code.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
const S = 2048, rect = (x, y, w, h, mw = 1, mh = 1, i = 3) => ({ u0: (x + i) / S, u1: (x + w - i) / S, v0: 1 - (y + h - i) / S, v1: 1 - (y + i) / S, mw, mh, px: [x, y, w, h] });
export const UV = { white: [1056 / S, 1 - 1760 / S], wood: rect(0, 0, 1024, 640, 4, 2.5), shingle: rect(1024, 0, 1024, 640, 4, 2.5), red: rect(0, 1728, 512, 256, 3.5, .5), green: rect(512, 1728, 512, 256, 3.5, .5), hearts: rect(1152, 1728, 640, 160, 3.4, .85), menu: rect(1800, 1728, 200, 256) };
for (let i = 0; i < 4; i++) UV['shelf' + i] = rect((i % 2) * 1024, 640 + (i >> 1) * 400, 1024, 400);
UV.heart1 = rect(1152, 1736, 128, 144); UV.star1 = rect(1280, 1736, 128, 144);
for (let i = 0; i < 12; i++) UV['sign' + i] = rect((i % 4) * 512, 1440 + Math.floor(i / 4) * 96, 512, 96);
const SIGNS = [['De Waarme Pot', 'Glühwäin & Punsch'], ['Kichelcher-Kinnek', 'Gromperekichelcher'], ['Zockerstär', 'Boxemännercher & Kichelcher'], ['Beim Grillmeeschter', 'Mettwurscht & Zooss'], ["D'Wafelhaischen", 'Wafelen & Crêpen'], ['Käerzeliicht', 'Käerzen & Luuchten'], ['Holzwichtel', 'Spillsaachen aus Holz'], ['Beienhaus', 'Hunneg & Téi'], ['Wollmaus', 'Mutzen & Händschen'], ['Stärestëbs', 'Kugelen & Stären'], ['Schockelaskummer', 'Schockela & Praliné'], ['Kéisglack', 'Raclette & Kéis']];
export function paintAtlas(renderer) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), R = rng(2412); const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  box(0, 0, S, S, '#fff');
  // planks, 14 cm wide, near white so vertex colour sets the stain
  for (let y = 0; y < 640; y += 36) { const l = 74 + R() * 14; box(0, y, 1024, 36, `hsl(31 ${14 + R() * 12}% ${l}%)`); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(70,38,12,${.05 + R() * .13})`; g.lineWidth = .6 + R() * 1.6; const yy = y + 3 + R() * 30, a = R() * 1024; g.beginPath(); g.moveTo(a, yy); g.bezierCurveTo(a + 60, yy + R() * 4 - 2, a + 130, yy + R() * 4 - 2, a + 90 + R() * 260, yy); g.stroke(); } if (R() < .6) { const kx = R() * 1000, ky = y + 10 + R() * 16; g.fillStyle = 'rgba(80,42,14,.5)'; g.beginPath(); g.ellipse(kx, ky, 5, 3.4, 0, 0, 7); g.fill(); } box(0, y, 1024, 2.5, 'rgba(255,240,215,.35)'); box(0, y + 32, 1024, 4, 'rgba(38,20,8,.72)'); }
  // cedar shingles
  for (let j = 0, y = 0; y < 640; y += 40, j++) for (let x = -(j % 2) * 26; x < 1024; x += 0) { const w = 34 + R() * 24, a = Math.max(0, x), b = Math.min(1024, x + w); box(1024 + a, y, b - a, 40, `hsl(28 ${14 + R() * 14}% ${58 + R() * 26}%)`); box(1024 + a, y, Math.min(2.5, b - a), 40, 'rgba(25,14,8,.6)'); box(1024 + a, y + 33, b - a, 7, 'rgba(25,14,8,.5)'); x += w; }
  // lit back shelves: wine and food, sweets, candles and baubles, toys and wool
  for (let i = 0; i < 4; i++) {
    const [X, Y, W, H] = UV['shelf' + i].px; g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); const bg = g.createRadialGradient(X + W / 2, Y + 60, 30, X + W / 2, Y + H * .5, W * .62); bg.addColorStop(0, '#ffdf9c'); bg.addColorStop(.55, '#e39a48'); bg.addColorStop(1, '#8a4a1c'); g.fillStyle = bg; g.fillRect(X, Y, W, H);
    for (let x = 0; x < W; x += 48) box(X + x, Y, 2, H, 'rgba(70,32,8,.35)');
    const pal = [['#7d1420', '#3d5a2a', '#c98a2c', '#8c3a1a'], ['#7a3f1a', '#c98a3c', '#f3e3c2', '#b3202a', '#e0a83a'], ['#c0202c', '#e6b34a', '#2f6a48', '#f6ead0', '#31507f'], ['#c0303a', '#2c6e7f', '#e2b04a', '#477a3c', '#efe5d0']][i];
    for (let s = 0; s < 3; s++) { const sy = Y + 122 + s * 128; box(X, sy, W, 10, '#5b2f12'); box(X, sy + 10, W, 9, 'rgba(50,20,5,.35)'); for (let x = 14; x < W - 30;) { const c = pal[Math.floor(R() * pal.length)], w = 20 + R() * 26; let h = 40 + R() * 44; g.fillStyle = c;
      if (i === 0 && s < 2) { h = 82; const bw = 22; g.fillRect(X + x, sy - 52, bw, 52); g.fillRect(X + x + 7, sy - h, 8, 34); box(X + x + 2, sy - 40, bw - 4, 20, '#f2e4c4'); x += 30; continue; }
      if (i === 2 && s !== 1) { g.beginPath(); g.arc(X + x + w / 2, sy - w / 2, w / 2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(X + x + w * .36, sy - w * .66, w * .11, 0, 7); g.fill(); x += w + 6; continue; }
      if (i === 2) { g.fillRect(X + x, sy - h, w * .6, h); g.fillStyle = '#fffbe0'; g.beginPath(); g.ellipse(X + x + w * .3, sy - h - 9, 4, 9, 0, 0, 7); g.fill(); x += w * .6 + 10; continue; }
      if (i === 3 && s === 1) { g.beginPath(); g.ellipse(X + x + w / 2, sy, w * .62, 40, 0, Math.PI, 0); g.fill(); box(X + x - w * .12, sy - 12, w * 1.24, 12, '#f5efe2'); g.fillStyle = '#f5efe2'; g.beginPath(); g.arc(X + x + w / 2, sy - 42, 8, 0, 7); g.fill(); x += w * 1.24 + 10; continue; }
      g.fillRect(X + x, sy - h, w, h); g.fillStyle = 'rgba(255,235,190,.75)'; g.fillRect(X + x + 4, sy - h * .62, w - 8, h * .24); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X + x + 2, sy - h, 4, h); x += w + 5 + R() * 8; } }
    g.restore();
  }
  SIGNS.forEach(([a, b], i) => { const [x, y, w, h] = UV['sign' + i].px; box(x, y, w, h, ['#5a1016', '#1d3f2b', '#3a2110'][i % 3]); g.strokeStyle = '#e9bd62'; g.lineWidth = 4; g.strokeRect(x + 9, y + 9, w - 18, h - 18); g.textAlign = 'center'; g.fillStyle = '#ffe7ae'; g.font = 'italic 700 42px Georgia, "Times New Roman", serif'; g.fillText(a, x + w / 2, y + 50, w - 50); g.fillStyle = '#f2cf8c'; g.font = '600 21px Georgia, "Times New Roman", serif'; g.fillText(b, x + w / 2, y + 77, w - 50); });
  for (const [k, c] of [['red', '#b3151d'], ['green', '#1f5a37']]) { const [x, y, w, h] = UV[k].px; for (let i = 0; i < 16; i++) box(x + i * w / 16, y, w / 16, h, i % 2 ? '#fbf1de' : c); }
  { const [x, y, w, h] = UV.hearts.px; box(x, y, w, h, '#7b1c1c'); g.strokeStyle = '#f1d9a8'; g.lineWidth = 5; g.strokeRect(x + 8, y + 8, w - 16, h - 16); for (let i = 0; i < 5; i++) { const cx = x + (i + .5) * w / 5, cy = y + h / 2; g.fillStyle = i % 2 ? '#f1d9a8' : '#fff3dc'; g.beginPath(); if (i % 2) { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 15 : 36; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } } else { g.moveTo(cx, cy + 34); g.bezierCurveTo(cx - 58, cy - 8, cx - 26, cy - 48, cx, cy - 16); g.bezierCurveTo(cx + 26, cy - 48, cx + 58, cy - 8, cx, cy + 34); } g.fill(); } }
  { const [x, y, w, h] = UV.menu.px; box(x, y, w, h, '#5b3416'); box(x + 10, y + 10, w - 20, h - 20, '#20231f'); g.textAlign = 'left'; g.fillStyle = '#f4efdf'; g.font = '600 19px Georgia, serif'; ['Glühwäin  4,50', 'Punsch     3,80', 'Kichelcher 5,00', 'Kakao      3,50', 'Wafel       4,00'].forEach((t, i) => g.fillText(t, x + 22, y + 84 + i * 34, w - 44)); g.fillStyle = '#ffcf6a'; g.font = 'italic 700 28px Georgia, serif'; g.fillText('Haut', x + 62, y + 46); }
  box(1024, 1728, 100, 100, '#fff');
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
/** Skate-scratched ice. */
export function paintIce(renderer) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'), R = rng(77); g.fillStyle = '#d4e6f0'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 90; i++) { const x = R() * 1024, y = R() * 512, r = 40 + R() * 120, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${R() < .5 ? '255,255,255' : '150,190,215'},.22)`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(255,255,255,${.2 + R() * .5})`; g.lineWidth = .7 + R() * 1.2; const k = .45 + R() * .5, a = R() * 7; g.beginPath(); g.ellipse(512 + (R() - .5) * 70, 256 + (R() - .5) * 40, 470 * k, 215 * k, 0, a, a + .3 + R() * 1.4); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return t;
}
