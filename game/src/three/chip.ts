import { CanvasTexture, MeshStandardMaterial, SRGBColorSpace } from 'three';

/** A casino chip's face and edge, printed like clay: coloured body, cream spots, a paper disc in the middle. */
export function chipPrint(color: string, worth: string) {
  const N = 256;
  const cream = '#d9cfb8';
  const make = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    draw(c);
    const t = new CanvasTexture(cv);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const face = make(N, N, (c) => {
    c.translate(N / 2, N / 2);
    c.fillStyle = color;
    c.fillRect(-N / 2, -N / 2, N, N);
    c.fillStyle = cream;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      c.beginPath();
      c.arc(0, 0, N / 2, a - 0.17, a + 0.17);
      c.arc(0, 0, N * 0.375, a + 0.17, a - 0.17, true);
      c.fill();
    }
    c.strokeStyle = 'rgba(0,0,0,.35)';
    c.lineWidth = 2;
    for (const r of [0.372, 0.30]) {
      c.beginPath();
      c.arc(0, 0, N * r, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#e6dfcd';
    c.beginPath();
    c.arc(0, 0, N * 0.295, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#1c1613';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${N * 0.23}px 'Barlow Condensed', sans-serif`;
    c.fillText(worth, 0, N * 0.01);
    c.font = `600 ${N * 0.05}px 'Barlow Condensed', sans-serif`;
    const word = 'THE HIGH DEMAND ';
    for (let k = 0; k < word.length * 2; k++) {
      c.save();
      c.rotate((k / (word.length * 2)) * Math.PI * 2);
      c.fillText(word[k % word.length], 0, -N * 0.245);
      c.restore();
    }
    // Years of hands.
    for (let k = 0; k < 260; k++) {
      c.fillStyle = `rgba(20,12,6,${0.02 + 0.05 * ((k * 7919) % 97) / 97})`;
      const a = k * 2.399;
      const r = Math.sqrt(((k * 104729) % 1009) / 1009) * N * 0.5;
      c.beginPath();
      c.arc(Math.cos(a) * r, Math.sin(a) * r, 1 + ((k * 31) % 7), 0, 7);
      c.fill();
    }
  });
  const edge = make(N, 8, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, N, 8);
    c.fillStyle = cream;
    // The cylinder's side starts a quarter turn away from its caps.
    for (let k = 0; k < 6; k++) c.fillRect((((k / 6 + 0.25) % 1) - 0.027) * N, 0, 0.054 * N, 8);
  });
  const o = { roughness: 0.62, metalness: 0 };
  const top = new MeshStandardMaterial({ map: face, ...o });
  return [new MeshStandardMaterial({ map: edge, ...o }), top, top];
}
