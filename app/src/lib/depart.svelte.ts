// La préparation du départ, partagée par la voix, le HUD et l'écran Session. L'app lit et coche, elle
// n'actionne rien : pour chaque oubli, elle montre la touche du joueur.
import { soucisDepart, SuiviDepart, verifierDepart, type IdPointDepart } from '@copilote/domaine';
import { phraseDepart } from '@copilote/voix';
import raccourcis from '../../../donnees/patchs/5.0.0/raccourcis.json';
import { ecran } from '../commandes/etat.svelte';
import { etat, horloge } from './etat.svelte';
import { reglages } from './reglages.svelte';
import { toucheJeu } from './touchesJeu.svelte';

/** `prepare` : aux commandes d'un vaisseau posé, en train de partir. `demarre` : et moteurs allumés depuis assez longtemps. */
export const depart = $state({ prepare: false, demarre: false });

/** À appeler une fois par fenêtre qui s'en sert, dans un `$effect.root` ou un composant. */
export function suivreDepart() {
  const suivi = new SuiviDepart();
  $effect(() => { Object.assign(depart, suivi.relever(etat, horloge.maintenant)); });
}

export const pointsDepart = () => verifierDepart(etat, reglages.depart);

/** Au format du veilleur de la voix. */
export function annonceDepart() {
  const soucis = depart.demarre ? soucisDepart(pointsDepart()) : [];
  return { id: 'depart', vrai: soucis.length > 0, phrase: phraseDepart(soucis) };
}

const ACTIONS: Partial<Record<IdPointDepart, string[]>> = {
  energie: [raccourcis.commandes.pret, raccourcis.energie.tout],
  moteurs: [raccourcis.energie.groupes.moteurs.bascule, raccourcis.commandes.pret],
  boucliers: [raccourcis.energie.groupes.boucliers.bascule],
  portes: [raccourcis.commandes.portes.fermer, raccourcis.commandes.portes.basculer],
};
/** La commande du joueur qui règle ce point ; null si le jeu n'en a pas ou si elle n'est posée nulle part. */
export function toucheDepart(id: IdPointDepart) {
  for (const a of ACTIONS[id] ?? []) { const t = toucheJeu(a); if (t) return t; }
  return null;
}
/** Les commandes du joueur sont lues, et aucune ne règle ce point. */
export const sansTouche = (id: IdPointDepart) => !!ecran.brut && !!ACTIONS[id] && !toucheDepart(id);
