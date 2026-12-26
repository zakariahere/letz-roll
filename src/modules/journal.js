// The journal (L): a postcard home that writes itself as the evening goes, the chapters, the people you met, and your numbers.
// A keepsake, not a checklist. Opens on top like the HUD's panels and pauses the ride while you read. Services: journal.
import { CAST, CHAPTERS } from './story/script.js';
import { record, letter, tally } from './story/logic.js';
import { portrait } from './story/portraits.js';

const CSS = `
#ui .lr-box.jn:focus,#ui .lr-box.jn:focus-visible{outline:none}.jn h2{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}.jn h2 small{font:400 15px/1.2 var(--sign,sans-serif);color:var(--soft,#c3cfdc)}
.jn-post{position:relative;background:#f6eedb;color:#2a2620;border-radius:4px;padding:20px 24px 18px;margin:4px 2px 8px;box-shadow:0 8px 26px rgba(4,10,20,.45),inset 0 0 0 1px #d9cdb0;transform:rotate(-.35deg);font:17px/1.5 var(--prose,Georgia,serif)}
.jn-post p{margin:0 0 9px!important;max-width:none!important;color:#2a2620}.jn-post p:first-of-type{font-style:italic;font-size:19px}
.jn-post .jn-st{float:right;margin:-4px -6px 8px 16px;width:78px;height:92px;background:#fff;padding:5px;box-shadow:0 0 0 1px #c9bb98;transform:rotate(3deg)}.jn-st canvas{display:block;width:100%!important;height:68px!important;object-fit:cover}.jn-st span{display:block;font:600 10.500px/1.5 var(--sign,sans-serif);text-align:center;letter-spacing:.06em;color:#b0323a}
.jn-signs{clear:both;display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;padding-top:11px;border-top:1px dashed #cbbd9a}.jn-sign{display:flex;align-items:center;gap:8px;font:italic 15.500px/1.2 var(--prose,Georgia,serif);color:#4a3e30}
.jn-sign canvas{width:34px!important;height:34px!important;border-radius:50%;box-shadow:0 0 0 2px #f6eedb,0 0 0 3.5px #b0323a;transform:rotate(-6deg);flex:none}
.jn-ch{list-style:none;margin:0!important;padding:0!important;display:grid;gap:5px}.jn-ch li{display:grid;grid-template-columns:30px 1fr;gap:10px;align-items:baseline;padding:6px 10px;border-radius:8px}
.jn-ch li b{font:600 17px/1.25 var(--sign,sans-serif)}.jn-ch li span{display:block;font-size:15.500px;line-height:1.35;color:var(--soft,#c3cfdc)}.jn-ch li i{font:600 15px/1 var(--sign,sans-serif);font-style:normal;color:var(--brass2,#f6d796);text-align:center}
.jn-ch li.now{background:rgba(157,140,240,.16);box-shadow:inset 3px 0 0 #9d8cf0}.jn-ch li.now span{color:var(--ink,#f3f6fa)}.jn-ch li.todo{opacity:.5}.jn-ch .lr-link{font-size:15px;padding:4px 0 0;margin:0}
.jn-ppl{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px}.jn-p{display:grid;grid-template-columns:64px 1fr;gap:12px;align-items:start;background:rgba(255,255,255,.045);border-radius:12px;padding:10px 12px}
.jn-p canvas{width:64px!important;height:64px!important;border-radius:14px;display:block}.jn-p b{font:600 17.500px/1.2 var(--sign,sans-serif);display:block}.jn-p em{font:400 13.500px/1.3 var(--sign,sans-serif);font-style:normal;color:var(--brass2,#f6d796);display:block;margin:1px 0 4px}.jn-p span{font-size:15px;line-height:1.38;color:var(--soft,#c3cfdc);display:block}
.jn-p.un canvas{filter:grayscale(1) brightness(.3) contrast(.7);opacity:.8}.jn-p.un b{color:var(--soft,#c3cfdc)}.jn-p.un span{font-style:italic}
.jn-nums{display:flex;flex-wrap:wrap;gap:8px}.jn-nums div{background:rgba(255,255,255,.06);border-radius:10px;padding:7px 12px 8px}.jn-nums b{font:600 21px/1.1 var(--sign,sans-serif);color:var(--brass2,#f6d796);display:block;font-variant-numeric:tabular-nums}.jn-nums span{font:400 13.500px/1.2 var(--sign,sans-serif);color:var(--soft,#c3cfdc)}
.jn .lr-acts{align-items:center}.jn-sure{font-size:15px;color:var(--brass2,#f6d796);flex-basis:100%;margin:0!important}
@media(max-width:760px){.jn-post{padding:15px 15px 13px;font-size:15.500px}.jn-post p:first-of-type{font-size:17px}.jn-post .jn-st{width:62px;height:76px;margin:-2px -4px 6px 12px}.jn-st canvas{height:54px!important}.jn-ppl{grid-template-columns:1fr}.jn-p{grid-template-columns:52px 1fr}.jn-p canvas{width:52px!important;height:52px!important}.jn-ch li{padding:5px 6px;grid-template-columns:24px 1fr}}`;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export default async function create(ctx) {
  const { state, ui, events, services } = ctx; const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  let veil = null, paused = false, sure = false;
  const btn = (t, f, main) => { const b = el('button', 'lr-btn' + (main ? ' main' : ''), t); b.type = 'button'; b.addEventListener('click', f); return b; };
  function close() { if (!veil) return; veil.remove(); veil = null; sure = false; if (paused) { paused = false; state.paused = false; ctx.input.keys.clear(); ctx.input.pressed?.clear?.(); } document.activeElement?.blur?.(); }
  function body(box) {
    const st = services.story, S = st.state, r = st.record(), cur = st.chapter, kids = [];
    const h2 = el('h2', '', 'Journal'); h2.append(el('small', '', S.ended ? 'One evening in Luxembourg' : S.on ? `Chapter ${Math.min(S.ch + 1, CHAPTERS.length)} of ${CHAPTERS.length}` : 'Nothing written yet')); kids.push(h2);
    // the postcard home
    const post = el('div', 'jn-post'), stamp = el('div', 'jn-st'); stamp.append(portrait('renert', 78), el('span', '', 'LËTZEBUERG')); post.append(stamp); for (const p of letter(S, r)) post.append(el('p', '', p));
    const signs = CHAPTERS.filter(c => c.sign && S.done.includes(c.id)); if (signs.length || S.met.includes('melusina')) { const row = el('div', 'jn-signs'); for (const c of signs) { const s = el('div', 'jn-sign'); s.append(portrait(c.who, 34), el('span', '', c.sign)); row.append(s); } if (S.met.includes('melusina')) { const s = el('div', 'jn-sign'); s.append(portrait('melusina', 34), el('span', '', 'One wet thumbprint')); row.append(s); } post.append(row); }
    kids.push(post);
    // the evening
    if (S.on) { kids.push(el('h3', '', 'The evening so far')); const ol = el('ol', 'jn-ch');
      CHAPTERS.forEach((c, i) => { const done = S.done.includes(c.id), now = c === cur && !S.off, li = el('li', done ? 'done' : now ? 'now' : 'todo'), t = el('div'); li.append(el('i', '', done ? '✓' : String(i + 1)));
        if (done) t.append(el('b', '', c.title), el('span', '', c.stamp)); else if (now) { t.append(el('b', '', c.title), el('span', '', S.phase === 'task' ? c.task : c.go)); const sk = el('button', 'lr-link', S.phase === 'task' || !c.need ? 'Skip this chapter' : 'Skip the ride there'); sk.type = 'button'; sk.addEventListener('click', () => { st.skip(); draw(); }); t.append(sk); } else t.append(el('b', '', i === CHAPTERS.length - 1 ? 'And then…' : '· · ·'));
        li.append(t); ol.append(li); }); kids.push(ol); }
    // the people
    kids.push(el('h3', '', 'People I met')); const ppl = el('div', 'jn-ppl');
    for (const id in CAST) { const d = CAST[id], met = S.met.includes(id), p = el('div', 'jn-p' + (met ? '' : ' un')), t = el('div'); p.append(portrait(id, 64)); if (met) t.append(el('b', '', d.name), el('em', '', `${d.role} · ${d.where}`), el('span', '', d.about)); else t.append(el('b', '', 'Somebody'), el('span', '', d.hint)); p.append(t); ppl.append(p); }
    kids.push(ppl);
    const nums = tally(r); if (nums.length) { kids.push(el('h3', '', 'What I did in Luxembourg')); const n = el('div', 'jn-nums'); for (const [v, l] of nums) { const d = el('div'); d.append(el('b', '', v), el('span', '', l)); n.append(d); } kids.push(n); }
    // what to do with the story
    const acts = el('div', 'lr-acts'); acts.append(btn('Back to the ride', close, true));
    if (S.on && !S.ended) acts.append(btn(S.off ? 'Take the story out again' : 'Put the story away', () => { st.setOff(!S.off); draw(); }));
    if (S.on) acts.append(btn(sure ? 'Yes, start again' : 'Start the evening again', () => { if (!sure) { sure = true; draw(); return; } sure = false; st.reset(); close(); }));
    if (sure) acts.append(el('p', 'jn-sure', 'This clears the chapters and the people. Your lions, postcards and jobs stay.'));
    kids.push(acts); if (!S.on) kids.splice(2, 0, el('p', 'lr-note', 'Ride a little. Somebody will find you.')); box.replaceChildren(...kids);
  }
  let box = null; function draw() { const top = box.scrollTop; body(box); box.scrollTop = top; (box.querySelector(sure ? '.lr-acts .lr-btn:last-of-type' : '.lr-btn.main') ?? box).focus({ preventScroll: true }); }
  function open() {
    if (veil || !services.story || services.hud?.panels?.name || services.finale?.on || state.mode === 'title') return false;
    box = el('div', 'lr-box wide jn'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Journal'); box.tabIndex = -1; veil = el('div', 'lr-veil'); veil.append(box);
    veil.addEventListener('pointerdown', e => { if (e.target === veil) close(); });
    veil.addEventListener('keydown', e => { e.stopPropagation(); if (e.code === 'Escape' || e.code === 'KeyL') { e.preventDefault(); close(); } else if (e.code === 'Tab') { const f = [...box.querySelectorAll('button')].filter(x => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } });
    if (!state.paused) { state.paused = paused = true; ctx.input.keys.clear(); } ui.append(veil); body(box); box.focus({ preventScroll: true }); events.emit('sound', { name: 'click', gain: .5 }); return true;
  }
  events.on('key', k => { if (k === 'KeyL') veil ? close() : open(); }); events.on('mode', m => { if (m.to === 'title') close(); });
  services.journal = { open, close, get on() { return !!veil; } };
  return null;
}
