// Is the game really playable without a network, and does a page survive a release? Own little server, so it can vanish.
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const S = '/tmp/claude-0/s/224672341339/scratchpad/lead/'; const A = S + 'site', B = S + 'siteB'; let root = A;
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.json': 'application/json' };
const seen = []; const socks = new Set(); let srv;
const up = () => new Promise((r) => { srv = http.createServer((q, a) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = path.join(root, u === '/' ? 'index.html' : u); seen.push(u); if (!f.startsWith(root) || !fs.existsSync(f)) { a.writeHead(404, { 'content-type': 'text/html' }); return a.end('no'); } a.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }); fs.createReadStream(f).pipe(a); }); srv.on('connection', (s) => { socks.add(s); s.on('close', () => socks.delete(s)); }); srv.listen(5290, r); });
const down = () => new Promise((r) => { srv.close(() => r()); for (const s of socks) s.destroy(); });
(async () => {
  await up(); const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (q) => { const c = await b.newContext({ viewport: { width: 960, height: 540 } }); const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push('PAGE ' + e.message.slice(0, 200))); p.on('requestfailed', (r) => p.errs.push('FAILED ' + r.url().slice(0, 120))); p.on('response', (r) => r.status() >= 400 && p.errs.push(r.status() + ' ' + r.url()));
    await p.addInitScript((q) => { if (!localStorage.getItem('market-power-settings-v1')) localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: q, autoQuality: false, sound: false, tips: false, coach: false, mouseLook: false })); }, q); return p; };
  if (process.argv[2] !== 'release') {
    const p = await open('medium'); await p.goto('http://localhost:5290/');
    await p.waitForFunction(() => document.documentElement.dataset.offline, null, { timeout: 90000 }).catch(() => console.log('never warmed'));
    console.log('kept for later:', await p.evaluate(() => document.documentElement.dataset.offline), sec(), 'files asked', seen.length);
    const kb = await p.evaluate(async () => { const e = await navigator.storage.estimate(); return Math.round(e.usage / 1024); }); console.log('storage', kb, 'KB');
    await down(); p.errs.length = 0; const n = seen.length;
    await p.reload({ timeout: 60000 }).catch((e) => console.log('reload', e.message.split('\n')[0]));
    await p.waitForFunction(() => window.marketPower?.store, null, { timeout: 60000 }); console.log('title without network', sec());
    await p.evaluate(() => window.marketPower.store.getState().newGame({ seats: ['rocket', 'diamond', 'bars', 'piggy'].map((token, i) => ({ name: 'ABCD'[i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i ? 'ada' : null })), maxRounds: 8, simple: true, perks: true, dynamic: true, seed: 11, tips: false }));
    await p.waitForFunction(() => window.__mpSeats?.every((s) => !s.actor || (s.actor.rig.model && s.born > 0.6)), null, { timeout: 60000 }).catch(() => console.log('bodies did not arrive'));
    await p.waitForTimeout(2500); await p.screenshot({ path: S + 'pics/offline.png' }); console.log('game without network', sec(), 'asked the server', seen.length - n, 'times; page errors', JSON.stringify([...new Set(p.errs)].slice(0, 6)));
    await p.context().close();
  } else {
    // A page from before the release opens a screen whose code is gone from the server.
    const p = await open('low'); await p.goto('http://localhost:5290/'); await p.waitForFunction(() => window.marketPower?.store, null, { timeout: 60000 });
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 20000 }).catch(() => console.log('no worker yet'));
    const first = await p.evaluate(() => document.querySelector('script[type=module]').src); root = B; console.log('released', sec());
    await p.evaluate(() => window.marketPower.store.getState().goto('wardrobe')); await p.waitForTimeout(6000);
    const now = await p.evaluate(() => [document.querySelector('script[type=module]').src, window.marketPower.store.getState().screen]); console.log('was', first, '\nnow', now.join(' '), sec());
    await p.screenshot({ path: S + 'pics/release.png' }); console.log('errors', JSON.stringify([...new Set(p.errs)].slice(0, 6))); await p.context().close();
  }
  await b.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
