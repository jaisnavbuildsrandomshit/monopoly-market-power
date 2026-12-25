// shapes.cjs out.png "query": the canvas itself, with what is not there left clear
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1900, height: 1400 } });
  p.on('pageerror', (e) => console.error(e.message));
  const [,, out, q] = process.argv;
  await p.goto('http://localhost:5251/people.html?' + q);
  await p.waitForFunction(() => document.body.dataset.done, null, { timeout: 180000 });
  const d = await p.evaluate(() => { const s = document.getElementById('c'), c = document.createElement('canvas'); c.width = s.width; c.height = s.height; c.getContext('2d').drawImage(s, 0, 0); return c.toDataURL('image/png').split(',')[1]; });
  fs.writeFileSync(out, Buffer.from(d, 'base64')); await b.close();
})();
