import { expect, test } from 'vitest';
import { keyOf, parseName } from '../src/lib/parse';

test.each([
  ['Astérix - T01 - Astérix le Gaulois (1961).cbz', 'Astérix', 1, 'Astérix le Gaulois'],
  ['One Piece v12 (2004) (Digital).cbz', 'One Piece', 12, ''],
  ['Naruto Tome 07 FR.cbr', 'Naruto', 7, ''],
  ['Batman 001 (2011) (Digital) (Zone-Empire).cbr', 'Batman', 1, ''],
  ['Saga #54.cbz', 'Saga', 54, ''],
  ['Blacksad_-_02_-_Arctic-Nation.cbr', 'Blacksad', 2, 'Arctic-Nation'],
  ['Largo.Winch.T05.H.FRENCH.CBZ-TEAM.cbz', 'Largo Winch', 5, 'H'],
  ['Lanfeust de Troy (Tome 3).pdf', 'Lanfeust de Troy', 3, ''],
  ['Fahrenheit 451.pdf', 'Fahrenheit 451', null, ''],
  ['1984.pdf', '1984', null, ''],
  ['XIII - Tome 13.cbz', 'XIII', 13, ''],
  ['V pour Vendetta.cbz', 'V pour Vendetta', null, ''],
  ['Thorgal HS 2.cbz', 'Thorgal', null, 'Hors-série 2'],
  ['One Piece T10.5.cbz', 'One Piece', 10.5, ''],
  ['Persepolis.cbr', 'Persepolis', null, ''],
  ['Watchmen 03 of 12.cbz', 'Watchmen', 3, ''],
])('%s', (f, series, number, title) => {
  expect(parseName(f)).toMatchObject({ series, number, title });
});

test('année', () => expect(parseName('Saga 01 (2012).cbz').year).toBe(2012));
test('clés', () => {
  expect(keyOf('Les Légendaires')).toBe(keyOf('LEGENDAIRES'));
  expect(keyOf("L'Incal")).toBe('incal');
  expect(keyOf('Lezard')).toBe('lezard');
  expect(keyOf('進撃の巨人')).not.toBe('');
});
