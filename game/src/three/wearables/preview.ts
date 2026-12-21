// Development-only preview: ?kind=hat|eyewear|neck|head|aura [&id=fedora] [&token=crown] [&view=front|three|side|top] [&w=1280&h=720]
// Shows each item on a simple mannequin built from the head measurements, with the hair clipped by `cover`.
import {
  ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshPhysicalMaterial, PerspectiveCamera, Plane, PMREMGenerator, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer, CylinderGeometry, SphereGeometry, TorusGeometry, ConeGeometry,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AURA_ITEMS, EYEWEAR_ITEMS, HAT_ITEMS, HEAD_ITEMS, NECK_ITEMS } from '../../cosmetics/catalog';
import { blob, loft, place } from './kit';
import { FITS, TOKENS, type Fit, type TokenId } from './fit';
import { buildWearable, IDS, type Wearable, type WearableKind } from './index';

const q = new URLSearchParams(location.search);
const kind = (q.get('kind') ?? 'hat') as WearableKind;
const only = q.get('id');
const tokenQ = q.get('token') as TokenId | null;
const view = q.get('view') ?? 'three';
const W = Number(q.get('w') ?? 1280), H = Number(q.get('h') ?? 720);
const names: Record<WearableKind, Record<string, { name: string }>> = { hat: HAT_ITEMS, eyewear: EYEWEAR_ITEMS, neck: NECK_ITEMS, head: HEAD_ITEMS, aura: AURA_ITEMS };
const SKINS = ['#e8b998', '#f0cfb6', '#c58c64', '#f3d2bd', '#a86f48', '#e6b796'];
const HAIRS = ['#1b1512', '#4a2c1a', '#8a4b22', '#d9a94e', '#2a2030', '#6b2d1e'];
const ACCENTS = ['#d63a4a', '#e0a82e', '#2f9d8a', '#7a4fd0', '#e8623a', '#3a7bd5'];

const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.localClippingEnabled = true;
document.body.appendChild(renderer.domElement);
const scene = new Scene();
scene.background = new Color('#17110e');
scene.add(new HemisphereLight('#ffe9cf', '#2a1d16', 0.55));
const key = new DirectionalLight('#ffd9a8', 2.2);
key.position.set(30, 50, -40);
scene.add(key);
const rim = new DirectionalLight('#8fb4ff', 1.6);
rim.position.set(-40, 20, 40);
scene.add(rim);
scene.add(new AmbientLight('#ffffff', 0.1));
const pm = new PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;

function skinMat(c: string) { return new MeshPhysicalMaterial({ color: c, roughness: 0.55, sheen: 0.5, sheenColor: new Color('#ffb89a'), clearcoat: 0.1 }); }

function mannequin(f: Fit, i: number, hairClip: Plane[]): Group {
  const g = new Group();
  const skin = skinMat(SKINS[i % 6]);
  const hair = new MeshPhysicalMaterial({ color: HAIRS[i % 6], roughness: 0.5, sheen: 0.2, sheenColor: new Color('#888888'), clippingPlanes: hairClip });
  const cy = f.headCenter[1], R = f.headRadius;
  const rx = f.width / 2, front = f.forehead[2], back = f.noseTip[2] + f.depth;
  const cz = (front + back) / 2, rz = (back - front) / 2;
  // head: rings from the landmarks
  const yTop = cy + R, yChin = f.chin[1] - 0.5;
  const lerpK = (y: number, ks: [number, number][]) => {
    for (let k = 0; k < ks.length - 1; k++) if (y <= ks[k][0] && y >= ks[k + 1][0]) { const t = (ks[k][0] - y) / (ks[k][0] - ks[k + 1][0]); const s = t * t * (3 - 2 * t); return ks[k][1] + (ks[k + 1][1] - ks[k][1]) * s; }
    return ks[ks.length - 1][1];
  };
  const eyeY = f.eyeL[1], noseY = f.noseTip[1], mouthY = f.mouth[1];
  const hwK: [number, number][] = [[cy, 1], [eyeY, 0.97], [noseY, 0.88], [mouthY, 0.74], [f.chin[1], 0.38], [yChin, 0.05]];
  const frK: [number, number][] = [[cy, f.forehead[2]], [eyeY, f.eyeL[2] - f.eyeRadius * 0.75], [noseY, f.noseTip[2] + 1.3], [mouthY, f.mouth[2] + 0.3], [f.chin[1], f.chin[2] + 0.2], [yChin, f.chin[2] + 1.6]];
  const bkK: [number, number][] = [[cy, back], [eyeY, back - 0.3], [f.chin[1], f.neckCenter[2] + f.neckRadiusZ * 1.2], [yChin, f.neckCenter[2] + f.neckRadiusZ * 1.1]];
  const ys: number[] = [];
  for (let k = 0; k <= 30; k++) ys.push(yChin + ((yTop - yChin) * k) / 30);
  const prof = ys.map((y) => [1, y] as [number, number]);
  const zc: Record<number, number> = {};
  const headG = loft([prof], {
    seg: 40, ex: 1, ez: 1,
    deform: (p, th, _r, y) => {
      let hw: number, zf: number, zb: number;
      if (y >= cy) { const s = Math.sqrt(Math.max(0, 1 - ((y - cy) / R) ** 2)); hw = rx * s; zf = cz - rz * s; zb = cz + rz * s; }
      else { hw = rx * lerpK(y, hwK); zf = lerpK(y, frK); zb = lerpK(y, bkK); }
      const k = Math.sin(th - Math.PI / 2 + Math.PI); void k;
      const c = Math.cos(th), s2 = Math.sin(th);
      const mid = (zf + zb) / 2, half = (zb - zf) / 2;
      p.set(c * hw, y, mid + s2 * half);
      zc[0] = 0;
    },
  });
  // close the very top
  g.add(new Mesh(headG, skin));
  const top = new Mesh(new SphereGeometry(0.01), skin); void top;
  // hair: inflated skull cap, tucked away at the front lower part
  const hh = R * 0.13 * (f.token === 'gear' ? 1.9 : 1);
  const hairG = blob(rx + hh, R + hh, rz + hh + (f.token === 'piggy' ? 0.5 : 0), {
    w: 40, h: 24,
    shape: (p, dir) => { if (dir.y < 0.42 && dir.z < 0.2 && f.token !== 'gear') { p.multiplyScalar(0.8); } if (dir.y < -0.1) p.y = Math.max(p.y, -R * 0.5 + (dir.z > 0 ? -R * 0.5 : 0)); },
  });
  const hm = new Mesh(hairG, hair);
  hm.position.set(0, cy, cz);
  g.add(hm);
  if (f.token === 'piggy') { const pt = new Mesh(place(new SphereGeometry(R * 0.28, 16, 12), [0, 0, 0], [0, 0, 0], [1, 1.9, 1]), hair); pt.position.set(0, cy + R * 0.6, cz + rz * 1.05); g.add(pt); }
  // eyes, nose, ears, mouth
  const white = new MeshPhysicalMaterial({ color: '#f6f1ea', roughness: 0.15, clearcoat: 1 });
  const iris = new MeshPhysicalMaterial({ color: '#3a2a20', roughness: 0.2, clearcoat: 1 });
  for (const e of [f.eyeL, f.eyeR]) {
    const ball = new Mesh(new SphereGeometry(f.eyeRadius, 18, 12), white); ball.position.set(...e); g.add(ball);
    const ir = new Mesh(new SphereGeometry(f.eyeRadius * 0.55, 14, 10), iris); ir.position.set(e[0], e[1], e[2] - f.eyeRadius * 0.95); ir.scale.z = 0.3; g.add(ir);
  }
  const nose = new Mesh(place(new ConeGeometry(f.eyeRadius * 0.7, (f.noseBridge[2] - f.noseTip[2]) * 1.1, 12), [0, 0, 0], [-Math.PI / 2 - 0.35, 0, 0]), skin);
  nose.position.set(0, (f.noseBridge[1] + f.noseTip[1]) / 2, (f.noseBridge[2] + f.noseTip[2]) / 2 + 0.4); g.add(nose);
  const lips = new Mesh(place(new SphereGeometry(1, 14, 8), [0, 0, 0], [0, 0, 0], [f.width * 0.12, 0.3, 0.5]), new MeshPhysicalMaterial({ color: '#b24a4a', roughness: 0.35 }));
  lips.position.set(0, f.mouth[1], f.mouth[2] - 0.05); g.add(lips);
  for (const e of [f.earL, f.earR]) { const ear = new Mesh(place(new SphereGeometry(1, 12, 10), [0, 0, 0], [0, 0, 0], [0.5, 1.5, 1]), skin); ear.position.set(...e); g.add(ear); }
  // neck, shoulders, collar
  const nk = new Mesh(new CylinderGeometry(1, 1.1, 5, 20, 1, true), skin);
  nk.scale.set(f.neckRadiusX, 1, f.neckRadiusZ); nk.position.set(0, f.neckCenter[1] - 0.1, f.neckCenter[2]); g.add(nk);
  const shirt = new MeshPhysicalMaterial({ color: '#efe9de', roughness: 0.8, sheen: 1 });
  const jacket = new MeshPhysicalMaterial({ color: '#2a2230', roughness: 0.7, sheen: 0.6, sheenColor: new Color('#8a7aa8') });
  const sh = new Mesh(place(new SphereGeometry(1, 28, 16), [0, 0, 0], [0, 0, 0], [f.neckRadiusX * 3.3, f.neckRadiusX * 1.1, f.neckRadiusZ * 2.2]), jacket);
  sh.position.set(0, f.neckCenter[1] - 4.6, f.neckCenter[2] + 0.2); if (kind === 'neck' || kind === 'head') g.add(sh);
  const col = new Mesh(new TorusGeometry(1, 0.22, 10, 32), shirt);
  col.rotation.x = Math.PI / 2; col.scale.set(f.neckRadiusX + 0.5, f.neckRadiusZ + 0.5, 1); col.position.set(0, f.neckCenter[1] - 2.4, f.neckCenter[2]); g.add(col);
  return g;
}

const kinds = IDS[kind];
const ids = only ? [only] : [...kinds];
const cols = only ? 1 : kind === 'head' || kind === 'aura' ? 3 : kind === 'hat' ? 5 : 4;
const rowsN = Math.ceil(ids.length / cols);
const cellW = kind === 'head' ? 28 : 22, cellH = kind === 'neck' ? 24 : kind === 'aura' ? 25 : kind === 'head' ? 30 : 21;
const wearables: Wearable[] = [];
const tags: { el: HTMLElement; pos: Vector3 }[] = [];
const cam = new PerspectiveCamera(only ? 24 : 26, W / H, 1, 1000);

ids.forEach((id, i) => {
  const token = tokenQ ?? TOKENS[i % TOKENS.length];
  const fit = FITS[token];
  const cell = new Group();
  const cx = (i % cols - (cols - 1) / 2) * cellW, cy = -(Math.floor(i / cols) - (rowsN - 1) / 2) * cellH;
  cell.position.set(cx, cy - fit.headCenter[1] + (kind === 'neck' ? -2 : 1), 0);
  scene.add(cell);
  const w = buildWearable(kind, id, fit, ACCENTS[i % 6]);
  const planes: Plane[] = [];
  const m = mannequin(fit, TOKENS.indexOf(token), planes);
  cell.add(m);
  cell.updateMatrixWorld(true);
  if (w) {
    cell.add(w.object);
    wearables.push(w);
    if (w.cover) {
      const n = new Vector3(...w.cover.normal).normalize().negate();
      const p = new Vector3(...w.cover.point).add(cell.position);
      planes.push(new Plane().setFromNormalAndCoplanarPoint(n, p));
      if (kind === 'head') m.traverse((o) => { const me = o as Mesh; if (me.isMesh) { const mt = (me.material as MeshPhysicalMaterial).clone(); mt.clippingPlanes = planes; me.material = mt; } });
    }
    const steps = Number(q.get('t') ?? (kind === 'aura' ? 150 : 40));
    for (let k = 0; k < steps; k++) { w.update?.(1 / 30, k / 30, new Vector3(0, 0, 0)); }
    w.face?.({ open: 0.0, blinkL: 0, blinkR: 0, smile: 0, browUp: 0, browDown: 0 });
  }
  const el = document.createElement('div');
  el.className = 'tag';
  el.textContent = `${names[kind][id]?.name ?? id}  (${id}, ${token})${w ? '' : ' - not built'}`;
  document.body.appendChild(el);
  tags.push({ el, pos: new Vector3(cx, cy - cellH * 0.47, 0) });
});

const tanH = Math.tan((cam.fov * Math.PI) / 360);
const camDist = only ? (kind === 'neck' ? 42 : kind === 'aura' ? 56 : kind === 'head' ? 64 : 50) : Math.max((rowsN * cellH) / 2 / tanH, (cols * cellW) / 2 / (tanH * (W / H))) * 1.06;
const dirs: Record<string, [number, number, number]> = { front: [0, 0.12, -1], three: [0.55, 0.22, -1], side: [1, 0.1, 0], top: [0, 1, -0.3], back: [0.2, 0.2, 1] };
const d = new Vector3(...(dirs[view] ?? dirs.three)).normalize();
const target = new Vector3(0, only ? (kind === 'neck' ? -9.5 : kind === 'aura' ? -2 : 1) : 0, 0);
cam.position.copy(target).addScaledVector(d, camDist);
cam.lookAt(target);
cam.updateMatrixWorld();
renderer.render(scene, cam);
for (const t of tags) {
  const p = t.pos.clone().project(cam);
  t.el.style.left = `${((p.x + 1) / 2) * W}px`;
  t.el.style.top = `${((1 - p.y) / 2) * H}px`;
  if (only) t.el.style.display = 'none';
}
(window as unknown as { __ready: boolean; __scene: Scene }).__scene = scene;
(window as unknown as { __ready: boolean }).__ready = true;
