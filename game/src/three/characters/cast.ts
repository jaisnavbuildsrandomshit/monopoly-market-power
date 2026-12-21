import {
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  type Material,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  RepeatWrapping,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  CatmullRomCurve3,
  Vector3,
  BoxGeometry,
  OctahedronGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { TokenKind } from '../../engine/types';
import { Builder, makeJiggle, type Finger, type Jiggle, type Rig } from './rig';

// Six original high rollers, one per token. They are caricatures: big heads, bold silhouettes, rubbery
// faces. Each is built from the same skeleton, then dressed and given its own props.

export type CharId = 'jet' | 'vivienne' | 'lou' | 'ida' | 'agatha' | 'percival';

export interface VoiceSpec {
  /** Base pitch (Hz), the oscillator, how fast they talk (syllables per second) and how much they wobble. */
  f0: number;
  wave: OscillatorType;
  rate: number;
  vibrato: number;
  /** Formant shift: > 1 nasal and bright, < 1 dark and round. */
  bright: number;
}

export interface CastMember {
  id: CharId;
  token: TokenKind;
  name: string;
  title: string;
  voice: VoiceSpec;
  /** Idle gags this character plays now and then (clip names). */
  gags: string[];
  /** Overall size and a posture lean (radians forward). */
  scale: number;
  lean: number;
}

export const CAST: Record<TokenKind, CastMember> = {
  rocket: { id: 'jet', token: 'rocket', name: 'Jet Moonshot', title: 'the over-caffeinated crypto kid', voice: { f0: 235, wave: 'square', rate: 9.5, vibrato: 0.02, bright: 1.15 }, gags: ['phone', 'watch', 'legs'], scale: 1, lean: 0.16 },
  diamond: { id: 'vivienne', token: 'diamond', name: 'Vivienne Von Carat', title: 'the femme fatale of the card room', voice: { f0: 255, wave: 'triangle', rate: 5, vibrato: 0.06, bright: 1.05 }, gags: ['olive', 'wink', 'kiss', 'hairflip', 'fan'], scale: 1, lean: 0.04 },
  bars: { id: 'lou', token: 'bars', name: 'Big Lou Bullion', title: 'the gold magnate', voice: { f0: 92, wave: 'sawtooth', rate: 6.5, vibrato: 0.03, bright: 0.8 }, gags: ['cigar', 'laugh', 'slam'], scale: 1.08, lean: 0.1 },
  gear: { id: 'ida', token: 'gear', name: 'Professor Ida Sprocket', title: 'the mad inventor', voice: { f0: 265, wave: 'sawtooth', rate: 10, vibrato: 0.03, bright: 1.25 }, gags: ['calculate', 'scribble', 'goggles'], scale: 0.98, lean: 0.2 },
  piggy: { id: 'agatha', token: 'piggy', name: 'Dame Agatha Pennywhistle', title: 'the tiny thrifty dowager', voice: { f0: 345, wave: 'triangle', rate: 7, vibrato: 0.09, bright: 1.05 }, gags: ['doze', 'bite', 'lorgnette'], scale: 0.82, lean: 0.12 },
  crown: { id: 'percival', token: 'crown', name: 'Lord Percival Swank', title: 'the vain dandy', voice: { f0: 150, wave: 'sawtooth', rate: 5.5, vibrato: 0.04, bright: 1.35 }, gags: ['perfume', 'moustache', 'cuffs'], scale: 1.02, lean: -0.02 },
};

// ---------------------------------------------------------------------------
// Textures.
// ---------------------------------------------------------------------------

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true, repeat?: [number, number]): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

let seedState = 1;
const rand = () => {
  seedState = (seedState * 16807) % 2147483647;
  return seedState / 2147483647;
};

const cache = new Map<string, CanvasTexture>();
const once = (key: string, make: () => CanvasTexture) => {
  let t = cache.get(key);
  if (!t) {
    t = make();
    cache.set(key, t);
  }
  return t;
};

/** Pinstripes: fine pale lines on a dark ground (the map is multiplied by the vertex colour). */
const pinstripe = () =>
  once('pin', () =>
    tex(
      64,
      64,
      (g) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#c8d0e6';
        g.fillRect(30, 0, 3, 64);
      },
      true,
      [6, 6],
    ),
  );

/** Tweed: a speckled herringbone weave. */
const tweed = () =>
  once('tweed', () =>
    tex(
      128,
      128,
      (g) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 128, 128);
        for (let y = 0; y < 128; y += 4) {
          for (let x = 0; x < 128; x += 8) {
            const flip = Math.floor(x / 8) % 2 ? 1 : -1;
            g.strokeStyle = `rgba(60,40,20,${0.2 + rand() * 0.3})`;
            g.lineWidth = 1.4;
            g.beginPath();
            g.moveTo(x, y + (flip > 0 ? 0 : 4));
            g.lineTo(x + 8, y + (flip > 0 ? 4 : 0));
            g.stroke();
          }
        }
        for (let i = 0; i < 700; i++) {
          g.fillStyle = rand() < 0.5 ? 'rgba(255,240,210,0.5)' : 'rgba(90,30,20,0.45)';
          g.fillRect(rand() * 128, rand() * 128, 1.5, 1.5);
        }
      },
      true,
      [4, 4],
    ),
  );

/** Sequins as a normal map: a grid of discs, each tilted a random way, so each one glints on its own. */
const sequinNormals = () =>
  once('sequin', () =>
    tex(
      256,
      256,
      (g) => {
        g.fillStyle = 'rgb(128,128,255)';
        g.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 8) {
          for (let x = (y / 8) % 2 ? 4 : 0; x < 260; x += 8) {
            g.fillStyle = `rgb(${Math.round(70 + rand() * 116)},${Math.round(70 + rand() * 116)},235)`;
            g.beginPath();
            g.arc(x, y, 3.6, 0, Math.PI * 2);
            g.fill();
          }
        }
      },
      false,
      [10, 10],
    ),
  );

/** The iris: a coloured ring with darker rim, radial fibres and a highlight. Mapped facing −z. */
const irisTexture = (color: string) =>
  once('iris' + color, () =>
    tex(256, 128, (g) => {
      g.fillStyle = '#f4f1ec';
      g.fillRect(0, 0, 256, 128);
      // −z on a SphereGeometry is at u = 0.75, v = 0.5.
      const cx = 192;
      const cy = 64;
      const grad = g.createRadialGradient(cx, cy, 2, cx, cy, 26);
      grad.addColorStop(0, new Color(color).multiplyScalar(0.55).getStyle());
      grad.addColorStop(0.7, color);
      grad.addColorStop(1, new Color(color).multiplyScalar(0.35).getStyle());
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(cx, cy, 13, 26, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      for (let k = 0; k < 40; k++) {
        const a = (k / 40) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 8);
        g.lineTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 24);
        g.stroke();
      }
      // Faint veins toward the corners.
      g.strokeStyle = 'rgba(200,80,80,0.18)';
      for (let k = 0; k < 10; k++) {
        g.beginPath();
        g.moveTo(cx + (k < 5 ? -60 : 60), cy + (rand() - 0.5) * 60);
        g.quadraticCurveTo(cx + (k < 5 ? -40 : 40), cy + (rand() - 0.5) * 40, cx + (k < 5 ? -20 : 20), cy + (rand() - 0.5) * 20);
        g.stroke();
      }
    }),
  );

/** Painted complexion for the skull: blush, shadow round the eyes, freckles, laugh lines, a beauty mark. */
export interface Complexion {
  blush: string;
  blushAmt: number;
  /** Shadow under the eyes (0..1). */
  under?: number;
  freckles?: boolean;
  wrinkles?: boolean;
  mole?: boolean;
  /** Rouge circles, as an old dowager paints them. */
  rouge?: boolean;
}

/**
 * The face map is an equirectangular paint over the head sphere: the front of the face (−z) sits at
 * u = 0.75, the eye line a little above the middle.
 */
const faceTexture = (skin: string, c: Complexion) =>
  once('face' + skin + JSON.stringify(c), () =>
    tex(512, 256, (g) => {
      const base = new Color(skin);
      g.fillStyle = skin;
      g.fillRect(0, 0, 512, 256);
      const cx = 384;
      // Soft modelling: a touch darker toward the temples and the back of the head.
      const side = g.createLinearGradient(cx - 190, 0, cx, 0);
      side.addColorStop(0, 'rgba(60,20,20,0.16)');
      side.addColorStop(1, 'rgba(60,20,20,0)');
      g.fillStyle = side;
      g.fillRect(cx - 190, 0, 190, 256);
      const side2 = g.createLinearGradient(cx, 0, cx + 128, 0);
      side2.addColorStop(0, 'rgba(60,20,20,0)');
      side2.addColorStop(1, 'rgba(60,20,20,0.16)');
      g.fillStyle = side2;
      g.fillRect(cx, 0, 128, 256);
      const blob = (x: number, y: number, rx: number, ry: number, color: string, a: number) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
        const col = new Color(color);
        const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
        gr.addColorStop(0, `rgba(${rgb},${a})`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        g.save();
        g.translate(x, y);
        g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
        g.translate(-x, -y);
        g.fillStyle = gr;
        g.fillRect(x - Math.max(rx, ry), y - Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
        g.restore();
      };
      // Cheeks and the tip of the nose catch colour.
      for (const sx of [-1, 1]) blob(cx + sx * 46, 146, 30, 22, c.blush, c.blushAmt);
      blob(cx, 140, 16, 14, c.blush, c.blushAmt * 0.5);
      if (c.rouge) for (const sx of [-1, 1]) blob(cx + sx * 46, 146, 16, 14, '#e0406a', 0.75);
      if (c.under) for (const sx of [-1, 1]) blob(cx + sx * 30, 130, 22, 8, '#5a3048', c.under);
      if (c.freckles) {
        for (let k = 0; k < 140; k++) {
          const a = rand() * Math.PI * 2;
          const r = Math.sqrt(rand());
          g.fillStyle = `rgba(150,70,35,${0.25 + rand() * 0.35})`;
          g.beginPath();
          g.arc(cx + Math.cos(a) * r * 70, 140 + Math.sin(a) * r * 22, 0.9 + rand() * 1.4, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (c.wrinkles) {
        g.strokeStyle = 'rgba(110,60,55,0.35)';
        g.lineWidth = 1.6;
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          g.moveTo(cx - 40, 92 + k * 7);
          g.quadraticCurveTo(cx, 86 + k * 7, cx + 40, 92 + k * 7);
          g.stroke();
        }
        for (const sx of [-1, 1]) {
          g.beginPath();
          g.moveTo(cx + sx * 24, 146);
          g.quadraticCurveTo(cx + sx * 32, 160, cx + sx * 24, 172);
          g.stroke();
          for (let k = 0; k < 3; k++) {
            g.beginPath();
            g.moveTo(cx + sx * 58, 120 + k * 5);
            g.lineTo(cx + sx * 68, 116 + k * 7);
            g.stroke();
          }
        }
      }
      if (c.mole) {
        g.fillStyle = '#2a1410';
        g.beginPath();
        g.arc(cx + 22, 160, 2.6, 0, Math.PI * 2);
        g.fill();
      }
      // Fine skin grain.
      for (let k = 0; k < 2500; k++) {
        g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.04)' : `rgba(${Math.round(base.r * 120)},40,40,0.05)`;
        g.fillRect(rand() * 512, rand() * 256, 1.2, 1.2);
      }
    }),
  );

/** Five o'clock shadow: dark stubble speckled over skin. */
const stubbleTexture = (skin: string) =>
  once('stubble' + skin, () =>
    tex(
      128,
      128,
      (g) => {
        g.fillStyle = skin;
        g.fillRect(0, 0, 128, 128);
        g.fillStyle = 'rgba(40,30,28,0.22)';
        g.fillRect(0, 0, 128, 128);
        for (let k = 0; k < 2200; k++) {
          g.fillStyle = `rgba(25,18,15,${0.25 + rand() * 0.4})`;
          g.fillRect(rand() * 128, rand() * 128, 1, 1);
        }
      },
      true,
      [3, 2],
    ),
  );

// ---------------------------------------------------------------------------
// Shapes.
// ---------------------------------------------------------------------------

const ball = (seg = 28) => new SphereGeometry(1, seg, Math.round(seg * 0.7));
const capsule = (r: number, len: number, seg = 14) => new CapsuleGeometry(r, len, 6, seg);
const cyl = (rt: number, rb: number, h: number, seg = 20, open = false) => new CylinderGeometry(rt, rb, h, seg, 1, open);
const torus = (R: number, r: number, arc = Math.PI * 2, seg = 32) => new TorusGeometry(R, r, 10, seg, arc);
const rbox = (w: number, h: number, d: number, r = 0.4) => new RoundedBoxGeometry(w, h, d, 3, r);
const tube = (pts: [number, number, number][], r: number, seg = 24) => new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), seg, r, 8, false);

interface Mats {
  skin: MeshPhysicalMaterial;
  cloth: MeshPhysicalMaterial;
  gloss: MeshPhysicalMaterial;
  metal: MeshStandardMaterial;
  hair: MeshPhysicalMaterial;
  dark: MeshStandardMaterial;
  eye: MeshPhysicalMaterial;
  glint: MeshBasicMaterial;
}

function mats(skinColor: string, hairColor: string, eyeColor: string): Mats {
  const skin = new MeshPhysicalMaterial({ color: skinColor, roughness: 0.52, sheen: 0.55, sheenRoughness: 0.7, sheenColor: new Color('#ff8a70'), clearcoat: 0.12, clearcoatRoughness: 0.5 });
  return {
    skin,
    cloth: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.82, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new Color('#ffffff') }),
    gloss: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12 }),
    metal: new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.24 }),
    hair: new MeshPhysicalMaterial({ color: hairColor, roughness: 0.42, anisotropy: 0.8, sheen: 0.4, sheenColor: new Color(hairColor).lerp(new Color('#ffffff'), 0.4), clearcoat: 0.3, clearcoatRoughness: 0.35 }),
    dark: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
    eye: new MeshPhysicalMaterial({ map: irisTexture(eyeColor), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }),
    glint: new MeshBasicMaterial({ color: new Color('#ffffff').multiplyScalar(1.6), toneMapped: false }),
  };
}

// ---------------------------------------------------------------------------
// The shared body.
// ---------------------------------------------------------------------------

interface Body {
  /** Head radius and its squash, eye size and spacing, nose. */
  hr: number;
  head: [number, number, number];
  eyeR: number;
  eyeX: number;
  nose: { r: number; s: [number, number, number]; y: number; color?: string };
  ears: number;
  /** Shoulder half-width, chest depth, belly bulge (0..1), hips. */
  shoulder: number;
  chest: [number, number, number];
  belly: number;
  torso: number;
  neck: number;
  /** Arm lengths and hand size. */
  l1: number;
  l2: number;
  hand: number;
  /** Clothes. */
  jacket: string;
  jacketMat?: 'cloth' | 'velvet' | 'sequin' | 'pinstripe' | 'tweed';
  sleeve?: string;
  forearm?: 'sleeve' | 'skin' | 'glove' | 'shirt';
  shirt: string;
  trousers: string;
  shoes: string;
  lips: string;
  /** Waist width relative to the shoulders (an hourglass is narrow). */
  waist?: number;
  /** Hip width relative to the shoulders (an hourglass is wider at the hip than the waist). */
  hips?: number;
  /** Arm thickness multiplier (slender arms below 1). */
  armR?: number;
  /** A gown: no shirt, tie or pocket square; bare shoulders and arms. */
  dress?: boolean;
  /** Open collar: no tie, the shirt V open on the chest. */
  openCollar?: boolean;
  bareArms?: boolean;
  bareShoulders?: boolean;
  complexion?: Complexion;
  /** Eyelid colour (eyeshadow); defaults to a shade darker than the skin. */
  lidColor?: string;
  /** Brow thickness relative to the eye. */
  browR?: number;
  stubble?: boolean;
}

const DEFAULT_BODY: Body = {
  hr: 6.6,
  head: [1, 1.05, 0.98],
  eyeR: 1.35,
  eyeX: 2.1,
  nose: { r: 1, s: [0.9, 1, 1.2], y: -0.4 },
  ears: 1.4,
  shoulder: 10,
  chest: [10, 10, 7],
  belly: 0.2,
  torso: 1,
  neck: 2.6,
  l1: 13,
  l2: 12.5,
  hand: 1,
  jacket: '#222233',
  sleeve: undefined,
  forearm: 'sleeve',
  shirt: '#f4f1ea',
  trousers: '#1b1b24',
  shoes: '#1a0f0a',
  lips: '#b8545a',
};

interface Built {
  rig: Rig;
  m: Mats;
  b: Builder;
  body: Body;
  /** Head centre in head-bone space, and the front of the face (−z). */
  hc: Vector3;
  face: number;
  extraMats: Material[];
}

function buildBody(skin: string, hair: string, eyeColor: string, over: Partial<Body>, accent: string): Built {
  const body: Body = { ...DEFAULT_BODY, ...over, nose: { ...DEFAULT_BODY.nose, ...(over.nose ?? {}) } };
  const m = mats(skin, hair, eyeColor);
  const extraMats: Material[] = [];
  const b = new Builder();
  const root = b.bone('root', null);
  const hips = b.bone('hips', root, 0, 26, 0);
  const spine = b.bone('spine', hips, 0, 5 * body.torso, 0);
  const chest = b.bone('chest', spine, 0, 9 * body.torso, 0);
  const neck = b.bone('neck', chest, 0, 10.5 * body.torso, -0.6);
  const head = b.bone('head', neck, 0, body.neck, 0);
  const [sx, sy, sz] = body.head;
  const hr = body.hr;
  const hc = new Vector3(0, hr * sy * 0.92, -hr * 0.12);
  const face = hc.z - hr * sz;

  // Jacket material per style.
  let jacketMat: Material = m.cloth;
  if (body.jacketMat === 'velvet') {
    jacketMat = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.92, sheen: 1, sheenRoughness: 0.35, sheenColor: new Color(body.jacket).lerp(new Color('#ff9fb0'), 0.6) });
  } else if (body.jacketMat === 'sequin') {
    jacketMat = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.55, normalMap: sequinNormals(), iridescence: 0.4, envMapIntensity: 2.2, clearcoat: 0.6 });
  } else if (body.jacketMat === 'pinstripe') {
    jacketMat = new MeshPhysicalMaterial({ vertexColors: true, map: pinstripe(), roughness: 0.78, sheen: 0.4, sheenColor: new Color('#8896c0') });
  } else if (body.jacketMat === 'tweed') {
    jacketMat = new MeshPhysicalMaterial({ vertexColors: true, map: tweed(), roughness: 0.9, sheen: 0.3, sheenColor: new Color('#e8c9a0') });
  }
  if (jacketMat !== m.cloth) extraMats.push(jacketMat);

  // --- Body: hips, belly, chest, shirt front, collar and an accent in the player's colour.
  b.add(hips, ball(), m.cloth, { s: [body.shoulder * (body.hips ?? 0.82), 6, 7.5], p: [0, 1, 0.5], c: body.trousers });
  b.add(spine, ball(), jacketMat, { s: [body.shoulder * (body.waist ?? 0.86), 8, 7.2 + body.belly * 6], p: [0, 3, -body.belly * 3.5], c: body.jacket });
  const [cw, ch, cd] = body.chest;
  b.add(chest, ball(), jacketMat, { s: [cw, ch, cd], p: [0, 4.5, 0.4], c: body.jacket });
  if (!body.dress) {
    // The shirt shows in a narrow V between the lapels, with a tie in the player's colour down it.
    b.add(chest, ball(), m.cloth, { s: body.openCollar ? [cw * 0.12, ch * 0.3, 0.45] : [cw * 0.2, ch * 0.42, 0.5], p: [0, body.openCollar ? 8.6 : 7.6, -cd + 0.75], r: [-0.12, 0, 0], c: body.shirt });
    if (!body.openCollar) b.add(chest, ball(), m.gloss, { s: [0.55, ch * 0.3, 0.3], p: [0, 6.6, -cd + 0.45], r: [-0.12, 0, 0], c: accent });
    else {
      // The collar falls open: skin in the V, and a tuft of chest hair.
      b.add(chest, ball(), m.skin, { s: [cw * 0.07, ch * 0.2, 0.35], p: [0, 9.2, -cd + 0.55], r: [-0.12, 0, 0] });
    }
    b.add(chest, ball(), m.gloss, { s: [1.3, 0.8, 0.8], p: [-cw * 0.55, 8, -cd * 0.8], r: [0, 0.3, 0], c: accent }); // pocket square
  }
  if (!body.dress) b.add(chest, cyl(hr * 0.42 + 0.5, hr * 0.42 + 0.9, 1.6, 20), m.cloth, { p: [0, 10.4, -0.3], c: body.shirt }); // collar
  b.add(neck, cyl(hr * 0.36, hr * 0.42, body.neck + 2, 16), m.skin, { p: [0, body.neck / 2, 0] });
  // Shoulders.
  const shL = b.bone('shoulderL', chest, -body.shoulder, 8, 0.2);
  const shR = b.bone('shoulderR', chest, body.shoulder, 8, 0.2);
  const shoulderMat = body.bareShoulders ? m.skin : jacketMat;
  const ar = body.armR ?? 1;
  b.add(shL, ball(), shoulderMat, { s: body.bareShoulders ? [2.5 * ar + 0.4, 2.3 * ar + 0.4, 2.6 * ar + 0.4] : [4.4, 4, 4.6], c: body.jacket });
  b.add(shR, ball(), shoulderMat, { s: body.bareShoulders ? [2.5 * ar + 0.4, 2.3 * ar + 0.4, 2.6 * ar + 0.4] : [4.4, 4, 4.6], c: body.jacket });

  // --- Head: skull, cheeks and chin, nose, ears.
  // The skull carries the painted complexion; the jaw can carry stubble.
  const complexion = body.complexion ?? { blush: '#e8806a', blushAmt: 0.22, under: 0.06 };
  const faceMat = m.skin.clone();
  faceMat.map = faceTexture('#' + m.skin.color.getHexString(), complexion);
  faceMat.color.set('#ffffff');
  extraMats.push(faceMat);
  b.add(head, ball(48), faceMat, { s: [hr * sx, hr * sy, hr * sz], p: [hc.x, hc.y, hc.z] });
  let jawMat: Material = m.skin;
  if (body.stubble) {
    const st = m.skin.clone();
    st.map = stubbleTexture('#' + m.skin.color.getHexString());
    st.color.set('#ffffff');
    extraMats.push(st);
    jawMat = st;
  }
  b.add(head, ball(28), jawMat, { s: [hr * sx * 0.78, hr * sy * 0.55, hr * sz * 0.8], p: [0, hc.y - hr * 0.42, hc.z - hr * 0.12] });
  const ns = body.nose.s;
  b.add(head, ball(24), m.skin, { s: [body.nose.r * ns[0], body.nose.r * ns[1], body.nose.r * ns[2]], p: [0, hc.y + body.nose.y, face - body.nose.r * ns[2] * 0.55], c: body.nose.color });
  // Nostrils.
  for (const side of [-1, 1]) {
    b.add(head, ball(10), m.dark, { s: [body.nose.r * 0.22, body.nose.r * 0.14, body.nose.r * 0.2], p: [side * body.nose.r * 0.32, hc.y + body.nose.y - body.nose.r * ns[1] * 0.72, face - body.nose.r * ns[2] * 0.9], c: '#2a1210' });
  }
  for (const side of [-1, 1]) {
    b.add(head, ball(20), m.skin, { s: [body.ears * 0.55, body.ears, body.ears * 0.9], p: [side * hr * sx * 0.98, hc.y - 0.2, hc.z + 0.6], r: [0, side * 0.3, 0] });
  }

  // --- Eyes: eyeball (with the iris painted on), a pupil that can shrink in shock, a glint, lids, brows.
  const lidMat = m.skin.clone();
  if (body.lidColor) {
    lidMat.color.set(body.lidColor);
    lidMat.sheen = 1;
    lidMat.sheenColor = new Color('#ffd0f0');
    lidMat.roughness = 0.35;
  } else lidMat.color.multiplyScalar(0.9);
  extraMats.push(lidMat);
  const eyeY = hc.y + hr * 0.12;
  const eyeZ = face + body.eyeR * 0.75;
  const eyes: Object3D[] = [];
  for (const [name, side] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const eye = b.bone(`eye${name}`, head, side * body.eyeX, eyeY, eyeZ);
    eyes.push(eye);
    b.add(eye, ball(32), m.eye, { s: body.eyeR });
    const pupil = b.bone(`pupil${name}`, eye, 0, 0, -body.eyeR * 0.93);
    b.add(pupil, ball(16), m.dark, { s: [body.eyeR * 0.36, body.eyeR * 0.36, body.eyeR * 0.12], c: '#050305' });
    b.add(pupil, ball(10), m.glint, { s: body.eyeR * 0.11, p: [body.eyeR * 0.14, body.eyeR * 0.16, -body.eyeR * 0.08] });
    const lid = b.bone(`lid${name}`, head, side * body.eyeX, eyeY, eyeZ);
    b.add(lid, new SphereGeometry(body.eyeR * 1.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), lidMat, {});
    const brow = b.bone(`brow${name}`, head, side * body.eyeX, eyeY + body.eyeR * 1.55, face + 0.35);
    b.add(brow, capsule(body.eyeR * (body.browR ?? 0.3), body.eyeR * 1.5), m.hair, { r: [0, 0, Math.PI / 2] });
  }

  // --- Mouth: the dark open mouth, the lips' smile line and teeth for grins and grimaces.
  const mouthY = hc.y - hr * 0.42;
  const mouth = b.bone('mouth', head, 0, mouthY, face + 0.9);
  b.add(mouth, ball(20), m.dark, { s: [1.6, 1, 0.8], c: '#3a0d12' });
  const smile = b.bone('smile', head, 0, mouthY + 0.15, face + 0.55);
  b.add(smile, torus(2.2, 0.42, Math.PI, 24), m.gloss, { r: [0, 0, Math.PI], c: body.lips });
  const teeth = b.bone('teeth', head, 0, mouthY, face + 0.5);
  b.add(teeth, rbox(3.2, 0.9, 0.6, 0.25), m.gloss, { c: '#f7f2e4' });
  b.bone('jaw', head, 0, mouthY, 0);

  // --- Arms: sleeves, cuffs, hands with three fingers and a thumb (a cartoon hand reads better).
  const fingersL: Finger[] = [];
  const fingersR: Finger[] = [];
  const thumbs: Object3D[] = [];
  const skinOrGlove = (kind: Body['forearm']) => {
    if (kind === 'glove') {
      const glove = new MeshPhysicalMaterial({ color: '#0b0a0d', roughness: 0.3, sheen: 0.6, sheenColor: new Color('#5a5a70'), clearcoat: 0.4 });
      extraMats.push(glove);
      return glove;
    }
    return m.skin;
  };
  const handMat = skinOrGlove(body.forearm);
  for (const [name, side, sh] of [
    ['L', -1, shL],
    ['R', 1, shR],
  ] as const) {
    const arm = b.bone(`arm${name}`, sh, 0, 0, 0);
    if (body.bareArms) b.add(arm, capsule(2.05 * ar, body.l1 - 2), m.skin, { p: [0, -body.l1 / 2, 0] });
    else b.add(arm, capsule(2.5 * ar, body.l1 - 2), jacketMat, { p: [0, -body.l1 / 2, 0], c: body.sleeve ?? body.jacket });
    const fore = b.bone(`fore${name}`, arm, 0, -body.l1, 0);
    const foreMat = body.forearm === 'skin' ? m.skin : body.forearm === 'glove' ? handMat : body.forearm === 'shirt' ? m.cloth : jacketMat;
    b.add(fore, capsule(2.1 * ar, body.l2 - 2), foreMat, { p: [0, -body.l2 / 2, 0], c: body.forearm === 'shirt' ? body.shirt : body.sleeve ?? body.jacket });
    if (body.forearm === 'sleeve') b.add(fore, cyl(2.05, 2.05, 1.2, 16), m.cloth, { p: [0, -body.l2 + 0.9, 0], c: body.shirt });
    const hand = b.bone(`hand${name}`, fore, 0, -body.l2, 0);
    const hs = body.hand;
    b.add(hand, ball(), handMat, { s: [2.1 * hs, 2.5 * hs, 0.85 * hs], p: [0, -2.1 * hs, 0] });
    const list = name === 'L' ? fingersL : fingersR;
    for (let k = 0; k < 3; k++) {
      const f = new Object3D();
      f.position.set((k - 1) * 1.2 * hs, -4.1 * hs, 0);
      hand.add(f);
      b.add(f, capsule(0.62 * hs, (2.3 - Math.abs(k - 1) * 0.35) * hs, 10), handMat, { p: [0, -1.5 * hs, 0] });
      list.push({ bone: f, open: 0.15 });
    }
    const th = new Object3D();
    th.position.set(side * 1.7 * hs, -1.6 * hs, -0.5 * hs);
    th.rotation.z = side * 0.7;
    hand.add(th);
    b.add(th, capsule(0.68 * hs, 1.8 * hs, 10), handMat, { p: [0, -1.4 * hs, 0] });
    thumbs.push(th);
  }

  // --- Legs: under the table, but they must be there when someone stands on a chair.
  for (const [name, side] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const thigh = b.bone(`thigh${name}`, hips, side * 4.2, 0, 0);
    thigh.rotation.x = Math.PI / 2;
    b.add(thigh, capsule(3.3, 16), m.cloth, { p: [0, -9, 0], c: body.trousers });
    const shin = b.bone(`shin${name}`, thigh, 0, -19, 0);
    shin.rotation.x = -Math.PI / 2;
    b.add(shin, capsule(2.8, 18), m.cloth, { p: [0, -10, 0], c: body.trousers });
    b.add(shin, ball(), m.gloss, { s: [2.8, 2, 5.2], p: [0, -22.5, -2], c: body.shoes });
  }

  const rig: Rig = {
    root,
    bones: b.bones,
    fingersL,
    fingersR,
    thumbL: thumbs[0],
    thumbR: thumbs[1],
    jiggles: [] as Jiggle[],
    l1: body.l1,
    l2: body.l2,
    firstPersonHidden: [],
    materials: [],
    props: {},
  };
  return { rig, m, b, body, hc, face, extraMats };
}

/** Finishes a character: merges shapes, records what first person hides and every material. */
function finish(x: Built, jiggleBones: Jiggle[]): Rig {
  const meshes = x.b.build();
  const { rig } = x;
  rig.jiggles = jiggleBones;
  const keep = new Set(['shoulderL', 'shoulderR', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR']);
  for (const [bone, list] of meshes) {
    let o: Object3D | null = bone;
    let isArm = false;
    while (o) {
      if (keep.has(o.name)) {
        isArm = true;
        break;
      }
      o = o.parent;
    }
    if (!isArm) rig.firstPersonHidden.push(...list);
  }
  for (const p of Object.values(rig.props)) rig.firstPersonHidden.push(p);
  const all = new Set<Material>([...x.b.materials, ...x.extraMats]);
  rig.root.traverse((o) => {
    const mm = (o as { material?: Material | Material[] }).material;
    if (mm) for (const one of Array.isArray(mm) ? mm : [mm]) all.add(one);
  });
  rig.materials = [...all];
  for (const mat of rig.materials) {
    // Every material can fade out (dithered) when the camera gets too close.
    (mat as MeshStandardMaterial).alphaHash = true;
  }
  return rig;
}

// ---------------------------------------------------------------------------
// The six.
// ---------------------------------------------------------------------------

function jet(accent: string): Rig {
  const x = buildBody('#8d5a3b', '#f2d77a', '#3b2414', { hr: 7.6, head: [0.95, 1.05, 0.95], eyeR: 1.75, eyeX: 2.45, nose: { r: 1.05, s: [1, 0.9, 1], y: -0.5 }, shoulder: 8.6, chest: [8.6, 9, 6], belly: 0, l1: 12.5, l2: 12, jacket: '#f2f0ea', shirt: '#2df5a8', trousers: '#2b2f3a', shoes: '#f5f5f5', lips: '#7a3b33', complexion: { blush: '#b0503a', blushAmt: 0.2, under: 0.12 } }, accent);
  const { b, m, rig, hc, face } = x;
  const head = rig.bones.head;
  // A bleached high-top fade: dark sides, a tall flat-topped block of blond on top.
  const fade = new MeshPhysicalMaterial({ color: '#1a120d', roughness: 0.9 });
  x.extraMats.push(fade);
  b.add(head, new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), fade, { s: [7.75 * 0.95, 7.9, 7.6 * 0.95], p: [hc.x, hc.y + 0.4, hc.z] });
  const top = new Object3D();
  top.position.set(0, hc.y + 6.5, hc.z + 0.3);
  head.add(top);
  b.add(top, rbox(11.2, 8.5, 10.4, 2.6), m.hair, { p: [0, 3.2, 0] });
  // Mirrored aviators.
  const mirror = new MeshPhysicalMaterial({ color: '#b7c7e6', metalness: 1, roughness: 0.04, iridescence: 1, iridescenceIOR: 1.8, envMapIntensity: 3 });
  x.extraMats.push(mirror);
  for (const side of [-1, 1]) {
    b.add(head, ball(24), mirror, { s: [2.6, 2.1, 0.8], p: [side * 2.5, hc.y + 1.1, face - 0.2], r: [0, 0, side * -0.15] });
    b.add(head, torus(2.5, 0.18, Math.PI * 2, 28), m.metal, { s: [1.04, 0.82, 1], p: [side * 2.5, hc.y + 1.1, face - 0.3], c: '#e9c766' });
  }
  b.add(head, cyl(0.15, 0.15, 1.6, 6), m.metal, { r: [0, 0, Math.PI / 2], p: [0, hc.y + 1.6, face - 0.3], c: '#e9c766' });
  // Gold headphones round the neck.
  const phones = new Object3D();
  phones.position.set(0, 11.6, 0);
  rig.bones.chest.add(phones);
  b.add(phones, torus(4.6, 0.55, Math.PI * 1.25, 32), m.metal, { r: [Math.PI / 2, 0, Math.PI * 0.62], c: '#e0b84a' });
  for (const side of [-1, 1]) b.add(phones, cyl(1.9, 1.9, 1.4, 20), m.gloss, { r: [0, 0, Math.PI / 2], p: [side * 4.6, -0.4, -1.2], c: '#151515' });
  // A giant gold smartwatch on the left wrist.
  b.add(rig.bones.foreL, rbox(3.4, 3.4, 1.6, 0.6), m.metal, { p: [0, -rig.l2 + 2.2, -2], c: '#f0c24a' });
  // The phone he keeps checking (shown by the gag).
  const phone = new Object3D();
  rig.bones.handR.add(phone);
  b.add(phone, rbox(3.4, 6.4, 0.5, 0.5), m.gloss, { p: [0, -4, -1.5], c: '#0d0d12' });
  b.add(phone, rbox(3.1, 5.9, 0.1, 0.4), new MeshBasicMaterial({ color: new Color('#58d6ff').multiplyScalar(1.4), toneMapped: false }), { p: [0, -4, -1.82] });
  phone.visible = false;
  rig.props.phone = phone;
  return finish(x, [makeJiggle(top, 2.2, 110, 8, 0.35), makeJiggle(phones, 1.1, 95, 6, 0.3)]);
}

function vivienne(accent: string): Rig {
  const x = buildBody('#f3cdb6', '#0b080d', '#3f8a5c', {
    hr: 6.5,
    head: [0.9, 1.08, 0.94],
    eyeR: 1.75,
    eyeX: 2.12,
    nose: { r: 0.55, s: [0.75, 0.85, 1.15], y: -0.3 },
    ears: 1.05,
    shoulder: 7.0,
    chest: [7.0, 8.8, 5.8],
    belly: 0,
    waist: 0.52,
    hips: 1.02,
    armR: 0.68,
    torso: 1.02,
    neck: 3.5,
    l1: 12.5,
    l2: 12.5,
    hand: 0.85,
    jacket: '#0e8a55',
    jacketMat: 'sequin',
    forearm: 'glove',
    dress: true,
    bareArms: true,
    bareShoulders: true,
    shirt: '#0e8a55',
    trousers: '#0c7247',
    shoes: '#111111',
    lips: '#d1132f',
    lidColor: '#d39a9c',
    browR: 0.18,
    complexion: { blush: '#ec5f7d', blushAmt: 0.32, under: 0.05, mole: true },
  }, accent);
  const { b, m, rig, hc, face } = x;
  const head = rig.bones.head;
  const chest = rig.bones.chest;
  // A glossy black bob with a deep side part: a cap to the ears, the bob falling to the jaw at the sides
  // and back (open at the front), a side-swept fringe and one kiss curl on the forehead.
  b.add(head, new SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), m.hair, { s: [6.75, 7.7, 6.9], p: [hc.x, hc.y + 0.55, hc.z + 0.3] });
  const bob = new Object3D();
  bob.position.set(hc.x, hc.y + 5, hc.z + 0.3);
  head.add(bob);
  b.add(bob, new SphereGeometry(1, 40, 10, Math.PI * 1.9, Math.PI * 1.2, Math.PI * 0.5, Math.PI * 0.21), m.hair, { s: [6.9, 7.7, 7.1], p: [0, -4.45, 0] });
  b.add(head, tube([[-5.6, hc.y + 1.2, face + 2.6], [-4.2, hc.y + 4.2, face + 1.4], [-1.2, hc.y + 5.4, face + 1.5], [2.2, hc.y + 5.6, face + 2.2], [5, hc.y + 4.6, face + 3.4]], 1.25, 28), m.hair, {});
  b.add(head, torus(0.9, 0.28, Math.PI * 1.6, 20), m.hair, { p: [1.6, hc.y + 3.0, face + 0.9], r: [0, 0, 0.6] });
  for (const side of [-1, 1]) b.add(bob, rbox(2, 8.6, 7.6, 1), m.hair, { p: [side * 6.1, -7.1, 0.4] });
  // Chandelier earrings that swing, and a velvet choker with a diamond.
  const diamond = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0, metalness: 0.2, iridescence: 1, envMapIntensity: 4, clearcoat: 1 });
  x.extraMats.push(diamond);
  const drops: Object3D[] = [];
  for (const side of [-1, 1]) {
    const drop = new Object3D();
    drop.position.set(side * 6.1, hc.y - 2.6, hc.z + 0.6);
    head.add(drop);
    b.add(drop, new OctahedronGeometry(0.55, 0), diamond, { s: [0.8, 1.2, 0.8], p: [0, -0.6, 0] });
    b.add(drop, new OctahedronGeometry(0.75, 0), diamond, { s: [0.8, 1.5, 0.8], p: [0, -2.2, 0] });
    drops.push(drop);
    // Long lashes on the lids (they flap when she blinks or winks).
    for (let k = 0; k < 5; k++) b.add(rig.bones[side < 0 ? 'lidL' : 'lidR'], new BoxGeometry(0.14, 1.7, 0.08), m.dark, { p: [(k - 2) * 0.55 + side * 0.35, 1.55, -1.3], r: [-0.95, 0, (k - 2) * -0.22 - side * 0.3], c: '#050505' });
  }
  b.add(rig.bones.neck, torus(2.5, 0.42, Math.PI * 2, 32), m.cloth, { r: [Math.PI / 2, 0, 0], p: [0, 1.4, 0], c: '#120a10' });
  b.add(rig.bones.neck, new OctahedronGeometry(0.7, 0), diamond, { s: [0.9, 1.3, 0.9], p: [0, 0.4, -2.6] });
  // Full red lips.
  b.add(rig.bones.smile, torus(1.9, 0.62, Math.PI, 24), m.gloss, { r: [0, 0, Math.PI], c: '#d1132f' });
  // A strapless sequin gown: bare shoulders and décolletage, a sweetheart bodice and a nipped waist.
  b.add(chest, ball(), m.skin, { s: [5.7, 4.3, 4.7], p: [0, 9.3, 0.3] });
  // Winged eyeliner at the outer corners.
  for (const side of [-1, 1]) b.add(head, rbox(1.7, 0.22, 0.2, 0.08), m.dark, { p: [side * (2.12 + 1.75 * 0.95), hc.y + 6.5 * 0.12 + 0.55, face + 1.05], r: [0, -side * 0.5, side * 0.35], c: '#070507' });
  for (const side of [-1, 1]) b.add(chest, ball(), x.extraMats.find((mm) => (mm as MeshPhysicalMaterial).normalMap) ?? m.cloth, { s: [3.7, 3.4, 3.1], p: [side * 2.65, 6.2, -3.5], c: '#0e8a55' });
  // A pink feather boa round the shoulders: a fluffy rope of soft tufts.
  const boa = new MeshPhysicalMaterial({ vertexColors: true, roughness: 1, sheen: 1, sheenRoughness: 0.3, sheenColor: new Color('#ffe0f0') });
  x.extraMats.push(boa);
  const path: [number, number, number][] = [
    [-7.6, 3.6, -1.6],
    [-7.2, 7.2, 0.2],
    [-5.4, 9.5, 2.4],
    [-2.6, 10.6, 3.6],
    [0, 10.9, 4],
    [2.6, 10.6, 3.6],
    [5.4, 9.5, 2.4],
    [7.2, 7.2, 0.2],
    [7.6, 3.6, -1.6],
  ];
  const boaPivot = new Object3D();
  boaPivot.position.set(0, 10, 2);
  chest.add(boaPivot);
  for (let k = 0; k < path.length - 1; k++) {
    for (let j = 0; j < 7; j++) {
      const f = j / 7;
      const a = path[k];
      const c2 = path[k + 1];
      const pt: [number, number, number] = [a[0] + (c2[0] - a[0]) * f + (rand() - 0.5) * 1.2, a[1] + (c2[1] - a[1]) * f + (rand() - 0.5) * 1.2, a[2] + (c2[2] - a[2]) * f + (rand() - 0.5) * 1.2];
      b.add(boaPivot, ball(10), boa, { s: 1 + rand() * 0.6, p: [pt[0], pt[1] - 10, pt[2] - 2], c: rand() < 0.5 ? '#ff8fc4' : '#ffb3d6' });
    }
  }
  // A diamond bracelet over each glove.
  for (const side of ['L', 'R'] as const) b.add(rig.bones[`fore${side}`], torus(1.62, 0.28, Math.PI * 2, 24), diamond, { r: [Math.PI / 2, 0, 0], p: [0, -rig.l2 + 3.2, 0] });
  // Her martini, with an absurd number of olives, waits on the table (see the place props).
  return finish(x, [makeJiggle(drops[0], 1.4, 90, 5, 0.5), makeJiggle(drops[1], 1.4, 85, 5, 0.5), makeJiggle(rig.bones.browL, 0.4, 140, 10, 0.2), makeJiggle(bob, 0.9, 105, 6, 0.16), makeJiggle(boaPivot, 1.3, 80, 5, 0.22)]);
}

function lou(accent: string): Rig {
  const x = buildBody('#e6a988', '#20160f', '#3d2b1d', { hr: 5.2, head: [1.05, 0.95, 1], eyeR: 1.3, eyeX: 1.85, nose: { r: 1.5, s: [1, 0.85, 1.05], y: -0.5, color: '#e2957a' }, ears: 1.5, shoulder: 13.5, chest: [14, 12, 10], belly: 1, torso: 1.05, neck: 1.2, l1: 13.5, l2: 13, hand: 1.25, jacket: '#1d2a4a', jacketMat: 'pinstripe', shirt: '#cdbb98', openCollar: true, trousers: '#1d2a4a', shoes: '#2a1408', lips: '#8a4a42', stubble: true, complexion: { blush: '#d8453a', blushAmt: 0.45, under: 0.12 } }, accent);
  const { b, m, rig, hc, face } = x;
  const head = rig.bones.head;
  // Dark pompadour with grey temples.
  const pomp = new Object3D();
  pomp.position.set(0, hc.y + 3.8, hc.z - 1.2);
  head.add(pomp);
  b.add(pomp, ball(28), m.hair, { s: [5, 3.4, 5.6], p: [0, 0.8, -0.8] });
  b.add(head, new SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), m.hair, { s: [5.6, 5.4, 5.4], p: [hc.x, hc.y + 0.2, hc.z + 0.4] });
  for (const side of [-1, 1]) b.add(head, ball(16), m.cloth, { s: [1.2, 1.8, 1.6], p: [side * 5.2, hc.y + 0.6, hc.z + 0.4], c: '#9c9a98' });
  // Caterpillar eyebrows: fuzzy chains of beads that move on their own (they ride the brow bones).
  for (const side of ['L', 'R'] as const) for (let k = 0; k < 5; k++) b.add(rig.bones[`brow${side}`], ball(10), m.hair, { s: 0.62, p: [(k - 2) * 0.75, Math.sin(k * 1.3) * 0.2, 0] });
  // A big unlit cigar in the corner of the mouth.
  const cigar = new Object3D();
  cigar.position.set(1.4, hc.y - hr0(x) * 0.42, face + 0.2);
  head.add(cigar);
  b.add(cigar, capsule(0.62, 7, 12), m.cloth, { r: [Math.PI / 2 - 0.25, 0.4, 0], p: [1.2, -0.4, -3.4], c: '#5a3418' });
  b.add(cigar, cyl(0.66, 0.66, 0.8, 12), m.gloss, { r: [Math.PI / 2 - 0.25, 0.4, 0], p: [0.5, -0.1, -1.5], c: '#c9a04e' });
  rig.props.cigar = cigar;
  // A gold chain thick as an anchor's, and the one button straining over the belly.
  const chain = new Object3D();
  chain.position.set(0, 10.4, -1.2);
  rig.bones.chest.add(chain);
  b.add(chain, torus(5.2, 0.7, Math.PI * 2, 40), m.metal, { r: [1.25, 0, 0], p: [0, -1.6, -1.2], c: '#f0c24a' });
  // Jowls that wobble when he laughs or slams the table.
  const jowls = new Object3D();
  jowls.position.set(0, hc.y - 1.2, face + 2.2);
  head.add(jowls);
  for (const side of [-1, 1]) b.add(jowls, ball(18), m.skin, { s: [2.1, 1.7, 1.7], p: [side * 2.6, -1.6, 0.2] });
  const button = new Object3D();
  button.position.set(0, 3, -16.4);
  rig.bones.spine.add(button);
  b.add(button, cyl(1, 1, 0.5, 16), m.metal, { r: [Math.PI / 2, 0, 0], c: '#e8be5a' });
  rig.props.button = button;
  // Chunky rings.
  for (const side of ['L', 'R'] as const) b.add(rig.bones[`hand${side}`], torus(0.85, 0.35, Math.PI * 2, 16), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, -3.6, 0], c: '#f0c24a' });
  return finish(x, [makeJiggle(pomp, 1.2, 120, 9, 0.3), makeJiggle(rig.bones.spine, 0.5, 150, 8, 0.1), makeJiggle(chain, 1.4, 90, 5, 0.3), makeJiggle(jowls, 1.2, 120, 6, 0.2), makeJiggle(rig.bones.browL, 0.6, 120, 8, 0.25), makeJiggle(rig.bones.browR, 0.6, 115, 8, 0.25)]);
}

/** Head radius of a built body (for props placed on the face). */
const hr0 = (x: Built) => x.body.hr;

function ida(accent: string): Rig {
  const x = buildBody('#f5d3bd', '#c4501e', '#4c7fbf', { hr: 6.6, head: [1, 1.02, 0.95], eyeR: 1.8, eyeX: 2.3, nose: { r: 0.85, s: [0.8, 1, 1.4], y: -0.2 }, shoulder: 8.6, chest: [8.8, 9.6, 6.6], belly: 0, l1: 12.5, l2: 12, forearm: 'shirt', jacket: '#7a5a3a', jacketMat: 'tweed', sleeve: '#f2efe8', shirt: '#f2efe8', trousers: '#3a3326', shoes: '#4a2d18', lips: '#b0605a', complexion: { blush: '#f07a6a', blushAmt: 0.3, under: 0.06, freckles: true } }, accent);
  const { b, m, rig, hc, face } = x;
  const head = rig.bones.head;
  // Wild copper hair: a cloud of curls, always faintly smoking.
  const poof = new Object3D();
  poof.position.set(0, hc.y + 3, hc.z + 1);
  head.add(poof);
  for (let k = 0; k < 26; k++) {
    const a = k * 2.399;
    const r = 4 + (k % 5) * 0.9;
    b.add(poof, ball(16), m.hair, { s: 2.6 + (k % 3) * 0.7, p: [Math.cos(a) * r, Math.sin(k * 1.7) * 2.5 + 1.5, Math.sin(a) * r * 0.8 + 0.6] });
  }
  rig.props.poof = poof;
  // Brass goggles pushed up on the forehead.
  const brass = new MeshStandardMaterial({ color: '#c89b48', metalness: 1, roughness: 0.3 });
  const lens = new MeshPhysicalMaterial({ color: '#9fd6c8', roughness: 0.05, transmission: 0, metalness: 0.3, clearcoat: 1, envMapIntensity: 2.5, iridescence: 0.5 });
  x.extraMats.push(brass, lens);
  for (const side of [-1, 1]) {
    b.add(head, cyl(1.9, 1.9, 1.4, 24), brass, { r: [Math.PI / 2 - 0.5, 0, 0], p: [side * 2.3, hc.y + 4.6, face + 1.6] });
    b.add(head, cyl(1.5, 1.5, 0.3, 24), lens, { r: [Math.PI / 2 - 0.5, 0, 0], p: [side * 2.3, hc.y + 4.9, face + 1.0] });
  }
  b.add(head, torus(6.6, 0.4, Math.PI * 2, 40), m.cloth, { r: [Math.PI / 2 + 0.25, 0, 0], p: [0, hc.y + 3.8, hc.z + 0.6], c: '#3a2a1c' });
  // Round spectacles on the nose, a pencil behind the ear, a dozen pens in the waistcoat.
  for (const side of [-1, 1]) b.add(head, torus(1.5, 0.12, Math.PI * 2, 24), brass, { p: [side * 2.1, hc.y - 0.3, face - 0.9] });
  const pencil = new Object3D();
  pencil.position.set(6.4, hc.y + 1.5, hc.z);
  head.add(pencil);
  b.add(pencil, capsule(0.3, 6, 8), m.gloss, { r: [0.2, 0, 1.2], c: '#f2c230' });
  for (let k = 0; k < 6; k++) b.add(rig.bones.chest, capsule(0.28, 3.2, 6), m.gloss, { p: [-5.5 + k * 0.6, 8.8, -5.6], c: ['#d93b3b', '#3b7bd9', '#1a1a1a', '#e6b422', '#3bb36b', '#b33bb3'][k] });
  return finish(x, [makeJiggle(poof, 1.6, 85, 6, 0.4), makeJiggle(pencil, 2, 120, 6, 0.4)]);
}

function agatha(accent: string): Rig {
  const x = buildBody('#f3d6c6', '#b9a6e8', '#5b6f8f', { hr: 6.2, head: [1, 1, 0.95], eyeR: 1.45, eyeX: 2.05, nose: { r: 0.95, s: [0.8, 1.2, 1.1], y: -0.5 }, ears: 1.2, shoulder: 7.6, chest: [8, 8.4, 6.4], belly: 0.3, torso: 0.86, neck: 1.6, l1: 11.5, l2: 11, hand: 0.85, jacket: '#5a3d6e', shirt: '#efe6f5', trousers: '#4a3258', shoes: '#2a1a2e', lips: '#9a4a6a', lidColor: '#8f7ab8', complexion: { blush: '#e8607a', blushAmt: 0.2, under: 0.1, wrinkles: true, rouge: true } }, accent);
  const { b, m, rig, hc } = x;
  const head = rig.bones.head;
  // The towering lilac beehive: taller than she is, and it wobbles like jelly.
  const hive = new Object3D();
  hive.position.set(0, hc.y + 4, hc.z + 0.8);
  head.add(hive);
  b.add(head, new SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), m.hair, { s: [6.6, 6.4, 6.4], p: [hc.x, hc.y + 0.3, hc.z + 0.3] });
  const hive2 = new Object3D();
  hive2.position.set(0, 9, 0);
  hive.add(hive2);
  b.add(hive, ball(32), m.hair, { s: [6.2, 8, 6.2], p: [0, 4, 0] });
  b.add(hive2, ball(32), m.hair, { s: [5.4, 8.5, 5.4], p: [0, 5, 0] });
  b.add(hive2, torus(4.2, 0.6, Math.PI * 2, 30), m.gloss, { r: [Math.PI / 2, 0, 0], p: [0, 1, 0], c: '#f3e9ff' });
  const hive3 = new Object3D();
  hive3.position.set(0, 10, 0);
  hive2.add(hive3);
  b.add(hive3, ball(24), m.hair, { s: [3.6, 5, 3.6], p: [0, 3, 0] });
  // Pearls, a fur stole, and a lorgnette she raises to glare.
  const pearl = new MeshPhysicalMaterial({ color: '#f6f0e6', roughness: 0.15, clearcoat: 1, iridescence: 0.9, iridescenceIOR: 1.5, sheen: 0.4 });
  x.extraMats.push(pearl);
  const pearls = new Object3D();
  pearls.position.set(0, 9.6, -1.4);
  rig.bones.chest.add(pearls);
  const stole = new Object3D();
  stole.position.set(0, 8.2, 0.6);
  rig.bones.chest.add(stole);
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2;
    b.add(pearls, ball(10), pearl, { s: 0.62, p: [Math.cos(a) * 3.6, -Math.max(0, Math.sin(a)) * 3.2, Math.sin(a) * 2.4] });
  }
  for (let k = 0; k < 34; k++) {
    const a = (k / 34) * Math.PI * 2;
    b.add(stole, ball(12), m.cloth, { s: [2.4, 2, 2.4], p: [Math.cos(a) * 7.4, Math.sin(k * 2.1) * 0.5, Math.sin(a) * 5.6], c: k % 2 ? '#e8e0d4' : '#d8cec0' });
  }
  const lorg = new Object3D();
  rig.bones.handR.add(lorg);
  b.add(lorg, cyl(0.2, 0.2, 5, 8), m.metal, { p: [0, -6, -0.6], c: '#d4ab55' });
  for (const side of [-1, 1]) b.add(lorg, torus(1.1, 0.14, Math.PI * 2, 20), m.metal, { p: [side * 1.3, -9.2, -0.6], c: '#d4ab55' });
  lorg.visible = false;
  rig.props.lorgnette = lorg;
  // A coin she bites.
  const coin = new Object3D();
  rig.bones.handR.add(coin);
  b.add(coin, cyl(1.2, 1.2, 0.3, 20), m.metal, { r: [Math.PI / 2, 0, 0], p: [0, -5.2, -1.2], c: '#f2c84b' });
  coin.visible = false;
  rig.props.coin = coin;
  return finish(x, [makeJiggle(hive, 1.6, 70, 4.5, 0.4), makeJiggle(hive2, 1.4, 60, 4, 0.45), makeJiggle(hive3, 1.2, 55, 3.5, 0.5), makeJiggle(pearls, 1.6, 85, 5, 0.35), makeJiggle(stole, 0.8, 100, 7, 0.15)]);
}

function percival(accent: string): Rig {
  const x = buildBody('#efc8b2', '#d9dde4', '#6c5a8a', { hr: 6.4, head: [0.9, 1.12, 1], eyeR: 1.45, eyeX: 2.05, nose: { r: 1.25, s: [0.7, 1, 1.7], y: 0 }, shoulder: 9, chest: [9, 10.5, 6.5], belly: 0.1, torso: 1.05, neck: 3.2, l1: 13.5, l2: 13, jacket: '#6e1428', jacketMat: 'velvet', shirt: '#f4efe4', trousers: '#1a1418', shoes: '#0f0a0a', lips: '#a8585e', complexion: { blush: '#e87080', blushAmt: 0.28, under: 0.1 } }, accent);
  const { b, m, rig, hc, face } = x;
  const head = rig.bones.head;
  // A silver pompadour like a breaking wave.
  const wave = new Object3D();
  wave.position.set(0, hc.y + 5, hc.z - 1);
  head.add(wave);
  b.add(head, new SphereGeometry(1, 36, 18, 0, Math.PI * 2, 0, Math.PI * 0.52), m.hair, { s: [6, 7.3, 6.5], p: [hc.x, hc.y + 0.4, hc.z + 0.3] });
  b.add(wave, tube([[0, -1, 4], [0, 2.5, 2], [0, 4.5, -1.5], [0, 3.6, -5], [0, 1.4, -6]], 3.2, 32), m.hair, {});
  b.add(wave, ball(24), m.hair, { s: [3.2, 3.2, 3.2], p: [0, 1.6, -5.6] });
  rig.props.wave = wave;
  // The pencil moustache whose tips twirl on their own.
  const stache = new Object3D();
  stache.position.set(0, hc.y - hr0(x) * 0.3, face - 0.9);
  head.add(stache);
  for (const side of [-1, 1]) {
    const tip = new Object3D();
    tip.position.set(side * 0.2, 0, 0);
    stache.add(tip);
    b.add(tip, tube([[0, 0, 0], [side * 1.6, 0.1, 0.1], [side * 3, 0.5, 0.3], [side * 3.5, 1.4, 0.2], [side * 3, 1.8, 0]], 0.22, 24), m.hair, { c: '#3a3036' });
    rig.props[side < 0 ? 'stacheL' : 'stacheR'] = tip;
  }
  // Round tinted spectacles and a cravat in the player's colour.
  const tint = new MeshPhysicalMaterial({ color: '#c08ad0', roughness: 0.05, metalness: 0.5, transparent: false, envMapIntensity: 2, iridescence: 0.6 });
  x.extraMats.push(tint);
  for (const side of [-1, 1]) {
    b.add(head, cyl(1.65, 1.65, 0.2, 28), tint, { r: [Math.PI / 2, 0, 0], p: [side * 2.05, hc.y + 1, face - 0.6] });
    b.add(head, torus(1.7, 0.14, Math.PI * 2, 28), m.metal, { p: [side * 2.05, hc.y + 1, face - 0.7], c: '#d4ab55' });
  }
  b.add(rig.bones.chest, ball(), m.gloss, { s: [2.4, 3.2, 1.6], p: [0, 8.6, -6], c: accent });
  // Satin lapels.
  const satin = new MeshPhysicalMaterial({ color: '#2a0810', roughness: 0.25, anisotropy: 0.9, clearcoat: 0.5 });
  x.extraMats.push(satin);
  for (const side of [-1, 1]) b.add(rig.bones.chest, rbox(2.4, 9, 1, 0.5), satin, { r: [-0.1, 0, side * 0.35], p: [side * 3.3, 5.8, -6.3] });
  // A perfume atomiser for the smell of poverty.
  const atom = new Object3D();
  rig.bones.handR.add(atom);
  b.add(atom, ball(20), new MeshPhysicalMaterial({ color: '#e7a0c8', roughness: 0.05, clearcoat: 1, envMapIntensity: 2.5 }), { s: [1.6, 2, 1.6], p: [0, -5, -1.5] });
  b.add(atom, ball(12), m.gloss, { s: [1, 1.2, 1], p: [0, -2.6, -1.5], c: '#f2a8c8' });
  atom.visible = false;
  rig.props.atomiser = atom;
  return finish(x, [makeJiggle(wave, 1.3, 95, 7, 0.35), makeJiggle(stache, 1.5, 130, 7, 0.25)]);
}

const MAKERS: Record<CharId, (accent: string) => Rig> = { jet, vivienne, lou, ida, agatha, percival };

export function buildCharacter(token: TokenKind, accent: string): Rig {
  const member = CAST[token];
  const rig = MAKERS[member.id](accent);
  rig.root.scale.setScalar(member.scale);
  return rig;
}

// ---------------------------------------------------------------------------
// The chair and the table props for each character.
// ---------------------------------------------------------------------------

export function buildChair(accent: string): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  const leather = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3, sheen: 0.4, sheenColor: new Color('#a05040') });
  const brass = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3 });
  const wood = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8 });
  // Seat cushion, tufted backrest, rolled arms, four legs and brass studs.
  b.add(root, rbox(26, 6, 24, 2.5), leather, { p: [0, 20, 0], c: '#5a1018' });
  b.add(root, rbox(26, 30, 5, 2.4), leather, { p: [0, 38, 11.5], r: [-0.12, 0, 0], c: '#5a1018' });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) b.add(root, ball(8), brass, { s: 0.55, p: [-8.4 + c * 5.6, 30 + r * 8, 8.6 + r * 1], c: '#d4ab55' });
  for (const side of [-1, 1]) {
    b.add(root, capsule(2.6, 20, 12), leather, { r: [Math.PI / 2, 0, 0], p: [side * 13.5, 27, 0.5], c: '#4a0d14' });
    b.add(root, rbox(2.5, 8, 2.5, 0.6), wood, { p: [side * 13.5, 21.5, -8], c: '#3a1a10' });
  }
  for (const [x, z] of [
    [-11, -10],
    [11, -10],
    [-11, 10],
    [11, 10],
  ])
    b.add(root, cyl(1.1, 0.8, 17, 10), wood, { p: [x, 8.5, z], c: '#3a1a10' });
  // A brass plate with the player's colour on the back.
  b.add(root, rbox(6, 2.4, 0.6, 0.3), brass, { p: [0, 47, 14.6], c: accent });
  b.build();
  return root;
}

/** The signature prop each character keeps at their place on the table (seat frame, y = table top). */
export function buildPlaceProp(token: TokenKind): Object3D {
  const b = new Builder();
  const root = b.bone('root', null);
  // Glass without a transmission pass (that would render the whole scene again): clear, glossy, faint.
  const glass = new MeshPhysicalMaterial({ color: '#e8f4ff', roughness: 0.02, transparent: true, opacity: 0.28, clearcoat: 1, envMapIntensity: 2.5, side: DoubleSide, depthWrite: false });
  const gloss = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.2, clearcoat: 1 });
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.25 });
  switch (CAST[token].id) {
    case 'vivienne': {
      // A martini glass with a skewer of far too many olives.
      b.add(root, cyl(0.1, 2.6, 3.2, 28, true), glass, { p: [0, 6.2, 0] });
      b.add(root, cyl(0.18, 0.18, 4.4, 10), glass, { p: [0, 2.4, 0] });
      b.add(root, cyl(1.6, 1.6, 0.2, 24), glass, { p: [0, 0.2, 0] });
      b.add(root, cyl(0.05, 0.05, 6.4, 6), metal, { r: [0, 0, 0.7], p: [0.4, 6.4, 0], c: '#d4ab55' });
      for (let k = 0; k < 6; k++) b.add(root, ball(12), gloss, { s: [0.55, 0.7, 0.55], p: [-1.4 + k * 0.62, 4.6 + k * 0.52, 0], c: '#6f8f2a' });
      break;
    }
    case 'lou': {
      // A crystal ashtray with a smouldering spare cigar.
      b.add(root, cyl(3, 2.6, 1, 8), glass, { p: [0, 0.5, 0] });
      b.add(root, capsule(0.6, 6, 10), gloss, { r: [0, 0, Math.PI / 2], p: [1.2, 1.4, 0], c: '#5a3418' });
      b.add(root, ball(8), new MeshBasicMaterial({ color: new Color('#ff5a1a').multiplyScalar(3), toneMapped: false }), { s: 0.55, p: [4.6, 1.4, 0] });
      break;
    }
    case 'ida': {
      // A hand-cranked brass calculator.
      b.add(root, rbox(6, 3, 4.6, 0.5), metal, { p: [0, 1.5, 0], c: '#c89b48' });
      for (let k = 0; k < 9; k++) b.add(root, cyl(0.35, 0.35, 0.4, 8), gloss, { p: [-1.8 + (k % 3) * 1.8, 3.2, -1.2 + Math.floor(k / 3) * 1.2], c: '#f2efe8' });
      b.add(root, cyl(0.25, 0.25, 3, 8), metal, { r: [0, 0, Math.PI / 2], p: [4.5, 1.8, 0], c: '#c89b48' });
      break;
    }
    case 'agatha': {
      // A coin purse with a kiss-lock clasp.
      b.add(root, ball(20), gloss, { s: [3, 2.2, 1.8], p: [0, 2, 0], c: '#6b2a5a' });
      b.add(root, torus(2.6, 0.22, Math.PI, 20), metal, { p: [0, 3.6, 0], c: '#d4ab55' });
      break;
    }
    case 'percival': {
      // A silver snuff box and a folded silk handkerchief.
      b.add(root, rbox(4, 1.2, 2.8, 0.4), metal, { p: [0, 0.6, 0], c: '#d9dde4' });
      b.add(root, rbox(3.6, 0.3, 3.6, 0.15), gloss, { p: [5, 0.2, 0.6], r: [0, 0.5, 0], c: '#f4efe4' });
      break;
    }
    case 'jet': {
      // An energy drink can, very green.
      b.add(root, cyl(1.3, 1.3, 4.6, 20), metal, { p: [0, 2.3, 0], c: '#36e07a' });
      b.add(root, cyl(1.1, 1.3, 0.4, 20), metal, { p: [0, 4.8, 0], c: '#d9dde4' });
      break;
    }
  }
  b.build();
  return root;
}

