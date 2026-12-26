export type Entry<T> = T & { t: number };
export type Doc<T> = Record<string, Entry<T>>;

/** Fusionne b dans a ; indique si a ou b diffèrent du résultat. */
export function merge<T>(a: Doc<T>, b: Doc<T>): { doc: Doc<T>; aStale: boolean; bStale: boolean } {
  const doc = { ...a };
  let aStale = false;
  let bStale = false;
  for (const k in b) if (!doc[k] || b[k].t > doc[k].t) { doc[k] = b[k]; aStale = true; }
  for (const k in doc) if (!b[k] || b[k].t < doc[k].t) bStale = true;
  return { doc, aStale, bStale };
}

