import { useMemo } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshStandardMaterial, PlaneGeometry } from 'three';
import { PERSONALITIES } from '../engine/ai';
import type { Player } from '../engine/types';
import { useGame } from '../store/gameStore';
import { canvasTex, useFontsReady } from './CenterProps';
import { SEAT_ANGLE } from './seating';
import { TABLE_TOP } from './lighting';

// Each player's name card (what they drink and what they keep by them comes with the person: characters/things.ts).
// Laid out in the seat-0 frame (the player sits at +z), then turned per seat, on the strip of felt between the board
// and the rail.

const CARD_W = 3.4;
const CARD_H = 1.6;
const CARD_TILT = 0.27;
const CARD_AT: [number, number] = [1.2, 22.7];

function PlaceCard({ p, ready }: { p: Player; ready: boolean }) {
  const face = useMemo(
    () =>
      ready
        ? canvasTex(1024, 480, (c) => {
            // Heavy ivory card with a bevelled edge in the player's colour, lettered in black.
            c.fillStyle = '#e8dfcb';
            c.fillRect(0, 0, 1024, 480);
            c.fillStyle = p.color;
            c.fillRect(0, 0, 1024, 26);
            c.fillRect(0, 454, 1024, 26);
            c.strokeStyle = '#b48a48';
            c.lineWidth = 4;
            c.strokeRect(34, 52, 956, 376);
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            c.fillStyle = '#16110e';
            let size = 210;
            const text = p.name.toUpperCase();
            c.letterSpacing = '10px';
            c.font = `600 ${size}px "Barlow Condensed", sans-serif`;
            while (c.measureText(text).width > 860 && size > 60) c.font = `600 ${(size -= 6)}px "Barlow Condensed", sans-serif`;
            c.fillText(text, 517, 214);
            c.letterSpacing = '8px';
            c.font = '600 54px "Barlow Condensed", sans-serif';
            c.fillStyle = '#7a5a2c';
            c.fillText((p.bot ? PERSONALITIES[p.bot].title : 'Player').toUpperCase(), 516, 356);
          })
        : null,
    [ready, p.name, p.color, p.bot],
  );
  const mats = useMemo(() => new MeshStandardMaterial({ map: face, roughness: 0.8 }), [face]);
  // A folded tent card: the name faces the player and, on the back panel, the table.
  const geo = useMemo(() => {
    const y = TABLE_TOP + (CARD_H / 2) * Math.cos(CARD_TILT);
    const dz = (CARD_H / 2) * Math.sin(CARD_TILT);
    const panel = () => new PlaneGeometry(CARD_W, CARD_H).rotateX(-CARD_TILT).translate(0, y, dz);
    return mergeGeometries([panel(), panel().rotateY(Math.PI)])!;
  }, []);
  if (!face) return null;
  return <mesh geometry={geo} material={mats} position={[CARD_AT[0], 0, CARD_AT[1]]} />;
}

export function Seats() {
  const players = useGame((s) => s.game?.players);
  const ready = useFontsReady();
  if (!players) return null;
  return (
    <>
      {players.map((p) => (
        <group key={p.id} rotation-y={SEAT_ANGLE[p.id % 4]}>
          <PlaceCard p={p} ready={ready} />
        </group>
      ))}
    </>
  );
}
