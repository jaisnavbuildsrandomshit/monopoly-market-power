import { describe, expect, it } from 'vitest';
import { bootFiles, type FileInfo, levelOf, plainName, versionOf } from '../vite/files';
import { mayFetchAhead, mayReload } from '../src/pwa/rules';

/** Every picture of a cloth or a wood, and all the code that could ask for one. */
const pictures = Object.keys(import.meta.glob(['../src/assets/scan/*.d.webp', '../src/assets/weave/*.d.webp'], { query: '?url' })).map((path) => path.split('/').pop()!.split('.')[0]);
const sources = import.meta.glob<string>(['../src/**/*.{ts,tsx}', '!../src/three/bar/scan.ts', '!../src/three/characters/weave.ts'], { query: '?raw', import: 'default', eager: true });

describe('which files a device fetches ahead', () => {
  it('reads the plain name behind the hash, dashes and all', () => {
    expect(plainName('assets/zara.lite-BQkzabaB.glb')).toBe('zara.lite.glb');
    expect(plainName('assets/index--m3kg2Ja.css')).toBe('index.css');
    expect(plainName('assets/three.core-DbXhRA8X.js')).toBe('three.core.js');
  });

  it('gives every device the code, the page, the small bodies and the near side of the room', () => {
    for (const path of ['index.html', 'manifest.webmanifest', 'icon-192.png', 'assets/Stage-C9GEFUm7.js', 'assets/zara.lite-BQkzabaB.glb', 'assets/zara.mini-soYc_2iP.glb', 'assets/zara_color-DAfiVRyF.webp', 'assets/chair-C9s6hG8H.glb', 'assets/0.lite-BCE6UzYw.webp', 'assets/0.mask-D6blNnTh.webp', 'assets/room.lite-GgnVb1F9.bin'])
      expect(levelOf(path), path).toBe(1);
  });

  it('adds the full room from Medium and the detailed bodies from High', () => {
    expect(levelOf('assets/room-Cp1L3lzf.bin')).toBe(2);
    expect(levelOf('assets/zara-DD82NP-N.glb')).toBe(3);
    expect(levelOf('assets/0-C_xwQHUW.webp')).toBe(3);
  });

  it('leaves the other chairs’ views and the link picture until they are used', () => {
    for (const path of ['og.jpg', 'assets/1-1wqTF0xY.webp', 'assets/2.lite-B2NYCNCr.webp', 'assets/3.mask-x75AdhXW.webp']) expect(levelOf(path), path).toBe(0);
  });

  it('carries no picture of a cloth or a wood that nothing is made of', () => {
    const code = Object.values(sources).join('\n');
    for (const name of new Set(pictures)) expect(code.includes(`'${name}'`) || code.includes(`/${name}.d.webp`), `${name} is used`).toBe(true);
  });
});

describe('the version of a build', () => {
  const files: Record<string, FileInfo> = { 'index.html': [1, 1, 'aa'], 'assets/a.js': [2, 1, 'bb'] };
  it('does not depend on the order of the files', async () => {
    expect(await versionOf({ 'assets/a.js': files['assets/a.js'], 'index.html': files['index.html'] })).toBe(await versionOf(files));
  });
  it('changes with any file', async () => {
    const before = await versionOf(files);
    expect(before).toMatch(/^[0-9a-f]{16}$/);
    expect(await versionOf({ ...files, 'assets/a.js': [2, 1, 'cc'] })).not.toBe(before);
    expect(await versionOf({ ...files, 'icon.svg': [3, 1, 'dd'] })).not.toBe(before);
  });
  it('finds what the page asks for first', () => {
    expect(bootFiles('<script src="./assets/index-1.js"></script><link href="./assets/index-2.css"><link href="./icon.svg">')).toEqual(['assets/index-1.js', 'assets/index-2.css']);
  });
});

describe('the page’s choices', () => {
  it('fetches ahead only on a line that can spare it', () => {
    expect(mayFetchAhead(true, undefined)).toBe(true);
    expect(mayFetchAhead(true, { effectiveType: '4g' })).toBe(true);
    expect(mayFetchAhead(false, undefined)).toBe(false);
    expect(mayFetchAhead(true, { saveData: true, effectiveType: '4g' })).toBe(false);
    expect(mayFetchAhead(true, { effectiveType: '3g' })).toBe(false);
    expect(mayFetchAhead(true, { effectiveType: 'slow-2g' })).toBe(false);
    expect(mayFetchAhead(true, { effectiveType: '4g', type: 'cellular' })).toBe(false);
  });
  it('reloads for a missing file once, and never at the cost of an online room', () => {
    const now = { online: true, local: true, entry: 'index-1.js', before: null };
    expect(mayReload(now)).toBe(true);
    expect(mayReload({ ...now, before: 'index-1.js' })).toBe(false);
    expect(mayReload({ ...now, before: 'index-0.js' })).toBe(true);
    expect(mayReload({ ...now, local: false })).toBe(false);
    expect(mayReload({ ...now, online: false })).toBe(false);
  });
});
