import { bookMeta, seriesMeta, type Series } from './library';
import { keyOf } from './parse';

/** Reprend les informations ComicInfo.xml intégrées au fichier, sans écraser les corrections. */
export function applyComicInfo(id: string, xml: string) {
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  if (d.querySelector('parsererror')) return;
  const t = (n: string) => d.querySelector(`ComicInfo > ${n}`)?.textContent?.trim() ?? '';
  const name = t('Series');
  if (!name || bookMeta.store.get()[id]) return;
  const num = parseFloat(t('Number') || t('Volume'));
  bookMeta.put(id, { series: name, number: Number.isFinite(num) ? num : null, title: t('Title') });
  const key = keyOf(name);
  const cur = seriesMeta.store.get()[key];
  if (cur && cur.source !== 'aucun') return;
  const list = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))];
  const manga = /^yes/i.test(t('Manga'));
  const meta: Series['meta'] = {
    source: 'ComicInfo', authors: list([t('Writer'), t('Penciller')].join(',')), genres: list(t('Genre')),
    summary: t('Summary') || undefined, year: Number(t('Year')) || undefined,
    ...(manga ? { kind: 'manga' as const, rtl: /RightToLeft/i.test(t('Manga')) || undefined } : {}),
  };
  if (meta.authors!.length || meta.summary || manga) seriesMeta.put(key, meta);
}
