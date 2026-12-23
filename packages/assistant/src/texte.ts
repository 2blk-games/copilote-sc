// Comparaison de textes pour la recherche : sans accents, sans ponctuation, tolérante aux fautes.

/** « Béryl (brut) » → « beryl brut ». */
export const aplatir = (s: string | null | undefined): string =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const mots = (s: string | null | undefined): string[] => {
  const a = aplatir(s);
  return a ? a.split(' ') : [];
};

/** Distance d'édition, abandonnée dès qu'elle dépasse `max` (renvoie alors max + 1). */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ligne.push(v);
      if (v < mini) mini = v;
    }
    if (mini > max) return max + 1;
    avant = ligne;
  }
  return avant[b.length];
}

/** Fautes de frappe admises pour un mot de cette longueur. */
export const fautesAdmises = (mot: string): number => (mot.length >= 8 ? 2 : mot.length >= 5 ? 1 : 0);

/**
 * Note d'un mot cherché contre un mot d'un nom : 1 identique, 0,8 début du mot, 0,5 à une faute près, 0 sinon.
 */
export function noteMot(cherche: string, mot: string): number {
  if (cherche === mot) return 1;
  if (cherche.length >= 2 && mot.startsWith(cherche)) return 0.8;
  const admis = fautesAdmises(cherche);
  if (admis && distance(cherche, mot, admis) <= admis) return 0.5;
  // Faute dans le début d'un mot plus long (« ouratit » pour « ouratite »).
  if (admis && mot.length > cherche.length && distance(cherche, mot.slice(0, cherche.length), admis) <= admis) return 0.4;
  return 0;
}
