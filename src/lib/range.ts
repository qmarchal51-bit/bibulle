/** Lecture aléatoire d'un fichier distant, par blocs mis en cache en mémoire. */
export type Fetcher = (start: number, end: number) => Promise<Response>;

export class RangeSource {
  private blocks = new Map<number, Promise<Uint8Array>>();
  private whole: Uint8Array | null = null;
  constructor(readonly size: number, private fetcher: Fetcher, private block = 256 * 1024, private maxBlocks = 192) {}

  async read(offset: number, length: number): Promise<Uint8Array> {
    const end = Math.min(this.size, offset + length);
    if (end <= offset) return new Uint8Array();
    const first = Math.floor(offset / this.block);
    const last = Math.floor((end - 1) / this.block);
    if (!this.whole) {
      for (let i = first; i <= last; i++) {
        if (this.blocks.has(i)) continue;
        let j = i;
        while (j < last && !this.blocks.has(j + 1)) j++;
        this.load(i, j);
        i = j;
      }
    }
    const wanted = [];
    for (let i = first; i <= last; i++) {
      const p = this.blocks.get(i);
      if (p) { this.blocks.delete(i); this.blocks.set(i, p); wanted.push(p); } // le plus récent en dernier
    }
    const parts = await Promise.all(wanted);
    if (this.whole) return this.whole.slice(offset, end);
    const out = new Uint8Array(end - offset);
    parts.forEach((b, k) => {
      const base = (first + k) * this.block;
      const from = Math.max(offset, base);
      const to = Math.min(end, base + b.length);
      out.set(b.subarray(from - base, to - base), from - offset);
    });
    for (const k of this.blocks.keys()) {
      if (this.blocks.size <= this.maxBlocks) break;
      this.blocks.delete(k);
    }
    return out;
  }

  private load(i: number, j: number) {
    const start = i * this.block;
    const end = Math.min(this.size, (j + 1) * this.block);
    const data = this.fetcher(start, end).then(async (r) => {
      const b = new Uint8Array(await r.arrayBuffer());
      if (r.status === 200 && b.length === this.size) { this.whole = b; return b.subarray(start, end); }
      if (b.length !== end - start) throw new Error('Réponse incomplète de Google Drive. Actualisez la bibliothèque.');
      return b;
    });
    for (let k = i; k <= j; k++) {
      const p = data.then((b) => b.slice((k - i) * this.block, (k - i + 1) * this.block));
      this.blocks.set(k, p);
      p.catch(() => { if (this.blocks.get(k) === p) this.blocks.delete(k); });
    }
  }
}
