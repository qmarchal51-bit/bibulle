import { defineConfig } from 'vite';
import { cpSync, mkdirSync } from 'node:fs';

// pdf.js charge à la demande ses polices, tables de caractères et décodeurs d'images.
function pdfAssets() {
  return {
    name: 'pdf-assets',
    buildStart() {
      mkdirSync('public/pdfjs', { recursive: true });
      for (const d of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdfjs/${d}`, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [pdfAssets()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
