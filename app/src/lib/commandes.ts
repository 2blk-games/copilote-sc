// Commandes du jeu : le paquet de données du patch, et les libellés qui s'en servent.
// La lecture des fichiers et le croisement avec les sticks sont dans @copilote/commandes.
import paquetBrut from '../../../donnees/patchs/5.0.0/commandes.json';
import libellesFrApp from '../../../donnees/patchs/5.0.0/libelles_fr_app.json';
import * as c from '@copilote/commandes';
import type { ActionJeu, Liaison, PaquetCommandes } from '@copilote/commandes';

export type { ActionJeu } from '@copilote/commandes';
export const paquetCommandes = paquetBrut as unknown as PaquetCommandes;
c.chargerLibellesApp(libellesFrApp);
export const { estVide, lireEntree, nomAction, libelleFr, depuisId } = c;
export const nomCarte = (id: string) => c.nomCarte(paquetCommandes, id);

/** Cherche par nom (FR ou EN), identifiant, carte ou touche. */
export function chercher(q: string, liaisons: Liaison[] | Map<string, string>, max = 60): ActionJeu[] {
  const l = liaisons instanceof Map ? [...liaisons].map(([k, entree]) => ({ carte: k.split('/')[0], action: k.split('/')[1], entree })) : liaisons;
  return c.chercher(q, paquetCommandes, l, max);
}
