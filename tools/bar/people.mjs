// The other guests: our own characters in other clothes, posed by the game itself and written out as plain meshes for
// scene.py. Start the game's dev server first.   URL=http://localhost:5191/ node people.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');

const out = new URL('./.cache/people/', import.meta.url);
mkdirSync(out, { recursive: true });
const rad = Math.PI / 180;
/** Somebody at (px, py) of a table that stands at (x, y) turned by r degrees; they face the table's front (0) or back (180). */
const by = ([x, y, r], px, py, face) => ({ x: x + px * Math.cos(r * rad) - py * Math.sin(r * rad), y: y + px * Math.sin(r * rad) + py * Math.cos(r * rad), rot: r + face });
/** A player on stool k of a blackjack table (scene.py puts five round each). */
const stool = (t, k) => { const a = -160 + k * 35; return by(t, 1.38 * Math.cos(a * rad), 0.3 + 1.38 * Math.sin(a * rad), a - 90); };
const SIT = 0.28, STAND = 0.382;
const sit = { up: SIT, mode: 'table' }, stand = { up: STAND, mode: 'stand' }, deal = { up: STAND - 0.2, mode: 'stand' };
const B1 = [0.1, 6.9, 0], B2 = [-2.9, 9.0, 12], B3 = [2.9, 9.1, -12], B4 = [-6.6, 8.4, 40], R1 = [-4.5, 5.3, 8], R2 = [4.4, 5.6, -10], C = [6.4, 8.3, 62];

const CROWD = [
  // Behind the tables.
  { who: 'vik', look: { outfit: 1, hair: 1, skin: 1, eyewear: 'none' }, clip: 'collect_odile', at: 1.5, ...deal, ...by(B1, 0, 0.78, 0) },
  { who: 'odile', look: { outfit: 2, hair: 2 }, clip: 'offer_odile', at: 1.4, ...deal, ...by(B2, 0, 0.78, 0) },
  { who: 'brick', look: { outfit: 1, hair: 0, skin: 3 }, clip: 'pay_brick', at: 1.0, ...deal, ...by(B3, 0, 0.82, 0) },
  { who: 'ruby', look: { outfit: 1, hair: 1, skin: 1 }, clip: 'offer_ruby', at: 1.2, ...deal, ...by(B4, 0, 0.78, 0) },
  { who: 'lucien', look: { outfit: 1, hair: 1 }, clip: 'offer_lucien', at: 1.5, ...deal, ...by(R1, -0.35, 1.02, 0) },
  { who: 'zara', look: { outfit: 1, skin: 2, hair: 2 }, clip: 'owed_zara', at: 1.9, ...deal, ...by(R2, -0.35, 1.02, 0) },
  // Round them.
  { who: 'zara', look: { outfit: 2, skin: 4, hair: 0 }, stance: 3, ...sit, ...stool(B1, 0) },
  { who: 'lucien', look: { outfit: 2, hair: 3 }, stance: 1, ...sit, ...stool(B1, 1) },
  { who: 'ruby', look: { outfit: 2, hair: 2, skin: 2 }, stance: 4, ...sit, ...stool(B1, 4) },
  { who: 'brick', look: { outfit: 2, hair: 6 }, stance: 1, ...sit, ...stool(B2, 1) },
  { who: 'odile', look: { outfit: 1, hair: 4 }, stance: 3, ...sit, ...stool(B2, 3) },
  { who: 'vik', look: { outfit: 2, hair: 4, skin: 2 }, stance: 1, ...sit, ...stool(B3, 1) },
  { who: 'ruby', look: { outfit: 3, hair: 0 }, stance: 2, ...sit, ...stool(B3, 2) },
  { who: 'lucien', look: { outfit: 3, hair: 0, skin: 4 }, stance: 3, ...sit, ...stool(B4, 2) },
  { who: 'zara', look: { outfit: 3, skin: 1, hair: 4 }, clip: 'yelp_zara', at: 0.5, ...sit, ...by(R1, -0.1, -1.05, 180) },
  { who: 'vik', look: { outfit: 3, hair: 6, skin: 0 }, clip: 'clap_vik', at: 0.6, ...sit, ...by(R1, 0.7, -1.0, 180) },
  { who: 'odile', look: { outfit: 3, hair: 0, skin: 3 }, stance: 0, ...sit, ...by(R1, 1.0, 1.0, 0) },
  { who: 'brick', look: { outfit: 3, hair: 1, skin: 1 }, stance: 5, ...sit, ...by(R2, 0.7, -1.0, 180) },
  { who: 'ruby', look: { outfit: 2, hair: 4, skin: 0 }, stance: 3, ...sit, ...by(R2, -0.1, -1.05, 180) },
  // Dice: the only table where anybody shouts.
  { who: 'brick', look: { outfit: 0, hair: 0, skin: 4, hat: 'cowboy' }, clip: 'victory_brick', at: 0.6, ...stand, ...by(C, 0.3, 1.25, 0) },
  { who: 'zara', look: { outfit: 0, skin: 0, hair: 3 }, clip: 'yelp_zara', at: 0.5, ...stand, ...by(C, -0.7, 1.2, 0) },
  { who: 'vik', look: { outfit: 0, hair: 0, skin: 3 }, clip: 'ouch_vik', at: 0.6, ...stand, ...by(C, 1.2, 1.15, 0) },
  { who: 'lucien', look: { outfit: 0, hair: 4 }, clip: 'clap_lucien', at: 0.6, ...stand, ...by(C, -0.4, -1.25, 180) },
  // At the machines.
  { who: 'odile', look: { outfit: 2, hair: 1 }, clip: 'buy_odile', at: 0.55, ...sit, x: -9.95, y: 5.62, rot: -90 },
  { who: 'brick', look: { outfit: 2, hair: 4, skin: 2, hat: 'fedora' }, clip: 'hurry_brick', at: 0.45, ...sit, x: -9.95, y: 7.9, rot: -90 },
  { who: 'ruby', look: { outfit: 3, hair: 3, skin: 1 }, clip: 'scheme_ruby', at: 0.7, ...sit, x: 9.95, y: 5.62, rot: 90 },
  { who: 'zara', look: { outfit: 1, skin: 5, hair: 0 }, clip: 'victory_zara', at: 0.4, ...stand, x: 9.7, y: 7.14, rot: 90 },
  { who: 'lucien', look: { outfit: 1, hair: 6 }, clip: 'ouch_lucien', at: 0.8, ...sit, x: 8.51, y: 10.3, rot: 180 },
  { who: 'vik', look: { outfit: 1, hair: 2, skin: 1 }, clip: 'pay_vik', at: 1.4, ...sit, x: -7.75, y: 10.3, rot: 180 },
  { who: 'odile', look: { outfit: 0, hair: 5 }, clip: 'buy_odile', at: 0.55, ...sit, x: -9.27, y: 10.3, rot: 180 },
  // Two at the window with their backs to it all.
  { who: 'ruby', look: { outfit: 1, hair: 0 }, stance: 1, ...stand, x: 2.05, y: 11.75, rot: 176 },
  { who: 'lucien', look: { outfit: 2, hair: 0 }, stance: 1, ...stand, x: 2.75, y: 11.8, rot: 196 },
];

const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const N = 8;
const list = CROWD.map((c, n) => ({ ...c, id: n }));
const groups = Array.from({ length: Math.ceil(list.length / N) }, (_, i) => list.slice(i * N, i * N + N));
const index = [];
await Promise.all(groups.map(async (g) => {
  const p = await b.newPage({ viewport: { width: 400, height: 300 } });
  p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 300)));
  const cast = g.map(({ who, look, clip, at, stance, mode }) => ({ who, look, clip: clip ?? 'none', at: at ?? 0.5, stance: stance ?? 0, mode }));
  await p.goto(`${process.env.URL ?? 'http://localhost:5191/'}people.html?grab=1&detail=lite&w=96&h=96&cast=${encodeURIComponent(JSON.stringify(cast))}`, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => document.body.dataset.done, null, { timeout: 170000 });
  const got = await p.evaluate(() => window.__grabbed);
  got.forEach((person, k) => {
    const c = g[k];
    const parts = person.parts.map((q, n) => {
      const files = {};
      for (const key of ['pos', 'idx', 'vc', 'uv']) {
        files[key] = `${c.id}_${n}_${key}.bin`;
        writeFileSync(new URL(files[key], out), Buffer.from(q[key], 'base64'));
      }
      return { mat: q.mat, color: q.color, metal: q.metal, rough: q.rough, clear: q.clear, ...files };
    });
    index.push({ id: c.id, who: c.who, x: c.x, y: c.y, rot: c.rot, up: c.up, parts });
  });
  await p.close();
}));
await b.close();
index.sort((a, c) => a.id - c.id);
writeFileSync(new URL('crowd.json', out), JSON.stringify(index));
console.log(index.length, 'people', index.reduce((n, p) => n + p.parts.length, 0), 'pieces');
