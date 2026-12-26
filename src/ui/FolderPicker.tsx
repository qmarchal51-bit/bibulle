import { useEffect, useState } from 'preact/hooks';
import { listFolders, type Folder } from '../lib/drive';
import { chooseFolder, pref, refresh } from '../lib/library';
import { Back, FolderIcon } from './icons';
import { go } from './router';
import { toast } from './toast';

export function FolderPicker() {
  const [trail, setTrail] = useState<Folder[]>([{ id: 'root', name: 'Mon Drive' }]);
  const [list, setList] = useState<Folder[] | null>(null);
  const [err, setErr] = useState('');
  const here = trail[trail.length - 1];
  const existing = !!pref('folder', null);
  useEffect(() => {
    let live = true;
    setList(null); setErr('');
    listFolders(here.id).then((l) => live && setList(l), (e) => live && setErr(e.message));
    return () => { live = false; };
  }, [here.id]);
  return (
    <>
      <header class="bar">
        {(trail.length > 1 || existing) && <button class="icon" aria-label="Retour" onClick={() => (trail.length > 1 ? setTrail(trail.slice(0, -1)) : go('/reglages', true))}><Back /></button>}
        <h1>{here.name}</h1>
      </header>
      <main class="picker">
        <p>Ouvrez le dossier qui contient vos livres, puis choisissez-le. Ses sous-dossiers sont inclus.</p>
        {err && <p class="error" role="alert">{err}</p>}
        {!list && !err && <ul>{[1, 2, 3, 4].map((i) => <li key={i} class="shimmer line" />)}</ul>}
        {list?.length === 0 && <p class="hint">Pas de sous-dossier ici.</p>}
        <ul>{list?.map((f) => <li key={f.id}><button onClick={() => setTrail([...trail, f])}><FolderIcon />{f.name}</button></li>)}</ul>
      </main>
      <footer class="action"><button class="primary" onClick={() => void chooseFolder(here).then(() => { go('/', true); return refresh(); }).catch((e) => toast(e.message))}>Choisir « {here.name} »</button></footer>
    </>
  );
}
