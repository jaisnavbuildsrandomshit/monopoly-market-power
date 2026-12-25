// flips.mjs files…: triangles of the face that look the other way than their own points
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = await import(req.resolve('meshoptimizer')); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const rigs = Object.values(JSON.parse(readFileSync('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/game/src/assets/characters/rigs.json')));
for (const file of process.argv.slice(2)) {
  const id = file.split('/').pop().split('.')[0], rig = rigs.find(r => r.id === id);
  const d = await io.read(file), sk = d.getRoot().listSkins()[0];
  const m = d.getRoot().listMeshes().find(m => m.getName() === 'skin@head').listPrimitives()[0];
  const M = sk.getInverseBindMatrices().getElement(0, []), J = rig.joints[sk.listJoints()[0].getName()];
  const P = m.getAttribute('POSITION'), N = m.getAttribute('NORMAL'), I = m.getIndices();
  const un = (p) => p.map((x, i) => x * M[0] + M[12 + i] + J[i]);
  let bad = 0; const list = [];
  for (let t = 0; t < I.getCount(); t += 3) {
    const ids = [0, 1, 2].map(k => I.getScalar(t + k)), [a, b, c] = ids.map(i => un(P.getElement(i, [])));
    const u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n);
    const s = [0, 0, 0]; for (const i of ids) N.getElement(i, []).forEach((x, k) => (s[k] += x));
    const dot = (n[0] * s[0] + n[1] * s[1] + n[2] * s[2]) / Math.max(1e-12, L * Math.hypot(...s));
    if (dot < 0.2 && L > 1e-5) { bad++; const at = [0, 1, 2].map(k => ((a[k] + b[k] + c[k]) / 3).toFixed(2)); if (Math.abs(at[0]) < 2.5 && +at[2] < rig.mouth[2] + 0.8) list.push(`${at.join(',')} dot ${dot.toFixed(2)} area ${(L / 2).toFixed(4)}`); }
  }
  console.log(id, 'bad', bad, 'in front', list.length, '\n  ' + list.slice(0, 14).join('\n  '));
}
