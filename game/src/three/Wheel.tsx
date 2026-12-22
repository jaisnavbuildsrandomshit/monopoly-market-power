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
  MeshStandardMaterial,
  PointLight,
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
import { camSeat, SEAT_ANGLE } from './CameraRig';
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
  jackpot: { text: 'JACKPOT', icon: 'seven' },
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

function facePaint(): { map: CanvasTexture; orm: CanvasTexture } {
  const S = 2048;
  const k = S / (ROTOR * 2);
  const canvas = document.createElement('canvas');
  const rough = document.createElement('canvas');
  canvas.width = canvas.height = S;
  rough.width = rough.height = S / 2;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 16;
  const orm = new CanvasTexture(rough);
  orm.anisotropy = 8;

  const draw = () => {
    const c = canvas.getContext('2d')!;
    const o = rough.getContext('2d')!;
    o.setTransform(0.5, 0, 0, 0.5, 0, 0);
    const mid = S / 2;
    c.fillStyle = '#0c080d';
    c.fillRect(0, 0, S, S);
    o.fillStyle = 'rgb(0,80,0)';
    o.fillRect(0, 0, S, S);
    const wedge = (g: CanvasRenderingContext2D, i: number, r0: number, r1: number) => {
      const a = i * STEP - Math.PI / 2;
      g.beginPath();
      g.arc(mid, mid, r1 * k, a - STEP / 2, a + STEP / 2);
      g.arc(mid, mid, r0 * k, a + STEP / 2, a - STEP / 2, true);
      g.closePath();
    };
    const gold = (width: number, path: (g: CanvasRenderingContext2D) => void) => {
      for (const [g, col] of [
        [c, '#e3b65a'],
        [o, 'rgb(0,72,235)'],
      ] as const) {
        g.strokeStyle = col;
        g.lineWidth = width;
        g.beginPath();
        path(g);
        g.stroke();
      }
    };

    WHEEL_SLOTS.forEach((id, i) => {
      const base = new Color(WHEEL_INFO[id].color);
      const deep = `#${base.clone().multiplyScalar(0.32).getHexString()}`;
      const g = c.createRadialGradient(mid, mid, HUB * k, mid, mid, ART * k);
      g.addColorStop(0, deep);
      g.addColorStop(0.55, `#${base.getHexString()}`);
      g.addColorStop(1, `#${base.getHexString()}`);
      c.fillStyle = g;
      wedge(c, i, HUB, ART);
      c.fill();
      c.fillStyle = deep;
      wedge(c, i, ART, ROTOR);
      c.fill();

      c.save();
      c.translate(mid, mid);
      // "Up" is toward the middle, like the tiles: the pocket nearest you is the one you read.
      c.rotate(i * STEP + Math.PI);
      // Rays in the enamel.
      c.fillStyle = 'rgba(255,255,255,0.05)';
      for (const a of [-0.12, 0, 0.12]) {
        c.beginPath();
        c.moveTo(Math.sin(a - 0.03) * HUB * k, Math.cos(a - 0.03) * HUB * k);
        c.lineTo(Math.sin(a - 0.03) * ART * k, Math.cos(a - 0.03) * ART * k);
        c.lineTo(Math.sin(a + 0.03) * ART * k, Math.cos(a + 0.03) * ART * k);
        c.lineTo(Math.sin(a + 0.03) * HUB * k, Math.cos(a + 0.03) * HUB * k);
        c.fill();
      }
      const { text, icon } = LABEL[id];
      const ink = '#fff3d6';
      c.shadowColor = 'rgba(0,0,0,0.5)';
      c.shadowBlur = 12;
      c.shadowOffsetY = 5;
      drawIcon(c, icon, 0, 3.98 * k, icon === 'note' ? 1.95 : 2.1, ink, `#${base.getHexString()}`);
      let size = 118;
      do c.font = `800 ${--size}px "Bricolage Grotesque", "Inter Variable", system-ui, sans-serif`;
      while (c.measureText(text).width > 1.72 * k);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = ink;
      c.fillText(text, 0, 5.2 * k);
      c.restore();
    });

    // Gold between the pockets, and the deco sunburst of the hub.
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) * STEP;
      gold(9, (g) => {
        g.moveTo(mid + Math.sin(a) * HUB * k, mid - Math.cos(a) * HUB * k);
        g.lineTo(mid + Math.sin(a) * ROTOR * k, mid - Math.cos(a) * ROTOR * k);
      });
    }
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r1 = i % 3 ? 2.35 : 2.8;
      gold(i % 3 ? 5 : 9, (g) => {
        g.moveTo(mid + Math.sin(a) * 1.35 * k, mid - Math.cos(a) * 1.35 * k);
        g.lineTo(mid + Math.sin(a) * r1 * k, mid - Math.cos(a) * r1 * k);
      });
    }
    for (const [r, w] of [
      [1.35, 9],
      [2.9, 5],
      [ART, 8],
    ])
      gold(w, (g) => g.arc(mid, mid, r * k, 0, Math.PI * 2));
    map.needsUpdate = true;
    orm.needsUpdate = true;
  };
  draw();
  FONTS_READY.then(draw);
  return { map, orm };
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
  d.lathe('metal', C.gold, [[1.15, 0], [1.0, 0.05], [0.62, 0.09], [0.42, 0.2], [0.24, 0.3], [0, 0.33]], 0, -0.34, 0, 40);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    d.rod('metal', C.gold, 0.055, [Math.sin(a) * 0.2, -0.14, Math.cos(a) * 0.2], [Math.sin(a) * 1.3, -0.14, Math.cos(a) * 1.3], 10);
    d.ball('enamel', C.red, 0.13, Math.sin(a) * 1.38, -0.14, Math.cos(a) * 1.38, 1, 1, 1, 16);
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
    const face = new Mesh(turned(FACE, ROTOR), new MeshStandardMaterial({ map: paint.map, roughness: 1, metalness: 1, roughnessMap: paint.orm, metalnessMap: paint.orm, emissive: '#ffffff', emissiveMap: paint.map, emissiveIntensity: 0.16, envMapIntensity: 1.1 }));
    face.receiveShadow = true;
    const bowl = new Mesh(
      turned([[WHEEL_R, 0.05], [7.13, 0.01], [7.09, -0.12], [7.02, -0.3], [6.92, -0.37], [6.6, -0.37], [6.5, -0.43], [6.45, -0.72], [6.2, -0.74]], WHEEL_R),
      new MeshPhysicalMaterial({ color: '#2b0d0c', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, side: DoubleSide }),
    );
    bowl.receiveShadow = true;
    // Lit from under the rim, in the colour of what the wheel has brought.
    const ring = new Mesh(new TorusGeometry(7.06, 0.035, 8, 128).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: GOLD_LIGHT, toneMapped: false }));
    ring.position.y = -0.07;
    const glow = new Mesh(pocketGlow(), new MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false }));
    const ball = new Mesh(new SphereGeometry(BALL, 32, 24), new MeshPhysicalMaterial({ color: '#fff8e8', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, emissive: '#fff1d0', emissiveIntensity: 0.12 }));
    ball.castShadow = true;
    // The glass: only its reflections, and the shadows that fall on it.
    const disc = new CircleGeometry(WHEEL_R - 0.03, 96).rotateX(-Math.PI / 2);
    const glass = new Mesh(disc, new MeshPhysicalMaterial({ color: '#000000', roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 0.55 }));
    glass.position.y = SURFACE_Y - 0.012;
    glass.renderOrder = 1;
    const shade = new Mesh(disc, new ShadowMaterial({ opacity: 0.42, depthWrite: false }));
    shade.position.y = SURFACE_Y - 0.006;
    shade.receiveShadow = true;
    shade.renderOrder = 2;
    return { face, bowl, ring, glow, ball, glass, shade, gold: rotorGold(), trim: bowlGold() };
  }, [paint]);
  const rotor = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const spin = useRef<Spin | null>(null);
  /** 1 right after a result, fading out. */
  const flash = useRef(0);

  useEffect(
    () => () => {
      disposeModel(parts.gold);
      disposeModel(parts.trim);
      for (const m of [parts.face, parts.bowl, parts.ring, parts.glow, parts.ball, parts.glass, parts.shade]) {
        m.geometry.dispose();
        (m.material as MeshBasicMaterial).dispose();
      }
      paint.map.dispose();
      paint.orm.dispose();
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
    (ring.material as MeshBasicMaterial).color.copy(tint).multiplyScalar(live ? 2.1 + 0.5 * beat + flash.current * 2 : 1.3 + wheelView.spin * 0.8 * (calm ? 1 : 0.7 + 0.3 * Math.sin(t * 17)));
    const l = light.current;
    if (l) {
      l.color.copy(tint);
      l.intensity = wheelView.spin > 0 ? 40 * Math.min(1, (1 - wheelView.spin) * 6) : live ? 26 + 300 * flash.current ** 2 : 0;
    }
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
      <primitive object={parts.glass} />
      <primitive object={parts.shade} />
      <pointLight ref={light} position={[0, 8, 0]} intensity={0} decay={2} />
    </group>
  );
}
