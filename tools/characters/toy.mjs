// Packs a toy made of blocks (toy.py) into the game: node toy.mjs [names]
// It is light enough to be its own small version, so all three detail levels are the same body, and its skin is one flat colour.
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', '..', 'game', 'src', 'assets', 'characters');
mkdirSync(out, { recursive: true });
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const rigs = Object.values(JSON.parse(readFileSync(join(out, 'rigs.json'))));
for (const name of process.argv[2] ? process.argv.slice(2) : rigs.map((r) => r.id)) {
  const doc = await io.read(join(here, '.cache', 'export', `toy_${name}.glb`));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8, quantizationVolume: 'scene' }));
  const full = join(out, `${name}.glb`);
  await io.write(full, doc);
  for (const level of ['lite', 'mini']) copyFileSync(full, join(out, `${name}.${level}.glb`));
  await sharp({ create: { width: 8, height: 8, channels: 3, background: rigs.find((r) => r.id === name).skin } }).webp({ lossless: true }).toFile(join(out, `${name}_color.webp`));
  // Pictures of the sculpted body: they would lie on the blocks as stains.
  for (const old of ['normal', 'cloth', 'cloth.lite']) rmSync(join(out, `${name}_${old}.webp`), { force: true });
  console.log(name, statSync(full).size, 'bytes');
}
