import { useLayoutEffect, type RefObject } from 'react';
import { glass, onGlass } from './shape';

const GAP = 14;
const EDGE = 8;

/**
 * Puts a small window next to the thing it talks about, with its tail on it, and makes that thing glow. Over the lower
 * half of the picture it stands above it. The upper half belongs to the faces: there only a big screen has the room to
 * hang it below, elsewhere it stays where subtitles go (its place without `data-side`) and the glow does the pointing.
 */
export function usePointAt(ref: RefObject<HTMLElement | null>, selector: string | undefined, key: string) {
  useLayoutEffect(() => {
    let lit: HTMLElement | null = null;
    const place = () => {
      const box = ref.current;
      if (!box) return;
      const at = selector ? document.querySelector<HTMLElement>(selector) : null;
      if (lit !== at) {
        lit?.removeAttribute('data-pointed');
        at?.setAttribute('data-pointed', '');
        lit = at;
      }
      delete box.dataset.side;
      box.style.left = box.style.top = '';
      const r = at?.getBoundingClientRect();
      if (!r?.width) return;
      const { offsetWidth: w, offsetHeight: h } = box;
      const above = r.top > glass.h / 2 && r.top - h - GAP > EDGE;
      if (!above && (glass.shape !== 'desk' || r.bottom + h + GAP > glass.h - EDGE)) return;
      const mid = r.left + r.width / 2;
      const left = Math.max(EDGE, Math.min(glass.w - w - EDGE, mid - w / 2));
      box.dataset.side = above ? 'above' : 'below';
      box.style.left = `${Math.round(left)}px`;
      box.style.top = `${Math.round(above ? r.top - h - GAP : r.bottom + GAP)}px`;
      box.style.setProperty('--tail', `${Math.round(Math.max(18, Math.min(w - 18, mid - left)))}px`);
    };
    place();
    // Cards slide and sheets rise for a moment after they appear.
    const again = window.setTimeout(place, 420);
    const off = onGlass(place);
    return () => {
      window.clearTimeout(again);
      off();
      lit?.removeAttribute('data-pointed');
    };
  }, [ref, selector, key]);
}
