// The end of the evening: everyone at the Gëlle Fra, the sky goes off, and the credits roll with your own numbers in them.
// About fifty seconds, Enter skips it, and afterwards the city is yours again. Services: finale. Started by the story (story.js).
import { CAST, PARTY } from './story/script.js';
import { tally } from './story/logic.js';

const LEN = 52, FADE = 1.1, ROLL = 6.5; // seconds: the whole show, each fade, when the credits start to roll
const CSS = `
.fin{position:absolute;inset:0;pointer-events:none;z-index:4;overflow:hidden}
.fin-black{position:absolute;inset:0;background:#060b14;opacity:0;pointer-events:none;z-index:4}
.fin-roll{position:absolute;right:0;top:0;bottom:0;width:min(440px,42vw);background:linear-gradient(to left,rgba(6,11,20,.82),rgba(6,11,20,.55) 70%,transparent);opacity:0;transition:opacity 1.2s;overflow:hidden;-webkit-mask-image:linear-gradient(to bottom,transparent,#000 13%,#000 84%,transparent);mask-image:linear-gradient(to bottom,transparent,#000 13%,#000 84%,transparent)}.fin-roll.on{opacity:1}
.fin-in{position:absolute;left:0;right:0;top:0;padding:0 34px 0 64px;text-align:center;color:var(--ink,#f3f6fa);will-change:transform}
.fin-in h1{font:600 46px/1.05 var(--sign,sans-serif)!important;margin:0 0 6px!important;color:#fff}.fin-in h1+p{font:italic 19px/1.3 var(--prose,Georgia,serif);color:var(--brass2,#f6d796);margin:0 0 70px!important}
.fin-in h2{font:600 14px/1.2 var(--sign,sans-serif)!important;letter-spacing:.14em;text-transform:uppercase;color:var(--brass2,#f6d796);margin:54px 0 14px!important}
.fin-in dl{margin:0;display:grid;gap:11px}.fin-in dt{font:600 21px/1.15 var(--sign,sans-serif);color:#fff}.fin-in dd{margin:1px 0 0;font:400 15px/1.3 var(--sign,sans-serif);color:var(--soft,#c3cfdc)}
.fin-in dl.num dt{font-size:30px;color:var(--brass2,#f6d796);font-variant-numeric:tabular-nums}.fin-in p{font:400 15.500px/1.45 var(--sign,sans-serif);color:var(--soft,#c3cfdc);margin:0 0 8px!important}
.fin-in blockquote{margin:76px 0 0;font:italic 21px/1.3 var(--prose,Georgia,serif);color:#fff}.fin-in blockquote small{display:block;font:400 15.500px/1.4 var(--sign,sans-serif);font-style:normal;color:var(--soft,#c3cfdc);margin-top:8px}
.fin-in .end{margin-top:90px!important;font:600 24px/1.25 var(--sign,sans-serif);color:#fff}.fin-in .end+p{font-size:17px;color:var(--brass2,#f6d796)}
.fin-skip{position:absolute;left:22px;bottom:20px;pointer-events:auto;display:flex;gap:9px;align-items:center;font:500 15px/1 var(--sign,sans-serif);color:var(--soft,#c3cfdc);background:rgba(17,31,48,.7);border:0;border-radius:999px;padding:9px 16px 9px 11px;opacity:0;transition:opacity .6s}.fin-skip.on{opacity:.85}.fin-skip:hover{opacity:1}
#ui.touch .fin-skip kbd{display:none}.touch .fin-skip{padding-left:16px}
#ui.fin-on .lr-game,#ui.fin-on .lr-toasts,#ui.fin-on .sy-card,#ui.fin-on .sy-stamp,#ui.fin-on .lf-ask,#ui.fin-on .lr-touch{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
@media(max-width:760px){.fin-roll{width:100%;bottom:34%;background:linear-gradient(to bottom,rgba(6,11,20,.84),rgba(6,11,20,.6) 78%,transparent)}.fin-in{padding:0 22px}.fin-in h1{font-size:38px!important}.fin-in h2{margin-top:40px!important}}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;

export default async function create(ctx) {
  const { state, ui, events, services, camera, env, ground } = ctx; const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const X = PARTY.x, Z = PARTY.z, R = PARTY.r, Y = ground.height(X, Z + R + 2);
  let on = false, t = 0, dom = null, rollH = 0, viewH = 0, shot = 0, n = 0, seed = 7, cut = false, done = false, cx = 0, cy = 0, cz = 0, lx = 0, ly = 0, lz = 0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function credits() {
    const root = el('div', 'fin'), black = el('div', 'fin-black'), roll = el('div', 'fin-roll'), inn = el('div', 'fin-in'), skip = el('button', 'fin-skip'); skip.type = 'button'; skip.append(el('kbd', '', 'Enter'), el('span', '', 'Skip')); skip.addEventListener('click', e => { e.stopPropagation(); stop(); });
    const dl = (rows, cls) => { const d = el('dl', cls); for (const [a, b] of rows) { const w = el('div'); w.append(el('dt', '', a), el('dd', '', b)); d.append(w); } return d; }, r = services.story?.record?.() ?? {}, nums = tally(r);
    inn.append(el('h1', '', 'Lëtz Roll'), el('p', '', 'One evening in Luxembourg'), el('h2', '', 'The town'), dl(Object.values(CAST).map(c => [c.name, c.role])));
    if (nums.length) inn.append(el('h2', '', 'And you'), dl(nums, 'num')); if (r.minutes > 1) inn.append(el('p', '', `All of it in ${r.minutes} minutes of your evening.`));
    inn.append(el('h2', '', 'Merci'), el('p', '', 'Michel Rodange, who wrote Renert in 1872'), el('p', '', 'Map data © OpenStreetMap contributors (ODbL)'), el('p', '', 'LiDAR 2024, Administration du cadastre et de la topographie, Luxembourg (CC0)'), el('p', '', 'three.js (MIT licence)'), el('p', '', 'Code, models, pictures and sound by AI agents'));
    const q = el('blockquote', '', 'Mir wëlle bleiwe wat mir sinn'); q.append(el('small', '', 'We want to stay what we are')); inn.append(q, el('p', 'end', 'Thank you for riding.'), el('p', '', 'The city is yours. Äddi!'));
    roll.append(inn); root.append(black, roll, skip); ui.append(root); return { root, black, roll, inn, skip };
  }
  function start() {
    if (on || state.mode !== 'ride' || state.seat) return false; on = true; t = 0; shot = ROLL - 2.5; n = 0; cut = done = false; dom = credits(); events.emit('sound', { name: 'success', gain: .7 }); return true;
  }
  function end() {
    if (!on) return; on = false; const b = dom?.black; if (b && cut) { ui.append(b); b.style.transition = 'opacity 1.1s'; b.style.opacity = '1'; requestAnimationFrame(() => { b.style.opacity = '0'; }); setTimeout(() => b.remove(), 1400); } /* come back out of the dark, not with a cut */ dom?.root.remove(); dom = null; ui.classList.remove('fin-on'); if (state.seat === 'finale') state.seat = null; if (services.bike?.cam) services.bike.cam.snap = true; services.story?.finish?.();
  }
  /** Skip to the fade out. */
  function stop() { if (on && t < LEN - FADE) t = LEN - FADE; }
  events.on('key', k => { if (on && cut && (k === 'Enter' || k === 'NumpadEnter')) stop(); }); events.on('mode', () => { if (on) end(); });
  services.finale = { start, stop, get on() { return on; }, get t() { return t; }, length: LEN };
  return {
    update(dt) {
      if (!on) return; t += dt; const d = dom;
      if (!cut) { d.black.style.opacity = Math.min(1, t / FADE).toFixed(2); if (t < FADE) return; // in the dark: take the camera, and make it night if it is not
        cut = true; state.seat = 'finale'; ui.classList.add('fin-on'); if (env.night < .6) { env.time = 21.6; services.sky?.settle?.(); } d.roll.classList.add('on'); d.skip.classList.add('on'); viewH = d.roll.clientHeight; rollH = d.inn.scrollHeight; }
      const s = t - FADE, left = LEN - t; d.black.style.opacity = (left < FADE ? 1 - Math.max(0, left) / FADE : Math.max(0, 1 - s / FADE)).toFixed(2);
      // the credits: one long sheet moved by hand, so a paused game pauses them too
      const k = Math.max(0, Math.min(1, (s - ROLL + 5) / (LEN - FADE * 2 - ROLL + 2))); d.inn.style.transform = `translateY(${(viewH * .86 - k * (rollH + viewH * .36)).toFixed(1)}px)`;
      // the camera: along the faces, then back and up to the sky
      const a = ease(s / 7.5), b = ease((s - 7.5) / 6), sway = Math.sin(Math.max(0, s - 7.5) * .11), side = innerWidth < innerHeight ? 0 : 1; // on a tall screen keep the monument in the middle
      const px = mix(mix(X - 4.6, X + 4.2, a), X + 2.2 * side + sway * 2.6, b), py = mix(Y + 1.5, Y + 1.1, b), pz = mix(Z + R + 4.4, Z + R + 12.5, b), qx = mix(mix(X - 3.4, X + 3.2, a), X + 5.5 * side, b), qy = mix(Y + 1.32, Y + 11.5 + sway * 1.2, b), qz = mix(Z + R - 1, Z - 12, b);
      const f = s < .05 ? 1 : 1 - Math.exp(-dt * 3); cx += (px - cx) * f; cy += (py - cy) * f; cz += (pz - cz) * f; lx += (qx - lx) * f; ly += (qy - ly) * f; lz += (qz - lz) * f; camera.position.set(cx, cy, cz); camera.lookAt(lx, ly, lz); camera.updateMatrixWorld();
      // the sky: a few to open, then volleys, then everything at once
      if (s > shot && left > 5) { const fw = services.fireworks, big = left < 14, m = big ? 3 : n % 5 === 4 ? 3 : 1; for (let i = 0; i < m; i++) fw?.fire([X + (rnd() - .5) * 230, Y - 3, Z - 170 - rnd() * 130], undefined, i * .22 + .01); n++; shot = s + (big ? .42 : .6 + rnd() * .55); }
      if (left <= 0 && !done) { done = true; end(); }
    },
  };
}
