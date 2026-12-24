// A workbench for the board's pieces (not part of the build): /pieces.html?view=firms|variants|landmarks|full|props
// shows them on felt, in the bar's own light. `&zoom=` and `&row=` look closer.
import { AgXToneMapping, Box3, Color, type DirectionalLight, type Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, SpotLight, Vector3, WebGLRenderer } from 'three';
import { DEFAULT_LOOK, type DiceId, type FinishId } from '../cosmetics/types';
import { GROUP_IDS, GROUPS, SPACES } from '../engine/board';
import type { TokenKind } from '../engine/types';
import { surround } from './bar/surround';
import { loadMini } from './characters/mini';
import { makeSite } from './cityKit';
import { makeDie } from './Dice';
import { lotSpot, POSES } from './layout';
import { THROWN } from './Pranks';
import { makePiece } from './tokenModels';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'firms';
const W = window.innerWidth;
const H = window.innerHeight;
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = AgXToneMapping;
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new Scene();
scene.background = new Color('#0b0807');
scene.environment = (await surround(renderer)).texture;
const lamp = new SpotLight('#ffe8d0', Math.PI * 30 * 30 * 1.15, 0, 1.2, 0.35, 2);
lamp.position.set(0, 30, 0);
lamp.castShadow = true;
lamp.shadow.mapSize.set(4096, 4096);
lamp.shadow.bias = -0.0004;
lamp.shadow.normalBias = 0.03;
lamp.shadow.radius = 2.4;
scene.add(lamp, lamp.target);
const felt = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: '#0c3527', roughness: 1 }));
felt.rotation.x = -Math.PI / 2;
felt.receiveShadow = true;
scene.add(felt);

const OWNERS = ['#ff6b57', '#4cc3ff', '#f5c542', '#4be3a5', '#b18cff', '#ff7ab6'];
let tris = 0;
function place(space: number, level: number, owner: string | null, x: number, z: number) {
  const m = makeSite(space, level, owner);
  m.position.set(x, 0, z);
  scene.add(m);
  m.traverse((o) => {
    const g = (o as Mesh).geometry;
    if (g) tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
}

const DX = 2.5;
const DZ = 2.5;
if (view === 'firms') {
  GROUP_IDS.forEach((g, row) => {
    const sp = GROUPS[g].members[0];
    const z = (row - 3) * DZ;
    place(sp, 0, null, -3 * DX, z);
    for (let l = 0; l <= 5; l++) place(sp, l, OWNERS[row % 6], (l - 2) * DX, z);
  });
} else if (view === 'variants') {
  GROUP_IDS.forEach((g, row) => {
    GROUPS[g].members.forEach((sp, i) => {
      place(sp, 0, OWNERS[row % 6], (i - 1) * DX - 4, (row - 3) * DZ);
      place(sp, 0, null, (i - 1) * DX + 4.5, (row - 3) * DZ);
    });
  });
} else if (view === 'props') {
  // What people throw, the dice, the pieces in every finish and the little figures.
  const put = (g: Group, x: number, z: number, y = 0, scale = 1) => {
    g.position.set(x, y, z);
    g.scale.multiplyScalar(scale);
    scene.add(g);
    return g;
  };
  const make = Object.values(THROWN);
  make.forEach((f, k) => put(f(k), (k - (make.length - 1) / 2) * 3.4, -7, 1.3, 0.8).rotation.set(0.5, 0.5, 0.1));
  (['ivory', 'casino', 'onyx', 'emerald', 'gold', 'galaxy', 'neon', 'wood'] as DiceId[]).forEach((d, k) => (put(makeDie(d), (k - 3.5) * 1.8, -3.4, 0.5, 1).rotation.y = 0.4 + k));
  const kinds = ['rocket', 'diamond', 'bars', 'gear', 'piggy', 'crown'] as TokenKind[];
  await Promise.all(kinds.map(loadMini));
  kinds.forEach((t, k) => {
    put(makePiece(t, OWNERS[k]), (k - 2.5) * 2.4, -0.6, 0, 1.42);
    put(makePiece(t, OWNERS[k], 'classic', { ...DEFAULT_LOOK, piece: 'mini' }), (k - 2.5) * 2.4, 2.2, 0, 1.42).rotation.y = 0.4;
  });
  (['gold', 'chrome', 'jade', 'ruby', 'obsidian', 'neon', 'holo', 'candy', 'galaxy', 'lava', 'ice'] as FinishId[]).forEach((f, k) => put(makePiece(kinds[k % 6], OWNERS[k % 6], f), (k - 5) * 1.5, 4.8, 0, 1.2));
  await new Promise((r) => setTimeout(r, 1500));
} else if (view === 'full') {
  // Every space as built up as it gets, where it stands on the board: the worst case for triangles.
  SPACES.forEach((s) => {
    const at = lotSpot(s.index);
    place(s.index, 5, OWNERS[s.index % 4], at.x, at.z);
    scene.children[scene.children.length - 1].rotation.y = POSES[s.index].rotY;
  });
} else {
  const list = SPACES.filter((s) => s.kind !== 'property');
  const seen = new Set<string>();
  list
    .filter((s) => !seen.has(s.name) && seen.add(s.name))
    .forEach((s, i) => place(s.index, 0, s.kind === 'network' || s.kind === 'utility' ? OWNERS[i % 6] : null, ((i % 4) - 1.5) * 3.2, (Math.floor(i / 4) - 1.5) * 3));
}

const camera = new PerspectiveCamera(30, W / H, 0.5, 200);
const box = new Box3();
for (const c of scene.children) if (c !== felt && c !== lamp.target && !(c as DirectionalLight).isLight) box.expandByObject(c);
const mid = box.getCenter(new Vector3());
const size = box.getSize(new Vector3());
const zoom = Number(params.get('zoom') ?? 1);
const row = params.get('row');
if (row !== null) mid.z = (Number(row) - 3) * DZ;
const col = params.get('col');
if (col !== null) mid.x = Number(col);
const pitch = Number(params.get('pitch') ?? 38) * (Math.PI / 180);
const dist = (Math.max(size.x / camera.aspect, size.z * Math.sin(pitch) + 3) / 2 / Math.tan((15 * Math.PI) / 180)) * 1.2 / zoom;
camera.position.set(mid.x, 0.8 + Math.sin(pitch) * dist, mid.z + Math.cos(pitch) * dist);
camera.lookAt(mid.x, 0.8, mid.z);
renderer.render(scene, camera);
renderer.render(scene, camera);
(window as unknown as { done: unknown }).done = { tris };
