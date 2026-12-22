import { useMemo } from 'react';
import { BoxGeometry, LatheGeometry, MeshPhysicalMaterial, TorusGeometry, Vector2 } from 'three';
import { PERSONALITIES } from '../engine/ai';
import type { Player } from '../engine/types';
import { useGame } from '../store/gameStore';
import { canvasTex, useFontsReady } from './CenterProps';
import { SEAT_ANGLE } from './CameraRig';
import { surfaces } from './surfaces';
import { TABLE_TOP } from './Terrace';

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

const lathe = (pts: [number, number][]) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), 64);

function useCupKit() {
  return useMemo(() => {
    const porcelain = new MeshPhysicalMaterial({
      color: '#b4ac9c',
      envMapIntensity: 0.45,
      roughness: 0.22,
      roughnessMap: surfaces.wear(1),
      clearcoat: 1,
      clearcoatRoughness: 0.14,
      sheen: 0.3,
      sheenRoughness: 0.6,
      sheenColor: '#fff4e0',
    });
    const gold = new MeshPhysicalMaterial({ color: '#e4b65c', metalness: 1, roughness: 0.28 });
    const crema = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 8, 128, 128, 128);
      g.addColorStop(0, '#3b1d0c');
      g.addColorStop(0.55, '#5e3417');
      g.addColorStop(0.82, '#9a643a');
      g.addColorStop(1, '#c08a58');
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
      // Crema mottling: fine bubbles and swirls of lighter foam.
      for (let k = 0; k < 260; k++) {
        const a = k * 2.399;
        const r = 30 + ((k * 37) % 90);
        c.fillStyle = `rgba(214,168,118,${0.05 + ((k * 13) % 10) / 90})`;
        c.beginPath();
        c.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 1.5 + ((k * 7) % 5), 0, Math.PI * 2);
        c.fill();
      }
    });
    // A liquid is smooth: a small, sharp sun glint over dark coffee, not a broad sheen.
    const coffee = new MeshPhysicalMaterial({ map: crema, roughness: 0.1, envMapIntensity: 0.55 });
    const handle = new TorusGeometry(0.42, 0.1, 14, 28, Math.PI * 1.25);
    return { porcelain, gold, coffee, cup: lathe(CUP_PROFILE), saucer: lathe(SAUCER_PROFILE), handle };
  }, []);
}

function Cup({ kit, turn }: { kit: ReturnType<typeof useCupKit>; turn: number }) {
  return (
    <group position={[CUP_AT[0], TABLE_TOP, CUP_AT[1]]} rotation-y={turn} scale={CUP_SIZE}>
      <mesh geometry={kit.saucer} material={kit.porcelain} castShadow receiveShadow />
      <mesh position-y={0.36} rotation-x={-Math.PI / 2} material={kit.gold}>
        <torusGeometry args={[2.33, 0.018, 6, 96]} />
      </mesh>
      {/* A teaspoon and a sugar cube on the saucer. */}
      <group position={[0, 0.3, 1.5]} rotation-y={0.35}>
        <mesh position={[0, 0, 0.35]} scale={[0.18, 0.05, 0.26]} castShadow>
          <sphereGeometry args={[1, 24, 12]} />
          <meshStandardMaterial color="#d7dbe0" metalness={1} roughness={0.22} />
        </mesh>
        <mesh position={[0, 0.02, -0.25]} rotation-x={0.08} castShadow>
          <boxGeometry args={[0.07, 0.025, 1.0]} />
          <meshStandardMaterial color="#d7dbe0" metalness={1} roughness={0.22} />
        </mesh>
      </group>
      <mesh position={[-1.35, 0.42, 0.9]} rotation-y={0.5} castShadow>
        <boxGeometry args={[0.32, 0.28, 0.32]} />
        <meshStandardMaterial color="#bab3a5" roughness={0.95} />
      </mesh>
      <group position-y={0.17}>
        <mesh geometry={kit.cup} material={kit.porcelain} castShadow receiveShadow />
        <mesh position-y={2.0} rotation-x={-Math.PI / 2} material={kit.gold}>
          <torusGeometry args={[1.28, 0.022, 6, 96]} />
        </mesh>
        <mesh geometry={kit.handle} material={kit.porcelain} position={[1.22, 1.22, 0]} rotation-z={-Math.PI * 0.62} castShadow />
        <mesh position-y={1.62} rotation-x={-Math.PI / 2} material={kit.coffee}>
          <circleGeometry args={[1.15, 48]} />
        </mesh>
      </group>
    </group>
  );
}

function PlaceCard({ p, ready }: { p: Player; ready: boolean }) {
  const face = useMemo(
    () =>
      ready
        ? canvasTex(1024, 480, (c) => {
            c.fillStyle = '#f5efe2';
            c.fillRect(0, 0, 1024, 480);
            // A fine printed border in the player's colour.
            c.strokeStyle = p.color;
            c.lineWidth = 6;
            c.strokeRect(34, 34, 956, 412);
            c.lineWidth = 1.5;
            c.strokeRect(52, 52, 920, 376);
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillStyle = '#2b2219';
            let size = 150;
            c.font = `700 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
            while (c.measureText(p.name).width > 820 && size > 60) {
              size -= 6;
              c.font = `700 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
            }
            c.fillText(p.name, 512, 212);
            c.font = '600 48px "Inter Variable", system-ui, sans-serif';
            c.fillStyle = '#7a6550';
            const sub = (p.bot ? PERSONALITIES[p.bot].title : 'Player').toUpperCase();
            c.fillText(sub.split('').join('\u2009'), 512, 340);
          })
        : null,
    [ready, p.name, p.color, p.bot],
  );
  const mats = useMemo(() => {
    const linen = surfaces.linen(1.2);
    const edge = new MeshPhysicalMaterial({ color: '#efe7d6', roughness: 0.8 });
    const front = new MeshPhysicalMaterial({ map: face, roughness: 0.72, normalMap: linen, normalScale: new Vector2(0.3, 0.3), sheen: 0.4, sheenRoughness: 0.8, sheenColor: '#ffffff' });
    // Box faces: +x, −x, +y, −y, +z (outer face of the near panel), −z.
    return { near: [edge, edge, edge, edge, front, edge], far: [edge, edge, edge, edge, edge, front] };
  }, [face]);
  const geo = useMemo(() => new BoxGeometry(CARD_W, CARD_H, 0.035), []);
  const y = TABLE_TOP + (CARD_H / 2) * Math.cos(CARD_TILT);
  const dz = (CARD_H / 2) * Math.sin(CARD_TILT);
  if (!face) return null;
  return (
    <group position={[CARD_AT[0], 0, CARD_AT[1]]}>
      {/* A folded tent card: the name faces the player and, on the back panel, the table. */}
      <mesh geometry={geo} material={mats.near} position={[0, y, dz]} rotation-x={-CARD_TILT} castShadow receiveShadow />
      <mesh geometry={geo} material={mats.far} position={[0, y, -dz]} rotation-x={CARD_TILT} castShadow receiveShadow />
    </group>
  );
}

export function Seats() {
  const players = useGame((s) => s.game?.players);
  const ready = useFontsReady();
  const kit = useCupKit();
  if (!players) return null;
  return (
    <>
      {players.map((p) => (
        <group key={p.id} rotation-y={SEAT_ANGLE[p.id % 4]}>
          <PlaceCard p={p} ready={ready} />
          <Cup kit={kit} turn={0.4 + p.id * 1.3} />
        </group>
      ))}
    </>
  );
}
