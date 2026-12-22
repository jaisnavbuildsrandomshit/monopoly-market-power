import { Vector3 } from 'three';

// Small things shared by the characters, the throws and the social wheel, kept apart from the heavy
// scene files so each side can import them cheaply.

/** A clip to play on a character, sent by the throws and drained by Characters every frame. */
export interface ClipCue {
  seat: number;
  clip: string;
  /** Turn the head toward this seat while it plays. */
  lookAt?: number;
}
export const clipQueue: ClipCue[] = [];

/** Where the camera is and which way it faces, written every frame by the throw layer. */
export const viewProbe = { pos: new Vector3(0, 30, 40), dir: new Vector3(0, 0, -1) };
