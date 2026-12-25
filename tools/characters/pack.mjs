// Copies the exported characters into the work folder for detail.mjs, compressed but complete, and their
// textures into the game: node pack.mjs [names…]
//   <name>_cloth.webp, <name>_cloth.lite.webp   the clothes' fine shape (x, y) and shade
//   <name>_color.webp   skin   <name>_normal.webp   its relief (x, y) and roughness   <name>_eye.webp   the eye
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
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
  const made = await Promise.all([['color', 88, 1536], ['normal', 84, 1024], ['eye', 90, 384]].map(async ([k, quality, size]) => {
    const f = join(out, `${name}_${k}.webp`);
    await sharp(join(work, `${name}_${k}.png`)).resize(size, size, { kernel: 'lanczos3' }).webp({ quality, effort: 5, smartSubsample: true }).toFile(f);
    return kb(f);
  }));
  // The clothes' own picture: fine shape and shade, for the detailed body and, smaller, for the light one.
  const sheet = join(work, `${name}_cloth.png`);
  if (existsSync(sheet)) for (const [end, size, quality] of [['', 2048, 84], ['.lite', 1024, 80]]) {
    const f = join(out, `${name}_cloth${end}.webp`);
    await sharp(sheet).resize(size, size, { kernel: 'lanczos3' }).webp({ quality, effort: 5, smartSubsample: true }).toFile(f);
    made.push(kb(f));
  }
  console.log(`${name}: ${kb(join(source, `${name}.glb`))} KB before slimming; textures ${made.join(' + ')} KB`);
}
