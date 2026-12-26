// Kichelcher courier: stop at a "Kichelcher-Kinnek" stall on the Christmas market to take an order of hot potato pancakes, then ride it to the
// door shown by the golden beam before it goes cold. Services: courier.
import * as THREE from 'three';
import { createCourier, doors, pickDoor, load, stars } from './courier/logic.js';
import { rng } from '../core/util.js';

const CSS = `.cr{position:absolute;right:18px;top:132px;width:min(290px,70vw);background:var(--panel,rgba(17,31,48,.92));border-radius:12px;padding:11px 14px 12px;color:#fff;display:grid;gap:7px;pointer-events:none;transition:opacity .3s,transform .3s}.cr.out{opacity:0;transform:translateX(12px)}
.cr-top{display:flex;align-items:center;gap:10px}.cr-top svg{width:30px;height:30px;flex:none;transition:transform .12s linear}.cr-top b{font:600 22px/1 var(--sign,sans-serif);color:var(--brass2,#f6d796);white-space:nowrap}
.cr-who{font:500 15px/1.25 var(--sign,sans-serif)}.cr-who small{display:block;font-size:13px;opacity:.78}
.cr-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.16);overflow:hidden}.cr-bar i{display:block;height:100%;border-radius:4px;background:#f08a2c;transition:background .4s}.cr-bar i.mid{background:#e0b23c}.cr-bar i.low{background:#7fb6d8}
.cr-heat{display:flex;justify-content:space-between;font:500 12px/1 var(--sign,sans-serif);letter-spacing:.04em;text-transform:uppercase;opacity:.85}
.touch .cr{top:auto;bottom:150px;right:10px}`;
const ARROW = '<svg viewBox="0 0 24 24" fill="#f6d796" aria-hidden="true"><path d="M12 2l7 18-7-4.5L5 20z"/></svg>';

function disc() { // stall sign: a golden pancake with steam on a dark green plate
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = '#1f5a37'; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill();
  g.fillStyle = '#e9a93a'; g.beginPath(); g.ellipse(64, 84, 34, 13, 0, 0, 7); g.fill(); g.fillStyle = '#c9812a'; g.beginPath(); g.ellipse(64, 80, 30, 10, 0, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; for (const x of [46, 64, 82]) { g.beginPath(); g.moveTo(x, 60); g.bezierCurveTo(x - 9, 50, x + 9, 42, x, 30); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default async function create(ctx) {
  const { events, state, services, ui, scene, camera, world, ground, env } = ctx, mk = services.market; if (!mk) return null;
  const stalls = mk.spots.filter(s => s.kind === 'kichelcher').map(s => ({ x: s.x, z: s.z, y: ground.height(s.x, s.z), name: s.name, square: mk.squares.find(q => q.id === s.square)?.name ?? '' })); if (!stalls.length) return null;
  const list = doors(world.roads), rnd = ctx.test ? rng(7) : Math.random, C = createCourier(load(globalThis.localStorage), s => { try { localStorage.setItem('lr.courier', JSON.stringify(s)); } catch { /* private mode */ } }, rnd), S = C.state;

  const sm = new THREE.SpriteMaterial({ map: disc(), depthWrite: false, fog: false }); sm.color.setScalar(.5);
  for (const s of stalls) { const sp = new THREE.Sprite(sm); sp.name = 'kichelcher sign'; sp.position.set(s.x, s.y + 4.6, s.z); sp.scale.setScalar(.8); scene.add(sp); ctx.lod(sp, s.x, s.z, 2, 200); }
  // the door: a tall soft beam and a ring on the ground
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float uTime, uNight; void main(){ float a = pow(1. - vUv.y, 1.6) * (.75 + .25 * sin(uTime * 3. - vUv.y * 14.)); gl_FragColor = vec4(vec3(1., .72, .28) * a * mix(.95, .4, uNight), 1.); }' });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 120, 16, 1, true).translate(0, 60, 0), bm), ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb84a, transparent: true, opacity: .8, depthWrite: false, fog: false })); ring.position.y = .12;
  const mark = new THREE.Group(); mark.name = 'courier door'; mark.add(beam, ring); mark.visible = false; mark.renderOrder = 8; scene.add(mark);

  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const card = document.createElement('div'); card.className = 'cr out'; card.setAttribute('role', 'status');
  card.innerHTML = `<div class="cr-top">${ARROW}<b></b><div class="cr-who"></div></div><div class="cr-bar"><i></i></div><div class="cr-heat"><span>Gromperekichelcher</span><span></span></div>`; ui.append(card);
  const arrow = card.querySelector('svg'), dist = card.querySelector('b'), who = card.querySelector('.cr-who'), bar = card.querySelector('.cr-bar i'), heat = card.querySelector('.cr-heat span:last-child');
  const dir = new THREE.Vector3(); let told = false, wait = 0, shownD = -1, shownH = -1, tick = 0;

  function take(s) {
    const d = pickDoor(list, s, S.round, rnd, S.last), o = C.pickup(s, d); if (!o) return null;
    mark.position.set(o.x, o.y, o.z); mark.visible = true; who.textContent = ''; const sm2 = document.createElement('small'); sm2.textContent = `${o.no}, ${o.street}`; who.append(o.name, sm2); card.classList.remove('out'); shownD = shownH = -1;
    events.emit('toast', { text: `Order for ${o.name}: ${o.no}, ${o.street}. Follow the golden beam, ${Math.round(o.d0 / 10) * 10} m`, icon: '🥞', ms: 6000 }); events.emit('sound', { name: 'pickup' }); return o;
  }
  events.on('crash', () => { if (C.drop()) events.emit('toast', { text: 'Careful! A few Kichelcher went flying', icon: '🥞', ms: 3000 }); });
  events.on('mode', m => { if (m.to === 'title' && S.order) { C.cancel(); mark.visible = false; card.classList.add('out'); } });
  services.courier = { stalls, state: S, take: i => take(stalls[i ?? 0]), get order() { return S.order; }, doors: list.length };

  return {
    update(dt) {
      if (state.mode !== 'ride') { if (!S.order) card.classList.add('out'); return; }
      const p = state.player, x = p.pos.x, y = p.pos.y, z = p.pos.z; wait -= dt;
      if (!S.order) {
        if (wait > 0) return; let near = null, dn = 1e9; for (const s of stalls) { const d = Math.hypot(s.x - x, s.z - z); if (d < dn) { dn = d; near = s; } }
        if (dn < 6.5 && Math.abs(near.y - y) < 4 && p.speed < 2.2) take(near);
        else if (!told && dn < 70) { told = true; events.emit('toast', { text: 'Hungry town! Stop at a Kichelcher-Kinnek stall to deliver hot Gromperekichelcher', icon: '🥞', ms: 6500 }); }
        return;
      }
      const o = S.order, e = C.step(dt, { x, y, z, speed: p.speed, weather: env.weather });
      if (e?.type === 'cold') events.emit('toast', { text: 'The Kichelcher have gone cold. Deliver them anyway', icon: '🥶', ms: 4000 });
      if (e?.type === 'delivered') {
        mark.visible = false; card.classList.add('out'); wait = 3; const st = '★'.repeat(e.stars) + '☆'.repeat(3 - e.stars);
        events.emit('toast', { text: `${st}  ${e.order.name}: “${e.line}”`, icon: '🥞', ms: 6500 }); events.emit('sound', { name: e.stars >= 2 ? 'success' : 'fail' });
        if (e.stars === 3) services.fireworks?.fire([o.x, o.y + 1.5, o.z], undefined, .5);
        if (e.streak > 1 && e.streak % 3 === 0) events.emit('toast', { text: `${e.streak} warm deliveries in a row. ${S.done} doors served, tips: 0,00 €`, icon: '🔥', ms: 5500 });
        return;
      }
      tick -= dt; if (tick > 0) return; tick = .1;
      camera.getWorldDirection(dir); const tx = o.x - x, tz = o.z - z, d = Math.hypot(tx, tz), a = Math.atan2(tx * -dir.z + tz * dir.x, tx * dir.x + tz * dir.z); arrow.style.transform = `rotate(${a.toFixed(2)}rad)`;
      const dd = d > 95 ? Math.round(d / 10) * 10 : Math.round(d); if (dd !== shownD) { shownD = dd; dist.textContent = dd + ' m'; }
      const h = Math.round(o.heat); if (h !== shownH) { shownH = h; bar.style.width = h + '%'; const n = stars(o.heat); bar.className = n === 3 ? '' : n === 2 ? 'mid' : 'low'; heat.textContent = n === 3 ? 'hot' : n === 2 ? 'warm' : n === 1 ? 'lukewarm' : 'cold'; }
      ring.scale.setScalar(1 + .12 * Math.sin(performance.now() * .004));
    },
  };
}
