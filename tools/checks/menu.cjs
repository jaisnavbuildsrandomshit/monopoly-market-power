const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const p = await b.newPage();
    p.on('pageerror',console.error);
    await p.goto(process.env.URL ?? 'http://localhost:4173');
    await p.waitForSelector('.wordmark');
    await p.evaluate(()=>document.fonts.ready);
    for(const [width,height] of [[1200,820],[390,844],[844,390]]) {
      await p.setViewportSize({width,height});
      await p.screenshot({path:'out/menu'+width+'.png'});
    }
    console.log(await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.endsWith('.js')).reduce((n,e)=>n+e.decodedBodySize,0)));
  } finally { await b.close(); }
})();
