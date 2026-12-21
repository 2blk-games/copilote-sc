// L'état en direct, partagé par tous les écrans. Rempli au démarrage par `etat_courant`,
// puis à chaque événement « etat-direct » du moteur (au plus 4 fois par seconde).
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { ETAT_VIDE, type EtatDirect } from '@copilote/domaine';

export const etat: EtatDirect = $state(structuredClone(ETAT_VIDE));

function remplacer(nouveau: EtatDirect) {
  Object.assign(etat, nouveau);
}

let demarre = false;
export async function suivreEtat() {
  if (demarre) return;
  demarre = true;
  await listen<EtatDirect>('etat-direct', (e) => remplacer(e.payload));
  remplacer(await invoke<EtatDirect>('etat_courant'));
}

/** Heure courante, rafraîchie chaque seconde (comptes à rebours). Un seul minuteur pour toute l'app. */
export const horloge = $state({ maintenant: Date.now() });
setInterval(() => (horloge.maintenant = Date.now()), 1000);
