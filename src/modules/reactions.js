// The town notices you. People you have met carry their name on a small street plate and call a greeting when you pass or ring the
// bell; the more chapters you have done, the more often a stranger says Moien. Reads the story and the crowd, changes neither's rules.
import * as THREE from 'three';
import { SHOUTS } from './story/script.js';

const FONT = 'Bahnschrift,"DIN Alternate","Roboto Condensed","Arial Narrow",sans-serif', MOIEN = [0, 0, 5, 12, 0, 15]; // indices into the crowd's own SAY list: Moien!, Wéi geet et?, Schéine Chrëschtdag!, Merci!
function plate(name) { // the blue enamel street plate, as on the HUD
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `600 40px ${FONT}`; const w = Math.ceil(g.measureText(name).width) + 56; c.width = w; c.height = 72; g.font = `600 40px ${FONT}`;
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, w, 72, 12); g.fill(); g.fillStyle = '#1b4384'; g.beginPath(); g.roundRect(5, 5, w - 10, 62, 8); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, 39);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { tex: t, aspect: w / 72 };
}

export default async function create(ctx) {
  const { scene, state, events, services } = ctx, story = services.story; if (!story) return null;
  const S = story.state, tags = [];
  for (const c of story.list) { const p = plate(c.def.name), m = new THREE.SpriteMaterial({ map: p.tex, transparent: true, depthWrite: false, fog: false, opacity: 0 }), s = new THREE.Sprite(m); s.name = 'story tag'; s.scale.set(.3 * p.aspect, .3, 1); s.visible = false; s.renderOrder = 9; scene.add(s); tags.push({ c, s, m, a: 0 }); }
  // one speech bubble for whoever greets you
  const bc = document.createElement('canvas'); bc.width = 512; bc.height = 128; const bg = bc.getContext('2d'), bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace;
  const bm = new THREE.SpriteMaterial({ map: bt, transparent: true, depthWrite: false, fog: false }), bub = new THREE.Sprite(bm); bub.name = 'story bubble'; bub.center.set(.5, 0); bub.visible = false; bub.renderOrder = 10; scene.add(bub);
  let bubT = 0, bubC = null, said = '';
  function shout(c, text) {
    if (text !== said) { said = text; bg.clearRect(0, 0, 512, 128); bg.font = `600 50px ${FONT}`; const w = Math.min(500, Math.ceil(bg.measureText(text).width) + 60), x = (512 - w) / 2; bg.fillStyle = '#fff'; bg.beginPath(); bg.roundRect(x, 4, w, 88, 30); bg.fill(); bg.beginPath(); bg.moveTo(238, 90); bg.lineTo(256, 124); bg.lineTo(282, 90); bg.closePath(); bg.fill(); bg.fillStyle = '#14202f'; bg.textAlign = 'center'; bg.textBaseline = 'middle'; bg.fillText(text, 256, 51, 470); bt.needsUpdate = true; }
    bubC = c; bubT = 2.6;
  }
  let turn = 0; const greet = c => S.ended ? SHOUTS[turn++ % SHOUTS.length] : S.met.includes(c.id) ? c.def.greet || 'Moien!' : 'Moien!';
  // the bell: everyone you know within earshot waves back, and so may a stranger
  let bellAt = -9, crowdAt = 12;
  events.on('bell', e => {
    const p = state.player.pos; if (state.mode !== 'ride' || !e || Math.hypot(e.x - p.x, e.z - p.z) > 3 || ctx.uniforms.uTime.value - bellAt < 1.5) return; bellAt = ctx.uniforms.uTime.value; let best = null, bd = 30;
    for (const c of story.list) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < 30 && Math.abs(c.y - p.y) < 8) { story.wave(c.id, 2.4); c.hailed = true; if (d < bd) { bd = d; best = c; } } }
    if (best && !story.talking) shout(best, greet(best)); else if (S.done.length >= 2) stranger(12);
  });
  function stranger(reach) { // somebody in the crowd says hello: set through the crowd's own speech bubble
    const l = services.people?.list, p = state.player; if (!l) return false; let best = null, bd = reach; const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    for (const b of l) { const dx = b.x - p.pos.x, dz = b.z - p.pos.z, d = Math.hypot(dx, dz); if (d < bd && d > 2.5 && dx * fx + dz * fz > -1 && !(b.sayT > 0) && Math.abs(b.y - p.pos.y) < 3 && !b.seat) { bd = d; best = b; } }
    if (!best) return false; best.say = MOIEN[turn++ % MOIEN.length]; best.sayT = 2.6; best.lookT = 2.6; best.look0 = 1; return true;
  }
  services.reactions = { shout: (id, text) => story.cast[id] && shout(story.cast[id], text), stranger, get bubble() { return bubT > 0 ? said : ''; } };
  return {
    update(dt) {
      const p = state.player, P = p.pos, show = state.mode !== 'title' && !services.finale?.on, talking = story.talking;
      for (const g of tags) { const c = g.c, near = show && c.vis && c.far < 26 && c.fig.pop > .9 && S.met.includes(c.id) && !(talking && story.speaker === c.id) && !(bubT > 0 && bubC === c), a = g.a + ((near ? Math.min(1, (26 - c.far) / 6) : 0) - g.a) * Math.min(1, dt * 6); if (a !== g.a) { g.a = a; g.m.opacity = a; } const v = a > .02; if (v !== g.s.visible) g.s.visible = v; if (v) g.s.position.set(c.x, c.y + c.fig.top + .3, c.z);
        if (c.wave > 0) { if (!c.hailed && !talking && bubT <= 0 && c.vis) { c.hailed = true; shout(c, greet(c)); } } else c.hailed = false; }
      if (bubT > 0) { bubT -= dt; const c = bubC, k = Math.min(1, (2.6 - bubT) * 7), o = Math.min(1, bubT * 4), d = Math.max(4, c.far), s = Math.min(1.5, .42 + d * .035) * (.6 + .4 * k); bub.visible = show && bubT > 0 && !talking; bub.position.set(c.x, c.y + c.fig.top + .22, c.z); bub.scale.set(s * 4, s, 1); bm.opacity = o; } else if (bub.visible) bub.visible = false;
      // strangers: nobody at first, then now and then, then often
      if (state.mode !== 'ride' || state.seat || !S.on || S.off) return; const n = S.done.length; if (n < 1) return;
      if ((crowdAt -= dt) <= 0) { crowdAt = Math.abs(p.speed) < 9 && !talking && stranger(9) ? Math.max(7, 30 - n * 2.6) : 2.5; }
    },
  };
}
