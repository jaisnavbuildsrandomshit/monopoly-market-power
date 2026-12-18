import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import { Vector3 } from 'three';
import { GROUPS } from '../engine/board';
import { isBusy, useGame } from '../store/gameStore';
import { POSES, SURFACE_Y } from './layout';

/** Live token positions, written by <Tokens/> every frame so the camera can chase them. */
export const tokenWorld: Vector3[] = [0, 1, 2, 3].map(() => new Vector3());

type Shot = { pos: Vector3; look: Vector3; chase?: number };

const tmpA = new Vector3();
const tmpB = new Vector3();

function overview(aspect: number): Shot {
  const portrait = aspect < 1;
  const dist = portrait ? 54 + (1 - aspect) * 30 : aspect < 1.4 ? 43 : 38;
  const tilt = portrait ? 0.9 : 0.98; // radians from vertical: low enough to see sky and islands
  // On wide screens the player cards cover the left edge, so slide the board right.
  const shift = aspect > 1.3 ? -3.4 : 0;
  return {
    pos: new Vector3(shift, Math.cos(tilt) * dist, Math.sin(tilt) * dist + 1.5),
    look: new Vector3(shift, portrait ? -0.5 : 1.5, portrait ? 0.5 : 1.2),
  };
}

/** Frame a tile so it sits in the upper half of the screen, clear of the decision sheet. */
function tileShot(i: number, near = false): Shot {
  const p = POSES[i];
  const out = new Vector3(-p.inward[0], 0, -p.inward[1]);
  const tile = new Vector3(p.x, SURFACE_Y, p.z);
  if (near) {
    const look = tile.clone().addScaledVector(out, -0.6);
    return { look, pos: look.clone().addScaledVector(out, 7.5).add(new Vector3(0, 8.5, 0)) };
  }
  const look = tile.clone().addScaledVector(out, 2.6);
  return { look, pos: tile.clone().addScaledVector(out, 11).add(new Vector3(0, 14, 0)) };
}

export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const userMoved = useRef(false);
  const orbit = useRef(0);
  const lastShot = useRef<string>('');

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const o = overview(aspect);
    c.setLookAt(o.pos.x, o.pos.y + 14, o.pos.z + 10, o.look.x, o.look.y, o.look.z, false);
    const onStart = () => (userMoved.current = true);
    c.addEventListener('controlstart', onStart);
    return () => c.removeEventListener('controlstart', onStart);
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, dt) => {
    const c = ref.current;
    if (!c) return;
    const st = useGame.getState();
    const reduce = st.settings.reduceMotion;
    const smooth = !reduce;
    const e = st.playing?.event;
    let shot: Shot | null = null;
    let key = '';

    if (st.screen !== 'game' || !st.game) {
      // Title and setup: a slow orbit.
      orbit.current += dt * 0.05;
      const r = aspect < 1 ? 62 : 40;
      c.smoothTime = 1.2;
      c.setLookAt(Math.sin(orbit.current) * r, aspect < 1 ? 26 : 13.5, Math.cos(orbit.current) * r, 0, aspect < 1 ? -2 : 3.2, 0, smooth);
      return;
    }

    if (e) {
      switch (e.t) {
        case 'dice':
          shot = { pos: new Vector3(0, 17, 16), look: new Vector3(0, 0, 0.5) };
          key = 'dice';
          break;
        case 'move': {
          const t = tokenWorld[e.player];
          const p = POSES[e.path[e.path.length - 1]];
          const out = tmpA.set(-p.inward[0], 0, -p.inward[1]);
          shot = {
            look: tmpB.copy(t).setY(0),
            pos: new Vector3().copy(t).addScaledVector(out, 9).add(new Vector3(0, 10, 0)),
            chase: e.player,
          };
          key = `move${e.player}`;
          break;
        }
        case 'build':
          shot = tileShot(e.space, true);
          key = `tile${e.space}`;
          break;
        case 'buy':
          shot = tileShot(e.space);
          key = `tile${e.space}`;
          break;
        case 'auction':
          shot = tileShot(e.space);
          key = `tile${e.space}`;
          break;
        case 'monopoly': {
          const m = GROUPS[e.group].members;
          const cx = m.reduce((t, i) => t + POSES[i].x, 0) / m.length;
          const cz = m.reduce((t, i) => t + POSES[i].z, 0) / m.length;
          orbit.current += dt * 0.5;
          const look = new Vector3(cx * 0.9, 0, cz * 0.9);
          shot = { look, pos: look.clone().add(new Vector3(Math.sin(orbit.current) * 11, 10, Math.cos(orbit.current) * 11)) };
          key = 'monopoly';
          break;
        }
        case 'antitrust':
        case 'court':
          shot = tileShot(9);
          key = 'court';
          break;
        default:
          break;
      }
    }

    if (!shot && !isBusy(st)) {
      // Idle: show the decision in front of the human, else the whole board.
      const g = st.game;
      const pend = g.pending;
      if (pend?.kind === 'buy' && !g.players[g.current].bot) {
        shot = tileShot(pend.space);
        key = `decide${pend.space}`;
      } else if (!userMoved.current) {
        shot = overview(aspect);
        key = 'overview';
      }
    }

    if (!shot) return;
    if (key !== lastShot.current) {
      // A new shot from the rig takes the camera back from the player.
      if (key !== 'overview') userMoved.current = false;
      lastShot.current = key;
    }
    c.smoothTime = shot.chase !== undefined ? 0.35 : key === 'overview' ? 0.9 : 0.55;
    c.setLookAt(shot.pos.x, shot.pos.y, shot.pos.z, shot.look.x, shot.look.y, shot.look.z, smooth);
  });

  // Recenter requests from the HUD.
  useEffect(() => {
    const onRecenter = () => {
      userMoved.current = false;
      lastShot.current = '';
    };
    window.addEventListener('mp:recenter', onRecenter);
    return () => window.removeEventListener('mp:recenter', onRecenter);
  }, []);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={8}
      maxDistance={90}
      maxPolarAngle={Math.PI * 0.46}
      minPolarAngle={0.12}
      dollySpeed={0.6}
      truckSpeed={0.8}
    />
  );
}
