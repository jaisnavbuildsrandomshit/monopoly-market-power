import { useEffect, useRef, useState } from 'react';
import { BET_KINDS, BET_LABEL, betChance, betEV, betPayout, maxStakeFor, MIN_STAKE, STAKE_STEP, type BetKind } from '../engine/sidebet';
import type { GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import '../styles/sidebet.css';
import { money } from './format';

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A small "Side bet" button for the action bar, with a compact popover. Only on your own preRoll. */
export function SideBet({ game }: { game: GameState }) {
  const dispatch = useGame((s) => s.dispatch);
  const me = game.players[game.current];
  const open_ = game.sideBet && game.sideBet.player === me.id ? game.sideBet : null;
  const maxStake = maxStakeFor(me.cash);
  const [open, setOpen] = useState(false);
  const [bet, setBet] = useState<BetKind>(open_?.bet ?? 'over');
  const [stake, setStake] = useState(open_?.stake ?? 20);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const shown = Math.min(Math.max(MIN_STAKE, stake), Math.max(MIN_STAKE, maxStake));

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    pop.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!pop.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const place = () => {
    if (dispatch({ type: 'SIDE_BET', bet, stake: shown }) === null) close();
  };
  const cancel = () => {
    if (open_) dispatch({ type: 'SIDE_BET', bet, stake: 0 });
    close();
  };
  const openIt = () => {
    if (open_) {
      setBet(open_.bet);
      setStake(open_.stake);
    }
    setOpen((o) => !o);
  };

  const ev = betEV(bet, shown);
  return (
    <span className="sidebet">
      <button
        ref={button}
        className={`btn ${open_ ? 'on' : ''}`}
        onClick={openIt}
        disabled={maxStake < MIN_STAKE}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={maxStake < MIN_STAKE ? 'You need at least $10 to bet' : 'Bet on the total of your next roll'}
      >
        {open_ ? `${BET_LABEL[open_.bet]} · ${money(open_.stake)}` : 'Side bet'}
      </button>
      {open ? (
        <div
          ref={pop}
          className="sidebet-pop"
          role="dialog"
          aria-label="Side bet on your next roll"
          onKeyDown={(e) => {
            e.stopPropagation(); // keep Space and Enter from rolling the dice
            if (e.key === 'Escape') {
              e.preventDefault();
              close();
            }
          }}
        >
          <div className="sidebet-bets" role="radiogroup" aria-label="Your bet">
            {BET_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={bet === k}
                className={`sidebet-opt ${bet === k ? 'on' : ''}`}
                onClick={() => setBet(k)}
              >
                <strong>{BET_LABEL[k]}</strong>
                <span>{pct(betChance(k))} chance</span>
                <span>Pays {betPayout(k)} to 1</span>
              </button>
            ))}
          </div>
          <div className="sidebet-stake">
            <span id="sidebet-stake-label">Stake</span>
            <button type="button" className="btn small" aria-label="Lower the stake by $10" disabled={shown <= MIN_STAKE} onClick={() => setStake(shown - STAKE_STEP)}>
              −
            </button>
            <output aria-labelledby="sidebet-stake-label" aria-live="polite">
              {money(shown)}
            </output>
            <button type="button" className="btn small" aria-label="Raise the stake by $10" disabled={shown >= maxStake} onClick={() => setStake(shown + STAKE_STEP)}>
              +
            </button>
          </div>
          <p className="sidebet-note">
            On average you lose {money(Math.round(-ev))} of every {money(shown)}. The house always wins.
          </p>
          <div className="sidebet-actions">
            <button type="button" className="btn" onClick={cancel}>
              No bet
            </button>
            <button type="button" className="btn primary" onClick={place}>
              Place bet
            </button>
          </div>
        </div>
      ) : null}
    </span>
  );
}
