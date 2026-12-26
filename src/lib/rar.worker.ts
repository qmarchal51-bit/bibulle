// Décompression RAR hors du fil principal. Un worker par livre.
import { createExtractorFromData, type Extractor } from 'node-unrar-js';
import { naturally } from './natural';
import wasmUrl from 'node-unrar-js/esm/js/unrar.wasm?url';

const IMG = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const hidden = (n: string) => /(^|[\\/])(\.|__MACOSX)/.test(n);
let ex: Extractor<Uint8Array>;
let ready: Map<string, Blob> | null = null;

const reason = (e: any) =>
  /PASSWORD/.test(e?.reason) ? 'Cette archive est protégée par un mot de passe.' : 'Archive CBR illisible ou endommagée.';
const open = async (data: ArrayBuffer) => createExtractorFromData({ data, wasmBinary: await (await fetch(wasmUrl)).arrayBuffer() });

function take(name: string): Uint8Array {
  let out: Uint8Array | undefined;
  for (const f of ex.extract({ files: [name] }).files) out = f.extraction;
  // La bibliothèque conserve chaque fichier extrait : on libère la mémoire.
  const kept = (ex as any).dataFiles;
  for (const k in kept) if (k.startsWith('*Extracted*/')) delete kept[k];
  if (!out) throw new Error();
  return out;
}

const jobs: Record<string, (a: any) => Promise<any>> = {
  async open({ data }: { data: ArrayBuffer }) {
    ex = await open(data);
    const l = ex.getFileList();
    const heads = [...l.fileHeaders].filter((h) => !h.flags.directory && !hidden(h.name));
    if (heads.some((h) => h.flags.encrypted)) throw { reason: 'PASSWORD' };
    const names = heads.map((h) => h.name).filter((n) => IMG.test(n));
    const info = heads.find((h) => /(^|[\\/])ComicInfo\.xml$/i.test(h.name))?.name;
    if (l.arcHeader.flags.solid) {
      // Archive « solide » : tout extraire en une passe, sinon chaque page relirait le début.
      ready = new Map();
      const kept = (ex as any).dataFiles;
      for (const f of ex.extract({ files: (h) => names.includes(h.name) || h.name === info }).files) {
        ready.set(f.fileHeader.name, new Blob([f.extraction as BlobPart]));
        delete kept[`*Extracted*/${f.fileHeader.name}`];
      }
    }
    const xml = info && (ready ? await ready.get(info)!.text() : new TextDecoder().decode(take(info)));
    return { names, xml };
  },
  async page({ name }: { name: string }) { return ready ? ready.get(name) : new Blob([take(name) as BlobPart]); },
  /** Couverture d'un fichier dont on ne possède que le début. */
  async first({ head, size }: { head: Uint8Array; size: number }) {
    const padded = new Uint8Array(size);
    padded.set(head);
    ex = await open(padded.buffer);
    // Les images ne sont pas toujours rangées dans l'ordre : on garde la première par nom.
    let best: { name: string; blob: Blob } | null = null;
    try {
      for (const f of ex.extract({ files: (h) => IMG.test(h.name) && !hidden(h.name) }).files) {
        const name = f.fileHeader.name;
        if (!best || naturally(name, best.name) < 0) best = { name, blob: new Blob([f.extraction as BlobPart]) };
      }
    } catch { /* fin de la partie téléchargée */ }
    return best?.blob ?? null;
  },
};

let queue = Promise.resolve();
onmessage = ({ data: { id, op, args } }) => {
  queue = queue.then(async () => {
    try { postMessage({ id, ok: await jobs[op](args) }); } catch (e) { postMessage({ id, err: reason(e) }); }
  });
};
