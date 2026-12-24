import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, Color, MeshStandardMaterial, type Object3D, type SkinnedMesh, Vector3, Vector4 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { finishMaterials } from '../skins';
import { registerMini } from '../tokenModels';
import { CAST } from './cast';
import { dress } from './dress';
import { buildChair } from '../bar/chair';
import { attachBody, buildControl, flatColor, loadModel, readyModel } from './model';
import { Actor } from './motion';

// The player's character as a board piece: a small figure in their own armchair, wearing whatever they
// picked. It is posed once and frozen, so a mini costs no more than any other piece.

const HEIGHT = 1.12;

/** Skinned geometry as it stands now, as plain geometry. */
function freeze(m: SkinnedMesh): BufferGeometry {
  const src = m.geometry;
  const { position, normal, tangent, skinIndex, skinWeight } = src.attributes;
  const n = position.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const T = tangent ? new Float32Array(n * 4) : null;
  const bones = m.skeleton.boneMatrices!;
  const v = new Vector3();
  const o = new Vector4();
  const morphs = m.morphTargetInfluences ?? [];
  const moves = src.morphAttributes.position ?? [];
  /** Blends a point (w = 1) or a direction (w = 0) through its four bones. */
  const skin = (i: number, w: number) => {
    o.set(0, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const a = skinWeight.getComponent(i, k);
      if (!a) continue;
      const b = skinIndex.getComponent(i, k) * 16;
      o.x += a * (bones[b] * v.x + bones[b + 4] * v.y + bones[b + 8] * v.z + bones[b + 12] * w);
      o.y += a * (bones[b + 1] * v.x + bones[b + 5] * v.y + bones[b + 9] * v.z + bones[b + 13] * w);
      o.z += a * (bones[b + 2] * v.x + bones[b + 6] * v.y + bones[b + 10] * v.z + bones[b + 14] * w);
    }
  };
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(position, i);
    moves.forEach((d, k) => {
      const s = morphs[k];
      if (s) v.set(v.x + d.getX(i) * s, v.y + d.getY(i) * s, v.z + d.getZ(i) * s);
    });
    skin(i, 1);
    P.set([o.x, o.y, o.z], i * 3);
    v.fromBufferAttribute(normal, i);
    skin(i, 0);
    v.set(o.x, o.y, o.z).normalize();
    N.set([v.x, v.y, v.z], i * 3);
    if (T) {
      v.set(tangent.getX(i), tangent.getY(i), tangent.getZ(i));
      skin(i, 0);
      v.set(o.x, o.y, o.z).normalize();
      T.set([v.x, v.y, v.z, tangent.getW(i)], i * 4);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(P, 3));
  g.setAttribute('normal', new BufferAttribute(N, 3));
  if (T) g.setAttribute('tangent', new BufferAttribute(T, 4));
  if (src.attributes.uv) g.setAttribute('uv', src.attributes.uv);
  if (src.attributes.color) g.setAttribute('color', src.attributes.color);
  g.setIndex(src.index);
  return g;
}

function buildMini(token: TokenKind, color: string, look: Look): Object3D | null {
  const model = readyModel(token, 'mini');
  if (!model) return null;
  const rig = buildControl(token);
  attachBody(rig, model, look);
  const worn = dress(rig, token, { ...look, aura: null }, color);
  const actor = new Actor(rig, CAST[token], 0);
  actor.lap = true;
  actor.viewer.set(0, 60, -90);
  actor.idleLook = { kind: 'viewer', point: new Vector3(0, 60, -90) };
  actor.feel('grin', Infinity);
  for (let i = 0; i < 24; i++) actor.update(0.03, i * 0.03, null);
  worn.update(0.03, 0);
  const { body, shared, groups } = rig.model!;
  const statue = look.finish === 'classic' ? null : (finishMaterials(look.finish, color).body as MeshStandardMaterial);
  // A painted game piece is only a few pixels across. Bake its chosen colours
  // into the frozen pose so all the skinned sections share a single draw.
  const parts: BufferGeometry[] = [];
  const colour = new Color();
  for (const s of [...groups.head, ...groups.body, ...groups.arm] as SkinnedMesh[]) {
    if (!s.visible) continue;
    s.skeleton.update();
    const part = freeze(s);
    const mat = s.material as MeshStandardMaterial;
    const tint = flatColor(token, look, mat.name);
    // Hair keeps its shade in one channel; the others say which strands a strip is made of.
    const strands = mat.name === 'hair' || mat.name === 'hair2' || mat.name === 'brow';
    const count = part.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const paint = part.attributes.color;
    for (let i = 0; i < count; i++) {
      colour.copy(tint);
      if (paint && strands) colour.multiplyScalar(paint.getX(i));
      else if (paint && mat.vertexColors) {
        colour.r *= paint.getX(i);
        colour.g *= paint.getY(i);
        colour.b *= paint.getZ(i);
      }
      colour.toArray(colors, i * 3);
    }
    part.setAttribute('color', new BufferAttribute(colors, 3));
    part.deleteAttribute('uv');
    part.deleteAttribute('tangent');
    parts.push(part);
  }
  if (parts.length) {
    const model = new Mesh(mergeGeometries(parts), statue ?? new MeshStandardMaterial({
      vertexColors: true, roughness: 0.5, metalness: 0.05, side: DoubleSide,
    }));
    model.castShadow = model.receiveShadow = true;
    rig.root.add(model);
  }
  body.removeFromParent();
  shared.uUnpack.value.set(0, 0, 0, 1);
  rig.root.add(buildChair());
  // Seated height, chair included, comes to about the height of the other pieces.
  rig.root.scale.setScalar(HEIGHT / 68);
  rig.root.rotation.y = Math.PI;
  rig.root.position.z = 0.02;
  return rig.root;
}

registerMini(buildMini);

/** Resolves when this character's mini can be built. */
export const loadMini = (token: TokenKind) => loadModel(token, 'mini').then(() => undefined);
export const miniReady = (token: TokenKind) => !!readyModel(token, 'mini');
