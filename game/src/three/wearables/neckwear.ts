// Neckwear. Built in head space round the neck: it sits outside a collar (neck radius plus about 0.8) and drapes onto the chest.
import { Color, Quaternion, Shape, TorusGeometry, Vector3 } from 'three';
import type { Ctx } from './ctx';
import { wrap } from './ctx';
import { blob, loft, mat, paint, place, rng, roundEdge, scaleUV, sweep, TAU } from './kit';
import { M } from './mats';
import { dotsMap, stripesMap } from './tex';
import { feather, slab, starShape, tuft } from './props';
import type { Wearable } from './types';

type Fn = (c: Ctx) => Wearable;

/** Geometry of the neck: centre, radii and a friendly unit. */
function neck(c: Ctx) {
  const f = c.fit;
  const [nx, ny, nz] = f.neckCenter;
  return { nx, ny, nz, rx: f.neckRadiusX, rz: f.neckRadiusZ, u: c.u };
}
type N = ReturnType<typeof neck>;

/** A closed loop round the neck at `off` outside the skin, dropping `drop` at the chest and a little at the sides. */
function loopPts(n: N, off: number, drop: number, n_ = 40, sideDrop = 0.25): Vector3[] {
  return Array.from({ length: n_ }, (_, i) => {
    const th = (i / n_) * TAU;
    const front = Math.max(0, -Math.sin(th));
    const d = drop * Math.pow(front, 1.4) + sideDrop * drop * Math.abs(Math.cos(th)) * 0.5;
    return new Vector3(n.nx + Math.cos(th) * (n.rx + off), n.ny - d, n.nz + Math.sin(th) * (n.rz + off));
  });
}

const boa: Fn = (c) => {
  const n = neck(c), u = n.u;
  const base = new Color(c.accent), tip = new Color(c.accent).offsetHSL(0.02, 0.0, 0.22);
  // a soft rope core
  const core = loopPts(n, 1.05 * u, 0.9 * u, 36);
  const g = sweep(core, 0.8 * u, { closed: true, sides: 8, samples: 90 });
  paint(g, base.clone().multiplyScalar(0.75).getStyle());
  c.b.parts.add(M.fuzzy('#ffffff'), g);
  // two rings of feather blades fanning out and down
  const ring = (count: number, off: number, drop: number, len: number, lift: number, seed: number) => {
    const rr = rng(seed);
    const pts = loopPts(n, off, drop, 60);
    for (let i = 0; i < count; i++) {
      const t = (i / count) * TAU + rr() * 0.05;
      const k = (t / TAU) * pts.length;
      const p0 = pts[Math.floor(k) % pts.length], p1 = pts[(Math.floor(k) + 1) % pts.length];
      const p = p0.clone().lerp(p1, k % 1);
      const out = new Vector3(Math.cos(t), 0, Math.sin(t));
      const dir = out.clone().multiplyScalar(0.8 + rr() * 0.3).add(new Vector3(0, -0.6 + lift + (rr() - 0.5) * 0.5, 0)).add(new Vector3(-Math.sin(t), 0, Math.cos(t)).multiplyScalar((rr() - 0.5) * 0.9)).normalize();
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir);
      const roll = new Quaternion().setFromAxisAngle(dir, rr() * TAU);
      const fe = feather(len * (0.8 + rr() * 0.4), 0.62 * u * (0.8 + rr() * 0.4), 0.3 + rr() * 0.5, base.clone().multiplyScalar(0.8 + rr() * 0.25).getStyle(), tip.getStyle(), seed * 100 + i, 6);
      fe.applyQuaternion(roll.premultiply(q));
      fe.translate(p.x, p.y, p.z);
      c.b.parts.add(M.feather(), fe);
    }
  };
  ring(70, 0.9 * u, 0.7 * u, 3.6 * u, 0.0, 3);
  ring(56, 1.3 * u, 1.3 * u, 4.2 * u, -0.25, 7);
  return wrap(c, {}, c.b.group);
};

const chain: Fn = (c) => {
  const n = neck(c), u = n.u;
  const gold = M.gold();
  const pts = loopPts(n, 0.95 * u, 3.4 * u, 48, 0.4);
  // chunky links, alternately turned, spaced along the loop
  const link = (roll: number) => new TorusGeometry(0.55 * u, 0.2 * u, 7, 12).scale(1.35, 1, 0.9).rotateZ(Math.PI / 2).rotateX(roll);
  const count = 44;
  const spaced = spacedPoints(pts, count);
  spaced.forEach((p, i) => {
    const nx = spaced[(i + 1) % count].clone().sub(spaced[(i + count - 1) % count]).normalize();
    const g = link(i % 2 ? 0 : Math.PI / 2);
    // turn the link so its long axis follows the chain
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), nx);
    g.applyQuaternion(q);
    g.translate(p.x, p.y, p.z);
    c.b.parts.add(gold, g);
  });
  // pendant: a coin with a rim, a star and a ruby
  const frontLow = new Vector3(n.nx, n.ny - 3.4 * u, n.nz - n.rz - 0.95 * u);
  const coin = loft([[[0, -0.18 * u], [1.15 * u, -0.18 * u], ...roundEdge(1.15 * u, 0, 0.2 * u, 0.22 * u, 6).slice(1), [1.0 * u, 0.2 * u], [0.9 * u, 0.1 * u], [0, 0.1 * u]]], { ex: 1, ez: 1, seg: 36 });
  coin.rotateX(-Math.PI / 2).translate(frontLow.x, frontLow.y - 1.3 * u, frontLow.z - 0.1 * u);
  c.b.parts.add(gold, coin);
  c.b.parts.add(M.brass(), place(slab(starShape(5, 0.62 * u, 0.28 * u), 0.12 * u, 0.04 * u), [frontLow.x, frontLow.y - 1.3 * u, frontLow.z - 0.32 * u], [0, Math.PI, 0]));
  c.b.parts.add(gold, new TorusGeometry(0.28 * u, 0.1 * u, 6, 12).translate(frontLow.x, frontLow.y - 0.1 * u, frontLow.z - 0.05 * u));
  return wrap(c, {}, c.b.group);
};

/** Points spaced evenly along a closed loop. */
function spacedPoints(pts: Vector3[], count: number): Vector3[] {
  const lens = [0];
  for (let i = 1; i <= pts.length; i++) lens.push(lens[i - 1] + pts[i % pts.length].distanceTo(pts[i - 1]));
  const total = lens[lens.length - 1];
  const out: Vector3[] = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = (i / count) * total;
    while (lens[j + 1] < d) j++;
    const t = (d - lens[j]) / (lens[j + 1] - lens[j] || 1);
    out.push(pts[j % pts.length].clone().lerp(pts[(j + 1) % pts.length], t));
  }
  return out;
}

const lei: Fn = (c) => {
  const n = neck(c), u = n.u;
  const pts = loopPts(n, 1.0 * u, 1.9 * u, 48, 0.3);
  c.b.parts.add(M.satin('#2c7a3f'), sweep(pts, 0.28 * u, { closed: true, sides: 6, samples: 90 }));
  const cols = [c.accent, '#ffd23f', '#ff7aa8', '#f7f2e6', '#ff8a3c'];
  const count = 22;
  const sp = spacedPoints(pts, count);
  const r = rng(5);
  sp.forEach((p, i) => {
    const out = new Vector3(p.x - n.nx, 0, p.z - n.nz).normalize();
    const nrm = out.clone().add(new Vector3(0, -0.15, 0)).normalize();
    const col = new Color(cols[i % cols.length]);
    // five rounded petals round a bright eye, a little cup of green leaves behind
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + i;
      const pg = blob(0.62 * u, 0.62 * u, 0.2 * u, { w: 6, h: 4 });
      paint(pg, col.clone().multiplyScalar(0.9 + r() * 0.2).getStyle());
      pg.translate(Math.cos(a) * 0.62 * u, Math.sin(a) * 0.62 * u, 0);
      pg.rotateX(-Math.PI / 2).rotateY(0);
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), nrm);
      pg.applyQuaternion(q);
      pg.translate(p.x, p.y, p.z);
      c.b.parts.add(M.vcol(), pg);
    }
    const eye = blob(0.3 * u, 0.3 * u, 0.22 * u, { w: 7, h: 5 });
    paint(eye, i % 3 === 0 ? '#c43d1b' : '#ffcf2e');
    eye.rotateX(-Math.PI / 2).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), nrm));
    eye.translate(p.x + nrm.x * 0.12 * u, p.y + nrm.y * 0.12 * u, p.z + nrm.z * 0.12 * u);
    c.b.parts.add(M.vcol(), eye);
    if (i % 2 === 0) {
      const lf = feather(1.7 * u, 0.42 * u, 0.1, '#1f6a34', '#4aa65a', 30 + i, 4);
      lf.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out.clone().add(new Vector3(0, -0.2, 0)).normalize()));
      lf.translate(p.x, p.y, p.z);
      c.b.parts.add(M.feather(), lf);
    }
  });
  return wrap(c, {}, c.b.group);
};

const scarf: Fn = (c) => {
  const n = neck(c), u = n.u;
  const stripes = mat(`scarf${c.accent}`, { color: '#ffffff', roughness: 1, sheen: 1, sheenColor: new Color('#ffffff'), sheenRoughness: 0.7, map: stripesMap([c.accent, '#f3ecd9', c.accent, '#2b2a33'], true) });
  // two wraps round the neck, flattened and slightly offset in height
  const wrapPts = (off: number, y: number) => loopPts(n, off, 0.5 * u, 40, 0.2).map((p) => p.add(new Vector3(0, y, 0)));
  c.b.parts.add(stripes, scaleUV(sweep(wrapPts(1.0 * u, 0.5 * u), 1.0 * u, { closed: true, sides: 12, samples: 90, squash: 0.62 }), 1, 22));
  c.b.parts.add(stripes, scaleUV(sweep(wrapPts(1.15 * u, -0.45 * u), 1.0 * u, { closed: true, sides: 12, samples: 90, squash: 0.62 }), 1, 22));
  // the knot at the front-left and two tails with fringe
  const kx = -0.9 * u, kz = n.nz - n.rz - 1.9 * u, ky = n.ny - 0.2 * u;
  c.b.parts.add(stripes, place(blob(1.25 * u, 1.0 * u, 0.9 * u, { w: 14, h: 10, bump: (d) => 0.07 * Math.sin(d.x * 9 + d.y * 7) }), [kx, ky, kz], [0, 0.2, 0.2]));
  const tail = (x: number, len: number, z0: number, lean: number) => {
    const path = [new Vector3(x, ky - 0.4 * u, z0), new Vector3(x + lean * 0.3, ky - len * 0.35, z0 - 0.35 * u), new Vector3(x + lean * 0.7, ky - len * 0.7, z0 - 0.25 * u), new Vector3(x + lean, ky - len, z0 - 0.1 * u)];
    c.b.parts.add(stripes, scaleUV(sweep(path, 1.0 * u, { sides: 10, samples: 24, squash: 0.22, up: new Vector3(1, 0, 0) }), 1, 7));
    // fringe tufts along the end
    for (let i = 0; i < 9; i++) {
      const fx = x + lean + (i / 8 - 0.5) * 1.8 * u;
      const tg = tuft(0.9 * u, 0.1 * u, c.accent, '#f3ecd9', 0.0);
      tg.rotateX(Math.PI).translate(fx, ky - len + 0.02 * u, z0 - 0.1 * u);
      c.b.parts.add(M.fuzzy('#ffffff'), tg);
    }
  };
  tail(kx - 0.35 * u, 4.2 * u, kz - 0.5 * u, -0.4 * u);
  tail(kx + 0.55 * u, 3.1 * u, kz - 0.3 * u, 0.5 * u);
  return wrap(c, {}, c.b.group);
};

const bowtie: Fn = (c) => {
  const n = neck(c), u = n.u;
  const base = new Color(c.accent).multiplyScalar(0.75);
  const hex = '#' + base.getHexString();
  const mt = mat(`bow${hex}`, { color: '#ffffff', roughness: 0.4, sheen: 1, sheenColor: new Color('#ffffff'), sheenRoughness: 0.3, clearcoat: 0.2, map: dotsMap(hex, '#f6efe0') });
  // At collar height, on a band round the neck. The throat is well inside the measured neck radius, which takes in the
  // slope down to the chest. Brick's beard covers all of that, so his sits on the shirt below it.
  const beard = c.fit.token === 'bars';
  const front = 0.7 * n.rz + 0.25 * u;
  const pos = beard ? new Vector3(0, n.ny - 7 * u, n.nz - n.rz - 2.35 * u) : new Vector3(0, n.ny - u, n.nz - front - 0.35 * u);
  if (!beard) {
    // Deeper and squarer behind than in front, as the neck is, so the whole band lies outside the skin.
    const band = Array.from({ length: 40 }, (_, i) => {
      const th = (i / 40) * TAU, cs = Math.cos(th), sn = Math.sin(th);
      const x = sn > 0 ? Math.sign(cs) * Math.abs(cs) ** 0.7 : cs;
      return new Vector3(x * (n.rx + 0.2 * u), pos.y, n.nz + sn * (sn < 0 ? front : n.rz + 0.35 * u));
    });
    c.b.parts.add(M.satin(hex), sweep(band, 0.25 * u, { closed: true, sides: 8, samples: 80 }));
  }
  for (const s of [-1, 1]) {
    const w = new Shape();
    const X = (v: number) => v * s * u, Y = (v: number) => v * u;
    w.moveTo(0, Y(0.25));
    w.bezierCurveTo(X(1.0), Y(0.9), X(2.2), Y(1.5), X(3.1), Y(1.55));
    w.bezierCurveTo(X(3.4), Y(0.7), X(3.4), Y(-0.7), X(3.1), Y(-1.55));
    w.bezierCurveTo(X(2.2), Y(-1.5), X(1.0), Y(-0.9), 0, Y(-0.25));
    w.closePath();
    const g = slab(w, 0.4 * u, 0.12 * u, 14);
    scaleUV(g, 0.3 / u, 0.3 / u);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setZ(i, z + 0.05 * x * x / u); } // the wings lie back round the neck
    g.computeVertexNormals();
    c.b.parts.add(mt, g.translate(pos.x, pos.y, pos.z).rotateZ(0));
  }
  c.b.parts.add(mt, place(blob(0.7 * u, 0.85 * u, 0.6 * u, { w: 12, h: 8 }), [pos.x, pos.y, pos.z - 0.2 * u]));
  return wrap(c, {}, c.b.group);
};

const medal: Fn = (c) => {
  const n = neck(c), u = n.u;
  const ribbon = mat(`ribbon${c.accent}`, { color: '#ffffff', roughness: 0.45, sheen: 1, sheenColor: new Color('#ffffff'), sheenRoughness: 0.3, map: stripesMap([c.accent, '#f6f0e0', c.accent], false) });
  const apex = new Vector3(0, n.ny - 3.2 * u, n.nz - n.rz - 1.1 * u);
  const path: Vector3[] = [apex.clone()];
  const side = (sx: number) => [new Vector3(sx * 1.1 * u, n.ny - 1.9 * u, n.nz - n.rz - 0.95 * u), new Vector3(sx * (n.rx + 0.95 * u), n.ny - 0.5 * u, n.nz - n.rz * 0.4), new Vector3(sx * (n.rx + 0.8 * u), n.ny + 0.2 * u, n.nz + n.rz * 0.7)];
  const back = [new Vector3(0, n.ny + 0.25 * u, n.nz + n.rz + 0.8 * u)];
  const full = [...path, ...side(1), ...back, ...side(-1).reverse()];
  c.b.parts.add(ribbon, scaleUV(sweep(full, 0.85 * u, { closed: true, sides: 6, samples: 100, squash: 0.12, up: new Vector3(0, 1, 0) }), 1, 1));
  // the medal: a rimmed gold disc with a raised star, hung on a small ring
  const gold = M.gold();
  const cy = apex.y - 2.3 * u;
  const disc = loft([[[0, -0.16 * u], [1.55 * u, -0.16 * u], ...roundEdge(1.55 * u, 0.02 * u, 0.2 * u, 0.2 * u, 6).slice(1), [1.3 * u, 0.2 * u], [1.15 * u, 0.1 * u], [0, 0.1 * u]]], { ex: 1, ez: 1, seg: 40 });
  disc.rotateX(-Math.PI / 2).translate(0, cy, apex.z - 0.15 * u);
  c.b.parts.add(gold, disc);
  c.b.parts.add(M.brass(), place(slab(starShape(5, 0.95 * u, 0.4 * u), 0.14 * u, 0.05 * u), [0, cy - 0.05 * u, apex.z - 0.38 * u], [0, Math.PI, 0]));
  c.b.parts.add(gold, new TorusGeometry(0.3 * u, 0.1 * u, 6, 12).translate(0, cy + 1.75 * u, apex.z - 0.1 * u));
  return wrap(c, {}, c.b.group);
};

const pearls: Fn = (c) => {
  const n = neck(c), u = n.u;
  const r = rng(21);
  const pm = mat('pearl', { color: '#ffffff', vertexColors: true, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 1, sheenColor: new Color('#ffd8e8'), iridescence: 0.8, iridescenceIOR: 1.4, envMapIntensity: 1.2 });
  const strand = (off: number, drop: number, count: number, size: number, sideDrop: number) => {
    const pts = loopPts(n, off, drop, 56, sideDrop);
    const sp = spacedPoints(pts, count);
    for (const p of sp) {
      const g = blob(size, size, size, { w: 9, h: 6 });
      paint(g, new Color('#f6efe6').lerp(new Color(r() > 0.5 ? '#ffd9e6' : '#dfe9ff'), r() * 0.5));
      c.b.parts.add(pm, g.translate(p.x, p.y, p.z));
    }
  };
  strand(0.9 * u, 0.9 * u, 30, 0.34 * u, 0.2);
  strand(1.25 * u, 3.4 * u, 40, 0.4 * u, 0.5);
  // a clasp and a tassel of pearls at the front of the long strand
  const tipP = new Vector3(0.3 * u, n.ny - 3.4 * u - 0.35 * u, n.nz - n.rz - 1.25 * u - 0.3 * u);
  c.b.parts.add(M.gold(), new TorusGeometry(0.3 * u, 0.09 * u, 6, 12).translate(tipP.x, tipP.y, tipP.z));
  for (let i = 0; i < 4; i++) { const g = blob(0.36 * u, 0.36 * u, 0.36 * u, { w: 9, h: 6 }); paint(g, '#f6efe6'); c.b.parts.add(pm, g.translate(tipP.x, tipP.y - 0.55 * u - i * 0.62 * u, tipP.z)); }
  return wrap(c, {}, c.b.group);
};

export function buildNeck(id: string, c: Ctx): Wearable | null {
  const t: Record<string, Fn> = { boa, chain, lei, scarf, bowtie, medal, pearls };
  return t[id]?.(c) ?? null;
}
