// Animal heads: funny, a bit grubby, with a jaw that opens, eyelids that close and brows that move.
// Each is a handful of merged meshes: fur body (vertex-coloured markings), glossy bits (eyes, nose, teeth), a jaw, two lids, two brows.
import { BufferGeometry, Color, Group, Mesh, Quaternion, SphereGeometry, Vector3 } from 'three';
import type { Ctx } from './ctx';
import { wrap } from './ctx';
import { blob, loft, noise3, paint, Parts, place, rng, scaleUV, smooth, spline, sweep, TAU, type P2 } from './kit';
import { M } from './mats';
import { tuft } from './props';
import type { FaceValues, Wearable } from './types';

type ColorFn = (p: Vector3) => Color;
const col = (s: string) => new Color(s);
const mix = (a: Color, b: Color, t: number) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));
const bell = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));

/** Head-local measurements: origin at the skull centre, -z forward. */
function dims(c: Ctx) {
  const f = c.fit, s = c.s;
  const L = (p: number[]) => new Vector3(p[0], p[1] - s.cy, p[2] - s.cz);
  const eye = L(f.eyeR), mouth = L(f.mouth), chin = L(f.chin), nose = L(f.noseTip), bridge = L(f.noseBridge);
  const neck = L(f.neckCenter);
  return { R: s.R, u: s.R / 4, rx: s.rx, rz: s.rz, eye, ex: Math.abs(eye.x), er: f.eyeRadius, mouth, chin, nose, bridge, neck, nrx: f.neckRadiusX, nrz: f.neckRadiusZ, L, ear: L(f.earR) };
}
type D = ReturnType<typeof dims>;

class Rig {
  fur = new Parts();
  gloss = new Parts();
  jawFur = new Parts();
  jawGloss = new Parts();
  cloth = new Parts();
  jaw = new Group();
  lids: { g: Group; open: number; shut: number }[] = [];
  brows: { g: Group; side: number; y: number }[] = [];
  d: D;
  constructor(public c: Ctx, public body: ReturnType<typeof M.fur>) {
    this.d = dims(c);
  }
}

/** A tuft oriented along `dir`, root at `p`, curling back and down the way fur lies. */
function tuftAt(len: number, w: number, p: Vector3, dir: Vector3, c0: Color, c1: Color, bend = 0.35): BufferGeometry {
  const g = tuft(len, w, '#' + c0.getHexString(), '#' + c1.getHexString(), bend);
  const dn = dir.clone().normalize();
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dn);
  // roll so the curl points along the fur flow (back and down)
  const zAxis = new Vector3(0, 0, 1).applyQuaternion(q);
  const want = new Vector3(0, -0.35, 1);
  want.addScaledVector(dn, -want.dot(dn)).normalize();
  const ang = Math.atan2(new Vector3().crossVectors(zAxis, want).dot(dn), zAxis.dot(want));
  g.applyQuaternion(new Quaternion().setFromAxisAngle(dn, ang).multiply(q));
  g.translate(p.x, p.y, p.z);
  return g;
}

/** Scatter fur tufts on an ellipsoid (centre, radii) where `want` says so; fur flows back and down. */
function scatter(r: Rig, o: { centre: [number, number, number]; radii: [number, number, number]; count: number; len: number; w: number; want: (p: Vector3, d: Vector3) => number; color: ColorFn; tip?: (p: Vector3) => Color; seed: number; flow?: [number, number, number]; parts?: Parts }) {
  const rd = rng(o.seed);
  const ctr = new Vector3(...o.centre);
  let made = 0, tries = 0;
  const flow = new Vector3(...(o.flow ?? [0, -0.35, 0.55]));
  while (made < o.count && tries < o.count * 30) {
    tries++;
    const d = new Vector3(rd() * 2 - 1, rd() * 2 - 1, rd() * 2 - 1);
    if (d.lengthSq() > 1 || d.lengthSq() < 0.05) continue;
    d.normalize();
    const p = new Vector3(d.x * o.radii[0], d.y * o.radii[1], d.z * o.radii[2]).add(ctr);
    if (rd() > o.want(p, d)) continue;
    const n = new Vector3(d.x / o.radii[0], d.y / o.radii[1], d.z / o.radii[2]).normalize();
    const dir = n.clone().multiplyScalar(0.9).add(flow.clone().multiplyScalar(0.9 + rd() * 0.5)).add(new Vector3(rd() - 0.5, rd() - 0.5, rd() - 0.5).multiplyScalar(0.25));
    const base = o.color(p);
    const tip = o.tip ? o.tip(p) : mix(base, col('#ffffff'), 0.1);
    (o.parts ?? r.fur).add(r.body, tuftAt(o.len * (0.7 + rd() * 0.6), o.w, p.clone().addScaledVector(n, -o.w * 0.4), dir, base.multiplyScalar(0.97), tip));
    made++;
  }
}

/** Cranium-like lump: displaced ellipsoid with painted markings. */
function lump(r: Rig, o: { rx: number; ry: number; rz: number; pos: [number, number, number]; color: ColorFn; bump?: (d: Vector3, p: Vector3) => number; shape?: (p: Vector3, d: Vector3) => void; w?: number; h?: number; into?: Parts }): BufferGeometry {
  const pos = new Vector3(...o.pos);
  const g = blob(o.rx, o.ry, o.rz, { w: o.w ?? 40, h: o.h ?? 26, bump: o.bump ? (d) => o.bump!(d, new Vector3(d.x * o.rx, d.y * o.ry, d.z * o.rz).add(pos)) : undefined, shape: o.shape });
  place(g, o.pos);
  paint(g, (p) => o.color(p));
  scaleUV(g, 5, 3);
  (o.into ?? r.fur).add(r.body, g);
  return g;
}

/** Eyeball with iris and pupil painted on by angle; returns nothing (the lid is made separately). */
function eyeball(r: Rig, at: Vector3, rad: number, o: { sclera: string; iris: string; pupil: 'round' | 'slit' | 'bead'; irisSize?: number; ring?: string }) {
  const g = blob(rad, rad, rad, { w: 22, h: 14 });
  place(g, [at.x, at.y, at.z]);
  const sc = col(o.sclera), ir = col(o.iris), ring = col(o.ring ?? o.iris).multiplyScalar(0.55);
  const isz = o.irisSize ?? 0.62;
  paint(g, (p) => {
    const q = p.clone().sub(at);
    const f = new Vector3(0, 0, -1);
    const ang = Math.acos(Math.min(1, Math.max(-1, q.clone().normalize().dot(f))));
    let c = sc.clone();
    if (ang < isz) c = mix(ir, ring, smooth(isz * 0.7, isz, ang));
    const px = q.x / rad, py = q.y / rad;
    const pup = o.pupil === 'slit' ? Math.abs(px) < 0.075 && ang < isz * 0.97 : o.pupil === 'bead' ? ang < isz : ang < isz * 0.46;
    if (pup) c = col('#0b0808');
    void py;
    return c;
  });
  r.gloss.add(M.vcol(), g);
}

/** The upper lid: a hemispherical cap on a pivot at the eye. `open` and `shut` are rotations about x. */
function lid(r: Rig, at: Vector3, rad: number, color: ColorFn, open: number, shut: number) {
  const g = new SphereGeometry(rad * 1.1, 20, 8, 0, TAU, 0, Math.PI / 2);
  g.deleteAttribute('uv');
  const ng = g.toNonIndexed();
  ng.deleteAttribute('uv');
  paint(ng, (p) => mix(color(p.clone().add(at)), col('#000000'), 0.0));
  const grp = new Group();
  grp.position.copy(at);
  grp.add(new Mesh(ng, r.body));
  grp.rotation.x = open;
  r.lids.push({ g: grp, open, shut });
  return grp;
}

/** A brow: a tapered bar from the inner to the outer end, pivoting about its middle. */
function brow(r: Rig, side: number, mid: Vector3, len: number, thick: number, color: ColorFn, arch = 0.25) {
  const pts = [new Vector3(-side * len * 0.5, -0.05 * len, 0), new Vector3(0, arch * len * 0.35, -0.02 * len), new Vector3(side * len * 0.5, -arch * len * 0.1, 0.02 * len)];
  // sides are signed so the inner end is nearest the nose: side = +1 for the wearer's right brow
  const g = sweep(pts, (t) => thick * (1 - 0.45 * t) + 0.001, { sides: 6, samples: 10, caps: true });
  paint(g, (p) => color(p.clone().add(mid)));
  const grp = new Group();
  grp.position.copy(mid);
  grp.add(new Mesh(g, r.body));
  r.brows.push({ g: grp, side, y: mid.y });
  return grp;
}

/** Whiskers: thin tapered curves fanning from a pad. */
function whiskers(r: Rig, at: Vector3, side: number, n: number, len: number, droop: number, colr = '#f4efe6', thick = 0.05) {
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 0.28;
    const dir = new Vector3(side * Math.cos(a) * 0.9, Math.sin(a) * 0.6, -0.35 - Math.cos(a) * 0.1).normalize();
    const pts = [0, 0.35, 0.7, 1].map((t) => at.clone().addScaledVector(dir, len * t).add(new Vector3(0, -droop * len * t * t, len * 0.12 * t)));
    const g = sweep(pts, (t) => (thick * r.d.u) * (1 - 0.8 * t) + 0.001, { sides: 4, samples: 8 });
    paint(g, colr);
    r.fur.add(r.body, g);
  }
}

/** A cup-shaped or pointed ear on a stalk at `at`, facing along `face`; colours: outside / inside / rim. */
function ear(r: Rig, at: Vector3, o: { h: number; w: number; d: number; tilt: [number, number, number]; outer: Color; inner: Color; point: number; notch?: { x: number; at: number; w: number; d: number }; torn?: boolean; seg?: number; side: number }) {
  const prof: P2[] = spline([[o.w, 0], [o.w * 0.95, o.h * 0.3], [o.w * 0.75, o.h * 0.62], [o.w * 0.4 * (1 - o.point * 0.6), o.h * 0.9], [o.w * 0.1 * (1 - o.point), o.h]], 12);
  prof.push([0, o.h + 0.001 * o.h]);
  const g = loft([prof], {
    ex: 1, ez: o.d / o.w, seg: o.seg ?? 20,
    deform: (p) => {
      if (o.notch) {
        const dx = Math.abs(p.x - o.notch.x * o.w);
        const lim = o.h * o.notch.at - dx * o.notch.d;
        if (p.y > lim && dx < o.notch.w * o.w) p.y = lim;
      }
      if (o.torn && p.x * o.side > o.w * 0.1 && p.y > o.h * 0.72) p.y = o.h * 0.72 + (o.h * 0.1) * (1 - Math.abs(p.x) / o.w);
      // cup: the front face dips in
      if (p.z < 0) p.z *= 0.35;
    },
  });
  paint(g, (p) => {
    const front = p.z < -o.d * 0.08;
    const inner = front ? o.inner.clone().lerp(o.outer, smooth(0.5, 1, Math.hypot(p.x / o.w, p.y / o.h * 0.3))) : o.outer.clone();
    return inner;
  });
  g.rotateX(o.tilt[0]).rotateZ(o.tilt[2]).rotateY(o.tilt[1]);
  g.translate(at.x, at.y, at.z);
  r.fur.add(r.body, g);
}

/** A pointed tooth hanging from `at` (or standing up if `up`), optionally with a broken tip. */
function fang(len: number, w: number, o: { chip?: boolean; up?: boolean; color?: string } = {}): BufferGeometry {
  const prof: P2[] = o.chip ? [[w, 0], [w * 0.8, len * 0.5], [w * 0.6, len * 0.85], [w * 0.3, len * 0.78], [0, len * 0.9]] : [[w, 0], [w * 0.85, len * 0.4], [w * 0.45, len * 0.8], [0, len]];
  const g = loft([spline(prof, 6)], { ex: 1, ez: 0.8, seg: 8 });
  paint(g, o.color ?? '#f2ead0');
  if (!o.up) g.scale(1, -1, 1).translate(0, 0, 0), flipTris(g);
  return g;
}
function flipTris(g: BufferGeometry) {
  const n = g.getAttribute('position').count;
  const ix = g.getIndex();
  if (ix) { for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); } g.computeVertexNormals(); }
  void n;
}

/** A thin dark line (mouth, crease) along points. */
function lineOf(r: Rig, pts: Vector3[], rad: number, color: string, into: Parts = r.fur) {
  const g = sweep(pts, (t) => rad * (1 - 0.5 * Math.abs(t - 0.5) * 2) + 0.0005, { sides: 5, samples: 18, caps: true });
  paint(g, color);
  into.add(r.body, g);
}

/** Dirt and wear on top of a colour: darker patches, a bit of staining. */
const grubby = (fn: ColorFn, amt = 0.18, seed = 0): ColorFn => (p) => {
  const n = noise3(p.x * 0.9, p.y * 0.9, p.z * 0.9, seed) * 0.5 + noise3(p.x * 3, p.y * 3, p.z * 3, seed + 3) * 0.3;
  return fn(p).multiplyScalar(1 - amt * 0.6 + n * amt);
};

/** The shared finish: ruff round the neck, jaw pivot, assembling the meshes and the face() handler. */
function assemble(c: Ctx, r: Rig, o: { jawHinge: Vector3; ruffColor: ColorFn; ruffTip?: Color; folds?: boolean; extraUpdate?: (dt: number, t: number, sway: Vector3) => void }): Wearable {
  const { d } = r;
  // neat ruff of tufts under the jaw, over the collar; the cover plane cuts the wearer's own neck in the middle of it
  const R = d.R;
  const yTop = d.chin.y - 0.1 * R, nz = d.neck.z;
  const planeY = yTop - 1.0 * d.u;
  const rr = rng(77);
  if (o.folds) {
    for (let k = 0; k < 2; k++) {
      const y = yTop - 0.4 * d.u - k * 1.0 * d.u, rad = 1.0 * d.u + k * 0.3 * d.u;
      const g = loft([[[d.nrx + 0.5 * d.u, y - 0.7 * d.u], [d.nrx + rad + 0.5 * d.u, y - 0.25 * d.u], [d.nrx + rad + 0.8 * d.u, y + 0.3 * d.u], [d.nrx + 0.8 * d.u, y + 0.8 * d.u]]], { ex: 1, ez: (d.nrz + 1) / (d.nrx + 1), zc: nz, seg: 40, deform: (p, th) => { p.y += 0.25 * d.u * Math.sin(th * 7 + k * 2); } });
      paint(g, (p) => o.ruffColor(p));
      r.fur.add(r.body, g);
    }
  }
  for (let ring = 0; ring < (o.folds ? 0 : 3); ring++) {
    const n = [60, 66, 54][ring];
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU + rr() * 0.05;
      const flare = [1.5, 1.2, 1.0][ring] * d.u;
      const rad = d.nrx + flare + 0.3 * d.u, radz = d.nrz + flare + 0.3 * d.u;
      const p = new Vector3(Math.cos(th) * rad, yTop - ring * 1.0 * d.u + rr() * 0.4 * d.u, nz + Math.sin(th) * radz);
      const out = new Vector3(Math.cos(th), -0.5 - ring * 0.15, Math.sin(th));
      const base = o.ruffColor(p);
      r.fur.add(r.body, tuftAt((2.1 + rr() * 1.0) * d.u, 0.62 * d.u, p, out, base.clone().multiplyScalar(0.85), o.ruffTip ?? mix(base, col('#ffffff'), 0.25), 0.3));
    }
  }
  const group = c.pivot;
  for (const m of r.fur.build()) group.add(m);
  for (const m of r.gloss.build()) group.add(m);
  for (const m of r.cloth.build()) group.add(m);
  r.jaw.position.copy(o.jawHinge);
  group.add(r.jaw);
  for (const m of r.jawFur.build()) { m.position.sub(o.jawHinge); r.jaw.add(m); }
  for (const m of r.jawGloss.build()) { m.position.sub(o.jawHinge); r.jaw.add(m); }
  for (const l of r.lids) group.add(l.g);
  for (const b of r.brows) group.add(b.g);
  const face = (v: FaceValues) => {
    r.jaw.rotation.x = -v.open * 0.5;
    const blink = [v.blinkL, v.blinkR];
    r.lids.forEach((l, i) => {
      const k = Math.min(1, Math.max(blink[i] ?? 0, v.smile * 0.25));
      l.g.rotation.x = l.open + (l.shut - l.open) * k;
    });
    r.brows.forEach((b) => {
      b.g.position.y = b.y + (v.browUp * 0.42 - v.browDown * 0.3 + v.smile * 0.05) * d.u;
      b.g.rotation.z = b.side * (v.browDown * 0.4 - v.browUp * 0.18);
    });
  };
  face({ open: 0, blinkL: 0, blinkR: 0, smile: 0, browUp: 0, browDown: 0 });
  const w = wrap(c, { cover: { point: [0, c.s.cy + planeY, c.s.cz + d.neck.z], normal: [0, 1, 0] }, face, update: o.extraUpdate }, group);
  return w;
}

// ───────────────────────── raccoon ─────────────────────────
/** The cranium ellipsoid and where its front surface is at (x, y). */
function cranium(d: D, k: { x: number; y: number; z: number; cy: number; cz: number }) {
  const rx = d.rx * k.x, ry = d.R * k.y, rz = d.rz * k.z, cy = d.R * k.cy, cz = d.rz * k.cz;
  const fz = (x: number, y: number) => cz - rz * Math.sqrt(Math.max(0.0001, 1 - (x / rx) ** 2 - ((y - cy) / ry) ** 2));
  return { rx, ry, rz, cy, cz, fz };
}

const raccoon = (c: Ctx): Wearable => {
  const r = new Rig(c, M.fur());
  const { d } = r;
  const { R, u } = d;
  const base = col('#7a7268'), dark = col('#1c1817'), cream = col('#e6dccb'), grey2 = col('#4d4843');
  const cr = cranium(d, { x: 1.4, y: 1.6, z: 1.28, cy: -0.4, cz: 0.08 });
  const Ye = d.eye.y, ex = d.ex * 1.12;
  const Ze = cr.fz(ex, Ye) + 0.3 * d.er;
  const color: ColorFn = grubby((p) => {
    let k = base.clone().lerp(grey2, 0.35 * smooth(0.2 * R, 1.1 * R, p.y) + 0.2 * noise3(p.x * 2, p.y * 2, p.z * 2));
    const front = smooth(cr.cz - 0.1 * cr.rz, cr.cz - 0.5 * cr.rz, p.z);
    const band = smooth(0.7 * R, 0.45 * R, Math.abs(p.y - (Ye - 0.05 * R + Math.abs(p.x) * 0.08))) * front * smooth(1.35 * cr.rx, 0.85 * cr.rx, Math.abs(p.x));
    k = mix(k, dark, band * 0.95);
    k = mix(k, dark, bell(p.x, 0, 0.09 * R) * smooth(Ye - 0.9 * R, Ye + 0.2 * R, p.y) * front * (1 - smooth(Ye + 0.6 * R, Ye + 1.1 * R, p.y)));
    k = mix(k, cream, bell(Math.abs(p.x), 0.9 * ex, 0.45 * ex) * bell(p.y, Ye + 1.05 * R, 0.3 * R) * front);
    k = mix(k, cream, smooth(Ye - 0.9 * R, Ye - 1.9 * R, p.y) * front * 0.9);
    k = mix(k, cream, bell(Math.abs(p.x), cr.rx * 0.95, 0.35 * cr.rx) * bell(p.y, Ye - 1.15 * R, 0.55 * R) * 0.8);
    return k;
  }, 0.22, 1);
  const bump = (dv: Vector3) => 0.018 * noise3(dv.x * 3, dv.y * 3, dv.z * 3, 4);
  lump(r, {
    rx: cr.rx, ry: cr.ry, rz: cr.rz, pos: [0, cr.cy, cr.cz], color, bump, w: 56, h: 36,
    shape: (p) => { p.x *= 1 + 0.2 * bell(p.y, Ye - 0.9 * R - cr.cy, 0.9 * R); },
  });
  // snout: a tapered wedge out of the face, with a wet black nose
  const snZ = cr.fz(0, Ye - 1.0 * R) - 0.15 * R;
  const sn = blob(0.78 * R, 0.62 * R, 1.25 * R, { w: 28, h: 18, shape: (p) => { const t = smooth(-0.2, 1, -p.z / (1.25 * R)); p.x *= 1 - 0.62 * t * t; p.y *= 1 - 0.45 * t * t; } });
  place(sn, [0, Ye - 1.05 * R, snZ]);
  paint(sn, color);
  scaleUV(sn, 3, 3);
  r.fur.add(r.body, sn);
  const nose = blob(0.36 * R, 0.27 * R, 0.3 * R, { w: 16, h: 10 });
  place(nose, [0, Ye - 0.85 * R, snZ - 1.18 * R]);
  paint(nose, '#1a1416');
  r.gloss.add(M.vcol(), nose);
  // eyes, heavy lids, puffy bags
  for (const s of [-1, 1]) {
    const at = new Vector3(s * ex, Ye + 0.05 * R, Ze);
    eyeball(r, at, d.er * 1.05, { sclera: '#e9dfc9', iris: '#4a2d18', pupil: 'round', irisSize: 0.85 });
    lid(r, at, d.er * 1.05, (p) => mix(dark, color(p), 0.15), s > 0 ? 0.7 : 0.55, -0.45);
    const bag = blob(d.er * 1.25, d.er * 0.42, d.er * 0.9, { w: 16, h: 8 });
    place(bag, [at.x, at.y - d.er * 0.95, at.z - d.er * 0.1], [-0.25, 0, 0]);
    paint(bag, (p) => mix(color(p), dark, 0.55));
    r.fur.add(r.body, bag);
    brow(r, s, new Vector3(at.x, at.y + d.er * 1.5, at.z - d.er * 0.3), d.er * 2.1, d.er * 0.28, () => mix(cream, base, 0.15));
    whiskers(r, new Vector3(s * 0.7 * R, Ye - 1.3 * R, snZ - 0.5 * R), s, 3, 2.6 * R, 0.25);
  }
  // ears: round, dark with a pale rim; the wearer's left one has a notch bitten out
  for (const s of [-1, 1])
    ear(r, new Vector3(s * 0.95 * d.rx, 0.85 * R, 0.25 * d.rz), { h: 1.1 * R, w: 0.62 * R, d: 0.32 * R, tilt: [-0.15, 0, -s * 0.4], outer: dark, inner: cream, point: 0.0, notch: s < 0 ? { x: 0.4, at: 0.82, w: 0.36, d: 1.6 } : undefined, side: s });
  // jaw: pale chin with a gap in the teeth
  const jaw = blob(0.62 * R, 0.4 * R, 0.85 * R, { w: 24, h: 14 });
  place(jaw, [0, Ye - 1.78 * R, snZ - 0.3 * R]);
  paint(jaw, (p) => mix(color(p), cream, 0.55));
  r.jawFur.add(r.body, jaw);
  const mouthIn = blob(0.5 * R, 0.1 * R, 0.7 * R, { w: 14, h: 6 });
  place(mouthIn, [0, Ye - 1.55 * R, snZ - 0.3 * R]);
  paint(mouthIn, '#5a1f2a');
  r.jawGloss.add(M.vcol(), mouthIn);
  for (const s of [-0.28, -0.1, 0.1, 0.28]) {
    const chip = s === 0.1;
    const tg = blob(0.075 * R, (chip ? 0.07 : 0.13) * R, 0.07 * R, { w: 8, h: 6 });
    place(tg, [s * R, Ye - 1.5 * R + (chip ? 0.05 * R : 0), snZ - 0.95 * R]);
    paint(tg, '#f2e8c8');
    r.jawGloss.add(M.vcol(), tg);
  }
  const ctr: [number, number, number] = [0, cr.cy, cr.cz], rad: [number, number, number] = [cr.rx, cr.ry, cr.rz];
  scatter(r, { centre: ctr, radii: rad, count: 260, len: 1.0 * u, w: 0.75 * u, seed: 5, color, want: (p, dv) => (Math.abs(dv.x) > 0.8 && p.y < Ye + 0.1 * R && p.y > Ye - 1.6 * R ? 1 : 0), flow: [0.3, -0.5, 0.4] });
  scatter(r, { centre: ctr, radii: rad, count: 170, len: 0.9 * u, w: 0.7 * u, seed: 6, color, want: (_p, dv) => (dv.y > 0.7 ? 1 : 0), flow: [0, 0.2, 0.2] });
  return assemble(c, r, { jawHinge: new Vector3(0, Ye - 1.4 * R, 0.05 * R), ruffColor: (p) => mix(color(new Vector3(p.x * 0.5, Ye - 1.5 * R, -d.rz)), grey2, 0.3 + 0.2 * noise3(p.x, p.y, p.z)) });
};

/** The lower part of the head as a separate jaw: a copy of the cranium cut off flat at the mouth line, its cut face the mouth floor. */
function jawShell(r: Rig, cr: ReturnType<typeof cranium>, mouthY: number, color: ColorFn, inside: string, bump?: (d: Vector3) => number) {
  const k = 1.012, depth = 0.45 * r.d.R;
  const radOf = (p: Vector3) => Math.hypot(p.x / (cr.rx * k), (p.z - cr.cz) / (cr.rz * k));
  const g = blob(cr.rx * k, cr.ry * k, cr.rz * k, {
    w: 56, h: 36, bump,
    // everything above the mouth line is folded down into a shallow bowl: the mouth floor
    shape: (p) => { if (p.y + cr.cy > mouthY) { const rad = Math.min(1, Math.hypot(p.x / (cr.rx * k), p.z / (cr.rz * k))); p.y = mouthY - cr.cy - depth * (1 - rad * rad); } },
  });
  place(g, [0, cr.cy, cr.cz]);
  paint(g, (p) => {
    const rad = radOf(p);
    if (p.y > mouthY - depth - 0.01 && rad < 0.78) return col(inside).multiplyScalar(0.8 + 0.4 * rad);
    return color(p);
  });
  scaleUV(g, 5, 3);
  r.jawFur.add(r.body, g);
  return g;
}

// ───────────────────────── alley cat ─────────────────────────
const cat = (c: Ctx): Wearable => {
  const r = new Rig(c, M.fur());
  const { d } = r;
  const { R, u } = d;
  const ginger = col('#c4713a'), stripe = col('#6f3519'), cream = col('#f0dfc2'), pink = col('#e58f94');
  const cr = cranium(d, { x: 1.46, y: 1.55, z: 1.24, cy: -0.38, cz: 0.08 });
  const Ye = d.eye.y, ex = d.ex * 1.12;
  const Ze = cr.fz(ex, Ye) + 0.3 * d.er;
  const color: ColorFn = grubby((p) => {
    let k = ginger.clone();
    const front = smooth(cr.cz - 0.1 * cr.rz, cr.cz - 0.5 * cr.rz, p.z);
    // tabby stripes: an M on the forehead, bars on the cheeks
    const s1 = Math.sin(p.x * 3.4 / R * 1.6 + 0.0) * 0.5 + 0.5;
    k = mix(k, stripe, smooth(0.6, 0.85, s1) * smooth(Ye + 0.5 * R, Ye + 0.9 * R, p.y) * 0.9);
    k = mix(k, stripe, smooth(0.8, 0.95, Math.sin(p.y * 2.2 / R * 1.4 + Math.abs(p.x) * 0.5) * 0.5 + 0.5) * smooth(0.55 * cr.rx, 0.95 * cr.rx, Math.abs(p.x)) * 0.8);
    k = mix(k, stripe, smooth(1.1 * R, 1.4 * R, p.y) * 0.5);
    // cream muzzle, chin and chest
    k = mix(k, cream, front * bell(p.x, 0, 0.62 * R) * smooth(Ye - 0.4 * R, Ye - 1.3 * R, p.y) * 0.95);
    k = mix(k, cream, smooth(Ye - 1.6 * R, Ye - 2.2 * R, p.y));
    // a long old scratch down over the left eye
    const sc = Math.abs((p.x + 0.35 * d.ex) - (p.y - (Ye - 0.1 * R)) * -0.35) ;
    k = mix(k, pink, smooth(0.07 * R, 0.0, sc) * smooth(Ye + 0.9 * R, Ye + 0.5 * R, p.y) * smooth(Ye - 0.9 * R, Ye - 0.5 * R, p.y) * front * (p.x < 0 ? 1 : 0));
    return k;
  }, 0.2, 2);
  const bump = (dv: Vector3) => 0.016 * noise3(dv.x * 3, dv.y * 3, dv.z * 3, 8);
  lump(r, { rx: cr.rx, ry: cr.ry, rz: cr.rz, pos: [0, cr.cy, cr.cz], color, bump, w: 56, h: 36, shape: (p) => { p.x *= 1 + 0.16 * bell(p.y, Ye - 0.9 * R - cr.cy, 0.9 * R); } });
  const snZ = cr.fz(0, Ye - 1.05 * R) - 0.1 * R;
  // two round cheek pads make the muzzle
  for (const s of [-1, 1]) {
    const pad = blob(0.52 * R, 0.4 * R, 0.55 * R, { w: 20, h: 14 });
    place(pad, [s * 0.38 * R, Ye - 1.0 * R, snZ - 0.2 * R]);
    paint(pad, (p) => mix(color(p), cream, 0.85));
    scaleUV(pad, 3, 3);
    r.fur.add(r.body, pad);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const dot = blob(0.035 * R, 0.035 * R, 0.02 * R, { w: 5, h: 4 });
      place(dot, [s * (0.3 + i * 0.12) * R, Ye - (0.85 + j * 0.12) * R, snZ - 0.72 * R + i * 0.02 * R]);
      paint(dot, '#6a4b3a');
      r.gloss.add(M.vcol(), dot);
    }
  }
  const nose = blob(0.24 * R, 0.19 * R, 0.14 * R, { w: 12, h: 8, shape: (p) => { p.x *= 1 - 0.5 * smooth(-0.2, 0.9, -p.y / (0.19 * R)); } });
  place(nose, [0, Ye - 0.7 * R, snZ - 0.78 * R]);
  paint(nose, '#d9707a');
  r.gloss.add(M.vcol(), nose);
  lineOf(r, [new Vector3(0, Ye - 0.88 * R, snZ - 0.76 * R), new Vector3(0, Ye - 1.02 * R, snZ - 0.8 * R)], 0.03 * R, '#4a2a22');
  lineOf(r, [new Vector3(-0.55 * R, Ye - 1.2 * R, snZ - 0.55 * R), new Vector3(-0.28 * R, Ye - 1.1 * R, snZ - 0.78 * R), new Vector3(0, Ye - 1.05 * R, snZ - 0.8 * R), new Vector3(0.28 * R, Ye - 1.1 * R, snZ - 0.78 * R), new Vector3(0.55 * R, Ye - 1.2 * R, snZ - 0.55 * R)], 0.035 * R, '#3a2220');
  for (const s of [-1, 1]) {
    const at = new Vector3(s * ex, Ye + 0.12 * R, Ze);
    eyeball(r, at, d.er * 1.4, { sclera: '#f1ead0', iris: '#9fcb3a', ring: '#5a8a1a', pupil: 'slit', irisSize: 0.95 });
    lid(r, at, d.er * 1.4, (p) => mix(ginger, color(p), 0.7), s < 0 ? 0.85 : 1.05, -0.5);
    const bag = blob(d.er * 1.55, d.er * 0.3, d.er * 1.1, { w: 16, h: 8 });
    place(bag, [at.x, at.y - d.er * 1.28, at.z - d.er * 0.1], [-0.2, 0, 0]);
    paint(bag, (p) => mix(color(p), stripe, 0.35));
    r.fur.add(r.body, bag);
    brow(r, s, new Vector3(at.x, at.y + d.er * 1.9, at.z - d.er * 0.4), d.er * 2.6, d.er * 0.3, (p) => mix(color(p), stripe, 0.5));
    whiskers(r, new Vector3(s * 0.62 * R, Ye - 1.0 * R, snZ - 0.45 * R), s, 4, 3.4 * R, 0.2, '#fbf6ea');
    // tall triangular ears; the left one is torn
    ear(r, new Vector3(s * 0.86 * d.rx, 0.95 * R, 0.1 * d.rz), { h: 1.7 * R, w: 0.78 * R, d: 0.3 * R, tilt: [-0.1, 0, -s * 0.3], outer: ginger.clone().lerp(stripe, 0.3), inner: pink, point: 1, notch: s < 0 ? { x: 0.25, at: 0.8, w: 0.3, d: 2.2 } : undefined, torn: s < 0, side: s });
  }
  // little jaw with a fang that never quite hides
  const jaw = blob(0.5 * R, 0.3 * R, 0.62 * R, { w: 20, h: 12 });
  place(jaw, [0, Ye - 1.6 * R, snZ - 0.35 * R]);
  paint(jaw, (p) => mix(color(p), cream, 0.8));
  r.jawFur.add(r.body, jaw);
  const mouthIn = blob(0.42 * R, 0.08 * R, 0.5 * R, { w: 12, h: 6 });
  place(mouthIn, [0, Ye - 1.4 * R, snZ - 0.35 * R]);
  paint(mouthIn, '#a8343f');
  r.jawGloss.add(M.vcol(), mouthIn);
  for (const s of [-1, 1]) {
    r.gloss.add(M.vcol(), place(fang(0.42 * R, 0.07 * R, { chip: s > 0 }), [s * 0.3 * R, Ye - 1.2 * R, snZ - 0.7 * R]));
    r.jawGloss.add(M.vcol(), place(fang(0.28 * R, 0.05 * R, { up: true }), [s * 0.22 * R, Ye - 1.56 * R, snZ - 0.62 * R]));
  }
  const ctr: [number, number, number] = [0, cr.cy, cr.cz], rad: [number, number, number] = [cr.rx, cr.ry, cr.rz];
  scatter(r, { centre: ctr, radii: rad, count: 70, len: 2.0 * u, w: 0.9 * u, seed: 12, color, want: (p, dv) => (Math.abs(dv.x) > 0.86 && p.y < Ye + 0.0 * R && p.y > Ye - 1.4 * R && dv.z < 0.3 ? 1 : 0), flow: [0.9, -0.2, 0.5], tip: (p) => mix(color(p), cream, 0.4) });
  scatter(r, { centre: ctr, radii: rad, count: 160, len: 0.9 * u, w: 0.7 * u, seed: 13, color, want: (_p, dv) => (dv.y > 0.6 ? 1 : 0), flow: [0, 0.2, 0.2] });
  return assemble(c, r, { jawHinge: new Vector3(0, Ye - 1.4 * R, 0.05 * R), ruffColor: (p) => mix(ginger, cream, 0.35 + 0.3 * noise3(p.x, p.y, p.z)) });
};

// ───────────────────────── toad ─────────────────────────
const toad = (c: Ctx): Wearable => {
  const r = new Rig(c, M.wart());
  const { d } = r;
  const { R, u } = d;
  const olive = col('#6f7d3a'), moss = col('#3f4c24'), pale = col('#d9cf8e'), wartC = col('#8d8a46');
  const cr = cranium(d, { x: 1.62, y: 1.5, z: 1.32, cy: -0.55, cz: 0.1 });
  const Ye = d.eye.y;
  const color: ColorFn = grubby((p) => {
    const n = noise3(p.x * 1.1 / u, p.y * 1.1 / u, p.z * 1.1 / u, 3) + 0.5 * noise3(p.x * 3.3 / u, p.y * 3.3 / u, p.z * 3.3 / u, 4);
    let k = mix(olive, moss, smooth(0.0, 0.5, n));
    k = mix(k, pale, smooth(Ye - 1.3 * R, Ye - 2.2 * R, p.y));
    return k;
  }, 0.12, 4);
  const bump = (dv: Vector3) => 0.02 * noise3(dv.x * 5, dv.y * 5, dv.z * 5, 9);
  lump(r, { rx: cr.rx, ry: cr.ry, rz: cr.rz, pos: [0, cr.cy, cr.cz], color, bump, w: 56, h: 36 });
  // eye turrets on top, a lazy lid on the left one
  const top = (x: number, z: number) => cr.cy + cr.ry * Math.sqrt(Math.max(0.0001, 1 - (x / cr.rx) ** 2 - ((z - cr.cz) / cr.rz) ** 2));
  for (const s of [-1, 1]) {
    const ex = s * 0.52 * cr.rx, ez = -0.38 * cr.rz;
    const ey = top(ex, ez) + 0.05 * R;
    const at = new Vector3(ex, ey, ez);
    const tur = blob(d.er * 2.0, d.er * 1.5, d.er * 2.0, { w: 20, h: 12 });
    place(tur, [at.x, at.y - 0.2 * d.er, at.z]);
    paint(tur, color);
    r.fur.add(r.body, tur);
    eyeball(r, at.clone().add(new Vector3(0, d.er * 0.2, -d.er * 0.25)), d.er * 1.55, { sclera: '#e4d890', iris: '#c88a1c', ring: '#7a4a10', pupil: 'slit', irisSize: 0.9 });
    lid(r, at.clone().add(new Vector3(0, d.er * 0.2, -d.er * 0.25)), d.er * 1.55, (p) => mix(color(p), moss, 0.35), s < 0 ? 0.35 : 0.65, -0.6);
    brow(r, s, new Vector3(at.x, at.y + d.er * 1.7, at.z - d.er * 0.2), d.er * 2.6, d.er * 0.34, (p) => mix(color(p), moss, 0.5), 0.1);
    // gland behind each eye
    const gl = blob(0.7 * R, 0.22 * R, 0.4 * R, { w: 14, h: 8 });
    place(gl, [s * 0.66 * cr.rx, top(s * 0.66 * cr.rx, 0.3 * cr.rz) - 0.05 * R, 0.3 * cr.rz], [0, 0, -s * 0.35]);
    paint(gl, (p) => mix(color(p), wartC, 0.6));
    r.fur.add(r.body, gl);
  }
  // warts
  const rw = rng(31);
  for (let i = 0; i < 34; i++) {
    const th = rw() * TAU, ph = rw() * 1.2, k = 0.5 + rw() * 0.5;
    const x = Math.cos(th) * Math.sin(ph) * cr.rx * 0.95, z = cr.cz + Math.sin(th) * Math.sin(ph) * cr.rz * 0.95;
    const y = top(x, z);
    if (z < -0.55 * cr.rz || (Math.abs(x) > 0.3 * cr.rx && Math.abs(x) < 0.75 * cr.rx && z < -0.15 * cr.rz)) continue;
    const wg = blob(0.17 * R * k, 0.12 * R * k, 0.17 * R * k, { w: 8, h: 6 });
    place(wg, [x, y - 0.03 * R, z]);
    paint(wg, (p) => mix(color(p), rw() > 0.5 ? wartC : moss, 0.55));
    r.fur.add(r.body, wg);
  }
  // wide mouth: the lower part of the head is a separate jaw that swings open, with a pale throat
  const mouthY = cr.cy - 0.34 * cr.ry;
  const fzm = cr.fz(0, mouthY);
  jawShell(r, cr, mouthY, (p) => mix(color(p), pale, smooth(mouthY - 0.1 * R, mouthY - 0.9 * R, p.y)), '#a84a50', bump);
  const tongue = blob(0.7 * R, 0.14 * R, 0.9 * R, { w: 14, h: 6 });
  place(tongue, [0, mouthY + 0.02 * R, fzm + 1.0 * R]);
  paint(tongue, '#d7707c');
  r.jawGloss.add(M.vcol(), tongue);
  // the mouth line runs right across, turning down at the corners
  const ml: Vector3[] = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; const x = t * cr.rx * 0.9; ml.push(new Vector3(x, mouthY + 0.1 * R - 0.32 * R * t * t, cr.fz(x, mouthY) - 0.1 * R)); }
  lineOf(r, ml, 0.06 * R, '#1f2814');
  for (const s of [-1, 1]) { const nn = blob(0.07 * R, 0.05 * R, 0.07 * R, { w: 6, h: 4 }); place(nn, [s * 0.3 * R, mouthY + 1.5 * R, cr.fz(s * 0.3 * R, mouthY + 1.5 * R) - 0.02 * R]); paint(nn, '#1a2010'); r.gloss.add(M.vcol(), nn); }
  // a fly has settled on the crown
  const fly = new Vector3(0.2 * R, cr.cy + cr.ry * 0.97, 0.1 * cr.rz);
  r.gloss.add(M.vcol(), paint(place(blob(0.12 * R, 0.1 * R, 0.2 * R, { w: 8, h: 6 }), [fly.x, fly.y + 0.03 * R, fly.z]), '#15131a'));
  for (const s of [-1, 1]) r.gloss.add(M.vcol(), paint(place(blob(0.16 * R, 0.01 * R, 0.07 * R, { w: 8, h: 4 }), [fly.x + s * 0.15 * R, fly.y + 0.1 * R, fly.z + 0.02 * R], [0, 0, s * 0.3]), '#c9d4e0'));
  return assemble(c, r, { jawHinge: new Vector3(0, mouthY, cr.cz + 0.5 * cr.rz), folds: true, ruffColor: (p) => mix(pale, olive, 0.45 + 0.3 * noise3(p.x, p.y, p.z)) });
};

// ───────────────────────── walrus ─────────────────────────
const walrus = (c: Ctx): Wearable => {
  const r = new Rig(c, M.skin());
  const { d } = r;
  const { R, u } = d;
  const hide = col('#a8715d'), deep = col('#7b4a3d'), padC = col('#d4a38b'), ivory = '#f3ead2';
  const cr = cranium(d, { x: 1.5, y: 1.75, z: 1.3, cy: -0.6, cz: 0.05 });
  const Ye = d.eye.y;
  const color: ColorFn = grubby((p) => {
    let k = hide.clone();
    // deep wrinkles, mostly on the forehead and cheeks
    const w = Math.sin(p.y / u * 3.1 + noise3(p.x * 0.4, p.y * 0.4, p.z * 0.4) * 3) * 0.5 + 0.5;
    k = mix(k, deep, smooth(0.8, 0.98, w) * 0.7);
    k = mix(k, deep, smooth(Ye - 0.2 * R, Ye - 0.9 * R, p.y) * 0.1);
    return k;
  }, 0.18, 6);
  const bump = (dv: Vector3) => 0.02 * noise3(dv.x * 4, dv.y * 4, dv.z * 4, 5) + 0.012 * Math.sin(dv.y * 20);
  lump(r, { rx: cr.rx, ry: cr.ry, rz: cr.rz, pos: [0, cr.cy, cr.cz], color, bump, w: 56, h: 40 });
  const ex = d.ex * 1.2;
  const Ze = cr.fz(ex, Ye + 0.25 * R) + 0.25 * d.er;
  for (const s of [-1, 1]) {
    const at = new Vector3(s * ex, Ye + 0.25 * R, Ze);
    eyeball(r, at, d.er * 0.9, { sclera: '#d8c9a4', iris: '#1d1512', pupil: 'bead', irisSize: 1.2 });
    lid(r, at, d.er * 0.9, (p) => mix(color(p), deep, 0.3), s < 0 ? 0.6 : 0.8, -0.4);
    const bag = blob(d.er * 1.4, d.er * 0.55, d.er * 1.0, { w: 16, h: 8 });
    place(bag, [at.x, at.y - d.er * 0.85, at.z - d.er * 0.1], [-0.2, 0, 0]);
    paint(bag, (p) => mix(color(p), deep, 0.5));
    r.fur.add(r.body, bag);
    brow(r, s, new Vector3(at.x, at.y + d.er * 1.45, at.z - d.er * 0.2), d.er * 2.4, d.er * 0.45, (p) => mix(color(p), deep, 0.45), 0.15);
  }
  // great round whisker pads with bristle stubs, a tusk each
  const padZ = cr.fz(0, Ye - 1.0 * R) - 0.45 * R;
  for (const s of [-1, 1]) {
    const pad = blob(0.78 * R, 0.62 * R, 0.78 * R, { w: 26, h: 18 });
    place(pad, [s * 0.62 * R, Ye - 1.3 * R, padZ]);
    paint(pad, (p) => mix(padC, deep, 0.25 * smooth(0.7, 1.0, noise3(p.x * 6, p.y * 6, p.z * 6, 2))));
    r.fur.add(r.body, pad);
    const rb = rng(40 + s);
    for (let i = 0; i < 26; i++) {
      const a = rb() * TAU, b = 0.15 + rb() * 0.75;
      const dir = new Vector3(Math.cos(a) * b * 0.9, Math.sin(a) * b * 0.8, -1).normalize();
      const p = new Vector3(s * 0.62 * R + dir.x * 0.78 * R, Ye - 1.3 * R + dir.y * 0.62 * R, padZ + dir.z * 0.78 * R);
      r.fur.add(r.body, tuftAt(0.55 * R * (0.7 + rb() * 0.6), 0.075 * R, p, new Vector3(dir.x * 0.8, dir.y * 0.8 - 0.2, -1), col('#efe3c6'), col('#d8c79e'), 0.1));
    }
    const tl = s > 0 ? 2.5 * R : 1.7 * R;
    const path = [new Vector3(s * 0.5 * R, Ye - 1.6 * R, padZ - 0.3 * R), new Vector3(s * 0.62 * R, Ye - 2.4 * R, padZ - 0.45 * R), new Vector3(s * 0.7 * R, Ye - 1.6 * R - tl * 0.8, padZ - 0.55 * R), new Vector3(s * 0.72 * R, Ye - 1.4 * R - tl, padZ - 0.5 * R)];
    const tg = sweep(path, (t) => 0.2 * R * (1 - t * 0.55) * (1 + (s > 0 ? 0 : 0)) + 0.002, { sides: 10, samples: 18, caps: true });
    paint(tg, (p) => mix(col(ivory), col('#cdb98e'), smooth(Ye - 1.8 * R, Ye - 2.8 * R, p.y) * 0.7));
    r.gloss.add(M.vcol(), tg);
    if (s > 0) r.gloss.add(M.vcol(), paint(place(blob(0.17 * R, 0.06 * R, 0.17 * R, { w: 8, h: 4 }), [path[3].x, path[3].y - 0.03 * R, path[3].z]), '#d9c89c'));
  }
  const nz = blob(0.55 * R, 0.2 * R, 0.4 * R, { w: 14, h: 8 });
  place(nz, [0, Ye - 0.75 * R, padZ - 0.55 * R]);
  paint(nz, '#32201f');
  r.gloss.add(M.vcol(), nz);
  // jaw tucked under the pads
  const jaw = blob(0.8 * R, 0.4 * R, 0.8 * R, { w: 22, h: 12 });
  place(jaw, [0, Ye - 2.05 * R, padZ + 0.15 * R]);
  paint(jaw, (p) => mix(color(p), padC, 0.6));
  r.jawFur.add(r.body, jaw);
  r.jawGloss.add(M.vcol(), paint(place(blob(0.6 * R, 0.08 * R, 0.55 * R, { w: 12, h: 6 }), [0, Ye - 1.8 * R, padZ + 0.1 * R]), '#8a3640'));
  // a plaster-and-gauze bandage round the forehead
  const bandY = 0.55 * R;
  const bpath = Array.from({ length: 28 }, (_, i) => { const th = (i / 28) * TAU; const x = Math.cos(th) * cr.rx * 1.02, z = Math.sin(th) * cr.rz * 1.02 + cr.cz; const k = Math.sqrt(Math.max(0.01, 1 - ((bandY + Math.max(0, -Math.sin(th)) * 0.2 * R - cr.cy) / cr.ry) ** 2)); return new Vector3(x * k, bandY + Math.max(0, -Math.sin(th)) * 0.2 * R, (z - cr.cz) * k + cr.cz); });
  const bg = sweep(bpath, 0.34 * R, { closed: true, sides: 8, samples: 80, squash: 0.2, up: new Vector3(0, 1, 0) });
  paint(bg, '#f1e9d6');
  r.cloth.add(M.cloth(), bg);
  const pad2 = blob(0.45 * R, 0.4 * R, 0.1 * R, { w: 10, h: 8 });
  place(pad2, [-0.5 * R, bandY + 0.2 * R, cr.fz(-0.5 * R, bandY + 0.2 * R) - 0.05 * R], [0, 0.2, 0.1]);
  paint(pad2, '#e7d9b4');
  r.cloth.add(M.cloth(), pad2);
  const ctr: [number, number, number] = [0, cr.cy, cr.cz], rad: [number, number, number] = [cr.rx, cr.ry, cr.rz];
  scatter(r, { centre: ctr, radii: rad, count: 80, len: 0.5 * u, w: 0.35 * u, seed: 22, color, want: (_p, dv) => (dv.y > 0.4 ? 0.6 : 0.2), flow: [0, 0, 0.3] });
  return assemble(c, r, { jawHinge: new Vector3(0, Ye - 1.7 * R, 0.1 * R), folds: true, ruffColor: (p) => mix(hide, deep, 0.2 + 0.3 * noise3(p.x, p.y, p.z)) });
};

// ───────────────────────── long-snouted pair: rat and possum ─────────────────────────
interface SnoutSpec { fur: Color; dark: Color; face: Color; ear: Color; earIn: Color; nose: string; eyeIris: string; seed: number; possum: boolean }
function longSnout(c: Ctx, sp: SnoutSpec): Wearable {
  const r = new Rig(c, M.fur());
  const { d } = r;
  const { R, u } = d;
  const cr = cranium(d, { x: 1.22, y: 1.5, z: 1.2, cy: -0.22, cz: 0.16 });
  const Ye = d.eye.y, ex = d.ex * 1.12;
  const Ze = cr.fz(ex, Ye) + 0.2 * d.er;
  const color: ColorFn = grubby((p) => {
    const front = smooth(cr.cz - 0.2 * cr.rz, cr.cz - 0.6 * cr.rz, p.z);
    let k = mix(sp.fur, sp.dark, 0.25 * noise3(p.x, p.y, p.z, 2) + 0.15);
    k = mix(k, sp.face, front * smooth(Ye + 0.5 * R, Ye + 0.0 * R, p.y) * (sp.possum ? 1 : 0.55));
    k = mix(k, sp.face, smooth(Ye - 0.9 * R, Ye - 1.6 * R, p.y) * 0.9);
    if (sp.possum) k = mix(k, col('#2a2427'), bell(Math.hypot(Math.abs(p.x) - ex, (p.y - Ye) * 1.3), 0, 0.5 * R) * front * 0.95);
    return k;
  }, 0.24, sp.seed);
  const bump = (dv: Vector3) => 0.02 * noise3(dv.x * 3, dv.y * 3, dv.z * 3, sp.seed);
  lump(r, { rx: cr.rx, ry: cr.ry, rz: cr.rz, pos: [0, cr.cy, cr.cz], color, bump, w: 52, h: 34 });
  // the long, pointed snout
  const sl = 2.5 * R;
  const snZ = cr.fz(0, Ye - 0.9 * R) + 0.35 * R;
  const sn = blob(0.7 * R, 0.55 * R, sl * 0.5, { w: 28, h: 18, shape: (p) => { const t = smooth(-0.3, 1, -p.z / (sl * 0.5)); p.x *= 1 - 0.72 * t * t; p.y *= 1 - 0.55 * t * t; p.y += 0.2 * R * t * t; } });
  place(sn, [0, Ye - 0.95 * R, snZ - sl * 0.5 + 0.2 * R]);
  paint(sn, (p) => mix(color(p), sp.face, 0.75));
  scaleUV(sn, 3, 3);
  r.fur.add(r.body, sn);
  const tipZ = snZ - sl + 0.2 * R;
  const nose = blob(0.26 * R, 0.22 * R, 0.24 * R, { w: 14, h: 10 });
  place(nose, [0, Ye - 0.62 * R, tipZ - 0.05 * R]);
  paint(nose, sp.nose);
  r.gloss.add(M.vcol(), nose);
  for (const s of [-1, 1]) {
    const at = new Vector3(s * ex, Ye + 0.1 * R, Ze);
    eyeball(r, at, d.er * 0.85, { sclera: '#2a2020', iris: sp.eyeIris, pupil: 'bead', irisSize: 1.2 });
    lid(r, at, d.er * 0.85, (p) => mix(color(p), col('#8a4a4a'), 0.3), s < 0 && sp.possum ? 0.3 : 0.75, -0.4);
    brow(r, s, new Vector3(at.x, at.y + d.er * 1.2, at.z - d.er * 0.2), d.er * 2.2, d.er * 0.3, (p) => mix(color(p), sp.dark, 0.5), 0.1);
    whiskers(r, new Vector3(s * 0.28 * R, Ye - 0.95 * R, tipZ + 0.35 * R), s, 4, 3.8 * R, 0.1, sp.possum ? '#fdfbf4' : '#e8e0d4', 0.04);
    // big round ears; one of them is folded over and chewed
    const bite = s < 0;
    ear(r, new Vector3(s * 0.7 * d.rx, 0.95 * R, 0.25 * d.rz), { h: 1.6 * R, w: sp.possum ? 0.82 * R : 0.95 * R, d: 0.3 * R, tilt: [-0.15, 0, -s * (bite ? 0.7 : 0.35)], outer: sp.ear, inner: sp.earIn, point: 0.0, notch: bite ? { x: -0.3, at: 0.75, w: 0.3, d: 2 } : undefined, side: s, seg: 24 });
  }
  // jaw with teeth: two long front incisors (one chipped), or a mouthful of tiny ones
  const jaw = blob(0.48 * R, 0.26 * R, sl * 0.38, { w: 20, h: 12, shape: (p) => { const t = smooth(-0.2, 1, -p.z / (sl * 0.38)); p.x *= 1 - 0.7 * t * t; } });
  place(jaw, [0, Ye - 1.5 * R, snZ - sl * 0.34]);
  paint(jaw, (p) => mix(color(p), sp.face, 0.8));
  r.jawFur.add(r.body, jaw);
  r.jawGloss.add(M.vcol(), paint(place(blob(0.38 * R, 0.07 * R, sl * 0.32, { w: 12, h: 6 }), [0, Ye - 1.32 * R, snZ - sl * 0.32]), '#a24650'));
  if (sp.possum) {
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) {
      const z = snZ - 0.3 * R - i * 0.28 * R, x = s * (0.28 - i * 0.025) * R;
      r.gloss.add(M.vcol(), place(fang(0.2 * R, 0.05 * R), [x, Ye - 1.25 * R, z]));
      r.jawGloss.add(M.vcol(), place(fang(0.17 * R, 0.045 * R, { up: true }), [x * 0.9, Ye - 1.34 * R, z + 0.1 * R]));
    }
    r.jawGloss.add(M.vcol(), paint(place(blob(0.2 * R, 0.07 * R, 0.8 * R, { w: 10, h: 6 }), [0.12 * R, Ye - 1.3 * R, tipZ + 0.3 * R], [0.1, 0, 0]), '#e0707e'));
  } else {
    for (const s of [-1, 1]) r.gloss.add(M.vcol(), paint(place(blob(0.1 * R, 0.28 * R, 0.06 * R, { w: 8, h: 6, shape: (p) => { if (s > 0 && p.y < -0.12 * R) p.y = -0.12 * R; } }), [s * 0.1 * R, Ye - 1.07 * R, tipZ + 0.2 * R]), s > 0 ? '#e8d27c' : '#efdc8a'));
    r.jawGloss.add(M.vcol(), paint(place(blob(0.07 * R, 0.14 * R, 0.05 * R, { w: 8, h: 6 }), [0, Ye - 1.45 * R, tipZ + 0.35 * R]), '#efdc8a'));
    // a sticking plaster across the snout
    const pl = blob(0.5 * R, 0.19 * R, 0.5 * R, { w: 12, h: 6 });
    place(pl, [0, Ye - 0.82 * R, snZ - 0.9 * R], [0.35, 0.0, 0.2]);
    paint(pl, '#ecc19b');
    r.cloth.add(M.cloth(), pl);
    r.cloth.add(M.cloth(), paint(place(blob(0.16 * R, 0.14 * R, 0.5 * R, { w: 8, h: 6 }), [0, Ye - 0.8 * R, snZ - 0.88 * R], [0.35, 0, 0.2]), '#e6d9bf'));
  }
  const ctr: [number, number, number] = [0, cr.cy, cr.cz], rad: [number, number, number] = [cr.rx, cr.ry, cr.rz];
  scatter(r, { centre: ctr, radii: rad, count: 170, len: 1.5 * u, w: 0.55 * u, seed: sp.seed + 1, color, want: (p, dv) => (dv.y > 0.55 || (Math.abs(dv.x) > 0.8 && p.y < Ye + 0.2 * R) ? 0.9 : 0.1), flow: [0.2, 0.15, 0.5] });
  return assemble(c, r, { jawHinge: new Vector3(0, Ye - 1.3 * R, 0.1 * R), ruffColor: (p) => mix(sp.fur, sp.face, 0.35 + 0.3 * noise3(p.x, p.y, p.z)) });
}

const rat = (c: Ctx) => longSnout(c, { fur: col('#6d6157'), dark: col('#3d352f'), face: col('#a99a8b'), ear: col('#7b6a5f'), earIn: col('#e6a1a6'), nose: '#d68088', eyeIris: '#120d0d', seed: 3, possum: false });
const possum = (c: Ctx) => longSnout(c, { fur: col('#8c8d90'), dark: col('#55565b'), face: col('#efe8d8'), ear: col('#2d2629'), earIn: col('#e7a1b0'), nose: '#e68c9c', eyeIris: '#0a0708', seed: 9, possum: true });

export function buildHead(id: string, c: Ctx): Wearable | null {
  const t: Record<string, (c: Ctx) => Wearable> = { raccoon, toad, walrus, rat, cat, possum };
  return t[id]?.(c) ?? null;
}
