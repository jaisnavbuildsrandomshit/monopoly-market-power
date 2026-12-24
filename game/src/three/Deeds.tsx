import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BufferGeometry, type CanvasTexture, ExtrudeGeometry, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three';
import { onGameEvent, useGame } from '../store/gameStore';
import { camSeat } from './CameraRig';
import { SEAT_ANGLE } from './seating';
import { stackSpot } from './Money';
import { BOARD_SCALE, POSES, SURFACE_WORLD, TILE_D, TILE_W, toWorld } from './layout';
import { ATLAS, cellOf } from './tileAtlas';

// Title deeds in the air. In the opening deal a card for every firm flies from the wheel to its new owner,
// turns its face to you, waits until all are dealt and then dives onto its square. A firm that is bought
// sends its card the other way, from the square to the buyer.

const W = TILE_W * BOARD_SCALE;
const D = TILE_D * BOARD_SCALE;
/** Held up, a card is this much bigger than its square. */
const HELD = 1.7;
const FLY = 0.55;
const DIVE = 0.5;
const POOL = 12;

interface Flight {
  card: Card;
  space: number;
  kind: 'deal' | 'buy';
  /** Seconds since it left. */
  t: number;
  from: Vector3;
  hold: Vector3;
  to: Vector3;
  fromQ: Quaternion;
  toQ: Quaternion;
  /** Seconds since it was let go, or −1 while it is still flying or held. */
  gone: number;
  wait: number;
}

function rounded(w: number, h: number, r: number): Shape {
  const x = w / 2;
  const y = h / 2;
  const s = new Shape();
  s.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

/** The printed face of one square, cut out of the board's own artwork. */
function faceOf(space: number): BufferGeometry {
  const g = new ShapeGeometry(rounded(W, D, 0.16), 4);
  const cell = cellOf(space);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, (cell.x + (p.getX(i) / W + 0.5) * cell.w) / ATLAS, 1 - (cell.y + (0.5 - p.getY(i) / D) * cell.h) / ATLAS);
  return g;
}

class Card {
  readonly group = new Group();
  readonly front: Mesh;
  busy = false;
  constructor(face: MeshStandardMaterial, gold: MeshStandardMaterial, back: MeshStandardMaterial, rim: BufferGeometry, rear: BufferGeometry) {
    this.front = new Mesh(new BufferGeometry(), face);
    this.front.position.z = 0.072;
    const edge = new Mesh(rim, gold);
    edge.castShadow = true;
    const behind = new Mesh(rear, back);
    behind.rotation.y = Math.PI;
    behind.position.z = -0.072;
    this.group.add(this.front, edge, behind);
    this.group.visible = false;
  }
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t * t * t;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const qa = new Quaternion();

/** Lying on its square, face up, or face down on the wheel. */
const flatOn = (space: number) => new Quaternion().setFromAxisAngle(Y, POSES[space].rotY).multiply(new Quaternion().setFromAxisAngle(X, -Math.PI / 2));
const squareOf = (space: number) => toWorld(new Vector3(POSES[space].x, 0, POSES[space].z)).setY(SURFACE_WORLD + 0.12);

export function Deeds({ atlas }: { atlas: CanvasTexture }) {
  const flights = useRef<Flight[]>([]);
  const faces = useRef(new Map<number, BufferGeometry>());
  const { root, cards, dispose } = useMemo(() => {
    const stuff = atlas.userData.stuff;
    const face = new MeshPhysicalMaterial({ map: atlas, metalnessMap: stuff, roughnessMap: stuff, metalness: 1, roughness: 1, emissiveMap: atlas, emissive: '#ffffff', emissiveIntensity: 0.16, clearcoat: 0.5, clearcoatRoughness: 0.12 });
    const gold = new MeshStandardMaterial({ color: '#cfa055', metalness: 1, roughness: 0.28 });
    const back = new MeshPhysicalMaterial({ color: '#3a0a10', roughness: 0.5, clearcoat: 0.4 });
    const rim = new ExtrudeGeometry(rounded(W + 0.22, D + 0.22, 0.24), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.05);
    const rear = new ShapeGeometry(rounded(W, D, 0.16), 4);
    const root = new Group();
    const cards = Array.from({ length: POOL }, () => new Card(face, gold, back, rim, rear));
    for (const c of cards) root.add(c.group);
    return {
      root,
      cards,
      dispose: () => {
        for (const x of [face, gold, back, rim, rear]) x.dispose();
      },
    };
  }, [atlas]);
  // Their shaders are ready before the first card leaves the wheel.
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const view = useThree((s) => s.camera);
  useEffect(() => {
    gl.compileAsync(root, view, scene).catch(() => null);
  }, [gl, root, view, scene]);
  useEffect(() => {
    const made = faces.current;
    return () => {
      dispose();
      made.forEach((g) => g.dispose());
      made.clear();
    };
  }, [dispose]);

  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start') return;
        const deal = e.t === 'deal';
        const player = e.t === 'buy' || e.t === 'deal' ? e.player : e.t === 'auction' ? e.winner : null;
        if (player === null || !(e.t === 'buy' || e.t === 'deal' || e.t === 'auction')) return;
        const card = cards.find((c) => !c.busy);
        if (!card) return;
        let face = faces.current.get(e.space);
        if (!face) faces.current.set(e.space, (face = faceOf(e.space)));
        card.front.geometry = face;
        card.busy = true;
        const a = SEAT_ANGLE[player % 4];
        const mine = player % 4 === camSeat.seat;
        // Two cards side by side over the owner's edge of the table, clear of the faces.
        const nth = flights.current.filter((f) => f.kind === 'deal' && f.hold.distanceTo(hold(a, 0, mine)) < 12).length;
        const side = deal ? (nth ? 1 : -1) * (W * HELD * 0.5 + 0.35) : 0;
        flights.current.push({
          card,
          space: e.space,
          kind: deal ? 'deal' : 'buy',
          t: 0,
          from: deal ? new Vector3(0, SURFACE_WORLD + 1.6, 0) : squareOf(e.space),
          hold: hold(a, side, mine),
          to: deal ? squareOf(e.space) : stackSpot(player).add(new Vector3(0, 1.2, 0)),
          fromQ: deal ? new Quaternion().setFromAxisAngle(X, Math.PI / 2) : flatOn(e.space),
          toQ: deal ? flatOn(e.space) : new Quaternion().setFromAxisAngle(Y, a).multiply(new Quaternion().setFromAxisAngle(X, -Math.PI / 2)),
          gone: -1,
          wait: deal ? 0.9 + flights.current.length * 0.07 : 0.75,
        });
      }),
    [cards],
  );

  useFrame(({ camera }, raw) => {
    if (!flights.current.length) return;
    const st = useGame.getState();
    const dt = Math.min(0.05, raw) * (st.rush ? 2 : 1);
    const dealing = st.playing?.event.t === 'deal' || st.queue.some((e) => e.t === 'deal');
    flights.current = flights.current.filter((f) => {
      const g = f.card.group;
      f.t += dt;
      if (st.screen !== 'game') f.gone = DIVE;
      if (f.gone < 0) {
        const p = easeOut(Math.min(1, f.t / FLY));
        g.position.lerpVectors(f.from, f.hold, p);
        g.position.y += Math.sin(p * Math.PI) * 5 + Math.sin(f.t * 2.2 + f.space) * 0.12 * p;
        g.quaternion.slerpQuaternions(f.fromQ, camera.quaternion, p);
        g.scale.setScalar(f.kind === 'deal' ? 0.5 + (HELD - 0.5) * p : 1 + (HELD - 1) * p);
        if (f.t > FLY && !dealing) f.wait -= dt;
        if (f.wait <= 0) f.gone = 0;
      } else {
        f.gone += dt;
        const p = easeIn(Math.min(1, f.gone / DIVE));
        g.position.lerpVectors(f.hold, f.to, p);
        g.position.y += Math.sin(p * Math.PI) * 3;
        g.quaternion.slerpQuaternions(qa.copy(camera.quaternion), f.toQ, p);
        g.scale.setScalar(HELD + ((f.kind === 'deal' ? 1 : 0.35) - HELD) * p);
      }
      const done = f.gone >= DIVE;
      g.visible = !done;
      if (done) f.card.busy = false;
      return !done;
    });
  });

  return <primitive object={root} />;
}

/** Where a card is held up for a player: over their edge of the table, `side` to one side. Your own hang further in, clear of the buttons. */
function hold(angle: number, side: number, mine: boolean): Vector3 {
  const r = mine ? 17.5 : 25;
  return new Vector3(Math.sin(angle) * r + Math.cos(angle) * side, SURFACE_WORLD + (mine ? 8.5 : 7.5), Math.cos(angle) * r - Math.sin(angle) * side);
}
