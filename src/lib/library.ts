import { clear, get, set } from 'idb-keyval';
import { clearCovers } from './coverdb';
import { naturally } from './natural';
import { forgetBooks, scan, type BookFile, type Folder } from './drive';
import { keyOf, parseName } from './parse';
import { Store } from './store';
import { SyncDoc, type Doc } from './sync';

export type Kind = 'bd' | 'manga' | 'comics' | 'livre';
export const KINDS: Record<Kind, string> = { bd: 'BD', manga: 'Mangas', comics: 'Comics', livre: 'Livres' };

export interface Reading { page: number; total: number; done: boolean }
/** Correction du classement d'un livre. */
export interface BookMeta { series: string; number: number | null; title: string; manual?: boolean }
export interface SeriesMeta {
  kind?: Kind; rtl?: boolean; authors?: string[]; genres?: string[]; summary?: string; year?: number;
  /** Origine des informations ; « aucun » : recherche faite, sans résultat sûr. */
  source?: string; url?: string;
}
export interface Prefs { value: any }

export const reading = new SyncDoc<Reading>('progression.json', 4000);
export const bookMeta = new SyncDoc<BookMeta>('livres.json', 20_000);
export const seriesMeta = new SyncDoc<SeriesMeta>('series.json', 20_000);
export const prefs = new SyncDoc<Prefs>('preferences.json', 1500);
const docs = [prefs, reading, bookMeta, seriesMeta];

export const pref = <T>(k: string, fallback: T): T => prefs.store.get()[k]?.value ?? fallback;

export interface BookItem extends BookFile { series: string; number: number | null; title: string; year?: number }
export interface Series { key: string; name: string; books: BookItem[]; meta: SeriesMeta; kind: Kind }

export const files = new Store<BookFile[] | null>(null);
export const scanning = new Store<number | null>(null);
export const series = new Store<Series[]>([]);
export const loaded = new Store(false);

export function group(list: BookFile[], bm: Doc<BookMeta>, sm: Doc<SeriesMeta>): Series[] {
  const map = new Map<string, Series>();
  for (const f of list) {
    const p = parseName(f.name);
    const b = bm[f.id];
    const item: BookItem = { ...f, year: p.year, ...(b ? { series: b.series, number: b.number, title: b.title } : { series: p.series, number: p.number, title: p.title }) };
    const key = keyOf(item.series);
    let s = map.get(key);
    if (!s) map.set(key, (s = { key, name: item.series, books: [], meta: sm[key] ?? {}, kind: 'bd' }));
    s.books.push(item);
  }
  for (const s of map.values()) {
    s.books.sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity) || naturally(a.name, b.name));
    s.name = s.books[0].series;
    // Même orthographe partout, quel que soit le nom du fichier.
    for (const b of s.books) b.series = s.name;
    s.kind = s.meta.kind ?? (s.books.every((b) => /\.pdf$/i.test(b.name)) ? 'livre' : 'bd');
  }
  return [...map.values()].sort((a, b) => naturally(a.name, b.name));
}

export const label = (b: BookItem) =>
  b.number != null ? (b.title ? `${b.number}. ${b.title}` : `Tome ${b.number}`) : b.title || b.series;

let pendingGroup: ReturnType<typeof setTimeout> | undefined;
function regroupNow() {
  clearTimeout(pendingGroup);
  pendingGroup = undefined;
  series.set(group(files.get() ?? [], bookMeta.store.get(), seriesMeta.store.get()));
}
const regroup = () => { pendingGroup ??= setTimeout(regroupNow, 50); };
files.sub(regroup);
bookMeta.store.sub(regroup);
seriesMeta.store.sub(regroup);

export async function start() {
  await Promise.all(docs.map((d) => d.load()));
  files.set((await get('files')) ?? null);
  regroupNow();
  loaded.set(true);
}

export const syncAll = async () => { await Promise.all(docs.map((d) => d.sync())); };
export const flushAll = async () => { await Promise.all(docs.map((d) => d.flush())); };
/** Enregistre sur l'appareil sans attendre le réseau. */
export const saveAll = async () => { await Promise.all(docs.map((d) => d.save())); };

const folderId = () => pref<Folder | null>('folder', null)?.id;
export async function refresh(): Promise<void> {
  const id = folderId();
  if (!id || scanning.get() != null) return;
  scanning.set(0);
  try {
    const found = await scan(id, (n) => scanning.set(n));
    if (folderId() === id) {
      files.set(found);
      await set('files', found);
    }
  } finally { scanning.set(null); }
  if (folderId() !== id) await refresh(); // dossier changé pendant la recherche
}

export async function chooseFolder(f: Folder) {
  prefs.put('folder', { value: { id: f.id, name: f.name } });
  files.set(null);
  await set('files', undefined);
}

/** Efface de l'appareil tout ce qui concerne le compte. */
export async function forgetAll() { await Promise.all([clear(), clearCovers(), forgetBooks()]); }

export const findBook = (id: string): { book: BookItem; series: Series } | null => {
  for (const s of series.get()) for (const b of s.books) if (b.id === id) return { book: b, series: s };
  return null;
};

/** Progressions réelles : un total nul signifie « remis à non lu ». */
export const started = (d: Doc<Reading>): Doc<Reading> => Object.fromEntries(Object.entries(d).filter(([, p]) => p.total > 0));

/** Pour l'accueil : livres en cours, suites à lire et derniers ajouts. */
export function shelves(all: Series[], prog: Doc<Reading>) {
  const books = new Map(all.flatMap((s) => s.books.map((b) => [b.id, b] as const)));
  const current = Object.entries(prog).filter(([id, p]) => !p.done && books.has(id)).sort((a, b) => b[1].t - a[1].t).map(([id]) => books.get(id)!);
  const next: { b: BookItem; t: number }[] = [];
  for (const s of all) {
    if (s.books.some((b) => prog[b.id] && !prog[b.id].done)) continue;
    const last = s.books.findLastIndex((b) => prog[b.id]?.done);
    const b = last >= 0 && s.books.slice(last + 1).find((x) => !prog[x.id]);
    if (b) next.push({ b, t: Math.max(...s.books.map((x) => prog[x.id]?.t ?? 0)) });
  }
  const recent = [...books.values()].filter((b) => !prog[b.id]).sort((a, b) => (a.added < b.added ? 1 : -1));
  return { current: current.slice(0, 13), next: next.sort((a, b) => b.t - a.t).slice(0, 12).map((x) => x.b), recent: recent.slice(0, 16) };
}
