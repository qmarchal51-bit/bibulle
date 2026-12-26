// Documents clé/valeur synchronisés via l'espace privé de l'application dans Drive.
// Chaque entrée porte sa date : en cas de conflit entre appareils, la plus récente gagne.
import { get, set } from 'idb-keyval';
import { readAppFiles, writeAppFile } from './drive';
import { merge, type Doc } from './merge';
import { Store } from './store';

export const syncState = new Store<'ok' | 'busy' | 'pending'>('ok');

export class SyncDoc<T extends object> {
  readonly store = new Store<Doc<T>>({});
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private dirty = false;
  constructor(private name: string, private delay: number) {}

  async load() { this.store.set(merge(this.store.get(), (await get(this.name)) ?? {}).doc); }

  put(key: string, value: T) {
    this.store.set({ ...this.store.get(), [key]: { ...value, t: Date.now() } });
    void set(this.name, this.store.get());
    this.dirty = true;
    syncState.set('pending');
    this.timer ??= setTimeout(() => void this.sync().catch(() => {}), this.delay);
  }

  flush() { if (this.dirty) void this.sync().catch(() => {}); }

  sync(): Promise<void> {
    clearTimeout(this.timer);
    this.timer = undefined;
    // Une synchronisation déjà en cours est suivie d'une nouvelle, pour ne rien oublier.
    if (this.running) return this.running.catch(() => {}).then(() => (this.dirty ? this.sync() : undefined));
    this.running = this.run().finally(() => { this.running = null; });
    return this.running;
  }

  private async run() {
    syncState.set('busy');
    this.dirty = false;
    try {
      const files = await readAppFiles(this.name);
      let remote: Doc<T> = {};
      for (const f of files) remote = merge(remote, f.data as Doc<T>).doc;
      const m = merge(this.store.get(), remote);
      if (m.aStale) { this.store.set(m.doc); await set(this.name, m.doc); }
      if (m.bStale) await writeAppFile(this.name, files[0]?.id ?? null, m.doc);
      syncState.set(this.dirty ? 'pending' : 'ok');
    } catch (e) {
      this.dirty = true;
      syncState.set('pending');
      throw e;
    }
  }
}

export type { Doc } from './merge';
