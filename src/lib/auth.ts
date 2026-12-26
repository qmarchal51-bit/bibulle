// Connexion Google par redirection, sans serveur ni script tiers.
// Le jeton obtenu dure une heure ; il est renouvelé par une redirection silencieuse.
import { Store } from './store';

const SCOPES = 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.appdata';
const K = { id: 'clientId', tok: 'token', state: 'oauthState', email: 'email' };

interface Token { value: string; exp: number }
const load = (): Token | null => {
  try {
    const t = JSON.parse(localStorage.getItem(K.tok) ?? 'null');
    return t && t.exp > Date.now() + 60_000 ? t : null;
  } catch { return null; }
};

export const clientId = new Store<string>(localStorage.getItem(K.id) ?? import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '');
export const token = new Store<Token | null>(load());
export const authError = new Store<string>('');
/** Vrai si l'utilisateur s'est déjà connecté sur cet appareil. */
export const known = () => !!localStorage.getItem(K.email);

export const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

export function setClientId(id: string) { localStorage.setItem(K.id, id); clientId.set(id); }
export function setEmail(email: string) { localStorage.setItem(K.email, email); }

export function accessToken(): string | null {
  const t = token.get();
  if (t && t.exp > Date.now()) return t.value;
  if (t) dropToken();
  return null;
}
export function dropToken() { localStorage.removeItem(K.tok); token.set(null); }

export function login(silent = false) {
  const state = crypto.randomUUID();
  sessionStorage.setItem(K.state, JSON.stringify({ state, hash: location.hash, silent }));
  const p = new URLSearchParams({
    client_id: clientId.get(), redirect_uri: redirectUri(), response_type: 'token',
    scope: SCOPES, state, include_granted_scopes: 'true',
  });
  const email = localStorage.getItem(K.email);
  if (email) p.set('login_hint', email);
  if (silent) p.set('prompt', 'none');
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${p}`);
}

/** À appeler au démarrage, avant le routage : lit la réponse de Google dans l'URL. */
export function handleRedirect(): void {
  const p = new URLSearchParams(location.hash.slice(1));
  if (!p.has('state') || (!p.has('access_token') && !p.has('error'))) return;
  let saved: { state: string; hash: string; silent: boolean } | null = null;
  try { saved = JSON.parse(sessionStorage.getItem(K.state) ?? 'null'); } catch { /* ignoré */ }
  sessionStorage.removeItem(K.state);
  history.replaceState(null, '', location.pathname + (saved?.hash || '#/'));
  if (!saved || saved.state !== p.get('state')) { authError.set('Réponse de connexion inattendue. Réessayez.'); return; }
  if (p.has('error')) {
    if (!saved.silent) authError.set(p.get('error') === 'access_denied' ? 'Accès refusé côté Google.' : `Google a répondu : ${p.get('error')}`);
    else authError.set('Votre session Google a expiré. Reconnectez-vous.');
    return;
  }
  if (!SCOPES.split(' ').every((s) => (p.get('scope') ?? '').split(' ').includes(s))) {
    authError.set('Cochez toutes les autorisations demandées par Google : la lecture de Drive et l’espace de données de l’application.');
    return;
  }
  const t = { value: p.get('access_token')!, exp: Date.now() + Number(p.get('expires_in') ?? 3600) * 1000 };
  localStorage.setItem(K.tok, JSON.stringify(t));
  token.set(t);
}

const RETRY = 'dernierRenouvellement';
/** Renouvelle la session sans rien demander ; au plus une fois toutes les 5 minutes, pour ne jamais boucler. */
export function renew(): boolean {
  if (!clientId.get() || !known() || authError.get() || !navigator.onLine) return false;
  if (Date.now() - Number(sessionStorage.getItem(RETRY) ?? 0) < 5 * 60_000) return false;
  sessionStorage.setItem(RETRY, String(Date.now()));
  login(true);
  return true;
}

export function logout() { localStorage.removeItem(K.email); localStorage.removeItem(K.tok); }
