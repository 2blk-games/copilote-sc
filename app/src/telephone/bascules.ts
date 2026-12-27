// Les bascules du vaisseau, vues du téléphone : le mot « Verrou » et son cadenas y désignent déjà le
// verrou du panneau, juste à côté. Celui des portes prend donc un nom et un dessin à lui.
import { bascules } from '../lib/bascules';

export const basculesTelephone = (etat: Parameters<typeof bascules>[0]) =>
  bascules(etat).map((b) => (b.id === 'verrou' ? { ...b, nom: 'Verrou portes', icone: 'portes' as const } : b));
