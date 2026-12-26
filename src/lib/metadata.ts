// Recherche d'informations sur les séries dans des bases publiques.
import { pref, series, seriesMeta, type Kind, type Series, type SeriesMeta } from './library';
import { keyOf } from './parse';
import { Store } from './store';

export interface Candidate extends SeriesMeta { title: string; names: string[]; source: string }
class Unavailable extends Error {}

const text = (html = '') => (new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html').body.textContent ?? '').replace(/\n{2,}/g, '\n').trim();
const year = (d?: string) => Number(d?.match(/\d{4}/)?.[0]) || undefined;

async function json(url: string, init?: RequestInit) {
  let r: Response;
  try { r = await fetch(url, init); } catch { throw new Unavailable('Service injoignable.'); }
  if (!r.ok) throw new Unavailable(r.status === 429 ? 'Trop de requêtes, réessayez plus tard.' : `Erreur ${r.status}.`);
  return r.json();
}

async function anilist(q: string): Promise<Candidate[]> {
  const query = `query($q:String){Page(perPage:8){media(search:$q,type:MANGA,format_not:NOVEL){title{romaji english native} synonyms description genres countryOfOrigin startDate{year} siteUrl staff(perPage:4,sort:RELEVANCE){edges{role node{name{full}}}}}}}`;
  const j = await json('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { q } }) });
  return j.data.Page.media.map((m: any): Candidate => ({
    title: m.title.english || m.title.romaji, names: [m.title.romaji, m.title.english, m.title.native, ...(m.synonyms ?? [])].filter(Boolean),
    source: 'AniList', url: m.siteUrl, kind: 'manga', rtl: m.countryOfOrigin === 'JP' || undefined, genres: m.genres, summary: text(m.description), year: m.startDate?.year ?? undefined,
    authors: [...new Set<string>(m.staff.edges.filter((e: any) => /story|art/i.test(e.role) && !/assist/i.test(e.role)).map((e: any) => e.node.name.full))],
  }));
}

async function googleBooks(q: string, kind: Kind): Promise<Candidate[]> {
  const p = new URLSearchParams({ q: `intitle:"${q.replace(/"/g, '')}"`, maxResults: '10', printType: 'books' });
  const key = pref('googleBooksKey', '');
  if (key) p.set('key', key);
  const j = await json(`https://www.googleapis.com/books/v1/volumes?${p}`);
  return (j.items ?? []).map(({ volumeInfo: v }: any): Candidate => ({
    title: v.title, names: [v.title, v.subtitle ? `${v.title} ${v.subtitle}` : ''].filter(Boolean), source: 'Google Books', url: v.infoLink?.replace(/^http:/, 'https:'),
    kind, authors: v.authors, genres: v.categories, summary: text(v.description) || undefined, year: year(v.publishedDate),
  }));
}

async function openLibrary(q: string, kind: Kind): Promise<Candidate[]> {
  const p = new URLSearchParams({ title: q, limit: '8', fields: 'key,title,author_name,first_publish_year' });
  const j = await json(`https://openlibrary.org/search.json?${p}`);
  return j.docs.map((d: any): Candidate => ({ title: d.title, names: [d.title], source: 'Open Library', url: `https://openlibrary.org${d.key}`, kind, authors: d.author_name, year: d.first_publish_year }));
}

/** ComicVine n'autorise que le JSONP : on l'exécute dans une iframe isolée, sans accès à l'application. */
function comicVine(q: string, key: string): Promise<Candidate[]> {
  const p = new URLSearchParams({ api_key: key, format: 'jsonp', json_callback: 'cb', resources: 'volume', limit: '8', query: q, field_list: 'name,start_year,publisher,deck,description,site_detail_url' });
  const src = `https://comicvine.gamespot.com/api/search/?${p}`.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  return new Promise((ok, no) => {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts');
    f.hidden = true;
    const end = () => { clearTimeout(timer); removeEventListener('message', onMsg); f.remove(); };
    const timer = setTimeout(() => { end(); no(new Unavailable('ComicVine ne répond pas. Vérifiez la clé.')); }, 15_000);
    const onMsg = (e: MessageEvent) => {
      if (e.source !== f.contentWindow) return;
      end();
      if (!Array.isArray(e.data?.results)) return no(new Unavailable('ComicVine a refusé la requête. Vérifiez la clé.'));
      ok(e.data.results.map((v: any): Candidate => ({
        title: String(v.name), names: [String(v.name)], source: 'ComicVine', kind: 'comics', year: year(String(v.start_year ?? '')),
        url: /^https:\/\//.test(v.site_detail_url) ? v.site_detail_url : undefined, genres: v.publisher?.name ? [String(v.publisher.name)] : [], summary: text(String(v.deck || v.description || '')) || undefined,
      })));
    };
    addEventListener('message', onMsg);
    f.srcdoc = `<script>function cb(d){parent.postMessage(d,'*')}</script><script src="${src}"></script>`;
    document.body.append(f);
  });
}

interface Source { id: string; run(q: string): Promise<Candidate[]> }
const sourcesFor = (kind: Kind, all: boolean): Source[] => {
  const cv = pref('comicVineKey', '');
  const s: Source[] = [];
  if (kind !== 'livre') s.push({ id: 'anilist', run: anilist });
  if (cv && (kind !== 'livre')) s.push({ id: 'comicvine', run: (q) => comicVine(q, cv) });
  s.push({ id: 'google', run: (q) => googleBooks(q, kind) });
  if (kind === 'livre' || all) s.push({ id: 'openlibrary', run: (q) => openLibrary(q, kind) });
  return s;
};

export async function search(q: string, kind: Kind): Promise<{ found: Candidate[]; errors: string[] }> {
  const r = await Promise.allSettled(sourcesFor(kind, true).map((f) => f.run(q)));
  return {
    found: r.flatMap((x) => (x.status === 'fulfilled' ? x.value : [])),
    errors: r.flatMap((x) => (x.status === 'rejected' ? [x.reason instanceof Unavailable ? x.reason.message : 'Réponse inattendue d’un service.'] : [])),
  };
}

export const toMeta = ({ title: _t, names: _n, ...m }: Candidate): SeriesMeta => JSON.parse(JSON.stringify(m));

/** Résultat sûr uniquement : même titre, à la casse et aux accents près. */
export function pickSure(name: string, list: Candidate[]): Candidate | undefined {
  const key = keyOf(name);
  return list.find((c) => c.names.some((n) => keyOf(n) === key) && (c.authors?.length || c.summary));
}

export const autoState = new Store<string>('');
let running = false;
const tried = new Set<string>();
const off = new Map<string, number>(); // sources en panne, avec l'heure du prochain essai
const isOff = (id: string) => (off.get(id) ?? 0) > Date.now();
/** Complète en arrière-plan les séries sans informations, une par une. */
export async function autoFill() {
  if (running) return;
  running = true;
  try {
    for (;;) {
      if (!pref('autoMeta', true) || !navigator.onLine) break;
      const s: Series | undefined = series.get().find((x) => !x.meta.source && !tried.has(x.key) && sourcesFor(x.kind, false).some((f) => !isOff(f.id)));
      if (!s) break;
      tried.add(s.key);
      autoState.set(s.name);
      let sure: Candidate | undefined;
      let complete = true;
      for (const src of sourcesFor(s.kind, false)) {
        if (isOff(src.id)) { complete = false; continue; }
        try { sure = pickSure(s.name, await src.run(s.name)); } catch { off.set(src.id, Date.now() + 15 * 60_000); complete = false; }
        if (sure) break;
      }
      const now = seriesMeta.store.get()[s.key];
      if (!now?.source) {
        if (sure) seriesMeta.put(s.key, { ...toMeta(sure), ...(now ?? {}) });
        else if (complete) seriesMeta.put(s.key, { ...(now ?? {}), source: 'aucun' });
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
  } finally { running = false; autoState.set(''); }
}
