import { files, refresh, scanning } from '../lib/library';
import { useStore } from '../lib/store';
import { Refresh } from './icons';
import { toast } from './toast';

export function RefreshButton() {
  const busy = useStore(scanning) != null;
  const run = async () => {
    const before = new Set(files.get()?.map((f) => f.id));
    try {
      await refresh();
      const added = files.get()?.filter((f) => !before.has(f.id)).length ?? 0;
      toast(added ? `${added} ${added > 1 ? 'nouveaux livres' : 'nouveau livre'}` : 'Bibliothèque à jour');
    } catch (e: any) { toast(e.message); }
  };
  return <button class={`icon ${busy ? 'spin' : ''}`} aria-label="Actualiser" disabled={busy} onClick={run}><Refresh /></button>;
}
