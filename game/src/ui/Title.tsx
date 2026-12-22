import { useEffect, useMemo, useState } from 'react';
import { PERSONALITIES } from '../engine/ai';
import { PERKS } from '../engine/perks';
import type { PersonalityId, SeatConfig, TokenKind } from '../engine/types';
import { useGame } from '../store/gameStore';
import { loadGame } from '../store/persist';
import { TOKEN_KINDS, TOKEN_LABEL } from '../engine/tokens';
import { CAST } from '../three/characters/cast';
import { IconBook, IconHelp } from './icons';
import { Portrait } from './Portrait';
import { sfx } from '../audio/sfx';
import { openWardrobe } from '../cosmetics/nav';
import { useProfile } from '../cosmetics/profile';
import { nearestFreeToken } from '../cosmetics/lobby';
import { botLook } from '../cosmetics/profile';
import { quickGameSeats, type DressedSeat } from '../cosmetics/seats';

export const PLAYER_COLORS = ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5', '#b18cff', '#ff7ab6'];
const BOT_IDS = Object.keys(PERSONALITIES) as PersonalityId[];

export function Title() {
  const goto = useGame((s) => s.goto);
  const newGame = useGame((s) => s.newGame);
  const settings = useGame((s) => s.settings);
  const continueSaved = useGame((s) => s.continueSaved);
  const openPanel = useGame((s) => s.openPanel);
  const favourite = useProfile((s) => s.favourite);
  const saved = useMemo(() => loadGame(), []);
  const canContinue = !!saved && saved.phase !== 'gameOver';
  return (
    <main className="title-screen">
      <div className="company" aria-hidden="true">
        {(['gear', 'crown', 'piggy', 'bars', 'rocket', 'diamond'] as const).map(t => (
          <div className="cast-frame" key={t}><Portrait kind={t} /><span>{t === 'diamond' ? 'Vivienne' : CAST[t].name.split(' ').slice(0,2).join(' ')}</span></div>
        ))}
      </div>
      <div className="title-card">
        <div className="edition">The economics board game</div>
        <h1 className="wordmark">Market <span>Power</span></h1>
        <p className="tagline">Buy firms, build an industry and set your prices. Highest net worth wins.</p>
        <div className="title-actions">
          <button
            className="btn primary big"
            onClick={() => {
              sfx.unlock();
              sfx.play('fanfare');
              const me = useProfile.getState();
              const seed = Math.floor(Math.random() * 2 ** 31);
              newGame({
                seats: quickGameSeats({ name: me.name, token: me.favourite, look: me.looks[me.favourite] }, PLAYER_COLORS, seed),
                seed,
                maxRounds: 12,
                tips: settings.tips,
                simple: true,
                perks: true,
                dynamic: true,
                deal: true,
              });
            }}
          >
            Quick game
          </button>
          <button
            className="btn big"
            onClick={() => {
              sfx.unlock();
              sfx.play('click');
              goto('setup');
            }}
          >
            Custom game
          </button>
          <button
            className="btn big"
            onClick={() => {
              sfx.unlock();
              goto('online');
            }}
          >
            Play online
          </button>
          {canContinue ? (
            <button
              className="btn big"
              onClick={() => {
                sfx.unlock();
                continueSaved();
              }}
            >
              Continue round {saved!.round}
            </button>
          ) : null}
          <button
            className="btn big"
            onClick={() => {
              sfx.unlock();
              sfx.play('click');
              openWardrobe('title');
            }}
          >
            Wardrobe
          </button>
          <button className="btn ghost" onClick={() => openPanel('help')}>
            <IconHelp /> How to play
          </button>
          <button className="btn ghost" onClick={() => openPanel('codex')}>
            <IconBook /> Econ codex
          </button>
        </div>
        <p className="quick-note">Play as {CAST[favourite].name} against three rivals.<br />12 rounds · est. 6–8 minutes</p>

      </div>
    </main>
  );
}

interface Seat extends SeatConfig {
  key: number;
}

const DEFAULT_SEATS: Seat[] = [
  { key: 1, name: 'You', color: PLAYER_COLORS[0], token: 'rocket', bot: null },
  { key: 2, name: 'Ada', color: PLAYER_COLORS[1], token: 'diamond', bot: 'ada' },
  { key: 3, name: 'Rex', color: PLAYER_COLORS[2], token: 'bars', bot: 'rex' },
  { key: 4, name: 'Penny', color: PLAYER_COLORS[3], token: 'piggy', bot: 'penny' },
];

/** The setup form survives a trip to the dressing room. */
let draft: { seats: Seat[]; length: number; simple: boolean; perks: boolean; dynamic: boolean; deal: boolean } | null = null;

/** The usual four seats, with the player's favourite character and name in the first. */
function startingSeats(): Seat[] {
  const me = useProfile.getState();
  const taken: TokenKind[] = [me.favourite];
  return DEFAULT_SEATS.map((s, k) => {
    if (k === 0) return { ...s, name: me.name, token: me.favourite };
    const token = nearestFreeToken(s.token, taken);
    taken.push(token);
    return { ...s, token };
  });
}

const LENGTHS: { label: string; rounds: number | null; note: string }[] = [
  { label: 'Quick', rounds: 12, note: 'Est. 6–8 minutes' },
  { label: 'Standard', rounds: 25, note: 'Est. 12 minutes' },
  { label: 'Long', rounds: 40, note: 'Est. 20 minutes' },
  { label: 'Endless', rounds: null, note: 'Last firm standing' },
];

export function Setup() {
  const newGame = useGame((s) => s.newGame);
  const goto = useGame((s) => s.goto);
  const settings = useGame((s) => s.settings);
  const updateSettings = useGame((s) => s.updateSettings);
  const [seats, setSeats] = useState<Seat[]>(() => draft?.seats ?? startingSeats());
  const [length, setLength] = useState(draft?.length ?? 0);
  const [simple, setSimple] = useState(draft?.simple ?? true);
  const [perks, setPerks] = useState(draft?.perks ?? true);
  const [dynamic, setDynamic] = useState(draft?.dynamic ?? true);
  const [deal, setDeal] = useState(draft?.deal ?? true);
  useEffect(() => {
    draft = { seats, length, simple, perks, dynamic, deal };
  }, [seats, length, simple, perks, dynamic, deal]);
  const nextKey = useMemo(() => ({ n: 10 }), []);

  const update = (key: number, patch: Partial<Seat>) => setSeats((all) => all.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const used = (field: 'color' | 'token', value: string, key: number) => seats.some((s) => s.key !== key && s[field] === value);

  const addSeat = () => {
    const color = PLAYER_COLORS.find((c) => !seats.some((s) => s.color === c))!;
    const token = TOKEN_KINDS.find((t) => !seats.some((s) => s.token === t))!;
    const bot = BOT_IDS.find((b) => !seats.some((s) => s.bot === b)) ?? 'otto';
    setSeats((all) => [...all, { key: nextKey.n++, name: PERSONALITIES[bot].name, color, token, bot }]);
  };

  const start = () => {
    sfx.unlock();
    sfx.play('fanfare');
    const seed = Math.floor(Math.random() * 2 ** 31);
    const looks = useProfile.getState().looks;
    draft = null;
    newGame({
      seats: seats.map(({ name, color, token, bot }, k): DressedSeat => ({ name: name.trim() || `Player ${k + 1}`, color, token, bot, look: bot ? botLook(token, seed + k * 7919) : looks[token] })),
      seed,
      maxRounds: LENGTHS[length].rounds,
      tips: settings.tips,
      simple,
      perks,
      dynamic,
      deal,
    });
  };

  return (
    <main className="setup-screen">
      <section className="setup-card" aria-labelledby="setup-title">
        <header className="setup-head">
          <h2 id="setup-title">Custom game</h2>
          <p>Two to four seats. Play rivals with different economic personalities, or pass the device between friends.</p>
        </header>
        <ol className="seats">
          {seats.map((seat, k) => (
            <li key={seat.key} className="seat" style={{ ['--seat' as string]: seat.color }}>
              <div className="seat-row">
                <span className="seat-token" aria-hidden>
                  <Portrait kind={seat.token} badge />
                </span>
                <label className="field grow">
                  <span>Name</span>
                  <input id={`seat-name-${seat.key}`} value={seat.name} maxLength={14} onChange={(e) => update(seat.key, { name: e.target.value })} />
                </label>
                <label className="field">
                  <span>Played by</span>
                  <select
                    id={`seat-bot-${seat.key}`}
                    value={seat.bot ?? 'human'}
                    onChange={(e) => {
                      const v = e.target.value;
                      const bot = v === 'human' ? null : (v as PersonalityId);
                      update(seat.key, { bot, name: bot ? PERSONALITIES[bot].name : k === 0 ? 'You' : `Player ${k + 1}` });
                    }}
                  >
                    <option value="human">A person</option>
                    {BOT_IDS.map((b) => (
                      <option key={b} value={b}>
                        {PERSONALITIES[b].name}, {PERSONALITIES[b].title.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </label>
                {seats.length > 2 ? (
                  <button className="btn ghost small" onClick={() => setSeats((all) => all.filter((s) => s.key !== seat.key))} aria-label={`Remove ${seat.name}`}>
                    Remove
                  </button>
                ) : null}
              </div>
              <p className="seat-blurb seat-cast">
                Plays as <strong>{CAST[seat.token].name}</strong>, {CAST[seat.token].title}.{perks ? ` ${PERKS[seat.token].name}: ${PERKS[seat.token].text.charAt(0).toLowerCase()}${PERKS[seat.token].text.slice(1)}` : ''}
              </p>
              {seat.bot ? <p className="seat-blurb">{PERSONALITIES[seat.bot].blurb}</p> : (
                <p className="seat-blurb">
                  <button className="btn small" onClick={() => openWardrobe('setup', seat.token)}>
                    Dress up
                  </button>
                </p>
              )}
              <div className="seat-row pickers">
                <div className="picker faces" role="radiogroup" aria-label="Character">
                  {TOKEN_KINDS.map((t: TokenKind) => (
                    <button
                      key={t}
                      role="radio"
                      aria-checked={seat.token === t}
                      aria-label={`${TOKEN_LABEL[t]}: ${CAST[t].name}`}
                      title={`${TOKEN_LABEL[t]} · ${CAST[t].name}`}
                      className={`chip ${seat.token === t ? 'on' : ''}`}
                      disabled={used('token', t, seat.key)}
                      onClick={() => update(seat.key, { token: t })}
                    >
                      <Portrait kind={t} />
                    </button>
                  ))}
                </div>
                <div className="picker" role="radiogroup" aria-label="Colour">
                  {PLAYER_COLORS.map((c) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={seat.color === c}
                      aria-label={`Colour ${c}`}
                      className={`swatch ${seat.color === c ? 'on' : ''}`}
                      style={{ background: c }}
                      disabled={used('color', c, seat.key)}
                      onClick={() => update(seat.key, { color: c })}
                    />
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
        {seats.length < 4 ? (
          <button className="btn ghost" onClick={addSeat}>
            Add a seat
          </button>
        ) : null}
        <div className="setup-options">
          <fieldset className="segmented" aria-label="Game length">
            <legend>Game length</legend>
            {LENGTHS.map((l, k) => (
              <label key={l.label} className={length === k ? 'on' : ''}>
                <input type="radio" name="length" id={`length-${k}`} checked={length === k} onChange={() => setLength(k)} />
                <strong>{l.label}</strong>
                <span>{l.rounds ? `${l.rounds} rounds` : 'No limit'} · {l.note}</span>
              </label>
            ))}
          </fieldset>
          <label className="toggle">
            <input id="setup-simple" type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} />
            <span>Simple rules (no regulator, no cartels). Turn off for the full economics game.</span>
          </label>
          <label className="toggle">
            <input id="setup-perks" type="checkbox" checked={perks} onChange={(e) => setPerks(e.target.checked)} />
            <span>Character perks. Each high roller has one economic edge.</span>
          </label>
          <label className="toggle">
            <input id="setup-dynamic" type="checkbox" checked={dynamic} onChange={(e) => setDynamic(e.target.checked)} />
            <span>Table events. The Market Wheel, business grants, a bounty on the leader and a last round with double rents.</span>
          </label>
          <label className="toggle">
            <input id="setup-deal" type="checkbox" checked={deal} onChange={(e) => setDeal(e.target.checked)} />
            <span>Opening deal. Everybody starts with two firms, so the action starts at once.</span>
          </label>
          <label className="toggle">
            <input id="setup-tips" type="checkbox" checked={settings.tips} onChange={(e) => updateSettings({ tips: e.target.checked })} />
            <span>Explain the economics as things happen</span>
          </label>
        </div>
        <footer className="setup-foot">
          <button className="btn ghost" onClick={() => goto('title')}>
            Back
          </button>
          <button className="btn primary big" onClick={start} disabled={!seats.some((s) => s.name.trim())}>
            Start game
          </button>
        </footer>
      </section>
    </main>
  );
}
