// One "Enter" prompt for everything you can board or try. A module calls services.ask.offer(label, fn, small) on every frame its offer
// stands; the prompt shows the first offer of the frame. Also a short title card and painted sign discs. Services: ask.
import * as THREE from 'three';

const CSS = `.ak-card{position:absolute;inset:0;background:#0f1c2d;opacity:0;transition:opacity .35s;pointer-events:none;display:grid;place-content:center;justify-items:center;gap:8px;text-align:center;padding:24px}.ak-card.on{opacity:1}
.ak-card b{font:600 clamp(24px,4vw,38px)/1.15 var(--sign,sans-serif);color:#fff}.ak-card span{font-size:17px;color:var(--soft,#c3cfdc);max-width:34em}.ak-card i{font-style:normal;font:500 15px/1 var(--sign,sans-serif);color:var(--brass2,#f6d796);letter-spacing:.04em;text-transform:uppercase}`;

/** A round enamel sign as a sprite material. paint(g) draws the white symbol on a 128 px canvas. */
export function signMaterial(color, paint) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(64, 64, 55, 0, 7); g.fill(); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 8; g.lineCap = g.lineJoin = 'round'; paint(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }); m.color.setScalar(.45); return m;
}

export default async function create(ctx) {
  const { events, services, ui, scene } = ctx;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const ask = document.createElement('button'); ask.className = 'lf-ask out'; ask.type = 'button'; const k = document.createElement('kbd'), tx = document.createElement('span'), sm = document.createElement('small'); k.textContent = 'Enter'; ask.append(k, tx, sm);
  const card = document.createElement('div'); card.className = 'ak-card'; card.setAttribute('role', 'status'); ui.append(ask, card);
  let offer = null, live = null, shown = '', cardT = 0;
  const go = () => { const o = live; if (!o || services.lifts?.near || services.fair?.near || services.fair?.on) return; live = null; o.fn(); };
  ask.addEventListener('click', go); events.on('key', c => { if (c === 'Enter' || c === 'NumpadEnter') go(); });
  services.ask = {
    offer(label, fn, small = 'free') { if (!offer) offer = { label, fn, small }; },
    card(title, note, tag = 'Free', secs = 1.1) { card.innerHTML = '<b></b><span></span><i></i>'; card.children[0].textContent = title; card.children[1].textContent = note; card.children[2].textContent = tag; card.classList.add('on'); cardT = secs; },
    sign(mat, x, y, z, size = .8) { const s = new THREE.Sprite(mat); s.position.set(x, y, z); s.scale.setScalar(size); scene.add(s); ctx.lod(s, x, z, 2, 220); return s; },
    get label() { return shown; },
  };
  return {
    update(dt) {
      if (cardT > 0 && (cardT -= dt) <= 0) card.classList.remove('on');
      live = offer; offer = null; const hide = !live || services.lifts?.near || services.fair?.near || services.fair?.on, label = hide ? '' : live.label;
      if (label !== shown) { shown = label; if (label) { tx.textContent = label; sm.textContent = live.small; } ask.classList.toggle('out', !label); ask.tabIndex = label ? 0 : -1; }
    },
  };
}
