// Everything that opens on top: menu and settings, keys, credits, job list. One at a time, keyboard first.
import { h, icon } from './dom.js';
import { fmtTime, fmtClock, fmtDist } from './logic.js';
import { TOUCH_HELP } from './touch.js';
export const WEATHER = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', fog: 'Fog', snow: 'Snow' };
const kb = (...k) => k.map(t => h('kbd', {}, t));

export function createPanels(ctx, api) {
  const { state, env, settings, ui, services } = ctx, save = () => { try { localStorage.setItem('lr.settings', JSON.stringify(settings)); } catch { /* storage blocked: the setting still works until reload */ } ctx.events.emit('settings', settings); };
  let veil = null, name = '', paused = false, back = null, up = null; // up: the menu, when this panel was opened from it
  /** While paused the sky module does not tick, so nudge it to show the new light at once. */
  function relight() { if (!state.paused) return; services.sky?.settle?.(); const u = ctx.uniforms; u.uNight.value = env.night; u.uWet.value = env.wet; u.uSnow.value = env.snow; u.uSunDir.value.copy(env.sunDir); }
  /** One step back: from a page of the menu to the menu, otherwise out. `all` always goes out. */
  function close(all) { if (!veil) return; if (up && all !== true) { up(); return; } up = null; veil.remove(); veil = null; name = ''; if (paused) { paused = false; state.paused = false; api.freshInput(); } api.cover(false); const b = back; back = null; if (b?.isConnected && state.mode === 'title') b.focus(); else document.activeElement?.blur?.(); }
  function open(n, title, body, wide, atTop) {
    up = null; const from = veil ? back : document.activeElement; if (veil) veil.remove(); else if (state.mode !== 'title' && !state.paused) { state.paused = paused = true; api.freshInput(); } back = from; name = n;
    const box = h('div', { cls: 'lr-box' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, h('h2', {}, title), body);
    veil = h('div', { cls: 'lr-veil', onpointerdown: e => { if (e.target === veil) close(); }, onkeydown: e => {
      e.stopPropagation(); const field = /INPUT|SELECT/.test(e.target.tagName) && e.code !== 'Escape';
      if (e.code === 'Escape' || (!field && ((e.code === 'KeyH' && name === 'help') || (e.code === 'KeyJ' && name === 'jobs')))) { e.preventDefault(); close(); }
      else if (e.code === 'Tab') { const f = [...box.querySelectorAll('button,input,a[href]')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
    } }, box); ui.append(veil); api.cover(true); ((!atTop && box.querySelector('.lr-btn.main')) || box).focus({ preventScroll: true });
  }
  const btn = (t, f, main) => h('button', { type: 'button', cls: 'lr-btn' + (main ? ' main' : ''), onclick: f }, t);

  let uid = 0;
  function slider(label, min, max, step, get, set, show) { const id = 'lr-s' + ++uid, out = h('output', { for: id }, show(get())), inp = h('input', { id, type: 'range', min: String(min), max: String(max), step: String(step) }); inp.value = get(); inp.setAttribute('aria-valuetext', show(get())); inp.addEventListener('input', () => { set(+inp.value); out.textContent = show(get()); inp.setAttribute('aria-valuetext', show(get())); }); return [h('label', { for: id }, label), inp, out]; }
  function seg(label, opts, cur, pick) { const n = 'lr-r' + ++uid; return [h('span', { id: n }, label), h('div', { cls: 'lr-seg span', role: 'radiogroup', 'aria-labelledby': n }, Object.entries(opts).map(([v, t]) => { const i = h('input', { type: 'radio', name: n, value: v, onchange: () => pick(v) }); i.checked = v === cur; return h('label', {}, i, h('span', { cls: 't' }, t)); }))]; }
  const pct = v => `${Math.round(v * 100)}%`;
  function settingsBody() {
    const reload = h('div', { cls: 'span', hidden: true }, h('button', { type: 'button', cls: 'lr-btn', onclick: () => { const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.href; } }, 'Reload with this quality'));
    const check = (t, get, set) => { const i = h('input', { type: 'checkbox', onchange: () => set(i.checked) }); i.checked = get(); return h('label', { cls: 'lr-check span' }, i, t); };
    return h('div', { cls: 'lr-set' },
      slider('Time of day', 0, 23.75, .25, () => env.time, v => { env.time = v; relight(); }, fmtTime),
      h('span'), check('Let the clock run', () => env.timeSpeed > 0, v => { env.timeSpeed = v ? 1 / 60 : 0; }),
      seg('Weather', WEATHER, env.weather, v => { env.weather = v; relight(); }),
      slider('Volume', 0, 1, .05, () => settings.volume, v => { settings.volume = v; save(); }, pct),
      h('span'), check('Play music', () => settings.music !== false, v => { settings.music = v; save(); }), h('span'), check('Invert vertical look', () => !!settings.invertY, v => { settings.invertY = v; save(); }),
      seg('Quality', { low: 'Low', medium: 'Medium', high: 'High' }, localStorage.getItem('lr.quality') ?? ctx.quality.tier, v => { try { localStorage.setItem('lr.quality', v); } catch { /* storage blocked */ } reload.hidden = v === ctx.quality.tier; }),
      h('span'), reload);
  }
  function menu() {
    const play = state.mode !== 'title', sub = f => () => { f(); up = menu; };
    open('menu', play ? 'Taking a breather' : 'Settings', [settingsBody(), h('div', { cls: 'lr-acts' }, btn(play ? (state.mode === 'ride' ? 'Keep riding' : 'Keep flying') : 'Done', close, true), play && btn('Jobs', sub(jobs)), play && btn(api.touch ? 'Controls' : 'Keys', sub(help)), play && btn('Credits', sub(credits)), api.touch && state.mode === 'ride' && btn('Back to the road', () => { close(true); services.bike?.reset(); }), play && btn('Title screen', () => { close(true); ctx.setMode('title'); }))]);
  }
  function help() {
    if (api.touch) { open('help', 'Controls', [TOUCH_HELP.map(([t, rows]) => [h('h3', {}, t), h('ul', { cls: 'lr-pads-help' }, rows.map(([ic, s]) => h('li', {}, icon(ic || 'dot'), s)))]), h('p', { cls: 'lr-note' }, 'The map and the menu are at the top right. Jobs are in the menu.'), h('div', { cls: 'lr-acts' }, btn('Got it', close, true))]); return; }
    const dl = rows => h('dl', {}, rows.map(([k, t]) => [h('dt', {}, kb(...k)), h('dd', {}, t)]));
    open('help', 'Keys', [h('div', { cls: 'lr-keys' },
      h('div', {}, h('h3', {}, 'On the bike'), dl([[['W', 'S'], 'Pedal, brake'], [['A', 'D'], 'Steer'], [['Shift'], 'Sprint'], [['Space'], 'Hop'], [['B'], 'Ring the bell'], [['C'], 'Change camera'], [['R'], 'Back to the road'], [['Q', 'E'], 'Look around'], [['F'], 'Take off and fly'], [['Enter'], 'Accept the blue prompt, talk to someone'], [['K'], 'Light a rocket'], [['V'], 'Motorbike on or off']])),
      h('div', {}, h('h3', {}, 'In the air'), dl([[['W', 'A', 'S', 'D'], 'Fly'], [['Space', 'X'], 'Up, down'], [['Shift'], 'Faster'], [['F'], 'Land and ride']]), h('h3', {}, 'Anywhere'), dl([[['M'], 'Map and fast travel'], [['J'], 'Jobs and collections'], [['L'], 'Journal'], [['T', 'N'], 'Next hour, next weather'], [['P'], 'Take a photo'], [['Esc'], 'Menu and settings']]))),
      h('p', { cls: 'lr-note', style: 'margin-top:16px!important' }, 'Arrow keys work too. Drag with the mouse to look. The wheel zooms on the bike and sets your speed in the air, where a click on a street lands you there.'), h('div', { cls: 'lr-acts' }, btn('Got it', close, true))], true);
  }
  function credits() {
    open('credits', 'Credits', [
      h('p', {}, 'Lëtz Roll is a small open world in the real Luxembourg City: real streets, real slopes, real rooflines.'),
      h('h3', {}, 'Map'), h('p', {}, 'Map data © OpenStreetMap contributors, available under the Open Database License (ODbL). ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'openstreetmap.org/copyright')),
      h('h3', {}, 'Terrain and building heights'), h('p', {}, 'LiDAR 2024, Administration du cadastre et de la topographie, Luxembourg (CC0).'),
      h('h3', {}, '3D engine'), h('p', {}, 'three.js (MIT licence).'),
      h('h3', {}, 'Made by'), h('p', {}, 'AI agents wrote the code and made every model, texture and sound with it. The shop names are invented.'),
      h('div', { cls: 'lr-acts' }, btn('Close', close, true))]);
  }
  function jobs() {
    const q = services.quests, list = q?.list ?? [], p = state.player.pos, go = x => { close(true); q.start?.(x.id); }, stars = x => x.done && x.stars ? `${'★'.repeat(x.stars)}${'☆'.repeat(3 - x.stars)}, best ${fmtClock(x.best)}` : '';
    const row = x => h('li', {}, icon(x.icon), h('strong', {}, x.title), h('small', {}, x.kind === 'collection' ? `${x.text} ${x.n} of ${x.total} found. ${x.done ? '' : 'Next hint: '}${x.hint}` : [x.text, x.from ? `From ${x.from} to ${x.to}.` : '', x.length ? `${fmtDist(x.length)}.` : '', stars(x)].filter(Boolean).join(' ')), x.id === 'postcards' && x.n > 0 && q.readPostcard && h('div', { cls: 'cards' }, q.postcards.filter(c => q.hasPostcard(c.id)).map(c => h('button', { type: 'button', cls: 'lr-link', onclick: () => { close(true); q.readPostcard(c.id); } }, c.name))), x.kind !== 'collection' && (q.active?.id === x.id ? h('div', { cls: 'pair' }, x.kind === 'trial' && q.retry && btn('Restart', () => { close(true); q.retry(); }), btn('Stop', () => { const m = up; q.abandon?.(); jobs(); up = m; })) : btn(x.done ? 'Again' : 'Start', () => go(x))));
    const near = x => x.x === undefined ? 0 : Math.hypot(x.x - p.x, x.z - p.z), group = (t, k) => { const a = list.filter(x => x.kind === k).sort((a, b) => near(a) - near(b)); return a.length ? [h('h3', {}, t), h('ul', { cls: 'lr-jobs' }, a.map(row))] : []; };
    open('jobs', 'Jobs and collections', [list.length ? [group('Collections', 'collection'), group('Deliveries, nearest first', 'courier'), group('Time trials', 'trial')] : h('p', {}, 'No jobs in town right now. Enjoy the ride.'), h('div', { cls: 'lr-acts' }, btn('Close', close, true))].flat(3), true, true);
  }
  return { menu, help, credits, jobs, close, get name() { return name; } };
}
