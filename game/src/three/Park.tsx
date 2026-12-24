import { useEffect, useMemo } from 'react';
import { CanvasTexture, MeshPhysicalMaterial, Path, Shape, ShapeGeometry, SRGBColorSpace } from 'three';
import ebonyUrl from '../assets/scan/ebony.d.webp?url';
import walnutUrl from '../assets/scan/walnut.d.webp?url';
import { BANK_SPOT, DECK_AT, FUND_SPOT, INNER, WHEEL_R } from './layout';

// The middle of the board: a sunburst of walnut and ebony veneer, let in with brass lines, round the opening that
// holds the Market Wheel (see Wheel), with a ring for everything that stands in the corners.

const S = 1536;
const RAYS = 48;
const BRASS = '#d2a45a';

const image = (url: string) =>
  new Promise<HTMLImageElement>((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = fail;
    i.src = url;
  });

/** The floor as a picture, and what it is made of (roughness in green, metal in blue). */
function marquetry() {
  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    return c;
  };
  const wood = canvas();
  const stuff = canvas();
  const map = new CanvasTexture(wood);
  map.colorSpace = SRGBColorSpace;
  const made = new CanvasTexture(stuff);
  for (const t of [map, made]) t.anisotropy = 8;
  const k = S / (INNER * 2);
  const mid = S / 2;
  const brass = (draw: (g: CanvasRenderingContext2D) => void) => {
    for (const [c, col] of [[wood, BRASS], [stuff, '#0046ff']] as const) {
      const g = c.getContext('2d')!;
      g.strokeStyle = g.fillStyle = col;
      draw(g);
    }
  };
  const draw = (dark?: HTMLImageElement, light?: HTMLImageElement) => {
    const g = wood.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#1d1511';
    g.fillRect(0, 0, S, S);
    const q = stuff.getContext('2d')!;
    q.fillStyle = '#006400';
    q.fillRect(0, 0, S, S);
    // Every ray is cut from its own piece, the grain running out from the middle.
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2;
      g.save();
      g.beginPath();
      g.moveTo(mid, mid);
      g.lineTo(mid + Math.cos(a) * S, mid + Math.sin(a) * S);
      g.lineTo(mid + Math.cos(a + (Math.PI * 2) / RAYS) * S, mid + Math.sin(a + (Math.PI * 2) / RAYS) * S);
      g.clip();
      g.translate(mid, mid);
      g.rotate(a + Math.PI / RAYS);
      const im = i % 2 ? dark : light;
      if (im) {
        const s = (S * 0.8) / im.width;
        g.scale(s, s);
        g.drawImage(im, 0, -((i * 137) % (im.height - 300)) - 150);
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = i % 2 ? 'rgb(64,54,48)' : 'rgb(112,74,50)';
      g.fillRect(0, 0, S, S);
      g.restore();
    }
    // A frame of plain dark veneer, then the brass.
    const m = 0.62 * k;
    g.save();
    g.beginPath();
    g.rect(0, 0, S, S);
    g.rect(m, m, S - 2 * m, S - 2 * m);
    g.clip('evenodd');
    if (dark) g.drawImage(dark, 0, 0, S, S);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgb(58,48,42)';
    g.fillRect(0, 0, S, S);
    g.restore();
    brass((c) => {
      c.lineWidth = 0.055 * k;
      c.strokeRect(m, m, S - 2 * m, S - 2 * m);
      c.lineWidth = 0.03 * k;
      c.strokeRect(m - 0.17 * k, m - 0.17 * k, S - 2 * m + 0.34 * k, S - 2 * m + 0.34 * k);
      for (const [r, w] of [[WHEEL_R + 0.34, 0.09], [WHEEL_R + 0.56, 0.03]]) {
        c.lineWidth = w * k;
        c.beginPath();
        c.arc(mid, mid, r * k, 0, Math.PI * 2);
        c.stroke();
      }
    });
    // A disc of ebony ringed with brass under everything that stands in a corner.
    for (const { x, z } of [{ x: DECK_AT[0][0], z: DECK_AT[0][1] }, { x: DECK_AT[1][0], z: DECK_AT[1][1] }, FUND_SPOT, BANK_SPOT]) {
      const X = mid + x * k;
      const Z = mid + z * k;
      g.save();
      g.beginPath();
      g.arc(X, Z, 1.85 * k, 0, Math.PI * 2);
      g.clip();
      if (dark) g.drawImage(dark, X - 2 * k, Z - 2 * k, 4 * k, 4 * k);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(56,46,40)';
      g.fillRect(X - 2 * k, Z - 2 * k, 4 * k, 4 * k);
      g.restore();
      brass((c) => {
        for (const [r, w] of [[1.85, 0.07], [1.68, 0.025]]) {
          c.lineWidth = w * k;
          c.beginPath();
          c.arc(X, Z, r * k, 0, Math.PI * 2);
          c.stroke();
        }
      });
    }
    map.needsUpdate = made.needsUpdate = true;
  };
  draw();
  void Promise.all([image(ebonyUrl), image(walnutUrl)]).then(([a, b]) => draw(a, b));
  return { map, made };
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
  const geo = useMemo(floorShape, []);
  const { mat, map, made } = useMemo(() => {
    const t = marquetry();
    return { ...t, mat: new MeshPhysicalMaterial({ map: t.map, roughnessMap: t.made, metalnessMap: t.made, roughness: 1, metalness: 1, clearcoat: 0.6, clearcoatRoughness: 0.12 }) };
  }, []);
  useEffect(
    () => () => {
      for (const x of [mat, map, made, geo]) x.dispose();
    },
    [mat, map, made, geo],
  );
  return <mesh geometry={geo} material={mat} rotation-x={-Math.PI / 2} position={[0, 0.035, 0]} receiveShadow />;
}
