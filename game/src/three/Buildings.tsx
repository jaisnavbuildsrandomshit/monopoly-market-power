import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group, InstancedMesh, Mesh, MeshStandardMaterial, SphereGeometry, type Material } from 'three';
import { SPACES } from '../engine/board';
import { useGame } from '../store/gameStore';
import { makeSite } from './cityKit';
import { Kit, M } from './kit';
import { lotSpot, POSES } from './layout';

/** Every space's model: lots and firms that grow with plant level, and the city's landmarks. */
export function Buildings() {
  const hasGame = useGame((s) => !!s.game);
  const level = useGame((s) => s.visual.level);
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);
  return (
    <>
      {SPACES.map((sp) => {
        const o = hasGame ? owner[sp.index] : null;
        const color = o !== null && o !== undefined && players ? (players[o]?.color ?? null) : null;
        return <Site key={sp.index} space={sp.index} level={hasGame ? (level[sp.index] ?? 0) : 0} owner={color} />;
      })}
    </>
  );
}

const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** Scaffolding round the plot and a tower crane whose jib swings, shown while a building goes up. */
function constructionSite(): { root: Group; jib: Group; dust: Group } {
  const k = new Kit();
  const pole = M.paint('#c9ced4', 0.4, 0.6);
  const plank = M.paint('#b98a55', 0.85);
  const w = 1.0;
  const d = 0.55;
  for (const x of [-w, -w / 2, 0, w / 2, w])
    for (const z of [-d, d]) k.post(pole, 0.008, 1.5, x, 0.03, z);
  for (let y = 0.3; y < 1.5; y += 0.3) {
    k.ib(plank, w * 2 + 0.06, 0.012, 0.08, 0, 0.03 + y, d + 0.03);
    k.ib(pole, w * 2 + 0.04, 0.008, 0.008, 0, 0.03 + y + 0.08, d + 0.06);
    k.ib(plank, w * 2 + 0.06, 0.012, 0.08, 0, 0.03 + y, -d - 0.03);
  }
  for (let i = 0; i < 4; i++) k.rod(pole, 0.005, [-w + i * (w / 2), 0.03, d], [-w + (i + 1) * (w / 2), 1.5, d]);
  // Crane mast with lattice bracing.
  const cx = -1.0;
  const cz = -0.45;
  const H = 2.6;
  const yellow = M.paint('#f2c230', 0.5, 0.3);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    k.post(yellow, 0.01, H, cx + sx * 0.06, 0.03, cz + sz * 0.06);
  for (let y = 0; y < H; y += 0.18) {
    k.rod(yellow, 0.004, [cx - 0.06, 0.03 + y, cz - 0.06], [cx + 0.06, 0.03 + y + 0.18, cz - 0.06]);
    k.rod(yellow, 0.004, [cx + 0.06, 0.03 + y, cz + 0.06], [cx - 0.06, 0.03 + y + 0.18, cz + 0.06]);
  }
  k.box(0.3, 0.04, 0.3, M.concrete(), cx, 0.03, cz);
  const root = k.build() as Group;
  // The slewing top: jib, counter-jib with weights, cab, trolley and hook.
  const jk = new Kit();
  jk.ib(yellow, 1.7, 0.05, 0.06, 0.6, 0, 0);
  for (let i = 0; i < 14; i++) jk.rod(yellow, 0.003, [-0.25 + i * 0.12, -0.025, 0.03], [-0.13 + i * 0.12, 0.05, 0.0]);
  jk.ib(yellow, 0.5, 0.04, 0.06, -0.45, 0, 0);
  jk.ib(M.concrete(), 0.16, 0.12, 0.1, -0.6, -0.06, 0);
  jk.ib(M.paint('#e8ecef', 0.5), 0.1, 0.09, 0.08, 0.02, -0.07, 0.07);
  jk.rod(yellow, 0.005, [0, 0.03, 0], [0, 0.32, 0]);
  jk.rod(M.dark(), 0.002, [0, 0.32, 0], [1.3, 0.02, 0]);
  jk.rod(M.dark(), 0.002, [0, 0.32, 0], [-0.6, 0.02, 0]);
  jk.ib(M.dark(), 0.06, 0.03, 0.05, 0.9, -0.03, 0);
  jk.rod(M.dark(), 0.0015, [0.9, -0.04, 0], [0.9, -1.4, 0]);
  jk.ib(M.paint('#d9452f', 0.5), 0.04, 0.05, 0.04, 0.9, -1.42, 0);
  const jib = jk.build() as Group;
  jib.position.set(cx, 0.03 + H, cz);
  root.add(jib);
  const dust = new Group();
  const m = new MeshStandardMaterial({ color: '#d8cdb8', roughness: 1, transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 8; i++) {
    const puff = new Mesh(new SphereGeometry(0.12, 10, 8), m);
    puff.userData.a = (i / 8) * Math.PI * 2;
    dust.add(puff);
  }
  root.add(dust);
  return { root, jib, dust };
}

/** One space. A change of owner or level rebuilds the model and raises it out of the ground. */
function Site({ space, level, owner }: { space: number; level: number; owner: string | null }) {
  const root = useMemo(() => new Group(), []);
  const born = useRef(0);
  const shown = useRef('');
  const pos = useMemo(() => lotSpot(space), [space]);
  const works = useMemo(() => {
    const c = constructionSite();
    c.root.visible = false;
    return c;
  }, []);

  useEffect(() => {
    const key = `${level}|${owner}`;
    for (const old of [...root.children]) {
      old.traverse((o) => {
        const mesh = o as Mesh;
        if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
        if (o instanceof InstancedMesh) o.dispose();
        const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as (Material | undefined)[];
        for (const m of mats)
          if (m?.userData.owned) {
            (m as MeshStandardMaterial).map?.dispose();
            m.dispose();
          }
      });
      root.remove(old);
    }
    root.add(makeSite(space, level, owner));
    if (shown.current && shown.current !== key) born.current = performance.now();
    shown.current = key;
  }, [space, level, owner, root]);

  useFrame((state) => {
    const grow = born.current ? Math.min(1, (performance.now() - born.current) / 900) : 1;
    root.scale.set(1, Math.max(0.02, easeOutBack(grow)), 1);
    const t = state.clock.elapsedTime;
    // While it goes up: scaffolding, a swinging crane and a cloud of dust.
    const age = born.current ? (performance.now() - born.current) / 1000 : 99;
    works.root.visible = age < 2.2;
    if (works.root.visible) {
      works.jib.rotation.y = 0.6 + Math.sin(age * 2.2) * 0.9;
      const fade = Math.min(1, (2.2 - age) * 3);
      works.root.scale.set(1, Math.max(0.01, fade), 1);
      works.dust.children.forEach((p) => {
        const a = p.userData.a as number;
        const r = 0.3 + age * 0.5;
        p.position.set(Math.cos(a) * r, 0.08 + age * 0.12, Math.sin(a) * r * 0.6);
        p.scale.setScalar(Math.max(0.01, 1 + age * 1.2) * (age < 1.2 ? 1 : Math.max(0, 1 - (age - 1.2))));
      });
    }
    const spin = root.getObjectByName('spin');
    if (spin) spin.rotation.z = t * 1.8;
    const beacon = root.getObjectByName('beacon');
    if (beacon) beacon.visible = Math.sin(t * 3.2 + space) > -0.2;
    const bell = root.getObjectByName('bell');
    if (bell) bell.rotation.x = Math.sin(t * 2.2) * 0.22;
    root.traverse((o) => {
      if (o.name !== 'steam') return;
      o.children.forEach((p) => {
        // Each puff rises, swells and thins out, then starts again at the lip.
        const k = (t * 0.12 + (p.userData.phase as number)) % 1;
        p.position.set(Math.sin(k * 5 + (p.userData.phase as number) * 9) * 0.06, k * 0.9, Math.cos(k * 4) * 0.05);
        p.scale.setScalar(0.5 + k * 1.6);
        p.visible = k < 0.96;
      });
    });
  });

  return (
    <group position={pos} rotation-y={POSES[space].rotY}>
      <primitive object={root} />
      <primitive object={works.root} />
    </group>
  );
}
