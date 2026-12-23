// Formes attendues par les tuiles et le HUD.
// Elles reprennent, champ pour champ, les sous-objets d'EtatDirect de @copilote/domaine
// (packages/domaine/src/etat.ts). TypeScript étant structurel, on peut passer
// `etat.lieu`, `etat.mission`… directement. À remplacer par un import de
// @copilote/domaine quand ce paquet est sur la même branche.

/** `accent` et `info` : le bleu glacier ; `attention` : l'ambre ; `danger` : le rouge. */
export type Ton = 'neutre' | 'accent' | 'info' | 'ok' | 'attention' | 'danger';

export interface Lieu {
  /** Du système au lieu précis, par exemple ['Stanton', 'ArcCorp', 'Area18']. */
  chemin: string[];
  juridiction: string | null;
  armistice: boolean;
  crimeStat: number;
}

export interface Solde {
  aUEC: number;
  debutSession: number | null;
}

export interface Mission {
  titre: string;
  donneur: string;
  objectif: string | null;
  faits: number;
  total: number;
  /** Échéance en millisecondes depuis l'époque Unix, ou null. */
  finLe: number | null;
}

export interface Quantum {
  etat: 'off' | 'pret' | 'alignement' | 'voyage' | 'refroidissement';
  destination: string | null;
  etaS: number | null;
  distanceM: number | null;
  /** Lancement et calibrage du moteur, de 0 à 1 (absents hors télémétrie). */
  armement?: number | null;
  calibrage?: number | null;
}

export type EtatTelemetrie = 'inactive' | 'connexion' | 'connectee' | 'refusee' | 'deconnectee';
export type EtatGamelog = 'introuvable' | 'lecture';

export interface ModuleNav {
  id: string;
  nom: string;
  /** Attribut `d` d'un tracé SVG 24×24, dessiné au trait. */
  icone: string;
  /** Titre du groupe du menu où le module se range ; les modules d'un même groupe se suivent. */
  groupe?: string;
}

/** Un arc de jauge sur un cadran. Angles en degrés, 0 en haut, sens horaire. */
export interface ArcCadran {
  de: number;
  a: number;
  /** Remplissage de 0 à 1, depuis `de`. */
  part: number;
  ton?: Ton;
  /** Rayon dans un cadran de rayon 100 (défaut 93). */
  rayon?: number;
  epaisseur?: number;
  /** Nom lu par un lecteur d'écran. */
  nom?: string;
}

export interface ChoixListe {
  id: string;
  nom: string;
  /** Précision affichée à droite, en sourdine. */
  detail?: string;
}
