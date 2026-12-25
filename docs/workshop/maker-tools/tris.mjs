import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = await import(req.resolve('meshoptimizer')); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const d = await io.read(f); let s = 0; const l = [];
  for (const m of d.getRoot().listMeshes()) { const n = m.listPrimitives()[0].getIndices().getCount() / 3; s += n; l.push(`${m.getName()} ${n}`); }
  console.log(f.split('/').pop(), s, readFileSync(f).length, '\n  ', l.join(', '));
}
