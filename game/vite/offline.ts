import { readdir, readFile, writeFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { bootFiles, type Build, hashOf, levelOf, versionOf } from './files.ts';

// Writes sw.js into the finished build: the hand-written worker (sw.js beside this file) with the list of
// this build's files in front of it.

export function offline(): Plugin {
  let out = '';
  let root = '';
  return {
    name: 'market-power-offline',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      out = config.build.outDir.startsWith('/') || /^[a-z]:/i.test(config.build.outDir) ? config.build.outDir : `${root}/${config.build.outDir}`;
    },
    // After vite has written everything, the public folder included.
    closeBundle: {
      sequential: true,
      order: 'post',
      async handler() {
        const files: Build['files'] = {};
        let page = '';
        for (const entry of await readdir(out, { recursive: true, withFileTypes: true })) {
          if (!entry.isFile() || entry.name.startsWith('.')) continue;
          const full = `${entry.parentPath}/${entry.name}`.replace(/\\/g, '/');
          const path = full.slice(full.indexOf('/', out.replace(/\/$/, '').length) + 1);
          if (path === 'sw.js') continue;
          const data = await readFile(full);
          if (path === 'index.html') page = new TextDecoder().decode(data);
          files[path] = [data.byteLength, levelOf(path), await hashOf(data)];
        }
        const build: Build = { version: await versionOf(files), boot: bootFiles(page), files };
        const worker = await readFile(`${root}/vite/sw.js`, 'utf8');
        await writeFile(`${out}/sw.js`, `const BUILD = ${JSON.stringify(build)};\n${worker}`);
      },
    },
  };
}
