import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from 'three';

// On smaller GPUs one panoramic painting supplies the backdrop and the reflections.
// Match the height of the lamps and horizon from the seated camera.
function paint() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const g = canvas.getContext('2d')!;
  let seed = 41;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 264, 0, 626);
  sky.addColorStop(0, '#090d20');
  sky.addColorStop(0.55, '#233456');
  sky.addColorStop(0.84, '#98546a');
  sky.addColorStop(1, '#251729');
  g.fillStyle = sky;
  g.fillRect(0,0,2048,1024);
  for (let layer = 0; layer < 2; layer++) {
    for (let x = 0; x < 2048;) {
      const width = Math.floor(18 + 55 * random());
      const y = Math.floor(490 + layer * 50 - random() * 118);
      g.fillStyle = layer ? '#10192a' : '#263150';
      g.fillRect(x, y, width, 620-y);
      if (random() < 0.35) g.fillRect(x+width/2,y-19,2,20);
      for (let u=x+4; u<x+width-5; u+=7) for (let v=y+6; v<605; v+=9) {
        if (random() < 0.56) continue;
        g.fillStyle = random() < 0.6 ? '#e3ad71' : '#80b6cf';
        g.fillRect(u,v,3,4);
      }
      x += width + 2;
    }
  }
  g.fillStyle = '#142824';
  g.fillRect(0, 567, 2048, 457);
  g.fillStyle = '#261219';
  g.fillRect(0,0,2048,314);
  for (let x=0; x<2048; x+=256) {
    g.fillStyle = '#28181a';
    g.fillRect(x,300,44,306);
    g.strokeStyle = '#b57f46';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x+41,569);
    g.lineTo(x+41,418);
    g.arc(x+150,418,109,Math.PI,2*Math.PI);
    g.lineTo(x+259,569);
    g.stroke();
    for (const dx of [5,11,33,39]) g.fillRect(x+dx,302,2,286);
    const halo = g.createRadialGradient(x+22,438,4,x+22,438,90);
    halo.addColorStop(0,'#ffcf75');
    halo.addColorStop(0.4,'#ff982d5a');
    halo.addColorStop(1,'#e4721700');
    g.fillStyle=halo;
    g.fillRect(x-68,348,180,180);
    g.fillStyle='#fff0b3';
    g.fillRect(x+16,399,12,78);
    g.fillStyle='#9e6634';
    for (const y of [300,306,567,581,589]) g.fillRect(x,y,256,3);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace=SRGBColorSpace;
  tex.mapping=EquirectangularReflectionMapping;
  return tex;
}

export function Skyline() {
  const scene = useThree(s => s.scene);
  const map = useMemo(paint, []);
  useEffect(() => {
    scene.environment = scene.background = map;
    scene.environmentIntensity = 1.45;
    scene.backgroundBlurriness = 0.07;
    return () => {
      scene.background = scene.environment = null;
      scene.backgroundBlurriness = 0;
      map.dispose();
    };
  }, [map, scene]);
  return null;
}
