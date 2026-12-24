// Tiny DOM helper, inline icons, and the wordmark drawn like bicycle tubing.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v === undefined || v === null || v === false) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
  e.append(...kids.flat(9).filter(k => k !== null && k !== undefined && k !== false)); return e;
}
/** Sets text only when it changed. */
export const put = (e, s) => { if (e.lrText !== s) { e.lrText = s; e.textContent = s; } };
export const flag = (e, c, on) => { const k = 'lr_' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } };
const I = {
  clear: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  night: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.500a8 8 0 1 0 10 10Z"/>',
  cloudy: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 10.500 3.800 3.800 0 0 0 7 18Z"/>',
  rain: '<path d="M7 14h10a3.700 3.700 0 0 0 .5-7.400A5.500 5.500 0 0 0 7 7a3.500 3.500 0 0 0 0 7ZM8.500 17l-1 3M12.500 17l-1 3M16.500 17l-1 3"/>',
  snow: '<path d="M12 2.500v19M3.800 7.200l16.400 9.600M20.200 7.200 3.800 16.800M9.500 4 12 6.200 14.500 4M9.500 20l2.500-2.200 2.500 2.200"/>',
  fog: '<path d="M4 8h13M7 12h13M4 16h11M9 20h9"/>',
  lion: '<path d="M7.500 8.500C5 7 5.500 3.500 8.500 4c1-1.300 6-1.300 7 0 3-.5 3.500 3 1 4.500M7.500 8.500C4 10 3 14 5 17c1.500 2.500 4 4 7 4s5.500-1.500 7-4c2-3 1-7-2.500-8.500M9 11.500v.6M15 11.500v.6M10.300 15h3.400L12 16.600ZM12 16.600v1.200"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', bell: '<path d="M6 16a6 6 0 0 1 12 0ZM4 16h16M12 10V7M10 19h4"/>', map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2ZM9 4v14M15 6v14"/>', brake: '<circle cx="12" cy="12" r="8"/><path d="M9 9l6 6M15 9l-6 6"/>', up: '<path d="M12 20V5M6 11l6-6 6 6"/>', down: '<path d="M12 4v15M6 13l6 6 6-6"/>', wing: '<path d="M3 13c5 0 7-2 9-6 2 4 4 6 9 6-4 1-6 2-9 5-3-3-5-4-9-5Z"/>', hop: '<path d="M4 18c2-9 12-9 14-1M18 17l-4-1M18 17l1-4M4 21h16"/>',
  flag: '<path d="M6 21V4h11l-2.500 4L17 12H6"/>', card: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M12 6v12M15 10h3M15 13h3"/>', letter: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M3 7l9 7 9-7"/>', bag: '<path d="M5 9h14l-1 11H6ZM9 9V7a3 3 0 0 1 6 0v2"/>', tick: '<path d="M5 13l4 4L19 7"/>', bike: '<circle cx="6" cy="16" r="4"/><circle cx="18" cy="16" r="4"/><path d="M6 16l4-8h5l3 8M10 8l4 8H6M13 8V6h3"/>', eye: '<path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0Z"/><circle cx="12" cy="12" r="3"/>', dot: '<circle cx="12" cy="12" r="5"/>', pin: '<path d="M12 21c-5-6-7-8-7-11.500a7 7 0 0 1 14 0C19 13 17 15 12 21Z"/><circle cx="12" cy="9.500" r="2.500"/>',
};
/** Known icon name → line icon. Anything that is not a plain word (an emoji) is shown as it is. */
export const icon = (n, cls = 'lr-i') => n && !/^[\w-]+$/.test(n) ? h('span', { cls: cls + ' lr-emo', 'aria-hidden': 'true' }, n) : h('span', { cls, 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${I[n] ?? I[{ food: 'bag', violin: 'bag', book: 'bag', bottle: 'bag', rock: 'bag', glasses: 'bag', quest: 'flag', dock: 'bike' }[n]] ?? I.dot}</svg>` });

const wheel = (x, y, r, n, w) => { let s = ''; for (let i = 0; i < n; i++) { const a = i * Math.PI / n + .3; s += `M${(-r * Math.cos(a)).toFixed(1)} ${(-r * Math.sin(a)).toFixed(1)}L${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`; } return `<g transform="translate(${x} ${y})"><g class="lr-roll"><circle r="${r}" stroke-width="${w}"/><path d="${s}" stroke-width="${Math.max(1, w * .22).toFixed(1)}"/><circle r="${(w * .55).toFixed(1)}" class="hub"/></g></g>`; };
/** "Lëtz Roll" as frame tubing: the two dots of the ë and the o are the wheels. */
export const wordmark = () => h('h1', { cls: 'lr-mark', 'aria-label': 'Lëtz Roll', html: `<svg viewBox="6 0 486 134" aria-hidden="true"><g class="tube"><path d="M12 18V118H58"/><path d="M73 88H131A30 30 0 1 0 122 109"/><path d="M160 32V101Q160 118 177 118H184M145 60H183"/><path d="M200 60H244L199 118H246"/><g transform="translate(20)"><path d="M286 118V18H315A28 28 0 0 1 315 74H286M314 74L346 118"/><path d="M432 18V118M458 18V118"/></g></g><g class="whl">${wheel(86, 35, 11, 3, 4.5)}${wheel(118, 35, 11, 3, 4.5)}${wheel(408, 87, 29, 7, 9)}</g></svg>` });
