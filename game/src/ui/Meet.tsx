import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from '../audio/sfx';
import { BIOS } from '../cosmetics/bios';
import { openWardrobe } from '../cosmetics/nav';
import { useProfile } from '../cosmetics/profile';
import { PLAYER_COLORS, rivalLook, suggestedRivals, tableFor } from '../cosmetics/seats';
import type { Look } from '../cosmetics/types';
import { PERKS } from '../engine/perks';
import { SKILLS } from '../engine/skills';
import { TOKEN_KINDS } from '../engine/tokens';
import type { TokenKind } from '../engine/types';
import { useGame } from '../store/gameStore';
import { CAST } from '../three/characters/cast';
import { Portrait } from './Portrait';
import '../styles/meet.css';

const LineupStage = lazy(() => import('../three/wardrobe/LineupStage').then((m) => ({ default: m.LineupStage })));

// Meet the players. First you choose who you are, then who you are up against; one press on each screen is
// enough, because sensible choices are already made.

export const GAME_LENGTHS = [
  { label: 'Quick', rounds: 12, minutes: '6–8 min' },
  { label: 'Standard', rounds: 25, minutes: '12 min' },
  { label: 'Long', rounds: 40, minutes: '20 min' },
];

/** What was chosen last time, so a trip to the dressing room or a second game starts from there. */
let kept: { step: 0 | 1; rivals: TokenKind[] | null; length: number; seed: number } = { step: 0, rivals: null, length: 0, seed: Math.floor(Math.random() * 2 ** 31) };

export function Meet({ webgl }: { webgl: boolean }) {
  const goto = useGame((s) => s.goto);
  const newGame = useGame((s) => s.newGame);
  const profile = useProfile();
  const me = profile.favourite;
  const [step, setStep] = useState(kept.step);
  const [front, setFront] = useState<TokenKind>(me);
  const [rivals, setRivals] = useState<TokenKind[]>(() => (kept.rivals && !kept.rivals.includes(me) ? kept.rivals : suggestedRivals(me)));
  const [length, setLength] = useState(kept.length);
  const [act, setAct] = useState({ id: 0, token: me, clip: '' });
  const [said, setSaid] = useState<{ id: number; text: string } | null>(null);
  const seed = kept.seed;
  useEffect(() => {
    kept = { step, rivals, length, seed };
  }, [step, rivals, length, seed]);

  const nth = useRef(0);
  const perform = useCallback((token: TokenKind, clip: string, text: string | null) => {
    const id = ++nth.current;
    setAct({ id, token, clip });
    setSaid(text ? { id, text } : null);
  }, []);
  useEffect(() => {
    if (!said) return;
    const t = window.setTimeout(() => setSaid(null), 3200);
    return () => window.clearTimeout(t);
  }, [said]);

  // The game itself loads while you look round, so sitting down is quick.
  useEffect(() => {
    const t = window.setTimeout(() => {
      void import('../three/Stage');
      void import('./Hud');
      void import('./modals/Decisions');
    }, 1500);
    return () => window.clearTimeout(t);
  }, []);
  // So do the people you are about to face.
  useEffect(() => {
    if (step === 0 || !webgl) return;
    const { quality } = useGame.getState().settings;
    const detail = quality === 'low' || quality === 'medium' ? 'lite' : 'full';
    const t = window.setTimeout(() => {
      void import('../three/characters/model').then((m) => [me, ...rivals].forEach((r) => m.loadModel(r, detail).catch(() => null)));
    }, 1200);
    return () => window.clearTimeout(t);
  }, [step, webgl, me, rivals]);

  const looks = useMemo(() => {
    const out = {} as Record<TokenKind, Look>;
    for (const t of TOKEN_KINDS) out[t] = step === 0 || t === me ? profile.looks[t] : rivalLook(t, seed);
    return out;
  }, [step, me, profile.looks, seed]);
  const colors = useMemo(() => {
    const out = {} as Record<TokenKind, string | null>;
    for (const t of TOKEN_KINDS) out[t] = t === me ? PLAYER_COLORS[0] : step === 1 && rivals.includes(t) ? PLAYER_COLORS[rivals.indexOf(t) + 1] : null;
    return out;
  }, [step, me, rivals]);

  const show = (t: TokenKind) => {
    if (t === front) return;
    setFront(t);
    sfx.play('card');
    perform(t, BIOS[t].clips[0], null);
  };
  const others = step === 0 ? TOKEN_KINDS : TOKEN_KINDS.filter((t) => t !== me);
  const next = (d: 1 | -1) => show(others[(others.indexOf(front) + d + others.length) % others.length]);

  const choose = () => {
    sfx.unlock();
    sfx.play('stingGood');
    profile.setFavourite(front);
    const table = rivals.includes(front) ? suggestedRivals(front) : rivals;
    setRivals(table);
    setStep(1);
    const first = table[0];
    setFront(first);
    perform(first, BIOS[first].clips[2], BIOS[first].taunt);
  };
  const back = () => {
    sfx.play('click');
    if (step === 0) return goto('title');
    setStep(0);
    setFront(me);
    setSaid(null);
  };
  const seated = rivals.includes(front);
  const invite = () => {
    if (seated) {
      if (rivals.length === 1) return;
      sfx.play('click');
      setRivals(rivals.filter((t) => t !== front));
      setSaid(null);
      return;
    }
    // A full table: the newcomer takes the last chair.
    sfx.play('stingGood');
    setRivals([...rivals.slice(0, 2), front]);
    perform(front, BIOS[front].clips[2], BIOS[front].taunt);
  };
  const start = () => {
    sfx.unlock();
    sfx.play('fanfare');
    const game = kept.seed;
    kept = { step: 0, rivals, length, seed: Math.floor(Math.random() * 2 ** 31) };
    newGame({
      seats: tableFor({ name: profile.name, token: me, look: profile.looks[me] }, rivals, game),
      seed: game,
      maxRounds: GAME_LENGTHS[length].rounds,
      tips: useGame.getState().settings.tips,
      simple: true,
      perks: true,
      dynamic: true,
      deal: true,
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === 'INPUT' || useGame.getState().panel) return;
      if (e.key === 'ArrowLeft') next(-1);
      else if (e.key === 'ArrowRight') next(1);
      else if (e.key === 'Escape') back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Swipe to turn the stage.
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus({ preventScroll: true }), [step]);

  const bio = BIOS[front];
  const perk = PERKS[front];
  const skill = SKILLS[front];
  return (
    <main
      className={`meet step-${step}`}
      aria-labelledby="meet-title"
      onPointerDown={(e) => (swipe.current = (e.target as HTMLElement).tagName === 'CANVAS' ? { x: e.clientX, y: e.clientY } : null)}
      onPointerUp={(e) => {
        const s = swipe.current;
        swipe.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(e.clientY - s.y)) next(dx < 0 ? 1 : -1);
      }}
    >
      {webgl ? (
        <Suspense fallback={null}>
          <LineupStage front={front} looks={looks} colors={colors} act={act} onPick={show} />
        </Suspense>
      ) : (
        <div className="meet-flat">
          <Portrait kind={front} />
        </div>
      )}
      <header className="meet-head">
        <button className="btn small" onClick={back}>
          Back
        </button>
        <h2 id="meet-title">{step === 0 ? 'Meet the players' : 'Who are you up against?'}</h2>
        <span className="meet-steps" aria-hidden>
          <i className={step === 0 ? 'on' : ''} />
          <i className={step === 1 ? 'on' : ''} />
        </span>
      </header>

      {said ? (
        <p className="meet-say" key={said.id} role="status">
          {said.text}
        </p>
      ) : null}
      <button className="meet-arrow prev" onClick={() => next(-1)} aria-label="Previous character">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
      </button>
      <button className="meet-arrow next" onClick={() => next(1)} aria-label="Next character">
        <svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </button>

      <section className="meet-card" style={{ ['--pc' as string]: colors[front] ?? '#d9b45c' }}>
        <div className="meet-who" key={front} aria-live="polite">
          <h3>{CAST[front].name}</h3>
          <p className="meet-title">{CAST[front].title}</p>
          <p className="meet-about">{bio.about}</p>
          <dl>
            <div>
              <dt>
                <small>Advantage</small> {perk.name}
              </dt>
              <dd>{step === 0 ? perk.text : bio.edge}</dd>
            </div>
            <div>
              <dt>
                <small>Signature skill</small> {skill.name}
              </dt>
              <dd>{skill.text}</dd>
            </div>
            {step === 1 ? (
              <div>
                <dt>How they play</dt>
                <dd>{bio.style}</dd>
              </div>
            ) : null}
          </dl>
        </div>
        {step === 0 ? (
          <div className="meet-buttons">
            <button ref={primary} className="btn primary big" onClick={choose}>
              Play as {bio.short}
            </button>
            <button
              className="btn"
              onClick={() => {
                profile.setFavourite(front);
                openWardrobe('meet', front);
              }}
            >
              Dress up
            </button>
          </div>
        ) : (
          <>
            <button className="btn meet-invite" onClick={invite} disabled={seated && rivals.length === 1}>
              {seated ? (rivals.length === 1 ? `${bio.short} is your only rival` : `Send ${bio.short} to the bar`) : rivals.length === 3 ? `Swap ${bio.short} in` : `Invite ${bio.short}`}
            </button>
            <div className="meet-lengths" role="radiogroup" aria-label="Game length">
              {GAME_LENGTHS.map((l, k) => (
                <button key={l.label} role="radio" aria-checked={length === k} className={length === k ? 'on' : ''} onClick={() => setLength(k)}>
                  <strong>{l.label}</strong>
                  <span>about {l.minutes}</span>
                </button>
              ))}
            </div>
            <button ref={primary} className="btn primary big" onClick={start}>
              Take your seat
            </button>
          </>
        )}
      </section>

      <nav className="meet-strip" aria-label="Characters">
        {TOKEN_KINDS.map((t) => {
          const you = step === 1 && t === me;
          const on = step === 1 && rivals.includes(t);
          return (
            <button key={t} className={`${front === t ? 'front' : ''} ${on ? 'seated' : ''} ${you ? 'you' : ''}`} style={{ ['--pc' as string]: colors[t] ?? '#6b4a34' }} aria-pressed={front === t} disabled={you} onClick={() => show(t)}>
              <Portrait kind={t} />
              <span>{BIOS[t].short}</span>
              {you ? <em>You</em> : on ? <em>Rival</em> : null}
            </button>
          );
        })}
      </nav>
    </main>
  );
}
