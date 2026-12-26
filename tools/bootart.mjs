// Draws the loading-screen scene (Pont Adolphe over the Pétrusse valley at blue hour) and writes it into index.html
// between the <!--scene--> markers. Run: node tools/bootart.mjs
// Scene units: 1600 x 800, x to the right, y down. The bridge deck and both plateaus sit at y = 470.
import fs from 'node:fs';

let seed = 20261226;
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + (b - a) * rnd(), I = (a, b) => Math.floor(R(a, b + 1)), n = v => +v.toFixed(1);
const svg = (cls, body) => `<svg class="l ${cls}" viewBox="0 0 1600 800" aria-hidden="true">${body}</svg>`;
const DECK = 470;

// ---- far: ridge, valley haze, the old viaduct seen through the arch
let ridge = `M-700 480V452`;
for (let x = -700; x <= 2300; x += 46) ridge += `L${x} ${n(DECK - 14 - R(0, 12) - 10 * Math.sin(x / 260))}`;
ridge += 'V480Z';
let viaduct = 'M430 578H1170V730H430Z';
for (let x = 446; x < 1150; x += 58) viaduct += `M${x} 730V${622}A21 21 0 0 1 ${x + 42} 622V730Z`;
let floor = 'M-700 800V742';
for (let x = -700; x <= 2300; x += 30) floor += `L${x} ${n(742 - R(0, 16))}`;
floor += 'V800Z';
const far = svg('far',
  `<defs><linearGradient id="hz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b98494"/><stop offset=".3" stop-color="#5f5c95"/><stop offset=".72" stop-color="#243a6e"/><stop offset="1" stop-color="#101c3a"/></linearGradient></defs>` +
  `<path fill="#484682" d="${ridge}"/><rect x="-700" y="${DECK}" width="3000" height="330" fill="url(#hz)"/>` +
  `<path fill="#3a4585" fill-rule="evenodd" opacity=".8" d="${viaduct}"/><path fill="#15254a" d="${floor}"/>`);

// ---- Kirchberg: three towers on the far plateau
const kirch = svg('kirch rise',
  `<path fill="#3d4280" d="M688 ${DECK}V398H702V${DECK}ZM716 ${DECK}V372H733V${DECK}ZM748 ${DECK}V392H762V${DECK}ZM772 ${DECK}V436H846V${DECK}Z"/>` +
  `<path stroke="#ffd58a" stroke-width="1.2" opacity=".6" stroke-dasharray="2 3" d="M691 408H700M691 420H700M691 436H700M719 384H731M719 396H731M719 412H731M719 428H731M719 444H731M751 404H760M751 420H760M751 440H760M778 446H842"/>`);

// ---- town: two rows of houses on each plateau
const back = { body: '', snow: '' }, front = { body: '', snow: '' }, dark = [], lit = [[], [], [], []];
function houses(x0, x1, hmin, hmax, o, windows) {
  for (let x = x0; x < x1;) {
    const w = I(24, 50), h = I(hmin, hmax), top = DECK - h, k = rnd(); let roof = 0;
    if (k < .48) { roof = I(12, 24); o.body += `M${x} ${DECK}V${top}L${x + w / 2} ${top - roof}L${x + w} ${top}V${DECK}Z`; o.snow += `M${x + 1} ${top}L${x + w / 2} ${top - roof}L${x + w - 1} ${top}`; }
    else if (k < .86) {
      roof = I(11, 18); o.body += `M${x} ${DECK}V${top}L${x + 5} ${top - roof}H${x + w - 5}L${x + w} ${top}V${DECK}Z`; o.snow += `M${x + 5} ${top - roof}H${x + w - 5}`;
      for (let d = x + 9; d < x + w - 12; d += 12) { o.body += `M${d} ${top - 2}V${top - roof + 4}L${d + 3.5} ${top - roof}L${d + 7} ${top - roof + 4}V${top - 2}Z`; if (windows && rnd() < .3) lit[I(0, 3)].push(`M${d + 2} ${top - roof + 5}h3v5h-3z`); }
    } else { o.body += `M${x} ${DECK}V${top}H${x + w}V${DECK}Z`; o.snow += `M${x} ${top}H${x + w}`; }
    if (rnd() < .65) { const c = x + I(4, w - 10), y = top - roof * .45; o.body += `M${c} ${n(y + 6)}V${n(y - 9)}H${c + 5}V${n(y + 6)}Z`; }
    if (windows) {
      const cols = Math.floor((w - 7) / 9), rows = Math.floor((h - 6) / 13), ox = x + (w - (cols * 9 - 4)) / 2;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const d = `M${n(ox + c * 9)} ${top + 6 + r * 13}h5v8h-5z`, q = rnd(); if (q < .34) lit[I(0, 3)].push(d); else if (q < .8) dark.push(d); }
    }
    x += w + (rnd() < .1 ? I(4, 12) : 0);
  }
}
houses(-640, 336, 62, 112, back, false); houses(1232, 2240, 62, 112, back, false);
houses(-640, 110, 34, 70, front, true); houses(1238, 2240, 34, 70, front, true);
const town = svg('town rise',
  `<path fill="#27325f" d="${back.body}"/><path fill="none" stroke="#aebbdc" stroke-width="1.4" opacity=".4" d="${back.snow}"/>` +
  `<path fill="#141f3c" d="${front.body}"/><path fill="none" stroke="#cfdcf2" stroke-width="1.5" opacity=".55" stroke-linejoin="round" d="${front.snow}"/><path fill="#22315a" d="${dark.join('')}"/>`);
const windows = [0, 1].map(i => svg(`lit lit${i + 1}`, `<path fill="#ffcf7a" d="${lit[i * 2].join('')}"/><path fill="${i ? '#ffe6b0' : '#ff9d5c'}" d="${lit[i * 2 + 1].join('')}"/>`));

// ---- landmarks: the cathedral, the Gëlle Fra, the Spuerkeess tower
const spire = (x, w, y0, y1) => `M${x} ${DECK}V${y0}L${x + w / 2 - .6} ${y1}H${x + w / 2 + .6}L${x + w} ${y0}V${DECK}Z`;
const marks = svg('marks rise',
  `<path fill="#0f1a35" d="M44 ${DECK}V414L98 388L152 414V${DECK}Z${spire(50, 14, 352, 268)}${spire(82, 14, 352, 262)}${spire(128, 10, 378, 304)}M46 352h22v-6h-22zM78 352h22v-6h-22z` +
  `M341 ${DECK}V462H351V${DECK}ZM343 462L345 394H347L349 462Z` +
  `M1238 ${DECK}V418L1246 398H1326L1334 418V${DECK}ZM1258 420V346H1286V420ZM1254 346H1290V340H1254ZM1258 340Q1258 318 1272 312Q1286 318 1286 340ZM1269 313V300H1275V313ZM1271.200 300L1272 282L1272.800 300Z"/>` +
  `<path fill="none" stroke="#cfdcf2" stroke-width="1.5" opacity=".5" d="M44 414L98 388L152 414M1246 398H1326M1258 340Q1258 318 1272 312Q1286 318 1286 340"/>` +
  `<g fill="#f6c458"><path d="M344.200 394L346 380L347.800 394Z"/><circle cx="346" cy="378.500" r="1.700"/><circle cx="346" cy="373.500" r="2.300" fill="none" stroke="#f6c458" stroke-width="1"/><circle cx="1272" cy="360" r="5"/><circle cx="98" cy="428" r="5"/></g>` +
  `<path fill="#0f1a35" d="M1271.400 356h1.200v4.600h3v1.200h-4.200z"/><path fill="#ffcf7a" opacity=".85" d="M55 372h3v14h-3zM87 372h3v14h-3zM62 436h4v18h-4zM76 436h4v18h-4zM116 436h4v18h-4zM130 436h4v18h-4zM1250 430h5v9h-5zM1296 430h5v9h-5zM1310 430h5v9h-5zM1296 448h5v9h-5zM1310 448h5v9h-5z"/>`);

// ---- the Riserad and the market lights
let rim = '', cabins = '';
for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, c = Math.cos(a), s = Math.sin(a); rim += `M0 0L${n(c * 74)} ${n(s * 74)}`; cabins += `<circle cx="${n(c * 78)}" cy="${n(s * 78)}" r="4.200" fill="${['#ffd27d', '#ff5a66', '#f3f6fa', '#62c8f2'][i % 4]}"/>`; }
const wheel = `<div class="fairbox"><svg class="l stand" viewBox="0 0 1600 800" aria-hidden="true"><path fill="none" stroke="#8fa3cf" stroke-width="3" stroke-linecap="round" d="M250 382L222 ${DECK}M250 382L278 ${DECK}"/><path fill="none" stroke="#ffd27d" stroke-width="2.600" stroke-linecap="round" stroke-dasharray="0 9" d="M150 452Q185 466 222 452Q250 466 278 452Q310 466 341 452"/><path fill="#1b2748" d="M160 ${DECK}V458L172 451L184 458V${DECK}ZM192 ${DECK}V458L204 451L216 458V${DECK}ZM284 ${DECK}V458L296 451L308 458V${DECK}ZM314 ${DECK}V458L326 451L338 458V${DECK}Z"/><path fill="#ffb95e" d="M163 461h18v7h-18zM195 461h18v7h-18zM287 461h18v7h-18zM317 461h18v7h-18z"/></svg>` +
  `<svg class="riserad" viewBox="-90 -90 180 180" aria-hidden="true"><g fill="none" stroke="#ffd27d"><circle r="74" stroke-width="2.200"/><circle r="60" stroke-width="1" opacity=".6"/><path stroke-width="1" opacity=".55" d="${rim}"/></g>${cabins}<circle r="7" fill="#ffd27d"/></svg></div>`;

// ---- fireworks, in the colours of the flag
const burst = (cls, color, x, y, size) => { let d = ''; for (const [r0, r1, m] of [[22, 34, 10], [40, 58, 16], [62, 78, 22]]) for (let i = 0; i < m; i++) { const a = (i + (r0 > 30 ? .5 : 0)) * 2 * Math.PI / m, c = Math.cos(a), s = Math.sin(a); d += `M${n(c * r0)} ${n(s * r0)}L${n(c * r1)} ${n(s * r1)}`; } return `<svg class="fw ${cls}" style="left:${n((x - size / 2) / 16)}%;top:${n((y - size / 2) / 8)}%;width:${n(size / 16)}%" viewBox="-82 -82 164 164" aria-hidden="true"><path fill="none" stroke="${color}" stroke-width="2.600" stroke-linecap="round" d="${d}"/><circle r="5" fill="${color}"/></svg>`; };
const fireworks = burst('f1', '#ff5a66', 560, 300, 190) + burst('f2', '#f3f6fa', 905, 300, 190) + burst('f3', '#62c8f2', 1090, 318, 180) + burst('f4 late', '#ffd27d', 330, 214, 170) + burst('f5 late', '#ff5a66', 1330, 226, 200) + burst('f6 late', '#62c8f2', 150, 236, 150);

// ---- Pont Adolphe
const hole = (x0, x1, yb0, yb1, flip) => `M${x0} ${yb0}V511A11 11 0 0 ${flip ? 0 : 1} ${x1} 511V${yb1}Z`;
let holes = '';
for (const [a, b, ya, yb] of [[601, 623, 609, 573], [637, 659, 557, 538], [673, 695, 528, 516]]) holes += hole(a, b, ya, yb) + hole(1600 - a, 1600 - b, ya, yb, true);
const span = `M360 ${DECK}H1240V800H360ZM585 800V700A215 188 0 0 1 1015 700V800ZM420 800V606A60 66 0 0 1 540 606V800ZM1060 800V606A60 66 0 0 1 1180 606V800Z${holes}`;
let posts = ''; for (let x = 420; x < 1200; x += 40) posts += `M${x} ${DECK}V${DECK - 21}M${x - 3.5} ${DECK - 22}H${x + 3.5}`;
const arcs = 'M585 700A215 188 0 0 1 1015 700M420 606A60 66 0 0 1 540 606M1060 606A60 66 0 0 1 1180 606';
const bridge = svg('bridge',
  `<defs><linearGradient id="st" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18284a"/><stop offset="1" stop-color="#0a1326"/></linearGradient><linearGradient id="fl" gradientUnits="userSpaceOnUse" x1="0" y1="800" x2="0" y2="${DECK}"><stop offset="0" stop-color="#ffb65c" stop-opacity=".78"/><stop offset=".45" stop-color="#ff9d5c" stop-opacity=".3"/><stop offset="1" stop-color="#ff9d5c" stop-opacity="0"/></linearGradient></defs>` +
  `<path fill="url(#st)" fill-rule="evenodd" d="${span}"/><path fill="#22365f" d="M360 ${DECK + 16}H1240V${DECK + 20}H360ZM575 694H595V702H575ZM1005 694H1025V702H1005ZM410 600H430V607H410ZM530 600H550V607H530ZM1050 600H1070V607H1050ZM1170 600H1190V607H1170Z"/>` +
  `<path fill="none" stroke="#2c436f" stroke-width="3" d="${arcs}"/><path fill="none" stroke="#51648f" stroke-width="1.600" stroke-linecap="round" d="${posts}"/><path stroke="#d5e1f4" stroke-width="1.600" opacity=".6" d="M360 ${DECK}H1240"/>`);
const flood = svg('flood', `<path fill="url(#fl)" fill-rule="evenodd" d="${span}"/><path fill="none" stroke="#ffc978" stroke-width="3.500" opacity=".8" d="${arcs}"/>`);

// ---- the plateaus and their cliffs
const cliff = [[392, 470], [397, 498], [409, 512], [413, 548], [428, 566], [432, 604], [452, 628], [462, 668], [490, 694], [506, 736], [540, 762], [566, 800]];
const side = m => `M${m(-700)} ${DECK}` + cliff.map(([x, y]) => `L${m(x)} ${y}`).join('') + `H${m(-700)}Z`;
const L = x => x, Rm = x => 1600 - x;
const strata = m => [[300, 520, 404, 520], [250, 562, 418, 560], [180, 610, 436, 612], [260, 660, 460, 662], [120, 700, 488, 702], [330, 744, 520, 746]].map(([a, y0, b, y1]) => `M${m(a)} ${y0}L${m(b)} ${y1}`).join('');
const walls = m => { let d = ''; for (let x = -640; x < 380; x += 38) d += `M${m(x)} ${DECK + 5}V${DECK + 26}`; return d + `M${m(-700)} ${DECK + 26}H${m(396)}`; };
const land = svg('land',
  `<defs><linearGradient id="ld" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#15223f"/><stop offset=".5" stop-color="#0b1427"/><stop offset="1" stop-color="#060b17"/></linearGradient></defs><path fill="url(#ld)" d="${side(L)}${side(Rm)}"/><path fill="none" stroke="#182847" stroke-width="2" d="${strata(L)}${strata(Rm)}${walls(L)}${walls(Rm)}"/>` +
  `<path stroke="#d5e1f4" stroke-width="2" opacity=".55" d="M-700 ${DECK}H392M1208 ${DECK}H2300"/>`);

// ---- firs in the foreground
function fir(x, base, h, w) {
  const tiers = Math.max(4, Math.round(h / 36)), right = []; let snow = '';
  for (let i = 1; i <= tiers; i++) { const y = base - h + (h - 16) * i / tiers, half = w / 2 * (i / tiers) ** .85; right.push([half, y]); if (i < tiers) right.push([half * .5, y - 5]); snow += `M${n(x - half * .86)} ${n(y - 5)}L${n(x - half * .3)} ${n(y - (h / tiers) * .62)}M${n(x + half * .86)} ${n(y - 5)}L${n(x + half * .3)} ${n(y - (h / tiers) * .62)}`; }
  return { body: `M${x} ${base - h}` + right.map(([a, y]) => `L${n(x + a)} ${n(y)}`).join('') + `L${x + 5} ${base - 16}V${base}H${x - 5}V${base - 16}` + right.reverse().map(([a, y]) => `L${n(x - a)} ${n(y)}`).join('') + 'Z', snow };
}
const firs = list => { let b = '', s = ''; for (const a of list) { const t = fir(...a); b += t.body; s += t.snow; } return `<path fill="#050a15" d="${b}"/><path fill="none" stroke="#b7c8e6" stroke-width="2.400" stroke-linecap="round" opacity=".42" d="${s}"/>`; };
const foot = svg('foot rise', firs([[300, 812, 96, 60], [352, 818, 132, 78], [420, 822, 104, 64], [488, 826, 150, 86], [548, 830, 92, 58], [1300, 812, 96, 60], [1248, 818, 132, 78], [1180, 822, 104, 64], [1112, 826, 150, 86], [1052, 830, 92, 58]]).replace('#050a15', '#111f3d'));
const firsL = svg('firs fl rise', firs([[-150, 830, 430, 220], [-10, 840, 330, 180], [96, 850, 250, 140], [190, 846, 170, 100], [268, 840, 118, 72]]));
const firsR = svg('firs fr rise', firs([[1750, 830, 430, 220], [1612, 840, 340, 184], [1504, 850, 244, 138], [1412, 846, 176, 102], [1336, 840, 112, 70]]));

// ---- the rider, the tram, stars and snow
const hub = (cx, cy, r, sw, spokes) => `<svg class="spin" viewBox="${-r - sw} ${-r - sw} ${2 * (r + sw)} ${2 * (r + sw)}" aria-hidden="true"><circle r="${r}" stroke-width="${sw}"/><path stroke-width="${n(sw * .45)}" d="${spokes}"/></svg>`;
const rider = `<div class="run"><div class="bike"><i class="beam"></i>${hub(0, 0, 13, 2, 'M-13 0H13M0 -13V13')}${hub(0, 0, 13, 2, 'M-13 0H13M0 -13V13')}<svg class="body" viewBox="0 0 74 62" aria-hidden="true"><path d="M15 45L25 27H49L36 45ZM25 27L36 45M58 45L48 22H54"/><path stroke="#ef4553" stroke-width="7" d="M26 21L37 8"/><path stroke-width="4" d="M37 10L49 21M27 23L38 30L36 43"/><circle cx="42" cy="3" r="4.500" fill="#f3f6fa" stroke="none"/></svg></div></div>`;
let panes = ''; for (let x = 8; x < 196; x += 23.5) panes += `M${n(x)} 5h19v8h-19z`;
const tram = `<svg class="tram" viewBox="0 0 210 24" aria-hidden="true"><path fill="#dfe7f3" d="M4 22V9Q4 1 14 1H196Q206 1 206 9V22Z"/><path fill="#ffd98f" d="${panes}"/><path fill="#62c8f2" d="M4 17H206V19H4Z"/><path fill="#0a1325" d="M22 22h20v2H22zM168 22h20v2h-20z"/></svg>`;
const dots = (count, size, alpha, y1) => Array.from({ length: count }, () => { const s = size(rnd()); return `radial-gradient(circle at ${n(R(0, 100))}% ${n(R(0, y1))}%,rgba(255,255,255,${alpha(rnd())}) 0 ${s}px,transparent ${n(s + 1)}px)`; }).join(',');
const stars = ['a', 'b', 'c'].map(k => `<i class="stars ${k}" style="background-image:${dots(24, q => n(.4 + q * .7), q => n(.4 + q * .55), 100)}"></i>`).join('');
const snow = [[320, 16, 1, .5, 's1'], [440, 12, 1.7, .72, 's2'], [600, 8, 2.8, .9, 's3']].map(([tile, count, r, a, k]) => `<i class="snow ${k}"><b style="background-image:${dots(count, () => r, () => a, 100)};background-size:${tile}px ${tile}px"></b></i>`).join('');

const scene = `<div class="stage"><i class="sky"></i>${stars}<i class="moon"></i><i class="shoot"></i>\n<div class="cam"><div class="g g1">${far}${kirch}<i class="beacon"></i></div>\n<div class="g g2">${town}${windows.join('')}${marks}${wheel}${fireworks}</div>\n<div class="g g3">${bridge}${flood}${land}${foot}<div class="deck">${tram}<div class="lamps"><i><b></b></i></div>${rider}</div><i class="fog fa"></i><i class="fog fb"></i></div>\n<div class="g g4">${firsL}${firsR}</div></div></div>\n${snow}`;
const file = new URL('../index.html', import.meta.url), html = fs.readFileSync(file, 'utf8'), a = html.indexOf('<!--scene-->'), b = html.indexOf('<!--/scene-->');
if (a < 0 || b < 0) throw new Error('index.html has no <!--scene--> markers');
fs.writeFileSync(file, html.slice(0, a + 12) + '\n' + scene + '\n' + html.slice(b));
console.log(`scene written: ${(scene.length / 1024).toFixed(1)} kB`);
