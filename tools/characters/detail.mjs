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
const smooth = x => (x = Math.min(1, Math.max(0, x)), x*x*(3-2*x));

// Taper the shoulder cap continuously through the sleeve and lapel, leaving hands and neck alone.
function tailor(p, rig, origin, scale) {
  if (!['percival','jet','lou'].includes(rig.id)) return;
  const [sx, sy, sz] = rig.joints.upperarm_l;
  const pos = p.getAttribute('POSITION');
  const v = [];
  for (let i = 0; i < pos.getCount(); ++i) {
    pos.getElement(i,v);
    const x = v[0]*scale+origin[0], y = v[1]*scale+origin[1], z = v[2]*scale+origin[2];
    const weight = smooth((Math.abs(x)+sx+6)/7) * smooth((y-sy+10)/11) * smooth((13-Math.abs(z-sz))/6);
    if (!weight) continue;
    v[0] -= Math.sign(x)*weight*0.88/scale;
    v[1] -= weight*(0.52 + 0.26*Math.max(0,y-sy-2))/scale;
    pos.setElement(i,v);
  }
}

// Preserve fine lid, lip and knuckle contours. Normal error matters on curls and polished accessories.
function reduce(p, budget, mini) {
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
        target,1,['Permissive','Prune','RegularizeLight']);
      return result[0].length ? result : MeshoptSimplifier.simplify(indices,pos,stride,target,1,["Permissive"]);
    },
  };
  simplifyPrimitive(p, { simplifier, ratio: budget/count, error: 1 });
}

for (const rig of rigs) {
  const id = rig.id;
  if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue;
  for (const [suffix, budget, face, eyes, brows, hands] of [
    ['', 83800, 20600, 2300, 5200, 11700],
    ['.lite', 24200, 5900, 800, 1450, 3250],
    ['.mini', 2760, 450, 96, 92, 260],
  ]) {
    const doc = await io.read(join(source,id+'.glb'));
    doc.setLogger(new Logger(Logger.Verbosity.ERROR));
    const root = doc.getRoot(), sk = root.listSkins()[0];
    const inv = sk.getInverseBindMatrices().getElement(0,[]);
    const origin = rig.joints[sk.listJoints()[0].getName()].map((v,i)=>v+inv[12+i]);
    const fixed = {'skin@head':face,'eye@head':eyes,'fuzz@head':brows,'teeth@head':Math.round(eyes*0.6)};
    fixed[id === 'vivienne' ? 'glove@arm':'skin@arm'] = hands;
    if (suffix !== '.mini') fixed['lapel@body'] = suffix ? 680 : 1920;
    const parts = root.listMeshes().map(mesh => {
      const name = mesh.getName(), p = mesh.listPrimitives()[0];
      const n = p.getIndices().getCount()/3;
      const weight = name in fixed ? 0 : Math.pow(n,0.82) * (/^(lapel|second|main|hair)/.test(name) ? 1.35 : 0.78);
      return {name,p,n,weight};
    });
    const pool = budget - parts.reduce((a,m)=>a+Math.min(m.n,fixed[m.name]??0),0);
    const sum = parts.reduce((a,m)=>a+m.weight,0);
    for (const {name,p,weight} of parts) {
      if (!name.endsWith('@head')) tailor(p,rig,origin,inv[0]);
      reduce(p, fixed[name] ?? Math.max(8,Math.round(weight*pool/sum)), suffix === '.mini');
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
