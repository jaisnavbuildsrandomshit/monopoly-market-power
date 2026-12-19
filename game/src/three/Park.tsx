import { useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { INNER } from './layout';

// The middle of the board: a paved town square (the dice land here, so it is flat) with a compass-rose
// inlay, ringed by grass, gravel paths and a row of trees.

const SQUARE = 6.9;

function squareTexture(): CanvasTexture {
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
  // Grass.
  g.fillStyle = '#6aa64b';
  g.fillRect(0, 0, S, S);
  const greens = ['#5b9741', '#7cb85a', '#4f8b39', '#8fc66a'];
  for (let n = 0; n < 26000; n++) {
    g.fillStyle = greens[n % 4];
    g.globalAlpha = 0.25 + rnd() * 0.35;
    g.fillRect(rnd() * S, rnd() * S, 2 + rnd() * 3, 2 + rnd() * 3);
  }
  g.globalAlpha = 1;
  const mid = S / 2;
  const sq = SQUARE * k;
  // Gravel paths from the square to the kerb on each side.
  g.fillStyle = '#cbbfa6';
  const pw = 0.9 * k;
  g.fillRect(mid - pw / 2, 0, pw, S);
  g.fillRect(0, mid - pw / 2, S, pw);
  for (let n = 0; n < 9000; n++) {
    const along = rnd() * S;
    const across = (rnd() - 0.5) * pw;
    g.fillStyle = rnd() < 0.5 ? '#b3a68b' : '#ddd3bd';
    g.globalAlpha = 0.5;
    if (n % 2) g.fillRect(mid + across, along, 2, 2);
    else g.fillRect(along, mid + across, 2, 2);
  }
  g.globalAlpha = 1;
  // The paved square: flagstones with a darker border.
  g.fillStyle = '#9c9488';
  g.fillRect(mid - sq, mid - sq, sq * 2, sq * 2);
  const inner = sq - 0.28 * k;
  const stone = 0.92 * k;
  for (let y = mid - inner; y < mid + inner; y += stone) {
    for (let x = mid - inner; x < mid + inner; x += stone) {
      const t = 186 + Math.round(rnd() * 22);
      g.fillStyle = `rgb(${t},${t - 6},${t - 16})`;
      g.fillRect(x + 1.5, y + 1.5, Math.min(stone, mid + inner - x) - 3, Math.min(stone, mid + inner - y) - 3);
    }
  }
  // Compass rose.
  g.save();
  g.translate(mid, mid);
  g.fillStyle = '#b9b1a3';
  g.beginPath();
  g.arc(0, 0, 2.2 * k, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#7d7466';
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, 0, 2.05 * k, 0, Math.PI * 2);
  g.stroke();
  for (let p = 0; p < 8; p++) {
    const long = p % 2 === 0;
    const r = (long ? 1.95 : 1.25) * k;
    g.rotate(Math.PI / 4);
    g.fillStyle = p % 2 ? '#e8e2d6' : '#6f665a';
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(0.26 * k, 0);
    g.lineTo(0, 0.2 * k);
    g.lineTo(-0.26 * k, 0);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#d4a84f';
  g.beginPath();
  g.arc(0, 0, 0.22 * k, 0, Math.PI * 2);
  g.fill();
  g.restore();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function Park() {
  // The square and its lawns; trees, hedges, benches and people are part of the street layer.
  const tex = useMemo(squareTexture, []);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.035, 0]} receiveShadow>
      <planeGeometry args={[INNER * 2 - 0.3, INNER * 2 - 0.3]} />
      <meshStandardMaterial map={tex} roughness={0.92} />
    </mesh>
  );
}
