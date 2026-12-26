import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync } from 'node:fs';
const b = await chromium.launch();
for (const n of [192, 512]) {
  const p = await b.newPage({ viewport: { width: n, height: n } });
  await p.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${readFileSync('public/icon.svg')}`);
  await p.screenshot({ path: `public/icon-${n}.png` });
}
await b.close();
