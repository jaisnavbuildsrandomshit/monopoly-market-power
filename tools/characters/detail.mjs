// Run after pack.mjs, or point SOURCE at the full GLBs from the original export.
// Each detail level starts from the same bind pose, never another simplified body.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { joinPrimitives, simplifyPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const out = '../../game/src/assets/characters';
const source = process.env.SOURCE ?? '.cache/source';
const rigs = Object.values(JSON.parse(readFileSync(join(out, 'rigs.json'))));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

// Preserve fine lid, lip and knuckle contours. Normal error matters on curls and polished accessories.
// Clothes have a picture laid on them: where its panels meet, both sides must keep their own place on it.
// Skin and clothes are cut into regions (head, body, arms): their shared edges stay exactly as they were, or hairline cracks open between them.
function reduce(p, budget, mini, shared, pictured) {
  const normal = p.getAttribute('NORMAL');
  const count = p.getIndices().getCount()/3;
  if (count <= budget) return;
  const simplifier = {
    ...MeshoptSimplifier,
    simplify(indices, pos, stride, target) {
      const ns = new Float32Array(pos.length);
      const v = [];
      for (let i=0; i<normal.getCount(); ++i) ns.set(normal.getElement(i,v),i*3);
      const w = mini ? 0.002 : 0.009;
      const result = MeshoptSimplifier.simplifyWithAttributes(indices,pos,stride,ns,3,[w,w,w],null,
        target,1,pictured ? ['LockBorder','RegularizeLight'] : shared ? ['Permissive','LockBorder','RegularizeLight'] : ['Permissive','Prune','RegularizeLight']);
      return result[0].length ? result : MeshoptSimplifier.simplify(indices,pos,stride,target,1,["Permissive"]);
    },
  };
  simplifyPrimitive(p, { simplifier, ratio: budget/count, error: 1 });
}

/** Two primitives as one. The packed file stores each piece as tightly as it can: where they differ, both go back to plain numbers. */
function together(doc, a, b) {
  for (const name of a.listSemantics()) {
    const x = a.getAttribute(name), y = b.getAttribute(name);
    if (!y) throw Error(`one part has no ${name}`);
    if (x.getComponentType() === y.getComponentType() && x.getNormalized() === y.getNormalized()) continue;
    for (const [p, at] of [[a, x], [b, y]]) {
      const size = at.getElementSize(), flat = new Float32Array(at.getCount() * size), v = [];
      for (let i = 0; i < at.getCount(); i++) flat.set(at.getElement(i, v), i * size);
      p.setAttribute(name, doc.createAccessor().setType(at.getType()).setBuffer(at.getBuffer()).setArray(flat));
    }
  }
  for (const s of b.listSemantics()) if (!a.getAttribute(s)) b.setAttribute(s, null);
  for (const p of [a, b]) p.setIndices(doc.createAccessor().setType('SCALAR').setBuffer(p.getIndices().getBuffer()).setArray(new Uint32Array(p.getIndices().getArray())));
  return joinPrimitives([a, b]);
}

/** How large a mesh's surface is (its own units). */
function area(p) {
  const at = p.getAttribute('POSITION'), ix = p.getIndices(), q = [[], [], []];
  let sum = 0;
  for (let i = 0; i < ix.getCount(); i += 3) {
    for (let k = 0; k < 3; k++) at.getElement(ix.getScalar(i + k), q[k]);
    const [a, b, c] = q, u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]);
    sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  return sum;
}

/** How much of the hands' share goes to bare skin; the rest is glove. */
const BARE = { zara: 0.5, ruby: 0.22, odile: 0 };

/** One detail level of one person; returns how many bytes it takes. */
async function level(id, suffix, whole, face, eyes, lashes, hands) {
  const bare = BARE[id] ?? 1;
  const doc = await io.read(join(source,id+'.glb'));
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot(), sk = root.listSkins()[0];
  // Hair, garments and cords are made for each body on its own (export.py writes them as name~level): the others' go.
  const made = new Map();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const [name, level] = mesh.getName().split('~');
    if (level === undefined) continue;
    if (level === suffix) made.set(name, mesh);
    else { mesh.dispose(); node.dispose(); }
  }
  const count = (m) => m.listPrimitives()[0].getIndices().getCount()/3;
  const fixed = {'skin@head':face,'eye@head':eyes,'fuzz@head':lashes,'teeth@head':Math.round(eyes*0.8), 'skin@arm': hands * bare};
  // Hardly ever seen: shoes, and skin that clothes leave bare on a trunk.
  fixed['skin@body'] = suffix ? suffix === '.lite' ? 700 : 60 : 2200;
  for (const shoe of ['gloss@body', ...(id === 'ruby' ? ['glove@body'] : [])]) fixed[shoe] = suffix ? suffix === '.lite' ? 300 : 60 : 700;
  // Gloves are never cut simpler, they are thinned; a hand needs its points.
  for (const [name, most] of [['glove@arm', hands * (1 - bare)], ['glove@body', hands / 3]]) {
    const mesh = made.get(name);
    if (mesh && id in BARE && count(mesh) > most) reduce(mesh.listPrimitives()[0], most, suffix === '.mini', false, true);
  }
  const parts = root.listMeshes().filter(mesh => ![...made.values()].includes(mesh)).map(mesh => {
    const name = mesh.getName(), p = mesh.listPrimitives()[0];
    const n = count(mesh);
    // Spectacles, earrings, buttons and rings: round things stay round.
    if (/^(glass|metal|gem|pearl|gloss@head)/.test(name) && suffix !== '.mini') fixed[name] = Math.round(Math.min(n, Math.max(/head$/.test(name) ? 300 : 160, n * (suffix ? 0.30 : 0.85))));
    const weight = name in fixed ? 0 : Math.pow(n,0.82) * (/^(lapel|second|main)/.test(name) ? 1.35 : 0.78);
    return {name,p,n,weight};
  });
  const rest = parts.reduce((a,m)=>a+Math.min(m.n,fixed[m.name]??0),0);
  const total = (list) => list.reduce((a, m) => a + count(m), 0);
  // What the clothes may have together. If they come to more, each gives up some, small pieces with a large surface the least;
  // cords and small pieces have nothing to give, except on the smallest bodies.
  const hair = [...made].filter(([n]) => /^(hair|brow)/.test(n)).map(([, m]) => m);
  const kept = ([n, m]) => /^(hair|brow)/.test(n) || (id in BARE && n === 'glove@arm') || (suffix !== '.mini' && (/^(trim|metal|gloss)/.test(n) || count(m) < (suffix ? 900 : 2600)));
  const cloth = [...made].filter((x) => !kept(x)).map(([, m]) => m), cords = [...made].filter((x) => kept(x) && !/^(hair|brow)/.test(x[0])).map(([, m]) => m);
  const loose = parts.filter(m => !(m.name in fixed)).reduce((a, m) => a + Math.min(m.n, suffix ? suffix === '.lite' ? 150 : 24 : 500), 0);
  const room = whole - rest - loose - total(hair) - total(cords);
  if (total(cloth) > room) {
    const size = cloth.map(m => area(m.listPrimitives()[0]) ** 0.6 * (/^trousers/.test([...made].find(([, x]) => x === m)[0]) ? 0.35 : 1)), n = cloth.map(count);
    let lo = 0, hi = 1e9;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (size.reduce((a, s, k) => a + Math.min(n[k], mid * s), 0) > room) hi = mid; else lo = mid;
    }
    cloth.forEach((m, k) => reduce(m.listPrimitives()[0], Math.max(12, Math.round(lo * size[k])), suffix === '.mini', false, suffix !== '.mini'));
  }
  const pool = whole - total([...made.values()]) - rest;
  const sum = parts.reduce((a,m)=>a+m.weight,0);
  for (const {name,p,weight} of parts) {
    reduce(p, fixed[name] ?? Math.max(8,Math.round(weight*pool/sum)), suffix === '.mini', suffix !== '.mini' && name.startsWith('skin@'));
  }
  // One mesh for each name again: the game draws every material of a region at once.
  for (const [name, mesh] of made) {
    const other = root.listMeshes().find(m => m.getName() === name);
    if (other) {
      const [a, b] = [mesh, other].map(m => m.listPrimitives()[0]);
      mesh.addPrimitive(together(doc, a, b)).removePrimitive(a);
      root.listNodes().find(n => n.getMesh() === other).dispose();
      other.dispose();
    }
    mesh.setName(name);
    root.listNodes().find(n => n.getMesh() === mesh).setName(name);
  }
  // From that far away clothes are one colour each, no picture is laid on them; and a face may smile without its shading following.
  if (suffix === '.mini') for (const m of root.listMeshes()) {
    const p = m.listPrimitives()[0];
    if (!/^(skin|eye|hair|brow)/.test(m.getName())) p.setAttribute('TEXCOORD_0', null);
    for (const t of p.listTargets()) t.setAttribute('NORMAL', null);
  }
  await doc.transform(prune({keepAttributes:true}));
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const file = join(out,id+suffix+'.glb');
  await io.write(file,doc);
  const check = (await io.read(file)).getRoot(), all = check.listMeshes().reduce((a, m) => a + count(m), 0);
  const head = check.listMeshes().find(m=>m.getName()==='skin@head');
  if (head.listPrimitives()[0].listTargets().length !== 14 || check.listSkins()[0].listJoints().length !== sk.listJoints().length) throw Error(file);
  console.log(id+suffix, all, statSync(file).size);
  return statSync(file).size;
}

for (const { id } of rigs) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
  for (const [suffix, whole, most, ...rest] of [
    ['', 94500, 2.2e6, 20000, 1900, 1500, 9000],
    ['.lite', 31500, 0.75e6, 5700, 800, 560, 3100],
    ['.mini', 5600, 0.17e6, 620, 96, 60, 300],
  ]) {
    // A body that is too heavy to download gives up a little more.
    for (let n = whole; (await level(id, suffix, n, ...rest)) > most; n = Math.round(n * 0.94));
  }
}
