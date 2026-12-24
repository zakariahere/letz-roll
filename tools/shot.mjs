/* Screenshot + stats. node tools/shot.mjs out=shots/x.jpg view=corniche only=terrain,roads time=14 weather=snow q=medium mode=ride at=x,z eval="js" wait=1500 size=1280x720
   view is a name from src/core/views.js or x,y,z,yawDeg,pitchDeg (negative y = metres above ground). Several shots in one page load: views="a;b;c" -> out-0.jpg ...
   At most 3 browsers run at once on this machine; the script queues by itself. */
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const A = Object.fromEntries(process.argv.slice(2).map(s => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })), sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = path.join(os.tmpdir(), 'letzroll-slots'); fs.mkdirSync(dir, { recursive: true }); let slot;
const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
for (const t0 = Date.now(); !slot;) { for (let i = 0; i < 3 && !slot; i++) { const f = path.join(dir, 's' + i); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); slot = f; } catch { try { const p = +fs.readFileSync(f, 'utf8'); if (p && !alive(p)) fs.unlinkSync(f); } catch {} } } if (!slot) { if (Date.now() - t0 > 400000) { console.error('no free browser slot'); process.exit(2); } await sleep(700); } }
const free = () => { try { fs.unlinkSync(slot); } catch {} }; process.on('exit', free);
const [w, h] = (A.size ?? '1280x720').split('x').map(Number), out = A.out ?? 'shots/shot.jpg', views = A.views?.split(';');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); const logs = []; p.on('console', m => /error|warning/.test(m.type()) && logs.push(m.type() + ': ' + m.text().slice(0, 600))); p.on('pageerror', e => logs.push('pageerror: ' + e.message));
  const q = new URLSearchParams({ test: 1, q: A.q ?? 'medium' }); for (const k of ['only', 'skip', 'time', 'weather', 'mode', 'at']) if (A[k]) q.set(k, A[k]); q.set('view', views?.[0] ?? A.view ?? 'corniche');
  await p.goto(`${A.url ?? 'http://localhost:5199/'}?${q}`); await p.waitForFunction('window.__READY===true', null, { timeout: 150000, polling: 200 }).catch(() => logs.push('TIMEOUT waiting for __READY'));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (A.eval) console.log('eval:', JSON.stringify(await p.evaluate(A.eval).catch(e => 'EVAL FAILED ' + e.message)));
  for (const [i, v] of (views ?? [null]).entries()) { if (v) await p.evaluate(v => { const g = window.__game; g.setView(g.ctx.VIEWS[v] ?? v.split(',').map(Number)); }, v); await sleep(+(A.wait ?? 1200)); const f = views ? out.replace(/(\.\w+)$/, `-${i}$1`) : out; await p.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log('saved', f); }
  console.log(JSON.stringify(await p.evaluate(() => window.__game?.report()))); if (logs.length) console.log('LOGS\n' + [...new Set(logs)].slice(0, 15).join('\n'));
} finally { await b.close(); free(); }
