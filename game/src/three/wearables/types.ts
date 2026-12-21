import type { Object3D, Vector3 } from 'three';

export interface Wearable {
  /** Placed in head space (origin = head joint). Neckwear uses the same space but follows the chest. */
  object: Object3D;
  /**
   * Hair (hats) or the whole head (animal heads) is hidden where (p - point) . normal > 0,
   * that is on the side the normal points to.
   */
  cover?: { point: [number, number, number]; normal: [number, number, number] };
  /** Called every frame. `sway` is the head's recent acceleration in head space, for things that dangle or spin. */
  update?(dt: number, time: number, sway: Vector3): void;
  /** Animal heads only: 0..1 values from the character's own face. */
  face?(v: FaceValues): void;
  dispose(): void;
}

export interface FaceValues {
  open: number;
  blinkL: number;
  blinkR: number;
  smile: number;
  browUp: number;
  browDown: number;
}

export type WearableKind = 'hat' | 'eyewear' | 'neck' | 'head' | 'aura';
