// Drives the running game and takes pictures. One browser session, steps in order.
// NODE_PATH=$(npm root -g) slot.sh node look.cjs url=http://localhost:5196/ size=1280x720 q=medium set=0 out=/abs/dir name=prefix [menu] [speed=1] [rounds=10] [simple=1] [settings='{"coach":false}'] -- step step ...
//   menu        stay on the title screen (default: start a game with three computer rivals straight away)
//   set=0|1|2   who sits at the table (tokens): 0 rocket diamond bars piggy, 1 bars gear crown rocket, 2 diamond crown rocket gear
//   seats=n     2, 3 or 4 seats
// steps:
//   shot:name                picture of the page                 clip:name:css   picture of one element
//   wait:ms                  let it run                          size:390x844    change the window
//   click:regex              press the first button whose name matches (works for covered buttons too)
//   css:selector             press the first element that matches
//   key:Space                press a key
//   dev                      jump to an owned, built-up board    idle            drop queued and playing events
//   js:code                  run code in the page; `store`, `st` (its state) and `game` (a copy: change it, it is put back) are in scope
//   until:code               wait (max 60 s) until the expression is true; same names in scope
//   log:code                 print the value of an expression
const { chromium } = require('playwright');
const [head, steps] = (() => { const a = process.argv.slice(2), i = a.indexOf('--'); return i < 0 ? [a, []] : [a.slice(0, i), a.slice(i + 1)]; })();
const o = Object.fromEntries(head.map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const out = (o.out ?? '/tmp/claude-0/s/224672341339/scratchpad/out').replace(/\/$/, '') + '/';
require('fs').mkdirSync(out, { recursive: true });
const dims = (s) => s.split('x').map(Number);
const DEV = `{
  const own = { 1: [0, 2], 3: [0, 3], 5: [1, 0], 6: [1, 1], 7: [1, 2], 8: [1, 4], 10: [2, 0], 11: [3, 0], 12: [2, 0], 13: [0, 0], 14: [2, 0], 15: [3, 5], 16: [3, 3], 17: [3, 1], 19: [0, 1], 21: [2, 0], 22: [1, 0], 24: [2, 3], 25: [2, 5], 26: [2, 4], 28: [0, 0], 30: [3, 0], 33: [1, 0] };
  const n = game.players.length;
  for (const [i, [owner, level]] of Object.entries(own)) game.props[i] = { ...game.props[i], owner: owner % n, level };
  const pos = [6, 13, 22, 30]; game.players.forEach((pl, i) => { pl.pos = pos[i]; pl.cash = [2150, 640, 1480, 3300][i]; });
  game.fund = 450; idle = true;
}`;
(async () => {
  const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const [w, h] = dims(o.size ?? '1280x720');
  const touch = w < 600 || h < 500;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: +(o.scale ?? 1), reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGE ' + e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|WebGL/i.test(m.text()) && !/deprecated|parallel_shader|PCFSoft/.test(m.text()))) && errs.push(m.text().slice(0, 400)));
  p.on('response', (r) => r.status() >= 400 && !r.url().includes('favicon') && errs.push(`${r.status()} ${r.url()}`));
  const settings = { quality: o.q ?? 'medium', autoQuality: false, speed: +(o.speed ?? 1), sound: false, tips: false, coach: false, mouseLook: false, ...(o.settings ? JSON.parse(o.settings) : {}) };
  await p.addInitScript((s) => { if (!localStorage.getItem('market-power-settings-v1')) localStorage.setItem('market-power-settings-v1', JSON.stringify(s)); }, settings);
  await p.goto(o.url ?? 'http://localhost:5196/');
  await p.waitForFunction(() => window.marketPower?.store, null, { timeout: 60000 });
  const run = (code, value) => p.evaluate(([code, value]) => {
    const store = window.marketPower.store, st = store.getState(); let idle = false;
    const game = st.game ? structuredClone(st.game) : null; const before = JSON.stringify(game);
    const r = value ? eval('(' + code + ')') : (0, eval)('(function(store, st, game, flags){ let idle = false; ' + code + '\n; flags.idle = idle; })');
    if (value) return r;
    const flags = {}; r(store, st, game, flags);
    if (game && (flags.idle || JSON.stringify(game) !== before)) {
      const own = (k, d) => Array.from({ length: 36 }, (_, i) => game.props[i]?.[k] ?? d);
      store.setState({ game, ...(flags.idle ? { queue: [], playing: null } : {}), visual: { ...store.getState().visual, pos: game.players.map((x) => x.pos), cash: game.players.map((x) => x.cash), fund: game.fund, owner: own('owner', null), level: own('level', 0), mortgaged: own('mortgaged', false) } });
    }
  }, [code, value]);
  if (!o.menu) {
    const sets = [['rocket', 'diamond', 'bars', 'piggy'], ['bars', 'gear', 'crown', 'rocket'], ['diamond', 'crown', 'rocket', 'gear']];
    const tokens = sets[+(o.set ?? 0)].slice(0, +(o.seats ?? 4));
    await p.evaluate(([tokens, rounds, simple]) => window.marketPower.store.getState().newGame({ seats: tokens.map((token, i) => ({ name: ['You', 'Ada', 'Rex', 'Penny'][i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i ? ['ada', 'rex', 'penny'][i - 1] : null })), maxRounds: rounds, simple, perks: true, dynamic: true, seed: 11, tips: false }), [tokens, +(o.rounds ?? 10), o.simple !== '0']);
    await p.waitForFunction(() => window.__mpSeats?.every((s) => !s.actor || (s.actor.rig.model && s.born > 0.6 && s.fade > 0.98)), null, { timeout: 60000 }).catch(() => errs.push('bodies did not arrive'));
  }
  console.log('ready', sec());
  for (const s of steps) {
    const i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), v = i < 0 ? '' : s.slice(i + 1);
    try {
      if (k === 'shot') { await p.screenshot({ path: `${out}${o.name ?? 'look'}-${v}.png`, timeout: 100000 }); console.log('shot', `${out}${o.name ?? 'look'}-${v}.png`, sec()); }
      else if (k === 'clip') { const [n, ...c] = v.split(':'); await p.locator(c.join(':')).first().screenshot({ path: `${out}${o.name ?? 'look'}-${n}.png`, timeout: 100000 }); console.log('clip', n, sec()); }
      else if (k === 'wait') await p.waitForTimeout(+v);
      else if (k === 'size') { const [a, c] = dims(v); await p.setViewportSize({ width: a, height: c }); }
      else if (k === 'click') await p.getByRole('button', { name: new RegExp(v, 'i') }).first().evaluate((e) => e.click(), null, { timeout: 8000 });
      else if (k === 'css') await p.locator(v).first().evaluate((e) => e.click(), null, { timeout: 8000 });
      else if (k === 'key') await p.keyboard.press(v);
      else if (k === 'dev') await run(DEV);
      else if (k === 'idle') await run('idle = true;');
      else if (k === 'js') await run(v);
      else if (k === 'until') await p.waitForFunction((code) => { const store = window.marketPower.store, st = store.getState(), game = st.game; return eval('(' + code + ')'); }, v, { timeout: 60000 });
      else if (k === 'log') console.log('log', JSON.stringify(await run(v, true)));
      else console.log('unknown step', s);
    } catch (e) { console.log('FAILED', s, e.message.split('\n')[0].slice(0, 200)); }
  }
  console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 8).join('\n') : 'no errors', sec());
  await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
