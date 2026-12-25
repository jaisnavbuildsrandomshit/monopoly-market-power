// The game as it is, plus a free camera for pictures (window.__mpHold) and the people viewer (people.html).
import base from '/tmp/claude-0/s/224672341339/scratchpad/wt/maker/game/vite.config.ts';
const root = '/tmp/claude-0/s/224672341339/scratchpad/wt/maker/game';
const hold = {
  name: 'hold',
  enforce: 'pre',
  transform(code, id) {
    if (id.endsWith('three/Stage.tsx')) {
      const a = 'onCreated={({ gl }) => {';
      if (code.split(a).length !== 2) throw new Error('Stage changed');
      return code.replace(a, 'onCreated={(state) => { const { gl } = state; (window as unknown as { __r3f: unknown }).__r3f = state;').replace('<Characters />', '<group name="P:Characters"><Characters /></group>').replace('<Crowd />', '<group name="P:Crowd"><Crowd /></group>');
    }
    if (!id.endsWith('CameraRig.tsx')) return;
    const k = '    camSeat.seat = seat.current;';
    if (code.split(k).length !== 2) throw new Error('CameraRig changed');
    return code.replace(k, `    {
      const hold = (window as unknown as { __mpHold?: number[] | null }).__mpHold;
      if (hold) {
        const [hx, hy, hz, hf, tx, ty, tz] = hold;
        camera.position.set(hx, hy, hz);
        camera.lookAt(tx, ty, tz);
        gazeWorld.set(tx, ty, tz);
        if (camera.fov !== hf) { camera.fov = hf; camera.updateProjectionMatrix(); }
        camSeat.seat = seat.current;
        return;
      }
    }
` + k);
  },
};
export default {
  ...base,
  root,
  plugins: [hold, ...base.plugins.filter((p) => !(Array.isArray(p) ? p : [p]).some((x) => x && /offline/.test(x.name ?? '')))],
  build: { ...base.build, outDir: '/tmp/claude-0/s/224672341339/scratchpad/maker/site', emptyOutDir: true, minify: false, reportCompressedSize: false, rollupOptions: { input: { main: root + '/index.html', people: root + '/people.html', pieces: root + '/pieces.html', wearables: root + '/wearables.html' } } },
};
