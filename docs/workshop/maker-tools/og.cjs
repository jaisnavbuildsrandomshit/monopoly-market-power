// og.cjs game-folder out.jpg : the picture for shared links, from the title picture and the wordmark's letters
const { chromium } = require('playwright'); const fs = require('fs');
const G = process.argv[2], out = process.argv[3], b64 = (p, t) => `data:${t};base64,` + fs.readFileSync(p).toString('base64');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setViewportSize({ width: 1200, height: 630 });
  const font = b64(G + '/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2', 'font/woff2');
  await p.setContent(`<style>
    @font-face { font-family: T; src: url(${font}); }
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #0b0908 url(${b64(G + '/src/assets/title.webp', 'image/webp')}) 50% 12% / cover; font-family: T; text-transform: uppercase; text-align: center; }
    div { position: absolute; left: 0; right: 0; bottom: 0; padding: 120px 0 26px; background: linear-gradient(transparent, rgba(11,9,8,.88) 52%, #0b0908); }
    h1 { margin: 0; color: #f3ece3; font-size: 112px; line-height: 1; letter-spacing: .12em; text-shadow: 0 4px 24px #000; }
    h1 span { color: #f0a23a; }
    p { margin: 8px 0 0; color: #d8cdc0; font-size: 30px; letter-spacing: .24em; }
  </style><div><h1>Market <span>Power</span></h1><p>The economics board game</p></div>`);
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
  await p.screenshot({ path: out, type: 'jpeg', quality: 80 }); await b.close();
})();
