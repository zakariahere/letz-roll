// Free rides: the Pfaffenthal panoramic lift, the Grund lift and the funicular carry rider and bike between the valleys and the plateaus.
// Stop at a door and press Enter (or tap the sign). Services: lifts.
import * as THREE from 'three';
import { LIFTS, FREE, endsOf, endNear, yawTo, prompt, createLog } from './lifts/logic.js';

const CSS = `.lf-ask{position:absolute;left:50%;bottom:132px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:var(--plate,#1b4384);color:#fff;border:0;border-radius:6px;padding:9px 16px 8px;font:500 17px/1.2 var(--sign,sans-serif);box-shadow:inset 0 0 0 2px var(--plate,#1b4384),inset 0 0 0 3.5px rgba(255,255,255,.9),0 4px 14px rgba(5,12,22,.45);pointer-events:auto;cursor:pointer;transition:opacity .25s,transform .25s;white-space:nowrap}
.lf-ask.out{opacity:0;transform:translate(-50%,8px);pointer-events:none}.lf-ask kbd{font:600 13px/1 var(--sign,sans-serif);background:#fff;color:#1b4384;border-radius:4px;padding:4px 7px}.lf-ask small{font:400 13px/1 var(--sign,sans-serif);opacity:.8}
.touch .lf-ask{bottom:auto;top:118px}.touch .lf-ask kbd{display:none}
.lf-ride{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:10px;text-align:center;padding:24px;background:#0f1c2d;opacity:0;transition:opacity .4s;pointer-events:none}.lf-ride.on{opacity:1}
.lf-ride b{font:600 clamp(24px,4vw,38px)/1.15 var(--sign,sans-serif);color:#fff}.lf-ride span{font-size:17px;color:var(--soft,#c3cfdc)}.lf-ride i{font-style:normal;font:500 15px/1 var(--sign,sans-serif);color:var(--brass2,#f6d796);letter-spacing:.04em;text-transform:uppercase}
.lf-ride .lf-arrow{width:34px;height:34px;animation:lf-go 1s ease-in-out infinite}.lf-ride.down .lf-arrow{transform:rotate(180deg);animation-name:lf-go2}@keyframes lf-go{50%{translate:0 -10px}}@keyframes lf-go2{50%{translate:0 10px}}
@media(prefers-reduced-motion:reduce){.lf-ride .lf-arrow{animation:none}}`;
const ARROW = '<svg class="lf-arrow" viewBox="0 0 24 24" fill="none" stroke="#f6d796" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V4M5 11l7-7 7 7"/></svg>';

function sign() { // blue enamel disc with a white up-and-down arrow
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1b4384'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(64, 28); g.lineTo(64, 100); g.moveTo(46, 46); g.lineTo(64, 28); g.lineTo(82, 46); g.moveTo(46, 82); g.lineTo(64, 100); g.lineTo(82, 82); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default async function create(ctx) {
  const { events, state, services, ui, scene } = ctx, nav = services.bike?.nav; if (!nav) return null;
  const ends = endsOf(LIFTS, e => { const s = nav.nearest(e.at[0], e.at[1], e.at[2], null, 60); if (!s || Math.abs(s.y - e.at[1]) > 6) return null; return { x: s.x, y: s.y, z: s.z, yaw: e.face ? yawTo(s.x, s.z, e.face[0], e.face[1]) : s.yaw }; });
  for (const e of ends) e.other = ends[e.to]; if (!ends.length) return null;
  const log = createLog(globalThis.localStorage);

  const mat = new THREE.SpriteMaterial({ map: sign(), depthWrite: false, fog: false }); mat.color.setScalar(.42); // dim enough not to bloom at night
  for (const e of ends) { const s = new THREE.Sprite(mat); s.name = 'lift sign'; s.position.set(e.x, e.y + 4.3, e.z); s.scale.setScalar(.7); scene.add(s); ctx.lod(s, e.x, e.z, 2, 170); }

  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const ask = document.createElement('button'); ask.className = 'lf-ask out'; ask.type = 'button'; const askT = document.createElement('span'), askK = document.createElement('kbd'), askS = document.createElement('small'); askK.textContent = 'Enter'; askS.textContent = 'free'; ask.append(askK, askT, askS);
  const card = document.createElement('div'); card.className = 'lf-ride'; card.setAttribute('role', 'status'); ui.append(ask, card);

  let near = null, shown = null, ride = null, cool = 0;
  function start(e) {
    if (ride || !e || state.mode !== 'ride' || state.paused) return false;
    const dy = Math.round(Math.abs(e.other.y - e.y)); ride = { e, t: 0, moved: false }; cool = 2.5;
    card.innerHTML = `${ARROW}<b></b><span></span><i></i>`; card.children[1].textContent = e.lift.name; card.children[2].textContent = `${e.lift.note}. ${dy} m ${e.up ? 'up' : 'down'} to ${e.there.label}.`; card.children[3].textContent = FREE;
    card.classList.toggle('down', !e.up); card.classList.add('on'); events.emit('sound', { name: 'tram_bell', gain: .6 }); return true;
  }
  function arrive(e) {
    const o = e.other; services.bike?.spawn(o.x, o.z, o.yaw, o.y); events.emit('sound', { name: 'whoosh', gain: .5 });
    const r = log.take(e.lift.id); if (r.all) { events.emit('toast', { text: `All ${r.total} free rides taken. Total fare: 0,00 €`, icon: '🎟️', ms: 6000 }); events.emit('sound', { name: 'success' }); for (let i = 0; i < 3; i++) services.fireworks?.fire([o.x + i * 4 - 4, o.y + 1.5, o.z], undefined, 1.2 + i * .4); }
    else if (r.first) events.emit('toast', { text: `Free ride ${r.n} of ${r.total}: ${e.lift.name}`, icon: '🎟️', ms: 4500 });
  }
  ask.addEventListener('click', () => start(near)); events.on('key', k => { if (k === 'Enter' || k === 'NumpadEnter') start(near); });
  events.on('mode', () => { near = null; });
  services.lifts = { ends, log, get near() { return near; }, get riding() { return !!ride; }, start };

  return {
    update(dt) {
      cool -= dt;
      if (ride) { ride.t += dt; if (!ride.moved && ride.t > .5) { ride.moved = true; arrive(ride.e); } if (ride.t > 2.3) { card.classList.remove('on'); ride = null; } }
      const p = state.player; near = state.mode === 'ride' && !ride && cool <= 0 && !services.fly?.photo?.on && p.speed < 7 ? endNear(ends, p.pos.x, p.pos.y, p.pos.z) : null;
      if (near !== shown) { shown = near; if (near) askT.textContent = prompt(near); ask.classList.toggle('out', !near); ask.tabIndex = near ? 0 : -1; }
    },
  };
}
