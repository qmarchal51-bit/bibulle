import { useEffect, useMemo, useState } from 'preact/hooks';
import { bookMeta, KINDS, label, reading, series, seriesMeta, started, type BookItem, type Kind, type Series } from '../lib/library';
import { search, toMeta, type Candidate } from '../lib/metadata';
import { keyOf } from '../lib/parse';
import { useStore } from '../lib/store';
import { BookSheet, mark } from './BookSheet';
import { Backdrop, Cover } from './Cover';
import { hold } from './HomePage';
import { Back, Check, Info, More, Pencil, Play } from './icons';
import { back, go } from './router';
import { Sheet } from './Sheet';
import { toast } from './toast';

// Une série peut changer de nom pendant la lecture (ComicInfo) : on la retrouve par son premier livre.
const firstBook = new Map<string, string>();

export function SeriesPage({ id }: { id: string }) {
  const all = useStore(series);
  const s = all.find((x) => x.key === id) ?? all.find((x) => x.books.some((b) => b.id === firstBook.get(id)));
  if (s) firstBook.set(id, s.books[0].id);
  const readings = useStore(reading.store);
  const prog = useMemo(() => started(readings), [readings]);
  const [edit, setEdit] = useState<'' | 'infos' | 'classement'>('');
  const [menu, setMenu] = useState<BookItem | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => scrollTo(0, 0), []);
  if (!s) return <><header class="bar"><button class="icon" aria-label="Retour" onClick={() => back('/bibliotheque')}><Back /></button><h1>Série introuvable</h1></header></>;
  const m = s.meta;
  const next = s.books.find((b) => prog[b.id] && !prog[b.id].done) ?? s.books.find((b) => !prog[b.id]?.done) ?? s.books[0];
  const done = s.books.filter((b) => prog[b.id]?.done).length;
  const n = s.books.length;
  const resume = prog[next.id] && !prog[next.id].done;
  return (
    <>
      <main class="series">
        <div class="hero">
          <Backdrop book={s.books[0]} />
          <button class="icon round" aria-label="Retour" onClick={() => back('/bibliotheque')}><Back /></button>
          <Cover book={s.books[0]} />
          <div class="hero-text">
            <h1>{s.name}</h1>
            {!!m.authors?.length && <p class="authors">{m.authors.join(', ')}</p>}
            <p class="small">{[KINDS[s.kind], m.year, n > 1 ? `${n} tomes` : ''].filter(Boolean).join(', ')}</p>
          </div>
          <button class="primary" onClick={() => go(`/lire/${next.id}`)}>
            <Play />{resume ? 'Reprendre' : done === n ? 'Relire' : 'Lire'}{n > 1 && next.number != null ? ` le tome ${next.number}` : ''}
          </button>
        </div>
        {!!m.genres?.length && <ul class="tags">{m.genres.slice(0, 6).map((g) => <li>{g}</li>)}</ul>}
        {m.summary && <div class={`summary ${open ? 'open' : ''}`}><p>{m.summary}</p>{m.summary.length > 220 && <button class="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Réduire' : 'Lire tout le résumé'}</button>}</div>}
        <div class="actions">
          <button onClick={() => mark(s.books, done < n)}><Check />{done === n ? 'Marquer non lu' : 'Marquer lu'}</button>
          <button onClick={() => setEdit('infos')}><Info />Informations</button>
          <button onClick={() => setEdit('classement')}><Pencil />Classement</button>
        </div>
        {n > 1 && <div class="tools"><h2>Tomes</h2><span>{done} sur {n} {done > 1 ? 'lus' : 'lu'}</span></div>}
        <div class="grid">
          {s.books.map((b) => {
            const p = prog[b.id];
            return (
              <div class="book" key={b.id}>
                <button class="card" onClick={() => go(`/lire/${b.id}`)} {...hold(() => setMenu(b))}>
                  <Cover book={b} done={p?.done} progress={p && !p.done ? (p.page + 1) / p.total : 0} />
                  <b>{label(b)}</b>
                  <small>{p?.done ? 'Lu' : p ? `Page ${p.page + 1} sur ${p.total}` : 'Non lu'}</small>
                </button>
                <button class="icon more" aria-label={`Actions pour ${label(b)}`} onClick={() => setMenu(b)}><More /></button>
              </div>
            );
          })}
        </div>
        {m.source && !['aucun', 'manuel'].includes(m.source) && <p class="hint source">Informations : {m.url ? <a href={m.url} target="_blank" rel="noreferrer">{m.source}</a> : m.source}</p>}
      </main>
      {menu && <BookSheet book={menu} close={() => setMenu(null)} />}
      {edit === 'infos' && <Sheet title="Informations" close={() => setEdit('')}><Infos s={s} close={() => setEdit('')} /></Sheet>}
      {edit === 'classement' && <Sheet title="Classement" close={() => setEdit('')}><Sorting s={s} close={() => setEdit('')} /></Sheet>}
    </>
  );
}

function Infos({ s, close }: { s: Series; close: () => void }) {
  const [q, setQ] = useState(s.name);
  const [res, setRes] = useState<{ found: Candidate[]; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (e: Event) => { e.preventDefault(); setBusy(true); setRes(await search(q, s.kind)); setBusy(false); };
  const patch = (p: Partial<Series['meta']>) => { const { t: _, ...cur } = seriesMeta.store.get()[s.key] ?? { t: 0 }; seriesMeta.put(s.key, { ...cur, ...p }); };
  return (
    <section class="panel">
      <div class="fields">
        <label>Type<select value={s.kind} onChange={(e) => patch({ kind: e.currentTarget.value as Kind })}>{Object.entries(KINDS).map(([k, v]) => <option value={k}>{v}</option>)}</select></label>
        <label>Sens de lecture<select value={s.meta.rtl ? 'rtl' : 'ltr'} onChange={(e) => patch({ rtl: e.currentTarget.value === 'rtl' })}><option value="ltr">Gauche à droite</option><option value="rtl">Droite à gauche</option></select></label>
      </div>
      <form onSubmit={run}><input value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Titre à rechercher" /><button class="primary" disabled={busy || !q.trim()}>{busy ? 'Recherche…' : 'Rechercher'}</button></form>
      {res?.errors.map((e) => <p class="hint">{e}</p>)}
      {res && !res.found.length && <p>Aucun résultat. Essayez un autre titre, par exemple le titre original.</p>}
      <ul class="results">
        {res?.found.map((c) => (
          <li><button onClick={() => { seriesMeta.put(s.key, { ...toMeta(c), rtl: c.rtl ?? s.meta.rtl }); close(); toast(`Informations de ${c.source} appliquées`); }}>
            <b>{c.title}</b><small>{[c.source, c.year, c.authors?.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}</small>
          </button></li>
        ))}
      </ul>
    </section>
  );
}

function Sorting({ s, close }: { s: Series; close: () => void }) {
  const [name, setName] = useState(s.name);
  const [rows, setRows] = useState(s.books.map((b) => ({ id: b.id, file: b.name, series: b.series, number: b.number == null ? '' : String(b.number), title: b.title })));
  const set = (i: number, p: object) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const save = (e: Event) => {
    e.preventDefault();
    const target = name.trim() || s.name;
    for (const r of rows) {
      const n = parseFloat(r.number.replace(',', '.'));
      const own = r.series.trim();
      bookMeta.put(r.id, { series: own && keyOf(own) !== s.key ? own : target, number: Number.isFinite(n) ? n : null, title: r.title.trim(), manual: true });
    }
    const key = keyOf(target);
    const { t: _, ...cur } = seriesMeta.store.get()[s.key] ?? { t: 0 };
    if (key !== s.key && Object.keys(cur).length && !seriesMeta.store.get()[key]) seriesMeta.put(key, cur);
    close();
    toast('Classement enregistré');
    go(`/serie/${encodeURIComponent(key)}`, true);
  };
  return (
    <form class="panel sorting" onSubmit={save}>
      <label>Nom de la série<input value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
      <p class="hint">Donner le nom d’une série existante les fusionne. Pour sortir un livre de la série, changez seulement sa série à lui.</p>
      {rows.map((r, i) => (
        <fieldset key={r.id}>
          <legend>{r.file}</legend>
          <input class="num" inputMode="decimal" aria-label="Numéro" placeholder="N°" value={r.number} onInput={(e) => set(i, { number: e.currentTarget.value })} />
          <input aria-label="Titre" placeholder="Titre" value={r.title} onInput={(e) => set(i, { title: e.currentTarget.value })} />
          <input aria-label="Série de ce livre" value={r.series} onInput={(e) => set(i, { series: e.currentTarget.value })} />
        </fieldset>
      ))}
      <button class="primary">Enregistrer</button>
    </form>
  );
}
