import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { Close } from './icons';

/** Panneau modal : en bas de l'écran sur téléphone, centré sur tablette. Le bouton Retour d'Android le ferme. */
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current!.showModal(); }, []);
  return (
    <dialog class="sheet" ref={ref} aria-label={title} onClose={close} onClick={(e) => { if (e.target === ref.current) ref.current!.close(); }}>
      <div class="sheet-in">
        <header><h2>{title}</h2><button class="icon" aria-label="Fermer" onClick={() => ref.current!.close()}><Close /></button></header>
        {children}
      </div>
    </dialog>
  );
}
