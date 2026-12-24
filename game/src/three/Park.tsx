import { useEffect, useMemo } from 'react';
import { CanvasTexture, Path, Shape, ShapeGeometry, SRGBColorSpace } from 'three';
import { BANK_SPOT, DECK_AT, FUND_SPOT, INNER, WHEEL_R } from './layout';

// The middle of the board: a printed floor of rays and dots inside the brass kerb, round the opening that holds
// the Market Wheel (see Wheel), with a pad for everything that stands in the corners.

function floorTexture(): CanvasTexture {
  const S = 1024;
  const k = S / (INNER * 2);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const mid = S / 2;
  g.fillStyle = '#4a1f74';
  g.fillRect(0, 0, S, S);
  g.translate(mid, mid);
  g.fillStyle = '#5b2a8c';
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * S, Math.sin(a) * S);
    g.lineTo(Math.cos(a + Math.PI / 32) * S, Math.sin(a + Math.PI / 32) * S);
    g.fill();
  }
  // Dots gather in the corners.
  g.fillStyle = '#2a1046';
  for (let y = -40; y <= 40; y++)
    for (let x = -40; x <= 40; x++) {
      const px = x * 13 + (y % 2 ? 6.5 : 0);
      const py = y * 13;
      const r = Math.min(7, Math.max(0, (Math.hypot(px, py) - 430) / 32));
      if (r < 0.7) continue;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
  const pad = (x: number, z: number, r: number, color: string) => {
    for (const [q, col] of [[r + 0.16, '#150c1e'], [r, color], [r - 0.22, '#150c1e'], [r - 0.3, color]] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x * k, z * k, q * k, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (const [x, z, col] of [[DECK_AT[0][0], DECK_AT[0][1], '#e0142f'], [DECK_AT[1][0], DECK_AT[1][1], '#2f62f0'], [FUND_SPOT.x, FUND_SPOT.z, '#35a64a'], [BANK_SPOT.x, BANK_SPOT.z, '#ffbe2e']] as const) pad(x, z, 1.85, col);
  for (const [r, w, col] of [[WHEEL_R + 1.24, 0.2, '#150c1e'], [WHEEL_R + 0.62, 1.2, '#150c1e']] as const) {
    g.strokeStyle = col;
    g.lineWidth = w * k;
    g.beginPath();
    g.arc(0, 0, r * k, 0, Math.PI * 2);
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
  const g = new ShapeGeometry(s, 48);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / (INNER * 2) + 0.5, uv.getY(i) / (INNER * 2) + 0.5);
  return g;
}

export function Park() {
  const tex = useMemo(floorTexture, []);
  const geo = useMemo(floorShape, []);
  useEffect(
    () => () => {
      tex.dispose();
      geo.dispose();
    },
    [tex, geo],
  );
  return (
    <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, 0.035, 0]} receiveShadow>
      <meshStandardMaterial map={tex} roughness={1} />
    </mesh>
  );
}
