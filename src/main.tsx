import { render } from 'preact';
import './style.css';
import { handleRedirect } from './lib/auth';
import { App } from './ui/App';

handleRedirect();
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
void navigator.storage?.persist?.();
render(<App />, document.getElementById('app')!);
