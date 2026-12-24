// Hats. Each is built relative to the skull centre (x right, y up, -z forward) and tilted a little where it suits.
// Hats that cover the crown return a `cover` plane at their base, so the hair above it is hidden.
import { Color, Group, Shape, Vector3 } from 'three';
import type { Ctx } from './ctx';
import { snugX, wrap } from './ctx';
import { blob, clamp, loft, paint, Parts, place, roundEdge, scaleUV, smooth, spline, sweep, TAU, type P2 } from './kit';
import { M } from './mats';
import { cabochon, feather, fuzzBall, ringPath, slab, spike, starShape } from './props';
import type { Wearable } from './types';

type Fn = (c: Ctx) => Wearable;

/** Loft options for this head: ellipse aspect, with the ponytail room at the back. */
const lo = (c: Ctx, o: { seg?: number; uRep?: number; vRep?: number; deform?: Parameters<typeof loft>[1]['deform']; arc?: [number, number] } = {}) =>
  ({ ex: 1, ez: c.c / c.a, zc: c.s.backPad / 2, seg: 48, uRep: 8, vRep: 3, ...o });

/** A tilted group for the hat itself, with the pivot already at the skull centre. */
function tilt(c: Ctx, x = 0, z = 0, y = 0): Group {
  const h = new Group();
  h.rotation.set(x, y, z);
  c.pivot.add(h);
  return h;
}

/** How much of a jaunty tilt somebody's hair allows: under a tipped hat a tall crest survives on the high side and
 * comes through the brim, so for them it sits all but level. */
const jaunt = (c: Ctx) => (c.s.tall > 0.2 * c.s.R ? 0.2 : 1);

/** Hide hair above `ly` (local to the tilted group). */
function coverAt(c: Ctx, h: Group, ly: number): Wearable['cover'] {
  c.b.group.updateMatrixWorld(true);
  const p = new Vector3(0, ly, 0).applyMatrix4(h.matrixWorld);
  const n = new Vector3(0, 1, 0).transformDirection(h.matrixWorld);
  return { point: [p.x, p.y, p.z], normal: [n.x, n.y, n.z] };
}

/** Profile that hugs the skull from height ys to the crown, pushed out by `out`, ending at the top `lift` above it. */
function capProfile(c: Ctx, ys: number, out: number, lift: number, n = 14, shrink = 0): P2[] {
  const pts: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const dy = ys + ((c.bb - 0.04 * c.u - ys) * i) / n;
    pts.push([Math.max(0.0, snugX(c, dy) + out - shrink * (i / n) ** 2), dy]);
  }
  const lastR = pts[pts.length - 1][0];
  pts.push([lastR * 0.55, c.bb + lift * 0.85], [lastR * 0.2, c.bb + lift], [0, c.bb + lift]);
  return spline(pts, 36);
}

/** A thick brim: closed rounded section, with its outer edge curled by `curl(th, e)` (e = 0 at the crown, 1 at the edge). */
function brim(c: Ctx, x0: number, yb: number, w: number, thick: number, curl: (th: number, e: number) => number, seg = 64) {
  const t = thick / 2;
  const curve: P2[] = [
    ...spline([[x0 * 0.985, yb - t], [x0 + w * 0.4, yb - t * 1.05], [x0 + w * 0.85, yb - t * 1.1], [x0 + w, yb - t]], 8),
    ...roundEdge(x0 + w, yb, t * 0.55, t, 6).slice(1, -1),
    ...spline([[x0 + w, yb + t], [x0 + w * 0.85, yb + t * 1.1], [x0 + w * 0.4, yb + t * 1.05], [x0 * 1.0, yb + t * 1.1]], 8),
  ];
  return loft([curve], lo(c, {
    seg,
    deform: (p, th, r) => {
      const e = clamp((r - x0) / w);
      p.y += curl(th, e * e);
    },
  }));
}

/** A ribbon band around the crown. */
function band(c: Ctx, r: number, y0: number, y1: number, out = 0.07, seg = 64) {
  const o = out * c.u;
  return loft([[[r - 0.02 * c.u, y0], [r + o * 0.8, y0 + 0.04 * c.u], [r + o, y0 + 0.25 * c.u], [r + o, y1 - 0.25 * c.u], [r + o * 0.8, y1 - 0.04 * c.u], [r - 0.02 * c.u, y1]]], lo(c, { seg, uRep: 6, vRep: 1 }));
}

const fedora: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.1, -0.06);
  const ys = 0.2 * bb, x0 = snugX(c, ys) + 0.1 * u;
  const top = bb + 1.0 * u, hc = top - ys;
  const crownProfile = spline([[x0, ys - 0.05 * u], [x0 * 1.03, ys + hc * 0.3], [x0 * 1.0, ys + hc * 0.65], [x0 * 0.93, ys + hc * 0.9], [x0 * 0.78, top - 0.05 * u], [x0 * 0.4, top], [0, top]], 22);
  const felt = M.felt('#4a3329');
  c.b.parts.add(felt, loft([crownProfile], lo(c, {
    seg: 72,
    deform: (p, th, _r, y) => {
      const t = smooth(ys + hc * 0.5, top, y);
      const front = Math.max(0, -Math.sin(th));
      p.x *= 1 - 0.2 * smooth(ys + hc * 0.15, top, y) * front * front;
      p.y -= 1.0 * u * t * t * Math.exp(-((p.x / (x0 * 0.38)) ** 2)) * (1 - 0.35 * Math.max(0, Math.sin(th)));
    },
  })));
  c.b.parts.add(felt, brim(c, x0, ys - 0.05 * u, 3.4 * u, 0.32 * u, (th, e) => e * (0.9 * u * Math.cos(th) ** 2 - 0.55 * u * Math.max(0, -Math.sin(th)) ** 2 + 0.3 * u * Math.max(0, Math.sin(th)) ** 2), 72));
  c.b.parts.add(M.satin(new Color(c.accent).multiplyScalar(0.6).getStyle()), band(c, x0 * 1.03, ys + 0.02 * u, ys + 1.15 * u, 0.1, 72));
  // small feather tucked in the band at the right
  const th = -0.45 * Math.PI;
  const fx = Math.cos(th) * (x0 * 1.03 + 0.1 * u), fz = Math.sin(th) * (x0 * 1.03 + 0.1 * u) * (c.c / c.a);
  const f1 = place(feather(4.2 * u, 0.75 * u, 0.5, '#f6efe0', c.accent, 5), [fx, ys + 0.45 * u, fz], [-0.2, 0.2, -0.45]);
  c.b.parts.add(M.feather(), f1);
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const crown: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.04, 0);
  const ys = 0.3 * bb, x0 = snugX(c, ys) + 0.12 * u, hb = 1.25 * u;
  const gold = M.gold();
  const asp = c.c / c.a;
  // the heavy band, with rolled lips top and bottom
  c.b.parts.add(gold, loft([[[x0 - 0.02 * u, ys], [x0 + 0.22 * u, ys + 0.12 * u], [x0 + 0.3 * u, ys + 0.45 * u], [x0 + 0.3 * u, ys + hb - 0.45 * u], [x0 + 0.22 * u, ys + hb - 0.12 * u], [x0 - 0.02 * u, ys + hb]]], lo(c, { seg: 48, uRep: 4, vRep: 1 })));
  for (const y of [ys + 0.04 * u, ys + hb - 0.04 * u]) c.b.parts.add(gold, loft([roundEdge(x0 + 0.3 * u, y, 0.22 * u, 0.2 * u, 8, -Math.PI / 2, (3 * Math.PI) / 2)], lo(c, { seg: 48 })));
  // velvet cap showing between the points
  const cap = capProfile(c, ys + hb * 0.6, 0.12 * u, 1.2 * u, 10);
  c.b.parts.add(M.velvet(new Color(c.accent).multiplyScalar(0.55).getStyle()), loft([cap.map(([r, y]) => [r + (y < ys + hb ? 0.1 * u : 0), y] as P2)], lo(c, { seg: 48, uRep: 8, vRep: 4 })));
  // five points, each a flat tapered spike with a pearl on top and a jewel on the band
  const jewel = [c.accent, '#27a37a', '#3a7bd5', '#e6b23a', '#d63a8a'];
  for (let i = 0; i < 5; i++) {
    const th = -Math.PI / 2 + (i - 2) * (TAU / 5) + Math.PI / 5 * 0 + (i === 2 ? 0 : 0);
    const ang = -Math.PI / 2 + (i - 2) * (TAU / 5) * 0.5 * 2 / 1;
    void ang;
    const t2 = th;
    const px = Math.cos(t2) * (x0 + 0.1 * u), pz = Math.sin(t2) * (x0 + 0.1 * u) * asp;
    const phi = -(t2 + Math.PI / 2);
    const tall = (i === 2 ? 2.4 : 1.9) * u;
    const sp = loft([spline([[0.62 * u, 0], [0.55 * u, 0.25 * tall], [0.42 * u, 0.55 * tall], [0.2 * u, 0.85 * tall], [0.0, tall]], 10)], { ex: 1, ez: 0.35, seg: 14, uRep: 2, vRep: 1 });
    c.b.parts.add(gold, place(sp, [px, ys + hb - 0.1 * u, pz], [-0.12, phi, 0]));
    c.b.parts.add(gold, place(blob(0.3 * u, 0.3 * u, 0.3 * u, { w: 10, h: 8 }), [px * 1.02, ys + hb - 0.1 * u + tall, pz * 1.02 + 0]));
    const jx = Math.cos(t2) * (x0 + 0.33 * u), jz = Math.sin(t2) * (x0 + 0.33 * u) * asp;
    c.b.parts.add(M.vcol(), paint(place(cabochon(0.34 * u, 0.5, 1, 1.15), [jx, ys + hb * 0.5, jz], [Math.PI / 2, phi, 0]), jewel[i]));
  }
  // jewelled arches over the cap, meeting in an orb
  const arch = (axisX: boolean) => {
    const pts = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map((k) => {
      const hh = (c.bb - ys) * 0 + (bb + 0.75 * u) - Math.pow(Math.abs(k), 2.4) * (bb + 0.75 * u - (ys + hb));
      return axisX ? new Vector3(k * (x0 + 0.1 * u), hh, 0) : new Vector3(0, hh, k * (x0 + 0.1 * u) * asp);
    });
    return sweep(pts, 0.17 * u, { sides: 8, samples: 36 });
  };
  c.b.parts.add(gold, arch(true));
  c.b.parts.add(gold, arch(false));
  c.b.parts.add(gold, place(blob(0.42 * u, 0.42 * u, 0.42 * u, { w: 14, h: 10 }), [0, bb + 0.85 * u, 0]));
  c.b.parts.add(M.lacquer('#e8ecff'), place(blob(0.14 * u, 0.14 * u, 0.14 * u, { w: 8, h: 6 }), [0, bb + 1.3 * u, 0]));
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const cowboy: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.06, -0.05);
  const ys = 0.2 * bb, x0 = snugX(c, ys) + 0.1 * u;
  const top = bb + 1.9 * u, hc = top - ys;
  const felt = M.felt('#b0804f');
  const prof = spline([[x0, ys - 0.05 * u], [x0 * 1.04, ys + hc * 0.3], [x0 * 1.02, ys + hc * 0.65], [x0 * 0.92, ys + hc * 0.92], [x0 * 0.78, top - 0.03 * u], [x0 * 0.4, top], [0, top]], 22);
  c.b.parts.add(felt, loft([prof], lo(c, {
    seg: 72,
    deform: (p, th, _r, y) => {
      const t = smooth(ys + hc * 0.55, top, y);
      const front = Math.max(0, -Math.sin(th));
      p.x *= 1 - 0.14 * smooth(ys + hc * 0.2, top, y) * front * front;
      p.y -= 0.95 * u * t * t * Math.exp(-((p.x / (x0 * 0.45)) ** 2));
    },
  })));
  // wide brim, rolled up hard at the sides and flicked at the front
  c.b.parts.add(felt, brim(c, x0, ys - 0.05 * u, 4.4 * u, 0.3 * u, (th, e) => e * (3.2 * u * Math.cos(th) ** 2 - 0.9 * u * Math.max(0, -Math.sin(th)) ** 2 + 0.6 * u * Math.max(0, Math.sin(th))), 96));
  // twisted rope band and a small brass star
  const rope = M.rope('#d8c08a');
  const path = ringPath(x0 * 1.04 + 0.12 * u, (x0 * 1.04 + 0.12 * u) * (c.c / c.a), ys + 0.5 * u, c.s.backPad / 2, 28);
  c.b.parts.add(rope, scaleUV(sweep(path, 0.2 * u, { closed: true, sides: 8, samples: 96 }), 1, 36));
  c.b.parts.add(M.brass(), place(slab(starShape(5, 0.55 * u, 0.24 * u), 0.1 * u, 0.04 * u), [0, ys + 0.5 * u, -(x0 * 1.04 + 0.4 * u) * (c.c / c.a)], [0, Math.PI, 0]));
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const party: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.12 * jaunt(c), -0.2 * jaunt(c));
  const ys = 0.4 * bb, x0 = snugX(c, ys) + 0.1 * u;
  const hh = 5.2 * u;
  const prof = spline([[0, ys], [x0, ys], [x0 * 0.98, ys + 0.2 * u], [x0 * 0.7, ys + hh * 0.35], [x0 * 0.38, ys + hh * 0.7], [x0 * 0.08, ys + hh * 0.97], [0, ys + hh]], 30);
  const tints = [new Color(c.accent), new Color('#ffd34d'), new Color('#ffffff'), new Color(c.accent), new Color('#2fb6a6'), new Color('#ffffff')];
  const geo = loft([prof], lo(c, { seg: 56, uRep: 8, vRep: 3 }));
  paint(geo, (p) => {
    const a = Math.atan2(p.z, p.x);
    const k = Math.floor(((a / TAU + 1) * 6 + (p.y - ys) / (1.4 * u)) % 6);
    return tints[(k + 6) % 6];
  });
  c.b.parts.add(M.foil(), geo);
  c.b.parts.add(M.gold(), loft([roundEdge(x0, ys + 0.08 * u, 0.12 * u, 0.12 * u, 8, -Math.PI / 2, (3 * Math.PI) / 2)], lo(c, { seg: 56 })));
  c.b.parts.add(M.fuzzy('#ffd36b'), fuzzBall(0.85 * u, 70, 9, '#f5b93a', '#ffe9a6').translate(0, ys + hh + 0.55 * u, 0));
  // thin elastic under the chin (stays still while the hat tilts)
  const f = c.fit, L = (p: number[]) => new Vector3(p[0], p[1] - c.s.cy, p[2] - c.s.cz);
  const e = (sx: number) => [
    new Vector3(sx * x0 * 0.9, ys + 0.1 * u, -0.1 * u * 0),
    new Vector3(sx * (f.earR[0] - 0.4 * u), L(f.earR).y + 0.3 * u, L(f.earR).z - 1.1 * u),
    new Vector3(sx * f.chin[0] + sx * 0.55 * c.s.rx, L(f.chin).y + 0.1 * u, L(f.chin).z + 1.3 * u),
  ];
  const strap = [...e(-1), new Vector3(0, L(f.chin).y - 0.15 * u, L(f.chin).z + 0.6 * u), ...e(1).reverse()];
  c.fixed.add(M.plastic('#f2eee4'), sweep(strap, 0.07 * u, { sides: 5, samples: 40 }));
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const beanie: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.2, 0.03);
  // Pulled down to the middle of the forehead and over the tops of the ears.
  const ys = -0.16 * bb, x0 = snugX(c, ys) + 0.12 * u;
  const cuffH = 1.55 * u;
  const RIBS = 36;
  const zc = c.s.backPad / 2;
  const dyed = (k: number) => new Color(c.accent).lerp(new Color('#1c1714'), k).getStyle();
  /** Ribs stand out from the cloth, and it gives a little here and there. */
  const ribbed = (p: Vector3, th: number, k: number) => {
    const out = 1 + (0.055 * u * Math.cos(th * RIBS) * k + 0.05 * u * Math.sin(th * 3 + p.y * 1.7) * Math.sin(p.y * 1.1 + 1)) / Math.max(x0, 1e-3);
    p.x *= out;
    p.z = zc + (p.z - zc) * out;
  };
  const body = capProfile(c, ys + cuffH * 0.55, 0.24 * u, 0.32 * u, 14).filter((_, i) => i % 2 === 0);
  c.b.parts.add(M.knit(dyed(0.35)), scaleUV(loft([body], lo(c, {
    seg: RIBS * 4,
    deform: (p, th, _r, y) => {
      const t = smooth(0.25 * bb, bb + 1.1 * u, y);
      ribbed(p, th, 1 - 0.55 * t);
      p.z += 1.15 * u * t * t;
      p.y -= 0.45 * u * t * t;
    },
  })), 3, 3));
  // The cuff: folded once, thicker, the ribs running on down it.
  const cuff = loft([spline([[x0 - 0.05 * u, ys + 0.05 * u], [x0 + 0.26 * u, ys], [x0 + 0.46 * u, ys + cuffH * 0.35], [x0 + 0.44 * u, ys + cuffH * 0.8], [x0 + 0.24 * u, ys + cuffH + 0.06 * u], [x0 - 0.05 * u, ys + cuffH - 0.05 * u]], 10)], lo(c, { seg: RIBS * 4, deform: (p, th) => ribbed(p, th, 1.25) }));
  c.b.parts.add(M.knit(dyed(0.28)), scaleUV(cuff, 3, 1));
  c.b.parts.add(M.leather('#5a3b28'), place(slab(starShape(4, 0.5 * u, 0.5 * u), 0.08 * u, 0.03 * u).scale(0.7, 0.45, 1), [0.9 * u, ys + cuffH * 0.5, -(x0 + 0.56 * u) * (c.c / c.a) + zc], [0, Math.PI, 0.1]));
  return wrap(c, { cover: coverAt(c, h, ys + 0.3 * u) }, h);
};

const halo: Fn = (c) => {
  const { u, bb } = c;
  const g = new Group();
  c.pivot.add(g);
  const R = c.a * 0.82;
  // slightly bent ring: the height wobbles round it
  const path = ringPath(R, R * 0.92, 0, 0, 40, (th) => 0.16 * u * Math.sin(th * 2 + 0.6) + 0.1 * u * Math.cos(th));
  c.b.parts.add(M.glow('#ffd666', 1.6), sweep(path, 0.42 * u, { closed: true, sides: 12, samples: 90 }));
  c.b.parts.add(M.glowSoft('#ffd666'), sweep(path, 0.85 * u, { closed: true, sides: 12, samples: 90 }));
  g.position.set(0, bb + 2.2 * u + c.s.tall, 0);
  g.rotation.set(0.12, 0, -0.1);
  const base = g.position.y;
  c.b.updaters.push((_dt, t, sway) => {
    g.position.y = base + Math.sin(t * 1.5) * 0.18 * u;
    g.rotation.x = 0.12 + Math.sin(t * 1.1) * 0.04 - sway.z * 0.02;
    g.rotation.z = -0.1 + Math.cos(t * 0.9) * 0.05 + sway.x * 0.02;
  });
  return wrap(c, {}, g);
};

const horns: Fn = (c) => {
  const { u } = c;
  const h = tilt(c, 0, 0);
  const lac = M.lacquer('#c4202c');
  for (const s of [-1, 1]) {
    const bx = s * c.a * 0.52, by = c.bb * 0.68, bz = -c.c * 0.2;
    // Out through the spikes, if there are any, without growing into antlers.
    const k = 1 + Math.min(0.8, c.s.tall / (4 * u));
    const path = [[0, -0.5, 0], [0.6, 1.0, -0.3], [1.6, 2.6, -0.7], [1.9, 4.2, -1.5], [1.3, 5.2, -2.4]].map(([x, y, z]) => new Vector3(bx + s * x * u * k, by + y * u * k, bz + z * u * k));
    c.b.parts.add(lac, spike(path, 0.95 * u * Math.sqrt(k), 0.0, { sides: 14 }));
    c.b.parts.add(M.lacquer('#2a0c10'), loft([roundEdge(0, 0, 1.08 * u, 0.28 * u, 8, -Math.PI / 2, (3 * Math.PI) / 2)], { ex: 1, ez: 1, seg: 18 }).translate(bx, by - 0.4 * u, bz));
  }
  return wrap(c, {}, h);
};

/** Points along a dome profile from one side over the top to the other (for straps and arches). */
function domePath(profile: P2[], axisX: boolean, out: number, asp: number, from = 0.0): Vector3[] {
  const pts: Vector3[] = [];
  const side = (k: number) => profile.filter((_, i) => i % 3 === 0 && i / profile.length >= from).map(([r, y]) => (axisX ? new Vector3(k * (r + out), y, 0) : new Vector3(0, y, k * (r + out) * asp)));
  const a = side(-1), b = side(1).reverse();
  pts.push(...a, ...b.slice(1));
  return pts;
}

const chef: Fn = (c) => {
  const { u } = c;
  const h = tilt(c, 0.05, 0.03);
  const ys = 0.18 * c.bb, x0 = snugX(c, ys) + 0.12 * u;
  const cot = M.cotton();
  const bandH = 1.6 * u;
  c.b.parts.add(cot, loft([[[x0 - 0.02 * u, ys], [x0 + 0.18 * u, ys + 0.08 * u], [x0 + 0.24 * u, ys + 0.5 * u], [x0 + 0.24 * u, ys + bandH - 0.3 * u], [x0 + 0.16 * u, ys + bandH - 0.04 * u], [x0 * 1.02, ys + bandH]]], lo(c, { seg: 64, uRep: 6, vRep: 1 })));
  const y0 = ys + bandH - 0.05 * u;
  const prof = spline([[x0 * 1.02, y0], [x0 * 1.08, y0 + 1.5 * u], [x0 * 1.26, y0 + 3.2 * u], [x0 * 1.42, y0 + 5.0 * u], [x0 * 1.4, y0 + 6.1 * u], [x0 * 1.16, y0 + 7.2 * u], [x0 * 0.7, y0 + 7.7 * u], [0, y0 + 7.8 * u]], 30);
  c.b.parts.add(cot, loft([prof], lo(c, {
    seg: 120, uRep: 8, vRep: 4,
    deform: (p, th, _r, y) => {
      const t = smooth(y0, y0 + 2.5 * u, y) * (1 - smooth(y0 + 6.5 * u, y0 + 7.8 * u, y));
      const k = 1 + 0.055 * t * Math.sin(th * 28) + 0.02 * t * Math.sin(th * 7 + 1);
      p.x *= k; p.z = (p.z - c.s.backPad / 2) * k + c.s.backPad / 2;
      p.y += 0.15 * u * t * Math.sin(th * 28 + 1.3);
    },
  })));
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const viking: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.06, 0.0);
  const asp = c.c / c.a;
  const ys = 0.16 * bb, x0 = snugX(c, ys) + 0.12 * u;
  const prof = capProfile(c, ys, 0.14 * u, 1.3 * u, 14);
  const steel = M.steel();
  c.b.parts.add(steel, scaleUV(loft([prof], lo(c, { seg: 72 })), 2, 2));
  // brass brow band with rivets
  const bh = 1.15 * u;
  c.b.parts.add(M.brass(), loft([[[x0 + 0.02 * u, ys - 0.05 * u], [x0 + 0.34 * u, ys + 0.05 * u], [x0 + 0.4 * u, ys + bh * 0.5], [x0 + 0.34 * u, ys + bh - 0.05 * u], [x0 + 0.02 * u, ys + bh]]], lo(c, { seg: 72, uRep: 4, vRep: 1 })));
  for (let i = 0; i < 18; i++) {
    const th = (i / 18) * TAU;
    c.b.parts.add(M.polished('#cfd4da'), place(blob(0.15 * u, 0.15 * u, 0.15 * u, { w: 8, h: 6 }), [Math.cos(th) * (x0 + 0.4 * u), ys + bh * 0.5, Math.sin(th) * (x0 + 0.4 * u) * asp + c.s.backPad / 2]));
  }
  // brass straps over the top
  for (const ax of [true, false]) c.b.parts.add(M.brass(), sweep(domePath(prof, ax, 0.1 * u, asp, 0.1), 0.2 * u, { sides: 6, samples: 60, squash: 0.45 }));
  c.b.parts.add(M.brass(), place(blob(0.4 * u, 0.5 * u, 0.4 * u, { w: 12, h: 8 }), [0, bb + 1.25 * u, 0]));
  // bone horns with ridges and dark tips
  for (const s of [-1, 1]) {
    const bx = x0 + 0.2 * u, by = ys + 1.0 * u;
    const path = [new Vector3(s * bx, by, 0), new Vector3(s * (bx + 1.5 * u), by + 0.2 * u, -0.3 * u), new Vector3(s * (bx + 2.9 * u), by + 1.3 * u, -0.6 * u), new Vector3(s * (bx + 3.4 * u), by + 3.0 * u, -0.9 * u), new Vector3(s * (bx + 2.7 * u), by + 4.6 * u, -1.3 * u)];
    const g = spike(path, 0.75 * u, 0.0, { sides: 14, ridges: 7, ridge: 0.07 });
    paint(g, (p) => new Color('#f0e4c8').lerp(new Color('#4a3a2a'), smooth(by + 2.8 * u, by + 4.6 * u, p.y)));
    c.b.parts.add(M.bone(), g);
    c.b.parts.add(M.brass(), loft([spline([[0.95 * u, 0], [0.8 * u, 0.35 * u], [0.78 * u, 0.7 * u]], 6)], { ex: 1, ez: 1, seg: 20 }).rotateZ(s * -Math.PI / 2).translate(s * (bx - 0.3 * u), by, 0));
  }
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const cone: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.16 * jaunt(c), -0.12 * jaunt(c));
  const ys = 0.42 * bb, bR = (snugX(c, ys) + 0.15 * u) * 0.86, ht = 7.0 * u;
  const pts: P2[] = [[bR, ys + 0.3 * u], [bR * 0.82, ys + ht * 0.3], [bR * 0.52, ys + ht * 0.66], [0.5 * u, ys + ht * 0.98], [0.46 * u, ys + ht]];
  const prof = spline(pts, 24);
  const rAt = (y: number) => { for (let i = 0; i < prof.length - 1; i++) if (prof[i][1] <= y && prof[i + 1][1] >= y) return prof[i][0] + ((prof[i + 1][0] - prof[i][0]) * (y - prof[i][1])) / (prof[i + 1][1] - prof[i][1] || 1); return 0.4 * u; };
  const orange = M.plastic('#ff6a1c');
  c.b.parts.add(orange, loft([[...prof, [0.2 * u, ys + ht + 0.02 * u], [0, ys + ht + 0.02 * u]]], lo(c, { seg: 56 })));
  // reflective bands sit just proud of the cone
  const refl = M.glass('#f6f6f2', 1);
  for (const [f0, f1] of [[0.34, 0.5], [0.62, 0.74]]) {
    const y0 = ys + ht * f0, y1 = ys + ht * f1;
    const band = [[rAt(y0) + 0.02 * u, y0], [rAt(y0) + 0.07 * u, y0 + 0.04 * u], [rAt((y0 + y1) / 2) + 0.07 * u, (y0 + y1) / 2], [rAt(y1) + 0.07 * u, y1 - 0.04 * u], [rAt(y1) + 0.02 * u, y1]] as P2[];
    c.b.parts.add(M.reflect(), loft([band], lo(c, { seg: 56 })));
  }
  void refl;
  // heavy square base with rounded corners
  const bw = bR * 1.22;
  const sh = new Shape();
  const rr = 0.5 * u;
  sh.moveTo(-bw + rr, -bw); sh.lineTo(bw - rr, -bw); sh.quadraticCurveTo(bw, -bw, bw, -bw + rr); sh.lineTo(bw, bw - rr); sh.quadraticCurveTo(bw, bw, bw - rr, bw);
  sh.lineTo(-bw + rr, bw); sh.quadraticCurveTo(-bw, bw, -bw, bw - rr); sh.lineTo(-bw, -bw + rr); sh.quadraticCurveTo(-bw, -bw, -bw + rr, -bw);
  c.b.parts.add(orange, place(slab(sh, 0.5 * u, 0.14 * u), [0, ys + 0.05 * u, c.s.backPad / 2], [Math.PI / 2, 0, 0]));
  // Cut hair below the thick base, or locks would cross its edge.
  return wrap(c, { cover: coverAt(c, h, ys - 0.35 * u) }, h);
};

const propeller: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, 0.08, 0.05);
  const ys = 0.22 * bb, x0 = snugX(c, ys) + 0.1 * u;
  const cols = [new Color(c.accent), new Color('#f4efe4'), new Color('#ffcf3f')];
  const prof = capProfile(c, ys, 0.16 * u, 0.5 * u, 14);
  const g = loft([prof], lo(c, {
    seg: 72, uRep: 6, vRep: 3,
    deform: (p, th) => { const k = 1 - 0.012 * Math.pow(Math.abs(Math.sin(th * 3)), 12) * 3; p.x *= k; p.z = (p.z - c.s.backPad / 2) * k + c.s.backPad / 2; },
  }));
  paint(g, (p) => cols[((Math.floor(((Math.atan2(p.z, p.x) / TAU + 1.0001) * 6) % 6)) % 3 + 3) % 3]);
  c.b.parts.add(M.fuzzy('#ffffff'), g);
  c.b.parts.add(M.satin('#22283a'), loft([[[x0 - 0.02 * u, ys - 0.05 * u], [x0 + 0.3 * u, ys + 0.1 * u], [x0 + 0.36 * u, ys + 0.45 * u], [x0 + 0.3 * u, ys + 0.8 * u], [x0 - 0.02 * u, ys + 0.9 * u]]], lo(c, { seg: 64, uRep: 4, vRep: 1 })));
  c.b.parts.add(M.plastic('#ffcf3f'), place(blob(0.55 * u, 0.4 * u, 0.55 * u, { w: 14, h: 8 }), [0, bb + 0.4 * u, 0]));
  // the propeller: stem plus two twisted blades that spin
  const prop = new Group();
  prop.position.set(0, bb + 1.3 * u, 0);
  h.add(prop);
  const pp = new Parts();
  pp.add(M.polished('#d0d4da'), place(blob(0.22 * u, 0.8 * u, 0.22 * u, { w: 8, h: 6 }), [0, -0.3 * u, 0]));
  for (let i = 0; i < 2; i++) {
    const sh = new Shape();
    const L = 3.4 * u, W = 0.95 * u;
    sh.moveTo(0.15 * u, -W * 0.4); sh.quadraticCurveTo(L * 0.55, -W * 0.7, L, -W * 0.35); sh.quadraticCurveTo(L * 1.06, 0, L, W * 0.35); sh.quadraticCurveTo(L * 0.55, W * 0.7, 0.15 * u, W * 0.4); sh.closePath();
    const bl = slab(sh, 0.05 * u, 0.04 * u, 10);
    // twist: pitch grows towards the tip
    const pa = bl.getAttribute('position');
    for (let k = 0; k < pa.count; k++) { const x = pa.getX(k), z = pa.getY(k); const a = 0.15 + (x / L) * 0.45; const zz = pa.getZ(k); pa.setY(k, z * Math.cos(a) - zz * Math.sin(a)); pa.setZ(k, z * Math.sin(a) + zz * Math.cos(a)); }
    bl.computeVertexNormals();
    bl.rotateX(Math.PI / 2);
    bl.rotateY(i * Math.PI);
    pp.add(M.plastic(i ? '#ffcf3f' : c.accent), bl);
  }
  pp.add(M.polished('#d0d4da'), place(blob(0.24 * u, 0.2 * u, 0.24 * u, { w: 10, h: 6 }), [0, 0.35 * u, 0]));
  for (const m of pp.build()) prop.add(m);
  let spin = 0;
  c.b.updaters.push((dt, _t, sway) => { spin += (5 + sway.length() * 40) * dt; prop.rotation.y = spin; });
  return wrap(c, { cover: coverAt(c, h, ys - 0.1 * u) }, h);
};

const duck: Fn = (c) => {
  const { u, bb } = c;
  const g = new Group();
  g.position.set(0, bb + 1.5 * u + c.s.tall * 0.75, c.s.backPad / 2);
  c.pivot.add(g);
  const yel = M.rubber('#ffbe0a'), org = M.rubber('#ff8a1c'), blk = M.wet('#1a1214');
  const S = 1.45;
  const body = blob(2.3 * u * S, 1.6 * u * S, 3.0 * u * S, { w: 28, h: 18, shape: (p) => { if (p.z > 0) p.y += 0.5 * u * smooth(0.5 * u, 3 * u, p.z) * S; } });
  c.b.parts.add(yel, place(body, [0, 0, 0.2 * u]));
  c.b.parts.add(yel, place(blob(1.45 * u * S, 1.4 * u * S, 1.4 * u * S, { w: 24, h: 16 }), [0, 1.9 * u * S, -1.6 * u * S]));
  c.b.parts.add(org, place(blob(0.85 * u * S, 0.3 * u * S, 1.0 * u * S, { w: 16, h: 8, shape: (p) => { p.z -= 0.3 * u * Math.max(0, -p.z / (1.0 * u)); } }), [0, 1.65 * u * S, -3.0 * u * S], [0.1, 0, 0]));
  c.b.parts.add(org, place(blob(0.8 * u * S, 0.22 * u * S, 0.9 * u * S, { w: 16, h: 8 }), [0, 1.4 * u * S, -2.9 * u * S], [0.05, 0, 0]));
  for (const s of [-1, 1]) {
    c.b.parts.add(blk, place(blob(0.2 * u, 0.26 * u, 0.15 * u, { w: 10, h: 8 }), [s * 0.78 * u * S, 2.3 * u * S, -2.7 * u * S]));
    c.b.parts.add(M.wet('#ffffff'), place(blob(0.06 * u, 0.07 * u, 0.04 * u, { w: 6, h: 4 }), [s * 0.74 * u * S, 2.42 * u * S, -2.83 * u * S]));
    c.b.parts.add(yel, place(blob(0.5 * u * S, 1.0 * u * S, 1.7 * u * S, { w: 14, h: 10 }), [s * 2.1 * u * S, 0.35 * u * S, 0.5 * u], [0, s * 0.18, s * 0.5]));
  }
  c.b.finish(g);
  void bb;
  let vx = 0, vz = 0, ax = 0, az = 0;
  c.b.updaters.push((dt, t, sway) => {
    vz += (-az * 60 - vz * 6 - sway.x * 2) * dt; az += vz * dt;
    vx += (-ax * 60 - vx * 6 + sway.z * 2) * dt; ax += vx * dt;
    g.rotation.z = az + Math.sin(t * 2.3) * 0.025;
    g.rotation.x = ax + Math.sin(t * 1.7) * 0.02;
  });
  return wrap(c, {}, g);
};

const visor: Fn = (c) => {
  const { u, bb } = c;
  const h = tilt(c, -0.02, 0);
  const ys = 0.2 * bb, x0 = snugX(c, ys) + 0.1 * u;
  const green = M.satin('#1c6b3d');
  c.b.parts.add(green, loft([[[x0 - 0.02 * u, ys - 0.05 * u], [x0 + 0.2 * u, ys + 0.1 * u], [x0 + 0.25 * u, ys + 0.6 * u], [x0 + 0.2 * u, ys + 1.1 * u], [x0 - 0.02 * u, ys + 1.25 * u]]], lo(c, { seg: 64, uRep: 4, vRep: 1 })));
  // the translucent green peak, an arc across the front
  const peak = spline([[x0 + 0.1 * u, ys + 1.0 * u], [x0 + 1.2 * u, ys + 0.85 * u], [x0 + 2.4 * u, ys + 0.45 * u], [x0 + 3.4 * u, ys - 0.15 * u]], 8);
  const arc: [number, number] = [-Math.PI / 2 - 1.5, -Math.PI / 2 + 1.5];
  c.b.parts.add(M.glass('#3fbf6a', 0.62), loft([peak], lo(c, { seg: 40, arc, uRep: 2 })));
  // darker rolled rim along the edge
  const edge = Array.from({ length: 41 }, (_, i) => { const th = arc[0] + ((arc[1] - arc[0]) * i) / 40; const r = x0 + 3.4 * u; return new Vector3(Math.cos(th) * r, ys - 0.15 * u, Math.sin(th) * r * (c.c / c.a) + c.s.backPad / 2); });
  c.b.parts.add(M.satin('#12462a'), sweep(edge, 0.12 * u, { sides: 8, samples: 60 }));
  // elastic round the back
  const back = Array.from({ length: 15 }, (_, i) => { const th = arc[1] + ((TAU - 3.0) * i) / 14; const r = x0 + 0.02 * u; return new Vector3(Math.cos(th) * r, ys + 0.6 * u, Math.sin(th) * r * (c.c / c.a) + c.s.backPad / 2); });
  void back;
  return wrap(c, {}, h);
};

export function buildHat(id: string, c: Ctx): Wearable | null {
  const t: Record<string, Fn> = { fedora, crown, cowboy, party, beanie, halo, horns, chef, viking, cone, propeller, duck, visor };
  return t[id]?.(c) ?? null;
}
