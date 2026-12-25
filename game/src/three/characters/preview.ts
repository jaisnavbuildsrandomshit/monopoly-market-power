// Development only: renders the characters with the game's own runtime, as a contact sheet.
//   /people.html?who=ruby,zara&clip=wink@0.6,victory@0.5&yaw=0,40&w=360&h=400&zoom=1&look={"hair":3}
//   aim=handR looks at a hand, shape=all or a list shows hand shapes, repeat=n draws everybody n times
//   cast=[{who,mode,stance,clip,at,look,color}…] lists the pictures one by one; grab=1 hands out the posed bodies as plain meshes
//   (tools/bar/people.mjs fills the casino with them)
//   aim=head centres the head (cy is then an offset from it), bg=none leaves the background clear: portraits for the interface
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { Color, CylinderGeometry, Group, HalfFloatType, Mesh, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, Scene, type SkinnedMesh, SpotLight, Vector3, WebGLRenderer } from 'three';
import { DEFAULT_LOOK, type Look } from '../../cosmetics/types';
import type { TokenKind } from '../../engine/types';
import { CAST } from './cast';
import { buildChair } from '../bar/chair';
import { addProps } from './furniture';
import { addThings } from './things';
import { FLAT } from '../bar/scan';
import { surround } from '../bar/surround';
import { FilmEffect } from '../film';
import { lightPerson } from './materials';
import { SHAPES } from './hands';
import { attachBody, buildControl, type Detail, flatColor, loadModel, RIGS } from './model';
import { dress } from './dress';
import { ACTS } from './acts';
import { Actor, setFirstPerson } from './motion';
import type { Rig } from './rig';
import { STANCES, STANDING } from './stances';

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
interface Job { who: string; clip: string; at: number; yaw: number; stance: number; mood: string; mode?: string; look?: Partial<Look>; color?: string }
const jobs: Job[] = q.has('cast') ? (JSON.parse(q.get('cast')!) as Partial<Job>[]).map((j) => ({ who: 'zara', clip: 'none', at: 0.5, yaw: 0, stance: 0, mood: '', ...j })) : [];
const mode = q.get('mode') ?? 'table';
if (!q.has('cast')) for (let again = 0; again < Number(q.get('repeat') ?? 1); again++) for (const who of list('who', 'zara,ruby,brick,vik,odile,lucien')) for (const c of list('clip', 'none@0')) for (const stance of list('stance', '0').map(Number)) for (const mood of list('mood', '')) for (const yaw of yaws) jobs.push({ who, clip: c.split('@')[0].replace('*', who), at: Number(c.split('@')[1] ?? 0.5), yaw, stance, mood });

// A hand held up to look at, palm to the camera or its side (stance=99, stance=98).
for (const j of jobs) if (j.stance >= 98) {
  const set = STANCES[CAST[tokens[j.who]].id].table;
  const side = j.stance === 98;
  set.push({ R: { at: [9, 56, -20], f: [0, 1, 0], p: side ? [-1, 0, 0] : [0, 0, -1], elbow: [16, 44, -10] }, L: { at: [-9, 56, -20], f: [0, 1, 0], p: side ? [1, 0, 0] : [0, 0, -1], elbow: [-16, 44, -10] } });
  j.stance = set.length - 1;
}
const canvas = document.getElementById('c') as HTMLCanvasElement;
const n = cols || Math.min(jobs.length, Math.floor(1800 / W));
const rows = Math.ceil(jobs.length / n);
const clear = q.get('bg') === 'none';
canvas.width = n * W;
canvas.height = rows * H;
const page = canvas.getContext('2d', { willReadFrequently: true })!;
// Every picture goes through the same lens as the game, one at a time.
const gl = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
gl.setPixelRatio(1);
gl.setSize(W, H);
gl.shadowMap.enabled = true;
gl.shadowMap.type = PCFSoftShadowMap;
const bar = await surround(gl);

function stage() {
  const s = new Scene();
  s.environment = bar.texture;
  s.environmentIntensity = Number(q.get('env') ?? 1);
  // The lamp over the table, where it hangs in the game (they face −z, the table's middle is 47 in front of them).
  const key = new SpotLight('#ffe8d0', Math.PI * 60 * 60 * 1.15 * Number(q.get('lamp') ?? 1), 0, 1.2, 0.35, 2);
  key.position.set(0, 98.5, -47.5);
  key.target.position.set(0, 38, -47.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.05;
  key.shadow.radius = 2.4;
  key.shadow.camera.near = 12;
  s.add(key, key.target);
  if (q.get('table') !== '0' && (q.get('mode') ?? 'table') === 'table') {
    const table = new Mesh(new CylinderGeometry(30, 30, 2, 48), new MeshStandardMaterial({ color: '#0c3527', roughness: 1 }));
    table.position.set(0, 37.7, -41);
    s.add(table);
  }
  return s;
}

const labels = document.getElementById('labels')!;
const camera = new PerspectiveCamera(24, W / H, 1, 900);
const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 4 });
const pass = new RenderPass(new Scene(), camera);
composer.addPass(pass);
composer.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, intensity: 0.7, luminanceThreshold: 0.95, luminanceSmoothing: 0.4, radius: 0.7 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), ...(clear ? [] : [new FilmEffect({ vignette: 0.3 })]), new SMAAEffect()));
composer.setSize(W, H);
let errors = 0;
/** Waits until every cloth on stage shows its real weave. */
async function woven(scene: Scene) {
  for (let tries = 0; tries < 100; tries++) {
    let bare = false;
    scene.traverse((o) => (bare ||= ((o as Mesh).material as MeshStandardMaterial | undefined)?.map === FLAT.grey));
    if (!bare) return;
    await new Promise((done) => setTimeout(done, 50));
  }
}

/** A posed body as plain triangles, in the seat's frame: what a renderer that knows nothing of bones can use. */
function grab(rig: Rig, seat: Group, token: TokenKind, look: Look) {
  const out: unknown[] = [];
  const b64 = (a: ArrayBufferView) => {
    const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    let t = '';
    for (let k = 0; k < u.length; k += 0x8000) t += String.fromCharCode(...u.subarray(k, k + 0x8000));
    return btoa(t);
  };
  seat.updateWorldMatrix(true, true);
  const back = seat.matrixWorld.clone().invert();
  const v = new Vector3();
  rig.root.traverseVisible((o) => {
    const m = o as SkinnedMesh;
    if (!m.isMesh || !m.geometry.index) return;
    const g = m.geometry;
    const n = g.getAttribute('position').count;
    const pos = new Float32Array(n * 3);
    const vc = new Float32Array(n * 3).fill(1);
    const uv = new Float32Array(n * 2);
    const col = g.getAttribute('color');
    const tex = g.getAttribute('uv');
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v);
      if (!m.isSkinnedMesh) v.applyMatrix4(m.matrixWorld).applyMatrix4(back);
      v.toArray(pos, i * 3);
      if (col) for (let c = 0; c < 3; c++) vc[i * 3 + c] = col.getComponent(i, c);
      if (tex) for (let c = 0; c < 2; c++) uv[i * 2 + c] = tex.getComponent(i, c);
    }
    const mat = m.isSkinnedMesh ? m.name.split('@')[0] : 'thing';
    const x = m.material as unknown as { color?: Color; metalness?: number; roughness?: number; transparent?: boolean };
    const color = m.isSkinnedMesh ? flatColor(token, look, mat) : (x.color ?? new Color('#888'));
    const tint = mat === 'skin' ? color.clone().multiply(new Color(1 / new Color(RIGS[token].skin).r, 1 / new Color(RIGS[token].skin).g, 1 / new Color(RIGS[token].skin).b)) : color;
    out.push({ mat, color: tint.toArray(), metal: x.metalness ?? 0, rough: x.roughness ?? 0.6, clear: !!x.transparent && !m.isSkinnedMesh, pos: b64(pos), idx: b64(new Uint32Array(g.index!.array)), vc: b64(vc), uv: b64(uv) });
  });
  return out;
}
const grabbed: { who: string; parts: unknown[] }[] = [];
(window as unknown as { __grabbed: unknown }).__grabbed = grabbed;
const figures = new Map<string, { scene: Scene; rig: Rig; seat: Group; home: { L: Vector3; R: Vector3 } }>();
const t0 = performance.now();
for (let i = 0; i < jobs.length; i++) {
  const j = jobs[i];
  try {
    const token = tokens[j.who];
    const wear: Look = { ...look, ...j.look };
    const key = j.who + JSON.stringify(j.look ?? 0);
    const kind = j.mode ?? mode;
    const first = !figures.has(key);
    if (first) {
      const scene = stage();
      const rig = buildControl(token);
      addProps(rig, CAST[token].id);
      addThings(rig, CAST[token].id);
      const seat = new Group();
      seat.add(rig.root);
      scene.add(seat);
      attachBody(rig, await loadModel(token, detail), wear);
      figures.set(key, { scene, rig, seat, home: { L: rig.bones.shoulderL.position.clone(), R: rig.bones.shoulderR.position.clone() } });
    }
    const { scene, rig, seat, home } = figures.get(key)!;
    if (first) await woven(scene);
    rig.bones.shoulderL.position.copy(home.L);
    rig.bones.shoulderR.position.copy(home.R);
    if (first && q.get('chair') !== '0' && kind !== 'stand') scene.add(buildChair());
    if (first && (q.has('look') || j.look)) dress(rig, token, wear, j.color ?? '#ffd23f').update(0, 0);
    for (const o of Object.values(rig.props)) o.visible = false;
    const actor = new Actor(rig, CAST[token], 0);
    actor.holdStance = j.stance;
    rig.firstPerson = fp;
    if (j.mood) actor.feel(j.mood as Parameters<Actor['feel']>[0], 99);
    actor.lap = kind !== 'table';
    actor.standing = kind === 'stand' ? STANDING : 0;
    seat.position.y = actor.standing;
    actor.viewer.set(0, 60, -90);
    actor.dice.set(0, 39, -41);
    actor.actorLook.set(0, 58, -80);
    actor.idleLook = { kind: 'viewer', point: new Vector3(0, 60, -90) };
    Math.random = () => 0.5;
    let t = 0;
    for (let k = 0; k < 20; k++) actor.update(0.03, (t += 0.03), null);
    if (ACTS[j.clip]) {
      actor.play(j.clip, true);
      const steps = Math.max(1, Math.round(j.at / 0.03));
      for (let k = 0; k < steps; k++) actor.update(0.03, (t += 0.03), null);
    }
    if (q.has('grab')) grabbed.push({ who: j.who, parts: grab(rig, seat, token, wear) });
    const m = Math.PI / 180;
    const d = 150 / zoom;
    const at = new Vector3(0, cy, -4);
    const forced = q.get('shape');
    if (forced) {
      const all = forced === 'all' ? Object.keys(SHAPES) : forced.split(',');
      const sh = SHAPES[all[i % all.length] as keyof typeof SHAPES];
      rig.pose.handR.splice(0, 7, ...sh);
      rig.pose.handL.splice(0, 7, ...sh);
      rig.drive?.();
      j.mood = all[i % all.length];
    }
    if (/^hand[LR]$/.test(q.get('aim') ?? '')) {
      rig.root.updateWorldMatrix(true, true);
      const h = rig.bones[q.get('aim') as 'handR'];
      h.localToWorld(at.set(0, -4, -1));
      at.y += Number(q.get('cy') ?? 0);
    }
    if (q.get('aim') === 'head') {
      rig.root.updateWorldMatrix(true, true);
      rig.bones.head.getWorldPosition(at);
      at.y += Number(q.get('cy') ?? 2);
    }
    camera.position.set(at.x + Math.sin(j.yaw * m) * Math.cos(pitch * m) * d, at.y + Math.sin(pitch * m) * d, at.z - Math.cos(j.yaw * m) * Math.cos(pitch * m) * d);
    if (fp) {
      // Through their own eyes, as the game's camera sits.
      camera.position.set(0, 71, 6.5);
      camera.lookAt(0, 38, -46);
      camera.fov = 52;
      setFirstPerson(rig, true);
    } else camera.lookAt(at);
    camera.updateProjectionMatrix();
    (window as unknown as { __probe: unknown }).__probe = { eye: rig.bones.eyeL.rotation.toArray(), neck: rig.bones.neck.rotation.toArray(), head: rig.bones.head.rotation.toArray(), face: { ...rig.pose.face }, eyeAt: rig.bones.eyeL.getWorldPosition(new Vector3()).toArray(), headAt: rig.bones.head.getWorldPosition(new Vector3()).toArray() };
    const x = (i % n) * W;
    const y = Math.floor(i / n) * H;
    const shared = rig.model?.shared;
    if (shared) {
      rig.root.updateWorldMatrix(true, true);
      lightPerson(shared, rig.root, rig.bones.head.getWorldPosition(new Vector3()), Number(q.get('fill') ?? 0.32));
      shared.uKeyColor.value.set('#ffe8d0').lerp(new Color('#ffffff'), 0.82); // as at the table (Characters.tsx)
      shared.uRim.value.set(...((q.get('rim') ?? '1,0.2,0.5').split(',').map(Number) as [number, number, number]), Number(q.get('neon') ?? 0.6));
    }
    pass.mainScene = scene;
    const shot = (color: string) => {
      scene.background = new Color(color);
      composer.render(0.016);
      page.drawImage(gl.domElement, x, y);
      return page.getImageData(x, y, W, H);
    };
    if (clear) {
      // Drawn once on black and once on white: the difference is what can be seen through.
      const k = shot('#000000');
      const w = shot('#ffffff');
      for (let p = 0; p < k.data.length; p += 4) {
        const a = 255 - Math.max(0, Math.min(255, w.data[p + 1] - k.data[p + 1]));
        k.data[p + 3] = a;
        for (let c = 0; c < 3; c++) k.data[p + c] = a ? Math.min(255, (k.data[p + c] * 255) / a) : 0;
      }
      page.putImageData(k, x, y);
    } else shot(q.get('back') ?? '#0d0a0c');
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
