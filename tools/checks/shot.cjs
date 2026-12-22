// Pictures of the running game, saved to tools/checks/out (or $OUT). $URL is the page (default: npm run preview, see docs).
// node shot.cjs <set 0|1|2> <quality> "name|opts" ["name|opts" ...]   opts: k=v&k=v
//   cam=fov,pitch,eyeY,eyeZ  hud=1  dev=1 (owned, built board)  ev=wheel@0.8,slot=3 | duel@0.7  w,h  drag=dx,dy  clip=name  wait=ms  view=top  look=x,y,z,fov (free camera)  sel=n
const { chromium } = require('playwright');
const S = (process.env.OUT ?? require('path').join(__dirname, 'out')) + '/';
require('fs').mkdirSync(S, { recursive: true });
(async () => {
  const [set, qual, ...jobs] = process.argv.slice(2);
  const t0 = Date.now(), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const sets = [['rocket', 'diamond', 'bars', 'piggy'], ['bars', 'gear', 'crown', 'rocket'], ['diamond', 'crown', 'rocket', 'gear']];
  const ctx = await b.newContext({ viewport: { width: 256, height: 144 } });
  await ctx.addInitScript((q) => { localStorage.setItem('market-power-settings-v1', JSON.stringify({ quality: q, autoQuality: false, speed: 1, sound: false, tips: false, mouseLook: false })); }, qual);
  const p = await ctx.newPage();
  const log = [];
  p.on('pageerror', (e) => log.push('PAGE ' + e.message.slice(0, 400)));
  p.on('console', (m) => (m.type() === 'error' || (m.type() === 'warning' && /shader|THREE/i.test(m.text()))) && log.push(m.text().slice(0, 500)));
  await p.goto(process.env.URL ?? 'http://localhost:4173/');
  await p.waitForFunction(() => (window.marketPower?.store.getState().now ?? 0) > 0, null, { timeout: 60000 });
  await p.evaluate((set) => window.marketPower.store.getState().newGame({ seats: set.map((token, i) => ({ name: ['You', 'Ada', 'Rex', 'Penny'][i], color: ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5'][i], token, bot: i ? ['ada', 'rex', 'penny'][i - 1] : null })), maxRounds: 10, simple: true, seed: 11, tips: false }), sets[+set]);
  await p.waitForFunction(() => window.__mpSeats?.every((s) => !s.actor || (s.actor.rig.model && s.born > 0.6 && s.fade > 0.98)), null, { timeout: 45000 }).catch(() => log.push('bodies did not arrive'));
  console.log('loaded', sec());
  const hide = await p.addStyleTag({ content: 'html:not(.hud) body *{visibility:hidden!important} html:not(.hud) canvas{visibility:visible!important}' });
  for (const job of jobs) {
    const [name, o = ''] = job.split('|');
    const q = Object.fromEntries(o.split('&').filter(Boolean).map((x) => x.split('=')));
    // Anything of the first turn that is still playing goes by first.
    await p.evaluate((q) => {
      document.documentElement.classList.toggle('hud', !!q.hud);
      const st = window.marketPower.store;
      if (q.cam) { const [fov, pitch, eyeY, eyeZ] = q.cam.split(',').map(Number); Object.assign(window.__mpSeated, { fov, pitch, eyeY, eyeZ, yaw: +(q.yaw ?? 0) }); }
      if (q.view) st.getState().updateSettings({ view: q.view });
      if (q.dev) {
        const g = structuredClone(st.getState().game);
        const own = { 1: [0, 2], 3: [0, 3], 5: [1, 0], 6: [1, 1], 7: [1, 2], 8: [1, 4], 10: [2, 0], 11: [3, 0], 12: [2, 0], 13: [0, 0], 14: [2, 0], 15: [3, 5], 16: [3, 3], 17: [3, 1], 19: [0, 1], 21: [2, 0], 22: [1, 0], 24: [2, 3], 25: [2, 5], 26: [2, 4], 28: [0, 0], 30: [3, 0], 33: [1, 0] };
        for (const [i, [owner, level]] of Object.entries(own)) g.props[i] = { ...g.props[i], owner, level };
        const pos = [6, 13, 22, 30]; g.players.forEach((pl, i) => { pl.pos = pos[i]; pl.cash = [2150, 640, 1480, 3300][i]; });
        g.fund = 450;
        st.setState({ game: g, queue: [], playing: null, visual: { ...st.getState().visual, pos, cash: g.players.map((x) => x.cash), fund: 450, owner: Array.from({ length: 36 }, (_, i) => g.props[i]?.owner ?? null), level: Array.from({ length: 36 }, (_, i) => g.props[i]?.level ?? 0), mortgaged: Array.from({ length: 36 }, (_, i) => !!g.props[i]?.mortgaged) } });
      }
      if (q.last) { const g = structuredClone(st.getState().game); g.dynamic = true; g.maxRounds = 12; g.round = 12; st.setState({ game: g }); }
      if (q.ev) {
        const [t, f] = q.ev.split('@'); const D = 90; const now = performance.now();
        const ev = t === 'wheel' ? { t: 'wheel', slot: +(q.slot ?? 5), event: q.kind ?? 'jackpot', group: null, round: 2 } : t === 'duel' ? { t: 'duel', player: 0, owner: 2, d: [5, 2], rent: 90, result: 'win' } : t === 'gameOver' ? { t, winner: +(q.winner ?? 1), reason: '' } : t === 'dice' ? { t: 'dice', player: +(q.who ?? 0), d: [3, 4], doubles: false } : { t };
        if (q.play) { st.getState().updateSettings({ speed: 0.25 }); st.setState({ queue: [ev], playing: null }); }
        else st.setState({ queue: [], playing: { id: 5000 + Math.floor(Math.random() * 1000), event: ev, start: now - +f * D * 1000, dur: D } });
      } else if (!q.keep) st.setState({ queue: [], playing: null });
      if (q.deal) {
        st.getState().updateSettings({ speed: 0.25 });
        st.setState({ playing: null, queue: [[0, 3], [1, 6], [2, 10], [3, 15], [0, 33], [1, 26], [2, 22], [3, 32]].map(([player, space]) => ({ t: 'deal', player, space })) });
      }
      if (q.sel) st.getState().select(+q.sel);
      if (q.mood) window.__mpSeats.forEach((s) => s.actor?.feel(q.mood, 99999));
      if (q.sp) st.getState().updateSettings({ speed: +q.sp });
      if (q.clip) window.__mpSeats.forEach((s) => s.actor?.play(q.clip, true));
      window.__mpHold = q.look ? q.look.split(',').map(Number) : null;
    }, q);
    await p.waitForTimeout(+(q.wait ?? 1400));
    await p.setViewportSize({ width: +(q.w ?? 1200), height: +(q.h ?? 675) });
    if (q.drag) {
      const [dx, dy] = q.drag.split(',').map(Number);
      await p.evaluate(([dx, dy]) => {
        const c = document.querySelector('canvas');
        const ev = (t, x, y) => new PointerEvent(t, { pointerId: 1, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, buttons: 1 });
        c.dispatchEvent(ev('pointerdown', 600, 300));
        for (let i = 1; i <= 10; i++) window.dispatchEvent(ev('pointermove', 600 + (dx * i) / 10, 300 + (dy * i) / 10));
        window.dispatchEvent(ev('pointerup', 600 + dx, 300 + dy));
      }, [dx, dy]);
    }
    await p.waitForTimeout(+(q.settle ?? 2200));
    await p.screenshot({ path: `${S}${name}.png`, timeout: 120000 });
    if (q.gz) console.log(name, JSON.stringify(await p.evaluate(() => ({ gaze: window.__mpGaze.gaze.toArray().map((v) => +v.toFixed(1)) }))));
    if (q.dbg) console.log(name, JSON.stringify(await p.evaluate(() => window.__mpSeats.map((s) => s.actor && { id: s.actor.member.id, look: s.actor.idleLook.kind, at: s.actor.idleLook.point.toArray().map(Math.round), clip: s.actor.clip?.name, eye: +s.actor.eyePitch.toFixed(2), head: +s.actor.lookPitch.toFixed(2), lid: +s.actor.face.lid.toFixed(2), bl: +s.actor.rig.pose.face.blinkL.toFixed(2), mood: s.actor.expr ?? s.actor.mood }))));
    await p.setViewportSize({ width: 256, height: 144 });
    console.log(name, sec());
  }
  console.log(log.slice(0, 6).join('\n') || 'no errors');
  await b.close();
})();
