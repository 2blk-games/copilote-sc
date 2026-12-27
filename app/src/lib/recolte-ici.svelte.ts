// Au volant d'un ROC : les gemmes de l'astre où l'on est, pour le téléphone. Gisements, prix et noms des astres ne
// se chargent qu'à ce moment-là.
import { evaluerAstres, gemmesAuSol, type PaquetGisements } from '@copilote/minage';
import { etat } from './etat.svelte';
import { chargerLieux, ficheAstre } from './lieux.svelte';
import { chargerMarche, reglagesTrading as r, trading } from './marche.svelte';
import { acheteursSol, astreIci, prixSol, recolteIci, type RecolteIci } from './recolte-sol';

let paquet = $state.raw<PaquetGisements | null>(null);
let demande = false;

/** À appeler dans un effet : charge une fois ce qu'il faut, quand le joueur monte dans un véhicule de minage. */
export function preparerRecolte() {
  if (demande || !etat.vehiculeSol?.minage) return;
  demande = true;
  void chargerLieux();
  void import('../../../donnees/patchs/5.0.0/gisements.json').then((g) => (paquet = g.default as unknown as PaquetGisements));
  if (!trading.donnees) void chargerMarche();
}

export function maRecolte(): RecolteIci | null {
  if (!paquet || !etat.vehiculeSol?.minage) return null;
  const acheteurs = acheteursSol(paquet, trading.donnees, { zone: r.zone, gate: r.gate }, trading.top);
  // Où l'on est compte plus que les zones de vente réglées : un ROC à Pyro doit voir Pyro.
  const astres = evaluerAstres(paquet, 'roc', prixSol(acheteurs), ['stanton', 'pyro']);
  const titre = (a: (typeof astres)[number]) => ficheAstre(a.zone.fiche ?? '')?.nom ?? a.zone.fiche ?? a.zone.id;
  const ici = astreIci(astres, etat.lieu?.chemin ?? [], titre);
  const noms = new Map(gemmesAuSol(paquet, 'roc').map((g) => [g.id, g.nom]));
  return recolteIci(ici, ici ? titre(ici) : '', (id) => noms.get(id) ?? id, acheteurs);
}
