import { label, reading, series, started, type BookItem, type Reading } from '../lib/library';
import { useStore } from '../lib/store';
import { Books, Check, Play, Restart } from './icons';
import { go, route } from './router';
import { Sheet } from './Sheet';
import { toast } from './toast';

/** Marque des livres lus ou non lus, avec possibilité d'annuler. */
export function mark(books: BookItem[], done: boolean) {
  const before = books.map((b) => [b.id, reading.store.get()[b.id]] as const);
  for (const b of books) {
    const p = reading.store.get()[b.id];
    const total = p?.total || 1;
    reading.put(b.id, done ? { page: total - 1, total, done } : { page: 0, total: 0, done });
  }
  const what = books.length > 1 ? `${books.length} livres marqués` : 'Marqué';
  toast(`${what} ${done ? 'lu' : 'non lu'}${books.length > 1 ? 's' : ''}`, 'Annuler', () => before.forEach(([id, p]) => {
    const { t: _, ...old } = p ?? { t: 0, page: 0, total: 0, done: false };
    reading.put(id, old as Reading);
  }));
}

export function BookSheet({ book, close }: { book: BookItem; close: () => void }) {
  const p = started(useStore(reading.store))[book.id];
  const s = useStore(series).find((x) => x.books.some((b) => b.id === book.id));
  const act = (f: () => void) => () => { close(); f(); };
  return (
    <Sheet title={book.number != null || book.title ? `${book.series}, ${label(book)}` : book.series} close={close}>
      <div class="menu">
        <button onClick={act(() => go(`/lire/${book.id}`))}><Play />{p && !p.done ? `Reprendre page ${p.page + 1}` : 'Lire'}</button>
        {p && !p.done && p.page > 0 && <button onClick={act(() => { reading.put(book.id, { page: 0, total: 0, done: false }); go(`/lire/${book.id}`); })}><Restart />Recommencer au début</button>}
        <button onClick={act(() => mark([book], !p?.done))}><Check />{p?.done ? 'Marquer non lu' : 'Marquer lu'}</button>
        {s && !route.get().startsWith('/serie/') && <button onClick={act(() => go(`/serie/${encodeURIComponent(s.key)}`))}><Books />Voir la série</button>}
      </div>
      <p class="hint file">{book.name}, {Math.max(1, Math.round(book.size / 1e6))} Mo</p>
    </Sheet>
  );
}
