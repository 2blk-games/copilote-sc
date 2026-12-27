import { PALIERS, PALIERS_POSSIBLES } from '@copilote/domaine';

// Ce que le joueur règle. Tout est coupé d'origine : la voix comme le micro.
export type Niveau = 'discret' | 'normal' | 'bavard';
export const NIVEAUX: { id: Niveau; nom: string; aide: string }[] = [
  { id: 'discret', nom: 'Discret', aide: 'Seulement les dangers.' },
  { id: 'normal', nom: 'Normal', aide: 'Les dangers, le trajet et la mission.' },
  { id: 'bavard', nom: 'Bavard', aide: 'Tout, même les petits changements.' },
];
export type Certitude = 'souple' | 'normale' | 'stricte';
export type ReponseCommande = 'verifiee' | 'courte' | 'bip' | 'aucune';

export interface ReglagesVoix {
  /** Le Copilote parle. */
  active: boolean;
  niveau: Niveau;
  /** Annonces allumées ou coupées à la main, par-dessus le niveau. */
  choix: Record<string, boolean>;
  /** Ne pas répéter ce que l'ordinateur de bord du vaisseau dit déjà. */
  laisserParlerVaisseau: boolean;
  phrases: 'courtes' | 'completes';
  moteur: 'windows' | 'naturelle';
  /** Nom de la voix de Windows ; null = la première en français. */
  voixWindows: string | null;
  /** Rang de la voix naturelle, de 0 à 9. */
  timbre: number;
  vitesse: number;
  volume: number;
  /** Haut-parleurs ou casque ; null = ceux de Windows. */
  sortie: string | null;
  /** Secondes de calme entre deux annonces qui ne sont pas un danger. */
  ecart: number;
  /** Au combat, seuls les dangers se disent. */
  calmeEnCombat: boolean;
  /** Hauteurs annoncées en se posant, en mètres. */
  paliers: number[];
  commandes: {
    actives: boolean;
    /** Touche du clavier à tenir ; vide = aucune (bouton du stick seulement). */
    touche: string;
    micro: string | null;
    certitude: Certitude;
    reponse: ReponseCommande;
    /** Un petit son quand le micro s'ouvre et se ferme. */
    bip: boolean;
    /** Commandes allumées ou coupées à la main. */
    choix: Record<string, boolean>;
    /** Phrases ajoutées par le joueur, par commande. */
    phrases: Record<string, string[]>;
  };
}

export const REGLAGES_VOIX: ReglagesVoix = {
  active: false, niveau: 'normal', choix: {}, laisserParlerVaisseau: true, phrases: 'courtes', moteur: 'windows', voixWindows: null, timbre: 0, vitesse: 1.05, volume: 1, sortie: null, ecart: 0, calmeEnCombat: true, paliers: PALIERS,
  commandes: { actives: false, touche: 'Insert', micro: null, certitude: 'normale', reponse: 'verifiee', bip: true, choix: {}, phrases: {} },
};

/** Complète des réglages enregistrés par une version plus ancienne, sans rien garder d'illisible. */
export function lireReglages(lu: unknown): ReglagesVoix {
  const o = (lu && typeof lu === 'object' ? lu : {}) as Partial<ReglagesVoix>;
  const c = o.commandes && typeof o.commandes === 'object' ? o.commandes : {};
  const paliers = Array.isArray(o.paliers) ? PALIERS_POSSIBLES.filter((p) => o.paliers!.includes(p)) : PALIERS;
  return JSON.parse(JSON.stringify({ ...REGLAGES_VOIX, ...o, paliers, commandes: { ...REGLAGES_VOIX.commandes, ...c } })) as ReglagesVoix;
}
