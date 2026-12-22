// Development only: renders the characters with the game's own runtime, as a contact sheet.
//   /people.html?who=vivienne,jet&clip=kiss@0.6,wink@0.5&yaw=0,40&w=360&h=400&zoom=1&look={"hair":3}
//   aim=head centres the head (cy is then an offset from it), bg=none leaves the background clear: portraits for the interface
import { ACESFilmicToneMapping, CylinderGeometry, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, PointLight, RectAreaLight, Scene, SpotLight, Vector3, WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { DEFAULT_LOOK, type Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { CAST } from './cast';
import { addProps, buildChair } from './furniture';
import { attachBody, buildControl, type Detail, loadModel } from './model';
import { Actor, CLIPS, setFirstPerson } from './motion';
import type { Rig } from './rig';
import { STANDING } from './stances';

const q = new URLSearchParams(location.search);
const list = (k: string, d: string) => (q.get(k) ?? d).split(',');
const W = Number(q.get('w') ?? 360);
const H = Number(q.get('h') ?? 420);
const zoom = Number(q.get('zoom') ?? 1);
const cy = Number(q.get('cy') ?? 49);
const pitch = Number(q.get('pitch') ?? 6);
const yaws = list('yaw', '0').map(Number);
const cols = Number(q.get('cols') ?? 0);
const fp = q.has('fp');
const look: Look = { ...DEFAULT_LOOK, ...(q.get('look') ? JSON.parse(q.get('look')!) : {}) };
const detail = (q.get('detail') ?? 'full') as Detail;

const tokens = Object.fromEntries(Object.values(CAST).map((c) => [c.id, c.token])) as Record<string, TokenKind>;
const jobs: { who: string; clip: string; at: number; yaw: number; stance: number; mood: string }[] = [];
const mode = q.get('mode') ?? 'table';
for (const who of list('who', 'vivienne,jet,lou,ida,agatha,percival')) for (const c of list('clip', 'none@0')) for (const stance of list('stance', '0').map(Number)) for (const mood of list('mood', '')) for (const yaw of yaws) jobs.push({ who, clip: c.split('@')[0], at: Number(c.split('@')[1] ?? 0.5), yaw, stance, mood });

const canvas = document.getElementById('c') as HTMLCanvasElement;
const n = cols || Math.min(jobs.length, Math.floor(1800 / W));
const rows = Math.ceil(jobs.length / n);
const clear = q.get('bg') === 'none' ? 0 : 1;
const gl = new WebGLRenderer({ canvas, antialias: true, alpha: clear === 0, preserveDrawingBuffer: true });
gl.setPixelRatio(1);
gl.setSize(n * W, rows * H);
gl.toneMapping = ACESFilmicToneMapping;
gl.toneMappingExposure = 1.05;
gl.shadowMap.enabled = true;
gl.autoClear = false;
gl.setScissorTest(true);
RectAreaLightUniformsLib.init();
const env = new PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.03).texture;

function stage() {
  const s = new Scene();
  s.environment = env;
  s.environmentIntensity = 0.32;
  s.add(new HemisphereLight('#5a4766', '#2a1512', 0.6));
  const key = new SpotLight('#ffd9a6', 30000, 0, 0.6, 0.6, 2);
  key.position.set(38, 108, -78);
  key.target.position.set(0, 46, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 30;
  key.shadow.camera.far = 220;
  key.shadow.normalBias = 0.06;
  key.shadow.bias = -0.0005;
  const rim = new PointLight('#ff3d9a', 5200, 0, 2);
  rim.position.set(-52, 66, 40);
  const rim2 = new PointLight('#3fe0ff', 4200, 0, 2);
  rim2.position.set(56, 60, 34);
  const felt = new RectAreaLight('#ffdcae', 2.2, 46, 46);
  felt.position.set(0, 39, -41);
  felt.rotation.x = Math.PI / 2;
  s.add(key, key.target, rim, rim2, felt);
  if (q.get('table') !== '0' && (q.get('mode') ?? 'table') === 'table') {
    const table = new Mesh(new CylinderGeometry(30, 30, 2, 48), new MeshStandardMaterial({ color: '#0f4a34', roughness: 0.95 }));
    table.position.set(0, 37.7, -41);
    table.receiveShadow = true;
    s.add(table);
  }
  return s;
}

const labels = document.getElementById('labels')!;
const camera = new PerspectiveCamera(24, W / H, 1, 900);
let errors = 0;
const figures = new Map<string, { scene: Scene; rig: Rig; seat: Group; home: { L: Vector3; R: Vector3 } }>();
const t0 = performance.now();
for (let i = 0; i < jobs.length; i++) {
  const j = jobs[i];
  try {
    const token = tokens[j.who];
    const first = !figures.has(j.who);
    if (first) {
      const scene = stage();
      const rig = buildControl(token);
      addProps(rig, CAST[token].id);
      const seat = new Group();
      seat.add(rig.root);
      scene.add(seat);
      attachBody(rig, await loadModel(token, detail), look);
      figures.set(j.who, { scene, rig, seat, home: { L: rig.bones.shoulderL.position.clone(), R: rig.bones.shoulderR.position.clone() } });
    }
    const { scene, rig, seat, home } = figures.get(j.who)!;
    rig.bones.shoulderL.position.copy(home.L);
    rig.bones.shoulderR.position.copy(home.R);
    if (first && q.get('chair') !== '0' && mode !== 'stand') scene.add(buildChair('#d4ab55'));
    const actor = new Actor(rig, CAST[token], 0);
    actor.holdStance = j.stance;
    if (j.mood) actor.feel(j.mood as Parameters<Actor['feel']>[0], 99);
    actor.lap = mode !== 'table';
    actor.standing = mode === 'stand' ? STANDING : 0;
    seat.position.y = actor.standing;
    actor.viewer.set(0, 60, -90);
    actor.actorLook.set(0, 58, -80);
    actor.idleLook = { kind: 'viewer', point: new Vector3(0, 60, -90) };
    Math.random = () => 0.5;
    let t = 0;
    for (let k = 0; k < 20; k++) actor.update(0.03, (t += 0.03), null);
    if (CLIPS[j.clip]) {
      actor.play(j.clip, true);
      const steps = Math.max(1, Math.round(j.at / 0.03));
      for (let k = 0; k < steps; k++) actor.update(0.03, (t += 0.03), null);
    }
    const m = Math.PI / 180;
    const d = 150 / zoom;
    const at = new Vector3(0, cy, -4);
    if (q.get('aim') === 'head') {
      rig.root.updateWorldMatrix(true, true);
      rig.bones.head.getWorldPosition(at);
      at.y += Number(q.get('cy') ?? 2);
    }
    camera.position.set(at.x + Math.sin(j.yaw * m) * Math.cos(pitch * m) * d, at.y + Math.sin(pitch * m) * d, at.z - Math.cos(j.yaw * m) * Math.cos(pitch * m) * d);
    if (fp) {
      // Through their own eyes, as the game's camera sits.
      camera.position.set(-2.2, 66, -1);
      camera.lookAt(0, 38, -40);
      camera.fov = 48;
      setFirstPerson(rig, true);
    } else camera.lookAt(at);
    camera.updateProjectionMatrix();
    (window as unknown as { __probe: unknown }).__probe = { eye: rig.bones.eyeL.rotation.toArray(), neck: rig.bones.neck.rotation.toArray(), head: rig.bones.head.rotation.toArray(), face: { ...rig.pose.face }, eyeAt: rig.bones.eyeL.getWorldPosition(new Vector3()).toArray(), headAt: rig.bones.head.getWorldPosition(new Vector3()).toArray() };
    const x = (i % n) * W;
    const y = Math.floor(i / n) * H;
    gl.setViewport(x, (rows - 1) * H - y, W, H);
    gl.setScissor(x, (rows - 1) * H - y, W, H);
    gl.setClearColor('#241820', clear);
    gl.clear();
    gl.render(scene, camera);
    const l = document.createElement('span');
    l.style.left = `${x}px`;
    l.style.top = `${y}px`;
    l.textContent = `${j.who} ${j.stance} ${j.clip === 'none' ? '' : `${j.clip}@${j.at}`} ${j.mood} ${j.yaw}°`;
    labels.append(l);
  } catch (e) {
    errors++;
    console.error(j.who, j.clip, e);
  }
}
document.body.dataset.done = `${errors} errors, ${Math.round(performance.now() - t0)} ms, ${gl.info.render.triangles} triangles in the last frame`;
