import { Bone, type BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Group, type Material, Matrix4, NoColorSpace, Object3D, Quaternion, Skeleton, SkinnedMesh, Sphere, SRGBColorSpace, type Texture, TextureLoader, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import rigsJson from '../../assets/characters/rigs.json';
import { DEFAULT_LOOK, HAIR_COLORS, type Look, SKIN_TONES } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { clothMaterial, type ClothSpec, type Dye, eyeMaterial, glassMaterial, hairMaterial, KINDS, newShared, type Shared, skinMaterial, trinketMaterial, trinketsMaterial } from './materials';
import { FLAT } from '../bar/scan';
import { type Shape, SHAPES } from './hands';
import { type BoneName, makeJiggle, type Rig } from './rig';

// The sculpted characters. tools/characters builds them (body, clothes, hair, face shapes, baked shade)
// and writes one .glb each plus rigs.json: where every joint sits in the seated bind pose.
//
// The game poses an invisible control rig (plain Object3Ds: hips, spine, chest, neck, head, two-bone IK
// arms, springs). Each frame `drive` turns those control bones into the skeleton's matrices:
//     bone = control now · (control in the bind pose)⁻¹ · bone in the bind pose
// so a gesture authored once works for every body, whatever its proportions.

type V3 = [number, number, number];

export interface RigData {
  id: string;
  /** Colourways: main, second, lapel, accent, trim, trousers, glove. */
  ways: string[][];
  hair: [string, string];
  skin: string;
  brow: string;
  /** Joint positions in the bind pose. */
  joints: Record<string, V3>;
  /** Bind orientation of the arm and leg control bones (row-major 3 × 3). */
  control: Record<string, number[]>;
  arms: Record<'l' | 'r', { l1: number; l2: number; elbow: V3; wrist: V3 }>;
  /** Curl axes of the three joints of each finger. */
  fingers: Record<'l' | 'r', Record<'thumb' | 'index' | 'middle' | 'ring' | 'pinky', V3[]>>;
  eyes: Record<'l' | 'r', { c: V3; r: number }>;
  /** How much bigger than life the head is. */
  grown?: number;
  mouth: V3;
  nose: V3;
  crown: V3;
  springs: Record<string, { parent: string; p: V3; L: number; k: number; c: number; gain: number; limit: number }>;
  /** All clothes lie flat on one picture: how many units it is wide, and which regions are drawn smaller on it. */
  cloth?: { side: number; scale: Record<string, number> };
}

export const RIGS = rigsJson as unknown as Record<TokenKind, RigData>;

const files = import.meta.glob('../../assets/characters/*.{glb,webp}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const fileUrl = (name: string) => files[`../../assets/characters/${name}`];

/** `mini` is the little figure on the board. */
export type Detail = 'full' | 'lite' | 'mini';

interface MeshPart {
  /** Material and region, from the mesh's name (`skin@head`). */
  mat: string;
  region: 'head' | 'body' | 'arm';
  geometry: BufferGeometry;
  morphs: Record<string, number>;
}

/** Everything instances of one character share. */
export interface Model {
  token: TokenKind;
  detail: Detail;
  parts: MeshPart[];
  /** Skeleton joints in order, with their inverse bind matrices. */
  joints: string[];
  inverses: Matrix4[];
  /** `cloth`: the clothes' fine shape (x, y) and their shade, for people made since they have one. */
  maps: { color: Texture; normal: Texture; eye: Texture; cloth: Texture | null };
}

// ---------------------------------------------------------------------------
// Loading.
// ---------------------------------------------------------------------------

const models = new Map<string, Promise<Model>>();
const ready = new Map<string, Model>();
const textures = new Map<string, Promise<Texture>>();

function texture(name: string, data = false): Promise<Texture> {
  let p = textures.get(name);
  if (!p) {
    p = new TextureLoader().loadAsync(fileUrl(name)).then((t) => {
      t.flipY = false;
      t.anisotropy = 8;
      t.colorSpace = data ? NoColorSpace : SRGBColorSpace;
      return t;
    });
    textures.set(name, p);
    p.catch(() => textures.delete(name));
  }
  return p;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function bytes(url: string): Promise<ArrayBuffer> {
  for (let tries = 0; ; tries++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return await r.arrayBuffer();
    } catch (e) {
      if (tries >= 3) throw e;
      await pause(400 * 2 ** tries);
    }
  }
}

async function load(token: TokenKind, detail: Detail): Promise<Model> {
  const id = RIGS[token].id;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const sheet = detail === 'mini' ? undefined : `${id}_cloth${detail === 'full' ? '' : `.${detail}`}.webp`;
  const [gltf, color, normal, eye, cloth] = await Promise.all([
    bytes(fileUrl(`${id}${detail === 'full' ? '' : `.${detail}`}.glb`)).then((b) => loader.parseAsync(b, '')),
    texture(`${id}_color.webp`),
    fileUrl(`${id}_normal.webp`) ? texture(`${id}_normal.webp`, true) : FLAT.normal,
    texture(`${id}_eye.webp`),
    sheet && fileUrl(sheet) ? texture(sheet, true) : null,
  ]);
  const parts: MeshPart[] = [];
  let joints: string[] = [];
  let inverses: Matrix4[] = [];
  gltf.scene.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const [mat, region] = m.name.split('@');
    m.geometry.userData.shared = true;
    // One sphere round the whole seated figure: bones move far less than it is wide.
    m.geometry.boundingSphere = null;
    parts.push({ mat, region: region as MeshPart['region'], geometry: m.geometry, morphs: m.morphTargetDictionary ?? {} });
    joints = m.skeleton.bones.map((b) => b.name);
    inverses = m.skeleton.boneInverses;
  });
  if (!parts.length) throw new Error(`No meshes in ${id}`);
  return { token, detail, parts, joints, inverses, maps: { color, normal, eye, cloth } };
}

export function loadModel(token: TokenKind, detail: Detail): Promise<Model> {
  const key = `${token}/${detail}`;
  let p = models.get(key);
  if (!p) {
    p = load(token, detail);
    models.set(key, p);
    p.then(
      (m) => ready.set(key, m),
      () => models.delete(key),
    );
  }
  return p;
}

/** The model if it has already arrived. */
export const readyModel = (token: TokenKind, detail: Detail) => ready.get(`${token}/${detail}`) ?? null;

// ---------------------------------------------------------------------------
// Fewer draws. A body comes in three regions so that a player can look out of it; everybody else's is joined up
// again, and small far-away people are boiled down to skin, eyes, hair and one painted surface for the rest.
// ---------------------------------------------------------------------------

/** Joins geometries, keeping only the named attributes. */
function join(list: BufferGeometry[], keep: string[]): BufferGeometry {
  const plain = list.map((g) => new BufferGeometry().setIndex(g.index!.clone()));
  for (const k of keep) {
    const all = list.map((g) => g.getAttribute(k) as BufferAttribute);
    const a = all[0];
    // The packed file stores each piece as tightly as it can, so the same attribute may come in different types.
    const same = all.every((b) => b.array.constructor === a.array.constructor && b.normalized === a.normalized && b.itemSize === a.itemSize);
    const size = Math.min(...all.map((b) => b.itemSize));
    all.forEach((b, n) => {
      if (same) return void plain[n].setAttribute(k, b.clone()); // a copy is no longer interleaved
      const out = new Float32Array(b.count * size);
      for (let v = 0; v < b.count; v++) for (let c = 0; c < size; c++) out[v * size + c] = b.getComponent(v, c);
      plain[n].setAttribute(k, new Float32BufferAttribute(out, size));
    });
  }
  const merged = mergeGeometries(plain)!;
  merged.userData.shared = true;
  return merged;
}
const BASIC = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];

const wholes = new WeakMap<Model, MeshPart[]>();
/** The same body with every material in one piece, except the face. */
function wholeParts(model: Model): MeshPart[] {
  let out = wholes.get(model);
  if (out) return out;
  out = [];
  const by = new Map<string, MeshPart[]>();
  for (const p of model.parts) {
    if (Object.keys(p.morphs).length) out.push(p);
    else by.set(p.mat, [...(by.get(p.mat) ?? []), p]);
  }
  // Everything small that shines goes into one draw, whatever it is made of.
  const small = [...by].filter(([mat]) => mat in KINDS);
  if (small.length > 1) {
    const list = small.flatMap(([mat, ps]) =>
      ps.map((p) => {
        const g = p.geometry.clone();
        const n = g.getAttribute('position').count;
        g.setAttribute('kind', new Float32BufferAttribute(new Float32Array(n).fill(KINDS[mat as keyof typeof KINDS]), 1));
        if (!g.hasAttribute('uv')) g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
        return g;
      }),
    );
    out.push({ mat: 'trinkets', region: 'body', geometry: join(list, [...BASIC, 'uv', 'kind']), morphs: {} });
    for (const [mat] of small) by.delete(mat);
  }
  for (const [mat, list] of by) {
    if (list.length === 1) out.push(list[0]);
    else {
      const keep = Object.keys(list[0].geometry.attributes).filter((k) => list.every((p) => p.geometry.hasAttribute(k)));
      out.push({ mat, region: 'body', geometry: join(list.map((p) => p.geometry), keep), morphs: {} });
    }
  }
  wholes.set(model, out);
  return out;
}

/** A small body in at most five draws. Its clothes are dyed in the vertices, so it belongs to one person. */
function boiled(model: Model, look: Look): MeshPart[] {
  const way = RIGS[model.token].ways[look.outfit] ?? RIGS[model.token].ways[0];
  const out: MeshPart[] = [];
  const pick = (test: (mat: string) => boolean) => model.parts.filter((p) => test(p.mat));
  const skin = pick((m) => m === 'skin');
  if (skin.length) out.push({ mat: 'skin', region: 'body', geometry: join(skin.map((p) => p.geometry), [...BASIC, 'uv']), morphs: {} });
  for (const mat of ['eye', 'hair', 'hair2']) out.push(...pick((m) => m === mat).slice(0, 1).map((p) => ({ ...p, morphs: {} })));
  const rest = pick((m) => !['skin', 'eye', 'hair', 'hair2', 'brow', 'teeth', 'glass'].includes(m)).map((p) => {
    const g = p.geometry.clone();
    const dye = new Color(p.mat in WAY ? way[WAY[p.mat as keyof typeof WAY]] : '#ffffff');
    const from = g.getAttribute('color');
    const to = new Float32Array(from.count * 3);
    for (let i = 0; i < from.count; i++) to.set([from.getX(i) * dye.r, from.getY(i) * dye.g, from.getZ(i) * dye.b], i * 3);
    g.setAttribute('color', new Float32BufferAttribute(to, 3));
    return g;
  });
  if (rest.length) out.push({ mat: 'dyed', region: 'body', geometry: join(rest, BASIC), morphs: {} });
  return out;
}

// ---------------------------------------------------------------------------
// Colours.
// ---------------------------------------------------------------------------

const CLOTH: Record<string, Partial<Record<string, ClothSpec>>> = {
  zara: {
    main: { weave: 'leather', depth: 0.6, rough: 0.98, coat: 0.12, folds: 0 },
    second: { weave: 'satin', rough: 0.95, satin: true, folds: 0 },
    lapel: { weave: 'shearling', sheen: 0.5, folds: 0 },
    accent: { weave: 'knit', sheen: 0.2, folds: 0 },
    trousers: { weave: 'twill', sheen: 0.2, folds: 0 },
    glove: { weave: 'leather', depth: 0.5, scale: 0.7, rough: 1, coat: 0.14, folds: 0 },
  },
  ruby: {
    main: { weave: 'satin', rough: 1, satin: true, folds: 0 },
    lapel: { weave: 'velvet', sheen: 0.7, sheenTint: '#6b6470', folds: 0 },
    trousers: { weave: 'twill', sheen: 0.25, folds: 0 },
    glove: { weave: 'leather', depth: 0.35, scale: 0.62, rough: 0.9, coat: 0.2, folds: 0 },
  },
  brick: {
    main: { weave: 'herringbone', sheen: 0.3, folds: 0 },
    second: { weave: 'linen', sheen: 0.12, folds: 0 },
    lapel: { weave: 'leather', depth: 0.6, scale: 0.7, rough: 1, coat: 0.12, folds: 0 },
    accent: { weave: 'satin', rough: 1, satin: true, folds: 0, spots: { gap: 0.62, size: 0.17, color: '#f4ecda' } },
    trousers: { weave: 'twill', sheen: 0.3, folds: 0 },
  },
  vik: {
    main: { weave: 'corduroy', scale: 0.85, sheen: 0.28, folds: 0 },
    second: { weave: 'linen', depth: 0.7, folds: 0 },
    lapel: { weave: 'corduroy', scale: 0.85, sheen: 0.28, folds: 0 },
    accent: { weave: 'satin', rough: 1, folds: 0 },
    trousers: { weave: 'twill', folds: 0 },
    glove: { weave: 'leather', depth: 0.6, scale: 0.8, rough: 1.1, folds: 0 },
  },
  odile: {
    main: { weave: 'velvet', depth: 0.35, rough: 1.15, sheen: 1, sheenTint: '#6a88dc', folds: 0 },
    lapel: { weave: 'satin', rough: 1, satin: true, folds: 0 },
    trousers: { weave: 'velvet', depth: 0.35, rough: 1.15, sheen: 1, sheenTint: '#6a88dc', folds: 0 },
    glove: { weave: 'satin', rough: 1.1, sheen: 0.3, folds: 0 },
  },
  lucien: {
    main: { weave: 'twill', sheen: 0.35, folds: 0 },
    second: { weave: 'linen', depth: 0.5, scale: 0.7, folds: 0 },
    lapel: { weave: 'velvet', sheen: 0.7, folds: 0 },
    accent: { weave: 'satin', rough: 1, satin: true, folds: 0 },
    trousers: { weave: 'twill', sheen: 0.3, folds: 0 },
  },
};
const CLOTH_ANY: Record<string, ClothSpec> = {
  main: { weave: 'twill', sheen: 0.3 },
  second: { weave: 'linen' },
  lapel: { weave: 'satin' },
  accent: { weave: 'satin' },
  trim: { weave: 'satin', metal: 0.9, rough: 1.3, folds: 0 },
  trousers: { weave: 'twill' },
  glove: { weave: 'leather', depth: 0.6, coat: 0.16 },
};
const WAY = { main: 0, second: 1, lapel: 2, accent: 3, trim: 4, trousers: 5, glove: 6 } as const;

/** What a part looks like from far away: one flat colour, still to be shaded by its vertices. */
export function flatColor(token: TokenKind, look: Look, mat: string): Color {
  const rig = RIGS[token];
  const way = rig.ways[look.outfit] ?? rig.ways[0];
  if (mat in WAY) return new Color(way[WAY[mat as keyof typeof WAY]]);
  switch (mat) {
    case 'hair':
      return new Color(look.hair >= 0 ? HAIR_COLORS[look.hair] : rig.hair[0]);
    case 'hair2':
      return new Color(rig.hair[1]);
    case 'brow':
      return new Color(rig.brow);
    case 'skin':
      return new Color(look.skin >= 0 ? SKIN_TONES[look.skin] : rig.skin);
    case 'eye':
      return new Color('#2a1c16');
    default:
      return new Color('#ffffff');
  }
}

/** Zara's platinum has grown out dark; Vik's tips were bleached by the lightning. In any other colour it is the same story. */
function dyeOf(id: string, color: Color): Dye {
  if (id === 'zara') return { root: { color: color.clone().multiplyScalar(0.10).lerp(new Color('#2a1a12'), 0.5), reach: 0.42 } };
  if (id === 'vik') return { tip: { color: color.clone().lerp(new Color('#e8cfae'), 0.42), reach: 0.55 } };
  return {};
}

function materialsFor(model: Model, parts: MeshPart[], look: Look, shared: Shared): Map<string, Material> {
  const rig = RIGS[model.token];
  const way = rig.ways[look.outfit] ?? rig.ways[0];
  const out = new Map<string, Material>();
  for (const { mat } of parts) {
    if (out.has(mat)) continue;
    let m: Material;
    switch (mat) {
      case 'skin': {
        const tint = new Color('#ffffff');
        if (look.skin >= 0) {
          // The painted skin, shifted from this character's own tone to the chosen one.
          const own = new Color(rig.skin);
          const want = new Color(SKIN_TONES[look.skin]);
          tint.setRGB(want.r / own.r, want.g / own.g, want.b / own.b);
        }
        m = skinMaterial(model.maps, tint, shared);
        break;
      }
      case 'eye':
        m = eyeMaterial(model.maps.eye, shared);
        break;
      case 'hair':
      case 'hair2': {
        const own = new Color(rig.hair[mat === 'hair' ? 0 : 1]);
        let c = own;
        if (look.hair >= 0) {
          c = new Color(HAIR_COLORS[look.hair]);
          // A streak stays a streak: it keeps its own colour.
          if (mat === 'hair2') c = own;
        }
        // (hers is polished)
        m = hairMaterial(c, shared, rig.id === 'ruby' ? 1 : 0.75, mat === 'hair' ? dyeOf(rig.id, c) : {});
        break;
      }
      case 'brow':
        m = hairMaterial(new Color(rig.brow), shared, 0.2);
        break;
      case 'metal':
      case 'gem':
      case 'gloss':
      case 'pearl':
      case 'teeth':
      case 'fuzz':
        m = trinketMaterial(mat, shared);
        break;
      case 'dyed':
        m = trinketMaterial('dyed', shared);
        break;
      case 'trinkets':
        m = trinketsMaterial(new Color(way[WAY.trim]), rig.cloth?.side ?? 1, shared);
        break;
      case 'glass':
        m = glassMaterial(new Color('#7a4410'), shared);
        break;
      default: {
        const slot = WAY[mat as keyof typeof WAY];
        const color = new Color(slot !== undefined ? way[slot] : '#888888');
        const sheet = model.maps.cloth && rig.cloth ? { map: model.maps.cloth, units: rig.cloth.side / (rig.cloth.scale[mat] ?? 1), thread: new Color(way[WAY.trim]) } : undefined;
        m = clothMaterial(color, CLOTH[rig.id]?.[mat] ?? CLOTH_ANY[mat] ?? {}, shared, false, sheet);
      }
    }
    m.name = mat;
    out.set(mat, m);
  }
  return out;
}

// ---------------------------------------------------------------------------
// The control rig.
// ---------------------------------------------------------------------------

/** Face values, each 0 to 1, named after the sculpted shapes. */
export type FaceShape = 'blinkL' | 'blinkR' | 'wide' | 'squint' | 'browUpL' | 'browUpR' | 'browDown' | 'browSad' | 'smile' | 'smirk' | 'frown' | 'open' | 'pucker' | 'grin' | 'pupil';

/** What the actor hands over each frame, on top of the control bones. */
export interface Pose {
  /** What each hand is doing (see hands.ts). */
  handL: Shape;
  handR: Shape;
  breath: number;
  face: Record<FaceShape, number>;
}

export const newPose = (): Pose => ({
  handL: [...SHAPES.rest],
  handR: [...SHAPES.rest],
  breath: 0,
  face: { blinkL: 0, blinkR: 0, wide: 0, squint: 0, browUpL: 0, browUpR: 0, browDown: 0, browSad: 0, smile: 0, smirk: 0, frown: 0, open: 0, pucker: 0, grin: 0, pupil: 0 },
});

const SPLAY = 0.16;
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
const THUMB = [0.34, 0.6, 0.8];
const CURL = [0.72, 1.12, 0.72];
/** How far each finger goes when they spread, and the axes for that and for the thumb's swing (bind pose, palm down). */
const FAN = [1, 0.2, -0.45, -1.1];
const UP = new Vector3(0, 1, 0);
const ALONG = new Vector3(0, 0, 1);

export function buildControl(token: TokenKind): Rig {
  const d = RIGS[token];
  const J = (k: string) => new Vector3(...d.joints[k]);
  const bones = {} as Record<BoneName, Object3D>;
  const bone = (name: BoneName, parent: Object3D | null, at: Vector3, from: Vector3) => {
    const b = new Object3D();
    b.name = name;
    b.position.copy(at).sub(from);
    parent?.add(b);
    bones[name] = b;
    return b;
  };
  const O = new Vector3();
  const root = bone('root', null, O, O);
  const hips = bone('hips', root, J('pelvis'), O);
  const spine = bone('spine', hips, J('spine_01'), J('pelvis'));
  const chest = bone('chest', spine, J('spine_03'), J('spine_01'));
  const neck = bone('neck', chest, J('neck_01'), J('spine_03'));
  const head = bone('head', neck, J('head'), J('neck_01'));
  const mouth = new Vector3(...d.mouth);
  for (const n of ['mouth', 'smile', 'teeth', 'jaw'] as const) bone(n, head, mouth, J('head'));
  for (const [s, k] of [
    ['L', 'l'],
    ['R', 'r'],
  ] as const) {
    const c = new Vector3(...d.eyes[k].c);
    const eye = bone(`eye${s}`, head, c, J('head'));
    bone(`pupil${s}`, eye, O, O);
    bone(`lid${s}`, head, c, J('head'));
    bone(`brow${s}`, head, c.clone().add(new Vector3(0, 1.4, 0)), J('head'));
    const a = d.arms[k];
    const sh = bone(`shoulder${s}`, chest, J(`upperarm_${k}`), J('spine_03'));
    const arm = bone(`arm${s}`, sh, O, O);
    const fore = bone(`fore${s}`, arm, new Vector3(0, -a.l1, 0), O);
    bone(`hand${s}`, fore, new Vector3(0, -a.l2, 0), O);
    // Thighs hinge inside a splayed socket, so "rotation.x = 90°" still means sitting.
    const socket = new Object3D();
    socket.position.copy(J(`thigh_${k}`)).sub(J('pelvis'));
    socket.rotation.y = s === 'R' ? -SPLAY : SPLAY;
    hips.add(socket);
    const thigh = bone(`thigh${s}`, socket, O, O);
    thigh.rotation.x = Math.PI / 2;
    const shin = bone(`shin${s}`, thigh, new Vector3(0, -J(`thigh_${k}`).distanceTo(J(`calf_${k}`)), 0), O);
    shin.rotation.x = -Math.PI / 2;
  }
  // Loose things swing on springs.
  const springs: Record<string, Object3D> = {};
  const jiggles = Object.entries(d.springs).map(([name, s]) => {
    const p = new Object3D();
    p.name = name;
    const parentAt = s.parent === 'head' ? J('head') : new Vector3(...d.springs[s.parent].p);
    p.position.set(...s.p).sub(parentAt);
    (s.parent === 'head' ? head : springs[s.parent]).add(p);
    springs[name] = p;
    return makeJiggle(p, s.gain, s.k, s.c, s.limit);
  });

  return {
    root,
    bones,
    jiggles,
    springs,
    l1: { L: d.arms.l.l1, R: d.arms.r.l1 },
    l2: { L: d.arms.l.l2, R: d.arms.r.l2 },
    hips: J('pelvis'),
    headAt: J('head'),
    mouthAt: mouth,
    grown: d.grown ?? 1,
    shoulderAt: J('upperarm_l'),
    props: {},
    materials: [],
    firstPersonHidden: [],
    pose: newPose(),
    drive: null,
    fade: () => {},
    dispose: () => {},
  };
}

// ---------------------------------------------------------------------------
// The visible body.
// ---------------------------------------------------------------------------

const mA = new Matrix4();
const mB = new Matrix4();
const mT = new Matrix4();
const q = new Quaternion();
const q2 = new Quaternion();
const vA = new Vector3();
const vB = new Vector3();
const scaleV = new Vector3();

function mix(out: Matrix4, a: Matrix4, b: Matrix4, t: number) {
  const o = out.elements;
  for (let i = 0; i < 16; i++) o[i] = a.elements[i] * (1 - t) + b.elements[i] * t;
  return out;
}

/** out = m · (turn by `rot` about the point `at`). */
function turnAt(out: Matrix4, m: Matrix4, at: Vector3, rot: Quaternion) {
  mT.makeRotationFromQuaternion(rot);
  vA.copy(at).applyQuaternion(rot);
  mT.setPosition(at.x - vA.x, at.y - vA.y, at.z - vA.z);
  return out.multiplyMatrices(m, mT);
}

/** The part of a rotation that turns about `axis` (radians). */
function twistOf(r: Quaternion, axis: Vector3): number {
  const p = r.x * axis.x + r.y * axis.y + r.z * axis.z;
  const a = 2 * Math.atan2(p, r.w);
  return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a;
}

/** `whole`: nobody will ever look out of this body. `boiled`: it is small and far away. */
export type Cut = 'regions' | 'whole' | 'boiled';

/** The cheapest cut for somebody we only ever see from outside. A few things can only be taken off a body in regions. */
export const outside = (token: TokenKind, look: Look): Cut => (look.head || (token === 'gear' && look.eyewear !== 'own') ? 'regions' : 'whole');

/** Dresses a control rig in its sculpted body. Call it once, when the model has loaded. */
export function attachBody(rig: Rig, model: Model, look: Look = DEFAULT_LOOK, cut: Cut = 'regions') {
  const parts = cut === 'whole' ? wholeParts(model) : cut === 'boiled' ? boiled(model, look) : model.parts;
  const d = RIGS[model.token];
  const b = rig.bones;
  const shared = newShared();
  const J = Object.fromEntries(Object.entries(d.joints).map(([k, v]) => [k, new Vector3(...v)])) as Record<string, Vector3>;

  // Bind matrices of the control bones, inverted.
  const bind = new Map<Object3D, Matrix4>();
  const place = (o: Object3D, at: Vector3, r?: number[]) => {
    const m = new Matrix4();
    if (r) m.set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1);
    bind.set(o, m.setPosition(at).invert());
  };
  place(b.hips, J.pelvis);
  place(b.spine, J.spine_01);
  place(b.chest, J.spine_03);
  place(b.neck, J.neck_01);
  place(b.head, J.head);
  for (const [s, k] of [
    ['L', 'l'],
    ['R', 'r'],
  ] as const) {
    const a = d.arms[k];
    place(b[`eye${s}`], new Vector3(...d.eyes[k].c));
    place(b[`shoulder${s}`], J[`upperarm_${k}`]);
    place(b[`arm${s}`], J[`upperarm_${k}`], d.control[`arm${s}`]);
    place(b[`fore${s}`], new Vector3(...a.elbow), d.control[`fore${s}`]);
    place(b[`hand${s}`], new Vector3(...a.wrist), d.control[`hand${s}`]);
    place(b[`thigh${s}`], J[`thigh_${k}`], d.control[`thigh${s}`]);
    // The shin control hangs straight down at rest; the sculpted shin's tuck is in the bind pose.
    const turn = s === 'R' ? -SPLAY : SPLAY;
    const c = Math.cos(turn);
    const n = Math.sin(turn);
    place(b[`shin${s}`], J[`calf_${k}`], [c, 0, n, 0, 1, 0, -n, 0, c]);
  }
  for (const [name, o] of Object.entries(rig.springs)) place(o, new Vector3(...d.springs[name].p));

  // The skeleton: a flat list of bones whose world matrices are written by hand.
  const byName = new Map<string, Bone>();
  const list = model.joints.map((name) => {
    const x = new Bone();
    x.name = name;
    x.matrixAutoUpdate = false;
    x.matrixWorldAutoUpdate = false;
    byName.set(name, x);
    return x;
  });
  const skeleton = new Skeleton(list, model.inverses);
  // Stored positions are packed; the inverse bind matrices unpack them.
  mA.makeTranslation(J[model.joints[0]]).multiply(model.inverses[0]);
  shared.uUnpack.value.set(mA.elements[12], mA.elements[13], mA.elements[14], mA.elements[0]);

  shared.uHip.value.set(0, J.pelvis.y + 2.2, J.pelvis.z - 4.5, Math.abs(J.calf_l.z - J.thigh_l.z) * 0.44);
  shared.uHead.value.set(J.head.x, J.head.y, J.head.z - 0.9, J.head.y - 3.2);
  for (const [u, e] of [[shared.uEyeL, d.eyes.l], [shared.uEyeR, d.eyes.r]] as const) u.value.set(...e.c, e.r);
  shared.uHead2.value.set(J.eye_l.y - J.head.y - 0.3, J.eye_l.z - J.head.z, Math.abs(J.eye_l.x) * 2);

  let mats = materialsFor(model, parts, look, shared);
  const discard = (list: Iterable<Material>) => {
    for (const m of list) m.dispose();
  };
  const body = new Group();
  body.name = 'body';
  const faces: { influences: number[]; index: Record<string, number> }[] = [];
  const groups: Record<MeshPart['region'], SkinnedMesh[]> = { head: [], body: [], arm: [] };
  const sphere = new Sphere(new Vector3(0, 38, -6), 60);
  for (const p of parts) {
    const m = new SkinnedMesh(p.geometry, mats.get(p.mat));
    m.name = `${p.mat}@${p.region}`;
    m.bind(skeleton, new Matrix4());
    m.boundingSphere = sphere;
    // Glittering little things don't need shadows of their own.
    m.castShadow = model.detail === 'full' && p.region !== 'head' && ['main','skin','glove'].includes(p.mat);
    m.userData.casts = m.castShadow;
    m.receiveShadow = !/^(hair|brow|eye)/.test(p.mat); // locks lie so close together that they would speckle each other
    if (Object.keys(p.morphs).length) {
      m.morphTargetDictionary = p.morphs;
      m.morphTargetInfluences = new Array(Object.keys(p.morphs).length).fill(0);
      faces.push({ influences: m.morphTargetInfluences, index: p.morphs });
    }
    body.add(m);
    groups[p.region].push(m);
  }
  rig.root.add(body);

  // Finger joints: position, axis, bones.
  const hands = (['L', 'R'] as const).map((s) => {
    const k: 'l' | 'r' = s === 'L' ? 'l' : 'r';
    const joints = (f: 'thumb' | (typeof FINGERS)[number]) => [1, 2, 3].map((i) => ({ bone: byName.get(`${f}_0${i}_${k}`), at: J[`${f}_0${i}_${k}`], axis: new Vector3(...d.fingers[k][f][i - 1]) }));
    return { s, k, fingers: FINGERS.map(joints), thumb: joints('thumb'), foreAxis: new Vector3(...d.arms[k].wrist).sub(new Vector3(...d.arms[k].elbow)).normalize(), armAxis: new Vector3(...d.arms[k].elbow).sub(J[`upperarm_${k}`]).normalize() };
  });
  const delta = new Map<Object3D, Matrix4>([...bind.keys()].map((o) => [o, new Matrix4()]));
  const set = (name: string, m: Matrix4) => {
    const x = byName.get(name);
    if (x) x.matrixWorld.multiplyMatrices(m, mT.makeTranslation(J[name]));
  };
  const D = (o: Object3D) => delta.get(o)!;
  const work = new Matrix4();
  const chain = new Matrix4();

  const teeth = groups.head.filter((m) => m.name.startsWith('teeth@'));
  rig.drive = () => {
    const { pose } = rig;
    // Breathing: the ribs swell a little and the shoulders ride up.
    rig.root.updateWorldMatrix(true, true);
    for (const [o, inv] of bind) D(o).multiplyMatrices(o.matrixWorld, inv);
    const hips = D(b.hips);
    const spine = D(b.spine);
    const chest = D(b.chest);
    set('pelvis', hips);
    set('spine_01', mix(work, hips, spine, 0.6));
    set('spine_02', mix(work, spine, chest, 0.45));
    const puff = 1 + pose.breath * 0.012;
    scaleV.set(puff, 1, 1 + pose.breath * 0.026);
    mB.makeScale(scaleV.x, scaleV.y, scaleV.z).setPosition(0, 0, J.spine_03.z * (1 - scaleV.z));
    work.multiplyMatrices(chest, mB);
    set('spine_03', work);
    set('neck_01', mix(work, chest, D(b.neck), 0.75));
    set('head', D(b.head));
    set('eye_l', D(b.eyeL));
    set('eye_r', D(b.eyeR));
    for (const [name, o] of Object.entries(rig.springs)) set(name, D(o));
    for (const h of hands) {
      const { s, k } = h;
      const arm = D(b[`arm${s}`]);
      const fore = D(b[`fore${s}`]);
      const hand = D(b[`hand${s}`]);
      // The collarbone turns to meet wherever the shoulder has been lifted to.
      const clav = J[`clavicle_${k}`];
      const at = J[`upperarm_${k}`];
      vA.setFromMatrixPosition(b[`shoulder${s}`].matrixWorld).applyMatrix4(mB.copy(b.chest.matrixWorld).invert()).add(J.spine_03);
      vB.copy(at).sub(clav).normalize();
      vA.sub(clav).normalize();
      q.setFromUnitVectors(vB, vA);
      set(`clavicle_${k}`, turnAt(work, chest, clav, q));
      // The top of the sleeve takes only part of the arm's roll.
      q.setFromRotationMatrix(mA.copy(chest).invert().multiply(arm));
      const roll = twistOf(q, h.armAxis);
      q2.setFromAxisAngle(h.armAxis, -roll * 0.6);
      set(`armtw_${k}`, turnAt(work, arm, at, q2));
      set(`upperarm_${k}`, arm);
      set(`lowerarm_${k}`, fore);
      // The wrist's roll is spread along the forearm.
      q.setFromRotationMatrix(mA.copy(fore).invert().multiply(hand));
      const twist = twistOf(q, h.foreAxis);
      const elbow = vB.set(...d.arms[k].elbow);
      set(`foretw1_${k}`, turnAt(work, fore, elbow, q2.setFromAxisAngle(h.foreAxis, twist * 0.45)));
      set(`foretw2_${k}`, turnAt(work, fore, elbow, q2.setFromAxisAngle(h.foreAxis, twist * 0.88)));
      set(`hand_${k}`, hand);
      // The sculpted hand is already a little curled: shapes are measured from straight.
      const shape = s === 'R' ? pose.handR : pose.handL;
      const way = s === 'R' ? 1 : -1;
      h.fingers.forEach((f, i) => {
        chain.copy(hand);
        const g = shape[i + 1] - 0.35;
        f.forEach((j, n) => {
          q2.setFromAxisAngle(j.axis, g * CURL[n]);
          if (n === 0) q2.premultiply(q.setFromAxisAngle(UP, shape[5] * FAN[i] * way));
          turnAt(work, chain, j.at, q2);
          chain.copy(work);
          j.bone?.matrixWorld.multiplyMatrices(chain, mT.makeTranslation(j.at));
        });
      });
      chain.copy(hand);
      h.thumb.forEach((j, n) => {
        q2.setFromAxisAngle(j.axis, (shape[0] - 0.35) * THUMB[n]);
        if (n === 0) q2.premultiply(q.setFromAxisAngle(ALONG, shape[6] * way));
        turnAt(work, chain, j.at, q2);
        chain.copy(work);
        j.bone?.matrixWorld.multiplyMatrices(chain, mT.makeTranslation(j.at));
      });
      const thigh = D(b[`thigh${s}`]);
      const shin = D(b[`shin${s}`]);
      set(`thigh_${k}`, thigh);
      set(`calf_${k}`, shin);
      set(`foot_${k}`, shin);
      set(`ball_${k}`, shin);
    }
    for (const f of faces) for (const name in f.index) f.influences[f.index[name]] = pose.face[name as FaceShape] ?? 0;
    shared.uShut.value.set(pose.face.blinkL, pose.face.blinkR);
    const f = pose.face;
    const parted = f.open > 0.03 || f.grin > 0.05 || f.wide > 0.4;
    for (const m of teeth) m.visible = parted && !rig.firstPerson;
    if (rig.lens) for (const x of list) x.matrixWorld.premultiply(rig.lens);
  };

  rig.model = {
    shared,
    groups,
    body,
    // New colours on the same body: only the materials change.
    restyle: (next) => {
      const old = mats;
      mats = materialsFor(model, parts, next, shared);
      for (const m of body.children as SkinnedMesh[]) m.material = mats.get(m.name.split('@')[0])!;
      rig.materials = [...mats.values()];
      discard(old.values());
    },
  };
  rig.materials = [...mats.values()];
  const own = rig.firstPersonHidden;
  rig.firstPersonHidden = [...own, ...groups.head, ...groups.body];
  const props = Object.values(rig.props);
  const shown = new Map<Object3D, number>(props.map((p) => [p, p.scale.x]));
  rig.fade = (o) => {
    shared.uFade.value = o;
    body.visible = o > 0.02;
    // Hand props have ordinary materials: they shrink away instead of dissolving.
    for (const p of props) p.scale.setScalar(shown.get(p)! * Math.max(0.001, Math.min(1, o * 1.6 - 0.6)));
  };
  rig.dispose = () => {
    body.removeFromParent();
    rig.firstPersonHidden = own;
    skeleton.dispose();
    discard(mats.values());
    if (cut === 'boiled') for (const p of parts) if (p.mat === 'dyed' || p.mat === 'skin') p.geometry.dispose();
  };
}
