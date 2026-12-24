import { useEffect, useMemo } from 'react';
import { BufferGeometry, CanvasTexture, Float32BufferAttribute, Mesh, MeshStandardMaterial, Shape, ShapeGeometry, SRGBColorSpace, Vector2 } from 'three';
import { FONTS_READY } from '../../fonts';
import { useGame } from '../../store/gameStore';
import { Deco, disposeModel, lit } from '../kit';
import { FRAME_WORLD } from '../layout';
import { FLOOR_Y, TABLE_HALF, TABLE_TOP } from '../lighting';
import { S } from './paint';

// The card table: a square with generous corners, a padded rail in wine leather, a band of wood inlaid with
// brass, and a printed cloth. It takes real light and shadow, because hands, dice and towers fall on it.

/** Half the cloth's width; the rail sits outside it. */
const CLOTH = TABLE_HALF + 0.6;

/** Points round a rounded square with half-width `h` and corner radius `c`, with the direction outward. */
function outline(h: number, c: number, per = 10): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2;
    const sx = [1, -1, -1, 1][k];
    const sz = [1, 1, -1, -1][k];
    for (let i = 0; i <= per; i++) {
      const a = a0 + (i / per) * (Math.PI / 2);
      out.push([sx * (h - c) + Math.cos(a) * c, sz * (h - c) + Math.sin(a) * c, Math.cos(a), Math.sin(a)]);
    }
  }
  return out;
}

/** Sweeps a section of [outward, height] points round the table. */
function rail(section: [number, number][], h: number, c: number, per = 10): BufferGeometry {
  const ring = outline(h, c, per);
  const n = ring.length;
  const m = section.length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const [x, z, ox, oz] of ring) for (const [o, y] of section) pos.push(x + ox * o, y, z + oz * o);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      const b = ((i + 1) % n) * m + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The cloth: deep teal with a border of rays, a compass in each corner and nothing where things must be read. */
function cloth(scale: number): CanvasTexture {
  const N = 2048 * scale;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    const g = c.getContext('2d')!;
    const u = N / (CLOTH * 2);
    g.setTransform(1, 0, 0, 1, N / 2, N / 2);
    g.fillStyle = '#12807a';
    g.fillRect(-N / 2, -N / 2, N, N);
    // Rays from the middle, a shade lighter, stopping at the border.
    g.fillStyle = '#158e87';
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      const b = a + Math.PI / 48;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * N, Math.sin(a) * N);
      g.lineTo(Math.cos(b) * N, Math.sin(b) * N);
      g.fill();
    }
    const square = (h: number, w: number, color: string) => {
      g.strokeStyle = color;
      g.lineWidth = w * u;
      g.strokeRect(-h * u, -h * u, h * 2 * u, h * 2 * u);
    };
    g.fillStyle = '#0c5f5e';
    for (const [x, y, w, h] of [[-CLOTH, -CLOTH, CLOTH * 2, 3], [-CLOTH, CLOTH - 3, CLOTH * 2, 3], [-CLOTH, -CLOTH, 3, CLOTH * 2], [CLOTH - 3, -CLOTH, 3, CLOTH * 2]]) g.fillRect(x * u, y * u, w * u, h * u);
    square(FRAME_WORLD + 0.7, 0.26, '#e8ab3c');
    square(CLOTH - 3, 0.2, '#e8ab3c');
    square(CLOTH - 3.7, 0.09, '#e8ab3c');
    // A bet spot in front of every player, and a compass star between them.
    for (let k = 0; k < 4; k++) {
      g.save();
      g.rotate((k * Math.PI) / 2);
      const at = CLOTH - 4.4;
      g.translate(at * u, at * u);
      g.rotate(-Math.PI / 4);
      for (const [n, r1, r0, col] of [[8, 2.1, 0.9, '#0a4f50'], [4, 2.6, 0.7, '#e8ab3c'], [4, 1.8, 0.45, '#ffd98a']] as const) {
        g.fillStyle = col;
        g.beginPath();
        for (let i = 0; i < n * 2; i++) {
          const a = (i / (n * 2)) * Math.PI * 2;
          const r = (i % 2 ? r0 : r1) * u;
          i ? g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) : g.moveTo(0, -r);
        }
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    t.needsUpdate = true;
  };
  draw();
  void FONTS_READY.then(draw);
  return t;
}

export function Table() {
  const low = useGame((s) => s.settings.quality === 'low');
  const parts = useMemo(() => {
    const d = new Deco();
    const h = CLOTH;
    const c = 9;
    const y = TABLE_TOP;
    const add = (f: 'matte' | 'metal' | 'enamel', col: string, sec: [number, number][], at = h) => d.add(f, col, rail(sec, at, c));
    // Wood round the cloth, with a line of brass on each side.
    add('metal', S.brass, [[-0.35, y - 0.4], [-0.35, y + 0.34], [0.05, y + 0.42], [0.4, y + 0.34], [0.4, y - 0.4]]);
    add('enamel', S.wood, [[0.4, y + 0.22], [3.4, y + 0.42]]);
    add('metal', S.brass, [[3.3, y], [3.3, y + 0.62], [3.75, y + 0.62], [3.75, y]]);
    // The padded rail, fat and round.
    add('enamel', S.wine, Array.from({ length: 11 }, (_, i) => {
      const a = Math.PI - (i / 10) * Math.PI * 1.25;
      return [6 + Math.cos(a) * 2.5, y - 0.1 + Math.sin(a) * 1.75] as [number, number];
    }));
    add('metal', S.brassDeep, [[7.7, y - 1.4], [8.1, y - 1.7], [7.7, y - 2]]);
    // The apron and the pedestal.
    add('enamel', S.wineDeep, [[7.4, y - 1.4], [5.4, y - 6.4], [2, y - 7.4]]);
    add('metal', S.brass, [[5.5, y - 6.2], [5.9, y - 6.8], [5.1, y - 7.2]]);
    d.cyl('enamel', S.wineDeep, 14, 9, 14, 0, y - 21, 0, 16);
    d.cyl('enamel', S.wine, 8, 10, 14, 0, y - 34, 0, 16);
    d.cyl('metal', S.brass, 12, 24, 5, 0, FLOOR_Y, 0, 20);
    d.ring('metal', S.brass, 9.6, 1, 0, y - 21, 0, { rx: Math.PI / 2 });
    // Cup holders and a lamp stud on the wood, one set for each player.
    for (let k = 0; k < 4; k++)
      d.at(0, 0, 0, 1, () => {
        for (const s of [-1, 1]) {
          d.ring('metal', S.brass, 1.35, 0.22, s * 13.5, y + 0.46, h + 1.9, { rx: Math.PI / 2 }, Math.PI * 2, 20);
          d.cyl('matte', S.ink, 1.25, 1.25, 0.05, s * 13.5, y + 0.36, h + 1.9, 20);
        }
        for (const x of [-20, -17.6, 17.6, 20]) d.ball('glow', lit('#ffbf5a', 1.1), 0.3, x, y + 0.45, h + 1.9, 1, 1, 1, 8);
      }, { ry: (k * Math.PI) / 2 });
    const map = cloth(low ? 0.5 : 1);
    // The cloth has the same round corners as the rail that holds it.
    const shape = new Shape(outline(h, c).map(([x, z]) => new Vector2(x, -z)));
    const sheet = new ShapeGeometry(shape).rotateX(-Math.PI / 2);
    const at = sheet.getAttribute('position');
    const uv = sheet.getAttribute('uv');
    for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / (h * 2) + 0.5, 0.5 - at.getZ(i) / (h * 2));
    const top = new Mesh(sheet, new MeshStandardMaterial({ map, roughness: 1 }));
    top.position.y = y + 0.01;
    top.receiveShadow = true;
    return { model: d.build(), top, map };
  }, [low]);
  useEffect(
    () => () => {
      disposeModel(parts.model);
      parts.top.geometry.dispose();
      parts.top.material.dispose();
      parts.map.dispose();
    },
    [parts],
  );
  return (
    <group>
      <primitive object={parts.model} />
      <primitive object={parts.top} />
    </group>
  );
}
