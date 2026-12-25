// node people.cjs out.png "who=..&clip=.."  [more pairs…] : contact sheets from the game's own runtime, several pages at once
// (needs the dev server: npm run dev)
const { chromium } = require('playwright');
(async () => {
  const a = process.argv.slice(2);
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(Array.from({ length: a.length / 2 }, (_, i) => i).map(async (i) => {
    const p = await b.newPage({ viewport: { width: 1800, height: 1100 } });
    const log = [];
    p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && log.push(m.text().slice(0, 700)));
    p.on('pageerror', (e) => log.push('PAGE ' + e.message.slice(0, 400)));
    await p.goto('http://localhost:5251/people.html?' + a[i * 2 + 1], { waitUntil: 'commit', timeout: 120000 });
    await p.waitForFunction(() => document.body.dataset.done, null, { timeout: 150000 }).catch((e) => log.push('timeout'));
    console.log(a[i * 2], await p.evaluate(() => document.body.dataset.done), [...new Set(log)].slice(0, 6).join('\n'));
    const c = await p.$('#c');
    const box = await c.boundingBox();
    await p.setViewportSize({ width: Math.ceil(box.width), height: Math.ceil(box.height) });
    await p.screenshot({ path: a[i * 2] });
    await p.close();
  }));
  await b.close();
})();
