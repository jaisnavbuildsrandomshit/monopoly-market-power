import { useMemo } from 'react';
import { CanvasTexture, Path, Shape, ShapeGeometry, SRGBColorSpace } from 'three';
import { INNER, WHEEL_R } from './layout';

// The middle of the board: a quiet floor of dark felt inside a thin gold frame, round the opening that
// holds the Market Wheel (see Wheel).

function floorTexture(): CanvasTexture {
  const S = 2048;
  const k = S / (INNER * 2);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  let seed = 9;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  g.fillStyle = '#0c2e22';
  g.fillRect(0, 0, S, S);
  for (let n = 0; n < 30000; n++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,18,10,0.35)' : 'rgba(60,140,100,0.1)';
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.5, 1);
  }
  const mid = S / 2;
  g.strokeStyle = '#a88440';
  // A double frame just inside the kerb.
  for (const [inset, width] of [
    [0.42, 7],
    [0.62, 3],
  ]) {
    const d = inset * k;
    g.lineWidth = width;
    g.strokeRect(d, d, S - d * 2, S - d * 2);
  }
  // A deco fan in each corner, opening toward the middle.
  for (const [cx, cy, from] of [
    [0, 0, 0],
    [S, 0, Math.PI / 2],
    [S, S, Math.PI],
    [0, S, Math.PI * 1.5],
  ]) {
    g.lineWidth = 3;
    for (const r of [1.5, 2.3, 3.1]) {
      g.beginPath();
      g.arc(cx, cy, r * k, from, from + Math.PI / 2);
      g.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const a = from + (i / 8) * (Math.PI / 2);
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * 1.5 * k, cy + Math.sin(a) * 1.5 * k);
      g.lineTo(cx + Math.cos(a) * 3.1 * k, cy + Math.sin(a) * 3.1 * k);
      g.stroke();
    }
  }
  // Gold round the opening.
  for (const [r, width] of [
    [WHEEL_R + 0.12, 14],
    [WHEEL_R + 0.34, 4],
  ]) {
    g.lineWidth = width;
    g.beginPath();
    g.arc(mid, mid, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function floorShape(): ShapeGeometry {
  const a = INNER - 0.15;
  const s = new Shape();
  s.moveTo(-a, -a).lineTo(a, -a).lineTo(a, a).lineTo(-a, a).closePath();
  s.holes.push(new Path().absarc(0, 0, WHEEL_R, 0, Math.PI * 2, true));
  const g = new ShapeGeometry(s, 64);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (INNER * 2) + 0.5, uv.getY(i) / (INNER * 2) + 0.5);
  return g;
}

export function Park() {
  // Lamps and topiary are part of the street layer.
  const tex = useMemo(floorTexture, []);
  const geo = useMemo(floorShape, []);
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, 0.035, 0]} receiveShadow>
      <meshStandardMaterial map={tex} roughness={0.6} envMapIntensity={1.2} />
    </mesh>
  );
}
