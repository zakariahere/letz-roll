// The postcard that slides in when you reach a sight. The HUD module draws the job card and the job list.
const CSS = `.qz-card{position:absolute;left:28px;bottom:112px;width:min(440px,calc(100vw - 56px));display:grid;grid-template-columns:172px 1fr;background:#fbf5e6;color:#2a2f36;box-shadow:0 1px 0 #fff inset,0 18px 44px rgba(8,14,24,.42);border-radius:4px;transform:translate(-120%,30px) rotate(-9deg);transition:transform .7s cubic-bezier(.2,.9,.25,1.06);pointer-events:none;font:400 13.5px/1.5 Georgia,"Times New Roman",serif}
.qz-card.on{transform:rotate(-1.4deg);pointer-events:auto;cursor:pointer}.qz-card canvas{width:152px;height:100%;min-height:172px;margin:10px 0 10px 10px;object-fit:cover;background:#8fb3c9;display:block;height:calc(100% - 20px)}
.qz-card div{padding:14px 16px 12px}.qz-card h3{margin:0 0 6px;font:700 18px/1.2 Georgia,serif;color:#1d5f86;text-wrap:balance}.qz-card p{margin:0}.qz-card small{display:block;margin-top:8px;font:600 11.5px/1.3 system-ui,sans-serif;color:#7a6a4e}
.qz-card svg{float:right;margin:-4px -6px 4px 10px;width:38px;height:46px}
@media (prefers-reduced-motion:reduce){.qz-card{transition:none}}`;
export function createUi(ctx, G) {
  const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; }, style = el('style'); style.textContent = CSS; document.head.append(style);
  const card = el('section', 'qz-card'); card.setAttribute('role', 'status'); const pic = el('canvas'); pic.width = 304; pic.height = 380; const body = el('div'), h = el('h3'), p = el('p'), n = el('small'); body.append(h, p, n); card.append(pic, body);
  body.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 38 46" aria-hidden="true"><path d="M1 1h36v44H1z" fill="#fff" stroke="#c9b88f" stroke-dasharray="3 2.4" stroke-width="1.6"/><path d="M5 5h28v12H5z" fill="#d8232a"/><path d="M5 17h28v12H5z" fill="#f4f4f0"/><path d="M5 29h28v12H5z" fill="#3a9fd6"/></svg>'); ctx.ui.append(card);
  let left = 0; card.addEventListener('click', () => { left = 0; card.classList.remove('on'); });
  // The picture is the player's own view: copied right after this frame has been drawn.
  const snap = () => { try { const s = ctx.renderer.domElement, k = Math.min(s.width / pic.width, s.height / pic.height), w = pic.width * k, q = pic.height * k; pic.getContext('2d').drawImage(s, (s.width - w) / 2, (s.height - q) / 2, w, q, 0, 0, pic.width, pic.height); } catch { /* no picture, the text still shows */ } };
  function show(c, photo = true) { h.textContent = c.name; p.textContent = c.text; n.textContent = `Postcard ${G.haveCard.size} of ${G.cards.length}`; if (photo) queueMicrotask(snap); left = 16; card.classList.add('on'); }
  return { show, update(dt) { if (left > 0 && (left -= dt) <= 0) card.classList.remove('on'); } };
}
