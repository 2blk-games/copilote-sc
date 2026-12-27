// Encyclopédie du jeu : un seul index pour chercher un objet, un vaisseau, un matériau, un lieu,
// un contrat ou un plan, en français ou en anglais, et dire où le trouver.
// Aucune valeur de jeu n'est écrite ici : tout vient des paquets donnees/patchs/<version>/
// (catalogue.json, butin.json, gisements.json, carte.json, missions.json). Les prix et les boutiques
// ne sont pas dans les fichiers du jeu : l'app les ajoute avec `ajouterBoutiques` (relevés UEX).
// Ce paquet ne dépend d'aucun autre : il décrit lui-même la part des paquets qu'il lit.

export type GenreFiche = 'objet' | 'vaisseau' | 'materiau' | 'lieu' | 'contrat' | 'plan';
export const GENRES_FICHE: GenreFiche[] = ['objet', 'vaisseau', 'materiau', 'lieu', 'contrat', 'plan'];

export interface Fiche {
  /** Préfixé par le genre : `objet:<uuid du jeu>`, `materiau:ouratite`, `lieu:<id de carte.json>`. */
  id: string;
  genre: GenreFiche;
  nom: string;
  nom_fr: string | null;
  sous_titre: string;
}

type Confiance = 'haute' | 'moyenne' | 'faible';
interface Entete {
  version_jeu: string;
  lu_le: string;
  source: string;
  confiance: Confiance;
}

// ── Formes lues dans les paquets ──────────────────────────────────────────────

export interface ObjetCatalogue {
  id: string;
  classe: string;
  nom: string;
  nom_fr?: string;
  type: string;
  sous_type?: string;
  taille?: number;
  grade?: number;
  fabricant?: string;
  source: string;
  genre: string;
  /** Rangs dans `descriptions`. */
  desc?: number;
  desc_fr?: number;
  equipage?: number;
  role?: string;
  role_fr?: string;
  metier?: string;
  metier_fr?: string;
  dimensions_m?: number[];
}
export interface PaquetCatalogue extends Entete {
  descriptions: string[];
  objets: ObjetCatalogue[];
}

export interface ChoixButin {
  nom: string;
  poids: number;
  objets: string[];
  /** Part de chaque objet dans le choix, quand elles ne sont pas égales. */
  parts_pct?: number[];
}
export interface PaquetButin extends Entete {
  archetypes: { id: string; choix: ChoixButin[] }[];
  tables: { id: string; contexte: string; familles: { archetype: string; part_pct: number }[] }[];
}

type Mode = 'vaisseau' | 'roc' | 'main' | 'cueillette';
export interface PaquetGisements extends Entete {
  gisements: { id: string; mode: Mode; materiau: string; nom: string | null; nom_fr: string | null; rarete?: string | null }[];
  zones: {
    id: string;
    systeme: string;
    genre: string;
    fiche: string | null;
    modes: Partial<Record<Mode, { parts: { gisement: string; materiau: string; part_pct: number }[] }>>;
  }[];
}

export interface LieuCarte {
  id: string;
  nom: string;
  nom_fr?: string;
  genre: string;
  systeme: string;
  fiche?: string;
  autour_de?: string;
  description?: string;
  description_fr?: string;
  services?: string[];
}
export interface PaquetCarte extends Entete {
  astres: LieuCarte[];
  lieux: LieuCarte[];
}

interface NomMission {
  nom: string;
  nom_fr?: string;
}
export interface ContratMission {
  titre: string;
  titre_fr?: string;
  sans_titre?: boolean;
  faction?: string;
  objets?: (NomMission & { quantite?: number })[];
  ids: string[];
  systemes?: string[];
  astres?: string[];
  crimestat_max?: number;
}
export interface PlanMission extends NomMission {
  id: string;
  sans_nom?: boolean;
  fabricant?: string;
  type?: string;
  duree_s?: number;
  recette?: { nom?: string; options: (NomMission & { scu?: number; quantite?: number })[] }[];
}
export interface PaquetMissions extends Entete {
  factions?: Record<string, NomMission>;
  plans: PlanMission[];
  contrats: ContratMission[];
}

export interface Sources {
  catalogue?: PaquetCatalogue;
  butin?: PaquetButin;
  gisements?: PaquetGisements;
  carte?: PaquetCarte;
  missions?: PaquetMissions;
}

/** Un prix relevé dans une boutique. Vient d'une source externe (UEX), jamais des fichiers du jeu. */
export interface Releve {
  /** Identifiant du jeu de l'objet (uuid), quand la source le donne. */
  uuid?: string | null;
  /** Nom anglais de l'objet, pour le rapprocher quand l'uuid manque. */
  nom: string;
  terminal: string;
  /** Où est le terminal, en clair (« Stanton · Hurston · Lorville »). */
  lieu?: string;
  prix_achat?: number;
  prix_vente?: number;
  /** Location d'un vaisseau, prix pour un jour. */
  prix_location?: number;
  /** Date du relevé (ISO). */
  lu_le?: string;
  source: string;
  /** Le relevé est celui d'un vaisseau ou d'un véhicule : il ne se rapproche que d'un véhicule. */
  vehicule?: boolean;
}

/** Une boutique qui vend (ou un loueur qui loue) un article, prête à afficher. */
export interface Vente {
  /** La fiche de l'article : un même modèle se vend sous plusieurs habillages. */
  ficheId: string;
  article: string;
  terminal: string;
  lieu?: string;
  /** aUEC : prix d'achat, ou prix d'un jour de location. */
  prix: number;
  /** Date du relevé (ISO). */
  lu_le?: string;
}

export interface Trouvaille {
  /** `lieu:<id>` de la carte quand on sait le situer, sinon `butin:<table>`, `zone:<id>` ou `boutique:<terminal>`. */
  lieuId: string;
  nom: string;
  genre: 'boutique' | 'butin' | 'gisement';
  /** Butin : chance qu'un tirage de cette table donne l'objet (estimée). Gisement : part des gisements du mode. */
  chance_pct?: number;
  /** aUEC, à l'achat. */
  prix?: number;
  /** Précision courte : mode de récolte, « location », lieu du terminal. */
  detail?: string;
  /** Location d'un vaisseau, aUEC pour un jour. */
  prix_location?: number;
  lu_le?: string;
  source?: string;
}

interface Entree {
  fiche: Fiche;
  /** Noms normalisés où chercher. */
  cles: string[];
  /** L'enregistrement du paquet. */
  brut: unknown;
}

export interface Index {
  version_jeu: string;
  fiches: Fiche[];
  /** Interne. */
  entrees: Entree[];
  parId: Map<string, Entree>;
  /** uuid du jeu → id de fiche (les doublons de même nom mènent à la même fiche). */
  parUuid: Map<string, string>;
  parNom: Map<string, string>;
  /** Les vaisseaux et véhicules, avec et sans leur marque : le Shiv est aussi un couteau. */
  vehiculesParNom: Map<string, string>;
  /** Nom de fichier de l'objet dans le jeu, en minuscules → id de fiche. */
  parClasse: Map<string, string>;
  boutiques: Map<string, Releve[]>;
  /** Véhicules vendus ou loués que le catalogue du patch ne connaît pas sous ce nom : nom donné par la source → relevés. */
  vehiculesSansFiche: Map<string, Releve[]>;
  sources: Sources;
  butinParObjet: Map<string, { table: string; contexte: string; chance: number }[]> | null;
}

/** Minuscules sans accents ni ponctuation : « Béryl (brut) » et « beryl brut » se valent. */
export const normaliser = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const GENRE_OBJET: Record<string, string> = {
  arme: 'Arme',
  accessoire: "Accessoire d'arme",
  outil: 'Outil',
  consommable: 'Consommable',
  armure: 'Armure',
  vetement: 'Vêtement',
  arme_vaisseau: 'Arme de vaisseau',
  composant: 'Composant de vaisseau',
  minage: 'Équipement de minage',
  peinture: 'Peinture',
  vaisseau: 'Vaisseau',
  vehicule: 'Véhicule terrestre',
  divers: 'Objet',
};
const GENRE_LIEU: Record<string, string> = {
  etoile: 'Étoile',
  planete: 'Planète',
  lune: 'Lune',
  ville: 'Ville',
  station: 'Station',
  portail: 'Portail de saut',
  lagrange: 'Point de Lagrange',
  amas: "Amas d'astéroïdes",
  antenne: 'Antenne de communication',
  base_asteroide: 'Base sur astéroïde',
  avant_poste: 'Avant-poste',
  centre: 'Centre de distribution',
  bunker: 'Bunker',
  securite: 'Poste de sécurité',
  abri: 'Abri',
  planque: 'Planque',
  depot: 'Dépôt',
  village: 'Village',
  colonie: 'Colonie',
  installation: 'Installation',
  course: 'Circuit de course',
  region: 'Région',
  groupe: 'Groupe de lieux',
  hub: 'Hub',
};
const RARETE_FR: Record<string, string> = { common: 'courant', uncommon: 'peu courant', rare: 'rare', epic: 'épique', legendary: 'légendaire' };
/** Lignes d'une description qui répètent ce que la fiche dit déjà. */
const REDITES = /^(manufacturer|fabricant|constructeur|focus|fonctions?|size|taille)$/i;
const MODE_FR: Record<Mode, string> = { vaisseau: 'en vaisseau', roc: 'en véhicule (ROC)', main: 'à la main', cueillette: 'à cueillir' };
const SYSTEME_FR: Record<string, string> = { stanton: 'Stanton', pyro: 'Pyro', nyx: 'Nyx' };
const maj = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const joindre = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ');

/** Construit l'index. Chaque paquet est facultatif : l'index contient ce qu'on lui donne. */
export function creerIndex(sources: Sources): Index {
  const entrees: Entree[] = [];
  const parUuid = new Map<string, string>();
  const parNom = new Map<string, string>();
  const vehiculesParNom = new Map<string, string>();
  const parClasse = new Map<string, string>();
  const ajouter = (fiche: Fiche, brut: unknown, autres: (string | null | undefined)[] = []) => {
    const cles = [...new Set([fiche.nom, fiche.nom_fr, ...autres].filter((x): x is string => !!x).map(normaliser))].filter(Boolean);
    entrees.push({ fiche, cles, brut });
  };

  // Objets et vaisseaux. Plusieurs enregistrements du jeu portent le même nom (145 « Remote Turret ») :
  // on n'en garde qu'une fiche, et tous leurs identifiants y mènent.
  const vus = new Map<string, string>();
  for (const o of sources.catalogue?.objets ?? []) {
    const vehicule = o.genre === 'vaisseau' || o.genre === 'vehicule';
    const genre: GenreFiche = vehicule ? 'vaisseau' : 'objet';
    const cle = [o.genre, normaliser(o.nom), o.taille ?? '', o.fabricant ?? ''].join('|');
    const deja = vus.get(cle);
    if (deja) {
      parUuid.set(o.id, deja);
      parClasse.set(o.classe.toLowerCase(), deja);
      continue;
    }
    const id = `${genre}:${o.id}`;
    vus.set(cle, id);
    parUuid.set(o.id, id);
    parClasse.set(o.classe.toLowerCase(), id);
    if (!parNom.has(normaliser(o.nom))) parNom.set(normaliser(o.nom), id);
    // Les sources externes nomment un vaisseau sans sa marque (« Cutlass Black »).
    const sansMarque = vehicule ? normaliser(o.nom.split(' ').slice(1).join(' ')) : '';
    if (sansMarque && !parNom.has(sansMarque)) parNom.set(sansMarque, id);
    if (vehicule) for (const n of [normaliser(o.nom), sansMarque]) if (n && !vehiculesParNom.has(n)) vehiculesParNom.set(n, id);
    const taille = o.taille && !vehicule && o.genre !== 'armure' && o.genre !== 'vetement' && o.genre !== 'peinture' ? `taille ${o.taille}` : null;
    const sous_titre = vehicule
      ? joindre(GENRE_OBJET[o.genre], o.fabricant, roleDe(o))
      : joindre(GENRE_OBJET[o.genre] ?? 'Objet', o.fabricant, taille);
    // Un vaisseau se cherche sans sa marque : « gladius » pour « Aegis Gladius ».
    ajouter({ id, genre, nom: o.nom, nom_fr: o.nom_fr ?? null, sous_titre }, o, vehicule ? [o.nom.split(' ').slice(1).join(' ')] : []);
  }

  // Matériaux : un par identifiant, avec ses modes de récolte.
  const mats = new Map<string, { nom: string; nom_fr: string | null; modes: Mode[]; rarete: string | null }>();
  for (const g of sources.gisements?.gisements ?? []) {
    const m = mats.get(g.materiau);
    if (!m) mats.set(g.materiau, { nom: g.nom ?? maj(g.materiau), nom_fr: g.nom_fr, modes: [g.mode], rarete: g.rarete ?? null });
    else {
      if (!m.modes.includes(g.mode)) m.modes.push(g.mode);
      m.nom_fr ??= g.nom_fr;
    }
  }
  for (const [id, m] of mats)
    ajouter(
      { id: `materiau:${id}`, genre: 'materiau', nom: m.nom, nom_fr: m.nom_fr, sous_titre: joindre('Matériau', m.modes.map((x) => MODE_FR[x]).join(', ')) },
      { id, ...m },
      [id],
    );

  // Lieux de la carte.
  const lieux = [...(sources.carte?.astres ?? []), ...(sources.carte?.lieux ?? [])];
  const nomLieu = new Map(lieux.map((l) => [l.id, l.nom]));
  for (const l of lieux)
    ajouter(
      {
        id: `lieu:${l.id}`,
        genre: 'lieu',
        nom: l.nom,
        nom_fr: l.nom_fr ?? null,
        sous_titre: joindre(GENRE_LIEU[l.genre] ?? 'Lieu', l.autour_de ? nomLieu.get(l.autour_de) : null, SYSTEME_FR[l.systeme] ?? l.systeme),
      },
      l,
    );

  // Contrats à récompense et plans de fabrication.
  const factions = sources.missions?.factions ?? {};
  for (const c of sources.missions?.contrats ?? []) {
    if (c.sans_titre || !c.ids?.length) continue;
    ajouter(
      {
        id: `contrat:${c.ids[0]}`,
        genre: 'contrat',
        nom: c.titre,
        nom_fr: c.titre_fr ?? null,
        sous_titre: joindre('Contrat', c.faction ? (factions[c.faction]?.nom ?? null) : null, (c.systemes ?? []).map((s) => SYSTEME_FR[s] ?? s).join(', ')),
      },
      c,
    );
  }
  for (const p of sources.missions?.plans ?? []) {
    if (p.sans_nom) continue;
    ajouter({ id: `plan:${p.id}`, genre: 'plan', nom: p.nom, nom_fr: p.nom_fr ?? null, sous_titre: joindre('Plan de fabrication', p.fabricant) }, p);
  }

  const version = sources.catalogue?.version_jeu ?? sources.carte?.version_jeu ?? sources.gisements?.version_jeu ?? sources.missions?.version_jeu ?? '';
  return {
    version_jeu: version,
    fiches: entrees.map((e) => e.fiche),
    entrees,
    parId: new Map(entrees.map((e) => [e.fiche.id, e])),
    parUuid,
    parNom,
    vehiculesParNom,
    parClasse,
    boutiques: new Map(),
    vehiculesSansFiche: new Map(),
    sources,
    butinParObjet: null,
  };
}

// ── Recherche ─────────────────────────────────────────────────────────────────

const POIDS_GENRE: Record<GenreFiche, number> = { materiau: 8, vaisseau: 6, lieu: 4, objet: 2, contrat: 0, plan: -2 };

/** Distance d'édition, arrêtée dès qu'elle dépasse `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      ligne.push(v);
      if (v < mini) mini = v;
    }
    if (mini > max) return max + 1;
    avant = ligne;
  }
  return avant[b.length];
}

function noteCle(cle: string, q: string, mots: string[]): number {
  if (cle === q) return 100;
  if (cle.startsWith(q)) return 80;
  const motsCle = cle.split(' ');
  if (mots.every((m) => motsCle.some((c) => c.startsWith(m)))) return cle.includes(q) ? 65 : 60;
  if (mots.every((m) => cle.includes(m))) return 30;
  return 0;
}

function noteFloue(cle: string, mots: string[]): number {
  const motsCle = cle.split(' ');
  let total = 0;
  for (const m of mots) {
    const max = m.length >= 8 ? 2 : m.length >= 4 ? 1 : 0;
    let mieux = max + 1;
    for (const c of motsCle) {
      if (c.startsWith(m)) {
        mieux = 0;
        break;
      }
      if (!max) continue;
      // On compare aussi au début du mot, pour tolérer une faute dans une saisie inachevée.
      const d = Math.min(distance(m, c, max), c.length > m.length ? distance(m, c.slice(0, m.length), max) : max + 1);
      if (d < mieux) mieux = d;
    }
    if (mieux > max) return 0;
    total += mieux;
  }
  return Math.max(5, 25 - 5 * total);
}

export interface OptionsRecherche {
  genres?: GenreFiche[];
  max?: number;
}

/** Cherche dans toutes les fiches, en français ou en anglais, sans tenir compte des accents ; tolère une faute de frappe. Le meilleur d'abord. */
export function chercher(index: Index, texte: string, options: OptionsRecherche = {}): { fiche: Fiche; note: number }[] {
  const q = normaliser(texte);
  if (!q) return [];
  const mots = q.split(' ');
  const max = options.max ?? 30;
  const genres = options.genres?.length ? new Set(options.genres) : null;
  const trouves: { fiche: Fiche; note: number }[] = [];
  const noter = (floue: boolean) => {
    for (const e of index.entrees) {
      if (genres && !genres.has(e.fiche.genre)) continue;
      let note = 0;
      let longueur = 0;
      for (const cle of e.cles) {
        const n = floue ? noteFloue(cle, mots) : noteCle(cle, q, mots);
        if (n > note) {
          note = n;
          longueur = cle.length;
        }
      }
      if (!note) continue;
      // À note égale : le genre le plus attendu, puis le nom le plus court.
      const peinture = e.fiche.genre === 'objet' && (e.brut as ObjetCatalogue).genre === 'peinture' ? -6 : 0;
      trouves.push({ fiche: e.fiche, note: note + POIDS_GENRE[e.fiche.genre] + peinture - Math.min(longueur, 40) / 20 });
    }
  };
  noter(false);
  if (trouves.length < 3 && q.length >= 4) {
    const stricts = new Set(trouves.map((t) => t.fiche.id));
    const avant = trouves.length;
    noter(true);
    for (let i = trouves.length - 1; i >= avant; i--) if (stricts.has(trouves[i].fiche.id)) trouves.splice(i, 1);
  }
  trouves.sort((a, b) => b.note - a.note || a.fiche.nom.localeCompare(b.fiche.nom));
  return trouves.slice(0, max);
}

// ── Boutiques (relevés externes) ──────────────────────────────────────────────

/** La fiche d'un relevé. Un vaisseau se reconnaît d'abord à son nom : UEX donne parfois l'identifiant d'un modèle voisin. */
function ficheDuReleve(index: Index, r: Releve): string | undefined {
  const nom = normaliser(r.nom), parUuid = r.uuid ? index.parUuid.get(r.uuid) : undefined;
  // UEX ajoute parfois le genre au nom : « Nova Tank » pour le Nova.
  if (r.vehicule) return index.vehiculesParNom.get(nom) ?? parUuid ?? index.vehiculesParNom.get(nom.replace(/ tank$/, ''));
  return parUuid ?? index.parNom.get(nom);
}

/** Range des relevés de prix sous les fiches qu'ils concernent, par identifiant du jeu et par nom. Rend le nombre de relevés rangés. */
export function ajouterBoutiques(index: Index, releves: Releve[]): number {
  let ranges = 0;
  for (const r of releves) {
    const id = ficheDuReleve(index, r);
    if (!id) {
      if (r.vehicule) index.vehiculesSansFiche.set(r.nom, [...(index.vehiculesSansFiche.get(r.nom) ?? []), r]);
      continue;
    }
    const liste = index.boutiques.get(id) ?? [];
    liste.push(r);
    index.boutiques.set(id, liste);
    ranges++;
  }
  return ranges;
}

/** Oublie les relevés (avant d'en charger de plus récents). */
export function viderBoutiques(index: Index) {
  index.boutiques.clear();
  index.vehiculesSansFiche.clear();
}

const PREFIXES = new WeakMap<Index, Map<string, { genre: string; ficheId: string }[]>>();
/** Les objets rangés sous leur nom de fichier et sous chacun de ses débuts : « a_b_01_red » se trouve aussi par « a_b_01 ». */
function parPrefixe(index: Index) {
  let m = PREFIXES.get(index);
  if (m) return m;
  m = new Map();
  for (const o of index.sources.catalogue?.objets ?? []) {
    const ficheId = index.parUuid.get(o.id);
    if (!ficheId) continue;
    const classe = o.classe.toLowerCase();
    for (let fin = classe.length; fin > 0; fin = classe.lastIndexOf('_', fin - 1)) {
      const cle = classe.slice(0, fin), liste = m.get(cle);
      if (liste) liste.push({ genre: o.genre, ficheId });
      else m.set(cle, [{ genre: o.genre, ficheId }]);
    }
  }
  PREFIXES.set(index, m);
  return m;
}

/**
 * Les fiches d'un objet désigné par son nom de fichier dans le jeu (« behr_rifle_ballistic_01 »).
 * `habillages` : le genre voulu, pour réunir aussi les couleurs et éditions du modèle, sans ses chargeurs ni ses accessoires.
 */
export function fichesDeClasse(index: Index, classe: string, habillages?: string): string[] {
  const cle = classe.toLowerCase();
  if (habillages) return [...new Set((parPrefixe(index).get(cle) ?? []).filter((x) => x.genre === habillages).map((x) => x.ficheId))];
  const id = index.parClasse.get(cle);
  return id ? [id] : [];
}

/** Où acheter (ou louer) ces articles : le moins cher d'abord, puis le relevé le plus récent. */
export function ventes(index: Index, ficheIds: string[], quoi: 'achat' | 'location' = 'achat'): Vente[] {
  return rangerVentes([...new Set(ficheIds)].flatMap((id) => {
    const fiche = index.parId.get(id)?.fiche;
    return fiche ? versVentes(index.boutiques.get(id) ?? [], id, fiche.nom_fr ?? fiche.nom, quoi) : [];
  }));
}

const versVentes = (releves: Releve[], ficheId: string, article: string, quoi: 'achat' | 'location'): Vente[] =>
  releves.flatMap((r) => {
    const prix = quoi === 'achat' ? r.prix_achat : r.prix_location;
    return prix ? [{ ficheId, article, terminal: r.terminal, lieu: r.lieu, prix, lu_le: r.lu_le }] : [];
  });
const rangerVentes = (v: Vente[]) => v.sort((a, b) => a.prix - b.prix || (b.lu_le ?? '').localeCompare(a.lu_le ?? ''));

/** Un vaisseau ou un véhicule au sol qu'on peut acheter ou louer en jeu. */
export interface OffreVehicule {
  id: string;
  nom: string;
  /** Nom anglais, quand le français affiché en diffère (« ROC » pour « Greycat (RéMAD) »). */
  nom_en?: string;
  /** Nom de fichier dans le jeu ; absent si le catalogue ne connaît pas ce véhicule. */
  classe?: string;
  genre?: 'vaisseau' | 'vehicule';
  role?: string;
  achats: Vente[];
  locations: Vente[];
}

/** Tout ce qui s'achète ou se loue d'après les relevés, vaisseaux et véhicules au sol, par ordre alphabétique. */
export function offresVehicules(index: Index): OffreVehicule[] {
  const sortie: OffreVehicule[] = [];
  for (const [id, releves] of index.boutiques) {
    const e = index.parId.get(id);
    if (e?.fiche.genre !== 'vaisseau') continue;
    const o = e.brut as ObjetCatalogue, nom = e.fiche.nom_fr ?? e.fiche.nom;
    sortie.push({ id, nom, nom_en: normaliser(nom) === normaliser(e.fiche.nom) ? undefined : e.fiche.nom, classe: o.classe, genre: o.genre as 'vaisseau' | 'vehicule', role: roleDe(o),
      achats: rangerVentes(versVentes(releves, id, nom, 'achat')), locations: rangerVentes(versVentes(releves, id, nom, 'location')) });
  }
  for (const [nom, releves] of index.vehiculesSansFiche)
    sortie.push({ id: `uex:${nom}`, nom, achats: rangerVentes(versVentes(releves, `uex:${nom}`, nom, 'achat')), locations: rangerVentes(versVentes(releves, `uex:${nom}`, nom, 'location')) });
  return sortie.filter((o) => o.achats.length || o.locations.length).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

// ── Butin ─────────────────────────────────────────────────────────────────────

const MOTS_BUTIN: Record<string, string> = {
  container: 'caisse',
  actor: 'PNJ',
  npc: 'PNJ',
  weapons: 'armes',
  weapon: 'armes',
  armour: 'armures',
  armor: 'armures',
  medical: 'médical',
  food: 'nourriture',
  generic: 'divers',
  mining: 'minage',
  repair: 'réparation',
  clothing: 'vêtements',
  undersuit: 'sous-combinaisons',
  personal: 'effets personnels',
  harvestable: 'récoltes',
  harvestables: 'récoltes',
  antiques: 'antiquités',
  ammo: 'munitions',
  small: 'petite',
  medium: 'moyenne',
  large: 'grande',
  common: 'courant',
  uncommon: 'peu courant',
  rare: 'rare',
  legendary: 'légendaire',
  rifle: 'fusil',
  sniper: "tireur d'élite",
  shotgun: 'fusil à pompe',
  helmet: 'casque',
  backpack: 'sac à dos',
  core: 'torse',
  arms: 'bras',
  legs: 'jambes',
  event: 'événement',
  elite: 'élite',
  prisoner: 'prisonnier',
  prison: 'prison',
  derelict: 'épave',
  salvage: 'récupération',
  tools: 'outils',
  drugs: 'drogues',
  survival: 'survie',
  military: 'militaire',
  consumables: 'consommables',
  scrap: 'ferraille',
  loot: '',
  stash: 'cache',
  soo: 'lieux de combat',
  cz: 'zone contestée',
  contestedzones: 'zones contestées',
  dc: 'centre de distribution',
  ugf: 'bunker',
  grade: 'niveau',
  asddelving: 'laboratoire ASD',
  stormbreaker: 'Stormbreaker',
  orbageddon: 'Orbageddon',
  ageddons: 'Orbageddon',
  councilscrip: 'bons du Council',
  uniqueitem: 'objet unique',
  template: '',
  gen: '',
  test: '',
  lmg: 'mitrailleuse',
  smg: 'pistolet-mitrailleur',
  glauncher: 'lance-grenades',
  generalloot: 'butin divers',
  firepower: 'puissance de feu',
  resources: 'ressources',
  largeammo: 'grosses munitions',
  superheavysuit: 'armure très lourde',
  weaponscache: "cache d'armes",
  antiquesandstuff: 'antiquités et divers',
  jumptown: 'Jumptown',
  contrabandpico: 'contrebande Pico',
  crystalderelict: 'épave aux cristaux',
  miningderelict: 'épave minière',
  ammoandmedics: 'munitions et soins',
  outpost: 'avant-poste',
  securityoutpost: 'avant-poste de sécurité',
  drinks: 'boissons',
  glowsticks: 'bâtons lumineux',
  acepilot: 'as du pilotage',
  common0: 'courant',
  boss: 'chef',
  rockcracker: 'Rockcracker',
  rockcrackermultitool: 'outil Rockcracker',
  keycard: "carte d'accès",
  wtndecryptionkeycard: 'carte de décryptage',
  artkelvin: 'Art Kelvin',
  mendoren: 'Mendoren',
  remykettle: 'Remy Kettle',
  juggernaut: 'Juggernaut',
  fullarmour: 'armure complète',
  jacket: 'veste',
  radiationmedication: 'traitement contre les radiations',
  welcometonyx: 'Bienvenue à Nyx',
  corpse: 'cadavre',
  andrandomloot: 'et butin divers',
  highchance: 'bonne chance',
  withrarechance: 'avec une chance de rare',
  kopion: 'Kopion',
  firerat: 'Fire Rat',
  horizon: 'Horizon',
  xenothreat: 'XenoThreat',
  junk: 'bric-à-brac',
  soldier: 'soldat',
  derelictcommon: 'courant',
  derelictuncommon: 'peu courant',
  derelictrare: 'rare',
  derelicttest: 'essai',
};
const CONTEXTE_FR: Record<string, string> = {
  contestedzone: 'Zone contestée',
  'contestedzone/npc': 'Zone contestée, PNJ',
  derelict: 'Épave',
  distributioncenters: 'Centre de distribution',
  ugf: 'Bunker',
  animals: 'Animal',
};

/** Nom lisible d'une table de butin. Le jeu ne leur donne pas de nom : on traduit leur identifiant. */
export function nomTable(id: string, contexte = ''): string {
  const mots = id
    .replace(/^v3loottable_|^loottable_/, '')
    .split(/[_-]+/)
    .filter((m) => m && !/^\d+$/.test(m))
    .map((m) => MOTS_BUTIN[m] ?? m)
    .filter(Boolean);
  return joindre(CONTEXTE_FR[contexte], maj(mots.join(' ')));
}

function butinParObjet(index: Index) {
  return (index.butinParObjet ??= chancesButin(index, (uuid) => index.parUuid.get(uuid)));
}

/** Chances de butin, table par table, cumulées sous la clé que `cleDe` donne à chaque objet. */
function chancesButin(index: Index, cleDe: (uuid: string) => string | undefined) {
  const sortie = new Map<string, { table: string; contexte: string; chance: number }[]>();
  const butin = index.sources.butin;
  if (butin) {
    // Chance, dans une famille, de tirer chaque objet : part du choix × part de l'objet dans le choix.
    const parArchetype = new Map<string, Map<string, number>>();
    for (const a of butin.archetypes) {
      const total = a.choix.reduce((s, c) => s + c.poids, 0);
      const chances = new Map<string, number>();
      for (const c of a.choix) {
        if (!total || !c.objets.length) continue;
        c.objets.forEach((uuid, i) => {
          const fiche = cleDe(uuid);
          if (!fiche) return;
          const part = c.parts_pct ? c.parts_pct[i] / 100 : 1 / c.objets.length;
          chances.set(fiche, (chances.get(fiche) ?? 0) + (c.poids / total) * part);
        });
      }
      parArchetype.set(a.id, chances);
    }
    for (const t of butin.tables) {
      const cumul = new Map<string, number>();
      for (const f of t.familles)
        for (const [fiche, chance] of parArchetype.get(f.archetype) ?? []) cumul.set(fiche, (cumul.get(fiche) ?? 0) + (f.part_pct / 100) * chance);
      for (const [fiche, chance] of cumul) {
        const liste = sortie.get(fiche) ?? [];
        liste.push({ table: t.id, contexte: t.contexte, chance });
        sortie.set(fiche, liste);
      }
    }
  }
  return sortie;
}

// ── Où trouver ────────────────────────────────────────────────────────────────

const arrondi = (x: number) => (x >= 10 ? Math.round(x) : x >= 1 ? Math.round(x * 10) / 10 : Math.round(x * 100) / 100);

/** Où acheter, louer, ramasser ou miner ce que décrit la fiche. Boutiques d'abord (moins cher d'abord), puis butin et gisements (meilleure chance d'abord). */
export function ouTrouver(index: Index, id: string): Trouvaille[] {
  return trouver(index, id, index.boutiques.get(id) ?? [], () => butinParObjet(index).get(id) ?? []);
}

/**
 * Où trouver exactement cet objet du jeu. Une fiche réunit les objets de même nom ; une mission, elle,
 * n'accepte que le sien (deux « Berry Blend Smoothie » existent, un seul convient à Wikelo).
 */
export function ouTrouverObjet(index: Index, uuid: string): Trouvaille[] {
  const id = index.parUuid.get(uuid);
  if (!id) return [];
  const releves = (index.boutiques.get(id) ?? []).filter((r) => !r.uuid || r.uuid === uuid);
  return trouver(index, id, releves, () => chancesButin(index, (u) => (u === uuid ? u : undefined)).get(uuid) ?? []);
}

/** Les autres objets du jeu qui portent le même nom sur la même fiche : le mauvais est facile à acheter. */
export function aDesHomonymes(index: Index, uuid: string): boolean {
  const id = index.parUuid.get(uuid);
  if (!id) return false;
  for (const [autre, fiche] of index.parUuid) if (fiche === id && autre !== uuid) return true;
  return false;
}

function trouver(index: Index, id: string, releves: Releve[], butin: () => { table: string; contexte: string; chance: number }[]): Trouvaille[] {
  const e = index.parId.get(id);
  if (!e) return [];
  const sortie: Trouvaille[] = [];

  const boutiques = releves
    .filter((r) => r.prix_achat || r.prix_location)
    .sort((a, b) => (a.prix_achat || Infinity) - (b.prix_achat || Infinity) || (a.prix_location || 0) - (b.prix_location || 0));
  for (const r of boutiques)
    sortie.push({
      lieuId: `boutique:${normaliser(r.terminal).replace(/ /g, '-')}`,
      nom: r.terminal,
      genre: 'boutique',
      ...(r.prix_achat ? { prix: r.prix_achat } : {}),
      ...(r.prix_location ? { prix_location: r.prix_location } : {}),
      detail: joindre(!r.prix_achat && r.prix_location ? 'location' : null, r.lieu),
      lu_le: r.lu_le,
      source: r.source,
    });

  if (e.fiche.genre === 'materiau') {
    const materiau = id.slice('materiau:'.length);
    const astres = new Map((index.sources.carte?.astres ?? []).filter((a) => a.fiche).map((a) => [a.fiche as string, a]));
    const lignes: Trouvaille[] = [];
    for (const z of index.sources.gisements?.zones ?? [])
      for (const [mode, groupe] of Object.entries(z.modes) as [Mode, { parts: { materiau: string; part_pct: number }[] }][]) {
        const part = groupe.parts.filter((p) => p.materiau === materiau).reduce((s, p) => s + p.part_pct, 0);
        if (!part) continue;
        const astre = z.fiche ? astres.get(z.fiche) : undefined;
        lignes.push({
          lieuId: astre ? `lieu:${astre.id}` : `zone:${z.id}`,
          nom: astre ? astre.nom : nomZone(z.id, z.systeme),
          genre: 'gisement',
          chance_pct: arrondi(part),
          detail: MODE_FR[mode],
          source: 'fichiers du jeu',
        });
      }
    sortie.push(...lignes.sort((a, b) => (b.chance_pct ?? 0) - (a.chance_pct ?? 0)));
  } else if (e.fiche.genre === 'objet') {
    const lignes = butin().map(
      (b): Trouvaille => ({
        lieuId: `butin:${b.table}`,
        nom: nomTable(b.table, b.contexte),
        genre: 'butin',
        chance_pct: arrondi(b.chance * 100),
        source: 'fichiers du jeu',
      }),
    );
    sortie.push(...lignes.filter((l) => (l.chance_pct ?? 0) > 0).sort((a, b) => (b.chance_pct ?? 0) - (a.chance_pct ?? 0)));
  }
  return sortie;
}

const ZONES_FR: [RegExp, string][] = [
  [/aaronhalo/, "Halo d'Aaron"],
  [/stanton2c_belt/, 'Ceinture de Yela'],
  [/glaciemring/, 'Anneau Glaciem'],
  [/keegerbelt/, 'Ceinture de Keeger'],
  [/akirocluster/, 'Amas Akiro'],
  [/deepspaceasteroids/, "Astéroïdes de l'espace profond"],
  [/lagrange_occupied/, 'Points de Lagrange occupés'],
  [/lagrange_([a-g])$/, 'Points de Lagrange, type $1'],
  [/resourcerush_gold_highdensity/, "Ruée vers l'or, forte densité"],
  [/resourcerush_gold/, "Ruée vers l'or"],
  [/asteroidcluster_low_yield/, "Amas d'astéroïdes, faible rendement"],
  [/asteroidcluster_medium_yield/, "Amas d'astéroïdes, rendement moyen"],
  [/cool0?(\d)/, 'Champ froid $1'],
  [/warm0?(\d)/, 'Champ chaud $1'],
];
/** Nom lisible d'un champ d'astéroïdes que la carte ne situe pas. */
export function nomZone(id: string, systeme: string): string {
  for (const [motif, nom] of ZONES_FR) {
    const m = id.match(motif);
    if (m) return `${nom.replace('$1', (m[1] ?? '').toUpperCase())} (${SYSTEME_FR[systeme] ?? systeme})`;
  }
  return `${id.replace(/^hpp_/, '').replace(/_/g, ' ')} (${SYSTEME_FR[systeme] ?? systeme})`;
}

/** Le rôle d'un vaisseau en français. Le jeu en laisse quelques-uns en anglais : on les compose avec les mots des autres. */
const ROLES_FR: Record<string, string> = {
  starter: 'Débutant', 'light fighter': 'Chasseur léger', 'medium fighter': 'Chasseur moyen', 'heavy fighter': 'Chasseur lourd', bomber: 'Bombardier', 'light freight': 'Transport léger',
  'medium freight': 'Transport moyen', 'light mining': 'Exploitation minière légère', 'light salvage': 'Recyclage léger', 'medium salvage': 'Recyclage moyen', 'light refueling': 'Ravitaillement léger',
  gunship: 'Canonnière volante', 'heavy gunship': 'Canonnière volante lourde', generalist: 'Polyvalent', modular: 'Modulaire', 'anti-air': 'Antiaérien', 'anti-vehicle': 'Antichar',
  'light tank': 'Char léger', 'heavy tank': 'Char lourd', 'heavy dropship': 'Navette lourde', 'light carrier': 'Porte-vaisseaux léger', 'snub carrier': 'Porte-chasseurs', recovery: 'Récupération', cleaning: 'Nettoyage',
};
const roleDe = (o: ObjetCatalogue) => o.role_fr ?? o.role?.split(' / ').map((r) => ROLES_FR[r.toLowerCase()] ?? r).join(' / ');

// ── Détail d'une fiche ────────────────────────────────────────────────────────

/** Sépare les lignes « Clé: valeur » du début d'une description du jeu et le texte qui suit. */
export function lireDescription(texte: string | undefined): { caracteristiques: [string, string][]; texte: string } {
  const caracteristiques: [string, string][] = [];
  const reste: string[] = [];
  for (const ligne of (texte ?? '').replace(/\\n/g, '\n').split('\n')) {
    const m = !reste.length && ligne.match(/^([^:.!?]{2,40})\s?:\s*(\S.{0,80})$/);
    if (m) caracteristiques.push([m[1].trim(), m[2].trim()]);
    else if (ligne.trim() || reste.length) reste.push(ligne.trim());
  }
  return { caracteristiques, texte: reste.join('\n').trim() };
}

/**
 * Quand le jeu n'a pas de description française, ses lignes « Clé: valeur » arrivent en anglais :
 * on les redit avec les mots que le jeu emploie dans ses descriptions françaises.
 */
const LIBELLES_FR: Record<string, string> = {
  'item type': 'Type', type: 'Type', class: 'Classe', 'damage reduction': 'Réduction des dégâts', 'temp. rating': 'Amplitude thermique',
  'radiation protection': 'Radioprotection', 'radiation scrub rate': 'Taux de dissipation des radiations', 'carrying capacity': 'Capacité de stockage',
  'effective range': 'Portée pratique', attachments: 'Accessoires', 'rate of fire': 'Cadence de tir', 'fire rate': 'Cadence de tir', backpacks: 'Sacs à dos',
  'magazine size': 'Capacité du chargeur', magazine: 'Chargeur', effects: 'Effets', effect: 'Effet', 'core compatibility': 'Compatibilité cuirasse',
  ndr: 'V.N.', hei: 'I.H.', 'battery size': 'Capacité de la batterie', battery: 'Batterie', 'attachment point': 'Point d’attache',
  'g-force tolerance': 'Tolérance aux G', 'tracking signal': 'Signal de pistage', 'aim time': 'Temps de visée', capacity: 'Capacité',
  magnification: 'Grossissement', zoom: 'Grossissement', 'optimal charge window size': 'Fenêtre de charge optimale', instability: 'Instabilité',
  'laser instability': 'Instabilité', resistance: 'Résistance', 'mining laser power': 'Puissance du laser', 'extraction laser power': 'Puissance d’extraction',
  'visual recoil': 'Recul visuel', 'aim recoil': 'Recul en visée', 'recoil time': 'Durée du recul', 'inert material level': 'Matière inerte',
  'backpack compatibility': 'Sacs à dos compatibles', 'optimal range': 'Portée optimale', 'maximum range': 'Portée maximale', 'max range': 'Portée maximale',
  'max angle': 'Angle maximal', spread: 'Dispersion', 'module slots': 'Emplacements de module', 'optimal charge window rate': 'Vitesse de la fenêtre de charge',
  'optimal charge rate': 'Taux de charge optimale', 'audible range': 'Portée sonore', damage: 'Dégâts', 'damage type': 'Type de dégâts', rockets: 'Roquettes',
  duration: 'Durée', uses: 'Utilisations', 'projectile speed': 'Vitesse du projectile', parallax: 'Parallaxe', 'full strength distance': 'Distance à pleine puissance',
};
const VALEURS_FR: Record<string, string> = {
  ballistic: 'Balistique', civilian: 'Civile', military: 'Militaire', industrial: 'Industrielle', stealth: 'Furtivité', competition: 'Compétition',
  'energy (laser)': 'Laser', 'energy (electron)': 'Électrons', 'energy (plasma)': 'Plasma', none: 'aucun', all: 'Tous', light: 'Légers', medium: 'Intermédiaires', heavy: 'Lourds',
  'assault rifle': "Fusil d'assaut", 'sniper rifle': 'Fusil de précision', shotgun: 'Fusil à pompe', pistol: 'Pistolet', smg: 'Pistolet-mitrailleur', lmg: 'Mitrailleuse',
  'heavy armor': 'Armure lourde', 'medium armor': 'Armure intermédiaire', 'light armor': 'Armure légère', 'power plant': 'Générateur', cooler: 'Refroidisseur',
  'shield generator': 'Générateur de bouclier', 'quantum drive': 'Moteur quantique', infrared: 'Infrarouge', electromagnetic: 'Électromagnétique', 'cross section': 'Surface équivalente',
  'integrated battery': 'Batterie intégrée', optic: 'Viseur', barrel: 'Canon', underbarrel: 'Sous le canon', dehydrating: 'déshydratant', 'hyper-metabolic': 'hypermétabolique',
  energizing: 'énergisant', kinetic: 'Cinétique', undersuit: 'Sous-combinaison', 'heavy backpack': 'Sac à dos lourd', 'medium backpack': 'Sac à dos moyen', 'light backpack': 'Sac à dos léger', 'racing helmet': 'Casque de course',
  telescopic: 'Lunette', holographic: 'Holographique', reflex: 'Point rouge', suppressor: 'Silencieux', compensator: 'Compensateur', 'ballistic compensator': 'Compensateur balistique',
  'energy stabilizer': "Stabilisateur d'énergie", flashlight: 'Lampe', melee: 'Corps-à-corps', 'medium & heavy': 'Intermédiaires et lourds', 'light & medium': 'Légers et intermédiaires',
  hydrating: 'hydratant', hypermetabolic: 'hypermétabolique', hypometabolic: 'hypométabolique', toxic: 'toxique', fatiguing: 'fatigant', 'immune suppressing': 'immunosuppresseur',
};
/** Une ligne de description anglaise redite en français ; ce qu'on ne connaît pas reste tel quel. */
export function traduireLigne([cle, valeur]: [string, string]): [string, string] {
  const accessoire = (v: string) => v.replace(/^(Optics?|Barrel|Underbarrel) \(S(\d)\)$/i, (_, lieu: string, taille: string) => `${VALEURS_FR[lieu.toLowerCase().replace(/s$/, '')].toLowerCase()} (T${taille})`);
  const fr = LIBELLES_FR[cle.toLowerCase()];
  if (fr === 'Parallaxe') return [fr, { 'very low': 'Très faible', low: 'Faible', medium: 'Moyenne', high: 'Forte' }[valeur.trim().toLowerCase()] ?? valeur];
  return [fr ?? cle, valeur.split(', ').map((v) => VALEURS_FR[v.trim().toLowerCase()] ?? accessoire(v.trim())).join(', ').replace(/(\d) rpm\b/i, '$1 coups/min')];
}

const couper = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export interface OptionsFiche {
  /** Sans limite de taille (pour l'écran). Par défaut la fiche tient en 2 Ko environ (pour l'assistant). */
  complet?: boolean;
}

/** Le détail d'une fiche en JSON simple : ce que c'est, où le trouver, d'où vient l'information. */
export function lireFiche(index: Index, id: string, options: OptionsFiche = {}): Record<string, unknown> | null {
  const e = index.parId.get(id);
  if (!e) return null;
  const complet = !!options.complet;
  const { fiche } = e;
  const s = index.sources;
  const f: Record<string, unknown> = { id: fiche.id, genre: fiche.genre, nom: fiche.nom };
  if (fiche.nom_fr) f.nom_fr = fiche.nom_fr;
  f.sous_titre = fiche.sous_titre;
  let entete: Entete | undefined;

  if (fiche.genre === 'objet' || fiche.genre === 'vaisseau') {
    const o = e.brut as ObjetCatalogue;
    entete = s.catalogue;
    f.categorie = GENRE_OBJET[o.genre] ?? 'Objet';
    if (o.fabricant) f.fabricant = o.fabricant;
    if (o.taille) f.taille = o.taille;
    if (o.grade) f.grade = o.grade;
    if (o.equipage) f.equipage = o.equipage;
    if (o.role) f.role = roleDe(o);
    if (o.metier) f.metier = o.metier_fr ?? o.metier;
    if (o.dimensions_m) f.dimensions_m = o.dimensions_m;
    const d = s.catalogue?.descriptions ?? [];
    const desc = lireDescription(o.desc_fr != null ? d[o.desc_fr] : o.desc != null ? d[o.desc] : undefined);
    const lues = desc.caracteristiques.filter(([k]) => !REDITES.test(k));
    const lignes = o.desc_fr != null ? lues : lues.map(traduireLigne);
    if (lignes.length) f.caracteristiques = Object.fromEntries(lignes.slice(0, complet ? 40 : 10));
    if (desc.texte) f.description = complet ? desc.texte : couper(desc.texte, 300);
    f.fichier = o.source;
  } else if (fiche.genre === 'materiau') {
    const m = e.brut as { modes: Mode[]; rarete: string | null };
    entete = s.gisements;
    f.recolte = m.modes.map((x) => MODE_FR[x]);
    if (m.rarete) f.rarete = RARETE_FR[m.rarete] ?? m.rarete;
  } else if (fiche.genre === 'lieu') {
    const l = e.brut as LieuCarte;
    entete = s.carte;
    f.type = GENRE_LIEU[l.genre] ?? l.genre;
    f.systeme = SYSTEME_FR[l.systeme] ?? l.systeme;
    const desc = l.description_fr ?? l.description;
    if (desc) f.description = complet ? desc : couper(desc, 400);
    if (l.services?.length) f.services = l.services;
    const zone = l.fiche ? s.gisements?.zones.find((z) => z.fiche === l.fiche) : undefined;
    if (zone) {
      const noms = new Map((s.gisements?.gisements ?? []).map((g) => [g.materiau, g.nom_fr ?? g.nom ?? g.materiau]));
      f.gisements = Object.fromEntries(
        (Object.entries(zone.modes) as [Mode, { parts: { materiau: string; part_pct: number }[] }][]).map(([mode, g]) => [
          MODE_FR[mode],
          [...g.parts]
            .sort((a, b) => b.part_pct - a.part_pct)
            .slice(0, complet ? 99 : 8)
            .map((p) => ({ materiau: noms.get(p.materiau) ?? p.materiau, id: `materiau:${p.materiau}`, part_pct: arrondi(p.part_pct) })),
        ]),
      );
    }
  } else if (fiche.genre === 'contrat') {
    const c = e.brut as ContratMission;
    entete = s.missions;
    if (c.faction) f.faction = s.missions?.factions?.[c.faction]?.nom ?? c.faction;
    if (c.systemes?.length) f.systemes = c.systemes.map((x) => SYSTEME_FR[x] ?? x);
    if (c.astres?.length) f.astres = c.astres.slice(0, complet ? 99 : 12);
    if (c.objets?.length) f.recompenses = c.objets.slice(0, complet ? 99 : 8).map((o) => (o.quantite && o.quantite > 1 ? `${o.quantite} × ${o.nom_fr ?? o.nom}` : (o.nom_fr ?? o.nom)));
    if (c.crimestat_max != null) f.crimestat_max = c.crimestat_max;
    f.remarque = 'Le montant en aUEC est fixé par le serveur : il est absent des fichiers du jeu.';
  } else {
    const p = e.brut as PlanMission;
    entete = s.missions;
    if (p.fabricant) f.fabricant = p.fabricant;
    if (p.duree_s) f.duree_s = p.duree_s;
    if (p.recette?.length)
      f.recette = p.recette.slice(0, complet ? 99 : 8).map((r) => {
        const o = r.options[0];
        const quantite = o?.scu ? `${o.scu} SCU` : o?.quantite ? `× ${o.quantite}` : '';
        return joindre(r.nom, o ? `${o.nom_fr ?? o.nom} ${quantite}`.trim() : null, r.options.length > 1 ? `ou ${r.options.length - 1} autre(s)` : null);
      });
  }

  const ou = ouTrouver(index, id);
  if (ou.length) {
    f.ou_trouver = (complet ? ou : ou.slice(0, 6)).map(({ lieuId, nom, genre, chance_pct, prix, prix_location, detail }) => ({
      lieuId,
      nom,
      genre,
      ...(chance_pct != null ? { chance_pct } : {}),
      ...(prix != null ? { prix } : {}),
      ...(prix_location != null ? { prix_location } : {}),
      ...(detail ? { detail } : {}),
    }));
    if (!complet && ou.length > 6) f.ou_trouver_autres = ou.length - 6;
    if (ou.some((t) => t.genre === 'butin')) f.remarque_butin = "Chance estimée d'après les tables du jeu, pour un tirage de la table ; le lien entre une table et un lieu précis n'est pas connu.";
    const prix = index.boutiques.get(id)?.[0];
    if (prix) f.prix_source = joindre(prix.source, prix.lu_le ? `relevé du ${prix.lu_le.slice(0, 10)}` : null);
  }
  // La fiche courte doit tenir en 2 Ko : on rogne d'abord le texte, puis les listes.
  if (!complet && JSON.stringify(f).length > 1800) {
    if (typeof f.description === 'string') f.description = couper(f.description, 120);
    if (Array.isArray(f.ou_trouver) && f.ou_trouver.length > 4) {
      f.ou_trouver_autres = ((f.ou_trouver_autres as number) ?? 0) + f.ou_trouver.length - 4;
      f.ou_trouver = f.ou_trouver.slice(0, 4);
    }
    if (JSON.stringify(f).length > 1800 && f.caracteristiques) f.caracteristiques = Object.fromEntries(Object.entries(f.caracteristiques as object).slice(0, 5));
  }
  if (entete) {
    f.source = entete.source;
    f.version_jeu = entete.version_jeu;
    f.lu_le = entete.lu_le;
    f.confiance = entete.confiance;
  }
  return f;
}

/** L'enregistrement d'origine d'une fiche, pour un écran qui veut tout montrer. */
export const brut = (index: Index, id: string): unknown => index.parId.get(id)?.brut ?? null;
export * from './livraisons';
export * from './loi';
