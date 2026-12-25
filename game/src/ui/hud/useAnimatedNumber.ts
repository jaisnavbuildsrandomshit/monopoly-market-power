import { useEffect, useRef, useState } from 'react';

/** A number that counts up or down to its new value. */
export function useAnimatedNumber(value: number, ms = 600): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const start = useRef(0);
  const target = useRef(value);
  useEffect(() => {
    from.current = shown;
    target.current = value;
    start.current = performance.now();
    let raf = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start.current) / ms);
      const e = 1 - (1 - t) ** 3;
      setShown(Math.round(from.current + (target.current - from.current) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ms]);
  return shown;
}
