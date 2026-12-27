// Les réglages de la voix, propres à ce PC, gardés dans le stockage local de la vue web.
import { lireReglages, type ReglagesVoix } from '@copilote/voix';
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

export function enregistrerVoix() {
  localStorage.setItem(CLE, JSON.stringify(voix));
}

window.addEventListener('storage', (e) => {
  if (e.key === CLE) Object.assign(voix, lire());
});
