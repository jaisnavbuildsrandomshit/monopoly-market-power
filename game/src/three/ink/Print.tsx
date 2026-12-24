import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { INKED } from './inked';
import { press } from './press';

/** Prints a small stage (the pick screen, the dressing room) the way the game itself is printed. */
export function Print({ heavy = 1 }: { heavy?: number }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const p = useMemo(() => press(gl, scene, camera as PerspectiveCamera, heavy), [gl, scene, camera, heavy]);
  useEffect(() => {
    const was = INKED.value;
    INKED.value = 1;
    return () => {
      INKED.value = was;
      p.composer.dispose();
    };
  }, [p]);
  useEffect(() => p.composer.setSize(size.width, size.height), [p, size, viewport.dpr]);
  // Taking a turn after everybody else (priority 1) also stops the plain picture from being drawn.
  useFrame((_, dt) => p.composer.render(dt), 1);
  return null;
}
