// Les noms des lieux tels que le jeu de ce PC les affiche. Une traduction installée les change
// (« Nyx Gateway » devient « Porte de Nyx ») : sans elle, l'app ne reconnaît ni la position ni la
// destination annoncées, et donne à chercher un nom que la carte du jeu ne montre pas.
import type { Atlas } from '@copilote/carte';
import { api } from './api';

/** Pose sur la carte les noms de la traduction installée. Rend vrai si un nom a changé. */
export async function appliquerNoms(atlas: Atlas): Promise<boolean> {
  const textes = await api.nomsDuJeu(atlas.clesDesNoms()).catch(() => ({}));
  const avant = [...atlas.objets.values()].map((o) => o.nom_jeu);
  atlas.nommer(textes);
  return [...atlas.objets.values()].some((o, i) => o.nom_jeu !== avant[i]);
}
