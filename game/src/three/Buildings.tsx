import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPACES } from '../engine/board';
import { useGame } from '../store/gameStore';
import { makeSite } from './cityKit';
import { C, Deco, disposeModel, type Finish, finishes, lit } from './kit';
import { lotSpot, POSES } from './layout';
import { markShadowsDirty } from './lighting';

// Every space's model. So that the whole board costs a handful of draw calls, the finished models are
// merged into one mesh per finish; only a space that is being rebuilt stands on its own while it rises
// inside its brass scaffolding.

const FINISHES: Finish[] = ['enamel', 'metal', 'matte', 'glow'];
/** Seconds the building work takes at normal speed: inside the build (0.9 s) and buy (0.8 s) events. */
const WORKS_SECONDS = 0.76;
const SPARKS = 18;

interface Site {
  key: string;
  level: number;
  /** The painted model, standing at its space. */
  still: Group;
  /** Moving parts (the bell). */
  live: Group;
  /** When the building work began, in ms; 0 once it is part of the merged board. */
  born: number;
  seconds: number;
}

interface Works {
  root: Group;
  scaffold: Object3D;
  sparks: InstancedMesh;
}

const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

function posed(space: number): Group {
  const g = new Group();
  g.position.copy(lotSpot(space));
  g.rotation.y = POSES[space].rotY;
  g.updateMatrix();
  return g;
}

/** Brass scaffolding one unit tall round a plot. */
function scaffolding(): Object3D {
  const d = new Deco();
  const w = 0.95;
  const depth = 0.52;
  const xs = [-w, -w / 3, w / 3, w];
  for (const x of xs) for (const z of [-depth, depth]) d.cyl('metal', C.brass, 0.014, 0.014, 1, x, 0, z - 0.04, 6);
  for (const y of [0.34, 0.67, 1])
    for (const z of [-depth, depth]) {
      d.box('metal', C.brass, w * 2, 0.022, 0.022, 0, y - 0.022, z - 0.04);
      d.box('metal', C.bronze, w * 2, 0.012, 0.09, 0, y - 0.035, z - 0.04);
    }
  for (let i = 0; i < 3; i++) d.rod('metal', C.gold, 0.008, [xs[i], 0, depth - 0.04], [xs[i + 1], 1, depth - 0.04], 5);
  for (const x of xs) d.ball('glow', lit(C.warm, 1.8), 0.028, x, 1.02, depth - 0.04, 1, 1, 1, 6);
  return d.build();
}

export function Buildings() {
  const hasGame = useGame((s) => !!s.game);
  const level = useGame((s) => s.visual.level);
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);

  const scene = useMemo(() => {
    const root = new Group();
    const mats = finishes();
    const merged = FINISHES.map((f) => {
      const mesh = new Mesh(new BufferGeometry(), mats[f]);
      mesh.castShadow = f !== 'glow';
      mesh.receiveShadow = true;
      // It spans the board: never worth culling.
      mesh.frustumCulled = false;
      mesh.visible = false;
      root.add(mesh);
      return mesh;
    });
    return { root, merged };
  }, []);
  const sites = useRef(new Map<number, Site>());
  const works = useRef(new Map<number, Works>());
  const shared = useMemo(
    () => ({
      scaffold: scaffolding(),
      star: new OctahedronGeometry(1).scale(0.45, 1.6, 0.45),
      spark: new MeshBasicMaterial({ color: new Color('#ffd36b').multiplyScalar(2.6), toneMapped: false, transparent: true, depthWrite: false, blending: AdditiveBlending }),
      dummy: new Object3D(),
    }),
    [],
  );

  const remerge = () => {
    FINISHES.forEach((f, i) => {
      const parts: BufferGeometry[] = [];
      for (const s of sites.current.values()) {
        if (s.born) continue;
        for (const o of s.still.children) {
          const m = o as Mesh;
          if (m.userData.finish === f) parts.push(m.geometry.clone().applyMatrix4(s.still.matrix));
        }
      }
      const mesh = scene.merged[i];
      mesh.geometry.dispose();
      mesh.geometry = parts.length ? mergeGeometries(parts)! : new BufferGeometry();
      mesh.visible = parts.length > 0;
      for (const g of parts) g.dispose();
    });
    markShadowsDirty();
  };

  const endWorks = (space: number) => {
    const w = works.current.get(space);
    if (!w) return;
    scene.root.remove(w.root);
    w.sparks.dispose();
    works.current.delete(space);
  };

  useLayoutEffect(() => {
    const wanted = SPACES.map((sp) => {
      const o = hasGame ? owner[sp.index] : null;
      const color = o !== null && o !== undefined && players ? (players[o]?.color ?? null) : null;
      const lv = hasGame ? (level[sp.index] ?? 0) : 0;
      return { space: sp.index, level: lv, color, key: `${lv}|${color}` };
    });
    const changed = wanted.filter((w) => sites.current.get(w.space)?.key !== w.key);
    if (!changed.length) return;
    const { speed, reduceMotion } = useGame.getState().settings;
    // A whole board changing at once (a loaded or new game) just appears.
    const animate = !reduceMotion && changed.length <= 6;
    for (const w of changed) {
      const old = sites.current.get(w.space);
      if (old) {
        endWorks(w.space);
        scene.root.remove(old.still, old.live);
        disposeModel(old.still);
        disposeModel(old.live);
      }
      const model = makeSite(w.space, w.level, w.color);
      const still = posed(w.space);
      const live = posed(w.space);
      for (const child of [...model.children]) (child.userData.finish ? still : live).add(child);
      const born = old && animate ? performance.now() : 0;
      sites.current.set(w.space, { key: w.key, level: w.level, still, live, born, seconds: WORKS_SECONDS / Math.max(0.25, speed) });
      scene.root.add(live);
      if (born) {
        still.scale.y = 0.02;
        scene.root.add(still);
        const root = posed(w.space);
        const scaffold = shared.scaffold.clone();
        const sparks = new InstancedMesh(shared.star, shared.spark, SPARKS);
        sparks.frustumCulled = false;
        sparks.visible = false;
        root.add(scaffold, sparks);
        scene.root.add(root);
        works.current.set(w.space, { root, scaffold, sparks });
      }
    }
    remerge();
  }, [hasGame, level, owner, players]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      for (const s of sites.current.values()) {
        disposeModel(s.still);
        disposeModel(s.live);
        scene.root.remove(s.still, s.live);
      }
      for (const space of [...works.current.keys()]) endWorks(space);
      sites.current.clear();
      for (const m of scene.merged) m.geometry.dispose();
    },
    [scene], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useFrame((state) => {
    const bell = sites.current.get(0)?.live.children[0];
    if (bell) bell.rotation.z = Math.sin(state.clock.elapsedTime * 2.2) * 0.16;
    if (!works.current.size) return;
    const now = performance.now();
    let finished = false;
    for (const [space, w] of works.current) {
      const s = sites.current.get(space)!;
      const k = (now - s.born) / 1000 / s.seconds;
      if (k >= 1) {
        scene.root.remove(s.still);
        s.still.scale.y = 1;
        s.still.updateMatrix();
        s.born = 0;
        endWorks(space);
        finished = true;
        continue;
      }
      // Up goes the building inside the scaffolding; the scaffolding drops away; then the sparkle.
      const height = 0.9 + Math.max(0, Math.min(5, s.level)) * 0.4;
      s.still.scale.y = Math.max(0.02, easeOutBack(Math.min(1, k / 0.7)));
      s.still.updateMatrix();
      const up = Math.min(1, k / 0.2) * (k < 0.68 ? 1 : Math.max(0, 1 - (k - 0.68) / 0.18));
      w.scaffold.visible = up > 0.01;
      w.scaffold.scale.y = Math.max(0.01, height * up);
      const g = (k - 0.55) / 0.45;
      w.sparks.visible = g > 0;
      if (g > 0) {
        const d = shared.dummy;
        for (let i = 0; i < SPARKS; i++) {
          const a = i * 2.4;
          const r = 0.45 + ((i * 7) % 5) * 0.13 + g * 0.45;
          d.position.set(Math.cos(a) * r, height * (0.2 + ((i * 11) % SPARKS) / SPARKS) + g * 0.25, Math.sin(a) * r * 0.6);
          d.scale.setScalar(Math.max(0.001, 0.085 * Math.sin(Math.PI * Math.min(1, g * (1 + (i % 3) * 0.3)))));
          d.updateMatrix();
          w.sparks.setMatrixAt(i, d.matrix);
        }
        w.sparks.instanceMatrix.needsUpdate = true;
      }
      markShadowsDirty();
    }
    if (finished) remerge();
  });

  return <primitive object={scene.root} />;
}
