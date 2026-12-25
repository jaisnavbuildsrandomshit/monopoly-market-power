import { useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { BoxGeometry, type BufferGeometry, type Camera, Color, CylinderGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, type Object3D, TorusGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../../audio/sfx';
import { GROUPS, SPACES } from '../../engine/board';
import type { GameEvent, Player, TokenKind } from '../../engine/types';
import { isFinale } from '../../engine/wheel';
import { useOnline } from '../../net/online';
import { faceoffOf } from '../../store/faceoff';
import { isBusy, onGameEvent, stageHooks, useGame } from '../../store/gameStore';
import { EMOTES } from '../../store/socialRules';
import { onSay, say } from '../../store/talk';
import { clipQueue } from '../pranksShared';
import { camSeat, diceWorld, headWorld, tokenWorld } from '../CameraRig';
import { SEAT_ANGLE, sideOf } from '../seating';
import { FLOOR_Y, lightState, TABLE_TOP } from '../lighting';
import { SURFACE_WORLD } from '../layout';
import { LAND, wheelView } from '../Wheel';
import { DEFAULT_LOOK, type Look } from '../../cosmetics/types';
import { CAST, DEFAULT_CAST } from './cast';
import { dress, type Dressed } from './dress';
import { buildChair } from '../bar/chair';
import { scanned } from '../bar/scan';
import { worn } from '../kit';
import { addProps, buildPlaceProp } from './furniture';
import { addThings, DRINK_AT, placeDrink } from './things';
import { lightPerson } from './materials';
import { attachBody, buildControl, type Detail, loadModel, outside } from './model';
import { SmallThings, spawn } from './fx';
import { Actor, setFade, setFirstPerson } from './motion';
import { remoteGaze } from './gaze';
import { portraitLens } from './lens';
import { lineFor, type Moment } from './lines';

// The people at the table. Each seat has a casino chair, and each player a character keyed to their
// token, who idles, looks at the action, reacts to every event with a gesture and a line of gibberish,
// gets caged for court and drops through a trapdoor when bankrupt.

/** Distance of a character's chair from the table centre, in the seat frame (the table edge is at 29). */
export const SEAT_Z = 41;
/** Where someone's signature prop stands on the felt, in the seat frame. */
const PROP_AT: [number, number] = [-15.6, 22.6];
/** The middle of a player's hands on the table: what stays put when the lens squeezes them. */
const HANDS_AT = 26;
const WHITE = new Color('#ffffff');
const bubbleAt = new Vector3();
/** Where a balloon goes: over the head it belongs to, but never off the page or under the top bar. */
const onPage = (text: string) => (el: Object3D, cam: Camera, size: { width: number; height: number }) => {
  bubbleAt.setFromMatrixPosition(el.matrixWorld).project(cam);
  const half = Math.min(size.width / 2 - 8, text.length * 4.4 + 26);
  return [Math.min(size.width - half - 8, Math.max(half + 8, (bubbleAt.x * 0.5 + 0.5) * size.width)), Math.max(82, (0.5 - bubbleAt.y * 0.5) * size.height)];
};
const UP = new Vector3(0, 1, 0);
/** Each seat's turn, and back. */
const SEAT_TURN = SEAT_ANGLE.map(() => new Matrix4());
const SEAT_BACK = SEAT_ANGLE.map(() => new Matrix4());
/** The sign on the wall behind each side of the table lends its colour (near, left, far, right). */
const RIM = ['#7d5cff', '#ff3d8b', '#35d6e8', '#35d6e8'].map((c) => new Color(c));

const REACTION_CLIP = EMOTES.map((e) => e.clip);

interface SeatInfo {
  seat: number;
  token: TokenKind;
  color: string;
  look: Look;
  player: Player | null;
}

/** An old brass birdcage, big enough for one, that drops from the ceiling over a player sent to court. */
function makeCage(): Object3D {
  const R = 15;
  const H = 62;
  const parts: BufferGeometry[] = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    parts.push(new CylinderGeometry(0.5, 0.5, H, 6).translate(Math.cos(a) * R, H / 2, Math.sin(a) * R));
  }
  for (const y of [0.5, H * 0.5, H]) parts.push(new TorusGeometry(R, 0.95, 8, 40).rotateX(Math.PI / 2).translate(0, y, 0));
  // The dome: half rings arching over the top, then a hook and a chain up to the ceiling.
  for (let k = 0; k < 6; k++) parts.push(new TorusGeometry(R, 0.5, 6, 24, Math.PI).scale(1, 0.6, 1).rotateY((k / 6) * Math.PI).translate(0, H, 0));
  parts.push(new TorusGeometry(2.4, 0.6, 8, 18).translate(0, H + R * 0.6 + 2.2, 0));
  parts.push(new CylinderGeometry(0.35, 0.35, 200, 6).translate(0, H + R * 0.6 + 104, 0));
  const cage = new Mesh(mergeGeometries(parts)!, worn(new MeshStandardMaterial({ color: '#8f6c3a', metalness: 1, roughness: 0.42 }), 1, 0.35));
  cage.castShadow = true;
  return cage;
}

/** The trapdoor under a chair: two flaps flush with the boards, trimmed in brass. */
function makeHatch(): { root: Object3D; flaps: Object3D[] } {
  const root = new Group();
  const flapMat = scanned('walnut', { repeat: [1.6, 1.6], roughness: 1, color: '#6b5a50' });
  const trim = worn(new MeshStandardMaterial({ color: '#8f6c3a', metalness: 1, roughness: 0.42 }), 1, 0.35);
  const flaps: Object3D[] = [];
  for (const side of [-1, 1]) {
    // Each flap hinges on its outer edge and swings down.
    const pivot = new Group();
    pivot.position.set(side * 18, 0.15, 0);
    const board = new Mesh(new BoxGeometry(18, 0.3, 36), flapMat);
    board.position.set(-side * 9, 0, 0);
    board.receiveShadow = true;
    pivot.add(board);
    root.add(pivot);
    flaps.push(pivot);
  }
  for (const [w, d, x, z] of [
    [37, 0.8, 0, 18.4],
    [37, 0.8, 0, -18.4],
    [0.8, 37, 18.4, 0],
    [0.8, 37, -18.4, 0],
  ]) {
    const t = new Mesh(new BoxGeometry(w, 0.4, d), trim);
    t.position.set(x, 0.2, z);
    root.add(t);
  }
  return { root, flaps };
}

interface SeatRuntime {
  actor: Actor | null;
  /** What they picked in the wardrobe. */
  worn: Dressed | null;
  group: Group;
  /** Between the seat and the body: the squeeze that undoes the wide lens (lens.ts), and the head before it. */
  lens: Group;
  lensWorld: Matrix4;
  head: Vector3;
  pivot: Vector3;
  body: Group;
  hatch: { root: Object3D; flaps: Object3D[] };
  cage: Object3D;
  cageY: number;
  drop: { t: number; phase: 'none' | 'falling' | 'rising' | 'done' };
  fade: number;
  /** Seconds since the sculpted body arrived (they fade in), or −1 while it loads. */
  born: number;
  /** 1 in the winner's light, −1 out of it. */
  glory: number;
}

export function Characters() {
  const game = useGame((s) => s.game);
  const screen = useGame((s) => s.screen);
  const camera = useThree((s) => s.camera);

  // Who sits where: players in a game, or the default cast on the title screen.
  const seats: SeatInfo[] = useMemo(() => {
    const out: SeatInfo[] = [];
    if (game && screen === 'game') {
      for (const p of game.players) out.push({ seat: p.id % 4, token: p.token, color: p.color, look: p.look ?? DEFAULT_LOOK, player: p });
    } else {
      DEFAULT_CAST.forEach((c, i) => out.push({ seat: i, token: c.token, color: c.color, look: DEFAULT_LOOK, player: null }));
    }
    return out;
  }, [game?.players.map((p) => `${p.id}${p.token}${p.color}${JSON.stringify(p.look ?? 0)}`).join(','), screen, !!game]); // eslint-disable-line react-hooks/exhaustive-deps

  const detail: Detail = useGame((s) => s.settings.quality === 'low' || s.settings.quality === 'medium') ? 'lite' : 'full';
  const compact = useGame(s => s.settings.quality === 'low');
  const key = `${compact}|${detail}|${seats.map((s) => `${s.seat}:${s.token}:${s.color}:${JSON.stringify(s.look)}`).join('|')}`;
  const runtime = useMemo(() => {
    SEAT_ANGLE.forEach((angle, i) => {
      SEAT_TURN[i].makeRotationY(angle);
      SEAT_BACK[i].makeRotationY(-angle);
    });
    const list: SeatRuntime[] = [];
    for (let seat = 0; seat < 4; seat++) {
      const info = seats.find((s) => s.seat === seat);
      const group = new Group();
      group.rotation.y = SEAT_ANGLE[seat];
      const body = new Group();
      body.position.set(0, FLOOR_Y, SEAT_Z);
      const lens = new Group();
      lens.matrixAutoUpdate = false;
      lens.add(body);
      group.add(lens);
      body.add(buildChair());
      const hatch = makeHatch();
      hatch.root.position.set(0, FLOOR_Y + 0.05, SEAT_Z);
      hatch.root.visible = false;
      group.add(hatch.root);
      const cage = makeCage();
      cage.position.set(0, 200, SEAT_Z + 1);
      cage.visible = false;
      group.add(cage);
      let actor: Actor | null = null;
      let worn: Dressed | null = null;
      if (info) {
        const rig = buildControl(info.token);
        const id = CAST[info.token].id;
        addProps(rig, id);
        addThings(rig, id);
        body.add(rig.root);
        actor = new Actor(rig, CAST[info.token], seat);
        const drink = placeDrink(id);
        drink.root.position.set(DRINK_AT.x, TABLE_TOP, SEAT_Z + DRINK_AT.z);
        group.add(drink.root);
        actor.cup = drink.cup;
        worn = dress(rig, info.token, info.look, info.color);
        if (!compact) {
          const prop = buildPlaceProp(info.token);
          prop.position.set(PROP_AT[0], TABLE_TOP, PROP_AT[1]);
          prop.scale.setScalar(0.72);
          group.add(prop);
        }
      }
      const turned = (x: number, y: number, z: number) => new Vector3(x, y, z).applyAxisAngle(UP, SEAT_ANGLE[seat]);
      list.push({ actor, worn, group, lens, lensWorld: new Matrix4(), head: turned(0, 22, 39), pivot: turned(0, 0, HANDS_AT), body, hatch, cage, cageY: 200, drop: { t: 0, phase: info?.player?.bankrupt ? 'done' : 'none' }, fade: 1, born: -1, glory: 0 });
    }
    return list;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // A handle for automated visual checks.
  if (typeof window !== 'undefined') (window as unknown as { __mpSeats?: SeatRuntime[] }).__mpSeats = runtime;

  // The sculpted bodies arrive when they have loaded; a cast change disposes what it leaves behind.
  useEffect(() => {
    let live = true;
    for (const s of seats) {
      const r = runtime[s.seat];
      if (!r.actor) continue;
      loadModel(s.token, detail).then(
        (model) => {
          if (!live || !r.actor) return;
          const bot = !!useGame.getState().game?.players[s.seat]?.bot;
          attachBody(r.actor.rig, model, s.look, bot ? outside(s.token, s.look) : 'regions');
          r.born = 0;
        },
        (e) => console.error('Could not load a character', e),
      );
    }
    return () => {
      live = false;
      for (const r of runtime) {
        r.worn?.dispose();
        r.actor?.rig.dispose();
        r.group.traverse((o) => {
          const m = o as Mesh;
          if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
        });
      }
    };
  }, [runtime]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wait for the seated cast before dealing.
  useEffect(() => {
    stageHooks.seated = () => screen === 'game' && runtime.every((r) => !r.actor || r.born > 0.5);
    return () => void (stageHooks.seated = () => true);
  }, [runtime, screen]);
  // Speech bubbles: one line per character at a time, shown over their head for a few seconds.
  const [bubbles, setBubbles] = useState<({ text: string; key: number } | null)[]>([null, null, null, null]);
  const bubbleGroups = useRef<(Group | null)[]>([]);
  const speak = (seat: number, moment: Moment, chance = 1) => {
    const a = runtime[seat % 4]?.actor;
    if (!a || a.gone || seat % 4 === camSeat.seat || Math.random() > chance) return;
    say(seat, lineFor(a.member.id, moment), 3600);
  };
  // Whatever is said at the table, by whichever part of the game, goes up over the right head. Not over your own.
  useEffect(
    () =>
      onSay(({ seat, text, key, ms }) => {
        const at = seat % 4;
        const a = runtime[at]?.actor;
        if (!a || a.gone || at === camSeat.seat) return;
        setBubbles((prev) => prev.map((b, i) => (i === at ? { text, key } : b)));
        // (Automated visual checks can hold bubbles longer with window.__mpBubbleMs.)
        const held = (window as unknown as { __mpBubbleMs?: number }).__mpBubbleMs ?? ms;
        window.setTimeout(() => setBubbles((prev) => prev.map((b, i) => (i === at && b?.key === key ? null : b))), held);
      }),
    [runtime],
  );
  /** Someone at the table (not the one it happened to) grumbles about it. */
  const grumble = (except: number, chance = 0.4) => {
    const others = runtime.map((r, i) => (r.actor && !r.actor.gone && i !== except % 4 ? i : -1)).filter((i) => i >= 0);
    if (others.length) speak(others[Math.floor(Math.random() * others.length)], 'jealous', chance);
  };

  const actors = useMemo(() => runtime.map(r => r.actor), [runtime]);
  const ranks = useMemo(() => game?.players.filter(p => !p.bankrupt).sort((a,b) => b.cash - a.cash) ?? [], [game]);
  // Routine invoices start and finish in the same tick, between rendered frames.
  useEffect(() => onGameEvent((e, when) => {
    if (when !== 'start' || e.t !== 'pay' || e.amount >= 200 ||
        typeof e.to !== 'number' || typeof e.from !== 'number') return;
    actors[e.from % 4]?.react('pay');
    actors[e.to % 4]?.react('collect');
    speak(e.to, 'collect', 0.4);
  }), [actors]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastEvent = useRef(-1);
  const lastFaceoff = useRef('');
  const lastReaction = useRef(0);
  const clock = useRef(0);
  const rain = useRef({ until: 0, seat: -1 });
  const tmp = useMemo(() => ({ a: new Vector3(), b: new Vector3(), head: new Vector3() }), []);

  useEffect(() => {
    const onSlam = () => {
      sfx.play('bonk', 0, 0.9);
      window.dispatchEvent(new CustomEvent('mp:shake', { detail: { amount: 0.6 } }));
    };
    window.addEventListener('mp:slam', onSlam);
    return () => window.removeEventListener('mp:slam', onSlam);
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    clock.current += dt;
    const t = clock.current;
    const st = useGame.getState();
    const g = st.game;
    const inGame = st.screen === 'game' && !!g;
    const viewerSeat = inGame && st.settings.view !== 'top' ? camSeat.seat : -1;

    const actorOf = (i: number | null | undefined) => (typeof i === 'number' ? runtime[i % 4]?.actor ?? null : null);
    const headOf = (i: number, out: Vector3) => {
      const a = actorOf(i);
      if (a) a.rig.bones.head.getWorldPosition(out);
      else out.set(0, 20, 0);
      return out;
    };

    // --- Game events: react once per played event.
    const play = st.playing;
    if (inGame && play && play.id !== lastEvent.current) {
      lastEvent.current = play.id;
      handleEvent(play.event);
    }

    function handleEvent(e: GameEvent) {
      /** Runs once this share of the event has been played. */
      const after = (share: number, fn: () => void) => window.setTimeout(fn, (play?.dur ?? 0) * 1000 * share);
      switch (e.t) {
        case 'dice':
          actorOf(e.player)?.react('throw');
          speak(e.player, 'dice', 0.3);
          break;
        case 'buy':
          actorOf(e.player)?.react('buy');
          speak(e.player, 'buy');
          grumble(e.player, 0.35);
          for (const a of actors) if (a && a.seat !== e.player % 4 && Math.random() < 0.5) a.feel('glare', 3.5);
          break;
        case 'deal': {
          // Nobody hides what they think of their cards.
          const price = SPACES[e.space].price ?? 0;
          actorOf(e.player)?.feel(price >= 240 ? 'grin' : price <= 110 ? 'disdain' : 'smug', 2.6);
          break;
        }
        case 'pay':
          if (typeof e.from === 'number') actorOf(e.from)?.react('pay');
          if (typeof e.to === 'number') actorOf(e.to)?.react('collect');
          if (typeof e.from === 'number' && typeof e.to === 'number') {
            speak(e.from, 'pay');
            window.setTimeout(() => speak(e.to as number, 'collect'), 700);
          } else if (typeof e.from === 'number') speak(e.from, 'pay', 0.5);
          break;
        case 'card':
          actorOf(e.player)?.react(Math.random() < 0.5 ? 'take' : 'scheme');
          speak(e.player, 'card', 0.6);
          break;
        case 'court':
          actorOf(e.player)?.react('take');
          sfx.play('gavel', 0.4);
          speak(e.player, 'court');
          break;
        case 'monopoly':
          actorOf(e.player)?.react('victory');
          speak(e.player, 'monopoly');
          grumble(e.player, 0.7);
          for (const a of actors) {
            if (a && a.seat !== e.player % 4) {
              headOf(e.player, a.actorLook);
              a.react('jawdrop');
            }
          }
          break;
        case 'payday':
          actorOf(e.player)?.react('payday');
          speak(e.player, 'payday', 0.7);
          break;
        case 'auction':
          actors.forEach((a, i) => a && window.setTimeout(() => a.react('scheme'), i * 140));
          break;
        case 'trade':
          if (e.accepted) {
            const a = actorOf(e.offer.from);
            const b = actorOf(e.offer.to);
            if (a && b) {
              headOf(e.offer.to, a.actorLook);
              headOf(e.offer.from, b.actorLook);
            }
            a?.react('handshake');
            b?.react('handshake');
          } else {
            actorOf(e.offer.from)?.react('ouch');
            actorOf(e.offer.from)?.feel('glare', 4);
            actorOf(e.offer.to)?.feel('smug', 2);
          }
          break;
        case 'antitrust':
          if (!st.settings.reduceMotion) window.dispatchEvent(new CustomEvent('mp:shake', { detail: { amount: 0.32 } }));
          actorOf(e.player)?.react('ouch');
          break;
        case 'bankrupt': {
          const r = runtime[e.player % 4];
          r.actor?.react('yelp');
          r.drop = { t: 0, phase: 'falling' };
          speak(e.player, 'bankrupt');
          sfx.play('trombone', 0.5);
          break;
        }
        case 'wheel': {
          // Everyone leans in while the ball runs (see `keen` below); when it settles, each takes it their own way.
          const hit = g?.players.filter((p) => !p.bankrupt) ?? [];
          const owns = (p: Player) => !!e.group && GROUPS[e.group].members.some((m) => g!.props[m].owner === p.id);
          const rich = [...hit].sort((a, b) => b.cash - a.cash)[0];
          after(LAND, () => {
            const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
            const happy = e.event === 'boom' ? hit.filter(owns) : e.event === 'freeze' || e.event === 'windfall' ? [] : hit;
            const sad = e.event === 'boom' ? hit.filter((p) => !owns(p)) : e.event === 'freeze' ? hit : e.event === 'windfall' && rich ? [rich] : [];
            for (const p of happy) actorOf(p.id)?.feel('delight', 4);
            for (const p of sad) actorOf(p.id)?.feel(e.event === 'freeze' ? 'disdain' : 'glare', 4);
            if (happy.length) {
              const p = pick(happy);
              actorOf(p.id)?.react('clap');
              speak(p.id, 'lucky', 0.8);
            }
            if (sad.length) {
              const p = pick(sad);
              window.setTimeout(() => {
                actorOf(p.id)?.react(e.event === 'windfall' ? 'ouch' : 'brow');
                speak(p.id, 'unlucky', 0.8);
              }, 500);
            }
          });
          break;
        }
        case 'trick': {
          // The one with the card enjoys it; whoever it was meant for does not, unless their lawyer was in.
          const a = actorOf(e.player);
          const b = e.target !== undefined ? actorOf(e.target) : null;
          if (a && e.target !== undefined) headOf(e.target, a.actorLook);
          a?.react('scheme');
          a?.feel('smug', 4);
          speak(e.player, 'trick', 0.8);
          if (b) {
            headOf(e.player, b.actorLook);
            after(0.5, () => {
              b.react(e.blocked ? 'laugh' : 'ouch');
              b.feel(e.blocked ? 'smug' : 'glare', 6);
              if (e.blocked) a?.feel('sulk', 5);
              speak(e.target!, e.blocked ? 'blocked' : 'tricked');
            });
          }
          break;
        }
        case 'skill': {
          // Their big moment: everybody it costs something takes it personally.
          const a = actorOf(e.player);
          if (a && e.target !== undefined) headOf(e.target, a.actorLook);
          a?.react('skill');
          a?.feel('smug', 5);
          const hit = e.skill === 'levy' ? (g?.players.filter((p) => p.id !== e.player && !p.bankrupt).map((p) => p.id) ?? []) : e.target !== undefined ? [e.target] : [];
          hit.forEach((id, i) => {
            const b = actorOf(id);
            if (!b) return;
            headOf(e.player, b.actorLook);
            after(0.5 + i * 0.09, () => {
              b.react('ouch');
              b.feel('glare', 6);
            });
          });
          // The banner has the words for now; whoever it hit has their say once it is gone.
          if (e.target !== undefined) window.setTimeout(() => speak(e.target!, 'tricked'), 3700);
          break;
        }
        case 'lunch':
          actorOf(e.player)?.react('clap');
          actorOf(e.player)?.feel('delight', 3);
          actorOf(g?.props[e.space]?.owner)?.react('ouch');
          break;
        case 'bounty':
          if (e.claimedBy === null) {
            // A price on someone's head: they shrug it off while the others start plotting.
            actorOf(e.player)?.react('brow');
            if (!e.grown || e.amount % 100 === 0) speak(e.player, 'hunted');
            for (const a of actors) if (a && a.seat !== e.player % 4) a.feel('scheme', 5);
          } else {
            actorOf(e.claimedBy)?.react('collect');
            actorOf(e.player)?.feel('sulk', 5);
            speak(e.claimedBy, 'collect');
          }
          break;
        case 'finale': {
          const ready = actors.filter((a) => !!a && !a.gone && a.seat !== viewerSeat) as Actor[];
          ready.forEach((a, i) =>
            window.setTimeout(() => {
              a.react(a.member.id === 'brick' ? 'slam' : i % 2 ? 'clap' : 'scheme');
              a.feel('scheme', 7);
              if (i < 2 || Math.random() < 0.4) speak(a.seat, 'finale');
            }, 250 + i * 650),
          );
          break;
        }
        case 'gameOver':
          actors.forEach((a) => {
            if (!a) return;
            if (e.winner !== null && a.seat === e.winner % 4) a.react('win');
            else {
              if (e.winner !== null) headOf(e.winner, a.actorLook);
              // Your own hands stay down, or they would hide the winner from you.
              if (a.seat !== viewerSeat) a.react('slowclap');
            }
          });
          if (e.winner !== null) {
            rain.current = { until: t + 6, seat: e.winner % 4 };
            speak(e.winner, 'win');
          }
          break;
        default:
          break;
      }
    }

    // --- A choice with somebody at the other end of it: they look you in the eye and say so.
    const facing = g && inGame && !isBusy(st) ? faceoffOf(g) : null;
    const faceKey = facing ? `${g!.turn}|${facing.who}|${facing.about}` : '';
    if (faceKey !== lastFaceoff.current) {
      lastFaceoff.current = faceKey;
      if (facing) {
        const proposer = g!.players[facing.who];
        const wary = facing.about === 'offer' && proposer.bot && g!.dynamic &&
          Number(proposer.memory[`snub:${facing.to}`]) >= g!.round;
        const a = actorOf(facing.who);
        if (a) {
          if (facing.to === viewerSeat) a.actorLook.copy(camera.position);
          else headOf(facing.to, a.actorLook);
          a.feel(wary ? 'glare' : ({ offer: 'charm', owed: 'stern' } as const)[facing.about], 20);
          a.react(facing.about);
        }
        speak(facing.who, wary ? 'snub' : facing.about);
      }
    }

    // --- Online quick reactions play as gestures on the sender's character.
    const reactions = useOnline.getState().reactions;
    for (const r of reactions) {
      if (r.key > lastReaction.current) {
        lastReaction.current = r.key;
        const a = actorOf(r.seat);
        const clip = REACTION_CLIP[r.id];
        if (a && clip) {
          if (g) headOf(g.current, a.actorLook);
          a.react(clip);
        }
      }
    }

    // --- Clips asked for by the table pranks (a throw, a yelp), with a glance at whoever is involved.
    while (clipQueue.length) {
      const c = clipQueue.shift()!;
      const a = actorOf(c.seat);
      if (!a || a.gone) continue;
      if (c.lookAt !== undefined) headOf(c.lookAt, a.actorLook);
      a.react(c.clip);
    }

    // --- Who looks where at rest: the player whose turn it is, the dice, the viewer now and then.
    const current = g ? g.current % 4 : -1;

    runtime.forEach((r, seat) => {
      const a = r.actor;
      if (!a) return;
      const p = g?.players.find((pp) => pp.id % 4 === seat) ?? null;
      a.viewer.copy(camera.position);
      a.dice.copy(diceWorld);
      a.active = current === seat;
      a.caged = !!p?.inCourt && r.drop.phase === 'none';
      if (p) a.fortune = ranks.length > 1 ? 1 - ranks.findIndex((x) => x.id === p.id) / (ranks.length - 1) : 0.5;
      a.pan = 0.8 * Math.sin(SEAT_ANGLE[seat] - SEAT_ANGLE[Math.max(0, viewerSeat)]);
      // Idle look: the dice while they roll, the active player otherwise, sometimes you.
      const idle = a.idleLook;
      const phase = Math.sin(t * 0.21 + seat * 1.7);
      const show = st.playing?.event;
      a.keen = show && (show.t === 'wheel') ? 1 : show?.t === 'dice' ? 0.5 : g && isFinale(g) ? 0.35 : 0;
      if (show?.t === 'dice' || show?.t === 'move' || show?.t === 'wheel') {
        idle.kind = 'board';
        if (show.t === 'move') idle.point.copy(tokenWorld[show.player]);
        else if (show.t === 'wheel') idle.point.set(Math.sin(t * 5) * 4 * wheelView.spin, SURFACE_WORLD, Math.cos(t * 5) * 4 * wheelView.spin);
        else idle.point.copy(diceWorld);
      } else if (facing && facing.who % 4 === seat) {
        idle.kind = facing.to === viewerSeat ? 'viewer' : 'board';
        headOf(facing.to, idle.point);
      } else if (current >= 0 && current !== seat && phase > -0.3) {
        idle.kind = 'board';
        headOf(current, idle.point);
      } else if (phase < -0.5) {
        idle.kind = 'viewer';
      } else {
        idle.kind = 'board';
        idle.point.set(Math.sin(t * 0.13 + seat) * 6, 4, Math.cos(t * 0.11 + seat) * 6);
      }
      a.remoteGaze = remoteGaze.get(seat) ?? null;

      // Trapdoor: the floor opens, chair and character drop, the empty chair rises back up, spinning.
      const d = r.drop;
      r.hatch.root.visible = d.phase === 'falling' || d.phase === 'rising';
      if (d.phase !== 'none') {
        d.t += dt;
        if (d.phase === 'falling') {
          const open = Math.min(1, d.t / 0.25);
          r.hatch.flaps.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * open * 1.5));
          if (d.t > 0.25) r.body.position.y = FLOOR_Y - 0.5 * 220 * (d.t - 0.25) ** 2;
          if (d.t > 1.4) {
            d.phase = 'rising';
            d.t = 0;
            a.gone = true;
            a.rig.root.visible = false;
          }
        } else if (d.phase === 'rising') {
          const f = Math.min(1, d.t / 1.2);
          r.body.position.y = FLOOR_Y - 90 * (1 - f) ** 2;
          r.body.rotation.y = (1 - f) * Math.PI * 4;
          if (f >= 1) {
            d.phase = 'done';
            r.hatch.flaps.forEach((fl) => (fl.rotation.z = 0));
          }
        } else {
          a.gone = true;
          a.rig.root.visible = false;
          r.body.position.y = FLOOR_Y;
        }
      }

      // The cage: drops with a bounce for court, lifts on release.
      const want = a.caged ? 0 : 200;
      const prev = r.cageY;
      r.cageY += (want - r.cageY) * (1 - Math.exp(-dt * (a.caged ? 7 : 2)));
      if (a.caged && prev > 12 && r.cageY <= 12) sfx.play('gavel', 0, 0.8);
      r.cage.position.y = FLOOR_Y + 18 + r.cageY + (a.caged ? Math.sin(t * 9) * Math.max(0, r.cageY) * 0.02 : 0);
      r.cage.visible = r.cageY < 190;

      // First person, and the pose (worked out as if there were no lens).
      // From above you still look out of your own head: hair must not cover the board.
      const mine = seat === viewerSeat || (inGame && st.settings.view === 'top' && seat === camSeat.seat);
      setFirstPerson(a.rig, mine);
      a.rig.lens = mine ? null : portraitLens(r.lensWorld, camera, r.head, r.pivot);
      r.lens.matrix.identity();
      r.lens.matrixWorldNeedsUpdate = true;
      a.update(dt, t, null);
      a.rig.bones.head.getWorldPosition(r.head);
      if (a.rig.lens) r.lens.matrix.multiplyMatrices(SEAT_BACK[seat], r.lensWorld).multiply(SEAT_TURN[seat]);
      r.lens.updateMatrixWorld(true);
      tmp.head.setFromMatrixPosition(a.rig.bones.head.matrixWorld);
      headWorld[seat].copy(tmp.head).add(tmp.b.set(0, 6, 0));

      // The dithered fade near the camera.
      const dist = tmp.head.distanceTo(camera.position);
      const goal = mine ? 1 : Math.min(1, Math.max(0, (dist - 9) / 10));
      r.fade += (goal - r.fade) * (1 - Math.exp(-dt * 10));
      if (r.born >= 0) r.born += rawDt;
      const shown = r.fade * Math.min(1, Math.max(0, r.born) / 0.6);
      if (!a.gone) setFade(a.rig, shown);

      // Portrait light: the pendants' warm glow on every face, and an edge in the colour of the neon behind.
      const lit = a.rig.model?.shared;
      if (lit) {
        // Whoever has just won stands in the light, and the others step back out of it.
        const won = t < rain.current.until && rain.current.seat >= 0 ? (rain.current.seat === seat ? 1 : -1) : 0;
        r.glory += (won - r.glory) * (1 - Math.exp(-dt * 3));
        lightPerson(lit, a.rig.root, r.head, (0.12 + 0.20 * lightState.pendantPower) * (1 + (r.glory > 0 ? 1.1 : 0.45) * r.glory));
        lit.uKeyColor.value.copy(lightState.pendantColor).lerp(WHITE, 0.82);
        const n = RIM[sideOf(seat)];
        lit.uRim.value.set(n.r, n.g, n.b, 0.42 * lightState.neonPower);
      }

      r.worn?.show(!mine && shown > 0.5);
      r.worn?.update(dt, t);
    });

    // Speech bubbles ride beside each head, at mouth height, on the character's right, so they stay in
    // shot even when the head is near the top of the frame.
    bubbleGroups.current.forEach((g, seat) => {
      if (!g) return;
      const ang = SEAT_ANGLE[seat];
      g.position.copy(headWorld[seat]).add(tmp.b.set(Math.cos(ang) * 11, -5, -Math.sin(ang) * 11));
    });

    // The table throws its banknotes in the air for the winner.
    if (t < rain.current.until && rain.current.seat >= 0) {
      const head = headOf(rain.current.seat, tmp.a);
      if (t < rain.current.until - 2 && Math.random() < dt * 26) {
        spawn('bill', tmp.b.set(head.x * 0.7 + (Math.random() - 0.5) * 44, 46 + Math.random() * 12, head.z * 0.7 + (Math.random() - 0.5) * 44), {
          vel: new Vector3(0, -8, 0),
          gravity: 24,
          life: 6,
          size: 0.92 + Math.random() * 0.12,
        });
      }
    }
  });

  return (
    <group>
      {runtime.map((r, i) => (
        <primitive key={`${key}-${i}`} object={r.group} />
      ))}
      {[0, 1, 2, 3].map((seat) => (
        <group
          key={`bubble-${seat}`}
          ref={(g) => {
            bubbleGroups.current[seat] = g;
          }}
        >
          {bubbles[seat] ? (
            <Html center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }} calculatePosition={onPage(bubbles[seat]!.text)}>
              <div key={bubbles[seat]!.key} className="speech">
                {bubbles[seat]!.text}
              </div>
            </Html>
          ) : null}
        </group>
      ))}
      <SmallThings />
    </group>
  );
}
