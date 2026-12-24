// The minimap set in a bicycle wheel (its rim is the speedometer) and the compass tape.
import { paint } from '../map/paint.js';
import { SIGN } from '../map/labels.js';
import { bearing, turn, fmtDist } from './logic.js';
import { clamp } from '../../core/util.js';
const css = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#e3b04f', TAU = Math.PI * 2, RADII = [115, 230, 460, 800];

export function createGauge(ctx, wheelEl, tapeEl) {
  const dpr = Math.min(2, devicePixelRatio || 1), W = wheelEl.getContext('2d'), T = tapeEl.getContext('2d'), P = 560; let size = 0, tw = 0;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = P; return { c, g: c.getContext('2d'), x: 1e9, z: 1e9, s: 1, r: 0 }; };
  let front = mk(), back = mk(), job = null, level = 0;
  function resize() { const a = wheelEl.clientWidth, b = tapeEl.clientWidth; if (a) { size = a; wheelEl.width = wheelEl.height = Math.round(a * dpr); } if (b) { tw = b; tapeEl.width = Math.round(b * dpr); tapeEl.height = Math.round(46 * dpr); } }
  /** The local map patch is repainted in slices over several frames, then swapped in. */
  function patch(x, z, r) {
    if (job) { const t0 = performance.now(); do if (job.next().done) { job = null; const t = front; front = back; back = t; return true; } while (performance.now() - t0 < 1.2); return false; }
    if (Math.hypot(x - front.x, z - front.z) > r * .42 || front.r !== r) { back.x = x; back.z = z; back.r = r; back.s = P / (r * 2.95); job = paint(back.g, ctx.world, ctx.claimed, { x, z, s: back.s, w: P, h: P }); } return false;
  }
  function wheel(x, z, head, kmh, top, alt, markers, target, py) {
    if (!size) return; level = alt > RADII[level] * 1.1 && level < 3 ? level + 1 : level && alt < RADII[level - 1] * .8 ? level - 1 : level;
    const g = W, R = size / 2, rim = size * .055, r = R - rim - 2, m = RADII[level], k = r / m; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size); g.save(); g.beginPath(); g.arc(R, R, r + 1, 0, TAU); g.fillStyle = '#0f1c2d'; g.fill(); g.clip(); g.translate(R, R); g.rotate(-head);
    if (front.r) { const q = k / front.s; g.save(); g.translate((front.x - x) * k, (front.z - z) * k); g.scale(q, q); g.drawImage(front.c, -P / 2, -P / 2); g.restore(); } g.restore();
    const ch = Math.cos(-head), sh = Math.sin(-head), put = (mx, mz, f) => { let dx = (mx - x) * k, dz = (mz - z) * k; const d = Math.hypot(dx, dz), out = d > r - 9; if (out) { dx *= (r - 9) / d; dz *= (r - 9) / d; } f(R + dx * ch - dz * sh, R + dx * sh + dz * ch, out); };
    for (const q of markers) put(q.x, q.z, (a, b, out) => { if (out) return; g.beginPath(); g.arc(a, b, 4.6, 0, TAU); g.fillStyle = css(q.color); g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#0f1c2d'; g.stroke(); });
    if (target) put(target.x, target.z, (a, b, out) => { g.beginPath(); g.arc(a, b, out ? 6 : 7.5, 0, TAU); g.fillStyle = '#ef5560'; g.fill(); g.lineWidth = 2.2; g.strokeStyle = '#fff'; g.stroke(); });
    g.save(); g.translate(R, R); g.rotate(py); g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 7.5); g.lineTo(0, 3.5); g.lineTo(-7, 7.5); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#0f1c2d'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
    // rim: tyre, then the speed in brass, from the bottom clockwise with a gap for the valve
    const a0 = Math.PI * .56, span = TAU - .38, rr = R - rim / 2 - 1; g.lineCap = 'round'; g.lineWidth = rim + 1; g.strokeStyle = '#0f1c2d'; g.beginPath(); g.arc(R, R, rr, 0, TAU); g.stroke(); g.lineWidth = rim * .5; g.strokeStyle = '#4b627c'; g.beginPath(); g.arc(R, R, rr, a0, a0 + span); g.stroke();
    const v = clamp(kmh / top, 0, 1); if (v > .01) { g.strokeStyle = '#e3b04f'; g.beginPath(); g.arc(R, R, rr, a0, a0 + span * v); g.stroke(); }
    const nx = R + Math.sin(-head) * (r - 7), ny = R - Math.cos(-head) * (r - 7); g.beginPath(); g.arc(nx, ny, 8.5, 0, TAU); g.fillStyle = '#f3f6fa'; g.fill(); g.fillStyle = '#b3202c'; g.font = `600 12px ${SIGN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny + .8);
  }
  /** The five closest markers: a tape with fifty diamonds points nowhere. */
  const five = [null, null, null, null, null], dist = [0, 0, 0, 0, 0];
  function pickNear(list, x, z) { five.fill(null); dist.fill(900 * 900); for (const q of list) { let d = (q.x - x) ** 2 + (q.z - z) ** 2, m = q; for (let i = 0; i < 5; i++) if (d < dist[i]) { const a = dist[i], b = five[i]; dist[i] = d; five[i] = m; d = a; m = b; if (!m) break; } } }
  const NAMES = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }, DEG = Math.PI / 180;
  function tape(x, z, head, markers, target) {
    if (!tw) return; const g = T, w = tw, mid = w / 2, px = w / (150 * DEG); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, 46);
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(17,31,48,0)'); gr.addColorStop(.14, 'rgba(17,31,48,.86)'); gr.addColorStop(.86, 'rgba(17,31,48,.86)'); gr.addColorStop(1, 'rgba(17,31,48,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, 28); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 15) { const o = turn(d * DEG, head) * px; if (Math.abs(o) > mid - 12) continue; g.globalAlpha = clamp((mid - Math.abs(o)) / 50, 0, 1); const n = NAMES[d]; if (n) { g.font = `600 ${n.length > 1 ? 14 : 18}px ${SIGN}`; g.fillStyle = d === 0 ? '#ff8f97' : '#f3f6fa'; g.fillText(n, mid + o, 15); } else { g.fillStyle = '#a9bacb'; g.fillRect(mid + o - .75, 10, 1.5, 8); } }
    const mark = (q, col, big) => { const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz); let o = turn(bearing(dx, dz), head) * px; if (!big && Math.abs(o) > mid - 20) return; o = clamp(o, -mid + 14, mid - 14); g.globalAlpha = big ? 1 : clamp(1.2 - d / 900, .45, 1); const s = big ? 6.5 : 4.2; g.save(); g.translate(mid + o, 28); g.rotate(Math.PI / 4); g.fillStyle = col; g.fillRect(-s, -s, 2 * s, 2 * s); g.lineWidth = 1.6; g.strokeStyle = big ? '#fff' : '#0f1c2d'; g.strokeRect(-s, -s, 2 * s, 2 * s); g.restore(); if (big) { g.font = `600 13px ${SIGN}`; const t = fmtDist(d); g.lineWidth = 3; g.strokeStyle = 'rgba(15,28,45,.85)'; const tx = clamp(mid + o, 24, w - 24); g.strokeText(t, tx, 41); g.fillStyle = '#fff'; g.fillText(t, tx, 41); } };
    pickNear(markers, x, z); for (let i = five.length - 1; i >= 0; i--) if (five[i]) mark(five[i], css(five[i].color), false); if (target) mark(target, '#ef5560', true);
    g.globalAlpha = 1; g.fillStyle = '#e3b04f'; g.beginPath(); g.moveTo(mid - 5, 0); g.lineTo(mid + 5, 0); g.lineTo(mid, 6); g.fill();
  }
  return { wheel, tape, patch, resize, get busy() { return !!job; } };
}
