// uvs.mjs files…: triangles whose place on the sheet is far bigger than the triangle itself (they were joined across a seam)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire('/tmp/claude-0/s/224672341339/scratchpad/wt/maker/tools/characters/x.js');
const { NodeIO } = await import(req.resolve('@gltf-transform/core')); const { ALL_EXTENSIONS } = await import(req.resolve('@gltf-transform/extensions'));
const { MeshoptDecoder } = req('meshoptimizer'); await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices(); if (!U || !I) continue;
      const r = [], a = [], b = [], c = [], u = [], v = [], w = []; const list = [];
      for (let i = 0; i < I.getCount(); i += 3) {
        const [x, y, z] = [I.getScalar(i), I.getScalar(i + 1), I.getScalar(i + 2)];
        P.getElement(x, a); P.getElement(y, b); P.getElement(z, c); U.getElement(x, u); U.getElement(y, v); U.getElement(z, w);
        const d3 = Math.max(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]), Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2]), Math.hypot(c[0]-b[0],c[1]-b[1],c[2]-b[2]));
        const d2 = Math.max(Math.hypot(u[0]-v[0],u[1]-v[1]), Math.hypot(u[0]-w[0],u[1]-w[1]), Math.hypot(w[0]-v[0],w[1]-v[1]));
        list.push(d2 / Math.max(d3, 1e-6)); r.push([d3, d2, a.map((x) => +x.toFixed(1))]);
      }
      const s = [...list].sort((x, y) => x - y), med = s[s.length >> 1];
      const bad = list.map((x, i) => [x / med, i]).filter((x) => x[0] > 6 && r[x[1]][1] > 0.05);
      if (bad.length) console.log(f.split('/').pop(), mesh.getName(), p.getMaterial()?.getName(), 'triangles', list.length, 'torn', bad.length, JSON.stringify(bad.slice(0, 3).map((x) => r[x[1]][2])));
    }
  }
}
