// The casino's shape, light enough for a phone: what the surround picture is thrown onto.   node room.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from '../characters/node_modules/meshoptimizer/index.js';
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const dir = new URL('./.cache/pano/', import.meta.url), out = new URL('../../game/src/assets/bar/', import.meta.url);
const raw = readFileSync(new URL('room.pos', dir)), ri = readFileSync(new URL('room.idx', dir));
const pos = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), idx = new Uint32Array(ri.buffer, ri.byteOffset, ri.length / 4);
const REACH = 700; // whole numbers for positions: ±700 units cover the hall (load.ts)
// Metres, z up → game units, y up, floor at −40, the first chair at +z.
const K = 52.3, n = pos.length / 3;
// Weld equal corners so that edges can collapse.
const seen = new Map(), map = new Uint32Array(n), W = [];
for (let i = 0; i < n; i++) {
  const x = pos[i * 3] * K, y = pos[i * 3 + 2] * K - 40, z = -pos[i * 3 + 1] * K;
  const k = (Math.round(x * 25) + 40000) * 80000 * 80000 + (Math.round(y * 25) + 40000) * 80000 + Math.round(z * 25) + 40000;
  let j = seen.get(k);
  if (j === undefined) { j = W.length / 3; seen.set(k, j); W.push(x, y, z); }
  map[i] = j;
}
seen.clear();
const V = new Float32Array(W);
let I = new Uint32Array(idx.length), t = 0;
for (let i = 0; i < idx.length; i += 3) { const a = map[idx[i]], b = map[idx[i + 1]], c = map[idx[i + 2]]; if (a !== b && b !== c && a !== c) { I[t++] = a; I[t++] = b; I[t++] = c; } }
I = I.slice(0, t);
console.log('from', t / 3, 'triangles', V.length / 3, 'vertices');
// What is far away may be cruder: the further off, the smaller an error looks and the less it moves when you lean.
// So the shape is thinned out in a space where distance from the table counts by its logarithm.
const L = new Float32Array(V.length), R0 = K;
for (let i = 0; i < V.length; i += 3) {
  const x = V[i], y = V[i + 1] - 31, z = V[i + 2], r = Math.hypot(x, y, z) || 1, s = r > R0 ? (R0 * (1 + 0.8 * Math.log(r / R0))) / r : 1;
  L[i] = x * s; L[i + 1] = y * s; L[i + 2] = z * s;
}
for (const [name, target, err] of [['room', 120000, 0.35], ['room.lite', 40000, 1.2]]) {
  let [r, e] = MeshoptSimplifier.simplify(I, L, 3, target * 3, err, ['ErrorAbsolute', 'Prune']);
  if (r.length > target * 3) [r, e] = MeshoptSimplifier.simplifySloppy(r, L, 3, null, target * 3, err * 2 / MeshoptSimplifier.getScale(L, 3));
  const [remap, unique] = MeshoptEncoder.reorderMesh(r, true, true);
  const q = new Int16Array(unique * 4), S = 32767 / REACH;
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) { const j = remap[i]; for (let c = 0; c < 3; c++) q[j * 4 + c] = Math.max(-32767, Math.min(32767, Math.round(V[i * 3 + c] * S))); }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), unique, 8), ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint32Array(r).buffer), r.length, 4);
  const head = new Uint32Array([unique, r.length, vb.length, ib.length]);
  writeFileSync(new URL(`${name}.bin`, out), Buffer.concat([Buffer.from(head.buffer), Buffer.from(vb), Buffer.from(ib)]));
  console.log(name, r.length / 3, 'triangles', unique, 'vertices, error', (e ?? 0).toFixed(3), Math.round((vb.length + ib.length) / 1024), 'KB');
}
