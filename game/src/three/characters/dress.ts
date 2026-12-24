import { Object3D, Vector3 } from 'three';
import type { Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { buildWearable, FITS, type Wearable } from '../wearables';
import { RIGS } from './model';
import type { Rig } from './rig';

// Puts the things a player picked in the wardrobe on their character: a hat, eyewear, something round the
// neck, an animal head, an aura. They hang from the control bones, so they follow every gesture.

export interface Dressed {
  update(dt: number, time: number): void;
  /** 0 hides everything (a character fading out), 1 shows it. */
  show(on: boolean): void;
  dispose(): void;
}

/** Everything worn on the head that is part of the character's own model. */
const OWN_JEWELS = ['metal', 'gem', 'pearl'];
const OWN_GLASSES = ['metal', 'glass'];

export function dress(rig: Rig, token: TokenKind, look: Look, accent: string): Dressed {
  const fit = FITS[token];
  const id = RIGS[token].id;
  const worn: Wearable[] = [];
  const holder = new Object3D();
  const chest = new Object3D();
  rig.bones.head.add(holder);
  rig.bones.chest.add(chest);
  // Neckwear is modelled in head space but moves with the chest.
  chest.position.copy(rig.headAt).sub(new Vector3(...RIGS[token].joints.spine_03));
  const cover = { on: false, n: new Vector3(), d: 0 };

  const put = (kind: Parameters<typeof buildWearable>[0], name: string | null) => {
    if (!name) return;
    const w = buildWearable(kind, name, fit, accent);
    if (!w) return;
    (kind === 'neck' ? chest : holder).add(w.object);
    worn.push(w);
    if (w.cover) {
      cover.on = true;
      cover.n.set(...w.cover.normal);
      cover.d = -cover.n.dot(new Vector3(...w.cover.point).add(rig.headAt));
    }
  };
  put('head', look.head);
  if (!look.head) {
    put('hat', look.hat);
    if (look.eyewear !== 'own' && look.eyewear !== 'none') put('eyewear', look.eyewear);
  }
  put('neck', look.neck);
  put('aura', look.aura);

  /** Applies what depends on the sculpted body, which may arrive later. */
  let applied: Rig['model'];
  const apply = () => {
    const m = rig.model;
    if (!m || m === applied) return;
    applied = m;
    m.shared.uCover.value.set(cover.n.x, cover.n.y, cover.n.z, cover.on ? cover.d : 0);
    // An animal head swallows earrings and beards; other eyewear, or none, takes Vik's glasses off.
    const bare = id === 'vik' && (!!look.head || look.eyewear !== 'own');
    for (const o of m.groups.head) {
      const mat = o.name.split('@')[0];
      o.userData.off = (!!look.head && (OWN_JEWELS.includes(mat) || (id === 'brick' && mat === 'hair'))) || (bare && OWN_GLASSES.includes(mat));
      o.visible = !o.userData.off;
    }
  };

  const last = new Vector3();
  const vel = new Vector3();
  const was = new Vector3();
  const sway = new Vector3();
  const now = new Vector3();
  let started = false;
  return {
    update(dt, time) {
      apply();
      if (!worn.length || dt <= 0) return;
      rig.bones.head.getWorldPosition(now);
      if (!started) last.copy(now);
      vel.subVectors(now, last).divideScalar(dt);
      sway.lerp(was.subVectors(vel, was).divideScalar(dt).clampLength(0, 400), Math.min(1, dt * 14));
      if (!started) sway.set(0, 0, 0);
      started = true;
      was.copy(vel);
      last.copy(now);
      const f = rig.pose.face;
      for (const w of worn) {
        w.update?.(dt, time, sway);
        w.face?.({ open: f.open, blinkL: f.blinkL, blinkR: f.blinkR, smile: Math.max(f.smile, f.grin), browUp: Math.max(f.browUpL, f.browUpR), browDown: f.browDown });
      }
    },
    show(on) {
      holder.visible = chest.visible = on;
    },
    dispose() {
      holder.removeFromParent();
      chest.removeFromParent();
      for (const w of worn) w.dispose();
    },
  };
}
