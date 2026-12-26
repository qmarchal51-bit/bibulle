// Ouvre un livre (CBZ, CBR ou PDF) et fournit ses pages sous forme d'images.
import { BlobWriter, configure, Reader, TextWriter, ZipReader, type FileEntry } from '@zip.js/zip.js';
import { toImage } from './canvas';
import { fetchRange, fetchWhole, type BookFile } from './drive';
import { naturally } from './natural';
import { RangeSource } from './range';
import RarWorker from './rar.worker?worker';

configure({ useWebWorkers: false });

export interface Book {
  count: number;
  /** maxSide : dimension cible, en pixels, pour les formats vectoriels. */
  page(i: number, maxSide: number): Promise<Blob>;
  comicInfo?: string;
  close(): void;
}
export type Progress = (ratio: number) => void;

const IMG = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const hidden = (n: string) => /(^|[\\/])(\.|__MACOSX)/.test(n);
const mime = (n: string) => {
  const e = n.split('.').pop()!.toLowerCase();
  return `image/${e === 'jpg' ? 'jpeg' : e}`;
};

const sourceOf = (f: BookFile) => new RangeSource(f.size, (a, b) => fetchRange(f.id, a, b));

/** Beaucoup de .cbr sont en fait des ZIP (et inversement) : on se fie au contenu. */
async function sniff(src: RangeSource): Promise<'zip' | 'rar' | 'pdf'> {
  const s = String.fromCharCode(...(await src.read(0, 1024)));
  if (s.startsWith('PK')) return 'zip';
  if (s.startsWith('Rar!')) return 'rar';
  if (s.includes('%PDF-')) return 'pdf';
  throw new Error(s.startsWith('7z') ? 'Ce fichier est une archive 7-Zip, non prise en charge.' : 'Format de fichier non reconnu.');
}

class DriveReader extends Reader<RangeSource> {
  constructor(private src: RangeSource) { super(src); this.size = src.size; }
  readUint8Array(i: number, n: number) { return this.src.read(i, n); }
}

async function openZip(src: RangeSource): Promise<Book> {
  let entries;
  const zip = new ZipReader(new DriveReader(src));
  try { entries = await zip.getEntries(); } catch (e) {
    if (e instanceof Error && /Drive|Google/.test(e.message)) throw e;
    throw new Error('Archive CBZ illisible ou endommagée.');
  }
  const files = entries.filter((e): e is FileEntry => !e.directory && !hidden(e.filename));
  const pages = files.filter((e) => IMG.test(e.filename)).sort((a, b) => naturally(a.filename, b.filename));
  if (pages[0]?.encrypted) throw new Error('Cette archive est protégée par un mot de passe.');
  const xml = files.find((e) => /(^|\/)ComicInfo\.xml$/i.test(e.filename));
  return {
    count: pages.length,
    page: (i) => pages[i].getData(new BlobWriter(mime(pages[i].filename))),
    comicInfo: xml && (await xml.getData(new TextWriter()).catch(() => undefined)),
    close: () => void zip.close().catch(() => {}),
  };
}

function rarClient() {
  const w = new RarWorker();
  const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  let n = 0;
  const fail = (m: string) => { waiting.forEach((p) => p.no(new Error(m))); waiting.clear(); };
  w.onmessage = ({ data }) => {
    const p = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.err) p?.no(new Error(data.err)); else p?.ok(data.ok);
  };
  w.onerror = () => fail('La décompression du CBR a échoué (mémoire insuffisante ?).');
  return {
    run: <T>(op: string, args: object, transfer: Transferable[] = []) =>
      new Promise<T>((ok, no) => { waiting.set(++n, { ok, no }); w.postMessage({ id: n, op, args }, transfer); }),
    close() { w.terminate(); fail('Livre fermé.'); },
  };
}

async function openRar(f: BookFile, onProgress: Progress, signal?: AbortSignal): Promise<Book> {
  const data = await fetchWhole(f.id, f.size, onProgress, signal);
  const rar = rarClient();
  try {
    const { names, xml } = await rar.run<{ names: string[]; xml?: string }>('open', { data }, [data]);
    names.sort(naturally);
    return {
      count: names.length,
      page: async (i) => new Blob([await rar.run<Blob>('page', { name: names[i] })], { type: mime(names[i]) }),
      comicInfo: xml,
      close: rar.close,
    };
  } catch (e) { rar.close(); throw e; }
}

let pdfjs: Promise<typeof import('pdfjs-dist')> | undefined;
const loadPdf = () => (pdfjs ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, w]) => {
  lib.GlobalWorkerOptions.workerSrc = w.default;
  return lib;
}));

async function openPdf(src: RangeSource): Promise<Book> {
  const lib = await loadPdf();
  let failed!: (e: unknown) => void;
  const failure = new Promise<never>((_, no) => { failed = no; });
  failure.catch(() => {});
  const transport = new lib.PDFDataRangeTransport(src.size, null);
  transport.requestDataRange = (a, b) => { src.read(a, b - a).then((c) => transport.onDataRange(a, c), failed); };
  const base = new URL('./pdfjs/', document.baseURI).href;
  const task = lib.getDocument({
    range: transport, disableAutoFetch: true, disableStream: true, rangeChunkSize: 256 * 1024,
    cMapUrl: `${base}cmaps/`, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/`, iccUrl: `${base}iccs/`,
  });
  let doc: Awaited<typeof task.promise>;
  try { doc = await Promise.race([task.promise, failure]); } catch (e: any) {
    void task.destroy();
    if (e?.name === 'PasswordException') throw new Error('Ce PDF est protégé par un mot de passe.');
    if (e?.name === 'InvalidPDFException') throw new Error('PDF illisible ou endommagé.');
    throw e;
  }
  const render = async (i: number, maxSide: number) => {
    const page = await doc.getPage(i + 1);
    const v = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: maxSide / Math.max(v.width, v.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport }).promise;
    page.cleanup();
    const blob = await toImage(canvas, 'image/jpeg', 0.9);
    canvas.width = canvas.height = 0;
    return blob;
  };
  return {
    count: doc.numPages,
    page: (i, maxSide) => Promise.race([render(i, maxSide), failure]),
    close: () => void task.destroy(),
  };
}

export async function openBook(f: BookFile, onProgress: Progress = () => {}, signal?: AbortSignal, src = sourceOf(f)): Promise<Book> {
  if (!f.size) throw new Error('Ce fichier est vide.');
  const kind = await sniff(src);
  const book = await (kind === 'zip' ? openZip(src) : kind === 'pdf' ? openPdf(src) : openRar(f, onProgress, signal));
  if (!book.count) { book.close(); throw new Error('Aucune image trouvée dans ce fichier.'); }
  return book;
}

/** Première page, en téléchargeant le moins possible. */
export async function firstPage(f: BookFile): Promise<{ blob: Blob | null; comicInfo?: string }> {
  if (!f.size) return { blob: null };
  const src = sourceOf(f);
  if ((await sniff(src)) === 'rar') {
    const head = await src.read(0, 4 * 1024 * 1024);
    const rar = rarClient();
    try { return { blob: await rar.run<Blob | null>('first', { head, size: f.size }) }; } finally { rar.close(); }
  }
  const book = await openBook(f, undefined, undefined, src);
  try { return { blob: await book.page(0, 700), comicInfo: book.comicInfo }; } finally { book.close(); }
}

