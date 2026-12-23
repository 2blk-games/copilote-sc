// Où l'on est dans l'app : le module ouvert et, pour chaque module à onglets, la vue montrée.
// Les anciens écrans rangés ailleurs gardent leur nom comme raccourci (recherche rapide, assistant).
export const nav = $state<{ module: string; vues: Record<string, string> }>({ module: 'tableau', vues: {} });

const RACCOURCIS: Record<string, [string, string]> = {
  journal: ['session', 'journal'],
  traduction: ['parametres', 'traduction'],
  visage: ['parametres', 'visage'],
  livraisons: ['trading', 'livraisons'],
};

/** Ouvre un module, sur une de ses vues si elle est donnée. */
export function aller(module: string, vue?: string) {
  const [m, v] = RACCOURCIS[module] ?? [module, vue];
  if (v) nav.vues[m] = v;
  nav.module = m;
}
