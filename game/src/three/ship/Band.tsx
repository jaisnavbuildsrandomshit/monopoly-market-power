import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { type BufferGeometry, Float32BufferAttribute, Group, Matrix4, Mesh, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useGame } from '../../store/gameStore';
import { Deco, disposeModel, lit } from '../kit';
import { FLOOR_Y } from '../lighting';
import { aboard, jointedPaint, polar, S } from './paint';
import { BAND_AT } from './spots';

// The house band: three brass automatons who only know up-tempo numbers. They play faster in the last round.

const BEAT = 104 / 60;

interface Player {
  root: Group;
  body: Object3D;
  head: Object3D;
  left: Object3D;
  right: Object3D;
}

/** The parts every player shares. `coat` is the enamel of the jacket. */
function torso(coat: string) {
  const d = new Deco();
  d.cyl('metal', S.brassDeep, 4.6, 6.4, 4, 0, 0, 0, 14);
  for (const s of [-1, 1]) d.cyl('metal', S.brass, 1.7, 1.7, 17, s * 3, 2, 0, 8);
  d.cyl('matte', coat, 9.4, 5.2, 21, 0, 18, 0, 14);
  d.cyl('metal', S.brass, 9.9, 9.9, 1.7, 0, 38.4, 0, 14);
  d.cyl('metal', S.brass, 5.7, 5.7, 1.6, 0, 18, 0, 14);
  d.cut('matte', S.cream, [[-3.6, 0], [3.6, 0], [0, -13]], 1.2, 0, 38, 8.6);
  for (const s of [-1, 1]) d.cut('matte', S.wine, [[0, 0], [s * 4, 2.2], [s * 4, -2.2]], 1.4, 0, 37, 9.4);
  for (const y of [22, 27]) d.ball('metal', S.brass, 0.9, 0, y, 7.4, 1, 1, 1, 8);
  for (const s of [-1, 1]) d.ball('metal', S.brass, 3.4, s * 10, 36, 0, 1, 1, 1, 12);
  return d;
}

function headOf(eye: string) {
  const d = new Deco();
  d.cyl('metal', S.brassDeep, 2, 2, 4, 0, -2, 0, 10);
  d.cyl('metal', S.brass, 5.8, 5, 8, 0, 2, 0, 16);
  d.ball('metal', S.brass, 5.8, 0, 10, 0, 1, 0.8, 1, 16);
  d.box('matte', S.coal, 9.4, 3.4, 2, 0, 5.6, 4.6);
  for (const s of [-1, 1]) d.ball('glow', lit(eye, 1.9), 1.15, s * 2.2, 7.3, 5.8, 1, 1, 0.5, 10);
  for (let i = -2; i <= 2; i++) d.box('matte', S.coal, 0.6, 1.8, 0.8, i * 1.1, 2.8, 5.2);
  d.cyl('metal', S.brassDeep, 0.3, 0.3, 3.4, 0, 14.4, 0, 6);
  d.ball('glow', lit(eye, 1.7), 0.9, 0, 18.4, 0, 1, 1, 1, 8);
  for (const s of [-1, 1]) d.cyl('metal', S.brassDeep, 1.5, 1.5, 1.6, s * 6.4, 5.4, 0, 10, { rz: Math.PI / 2 });
  return d;
}

/** An arm hanging from its shoulder: reach (x, y, z) from there to the hand, bent at the elbow. */
function arm(d: Deco, coat: string, elbow: [number, number, number], hand: [number, number, number]) {
  d.rod('matte', coat, 1.7, [0, 0, 0], elbow, 8);
  d.ball('metal', S.brass, 2, ...elbow, 1, 1, 1, 10);
  d.rod('metal', S.brass, 1.3, elbow, hand, 8);
  d.ball('matte', S.cream, 2.1, ...hand, 1, 1, 1, 10);
  return d;
}

function player(coat: string, eye: string, more: (root: Group, body: Deco, left: Deco, right: Deco) => void): Player {
  const root = new Group();
  const body = torso(coat);
  const left = new Deco();
  const right = new Deco();
  more(root, body, left, right);
  const p: Player = { root, body: aboard(body), head: aboard(headOf(eye)), left: aboard(left), right: aboard(right) };
  p.head.position.set(0, 41, 0);
  p.left.position.set(-10, 36, 0);
  p.right.position.set(10, 36, 0);
  root.add(p.body, p.head, p.left, p.right);
  return p;
}

function build(): Player[] {
  const bass = player('#0f7a78', '#ffd23f', (root, _b, left, right) => {
    arm(left, '#0f7a78', [-6, 2, 8], [0, 14, 12]);
    arm(right, '#0f7a78', [3, -9, 6], [-4, -17, 13]);
    const d = new Deco();
    // A double bass: two bouts and a waist, cut from one board.
    const side: [number, number][] = [[0, 0], [8, 1], [11.5, 8], [10.5, 15], [7, 20], [8.8, 27], [7.6, 33], [2, 36]];
    const outline = [...side, ...side.slice(1).reverse().map(([x, y]) => [-x, y] as [number, number])];
    d.cut('matte', '#b4561f', outline, 5, 0, 3, 0);
    d.cut('matte', '#d9782c', outline.map(([x, y]) => [x * 0.86, y * 0.94 + 1] as [number, number]), 5.6, 0, 3, 0);
    d.box('matte', S.woodDeep, 2.4, 44, 1.6, 0, 27, 3.2);
    d.ball('matte', S.woodDeep, 2.6, 0, 72, 3.2, 1, 1.3, 1, 10);
    d.box('matte', S.woodDeep, 8, 1.4, 1.6, 0, 16, 3.6);
    for (const x of [-0.8, 0, 0.8]) d.box('metal', S.cream, 0.2, 58, 0.2, x, 10, 4.6);
    for (const s of [-1, 1]) d.box('matte', S.ink, 0.8, 8, 0.4, s * 5, 13, 3);
    d.cyl('metal', S.brass, 0.6, 0.6, 5, 0, -2, 0, 6);
    const o = aboard(d);
    o.position.set(-8, 2, 14);
    o.rotation.set(-0.10, 0.24, 0.10);
    root.add(o);
  });
  const horn = player('#8c1a3c', '#35d6e8', (_r, _b, left, right) => {
    arm(left, '#8c1a3c', [-3, -4, 10], [8, 5, 14]);
    arm(right, '#8c1a3c', [3, -4, 10], [-7, 5, 13]);
    right.rod('metal', S.brass, 0.7, [-10, 7, 4], [-10, 7, 28], 8);
    right.cyl('metal', S.brass, 5.4, 0.9, 9, -10, 2.4, 30, 16, { rx: Math.PI / 2 });
    right.ring('metal', S.brass, 2.6, 0.6, -10, 5, 15, { ry: Math.PI / 2 }, Math.PI * 2, 14);
    for (const z of [13, 15.4, 17.8]) right.cyl('metal', S.cream, 0.8, 0.8, 4, -10, 7, z, 8);
  });
  const drums = player('#c8502a', '#ff5aa0', (root, _b, left, right) => {
    arm(left, '#c8502a', [-3, -7, 8], [2, -10, 17]);
    left.rod('matte', S.cream, 0.5, [2, -10, 17], [7, -8, 27], 6);
    arm(right, '#c8502a', [3, -7, 8], [-2, -10, 17]);
    right.rod('matte', S.cream, 0.5, [-2, -10, 17], [-7, -8, 27], 6);
    const d = new Deco();
    d.cyl('matte', S.teal, 14, 14, 12, 0, 8, 30, 26, { rx: Math.PI / 2 });
    d.cyl('matte', S.cream, 13, 13, 0.8, 0, 13.6, 36.4, 26, { rx: Math.PI / 2 });
    d.ring('metal', S.brass, 14, 0.9, 0, 14, 36.4, {}, Math.PI * 2, 26);
    d.ring('metal', S.brass, 14, 0.9, 0, 14, 24, {}, Math.PI * 2, 26);
    // A hand that nobody can see, on the front of the drum: only its cuff shows.
    d.box('matte', S.wine, 9, 6, 0.6, 0, 6, 37.2);
    d.box('metal', S.brass, 9.6, 1.4, 0.8, 0, 11.6, 37.2);
    for (const s of [-1, 1]) {
      d.cyl('matte', S.wine, 6.4, 6.4, 6, s * 13, 21, 22, 18);
      d.cyl('matte', S.cream, 6.2, 6.2, 0.6, s * 13, 27, 22, 18);
      d.cyl('metal', S.brassDeep, 0.6, 0.6, 24, s * 13, 0, 22, 6);
      d.cyl('metal', S.brassDeep, 0.6, 0.6, 38, s * 22, 0, 24, 6);
      d.cyl('metal', S.brass, 1, 8, 1.4, s * 22, 38, 24, 20);
    }
    root.add(aboard(d));
  });
  for (const [p, off, r, s] of [
    [bass, -0.27, 128, 1.02],
    [drums, 0, 122, 1],
    [horn, 0.26, 126, 0.98],
  ] as const) {
    const a = BAND_AT + off;
    p.root.position.copy(polar(a, r, FLOOR_Y + 10));
    p.root.rotation.y = -a + off * 0.6;
    p.root.scale.setScalar(s);
  }
  return [bass, drums, horn];
}

/** The whole band in three draws: every part is a joint, and the joints are set each frame. */
function assemble(players: Player[]) {
  const joints: Object3D[] = [];
  const lists: Record<'wall' | 'brass' | 'glow', BufferGeometry[]> = { wall: [], brass: [], glow: [] };
  for (const p of players)
    for (const o of [...p.root.children]) {
      const part = joints.push(o) - 1;
      for (const c of [...o.children]) {
        const m = c as Mesh<BufferGeometry>;
        const n = m.geometry.getAttribute('position').count;
        m.geometry.setAttribute('part', new Float32BufferAttribute(new Float32Array(n).fill(part), 1));
        lists[m.userData.finish === 'metal' ? 'brass' : m.userData.finish === 'glow' ? 'glow' : 'wall'].push(m.geometry);
        o.remove(m);
      }
    }
  const uniform = { value: joints.map(() => new Matrix4()) };
  const paint = jointedPaint(uniform);
  const root = new Group();
  for (const k of ['wall', 'brass', 'glow'] as const) {
    const mesh = new Mesh(mergeGeometries(lists[k])!, paint[k]);
    mesh.frustumCulled = false;
    lists[k].forEach((g) => g.dispose());
    root.add(mesh);
  }
  const update = () => {
    for (const p of players) p.root.updateMatrixWorld(true);
    joints.forEach((o, i) => uniform.value[i].copy(o.matrixWorld));
  };
  update();
  return { root, update, paint };
}

export function Band() {
  const { players, band } = useMemo(() => {
    const players = build();
    return { players, band: assemble(players) };
  }, []);
  useEffect(
    () => () => {
      disposeModel(band.root);
      Object.values(band.paint).forEach((m) => m.dispose());
    },
    [band],
  );
  useFrame((state) => {
    const { settings, game } = useGame.getState();
    if (settings.reduceMotion || settings.quality === 'low') return;
    const last = !!game && game.maxRounds !== null && game.round >= game.maxRounds;
    const t = state.clock.elapsedTime * BEAT * (last ? 1.35 : 1);
    const hit = (x: number) => Math.exp(-6 * (((x % 1) + 1) % 1));
    const [bass, drums, horn] = players;
    players.forEach((p, i) => {
      p.body.scale.y = 1 + 0.018 * Math.sin(t * Math.PI * 2 + i);
      p.head.rotation.set(0.12 * hit(t + i * 0.5), 0.28 * Math.sin(t * 0.8 + i * 2), 0.10 * Math.sin(t * Math.PI + i));
      p.head.position.y = 41 + 0.7 * Math.sin(t * Math.PI * 2 + i);
    });
    bass.right.rotation.x = -0.10 + 0.20 * hit(t);
    bass.left.rotation.x = 0.10 * Math.sin(t * Math.PI * 0.5);
    bass.root.rotation.z = 0.035 * Math.sin(t * Math.PI);
    drums.left.rotation.x = -0.42 + 0.42 * hit(t * 2);
    drums.right.rotation.x = -0.42 + 0.42 * hit(t * 2 + 1 / 3);
    const blow = Math.max(0, Math.sin(t * Math.PI * 0.25));
    horn.right.rotation.x = -0.10 - 0.22 * blow;
    horn.left.rotation.x = -0.10 - 0.22 * blow;
    horn.root.rotation.z = 0.05 * Math.sin(t * Math.PI * 0.5);
    band.update();
  });
  return <primitive object={band.root} />;
}
