// Head measurements (from the Blender rebuild) and the skull model every wearable is built from.
// Units are game units (1 unit = 2 cm), relative to the head bone's joint: x is the wearer's right,
// y up, the face looks along -z.
import fitJson from '../../assets/characters/fit.json';

export type TokenId = 'bars' | 'crown' | 'gear' | 'diamond' | 'rocket' | 'piggy';
export const TOKENS: TokenId[] = ['bars', 'crown', 'gear', 'diamond', 'rocket', 'piggy'];
export type V3 = [number, number, number];

export interface Fit {
  token?: TokenId;
  headCenter: V3;
  headRadius: number;
  crown: V3;
  width: number;
  depth: number;
  eyeL: V3;
  eyeR: V3;
  eyeRadius: number;
  noseBridge: V3;
  noseTip: V3;
  mouth: V3;
  chin: V3;
  forehead: V3;
  hairline: V3;
  earL: V3;
  earR: V3;
  neckCenter: V3;
  neckRadiusX: number;
  neckRadiusZ: number;
}

export const FITS = Object.fromEntries(TOKENS.map((t) => [t, { ...(fitJson as unknown as Record<TokenId, Fit>)[t], token: t }])) as Record<TokenId, Fit>;

/** How thick each person's hair lies, and how far above that it stands up, as shares of the head radius. Brick is bald. */
const HAIR: Record<TokenId, [number, number]> = { rocket: [0.13, 0.5], diamond: [0.2, 0.12], bars: [0.02, 0], gear: [0.28, 1.5], piggy: [0.24, 0.14], crown: [0.32, 0.24] };

/** The bare skull as an ellipsoid (centre, half sizes), plus how much hair sits on top of it. */
export interface Skull {
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  rz: number;
  R: number;
  /** Hair thickness all round. */
  hair: number;
  /** How far hair stands up above that (Vik's spikes, Zara's crest): whatever is worn in the hair, not over it, has to clear it. */
  tall: number;
  /** Extra room needed at the back (the ponytail on piggy). */
  backPad: number;
}

export function skullOf(f: Fit): Skull {
  const R = f.headRadius;
  const front = f.forehead[2];
  const back = f.noseTip[2] + f.depth;
  const [hair, tall] = HAIR[f.token ?? 'rocket'];
  return {
    cx: 0,
    cy: f.headCenter[1],
    cz: (front + back) / 2,
    rx: f.width / 2,
    ry: R,
    rz: (back - front) / 2,
    R,
    hair: R * hair,
    tall: R * tall,
    backPad: f.token === 'piggy' ? R * 0.18 : 0,
  };
}

/** Skull cross-section factor at a height above the centre (1 at the equator, 0 at the crown). */
export const skullF = (dy: number, ry: number) => Math.sqrt(Math.max(0, 1 - (dy / ry) * (dy / ry)));
