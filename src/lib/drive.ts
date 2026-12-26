import { accessToken, dropToken, setEmail } from './auth';

const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';

export interface BookFile { id: string; name: string; size: number; added: string }
export interface Folder { id: string; name: string }

export class AuthNeeded extends Error { constructor() { super('Connexion Google expirée.'); } }

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  for (let n = 0; ; n++) {
    const tok = accessToken();
    if (!tok) throw new AuthNeeded();
    let res: Response;
    try {
      res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${tok}` } });
    } catch (e) {
      if (n < 2 && !init.signal?.aborted) { await wait(600 * 2 ** n); continue; }
      throw init.signal?.aborted ? e : new Error('Connexion à Google Drive impossible. Vérifiez le réseau.');
    }
    if (res.ok) return res;
    if (res.status === 401) { dropToken(); throw new AuthNeeded(); }
    const body = await res.text();
    const retry = res.status === 429 || res.status >= 500 || (res.status === 403 && /rateLimit/i.test(body));
    if (retry && n < 4) { await wait(800 * 2 ** n + Math.random() * 400); continue; }
    if (/accessNotConfigured|SERVICE_DISABLED/.test(body)) throw new Error('L’API Google Drive n’est pas activée dans votre projet Google Cloud.');
    if (res.status === 404) throw new Error('Fichier introuvable dans Drive. Actualisez la bibliothèque.');
    throw new Error(`Google Drive a répondu ${res.status}.`);
  }
}

async function list(q: string, fields: string, extra: Record<string, string> = {}): Promise<any[]> {
  const out: any[] = [];
  let pageToken = '';
  do {
    const p = new URLSearchParams({ q, fields: `nextPageToken,files(${fields})`, pageSize: '1000', ...extra });
    if (!extra.spaces) { p.set('supportsAllDrives', 'true'); p.set('includeItemsFromAllDrives', 'true'); }
    if (pageToken) p.set('pageToken', pageToken);
    const j = await (await call(`${API}/files?${p}`)).json();
    out.push(...j.files);
    pageToken = j.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

export async function rememberAccount() {
  const j = await (await call(`${API}/about?fields=user(emailAddress)`)).json();
  setEmail(j.user.emailAddress);
}

export const listFolders = (parent: string): Promise<Folder[]> =>
  list(`'${parent}' in parents and mimeType='${FOLDER}' and trashed=false`, 'id,name', { orderBy: 'name' });

/** Parcourt un dossier et ses sous-dossiers. */
export async function scan(root: string, onCount: (n: number) => void): Promise<BookFile[]> {
  const books = new Map<string, BookFile>();
  const seen = new Set([root]);
  let level = [root];
  while (level.length) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 20) {
      const parents = level.slice(i, i + 20).map((id) => `'${id}' in parents`).join(' or ');
      for (const f of await list(`(${parents}) and trashed=false`, 'id,name,size,mimeType,createdTime')) {
        if (f.mimeType === FOLDER) { if (!seen.has(f.id)) { seen.add(f.id); next.push(f.id); } }
        else if (/\.(cbz|cbr|pdf)$/i.test(f.name)) books.set(f.id, { id: f.id, name: f.name, size: Number(f.size), added: f.createdTime });
      }
      onCount(books.size);
    }
    level = next;
  }
  return [...books.values()];
}

const media = (id: string) => `${API}/files/${id}?alt=media&supportsAllDrives=true`;

export const fetchRange = (id: string, start: number, end: number, signal?: AbortSignal) =>
  call(media(id), { headers: { Range: `bytes=${start}-${end - 1}` }, signal });

// Les CBR doivent être téléchargés en entier : on garde les derniers pour éviter de les recharger.
const KEEP = 4;
const RECENT = 'cbr-recents';
export async function fetchWhole(id: string, size: number, onProgress: (ratio: number) => void, signal?: AbortSignal): Promise<ArrayBuffer> {
  const key = `/cbr/${id}`;
  const cache = await caches.open(RECENT).catch(() => null);
  const hit = await cache?.match(key);
  if (hit) {
    const buf = await hit.arrayBuffer();
    if (buf.byteLength === size) return buf;
  }
  const res = await call(media(id), { signal });
  const out = new Uint8Array(size);
  let at = 0;
  const reader = res.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error('Le fichier a changé dans Drive. Actualisez la bibliothèque.');
    out.set(value, at);
    at += value.length;
    onProgress(at / size);
  }
  if (at !== size) throw new Error('Téléchargement interrompu. Réessayez.');
  if (cache) {
    try {
      await cache.delete(key);
      const keys = await cache.keys();
      for (const k of keys.slice(0, Math.max(0, keys.length - KEEP + 1))) await cache.delete(k);
      await cache.put(key, new Response(out));
    } catch { /* espace insuffisant : sans conséquence */ }
  }
  return out.buffer;
}

// --- Espace privé de l'application (invisible dans Drive) ---
export async function readAppFiles(name: string): Promise<{ id: string; data: any }[]> {
  const files = await list(`name='${name}'`, 'id', { spaces: 'appDataFolder', orderBy: 'createdTime' });
  return Promise.all(files.map(async (f) => ({ id: f.id, data: await (await call(`${API}/files/${f.id}?alt=media`)).json() })));
}

export async function writeAppFile(name: string, id: string | null, data: unknown): Promise<void> {
  const json = JSON.stringify(data);
  if (id) {
    await call(`${UP}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json });
    return;
  }
  const b = `b${crypto.randomUUID()}`;
  const part = (s: string) => `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${s}\r\n`;
  await call(`${UP}/files?uploadType=multipart`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` },
    body: `${part(JSON.stringify({ name, parents: ['appDataFolder'] }))}${part(json)}--${b}--`,
  });
}
