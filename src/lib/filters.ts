/** Filtres de la bibliothèque : propres à chaque appareil, donc non synchronisés. */
import { Store } from './store';
export interface Filters { kind: string; state: string; sort: string }
const base: Filters = { kind: '', state: '', sort: 'nom' };
const load = (): Filters => { try { return { ...base, ...JSON.parse(localStorage.getItem('filtres') ?? '{}') }; } catch { return base; } };
export const filters = new Store<Filters>(load());
export function setFilters(p: Partial<Filters>) {
  filters.set({ ...filters.get(), ...p });
  localStorage.setItem('filtres', JSON.stringify(filters.get()));
}
