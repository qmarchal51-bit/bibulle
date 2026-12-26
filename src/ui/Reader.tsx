import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { token } from '../lib/auth';
import { openBook, type Book } from '../lib/book';
import { applyComicInfo } from '../lib/comicinfo';
import { saveCover } from '../lib/covers';
import { findBook, label, loaded, pref, prefs, reading, series, seriesMeta } from '../lib/library';
import { useStore } from '../lib/store';
import { Cover } from './Cover';
import { Back, Double, Full, Play, Single, ToLeft, ToRight } from './icons';
import { back, go } from './router';

interface Page { url?: string; w: number; h: number; err?: string }
const PRELOAD = 3;

/** Charge les pages autour de la position et libère les autres. */
function usePages(book: Book | null, at: number, id: string) {
  const pages = useRef(new Map<number, Page>());
  const loading = useRef(new Set<number>());
  const around = useRef(at);
  const alive = useRef(true);
  const [, tick] = useState(0);
  around.current = at;

  const pump = useCallback(async () => {
    if (!book || !alive.current || loading.current.size >= 2) return;
    const c = around.current;
    const order = [c, c + 1, c + 2, c - 1, c - 2, c + 3, c + 4];
    const i = order.find((k) => k >= 0 && k < book.count && !pages.current.has(k) && !loading.current.has(k));
    if (i == null) return;
    loading.current.add(i);
    let p: Page = { w: 2, h: 3 };
    try {
      const side = Math.min(3200, Math.max(innerWidth, innerHeight) * devicePixelRatio * 1.4);
      const blob = await book.page(i, side);
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('Image illisible.'); }
      p = { url, w: img.naturalWidth, h: img.naturalHeight };
      if (i === 0) void saveCover(id, blob).catch(() => {});
    } catch (e: any) { p.err = e.message || 'Page illisible.'; }
    loading.current.delete(i);
    if (!alive.current) { if (p.url) URL.revokeObjectURL(p.url); return; }
    pages.current.set(i, p);
    for (const [k, v] of pages.current) if (Math.abs(k - around.current) > PRELOAD + 3) { if (v.url) URL.revokeObjectURL(v.url); pages.current.delete(k); }
    tick((n) => n + 1);
    void pump();
  }, [book]);

  useEffect(() => { void pump(); void pump(); }, [pump, at]);
  useEffect(() => () => { alive.current = false; pages.current.forEach((p) => p.url && URL.revokeObjectURL(p.url)); }, []);
  const retry = () => { pages.current.forEach((p, k) => p.err && pages.current.delete(k)); tick((n) => n + 1); void pump(); };
  return { pages: pages.current, retry };
}

export function Reader({ id }: { id: string }) {
  useStore(series); useStore(prefs.store);
  const ready = useStore(loaded);
  const found = findBook(id);
  const [book, setBook] = useState<Book | null>(null);
  const [error, setError] = useState('');
  const [ratio, setRatio] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const tok = !!useStore(token);
  const [at, setAt] = useState(() => { const p = reading.store.get()[id]; return p && !p.done ? p.page : 0; });
  const [ui, setUi] = useState(false);
  const [end, setEnd] = useState(false);
  const [slide, setSlide] = useState<number | null>(null);
  const [help, setHelp] = useState(() => !localStorage.getItem('aideVue'));
  const [land, setLand] = useState(innerWidth > innerHeight);
  const { pages, retry } = usePages(book, at, id);

  useEffect(() => {
    if (!found || (!tok && !book)) return;
    if (book) return;
    const abort = new AbortController();
    let opened: Book | null = null;
    setError('');
    openBook(found.book, setRatio, abort.signal).then((b) => {
      if (abort.signal.aborted) return b.close();
      opened = b;
      setAt((a) => Math.min(a, b.count - 1));
      setBook(b);
      if (b.comicInfo) applyComicInfo(id, b.comicInfo);
    }, (e) => { if (!abort.signal.aborted) setError(e.message); });
    return () => { if (!opened) abort.abort(); };
  }, [!!found, attempt, tok]);
  const bookRef = useRef<Book | null>(null);
  bookRef.current = book;
  useEffect(() => () => bookRef.current?.close(), []);

  useEffect(() => {
    const f = () => setLand(innerWidth > innerHeight);
    addEventListener('resize', f);
    let lock: WakeLockSentinel | undefined;
    const wake = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }, () => {}); };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      removeEventListener('resize', f);
      document.removeEventListener('visibilitychange', wake);
      void lock?.release();
      if (document.fullscreenElement) void document.exitFullscreen();
      reading.flush();
    };
  }, []);

  const rtl = !!found?.series.meta.rtl;
  const two = land && pref('double', true);
  const count = book?.count ?? 0;
  const wide = (i: number) => { const p = pages.get(i); return !!p && p.w > p.h * 1.1; };
  // La couverture et les planches déjà doubles s'affichent seules.
  const spread = (i: number): number[] => (two && i > 0 && i + 1 < count && !wide(i) && !wide(i + 1) ? [i, i + 1] : [i]);
  const prevStart = (i: number) => (two && i - 2 > 0 && !wide(i - 1) && !wide(i - 2) ? i - 2 : i - 1);
  const cur = count ? spread(at) : [];
  const next = cur.length ? cur[cur.length - 1] + 1 : count;
  const nextBook = found && found.series.books[found.series.books.findIndex((b) => b.id === id) + 1];

  const forward = () => { if (next < count) setAt(next); else setEnd(true); };
  const backward = () => { if (end) setEnd(false); else if (at > 0) setAt(Math.max(0, prevStart(at))); };

  const last = cur[cur.length - 1];
  const saved = useRef('');
  useEffect(() => {
    if (!book) return;
    const old = reading.store.get()[id];
    const done = last === count - 1;
    const sig = `${at}/${done}`;
    if (sig === saved.current) return;
    const first = !saved.current;
    saved.current = sig;
    // Ouvrir un livre sans tourner de page ne doit ni écraser une position ni remettre « non lu ».
    if (first && old?.total) return;
    reading.put(id, { page: at, total: count, done });
  }, [book, at, last]);

  // Toujours les actions du dernier rendu, sinon une touche rapide serait perdue.
  const keys = useRef({ forward, backward, rtl });
  keys.current = { forward, backward, rtl };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as Element).matches?.('input, button') && e.key !== 'Escape') return;
      const k = keys.current;
      if (e.key === 'ArrowRight') (k.rtl ? k.backward : k.forward)();
      else if (e.key === 'ArrowLeft') (k.rtl ? k.forward : k.backward)();
      else if (e.key === ' ') k.forward();
      else if (e.key === 'Escape') back();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);

  if (ready && !found) return <main class="reader"><Message text="Ce livre n’est plus dans la bibliothèque." action="Retour" run={() => back()} /></main>;
  if (error) return <main class="reader"><Message text={error} action="Réessayer" run={() => setAttempt(attempt + 1)} /><button class="icon round leave" aria-label="Fermer" onClick={() => back()}><Back /></button></main>;
  if (!book || !found) return (
    <main class="reader"><div class="message"><p>{ratio ? `Téléchargement… ${Math.round(ratio * 100)} %` : 'Ouverture…'}</p>{ratio > 0 && <progress value={ratio} />}</div>
      <button class="icon round leave" aria-label="Fermer" onClick={() => back()}><Back /></button></main>
  );

  const draw = (s: number[]) => (
    <div class={`spread n${s.length}`} dir={rtl ? 'rtl' : 'ltr'}>
      {s.map((i) => {
        const p = pages.get(i);
        return p?.url ? <img key={i} src={p.url} alt={`Page ${i + 1}`} draggable={false} /> : <div key={i} class="message">{p?.err ? <><p>{p.err}</p><button data-tap onClick={retry}>Réessayer</button></> : <p>Page {i + 1}…</p>}</div>;
      })}
    </div>
  );
  const before = at > 0 ? spread(Math.max(0, prevStart(at))) : null;
  const after = next < count ? spread(next) : null;
  const toggleRtl = () => { const { t: _, ...m } = seriesMeta.store.get()[found.series.key] ?? { t: 0 }; seriesMeta.put(found.series.key, { ...m, source: m.source ?? 'manuel', rtl: !rtl }); };
  const full = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };

  return (
    <main class="reader">
      <Stage at={at} rtl={rtl} before={before && draw(before)} current={draw(cur)} after={after && draw(after)}
        beforeKey={before?.[0]} afterKey={after?.[0]} onForward={forward} onBackward={backward} onMenu={() => setUi(!ui)} />
      {!ui && !end && <div class="thread" dir={rtl ? 'rtl' : 'ltr'} aria-hidden="true"><i style={{ width: `${((last + 1) / count) * 100}%` }} /></div>}
      {ui && (
        <>
          <header class="bar over">
            <button class="icon" aria-label="Fermer" onClick={() => back()}><Back /></button>
            <h1>{found.book.series}<small>{found.book.number != null || found.book.title ? label(found.book) : ''}</small></h1>
            <button class="icon" aria-label="Plein écran" onClick={full}><Full /></button>
          </header>
          <footer class="controls">
            <output class={slide != null ? 'big' : ''}>{slide != null ? `Page ${slide + 1}` : `${cur.length > 1 ? 'Pages' : 'Page'} ${cur.map((i) => i + 1).join(' et ')} sur ${count}`}</output>
            <input type="range" aria-label="Page" min={0} max={count - 1} value={slide ?? at} dir={rtl ? 'rtl' : 'ltr'} style={{ '--p': `${((slide ?? at) / Math.max(1, count - 1)) * 100}%`, '--to': rtl ? 'left' : 'right' }}
              onInput={(e) => setSlide(Number(e.currentTarget.value))} onChange={(e) => { setSlide(null); setEnd(false); setAt(Number(e.currentTarget.value)); }} />
            <div class="buttons">
              <button onClick={toggleRtl}>{rtl ? <ToLeft /> : <ToRight />}{rtl ? 'Sens manga' : 'Sens BD'}</button>
              <button aria-pressed={pref('double', true)} onClick={() => prefs.put('double', { value: !pref('double', true) })}>{pref('double', true) ? <Double /> : <Single />}{pref('double', true) ? 'Double page' : 'Page simple'}</button>
            </div>
            {pref('double', true) && !land && <p class="small">La double page s’affiche en tournant l’appareil.</p>}
          </footer>
        </>
      )}
      {help && (
        <button class="help" onClick={() => { localStorage.setItem('aideVue', '1'); setHelp(false); }}>
          <span><ToLeft />{rtl ? 'Suivante' : 'Précédente'}</span>
          <span><i class="dot" />Toucher : menu<em>Deux fois ou pincer : zoom</em></span>
          <span><ToRight />{rtl ? 'Précédente' : 'Suivante'}</span>
          <b class="primary">C’est compris</b>
        </button>
      )}
      {end && (
        <div class="end">
          <div class="end-in">
            {nextBook ? <><div class="end-cover"><Cover book={nextBook} /></div><h2>{label(nextBook)}</h2><button class="primary" onClick={() => go(`/lire/${nextBook.id}`, true)}><Play />Lire la suite</button></>
              : <><h2>Vous avez terminé {found.series.books.length > 1 ? 'la série' : 'ce livre'}</h2><p>{found.book.series}</p></>}
            <button onClick={() => back()}>Quitter la lecture</button>
            <button class="link" onClick={() => setEnd(false)}>Revenir à la dernière page</button>
          </div>
        </div>
      )}
    </main>
  );
}

const Message = ({ text, action, run }: { text: string; action: string; run: () => void }) => (
  <div class="message"><p role="alert">{text}</p><button class="primary" onClick={run}>{action}</button></div>
);

interface StageProps {
  at: number; rtl: boolean; before: any; current: any; after: any; beforeKey?: number; afterKey?: number;
  onForward(): void; onBackward(): void; onMenu(): void;
}

/** Gestes : glisser ou toucher les bords pour tourner, pincer ou toucher deux fois pour zoomer. */
function Stage(p: StageProps) {
  const stage = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const live = useRef(p);
  live.current = p;
  const z = useRef({ s: 1, x: 0, y: 0 });
  const ctl = useRef<{ reset(): void } | undefined>(undefined);

  useLayoutEffect(() => { ctl.current?.reset(); }, [p.at]);

  useEffect(() => {
    const el = stage.current!;
    const tr = track.current!;
    const pts = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0, t: 0 };
    let drag = 0;
    let moved = false;
    let pinch = 0;
    let lastTap = { t: 0, x: 0, y: 0 };
    let menu: ReturnType<typeof setTimeout> | undefined;
    let turning: ReturnType<typeof setTimeout> | undefined;

    const panel = () => tr.querySelector<HTMLElement>('.now')!;
    const zoom = () => {
      const { s } = z.current;
      const mx = (el.clientWidth * (s - 1)) / 2;
      const my = (el.clientHeight * (s - 1)) / 2;
      z.current.x = Math.max(-mx, Math.min(mx, z.current.x));
      z.current.y = Math.max(-my, Math.min(my, z.current.y));
      panel().style.transform = s === 1 ? '' : `translate(${z.current.x}px,${z.current.y}px) scale(${s})`;
    };
    const zoomAt = (s: number, cx: number, cy: number) => {
      const r = el.getBoundingClientRect();
      const px = cx - r.left - r.width / 2;
      const py = cy - r.top - r.height / 2;
      const k = Math.max(1, Math.min(6, s));
      const f = k / z.current.s;
      z.current = { s: k, x: px - (px - z.current.x) * f, y: py - (py - z.current.y) * f };
      zoom();
    };
    const slide = (x: number, anim = false) => { tr.style.transition = anim ? 'transform .18s ease-out' : ''; tr.style.transform = x ? `translateX(${x}px)` : ''; };
    ctl.current = {
      reset() {
        clearTimeout(turning); turning = undefined; slide(0); z.current = { s: 1, x: 0, y: 0 };
        tr.querySelectorAll<HTMLElement>('.panel').forEach((n) => { n.style.transform = ''; });
      },
    };
    const turn = (fwd: boolean) => {
      const has = fwd ? live.current.after : live.current.before;
      const act = () => (fwd ? live.current.onForward() : live.current.onBackward());
      if (!has) { slide(0, true); act(); return; }
      slide((fwd !== live.current.rtl ? -1 : 1) * el.clientWidth, true);
      turning = setTimeout(() => { turning = undefined; act(); }, 180);
    };
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    let mid = { x: 0, y: 0 };

    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('[data-tap]')) return;
      if (turning) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      if (pts.size === 1) { start = { x: e.clientX, y: e.clientY, t: e.timeStamp }; moved = false; drag = 0; }
      if (pts.size === 2) { const t = two(); pinch = t.d; mid = t; moved = true; drag = 0; slide(0); }
    };
    const move = (e: PointerEvent) => {
      const o = pts.get(e.pointerId);
      if (!o) return;
      const dx = e.clientX - o.x;
      const dy = e.clientY - o.y;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const t = two();
        zoomAt((z.current.s * t.d) / pinch, t.x, t.y);
        z.current.x += t.x - mid.x; z.current.y += t.y - mid.y;
        zoom();
        pinch = t.d; mid = t;
        return;
      }
      if (!moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 9) return;
      moved = true;
      if (z.current.s > 1) { z.current.x += dx; z.current.y += dy; zoom(); } else { drag += dx; slide(drag); }
    };
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId) || pts.size) return;
      if (z.current.s < 1.05 && z.current.s !== 1) { z.current = { s: 1, x: 0, y: 0 }; zoom(); }
      if (moved) {
        if (!drag) return;
        const fast = Math.abs(drag) / Math.max(1, e.timeStamp - start.t) > 0.4;
        if (e.type === 'pointerup' && (Math.abs(drag) > el.clientWidth / 4 || (fast && Math.abs(drag) > 30))) turn(drag < 0 !== live.current.rtl);
        else slide(0, true);
        return;
      }
      if (e.type !== 'pointerup') return;
      const side = e.clientX / el.clientWidth;
      if (z.current.s === 1 && (side < 0.28 || side > 0.72)) return turn(side > 0.72 !== live.current.rtl);
      const twice = e.timeStamp - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40;
      lastTap = { t: twice ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
      clearTimeout(menu);
      if (twice) zoomAt(z.current.s > 1 ? 1 : 2.5, e.clientX, e.clientY);
      else menu = setTimeout(() => live.current.onMenu(), 300);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(z.current.s * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => { clearTimeout(menu); clearTimeout(turning); };
  }, []);

  const prev = p.rtl ? '100%' : '-100%';
  const next = p.rtl ? '-100%' : '100%';
  return (
    <div class="stage" ref={stage}>
      <div class="track" ref={track}>
        {p.before && <div class="panel" key={`p${p.beforeKey}`} style={{ left: prev }}>{p.before}</div>}
        <div class="panel now" key={`p${p.at}`} style={{ left: 0 }}>{p.current}</div>
        {p.after && <div class="panel" key={`p${p.afterKey}`} style={{ left: next }}>{p.after}</div>}
      </div>
    </div>
  );
}
