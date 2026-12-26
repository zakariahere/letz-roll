// Fairground rides at the Winterlights market: the Riserad (big wheel) and the horse carousel. Stop beside one and press Enter (or tap).
// The camera sits in a cabin or on a horse; drag to look round, Enter to get off. Services: fair.
import { skateAt } from './thrills/logic.js';
import { RIDES, FREE, TAU, cabinAt, lift, lowest, horseAt, lookYaw, turns, createLog } from './fair/logic.js';

const CSS = `.fr-fade{position:absolute;inset:0;background:#0f1c2d;opacity:0;transition:opacity .35s;pointer-events:none;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center}.fr-fade.on{opacity:1}
.fr-fade b{font:600 clamp(24px,4vw,38px)/1.15 var(--sign,sans-serif);color:#fff}.fr-fade span{font-size:17px;color:var(--soft,#c3cfdc)}.fr-fade i{font-style:normal;font:500 15px/1 var(--sign,sans-serif);color:var(--brass2,#f6d796);letter-spacing:.04em;text-transform:uppercase}`;

export default async function create(ctx) {
  const { events, state, services, ui, camera, input, ground, env } = ctx, mk = services.market; if (!mk?.wheel && !mk?.carousel) return null;
  const gates = mk.spots.filter(s => RIDES[s.kind] && mk[s.kind]).map(s => ({ ride: RIDES[s.kind], at: mk[s.kind], x: s.x, z: s.z, y: ground.height(s.x, s.z) })); if (!gates.length) return null;
  const log = createLog(globalThis.localStorage);
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const ask = document.createElement('button'); ask.className = 'lf-ask out'; ask.type = 'button'; const askK = document.createElement('kbd'), askT = document.createElement('span'), askS = document.createElement('small'); askK.textContent = 'Enter'; ask.append(askK, askT, askS);
  const fade = document.createElement('div'); fade.className = 'fr-fade'; fade.setAttribute('role', 'status'); ui.append(ask, fade);

  let near = null, shown = '', ride = null, cool = 0, clock = 0;
  function start(g) {
    if (ride || !g || state.mode !== 'ride' || state.paused) return false;
    ride = { g, phase: 'in', t: 0, i: 0, t0: 0, yaw: 0, pitch: 0, top: false };
    fade.innerHTML = '<b></b><span></span><i></i>'; fade.children[0].textContent = g.ride.name; fade.children[1].textContent = g.ride.note; fade.children[2].textContent = FREE; fade.classList.add('on');
    events.emit('sound', { name: 'tram_bell', gain: .5 }); return true;
  }
  function stop() { if (ride && ride.phase === 'on') { ride.phase = 'out'; ride.t = 0; fade.innerHTML = ''; fade.classList.add('on'); } }
  function board(t) {
    const r = ride, a = r.g.at; r.phase = 'on'; r.t0 = t; r.i = r.g.ride.id === 'wheel' ? lowest(a, t) : 0; r.yaw = r.pitch = 0; fade.classList.remove('on');
    const k = log.take(r.g.ride.id); if (k.first) events.emit('toast', { text: k.all ? 'All three rides taken. Total fare: 0,00 €' : `${r.g.ride.name}: fare 0,00 €`, icon: '🎠', ms: 4500 });
  }
  function pose(t, dt) {
    const r = ride, a = r.g.at, m = input.mouse; if (m.down) { r.yaw -= m.dx * .004; r.pitch = Math.max(-1.1, Math.min(.7, r.pitch - m.dy * .004)); } else { r.yaw *= Math.exp(-dt * .25); r.pitch *= Math.exp(-dt * .25); }
    r.yaw += (input.axis?.('KeyE', 'KeyQ') ?? 0) * dt * 1.2;
    if (r.g.ride.id === 'wheel') {
      const p = cabinAt(a, r.i, t), up = lift(a, r.i, t), sway = Math.sin(t * .8 + r.i) * .035; camera.position.set(p[0], p[1] - 1.12, p[2]);
      camera.rotation.set(-.1 - .16 * Math.max(0, up) + r.pitch, lookYaw(-.42, .9) + r.yaw, sway * .5, 'YXZ'); // facing the Pétrusse valley and Pont Adolphe
      if (!r.top && up > .985) { r.top = true; events.emit('toast', { text: `Top of the Riserad, ${Math.round(a.R * 2 + 3)} m over Place de la Constitution`, icon: '🎡', ms: 5000 }); if (env.night > .4) for (let k = 0; k < 3; k++) { const x = a.x - 70 + k * 22, z = a.z + 95; services.fireworks?.fire([x, ground.height(x, z) + 1, z], undefined, .6 + k * .7); } }
      if (turns(a.speed, r.t0, t) >= r.g.ride.turns) stop();
    } else if (r.g.ride.id === 'rink') {
      const w = (t - r.t0) * r.g.ride.speed, p = skateAt(a, w), q = skateAt(a, w + .06), dx = q[0] - p[0], dz = q[1] - p[1]; camera.position.set(p[0], a.y + 1.6 + Math.abs(Math.sin(t * 2.6)) * .04, p[1]);
      camera.rotation.set(-.08 + r.pitch, lookYaw(dx, dz) + r.yaw, .07 + Math.sin(t * 2.6) * .03, 'YXZ'); if (w / TAU >= r.g.ride.turns) stop();
    } else {
      const p = horseAt(a, r.i, t), q = horseAt(a, r.i, t + .05), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz) || 1; camera.position.set(p[0] - dx / d * .12, p[1] + 1.92, p[2] - dz / d * .12);
      camera.rotation.set(-.2 + r.pitch, lookYaw(dx, dz) + r.yaw, -.06, 'YXZ');
      if (turns(a.speed, r.t0, t) >= r.g.ride.turns) stop();
    }
    camera.updateMatrixWorld();
  }
  ask.addEventListener('click', () => { if (ride?.phase === 'on') stop(); else start(near); });
  events.on('key', k => { if (k !== 'Enter' && k !== 'NumpadEnter') return; if (ride?.phase === 'on') stop(); else start(near); });
  events.on('mode', () => { if (ride) { ride = null; fade.classList.remove('on'); cool = 1; } near = null; });
  services.fair = { gates, log, get on() { return !!ride && ride.phase !== 'in'; }, get riding() { return ride?.g.ride.id ?? null; }, get near() { return near; }, start, stop };

  return {
    update(dt, t) {
      cool -= dt; clock = t;
      if (ride) {
        ride.t += dt;
        if (ride.phase === 'in' && ride.t > .45) board(t);
        if (ride.phase === 'on') pose(t, dt);
        else if (ride.phase === 'out') { if (ride.t < .4) pose(t, dt); else { ride = null; cool = 2; fade.classList.remove('on'); services.bike?.cam && (services.bike.cam.snap = true); events.emit('sound', { name: 'whoosh', gain: .4 }); } }
      }
      const p = state.player; near = null;
      if (state.mode === 'ride' && !state.seat && !ride && cool <= 0 && p.speed < 6 && !services.lifts?.near && !services.fly?.photo?.on) for (const g of gates) if (Math.hypot(g.x - p.pos.x, g.z - p.pos.z) < 7 && Math.abs(g.y - p.pos.y) < 4) { near = g; break; }
      const label = ride?.phase === 'on' ? 'Get off the ' + ride.g.ride.name : near ? near.ride.ask : '';
      if (label !== shown) { shown = label; if (label) { askT.textContent = label; askS.textContent = ride ? '' : 'free'; } ask.classList.toggle('out', !label); ask.tabIndex = label ? 0 : -1; }
    },
  };
}
