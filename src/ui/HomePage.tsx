import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { files, label, reading, scanning, series, shelves, started, type BookItem } from '../lib/library';
import { useStore } from '../lib/store';
import { BookSheet } from './BookSheet';
import { Backdrop, Cover } from './Cover';
import { Play } from './icons';
import { RefreshButton } from './RefreshButton';
import { go } from './router';

const Shelf = ({ title, children }: { title: string; children: ComponentChildren }) => <section class="shelf"><h2>{title}</h2><div class="row">{children}</div></section>;
export const Skeletons = ({ n }: { n: number }) => <>{Array.from({ length: n }, (_, i) => <div class="card" key={i}><div class="cover shimmer" /></div>)}</>;

/** Appui long (ou clic droit) : actions du livre. */
export const hold = (f: () => void) => ({ onContextMenu: (e: Event) => { e.preventDefault(); f(); } });

export function HomePage() {
  const all = useStore(series);
  const list = useStore(files);
  const scan = useStore(scanning);
  const readings = useStore(reading.store);
  const prog = useMemo(() => started(readings), [readings]);
  const { current, next, recent } = useMemo(() => shelves(all, prog), [all, prog]);
  const [menu, setMenu] = useState<BookItem | null>(null);
  useEffect(() => scrollTo(0, 0), []);

  const hero = current[0] ?? next[0] ?? recent[0];
  const p = hero && prog[hero.id];
  const card = (b: BookItem) => (
    <button class="card" key={b.id} onClick={() => go(`/lire/${b.id}`)} {...hold(() => setMenu(b))}>
      <Cover book={b} progress={prog[b.id] ? (prog[b.id].page + 1) / prog[b.id].total : 0} />
      <b>{b.series}</b><small>{prog[b.id] ? `Page ${prog[b.id].page + 1} sur ${prog[b.id].total}` : b.number != null || b.title ? label(b) : ' '}</small>
    </button>
  );
  const without = (l: BookItem[]) => l.filter((b) => b !== hero);
  return (
    <>
      <header class="top"><h1>Bibulle</h1><RefreshButton /></header>
      <main class="home">
        {hero && (
          <section class="resume">
            <Backdrop book={hero} />
            <button class="resume-cover" aria-label={`Ouvrir ${hero.series}`} onClick={() => go(`/lire/${hero.id}`)}><Cover book={hero} /></button>
            <div class="resume-text">
              <h2>{hero.series}</h2>
              {(hero.number != null || hero.title) && <p>{label(hero)}</p>}
              {p && <><div class="gauge"><i style={{ width: `${((p.page + 1) / p.total) * 100}%` }} /></div><p class="small">Page {p.page + 1} sur {p.total}</p></>}
              <button class="primary" onClick={() => go(`/lire/${hero.id}`)}><Play />{p ? 'Reprendre' : next[0] === hero ? 'Lire la suite' : 'Commencer'}</button>
            </div>
          </section>
        )}
        {without(current).length > 0 && <Shelf title="En cours">{without(current).map(card)}</Shelf>}
        {without(next).length > 0 && <Shelf title="À suivre">{without(next).map(card)}</Shelf>}
        {without(recent).length > 0 && <Shelf title="Derniers ajouts">{without(recent).map(card)}</Shelf>}
        {!list && <Shelf title={scan ? `${scan} livres trouvés…` : 'Recherche de vos livres…'}><Skeletons n={8} /></Shelf>}
        {list?.length === 0 && scan == null && <Empty />}
        {list && list.length > 0 && <button class="wide" onClick={() => go('/bibliotheque')}>Voir les {list.length} livres</button>}
      </main>
      {menu && <BookSheet book={menu} close={() => setMenu(null)} />}
    </>
  );
}

export const Empty = () => (
  <div class="empty"><h2>Ce dossier ne contient pas de livre</h2><p>Bibulle lit les fichiers CBZ, CBR et PDF, sous-dossiers compris.</p><button class="primary" onClick={() => go('/dossier')}>Choisir un autre dossier</button></div>
);
