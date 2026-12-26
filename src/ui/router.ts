import { Store } from '../lib/store';

const read = () => location.hash.replace(/^#/, '') || '/';
export const route = new Store(read());
let depth = 0;
export const readRoute = () => route.set(read());
addEventListener('hashchange', readRoute);

export function go(path: string, replace = false) {
  if (replace) { history.replaceState(null, '', `#${path}`); route.set(path); } else { depth++; location.hash = path; }
}
/** Retour à l'écran précédent de l'application, ou à un écran de repli. */
export function back(fallback = '/') {
  if (depth > 0) { depth--; history.back(); } else go(fallback, true);
}
