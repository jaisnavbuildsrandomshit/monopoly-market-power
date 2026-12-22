// Compresses exported characters into the game: node pack.mjs [names…]
//   <name>.glb        full detail (quantised, meshopt)
//   <name>.lite.glb   about a third of the triangles, for phones and low settings
//   <name>.mini.glb   a few percent, for the little figure on the board
//   <name>_*.webp     skin colour, normal and roughness, and the eye
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, simplifyPrimitive, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const work = join(here, '.cache', 'export');
const out = join(here, '..', '..', 'game', 'src', 'assets', 'characters');
mkdirSync(out, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(work).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const kb = (f) => Math.round(statSync(f).size / 1024);
const press = () => meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeWeight: 8, quantizationVolume: 'scene' });
const triangles = (doc) => doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + p.getIndices().getCount() / 3, 0), 0);

for (const name of names) {
  const src = join(work, `${name}.glb`);
  const full = await io.read(src);
  full.setLogger(new Logger(Logger.Verbosity.ERROR));
  const before = triangles(full);
  await full.transform(press());
  await io.write(join(out, `${name}.glb`), full);

  // Smaller versions: faces keep their shape; hair, cloth and jewellery give up most of theirs.
  const small = async (kind, ratio, error) => {
    const doc = await io.read(src);
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    for (const mesh of doc.getRoot().listMeshes()) {
      const n = mesh.getName();
      const k = /^(skin|eye|teeth)@head/.test(n) ? 'face' : /^(skin|eye|teeth)@/.test(n) ? 'skin' : n.startsWith('fur@') ? 'fur' : n.startsWith('fuzz@') ? 'fuzz' : 'rest';
      // Lashes and brows are tiny blades: thinned out they turn into stray dashes.
      if (ratio[k] === 1) continue;
      for (const p of mesh.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: ratio[k], error: error * (k === 'rest' ? 6 : 1), lockBorder: kind === 'lite' });
    }
    await doc.transform(weld(), press());
    await io.write(join(out, `${name}.${kind}.glb`), doc);
    return `${kind} ${triangles(doc)} triangles, ${kb(join(out, `${name}.${kind}.glb`))} KB`;
  };
  const made = [
    await small('lite', { face: 0.5, skin: 0.5, fur: 0.5, fuzz: 1, rest: 0.28 }, 0.002), // phones and low settings
    await small('mini', { face: 0.14, skin: 0.07, fur: 0.1, fuzz: 0.12, rest: 0.05 }, 0.02), // the figure on the board
  ];

  await Promise.all(
    [
      ['color', 88],
      ['normal', 90],
      ['rough', 80],
      ['eye', 90],
    ].map(([k, quality]) => sharp(join(work, `${name}_${k}.png`)).webp({ quality, effort: 5 }).toFile(join(out, `${name}_${k}.webp`))),
  );
  console.log(`${name}: ${before} triangles, ${kb(join(out, `${name}.glb`))} KB; ${made.join('; ')}; textures ${['color', 'normal', 'rough', 'eye'].map((k) => kb(join(out, `${name}_${k}.webp`))).join(' + ')} KB`);
}
const strand = join(here, '.cache', 'strand');
for (const k of ['color', 'normal']) if (existsSync(`${strand}_${k}.png`)) await sharp(`${strand}_${k}.png`).webp({ quality: 90 }).toFile(join(out, `strand_${k}.webp`));
