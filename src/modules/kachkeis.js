// Kachkéis power. Stop at a "Kéisglack" cheese stall on the Christmas market for a helping of Luxembourg's melted cheese:
// for 25 seconds the bike hops like a goat.
import { CHEESE } from './thrills/logic.js';

export default async function create(ctx) {
  const { events, state, services, ground } = ctx, mk = services.market, body = services.bike?.body; if (!mk || !body) return null;
  const stalls = mk.spots.filter(s => s.kind === 'cheese').map(s => ({ x: s.x, z: s.z, y: ground.height(s.x, s.z) })); if (!stalls.length) return null;
  let until = -1, again = 0, clock = 0, warned = false;
  const eat = () => { until = clock + CHEESE.secs; again = clock + CHEESE.secs + CHEESE.again; warned = false; body.cheese = body.clock + CHEESE.secs; events.emit('toast', { text: `Kachkéis power! Super hop for ${CHEESE.secs} s. Press Space`, icon: '🧀', ms: 5000 }); events.emit('sound', { name: 'pickup' }); };
  services.kachkeis = { stalls, eat, get on() { return clock < until; }, get left() { return Math.max(0, until - clock); } };
  return {
    update(dt) {
      clock += dt; if (state.mode !== 'ride') return; const p = state.player;
      if (clock < until) { if (!warned && until - clock < 5) { warned = true; events.emit('toast', { text: 'The Kachkéis is wearing off', icon: '🧀', ms: 2500 }); } return; }
      if (clock < again || p.speed > 2.2) return;
      for (const s of stalls) if (Math.hypot(s.x - p.pos.x, s.z - p.pos.z) < 6.5 && Math.abs(s.y - p.pos.y) < 4) { eat(); break; }
    },
  };
}
