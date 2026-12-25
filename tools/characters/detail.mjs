// Run after pack.mjs, or point SOURCE at the full GLBs from the original export.
// Each detail level starts from the same bind pose, never another simplified body.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { simplifyPrimitive, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const out = '../../game/src/assets/characters';
const source = process.env.SOURCE ?? '.cache/source';
const rigs = Object.values(JSON.parse(readFileSync(join(out, 'rigs.json'))));
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});

// Preserve fine lid, lip and knuckle contours. Normal error matters on curls and polished accessories.
// Skin is cut into regions (head, body, arms): their shared edges stay exactly as they were, or hairline cracks open between them.
// Clothes have a picture laid on them: where its panels meet, both sides must keep their own place on it.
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
        target,1,pictured ? ['Prune','RegularizeLight'] : shared ? ['Permissive','LockBorder','RegularizeLight'] : ['Permissive','Prune','RegularizeLight']);
      return result[0].length ? result : MeshoptSimplifier.simplify(indices,pos,stride,target,1,["Permissive"]);
    },
  };
  simplifyPrimitive(p, { simplifier, ratio: budget/count, error: 1 });
}

for (const rig of rigs) {
  const id = rig.id;
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
  const gloved = ['zara', 'ruby', 'odile'].includes(id);
  for (const [suffix, base, face, eyes, brows, hands] of [
    ['', 83800, 26500, 2300, 5200, 11700],
    ['.lite', 24200, 5900, 800, 1450, 3250],
    ['.mini', 2760, 450, 96, 92, 260],
  ]) {
    const doc = await io.read(join(source,id+'.glb'));
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    const root = doc.getRoot(), sk = root.listSkins()[0];
    // Hair is strips of strands: the detailed body keeps every one, the others keep the strips but fewer steps along them.
    const strips = Object.fromEntries(root.listMeshes().filter(m => /^(hair|brow)/.test(m.getName())).map(m => [m.getName(), m.listPrimitives()[0].getIndices().getCount()/3]));
    const share = suffix ? suffix === '.lite' ? 0.36 : 0.05 : 1;
    const budget = base + Object.values(strips).reduce((a, n) => a + n * share, 0);
    const fixed = {'skin@head':face,'eye@head':eyes,'fuzz@head':brows,'teeth@head':Math.round(eyes*0.6)};
    fixed[gloved ? 'glove@arm' : 'skin@arm'] = hands;
    // A shearling collar is all lumps; a tailored one is nearly flat.
    if (suffix !== '.mini') fixed['lapel@body'] = (suffix ? 680 : 1920) * (id === 'zara' ? 3.4 : 1);
    // Cuffs are small and close to the hands: thinned out, their hems fray.
    if (suffix !== '.mini') fixed['second@arm'] = suffix ? 1300 : 2600;
    for (const [k, n] of Object.entries(strips)) fixed[k] = Math.round(n * share);
    const parts = root.listMeshes().map(mesh => {
      const name = mesh.getName(), p = mesh.listPrimitives()[0];
      const n = p.getIndices().getCount()/3;
      // Spectacles and earrings sit on the face, where everybody looks: round things stay round.
      if (suffix === '.lite' && /^(glass|metal|gem)@head$/.test(name)) fixed[name] = Math.round(Math.min(n, Math.max(240, n * 0.36)));
      const weight = name in fixed ? 0 : Math.pow(n,0.82) * (/^(lapel|second|main|hair)/.test(name) ? 1.35 : 0.78);
      return {name,p,n,weight};
    });
    const pool = budget - parts.reduce((a,m)=>a+Math.min(m.n,fixed[m.name]??0),0);
    const sum = parts.reduce((a,m)=>a+m.weight,0);
    for (const {name,p,weight} of parts) {
      reduce(p, fixed[name] ?? Math.max(8,Math.round(weight*pool/sum)), suffix === '.mini', suffix !== '.mini' && name.startsWith('skin@'), suffix !== '.mini' && !!rig.cloth && /^(main|second|lapel|accent|trousers|glove)@/.test(name));
    }
    await doc.transform(prune({keepAttributes:true}));
    doc.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
    const file = join(out,id+suffix+'.glb');
    await io.write(file,doc);
    const check = (await io.read(file)).getRoot();
    const head = check.listMeshes().find(m=>m.getName()==='skin@head');
    if (head.listPrimitives()[0].listTargets().length !== 14 || check.listSkins()[0].listJoints().length !== sk.listJoints().length) throw Error(file);
    console.log(id+suffix, parts.reduce((a,m)=>a+m.p.getIndices().getCount()/3,0),statSync(file).size);
  }
}
