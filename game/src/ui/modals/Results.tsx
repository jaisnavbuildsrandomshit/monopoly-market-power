import { useEffect, useState } from 'react';
import { PERSONALITIES } from '../../engine/ai';
import { awardBreakdown, awardInputFor, awardKey, localSeatOf, useProfile } from '../../cosmetics/profile';
import { useOnline } from '../../net/online';
import { GROUP_IDS } from '../../engine/board';
import { CONCEPT_IDS } from '../../engine/concepts';
import { netWorth, ownsGroup } from '../../engine/engine';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { WorthChart } from '../charts/Charts';
import { money } from '../format';
import { agree } from '../grammar';
import { Portrait } from '../Portrait';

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
