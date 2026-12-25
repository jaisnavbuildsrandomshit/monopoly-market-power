import { useState } from 'react';
import { PERSONALITIES } from '../engine/ai';
import type { PersonalityId } from '../engine/types';
import { useOnline } from '../net/online';
import { useGame } from '../store/gameStore';
import { sfx } from '../audio/sfx';
import { TokenIcon } from './icons';
import { Portrait } from './Portrait';
import { CAST } from '../three/characters/cast';
import { openWardrobe } from '../cosmetics/nav';
import { OfflineNote, useOffline } from './OfflineNote';

const BOTS = Object.keys(PERSONALITIES) as PersonalityId[];
const LENGTHS: [string, number | null][] = [
  ['Short · 15 rounds', 15],
  ['Standard · 25 rounds', 25],
  ['Long · 40 rounds', 40],
  ['Endless', null],
];

function joinCodeFromUrl(): string {
  try {
    return (new URLSearchParams(location.search).get('join') ?? '').toUpperCase().slice(0, 5);
  } catch {
    return '';
  }
}

const kept = { name: '', code: '', length: 1 };

export function OnlineLobby() {
  const o = useOnline();
  const goto = useGame((s) => s.goto);
  const offline = useOffline();
  const [name, setName] = useState(kept.name);
  const [code, setCode] = useState(kept.code || joinCodeFromUrl);
  const [length, setLength] = useState(kept.length);
  // Keep the form while the dressing room is open.
  kept.name = name;
  kept.code = code;
  kept.length = length;
  const [copied, setCopied] = useState(false);
  const link = o.code ? `${location.origin}${location.pathname}?join=${o.code}` : '';

  const back = () => {
    o.leave();
    goto('title');
  };

  if (o.status === 'idle' || o.status === 'error' || o.status === 'connecting') {
    return (
      <main className="setup-screen">
        <section className="setup-card" aria-labelledby="online-title">
          <header className="setup-head">
            <h2 id="online-title">Play online</h2>
            <p>Each player uses their own phone or computer. The host's browser runs the game; everyone else joins with a five-letter room code.</p>
          </header>
          <label className="field">
            <span>Your name</span>
            <input id="online-name" value={name} maxLength={14} placeholder="Name shown at the table" onChange={(e) => setName(e.target.value)} />
          </label>
          <OfflineNote />
          <div className="online-choices">
            <div className="online-card">
              <h3>Host a game</h3>
              <p className="note">Open a room, share the code, fill empty seats with AI rivals.</p>
              <button
                className="btn primary"
                disabled={o.status === 'connecting' || offline}
                onClick={() => {
                  sfx.unlock();
                  void o.host(name.trim() || 'Host');
                }}
              >
                Create a room
              </button>
            </div>
            <div className="online-card">
              <h3>Join a game</h3>
              <label className="field">
                <span>Room code</span>
                <input id="online-code" value={code} maxLength={5} autoCapitalize="characters" autoComplete="off" placeholder="ABCDE" onChange={(e) => setCode(e.target.value.toUpperCase())} />
              </label>
              <button
                className="btn primary"
                disabled={o.status === 'connecting' || offline || code.trim().length !== 5}
                onClick={() => {
                  sfx.unlock();
                  void o.join(code.trim(), name.trim() || 'Guest');
                }}
              >
                Join room
              </button>
            </div>
          </div>
          {o.status === 'connecting' ? <p className="note">Connecting…</p> : null}
          {o.error ? <p className="note warn">{o.error}</p> : null}
          <p className="note">Online play needs the GitHub Pages version of the game. Rooms are matched through the free PeerJS service; moves then travel directly between browsers.</p>
          <footer className="setup-foot">
            <button className="btn ghost" onClick={back}>
              Back
            </button>
            <button className="btn" onClick={() => openWardrobe('online')}>
              Wardrobe
            </button>
          </footer>
        </section>
      </main>
    );
  }

  const host = o.role === 'host';
  const filled = o.seats.filter((s) => s.kind !== 'open').length;
  return (
    <main className="setup-screen">
      <section className="setup-card" aria-labelledby="lobby-title">
        <header className="setup-head">
          <h2 id="lobby-title">Room {o.code}</h2>
          <p>{host ? 'Share the code or the link. Friends who join take the open seats.' : o.status === 'closed' ? o.error ?? 'The room has closed.' : 'You are in. Waiting for the host to start the game.'}</p>
        </header>
        {host ? (
          <div className="share">
            <code className="room-code">{o.code}</code>
            <button
              className="btn"
              onClick={() => {
                navigator.clipboard?.writeText(link).then(
                  () => setCopied(true),
                  () => setCopied(false),
                );
              }}
            >
              {copied ? 'Link copied' : 'Copy invite link'}
            </button>
            <span className="note share-link">{link}</span>
          </div>
        ) : null}
        <ol className="seats">
          {o.seats.map((s, k) => (
            <li key={k} className="seat" style={{ ['--seat' as string]: s.color }}>
              <div className="seat-row">
                <span className="seat-token" aria-hidden>
                  {s.kind === 'open' ? <TokenIcon kind={s.token} size={28} /> : <Portrait kind={s.token} badge />}
                </span>
                <div className="grow">
                  <strong>{s.kind === 'open' ? 'Open seat' : s.name}</strong>
                  <p className="seat-blurb">
                    {s.kind === 'open' ? '' : `${CAST[s.token].name} · `}
                    {s.kind === 'host' ? 'Host' : s.kind === 'guest' ? (k === o.mySeat && !host ? 'You' : 'Online player') : s.kind === 'bot' ? PERSONALITIES[s.bot ?? 'ada'].title : 'Waiting for a friend'}
                  </p>
                </div>
                {k === o.mySeat ? (
                  <button className="btn small" onClick={() => openWardrobe('online')}>
                    Dress up
                  </button>
                ) : null}
                {host && (s.kind === 'open' || s.kind === 'bot') ? (
                  <label className="field">
                    <span>Seat</span>
                    <select
                      id={`lobby-seat-${k}`}
                      value={s.kind === 'open' ? 'open' : s.bot}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v === 'open') o.setSeat(k, { kind: 'open', name: 'Open seat', bot: undefined });
                        else o.setSeat(k, { kind: 'bot', bot: v as PersonalityId, name: PERSONALITIES[v as PersonalityId].name });
                      }}
                    >
                      <option value="open">Open for a friend</option>
                      {BOTS.map((b) => (
                        <option key={b} value={b}>
                          {PERSONALITIES[b].name}, {PERSONALITIES[b].title.toLowerCase()}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        {host ? (
          <label className="field">
            <span>Game length</span>
            <select id="lobby-length" value={length} onChange={(e) => setLength(Number(e.target.value))}>
              {LENGTHS.map(([label], k) => (
                <option key={label} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <footer className="setup-foot">
          <button className="btn ghost" onClick={back}>
            Leave room
          </button>
          {host ? (
            <button
              className="btn primary big"
              disabled={filled < 2}
              onClick={() => {
                sfx.unlock();
                sfx.play('fanfare');
                o.start(LENGTHS[length][1]);
              }}
            >
              Start game
            </button>
          ) : null}
        </footer>
      </section>
    </main>
  );
}
