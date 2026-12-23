// Contrats de transport de fret : d'où ils peuvent partir, où ils peuvent arriver, lesquels vont ensemble.
// Le paquet donnees/patchs/<version>/livraisons.json donne, pour chaque contrat, les lieux possibles de
// chaque retrait et de chaque livraison. Le trajet réel est tiré par le serveur parmi eux quand le contrat
// est proposé : ici on dit ce qui est possible, pas ce qui est proposé maintenant. La paie n'est pas dans les fichiers.

export interface LieuLivraison {
  id: string;
  nom: string;
  nom_fr?: string;
  /** Rangement du jeu : outposts, distributioncentres, system… */
  genre: string;
  /** Code de l'astre ou de la zone dans le jeu (Stanton1a, RegionC, HUR_L1) ; null si inconnu. */
  astre: string | null;
  /** L'astre vient du nom du fichier, pas d'une étiquette du jeu. */
  astre_deduit?: boolean;
  source: string;
}

export interface ContratLivraison {
  /** Identifiant du contrat dans le jeu (celui du Game.log). */
  id: string;
  nom_interne?: string;
  titre: string;
  donneur?: string;
  marchandises?: string[];
  calibre?: string;
  trajet?: string;
  rang?: string;
  /** Plus grande caisse du contrat, en SCU. */
  scu_max_caisse?: number;
  /** Volume demandé, quand le contrat le fixe. */
  scu_total?: number;
  hors_la_loi?: boolean;
  /** Un groupe de lieux possibles par retrait : rangs dans `lieux`. */
  departs: number[][];
  /** Un groupe de lieux possibles par livraison. */
  arrivees: number[][];
  /** Le jeu impose un retrait proche de la livraison : même astre. */
  meme_astre?: boolean;
  source: string;
}

export interface PaquetLivraisons {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: 'haute' | 'moyenne' | 'faible';
  lieux: LieuLivraison[];
  contrats: ContratLivraison[];
}

/** Du plus bas au plus haut, tels que le jeu les écrit dans les titres des contrats. */
export const RANGS_TRANSPORT = ['Trainee', 'Rookie', 'Junior', 'Member', 'Experienced', 'Senior', 'Master'];

export type Sens = 'depart' | 'arrivee';
const cote = (c: ContratLivraison, sens: Sens) => (sens === 'depart' ? c.departs : c.arrivees);
const unique = (l: number[][]) => [...new Set(l.flat())].sort((a, b) => a - b);

export interface Frequentation {
  lieu: number;
  /** Contrats qui peuvent y retirer du fret. */
  departs: number;
  /** Contrats qui peuvent y livrer. */
  arrivees: number;
}

/** Pour chaque lieu, combien de contrats peuvent y passer. Dans l'ordre du paquet. */
export function frequentation(p: PaquetLivraisons, contrats: ContratLivraison[] = p.contrats): Frequentation[] {
  const f = p.lieux.map((_, lieu) => ({ lieu, departs: 0, arrivees: 0 }));
  for (const c of contrats) {
    for (const i of unique(c.departs)) f[i].departs++;
    for (const i of unique(c.arrivees)) f[i].arrivees++;
  }
  return f;
}

export interface FiltreLivraisons {
  /** Garde les contrats jusqu'à ce rang compris (un contrat sans rang est gardé). */
  rang_max?: string | null;
  donneur?: string | null;
  /** Écarte les contrats dont une caisse dépasse cette taille (SCU). */
  caisse_max?: number | null;
  hors_la_loi?: boolean | null;
}

export function filtrer(p: PaquetLivraisons, f: FiltreLivraisons = {}): ContratLivraison[] {
  const rang = f.rang_max ? RANGS_TRANSPORT.indexOf(f.rang_max) : -1;
  return p.contrats.filter((c) => {
    if (rang >= 0 && c.rang && RANGS_TRANSPORT.indexOf(c.rang) > rang) return false;
    if (f.donneur && c.donneur !== f.donneur) return false;
    if (f.caisse_max && (c.scu_max_caisse ?? 0) > f.caisse_max) return false;
    if (f.hors_la_loi != null && !!c.hors_la_loi !== f.hors_la_loi) return false;
    return true;
  });
}

export interface Tournee {
  /** Les lieux possibles à l'autre bout, tous retraits ou toutes livraisons confondus. */
  autres: number[];
  /** Un seul lieu possible de ce côté : le contrat y passe à coup sûr. */
  sur: boolean;
  /** Un seul lieu possible à l'autre bout. */
  autre_sur: boolean;
  contrats: ContratLivraison[];
}

/**
 * Les contrats qui peuvent passer par un lieu, regroupés par ce qu'ils ont à l'autre bout.
 * `sens` = 'depart' : contrats qui peuvent retirer ici, groupés par lieux de livraison possibles.
 * Les groupes sûrs des deux côtés d'abord, puis les plus fournis.
 */
export function tournees(p: PaquetLivraisons, lieu: number, sens: Sens, contrats: ContratLivraison[] = p.contrats): Tournee[] {
  const autre: Sens = sens === 'depart' ? 'arrivee' : 'depart';
  const groupes = new Map<string, Tournee>();
  for (const c of contrats) {
    const ici = cote(c, sens);
    if (!ici.some((g) => g.includes(lieu))) continue;
    const autres = unique(cote(c, autre));
    // Sûr : tous les groupes de ce côté qui contiennent le lieu ne contiennent que lui.
    const sur = ici.every((g) => g.length === 1 && g[0] === lieu);
    const cle = `${sur ? 1 : 0}|${autres.join(',')}`;
    const t = groupes.get(cle) ?? { autres, sur, autre_sur: autres.length === 1, contrats: [] };
    t.contrats.push(c);
    groupes.set(cle, t);
  }
  const poids = (t: Tournee) => (t.sur ? 2 : 0) + (t.autre_sur ? 1 : 0);
  return [...groupes.values()].sort((a, b) => poids(b) - poids(a) || b.contrats.length - a.contrats.length || a.autres.length - b.autres.length);
}

export interface LigneContrats {
  titre: string;
  donneur: string | null;
  calibre: string | null;
  rang: string | null;
  scu_max_caisse: number | null;
  marchandises: string[];
  /** Nombre de livraisons (ou de retraits) du contrat le plus chargé de la ligne. */
  arrets: number;
  ids: string[];
}

/** Replie les contrats qui ne diffèrent que par la marchandise : une ligne par titre, donneur, calibre et taille de caisse. */
export function replier(contrats: ContratLivraison[]): LigneContrats[] {
  const lignes = new Map<string, LigneContrats>();
  for (const c of contrats) {
    const cle = [c.titre, c.donneur, c.calibre, c.rang, c.scu_max_caisse].join('|');
    const l = lignes.get(cle) ?? {
      titre: c.titre, donneur: c.donneur ?? null, calibre: c.calibre ?? null, rang: c.rang ?? null, scu_max_caisse: c.scu_max_caisse ?? null, marchandises: [], arrets: 0, ids: [],
    };
    for (const m of c.marchandises ?? []) if (!l.marchandises.includes(m)) l.marchandises.push(m);
    l.arrets = Math.max(l.arrets, c.departs.length + c.arrivees.length);
    l.ids.push(c.id);
    lignes.set(cle, l);
  }
  return [...lignes.values()].sort((a, b) => RANGS_TRANSPORT.indexOf(a.rang ?? '') - RANGS_TRANSPORT.indexOf(b.rang ?? '') || (a.scu_max_caisse ?? 0) - (b.scu_max_caisse ?? 0) || a.titre.localeCompare(b.titre));
}

/** « Iron_Ore » → « Iron Ore », « AgriculturalSupplies » → « Agricultural Supplies » : le nom interne rendu lisible. */
export const nomMarchandise = (m: string) => m.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b[a-z]/g, (x) => x.toUpperCase());

/** Deux contrats peuvent-ils partager un retrait, une livraison ? (un lieu commun parmi leurs lieux possibles) */
export function enCommun(a: ContratLivraison, b: ContratLivraison): { depart: number[]; arrivee: number[] } {
  const commun = (x: number[][], y: number[][]) => unique(x).filter((i) => unique(y).includes(i));
  return { depart: commun(a.departs, b.departs), arrivee: commun(a.arrivees, b.arrivees) };
}
