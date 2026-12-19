import { useEffect, useMemo } from 'react';
import { InstancedMesh, type Mesh, type Object3D } from 'three';
import { Kit, M, rng } from './kit';
import { bench, lamp, person, tree } from './landmarks';
import { INNER, onTile, POSES } from './layout';

// Street furniture and the life of the park: lamp posts, hydrants, mailboxes and bins at the plot
// boundaries (clear of where the tokens stand), and in the middle of the board, rows of branching
// trees, clipped hedges, benches, lamps, flower beds and people out walking.

const SQUARE = 6.9;

function streets(k: Kit) {
  const rnd = rng(404);
  for (let i = 0; i < 36; i++) {
    const p = POSES[i];
    if (p.corner) continue;
    // At the left edge of each plot, on the back of the sidewalk.
    const at = onTile(i, -p.w / 2 + 0.02, 0.5);
    const kind = i % 3;
    lamp(k, at.x, at.z, 0.36);
    const side = onTile(i, -p.w / 2 + 0.16, 0.52);
    if (kind === 0) {
      // A fire hydrant: body, cap and two side outlets.
      k.post(M.paint('#d9452f', 0.5), 0.016, 0.05, side.x, 0.07, side.z, 12);
      k.ball(M.paint('#d9452f', 0.5), 0.017, side.x, 0.125, side.z);
      k.rod(M.paint('#d9452f', 0.5), 0.007, [side.x - 0.026, 0.1, side.z], [side.x + 0.026, 0.1, side.z]);
    } else if (kind === 1) {
      k.ib(M.paint('#2f5fb6', 0.45, 0.2), 0.035, 0.06, 0.03, side.x, 0.1, side.z, p.rotY);
      k.post(M.dark(), 0.006, 0.04, side.x, 0.07, side.z);
    } else {
      k.post(M.dark(), 0.016, 0.055, side.x, 0.07, side.z, 12);
    }
    if (rnd() < 0.35) {
      const walk = onTile(i, (rnd() - 0.5) * 1.6, 0.48 + rnd() * 0.06);
      person(k, walk.x, walk.z, rnd() * 6.28, rnd);
    }
  }
}

function park(k: Kit) {
  const rnd = rng(77);
  const ring = (SQUARE + INNER) / 2;
  for (let side = 0; side < 4; side++) {
    const put = (a: number, b: number): [number, number] => (side === 0 ? [a, b] : side === 1 ? [-b, a] : side === 2 ? [a, -b] : [b, a]);
    // A row of trees along the ring, gaps for the paths and the corner props.
    for (let t = -5.4; t <= 5.41; t += 1.8) {
      if (Math.abs(t) < 1) continue;
      const [x, z] = put(t + (rnd() - 0.5) * 0.4, ring + (rnd() - 0.5) * 0.5);
      tree(k, x, z + 0.0, 1.45 + rnd() * 0.45, rnd);
    }
    // Clipped hedge just inside the kerb.
    for (let t = -5.6; t <= 5.6; t += 0.12) {
      if (Math.abs(t) < 0.7) continue;
      const [x, z] = put(t, INNER - 0.32);
      k.ball(M.paint(rnd() < 0.5 ? '#3f7d35' : '#4a8a3c', 0.85), 0.11, x, 0.1, z, 0.85, 1);
    }
    // Benches and lamps along the square's edge, outside the dice's reach.
    for (const t of [-4.2, -2.2, 2.2, 4.2]) {
      const [bx, bz] = put(t, SQUARE + 0.22);
      bench(k, bx, bz, side === 0 ? 0 : side === 1 ? -Math.PI / 2 : side === 2 ? Math.PI : Math.PI / 2);
      const [lx, lz] = put(t + 1, SQUARE + 0.16);
      lamp(k, lx, lz, 0.42);
    }
    // Flower beds either side of each path.
    for (const s of [-1, 1]) {
      const [fx, fz] = put(s * 0.85, ring);
      for (let f = 0; f < 26; f++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd()) * 0.32;
        k.ball(M.paint(['#e2554a', '#f2b632', '#f07fb0', '#ffffff', '#8a5cc7'][f % 5], 0.8), 0.028, fx + Math.cos(a) * r, 0.06, fz + Math.sin(a) * r);
      }
      k.ball(M.paint('#5b9741', 0.9), 0.36, fx, 0.0, fz, 0.12, 1);
    }
    // People walking the paths and the square's edge.
    for (let n = 0; n < 9; n++) {
      const onPath = rnd() < 0.45;
      const [px, pz] = onPath ? put((rnd() - 0.5) * 0.6, SQUARE + rnd() * 2.5) : put((rnd() - 0.5) * 12, SQUARE - 0.1 + rnd() * 0.2);
      person(k, px, pz, rnd() * 6.28, rnd, 1.1);
    }
  }
}

export function Street() {
  const root = useMemo(() => {
    const k = new Kit();
    streets(k);
    park(k);
    return k.build();
  }, []);
  useEffect(
    () => () => {
      root.traverse((o: Object3D) => {
        const mesh = o as Mesh;
        if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
        if (o instanceof InstancedMesh) o.dispose();
      });
    },
    [root],
  );
  return <primitive object={root} />;
}
