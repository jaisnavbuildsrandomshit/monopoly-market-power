import { readdir, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import rigs from '../src/assets/characters/rigs.json';

// The six bodies as they lie in the repository: what the game expects of them (three/characters/model.ts), and what they may weigh
// (docs/superpowers/specs/2026-12-25-people-art-bible.md).

const FOLDER = 'src/assets/characters/';
const SHAPES = ['blinkL', 'blinkR', 'browDown', 'browSad', 'browUpL', 'browUpR', 'frown', 'grin', 'open', 'pucker', 'smile', 'smirk', 'squint', 'wide'];
const KNOWN = ['main', 'second', 'lapel', 'accent', 'trim', 'trousers', 'glove', 'skin', 'eye', 'hair', 'hair2', 'brow', 'fuzz', 'teeth', 'metal', 'gem', 'gloss', 'pearl', 'glass'];
/** Everything small that shines is joined into one draw. */
const SMALL = ['metal', 'gem', 'gloss', 'pearl', 'trim'];
const LIMIT = { '': { triangles: 95_000, bytes: 2_600_000 }, '.lite': { triangles: 32_000, bytes: 900_000 }, '.mini': { triangles: 7_000, bytes: 170_000 } };

interface Gltf {
  accessors: { count: number }[];
  meshes: { name: string; extras?: { targetNames?: string[] }; primitives: { indices: number }[] }[];
  nodes: { name: string }[];
  skins: { joints: number[] }[];
}

/** The part of a .glb that says what is in it. */
async function read(name: string): Promise<{ gltf: Gltf; bytes: number }> {
  const file = await readFile(FOLDER + name);
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  return { gltf: JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + view.getUint32(12, true)))), bytes: file.byteLength };
}

const files = await readdir(FOLDER);
const size = async (name: string) => (files.includes(name) ? (await readFile(FOLDER + name)).byteLength : 0);

describe.each(Object.values(rigs).map((r) => [r.id, r] as const))('%s', (id, rig) => {
  it.each(Object.entries(LIMIT))('keeps to the budget of the detail level "%s"', async (level, most) => {
    const { gltf, bytes } = await read(`${id}${level}.glb`);
    const triangles = gltf.meshes.reduce((sum, m) => sum + gltf.accessors[m.primitives[0].indices].count / 3, 0);
    expect(triangles).toBeLessThanOrEqual(most.triangles);
    expect(triangles).toBeGreaterThan(most.triangles / 3);
    const pictures = level === '.mini' ? 0 : (await size(`${id}_color.webp`)) + (await size(`${id}_normal.webp`)) + (await size(`${id}_eye.webp`)) + (await size(`${id}_cloth${level}.webp`));
    expect(bytes + pictures).toBeLessThanOrEqual(most.bytes);
  });

  it('has every face shape, joint, spring and material the game asks for, at every level', async () => {
    for (const level of Object.keys(LIMIT)) {
      const { gltf } = await read(`${id}${level}.glb`);
      const face = gltf.meshes.find((m) => m.name === 'skin@head')!;
      expect([...face.extras!.targetNames!].sort(), level).toEqual(SHAPES);
      const joints = gltf.skins[0].joints.map((k) => gltf.nodes[k].name);
      expect(joints).toEqual(expect.arrayContaining([...Object.keys(rig.springs), 'head', 'hand_l', 'hand_r', 'eye_l', 'eye_r', 'pinky_03_l', 'pinky_03_r']));
      for (const j of joints) expect(rig.joints, `${level} ${j}`).toHaveProperty(j);
      for (const m of gltf.meshes) {
        const [mat, region] = m.name.split('@');
        expect(KNOWN, m.name).toContain(mat);
        expect(['head', 'body', 'arm'], m.name).toContain(region);
      }
    }
  });

  it('needs no more draws than the people it replaces', async () => {
    const { gltf } = await read(`${id}.glb`);
    const mats = new Set(gltf.meshes.map((m) => m.name.split('@')[0]).map((m) => (SMALL.includes(m) ? 'small' : m)));
    // The face is drawn apart from the rest of the skin, because it moves.
    expect(mats.size + 1).toBeLessThanOrEqual({ zara: 15, ruby: 13, brick: 13, vik: 16, odile: 13, lucien: 16 }[id as 'zara']);
  });

  it('comes in four colourways of seven colours', () => {
    expect(rig.ways).toHaveLength(4);
    for (const way of rig.ways) {
      expect(way).toHaveLength(7);
      for (const colour of way) expect(colour).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
