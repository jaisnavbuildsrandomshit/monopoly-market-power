// Plays a whole Quick game through the real menu: pick a character and rivals, play to the results, rematch.
// node play.cjs [quality]   ($URL is the page)
const { chromium } = require('playwright');
(async () => {
  const t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 300, height: 180 } })).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  p.on('response', (r) => r.status() >= 400 && !r.url().includes('favicon') && errors.push(`${r.status()} ${r.url()}`));
  await p.addInitScript((quality) => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality, autoQuality: false, speed: 4, sound: false, tips: false, coach: false, mouseLook: false })), process.argv[2] ?? 'low');
  await p.goto(process.env.URL ?? 'http://localhost:4173/');
  const press = (name) => p.getByRole('button', { name, exact: true }).first().evaluate((e) => e.click());
  await press('Play');
  await p.locator('.meet-strip button', { hasText: 'Vik' }).evaluate((e) => e.click());
  await press('Play as Vik');
  await p.locator('.meet-strip button', { hasText: 'Lucien' }).evaluate((e) => e.click());
  await press('Swap Lucien in');
  await press('Take your seat');
  say('seated:', await p.evaluate(() => window.marketPower.store.getState().game.players.map((x) => `${x.name}/${x.token}/${x.bot}`).join(' ')));
  await p.evaluate(() => {
    window.__seen = {};
    window.__d = setInterval(() => {
      const st = window.marketPower.store.getState(), g = st.game;
      if (st.playing) window.__seen[st.playing.event.t] = 1;
      if (!g || st.playing || st.queue.length || g.phase === 'gameOver') return;
      const q = g.pending, d = (a) => st.dispatch(a);
      if (g.phase === 'auction') return void (q.bidders.includes(0) && q.bids[0] === undefined && d({ type: 'BID', player: 0, amount: 0 }));
      if (g.phase === 'trade') return void (q.offer.to === 0 && d({ type: 'RESPOND_TRADE', accept: false }));
      if (g.current !== 0) return;
      const me = g.players[0], hand = g.tricks?.hands[0] ?? [];
      if (g.phase === 'preRoll' && g.tricks?.playedTurn !== g.turn && !me.inCourt) {
        const rival = g.players.find((x) => x.id && !x.bankrupt && x.cash > 0);
        if (hand.includes('lunch') && !g.tricks.covered[0]) return d({ type: 'TRICK', trick: 'lunch' });
        if (hand.includes('audit') && rival) return d({ type: 'TRICK', trick: 'audit', player: rival.id });
      }
      d({ preRoll: { type: 'ROLL' }, postRoll: { type: 'END_TURN' }, buy: q?.kind === 'buy' ? { type: me.cash > 450 ? 'BUY' : 'DECLINE' } : null, card: { type: 'ACK_CARD' }, debt: { type: me.cash >= (q?.amount ?? 0) ? 'PAY_DEBT' : 'BANKRUPT' } }[g.phase]);
    }, 60);
  });
  await p.waitForFunction(() => window.marketPower.store.getState().game.phase === 'gameOver' || window.marketPower.store.getState().game.players[0].bankrupt, null, { timeout: +(process.env.LIMIT ?? 170000) }).catch(async () => { throw new Error('not finished: ' + (await p.evaluate(() => { const s = window.marketPower.store.getState(), g = s.game; return JSON.stringify({ round: g.round, turn: g.turn, current: g.current, phase: g.phase, pending: g.pending, playing: s.playing?.event, queue: s.queue.length, error: s.lastError, panel: s.panel }); }))); });
  // Bankrupt early: the button that jumps to the winner has to work.
  if (await p.evaluate(() => window.marketPower.store.getState().game.phase !== 'gameOver')) {
    const jump = p.getByRole('button', { name: /see who wins/i });
    await jump.waitFor({ state: 'visible', timeout: 40000 });
    await jump.evaluate((e) => e.click());
    await p.waitForFunction(() => window.marketPower.store.getState().game.phase === 'gameOver', null, { timeout: 10000 });
    say('bankrupt: jumped to the winner');
  }
  say('over:', await p.evaluate(() => { const g = window.marketPower.store.getState().game; return `round ${g.round}, winner ${g.players[g.winner]?.name}, events ${Object.keys(window.__seen).join(' ')}`; }));
  if (await p.evaluate(() => window.marketPower.store.getState().game.phase === 'gameOver')) {
    const again = p.getByRole('button', { name: /rematch/i }).first();
    await again.waitFor({ state: 'visible', timeout: 40000 });
    await again.evaluate((e) => e.click());
    await p.waitForFunction(() => window.marketPower.store.getState().game.turn < 4, null, { timeout: 10000 });
    say('rematch:', await p.evaluate(() => { const g = window.marketPower.store.getState().game; return g.players.map((x) => x.name).join(' ') + `, hands ${g.tricks.hands.map((h) => h.length)}`; }));
  }
  say(errors.length ? 'ERRORS ' + errors.slice(0, 5).join('\n') : 'no errors');
  await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
