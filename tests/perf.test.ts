import { expect, test } from 'vitest';
import { keyOf, parseName } from '../src/lib/parse';
test('5 000 noms : le reclassement est quasi instantané', () => {
  const names = Array.from({ length: 5000 }, (_, i) => `Les Aventures n${i % 400} - T${i % 30} - Épisode ${i} (2010) (Digital).cbz`);
  const run = () => { const t = performance.now(); names.forEach((n) => keyOf(parseName(n).series)); return performance.now() - t; };
  const first = run();
  const again = run();
  console.log(`premier passage ${first.toFixed(0)} ms, suivants ${again.toFixed(1)} ms`);
  expect(again).toBeLessThan(100);
});
