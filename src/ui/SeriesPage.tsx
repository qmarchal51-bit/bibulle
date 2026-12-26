import { useState } from 'preact/hooks';
import { bookMeta, KINDS, label, reading, series, seriesMeta, started, type BookItem, type Kind, type Series } from '../lib/library';
import { search, toMeta, type Candidate } from '../lib/metadata';
import { keyOf } from '../lib/parse';
import { useStore } from '../lib/store';
import { Cover } from './Cover';
import { Back, Check } from './icons';
import { back, go } from './router';

export function SeriesPage({ id }: { id: string }) {
  const s = useStore(series).find((x) => x.key === id);
  const prog = started(useStore(reading.store));
  const [edit, setEdit] = useState<'' | 'infos' | 'classement'>('');
  if (!s) return <><header class="bar"><button aria-label="Retour" onClick={() => back()}><Back /></button><h1>Série introuvable</h1></header></>;
  const m = s.meta;
  const next = s.books.find((b) => prog[b.id] && !prog[b.id].done) ?? s.books.find((b) => !prog[b.id]?.done) ?? s.books[0];
  const mark = (b: BookItem, done: boolean) => {
    const p = prog[b.id];
    reading.put(b.id, { page: done ? (p?.total ?? 1) - 1 : 0, total: done ? p?.total ?? 1 : 0, done });
  };
  const allDone = s.books.every((b) => prog[b.id]?.done);
  return (
    <>
      <header class="bar"><button aria-label="Retour" onClick={() => back()}><Back /></button><h1>{s.name}</h1></header>
      <main class="series">
        <div class="hero">
          <Cover book={s.books[0]} />
          <div>
            <p class="meta">{[KINDS[s.kind], m.year, m.authors?.join(', ')].filter(Boolean).join(' · ')}</p>
            {!!m.genres?.length && <p class="hint">{m.genres.slice(0, 5).join(', ')}</p>}
            <button class="primary" onClick={() => go(`/lire/${next.id}`)}>
              {prog[next.id] && !prog[next.id].done ? 'Reprendre' : 'Lire'}{s.books.length > 1 && next.number != null ? ` le n° ${next.number}` : ''}
            </button>
          </div>
        </div>
        {m.summary && <details class="summary"><summary>{m.summary}</summary></details>}
        {m.source && m.source !== 'aucun' && <p class="hint">Informations : {m.url ? <a href={m.url} target="_blank" rel="noreferrer">{m.source}</a> : m.source}</p>}
        <div class="buttons">
          <button onClick={() => setEdit(edit === 'infos' ? '' : 'infos')}>Informations</button>
          <button onClick={() => setEdit(edit === 'classement' ? '' : 'classement')}>Classement</button>
          <button onClick={() => s.books.forEach((b) => mark(b, !allDone))}>{allDone ? 'Marquer non lu' : 'Marquer lu'}</button>
        </div>
        {edit === 'infos' && <Infos s={s} close={() => setEdit('')} />}
        {edit === 'classement' && <Sorting s={s} close={() => setEdit('')} />}
        <div class="grid">
          {s.books.map((b) => {
            const p = prog[b.id];
            return (
              <button class="card" key={b.id} onClick={() => go(`/lire/${b.id}`)}>
                <Cover book={b} progress={p && !p.done ? (p.page + 1) / p.total : 0} />
                <b>{label(b)}</b>
                <small>{p?.done ? <><Check /> Lu</> : p ? `Page ${p.page + 1} sur ${p.total}` : `${Math.max(1, Math.round(b.size / 1e6))} Mo`}</small>
              </button>
            );
          })}
        </div>
      </main>
    </>
  );
}

function Infos({ s, close }: { s: Series; close: () => void }) {
  const [q, setQ] = useState(s.name);
  const [res, setRes] = useState<{ found: Candidate[]; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (e: Event) => { e.preventDefault(); setBusy(true); setRes(await search(q, s.kind)); setBusy(false); };
  const patch = (p: Partial<Series['meta']>) => { const { t: _, ...cur } = seriesMeta.store.get()[s.key] ?? { t: 0 }; seriesMeta.put(s.key, { ...cur, source: s.meta.source ?? 'manuel', ...p }); };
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
          <li><button onClick={() => { seriesMeta.put(s.key, toMeta(c)); close(); }}>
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
