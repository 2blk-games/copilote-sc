// Recherche dans une liste de choix : on tape un bout de nom, la liste se resserre.
import type { ChoixListe } from './types';

/** À partir de ce nombre de choix, une liste déroulante montre un champ de recherche. */
export const SEUIL_RECHERCHE = 8;

/** Minuscules, sans accents ni ponctuation : « Hermès » et « hermes » se valent. */
const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Les choix qui contiennent tous les mots tapés, dans n'importe quel ordre.
 * Ceux dont un mot commence par chaque mot tapé passent devant ; sinon l'ordre de la liste est gardé.
 */
export function filtrerChoix<T extends ChoixListe>(choix: readonly T[], texte: string): T[] {
  const mots = normal(texte).split(' ').filter(Boolean);
  if (!mots.length) return [...choix];
  const devant: T[] = [], ensuite: T[] = [];
  for (const c of choix) {
    const nom = ` ${normal(`${c.nom} ${c.detail ?? ''}`)}`;
    if (mots.every((m) => nom.includes(` ${m}`))) devant.push(c);
    else if (mots.every((m) => nom.includes(m))) ensuite.push(c);
  }
  return [...devant, ...ensuite];
}
