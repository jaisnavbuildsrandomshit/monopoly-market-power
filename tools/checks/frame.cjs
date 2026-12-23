// Draw calls and triangles per frame of a Quick game (shadow passes included) and the download size.
// node frame.cjs [quality …]
const { chromium } = require('playwright');
(async () => {
  await Promise.all((process.argv.length > 2 ? process.argv.slice(2) : ['low', 'high']).map(async (q) => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const p = await (await b.newContext({ viewport: { width: 480, height: 270 } })).newPage();
    await p.addInitScript((q) => {
      localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: q, autoQuality: false, sound: false, tips: false }));
      window.__c = { calls: 0, tris: 0, frames: 0 };
      const P = WebGL2RenderingContext.prototype;
      const tri = (m, n) => (m === 4 ? n / 3 : 0);
      for (const [f, n, k] of [['drawElements', 1, 0], ['drawArrays', 2, 0], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) { const o = P[f]; P[f] = function (...a) { window.__c.calls++; window.__c.tris += tri(a[0], a[n]) * (k ? a[k] : 1); return o.apply(this, a); }; }
      const raf = window.requestAnimationFrame.bind(window);
      const tick = () => { if (window.__c.calls) window.__c.frames++; raf(tick); }; raf(tick);
    }, q);
    await p.goto(process.env.URL ?? 'http://localhost:4173/');
    await p.waitForFunction(() => (window.marketPower?.store.getState().now ?? 0) > 0, null, { timeout: 60000 });
    for (const name of ['Play', /^Play as/, 'Take your seat']) await p.getByRole('button', { name, exact: true }).evaluate((e) => e.click());
    await p.waitForTimeout(16000);
    const r = await p.evaluate(async () => { const s = { ...window.__c }; const t0 = performance.now(); while (window.__c.frames < s.frames + 4 && performance.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 50)); const n = window.__c.frames - s.frames; return { frames: n, calls: Math.round((window.__c.calls - s.calls) / n), tris: Math.round((window.__c.tris - s.tris) / n) }; });
    const net = await p.evaluate(() => performance.getEntriesByType('resource').reduce((n, e) => n + (e.encodedBodySize || 0), 0));
    console.log(q, JSON.stringify(r), 'downloaded MB', (net / 1e6).toFixed(1));
    await b.close();
  }));
})().catch((e) => console.log('FAILED', e.message.split('\n')[0]));
