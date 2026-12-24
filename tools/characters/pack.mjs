// Copies the exported characters into the work folder for detail.mjs, compressed but complete, and their two
// textures into the game: node pack.mjs [names…]
//   <name>_color.webp   the painted skin      <name>_eye.webp   the eye
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const work = join(here, '.cache', 'export');
const source = join(here, '.cache', 'source');
const out = join(here, '..', '..', 'game', 'src', 'assets', 'characters');
for (const d of [source, out]) mkdirSync(d, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(work).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const kb = (f) => Math.round(statSync(f).size / 1024);
for (const name of names) {
  const doc = await io.read(join(work, `${name}.glb`));
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8, quantizationVolume: 'scene' }));
  await io.write(join(source, `${name}.glb`), doc);
  // Flat colour and pen lines: hard edges matter more than fine tones.
  await Promise.all([['color', 86], ['eye', 90]].map(([k, quality]) => sharp(join(work, `${name}_${k}.png`)).webp({ quality, effort: 5, smartSubsample: true }).toFile(join(out, `${name}_${k}.webp`))));
  console.log(`${name}: ${kb(join(source, `${name}.glb`))} KB before slimming; textures ${['color', 'eye'].map((k) => kb(join(out, `${name}_${k}.webp`))).join(' + ')} KB`);
}
