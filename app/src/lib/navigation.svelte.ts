import { Historique } from './historique';
import { outilDe, utilise } from './outils';
import { reglages } from './reglages.svelte';

// Où l'on est dans l'app : le module ouvert et, pour chaque module à onglets, la vue montrée.
// Les anciens écrans rangés ailleurs gardent leur nom comme raccourci (recherche rapide, assistant).
// La vue de chaque module est retenue d'un lancement à l'autre : on retrouve Trading sur l'onglet où on
// l'a laissé. L'écran d'ouverture, lui, reste le tableau de bord. Chaque écran vérifie que la vue retenue
// existe encore chez lui, une version suivante pouvant en avoir retiré une.
const CLE = 'copilote.nav.v1';
function vuesRetenues(): Record<string, string> {
  try {
    const lu = JSON.parse(localStorage.getItem(CLE) ?? '{}');
    return Object.fromEntries(Object.entries(lu ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  } catch { return {}; }
}
export const nav = $state<{ module: string; vues: Record<string, string> }>({ module: 'tableau', vues: vuesRetenues() });
const fil = new Historique({ module: nav.module, vue: nav.vues[nav.module] });
$effect.root(() => {
  $effect(() => {
    const vues = JSON.stringify(nav.vues);
    try { localStorage.setItem(CLE, vues); } catch { /* stockage local refusé : la vue vit le temps de la fenêtre */ }
  });
  // Chaque écran ou vue ouverte entre dans le fil des visites, et s'ouvre en haut de page : sans cela, un
  // écran long laissé à mi-hauteur faisait ouvrir le suivant au milieu.
  $effect(() => {
    fil.noter({ module: nav.module, vue: nav.vues[nav.module] });
    if (typeof document !== 'undefined') document.querySelector('.cadre > main')?.scrollTo({ top: 0 });
  });
  if (typeof window === 'undefined') return;
  // Retour et avance : les boutons de côté de la souris et Alt + flèche, comme dans un navigateur.
  window.addEventListener('mouseup', (e) => {
    if (e.button !== 3 && e.button !== 4) return;
    e.preventDefault();
    revenir(e.button === 3 ? -1 : 1);
  });
  window.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    revenir(e.key === 'ArrowLeft' ? -1 : 1);
  });
});

/** Revient à l'écran d'avant (-1) ou refait le pas défait (1). Passe les écrans que le joueur n'utilise plus. */
export function revenir(sens: -1 | 1) {
  for (let lieu = fil.aller(sens); lieu; lieu = fil.aller(sens)) {
    if (!disponible(lieu.module) || (lieu.vue && !disponible(lieu.vue))) continue;
    if (lieu.vue) nav.vues[lieu.module] = lieu.vue;
    nav.module = lieu.module;
    return;
  }
}

const RACCOURCIS: Record<string, [string, string]> = {
  journal: ['session', 'journal'],
  pertes: ['session', 'pertes'],
  historique: ['session', 'historique'],
  traduction: ['parametres', 'traduction'],
  visage: ['parametres', 'visage'],
  telephone: ['parametres', 'telephone'],
  controle: ['parametres', 'controle'],
  bugs: ['parametres', 'bugs'],
  voix: ['parametres', 'voix'],
  fonctions: ['parametres', 'fonctions'],
  versions: ['parametres', 'versions'],
  sauvegarde: ['parametres', 'sauvegarde'],
  souci: ['parametres', 'souci'],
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

/** La vue ouverte d'un module : celle qu'on a laissée si elle existe encore, sinon la première proposée. */
export function vueDe(module: string, choix: { id: string }[], defaut = choix[0]?.id ?? ''): string {
  return choix.find((c) => c.id === nav.vues[module])?.id ?? defaut;
}
