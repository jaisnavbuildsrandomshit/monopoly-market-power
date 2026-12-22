import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, MeshStandardMaterial, ShaderMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OWNABLE } from '../engine/board';
import { FONTS_READY } from '../fonts';
import { useGame } from '../store/gameStore';
import { HALF, onTile, POSES, SURFACE_Y } from './layout';

// What moves on the quiet board: a soft shimmer of light running along owned streets, and an engraved
// name plate on each side of the base.

/** How wide the ribbon of light is, and where it lies (toward the middle from the tile's centre). */
const WIDTH = 0.12;
const AT = 0.595;

/** One flat ribbon per ownable tile; its colour is rewritten when the tile changes hands. */
function ribbons(): BufferGeometry {
  const pos: number[] = [];
  const along: number[] = [];
  const across: number[] = [];
  const idx: number[] = [];
  OWNABLE.forEach((i, k) => {
    const p = POSES[i];
    const half = p.w / 2 - 0.1;
    // Distance round the ring, so the light runs on from one tile into the next.
    const side = Math.floor(i / 9);
    const start = side * 22.6 + (i % 9) * 2.4;
    for (const [u, v] of [
      [-half, 0],
      [half, 0],
      [half, 1],
      [-half, 1],
    ]) {
      const at = onTile(i, u, AT + (v - 0.5) * WIDTH, SURFACE_Y + 0.008);
      pos.push(at.x, at.y, at.z);
      along.push(start + u);
      across.push(v);
    }
    const b = k * 4;
    // Wound to face up.
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new Float32BufferAttribute(along, 1));
  g.setAttribute('across', new Float32BufferAttribute(across, 1));
  g.setAttribute('tint', new Float32BufferAttribute(new Float32Array(OWNABLE.length * 12), 3));
  g.setIndex(idx);
  return g;
}

function Shimmer() {
  const owner = useGame((s) => s.visual.owner);
  const players = useGame((s) => s.game?.players);
  const geo = useMemo(ribbons, []);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { time: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        side: 2,
        vertexShader: `
          attribute float along;
          attribute float across;
          attribute vec3 tint;
          varying float vAlong;
          varying float vAcross;
          varying vec3 vTint;
          void main() {
            vAlong = along;
            vAcross = across;
            vTint = tint;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: `
          uniform float time;
          varying float vAlong;
          varying float vAcross;
          varying vec3 vTint;
          void main() {
            float edge = 1.0 - abs(vAcross * 2.0 - 1.0);
            float wave = pow(0.5 + 0.5 * sin(vAlong * 1.3 - time * 2.2), 10.0);
            gl_FragColor = vec4(vTint * (0.12 + wave * 1.1) * edge, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useEffect(() => {
    const tint = geo.getAttribute('tint') as Float32BufferAttribute;
    const c = new Color();
    OWNABLE.forEach((i, k) => {
      const o = owner[i];
      const col = o !== null && o !== undefined ? players?.[o]?.color : undefined;
      // Black adds nothing: an unowned street stays still.
      c.set(col ?? '#000000');
      for (let v = 0; v < 4; v++) tint.setXYZ(k * 4 + v, c.r, c.g, c.b);
    });
    tint.needsUpdate = true;
  }, [owner, players, geo]);
  useFrame((state) => {
    mat.uniforms.time.value = useGame.getState().settings.reduceMotion ? 0 : state.clock.elapsedTime;
  });
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={1} />;
}

/** Name plates on the four sides of the base. */
function Plates() {
  const mat = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const draw = () => {
      const g = c.getContext('2d')!;
      g.fillStyle = '#150d12';
      g.fillRect(0, 0, 512, 96);
      g.strokeStyle = '#d9a94c';
      g.lineWidth = 6;
      g.strokeRect(5, 5, 502, 86);
      g.fillStyle = '#ffd98a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 54px "Bricolage Grotesque", system-ui, sans-serif';
      g.fillText('MARKET POWER', 256, 51);
      tex.needsUpdate = true;
    };
    draw();
    FONTS_READY.then(draw);
    return new MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.45 });
  }, []);
  const geo = useMemo(() => {
    const d = HALF + 0.72;
    return mergeGeometries([0, -Math.PI / 2, Math.PI, Math.PI / 2].map((ry) => new BoxGeometry(3.2, 0.6, 0.04).rotateY(ry).translate(Math.sin(ry) * d, -0.55, Math.cos(ry) * d)))!;
  }, []);
  return <mesh geometry={geo} material={mat} castShadow />;
}

export function Life() {
  return (
    <>
      <Shimmer />
      <Plates />
    </>
  );
}
