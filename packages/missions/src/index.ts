// Plans, récompenses de contrats et échanges Wikelo. Aucun accès au jeu ni à l'interface : on
// donne le paquet du patch et ce que le joueur a réglé, on reçoit des listes prêtes à afficher.
export * from './types';
export * from './deroule';
import type { Contrat, Emplacement, Exigence, Matiere, Nom, PaquetMissions, Plan } from './types';

/** Le nom français officiel s'il existe, sinon l'anglais. */
export const nomDe = (n: Nom): string => n.nom_fr ?? n.nom;

/** Pour comparer et chercher : sans accents, casse, guillemets ni espaces multiples. */
export function normaliser(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/["“”«»'’]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export type Categorie = 'arme' | 'armure' | 'munition' | 'accessoire' | 'composant' | 'arme_vaisseau' | 'outil_vaisseau' | 'autre';

export function categorieDe(p: Plan): Categorie {
  const [genre, sous] = p.famille.split('/');
  if (genre === 'fpsgear') {
    if (sous === 'weapons') return 'arme';
    if (sous === 'armour') return 'armure';
    if (sous === 'ammo') return 'munition';
    return 'accessoire';
  }
  if (genre === 'vehiclegear') {
    if (sous === 'weapons') return 'arme_vaisseau';
    if (['cooler', 'powerplant', 'shield', 'radar', 'quantumdrive'].includes(sous)) return 'composant';
    if (sous) return 'outil_vaisseau';
  }
  return 'autre';
}

/** Un contrat qui peut donner un plan donné. */
export interface Origine {
  contrat: Contrat;
  /** Chance de recevoir ce plan en réussissant une fois, de 0 à 1. */
  chance: number;
  /** Nombre de plans différents dans le lot. */
  parmi: number;
}

export interface OrigineEvenement {
  camp: string;
  points: number;
  parmi: number;
}

/** Récompenses d'un contrat en cours ; `inconnu` si le paquet ne connaît pas son identifiant. */
export type Recompenses = { etat: 'connu'; contrat: Contrat } | { etat: 'rien' } | { etat: 'inconnu' };

export interface Catalogue {
  paquet: PaquetMissions;
  plan(id: string): Plan | undefined;
  origines(id: string): Origine[];
  evenements(id: string): OrigineEvenement[];
  /** Les plans possibles d'un contrat, avec la chance de chacun, du plus probable au moins probable. */
  plansDe(c: Contrat): { plan: Plan; chance: number }[];
  recompenses(contratId: string): Recompenses;
  /** Plans portant ce nom (le journal du jeu ne donne que le nom ; quelques noms sont en double). */
  parNom(nom: string): Plan[];
  /** Texte de recherche d'un plan ou d'un échange, déjà normalisé. */
  texte(x: Plan | Contrat): string;
}

/** Chance de chaque plan pour un contrat : chaque lot est un tirage indépendant. */
function chancesDe(p: PaquetMissions, c: Contrat): Map<number, { chance: number; parmi: number }> {
  const r = new Map<number, { chance: number; parmi: number }>();
  for (const [iLot, chanceLot] of c.plans ?? []) {
    const lot = p.lots[iLot];
    const poids = lot.poids ?? lot.plans.map(() => 1);
    const total = poids.reduce((a, b) => a + b, 0);
    if (!total) continue;
    lot.plans.forEach((i, k) => {
      const chance = (chanceLot * poids[k]) / total;
      const avant = r.get(i);
      r.set(i, {
        chance: 1 - (1 - (avant?.chance ?? 0)) * (1 - chance),
        parmi: Math.max(avant?.parmi ?? 0, lot.plans.length),
      });
    });
  }
  return r;
}

export function creerCatalogue(paquet: PaquetMissions): Catalogue {
  const rangs = new Map(paquet.plans.map((p, i) => [p.id, i]));
  const parPlan = new Map<number, Origine[]>();
  const parContrat = new Map<string, Contrat>();
  for (const c of [...paquet.contrats, ...paquet.wikelo]) {
    for (const id of c.ids) parContrat.set(id, c);
    for (const [i, { chance, parmi }] of chancesDe(paquet, c)) {
      const l = parPlan.get(i) ?? [];
      l.push({ contrat: c, chance, parmi });
      parPlan.set(i, l);
    }
  }
  const parEvenement = new Map<number, OrigineEvenement[]>();
  for (const e of paquet.evenements)
    for (const palier of e.paliers)
      for (const iLot of palier.lots)
        for (const i of paquet.lots[iLot].plans) {
          const l = parEvenement.get(i) ?? [];
          l.push({ camp: e.camp_fr ?? e.camp, points: palier.points, parmi: paquet.lots[iLot].plans.length });
          parEvenement.set(i, l);
        }
  const sansRecompense = new Set(paquet.sans_recompense);

  const noms = new Map<string, Plan[]>();
  for (const p of paquet.plans)
    for (const n of new Set([p.nom, p.nom_fr].filter((x) => x !== undefined).map(normaliser)))
      noms.set(n, [...(noms.get(n) ?? []), p]);
  const sansCapacite = new Map<string, Plan[]>();
  for (const [n, l] of noms) {
    const court = n.replace(/ \(\d+ cap\)$/, '');
    if (court !== n) sansCapacite.set(court, [...(sansCapacite.get(court) ?? []), ...l]);
  }

  const textes = new WeakMap<object, string>();
  const mots = (x: Nom) => [x.nom, x.nom_fr];
  const texte = (x: Plan | Contrat): string => {
    let t = textes.get(x);
    if (t === undefined) {
      const brut =
        'recette' in x
          ? [...mots(x), x.fabricant, ...x.recette.flatMap((e) => e.options.flatMap(mots))]
          : [x.titre, x.titre_fr, ...(x.objets ?? []).flatMap(mots), ...(x.wikelo ?? []).flatMap(mots)];
      t = normaliser(brut.filter(Boolean).join(' '));
      textes.set(x, t);
    }
    return t;
  };
  const rang = (id: string) => rangs.get(id) ?? -1;

  return {
    paquet,
    plan: (id) => paquet.plans[rang(id)],
    origines: (id) => parPlan.get(rang(id)) ?? [],
    evenements: (id) => parEvenement.get(rang(id)) ?? [],
    plansDe: (c) =>
      [...chancesDe(paquet, c)]
        .map(([i, { chance }]) => ({ plan: paquet.plans[i], chance }))
        .sort((a, b) => b.chance - a.chance || nomDe(a.plan).localeCompare(nomDe(b.plan), 'fr')),
    recompenses: (id) => {
      const contrat = parContrat.get(id);
      if (contrat) return { etat: 'connu', contrat };
      return { etat: sansRecompense.has(id) ? 'rien' : 'inconnu' };
    },
    // Le journal écrit « Demeco LMG Battery » là où l'objet s'appelle « Demeco LMG Battery (100 cap) ».
    parNom: (nom) => noms.get(normaliser(nom)) ?? sansCapacite.get(normaliser(nom)) ?? [],
    texte,
  };
}

/* ---------- Réputation : le jeu ne donne pas le rang, le joueur le règle ---------- */

/** Rang du joueur par « faction|échelle » (identifiant du rang). */
export type MesRangs = Record<string, string>;
export const cleRang = (faction: string, echelle: string): string => `${faction}|${echelle}`;

/** `a_regler` : il manque un rang du joueur pour répondre. */
export type Acces = 'ouvert' | 'trop_bas' | 'depasse' | 'a_regler';

function accesExigence(p: PaquetMissions, [faction, echelle, min, max]: Exigence, mes: MesRangs): Acces {
  const rangs = p.echelles[echelle]?.rangs ?? [];
  const seuil = (id: string | null | undefined) => rangs.find((r) => r.id === id)?.seuil;
  const depart = Math.max(...rangs.filter((r) => r.seuil <= 0).map((r) => r.seuil), -Infinity);
  const bas = seuil(min) ?? -Infinity;
  const haut = seuil(max) ?? Infinity;
  const moi = seuil(mes[cleRang(faction, echelle)]);
  // Rang pas réglé : ouvert seulement si le contrat accepte le rang de départ comme le plus haut.
  if (moi === undefined) return bas <= depart && haut >= (rangs.at(-1)?.seuil ?? Infinity) ? 'ouvert' : 'a_regler';
  if (moi < bas) return 'trop_bas';
  return moi > haut ? 'depasse' : 'ouvert';
}

const ORDRE_ACCES: Acces[] = ['trop_bas', 'depasse', 'a_regler', 'ouvert'];

/** Le contrat est-il ouvert avec ces rangs ? La condition la plus bloquante l'emporte. */
export function accesContrat(p: PaquetMissions, c: Contrat, mes: MesRangs): Acces {
  return (c.rang ?? [])
    .map((e) => accesExigence(p, e, mes))
    .reduce<Acces>((a, b) => (ORDRE_ACCES.indexOf(b) < ORDRE_ACCES.indexOf(a) ? b : a), 'ouvert');
}

/** Le meilleur accès parmi les contrats qui donnent le plan ; null si aucun contrat ne le donne. */
export function accesPlan(cat: Catalogue, id: string, mes: MesRangs): Acces | null {
  const tous = cat.origines(id).map((o) => accesContrat(cat.paquet, o.contrat, mes));
  for (const a of ['ouvert', 'a_regler', 'trop_bas', 'depasse'] as const) if (tous.includes(a)) return a;
  return null;
}

/* ---------- Recherche ---------- */

export interface Filtres {
  recherche?: string;
  categorie?: Categorie | null;
  taille?: number | null;
  /** Seulement les plans donnés par un contrat, un événement, ou possédés par tous. */
  obtenables?: boolean;
  /** Seulement ceux que mes rangs permettent d'obtenir. */
  ouverts?: boolean;
  /** `oui` : ceux que j'ai ; `non` : ceux qui me manquent. */
  possedes?: 'oui' | 'non' | null;
}

export interface Joueur {
  rangs: MesRangs;
  /** Identifiants des plans possédés. */
  possedes: ReadonlySet<string>;
}

const contientTout = (texte: string, recherche = ''): boolean =>
  normaliser(recherche).split(' ').every((m) => texte.includes(m));

export const possede = (p: Plan, j: Joueur): boolean => !!p.depart || j.possedes.has(p.id);

/** Plans qui passent les filtres. En recherche, ceux dont le nom commence par le texte viennent d'abord. */
export function chercherPlans(cat: Catalogue, f: Filtres, j: Joueur): Plan[] {
  const q = normaliser(f.recherche ?? '');
  const debut = (p: Plan) => (q && [p.nom, p.nom_fr].some((n) => n && normaliser(n).startsWith(q)) ? 0 : 1);
  return cat.paquet.plans
    .filter(
      (p) =>
        contientTout(cat.texte(p), q) &&
        (!f.categorie || categorieDe(p) === f.categorie) &&
        (f.taille == null || p.taille === f.taille) &&
        (!f.obtenables || p.depart || cat.origines(p.id).length > 0 || cat.evenements(p.id).length > 0) &&
        (!f.ouverts || accesPlan(cat, p.id, j.rangs) === 'ouvert') &&
        (!f.possedes || possede(p, j) === (f.possedes === 'oui')),
    )
    .sort((a, b) => debut(a) - debut(b) || nomDe(a).localeCompare(nomDe(b), 'fr'));
}

export function chercherWikelo(cat: Catalogue, recherche = '', genre: 'tous' | 'vaisseau' | 'objet' = 'tous'): Contrat[] {
  return cat.paquet.wikelo.filter(
    (w) =>
      contientTout(cat.texte(w), recherche) &&
      (genre === 'tous' || (genre === 'vaisseau') === !!w.objets?.some((o) => o.vaisseau)),
  );
}

/** Contrats qui donnent un plan, les plus accessibles puis les plus sûrs d'abord. */
export function originesTriees(cat: Catalogue, id: string, mes: MesRangs): (Origine & { acces: Acces })[] {
  const ordre: Acces[] = ['ouvert', 'a_regler', 'trop_bas', 'depasse'];
  return cat
    .origines(id)
    .map((o) => ({ ...o, acces: accesContrat(cat.paquet, o.contrat, mes) }))
    .sort((a, b) => ordre.indexOf(a.acces) - ordre.indexOf(b.acces) || b.chance - a.chance);
}

/* ---------- Plans reçus (journal du jeu) ---------- */

/** Identifie les plans reçus d'après leur nom ; `inconnus` = noms absents du paquet. */
export function plansRecus(cat: Catalogue, noms: Iterable<string>): { ids: Set<string>; inconnus: string[] } {
  const ids = new Set<string>();
  const inconnus = new Set<string>();
  for (const n of noms) {
    const trouves = cat.parNom(n);
    if (!trouves.length) inconnus.add(n);
    for (const p of trouves) ids.add(p.id);
  }
  return { ids, inconnus: [...inconnus] };
}

/* ---------- Liste de chasse ---------- */

/** Une cible de la liste : `plan:<id>` ou `wikelo:<premier identifiant du contrat>`. */
export type Cible = `plan:${string}` | `wikelo:${string}`;
/** Cases cochées : rangs des emplacements déjà réunis, par cible. */
export type Coches = Record<string, number[]>;

export function besoinsDe(cat: Catalogue, cible: Cible): Emplacement[] {
  const [genre, id] = [cible.slice(0, cible.indexOf(':')), cible.slice(cible.indexOf(':') + 1)];
  if (genre === 'plan') return cat.plan(id)?.recette ?? [];
  const w = cat.paquet.wikelo.find((c) => c.ids.includes(id));
  return (w?.wikelo ?? []).map((m) => ({ options: [m] }));
}

/** Où en est une cible : `total` est ce que le jeu exige, moins que la recette quand les emplacements sont au choix. */
export function avancement(cat: Catalogue, cible: Cible, coches: Coches): { faits: number; total: number; complet: boolean; auChoix: boolean } {
  const n = besoinsDe(cat, cible).length;
  const exige = cible.startsWith('plan:') ? cat.plan(cible.slice('plan:'.length))?.choisir_emplacements : undefined;
  const total = Math.min(exige ?? n, n);
  const faits = Math.min(new Set((coches[cible] ?? []).filter((i) => i < n)).size, total);
  return { faits, total, complet: total > 0 && faits === total, auChoix: total < n };
}

export interface Reste extends Matiere {
  /** Cibles qui en ont besoin. */
  pour: Cible[];
  /** Fait partie d'un choix (d'options ou d'emplacements) : une autre matière peut la remplacer. */
  au_choix: boolean;
}

/**
 * Ce qu'il reste à réunir pour toute la liste, additionné par matière et par unité. Quand la recette
 * laisse le choix des emplacements, on ne compte que ce qui manque : les premiers non cochés.
 */
export function resteAReunir(cat: Catalogue, chasse: Cible[], coches: Coches): Reste[] {
  const total = new Map<string, Reste>();
  for (const cible of chasse) {
    const { faits, total: exiges, auChoix } = avancement(cat, cible, coches);
    const manquants = besoinsDe(cat, cible).filter((_, i) => !coches[cible]?.includes(i)).slice(0, exiges - faits);
    manquants.forEach((e) => {
      const n = e.choisir ?? e.options.length;
      for (const m of e.options.slice(0, n)) {
        const unite = m.scu !== undefined ? 'scu' : 'quantite';
        const cle = `${m.nom}|${unite}`;
        const r = total.get(cle) ?? { nom: m.nom, nom_fr: m.nom_fr, [unite]: 0, pour: [], au_choix: false };
        r[unite] = Math.round(((r[unite] ?? 0) + (m[unite] ?? 1)) * 1e6) / 1e6;
        if (m.qualite_min) r.qualite_min = Math.max(r.qualite_min ?? 0, m.qualite_min);
        if (!r.pour.includes(cible)) r.pour.push(cible);
        r.au_choix ||= auChoix || n < e.options.length;
        total.set(cle, r);
      }
    });
  }
  return [...total.values()].sort((a, b) => nomDe(a).localeCompare(nomDe(b), 'fr'));
}

/* ---------- Qualité des matières ---------- */

export interface Bonus {
  propriete: string;
  /** « x » : `valeur` est un facteur (1 = inchangé) ; « + » : `valeur` s'ajoute. */
  mode: 'x' | '+';
  valeur: number;
}

/** Effet de la qualité (0 à 1000), la même pour toutes les matières, sur l'objet fabriqué. */
export function effetsQualite(p: Plan, qualite: number): Bonus[] {
  const r = new Map<string, Bonus>();
  for (const e of p.recette)
    for (const [propriete, mode, q0, q1, v0, v1] of e.effets ?? []) {
      if (qualite < q0 || qualite > q1) continue;
      const v = q1 > q0 ? v0 + ((v1 - v0) * (qualite - q0)) / (q1 - q0) : v1;
      const cle = `${propriete}|${mode}`;
      const b = r.get(cle) ?? { propriete, mode, valeur: mode === 'x' ? 1 : 0 };
      b.valeur = mode === 'x' ? b.valeur * v : b.valeur + v;
      r.set(cle, b);
    }
  return [...r.values()];
}
