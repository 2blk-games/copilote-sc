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

/** Un contrat accepté (Game.log). `contratId` le relie aux récompenses de `missions.json`. */
export interface ContratEnCours {
  missionId: string;
  /** null tant que le jeu n'a affiché aucun repère pour ce contrat. */
  contratId: string | null;
  titre: string | null;
  donneur: string | null;
  objectif: string | null;
  /** Tous les objectifs annoncés par le jeu, dans l'ordre. */
  objectifs: ObjectifContrat[];
  /** Où le jeu a posé des repères : mètres, dans le système pour une station, dans l'astre pour un lieu au sol. */
  reperes: { objectifId: string; position: [number, number, number] }[];
  /** Articles achetés en boutique depuis que le contrat est suivi (identifiant du jeu). */
  achats: { objet: string; quantite: number }[];
}

export interface ObjectifContrat {
  id: string | null;
  texte: string;
  fait: boolean;
}

export interface Quantum {
  etat: 'off' | 'pret' | 'alignement' | 'voyage' | 'refroidissement';
  destination: string | null;
  etaS: number | null;
  distanceM: number | null;
  /** Lancement et calibrage du moteur quantique, de 0 à 1 (télémétrie seulement). */
  armement: number | null;
  calibrage: number | null;
}

/** Vitaux et environnement. Ratios de 0 à 1. */
export interface Pied {
  sante: number | null;
  oxygene: number | null;
  faim: number | null;
  soif: number | null;
  temperatureC: number | null;
  poulsBpm: number;
  intoxication: number;
  graviteG: number;
  exterieurC: number;
  radiation: number;
  respirable: boolean;
}

export type Emplacement = 'casque' | 'torse' | 'bras' | 'jambes' | 'sac' | 'combinaison';

/** Une pièce portée : où elle est, et sa classe dans le jeu, couleur comprise (`cds_combat_medium_core_04_01_01`). */
export interface PiecePortee {
  emplacement: Emplacement;
  classe: string;
}

export type PartieCorps = 'tete' | 'torse' | 'bras_gauche' | 'bras_droit' | 'jambe_gauche' | 'jambe_droite';

/** Une blessure annoncée par le jeu et pas encore soignée (Game.log). */
export interface Blessure {
  partie: PartieCorps;
  /** 1 légère, 2 modérée, 3 grave. */
  gravite: 1 | 2 | 3;
  /** ms depuis l'époque Unix. */
  vueLe: number;
}

export interface Vol {
  vitesseMs: number;
  altitudeM: number | null;
  /** Hauteur au-dessus du sol ; null quand il n'y a pas de sol dessous. */
  altitudeRadarM: number | null;
  vitesseVerticaleMs: number;
  cap: number;
  g: number | null;
  gMax: number | null;
  /** null quand le jeu ne le donne pas (moteurs coupés). */
  hydrogene: number | null;
  quantumCarburant: number | null;
  boostReserves: number;
  boostEngage: boolean;
  boostCritique: boolean;
  atterri: boolean;
  train: 'rentre' | 'sortie' | 'sorti' | 'rentree' | null;
  decouple: boolean;
  croisiere: boolean;
}

/** La descente en cours, quand le joueur pilote près du sol. */
export interface Approche {
  /** Mètres sous le train si `reposConnu`, sinon la hauteur telle que le jeu la donne (prise plus haut sur le vaisseau). */
  hauteurM: number;
  /** Mètres par seconde vers le bas ; négatif en montant. */
  descenteMs: number;
  /** Ce vaisseau a déjà été vu posé : on sait où est son train. */
  reposConnu: boolean;
}

/** Un posé, mesuré au contact. */
export interface Pose {
  /** ms depuis l'époque Unix. */
  le: number;
  nom: string;
  classe: string;
  /** Le contact le plus dur s'il y a eu des rebonds. */
  descenteMs: number;
  /** Vitesse sur le côté ou vers l'avant. */
  deriveMs: number;
  rebonds: number;
  /** Part de coque perdue, de 0 à 1. */
  coquePerdue: number;
  reposM: number | null;
}

/** Systèmes allumés ou éteints (la télémétrie ne donne pas la répartition d'énergie). */
export interface Energie {
  centrales: boolean;
  moteurs: boolean;
  armes: boolean;
  refroidissement: boolean;
  supportVie: boolean;
  gravite: boolean;
  capteurs: boolean;
  generateursBoucliers: boolean;
  emetteursBoucliers: boolean;
}

export interface Vaisseau {
  nom: string;
  /** Classe interne du jeu (ex. RSI_Aurora_MR), pour trouver le modèle 3D. */
  classe: string;
  constructeur: string;
  coque: number | null;
  /** Faces : avant, arrière, gauche, droite (1, 2 ou 4 selon le vaisseau). */
  boucliers: { niveau: number; faces: number[] } | null;
  energie: Energie | null;
  modeMaitre: 'nav' | 'scm' | 'furtif' | null;
  lumieres: boolean;
  portes: { ouvertes: boolean; verrouillees: boolean } | null;
}

export interface Armes {
  /** Nom du groupe d'armes actif. */
  groupe: string;
  liste: { nom: string; alimentee: boolean; prete: boolean; dansGroupe: boolean }[];
  leurres: { genre: 'leurre' | 'brouillage'; quantite: number }[];
}

export type Voyant = 'normal' | 'off' | 'mineur' | 'majeur';
export interface Alarmes {
  pwr: Voyant; wpn: Voyant; thr: Voyant; shld: Voyant; cool: Voyant;
  qdrv: Voyant; radr: Voyant; prox: Voyant; hit: Voyant; misl: Voyant;
}

/** Le véhicule au sol où le joueur est assis, reconnu à son siège : le jeu n'envoie souvent rien d'autre. */
export interface VehiculeSol {
  /** « Greycat ROC », ou les deux noms possibles ; null si le siège n'est pas connu. */
  nom: string | null;
  classe: string | null;
  role: string | null;
  /** Il casse des roches (ROC, ROC-DS, ATLS GEO). */
  minage: boolean;
  conduite: boolean;
  siege: string;
}

/** Temps restants estimés à la vitesse où les jauges descendent, déjà arrondis. */
export interface Autonomie {
  /** Avant que l'oxygène du sang soit à zéro ; null tant qu'il ne descend pas. */
  oxygeneS: number | null;
  faimMin: number | null;
  soifMin: number | null;
  /** Hors d'un air respirable : temps passé sur la réserve de la combinaison, et ce qui reste d'après les sorties passées. */
  combinaison: { depuisMin: number; resteMin: number | null } | null;
}

export type Contexte = 'pied' | 'eva' | 'pilote' | 'tourelle' | 'equipage' | 'assis';

export interface EtatDirect {
  /** `live` : le vrai jeu ; `demo` : partie simulée. */
  mode: 'live' | 'demo';
  contexte: Contexte | null;
  operateur: string | null;
  menuOuvert: boolean;
  connexions: { telemetrie: EtatTelemetrie; gamelog: EtatGamelog };
  versionJeu: string | null;
  lieu: Lieu | null;
  solde: Solde | null;
  mission: Mission | null;
  /** Tous les contrats en cours, suivis ou non. */
  contrats: ContratEnCours[];
  quantum: Quantum | null;
  vaisseau: Vaisseau | null;
  vehiculeSol: VehiculeSol | null;
  pied: Pied | null;
  /** null si le joueur n'en veut pas, ou sans télémétrie. */
  autonomie: Autonomie | null;
  /** Les pièces d'armure portées, du casque aux jambes (Game.log) ; null tant que le jeu n'a pas annoncé le personnage. */
  tenue: PiecePortee[] | null;
  /** Les blessures en cours ; la télémétrie ne les donne pas, seulement la santé globale. */
  blessures: Blessure[];
  vol: Vol | null;
  /** Hauteur sous le train et vitesse de descente, près du sol et aux commandes seulement. */
  approche: Approche | null;
  /** Le dernier posé de la partie. */
  dernierPose: Pose | null;
  alarmes: Alarmes | null;
  armes: Armes | null;
  /** Le jeu accepte des actions (« Game Telemetry Actions »), ou mode démo. */
  actionsDisponibles: boolean;
  /** Commerce de la session lu dans le Game.log. */
  commerce: Commerce | null;
}

export interface Commerce {
  /** SCU achetés moins SCU vendus depuis l'entrée dans l'univers. */
  scuABord: number;
  dernier: 'achat' | 'vente';
  /** ms depuis l'époque Unix. */
  dernierLe: number;
}

/** Une action que le jeu accepte de recevoir. */
export interface ActionJeu {
  nom: string;
  categorie: string;
  maintien: boolean;
}

export const ETAT_VIDE: EtatDirect = {
  mode: 'live',
  contexte: null,
  operateur: null,
  menuOuvert: false,
  vehiculeSol: null,
  pied: null,
  autonomie: null,
  tenue: null,
  blessures: [],
  vol: null,
  approche: null,
  dernierPose: null,
  alarmes: null,
  armes: null,
  actionsDisponibles: false,
  commerce: null,
  connexions: { telemetrie: 'inactive', gamelog: 'introuvable' },
  versionJeu: null,
  lieu: null,
  solde: null,
  mission: null,
  contrats: [],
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
