import { defineConfig } from 'vite';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
// Character and car models are binary. Some hosts only offer such files as downloads, so the build ships them as base64 text.
const text = { name: 'models-as-text', apply: 'build' as const, closeBundle() { for (const d of ['dist/people/', 'dist/cars/']) for (const f of readdirSync(d)) if (f.endsWith('.bin')) { writeFileSync(d + f.replace('.bin', '.txt'), readFileSync(d + f).toString('base64')); rmSync(d + f); } } };
// Relative base: the build also runs from a sub-folder or an embedded page.
export default defineConfig({ base: './', plugins: [text], build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { port: 5173 } });
