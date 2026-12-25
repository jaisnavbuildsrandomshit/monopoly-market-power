import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { sheetView } from '../../store/faceoff';

export function Modal({ title, kicker, children, wide, onClose, tone, sheet, aside, className = '' }: { title: string; kicker?: string; children: ReactNode; wide?: boolean; onClose?: () => void; tone?: string; sheet?: boolean; /** A picture beside the words. */ aside?: ReactNode; className?: string }) {
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const pick = (q: string) => ref.current?.querySelector<HTMLElement>(q);
    (pick('[data-autofocus]') ?? pick('button.primary:not([disabled])') ?? pick('input, button:not([disabled])'))?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!sheet || !el) return;
    const measure = () => (sheetView.top = 1 - (el.offsetHeight + 14) / Math.max(1, window.innerHeight));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', measure);
      sheetView.top = 1;
    };
  }, [sheet]);
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className={`modal-backdrop ${sheet ? 'sheet' : ''}`}>
      <section ref={ref} className={`modal ${wide ? 'wide' : ''} ${aside ? 'pictured' : ''} ${className}`} role="dialog" aria-modal="true" aria-labelledby={id} style={tone ? { ['--tone' as string]: tone } : undefined}>
        {aside ? <div className="modal-aside">{aside}</div> : null}
        {kicker ? <span className="kicker">{kicker}</span> : null}
        <h2 id={id}>{title}</h2>
        {children}
      </section>
    </div>
  );
}
