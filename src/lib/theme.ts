import { Store } from './store';

export type Theme = 'auto' | 'clair' | 'sombre';
export const theme = new Store<Theme>((localStorage.getItem('theme') as Theme) || 'auto');
const light = matchMedia('(prefers-color-scheme: light)');

export function applyTheme() {
  const t = theme.get();
  const mode = t === 'auto' ? (light.matches ? 'clair' : 'sombre') : t;
  document.documentElement.dataset.theme = mode;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'clair' ? '#eef1f7' : '#11131d');
}
light.addEventListener('change', applyTheme);
export function setTheme(t: Theme) { localStorage.setItem('theme', t); theme.set(t); applyTheme(); }
