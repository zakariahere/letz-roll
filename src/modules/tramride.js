// Hop on the tram with your bike, as everyone in Luxembourg may, for free. Stop beside a tram with open doors and press Enter;
// you ride at the front window. Press Enter again at a stop to get off.
import { canBoard } from './thrills/logic.js';

export default async function create(ctx) {
  const { events, state, services, camera, input } = ctx, ask = services.ask, rail = services.rail; if (!ask || !rail?.trams?.length) return null;
  let tram = null, t = 0, yaw = 0, pitch = 0, stops = 0, wasOpen = true, cool = 0, total = 0, hy = 0, told = '';
  const board = tr => { if (tram || state.mode !== 'ride') return; tram = tr; t = 0; yaw = pitch = 0; stops = 0; wasOpen = true; state.seat = 'tram'; hy = Math.atan2(tr.front.x - tr.back.x, tr.front.z - tr.back.z); ask.card('Tram', tr.next ? `Next stop: ${tr.next}. Bikes travel free too` : 'Bikes travel free too', 'Free', 1); events.emit('sound', { name: 'tram_bell', gain: .6 }); };
  const leave = () => { const tr = tram; if (!tr) return; if (tr.doors < .3) { events.emit('toast', { text: `The doors open at the next stop${tr.next ? ': ' + tr.next : ''}`, icon: '🚋', ms: 3000, tag: 'tram' }); return; }
    const s = services.bike?.nav?.nearest(tr.x, tr.y, tr.z, null, 160); tram = null; state.seat = null; cool = 4; if (s) services.bike.spawn(s.x, s.z, s.yaw, s.y); total += stops; ask.card('Tram', stops ? `${stops} stop${stops > 1 ? 's' : ''} by tram. Fare: 0,00 €` : 'Changed your mind', 'Free', .8); events.emit('sound', { name: 'whoosh', gain: .4 }); };
  events.on('mode', () => { if (tram) { tram = null; state.seat = null; } });
  services.tramride = { board, leave, get on() { return !!tram; }, get tram() { return tram; }, get stops() { return stops; } };
  return {
    update(dt) {
      cool -= dt; const p = state.player;
      if (!tram) { if (state.mode === 'ride' && !state.seat && cool <= 0 && p.speed < 5) for (const tr of rail.trams) if (canBoard(tr, p.pos.x, p.pos.y, p.pos.z)) { ask.offer('Hop on the tram' + (tr.next ? ' to ' + tr.next : ''), () => board(tr)); break; } return; }
      t += dt; const tr = tram, open = tr.doors > .5; if (open && !wasOpen) { stops++; told = tr.next; events.emit('toast', { text: `${tr.next || 'Tram stop'}. Enter to get off`, icon: '🚋', ms: 3500, tag: 'tram' }); } wasOpen = open;
      if (tr.hidden) { tr.doors = 1; leave(); return; }
      const m = input.mouse; if (m.down) { yaw -= m.dx * .004; pitch = Math.max(-.9, Math.min(.6, pitch - m.dy * .004)); } else { yaw *= Math.exp(-dt * .3); pitch *= Math.exp(-dt * .3); }
      const h = Math.atan2(tr.front.x - tr.back.x, tr.front.z - tr.back.z); hy += Math.atan2(Math.sin(h - hy), Math.cos(h - hy)) * (1 - Math.exp(-dt * 4));
      const sx = Math.sin(hy), sz = Math.cos(hy); camera.position.set(tr.front.x + sx * 1.1, tr.front.y + 2.75, tr.front.z + sz * 1.1); camera.rotation.set(-.07 + pitch, Math.atan2(-sx, -sz) + yaw, 0, 'YXZ'); camera.updateMatrixWorld();
      ask.offer(open ? 'Get off the tram' : 'Next stop: ' + (tr.next || '…'), leave, open ? '' : 'wait');
    },
  };
}
