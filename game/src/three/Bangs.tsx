import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, CustomBlending, Group, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, SRGBColorSpace, Vector3, ZeroFactor } from 'three';
import type { GameEvent } from '../engine/types';
import { FONTS_READY } from '../fonts';
import { onGameEvent, useGame } from '../store/gameStore';
import { headWorld } from './CameraRig';
import { INKED } from './ink/inked';
import { POSES, toWorld } from './layout';

// The noises. When something happens it says so, in letters you could trip over: KA-CHING!, SOLD!, ZAP!
// Each is a jagged burst with a word in it that slams down where it happened, shivers and is gone.

const INK = '#150c1e';
const W = 512;
const H = 288;

interface Bang {
  word: string;
  /** Burst, its edge and the word. */
  burst: string;
  edge: string;
  text: string;
}
const RED: Omit<Bang, 'word'> = { burst: '#e0142f', edge: '#ffd23f', text: '#ffffff' };
const SUN: Omit<Bang, 'word'> = { burst: '#ffd23f', edge: '#ffffff', text: '#e0142f' };
const BLUE: Omit<Bang, 'word'> = { burst: '#2f62f0', edge: '#ffffff', text: '#ffd23f' };
const PINK: Omit<Bang, 'word'> = { burst: '#f5358c', edge: '#ffffff', text: '#ffffff' };

const made = new Map<string, CanvasTexture>();
function texture(b: Bang): CanvasTexture {
  let t = made.get(b.word);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const tex = (t = new CanvasTexture(c));
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  made.set(b.word, tex);
  const draw = () => {
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, W, H);
    let seed = b.word.length * 977 + b.word.charCodeAt(0);
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spikes = Array.from({ length: 36 }, (_, k) => (k % 2 ? 0.7 : 0.9 + rnd() * 0.14));
    const star = (grow: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      spikes.forEach((r, k) => {
        const a = (k / 36) * Math.PI * 2;
        g.lineTo(W / 2 + Math.cos(a) * (W / 2 - 22 + grow) * r, H / 2 + Math.sin(a) * (H / 2 - 22 + grow) * r);
      });
      g.closePath();
      g.fill();
    };
    star(16, INK);
    star(0, b.edge);
    star(-22, b.burst);
    g.translate(W / 2, H / 2 + 6);
    g.rotate(-0.09);
    let size = 150;
    g.font = `400 ${size}px "Bangers", "Anton", sans-serif`;
    while (g.measureText(b.word).width > W * 0.74 && size > 40) g.font = `400 ${(size -= 4)}px "Bangers", "Anton", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.lineWidth = size * 0.2;
    g.strokeText(b.word, 0, 0);
    g.strokeText(b.word, 5, 9);
    g.fillStyle = b.text;
    g.fillText(b.word, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    tex.needsUpdate = true;
  };
  draw();
  void FONTS_READY.then(draw);
  return tex;
}

const POOL = 5;
const LIFE = 1.15;

interface Shot {
  mesh: Mesh;
  t: number;
  /** Not before this many seconds have passed. */
  wait: number;
  size: number;
  spin: number;
  at: Vector3;
}

const over = (space: number, y: number) => toWorld(new Vector3(POSES[space].x, y, POSES[space].z));
const TRICK: Record<string, Bang> = {
  lunch: { word: 'YOINK!', ...SUN },
  jet: { word: 'ZOOM!', ...BLUE },
  blackout: { word: 'ZAP!', ...SUN },
  takeover: { word: 'SNATCH!', ...PINK },
  hype: { word: 'WOW!', ...PINK },
  audit: { word: 'BUSTED!', ...RED },
  lawyer: { word: 'OBJECTION!', ...BLUE },
};

/** What a moment sounds like, where, how large and how late. */
function soundOf(e: GameEvent): { bang: Bang; at: Vector3; size: number; wait?: number } | null {
  // In front of their chest, so the word never hides a face or runs off the top of the page.
  const head = (p: number) => {
    const h = headWorld[p % 4];
    const r = Math.max(1, Math.hypot(h.x, h.z));
    return new Vector3(h.x * (1 - 11 / r), h.y - 13, h.z * (1 - 11 / r));
  };
  switch (e.t) {
    case 'buy':
      return { bang: { word: 'SOLD!', ...SUN }, at: over(e.space, 4), size: 9 };
    case 'auction':
      return e.winner === null ? null : { bang: { word: 'GOING… GONE!', ...SUN }, at: over(e.space, 4.5), size: 11 };
    case 'build':
      return { bang: { word: 'KA-BUILD!', ...BLUE }, at: over(e.space, 5), size: 9.5 };
    case 'pay':
      if (typeof e.to === 'number' && e.amount >= 40) return { bang: { word: 'KA-CHING!', ...SUN }, at: head(e.to), size: Math.min(15, 8 + e.amount / 60) };
      return e.amount >= 100 && typeof e.from === 'number' ? { bang: { word: 'OUCH!', ...RED }, at: head(e.from), size: 9 } : null;
    case 'monopoly':
      return { bang: { word: 'MONOPOLY!', ...PINK }, at: new Vector3(0, 13, 0), size: 26 };
    case 'trick':
      return TRICK[e.trick] ? { bang: TRICK[e.trick], at: typeof e.space === 'number' ? over(e.space, 5) : head(typeof e.target === 'number' ? e.target : e.player), size: 14 } : null;
    case 'court':
      return { bang: { word: 'BUSTED!', ...RED }, at: head(e.player), size: 13 };
    case 'bankrupt':
      return { bang: { word: 'BUST!', ...RED }, at: head(e.player), size: 16 };
    case 'gameOver':
      return e.winner === null ? null : { bang: { word: 'WINNER!', ...SUN }, at: head(e.winner), size: 18 };
    default:
      return null;
  }
}

export function Bangs() {
  const view = useThree((s) => s.camera);
  const { root, shots } = useMemo(() => {
    const root = new Group();
    const geo = new PlaneGeometry(1, H / W);
    const shots: Shot[] = Array.from({ length: POOL }, () => {
      const mat = new MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
      // It covers whatever ink lies under it: the pen must not draw through the paper.
      mat.blending = CustomBlending;
      mat.blendSrcAlpha = INKED.value ? ZeroFactor : OneFactor;
      mat.blendDstAlpha = OneMinusSrcAlphaFactor;
      const mesh = new Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 60;
      root.add(mesh);
      return { mesh, t: LIFE, wait: 0, size: 1, spin: 0, at: new Vector3() };
    });
    return { root, shots };
  }, []);
  useEffect(
    () => () => {
      shots[0].mesh.geometry.dispose();
      for (const s of shots) (s.mesh.material as MeshBasicMaterial).dispose();
    },
    [shots],
  );
  useEffect(
    () =>
      onGameEvent((e, when) => {
        if (when !== 'start') return;
        const s = soundOf(e);
        if (!s) return;
        const shot = shots.reduce((a, b) => (b.t > a.t ? b : a));
        const mat = shot.mesh.material as MeshBasicMaterial;
        mat.map = texture(s.bang);
        mat.needsUpdate = true;
        shot.at.copy(s.at);
        shot.size = s.size;
        shot.wait = s.wait ?? (e.t === 'pay' ? 0.35 : 0.08);
        shot.t = 0;
        shot.spin = (Math.random() - 0.5) * 0.4;
      }),
    [shots],
  );
  const dir = useMemo(() => new Vector3(), []);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const calm = useGame.getState().settings.reduceMotion;
    for (const s of shots) {
      if (s.t >= LIFE) {
        s.mesh.visible = false;
        continue;
      }
      if (s.wait > 0) {
        s.wait -= dt;
        continue;
      }
      s.t += dt;
      const p = s.t / LIFE;
      // Slams down from twice its size, shivers, then falls away.
      const land = Math.min(1, s.t / 0.13);
      const grow = calm ? 1 : 1 + (1 - land) ** 2 * 1.1 + (land === 1 ? Math.sin(s.t * 42) * 0.05 * Math.max(0, 1 - s.t * 2.6) : 0);
      const out = Math.max(0, (p - 0.78) / 0.22);
      s.mesh.visible = true;
      s.mesh.position.copy(s.at);
      s.mesh.position.y += calm ? 0 : p * 2.2;
      s.mesh.quaternion.copy(view.quaternion);
      s.mesh.rotateZ(s.spin * (calm ? 0.4 : 1 - out * 0.6));
      // The same size on the page whether it happens here or across the table, up to a point.
      const far = dir.copy(s.at).sub(view.position).length();
      const k = s.size * Math.min(1.5, Math.max(0.55, far / 60)) * grow * (1 - out * 0.7);
      s.mesh.scale.set(k, k, 1);
      (s.mesh.material as MeshBasicMaterial).opacity = Math.min(1, s.t / 0.05) * (1 - out);
    }
  });
  return <primitive object={root} />;
}
