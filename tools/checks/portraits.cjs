// Render the six portraits with the game's rig and lights. Run against npm run dev.
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 1152, height: 768 } });
    p.on('pageerror', console.error);
    p.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
    const names = ['vivienne','jet','lou','ida','agatha','percival'];
    await p.goto('http://localhost:5173/people.html?who='+names.join(',')+'&cols=3&w=384&h=384&aim=head&cy=0.4&zoom=2.36&chair=0&table=0&bg=none&mood=smug&yaw=9');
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
        ctx.drawImage(src, (i%3)*384,Math.floor(i/3)*384,384,384,0,0,384,384);
        return c.toDataURL('image/webp',0.92).split(',')[1];
      });
    });
    names.forEach((id,i) => writeFileSync(join(__dirname,'../../game/src/assets/portraits',id+'.webp'),Buffer.from(frames[i],'base64')));
    await p.screenshot({path:'out/portraits.png'});
  } finally { await b.close(); }
})();
