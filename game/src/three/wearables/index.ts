// Things to wear: hats, eyewear, neckwear, animal heads and auras, all built from the head measurements in fit.json.
import { AURAS, EYEWEAR, HATS, HEADS, NECKWEAR } from '../../cosmetics/types';
import { makeCtx } from './ctx';
import type { Fit } from './fit';
import type { Wearable, WearableKind } from './types';
import { buildHat } from './hats';
import { buildEyewear } from './eyewear';
import { buildNeck } from './neckwear';
import { buildHead } from './heads';
import { buildAura } from './auras';

export type { Wearable, WearableKind, FaceValues } from './types';
export { FITS, TOKENS, type Fit, type TokenId } from './fit';

export const IDS: Record<WearableKind, readonly string[]> = { hat: HATS, eyewear: EYEWEAR, neck: NECKWEAR, head: HEADS, aura: AURAS };

export function buildWearable(kind: WearableKind, id: string, fit: Fit, accent: string): Wearable | null {
  if (!(IDS[kind] as readonly string[]).includes(id)) return null;
  const c = makeCtx(fit, accent);
  switch (kind) {
    case 'hat': return buildHat(id, c);
    case 'eyewear': return buildEyewear(id, c);
    case 'neck': return buildNeck(id, c);
    case 'head': return buildHead(id, c);
    case 'aura': return buildAura(id, c);
  }
}
