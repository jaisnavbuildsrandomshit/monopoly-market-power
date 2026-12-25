import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { offline } from './vite/offline.ts';

// The build lands in ../play so GitHub Pages serves it at /play/ with no build step,
// and the same folder is what gets published as the artifact.
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: {
    outDir: '../play',
    emptyOutDir: true,
    assetsDir: 'assets',
    chunkSizeWarningLimit: 4000,
    // Inline fonts as data URLs: the artifact page may not fetch fonts from its own files.
    assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? true : undefined),
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
