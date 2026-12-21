// Écran à montrer selon ce que fait le joueur. Fonction pure : l'app l'appelle à chaque état
// et ne change d'onglet que quand la réponse change (un choix à la main tient jusque-là).
import type { EtatDirect } from './etat';

export type EcranAuto = 'minage' | 'vol' | 'trading' | 'pied';

/** Une cargaison achetée compte pendant ce temps pour passer en Trading. */
export const FENETRE_COMMERCE_MS = 20 * 60 * 1000;

/** Pourquoi l'écran s'ouvre tout seul : affiché à côté des onglets. */
export function raisonEcranAuto(e: Pick<EtatDirect, 'contexte' | 'operateur' | 'menuOuvert' | 'alarmes' | 'commerce'>, maintenant: number): string | null {
  switch (ecranAuto(e, maintenant)) {
    case 'minage': return 'mode minage activé';
    case 'trading': return `${Math.round(e.commerce?.scuABord ?? 0)} SCU de marchandise à bord`;
    case 'pied': return e.contexte === 'eva' ? 'sortie dans l\'espace' : 'à pied';
    case 'vol':
      if (e.alarmes?.misl === 'majeur') return 'missile en approche';
      if (e.operateur === 'combat' || e.operateur === 'missiles') return 'mode combat';
      return 'aux commandes';
    default: return null;
  }
}

export function ecranAuto(e: Pick<EtatDirect, 'contexte' | 'operateur' | 'menuOuvert' | 'alarmes' | 'commerce'>, maintenant: number): EcranAuto | null {
  if (e.menuOuvert || !e.contexte) return null;
  const auxCommandes = e.contexte === 'pilote' || e.contexte === 'tourelle' || e.contexte === 'equipage';
  if (auxCommandes && e.operateur === 'minage') return 'minage';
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
