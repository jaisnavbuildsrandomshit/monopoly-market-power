// ward.cjs out.png [turn px,…]: every person in the wardrobe, as a player sees them, each turned by so many pixels of dragging
const { chromium } = require('playwright'); const { execFileSync } = require('child_process');
(async () => {
  const [,, out, turns = '0'] = process.argv; const files = [];
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 810 } });
  p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  await p.addInitScript(() => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: 'high', autoQuality: false, speed: 1, sound: false })));
  await p.goto(process.env.URL ?? 'http://localhost:5251/'); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: /Wardrobe/i }).first().evaluate((e) => e.click()); await p.waitForTimeout(6000);
  for (const who of (process.env.WHO ?? 'Zara,Ruby,Brick,Vik,Odile,Lucien').split(',')) {
    await p.getByText(new RegExp(who + '\\b')).last().evaluate((e) => e.click()); await p.waitForTimeout(4500);
    let at = 0;
    for (const t of turns.split(',').map(Number)) {
      if (t !== at) { await p.mouse.move(370, 500); await p.mouse.down(); await p.mouse.move(370 + (t - at) / 2, 500, { steps: 4 }); await p.mouse.move(370 + t - at, 500, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(2500); at = t; }
      const f = `${out}.${files.length}.png`; await p.screenshot({ path: f, clip: { x: 130, y: 70, width: 500, height: 740 }, timeout: 120000 }); files.push(f);
    }
  }
  await b.close();
  execFileSync('/tmp/claude-0/s/224672341339/scratchpad/b3d/env/bin/python', ['-c', `
import sys; from PIL import Image
f=sys.argv[2:]; im=[Image.open(x).convert('RGB') for x in f]; w,h=im[0].size; c=int(${process.env.COLS ?? 6}); r=(len(im)+c-1)//c
o=Image.new('RGB',(w*c,h*r))
for i,x in enumerate(im): o.paste(x,(i%c*w,i//c*h))
o.save(sys.argv[1])`, out, ...files]);
  files.forEach((f) => require('fs').unlinkSync(f));
})();
