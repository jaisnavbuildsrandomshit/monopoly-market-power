import { CONCEPTS } from '../../engine/concepts';
import { useGame } from '../../store/gameStore';
import { agree } from '../grammar';
import { IconClose } from '../icons';

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  const openPanel = useGame((s) => s.openPanel);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} style={t.color ? { ['--tc' as string]: t.color } : undefined}>
          <div className="toast-body">
            <strong>{t.title}</strong>
            <p>{agree(t.text)}</p>
            {t.concept && CONCEPTS[t.concept] ? (
              <button className="link" onClick={() => openPanel('codex', t.concept)}>
                Open in the codex
              </button>
            ) : null}
          </div>
          <button className="icon-btn small" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <IconClose size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
