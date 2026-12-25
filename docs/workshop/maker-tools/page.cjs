// page.cjs out.png url [w h ms]: a plain picture of a page
const { chromium } = require('playwright');
(async () => {
  const [,, out, url, w = 1200, h = 700, ms = 4000] = process.argv;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  await p.goto(url); await p.waitForTimeout(+ms); await p.screenshot({ path: out }); await b.close();
})();
