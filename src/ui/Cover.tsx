import { useCover } from '../lib/covers';
import type { BookItem } from '../lib/library';

export function Cover({ book, progress, badge }: { book: BookItem; progress?: number; badge?: string }) {
  const { ref, url } = useCover(book);
  return (
    <div class="cover" ref={ref}>
      {url ? <img src={url} alt="" draggable={false} /> : <span class="blank">{book.series}</span>}
      {badge && <span class="badge">{badge}</span>}
      {progress ? <i class="progress" style={{ width: `${Math.min(100, progress * 100)}%` }} /> : null}
    </div>
  );
}
