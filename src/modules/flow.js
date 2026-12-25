// Flow: a small scoreboard for stylish riding. Air time, speed, stairs and close shaves chain into a line with a multiplier. Services: flow.
import { createFlow, loadBest, gap, KEEP } from './flow/score.js';

const CSS = `.fl{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:grid;justify-items:center;gap:6px;pointer-events:none;transition:opacity .3s}.fl.out{opacity:0}
.fl-line{display:flex;align-items:baseline;gap:10px;background:var(--panel,rgba(17,31,48,.9));border-radius:12px;padding:6px 16px 7px;font:600 22px/1 var(--sign,sans-serif);color:#fff;position:relative;overflow:hidden}
.fl-line b{color:var(--brass2,#f6d796);font-weight:600}.fl-line i{position:absolute;left:0;bottom:0;height:3px;width:100%;background:var(--brass,#e3b04f);transform-origin:left;font-style:normal}
.fl-pop{font:500 16px/1.2 var(--sign,sans-serif);color:#fff;text-shadow:0 1px 6px rgba(5,12,22,.9);animation:fl-up 1.6s ease-out forwards}.fl-pop b{color:var(--brass2,#f6d796);font-weight:600}
@keyframes fl-up{0%{opacity:0;transform:translateY(8px)}12%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-10px)}}
.touch .fl{bottom:auto;top:112px}@media(prefers-reduced-motion:reduce){.fl-pop{animation-duration:.01s;animation-delay:1.5s;animation-direction:reverse}}`;
const fmt = n => Math.round(n).toLocaleString('en-GB');

export default async function create(ctx) {
  const { events, state, services, ui } = ctx, store = globalThis.localStorage;
  const F = createFlow(loadBest(store), s => { try { store?.setItem('lr.flow', JSON.stringify(s)); } catch {} });
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const box = document.createElement('div'); box.className = 'fl out'; box.setAttribute('aria-hidden', 'true'); const pops = document.createElement('div'), line = document.createElement('div'); line.className = 'fl-line'; const pts = document.createElement('span'), mult = document.createElement('b'), bar = document.createElement('i'); line.append(pts, mult, bar); box.append(pops, line); ui.append(box);
  let crashed = false, shownPts = -1, shownMult = -1, on = false;
  events.on('crash', () => { crashed = true; });
  services.flow = { state: F.state, get best() { return F.state.best; } };
  const S = { riding: false, grounded: true, speed: 0, stairs: false, near: 99, crashed: false };

  return {
    update(dt) {
      const p = state.player, riding = state.mode === 'ride' && !services.lifts?.riding && !services.fly?.landing;
      S.riding = riding; S.grounded = p.grounded; S.speed = Math.abs(p.speed); S.stairs = !!services.bike?.body?.stairs; S.motor = !!p.motor; S.crashed = crashed; crashed = false; S.near = 99;
      if (riding && S.speed > 3.5) { const x = p.pos.x, z = p.pos.z, y = p.pos.y; for (const list of [services.traffic?.cars, services.rail?.trams]) if (list) for (let i = 0; i < list.length; i++) { const v = list[i]; if (Math.abs(v.x - x) > 14 || Math.abs(v.z - z) > 14 || Math.abs((v.y ?? y) - y) > 3 || Math.abs(v.speed ?? 0) < 2 || v.hidden || v.gone) continue; const d = gap(x, z, v); if (d < S.near) S.near = d; } }
      for (const e of F.step(dt, S)) {
        if (e.type === 'trick') { const d = document.createElement('div'); d.className = 'fl-pop'; d.append(e.label + ' '); const b = document.createElement('b'); b.textContent = '+' + e.points; d.append(b); pops.append(d); while (pops.children.length > 3) pops.firstChild.remove(); setTimeout(() => d.remove(), 1700); events.emit('sound', { name: 'click', gain: .7 }); }
        else if (e.type === 'bank') { if (e.points >= 150 || e.best) events.emit('toast', { text: e.best ? `New best line: ${fmt(e.points)} points` : `Line banked: ${fmt(e.points)} points`, icon: e.best ? '🏅' : '✨', ms: e.best ? 4500 : 2600, tag: 'flow' }); if (e.best && e.points >= 300) events.emit('sound', { name: 'success', gain: .7 }); }
        else if (e.type === 'lost' && e.points >= 100) events.emit('toast', { text: `Line lost: ${fmt(e.points)} points on the cobbles`, icon: '💥', ms: 2600, tag: 'flow' });
      }
      const st = F.state, show = riding && st.line > 0; if (show !== on) { on = show; box.classList.toggle('out', !show); }
      if (show) { if (st.line !== shownPts) { shownPts = st.line; pts.textContent = fmt(st.line); } if (st.mult !== shownMult) { shownMult = st.mult; mult.textContent = '×' + st.mult; } bar.style.transform = `scaleX(${Math.max(0, st.left / KEEP).toFixed(3)})`; }
    },
  };
}
