import { defineConfig } from 'vite';

// base './' lets the built game run from any folder or sub-path (itch.io, GitHub Pages, a school server).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 600 },
});
