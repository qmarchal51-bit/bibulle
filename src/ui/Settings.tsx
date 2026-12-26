import { useState } from 'preact/hooks';
import { logout, redirectUri } from '../lib/auth';
import type { Folder } from '../lib/drive';
import { files, pref, prefs, syncAll } from '../lib/library';
import { autoFill, autoState } from '../lib/metadata';
import { useStore } from '../lib/store';
import { syncState } from '../lib/sync';
import { Back } from './icons';
import { back, go } from './router';

function Key({ k, name, help }: { k: string; name: string; help: any }) {
  const [v, set] = useState(pref(k, ''));
  const saved = pref(k, '') === v.trim();
  return (
    <form onSubmit={(e) => { e.preventDefault(); prefs.put(k, { value: v.trim() }); }}>
      <label>{name}<input value={v} onInput={(e) => set(e.currentTarget.value)} autocomplete="off" spellcheck={false} /></label>
      {!saved && <button class="primary">Enregistrer</button>}
      <p class="hint">{help}</p>
    </form>
  );
}

export function Settings() {
  useStore(prefs.store);
  const st = useStore(syncState);
  const auto = useStore(autoState);
  const n = useStore(files)?.length ?? 0;
  const on = pref('autoMeta', true);
  const [err, setErr] = useState('');
  return (
    <>
      <header class="bar"><button aria-label="Retour" onClick={() => back()}><Back /></button><h1>Réglages</h1></header>
      <main class="settings">
        <section>
          <h2>Bibliothèque</h2>
          <p>Dossier « {pref<Folder | null>('folder', null)?.name} », {n} livres.</p>
          <button onClick={() => go('/dossier')}>Changer de dossier</button>
        </section>
        <section>
          <h2>Synchronisation</h2>
          <p>{st === 'ok' ? 'Tout est à jour.' : st === 'busy' ? 'En cours…' : 'Des changements attendent d’être envoyés.'}</p>
          <button onClick={() => { setErr(''); syncAll().catch((e) => setErr(e.message)); }}>Synchroniser maintenant</button>
          {err && <p class="error" role="alert">{err}</p>}
        </section>
        <section>
          <h2>Informations sur les séries</h2>
          <label class="check"><input type="checkbox" checked={on} onChange={(e) => { prefs.put('autoMeta', { value: e.currentTarget.checked }); void autoFill(); }} />Compléter automatiquement</label>
          <p class="hint">Les titres de vos séries sont envoyés à AniList, Google Books et ComicVine pour la recherche. {auto && `En cours : ${auto}.`}</p>
          <Key k="comicVineKey" name="Clé ComicVine (comics)" help={<>Gratuite sur <a href="https://comicvine.gamespot.com/api/" target="_blank" rel="noreferrer">comicvine.gamespot.com/api</a>.</>} />
          <Key k="googleBooksKey" name="Clé Google Books" help={`Facultative, utile si Google Books répond « Trop de requêtes ». À limiter à l’API Books et au site ${redirectUri()}.`} />
        </section>
        <section><h2>Compte</h2><button onClick={() => { logout(); go('/', true); }}>Se déconnecter</button></section>
      </main>
    </>
  );
}
