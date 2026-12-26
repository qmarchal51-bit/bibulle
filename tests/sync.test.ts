import { expect, test } from 'vitest';
import { merge, stamp } from '../src/lib/merge';
test('la plus récente gagne, dans les deux sens', () => {
  const a = { x: { p: 1, t: 5 }, y: { p: 2, t: 1 } };
  const b = { x: { p: 9, t: 3 }, y: { p: 7, t: 8 }, z: { p: 4, t: 1 } };
  expect(merge(a, b)).toEqual({ doc: { x: { p: 1, t: 5 }, y: { p: 7, t: 8 }, z: { p: 4, t: 1 } }, aStale: true, bStale: true });
  expect(merge(a, a)).toMatchObject({ aStale: false, bStale: false });
});
test('une horloge en avance ne bloque pas les modifications suivantes', () => {
  expect(stamp(5000, 1000)).toBe(5001);
  expect(stamp(undefined, 1000)).toBe(1000);
});
