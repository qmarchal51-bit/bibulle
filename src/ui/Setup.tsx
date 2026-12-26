import { useState } from 'preact/hooks';
import { login, redirectUri, setClientId } from '../lib/auth';

const Copy = ({ text }: { text: string }) => {
  const [done, set] = useState(false);
  return (
    <button class="copy" onClick={() => navigator.clipboard.writeText(text).then(() => set(true))}>
      <code>{text}</code><span>{done ? 'Copié' : 'Copier'}</span>
    </button>
  );
};
const A = ({ to, children }: any) => <a href={`https://console.cloud.google.com/${to}`} target="_blank" rel="noreferrer">{children}</a>;

export function Setup() {
  const [v, set] = useState('');
  const ok = /^[\w-]+\.apps\.googleusercontent\.com$/.test(v.trim());
  return (
    <main class="setup">
      <img src="./icon.svg" alt="" width="72" />
      <h1>Relier Bibulle à votre Drive</h1>
      <p>Google demande que chaque application ait son propre identifiant. C’est gratuit et à faire une seule fois, de préférence sur un ordinateur.</p>
      <ol>
        <li><A to="projectcreate">Créez un projet</A> nommé « Bibulle ».</li>
        <li><A to="apis/library/drive.googleapis.com">Activez l’API Google Drive</A>.</li>
        <li><A to="auth/overview">Configurez l’écran de connexion</A> : type d’audience « Externe », puis, dans « Audience », publiez l’application. En mode « Test », Google vous redemanderait votre accord chaque semaine.</li>
        <li><A to="auth/clients/create">Créez un client</A> de type « Application Web ». Dans « URI de redirection autorisés », collez exactement :<Copy text={redirectUri()} /></li>
        <li>Collez ici l’ID client obtenu :
          <form onSubmit={(e) => { e.preventDefault(); if (ok) setClientId(v.trim()); }}>
            <input value={v} onInput={(e) => set(e.currentTarget.value)} placeholder="….apps.googleusercontent.com" aria-label="ID client" autocomplete="off" spellcheck={false} />
            <button class="primary" disabled={!ok}>Continuer</button>
          </form>
          {v && !ok && <p class="hint">L’ID client se termine par « .apps.googleusercontent.com ».</p>}
        </li>
      </ol>
    </main>
  );
}

export function Connect({ error }: { error: string }) {
  return (
    <main class="setup center">
      <img src="./icon.svg" alt="" width="112" />
      <h1>Bibulle</h1>
      <p>Vos BD, mangas, comics et PDF, directement depuis Google Drive.</p>
      {error && <p class="error" role="alert">{error}</p>}
      <button class="primary" onClick={() => login()}>Se connecter avec Google</button>
      <p class="hint">Vos livres sont lus sans jamais être modifiés. Google affichera « application non validée » : c’est la vôtre, touchez « Paramètres avancés » pour continuer.</p>
      <button class="link" onClick={() => setClientId('')}>Changer d’ID client</button>
    </main>
  );
}
