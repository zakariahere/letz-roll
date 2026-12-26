// The evening's story: a fox called Renert bets that by the time the fireworks go up you will know the town. Six townspeople stand at real
// places; stop beside one to talk. Each chapter sends you through something the city already has. Optional, saved, never in the way.
// Services: story. Emits `story` {type: 'meet' | 'chapter' | 'finale', id, title}. Rules: story/logic.js, lines: story/script.js.
import * as THREE from 'three';
import { CAST, CHAPTERS, PARTY } from './story/script.js';
import { createStory, load, record, KEY } from './story/logic.js';
import { createHumans, createFox } from './story/figures.js';
import { portrait } from './story/portraits.js';
import { createTalk, createCard, createStamp, CSS } from './story/ui.js';
import { signMaterial } from './ask.js';
import { fmtTime } from './hud/logic.js';

const REACH = 4.6, NEAR = 95, DUCKS = 646; // talk distance; how far the fox follows; where the duck race ends on the kayak course (m)
const fmtD = d => d > 950 ? (d / 1000).toFixed(1) + ' km' : d > 95 ? Math.round(d / 10) * 10 + ' m' : Math.round(d) + ' m';

export default async function create(ctx) {
  const { events, state, services, scene, camera, ground, collide, env, ui } = ctx; let store = null; try { store = window.localStorage; } catch { /* private mode */ }
  if (ctx.params.get('story') === 'new') try { store?.removeItem(KEY); } catch { /* private mode */ }
  const G = createStory(load(store), s => { try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }, onStory), S = G.state, LAST = CHAPTERS.length - 1;
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);

  // --- the cast
  const root = new THREE.Group(); root.name = 'people cast'; scene.add(root); const humans = createHumans(ctx, root); await ctx.breathe();
  const cast = {}, list = [];
  for (const id in CAST) { const def = CAST[id]; if (def.nobody) continue; const fig = def.look ? humans.make(def.look) : createFox(ctx, root), [x, z] = def.at, y = ground.height(x, z, def.y), home = { x, y, z, yaw: def.face ?? 0 }; fig.place(x, y, z, home.yaw);
    const c = cast[id] = { id, def, fig, home, at: home, x, y, z, vis: false, wave: 0, hi: true, move: null, far: 1e9, ask: `Talk to ${def.name}` }; list.push(c); await ctx.breathe(); }
  const fox = cast.renert, party = {}; { const n = PARTY.order.length; PARTY.order.forEach((id, i) => { const a = (i - (n - 1) / 2) * .27, r = PARTY.r + (id === 'renert' ? .5 : 0), x = PARTY.x + Math.sin(a) * r, z = PARTY.z + Math.cos(a) * r; party[id] = { x, y: ground.height(x, z), z, yaw: a }; }); }
  /** Send someone somewhere. If you can see them, they pop out and in again; otherwise they are simply there. */
  function send(c, spot, quick) { if (c.at === spot && !c.move) return; c.at = spot; if (quick || c.far > 150) { c.fig.place(spot.x, spot.y, spot.z, spot.yaw); c.x = spot.x; c.y = spot.y; c.z = spot.z; c.fig.pop = quick ? 1 : 0; c.move = null; } else c.move = spot; }

  // --- marker over whoever has something to say, and a far beam on where the evening goes next
  const sm = signMaterial('#6a55c8', g => { g.beginPath(); g.roundRect(30, 34, 68, 46, 14); g.fill(); g.beginPath(); g.moveTo(48, 76); g.lineTo(44, 100); g.lineTo(68, 78); g.closePath(); g.fill(); g.fillStyle = '#6a55c8'; for (const x of [48, 64, 80]) { g.beginPath(); g.arc(x, 57, 5, 0, 7); g.fill(); } });
  const mark = new THREE.Sprite(sm); mark.name = 'story mark'; mark.scale.setScalar(.62); mark.visible = false; mark.renderOrder = 9; scene.add(mark);
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms: { uTime: ctx.uniforms.uTime, uNight: ctx.uniforms.uNight, uA: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vUv; uniform float uTime, uNight, uA; void main(){ float a = pow(1. - vUv.y, 1.5) * (.72 + .28 * sin(uTime * 2.4 - vUv.y * 11.)); gl_FragColor = vec4(vec3(.62, .5, 1.) * a * uA * mix(.9, .42, uNight), 1.); }' });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.7, 110, 14, 1, true).translate(0, 55, 0), bm); beam.name = 'story beam'; beam.visible = false; beam.renderOrder = 8; scene.add(beam);

  // --- HUD
  const talk = createTalk(ctx, CAST), card = createCard(ctx, () => services.journal?.open?.()), stamp = createStamp(ctx), touch = ui.classList.contains('touch') || ctx.params.has('touch') || matchMedia('(pointer: coarse)').matches;
  let speaker = null, toldL = false;
  talk.onClose = () => { speaker = null; for (const c of list) if (c.fig.clip === 'talk' || c.fig.clip === 'listen') c.fig.play('idle'); };
  /** Open the dialogue box. each(line) is told who speaks. */
  function say(lines, then) { return talk.open(lines, then, l => { speaker = l.who; for (const c of list) if (c.vis) c.fig.play(c.id === l.who ? 'talk' : c.fig.clip === 'talk' ? 'idle' : c.fig.clip); }); }
  function chat(c) { if (talk.on || state.mode !== 'ride') return false; const t = G.talk(c.id, F, record(S, F)); c.talkAt = t.kind; events.emit('sound', { name: 'click', gain: .6 }); return say(t.lines, () => { t.then(); if (t.kind === 'after' && G.chapter?.who === 'renert' && S.phase === 'go' && c.at !== c.near) chat(c); }); } /* at home he goes straight on to what is next */

  // --- what the logic tells us
  function onStory(type, d) {
    if (type === 'meet') { events.emit('story', { type: 'meet', id: d.id, title: d.name }); if (d.id !== 'renert' && d.id !== 'melusina') events.emit('toast', { text: toldL ? `${d.name} is in your journal` : touch ? `${d.name} is in your journal. Tap the story card to read it` : `${d.name} is in your journal. Press L to read it`, icon: '📖', ms: 4500, tag: 'story' }); toldL = true; }
    else if (type === 'task') { if (S.after && !foxNear) S.after = null; /* the fox missed his moment */ events.emit('sound', { name: 'pickup' }); events.emit('toast', { text: d.text, icon: '📜', ms: 6500, tag: 'story' }); }
    else if (type === 'chapter') {
      stamp.show(d.who, `Chapter ${d.index} of ${d.of} done`, d.title, d.sign ? `“${d.sign}”` : ''); events.emit('sound', { name: 'success' }); events.emit('story', { type: 'chapter', id: d.id, title: d.title, index: d.index, of: d.of });
      if (d.index === LAST) gather(true); if (d.next) events.emit('toast', { text: d.next, icon: '🦊', ms: 7000, tag: 'story' }); if (d.index < d.of && state.mode === 'ride') { const p = state.player.pos; services.fireworks?.fire([p.x, p.y + 1.5, p.z], undefined, .6); } aimAt = 0; foxAt = 0;
    } else if (type === 'finale') { gather(true, true); events.emit('story', { type: 'finale', id: d.id, title: d.title }); if (!services.finale?.start?.()) G.finish(); }
    else if (type === 'end') events.emit('toast', { text: 'The city is yours. Your journal keeps the evening' + (touch ? '' : ': press L'), icon: '🦊', ms: 8000, tag: 'story' });
    else if (type === 'reset') { gather(false, true); send(fox, fox.home, true); foxNear = false; begun = 0; aimAt = 0; }
  }
  let together = false, released = S.ended;
  function gather(on, quick) { if (on === together) return; together = on; for (const c of list) send(c, on ? party[c.id] : c.home, quick); if (on) foxNear = false; }

  // --- counts from the rest of the game
  const F = { courier: 0, lions: 0, lionsTotal: 0, postcards: 0, jobs: 0, trials: 0, tram: 0, wheel: 0, river: 0, leap: 0, melusina: 0, lifts: 0, best: 0 };
  let tramStops = 0, wheelT = 0, wheelDone = false, riverS = 0, riverDone = false, leapOn = false, dirty = 0;
  events.on('toast', e => { if (wheelT > 0 && !wheelDone && /^Top of the Riserad/.test(e?.text ?? '')) { wheelDone = true; G.add('wheel'); dirty = 1; } });
  function count(dt) { // what only the story sees happen: tram stops, wheel turns, metres of river, jumps
    const seat = state.seat, p = state.player; if (state.mode === 'ride' && !seat && !services.fair?.on) G.add('m', Math.abs(p.speed) * dt); G.add('secs', dt);
    if (seat === 'tram') { const n = services.tramride?.stops ?? 0; if (n > tramStops) { G.add('tram', n - tramStops); dirty = 1; } tramStops = n; } else tramStops = 0;
    if (services.fair?.riding === 'wheel') wheelT += dt; else if (wheelT > 0) { if (!wheelDone && wheelT > 20) { G.add('wheel'); dirty = 1; } wheelT = 0; wheelDone = false; }
    if (seat === 'kayak') { const s = services.paddle?.trip?.s ?? 0; if (s > riverS) { G.add('riverM', s - riverS); if (!riverDone && s >= DUCKS) { riverDone = true; G.add('river'); dirty = 1; } } riverS = s; } else { riverS = 0; riverDone = false; }
    if (seat === 'bungee') { if ((services.bungee?.jump?.max ?? 0) > 12) leapOn = true; } else if (leapOn) { leapOn = false; G.add('leap'); dirty = 1; }
  }
  function facts() {
    const q = services.quests?.list; F.courier = services.courier?.state?.done ?? 0; F.melusina = services.melusina?.met ?? 0; if (F.melusina > 0 && S.on && !S.met.includes('melusina')) G.meet('melusina'); F.lifts = services.lifts?.log?.seen?.length ?? 0; F.best = services.flow?.best ?? 0; F.tram = S.n.tram; F.wheel = S.n.wheel; F.river = S.n.river; F.leap = S.n.leap;
    if (q) { let jobs = 0, trials = 0; for (const x of q) { if (x.id === 'lions') { F.lions = x.n; F.lionsTotal = x.total; } else if (x.id === 'postcards') F.postcards = x.n; else if (x.done) x.kind === 'trial' ? trials++ : jobs++; } F.jobs = jobs; F.trials = trials; }
  }

  // --- where the evening points now
  const aim = { on: false, x: 0, y: 0, z: 0, who: null, beam: true }; let aimAt = 0;
  const point = (x, y, z, who = null) => { aim.on = true; aim.x = x; aim.y = y; aim.z = z; aim.who = who; };
  function retarget() {
    aim.on = false; aim.who = null; aim.beam = true; const c = G.chapter, p = state.player.pos; if (!c || S.off) return;
    if (S.phase === 'go') { const w = cast[c.who]; if (w !== fox) { point(w.at.x, w.at.y, w.at.z, w); return; } if (S.after || c.id === 'moien') { if (foxNear) point(fox.at.x, fox.at.y, fox.at.z, fox); return; } const s = together ? party.renert : fox.home; point(s.x, s.y, s.z, fox.at === s ? fox : null); return; }
    const sv = services; let b = null, bd = 1e9; const near = (l, ok) => { b = null; bd = 1e9; for (const o of l ?? []) { if (ok && !ok(o)) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; b = o; } } return b; };
    if (c.need === 'courier') { const o = sv.courier?.order; if (o) { point(o.x, o.y, o.z); aim.beam = false; /* the courier's own golden beam is already there */ } else if (near(sv.courier?.stalls)) point(b.x, b.y, b.z); }
    else if (c.need === 'lions') { if (near(sv.quests?.lions, l => !sv.quests.hasLion(l.id))) point(b.x, b.y, b.z); }
    else if (c.need === 'tram') { if (state.seat !== 'tram' && near(sv.rail?.stops)) point(b.x, ground.height(b.x, b.z), b.z); }
    else if (c.need === 'wheel') { const g = sv.fair?.gates?.find(g => g.ride.id === 'wheel'); if (g && !sv.fair.on) point(g.x, g.y, g.z); }
    else if (c.need === 'river') { const g = sv.paddle?.gate; if (g && state.seat !== 'kayak') point(g.x, g.y, g.z); }
    else if (c.need === 'leap') { const g = sv.bungee?.at; if (g && state.seat !== 'bungee') point(g[0], g[1], g[2]); }
    else if (c.need === 'melusina') { const m = sv.melusina; if (m) point(m.x, m.y, m.z); }
  }

  // --- the fox finds you
  let foxNear = false, foxAt = 0, begun = 0, gates = null; const spot = { x: 0, y: 0, z: 0, yaw: 0 };
  function busy(x, z, r) { // places where Enter already means something, or where stopping starts a job
    if (!gates) { gates = []; const sv = services, add = (x, z) => { if (x === +x && z === +z) gates.push(x, z); }; for (const g of sv.fair?.gates ?? []) add(g.x, g.z); for (const e of sv.lifts?.ends ?? []) add(e.x, e.z); for (const s of sv.courier?.stalls ?? []) add(s.x, s.z); for (const s of sv.kachkeis?.stalls ?? []) add(s.x, s.z); if (sv.bungee) add(sv.bungee.at[0], sv.bungee.at[2]); if (sv.paddle) add(sv.paddle.gate.x, sv.paddle.gate.z); for (const q of sv.quests?.list ?? []) add(q.x, q.z); for (const q of sv.quests?.postcards ?? []) add(q.x, q.z); for (const q of sv.quests?.lions ?? []) add(q.x, q.z); }
    for (let i = 0; i < gates.length; i += 2) if (Math.abs(gates[i] - x) < r && Math.abs(gates[i + 1] - z) < r) return true; return false;
  }
  function spotNear() {
    const nav = services.bike?.nav, p = state.player; if (!nav) return false;
    for (const [a, r] of [[0, 15], [.6, 14], [-.6, 14], [1.3, 12], [-1.3, 12], [0, 24], [Math.PI, 12]]) {
      const s = nav.nearest(p.pos.x + Math.sin(p.yaw + a) * r, p.pos.y, p.pos.z + Math.cos(p.yaw + a) * r, null, 40); if (!s) continue; const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z); if (d < 7 || d > 32 || Math.abs(s.y - p.pos.y) > 3.5 || busy(s.x, s.z, 13)) continue;
      for (const side of [1, -1, 0]) { const o = side * Math.max(.8, Math.min(2.4, (s.road?.w ?? 3) / 2 - .3)), x = s.x + Math.cos(s.yaw) * o, z = s.z - Math.sin(s.yaw) * o, y = ground.height(x, z, s.y + .5); if (Math.abs(y - s.y) > .6 || collide.resolve(x, z, .45, y + .3).hit) continue; spot.x = x; spot.y = y; spot.z = z; spot.yaw = Math.atan2(p.pos.x - x, p.pos.z - z); return true; }
    }
    return false;
  }
  function foxPlan(dt) { // once a second
    const c = G.chapter, p = state.player, free = state.mode === 'ride' && !state.seat && !services.fair?.on && !services.lifts?.riding && !services.fly?.landing && !talk.on;
    if (!S.on) { if (S.off || !free) return; begun += Math.abs(p.speed) > 1 ? dt : 0; if (begun >= 3) G.begin(fmtTime(env.time)); return; }
    if (together || S.off) return; const want = (c?.id === 'moien' && S.phase === 'go') || !!S.after;
    if (!want) { foxNear = false; if (fox.at !== fox.home && !fox.move && (fox.far > 150 || Math.hypot(fox.x - p.pos.x, fox.z - p.pos.z) > 45 || Math.hypot(fox.home.x - p.pos.x, fox.home.z - p.pos.z) < 40)) send(fox, fox.home); return; } /* he lingers while you are close, then slips off home */
    if (foxNear) { const d = Math.hypot(fox.x - p.pos.x, fox.z - p.pos.z); if (d < NEAR) return; foxNear = false; if (S.after) { S.after = null; G.keep(); send(fox, fox.home); return; } }
    if (!free || !p.grounded || Math.abs(p.speed) > 14) return; const close = !fox.move && Math.hypot(fox.x - p.pos.x, fox.z - p.pos.z) < 28 && Math.abs(fox.y - p.pos.y) < 4; if (!close && !spotNear()) return;
    const here = fox.near = close ? fox.at : { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw }; send(fox, here, false); /* already beside you: he stays where he is */ foxNear = true; fox.hi = true; fox.wave = 3; aimAt = 0;
    events.emit('sound', { name: 'whoosh', x: here.x, y: here.y, z: here.z, gain: .5 }); events.emit('toast', { text: S.after ? 'Renert got here first. Of course he did' : 'A fox in a scarf is waving at you. Stop beside him', icon: '🦊', ms: 5500, tag: 'story' });
  }

  events.on('mode', m => { if (talk.on) talk.close(false); if (m.to === 'title') stamp.hide(); });
  services.story = {
    state: S, game: G, cast, list, chapters: CHAPTERS, people: CAST, facts: F, party: PARTY, portrait,
    record: () => { facts(); return record(S, F); }, get talking() { return talk.on; }, get speaker() { return speaker; }, get chapter() { return G.chapter; }, get together() { return together; }, get aim() { return aim; }, get fox() { return { near: foxNear, at: fox.at === fox.home ? 'home' : fox.at === fox.near ? 'near' : 'party', moving: !!fox.move }; },
    say, chat: id => cast[id] && chat(cast[id]), gather, wave(id, secs = 2.4) { const c = cast[id]; if (c) c.wave = secs; },
    skip() { facts(); return G.skip(F); }, reset() { talk.close(false); G.reset(); }, setOff(v) { G.setOff(v); aimAt = 0; if (v) { talk.close(false); gather(false, true); } }, finish() { released = false; return G.finish(); },
  };
  if (S.on && !S.off && S.ch === LAST && !S.ended) gather(true, true);

  const dir = new THREE.Vector3(); let slow = 0, sec = 0, cardT = 0, autoWho = null, keepT = 0, shownAim = false;
  return {
    update(dt, t) {
      const p = state.player, P = p.pos, mode = state.mode, riding = mode === 'ride', cam = camera.position; talk.update(dt); stamp.update(dt); if (mode !== 'title') count(dt);
      if ((sec -= dt) <= 0) { sec = 1; facts(); foxPlan(1); if (G.step(F)) aimAt = 0; if (S.ended && !released && Math.hypot(P.x - PARTY.x, P.z - PARTY.z) > 220) { released = true; gather(false); } if (dirty || (keepT += 1) > 20) { dirty = 0; keepT = 0; G.keep(); } }
      if ((aimAt -= dt) <= 0) { aimAt = .5; retarget(); }
      // the cast: only those in sight cost anything
      let best = null, bd = REACH; const free = riding && !state.seat && !services.fair?.on && !state.paused;
      for (const c of list) {
        const f = c.fig, dc = Math.hypot(c.x - cam.x, c.z - cam.z), vis = dc < 190; c.far = dc; if (vis !== c.vis) { c.vis = vis; f.mesh.visible = vis; }
        if (c.move) { f.pop -= dt * 4; if (f.pop <= 0) { const s = c.move; c.move = null; f.place(s.x, s.y, s.z, s.yaw); c.x = s.x; c.y = s.y; c.z = s.z; f.pop = 0; } } else if (f.pop < 1) f.pop = Math.min(1, f.pop + dt * 3);
        if (!vis) continue; const d = riding ? Math.hypot(c.x - P.x, c.z - P.z) : 1e9, dy = Math.abs(c.y - P.y);
        if (d < 20 && dy < 6) { if (c.hi && (aim.who === c || S.met.includes(c.id)) && !talk.on) { c.hi = false; c.wave = 2.4; } } else if (d > 34) c.hi = true;
        if (c.wave > 0) c.wave -= dt; const cheer = services.finale?.on;
        if (talk.on && speaker === c.id) f.play('talk'); else if (cheer) f.play('cheer'); else if (c.wave > 0 && !talk.on) f.play('wave'); else f.play('idle');
        const look = d < 16 && dy < 6 && !cheer; if (look && (talk.on || d < 9 || c === fox)) f.turn(dt, P.x, P.z, c === fox ? 5 : 1.6); else if (!look && !c.move) f.yaw += Math.atan2(Math.sin(c.at.yaw - f.yaw), Math.cos(c.at.yaw - f.yaw)) * (1 - Math.exp(-dt * (cheer ? 4 : 1.5)));
        if (cheer) f.tick(dt, cam.x, cam.z, cam.y); else f.tick(dt, look ? P.x : NaN, P.z, P.y + 1.3); /* at the party they look into the camera */
        if (free && d < bd && dy < 3 && !c.move && f.pop > .9) { bd = d; best = c; }
      }
      // talking
      if (talk.on) { const s = cast[speaker] ?? best; if (!riding || state.seat || services.fair?.on || (s && Math.hypot(s.x - P.x, s.z - P.z) > 16)) talk.close(false); }
      else if (best && Math.abs(p.speed) < 3.2) {
        const story = aim.who === best || (best === fox && (S.after || (G.chapter?.who === 'renert' && S.phase === 'go'))) && !S.off;
        if (story && autoWho !== best && Math.abs(p.speed) < .8 && bd < 4.2 && (!services.ask?.label || services.ask.label === best.ask)) { autoWho = best; chat(best); } else services.ask?.offer(best.ask, () => chat(best), story ? 'story' : 'chat');
      }
      if (!best) autoWho = null;
      // marker, beam and card
      const show = S.on && !S.off && mode !== 'title', sayer = show && !talk.on ? (foxNear && fox.fig.pop > .9 && (S.after || G.chapter?.id === 'moien') ? fox : aim.who) : null;
      if (sayer) { mark.visible = sayer.far < 160; mark.position.set(sayer.x, sayer.y + sayer.fig.top + .42 + Math.sin(t * 2.6) * .06, sayer.z); } else mark.visible = false;
      const far = show && aim.on ? Math.hypot(aim.x - cam.x, aim.z - cam.z) : 0; beam.visible = show && aim.on && aim.beam && !talk.on && far > 9; if (beam.visible) { beam.position.set(aim.x, aim.y, aim.z); bm.uniforms.uA.value = Math.min(1, (far - 9) / 16) * (aim.who ? .8 : 1); }
      if ((slow -= dt) > 0) return; slow = .1; const c = G.chapter, on = show && (!!c || touch) && !services.fly?.photo?.on && !services.finale?.on && !(c?.id === 'moien' && !foxNear); card.show(on); if (!on) return;
      if ((cardT -= .1) <= 0) { cardT = .5; const q = services.quests?.active ? ui.querySelector('.lr-quest') : null, small = innerWidth <= 760; card.top(q && !q.hidden ? q.offsetTop + q.offsetHeight + 8 : null);
        if (c) { const pr = S.phase === 'task' ? G.progress(F) : null; card.text(`Chapter ${S.ch + 1} of ${CHAPTERS.length} · ${c.title}`, S.phase === 'task' ? (small ? c.task.split('. ')[0] : c.task) : c.go, pr && pr.of > 1 ? `${pr.n} of ${pr.of}` : ''); } else card.text(S.ended ? 'The evening is yours' : 'Journal', S.ended ? 'Open the journal to read your postcard home' : 'Open your journal', ''); }
      if (!c || !aim.on) { if (shownAim) { shownAim = false; } card.aim(null); return; } shownAim = true;
      const ox = riding ? P.x : cam.x, oz = riding ? P.z : cam.z; camera.getWorldDirection(dir); const tx = aim.x - ox, tz = aim.z - oz; card.aim(Math.atan2(tx * -dir.z + tz * dir.x, tx * dir.x + tz * dir.z), fmtD(Math.hypot(tx, tz)));
    },
  };
}
