import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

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

// Une version par contenu publié, pour que le service worker renouvelle son cache.
function swVersion() {
  return {
    name: 'sw-version', apply: 'build' as const,
    closeBundle() {
      const v = createHash('sha256').update(readFileSync('dist/index.html')).digest('hex').slice(0, 10);
      writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace(/__VERSION__(?=')/, v));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [pdfAssets(), swVersion()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
