// Photo mode: the world holds still, the UI goes away, the camera is free, and P (or a click) saves a PNG.
export function createPhoto(ctx, { getPose, fly, look, onExit, place }) {
  const { renderer } = ctx, cv = renderer.domElement, keys = new Set(); let on = false, raf = 0, prev = 0, down = null, moved = 0, dx = 0, dy = 0, wheel = 0, n = 0, uiWas = '', flashAt = 0;
  const frame = document.createElement('div'); frame.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:40;display:none;font:400 13.5px/1.4 system-ui,sans-serif;color:#fff6e6';
  frame.innerHTML = `<svg width="100%" height="100%" style="position:absolute;inset:0" aria-hidden="true"><g stroke="#fff6e6" stroke-opacity=".28" stroke-width="1"><line x1="33.33%" x2="33.33%" y1="0" y2="100%"/><line x1="66.67%" x2="66.67%" y1="0" y2="100%"/><line y1="33.33%" y2="33.33%" x1="0" x2="100%"/><line y1="66.67%" y2="66.67%" x1="0" x2="100%"/></g></svg>
    <div data-tip style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);padding:8px 16px;border-radius:10px;background:rgba(13,22,38,.8);max-width:92vw;text-align:center;box-sizing:border-box">Click or P: take the photo &nbsp;&nbsp; Drag: look &nbsp;&nbsp; WASD, Space, X: move &nbsp;&nbsp; Wheel: zoom &nbsp;&nbsp; Esc: back</div>
    <div data-flash style="position:absolute;inset:0;background:#fff;opacity:0"></div>`;
  document.body.append(frame); const tip = frame.querySelector('[data-tip]'), flash = frame.querySelector('[data-flash]'), help = tip.innerHTML; let tipT = 0;
  const say = text => { tip.textContent = text; clearTimeout(tipT); tipT = setTimeout(() => { tip.innerHTML = help; }, 2600); };

  function shoot() {
    say('Saving the photo…'); ctx.render(); const name = `letz-roll-${(place() || 'luxembourg').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase()}-${++n}.png`; // drawn and read in the same task, so the buffer is still valid
    cv.toBlob(blob => { if (!blob) { say('The photo could not be saved. Press P to try again.'); return; } const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); say(`Saved ${name}`); ctx.events.emit('photo', { name, bytes: blob.size }); }, 'image/png');
    ctx.events.emit('sound', { name: 'click' }); flashAt = performance.now();
  }
  function enter() {
    if (on || ctx.state.paused) return; on = true; ctx.state.paused = true; keys.clear(); ctx.input.keys.clear(); dx = dy = wheel = 0; down = null; uiWas = ctx.ui.style.display; ctx.ui.style.display = 'none'; frame.style.display = 'block'; prev = performance.now(); raf = requestAnimationFrame(tick);
  }
  function exit() {
    if (!on) return; on = false; cancelAnimationFrame(raf); ctx.state.paused = false; ctx.ui.style.display = uiWas; frame.style.display = 'none'; ctx.input.keys.clear(); ctx.input.pressed.clear(); ctx.input.mouse.dx = ctx.input.mouse.dy = ctx.input.mouse.wheel = 0; ctx.input.mouse.down = false; onExit();
  }
  function tick(now) {
    if (!on) return; raf = requestAnimationFrame(tick); const dt = Math.min(.05, Math.max(.001, (now - prev) / 1000)); prev = now;
    const p = getPose(); if (wheel) p.fovT = Math.min(95, Math.max(14, p.fovT * Math.pow(1.09, wheel))); look(dx * p.fov / 62, dy * p.fov / 62); dx = dy = wheel = 0; fly(dt, keys);
    flash.style.opacity = String(Math.max(0, .75 - (now - flashAt) / 380));
  }
  // Capture listeners run before the game's own, so nothing else reacts while the shutter is open.
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName);
  addEventListener('keydown', e => {
    if (!on || typing(e)) return; e.stopImmediatePropagation(); if (!/^F\d+$/.test(e.code) && !e.metaKey) e.preventDefault(); keys.add(e.code); if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Enter') shoot(); else if (e.code === 'Escape' || e.code === 'KeyF') exit();
  }, true);
  addEventListener('keyup', e => keys.delete(e.code), true); addEventListener('blur', () => keys.clear());
  addEventListener('pointerdown', e => { if (!on) return; e.stopImmediatePropagation(); down = e.button; moved = 0; }, true);
  addEventListener('pointermove', e => { if (!on) return; e.stopImmediatePropagation(); if (down === null && !document.pointerLockElement) return; dx += e.movementX; dy += e.movementY; moved += Math.abs(e.movementX) + Math.abs(e.movementY); }, true);
  addEventListener('pointerup', e => { if (!on || down === null) return; const b = down; down = null; if (b === 0 && moved < 6) shoot(); }, true);
  addEventListener('wheel', e => { if (!on) return; e.stopImmediatePropagation(); e.preventDefault(); wheel += Math.sign(e.deltaY); }, { capture: true, passive: false });
  return { enter, exit, shoot, get on() { return on; } };
}
