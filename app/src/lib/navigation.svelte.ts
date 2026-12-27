import { outilDe, utilise } from './outils';
import { reglages } from './reglages.svelte';

// Où l'on est dans l'app : le module ouvert et, pour chaque module à onglets, la vue montrée.
// Les anciens écrans rangés ailleurs gardent leur nom comme raccourci (recherche rapide, assistant).
export const nav = $state<{ module: string; vues: Record<string, string> }>({ module: 'tableau', vues: {} });

const RACCOURCIS: Record<string, [string, string]> = {
  journal: ['session', 'journal'],
  traduction: ['parametres', 'traduction'],
  visage: ['parametres', 'visage'],
  telephone: ['parametres', 'telephone'],
  controle: ['parametres', 'controle'],
  voix: ['parametres', 'voix'],
  livraisons: ['trading', 'livraisons'],
};

/** L'écran ou la vue est-il utile à ce joueur ? */
export const disponible = (ecran: string) => utilise(reglages.outils, outilDe(ecran));

/** Ouvre un module, sur une de ses vues si elle est donnée. Sans effet si le joueur n'utilise pas ce qu'il règle. */
export function aller(module: string, vue?: string) {
  const [m, v] = RACCOURCIS[module] ?? [module, vue];
  if (!disponible(m) || (v && !disponible(v))) return;
  if (v) nav.vues[m] = v;
  nav.module = m;
}
