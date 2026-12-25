// states.cjs: brings the game into every kind of moment.
//   node states.cjs out=dir name=x size=390x844 [q=low] [flat=1] [mode=shot|dump|audit] [only=a,b] [url=]
// shot: pictures. dump: computed styles of every element, as JSON. audit: small targets, small text, things cut off, overlaps.
const { chromium } = require('playwright');
const fs = require('fs');
const o = Object.fromEntries(process.argv.slice(2).map((x) => { const i = x.indexOf('='); return i < 0 ? [x, '1'] : [x.slice(0, i), x.slice(i + 1)]; }));
const [w, h] = (o.size ?? '390x844').split('x').map(Number);
const out = (o.out ?? '/tmp/claude-0/s/224672341339/scratchpad/stage/pics') + '/';
fs.mkdirSync(out, { recursive: true });
const mode = o.mode ?? 'shot', name = o.name ?? 'st';
const base = `
  const own = { 1: [0, 2], 3: [0, 3], 5: [1, 0], 6: [1, 1], 7: [1, 2], 8: [1, 4], 10: [2, 0], 11: [3, 0], 12: [2, 0], 13: [0, 0], 14: [2, 0], 15: [3, 0], 16: [3, 0], 17: [0, 0], 19: [0, 1], 21: [2, 0], 22: [1, 0], 24: [2, 3], 25: [2, 5], 26: [2, 4], 30: [3, 0], 33: [1, 0] };
  const n = g.players.length;
  for (const [i, [ow, level]] of Object.entries(own)) g.props[i] = { ...g.props[i], owner: ow % n, level };
  g.players.forEach((pl, i) => { pl.pos = [6, 13, 22, 30][i]; pl.cash = [2150, 640, 1480, 3300][i]; pl.history = [1500, 1600 + i * 90, 1800 - i * 60, 2100 + i * 130, 2300 + i * 200]; });
  g.fund = 450; g.round = 5; g.current = 0; g.phase = 'preRoll'; g.pending = null; g.concepts = [...new Set([...g.concepts, 'endowment', 'monopoly'])];
  g.wheel = { round: 5, event: 'boom', group: 'coffee' };
  if (g.tricks) g.tricks.hands[0] = ['jet', 'takeover', 'lunch'];
  g.bounty = { player: 3, amount: 150, round: 5 };
`;
// name: [code on the copy g, code after it is in place]
const STATES = {
  turn: ['', ''],
  menu: ['', `document.querySelector('.menu-btn')?.click()`],
  about: ['', `document.querySelectorAll('.player')[2].click()`],
  tile: ['', `st().select(8)`],
  trick: ['', `document.querySelector('.trick-hand button')?.click()`],
  takeover: ['', `document.querySelectorAll('.trick-hand button')[1]?.click()`],
  skill: ['', `document.querySelector('.skill-button')?.click()`],
  emotes: ['', `document.querySelector('.social-btn')?.click()`],
  end: [`g.phase = 'postRoll';`, ''],
  expand: [`g.round = 3; g.wheel.round = 3; g.players[0].memory.charter = undefined; g.props[13].owner = 0; g.props[12].owner = null;`, ''],
  buy: [`g.phase = 'buy'; g.players[0].pos = 28; g.pending = { kind: 'buy', space: 28 };`, ''],
  auction: [`g.phase = 'auction'; g.pending = { kind: 'auction', space: 28, bidders: [0, 1, 2, 3], bids: { 1: 210 }, turn: 0 };`, ''],
  card: [`g.phase = 'card'; g.pending = { kind: 'card', card: 'rent-control', deck: 'policy' };`, ''],
  debt: [`g.phase = 'debt'; g.pending = { kind: 'debt', to: 1, amount: 1400, reason: 'Rent at Bakery Loft' }; g.players[0].cash = 300;`, ''],
  offer: [`g.phase = 'trade'; g.current = 1; g.pending = { kind: 'trade', offer: { from: 1, to: 0, give: { spaces: [22], cash: 120, legal: 0 }, get: { spaces: [17, 13], cash: 0, legal: 0 } }, resume: 'postRoll' };`, ''],
  court: [`g.players[0].inCourt = true; g.players[0].courtTries = 1; g.players[0].pos = 9; g.players[0].legal = 1;`, ''],
  manage: ['', `st().openPanel('manage')`],
  price: ['', `st().openPanel('manage'); setTimeout(() => document.querySelector('.price-row .btn')?.click(), 200)`],
  trade: ['', `st().openPanel('trade')`],
  codex: ['', `st().openPanel('codex')`],
  entry: ['', `st().openPanel('codex', 'monopoly')`],
  log: ['', `st().openPanel('log')`],
  help: ['', `st().openPanel('help')`],
  settings: ['', `st().openPanel('settings')`],
  rival: [`g.current = 2;`, `const s0 = st(); store.setState({ botAt: s0.now + 1e9 })`],
  toast: ['', `st().toast({ kind: 'news', title: 'Rex has a monopoly', text: 'Tech Park is now one firm\\'s market, and that firm is Rex. Expect the rents to go up.', color: '#4f7cff', ttl: 60000 })`],
  concept: ['', `st().toast({ kind: 'concept', title: 'Concept unlocked: Monopoly', text: 'One seller, no close substitutes: they set the price.', concept: 'monopoly', ttl: 60000 })`],
  wheel: ['', `const s0 = st(); store.setState({ queue: [], playing: { event: { t: 'wheel', slot: 0, event: 'boom', group: 'coffee', round: 5 }, start: s0.now - 60000, dur: 100, id: 9001 } })`],
  skillshow: ['', `const s0 = st(); store.setState({ queue: [], playing: { event: { t: 'skill', player: 2, skill: 'collection' }, start: s0.now, dur: 100, id: 9002 } })`],
  trickshow: ['', `const s0 = st(); store.setState({ queue: [], playing: { event: { t: 'trick', player: 1, trick: 'takeover', target: 0, space: 17 }, start: s0.now, dur: 100, id: 9003 } })`],
  finale: [`g.round = 10;`, `const s0 = st(); store.setState({ queue: [], playing: { event: { t: 'finale' }, start: s0.now, dur: 100, id: 9004 } })`],
  winner: [`g.round = 10;`, `const s0 = st(); store.setState({ queue: [], playing: { event: { t: 'gameOver', winner: 0, reason: '' }, start: s0.now, dur: 100, id: 9005 } })`],
  over: [`g.phase = 'gameOver'; g.winner = 0; g.round = 10;`, ''],
};
const MENU = {
  title: `st().goto('title')`,
  setup: `st().goto('setup')`,
  online: `st().goto('online')`,
  thelp: `st().goto('title'); st().openPanel('help')`,
  tcodex: `st().goto('title'); st().openPanel('codex')`,
  meet: `st().goto('meet')`,
  wardrobe: `st().goto('wardrobe')`,
};
const PROPS = 'display position left right top bottom width height margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left color background-color background-image border-top-width border-right-width border-bottom-width border-left-width border-top-color border-left-color border-top-left-radius box-shadow font-family font-size font-weight line-height letter-spacing text-transform text-align opacity transform z-index overflow-x overflow-y flex-direction flex-wrap align-items justify-content gap grid-template-columns grid-template-rows white-space'.split(' ');
(async () => {
  const touch = w < 600 || h < 500;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: mode === 'shot' ? 'no-preference' : 'reduce' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGE ' + e.message.slice(0, 300)));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  await p.addInitScript((s) => { if (!localStorage.getItem('market-power-settings-v1')) localStorage.setItem('market-power-settings-v1', JSON.stringify(s)); }, { quality: o.q ?? 'low', autoQuality: false, speed: 4, sound: false, tips: false, coach: false, mouseLook: false, flatBoard: !!o.flat });
  await p.goto(o.url ?? 'http://localhost:5221/');
  await p.waitForFunction(() => window.marketPower?.store, null, { timeout: 60000 });
  const only = o.only?.split(',');
  const list = (all) => Object.keys(all).filter((k) => !only || only.includes(k));
  const result = {};
  const look = async (k) => {
    if (mode === 'shot') { await p.screenshot({ path: `${out}${name}-${k}.png`, timeout: 100000 }); return; }
    if (mode === 'dump') {
      result[k] = await p.evaluate((props) => {
        const all = [];
        for (const e of document.querySelectorAll('#root *, body > .trick-sheet, body > .trick-sheet *')) {
          if (e.closest('svg') && e.tagName !== 'svg') continue;
          if (e.closest('.stage')) continue;
          const cs = getComputedStyle(e);
          const path = []; for (let x = e; x && x.id !== 'root' && x !== document.body; x = x.parentElement) path.unshift(`${x.tagName.toLowerCase()}${x.getAttribute('class') ? '.' + x.getAttribute('class').trim().replace(/\s+/g, '.') : ''}:${[...(x.parentElement?.children ?? [])].indexOf(x)}`);
          all.push([path.join('>'), props.map((q) => cs.getPropertyValue(q))]);
        }
        return all;
      }, PROPS);
      return;
    }
    const found = await p.evaluate(() => {
      const W = innerWidth, H = innerHeight, bad = [];
      const seen = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0' && r.right > 0 && r.bottom > 0 && r.x < W && r.y < H; };
      const nameOf = (e) => (e.className?.baseVal ?? String(e.className)).slice(0, 30) + ' "' + (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 28) + '"';
      const scroller = (e) => { for (let x = e.parentElement; x; x = x.parentElement) { const c = getComputedStyle(x); if (/auto|scroll/.test(c.overflowX + c.overflowY)) return x; } return null; };
      for (const e of document.querySelectorAll('button, a[href], input:not([type=checkbox]):not([type=radio]), select, label.toggle, .segmented label')) {
        if (!seen(e)) continue;
        const r = e.getBoundingClientRect(); const after = getComputedStyle(e, '::after');
        let w = r.width, h = r.height;
        if (after.content !== 'none' && after.position === 'absolute' && after.backgroundColor === 'rgba(0, 0, 0, 0)') { w = Math.max(w, parseFloat(after.width) || 0); h = Math.max(h, parseFloat(after.height) || 0); }
        if (w < 43.5 || h < 43.5) bad.push(`target ${Math.round(w)}x${Math.round(h)} ${nameOf(e)}`);
        const s = scroller(e);
        if (!s && (r.x < -1 || r.y < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push(`off ${Math.round(r.x)},${Math.round(r.y)} ${Math.round(w)}x${Math.round(h)} ${nameOf(e)}`);
        const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
        if (cx > 0 && cy > 0 && cx < W && cy < H && !document.querySelector('.modal-backdrop, .side-panel, .trick-sheet, .game-menu, .player-sheet, .tile-panel, .social-backdrop, .coach')) { const t = document.elementFromPoint(cx, cy); if (t && t !== e && !e.contains(t) && !t.contains(e) && !(s && !s.contains(t))) bad.push(`covered ${nameOf(e)} by ${nameOf(t)}`); }
      }
      const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const small = new Set();
      while (words.nextNode()) { const e = words.currentNode.parentElement; if (!words.currentNode.data.trim() || !e || e.closest('svg, script, style, .sr-only, #boot') || !seen(e)) continue; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 12) small.add(`text ${f}px ${nameOf(e)}`); if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'hidden' && e.clientWidth) small.add(`cut ${e.scrollWidth}>${e.clientWidth} ${nameOf(e)}`); }
      if (document.documentElement.scrollWidth > W + 1) bad.push('page wider than the screen');
      return [...new Set([...bad, ...small])];
    });
    console.log(`== ${k}: ${found.length ? '' : 'fine'}`); for (const f of found) console.log('  ' + f);
  };
  for (const k of list(MENU)) {
    if ((k === 'meet' || k === 'wardrobe') && o.flat && mode === 'dump' && false) continue;
    await p.evaluate((code) => { const store = window.marketPower.store, st = () => store.getState(); st().openPanel(null); (0, eval)('(function(store, st){' + code + '})')(store, st); }, MENU[k]);
    await p.waitForTimeout(k === 'meet' || k === 'wardrobe' ? 5000 : 700);
    await look(k);
  }
  if (list(STATES).length) {
    await p.evaluate(([set, seats]) => { const s = window.marketPower.store.getState(); s.openPanel(null); s.newGame({ seats: set.slice(0, seats).map((token, i) => ({ name: ['Zara', 'Ruby', 'Brick', 'Odile'][i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i ? ['ada', 'rex', 'penny'][i - 1] : null })), maxRounds: 10, simple: true, perks: true, dynamic: true, deal: true, seed: 11, tips: false }); }, [['rocket', 'diamond', 'bars', 'piggy'], +(o.seats ?? 4)]);
    if (!o.flat) await p.waitForFunction(() => window.__mpSeats?.every((s) => !s.actor || (s.actor.rig.model && s.born > 0.6 && s.fade > 0.98)), null, { timeout: 60000 }).catch(() => errs.push('bodies did not arrive'));
    await p.waitForTimeout(o.flat ? 300 : 800);
    await p.evaluate(() => { window.__first = structuredClone(window.marketPower.store.getState().game); });
    for (const k of list(STATES)) {
      const [code, then] = STATES[k];
      await p.evaluate(([base, code, then]) => {
        const store = window.marketPower.store, st = () => store.getState();
        document.querySelector('.wheel-close')?.click();
        for (let i = 0; i < 2; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        const g = structuredClone(window.__first);
        (0, eval)('(function(g, store, st){' + base + code + '})')(g, store, st);
        const own = (k, d) => Array.from({ length: 36 }, (_, i) => g.props[i]?.[k] ?? d);
        store.setState({ game: g, queue: [], playing: null, toasts: [], panel: null, selected: null, botAt: null, rush: false, visual: { ...st().visual, pos: g.players.map((x) => x.pos), cash: g.players.map((x) => x.cash), fund: g.fund, owner: own('owner', null), level: own('level', 0), mortgaged: own('mortgaged', false) } });
        if (then) setTimeout(() => (0, eval)('(function(store, st){' + then + '})')(store, st), 150);
      }, [base, code, then]);
      await p.waitForTimeout(+(o.wait ?? (o.flat ? 650 : 2200)));
      await look(k);
    }
  }
  if (mode === 'dump') fs.writeFileSync(`${out}${name}.json`, JSON.stringify(result));
  console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 6).join('\n') : 'no errors');
  await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
