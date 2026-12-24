import { useEffect, useState } from 'react';
import { PERSONALITIES } from '../../engine/ai';
import { awardBreakdown, awardInputFor, awardKey, localSeatOf, useProfile } from '../../cosmetics/profile';
import { useOnline } from '../../net/online';
import { GROUP_IDS } from '../../engine/board';
import { CONCEPT_IDS, CONCEPTS } from '../../engine/concepts';
import { netWorth, ownsGroup } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { useGame, type Quality } from '../../store/gameStore';
import { ShiftChart, WorthChart } from '../charts/Charts';
import { money } from '../format';
import { agree } from '../grammar';
import { IconClose } from '../icons';
import { Portrait } from '../Portrait';

export function CodexPanel() {
  const game = useGame((s) => s.game);
  const focus = useGame((s) => s.codexFocus);
  const openPanel = useGame((s) => s.openPanel);
  const unlocked = new Set(game?.concepts ?? []);
  const [open, setOpen] = useState<string | null>(focus ?? null);
  const current = open ? CONCEPTS[open] : null;
  return (
    <aside className="side-panel codex" aria-label="Econ codex">
      <header>
        <div>
          <span className="kicker">{game ? `${unlocked.size} of ${CONCEPT_IDS.length} met in this game` : `${CONCEPT_IDS.length} concepts`}</span>
          <h3>Econ codex</h3>
        </div>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      {current && open ? (
        <article className="concept">
          <button className="link" onClick={() => setOpen(null)}>
            All concepts
          </button>
          <h4>{current.title}</h4>
          <p>{current.body}</p>
          <p className="in-game">
            <strong>In this game:</strong> {current.inGame}
          </p>
          {current.graph !== 'none' ? <ShiftChart kind={current.graph} height={200} /> : null}
        </article>
      ) : (
        <ul className="concept-list">
          {CONCEPT_IDS.map((id) => (
            <li key={id}>
              <button className={`concept-row ${unlocked.has(id) ? 'met' : ''}`} onClick={() => setOpen(id)}>
                <span className="dot" aria-hidden />
                {CONCEPTS[id].title}
                {game && unlocked.has(id) ? <span className="met-tag">met</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}

const QUALITIES: { id: Quality; label: string; note: string }[] = [
  { id: 'insane', label: 'Insane', note: 'Full-resolution light shafts, 8x MSAA, every effect' },
  { id: 'ultra', label: 'Ultra', note: 'Full-resolution AO, 4K shadows' },
  { id: 'high', label: 'High', note: 'Bloom, AO, reflections' },
  { id: 'medium', label: 'Medium', note: 'Bloom, no AO' },
  { id: 'low', label: 'Low', note: 'No post effects' },
];

export function SettingsPanel() {
  const settings = useGame((s) => s.settings);
  const update = useGame((s) => s.updateSettings);
  const openPanel = useGame((s) => s.openPanel);
  const quit = useGame((s) => s.quit);
  const inGame = useGame((s) => !!s.game);
  const [confirm, setConfirm] = useState(false);
  return (
    <aside className="side-panel settings" aria-label="Settings">
      <header>
        <h3>Settings</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <label className="toggle">
        <input type="checkbox" checked={settings.flatBoard} onChange={e => update({ flatBoard: e.target.checked })}/>
        <span>Use a 2D board map to save graphics power</span>
      </label>
      <fieldset className="segmented stack" aria-label="Graphics quality">
        <legend>Graphics</legend>
        {QUALITIES.map((q) => (
          <label key={q.id} className={settings.quality === q.id ? 'on' : ''}>
            <input type="radio" name="quality" id={`quality-${q.id}`} checked={settings.quality === q.id} onChange={() => update({ quality: q.id, autoQuality: false })} />
            <strong>{q.label}</strong>
            <span>{q.note}</span>
          </label>
        ))}
      </fieldset>
      <label className="toggle">
        <input id="set-auto" type="checkbox" checked={settings.autoQuality} onChange={(e) => update({ autoQuality: e.target.checked })} />
        <span>Lower the quality automatically if frames drop</span>
      </label>
      <fieldset className="segmented" aria-label="Speed">
        <legend>Animation speed</legend>
        {[1, 2, 4].map((v) => (
          <label key={v} className={settings.speed === v ? 'on' : ''}>
            <input type="radio" name="speed" id={`speed-${v}`} checked={settings.speed === v} onChange={() => update({ speed: v })} />
            <strong>{v}×</strong>
          </label>
        ))}
      </fieldset>
      <label className="toggle">
        <input id="set-sound" type="checkbox" checked={settings.sound} onChange={(e) => update({ sound: e.target.checked })} />
        <span>Sound effects</span>
      </label>
      <label className="toggle">
        <input id="set-music" type="checkbox" checked={settings.music} onChange={(e) => update({ music: e.target.checked })} />
        <span>Lounge music</span>
      </label>
      <label className="toggle">
        <input id="set-ambience" type="checkbox" checked={settings.ambience} onChange={(e) => update({ ambience: e.target.checked })} />
        <span>Bar ambience</span>
      </label>
      <div className="volumes">
        {(
          [
            ['master', 'Master volume'],
            ['effects', 'Effects'],
            ['music', 'Music'],
            ['ambience', 'Ambience'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="field slider-field">
            <span>
              {label} {Math.round(settings.volumes[key] * 100)}%
            </span>
            <input
              id={`vol-${key}`}
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volumes[key]}
              onChange={(e) => update({ volumes: { ...settings.volumes, [key]: Number(e.target.value) } })}
            />
          </label>
        ))}
      </div>
      <label className="toggle">
        <input id="set-tips" type="checkbox" checked={settings.tips} onChange={(e) => update({ tips: e.target.checked })} />
        <span>Teaching tips</span>
      </label>
      <label className="toggle">
        <input id="set-coach" type="checkbox" checked={settings.coach} onChange={(e) => update({ coach: e.target.checked })} />
        <span>First-game tips from the dealer</span>
      </label>
      <label className="toggle">
        <input id="set-mouselook" type="checkbox" checked={settings.mouseLook} onChange={(e) => update({ mouseLook: e.target.checked })} />
        <span>Mouse look (your head follows the mouse)</span>
      </label>
      <label className="toggle">
        <input id="set-pranks" type="checkbox" checked={settings.pranks !== false} onChange={(e) => update({ pranks: e.target.checked })} />
        <span>Table pranks (throwing things at each other)</span>
      </label>
      <label className="toggle">
        <input id="set-motion" type="checkbox" checked={settings.reduceMotion} onChange={(e) => update({ reduceMotion: e.target.checked })} />
        <span>Reduce motion</span>
      </label>
      {inGame ? (
        confirm ? (
          <button className="btn danger" onClick={quit}>
            Leave the game (it stays saved)
          </button>
        ) : (
          <button className="btn ghost" onClick={() => setConfirm(true)}>
            Quit to title
          </button>
        )
      ) : null}
    </aside>
  );
}

export function HelpPanel() {
  const openPanel = useGame((s) => s.openPanel);
  return (
    <aside className="side-panel help" aria-label="How to play">
      <header>
        <h3>How to play</h3>
        <button className="icon-btn" onClick={() => openPanel(null)} aria-label="Close">
          <IconClose />
        </button>
      </header>
      <ol className="steps">
        <li>
          <strong>The opening deal.</strong> Everybody starts with two firms of about equal worth. Turn it off in the game setup for a slower start.
        </li>
        <li>
          <strong>Roll and move.</strong> Doubles roll again; three doubles in a row send you to Antitrust Court.
        </li>
        <li>
          <strong>Buy firms or auction them.</strong> Decline a purchase and everyone submits one sealed bid. The winner pays the second-highest bid.
        </li>
        <li>
          <strong>Play your tricks.</strong> The cards above the buttons are yours, one a turn: cut a rival’s power, take over a firm, pick your next roll. Payday brings another, or two if you are last. A good lawyer stops the next trick aimed at whoever holds one, and nobody forgets who played what.
        </li>
        <li>
          <strong>Use your signature skill.</strong> Every character has one big move, from round 2 on: the gold medal next to your cards. Zara flies twice, Ruby lifts a card, Brick triples his rents, Vik builds anywhere at half price, Odile takes half of a rival’s rents, and Lucien taxes everybody. Then it recharges for two to four rounds. Your rivals use theirs on you.
        </li>
        <li>
          <strong>Market structure sets prices.</strong> While any firm in an industry is unowned, rent stays at the competitive price. Split an industry with rivals and you are an oligopoly: collude or compete. Own all of it and you are a monopoly.
        </li>
        <li>
          <strong>Monopolies set their price</strong> on a live demand curve. Profit from the wider market peaks where marginal revenue equals marginal cost; pricing higher squeezes rivals but loses profit and builds regulatory heat.
        </li>
        <li>
          <strong>Build plants</strong> on monopolies to raise rent. Each plant has upkeep at payday, and after the third, returns diminish.
        </li>
        <li>
          <strong>Payday</strong> at Opening Bell: $200 wage plus economic profit, minus upkeep. Open markets earn zero economic profit.
        </li>
        <li>
          <strong>Grow early.</strong> With opening firms and table events, use one expansion in rounds 2–4. Plants add 15% to developed rents. Two different visitors in a round earn you $35. Every third round, supply three industries for $60.
        </li>
        <li>
          <strong>Watch the Market Wheel.</strong> It spins every round and changes one thing for everybody, from double rents to business grants. Whoever runs away with the lead gets a bounty on their head.
        </li>
        <li>
          <strong>Mind the regulator</strong> (full rules only). At 100 heat you are fined, sent to court and put under a consent decree.
        </li>
        <li>
          <strong>Win</strong> by being the last firm standing, or the richest when the last round ends. In that round every rent is doubled.
        </li>
      </ol>
      <p className="note">You sit at your own side of the table. Move the mouse or drag to look around, scroll or pinch to lean in, R looks back at the board and V stands you up over the table. Grab the dice, shake them and throw them, or just press Roll dice.</p>
      <p className="note">Keys: Space rolls or ends your turn (and hurries your rivals along), B buys, A sends to auction, Esc closes a panel, C opens the codex.</p>
    </aside>
  );
}

function awards(game: GameState) {
  const live = game.players;
  const top = (score: (p: GameState['players'][number]) => number, min = 1) => {
    const best = [...live].sort((a, b) => score(b) - score(a))[0];
    return best && score(best) >= min ? best : null;
  };
  const big = top(p => p.stats.largestInvoice?.amount ?? 0);
  const deal = top(p => p.stats.bestSaving?.amount ?? 0);
  const invoice = big?.stats.largestInvoice;
  const saving = deal?.stats.bestSaving;
  const list: { title: string; who: GameState['players'][number] | null; why: string }[] = [
    { title: 'Largest rent', who: big, why: invoice ? `Round ${invoice.round} · ${invoice.reason} · ${money(invoice.amount)}` : '' },
    { title: 'Best bargain', who: deal, why: saving ? `Round ${saving.round} · ${saving.firm} for ${money(saving.amount)} below list` : '' },
    { title: 'Monopolist', who: top((p) => GROUP_IDS.filter((g) => ownsGroup(game, p.id, g)).length), why: 'Most industries controlled at the end' },
    { title: 'Cartel breaker', who: top((p) => p.stats.defections), why: 'Undercut colluding rivals most often' },
    { title: 'Deadweight champion', who: top((p) => p.stats.dwl, 5), why: 'Destroyed the most surplus with high prices' },
    { title: 'Public spirit', who: top((p) => p.stats.taxesPaid, 50), why: 'Paid the most into the Public Fund' },
  ];
  return list.filter((a) => a.who);
}

function Highlights({game}: {game: GameState}) {
  const list = awards(game);
  const reduced = useGame(s => s.settings.reduceMotion);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || reduced || at >= list.length - 1) return;
    const timer = window.setTimeout(() => setAt(i => i + 1), 3600);
    return () => window.clearTimeout(timer);
  }, [at, paused, reduced, list.length]);
  const item = list[at];
  if (!item?.who) return null;
  return <section aria-label="Match highlights" className="reel">
    <Portrait kind={item.who.token} />
    <div aria-live="polite"><small>{item.title} · {at + 1}/{list.length}</small>
      <strong>{item.who.name}</strong><span>{item.why}</span></div>
    {list.length > 1 && <>
      {!reduced && at + 1 < list.length && <button className="btn" onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'}</button>}
      <button className="btn" onClick={() => { setPaused(true); setAt((at+1)%list.length); }}>Next</button>
    </>}
  </section>;
}

export function GameOver({ game }: { game: GameState }) {
  const quit = useGame((s) => s.quit);
  const goto = useGame((s) => s.goto);
  const rematch = useGame((s) => s.rematch);
  const openPanel = useGame((s) => s.openPanel);
  const ranked = [...game.players].sort((a, b) => netWorth(game, b.id) - netWorth(game, a.id) || Number(a.bankrupt) - Number(b.bankrupt));
  const winner = game.winner !== null ? game.players[game.winner] : ranked[0];
  const reason = [...game.log].reverse().find((l) => l.text.includes('wins'))?.text ?? '';
  // Chips for the person at this device, paid once per game.
  const online = useOnline((s) => s.mySeat);
  const role = useOnline((s) => s.role);
  const favourite = useProfile((s) => s.favourite);
  const mine = localSeatOf(game, favourite, role === 'local' ? null : online);
  const input = mine === null ? null : awardInputFor(game, mine, winner.id === mine);
  const breakdown = input ? awardBreakdown(input) : null;
  const [counted, setCounted] = useState<boolean | null>(null);
  useEffect(() => {
    if (input) {
      const paid = useProfile.getState().award(awardKey(game), input) !== null;
      setCounted((was) => was === true || paid);
    }
  }, [game.seed, game.round]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="modal-backdrop">
      <section className="modal wide gameover" role="dialog" aria-modal="true" aria-labelledby="go-title" style={{ ['--tone' as string]: winner.color }}>
        <span className="kicker">Game over · round {Math.min(game.round, game.maxRounds ?? game.round)}</span>
        <h2 id="go-title">
          <Portrait kind={winner.token} badge /> {winner.name === 'You' ? 'You win!' : `${winner.name} wins`}
        </h2>
        <p>{agree(reason)}</p>
        <div className="results-grid">
        <ol className="standings">
          {ranked.map((p, k) => (
            <li key={p.id} style={{ ['--pc' as string]: p.color }}>
              <span className="rank">{k + 1}</span>
              <Portrait kind={p.token} badge />
              <strong>{p.name}</strong>
              <span className="who">{p.bot ? PERSONALITIES[p.bot].title : 'Person'}</span>
              <span className="worth">{p.bankrupt ? 'Bankrupt' : money(netWorth(game, p.id))}</span>
            </li>
          ))}
        </ol>
        <WorthChart series={game.players.map((p) => ({ name: p.name, color: p.color, values: p.history.length > 1 ? p.history : [p.history[0] ?? 1500, p.history[0] ?? 1500] }))} />
        </div>
        <Highlights game={game} />
        {breakdown && breakdown.total > 0 ? (
          <div className="chips-earned" aria-label="Chips earned">
            <strong>
              {counted !== false ? `You earned ${breakdown.total} chips` : `${breakdown.total} chips, already in your wardrobe`}
            </strong>
            <ul>
              {breakdown.lines.map((l) => (
                <li key={l.label}>
                  <span>{l.label}</span>
                  <b>+{l.amount}</b>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <p className="note">
          You met {game.concepts.length} of {CONCEPT_IDS.length} economics concepts this game.{' '}
          <button className="link" onClick={() => openPanel('codex')}>
            Review them in the codex
          </button>
        </p>
        <div className="modal-actions">
          {role === 'guest' ? <span className="note grow">The host can start a rematch: stay seated to play again.</span> : null}
          <button className="btn" onClick={quit}>
            {role === 'local' ? 'Title screen' : 'Leave the table'}
          </button>
          {role === 'local' ? (
            <button
              className="btn"
              onClick={() => {
                quit();
                goto('setup');
              }}
            >
              Change the table
            </button>
          ) : null}
          {role === 'guest' ? null : (
            <button className="btn primary" onClick={() => (role === 'host' ? useOnline.getState().start(game.maxRounds) : rematch())}>
              Rematch
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
