// Eyewear. Built in head space from the eye, nose-bridge and ear landmarks: frames follow the face from bridge to ears.
import { BufferGeometry, Float32BufferAttribute, Shape, Path, Vector3 } from 'three';
import type { Ctx } from './ctx';
import { wrap } from './ctx';
import { blob, mat, place, sweep, TAU, type P2 } from './kit';
import { M } from './mats';
import { slab } from './props';
import { snugX, snugZ } from './ctx';
import type { Wearable } from './types';

type Fn = (c: Ctx) => Wearable;

/** The face surface in front of the eyes, as z at a given x: the bridge sits on the nose and the frame wraps back at the sides. */
interface Face { z0: number; k: number; ex: number; ey: number; e: number }
function faceOf(c: Ctx, k = 0.085, clear = 0.55): Face {
  const f = c.fit;
  const ex = Math.abs(f.eyeR[0]), e = f.eyeRadius;
  const ze = f.eyeR[2] - e - clear;
  const z0 = Math.min(ze - k * ex * ex, f.noseBridge[2] - 0.2);
  return { z0, k, ex, ey: (f.eyeL[1] + f.eyeR[1]) / 2, e };
}
const fz = (F: Face, x: number, dz = 0) => F.z0 + F.k * x * x + dz;
const to3 = (F: Face, x: number, y: number, dz = 0) => new Vector3(x, y, fz(F, x, dz));

/** A closed outline (x, y round the centre) from a function of the angle. */
function outline(fn: (t: number) => P2, n = 48): P2[] {
  return Array.from({ length: n }, (_, i) => fn((i / n) * TAU));
}
const superEllipse = (hw: number, hh: number, p: number, skew = 0) => (t: number): P2 => {
  const c = Math.cos(t), s = Math.sin(t);
  const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * hw, y = Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * hh;
  return [x * (1 + skew * y / hh), y];
};
const heartOutline = (hw: number, hh: number) => (t: number): P2 => {
  const x = 16 * Math.pow(Math.sin(t), 3), y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  return [(x / 17) * hw, ((y + 3) / 16) * hh];
};
const starOutline = (r: number, pts = 5, inner = 0.5) => (t: number): P2 => {
  // piecewise: points at the star tips, rounded by sampling a smooth radius function
  const seg = TAU / pts;
  const k = ((t % seg) + seg) % seg / seg;
  const tri = Math.abs(k - 0.5) * 2; // 1 at the tip, 0 between
  const rr = r * (inner + (1 - inner) * Math.pow(tri, 1.6));
  const a = t + Math.PI / 2 + seg / 2;
  return [Math.cos(a) * rr, Math.sin(a) * rr];
};

/** Fan mesh over a closed outline, curved by the face mapping. */
function lens(F: Face, cx: number, cy: number, pts: P2[], dz = 0, rings = 4): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const n = pts.length;
  for (let r = rings; r >= 0; r--) {
    const k = r / rings;
    for (let i = 0; i < n; i++) {
      const v = to3(F, cx + pts[i][0] * k, cy + pts[i][1] * k, dz);
      pos.push(v.x, v.y, v.z); uv.push(0.5 + pts[i][0] * k * 0.2, 0.5 + pts[i][1] * k * 0.2);
    }
  }
  for (let r = 0; r < rings; r++)
    for (let i = 0; i < n; i++) {
      const a = r * n + i, b = r * n + ((i + 1) % n), c = (r + 1) * n + i, d = (r + 1) * n + ((i + 1) % n);
      ix.push(a, c, b, b, c, d);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // the centre ring collapses to one point: fine
  return g;
}

/** A tube round the outline, following the face. */
function rim(F: Face, cx: number, cy: number, pts: P2[], r: number, squash = 1, dz = 0): BufferGeometry {
  return sweep(pts.map((p) => to3(F, cx + p[0], cy + p[1], dz)), r, { closed: true, sides: 8, samples: pts.length * 2, squash });
}

/** Temple arms from a hinge at the lens edge back over the ear. */
function temples(c: Ctx, F: Face, hingeX: number, hingeY: number, r: number, mat_: ReturnType<typeof M.acetate>, tip = 0.8) {
  const f = c.fit;
  for (const s of [-1, 1]) {
    const ear = s < 0 ? f.eyeL && f.earL : f.earR;
    const hx = s * hingeX;
    const pts = [
      to3(F, hx, hingeY, 0),
      new Vector3(s * (hingeX + 0.5), hingeY + 0.05, fz(F, hingeX) + 0.9),
      new Vector3(s * (Math.max(hingeX + 0.6, c.s.rx * 0.97)), hingeY + 0.15, f.eyeR[2] + 3.2),
      new Vector3(s * Math.abs(ear[0]) * 0.93, ear[1] + 0.9, ear[2] - 0.2),
      new Vector3(s * Math.abs(ear[0]) * 0.9, ear[1] - 0.35, ear[2] + 0.75),
    ];
    c.b.parts.add(mat_, sweep(pts, (t) => r * (1 - 0.25 * t), { sides: 6, samples: 28, squash: 0.8, caps: true }));
    void tip;
  }
}

/** Bridge between the two rims, arching over the nose. */
function bridge(c: Ctx, F: Face, x: number, y: number, r: number, m: ReturnType<typeof M.acetate>, lift = 0.22) {
  const pts = [to3(F, -x, y), to3(F, -x * 0.5, y + lift * 0.8), to3(F, 0, y + lift, -0.05), to3(F, x * 0.5, y + lift * 0.8), to3(F, x, y)];
  c.b.parts.add(m, sweep(pts, r, { sides: 8, samples: 20 }));
}

/** Round shaped frames and tinted lenses: the common recipe. */
function frames(c: Ctx, o: { shape: (t: number) => P2; hw: number; hh: number; rimR: number; rimSquash?: number; rimMat: ReturnType<typeof M.acetate>; lensMat: ReturnType<typeof M.glass>; k?: number; bridgeY?: number; yShift?: number; bridgeR?: number; lensDz?: number }): Face {
  const F = faceOf(c, o.k);
  const pts = outline(o.shape, 56);
  const y = F.ey + (o.yShift ?? 0);
  for (const s of [-1, 1]) {
    c.b.parts.add(o.rimMat, rim(F, s * F.ex, y, pts, o.rimR, o.rimSquash ?? 1));
    c.b.parts.add(o.lensMat, lens(F, s * F.ex, y, pts, o.lensDz ?? 0.02));
  }
  const inner = F.ex - o.hw * 0.9;
  bridge(c, F, Math.max(0.2, inner + 0.15), y + (o.bridgeY ?? 0.1) * o.hh, o.bridgeR ?? o.rimR * 0.9, o.rimMat);
  temples(c, F, F.ex + o.hw - o.rimR * 0.5, y + o.hh * 0.25, o.rimR * 1.15, o.rimMat);
  return F;
}

const shades: Fn = (c) => {
  const e = c.fit.eyeRadius;
  frames(c, { shape: superEllipse(1.72 * e, 1.18 * e, 3.2, 0.16), hw: 1.72 * e, hh: 1.18 * e, rimR: 0.2 * e, rimSquash: 1.25, rimMat: M.acetate('#14100f'), lensMat: M.glass('#2a2c36', 0.6), yShift: 0.1 * e });
  return wrap(c, {}, c.b.group);
};

const hearts: Fn = (c) => {
  const e = c.fit.eyeRadius;
  frames(c, { shape: heartOutline(1.85 * e, 1.55 * e), hw: 1.7 * e, hh: 1.4 * e, rimR: 0.17 * e, rimMat: M.acetate(c.accent), lensMat: M.glass('#ff6f9d', 0.42), yShift: 0.05 * e, bridgeY: 0.45 });
  return wrap(c, {}, c.b.group);
};

const stars: Fn = (c) => {
  const e = c.fit.eyeRadius;
  frames(c, { shape: starOutline(1.95 * e, 5, 0.55), hw: 1.7 * e, hh: 1.7 * e, rimR: 0.17 * e, rimMat: M.gold(), lensMat: M.glass('#ffd94a', 0.4), yShift: -0.02 * e, bridgeY: 0.1 });
  return wrap(c, {}, c.b.group);
};

const nerd: Fn = (c) => {
  const e = c.fit.eyeRadius;
  const F = frames(c, { shape: superEllipse(1.62 * e, 1.22 * e, 5, 0.0), hw: 1.62 * e, hh: 1.22 * e, rimR: 0.3 * e, rimSquash: 0.9, rimMat: M.acetate('#1d1a1c'), lensMat: M.glass('#dfeaf5', 0.2), k: 0.06, yShift: 0.05 * e, bridgeY: 0.45, bridgeR: 0.28 * e });
  // white tape wrapped round the bridge, and a strip on one hinge
  const tape = M.plastic('#efe8d4');
  const y = F.ey + 0.05 * e + 0.45 * 1.22 * e;
  c.b.parts.add(tape, sweep([to3(F, -0.05, y + 0.5 * e, 0.1), to3(F, 0.0, y - 0.5 * e, 0.1)], 0.42 * e, { sides: 10, samples: 6, squash: 0.62, up: new Vector3(1, 0, 0) }));
  c.b.parts.add(tape, place(blob(0.55 * e, 0.3 * e, 0.12 * e, { w: 10, h: 6 }), [F.ex + 1.62 * e + 0.05, F.ey + 0.35 * e, fz(F, F.ex + 1.62 * e) + 0.1], [0, 0.5, 0.2]));
  return wrap(c, {}, c.b.group);
};

/** Flat blocky pieces: each lens block is its own slab turned a little to follow the face. */
function blocky(c: Ctx, o: { hw: number; hh: number; depth: number; frame: ReturnType<typeof M.acetate>; lensMat: (s: number) => ReturnType<typeof M.glass>; frameFor?: (s: number) => ReturnType<typeof M.acetate>; pixel: boolean; border: number }) {
  const F = faceOf(c, 0.08, 0.7);
  const { hw, hh, border: bd } = o;
  for (const s of [-1, 1]) {
    const yaw = -s * Math.atan(2 * F.k * F.ex) * 0.9;
    const sh = new Shape();
    const hole = new Path();
    const step = o.pixel ? 0.45 * F.e : 0;
    const poly = (w: number, h: number, st: number): P2[] => [[-w + st, -h], [w - st, -h], [w - st, -h + st], [w, -h + st], [w, h - st], [w - st, h - st], [w - st, h], [-w + st, h], [-w + st, h - st], [-w, h - st], [-w, -h + st], [-w + st, -h + st]];
    const rr = (w: number, h: number): P2[] => [[-w, -h], [w, -h], [w, h], [-w, h]];
    const outer = o.pixel ? poly(hw, hh, step) : rr(hw, hh);
    outer.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    sh.closePath();
    const inner = o.pixel ? poly(hw - bd, hh - bd, step * 0.7) : rr(hw - bd, hh - bd);
    [...inner].reverse().forEach(([x, y], i) => (i ? hole.lineTo(x, y) : hole.moveTo(x, y)));
    hole.closePath();
    sh.holes.push(hole);
    const g = slab(sh, o.depth, o.pixel ? 0.0001 : 0.05 * F.e, 4);
    const pos: [number, number, number] = [s * F.ex, F.ey, fz(F, F.ex)];
    c.b.parts.add(o.frameFor ? o.frameFor(s) : o.frame, place(g, pos, [0, yaw, 0]));
    const lg = slab((() => { const l = new Shape(); inner.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y))); l.closePath(); return l; })(), 0.04 * F.e, 0.0001, 2);
    c.b.parts.add(o.lensMat(s), place(lg, pos, [0, yaw, 0]));
  }
  // bridge block
  c.b.parts.add(o.frame, place(slab((() => { const b = new Shape(); b.moveTo(-F.ex + hw - 0.1, -0.22 * F.e); b.lineTo(F.ex - hw + 0.1, -0.22 * F.e); b.lineTo(F.ex - hw + 0.1, 0.35 * F.e); b.lineTo(-F.ex + hw - 0.1, 0.35 * F.e); b.closePath(); return b; })(), o.depth, 0.0001, 2), [0, F.ey + hh * 0.3, F.z0 + 0.1]));
  temples(c, F, F.ex + hw, F.ey + hh * 0.2, 0.2 * F.e, o.frame);
  return F;
}

const threeD: Fn = (c) => {
  const e = c.fit.eyeRadius;
  const card = M.plastic('#efe9dc');
  blocky(c, { hw: 1.65 * e, hh: 1.15 * e, depth: 0.14 * e, frame: card, frameFor: (s) => M.plastic(s < 0 ? '#d63a3a' : '#2fb6d6'), lensMat: (s) => M.glass(s < 0 ? '#ff4a4a' : '#3ad8ff', 0.5), pixel: false, border: 0.42 * e });
  return wrap(c, {}, c.b.group);
};

const pixel: Fn = (c) => {
  const e = c.fit.eyeRadius;
  const F = blocky(c, { hw: 1.8 * e, hh: 1.0 * e, depth: 0.45 * e, frame: M.plastic('#101014'), lensMat: () => M.glass('#07070a', 0.6), pixel: true, border: 0.4 * e });
  // little square glints on each lens
  const px = 0.34 * e;
  for (const sd of [-1, 1])
    for (const [gx, gy, w, h] of [[-0.85, 0.38, 2, 1], [-0.85, 0.04, 1, 1], [-0.5, 0.38, 1, 1]] as [number, number, number, number][]) {
      const r = new Shape();
      r.moveTo(0, 0); r.lineTo(px * w, 0); r.lineTo(px * w, px * h); r.lineTo(0, px * h); r.closePath();
      const yaw = -sd * Math.atan(2 * F.k * F.ex) * 0.9;
      c.b.parts.add(M.glow('#ffffff', 1.2), place(slab(r, 0.02, 0.0001, 1), [sd * F.ex + gx * e, F.ey + gy * e, fz(F, F.ex) - 0.3 * e], [0, yaw, 0]));
    }
  void F;
  return wrap(c, {}, c.b.group);
};

const patch: Fn = (c) => {
  const f = c.fit;
  const e = f.eyeRadius;
  const F = faceOf(c, 0.09, 0.45);
  const s = 1; // over the wearer's right eye
  const cx = s * F.ex, cy = F.ey;
  const leather = M.leather('#16110f');
  const bl = blob(1.75 * e, 1.5 * e, 0.5 * e, { w: 24, h: 14, shape: (p) => { p.z *= 1 + 0.0; p.x *= 1 + 0.1 * (p.y > 0 ? 0.6 : 0); } });
  c.b.parts.add(leather, place(bl, [cx, cy - 0.05 * e, fz(F, cx, 0.2)], [0, -s * Math.atan(2 * F.k * cx), -0.12 * s]));
  c.b.parts.add(M.brass(), place(blob(0.22 * e, 0.22 * e, 0.1 * e, { w: 8, h: 6 }), [cx - s * 0.7 * e, cy + 0.5 * e, fz(F, cx, -0.2)]));
  // the cord: round the back of the head, one strap above the ear and one below, crossing at the patch.
  // Brick has no hair to rest it on, so his stays put by force of character.
  if (f.token === 'bars') return wrap(c, {}, c.b.group);
  const a = (dy: number, m: number) => snugX(c, dy) + m, z = (dy: number, m: number) => snugZ(c, dy) + m;
  const loop = (dyFront: number, dyBack: number, th0: number, th1: number, n = 18) =>
    Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1), th = th0 + (th1 - th0) * t;
      const front = Math.max(0, -Math.sin(th));
      const dy = dyBack + (dyFront - dyBack) * front;
      return new Vector3(Math.cos(th) * a(dy, 0.1), c.s.cy + dy, c.s.cz + Math.sin(th) * z(dy, 0.1) + c.s.backPad / 2);
    });
  const dyEye = cy - c.s.cy;
  const up = loop(dyEye + 1.3, c.s.R * 0.35, -1.25, -Math.PI * 1.1, 20);
  const down = loop(dyEye - 0.5, -c.s.R * 0.25, -1.1, 1.9 - Math.PI * 2 + 3.6, 20);
  const cord = M.satin('#0d0b0b');
  c.b.parts.add(cord, sweep([new Vector3(cx - 1.2 * e, cy + 1.0 * e, fz(F, cx - 1.2 * e)), ...up.reverse()], 0.11 * e, { sides: 5, samples: 40 }));
  c.b.parts.add(cord, sweep([new Vector3(cx + 0.9 * e, cy - 0.9 * e, fz(F, cx + 0.9 * e)), ...down], 0.11 * e, { sides: 5, samples: 40 }));
  return wrap(c, {}, c.b.group);
};

const ski: Fn = (c) => {
  const f = c.fit;
  const e = f.eyeRadius;
  const F = faceOf(c, 0.12, 0.9);
  const hw = F.ex + 1.95 * e, hh = 1.7 * e;
  const pts = outline(superEllipse(hw, hh, 3.0, 0), 64);
  const y = F.ey + 0.15 * e;
  const frameMat = M.plastic(c.accent);
  c.b.parts.add(frameMat, sweep(pts.map((p) => to3(F, p[0], y + p[1], 0)), 0.34 * e, { closed: true, sides: 10, samples: 128, squash: 0.85 }));
  c.b.parts.add(M.leather('#1c1c20'), sweep(pts.map((p) => to3(F, p[0] * 0.98, y + p[1] * 0.98, 0.62 * e)), 0.3 * e, { closed: true, sides: 8, samples: 128, squash: 0.7 }));
  c.b.parts.add(mat('skimirror', { color: '#7fb9d4', metalness: 1, roughness: 0.06, clearcoat: 1, transparent: true, opacity: 0.58, depthWrite: false, side: 2, envMapIntensity: 1.6 }), lens(F, 0, y, pts.map((p) => [p[0] * 0.97, p[1] * 0.95] as P2), 0.05, 5));
  // nose gap in the foam, and a wide strap round the head above the ears
  const dy = y - c.s.cy + 0.6 * e;
  // Without hair to lie on, it still has to pass outside the temples.
  const out = 0.28 * e + Math.max(0, 0.13 * c.s.R - c.s.hair);
  const a = snugX(c, dy) + out, zc = snugZ(c, dy) + out;
  const strap: Vector3[] = [to3(F, hw * 0.97, y, 0.1)];
  const ring = (s: number) => Array.from({ length: 9 }, (_, i) => { const th = -Math.PI / 2 + s * (0.75 + (i / 8) * (Math.PI - 0.75)); return new Vector3(Math.cos(th) * a, y + 0.6 * e, c.s.cz + Math.sin(th) * zc + c.s.backPad / 2); });
  const left = [strap[0].clone().setX(-strap[0].x), ...ring(-1)];
  const right = [strap[0], ...ring(1)];
  const band = M.satin('#202026');
  c.b.parts.add(band, sweep(right, 0.34 * e, { sides: 8, samples: 36, squash: 0.35, up: new Vector3(0, 1, 0) }));
  c.b.parts.add(band, sweep(left, 0.34 * e, { sides: 8, samples: 36, squash: 0.35, up: new Vector3(0, 1, 0) }));
  c.b.parts.add(frameMat, sweep([...right.slice(-4)].map((p, i) => p.clone().add(new Vector3(0, 0.001 * i, 0))), 0.1 * e, { sides: 4, samples: 6 }));
  return wrap(c, {}, c.b.group);
};

export function buildEyewear(id: string, c: Ctx): Wearable | null {
  const t: Record<string, Fn> = { shades, hearts, stars, threeD, patch, nerd, pixel, ski };
  return t[id]?.(c) ?? null;
}
