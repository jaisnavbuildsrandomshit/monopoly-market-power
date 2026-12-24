// The players' chair: Poly Haven's buttoned leather chair (CC0), thinned out and packed for the game.
//   node chair.mjs      writes game/src/assets/bar/chair.glb, chair.d.webp and chair.n.webp (normal x, y and roughness)
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const need = createRequire(join(here, '../characters/package.json'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { dedup, flatten, join: merge, meshopt, prune, simplify, weld } = need('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = need('meshoptimizer');
const sharp = need('sharp');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const src = join(here, '.cache/models/dining_chair_02'), out = join(here, '../../game/src/assets/bar');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(join(src, readdirSync(src).find((f) => f.endsWith('.gltf'))));
const root = doc.getRoot();
const tex = Object.fromEntries(root.listTextures().map((t) => [t.getURI() || t.getName(), t]));
const pick = (re) => Buffer.from(Object.entries(tex).find(([k]) => re.test(k))[1].getImage());
const N = 1024;
await sharp(pick(/diff/i)).resize(N, N).webp({ quality: 80, effort: 5 }).toFile(join(out, 'chair.d.webp'));
const raw = (b) => sharp(b).resize(N, N).removeAlpha().raw().toBuffer();
const [nor, arm] = await Promise.all([raw(pick(/nor/i)), raw(pick(/arm|rough/i))]);
const px = Buffer.alloc(N * N * 3);
for (let i = 0; i < N * N; i++) { px[i * 3] = nor[i * 3]; px[i * 3 + 1] = nor[i * 3 + 1]; px[i * 3 + 2] = arm[i * 3 + 1]; }
await sharp(px, { raw: { width: N, height: N, channels: 3 } }).webp({ quality: 82, effort: 5 }).toFile(join(out, 'chair.n.webp'));
for (const m of root.listMaterials()) for (const p of ['BaseColorTexture', 'NormalTexture', 'MetallicRoughnessTexture', 'OcclusionTexture', 'EmissiveTexture']) m[`set${p}`](null);
await doc.transform(flatten(), dedup(), merge(), weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.26, error: 0.004 }), prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(join(out, 'chair.glb'), doc);
console.log(root.listMeshes().map((m) => m.listPrimitives().map((p) => p.getIndices().getCount() / 3)), ['chair.glb', 'chair.d.webp', 'chair.n.webp'].map((f) => Math.round(statSync(join(out, f)).size / 1024) + ' KB'));
