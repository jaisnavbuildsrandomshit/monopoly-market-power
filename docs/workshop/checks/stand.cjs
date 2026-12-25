// Jumps straight to a standoff and takes pictures at named moments of it.
// NODE_PATH=$(npm root -g) slot.sh node stand.cjs url=... size=1280x720 q=medium name=x id=pot seats=4 people=1 [speed=1] [out=dir] [calm=1] [round=1] [touch=1] [settings='{}'] -- step step ...
// steps: see look.cjs, plus
//   ring               the last player of the round ends their turn: the bell rings
//   at:event:share     wait until this event is playing and this share of it has been played
//   sheet              wait until the choice is open
//   over               wait until nothing is playing any more
//   play:events:ms     run until this many events of any kind have been played, or ms have passed
const { chromium } = require('playwright');
const [head, steps] = (() => { const a = process.argv.slice(2), i = a.indexOf('--'); return i < 0 ? [a, []] : [a.slice(0, i), a.slice(i + 1)]; })();
const o = Object.fromEntries(head.map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const out = (o.out ?? '/tmp/claude-0/s/224672341339/scratchpad/standoff-ui/pics').replace(/\/$/, '') + '/';
require('fs').mkdirSync(out, { recursive: true });
const dims = (s) => s.split('x').map(Number);
(async () => {
  const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  const [w, h] = dims(o.size ?? '960x540');
  const touch = o.touch ? o.touch === '1' : w < 600 || h < 500;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: +(o.scale ?? 1), reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGE ' + e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|WebGL/i.test(m.text()) && !/deprecated|parallel_shader|PCFSoft/.test(m.text()))) && errs.push(m.text().slice(0, 400)));
  p.on('response', (r) => r.status() >= 400 && !r.url().includes('favicon') && errs.push(`${r.status()} ${r.url()}`));
  const settings = { quality: o.q ?? 'medium', autoQuality: false, speed: +(o.speed ?? 1), sound: false, tips: false, coach: false, mouseLook: false, ...(o.settings ? JSON.parse(o.settings) : {}) };
  await p.addInitScript((s) => { if (!localStorage.getItem('market-power-settings-v1')) localStorage.setItem('market-power-settings-v1', JSON.stringify(s)); }, settings);
  await p.goto(o.url ?? 'http://localhost:5211/');
  await p.waitForFunction(() => window.marketPower?.store, null, { timeout: 60000 });
  const n = +(o.seats ?? 4), people = +(o.people ?? 1);
  const sets = [['rocket', 'diamond', 'bars', 'piggy'], ['bars', 'gear', 'crown', 'rocket'], ['diamond', 'crown', 'rocket', 'gear']];
  await p.evaluate(([tokens, n, people, id, rounds]) => {
    const names = people > 1 ? ['Ana', 'Ben', 'Cleo', 'Dora'] : ['You', 'Ruby', 'Brick', 'Odile'];
    const bots = ['ada', 'rex', 'penny', 'otto'];
    window.marketPower.store.getState().newGame({
      seats: tokens.slice(0, n).map((token, i) => ({ name: names[i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i < people ? null : bots[i % 4] })),
      maxRounds: rounds, simple: true, perks: true, dynamic: true, seed: 11, tips: false, standoffs: id.split(','),
    });
  }, [sets[+(o.set ?? 0)], n, people, o.id ?? 'pot', +(o.rounds ?? 12)]);
  if (!(o.settings ?? '').includes('flatBoard')) await p.waitForFunction(() => window.__mpSeats?.every((s) => !s.actor || (s.actor.rig.model && s.born > 0.6 && s.fade > 0.98)), null, { timeout: 90000 }).catch(() => errs.push('bodies did not arrive'));
  console.log('ready', sec());
  const run = (code, value) => p.evaluate(([code, value]) => {
    const store = window.marketPower.store, st = store.getState();
    const game = st.game ? structuredClone(st.game) : null; const before = JSON.stringify(game);
    if (value) return eval('(' + code + ')');
    (0, eval)('(function(store, st, game){' + code + '\n})')(store, st, game);
    if (game && JSON.stringify(game) !== before && store.getState().game === st.game) store.setState({ game });
  }, [code, value]);
  const wait = (code, ms = 60000) => p.waitForFunction((code) => { const store = window.marketPower.store, st = store.getState(), game = st.game; return eval('(' + code + ')'); }, code, { timeout: ms, polling: 16 });
  const shot = async (v) => { await p.screenshot({ path: `${out}${o.name ?? 'st'}-${v}.png`, timeout: 100000 }); console.log('shot', `${out}${o.name ?? 'st'}-${v}.png`, sec()); };
  for (const s of steps) {
    const i = s.indexOf(':'), k = i < 0 ? s : s.slice(0, i), v = i < 0 ? '' : s.slice(i + 1);
    try {
      if (k === 'ring') await run(`
        game.current = game.players.length - 1; while (game.players[game.current].bankrupt) game.current--;
        game.phase = 'postRoll'; game.pending = null; game.round = ${+(o.round ?? 2)} - 1;
        game.standoffs = { ...game.standoffs, next: game.round + 1, at: 0 };
        store.setState({ game, queue: [], playing: null });
        store.getState().dispatch({ type: 'END_TURN' });`);
      else if (k === 'at') { const [ev, share] = v.split(':'); await wait(`st.playing?.event.t === '${ev}' && (st.now - st.playing.start) / (st.playing.dur * 1000) >= ${+(share ?? 0)}`); }
      else if (k === 'sheet') await wait(`!st.playing && !st.queue.length && game.pending?.kind === 'standoff'`);
      else if (k === 'over') await wait(`!st.playing && !st.queue.length`);
      else if (k === 'shot') await shot(v);
      else if (k === 'clip') { const [n, ...c] = v.split(':'); await p.locator(c.join(':')).first().screenshot({ path: `${out}${o.name ?? 'st'}-${n}.png`, timeout: 100000 }); console.log('clip', n, sec()); }
      else if (k === 'wait') await p.waitForTimeout(+v);
      else if (k === 'size') { const [a, c] = dims(v); await p.setViewportSize({ width: a, height: c }); }
      else if (k === 'click') await p.getByRole('button', { name: new RegExp(v, 'i') }).first().evaluate((e) => e.click(), null, { timeout: 8000 });
      else if (k === 'tap') await p.locator(v).first().click({ timeout: 8000 });
      else if (k === 'css') await p.locator(v).first().evaluate((e) => e.click(), null, { timeout: 8000 });
      else if (k === 'key') await p.keyboard.press(v);
      else if (k === 'js') await run(v);
      else if (k === 'until') await wait(v);
      else if (k === 'log') console.log('log', JSON.stringify(await run(v, true)));
      else console.log('unknown step', s);
    } catch (e) { console.log('FAILED', s, e.message.split('\n')[0].slice(0, 200)); }
  }
  console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 8).join('\n') : 'no errors', sec());
  await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
