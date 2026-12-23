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
  /** Le contrat passe ici à coup sûr : au moins un de ses arrêts de ce côté n'a que ce lieu possible. */
  sur: boolean;
  /** Un seul lieu possible à l'autre bout. */
  autre_sur: boolean;
  /** Nombre d'arrêts à l'autre bout, du contrat le plus court au plus long du groupe. */
  arrets_autres: [number, number];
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
    // Sûr : un arrêt au moins n'a que ce lieu possible, même si le contrat s'arrête aussi ailleurs.
    const sur = ici.some((g) => g.length === 1 && g[0] === lieu);
    const n = cote(c, autre).length;
    const cle = `${sur ? 1 : 0}|${autres.join(',')}`;
    const t = groupes.get(cle) ?? { autres, sur, autre_sur: autres.length === 1, arrets_autres: [n, n], contrats: [] };
    t.arrets_autres = [Math.min(t.arrets_autres[0], n), Math.max(t.arrets_autres[1], n)];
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
  /** Volume demandé en SCU, quand le contrat le fixe. */
  scu_total: number | null;
  /** Nombre d'arrêts, retraits et livraisons confondus. */
  arrets: number;
  ids: string[];
}

/** Replie les contrats qui se présentent pareil : une ligne par titre, donneur, calibre, rang, taille de caisse, volume et nombre d'arrêts.
 *  Ceux d'une ligne diffèrent par la marchandise ou par leurs lieux possibles. */
export function replier(contrats: ContratLivraison[]): LigneContrats[] {
  const lignes = new Map<string, LigneContrats>();
  for (const c of contrats) {
    const arrets = c.departs.length + c.arrivees.length;
    const cle = [c.titre, c.donneur, c.calibre, c.rang, c.scu_max_caisse, c.scu_total, arrets].join('|');
    const l = lignes.get(cle) ?? {
      titre: c.titre, donneur: c.donneur ?? null, calibre: c.calibre ?? null, rang: c.rang ?? null, scu_max_caisse: c.scu_max_caisse ?? null, scu_total: c.scu_total ?? null, marchandises: [], arrets, ids: [],
    };
    for (const m of c.marchandises ?? []) if (!l.marchandises.includes(m)) l.marchandises.push(m);
    l.ids.push(c.id);
    lignes.set(cle, l);
  }
  return [...lignes.values()].sort((a, b) => RANGS_TRANSPORT.indexOf(a.rang ?? '') - RANGS_TRANSPORT.indexOf(b.rang ?? '') || (a.scu_max_caisse ?? 0) - (b.scu_max_caisse ?? 0) || a.titre.localeCompare(b.titre) || a.arrets - b.arrets || (a.scu_total ?? 0) - (b.scu_total ?? 0));
}

export const nomLieuLivraison = (l: LieuLivraison) => l.nom_fr ?? l.nom;

/** Code de l'astre écrit à la fin du nom du fichier d'un lieu (« …_pyro5a » → « Pyro5a »), pour départager deux lieux du même nom. */
export function astreDuFichier(l: LieuLivraison): string | null {
  const m = /_(stanton|pyro)(\d[a-f]?)$/.exec(l.id);
  return m ? m[1][0].toUpperCase() + m[1].slice(1) + m[2] : null;
}

// Marchandises en français. Les noms propres (RMC, Stims, Slam…) n'y sont pas : ils restent ceux du jeu.
const MARCHANDISES: Record<string, string> = {
  Tungsten: 'Tungstène', Titanium: 'Titane', Corundum: 'Corindon', Hydrogen: 'Hydrogène', Carbon: 'Carbone', Silicon: 'Silicium', Aluminum: 'Aluminium', Tin: 'Étain',
  Copper: 'Cuivre', Iron: 'Fer', Iodine: 'Iode', Mercury: 'Mercure', Ammonia: 'Ammoniac', Nitrogen: 'Azote', Diamond: 'Diamant', Gold: 'Or', Neon: 'Néon',
  Aluminum_Ore: 'Minerai d’aluminium', Copper_Ore: 'Minerai de cuivre', Iron_Ore: 'Minerai de fer', Titanium_Ore: 'Minerai de titane', Tungsten_Ore: 'Minerai de tungstène',
  Corundum_Raw: 'Corindon brut', Quartz_Raw: 'Quartz brut', Ice_Pressurized: 'Glace pressurisée', Pressurized_Ice: 'Glace pressurisée',
  AgriculturalSupplies: 'Fournitures agricoles', MedicalSupplies: 'Fournitures médicales', ConstructionMaterials: 'Matériaux de construction', ElectronicsEquipment: 'Équipement électronique',
  ProcessedFood: 'Aliments transformés', FreshFood: 'Aliments frais', PlasmaFuel: 'Carburant plasma', QuantumFuel: 'Carburant quantique', HydrogenFuel: 'Carburant hydrogène',
  ShipAmmunition: 'Munitions de vaisseau', Scrap: 'Ferraille', Waste: 'Déchets', DistilledSpirits: 'Spiritueux', GoldenMedmon: 'Médomon doré', VentFilters: 'Filtres de ventilation',
  MoldTreatment: 'Traitement antimoisissure', PartyFavors: 'Articles de fête',
};
/** Nom d'une marchandise en français ; à défaut le nom interne rendu lisible (« RantaDung » → « Ranta Dung »). */
export const nomMarchandise = (m: string) => MARCHANDISES[m] ?? m.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\b[a-z]/g, (x) => x.toUpperCase());

/** Deux contrats peuvent-ils partager un retrait, une livraison ? (un lieu commun parmi leurs lieux possibles) */
export function enCommun(a: ContratLivraison, b: ContratLivraison): { depart: number[]; arrivee: number[] } {
  const commun = (x: number[][], y: number[][]) => unique(x).filter((i) => unique(y).includes(i));
  return { depart: commun(a.departs, b.departs), arrivee: commun(a.arrivees, b.arrivees) };
}

export interface ContratSurRoute {
  contrat: ContratLivraison;
  /** Un retrait tombe à coup sûr dans la zone de départ : tous ses lieux possibles y sont. */
  depart_sur: boolean;
  /** Une livraison tombe à coup sûr dans la zone d'arrivée. */
  arrivee_sur: boolean;
  /** Lieux possibles du retrait le mieux placé (1 quand il est fixé) ; ceux dans la zone d'abord dans `departs_ici`. */
  departs_possibles: number;
  departs_ici: number[];
  arrivees_possibles: number;
  arrivees_ici: number[];
  /** Arrêts du contrat qui ne peuvent tomber ni dans la zone de départ (retraits) ni dans celle d'arrivée (livraisons). */
  arrets_ailleurs: number;
}

/** L'arrêt le mieux placé pour une zone : celui qui y tombe à coup sûr, sinon celui qui a le moins d'autres lieux possibles. */
function meilleurArret(groupes: number[][], zone: Set<number>): { sur: boolean; possibles: number; ici: number[] } | null {
  let mieux: { sur: boolean; possibles: number; ici: number[] } | null = null;
  for (const g of groupes) {
    const ici = g.filter((i) => zone.has(i));
    if (!ici.length) continue;
    const x = { sur: ici.length === g.length, possibles: g.length, ici };
    if (!mieux || Number(x.sur) > Number(mieux.sur) || (x.sur === mieux.sur && x.possibles / x.ici.length < mieux.possibles / mieux.ici.length)) mieux = x;
  }
  return mieux;
}

/**
 * Les contrats qui peuvent se faire sur un trajet : un retrait possible dans la zone de départ et une
 * livraison possible dans la zone d'arrivée. Une zone est un lieu seul ou tous les lieux d'un astre.
 * D'abord ceux dont le trajet est fixé des deux côtés, puis ceux qui ont le moins d'autres tirages possibles.
 */
export function surRoute(p: PaquetLivraisons, depart: Iterable<number>, arrivee: Iterable<number>, contrats: ContratLivraison[] = p.contrats): ContratSurRoute[] {
  const A = new Set(depart), B = new Set(arrivee);
  const trouves: ContratSurRoute[] = [];
  for (const contrat of contrats) {
    const d = meilleurArret(contrat.departs, A), a = meilleurArret(contrat.arrivees, B);
    if (!d || !a) continue;
    const ailleurs = contrat.departs.filter((g) => !g.some((i) => A.has(i))).length + contrat.arrivees.filter((g) => !g.some((i) => B.has(i))).length;
    trouves.push({ contrat, depart_sur: d.sur, arrivee_sur: a.sur, departs_possibles: d.possibles, departs_ici: d.ici, arrivees_possibles: a.possibles, arrivees_ici: a.ici, arrets_ailleurs: ailleurs });
  }
  /** Part des tirages qui tombent sur le trajet, si le serveur tirait au hasard (indicatif : sa règle n'est pas connue). */
  const part = (x: ContratSurRoute) => (x.departs_ici.length / x.departs_possibles) * (x.arrivees_ici.length / x.arrivees_possibles);
  return trouves.sort((x, y) => part(y) - part(x) || x.arrets_ailleurs - y.arrets_ailleurs
    || RANGS_TRANSPORT.indexOf(x.contrat.rang ?? '') - RANGS_TRANSPORT.indexOf(y.contrat.rang ?? '') || (y.contrat.scu_total ?? 0) - (x.contrat.scu_total ?? 0) || x.contrat.titre.localeCompare(y.contrat.titre));
}

/** Les lieux d'un astre ; `lunes` : avec ceux de ses lunes (« Stanton1 » prend « Stanton1a »…). */
export function lieuxDeLAstre(p: PaquetLivraisons, astre: string, lunes = false): number[] {
  return p.lieux.flatMap((l, i) => (l.astre === astre || (lunes && l.astre?.startsWith(astre) && /^[a-f]$/.test(l.astre.slice(astre.length))) ? [i] : []));
}

/** Une zone de départ ou d'arrivée plus large qu'un lieu. */
export interface ZoneLivraison {
  id: string;
  /** `alentours` : une planète, ses lunes et ses points de Lagrange ; `astre` : un seul astre ; `systeme` : tout un système. */
  genre: 'alentours' | 'astre' | 'systeme';
  /** Code de l'astre dans le jeu (« Stanton1 »), ou du système (« Pyro »). */
  code: string;
  lieux: number[];
}

/** Début du code des points de Lagrange de chaque planète de Stanton (« HUR_L1 »). */
const LAGRANGE: Record<string, string> = { Stanton1: 'HUR', Stanton2: 'CRU', Stanton3: 'ARC', Stanton4: 'MIC' };
/** Villes rangées à part par le jeu, rattachées à leur planète. */
const VILLES: Record<string, string> = { Lorville: 'Stanton1' };

/** Les zones qu'on peut choisir à la place d'un lieu : alentours de chaque planète, astres qui ont plusieurs lieux, Pyro entier. */
export function zonesLivraison(p: PaquetLivraisons): ZoneLivraison[] {
  const zones: ZoneLivraison[] = [];
  const codes = [...new Set(p.lieux.map((l) => l.astre).filter((a): a is string => !!a))].sort();
  for (const [planete, prefixe] of Object.entries(LAGRANGE)) {
    const lieux = p.lieux.flatMap((l, i) => (l.astre && (l.astre === planete || new RegExp(`^${planete}[a-f]$`).test(l.astre) || l.astre.startsWith(`${prefixe}_L`) || VILLES[l.astre] === planete) ? [i] : []));
    if (lieux.length > 1) zones.push({ id: `alentours:${planete}`, genre: 'alentours', code: planete, lieux });
  }
  for (const code of codes) {
    const lieux = lieuxDeLAstre(p, code);
    if (lieux.length > 1 && /^Stanton\d[a-f]?$/.test(code)) zones.push({ id: `astre:${code}`, genre: 'astre', code, lieux });
  }
  const pyro = p.lieux.flatMap((l, i) => (l.astre && /^(Pyro|Region[A-D])/.test(l.astre) ? [i] : []));
  if (pyro.length > 1) zones.push({ id: 'systeme:Pyro', genre: 'systeme', code: 'Pyro', lieux: pyro });
  return zones;
}
