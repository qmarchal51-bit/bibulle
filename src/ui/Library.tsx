import { useEffect, useMemo, useState } from 'preact/hooks';
import { files, findBook, KINDS, pref, prefs, reading, refresh, scanning, series, started, type BookItem, type Kind, type Series } from '../lib/library';
import { keyOf } from '../lib/parse';
import { useStore } from '../lib/store';
import { notice } from './App';
import { Cover } from './Cover';
import { Gear, Refresh, Search } from './icons';
import { go } from './router';

// Conservés entre deux passages sur la bibliothèque.
const kept = { q: '', scroll: 0 };

export function Library() {
  const all = useStore(series);
  const list = useStore(files);
  const readings = useStore(reading.store);
  const prog = useMemo(() => started(readings), [readings]);
  const scan = useStore(scanning);
  useStore(prefs.store);
  const [q, setQ] = useState(kept.q);
  const kind = pref<Kind | ''>('ui.kind', '');
  const state = pref<string>('ui.state', '');
  const sort = pref<string>('ui.sort', 'nom');
  kept.q = q;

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

  const current = useMemo(() => Object.entries(prog).filter(([, p]) => !p.done).sort((a, b) => b[1].t - a[1].t)
    .map(([id]) => findBook(id)?.book).filter((b): b is BookItem => !!b).slice(0, 12), [prog, all]);
  const kinds = [...new Set(all.map((s) => s.kind))];
  const setPref = (k: string, v: string) => prefs.put(k, { value: v });

  return (
    <>
      <header class="bar">
        <label class="search"><Search /><input type="search" placeholder="Titre, auteur, genre" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <button aria-label="Actualiser" class={scan != null ? 'spin' : ''} onClick={() => refresh().catch((e) => notice.set(e.message))}><Refresh /></button>
        <button aria-label="Réglages" onClick={() => go('/reglages')}><Gear /></button>
      </header>
      <main class="library">
        {scan != null && !list && <p class="wait">Recherche des livres… {scan > 0 && `${scan} trouvés`}</p>}
        {!q && current.length > 0 && (
          <section>
            <h2>Reprendre</h2>
            <div class="row">
              {current.map((b) => {
                const p = prog[b.id];
                return (
                  <button class="card" key={b.id} onClick={() => go(`/lire/${b.id}`)}>
                    <Cover book={b} progress={(p.page + 1) / p.total} />
                    <b>{b.series}</b><small>{b.number != null ? `N° ${b.number}, ` : ''}page {p.page + 1} sur {p.total}</small>
                  </button>
                );
              })}
            </div>
          </section>
        )}
        {all.length > 0 && (
          <div class="filters">
            {kinds.length > 1 && <select aria-label="Type" value={kind} onChange={(e) => setPref('ui.kind', e.currentTarget.value)}>
              <option value="">Types</option>{(Object.keys(KINDS) as Kind[]).filter((k) => kinds.includes(k) || k === kind).map((k) => <option value={k}>{KINDS[k]}</option>)}
            </select>}
            <select aria-label="État de lecture" value={state} onChange={(e) => setPref('ui.state', e.currentTarget.value)}>
              <option value="">Tout</option><option value="nonlu">Non lus</option><option value="encours">En cours</option><option value="lu">Lus</option>
            </select>
            <select aria-label="Tri" value={sort} onChange={(e) => setPref('ui.sort', e.currentTarget.value)}>
              <option value="nom">Titre</option><option value="ajout">Récents</option>
            </select>
          </div>
        )}
        <div class="grid">
          {shown.map((s) => {
            const done = doneOf(s);
            const first = s.books[0];
            return (
              <button class="card" key={s.key} onClick={() => go(`/serie/${encodeURIComponent(s.key)}`)}>
                <Cover book={first} badge={s.books.length > 1 ? String(s.books.length) : undefined} progress={done / s.books.length} />
                <b>{s.name}</b><small>{s.meta.authors?.[0] ?? KINDS[s.kind]}</small>
              </button>
            );
          })}
        </div>
        {list?.length === 0 && scan == null && <p class="wait">Aucun fichier CBZ, CBR ou PDF dans ce dossier. <button class="link" onClick={() => go('/dossier')}>Choisir un autre dossier</button></p>}
        {all.length > 0 && !shown.length && <p class="wait">Rien ne correspond à cette recherche.</p>}
      </main>
    </>
  );
}
