// Full-screen map: the city painted once, a sharp close-up when you zoom in, and fast travel. Services: map.
import { h, icon, put } from './hud/dom.js';
import { createWhere, createStops, createPlaces, fold, fmtDist } from './hud/logic.js';
import { paint, paintNow } from './map/paint.js';
import { createLabels } from './map/labels.js';
import { clamp } from '../core/util.js';
const hex = c => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c || '#e3b04f';
const KIND = { start: ['Good places to start', 'pin', '#e3b04f'], view: ['Viewpoints', 'eye', '#f6d796'], dock: ['Vel’OH docks', 'bike', '#7cc8ec'], quarter: ['Quarters', 'pin', '#e3b04f'], sight: ['Sights', 'flag', '#e3b04f'], street: ['Streets', 'bike', '#e3b04f'], mark: ['Things to do', 'flag', '#e3b04f'] }, ORDER = ['start', 'quarter', 'sight', 'view', 'street', 'dock'];
const MARK = { courier: 'Delivery', trial: 'Time trial', postcard: 'Postcard', target: 'Your next stop' };

export default async function create(ctx) {
  const { ui, state, events, services, world, camera } = ctx, dpr = Math.min(2, devicePixelRatio || 1), N = ctx.quality.tier === 'low' ? 2048 : 3072, S = N / 4800;
  const base = document.createElement('canvas'); base.width = base.height = N; const t0 = performance.now(); let spent = 0;
  for (let it = paint(base.getContext('2d'), world, ctx.claimed, { x: 0, z: 0, s: S, w: N, h: N }), t = performance.now(); !it.next().done;) { spent += performance.now() - t; await ctx.breathe(); t = performance.now(); }
  const labels = createLabels(world, ctx.claimed), stops = createStops(world, services.hud?.where ?? createWhere(world, ctx.ground)); const places = createPlaces(world, ctx.claimed); let root = null, was = false, dirty = false, sel = null, hover = null, W = 1, H = 1, sharp = null, sharpT = 0;
  const V = { x: -700, z: 600, s: .3 }; // centre and CSS px per metre

  // --- page
  const cv = h('canvas', { tabindex: '0', role: 'application', 'aria-label': 'City map. Arrow keys move, plus and minus zoom. The list next to it holds all places.' }), g = cv.getContext('2d'), bar = h('i'), barT = h('span'), pane = h('div', { cls: 'pane' }, cv);
  const zb = (t, l, f) => h('button', { type: 'button', cls: 'lr-ib', 'aria-label': l, title: l, onclick: f }, h('span', { style: 'font:600 24px/1 var(--sign)' }, t)), find = h('input', { cls: 'find', type: 'search', placeholder: 'Find a place', 'aria-label': 'Find a place' }), list = h('div', { cls: 'lr-list' }), card = h('div', { cls: 'lr-goto', hidden: true }), legend = h('div', { cls: 'lr-legend' });
  function fill() { const q = fold(find.value), pool = q ? [...stops, ...places] : stops; list.replaceChildren(...ORDER.flatMap(k => { const [t, ic] = KIND[k], a = pool.filter(s => s.kind === k && fold(s.name).includes(q)).slice(0, q ? 25 : 999); return a.length ? [h('h3', {}, icon(ic), t), ...a.map(s => { const b = h('button', { type: 'button', onclick: () => choose(s, true) }, s.name); s.b = b; if (s === sel) b.setAttribute('aria-current', 'true'); return b; })] : []; })); if (!list.children.length) list.append(h('p', { style: 'padding:10px 8px' }, 'Nothing by that name. Try a street or a quarter.')); }
  find.addEventListener('input', fill); find.addEventListener('keydown', e => { if (e.key === 'Enter') list.querySelector('button')?.click(); });
  function choose(s, move) {
    sel?.b?.removeAttribute('aria-current'); sel = s; card.hidden = !s; if (!s) { ask(); return; } s.b?.setAttribute('aria-current', 'true'); if (!move) s.b?.scrollIntoView({ block: 'nearest' });
    const me = here(); card.replaceChildren(h('strong', {}, s.name), h('span', { cls: 'lr-note' }, `${s.kind === 'mark' ? `${MARK[s.what] ?? ''}, ` : s.kind === 'dock' ? `Vel’OH dock${s.n ? ` with ${s.n} stands` : ''}, ` : ''}${fmtDist(Math.hypot(s.x - me.x, s.z - me.z))} away`), s.what !== 'target' && h('button', { type: 'button', cls: 'lr-btn main', onclick: () => travel(s) }, state.mode === 'fly' ? 'Fly there' : 'Ride from here') || ''); if (move) { V.x = s.x; V.z = s.z; V.s = Math.max(V.s, 1.1); } ask();
  }
  function travel(s) { close(); events.emit('sound', { name: 'whoosh' }); if (state.mode === 'fly' && services.fly?.goto) services.fly.goto(s.x, -60, clamp(s.z + 85, -2300, 2300), 0, -28); else ctx.setMode('ride', { at: [s.x, s.z] }); events.emit('toast', { text: s.name, icon: s.kind === 'dock' ? 'dock' : KIND[s.kind][1], ms: 2600 }); }

  const here = () => state.mode === 'ride' ? state.player.pos : camera.position, k0 = () => Math.min(W, H) / 4800;
  const to = (x, z) => [W / 2 + (x - V.x) * V.s, H / 2 + (z - V.z) * V.s];
  function hold() { V.s = clamp(V.s, k0() * .95, 4); const a = Math.max(0, 2400 - W / 2 / V.s * .6), b = Math.max(0, 2400 - H / 2 / V.s * .6); V.x = clamp(V.x, -a, a); V.z = clamp(V.z, -b, b); }
  function ask() { if (!dirty && root) { dirty = true; requestAnimationFrame(draw); } }
  function zoom(f, mx = W / 2, my = H / 2) { const s0 = V.s, wx = V.x + (mx - W / 2) / s0, wz = V.z + (my - H / 2) / s0; V.s = clamp(s0 * f, k0() * .95, 4); V.x = wx - (mx - W / 2) / V.s; V.z = wz - (my - H / 2) / V.s; ask(); }
  /** Repaints the visible part (plus a margin) at full resolution once the view rests. */
  function sharpen() {
    sharpT = 0; if (!root) return; const s = V.s * dpr; if (s <= S * 1.05) { sharp = null; return; } const w = Math.round(W * dpr * 1.4), hh = Math.round(H * dpr * 1.4), c = sharp?.c ?? document.createElement('canvas'); if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
    const t = performance.now(); paintNow(c.getContext('2d'), world, ctx.claimed, { x: V.x, z: V.z, s, w, h: hh }); sharp = { c, x: V.x, z: V.z, s: V.s, w: w / dpr, h: hh / dpr }; info.sharpMs = Math.round(performance.now() - t); ask();
  }
  const covers = () => sharp && Math.abs(sharp.s - V.s) < 1e-6 && Math.abs(V.x - sharp.x) * V.s * 2 < sharp.w - W + 1 && Math.abs(V.z - sharp.z) * V.s * 2 < sharp.h - H + 1;
  function pin(x, y, s) {
    const c = KIND[s.kind][2], big = s === sel || s === hover, r = (s.kind === 'dock' ? (V.s > .55 ? 7 : 4) : V.s > .4 ? 7.5 : 5) * (big ? 1.45 : 1); g.fillStyle = c; g.strokeStyle = s === sel ? '#fff' : '#0f1c2d'; g.lineWidth = s === sel ? 2.5 : 1.8; g.beginPath();
    if (s.kind === 'view') { g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.15, y + r * .85); g.lineTo(x - r * 1.15, y + r * .85); g.closePath(); } else if (s.kind !== 'dock') { g.moveTo(x, y + r * 1.6); g.quadraticCurveTo(x - r * 1.5, y, x - r, y - r * .5); g.arc(x, y - r * .5, r, Math.PI, 0); g.quadraticCurveTo(x + r * 1.5, y, x, y + r * 1.6); } else g.arc(x, y, r, 0, 7); g.stroke(); g.fill();
    if (s.kind === 'dock' && r > 6) { g.strokeStyle = '#12304a'; g.lineWidth = 1.3; g.beginPath(); g.arc(x - 2.8, y + 1.2, 2.1, 0, 7); g.moveTo(x + 4.9, y + 1.2); g.arc(x + 2.8, y + 1.2, 2.1, 0, 7); g.moveTo(x - 2.8, y + 1.2); g.lineTo(x - .8, y - 2.4); g.lineTo(x + 2, y - 2.4); g.lineTo(x + 2.8, y + 1.2); g.stroke(); }
  }
  function draw() {
    dirty = false; if (!root) return; const t = performance.now(); hold(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0f1c2d'; g.fillRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (!covers()) { const [x, y] = to(-2400, -2400); g.drawImage(base, x, y, 4800 * V.s, 4800 * V.s); if (V.s * dpr > S * 1.05) { clearTimeout(sharpT); sharpT = setTimeout(sharpen, 110); } }
    if (sharp && V.s * dpr > S * 1.05) { const q = V.s / sharp.s, [x, y] = to(sharp.x, sharp.z); g.drawImage(sharp.c, x - sharp.w * q / 2, y - sharp.h * q / 2, sharp.w * q, sharp.h * q); }
    const vis = (sel && !stops.includes(sel) ? [...stops, sel] : stops).filter(s => { const [x, y] = to(s.x, s.z); s.sx = x; s.sy = y; return x > -12 && y > -12 && x < W + 12 && y < H + 12; }), me = here(), [mx, my] = to(me.x, me.z), keep = [[mx, my, 14, 14], [16 + legend.offsetWidth / 2, 16 + legend.offsetHeight / 2, legend.offsetWidth / 2, legend.offsetHeight / 2], [140, H - 36, 130, 24]], marks = services.quests?.markers ?? [], act = services.quests?.active, name = hover ?? sel;
    if (V.s > .4) for (const s of vis) keep.push([s.sx, s.sy, 8, 8]); if (name) { g.font = '600 15px Bahnschrift, "DIN Alternate", sans-serif'; keep.push([name.sx, name.sy - 28, g.measureText(name.name).width / 2 + 12, 14]); } for (const q of marks) { const [x, y] = to(q.x, q.z); q.sx = x; q.sy = y; if (V.s > .4) keep.push([x, y, 9, 9]); }
    vis.sort((a, b) => (a === sel || a === hover ? 1 : 0) - (b === sel || b === hover ? 1 : 0)); for (const k of ['dock', 'view', 'start', 'quarter', 'sight', 'street', 'mark']) for (const s of vis) if (s.kind === k) pin(s.sx, s.sy, s);
    for (const q of marks) { g.save(); g.translate(q.sx, q.sy); g.rotate(Math.PI / 4); g.fillStyle = hex(q.color); g.strokeStyle = '#0f1c2d'; g.lineWidth = 2; g.fillRect(-6, -6, 12, 12); g.strokeRect(-6, -6, 12, 12); g.restore(); }
    labels(g, W, H, V.s, to, keep);
    if (act?.target?.x) { const [x, y] = to(act.target.x, act.target.z); g.setLineDash([2, 8]); g.lineCap = 'round'; g.lineWidth = 3.5; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(mx, my); g.lineTo(x, y); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = '#ef5560'; g.fill(); g.lineWidth = 3; g.stroke(); }
    const e = camera.matrixWorld.elements, a = state.mode === 'ride' ? Math.PI - state.player.yaw : Math.atan2(-e[8], e[10]); g.save(); g.translate(mx, my); g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fillStyle = 'rgba(239,85,96,.35)'; g.fill(); g.rotate(a); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 9.5); g.lineTo(0, 4.5); g.lineTo(-9, 9.5); g.closePath(); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#8e1c27'; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore();
    if (name && name.sx !== undefined) { g.font = '600 15px Bahnschrift, "DIN Alternate", sans-serif'; const w = g.measureText(name.name).width + 22, x = clamp(name.sx, w / 2 + 6, W - w / 2 - 6), y = name.sy - 28; g.fillStyle = '#1b4384'; g.beginPath(); g.roundRect(x - w / 2, y - 13, w, 26, 4); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(x - w / 2 + 2.5, y - 10.5, w - 5, 21, 2.5); g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name.name, x, y + 1); }
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000].find(m => m * V.s > 60) ?? 2000; put(barT, m < 1000 ? `${m} m` : `${m / 1000} km`); bar.style.width = `${m * V.s}px`; info.drawMs = +(performance.now() - t).toFixed(1);
  }
  function size() { if (!root) return; const r = pane.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); sharp = null; ask(); }

  // --- pointers: drag, pinch, wheel, click a place
  const P = new Map(); let gap = 0, moved = 0; const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, hit = (x, y) => { let b = null, bd = 16; for (const s of stops) { const d = Math.hypot(s.sx - x, s.sy - y) - (s.kind === 'dock' ? 0 : 2); if (d < bd) { bd = d; b = s; } } return b; }, hitMark = (x, y) => { for (const q of services.quests?.markers ?? []) if (Math.hypot(q.sx - x, q.sy - y) < 11 && q.label) return { name: q.label, sx: q.sx, sy: q.sy, mark: q }; return null; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); moved = P.size > 1 ? 99 : 0; gap = 0; cv.classList.add('drag'); });
  cv.addEventListener('pointermove', e => { const q = at(e), p = P.get(e.pointerId); if (!p) { const n = hitMark(...q) ?? hit(...q); if (n !== hover && !(n?.mark && n.mark === hover?.mark)) { hover = n; cv.classList.toggle('hit', !!n); ask(); } return; } if (P.size === 1) { const dx = q[0] - p[0], dy = q[1] - p[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 4) { V.x -= dx / V.s; V.z -= dy / V.s; ask(); } } P.set(e.pointerId, q); if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; } });
  const up = e => { if (!P.delete(e.pointerId)) return; gap = 0; if (!P.size) cv.classList.remove('drag'); if (e.type === 'pointerup' && moved <= 4) { const m = hitMark(...at(e))?.mark; choose(m ? { kind: 'mark', what: m.kind, name: m.label, x: m.x, z: m.z } : hit(...at(e))); } }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('dblclick', e => zoom(1.8, ...at(e)));
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY, -240, 240) * .0018), ...at(e)); }, { passive: false });

  function onKey(e) {
    e.stopPropagation(); const field = e.target === find; if (e.code === 'Escape' || (e.code === 'KeyM' && !field)) { e.preventDefault(); close(); return; } if (field) return;
    if (e.code === 'Tab') { const f = [...root.querySelectorAll('canvas,button,input')].filter(x => x.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } return; }
    const d = 90 / V.s, k = e.key; if (e.target === cv && /^Arrow/.test(k)) { V.x += (k === 'ArrowRight' ? d : k === 'ArrowLeft' ? -d : 0); V.z += (k === 'ArrowDown' ? d : k === 'ArrowUp' ? -d : 0); e.preventDefault(); ask(); } else if (k === '+' || k === '=') zoom(1.4); else if (k === '-') zoom(1 / 1.4); else if (k === '0') { V.s = 0; ask(); }
  }
  const me = () => { const p = here(); V.x = p.x; V.z = p.z; V.s = Math.max(V.s, .9); ask(); cv.focus(); };
  function open(o = {}) {
    if (root || state.mode === 'title' || state.paused) return; state.paused = was = true; ctx.input.keys.clear(); ctx.input.pressed.clear(); services.hud?.panels?.close?.();
    root = h('div', { cls: 'lr-map', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Map', onkeydown: onKey }, pane, h('aside', { cls: 'lr-side' }, h('header', {}, h('h2', {}, 'Where to?'), h('button', { type: 'button', cls: 'lr-link', onclick: close }, 'Close')), find, list, card)); if (!pane.contains(bar)) pane.append(h('div', { cls: 'lr-zoom' }, zb('+', 'Zoom in', () => zoom(1.5)), zb('−', 'Zoom out', () => zoom(1 / 1.5)), h('button', { type: 'button', cls: 'lr-ib', 'aria-label': 'Go to where I am', title: 'Go to where I am', onclick: me }, icon('pin')), h('div', { cls: 'lr-scale' }, barT, bar)), legend);
    const kinds = new Map((services.quests?.markers ?? []).filter(m => m.kind !== 'target').map(m => [m.kind, m.color])); legend.hidden = !kinds.size; legend.replaceChildren(...[...kinds].map(([k, c]) => h('span', {}, h('i', { style: `background:${hex(c)}` }), MARK[k] ?? k)));
    ui.append(root); sel = hover = null; card.hidden = true; find.value = ''; fill(); const p = here(); V.x = o.x ?? p.x; V.z = o.z ?? p.z; V.s = o.s ?? .62; size(); cv.focus({ preventScroll: true });
  }
  function close() { if (!root) return; root.remove(); root = null; clearTimeout(sharpT); sharp = null; P.clear(); document.activeElement?.blur?.(); if (was) { was = false; state.paused = false; ctx.input.keys.clear(); ctx.input.pressed.clear(); } }
  events.on('key', c => { if (c === 'KeyM') root ? close() : open(); else if (c === 'Escape' && root) queueMicrotask(close); }); events.on('resize', size); events.on('mode', close);
  const info = { paintMs: Math.round(spent), buildMs: Math.round(performance.now() - t0), drawMs: 0, sharpMs: 0, stops: stops.length };
  services.map = { toggle: () => root ? close() : open(), show: open, close, info, stops, get open() { return !!root; } };
  return null;
}
