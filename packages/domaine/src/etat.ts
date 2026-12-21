// État en direct poussé par le moteur Rust (événement Tauri « etat-direct »), au plus 4 fois
// par seconde et seulement quand il change. Forme identique à `EtatDirect` dans
// app/src-tauri/src/etat.rs : toute modification se fait des deux côtés.

export type EtatTelemetrie = 'inactive' | 'connexion' | 'connectee' | 'refusee' | 'deconnectee';
export type EtatGamelog = 'introuvable' | 'lecture';

export interface Lieu {
  /** Du système au lieu précis. Avec le Game.log seul : le code interne du lieu. */
  chemin: string[];
  juridiction: string | null;
  armistice: boolean;
  crimeStat: number;
  source: 'telemetrie' | 'gamelog';
}

export interface Solde {
  aUEC: number;
  /** Solde au début de la session (première trame en jeu). */
  debutSession: number | null;
}

export interface Mission {
  titre: string;
  donneur: string;
  objectif: string | null;
  faits: number;
  total: number;
  /** Échéance, en millisecondes depuis l'époque Unix. */
  finLe: number | null;
}

export interface Quantum {
  etat: 'off' | 'pret' | 'alignement' | 'voyage' | 'refroidissement';
  destination: string | null;
  etaS: number | null;
  distanceM: number | null;
}

export interface EtatDirect {
  connexions: { telemetrie: EtatTelemetrie; gamelog: EtatGamelog };
  versionJeu: string | null;
  lieu: Lieu | null;
  solde: Solde | null;
  mission: Mission | null;
  quantum: Quantum | null;
  vaisseau: { nom: string } | null;
}

export const ETAT_VIDE: EtatDirect = {
  connexions: { telemetrie: 'inactive', gamelog: 'introuvable' },
  versionJeu: null,
  lieu: null,
  solde: null,
  mission: null,
  quantum: null,
  vaisseau: null,
};

/** Un événement du journal SQLite, tel que la commande `derniers_evenements` le renvoie. */
export interface EvenementJournal {
  id: number;
  ts_ms: number;
  source: 'gamelog' | 'telemetrie' | 'app';
  genre: string;
  version_jeu: string | null;
  donnees: Record<string, unknown>;
}
