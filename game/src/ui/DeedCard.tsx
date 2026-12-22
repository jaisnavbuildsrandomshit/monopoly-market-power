import { useEffect, useRef } from 'react';
import { SPACES } from '../engine/board';
import { paintDeed } from '../three/tileAtlas';

/** A firm's title deed, cut from the very artwork that is printed on the board. */
export function DeedCard({ space }: { space: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) paintDeed(ref.current, space);
  }, [space]);
  return <canvas ref={ref} className="deed" role="img" aria-label={`Title deed: ${SPACES[space].name}`} />;
}
