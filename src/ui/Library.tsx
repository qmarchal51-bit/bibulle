import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { filters, setFilters, type Filters } from '../lib/filters';
import { files, KINDS, reading, scanning, series, started, type Kind, type Series } from '../lib/library';
import { keyOf } from '../lib/parse';
import { useStore } from '../lib/store';
import { Cover } from './Cover';
import { Empty, Skeletons } from './HomePage';
import { Close, Search } from './icons';
import { RefreshButton } from './RefreshButton';
import { go } from './router';

// Conservés entre deux passages sur la bibliothèque.
const PAGE = 60;
const kept = { q: '', scroll: 0, limit: PAGE };
const STATES = { '': 'Tous', nonlu: 'Non lus', encours: 'En cours', lu: 'Lus' };

export function Library() {
  const all = useStore(series);
  const list = useStore(files);
  const readings = useStore(reading.store);
  const prog = useMemo(() => started(readings), [readings]);
  const scan = useStore(scanning);
  const { kind: wanted, state, sort } = useStore(filters);
  const [limit, setLimit] = useState(kept.limit);
  const more = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(kept.q);
  const kinds = (Object.keys(KINDS) as Kind[]).filter((k) => all.some((s) => s.kind === k));
  const kind = kinds.includes(wanted as Kind) ? wanted : '';
  kept.q = q;
  kept.limit = limit;

  useEffect(() => {
    scrollTo(0, kept.scroll);
    const f = () => { kept.scroll = scrollY; };
    addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);

  const doneOf = (s: Series) => s.books.filter((b) => prog[b.id]?.done).length;
  const shown = useMemo(() => {
    const k = q.trim() && keyOf(q.trim());
    const r = all.filter((s) => {
      if (kind && s.kind !== kind) return false;
      if (state) {
        const done = doneOf(s);
        const st = done === s.books.length ? 'lu' : done || s.books.some((b) => prog[b.id]) ? 'encours' : 'nonlu';
        if (st !== state) return false;
      }
      return !k || s.key.includes(k) || s.books.some((b) => keyOf(b.title).includes(k)) || [...(s.meta.authors ?? []), ...(s.meta.genres ?? [])].some((a) => keyOf(a).includes(k));
    });
    if (sort === 'ajout') {
      const last = (s: Series) => s.books.reduce((m, b) => (b.added > m ? b.added : m), '');
      r.sort((a, b) => (last(a) < last(b) ? 1 : -1));
    }
    return r;
  }, [all, q, kind, state, sort, prog]);
  const narrow = (p: Partial<Filters>) => { setLimit(PAGE); setFilters(p); };
  const reset = () => { setQ(''); narrow({ kind: '', state: '' }); };

  // Grande bibliothèque : les vignettes s'ajoutent au fil du défilement.
  useEffect(() => {
    if (shown.length <= limit) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setLimit((n) => n + PAGE); }, { rootMargin: '1200px' });
    io.observe(more.current!);
    return () => io.disconnect();
  }, [shown.length, limit]);

  return (
    <>
      <header class="top library-top">
        <h1>Bibliothèque</h1><RefreshButton />
        <label class="search"><Search /><input type="text" inputMode="search" enterKeyHint="search" aria-label="Rechercher" placeholder="Titre, auteur ou genre" value={q} onInput={(e) => { setQ(e.currentTarget.value); }} />
          {q && <button class="icon" aria-label="Effacer" onClick={() => setQ('')}><Close /></button>}</label>
      </header>
      <main class="library">
        {kinds.length > 1 && (
          <div class="chips" role="group" aria-label="Type">
            {(['', ...kinds] as const).map((k) => <button key={k} aria-pressed={kind === k} onClick={() => narrow({ kind: k })}>{k ? KINDS[k] : 'Tout'}</button>)}
          </div>
        )}
        {all.length > 0 && (
          <div class="tools">
            <span>{shown.length} {shown.length > 1 ? 'titres' : 'titre'}</span>
            <select aria-label="État de lecture" value={state} onChange={(e) => narrow({ state: e.currentTarget.value })}>{Object.entries(STATES).map(([k, v]) => <option value={k}>{v}</option>)}</select>
            <select aria-label="Tri" value={sort} onChange={(e) => narrow({ sort: e.currentTarget.value })}><option value="nom">De A à Z</option><option value="ajout">Récents</option></select>
          </div>
        )}
        <div class="grid">
          {!list && <Skeletons n={12} />}
          {shown.slice(0, limit).map((s) => {
            const done = doneOf(s);
            const n = s.books.length;
            const only = n === 1 ? prog[s.books[0].id] : undefined;
            return (
              <button class="card" key={s.key} onClick={() => go(`/serie/${encodeURIComponent(s.key)}`)}>
                <Cover book={s.books[0]} badge={n > 1 && done < n ? String(n - done) : undefined} done={done === n} progress={done === n ? 0 : only ? (only.page + 1) / only.total : done / n} />
                <b>{s.name}</b><small>{s.meta.authors?.[0] ?? (n > 1 ? `${n} tomes` : KINDS[s.kind])}</small>
              </button>
            );
          })}
        </div>
        <div ref={more} />
        {list?.length === 0 && scan == null && <Empty />}
        {all.length > 0 && !shown.length && <div class="empty"><h2>Aucun titre ne correspond</h2><p>Essayez un autre mot ou retirez les filtres.</p><button class="primary" onClick={reset}>Tout afficher</button></div>}
      </main>
    </>
  );
}
