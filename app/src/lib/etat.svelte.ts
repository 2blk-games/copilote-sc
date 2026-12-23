// L'état en direct, partagé par tous les écrans. Rempli au démarrage par `etat_courant`,
// puis à chaque événement « etat-direct » du moteur (au plus 4 fois par seconde).
import { ecouter, invoke } from './pont';
import { ETAT_VIDE, type EtatDirect } from '@copilote/domaine';

export const etat: EtatDirect = $state(structuredClone(ETAT_VIDE));

/** Le téléphone l'appelle à chaque état reçu du PC ; dans l'app, c'est `suivreEtat`. */
export function remplacer(nouveau: EtatDirect) {
  Object.assign(etat, nouveau);
}

let demarre = false;
export async function suivreEtat() {
  if (demarre) return;
  demarre = true;
  await ecouter<EtatDirect>('etat-direct', remplacer);
  remplacer(await invoke<EtatDirect>('etat_courant'));
}

/** Heure courante, rafraîchie chaque seconde (comptes à rebours). Un seul minuteur pour toute l'app. */
export const horloge = $state({ maintenant: Date.now() });
setInterval(() => (horloge.maintenant = Date.now()), 1000);
