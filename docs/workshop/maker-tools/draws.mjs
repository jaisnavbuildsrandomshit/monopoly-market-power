// draws.mjs files…: triangles, bytes, meshes and materials (= draws after the game joins by material) of each file
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = await import(req.resolve('meshoptimizer')); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const d = await io.read(f); let s = 0; const mats = new Set(), names = new Set();
  for (const m of d.getRoot().listMeshes()) { s += m.listPrimitives()[0].getIndices().getCount() / 3; names.add(m.getName()); mats.add(m.getName().split('@')[0]); }
  console.log(f.split('/').pop().padEnd(18), String(s).padStart(7), 'tris', (readFileSync(f).length / 1e6).toFixed(2), 'MB', names.size, 'meshes', mats.size, 'mats:', [...mats].join(' '));
}
