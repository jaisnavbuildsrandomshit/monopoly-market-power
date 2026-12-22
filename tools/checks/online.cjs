// Two browsers, one room: join, play several turns, compare the tables, end the game, rematch, compare again.
// Needs `node peerserver.cjs` running and the built page on $URL.
const { chromium } = require('playwright');
(async () => {
  const t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
  const base = (process.env.URL ?? 'http://127.0.0.1:4173/') + '?peer=127.0.0.1:9000';
  const mk = async (who) => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
    const ctx = await b.newContext({ viewport: { width: 240, height: 140 } });
    await ctx.addInitScript(() => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: 'low', autoQuality: false, speed: 4, sound: false, tips: false, mouseLook: false })));
    const p = await ctx.newPage(); p.b = b;
    p.on('pageerror', (e) => say(who, 'PAGEERROR', e.message.slice(0, 200)));
    await p.goto(base);
    await p.waitForFunction(() => (window.marketPower?.store.getState().now ?? 0) > 0, null, { timeout: 60000 });
    return p;
  };
  const [host, guest] = await Promise.all([mk('host'), mk('guest')]);
  say('loaded');
  await host.evaluate(() => void window.marketPower.online.getState().host('Hosty'));
  await host.waitForFunction(() => window.marketPower.online.getState().code && window.marketPower.online.getState().seats.length, null, { timeout: 20000 });
  const code = await host.evaluate(() => window.marketPower.online.getState().code);
  await guest.evaluate((c) => void window.marketPower.online.getState().join(c, 'Guesty'), code);
  await host.waitForFunction(() => window.marketPower.online.getState().seats.some((s) => s.name === 'Guesty'), null, { timeout: 25000 });
  say('guest joined', code);
  await host.evaluate(() => window.marketPower.online.getState().start(12));
  await guest.waitForFunction(() => !!window.marketPower.store.getState().game, null, { timeout: 20000 });
  const drive = (p) => p.evaluate(() => {
    clearInterval(window.__d);
    window.__d = setInterval(() => {
      const st = window.marketPower.store.getState(), g = st.game, me = window.marketPower.online.getState().mySeat;
      if (!g || st.playing || st.queue.length || g.phase === 'gameOver') return;
      const p = g.pending, d = (a) => st.dispatch(a);
      if (g.phase === 'auction') { if (p.bidders.includes(me) && p.bids[me] === undefined) d({ type: 'BID', player: me, amount: 0 }); return; }
      if (g.phase === 'trade') { if (p.offer.to === me) d({ type: 'RESPOND_TRADE', accept: false }); return; }
      if (g.current !== me) return;
      const cash = g.players[me].cash;
      d({ preRoll: { type: 'ROLL' }, postRoll: { type: 'END_TURN' }, buy: p?.kind === 'buy' ? { type: cash > 500 ? 'BUY' : 'DECLINE' } : null, card: { type: 'ACK_CARD' }, debt: { type: cash >= (p?.amount ?? 0) ? 'PAY_DEBT' : 'BANKRUPT' } }[g.phase]);
    }, 400);
  });
  await Promise.all([drive(host), drive(guest)]);
  const key = (p) => p.evaluate(() => { const s = window.marketPower.store.getState(), g = s.game; return JSON.stringify({ turn: g.turn, round: g.round, cur: g.current, phase: g.phase, pos: g.players.map((x) => x.pos), cash: g.players.map((x) => x.cash), names: g.players.map((x) => x.name), own: Object.entries(g.props).map(([i, x]) => i + ':' + x.owner + ':' + x.level).join() }); });
  const compare = async (label) => {
    await Promise.all([host, guest].map((p) => p.evaluate(() => clearInterval(window.__d))));
    let a, b;
    for (let k = 0; k < 20; k++) { await host.waitForTimeout(700); [a, b] = await Promise.all([key(host), key(guest)]); if (a === b) break; }
    const g = JSON.parse(a); say(label, a === b ? 'IN SYNC' : 'OUT OF SYNC\n' + a + '\n' + b, `turn ${g.turn} round ${g.round} ${g.phase} cash ${g.cash} ${g.names}`);
  };
  await host.waitForFunction(() => window.marketPower.store.getState().game.turn >= 7, null, { timeout: 70000 }).catch(() => say('slow: turn 7 not reached'));
  await compare('first game');
  const first = await host.evaluate(() => window.marketPower.store.getState().game.players.map((p) => p.name + p.token).join());
  await host.evaluate(() => window.marketPower.online.getState().start(12));
  await guest.waitForFunction(() => window.marketPower.store.getState().game.turn < 3, null, { timeout: 20000 });
  await Promise.all([drive(host), drive(guest)]);
  await host.waitForFunction(() => window.marketPower.store.getState().game.turn >= 3, null, { timeout: 50000 }).catch(() => say('slow: turn 3 not reached'));
  await compare('rematch');
  say('same people:', first === await guest.evaluate(() => window.marketPower.store.getState().game.players.map((p) => p.name + p.token).join()));
  await Promise.all([host.b.close(), guest.b.close()]);
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
