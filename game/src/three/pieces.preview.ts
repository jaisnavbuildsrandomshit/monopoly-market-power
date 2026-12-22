// A workbench for the board's pieces (not part of the build): /pieces.html?view=firms|variants|landmarks|full
// shows them on dark felt under a warm lamp. `&zoom=` and `&row=` look closer.
import { ACESFilmicToneMapping, AgXToneMapping, Box3, Color, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, SpotLight, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GROUP_IDS, GROUPS, SPACES } from '../engine/board';
import { makeSite } from './cityKit';
import { lotSpot, POSES } from './layout';

const params = new URLSearchParams(location.search);
const view = params.get('view') ?? 'firms';
const W = window.innerWidth;
const H = window.innerHeight;
const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = params.get('tone') === 'aces' ? ACESFilmicToneMapping : AgXToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = PCFSoftShadowMap;
document.body.append(renderer.domElement);

const scene = new Scene();
scene.background = new Color('#0b0807');
scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.25;
scene.add(new HemisphereLight('#3b2a46', '#150a0c', 0.4));
const sun = new DirectionalLight('#ffc98a', 1.8);
sun.position.set(-6, 14, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
scene.add(sun);
const spot = new SpotLight('#ffcf8f', 500, 0, 0.9, 0.6, 2);
spot.position.set(4, 14, 4);
scene.add(spot);
const felt = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({ color: '#0b2a1e', roughness: 0.95 }));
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
for (const c of scene.children) if (c !== felt && c.type !== 'SpotLight' && !(c as DirectionalLight).isLight) box.expandByObject(c);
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
