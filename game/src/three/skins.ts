import { Color, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { DiceId, FinishId } from '../cosmetics/types';

// Finishes for the board pieces and skins for the dice. Every material here is plain physical shading
// (no transmission: it would render the whole scene again) with a small shader patch where it needs to
// move. Material sets are cached, so ten pieces in the same finish share their materials.
//
// Patches are written to be safe: every division is guarded and nothing can go negative before a pow,
// because a single NaN pixel turns the bloom pass black.

/** One clock for every animated finish: a component sets `.value` (seconds) each frame. */
export const SKIN_TIME = { value: 0 };

const NOISE = /* glsl */ `
float skHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float skNoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(skHash(i), skHash(i + vec3(1,0,0)), f.x), mix(skHash(i + vec3(0,1,0)), skHash(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(skHash(i + vec3(0,0,1)), skHash(i + vec3(1,0,1)), f.x), mix(skHash(i + vec3(0,1,1)), skHash(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
// A small round point of light in some of the cells (not a square).
float skStar(vec3 q, float thr, float rad) {
  vec3 c = floor(q);
  float h = skHash(c);
  vec3 o = vec3(skHash(c + 7.1), skHash(c + 13.7), skHash(c + 3.3)) * 0.6 + 0.2;
  return step(thr, h) * smoothstep(rad, 0.0, length(fract(q) - o));
}
`;

interface Patch {
  /** Runs after the base colour is set (can change `diffuseColor`). */
  color?: string;
  /** Runs once the surface normal is known (can change `totalEmissiveRadiance`). */
  emissive?: string;
}

/** Adds object-space position and normal varyings, the shared clock and your snippets to a physical material. */
function patch<T extends MeshPhysicalMaterial>(m: T, key: string, p: Patch): T {
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = SKIN_TIME;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSP;\nvarying vec3 vSN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position;\nvSN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec3 vSP;\nvarying vec3 vSN;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${p.color ?? ''}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 skV = vViewPosition / max(length(vViewPosition), 1e-4);
        vec3 skN = normalize(normal + vec3(1e-5));
        float skF = clamp(1.0 - clamp(dot(skN, skV), 0.0, 1.0), 0.0, 1.0);
        ${p.emissive ?? ''}`,
      );
  };
  return m;
}

const phys = (o: ConstructorParameters<typeof MeshPhysicalMaterial>[0]) => {
  const m = new MeshPhysicalMaterial(o);
  m.clearcoatRoughness = Math.max(0.12, m.clearcoatRoughness);
  return m;
};

/** The materials a piece is built from. The builders name parts by role, the finish decides what each role looks like. */
export interface PieceMats {
  /** Main surface. */
  body: MeshPhysicalMaterial;
  /** Rims, rivets and the second metal. */
  trim: MeshPhysicalMaterial;
  /** The warm metal for crowns, prongs and coins. */
  gold: MeshPhysicalMaterial;
  /** Paint in (or tinted by) the player's colour. */
  accent: MeshPhysicalMaterial;
  /** Gems and windows. */
  glass: MeshPhysicalMaterial;
  /** Enamel ring in the player's colour: always plain, so the owner stays readable. */
  glow: MeshPhysicalMaterial;
  /** Black lacquer, engraving and rubber. */
  dark: MeshStandardMaterial;
  /** The felt underside of the base. */
  felt: MeshStandardMaterial;
}

const mix = (a: string, b: string, t: number) => '#' + new Color(a).lerp(new Color(b), t).getHexString();

const cache = new Map<string, PieceMats>();

/** Material set for a finish in a player's colour (cached). */
export function finishMaterials(finish: FinishId, color: string): PieceMats {
  const key = `${finish}|${color}`;
  let set = cache.get(key);
  if (!set) {
    set = build(finish, color);
    cache.set(key, set);
  }
  return set;
}

function build(finish: FinishId, color: string): PieceMats {
  const base = {
    glow: phys({ color, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.18, emissive: new Color(color), emissiveIntensity: 0 }),
    dark: new MeshStandardMaterial({ color: '#15181c', roughness: 0.35, metalness: 0.6 }),
    felt: new MeshStandardMaterial({ color: '#1d4a37', roughness: 1, metalness: 0 }),
  };
  // A cut stone: what one sees in it is the room, bent on the way in, thrown about between the facets at the back and
  // bent again on the way out, a little differently for each colour.
  const gem = (tint = 0.2) =>
    patch(phys({ color: '#020202', roughness: 0.02, metalness: 0, clearcoat: 0, ior: 2.2, envMapIntensity: 1.6, emissive: new Color(mix(color, '#ffffff', tint)), emissiveIntensity: 1 }), 'fin-gem', {
      emissive: `
        #ifdef ENVMAP_TYPE_PMREM
        vec3 gn = skN, inside = vec3(0.0);
        vec3 back = normalize(floor(normalize(vSP * vec3(1.0, 1.3, 1.0) - vec3(0.0, 0.8, 0.0) + 1e-4) * 3.0) + vec3(0.31, 0.77, 0.23));
        for (int i = 0; i < 3; i++) {
          vec3 d = refract(-skV, gn, 1.0 / (2.05 + 0.12 * float(i)));
          d = transformDirectionByInverseViewMatrix(d, viewMatrix);
          d = reflect(d, back);
          d = reflect(d, normalize(vec3(back.z, 0.6, -back.x)));
          inside[i] = textureLod(envMap, envMapRotation * d, roughnessToMip(0.06))[i];
        }
        totalEmissiveRadiance *= (inside * 2.2 + pow(inside, vec3(2.0)) * 3.0 + 0.015) * (1.0 - 0.7 * skF);
        #endif`,
    });
  // Satin rather than mirror: a mirror in a dark bar is black.
  const metal = (c: string, rough: number, extra: object = {}) =>
    phys({ color: c, metalness: 1, roughness: Math.max(0.3, rough + 0.14), clearcoat: 0.35, clearcoatRoughness: 0.2, ...extra });

  switch (finish) {
    case 'gold':
      return {
        ...base,
        body: patch(metal('#f0bd48', 0.34, { anisotropy: 0.7, anisotropyRotation: 0.4 }), 'fin-gold-brushed', {
          color: 'diffuseColor.rgb *= 0.94 + 0.06 * skNoise(vSP * vec3(60.0, 4.0, 60.0));',
        }),
        trim: metal('#ffd978', 0.1, { clearcoat: 1 }),
        gold: metal('#ffd36a', 0.14, { clearcoat: 1 }),
        accent: metal(mix('#e8b64a', color, 0.3), 0.2),
        glass: gem(0.5),
      };
    case 'chrome':
      return {
        ...base,
        body: metal('#e6eaef', 0.08, { clearcoat: 1 }),
        trim: metal('#7d8794', 0.2),
        gold: metal('#c3cad3', 0.12),
        accent: metal(mix('#cfd6de', color, 0.55), 0.1, { clearcoat: 1 }),
        glass: gem(0.4),
      };
    case 'jade': {
      const jade = (c: string, rough: number) =>
        patch(phys({ color: c, roughness: rough, sheen: 0.35, sheenColor: new Color('#9fe8c4'), sheenRoughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: new Color('#0a4a30'), emissiveIntensity: 0.28 }), 'fin-jade', {
          color: 'diffuseColor.rgb *= 0.88 + 0.22 * skNoise(vSP * 7.0);',
          emissive: 'totalEmissiveRadiance *= 0.25 + 0.75 * (1.0 - skF) * (0.6 + 0.4 * skNoise(vSP * 4.0));',
        });
      return {
        ...base,
        body: jade('#1b6a49', 0.36),
        trim: metal('#d9c88c', 0.22),
        gold: metal('#e1c36a', 0.22),
        accent: jade(mix('#15583b', color, 0.35), 0.3),
        glass: gem(0.2),
      };
    }
    case 'ruby': {
      // Faceted glass look: flat shading, deep colour, a bright inner glow that fades toward the rim.
      const ruby = (c: string) =>
        patch(phys({ color: c, roughness: 0.07, metalness: 0.1, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 3, specularIntensity: 1, iridescence: 0.25, emissive: new Color('#7a0018'), emissiveIntensity: 0.8 }), 'fin-ruby', {
          emissive: 'totalEmissiveRadiance *= 0.3 + 0.9 * (1.0 - skF) * (1.0 - skF);',
        });
      return {
        ...base,
        body: ruby('#85091f'),
        trim: metal('#e9d6a0', 0.18),
        gold: metal('#f0c75a', 0.16),
        accent: ruby(mix('#a80f2c', color, 0.35)),
        glass: gem(0.3),
      };
    }
    case 'obsidian': {
      const obs = (c: string) =>
        patch(phys({ color: c, roughness: 0.07, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 2.4, emissive: new Color('#8a4cff'), emissiveIntensity: 1 }), 'fin-obsidian', {
          emissive: 'totalEmissiveRadiance *= 1.1 * skF * skF * skF;',
        });
      return {
        ...base,
        body: obs('#06040a'),
        trim: metal('#3b2a55', 0.18),
        gold: metal('#9d7be0', 0.2),
        accent: obs(mix('#0a0710', color, 0.18)),
        glass: gem(0.1),
      };
    }
    case 'neon': {
      const edge = (c: string, k: number) =>
        patch(phys({ color: c, roughness: 0.4, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, emissive: new Color(color), emissiveIntensity: 1 }), `fin-neon-${k}`, {
          emissive: `totalEmissiveRadiance *= ${k.toFixed(2)} * (0.1 + 1.5 * skF * skF) * (0.9 + 0.1 * sin(uTime * 2.0));`,
        });
      return {
        ...base,
        body: edge('#0b0d12', 0.9),
        trim: edge('#14171e', 1.2),
        gold: edge('#14171e', 1.2),
        accent: patch(phys({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: new Color(color), emissiveIntensity: 0.9 }), 'fin-neon-acc', {}),
        glass: gem(0.2),
      };
    }
    case 'holo': {
      const holo = (c: string, k: number) =>
        patch(phys({ color: c, metalness: 0.8, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.14, iridescence: 1, iridescenceIOR: 1.8, envMapIntensity: 1.8, emissive: new Color('#ffffff'), emissiveIntensity: 1 }), `fin-holo-${k}`, {
          emissive: `
            float hb = vSP.y * 9.0 + skF * 5.0 - uTime * 0.9;
            vec3 hc = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + hb * 0.25));
            float scan = step(0.86, fract(vSP.y * 34.0 - uTime * 0.5));
            totalEmissiveRadiance = hc * ${k.toFixed(2)} * (0.14 + 0.4 * skF) + vec3(0.35, 0.5, 0.6) * scan * 0.18;`,
        });
      return {
        ...base,
        body: holo('#c9d2e0', 1),
        trim: holo('#9aa6bb', 1.3),
        gold: holo('#dfe6f2', 1.3),
        accent: holo(mix('#c9d2e0', color, 0.5), 1),
        glass: gem(0.5),
      };
    }
    case 'candy': {
      const candy = (c: string) =>
        patch(phys({ color: c, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2, sheenColor: new Color('#ffffff') }), 'fin-candy', {
          color: `
            float cs = sin(vSP.y * 11.0 + atan(vSP.z, vSP.x + 1e-4) * 1.6);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.94, 0.9), smoothstep(-0.06, 0.06, cs));`,
        });
      return {
        ...base,
        body: candy(mix('#ff7aa8', color, 0.45)),
        trim: phys({ color: '#fff4e0', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.12 }),
        gold: phys({ color: '#ffcf4a', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.12 }),
        accent: candy(color),
        glass: gem(0.45),
      };
    }
    case 'galaxy': {
      const gal = (c: string) =>
        patch(phys({ color: c, roughness: 0.22, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.14, envMapIntensity: 1.2, emissive: new Color('#ffffff'), emissiveIntensity: 1 }), 'fin-galaxy', {
          color: 'diffuseColor.rgb *= 0.7 + 0.6 * skNoise(vSP * 3.0 + uTime * 0.02);',
          emissive: `
            vec2 pv = skV.xy;
            float ga = uTime * 0.05;
            float ca = cos(ga); float sa = sin(ga);
            vec3 st = vec3(0.0);
            for (int i = 0; i < 3; i++) {
              float fi = float(i);
              vec3 q = vSP;
              q = vec3(q.x * ca - q.z * sa, q.y, q.x * sa + q.z * ca);
              q = q * (7.0 + fi * 6.0) + vec3(pv * (0.35 + fi * 0.3), 0.0);
              vec3 cell = floor(q);
              float h = skHash(cell + fi * 17.0);
              float star = skStar(q, 0.86, 0.2) * (0.55 + 0.45 * sin(uTime * 1.5 + h * 60.0));
              st += star * mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.7), fract(h * 7.0));
            }
            float neb = skNoise(vSP * 2.4 + vec3(0.0, uTime * 0.03, 0.0));
            totalEmissiveRadiance = st * 0.9 + vec3(0.22, 0.08, 0.4) * neb * 0.5;`,
        });
      return {
        ...base,
        body: gal('#120a2c'),
        trim: metal('#8c82c8', 0.2),
        gold: metal('#d8c27a', 0.2),
        accent: gal(mix('#120a2c', color, 0.45)),
        glass: gem(0.35),
      };
    }
    case 'lava': {
      const lava = (c: string, k: number) =>
        patch(phys({ color: c, roughness: 0.75, metalness: 0.1, emissive: new Color('#ff5a10'), emissiveIntensity: 1 }), `fin-lava-${k}`, {
          emissive: `
            float ln = skNoise(vSP * 6.5 + vec3(0.0, uTime * 0.12, uTime * 0.05));
            float lc = 1.0 - smoothstep(0.0, 0.04, abs(ln - 0.5));
            totalEmissiveRadiance *= ${k.toFixed(2)} * lc * (1.0 + 0.4 * sin(uTime * 2.2 + ln * 18.0));`,
        });
      return {
        ...base,
        body: lava('#1a0f0c', 1.3),
        trim: metal('#4a3a34', 0.4),
        gold: lava('#2a1a12', 1.6),
        accent: lava(mix('#1a0f0c', color, 0.25), 1.0),
        glass: gem(0.2),
      };
    }
    case 'ice': {
      const ice = (c: string) =>
        patch(phys({ color: c, roughness: 0.28, metalness: 0.05, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 1.6, emissive: new Color('#63b9ff'), emissiveIntensity: 1 }), 'fin-ice', {
          color: 'diffuseColor.rgb *= 0.9 + 0.15 * skNoise(vSP * 9.0);',
          emissive: `
            float h = skHash(floor(vSP * 28.0));
            float tw = skStar(vSP * 28.0, 0.93, 0.2) * (0.5 + 0.5 * sin(uTime * 3.0 + h * 80.0));
            totalEmissiveRadiance = totalEmissiveRadiance * (0.05 + 0.9 * skF * skF) + vec3(0.9, 0.97, 1.0) * tw;`,
        });
      return {
        ...base,
        body: ice('#86c3e2'),
        trim: metal('#dff3fb', 0.18),
        gold: metal('#bfe3f2', 0.2),
        accent: ice(mix('#6fb0d6', color, 0.35)),
        glass: gem(0.5),
      };
    }
    default:
      // Classic: painted ceramic and polished metal.
      return {
        ...base,
        body: phys({ color: '#f5f1e8', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.14, sheen: 0.3, sheenColor: new Color('#fffaf0') }),
        trim: metal('#dfe4ea', 0.16, { clearcoat: 1, clearcoatRoughness: 0.14 }),
        gold: metal('#f3c04f', 0.2, { clearcoat: 0.6, clearcoatRoughness: 0.18 }),
        accent: phys({ color, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15 }),
        glass: gem(0.35),
      };
  }
}

// ---------------------------------------------------------------- dice

export interface DiceMats {
  body: MeshPhysicalMaterial;
  pip: MeshPhysicalMaterial;
}

const diceCache = new Map<DiceId, DiceMats>();

/** Body and pip materials for a dice skin (cached). Pips always contrast strongly with the body. */
export function diceMaterials(id: DiceId): DiceMats {
  let set = diceCache.get(id);
  if (!set) {
    set = buildDice(id);
    diceCache.set(id, set);
  }
  return set;
}

function buildDice(id: DiceId): DiceMats {
  const pipOf = (color: string, extra: object = {}) => phys({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, ...extra });
  switch (id) {
    case 'casino':
      // Red cellulose with a deep, glassy look: bright specular, a glow that is stronger away from the edges.
      return {
        body: patch(phys({ color: '#a50a16', roughness: 0.1, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 2.2, emissive: new Color('#8a0a14'), emissiveIntensity: 0.9 }), 'dice-casino', {
          emissive: 'totalEmissiveRadiance *= 0.25 + 0.7 * (1.0 - skF);',
        }),
        pip: pipOf('#fbf7ee', { roughness: 0.3 }),
      };
    case 'onyx':
      return {
        body: phys({ color: '#0d0d12', roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 1.8 }),
        pip: pipOf('#f1ead8', { emissive: new Color('#f1ead8'), emissiveIntensity: 0.12 }),
      };
    case 'emerald':
      return {
        body: patch(phys({ color: '#07492e', roughness: 0.1, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 2.4, emissive: new Color('#0a5a38'), emissiveIntensity: 0.5 }), 'dice-emerald', {
          emissive: 'totalEmissiveRadiance *= 0.2 + 0.7 * (1.0 - skF);',
        }),
        pip: pipOf('#f6e7b4', { metalness: 0.5, roughness: 0.25 }),
      };
    case 'gold':
      return {
        body: phys({ color: '#e3b45c', metalness: 1, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.2 }),
        pip: pipOf('#1a1006', { roughness: 0.5 }),
      };
    case 'galaxy':
      return {
        body: patch(phys({ color: '#150c33', roughness: 0.2, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.14, emissive: new Color('#ffffff'), emissiveIntensity: 1 }), 'dice-galaxy', {
          emissive: `
            vec3 q = vSP * 9.0 + vec3(skV.xy * 0.3, uTime * 0.04);
            vec3 cell = floor(q);
            float h = skHash(cell);
            float star = skStar(q, 0.8, 0.22) * (0.5 + 0.5 * sin(uTime * 1.4 + h * 50.0));
            totalEmissiveRadiance = vec3(0.75, 0.82, 1.0) * star * 0.7 + vec3(0.2, 0.07, 0.36) * skNoise(vSP * 2.0 + uTime * 0.03) * 0.4;`,
        }),
        pip: pipOf('#fffaf0', { roughness: 0.3, emissive: new Color('#fff3d0'), emissiveIntensity: 0.25 }),
      };
    case 'neon':
      return {
        body: patch(phys({ color: '#0a0c14', roughness: 0.3, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.14, emissive: new Color('#ff3fb4'), emissiveIntensity: 1 }), 'dice-neon', {
          emissive: 'totalEmissiveRadiance *= 1.4 * skF * skF * (0.9 + 0.1 * sin(uTime * 2.4));',
        }),
        pip: pipOf('#4df2ff', { roughness: 0.3, emissive: new Color('#4df2ff'), emissiveIntensity: 0.9 }),
      };
    case 'wood':
      return {
        body: patch(phys({ color: '#8b5a2b', roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.3 }), 'dice-wood', {
          color: `
            float wg = sin((vSP.x * 9.0 + skNoise(vSP * vec3(2.0, 9.0, 2.0)) * 3.0) * 3.0 + vSP.z * 1.5);
            diffuseColor.rgb *= 0.78 + 0.22 * (0.5 + 0.5 * wg);`,
        }),
        pip: pipOf('#f4ead2', { roughness: 0.45 }),
      };
    default:
      // Ivory: warm white resin under a clear coat, dark pips.
      return {
        body: phys({ color: '#f4efe2', roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.16, sheen: 0.3, sheenColor: new Color('#fffaf0') }),
        pip: pipOf('#1b1e22'),
      };
  }
}
