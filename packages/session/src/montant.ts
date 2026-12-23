// Lecture d'un montant en aUEC tapé ou collé par le joueur. Un aUEC ne se divise pas : le point,
// l'espace et l'apostrophe séparent des milliers, ce qui suit une virgule est ignoré.

/** « 1.500.000 », « 1 500 000 », « 1,5M » → 1500000 ; « 250k » → 250000 ; illisible → 0. */
export function lireMontant(saisie: string): number {
  const s = saisie.toLowerCase().replace(/a?uec/g, '').replace(/[\s'’]/g, '');
  const abrege = /^([\d.,]+)(millions?|mille|m|k)$/.exec(s);
  if (abrege) {
    // Avec une abréviation, un séparateur seul est une décimale ; plusieurs, des milliers.
    const n = abrege[1].replace(/,/g, '.');
    const valeur = Number(n.split('.').length > 2 ? n.replace(/\./g, '') : n);
    return Number.isFinite(valeur) ? Math.round(valeur * (abrege[2] === 'k' || abrege[2] === 'mille' ? 1e3 : 1e6)) : 0;
  }
  const entier = (/,.*,/.test(s) ? s.replace(/,/g, '') : s.split(',')[0])
    .replace(/\.\d{1,2}$/, ''); // « 48.50 » : un point suivi d'un ou deux chiffres n'est pas un millier
  return Number(entier.replace(/\D/g, '')) || 0;
}
