import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { useGame } from '../store/gameStore';
import { socialNet, useSocial, mySocialSeat } from '../store/social';
import { EMOTES, isEmoteId, nearestToCentre, THROWS, flightSeconds, THROW_DELAY } from '../store/socialRules';
import type { PrankKind } from '../net/protocol';
import { camSeat, headWorld } from '../three/CameraRig';
import { viewProbe } from '../three/pranksShared';
import { TokenIcon } from './icons';
import '../styles/social.css';

// The social wheel: a ring of emotes and a ring of things to throw, then a choice of who gets it.
// Open with E, or with the round button (phones). Everything here is cosmetic.

socialNet.viewSeat = () => camSeat.seat;

type Tab = 'emotes' | 'throw';

const G = (props: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {props.children}
  </svg>
);

/** Little line pictures for each choice. */
const GLYPH: Record<string, ReactNode> = {
  clap: (
    <G>
      <path d="M7 19c-2.5-1-3.5-3.5-2.5-6l2-4 4 5" />
      <path d="M17 19c2.5-1 3.5-3.5 2.5-6l-2-4-4 5" />
      <path d="M12 3v3M7.5 5l1.4 2M16.5 5l-1.4 2" />
    </G>
  ),
  ouch: (
    <G>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 9l2.4 2.4M10.4 9L8 11.4M13.6 9L16 11.4M16 9l-2.4 2.4" />
      <path d="M8.5 16c1.2-1.2 2.3 1.2 3.5 0s2.3 1.2 3.5 0" />
    </G>
  ),
  hurry: (
    <G>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 8.5V13l3 2M9.5 3h5" />
    </G>
  ),
  bow: (
    <G>
      <circle cx="12" cy="7" r="2.6" />
      <path d="M12 10.5c-3 .5-4 3-4 6M12 10.5c1.6 0 4 .2 6 2.5M8 16.5h5" />
    </G>
  ),
  laugh: (
    <G>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8 9.5l2 1M16 9.5l-2 1" />
      <path d="M7.8 13.5h8.4c0 3-1.8 4.6-4.2 4.6s-4.2-1.6-4.2-4.6z" />
    </G>
  ),
  slow: (
    <G>
      <path d="M5 14c-.8-2.5 0-4.5 2-6l2 4M19 14c.8-2.5 0-4.5-2-6l-2 4" />
      <path d="M8 18.5h8M10 21h4" />
    </G>
  ),
  slam: (
    <G>
      <path d="M12 2.5l1.8 4.6 4.7-2-2 4.7 4.7 1.8-4.7 1.8 2 4.7-4.7-2L12 21.5l-1.8-4.6-4.7 2 2-4.7-4.7-1.8 4.7-1.8-2-4.7 4.7 2z" />
      <path d="M12 8.5v4M12 15.3h.01" strokeWidth="2.4" />
    </G>
  ),
  wink: (
    <G>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M7.6 10.6c.8-.9 1.8-.9 2.6 0M14.5 10.2h.01" strokeWidth="2.4" />
      <path d="M8 14.5c2.3 2.4 5.7 2.4 8 0" />
    </G>
  ),
  sleepy: (
    <G>
      <path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z" />
      <path d="M14 4h4l-4 4h4" />
    </G>
  ),
  tomato: (
    <G>
      <path d="M12 7.5c-5 0-8 2.6-8 6.2S7.2 20 12 20s8-2.7 8-6.3-3-6.2-8-6.2z" />
      <path d="M12 7.5l-3-2.5M12 7.5l3-2.5M12 7.5L12 4M12 7.5l-4.6.2M12 7.5l4.6.2" />
    </G>
  ),
  plane: (
    <G>
      <path d="M3 11.5L21 4l-6 16-3.2-6.3z" />
      <path d="M21 4L11.8 13.7" />
    </G>
  ),
  cork: (
    <G>
      <path d="M8 9h6l1.6 10.5H6.4z" transform="rotate(-18 11 14)" />
      <path d="M9.6 5.6l.8-2.2M13.5 6.4l1.9-1.4M15 9l2.4-.4" />
    </G>
  ),
  chips: (
    <G>
      <ellipse cx="10" cy="15" rx="6.5" ry="3" />
      <path d="M3.5 15v2.2c0 1.7 2.9 3 6.5 3s6.5-1.3 6.5-3V15M3.5 12.4v2.4" />
      <ellipse cx="15.5" cy="8" rx="4.5" ry="2" />
      <path d="M11 8v1.6c0 1.1 2 2 4.5 2s4.5-.9 4.5-2V8" />
    </G>
  ),
  rose: (
    <G>
      <path d="M12 12.5V21M12 17c-2.8 0-4-1.4-4-3.4M12 18.5c2.4 0 3.6-1 3.8-2.8" />
      <path d="M12 12.5c-3.6 0-5-2.7-4.4-5.4 1.4.3 2.6.1 4.4-1.3 1.8 1.4 3 1.6 4.4 1.3.6 2.7-.8 5.4-4.4 5.4z" />
    </G>
  ),
};

const EMOTE_GLYPH = ['clap', 'ouch', 'hurry', 'bow', 'laugh', 'slow', 'slam', 'wink', 'sleepy'];

export function IconSmile({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.6" />
      <path d="M9 10h.01M15 10h.01" strokeWidth="2.6" />
      <path d="M8.2 14.2c1.8 2.2 5.8 2.2 7.6 0" />
    </svg>
  );
}

/** The round button that opens the wheel (it is the way in on a phone). */
export function SocialButton() {
  const screen = useGame((s) => s.screen);
  if (screen !== 'game') return null;
  return (
    <button className="icon-btn social-btn" onClick={() => window.dispatchEvent(new Event('mp:social'))} aria-label="Emotes and throws" aria-haspopup="dialog" title="Emotes and throws (E)">
      <IconSmile />
    </button>
  );
}

/** Whether the keyboard focus is somewhere you type. */
function typing(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true;
}

/** Rivals of `me` still in the game, each with where they sit in the view (0 = straight ahead). */
function rivalsOf(me: number | null) {
  const g = useGame.getState().game;
  if (!g || me === null) return [];
  const heading = Math.atan2(viewProbe.dir.x, viewProbe.dir.z);
  return g.players
    .filter((p) => p.id !== me && !p.bankrupt)
    .map((p) => {
      const h = headWorld[p.id % 4];
      const bearing = Math.atan2(h.x - viewProbe.pos.x, h.z - viewProbe.pos.z);
      return { player: p, seat: p.id, angle: bearing - heading };
    });
}

const polar = (k: number, n: number): CSSProperties => ({ ['--a' as string]: `${(k / n) * 360}deg` });
/** Rivals sit in a fan around the top: one straight up, two either side, three evenly round. */
const fan = (k: number, n: number): CSSProperties => ({ ['--a' as string]: `${n === 1 ? 0 : n === 2 ? (k ? 55 : -55) : (k / n) * 360}deg` });

export function SocialWheel() {
  const screen = useGame((s) => s.screen);
  const pranksOn = useGame((s) => s.settings.pranks !== false);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('emotes');
  const [kind, setKind] = useState<PrankKind | null>(null);
  const [note, setNote] = useState('');
  const [pre, setPre] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setKind(null);
    setNote('');
  }, []);

  const openRef = useRef(false);
  openRef.current = open;
  const toggle = useCallback(() => {
    if (openRef.current) {
      close();
      return;
    }
    const st = useGame.getState();
    // Not from a menu, and not on top of a decision or a panel.
    if (st.screen !== 'game' || !st.game || st.panel || document.querySelector('.modal-backdrop')) return;
    back.current = document.activeElement as HTMLElement | null;
    setTab('emotes');
    setKind(null);
    setNote('');
    setOpen(true);
  }, [close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === 'e' || e.key === 'E') {
        if (!open && (e.repeat || useGame.getState().screen !== 'game')) return;
        e.preventDefault();
        toggle();
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mp:social', toggle);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mp:social', toggle);
    };
  }, [open, toggle, close]);

  // Leaving the game screen, or a panel or decision opening on top, closes the wheel.
  const panel = useGame((s) => s.panel);
  useEffect(() => {
    if (open && (screen !== 'game' || panel)) close();
  }, [open, screen, panel, close]);

  // Focus moves into the wheel, and back to where it was when it closes.
  useLayoutEffect(() => {
    if (!open) return;
    const el = root.current?.querySelector<HTMLElement>('[data-first]');
    el?.focus({ preventScroll: true });
    return () => {
      const b = back.current;
      if (b && document.contains(b)) b.focus({ preventScroll: true });
    };
  }, [open]);
  // Moving between the rings or to the "who" step puts focus on the first choice again.
  useLayoutEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }, [tab, kind, open]);

  const me = open ? mySocialSeat() : null;
  const rivals = useMemo(() => (open && kind ? rivalsOf(me) : []), [open, kind, me]);
  useEffect(() => {
    setPre(kind ? nearestToCentre(rivals) : null);
  }, [kind, rivals]);

  if (screen !== 'game' || !open) return null;

  const sendEmote = (id: number) => {
    if (!isEmoteId(id)) return;
    if (useSocial.getState().emote(id)) close();
    else setNote('One at a time, please.');
  };
  const sendThrow = (to: number) => {
    if (kind && useSocial.getState().prank(kind, to)) close();
    else setNote('Let the table breathe: you can throw once every few seconds.');
  };

  // Arrow keys move around the ring; Tab stays inside the wheel.
  const onKeyDown = (e: ReactKeyboardEvent) => {
    const els = [...(root.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
    if (!els.length) return;
    const i = els.indexOf(document.activeElement as HTMLElement);
    const go = (j: number) => {
      e.preventDefault();
      els[(j + els.length) % els.length].focus();
    };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Tab') go(i + (e.shiftKey ? -1 : 1));
  };

  const n = kind ? rivals.length : tab === 'emotes' ? EMOTES.length : THROWS.length;
  const throwName = THROWS.find((t) => t.kind === kind)?.label.toLowerCase();

  return (
    <div className="social-backdrop" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={root} className={`social-wheel ${reduce ? 'still' : ''} ${tab}`} role="dialog" aria-modal="true" aria-label="Emotes and throws" onKeyDown={onKeyDown}>
        <div className="wheel-ring" role="group" aria-label={kind ? `Who gets the ${throwName}` : tab === 'emotes' ? 'Emotes' : 'Things to throw'}>
          {kind
            ? rivals.map((r, k) => (
                <button
                  key={r.seat}
                  className={`pod rival ${pre === r.seat ? 'pre' : ''}`}
                  style={{ ...fan(k, n), ['--pc' as string]: r.player.color }}
                  data-first={pre === r.seat || (pre === null && k === 0) ? '' : undefined}
                  aria-label={`Throw the ${throwName} at ${r.player.name}`}
                  aria-pressed={pre === r.seat}
                  onClick={() => sendThrow(r.seat)}
                  onFocus={() => setPre(r.seat)}
                >
                  <i className="pod-token">
                    <TokenIcon kind={r.player.token} size={22} />
                  </i>
                  <span>{r.player.name}</span>
                </button>
              ))
            : tab === 'emotes'
              ? EMOTES.map((em, k) => (
                  <button key={em.id} className="pod" style={polar(k, n)} data-first={k === 0 ? '' : undefined} aria-label={em.label} onClick={() => sendEmote(em.id)}>
                    <i className="pod-glyph">{GLYPH[EMOTE_GLYPH[em.id]]}</i>
                    <span>{em.label}</span>
                  </button>
                ))
              : THROWS.map((t, k) => (
                  <button
                    key={t.kind}
                    className="pod"
                    style={polar(k, n)}
                    data-first={k === 0 ? '' : undefined}
                    aria-label={`Throw a ${t.label.toLowerCase()}`}
                    onClick={() => {
                      setKind(t.kind);
                      setNote('');
                    }}
                  >
                    <i className="pod-glyph">{GLYPH[t.kind]}</i>
                    <span>{t.label}</span>
                  </button>
                ))}
        </div>
        <div className="wheel-hub">
          {kind ? (
            <>
              <strong>{`Throw the ${throwName} at…`}</strong>
              <button className="btn small" onClick={() => setKind(null)}>
                Back
              </button>
            </>
          ) : (
            <div className="wheel-tabs" role="tablist" aria-label="Wheel">
              <button role="tab" aria-selected={tab === 'emotes'} className={tab === 'emotes' ? 'on' : ''} onClick={() => setTab('emotes')}>
                Emotes
              </button>
              <button role="tab" aria-selected={tab === 'throw'} className={tab === 'throw' ? 'on' : ''} disabled={!pranksOn} onClick={() => setTab('throw')}>
                Throw
              </button>
            </div>
          )}
          {!kind && !pranksOn ? <span className="wheel-note">Table pranks are off in settings.</span> : null}
          {note ? (
            <span className="wheel-note" role="status">
              {note}
            </span>
          ) : null}
        </div>
        <button className="wheel-close icon-btn small" onClick={close} aria-label="Close the wheel" title="Close (Esc)">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// On your own screen: when something is thrown at you.
// ---------------------------------------------------------------------------

interface Hit {
  id: number;
  kind: PrankKind;
  x: number;
}

export function SocialOverlay() {
  const [hits, setHits] = useState<Hit[]>([]);
  const reduce = useGame((s) => s.settings.reduceMotion);
  const seen = useRef(new Set<number>());

  useEffect(() => {
    const look = (pr: { key: number; kind: PrankKind; to: number; seed: number }) => {
      if (seen.current.has(pr.key)) return;
      seen.current.add(pr.key);
      const st = useGame.getState();
      // Only when it is you being looked at (standing over the table, you watch it from outside).
      if (pr.to !== camSeat.seat || st.settings.view === 'top') return;
      const ms = (THROW_DELAY + flightSeconds(pr.seed)) * 1000;
      window.setTimeout(() => {
        const id = pr.key;
        setHits((h) => [...h, { id, kind: pr.kind, x: 30 + ((pr.seed * 9973) % 1) * 40 }]);
        if (!useGame.getState().settings.reduceMotion) window.dispatchEvent(new CustomEvent('mp:shake', { detail: { amount: 0.4 } }));
        window.setTimeout(() => setHits((h) => h.filter((x) => x.id !== id)), 2700);
      }, ms);
    };
    for (const p of useSocial.getState().pranks) look(p);
    return useSocial.subscribe((s) => s.pranks.forEach(look));
  }, []);

  if (!hits.length) return null;
  return (
    <div className={`social-hits ${reduce ? 'still' : ''}`} aria-hidden="true">
      {hits.map((h) =>
        h.kind === 'tomato' ? (
          <svg key={h.id} className="splat" style={{ left: `${h.x}%` }} viewBox="0 0 200 260">
            <defs>
              <radialGradient id={`sg${h.id}`} cx="40%" cy="30%" r="80%">
                <stop offset="0" stopColor="#f2604f" />
                <stop offset="0.6" stopColor="#cf2a1c" />
                <stop offset="1" stopColor="#8e1409" />
              </radialGradient>
            </defs>
            <path
              d="M100 18c18-6 30 8 42 4 20-6 36 14 30 34-3 12 12 18 8 34-4 15-18 14-20 26-3 16-24 18-34 10-12 12-34 8-40-6-14 4-30-6-28-22-12-8-18-24-6-36-8-18 8-32 24-30 6-10 14-14 24-14z"
              fill={`url(#sg${h.id})`}
            />
            <path d="M70 70c14-14 30-16 44-10" stroke="#ffd0c8" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.55" />
            <g fill="#cf2a1c">
              <path d="M62 128c6 0 10 6 10 14v58c0 8-4 14-10 14s-10-6-10-14v-58c0-8 4-14 10-14z" />
              <path d="M112 136c6 0 9 5 9 12v36c0 7-3 12-9 12s-9-5-9-12v-36c0-7 3-12 9-12z" />
              <path d="M146 120c5 0 8 5 8 11v22c0 6-3 11-8 11s-8-5-8-11v-22c0-6 3-11 8-11z" />
            </g>
            <g fill="#f3e7a8" opacity="0.9">
              <ellipse cx="90" cy="88" rx="4" ry="2.6" transform="rotate(-20 90 88)" />
              <ellipse cx="124" cy="96" rx="3.6" ry="2.4" transform="rotate(25 124 96)" />
              <ellipse cx="108" cy="64" rx="3.2" ry="2.2" />
            </g>
          </svg>
        ) : null,
      )}
    </div>
  );
}
