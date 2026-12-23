// Comparer des vaisseaux côte à côte : une ligne par mesure, la meilleure valeur repérée.
// Tout vient des fiches du patch (équipement d'origine) ; une mesure absente d'une fiche reste vide, jamais devinée.
import { Arsenal, bilan } from './loadout';
import { autonomieQuantique, moteurDorigine } from './quantum';
import type { Vaisseau } from './types';

export type GroupeMesure = 'combat' | 'defense' | 'vol' | 'voyage' | 'transport';

export interface Mesure {
  id: string;
  nom: string;
  groupe: GroupeMesure;
  unite?: string;
  /** Sens du « mieux » : la plus haute, la plus basse, ou aucun (une taille n'est ni bonne ni mauvaise). */
  mieux: 'haut' | 'bas' | null;
  /** Décimales affichées. */
  chiffres?: number;
  lire: (ars: Arsenal, v: Vaisseau) => number | null;
}

const ou = (x: number | null | undefined): number | null => (x === null || x === undefined || Number.isNaN(x) ? null : x);
const nonNul = (x: number | null | undefined): number | null => (x ? x : null);

export const MESURES: Mesure[] = [
  { id: 'dps_pilote', nom: 'Dégâts par seconde, pilote', groupe: 'combat', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).dpsPilote) },
  { id: 'dps_tourelles', nom: 'Dégâts par seconde, tourelles', groupe: 'combat', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).dpsTourelles) },
  { id: 'alpha', nom: 'Une pression, armes du pilote', groupe: 'combat', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).alphaPilote) },
  { id: 'missiles', nom: 'Missiles emportés', groupe: 'combat', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).missiles.nombre) },
  { id: 'degats_missiles', nom: 'Dégâts de tous les missiles', groupe: 'combat', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).missiles.degats) },
  { id: 'boucliers', nom: 'Boucliers', groupe: 'defense', unite: 'points', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).boucliers.points) },
  { id: 'regen', nom: 'Recharge des boucliers', groupe: 'defense', unite: 'points/s', mieux: 'haut', lire: (a, v) => nonNul(bilan(a, v).boucliers.regen) },
  { id: 'blindage', nom: 'Blindage', groupe: 'defense', unite: 'points', mieux: 'haut', lire: (_, v) => ou(v.blindage?.points) },
  { id: 'recu_physique', nom: 'Dégâts balistiques qui passent le blindage', groupe: 'defense', unite: '%', mieux: 'bas',
    lire: (_, v) => (v.blindage?.degats_recus.physique === undefined ? null : v.blindage.degats_recus.physique * 100) },
  { id: 'recu_energie', nom: 'Dégâts d\'énergie qui passent le blindage', groupe: 'defense', unite: '%', mieux: 'bas',
    lire: (_, v) => (v.blindage?.degats_recus.energie === undefined ? null : v.blindage.degats_recus.energie * 100) },
  { id: 'scm', nom: 'Vitesse de combat (SCM)', groupe: 'vol', unite: 'm/s', mieux: 'haut', lire: (_, v) => ou(v.vol?.scm_m_s) },
  { id: 'boost', nom: 'Postcombustion', groupe: 'vol', unite: 'm/s', mieux: 'haut', lire: (_, v) => ou(v.vol?.boost_avant_m_s) },
  { id: 'max', nom: 'Vitesse maximale', groupe: 'vol', unite: 'm/s', mieux: 'haut', lire: (_, v) => ou(v.vol?.max_m_s) },
  { id: 'quantique', nom: 'Vitesse quantique', groupe: 'voyage', unite: 'km/s', mieux: 'haut',
    lire: (a, v) => { const q = moteurDorigine(a, v); return q ? q.vitesse_m_s / 1000 : null; } },
  { id: 'autonomie', nom: 'Distance avec un plein quantique', groupe: 'voyage', unite: 'Gm', mieux: 'haut', chiffres: 0,
    lire: (a, v) => { const q = moteurDorigine(a, v); const m = q && v.reservoir_quantique_scu ? autonomieQuantique(q, v.reservoir_quantique_scu) : null; return m === null ? null : ou(m / 1e9); } },
  { id: 'mise_en_route', nom: 'Mise en route du saut', groupe: 'voyage', unite: 's', mieux: 'bas', chiffres: 1,
    lire: (a, v) => ou(moteurDorigine(a, v)?.mise_en_route_s) },
  { id: 'hydrogene', nom: 'Réservoir d\'hydrogène', groupe: 'voyage', unite: 'SCU', mieux: 'haut', chiffres: 1, lire: (_, v) => ou(v.hydrogene_scu) },
  { id: 'soute', nom: 'Soute', groupe: 'transport', unite: 'SCU', mieux: 'haut', lire: (_, v) => ou(v.soute_scu) },
  { id: 'equipage', nom: 'Équipage prévu', groupe: 'transport', mieux: null, lire: (_, v) => ou(v.equipage) },
  { id: 'longueur', nom: 'Plus grand côté', groupe: 'transport', unite: 'm', mieux: null, chiffres: 1, lire: (_, v) => ou(v.dimensions_m?.[0]) },
];

export interface LigneComparee {
  mesure: Mesure;
  valeurs: (number | null)[];
  /** Rangs des vaisseaux qui ont la meilleure valeur ; vide si la mesure n'a pas de sens du mieux ou si tous sont à égalité. */
  meilleurs: number[];
  /** La plus grande valeur de la ligne, pour dessiner des barres. */
  maxi: number;
}

/** Une ligne par mesure connue d'au moins un des vaisseaux. */
export function comparer(ars: Arsenal, vaisseaux: Vaisseau[]): LigneComparee[] {
  return MESURES.map((mesure) => {
    const valeurs = vaisseaux.map((v) => mesure.lire(ars, v));
    const connues = valeurs.filter((x): x is number => x !== null);
    let meilleurs: number[] = [];
    if (mesure.mieux && connues.length > 1) {
      const cible = mesure.mieux === 'haut' ? Math.max(...connues) : Math.min(...connues);
      const rangs = valeurs.flatMap((x, i) => (x === cible ? [i] : []));
      if (rangs.length < connues.length) meilleurs = rangs;
    }
    return { mesure, valeurs, meilleurs, maxi: connues.length ? Math.max(...connues) : 0 };
  }).filter((l) => l.valeurs.some((x) => x !== null));
}

/** Combien de lignes chaque vaisseau remporte : un repère, pas un verdict. */
export const victoires = (lignes: LigneComparee[], nombre: number): number[] =>
  Array.from({ length: nombre }, (_, i) => lignes.filter((l) => l.meilleurs.includes(i)).length);
