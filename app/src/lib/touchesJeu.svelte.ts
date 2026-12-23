// Ce que l'app dit d'une action qu'elle ne peut pas envoyer : pourquoi, et sur quoi appuyer en jeu.
import { untrack } from 'svelte';
import { ecran } from '../commandes/etat.svelte';
import { commande } from './commande.svelte';
import { paquetCommandes } from './commandes';
import { etat } from './etat.svelte';
import { toucheDe, type Touche } from './touches';

/** À appeler dans un `$effect` : lit une fois les commandes du joueur (actionmaps.xml, Joystick Gremlin). */
export function suivreTouches() {
  untrack(() => { if (!ecran.brut && !ecran.charge) void ecran.charger(); });
}

/** La commande du joueur pour cette action du jeu ; null si elle n'est posée nulle part ou pas encore lue. */
export function toucheJeu(id: string): Touche | null {
  if (!ecran.brut) return null;
  const fiche = paquetCommandes.actions.find((a) => a.id === id);
  if (!fiche) return null;
  return toucheDe(fiche.carte, id, {
    liaisons: ecran.actuel?.liaisons ?? [], montage: ecran.montage, actions: paquetCommandes.actions,
    solr2: ecran.montage.gremlin || (ecran.brut.materiel.sticksThrustmaster ?? 0) > 0,
  });
}

/** Pourquoi un bouton est grisé. */
export function raisonRefus(): string {
  if (!etat.actionsDisponibles) return 'Le jeu refuse les actions des applications. Dans le jeu : Options › Comms, FOIP, VR & Head Tracking, active « Game Telemetry Actions ».';
  if (!commande.actions.length) return 'La liste des actions du jeu n\'est pas encore arrivée.';
  return 'Le jeu ne laisse pas les applications envoyer cette action.';
}
