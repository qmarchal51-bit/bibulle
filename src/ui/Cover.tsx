import { useCover } from '../lib/covers';
import type { BookItem } from '../lib/library';
import { keyOf } from '../lib/parse';
import { Check } from './icons';

const hue = (s: string) => [...keyOf(s)].reduce((h, c) => (h * 31 + c.codePointAt(0)!) % 360, 7);

export function Cover({ book, progress, badge, done }: { book: BookItem; progress?: number; badge?: string; done?: boolean }) {
  const { ref, url } = useCover(book);
  return (
    <div class="cover" ref={ref}>
      {url ? <img src={url} alt="" draggable={false} />
        : <span class="blank" style={{ '--h': hue(book.series) }}><b>{book.series}</b>{book.number != null && <i>{book.number}</i>}</span>}
      {badge && <span class="badge">{badge}</span>}
      {done && <span class="done"><Check /></span>}
      {progress ? <span class="progress"><i style={{ width: `${Math.min(100, progress * 100)}%` }} /></span> : null}
    </div>
  );
}

/** Couverture floutée en fond de bandeau. */
export function Backdrop({ book }: { book: BookItem }) {
  const { ref, url } = useCover(book);
  return <div class="backdrop" ref={ref} aria-hidden="true">{url && <img src={url} alt="" />}</div>;
}
