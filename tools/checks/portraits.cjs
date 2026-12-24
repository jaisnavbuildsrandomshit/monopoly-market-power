// Photographs the six portraits from the game's own models, lamp and room. Run against npm run dev (URL=… for another port).
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 2100, height: 1400 } });
    p.on('pageerror', console.error);
    p.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
    const names = ['zara','ruby','brick','vik','odile','lucien'];
    await p.goto((process.env.URL ?? 'http://localhost:5173/') + 'people.html?who='+names.join(',')+'&cols=3&w=640&h=640&aim=head&cy=1.1&zoom=2.75&chair=0&table=0&bg=none&mood=smug&yaw=-16&pitch=2&fill=0.42&neon=1.6&rim=1,0.45,0.22&lamp=1');
    await p.waitForFunction(() => document.body.dataset.done, null, {timeout: 180000});
    const result = await p.evaluate(() => document.body.dataset.done);
    console.log(result);
    if (!result.startsWith('0 errors')) throw Error(result);
    const frames = await p.evaluate(() => {
      const src = document.getElementById('c'), c = document.createElement('canvas');
      c.width = c.height = 384;
      const ctx = c.getContext('2d');
      return Array.from({length:6}, (_,i) => {
        ctx.clearRect(0,0,384,384);
        ctx.imageSmoothingQuality = 'high';
        ctx.filter = 'contrast(1.12) saturate(1.16)'; // a cut-out goes without the film's own curve
        ctx.drawImage(src, (i%3)*640,Math.floor(i/3)*640,640,640,0,0,384,384);
        return c.toDataURL('image/webp',0.9).split(',')[1];
      });
    });
    names.forEach((id,i) => writeFileSync(join(__dirname,'../../game/src/assets/portraits',id+'.webp'),Buffer.from(frames[i],'base64')));
    await p.screenshot({path:require('path').join(__dirname,'out/portraits.png')});
  } finally { await b.close(); }
})();
