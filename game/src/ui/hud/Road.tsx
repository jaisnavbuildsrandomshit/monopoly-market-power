import { useEffect, useMemo, useRef, useState } from 'react';
import { SPACES } from '../../engine/board';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { loadJSON, saveJSON } from '../../store/persist';
import { IconClose, IconRoad, TokenIcon } from '../icons';
import { oddsOf, roadAhead, type Stop } from './ahead';

const KEY = 'market-power-road-v1';

const SAYS: Record<Stop['kind'], (s: Stop) => string> = {
  sale: (s) => `for sale, ${s.label}`,
  pay: (s) => (s.amount ? `costs you $${s.amount}` : 'you go to court'),
  gain: (s) => `brings you $${s.amount}`,
  mine: () => 'yours',
  safe: (s) => s.label,
};

/** Where the next throw can take you: every total from two to twelve, how likely it is and what waits there. */
export function Road({ game }: { game: GameState }) {
  const me = game.current;
  const stops = useMemo(() => roadAhead(game, me), [game, me]);
  const [open, setOpen] = useState(() => loadJSON<{ open: boolean }>(KEY, { open: true }).open);
  const selected = useGame((s) => s.selected);
  const select = useGame((s) => s.select);
  const list = useRef<HTMLOListElement>(null);
  // Where they do not all fit, seven is in the middle: that is where you will most likely go.
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [open, me]);
  const show = (on: boolean) => {
    setOpen(on);
    saveJSON(KEY, { open: on });
  };
  if (!open)
    return (
      <button className="road-tab" onClick={() => show(true)}>
        <IconRoad size={18} /> Road ahead
      </button>
    );
  return (
    <section className="road" aria-label="Where the dice can take you">
      <ol ref={list}>
        {stops.map((s) => (
          <li key={s.total}>
            <button
              className={`stop ${s.kind} ${selected === s.space ? 'on' : ''}`}
              style={{ ['--band' as string]: s.color, ['--odds' as string]: s.ways / 6, ['--pc' as string]: s.owner !== null ? game.players[s.owner].color : undefined }}
              aria-label={`${s.total}, ${oddsOf(s.ways)}: ${SPACES[s.space].name}, ${SAYS[s.kind](s)}`}
              onClick={() => select(selected === s.space ? null : s.space)}
            >
              <i className="stop-odds">
                <b>{s.total}</b>
              </i>
              <span className="stop-name">{s.name}</span>
              <span className="stop-cost">{s.label}</span>
              {s.owner !== null && s.owner !== me ? (
                <i className="stop-owner">
                  <TokenIcon kind={game.players[s.owner].token} size={13} />
                </i>
              ) : null}
            </button>
          </li>
        ))}
      </ol>
      <button className="road-fold" aria-label="Fold the road away" title="Fold away" onClick={() => show(false)}>
        <IconClose size={14} />
      </button>
    </section>
  );
}
