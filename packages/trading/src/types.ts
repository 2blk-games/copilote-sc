/*
 * Types des données UEX (API 2.0) lues par le calcul des routes, et des réglages du joueur.
 * Seuls les champs que la v1 conservait (listes PF, TF, CF de copilote-sc.html) sont décrits.
 * UEX renvoie les booléens sous forme 0/1 : on accepte les deux.
 */

/** Booléen tel que l'envoie UEX (0/1) ou déjà converti. */
export type UexBool = boolean | 0 | 1;

/** Terminal de commerce UEX (endpoint `terminals`), champs TF de la v1. */
export interface UexTerminal {
  id: number;
  id_orbit: number;
  moon_name?: string | null;
  nickname?: string | null;
  orbit_name?: string | null;
  star_system_name?: string | null;
  faction_name?: string | null;
  city_name?: string | null;
  space_station_name?: string | null;
  /** Plus grande caisse acceptée par le terminal, en SCU. 0 ou absent : 32. */
  max_container_size?: number | null;
  is_auto_load?: UexBool | null;
  is_available_live?: UexBool | null;
}

/** Marchandise UEX (endpoint `commodities`), champs CF de la v1. */
export interface UexCommodity {
  id: number;
  name: string;
  is_illegal?: UexBool | null;
  is_temporary?: UexBool | null;
}

/** Prix d'une marchandise à un terminal (endpoint `commodities_prices_all`), champs PF de la v1. */
export interface UexPrice {
  id_commodity: number;
  id_terminal: number;
  /** Prix auquel le joueur achète (0 si le terminal ne vend pas). */
  price_buy: number;
  /** Prix auquel le joueur vend (0 si le terminal n'achète pas). */
  price_sell: number;
  price_buy_avg?: number | null;
  price_sell_avg?: number | null;
  /** Stock disponible à l'achat, en SCU. */
  scu_buy?: number | null;
  scu_buy_avg?: number | null;
  /** Demande à la vente, en SCU. */
  scu_sell?: number | null;
  scu_sell_avg?: number | null;
  /** Date du relevé, en secondes Unix. */
  date_modified: number;
  commodity_name: string;
  /** Tailles de caisse acceptées, ex. "1,2,4,8,16,24,32". */
  container_sizes?: string | null;
  /** Remplissage de l'acheteur : 1 vide … 7 plein, 0 ou absent : inconnu. */
  status_sell?: number | null;
}

/** Données de marché chargées (objet DATA de la v1). */
export interface MarketData {
  prices: UexPrice[];
  terms: Map<number, UexTerminal>;
  comms: Map<number, UexCommodity>;
  /** Date de récupération, en millisecondes Unix (informatif, non utilisé par le calcul). */
  at?: number;
}

/**
 * Historique UEX d'un couple terminal|marchandise (`commodities_prices_history`),
 * tel que la v1 le stockait dans HIST["idTerminal|idMarchandise"].
 */
export interface HistEntry {
  /** Date du chargement, en millisecondes Unix. */
  at: number;
  /** Prix de vente relevés (> 0). */
  ps?: number[];
  /** Prix d'achat relevés (> 0). */
  pbs?: number[];
  /** Stocks à l'achat relevés (passés par sane). */
  s?: number[];
  /** Relevés de vente : [demande en SCU, niveau de remplissage 1..7]. */
  v?: Array<[number, number]>;
}

/** Ensemble des historiques, clé "idTerminal|idMarchandise". */
export type HistStore = Record<string, HistEntry>;

/** Distances entre orbites en Gm, clé "idPetit-idGrand". */
export type DistanceTable = Record<string, number>;

/** Clé de tri des routes (réglage S.sort de la v1). */
export type RouteSortKey = 'eph' | 'exp' | 'conf' | 'roi' | (string & {});

/** Réglages du joueur (objet S de la v1). Seuls les champs lus par le calcul ont un effet ici. */
export interface Settings {
  /** Plus grande caisse que le vaisseau accepte, en SCU. */
  maxbox: number;
  /** Facteur de durée appris sur les runs réels (1 par défaut). */
  ktime: number;
  /** Nombre de runs mesurés (informatif). */
  kn: number;
  /** Soute du vaisseau, en SCU. */
  cap: number;
  /** Budget maximal par trajet, en aUEC (0 : pas de limite). */
  budget: number;
  /** Solde en jeu, en aUEC (0 ou absent : inconnu). */
  wallet?: number;
  /** Terminal où se trouve le joueur (id, "" si inconnu). */
  pos: string | number;
  /** Zones autorisées : 0 Stanton UEE seulement, 1 + Nyx, 2 + Pyro et hors UEE. */
  zone: number;
  /** Mise maximale acceptée sur une route à risque élevé, en aUEC. */
  riskcap: number;
  /** Seulement les terminaux à chargement automatique. */
  auto: boolean;
  /** Éviter les stations Gateway. */
  gate: boolean;
  /** Masquer les routes à confiance < 50 %. */
  hidelow: boolean;
  /** Tri de l'affichage (non utilisé par le calcul). */
  sort?: RouteSortKey;
  /** Onglet affiché (UI, non utilisé par le calcul). */
  tab?: string;
  /** Prudence sur les prix (0,1 … 1), apprise sur les ventes. Absent : 0,5. */
  kpos?: number | null;
  /** Nombre de sauts quantum mesurés. */
  qn?: number;
  /** Vitesse quantum mesurée, en Gm par minute. */
  qeff?: number;
  /** Vitesse quantum du vaisseau (wiki), en Gm par minute. 0 : valeur moyenne. */
  qspeed?: number;
  /** Temps de lancement du quantum, en secondes. 0 : 7 s. */
  spool?: number;
  /** Vaisseau choisi (informatif). */
  ship?: number | string;
  shipName?: string;
  /** Champs d'apprentissage de kpos (informatifs). */
  kposSum?: number;
  kposN?: number;
  /**
   * 2 : un relevé récent pèse moins quand l'historique montre un stock (ou un acheteur) instable.
   * Absent : la règle de la v1, où tout relevé perd sa valeur au même rythme.
   */
  stockModel?: number;
  /** Somme à ne jamais engager, en aUEC : retirée du solde connu avant de calculer la mise. */
  reserve?: number;
  /** Marchandises que le joueur ne veut plus se voir proposer (identifiants UEX). */
  avoidC?: number[];
  /** Terminaux que le joueur ne veut plus se voir proposer (identifiants UEX). */
  avoidT?: number[];
}

/** Distance entre deux terminaux. */
export interface Distance {
  gm: number;
  known: boolean;
}

/** Durée d'un déplacement entre deux terminaux, en minutes. */
export interface Travel {
  min: number;
  known: boolean;
  gm: number;
}

/** Type de lieu d'un terminal, pour les temps d'arrivée et de départ. */
export type TerminalKind = 'city' | 'station' | 'surface';

/** Répartition de la cargaison en caisses. */
export interface BoxPlan {
  /** Nombre de caisses. */
  n: number;
  /** Secondes de manutention estimées. */
  secs: number;
  /** Détail, ex. ["3 × 32", "1 × 8"]. */
  parts: string[];
  /** SCU effectivement chargés. */
  loaded: number;
  /** Plus grande caisse utilisable. */
  big: number;
}

/** Prix moyen et pire prix connus. */
export interface PriceStats {
  av: number;
  ext: number;
  known: boolean;
}

export interface PrudentSell {
  p: number;
  min: number;
  av: number;
  known: boolean;
}

export interface PrudentBuy {
  p: number;
  max: number;
  known: boolean;
}

/** Produit ajouté à la soute (soute mixte). */
export interface MixItem {
  name: string;
  q: number;
  pb: number;
  cid: number;
}

/** Une route : acheter `name` à `tb`, le revendre à `tv`. Champs identiques à la v1. */
export interface Route {
  plan: BoxPlan;
  core: number;
  tLoad: number;
  tLeg: number;
  tUnload: number;
  tApp: number;
  pSell: number | null;
  sN: number;
  sK: number;
  cid: number;
  name: string;
  tb: UexTerminal;
  tv: UexTerminal;
  qty: number;
  qE: number;
  unit: number;
  invest: number;
  profit: number;
  risk: number;
  conf: number;
  cs: number;
  pFull: number | null;
  hN: number;
  hK: number;
  hb: number;
  hv: number;
  stockSeen: number;
  demKnown: boolean;
  minutes: number;
  distKnown: boolean;
  fill: number;
  pb: number;
  pv: number;
  best: number;
  worst: number;
  pvE: number;
  pvMin: number;
  pKnown: boolean;
  bud: number;
  base: number;
  /** Profit attendu du trajet (soute mixte ou plan B compris). */
  exp: number;
  /** Profit attendu par heure. */
  eph: number;
  roi: number;
  /** Autres acheteurs (seulement sur les routes retenues). */
  alts?: Route[];
  /** Meilleur autre produit au même terminal d'achat. */
  planB?: Route | null;
  mix?: MixItem[];
  fillE?: number;
  investTot?: number;
}

/** Résultat de computeRoutes : meilleure route par couple (produit, terminal d'achat), plus `all`. */
export type RouteList = Route[] & { all: Route[] };

/** Enchaînement de 1 à 3 trajets. */
export interface TripPlan {
  legs: Route[];
  /** Minutes à vide avant chaque trajet. */
  gaps: number[];
  /** Durée totale, en minutes. */
  t: number;
  /** Profit attendu total. */
  p: number;
}

/** Contexte explicite qui remplace les globales de la v1. */
export interface RouteContext {
  /** Historiques UEX (HIST de la v1). Absent : aucun historique. */
  hist?: HistStore;
  /** Heure courante en millisecondes, pour la péremption de l'historique (Date.now() de la v1). */
  nowMs?: number;
  /** Table des distances (DIST de la v1 par défaut). */
  distances?: DistanceTable;
}
