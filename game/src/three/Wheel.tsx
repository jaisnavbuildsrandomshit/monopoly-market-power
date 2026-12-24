import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
} from 'three';
import { sfx } from '../audio/sfx';
import type { WheelId, WheelState } from '../engine/types';
import { WHEEL_INFO, WHEEL_SLOTS, wheelNow } from '../engine/wheel';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { camSeat } from './CameraRig';
import { SEAT_ANGLE } from './seating';
import { scanned } from './bar/scan';
import { C, Deco, disposeModel } from './kit';
import { SURFACE_Y, WHEEL_R } from './layout';
import { drawIcon } from './tileAtlas';

// The Market Wheel: a roulette wheel let into the middle of the board under a sheet of glass, so the dice
// still have a flat floor to land on. The rules have already chosen the pocket; this plays the spin and
// brings the winning pocket to rest in front of whoever is watching.

const N = WHEEL_SLOTS.length;
const STEP = (Math.PI * 2) / N;
/** Radii of the rotor: hub, the printed pockets, and the ring of ball pockets round them. */
const HUB = 3.05;
const ART = 5.72;
const ROTOR = 6.42;
/** The painted face, from the rim inward: [radius, height]. */
const FACE: [number, number][] = [
  [ROTOR, -0.66],
  [5.8, -0.66],
  [5.74, -0.56],
  [HUB, -0.4],
  [0.9, -0.34],
  [0, -0.34],
];
const BALL = 0.2;
const TRACK_R = 6.79;
const TRACK_Y = -0.37 + BALL;
const POCKET_R = 6.1;
const POCKET_Y = -0.66 + BALL;
/** The part of the event spent spinning (the banner shows the result at the same moment). */
export const LAND = 0.55;

const LABEL: Record<WheelId, { text: string; icon: string }> = {
  boom: { text: 'BOOM', icon: 'flame' },
  sale: { text: 'SALE', icon: 'tag' },
  freeze: { text: 'FREEZE', icon: 'snow' },
  stimulus: { text: 'CASH', icon: 'note' },
  subsidy: { text: 'BUILD', icon: 'factory' },
  grant: { text: 'GRANT', icon: 'note' },
  windfall: { text: 'TAX', icon: 'columns' },
  bonus: { text: 'WAGES', icon: 'bell' },
};

/** What the wheel is showing: the rules may be a spin ahead of what has been played. */
export const wheelView: { slot: number | null; live: WheelState | null; spin: number } = { slot: null, live: null, spin: 0 };

const mod = (a: number, b: number) => ((a % b) + b) % b;
const smooth = (x: number) => x * x * (3 - 2 * x);

// ---------------------------------------------------------------------------
// The painted face.
// ---------------------------------------------------------------------------

/** The face as a picture, and what it is made of (roughness in green, metal in blue). */
function facePaint(): { map: CanvasTexture; stuff: CanvasTexture } {
  const make = (S: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = S;
    const t = new CanvasTexture(canvas);
    t.anisotropy = 16;
    return { canvas, t };
  };
  const a = make(2048);
  const b = make(1024);
  a.t.colorSpace = SRGBColorSpace;
  const FOIL = '#d8ae62';
  const IVORY = '#efe6d2';

  const paint = (canvas: HTMLCanvasElement, ink: (c: string) => string) => {
    const S = canvas.width;
    const k = S / (ROTOR * 2);
    const u = S / 2048;
    const c = canvas.getContext('2d')!;
    const mid = S / 2;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = ink('#0c0a09');
    c.fillRect(0, 0, S, S);
    const wedge = (i: number, r0: number, r1: number) => {
      const q = i * STEP - Math.PI / 2;
      c.beginPath();
      c.arc(mid, mid, r1 * k, q - STEP / 2, q + STEP / 2);
      c.arc(mid, mid, r0 * k, q + STEP / 2, q - STEP / 2, true);
      c.closePath();
    };
    WHEEL_SLOTS.forEach((id, i) => {
      const hsl = { h: 0, s: 0, l: 0 };
      new Color(WHEEL_INFO[id].color).getHSL(hsl);
      const tone = (l: number, s = 0.72) => `#${new Color().setHSL(hsl.h, Math.min(1, hsl.s * s), l).getHexString()}`;
      // Dark lacquer, deeper toward the hub.
      wedge(i, HUB, ART);
      const fill = c.createRadialGradient(mid, mid, HUB * k, mid, mid, ART * k);
      fill.addColorStop(0, ink(tone(0.10)));
      fill.addColorStop(1, ink(tone(0.25)));
      c.fillStyle = fill;
      c.fill();
      wedge(i, ART, ROTOR);
      c.fillStyle = ink(i % 2 ? '#4a0a10' : '#0d0b0b');
      c.fill();
      c.save();
      c.translate(mid, mid);
      // "Up" is toward the middle, like the spaces: the pocket nearest you is the one you read.
      c.rotate(i * STEP + Math.PI);
      const { text, icon } = LABEL[id];
      drawIcon(c, icon, 0, 3.95 * k, (icon === 'note' ? 1.5 : 1.62) * u, ink(FOIL), ink(tone(0.18)));
      let size = 112;
      do c.font = `600 ${--size * u}px "Barlow Condensed", sans-serif`;
      while (c.measureText(text).width > 1.5 * k);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = ink(IVORY);
      c.fillText(text, 0, 5.12 * k);
      c.restore();
    });
    // Foil between the pockets and round them, a compass rose on the hub.
    c.strokeStyle = c.fillStyle = ink(FOIL);
    c.lineWidth = 7 * u;
    for (let i = 0; i < N; i++) {
      const q = (i + 0.5) * STEP;
      c.beginPath();
      c.moveTo(mid + Math.sin(q) * HUB * k, mid - Math.cos(q) * HUB * k);
      c.lineTo(mid + Math.sin(q) * ART * k, mid - Math.cos(q) * ART * k);
      c.stroke();
    }
    for (const [r, w] of [[ART - 0.1, 5], [HUB + 0.14, 5], [HUB - 0.22, 12], [HUB - 0.4, 4], [1.5, 7]]) {
      c.lineWidth = w * u;
      c.beginPath();
      c.arc(mid, mid, r * k, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const q = (i / 16) * Math.PI * 2;
      const w = i % 2 ? 0.05 : 0.10;
      const far = i % 2 ? 2.1 : 2.52;
      c.beginPath();
      c.moveTo(mid + Math.cos(q - w) * 1.55 * k, mid + Math.sin(q - w) * 1.55 * k);
      c.lineTo(mid + Math.cos(q) * far * k, mid + Math.sin(q) * far * k);
      c.lineTo(mid + Math.cos(q + w) * 1.55 * k, mid + Math.sin(q + w) * 1.55 * k);
      c.fill();
    }
  };
  const draw = () => {
    paint(a.canvas, (c) => c);
    paint(b.canvas, (c) => (c === FOIL ? '#0044ff' : c === IVORY ? '#008200' : '#003c00'));
    a.t.needsUpdate = b.t.needsUpdate = true;
  };
  draw();
  void FONTS_READY.then(draw);
  return { map: a.t, stuff: b.t };
}

/** A turned shape with the canvas laid on it from above. */
function turned(profile: [number, number][], size: number): LatheGeometry {
  const g = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    128,
  );
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (size * 2) + 0.5, 0.5 - p.getZ(i) / (size * 2));
  return g;
}

/** One pocket of the face, lifted a hair above the paint: the light over the winner. */
function pocketGlow(): BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const rows: [number, number][] = [FACE[0], FACE[1], FACE[2], FACE[3]];
  const across = 8;
  rows.forEach(([r, y]) => {
    for (let j = 0; j <= across; j++) {
      const a = (j / across - 0.5) * (STEP - 0.02);
      pos.push(Math.sin(a) * r, y + 0.015, -Math.cos(a) * r);
    }
  });
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      idx.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function rotorGold() {
  const d = new Deco();
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) * STEP;
    d.box('metal', C.gold, 0.08, 0.22, ROTOR - 5.76, Math.sin(a) * 6.09, -0.68, -Math.cos(a) * 6.09, { ry: Math.PI - a });
  }
  const flat = { rx: Math.PI / 2 };
  d.ring('metal', C.gold, 5.76, 0.045, 0, -0.55, 0, flat, Math.PI * 2, 96);
  d.ring('metal', C.gold, HUB, 0.055, 0, -0.39, 0, flat, Math.PI * 2, 72);
  // The turret: a low dome with four arms (nothing here may reach the glass).
  d.lathe('metal', C.gold, [[1.2, 0], [1.05, 0.07], [0.66, 0.12], [0.44, 0.22], [0.26, 0.31], [0, 0.34]], 0, -0.34, 0, 32);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    d.rod('metal', C.gold, 0.08, [Math.sin(a) * 0.2, -0.15, Math.cos(a) * 0.2], [Math.sin(a) * 1.3, -0.15, Math.cos(a) * 1.3], 8);
    d.ball('enamel', C.red, 0.17, Math.sin(a) * 1.38, -0.14, Math.cos(a) * 1.38, 1, 1, 1, 16);
  }
  return d.build();
}

function bowlGold() {
  const d = new Deco();
  const flat = { rx: Math.PI / 2 };
  d.ring('metal', C.gold, WHEEL_R - 0.02, 0.055, 0, 0.035, 0, flat, Math.PI * 2, 128);
  d.ring('metal', C.brass, 6.52, 0.035, 0, -0.4, 0, flat, Math.PI * 2, 128);
  // The little gold diamonds that make the ball hop.
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    d.at(Math.sin(a) * 6.98, -0.2, Math.cos(a) * 6.98, 1, () => d.ball('metal', C.gold, 0.1, 0, 0, 0, i % 2 ? 2 : 0.7, 0.7, i % 2 ? 0.7 : 1.4, 8), { ry: a });
  }
  return d.build();
}

// ---------------------------------------------------------------------------
// The spin.
// ---------------------------------------------------------------------------

interface Spin {
  id: number;
  slot: number;
  /** Rotor angle at the start, and how far it turns before it stops. */
  from: number;
  turn: number;
  /** How far ahead of its pocket (round the rotor) the ball starts. */
  lead: number;
  lastFret: number;
  lastTick: number;
}

/** Rotor angle that puts pocket `slot` in front of a seat. */
const facing = (slot: number, seat: number) => slot * STEP - Math.PI + SEAT_ANGLE[Math.max(0, seat) % 4];

const tint = new Color();
const GOLD_LIGHT = new Color('#ffcf80');

export function Wheel() {
  const paint = useMemo(facePaint, []);
  const parts = useMemo(() => {
    const face = new Mesh(turned(FACE, ROTOR), new MeshPhysicalMaterial({ map: paint.map, roughnessMap: paint.stuff, metalnessMap: paint.stuff, roughness: 1, metalness: 1, clearcoat: 0.5, clearcoatRoughness: 0.1, emissive: '#ffffff', emissiveMap: paint.map, emissiveIntensity: 0.04 }));
    face.receiveShadow = true;
    const bowl = new Mesh(
      turned([[WHEEL_R, 0.05], [7.13, 0.01], [7.09, -0.12], [7.02, -0.3], [6.92, -0.37], [6.6, -0.37], [6.5, -0.43], [6.45, -0.72], [6.2, -0.74]], WHEEL_R),
      scanned('walnut', { repeat: [0.6, 0.6], color: '#7a4a2e', roughness: 0.8, clearcoat: 0.8, clearcoatRoughness: 0.08, side: DoubleSide }),
    );
    bowl.receiveShadow = true;
    // Lit from under the rim, in the colour of what the wheel has brought.
    const ring = new Mesh(new TorusGeometry(7.06, 0.06, 8, 96).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: GOLD_LIGHT }));
    ring.position.y = -0.07;
    const glow = new Mesh(pocketGlow(), new MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    const ball = new Mesh(new SphereGeometry(BALL, 16, 12), new MeshPhysicalMaterial({ color: '#f3ece0', roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.06 }));
    ball.castShadow = true;
    // The dice land on a sheet of glass nobody sees: all there is of it is the shadows that fall on it.
    const disc = new CircleGeometry(WHEEL_R - 0.03, 64).rotateX(-Math.PI / 2);
    const shade = new Mesh(disc, new ShadowMaterial({ opacity: 0.42, depthWrite: false }));
    shade.position.y = SURFACE_Y - 0.006;
    shade.receiveShadow = true;
    shade.renderOrder = 2;
    return { face, bowl, ring, glow, ball, shade, gold: rotorGold(), trim: bowlGold() };
  }, [paint]);
  const rotor = useRef<Group>(null);
  const spin = useRef<Spin | null>(null);
  /** 1 right after a result, fading out. */
  const flash = useRef(0);

  useEffect(
    () => () => {
      disposeModel(parts.gold);
      disposeModel(parts.trim);
      for (const m of [parts.face, parts.bowl, parts.ring, parts.glow, parts.ball, parts.shade]) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
      paint.map.dispose();
      paint.stuff.dispose();
    },
    [parts, paint],
  );

  useFrame((state, dt) => {
    const r = rotor.current;
    if (!r) return;
    const st = useGame.getState();
    const play = st.playing;
    const calm = st.settings.reduceMotion;
    const t = state.clock.elapsedTime;
    const { ball, glow, ring } = parts;

    // Nothing left to play: show what the rules say (a loaded or joined game starts here).
    if (!play && st.queue.length === 0) {
      wheelView.slot = st.game?.wheel?.slot ?? null;
      wheelView.live = st.game ? wheelNow(st.game) : null;
    }

    if (play && play.event.t === 'wheel') {
      const e = play.event;
      let s = spin.current;
      if (!s || s.id !== play.id) {
        const from = r.rotation.y;
        const end = facing(e.slot, camSeat.seat);
        const before = wheelView.slot ?? 0;
        s = {
          id: play.id,
          slot: e.slot,
          from,
          turn: 5 + mod(from - end - 5, Math.PI * 2),
          lead: 14 + mod((before - e.slot) * STEP - 14, Math.PI * 2),
          lastFret: 0,
          lastTick: 0,
        };
        spin.current = s;
        wheelView.live = null;
      }
      const p = Math.max(0, Math.min(1, (st.now - play.start) / (play.dur * 1000)));
      const w = Math.min(1, p / 0.92);
      r.rotation.y = s.from - s.turn * (1 - (1 - w) ** 3 * (1 + 3 * w));
      wheelView.spin = p < LAND ? 1 - p / LAND : 0;
      if (p < LAND) {
        // Thrown up to the track, round it, then down through the diamonds into its pocket.
        const ahead = s.lead * (1 - p / LAND) ** 2;
        const a = s.slot * STEP + ahead;
        const up = smooth(Math.min(1, p / 0.06));
        const q = Math.max(0, (p - 0.32) / (LAND - 0.32));
        const hop = Math.abs(Math.sin(q * Math.PI * 3.5)) * (1 - q) * Math.min(1, q * 6);
        const rad = POCKET_R + (TRACK_R - POCKET_R) * up * (1 - smooth(q)) - hop * 0.1;
        const y = Math.min(TRACK_Y, POCKET_Y + (TRACK_Y - POCKET_Y) * up * (1 - smooth(Math.min(1, q * 1.1))) + hop * 0.22);
        ball.position.set(Math.sin(a) * rad, y, -Math.cos(a) * rad);
        ball.rotation.set(a * 9, a * 4, 0);
        const fret = Math.floor(a / STEP + 0.5);
        const now = performance.now();
        if (fret !== s.lastFret && now - s.lastTick > 55) {
          if (s.lastTick) sfx.play('wheeltick');
          s.lastTick = now;
        }
        s.lastFret = fret;
        flash.current = 0;
      } else {
        if (wheelView.slot !== e.slot || !wheelView.live) {
          wheelView.slot = e.slot;
          wheelView.live = { round: e.round, slot: e.slot, event: e.event, group: e.group };
          flash.current = 1;
        }
        ball.position.set(Math.sin(e.slot * STEP) * POCKET_R, POCKET_Y, -Math.cos(e.slot * STEP) * POCKET_R);
      }
    } else {
      spin.current = null;
      wheelView.spin = 0;
      const slot = wheelView.slot;
      if (slot === null) {
        if (!calm) r.rotation.y -= dt * 0.12;
        ball.position.set(0, POCKET_Y, -POCKET_R);
      } else {
        // Stopped, with the winner turned to whoever is looking (the seat changes when people share a screen).
        const off = mod(facing(slot, camSeat.seat) - r.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
        r.rotation.y += off * (1 - Math.exp(-2.5 * dt));
        ball.position.set(Math.sin(slot * STEP) * POCKET_R, POCKET_Y, -Math.cos(slot * STEP) * POCKET_R);
      }
    }

    flash.current = Math.max(0, flash.current - dt * 0.55);
    const live = wheelView.live;
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.6);
    const g = glow.material as MeshBasicMaterial;
    glow.visible = !!live;
    if (live) {
      glow.rotation.y = -live.slot * STEP;
      g.opacity = 0.1 + 0.08 * beat + 0.45 * flash.current * (calm ? 0.5 : 0.6 + 0.4 * Math.sin(t * 22));
    }
    tint.set(live ? WHEEL_INFO[live.event].color : '#ffb648');
    if (live) tint.lerp(GOLD_LIGHT, 0.12);
    (ring.material as MeshBasicMaterial).color.copy(tint).multiplyScalar(live ? 1.5 + 0.35 * beat + flash.current * 2 : 0.7 + wheelView.spin * 0.8 * (calm ? 1 : 0.7 + 0.3 * Math.sin(t * 17)));
  });

  return (
    <group>
      <primitive object={parts.bowl} />
      <primitive object={parts.trim} />
      <primitive object={parts.ring} />
      <group ref={rotor}>
        <primitive object={parts.face} />
        <primitive object={parts.gold} />
        <primitive object={parts.glow} />
        <primitive object={parts.ball} />
      </group>
      <primitive object={parts.shade} />
    </group>
  );
}
