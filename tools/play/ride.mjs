/* Robot rider in the full game. It drives the bike through the real update path (input -> physics -> rig -> camera) and logs what goes wrong.
   node tools/play/ride.mjs [routes=0-5|name part] [ways=2] [out=shots/ride] [dt=0.0333] [json=file] [shots=1] [skip=mod,mod] [budget=300]
   Time is driven by window.__game.step, so a long ride takes seconds. Problems are reported with the coordinates of the RIDER. */
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const A = Object.fromEntries(process.argv.slice(2).map(s => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })), sleep = ms => new Promise(r => setTimeout(r, ms));
export const ROUTES = [
  ["Place d'Armes - Corniche - Grund", [-985, 520], [-583, 580], [-654, 743], [-395, 800]],
  ['Grund - Clausen', [-395, 800], [-38, 449], [112, 285]],
  ['Clausen - Kirchberg', [112, 285], [560, -760]],
  ['Red Bridge', [-980, -170], [-812, -200], [-560, -260]],
  ['Pont Adolphe', [-1080, 720], [-1240, 960]],
  ['Viaduc', [-700, 900], [-686, 1300]],
  ['Petrusse park paths', [-1330, 960], [-1000, 1020], [-740, 1000], [-560, 930]],
  ['Gare', [-690, 1400], [-740, 1800], [-464, 1715]],
  ['Limpertsberg', [-1267, -283], [-1700, -200], [-1500, -500]],
  ['Pfaffenthal', [-772, 222], [-713, 49], [-640, 129], [-825, -583]],
  ['Bock and Neumunster', [-650, 480], [-440, 440], [-405, 540], [-395, 800]],
  ['Old town narrow lanes', [-820, 520], [-760, 470], [-700, 560], [-740, 640], [-860, 690]],
  ['Rham plateau', [-395, 800], [-376, 640], [-175, 725]],
  ['City park', [-1480, 108], [-1404, 772]],
  ['Hollerich to Gare', [-1700, 1650], [-740, 1800]],
  ['Neudorf', [112, 285], [900, 200]],
  ['Kirchberg offices', [560, -760], [800, -1035], [1706, -1368]],
  ['Grand-Rue shops', [-1100, 470], [-860, 470], [-900, 620]],
  ['Muhlenbach', [-825, -583], [-764, -608], [-1200, -900]],
];

if (import.meta.url === new URL('file:///' + path.resolve(process.argv[1]).replaceAll('\\', '/')).href) {
  const dir = path.join(os.tmpdir(), 'letzroll-slots'); fs.mkdirSync(dir, { recursive: true }); let slot; const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
  for (const t0 = Date.now(); !slot;) { for (let i = 0; i < 3 && !slot; i++) { const f = path.join(dir, 's' + i); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); slot = f; } catch { try { const p = +fs.readFileSync(f, 'utf8'); if (p && !alive(p)) fs.unlinkSync(f); } catch {} } } if (!slot) { if (Date.now() - t0 > 400000) { console.error('no free browser slot'); process.exit(2); } await sleep(700); } }
  const free = () => { try { fs.unlinkSync(slot); } catch {} }; process.on('exit', free);
  const out = A.out ?? 'shots/ride'; fs.mkdirSync(out, { recursive: true });
  const pick = !A.routes ? ROUTES : /^[\d,-]+$/.test(A.routes) ? A.routes.split(',').flatMap(r => { const [a, b = a] = r.split('-').map(Number); return ROUTES.slice(a, b + 1); }) : ROUTES.filter(r => r[0].toLowerCase().includes(A.routes.toLowerCase()));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), all = [];
  try {
    const p = await b.newPage({ viewport: { width: 960, height: 540 } }), logs = new Set(); p.on('console', m => m.type() === 'error' && logs.add(m.text().slice(0, 300))); p.on('pageerror', e => logs.add(e.message));
    // modules free their vertex arrays after upload; the visual checks need them, so keep them in this page only
    await p.route('**/src/main.js*', async r => { const a = await r.fetch(), t = await a.text(); await r.fulfill({ response: a, body: t.replace(/(import [^\n]*three[^\n]*\n)/, '$1;THREE.BufferAttribute.prototype.onUpload = function () { return this; };\n') }); });
    const q = new URLSearchParams({ test: 1, q: A.q ?? 'medium', mode: 'ride', at: '-985,520', time: A.time ?? '13' }); if (A.skip) q.set('skip', A.skip); if (A.only) q.set('only', A.only);
    await p.goto('http://localhost:5199/?' + q); await p.waitForFunction('window.__READY===true', null, { timeout: 150000, polling: 200 });
    await p.addScriptTag({ type: 'module', content: `import { createWatch } from '/tools/play/watch.js'; import { createRobot } from '/src/modules/bike/robot.js'; window.__watch = createWatch(window.__game, createRobot);` }); await p.waitForFunction('!!window.__watch');
    if (A.audit) { const l = await p.evaluate(() => __watch.audit()); console.log('steps in ways', l.filter(o => o.step > .8).length, 'blocked', l.filter(o => o.blocked).length); if (A.json) fs.writeFileSync(A.json, JSON.stringify(l, null, 1)); for (const o of l.filter(o => /primary|secondary|tertiary|residential|living|unclass/.test(o.k) || o.blocked).slice(0, 50)) console.log(JSON.stringify(o)); }
    const t0 = Date.now(); let n = 0;
    const jobs = A.audit ? [] : pick.flatMap(r => +(A.ways ?? 2) === 1 ? [r] : [r, [r[0] + ' (back)', ...r.slice(1).reverse()]]); if (A.stairs) jobs.push(...await p.evaluate(k => __watch.stairs(k), +A.stairs)); if (A.squares) jobs.push(...await p.evaluate(() => __watch.squares()));
    for (const r of jobs) {
      if (Date.now() - t0 > (A.budget ?? 300) * 1000) { console.log('out of time before', r[0]); break; }
      const ok = await p.evaluate(r => __watch.begin(r), r); if (!ok) { console.log(r[0], 'NO ROUTE'); continue; } let res;
      while (!(res = await p.evaluate(dt => __watch.run(dt, 1500), +(A.dt ?? 1 / 30))).end) if (res.shot && A.shots) { await p.evaluate(() => __watch.show(true)); await sleep(350); const f = `${out}/${String(n++).padStart(2, '0')}-${res.shot.type}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 78 }); await p.evaluate(() => __watch.show(false)); console.log('  shot', f, JSON.stringify(res.shot)); }
      all.push(res); const { issues, ...rest } = res; console.log(JSON.stringify(rest)); for (const i of issues) console.log('   ', JSON.stringify(i));
    }
    if (A.json) fs.writeFileSync(A.json, JSON.stringify(all, null, 1)); console.log('wall seconds', Math.round((Date.now() - t0) / 1000), 'errors', [...logs], JSON.stringify((await p.evaluate(() => __game.report())).cost));
  } finally { await b.close(); free(); }
}
