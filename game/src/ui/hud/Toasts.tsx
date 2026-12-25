import { useEffect, useRef, useState } from 'react';
import { CONCEPTS } from '../../engine/concepts';
import { useGame, type Toast } from '../../store/gameStore';
import { agree } from '../grammar';
import { IconClose } from '../icons';
import { useVoice } from './floor';
import { lineUp, showFor, type Waiting } from './notices';

/** News, one at a time: the next waits until this one has been read, and while anything more important is said. */
export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const seen = useRef(new Set<number>());
  const [line, setLine] = useState<Waiting[]>([]);
  const [now, setNow] = useState<Toast | null>(null);
  useEffect(() => {
    const known = new Set(seen.current);
    for (const t of toasts) seen.current.add(t.id);
    if (toasts.some((t) => !known.has(t.id))) setLine((l) => lineUp(l, toasts, known, performance.now()));
  }, [toasts]);
  const speaks = useVoice('notice', now !== null || line.length > 0);
  useEffect(() => {
    if (!speaks || now || !line.length) return;
    const [first, ...rest] = lineUp(line, [], seen.current, performance.now());
    setLine(rest);
    setNow(first?.toast ?? null);
  }, [speaks, now, line]);
  const waiting = line.length;
  useEffect(() => {
    if (!now || !speaks) return;
    const t = window.setTimeout(() => setNow(null), showFor(now, waiting));
    return () => window.clearTimeout(t);
  }, [now, speaks, waiting]);
  return (
    <div className="toasts" aria-live="polite">
      {now && speaks ? <Notice key={now.id} toast={now} done={() => setNow(null)} /> : null}
    </div>
  );
}

function Notice({ toast: t, done }: { toast: Toast; done(): void }) {
  const openPanel = useGame((s) => s.openPanel);
  return (
    <div className={`toast ${t.kind}`} style={t.color ? { ['--tc' as string]: t.color } : undefined}>
      <div className="toast-body">
        <strong>{t.title}</strong>
        <p>{agree(t.text)}</p>
        {t.concept && CONCEPTS[t.concept] ? (
          <button
            className="link"
            onClick={() => {
              done();
              openPanel('codex', t.concept);
            }}
          >
            Read more
          </button>
        ) : null}
      </div>
      <button className="icon-btn small" onClick={done} aria-label="Dismiss">
        <IconClose size={16} />
      </button>
    </div>
  );
}
