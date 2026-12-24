// The heads-up display: title screen, gauges, street plate, quest card, toasts, hints, panels and touch controls. Services: hud.
import { h, put, flag, icon, wordmark } from './hud/dom.js';
import { CSS } from './hud/style.js';
import { createWhere, createStops, debounce, STARTS, readLast, lbName, fmtTime, fmtClock, bearing } from './hud/logic.js';
import { createGauge } from './hud/gauge.js';
import { createPanels, WEATHER } from './hud/panels.js';
import { createTouch } from './hud/touch.js';

export default async function create(ctx) {
  const { ui, state, env, events, services, input, camera, ground, settings, params } = ctx; settings.music ??= true;
  document.head.append(h('style', {}, CSS)); const where = createWhere(ctx.world, ground); await ctx.breathe();
  const touch = params.has('touch') || matchMedia('(pointer: coarse)').matches; ui.classList.toggle('touch', touch);

  // --- in game
  const wheelC = h('canvas'), tapeC = h('canvas'), speed = h('b', {}, '0'), unit = h('span', {}, 'km/h'), st = h('div', { cls: 'st' }), qu = h('div', { cls: 'qu' }), by = h('div', { cls: 'lr-by', hidden: true });
  const plate = h('div', { cls: 'lr-plate', hidden: true }, st, qu), wx = h('span', { cls: 'lr-i' }), clock = h('span'), finds = h('div', { cls: 'lr-pill', hidden: true });
  const qIcon = h('span'), qTitle = h('span'), qText = h('p'), qBig = h('b'), qSmall = h('span'), qNums = h('div', { cls: 'nums' }, qBig, qSmall), qNote = h('p', { cls: 'lr-note' }), quest = h('section', { cls: 'lr-quest', 'aria-label': 'Current job', hidden: true }, h('h2', {}, qIcon, qTitle), qText, qNums, qNote);
  const toasts = h('div', { cls: 'lr-toasts', role: 'status', 'aria-live': 'polite' }), hints = h('div', { cls: 'lr-hints out' });
  const ib = (i, label, f) => h('button', { type: 'button', cls: 'lr-ib', 'aria-label': label, title: label, onclick: e => { e.currentTarget.blur(); f(); } }, icon(i));
  const game = h('div', { cls: 'lr-game out' }, h('div', { cls: 'lr-tape', role: 'img', 'aria-label': 'Compass' }, tapeC), quest, h('div', { cls: 'lr-chip' }, finds, h('div', { cls: 'lr-pill' }, wx, clock), ib('map', 'Map (M)', () => services.map?.toggle()), ib('menu', 'Menu (Esc)', () => panels.menu())),
    h('div', { cls: 'lr-low' }, h('div', { cls: 'lr-wheel', role: 'img', 'aria-label': 'Minimap' }, wheelC), h('div', { cls: 'lr-now' }, by, h('div', { cls: 'lr-speed' }, speed, unit), plate)), hints);
  ui.append(game); const gauge = createGauge(ctx, wheelC, tapeC), pads = touch ? createTouch(ctx, game) : null;
  const panels = createPanels(ctx, { touch, freshInput() { input.keys.clear(); input.pressed.clear(); pads?.release(); }, cover(on) { flag(game, 'cover', on); } });

  // --- title
  const KEEP = 'lr.last', saved = (() => { try { return readLast(localStorage.getItem(KEEP)); } catch { return null; } })(); // where the last ride ended
  const pick = { id: saved ? 'last' : STARTS[0].id }, stops = createStops(ctx.world, where), radio = s => { const i = h('input', { type: 'radio', name: 'lr-start', value: s.id, onchange: () => { pick.id = s.id; } }); i.checked = s.id === pick.id; return h('label', {}, i, h('span', { cls: 'lr-plate' }, s.name, s.lb && h('i', { lang: 'lb' }, s.lb), s.sub && h('i', {}, s.sub))); };
  function go(mode) { if (pick.id === 'last') { ctx.setMode(mode, { at: [saved.x, saved.z], y: saved.y, yaw: saved.yaw }); return; } const s = STARTS.find(s => s.id === pick.id), r = stops[Math.floor(Math.random() * stops.length)]; ctx.setMode(mode, { at: s ? s.at : [r.x, r.z] }); if (!s) toast(`Surprise: ${r.name}`, 'pin'); }
  const title = h('main', { cls: 'lr-title' }, wordmark(), h('p', { cls: 'lr-line' }, 'The whole of Luxembourg City, one bike, and nowhere you have to be.'),
    h('fieldset', { cls: 'lr-pick' }, h('legend', {}, 'Where would you like to start?'), h('div', { cls: 'row' }, saved && radio({ id: 'last', name: 'Where I left off', lb: '', sub: saved.name }), STARTS.map(radio), radio({ id: 'any', name: 'Surprise me', lb: 'Iwwerrasch mech' }))),
    h('div', { cls: 'lr-go' }, h('button', { type: 'button', cls: 'lr-btn main', onclick: () => go('ride') }, 'Ride'), h('button', { type: 'button', cls: 'lr-btn', onclick: () => go('fly') }, 'Fly'), h('button', { type: 'button', cls: 'lr-link', onclick: () => panels.menu() }, 'Settings'), h('button', { type: 'button', cls: 'lr-link', onclick: () => panels.credits() }, 'Credits')),
    h('div', { cls: 'lr-credit' }, 'Map data © OpenStreetMap contributors'));
  title.addEventListener('keydown', e => { if (e.code !== 'Escape' && e.code !== 'KeyH') e.stopPropagation(); if (e.code === 'Enter' && e.target.type === 'radio') go('ride'); });
  ui.append(title); const showTitle = !ctx.test || params.has('hud');

  // --- toasts
  const small = matchMedia('(max-width:760px),(max-height:560px)'), TOUCHY = [[/^WASD to fly/, 'Use the stick to fly and drag to look around. Tap a street to ride it.'], [/Press R/, 'Stuck? Open the menu and choose Back to the road.']];
  /** A new toast with the same `tag` takes the place of the old one. */
  function toast(text, ic, ms = 4000, tag) {
    if (!text) return; if (touch) for (const [re, s] of TOUCHY) if (re.test(text)) text = s; if (tag) for (const t of [...toasts.children]) if (t.lrTag === tag && t.lrT !== text) t.remove(); for (const t of toasts.children) if (t.lrT === text && !t.classList.contains('out')) return; while (toasts.children.length > (small.matches ? 0 : 2)) toasts.firstChild.remove();
    const t = h('div', { cls: 'lr-toast' }, ic && icon(ic), h('span', {}, text)); t.lrT = text; t.lrTag = tag; toasts.append(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
  }
  ui.append(toasts);

  // --- key hints: each goes away when its key is used, all of them after a while
  let hintT = 0, hintSet = []; const seen = new Set();
  function hint(id, rows, secs = 14) { if (touch || seen.has(id)) return; seen.add(id); hintSet = rows.map(([k, t]) => { const e = h('div', {}, k.map(c => h('kbd', {}, c)), h('span', {}, t)); return { e, k }; }); hints.replaceChildren(...hintSet.map(x => x.e)); hintT = secs; flag(hints, 'out', false); }
  const CODE = { Space: 'Space', Shift: 'ShiftLeft', Esc: 'Escape' };
  events.on('key', c => { for (const x of hintSet) if (x.k.some(k => (CODE[k] ?? 'Key' + k) === c)) x.e.style.opacity = .35; });

  // --- events
  function mode(m) {
    const t = m === 'title'; hintT = 0; flag(hints, 'out', true); flag(title, 'out', !t); title.inert = !t; title.hidden = t && !showTitle; flag(game, 'out', t); if (!t && document.activeElement !== document.body) document.activeElement?.blur?.(); pads?.release(); pads?.layout(m); gaugeAt = 0; whereT = 0;
    if (m === 'ride') hint('ride', [[['W', 'S'], 'Pedal and brake'], [['A', 'D'], 'Steer'], [['Space'], 'Hop'], [['B'], 'Ring the bell']]); else if (m === 'fly') hint('fly', [[['W', 'A', 'S', 'D'], 'Fly'], [['Space', 'X'], 'Up and down'], [['F'], 'Land and ride']]);
    if (t && showTitle) title.querySelector('.lr-btn.main').focus({ preventScroll: true, focusVisible: false }); if (!t) { gauge.resize(); }
  }
  events.on('mode', e => mode(e.to)); events.on('resize', () => { gauge.resize(); gaugeAt = 0; });
  events.on('toast', e => toast(e.text, e.icon, e.ms, e.tag)); events.on('dock', e => toast(`Vel’OH dock ${e.name}`, 'dock', 2500));
  events.on('near', e => { if (!e.name) return; put(by, `Next to ${e.name}`); by.hidden = false; byT = 5; });
  const W = Object.keys(WEATHER);
  events.on('key', c => {
    if (c === 'Escape') { if (services.map?.open) return; if (panels.name) panels.close(); else if (!state.paused && state.mode !== 'title') panels.menu(); return; }
    if (state.paused || panels.name) return; if (c === 'KeyH') panels.help(); else if (state.mode === 'title') return;
    else if (c === 'KeyJ') panels.jobs(); else if (c === 'KeyT') { env.time = (env.time + 1) % 24; toast(fmtTime(env.time), wIcon(), 1200); } else if (c === 'KeyN') { env.weather = W[(W.indexOf(env.weather) + 1) % W.length]; toast(WEATHER[env.weather], env.weather, 1800); }
  });
  const wIcon = () => env.weather === 'clear' && env.night > .5 ? 'night' : env.weather;

  // --- per frame, writing only what changed
  let gaugeAt = 0, whereT = 0, slowT = 0, byT = 0, rest = 0, ph = 9, px = 1e9, pz = 1e9, pk = -1, wxWas = '', iconWas = '', findsWas = ''; const street = debounce(2), quarter = debounce(3), NONE = [];
  /** Camera speed in the air, smoothed, so that swoops and fast travel count too. Jumps do not. */
  const lp = { x: 0, y: 0, z: 0, v: 0 }; function airspeed(p, dt) { const v = Math.hypot(p.x - lp.x, p.y - lp.y, p.z - lp.z) / dt; lp.x = p.x; lp.y = p.y; lp.z = p.z; if (v < 900) lp.v += (v - lp.v) * Math.min(1, dt * 6); return lp.v < .3 ? 0 : lp.v * 3.6; }
  function drawQuest(a) {
    quest.hidden = !a; if (!a) return; const timed = a.phase ? /deliver|race/.test(a.phase) : a.left !== undefined || a.time !== undefined, trial = a.kind === 'trial'; put(qTitle, a.title ?? a.name ?? 'Job'); if ((a.icon ?? a.quest?.icon) !== iconWas) { iconWas = a.icon ?? a.quest?.icon; qIcon.replaceChildren(icon(iconWas ?? 'flag')); }
    put(qText, a.objective || a.text || ''); qNote.hidden = timed || !a.objective || !a.text; if (!qNote.hidden) put(qNote, a.text); qNums.hidden = !timed; if (timed) { put(qBig, trial ? fmtClock(a.time ?? 0) : fmtClock(a.left ?? 0)); put(qSmall, trial ? `Gate ${Math.min(a.gate, a.gates)} of ${a.gates}${a.delta ? `, ${a.delta > 0 ? '+' : '−'}${Math.abs(a.delta).toFixed(1)} s` : ''}` : a.late ? 'over time' : 'left'); } flag(quest, 'late', !!a.late && !trial);
  }
  let keptX = 1e9, keptZ = 0; /** Remember the place for the next visit, at most twice a second and only after moving. */
  function keep() { const p = state.player; if (ctx.test || state.mode !== 'ride' || !p.grounded || Math.hypot(p.pos.x - keptX, p.pos.z - keptZ) < 6) return; keptX = p.pos.x; keptZ = p.pos.z; try { localStorage.setItem(KEEP, JSON.stringify({ x: +keptX.toFixed(1), y: +p.pos.y.toFixed(1), z: +keptZ.toFixed(1), yaw: +p.yaw.toFixed(2), name: st.textContent })); } catch { /* storage blocked */ } }
  function slow() {
    keep();     put(clock, fmtTime(env.time)); const w = wIcon(); if (w !== wxWas) { wxWas = w; wx.innerHTML = icon(w).innerHTML; wx.title = WEATHER[env.weather] ?? ''; }
    let s = ''; for (const q of services.quests?.list ?? NONE) if (q.kind === 'collection') s += `${q.icon}|${q.n}/${q.total};`; if (s !== findsWas) { findsWas = s; finds.hidden = !s; finds.replaceChildren(...s.split(';').filter(Boolean).flatMap(x => { const [i, t] = x.split('|'); return [icon(i), h('span', {}, t)]; })); }
  }
  function place(x, z, y, agl) { const s = street(agl > 150 ? '' : where.name(x, z, state.mode === 'ride' ? y : undefined)), q = quarter(where.quarter(x, z)), lb = lbName(q); put(st, s || q); put(qu, s ? (lb ? `${q}, ${lb}` : q) : lb); qu.hidden = !s && !lb; plate.hidden = !(s || q); }
  mode(state.mode); if (!showTitle) title.hidden = true; events.on('ready', () => { if (state.mode === 'title' && showTitle) title.querySelector('.lr-btn.main').focus({ preventScroll: true, focusVisible: false }); });

  services.hud = { toast, panels, where, stops, hint, get plate() { return st.textContent; } };
  return { update(dt) {
    if (state.mode === 'title') return; pads?.update(); const ride = state.mode === 'ride', P = ride ? state.player.pos : camera.position, e = camera.matrixWorld.elements, head = bearing(-e[8], -e[10] || -1e-9);
    const landing = ride && !!services.fly?.landing; if (landing !== wasLanding) { wasLanding = landing; hints.style.visibility = landing ? 'hidden' : ''; } // not while the camera is still coming down
    if (!landing && hintT > 0 && (hintT -= dt) <= 0) flag(hints, 'out', true); if (byT > 0 && (byT -= dt) <= 0) by.hidden = true;
    const kmh = ride ? Math.abs(state.player.speed) * 3.6 : airspeed(P, dt); const agl = ride ? 0 : P.y - ground.terrain(P.x, P.z);
    if (ride) { rest = kmh < 2 ? rest + dt : 0; if (rest > 5 && hintT <= 0) hint('rest', [[['M'], 'Map and fast travel'], [['J'], 'Jobs'], [['F'], 'Fly'], [['H'], 'All keys']]); }
    if ((whereT -= dt) <= 0) { whereT = .25; place(P.x, P.z, P.y, agl); return; } if ((slowT -= dt) <= 0) { slowT = .5; slow(); return; }
    if ((gaugeAt -= dt) > 0) return; gaugeAt = .03; const k = Math.round(kmh); put(speed, String(k)); put(unit, ride ? 'km/h' : `km/h, ${Math.round(agl / 5) * 5} m up`); const a = services.quests?.active ?? null; drawQuest(a);
    const r = [115, 230, 460, 800].find(v => agl < v) ?? 800, fresh = gauge.patch(P.x, P.z, r); if (!fresh && k === pk && Math.abs(head - ph) < .003 && Math.abs(P.x - px) + Math.abs(P.z - pz) < .15 && gaugeAt2++ < 15) return;
    gaugeAt2 = 0; pk = k; ph = head; px = P.x; pz = P.z; const mk = services.quests?.markers ?? NONE, t = a?.target?.label ? a.target : a?.target?.x ? a.target : null; gauge.wheel(P.x, P.z, head, kmh, ride ? 45 : 600, agl, mk, t, ride ? Math.PI - state.player.yaw - head : 0); gauge.tape(P.x, P.z, head, mk, t);
  } };
}
let gaugeAt2 = 0, wasLanding = false;
