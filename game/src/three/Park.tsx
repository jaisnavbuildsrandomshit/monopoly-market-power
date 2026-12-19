import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, CylinderGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D, SRGBColorSpace, Vector3 } from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

/** A lumpy tree crown: an icosphere pushed in and out a little. */
function crownGeometry() {
  // Welded first, so the lumps shade smoothly instead of as facets.
  const geo = mergeVertices(new IcosahedronGeometry(0.8, 3));
  const pos = geo.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const bump = 1 + 0.13 * Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 - v.y * 2.2);
    v.multiplyScalar(bump);
    v.y *= 0.92;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Tree positions along the grass ring, clear of the paths and of the props in the corners. */
function treeSpots(): { x: number; z: number; s: number }[] {
  const out: { x: number; z: number; s: number }[] = [];
  const ring = (SQUARE + INNER) / 2;
  let seed = 31;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let side = 0; side < 4; side++) {
    for (let t = -5.4; t <= 5.41; t += 1.8) {
      if (Math.abs(t) < 1) continue;
      const a = t + (rnd() - 0.5) * 0.4;
      const b = ring + (rnd() - 0.5) * 0.5;
      const [x, z] = side === 0 ? [a, b] : side === 1 ? [-b, a] : side === 2 ? [a, -b] : [b, a];
      out.push({ x, z, s: 0.5 + rnd() * 0.22 });
    }
  }
  return out;
}

export function Park() {
  const tex = useMemo(squareTexture, []);
  const crown = useMemo(crownGeometry, []);
  const trunk = useMemo(() => new CylinderGeometry(0.08, 0.12, 0.9, 7).translate(0, 0.45, 0), []);
  const spots = useMemo(treeSpots, []);
  const crowns = useRef<InstancedMesh>(null);
  const trunks = useRef<InstancedMesh>(null);
  const crownMat = useMemo(() => new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }), []);
  const trunkMat = useMemo(() => new MeshStandardMaterial({ color: '#6b4a32', roughness: 0.9 }), []);

  useLayoutEffect(() => {
    const cm = crowns.current;
    const tm = trunks.current;
    if (!cm || !tm) return;
    const o = new Object3D();
    const greens = ['#4f8f3a', '#5fa045', '#3f7d35', '#6aa84f', '#578f3c'].map((h) => new Color(h));
    spots.forEach((p, k) => {
      o.position.set(p.x, 0.04, p.z);
      o.rotation.set(0, k * 1.3, 0);
      o.scale.setScalar(p.s);
      o.updateMatrix();
      tm.setMatrixAt(k, o.matrix);
      o.position.set(p.x, 0.04 + 1.35 * p.s, p.z);
      o.scale.set(p.s, p.s * (0.95 + (k % 3) * 0.08), p.s);
      o.updateMatrix();
      cm.setMatrixAt(k, o.matrix);
      cm.setColorAt(k, greens[k % greens.length]);
    });
    cm.instanceMatrix.needsUpdate = true;
    tm.instanceMatrix.needsUpdate = true;
    if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
  }, [spots]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.035, 0]} receiveShadow>
        <planeGeometry args={[INNER * 2 - 0.3, INNER * 2 - 0.3]} />
        <meshStandardMaterial map={tex} roughness={0.92} />
      </mesh>
      <instancedMesh ref={trunks} args={[trunk, trunkMat, spots.length]} castShadow receiveShadow />
      <instancedMesh ref={crowns} args={[crown, crownMat, spots.length]} castShadow receiveShadow />
    </group>
  );
}
