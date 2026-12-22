import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, Group, type Mesh, Vector3 } from 'three';
import spots from '../../assets/casino/spots.json';
import { DEFAULT_LOOK, type Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { lightState } from '../lighting';
import { CAST, DEFAULT_CAST } from './cast';
import { dress, type Dressed } from './dress';
import { addProps } from './furniture';
import { attachBody, buildControl, loadModel } from './model';
import { Actor } from './motion';
import { STANDING } from './stances';

// The rest of the lounge. Whoever is not in this game keeps a stool warm at the bar and follows the
// action; a few regulars mind their own business at the slots and in the booths, a barman polishes the
// counter and a dealer runs the roulette table. They use the smallest models, cast no shadows, stay
// silent and move at half rate, so a busy room costs little.

/** Height of the armchair seat every figure is posed for; other seats lift or lower the whole figure. */
const SEAT_TOP = 23;

interface Guest {
  token: TokenKind;
  look: Look;
  spot: string;
  /** Turned away from what the spot faces (watching the game instead of the bar). */
  watching?: boolean;
  color: string;
}

const own = (patch: Partial<Look>): Look => ({ ...DEFAULT_LOOK, ...patch });

/** Regulars are dressed so that nobody takes them for the high rollers at the table. */
const REGULARS: Guest[] = [
  { spot: 'bartender', token: 'rocket', look: own({ outfit: 3, hair: 1, skin: 1, neck: 'bowtie' }), color: '#d4ab55' },
  { spot: 'stool_slot_3', token: 'bars', look: own({ outfit: 2, hair: 6, skin: 1, hat: 'cowboy' }), color: '#ff3d9a' },
  { spot: 'booth_seat_+1.9_1', token: 'crown', look: own({ outfit: 3, hair: 0, skin: 4, eyewear: 'shades' }), color: '#b06bff' },
  { spot: 'roulette_dealer', token: 'crown', look: own({ outfit: 2, hair: 2, skin: 2, neck: 'bowtie', eyewear: 'nerd' }), color: '#3fe0ff' },
  { spot: 'stool_slot_5', token: 'piggy', look: own({ outfit: 1, hair: 3, skin: 3 }), color: '#ff3d9a' },
  { spot: 'booth_seat_-1.9_1', token: 'diamond', look: own({ outfit: 2, hair: 4, skin: 2 }), color: '#b06bff' },
  { spot: 'booth_seat_-1.9_0', token: 'rocket', look: own({ outfit: 2, hair: 3, skin: 0, hat: 'fedora' }), color: '#b06bff' },
];
/** Bar stools in the order they fill up, nearest the middle first. */
const STOOLS = ['stool_bar_1', 'stool_bar_4', 'stool_bar_0', 'stool_bar_5'];
const REGULAR_COUNT: Record<string, number> = { low: 0, medium: 0, high: 0, ultra: REGULARS.length, insane: REGULARS.length };

const SPOTS = new Map((spots as { name: string; kind: string; pos: number[]; ry: number }[]).map((s) => [s.name, s]));

interface Member {
  guest: Guest;
  root: Group;
  actor: Actor;
  worn: Dressed;
  ready: boolean;
  /** Seconds until this one reacts to what just happened, and how. */
  due: number;
  clip: string;
}

/** What the room makes of an event: a clip, and how likely each onlooker is to join in. */
const REACT: Record<string, [string[], number]> = {
  monopoly: [['clap', 'jawdrop', 'clap'], 0.9],
  court: [['laugh', 'jawdrop'], 0.6],
  bankrupt: [['jawdrop', 'ouch'], 0.8],
  build: [['clap'], 0.25],
  payday: [['clap'], 0.15],
};

export function Crowd() {
  const quality = useGame((s) => s.settings.quality);
  const playing = useGame((s) => (s.screen === 'game' && s.game ? s.game.players.map((p) => p.token).join() : DEFAULT_CAST.map((c) => c.token).join()));
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);

  const guests = useMemo<Guest[]>(() => {
    if (quality === 'low') return [];
    const busy = new Set(playing.split(','));
    const bench = (Object.keys(CAST) as TokenKind[]).filter((t) => !busy.has(t)).slice(0, quality === 'medium' || quality === 'high' ? 1 : STOOLS.length);
    return [...bench.map((token, i): Guest => ({ token, look: DEFAULT_LOOK, spot: STOOLS[i], watching: true, color: '#d4ab55' })), ...REGULARS.slice(0, REGULAR_COUNT[quality] ?? 0)].filter((g) => SPOTS.has(g.spot));
  }, [quality, playing]);

  const holder = useMemo(() => new Group(), []);
  const members = useRef<Member[]>([]);

  useEffect(() => {
    let live = true;
    const made: Member[] = [];
    members.current = made;
    const fill = async () => {
      // The players at the table come first; the room fills up afterwards, one by one.
      await new Promise((r) => window.setTimeout(r, 2500));
      for (const guest of guests) {
        const model = await loadModel(guest.token, 'mini').catch(() => null);
        if (!live) return;
        if (!model) continue;
        const spot = SPOTS.get(guest.spot)!;
        const rig = buildControl(guest.token);
        addProps(rig, CAST[guest.token].id);
        const root = new Group();
        const stands = spot.kind === 'stand';
        root.position.set(spot.pos[0], spot.pos[1] + (stands ? STANDING : -SEAT_TOP), spot.pos[2]);
        // Spots face +z at zero; the figures face −z.
        root.rotation.y = spot.ry + (guest.watching ? 0 : Math.PI);
        root.add(rig.root);
        const actor = new Actor(rig, CAST[guest.token], -1);
        actor.mute = true;
        actor.lap = true;
        actor.standing = stands ? STANDING : 0;
        actor.fortune = 0.4 + 0.4 * Math.random();
        const worn = dress(rig, guest.token, guest.look, guest.color);
        attachBody(rig, model, guest.look);
        root.traverse((o) => {
          (o as Mesh).castShadow = false;
        });
        // Lit by what is around them: the shelves behind the bar, the machines, a table lamp.
        root.updateMatrixWorld(true);
        const lit = rig.model!.shared;
        const key = new Vector3(6, 74, -34).applyMatrix4(root.matrixWorld);
        lit.uKeyAt.value.set(key.x, key.y, key.z, 0.32);
        const rim = new Color(guest.watching || guest.spot === 'bartender' ? '#ffb36b' : guest.color);
        lit.uRim.value.set(rim.r, rim.g, rim.b, 1.1);
        actor.idleLook = guest.watching ? { kind: 'board', point: new Vector3(0, 4, 0) } : { kind: 'board', point: new Vector3(0, 44, -40).applyMatrix4(root.matrixWorld) };
        actor.viewer.set(0, 26, 0);
        for (let i = 0; i < 12; i++) actor.update(0.05, Math.random() * 20, null);
        await gl.compileAsync(root, camera, scene).catch(() => null);
        if (!live) {
          worn.dispose();
          rig.dispose();
          return;
        }
        holder.add(root);
        made.push({ guest, root, actor, worn, ready: true, due: -1, clip: '' });
      }
    };
    void fill();
    return () => {
      live = false;
      for (const m of made) {
        m.root.removeFromParent();
        m.worn.dispose();
        m.actor.rig.dispose();
      }
      made.length = 0;
    };
  }, [guests, gl, scene, camera, holder]);

  const clock = useRef({ t: 0, frame: 0, last: -1 });
  useFrame((_, raw) => {
    const c = clock.current;
    const dt = Math.min(0.05, raw);
    c.t += dt;
    c.frame++;
    const now = useGame.getState().playing;
    if (now && now.id !== c.last) {
      c.last = now.id;
      const r = REACT[now.event.t];
      if (r) for (const m of members.current) if (m.guest.watching && Math.random() < r[1]) (m.due = 0.2 + Math.random() * 0.9), (m.clip = r[0][Math.floor(Math.random() * r[0].length)]);
    }
    members.current.forEach((m, i) => {
      if (m.due > 0 && (m.due -= dt) <= 0) m.actor.play(m.clip);
      // Half rate, and nobody moves on the same frame as their neighbour.
      if ((c.frame + i) % 2) return;
      const lit = m.actor.rig.model?.shared;
      if (lit) lit.uRim.value.w = 1.1 * lightState.neonPower;
      m.actor.update(dt * 2, c.t, null);
      m.worn.update(dt * 2, c.t);
    });
  });

  return <primitive object={holder} />;
}
