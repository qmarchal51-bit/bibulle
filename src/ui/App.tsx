import { useEffect, useState } from 'preact/hooks';
import { accessToken, authError, clientId, known, login, token } from '../lib/auth';
import { rememberAccount, type Folder } from '../lib/drive';
import { bookMeta, files, flushAll, loaded, pref, prefs, refresh, series, start, syncAll } from '../lib/library';
import { autoFill } from '../lib/metadata';
import { useStore } from '../lib/store';
import { FolderPicker } from './FolderPicker';
import { HomePage } from './HomePage';
import { Library } from './Library';
import { Nav } from './Nav';
import { Reader } from './Reader';
import { route } from './router';
import { SeriesPage } from './SeriesPage';
import { Settings } from './Settings';
import { Connect, Setup } from './Setup';
import { toast, Toasts } from './toast';

export function App() {
  const id = useStore(clientId);
  const tok = useStore(token);
  const err = useStore(authError);
  const path = useStore(route);
  const ready = useStore(loaded);
  const list = useStore(files);
  useStore(prefs.store);
  useStore(bookMeta.store);
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    void start();
    // Renouvellement discret si le jeton d'une heure a expiré depuis la dernière visite.
    if (clientId.get() && known() && !accessToken() && !authError.get() && navigator.onLine) login(true);
    const hide = () => { if (document.visibilityState === 'hidden') flushAll(); else if (accessToken()) void syncAll().catch(() => {}); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const folder = pref<Folder | null>('folder', null);

  useEffect(() => {
    if (!ready || !tok) return;
    if (!known()) rememberAccount().catch(() => {});
    syncAll().catch((e) => toast(e.message)).finally(() => setSynced(true));
  }, [ready, !!tok]);

  useEffect(() => {
    if (!ready || !tok || !synced || !folder) return;
    refresh().catch((e) => toast(e.message));
  }, [ready, !!tok, synced, folder?.id]);

  // Attendre un peu : les couvertures et la lecture passent avant la recherche d'informations.
  const reading = path.startsWith('/lire/');
  useEffect(() => {
    if (!list?.length || !synced || reading) return;
    const t = setTimeout(() => { if (series.get().length) void autoFill(); }, 6000);
    return () => clearTimeout(t);
  }, [list, synced, reading]);

  if (!id) return <Setup />;
  if (!ready) return null;
  if (!tok && (!folder || !list)) return <Connect error={err} />;
  if (!folder) return synced ? <FolderPicker /> : <p class="wait">Synchronisation…</p>;

  const [, page, arg] = path.split('/');
  const param = decodeURIComponent(arg ?? '');
  return (
    <>
      {!tok && <button class="banner" onClick={() => login()}>Session Google expirée. <b>Se reconnecter</b></button>}
      {page === 'lire' ? <Reader key={param} id={param} />
        : page === 'serie' ? <SeriesPage key={param} id={param} />
        : page === 'dossier' ? <FolderPicker />
        : page === 'reglages' ? <Settings />
        : page === 'bibliotheque' ? <Library />
        : <HomePage />}
      {['', 'bibliotheque', 'reglages'].includes(page) && <Nav page={page} />}
      <Toasts />
    </>
  );
}
