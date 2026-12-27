// Minage en vaisseau : peut-on casser cette roche avec ce vaisseau équipé ainsi ?
// Les valeurs de jeu viennent du paquet donnees/patchs/<version>/minage.json (jamais codées ici).
// Le modèle de casse est celui des calculateurs communautaires (voir modele_casse dans le paquet),
// de confiance « moyenne » : l'écran le dit.

export interface Modificateurs {
  puissance_mult?: number;
  resistanceModifier?: number;
  laserInstability?: number;
  optimalChargeWindowSizeModifier?: number;
  optimalChargeWindowRateModifier?: number;
  catastrophicChargeWindowRateModifier?: number;
  shatterdamageModifier?: number;
  clusterFactorModifier?: number;
  filterModifier?: number;
}

export interface Laser {
  id: string;
  taille: number;
  nom: string | null;
  nom_fr?: string | null;
  puissance: number;
  portee_pleine_m: number;
  portee_nulle_m: number;
  gaz_minimum: number;
  emplacements_modules: number;
  modificateurs: Modificateurs;
}

export interface Module {
  id: string;
  nom: string | null;
  actif: boolean;
  charges: number;
  duree_s?: number;
  modificateurs: Modificateurs;
}

export interface Gadget {
  id: string;
  nom: string | null;
  modificateurs: Modificateurs;
}

export interface VaisseauMinage {
  id: string;
  nom: string | null;
  lasers_par_defaut: string[];
}

export interface PaquetMinage {
  version_jeu: string;
  lu_le: string;
  lasers: Laser[];
  modules: Module[];
  gadgets: Gadget[];
  vaisseaux: VaisseauMinage[];
  modele_casse: { puissance_par_masse: number; confiance: string; remarque: string };
}

/** Une tête : le laser monté sur un poste et ses modules. */
export interface Tete {
  laser: string;
  modules: string[];
  /** Laissée de côté (poste vide, équipier absent). */
  eteinte?: boolean;
}

export interface Roche {
  /** kg, lu sur le panneau de scan. */
  masse: number;
  /** %, de 0 à 100. */
  resistance: number;
  instabilite?: number;
}

export type Verdict = 'cassable' | 'juste' | 'trop_fort' | 'a_plusieurs' | 'impossible' | 'vide';

export interface ResultatTete {
  index: number;
  laser: Laser;
  /** Puissance qui traverse la roche (après résistance). */
  utile: number;
  /** Part de la puissance de ce laser à mettre (1 = 100 %). */
  gaz: number;
}

export interface Resultat {
  verdict: Verdict;
  requise: number;
  /** Résistance effective, %, après modificateurs. */
  resistanceEffective: number;
  tetes: ResultatTete[];
  /** Gaz conseillé (part de 1) pour la ou les têtes choisies. */
  gaz: number | null;
  /** Têtes à utiliser. */
  choisies: number[];
  /** Avec ce gadget, la roche deviendrait cassable. */
  gadgetConseille: string | null;
}

const parId = <T extends { id: string }>(liste: T[]) => new Map(liste.map((x) => [x.id.toLowerCase(), x]));

export function lasersPourTaille(p: PaquetMinage, taille: number): Laser[] {
  return p.lasers.filter((l) => l.taille === taille);
}

/** L'équipement d'origine d'un vaisseau. */
export function equipementOrigine(p: PaquetMinage, vaisseau: string): Tete[] {
  const v = p.vaisseaux.find((x) => x.id === vaisseau);
  return (v?.lasers_par_defaut ?? []).map((laser) => ({ laser, modules: [] }));
}

/** Trouve le vaisseau de minage à partir du nom donné par la télémétrie (« MISC Prospector »…). */
export function vaisseauDepuisNom(p: PaquetMinage, nom: string | null | undefined): string | null {
  if (!nom) return null;
  const n = nom.toLowerCase();
  const noms = p.vaisseaux.filter((v) => v.nom).map((v) => ({ id: v.id, nom: v.nom!.toLowerCase() }));
  const exact = noms.find((v) => v.nom === n);
  if (exact) return exact.id;
  // Nom du jeu plus long (« MISC Prospector Alliance ») : la variante la plus précise.
  const dedans = noms.filter((v) => n.includes(v.nom)).sort((a, b) => b.nom.length - a.nom.length)[0];
  if (dedans) return dedans.id;
  // Nom du jeu plus court : la variante d'origine (le nom le plus court).
  const autour = noms.filter((v) => v.nom.includes(n)).sort((a, b) => a.nom.length - b.nom.length)[0];
  if (autour) return autour.id;
  const mot = ['prospector', 'mole', 'golem', 'hyun'].find((m) => n.includes(m));
  return mot ? (p.vaisseaux.find((v) => v.id.includes(mot))?.id ?? null) : null;
}

function multPuissance(mods: (Module | undefined)[]): number {
  return mods.reduce((m, x) => m * (x?.modificateurs.puissance_mult ?? 1), 1);
}

/** Résistance effective en % (0..100) d'une roche pour une tête et un gadget. */
export function resistanceEffective(roche: Roche, laser: Laser, modules: (Module | undefined)[], gadget?: Gadget): number {
  const somme =
    (laser.modificateurs.resistanceModifier ?? 0) +
    modules.reduce((s, m) => s + (m?.modificateurs.resistanceModifier ?? 0), 0) +
    (gadget?.modificateurs.resistanceModifier ?? 0);
  return Math.max(0, Math.min(100, roche.resistance * (1 + somme / 100)));
}

export function calculer(p: PaquetMinage, tetes: Tete[], roche: Roche, gadgetId?: string | null): Resultat {
  const lasers = parId(p.lasers);
  const modules = parId(p.modules);
  const gadgets = parId(p.gadgets);
  const gadget = gadgetId ? gadgets.get(gadgetId.toLowerCase()) : undefined;
  const requise = roche.masse * p.modele_casse.puissance_par_masse;
  const vide: Resultat = { verdict: 'vide', requise, resistanceEffective: roche.resistance, tetes: [], gaz: null, choisies: [], gadgetConseille: null };
  if (!(roche.masse > 0)) return vide;

  const res: ResultatTete[] = [];
  let resEff = roche.resistance;
  tetes.forEach((t, index) => {
    const laser = lasers.get(t.laser.toLowerCase());
    if (!laser || t.eteinte) return;
    const mods = t.modules.map((m) => modules.get(m.toLowerCase()));
    resEff = resistanceEffective(roche, laser, mods, gadget);
    const utile = laser.puissance * multPuissance(mods) * (1 - resEff / 100);
    res.push({ index, laser, utile, gaz: utile > 0 ? requise / utile : Infinity });
  });
  if (!res.length) return { ...vide, verdict: 'impossible' };

  // Une seule tête suffit : on prend celle qui travaille le plus près de 60 % de gaz.
  const seules = res.filter((r) => r.gaz <= 1 && r.gaz >= r.laser.gaz_minimum);
  if (seules.length) {
    const r = [...seules].sort((a, b) => Math.abs(a.gaz - 0.6) - Math.abs(b.gaz - 0.6))[0];
    return { verdict: r.gaz > 0.9 ? 'juste' : 'cassable', requise, resistanceEffective: resEff, tetes: res, gaz: r.gaz, choisies: [r.index], gadgetConseille: null };
  }
  // Trop puissant même au gaz minimum : il faut tirer par à-coups.
  const tropFort = res.find((r) => r.gaz < r.laser.gaz_minimum);
  if (tropFort) {
    return { verdict: 'trop_fort', requise, resistanceEffective: resEff, tetes: res, gaz: tropFort.laser.gaz_minimum, choisies: [tropFort.index], gadgetConseille: null };
  }
  // Toutes les têtes ensemble.
  const total = res.reduce((s, r) => s + r.utile, 0);
  if (res.length > 1 && total >= requise) {
    return { verdict: 'a_plusieurs', requise, resistanceEffective: resEff, tetes: res, gaz: requise / total, choisies: res.map((r) => r.index), gadgetConseille: null };
  }
  // Impossible : un gadget changerait-il la donne ?
  let gadgetConseille: string | null = null;
  if (!gadgetId) {
    for (const g of [...p.gadgets].sort((a, b) => (a.modificateurs.resistanceModifier ?? 0) - (b.modificateurs.resistanceModifier ?? 0))) {
      if ((g.modificateurs.resistanceModifier ?? 0) >= 0) continue;
      const v = calculer(p, tetes, roche, g.id).verdict;
      if (v === 'cassable' || v === 'juste' || v === 'a_plusieurs') { gadgetConseille = g.id; break; }
    }
  }
  return { verdict: 'impossible', requise, resistanceEffective: resEff, tetes: res, gaz: total > 0 ? requise / total : null, choisies: [], gadgetConseille };
}

/** Masse la plus lourde cassable à pleine puissance, pour une résistance donnée (courbe d'aide). */
export function masseMax(p: PaquetMinage, tetes: Tete[], resistance: number, gadgetId?: string | null): number {
  let bas = 0, haut = 10_000_000;
  for (let i = 0; i < 40; i++) {
    const m = (bas + haut) / 2;
    const v = calculer(p, tetes, { masse: m, resistance }, gadgetId).verdict;
    if (v === 'impossible') haut = m; else bas = m;
  }
  return Math.floor(bas);
}
export * from './gisements';
export * from './recolte';
export * from './signatures';
