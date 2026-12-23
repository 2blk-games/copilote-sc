// La loi du jeu, telle que les fiches l'écrivent : par juridiction, ce qu'il est interdit de transporter,
// les substances contrôlées et leur seuil, la fourrière ; et la liste des infractions.
// Les montants des amendes n'y sont pas : leur calcul n'est pas écrit de façon sûre dans les fiches.

export interface Marchandise { id: string; nom: string; nom_fr?: string | null }
export interface Fourriere { nom: string; nom_fr?: string | null; duree_s: number; amende_uec: number }

export interface Juridiction {
  id: string;
  nom: string;
  nom_fr?: string | null;
  systeme: string | null;
  parent: string | null;
  suit_le_parent: boolean;
  prison: boolean;
  interdits: Marchandise[];
  /** Classes de substances contrôlées, dans l'ordre des fiches (A, B, C). */
  controles: { marchandises: Marchandise[]; max_scu: number | null }[];
  vol_max_scu?: number;
  fourriere: Fourriere[];
  infractions: string[];
  source: string;
}

export interface Infraction {
  id: string;
  nom: string;
  nom_fr?: string | null;
  description?: string | null;
  description_fr?: string | null;
  crime: boolean;
  merites?: number;
  ignore_dans_le_groupe?: boolean;
  source: string;
}

export interface PaquetLoi {
  meta: { version_jeu: string; lu_le: string; confiance: string; source: string; notes?: string[] };
  infractions: Record<string, Infraction>;
  juridictions: Record<string, Juridiction>;
}

export interface LoiLocale {
  juridiction: Juridiction;
  /** Les juridictions dont les règles s'appliquent : celle-ci, puis ses parents tant qu'elle les suit. */
  chaine: Juridiction[];
  interdits: Marchandise[];
  controles: { classe: string; marchandises: Marchandise[]; max_scu: number | null }[];
  fourriere: Fourriere[];
  vol_max_scu: number | null;
}

const sansDoublon = <T extends { id: string }>(liste: T[]): T[] => [...new Map(liste.map((x) => [x.id, x])).values()];

/** Ce qui s'applique dans une juridiction, règles héritées comprises. */
export function loiLocale(paquet: PaquetLoi, id: string): LoiLocale | null {
  const juridiction = paquet.juridictions[id];
  if (!juridiction) return null;
  const chaine = [juridiction];
  for (let j = juridiction; j.suit_le_parent && j.parent && paquet.juridictions[j.parent] && chaine.length < 6;) {
    j = paquet.juridictions[j.parent];
    chaine.push(j);
  }
  // Classes de substances : celles de la juridiction la plus proche qui en écrit.
  const classes = chaine.find((j) => j.controles.length)?.controles ?? [];
  // Fourrière : la juridiction la plus proche qui en écrit.
  const fourriere = chaine.find((j) => j.fourriere.length)?.fourriere ?? [];
  return {
    juridiction,
    chaine,
    interdits: sansDoublon(chaine.flatMap((j) => j.interdits)).sort((a, b) => a.nom.localeCompare(b.nom)),
    controles: classes.map((c, i) => ({ classe: 'ABCDEF'[i] ?? String(i + 1), ...c })),
    fourriere,
    vol_max_scu: juridiction.vol_max_scu ?? null,
  };
}

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * La juridiction d'un lieu, d'après le chemin que donne le jeu (« Stanton », « Hurston », « Lorville »).
 * Une planète de Stanton porte le nom de l'entreprise qui la tient ; ailleurs dans Stanton, c'est l'UEE.
 * Hors de Stanton on ne devine pas : null.
 */
export function juridictionDuLieu(paquet: PaquetLoi, chemin: string[]): string | null {
  const noms = chemin.map(normal);
  for (const j of Object.values(paquet.juridictions)) {
    if (j.prison || !j.systeme) continue;
    const premier = normal(j.nom).split(' ')[0];
    if (j.systeme === 'stanton' && noms.some((n) => n === premier || n.split(' ')[0] === premier)) return j.id;
  }
  return noms.includes('stanton') && paquet.juridictions.uee ? 'uee' : null;
}

/** Où une marchandise est-elle interdite ou contrôlée ? */
export function statutMarchandise(paquet: PaquetLoi, nom: string): { juridiction: Juridiction; statut: 'interdite' | 'controlee'; classe?: string }[] {
  const cherche = normal(nom);
  const sortie: { juridiction: Juridiction; statut: 'interdite' | 'controlee'; classe?: string }[] = [];
  for (const j of Object.values(paquet.juridictions)) {
    const loi = loiLocale(paquet, j.id);
    if (!loi) continue;
    const est = (m: Marchandise) => normal(m.nom) === cherche || normal(m.nom_fr ?? '') === cherche;
    if (loi.interdits.some(est)) sortie.push({ juridiction: j, statut: 'interdite' });
    const classe = loi.controles.find((c) => c.marchandises.some(est));
    if (classe) sortie.push({ juridiction: j, statut: 'controlee', classe: classe.classe });
  }
  return sortie;
}

/** Les infractions, crimes d'abord, puis par mérites de prison, puis par nom. Les doublons de nom ne gardent qu'une ligne. */
export function listeInfractions(paquet: PaquetLoi): Infraction[] {
  const parNom = new Map<string, Infraction>();
  for (const i of Object.values(paquet.infractions)) if (!parNom.has(i.nom)) parNom.set(i.nom, i);
  return [...parNom.values()].sort((a, b) => Number(b.crime) - Number(a.crime) || (b.merites ?? 0) - (a.merites ?? 0) || (a.nom_fr ?? a.nom).localeCompare(b.nom_fr ?? b.nom, 'fr'));
}
