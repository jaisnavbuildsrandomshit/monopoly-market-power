import { useEffect, useMemo } from 'react';
import { C, Deco, disposeModel, lit } from './kit';
import { onTile, POSES } from './layout';
import { topiary } from './landmarks';

// A few quiet things: little lit deco lamps at the plot boundaries (clear of where the tokens stand)
// and clipped topiary along the sides of the square, outside the circle kept for the wheel.

/** Distance of the topiary from the middle of the board (the empty circle is 7.2). */
const OUT = 8.55;
const ALONG = [-4.5, -2.6, 0, 2.6, 4.5];

function lamps(d: Deco) {
  for (let i = 0; i < 36; i++) {
    const p = POSES[i];
    if (p.corner) continue;
    const at = onTile(i, -p.w / 2 + 0.02, 0.56);
    d.cyl('enamel', C.lacquer, 0.045, 0.06, 0.05, at.x, at.y, at.z, 8);
    d.cyl('metal', C.brass, 0.012, 0.018, 0.27, at.x, at.y + 0.05, at.z, 6);
    d.cyl('metal', C.gold, 0.035, 0.015, 0.03, at.x, at.y + 0.31, at.z, 8);
    d.ball('glow', lit(C.amber, 1.2), 0.042, at.x, at.y + 0.375, at.z, 1, 1.15, 1, 8);
    d.cyl('metal', C.gold, 0, 0.038, 0.04, at.x, at.y + 0.412, at.z, 8);
  }
}

function garden(d: Deco) {
  for (let side = 0; side < 4; side++)
    ALONG.forEach((t, i) => {
      const [x, z] = side === 0 ? [t, OUT] : side === 1 ? [-OUT, t] : side === 2 ? [t, -OUT] : [OUT, t];
      topiary(d, x, 0.04, z, i === 2 ? 1.05 : 0.8, i % 2 === 1);
    });
}

export function Street() {
  const root = useMemo(() => {
    const d = new Deco();
    lamps(d);
    garden(d);
    return d.build();
  }, []);
  useEffect(() => () => disposeModel(root), [root]);
  return <primitive object={root} />;
}
