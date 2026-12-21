import { useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { INNER } from './layout';

// The middle of the board: a black marble square framed in gold (the dice land here, so it is flat),
// with a roulette-ring medallion and the name in gold, set in lawns of green felt with marble paths.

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
  // Lawns of deep green felt.
  g.fillStyle = '#0f3a2a';
  g.fillRect(0, 0, S, S);
  for (let n = 0; n < 30000; n++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,20,12,0.35)' : 'rgba(60,140,100,0.12)';
    g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2.5, 1);
  }
  const mid = S / 2;
  const sq = SQUARE * k;
  // Gold-edged paths of cream marble from the medallion to each side.
  const pw = 0.9 * k;
  g.fillStyle = '#e9dfca';
  g.fillRect(mid - pw / 2, 0, pw, S);
  g.fillRect(0, mid - pw / 2, S, pw);
  g.fillStyle = '#c9a04e';
  for (const off of [-pw / 2, pw / 2 - 4]) {
    g.fillRect(mid + off, 0, 4, S);
    g.fillRect(0, mid + off, S, 4);
  }
  // The square: black marble with white veining inside a gold frame.
  g.fillStyle = '#c9a04e';
  g.fillRect(mid - sq, mid - sq, sq * 2, sq * 2);
  g.fillStyle = '#141012';
  g.fillRect(mid - sq + 10, mid - sq + 10, sq * 2 - 20, sq * 2 - 20);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  for (let n = 0; n < 40; n++) {
    g.lineWidth = 1 + rnd() * 2.5;
    g.beginPath();
    let x = mid - sq + rnd() * sq * 2;
    let y = mid - sq + rnd() * sq * 2;
    g.moveTo(x, y);
    for (let j = 0; j < 8; j++) {
      x += (rnd() - 0.3) * 120;
      y += (rnd() - 0.5) * 120;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // The medallion: a roulette ring of red and black pockets round a gold rose, the name in gold.
  g.save();
  g.translate(mid, mid);
  const R = 3.05 * k;
  g.fillStyle = '#c9a04e';
  g.beginPath();
  g.arc(0, 0, R + 18, 0, Math.PI * 2);
  g.fill();
  const n = 36;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, R, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
    g.closePath();
    g.fillStyle = i % 2 ? '#a3121e' : '#151012';
    g.fill();
  }
  g.strokeStyle = '#c9a04e';
  g.lineWidth = 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72);
    g.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    g.stroke();
  }
  g.fillStyle = '#0e2c20';
  g.beginPath();
  g.arc(0, 0, R * 0.72, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#c9a04e';
  g.lineWidth = 8;
  g.stroke();
  // The name round the inside of the ring.
  g.fillStyle = '#e6c272';
  g.font = `800 ${Math.round(0.36 * k)}px "Bricolage Grotesque", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = 'MARKET POWER  \u2605  HIGH ROLLERS  \u2605  ';
  const r2 = R * 0.6;
  let a = -Math.PI / 2 - 0.9;
  for (const ch of text) {
    const w = g.measureText(ch).width;
    const da = (w + 6) / r2;
    g.save();
    g.rotate(a + da / 2);
    g.translate(0, -r2);
    g.fillText(ch, 0, 0);
    g.restore();
    a += da;
  }
  // A gold compass rose at the heart.
  for (let p = 0; p < 8; p++) {
    const long = p % 2 === 0;
    const r = (long ? 1.05 : 0.7) * k;
    g.rotate(Math.PI / 4);
    g.fillStyle = p % 2 ? '#f4dc96' : '#b58a36';
    g.beginPath();
    g.moveTo(0, -r);
    g.lineTo(0.18 * k, 0);
    g.lineTo(0, 0.14 * k);
    g.lineTo(-0.18 * k, 0);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#f4dc96';
  g.beginPath();
  g.arc(0, 0, 0.16 * k, 0, Math.PI * 2);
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
      <meshStandardMaterial map={tex} roughness={0.6} envMapIntensity={1.2} />
    </mesh>
  );
}
