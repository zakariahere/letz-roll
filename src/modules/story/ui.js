// The story's own pieces of HUD: the dialogue box, the small card that says where the evening goes next, and the stamp for a finished chapter.
// DOM only. Styled after hud/style.js: slate panels, brass, the blue enamel street plate, the two system faces.
import { portrait } from './portraits.js';

export const CSS = `
.sy-talk{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);width:min(760px,calc(100vw - 32px));display:grid;grid-template-columns:auto 1fr;gap:0 14px;align-items:end;pointer-events:auto;cursor:pointer;transition:opacity .22s,transform .22s;z-index:3;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.sy-talk.out{opacity:0;transform:translate(-50%,14px);pointer-events:none}
.sy-face{width:136px;height:136px;border-radius:20px;overflow:hidden;background:var(--plate,#1b4384);box-shadow:0 0 0 3px #fff,0 0 0 6.5px var(--plate,#1b4384),0 10px 26px rgba(5,12,22,.5);margin:0 0 7px 7px}
.sy-face canvas{display:block;width:100%!important;height:100%!important}.sy-face.pop canvas{animation:sy-pop .28s ease-out}@keyframes sy-pop{from{transform:scale(1.12) translateY(6px);opacity:.3}}
.sy-box{background:var(--panel,rgba(17,31,48,.92));border-radius:6px 16px 16px 6px;border-left:5px solid var(--brass,#e3b04f);padding:12px 18px 11px 17px;display:grid;gap:7px;box-shadow:0 10px 30px rgba(5,12,22,.45);min-width:0}
.sy-who{display:flex;align-items:center;gap:11px;flex-wrap:wrap}.sy-name{padding:4px 13px 3px;font-size:19px;line-height:1.2}.sy-role{font:400 14.500px/1.2 var(--sign,sans-serif);color:var(--soft,#c3cfdc)}
.sy-text{font-size:18.500px;line-height:1.45;min-height:4.35em;margin:0;color:var(--ink,#f3f6fa);text-wrap:pretty}.sy-text i{font-style:normal;opacity:0}
.sy-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:24px}.sy-dots{display:flex;gap:5px}.sy-dots i{width:7px;height:7px;border-radius:50%;background:#4a617c}.sy-dots i.on{background:var(--brass2,#f6d796)}
.sy-next{display:flex;gap:8px;align-items:center;font:500 14.500px/1 var(--sign,sans-serif);color:var(--soft,#c3cfdc);opacity:.45;transition:opacity .2s}.sy-next.ready{opacity:1}.sy-next.ready kbd{animation:sy-nudge 1.1s ease-in-out infinite}@keyframes sy-nudge{50%{transform:translateY(2px)}}
#ui.sy-on:not(.touch) .lr-low,#ui.sy-on .lr-hints,#ui.sy-on .fl{opacity:0!important;transition:opacity .25s}#ui.sy-on:not(.touch) .lf-ask{bottom:204px}
.touch .sy-talk{bottom:172px}#ui.touch .sy-next kbd{display:none}
.sy-card{position:absolute;left:16px;top:14px;width:min(310px,27vw);min-width:214px;display:grid;grid-template-columns:auto 1fr;gap:0 12px;align-items:center;text-align:left;background:var(--panel,rgba(17,31,48,.9));color:var(--ink,#f3f6fa);border:0;border-left:5px solid #9d8cf0;border-radius:4px 14px 14px 4px;padding:9px 14px 10px 11px;pointer-events:auto;transition:opacity .3s,transform .3s,top .25s}
.sy-card.out{opacity:0;transform:translateX(-12px);pointer-events:none}.sy-card:hover{background:#22364f}
.sy-dir{display:grid;justify-items:center;gap:4px;min-width:44px}.sy-dir svg{width:26px;height:26px;transition:transform .12s linear}.sy-dir b{font:600 14.500px/1 var(--sign,sans-serif);color:var(--brass2,#f6d796);white-space:nowrap;font-variant-numeric:tabular-nums}.sy-dir.none{display:none}
.sy-card em{display:block;font:500 12.500px/1.25 var(--sign,sans-serif);font-style:normal;letter-spacing:.05em;text-transform:uppercase;color:#c8bdff;margin-bottom:2px}.sy-card span{display:block;font-size:15px;line-height:1.3}.sy-card small{display:block;font:500 13px/1.2 var(--sign,sans-serif);color:var(--soft,#c3cfdc);margin-top:3px}
.sy-stamp{position:absolute;left:50%;top:36%;transform:translateX(-50%) rotate(-1.2deg);display:flex;gap:18px;align-items:center;background:#f6eedb;color:#2a2620;border-radius:5px;padding:14px 28px 15px 18px;box-shadow:0 16px 44px rgba(5,12,22,.55),inset 0 0 0 1px #d9cdb0;pointer-events:none;transition:opacity .35s,transform .45s cubic-bezier(.2,1.5,.4,1);width:max-content;max-width:min(600px,92vw);z-index:2}
.sy-stamp.out{opacity:0;transform:translateX(-50%) rotate(-1.2deg) translateY(-16px) scale(.94)}
.sy-mark{width:86px;height:86px;border-radius:50%;overflow:hidden;flex:none;transform:rotate(-7deg);box-shadow:0 0 0 3px #f6eedb,0 0 0 6px #b0323a,0 0 0 8px #f6eedb,0 0 0 9.5px #b0323a}.sy-mark canvas{display:block;width:100%!important;height:100%!important}
.sy-stamp em{font:600 13px/1 var(--sign,sans-serif);font-style:normal;letter-spacing:.09em;text-transform:uppercase;color:#b0323a}.sy-stamp b{display:block;font:600 27px/1.12 var(--sign,sans-serif);margin:4px 0 3px}.sy-stamp span{display:block;font:italic 17px/1.3 var(--prose,Georgia,serif);color:#5a4a3a}
@media(max-width:760px){.sy-talk{grid-template-columns:1fr;width:calc(100vw - 20px)}.sy-face{width:84px;height:84px;border-radius:14px;margin:0 0 -22px 14px;position:relative;z-index:1}.sy-box{padding:28px 14px 10px 13px}.sy-who{padding-left:96px;margin-top:-22px;min-height:40px}.sy-text{font-size:16.500px;min-height:5.8em}.sy-name{font-size:17px}.sy-role{font-size:13px}
.sy-card{top:64px;left:10px;width:46vw;min-width:0;padding:7px 10px 8px 8px;gap:0 8px}.sy-card span{font-size:13.500px}.sy-card em{font-size:11px}.sy-dir{min-width:34px}.sy-dir svg{width:20px;height:20px}.sy-dir b{font-size:12.500px}.sy-stamp{top:25%;gap:12px;padding:11px 16px 12px 12px}.sy-mark{width:60px;height:60px}.sy-stamp b{font-size:21px}.sy-stamp span{font-size:15px}}
@media(max-height:560px){.sy-face{width:104px;height:104px}.sy-text{font-size:16.500px;min-height:3em}.touch .sy-talk{bottom:10px;width:calc(100vw - 340px)}.sy-card{top:62px}}
@media(prefers-reduced-motion:reduce){.sy-talk,.sy-card,.sy-stamp{transition:none}.sy-face.pop canvas,.sy-next.ready kbd{animation:none}}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const faces = new Map(), face = id => { let c = faces.get(id); if (!c) faces.set(id, c = portrait(id, 136)); return c; };

/** The dialogue box. open(lines, done, onLine): lines [{who, text}]; `names` maps who → {name, role}. Enter, a click or a tap moves on. Pauses nothing. */
export function createTalk(ctx, names) {
  const { ui, events } = ctx, box = el('div', 'sy-talk out'), pic = el('div', 'sy-face'), body = el('div', 'sy-box'), who = el('div', 'sy-who'), name = el('span', 'sy-name lr-plate'), role = el('span', 'sy-role'), text = el('p', 'sy-text'), foot = el('div', 'sy-foot'), dots = el('div', 'sy-dots'), next = el('div', 'sy-next'), kbd = el('kbd', '', 'Enter'), nextT = el('span', '', 'Next');
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite'); box.setAttribute('aria-label', 'Conversation'); box.tabIndex = -1; who.append(name, role); next.append(kbd, nextT); foot.append(dots, next); body.append(who, text, foot); box.append(pic, body); ui.append(box);
  let lines = null, i = 0, shown = 0, done = null, onLine = null, fresh = false, cps = 52, was = '', full = '', hid = null, tail = null;
  function show() {
    const l = lines[i], n = names[l.who] ?? { name: l.who, role: '' }; if (l.who !== was) { was = l.who; pic.replaceChildren(face(l.who)); pic.classList.remove('pop'); void pic.offsetWidth; pic.classList.add('pop'); name.textContent = n.name; role.textContent = n.role; }
    full = l.text; shown = 0; hid = document.createTextNode(''); tail = el('i', '', full); text.replaceChildren(hid, tail); // the unread part keeps its place, so the box never jumps
    dots.replaceChildren(...lines.map((_, k) => el('i', k <= i ? 'on' : ''))); dots.style.visibility = lines.length > 1 ? '' : 'hidden'; nextT.textContent = i === lines.length - 1 ? 'Äddi' : 'Next'; next.classList.remove('ready'); onLine?.(l, i);
  }
  function close(finished) { if (!lines) return; const d = done; lines = done = onLine = null; was = ''; box.classList.add('out'); ui.classList.remove('sy-on'); if (finished) d?.(); api.onClose?.(finished); }
  function advance() { if (!lines || fresh) return; if (shown < full.length) { shown = full.length; hid.data = full; tail.textContent = ''; next.classList.add('ready'); return; } events.emit('sound', { name: 'click', gain: .5 }); if (++i >= lines.length) close(true); else show(); }
  box.addEventListener('click', e => { e.stopPropagation(); advance(); }); events.on('key', k => { if (k === 'Enter' || k === 'NumpadEnter') advance(); });
  const api = {
    get on() { return !!lines; }, get line() { return lines?.[i] ?? null; }, el: box, onClose: null,
    open(ls, then, each) { if (!ls?.length) return false; if (lines) close(false); lines = ls; i = 0; done = then; onLine = each; fresh = true; box.classList.remove('out'); ui.classList.add('sy-on'); show(); return true; },
    close, advance,
    update(dt) { fresh = false; if (!lines || shown >= full.length) return; const n = Math.min(full.length, shown + dt * cps), a = Math.floor(shown), b = Math.floor(n); shown = n; if (b === a) return; hid.data = full.slice(0, b); tail.textContent = full.slice(b); if (b >= full.length) next.classList.add('ready'); },
  };
  return api;
}

const ARROW = '<svg viewBox="0 0 24 24" fill="#f6d796" aria-hidden="true"><path d="M12 2l7 18-7-4.5L5 20z"/></svg>';
/** The card: chapter, what to do, and an arrow with the distance. A click or a tap opens the journal. */
export function createCard(ctx, onOpen) {
  const card = el('button', 'sy-card out'), dir = el('div', 'sy-dir'), dist = el('b'), txt = el('div'), kick = el('em'), goal = el('span'), more = el('small'); card.type = 'button'; card.setAttribute('aria-label', 'The story so far. Opens the journal'); dir.innerHTML = ARROW; dir.append(dist); txt.append(kick, goal, more); card.append(dir, txt); ctx.ui.append(card);
  const arrow = dir.firstChild; let a0 = 9, d0 = '', k0 = '', g0 = '', m0 = '', on = false, top = -1, none = false;
  card.addEventListener('click', e => { card.blur(); onOpen(e); });
  return { el: card,
    show(v) { if (v !== on) { on = v; card.classList.toggle('out', !v); card.tabIndex = v ? 0 : -1; } },
    text(k, g, m = '') { if (k !== k0) kick.textContent = k0 = k; if (g !== g0) goal.textContent = g0 = g; if (m !== m0) { more.textContent = m0 = m; more.hidden = !m; } },
    /** angle: radians clockwise from straight ahead, or null for no arrow. */
    aim(angle, d) { const n = angle === null; if (n !== none) { none = n; dir.classList.toggle('none', n); } if (n) return; if (Math.abs(angle - a0) > .04) { a0 = angle; arrow.style.transform = `rotate(${angle.toFixed(2)}rad)`; } if (d !== d0) dist.textContent = d0 = d; },
    top(px) { if (px !== top) { top = px; card.style.top = px === null ? '' : px + 'px'; } },
  };
}
/** The stamp on your postcard when a chapter is done. */
export function createStamp(ctx) {
  const box = el('div', 'sy-stamp out'), mark = el('div', 'sy-mark'), t = el('div'), kick = el('em'), title = el('b'), note = el('span'); box.setAttribute('role', 'status'); t.append(kick, title, note); box.append(mark, t); ctx.ui.append(box); let left = 0;
  return { show(who, k, ti, n, secs = 5.5) { mark.replaceChildren(portrait(who, 86)); kick.textContent = k; title.textContent = ti; note.textContent = n; note.hidden = !n; box.classList.remove('out'); left = secs; }, update(dt) { if (left > 0 && (left -= dt) <= 0) box.classList.add('out'); }, hide() { left = 0; box.classList.add('out'); } };
}
