import { Books, Gear, Home } from './icons';
import { go } from './router';

const tabs = [['', 'Accueil', Home], ['bibliotheque', 'Bibliothèque', Books], ['reglages', 'Réglages', Gear]] as const;

export function Nav({ page }: { page: string }) {
  return (
    <nav class="nav" aria-label="Navigation">
      <img src="./icon.svg" alt="" width="44" height="44" />
      {tabs.map(([id, name, Icon]) => (
        <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => (page === id ? scrollTo({ top: 0, behavior: 'smooth' }) : go(`/${id}`))}><span><Icon /></span>{name}</button>
      ))}
    </nav>
  );
}
