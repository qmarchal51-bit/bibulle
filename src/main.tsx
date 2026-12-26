import { render } from 'preact';
import '@fontsource-variable/bricolage-grotesque';
import './style.css';
import { handleRedirect } from './lib/auth';
import { applyTheme } from './lib/theme';
import { App } from './ui/App';
import { readRoute } from './ui/router';

applyTheme();
handleRedirect();
readRoute(); // l'adresse contenait peut-être la réponse de Google
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
void navigator.storage?.persist?.();
render(<App />, document.getElementById('app')!);
