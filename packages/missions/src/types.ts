// Forme de donnees/patchs/<version>/missions.json (atelier/missions/extraire_missions.py).
// Les champs absents valent « non » ou « inconnu » : le paquet n'écrit que ce qui est renseigné.

export interface Nom {
  nom: string;
  nom_fr?: string;
}

/** Une matière ou un objet demandé : `scu` pour une matière en vrac, `quantite` pour un objet. */
export interface Matiere extends Nom {
  scu?: number;
  quantite?: number;
  /** Qualité minimale exigée (0 à 1000). */
  qualite_min?: number;
}

/** [propriété, « x » multiplie ou « + » ajoute, qualité début, qualité fin, valeur début, valeur fin] */
export type Effet = [string, 'x' | '+', number, number, number, number];

export interface Emplacement extends Partial<Nom> {
  options: Matiere[];
  /** Nombre d'options à fournir quand toutes ne sont pas demandées. */
  choisir?: number;
  effets?: Effet[];
}

export interface Plan extends Nom {
  id: string;
  /** Le jeu n'a pas de nom pour cet objet : `nom` est son identifiant interne. */
  sans_nom?: boolean;
  fabricant?: string;
  type?: string;
  sous_type?: string;
  taille?: number;
  grade?: number;
  /** Rangement du jeu, ex. « fpsgear/weapons/lmg ». */
  famille: string;
  duree_s: number;
  /** Tout le monde a ce plan dès le départ. */
  depart?: boolean;
  recette: Emplacement[];
  /** Le jeu n'exige que ce nombre d'emplacements, au choix. */
  choisir_emplacements?: number;
}

/** Un lot de plans : la récompense en tire un. `plans` = rangs dans la liste des plans. */
export interface Lot {
  id: string;
  plans: number[];
  /** Poids de chaque plan quand ils ne sont pas égaux. */
  poids?: number[];
}

export interface Faction extends Nom {
  hors_la_loi?: boolean;
}

export interface Rang extends Nom {
  id: string;
  seuil: number;
}

export interface Echelle extends Nom {
  /** Du plus bas au plus haut. */
  rangs: Rang[];
}

export interface Objet extends Nom {
  quantite?: number;
  vaisseau?: boolean;
}

/** [faction, échelle, rang minimum, rang maximum] */
export type Exigence = [string, string, string | null, string | null];

export interface Contrat {
  titre: string;
  titre_fr?: string;
  sans_titre?: boolean;
  faction?: string;
  rang?: Exigence[];
  /** [faction, échelle, points gagnés] */
  reputation?: [string, string, number][];
  /** [lot, chance de 0 à 1] */
  plans?: [number, number][];
  objets?: Objet[];
  /** Un lot d'objets tiré au sort parmi plusieurs, selon leur poids. */
  choix?: { poids: number; objets?: Objet[] }[][];
  crimestat_max?: number;
  /** Proposé après d'autres contrats. */
  suite?: boolean;
  /** Seulement pendant un événement. */
  evenement?: boolean;
  /** Dépend d'un interrupteur du serveur : pas certain qu'il soit en jeu. */
  a_confirmer?: boolean;
  /** Échange Wikelo : ce qu'il demande. */
  wikelo?: Matiere[];
  systemes?: string[];
  astres?: string[];
  /** Identifiants de contrats du jeu regroupés ici (mêmes titre, conditions et récompenses). */
  ids: string[];
  source: string;
}

export interface Evenement {
  id: string;
  camp: string;
  camp_fr?: string;
  paliers: { points: number; lots: number[] }[];
}

export interface PaquetMissions {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  proprietes: Record<string, Nom>;
  factions: Record<string, Faction>;
  echelles: Record<string, Echelle>;
  plans: Plan[];
  lots: Lot[];
  contrats: Contrat[];
  wikelo: Contrat[];
  evenements: Evenement[];
  sans_recompense: string[];
}
