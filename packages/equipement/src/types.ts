// Le paquet « equipement.json » du patch, tel que l'atelier l'écrit (atelier/equipement/extraire_equipement.py).

/** Dégâts par genre : physique, energie, distorsion, thermique, biochimique, etourdissement. */
export type Degats = Record<string, number>;

interface Fiche {
  id: string;
  nom: string;
  nom_fr?: string | null;
  taille: number | null;
  grade?: number | null;
  fabricant?: string | null;
  source: string;
}

export interface Arme extends Fiche {
  /** coup : tir par tir ; rafale : mitrailleuse ; charge : il faut charger avant chaque tir ;
   *  faisceau : dégâts continus ; salve : plusieurs tirs par pression (cadence non reconstituée). */
  mode: 'coup' | 'rafale' | 'charge' | 'faisceau' | 'salve';
  degats_tir?: Degats;
  degats_s?: Degats;
  plombs?: number;
  cadence_tr_min?: number | null;
  charge_s?: number;
  repos_s?: number;
  salve?: number;
  vitesse_m_s?: number;
  duree_vie_s?: number;
  portee_pleine_m?: number;
  portee_nulle_m?: number;
  /** Présent sur les armes à munitions ; absent sur les armes à énergie. */
  munitions?: number;
  /** Arme dessinée pour un vaisseau ou une tourelle précise : on ne la propose pas ailleurs. */
  propre?: boolean;
}

export interface Missile extends Fiche {
  degats: Degats;
  vitesse_m_s?: number;
  duree_vie_s?: number;
}

export interface Bouclier extends Fiche {
  points: number;
  regen_s: number;
  delai_touche_s?: number;
  delai_tombe_s?: number;
}

export interface MoteurQuantique extends Fiche {
  /** Vitesse de croisière du saut. */
  vitesse_m_s: number;
  acceleration_1_m_s2?: number;
  acceleration_2_m_s2?: number;
  /** Temps de mise en route avant le départ. */
  mise_en_route_s?: number;
  /** Temps de repos après un saut. */
  repos_s?: number;
  /** Carburant quantique brûlé, en SCU par gigamètre (unité déduite, voir l'atelier). */
  carburant_scu_par_gm: number;
}

export interface Composant extends Fiche {
  genre: 'generateurs' | 'refroidisseurs' | 'quantum' | 'radars';
}

export interface Emplacement {
  port: string;
  arme: string;
  poste: 'pilote' | 'tourelle';
  taille_min?: number;
  taille_max?: number;
  monture?: string;
}

export interface Vaisseau {
  id: string;
  nom: string;
  nom_fr?: string | null;
  fabricant?: string | null;
  equipage?: number | null;
  role?: string | null;
  source: string;
  armes: Emplacement[];
  missiles: Record<string, number>;
  boucliers: string[];
  generateurs: string[];
  refroidisseurs: string[];
  quantum: string[];
  /** Capacité du ou des réservoirs de carburant quantique, en SCU. */
  reservoir_quantique_scu?: number;
  radars: string[];
  /** Vitesses du contrôleur de vol : croisière de combat (SCM), postcombustion, vitesse maximale. */
  vol?: { scm_m_s?: number; boost_avant_m_s?: number; boost_arriere_m_s?: number; max_m_s?: number };
  /** Blindage : ses points, et la part des dégâts qu'il laisse passer par genre (1 = tout passe). */
  blindage?: { points: number; degats_recus: Degats };
  /** Soute, en SCU : somme des grilles de chargement d'origine. Absent : pas de grille. */
  soute_scu?: number;
  /** Réservoirs d'hydrogène, en SCU. */
  hydrogene_scu?: number;
  /** Boîte qui contient le vaisseau, du plus grand côté au plus petit, en mètres. */
  dimensions_m?: number[];
}

export interface PaquetEquipement {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: string;
  note?: string;
  armes: Arme[];
  missiles: Missile[];
  boucliers: Bouclier[];
  /** Absent des paquets d'avant la vue « Quantique ». */
  quantiques?: MoteurQuantique[];
  composants: Composant[];
  vaisseaux: Vaisseau[];
}
