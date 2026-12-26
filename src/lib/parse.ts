// Déduit série, numéro et titre à partir d'un nom de fichier en vrac.
export interface Parsed { series: string; number: number | null; title: string; year?: number }

const NOISE = /\b(french|ebook|webrip|digital|scan|hybrid|cbz|cbr|pdf|vf|vostfr)\b.*$/i;
const MARK = /(?:^|[\s\-–—,#(])(?:tome|volume|vol\.?|chapitre|chapter|chap\.?|issue|num[ée]ro|n°|no\.|#|t|v)\s*\.?\s*(\d{1,4}(?:\.\d+)?)(?![\p{L}\d])/iu;
const SPECIAL = /(?:^|[\s\-–—])(?:hors[\s-]?s[ée]rie|hs)\s*(\d{1,3})?(?![\p{L}\d])/iu;
const BARE = /^(.*?[\p{L}\d!?.])\s*[-–—]?\s+(\d{1,3}(?:\.\d+)?)(?:\s+(?:of|sur)\s+\d+)?(?:\s*[-–—]\s*(.+))?$/u;

const trim = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s\-–—_,.:]+|[\s\-–—_,:]+$/g, '').trim();

function analyse(file: string): Parsed {
  const ext = file.match(/\.(cbz|cbr|pdf)$/i)?.[1].toLowerCase() ?? '';
  let s = file.replace(/\.(cbz|cbr|pdf)$/i, '').replace(/_/g, ' ');
  if (!/\s/.test(s)) s = s.replace(/\.(?!\d(?!\d))/g, ' ');
  const year = Number(s.match(/[([]\s*((?:19|20)\d{2})\b[^)\]]*[)\]]/)?.[1]) || undefined;
  // Un « (Tome 3) » entre parenthèses est utile ; les autres mentions ne le sont pas.
  s = s.replace(/[([]([^)\]]*)[)\]]/g, (_, inner) => (MARK.test(inner) ? ` ${inner} ` : ' '));
  s = s.replace(/\s+/g, ' ').trim();
  const clean = (x: string) => trim(trim(x).replace(NOISE, '')).replace(/^(fr|en|vo)$/i, '');

  const hs = s.match(SPECIAL);
  if (hs && hs.index! > 0) {
    const after = clean(s.slice(hs.index! + hs[0].length));
    return { series: trim(s.slice(0, hs.index)), number: null, title: ['Hors-série', hs[1] && Number(hs[1]), after && `– ${after}`].filter(Boolean).join(' '), year };
  }
  const m = s.match(MARK);
  if (m) {
    const before = trim(s.slice(0, m.index));
    const after = clean(s.slice(m.index! + m[0].length));
    if (before || after) return { series: before || after, number: Number(m[1]), title: before ? after : '', year };
  }
  const b = s.replace(NOISE, '').trim().match(BARE);
  // Pour un PDF, « Fahrenheit 451 » n'est pas un numéro : on exige un zéro initial.
  if (b && (ext !== 'pdf' || /^0\d/.test(b[2]))) {
    return { series: trim(b[1]), number: Number(b[2]), title: trim(b[3] ?? ''), year };
  }
  return { series: clean(s) || trim(s) || file, number: null, title: '', year };
}

function normalize(s: string): string {
  const n = s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^(les?|la|l['’]|the)(?:\s+|(?<=['’]))/, '');
  return n.replace(/[^\p{L}\p{N}]+/gu, '') || s;
}

/** Conserve les résultats : la bibliothèque est reclassée souvent, avec les mêmes noms. */
function memo<T>(f: (s: string) => T): (s: string) => T {
  const seen = new Map<string, T>();
  return (s) => {
    let r = seen.get(s);
    if (r === undefined) { if (seen.size > 20_000) seen.clear(); seen.set(s, (r = f(s))); }
    return r;
  };
}
export const parseName = memo(analyse);
/** Clé de regroupement : ignore casse, accents, ponctuation et article initial. */
export const keyOf = memo(normalize);
