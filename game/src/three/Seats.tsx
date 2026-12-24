import { useMemo } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type BufferGeometry, CircleGeometry, LatheGeometry, MeshStandardMaterial, PlaneGeometry, TorusGeometry, Vector2 } from 'three';
import { PERSONALITIES } from '../engine/ai';
import type { Player } from '../engine/types';
import { useGame } from '../store/gameStore';
import { canvasTex, useFontsReady } from './CenterProps';
import { SEAT_ANGLE } from './CameraRig';
import { TABLE_TOP } from './lighting';

// Each player's place at the table: a folded name card and a cup of coffee, so in first person the
// table reads as occupied. Laid out in the seat-0 frame (the player sits at +z), then turned per seat, on
// the strip of felt between the board and the rail.

const CARD_W = 3.4;
const CARD_H = 1.6;
const CARD_TILT = 0.27;
const CARD_AT: [number, number] = [1.2, 22.7];
const CUP_AT: [number, number] = [11.4, 22.3];
const CUP_SIZE = 0.92;

/** Lathe profile of a small porcelain cup: outer wall up to the lip, then the inner wall back down. */
const CUP_PROFILE: [number, number][] = [
  [0, 0],
  [0.62, 0],
  [0.7, 0.05],
  [0.76, 0.22],
  [0.98, 0.8],
  [1.18, 1.5],
  [1.27, 1.86],
  [1.3, 1.98],
  [1.26, 2.02],
  [1.21, 1.94],
  [1.12, 1.52],
  [0.92, 0.86],
  [0.7, 0.36],
  [0, 0.3],
];

const SAUCER_PROFILE: [number, number][] = [
  [0, 0],
  [1.3, 0],
  [1.45, 0.04],
  [2.05, 0.18],
  [2.3, 0.3],
  [2.36, 0.36],
  [2.3, 0.38],
  [2.02, 0.27],
  [1.45, 0.15],
  [1.02, 0.17],
  [0, 0.16],
];

const lathe = (pts: [number, number][]) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), 28);

function useCupKit() {
  return useMemo(() => {
    const porcelain = new MeshStandardMaterial({ color: '#fff6df', roughness: 0.6 });
    const gold = new MeshStandardMaterial({ color: '#e0142f', roughness: 1 });
    const coffee = new MeshStandardMaterial({ color: '#5a2d14', roughness: 1 });
    const handle = new TorusGeometry(0.42, 0.13, 8, 18, Math.PI * 1.25);
    return {
      porcelain,
      gold,
      coffee,
      china: mergeGeometries([lathe(CUP_PROFILE).translate(0, 0.17, 0), lathe(SAUCER_PROFILE), handle.rotateZ(-Math.PI * 0.62).translate(1.22, 1.39, 0)]),
      trim: mergeGeometries([new TorusGeometry(2.2, 0.06, 6, 40).rotateX(-Math.PI / 2).translate(0, 0.34, 0), new TorusGeometry(1.26, 0.05, 6, 32).rotateX(-Math.PI / 2).translate(0, 2.17, 0)]),
      liquid: new CircleGeometry(1.15, 28).rotateX(-Math.PI / 2).translate(0, 1.79, 0),
    };
  }, []);
}

// Static settings share a draw per surface, regardless of the number of guests.
function Cups({count}: {count: number}) {
  const kit = useCupKit();
  const geo = useMemo(() => {
    const repeat = (part: BufferGeometry) => mergeGeometries(Array.from({length:count}, (_, id) =>
      part.clone().scale(CUP_SIZE,CUP_SIZE,CUP_SIZE).rotateY(0.4+id*1.3)
        .translate(CUP_AT[0],TABLE_TOP,CUP_AT[1]).rotateY(SEAT_ANGLE[id%4])));
    return {china:repeat(kit.china), trim:repeat(kit.trim), liquid:repeat(kit.liquid)};
  }, [kit,count]);
  return <>
    <mesh geometry={geo.china} material={kit.porcelain} castShadow receiveShadow />
    <mesh geometry={geo.trim} material={kit.gold} />
    <mesh geometry={geo.liquid} material={kit.coffee} />
  </>;
}

function PlaceCard({ p, ready }: { p: Player; ready: boolean }) {
  const face = useMemo(
    () =>
      ready
        ? canvasTex(1024, 480, (c) => {
            const INK = '#150c1e';
            c.fillStyle = '#fff6df';
            c.fillRect(0, 0, 1024, 480);
            // A slash of the player's colour, dots, and the name across it.
            c.fillStyle = p.color;
            c.beginPath();
            c.moveTo(0, 90);
            c.lineTo(1024, 40);
            c.lineTo(1024, 330);
            c.lineTo(0, 380);
            c.fill();
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.lineJoin = 'round';
            let size = 230;
            const text = p.name.toUpperCase();
            c.font = `400 ${size}px "Anton", sans-serif`;
            while (c.measureText(text).width > 880 && size > 60) c.font = `400 ${(size -= 6)}px "Anton", sans-serif`;
            c.save();
            c.translate(512, 214);
            c.rotate(-0.05);
            c.strokeStyle = INK;
            c.lineWidth = 34;
            c.strokeText(text, 0, 0);
            c.strokeText(text, 8, 12);
            c.fillStyle = '#ffffff';
            c.fillText(text, 0, 0);
            c.restore();
            c.font = '400 56px "Anton", sans-serif';
            c.fillStyle = INK;
            c.fillText((p.bot ? PERSONALITIES[p.bot].title : 'Player').toUpperCase(), 512, 424);
            c.strokeStyle = INK;
            c.lineWidth = 36;
            c.strokeRect(0, 0, 1024, 480);
          })
        : null,
    [ready, p.name, p.color, p.bot],
  );
  const mats = useMemo(() => new MeshStandardMaterial({ map: face, roughness: 1, emissive: '#ffffff', emissiveMap: face, emissiveIntensity: 0.2 }), [face]);
  const geo = useMemo(() => new PlaneGeometry(CARD_W, CARD_H), []);
  const y = TABLE_TOP + (CARD_H / 2) * Math.cos(CARD_TILT);
  const dz = (CARD_H / 2) * Math.sin(CARD_TILT);
  if (!face) return null;
  return (
    <group position={[CARD_AT[0], 0, CARD_AT[1]]}>
      {/* A folded tent card: the name faces the player and, on the back panel, the table. */}
      <mesh geometry={geo} material={mats} position={[0, y, dz]} rotation-x={-CARD_TILT} castShadow receiveShadow />
      <mesh geometry={geo} material={mats} position={[0, y, -dz]} rotation={[CARD_TILT, Math.PI, 0]} castShadow receiveShadow />
    </group>
  );
}

export function Seats() {
  const players = useGame((s) => s.game?.players);
  const ready = useFontsReady();
  if (!players) return null;
  return (
    <>
      <Cups count={players.length} />
      {players.map((p) => (
        <group key={p.id} rotation-y={SEAT_ANGLE[p.id % 4]}>
          <PlaceCard p={p} ready={ready} />
        </group>
      ))}
    </>
  );
}
