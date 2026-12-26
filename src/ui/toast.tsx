import { Store, useStore } from '../lib/store';

interface Toast { text: string; action?: string; run?: () => void }
const current = new Store<Toast | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

export function toast(text: string, action?: string, run?: () => void) {
  clearTimeout(timer);
  current.set({ text, action, run });
  timer = setTimeout(() => current.set(null), 6000);
}

export function Toasts() {
  const t = useStore(current);
  return (
    <div class="toasts" role="status">
      {t && <div class="toast"><span>{t.text}</span><button onClick={() => { current.set(null); t.run?.(); }}>{t.action ?? 'Fermer'}</button></div>}
    </div>
  );
}
