import { useEffect, useRef, type RefObject } from 'react';

/**
 * A small window that hangs from a button: it takes the focus when it opens and gives it back when it closes, keeps
 * Tab inside, and goes away with Escape or a press anywhere else.
 */
export function useDrop(open: boolean, close: () => void, from: RefObject<HTMLElement | null>) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const button = from.current;
    const items = () => [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? [])];
    items()[0]?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!box.current?.contains(at) && !button?.contains(at)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab') {
        const all = items();
        const i = all.indexOf(document.activeElement as HTMLElement);
        if (!all.length) return;
        e.preventDefault();
        all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      }
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
      // Only when nothing else has taken the focus in the meantime.
      if (!document.activeElement || document.activeElement === document.body || box.current?.contains(document.activeElement)) button?.focus({ preventScroll: true });
    };
  }, [open, close, from]);
  return box;
}
