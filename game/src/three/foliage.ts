import {
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearMipmapLinearFilter,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three';

// Alpha masking. Leaves, grass, crystal drops and rope fringe are flat cards whose shape comes from the
// alpha of a texture painted on a canvas at load time, cut out per pixel instead of modelled:
// - alpha test (`alphaTest`) discards transparent texels, so cards sort and cast shadows like solid geometry;
// - alpha to coverage (`alphaToCoverage`) turns alpha into an MSAA coverage mask, so cut edges are
//   antialiased wherever the frame buffer is multisampled (high tiers, and the plain low tier);
// - alpha hashing (`alphaHash`) replaces the hard test where a cutout would shimmer (fine fringe).
// Foliage materials also sway (a vertex offset that grows with height above the card's base, phased by
// position: draughts in the hall, a breeze in the model city) and glow when lit from behind (a cheap
// translucency term), and crowns get normals bent away from their centre so they shade like volumes.

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

/** One leaf: a pointed oval with a midrib and a few veins. */
function drawLeaf(g: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, angle: number, tone: string, vein: string) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = tone;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(wid, len * 0.2, wid * 0.9, len * 0.75, 0, len);
  g.bezierCurveTo(-wid * 0.9, len * 0.75, -wid, len * 0.2, 0, 0);
  g.fill();
  g.strokeStyle = vein;
  g.lineWidth = Math.max(1, wid * 0.08);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, len * 0.95);
  for (let k = 1; k < 4; k++) {
    const t = (k / 4) * len;
    g.moveTo(0, t);
    g.lineTo(wid * 0.55, t + len * 0.12);
    g.moveTo(0, t);
    g.lineTo(-wid * 0.55, t + len * 0.12);
  }
  g.stroke();
  g.restore();
}

export type FoliageKind = 'spray' | 'frond' | 'grass' | 'crystal' | 'fringe';
const cache = new Map<FoliageKind, CanvasTexture>();

/**
 * Atlases, painted once. `spray`: a twig with small leaves (model trees and hedges); `frond`: a palm frond
 * (potted palms in the lounge); `grass`: a tuft of blades; `crystal`: a cut-glass drop with facets and a
 * glint (chandeliers); `fringe`: a row of silk tassel threads (velvet rope ends).
 */
export function foliageTexture(kind: FoliageKind): CanvasTexture {
  const hit = cache.get(kind);
  if (hit) return hit;
  let t: CanvasTexture;
  if (kind === 'spray') {
    t = canvasTexture(256, 256, (g) => {
      const rnd = rng(11);
      g.strokeStyle = '#5b4632';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(128, 250);
      g.quadraticCurveTo(120, 140, 132, 30);
      g.stroke();
      const tones = ['#4e8a3a', '#5f9d45', '#3f7a31', '#6aa84f', '#558f3c'];
      for (let k = 0; k < 28; k++) {
        const along = 26 + rnd() * 206;
        const side = rnd() < 0.5 ? -1 : 1;
        const x = 128 + (rnd() - 0.5) * 34;
        drawLeaf(g, x, along, 44 + rnd() * 30, 15 + rnd() * 9, side * (0.6 + rnd() * 1.4) + Math.PI, tones[k % tones.length], 'rgba(200,235,160,0.35)');
      }
    });
  } else if (kind === 'frond') {
    t = canvasTexture(256, 512, (g) => {
      const rnd = rng(23);
      g.strokeStyle = '#5d6b33';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(128, 510);
      g.quadraticCurveTo(140, 260, 120, 8);
      g.stroke();
      for (let k = 0; k < 34; k++) {
        const y = 20 + k * 14;
        const x = 128 + 10 * Math.sin(k * 0.21) - k * 0.2;
        const len = 120 * Math.sin(((k + 2) / 37) * Math.PI) + 20;
        for (const side of [-1, 1]) {
          const tone = ['#2f6a35', '#3a7a3c', '#2a5e30'][(k + (side > 0 ? 1 : 0)) % 3];
          drawLeaf(g, x, y, len, 8 + rnd() * 3, side * (1.15 + rnd() * 0.25), tone, 'rgba(180,220,150,0.4)');
        }
      }
    });
  } else if (kind === 'grass') {
    t = canvasTexture(128, 128, (g) => {
      const rnd = rng(37);
      for (let k = 0; k < 34; k++) {
        const x = 20 + rnd() * 88;
        const lean = (rnd() - 0.5) * 50;
        const h = 60 + rnd() * 64;
        const tone = ['#5c9a3f', '#4c8a35', '#79b257', '#6aa64b'][k % 4];
        const grad = g.createLinearGradient(0, 128, 0, 128 - h);
        grad.addColorStop(0, '#3d6e2a');
        grad.addColorStop(1, tone);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(x - 3, 128);
        g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h);
        g.quadraticCurveTo(x + lean * 0.3 + 2, 128 - h * 0.6, x + 3, 128);
        g.fill();
      }
    });
  } else if (kind === 'crystal') {
    t = canvasTexture(64, 128, (g) => {
      // A teardrop with bevelled facets: bright edges, a dark core and a star glint.
      g.beginPath();
      g.moveTo(32, 4);
      g.bezierCurveTo(58, 56, 56, 100, 32, 124);
      g.bezierCurveTo(8, 100, 6, 56, 32, 4);
      const grad = g.createLinearGradient(0, 0, 64, 0);
      grad.addColorStop(0, '#f4fbff');
      grad.addColorStop(0.35, '#9fb7cc');
      grad.addColorStop(0.5, '#e8f6ff');
      grad.addColorStop(0.65, '#8aa3ba');
      grad.addColorStop(1, '#ffffff');
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(32, 10);
      g.lineTo(32, 118);
      g.moveTo(18, 70);
      g.lineTo(46, 70);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,1)';
      g.beginPath();
      g.arc(26, 52, 5, 0, Math.PI * 2);
      g.fill();
    });
  } else {
    t = canvasTexture(128, 64, (g) => {
      const rnd = rng(41);
      for (let k = 0; k < 60; k++) {
        const x = 2 + (k / 60) * 124 + (rnd() - 0.5) * 1.5;
        g.strokeStyle = k % 3 ? '#c7a23d' : '#e6c766';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x, 0);
        g.quadraticCurveTo(x + (rnd() - 0.5) * 3, 30, x + (rnd() - 0.5) * 4, 52 + rnd() * 12);
        g.stroke();
      }
      g.fillStyle = '#d8b44e';
      g.fillRect(0, 0, 128, 7);
    });
  }
  cache.set(kind, t);
  return t;
}

/** Shared wind clock, advanced by World every frame. */
export const windUniforms = { uWindTime: { value: 0 }, uWindStrength: { value: 1 } };

/**
 * Adds sway and translucency to a standard material. `sway` scales the offset with the square of the
 * distance from the card's anchor (local (0, baseY, 0)); `translucency` is how much light from above
 * glows through.
 */
export function windPatch(shader: WebGLProgramParametersWithUniforms, sway: number, translucency: number, baseY = -1) {
  Object.assign(shader.uniforms, windUniforms);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float uWindTime;
      uniform float uWindStrength;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        vec3 anchor = modelMatrix[3].xyz;
        #ifdef USE_INSTANCING
          anchor += instanceMatrix[3].xyz;
        #endif
        float ph = dot(anchor.xz, vec2(1.7, 2.3)) + position.x * 3.1 + position.z * 2.7;
        float gust = 0.6 + 0.4 * sin(uWindTime * 0.35 + anchor.x * 0.05);
        float h = length(position - vec3(0.0, ${baseY.toFixed(3)}, 0.0));
        float bend = h * h * ${sway.toFixed(4)} * uWindStrength * gust;
        transformed.x += bend * (sin(uWindTime * 1.9 + ph) * 0.7 + sin(uWindTime * 4.3 + ph * 1.7) * 0.3);
        transformed.z += bend * (cos(uWindTime * 1.6 + ph * 1.3) * 0.5);
      }`,
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_end>',
    `#include <lights_fragment_end>
      {
        // Light glowing through the leaf from the lamps above: strongest looking up through it.
        vec3 upView = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
        float through = pow( saturate( dot( -normalize( vViewPosition ), upView ) ), 2.0 );
        float wrap = saturate( dot( -normal, upView ) * 0.5 + 0.5 );
        reflectedLight.indirectDiffuse += diffuseColor.rgb * ${translucency.toFixed(3)} * ( through * 1.6 + wrap * 0.3 ) * vec3( 1.0, 0.92, 0.7 );
      }`,
  );
}

export interface FoliageOptions {
  kind: FoliageKind;
  color?: string;
  sway?: number;
  translucency?: number;
  roughness?: number;
  /** Hashed alpha instead of a hard test (for fine fringe that would shimmer). */
  hashed?: boolean;
  /** Local y of the anchor the sway pivots on (crowns: -1, tufts and fronds: 0). */
  base?: number;
}

const mats = new Map<string, MeshStandardMaterial>();

/** A cached alpha-masked material: alpha test plus alpha to coverage (or alpha hash), double sided. */
export function foliageMaterial({ kind, color = '#ffffff', sway = 0.04, translucency = 0.4, roughness = 0.75, hashed = false, base = -1 }: FoliageOptions): MeshStandardMaterial {
  const key = `${kind}|${color}|${sway}|${translucency}|${roughness}|${hashed}|${base}`;
  const hit = mats.get(key);
  if (hit) return hit;
  const m = new MeshStandardMaterial({ map: foliageTexture(kind), color: new Color(color), roughness, metalness: 0, side: DoubleSide });
  if (hashed) {
    m.alphaHash = true;
  } else {
    m.alphaTest = 0.5;
    m.alphaToCoverage = true;
  }
  if (sway > 0 || translucency > 0) {
    m.onBeforeCompile = (shader) => windPatch(shader, sway, translucency, base);
    m.customProgramCacheKey = () => `mp-foliage-${sway}-${translucency}-${base}`;
  }
  mats.set(key, m);
  return m;
}

/**
 * A crown of leaf cards: `n` quads scattered through a unit sphere (scale it per instance), each facing a
 * random way, normals bent outward from the centre so the crown shades softly like a volume. The crown
 * spans y in [-1, 1]: sway grows from its bottom.
 */
export function crownGeometry(n: number, seed: number, card = 0.62): BufferGeometry {
  const rnd = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const c = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  for (let i = 0; i < n; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = Math.pow(rnd(), 0.45) * 0.74;
    const s = Math.sqrt(1 - u * u);
    c.set(Math.cos(th) * s * r, u * r * 0.9, Math.sin(th) * s * r);
    const yaw = rnd() * Math.PI * 2;
    const tilt = (rnd() - 0.5) * 1.3;
    a.set(Math.cos(yaw), 0, Math.sin(yaw)).multiplyScalar(card / 2);
    b.set(-Math.sin(yaw) * Math.sin(tilt), Math.cos(tilt), Math.cos(yaw) * Math.sin(tilt)).multiplyScalar(card / 2);
    const base = pos.length / 3;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const px = c.x + a.x * sx + b.x * sy;
      const py = c.y + a.y * sx + b.y * sy;
      const pz = c.z + a.z * sx + b.z * sy;
      pos.push(px, py, pz);
      const ny = py * 0.8 + 0.3;
      const nl = Math.hypot(px, ny, pz) || 1;
      nor.push(px / nl, ny / nl, pz / nl);
      uv.push((sx + 1) / 2, (sy + 1) / 2);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.shared = true;
  return g;
}

/** A tuft: three crossed unit cards standing on y = 0 (scale per instance). */
export function tuftGeometry(): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const dx = Math.cos(a) * 0.5;
    const dz = Math.sin(a) * 0.5;
    const base = pos.length / 3;
    pos.push(-dx, 0, -dz, dx, 0, dz, dx, 1, dz, -dx, 1, -dz);
    for (let q = 0; q < 4; q++) nor.push(0, 1, 0);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.userData.shared = true;
  return g;
}

/** A frond fan: `n` long cards radiating from the origin and arching outward (a palm's crown). */
export function frondGeometry(n: number, seed: number, len = 1, width = 0.36): BufferGeometry {
  const rnd = rng(seed);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const segs = 4;
  for (let i = 0; i < n; i++) {
    const yaw = (i / n) * Math.PI * 2 + rnd() * 0.5;
    const lift = 0.5 + rnd() * 0.7;
    const dx = Math.cos(yaw);
    const dz = Math.sin(yaw);
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      // Arching: rises, then droops toward the tip.
      const r = t * len;
      const y = Math.sin(t * Math.PI * 0.85) * lift * len * 0.45 - t * t * 0.25 * len;
      for (const side of [-1, 1]) {
        const w = width * 0.5 * side * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.9 + 0.2));
        pos.push(dx * r - dz * w, y, dz * r + dx * w);
        nor.push(dx * 0.3, 0.95, dz * 0.3);
        uv.push(side < 0 ? 0 : 1, 1 - t);
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.userData.shared = true;
  return g;
}
