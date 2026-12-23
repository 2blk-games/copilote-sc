// Estimation du coût d'une question avant de cliquer. Le coût réel, calculé par le moteur à partir
// du décompte de l'API, s'affiche après la réponse. Prix : crates/ia/src/tarifs.rs.

export type Modele = 'econome' | 'equilibre' | 'precis';

export const MODELES: Record<Modele, { nom: string; cran: string; entree: number; sortie: number }> = {
  econome: { nom: 'Claude Haiku 5.5', cran: 'Économe', entree: 0.1, sortie: 0.5 },
  equilibre: { nom: 'Claude Sonnet 5.6', cran: 'Équilibré', entree: 2, sortie: 10 },
  precis: { nom: 'Claude Opus 5.6', cran: 'Précis', entree: 4, sortie: 20 },
};

/** Ordre de grandeur en dollars : 8 000 tokens lus et 1 500 écrits ; avec le web, 25 000 de plus et deux recherches. */
export function coutEstime(modele: Modele, web: boolean): number {
  const m = MODELES[modele];
  const lus = 8_000 + (web ? 25_000 : 0), ecrits = 1_500 + (web ? 500 : 0);
  return (lus * m.entree + ecrits * m.sortie) / 1e6 + (web ? 0.02 : 0);
}

/** Une question s'arrête à ce montant (`PLAFOND_QUESTION_USD` dans crates/ia/src/lib.rs). */
export const PLAFOND_QUESTION_USD = 0.5;

/** Le plus qu'une question puisse coûter, vu ce qu'il reste du mois : « 0,50 $ ». */
export function coutMaximal(resteUsd: number): string {
  const max = Math.max(0, Math.min(PLAFOND_QUESTION_USD, resteUsd));
  // Arrondi au centime du dessus : l'annonce ne doit jamais être dépassée.
  return `${(Math.max(0, Math.ceil(max * 100 - 1e-9)) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
}

/** « 0,2 centime », « 6 centimes », « 1,20 $ ». */
export function coutLisible(usd: number): string {
  const fr = (n: number, d: number) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  if (usd >= 1) return `${fr(usd, 2)} $`;
  const centimes = usd * 100;
  if (centimes < 0.05) return 'moins de 0,1 centime';
  if (centimes < 1) return `${fr(centimes, 1)} centime`;
  return `${fr(centimes, centimes < 10 ? 1 : 0).replace(/,0$/, '')} centime${centimes >= 2 ? 's' : ''}`;
}
