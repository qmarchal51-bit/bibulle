import { expect, test } from 'vitest';
import { RangeSource } from '../src/lib/range';

const data = new Uint8Array(1000).map((_, i) => i % 251);
const make = (status = 206) => {
  const calls: [number, number][] = [];
  const s = new RangeSource(1000, async (a, b) => {
    calls.push([a, b]);
    return new Response(status === 200 ? data.slice() : data.slice(a, b), { status });
  }, 64, 4);
  return { s, calls };
};

test('lit exactement les octets demandés, même au-delà du cache', async () => {
  const { s } = make();
  for (const [o, l] of [[0, 10], [60, 10], [0, 1000], [990, 100], [128, 64], [1000, 5]])
    expect([...(await s.read(o, l))]).toEqual([...data.slice(o, o + l)]);
});
test('regroupe et réutilise les blocs', async () => {
  const { s, calls } = make();
  await Promise.all([s.read(0, 200), s.read(100, 50)]);
  expect(calls).toEqual([[0, 256]]);
});
test('serveur ignorant Range', async () => {
  const { s, calls } = make(200);
  expect([...(await s.read(500, 20))]).toEqual([...data.slice(500, 520)]);
  expect([...(await s.read(10, 20))]).toEqual([...data.slice(10, 30)]);
  expect(calls.length).toBe(1);
});
test('un échec peut être réessayé', async () => {
  let n = 0;
  const s = new RangeSource(1000, async (a, b) => { if (!n++) throw new Error('x'); return new Response(data.slice(a, b), { status: 206 }); }, 64);
  await expect(s.read(0, 5)).rejects.toThrow();
  expect((await s.read(0, 5)).length).toBe(5);
});
