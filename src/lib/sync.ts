// Documents clé/valeur synchronisés via l'espace privé de l'application dans Drive.
// Chaque entrée porte sa date : en cas de conflit entre appareils, la plus récente gagne.
import { get, set } from 'idb-keyval';
import { listAppFiles, readAppFile, writeAppFile } from './drive';
import { merge, stamp, type Doc } from './merge';
import { Store } from './store';

export type { Doc } from './merge';
export const syncState = new Store<'ok' | 'busy' | 'pending'>('ok');

export class SyncDoc<T extends object> {
  readonly store = new Store<Doc<T>>({});
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saving: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private dirty = false;
  /** Dernier contenu connu de Drive et sa version, pour ne pas le retélécharger. */
  private remote: { version: string; doc: Doc<T> } | null = null;
  constructor(private name: string, private delay: number) {}

  async load() { this.store.set(merge(this.store.get(), (await get(this.name)) ?? {}).doc); }

  put(key: string, value: T) {
    const all = this.store.get();
    this.store.set({ ...all, [key]: { ...value, t: stamp(all[key]?.t) } });
    this.saving ??= setTimeout(() => void this.save(), 200);
    this.dirty = true;
    if (syncState.get() === 'ok') syncState.set('pending');
    this.timer ??= setTimeout(() => void this.sync().catch(() => {}), this.delay);
  }

  /** Enregistre sur l'appareil. */
  save(): Promise<void> {
    clearTimeout(this.saving);
    this.saving = undefined;
    return set(this.name, this.store.get());
  }

  async flush() {
    if (this.saving) await this.save();
    if (this.dirty) await this.sync().catch(() => {});
  }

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
      const files = await listAppFiles(this.name);
      const version = files.map((f) => f.id + f.modifiedTime).join();
      if (this.remote?.version !== version) {
        let doc: Doc<T> = {};
        for (const d of await Promise.all(files.map((f) => readAppFile(f.id)))) doc = merge(doc, d as Doc<T>).doc;
        this.remote = { version, doc };
      }
      const m = merge(this.store.get(), this.remote.doc);
      if (m.aStale) { this.store.set(m.doc); await this.save(); }
      if (m.bStale) {
        const f = await writeAppFile(this.name, files[0]?.id ?? null, m.doc);
        this.remote = files.length > 1 ? null : { version: f.id + f.modifiedTime, doc: m.doc };
      }
      syncState.set(this.dirty ? 'pending' : 'ok');
    } catch (e) {
      this.dirty = true;
      syncState.set('pending');
      throw e;
    }
  }
}
