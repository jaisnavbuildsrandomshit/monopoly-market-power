// The room's shape, light enough for a phone: what the surround picture is thrown onto. node room.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from '../characters/node_modules/meshoptimizer/index.js';
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const dir = new URL('./.cache/pano/', import.meta.url), out = new URL('../../game/src/assets/bar/', import.meta.url);
const raw = readFileSync(new URL('room.pos', dir)), ri = readFileSync(new URL('room.idx', dir));
let pos = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4), idx = new Uint32Array(ri.buffer, ri.byteOffset, ri.length / 4);
// Metres, z up → game units, y up, floor at −40, the first chair at +z.
const K = 52.3, n = pos.length / 3, P = new Float32Array(pos.length);
for (let i = 0; i < n; i++) { P[i * 3] = pos[i * 3] * K; P[i * 3 + 1] = pos[i * 3 + 2] * K - 40; P[i * 3 + 2] = -pos[i * 3 + 1] * K; }
// Weld equal corners so that edges can collapse.
const seen = new Map(), map = new Uint32Array(n), W = [];
for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 50)},${Math.round(P[i * 3 + 1] * 50)},${Math.round(P[i * 3 + 2] * 50)}`; let j = seen.get(k); if (j === undefined) { j = W.length / 3; seen.set(k, j); W.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } map[i] = j; }
const V = new Float32Array(W); let I = new Uint32Array(idx.length), t = 0;
for (let i = 0; i < idx.length; i += 3) { const a = map[idx[i]], b = map[idx[i + 1]], c = map[idx[i + 2]]; if (a !== b && b !== c && a !== c) { I[t++] = a; I[t++] = b; I[t++] = c; } }
I = I.slice(0, t);
for (const [name, target, err] of [['room', 100000, 0.35], ['room.lite', 36000, 1.4]]) {
  let [r, e] = MeshoptSimplifier.simplify(I, V, 3, target * 3, err, ['ErrorAbsolute', 'Prune']);
  if (r.length > target * 3) [r, e] = MeshoptSimplifier.simplifySloppy(r, V, 3, null, target * 3, err * 2 / MeshoptSimplifier.getScale(V, 3));
  const [remap, unique] = MeshoptEncoder.reorderMesh(r, true, true);
  const q = new Int16Array(unique * 4), S = 32767 / 260; // ±260 units covers the room
  for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) { const j = remap[i]; q[j * 4] = Math.round(V[i * 3] * S); q[j * 4 + 1] = Math.round(V[i * 3 + 1] * S); q[j * 4 + 2] = Math.round(V[i * 3 + 2] * S); }
  const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(q.buffer), unique, 8), ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(new Uint32Array(r).buffer), r.length, 4);
  const head = new Uint32Array([unique, r.length, vb.length, ib.length]);
  writeFileSync(new URL(`${name}.bin`, out), Buffer.concat([Buffer.from(head.buffer), Buffer.from(vb), Buffer.from(ib)]));
  console.log(name, r.length / 3, 'triangles', unique, 'vertices, error', (e ?? 0).toFixed(3), Math.round((vb.length + ib.length) / 1024), 'KB');
}
