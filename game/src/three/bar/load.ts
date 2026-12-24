import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const pictures = new Map<string, Promise<Texture>>();

/** Loads a picture off the main thread. `data` pictures (light, masks, roughness, normals) keep their numbers. */
export function picture(url: string, { data = false, mips = true, repeat = false, aniso = 1, flip = true } = {}): Promise<Texture> {
  const key = `${url}|${data}|${repeat}|${flip}`;
  let p = pictures.get(key);
  if (!p) {
    p = new Promise((ok, fail) => {
      new ImageBitmapLoader().setOptions({ imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).load(
        url,
        (bitmap) => {
          const t = new Texture(bitmap);
          t.flipY = false;
          t.colorSpace = data ? NoColorSpace : SRGBColorSpace;
          t.generateMipmaps = mips;
          t.minFilter = mips ? LinearMipmapLinearFilter : LinearFilter;
          t.magFilter = LinearFilter;
          t.wrapS = t.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
          t.anisotropy = aniso;
          t.needsUpdate = true;
          ok(t);
        },
        undefined,
        fail,
      );
    });
    pictures.set(key, p);
  }
  return p;
}

/** The room's shape: whole numbers for positions, ±REACH units (tools/bar/room.mjs writes them). */
const REACH = 700;
export async function shape(url: string): Promise<BufferGeometry> {
  const [buf] = await Promise.all([fetch(url).then((r) => r.arrayBuffer()), MeshoptDecoder.ready]);
  const [verts, count, vbytes, ibytes] = new Uint32Array(buf, 0, 4);
  const v = new Uint8Array(verts * 8);
  const i = new Uint8Array(count * 4);
  MeshoptDecoder.decodeVertexBuffer(v, verts, 8, new Uint8Array(buf, 16, vbytes));
  MeshoptDecoder.decodeIndexBuffer(i, count, 4, new Uint8Array(buf, 16 + vbytes, ibytes));
  const q = new Int16Array(v.buffer);
  const p = new Float32Array(verts * 3);
  for (let k = 0; k < verts; k++) for (let c = 0; c < 3; c++) p[k * 3 + c] = (q[k * 4 + c] / 32767) * REACH;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setIndex(new BufferAttribute(new Uint32Array(i.buffer), 1));
  return g;
}
