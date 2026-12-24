import { useEffect, useMemo } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshPhysicalMaterial, Object3D, Shape, ShapeGeometry, TorusGeometry, Vector2 } from 'three';
import { FLOOR_Y, TABLE_HALF, TABLE_TOP } from '../lighting';
import { M } from './air';
import { scanned } from './scan';

// The card table: worn baize, a padded leather rail with a row of brass nails, a walnut apron on a heavy column.

/** Half the cloth's width; the rail sits outside it. */
const CLOTH = TABLE_HALF + 0.6;

/** Points round a rounded square with half-width `h` and corner radius `c`, with the direction outward and the way gone. */
function outline(h: number, c: number, per = 14): [number, number, number, number, number][] {
  const out: [number, number, number, number, number][] = [];
  let gone = 0;
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2;
    const sx = [1, -1, -1, 1][k];
    const sz = [1, 1, -1, -1][k];
    for (let i = 0; i <= per; i++) {
      const a = a0 + (i / per) * (Math.PI / 2);
      const x = sx * (h - c) + Math.cos(a) * c;
      const z = sz * (h - c) + Math.sin(a) * c;
      const last = out[out.length - 1];
      if (last) gone += Math.hypot(x - last[0], z - last[1]);
      out.push([x, z, Math.cos(a), Math.sin(a), gone]);
    }
  }
  const [x, z, ox, oz] = out[0];
  const e = out[out.length - 1];
  out.push([x, z, ox, oz, gone + Math.hypot(x - e[0], z - e[1])]);
  return out;
}

/** Sweeps a section of [outward, height] points round the table; texture units are centimetres of material. */
function rail(section: [number, number][], h: number, c: number): BufferGeometry {
  const ring = outline(h, c);
  const m = section.length;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const cm = 100 / M;
  for (const [x, z, ox, oz, s] of ring) {
    let v = 0;
    section.forEach(([o, y], j) => {
      if (j) v += Math.hypot(o - section[j - 1][0], y - section[j - 1][1]);
      pos.push(x + ox * o, y, z + oz * o);
      uv.push(s * cm, v * cm);
    });
  }
  for (let i = 0; i < ring.length - 1; i++)
    for (let j = 0; j < m - 1; j++) {
      const a = i * m + j;
      const b = (i + 1) * m + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // The seam shares its normals.
  const n = g.getAttribute('normal');
  for (let j = 0; j < m; j++) {
    const e = (ring.length - 1) * m + j;
    const v = [0, 1, 2].map((k) => n.array[j * 3 + k] + n.array[e * 3 + k]);
    const l = Math.hypot(...v) || 1;
    n.setXYZ(j, v[0] / l, v[1] / l, v[2] / l);
    n.setXYZ(e, v[0] / l, v[1] / l, v[2] / l);
  }
  return g;
}

/** A cushion's cross-section: up from the cloth, over, and down to the apron. */
function cushion(w: number, up: number, down: number, n = 14): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (i / n) * Math.PI * 1.12;
    out.push([w / 2 + (Math.cos(a) * w) / 2, TABLE_TOP + 0.1 + Math.sin(a) * (a > 0 ? up : down)]);
  }
  return out;
}

export function Table() {
  const root = useMemo(() => {
    const o = new Object3D();
    const add = (g: BufferGeometry, m: MeshPhysicalMaterial, cast = true) => {
      const x = new Mesh(g, m);
      x.castShadow = cast;
      x.receiveShadow = true;
      o.add(x);
      return x;
    };
    const h = CLOTH;
    const c = 13;
    // Baize, with the nap lying a little differently here and there.
    const s = new Shape(outline(h, c).map(([x, z]) => new Vector2(x, -z)));
    const sheet = new ShapeGeometry(s).rotateX(-Math.PI / 2);
    const at = sheet.getAttribute('position');
    const uv = sheet.getAttribute('uv');
    for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) * 100) / M, (-at.getZ(i) * 100) / M);
    const baize = scanned('wool', { repeat: [1 / 21, 1 / 21], color: '#0c3527', depth: 1.2, roughness: 1.1, sheen: 0.55, sheenRoughness: 0.55, sheenColor: new Color('#3f8f70') });
    const packed = baize.onBeforeCompile;
    baize.onBeforeCompile = (p, r) => {
      packed.call(baize, p, r);
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;\nfloat bh(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}\nfloat bn(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(bh(i),bh(i+vec2(1,0)),f.x),mix(bh(i+vec2(0,1)),bh(i+vec2(1,1)),f.x),f.y);}').replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float worn = bn(vSpot * 0.11) * 0.6 + bn(vSpot * 0.37 + 4.0) * 0.4;
          float ring = smoothstep(26.0, 31.0, max(abs(vSpot.x), abs(vSpot.y)));
          diffuseColor.rgb *= mix(0.74, 1.22, worn) * mix(1.0, 0.72, ring);
          // Old drink rings and a chalky scuff or two.
          for (int k = 0; k < 4; k++) { vec2 p = vec2(bh(vec2(float(k), 3.0)), bh(vec2(float(k), 7.0))) * 50.0 - 25.0; float d = abs(length(vSpot - p) - 1.75); diffuseColor.rgb *= 1.0 - 0.30 * smoothstep(0.28, 0.05, d) * bn(vSpot * 1.7 + float(k)); }
        }`,
      );
    };
    baize.customProgramCacheKey = () => 'baize';
    const cloth = add(sheet, baize, false);
    cloth.position.y = TABLE_TOP;
    // Leather rail, brass nails, walnut below.
    const hide = scanned('leather', { repeat: [1 / 30, 1 / 30], color: '#2a120c', depth: 1.5, roughness: 0.82, clearcoat: 0.22, clearcoatRoughness: 0.36, envMapIntensity: 1.1 });
    add(rail(cushion(7.2, 1.35, 1.5), h - 0.3, c), hide);
    const wood = scanned('walnut', { repeat: [1 / 80, 1 / 80], color: '#8a5a3c', depth: 0.7, roughness: 0.75, clearcoat: 0.55, clearcoatRoughness: 0.16 });
    add(rail([[6.6, TABLE_TOP - 0.6], [6.9, TABLE_TOP - 1.1], [6.9, TABLE_TOP - 6.2], [6.3, TABLE_TOP - 6.9], [2.0, TABLE_TOP - 7.0]], h - 0.3, c), wood);
    const brass = new MeshPhysicalMaterial({ color: '#c8964a', metalness: 1, roughness: 0.3 });
    add(rail([[7.0, TABLE_TOP - 1.0], [7.35, TABLE_TOP - 1.25], [7.35, TABLE_TOP - 1.6], [7.0, TABLE_TOP - 1.85]], h - 0.3, c), brass);
    // Four sunk brass cups.
    const well = new MeshPhysicalMaterial({ color: '#0a0706', roughness: 0.7 });
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const r = new Mesh(new TorusGeometry(1.85, 0.28, 10, 32).rotateX(Math.PI / 2), brass);
      r.position.set(sx * (h - 3.9), TABLE_TOP + 0.12, sz * (h - 3.9));
      r.castShadow = r.receiveShadow = true;
      const d = new Mesh(new TorusGeometry(0.86, 0.9, 2, 24).rotateX(Math.PI / 2).scale(1, 0.01, 1), well);
      d.position.copy(r.position).y -= 0.06;
      o.add(r, d);
    }
    // The column and its foot, mostly in the dark.
    const post = new Mesh(rail([[0, TABLE_TOP - 6], [0, FLOOR_Y + 5], [5, FLOOR_Y + 2.5], [6, FLOOR_Y + 0.4], [6, FLOOR_Y]], 8, 3), wood);
    o.add(post);
    return o;
  }, []);
  useEffect(
    () => () =>
      root.traverse((x) => {
        const m = x as Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        (m.material as MeshPhysicalMaterial).dispose();
      }),
    [root],
  );
  return <primitive object={root} />;
}
