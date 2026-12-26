import { useEffect, useRef, useState } from 'preact/hooks';
import { token } from './auth';
import { toImage } from './canvas';
import { applyComicInfo } from './comicinfo';
import { readCover, writeCover } from './coverdb';
import { Offline, type BookFile } from './drive';

const urls = new Map<string, string>();
const listeners = new Map<string, Set<(u: string) => void>>();
const failed = new Set<string>();
const queue: { f: BookFile; wanted: () => boolean }[] = [];
const busy = new Set<string>();

function publish(id: string, blob: Blob) {
  const old = urls.get(id);
  const u = URL.createObjectURL(blob);
  urls.set(id, u);
  listeners.get(id)?.forEach((f) => f(u));
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
}

async function shrink(blob: Blob): Promise<Blob> {
  const img = await createImageBitmap(blob);
  // Une planche double en guise de couverture : on garde la moitié droite (la une).
  const wide = img.width > img.height * 1.2;
  const sw = wide ? img.width / 2 : img.width;
  // Une bande verticale (webtoon) : on n'en garde que le haut.
  const sh = Math.min(img.height, sw * 1.6);
  const h = Math.round(Math.min(sh, 480));
  const c = document.createElement('canvas');
  c.height = h;
  c.width = Math.round((sw * h) / sh);
  c.getContext('2d')!.drawImage(img, img.width - sw, 0, sw, sh, 0, 0, c.width, h);
  img.close();
  return toImage(c, 'image/webp', 0.82);
}

export async function saveCover(id: string, page: Blob) {
  const small = await shrink(page);
  await writeCover(id, small);
  failed.delete(id);
  publish(id, small);
}

async function pump() {
  if (busy.size >= 2 || !token.get()) return;
  let job;
  while ((job = queue.pop())) if (job.wanted() && !urls.has(job.f.id) && !busy.has(job.f.id) && !failed.has(job.f.id)) break;
  if (!job) return;
  const { f } = job;
  busy.add(f.id);
  try {
    const { firstPage } = await import('./book');
    const { blob, comicInfo } = await firstPage(f);
    if (comicInfo) applyComicInfo(f.id, comicInfo);
    if (!blob) throw new Error('vide');
    await saveCover(f.id, blob);
  } catch (e) { if (token.get() && !(e instanceof Offline)) { failed.add(f.id); console.warn('Couverture indisponible :', f.name, e); } } finally {
    busy.delete(f.id);
    void pump();
  }
}

/** Couverture chargée seulement quand la vignette devient visible. */
export function useCover(f: BookFile) {
  const ref = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(urls.get(f.id));
  useEffect(() => {
    setUrl(urls.get(f.id));
    const subs = listeners.get(f.id) ?? new Set();
    listeners.set(f.id, subs.add(setUrl));
    let visible = false;
    const ask = async () => {
      if (urls.has(f.id)) return;
      const saved = await readCover(f.id);
      if (urls.has(f.id)) return;
      if (saved) return publish(f.id, saved);
      queue.push({ f, wanted: () => visible });
      void pump(); void pump();
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) void ask(); }, { rootMargin: '300px' });
    io.observe(ref.current!);
    const un = token.sub(() => { if (visible) void ask(); });
    return () => { visible = false; io.disconnect(); un(); subs.delete(setUrl); };
  }, [f.id]);
  return { ref, url };
}
