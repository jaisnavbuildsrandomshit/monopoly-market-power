import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = await import(req.resolve('meshoptimizer')); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [,, file, id] = process.argv;
const rigs = JSON.parse(readFileSync('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/game/src/assets/characters/rigs.json'));
const rig = Object.values(rigs).find(r => r.id === id);
const d = await io.read(file);
const m = d.getRoot().listMeshes().find(m => m.getName() === 'skin@head').listPrimitives()[0];
const inv = d.getRoot().listSkins()[0].getInverseBindMatrices(); const M = inv.getElement(0, []);
const J = rig.joints[d.getRoot().listSkins()[0].listJoints()[0].getName()];
const P = m.getAttribute('POSITION'), C = m.getAttribute('COLOR_0'), N = m.getAttribute('NORMAL');
const un = (p) => p.map((x, i) => x * M[0] + M[12 + i] + J[i]);
const out = [];
for (let i = 0; i < P.getCount(); i++) { const p = un(P.getElement(i, [])); if (Math.abs(p[0]) < 0.22 && p[1] > rig.mouth[1] + 0.2 && p[1] < rig.mouth[1] + 1.9 && p[2] < rig.mouth[2] + 0.6) out.push([...p, C.getElement(i, [])[0], ...N.getElement(i, [])]); }
out.sort((a, b) => a[1] - b[1]);
console.log(rig.mouth, out.length); for (const o of out) console.log(o.map(x => x.toFixed(3)).join('  '));
