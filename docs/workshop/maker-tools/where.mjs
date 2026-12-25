// where.mjs file id x0 x1 y0 y1 z0 z1 : which meshes have points in this box (game units)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = await import(req.resolve('meshoptimizer')); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [,, file, id, ...b] = process.argv; const B = b.map(Number);
const rig = Object.values(JSON.parse(readFileSync('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/game/src/assets/characters/rigs.json'))).find(r => r.id === id);
const d = await io.read(file), sk = d.getRoot().listSkins()[0], M = sk.getInverseBindMatrices().getElement(0, []), J = rig.joints[sk.listJoints()[0].getName()];
console.log('mouth', rig.mouth);
for (const m of d.getRoot().listMeshes()) { const P = m.listPrimitives()[0].getAttribute('POSITION'); let n = 0, ex = null; const v = [];
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); const p = v.map((x, k) => x * M[0] + M[12 + k] + J[k]); if (p[0] > B[0] && p[0] < B[1] && p[1] > B[2] && p[1] < B[3] && p[2] > B[4] && p[2] < B[5]) { n++; ex ??= p.map(x => x.toFixed(2)); } }
  if (n) console.log(m.getName(), n, ex.join(' ')); }
