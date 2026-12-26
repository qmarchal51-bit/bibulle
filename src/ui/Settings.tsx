import { useState } from 'preact/hooks';
import { logout, redirectUri } from '../lib/auth';
import type { Folder } from '../lib/drive';
import { files, forgetAll, pref, prefs, syncAll } from '../lib/library';
import { autoFill, autoState } from '../lib/metadata';
import { useStore } from '../lib/store';
import { syncState } from '../lib/sync';
import { setTheme, theme } from '../lib/theme';
import { go } from './router';
import { toast } from './toast';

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
  const look = useStore(theme);
  const st = useStore(syncState);
  const auto = useStore(autoState);
  const n = useStore(files)?.length ?? 0;
  const on = pref('autoMeta', true);
  const [err, setErr] = useState('');
  const leave = async () => {
    try { await syncAll(); } catch {
      if (!confirm('Vos dernières modifications n’ont pas pu être envoyées dans Drive et seront perdues. Se déconnecter quand même ?')) return;
    }
    await forgetAll();
    logout();
    location.replace('./');
  };
  return (
    <>
      <header class="top"><h1>Réglages</h1></header>
      <main class="settings">
        <section>
          <h2>Apparence</h2>
          <div class="segment" role="group" aria-label="Thème">
            {([['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']] as const).map(([k, v]) => <button key={k} aria-pressed={look === k} onClick={() => setTheme(k)}>{v}</button>)}
          </div>
        </section>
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
          <p class="hint">Les titres de vos séries sont envoyés à AniList, Google Books, Open Library et, avec une clé, ComicVine. {auto && `En cours : ${auto}.`}</p>
          <Key k="comicVineKey" name="Clé ComicVine (comics)" help={<>Gratuite sur <a href="https://comicvine.gamespot.com/api/" target="_blank" rel="noreferrer">comicvine.gamespot.com/api</a>.</>} />
          <Key k="googleBooksKey" name="Clé Google Books" help={`Facultative, utile si Google Books répond « Trop de requêtes ». À limiter à l’API Books et au site ${redirectUri()}.`} />
        </section>
        <section><h2>Aide</h2><button onClick={() => { localStorage.removeItem('aideVue'); toast('L’aide aux gestes s’affichera au prochain livre'); }}>Revoir les gestes de lecture</button></section>
        <section><h2>Compte</h2><p class="hint">La déconnexion efface les données de cet appareil. Votre progression reste dans votre Drive.</p><button onClick={leave}>Se déconnecter</button></section>
      </main>
    </>
  );
}
