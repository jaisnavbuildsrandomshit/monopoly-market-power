// Screens of the menu. node ui.cjs prefix WxH quality steps...
const { chromium } = require('playwright');
const S = '/tmp/claude-0/s/224672341339/scratchpad/out/';
(async () => {
  const [prefix, size, quality, ...steps] = process.argv.slice(2);
  const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600 })).newPage();
  p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  p.on('console', (m) => m.type() === 'error' && console.log('CON', m.text().slice(0, 300)));
  await p.addInitScript((q) => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: q, autoQuality: false, speed: 1, sound: false })), quality);
  const t0 = Date.now();
  await p.goto(process.env.URL ?? 'http://localhost:5196/');
  await p.waitForTimeout(2500);
  let i = 0;
  const shot = async (n) => { await p.screenshot({ path: `${S}${prefix}-${i++}-${n}.png`, timeout: 120000 }); console.log(n, ((Date.now() - t0) / 1000).toFixed(0) + 's'); };
  await shot('start');
  for (const s of steps) {
    const [name, wait] = s.split('@');
    const el = name.startsWith('css:') ? p.locator(name.slice(4)).first() : p.getByRole('button', { name: new RegExp(name, 'i') }).first();
    await el.evaluate((e) => e.click()).catch((e) => console.log('no', name, e.message.slice(0, 100)));
    await p.waitForTimeout(+(wait ?? 3000));
    await shot(name.replace(/[^a-z0-9]+/gi, '_').slice(0, 20));
  }
  await b.close();
})();
