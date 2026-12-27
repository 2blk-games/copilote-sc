// Les réglages de la voix, propres à ce PC, gardés dans le stockage local de la vue web.
import { lireReglages, type ReglagesVoix } from '@copilote/voix';
import { utilise } from './outils';
import { reglages } from './reglages.svelte';
import { reprendreAnciens } from './voix-execution';

const CLE = 'copilote.voix.v1';

function lire(): ReglagesVoix {
  try {
    const garde = localStorage.getItem(CLE);
    if (garde) return lireReglages(JSON.parse(garde));
  } catch {
    // Illisible : on repart des réglages d'origine.
  }
  return reprendreAnciens(reglages);
}

export const voix: ReglagesVoix = $state(lire());

/** Le joueur peut couper toute la voix d'un geste (« Ce que tu utilises ») sans perdre ses réglages. */
export const annoncesActives = () => voix.active && utilise(reglages.outils, 'voix');
export const commandesActives = () => voix.commandes.actives && utilise(reglages.outils, 'voix');

export function enregistrerVoix() {
  localStorage.setItem(CLE, JSON.stringify(voix));
}

window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(voix, lire());
});
