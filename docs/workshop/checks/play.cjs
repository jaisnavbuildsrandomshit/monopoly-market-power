// A whole Quick game on the flat board, played only by pressing what is on the screen. node play.cjs 390x844
const { chromium } = require('playwright');
(async () => {
  const [w, h] = (process.argv[2] ?? '390x844').split('x').map(Number), t0 = Date.now();
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await (await b.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' })).newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  await p.addInitScript(() => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: 'low', autoQuality: false, speed: 4, sound: false, tips: true, coach: true, mouseLook: false, flatBoard: true })));
  await p.goto('http://localhost:5221/');
  await p.waitForFunction(() => window.marketPower?.store);
  await p.evaluate(() => {
    const s = window.marketPower.store;
    s.getState().newGame({ seats: ['rocket', 'diamond', 'bars', 'piggy'].map((token, i) => ({ name: ['Zara', 'Ruby', 'Brick', 'Odile'][i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i ? ['ada', 'rex', 'penny'][i - 1] : null })), maxRounds: 8, simple: true, perks: true, dynamic: true, deal: true, seed: 5 });
    window.__pressed = {}; window.__idle = 0;
    setInterval(() => {
      const st = s.getState(), g = st.game;
      if (!g || g.phase === 'gameOver') return;
      const free = (q) => [...document.querySelectorAll(q)].find((e) => { if (e.disabled) return false; const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; const t = document.elementFromPoint(x, y); return r.width && (t === e || e.contains(t)); });
      const at = free('.coach .primary') ?? free('.modal .btn.primary') ?? free('.modal-actions .btn') ?? free('.actionbar .charter') ?? free('.actionbar .btn.primary') ?? free('.actionbar .speedup:not(.on)');
      if (at) { const k = at.textContent.trim().replace(/[\d$,:].*/, '').slice(0, 24); window.__pressed[k] = (window.__pressed[k] ?? 0) + 1; at.click(); }
    }, 60);
  });
  const over = await p.waitForFunction(() => window.marketPower.store.getState().game.phase === 'gameOver' && document.querySelector('.gameover'), null, { timeout: 110000 }).then(() => true, () => false);
  console.log(`${w}x${h}`, over ? 'played to the results' : 'DID NOT FINISH', ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(await p.evaluate(() => ({ round: window.marketPower.store.getState().game.round, phase: window.marketPower.store.getState().game.phase, pressed: window.__pressed }))));
  console.log(errs.length ? 'ERRORS ' + [...new Set(errs)].join(' | ') : 'no errors');
  await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
