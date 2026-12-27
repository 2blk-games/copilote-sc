// Écran à montrer selon ce que fait le joueur. Fonction pure : l'app l'appelle à chaque état
// et ne change d'onglet que quand la réponse change (un choix à la main tient jusque-là).
import type { EtatDirect } from './etat';

export type EcranAuto = 'minage' | 'vol' | 'trading' | 'pied';

/** Une cargaison achetée compte pendant ce temps pour passer en Trading. */
export const FENETRE_COMMERCE_MS = 20 * 60 * 1000;

type Vu = Pick<EtatDirect, 'contexte' | 'operateur' | 'menuOuvert' | 'alarmes' | 'commerce'> & Partial<Pick<EtatDirect, 'vehiculeSol'>>;

/** Pourquoi l'écran s'ouvre tout seul : affiché à côté des onglets. */
export function raisonEcranAuto(e: Vu, maintenant: number): string | null {
  switch (ecranAuto(e, maintenant)) {
    case 'minage': return e.operateur === 'minage' || !e.vehiculeSol?.nom ? 'mode minage activé' : `au volant, ${e.vehiculeSol.nom}`;
    case 'trading': return `${Math.round(e.commerce?.scuABord ?? 0)} SCU de marchandise à bord`;
    case 'pied': return e.contexte === 'eva' ? 'sortie dans l\'espace' : 'à pied';
    case 'vol':
      if (e.alarmes?.misl === 'majeur') return 'missile en approche';
      if (e.operateur === 'combat' || e.operateur === 'missiles') return 'mode combat';
      return e.vehiculeSol?.nom ? `au volant, ${e.vehiculeSol.nom}` : 'aux commandes';
    default: return null;
  }
}

export function ecranAuto(e: Vu, maintenant: number): EcranAuto | null {
  if (e.menuOuvert || !e.contexte) return null;
  const auxCommandes = e.contexte === 'pilote' || e.contexte === 'tourelle' || e.contexte === 'equipage' || !!e.vehiculeSol?.conduite;
  if (auxCommandes && (e.operateur === 'minage' || e.vehiculeSol?.minage)) return 'minage';
  if (auxCommandes && (e.operateur === 'combat' || e.operateur === 'missiles' || e.alarmes?.misl === 'majeur')) return 'vol';
  if (
    e.contexte === 'pilote' &&
    e.commerce &&
    e.commerce.scuABord > 0 &&
    e.commerce.dernier === 'achat' &&
    maintenant - e.commerce.dernierLe < FENETRE_COMMERCE_MS
  )
    return 'trading';
  if (e.contexte === 'pied' || e.contexte === 'eva') return 'pied';
  if (auxCommandes) return 'vol';
  return null;
}
