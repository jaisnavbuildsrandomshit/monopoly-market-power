// Auras: one Points (or one InstancedMesh for banknotes) each, at most 60 particles, drifting round the head and shoulders.
// They stay out of the middle of the face: particles keep clear of the front, and the front of every orbit dips below the chin.
import { AdditiveBlending, Color, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, BufferGeometry, InstancedMesh, Matrix4, MeshStandardMaterial, NormalBlending, PlaneGeometry, Points, Quaternion, ShaderMaterial, Euler, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Ctx } from './ctx';
import { wrap } from './ctx';
import { rng, smooth, TAU } from './kit';
import { noteMap } from './tex';
import type { Wearable } from './types';

type Shape = 'dot' | 'glint' | 'heart' | 'star' | 'puff' | 'ember';
const SHAPE_ID: Record<Shape, number> = { dot: 0, glint: 1, heart: 2, star: 3, puff: 4, ember: 5 };

function pointsMaterial(shape: Shape, additive: boolean) {
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    uniforms: { uH: { value: 600 }, uShape: { value: SHAPE_ID[shape] } },
    vertexShader: `
      attribute float aSize; attribute float aAlpha; attribute float aRot; attribute vec3 aColor;
      varying float vA; varying float vR; varying vec3 vC; uniform float uH;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, aSize * projectionMatrix[1][1] * uH * 0.5 / max(0.001, -mv.z));
        vA = aAlpha; vR = aRot; vC = aColor;
      }`,
    fragmentShader: `
      varying float vA; varying float vR; varying vec3 vC; uniform float uShape;
      float sdHeart(vec2 p) {
        p.x = abs(p.x); p.y += 0.55;
        if (p.y + p.x > 1.0) return sqrt(dot(p - vec2(0.25, 0.75), p - vec2(0.25, 0.75))) - 0.35355339;
        return sqrt(min(dot(p - vec2(0.0, 1.0), p - vec2(0.0, 1.0)), dot(p - 0.5 * max(p.x + p.y, 0.0), p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
      }
      float sdStar(vec2 p, float r, float rf) {
        const vec2 k1 = vec2(0.809016994375, -0.587785252292);
        const vec2 k2 = vec2(-k1.x, k1.y);
        p.x = abs(p.x);
        p -= 2.0 * max(dot(k1, p), 0.0) * k1;
        p -= 2.0 * max(dot(k2, p), 0.0) * k2;
        p.x = abs(p.x); p.y -= r;
        vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0, 1);
        float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
        return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
      }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
        float c = cos(vR), s = sin(vR);
        vec2 p = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
        float a = 0.0; vec3 col = vC;
        int sh = int(uShape + 0.5);
        if (sh == 0) { float d = length(p); a = smoothstep(1.0, 0.0, d); a *= a; }
        else if (sh == 1) { float d = length(p); float cross = max(0.0, 1.0 - abs(p.x) * 7.0) * max(0.0, 1.0 - abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 7.0) * max(0.0, 1.0 - abs(p.x)); a = clamp(cross * cross + smoothstep(0.35, 0.0, d) * 0.9, 0.0, 1.0); col = mix(vC, vec3(1.0), smoothstep(0.4, 0.0, d)); }
        else if (sh == 2) { float d = sdHeart(p * 0.95 + vec2(0.0, 0.05)); a = smoothstep(0.04, -0.02, d); col = vC * (1.0 - 0.35 * smoothstep(0.0, -0.5, d)) + vec3(0.25) * smoothstep(-0.05, -0.22, d) * 0.0 + vec3(1.0, 0.8, 0.85) * smoothstep(0.35, 0.8, 1.0 - length(p - vec2(-0.35, 0.3)) ) * 0.35; }
        else if (sh == 3) { float d = sdStar(p * 1.1, 0.8, 0.45); a = smoothstep(0.03, -0.03, d); col = vC * (1.0 + 0.4 * smoothstep(0.0, -0.4, d)); }
        else if (sh == 4) { float n = noise(p * 2.6 + vR * 3.0) * 0.6 + noise(p * 5.0 + 4.0) * 0.4; float d = length(p) + (n - 0.5) * 0.7; a = smoothstep(0.95, 0.35, d); col = vC * (0.8 + 0.3 * n); }
        else { float d = length(p); a = smoothstep(1.0, 0.0, d); a = a * a * a; col = mix(vC, vec3(1.0, 0.9, 0.6), smoothstep(0.35, 0.0, d)); }
        a *= vA;
        if (a < 0.003) discard;
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  m.toneMapped = true;
  return m;
}

interface P { a0: number; rad: number; y0: number; rise: number; sp: number; size: number; ph: number; spin: number; col: Color; seed: number }

/** Builds one Points object whose particles are placed each frame by `place(p, t, out)` (returns alpha and size scale). */
function system(c: Ctx, o: { n: number; shape: Shape; additive: boolean; colors: string[]; size: number; make: (i: number, r: () => number) => Partial<P>; place: (p: P, t: number, out: Vector3) => [number, number] }, seed: number) {
  const r = rng(seed);
  const list: P[] = [];
  for (let i = 0; i < o.n; i++) {
    const base: P = { a0: r() * TAU, rad: 1, y0: 0, rise: 0.3, sp: 0.3, size: o.size * (0.6 + r() * 0.8), ph: r(), spin: r() * TAU, col: new Color(o.colors[i % o.colors.length]), seed: r() };
    list.push({ ...base, ...o.make(i, r) });
  }
  const n = Math.min(60, o.n);
  const geo = new BufferGeometry();
  const pos = new Float32Array(n * 3), size = new Float32Array(n), alpha = new Float32Array(n), rot = new Float32Array(n), col = new Float32Array(n * 3);
  const aPos = new Float32BufferAttribute(pos, 3).setUsage(DynamicDrawUsage), aSize = new Float32BufferAttribute(size, 1).setUsage(DynamicDrawUsage);
  const aAlpha = new Float32BufferAttribute(alpha, 1).setUsage(DynamicDrawUsage), aRot = new Float32BufferAttribute(rot, 1).setUsage(DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aSize', aSize);
  geo.setAttribute('aAlpha', aAlpha);
  geo.setAttribute('aRot', aRot);
  list.forEach((p, i) => { col[i * 3] = p.col.r; col[i * 3 + 1] = p.col.g; col[i * 3 + 2] = p.col.b; });
  geo.setAttribute('aColor', new Float32BufferAttribute(col, 3));
  geo.boundingSphere = null;
  const mat = pointsMaterial(o.shape, o.additive);
  const tmp = new Vector2();
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  pts.onBeforeRender = (renderer: WebGLRenderer) => { mat.uniforms.uH.value = renderer.getDrawingBufferSize(tmp).y; };
  const v = new Vector3();
  const step = (t: number) => {
    list.forEach((p, i) => {
      const [al, sz] = o.place(p, t, v);
      aPos.setXYZ(i, v.x, v.y, v.z);
      aAlpha.setX(i, al); aSize.setX(i, p.size * sz); aRot.setX(i, p.spin);
    });
    aPos.needsUpdate = aSize.needsUpdate = aAlpha.needsUpdate = aRot.needsUpdate = true;
  };
  step(0);
  c.b.group.add(pts);
  c.b.updaters.push((_dt, t) => step(t));
  c.b.extra.push({ dispose: () => mat.dispose() });
  return pts;
}

/** A point on a cylinder round the head that stays clear of the face: the front is pushed out and down. */
function around(c: Ctx, a: number, rad: number, y: number, v: Vector3) {
  const s = c.s;
  const front = Math.max(0, -Math.sin(a));
  const clear = 1 + 0.9 * Math.pow(front, 1.3);
  v.set(Math.cos(a) * (s.rx + s.hair) * rad * clear, y - front * front * 0.5 * s.R, s.cz + Math.sin(a) * (s.rz + s.hair) * rad * clear);
}

const sparkle = (c: Ctx): Wearable => {
  const { s } = c;
  system(c, {
    n: 40, shape: 'glint', additive: true, colors: ['#fff2b8', '#ffffff', '#ffd36b', '#cfe6ff'], size: c.u * 1.1,
    make: (_i, r) => ({ rad: 1.3 + r() * 0.5, y0: -s.R * 0.8 + r() * s.R * 3.0, rise: 0.25 + r() * 0.3, sp: 0.15 + r() * 0.25 }),
    place: (p, t, out) => {
      const life = (p.ph + t * p.sp * 0.4) % 1;
      const y = p.y0 + (life * p.rise * s.R * 3.2) % (s.R * 3.4);
      around(c, p.a0 + t * p.sp, p.rad, s.cy - s.R * 1.2 + (y + s.R * 3.4) % (s.R * 3.4), out);
      const tw = 0.5 + 0.5 * Math.sin(t * (2.5 + p.seed * 3) + p.seed * 20);
      return [tw * smooth(0, 0.12, life) * (1 - smooth(0.7, 1, life)), 0.5 + tw * 0.8];
    },
  }, 2);
  return wrap(c, {}, c.b.group);
};

const hearts = (c: Ctx): Wearable => {
  const { s } = c;
  system(c, {
    n: 22, shape: 'heart', additive: false, colors: ['#ff4f81', '#ff7aa2', '#e8396b', '#ffa0bd'], size: c.u * 1.5,
    make: (_i, r) => ({ rad: 1.35 + r() * 0.6, rise: 0.5 + r() * 0.5, sp: 0.2 + r() * 0.3 }),
    place: (p, t, out) => {
      const life = (p.ph + t * 0.09 * (0.6 + p.sp)) % 1;
      const a = p.a0 + Math.sin(t * 0.7 + p.seed * 9) * 0.35 + life * 0.8;
      around(c, a, p.rad + life * 0.15, s.cy - s.R * 1.6 + life * s.R * 4.2, out);
      out.x += Math.sin(t * 1.3 + p.seed * 30) * 0.18 * s.R;
      return [0.95 * smooth(0, 0.14, life) * (1 - smooth(0.72, 1, life)), 0.6 + 0.4 * smooth(0, 0.3, life)];
    },
  }, 3);
  return wrap(c, {}, c.b.group);
};

const stars = (c: Ctx): Wearable => {
  const { s } = c;
  system(c, {
    n: 18, shape: 'star', additive: false, colors: ['#ffd23f', '#ffe27a', '#ffbf1f'], size: c.u * 1.5,
    make: (i, r) => ({ rad: 1.45 + (i % 3) * 0.12, y0: (r() - 0.5) * s.R * 1.2, sp: (0.45 + r() * 0.2) * (i % 2 ? 1 : -1) }),
    place: (p, t, out) => {
      const a = p.a0 + t * p.sp;
      // a tilted wreath: the front of the orbit dips under the chin, the back rises over the crown
      const tilt = Math.sin(a) * 0.9;
      around(c, a, p.rad, s.cy + s.R * 0.45 + p.y0 + tilt * s.R * 0.9, out);
      p.spin = t * (0.8 + p.seed) + p.seed * 6;
      return [0.95, 0.8 + 0.25 * Math.sin(t * 3 + p.seed * 20)];
    },
  }, 4);
  return wrap(c, {}, c.b.group);
};

const embers = (c: Ctx): Wearable => {
  const { s } = c;
  system(c, {
    n: 48, shape: 'ember', additive: true, colors: ['#ff7a1c', '#ffb02e', '#ff4a12', '#ffd36b'], size: c.u * 1.4,
    make: (_i, r) => ({ rad: 1.1 + r() * 0.9, sp: 0.3 + r() * 0.5, rise: 0.4 + r() * 0.6 }),
    place: (p, t, out) => {
      const life = (p.ph + t * 0.12 * p.rise) % 1;
      const a = p.a0 + life * 1.6 + Math.sin(t * 2 + p.seed * 50) * 0.15;
      around(c, a, p.rad, s.cy - s.R * 2.2 + life * s.R * 5.0, out);
      out.x += Math.sin(t * 3 + p.seed * 17) * 0.12 * s.R;
      return [(0.7 + 0.3 * Math.sin(t * 9 + p.seed * 40)) * smooth(0, 0.1, life) * (1 - smooth(0.55, 1, life)), 0.9 - 0.5 * life];
    },
  }, 5);
  return wrap(c, {}, c.b.group);
};

const smoke = (c: Ctx): Wearable => {
  const { s, fit } = c;
  const mouth = new Vector3(...fit.mouth);
  system(c, {
    n: 26, shape: 'puff', additive: false, colors: ['#cfcdd2', '#b8b6bd', '#e2e0e4'], size: c.u * 2.6,
    make: (_i, r) => ({ rise: 0.7 + r() * 0.5, sp: r() }),
    place: (p, t, out) => {
      const life = (p.ph + t * 0.1 * p.rise) % 1;
      // curls up from the corner of the mouth, away to the wearer's right of the face, and spreads as it climbs
      const k = life * life * 0.5 + life * 0.5;
      out.set(mouth.x + s.rx * (1.15 + k * 1.1) + Math.sin(life * 7 + p.seed * 12) * 0.12 * s.R, mouth.y + life * s.R * 3.6, mouth.z + s.rz * (0.5 + life * 1.0) + Math.cos(life * 5 + p.seed * 9) * 0.1 * s.R);
      p.spin = p.seed * 6 + life * 1.5;
      return [0.5 * smooth(0, 0.12, life) * (1 - smooth(0.55, 1, life)), 0.35 + life * 1.5];
    },
  }, 6);
  return wrap(c, {}, c.b.group);
};

const money = (c: Ctx): Wearable => {
  const { s } = c;
  const n = 16;
  const geo = new PlaneGeometry(1, 0.46, 6, 3);
  const p = geo.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.07 * Math.sin(p.getX(i) * 4.5));
  geo.computeVertexNormals();
  const material = new MeshStandardMaterial({ map: noteMap(), side: DoubleSide, roughness: 0.7, metalness: 0.0 });
  const mesh = new InstancedMesh(geo, material, n);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  const r = rng(9);
  const items = Array.from({ length: n }, () => ({ a0: r() * TAU, y0: (r() - 0.5) * s.R * 1.8, sp: 0.2 + r() * 0.15, rad: 1.5 + r() * 0.5, w: r() * 6, tw: 0.5 + r(), sz: c.u * (2.1 + r() * 0.5) }));
  const m = new Matrix4(), q = new Quaternion(), e = new Euler(), sc = new Vector3(), v = new Vector3();
  const step = (t: number) => {
    items.forEach((it, i) => {
      const a = it.a0 + t * it.sp;
      const tilt = Math.sin(a) * 0.85;
      around(c, a, it.rad, s.cy + s.R * 0.2 + it.y0 + tilt * s.R * 0.8 + Math.sin(t * 0.8 + it.w) * 0.2 * s.R, v);
      e.set(Math.sin(t * it.tw + it.w) * 0.7 + 0.3, a * -1 + Math.PI / 2 + Math.sin(t * 0.6 + it.w) * 0.5, Math.cos(t * it.tw * 0.8 + it.w) * 0.5);
      q.setFromEuler(e);
      sc.setScalar(it.sz);
      m.compose(v, q, sc);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  step(0);
  c.b.group.add(mesh);
  c.b.updaters.push((_dt, t) => step(t));
  c.b.extra.push({ dispose: () => material.dispose() });
  return wrap(c, {}, c.b.group);
};

export function buildAura(id: string, c: Ctx): Wearable | null {
  const t: Record<string, (c: Ctx) => Wearable> = { sparkle, money, hearts, smoke, stars, embers };
  return t[id]?.(c) ?? null;
}
