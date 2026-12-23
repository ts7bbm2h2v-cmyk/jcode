import { defineConfig } from 'vite';
// Relative base: the build also runs from a sub-folder or an embedded page.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { port: 5173 } });
