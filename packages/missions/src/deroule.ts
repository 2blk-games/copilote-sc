// Le déroulé d'une mission : toutes ses étapes d'avance, ce qu'elle demande et où le livrer.
// Les données viennent de donnees/patchs/<version>/deroules.json ; ce que le jeu annonce en direct
// (objectifs, achats) est donné par l'app. Aucun accès au jeu ni à l'interface.
import { nomDe, normaliser } from './index';
import type { Nom } from './types';

/** Un objet précis, une matière, un objet d'une famille au choix, ou un choix entre plusieurs lots. */
export interface Demande extends Partial<Nom> {
  /** Identifiant du jeu : un autre objet du même nom ne convient pas. */
  objet?: string;
  /** Clé du nom dans les textes du jeu, pour le relire dans la traduction installée. */
  cle_nom?: string;
  matiere?: string;
  /** N'importe lequel de ces objets. */
  famille?: string[];
  quantite?: number;
  scu?: number;
  au_choix?: Demande[][];
}

export interface Deroule {
  titre?: string;
  titre_fr?: string;
  cle_titre?: string;
  cle_texte?: string;
  genre?: string;
  genre_fr?: string;
  demandes?: Demande[];
  /** La mission fournit des objets à transporter. */
  fournis?: boolean;
  /** La marchandise attend à un point de départ : le joueur n'a pas à la trouver. */
  a_charger?: boolean;
  lieux?: Nom[];
  /** Le serveur ne retient qu'une partie de ces lieux. */
  lieu_tire?: boolean;
  /** Suite des modules de mission du jeu. */
  modules?: string[];
  partageable?: boolean;
  echec_crime?: boolean;
  echec_prison?: boolean;
}

export interface PaquetDeroules {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  deroules: Deroule[];
  /** Identifiant de contrat du jeu → rang dans `deroules`. */
  contrats: Record<string, number>;
}

/** Ce que le jeu a annoncé d'un contrat en cours (Game.log). */
export interface Suivi {
  objectifs: { id: string | null; texte: string; fait: boolean }[];
  achats: { objet: string; quantite: number }[];
}
const SANS_SUIVI: Suivi = { objectifs: [], achats: [] };

/* ---------- Mots ---------- */

/** Ce que fait faire chaque module du jeu, d'après son nom : le texte exact de ses objectifs n'est pas dans les fiches. */
const MODULES: Record<string, string> = {
  Trajet: 'Rejoindre le lieu de la mission',
  GoToActionArea: "Rejoindre la zone d'intervention",
  LeaveLocation: 'Quitter les lieux',
  TravelTimer: 'Arriver à temps',
  FindOneOfLocations: 'Trouver le bon lieu parmi plusieurs',
  RecoverCargo: 'Récupérer la cargaison',
  SalvageContractor: "Recycler l'épave",
  PU_EliminateAll: 'Éliminer tous les ennemis',
  EliminateAll: 'Éliminer tous les ennemis',
  PU_EliminateSpecific: 'Éliminer les cibles désignées',
  PU_EliminateBoss: 'Éliminer le chef',
  LocateHVT: 'Localiser la cible',
  KillAllAnimals: 'Abattre les animaux',
  PU_Defend: 'Défendre la position',
  KillShip: 'Détruire le vaisseau visé',
  RE_KillShip: 'Détruire le vaisseau visé',
  RE_SearchAndDestroy: 'Chercher la cible et la détruire',
  SupportAttackedShip: 'Porter secours au vaisseau attaqué',
  RE_SupportAttackedShip: 'Porter secours au vaisseau attaqué',
  ShipAmbush: "Tenir tête à l'embuscade",
  ShipAmbuscade: "Tenir tête à l'embuscade",
  ShipWaveAttack: 'Repousser les vagues de vaisseaux',
  SpawnShipCombatEncounter_ShipLocationDefence: 'Défendre le lieu contre les vaisseaux ennemis',
  DL_EscortShipToLandingArea: "Escorter le vaisseau jusqu'à son aire d'atterrissage",
  BoardShip: 'Aborder le vaisseau',
  HeistShip: 'Dérober le vaisseau',
  DestroyItems: 'Détruire les éléments désignés',
  DestroyItemsPercent: 'Détruire une partie des éléments désignés',
  DestroyItems_Space: 'Détruire les éléments désignés',
  AL_AttackDestructibleEntities: 'Détruire les installations visées',
  DL_DefendDestructibleEntities: 'Protéger les installations',
  FindIntel: 'Trouver les renseignements',
  MissingPerson: 'Retrouver la personne disparue',
  MissingPersons: 'Retrouver les personnes disparues',
  ScanEntities: 'Scanner les éléments désignés',
  ScanEntities_Location: 'Scanner les éléments désignés',
  ReplaceComponents: 'Remplacer les composants défectueux',
  PU_OxygenKioskRepair: "Réparer les bornes d'oxygène",
  Powerables: "Rétablir l'alimentation",
  InteractionOrStateMachineCheck: 'Actionner ce que la mission désigne',
  PlayerToAI_Refuelling: 'Ravitailler le vaisseau en carburant',
  SabotageData: 'Saboter les données',
  DataDownload: 'Télécharger les données',
  CreateUplink: 'Établir la liaison de données',
};

/** Les genres de mission que le jeu laisse en anglais, dits avec ses mots français. */
const GENRES: Record<string, string> = {
  Hauling: 'Transport', 'Hauling - Interstellar': 'Transport entre systèmes', 'Hauling - Stellar': 'Transport dans le système',
  'Hauling - Planetary': 'Transport autour d’une planète', 'Hauling - Local': 'Transport local', Collection: 'Collecte',
  'Ship Mining': 'Minage en vaisseau', 'Ground Vehicle Mining': 'Minage en véhicule', 'Hand Mining': 'Minage à la main',
  'Wikelo - Vehicles': 'Wikelo, vaisseaux', 'Wikelo - Other Items': 'Wikelo, équipement', Maintenance: 'Maintenance', Courier: 'Coursier',
  'RSI Discovery Event': 'Événement RSI Discovery',
};

export const genreMission = (d: Deroule): string => d.genre_fr ?? GENRES[d.genre ?? ''] ?? d.genre ?? 'Mission';
/** Le titre, sans les parties que le serveur remplit (« … ») ; null quand il n'en reste rien. */
export function titreMission(d: Deroule): string | null {
  const t = (d.titre_fr ?? d.titre ?? '').replace(/\s*…\s*/g, ' … ').replace(/^ … (- )?|( -)? … $/g, '').trim();
  return /[\p{L}]{2}/u.test(t) ? t : null;
}

const nombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
export const quantiteDemande = (x: Demande): string => (x.scu !== undefined ? `${nombre(x.scu)} SCU` : nombre(x.quantite ?? 1));
const nomDemande = (x: Demande): string => (x.nom ? nomDe(x as Nom) : '');
/** « 1 Smoothie aux fruits rouges », « 2 SCU de Fer ou 2 SCU de Quartz ». */
export function direDemande(x: Demande): string {
  if (x.au_choix) return x.au_choix.map((lot) => lot.map(direDemande).join(' + ')).join(' ou ');
  return x.scu !== undefined ? `${quantiteDemande(x)} de ${nomDemande(x)}` : `${quantiteDemande(x)} ${nomDemande(x)}`;
}

/* ---------- Étapes ---------- */

export type GenreEtape = 'reunir' | 'charger' | 'faire' | 'livrer';
export interface Etape {
  genre: GenreEtape;
  texte: string;
}

const lieuxEnClair = (d: Deroule): string => {
  const noms = (d.lieux ?? []).map(nomDe);
  if (!noms.length) return 'au lieu indiqué par le jeu';
  if (noms.length === 1) return `à ${noms[0]}`;
  return d.lieu_tire ? 'au lieu que le jeu aura choisi' : `dans l'un des ${noms.length} lieux`;
};

/** Toutes les étapes, dans l'ordre des fichiers du jeu. Une collecte commence par réunir ce qu'elle demande. */
export function etapesDe(d: Deroule): Etape[] {
  const etapes: Etape[] = [];
  const aTrouver = !!d.demandes?.length && !d.a_charger;
  if (aTrouver) etapes.push({ genre: 'reunir', texte: 'Réunir ce que la mission demande' });
  for (const m of d.modules ?? []) {
    if (m === 'Livraison') {
      if (d.a_charger) etapes.push({ genre: 'charger', texte: 'Charger la marchandise au point de départ' });
      const quoi = aTrouver || d.a_charger ? 'Tout livrer' : 'Livrer ce que la mission fait récupérer';
      etapes.push({ genre: 'livrer', texte: `${quoi} ${lieuxEnClair(d)}` });
    } else etapes.push({ genre: 'faire', texte: MODULES[m] ?? 'Suivre les objectifs propres à cette mission' });
  }
  // Des modules différents peuvent se dire pareil : une étape répétée n'apprend rien.
  return etapes.filter((e, i) => e.texte !== etapes[i - 1]?.texte);
}

/* ---------- Avancement ---------- */

/** `livre` : le jeu l'a compté. `reuni` : acheté pendant la mission, ou coché. `a_trouver` : le reste. */
export type EtatDemande = 'a_trouver' | 'reuni' | 'livre';
export interface LigneDemande {
  /** Rang dans `demandes`, clé des cases cochées. */
  rang: number;
  demande: Demande;
  etat: EtatDemande;
  /** Achetés depuis que la mission est acceptée. */
  achetes: number;
  /** Ce que le jeu écrit pour cette demande, dans sa langue. */
  annonce: string | null;
}

/** L'objectif de livraison numéro `rang` : le jeu numérote ses objectifs dans l'ordre des demandes. */
function objectifsLivraison(d: Deroule, suivi: Suivi) {
  const l = suivi.objectifs.filter((o) => /^dropoff_.+_\d+$/.test(o.id ?? ''));
  const parRang = new Map(l.map((o) => [Number(o.id!.slice(o.id!.lastIndexOf('_') + 1)), o]));
  // Un choix entre plusieurs objets a ses propres objectifs : sans correspondance une à une, on ne devine pas.
  return parRang.size === d.demandes?.length && !d.demandes.some((x) => x.au_choix) ? parRang : new Map<number, Suivi['objectifs'][number]>();
}

function achetesPour(x: Demande, suivi: Suivi): number {
  const ids = x.objet ? [x.objet] : (x.famille ?? []);
  return suivi.achats.filter((a) => ids.includes(a.objet)).reduce((s, a) => s + a.quantite, 0);
}

/** `coches` : réglé à la main par le joueur, l'emporte sur les achats (pas sur ce que le jeu a compté). */
export function lignesDemandes(d: Deroule, suivi: Suivi = SANS_SUIVI, coches: Record<number, boolean> = {}): LigneDemande[] {
  const objectifs = objectifsLivraison(d, suivi);
  return (d.demandes ?? []).map((demande, rang) => {
    const o = objectifs.get(rang);
    const achetes = achetesPour(demande, suivi);
    const reuni = coches[rang] ?? (achetes > 0 && achetes >= (demande.quantite ?? 1));
    return { rang, demande, achetes, annonce: o?.texte ?? null, etat: o?.fait ? 'livre' : reuni ? 'reuni' : 'a_trouver' };
  });
}

/** Le rang de la première étape qui reste à faire, quand on peut le savoir (collectes) ; sinon null. */
export function etapeEnCours(d: Deroule, lignes: LigneDemande[]): number | null {
  if (!lignes.length || d.a_charger) return null;
  if (lignes.some((l) => l.etat === 'a_trouver')) return 0;
  // Entre les deux, le jeu peut demander autre chose : on ne saute à la suite que s'il n'y a que la livraison.
  return etapesDe(d).length === 2 ? 1 : null;
}

/* ---------- Catalogue ---------- */

export interface Mission {
  /** Premier identifiant de contrat qui suit ce déroulé. */
  id: string;
  titre: string;
  genre: string;
  /** Ce qui la distingue d'une mission du même titre. */
  resume: string;
  deroule: Deroule;
}

export interface Deroules {
  paquet: PaquetDeroules;
  de(contratId: string | null | undefined): Deroule | null;
  missions: Mission[];
  genres: string[];
  chercher(texte: string, genre?: string): Mission[];
}

function resumer(d: Deroule): string {
  if (d.demandes?.length) {
    const l = d.demandes.map(direDemande);
    return l.length > 3 ? `${l.slice(0, 3).join(', ')} et ${l.length - 3} de plus` : l.join(', ');
  }
  return etapesDe(d).map((e) => e.texte).join(', ');
}

export function creerDeroules(paquet: PaquetDeroules): Deroules {
  const premier = new Map<number, string>();
  for (const [id, rang] of Object.entries(paquet.contrats)) if (!premier.has(rang)) premier.set(rang, id);
  const vues = new Set<string>();
  const missions: Mission[] = [];
  const cles = new Map<Mission, string>();
  paquet.deroules.forEach((d, rang) => {
    const titre = titreMission(d);
    const id = premier.get(rang);
    if (!titre || !id) return;
    const m: Mission = { id, titre, genre: genreMission(d), resume: resumer(d), deroule: d };
    // Mêmes titre, demandes et lieux : seules des conditions invisibles pour le joueur diffèrent.
    const cle = [titre, m.genre, m.resume, (d.lieux ?? []).map((l) => l.nom).join()].join('|');
    if (vues.has(cle)) return;
    vues.add(cle);
    missions.push(m);
    cles.set(m, normaliser([titre, d.titre, m.genre, m.resume, ...(d.demandes ?? []).map((x) => x.nom)].filter(Boolean).join(' ')));
  });
  const collator = new Intl.Collator('fr', { numeric: true });
  missions.sort((a, b) => collator.compare(a.titre, b.titre) || collator.compare(a.resume, b.resume));
  return {
    paquet,
    de: (id) => (id ? (paquet.deroules[paquet.contrats[id]] ?? null) : null),
    missions,
    genres: [...new Set(missions.map((m) => m.genre))].sort(collator.compare),
    chercher: (texte, genre = '') => {
      const mots = normaliser(texte).split(' ');
      return missions.filter((m) => (!genre || m.genre === genre) && mots.every((x) => cles.get(m)!.includes(x)));
    },
  };
}
