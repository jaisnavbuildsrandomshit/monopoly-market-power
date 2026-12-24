// Uses all six signature skills by hand in a running game: presses the medal, aims, and checks what the rules did.
// Run against a build or the dev server:   URL=http://localhost:4173/ node skills.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 1100, height: 650 } })).newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await p.addInitScript(() => localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: 'low', autoQuality: false, speed: 4, sound: false, coach: false })));
  await p.goto(process.env.URL ?? 'http://localhost:4173/');
  await p.waitForFunction(() => !!window.marketPower);
  // Every banner that is ever on the page, however briefly: a slow machine may skip past one between two looks.
  await p.evaluate(() => {
    window.__banners = new Set();
    new MutationObserver(() => {
      const t = document.querySelector('.te-skill strong')?.textContent;
      if (t) window.__banners.add(t);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const NAMES = { flight: 'Second flight', sleight: 'Sleight of hand', collection: 'Collection day', prototype: 'Prototype', frozen: 'Frozen assets', levy: 'Royal levy' };
  const fail = [];
  const ok = (name, good, seen) => {
    console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good ? '' : ': ' + JSON.stringify(seen)}`);
    if (!good) fail.push(name);
  };
  const TOKENS = { flight: 'rocket', sleight: 'diamond', collection: 'bars', prototype: 'gear', frozen: 'piggy', levy: 'crown' };
  for (const [skill, token] of Object.entries(TOKENS)) {
    const others = Object.values(TOKENS).filter((t) => t !== token).slice(0, 3);
    await p.evaluate(({ token, others }) => {
      const st = window.marketPower.store;
      st.getState().newGame({ seats: [token, ...others].map((t, i) => ({ name: ['You', 'Ann', 'Bob', 'Cy'][i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token: t, bot: i ? 'ada' : null })), maxRounds: 12, simple: true, perks: true, dynamic: true, deal: true, seed: 21, tips: false });
      const g = structuredClone(st.getState().game);
      Object.assign(g, { round: 3, phase: 'postRoll', pending: null, current: 0 });
      g.players[0].cash = 900;
      st.setState({ game: g, queue: [], playing: null, visual: { ...st.getState().visual, owner: Array.from({ length: 36 }, (_, i) => g.props[i]?.owner ?? null) } });
    }, { token, others });
    const before = await p.evaluate(() => window.marketPower.store.getState().game);
    await p.click('.skill-button');
    await p.waitForSelector('.skill-sheet');
    const aimed = ['sleight', 'prototype', 'frozen'].includes(skill);
    await p.click(aimed ? '.skill-sheet .trick-choices button' : '.skill-sheet .primary');
    const after = await p.evaluate(() => window.marketPower.store.getState().game);
    const used = after.skills.ready[0] > after.round;
    const cards = (g, i) => g.tricks.hands[i].length;
    const good = {
      flight: () => after.phase === 'preRoll' && after.skills.active.some((a) => a.skill === 'flight'),
      sleight: () => cards(after, 0) === cards(before, 0) + 1 && [1, 2, 3].reduce((t, i) => t + cards(before, i) - cards(after, i), 0) === 1,
      collection: () => after.skills.active.some((a) => a.skill === 'collection' && a.player === 0),
      prototype: () => Object.keys(after.props).filter((i) => after.props[i].level === before.props[i].level + 1).length === 1 && after.players[0].cash < before.players[0].cash,
      frozen: () => after.skills.active.some((a) => a.skill === 'frozen' && a.player === 0 && a.target > 0),
      levy: () => after.players[0].cash === before.players[0].cash + 75,
    }[skill]();
    ok(skill, used && good, { used, ready: after.skills.ready, active: after.skills.active, phase: after.phase });
    // The medal now shows how long it takes to recharge, and pressing it says why it cannot be used.
    await p.waitForFunction(() => !window.marketPower.store.getState().playing && !window.marketPower.store.getState().queue.length, null, { timeout: 30000 }).catch(() => {});
    const banners = await p.evaluate(() => [...window.__banners]);
    ok(`${skill}: everybody sees it`, banners.includes(NAMES[skill]), banners);
    const label = await p.getAttribute('.skill-button', 'aria-label');
    ok(`${skill}: recharging`, /ready in \d round/.test(label ?? ''), label);
  }
  if (errors.length) fail.push('errors on the page');
  console.log([...new Set(errors)].slice(0, 5).join('\n') || 'no errors on the page');
  await b.close();
  process.exit(fail.length ? 1 : 0);
})().catch((e) => {
  console.error('FAILED', e.message);
  process.exit(1);
});
